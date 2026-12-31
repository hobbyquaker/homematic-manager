import {untrack} from 'svelte';

import type {Language, Transport} from '@homematic-manager/core';

import type {DataSource} from '@homematic-manager/core';

import type {HostBridge} from '../host/types.js';
import {I18n, UI_LANGUAGES} from '../i18n/i18n.svelte.js';
import {HMIP_METADATA_HINT, looksLikeHmipMetadataFault} from '../util/hmipMetadata.js';
import {LOCAL_NETWORK_HINT, looksLikeLocalNetworkBlock} from '../util/localNetwork.js';

import {AppStore, type AppStoreOptions} from './AppStore.svelte.js';
import {ChangeSetStore} from './ChangeSetStore.svelte.js';
import {profileKey} from './ColumnWidthsStore.svelte.js';
import {ConsoleStore} from './ConsoleStore.svelte.js';
import {DevicesStore} from './DevicesStore.svelte.js';
import {EventsStore} from './EventsStore.svelte.js';
import {GroupsStore} from './GroupsStore.svelte.js';
import {HiddenEventDevicesStore} from './HiddenEventDevicesStore.svelte.js';
import {HostStore} from './HostStore.svelte.js';
import {InterfacesStore} from './InterfacesStore.svelte.js';
import {MetaStore} from './MetaStore.svelte.js';
import {LinksStore} from './LinksStore.svelte.js';
import {NamesStore} from './NamesStore.svelte.js';
import {NoticesStore} from './NoticesStore.svelte.js';
import {ParamsetStore} from './ParamsetStore.svelte.js';
import {RadioStore} from './RadioStore.svelte.js';
import {RoutersStore} from './RoutersStore.svelte.js';
import {ServiceMessagesStore} from './ServiceMessagesStore.svelte.js';
import {ShellEmbedding} from 'occulite-ui/embedding';
import {SmokeGroupsStore} from './SmokeGroupsStore.svelte.js';
import {TaxonomyStore} from './TaxonomyStore.svelte.js';
import {UnreachStore} from './UnreachStore.svelte.js';
import {isStoreInterface, isStoreTabId, storeTabs, tabsForInterface, type TabId} from './routing.js';
import {RpcLogStore} from './RpcLogStore.svelte.js';

export interface StoresOptions extends AppStoreOptions {
    /** Passed to the events ring buffer; the tests use a small one. */
    readonly eventCapacity?: number | undefined;
    /** The Electron host bridge. Absent in `apps/web`, the addon and every test that has no host. */
    readonly hostBridge?: HostBridge | undefined;
    /** Where to look for `window.__HMM_HOST__` when no bridge is injected. */
    readonly hostScope?: Record<string, unknown> | undefined;
    /** The device metadata of task 9; by default read over the transport's `data.file`. */
    readonly dataSource?: DataSource | undefined;
    /** Task 71: the window whose frame and messages tell whether openccu-lite's shell is around it. */
    readonly shellWindow?: Window | undefined;
}

/**
 * Everything the shell needs, built around one `Transport`.
 *
 * The transport is injected, never imported: a component test builds this with a `MockTransport`
 * and gets the whole app state without a socket, and the Electron renderer builds it with the IPC
 * bridge the preload handed over. There is no module-level singleton anywhere in `lib/stores`.
 */
