import {describe, expect, it} from 'vitest';

import type {StorageLike} from './AppStore.svelte.js';
import {EVENTS_HIDDEN_STORAGE_KEY, HiddenEventDevicesStore} from './HiddenEventDevicesStore.svelte.js';

class MemoryStorage implements StorageLike {
    readonly map = new Map<string, string>();
    getItem(key: string): string | null {
        return this.map.get(key) ?? null;
    }
    setItem(key: string, value: string): void {
        this.map.set(key, value);
    }
}

/** #173: the devices the events tab hides, by device address, per connection profile. */
describe('HiddenEventDevicesStore', () => {
    it('hides the device of a channel address, once', () => {
        const store = new HiddenEventDevicesStore(new MemoryStorage(), () => 'ccu');
        store.hide('OEQ0000001:4');
        store.hide('OEQ0000001');
        store.hide('oeq0000001:1');
        store.hide('');
        expect(store.list()).toEqual(['OEQ0000001']);
        expect(store.isHidden('OEQ0000001:7')).toBe(true);
        expect(store.isHidden('OEQ0000002:1')).toBe(false);
    });

    it('shows one again, and all', () => {
        const store = new HiddenEventDevicesStore(new MemoryStorage(), () => 'ccu');
        store.hide('OEQ0000001');
        store.hide('OEQ0000002:1');
        store.hide('OEQ0000003');
        store.show('oeq0000002');
        expect(store.list()).toEqual(['OEQ0000001', 'OEQ0000003']);
        store.clear();
        expect(store.list()).toEqual([]);
    });

    it('survives a reload and keeps the profiles apart', () => {
        const storage = new MemoryStorage();
        let profile = 'ccu-a';
        new HiddenEventDevicesStore(storage, () => profile).hide('OEQ0000001:1');
        const store = new HiddenEventDevicesStore(storage, () => profile);
        expect(store.list()).toEqual(['OEQ0000001']);
        profile = 'ccu-b';
        expect(store.list()).toEqual([]);
        store.hide('MEQ0000009');
        expect(JSON.parse(storage.getItem(EVENTS_HIDDEN_STORAGE_KEY) ?? '')).toEqual({
            'ccu-a': ['OEQ0000001'],
            'ccu-b': ['MEQ0000009'],
        });
        store.clear();
        expect(JSON.parse(storage.getItem(EVENTS_HIDDEN_STORAGE_KEY) ?? '')).toEqual({'ccu-a': ['OEQ0000001']});
    });

    it.each([['not json'], ['[]'], ['null'], ['{"ccu": "OEQ"}'], ['{"ccu": [1, "", "OEQ0000001"]}']])(
        'reads a damaged entry %s without failing',
        (stored) => {
            const storage = new MemoryStorage();
            storage.setItem(EVENTS_HIDDEN_STORAGE_KEY, stored);
            const store = new HiddenEventDevicesStore(storage, () => 'ccu');
            expect(store.list()).toEqual(stored.includes('OEQ0000001') ? ['OEQ0000001'] : []);
            store.hide('MEQ1');
            expect(store.list()).toContain('MEQ1');
        },
    );

    it('keeps the list for the page where the browser refuses a storage', () => {
        const store = new HiddenEventDevicesStore(undefined, () => 'ccu');
        store.hide('OEQ0000001:1');
        store.hide('OEQ0000002');
        expect(store.list()).toEqual(['OEQ0000001', 'OEQ0000002']);
        store.show('OEQ0000001');
        expect(store.list()).toEqual(['OEQ0000002']);
        store.clear();
        expect(store.list()).toEqual([]);
    });

    it('keeps working when the storage refuses a write', () => {
        const storage = new MemoryStorage();
        storage.setItem = () => {
            throw new Error('quota');
        };
        const store = new HiddenEventDevicesStore(storage, () => 'ccu');
        expect(() => store.hide('OEQ0000001')).not.toThrow();
    });
});
