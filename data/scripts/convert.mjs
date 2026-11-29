/**
 * Convert the pinned openccu-data artifacts in `data/upstream/` into the runtime format defined by
 * `packages/core/src/data/types.ts` and write it to `data/dist/` (committed).
 *
 * Sources and precedence, per output:
 *
 *   profiles/<RECEIVER_TYPE>.json
 *     1. `profiles/<RECEIVER_TYPE>.json.gz`  - wins for params, de and en name and description.
 *        Its extractor evaluates the WebUI's Tcl, so its numbers are the trustworthy ones.
 *     2. `easymode_extract.channel_metadata[*].sender_types[*]` - adds the sender types and
 *        profiles (1) does not cover (494 senders, 2409 profiles) and is the only source of
 *        `name_key`, which becomes `LinkProfile.key`. Its values are raw Tcl and are resolved by
 *        `lib/constraints.mjs`.
 *     3. `data/easymodes-2.7.1/localization/{de,en,tr}` (the 2.7.1 code's `www/easymodes`, task 84) -
 *        fills descriptions that neither has, and is the only source of Turkish (D-15).
 *
 *   translations/{de,en}.json
 *     `translation_custom/*.json` over `translation_extract.json.gz`.
 *   translations/tr.json
 *     `data/easymodes-2.7.1/localization/tr/{PNAME,GENERIC}.json`, restricted to keys that de and
 *     en actually have.
 */
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';

import {toConstraint} from './lib/constraints.mjs';
import {decodeLatin1Escapes, decodeLatin1EscapesDeep} from './lib/easymode-tcl.mjs';
import {legacyEasymodesDir, legacyLocalization, legacyProfiles, legacyReceiverTypes} from './lib/legacy.mjs';
import {
    dataDir,
    distDir,
    readSources,
    readUpstreamJson,
    removeDir,
    sha256,
    sortKeys,
    upstreamDir,
} from './lib/paths.mjs';
import {HMM_CROSS_VALIDATIONS} from './lib/cross-validations.mjs';
import {CROSS_VALIDATION_MESSAGES, identifierKey, labelKey, mergeMap, valueKey} from './lib/translations.mjs';
import {writeJson} from './lib/write-json.mjs';

const LANGUAGES = ['de', 'en', 'tr'];

/** @type {string[]} */
const warnings = [];
const warn = (message) => warnings.push(message);

const sources = readSources();
const easymode = readUpstreamJson('easymode_extract.json.gz');
const extract = readUpstreamJson('translation_extract.json.gz');
const aliases = readUpstreamJson('profiles/_receiver_type_aliases.json');
// task 62 (D-54): the CCU easy mode's forms, extracted from the WebUI by scripts/easymode-controls.mjs
const easymodeControlsFile = path.join(dataDir, 'extracted', 'easymode_controls.json.gz');
const easymodeControls = existsSync(easymodeControlsFile)
    ? /** @type {{source: string, timeSelectors: Record<string, object[]>, receivers: Record<string, Record<string, Record<string, object[]>>>, master?: Record<string, object[]>, masterBranches?: Record<string, object[]>, masterByParamsetId?: Record<string, object>, optionPresets?: Record<string, {allowCustom: boolean, presets: Array<{value: number, template: string}>}>, optionStrings?: Record<string, Record<string, string>>}} */ (
          JSON.parse(gunzipSync(readFileSync(easymodeControlsFile)).toString('utf8'))
      )
    : undefined;
let profilesWithControls = 0;
const custom = Object.fromEntries(
    Object.keys(sources.openccuData.files)
        .filter((file) => file.startsWith('translation_custom/'))
        .map((file) => [path.basename(file, '.json'), readUpstreamJson(file)]),
);

const profileTypes = readdirSync(path.join(upstreamDir, 'profiles'))
    .filter((file) => file.endsWith('.json.gz'))
    .map((file) => file.slice(0, -'.json.gz'.length));
/**
 * Task 127: a receiver type the easymode extract has senders for counts even without a profiles
 * file - openccu-data's two extractors need not agree on a new set such as the homebrew devices'
 * FAN, SERVO or SIGNAL_LEDHB, and a receiver type left out here is one the app cannot link to. With
 * 2026.9.1 the two lists are the same 65 types, so this changes nothing today.
 */
