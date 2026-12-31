/**
 * Task 72: the interfaces of an openccu-lite system, reached from off the system.
 *
 * A CCU calls its clients back, so `manager.ts` runs callback servers and subscribes to every
 * interface process with `init`. openccu-lite does not call a remote client at all (its D-70): the
 * requests go to the system's web port - lite-rpc's JSON-RPC path, one per interface, with the
 * profile's API token - and the events come from a stream the client opens itself. occulite-client
 * owns that stream and its reliability: reconnect with backoff, resume by the last event id, a
 * `resync` after a gap or another boot of the system. What is left here is this application's:
 *
 * - the {@link Interfaces} surface the backend talks to, so the write queue, the RPC log and every
 *   `ApiMethods` handler are the same code on both paths;
 * - the stream's events handed to the very same {@link CallbackHandler} the callback servers feed,
 *   so the grids, the service messages and the event log do not know where an event came from;
 * - the state per interface as the popup shows it, from the system's interface list and the
 *   client's status;
 * - the errors as the backend knows them: a fault of the interface process stays a fault, a
 *   scope the token lacks is said as such and never taken for a lost connection (task 78's tiers).
 *
 * B-107: the interfaces are the system's. The profile's list (`connection.interfaces`) is where a
 * CCU's interfaces are chosen; an openccu-lite system says itself which interfaces it offers, and
 * every one of them is followed - BidCos-Wired where the system has a wired gateway, and an addon's
 * own interface process such as lite-addon-logic's `Logic` (its variables and programs as devices).
 * The client follows the system's whole list, so an interface that appears later (an addon installed
 * or switched on) arrives as `interface {state: 'added'}` and is connected at once, and one that
 * goes (an addon removed) is dropped with its devices. A listed interface the system lacks stays, as
 * before, "not on this system".
 *
 * The CCU path is untouched: on the system itself the addon keeps its loopback callbacks
 * (maintainer, 2026-09-27: "remote only"), and a CCU never gets here at all.
 */

import {
    OccuLite,
    OccuLiteError,
    datapointRef,
    parseRef,
    type DeviceDescription as LiteDeviceDescription,
    type AuthProvider,
    type InterfaceInfo,
    type Options as OccuLiteOptions,
    type Transport,
    type Value,
    type ValueEvent,
} from 'occulite-client';

import {
    isExplicitDouble,
    isKnownInterface,
    normaliseDescription,
    resolveInterface,
    resolveUserDefinedInterface,
    type ConnectionConfig,
    type DeviceDescription,
    type InterfaceState,
    type ResolvedInterface,
    type RpcOrigin,
    type RpcValue,
    type ValueState,
} from '@homematic-manager/core';

import {interfaceTargets, type InterfaceTarget} from '../config/defaults.js';
import {BackendError, configError, connectionError, errorMessage, rpcFaultError} from '../errors.js';
import {tierAwareTransport} from '../meta/system.js';
import type {RpcCallOptions, RpcCallRecord, RpcOutValue} from '../rpc/client.js';
import type {CallbackHandler} from '../rpc/server.js';
import type {InterfaceLink, Interfaces} from './manager.js';

/**
 * The waits between two attempts to reach a system that does not answer: quick at first (it may be
 * booting), then a minute. A remote system that is off for the night is not asked every two seconds.
 */
export const LITE_RETRY_DELAYS_MS: readonly number[] = [1000, 2000, 4000, 8000, 15_000, 30_000, 60_000];

/** How long one request may take; the same as the CCU path's clients. */
export const LITE_RPC_TIMEOUT_MS = 20_000;

/** How long the first picture - the version, the credential, the interfaces, the values - may take. */
export const LITE_CONNECT_TIMEOUT_MS = 30_000;

