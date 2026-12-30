/**
 * D-40: which metadata provider is in charge, and everything the backend calls on it.
 *
 * The selection is openccu-lite's rule and no other: **`GET /api/meta/v1/version` on the configured
 * host**, once per connect. A box answers with `{"api":"meta",…}` and its store is used; a CCU
 * answers 404 or HTML and everything stays as it was. No `/VERSION` sniffing, no host names, no
 * ports - a user who moves a profile between a CCU and a box must not have to edit anything
 * (their invariant 2). `metaProvider: 'local'` skips the probe, `'occulite'` insists on the box.
 * Task 27 adds the third answer: with no box, a ReGa that is on and answered
 * (`options.rega.available`) becomes the store - its rooms and functions are the CCU's own - and
 * `'rega'` insists on that.
 *
 * The service is also where the store's identity meets this application's. The store keys objects
 * by **ref** (`<interface>.<address>`); the grids, the caches and the whole existing API key names
 * by address, because a Homematic address is unique across the interfaces of one CCU in practice.
 * So the ref is resolved here, in one place, from the device caches - and never guessed anywhere
 * else.
 */

import path from 'node:path';

import {
    makeRef,
    parseRef,
    planAssignment,
    slugId,
    summarise,
    type ConnectionConfig,
    type MetaDocument,
    type MetaEnum,
    type MetaHmipKeyDecline,
    type MetaHmipPairing,
    type MetaHmipPairingAttempts,
    type MetaImportMode,
    type MetaNodePatch,
    type MetaObjectView,
    type MetaState,
    type MetaVersion,
    type SystemCertificateProblem,
} from '@homematic-manager/core';
import type {Auth, Transport} from 'occulite-client';
import {nodeAuth} from 'occulite-client/node';

import type {NameStore} from '../cache/names.js';
import {validationError} from '../errors.js';
import {LocalMetaProvider} from './localProvider.js';
import {OcculiteProvider} from './occuliteProvider.js';
import type {MetadataProvider, MetaMembershipEntry} from './provider.js';
import {RegaMetaProvider, type RegaScriptRunner} from './regaProvider.js';
import {
    DETECT_TIMEOUT_MS,
    SystemLink,
    detectSystem,
    hmipKeyDeclinesOf,
    hmipPairingAttemptsOf,
    transportFor,
    type MetaDetection,
} from './system.js';

/** Task 88: openccu-lite's Status page warnings, where `hmip-key-declined` is one. */
const WARNINGS_PATH = '/api/system/v1/warnings';
/** Task 88: the pairing dialog asks every five seconds; an answer later than that is no use to it. */
const WARNINGS_TIMEOUT_MS = 5_000;
/** Task 88: openccu-lite's HmIP pairing attempts, read from hmipserver's lines (occulited task 158). */
const PAIRING_ATTEMPTS_PATH = '/api/system/v1/radio/hmip/pairing';

/** What the service needs to know about ReGa to offer it as a provider (task 27). */
export interface MetaRegaLink {
    /** ReGa is on and has answered at least once - the `auto` choice takes it only then. */
    readonly available: boolean;
    readonly exec: RegaScriptRunner;
}

/** One name to set, as the rest of the backend spells it: by address. */
export interface MetaNameChange {
    readonly address: string;
    readonly name: string;
}