const easymodeTypes = Object.entries(easymode.channel_metadata)
    .filter(([, meta]) => Object.keys(meta.sender_types ?? {}).some((sender) => sender !== '_MASTER'))
    .map(([type]) => type);
const receiverTypes = [...new Set([...profileTypes, ...easymodeTypes])].sort();
/** @type {Record<string, Record<string, {profiles: Array<{id: number, name: Record<string, string>, description: Record<string, string>, params: Record<string, object>}>}>>} */
const profileFiles = Object.fromEntries(
    receiverTypes.map((type) => [
        type,
        profileTypes.includes(type) ? readUpstreamJson(`profiles/${type}.json.gz`) : {},
    ]),
);

// ---------------------------------------------------------------- translations

/** @type {Record<string, {language: string, channelTypes: Record<string, string>, deviceModels: Record<string, string>, parameters: Record<string, string>, parameterValues: Record<string, string>, parameterHelp: Record<string, string>, uiLabels: Record<string, string>}>} */
const translations = {};
for (const language of ['de', 'en']) {
    const pick = (name) => extract[`${name}_${language}`] ?? {};
    const pickCustom = (name) => custom[`${name}_${language}`] ?? {};
    translations[language] = {
        language,
        channelTypes: mergeMap(identifierKey, pick('channel_types'), pickCustom('channel_types'), warn),
        deviceModels: mergeMap(identifierKey, pick('device_models'), pickCustom('device_models'), warn),
        parameters: mergeMap(identifierKey, pick('parameters'), pickCustom('parameters'), warn),
        parameterValues: mergeMap(valueKey, pick('parameter_values'), pickCustom('parameter_values'), warn),
        parameterHelp: mergeMap(identifierKey, pick('parameter_help'), pickCustom('parameter_help'), warn),
        uiLabels: mergeMap(labelKey, pick('ui_labels'), pickCustom('ui_labels'), warn),
    };
}

/**
 * Make sure every `labelKey` / `errorKey` the pipeline emits resolves in `uiLabels`. openccu-data
 * keeps a handful of them in `parameters` instead, and the three cross-validation messages exist
 * nowhere upstream.
 *
 * @param {string} key
 * @returns {string} the lower-cased key, guaranteed to be present in uiLabels where possible
 */
function useLabelKey(key) {
    const lower = labelKey(key);
    for (const language of ['de', 'en']) {
        const t = translations[language];
        if (lower in t.uiLabels) continue;
        const message = CROSS_VALIDATION_MESSAGES[key]?.[language];
        if (message !== undefined) {
            t.uiLabels[lower] = message;
            continue;
        }
        const fromParameters = t.parameters[identifierKey(key)];
        if (fromParameters !== undefined) t.uiLabels[lower] = fromParameters;
    }
    if (!(lower in translations.de.uiLabels)) warn(`label key without a translation: ${key}`);
    return lower;
}

// ---------------------------------------------------------------- link profiles

/** Descriptions from the 2.x tree: receiverType -> senderType -> language -> profile id -> text. */
const legacyDescriptions = new Map();
for (const receiverType of legacyReceiverTypes()) {
    /** @type {Record<string, Record<string, Record<number, string>>>} */
    const perSender = {};
    for (const language of LANGUAGES) {
        const file = legacyLocalization(language, receiverType);
        if (!file) continue;
        for (const [senderType, entries] of Object.entries(file)) {
            for (const [key, text] of Object.entries(entries)) {
                const match = /^description_(\d+)$/u.exec(key);
                if (!match || typeof text !== 'string' || text === '') continue;
                perSender[senderType] ??= {};
                perSender[senderType][language] ??= {};
                perSender[senderType][language][Number(match[1])] = text;
            }
        }
    }
    legacyDescriptions.set(receiverType, perSender);
}
/** Turkish profile names: the 2.x code looked the profile's name key up in GENERIC.json. */
const legacyGeneric = Object.fromEntries(LANGUAGES.map((l) => [l, legacyLocalization(l, 'GENERIC') ?? {}]));

