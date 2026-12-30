/**
 * D-40: the detection, the credentials and the two things the service does that neither provider
 * does - resolving an address to a ref, and turning "assign these rows to this room" into one
 * revision.
 *
 * The detection is the part with the most ways to be subtly wrong, and every one of them is a user
 * whose names silently stop coming from where they think: a probe that runs when the profile said
 * not to, a probe whose answer is believed although it is a CCU's error page, a fallback that
 * happens quietly when the profile asked for the box.
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {afterEach, beforeEach, describe, expect, it} from 'vitest';

import type {ConnectionConfig, MetaState} from '@homematic-manager/core';

import {NameStore} from '../cache/names.js';
import {META_READ_SCRIPT} from '../rega/scripts.js';
import {MetaService, metaBaseUrl, type MetaRegaLink} from './service.js';

let dataDir: string;
let cacheDir: string;
let names: NameStore;
let notices: string[];
let states: MetaState[];

const VERSION = {api: 'meta', version: 1, format: 1, revision: 4, implementation: 'occulited test'};
const SNAPSHOT = {
    format: 1,
    revision: 4,
    objects: {
        'BidCos-RF.ABC0000001:1': {name: 'Deckenlampe', enums: ['room/eg', 'function/licht'], meta: {}},
    },
    enums: {
        room: {name: {en: 'Rooms', de: 'Räume'}, tree: [{id: 'eg', name: 'Erdgeschoss'}]},
        function: {name: {en: 'Functions', de: 'Gewerke'}, tree: [{id: 'licht', name: 'Licht'}]},
        floor: {name: {en: 'Floors', de: 'Etagen'}, tree: []},
    },
};

interface Recorded {
    url: string;
    method: string;
    authorization: string | undefined;
    body: string | undefined;
}

/** A box made of a function: `/version`, `/snapshot`, an event stream that never sends anything. */
function fakeBox(
    options: {version?: unknown; status?: number; warnings?: () => Response; pairing?: (url: string) => Response} = {},
): {
    fetch: typeof globalThis.fetch;
    calls: Recorded[];
} {
    const calls: Recorded[] = [];
    const fetchImpl = ((url: string | URL, init?: RequestInit) => {
        const address = String(url);
        const headers = (init?.headers ?? {}) as Record<string, string>;
        calls.push({
            url: address,
            method: init?.method ?? 'GET',
            authorization: headers['Authorization'],
            body: typeof init?.body === 'string' ? init.body : undefined,
        });
        const json = (body: unknown, status = 200): Response =>
            new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
        if (address.endsWith('/version')) {
            return Promise.resolve(
                options.status !== undefined && options.status !== 200
                    ? json({}, options.status)
                    : json(options.version ?? VERSION),
            );
        }
        if (address.includes('/events/sse')) {
            // a stream that stays open until the provider aborts it
            return Promise.resolve(
                new Response(
                    new ReadableStream({
                        start() {
                            // nothing; the provider's abort ends it
                        },
                    }),
                    {headers: {'Content-Type': 'text/event-stream'}},
                ),
            );
        }
        if (address.endsWith('/snapshot')) {
            return Promise.resolve(json(SNAPSHOT));
        }
        if (address.includes('/api/system/v1/radio/hmip/pairing')) {
            return Promise.resolve(options.pairing?.(address) ?? json({error: 'unknown-path', message: 'no'}, 404));
        }
        if (address.endsWith('/api/system/v1/warnings')) {
            return Promise.resolve(options.warnings?.() ?? json({error: 'unknown-path', message: 'no'}, 404));
        }
        return Promise.resolve(json({revision: 5}));
    }) as unknown as typeof globalThis.fetch;
    return {fetch: fetchImpl, calls};
}

function connection(overrides: Partial<ConnectionConfig> = {}): ConnectionConfig {
    return {
        host: 'ccu',
        interfaces: [],
        autoDetect: false,
        extraInterfaces: [],
        tls: false,
        rega: false,
        callback: {ip: '127.0.0.1', xmlrpcPort: 0, binrpcPort: 0},
        writePaceMs: 0,
        rpcLogFolder: '',
        ...overrides,
    };
}

