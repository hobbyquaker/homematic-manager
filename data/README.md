# data

The device metadata of the Homematic Manager: pinned [openccu-data](https://github.com/SukramJ/openccu-data)
artifacts, the converter that turns them into the runtime format, and the committed result.

`dist/` is the only thing the application ever reads, through the `DataSource` interface of
[`packages/core/src/data/types.ts`](../packages/core/src/data/types.ts). That file is the contract;
this one explains where its content comes from and how to renew it.

This replaces the 2.x code's `www/easymodes`, `stringtable.json`, `helpLinkParamset.json`,
`deviceImages.json` and `tools/convert_*.js` (tag [`2.7.1`](https://github.com/hobbyquaker/homematic-manager/tree/2.7.1)).
What the switch gains and what it costs is measured in [COMPARISON.md](COMPARISON.md). The 2.7.1
easy modes themselves stay under [`easymodes-2.7.1/`](easymodes-2.7.1/): the converter still reads
them (below), and `legacy/` is gone since 3.0.0.

## What is in `dist/`

Currently 196 files, 9.3 MB, built from openccu-data **2026.9.1**.

| File | Type | Content |
| --- | --- | --- |
| `manifest.json` | `DataManifest` | version, URL and sha256 of every source, the receiver types, the languages |
| `profiles/<RECEIVER_TYPE>.json` | `ReceiverProfiles` | 65 files, 7.5 MB, 3521 link profiles over 725 receiver/sender combinations; the largest is `SHUTTER_VIRTUAL_RECEIVER.json` at 624 KB, the smallest `WS_TH.json` at 435 B. The core loads one file per receiver type, lazily |
| `receiver-type-aliases.json` | `ReceiverTypeAliases` | 3 receiver types that reuse another type's profiles |
| `master-metadata.json` | `Record<channelType, MasterMetadata>` | 130 KB, 64 channel types: display order, conditional visibility, option-preset assignment, parameter groups |
| `master-forms.json` | `MasterForms` | 90 KB, 72 MASTER forms keyed by paramset id, 9 of them with the channel's internal key |
| `option-presets.json` | `Record<id, OptionPreset>` | 89 dropdowns of typical values (`DELAY`: `${none}`/5s/…/1h plus a free value), each entry the WebUI's template (`${after} 1min`) |
| `cross-validations.json` | `CrossValidationRule[]` | 7 rules between parameters of one paramset (`DIM_MAX_LEVEL >= DIM_MIN_LEVEL`, …): 5 from openccu-data, then ours from `scripts/lib/cross-validations.mjs` (`COND_TX_THRESHOLD_HI >= _LO`, `TEMPERATURE_COMFORT >= TEMPERATURE_LOWERING`) |
| `translations/de.json`, `en.json` | `Translations` | 767 KB / 746 KB: 253 channel types, 488 device models, 2359 parameters, ~3040 parameter values, 167 help texts, ~5470 UI labels |
| `translations/tr.json` | `Translations` | 4 KB, the 2015 Turkish easy-mode strings as a fallback locale |
| `device-icons.json` | `DeviceIcons` | 535 device type → image file name |
| `icons/<name>.webp` | — | 121 images, 79 KB: the BidCos-only fallback subset for installations without a CCU |

Turkish profile names and descriptions do not live in `translations/tr.json` - a profile carries its
own `Localized` name and description, so they sit in `profiles/*.json` next to `de` and `en` (1050
names, 480 descriptions).

## Updating

1. Bump `version` in `sources.json` (the URLs derive from it).
2. `npm run fetch -- --sync-files --update-hashes` — brings the file list in line with the tag's tree
   (`--sync-files`: a new receiver type's `profiles/<TYPE>.json.gz` is listed, a dropped artifact
   removed; it prints both), downloads into `upstream/` and records the new sha256. Without
   `--update-hashes` a changed artifact is an error, which is the point of the pin. The list is
   explicit, so without `--sync-files` an artifact upstream added is simply not fetched - the
   homebrew devices' receiver types (`FAN`, `SERVO`, `AIRFLAP`, `JPWNDCTRL`, `SIGNAL_*HB`) would be.
3. `npm run convert` — rewrites `dist/profiles/`, `dist/translations/` and the top-level files.
   Read the warnings it prints: every value it could not resolve is listed.
4. `npm run compare-legacy` — refreshes `COMPARISON.md` against `easymodes-2.7.1/`.
5. Review `git diff data/dist`. The output is Prettier-formatted two-space JSON with sorted keys, so
   a real change is visible; `manifest.json` keeps its `generatedAt` when nothing else moved, and a
   second `npm run update` therefore produces no diff at all.
6. Commit `sources.json` and `dist/` together.

`npm run update` is steps 2 and 3 (without `--update-hashes`). `npm run icons-subset` is not part of
it: it needs `sharp` and a CCU's picture directory, and its output changes only when the images do.

`upstream/` is git-ignored. `npm test` and everything the app does read `dist/` only, so a fresh
checkout never needs to fetch anything.

## Where each value comes from

Three sources overlap, and they do not agree. The order below is what the converter applies.

### Link profiles

The receiver types are those of either source: a type the easymode extract has senders for
counts without a profiles file too (task 127; with 2026.9.1 both list the same 65).

1. **`profiles/<RECEIVER_TYPE>.json.gz`** wins for the parameter constraints and for the German and
   English name and description. Its extractor evaluates the WebUI's Tcl, so its numbers are the
   trustworthy ones. It covers 1113 profiles.
2. **`easymode_extract.json.gz`** adds the 494 sender types and 2408 profiles the profiles files do
   not have, and is the only source of `name_key`, which becomes `LinkProfile.key`. Its values are
   still literal Tcl, so the converter resolves them: trailing comments (`149 ;# match with profile
   4`), word booleans, Tcl lists (`{3 4}`) and jump-target substitutions
   (`[subst {$ON_DELAY $OFF_DELAY}]`). The symbol table for the last one was derived from the 1082
   profiles both sources describe, by aligning every token with the number the profiles extractor
   produced for it; `test/constraints.test.mjs` re-derives it and shows both sources agree on 99 % of
   the ~25 000 shared constraints. A value that still does not resolve is **dropped**, not shipped -
   a half-resolved constraint would end up in a `putParamset`.
3. **`easymodes-2.7.1/`** (the 2.7.1 code's `www/easymodes`) fills descriptions the first two have
   none for, supplies every Turkish string, and supplies the name key of the ten profiles that
   only exist in the profiles files.

### The CCU easy mode's form of each profile

Neither source says which parameters the CCU's easy mode puts on a profile's form; that is only in
the WebUI's `set_htmlParams` Tcl, which builds each form by hand. `scripts/easymode-controls.mjs`
reads it out of a WebUI easymode tree (`/www/config/easymodes`, copied from a CCU or OpenCCU) into
the committed `extracted/easymode_controls.json.gz`, and the converter adds it to each profile as
`controls`: the form's controls in the WebUI's order - a time selector over a `*_TIME_BASE` /
`*_TIME_FACTOR` pair with its preset type, a combo box with its option set, a subset choice - with
the WebUI's own row label where it could be resolved and the parameters an `info exists` branch asks
for (`requires`). The time selectors' presets go to `easymode-time-selectors.json`. The current
extract is from OpenCCU-Base 3.89.13 (`b10f75e`, its `src/webui/www/config/easymodes` and
`src/webui/www/webui/js/lang`; task 116 - since OpenCCU-Base carries OpenCCU's WebUI patches natively,
its tree gives the same forms as OpenCCU 3.89.8.20260719's running `/www` did before): 609 easymodes,
2205 profiles with a form; the rest keep the
dialog's full list. Unlike `upstream/`, `extracted/` is committed, because it cannot be downloaded.

The combo boxes' **option sets** come from the same tree: `proc option` in `etc/options.tcl`,
each entry the text the WebUI's page gets - the units of `EnterFreeValue.tcl` substituted (`1$m` is
`1min`, the same in every language), each `${key}` left for the app to translate from `uiLabels`
(`${after} 1min` is "nach 1min"), sorted as `get_ComboBox2` sorts them, the "enter value" entries
as `allowCustom`. They replace openccu-data's sets of the same id (its `DOOR_LOCK_TIME` kept only the
key, its `TIMEBASE_LONG` mixed in DELAY's values); openccu-data's inline `_INLINE_*` sets stay, their
label or key as the template. The one deliberate deviation is in `convert.mjs`'s
`OPTION_PRESET_FIXES`: `CURRENTDETECTION_BEHAVIOR` names values 1 and 2 alike in the WebUI, hmm
names all three from the WebUI's stringtable. The converter warns about any set that still lists one
text twice.

The same script reads the **MASTER forms** of the HmIP channel types: the
`set_htmlParams` of `hmip/<CHANNEL_TYPE>.tcl` and the procedure of `etc/hmipChannelConfigDialogs.tcl`
it calls (`getKeyTransceiver`, `getDimmerVirtualReceiver`, ...), into `master-metadata.json` as
`controls` for that channel type - 64 channel types, 368 controls, a time being the `X_UNIT` /
`X_VALUE` pair behind `getComboBox ... "<type>"` + `getTimeUnitComboBox*`. Their labels are mostly
the WebUI's own `stringTable...` keys, so the script also takes `--webui-lang` (the
`/www/webui/js/lang` directory, whose strings are %XX-escaped ISO-8859-1).

Where a form's `set_htmlParams` chooses what to draw by something the description does not say, the
channel type also gets **`branches`**: one entry per way through its `if` / `elseif` / `else`
chains, with the tests that lead there (`when`, all of which hold) and that way's own `controls`. The
tests read are the channel's `channelMode` metadata (the blind actuators' `blind` / `shutter`), the
device type (equal, or containing a part) and the channel number, each possibly negated; a chain on
anything else (a firmware version) stays whole. OpenCCU 3.89.8 and OpenCCU-Base 3.89.13 have five such forms:
`BLIND_VIRTUAL_RECEIVER`, `BLIND_TRANSMITTER`, `ACCELERATION_TRANSCEIVER` (HmIP-DLP),
`ENERGIE_METER_TRANSMITTER` (HmIP-ESI, HmIP-ESI-IND by channel) and `KEY_TRANSCEIVER` (an HmIP-ASIR's
sabotage contact has no form). `controls` stays the union of the ways, each control once, from its
first way.

The forms the WebUI picks by **paramset id** go to `master-forms.json`: the app asks
`getParamsetId(address, MASTER)` and, as `ic_deviceparameters.cgi` does, takes that id's form before
the channel type's - the BidCos channel and device forms (`easymodes/<paramid>.tcl`: `getCheckBox
$DEVICE '$param'`, `getTextField $CHANNEL '$param'`, `getComboBox $param $prn`) and the HmIP
device-specific ones (`hmip/<paramid>.tcl`), each with the procedures of the `etc/` files it sources.
A form that sets `internalKey` shows the channel's own button as a link profile (the LINK paramset of
the channel with itself, drawn with the easymode it sources): it gets `internalKey: {receiverType}`,
and the `<paramid>Params.tcl` beside it adds its expert parameters (a dual-white controller keeps it in `<paramid>_intkey.tcl`). 71 ids, 464 controls; the BidCos
forms that are their own JavaScript (the pulse sensor, the smoke detector, the EM8 remote) have no
controls and keep the dialog's full list.

### Which profiles a link gets

The WebUI does not open `<RECEIVER_TYPE>/<SENDER_TYPE>.tcl` by the link's channel types. It opens
`linkHmIP_<RECEIVER_TYPE>.tcl` for an HmIP receiver, or the `<paramid>.tcl` a BidCos receiver's LINK
paramset id names, and those choose the folder and the sender file: a wired blind actuator run as a
shutter takes `SHUTTER_VIRTUAL_RECEIVER`, an input of a wired input module
(`MULTI_MODE_INPUT_TRANSMITTER`) the file of its `CHANNEL_OPERATION_MODE`, a rotary control the one of
its channel, a wired actuator `HMW_<TYPE>` with the sender's `INPUT_TYPE`, and so on.
`scripts/easymode-links.mjs` reads those rules out of a WebUI easymode tree into the committed
`extracted/easymode_links.json` (its `pairs`, `dispatchers`, `hmip` and `bidcos` tables, and since task 109 the `senders` forms with their `weatherTexts`);
`packages/core/src/easymodes/linkTypes.ts` follows them, and its test fails for every rule or pair of
the extract it does not follow or `dist/profiles` does not ship. The current extract is from
OpenCCU-Base's `www/config/easymodes`: 705 pairs, 28 dispatchers, 27 `linkHmIP` files.

### Translations

**`translation_custom/*.json` over `translation_extract.json.gz`.** openccu-data's `NOTICE.md` calls
the custom files "hand-curated translation overrides", and they are the newer, corrected texts; they
also are the only MIT-licensed part of the data. The 2.x localisation contributes only Turkish, and
only keys that German or English actually have, so the fallback never invents an identifier.

### Keys

`translations/*.json` uses the CCU's own identifiers, as the contract asks:

| Map | Key | Upstream |
| --- | --- | --- |
| `channelTypes` | `DIMMER` | `dimmer` |
| `deviceModels` | `HM-LC-SW1-FM`, `263_130` | `hm-lc-sw1-fm`, `263 130` |
| `parameters` | `LONG_ON_TIME`, `DIMMER\|LEVEL` | `long_on_time`, `dimmer\|level` |
| `parameterValues` | `ACTION_TYPE\|JUMP_TO_TARGET` | `action_type=jump_to_target` |
| `parameterHelp` | `ACOUSTIC_ALARM_SIGNAL` | `acoustic_alarm_signal` |
| `uiLabels` | `lblignore`, `stringtableeventdelay` | verbatim |

`uiLabels` is the exception: its keys are WebUI label keys rather than CCU identifiers, and
openccu-data already lower-cases them while extracting. Every `labelKey` and `errorKey` the pipeline
emits is lower-cased to match, so `uiLabels[labelKey]` is a direct hit and no casing rule leaks into
the core. Where openccu-data keeps a label key under `parameters` instead of `ui_labels`, the
converter copies it into `uiLabels`, so that lookup always works. Six WebUI keys have no string
upstream at all (two of them are unevaluated Tcl expressions there); `test/dist.test.mjs` pins that
list, so a seventh one would fail the build.

The three `cross_validation.*` error messages are the only hand-written strings in
`dist/translations/`: openccu-data defines the rule ids but no texts for them.

## Device images

`device-icons.json` maps a device type to the bare file name the CCU serves under
`/config/img/devices/<size>/`. Ten of the 535 entries live in the CCU's `coupling/` subdirectory;
the contract asks for a bare name, so `scripts/icons-from-ccu.mjs` retries that path.

**Which `<size>` directory, measured on two CCUs**: the plain names live in `250/` (267
files, plus 11 in `250/coupling/`), while `50/` holds the WebUI's list thumbnails and suffixes every
name with `_thumb` (254 files). The union of the four candidates `250/<file>`,
`250/coupling/<file>`, `50/<base>_thumb<ext>` and `50/<file>` resolves 278 of 278 mapped types.
`scripts/icons-from-ccu.mjs` still defaults to `--size 50` with plain names, which finds nothing at
all on a real CCU; run it with `--size 250` until that default is corrected.

`dist/icons/` is the fallback for installations without a CCU (Homegear, bare rfd/hmipserver): the
BidCos-RF and BidCos-Wired images of the 2.x tree at 50 px height as webp, 121 files for 201 device
types, 79 KB. They are named after the entry in `device-icons.json`, so both sources resolve the same
way - take `deviceIcons[type]` and swap the extension for `.webp`.

`scripts/icons-from-ccu.mjs <http://ccu> <directory>` downloads the full set from a CCU. It is a
tool, never part of `npm run update`, and takes the address as an argument so that none is ever
committed.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run fetch` | download `sources.json` into `upstream/`, verify sha256 (`-- --update-hashes` re-pins, `-- --force` re-downloads, `-- --sync-files` first lists what the pinned tag has) |
| `npm run convert` | write `dist/` from `upstream/` |
| `npm run update` | fetch + convert |
| `npm run compare-legacy` | write `COMPARISON.md` from `dist/` and `easymodes-2.7.1/` |
| `node scripts/easymode-controls.mjs <easymodes dir> --source "<firmware>" --webui-lang <lang dir>` | rebuild `extracted/easymode_controls.json.gz` from a WebUI easymode tree and its language files (63); `npm run convert` afterwards |
| `node scripts/easymode-links.mjs <easymodes dir> --source "<firmware>"` | rebuild `extracted/easymode_links.json`, the WebUI's rules for which profile file a link opens (task 108) and its sender-side forms (task 109); the core's tests read it |
| `npm run icons-subset -- --ccu <dir>` | rebuild `dist/icons/` from a CCU's `www/config/img/devices` (its `50/` thumbnails, `250/` scaled down where a thumbnail is missing); `--ccu` is required since `legacy/` and its 2.7.1 device images are gone |
| `npm test` | validate `dist/` against the contract and against the facts in `docs/analysis-2026-09.md` |

## Licensing

The code in this repository is AGPLv3; the data here is not. See [NOTICE.md](NOTICE.md).

- Everything derived from openccu-data's `easymode_extract`, `profiles/`, `translation_extract` and
  `device_icons` - that is `dist/profiles/`, `dist/master-metadata.json`, `dist/option-presets.json`,
  `dist/cross-validations.json`, most of `dist/translations/de.json` and `en.json`, and
  `dist/device-icons.json` - is a derivative of OpenCCU-Base's `www/` tree and keeps the **Homematic
  Software License 2.0**: free for private and non-commercial use, commercial redistribution needs
  eQ-3's permission.
- openccu-data's `translation_custom/` overrides are **MIT**.
- `dist/translations/tr.json` and the Turkish profile texts come from this project's own 2015
  easy-mode localisation - which was itself derived from OCCU and therefore carries the same HMSL 2.0
  terms.
- `dist/icons/` are converted copies of OCCU device images: HMSL 2.0 as well.
- The three `cross_validation.*` messages are ours.

## Caveat on the upstream artifacts

openccu-data extracts from either a local OpenCCU checkout or a running CCU, and merges both when
both are configured. Until OpenCCU's WebUI patches land in OpenCCU-Base, the committed artifacts -
merged from a running CCU - are more accurate than a fresh extraction from OpenCCU-Base would be.
That is the reason this directory pins a released version and updates deliberately instead of
re-extracting: what is committed upstream is the better data, and it is reproducible.

Since 2026.7.2 the upstream repository has no `DATA_SOURCES.md` any more; its `README.md` documents the
same merge behaviour.
