import type {Paramset} from '@homematic-manager/core';
import {describe, expect, it} from 'vitest';

import {MockTransport} from '../transport/MockTransport.js';
import {
    isRouterCapable,
    maintenanceAddress,
    routerCount,
    routingEnabled,
    tableAccess,
    unansweredInTime,
} from '../util/routers.js';

import {DevicesStore} from './DevicesStore.svelte.js';
import {NoticesStore} from './NoticesStore.svelte.js';
import {isOlder, RoutersStore} from './RoutersStore.svelte.js';

/** The demo's plugs: one routes, the other could. An HmIP-BSM has no router module. */
const PLUG = '0001D709A1B2C3';
const IDLE = '0001D70AB2C3D4';
/** The demo's access points on the network: they route, and are never asked for a table. */
const HAP = '3014F711A0002B';
const DRAP = '3014F711A0003C';

describe('the router helpers (task 97)', () => {
    it('takes ROUTER_MODULE_ENABLED for the capability, never ENABLE_ROUTING', () => {
        expect(isRouterCapable({ROUTER_MODULE_ENABLED: {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1}})).toBe(true);
        // what a battery device or a BBL on an old firmware has: it may use a router, it is none
        expect(isRouterCapable({ENABLE_ROUTING: {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1}})).toBe(false);
        expect(isRouterCapable(undefined)).toBe(false);
        expect(isRouterCapable({})).toBe(false);
    });

    it('reads the switch from the values, tolerant of how an interface sends a boolean', () => {
        expect(routingEnabled({ROUTER_MODULE_ENABLED: true})).toBe(true);
        expect(routingEnabled({ROUTER_MODULE_ENABLED: false})).toBe(false);
        expect(routingEnabled({ROUTER_MODULE_ENABLED: 1})).toBe(true);
        expect(routingEnabled({ROUTER_MODULE_ENABLED: '1'})).toBe(true);
        expect(routingEnabled({ROUTER_MODULE_ENABLED: 'true'})).toBe(true);
        expect(routingEnabled({ROUTER_MODULE_ENABLED: 0})).toBe(false);
        expect(routingEnabled({ENABLE_ROUTING: true})).toBeUndefined();
        expect(routingEnabled(undefined)).toBeUndefined();
    });

    it('reads the table of a radio router that routes, whatever PARAMSETS lists', () => {
        expect(tableAccess({enabled: true, network: false})).toBe('readable');
        expect(tableAccess({enabled: false, network: false})).toBe('off');
        // an access point on the network does not answer, with routing on or off
        expect(tableAccess({enabled: true, network: true})).toBe('network');
        expect(tableAccess({enabled: false, network: true})).toBe('network');
        // nothing is asked over the air on a guess
        expect(tableAccess({enabled: undefined, network: false})).toBe('unknown');
        expect(tableAccess({enabled: true, network: undefined})).toBe('unknown');
        expect(maintenanceAddress('A')).toBe('A:0');
    });

    it('counts the routers that route among the capable ones', () => {
        expect(
            routerCount([
                {address: 'A', enabled: true, network: false},
                {address: 'B', enabled: false, network: false},
                {address: 'C', enabled: undefined, network: false},
            ]),
        ).toEqual({routing: 1, capable: 3});
        expect(routerCount([])).toEqual({routing: 0, capable: 0});
    });
});

function setup(): {transport: MockTransport; devices: DevicesStore; routers: RoutersStore; notices: NoticesStore} {
    const transport = new MockTransport({demo: true});
    const notices = new NoticesStore(transport);
    const devices = new DevicesStore(transport, notices);
    const routers = new RoutersStore(transport, notices, devices);
    return {transport, devices, routers, notices};
}

function masterReads(transport: MockTransport): string[] {
    return transport.calls
        .filter((call) => call.method === 'paramset.get' && call.params[2] === 'MASTER')
        .map((call) => String(call.params[1]));
}