/** The 2.x profile files, the fallback for the name key of profiles `easymode_extract` does not have. */
const legacyKeys = new Map();
for (const receiverType of legacyReceiverTypes()) {
    for (const [senderType, byId] of Object.entries(legacyProfiles(receiverType))) {
        for (const [id, profile] of Object.entries(byId)) {
            // A few 2.x keys are unevaluated Tcl (`dimmer_on} / \${light_stairway`); ignore those.
            if (typeof profile.name === 'string' && /^[a-z][\w]*$/iu.test(profile.name)) {
                legacyKeys.set(`${receiverType}/${senderType}#${id}`, profile.name);
            }
        }
    }
}

/** @param {Record<string, string|undefined>} candidates */
function localized(candidates) {
    /** @type {Record<string, string>} */
    const out = {};
    for (const language of LANGUAGES) {
        const value = candidates[language];
        // B-90: openccu-data's profiles and the 2.7.1 localization keep the WebUI's %XX escapes
        if (typeof value === 'string' && value.trim() !== '') out[language] = decodeLatin1Escapes(value);
    }
    return out;
}

/** @param {Record<string, object>} params */
function convertParams(params, where) {
    /** @type {Record<string, object>} */
    const out = {};
    for (const name of Object.keys(params).sort()) {
        // `UI_DEFINITION_n_m` is not a device parameter but the label of a WebUI radio button
        // ("gekippt oder ganz offen"); openccu-data's profiles extractor drops it as well.
        if (name.startsWith('UI_DEFINITION_')) continue;
        const constraint = toConstraint(params[name]);
        if (constraint === undefined) {
            warn(`unresolvable constraint dropped: ${where} ${name} = ${JSON.stringify(params[name])}`);
            continue;
        }
        out[name] = constraint;
    }
    return out;
}

let profileCount = 0;
let profilesFromEasymodeOnly = 0;
/** @type {Record<string, object>} */
const receiverProfiles = {};

for (const receiverType of receiverTypes) {
    const fromProfiles = profileFiles[receiverType];
    const fromEasymode = easymode.channel_metadata[receiverType]?.sender_types ?? {};
    const senderTypes = [
        ...new Set([...Object.keys(fromProfiles), ...Object.keys(fromEasymode).filter((s) => s !== '_MASTER')]),
    ].sort();

    /** @type {Record<string, object[]>} */
    const senders = {};
    /** @type {Record<string, object>} */
    const senderMetadata = {};

    for (const senderType of senderTypes) {
        const byId = new Map();
        for (const profile of fromEasymode[senderType]?.profiles ?? []) byId.set(profile.id, {easymode: profile});
        for (const profile of fromProfiles[senderType]?.profiles ?? []) {
            byId.set(profile.id, {...byId.get(profile.id), profiles: profile});
        }

        const legacyText = legacyDescriptions.get(receiverType)?.[senderType] ?? {};
        /** @type {object[]} */
        const list = [];
        for (const id of [...byId.keys()].sort((a, b) => a - b)) {
            const {easymode: e, profiles: p} = byId.get(id);
            const where = `${receiverType}/${senderType}#${id}`;
            const key = e?.name_key ?? legacyKeys.get(where) ?? `profile_${id}`;
            if (!p) profilesFromEasymodeOnly += 1;

            const name = localized({
                de: p?.name?.de ?? translations.de.parameters[identifierKey(key)],
                en: p?.name?.en ?? translations.en.parameters[identifierKey(key)],
                tr: legacyGeneric.tr?.[key],
            });
            const description = localized({
                de: p?.description?.de || e?.description || legacyText.de?.[id],
                en: p?.description?.en || legacyText.en?.[id],
                tr: legacyText.tr?.[id],
            });
            // B-90: the easymodes' localization files escape their labels as %XX as well
            const controls = decodeLatin1EscapesDeep(
                easymodeControls?.receivers[receiverType]?.[senderType]?.[String(id)],
            );
            if (controls) profilesWithControls += 1;
            list.push({
                id,
                key,
                name,
                description,
                params: convertParams(p?.params ?? e?.params ?? {}, where),
                ...(controls ? {controls} : {}),
            });
            profileCount += 1;
        }
        senders[senderType] = list;

        const metadata = fromEasymode[senderType];
        /** @type {Record<string, unknown>} */
        const meta = {};
        if (metadata?.parameter_order) meta.parameterOrder = metadata.parameter_order;
        if (metadata?.option_presets) meta.optionPresets = sortKeys(metadata.option_presets);
        if (metadata?.subsets) {
            meta.subsets = metadata.subsets.map((subset) => ({
                id: subset.id,
                key: subset.name_key,
                optionValue: subset.option_value,
                params: subset.member_params,
                values: subset.values,
            }));
        }
        if (Object.keys(meta).length > 0) senderMetadata[senderType] = meta;
    }

    receiverProfiles[receiverType] = {
        receiverType,
        senders: sortKeys(senders),
        ...(Object.keys(senderMetadata).length > 0 ? {senderMetadata: sortKeys(senderMetadata)} : {}),
    };
}

