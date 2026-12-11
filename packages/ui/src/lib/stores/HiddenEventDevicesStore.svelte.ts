import {eventDeviceAddress} from '@homematic-manager/core';

import type {StorageLike} from './AppStore.svelte.js';

/** The `localStorage` key: `{"<profile>": ["OEQ0000001", ...]}`. */
export const EVENTS_HIDDEN_STORAGE_KEY = 'hmm.eventsHidden';

/**
 * The devices the events tab hides (#173), kept in this browser per connection profile - the same
 * scope as the column widths (`profileKey`), so the thermostats hidden for one CCU stay visible
 * on another. Hiding is by device address: every channel of the device goes with it.
 *
 * The storage is not reactive by itself; a version counter is bumped on every change and read by
 * {@link list}, and `profile` is read on every access, so a configuration that arrives later
 * switches the list.
 */
export class HiddenEventDevicesStore {
    readonly #storage: StorageLike | undefined;
    readonly #profile: () => string;
    /** Without a storage (a browser that refuses it) the list lives as long as the page. */
    #memory: Record<string, string[]> = {};
    #version = $state(0);

    constructor(storage: StorageLike | undefined, profile: () => string) {
        this.#storage = storage;
        this.#profile = profile;
    }

    /** The hidden device addresses of the loaded profile, in the order they were hidden. */
    list(): string[] {
        void this.#version;
        return [...(this.#read()[this.#profile()] ?? [])];
    }

    /** Is this event address - a device or one of its channels - hidden? */
    isHidden(address: string): boolean {
        const device = eventDeviceAddress(address).toLowerCase();
        return this.list().some((entry) => entry.toLowerCase() === device);
    }

    /** Hides the device an address belongs to; hiding it twice changes nothing. */
    hide(address: string): void {
        if (address === '' || this.isHidden(address)) {
            return;
        }
        this.#write([...this.list(), eventDeviceAddress(address)]);
    }

    /** Shows a hidden device again. */
    show(address: string): void {
        const device = eventDeviceAddress(address).toLowerCase();
        this.#write(this.list().filter((entry) => entry.toLowerCase() !== device));
    }

    /** Shows every hidden device again. */
    clear(): void {
        this.#write([]);
    }

    #read(): Record<string, string[]> {
        if (this.#storage === undefined) {
            return this.#memory;
        }
        try {
            const parsed: unknown = JSON.parse(this.#storage.getItem(EVENTS_HIDDEN_STORAGE_KEY) ?? '{}');
            if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return {};
            }
            const result: Record<string, string[]> = {};
            for (const [profile, list] of Object.entries(parsed)) {
                if (Array.isArray(list)) {
                    result[profile] = list.filter(
                        (entry): entry is string => typeof entry === 'string' && entry !== '',
                    );
                }
            }
            return result;
        } catch {
            return {};
        }
    }

    #write(list: string[]): void {
        const profile = this.#profile();
        const all = Object.fromEntries(Object.entries(this.#read()).filter(([key]) => key !== profile));
        if (list.length > 0) {
            all[profile] = list;
        }
        if (this.#storage === undefined) {
            this.#memory = all;
        } else {
            try {
                this.#storage.setItem(EVENTS_HIDDEN_STORAGE_KEY, JSON.stringify(all));
            } catch {
                // A full or refused storage: the list simply is not remembered across a reload.
            }
        }
        this.#version += 1;
    }
}