async function service(
    overrides: Partial<ConnectionConfig>,
    fetchImpl?: typeof globalThis.fetch,
    interfaceOf: (address: string) => string | undefined = () => 'BidCos-RF',
    rega?: MetaRegaLink,
    channelsOf?: (interfaceName: string, device: string) => readonly string[],
): Promise<MetaService> {
    return MetaService.create({
        connection: connection(overrides),
        dataDir,
        cacheDir,
        names,
        interfaceOf,
        onChanged: () => undefined,
        onStateChanged: (state) => states.push(state),
        onNotice: (level, message) => notices.push(`${level}: ${message}`),
        localTokenFile: path.join(dataDir, 'no-local-token'),
        ...(fetchImpl === undefined ? {} : {fetch: fetchImpl}),
        ...(rega === undefined ? {} : {rega}),
        ...(channelsOf === undefined ? {} : {channelsOf}),
    });
}

/** A ReGa made of a function: the read script answers with one channel in one room. */
function fakeRega(available = true, meta?: string): MetaRegaLink & {scripts: string[]} {
    const scripts: string[] = [];
    return {
        available,
        scripts,
        exec: (script) => {
            scripts.push(script);
            return Promise.resolve({
                output:
                    script === META_READ_SCRIPT && meta !== undefined
                        ? meta
                        : script === META_READ_SCRIPT
                          ? JSON.stringify({
                                objects: [
                                    {id: 1, address: 'ABC0000001:1', interface: 'BidCos-RF', name: 'Deckenlampe'},
                                ],
                                rooms: [{id: 10, name: 'Erdgeschoss', channels: [1]}],
                                functions: [],
                            })
                          : '',
            });
        },
    };
}

beforeEach(async () => {
    dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hmm-meta-service-'));
    cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hmm-meta-service-cache-'));
    names = new NameStore();
    notices = [];
    states = [];
});

afterEach(async () => {
    await fs.rm(dataDir, {recursive: true, force: true});
    await fs.rm(cacheDir, {recursive: true, force: true});
});

describe('metaBaseUrl', () => {
    it('is the loopback on the box itself', () => {
        expect(metaBaseUrl(connection({local: true}))).toBe('http://127.0.0.1');
    });

    it('follows the scheme the profile uses for the CCU', () => {
        expect(metaBaseUrl(connection({host: 'ccu'}))).toBe('http://ccu');
        expect(metaBaseUrl(connection({host: 'ccu', tls: true}))).toBe('https://ccu');
    });

    it('is empty without a host, so nothing is probed before the profile is configured', () => {
        expect(metaBaseUrl(connection({host: '   '}))).toBe('');
    });

    it('is overridden by metaUrl, trailing slash and all', () => {
        expect(metaBaseUrl(connection({metaUrl: 'http://box:2133/'}))).toBe('http://box:2133');
    });
});

