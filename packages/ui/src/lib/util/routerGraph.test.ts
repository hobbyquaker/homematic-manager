import {describe, expect, it} from 'vitest';

import {CENTRAL, HAPS, radioText, ROUTING_TABLE} from '../../../test/fixtures/routingTable150.js';

import {routerGraph, type RouterGraph} from './routerGraph.js';
import {parseRoutingTable, routeOf, type Route} from './routingTable.js';

const SIZE = 640;
const SELF = 'SELF';
const routes = parseRoutingTable(ROUTING_TABLE).map((entry) => routeOf(entry, (address) => address));
const draw = (of: readonly Route[]): RouterGraph => routerGraph(SELF, of, SIZE, (a, b) => a.localeCompare(b));

function fromCentre(graph: RouterGraph, id: string): number {
    const p = graph.positions.get(id);
    return Math.hypot((p?.x ?? 0) - SIZE / 2, (p?.y ?? 0) - SIZE / 2);
}

describe('the graph of one router', () => {
    it('has 150 entries to draw, and no node for the address nobody has', () => {
        expect(routes).toHaveLength(150);
        const graph = draw(routes);
        expect(graph.nodes).toHaveLength(150);
        expect(graph.positions.has('000000')).toBe(false);
    });

    it.each([1, 4, 30, 150, 400])('covers no circle with another one and stays inside, with %i entries', (count) => {
        const many = Array.from({length: count}, (_, i) => {
            const route = routes[i % routes.length]!;
            return i < routes.length ? route : {...route, destination: `${route.destination}-${String(i)}`};
        });
        const graph = draw(many);
        const points = [...graph.positions.values()];
        const gaps = points.flatMap((p, i) => points.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
        expect(Math.min(...gaps)).toBeGreaterThan(2 * graph.radius);
        for (const p of points) {
            expect(Math.min(p.x, p.y, SIZE - p.x, SIZE - p.y)).toBeGreaterThan(graph.radius);
        }
    });

    it('puts the stronger signal nearer, then what has none, then what has no route', () => {
        const graph = draw(routes);
        const rings = graph.nodes.map((node) => ({
            ring: graph.positions.get(node.id)?.ring ?? 0,
            rssi: node.route?.entry.rssi,
            hop: node.route?.hop,
        }));
        const weakest = (ring: number): number =>
            Math.min(...rings.filter((node) => node.ring === ring).map((node) => node.rssi ?? 0));
        for (const node of rings.filter((found) => found.rssi !== undefined && found.ring > 1)) {
            expect(node.rssi).toBeLessThanOrEqual(weakest(node.ring - 1));
        }
        const last = (of: typeof rings): number => Math.max(...of.map((node) => node.ring));
        const first = (of: typeof rings): number => Math.min(...of.map((node) => node.ring));
        const measured = rings.filter((node) => node.rssi !== undefined);
        const none = rings.filter((node) => node.hop === 'none');
        const silent = rings.filter((node) => node.rssi === undefined && node.hop !== 'none');
        expect(first(silent)).toBeGreaterThan(last(measured));
        expect(first(none)).toBeGreaterThan(last(silent));
        // the access point at -55 dBm stands near, whatever its DISTANCE of 4 says
        expect(fromCentre(graph, radioText(CENTRAL.radio))).toBeLessThan(fromCentre(graph, radioText(HAPS[1]!.radio)));
    });

    it('joins a neighbour to the router, anything else to its next hop, and what has no route to nothing', () => {
        const graph = draw(routes);
        for (const route of routes) {
            const edge = graph.edges.find((found) => found.to === route.destination);
            expect(edge?.from).toBe(route.neighbour ? SELF : route.hop === 'none' ? undefined : route.nextHop);
        }
    });

    it('takes the kind of a device from a verified entry only', () => {
        const graph = draw(routes);
        expect(graph.nodes.filter((node) => node.kind === 'access-point')).toHaveLength(3);
        expect(graph.nodes.filter((node) => node.kind === 'router')).toHaveLength(18);
        expect(graph.nodes.filter((node) => node.unverified)).toHaveLength(19);
    });

    it('draws a next hop that the table does not list itself', () => {
        const [entry] = parseRoutingTable({
            DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_1: '0A0A0A',
            DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_1: '0B0B0B',
        });
        const graph = draw([routeOf(entry!, (address) => address)]);
        expect(graph.edges.map((edge) => `${edge.from}-${edge.to}`).sort()).toEqual(['0B0B0B-0A0A0A', 'SELF-0B0B0B']);
        expect(graph.nodes.find((node) => node.id === '0B0B0B')?.route).toBeUndefined();
    });
});
