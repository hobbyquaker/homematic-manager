import {describe, expect, it} from 'vitest';

import {connectionByAddress, connectionByMode, hasAddressParameter, linkBetween} from './connection.js';

describe('how a device is connected', () => {
    it('reads the receive mode: 14 is IP, 12 the wired bus, the radio modes radio, anything else unknown', () => {
        expect(connectionByMode({RX_MODE: 14})).toBe('ip');
        expect(connectionByMode({RX_MODE: 12})).toBe('wired');
        for (const mode of [0, 1, 3, 4, 5, 8, 9, 11]) {
            expect(connectionByMode({RX_MODE: mode})).toBe('radio');
        }
        expect(connectionByMode({RX_MODE: 99})).toBe('unknown');
        expect(connectionByMode({})).toBe('unknown');
    });

    it('takes an address for the network, and none for unknown', () => {
        expect(connectionByAddress({IP_ADDRESS: '192.0.2.21'})).toBe('ip');
        expect(connectionByAddress({IP_ADDRESS: ''})).toBe('unknown');
        expect(connectionByAddress({IP_ADDRESS: '0.0.0.0'})).toBe('unknown');
        expect(connectionByAddress({})).toBe('unknown');
        expect(connectionByAddress(undefined)).toBe('unknown');
    });

    it('finds the parameter in the description', () => {
        expect(hasAddressParameter({IP_ADDRESS: {TYPE: 'STRING', OPERATIONS: 5, FLAGS: 1}})).toBe(true);
        expect(hasAddressParameter({UNREACH: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 9}})).toBe(false);
        expect(hasAddressParameter(undefined)).toBe(false);
    });
});

describe('the link between two devices', () => {
    it('is IP between the system and what is on the network', () => {
        expect(linkBetween(undefined, 'ip')).toBe('ip');
        expect(linkBetween('ip', 'ip')).toBe('ip');
    });

    it('is the kind of the device behind an access point', () => {
        expect(linkBetween('ip', 'radio')).toBe('radio');
        expect(linkBetween('wired', 'ip')).toBe('wired');
        expect(linkBetween(undefined, 'radio')).toBe('radio');
        // an access point whose address is not known still speaks radio to a radio device
        expect(linkBetween('unknown', 'radio')).toBe('radio');
        expect(linkBetween('unknown', 'wired')).toBe('wired');
    });

    it('is unknown where the two do not fit or nobody says', () => {
        expect(linkBetween('radio', 'wired')).toBe('unknown');
        expect(linkBetween(undefined, 'unknown')).toBe('unknown');
        expect(linkBetween('unknown', 'ip')).toBe('unknown');
    });
});
