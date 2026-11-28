import type {
    AppConfig,
    CallbackAddressInfo,
    ConfigSetOptions,
    ConnectionConfig,
    ConnectionTest,
    Language,
    LanguageChoice,
    PairingState,
    SessionInfo,
    Transport,
} from '@homematic-manager/core';

import {resolveLanguage} from '../i18n/i18n.svelte.js';
import {ColumnWidthsStore, profileKey} from './ColumnWidthsStore.svelte.js';
import type {NoticesStore} from './NoticesStore.svelte.js';
import {
    DEFAULT_TAB,
    formatHash,
    isStoreInterface,
    isStoreTabId,
    parseHash,
    type InterfaceTabId,
    type TabId,
} from './routing.js';

import {THEME_CHOICES, type ThemeChoice} from 'occulite-ui/theme';

export {THEME_CHOICES, type ThemeChoice};

export const THEME_STORAGE_KEY = 'hmm.theme';
export const LANGUAGE_STORAGE_KEY = 'hmm.language';
export const LINK_CHANGED_ONLY_STORAGE_KEY = 'hmm.linkChangedOnly';
export const LINK_SHOW_ALL_STORAGE_KEY = 'hmm.linkShowAllChannels';

/** The two `localStorage` methods this store uses; a test passes a `Map`-backed stub. */
export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

/** The two `location` fields the route uses. */
export interface HashLocation {
    hash: string;
}

export interface AppStoreOptions {
    readonly location?: HashLocation | undefined;
    /** Subscribes to external hash changes (back button); returns the unsubscribe function. */
    readonly onHashChange?: ((handler: () => void) => () => void) | undefined;
    readonly storage?: StorageLike | undefined;
    /**
     * The browser's preferred languages, in its own order. Defaults to `navigator.languages`; a
     * test passes a list so that the resolution order of D-36 can be asserted without pretending
     * to be a differently configured browser.
     */
    readonly languages?: readonly string[] | undefined;
}

function defaultLocation(): HashLocation {
    return typeof window === 'undefined' ? {hash: ''} : window.location;
}

function defaultHashSubscribe(handler: () => void): () => void {
    if (typeof window === 'undefined') {
        return () => {};
    }
    window.addEventListener('hashchange', handler);
    return () => {
        window.removeEventListener('hashchange', handler);
    };
}

export function defaultStorage(): StorageLike | undefined {
    try {
        return typeof localStorage === 'undefined' ? undefined : localStorage;
    } catch {
        // A browser configured to block site data throws on the accessor itself.
        return undefined;
    }
}

/** `localStorage`, or `undefined` where the browser refuses it. */

/**
 * The shell's own state: configuration, the selected interface, the active tab, language and
 * theme - plus the `#/<interface>/<tab>` route that keeps 2.x links working.
 *
 * The connection state here is the one to the *backend* (Electron IPC or WebSocket); whether the
 * CCU's interface processes answer is `InterfacesStore`. 2.x conflated the two and showed
 * "Disconnected" for both.
 */
