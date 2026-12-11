import {tryParseAddress} from 'homematic-device-config/engine';

/**
 * The bounded buffer behind the events tab.
 *
 * 2.x kept 8192 rows in a jqGrid and searched them with the grid's filter toolbar; the buffer is
 * the only part of that which is logic. It is a fixed-size ring: pushing into a full buffer drops
 * the oldest entry, so a busy CCU cannot make the app grow without bound.
 */

/** The number of events the 2.x grid kept, and the default here. */
export const DEFAULT_EVENT_BUFFER_SIZE = 8192;

/**
 * What the filter needs of an event. Structural on purpose: the record that actually travels is
 * `EventRecord` in `api/types.ts`, and the buffer itself does not care what it holds.
 */
export interface FilterableEvent {
    readonly interfaceName: string;
    readonly address?: string;
    readonly datapoint?: string;
    readonly value?: unknown;
}

/** A fixed-size ring buffer, oldest entry first. */
export class RingBuffer<T> {
    readonly #items: T[] = [];
    readonly #capacity: number;

    /** @param capacity must be at least 1. */
    constructor(capacity: number = DEFAULT_EVENT_BUFFER_SIZE) {
        if (!Number.isInteger(capacity) || capacity < 1) {
            throw new RangeError(`ring buffer capacity must be a positive integer, got ${capacity}`);
        }
        this.#capacity = capacity;
    }

    get capacity(): number {
        return this.#capacity;
    }

    /** How many entries the buffer currently holds. */
    get size(): number {
        return this.#items.length;
    }

    /** True once the buffer has filled up, i.e. once entries are being dropped. */
    get full(): boolean {
        return this.#items.length === this.#capacity;
    }

    /** Appends an entry and returns the one it evicted, if any. */
    push(item: T): T | undefined {
        this.#items.push(item);
        return this.#items.length > this.#capacity ? this.#items.shift() : undefined;
    }

    /** Everything in the buffer, oldest first. */
    toArray(): T[] {
        return [...this.#items];
    }

    /** The entries a predicate accepts, oldest first. */
    filter(predicate: (item: T) => boolean): T[] {
        return this.#items.filter((item) => predicate(item));
    }

    clear(): void {
        this.#items.length = 0;
    }
}

/** What the events tab's filter row can narrow by. All parts are combined with AND. */
export interface EventFilter {
    readonly interfaceName?: string;
    /**
     * Terms for the address, case-insensitive substrings - the grid's "contains" search - in the
     * syntax of {@link parseFilterTerms}: `OEQ1,OEQ2` shows either, `!OEQ1` hides one (#173).
     */
    readonly address?: string;
    /** Terms for the datapoint, as for the address: `!RSSI` hides every RSSI datapoint. */
    readonly datapoint?: string;
    /** Substring of any of address, datapoint or the formatted value. */
    readonly text?: string;
    /**
     * Device addresses whose events are hidden, with all their channels (#173): the events tab's
     * "hide this device". Exact and case-insensitive, unlike the substring terms.
     */
    readonly hiddenDevices?: readonly string[];
}

/** A filter box's text split into what has to match and what must not. */
export interface FilterTerms {
    /** The event has to contain at least one of these, when there are any. */
    readonly include: readonly string[];
    /** The event must contain none of these. */
    readonly exclude: readonly string[];
}

/**
 * Splits a filter box's text into terms (#173): comma-separated, each trimmed and lower-cased, a
 * leading `!` makes the term an exclusion. Empty terms - and a lone `!` - are dropped, so a box
 * being typed into never hides everything halfway through a term.
 */
export function parseFilterTerms(text: string | undefined): FilterTerms {
    const include: string[] = [];
    const exclude: string[] = [];
    for (const raw of (text ?? '').split(',')) {
        const term = raw.trim().toLowerCase();
        if (term.startsWith('!')) {
            const negated = term.slice(1).trim();
            if (negated !== '') {
                exclude.push(negated);
            }
        } else if (term !== '') {
            include.push(term);
        }
    }
    return {include, exclude};
}

/**
 * Does a value pass a filter box's terms? Includes narrow - one of them has to be in the value -
 * and excludes remove: none of them may be in it. No terms at all pass everything.
 */
export function matchesFilterTerms(value: string, text: string | undefined): boolean {
    const {include, exclude} = parseFilterTerms(text);
    const haystack = value.toLowerCase();
    if (include.length > 0 && !include.some((term) => haystack.includes(term))) {
        return false;
    }
    return !exclude.some((term) => haystack.includes(term));
}

/** The device an event's address belongs to: `MEQ0123456:1` -> `MEQ0123456`. */
export function eventDeviceAddress(address: string): string {
    return tryParseAddress(address)?.device ?? address;
}

/** Does this event pass the filter? An empty filter passes everything. */
export function matchesEventFilter(record: FilterableEvent, filter: EventFilter): boolean {
    if (filter.interfaceName !== undefined && record.interfaceName !== filter.interfaceName) {
        return false;
    }
    if (isHidden(record.address, filter.hiddenDevices)) {
        return false;
    }
    if (!matchesFilterTerms(record.address ?? '', filter.address)) {
        return false;
    }
    if (!matchesFilterTerms(record.datapoint ?? '', filter.datapoint)) {
        return false;
    }
    if (filter.text !== undefined && filter.text !== '') {
        const haystack = `${record.address ?? ''} ${record.datapoint ?? ''} ${String(record.value)}`;
        return haystack.toLowerCase().includes(filter.text.toLowerCase());
    }
    return true;
}

/** The buffer's entries that pass the filter, oldest first. */
export function filterEvents<T extends FilterableEvent>(buffer: RingBuffer<T>, filter: EventFilter): T[] {
    return buffer.filter((record) => matchesEventFilter(record, filter));
}

function isHidden(address: string | undefined, hidden: readonly string[] | undefined): boolean {
    if (address === undefined || hidden === undefined || hidden.length === 0) {
        return false;
    }
    const device = eventDeviceAddress(address).toLowerCase();
    return hidden.some((entry) => entry.toLowerCase() === device);
}
