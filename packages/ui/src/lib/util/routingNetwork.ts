import type {DeviceDescription} from '@homematic-manager/core';

import {linkBetween, type Connection} from './connection.js';
import {routeOf, type RouteHop, type RoutingEntry} from './routingTable.js';

/**
 * Task 98: the routing tables of every router merged into one graph of the HmIP network.
 *
 * What a table says (eQ-3's addendum, task 26's parser): per destination the next hop, the RSSI of
 * the link where the router measured one, and flags - neighbour, static, and what the destination is
 * (access controller, router, portable device), which counts only where the entry says that it is
 * verified. A neighbour (or a destination that is its own next hop) is drawn at the router;
 * anything else at its next hop, and a destination without a route at nothing. The tables are the routers' view: a device that no router lists
 * is assumed to talk to the access point directly, and a router whose table names no access point
 * is assumed to reach it directly too - both drawn as assumed edges, not as measured ones.
 *
 * Sleeping battery devices are listed the same way, from the last time the router heard them; the
 * table carries no age, so an entry can be stale. The view says so instead of pretending.
 */

/** How a table's address resolves to a device of the interface. */
export type Resolver = (id: string) => string;

/**
 * Destinations and next hops are not necessarily the device addresses (serials) the device list
 * uses: an HmIP device also has a 24-bit radio address (`RF_ADDRESS`, decimal in the description).
 * The resolver maps a serial, a decimal radio address and a hexadecimal one (with or without `0x`
 * and leading zeros, any case) to the device's address; anything else stays as it is.
 */
export function routingResolver(devices: readonly DeviceDescription[], accessPoint?: AccessPointRef): Resolver {
    const byAddress = new Map<string, string>();
    const byRadio = new Map<number, string>();
    for (const device of devices) {
        byAddress.set(device.ADDRESS.toUpperCase(), device.ADDRESS);
        if (typeof device.RF_ADDRESS === 'number' && !byRadio.has(device.RF_ADDRESS)) {
            byRadio.set(device.RF_ADDRESS, device.ADDRESS);
        }
    }
    if (accessPoint) {
        byAddress.set(accessPoint.id.toUpperCase(), accessPoint.id);
        for (const radio of accessPoint.radioAddresses) {
            // the access point's radio address names the access point, not its module's device
            byRadio.set(radio, accessPoint.id);
        }
    }
    return (raw: string): string => {
        const id = raw.trim();
        const upper = id.toUpperCase();
        const exact = byAddress.get(upper);
        if (exact !== undefined) {
            return exact;
        }
        if (/^\d+$/.test(id)) {
            const found = byRadio.get(Number(id));
            if (found !== undefined) {
                return found;
            }
        }
        const hex = upper.startsWith('0X') ? upper.slice(2) : upper;
        if (/^[0-9A-F]{1,6}$/.test(hex)) {
            const found = byRadio.get(Number.parseInt(hex, 16));
            if (found !== undefined) {
                return found;
            }
        }
        return id;
    };
}

/** The access point at the centre: its id (the gateway's serial) and the radio addresses it answers to. */
export interface AccessPointRef {
    readonly id: string;
    readonly radioAddresses: readonly number[];
}

export type NetworkNodeKind = 'access-point' | 'router' | 'device';

export interface NetworkNode {
    readonly id: string;
    readonly kind: NetworkNodeKind;
    /** Whether a table names this node at all (`false`: placed on an assumed edge only). */
    readonly listed: boolean;
    /** Only entries that are not verified name it. */
    readonly unverified: boolean;
}

export interface NetworkEdge {
    readonly from: string;
    readonly to: string;
    readonly rssi?: number | undefined;
    readonly isStatic: boolean;
    /** Not from a table: a device no router lists, or a router whose table names no access point. */
    readonly assumed: boolean;
    /** From an entry that is not verified. */
    readonly unverified: boolean;
    readonly connection: Connection;
}

/**
 * One row of the table beside the graph: a route as a router reported it, with the addresses
 * resolved, or a link by IP or wire, which no table lists.
 */
