<script lang="ts">
    import type {
        MasterChannel,
        MasterView,
        Paramset,
        ParamsetDescription,
        ParamsetValue,
        SimpleParamsetView,
        ValueState,
        WriteResult,
    } from '@homematic-manager/core';
    import {
        coveredParameters,
        detectDeviceEditors,
        editorsBesideForm,
        editorContext as buildEditorContext,
        multiApplyEligibility,
    } from '@homematic-manager/core';
    import DeviceEditors from 'homematic-device-config/svelte/editors/DeviceEditors';
    import ParameterForm from 'homematic-device-config/svelte/ParameterForm';
    import {untrack} from 'svelte';

    import Dialog from 'occulite-ui/components/Dialog';
    import MultiSelect from 'occulite-ui/components/MultiSelect';
    import type {MultiSelectOption} from 'occulite-ui';
    import {getStores} from '../../lib/stores/context.js';
    import {isHmipInterface} from '../../lib/stores/suppression.js';
    import {
        AUTO_DETECT_PARAM,
        CALIBRATION_RESULT_PARAM,
        isRunningTimeParam,
        isSet,
        offersAutoCalibration,
        readMeasuredTimes,
        runningTimesDiffer,
        type MeasuredOutcome,
    } from '../../lib/util/blindAutoCalibration.js';
    import {offersManualCalibration} from '../../lib/util/shutterManualCalibration.js';
    import {changedModeParameters, modeBlockingPeers, modeParameters} from '../../lib/util/channelModeLinks.js';
    import {
        buildPreview,
        buildSuppressPreview,
        formFields,
        readBack as computeReadBack,
        serviceMessageParameters,
        type FormField,
        type ReadBackEntry,
        type WritePreview,
    } from '../../lib/util/paramsetForm.js';

    import LinkParamsetDialog from '../links/LinkParamsetDialog.svelte';
    import BlindAutoCalibration from './BlindAutoCalibration.svelte';
    import ParameterRow from './ParameterRow.svelte';
    import RoutingTable from './RoutingTable.svelte';
    import ShutterManualCalibration from './ShutterManualCalibration.svelte';
    import SuppressRow from './SuppressRow.svelte';
    import WritePreviewDialog from './WritePreviewDialog.svelte';
    import {withPowerScale} from './simpleView.js';

    interface Props {
        open?: boolean;
        interfaceName?: string;
        address?: string;
        paramset?: string;
    }

    let {open = $bindable(false), interfaceName = '', address = '', paramset = 'MASTER'}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    /** Task 68: how long after a channel's event its times are read again from the system's store. */
    const VALUE_STATES_SETTLE_MS = 300;

    let description = $state<ParamsetDescription | undefined>(undefined);
    let original = $state<Paramset>({});
    /** Task 82: the state store's times of the VALUES, on a remote openccu-lite connection; `{}` elsewhere. */
    let valueStates = $state<Record<string, ValueState>>({});
    let edited = $state<Record<string, unknown>>({});
    let view = $state<MasterView | undefined>(undefined);
    /** Task 64: the MASTER form the paramset id names (`getParamsetId`), `''` for the channel type's. */
    let formId = $state('');
    /** What `getParamsetId` answered, `''` for nothing; the simple view resolves the form from it itself. */
    let paramsetIdAnswer = $state('');
    /**
     * Task 135: homematic-device-config's simple view of a MASTER paramset - the CCU's form for this channel, else its
     * visible parameters that have a word in the string table, else "no parameters". `undefined` while it is computed
     * and for any other paramset.
     */
    let simpleView = $state<SimpleParamsetView | undefined>(undefined);
    /** Task 64: the channel's internal key, a link of the channel with itself, in the link dialog. */
    let internalKeyOpen = $state(false);
    let targets = $state<string[]>([]);
    let writeAll = $state(false);
    let showHidden = $state(false);
    let showCovered = $state(false);
    /** Task 63 (D-55): every parameter raw instead of the CCU's form. */
    let expertView = $state(false);
    /**
     * Task 135 (decided 2026-12-11): set when a paramset has been read, cleared at the first simple view that follows
     * it - the moment the dialog decides once whether it opens in the expert view.
     */
    let openingView = $state(false);
    let previewOpen = $state(false);
    let preview = $state<WritePreview | undefined>(undefined);
    let results = $state<WriteResult[]>([]);
    let readBack = $state<ReadBackEntry[]>([]);
    let loadToken = 0;
    /**
     * Task 26 (openccu-lite 28.9): which service messages of channel 0 the HmIP server suppresses.
     * Read on its own, not with the paramset: the method exists on HmIP only, and the datapoints
     * concerned (UNREACH, LOWBAT, CONFIG_PENDING, SABOTAGE, ERROR*...) live in the VALUES paramset
     * of the maintenance channel. The MASTER dialog of that channel shows them as rows of their
     * own under the parameters, the VALUES dialog as a checkbox on their rows; both edit a local
     * map and send nothing until Apply, whose preview lists every call. `undefined` = not offered
     * here (BidCos, Homegear, a channel other than 0), and nothing of this appears.
     */
    let suppressed = $state<string[] | undefined>(undefined);
    /** The checkboxes as the user left them, by parameter; only what differs from `suppressed` counts. */
    let suppressEdits = $state<Record<string, boolean>>({});
    /** The VALUES description of channel 0, fetched for the MASTER dialog's rows (cached in the store). */
    let valuesDescription = $state<ParamsetDescription | undefined>(undefined);
    let suppressPreviewOpen = $state(false);
    let suppressPreview = $state<WritePreview | undefined>(undefined);
    let suppressBusy = $state(false);
    const hmip = $derived(isHmipInterface(interfaceName, stores.interfaces.typeOf(interfaceName)));
    const suppressible = $derived(
        open && hmip && /:0$/.test(address) && (paramset === 'MASTER' || paramset === 'VALUES'),
    );
    $effect(() => {
        if (!suppressible) {
            suppressed = undefined;
            suppressEdits = {};
            valuesDescription = undefined;
            return;
        }
        const request = {interfaceName, address, paramset};
        suppressEdits = {};
        // untracked: `describe` reads the store's description cache, and the effect must not run
        // again when that cache fills - it would ask the interface a second time for nothing
        untrack(() => {
            void stores.paramsets.suppressedServiceMessages(request.interfaceName, request.address).then((list) => {
                if (request.address === address && request.interfaceName === interfaceName) {
                    suppressed = list;
                }
            });
            if (request.paramset === 'MASTER') {
                void stores.paramsets.describe(request.interfaceName, request.address, 'VALUES').then((found) => {
                    if (request.address === address && request.interfaceName === interfaceName) {
                        valuesDescription = found;
                    }
                });
            }
        });
    });
    /** The service parameters with a suppression checkbox, in the dialog's order. */
    const serviceNames = $derived.by(() => {
        if (suppressed === undefined) {
            return [];
        }
        const source = paramset === 'VALUES' ? description : valuesDescription;
        return source ? serviceMessageParameters(source) : [];
    });
    /** The rows of the MASTER dialog: every service parameter, since none of them is in that paramset. */
    const suppressRows = $derived(paramset === 'MASTER' ? serviceNames : []);
    function isSuppressed(name: string): boolean {
        return suppressEdits[name] ?? suppressed?.includes(name) === true;
    }
    function suppressChanged(name: string): boolean {
        return name in suppressEdits && suppressEdits[name] !== (suppressed?.includes(name) === true);
    }
    const suppressDirty = $derived(serviceNames.some((name) => suppressChanged(name)));
    /** A checkbox; nothing is sent here - Apply opens the preview, and the preview sends. */
    function editSuppress(name: string, value: boolean): void {
        suppressEdits = {...suppressEdits, [name]: value};
    }
    function editSuppressAll(value: boolean): void {
        suppressEdits = Object.fromEntries(serviceNames.map((name) => [name, value]));
    }
    function openSuppressPreview(): void {
        suppressPreview = buildSuppressPreview({
            address,
            suppressed: suppressed ?? [],
            edits: suppressEdits,
            labels: {suppressed: t('suppressed'), unsuppressed: t('not suppressed')},
        });
        suppressPreviewOpen = true;
    }
    /** The confirmed calls, one per changed checkbox, then `getSuppressedServiceMessages` again. */
    async function applySuppression(): Promise<void> {
        const payload = suppressPreview;
        if (!payload) {
            return;
        }
        suppressBusy = true;
        try {
            for (const entry of payload.entries) {
                await stores.paramsets.suppressServiceMessages(
                    interfaceName,
                    address,
                    entry.param,
                    suppressEdits[entry.param] === true,
                );
            }
            suppressed = await stores.paramsets.suppressedServiceMessages(interfaceName, address);
            suppressEdits = {};
        } finally {
            suppressBusy = false;
            suppressPreviewOpen = false;
        }
    }

    const index = $derived(stores.devices.index(interfaceName));
    const channelType = $derived(index?.get(address)?.TYPE ?? '');
    const title = $derived(`${paramset} — ${stores.nameOf(address)} (${address})`);
    /** The device's type, for the scales the WebUI picks by device (task 110); never in the expert view. */
    const deviceType = $derived(
        index?.get(address)?.PARENT_TYPE || index?.get(address.split(':')[0] ?? '')?.TYPE || undefined,
    );
    const fields = $derived(
        description ? formFields(description, view, expertView || !deviceType ? {} : {deviceType}) : [],
    );
    /**
     * The device-specific editors of task 10. They are plug-ins on top of this dialog: whatever
     * they recognise they draw themselves, and exactly those rows leave the generic list - the
     * rest of the paramset is untouched, so a firmware with one parameter more still shows it.
     * `showCovered` puts the raw rows back, because nothing may ever become unreachable.
     */
    const editorContext = $derived(
        buildEditorContext(
            stores.meta.lookup,
            channelType,
            (param) => view?.parameters.find((entry) => entry.name === param)?.preset,
        ),
    );
    const editors = $derived(
        description
            ? detectDeviceEditors(
                  {interfaceName, address, channelType, paramset, description, deviceType},
                  editorContext,
              )
            : [],
    );
    // the expert view of task 63 shows every parameter raw, the ones an editor covers as well
    const covered = $derived(showCovered || expertView ? new Set<string>() : coveredParameters(editors));
    const shownFields = $derived(fields.filter((field) => (showHidden || field.visible) && !covered.has(field.name)));

    /**
     * Task 135 (task 63, D-55): a MASTER paramset opens in the simple view of homematic-device-config - the CCU's
     * form where the data has one, else the generic view of the visible parameters with a word in the string table.
     * The expert view shows every parameter raw, the simple view's ones marked. Without the data (a host that serves
     * no `data/`) there is no simple view, and the dialog shows the raw parameters as before.
     */
    const simpleMode = $derived(paramset === 'MASTER' && stores.meta.available);
    const easy = $derived(simpleMode && !expertView);
    /** Every parameter a field of the simple view reads or writes. */
    const simpleParams = $derived(
        new Set((simpleView?.groups ?? []).flatMap((group) => group.fields.flatMap((field) => field.params))),
    );
    const easyParams = $derived(expertView && simpleMode ? simpleParams : new Set<string>());
    const fieldsByName = $derived(new Map(fields.map((field) => [field.name, field])));
    /** The parameters the CCU's form keeps to its expert users; they are in the expert view here. */
    const formExpertParams = $derived(
        new Set((simpleView?.expert ?? []).filter((entry) => entry.reason === 'expert').map((entry) => entry.param)),
    );
    /**
     * The device editors of task 10 in the easy mode: beside the CCU's form they draw only what the form has not. The
     * form wins for a parameter both know (B-119): it has the WebUI's words, order and help, while the editor of named
     * options drew the whisper mode of a radiator thermostat far below it as "active / inactive". The expert view shows none of them (task 67): it is the raw values and nothing
     * else, so what a reader sees there is exactly what the paramset holds.
     */
    const shownEditors = $derived(
        expertView
            ? []
            : easy && simpleView?.source === 'form'
              ? editorsBesideForm(editors, simpleParams, formExpertParams)
              : editors,
    );
    /**
     * The simple view's groups as the form draws them: without the fields an editor above draws (the generic view of a
     * thermostat would list its week programme a second time), and with the parameter ids beside the words - the
     * Homematic Manager is a tool for people who want to know which parameter they set (decided 2026-12-11).
     */
    /**
     * Task 127 in the simple view: a display's text lines are written in the display's own character set and length,
     * which homematic-device-config's text field does not know. They stay the Homematic Manager's own rows, under the
     * form, and leave the form.
     */
    const textFields = $derived(easy ? fields.filter((field) => field.text !== undefined && field.visible) : []);
    const textParams = $derived(new Set(textFields.map((field) => field.name)));
    const editorCovered = $derived(new Set([...coveredParameters(shownEditors), ...textParams]));
    const easyGroups = $derived(
        (simpleView?.groups ?? []).map((group) => ({
            ...group,
            fields: group.fields.filter(
                (field) => field.params.length === 0 || !field.params.every((param) => editorCovered.has(param)),
            ),
        })),
    );
    /**
     * Decided 2026-12-11: a channel whose simple view is empty but which has parameters opens straight in the expert
     * view - "Keine Parameter einstellbar" is only for a channel that has none at all. Decided once, when the dialog
     * opens: the user may go back to the simple view, and a value changed later does not switch the view under them.
     * Anything else the simple view draws (a device editor, a display's text rows) keeps it. The internal key does
     * not: it is a button of its own, offered in the expert view too where the simple view is empty.
     */
    $effect(() => {
        if (!openingView || !simpleView) {
            return;
        }
        openingView = false;
        if (
            simpleView.empty !== undefined &&
            description !== undefined &&
            Object.keys(description).length > 0 &&
            shownEditors.length === 0 &&
            textFields.length === 0
        ) {
            expertView = true;
        }
    });
    /** Task 110: the power meter's thresholds in watts in the simple view too. */
    const easyForm = $derived(description ? withPowerScale(easyGroups, description, merged(), deviceType) : undefined);
    $effect(() => {
        if (open && paramset === 'MASTER') {
            void stores.meta.loadPresets();
        }
    });

    /**
     * The automatic calibration of an HmIP blind or shutter actuator, offered where the CCU offers
     * it: the MASTER paramset has `ENDPOSITION_AUTO_DETECT` and it is on, and the channel's VALUES
     * have `SELF_CALIBRATION`. The VALUES description is only asked for on a channel with that flag
     * (and comes from the store's cache after the first time).
     */
    let calibrationValues = $state<ParamsetDescription | undefined>(undefined);
    const autoDetect = $derived(open && paramset === 'MASTER' && description?.[AUTO_DETECT_PARAM] !== undefined);
    $effect(() => {
        if (!autoDetect) {
            calibrationValues = undefined;
            return;
        }
        const request = {interfaceName, address};
        untrack(() => {
            void stores.paramsets.describe(request.interfaceName, request.address, 'VALUES').then((found) => {
                if (request.address === address && request.interfaceName === interfaceName) {
                    calibrationValues = found;
                }
            });
        });
    });
    const autoCalibration = $derived(
        autoDetect && !expertView && offersAutoCalibration(description, merged(), calibrationValues),
    );

    /**
     * A calibration run finished: the device has measured the running times, so MASTER is read again
     * until they show up (B-106: hmipserver holds them a few seconds after the result, so one read at
     * the moment of the result still answered the old ones). Every reading replaces the device's values
     * the dialog compares against; other edits stay as they are, an edited running time gives way to the
     * measured one - nothing becomes "changed" by the reading itself.
     */
    function calibrated(): Promise<MeasuredOutcome> {
        const request = {interfaceName, address, token: loadToken};
        const device = request.address.split(':')[0] ?? request.address;
        let first = true;
        return readMeasuredTimes({
            baseline: {...original},
            read: () => stores.paramsets.readQuietly(request.interfaceName, request.address, 'MASTER'),
            current: () =>
                open &&
                request.token === loadToken &&
                paramset === 'MASTER' &&
                request.address === address &&
                request.interfaceName === interfaceName,
            onread: (values) => {
                if (!first && !runningTimesDiffer(original, values)) {
                    return;
                }
                first = false;
                original = values;
                edited = Object.fromEntries(Object.entries(edited).filter(([name]) => !isRunningTimeParam(name)));
            },
            // an event of the channel or of the device's maintenance channel (CONFIG_PENDING, say)
            // may be hmipserver taking in the new configuration: read at once then
            onWake: (handler) => {
                const offs = [request.address, `${device}:0`].map((channel) =>
                    stores.paramsets.onChannelEvent(request.interfaceName, channel, (datapoint) => {
                        if (datapoint !== CALIBRATION_RESULT_PARAM) {
                            handler();
                        }
                    }),
                );
                return () => {
                    for (const off of offs) off();
                };
            },
        });
    }
    /**
     * Task 122: the manual calibration of the end positions of an HmIP tubular motor, where the CCU's WebUI offers it -
     * on the channel's operating page, the VALUES here - for a channel whose VALUES have `MANUAL_SELF_CALIBRATION`.
     */
    const manualCalibration = $derived(open && paramset === 'VALUES' && offersManualCalibration(description));
    /** VALUES is the only paramset whose datapoints can be written one at a time. */
    const perDatapoint = $derived(paramset === 'VALUES');
    /** Multi-apply is a MASTER affair; 2.x offered its channel picker only there. */
    const multiApply = $derived(paramset === 'MASTER');

    /**
     * Which other channels this paramset may be written to in one go: the ones whose paramset
     * description is literally the same (core's identity key, task 6 item 3). 2.x offered every
     * channel with the same `TYPE` and never compared the descriptions, which is how one careless
     * multi-select put a hundred devices into CONFIG_PENDING (#98). Candidates are still narrowed
     * to the same channel type first, so the list stays the length it used to be - the difference
     * is that the ones with a different firmware or device type are now disabled, with the reason.
     */
    const eligibility = $derived.by(() => {
        if (!multiApply || !index || address === '' || !index.has(address)) {
            return undefined;
        }
        const candidates = index
            .all()
            .filter((entry) => entry.TYPE === channelType && entry.ADDRESS !== address)
            .map((entry) => entry.ADDRESS);
        return multiApplyEligibility(index, address, paramset, candidates);
    });

    const targetOptions = $derived<MultiSelectOption[]>(
        eligibility
            ? [
                  ...eligibility.eligible.map((entry) => ({
                      value: entry,
                      label: `${stores.nameOf(entry)} (${entry})`,
                  })),
                  ...eligibility.ineligible
                      .filter((entry) => entry.reason === 'different-identity')
                      .map((entry) => ({
                          value: entry.address,
                          label: `${stores.nameOf(entry.address)} (${entry.address}) — ${t('other firmware or device type')}`,
                          disabled: true,
                      })),
              ]
            : [],
    );

    /**
     * Task 118: the link peers of a channel whose mode a MASTER parameter switches, read once per
     * opened dialog (`getLinkPeers`) - only for such a channel. `undefined` until known; a failed read
     * counts as none, it only feeds a warning.
     */
    let modePeers = $state<string[] | undefined>(undefined);
    const modeParams = $derived(paramset === 'MASTER' ? modeParameters(description) : []);
    $effect(() => {
        if (!open || modeParams.length === 0) {
            modePeers = undefined;
            return;
        }
        const request = {interfaceName, address};
        untrack(() => {
            void stores.transport
                .request('links.peers', request.interfaceName, request.address)
                .catch(() => [] as string[])
                .then((peers) => {
                    if (request.address === address && request.interfaceName === interfaceName) {
                        modePeers = peers;
                    }
                });
        });
    });
    const modeWarning = $derived.by(() => {
        const changedModes = changedModeParameters(modeParams, original, edited);
        if (changedModes.length === 0 || modePeers === undefined) return undefined;
        const deviceType = index?.get(address)?.PARENT_TYPE ?? '';
        const peers = modeBlockingPeers(address, deviceType, modePeers);
        if (peers.length === 0) return undefined;
        return `${changedModes.join(', ')}: ${t(
            'The channel has {count} direct links. The CCU locks its mode while links exist: their profiles belong to the current mode and no longer fit after the change. Delete the links first, or set them up again afterwards.',
            {},
            peers.length,
        )}`;
    });
    const warnings = $derived([
        ...(view?.problems ?? []).map(
            (problem) => `${problem.params.join(', ')}: ${stores.meta.uiLabel(problem.errorKey)}`,
        ),
        ...(modeWarning === undefined ? [] : [modeWarning]),
    ]);

    /** Loads description and values whenever the dialog is opened on another address or paramset. */
    $effect(() => {
        if (!open || interfaceName === '' || address === '') {
            return;
        }
        const token = (loadToken += 1);
        const request = {interfaceName, address, paramset};
        // untracked: `open` reads the store's description cache, and this must not run again when
        // that cache fills for another paramset (the VALUES description the calibration row and the
        // suppression rows ask for) - it read the device a second time and dropped an edit made meanwhile
        void untrack(() => stores.paramsets.open(request.interfaceName, request.address, request.paramset)).then(
            (loaded) => {
                if (token !== loadToken) {
                    return;
                }
                description = loaded?.description;
                original = loaded?.values ?? {};
                valueStates = {};
                if (request.paramset === 'VALUES') {
                    void loadValueStates(token);
                }
                edited = {};
                results = [];
                readBack = [];
                targets = [];
                writeAll = false;
                expertView = false;
                // a simple view still on its way belongs to what was open before
                simpleToken += 1;
                simpleView = undefined;
                openingView = true;
            },
        );
    });

    /**
     * The MASTER metadata of task 9 - order, conditional visibility, option presets and the
     * cross-validation rules - recomputed as the values change, because a rule that hides a
     * parameter depends on what another one holds right now.
     */
    $effect(() => {
        const current = description;
        if (!open || !current || paramset !== 'MASTER' || channelType === '') {
            view = undefined;
            channelModeRequest = undefined;
            return;
        }
        const values = merged();
        const id = formId;
        const channel = masterChannel(interfaceName, address);
        void stores.meta.masterView(channelType, current, values, id, channel).then((result) => {
            view = result;
        });
    });

    /** Task 135: the simple view, recomputed with the values (a rule of the form hides a field by another's value). */
    let simpleToken = 0;
    $effect(() => {
        const current = description;
        if (!open || !current || paramset !== 'MASTER' || channelType === '' || !stores.meta.available) {
            simpleView = undefined;
            return;
        }
        const token = (simpleToken += 1);
        const request = {
            description: current,
            values: merged(),
            channelType,
            language: stores.i18n.language,
            paramsetId: paramsetIdAnswer,
            channel: masterChannel(interfaceName, address),
        };
        void stores.meta.simple.paramset(request).then((result) => {
            if (token === simpleToken) {
                simpleView = result;
            }
        });
    });

    /**
     * Task 75: what the ways of the CCU's form are decided by - the device type, the channel number and,
     * for a blind actuator, the channel's `channelMode` metadata. That one is read at most once per
     * opened dialog, and only when the form has a way that asks for it (the engine calls it then).
     */
    let channelModeRequest: {key: string; answer: Promise<string>} | undefined;
    function masterChannel(interfaceName: string, address: string): MasterChannel {
        const key = `${interfaceName}|${address}`;
        const colon = address.indexOf(':');
        const deviceAddress = colon < 0 ? address : address.slice(0, colon);
        return {
            deviceType: index?.get(address)?.PARENT_TYPE || index?.get(deviceAddress)?.TYPE || '',
            channel: colon < 0 ? -1 : Number(address.slice(colon + 1)),
            channelMode: () => {
                if (channelModeRequest?.key !== key) {
                    channelModeRequest = {key, answer: stores.paramsets.channelMode(interfaceName, address)};
                }
                return channelModeRequest.answer;
            },
            // B-119: a bit field over the device's channels (`ABORT_EVENT_SENDING_CHANNELS`) counts them
            deviceChannels: (index?.childrenOf(deviceAddress) ?? []).map((entry) => ({
                channel: Number(entry.ADDRESS.slice(entry.ADDRESS.lastIndexOf(':') + 1)),
                type: entry.TYPE,
            })),
        };
    }

    /**
     * Task 64: the WebUI picks a MASTER form by the paramset id the interface reports, before the
     * channel type. Asked once per opened address; an interface without `getParamsetId` answers
     * `''`, and the channel type's form stays.
     */
    $effect(() => {
        if (!open || paramset !== 'MASTER' || address === '') {
            formId = '';
            paramsetIdAnswer = '';
            return;
        }
        const request = `${interfaceName}|${address}`;
        formId = '';
        paramsetIdAnswer = '';
        void stores.paramsets.paramsetId(interfaceName, address).then(async (answer) => {
            const id = await stores.meta.masterFormId(answer);
            if (`${interfaceName}|${address}` === request) {
                formId = id;
                paramsetIdAnswer = answer;
            }
        });
    });

    /** The values as they stand: what the device answered, with the edits on top. */
    function merged(): Paramset {
        const values: Record<string, ParamsetValue> = {...original};
        for (const [param, value] of Object.entries(edited)) {
            if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
                values[param] = value;
            }
        }
        return values;
    }

    function valueOf(field: FormField): unknown {
        if (Object.prototype.hasOwnProperty.call(edited, field.name)) {
            return edited[field.name];
        }
        return original[field.name] ?? field.description.DEFAULT;
    }

    function isChanged(field: FormField): boolean {
        return Object.prototype.hasOwnProperty.call(edited, field.name);
    }

    function change(field: FormField, value: ParamsetValue): void {
        edited = {...edited, [field.name]: value};
    }

    /** What a device editor writes: several parameters at once, into the very same map. */
    function changeMany(values: Readonly<Record<string, ParamsetValue>>): void {
        edited = {...edited, ...values};
    }

    function labelOf(field: FormField): string {
        return stores.meta.parameterLabel(field.name, channelType);
    }

    /** The CCU's help texts carry a little markup; the dialog shows them as plain text. */
    function helpOf(field: FormField): string | undefined {
        const help = stores.meta.parameterHelp(field.name, channelType);
        return help === undefined
            ? undefined
            : help
                  .replace(/<[^>]*>/g, ' ')
                  .replace(/\s+/g, ' ')
                  .trim();
    }

    function openPreview(): void {
        if (!description) {
            return;
        }
        results = [];
        readBack = [];
        preview = buildPreview(original, edited, description, {
            interfaceName,
            targets: [address, ...targets],
            writeAll,
        });
        previewOpen = true;
    }

    async function write(): Promise<void> {
        const payload = preview;
        if (!payload || !description) {
            return;
        }
        const written = await stores.paramsets.put(
            interfaceName,
            [...payload.targets],
            paramset,
            payload.values,
            writeAll ? {writeAll: true} : undefined,
        );
        results = written;
        // Always read back: `ok` means nothing on BidCos, where rfd silently drops, coerces and
        // clamps what it does not like (task 6, measured). The preview stays open while the two
        // disagree, because that is the only place the difference is visible.
        const reread = await stores.paramsets.read(interfaceName, address, paramset);
        if (reread) {
            readBack = computeReadBack(payload.values, reread, description);
            original = reread;
            if (paramset === 'VALUES') {
                void loadValueStates(loadToken);
            }
            edited = {};
        }
        if (written.length > 0 && written.every((result) => result.ok) && !readBack.some((entry) => entry.differs)) {
            previewOpen = false;
        }
    }

    /**
     * Issue #124: the same payload the Write button would send, put into the change set instead.
     * The dialog is closed afterwards, because the values it shows are now a plan and not the
     * device's state any more - leaving it open would invite a second, contradictory stage.
     */
    function stage(): void {
        const payload = preview;
        if (!payload || payload.entries.length === 0) {
            return;
        }
        stores.changeSet.stage({
            kind: 'paramset',
            interfaceName,
            title: `${paramset} — ${stores.nameOf(address)} (${address})`,
            targets: [...payload.targets],
            paramset,
            values: payload.values,
            writeAll,
            calls: payload.targets.map(
                (target) => `putParamset(${target}, ${paramset}, ${JSON.stringify(payload.values)})`,
            ),
            lines: payload.entries.map((entry) => ({label: entry.param, from: entry.from, to: entry.to})),
        });
        previewOpen = false;
        open = false;
    }

    /** How a written value reads in the toast: an enum by its label, everything else as it is. */
    function shownValue(field: FormField, value: ParamsetValue): string {
        if (field.kind === 'enum' && typeof value === 'number') {
            const entry = field.valueList?.[value];
            if (entry !== undefined) {
                return `${stores.meta.valueLabel(field.name, entry, channelType)} (${value})`;
            }
        }
        return String(value);
    }

    /**
     * Task 68: while the dialog shows the openccu-lite system's times (a CCU answers none, and its
     * dialog stays as it was), an event of the channel moves its value and its *since* along: the
     * value at once - an edit the user made still wins over it - and the times from the store a
     * moment later, once the system has filed the event.
     */
    const showsTimes = $derived(open && paramset === 'VALUES' && Object.keys(valueStates).length > 0);
    $effect(() => {
        if (!showsTimes) {
            return;
        }
        const token = loadToken;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const off = stores.paramsets.onChannelEvent(interfaceName, address, (datapoint, value) => {
            if (token !== loadToken) {
                return;
            }
            if (description?.[datapoint] !== undefined) {
                original = {...original, [datapoint]: value as ParamsetValue};
            }
            clearTimeout(timer);
            timer = setTimeout(() => void loadValueStates(token), VALUE_STATES_SETTLE_MS);
        });
        return () => {
            clearTimeout(timer);
            off();
        };
    });

    /** Task 82: the times of the values just read, unless the dialog moved on meanwhile. */
    async function loadValueStates(token: number): Promise<void> {
        const states = await stores.paramsets.valueStates(interfaceName, address);
        if (token === loadToken) {
            valueStates = states;
        }
    }

    /** Task 128: an editor of the VALUES paramset sends one datapoint, as that row's button would. */
    function setFromEditor(param: string, value: ParamsetValue): void {
        const field = fieldsByName.get(param);
        if (!field?.writable) {
            return;
        }
        edited = {...edited, [param]: value};
        void setOne(field);
    }

    /**
     * The per-datapoint `setValue` of the VALUES paramset.
     *
     * The value goes out **uncast**. Casting it here as well used to break every `FLOAT`: the core
     * wraps a float in `{explicitDouble}` for the XML-RPC encoder, the backend cast the wrapper a
     * second time, `parseFloat('[object Object]')` is `NaN` and `NaN` becomes `0` - so the dimmer
     * the maintainer tried went to zero instead of to the level he typed, which looks like nothing
     * happening at all. The backend owns the cast: it has the authoritative `VALUES` description,
     * it validates against it, and it is the only place that knows what goes on the wire.
     */
    async function setOne(field: FormField): Promise<void> {
        const raw = valueOf(field);
        const value: ParamsetValue =
            typeof raw === 'boolean' || typeof raw === 'number' || typeof raw === 'string' ? raw : false;
        const ok = await stores.paramsets.setValue(interfaceName, address, field.name, value);
        if (!ok) {
            return;
        }
        // The device holds it now, so the row is no longer "changed" and the dialog agrees again.
        edited = Object.fromEntries(Object.entries(edited).filter(([name]) => name !== field.name));
        original = {...original, [field.name]: value};
        void loadValueStates(loadToken);
        stores.notices.push(
            'info',
            `setValue ${stores.nameOf(address)} (${address}) ${field.name} = ${shownValue(field, value)}`,
        );
    }