export class Stores {
    readonly transport: Transport;
    readonly i18n: I18n;
    readonly notices: NoticesStore;
    readonly app: AppStore;
    readonly interfaces: InterfacesStore;
    readonly devices: DevicesStore;
    readonly names: NamesStore;
    readonly links: LinksStore;
    readonly serviceMessages: ServiceMessagesStore;
    /** Issue #26: how often each device went unreachable. */
    readonly unreach: UnreachStore;
    readonly events: EventsStore;
    /** #173: the devices the events tab hides, per connection profile in this browser. */
    readonly eventsHidden: HiddenEventDevicesStore;
    readonly rpcLog: RpcLogStore;
    readonly host: HostStore;
    readonly meta: MetaStore;
    /** D-40, task 25: rooms, functions and the state of the store they come from. */
    readonly taxonomy: TaxonomyStore;
    /** Task 57: the heating groups of openccu-lite, and whether this connection has them. */
    readonly groups: GroupsStore;
    /** Task 58: the HmIP smoke groups (`GROUP_n`) of every visited HmIP interface's detectors. */
    readonly smokeGroups: SmokeGroupsStore;
    readonly paramsets: ParamsetStore;
    readonly radio: RadioStore;
    /** Task 97: the HmIP devices that can route, and whether they do. */
    readonly routers: RoutersStore;
    readonly console: ConsoleStore;
    /** Issue #124: what is staged and not written yet. */
    readonly changeSet: ChangeSetStore;
    /** Task 71: inside openccu-lite's shell, and the shell's theme and language. */
    readonly shell: ShellEmbedding;
    /** #175: ends the effect that follows the shell's language. */
    readonly #offShellLanguage: () => void;
    /** B-42: set once `start()` has selected the first interface. */
    #started = false;
    /** B-107: the unsubscribe of the listener that follows the system's interface list. */
    readonly #offInterfaces: () => void;