// ---------------------------------------------------------------- master metadata, presets, rules

/** @type {Record<string, object>} */
const masterMetadata = {};
for (const [channelType, meta] of Object.entries(easymode.channel_metadata)) {
    const master = meta.sender_types?._MASTER;
    if (!master) continue;
    /** @type {Record<string, unknown>} */
    const entry = {channelType};
    if (master.parameter_order) entry.parameterOrder = master.parameter_order;
    if (master.conditional_visibility) {
        entry.conditionalVisibility = master.conditional_visibility.map((rule) => ({
            trigger: rule.trigger,
            triggerValue: rule.trigger_value,
            show: rule.show,
        }));
    }
    if (master.option_presets) entry.optionPresets = sortKeys(master.option_presets);
    if (master.parameter_groups) {
        entry.parameterGroups = master.parameter_groups.map((group) => ({
            id: group.id,
            ...(group.label_key ? {labelKey: useLabelKey(group.label_key)} : {}),
            parameters: group.parameters,
        }));
    }
    masterMetadata[channelType] = entry;
}

// task 63 (D-55): the CCU's MASTER form of each HmIP channel type, extracted from the WebUI
let masterFormCount = 0;
for (const [channelType, controls] of Object.entries(easymodeControls?.master ?? {})) {
    // task 75: where the WebUI picks the form by the channel's `channelMode`, the device type or the
    // channel number, each way with its own controls; `controls` stays the union for the rest
    const branches = easymodeControls?.masterBranches?.[channelType];
    masterMetadata[channelType] = {
        ...(masterMetadata[channelType] ?? {channelType}),
        controls,
        ...(branches === undefined ? {} : {branches}),
    };
    masterFormCount += 1;
}

// task 64: the MASTER forms the WebUI picks by paramset id (`getParamsetId`), and which of them show
// the channel's internal key; the app looks here first and at the channel type after
const masterForms = {
    $comment:
        'The CCU MASTER forms keyed by paramset id (task 64), extracted by scripts/easymode-controls.mjs from the WebUI easymode TCL; HMSL, see NOTICE.md.',
    ...(easymodeControls === undefined ? {} : {source: easymodeControls.source}),
    byParamsetId: sortKeys(easymodeControls?.masterByParamsetId ?? {}),
};

// B-82: an option set keeps the text the WebUI's page gets from `etc/options.tcl` as a template -
// the units already in (`1min`), each `${key}` left for the app to translate from `uiLabels` as the
// WebUI's JavaScript does (`${after} 1min` is "nach 1min"). The WebUI's own sets come from the
// extract of `etc/options.tcl`; openccu-data's set of the same id is replaced (its TIMEBASE_LONG
// mixed in DELAY's values, its DOOR_LOCK_TIME kept only the key), and the sets openccu-data alone
// has (the forms' inline `_INLINE_*` sets) take its label or key as the template.
/**
 * Where the WebUI lists one text for two values, hmm makes them distinct in the WebUI's own words -
 * the one deliberate deviation from `options.tcl` (B-82, maintainer 2026-09-30).
 *
 * @type {Record<string, Record<number, string>>}
 */
