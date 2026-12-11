/**
 * Tasks 127 and 128: the homebrew devices in the paramset dialog - a display's text lines in the
 * display's character set with their length, and the forms of the LED and MP3 modes, offered only on
 * the channels whose layout they know.
 */

import type {DeviceDescription, ParamsetDescription} from '@homematic-manager/core';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/svelte';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';

import DeviceImage from '../../lib/components/DeviceImage.svelte';
import {MockTransport} from '../../lib/transport/MockTransport.js';
import {expandRowName, mountApp} from '../../testHarness.js';

const DISPLAY = 'JPDIS00001';
const MP3 = 'JPMP300001';
const RC6 = 'JPRC600001';
const CFM = 'MEQ0CFM001';

function device(address: string, type: string, channels: string[]): DeviceDescription[] {
    return [
        {
            ADDRESS: address,
            TYPE: type,
            VERSION: 1,
            FIRMWARE: '1.0',
            CHILDREN: channels.map((_, index) => `${address}:${String(index)}`),
            PARAMSETS: ['MASTER'],
        },
        ...channels.map((channel, index) => ({
            ADDRESS: `${address}:${String(index)}`,
            TYPE: channel,
            VERSION: 1,
            PARENT: address,
            PARENT_TYPE: type,
            INDEX: index,
            PARAMSETS: ['MASTER', 'VALUES'],
        })),
    ] as DeviceDescription[];
}

const DEVICES: DeviceDescription[] = [
    ...device(DISPLAY, 'HB-RC-4-Dis-TH', ['MAINTENANCE', 'KEY']),
    ...device(MP3, 'HB-OU-MP3-LED', ['MAINTENANCE', 'SIGNAL_LED', 'SIGNAL_CHIME']),
    ...device(RC6, 'HB-RC-6-PBU-LED', ['MAINTENANCE', 'KEY', 'SIGNAL_LED']),
    ...device(CFM, 'HM-OU-CFM-Pl', ['MAINTENANCE', 'SIGNAL_LED']),
];

const TEXT_MASTER: ParamsetDescription = {
    HB_HEADERLINE: {TYPE: 'STRING', OPERATIONS: 3, FLAGS: 1, DEFAULT: '', TAB_ORDER: 1},
    HBTEXTLINE_UPPER: {TYPE: 'STRING', OPERATIONS: 3, FLAGS: 1, DEFAULT: '', TAB_ORDER: 2},
    HBTEXTLINE_LOWER: {TYPE: 'STRING', OPERATIONS: 3, FLAGS: 1, DEFAULT: '', TAB_ORDER: 3},
};
const SIGNAL_VALUES: ParamsetDescription = {
    STATE: {TYPE: 'BOOL', OPERATIONS: 7, FLAGS: 1, DEFAULT: false, TAB_ORDER: 1},
    SUBMIT: {TYPE: 'STRING', OPERATIONS: 2, FLAGS: 1, DEFAULT: '', TAB_ORDER: 2},
};
const KEY_VALUES: ParamsetDescription = {
    PRESS_SHORT: {TYPE: 'ACTION', OPERATIONS: 6, FLAGS: 1, DEFAULT: false},
};

