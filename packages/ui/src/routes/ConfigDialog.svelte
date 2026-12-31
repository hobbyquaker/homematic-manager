<script lang="ts">
    import type {
        CallbackAddressInfo,
        CallbackPins,
        ConnectionConfig,
        ConnectionTest,
        LanguageChoice,
        LocalRpcChoice,
        MetaProviderChoice,
        UserDefinedInterface,
    } from '@homematic-manager/core';
    import {
        callbackPinOption,
        DEFAULT_INTERFACES,
        LOCAL_RPC_CHOICES,
        META_PROVIDERS,
        validateUserDefinedInterface,
    } from '@homematic-manager/core';

    import Dialog from 'occulite-ui/components/Dialog';
    import LanguageSwitch from 'occulite-ui/components/LanguageSwitch';
    import MultiSelect from 'occulite-ui/components/MultiSelect';
    import {LANGUAGE_LABELS} from '../lib/i18n/i18n.svelte.js';
    import {getStores} from '../lib/stores/context.js';
    import {isHmipInterface} from '../lib/stores/suppression.js';
    import {LOCAL_NETWORK_HINT, testMayBeLocalNetworkBlock} from '../lib/util/localNetwork.js';
    import {interfaceChoices, removeExtraTick, renameExtraTick} from './extraInterfaceTicks.js';
    import {IDLE_DEFAULT, idleChoices, idleDuration, idleSelectValue} from './idleChoices.js';
    import StickyUnreachQuestion from './StickyUnreachQuestion.svelte';

    interface Props {
        open?: boolean;
    }

    let {open = $bindable(false)}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    /** A working copy: nothing is written until "Save & Restart", exactly as 2.7 behaved. */
    let draft = $state<ConnectionConfig | undefined>(undefined);
    let useAuth = $state(false);
    let clearCaches = $state(false);
    let saving = $state(false);
    let discovering = $state(false);
    /** Task 72: the last *Test connection* and the host it was about; shown while that host stays in the field. */
    let testing = $state(false);
    let tested = $state<ConnectionTest | undefined>(undefined);
    let testedHost = $state('');
    /** Task 72: a pairing was approved in this dialog and its token is in the draft. */
    let paired = $state(false);

    /**
     * #149: "Save & Restart" only does something when there is something to save. The button used
     * to be live on a dialog nobody had touched, so a click that changed nothing looked like a
     * button that did nothing.
     */
    const stored = $derived(stores.app.config?.connection);
    /** Task 35: the ports a `0` stands for in the CCU addon; absent everywhere else. */
    const callbackDefaults = $derived(stores.app.config?.callbackDefaultPorts);
    /**
     * Task 38: the callback fields the host was started with (`HMM_CALLBACK_*`, `--callback-*`).
     * They win over anything saved here, so they are shown read-only with the option that set them;
     * the backend would not save another value over them either.
     */
    const callbackPinned = $derived(stores.app.config?.callbackPinned);

    function pinned(field: keyof CallbackPins): boolean {
        return callbackPinned?.[field] === true;
    }

    function pinHint(field: keyof CallbackPins): string {
        return t('Set at start ({option})', {option: callbackPinOption(field)});
    }

    /**
     * B-70 (D-31): the idle time, on a host that goes idle - the addon, npm, Docker; never
     * Electron, whose window is the session. A time the host was started with is shown read-only.
     */
    const idleHost = $derived(stores.app.config?.idleUnsubscribe);

    function idleTime(ms: number): string {
        if (ms === 0) {
            return t('Never unsubscribe');
        }
        const {unit, count} = idleDuration(ms);
        if (unit === 'hours') {
            return t('{count} hours', {}, count);
        }
        return unit === 'minutes' ? t('{count} minutes', {}, count) : t('{count} seconds', {}, count);
    }

    function setIdle(value: string): void {
        if (!draft) {
            return;
        }
        if (value === IDLE_DEFAULT) {
            delete draft.idleUnsubscribeMs;
        } else {
            draft.idleUnsubscribeMs = Number(value);
        }
    }
    const dirty = $derived(
        clearCaches ||
            draft === undefined ||
            stored === undefined ||
            JSON.stringify($state.snapshot(draft)) !== JSON.stringify(stored) ||
            useAuth !== (stored.auth !== undefined),
    );

    $effect(() => {
        if (open && draft === undefined) {
            stores.app.saveError = '';
            // task 34: an answer belongs to the dialog it was given in, not to the next one
            askAboutExisting = false;
            acknowledgeExisting = false;
            const connection = stores.app.config?.connection;
            draft = connection
                ? structuredClone($state.snapshot(connection))
                : {
                      host: '',
                      interfaces: [...DEFAULT_INTERFACES],
                      autoDetect: true,
                      extraInterfaces: [],
                      tls: false,
                      rega: true,
                      callback: {ip: '', xmlrpcPort: 0, binrpcPort: 0},
                      // The stored *choice*, not the resolved language: a profile that has never
                      // been saved must not turn "the browser decides" into a fixed German (D-36).
                      // Inside openccu-lite's shell nothing is chosen, so nothing is stored (#175).
                      ...(stores.shellLanguage === undefined ? {language: stores.app.languageChoice} : {}),
                      writePaceMs: 250,
                      rpcLogFolder: '',
                  };
            useAuth = draft.auth !== undefined;
            // B-27: a saved row is ticked exactly when the profile says so, and nothing here changes that
            const {extraInterfaces, interfaces} = draft;
            heldTicks = extraInterfaces.map((extra) => interfaces.includes(extra.name));
        }
        if (!open) {
            draft = undefined;
            // task 72: a pairing the user walked away from is withdrawn, and the test is about a
            // draft that is gone
            const running = stores.app.pairing?.state;
            if (running === 'requesting' || running === 'code') {
                void stores.app.cancelPairing();
            }
            tested = undefined;
            testedHost = '';
            paired = false;
        }
    });

    /**
     * B-27 (#135): the extra interfaces are offered as well. The list used to be the built-in names
     * and whatever was ticked already, so an extra interface added here could never be ticked - and
     * the backend connects only what is ticked.
     */
    const interfaceOptions = $derived(
        interfaceChoices(draft?.interfaces ?? [], draft?.extraInterfaces ?? []).map((name) => ({
            value: name,
            label: name,
        })),
    );
    /**
     * Each extra-interface row's tick while its name cannot carry it - empty, or the name of a
     * built-in interface or of another row (see `extraInterfaceTicks.ts`). Not rendered, so not state.
     */
    let heldTicks: boolean[] = [];
    const addressOptions = $derived(stores.app.config?.localAddresses ?? []);

    /**
     * B-53 (#162, #165): the automatic callback address for the host in the field, asked again a
     * moment after the host changes. `askedHost` is plain on purpose: the effect must not run again
     * because an answer arrived.
     */
    let askedHost: string | undefined;
    $effect(() => {
        if (!open || draft === undefined) {
            askedHost = undefined;
            return;
        }
        const host = draft.host.trim();
        if (host === askedHost) {
            return;
        }
        const wait = askedHost === undefined ? 0 : 400;
        const timer = setTimeout(() => {
            askedHost = host;
            void stores.app.loadCallbackAddresses(host);
        }, wait);
        return () => {
            clearTimeout(timer);
        };
    });
    /** The answer, only while it is about the host in the field. */
    const callbackInfo = $derived<CallbackAddressInfo | undefined>(
        stores.app.callbackAddresses !== undefined && stores.app.callbackAddresses.host === draft?.host.trim()
            ? stores.app.callbackAddresses
            : undefined,
    );
    const autoLabel = $derived.by(() => {
        if (callbackInfo === undefined) {
            return t('Automatic');
        }
        const {address, reason} = callbackInfo.auto;
        const why = {
            subnet: t("in the CCU's network"),
            route: t('on the route to the CCU'),
            loopback: t('the CCU is on this machine'),
            first: t('no better match'),
        }[reason];
        return t('Automatic ({address}, {why})', {address, why});
    });
    /** Every address with its marks; the plain list of the configuration where the backend has no answer. */
    const addressChoices = $derived(
        callbackInfo === undefined
            ? addressOptions.map((address) => ({address, label: address}))
            : callbackInfo.addresses.map((entry) => {
                  const marks = [
                      ...(callbackInfo.hostAddress !== undefined && !entry.inSubnet
                          ? [t("not in the CCU's network")]
                          : []),
                      ...(entry.linkLocal === true ? [t('link-local')] : []),
                  ];
                  return {
                      address: entry.address,
                      label: marks.length === 0 ? entry.address : `${entry.address} (${marks.join(', ')})`,
                  };
              }),
    );
    /**
     * B-53: a set address that does not fit - no address of this machine (the backend takes the
     * automatic one instead), or outside the CCU's network and not on the route to it. Nothing is
     * said where the host keeps a set address as it is (task 38) or on the CCU itself.
     */
    const callbackWarning = $derived.by(() => {
        const ip = draft?.callback.ip ?? '';
        if (ip === '' || callbackInfo === undefined || callbackInfo.keepsConfigured === true) {
            return '';
        }
        if (pinned('ip') || draft?.local === true || ip === '127.0.0.1') {
            return '';
        }
        const entry = callbackInfo.addresses.find((candidate) => candidate.address === ip);
        if (entry === undefined) {
            return t('The callback address {address} is not an address of this machine; {auto} is used instead', {
                address: ip,
                auto: callbackInfo.auto.address,
            });
        }
        if (callbackInfo.hostAddress !== undefined && !entry.inSubnet && ip !== callbackInfo.auto.address) {
            return t(
                "The callback address {address} is not in the CCU's network; the CCU may not reach it and send no events",
                {address: ip},
            );
        }
        return '';
    });
    const discovered = $derived(stores.app.config?.discovered ?? []);

    /**
     * Task 23: what the About dialog used to say, as the foot of the one dialog that is about this
     * installation. The version is the API's, which is the only one every host has; the data set is
     * what `data/` was generated from (D-10), and the licence is the project's (D-26). The host's
     * own numbers are there only where there is a host - `apps/web`, the addon and demo mode have
     * no `window.__HMM_HOST__` - and they are what a bug report needs.
     */
    const version = $derived(stores.app.config?.version ?? '');
    const manifest = $derived(stores.meta.manifest);
    const hostInfo = $derived(stores.host.info);
    const dataLine = $derived(
        manifest === undefined
            ? ''
            : `${manifest.sources.map((source) => `${source.name} ${source.version}`).join(', ')} (${manifest.generatedAt.slice(0, 10)})`,
    );
    const hostLine = $derived(
        hostInfo === undefined
            ? ''
            : `Electron ${hostInfo.electron} \u00b7 Chromium ${hostInfo.chrome} \u00b7 Node ${hostInfo.node} \u00b7 ${hostInfo.platform} ${hostInfo.arch}`,
    );

    async function save(): Promise<void> {
        if (!draft) {
            return;
        }
        saving = true;
        const connection = draftConnection();
        // task 34: the answer to the one-time question, only while the switch is still on
        const ok = await stores.app.save(
            connection,
            connection.autoAckStickyUnreach === true && acknowledgeExisting ? {acknowledgeExisting: true} : undefined,
        );
        if (ok && clearCaches) {
            await stores.app.clearCaches();
            clearCaches = false;
        }
        saving = false;
        if (ok) {
            // #175: inside openccu-lite's shell the field is disabled, and the stored choice stays
            if (stores.shellLanguage === undefined) {
                stores.app.setLanguage(connection.language ?? 'auto');
            }
            stores.applyLanguage();
            open = false;
            await stores.start();
        }
    }

    async function discover(): Promise<void> {
        discovering = true;
        await stores.app.discover();
        discovering = false;
    }

    /**
     * B-27 (#135): a row added here is ticked from the start - whoever adds an interface wants it
     * connected. A row has nothing to tick without a name, so the tick is held for it and lands in
     * the interface list with the first character typed. A row loaded from the profile is never
     * ticked by the dialog: its tick is what was saved.
     */
    function addExtra(): void {
        if (!draft) {
            return;
        }
        const extra: UserDefinedInterface = {name: '', host: '', port: 2001, protocol: 'xmlrpc', path: ''};
        draft.extraInterfaces = [...draft.extraInterfaces, extra];
        heldTicks = [...heldTicks, true];
    }

    /** B-27: the tick follows the name, in its place in the list. */
    function renameExtra(index: number, name: string): void {
        const extra = draft?.extraInterfaces[index];
        if (!draft || !extra || extra.name === name) {
            return;
        }
        const next = renameExtraTick(
            draft.interfaces,
            draft.extraInterfaces,
            index,
            extra.name,
            name,
            heldTicks[index] ?? false,
        );
        heldTicks[index] = next.ticked;
        draft.extraInterfaces[index] = {...extra, name};
        draft.interfaces = next.interfaces;
    }

    function removeExtra(index: number): void {
        if (!draft) {
            return;
        }
        draft.interfaces = removeExtraTick(draft.interfaces, draft.extraInterfaces, index);
        draft.extraInterfaces = draft.extraInterfaces.filter((_entry, at) => at !== index);
        heldTicks = heldTicks.filter((_tick, at) => at !== index);
    }

    /**
     * Task 34 (#147, D-42): the STICKY_UNREACH messages in the list that switching the
     * auto-acknowledge on would leave there for good - HmIP's left out, because nothing is
     * acknowledged on HmIP. The backend applies the same rule to `acknowledgeExisting`.
     */
    const stickyCount = $derived(
        stores.serviceMessages.messages.filter(
            (message) =>
                message.datapoint === 'STICKY_UNREACH' &&
                message.value !== false &&
                !isHmipInterface(message.interfaceName, stores.interfaces.typeOf(message.interfaceName)),
        ).length,
    );
    /** The one-time question is open. */
    let askAboutExisting = $state(false);
    /** The answer was "acknowledge them": sent with the save, forgotten when the switch goes off. */
    let acknowledgeExisting = $state(false);
    /**
     * What the draft said before the click that opened the question - `undefined` included, since
     * a profile that never stored the option has no key, and putting back an explicit `false`
     * would make an untouched dialog look changed (#149's dirty check).
     */
    let autoAckBeforeQuestion: boolean | undefined;

    /**
     * #26: the auto-acknowledge switch, guarded the way every other draft field is.
     *
     * Task 34: switched on while the stored option is off and such messages are listed, it asks
     * first. The draft is on while the question is open, so the box shows what was clicked, and a
     * question closed without an answer puts it back. Nothing is written here either way - the
     * answer travels with "Save & Restart".
     */
    function setAutoAck(value: boolean): void {
        if (!draft) {
            return;
        }
        const before = draft.autoAckStickyUnreach;
        draft.autoAckStickyUnreach = value;
        acknowledgeExisting = false;
        if (value && stored?.autoAckStickyUnreach !== true && stickyCount > 0) {
            autoAckBeforeQuestion = before;
            askAboutExisting = true;
        }
    }

    function cancelAutoAck(): void {
        if (draft) {
            if (autoAckBeforeQuestion === undefined) {
                delete draft.autoAckStickyUnreach;
            } else {
                draft.autoAckStickyUnreach = autoAckBeforeQuestion;
            }
        }
        acknowledgeExisting = false;
    }

    /**
     * B-62: ReGa is off because the connected system has no ReGaHSS (it is an openccu-lite), which
     * the backend reports as the state's reason. Only while the draft still names that host: a
     * user typing another address is configuring another system.
     */
    const regaOffByHost = $derived(
        stores.interfaces.rega?.reason === 'openccu-lite' &&
            draft !== undefined &&
            draft.host.trim() === (stored?.host ?? '').trim(),
    );

    /**
     * Task 72: the host is an openccu-lite system reached from off it - the last test said so, or the
     * running connection goes through its lite-rpc and the host is unchanged. Nothing calls back
     * then, so the callback fields mean nothing, and the token is what pairing gives.
     */
    const liteHost = $derived.by(() => {
        if (draft === undefined) {
            return false;
        }
        if (draft.local === true) {
            // task 107: on the system itself, lite-rpc is the default where the system minted the addon's token
            return localChoice && (draft.localRpc ?? 'lite') === 'lite';
        }
        const host = draft.host.trim();
        if (host === '') {
            return false;
        }
        if (tested !== undefined && testedHost === host) {
            return tested.kind === 'openccu-lite';
        }
        return stores.interfaces.states.some((state) => state.lite === true) && host === (stored?.host ?? '').trim();
    });
    /**
     * Task 107: the addon runs on an openccu-lite system that minted its API token, so the way to
     * the interfaces is the user's choice - lite-rpc (the default) or the direct connection.
     */
    const localChoice = $derived(draft?.local === true && stores.app.config?.liteSystem === true);
    const localRpcLabels: Record<LocalRpcChoice, () => string> = {
        lite: () => t('Through the system (lite-rpc, the default)'),
        direct: () => t('Directly, with callbacks (XML-RPC/BIN-RPC)'),
    };
    function setLocalRpc(value: string): void {
        if (draft !== undefined && LOCAL_RPC_CHOICES.some((choice) => choice === value)) {
            draft.localRpc = value as LocalRpcChoice;
        }
    }
    /** Task 72: the test's answer in one line, while it is about the host in the field. */
    const testLine = $derived.by(() => {
        if (draft === undefined || tested === undefined || testedHost !== draft.host.trim()) {
            return '';
        }
        if (tested.kind === 'unreachable') {
            if (tested.reason === 'certificate' && tested.certificate !== undefined) {
                return t('The certificate of {url} is not trusted ({code}); it can be trusted under Names and rooms', {
                    url: tested.certificate.url,
                    code: tested.certificate.code,
                });
            }
            const nothing = t('Nothing answers at {url} ({reason})', {
                url: tested.url,
                reason: tested.reason ?? 'error',
            });
            // B-91 (#169): on macOS a timeout may be the Local Network permission that was never given
            return testMayBeLocalNetworkBlock(hostInfo?.platform, tested.reason)
                ? `${nothing}. ${t(LOCAL_NETWORK_HINT)}`
                : nothing;
        }
        if (tested.kind === 'ccu') {
            return t('A CCU or OpenCCU at {url}: XML-RPC with callbacks', {url: tested.url});
        }
        const token = {
            none: () => t('no API token: pair the application with the system'),
            refused: () => t('the API token is refused'),
            'names-only': () => t('the API token reads names only: pair for devices and values'),
            full: () => t('the API token is accepted'),
        }[tested.token?.state ?? 'none']();
        return `${t('openccu-lite ({implementation}) at {url}: lite-rpc, no callbacks', {
            implementation: tested.implementation ?? 'occulited',
            url: tested.url,
        })} \u00b7 ${token}`;
    });
    const pairing = $derived(stores.app.pairing);
    /** Task 72: an approval lands in the draft once - the token, and the certificate the code was bound to. */
    $effect(() => {
        if (pairing?.state === 'approved' && draft !== undefined) {
            draft.metaToken = pairing.token;
            if (pairing.fingerprint256 !== '') {
                trust('certificates', pairing.fingerprint256);
            }
            paired = true;
            stores.app.pairing = undefined;
        }
    });

    /** Task 72: the draft as `config.set` would get it - what the test and the pairing are about too. */
    function draftConnection(): ConnectionConfig {
        const connection: ConnectionConfig = {
            ...structuredClone($state.snapshot(draft as ConnectionConfig)),
            ...(useAuth && draft?.auth ? {auth: {...draft.auth}} : {}),
        };
        if (!useAuth) {
            delete (connection as {auth?: unknown}).auth;
        }
        return connection;
    }

    async function testConnection(): Promise<void> {
        if (!draft) {
            return;
        }
        testing = true;
        const host = draft.host.trim();
        const found = await stores.app.testConnection(draftConnection());
        tested = found;
        testedHost = host;
        testing = false;
    }

    async function pair(): Promise<void> {
        if (!draft) {
            return;
        }
        paired = false;
        await stores.app.pair(draftConnection());
    }

    /** #54: the same for the ReGa inbox, which only means anything while ReGa is on (D-2). */
    function setAutoConfirmInbox(value: boolean): void {
        if (draft) {
            draft.autoConfirmRegaInbox = value;
        }
    }

    /**
     * D-40, task 25: the store of names, rooms and functions. The choice is one of core's
     * `META_PROVIDERS`; the token is a credential like the CCU password and is written as typed.
     */
    const metaProviderLabels: Record<MetaProviderChoice, () => string> = {
        auto: () => t('Automatic'),
        local: () => t('This profile'),
        // the programs, not the products around them (the maintainer, 2026-09-10)
        occulite: () => 'occulited',
        rega: () => 'ReGaHSS',
    };
    const metaState = $derived(stores.taxonomy.state);
    const metaStateLine = $derived.by(() => {
        if (metaState === undefined) {
            return t('No store connected');
        }
        const parts = [
            metaProviderLabels[metaState.provider](),
            metaState.reachable ? t('Reachable') : t('Unreachable'),
            metaState.reachable ? (metaState.writable ? t('Writable') : t('Read-only')) : undefined,
            t('revision {revision}, {count} objects', {revision: metaState.revision, count: metaState.objects}),
            metaState.implementation,
            metaState.error,
        ];
        return parts.filter((part): part is string => part !== undefined && part !== '').join(' · ');
    });

    /**
     * B-67: the system redirected to `https://` and presented a certificate nothing trusts. Until
     * the profile trusts it (or its CA) whether this is an openccu-lite system is not known; the
     * choice goes into the draft and takes effect with "Save & Restart", like every other setting.
     */
    const certificateProblem = $derived(
        metaState?.certificate ??
            (tested !== undefined && testedHost === (draft?.host.trim() ?? '') ? tested.certificate : undefined),
    );
    const trustedCount = $derived(
        (draft?.systemTrust?.certificates?.length ?? 0) + (draft?.systemTrust?.cas?.length ?? 0),
    );

    function trust(kind: 'certificates' | 'cas', value: string): void {
        if (!draft) {
            return;
        }
        const current = draft.systemTrust ?? {};
        const list = current[kind] ?? [];
        if (!list.includes(value)) {
            draft.systemTrust = {...current, [kind]: [...list, value]};
        }
    }

    function trusts(kind: 'certificates' | 'cas', value: string): boolean {
        return draft?.systemTrust?.[kind]?.includes(value) === true;
    }

    function forgetTrust(): void {
        if (draft) {
            delete draft.systemTrust;
        }
    }

    function setMetaProvider(value: string): void {
        if (draft && META_PROVIDERS.some((choice) => choice === value)) {
            draft.metaProvider = value as MetaProviderChoice;
        }
    }

    function setMetaToken(value: string): void {
        if (draft) {
            draft.metaToken = value;
        }
    }

    /** D-36: `auto` is a value the profile stores, not the absence of one. */
    function setDraftLanguage(choice: LanguageChoice): void {
        if (draft) {
            draft.language = choice;
        }
    }

    function setAuthField(field: 'user' | 'password', value: string): void {
        if (!draft) {
            return;
        }
        const auth = draft.auth ?? {user: '', password: ''};
        draft.auth = {...auth, [field]: value};
    }
