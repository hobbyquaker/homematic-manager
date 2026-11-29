/**
 * The text lines of the display devices' MASTER paramsets (task 127): the e-paper displays and
 * display remotes of the homebrew set (`HB-DIS-EP-*`, `HB-RC-12-EP-*`, `HB-RC-4-Dis-TH*`) and the
 * stock ones with `TEXTLINE_1`/`TEXTLINE_2` (HM-PB-4Dis-WM, HM-Dis-WM55, HM-Dis-EP-WM55, ...).
 *
 * The description says nothing but `TYPE: STRING`: no length, no character set. The CCU's WebUI
 * knows both by device type (`ic_common.tcl`'s STRING branch, OpenCCU-Base#414 at `6eb475b`):
 *
 * - a `maxlength` per device and parameter - 16 on the HB-DIS-EP-42BW/75BW, 10 on the HB-RC-12-EP
 *   and the HB-RC-4-Dis-TH, 12 on every other `TEXTLINE_1`/`_2` - which is the `size` of the
 *   parameter's `config_string` in the device XML: a longer text is cut by rfd;
 * - `encodeStringStatusDisplay(id, true, sz)` on blur (`functions.js`): the displays' font has the
 *   German letters at the code points of ASCII characters, so the text is stored with `Ä` as `[`,
 *   `Ö` as `#`, `Ü` as `$`, `ä` as `{`, `ö` as `|`, `ü` as `}`, `&` as `]`, `=` as `'` and `ß` as
 *   `~` - or `_` on the HM-Dis-WM55 and HM-Dis-EP-WM55, whose fonts have `ß` there.
 *
 * The same table is lite-addon-logic's display action (its task 68, `SUBMIT_CHARS`), and the rule
 * for what a display can show is the same as there: printable ASCII except the characters whose
 * code points the letters above took, plus those letters. So a text means the same in both.
 */

/** A display text parameter: how long it may be and which character stands for `ß`. */
export interface DisplayTextSpec {
    /** Characters, which are bytes here: every character a display shows is one. */
    readonly maxLength: number;
    /** The ASCII character the device's font shows as `ß`. */
    readonly sz: '~' | '_';
}

/** The letters a display shows at the place of an ASCII character, `ß` aside (it is per device). */
export const DISPLAY_TEXT_CHARS: Readonly<Record<string, string>> = {
    Ä: '[',
    Ö: '#',
    Ü: '$',
    ä: '{',
    ö: '|',
    ü: '}',
    '&': ']',
    '=': "'",
};

/** The ASCII characters whose code points the letters took; a display cannot show them as themselves. */
export const DISPLAY_TEXT_TAKEN = "[#${|}]'_~";

/** The homebrew displays, by device type in lower case: their text parameters and lengths. */
const HB_DISPLAYS: Readonly<Record<string, Readonly<Record<string, number>>>> = (() => {
    const ep42 = {TEXTLINE_1: 16, TEXTLINE_2: 16, HBTEXTLINE_1: 16, HBTEXTLINE_2: 16};
    const ep75 = {HBTEXTLINE_1: 16, HBTEXTLINE_2: 16, HBTEXTLINE_3: 16, HBTEXTLINE_4: 16};
    const rc12 = {TEXTLINE_1: 10};
    const rc4 = {HB_HEADERLINE: 10, HBTEXTLINE_UPPER: 10, HBTEXTLINE_LOWER: 10};
    return {
        'hb-dis-ep-42bw': ep42,
        'hb-dis-ep-42bw-mains': ep42,
        'hb-dis-ep-75bw': ep75,
        'hb-dis-ep-75bw-mains': ep75,
        'hb-rc-12-ep-c': rc12,
        'hb-rc-12-ep-bw': rc12,
        'hb-rc-4-dis-th': rc4,
        'hb-rc-4-dis-th-crg': rc4,
    };
})();

/** The stock displays whose font has `ß` at `_` rather than at `~`. */
const UNDERSCORE_SZ: ReadonlySet<string> = new Set(['hm-dis-wm55', 'hm-dis-ep-wm55']);

/** The text lines every other device gets, as the WebUI gives them to any device that has them. */
const STOCK_TEXT_LINES: ReadonlySet<string> = new Set(['TEXTLINE_1', 'TEXTLINE_2']);

/** The stock text lines' length. */
export const STOCK_TEXT_LINE_LENGTH = 12;

/**
 * The spec of a MASTER text parameter, or `undefined` when it is none. The device type is matched
 * without regard to case. A homebrew display has exactly its own parameters; any other device has
 * `TEXTLINE_1` and `TEXTLINE_2`, as in the WebUI.
 */
export function displayTextSpec(deviceType: string | undefined, param: string): DisplayTextSpec | undefined {
    if (deviceType === undefined || deviceType === '') {
        return undefined;
    }
    const type = deviceType.toLowerCase();
    const hb = HB_DISPLAYS[type];
    if (hb !== undefined) {
        const maxLength = hb[param];
        return maxLength === undefined ? undefined : {maxLength, sz: '~'};
    }
    if (!STOCK_TEXT_LINES.has(param)) {
        return undefined;
    }
    return {maxLength: STOCK_TEXT_LINE_LENGTH, sz: UNDERSCORE_SZ.has(type) ? '_' : '~'};
}

/** Whether a display shows a character (what can be typed into a text line). */
export function displayShows(char: string): boolean {
    if (char in DISPLAY_TEXT_CHARS || char === 'ß') {
        return true;
    }
    return char.length === 1 && char >= ' ' && char <= '~' && !DISPLAY_TEXT_TAKEN.includes(char);
}

/** A typed text as the device stores it. A character the display cannot show passes unchanged. */
export function encodeDisplayText(text: string, spec: DisplayTextSpec): string {
    return Array.from(text)
        .map((char) => (char === 'ß' ? spec.sz : (DISPLAY_TEXT_CHARS[char] ?? char)))
        .join('');
}

/** A stored text as the display shows it - the inverse of {@link encodeDisplayText}. */
export function decodeDisplayText(stored: string, spec: DisplayTextSpec): string {
    const back: Record<string, string> = {
        ...Object.fromEntries(Object.entries(DISPLAY_TEXT_CHARS).map(([letter, ascii]) => [ascii, letter])),
        [spec.sz]: 'ß',
    };
    return Array.from(stored)
        .map((char) => back[char] ?? char)
        .join('');
}

/** A text's length as a display counts it: in characters, not in UTF-16 units. */
export function displayTextLength(text: string): number {
    return Array.from(text).length;
}

/** What is wrong with a typed text: too long, or a character the display cannot show. */
export type DisplayTextProblem =
    {readonly kind: 'length'; readonly max: number} | {readonly kind: 'char'; readonly char: string};

/** The first problem of a typed text, or `undefined` when it can be written as it is. */
export function displayTextProblem(text: string, spec: DisplayTextSpec): DisplayTextProblem | undefined {
    const chars = Array.from(text);
    const odd = chars.find((char) => !displayShows(char));
    if (odd !== undefined) {
        return {kind: 'char', char: odd};
    }
    return chars.length > spec.maxLength ? {kind: 'length', max: spec.maxLength} : undefined;
}
