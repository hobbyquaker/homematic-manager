import type {DeviceDescription, ParamsetDescription, Transport} from '@homematic-manager/core';
import {paramsetIdentity} from '@homematic-manager/core';

import {connectionByAddress, connectionByMode, hasAddressParameter, type Connection} from '../util/connection.js';
import {
    isRouterCapable,
    maintenanceAddress,
    ROUTER_PARAMETER,
    routingEnabled,
    ROUTING_TABLE_PARAMSET,
    tableAccess,
    type RouterState,
} from '../util/routers.js';
import {parseRoutingTable, type RoutingEntry} from '../util/routingTable.js';

import type {StorageLike} from './AppStore.svelte.js';
import type {DevicesStore} from './DevicesStore.svelte.js';
import type {NoticesStore} from './NoticesStore.svelte.js';

/** Task 98: one router's table as last read, or why it could not be. */
export interface RouterTable {
    /** When the read ended (ms since the epoch). */
    readonly readAt: number;
    /** Where it was read from: the device's address. */
    readonly address: string;
    readonly entries?: RoutingEntry[] | undefined;
    readonly error?: string | undefined;
}

/** Task 98: the tables of one interface, from the last "Read routing tables". */
export interface InterfaceTables {
    /** When the last answer, or the last router's silence, came in. */
    readonly readAt: number;
    /** When the last read of all routers began: a table from before that is an older one, see {@link isOlder}. */
    readonly startedAt?: number | undefined;
    /** Set when the last read of all routers was cancelled: how many of how many had been asked. */
    readonly cancelled?: {readonly done: number; readonly total: number} | undefined;
    readonly tables: Record<string, RouterTable>;
}

/** A read in progress: how many routers of how many are done, and which are left, the one being asked first. */
export interface TableProgress {
    readonly done: number;
    readonly total: number;
    readonly waiting: readonly string[];
    /** The user cancelled: the router being asked may still answer, no other one is asked. */
    readonly cancelling: boolean;
}

/** A table from an earlier read than the last one of all routers, which did not get to this router (yet). */
export function isOlder(tables: InterfaceTables, router: string): boolean {
    const table = tables.tables[router];
    return table !== undefined && tables.startedAt !== undefined && table.readAt < tables.startedAt;
}

export interface RoutersStoreOptions {
    /** Where the last read is kept across a reload: the browser's storage. */
    readonly storage?: StorageLike | undefined;
    /** The connection's profile, so two CCUs with the same interface names keep apart. */
    readonly profile?: (() => string) | undefined;
    /** The pause between two routers' reads, in ms (default 2 s). */
    readonly pauseMs?: number | undefined;
}

const TABLES_STORAGE_KEY = 'hmm.routingTables';

/** What is known of one device: whether it can route, and whether it does. */
interface Entry {
    readonly capable: boolean;
    readonly enabled: boolean | undefined;
    readonly network: boolean | undefined;
}

const NOT_CAPABLE: Entry = {capable: false, enabled: undefined, network: undefined};

/**
 * Task 97: which HmIP devices can route for others, and which do.
 *
 * Two reads per device, both answered by the interface process without a frame on air (measured on
 * a lab system, 2026-10-14): the MASTER **description** of channel 0 decides whether the device has a
 * router module - asked once per paramset identity (type, firmware, version), so a hundred
 * devices of five kinds are five requests - and the MASTER **values** of the capable ones say
 * whether the module is switched on. The VALUES description of a capable kind tells an access point
 * on the network from a radio router ({@link hasAddressParameter}). All of them are read once per device and session ({@link ensure},
 * what the device table's marker needs), and again only when the user asks ({@link load}, the
 * Routers view's Refresh). Never on a timer.
 *
 * The requests go one after the other, not in parallel: a CCU with a few hundred devices must not
 * see a burst of a few hundred calls because a tab was opened.
 */
export class RoutersStore {
    /** Interface -> device address -> entry. Reassigned on every change, so the views re-render. */
    entries = $state<Record<string, Record<string, Entry>>>({});
    /** Interfaces being read right now. */
    loading = $state<Record<string, boolean>>({});
    /** When the values of an interface were last read completely (ms since the epoch). */
    readAt = $state<Record<string, number>>({});
    /** The device whose switch is being written, `''` for none. */
    writing = $state('');
    /** Task 98: the routing tables per interface, from the last read (or the browser's storage). */
    tables = $state<Record<string, InterfaceTables>>({});
    /** Task 98: the read in progress, per interface: how many routers of how many, and which are left. */
    tableProgress = $state<Record<string, TableProgress | undefined>>({});