export class AppStore {
    config = $state<AppConfig | undefined>(undefined);
    /** True until the first `config.get` answered - what the 2.x `#loader` overlay covered. */
    loading = $state(true);
    connected = $state(false);
    /** #149: why the last `config.set` failed, for the settings dialog to show. */
    saveError = $state('');
    /**
     * B-53: the automatic callback address and this machine's addresses, for the host the settings
     * dialog asked about last. `undefined` until then, and on a host that does not know the request.
     */
    callbackAddresses = $state<CallbackAddressInfo | undefined>(undefined);
    #callbackAsk = 0;
    /**
     * Task 72: where the pairing with an openccu-lite system stands - `connection.pair` started it,
     * the backend pushes every step. `undefined` while none runs or after the dialog took the result.
     */
    pairing = $state<PairingState | undefined>(undefined);
    selectedInterface = $state('');
    tab = $state<TabId>(DEFAULT_TAB);
    /**
     * The tab of the last real interface, kept while the metadata store is the selection: whoever
     * went from the Links tab to the rooms and back wants the Links tab back, not Devices
     * (the maintainer's request of 2026-09-10 makes the store an entry of the interface picker).
     */
    interfaceTab = $state<InterfaceTabId>(DEFAULT_TAB);
    /**
     * Issue #25: what the Links tab should filter on when it is opened from somewhere else. Set by
     * the Devices tab's "show links", consumed and cleared by the Links tab on the next render, so
     * it is a hand-over and not a persistent filter the user cannot get rid of.
     */
    linksFilter = $state('');
    /**
     * The language the UI is actually in - always a real one, never `auto` (D-36).
     *
     * `languageChoice` is what the user asked for and what is stored; this is what that resolves
     * to once the browser has had its say. Everything that renders reads this one.
     */
    language = $state<Language>('en');
    /** What the settings dialog shows: a language, or `auto` for "the browser decides". */
    languageChoice = $state<LanguageChoice>('auto');
    theme = $state<ThemeChoice>('system');
    /**
     * Task 113: write only the changed parameters of a link paramset, instead of the whole one as
     * the CCU's WebUI does. The link dialog's checkbox; kept per browser, so whoever prefers the
     * small write ticks it once.
     */
    linkChangedOnly = $state(false);
    /**
     * Task 112: the create-link dialog offers every channel the roles allow, instead of the CCU's
     * narrower choice. Its checkbox; kept per browser like the one above.
     */
    linkShowAllChannels = $state(false);
    /**
     * D-32: who is logged in, where the host has a login at all.
     *
     * `null` everywhere else - Electron, the npm install, Docker, the demo and the CCU addon in
     * its default token mode - and the header then shows neither a user nor a logout link. Read
     * once at start-up: a session cannot change while the page is open, only end, and the socket
     * closing is what shows that.
     */
    session = $state<SessionInfo | null>(null);
    /** Open state of the settings dialog; opened automatically when no host is configured. */
    configDialogOpen = $state(false);
    /** Open state of the RPC log drawer that replaces the modal `dialog-rpc` of 2.x. */
    rpcLogOpen = $state(false);
    /**
     * Task 40 (#157): the widths the user dragged the grid columns to, per table, kept in this
     * browser for the connection profile that is loaded - see `ColumnWidthsStore` for why here.
     */
    readonly columnWidths: ColumnWidthsStore;

    readonly #transport: Transport;
    readonly #notices: NoticesStore;
    readonly #location: HashLocation;
    readonly #storage: StorageLike | undefined;
    readonly #languages: readonly string[] | undefined;
    readonly #unsubscribe: Array<() => void> = [];
    readonly #routedListeners: Array<(previous: string) => void> = [];

    /** The browser storage this app keeps its settings in; `undefined` where the browser refuses it. */
    get storage(): StorageLike | undefined {
        return this.#storage;
    }