</script>

<!--
    The 2.7 settings dialog, plus what the rebuild made explicit: the interface list (#135, D-13),
    the ReGa switch (D-2) and the two callback ports. "Show unhandled exceptions" and "Hide name
    columns" are gone - unhandled errors are reported by the host (task 11) and the name column is
    a per-grid setting now.

    Task 23, the maintainer on beta.1: it read as one undifferentiated list of eighteen rows, so it
    is five titled sections now, each one a two-column form grid with its labels right-aligned
    against its fields, help under a field rather than beside it, and a width per field type. The
    sections stand in two columns because five of them in one column are taller than a 800 px
    window, and a settings dialog the user has to scroll - or navigate - is what was wrong with it
    in the first place. Only the two things that are lists span the full width: the user-defined
    interfaces and the info line that took the About dialog's place.
-->
<Dialog bind:open title={t('Settings')} width="960px" testId="config-dialog">
    {#if draft}
        <div class="hmm-config">
            <div class="hmm-config-columns">
                <div class="hmm-config-column">
                    <section class="hmm-config-section">
                        <h3 class="hmm-config-title">{t('Connection')}</h3>
                        <div class="hmm-config-grid">
                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('CCU Address')}</span>
                                <span class="hmm-config-field">
                                    <input
                                        class="hmm-input hmm-config-wide"
                                        bind:value={draft.host}
                                        data-testid="config-host"
                                    />
                                    <small class="hmm-config-help">{t('Host name or address of the CCU')}</small>
                                    <!-- task 72: what the footer's "Test connection" found at that host -->
                                    {#if testLine !== ''}
                                        <small
                                            class={tested?.reachable === false || tested?.reason === 'certificate'
                                                ? 'hmm-config-warning'
                                                : 'hmm-config-help'}
                                            data-testid="config-test-result">{testLine}</small
                                        >
                                    {/if}
                                </span>
                            </label>

                            <div class="hmm-config-row">
                                <span class="hmm-config-label">{t('Discovered CCUs')}</span>
                                <span class="hmm-config-field">
                                    <span class="hmm-config-inline">
                                        <select
                                            class="hmm-select hmm-config-wide"
                                            aria-label={t('Discovered CCUs')}
                                            disabled={discovered.length === 0}
                                            data-testid="config-discovered"
                                            onchange={(event) => {
                                                if (draft && event.currentTarget.value !== '') {
                                                    draft.host = event.currentTarget.value;
                                                }
                                            }}
                                        >
                                            <option value="">{discovering ? t('Searching...') : t('Select')}</option>
                                            {#each discovered as ccu (ccu.address)}
                                                <option value={ccu.address}
                                                    >{ccu.address} {ccu.serial ?? ''} {ccu.firmware ?? ''}</option
                                                >
                                            {/each}
                                        </select>
                                        <!--
                                            UDP discovery on 43439, on demand. 2.x ran it once at
                                            start-up and never again, so a CCU that booted
                                            afterwards never appeared in the list.
                                        -->
                                        <button
                                            type="button"
                                            class="hmm-button"
                                            disabled={discovering}
                                            data-testid="config-discover"
                                            onclick={() => void discover()}>{t('Discover')}</button
                                        >
                                    </span>
                                    <small class="hmm-config-help">{t('Searches the network for CCUs over UDP')}</small>
                                </span>
                            </div>

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Use TLS')}</span>
                                <span class="hmm-config-field">
                                    <input type="checkbox" bind:checked={draft.tls} />
                                    <small class="hmm-config-help">{t('The encrypted ports of the CCU')}</small>
                                </span>
                            </label>

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Use Auth')}</span>
                                <span class="hmm-config-field">
                                    <input type="checkbox" bind:checked={useAuth} />
                                </span>
                            </label>

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Auth User')}</span>
                                <span class="hmm-config-field">
                                    <input
                                        class="hmm-input hmm-config-wide"
                                        disabled={!useAuth}
                                        value={draft.auth?.user ?? ''}
                                        oninput={(event) => setAuthField('user', event.currentTarget.value)}
                                    />
                                </span>
                            </label>

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Auth Pass')}</span>
                                <span class="hmm-config-field">
                                    <input
                                        class="hmm-input hmm-config-wide"
                                        type="password"
                                        disabled={!useAuth}
                                        value={draft.auth?.password ?? ''}
                                        oninput={(event) => setAuthField('password', event.currentTarget.value)}
                                    />
                                </span>
                            </label>
                        </div>
                    </section>

                    {#if localChoice}
                        <!-- task 107: on the system itself the interfaces go through lite-rpc unless the user wants the callbacks -->
                        <section class="hmm-config-section">
                            <h3 class="hmm-config-title">{t('Interfaces on openccu-lite')}</h3>
                            <div class="hmm-config-grid">
                                <label class="hmm-config-row">
                                    <span class="hmm-config-label">{t('Connection')}</span>
                                    <span class="hmm-config-field">
                                        <select
                                            class="hmm-select hmm-config-wide"
                                            value={draft.localRpc ?? 'lite'}
                                            data-testid="config-local-rpc"
                                            onchange={(event) => setLocalRpc(event.currentTarget.value)}
                                        >
                                            {#each LOCAL_RPC_CHOICES as choice (choice)}
                                                <option value={choice}>{localRpcLabels[choice]()}</option>
                                            {/each}
                                        </select>
                                        <small class="hmm-config-help"
                                            >{t(
                                                "lite-rpc: one subscriber at the interface processes for every program, the events replayed after a break, the addon's own token. Directly: the CCU way, for what lite-rpc does not carry (CUxD).",
                                            )}</small
                                        >
                                    </span>
                                </label>
                            </div>
                        </section>
                    {/if}

                    <section class="hmm-config-section">
                        <h3 class="hmm-config-title">{t('Callback')}</h3>
                        {#if liteHost}
                            <!-- task 72: an openccu-lite system reached from off it never calls back; task 107: nor on the system over lite-rpc -->
                            <small class="hmm-config-help" data-testid="config-callback-lite"
                                >{draft.local === true
                                    ? t(
                                          "None: the interfaces are reached through this system's lite-rpc; the events come from its stream.",
                                      )
                                    : t(
                                          'None: an openccu-lite system does not call a remote client back; the events come from its stream.',
                                      )}</small
                            >
                        {:else}
                            <div class="hmm-config-grid">
                                <label class="hmm-config-row">
                                    <span class="hmm-config-label">{t('Homematic Manager Address')}</span>
                                    <span class="hmm-config-field">
                                        <select
                                            class="hmm-select hmm-config-wide"
                                            bind:value={draft.callback.ip}
                                            disabled={pinned('ip')}
                                            title={t(
                                                "Automatic takes this machine's address in the CCU's network, else the one on the route to the CCU",
                                            )}
                                            data-testid="config-callback-ip"
                                        >
                                            <!-- B-53: the automatic choice first, then every address with its marks -->
                                            <option value="" data-testid="config-callback-ip-auto">{autoLabel}</option>
                                            {#each addressChoices as choice (choice.address)}
                                                <option value={choice.address}>{choice.label}</option>
                                            {/each}
                                            <!--
                                            Task 38: an address that is not one of this machine's - the
                                            Docker host's, seen from a container - is still what is set,
                                            so it is shown rather than an empty "Select".
                                        -->
                                            {#if draft.callback.ip !== '' && !addressChoices.some((choice) => choice.address === draft?.callback.ip)}
                                                <option value={draft.callback.ip}>{draft.callback.ip}</option>
                                            {/if}
                                        </select>
                                        <small class="hmm-config-help" data-testid="config-callback-ip-hint"
                                            >{pinned('ip')
                                                ? pinHint('ip')
                                                : t('The address the interface processes call back to')}</small
                                        >
                                        {#if callbackWarning !== ''}
                                            <span
                                                class="hmm-config-warning"
                                                role="alert"
                                                data-testid="config-callback-ip-warning"
                                            >
                                                <span>{callbackWarning}</span>
                                                <button
                                                    type="button"
                                                    class="hmm-button"
                                                    data-testid="config-callback-ip-use-auto"
                                                    onclick={() => {
                                                        if (draft) {
                                                            draft.callback.ip = '';
                                                        }
                                                    }}>{t('Use automatic')}</button
                                                >
                                            </span>
                                        {/if}
                                    </span>
                                </label>

                                <label class="hmm-config-row">
                                    <span class="hmm-config-label">{t('Callback XML-RPC port')}</span>
                                    <span class="hmm-config-field">
                                        <input
                                            class="hmm-input hmm-config-narrow"
                                            type="number"
                                            min="0"
                                            bind:value={draft.callback.xmlrpcPort}
                                            disabled={pinned('xmlrpcPort')}
                                            data-testid="config-callback-xmlrpc-port"
                                        />
                                        <small class="hmm-config-help" data-testid="config-callback-xmlrpc-port-hint"
                                            >{pinned('xmlrpcPort')
                                                ? pinHint('xmlrpcPort')
                                                : callbackDefaults && callbackDefaults.xmlrpc !== 0
                                                  ? t('0 uses port {port}, or a free one when it is taken', {
                                                        port: String(callbackDefaults.xmlrpc),
                                                    })
                                                  : t('0 picks a free port')}</small
                                        >
                                    </span>
                                </label>

                                <label class="hmm-config-row">
                                    <span class="hmm-config-label">{t('Callback BIN-RPC port')}</span>
                                    <span class="hmm-config-field">
                                        <input
                                            class="hmm-input hmm-config-narrow"
                                            type="number"
                                            min="0"
                                            bind:value={draft.callback.binrpcPort}
                                            disabled={pinned('binrpcPort')}
                                            data-testid="config-callback-binrpc-port"
                                        />
                                        <small class="hmm-config-help" data-testid="config-callback-binrpc-port-hint"
                                            >{pinned('binrpcPort')
                                                ? pinHint('binrpcPort')
                                                : callbackDefaults && callbackDefaults.binrpc !== 0
                                                  ? t('0 uses port {port}, or a free one when it is taken', {
                                                        port: String(callbackDefaults.binrpc),
                                                    })
                                                  : t('0 picks a free port')}</small
                                        >
                                    </span>
                                </label>
                            </div>
                        {/if}
                    </section>

                    <!--
                        D-40, task 25: where names, rooms and functions are kept. `auto` probes
                        the configured host for openccu-lite's metadata API once per connect and
                        keeps everything in this profile otherwise; the token is only needed off
                        the box. The state line is the same one the header's indicator carries.
                    -->
                    <section class="hmm-config-section" data-testid="config-meta">
                        <h3 class="hmm-config-title">{t('Names and rooms')}</h3>
                        <div class="hmm-config-grid">
                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Store')}</span>
                                <span class="hmm-config-field">
                                    <select
                                        class="hmm-select"
                                        value={draft.metaProvider ?? 'auto'}
                                        data-testid="config-meta-provider"
                                        onchange={(event) => setMetaProvider(event.currentTarget.value)}
                                    >
                                        {#each META_PROVIDERS as choice (choice)}
                                            <option value={choice}>{metaProviderLabels[choice]()}</option>
                                        {/each}
                                    </select>
                                    <!-- the state of the store that is in use now, which the header's indicator carries too -->
                                    <small class="hmm-config-help" data-testid="config-meta-state"
                                        >{metaStateLine}</small
                                    >
                                </span>
                            </label>

                            {#if certificateProblem !== undefined}
                                <!-- B-67: what the system presented, and the two ways to trust it -->
                                <div class="hmm-config-row" data-testid="config-certificate">
                                    <span class="hmm-config-label">{t('Certificate')}</span>
                                    <span class="hmm-config-field">
                                        <small class="hmm-config-warning" data-testid="config-certificate-problem"
                                            >{t(
                                                'The certificate of {url} is not trusted ({code}). Until it is, whether this is an openccu-lite system is not known.',
                                                {url: certificateProblem.url, code: certificateProblem.code},
                                            )}</small
                                        >
                                        <small
                                            class="hmm-config-help hmm-config-certificate"
                                            data-testid="config-certificate-details"
                                            >{t('{subject}, issued by {issuer}, valid until {validTo}', {
                                                subject: certificateProblem.certificate.subject,
                                                issuer: certificateProblem.certificate.issuer,
                                                validTo: certificateProblem.certificate.validTo,
                                            })}{certificateProblem.certificate.altNames === undefined
                                                ? ''
                                                : ` \u00b7 ${certificateProblem.certificate.altNames}`} \u00b7 SHA-256
                                            {certificateProblem.certificate.fingerprint256}</small
                                        >
                                        <span class="hmm-config-buttons">
                                            <button
                                                type="button"
                                                class="hmm-button"
                                                data-testid="config-trust-certificate"
                                                disabled={trusts(
                                                    'certificates',
                                                    certificateProblem.certificate.fingerprint256,
                                                )}
                                                onclick={() =>
                                                    trust(
                                                        'certificates',
                                                        certificateProblem.certificate.fingerprint256,
                                                    )}>{t('Trust this certificate')}</button
                                            >
                                            {#if certificateProblem.ca !== undefined}
                                                {@const ca = certificateProblem.ca}
                                                <button
                                                    type="button"
                                                    class="hmm-button"
                                                    data-testid="config-trust-ca"
                                                    disabled={trusts('cas', ca.pem)}
                                                    onclick={() => trust('cas', ca.pem)}
                                                    >{t('Trust the CA {name}', {name: ca.subject})}</button
                                                >
                                            {/if}
                                        </span>
                                        <small class="hmm-config-help"
                                            >{t(
                                                'A trusted certificate holds whatever name the system is reached by, until it is renewed; a trusted CA also covers its renewals, but the name must match the certificate.',
                                            )}</small
                                        >
                                    </span>
                                </div>
                            {/if}
                            {#if trustedCount > 0}
                                <div class="hmm-config-row" data-testid="config-trusted">
                                    <span class="hmm-config-label">{t('Trusted certificates')}</span>
                                    <span class="hmm-config-field">
                                        <small class="hmm-config-help" data-testid="config-trusted-count"
                                            >{t(
                                                '{count} certificates or CAs of the system are trusted',
                                                {},
                                                trustedCount,
                                            )}</small
                                        >
                                        <button
                                            type="button"
                                            class="hmm-button"
                                            data-testid="config-forget-trust"
                                            onclick={forgetTrust}>{t('Forget them')}</button
                                        >
                                    </span>
                                </div>
                            {/if}

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('API token')}</span>
                                <span class="hmm-config-field">
                                    <span class="hmm-config-inline">
                                        <input
                                            class="hmm-input hmm-config-wide"
                                            type="password"
                                            autocomplete="off"
                                            value={draft.metaToken ?? ''}
                                            data-testid="config-meta-token"
                                            oninput={(event) => setMetaToken(event.currentTarget.value)}
                                        />
                                        {#if draft.local !== true}
                                            <!--
                                                task 72 (openccu-lite task 219): the token by pairing. The code is
                                                shown here and on the system's Status page; an administrator
                                                approves it there, and the token lands in the field. Not on the
                                                system itself, where the addon has its own credential.
                                            -->
                                            <span class="hmm-config-buttons" data-testid="config-pairing">
                                                {#if pairing?.state === 'requesting' || pairing?.state === 'code'}
                                                    <button
                                                        type="button"
                                                        class="hmm-button"
                                                        data-testid="config-pairing-cancel"
                                                        onclick={() => void stores.app.cancelPairing()}
                                                        >{t('Cancel')}</button
                                                    >
                                                {:else}
                                                    <button
                                                        type="button"
                                                        class="hmm-button"
                                                        disabled={draft.host.trim() === ''}
                                                        title={t(
                                                            'Asks an openccu-lite system for an API token: a code appears here and on its Status page, where an administrator approves it. The token replaces the one above, and the certificate is trusted from then on.',
                                                        )}
                                                        data-testid="config-pair"
                                                        onclick={() => void pair()}>{t('Pair')}</button
                                                    >
                                                {/if}
                                            </span>
                                        {/if}
                                    </span>
                                    <small class="hmm-config-help"
                                        >{liteHost && draft.local !== true
                                            ? t("From the pairing, or the system's API tokens page")
                                            : t('Only needed off the box')}</small
                                    >
                                    {#if draft.local !== true}
                                        {#if pairing?.state === 'code'}
                                            <span class="hmm-config-code" data-testid="config-pairing-code"
                                                >{pairing.code}</span
                                            >
                                            <small class="hmm-config-help"
                                                >{t(
                                                    "Approve it on the system's Status page: the same code is shown there.",
                                                )}</small
                                            >
                                        {:else if pairing?.state === 'requesting'}
                                            <small class="hmm-config-help" data-testid="config-pairing-requesting"
                                                >{t('Asking the system…')}</small
                                            >
                                        {:else if paired}
                                            <small class="hmm-config-note" data-testid="config-pairing-done"
                                                >{t('Paired: the token is in the field above. Save to connect.')}</small
                                            >
                                        {:else if pairing?.state === 'failed'}
                                            <small class="hmm-config-warning" data-testid="config-pairing-failed"
                                                >{pairing.message}</small
                                            >
                                        {/if}
                                    {/if}
                                </span>
                            </label>
                        </div>
                    </section>
                </div>

                <div class="hmm-config-column">
                    <section class="hmm-config-section">
                        <h3 class="hmm-config-title">{t('Interfaces')}</h3>
                        <div class="hmm-config-grid">
                            <div class="hmm-config-row">
                                <span class="hmm-config-label">{t('Configured interfaces')}</span>
                                <span class="hmm-config-field">
                                    <MultiSelect
                                        options={interfaceOptions}
                                        bind:selected={draft.interfaces}
                                        label={t('Interfaces')}
                                        filterLabel={t('Filter')}
                                        checkAllLabel={t('Check all')}
                                        uncheckAllLabel={t('Uncheck all')}
                                        summary={(selected) => selected.join(', ')}
                                        placeholder={t('Select')}
                                    />
                                    <small class="hmm-config-help" data-testid="config-interfaces-hint"
                                        >{t('An extra interface is connected once it is ticked here')}</small
                                    >
                                    {#if liteHost}
                                        <!-- B-107: lite-rpc follows the system's own interface list -->
                                        <small class="hmm-config-help" data-testid="config-interfaces-lite"
                                            >{t(
                                                'On openccu-lite every interface the system offers is connected, those of addons too; this list is for a CCU',
                                            )}</small
                                        >
                                    {/if}
                                </span>
                            </div>

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Detect interfaces')}</span>
                                <span class="hmm-config-field">
                                    <input type="checkbox" bind:checked={draft.autoDetect} />
                                    <small class="hmm-config-help"
                                        >{t('Probes the known ports in the background')}</small
                                    >
                                </span>
                            </label>
                        </div>
                        <!--
                            No protocol choice: off the CCU every interface is XML-RPC through
                            lighttpd, BIN-RPC exists on the CCU's loopback only (D-28). `local`, the
                            contract flag for that, is deliberately not here: the addon sets it for
                            its own environment and a desktop user toggling it would just break
                            their connection.
                        -->
                    </section>

                    <section class="hmm-config-section">
                        <h3 class="hmm-config-title">ReGa</h3>
                        <div class="hmm-config-grid">
                            <!--
                                B-62: on an openccu-lite system there is no ReGaHSS, and the backend
                                keeps ReGa off whatever the profile says. The switch is greyed out
                                with that reason rather than hidden (D-2's pattern, as #54's row
                                below), and the profile's own value is left alone: the same profile
                                moved to a CCU has ReGa again.
                            -->
                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Use ReGa')}</span>
                                <span class="hmm-config-field">
                                    {#if regaOffByHost}
                                        <input type="checkbox" disabled checked={false} data-testid="config-rega" />
                                        <small class="hmm-config-help"
                                            >{t('Switched off: the system has no ReGaHSS')}</small
                                        >
                                    {:else}
                                        <input type="checkbox" bind:checked={draft.rega} data-testid="config-rega" />
                                        <small class="hmm-config-help">{t('ReGa supplies the friendly names')}</small>
                                    {/if}
                                </span>
                            </label>

                            <!--
                                Issue #54. Greyed out without ReGa rather than hidden: a user who
                                wonders where the option went should see that it is the ReGa switch
                                above that turns it off (D-2). Not shown at all where the system has
                                no ReGa (B-62): there is no inbox there, a paired device is simply there.
                            -->
                            {#if !regaOffByHost}
                                <label class="hmm-config-row">
                                    <span class="hmm-config-label">{t('Confirm the ReGa inbox automatically')}</span>
                                    <span class="hmm-config-field">
                                        <input
                                            type="checkbox"
                                            disabled={!draft.rega}
                                            checked={draft.autoConfirmRegaInbox === true}
                                            data-testid="config-auto-confirm-inbox"
                                            onchange={(event) => setAutoConfirmInbox(event.currentTarget.checked)}
                                        />
                                        <small class="hmm-config-help">{t('Only possible with ReGa')}</small>
                                    </span>
                                </label>
                            {/if}
                        </div>
                    </section>

                    <section class="hmm-config-section">
                        <h3 class="hmm-config-title">{t('Behaviour')}</h3>
                        <div class="hmm-config-grid">
                            <!--
                                D-36, task 22: the switch left the header and is one of the settings
                                now. The first entry is the default - the browser's own order with
                                English behind it - and a choice made here is stored in the profile
                                and wins over the browser.
                            -->
                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Language')}</span>
                                <span class="hmm-config-field">
                                    {#if stores.shellLanguage !== undefined}
                                        <!-- #175: inside openccu-lite's shell the page follows the system -->
                                        <select
                                            class="hmm-select hmm-language"
                                            aria-label={t('Language')}
                                            data-testid="config-language"
                                            disabled
                                        >
                                            <option>{LANGUAGE_LABELS[stores.shellLanguage]}</option>
                                        </select>
                                        <small class="hmm-config-help" data-testid="config-language-system"
                                            >{t("The system's language applies here")}</small
                                        >
                                    {:else}
                                        <LanguageSwitch
                                            language={draft.language ?? 'auto'}
                                            label={t('Language')}
                                            autoLabel={t('Browser language')}
                                            testId="config-language"
                                            onchange={setDraftLanguage}
                                        />
                                    {/if}
                                </span>
                            </label>

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('RPC Delay (ms)')}</span>
                                <span class="hmm-config-field">
                                    <input
                                        class="hmm-input hmm-config-narrow"
                                        type="number"
                                        min="0"
                                        bind:value={draft.writePaceMs}
                                    />
                                    <small class="hmm-config-help">{t('Shortest pause between two writes')}</small>
                                </span>
                            </label>

                            <!--
                                Issue #26. Off by default and never on by accident: acknowledging is
                                a write to the device, and the list of what was unreachable is what
                                a user watching it would lose. The unreach counter in the Funk tab
                                is what keeps that information either way.
                            -->
                            <label class="hmm-config-row">
                                <span class="hmm-config-label"
                                    >{t('Acknowledge STICKY_UNREACH automatically as they occur')}</span
                                >
                                <span class="hmm-config-field">
                                    <input
                                        type="checkbox"
                                        checked={draft.autoAckStickyUnreach === true}
                                        data-testid="config-auto-ack-unreach"
                                        onchange={(event) => setAutoAck(event.currentTarget.checked)}
                                    />
                                    <small class="hmm-config-help"
                                        >{t(
                                            'Acknowledging is a write to the device. Switching this on asks once about the messages already in the list.',
                                        )}</small
                                    >
                                    {#if acknowledgeExisting && draft.autoAckStickyUnreach === true}
                                        <!-- task 34: the answer to the question, until it is saved -->
                                        <small class="hmm-config-note" data-testid="config-auto-ack-existing-note"
                                            >{t(
                                                '{count} messages in the list are acknowledged when this is saved',
                                                {},
                                                stickyCount,
                                            )}</small
                                        >
                                    {/if}
                                </span>
                            </label>

                            {#if idleHost !== undefined}
                                <label class="hmm-config-row">
                                    <span class="hmm-config-label">{t('Unsubscribe when idle')}</span>
                                    <span class="hmm-config-field">
                                        {#if idleHost.pinnedMs !== undefined}
                                            <select class="hmm-select" disabled data-testid="config-idle">
                                                <option>{idleTime(idleHost.pinnedMs)}</option>
                                            </select>
                                            <small class="hmm-config-help" data-testid="config-idle-pinned"
                                                >{t('Set at start ({option})', {
                                                    option: 'HMM_IDLE_UNSUBSCRIBE / --idle-unsubscribe',
                                                })}</small
                                            >
                                        {:else}
                                            <select
                                                class="hmm-select"
                                                value={idleSelectValue(draft.idleUnsubscribeMs, idleHost.defaultMs)}
                                                data-testid="config-idle"
                                                onchange={(event) => setIdle(event.currentTarget.value)}
                                            >
                                                <option value={IDLE_DEFAULT}
                                                    >{t('Default ({time})', {
                                                        time: idleTime(idleHost.defaultMs),
                                                    })}</option
                                                >
                                                {#each idleChoices(idleHost.defaultMs, draft.idleUnsubscribeMs) as ms (ms)}
                                                    <option value={String(ms)}>{idleTime(ms)}</option>
                                                {/each}
                                            </select>
                                            <small class="hmm-config-help"
                                                >{t(
                                                    'With no page open, the event subscriptions are dropped after this time and taken up again when a page is opened',
                                                )}</small
                                            >
                                        {/if}
                                    </span>
                                </label>
                            {/if}

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('RPC Log Folder')}</span>
                                <span class="hmm-config-field">
                                    <input class="hmm-input hmm-config-wide" bind:value={draft.rpcLogFolder} />
                                    <small class="hmm-config-help">{t('Empty switches the dumps off')}</small>
                                </span>
                            </label>

                            <label class="hmm-config-row">
                                <span class="hmm-config-label">{t('Clear Cache')}</span>
                                <span class="hmm-config-field">
                                    <input
                                        type="checkbox"
                                        bind:checked={clearCaches}
                                        data-testid="config-clear-cache"
                                    />
                                    <small class="hmm-config-help">{t('Discards the caches when this is saved')}</small>
                                </span>
                            </label>
                        </div>
                    </section>
                </div>
            </div>

            <!--
                User-defined interfaces (#135, D-13): a CUxD on another port, a second rfd, a
                Homegear. Anything the interface table does not know is described here, and the name
                then appears in the interface list above - ticked when the row was added here, as
                saved otherwise (B-27: it did not appear there at all). No protocol choice for the built-in ones
                (D-28) - only an extra interface may declare `binrpc`, because only a non-CCU peer
                can be reached that way. Full width because it is a table, not a form row.
            -->
            <fieldset class="hmm-config-extra">
                <legend>{t('Extra interfaces')}</legend>
                {#each draft.extraInterfaces as extra, index (index)}
                    {@const problems = validateUserDefinedInterface(extra)}
                    <div class="hmm-config-extra-row" data-testid={`config-extra-${String(index)}`}>
                        <input
                            class="hmm-input"
                            placeholder={t('Name')}
                            aria-label={`${t('Name')} ${String(index)}`}
                            value={extra.name}
                            oninput={(event) => renameExtra(index, event.currentTarget.value)}
                        />
                        <input
                            class="hmm-input"
                            placeholder={t('Host')}
                            aria-label={`${t('Host')} ${String(index)}`}
                            bind:value={extra.host}
                        />
                        <input
                            class="hmm-input"
                            type="number"
                            placeholder={t('Port')}
                            aria-label={`${t('Port')} ${String(index)}`}
                            bind:value={extra.port}
                        />
                        <select
                            class="hmm-select"
                            aria-label={`${t('Protocol')} ${String(index)}`}
                            bind:value={extra.protocol}
                        >
                            <option value="xmlrpc">xmlrpc</option>
                            <option value="binrpc">binrpc</option>
                        </select>
                        <input
                            class="hmm-input"
                            placeholder={t('Path')}
                            aria-label={`${t('Path')} ${String(index)}`}
                            bind:value={extra.path}
                        />
                        <button
                            type="button"
                            class="hmm-button"
                            aria-label={`${t('Remove')} ${String(index)}`}
                            onclick={() => removeExtra(index)}>✕</button
                        >
                        {#if problems.length > 0}
                            <span class="hmm-config-problem" data-testid={`config-extra-problem-${String(index)}`}
                                >{problems.join(', ')}</span
                            >
                        {/if}
                    </div>
                {/each}
                <button type="button" class="hmm-button" data-testid="config-extra-add" onclick={addExtra}
                    >{t('Add interface')}</button
                >
            </fieldset>

            <!--
                The About dialog is gone (task 23). Version, device data and licence are one small
                line here, where a user who wants to know what is running already is.
            -->
            <div class="hmm-config-info" data-testid="config-info">
                <p>
                    Homematic Manager {version}
                    {#if dataLine !== ''}&middot; {t('Device data')}: {dataLine}{/if}
                    &middot; AGPL-3.0-or-later &middot; &copy; 2014-2026 Sebastian "Hobbyquaker" Raff
                </p>
                {#if hostLine !== ''}
                    <p data-testid="config-host-info">
                        {hostLine} &middot; <span class="hmm-mono">{hostInfo?.logFile ?? ''}</span>
                    </p>
                {/if}
                <p>HomeMatic und BidCoS sind eingetragene Warenzeichen der eQ-3 AG.</p>
            </div>
        </div>
    {/if}

    {#snippet buttons()}
        <!-- task 72: what is at the address, before anything is saved; the answer lands under the address field -->
        <button
            type="button"
            class="hmm-button hmm-config-test"
            disabled={testing || draft === undefined || draft.host.trim() === ''}
            data-testid="config-test"
            onclick={() => void testConnection()}>{testing ? t('Testing…') : t('Test connection')}</button
        >
        {#if saving}
            <!--
                #149: "Speichern und Neustarten" rebuilds the whole connection - on the reporter's
                CCU it took eleven seconds before the dialog closed, with nothing to say that
                anything was happening. It says so now, next to the buttons, and the button itself
                is disabled while it runs.

                Task 32, the same reporter: grey text beside the buttons is easy to miss when one does
                not know it will appear. It is an accent pill with a turning ring now - the accent and
                not the warning colour, because a reconnect that takes a while is nothing to worry
                about - and a polite live region, so a screen reader says it as well.
            -->
            <span class="hmm-config-busy" role="status" aria-live="polite" data-testid="config-saving"
                ><span class="hmm-config-busy-spinner" aria-hidden="true" data-testid="config-saving-spinner"></span>{t(
                    'Saving and reconnecting…',
                )}</span
            >
        {/if}
        {#if stores.app.saveError !== ''}
            <!-- #149: a modal dialog is drawn above the notices, so the failure has to be said here. -->
            <span class="hmm-config-error" data-testid="config-error">{t('Error')}: {stores.app.saveError}</span>
        {/if}
        <button type="button" class="hmm-button" onclick={() => (open = false)}>{t('Cancel')}</button>
        <button
            type="button"
            class="hmm-button"
            disabled={saving || !dirty}
            data-testid="config-save"
            onclick={() => void save()}>{t('Save & Restart')}</button
        >
    {/snippet}
</Dialog>

<!-- task 34: stacked over the settings while the auto-acknowledge is being switched on -->
<StickyUnreachQuestion
    bind:open={askAboutExisting}
    count={stickyCount}
    onacknowledge={() => (acknowledgeExisting = true)}
    onlynew={() => (acknowledgeExisting = false)}
    oncancel={cancelAutoAck}
/>

<style>
    /*
        Task 32: a pill in the accent, with the ring of the toolbar's busy icon in front. The text
        is `--hmm-fg` and not `--hmm-accent`: the accent on its own tint measures 4.4:1 in light
        and 3.9:1 in dark, under the 4.5:1 a label needs, while the foreground on the tint is
        9.5:1 and 7.2:1. The colour is carried by the tint, the border and the ring (the border
        against the button row's background: 4.8:1 light, 6.0:1 dark).
    */
    .hmm-config-busy {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-right: auto;
        padding: 2px 10px 2px 8px;
        border: 1px solid var(--hmm-accent);
        border-radius: 999px;
        background: var(--hmm-accent-bg);
        color: var(--hmm-fg);
        font-weight: 600;
    }

    /* The same turn as `hmm-toolbar-spin`: one revolution a second, linear. */
    .hmm-config-busy-spinner {
        flex: 0 0 auto;
        width: 10px;
        height: 10px;
        border: 2px solid var(--hmm-accent);
        border-top-color: transparent;
        border-radius: 50%;
        animation: hmm-config-spin 1s linear infinite;
    }

    @keyframes hmm-config-spin {
        from {
            transform: rotate(0deg);
        }

        to {
            transform: rotate(360deg);
        }
    }

    /* Standing still, as the toolbar's icon does: the pill and the text still say it. */
    @media (prefers-reduced-motion: reduce) {
        .hmm-config-busy-spinner {
            animation: none;
        }
    }

    .hmm-config-error {
        margin-right: auto;
        color: var(--hmm-error);
    }

    /* Task 72: the test stands left, away from Cancel and Save; the busy pill and the error take the middle. */
    .hmm-config-test {
        margin-right: auto;
    }

    .hmm-config {
        display: flex;
        flex-direction: column;
        gap: var(--hmm-form-section-gap);
    }

    /* The five sections in two columns: one column of them is taller than an 800 px window, and
       the settings dialog is the one dialog that should not have to be scrolled. */
    .hmm-config-columns {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: var(--hmm-form-section-gap) 28px;
        align-items: start;
    }

    .hmm-config-column {
        display: flex;
        flex-direction: column;
        gap: var(--hmm-form-section-gap);
        min-width: 0;
    }

    .hmm-config-title {
        margin: 0 0 6px;
        padding-bottom: 3px;
        border-bottom: 1px solid var(--hmm-border-muted);
        font-size: var(--hmm-font-size);
        font-weight: 600;
        color: var(--hmm-fg);
    }

    .hmm-config-grid {
        display: flex;
        flex-direction: column;
        gap: var(--hmm-form-row-gap);
    }

    /*
        `minmax(0, 1fr)`, not `1fr`: a plain `1fr` track is `minmax(auto, 1fr)` and grows to the
        widest thing in it, so the interface picker's summary - every configured interface, comma
        separated - pushed the dialog into a horizontal scrollbar as soon as a CCU had more than
        two of them (task 19's rule; found with the five-interface demo of task 21).
    */
    .hmm-config-row {
        display: grid;
        grid-template-columns: var(--hmm-form-label-width) minmax(0, 1fr);
        gap: var(--hmm-form-column-gap);
        align-items: start;
    }

    /* Right-aligned against the field it belongs to, and allowed to wrap: the German labels of the
       two auto-confirm switches are longer than any label column worth having. */
    .hmm-config-label {
        text-align: right;
        padding-top: 4px;
        overflow-wrap: break-word;
    }

    /* The field and its help text, one under the other - never beside each other (task 23). */
    .hmm-config-field {
        display: flex;
        flex-direction: column;
        gap: var(--hmm-form-help-gap);
        align-items: flex-start;
        min-width: 0;
    }

    /* A field that carries a button of its own, such as the discovery picker. */
    .hmm-config-inline {
        display: flex;
        gap: 6px;
        align-items: center;
        width: 100%;
        min-width: 0;
    }

    .hmm-config-help {
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    /*
        B-53: a set callback address that does not fit. The warning colour of the theme, with its
        one-click way out beside it; it wraps under the select on a narrow dialog.
    */
    .hmm-config-warning {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
        color: var(--hmm-warn);
        font-size: var(--hmm-font-size-small);
    }

    /* B-67: the trust buttons side by side, wrapping on a narrow dialog; a fingerprint breaks anywhere. */
    .hmm-config-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
    }

    .hmm-config-certificate {
        overflow-wrap: anywhere;
    }

    /* Task 72: the pairing code, large enough to compare with the system's Status page across the room. */
    .hmm-config-code {
        font-size: 28px;
        font-weight: 600;
        letter-spacing: 0.2em;
        font-variant-numeric: tabular-nums;
        line-height: 1.2;
    }

    /* Task 34: what "Save & Restart" will also do, in the accent so it is not read past as help. */
    .hmm-config-note {
        color: var(--hmm-accent);
        font-size: var(--hmm-font-size-small);
    }

    /* Widths by type: a host, a folder and a picker fill their row, a port is four digits. */
    .hmm-config-wide {
        width: 100%;
        min-width: 0;
    }

    .hmm-config-narrow {
        width: var(--hmm-field-narrow);
    }

    .hmm-config-field :global(.hmm-language) {
        width: var(--hmm-field-medium);
    }

    .hmm-config-field :global(.hmm-multiselect) {
        width: 100%;
    }

    .hmm-config-extra {
        border: 1px solid var(--hmm-border);
        border-radius: var(--hmm-radius);
        padding: 6px;
        margin: 0;
    }

    .hmm-config-extra legend {
        font-weight: 600;
    }

    .hmm-config-extra-row {
        display: grid;
        grid-template-columns: 1fr 1fr 90px 100px 1fr auto;
        gap: 4px;
        margin-bottom: 4px;
    }

    .hmm-config-problem {
        grid-column: 1 / -1;
        color: var(--hmm-error);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-config-info {
        border-top: 1px solid var(--hmm-border-muted);
        padding-top: 6px;
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-config-info p {
        margin: 0;
    }
</style>
