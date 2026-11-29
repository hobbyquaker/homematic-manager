import {describe, expect, it} from 'vitest';

import {
    DISPLAY_TEXT_CHARS,
    decodeDisplayText,
    displayShows,
    displayTextLength,
    displayTextProblem,
    displayTextSpec,
    encodeDisplayText,
} from './displayText.js';

describe('displayTextSpec (task 127)', () => {
    it("gives the homebrew displays their own parameters and the WebUI's lengths", () => {
        expect(displayTextSpec('HB-DIS-EP-42BW', 'HBTEXTLINE_1')).toEqual({maxLength: 16, sz: '~'});
        expect(displayTextSpec('HB-DIS-EP-42BW', 'TEXTLINE_2')).toEqual({maxLength: 16, sz: '~'});
        expect(displayTextSpec('HB-DIS-EP-42BW-MAINS', 'HBTEXTLINE_2')?.maxLength).toBe(16);
        expect(displayTextSpec('HB-DIS-EP-75BW', 'HBTEXTLINE_4')?.maxLength).toBe(16);
        expect(displayTextSpec('HB-DIS-EP-75BW-MAINS', 'HBTEXTLINE_3')?.maxLength).toBe(16);
        expect(displayTextSpec('HB-RC-12-EP-C', 'TEXTLINE_1')?.maxLength).toBe(10);
        expect(displayTextSpec('HB-RC-12-EP-BW', 'TEXTLINE_1')?.maxLength).toBe(10);
        expect(displayTextSpec('HB-RC-4-Dis-TH', 'HB_HEADERLINE')?.maxLength).toBe(10);
        expect(displayTextSpec('HB-RC-4-Dis-TH-CRG', 'HBTEXTLINE_LOWER')?.maxLength).toBe(10);
    });

    it('matches the type without regard to case', () => {
        expect(displayTextSpec('hb-rc-4-dis-th', 'HBTEXTLINE_UPPER')?.maxLength).toBe(10);
        expect(displayTextSpec('HM-DIS-WM55', 'TEXTLINE_1')?.sz).toBe('_');
    });

    it('gives every other device 12 characters on TEXTLINE_1/2, with ß at _ on the WM55 displays', () => {
        expect(displayTextSpec('HM-PB-4Dis-WM', 'TEXTLINE_1')).toEqual({maxLength: 12, sz: '~'});
        expect(displayTextSpec('HM-Dis-WM55', 'TEXTLINE_2')).toEqual({maxLength: 12, sz: '_'});
        expect(displayTextSpec('HM-Dis-EP-WM55', 'TEXTLINE_1')).toEqual({maxLength: 12, sz: '_'});
    });

    it('leaves everything else alone', () => {
        expect(displayTextSpec('HB-RC-12-EP-C', 'TEXTLINE_2')).toBeUndefined();
        expect(displayTextSpec('HB-RC-4-Dis-TH', 'TEXTLINE_1')).toBeUndefined();
        expect(displayTextSpec('HM-PB-4Dis-WM', 'HBTEXTLINE_1')).toBeUndefined();
        expect(displayTextSpec('HM-LC-Sw1-FM', 'UI_HINT')).toBeUndefined();
        expect(displayTextSpec(undefined, 'TEXTLINE_1')).toBeUndefined();
        expect(displayTextSpec('', 'TEXTLINE_1')).toBeUndefined();
    });
});

describe('encodeDisplayText / decodeDisplayText', () => {
    const hb = {maxLength: 16, sz: '~'} as const;
    const wm55 = {maxLength: 12, sz: '_'} as const;

    it("stores the letters at the WebUI's code points (encodeStringStatusDisplay)", () => {
        expect(encodeDisplayText('ÄÖÜäöüß&=', hb)).toBe("[#${|}~]'");
        expect(encodeDisplayText('Größe', wm55)).toBe('Gr|_e');
        expect(encodeDisplayText('Tür offen', hb)).toBe('T}r offen');
    });

    it('is the same table as lite-addon-logic (Ä 5b, Ö 23, Ü 24, ä 7b, ö 7c, ü 7d, & 5d, = 27)', () => {
        const codes = Object.fromEntries(
            Object.entries(DISPLAY_TEXT_CHARS).map(([letter, ascii]) => [letter, ascii.charCodeAt(0)]),
        );
        expect(codes).toEqual({Ä: 0x5b, Ö: 0x23, Ü: 0x24, ä: 0x7b, ö: 0x7c, ü: 0x7d, '&': 0x5d, '=': 0x27});
        expect('~'.charCodeAt(0)).toBe(0x7e);
        expect('_'.charCodeAt(0)).toBe(0x5f);
    });

    it('reads a stored text back as the display shows it', () => {
        expect(decodeDisplayText("[#${|}~]'", hb)).toBe('ÄÖÜäöüß&=');
        expect(decodeDisplayText('Gr|_e', wm55)).toBe('Größe');
        // the other device's ß stays what it is
        expect(decodeDisplayText('a_b', hb)).toBe('a_b');
        expect(decodeDisplayText('a~b', wm55)).toBe('a~b');
    });

    it('round-trips every text a display can show', () => {
        const text = 'Küche: 21°'.replace('°', '') + ' Maß & =';
        expect(decodeDisplayText(encodeDisplayText(text, hb), hb)).toBe(text);
        expect(decodeDisplayText(encodeDisplayText(text, wm55), wm55)).toBe(text);
    });
});

describe('displayShows / displayTextProblem', () => {
    const spec = {maxLength: 10, sz: '~'} as const;

    it('takes printable ASCII without the taken characters, and the letters', () => {
        expect(displayShows('A')).toBe(true);
        expect(displayShows(' ')).toBe(true);
        expect(displayShows('ü')).toBe(true);
        expect(displayShows('ß')).toBe(true);
        expect(displayShows('=')).toBe(true);
        for (const taken of "[#${|}]'_~") {
            expect(displayShows(taken)).toBe(false);
        }
        expect(displayShows('°')).toBe(false);
        expect(displayShows('é')).toBe(false);
        expect(displayShows('\n')).toBe(false);
        expect(displayShows('😀')).toBe(false);
    });

    it('names the first character the display cannot show, before the length', () => {
        expect(displayTextProblem('20°C', spec)).toEqual({kind: 'char', char: '°'});
        expect(displayTextProblem('a#b', spec)).toEqual({kind: 'char', char: '#'});
        expect(displayTextProblem('°'.repeat(20), spec)).toEqual({kind: 'char', char: '°'});
    });

    it('counts characters, not UTF-16 units, against the length', () => {
        expect(displayTextProblem('Wohnzimmer', spec)).toBeUndefined();
        expect(displayTextProblem('Ölheizung!', spec)).toBeUndefined();
        expect(displayTextProblem('Wohnzimmer1', spec)).toEqual({kind: 'length', max: 10});
        expect(displayTextProblem('', spec)).toBeUndefined();
        expect(displayTextLength('Größe')).toBe(5);
        expect(displayTextLength('a😀')).toBe(2);
    });
});
