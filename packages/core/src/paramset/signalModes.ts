/**
 * The LED and MP3 modes of the homebrew signal devices (task 128): a `SUBMIT` datapoint whose value
 * is several numbers in one string, which the CCU's WebUI composes in a dialog of its own and nobody
 * types by hand.
 *
 * | Device | Channel | WebUI dialog | Value |
 * | --- | --- | --- | --- |
 * | HB-OU-MP3-LED | `SIGNAL_LED` | `setHBOUCFMMode.htm` | `0,brightness,duration,bpm,colour` |
 * | HB-OU-MP3-LED | `SIGNAL_CHIME` | `setHBOUCFMMode.htm` | `volume,repetitions,duration,file[,file…]` |
 * | HB-RC-6-PBU-LED | `SIGNAL_LED` | `setHBRC6LEDMode.htm` | `0,brightness,duration,interval,colour` |
 * | HB-OU-RGBW-LED-FX | `SIGNAL_LED` | `setHBOURGBWLEDFXMode.htm` | `0,brightness,duration,speed,effect,r,g,b,w,options` |
 *
 * (OpenCCU-Base#414 at `6eb475b`, `src/webui/rega/www/pages/msg/`; the WebUI offers them by device
 * type in `esp/side.inc`.) All three write `SUBMIT` of the channel - `STRING`, write only, rfd's
 * `cfm` conversion into a 14-byte frame - and the numbers are clamped as the dialogs clamp them:
 * 0..255 each, a duration of 0..108000 s (108000 being "as long as the file" on the chime), a
 * volume in tenths. The channel types are the HM-OU-CFM-Pl's, whose stock dialog writes another
 * layout, so the device type decides, never the channel type alone.
 */

import type {ParamsetDescription} from './description.js';

/** The four layouts. */
export type SignalModeKind = 'hb-led' | 'hb-rc6-led' | 'hb-mp3' | 'hb-rgbw-fx';

/** Which layout a device type's channel type takes. Device types in lower case. */
const SIGNAL_MODE_DEVICES: Readonly<Record<string, Readonly<Record<string, SignalModeKind>>>> = {
    'hb-ou-mp3-led': {SIGNAL_LED: 'hb-led', SIGNAL_CHIME: 'hb-mp3'},
    'hb-rc-6-pbu-led': {SIGNAL_LED: 'hb-rc6-led'},
    'hb-ou-rgbw-led-fx': {SIGNAL_LED: 'hb-rgbw-fx'},
};

/** The datapoint the modes are written to. */
export const SIGNAL_MODE_PARAM = 'SUBMIT';

/** The longest duration, in seconds; on the chime it means "as long as the file plays". */
export const SIGNAL_MAX_DURATION = 108_000;

/** The most MP3 files one value can name (the frame's ten action bytes). */
export const SIGNAL_MAX_FILES = 10;

/**
 * The layout a channel takes, or `undefined` when it is not one of these: the device type and the
 * channel type have to be in the table, and the description has to have a writable `SUBMIT` string -
 * so a firmware without one, or another device with the same channel type, gets no form.
 */
export function signalModeKind(
    deviceType: string | undefined,
    channelType: string,
    description: ParamsetDescription | undefined,
): SignalModeKind | undefined {
    const kind = SIGNAL_MODE_DEVICES[(deviceType ?? '').toLowerCase()]?.[channelType];
    const submit = description?.[SIGNAL_MODE_PARAM];
    if (kind === undefined || submit === undefined || submit.TYPE !== 'STRING') {
        return undefined;
    }
    return (submit.OPERATIONS & 2) === 2 ? kind : undefined;
}

/** The colours of the LED dialogs, by the value they send, in the dialogs' order. */
export const SIGNAL_LED_COLORS: ReadonlyArray<{readonly value: number; readonly name: string}> = [
    {value: 0, name: 'Off'},
    {value: 31, name: 'Yellow'},
    {value: 81, name: 'Orange'},
    {value: 11, name: 'Red'},
    {value: 21, name: 'Green'},
    {value: 41, name: 'Blue'},
    {value: 51, name: 'Purple'},
    {value: 61, name: 'Turquoise'},
    {value: 71, name: 'White'},
];