describe('the homebrew devices in the paramset dialog (tasks 127, 128)', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        const demo = transport.handlerFor('devices.list');
        transport.respond('devices.list', async (name, options) =>
            name === 'BidCos-RF' ? [...(await demo(name, options)), ...DEVICES] : demo(name, options),
        );
        transport.respond('paramset.description', (_name, address, paramset) => {
            if (address === `${DISPLAY}:1` && paramset === 'MASTER') return TEXT_MASTER;
            if (address.endsWith(':1') && address.startsWith(RC6)) return KEY_VALUES;
            if (paramset === 'VALUES' && /^JP|^MEQ0CFM/.test(address)) return SIGNAL_VALUES;
            return {};
        });
        transport.respond('paramset.get', (_name, address, paramset) =>
            address === `${DISPLAY}:1` && paramset === 'MASTER'
                ? {HB_HEADERLINE: 'K}che', HBTEXTLINE_UPPER: 'Gr|~e', HBTEXTLINE_LOWER: ''}
                : {},
        );
    });

    afterEach(() => {
        cleanup();
    });

    async function open(address: string, paramset: 'MASTER' | 'VALUES'): Promise<void> {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const [parent] = address.split(':');
        await waitFor(() => {
            expect(document.querySelector(`[data-row-id="${parent ?? ''}"]`)).not.toBeNull();
        });
        const row = document.querySelector<HTMLElement>(`[data-row-id="${parent ?? ''}"]`)!;
        await fireEvent.click(within(row).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId(`paramset-${address}-${paramset}`));
        await waitFor(() => {
            expect(document.querySelectorAll('[data-testid^="param-"]').length).toBeGreaterThan(0);
        });
    }

    it("shows a display's text as the display shows it, with its count", async () => {
        await open(`${DISPLAY}:1`, 'MASTER');
        await waitFor(() => {
            expect(screen.getByTestId<HTMLInputElement>('text-HB_HEADERLINE').value).toBe('Küche');
        });
        expect(screen.getByTestId<HTMLInputElement>('text-HBTEXTLINE_UPPER').value).toBe('Größe');
        expect(screen.getByTestId<HTMLInputElement>('text-HB_HEADERLINE').maxLength).toBe(10);
        expect(screen.getByTestId('count-HB_HEADERLINE').textContent).toBe('5/10');
        expect(screen.getByTestId('text-hint-HB_HEADERLINE').textContent).toContain('10');
    });

    it("writes a typed text in the display's character set", async () => {
        await open(`${DISPLAY}:1`, 'MASTER');
        const lower = await screen.findByTestId<HTMLInputElement>('text-HBTEXTLINE_LOWER');
        await fireEvent.input(lower, {target: {value: 'Tür & Maß'}});
        expect(screen.getByTestId('count-HBTEXTLINE_LOWER').textContent).toBe('9/10');

        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await fireEvent.click(await screen.findByTestId('write-confirm'));
        await waitFor(() => {
            expect(transport.lastCall('paramset.put')).toEqual([
                'BidCos-RF',
                [`${DISPLAY}:1`],
                'MASTER',
                {HBTEXTLINE_LOWER: 'T}r ] Ma~'},
                undefined,
            ]);
        });
    });

    it('keeps a text the display cannot take out of the write, and says why', async () => {
        await open(`${DISPLAY}:1`, 'MASTER');
        const header = await screen.findByTestId<HTMLInputElement>('text-HB_HEADERLINE');
        const hint = screen.getByTestId('text-hint-HB_HEADERLINE');
        const heightBefore = hint.className;

        await fireEvent.input(header, {target: {value: 'Wohnzimmer 1'}});
        expect(hint.textContent).toContain('10');
        expect(hint.className).toContain('hmm-param-text-problem');
        expect(screen.getByTestId('count-HB_HEADERLINE').className).toContain('hmm-param-count-over');

        await fireEvent.input(header, {target: {value: '20°C'}});
        expect(hint.textContent).toContain('°');
        // the hint is the same one line in every state: only its class changes
        expect(heightBefore).toContain('hmm-param-text-hint');
        expect(hint.className).toContain('hmm-param-text-hint');

        // nothing was handed on: the row is not marked changed
        expect(screen.getByTestId('param-HB_HEADERLINE').className).not.toContain('hmm-param-changed');
    });

    /**
     * Task 135: the signal modes are homematic-device-config's `SignalModeEditor` now, in the expert layout (the
     * parameter id before the composed value). Its controls by the end of their id, the time fields by their label.
     */
    async function signalEditor(): Promise<HTMLElement> {
        return waitFor(() => {
            const found = document.querySelector<HTMLElement>('[data-editor="signal-mode"]');
            if (found === null) throw new Error('no signal-mode editor');
            return found;
        });
    }
    function control(editor: HTMLElement, name: string): HTMLElement {
        const found = editor.querySelector<HTMLElement>(`[id$="-${name}"]`);
        if (found === null) throw new Error(`no ${name}`);
        return found;
    }
    function timePart(editor: HTMLElement, part: 'hours' | 'minutes' | 'seconds'): HTMLInputElement {
        return editor.querySelector<HTMLInputElement>(`input[aria-label$=" ${part}"]`)!;
    }
    function composed(editor: HTMLElement): string {
        return editor.querySelector('.hdc-signal-value')?.textContent ?? '';
    }
    function send(editor: HTMLElement): HTMLButtonElement {
        return editor.querySelector<HTMLButtonElement>('.hdc-signal-result button')!;
    }

    it('composes and sends the MP3 mode of the chime channel', async () => {
        await open(`${MP3}:2`, 'VALUES');
        const editor = await signalEditor();
        expect(editor.getAttribute('data-mode')).toBe('hb-mp3');
        expect(composed(editor)).toBe('SUBMIT = 1,1,108000,1');
        // the SUBMIT row shows the composed default before any field is touched
        await waitFor(() => {
            expect(within(screen.getByTestId('param-SUBMIT')).getByRole<HTMLInputElement>('textbox').value).toBe(
                '1,1,108000,1',
            );
        });

        await fireEvent.change(control(editor, 'volume'), {target: {value: '8'}});
        await fireEvent.input(control(editor, 'repetitions'), {target: {value: '2'}});
        await fireEvent.input(control(editor, 'files'), {target: {value: '3, 12'}});
        expect(composed(editor)).toBe('SUBMIT = 0.8,2,108000,3,12');
        // the duration fields keep their place, disabled while the file's length plays
        expect(timePart(editor, 'hours').disabled).toBe(true);

        await fireEvent.change(control(editor, 'playing-time'), {target: {value: 'set'}});
        await fireEvent.input(timePart(editor, 'minutes'), {target: {value: '1'}});
        await fireEvent.input(timePart(editor, 'seconds'), {target: {value: '30'}});
        expect(composed(editor)).toBe('SUBMIT = 0.8,2,90,3,12');
        // the SUBMIT row shows what the form composed
        expect(within(screen.getByTestId('param-SUBMIT')).getByRole<HTMLInputElement>('textbox').value).toBe(
            '0.8,2,90,3,12',
        );

        await fireEvent.click(send(editor));
        await waitFor(() => {
            expect(transport.lastCall('value.set')).toEqual(['BidCos-RF', `${MP3}:2`, 'SUBMIT', '0.8,2,90,3,12']);
        });
    });

    it('sends the composed default when nothing was changed', async () => {
        await open(`${MP3}:1`, 'VALUES');
        const editor = await signalEditor();
        await waitFor(() => {
            expect(within(screen.getByTestId('param-SUBMIT')).getByRole<HTMLInputElement>('textbox').value).toBe(
                '0,128,30,60,0',
            );
        });
        await fireEvent.click(send(editor));
        await waitFor(() => {
            expect(transport.lastCall('value.set')).toEqual(['BidCos-RF', `${MP3}:1`, 'SUBMIT', '0,128,30,60,0']);
        });
    });

    it('refuses a file list that is none, without sending', async () => {
        await open(`${MP3}:2`, 'VALUES');
        const editor = await signalEditor();
        await fireEvent.input(control(editor, 'files'), {target: {value: '0, 300'}});
        expect(editor.querySelector('.hdc-signal-problem')).not.toBeNull();
        expect(send(editor).disabled).toBe(true);
    });

    it('composes the LED of the MP3-LED and of the RC-6 with their colour', async () => {
        await open(`${MP3}:1`, 'VALUES');
        const editor = await signalEditor();
        expect(editor.getAttribute('data-mode')).toBe('hb-led');
        expect(composed(editor)).toBe('SUBMIT = 0,128,30,60,0');
        await fireEvent.change(control(editor, 'color'), {target: {value: '41'}});
        await fireEvent.input(control(editor, 'brightness'), {target: {value: '400'}});
        await fireEvent.input(timePart(editor, 'hours'), {target: {value: '1'}});
        expect(composed(editor)).toBe('SUBMIT = 0,255,3630,60,41');
    });

    it('offers the RC-6 form on its LED channels only', async () => {
        await open(`${RC6}:2`, 'VALUES');
        const editor = await signalEditor();
        expect(editor.getAttribute('data-mode')).toBe('hb-rc6-led');
        expect(composed(editor)).toBe('SUBMIT = 0,128,0,0,0');
    });

    it('offers no form on the KEY channels of the RC-6', async () => {
        await open(`${RC6}:1`, 'VALUES');
        await screen.findByTestId('param-PRESS_SHORT');
        expect(document.querySelector('[data-editor="signal-mode"]')).toBeNull();
    });

    it("offers no form on the stock HM-OU-CFM-Pl's same channel type, whose layout is another", async () => {
        await open(`${CFM}:1`, 'VALUES');
        await screen.findByTestId('param-SUBMIT');
        expect(document.querySelector('[data-editor="signal-mode"]')).toBeNull();
    });

    it('draws the generic picture of the class where a type has no picture (task 127)', async () => {
        const {stores} = await mountApp({transport, hash: '#/BidCos-RF/devices'});
        await waitFor(() => {
            expect(document.querySelector(`[data-row-id="${MP3}"]`)).not.toBeNull();
        });
        expect(stores.devices.classOf('HB-OU-MP3-LED')).toBe('signal');
        expect(stores.devices.classOf('HB-RC-4-Dis-TH')).toBe('display');
        expect(stores.devices.classOf('HB-RC-6-PBU-LED')).toBe('signal');
        // a channel row's type is its own class; an unknown type is generic
        expect(stores.devices.classOf('BLIND')).toBe('blind');
        expect(stores.devices.classOf('NOTHING-KNOWN')).toBe('generic');
    });
});