export interface MetaServiceOptions {
    readonly connection: ConnectionConfig;
    /** The profile directory; the `local` store lives in it. */
    readonly dataDir: string;
    /** The per-CCU cache directory; the box's last snapshot lives in it. */
    readonly cacheDir: string;
    /** The name cache the whole application reads; the provider's names are applied to it. */
    readonly names: NameStore;
    /** Which interface a device or channel address belongs to, from the device caches. */
    readonly interfaceOf: (address: string) => string | undefined;
    /** The addresses of a device's channels as the interface reports them; empty when it is not known. */
    readonly channelsOf?: (interfaceName: string, device: string) => readonly string[];
    /**
     * The ReGa of this connection, when it is switched on; absent otherwise. `auto` picks it when
     * there is no box and it answered, `rega` insists on it.
     */
    readonly rega?: MetaRegaLink | undefined;
    /** The document changed: names, enums or objects. */
    readonly onChanged: () => void;
    readonly onStateChanged: (state: MetaState) => void;
    readonly onNotice: (level: 'info' | 'warn' | 'error', message: string) => void;
    /**
     * B-62: what the connection's own host answered to `GET /api/meta/v1/version`, when the connect
     * has already asked it (to know whether the host is an openccu-lite system, which has no
     * ReGa). `answer` is undefined for a CCU. Reused here when the store is that host, so the
     * common case probes once; a store at another `metaUrl` is still probed on its own.
     */
    readonly hostProbe?: HostProbe | undefined;
    /**
     * Injected by the tests: the local token file (occulite-client's `LOCAL_TOKEN_FILE` otherwise),
     * and a `fetch` in place of the transport that carries the profile's certificate trust.
     */
    readonly localTokenFile?: string | undefined;
    readonly fetch?: typeof globalThis.fetch;
    readonly detectTimeoutMs?: number;
}

/**
 * A session id as the box hands it over: `@xxxxxxxxxx@`, the CCU convention, or bare.
 *
 * The API accepts both spellings; this normalises to the bare one so that one shape goes on the
 * wire and a log line stays readable.
 */
export function normaliseSid(value: string | undefined): string | undefined {
    const bare = (value ?? '').replace(/^@|@$/g, '').trim();
    return /^[0-9a-zA-Z]{6,64}$/.test(bare) ? bare : undefined;
}

/**
 * The box's local token, or `undefined` when there is no file - which is every installation that
 * is not the addon on an openccu-lite box. On the box it is the token for programs running there:
 * it reads everything and writes nothing, on purpose (the addon reads as itself and writes as the
 * person looking at the page). Read by occulite-client's credential resolution; never throws.
 */
export async function readLocalToken(file?: string): Promise<string | undefined> {
    const found = await nodeAuth({local: true}, file === undefined ? {} : {localTokenFile: file}).resolve('start');
    return found.token;
}

/**
 * B-62, B-67: what the connect found at the host - the version answer (undefined for a CCU), the
 * base URL after the system's redirect to `https://`, and the certificate problem there.
 */
export interface HostProbe {
    readonly answer: MetaVersion | undefined;
    readonly baseUrl?: string;
    readonly certificate?: SystemCertificateProblem;
}

/**
 * The base URL of the connection's own host: `http://127.0.0.1` for the addon on the box itself
 * (`local`, where everything is behind the loopback lighttpd), else the configured host with the
 * scheme the profile uses for the CCU; `''` without a host.
 *
 * B-62 asks this URL whether the host is an openccu-lite system. Never `metaUrl`: that names the
 * store, which may be another system altogether (a CCU3 with ReGa whose rooms live on an
 * openccu-lite, D-40).
 */
export function hostBaseUrl(connection: ConnectionConfig): string {
    if (connection.local === true) {
        return 'http://127.0.0.1';
    }
    const host = connection.host.trim();
    if (host === '') {
        return '';
    }
    return `${connection.tls ? 'https' : 'http'}://${host}`;
}

/**
 * The base URL of the box.
 *
 * The connection's own host (`hostBaseUrl`) unless `metaUrl` overrides it, for a store on another
 * system, a reverse proxy on a strange port and for the integration tests.
 */
export function metaBaseUrl(connection: ConnectionConfig): string {
    const configured = (connection.metaUrl ?? '').trim();
    if (configured !== '') {
        return configured.replace(/\/$/, '');
    }
    return hostBaseUrl(connection);
}

/** Everything the metadata store is, for one connection. */
export class MetaService {
    readonly #options: MetaServiceOptions;
    #provider: MetadataProvider;
    /** `auto` chose ReGa: the first read decides whether it stays (found by the e2e suite). */
    #autoRega = false;
    #version: MetaVersion | undefined;
    /** B-67: where the box answered - the `https://` URL when the configured one redirected there. */
    #boxUrl: string | undefined;
    /** B-67: the host's `https://` presented a certificate nothing trusts. */
    #certificate: SystemCertificateProblem | undefined;
    /** The session of the person looking at the page; writes go out as this one. */
    #sessionCredential: string | undefined;
    #localToken: string | undefined;
    /** B-67: the transport with the profile's certificate trust (occulite-client's, task 72). */
    readonly #transport: Transport;