describe('the detection', () => {
    it('uses the box when /version answers', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box'}, box.fetch);
        expect(meta.kind).toBe('occulite');
        expect(meta.onBox).toBe(true);
        expect(meta.version?.implementation).toBe('occulited test');
        expect(box.calls[0]?.url).toBe('http://box/api/meta/v1/version');
        expect(notices.join('\n')).toContain('openccu-lite detected');
    });

    it('talks to the https:// URL the system redirected to, for the store and its other APIs (B-67)', async () => {
        const box = fakeBox();
        const redirecting = ((url: string | URL, init?: RequestInit) =>
            String(url).startsWith('http://')
                ? Promise.resolve(
                      new Response(null, {
                          status: 301,
                          headers: {Location: String(url).replace('http://', 'https://')},
                      }),
                  )
                : box.fetch(url, init)) as typeof globalThis.fetch;
        const meta = await service({host: '10.0.0.5'}, redirecting);
        await meta.start();
        expect(meta.kind).toBe('occulite');
        expect(meta.boxUrl).toBe('https://10.0.0.5');
        expect(box.calls.map((call) => call.url)).toContain('https://10.0.0.5/api/meta/v1/snapshot');
        expect(box.calls.every((call) => call.url.startsWith('https://'))).toBe(true);
        await meta.stop();
    });

    it("takes the connect's probe of the host, with the URL it found (B-67)", async () => {
        const box = fakeBox();
        const meta = await MetaService.create({
            connection: connection({host: '10.0.0.5'}),
            dataDir,
            cacheDir,
            names,
            interfaceOf: () => 'BidCos-RF',
            onChanged: () => undefined,
            onStateChanged: (state) => states.push(state),
            onNotice: (level, message) => notices.push(`${level}: ${message}`),
            localTokenFile: path.join(dataDir, 'no-local-token'),
            fetch: box.fetch,
            hostProbe: {answer: VERSION, baseUrl: 'https://10.0.0.5'},
        });
        expect(meta.boxUrl).toBe('https://10.0.0.5');
        // the probe was taken as it was: nothing asked /version again
        expect(box.calls).toEqual([]);
    });

    it('says so when the https:// certificate is not trusted, and keeps saying it in the state (B-67)', async () => {
        const certificate = {
            url: 'https://10.0.0.5',
            code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
            certificate: {subject: 'lite.lan', issuer: 'LAN CA', fingerprint256: 'AA:BB', validTo: 'Jan 1 2027'},
        };
        const meta = await MetaService.create({
            connection: connection({host: '10.0.0.5'}),
            dataDir,
            cacheDir,
            names,
            interfaceOf: () => 'BidCos-RF',
            onChanged: () => undefined,
            onStateChanged: (state) => states.push(state),
            onNotice: (level, message) => notices.push(`${level}: ${message}`),
            localTokenFile: path.join(dataDir, 'no-local-token'),
            hostProbe: {answer: undefined, baseUrl: 'https://10.0.0.5', certificate},
        });
        expect(meta.kind).toBe('local');
        expect(meta.state().certificate).toEqual(certificate);
        expect(notices.join('\n')).toContain('whose certificate is not trusted (UNABLE_TO_GET_ISSUER_CERT_LOCALLY)');
        await meta.start();
        expect(states.at(-1)?.certificate).toEqual(certificate);
        await meta.stop();
    });

    it('stays local when a CCU answers 404', async () => {
        const box = fakeBox({status: 404});
        const meta = await service({metaUrl: 'http://ccu'}, box.fetch);
        expect(meta.kind).toBe('local');
        expect(notices.join('\n')).not.toContain('openccu-lite detected');
    });

    /**
     * Task 66: the pairing fact is asked of the system afresh each time, not taken from the probe -
     * the system derives it from its files on every call, so a key-mode switch there shows at the
     * next dialog. A connection without a system has nothing to say and asks nothing.
     */
    it('reads the HmIP pairing fact from the system afresh, and has none without a system', async () => {
        const fact = {keyserver_mode: 'LOCAL', device_keys: 1, offline_pairing: false};
        const box = fakeBox({version: {...VERSION, hmip: fact}});
        const meta = await service({metaUrl: 'http://box'}, box.fetch);
        const probes = (): number => box.calls.filter((call) => call.url.endsWith('/version')).length;
        expect(probes()).toBe(1);
        expect(meta.version?.hmip).toEqual(fact);
        await expect(meta.hmipPairing()).resolves.toEqual(fact);
        expect(probes()).toBe(2);

        // a system from before task 192: detected, but nothing to say about pairing
        const older = fakeBox();
        await expect((await service({metaUrl: 'http://box'}, older.fetch)).hmipPairing()).resolves.toBeUndefined();

        const ccu = fakeBox({status: 404});
        const local = await service({metaUrl: 'http://ccu'}, ccu.fetch);
        await expect(local.hmipPairing()).resolves.toBeUndefined();
        expect(ccu.calls.length).toBe(1);
    });

    /**
     * Task 88: the declined keys are the system's warning `hmip-key-declined`, read from its
     * warnings API with the system API's credential; a system without the route, a credential it
     * refuses and a CCU all have nothing to say.
     */
    it("reads the declined HmIP keys from the system's warnings, and has none without a system", async () => {
        const json = (body: unknown, status = 200): Response =>
            new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
        const decline = {
            id: 'hmip-key-declined',
            variant: '3014F711A000000000000088@2026-10-03T10:45:12Z',
            severity: 'warning',
            params: {sgtin: '3014F711A000000000000088', address: '00000000000088', at: '2026-10-03T10:45:12Z'},
        };
        let answer = (): Response => json({warnings: [decline]});
        const box = fakeBox({warnings: () => answer()});
        const meta = await service(
            {metaUrl: 'http://box', metaToken: 'olt_0123456789abcdef0123456789abcdef'},
            box.fetch,
        );
        await expect(meta.hmipKeyDeclines()).resolves.toEqual([
            {
                sgtin: '3014F711A000000000000088',
                address: '00000000000088',
                at: '2026-10-03T10:45:12Z',
                variant: '3014F711A000000000000088@2026-10-03T10:45:12Z',
            },
        ]);
        const call = box.calls.find((entry) => entry.url.endsWith('/api/system/v1/warnings'));
        expect(call?.method).toBe('GET');
        expect(call?.authorization).toBe('Bearer olt_0123456789abcdef0123456789abcdef');

        answer = () => json({warnings: []});
        await expect(meta.hmipKeyDeclines()).resolves.toEqual([]);
        // a credential the system refuses, a system without the route: nothing to say
        answer = () => json({error: 'forbidden', message: 'system:read'}, 403);
        await expect(meta.hmipKeyDeclines()).resolves.toBeUndefined();
        answer = () => json({error: 'unknown-path', message: 'no'}, 404);
        await expect(meta.hmipKeyDeclines()).resolves.toBeUndefined();
        answer = () => new Response('<html>', {status: 200, headers: {'Content-Type': 'text/html'}});
        await expect(meta.hmipKeyDeclines()).resolves.toBeUndefined();

        const ccu = fakeBox({status: 404});
        const local = await service({metaUrl: 'http://ccu'}, ccu.fetch);
        await expect(local.hmipKeyDeclines()).resolves.toBeUndefined();
        expect(ccu.calls.length).toBe(1);
    });

    /**
     * Task 88: why a pairing failed is the system's pairing route (occulited task 158), read with
     * the system API's credential and `since` passed back as it came; a system without the route
     * (404), a credential it refuses, an answer that is not the route's and a CCU have nothing to say.
     */
    it("reads the HmIP pairing attempts from the system's pairing route, and none without a system", async () => {
        const json = (body: unknown, status = 200): Response =>
            new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
        const attempt = {
            sgtin: '3014F711A000000000000088',
            address: '00000000000088',
            outcome: 'aborted',
            reason: 'key-server-unreachable',
            failed: true,
            at: '2026-11-21T10:45:12Z',
            http_status: 503,
            requests: 2,
            message: {en: 'en text', de: 'de text'},
            line: 'Aborting inclusion process; device 3014F711A000000000000088 will stay in inclusion state',
        };
        let answer = (): Response =>
            json({now: '2026-11-21T10:46:00.123+01:00', keyserver_mode: 'KEYSERVER', attempts: [attempt]});
        const box = fakeBox({pairing: () => answer()});
        const meta = await service(
            {metaUrl: 'http://box', metaToken: 'olt_0123456789abcdef0123456789abcdef'},
            box.fetch,
        );
        await expect(meta.hmipPairingAttempts()).resolves.toEqual({
            now: '2026-11-21T10:46:00.123+01:00',
            attempts: [
                {
                    sgtin: '3014F711A000000000000088',
                    address: '00000000000088',
                    outcome: 'aborted',
                    reason: 'key-server-unreachable',
                    failed: true,
                    at: '2026-11-21T10:45:12Z',
                    http_status: 503,
                    message: {en: 'en text', de: 'de text'},
                },
            ],
        });
        const call = box.calls.find((entry) => entry.url.includes('/api/system/v1/radio/hmip/pairing'));
        expect(call?.method).toBe('GET');
        expect(call?.url).toBe('http://box/api/system/v1/radio/hmip/pairing');
        expect(call?.authorization).toBe('Bearer olt_0123456789abcdef0123456789abcdef');

        // the window's start goes back as `since`, encoded (a `+` in a query is a space otherwise)
        await meta.hmipPairingAttempts('2026-11-21T10:46:00.123+01:00');
        expect(box.calls.at(-1)?.url).toBe(
            'http://box/api/system/v1/radio/hmip/pairing?since=2026-11-21T10%3A46%3A00.123%2B01%3A00',
        );

        // a credential the system refuses, a system without the route, no route answer: nothing to say
        answer = () => json({error: 'forbidden', message: 'system:read'}, 403);
        await expect(meta.hmipPairingAttempts()).resolves.toBeUndefined();
        answer = () => json({error: 'unknown-path', message: 'no'}, 404);
        await expect(meta.hmipPairingAttempts()).resolves.toBeUndefined();
        answer = () => json({error: 'unsupported', message: 'no journal'}, 501);
        await expect(meta.hmipPairingAttempts()).resolves.toBeUndefined();
        answer = () => new Response('<html>', {status: 200, headers: {'Content-Type': 'text/html'}});
        await expect(meta.hmipPairingAttempts()).resolves.toBeUndefined();

        const ccu = fakeBox({status: 404});
        const local = await service({metaUrl: 'http://ccu'}, ccu.fetch);
        await expect(local.hmipPairingAttempts()).resolves.toBeUndefined();
        expect(ccu.calls.length).toBe(1);
    });

    it('stays local when the answer is JSON but not this API', async () => {
        const box = fakeBox({version: {hello: 'world'}});
        expect((await service({metaUrl: 'http://ccu'}, box.fetch)).kind).toBe('local');
    });

    it('does not probe at all when the profile says local', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box', metaProvider: 'local'}, box.fetch);
        expect(meta.kind).toBe('local');
        expect(box.calls).toEqual([]);
    });

    it('says so when the profile asks for the box and there is none', async () => {
        const box = fakeBox({status: 404});
        const meta = await service({metaUrl: 'http://box', metaProvider: 'occulite'}, box.fetch);
        expect(meta.kind).toBe('local');
        expect(notices.join('\n')).toContain('no openccu-lite metadata API');
    });

    it('probes nothing without a host', async () => {
        const box = fakeBox();
        const meta = await service({host: ''}, box.fetch);
        expect(meta.kind).toBe('local');
        expect(box.calls).toEqual([]);
    });
});

