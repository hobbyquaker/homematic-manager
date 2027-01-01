import {describe, expect, it} from 'vitest';

import {layoutNetwork, routingNetwork, routingResolver, separate, type RoutingNetwork} from './routingNetwork.js';
import type {RoutingEntry} from './routingTable.js';

function entry(
    destination: string,
    nextHop: string,
    distance: number,
    extra: Partial<RoutingEntry> = {},
): RoutingEntry {
    return {
        index: 0,
        destination,
        nextHop,
        distance,
        rssi: undefined,
        isStatic: false,
        isNeighbour: distance === 1,
        macSequenceValid: true,
        accessController: false,
        router: false,
        portable: false,
        listenerMode: '',
        omValid: true,
        ...extra,
    };
}

function edgeKeys(network: RoutingNetwork): string[] {
    return network.edges.map((edge) => `${edge.from}-${edge.to}${edge.assumed ? '?' : ''}`).sort();
}

describe('the routing resolver (task 98)', () => {
    const devices = [
        {ADDRESS: '001357098D41DA', TYPE: 'HmIP-BBL', RF_ADDRESS: 2_353_240},
        {ADDRESS: '000193C99510F3', TYPE: 'HMIP-WRC2', RF_ADDRESS: 7_387_176},
        {ADDRESS: 'HmIP-RCV-1', TYPE: 'HmIP-RCV-50', RF_ADDRESS: 12_042_205},
    ];
    const resolve = routingResolver(devices, {id: 'AP-SGTIN', radioAddresses: [12_042_205]});

    it('maps a serial in any case, a decimal and a hexadecimal radio address to the device', () => {
        expect(resolve('001357098d41da')).toBe('001357098D41DA');
        expect(resolve('2353240')).toBe('001357098D41DA');
        expect(resolve('23E858')).toBe('001357098D41DA');
        expect(resolve('0x23e858')).toBe('001357098D41DA');
        expect(resolve(' 70B828 ')).toBe('000193C99510F3');
    });

    it('maps the access point radio address and its own id to the access point, and leaves the unknown alone', () => {
        expect(resolve('12042205')).toBe('AP-SGTIN');
        expect(resolve('B7BFDD')).toBe('AP-SGTIN');
        expect(resolve('ap-sgtin')).toBe('AP-SGTIN');
        expect(resolve('FFFFFF')).toBe('FFFFFF');
        expect(resolve('something else')).toBe('something else');
    });
});