    private constructor(options: MetaServiceOptions, provider: MetadataProvider, version?: MetaVersion) {
        this.#options = options;
        this.#provider = provider;
        this.#version = version;
        this.#transport = transportFor({fetch: options.fetch, trust: options.connection.systemTrust});
    }

    /**
     * Probes the box and builds the provider that fits.
     *
     * Never throws: a probe that fails means "no box", which is what every CCU, every Homegear and
     * every desktop answers, and the `local` provider is a complete answer to it.
     */
    static async create(options: MetaServiceOptions): Promise<MetaService> {
        const choice = options.connection.metaProvider ?? 'auto';
        const localToken = await readLocalToken(options.localTokenFile);
        const service = new MetaService(options, placeholderProvider(options));
        service.#localToken = localToken;

        if (choice === 'local') {
            service.#provider = service.#buildLocal();
            return service;
        }
        if (choice === 'rega') {
            if (options.rega === undefined) {
                options.onNotice(
                    'warn',
                    'the profile asks for ReGa as the store of rooms and functions, but ReGa is switched off: ' +
                        'names and rooms stay in this profile',
                );
                service.#provider = service.#buildLocal();
                return service;
            }
            service.#provider = service.#buildRega(options.rega);
            return service;
        }
        const configuredUrl = metaBaseUrl(options.connection);
        const detection: MetaDetection | undefined =
            configuredUrl === ''
                ? undefined
                : options.hostProbe !== undefined && configuredUrl === hostBaseUrl(options.connection)
                  ? {
                        baseUrl: options.hostProbe.baseUrl ?? configuredUrl,
                        answered: options.hostProbe.answer !== undefined,
                        ...(options.hostProbe.answer === undefined ? {} : {version: options.hostProbe.answer}),
                        ...(options.hostProbe.certificate === undefined
                            ? {}
                            : {certificate: options.hostProbe.certificate}),
                    }
                  : await detectSystem(service.#transport, configuredUrl, options.detectTimeoutMs ?? DETECT_TIMEOUT_MS);
        const version = detection?.version;
        // B-67: the system answered at the https:// URL it redirected to; every later call goes there
        const baseUrl = detection?.baseUrl ?? configuredUrl;
        if (detection?.certificate !== undefined) {
            service.#certificate = detection.certificate;
            options.onNotice(
                'warn',
                `${configuredUrl} redirects to ${detection.certificate.url}, whose certificate is not trusted ` +
                    `(${detection.certificate.code}): whether it is an openccu-lite system is not known until ` +
                    'its certificate or CA is trusted in the settings',
            );
        }
        if (version === undefined) {
            if (choice === 'occulite') {
                options.onNotice(
                    'warn',
                    `no openccu-lite metadata API at ${baseUrl || 'the configured host'}: the profile asks for it, ` +
                        'so names and rooms stay in this profile until the box answers',
                );
            }
            if (options.rega?.available === true) {
                options.onNotice('info', 'rooms and functions come from ReGa');
                service.#provider = service.#buildRega(options.rega);
                service.#autoRega = true;
                return service;
            }
            service.#provider = service.#buildLocal();
            return service;
        }
        service.#version = version;
        service.#boxUrl = baseUrl;
        options.onNotice(
            'info',
            `openccu-lite detected at ${baseUrl} (${version.implementation ?? 'metadata API v1'}): ` +
                'names, rooms and functions come from the box',
        );
        service.#provider = service.#buildOcculite(baseUrl, version);
        return service;
    }

    get kind(): 'local' | 'occulite' | 'rega' {
        return this.#provider.kind;
    }

    /** True when this connection talks to an openccu-lite box. */
    get onBox(): boolean {
        return this.#provider.kind === 'occulite';
    }

    state(): MetaState {
        return this.#decorate(this.#provider.state());
    }

    /** B-67: every state that leaves the service carries the certificate problem, while there is one. */
    #decorate(state: MetaState): MetaState {
        return this.#certificate === undefined ? state : {...state, certificate: this.#certificate};
    }

