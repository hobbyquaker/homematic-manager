/**
 * Task 72: the backend against an openccu-lite system reached from off the system - occulite-client's
 * `FakeBox` as the host. The probe finds the system, the interfaces go through `LiteInterfaces`
 * (no callback servers, no `init`), the metadata store is the system's, and the settings dialog's
 * test and pairing talk to the same host.
 */

import fs from 'node:fs/promises';
import type {IncomingMessage, ServerResponse} from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {FakeBox} from 'occulite-client/testing';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {ApiEventName, PairingState} from '@homematic-manager/core';

import {Backend, type BackendOptions} from './backend.js';

const DEVICES = {
    'HmIP-RF': [
        {ADDRESS: 'ABC1', TYPE: 'HmIP-PDT', FIRMWARE: '1.4.8', VERSION: 1, CHILDREN: ['ABC1:0', 'ABC1:1']},
        {ADDRESS: 'ABC1:0', TYPE: 'MAINTENANCE', PARENT: 'ABC1', VERSION: 1},
        {ADDRESS: 'ABC1:1', TYPE: 'SWITCH_TRANSCEIVER', PARENT: 'ABC1', VERSION: 1},
    ],
    'BidCos-RF': [
        {ADDRESS: 'LEQ1', TYPE: 'HM-LC-Sw1-Pl', FIRMWARE: '2.8', VERSION: 1, CHILDREN: ['LEQ1:1']},
        {ADDRESS: 'LEQ1:1', TYPE: 'SWITCH', PARENT: 'LEQ1', VERSION: 1},
    ],
};

/** B-107: lite-addon-logic's interface process - its methods, and a variable as a device. */
const LOGIC_METHODS = [
    'getDeviceDescription',
    'getParamset',
    'getParamsetDescription',
    'getServiceMessages',
    'getValue',
    'getVersion',
    'init',
    'listDevices',
    'ping',
    'putParamset',
    'setValue',
    'system.listMethods',
    'system.multicall',
];
const LOGIC_DEVICES = [
    {ADDRESS: 'SV0000001', TYPE: 'LOGIC_VARIABLE', VERSION: 1, CHILDREN: ['SV0000001:0', 'SV0000001:1']},
    {ADDRESS: 'SV0000001:0', TYPE: 'MAINTENANCE', PARENT: 'SV0000001', VERSION: 1},
    {ADDRESS: 'SV0000001:1', TYPE: 'VARIABLE', PARENT: 'SV0000001', VERSION: 1},
];

/**
 * B-107: FakeBox answers no `system.listMethods`; the system forwards it to the process, which
 * answers its list. This lets the fake answer it for the interfaces named, and everything else as
 * before.
 */
function answerListMethods(box: FakeBox, methods: Record<string, string[]>): void {
    const inner = box as unknown as {
        handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
        body: (req: IncomingMessage) => Promise<unknown>;
    };
    const handle = inner.handle.bind(box);
    const body = inner.body.bind(box);
    const read = new WeakMap<IncomingMessage, unknown>();
    inner.body = (req) => (read.has(req) ? Promise.resolve(read.get(req)) : body(req));
    inner.handle = async (req, res) => {
        const match = /^\/api\/rpc\/v1\/json\/([^/?]+)/.exec(req.url ?? '');
        const list = match === null ? undefined : methods[decodeURIComponent(match[1] ?? '')];
        if (req.method === 'POST' && list !== undefined) {
            const call = (await body(req)) as {method?: string; id?: unknown} | undefined;
            read.set(req, call);
            if (!Array.isArray(call) && call?.method === 'system.listMethods') {
                res.writeHead(200, {'Content-Type': 'application/json'});
                res.end(JSON.stringify({jsonrpc: '2.0', id: call.id, result: list}));
                return;
            }
        }
        await handle(req, res);
    };
}

let dir: string;
let fake: FakeBox;
const backends: Backend[] = [];

beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hmm-lite-'));
    fake = new FakeBox({
        token: 'olt_test',
        interfaces: ['HmIP-RF', 'BidCos-RF'],
        devices: DEVICES,
        values: {'HmIP-RF.ABC1:0.UNREACH': {value: false}, 'HmIP-RF.ABC1:1.STATE': {value: true}},
        descriptions: {'HmIP-RF.ABC1:1': {STATE: {TYPE: 'BOOL', OPERATIONS: 7}}},
        meta: {revision: 3, objects: {'HmIP-RF.ABC1': {name: 'Lamp'}}, enums: {}},
        autoApprove: true,
    });
    await fake.start();
});

afterEach(async () => {
    await Promise.all(backends.splice(0).map((backend) => backend.stop()));
    await fake.stop();
    await fs.rm(dir, {recursive: true, force: true});
});

async function until(check: () => boolean, ms = 3000): Promise<void> {
    const deadline = Date.now() + ms;
    while (!check()) {
        if (Date.now() > deadline) {
            throw new Error('timed out waiting');
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
}

async function open(options: Partial<BackendOptions> = {}): Promise<{
    backend: Backend;
    events: {name: ApiEventName; payload: unknown}[];
    managers: number;
}> {
    const events: {name: ApiEventName; payload: unknown}[] = [];
    let managers = 0;
    const backend = await Backend.open({
        dataDir: dir,
        version: '3.0.0-dev.0',
        importLegacy: false,
        localAddresses: () => ['192.168.1.5'],
        watchdogIntervalMs: 0,
        serviceMessagePollMs: 0,
        hmipSweepDelayMs: 1,
        cacheWriteDelayMs: 0,
        fileRoots: {data: dir},
        // the CCU path must not be taken: a manager built here is the failure
        createInterfaceManager: () => {
            managers += 1;
            throw new Error('the CCU path was taken for an openccu-lite system');
        },
        liteOptions: {retryDelaysMs: [50], connectTimeoutMs: 2000, rpcTimeoutMs: 2000},
        ...options,
    });
    backends.push(backend);
    for (const name of [
        'interfaces.changed',
        'devices.changed',
        'rpc.event',
        'meta.changed',
        'names.changed',
        'rpcLog.appended',
        'pairing.changed',
        'notice',
    ] satisfies ApiEventName[]) {
        backend.on(name, (payload) => events.push({name, payload}));
    }
    return {
        backend,
        events,
        get managers() {
            return managers;
        },
    };
}

/** Task 107: a manager the CCU path would build; nothing is started, and the states say "not lite". */
function directManager(host: string): never {
    return {
        idle: false,
        detected: [],
        states: () => [{name: 'HmIP-RF', type: 'HmIP-RF', protocol: 'xmlrpc', host, port: 2010, connected: false}],
        client: () => {
            throw new Error('not in this test');
        },
        isConnected: () => false,
        names: () => ['HmIP-RF'],
        resolved: () => undefined,
        start: () => Promise.resolve(),
        stop: () => Promise.resolve(),
        unsubscribe: () => Promise.resolve(),
        subscribe: () => Promise.resolve(),
        reconnect: () => Promise.resolve(),
        noteEvent: () => undefined,
        probeInterfaces: () => Promise.resolve([]),
        tick: () => Promise.resolve(),
        callbackIp: '',
        callbackWarning: undefined,
    } as never;
}

function liteConnection(extra: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        host: new URL(fake.url).host,
        interfaces: ['HmIP-RF', 'BidCos-RF'],
        autoDetect: false,
        rega: true,
        metaToken: 'olt_test',
        callback: {ip: '', xmlrpcPort: 0, binrpcPort: 0},
        ...extra,
    };
}

describe('the addon on an openccu-lite system (task 107)', () => {
    let tokenDir: string;

    beforeEach(async () => {
        tokenDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hmm-addon-tokens-'));
    });

    afterEach(async () => {
        await fs.rm(tokenDir, {recursive: true, force: true});
    });

    /** The profile the addon of an earlier version left: `local`, no choice, no marker. */
    function localConnection(extra: Record<string, unknown> = {}): Record<string, unknown> {
        return {
            host: '127.0.0.1',
            local: true,
            interfaces: ['HmIP-RF', 'BidCos-RF'],
            autoDetect: false,
            rega: false,
            metaUrl: fake.url,
            callback: {ip: '', xmlrpcPort: 0, binrpcPort: 0},
            ...extra,
        };
    }

    async function openOnSystem(options: Partial<BackendOptions> = {}): Promise<ReturnType<typeof open>> {
        return open({
            addonTokenDir: tokenDir,
            createInterfaceManager: (managerOptions) => directManager(managerOptions.connection.host),
            ...options,
        });
    }

    it("moves a profile that connected directly to lite-rpc once, with the addon's own token, and says so", async () => {
        await fs.writeFile(path.join(tokenDir, 'hmm.api'), 'olt_test\n');
        const h = await openOnSystem();
        await h.backend.request('config.set', localConnection() as never);
        await until(() => h.events.some((event) => event.name === 'devices.changed'));

        const config = await h.backend.request('config.get');
        expect(config.connection.localRpc).toBe('lite');
        expect(config.connection.connectionMigrated).toBe(1);
        expect(config.liteSystem).toBe(true);
        const states = await h.backend.request('interfaces.list');
        expect(states.map((state) => [state.name, state.lite, state.connected])).toEqual([
            ['HmIP-RF', true, true],
            ['BidCos-RF', true, true],
        ]);
        expect(h.managers).toBe(0);
        expect(fake.calls.some((call) => call.method === 'listDevices')).toBe(true);
        const notices = h.events
            .filter((event) => event.name === 'notice')
            .map((event) => (event.payload as {message: string}).message);
        expect(notices.some((message) => /moved to lite-rpc/.test(message))).toBe(true);
        expect(notices.some((message) => /lite-rpc with the addon's own token/.test(message))).toBe(true);
        // the saved profile carries both, so the next start of any version asks nothing again
        const saved = JSON.parse(await fs.readFile(path.join(dir, 'config.json'), 'utf8')) as {
            connection: {localRpc?: string; connectionMigrated?: number};
        };
        expect(saved.connection).toMatchObject({localRpc: 'lite', connectionMigrated: 1});
    });

    it('leaves a profile that chose the direct connection alone, across restarts', async () => {
        await fs.writeFile(path.join(tokenDir, 'hmm.api'), 'olt_test\n');
        let built = 0;
        const options: Partial<BackendOptions> = {
            createInterfaceManager: (managerOptions) => {
                built += 1;
                return directManager(managerOptions.connection.host);
            },
        };
        const first = await openOnSystem(options);
        await first.backend.request(
            'config.set',
            localConnection({localRpc: 'direct', connectionMigrated: 1}) as never,
        );
        expect(built).toBe(1);
        expect((await first.backend.request('interfaces.list'))[0]?.lite).toBeUndefined();
        expect(fake.streamsOpened).toBe(0);
        let config = await first.backend.request('config.get');
        expect(config.connection).toMatchObject({localRpc: 'direct', connectionMigrated: 1});
        expect(config.liteSystem).toBe(true);
        await first.backend.stop();

        // the next start - of this version or a later one - finds the marker and changes nothing
        const second = await openOnSystem(options);
        await second.backend.start();
        await until(() => built >= 2);
        config = await second.backend.request('config.get');
        expect(config.connection).toMatchObject({localRpc: 'direct', connectionMigrated: 1});
        expect(fake.streamsOpened).toBe(0);
        expect(
            second.events.some((event) =>
                /moved to lite-rpc/.test((event.payload as {message?: string}).message ?? ''),
            ),
        ).toBe(false);
    });

    it('keeps a direct choice made by hand and only adds the marker', async () => {
        await fs.writeFile(path.join(tokenDir, 'hmm.api'), 'olt_test\n');
        let built = 0;
        const h = await openOnSystem({
            createInterfaceManager: (managerOptions) => {
                built += 1;
                return directManager(managerOptions.connection.host);
            },
        });
        await h.backend.request('config.set', localConnection({localRpc: 'direct'}) as never);
        expect(built).toBe(1);
        expect((await h.backend.request('config.get')).connection).toMatchObject({
            localRpc: 'direct',
            connectionMigrated: 1,
        });
    });

    it('connects directly where the system minted no token for the addon, and moves nothing', async () => {
        let built = 0;
        const h = await openOnSystem({
            createInterfaceManager: (managerOptions) => {
                built += 1;
                return directManager(managerOptions.connection.host);
            },
        });
        await h.backend.request('config.set', localConnection() as never);
        expect(built).toBe(1);
        const config = await h.backend.request('config.get');
        expect(config.connection.localRpc).toBeUndefined();
        expect(config.connection.connectionMigrated).toBeUndefined();
        expect(config.liteSystem).toBeUndefined();
        expect(fake.streamsOpened).toBe(0);

        // a profile that asks for lite-rpc on such a host is told why it got the callbacks
        await h.backend.request('config.set', localConnection({localRpc: 'lite', connectionMigrated: 1}) as never);
        expect(built).toBe(2);
        expect(
            h.events.some(
                (event) =>
                    event.name === 'notice' && /minted no API token/.test((event.payload as {message: string}).message),
            ),
        ).toBe(true);
    });

    it("connects every interface the system offers on the system itself, an addon's too (B-107)", async () => {
        await fake.stop();
        fake = new FakeBox({
            token: 'olt_test',
            interfaces: ['HmIP-RF', 'BidCos-RF', 'Logic'],
            devices: {...DEVICES, Logic: LOGIC_DEVICES},
            meta: {revision: 3, objects: {}, enums: {}},
        });
        await fake.start();
        await fs.writeFile(path.join(tokenDir, 'hmm.api'), 'olt_test\n');
        const h = await openOnSystem();
        await h.backend.request('config.set', localConnection() as never);
        await until(() =>
            h.events.some(
                (event) =>
                    event.name === 'devices.changed' &&
                    (event.payload as {interfaceName: string}).interfaceName === 'Logic',
            ),
        );
        const states = await h.backend.request('interfaces.list');
        expect(states.map((state) => [state.name, state.lite, state.connected])).toEqual([
            ['HmIP-RF', true, true],
            ['BidCos-RF', true, true],
            ['Logic', true, true],
        ]);
        expect(await h.backend.request('devices.list', 'Logic')).toHaveLength(3);
    });

    it("reads the addon's token file again after the system minted a new one at its restart (B-116)", async () => {
        await fs.writeFile(path.join(tokenDir, 'hmm.api'), 'olt_test\n');
        const h = await openOnSystem();
        await h.backend.request('config.set', localConnection() as never);
        await until(() => h.events.some((event) => event.name === 'devices.changed'));
        const opened = fake.streamsOpened;

        // occulited restarts: every addon's token minted anew, its file rewritten, the streams ended
        fake.opts.token = 'olt_restarted';
        await fs.writeFile(path.join(tokenDir, 'hmm.api'), 'olt_restarted\n');
        fake.dropStreams();
        await until(() => fake.streamsOpened > opened);
        // the stream is open a moment before the backend has read it as such
        await vi.waitFor(async () => {
            const states = await h.backend.request('interfaces.list');
            expect(states.map((state) => [state.name, state.connected, state.error])).toEqual([
                ['HmIP-RF', true, undefined],
                ['BidCos-RF', true, undefined],
            ]);
        });
        const errors = h.events
            .filter((event) => event.name === 'notice')
            .map((event) => event.payload as {level: string; message: string})
            .filter((notice) => notice.level === 'error');
        expect(errors).toEqual([]);
    });

    it("answers the system's times on the system itself, as on a remote connection (task 68)", async () => {
        await fake.stop();
        fake = new FakeBox({
            token: 'olt_test',
            interfaces: ['HmIP-RF', 'BidCos-RF'],
            devices: DEVICES,
            values: {
                'HmIP-RF.ABC1:0.UNREACH': {
                    value: true,
                    ts: '2026-11-21T08:00:00.000Z',
                    lc: '2026-11-20T06:30:00.000Z',
                    confirmed: true,
                },
                'HmIP-RF.ABC1:1.STATE': {
                    value: true,
                    ts: '2026-11-21T07:00:00.000Z',
                    lc: '2026-11-21T06:00:00.000Z',
                    confirmed: true,
                },
            },
            descriptions: {'HmIP-RF.ABC1:1': {STATE: {TYPE: 'BOOL', OPERATIONS: 7}}},
            meta: {revision: 3, objects: {}, enums: {}},
        });
        await fake.start();
        await fs.writeFile(path.join(tokenDir, 'hmm.api'), 'olt_test\n');
        const h = await openOnSystem();
        await h.backend.request('config.set', localConnection() as never);
        await until(() => h.events.some((event) => event.name === 'devices.changed'));
        expect((await h.backend.request('config.get')).connection.localRpc).toBe('lite');

        expect(await h.backend.request('paramset.valueStates', 'HmIP-RF', 'ABC1:1')).toMatchObject({
            STATE: {
                ts: Date.parse('2026-11-21T07:00:00.000Z'),
                lc: Date.parse('2026-11-21T06:00:00.000Z'),
                confirmed: true,
            },
        });
        fake.event('HmIP-RF', 'ABC1:0', 'UNREACH', true);
        await until(() => h.events.some((event) => event.name === 'rpc.event'));
        const messages = await h.backend.request('serviceMessages.list', 'HmIP-RF');
        expect(messages.find((message) => message.datapoint === 'UNREACH')).toMatchObject({
            since: Date.parse('2026-11-20T06:30:00.000Z'),
            sinceSource: 'system',
        });
    });
});

describe('a remote openccu-lite connection (task 72)', () => {
    it('takes lite-rpc instead of callbacks, lists the devices and marks the interfaces as such', async () => {
        const h = await open();
        await h.backend.request('config.set', liteConnection() as never);
        await until(() => h.events.some((event) => event.name === 'devices.changed'));

        const states = await h.backend.request('interfaces.list');
        expect(states.map((state) => [state.name, state.lite, state.connected])).toEqual([
            ['HmIP-RF', true, true],
            ['BidCos-RF', true, true],
        ]);
        expect(h.managers).toBe(0);

        const devices = await h.backend.request('devices.list', 'HmIP-RF');
        expect(devices.map((entry) => entry.ADDRESS)).toEqual(['ABC1', 'ABC1:0', 'ABC1:1']);
        // the calls went over the JSON path, and into the RPC log
        expect(fake.calls.some((call) => call.interface === 'HmIP-RF' && call.method === 'listDevices')).toBe(true);
        expect(h.events.some((event) => event.name === 'rpcLog.appended')).toBe(true);
        // no ReGa on openccu-lite (B-62), and the metadata store is the system's
        expect(await h.backend.request('rega.state')).toMatchObject({reason: 'openccu-lite'});
        await until(() =>
            h.events.some(
                (event) =>
                    event.name === 'meta.changed' && (event.payload as {provider: string}).provider === 'occulite',
            ),
        );
        const meta = await h.backend.request('meta.state');
        expect(meta.provider).toBe('occulite');
        expect(meta.reachable).toBe(true);
        expect(
            h.events.some(
                (event) =>
                    event.name === 'notice' &&
                    /lite-rpc with the API token/.test((event.payload as {message: string}).message),
            ),
        ).toBe(true);
    });

    it('offers the interface of an addon the system runs, with what it lists, and forgets it when it goes (B-107)', async () => {
        answerListMethods(fake, {Logic: LOGIC_METHODS});
        const h = await open();
        await h.backend.request('config.set', liteConnection() as never);
        await until(() => h.events.filter((event) => event.name === 'devices.changed').length >= 2);
        await until(() => fake.streamsOpened >= 1);

        // an addon installed while the app runs: it is there without a reconnect
        fake.addInterface('Logic', {devices: LOGIC_DEVICES});
        await until(() =>
            h.events.some(
                (event) =>
                    event.name === 'devices.changed' &&
                    (event.payload as {interfaceName: string}).interfaceName === 'Logic',
            ),
        );
        const states = await h.backend.request('interfaces.list');
        expect(states.find((state) => state.name === 'Logic')).toMatchObject({
            type: 'custom',
            lite: true,
            connected: true,
            discovered: true,
        });
        expect((await h.backend.request('devices.list', 'Logic')).map((entry) => entry.ADDRESS)).toEqual([
            'SV0000001',
            'SV0000001:0',
            'SV0000001:1',
        ]);
        expect(await h.backend.request('interfaces.methodNames', 'Logic')).toEqual(LOGIC_METHODS);
        // no links on an interface that lists no getLinks - and it is not asked for them
        expect(await h.backend.request('links.list', 'Logic')).toEqual([]);
        expect(fake.calls.some((call) => call.interface === 'Logic' && call.method === 'getLinks')).toBe(false);
        // the configured interfaces keep asking for theirs, as the table says
        await h.backend.request('links.list', 'BidCos-RF').catch(() => undefined);
        expect(fake.calls.some((call) => call.interface === 'BidCos-RF' && call.method === 'getLinks')).toBe(true);

        // the addon is removed: its interface goes, and its devices with it
        h.events.length = 0;
        fake.opts.interfaces = ['HmIP-RF', 'BidCos-RF'];
        fake.push('interface', {interface: 'Logic', state: 'removed'});
        await until(() =>
            h.events.some(
                (event) =>
                    event.name === 'devices.changed' &&
                    (event.payload as {interfaceName: string; kind: string}).interfaceName === 'Logic' &&
                    (event.payload as {kind: string}).kind === 'deleted',
            ),
        );
        expect((await h.backend.request('interfaces.list')).map((state) => state.name)).toEqual([
            'HmIP-RF',
            'BidCos-RF',
        ]);
        expect(await h.backend.request('devices.list', 'Logic').catch((error: unknown) => error)).toMatchObject({
            kind: 'config',
        });
    });

    it('feeds the stream into the event pipeline and writes through the paced queue', async () => {
        const h = await open();
        await h.backend.request('config.set', liteConnection() as never);
        await until(() => h.events.filter((event) => event.name === 'devices.changed').length >= 2);
        await until(() => fake.streamsOpened >= 1);

        fake.event('HmIP-RF', 'ABC1:1', 'STATE', false);
        await until(() => h.events.some((event) => event.name === 'rpc.event'));
        const record = h.events.find((event) => event.name === 'rpc.event')?.payload as {
            address: string;
            datapoint: string;
            value: unknown;
        };
        expect(record).toMatchObject({address: 'ABC1:1', datapoint: 'STATE', value: false});

        await h.backend.request('value.set', 'HmIP-RF', 'ABC1:1', 'STATE', true);
        expect(fake.calls.some((call) => call.method === 'setValue' && call.params[0] === 'ABC1:1')).toBe(true);

        // the console: a read straight through (the fake's store holds the event's value; its setValue changes nothing)
        expect(await h.backend.request('rpc.call', 'HmIP-RF', 'getValue', ['ABC1:1', 'STATE'])).toBe(false);
    });

    it('keeps the CCU path for a profile without a token, even on an openccu-lite host', async () => {
        const h = await open({
            createInterfaceManager: (options) => {
                // the manager the CCU path would build; nothing is started here
                return {
                    idle: false,
                    detected: [],
                    states: () => [
                        {
                            name: 'HmIP-RF',
                            type: 'HmIP-RF',
                            protocol: 'xmlrpc',
                            host: options.connection.host,
                            port: 2010,
                            connected: false,
                        },
                    ],
                    client: () => {
                        throw new Error('not in this test');
                    },
                    isConnected: () => false,
                    names: () => ['HmIP-RF'],
                    resolved: () => undefined,
                    start: () => Promise.resolve(),
                    stop: () => Promise.resolve(),
                    unsubscribe: () => Promise.resolve(),
                    subscribe: () => Promise.resolve(),
                    reconnect: () => Promise.resolve(),
                    noteEvent: () => undefined,
                    probeInterfaces: () => Promise.resolve([]),
                    tick: () => Promise.resolve(),
                    callbackIp: '',
                    callbackWarning: undefined,
                } as never;
            },
        });
        await h.backend.request('config.set', liteConnection({metaToken: ''}) as never);
        const states = await h.backend.request('interfaces.list');
        expect(states[0]?.lite).toBeUndefined();
        expect(fake.streamsOpened).toBe(0);
    });

    it('tests a connection: the system, what the token is worth, and a CCU or nothing elsewhere', async () => {
        const h = await open();
        const found = await h.backend.request('connection.test', liteConnection() as never);
        expect(found).toMatchObject({kind: 'openccu-lite', reachable: true, url: fake.url, implementation: 'fakebox'});
        expect(found.token).toEqual({state: 'full', scopes: ['*']});

        expect((await h.backend.request('connection.test', liteConnection({metaToken: ''}) as never)).token).toEqual({
            state: 'none',
            scopes: [],
        });
        expect(
            (await h.backend.request('connection.test', liteConnection({metaToken: 'wrong'}) as never)).token,
        ).toEqual({state: 'refused', scopes: []});

        fake.opts.scopes = ['meta:read'];
        expect((await h.backend.request('connection.test', liteConnection() as never)).token).toEqual({
            state: 'names-only',
            scopes: ['meta:read'],
        });
        // a paired token names its tier, not rpc:read beside it (occulite-client B-3)
        fake.opts.scopes = ['logs:read', 'meta:write', 'rpc:admin', 'system:write'];
        expect((await h.backend.request('connection.test', liteConnection() as never)).token?.state).toBe('full');

        const gone = new FakeBox({});
        const url = await gone.start();
        await gone.stop();
        const nothing = await h.backend.request('connection.test', liteConnection({host: new URL(url).host}) as never);
        expect(nothing).toMatchObject({kind: 'unreachable', reachable: false, reason: 'refused'});

        await expect(h.backend.request('connection.test', liteConnection({host: ''}) as never)).rejects.toMatchObject({
            kind: 'validation',
        });
    });

    it('pairs: the code comes as an event, the approval brings the token', async () => {
        const h = await open();
        expect(await h.backend.request('connection.pair', liteConnection({metaToken: ''}) as never)).toBeNull();
        await until(
            () =>
                h.events.some(
                    (event) => event.name === 'pairing.changed' && (event.payload as PairingState).state === 'approved',
                ),
            5000,
        );
        const steps = h.events
            .filter((event) => event.name === 'pairing.changed')
            .map((event) => event.payload as PairingState);
        expect(steps.map((step) => step.state)).toEqual(['requesting', 'code', 'approved']);
        const code = steps[1] as {code: string};
        expect(code.code).toMatch(/^\d{6}$/);
        const approved = steps[2] as {token: string; fingerprint256: string; scopes: string[]; name: string};
        expect(approved.token).toMatch(/^olt_/);
        expect(approved.fingerprint256).toBe('');
        expect(approved.scopes).toEqual(['rpc:read']);
        // the fake names the token after the app that asked
        expect(approved.name).toBe('homematic-manager-fake');
    });

    it('cancels a pairing, and a second one replaces the first', async () => {
        fake.opts.autoApprove = false;
        const h = await open();
        await h.backend.request('connection.pair', liteConnection({metaToken: ''}) as never);
        await until(() =>
            h.events.some(
                (event) => event.name === 'pairing.changed' && (event.payload as PairingState).state === 'code',
            ),
        );
        const request = [...fake.pairings.values()][0];
        expect(request?.app).toBe('homematic-manager');
        expect(request?.access).toEqual({devices: 'administer', names: 'configure', system: 'configure'});
        expect(await h.backend.request('connection.pairCancel')).toBeNull();
        let steps = h.events
            .filter((event) => event.name === 'pairing.changed')
            .map((event) => (event.payload as PairingState).state);
        expect(steps).toEqual(['requesting', 'code', 'cancelled']);
        // withdrawn on the system as well
        await until(() => [...fake.pairings.values()].every((request) => request.state !== 'pending'));

        await h.backend.request('connection.pair', liteConnection({metaToken: ''}) as never);
        await until(() => h.events.filter((event) => event.name === 'pairing.changed').length >= 5);
        await h.backend.request('connection.pair', liteConnection({metaToken: ''}) as never);
        await until(() => h.events.filter((event) => event.name === 'pairing.changed').length >= 8);
        steps = h.events
            .filter((event) => event.name === 'pairing.changed')
            .map((event) => (event.payload as PairingState).state);
        expect(steps.slice(3)).toEqual(['requesting', 'code', 'cancelled', 'requesting', 'code']);
        expect(await h.backend.request('connection.pairCancel')).toBeNull();
    });

    it('says when there is no openccu-lite system to pair with', async () => {
        const h = await open();
        const gone = new FakeBox({});
        const url = await gone.start();
        await gone.stop();
        await h.backend.request('connection.pair', liteConnection({host: new URL(url).host}) as never);
        await until(() =>
            h.events.some(
                (event) => event.name === 'pairing.changed' && (event.payload as PairingState).state === 'failed',
            ),
        );
        const failed = h.events
            .map((event) => event.payload as PairingState)
            .find((step) => step.state === 'failed') as {message: string};
        expect(failed.message).toMatch(/does not answer \(refused\)/);
    });

    it("answers the state store's times of a channel, and a message's Since from its last change (task 82)", async () => {
        await fake.stop();
        fake = new FakeBox({
            token: 'olt_test',
            interfaces: ['HmIP-RF', 'BidCos-RF'],
            devices: DEVICES,
            values: {
                'HmIP-RF.ABC1:0.UNREACH': {
                    value: true,
                    ts: '2026-09-30T08:00:00.000Z',
                    lc: '2026-09-01T10:00:00.000Z',
                    confirmed: true,
                },
                'HmIP-RF.ABC1:1.STATE': {
                    value: true,
                    ts: '2026-09-29T20:00:00.000Z',
                    lc: '2026-09-29T19:00:00.000Z',
                    confirmed: false,
                    source: 'restored',
                },
                // a channel whose address begins like ABC1:1's
                'HmIP-RF.ABC1:10.STATE': {value: false},
            },
            descriptions: {
                'HmIP-RF.ABC1:0': {UNREACH: {TYPE: 'BOOL', OPERATIONS: 5}},
                'HmIP-RF.ABC1:1': {STATE: {TYPE: 'BOOL', OPERATIONS: 7}},
            },
            meta: {revision: 3, objects: {}, enums: {}},
        });
        await fake.start();
        const h = await open();
        await h.backend.request('config.set', liteConnection() as never);
        await until(() => h.events.filter((event) => event.name === 'devices.changed').length >= 2);

        expect(await h.backend.request('paramset.valueStates', 'HmIP-RF', 'ABC1:1')).toEqual({
            STATE: {
                ts: Date.parse('2026-09-29T20:00:00.000Z'),
                lc: Date.parse('2026-09-29T19:00:00.000Z'),
                confirmed: false,
                source: 'restored',
            },
        });
        // ABC1:10's STATE was not mixed in above; one channel's keys only, and nothing where the store has none
        expect(Object.keys(await h.backend.request('paramset.valueStates', 'HmIP-RF', 'ABC1:0'))).toEqual(['UNREACH']);
        expect(await h.backend.request('paramset.valueStates', 'BidCos-RF', 'LEQ1:1')).toEqual({});

        // the device reports its UNREACH: the message dates from the store's last change, not from now
        fake.event('HmIP-RF', 'ABC1:0', 'UNREACH', true);
        await until(() => h.events.some((event) => event.name === 'rpc.event'));
        const messages = await h.backend.request('serviceMessages.list', 'HmIP-RF');
        expect(messages.find((message) => message.datapoint === 'UNREACH')).toMatchObject({
            address: 'ABC1:0',
            since: Date.parse('2026-09-01T10:00:00.000Z'),
            sinceSource: 'system',
        });
    });

    it('answers no times on the CCU path', async () => {
        const h = await open({
            createInterfaceManager: () =>
                ({
                    idle: false,
                    detected: [],
                    states: () => [],
                    client: () => {
                        throw new Error('not in this test');
                    },
                    isConnected: () => false,
                    names: () => [],
                    resolved: () => undefined,
                    start: () => Promise.resolve(),
                    stop: () => Promise.resolve(),
                    unsubscribe: () => Promise.resolve(),
                    subscribe: () => Promise.resolve(),
                    reconnect: () => Promise.resolve(),
                    noteEvent: () => undefined,
                    probeInterfaces: () => Promise.resolve([]),
                    tick: () => Promise.resolve(),
                    callbackIp: '',
                    callbackWarning: undefined,
                }) as never,
        });
        await h.backend.request('config.set', liteConnection({metaToken: ''}) as never);
        expect(await h.backend.request('paramset.valueStates', 'HmIP-RF', 'ABC1:1')).toEqual({});
    });
});
