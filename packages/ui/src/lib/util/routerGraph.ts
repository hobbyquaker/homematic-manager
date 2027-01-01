import type {NodePosition} from './routingNetwork.js';
import type {Route} from './routingTable.js';

/**
 * One router's table as a graph seen from it, readable with a table of 150 entries and more.
 *
 * The router is in the middle, everything else on rings around it: first what it has an RSSI for, the
 * strongest nearest, then what it lists without one, outermost what it has no route to. The
 * rings are filled from the inside, so no two circles overlap, however many entries there are. Only the
 * order of the rings means something, not a length in the picture.
 */
export interface RouterNode {
    readonly id: string;
    /** The entry that names it as a destination; none for a next hop the table does not list itself. */
    readonly route: Route | undefined;
    readonly kind: 'access-point' | 'router' | 'device';
    readonly unverified: boolean;
}

export interface RouterEdge {
    readonly from: string;
    readonly to: string;
    readonly isStatic: boolean;
    readonly unverified: boolean;
}

export interface RouterGraph {
    readonly self: string;
    /** From the inside to the outside, the router itself not among them. */
    readonly nodes: readonly RouterNode[];
    readonly edges: readonly RouterEdge[];
    readonly positions: ReadonlyMap<string, NodePosition>;
    /** The radius of a circle, the same for all. */
    readonly radius: number;
}

const MAX_RADIUS = 14;
const MIN_RADIUS = 3;
/** The room a name needs outside the last ring. */
const MARGIN = 18;

/** How many circles of this radius find room on each ring, for the groups one after the other. */
function rings(groups: readonly number[], r: number): Array<{group: number; count: number; radius: number}> {
    const result: Array<{group: number; count: number; radius: number}> = [];
    let radius = Math.max(44, r * 4.5);
    groups.forEach((size, group) => {
        let left = size;
        while (left > 0) {
            const count = Math.min(left, Math.max(1, Math.floor((2 * Math.PI * radius) / (r * 2.9))));
            result.push({group, count, radius});
            left -= count;
            radius += r * 3.1;
        }
    });
    return result;
}

export function routerGraph(
    self: string,
    routes: readonly Route[],
    size: number,
    compare: (a: string, b: string) => number,
): RouterGraph {
    const nodes = new Map<string, RouterNode>();
    const edges = new Map<string, RouterEdge>();
    for (const route of routes) {
        const {entry, destination, unverified} = route;
        if (destination !== self && !nodes.has(destination)) {
            const kind =
                entry.omValid && entry.accessController
                    ? 'access-point'
                    : entry.omValid && entry.router
                      ? 'router'
                      : 'device';
            nodes.set(destination, {id: destination, route, kind, unverified});
        }
    }
    for (const {entry, destination, nextHop, hop, neighbour, unverified} of routes) {
        if (destination === self) {
            continue;
        }
        const from = neighbour ? self : hop === 'via' ? nextHop : undefined;
        if (from === undefined) {
            continue;
        }
        edges.set(destination, {from, to: destination, isStatic: entry.isStatic, unverified});
        if (from !== self && !nodes.has(from)) {
            nodes.set(from, {id: from, route: undefined, kind: 'router', unverified});
            edges.set(from, {from: self, to: from, isStatic: false, unverified});
        }
    }

    const rssi = (node: RouterNode): number | undefined => node.route?.entry.rssi;
    const all = [...nodes.values()];
    const groups = [
        all.filter((node) => rssi(node) !== undefined).sort((a, b) => (rssi(b) ?? 0) - (rssi(a) ?? 0)),
        all.filter((node) => rssi(node) === undefined && node.route?.hop !== 'none'),
        all.filter((node) => rssi(node) === undefined && node.route?.hop === 'none'),
    ];
    const counts = groups.map((group) => group.length);

    let r = MAX_RADIUS;
    let plan = rings(counts, r);
    const outer = size / 2 - MARGIN;
    while (r > MIN_RADIUS && (plan.at(-1)?.radius ?? 0) + r > outer) {
        r -= 0.5;
        plan = rings(counts, r);
    }
    // what is left over goes between the rings, where the names are
    const last = plan.at(-1)?.radius ?? 0;
    const spare = plan.length === 0 ? 0 : Math.min((outer - r - last) / plan.length, r * 3);

    const centre = size / 2;
    const positions = new Map<string, NodePosition>([[self, {x: centre, y: centre, ring: 0}]]);
    const angles = new Map<string, number>();
    const ordered: RouterNode[] = [];
    const taken = groups.map(() => 0);
    plan.forEach(({group, count, radius}, index) => {
        const start = taken[group] ?? 0;
        taken[group] = start + count;
        const angleOfHop = (node: RouterNode): number => angles.get(node.route?.nextHop ?? '') ?? 0;
        const members = (groups[group] ?? [])
            .slice(start, start + count)
            // by name around the ring; what hangs on a next hop in the order of the next hops
            .sort((a, b) => (group === 1 ? angleOfHop(a) - angleOfHop(b) : 0) || compare(a.id, b.id));
        members.forEach((node, i) => {
            const turn = ((i + (index % 2) / 2) / count) * 2 * Math.PI;
            const at = radius + spare * (index + 1);
            angles.set(node.id, turn);
            positions.set(node.id, {
                x: centre + at * Math.sin(turn),
                y: centre - at * Math.cos(turn),
                ring: index + 1,
            });
            ordered.push(node);
        });
    });
    return {self, nodes: ordered, edges: [...edges.values()], positions, radius: r};
}
