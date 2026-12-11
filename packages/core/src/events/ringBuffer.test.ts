import {describe, expect, it} from 'vitest';

import {
    DEFAULT_EVENT_BUFFER_SIZE,
    eventDeviceAddress,
    filterEvents,
    matchesEventFilter,
    matchesFilterTerms,
    parseFilterTerms,
    RingBuffer,
    type EventFilter,
    type FilterableEvent,
} from './ringBuffer.js';

function event(partial: Partial<FilterableEvent> = {}): FilterableEvent {
    return {
        interfaceName: 'BidCos-RF',
        address: 'MEQ0123456:1',
        datapoint: 'STATE',
        value: true,
        ...partial,
    };
}

describe('RingBuffer', () => {
    it('keeps 8192 entries by default, as the 2.x grid did', () => {
        expect(new RingBuffer().capacity).toBe(DEFAULT_EVENT_BUFFER_SIZE);
    });

    it('starts empty', () => {
        const buffer = new RingBuffer<number>(3);
        expect(buffer.size).toBe(0);
        expect(buffer.full).toBe(false);
        expect(buffer.toArray()).toEqual([]);
    });

    it('keeps entries in order while it fills up', () => {
        const buffer = new RingBuffer<number>(3);
        expect(buffer.push(1)).toBeUndefined();
        buffer.push(2);
        expect(buffer.toArray()).toEqual([1, 2]);
        expect(buffer.size).toBe(2);
        expect(buffer.full).toBe(false);
    });

    it('drops the oldest entry once it is full and says which', () => {
        const buffer = new RingBuffer<number>(3);
        buffer.push(1);
        buffer.push(2);
        buffer.push(3);
        expect(buffer.full).toBe(true);
        expect(buffer.push(4)).toBe(1);
        expect(buffer.toArray()).toEqual([2, 3, 4]);
        expect(buffer.size).toBe(3);
    });

    it('keeps working after wrapping several times', () => {
        const buffer = new RingBuffer<number>(3);
        for (let index = 1; index <= 10; index += 1) {
            buffer.push(index);
        }
        expect(buffer.toArray()).toEqual([8, 9, 10]);
    });

    it('works with a capacity of one', () => {
        const buffer = new RingBuffer<number>(1);
        buffer.push(1);
        expect(buffer.push(2)).toBe(1);
        expect(buffer.toArray()).toEqual([2]);
    });

    it('empties out', () => {
        const buffer = new RingBuffer<number>(3);
        buffer.push(1);
        buffer.push(2);
        buffer.clear();
        expect(buffer.size).toBe(0);
        expect(buffer.toArray()).toEqual([]);
        buffer.push(9);
        expect(buffer.toArray()).toEqual([9]);
    });

    it('filters, oldest first', () => {
        const buffer = new RingBuffer<number>(4);
        for (const value of [1, 2, 3, 4, 5]) {
            buffer.push(value);
        }
        expect(buffer.filter((value) => value % 2 === 1)).toEqual([3, 5]);
    });

    it('refuses a capacity that makes no sense', () => {
        expect(() => new RingBuffer(0)).toThrow(RangeError);
        expect(() => new RingBuffer(-1)).toThrow(RangeError);
        expect(() => new RingBuffer(1.5)).toThrow(/positive integer/);
    });
});

describe('matchesEventFilter', () => {
    const record = event({address: 'MEQ0123456:1', datapoint: 'LEVEL', value: 0.5});

    it('passes everything through an empty filter', () => {
        expect(matchesEventFilter(record, {})).toBe(true);
    });

    it('filters by interface exactly', () => {
        expect(matchesEventFilter(record, {interfaceName: 'BidCos-RF'})).toBe(true);
        expect(matchesEventFilter(record, {interfaceName: 'HmIP-RF'})).toBe(false);
    });

    it('filters by a part of the address, case-insensitively', () => {
        expect(matchesEventFilter(record, {address: 'meq0123'})).toBe(true);
        expect(matchesEventFilter(record, {address: ':1'})).toBe(true);
        expect(matchesEventFilter(record, {address: 'LEQ'})).toBe(false);
        expect(matchesEventFilter(record, {address: ''})).toBe(true);
    });

    it('filters by a part of the datapoint', () => {
        expect(matchesEventFilter(record, {datapoint: 'lev'})).toBe(true);
        expect(matchesEventFilter(record, {datapoint: 'STATE'})).toBe(false);
    });

    it('searches address, datapoint and value at once', () => {
        expect(matchesEventFilter(record, {text: '0.5'})).toBe(true);
        expect(matchesEventFilter(record, {text: 'level'})).toBe(true);
        expect(matchesEventFilter(record, {text: 'MEQ'})).toBe(true);
        expect(matchesEventFilter(record, {text: 'nope'})).toBe(false);
        expect(matchesEventFilter(record, {text: ''})).toBe(true);
    });

    it('combines the parts with AND', () => {
        expect(matchesEventFilter(record, {interfaceName: 'BidCos-RF', datapoint: 'LEVEL', text: '0.5'})).toBe(true);
        expect(matchesEventFilter(record, {interfaceName: 'BidCos-RF', datapoint: 'STATE'})).toBe(false);
    });
});

describe('filterEvents', () => {
    it('filters a whole buffer', () => {
        const buffer = new RingBuffer<FilterableEvent>(10);
        buffer.push(event({datapoint: 'STATE', value: true}));
        buffer.push(event({datapoint: 'LEVEL', value: 0.5}));
        buffer.push(event({interfaceName: 'HmIP-RF', datapoint: 'LEVEL', value: 1}));
        expect(filterEvents(buffer, {datapoint: 'LEVEL'})).toHaveLength(2);
        expect(filterEvents(buffer, {interfaceName: 'HmIP-RF'})).toHaveLength(1);
        expect(filterEvents(buffer, {})).toHaveLength(3);
    });
});

