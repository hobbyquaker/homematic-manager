import {describe, expect, it} from 'vitest';

import type {ParamsetDescription} from './description.js';
import {
    clampInt,
    composeSignalMode,
    defaultSignalMode,
    parseSignalFiles,
    parseSignalMode,
    SIGNAL_FX_EFFECTS,
    SIGNAL_LED_COLORS,
    SIGNAL_MAX_DURATION,
    signalModeKind,
    splitSeconds,
    type SignalModeKind,
} from './signalModes.js';

/** The VALUES of the HB signal channels: SUBMIT is `operations="write"`, a string. */
const VALUES: ParamsetDescription = {
    STATE: {TYPE: 'BOOL', OPERATIONS: 7},
    SUBMIT: {TYPE: 'STRING', OPERATIONS: 2},
};

describe('signalModeKind (task 128)', () => {
    it('offers each layout on exactly its device and channel type', () => {
        expect(signalModeKind('HB-OU-MP3-LED', 'SIGNAL_LED', VALUES)).toBe('hb-led');
        expect(signalModeKind('HB-OU-MP3-LED', 'SIGNAL_CHIME', VALUES)).toBe('hb-mp3');
        expect(signalModeKind('HB-RC-6-PBU-LED', 'SIGNAL_LED', VALUES)).toBe('hb-rc6-led');
        expect(signalModeKind('HB-OU-RGBW-LED-FX', 'SIGNAL_LED', VALUES)).toBe('hb-rgbw-fx');
        expect(signalModeKind('hb-ou-rgbw-led-fx', 'SIGNAL_LED', VALUES)).toBe('hb-rgbw-fx');
    });

    it('offers nothing to another channel of the device or the same channel type elsewhere', () => {
        expect(signalModeKind('HB-RC-6-PBU-LED', 'KEY', VALUES)).toBeUndefined();
        expect(signalModeKind('HB-OU-RGBW-LED-FX', 'SIGNAL_CHIME', VALUES)).toBeUndefined();
        // the stock dialog of the HM-OU-CFM-Pl writes another layout to the same channel types
        expect(signalModeKind('HM-OU-CFM-Pl', 'SIGNAL_LED', VALUES)).toBeUndefined();
        expect(signalModeKind(undefined, 'SIGNAL_LED', VALUES)).toBeUndefined();
    });

    it('offers nothing where the description has no writable SUBMIT string', () => {
        expect(signalModeKind('HB-OU-MP3-LED', 'SIGNAL_LED', {STATE: {TYPE: 'BOOL', OPERATIONS: 7}})).toBeUndefined();
        expect(
            signalModeKind('HB-OU-MP3-LED', 'SIGNAL_LED', {SUBMIT: {TYPE: 'STRING', OPERATIONS: 1}}),
        ).toBeUndefined();
        expect(
            signalModeKind('HB-OU-MP3-LED', 'SIGNAL_LED', {SUBMIT: {TYPE: 'INTEGER', OPERATIONS: 2}}),
        ).toBeUndefined();
        expect(signalModeKind('HB-OU-MP3-LED', 'SIGNAL_LED', undefined)).toBeUndefined();
    });
});

describe('composeSignalMode: the strings the WebUI dialogs write', () => {
    it("writes the MP3-LED's and the RC-6's LED as 0,brightness,duration,rate,colour", () => {
        expect(composeSignalMode({kind: 'hb-led', brightness: 200, duration: 3725, rate: 60, color: 41})).toBe(
            '0,200,3725,60,41',
        );
        expect(composeSignalMode(defaultSignalMode('hb-led'))).toBe('0,128,30,60,0');
        expect(composeSignalMode(defaultSignalMode('hb-rc6-led'))).toBe('0,128,0,0,0');
    });

    it('writes the chime as volume,repetitions,duration,files with the volume in tenths', () => {
        expect(composeSignalMode({kind: 'hb-mp3', volume: 8, repetitions: 2, duration: 90, files: [3, 12]})).toBe(
            '0.8,2,90,3,12',
        );
        expect(composeSignalMode(defaultSignalMode('hb-mp3'))).toBe(`1,1,${String(SIGNAL_MAX_DURATION)},1`);
        expect(composeSignalMode({kind: 'hb-mp3', volume: 0, repetitions: 0, duration: 0, files: []})).toBe('0,0,0,1');
    });

    it('writes the RGBW-LED-FX as 0,brightness,duration,speed,effect,r,g,b,w,options', () => {
        expect(composeSignalMode(defaultSignalMode('hb-rgbw-fx'))).toBe('0,128,0,128,1,255,0,0,0,0');
        expect(
            composeSignalMode({
                kind: 'hb-rgbw-fx',
                brightness: 64,
                duration: 600,
                speed: 10,
                effect: 49,
                red: 255,
                green: 80,
                blue: 0,
                white: 12,
                options: 34,
            }),
        ).toBe('0,64,600,10,49,255,80,0,12,34');
    });

    it('clamps as the dialogs do: bytes, the longest duration, ten files, a known colour and effect', () => {
        expect(composeSignalMode({kind: 'hb-led', brightness: 300, duration: 999_999, rate: -4, color: 99})).toBe(
            `0,255,${String(SIGNAL_MAX_DURATION)},0,0`,
        );
        expect(
            composeSignalMode({
                kind: 'hb-mp3',
                volume: 14,
                repetitions: 1.7,
                duration: 5,
                files: [0, 300, ...Array.from({length: 12}, () => 2)],
            }),
        ).toBe('1,1,5,1,255,2,2,2,2,2,2,2,2');
        const fx = {...defaultSignalMode('hb-rgbw-fx'), effect: 99, red: Number.NaN} as const;
        expect(composeSignalMode(fx)).toBe('0,128,0,128,64,0,0,0,0,0');
    });
});