    /** Interface -> device address -> how it is connected; see {@link ensureConnections}. */
    connections = $state<Record<string, Record<string, Connection>>>({});
    /** Interface -> the devices with an `IP_ADDRESS`: the access points. */
    accessPoints = $state<Record<string, readonly string[]>>({});

    /** Whether the lists and graphs leave out the entries that are not verified; one choice for all of them. */
    hideUnverified = $state(false);

    readonly #transport: Transport;
    readonly #notices: NoticesStore;
    readonly #devices: DevicesStore;
    /** Paramset identity -> what its description said. Plain: a cache, never rendered. */
    readonly #kinds: Record<string, boolean> = {};
    /** The reads in flight per interface, so a second caller waits for the first. */
    readonly #running: Record<string, Promise<void> | undefined> = {};

    /** Interface -> ends the pause before the next router at once. Plain: bookkeeping, never rendered. */
    readonly #endPause: Record<string, (() => void) | undefined> = {};

    readonly #storage: StorageLike | undefined;
    readonly #profile: () => string;
    readonly #pauseMs: number;
    /** Interfaces whose stored tables were looked for already. Plain: bookkeeping, never rendered. */
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- see above
    readonly #restored = new Set<string>();

    constructor(transport: Transport, notices: NoticesStore, devices: DevicesStore, options: RoutersStoreOptions = {}) {
        this.#transport = transport;
        this.#notices = notices;
        this.#devices = devices;
        this.#storage = options.storage;
        this.#profile = options.profile ?? (() => 'default');
        this.#pauseMs = options.pauseMs ?? 2000;
    }

    /** The router-capable devices of an interface, in the device list's order. */
    routers(interfaceName: string): RouterState[] {
        const known = this.entries[interfaceName] ?? {};
        return this.#devices
            .devices(interfaceName)
            .filter((device) => known[device.ADDRESS]?.capable === true)
            .map((device) => ({
                address: device.ADDRESS,
                enabled: known[device.ADDRESS]?.enabled,
                network: known[device.ADDRESS]?.network,
            }));
    }

    /** Is the router module of this device switched on? `false` while that is not known. */
    isRouting(interfaceName: string, address: string): boolean {
        return this.entries[interfaceName]?.[address]?.enabled === true;
    }

    /** Has every device of the interface been looked at at least once? */
    hasRead(interfaceName: string): boolean {
        return this.readAt[interfaceName] !== undefined;
    }

    isLoading(interfaceName: string): boolean {
        return this.loading[interfaceName] === true;
    }

    /**
     * Looks at the devices of the interface that have not been looked at yet - all of them the
     * first time, a newly paired one afterwards. What the device table calls whenever its list
     * changes; a device already known is not asked again.
     */
    async ensure(interfaceName: string): Promise<void> {
        await this.#read(interfaceName, false);
    }

    /** Reads the switch of every capable device again: the Routers view's Refresh. */
    async load(interfaceName: string): Promise<void> {
        await this.#read(interfaceName, true);
    }