describe('the credentials', () => {
    it('reads with the configured token and writes with the session', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box', metaToken: 'olt_configured'}, box.fetch);
        meta.setSessionCredential('@sessionid1@');
        await meta.start();
        await meta.setNames([{address: 'ABC0000001:1', name: 'Neu'}]);
        await meta.stop();

        const snapshot = box.calls.find((call) => call.url.endsWith('/snapshot'));
        const write = box.calls.find((call) => call.method === 'POST');
        expect(snapshot?.authorization).toBe('Bearer olt_configured');
        expect(write?.authorization).toBe('Bearer sessionid1');
    });

    it('writes with the configured token when there is no session', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box', metaToken: 'olt_configured'}, box.fetch);
        await meta.start();
        await meta.setNames([{address: 'ABC0000001:1', name: 'Neu'}]);
        await meta.stop();
        expect(box.calls.find((call) => call.method === 'POST')?.authorization).toBe('Bearer olt_configured');
    });
});

describe('reading a box', () => {
    it('applies the names to the name cache by address', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box'}, box.fetch);
        await meta.start();
        expect(names.get('ABC0000001:1')).toBe('Deckenlampe');
        expect(meta.state()).toMatchObject({provider: 'occulite', reachable: true, objects: 1});
        await meta.stop();
    });

    it('turns the trees into arrays of names, in tree order', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box'}, box.fetch);
        await meta.start();
        expect(meta.objects()['BidCos-RF.ABC0000001:1']).toEqual({
            name: 'Deckenlampe',
            enums: ['room/eg', 'function/licht'],
            rooms: ['Erdgeschoss'],
            functions: ['Licht'],
        });
        await meta.stop();
    });
});