export interface NetworkRoute {
    readonly router: string;
    readonly destination: string;
    readonly nextHop: string;
    readonly hop: RouteHop;
    /** The destination and the next hop as the table writes them, `''` for a link that is not from one. */
    readonly destinationAddress: string;
    readonly nextHopAddress: string;
    /** The entry's `DISTANCE`, `undefined` for a link that is not from a table. */
    readonly distance: number | undefined;
    readonly rssi: number | undefined;
    readonly neighbour: boolean;
    readonly isStatic: boolean;
    readonly unverified: boolean;
    /** The link this route starts with: from the router to the next hop. */
    readonly connection: Connection;
}

export interface RoutingNetwork {
    readonly accessPoint: string;
    readonly nodes: NetworkNode[];
    readonly edges: NetworkEdge[];
    readonly routes: NetworkRoute[];
}

export interface RoutingNetworkInput {
    readonly accessPoint: string;
    /** The routers whose tables were read, with their entries. */
    readonly tables: ReadonlyArray<{readonly router: string; readonly entries: readonly RoutingEntry[]}>;
    /** Every device of the interface that belongs in the picture (the access point's own excluded). */
    readonly devices: readonly string[];
    /** The other access points (HAP, DRAP): drawn as such, next to the central one. */
    readonly accessPoints?: readonly string[];
    /** Routers whose module is on but whose table was not read (or not offered). */
    readonly routers?: readonly string[];
    readonly resolve?: Resolver;
    /** How the devices are connected; one that is missing here is `unknown`. */
    readonly connections?: Readonly<Record<string, Connection>>;
    /** The access point the wired devices hang on, where there is only one. */
    readonly wiredAccessPoint?: string | undefined;
    /** Leaves out the entries that are not verified. */
    readonly hideUnverified?: boolean;
}

function pairKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Merges the tables. Edges are undirected and kept once per pair, the measured one before an assumed one. */
export function routingNetwork(input: RoutingNetworkInput): RoutingNetwork {
    const resolve = input.resolve ?? ((id: string) => id);
    const ap = input.accessPoint;
    const otherAccessPoints = new Set(input.accessPoints ?? []);
    const routerIds = new Set([...input.tables.map((table) => table.router), ...(input.routers ?? [])]);
    const nodes = new Map<string, NetworkNode>();
    const edges = new Map<string, NetworkEdge>();
    const routes: NetworkRoute[] = [];

    const flagged = (entry: RoutingEntry | undefined, flag: 'accessController' | 'router'): boolean =>
        entry?.omValid === true && entry[flag];
    const kindOf = (id: string, entry?: RoutingEntry): NetworkNodeKind => {
        if (id === ap || otherAccessPoints.has(id) || flagged(entry, 'accessController')) {
            return 'access-point';
        }
        return routerIds.has(id) || flagged(entry, 'router') ? 'router' : 'device';
    };
    const addNode = (id: string, listed: boolean, entry?: RoutingEntry, unverified = false): void => {
        if (id === '') {
            return;
        }
        const known = nodes.get(id);
        const kind = kindOf(id, entry);
        if (!known) {
            nodes.set(id, {id, kind, listed, unverified});
            return;
        }
        // a later sighting can only add knowledge: listed, or a more specific kind
        const rank = {device: 0, router: 1, 'access-point': 2} as const;
        if ((listed && !known.listed) || rank[kind] > rank[known.kind] || (known.unverified && !unverified)) {
            nodes.set(id, {
                id,
                kind: rank[kind] > rank[known.kind] ? kind : known.kind,
                listed: known.listed || listed,
                unverified: known.unverified && unverified,
            });
        }
    };
    const linkOf = (a: string, b: string): Connection => {
        const of = (id: string): Connection | undefined =>
            id === ap ? undefined : (input.connections?.[id] ?? 'unknown');
        return linkBetween(of(a), of(b));
    };
    const addEdge = (found: Omit<NetworkEdge, 'connection'>): void => {
        const edge: NetworkEdge = {...found, connection: linkOf(found.from, found.to)};
        if (edge.from === edge.to || edge.from === '' || edge.to === '') {
            return;
        }
        const key = pairKey(edge.from, edge.to);
        const known = edges.get(key);
        // measured before unverified before assumed, and one with its value before one without
        const rank = (of: NetworkEdge): number =>
            (of.assumed ? 0 : of.unverified ? 2 : 4) + (of.rssi === undefined ? 0 : 1);
        const better = !known || rank(edge) > rank(known);
        if (better) {
            edges.set(key, edge);
        }
    };

    addNode(ap, true);
    for (const id of otherAccessPoints) {
        addNode(id, false);
    }
    for (const id of routerIds) {
        addNode(id, true);
    }

    for (const table of input.tables) {
        const router = table.router;
        for (const entry of table.entries) {
            const route = routeOf(entry, resolve);
            const {destination, nextHop, hop, neighbour, unverified} = route;
            if (destination === router || (unverified && input.hideUnverified === true)) {
                continue;
            }
            addNode(destination, true, entry, unverified);
            routes.push({
                router,
                destination,
                nextHop,
                hop,
                destinationAddress: entry.destination,
                nextHopAddress: entry.nextHop,
                distance: entry.distance,
                rssi: entry.rssi,
                neighbour,
                isStatic: entry.isStatic,
                unverified,
                connection: linkOf(router, neighbour ? destination : nextHop),
            });
            const link = {isStatic: entry.isStatic, assumed: false, unverified};
            if (neighbour) {
                addEdge({...link, from: router, to: destination, rssi: entry.rssi});
            } else if (hop === 'via') {
                addNode(nextHop, true, undefined, unverified);
                addEdge({...link, from: router, to: nextHop});
                addEdge({...link, from: nextHop, to: destination});
            }
        }
    }

    const touches = (id: string): boolean => [...edges.values()].some((edge) => edge.from === id || edge.to === id);
    /** The nodes a chain of measured edges joins to an access point. */
    const connected = (): Set<string> => {
        const seen = new Set([...nodes.values()].filter((node) => node.kind === 'access-point').map((node) => node.id));
        const queue = [...seen];
        while (queue.length > 0) {
            const id = queue.shift() ?? '';
            for (const edge of edges.values()) {
                const other = edge.from === id ? edge.to : edge.to === id ? edge.from : undefined;
                if (other !== undefined && !edge.assumed && !seen.has(other)) {
                    seen.add(other);
                    queue.push(other);
                }
            }
        }
        return seen;
    };

    // a device on the network is reached there, and a wired one through the only access point that
    // has a bus: neither is in a router's table, and neither is a guess
    const addKnown = (from: string, to: string): void => {
        addEdge({from, to, isStatic: false, assumed: false, unverified: false});
        routes.push({
            router: from,
            destination: to,
            nextHop: to,
            hop: 'direct',
            destinationAddress: '',
            nextHopAddress: '',
            distance: undefined,
            rssi: undefined,
            neighbour: true,
            isStatic: false,
            unverified: false,
            connection: linkOf(from, to),
        });
    };
    const wiredAccessPoint = input.wiredAccessPoint;
    for (const id of new Set([...otherAccessPoints, ...input.devices])) {
        const connection = input.connections?.[id];
        if (id === ap || (connection !== 'ip' && connection !== 'wired')) {
            continue;
        }
        if (connection === 'ip') {
            addNode(id, true);
            addKnown(ap, id);
        } else if (wiredAccessPoint !== undefined && wiredAccessPoint !== id) {
            addNode(id, true);
            addKnown(wiredAccessPoint, id);
        }
    }

    // the other access points hang on the central one; a router that names none reaches it directly
    for (const id of otherAccessPoints) {
        if (!touches(id)) {
            addEdge({from: ap, to: id, isStatic: false, assumed: true, unverified: false});
        }
    }
    const joined = connected();
    for (const id of routerIds) {
        if (!joined.has(id)) {
            addEdge({from: ap, to: id, isStatic: false, assumed: true, unverified: false});
        }
    }
    // a device nobody lists talks to the access point directly, as far as anybody can tell
    for (const id of input.devices) {
        if (id === ap) {
            continue;
        }
        addNode(id, false);
        if (!touches(id)) {
            addEdge({from: ap, to: id, isStatic: false, assumed: true, unverified: false});
        }
    }

    return {accessPoint: ap, nodes: [...nodes.values()], edges: [...edges.values()], routes};
}

/** From here on the drawing is an overview, see {@link overviewOf}. */
export const CROWDED = 60;

/** A node's place in the drawing. */
export interface NodePosition {
    readonly x: number;
    readonly y: number;
    readonly ring: number;
}

