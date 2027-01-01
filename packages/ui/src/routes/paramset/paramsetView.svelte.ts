import type {
    DeviceEditorSpec,
    EditorContext,
    MasterChannel,
    MasterView,
    Paramset,
    ParamsetDescription,
    ParamsetValue,
    SimpleParamsetView,
} from '@homematic-manager/core';
import {
    coveredParameters,
    detectDeviceEditors,
    editorContext as buildEditorContext,
    editorsBesideForm,
} from '@homematic-manager/core';

import {getStores} from '../../lib/stores/context.js';
import {changedModeParameters, modeBlockingPeers, modeParameters} from '../../lib/util/channelModeLinks.js';
import {formFields, type FormField} from '../../lib/util/paramsetForm.js';
import {paramSet, withPowerScale, type ScaledForm} from './simpleView.js';

/**
 * What a paramset's form is computed from. The owner passes an object of getters, so each derived value and each
 * effect below depends only on what it reads.
 */
export interface ParamsetViewInput {
    /** False while the dialog is closed: nothing is computed then. */
    readonly active: boolean;
    readonly interfaceName: string;
    readonly address: string;
    readonly paramset: string;
    readonly description: ParamsetDescription | undefined;
    /** The values the device answered. */
    readonly original: Paramset;
    /** The user's edits on top, by parameter. */
    readonly edited: Readonly<Record<string, unknown>>;
    /** What `getParamsetId` answered, `''` for nothing. */
    readonly paramsetId: string;
    /** Task 64: the MASTER form that id names, `''` for the channel type's. */
    readonly formId: string;
    readonly expertView: boolean;
    readonly showHidden: boolean;
    readonly showCovered: boolean;
    /** Task 118: the channel's link peers, `undefined` until they are known. */
    readonly modePeers: readonly string[] | undefined;
}

/** One address's paramset as its form draws it: for the dialog of one address and for the one of a whole device. */
export interface ParamsetView {
    readonly channelType: string;
    readonly deviceType: string | undefined;
    readonly view: MasterView | undefined;
    /**
     * Task 135: homematic-device-config's simple view of a MASTER paramset - the CCU's form for this channel, else its
     * visible parameters that have a word in the string table, else "no parameters". `undefined` while it is computed
     * and for any other paramset.
     */
    readonly simpleView: SimpleParamsetView | undefined;
    /** The paramset has a simple view at all; without the data there is none. */
    readonly simpleMode: boolean;
    /** The simple view is what is drawn. */
    readonly easy: boolean;
    readonly description: ParamsetDescription | undefined;
    readonly fields: FormField[];
    readonly shownFields: FormField[];
    readonly textFields: FormField[];
    readonly editors: DeviceEditorSpec[];
    readonly shownEditors: DeviceEditorSpec[];
    readonly editorContext: EditorContext;
    readonly easyForm: ScaledForm | undefined;
    /** The simple view's parameters, for the marks of the expert view; empty outside it. */
    readonly easyParams: ReadonlySet<string>;
    /** Task 118: the parameters that switch what the channel is. */
    readonly modeParams: string[];
    /** The failing rules of the metadata and the mode warning, as text. */
    readonly warnings: string[];
    /** The values as they stand: what the device answered, with the edits on top. */
    merged(): Paramset;
    /** Another paramset was read: a simple view still on its way belongs to what was open before. */
    reset(): void;
}