describe('parseSignalMode', () => {
    const kinds: SignalModeKind[] = ['hb-led', 'hb-rc6-led', 'hb-mp3', 'hb-rgbw-fx'];

    it('reads back every value it writes', () => {
        for (const kind of kinds) {
            const mode = defaultSignalMode(kind);
            expect(parseSignalMode(kind, composeSignalMode(mode))).toEqual(mode);
        }
        const chime = {kind: 'hb-mp3', volume: 3, repetitions: 4, duration: 61, files: [7, 8, 9]} as const;
        expect(parseSignalMode('hb-mp3', composeSignalMode(chime))).toEqual(chime);
    });

    it("takes the RGBW-LED-FX dialog's own eleven-field default", () => {
        expect(parseSignalMode('hb-rgbw-fx', '0,128,0,128,1,255,0,0,0,0,0')).toEqual(defaultSignalMode('hb-rgbw-fx'));
    });

    it('refuses what is no value of the layout', () => {
        expect(parseSignalMode('hb-led', '')).toBeUndefined();
        expect(parseSignalMode('hb-led', '0,1,2,3')).toBeUndefined();
        expect(parseSignalMode('hb-led', '0,1,2,3,x')).toBeUndefined();
        expect(parseSignalMode('hb-mp3', '1,1,1')).toBeUndefined();
        expect(parseSignalMode('hb-mp3', `1,1,1,${Array(11).fill(1).join(',')}`)).toBeUndefined();
        expect(parseSignalMode('hb-rgbw-fx', '0,1,2')).toBeUndefined();
        expect(parseSignalMode('hb-led', '0,1,2,3,99')).toMatchObject({color: 0});
    });
});

describe('the helpers', () => {
    it('reads a typed file list', () => {
        expect(parseSignalFiles('1, 4,12')).toEqual([1, 4, 12]);
        expect(parseSignalFiles('7 8')).toEqual([7, 8]);
        expect(parseSignalFiles('')).toBeUndefined();
        expect(parseSignalFiles('0')).toBeUndefined();
        expect(parseSignalFiles('256')).toBeUndefined();
        expect(parseSignalFiles('1.5')).toBeUndefined();
        expect(parseSignalFiles('1,2,3,4,5,6,7,8,9,10,11')).toBeUndefined();
    });

    it('splits seconds into the three fields', () => {
        expect(splitSeconds(3725)).toEqual({hours: 1, minutes: 2, seconds: 5});
        expect(splitSeconds(SIGNAL_MAX_DURATION)).toEqual({hours: 30, minutes: 0, seconds: 0});
        expect(splitSeconds(-3)).toEqual({hours: 0, minutes: 0, seconds: 0});
    });

    it('clamps to whole numbers', () => {
        expect(clampInt(3.9, 0, 10)).toBe(3);
        expect(clampInt(Number.POSITIVE_INFINITY, 1, 10)).toBe(1);
    });

    it("carries the dialogs' colours and effects", () => {
        expect(SIGNAL_LED_COLORS.map((entry) => entry.value)).toEqual([0, 31, 81, 11, 21, 41, 51, 61, 71]);
        expect(SIGNAL_FX_EFFECTS).toHaveLength(65);
        expect(SIGNAL_FX_EFFECTS[49]).toBe('Fire Flicker');
    });
});