export interface LiteInterfacesOptions {
    readonly connection: ConnectionConfig;
    /** Where the system answered the detection: `https://…` when it redirected there (B-67). */
    readonly baseUrl: string;
    /** The profile's API token (`metaToken`); paired, or made on the system's API tokens page. */
    readonly token: string;
    /**
     * B-116: where the token comes from on the system itself - the addon's own token file, which
     * occulited mints anew at every one of its starts. Given, the client reads the file again after
     * a 401 and a refused connect is tried again on the retry schedule (the file may be rewritten a
     * moment later), instead of being final as a pasted token's refusal is. `token` is then only
     * what was read at connect.
     */
    readonly auth?: AuthProvider;
    /** The transport with the profile's certificate trust (`systemTransport`). */
    readonly transport: Transport;
    /** What the stream's events become - the same handler the callback servers feed. */
    readonly handler: CallbackHandler;
    readonly onStateChanged: (states: InterfaceState[]) => void;
    readonly onNotice: (level: 'debug' | 'info' | 'warn' | 'error', message: string, interfaceName?: string) => void;
    /** Called once an interface is reachable - the backend fills its caches there. */
    readonly onConnected?: (interfaceName: string) => void | Promise<void>;
    /**
     * B-107: an interface the system offered and the profile does not list is gone from the system
     * (an addon uninstalled): its entry is dropped, and the backend forgets its devices here.
     */
    readonly onRemoved?: (interfaceName: string) => void;
    readonly onCall?: (record: RpcCallRecord) => void;
    /** Task 48: the origin of a call that names none (the backend's request context). */
    readonly originOf?: () => RpcOrigin;
    readonly now?: () => number;
    readonly rpcTimeoutMs?: number;
    readonly connectTimeoutMs?: number;
    /** The retry schedule after a system that does not answer; {@link LITE_RETRY_DELAYS_MS}. */
    readonly retryDelaysMs?: readonly number[];
    /** Injected by the tests. */
    readonly createClient?: (options: OccuLiteOptions) => OccuLite;
}

/**
 * `OccuLite.call` with a limit of its own for one call; the client's `call` has only the one of all
 * requests. The system may end the call earlier, and then says so in its answer.
 */
async function callWithin(
    box: OccuLite,
    interfaceName: string,
    method: string,
    params: readonly unknown[],
    timeoutMs: number,
): Promise<unknown> {
    const answer = await box.request<{result?: unknown; error?: {code: number; message: string}} | undefined>(
        'POST',
        `/api/rpc/v1/json/${encodeURIComponent(interfaceName)}`,
        {jsonrpc: '2.0', method, params, id: 1},
        {timeout: timeoutMs},
    );
    if (answer?.error) {
        throw new OccuLiteError('rpc-fault', answer.error.message, {faultCode: answer.error.code, method});
    }
    return answer?.result;
}

interface LiteEntry {
    readonly name: string;
    readonly target: InterfaceTarget;
    /** B-107: not in the profile's list - found on the system, and followed while the system offers it. */
    readonly discovered: boolean;
    state: InterfaceState;
    lastEvent: number;
}

/**
 * A value as lite-rpc's JSON path takes it. The core writes a `FLOAT` as `{explicitDouble: n}` for
 * the XML-RPC and BIN-RPC encoders; the JSON path types a double as `{"double": n}` where the system
 * says it understands that (`json_double`, openccu-lite task 196's S2), and takes the plain number
 * everywhere else - a fraction is a double either way, only a whole number needs the hint.
 */
export function toWire(value: RpcOutValue, typedDouble: boolean): unknown {
    if (isExplicitDouble(value)) {
        return typedDouble ? {double: value.explicitDouble} : value.explicitDouble;
    }
    if (Array.isArray(value)) {
        return value.map((entry) => toWire(entry, typedDouble));
    }
    if (typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, toWire(entry, typedDouble)]));
    }
    return value;
}

/**
 * An answer of the JSON path as an `RpcValue`: JSON has `null` where XML-RPC has an empty string
 * (a method without a result), and nothing else the contract does not know.
 */
export function fromWire(value: unknown): RpcValue {
    if (value === null || value === undefined) {
        return '';
    }
    if (Array.isArray(value)) {
        return value.map((entry) => fromWire(entry));
    }
    if (typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, fromWire(entry)]),
        );
    }
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
        return value;
    }
    // a bigint, a symbol or a function cannot come out of JSON; said rather than swallowed
    return typeof value === 'bigint' ? value.toString() : '';
}

/** Is this stream event a device's report - and not the system confirming a value it holds? */
function isDeviceEvent(event: ValueEvent): boolean {
    return event.source === undefined || event.source === 'event';
}

/** The interfaces of an openccu-lite system, over occulite-client. */
export class LiteInterfaces implements Interfaces {
    readonly #options: LiteInterfacesOptions;
    readonly #now: () => number;
    readonly #entries = new Map<string, LiteEntry>();
    readonly #url: URL;

    #box: OccuLite | undefined;
    /** Counts the clients opened; a handler of an older client says nothing. */
    #generation = 0;
    #retryTimer: ReturnType<typeof setTimeout> | undefined;
    #attempts = 0;
    #stopping = false;
    #idle = false;
    /** Whether the running client has reached `ready` at least once. */
    #ready = false;

    constructor(options: LiteInterfacesOptions) {
        this.#options = options;
        this.#now = options.now ?? (() => Date.now());
        this.#url = new URL(options.baseUrl);
    }

    get idle(): boolean {
        return this.#idle;
    }

