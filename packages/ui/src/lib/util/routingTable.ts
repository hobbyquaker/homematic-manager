import type {Paramset} from '@homematic-manager/core';

/**
 * Task 26 (openccu-lite 28.9): the ROUTING_TABLE paramset of an HmIP device with the router
 * module enabled. eQ-3's addendum: up to 400 numbered entries, `DYNAMIC_ROUTE_<FIELD>_<n>`, the
 * ones with the same n belonging together; the table is read from the device itself on every
 * getParamset, which is why the dialog reads it once and never on a timer.
 */
export interface RoutingEntry {
    readonly index: number;
    readonly destination: string;
    readonly nextHop: string;
    /**
     * `DISTANCE` as the router reports it, 0 to 7. eQ-3's addendum calls it the number of hops to the
     * destination, and that does not hold: a router gives its direct neighbours 4 to 7 as well, the
     * access point at -55 dBm included. What it really counts is unknown, so it is shown under its
     * own name and nothing is derived from it.
     */
    readonly distance: number;
    /** Optional: dBm of the link to the destination. */
    readonly rssi: number | undefined;
    readonly isStatic: boolean;
    readonly isNeighbour: boolean;
    readonly macSequenceValid: boolean;
    readonly accessController: boolean;
    readonly router: boolean;
    readonly portable: boolean;
    readonly listenerMode: string;
    /**
     * `OM_VALID`: whether what the entry says about the destination (access controller, router,
     * portable, listener mode) "is verified and valid" (eQ-3's addendum). `true` where the field is missing.
     */
    readonly omValid: boolean;
}

const PREFIX = 'DYNAMIC_ROUTE_';

function field(values: Paramset, name: string, index: number): unknown {
    return values[`${PREFIX}${name}_${String(index)}`];
}

function asString(value: unknown): string {
    return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

function asBool(value: unknown): boolean {
    return value === true || value === 1 || value === 'true' || value === '1';
}

function asNumber(value: unknown): number | undefined {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
        return Number(value);
    }
    return undefined;
}

/** The entries, in index order; an index without a destination ends nothing, it is skipped. */
export function parseRoutingTable(values: Paramset): RoutingEntry[] {
    const indices = new Set<number>();
    for (const key of Object.keys(values)) {
        if (key.startsWith(`${PREFIX}IP_DESTINATION_ADDRESS_`)) {
            const n = Number(key.slice(`${PREFIX}IP_DESTINATION_ADDRESS_`.length));
            if (Number.isInteger(n)) {
                indices.add(n);
            }
        }
    }
    return [...indices]
        .sort((a, b) => a - b)
        .map((index) => ({
            index,
            destination: asString(field(values, 'IP_DESTINATION_ADDRESS', index)),
            nextHop: asString(field(values, 'NEXT_HOP_ADDRESS', index)),
            distance: asNumber(field(values, 'DISTANCE', index)) ?? 0,
            rssi: asNumber(field(values, 'RSSI', index)),
            isStatic: asBool(field(values, 'IS_STATIC_ROUTE', index)),
            isNeighbour: asBool(field(values, 'IS_NEIGHBOUR', index)),
            macSequenceValid: asBool(field(values, 'IS_MAC_SEQUENCE_NUMBER_VALID', index)),
            accessController: asBool(field(values, 'OM_ACCESS_CONTROLLER', index)),
            router: asBool(field(values, 'OM_ROUTER', index)),
            portable: asBool(field(values, 'OM_PORTABLE_DEVICE', index)),
            listenerMode: asString(field(values, 'OM_LISTENER_MODE', index)),
            omValid: field(values, 'OM_VALID', index) === undefined || asBool(field(values, 'OM_VALID', index)),
        }))
        .filter((entry) => entry.destination !== '');
}

/**
 * What an entry says about the way to its destination:
 * - `direct`: the destination is its own next hop (or a neighbour without one);
 * - `via`: the next hop is another device - for a neighbour too, which the router could reach directly;
 * - `none`: the next hop is `000000` and the destination no neighbour. Nobody has that address, so
 *   it says that there is no route.
 */
export type RouteHop = 'direct' | 'via' | 'none';

/** `000000` in any length: the address nobody has. */
function isZeroAddress(address: string): boolean {
    return /^(0x)?0+$/i.test(address.trim());
}

/** An entry as the views show it: the addresses resolved, and what follows from the fields. */
export interface Route {
    readonly entry: RoutingEntry;
    readonly destination: string;
    /** The resolved next hop; the destination itself unless `hop` is `via`. */
    readonly nextHop: string;
    readonly hop: RouteHop;
    /** The router reaches the destination itself: it is a neighbour, or its own next hop. */
    readonly neighbour: boolean;
    /** Nothing to rely on: what it says about the destination is not verified, or there is no route. */
    readonly unverified: boolean;
}

export function routeOf(entry: RoutingEntry, resolve: (address: string) => string): Route {
    const destination = resolve(entry.destination);
    const given = entry.nextHop.trim() === '' ? destination : resolve(entry.nextHop);
    const zero = isZeroAddress(entry.nextHop);
    const hop: RouteHop = zero ? (entry.isNeighbour ? 'direct' : 'none') : given === destination ? 'direct' : 'via';
    return {
        entry,
        destination,
        nextHop: hop === 'via' ? given : destination,
        hop,
        neighbour: entry.isNeighbour || hop === 'direct',
        unverified: !entry.omValid || hop === 'none',
    };
}