    constructor(transport: Transport, notices: NoticesStore, options: AppStoreOptions = {}) {
        this.#transport = transport;
        this.#notices = notices;
        this.#location = options.location ?? defaultLocation();
        this.#storage = options.storage === undefined ? defaultStorage() : options.storage;
        this.#languages = options.languages;
        this.columnWidths = new ColumnWidthsStore(this.#storage, () => profileKey(this.config?.connection.host ?? ''));

        const stored = this.#storage?.getItem(THEME_STORAGE_KEY);
        if (stored === 'light' || stored === 'dark' || stored === 'system') {
            this.theme = stored;
        }
        this.linkChangedOnly = this.#storage?.getItem(LINK_CHANGED_ONLY_STORAGE_KEY) === '1';
        this.linkShowAllChannels = this.#storage?.getItem(LINK_SHOW_ALL_STORAGE_KEY) === '1';
        // A local choice - the one made in the settings dialog of this browser - before the profile
        // has even been asked for, so the loading screen is already in the right language.
        const storedLanguage = this.#storage?.getItem(LANGUAGE_STORAGE_KEY);
        if (storedLanguage === 'de' || storedLanguage === 'en' || storedLanguage === 'auto') {
            this.languageChoice = storedLanguage;
        }
        this.#applyLanguage();

        this.readRoute();
        this.connected = transport.connected;
        this.#unsubscribe.push(
            transport.onConnectionChange((connected) => {
                this.connected = connected;
            }),
            transport.on('config.changed', (config) => {
                this.config = config;
            }),
            transport.on('pairing.changed', (state) => {
                this.pairing = state;
            }),
            (options.onHashChange ?? defaultHashSubscribe)(() => {
                const previous = this.selectedInterface;
                this.readRoute();
                // B-42: a hash that names another interface (the address bar, back, forward) is a
                // switch like the picker's, and whoever loads an interface's data has to hear of it
                if (this.selectedInterface !== previous) {
                    for (const listener of [...this.#routedListeners]) {
                        listener(previous);
                    }
                }
            }),
        );
    }

    /**
     * B-42: called when a hash change - not `setInterface` - switched the interface, with the
     * interface it switched from. Returns the unsubscribe function.
     */
    onInterfaceRouted(listener: (previous: string) => void): () => void {
        this.#routedListeners.push(listener);
        return () => {
            const index = this.#routedListeners.indexOf(listener);
            if (index >= 0) {
                this.#routedListeners.splice(index, 1);
            }
        };
    }

    /** Takes interface and tab from the current hash. */
    readRoute(): void {
        const route = parseHash(this.#location.hash);
        if (route.interfaceName !== '') {
            this.selectedInterface = route.interfaceName;
        }
        // `#/BidCos-RF/rooms` names a tab of the store on an interface: the interface's default
        if (isStoreTabId(route.tab)) {
            this.tab = this.storeSelected ? route.tab : DEFAULT_TAB;
        } else {
            this.tab = route.tab;
            this.interfaceTab = route.tab;
        }
    }

    /** Writes interface and tab back into the hash, in the 2.x format. */
    writeRoute(): void {
        const hash = formatHash(this.selectedInterface, this.tab);
        if (this.#location.hash !== hash) {
            this.#location.hash = hash;
        }
    }

    setTab(tab: TabId): void {
        this.tab = tab;
        if (!isStoreTabId(tab)) {
            this.interfaceTab = tab;
        }
        this.writeRoute();
    }

    /** The metadata store is the selection, not an interface process. */
    get storeSelected(): boolean {
        return isStoreInterface(this.selectedInterface);
    }

    setInterface(interfaceName: string): void {
        this.selectedInterface = interfaceName;
        this.writeRoute();
    }

    /**
     * What the settings dialog does: store the choice - `auto` included - and resolve it.
     *
     * The choice is kept in `localStorage` as well as in the profile, so a browser that has been
     * told once starts in that language before `config.get` has answered. `auto` is stored as
     * itself rather than by clearing the key: "the user asked for the browser" and "the user never
     * touched this" behave the same but are not the same thing, and only the first one should
     * survive somebody else's profile saying German.
     */
    setLanguage(choice: LanguageChoice): void {
        this.languageChoice = choice;
        this.#applyLanguage();
        this.#storage?.setItem(LANGUAGE_STORAGE_KEY, choice);
    }

    #applyLanguage(): void {
        this.language = resolveLanguage(this.languageChoice, this.#languages);
    }

    setTheme(theme: ThemeChoice): void {
        this.theme = theme;
        this.#storage?.setItem(THEME_STORAGE_KEY, theme);
    }

    setLinkChangedOnly(value: boolean): void {
        this.linkChangedOnly = value;
        this.#storage?.setItem(LINK_CHANGED_ONLY_STORAGE_KEY, value ? '1' : '0');
    }

    setLinkShowAllChannels(value: boolean): void {
        this.linkShowAllChannels = value;
        this.#storage?.setItem(LINK_SHOW_ALL_STORAGE_KEY, value ? '1' : '0');
    }

    /** `system` -> `light` -> `dark` -> `system`, the order the header button cycles through. */
    cycleTheme(): void {
        const index = THEME_CHOICES.indexOf(this.theme);
        this.setTheme(THEME_CHOICES[(index + 1) % THEME_CHOICES.length] ?? 'system');
    }

    /**
     * B-107: whether the backend follows an interface the configuration does not list - one an
     * openccu-lite system offers (an addon's, like Logic's). `undefined` while that is not known yet.
     * `Stores` answers it from the interface states.
     */
    offeredInterface: (name: string) => boolean | undefined = () => undefined;

    /** The interfaces the configuration asks for, user-defined ones included. */
    get configuredInterfaces(): string[] {
        return this.config?.connection.interfaces ?? [];
    }

    /** The host the header shows next to the connection marks. */
    get host(): string {
        return this.config?.connection.host ?? '';
    }

    /** Loads the configuration. Opens the settings dialog when no host is configured yet. */
    async load(): Promise<void> {
        try {
            const config = await this.#transport.request('config.get');
            this.applyConfig(config);
        } catch (error) {
            this.#notices.fromError(error, 'config.get');
        } finally {
            this.loading = false;
        }
        await this.loadSession();
    }

    /**
     * D-32: asks the transport who is logged in.
     *
     * Its own try/catch and no notice: a host that does not know the method is simply one without
     * a login, and an error toast about a feature the user has not switched on would be noise.
     */
    async loadSession(): Promise<void> {
        try {
            this.session = await this.#transport.request('session.info');
        } catch {
            this.session = null;
        }
    }

    /**
     * Persists a changed connection and applies what the backend answered. `options` is only sent
     * when there is one, so a plain save stays the one-argument call it always was.
     */
    async save(connection: ConnectionConfig, options?: ConfigSetOptions): Promise<boolean> {
        this.saveError = '';
        try {
            this.applyConfig(
                await (options === undefined
                    ? this.#transport.request('config.set', connection)
                    : this.#transport.request('config.set', connection, options)),
            );
            this.configDialogOpen = false;
            return true;
        } catch (error) {
            // Issue #149: the settings dialog is a modal `<dialog>`, which the browser draws in
            // the top layer - above the notices. A failed save was therefore invisible: the button
            // went grey for a moment and nothing else happened. The dialog shows this itself.
            this.saveError = error instanceof Error ? error.message : String(error);
            this.#notices.fromError(error, 'config.set');
            return false;
        }
    }

    /**
     * B-53: asks for the automatic callback address, for `host` or the configured CCU. Only the
     * newest question's answer is kept, and a failure is silent: the dialog then offers the plain
     * address list it always had.
     */
    async loadCallbackAddresses(host?: string): Promise<void> {
        this.#callbackAsk += 1;
        const ask = this.#callbackAsk;
        let info: CallbackAddressInfo | undefined;
        try {
            info = await (host === undefined
                ? this.#transport.request('config.callbackAddresses')
                : this.#transport.request('config.callbackAddresses', host));
        } catch {
            info = undefined;
        }
        if (ask === this.#callbackAsk) {
            this.callbackAddresses = info;
        }
    }

    /**
     * B-53: the interface popup's "use automatic" - saves the profile with no callback address,
     * which reconnects with the automatic one. False when there is nothing to save or it failed.
     */
    async useAutomaticCallback(): Promise<boolean> {
        const connection = this.config?.connection;
        if (connection === undefined) {
            return false;
        }
        const next = $state.snapshot(connection);
        return this.save({...next, callback: {...next.callback, ip: ''}});
    }

    /**
     * Task 72: the settings dialog's *Test connection* - what is at the draft's host, and what its
     * token is worth there. `undefined` when the backend could not even try (no host), said as a notice.
     */
    async testConnection(connection: ConnectionConfig): Promise<ConnectionTest | undefined> {
        try {
            return await this.#transport.request('connection.test', connection);
        } catch (error) {
            this.#notices.fromError(error, 'connection.test');
            return undefined;
        }
    }

    /** Task 72: starts the pairing with the openccu-lite system at the draft's host; the steps land in `pairing`. */
    async pair(connection: ConnectionConfig): Promise<void> {
        this.pairing = {state: 'requesting'};
        try {
            await this.#transport.request('connection.pair', connection);
        } catch (error) {
            this.pairing = {state: 'failed', message: error instanceof Error ? error.message : String(error)};
            this.#notices.fromError(error, 'connection.pair');
        }
    }

    /** Task 72: withdraws the running pairing request. */
    async cancelPairing(): Promise<void> {
        try {
            await this.#transport.request('connection.pairCancel');
        } catch (error) {
            this.#notices.fromError(error, 'connection.pairCancel');
        }
        this.pairing = undefined;
    }

    async discover(): Promise<void> {
        try {
            const discovered = await this.#transport.request('config.discover');
            if (this.config) {
                this.config = {...this.config, discovered};
            }
        } catch (error) {
            this.#notices.fromError(error, 'config.discover');
        }
    }

    async clearCaches(): Promise<void> {
        try {
            await this.#transport.request('config.clearCaches');
        } catch (error) {
            this.#notices.fromError(error, 'config.clearCaches');
        }
    }

    /**
     * Takes over a configuration: the language when the user has not chosen one locally, and the
     * first configured interface when the route did not name one.
     *
     * D-36's order, from strong to weak: what was chosen in *this* browser, then what the profile
     * stores, then what the browser asks for. A profile without a language is `auto` - the backend
     * writes none into a fresh profile any more - and resolves to the browser.
     */
    applyConfig(config: AppConfig): void {
        this.config = config;
        if (this.#storage?.getItem(LANGUAGE_STORAGE_KEY) == null) {
            this.languageChoice = config.connection.language ?? 'auto';
            this.#applyLanguage();
        }
        // The store is a selection the configuration does not list; `Stores.start` sends it back
        // to the first interface when there turns out to be no store behind the hash.
        // B-107: an interface the system offers beside the configured ones is a selection too; while
        // the states are not known yet `Stores.start` decides it
        if (
            !this.storeSelected &&
            (this.selectedInterface === '' ||
                (!config.connection.interfaces.includes(this.selectedInterface) &&
                    this.offeredInterface(this.selectedInterface) === false))
        ) {
            this.selectedInterface = config.connection.interfaces[0] ?? '';
        }
        this.writeRoute();
        if (config.connection.host === '') {
            this.configDialogOpen = true;
        }
    }

    dispose(): void {
        for (const off of this.#unsubscribe) {
            off();
        }
        this.#unsubscribe.length = 0;
        this.#routedListeners.length = 0;
    }
}