describe('the merged routing network (task 98)', () => {
    it('joins two routers by their tables, the neighbours direct and the rest through their next hop', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [
                {
                    router: 'R1',
                    entries: [entry('AP', 'AP', 1, {accessController: true, rssi: -50}), entry('D1', 'D1', 1)],
                },
                {
                    router: 'R2',
                    entries: [entry('R1', 'R1', 1, {rssi: -60}), entry('D2', 'R1', 2), entry('D3', 'D3', 1)],
                },
            ],
            devices: ['R1', 'R2', 'D1', 'D2', 'D3', 'D4'],
        });
        expect(edgeKeys(network)).toEqual(['AP-D4?', 'R1-AP', 'R1-D1', 'R1-D2', 'R2-D3', 'R2-R1']);
        // R2 reaches the access point through R1 - no assumed edge for it
        expect(network.edges.find((edge) => edge.from === 'AP' && edge.to === 'R2')).toBeUndefined();
        const byId = Object.fromEntries(network.nodes.map((node) => [node.id, node]));
        expect(byId['AP']?.kind).toBe('access-point');
        expect(byId['R1']?.kind).toBe('router');
        expect(byId['D2']?.kind).toBe('device');
        expect(byId['D4']?.listed).toBe(false);
        expect(byId['D1']?.listed).toBe(true);
        expect(network.edges.find((edge) => edge.from === 'R1' && edge.to === 'AP')?.rssi).toBe(-50);
        // the routes as the routers reported them, for the table beside the graph
        expect(network.routes.map((route) => `${route.router}>${route.destination} via ${route.nextHop}`)).toEqual([
            'R1>AP via AP',
            'R1>D1 via D1',
            'R2>R1 via R1',
            'R2>D2 via R1',
            'R2>D3 via D3',
        ]);
    });

    it('assumes a direct link for a router whose table names no access point, and for every unlisted device', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [{router: 'R1', entries: [entry('D1', 'D1', 1)]}],
            devices: ['R1', 'D1', 'D2', 'AP'],
            routers: ['R3'],
            accessPoints: ['HAP'],
        });
        expect(edgeKeys(network)).toEqual(['AP-D2?', 'AP-HAP?', 'AP-R1?', 'AP-R3?', 'R1-D1']);
        expect(network.nodes.find((node) => node.id === 'HAP')?.kind).toBe('access-point');
        expect(network.nodes.find((node) => node.id === 'R3')?.kind).toBe('router');
    });

    it('gives every link its kind, and takes what is on the network or the bus for known', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [{router: 'R1', entries: [entry('AP', 'AP', 1), entry('HAP', 'HAP', 1)]}],
            devices: ['R1', 'D1', 'D2', 'HAP', 'DRAP', 'DALI', 'W1'],
            accessPoints: ['HAP', 'DRAP'],
            wiredAccessPoint: 'DRAP',
            connections: {R1: 'radio', D1: 'radio', HAP: 'ip', DRAP: 'ip', DALI: 'ip', W1: 'wired'},
        });
        const kinds = Object.fromEntries(
            network.edges.map((edge) => [`${edge.from}-${edge.to}${edge.assumed ? '?' : ''}`, edge.connection]),
        );
        expect(kinds).toEqual({
            'R1-AP': 'radio',
            'R1-HAP': 'radio',
            'AP-HAP': 'ip',
            'AP-DRAP': 'ip',
            'AP-DALI': 'ip',
            'DRAP-W1': 'wired',
            'AP-D1?': 'radio',
            // nobody said how D2 is connected
            'AP-D2?': 'unknown',
        });
        expect(network.nodes.find((node) => node.id === 'DALI')?.kind).toBe('device');
        // the links no router's table can list are in the table as well, without hops
        expect(
            network.routes.map((route) => [route.router, route.destination, route.connection, route.distance]),
        ).toEqual([
            ['R1', 'AP', 'radio', 1],
            ['R1', 'HAP', 'radio', 1],
            ['AP', 'HAP', 'ip', undefined],
            ['AP', 'DRAP', 'ip', undefined],
            ['AP', 'DALI', 'ip', undefined],
            ['DRAP', 'W1', 'wired', undefined],
        ]);
    });

    it('does not guess the access point of a wired device when there are several', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [],
            devices: ['W1'],
            accessPoints: ['DRAP1', 'DRAP2'],
            connections: {DRAP1: 'ip', DRAP2: 'ip', W1: 'wired'},
        });
        expect(network.edges.find((edge) => edge.to === 'W1')).toMatchObject({
            from: 'AP',
            assumed: true,
            connection: 'wired',
        });
    });

    it('keeps one edge per pair, the measured one', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [
                {router: 'R1', entries: [entry('AP', 'AP', 1), entry('R2', 'R2', 1, {rssi: -70})]},
                {router: 'R2', entries: [entry('R1', 'R1', 1, {rssi: -65}), entry('AP', 'R1', 2)]},
            ],
            devices: [],
        });
        const between = network.edges.filter(
            (edge) => [edge.from, edge.to].includes('R1') && [edge.from, edge.to].includes('R2'),
        );
        expect(between).toHaveLength(1);
        expect(between[0]?.assumed).toBe(false);
    });

    it('skips a router listing itself, resolves through the resolver, and marks what a table calls a router', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [
                {
                    router: 'R1',
                    entries: [entry('r1', 'r1', 0), entry('0A', '0A', 1, {router: true}), entry('AP', 'AP', 1)],
                },
            ],
            devices: [],
            resolve: (id) => (id === 'r1' ? 'R1' : id === '0A' ? 'DEV' : id),
        });
        expect(network.routes.map((route) => route.destination)).toEqual(['DEV', 'AP']);
        expect(network.nodes.find((node) => node.id === 'DEV')?.kind).toBe('router');
    });

    it('lays the access point out in the middle and every node on a ring by its hops from it', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [{router: 'R1', entries: [entry('AP', 'AP', 1), entry('D1', 'D1', 1), entry('D2', 'D1', 2)]}],
            devices: ['D3'],
        });
        const positions = layoutNetwork(network, 600);
        expect(positions.get('AP')).toEqual({x: 300, y: 300, ring: 0});
        expect(positions.get('R1')?.ring).toBe(1);
        expect(positions.get('D3')?.ring).toBe(1);
        expect(positions.get('D1')?.ring).toBe(2);
        expect(positions.get('D2')?.ring).toBe(3);
        for (const node of network.nodes) {
            const p = positions.get(node.id);
            expect(p, node.id).toBeDefined();
            expect(p!.x).toBeGreaterThanOrEqual(0);
            expect(p!.x).toBeLessThanOrEqual(600);
            expect(p!.y).toBeGreaterThanOrEqual(0);
            expect(p!.y).toBeLessThanOrEqual(600);
        }
        // the same network draws the same way
        expect(layoutNetwork(network, 600)).toEqual(positions);
    });

    it('draws no node for the next hop 000000, and no line to a destination without a route', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [
                {
                    router: 'R1',
                    entries: [
                        entry('AP', 'AP', 4, {isNeighbour: true}),
                        entry('0A0B0C', '000000', 7, {isNeighbour: false, omValid: false}),
                    ],
                },
            ],
            devices: ['R1'],
        });
        expect(network.nodes.map((node) => node.id).sort()).toEqual(['0A0B0C', 'AP', 'R1']);
        expect(edgeKeys(network)).toEqual(['R1-AP']);
        expect(network.routes[1]).toMatchObject({hop: 'none', unverified: true, nextHopAddress: '000000'});
        expect(layoutNetwork(network, 600).has('0A0B0C')).toBe(true);
    });

    it('believes the flags of a verified entry only, and marks what only unverified ones name', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            tables: [
                {
                    router: 'R1',
                    entries: [
                        entry('X1', 'AP', 7, {isNeighbour: false, omValid: false, accessController: true}),
                        entry('X2', 'AP', 7, {isNeighbour: false, omValid: false, router: true}),
                        entry('X3', 'X3', 5, {isNeighbour: true, router: true}),
                        // the same device, named by both kinds of entry
                        entry('X3', 'AP', 7, {isNeighbour: false, omValid: false}),
                    ],
                },
            ],
            devices: [],
        });
        const node = (id: string): unknown => network.nodes.find((found) => found.id === id);
        expect(node('X1')).toMatchObject({kind: 'device', unverified: true});
        expect(node('X2')).toMatchObject({kind: 'device', unverified: true});
        expect(node('X3')).toMatchObject({kind: 'router', unverified: false});
        expect(network.edges.find((edge) => edge.to === 'X1')?.unverified).toBe(true);
    });

    it('leaves the unverified entries out when asked to', () => {
        const network = routingNetwork({
            accessPoint: 'AP',
            hideUnverified: true,
            tables: [
                {
                    router: 'R1',
                    entries: [
                        entry('AP', 'AP', 4, {isNeighbour: true}),
                        entry('X1', 'AP', 7, {isNeighbour: false, omValid: false}),
                        entry('X2', '000000', 7, {isNeighbour: false}),
                    ],
                },
            ],
            devices: [],
        });
        expect(network.nodes.map((node) => node.id)).toEqual(['AP', 'R1']);
        expect(network.routes).toHaveLength(1);
    });

    it('moves circles apart that overlap, the fixed one and those with room excepted', () => {
        const at = (x: number, y: number): {x: number; y: number; ring: number} => ({x, y, ring: 1});
        const before = new Map([
            ['AP', at(100, 100)],
            ['a', at(104, 100)],
            ['b', at(104, 100)],
            ['c', at(30, 30)],
        ]);
        const after = separate(before, () => 10, 200, 'AP');
        expect(after.get('AP')).toEqual(at(100, 100));
        expect(after.get('c')).toEqual(at(30, 30));
        const points = [...after.values()];
        points.forEach((p, i) => {
            for (const q of points.slice(i + 1)) {
                expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(22.5);
            }
        });
    });
});