const OPTION_PRESET_FIXES = {
    // values 1 and 2 are both `${currentDetectionInactiveValueOutput1}` there, a key no language file
    // has ("because not in use not yet translated"); the WebUI's stringtable names all three
    CURRENTDETECTION_BEHAVIOR: {
        0: '${stringTableCurrentDetectionBehaviorActive}',
        1: '${stringTableCurrentDetectionBehaviorOutput1}',
        2: '${stringTableCurrentDetectionBehaviorOutput2}',
    },
};
const templateKeysOf = (template) => [...template.matchAll(/\$\{(\w+)\}/gu)].map((match) => match[1]);
/** Make a template's keys resolve in `uiLabels`: openccu-data's strings first, else the WebUI's own. */
function useTemplateKeys(template) {
    for (const key of templateKeysOf(template)) {
        const lower = labelKey(key);
        for (const language of ['de', 'en']) {
            const webui = easymodeControls?.optionStrings?.[language]?.[key];
            if (!(lower in translations[language].uiLabels) && webui !== undefined) {
                translations[language].uiLabels[lower] = webui;
            }
        }
        useLabelKey(key);
    }
    return template;
}
/** @type {Record<string, object>} */
const optionPresets = {};
const webuiOptionPresets = easymodeControls?.optionPresets ?? {};
for (const id of [...new Set([...Object.keys(easymode.option_presets), ...Object.keys(webuiOptionPresets)])].sort()) {
    const webui = webuiOptionPresets[id];
    const upstream = easymode.option_presets[id];
    const fixes = OPTION_PRESET_FIXES[id] ?? {};
    optionPresets[id] = {
        id,
        allowCustom: webui?.allowCustom ?? Boolean(upstream.allow_custom),
        presets: webui
            ? webui.presets.map((entry) => ({
                  template: useTemplateKeys(fixes[entry.value] ?? entry.template),
                  value: entry.value,
              }))
            : upstream.presets.map((entry) => ({
                  // a key openccu-data could not resolve (`\${motionDetectorOptionMotion_$operationMode}`)
                  // stays the text it is
                  template: useTemplateKeys(
                      entry.label ??
                          (/^\w+$/u.test(entry.label_key)
                              ? `\${${entry.label_key}}`
                              : entry.label_key.replace(/\\/gu, '')),
                  ),
                  value: entry.value,
              })),
    };
}
// a set that still shows one text for two values (in either language) is worth a look
for (const preset of Object.values(optionPresets)) {
    for (const language of ['de', 'en']) {
        const labels = preset.presets.map((entry) =>
            entry.template.replace(/\$\{(\w+)\}/gu, (_, key) => translations[language].uiLabels[labelKey(key)] ?? key),
        );
        const twice = labels.filter((label, index) => labels.indexOf(label) !== index);
        if (twice.length > 0)
            warn(`option preset ${preset.id} (${language}) lists ${[...new Set(twice)].join(', ')} twice`);
    }
}
// Drop references to presets that the extract does not define, so that every id in
// master-metadata.json resolves in option-presets.json.
for (const entry of Object.values(masterMetadata)) {
    if (!entry.optionPresets) continue;
    for (const [parameter, id] of Object.entries(entry.optionPresets)) {
        if (id in optionPresets) continue;
        warn(`master-metadata: ${entry.channelType}.${parameter} references undefined preset ${id}`);
        delete entry.optionPresets[parameter];
    }
}
for (const receiver of Object.values(receiverProfiles)) {
    for (const [senderType, meta] of Object.entries(receiver.senderMetadata ?? {})) {
        if (!meta.optionPresets) continue;
        for (const [parameter, id] of Object.entries(meta.optionPresets)) {
            if (id in optionPresets) continue;
            warn(`${receiver.receiverType}/${senderType}.${parameter} references undefined preset ${id}`);
            delete meta.optionPresets[parameter];
        }
    }
}

const crossValidations = [...easymode.cross_validations.rules, ...HMM_CROSS_VALIDATIONS].map((rule) => {
    const base = {id: rule.id, rule: rule.rule, errorKey: useLabelKey(rule.error_key)};
    if (rule.rule === 'between') {
        return {...base, param: rule.param, minParam: rule.min_param, maxParam: rule.max_param};
    }
    return {...base, paramA: rule.param_a, paramB: rule.param_b};
});