describe('refs', () => {
    it('builds one from the interface that reports the address', async () => {
        const meta = await service({metaProvider: 'local'}, undefined, () => 'HmIP-RF');
        await meta.start();
        expect(meta.refFor('0001D3C99C7D4B:3')).toBe('HmIP-RF.0001D3C99C7D4B:3');
    });

    it('falls back to the ref the store already uses when no interface reports it', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box'}, box.fetch, () => undefined);
        await meta.start();
        expect(meta.refFor('ABC0000001:1')).toBe('BidCos-RF.ABC0000001:1');
        expect(meta.refFor('NOTHERE:1')).toBeUndefined();
        await meta.stop();
    });
});

describe('the taxonomy', () => {
    it('derives a stable id from the name and resolves a collision', async () => {
        const meta = await service({metaProvider: 'local'});
        await meta.start();
        expect(await meta.createNode('room', null, 'Küche')).toBe('room/kueche');
        expect(await meta.createNode('room', null, 'Kueche')).toBe('room/kueche-2');
        expect(await meta.createNode('room', 'room/kueche', 'Speisekammer')).toBe('room/kueche/speisekammer');
    });

    it('refuses a taxonomy that does not exist rather than creating one', async () => {
        const meta = await service({metaProvider: 'local'});
        await meta.start();
        await expect(meta.createNode('nope', null, 'x')).rejects.toThrow(/not a taxonomy/);
    });

    it('assigns a selection to a room in one go, naming what the store does not know yet', async () => {
        const meta = await service({metaProvider: 'local'});
        await meta.start();
        names.set([{address: 'ABC0000001:1', name: 'Deckenlampe'}]);
        await meta.createNode('room', null, 'Wohnzimmer');
        await meta.assign(['BidCos-RF.ABC0000001:1', 'BidCos-RF.ABC0000002:1'], 'room/wohnzimmer', true);
        expect(meta.objects()['BidCos-RF.ABC0000001:1']).toMatchObject({name: 'Deckenlampe', rooms: ['Wohnzimmer']});
        // an address the name cache does not know either keeps the address as its name
        expect(meta.objects()['BidCos-RF.ABC0000002:1']).toMatchObject({name: 'ABC0000002:1'});

        await meta.assign(['BidCos-RF.ABC0000001:1'], 'room/wohnzimmer', false);
        expect(meta.objects()['BidCos-RF.ABC0000001:1']?.rooms).toEqual([]);
    });

    /**
     * B-117: a device row stands for its channels on openccu-lite as on a CCU. Up to 4.0.1 the room
     * went to the device alone, and a consumer that shows channels had an empty room.
     */
    it('assigns a device row through its channels, the unnamed ones too, in one write, and takes both out', async () => {
        const channels = (interfaceName: string, device: string): string[] =>
            interfaceName === 'BidCos-RF' && device === 'ABC0000001'
                ? [0, 1, 2].map((n) => `${device}:${String(n)}`)
                : [];
        const meta = await service({metaProvider: 'local'}, undefined, undefined, undefined, channels);
        await meta.start();
        names.set([{address: 'ABC0000001:1', name: 'Deckenlampe'}]);
        await meta.createNode('room', null, 'Wohnzimmer');
        const revision = meta.state().revision;

        await meta.assign(['BidCos-RF.ABC0000001'], 'room/wohnzimmer', true);
        expect(meta.state().revision).toBe(revision + 1);
        expect(meta.objects()).toEqual({
            'BidCos-RF.ABC0000001:1': expect.objectContaining({name: 'Deckenlampe', rooms: ['Wohnzimmer']}) as unknown,
            'BidCos-RF.ABC0000001:2': expect.objectContaining({name: 'ABC0000001:2', rooms: ['Wohnzimmer']}) as unknown,
        });

        // what an earlier version stored at the device goes with its channels'
        await meta.setNames([{address: 'ABC0000001', name: 'Dimmer'}]);
        await meta.setMembership([{ref: 'BidCos-RF.ABC0000001', paths: ['room/wohnzimmer']}]);
        await meta.assign(['BidCos-RF.ABC0000001'], 'room/wohnzimmer', false);
        expect(Object.values(meta.objects()).flatMap((object) => object.enums)).toEqual([]);
    });

    it('does nothing when the assignment is already what was asked for', async () => {
        const meta = await service({metaProvider: 'local'});
        await meta.start();
        await meta.createNode('room', null, 'Wohnzimmer');
        await meta.assign(['BidCos-RF.A:1'], 'room/wohnzimmer', true);
        const revision = meta.state().revision;
        await meta.assign(['BidCos-RF.A:1'], 'room/wohnzimmer', true);
        expect(meta.state().revision).toBe(revision);
    });
});