describe('the routers store (task 97)', () => {
    it('reads the values of the capable devices only, and the description once per kind', async () => {
        const {transport, devices, routers} = setup();
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');

        expect(routers.routers('HmIP-RF')).toEqual([
            {address: PLUG, enabled: true, network: false},
            {address: IDLE, enabled: false, network: false},
            {address: HAP, enabled: true, network: true},
            {address: DRAP, enabled: true, network: true},
        ]);
        expect(routers.isRouting('HmIP-RF', PLUG)).toBe(true);
        expect(routers.isRouting('HmIP-RF', IDLE)).toBe(false);
        expect(routers.isRouting('HmIP-RF', '0001D8A9B7C6D5')).toBe(false);
        expect(routers.hasRead('HmIP-RF')).toBe(true);
        // the values: channel 0 of the capable devices, nothing else
        expect(masterReads(transport).sort()).toEqual([`${PLUG}:0`, `${IDLE}:0`, `${HAP}:0`, `${DRAP}:0`]);
        // the three smoke detectors are one kind: one description for them, not three
        const described = transport.calls
            .filter((call) => call.method === 'paramset.description')
            .map((call) => String(call.params[1]));
        expect(described.filter((address) => address.startsWith('0001D3C900000'))).toHaveLength(1);
        expect(described.every((address) => address.endsWith(':0'))).toBe(true);
    });

    it('asks nothing again on a second ensure, and only the capable devices again on load', async () => {
        const {transport, devices, routers} = setup();
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        transport.reset();

        await routers.ensure('HmIP-RF');
        expect(transport.calls).toHaveLength(0);

        await routers.load('HmIP-RF');
        expect(masterReads(transport).sort()).toEqual([`${PLUG}:0`, `${IDLE}:0`, `${HAP}:0`, `${DRAP}:0`]);
        // the kinds are known: no description is asked for again
        expect(transport.countOf('paramset.description')).toBe(0);
    });

    it('waits for a read in flight instead of starting a second one', async () => {
        const {transport, devices, routers} = setup();
        await devices.load('HmIP-RF');
        await Promise.all([routers.ensure('HmIP-RF'), routers.ensure('HmIP-RF')]);
        expect(masterReads(transport)).toHaveLength(4);
    });

    it('does nothing for an interface whose devices are not loaded', async () => {
        const {transport, routers} = setup();
        await routers.ensure('HmIP-RF');
        expect(transport.calls).toHaveLength(0);
        expect(routers.routers('HmIP-RF')).toEqual([]);
        expect(routers.hasRead('HmIP-RF')).toBe(false);
    });

    it('keeps a device whose values could not be read as capable with an unknown state, and says so once', async () => {
        const {transport, devices, routers, notices} = setup();
        await devices.load('HmIP-RF');
        transport.fail('paramset.get', 'timeout');
        await routers.ensure('HmIP-RF');
        expect(routers.routers('HmIP-RF')).toEqual([
            {address: PLUG, enabled: undefined, network: false},
            {address: IDLE, enabled: undefined, network: false},
            {address: HAP, enabled: undefined, network: true},
            {address: DRAP, enabled: undefined, network: true},
        ]);
        expect(notices.items).toHaveLength(1);
        expect(notices.items[0]?.message).toContain('ROUTER_MODULE_ENABLED');
    });

    it('treats a refused description as not capable, without a notice, and asks again next time', async () => {
        const {transport, devices, routers, notices} = setup();
        await devices.load('HmIP-RF');
        transport.fail('paramset.description', 'refused');
        await routers.ensure('HmIP-RF');
        expect(routers.routers('HmIP-RF')).toEqual([]);
        expect(notices.items).toHaveLength(0);
    });

    it('writes exactly ROUTER_MODULE_ENABLED to channel 0 and keeps the new state', async () => {
        const {transport, devices, routers} = setup();
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');

        expect(await routers.setRouting('HmIP-RF', IDLE, true)).toBe(true);
        expect(transport.lastCall('paramset.put')).toEqual([
            'HmIP-RF',
            [`${IDLE}:0`],
            'MASTER',
            {ROUTER_MODULE_ENABLED: true},
        ]);
        expect(routers.isRouting('HmIP-RF', IDLE)).toBe(true);
        expect(routers.writing).toBe('');
    });

    it('reports a refused write and leaves the state as it was', async () => {
        const {transport, devices, routers, notices} = setup();
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        transport.respond('paramset.put', (interfaceName, addresses, paramset, values) =>
            addresses.map((address) => ({
                interfaceName,
                address,
                paramset,
                sent: values,
                ok: false,
                problems: [],
                faultCode: -1,
                faultString: 'Failure',
            })),
        );
        expect(await routers.setRouting('HmIP-RF', PLUG, false)).toBe(false);
        expect(routers.isRouting('HmIP-RF', PLUG)).toBe(true);
        expect(notices.items.at(-1)?.message).toContain('Failure');

        transport.fail('paramset.put', 'connection lost');
        expect(await routers.setRouting('HmIP-RF', PLUG, false)).toBe(false);
        expect(routers.isRouting('HmIP-RF', PLUG)).toBe(true);
        expect(routers.writing).toBe('');
    });
});