    /** The client in use, for a test and for the backend's values (task 68). */
    get box(): OccuLite | undefined {
        return this.#box;
    }

    /**
     * Task 82 (task 68): the state store's times of one datapoint - its last report, its last change
     * and whether a device has confirmed it since the system started. `undefined` where the store has
     * nothing (or before the first connect).
     */
    valueState(interfaceName: string, address: string, datapoint: string): ValueState | undefined {
        const found = this.#box?.values.get(datapointRef(interfaceName, address, datapoint));
        return found === undefined ? undefined : toValueState(found);
    }

    /** Task 82: {@link valueState} for every datapoint of a channel the store has, by datapoint. */
    valueStates(interfaceName: string, address: string): Record<string, ValueState> {
        const prefix = datapointRef(interfaceName, address, '');
        const states: Record<string, ValueState> = {};
        for (const [key, value] of this.#box?.values ?? []) {
            // `interface.address.KEY`: only this channel's own keys, not a longer address beginning alike
            if (key.startsWith(prefix) && !key.slice(prefix.length).includes('.')) {
                states[key.slice(prefix.length)] = toValueState(value);
            }
        }
        return states;
    }

    states(): InterfaceState[] {
        return [...this.#entries.values()].map((entry) => entry.state);
    }

    client(interfaceName: string): InterfaceLink {
        const entry = this.#entries.get(interfaceName);
        if (!entry) {
            throw configError(`interface "${interfaceName}" is not configured`);
        }
        return {
            call: (method, params = [], options = {}) => this.#call(entry, method, params, options),
        };
    }

    isConnected(interfaceName: string): boolean {
        return this.#entries.get(interfaceName)?.state.connected ?? false;
    }

    names(): string[] {
        return [...this.#entries.keys()];
    }

    resolved(interfaceName: string): ResolvedInterface | undefined {
        return this.#entries.get(interfaceName)?.target.resolved;
    }

    /**
     * Builds the entries and opens the client. Resolves once the first attempt is through - a
     * system that does not answer leaves an error in every state and is tried again; it does not
     * throw.
     */
    async start(): Promise<void> {
        const connection = this.#options.connection;
        if (connection.host === '') {
            throw configError('no CCU address configured');
        }
        const targets = interfaceTargets(connection);
        if (targets.length === 0) {
            throw configError('no interface selected');
        }
        for (const target of targets) {
            this.#addEntry(target, false);
        }
        this.#changed();
        await this.#open();
    }

    /** The system's web port, which every interface's state names. */
    get #port(): number {
        return Number(this.#url.port) || (this.#url.protocol === 'https:' ? 443 : 80);
    }

    /** One interface into the list, waiting for the system's answer. */
    #addEntry(target: InterfaceTarget, discovered: boolean, addon?: string): LiteEntry {
        const {name} = target.resolved;
        const entry: LiteEntry = {
            name,
            target,
            discovered,
            lastEvent: 0,
            state: {
                name,
                type: isKnownInterface(name) ? name : 'custom',
                protocol: target.resolved.protocol,
                host: this.#url.hostname,
                port: this.#port,
                ...(this.#url.protocol === 'https:' ? {tls: true} : {}),
                lite: true,
                ...(addon === undefined || addon === '' ? {} : {addon}),
                ...(discovered ? {discovered: true} : {}),
                connected: false,
                waiting: true,
            },
        };
        this.#entries.set(name, entry);
        return entry;
    }

    /**
     * B-107: an interface the system offers that the profile does not list. A built-in name keeps
     * its table entry (BidCos-Wired, VirtualDevices); any other name - an addon's interface process -
     * is spoken to like a user-defined interface at the path the system names.
     */
    #discover(info: InterfaceInfo): LiteEntry {
        const connection = this.#options.connection;
        const resolved = isKnownInterface(info.name)
            ? resolveInterface(info.name, {tls: connection.tls, local: connection.local === true})
            : resolveUserDefinedInterface({
                  name: info.name,
                  host: this.#url.hostname,
                  port: this.#port,
                  protocol: 'xmlrpc',
                  ...(info.url_path === undefined ? {} : {path: info.url_path}),
                  ...(this.#url.protocol === 'https:' ? {tls: true} : {}),
              });
        return this.#addEntry({resolved, host: this.#url.hostname, auth: undefined}, true, addonOf(info));
    }

    /** B-107: a discovered interface the system no longer offers - the entry goes, and its devices with it. */
    #drop(entry: LiteEntry): void {
        this.#entries.delete(entry.name);
        this.#options.onNotice('info', `${entry.name}: the system no longer offers this interface`, entry.name);
        this.#options.onRemoved?.(entry.name);
    }

    /**
     * B-107: the entries follow the system's list - every interface it offers is in, a discovered
     * one it no longer offers is out, and the providing addon is taken from where it is named.
     */
    #syncEntries(): void {
        const box = this.#box;
        if (box === undefined) {
            return;
        }
        for (const info of box.interfaces) {
            const entry = this.#entries.get(info.name);
            if (entry === undefined) {
                this.#discover(info);
                continue;
            }
            const addon = addonOf(info);
            if (addon !== undefined && entry.state.addon !== addon) {
                entry.state = {...entry.state, addon};
            }
        }
        for (const entry of [...this.#entries.values()]) {
            if (entry.discovered && !box.interfaces.some((info) => info.name === entry.name)) {
                this.#drop(entry);
            }
        }
    }

    /**
     * B-107: the interface event names no addon, and the stream's hello neither; the interface list
     * does. Asked once for an interface that appeared after the connect, best effort - the name of
     * the addon is a label in the popup, and the interface works without it.
     */
    async #learnAddon(box: OccuLite, interfaceName: string): Promise<void> {
        let list: InterfaceInfo[];
        try {
            list = await box.listInterfaces();
        } catch {
            return;
        }
        const addon = addonOf(list.find((info) => info.name === interfaceName));
        const entry = this.#entries.get(interfaceName);
        if (this.#box !== box || entry === undefined || addon === undefined || entry.state.addon === addon) {
            return;
        }
        entry.state = {...entry.state, addon};
        this.#changed();
    }