    constructor(transport: Transport, options: StoresOptions = {}) {
        this.transport = transport;
        // B-91 (#169): on macOS a blocked local network reads as EHOSTUNREACH; say where to allow it.
        // B-115 (#174): the HmIP server's null-metadata fault names a class, not its broken file.
        // `host` and `i18n` are read when a notice arrives, long after both are set below.
        this.notices = new NoticesStore(transport, {
            hintFor: (message) => {
                if (looksLikeLocalNetworkBlock(this.host.info?.platform, message)) {
                    return this.i18n.t(LOCAL_NETWORK_HINT);
                }
                return looksLikeHmipMetadataFault(message) ? this.i18n.t(HMIP_METADATA_HINT) : undefined;
            },
        });
        this.app = new AppStore(transport, this.notices, options);
        // #175: before the i18n, so that the first paint is in the shell's language already
        this.shell = 'shellWindow' in options ? new ShellEmbedding(options.shellWindow) : new ShellEmbedding();
        this.i18n = new I18n(this.language);
        this.interfaces = new InterfacesStore(transport, this.notices);
        this.devices = new DevicesStore(transport, this.notices);
        this.names = new NamesStore(transport, this.notices);
        this.links = new LinksStore(transport, this.notices);
        this.serviceMessages = new ServiceMessagesStore(transport, this.notices);
        this.unreach = new UnreachStore(transport, this.notices);
        this.events = new EventsStore(transport, this.notices, {
            ...(options.eventCapacity === undefined ? {} : {capacity: options.eventCapacity}),
        });
        this.eventsHidden = new HiddenEventDevicesStore(this.app.storage, () =>
            profileKey(this.app.config?.connection.host ?? ''),
        );
        this.rpcLog = new RpcLogStore(transport, this.notices);
        this.meta = new MetaStore(transport, {
            ...(options.dataSource === undefined ? {} : {source: options.dataSource}),
        });
        this.taxonomy = new TaxonomyStore(transport, this.notices);
        this.groups = new GroupsStore(transport, this.notices);
        this.smokeGroups = new SmokeGroupsStore(transport, this.notices);
        this.paramsets = new ParamsetStore(transport, this.notices);
        this.radio = new RadioStore(transport, this.notices);
        this.routers = new RoutersStore(transport, this.notices, this.devices, {
            storage: this.app.storage,
            profile: () => profileKey(this.app.config?.connection.host ?? ''),
        });
        this.console = new ConsoleStore(transport, this.notices);
        this.changeSet = new ChangeSetStore(transport, this.notices, this.rpcLog);
        // B-107: the interfaces an openccu-lite system offers beside the configured ones
        this.app.offeredInterface = (name) =>
            this.interfaces.known ? this.interfaces.get(name) !== undefined : undefined;
        // B-107: an interface the system no longer offers (an addon removed) is no selection; the
        // listener runs after the interface store's, which has the new states by then
        this.#offInterfaces = transport.on('interfaces.changed', () => {
            const selected = this.app.selectedInterface;
            if (this.#started && !this.app.storeSelected && this.#present(selected) !== selected) {
                void this.selectInterface(this.#present(selected));
            }
        });
        // B-42: the address bar, back and forward switch the interface through the hash; the
        // data of the new interface is loaded as for the picker. Not before `start()` has
        // chosen the first one: that choice loads what it needs itself.
        this.app.onInterfaceRouted((previous) => {
            if (this.#started) {
                void this.#interfaceSelected(isStoreInterface(previous));
            }
        });
        this.host = new HostStore({
            ...(options.hostBridge === undefined ? {} : {bridge: options.hostBridge}),
            ...(options.hostScope === undefined ? {} : {scope: options.hostScope}),
        });
        let followed = this.shellLanguage;
        this.#offShellLanguage = $effect.root(() => {
            $effect(() => {
                const language = this.shellLanguage;
                if (language !== followed) {
                    followed = language;
                    untrack(() => {
                        this.applyLanguage();
                    });
                }
            });
        });
    }

    /**
     * #175: the language of openccu-lite's shell around the page, or `undefined` - outside the shell,
     * in one that sends only its theme, and for a language this UI does not have.
     */
    get shellLanguage(): Language | undefined {
        return UI_LANGUAGES.find((language) => language === this.shell.lang);
    }

    /** The language the page is in: the shell's inside openccu-lite's shell, else the app's own (D-36). */
    get language(): Language {
        return this.shellLanguage ?? this.app.language;
    }

    /** Puts {@link language} into effect: the UI's texts, and the CCU's string tables. */
    applyLanguage(): void {
        this.i18n.language = this.language;
        // The CCU string tables are 3 MB per language and nothing waits for them: a dialog that
        // opens before they arrive shows the CCU's identifiers and re-renders when they do.
        void this.meta.setLanguage(this.language).catch(() => undefined);
    }

    /**
     * The tabs the selected interface offers, in the 2.7 order - or, when the metadata store is the
     * selection, the store's own tabs (rooms and functions on ReGaHSS, the tree on occulited).
     */
    get tabs(): TabId[] {
        if (this.app.storeSelected) {
            return storeTabs(this.taxonomy.state);
        }
        const type = this.interfaces.typeOf(this.app.selectedInterface);
        return tabsForInterface(type, {
            heatingGroups: this.groups.offered,
            // B-107: only an interface the table does not know is asked what it offers
            ...(type === 'custom' && this.interfaces.readable(this.app.selectedInterface)
                ? {methods: this.interfaces.methodsOf(this.app.selectedInterface)}
                : {}),
        });
    }

    /**
     * The friendly name of an address, or `undefined` when nothing names it: the metadata store's (or
     * ReGa's) name, else a heating group's for its group device and channels (task 94).
     */
    readonly knownName = (address: string): string | undefined =>
        this.names.name(address) ?? this.groups.fallbackName(address);

    /** The friendly name of an address, or the address - the Name column of every grid. */
    readonly nameOf = (address: string): string => this.knownName(address) ?? address;

    /**
     * Start-up, in the order 2.x used: configuration first (it decides the interfaces and the
     * language), then names, then whatever the selected interface needs.
     */
    async start(): Promise<void> {
        await this.app.load();
        this.applyLanguage();
        // The host is optional and must never hold up the CCU work, so its failure is swallowed.
        void this.host.load().catch(() => undefined);
        await Promise.all([this.interfaces.load(), this.names.load(), this.rpcLog.load(), this.taxonomy.load()]);
        // Task 57: whether VirtualDevices gets its Groups tab is known only once the store has said
        // what kind of connection this is - and it has to be known before the route below decides
        // whether `#/VirtualDevices/groups` is a tab this interface has. One request on a system
        // with a store, none anywhere else.
        await this.groups.follow(this.taxonomy.state);
        // A bookmark of the store's pages (`#/%23store/rooms`) on a host that has no store, or
        // whose store does not answer: the first interface, as an unknown name in the hash gets.
        const selected =
            this.app.storeSelected && storeTabs(this.taxonomy.state).length === 0
                ? (this.app.configuredInterfaces[0] ?? '')
                : this.app.selectedInterface;
        await this.selectInterface(this.#present(selected));
        this.#started = true;
    }

    /**
     * Switches the interface and loads what the tabs need. A tab the new interface does not offer
     * falls back to Devices, exactly as `initDaemon` did for BidCos-Wired.
     *
     * The metadata store is a selection too (`STORE_INTERFACE`): it loads nothing of the interface
     * stores, opens on its first tab, and hands the interface its tab back on the way out.
     */
    async selectInterface(interfaceName: string): Promise<void> {
        const wasStore = this.app.storeSelected;
        this.app.setInterface(interfaceName);
        await this.#interfaceSelected(wasStore);
    }

    /**
     * B-104: an interface the system does not have is no place to start in. The first configured
     * interface is BidCos-RF, and on an HmIP-only openccu-lite system that one is absent: the app
     * opened on an empty grid of an interface that cannot be read. The first configured interface
     * that is there instead - or the one asked for, when none is.
     */
    #present(interfaceName: string): string {
        if (interfaceName === '' || this.app.storeSelected) {
            return interfaceName;
        }
        const configured = this.app.configuredInterfaces;
        // B-107: a name neither the configuration nor the system has - an addon's interface after its
        // removal, an old bookmark - is no interface either
        const known = configured.includes(interfaceName) || this.app.offeredInterface(interfaceName) !== false;
        if (known && !this.interfaces.isAbsent(interfaceName)) {
            return interfaceName;
        }
        return (
            configured.find((name) => !this.interfaces.isAbsent(name)) ??
            (known ? interfaceName : (configured[0] ?? interfaceName))
        );
    }

    /** What follows a switch of `app.selectedInterface`, by the picker or by the hash (B-42). */
    async #interfaceSelected(wasStore: boolean): Promise<void> {
        const interfaceName = this.app.selectedInterface;
        if (this.app.storeSelected) {
            if (!isStoreTabId(this.app.tab) || !this.tabs.includes(this.app.tab)) {
                this.app.setTab(this.tabs[0] ?? 'metadata');
            }
            return;
        }
        if (wasStore || isStoreTabId(this.app.tab)) {
            this.app.setTab(this.app.interfaceTab);
        }
        if (!this.tabs.includes(this.app.tab)) {
            this.app.setTab('devices');
        }
        if (interfaceName === '') {
            return;
        }
        // B-104: an absent interface is neither read nor retried; its grid shows what the cache has
        const present = !this.interfaces.isAbsent(interfaceName);
        await Promise.all([
            present ? this.devices.ensure(interfaceName) : undefined,
            present ? this.links.ensure(interfaceName) : undefined,
            this.serviceMessages.load(),
            this.events.load(),
        ]);
    }

    /** Reloads everything of the selected interface, ignoring the backend's caches. */
    async refresh(): Promise<void> {
        const interfaceName = this.app.selectedInterface;
        if (interfaceName === '' || this.app.storeSelected) {
            return;
        }
        const present = !this.interfaces.isAbsent(interfaceName);
        await Promise.all([
            present ? this.devices.load(interfaceName, {refresh: true}) : undefined,
            present ? this.links.load(interfaceName) : undefined,
            this.serviceMessages.load(),
            this.interfaces.load(),
        ]);
    }

    dispose(): void {
        this.#offInterfaces();
        this.#offShellLanguage();
        this.shell.dispose();
        this.radio.dispose();
        this.host.dispose();
        this.rpcLog.dispose();
        this.events.dispose();
        this.serviceMessages.dispose();
        this.groups.dispose();
        this.taxonomy.dispose();
        this.names.dispose();
        this.devices.dispose();
        this.interfaces.dispose();
        this.app.dispose();
        this.notices.dispose();
    }
}

export function createStores(transport: Transport, options: StoresOptions = {}): Stores {
    return new Stores(transport, options);
}