/** The effects of the RGBW-LED-FX (WS2812FX), by number; 0 is off. */
export const SIGNAL_FX_EFFECTS: readonly string[] = [
    'Off',
    'Static',
    'Blink',
    'Breath',
    'Color Wipe',
    'Color Wipe Inverse',
    'Color Wipe Reverse',
    'Color Wipe Reverse Inverse',
    'Color Wipe Random',
    'Random Color',
    'Single Dynamic',
    'Multi Dynamic',
    'Rainbow',
    'Rainbow Cycle',
    'Scan',
    'Dual Scan',
    'Fade',
    'Theater Chase',
    'Theater Chase Rainbow',
    'Running Lights',
    'Twinkle',
    'Twinkle Random',
    'Twinkle Fade',
    'Twinkle Fade Random',
    'Sparkle',
    'Flash Sparkle',
    'Hyper Sparkle',
    'Strobe',
    'Strobe Rainbow',
    'Multi Strobe',
    'Blink Rainbow',
    'Chase White',
    'Chase Color',
    'Chase Random',
    'Chase Rainbow',
    'Chase Flash',
    'Chase Flash Random',
    'Chase Rainbow White',
    'Chase Blackout',
    'Chase Blackout Rainbow',
    'Color Sweep Random',
    'Running Color',
    'Running Red Blue',
    'Running Random',
    'Larson Scanner',
    'Comet',
    'Fireworks',
    'Fireworks Random',
    'Merry Christmas',
    'Fire Flicker',
    'Fire Flicker (soft)',
    'Fire Flicker (intense)',
    'Circus Combustus',
    'Halloween',
    'Bicolor Chase',
    'Tricolor Chase',
    'TwinkleFOX',
    'Spots',
    'Custom 1',
    'Custom 2',
    'Custom 3',
    'Custom 4',
    'Custom 5',
    'Custom 6',
    'Custom 7',
];

/** An LED mode: the MP3-LED's and the RC-6's (`rate` is BPM on the one, 100 ms steps on the other). */
export interface SignalLedMode {
    readonly brightness: number;
    readonly duration: number;
    readonly rate: number;
    readonly color: number;
}

/** A chime (MP3) mode. `duration` {@link SIGNAL_MAX_DURATION} plays the file as long as it is. */
export interface SignalChimeMode {
    /** Tenths: 0 is off, 10 is full volume. */
    readonly volume: number;
    readonly repetitions: number;
    readonly duration: number;
    /** The file numbers, 1..255 each (1 is `0001.mp3`). */
    readonly files: readonly number[];
}

/** The RGBW-LED-FX's mode. */
export interface SignalFxMode {
    readonly brightness: number;
    readonly duration: number;
    readonly speed: number;
    readonly effect: number;
    readonly red: number;
    readonly green: number;
    readonly blue: number;
    readonly white: number;
    readonly options: number;
}

/** A mode of any layout, tagged by it. */
export type SignalMode =
    | ({readonly kind: 'hb-led' | 'hb-rc6-led'} & SignalLedMode)
    | ({readonly kind: 'hb-mp3'} & SignalChimeMode)
    | ({readonly kind: 'hb-rgbw-fx'} & SignalFxMode);

/** What each dialog opens with when there is no value yet (`getDefaultValue`). */
export function defaultSignalMode(kind: SignalModeKind): SignalMode {
    switch (kind) {
        case 'hb-led':
            return {kind, brightness: 128, duration: 30, rate: 60, color: 0};
        case 'hb-rc6-led':
            return {kind, brightness: 128, duration: 0, rate: 0, color: 0};
        case 'hb-mp3':
            return {kind, volume: 10, repetitions: 1, duration: SIGNAL_MAX_DURATION, files: [1]};
        case 'hb-rgbw-fx':
            return {
                kind,
                brightness: 128,
                duration: 0,
                speed: 128,
                effect: 1,
                red: 255,
                green: 0,
                blue: 0,
                white: 0,
                options: 0,
            };
    }
}

/** A whole number in `min..max`; anything else becomes `min`, as the dialogs' `setMinMax` does. */
export function clampInt(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) {
        return min;
    }
    return Math.min(max, Math.max(min, Math.trunc(value)));
}