describe('ReGa as the store (task 27)', () => {
    it('is what auto picks when there is no box and ReGa answered', async () => {
        const box = fakeBox({status: 404});
        const rega = fakeRega();
        const meta = await service({metaUrl: 'http://ccu', rega: true}, box.fetch, undefined, rega);
        expect(meta.kind).toBe('rega');
        expect(meta.onBox).toBe(false);
        expect(notices.join('\n')).toContain('rooms and functions come from ReGa');

        await meta.start();
        expect(rega.scripts).toEqual([META_READ_SCRIPT]);
        expect(meta.state()).toMatchObject({provider: 'rega', reachable: true, writable: true, flat: true});
        expect(meta.objects()['BidCos-RF.ABC0000001:1']?.rooms).toEqual(['Erdgeschoss']);
        // the names ReGa holds are the names the application shows
        expect(names.get('ABC0000001:1')).toBe('Deckenlampe');
        await meta.refresh();
        expect(rega.scripts).toHaveLength(2);
    });

    it('goes back to the profile store when auto took ReGa and the first read fails', async () => {
        const box = fakeBox({status: 404});
        const rega = fakeRega(true, 'not the document');
        const meta = await service({metaUrl: 'http://ccu', rega: true}, box.fetch, undefined, rega);
        expect(meta.kind).toBe('rega');
        await meta.start();
        expect(meta.kind).toBe('local');
        expect(meta.state()).toMatchObject({provider: 'local', reachable: true, writable: true});
        expect(states.at(-1)).toMatchObject({provider: 'local', reachable: true});
        expect(notices.join('\n')).toContain('stay in this profile');
        // and the profile's own file is what a write goes to from now on
        await meta.createNode('room', null, 'Küche');
        expect(meta.enums()['room']?.tree.map((node) => node.name)).toEqual(['Küche']);
        expect(rega.scripts).toEqual([META_READ_SCRIPT]);
    });

    it('insists on ReGa when the profile says so, even when the script fails', async () => {
        const box = fakeBox({status: 404});
        const meta = await service(
            {metaUrl: 'http://ccu', rega: true, metaProvider: 'rega'},
            box.fetch,
            undefined,
            fakeRega(true, 'not the document'),
        );
        await meta.start();
        expect(meta.kind).toBe('rega');
        expect(meta.state()).toMatchObject({provider: 'rega', reachable: false});
    });

    it('stays local when ReGa is on but has not answered', async () => {
        const box = fakeBox({status: 404});
        const meta = await service({metaUrl: 'http://ccu', rega: true}, box.fetch, undefined, fakeRega(false));
        expect(meta.kind).toBe('local');
    });

    it('lets the box win over ReGa', async () => {
        const box = fakeBox();
        const meta = await service({metaUrl: 'http://box', rega: true}, box.fetch, undefined, fakeRega());
        expect(meta.kind).toBe('occulite');
    });

    it('insists on ReGa when the profile says so, even before it answered, and never probes', async () => {
        const box = fakeBox();
        const rega = fakeRega(false);
        const meta = await service({metaUrl: 'http://box', metaProvider: 'rega'}, box.fetch, undefined, rega);
        expect(meta.kind).toBe('rega');
        expect(box.calls).toEqual([]);
    });

    it('says so when the profile asks for ReGa and ReGa is switched off', async () => {
        const box = fakeBox({status: 404});
        const meta = await service({metaUrl: 'http://ccu', metaProvider: 'rega'}, box.fetch);
        expect(meta.kind).toBe('local');
        expect(notices.join('\n')).toContain('ReGa is switched off');
    });

    it('does not take ReGa when the profile says local', async () => {
        const meta = await service({metaProvider: 'local'}, undefined, undefined, fakeRega());
        expect(meta.kind).toBe('local');
    });

    it('turns "assign these rows" into Add/Remove statements on ReGa', async () => {
        const box = fakeBox({status: 404});
        const rega = fakeRega();
        const meta = await service({metaUrl: 'http://ccu', rega: true}, box.fetch, undefined, rega);
        await meta.start();
        await meta.assign(['BidCos-RF.ABC0000001:1'], 'room/r10', false);
        expect(rega.scripts.at(-1)).toBe('dom.GetObject(10).Remove(1);\n');
        expect(meta.objects()['BidCos-RF.ABC0000001:1']?.rooms).toEqual([]);
    });

    /**
     * Task 49: a device row on a CCU. ReGa files channels, so a device holds no path of its own, and
     * a device's membership list is applied to each of its channels as their complete list - an
     * assign that sent the device's (empty) list plus the room took the channels out of every other
     * room and function, and a removal through the device removed nothing.
     */
    it('assigns a device row on ReGa through its channels, and touches no other membership', async () => {
        const box = fakeBox({status: 404});
        const rega = fakeRega(
            true,
            JSON.stringify({
                objects: [
                    {id: 1, address: 'ABC0000001', interface: 'BidCos-RF', name: 'Dimmer'},
                    {id: 2, address: 'ABC0000001:0', interface: 'BidCos-RF', name: 'Dimmer:0'},
                    {id: 3, address: 'ABC0000001:1', interface: 'BidCos-RF', name: 'Dimmer:1'},
                    {id: 4, address: 'ABC0000001:2', interface: 'BidCos-RF', name: 'Dimmer:2'},
                ],
                rooms: [
                    {id: 10, name: 'Erdgeschoss', channels: [3]},
                    {id: 11, name: 'Bad', channels: [3]},
                ],
                functions: [{id: 20, name: 'Licht', channels: [3, 4]}],
            }),
        );
        const meta = await service({metaUrl: 'http://ccu', rega: true}, box.fetch, undefined, rega);
        await meta.start();

        await meta.assign(['BidCos-RF.ABC0000001'], 'room/r11', true);
        // the channel already in Bad is left alone, Erdgeschoss and Licht stay, :0 is not filed
        expect(rega.scripts.at(-1)).toBe('dom.GetObject(11).Add(4);\n');
        expect(meta.objects()['BidCos-RF.ABC0000001:1']?.enums).toEqual(['room/r10', 'room/r11', 'function/r20']);
        expect(meta.objects()['BidCos-RF.ABC0000001:2']?.enums).toEqual(['room/r11', 'function/r20']);
        expect(meta.objects()['BidCos-RF.ABC0000001:0']?.enums).toEqual([]);

        await meta.assign(['BidCos-RF.ABC0000001'], 'room/r10', false);
        expect(rega.scripts.at(-1)).toBe('dom.GetObject(10).Remove(3);\n');
        expect(meta.objects()['BidCos-RF.ABC0000001:1']?.enums).toEqual(['room/r11', 'function/r20']);
        expect(meta.objects()['BidCos-RF.ABC0000001:2']?.enums).toEqual(['room/r11', 'function/r20']);
    });
});