</script>

<!--
    A fixed box (D-34): 900 x 640, bounded by the viewport, so the dialog is the same size whether
    the channel has three parameters or ninety. It used to be as tall as its content with three
    nested scrolling boxes - the dialog, its body and the list - which is what the maintainer saw at
    1280x800. Since task 67 (D-34 as amended on 2026-09-20) the one scroller is the dialog's body:
    the parameter list is a plain block as tall as its rows, the option row sticks to the top of the
    body, and the title bar and the buttons are the dialog's own, outside what scrolls.
-->
<Dialog
    bind:open
    {title}
    width="900px"
    height="min(640px, calc(100vh - 32px))"
    minWidth={520}
    minHeight={320}
    testId="paramset-dialog"
>
    {#if stores.paramsets.loading && !description}
        <p>{t('Loading Homematic Manager...')}</p>
    {:else if !description}
        <p data-testid="paramset-failed">{t('No data')}</p>
    {:else}
        <div class="hmm-paramset-top">
            {#if multiApply && targetOptions.length > 0}
                <MultiSelect
                    options={targetOptions}
                    bind:selected={targets}
                    label={t('Please choose one or more channels')}
                    placeholder={t('Please choose one or more channels')}
                    filterLabel={t('Filter')}
                    checkAllLabel={t('Check all')}
                    uncheckAllLabel={t('Uncheck all')}
                    summary={(chosen) => t('{count} channels selected', {}, chosen.length)}
                    testId="paramset-targets"
                />
            {/if}
            <label class="hmm-paramset-option">
                <input type="checkbox" bind:checked={writeAll} data-testid="paramset-write-all" />
                <span>{t('Write every parameter, not only the changed ones')}</span>
            </label>
            {#if simpleMode}
                <label class="hmm-paramset-option">
                    <input type="checkbox" bind:checked={expertView} data-testid="paramset-expert" />
                    <span>{t('Expert view')}</span>
                </label>
            {/if}
            <!-- "as well" means beside the editors; the expert view has none, so the box is not offered there -->
            {#if editors.length > 0 && !simpleMode}
                <label class="hmm-paramset-option">
                    <input type="checkbox" bind:checked={showCovered} data-testid="paramset-show-covered" />
                    <span>{t('Show the raw parameters as well')}</span>
                </label>
            {/if}
            {#if view?.internalKey && (!expertView || simpleView?.empty !== undefined)}
                <!-- Task 64: the channel's own button, as the WebUI shows it - a link profile of the channel with itself;
                     in the expert view too where the simple view is empty, as such a channel opens there -->
                <button
                    type="button"
                    class="hmm-button"
                    data-testid="paramset-internal-key"
                    onclick={() => (internalKeyOpen = true)}>{t('Internal key…')}</button
                >
            {/if}
            {#if fields.some((field) => !field.visible) && !easy}
                <label class="hmm-paramset-option">
                    <input type="checkbox" bind:checked={showHidden} data-testid="paramset-show-hidden" />
                    <span>{t('Show hidden parameters')}</span>
                </label>
            {/if}
        </div>

        {#if warnings.length > 0}
            <ul class="hmm-paramset-warnings" data-testid="paramset-warnings">
                {#each warnings as warning (warning)}
                    <li>{warning}</li>
                {/each}
            </ul>
        {/if}

        {#if shownEditors.length > 0}
            <!-- the ids and raw values beside the words, as everywhere in this tool -->
            <DeviceEditors
                specs={shownEditors}
                values={merged()}
                {editorContext}
                expert
                onchange={changeMany}
                onset={perDatapoint ? setFromEditor : undefined}
                idPrefix="paramset-editor"
            />
        {/if}
        {#if autoCalibration}
            <BlindAutoCalibration
                {interfaceName}
                {address}
                unsaved={!isSet(original[AUTO_DETECT_PARAM])}
                onsuccess={calibrated}
            />
        {/if}
        {#if manualCalibration}
            <ShutterManualCalibration {interfaceName} {address} />
        {/if}

        {#if paramset === 'ROUTING_TABLE'}
            <!-- task 26: an HmIP router's table is read-only and numbered; a graph says more than rows -->
            <RoutingTable values={original} self={address.split(':')[0] ?? address} />
        {/if}
        {#if expertView && easyParams.size > 0}
            <p class="hmm-paramset-legend" data-testid="paramset-easy-legend">
                <span class="hmm-paramset-easy-swatch" aria-hidden="true"></span>{t(
                    'Marked: the parameters the easy mode of this channel shows',
                )}
            </p>
        {/if}
        <div class="hmm-paramset-list hmm-param-table" class:hmm-paramset-raw={paramset === 'ROUTING_TABLE'}>
            {#if easy && description}
                <div
                    class="hmm-paramset-simple hmm-param-table-wide"
                    data-testid="paramset-easy-form"
                    data-source={simpleView?.source ?? 'loading'}
                >
                    {#if simpleView}
                        {#if easyForm}
                            <ParameterForm
                                groups={easyForm.groups}
                                empty={shownEditors.length > 0 ? undefined : simpleView.empty}
                                description={easyForm.description}
                                values={easyForm.values}
                                onchange={(writes) => changeMany(easyForm.stored(writes))}
                                idPrefix="paramset-easy"
                                showIds
                            />
                        {/if}
                    {/if}
                </div>
            {/if}
            {#each textFields as field (field.name)}
                <ParameterRow
                    {field}
                    value={valueOf(field)}
                    label={labelOf(field)}
                    help={helpOf(field)}
                    changed={isChanged(field)}
                    valueLabel={(entry) => stores.meta.valueLabel(field.name, entry, channelType)}
                    presetLabel={(key) => stores.meta.uiLabel(key)}
                    onchange={(value) => change(field, value)}
                />
            {/each}
            {#each easy ? [] : shownFields as field (field.name)}
                {@const withSuppress = serviceNames.includes(field.name)}
                <div
                    class="hmm-paramset-easy-mark hmm-param-table-span"
                    class:hmm-paramset-easy-marked={easyParams.has(field.name)}
                >
                    <ParameterRow
                        {field}
                        value={valueOf(field)}
                        label={labelOf(field)}
                        help={helpOf(field)}
                        changed={isChanged(field)}
                        valueLabel={(entry) => stores.meta.valueLabel(field.name, entry, channelType)}
                        presetLabel={(key) => stores.meta.uiLabel(key)}
                        valueState={perDatapoint ? valueStates[field.name] : undefined}
                        onchange={(value) => change(field, value)}
                        onset={perDatapoint && field.writable ? () => void setOne(field) : undefined}
                        suppressed={withSuppress ? isSuppressed(field.name) : undefined}
                        onsuppress={withSuppress ? (value) => editSuppress(field.name, value) : undefined}
                        suppressLabel={t('suppressed')}
                        suppressTitle={t(
                            'A suppressed one reports a value that raises no message; the CCU shows it as inactive.',
                        )}
                        suppressChanged={withSuppress && suppressChanged(field.name)}
                    />
                </div>
            {/each}
            <!--
                Task 26: in the MASTER dialog of channel 0 the service datapoints are not part of
                the paramset, so their suppression gets rows of its own at the end of the table.
            -->
            {#each suppressRows as name (name)}
                <SuppressRow
                    {name}
                    suppressed={isSuppressed(name)}
                    changed={suppressChanged(name)}
                    label={t('suppressed')}
                    title={t('A suppressed one reports a value that raises no message; the CCU shows it as inactive.')}
                    onchange={(value) => editSuppress(name, value)}
                />
            {/each}
        </div>

        {#if serviceNames.length > 0}
            <!-- Task 26: the suppression is applied from here, never from a checkbox - preview first. -->
            <div class="hmm-paramset-suppress" data-testid="paramset-service-messages">
                <span class="hmm-paramset-suppress-hint"
                    >{t('Service message suppression')} — {t(
                        'Nothing is sent until Apply; the preview lists every call first.',
                    )}</span
                >
                <button
                    type="button"
                    class="hmm-button"
                    data-testid="suppress-all"
                    onclick={() => editSuppressAll(true)}>{t('Suppress all')}</button
                >
                <button
                    type="button"
                    class="hmm-button"
                    data-testid="unsuppress-all"
                    onclick={() => editSuppressAll(false)}>{t('Unsuppress all')}</button
                >
                <button
                    type="button"
                    class="hmm-button"
                    disabled={!suppressDirty || suppressBusy}
                    data-testid="suppress-apply"
                    onclick={openSuppressPreview}>{t('Apply')}</button
                >
            </div>
        {/if}

        {#if results.length > 0}
            <ul class="hmm-paramset-results" data-testid="paramset-results">
                {#each results as result (`${result.address}-${result.paramset}`)}
                    <li class:hmm-paramset-failed={!result.ok}>
                        <span class="hmm-mono">{result.address}</span>
                        {result.ok ? '✔' : `✕ ${result.faultString ?? ''}`}
                    </li>
                {/each}
            </ul>
        {/if}
    {/if}

    {#snippet buttons()}
        <button type="button" class="hmm-button" onclick={() => (open = false)}>{t('Close')}</button>
        <button
            type="button"
            class="hmm-button"
            disabled={!description}
            data-testid="paramset-preview"
            onclick={openPreview}>{t('Preview')}</button
        >
    {/snippet}
</Dialog>

<WritePreviewDialog
    bind:open={previewOpen}
    {preview}
    {paramset}
    {warnings}
    {results}
    {readBack}
    writing={stores.paramsets.writing}
    onstage={stage}
    onconfirm={() => void write()}
/>

<!--
    Task 26: the suppression changes, previewed as the exact calls and sent only on confirmation.
    Mounted while it is open only, so the dialog has one write preview in the DOM at a time.
-->
{#if suppressPreviewOpen}
    <WritePreviewDialog
        bind:open={suppressPreviewOpen}
        preview={suppressPreview}
        paramset="VALUES"
        writing={suppressBusy}
        confirmLabel={t('Apply')}
        countText={t('{count} calls will be made', {}, suppressPreview?.entries.length ?? 0)}
        onconfirm={() => void applySuppression()}
    />
{/if}

<!-- Task 64: mounted while it is open only; the link dialog reads the channel's LINK paramset with itself -->
{#if internalKeyOpen}
    <LinkParamsetDialog bind:open={internalKeyOpen} sender={address} receiver={address} />
{/if}

<style>
    /* Task 135: the simple view's form across the parameter table */
    .hmm-paramset-simple {
        padding: 6px 0;
        /* the label column of the parameter table; the form's own 14rem leaves no room for the control on a phone */
        --hmm-form-label-width: min(240px, 40%);
    }

    /* Task 63: in the expert view, the rows the easy mode shows - as in the link dialog */
    .hmm-paramset-easy-marked {
        background: var(--hmm-bg-sunken);
        box-shadow: inset 3px 0 0 var(--hmm-accent);
    }

    .hmm-paramset-legend {
        margin: 4px 0;
        font-size: var(--hmm-font-size-small);
        color: var(--hmm-fg-muted);
    }

    .hmm-paramset-easy-swatch {
        display: inline-block;
        width: 12px;
        height: 12px;
        margin-right: 6px;
        vertical-align: -1px;
        background: var(--hmm-bg-sunken);
        box-shadow: inset 3px 0 0 var(--hmm-accent);
        border: 1px solid var(--hmm-border-muted);
    }

    /* Task 67: the body scrolls as a whole, the options stay in reach at its top. The row reaches
       up over the body's 10 px padding and sticks there, so no row shows above it while scrolling. */
    .hmm-paramset-top {
        position: sticky;
        top: -10px;
        margin-top: -10px;
        padding-top: 10px;
        z-index: 1;
        background: var(--hmm-bg);
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        padding-bottom: 6px;
        border-bottom: 1px solid var(--hmm-border);
    }

    /* task 26: the Apply row under the table, for the suppression checkboxes above it */
    .hmm-paramset-suppress {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        padding-top: 6px;
        border-top: 1px solid var(--hmm-border);
    }

    .hmm-paramset-suppress-hint {
        flex: 1 1 auto;
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    /* task 26: under the routing graph the raw numbered rows stay reachable, but folded away */
    .hmm-paramset-raw {
        display: none;
    }
    .hmm-paramset-option {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    .hmm-paramset-warnings {
        margin: 6px 0;
        padding-left: 18px;
        color: var(--hmm-warn);
    }

    /* Task 67: no scroller of its own - the rows make it as tall as it is and the dialog's body
       scrolls. `clip` rather than `hidden` sideways, because `hidden` would turn the other axis
       into `auto` and bring the second scrollbar back. */
    .hmm-paramset-list {
        flex: 0 0 auto;
        overflow-x: clip;
        overflow-y: visible;
    }

    .hmm-paramset-results {
        margin: 6px 0 0;
        padding-left: 18px;
        color: var(--hmm-ok);
    }

    .hmm-paramset-failed {
        color: var(--hmm-error);
    }
</style>