// ---------------------------------------------------------------- turkish fallback (D-15)

const turkish = {
    language: 'tr',
    channelTypes: {},
    deviceModels: {},
    parameters: {},
    parameterValues: {},
    parameterHelp: {},
    uiLabels: {},
};
{
    const parameterNames = legacyLocalization('tr', 'PNAME') ?? {};
    const generic = legacyGeneric.tr ?? {};
    let dropped = 0;
    for (const [rawKey, text] of [...Object.entries(parameterNames), ...Object.entries(generic)]) {
        if (typeof text !== 'string' || text === '') continue;
        const asParameter = identifierKey(rawKey);
        const asLabel = labelKey(rawKey);
        if (asParameter in translations.de.parameters || asParameter in translations.en.parameters) {
            turkish.parameters[asParameter] = text;
        } else if (asLabel in translations.de.uiLabels || asLabel in translations.en.uiLabels) {
            turkish.uiLabels[asLabel] = text;
        } else {
            dropped += 1;
        }
    }
    for (const [key, texts] of Object.entries(CROSS_VALIDATION_MESSAGES)) turkish.uiLabels[labelKey(key)] = texts.tr;
    if (dropped > 0) warn(`tr: ${dropped} legacy key(s) dropped, no de/en counterpart`);
}

// ---------------------------------------------------------------- device icons

/** @type {Record<string, string>} */
const deviceIcons = {};
/**
 * Pictures the WebUI gives a type that the extract does not map. The HmIP-RFUSB's device (the
 * central's radio module, like the RPI-RF-MOD and the HmIP-CCU3) shows the CCU3 picture in the WebUI
 * since OpenCCU-Base #210.
 */
const HMM_DEVICE_ICONS = {'HmIP-RFUSB': 'CCU3.png'};
const iconSources = {...extract.device_icons, ...(custom.device_icons ?? {}), ...HMM_DEVICE_ICONS};
for (const [rawType, file] of Object.entries(iconSources)) {
    const type = identifierKey(rawType);
    // The contract wants the bare file name; ten upstream entries sit in the CCU's `coupling/`
    // subdirectory, which `scripts/icons-from-ccu.mjs` retries for.
    const name = file.split('/').pop();
    if (type in deviceIcons && deviceIcons[type] !== name) warn(`device icon collision for ${type}`);
    deviceIcons[type] = name;
}

// ---------------------------------------------------------------- manifest

/** @param {(file: string) => boolean} match */
function bundleHash(match) {
    const lines = Object.entries(sources.openccuData.files)
        .filter(([file]) => match(file))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([file, hash]) => `${file} ${hash}`);
    return sha256(lines.join('\n'));
}

const legacyTurkishDir = path.join(legacyEasymodesDir, 'localization', 'tr');
const legacyFiles = readdirSync(legacyTurkishDir)
    .sort()
    .map((file) => sha256(readFileSync(path.join(legacyTurkishDir, file))));

const manifestSources = [
    {
        name: 'openccu-data/easymode_extract',
        version: sources.openccuData.version,
        url: sources.openccuData.baseUrl + 'easymode_extract.json.gz',
        sha256: sources.openccuData.files['easymode_extract.json.gz'],
    },
    {
        name: 'openccu-data/translation_extract',
        version: sources.openccuData.version,
        url: sources.openccuData.baseUrl + 'translation_extract.json.gz',
        sha256: sources.openccuData.files['translation_extract.json.gz'],
    },
    {
        name: 'openccu-data/profiles',
        version: sources.openccuData.version,
        url: sources.openccuData.baseUrl + 'profiles/',
        sha256: bundleHash((file) => file.startsWith('profiles/')),
    },
    {
        name: 'openccu-data/translation_custom',
        version: sources.openccuData.version,
        url: sources.openccuData.baseUrl + 'translation_custom/',
        sha256: bundleHash((file) => file.startsWith('translation_custom/')),
    },
];
if (easymodeControls) {
    manifestSources.push({
        name: 'webui/easymode-controls',
        version: easymodeControls.source,
        url: 'https://github.com/hobbyquaker/homematic-manager/blob/master/data/scripts/easymode-controls.mjs',
        sha256: sha256(readFileSync(easymodeControlsFile)),
    });
}
if (legacyFiles.length > 0) {
    manifestSources.push({
        name: 'homematic-manager/legacy-easymode-localization',
        version: '2.7.1',
        url: 'https://github.com/hobbyquaker/homematic-manager/tree/2.7.1/www/easymodes/localization',
        sha256: sha256(legacyFiles.join('\n')),
    });
}