const byte = (value: number): number => clampInt(value, 0, 255);
const seconds = (value: number): number => clampInt(value, 0, SIGNAL_MAX_DURATION);

/** The value `SUBMIT` takes for a mode - exactly the string the WebUI's dialog writes. */
export function composeSignalMode(mode: SignalMode): string {
    switch (mode.kind) {
        case 'hb-led':
        case 'hb-rc6-led': {
            const color = SIGNAL_LED_COLORS.some((entry) => entry.value === mode.color) ? mode.color : 0;
            return ['0', byte(mode.brightness), seconds(mode.duration), byte(mode.rate), color].join(',');
        }
        case 'hb-mp3': {
            const files = mode.files.map((file) => clampInt(file, 1, 255)).slice(0, SIGNAL_MAX_FILES);
            const level = clampInt(mode.volume, 0, 10) / 10;
            return [
                String(level),
                byte(mode.repetitions),
                seconds(mode.duration),
                ...(files.length > 0 ? files : [1]),
            ].join(',');
        }
        case 'hb-rgbw-fx':
            return [
                '0',
                byte(mode.brightness),
                seconds(mode.duration),
                byte(mode.speed),
                clampInt(mode.effect, 0, SIGNAL_FX_EFFECTS.length - 1),
                byte(mode.red),
                byte(mode.green),
                byte(mode.blue),
                byte(mode.white),
                byte(mode.options),
            ].join(',');
    }
}

/**
 * A `SUBMIT` value read back into a mode of this layout, or `undefined` when it is not one (the
 * field may hold anything the user typed). The inverse of {@link composeSignalMode} for every value
 * it writes; numbers out of range are clamped as the dialogs clamp them.
 */
export function parseSignalMode(kind: SignalModeKind, value: string): SignalMode | undefined {
    const parts = value.split(',').map((part) => part.trim());
    if (parts.some((part) => part === '' || !Number.isFinite(Number(part)))) {
        return undefined;
    }
    const numbers = parts.map(Number);
    const at = (index: number): number => numbers[index] ?? 0;
    switch (kind) {
        case 'hb-led':
        case 'hb-rc6-led': {
            if (numbers.length !== 5) return undefined;
            const color = SIGNAL_LED_COLORS.some((entry) => entry.value === at(4)) ? at(4) : 0;
            return {kind, brightness: byte(at(1)), duration: seconds(at(2)), rate: byte(at(3)), color};
        }
        case 'hb-mp3': {
            if (numbers.length < 4 || numbers.length > 3 + SIGNAL_MAX_FILES) return undefined;
            return {
                kind,
                volume: clampInt(Math.round(at(0) * 10), 0, 10),
                repetitions: byte(at(1)),
                duration: seconds(at(2)),
                files: numbers.slice(3).map((file) => clampInt(file, 1, 255)),
            };
        }
        case 'hb-rgbw-fx': {
            if (numbers.length < 10) return undefined;
            return {
                kind,
                brightness: byte(at(1)),
                duration: seconds(at(2)),
                speed: byte(at(3)),
                effect: clampInt(at(4), 0, SIGNAL_FX_EFFECTS.length - 1),
                red: byte(at(5)),
                green: byte(at(6)),
                blue: byte(at(7)),
                white: byte(at(8)),
                options: byte(at(9)),
            };
        }
    }
}

/**
 * The MP3 file numbers of a typed list (`1, 4,12`), or `undefined` when it is not 1..10 numbers of
 * 1..255.
 */
export function parseSignalFiles(text: string): number[] | undefined {
    const parts = text
        .split(/[,\s]+/)
        .map((part) => part.trim())
        .filter((part) => part !== '');
    if (parts.length === 0 || parts.length > SIGNAL_MAX_FILES) {
        return undefined;
    }
    const files = parts.map(Number);
    return files.every((file) => Number.isInteger(file) && file >= 1 && file <= 255) ? files : undefined;
}

/** Seconds as the dialogs' three fields show them. */
export function splitSeconds(total: number): {hours: number; minutes: number; seconds: number} {
    const value = seconds(total);
    return {hours: Math.floor(value / 3600), minutes: Math.floor((value % 3600) / 60), seconds: value % 60};
}