    #stateChanged = (state: MetaState): void => {
        this.#options.onStateChanged(this.#decorate(state));
    };

    document(): MetaDocument {
        return this.#provider.document();
    }

    enums(): Readonly<Record<string, MetaEnum>> {
        return this.#provider.document().enums;
    }

    /** Every object as the UI shows it: the name, the paths, and the paths as names. */
    objects(): Record<string, MetaObjectView> {
        const document = this.#provider.document();
        const views: Record<string, MetaObjectView> = {};
        for (const [ref, object] of Object.entries(document.objects)) {
            const summary = summarise(document.enums, object);
            views[ref] = {
                name: summary.name,
                enums: [...object.enums],
                rooms: [...summary.rooms],
                functions: [...summary.functions],
                ...(summary.orphaned ? {orphaned: true} : {}),
            };
        }
        return views;
    }

    async start(): Promise<void> {
        await this.#provider.start();
        if (this.#autoRega && !this.#provider.state().reachable) {
            // ReGa answered `getChannels` but not the rooms-and-functions script - hm-simulator's
            // mock, or a ReGa that runs no script at all. `auto` promised a store that works, so
            // this is the profile's; a profile that says `rega` insists and stays unreachable.
            this.#autoRega = false;
            await this.#provider.stop();
            this.#options.onNotice(
                'warn',
                'rooms and functions stay in this profile: ReGa did not answer the script that reads them',
            );
            this.#provider = this.#buildLocal();
            await this.#provider.start();
            this.#options.onStateChanged(this.state());
        }
        this.applyNames();
    }

    async stop(): Promise<void> {
        await this.#provider.stop();
    }

    /** Reads the store again - what `meta.refresh` is, and what a ReGa without a change stream needs. */
    async refresh(): Promise<void> {
        await this.#provider.refresh();
    }

    /**
     * The session the addon should write as (openccu-lite's embedding contract: `?sid=@…@`).
     *
     * Reads keep using the box's local token, which is read-only by design; a write is attributed
     * to the person who opened the page. Without a session the writes go out with whatever the
     * reads use, which on the box means the box answers 403 and the UI says so.
     */
    setSessionCredential(sid: string | undefined): void {
        const next = normaliseSid(sid);
        if (next === this.#sessionCredential) {
            return;
        }
        this.#sessionCredential = next;
        // On the box this is the moment the addon learns who is looking at the page, and without a
        // local token file it is the moment it gets a credential at all - so read everything again
        // rather than wait for the event stream's next reconnect. Never awaited and never thrown:
        // the caller is an HTTP request handler, and a box that refuses is a state, not an error.
        void this.#provider.refresh();
    }

    /** Copies the store's names into the name cache. Returns true when anything changed. */
    applyNames(): boolean {
        const document = this.#provider.document();
        const entries: {address: string; name: string}[] = [];
        for (const [ref, object] of Object.entries(document.objects)) {
            const parsed = parseRef(ref);
            if (parsed) {
                entries.push({address: parsed.address, name: object.name});
            }
        }
        return this.#options.names.applyMeta(entries);
    }

    /*
     * writes
     */

    /** The rename: what `names.set` writes into the store after the local cache has it. */
    async setNames(entries: readonly MetaNameChange[]): Promise<void> {
        const named = entries
            .map((entry) => ({ref: this.refFor(entry.address), name: entry.name}))
            .filter((entry): entry is {ref: string; name: string} => entry.ref !== undefined);
        if (named.length === 0) {
            return;
        }
        await this.#provider.setNames(named);
    }

    async setMembership(entries: readonly MetaMembershipEntry[]): Promise<void> {
        await this.#provider.setMembership(entries);
    }

    /**
     * The interaction of the whole feature: select rows, assign them to a room.
     *
     * One revision for the whole selection - the store is asked once with the complete membership
     * of every object, not once per object, so a consumer of the change stream sees one change and
     * the box writes its file once.
     *
     * A device row stands for its channels (B-117, `planAssignment` in core): the store never invents
     * objects, but it does hold metadata about an address the interface reports, so a channel without
     * an entry gets one here, with the name the application already shows.
     */
    async assign(refs: readonly string[], nodePath: string, on: boolean): Promise<void> {
        if (this.#provider.kind === 'rega') {
            await this.#assignRega(refs, nodePath, on);
            return;
        }
        const entries = planAssignment(this.#provider.document().objects, refs, nodePath, on, (ref) =>
            this.#channelsOf(ref),
        );
        await this.setMembership(
            entries.map(({ref, paths, isNew}) => ({ref, paths, ...(isNew ? {name: this.#shownName(ref)} : {})})),
        );
    }

    /** A device's channels as its interface reports them, as refs. */
    #channelsOf(ref: string): string[] {
        const parsed = parseRef(ref);
        if (parsed === undefined) {
            return [];
        }
        const channels = this.#options.channelsOf?.(parsed.interfaceName, parsed.address) ?? [];
        return channels.map((address) => makeRef(parsed.interfaceName, address));
    }

    #shownName(ref: string): string {
        const parsed = parseRef(ref);
        return (parsed ? this.#options.names.get(parsed.address) : undefined) ?? parsed?.address ?? ref;
    }

    async #assignRega(refs: readonly string[], nodePath: string, on: boolean): Promise<void> {
        const document = this.#provider.document();
        const entries: MetaMembershipEntry[] = [];
        for (const ref of channelsOfDevices(refs, document)) {
            const object = document.objects[ref];
            const current = object?.enums ?? [];
            if (current.includes(nodePath) === on || (object === undefined && !on)) {
                continue;
            }
            if (object === undefined) {
                await this.#provider.setNames([{ref, name: this.#shownName(ref)}]);
            }
            entries.push({ref, paths: on ? [...current, nodePath] : current.filter((path) => path !== nodePath)});
        }
        await this.setMembership(entries);
    }

    async createEnum(id: string, name: Readonly<Record<string, string>>): Promise<void> {
        await this.#provider.createEnum(id, name);
    }

    async updateEnum(id: string, name: Readonly<Record<string, string>>): Promise<void> {
        await this.#provider.updateEnum(id, name);
    }

    async deleteEnum(id: string, detach: boolean): Promise<void> {
        await this.#provider.deleteEnum(id, detach);
    }

    /**
     * A node under a parent. The id is derived from the name and never changes afterwards, which is
     * what keeps every membership pointing at the same node when the room is renamed.
     */
    async createNode(
        enumId: string,
        parent: string | null | undefined,
        name: string,
        options: {readonly icon?: string; readonly position?: number} = {},
    ): Promise<string> {
        const document = this.#provider.document();
        const definition = document.enums[enumId];
        if (!definition) {
            throw validationError(`${enumId} is not a taxonomy of this store`);
        }
        const siblings = siblingIds(definition, parent, enumId);
        const id = slugId(name, siblings);
        return this.#provider.createNode(enumId, parent ?? null, id, name, options);
    }

    async updateNode(nodePath: string, patch: MetaNodePatch): Promise<void> {
        await this.#provider.updateNode(nodePath, patch);
    }

    async deleteNode(nodePath: string, detach: boolean): Promise<void> {
        await this.#provider.deleteNode(nodePath, detach);
    }

    async import(document: unknown, mode: MetaImportMode): Promise<void> {
        await this.#provider.import(document, mode);
    }

    /**
     * The ref of an address: the interface that reports it, or the one the store already uses.
     *
     * The second half matters after a restart with the box unreachable, and for a channel of a
     * device that has just been deleted: the store still has the entry, and a rename of it should
     * go to the same ref rather than to a new one.
     */
    refFor(address: string): string | undefined {
        const interfaceName = this.#options.interfaceOf(address);
        if (interfaceName !== undefined && interfaceName !== '') {
            return makeRef(interfaceName, address);
        }
        for (const ref of Object.keys(this.#provider.document().objects)) {
            if (parseRef(ref)?.address === address) {
                return ref;
            }
        }
        return undefined;
    }

    #link(baseUrl: string): SystemLink {
        return new SystemLink({
            baseUrl,
            transport: this.#transport,
            readCredential: () => this.#readCredential(),
            writeCredential: () => this.#writeCredential(),
        });
    }

    /**
     * Reads: the configured API token, else the box's local token, else the session.
     *
     * The token in the profile wins because it is the one a user off the box configured on purpose;
     * the local token is what an addon has without anybody configuring anything.
     */
    #readCredential(): Auth | undefined {
        const configured = (this.#options.connection.metaToken ?? '').trim();
        if (configured !== '') {
            return {token: configured};
        }
        if (this.#localToken !== undefined) {
            return {token: this.#localToken};
        }
        return this.#sessionCredential === undefined ? undefined : {session: this.#sessionCredential};
    }

    /** Writes: the user's session first - the local token may not write, and should not. */
    #writeCredential(): Auth | undefined {
        if (this.#sessionCredential !== undefined) {
            return {session: this.#sessionCredential};
        }
        const configured = (this.#options.connection.metaToken ?? '').trim();
        if (configured !== '') {
            return {token: configured};
        }
        return this.#localToken === undefined ? undefined : {token: this.#localToken};
    }

    #buildLocal(): MetadataProvider {
        return new LocalMetaProvider({
            file: path.join(this.#options.dataDir, 'meta.json'),
            onChanged: () => {
                this.applyNames();
                this.#options.onChanged();
            },
            onStateChanged: this.#stateChanged,
            onNotice: this.#options.onNotice,
        });
    }

    #buildRega(rega: MetaRegaLink): MetadataProvider {
        const language = this.#options.connection.language;
        return new RegaMetaProvider({
            exec: rega.exec,
            interfaceOf: this.#options.interfaceOf,
            // the stock rooms are shown the way the WebUI shows them; `auto` and Turkish (which
            // the WebUI does not have) fall back to the CCU's own German
            language: language === 'en' ? 'en' : 'de',
            onChanged: () => {
                this.applyNames();
                this.#options.onChanged();
            },
            onStateChanged: this.#stateChanged,
            onNotice: this.#options.onNotice,
        });
    }

    #buildOcculite(baseUrl: string, version: MetaVersion): MetadataProvider {
        return new OcculiteProvider({
            system: this.#link(baseUrl),
            cacheFile: path.join(this.#options.cacheDir, 'occulite-meta.json'),
            ...(version.implementation === undefined ? {} : {implementation: version.implementation}),
            onChanged: () => {
                this.applyNames();
                this.#options.onChanged();
            },
            onStateChanged: this.#stateChanged,
            onNotice: this.#options.onNotice,
        });
    }

    /** The version the box answered with, for the settings dialog and the log. */
    get version(): MetaVersion | undefined {
        return this.#version;
    }

    /**
     * Task 66: what the system says about HmIP pairing, read afresh - the system derives it from
     * its files on every call, so a key-mode switch or a scanned key shows in the next answer.
     * `undefined` on every connection without a system (a CCU, ReGa, the profile's own store), on
     * a system from before openccu-lite task 192 and on one that does not answer right now: the
     * pairing dialog then offers what it always offered. Never throws.
     */
    async hmipPairing(): Promise<MetaHmipPairing | undefined> {
        const baseUrl = this.boxUrl;
        if (baseUrl === undefined || baseUrl === '') {
            return undefined;
        }
        const found = await detectSystem(this.#transport, baseUrl, this.#options.detectTimeoutMs ?? DETECT_TIMEOUT_MS);
        return found.version?.hmip;
    }

    /**
     * Task 88: the devices whose HmIP inclusion the system declined for a wrong key - its warning
     * `hmip-key-declined` (openccu-lite task 201), read afresh from `GET /api/system/v1/warnings`
     * with the system API's credential (the person's session, else the profile's token; the
     * addon's local token is refused there, and that is "nothing to say" as well). `undefined` on
     * every connection without a system, on a system without the route and on one that does not
     * answer: the pairing dialog then says what it always said. Never throws.
     */
    async hmipKeyDeclines(): Promise<MetaHmipKeyDecline[] | undefined> {
        const link = this.boxLink();
        if (link === undefined) {
            return undefined;
        }
        try {
            return hmipKeyDeclinesOf(
                await link.client('write').request('GET', WARNINGS_PATH, undefined, {timeout: WARNINGS_TIMEOUT_MS}),
            );
        } catch {
            return undefined;
        }
    }

    /**
     * Task 88: why the system's HmIP pairings went the way they did - `GET
     * /api/system/v1/radio/hmip/pairing[?since=]` (occulited task 158, `system:read`), with the
     * system API's credential as the warnings. `since` is the `now` of an earlier answer.
     * `undefined` on every connection without a system, on a system without the route (404: an
     * openccu-lite before 2.0.0-beta.11), on a refused credential and on no answer: the pairing
     * dialog then asks the warnings, and after them says what it always said. Never throws.
     */
    async hmipPairingAttempts(since?: string): Promise<MetaHmipPairingAttempts | undefined> {
        const link = this.boxLink();
        if (link === undefined) {
            return undefined;
        }
        const path =
            since === undefined || since === ''
                ? PAIRING_ATTEMPTS_PATH
                : `${PAIRING_ATTEMPTS_PATH}?since=${encodeURIComponent(since)}`;
        try {
            return hmipPairingAttemptsOf(
                await link.client('write').request('GET', path, undefined, {timeout: WARNINGS_TIMEOUT_MS}),
            );
        } catch {
            return undefined;
        }
    }

    /**
     * Task 57: the box's base URL while the store is the box's - where its other APIs live too.
     * `undefined` on every connection without a box, which is what keeps the heating groups off a
     * CCU: nothing there is ever asked.
     */
    get boxUrl(): string | undefined {
        return this.#provider.kind === 'occulite' ? (this.#boxUrl ?? metaBaseUrl(this.#options.connection)) : undefined;
    }

    /**
     * Task 57: the box's other APIs, while the store is the box's - `undefined` otherwise. A call
     * to its system API goes out with the credential of a write to the store: the person's session
     * first, then the token the profile configured, then the local token - which the box refuses
     * there, as it should: an addon's local token reads metadata and nothing else, and a group is
     * changed by a person. The same transport, so the same certificate trust (B-67).
     */
    boxLink(): SystemLink | undefined {
        const baseUrl = this.boxUrl;
        return baseUrl === undefined || baseUrl === '' ? undefined : this.#link(baseUrl);
    }
}

/**
 * The refs an assignment on ReGa works on: a device is replaced by its channels, `:0` aside.
 *
 * ReGa files channels, so a device holds no path of its own, and the ReGa provider applies a
 * device's membership list to each of its channels as their complete list. Handing it the device's
 * empty list plus the one room took the channels out of every other room and function, and a
 * removal through the device removed nothing (task 49). Channel by channel, each keeps its own list
 * and only the one path changes. A device the document knows no channels of stays as it is.
 */
function channelsOfDevices(refs: readonly string[], document: MetaDocument): string[] {
    const result = new Set<string>();
    for (const ref of refs) {
        const parsed = parseRef(ref);
        const channels =
            parsed === undefined || parsed.address.includes(':')
                ? []
                : Object.keys(document.objects).filter((key) => key.startsWith(`${ref}:`) && !key.endsWith(':0'));
        for (const entry of channels.length === 0 ? [ref] : channels) {
            result.add(entry);
        }
    }
    return [...result];
}

/** The ids already taken among the siblings a new node would join. */
function siblingIds(definition: MetaEnum, parent: string | null | undefined, enumId: string): string[] {
    if (parent === null || parent === undefined || parent === enumId) {
        return definition.tree.map((node) => node.id);
    }
    const ids = parent.split('/').slice(1);
    let nodes = definition.tree;
    for (const id of ids) {
        const found = nodes.find((node) => node.id === id);
        if (!found) {
            return [];
        }
        nodes = found.children ?? [];
    }
    return nodes.map((node) => node.id);
}

/** A provider that exists only between `new` and the decision which one it really is. */
function placeholderProvider(options: MetaServiceOptions): MetadataProvider {
    return new LocalMetaProvider({
        file: path.join(options.dataDir, 'meta.json'),
        onChanged: options.onChanged,
        onStateChanged: options.onStateChanged,
        onNotice: options.onNotice,
    });
}