    /**
     * B-107: after a gap - another boot of the system, a stream that lost events - the interface
     * list is read again, because the client re-reads only the values: an addon installed or removed
     * meanwhile is in the list or out of it, and the stream's hello names no interface the first
     * list lacked. Best effort: a list that cannot be read leaves the one there is.
     */
    async #relist(box: OccuLite): Promise<void> {
        let list: InterfaceInfo[];
        try {
            list = await box.listInterfaces();
        } catch {
            return;
        }
        if (this.#box !== box) {
            return;
        }
        box.interfaces = list;
        this.#applyInterfaces();
    }

    /** D-31: closes the stream and forgets nothing; {@link subscribe} opens it again. */
    async unsubscribe(): Promise<void> {
        if (this.#idle || this.#entries.size === 0) {
            return;
        }
        this.#idle = true;
        this.#closeBox();
        for (const entry of this.#entries.values()) {
            entry.lastEvent = 0;
            this.#update(entry, {
                connected: false,
                error: undefined,
                idle: true,
                subscribing: false,
                unreachable: false,
                waiting: false,
                reconnecting: false,
            });
        }
        this.#changed();
        await Promise.resolve();
    }

    async subscribe(): Promise<void> {
        if (!this.#idle) {
            return;
        }
        this.#idle = false;
        for (const entry of this.#entries.values()) {
            this.#update(entry, {idle: false, waiting: true});
        }
        this.#changed();
        await this.#open();
    }

    /**
     * `interfaces.reconnect`: the user saying "try now". A client that is not up is opened again at
     * once (a token pasted after a refusal, a system that came back); one that is up re-reads the
     * interface's devices, which is all a subscription-less path has to redo.
     */
    async reconnect(interfaceName?: string): Promise<void> {
        if (interfaceName !== undefined && !this.#entries.has(interfaceName)) {
            throw configError(`interface "${interfaceName}" is not configured`);
        }
        if (
            this.#box === undefined ||
            !this.#ready ||
            this.#box.status === 'offline' ||
            this.#box.status === 'closed'
        ) {
            this.#clearRetry();
            await this.#open();
            return;
        }
        const names = interfaceName === undefined ? [...this.#entries.keys()] : [interfaceName];
        await Promise.all(names.filter((name) => this.#running(name)).map((name) => this.#connected(name)));
        this.#changed();
    }

    /** Closes the stream; nothing is de-registered, because nothing was registered. */
    async stop(): Promise<void> {
        this.#stopping = true;
        this.#clearRetry();
        this.#closeBox();
        this.#entries.clear();
        this.#options.onStateChanged([]);
        await Promise.resolve();
    }

    noteEvent(interfaceName: string, kind: 'event' | 'device' = 'event'): void {
        const entry = this.#entries.get(interfaceName);
        if (!entry) {
            return;
        }
        entry.lastEvent = this.#now();
        if (kind === 'event' && !entry.state.connected && this.#ready && this.#running(interfaceName)) {
            this.#update(entry, {connected: true, error: undefined, unreachable: false, reconnecting: false});
        }
        this.#changed();
    }

    /*
     * the client
     */

    #closeBox(): void {
        this.#box?.close();
        this.#box = undefined;
        this.#ready = false;
    }

    #clearRetry(): void {
        if (this.#retryTimer !== undefined) {
            clearTimeout(this.#retryTimer);
            this.#retryTimer = undefined;
        }
    }

    /** Opens a fresh client; the old one is closed. Resolves when it is ready or has failed. */
    async #open(): Promise<void> {
        if (this.#stopping || this.#idle) {
            return;
        }
        this.#closeBox();
        this.#clearRetry();
        const generation = ++this.#generation;
        const debug = (message: string): void => {
            this.#options.onNotice('debug', `occulite-client: ${message}`);
        };
        const options: OccuLiteOptions = {
            url: this.#options.baseUrl,
            auth: this.#options.auth ?? {token: this.#options.token},
            // occulite-client B-3: a paired token names its tier (rpc:admin), and the client would
            // take it for names-only; the transport spells the tier's rpc:read out for it
            transport: tierAwareTransport(this.#options.transport),
            // B-107: no `interfaces` - the client follows every interface the system offers, and a
            // filter would hide the `interface added` of one that appears later (an addon installed)
            // the state store at connect (task 68's timestamps); no sweep of every channel - the
            // grids read a paramset when they need it, as on a CCU, and rfd asks a BidCos device on
            // the air for each such call. No metadata: the provider follows that stream itself, and
            // the system allows two streams per token (task 196), which this and that one are.
            values: true,
            meta: false,
            // the backend lists the devices itself when an interface comes up (as after an `init`),
            // so the client is not asked to fetch them a second time
            devices: false,
            timeout: this.#options.rpcTimeoutMs ?? LITE_RPC_TIMEOUT_MS,
            connectTimeout: this.#options.connectTimeoutMs ?? LITE_CONNECT_TIMEOUT_MS,
            log: {debug, info: debug, warn: debug, error: debug},
        };
        const box = (this.#options.createClient ?? ((clientOptions) => new OccuLite(clientOptions)))(options);
        this.#box = box;
        const current = (): boolean => this.#box === box && this.#generation === generation && !this.#stopping;
        box.on('value', (event: ValueEvent) => {
            if (current() && isDeviceEvent(event)) {
                this.#options.handler.event(event.interface, event.address, event.key, fromWire(event.value));
            }
        });
        box.on(
            'devices',
            (event: {kind: string; interface: string; refs: string[]; descriptions?: LiteDeviceDescription[]}) => {
                if (current()) {
                    void this.#onDevices(box, event);
                }
            },
        );
        box.on('interface', (event: {interface: string; state: string}) => {
            if (current()) {
                this.#onInterface(event.interface, event.state);
            }
        });
        box.on('status', (event: {state: OccuLite['status']}) => {
            if (current()) {
                this.#onStatus(event.state);
            }
        });
        box.on('resync', (event: {reason: string}) => {
            if (current()) {
                this.#options.onNotice(
                    'info',
                    `the system's event stream was resynchronised (${event.reason}); the devices are read again`,
                );
                void this.#relist(box).then(() => (current() ? this.#connectAll() : undefined));
            }
        });
        box.on('error', (error: unknown) => {
            if (current()) {
                this.#options.onNotice('debug', `occulite-client: ${errorMessage(error)}`);
            }
        });
        try {
            await box.ready();
        } catch (error) {
            if (current()) {
                this.#noteFailure(error);
            }
            return;
        }
        if (!current()) {
            return;
        }
        this.#attempts = 0;
        this.#ready = true;
        if (box.mode === 'names-only') {
            // a token from the metadata store's days: it reads names and nothing else. Not tried
            // again - a token does not grow scopes by waiting - and said once, where it is fixed
            const message =
                'the API token reads names only (it lacks rpc:read): pair this application with the system, ' +
                'or grant the token more access on its API tokens page';
            for (const entry of this.#entries.values()) {
                this.#update(entry, {connected: false, error: message, waiting: false, unreachable: false});
            }
            this.#options.onNotice('error', message);
            this.#changed();
            return;
        }
        this.#options.onNotice(
            'info',
            `connected to ${box.info.implementation ?? 'the openccu-lite system'} at ${this.#options.baseUrl} ` +
                `(${box.interfaces.filter((entry) => entry.running).length} of ${String(box.interfaces.length)} interfaces running)`,
        );
        this.#applyInterfaces();
        await this.#connectAll();
    }

    /** The interface list of the client, into the states: running, stopped, or not on this system. */
    #applyInterfaces(): void {
        const box = this.#box;
        if (box === undefined) {
            return;
        }
        this.#syncEntries();
        for (const entry of this.#entries.values()) {
            const info = box.interfaces.find((candidate) => candidate.name === entry.name);
            if (info === undefined) {
                this.#update(entry, {
                    connected: false,
                    error: `${entry.name}: the system runs no such interface`,
                    absent: true,
                    unreachable: false,
                    waiting: false,
                    reconnecting: false,
                });
            } else if (!info.running) {
                this.#update(entry, {
                    connected: false,
                    error: `${entry.name}: the interface process is not running on the system`,
                    absent: false,
                    unreachable: false,
                    waiting: false,
                    reconnecting: false,
                });
            } else {
                this.#update(entry, {
                    connected: true,
                    error: undefined,
                    absent: false,
                    unreachable: false,
                    waiting: false,
                    reconnecting: false,
                });
            }
        }
        this.#changed();
    }

    #running(interfaceName: string): boolean {
        return this.#box?.interfaces.some((entry) => entry.name === interfaceName && entry.running) === true;
    }

    /** Every running interface is "connected": the backend fills its caches. */
    async #connectAll(): Promise<void> {
        await Promise.all(
            [...this.#entries.keys()].filter((name) => this.#running(name)).map((name) => this.#connected(name)),
        );
    }

    /**
     * The counterpart of a successful `init`: the backend lists the devices and the service
     * messages. `subscribing` while it runs, so the UI says so until the grids are complete.
     */
    async #connected(interfaceName: string): Promise<void> {
        const entry = this.#entries.get(interfaceName);
        const box = this.#box;
        if (entry === undefined || box === undefined) {
            return;
        }
        entry.lastEvent = this.#now();
        this.#update(entry, {
            connected: true,
            error: undefined,
            subscribing: true,
            waiting: false,
            reconnecting: false,
            absent: false,
            unreachable: false,
        });
        this.#changed();
        try {
            await this.#options.onConnected?.(interfaceName);
        } finally {
            if (this.#box === box && this.#entries.get(interfaceName) === entry) {
                this.#update(entry, {subscribing: false});
                this.#changed();
            }
        }
    }

    /** A failed connect: what it was, said once, and the next attempt where one makes sense. */
    #noteFailure(error: unknown): void {
        const code = error instanceof OccuLiteError ? error.code : '';
        const message = errorMessage(error);
        const first = this.#attempts === 0;
        this.#attempts += 1;
        let text: string;
        let retry = true;
        let unreachable = false;
        switch (code) {
            case 'unauthenticated':
                if (this.#options.auth === undefined) {
                    text = `the openccu-lite system at ${this.#options.baseUrl} refuses the API token: pair this application with it again, or check the token`;
                    retry = false;
                } else {
                    // B-116: the addon's own token, which the system mints anew at each of its
                    // starts - the next attempt reads the file again
                    text = `the openccu-lite system at ${this.#options.baseUrl} refuses the addon's API token (the system restarted?): it is read again and tried once more`;
                }
                break;
            case 'certificate':
                text = `the certificate of ${this.#options.baseUrl} is not trusted: ${message}`;
                retry = false;
                break;
            case 'unsupported':
                text = `${this.#options.baseUrl}: ${message}`;
                break;
            default:
                text = `${this.#options.baseUrl} does not answer: ${message}`;
                unreachable = true;
        }
        for (const entry of this.#entries.values()) {
            this.#update(entry, {
                connected: false,
                error: text,
                unreachable,
                waiting: retry && unreachable,
                reconnecting: false,
                subscribing: false,
            });
        }
        this.#changed();
        this.#options.onNotice(first ? (retry ? 'warn' : 'error') : 'debug', text);
        if (!retry || this.#stopping || this.#idle) {
            return;
        }
        const delays = this.#options.retryDelaysMs ?? LITE_RETRY_DELAYS_MS;
        const delay = delays[Math.min(this.#attempts - 1, delays.length - 1)] ?? 60_000;
        const timer = setTimeout(() => {
            this.#retryTimer = undefined;
            void this.#open();
        }, delay);
        if (typeof timer.unref === 'function') {
            timer.unref();
        }
        this.#retryTimer = timer;
    }

    /*
     * the stream
     */

    #onStatus(status: OccuLite['status']): void {
        switch (status) {
            case 'degraded':
                // the stream is being reopened; the requests still work, so the state says
                // "reconnecting" rather than "gone" - which is what a lost subscription is on a CCU
                for (const entry of this.#entries.values()) {
                    if (entry.state.connected) {
                        this.#update(entry, {connected: false, reconnecting: true});
                    }
                }
                this.#changed();
                break;
            case 'ready':
                if (this.#ready) {
                    // back from `degraded`: the client resumed the stream, or re-read after a gap
                    // (then `resync` follows and the devices are read again)
                    this.#applyInterfaces();
                }
                break;
            case 'offline': {
                if (this.#options.auth !== undefined) {
                    // B-116: the client read the token file again and was still refused - the
                    // system is minting it right now, or minted none: a fresh connect on the
                    // retry schedule, which reads the file once more
                    this.#ready = false;
                    this.#noteFailure(new OccuLiteError('unauthenticated', 'the event stream was refused'));
                    break;
                }
                const message = `the openccu-lite system at ${this.#options.baseUrl} refuses the API token: pair this application with it again, or check the token`;
                for (const entry of this.#entries.values()) {
                    this.#update(entry, {connected: false, error: message, reconnecting: false, waiting: false});
                }
                this.#changed();
                this.#options.onNotice('error', message);
                break;
            }
            default:
                break;
        }
    }

    /** An interface process came up, went down, or the system gained or lost an interface. */
    #onInterface(interfaceName: string, state: string): void {
        let entry = this.#entries.get(interfaceName);
        const box = this.#box;
        if (entry === undefined) {
            // B-107: an interface the system gained after the connect - an addon installed or
            // switched on. The client has put it into its list; it is followed from now on.
            const info = box?.interfaces.find((candidate) => candidate.name === interfaceName);
            if (!this.#ready || box === undefined || info === undefined || state === 'removed') {
                return;
            }
            entry = this.#discover(info);
            this.#changed();
            if (addonOf(info) === undefined) {
                void this.#learnAddon(box, interfaceName);
            }
            if (state === 'down') {
                this.#applyInterfaces();
                return;
            }
        }
        switch (state) {
            case 'up':
            case 'added':
            case 'restarted':
                if (this.#ready) {
                    this.#options.onNotice('info', `${interfaceName}: the interface process is up`, interfaceName);
                    void this.#connected(interfaceName);
                }
                break;
            case 'down':
                this.#update(entry, {
                    connected: false,
                    error: `${interfaceName}: the interface process is not running on the system`,
                    reconnecting: false,
                    absent: false,
                });
                this.#changed();
                this.#options.onNotice('warn', `${interfaceName}: the interface process is down`, interfaceName);
                break;
            case 'removed':
                if (entry.discovered) {
                    this.#drop(entry);
                    this.#changed();
                    break;
                }
                this.#update(entry, {
                    connected: false,
                    error: `${interfaceName}: the system runs no such interface`,
                    absent: true,
                    reconnecting: false,
                });
                this.#changed();
                break;
            default:
                break;
        }
    }

    /** A device callback of the CCU, as the stream reports it. */
    async #onDevices(
        box: OccuLite,
        event: {kind: string; interface: string; refs: string[]; descriptions?: LiteDeviceDescription[]},
    ): Promise<void> {
        const handler = this.#options.handler;
        const addresses = event.refs.map((ref) => parseRef(ref).address);
        switch (event.kind) {
            case 'new': {
                let descriptions = event.descriptions;
                if (descriptions === undefined) {
                    // the live event carries the addresses only; the descriptions come from listDevices
                    try {
                        const wanted = new Set(addresses);
                        const list = await box.call<LiteDeviceDescription[]>(event.interface, 'listDevices');
                        descriptions = (Array.isArray(list) ? list : []).filter((entry) => wanted.has(entry.ADDRESS));
                    } catch (error) {
                        this.#options.onNotice(
                            'warn',
                            `${event.interface}: listDevices after newDevices failed: ${errorMessage(error)}`,
                            event.interface,
                        );
                        return;
                    }
                    if (this.#box !== box) {
                        return;
                    }
                }
                handler.newDevices(
                    event.interface,
                    descriptions.map((entry) => normaliseDescription(entry as unknown as DeviceDescription)),
                );
                break;
            }
            case 'deleted':
                handler.deleteDevices(event.interface, addresses);
                break;
            case 'replaced':
                if (addresses.length >= 2) {
                    handler.replaceDevice(event.interface, addresses[0] ?? '', addresses[1] ?? '');
                }
                break;
            case 'readded':
                handler.readdedDevice(event.interface, addresses);
                break;
            case 'updated':
                for (const address of addresses) {
                    handler.updateDevice(event.interface, address, 0);
                }
                break;
            default:
                break;
        }
    }

    /*
     * requests
     */

    async #call(
        entry: LiteEntry,
        method: string,
        params: readonly RpcOutValue[],
        options: RpcCallOptions,
    ): Promise<RpcValue> {
        // resolved before the first await: the context that asked is the one that counts (task 48)
        const origin = options.origin ?? this.#options.originOf?.() ?? 'background';
        const started = this.#now();
        const box = this.#box;
        try {
            if (box === undefined) {
                throw connectionError(`${entry.name}: not connected to the openccu-lite system`);
            }
            const typed = box.capabilities.json_double === true;
            const wire = params.map((value) => toWire(value, typed));
            const result = fromWire(
                options.timeoutMs === undefined
                    ? await box.call(entry.name, method, wire)
                    : await callWithin(box, entry.name, method, wire, options.timeoutMs),
            );
            this.#record(entry.name, method, params, started, origin, {ok: true, result});
            return result;
        } catch (error) {
            const failure = this.#asBackendError(entry.name, method, error);
            this.#record(entry.name, method, params, started, origin, {ok: false, error: failure.message});
            throw failure;
        }
    }

    /**
     * What occulite-client threw, as the backend knows it: a fault of the interface process keeps its
     * code (`kind: 'rpc'`); a scope the token lacks is a matter of the configuration (`kind:
     * 'config'`), said per call and never as a lost connection - the interface is fine, the token
     * may read but not switch (task 78's tiers); everything else is the connection's.
     */
    #asBackendError(interfaceName: string, method: string, error: unknown): BackendError {
        if (error instanceof BackendError) {
            return error;
        }
        if (error instanceof OccuLiteError) {
            switch (error.code) {
                case 'rpc-fault':
                    return rpcFaultError(interfaceName, {faultCode: error.faultCode ?? -1, faultString: error.message});
                case 'forbidden':
                    return configError(
                        `${interfaceName}: the API token may not call ${method}` +
                            (error.scope === undefined ? '' : ` (it lacks ${error.scope})`) +
                            ' - pair this application with the system again with more access, or grant it on the API tokens page',
                    );
                case 'unauthenticated':
                    return configError(`${interfaceName}: the openccu-lite system refuses the API token`);
                case 'timeout':
                    return connectionError(`${interfaceName}: ${method} timed out`, error);
                default:
                    return connectionError(`${interfaceName}: ${error.message}`, error);
            }
        }
        return connectionError(`${interfaceName}: ${errorMessage(error)}`, error);
    }

    #record(
        interfaceName: string,
        method: string,
        params: readonly RpcOutValue[],
        started: number,
        origin: RpcOrigin,
        outcome: {ok: true; result: RpcValue} | {ok: false; error: string},
    ): void {
        this.#options.onCall?.({
            interfaceName,
            method,
            params: [...params],
            ok: outcome.ok,
            ...(outcome.ok ? {result: outcome.result} : {error: outcome.error}),
            durationMs: Math.max(0, this.#now() - started),
            timestamp: started,
            origin,
        });
    }

    /*
     * state
     */

    #changed(): void {
        this.#options.onStateChanged(this.states());
    }

    #update(
        entry: LiteEntry,
        changes: {
            connected?: boolean;
            error?: string | undefined;
            absent?: boolean;
            unreachable?: boolean;
            subscribing?: boolean;
            idle?: boolean;
            waiting?: boolean;
            reconnecting?: boolean;
        },
    ): void {
        const state: InterfaceState = {
            ...entry.state,
            ...(changes.connected === undefined ? {} : {connected: changes.connected}),
            ...(entry.lastEvent > 0 ? {lastEvent: entry.lastEvent} : {}),
        };
        for (const key of ['absent', 'unreachable', 'subscribing', 'idle', 'waiting', 'reconnecting'] as const) {
            const value = changes[key];
            if (value === true) {
                state[key] = true;
            } else if (value === false) {
                Reflect.deleteProperty(state, key);
            }
        }
        if ('error' in changes) {
            if (changes.error === undefined) {
                delete (state as {error?: string}).error;
            } else {
                state.error = changes.error;
            }
        }
        entry.state = state;
    }
}

/**
 * B-107: the addon that provides an interface, from the system's interface list (occulited task
 * 169). occulite-client passes the field through without naming it in its type.
 */
function addonOf(info: InterfaceInfo | undefined): string | undefined {
    const addon = (info as {addon?: unknown} | undefined)?.addon;
    return typeof addon === 'string' && addon !== '' ? addon : undefined;
}

/** The client's view of a stored value, without the value: what the grids show beside it (task 82). */
function toValueState(value: Value): ValueState {
    return {
        ts: value.ts,
        ...(value.lc === undefined ? {} : {lc: value.lc}),
        confirmed: value.confirmed,
        ...(value.source === undefined ? {} : {source: value.source}),
    };
}