    async #read(interfaceName: string, again: boolean): Promise<void> {
        const running = this.#running[interfaceName];
        if (running) {
            await running;
            if (!again) {
                return;
            }
        }
        const job = this.#readAll(interfaceName, again);
        this.#running[interfaceName] = job;
        try {
            await job;
        } finally {
            this.#running[interfaceName] = undefined;
        }
    }

    async #readAll(interfaceName: string, again: boolean): Promise<void> {
        const index = this.#devices.index(interfaceName);
        if (!index) {
            return;
        }
        const known = this.entries[interfaceName] ?? {};
        const todo = index
            .devices()
            .filter((device) =>
                again ? known[device.ADDRESS]?.capable !== false : known[device.ADDRESS] === undefined,
            );
        if (todo.length === 0) {
            if (this.readAt[interfaceName] === undefined) {
                this.readAt = {...this.readAt, [interfaceName]: Date.now()};
            }
            return;
        }
        this.loading = {...this.loading, [interfaceName]: true};
        let failure: unknown;
        try {
            for (const device of todo) {
                const channel = index.get(maintenanceAddress(device.ADDRESS));
                if (!channel) {
                    this.#set(interfaceName, device.ADDRESS, NOT_CAPABLE);
                    continue;
                }
                const capable = await this.#capable(interfaceName, device, channel);
                if (!capable) {
                    this.#set(interfaceName, device.ADDRESS, NOT_CAPABLE);
                    continue;
                }
                let enabled: boolean | undefined;
                try {
                    const values = await this.#transport.request(
                        'paramset.get',
                        interfaceName,
                        channel.ADDRESS,
                        'MASTER',
                    );
                    enabled = routingEnabled(values);
                } catch (error) {
                    failure ??= error;
                }
                const network = await this.#network(interfaceName, device, channel);
                this.#set(interfaceName, device.ADDRESS, {capable: true, enabled, network});
            }
            this.readAt = {...this.readAt, [interfaceName]: Date.now()};
        } finally {
            this.loading = {...this.loading, [interfaceName]: false};
        }
        if (failure !== undefined) {
            // one notice for the round, not one per device that did not answer
            this.#notices.fromError(failure, `getParamset MASTER ${ROUTER_PARAMETER}`);
        }
    }

    /** The capability of a device's kind, from its channel-0 MASTER description. */
    async #capable(interfaceName: string, device: DeviceDescription, channel: DeviceDescription): Promise<boolean> {
        return (await this.#kind(interfaceName, device, channel, 'MASTER', isRouterCapable)) ?? false;
    }

    /** Does this kind of router have a network connection of its own? `undefined` when nobody says. */
    async #network(
        interfaceName: string,
        device: DeviceDescription,
        channel: DeviceDescription,
    ): Promise<boolean | undefined> {
        const addressed = await this.#kind(interfaceName, device, channel, 'VALUES', hasAddressParameter);
        return addressed === undefined ? undefined : addressed || connectionByMode(device) === 'ip';
    }

    /**
     * What a paramset description of channel 0 says about a kind of device; one request per paramset
     * identity (type, firmware, version). `undefined` when the interface did not answer.
     */
    async #kind(
        interfaceName: string,
        device: DeviceDescription,
        channel: DeviceDescription,
        paramset: 'MASTER' | 'VALUES',
        test: (description: ParamsetDescription) => boolean,
    ): Promise<boolean | undefined> {
        let identity: string;
        try {
            identity = paramsetIdentity(interfaceName, channel, paramset, device);
        } catch {
            identity = `${interfaceName}|${channel.ADDRESS}|${paramset}`;
        }
        const cached = this.#kinds[identity];
        if (cached !== undefined) {
            return cached;
        }
        try {
            const result = test(
                await this.#transport.request('paramset.description', interfaceName, channel.ADDRESS, paramset),
            );
            this.#kinds[identity] = result;
            return result;
        } catch {
            // nobody asked for this description: no notice, and the device is asked again next time
            return undefined;
        }
    }

    /**
     * How every device of the interface is connected: by radio, by IP or by wire. Most say so in the
     * device list; one request per kind of device finds those with an `IP_ADDRESS`, whose value is
     * then read - all of it answered without a frame on air. Asked for by the Routers view, which
     * shows it; the device table does not need it.
     */
    async ensureConnections(interfaceName: string): Promise<void> {
        const index = this.#devices.index(interfaceName);
        if (!index) {
            return;
        }
        const found: Record<string, Connection> = {};
        const accessPoints: string[] = [];
        for (const device of index.devices()) {
            const channel = index.get(maintenanceAddress(device.ADDRESS));
            const addressed = channel
                ? await this.#kind(interfaceName, device, channel, 'VALUES', hasAddressParameter)
                : false;
            if (addressed === undefined) {
                found[device.ADDRESS] = 'unknown';
                continue;
            }
            if (!addressed || !channel) {
                found[device.ADDRESS] = connectionByMode(device);
                continue;
            }
            accessPoints.push(device.ADDRESS);
            try {
                found[device.ADDRESS] = connectionByAddress(
                    await this.#transport.request('paramset.get', interfaceName, channel.ADDRESS, 'VALUES'),
                );
            } catch {
                found[device.ADDRESS] = 'unknown';
            }
        }
        this.accessPoints = {...this.accessPoints, [interfaceName]: accessPoints};
        this.connections = {...this.connections, [interfaceName]: found};
    }

    #set(interfaceName: string, address: string, entry: Entry): void {
        this.entries = {
            ...this.entries,
            [interfaceName]: {...this.entries[interfaceName], [address]: entry},
        };
    }

    /**
     * Switches the router module of a device on or off: `putParamset(<device>:0, MASTER,
     * {ROUTER_MODULE_ENABLED})`, through the backend's changed-only write (task 6). The caller has
     * asked the user first - this changes how the HmIP network routes. `true` when it was written.
     */
    async setRouting(interfaceName: string, address: string, on: boolean): Promise<boolean> {
        this.writing = address;
        try {
            const results = await this.#transport.request(
                'paramset.put',
                interfaceName,
                [maintenanceAddress(address)],
                'MASTER',
                {[ROUTER_PARAMETER]: on},
            );
            const result = results[0];
            if (result?.ok !== true) {
                const problem = result?.faultString ?? result?.problems.map((entry) => entry.message).join('; ') ?? '';
                this.#notices.fromError(
                    new Error(problem === '' ? 'no result' : problem),
                    `putParamset ${maintenanceAddress(address)} MASTER ${ROUTER_PARAMETER}`,
                );
                return false;
            }
            this.#set(interfaceName, address, {
                capable: true,
                enabled: on,
                network: this.entries[interfaceName]?.[address]?.network,
            });
            return true;
        } catch (error) {
            this.#notices.fromError(error, `putParamset ${maintenanceAddress(address)} MASTER ${ROUTER_PARAMETER}`);
            return false;
        } finally {
            this.writing = '';
        }
    }

    #storageKey(interfaceName: string): string {
        return `${TABLES_STORAGE_KEY}.${this.#profile()}.${interfaceName}`;
    }

    /**
     * Task 98: the tables last read for an interface - this session's, or the ones the browser kept
     * from an earlier one. `undefined` when they were never read here.
     */
    tablesOf(interfaceName: string): InterfaceTables | undefined {
        const known = this.tables[interfaceName];
        if (known !== undefined || this.#restored.has(interfaceName)) {
            return known;
        }
        this.#restored.add(interfaceName);
        let stored: InterfaceTables | undefined;
        try {
            const text = this.#storage?.getItem(this.#storageKey(interfaceName));
            const parsed: unknown = text ? JSON.parse(text) : undefined;
            if (
                typeof parsed === 'object' &&
                parsed !== null &&
                typeof (parsed as InterfaceTables).readAt === 'number' &&
                typeof (parsed as InterfaceTables).tables === 'object'
            ) {
                stored = parsed as InterfaceTables;
            }
        } catch {
            stored = undefined;
        }
        if (stored !== undefined) {
            // a render must not write state: the restored tables arrive in a microtask
            const found = stored;
            queueMicrotask(() => {
                if (this.tables[interfaceName] === undefined) {
                    this.tables = {...this.tables, [interfaceName]: found};
                }
            });
        }
        return stored;
    }

    /** Is a "Read routing tables" running for this interface? */
    isReadingTables(interfaceName: string): boolean {
        return this.tableProgress[interfaceName] !== undefined;
    }

    /** The routers whose table can be read: the module on, and not on the network. */
    tableTargets(interfaceName: string): string[] {
        return this.routers(interfaceName)
            .filter((state) => tableAccess(state) === 'readable')
            .map((state) => state.address);
    }

    /** Is this router's table being read right now, or waiting for its turn? */
    isReadingTable(interfaceName: string, router: string): boolean {
        return this.tableProgress[interfaceName]?.waiting.includes(router) === true;
    }

    /**
     * Task 98: reads the routing table of every router that has one to read - or of the one named -
     * only when the user asks for it. Each read goes to the device over the air (measured 2026-10-14: a frame,
     * retried for about 40 s when the device does not answer), so they go one at a time with a
     * pause between them, and the result is kept - in this session and in the browser - with the
     * time of the read. Never on a timer. A router that does not answer keeps its error and the
     * read goes on with the next one.
     *
     * Each table is there as soon as its router has answered. Until then the router keeps the one from an
     * earlier read, and for good when the read is cancelled ({@link cancelTables}, {@link isOlder}).
     */
    async readTables(interfaceName: string, only?: string): Promise<void> {
        if (this.isReadingTables(interfaceName)) {
            return;
        }
        const targets = this.tableTargets(interfaceName).filter((router) => only === undefined || router === only);
        if (targets.length === 0) {
            return;
        }
        const earlier = this.tablesOf(interfaceName);
        this.#restored.add(interfaceName);
        const startedAt = only === undefined ? Date.now() : earlier?.startedAt;
        let cancelled = only === undefined ? undefined : earlier?.cancelled;
        // one router's table joins the others that were read before; a full read drops those of
        // routers that have none to read any more
        let tables: Record<string, RouterTable> = Object.fromEntries(
            Object.entries(earlier?.tables ?? {}).filter(([router]) => only !== undefined || targets.includes(router)),
        );
        if (earlier !== undefined) {
            this.tables = {
                ...this.tables,
                [interfaceName]: {readAt: earlier.readAt, startedAt, cancelled, tables},
            };
        }
        const progress = (done: number): void => {
            this.tableProgress = {
                ...this.tableProgress,
                [interfaceName]: {
                    done,
                    total: targets.length,
                    waiting: targets.slice(done),
                    cancelling: this.#isCancelling(interfaceName),
                },
            };
        };
        progress(0);
        let asked = 0;
        let failed = 0;
        try {
            for (const router of targets) {
                if (asked > 0) {
                    await this.#pause(interfaceName);
                }
                if (this.#isCancelling(interfaceName)) {
                    break;
                }
                let table: RouterTable;
                try {
                    const values = await this.#transport.request(
                        'paramset.get',
                        interfaceName,
                        router,
                        ROUTING_TABLE_PARAMSET,
                    );
                    table = {readAt: Date.now(), address: router, entries: parseRoutingTable(values)};
                } catch (error) {
                    failed += 1;
                    table = {
                        readAt: Date.now(),
                        address: router,
                        error: error instanceof Error ? error.message : String(error),
                    };
                }
                asked += 1;
                if (only === undefined && asked < targets.length && this.#isCancelling(interfaceName)) {
                    cancelled = {done: asked, total: targets.length};
                }
                tables = {...tables, [router]: table};
                this.#keep(interfaceName, {readAt: table.readAt, startedAt, cancelled, tables});
                progress(asked);
            }
            // cancelled in the pause, after the last answer was kept
            if (only === undefined && asked < targets.length && cancelled === undefined) {
                cancelled = {done: asked, total: targets.length};
                this.#keep(interfaceName, {
                    readAt: this.tables[interfaceName]?.readAt ?? Date.now(),
                    startedAt,
                    cancelled,
                    tables,
                });
            }
        } finally {
            this.tableProgress = {...this.tableProgress, [interfaceName]: undefined};
        }
        if (failed > 0) {
            this.#notices.push(
                'warn',
                `getParamset ${ROUTING_TABLE_PARAMSET}: ${String(failed)} / ${String(asked)}`,
                interfaceName,
            );
        }
    }

    /**
     * Ends the read of several tables: no further router is asked, and what was read stays. The router being
     * asked cannot be called back; its answer is still taken, and nothing else is read until then, so that
     * no two reads are on air at once.
     */
    cancelTables(interfaceName: string): void {
        const progress = this.tableProgress[interfaceName];
        if (progress === undefined || progress.cancelling) {
            return;
        }
        this.tableProgress = {...this.tableProgress, [interfaceName]: {...progress, cancelling: true}};
        this.#endPause[interfaceName]?.();
    }

    #isCancelling(interfaceName: string): boolean {
        return this.tableProgress[interfaceName]?.cancelling === true;
    }

    /** The pause between two routers' reads; cancelling ends it at once. */
    async #pause(interfaceName: string): Promise<void> {
        if (this.#pauseMs <= 0 || this.#isCancelling(interfaceName)) {
            return;
        }
        await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, this.#pauseMs);
            this.#endPause[interfaceName] = () => {
                clearTimeout(timer);
                resolve();
            };
        });
        this.#endPause[interfaceName] = undefined;
    }

    /** Shows what has been read so far and keeps it in the browser. */
    #keep(interfaceName: string, result: InterfaceTables): void {
        this.tables = {...this.tables, [interfaceName]: result};
        try {
            this.#storage?.setItem(this.#storageKey(interfaceName), JSON.stringify(result));
        } catch {
            // a full or refused storage only costs the copy for the next session
        }
    }
}