class Storage {
    readonly items = new Map<string, string>();
    getItem(key: string): string | null {
        return this.items.get(key) ?? null;
    }
    setItem(key: string, value: string): void {
        this.items.set(key, value);
    }
    removeItem(key: string): void {
        this.items.delete(key);
    }
}

function tableReads(transport: MockTransport): string[] {
    return transport.calls
        .filter((call) => call.method === 'paramset.get' && call.params[2] === 'ROUTING_TABLE')
        .map((call) => String(call.params[1]));
}

describe('the routing tables (task 98)', () => {
    function withStorage(storage: Storage, profile = 'ccu-a') {
        const transport = new MockTransport({demo: true});
        const notices = new NoticesStore(transport);
        const devices = new DevicesStore(transport, notices);
        const routers = new RoutersStore(transport, notices, devices, {storage, profile: () => profile, pauseMs: 0});
        return {transport, notices, devices, routers};
    }

    it('reads nothing on air by itself: not on ensure, not on load', async () => {
        const {transport, devices, routers} = withStorage(new Storage());
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        await routers.load('HmIP-RF');
        expect(tableReads(transport)).toEqual([]);
        expect(routers.tablesOf('HmIP-RF')).toBeUndefined();
    });

    it('reads the table of each router that routes, keeps it with its time, and in the browser', async () => {
        const storage = new Storage();
        const {transport, devices, routers} = withStorage(storage);
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        expect(routers.tableTargets('HmIP-RF')).toEqual([PLUG]);

        const before = Date.now();
        const reading = routers.readTables('HmIP-RF');
        expect(routers.isReadingTables('HmIP-RF')).toBe(true);
        // a second click while it runs starts nothing
        await routers.readTables('HmIP-RF');
        await reading;
        expect(routers.isReadingTables('HmIP-RF')).toBe(false);
        // the second plug does not route: its table is not asked for
        // read at the device, which is what the table belongs to
        expect(tableReads(transport)).toEqual([PLUG]);

        const tables = routers.tablesOf('HmIP-RF');
        expect(tables?.readAt).toBeGreaterThanOrEqual(before);
        expect(tables?.tables[PLUG]?.entries?.map((entry) => entry.destination)).toEqual([
            '3014F711A0000418971558',
            '0011D3C9A1B2C3',
            '0001D8A9B7C6D5',
            '3014F711A0001F',
        ]);
        expect([...storage.items.keys()]).toEqual(['hmm.routingTables.ccu-a.HmIP-RF']);

        // a new session with the same profile finds them without a read
        const next = withStorage(storage);
        expect(next.routers.tablesOf('HmIP-RF')?.tables[PLUG]?.entries).toHaveLength(4);
        await Promise.resolve();
        expect(next.routers.tables['HmIP-RF']?.readAt).toBe(tables?.readAt);
        expect(tableReads(next.transport)).toEqual([]);
        // another system's profile does not
        expect(withStorage(storage, 'ccu-b').routers.tablesOf('HmIP-RF')).toBeUndefined();
    });

    it('keeps a router that did not answer with its error, and warns once', async () => {
        const {transport, devices, routers, notices} = withStorage(new Storage());
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        transport.fail('paramset.get', 'timeout');
        await routers.readTables('HmIP-RF');
        expect(routers.tablesOf('HmIP-RF')?.tables[PLUG]).toMatchObject({address: PLUG, error: 'timeout'});
        expect(notices.items).toHaveLength(1);
        expect(notices.items[0]?.level).toBe('warn');
    });

    // B-123: every system ends the read after about 30 s, and says so in these ways
    it.each([
        ['HmIP-RF: getParamset: Invalid XML-RPC message', true],
        ['HmIP-RF: getParamset: no answer within 30s', true],
        ['HmIP-RF: getParamset: no answer within 1m50s', true],
        ['HmIP-RF: getParamset: an empty answer after 30s', true],
        ['HmIP-RF: getParamset: an empty answer after 30.1s', true],
        ['HmIP-RF: getParamset: an empty answer after 1m0.2s', true],
        // an interface process that goes away at once is no silent router
        ['HmIP-RF: getParamset: an empty answer after 0s', false],
        ['HmIP-RF: getParamset: an empty answer after 200ms', false],
        ['HmIP-RF: getParamset: an empty answer after 1.3s', false],
        ['HmIP-RF: UNREACH', false],
    ])('tells a router that did not answer in time from another error: %s', (error, silent) => {
        expect(unansweredInTime(error)).toBe(silent);
    });

    it('pauses between two routers', async () => {
        const transport = new MockTransport({demo: true});
        const times: number[] = [];
        const get = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (...params) => {
            if (params[2] === 'ROUTING_TABLE') {
                times.push(Date.now());
            }
            return get(...params);
        });
        const notices = new NoticesStore(transport);
        const devices = new DevicesStore(transport, notices);
        const routers = new RoutersStore(transport, notices, devices, {pauseMs: 60});
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        await routers.setRouting('HmIP-RF', IDLE, true);
        expect(routers.tableTargets('HmIP-RF')).toEqual([PLUG, IDLE]);

        await routers.readTables('HmIP-RF');
        expect(times).toHaveLength(2);
        expect((times[1] ?? 0) - (times[0] ?? 0)).toBeGreaterThanOrEqual(50);
    });

    it('never asks an access point on the network, and says why nothing can be read', async () => {
        const {transport, devices, routers} = withStorage(new Storage());
        const describe = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', async (...params) => ({
            ...(await describe(...params)),
            ...(params[1] === `${PLUG}:0` && params[2] === 'VALUES'
                ? {IP_ADDRESS: {TYPE: 'STRING' as const, OPERATIONS: 5, FLAGS: 1}}
                : {}),
        }));
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        expect(routers.routers('HmIP-RF')).toContainEqual({address: PLUG, enabled: true, network: true});
        expect(routers.tableTargets('HmIP-RF')).toEqual([]);
        await routers.readTables('HmIP-RF');
        await routers.readTables('HmIP-RF', PLUG);
        expect(tableReads(transport)).toEqual([]);
        expect(routers.tablesOf('HmIP-RF')).toBeUndefined();
    });

    it('asks nothing while it is not known whether a router is on the network', async () => {
        const {transport, devices, routers} = withStorage(new Storage());
        const describe = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (...params) => {
            if (params[2] === 'VALUES') {
                throw new Error('timeout');
            }
            return describe(...params);
        });
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        expect(routers.routers('HmIP-RF')).toContainEqual({address: PLUG, enabled: true, network: undefined});
        expect(routers.tableTargets('HmIP-RF')).toEqual([]);
        // the next refresh asks again
        transport.respond('paramset.description', describe);
        await routers.load('HmIP-RF');
        expect(routers.tableTargets('HmIP-RF')).toEqual([PLUG]);
    });

    it('reads one router alone and keeps the tables of the others', async () => {
        const {transport, devices, routers} = withStorage(new Storage());
        await devices.load('HmIP-RF');
        await routers.ensure('HmIP-RF');
        await routers.setRouting('HmIP-RF', IDLE, true);
        await routers.readTables('HmIP-RF');
        transport.reset();
        const reading = routers.readTables('HmIP-RF', IDLE);
        expect(routers.isReadingTable('HmIP-RF', IDLE)).toBe(true);
        expect(routers.isReadingTable('HmIP-RF', PLUG)).toBe(false);
        await reading;
        expect(routers.isReadingTable('HmIP-RF', IDLE)).toBe(false);
        expect(tableReads(transport)).toEqual([IDLE]);
        expect(Object.keys(routers.tablesOf('HmIP-RF')?.tables ?? {}).sort()).toEqual([IDLE, PLUG].sort());
    });
});