describe('DeviceImage (task 127)', () => {
    afterEach(() => {
        cleanup();
    });

    it("draws the class's picture instead of the initials when there is no picture", () => {
        render(DeviceImage, {props: {deviceType: 'HB-OU-MOT-FAN', kind: 'motor', testId: 'image'}});
        const cell = screen.getByTestId('image');
        expect(cell.getAttribute('data-kind')).toBe('motor');
        expect(cell.querySelector('svg path')).not.toBeNull();
        expect(cell.textContent).toBe('');
    });

    it('keeps the initials for a generic device and without a class', () => {
        render(DeviceImage, {props: {deviceType: 'HB-UNI-Sen-X', kind: 'generic', testId: 'generic'}});
        expect(screen.getByTestId('generic').textContent).toBe('HB');
        expect(screen.getByTestId('generic').getAttribute('data-kind')).toBeNull();
        render(DeviceImage, {props: {deviceType: 'HmIP-BSM', testId: 'none'}});
        expect(screen.getByTestId('none').textContent).toBe('BS');
    });

    it('shows the picture itself when there is one', () => {
        render(DeviceImage, {props: {deviceType: 'HmIP-BSM', src: 'images/HmIP-BSM', kind: 'switch', testId: 'pic'}});
        expect(screen.getByTestId('pic').tagName).toBe('IMG');
    });
});