describe('an event without an address or a datapoint', () => {
    it('passes an empty filter and fails a narrowing one', () => {
        const bare: FilterableEvent = {interfaceName: 'BidCos-RF'};
        expect(matchesEventFilter(bare, {})).toBe(true);
        expect(matchesEventFilter(bare, {address: 'MEQ'})).toBe(false);
        expect(matchesEventFilter(bare, {datapoint: 'STATE'})).toBe(false);
        expect(matchesEventFilter(bare, {text: 'undefined'})).toBe(true);
    });
});

describe('parseFilterTerms (#173)', () => {
    it.each([
        {text: undefined, include: [], exclude: []},
        {text: '', include: [], exclude: []},
        {text: '   ', include: [], exclude: []},
        {text: 'OEQ1', include: ['oeq1'], exclude: []},
        {text: '!OEQ1', include: [], exclude: ['oeq1']},
        {text: ' ! OEQ1 ', include: [], exclude: ['oeq1']},
        {text: '!OEQ1,!OEQ2', include: [], exclude: ['oeq1', 'oeq2']},
        {text: 'OEQ, !OEQ2 ,:1', include: ['oeq', ':1'], exclude: ['oeq2']},
        {text: '!', include: [], exclude: []},
        {text: 'OEQ1,,!,', include: ['oeq1'], exclude: []},
    ])('$text', ({text, include, exclude}) => {
        expect(parseFilterTerms(text)).toEqual({include, exclude});
    });
});

describe('matchesFilterTerms (#173)', () => {
    it.each([
        {value: 'OEQ0000001:1', text: '', expected: true},
        {value: 'OEQ0000001:1', text: 'oeq', expected: true},
        {value: 'OEQ0000001:1', text: 'MEQ', expected: false},
        {value: 'OEQ0000001:1', text: 'MEQ,OEQ', expected: true},
        {value: 'OEQ0000001:1', text: '!OEQ0000001', expected: false},
        {value: 'OEQ0000002:1', text: '!OEQ0000001', expected: true},
        {value: 'OEQ0000002:1', text: '!OEQ0000001,!OEQ0000002', expected: false},
        {value: 'OEQ0000003:4', text: '!OEQ0000001,!OEQ0000002', expected: true},
        {value: 'OEQ0000003:4', text: 'OEQ,!OEQ0000003', expected: false},
        {value: 'OEQ0000004:4', text: 'OEQ,!OEQ0000003', expected: true},
        {value: 'MEQ0000004:4', text: 'OEQ,!OEQ0000003', expected: false},
        {value: '', text: '!OEQ', expected: true},
        {value: '', text: 'OEQ', expected: false},
        {value: 'RSSI_DEVICE', text: '!rssi', expected: false},
        {value: 'ACTUAL_TEMPERATURE', text: '!rssi', expected: true},
    ])('$value with "$text" -> $expected', ({value, text, expected}) => {
        expect(matchesFilterTerms(value, text)).toBe(expected);
    });
});

describe('eventDeviceAddress', () => {
    it.each([
        ['MEQ0123456:1', 'MEQ0123456'],
        ['MEQ0123456', 'MEQ0123456'],
        ['MEQ0123456:0', 'MEQ0123456'],
        ['not:an:address', 'not:an:address'],
    ])('%s -> %s', (address, device) => {
        expect(eventDeviceAddress(address)).toBe(device);
    });
});

describe('matchesEventFilter with exclusions and hidden devices (#173)', () => {
    const thermostat = event({address: 'OEQ0000001:4', datapoint: 'ACTUAL_TEMPERATURE', value: 21.5});
    const thermostatDevice = event({address: 'OEQ0000001', datapoint: 'RSSI_DEVICE', value: -60});
    const other = event({address: 'MEQ0000002:1', datapoint: 'STATE', value: true});
    const bare: FilterableEvent = {interfaceName: 'BidCos-RF'};

    it.each<{name: string; filter: EventFilter; expected: [boolean, boolean, boolean, boolean]}>([
        {name: 'no filter', filter: {}, expected: [true, true, true, true]},
        {name: 'an empty hidden list', filter: {hiddenDevices: []}, expected: [true, true, true, true]},
        {
            name: 'a hidden device, all its channels',
            filter: {hiddenDevices: ['OEQ0000001']},
            expected: [false, false, true, true],
        },
        {
            name: 'hidden, case-insensitive',
            filter: {hiddenDevices: ['oeq0000001']},
            expected: [false, false, true, true],
        },
        {
            name: 'hidden is exact, not a substring',
            filter: {hiddenDevices: ['OEQ000000']},
            expected: [true, true, true, true],
        },
        {name: 'an excluded address', filter: {address: '!OEQ0000001'}, expected: [false, false, true, true]},
        {name: 'an excluded channel', filter: {address: '!OEQ0000001:4'}, expected: [false, true, true, true]},
        {name: 'an excluded datapoint', filter: {datapoint: '!RSSI'}, expected: [true, false, true, true]},
        {name: 'include and exclude', filter: {address: 'EQ,!MEQ'}, expected: [true, true, false, false]},
        {
            name: 'hidden and an include',
            filter: {hiddenDevices: ['OEQ0000001'], address: 'EQ'},
            expected: [false, false, true, false],
        },
        {
            name: 'exclusions in both boxes',
            filter: {address: '!MEQ', datapoint: '!RSSI'},
            expected: [true, false, false, true],
        },
    ])('$name', ({filter, expected}) => {
        expect([thermostat, thermostatDevice, other, bare].map((record) => matchesEventFilter(record, filter))).toEqual(
            expected,
        );
    });
});
