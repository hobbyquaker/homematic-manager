import {fireEvent, render, screen, waitFor} from '@testing-library/svelte';
import {expect} from 'vitest';

import App from './App.svelte';
import {createI18n, resolveLanguage} from './lib/i18n/index.js';
import type {StorageLike} from './lib/stores/AppStore.svelte.js';
import type {HostBridge, HostInfo} from './lib/host/types.js';
import {createStores, type Stores} from './lib/stores/Stores.svelte.js';
import {MockTransport} from './lib/transport/MockTransport.js';

/**
 * Mounting the whole app against a `MockTransport` - what every tab test starts with.
 *
 * The three doubles the shell needs (`localStorage`, `location.hash`, the hash subscription) were
 * copied into App.test.ts and ConfigDialog.test.ts by task 7; task 8 adds one file per tab, so they
 * live here instead. Nothing in this module is used by the app itself.
 */

export class MemoryStorage implements StorageLike {
    readonly map = new Map<string, string>();

    getItem(key: string): string | null {
        return this.map.get(key) ?? null;
    }

    setItem(key: string, value: string): void {
        this.map.set(key, value);
    }
}

export interface FakeRouter {
    readonly location: {hash: string};
    readonly onHashChange: (handler: () => void) => () => void;
    /** Fires a `hashchange`, as the back button would. */
    readonly navigate: (hash: string) => void;
}

export function fakeRouter(initial = ''): FakeRouter {
    const handlers = new Set<() => void>();
    const location = {
        _hash: initial,
        get hash(): string {
            return this._hash;
        },
        set hash(value: string) {
            this._hash = value;
        },
    };
    return {
        location,
        onHashChange: (handler: () => void) => {
            handlers.add(handler);
            return () => handlers.delete(handler);
        },
        navigate: (hash: string) => {
            location.hash = hash;
            for (const handler of handlers) {
                handler();
            }
        },
    };
}

/**
 * A host bridge that only says which platform it runs on: what the B-91 tests need (the Local
 * Network hint is for macOS only). Updates stay idle, menus and themes do nothing.
 */
export function stubHost(platform: string): HostBridge {
    const info: HostInfo = {
        version: '3.1.4',
        electron: '44.2.0',
        chrome: '140.0.0',
        node: '24.0.0',
        platform,
        arch: 'arm64',
        packaged: true,
        userData: '/Users/u/Library/Application Support/Homematic Manager',
        logFile: '/Users/u/Library/Logs/Homematic Manager/error.log',
    };
    const idle = () => Promise.resolve({phase: 'idle' as const, dismissed: false});
    return {
        info: () => Promise.resolve(info),
        deviceImageUrl: (type: string) => `hmm-image://device/${type}`,
        setTheme: () => Promise.resolve(),
        onSystemTheme: () => () => {},
        onMenuAction: () => () => {},
        update: {state: idle, check: idle, download: idle, installOnQuit: idle, dismiss: idle, on: () => () => {}},
    };
}

export interface FakeShell {
    /** What `createStores` takes as `shellWindow`. */
    readonly window: Window;
    /** Posts the shell's message, as openccu-lite does on load and on every change. */
    readonly post: (look: {theme?: string; lang?: string}) => void;
}

/** The page in openccu-lite's shell: a frame of the system's origin, with the shell's look on its URL. */
export function fakeShell(search: string): FakeShell {
    const origin = 'http://system.local';
    const parent = {location: {origin}};
    const listeners = new Set<(event: MessageEvent) => void>();
    const frame: Record<string, unknown> = {
        location: {origin, search},
        parent,
        top: parent,
        addEventListener: (_type: string, listener: (event: MessageEvent) => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: (event: MessageEvent) => void) => listeners.delete(listener),
    };
    frame['self'] = frame;
    return {
        window: frame as unknown as Window,
        post: (look) => {
            const event = {origin, source: parent, data: {type: 'openccu-lite:theme', ...look}};
            for (const listener of [...listeners]) {
                listener(event as unknown as MessageEvent);
            }
        },
    };
}

export interface MountOptions {
    readonly transport?: MockTransport;
    /** `#/HmIP-RF/links` - the route the app starts on. */
    readonly hash?: string;
    readonly hostBridge?: HostBridge;
    readonly storage?: MemoryStorage;
    /** openccu-lite's shell around the page, from {@link fakeShell}. */
    readonly shell?: FakeShell;
}

export interface MountedApp {
    readonly stores: Stores;
    readonly transport: MockTransport;
    readonly router: FakeRouter;
    readonly storage: MemoryStorage;
}

/**
 * Renders `App`, runs the start-up sequence and waits for the loader to be gone.
 *
 * Into a `<div id="app">`, which is what `src/main.ts` and the Electron renderer mount into:
 * testing-library otherwise appends a plain `<div>` of its own, and a plain div has no height, so
 * every layout test would have measured the app in a box the real hosts never give it. That is
 * exactly the difference the page-scroll defect lived in (`routes/pageScroll.test.ts`).
 */
export async function mountApp(options: MountOptions = {}): Promise<MountedApp> {
    const transport = options.transport ?? new MockTransport({demo: true});
    const router = fakeRouter(options.hash ?? '');
    const storage = options.storage ?? new MemoryStorage();
    const stores = createStores(transport, {
        location: router.location,
        onHashChange: router.onHashChange,
        storage,
        ...(options.hostBridge === undefined ? {hostScope: {}} : {hostBridge: options.hostBridge}),
        ...(options.shell === undefined ? {} : {shellWindow: options.shell.window}),
    });
    const target = document.createElement('div');
    target.id = 'app';
    document.body.append(target);
    render(App, {props: {stores}, target});
    await stores.start();
    await waitFor(() => {
        expect(stores.app.loading).toBe(false);
    });
    return {stores, transport, router, storage};
}

/**
 * The accessible name of a DataTable row's expander in the language the mounted app speaks.
 *
 * The app's language follows the browser's unless a profile says otherwise, so the same test runs in
 * German on one machine and in English on another; `App` writes the language it resolved to
 * `<html lang>`, and the name is looked up in that one instead of accepting either.
 */
export function expandRowName(): string {
    return createI18n(resolveLanguage(document.documentElement.lang)).t('Expand row');
}

/**
 * Task 135: a MASTER paramset opens in homematic-device-config's simple view. A test of the raw rows (the
 * `param-<NAME>` rows, their special values, ranges and defaults) ticks the expert view first - once the dialog has
 * loaded, since a load resets it.
 */
export async function expertView(): Promise<void> {
    await screen.findByTestId('paramset-easy-form', {}, {timeout: 5000});
    const box = screen.getByTestId<HTMLInputElement>('paramset-expert');
    if (!box.checked) await fireEvent.click(box);
    await waitFor(() => {
        expect(document.querySelectorAll('[data-testid^="param-"]').length).toBeGreaterThan(0);
    });
}

/** Task 135: a field of homematic-device-config's form, by the id of its simple view (`param:LOGGING`, `time:...`). */
export function simpleField(id: string, root: ParentNode = document): HTMLElement {
    const found = root.querySelector<HTMLElement>(`[data-field="${id}"]`);
    if (found === null) throw new Error(`no field ${id}`);
    return found;
}