/**
 * A radial layout: the access point in the middle, what hangs on it around it, each branch in a
 * sector of its own so the lines do not cross the whole picture. Deterministic: the same network
 * draws the same way every time.
 */
export function layoutNetwork(network: RoutingNetwork, size: number): Map<string, NodePosition> {
    const centre = size / 2;
    const positions = new Map<string, NodePosition>();
    positions.set(network.accessPoint, {x: centre, y: centre, ring: 0});

    const neighbours = new Map<string, string[]>();
    for (const edge of network.edges) {
        neighbours.set(edge.from, [...(neighbours.get(edge.from) ?? []), edge.to]);
        neighbours.set(edge.to, [...(neighbours.get(edge.to) ?? []), edge.from]);
    }
    // breadth-first from the access point: the ring is the hop count in the drawing
    const ringOf = new Map<string, number>([[network.accessPoint, 0]]);
    const parentOf = new Map<string, string>();
    const queue = [network.accessPoint];
    while (queue.length > 0) {
        const id = queue.shift() ?? '';
        for (const next of [...(neighbours.get(id) ?? [])].sort()) {
            if (!ringOf.has(next)) {
                ringOf.set(next, (ringOf.get(id) ?? 0) + 1);
                parentOf.set(next, id);
                queue.push(next);
            }
        }
    }
    const unplaced = network.nodes.map((node) => node.id).filter((id) => !ringOf.has(id));
    for (const id of unplaced) {
        ringOf.set(id, 1);
    }
    const maxRing = Math.max(1, ...ringOf.values());
    const kinds = new Map(network.nodes.map((node) => [node.id, node.kind]));
    const kindRank = (id: string): number => {
        const kind = kinds.get(id);
        return kind === 'access-point' ? 0 : kind === 'router' ? 1 : 2;
    };

    const childrenOf = new Map<string, string[]>();
    for (const id of ringOf.keys()) {
        if (id !== network.accessPoint) {
            const parent = parentOf.get(id) ?? network.accessPoint;
            childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), id]);
        }
    }
    for (const children of childrenOf.values()) {
        children.sort((a, b) => kindRank(a) - kindRank(b) || a.localeCompare(b));
    }
    const leavesBehind = (id: string): number => {
        const children = childrenOf.get(id) ?? [];
        return children.length === 0 ? 1 : children.reduce((sum, child) => sum + leavesBehind(child), 0);
    };
    const total = leavesBehind(network.accessPoint);

    // every node gets the share of the circle its branch needs. What has something behind it stays
    // near the middle, by its hops; what ends a branch goes to the edge, where there is room for its
    // name - in two rows once there are many, so that neighbours are not side by side
    const rows = total > 8 ? [0.43, 0.33] : [0.43];
    let leaf = 0;
    const place = (id: string, from: number): void => {
        const share = (leavesBehind(id) / total) * 2 * Math.PI;
        const children = childrenOf.get(id) ?? [];
        const ring = ringOf.get(id) ?? 1;
        let radius: number;
        if (children.length > 0) {
            radius = size * (0.18 + (0.08 * (ring - 1)) / Math.max(maxRing - 2, 1));
        } else {
            radius = size * (rows[leaf % rows.length] ?? 0.43);
            leaf += 1;
        }
        const angle = from + share / 2;
        positions.set(id, {x: centre + radius * Math.cos(angle), y: centre + radius * Math.sin(angle), ring});
        placeAll(children, from);
    };
    const placeAll = (ids: readonly string[], from: number): void => {
        let start = from;
        for (const id of ids) {
            place(id, start);
            start += (leavesBehind(id) / total) * 2 * Math.PI;
        }
    };
    const first = childrenOf.get(network.accessPoint) ?? [];
    const lead = first[0] === undefined ? 0 : (leavesBehind(first[0]) / total) * Math.PI;
    // the first branch points straight up
    placeAll(first, -Math.PI / 2 - lead);
    return positions;
}

/**
 * What a large network shows of itself: the access points and the routers with the links among them, and
 * with `active` that node's links only - a device's lines to the routers that list it, a router's to the
 * other routers. Everything at once is several hundred lines in one bundle.
 */