// `generatedAt` is kept from the previous run while the inputs are unchanged, so that re-running
// `npm run update` produces no diff (the update procedure in README.md relies on that).
const previous = existsSync(path.join(distDir, 'manifest.json'))
    ? JSON.parse(readFileSync(path.join(distDir, 'manifest.json'), 'utf8'))
    : undefined;
const sameInputs =
    previous !== undefined &&
    JSON.stringify(previous.sources) === JSON.stringify(manifestSources) &&
    JSON.stringify(previous.receiverTypes) === JSON.stringify(receiverTypes) &&
    JSON.stringify(previous.languages) === JSON.stringify(LANGUAGES);

const manifest = {
    generatedAt: sameInputs ? previous.generatedAt : new Date().toISOString(),
    sources: manifestSources,
    receiverTypes,
    languages: LANGUAGES,
};

// ---------------------------------------------------------------- write

// Only what the converter owns: dist/icons/ is produced by scripts/icons-subset.mjs and stays.
removeDir(path.join(distDir, 'profiles'));
removeDir(path.join(distDir, 'translations'));
let bytes = 0;
let files = 0;
const write = async (relative, value) => {
    bytes += await writeJson(path.join(distDir, relative), value);
    files += 1;
};

for (const [receiverType, value] of Object.entries(receiverProfiles)) {
    await write(`profiles/${receiverType}.json`, value);
}
await write('receiver-type-aliases.json', sortKeys(aliases));
await write('master-metadata.json', sortKeys(masterMetadata));
await write('master-forms.json', masterForms);
await write('option-presets.json', sortKeys(optionPresets));
await write('cross-validations.json', crossValidations);
if (easymodeControls) {
    await write('easymode-time-selectors.json', {
        source: easymodeControls.source,
        types: easymodeControls.timeSelectors,
    });
}
for (const language of ['de', 'en']) {
    await write(`translations/${language}.json`, {
        language,
        channelTypes: sortKeys(translations[language].channelTypes),
        deviceModels: sortKeys(translations[language].deviceModels),
        parameters: sortKeys(translations[language].parameters),
        parameterValues: sortKeys(translations[language].parameterValues),
        parameterHelp: sortKeys(translations[language].parameterHelp),
        uiLabels: sortKeys(translations[language].uiLabels),
    });
}
await write('translations/tr.json', {
    language: 'tr',
    channelTypes: sortKeys(turkish.channelTypes),
    deviceModels: sortKeys(turkish.deviceModels),
    parameters: sortKeys(turkish.parameters),
    parameterValues: sortKeys(turkish.parameterValues),
    parameterHelp: sortKeys(turkish.parameterHelp),
    uiLabels: sortKeys(turkish.uiLabels),
});
await write('device-icons.json', sortKeys(deviceIcons));
await write('manifest.json', manifest);

console.log(
    `dist/: ${files} files, ${(bytes / 1024).toFixed(0)} KiB, ${receiverTypes.length} receiver types, ` +
        `${profileCount} link profiles (${profilesFromEasymodeOnly} only in easymode_extract, ` +
        `${profilesWithControls} with the CCU easy mode's form), ` +
        `${Object.keys(masterMetadata).length} MASTER metadata entries (${masterFormCount} with the CCU's form), ` +
        `${Object.keys(masterForms.byParamsetId).length} MASTER forms by paramset id, ` +
        `${Object.keys(optionPresets).length} option presets, ${crossValidations.length} cross validations`,
);
if (warnings.length > 0) {
    const unique = [...new Set(warnings)];
    console.log(`${warnings.length} warning(s), ${unique.length} distinct:`);
    for (const message of unique) console.log(`  ${message}`);
}