describe('reading the tables of several routers', () => {
    const THIRD = '0011D3C9A1B2C3';

    /** Three routers, and a transport whose answers the test gives one by one. */
    async function three(pauseMs = 0): Promise<{
        routers: RoutersStore;
        storage: Storage;
        asked: () => unknown[];
        answer: (values?: Paramset) => Promise<void>;
        refuse: () => Promise<void>;
    }> {
        const transport = new MockTransport({demo: true});
        const notices = new NoticesStore(transport);
        const devices = new DevicesStore(transport, notices);
        const storage = new Storage();
        const routers = new RoutersStore(transport, notices, devices, {storage, pauseMs});
        await devices.load('HmIP-RF');
        const on = {capable: true, enabled: true, network: false};
        routers.entries = {'HmIP-RF': {[PLUG]: on, [IDLE]: on, [THIRD]: on}};
        const open: {resolve: (values: Paramset) => void; reject: (error: Error) => void}[] = [];
        transport.respond(
            'paramset.get',
            () =>
                new Promise<Paramset>((resolve, reject) => {
                    open.push({resolve, reject});
                }),
        );
        const settle = async (): Promise<void> => {
            await new Promise((resolve) => setTimeout(resolve, 5));
        };
        return {
            routers,
            storage,
            asked: () => tableReads(transport),
            answer: async (values = TABLE) => {
                open.shift()?.resolve(values);
                await settle();
            },
            refuse: async () => {
                open.shift()?.reject(new Error('HmIP-RF: getParamset: no answer within 30s'));
                await settle();
            },
        };
    }
    const TABLE: Paramset = {
        DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_1: '0A0A0A',
        DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_1: '0A0A0A',
    };

    it('shows each table as soon as its router has answered, and keeps it in the browser', async () => {
        const {routers, storage, asked, answer, refuse} = await three();
        const order = routers.tableTargets('HmIP-RF');
        expect(order).toHaveLength(3);
        const reading = routers.readTables('HmIP-RF');
        await answer();
        expect(Object.keys(routers.tables['HmIP-RF']?.tables ?? {})).toEqual([order[0]]);
        expect([...storage.items.values()].join('')).toContain('0A0A0A');
        expect(routers.tableProgress['HmIP-RF']).toMatchObject({done: 1, total: 3, waiting: order.slice(1)});
        await refuse();
        expect(routers.tables['HmIP-RF']?.tables[order[1]!]?.error).toContain('no answer');
        // one at a time, never two reads on air
        expect(asked()).toEqual(order);
        await answer();
        await reading;
        expect(routers.isReadingTables('HmIP-RF')).toBe(false);
        expect(routers.tables['HmIP-RF']?.cancelled).toBeUndefined();
    });

    it('asks no further router after a cancel, takes the answer on its way and keeps the earlier tables', async () => {
        const {routers, asked, answer} = await three();
        const order = routers.tableTargets('HmIP-RF');
        const first = routers.readTables('HmIP-RF');
        await answer();
        await answer();
        await answer();
        await first;
        const before = routers.tables['HmIP-RF']!;
        expect(order.some((router) => isOlder(before, router))).toBe(false);

        const second = routers.readTables('HmIP-RF');
        // until its turn comes every router keeps its table, as an older one
        expect(order.every((router) => isOlder(routers.tables['HmIP-RF']!, router))).toBe(true);
        routers.cancelTables('HmIP-RF');
        expect(routers.tableProgress['HmIP-RF']?.cancelling).toBe(true);
        // still one read on air: no other may begin
        expect(routers.isReadingTables('HmIP-RF')).toBe(true);
        await routers.readTables('HmIP-RF', order[2]);
        await answer({});
        await second;
        expect(asked()).toHaveLength(4);
        const after = routers.tables['HmIP-RF']!;
        expect(after.cancelled).toEqual({done: 1, total: 3});
        expect(after.tables[order[0]!]?.entries).toEqual([]);
        expect(after.tables[order[1]!]?.entries).toHaveLength(1);
        expect(order.map((router) => isOlder(after, router))).toEqual([false, true, true]);

        // reading one of them alone makes that one current, and the others no older
        const alone = routers.readTables('HmIP-RF', order[1]);
        await answer();
        await alone;
        expect(order.map((router) => isOlder(routers.tables['HmIP-RF']!, router))).toEqual([false, false, true]);
    });

    it('ends at once when it is cancelled in the pause between two routers', async () => {
        const {routers, asked, answer} = await three(60_000);
        const reading = routers.readTables('HmIP-RF');
        await answer();
        expect(asked()).toHaveLength(1);
        routers.cancelTables('HmIP-RF');
        await reading;
        expect(asked()).toHaveLength(1);
        expect(routers.tables['HmIP-RF']?.cancelled).toEqual({done: 1, total: 3});
        // a new read starts from the beginning and forgets the cancel
        const again = routers.readTables('HmIP-RF');
        expect(routers.tables['HmIP-RF']?.cancelled).toBeUndefined();
        routers.cancelTables('HmIP-RF');
        await answer();
        await again;
    });

    it('drops the table of a router that has none to read any more, on a full read only', async () => {
        const {routers, answer} = await three();
        const order = routers.tableTargets('HmIP-RF');
        const first = routers.readTables('HmIP-RF');
        await answer();
        await answer();
        await answer();
        await first;
        routers.entries = {
            'HmIP-RF': {
                ...routers.entries['HmIP-RF'],
                [order[2]!]: {capable: true, enabled: false, network: false},
            },
        };
        const second = routers.readTables('HmIP-RF');
        expect(Object.keys(routers.tables['HmIP-RF']?.tables ?? {}).sort()).toEqual(order.slice(0, 2).sort());
        await answer();
        await answer();
        await second;
    });

    it('has nothing to cancel while nothing is read', async () => {
        const {routers} = await three();
        routers.cancelTables('HmIP-RF');
        expect(routers.tableProgress['HmIP-RF']).toBeUndefined();
    });
});