export function overviewOf(
    network: RoutingNetwork,
    active: string,
): {readonly nodes: NetworkNode[]; readonly edges: NetworkEdge[]; readonly hops: NetworkHop[]} {
    const nodes = network.nodes.filter((node) => node.kind !== 'device' || node.id === active);
    const shown = new Set(nodes.map((node) => node.id));
    const edges = network.edges.filter(
        (edge) =>
            shown.has(edge.from) && shown.has(edge.to) && (active === '' || edge.from === active || edge.to === active),
    );
    // where a router sends what is for the active node, if not to the node itself
    const hops = new Map<string, NetworkHop>();
    for (const route of network.routes) {
        if (
            active !== '' &&
            route.destination === active &&
            route.hop === 'via' &&
            route.nextHop !== active &&
            shown.has(route.nextHop)
        ) {
            hops.set(pairKey(route.router, route.nextHop), {from: route.router, to: route.nextHop});
        }
    }
    return {nodes, edges, hops: [...hops.values()]};
}

/** A router's next hop on the way to the active node. */
export interface NetworkHop {
    readonly from: string;
    readonly to: string;
}

/**
 * The places of an overview: the routers on a circle, the access points on a smaller one, each in a gap
 * between two routers, and the middle free for the device whose routes are shown. Nobody moves when one is.
 */
export function layoutOverview(
    nodes: readonly NetworkNode[],
    size: number,
    compare: (a: string, b: string) => number,
): Map<string, NodePosition> {
    const centre = size / 2;
    const of = (kind: NetworkNodeKind): string[] =>
        nodes
            .filter((node) => node.kind === kind)
            .map((node) => node.id)
            .sort(compare);
    const routers = of('router');
    const accessPoints = of('access-point');
    const positions = new Map<string, NodePosition>();
    const place = (id: string, angle: number, radius: number, ring: number): void => {
        positions.set(id, {
            x: centre + size * radius * Math.cos(angle),
            y: centre + size * radius * Math.sin(angle),
            ring,
        });
    };
    const top = -Math.PI / 2;
    const step = (2 * Math.PI) / Math.max(routers.length, 1);
    // more of them than have room side by side stand in two or three rows
    const rows = routers.length > 60 ? [0.45, 0.385, 0.32] : routers.length > 28 ? [0.44, 0.36] : [0.41];
    for (const [i, id] of routers.entries()) {
        place(id, top + i * step, rows[i % rows.length] ?? 0.41, 2);
    }
    for (const [i, id] of accessPoints.entries()) {
        const angle = (i * 2 * Math.PI) / accessPoints.length;
        // with few routers there are not enough gaps for one each
        const gap =
            routers.length < 2 * accessPoints.length
                ? angle + Math.PI / accessPoints.length
                : (Math.floor(angle / step) + 0.5) * step;
        place(id, top + gap, accessPoints.length > 8 ? 0.24 : 0.19, 1);
    }
    for (const node of nodes) {
        if (node.kind === 'device') {
            positions.set(node.id, {x: centre, y: centre, ring: 0});
        }
    }
    return positions;
}

/** A destination with everything the routers say about it: one row of the list, the routes folded below it. */
export interface RouteGroup {
    readonly destination: string;
    /** As the tables write it, `''` where none lists it. */
    readonly address: string;
    readonly routes: readonly NetworkRoute[];
    /** The route with the strongest signal, `undefined` where no router measured one. */
    readonly best: NetworkRoute | undefined;
    /** No router has a verified entry for it. */
    readonly unverified: boolean;
}

/** The routes by destination, and the nodes in `also` that are in no table with no route. */
export function groupRoutes(network: RoutingNetwork, also: readonly string[] = []): RouteGroup[] {
    const found = new Map<string, NetworkRoute[]>(also.map((id) => [id, []]));
    for (const route of network.routes) {
        const routes = found.get(route.destination);
        if (routes) {
            routes.push(route);
        } else {
            found.set(route.destination, [route]);
        }
    }
    return [...found].map(([destination, routes]) => ({
        destination,
        address: routes.find((route) => route.destinationAddress !== '')?.destinationAddress ?? '',
        routes,
        best: routes.reduce<NetworkRoute | undefined>(
            (best, route) => (route.rssi !== undefined && route.rssi > (best?.rssi ?? -Infinity) ? route : best),
            undefined,
        ),
        unverified: routes.length > 0 && routes.every((route) => route.unverified),
    }));
}
