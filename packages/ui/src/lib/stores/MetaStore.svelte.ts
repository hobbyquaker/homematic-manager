import type {
    DataManifest,
    DataSource,
    Language,
    LinkProfile,
    LinkSenderMetadata,
    MasterChannel,
    MasterView,
    OptionPreset,
    Overrides,
    ReceiverTypeAliases,
    SimpleLinkView,
    TimeSelectorOption,
    Paramset,
    ParamsetDescription,
    Transport,
} from '@homematic-manager/core';
import {
    EasyModeEngine,
    SimpleViewEngine,
    applyPresetOverrides,
    TranslationLookup,
    resolveAlias,
    simpleLinkView,
} from '@homematic-manager/core';

import {TransportDataSource} from './dataSource.js';

export interface MetaStoreOptions {
    /** Injected by the tests; defaults to a {@link TransportDataSource} over the transport. */
    readonly source?: DataSource | undefined;
}

/**
 * The metadata layer of the paramset and link dialogs: labels, help texts, MASTER order and
 * visibility, option presets, cross-validation and the easy-mode profiles.
 *
 * 2.x had three sources for this - `stringtable.json` (90 kB, German only), `helpLinkParamset.json`
 * and the hand-converted `www/easymodes/` - and none of them covered HmIP (#22, #50, #119). All of
 * it now comes from the pipeline of task 9 through core's `EasyModeEngine` and `TranslationLookup`.
 * Everything degrades: without the data the labels are the CCU's identifiers, which is what the
 * dialog showed for an untranslated parameter before.
 */
export class MetaStore {
    /** The lookup for the current language; replaced (not mutated) when translations arrive. */
    lookup = $state(new TranslationLookup());
    /** True once the manifest answered - the About dialog shows what the data set is. */
    manifest = $state<DataManifest | undefined>(undefined);
    /** False when the host serves no `data/` root at all. */
    available = $state(false);
    /** The WebUI's dropdowns of typical values, by id; loaded on the first link dialog. */
    presets = $state<Record<string, OptionPreset>>({});
    /** Task 62: the easy mode's time selector presets, by selector type; loaded with the presets. */
    timeSelectors = $state<Record<string, TimeSelectorOption[]>>({});

    /** Task 135: homematic-device-config's overlay of the simple view and the receiver folders' aliases. */
    overrides = $state<Overrides>({});
    aliases = $state<ReceiverTypeAliases>({});

    readonly source: DataSource;
    readonly engine: EasyModeEngine;
    /**
     * homematic-device-config's simple view over the same data and engine: the easy forms of the paramset and link
     * dialogs (which fields, in which groups, with which words and controls).
     */
    readonly simple: SimpleViewEngine;

    #language: Language | undefined;
    #loading: Promise<void> | undefined;
    #simpleLoading: Promise<void> | undefined;

    constructor(transport: Transport, options: MetaStoreOptions = {}) {
        this.source = options.source ?? new TransportDataSource(transport);
        this.engine = new EasyModeEngine(this.source);
        this.simple = new SimpleViewEngine(this.source, this.engine);
    }

    /**
     * Loads the translations for a language, with `en` and `de` behind it so a missing German
     * string shows the English one rather than the raw identifier (D-15, #119).
     */
    async setLanguage(language: Language): Promise<void> {
        if (this.#language === language) {
            await this.#loading;
            return;
        }
        this.#language = language;
        const pending = (async () => {
            const fallbacks: Language[] = ['en', 'de'];
            const wanted: Language[] = [language, ...fallbacks.filter((code) => code !== language)];
            const loaded = await Promise.all(wanted.map((code) => this.source.translations(code)));
            // #175: the shell may have switched the language again while these tables were read
            if (this.#language !== language) {
                return;
            }
            const [primary, ...rest] = loaded;
            this.lookup = new TranslationLookup(primary, ...rest);
            this.available = loaded.some((entry) => entry !== undefined);
            this.manifest = await this.source.manifest();
        })();
        this.#loading = pending;
        await pending;
    }

    /**
     * The option presets, loaded once. The link dialog needs them before it can draw a row. They carry the overlay's
     * deliberate deviations from the WebUI (`Overrides.presets`, e.g. "Enter value" on the blind levels), as
     * homematic-device-config's own engines apply them: `simpleLinkView` and `linkFields` take the presets as given.
     */
    async loadPresets(): Promise<Record<string, OptionPreset>> {
        if (Object.keys(this.presets).length === 0) {
            const [presets, timeSelectors, overrides] = await Promise.all([
                this.source.optionPresets(),
                this.source.timeSelectors(),
                this.#loadOverrides(),
            ]);
            this.presets = applyPresetOverrides(presets, overrides);
            this.timeSelectors = timeSelectors;
        }
        return this.presets;
    }

    #overridesLoading: Promise<Overrides> | undefined;