describe('how the devices are connected', () => {
    const DALI = '0031A0C9D1E2F3';
    const DRS8 = '0026DD89E1F2A3';

    it('tells IP, wire and radio apart from the device list and the addresses of the access points', async () => {
        const {transport, devices, routers} = setup();
        await devices.load('HmIP-RF');
        await routers.ensureConnections('HmIP-RF');
        const found = routers.connections['HmIP-RF'];
        expect(found?.[HAP]).toBe('ip');
        expect(found?.[DRAP]).toBe('ip');
        expect(found?.[DALI]).toBe('ip');
        expect(found?.[DRS8]).toBe('wired');
        expect(found?.[PLUG]).toBe('radio');
        // a gateway is no access point: it has no IP_ADDRESS
        expect(routers.accessPoints['HmIP-RF']).toEqual([HAP, DRAP]);
        // the values of the access points and of nobody else, and nothing over the air
        const reads = transport.calls.filter((call) => call.method === 'paramset.get').map((call) => call.params);
        expect(reads).toEqual([
            ['HmIP-RF', `${HAP}:0`, 'VALUES'],
            ['HmIP-RF', `${DRAP}:0`, 'VALUES'],
        ]);
    });

    it('says unknown where the interface does not answer, instead of guessing radio', async () => {
        const {transport, devices, routers} = setup();
        await devices.load('HmIP-RF');
        transport.fail('paramset.get', 'timeout');
        await routers.ensureConnections('HmIP-RF');
        expect(routers.connections['HmIP-RF']?.[HAP]).toBe('unknown');
        expect(routers.connections['HmIP-RF']?.[PLUG]).toBe('radio');

        const other = setup();
        await other.devices.load('HmIP-RF');
        other.transport.fail('paramset.description', 'timeout');
        await other.routers.ensureConnections('HmIP-RF');
        expect(new Set(Object.values(other.routers.connections['HmIP-RF'] ?? {}))).toEqual(new Set(['unknown']));
        await other.routers.ensureConnections('BidCos-RF');
        expect(other.routers.connections['BidCos-RF']).toBeUndefined();
    });
});
