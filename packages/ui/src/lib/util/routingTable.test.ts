import {describe, expect, it} from 'vitest';
import {parseRoutingTable, routeOf, type Route} from './routingTable.js';

describe('routing table (task 26)', () => {
    const values = {
        DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_0: '0011AAAA',
        DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_0: '0011AAAA',
        DYNAMIC_ROUTE_DISTANCE_0: 1,
        DYNAMIC_ROUTE_RSSI_0: -71,
        DYNAMIC_ROUTE_IS_NEIGHBOUR_0: true,
        DYNAMIC_ROUTE_IS_STATIC_ROUTE_0: false,
        DYNAMIC_ROUTE_OM_ROUTER_0: true,
        DYNAMIC_ROUTE_OM_VALID_0: true,
        DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_1: '0011BBBB',
        DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_1: '0011AAAA',
        DYNAMIC_ROUTE_DISTANCE_1: '2',
        DYNAMIC_ROUTE_IS_NEIGHBOUR_1: false,
        DYNAMIC_ROUTE_IS_STATIC_ROUTE_1: 'true',
        DYNAMIC_ROUTE_OM_PORTABLE_DEVICE_1: true,
        DYNAMIC_ROUTE_OM_LISTENER_MODE_1: 'ALWAYS',
        // an index without a destination is not an entry
        DYNAMIC_ROUTE_DISTANCE_7: 3,
        // and the numbering need not be dense
        DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_12: '0011CCCC',
        DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_12: '',
        DYNAMIC_ROUTE_DISTANCE_12: 1,
    };

    it('parses the numbered fields into entries, in index order, tolerant of strings', () => {
        const entries = parseRoutingTable(values);
        expect(entries.map((entry) => [entry.index, entry.destination, entry.nextHop, entry.distance])).toEqual([
            [0, '0011AAAA', '0011AAAA', 1],
            [1, '0011BBBB', '0011AAAA', 2],
            [12, '0011CCCC', '', 1],
        ]);
        expect(entries[0]).toMatchObject({rssi: -71, isNeighbour: true, router: true, omValid: true, isStatic: false});
        expect(entries[1]).toMatchObject({isStatic: true, portable: true, listenerMode: 'ALWAYS', rssi: undefined});
    });

    it('takes what an entry says about the device for verified where the field is missing', () => {
        const entries = parseRoutingTable({...values, DYNAMIC_ROUTE_OM_VALID_1: false});
        expect(entries.map((entry) => entry.omValid)).toEqual([true, false, true]);
    });

    it('is empty for an empty table', () => {
        expect(parseRoutingTable({})).toEqual([]);
    });
});

describe('what an entry says about the way to its destination', () => {
    const resolve = (address: string): string => (address === '0A0A0A' ? 'LAMP' : address);
    const of = (destination: string, nextHop: string, isNeighbour = false, omValid = true): Route => {
        const [entry] = parseRoutingTable({
            DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_1: destination,
            DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_1: nextHop,
            DYNAMIC_ROUTE_DISTANCE_1: 7,
            DYNAMIC_ROUTE_IS_NEIGHBOUR_1: isNeighbour,
            DYNAMIC_ROUTE_OM_VALID_1: omValid,
        });
        return routeOf(entry!, resolve);
    };

    it('resolves both addresses and keeps the next hop of a neighbour', () => {
        expect(of('0A0A0A', '0B0B0B', true)).toMatchObject({
            destination: 'LAMP',
            nextHop: '0B0B0B',
            hop: 'via',
            neighbour: true,
            unverified: false,
        });
        expect(of('0B0B0B', '0A0A0A')).toMatchObject({nextHop: 'LAMP', hop: 'via', neighbour: false});
    });

    it('calls a destination that is its own next hop, or has none given, direct', () => {
        expect(of('0A0A0A', '0A0A0A')).toMatchObject({hop: 'direct', neighbour: true});
        expect(of('0A0A0A', '')).toMatchObject({hop: 'direct', neighbour: true, nextHop: 'LAMP'});
    });

    it.each(['000000', '0', '0x000000', '00000000'])('reads next hop %s as no route, not as a device', (zero) => {
        expect(of('0A0A0A', zero)).toMatchObject({hop: 'none', neighbour: false, nextHop: 'LAMP', unverified: true});
        // the router reaches a neighbour all the same
        expect(of('0A0A0A', zero, true)).toMatchObject({hop: 'direct', neighbour: true, unverified: false});
    });

    it('relies on nothing in an entry that is not verified', () => {
        expect(of('0A0A0A', '0B0B0B', false, false).unverified).toBe(true);
    });
});