/** Only during a component's initialisation: it holds effects and reads the stores' context. */
export function createParamsetView(input: ParamsetViewInput): ParamsetView {
    const stores = getStores();
    const t = stores.i18n.t;

    let view = $state<MasterView | undefined>(undefined);
    let simpleView = $state<SimpleParamsetView | undefined>(undefined);

    const index = $derived(stores.devices.index(input.interfaceName));
    const channelType = $derived(index?.get(input.address)?.TYPE ?? '');
    /** The device's type, for the scales the WebUI picks by device (task 110); never in the expert view. */
    const deviceType = $derived(
        index?.get(input.address)?.PARENT_TYPE || index?.get(input.address.split(':')[0] ?? '')?.TYPE || undefined,
    );

    function merged(): Paramset {
        const values: Record<string, ParamsetValue> = {...input.original};
        for (const [param, value] of Object.entries(input.edited)) {
            if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
                values[param] = value;
            }
        }
        return values;
    }

    const fields = $derived(
        input.description
            ? formFields(input.description, view, input.expertView || !deviceType ? {} : {deviceType})
            : [],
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
        input.description
            ? detectDeviceEditors(
                  {
                      interfaceName: input.interfaceName,
                      address: input.address,
                      channelType,
                      paramset: input.paramset,
                      description: input.description,
                      deviceType,
                  },
                  editorContext,
              )
            : [],
    );
    // the expert view of task 63 shows every parameter raw, the ones an editor covers as well
    const covered = $derived(input.showCovered || input.expertView ? paramSet([]) : coveredParameters(editors));
    const shownFields = $derived(
        fields.filter((field) => (input.showHidden || field.visible) && !covered.has(field.name)),
    );

    /**
     * Task 135 (task 63, D-55): a MASTER paramset opens in the simple view of homematic-device-config - the CCU's
     * form where the data has one, else the generic view of the visible parameters with a word in the string table.
     * The expert view shows every parameter raw, the simple view's ones marked. Without the data (a host that serves
     * no `data/`) there is no simple view, and the dialog shows the raw parameters as before.
     */
    const simpleMode = $derived(input.paramset === 'MASTER' && stores.meta.available);
    const easy = $derived(simpleMode && !input.expertView);
    /** Every parameter a field of the simple view reads or writes. */
    const simpleParams = $derived(
        paramSet((simpleView?.groups ?? []).flatMap((group) => group.fields.flatMap((field) => field.params))),
    );
    const easyParams = $derived(input.expertView && simpleMode ? simpleParams : paramSet([]));
    /** The parameters the CCU's form keeps to its expert users; they are in the expert view here. */
    const formExpertParams = $derived(
        paramSet((simpleView?.expert ?? []).filter((entry) => entry.reason === 'expert').map((entry) => entry.param)),
    );
    /**
     * The device editors of task 10 in the easy mode: beside the CCU's form they draw only what the form has not. The
     * form wins for a parameter both know (B-119): it has the WebUI's words, order and help, while the editor of named
     * options drew the whisper mode of a radiator thermostat far below it as "active / inactive". The expert view shows none of them (task 67): it is the raw values and nothing
     * else, so what a reader sees there is exactly what the paramset holds.
     */
    const shownEditors = $derived(
        input.expertView
            ? []
            : easy && simpleView?.source === 'form'
              ? editorsBesideForm(editors, simpleParams, formExpertParams)
              : editors,
    );
    /**
     * Task 127 in the simple view: a display's text lines are written in the display's own character set and length,
     * which homematic-device-config's text field does not know. They stay the Homematic Manager's own rows, under the
     * form, and leave the form.
     */
    const textFields = $derived(easy ? fields.filter((field) => field.text !== undefined && field.visible) : []);
    const editorCovered = $derived(
        paramSet([...coveredParameters(shownEditors), ...textFields.map((field) => field.name)]),
    );
    /**
     * The simple view's groups as the form draws them: without the fields an editor above draws (the generic view of a
     * thermostat would list its week programme a second time), and with the parameter ids beside the words - the
     * Homematic Manager is a tool for people who want to know which parameter they set (decided 2026-12-11).
     */
    const easyGroups = $derived(
        (simpleView?.groups ?? []).map((group) => ({
            ...group,
            fields: group.fields.filter(
                (field) => field.params.length === 0 || !field.params.every((param) => editorCovered.has(param)),
            ),
        })),
    );
    /** Task 110: the power meter's thresholds in watts in the simple view too. */
    const easyForm = $derived(
        input.description ? withPowerScale(easyGroups, input.description, merged(), deviceType) : undefined,
    );
    $effect(() => {
        if (input.active && input.paramset === 'MASTER') {
            void stores.meta.loadPresets();
        }
    });

    /** Task 118: a mode changed while the channel has links - it warns, in the dialog and in the write preview. */
    const modeParams = $derived(input.paramset === 'MASTER' ? modeParameters(input.description) : []);
    const modeWarning = $derived.by(() => {
        const changedModes = changedModeParameters(modeParams, input.original, input.edited);
        if (changedModes.length === 0 || input.modePeers === undefined) return undefined;
        const type = index?.get(input.address)?.PARENT_TYPE ?? '';
        const peers = modeBlockingPeers(input.address, type, input.modePeers);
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
     * The MASTER metadata of task 9 - order, conditional visibility, option presets and the
     * cross-validation rules - recomputed as the values change, because a rule that hides a
     * parameter depends on what another one holds right now.
     */
    $effect(() => {
        const current = input.description;
        if (!input.active || !current || input.paramset !== 'MASTER' || channelType === '') {
            view = undefined;
            channelModeRequest = undefined;
            return;
        }
        const values = merged();
        const channel = masterChannel(input.interfaceName, input.address);
        void stores.meta.masterView(channelType, current, values, input.formId, channel).then((result) => {
            view = result;
        });
    });

    /** Task 135: the simple view, recomputed with the values (a rule of the form hides a field by another's value). */
    let simpleToken = 0;
    $effect(() => {
        const current = input.description;
        if (!input.active || !current || input.paramset !== 'MASTER' || channelType === '' || !stores.meta.available) {
            simpleView = undefined;
            return;
        }
        const token = (simpleToken += 1);
        const request = {
            description: current,
            values: merged(),
            channelType,
            language: stores.i18n.language,
            paramsetId: input.paramsetId,
            channel: masterChannel(input.interfaceName, input.address),
        };
        void stores.meta.simple.paramset(request).then((result) => {
            if (token === simpleToken) {
                simpleView = result;
            }
        });
    });

    return {
        get channelType() {
            return channelType;
        },
        get deviceType() {
            return deviceType;
        },
        get view() {
            return view;
        },
        get simpleView() {
            return simpleView;
        },
        get simpleMode() {
            return simpleMode;
        },
        get easy() {
            return easy;
        },
        get description() {
            return input.description;
        },
        get fields() {
            return fields;
        },
        get shownFields() {
            return shownFields;
        },
        get textFields() {
            return textFields;
        },
        get editors() {
            return editors;
        },
        get shownEditors() {
            return shownEditors;
        },
        get editorContext() {
            return editorContext;
        },
        get easyForm() {
            return easyForm;
        },
        get easyParams() {
            return easyParams;
        },
        get modeParams() {
            return modeParams;
        },
        get warnings() {
            return warnings;
        },
        merged,
        reset: () => {
            simpleToken += 1;
            simpleView = undefined;
        },
    };
}