    /** The overlay, read once for the presets and the simple view alike. */
    #loadOverrides(): Promise<Overrides> {
        this.#overridesLoading ??= this.source.overrides?.() ?? Promise.resolve({});
        return this.#overridesLoading;
    }

    /** Task 135: what {@link linkView} needs besides the profiles - the overlay, the aliases, the presets. Once. */
    loadSimple(): Promise<void> {
        this.#simpleLoading ??= (async () => {
            const [overrides, aliases] = await Promise.all([
                this.#loadOverrides(),
                this.source.receiverTypeAliases(),
                this.loadPresets(),
            ]);
            this.overrides = overrides;
            this.aliases = aliases;
        })();
        return this.#simpleLoading;
    }

    /**
     * Task 135: homematic-device-config's simple view of a link - the profiles on offer, the detected one, the chosen
     * profile's fields and the summary - from profiles the dialog has loaded already, so that it can follow every edit
     * without a read (`SimpleViewEngine.link` would resolve the profile types, and with them MASTER reads, each time).
     */
    linkView(input: {
        readonly profiles: readonly LinkProfile[];
        readonly receiverType: string;
        readonly values: Paramset;
        readonly metadata?: LinkSenderMetadata | undefined;
        readonly profileId?: number | undefined;
        readonly description: ParamsetDescription;
        readonly channelType: string;
    }): SimpleLinkView {
        return simpleLinkView({
            profiles: input.profiles,
            receiverType: resolveAlias(input.receiverType, this.aliases),
            values: input.values,
            ...(input.metadata === undefined ? {} : {metadata: input.metadata}),
            ...(input.profileId === undefined ? {} : {profileId: input.profileId}),
            context: {
                lookup: this.lookup,
                language: this.#language ?? 'en',
                presets: this.presets,
                timeSelectors: this.timeSelectors,
                overrides: this.overrides,
                description: input.description,
                channelType: input.channelType,
            },
        });
    }

    /**
     * The MASTER view of a channel type: order, visibility, presets and the failing rules; with the
     * form of `formId` (task 64, from {@link masterFormId}) over the channel type's where there is one,
     * drawn the way the WebUI draws it for `channel` - its device type, number and `channelMode` (task 75).
     */
    masterView(
        channelType: string,
        description: ParamsetDescription,
        values: Paramset = {},
        formId = '',
        channel?: MasterChannel,
    ): Promise<MasterView> {
        return this.engine.masterMetadataFor(channelType, description, values, formId, channel);
    }

    /** Task 64: the MASTER form a `getParamsetId` answer names, `''` when the data has none for it. */
    masterFormId(paramsetIdAnswer: string): Promise<string> {
        return paramsetIdAnswer === '' ? Promise.resolve('') : this.engine.masterFormId(paramsetIdAnswer);
    }

    profilesFor(receiverType: string, senderType: string): Promise<LinkProfile[]> {
        return this.engine.profilesFor(receiverType, senderType);
    }

    linkMetadataFor(receiverType: string, senderType: string): Promise<LinkSenderMetadata | undefined> {
        return this.engine.linkMetadataFor(receiverType, senderType);
    }

    /** The label of a parameter, `CHANNEL_TYPE|PARAM` first, then the bare name, then the name. */
    parameterLabel(param: string, channelType?: string): string {
        return this.lookup.parameter(param, channelType);
    }

    /** The label of a parameter of a MASTER paramset: a contact's positions are named by its description (hdc B-31). */
    masterParameterLabel(param: string, channelType: string | undefined, description: ParamsetDescription): string {
        return this.lookup.masterParameter(param, channelType, description);
    }

    parameterHelp(param: string, channelType?: string): string | undefined {
        return this.lookup.parameterHelp(param, channelType);
    }

    /** The label of one enum value; falls back to the `VALUE_LIST` name itself. */
    valueLabel(param: string, value: string, channelType?: string): string {
        return this.lookup.parameterValue(param, value, channelType);
    }

    /** B-80: the label of a `SPECIAL` value's id - `NOT_USED` reads "Unused" / "Nicht benutzt". */
    specialLabel(param: string, id: string, channelType?: string): string {
        return this.lookup.specialValue(param, id, channelType);
    }

    /**
     * The label of one enum value, or `undefined` when no language has one.
     *
     * `valueLabel` falls back to the value itself, which is right for a row that has to show
     * something and useless for the device editors of task 10: they have to tell "the string table
     * names this" from "the string table does not", because 586 of the value translations are keyed
     * by the index (`DISPLAY_INFORMATION|0`) rather than by the `VALUE_LIST` name (`TIME`).
     */
    valueLabelIfKnown(param: string, value: string, channelType?: string): string | undefined {
        const found = this.lookup.parameterValue(param, value, channelType);
        return found === value ? undefined : found;
    }

    channelTypeLabel(channelType: string): string {
        return this.lookup.channelType(channelType);
    }

    deviceModelLabel(deviceType: string): string {
        return this.lookup.deviceModel(deviceType);
    }

    /** A WebUI label by its own key - what the `${key}`s of `OptionPresetEntry.template` and `errorKey` name. */
    uiLabel(key: string): string {
        return this.lookup.uiLabel(key);
    }

    /**
     * B-112: a link's NAME or DESCRIPTION as the WebUI shows it - every `${key}` through the WebUI's string tables,
     * which homematic-device-config ships in `uiLabels` (`${deviceLinkOfGroup}1` reads "Verknüpfung durch Gruppe 1").
     * A key no table has stays as written. Only for showing: the raw text is what is edited and written back.
     */
    webuiText(text: string): string {
        return this.lookup.translateText(text).text;
    }
}
