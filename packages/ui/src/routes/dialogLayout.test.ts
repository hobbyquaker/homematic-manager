/**
 * What every dialog has to do at 1280x800, whatever is inside it (D-34):
 *
 * - never overflow horizontally. A value that is too long wraps or is ellipsised, a grid inside a
 *   dialog scrolls in its own box; nothing is pushed past the right edge, which is where the link
 *   editor's "save as template" and "delete template" buttons used to end up.
 * - fit the viewport, so the page behind it never grows a scrollbar of its own.
 * - keep its box while it is open. Loading its content, switching an easy-mode profile or turning
 *   the expert view on changes what is inside; it must not change the size of the frame around it.
 *
 * Task 20 adds the other half of that rule: the *user* may change the box, by dragging the title
 * bar or an edge, and what the user chose is then what the dialog keeps - while it is open, and for
 * the rest of the session when the same dialog class is opened again.
 *
 * These are pixel assertions, so they belong to browser mode. jsdom has no layout and reports every
 * box as zero, so the file skips them there rather than passing on nothing.
 */

import {fireEvent, render, screen, waitFor, within} from '@testing-library/svelte';
import {beforeEach, describe, expect, it} from 'vitest';
import {page} from 'vitest/browser';

import Dialog from 'occulite-ui/components/Dialog';
import {DEFAULT_LIMITS, VIEWPORT_MARGIN, forgetDialogGeometry, recallPanelHeight} from 'occulite-ui';
import type {Stores} from '../lib/stores/Stores.svelte.js';
import {MockTransport} from '../lib/transport/MockTransport.js';
import {expandRowName, expertView, mountApp} from '../testHarness.js';

const hasLayout = document.body.getBoundingClientRect().width > 0;

const SWITCH = 'MEQ0123456';
const SWITCH_CHANNEL = `${SWITCH}:1`;
const LINK_ROW = '0001D8A9B7C6D5:1->000A1B2C3D4E5F:4';

/**
 * Nothing sticks out sideways, and the whole dialog is inside the window. `page` off for a phone,
 * where the devices grid behind the dialog is wider than the window by design.
 */
function expectNoOverflow(dialog: HTMLElement, page = true): void {
    const body = dialog.querySelector<HTMLElement>('.hmm-dialog-body');
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    expect(body).not.toBeNull();
    expect(body!.scrollWidth).toBeLessThanOrEqual(body!.clientWidth);

    const box = dialog.getBoundingClientRect();
    expect(box.width).toBeGreaterThan(0);
    expect(Math.round(box.left)).toBeGreaterThanOrEqual(0);
    expect(Math.round(box.right)).toBeLessThanOrEqual(window.innerWidth);
    expect(Math.round(box.top)).toBeGreaterThanOrEqual(0);
    expect(Math.round(box.bottom)).toBeLessThanOrEqual(window.innerHeight);

    // And the page behind it stays where it was.
    if (page) {
        const root = document.documentElement;
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    }
}

/** `inner` is drawn entirely inside `outer`, and `outer` did not have to scroll to show it. */
function expectInside(inner: HTMLElement, outer: HTMLElement): void {
    const a = inner.getBoundingClientRect();
    const b = outer.getBoundingClientRect();
    expect(a.height).toBeGreaterThan(0);
    expect(Math.round(a.top)).toBeGreaterThanOrEqual(Math.round(b.top));
    expect(Math.round(a.bottom)).toBeLessThanOrEqual(Math.round(b.bottom));
    expect(Math.round(a.left)).toBeGreaterThanOrEqual(Math.round(b.left));
    expect(Math.round(a.right)).toBeLessThanOrEqual(Math.round(b.right));
    expect(outer.scrollHeight).toBeLessThanOrEqual(outer.clientHeight);
}

function box(dialog: HTMLElement): {width: number; height: number} {
    const rect = dialog.getBoundingClientRect();
    return {width: Math.round(rect.width), height: Math.round(rect.height)};
}

function frame(dialog: HTMLElement): {left: number; top: number; width: number; height: number} {
    const rect = dialog.getBoundingClientRect();
    return {
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
    };
}

/**
 * One pointer drag on a handle: down on the handle, move and up on the window, which is where the
 * component listens once a gesture has started.
 */
async function drag(handle: HTMLElement, dx: number, dy: number): Promise<void> {
    const rect = handle.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const options = {bubbles: true, pointerId: 1, button: 0, buttons: 1};
    handle.dispatchEvent(new PointerEvent('pointerdown', {...options, clientX: x, clientY: y}));
    window.dispatchEvent(new PointerEvent('pointermove', {...options, clientX: x + dx, clientY: y + dy}));
    window.dispatchEvent(new PointerEvent('pointerup', {...options, clientX: x + dx, clientY: y + dy}));
    await waitFor(() => {
        expect(handle.isConnected).toBe(true);
    });
}

const titleBarOf = (dialog: HTMLElement): HTMLElement => dialog.querySelector<HTMLElement>('.hmm-dialog-titlebar')!;
const handleOf = (dialog: HTMLElement, edge: string): HTMLElement =>
    dialog.querySelector<HTMLElement>(`[data-resize="${edge}"]`)!;

async function openParamset(): Promise<HTMLElement> {
    await mountApp({transport: new MockTransport({demo: true}), hash: '#/BidCos-RF/devices'});
    const parent = document.querySelector<HTMLElement>(`[data-row-id="${SWITCH}"]`)!;
    await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
    await fireEvent.click(screen.getByTestId(`paramset-${SWITCH_CHANNEL}-MASTER`));
    // the raw rows of the expert view: the most there is to lay out (task 135: the simple view opens first)
    await expertView();
    return screen.getByTestId('paramset-dialog');
}

/** Task 135: the paramset dialog as it opens, in homematic-device-config's simple view. */
async function openSimpleParamset(): Promise<HTMLElement> {
    await mountApp({transport: new MockTransport({demo: true}), hash: '#/BidCos-RF/devices'});
    const parent = document.querySelector<HTMLElement>(`[data-row-id="${SWITCH}"]`)!;
    await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
    await fireEvent.click(screen.getByTestId(`paramset-${SWITCH_CHANNEL}-MASTER`));
    return waitFor(() => {
        const dialog = screen.getByTestId('paramset-dialog');
        expect(dialog.querySelector('[data-field]')).not.toBeNull();
        return dialog;
    });
}

/** Task 135: a profile card of the link dialog's picker. */
function profileCard(id: number): HTMLElement {
    return screen.getByTestId('link-profile').querySelector<HTMLElement>(`[data-profile="${String(id)}"]`)!;
}

async function openLinkParamset(): Promise<HTMLElement> {
    await mountApp({transport: new MockTransport({demo: true}), hash: '#/HmIP-RF/links'});
    const row = await waitFor(() => document.querySelector<HTMLElement>(`[data-row-id="${LINK_ROW}"]`)!);
    await fireEvent.click(row);
    await fireEvent.click(screen.getByTestId('links-edit'));
    return waitFor(() => {
        const dialog = screen.getByTestId('link-paramset-dialog');
        expect(screen.getByTestId('link-profile')).toBeTruthy();
        return dialog;
    });
}

describe.skipIf(!hasLayout)('dialogs at 1280x800', () => {
    beforeEach(() => {
        expect(window.innerWidth).toBe(1280);
        forgetDialogGeometry();
    });

    it('the settings dialog fits', async () => {
        await mountApp({transport: new MockTransport({demo: true})});
        await fireEvent.click(screen.getByTestId('settings-button'));
        const dialog = await waitFor(() => screen.getByTestId('config-dialog'));
        expectNoOverflow(dialog);
    });

    /**
     * Task 23: and it fits *without scrolling*. The maintainer's complaint about the old dialog
     * was that it read badly, and a settings dialog whose content is longer than its own box reads
     * worst of all - the sections stand in two columns exactly so that they do not (six since
     * task 25 added the store of names and rooms).
     */
    it('the settings dialog shows all of its sections without a scrollbar', async () => {
        await mountApp({transport: new MockTransport({demo: true})});
        await fireEvent.click(screen.getByTestId('settings-button'));
        const dialog = await waitFor(() => screen.getByTestId('config-dialog'));

        const body = dialog.querySelector<HTMLElement>('.hmm-dialog-body')!;
        expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight);
        expect(Math.round(dialog.getBoundingClientRect().height)).toBeLessThanOrEqual(window.innerHeight);
    });

    /**
     * The other half of task 23's brief: the label is right-aligned against its field, and the help
     * text is *under* the field rather than beside it - which is where the 2.x dialog put it and
     * why a row with an explanation was twice as wide as one without.
     */
    it('right-aligns the settings labels and puts the help under the field', async () => {
        await mountApp({transport: new MockTransport({demo: true})});
        await fireEvent.click(screen.getByTestId('settings-button'));
        await waitFor(() => screen.getByTestId('config-dialog'));

        const input = screen.getByTestId('config-host');
        const row = input.closest('.hmm-config-row')!;
        const label = row.querySelector<HTMLElement>('.hmm-config-label')!;
        const help = row.querySelector<HTMLElement>('.hmm-config-help')!;

        const labelBox = label.getBoundingClientRect();
        const fieldBox = input.getBoundingClientRect();
        const helpBox = help.getBoundingClientRect();

        expect(getComputedStyle(label).textAlign).toBe('right');
        expect(Math.round(labelBox.right)).toBeLessThanOrEqual(Math.round(fieldBox.left));
        expect(Math.round(helpBox.top)).toBeGreaterThanOrEqual(Math.round(fieldBox.bottom) - 1);
        expect(Math.round(helpBox.left)).toBe(Math.round(fieldBox.left));

        // A port is narrow, a host fills its row: the widths follow the type of the field.
        const port = screen.getByText('Callback-Port XML-RPC').closest('.hmm-config-row')!;
        const portInput = port.querySelector<HTMLInputElement>('input')!;
        expect(portInput.getBoundingClientRect().width).toBeLessThan(fieldBox.width / 2);
    });

    it('the paramset editor and its write preview fit', async () => {
        const dialog = await openParamset();
        expectNoOverflow(dialog);

        await fireEvent.click(screen.getByTestId('paramset-preview'));
        const preview = await waitFor(() => screen.getByTestId('write-preview'));
        expectNoOverflow(preview);
        // Still true for the one underneath: a second modal must not resize the first.
        expectNoOverflow(dialog);
    });

    it('the paramset editor keeps its box when the parameter list changes', async () => {
        const dialog = await openParamset();
        const before = box(dialog);

        // "Show hidden parameters" adds rows; the frame may not grow with them.
        await fireEvent.click(screen.getByTestId('paramset-write-all'));
        const hidden = screen.queryByTestId('paramset-show-hidden');
        if (hidden) {
            await fireEvent.click(hidden);
            await waitFor(() => {
                expect(screen.getAllByTestId(/^param-/).length).toBeGreaterThan(0);
            });
        }
        expect(box(dialog)).toEqual(before);
        expectNoOverflow(dialog);
    });

    it('the link editor fits, with the profile controls on their own lines', async () => {
        const dialog = await openLinkParamset();
        expectNoOverflow(dialog);
    });

    it('the paramset editor fits in the simple view', async () => {
        const dialog = await openSimpleParamset();
        expectNoOverflow(dialog);
    });

    /**
     * Task 135: the profiles are cards, each with its description, under the line with the link's summary - and the
     * template controls stay inside the dialog below them.
     */
    it('puts the profile cards under the summary, the descriptions in the cards', async () => {
        const dialog = await openLinkParamset();
        await fireEvent.click(profileCard(2));
        await waitFor(() => expect(profileCard(2).getAttribute('aria-checked')).toBe('true'));

        const summary = screen.getByTestId('link-summary').getBoundingClientRect();
        const cards = screen.getByTestId('link-profile').getBoundingClientRect();
        expect(cards.top).toBeGreaterThanOrEqual(summary.bottom - 1);
        expect(profileCard(2).querySelector('.hdc-card-text')).not.toBeNull();
        expectInside(screen.getByTestId('link-template-delete'), dialog);
        expectNoOverflow(dialog);
    });

    it('the link editor keeps its box when the easy-mode profile changes', async () => {
        const dialog = await openLinkParamset();
        const before = box(dialog);

        await fireEvent.click(profileCard(2));
        await waitFor(() => {
            expect(screen.getByTestId('link-receiver-params')).toBeTruthy();
        });
        expect(box(dialog)).toEqual(before);

        // The expert view shows every parameter of the LINK paramset - the biggest jump there is.
        await fireEvent.click(screen.getByTestId('link-expert'));
        await waitFor(() => {
            expect(screen.getByTestId('link-receiver-params')).toBeTruthy();
        });
        expect(box(dialog)).toEqual(before);
        expectNoOverflow(dialog);
    });

    it('the add-link dialog fits', async () => {
        await mountApp({transport: new MockTransport({demo: true}), hash: '#/HmIP-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));
        const dialog = await waitFor(() => screen.getByTestId('add-link-dialog'));
        expectNoOverflow(dialog);
    });

    /**
     * Task 30 gave the dialog a 650 px floor and 920 px so that its channel lists opened inside it;
     * that left it empty down to the buttons (task 81). It is as tall as its content now and a
     * form's width; a list opens inline, so the dialog grows downwards around it - the button just
     * clicked stays where it was - and nothing has to scroll.
     */
    it('the add-link dialog fits its content and grows downwards around an open list (task 81)', async () => {
        await mountApp({transport: new MockTransport({demo: true}), hash: '#/HmIP-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));
        const dialog = await waitFor(() => screen.getByTestId('add-link-dialog'));
        const closed = box(dialog);
        expect(closed.height).toBeLessThan(300);
        expect(closed.width).toBeGreaterThanOrEqual(600);
        expect(closed.width).toBeLessThanOrEqual(760);
        const body = dialog.querySelector<HTMLElement>('.hmm-dialog-body')!;

        const senders = screen.getByTestId('add-link-senders');
        const trigger = within(senders).getByRole('button');
        const before = trigger.getBoundingClientRect().top;
        await fireEvent.click(trigger);
        expectInside(senders.querySelector<HTMLElement>('.hmm-multiselect-menu')!, body);
        expect(box(dialog).height).toBeGreaterThan(closed.height + 40);
        expect(Math.abs(trigger.getBoundingClientRect().top - before)).toBeLessThan(1);
        // the wall button of the demo, which has receivers
        await fireEvent.input(within(senders).getByLabelText('Filter'), {target: {value: '0001D8A9B7C6D5:1'}});
        await fireEvent.click(within(senders).getAllByRole('option')[0]!);
        await fireEvent.click(within(senders).getAllByRole('button')[0]!);
        expect(senders.querySelector('.hmm-multiselect-menu')).toBeNull();

        const receivers = screen.getByTestId('add-link-receivers');
        await fireEvent.click(within(receivers).getByRole('button'));
        expect(within(receivers).getAllByRole('option').length).toBeGreaterThan(0);
        expectInside(receivers.querySelector<HTMLElement>('.hmm-multiselect-menu')!, body);
        expectNoOverflow(dialog);
    });

    it('the rename dialog fits', async () => {
        await mountApp({transport: new MockTransport({demo: true}), hash: '#/BidCos-RF/devices'});
        await fireEvent.click(document.querySelector<HTMLElement>(`[data-row-id="${SWITCH}"]`)!);
        await fireEvent.click(screen.getByTestId('devices-rename'));
        const dialog = await waitFor(() => screen.getByTestId('rename-dialog'));
        expectNoOverflow(dialog);
    });

    it('the add-device dialog fits', async () => {
        await mountApp({transport: new MockTransport({demo: true}), hash: '#/BidCos-RF/devices'});
        await fireEvent.click(screen.getByTestId('devices-add'));
        const dialog = await waitFor(() => screen.getByTestId('add-device-dialog'));
        expectNoOverflow(dialog);
    });

    /** The rest of the device toolbar's dialogs, all opened on a selected device. */
    it.each([
        ['devices-delete', 'delete-device-dialog'],
        ['devices-repair', 'repair-dialog'],
        ['devices-replace', 'replace-device-dialog'],
    ])('the %s dialog fits', async (button, testId) => {
        await mountApp({transport: new MockTransport({demo: true}), hash: '#/BidCos-RF/devices'});
        await fireEvent.click(document.querySelector<HTMLElement>(`[data-row-id="${SWITCH}"]`)!);
        await fireEvent.click(screen.getByTestId(button));
        const dialog = await waitFor(() => screen.getByTestId(testId));
        expectNoOverflow(dialog);
    });

    it('the remove-link dialog fits', async () => {
        await mountApp({transport: new MockTransport({demo: true}), hash: '#/HmIP-RF/links'});
        const row = await waitFor(() => document.querySelector<HTMLElement>(`[data-row-id="${LINK_ROW}"]`)!);
        await fireEvent.click(row);
        await fireEvent.click(screen.getByTestId('links-delete'));
        const dialog = await waitFor(() => screen.getByTestId('remove-link-dialog'));
        expectNoOverflow(dialog);
    });

    it('the BidCos interface dialog of the RSSI tab fits', async () => {
        await mountApp({transport: new MockTransport({demo: true}), hash: '#/BidCos-RF/rssi'});
        await fireEvent.click(document.querySelector<HTMLElement>(`[data-row-id="${SWITCH}"]`)!);
        await fireEvent.click(screen.getByTestId('radio-set-interface'));
        const dialog = await waitFor(() => screen.getByTestId('set-interface-dialog'));
        expectNoOverflow(dialog);
    });
});

/**
 * Task 30: `Dialog`'s `minHeight`. A dialog may be taller than its content, never shorter than the
 * minimum, never taller than the window, and a box the user dragged replaces the minimum.
 */
describe.skipIf(!hasLayout)('a dialog with a minimum height', () => {
    beforeEach(() => {
        expect(window.innerHeight).toBe(800);
        forgetDialogGeometry();
    });

    function openDialog(minHeight: number | undefined): HTMLElement {
        render(Dialog, {props: {open: true, title: 'Minimum', testId: 'minimum-dialog', minHeight}});
        return screen.getByTestId('minimum-dialog');
    }

    it('is as tall as its content without one, as before', () => {
        const dialog = openDialog(undefined);
        expect(box(dialog).height).toBeLessThan(DEFAULT_LIMITS.minHeight);
        expect(dialog.style.minHeight).toBe('');
    });

    it('opens at the minimum when its content is shorter', () => {
        expect(box(openDialog(500)).height).toBe(500);
    });

    it('is clamped to the window when the window is shorter than the minimum', () => {
        const dialog = openDialog(5000);
        expect(box(dialog).height).toBe(window.innerHeight - VIEWPORT_MARGIN);
        expectNoOverflow(dialog);
    });

    it('yields to a size the user dragged', async () => {
        const dialog = openDialog(500);
        await drag(handleOf(dialog, 'se'), 0, 60);
        expect(box(dialog).height).toBe(560);
        expect(dialog.style.minHeight).toBe('');

        // and the minimum is the floor of that drag, like the designed width is for the width
        await drag(handleOf(dialog, 'se'), 0, -2000);
        expect(box(dialog).height).toBe(500);
    });
});

/**
 * Task 81: `Dialog`'s `top`. The top edge stays where it was put while the content grows, and the
 * bottom stays inside the window; a box the user dragged replaces it.
 */
describe.skipIf(!hasLayout)('a dialog anchored at the top', () => {
    beforeEach(() => {
        forgetDialogGeometry();
    });

    it('keeps its top edge and ends inside the window', async () => {
        render(Dialog, {props: {open: true, title: 'Anchored', testId: 'anchored-dialog', top: '96px'}});
        const dialog = screen.getByTestId('anchored-dialog');
        expect(frame(dialog).top).toBe(96);
        expect(getComputedStyle(dialog).maxHeight).toBe(`${String(window.innerHeight - 96 - VIEWPORT_MARGIN / 2)}px`);

        await drag(titleBarOf(dialog), 0, 40);
        expect(frame(dialog).top).toBe(136);
        expect(dialog.style.marginTop).toBe('');
        expect(dialog.style.maxHeight).toBe('');
    });
});

/**
 * Task 30 on a phone. The dialog is bounded by the window, and its buttons - whose German labels are
 * the long ones, and this suite runs in German - wrap instead of running off the left edge.
 */
describe.skipIf(!hasLayout)('the add-link dialog on a 360x640 phone', () => {
    beforeEach(() => {
        forgetDialogGeometry();
    });

    it('fits the screen with every button on it', async () => {
        await page.viewport(360, 640);
        try {
            await mountApp({transport: new MockTransport({demo: true}), hash: '#/HmIP-RF/links'});
            await fireEvent.click(screen.getByTestId('links-add'));
            const dialog = await waitFor(() => screen.getByTestId('add-link-dialog'));

            const frame = dialog.getBoundingClientRect();
            expect(Math.round(frame.left)).toBeGreaterThanOrEqual(0);
            expect(Math.round(frame.top)).toBeGreaterThanOrEqual(0);
            expect(Math.round(frame.right)).toBeLessThanOrEqual(360);
            expect(Math.round(frame.bottom)).toBeLessThanOrEqual(640);

            const buttons = [...dialog.querySelectorAll<HTMLElement>('.hmm-dialog-buttons button')];
            expect(buttons).toHaveLength(4);
            for (const button of buttons) {
                const place = button.getBoundingClientRect();
                expect(Math.round(place.left)).toBeGreaterThanOrEqual(Math.round(frame.left));
                expect(Math.round(place.right)).toBeLessThanOrEqual(Math.round(frame.right));
                expect(Math.round(place.bottom)).toBeLessThanOrEqual(Math.round(frame.bottom));
            }
            const row = dialog.querySelector<HTMLElement>('.hmm-dialog-buttons')!;
            expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
        } finally {
            await page.viewport(1280, 800);
        }
    });
});

/**
 * Task 67 (D-34 as amended on 2026-09-20): the paramset editor has one vertical scroller, its body.
 * The parameter list used to be a box of its own under the options, so the expert view of a long
 * channel was a second scrollbar inside the dialog. Now the list is as tall as its rows and the
 * body scrolls; the option row sticks to its top and the buttons are the dialog's footer, so
 * neither leaves the screen however far down the reader goes - at 1280x800 and on a 412 px phone.
 */
describe.skipIf(!hasLayout)('the paramset editor with a long expert view (task 67)', () => {
    const CHANNEL = '0001D8A9B7C6D5:1';
    const FILLERS = Array.from({length: 90}, (_, index) => `FILLER_PARAMETER_${String(index).padStart(2, '0')}`);

    beforeEach(() => {
        forgetDialogGeometry();
    });

    function longTransport(): MockTransport {
        const transport = new MockTransport({demo: true});
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) =>
            path === 'data/master-metadata.json'
                ? {
                      ...(demoFile(path) as object),
                      KEY_TRANSCEIVER: {
                          channelType: 'KEY_TRANSCEIVER',
                          controls: [{kind: 'param', param: 'LED_DISABLE_CHANNELSTATE'}],
                      },
                  }
                : demoFile(path),
        );
        const description = {
            LED_DISABLE_CHANNELSTATE: {TYPE: 'BOOL', OPERATIONS: 3, DEFAULT: false},
            REPEATED_LONG_PRESS_TIMEOUT_UNIT: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['S', 'M', 'H']},
            REPEATED_LONG_PRESS_TIMEOUT_VALUE: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 15},
            ...Object.fromEntries(FILLERS.map((name) => [name, {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 100}])),
        };
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? description
                : demoDescription(interfaceName, address, paramset),
        );
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? {LED_DISABLE_CHANNELSTATE: false}
                : demoGet(interfaceName, address, paramset),
        );
        return transport;
    }

    async function openExpert(): Promise<HTMLElement> {
        await mountApp({transport: longTransport(), hash: '#/HmIP-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="0001D8A9B7C6D5"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(await screen.findByTestId(`paramset-${CHANNEL}-MASTER`));
        await screen.findByTestId('paramset-easy-form');
        await fireEvent.click(screen.getByTestId('paramset-expert'));
        return waitFor(() => {
            expect(screen.getByTestId(`param-${FILLERS.at(-1)!}`)).toBeTruthy();
            return screen.getByTestId('paramset-dialog');
        });
    }

    /** The one vertical scroller, its option row on top and its buttons, wherever the body is scrolled to. */
    function expectOneScroller(dialog: HTMLElement, phone = false): void {
        const body = dialog.querySelector<HTMLElement>('.hmm-dialog-body')!;
        expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
        const scrollers = [...dialog.querySelectorAll<HTMLElement>('*')].filter(
            (element) =>
                ['auto', 'scroll'].includes(getComputedStyle(element).overflowY) &&
                element.scrollHeight > element.clientHeight,
        );
        expect(scrollers).toEqual([body]);
        expect(dialog.scrollHeight).toBeLessThanOrEqual(dialog.clientHeight);
        expectNoOverflow(dialog, !phone);

        const frame = dialog.getBoundingClientRect();
        const top = dialog.querySelector<HTMLElement>('.hmm-paramset-top')!;
        const buttons = dialog.querySelector<HTMLElement>('.hmm-dialog-buttons')!;
        for (const scrollTop of [0, body.scrollHeight / 2, body.scrollHeight]) {
            body.scrollTop = scrollTop;
            const bodyBox = body.getBoundingClientRect();
            const option = screen.getByTestId('paramset-expert').getBoundingClientRect();
            expect(Math.round(option.top)).toBeGreaterThanOrEqual(Math.round(bodyBox.top));
            expect(Math.round(option.bottom)).toBeLessThanOrEqual(Math.round(top.getBoundingClientRect().bottom));
            expect(Math.round(top.getBoundingClientRect().top)).toBeGreaterThanOrEqual(Math.round(bodyBox.top));
            const buttonBox = buttons.getBoundingClientRect();
            expect(Math.round(buttonBox.top)).toBeGreaterThanOrEqual(Math.round(bodyBox.bottom));
            expect(Math.round(buttonBox.bottom)).toBeLessThanOrEqual(Math.round(frame.bottom));
            expect(Math.round(buttonBox.bottom)).toBeLessThanOrEqual(window.innerHeight);
        }
        // the last row can be reached, under the sticky options
        const last = screen.getByTestId(`param-${FILLERS.at(-1)!}`).getBoundingClientRect();
        expect(Math.round(last.bottom)).toBeLessThanOrEqual(Math.round(body.getBoundingClientRect().bottom));
        expect(Math.round(last.top)).toBeGreaterThanOrEqual(Math.round(top.getBoundingClientRect().bottom));
    }

    it('scrolls only its body at 1280x800, the options and the buttons staying put', async () => {
        expect(window.innerWidth).toBe(1280);
        const dialog = await openExpert();
        expect(box(dialog)).toEqual({width: 900, height: 640});
        expectOneScroller(dialog);
    });

    it('does the same on a 412 px phone', async () => {
        await page.viewport(412, 915);
        try {
            const dialog = await openExpert();
            expect(box(dialog).width).toBe(412 - 32);
            expectOneScroller(dialog, true);
            // B-63: every part of a parameter row is inside the dialog's body - the range and the
            // default move under the value instead of being clipped at the edge
            const body = dialog.querySelector<HTMLElement>('.hmm-dialog-body')!.getBoundingClientRect();
            for (const name of ['REPEATED_LONG_PRESS_TIMEOUT_VALUE', FILLERS[0]!]) {
                const row = screen.getByTestId(`param-${name}`);
                row.scrollIntoView({block: 'center'});
                expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
                for (const part of row.querySelectorAll<HTMLElement>(
                    '.hmm-param-label, .hmm-param-control, .hmm-param-range, .hmm-param-default',
                )) {
                    const rect = part.getBoundingClientRect();
                    expect(Math.round(rect.left)).toBeGreaterThanOrEqual(Math.round(body.left));
                    expect(Math.round(rect.right)).toBeLessThanOrEqual(Math.round(body.right));
                }
                expect(row.querySelector('.hmm-param-range')?.textContent).toMatch(/0 … \d+/);
            }
        } finally {
            await page.viewport(1280, 800);
        }
    });
});

/**
 * Task 20, the third point: the user moves and resizes a dialog, and nothing else does.
 *
 * The paramset editor is the one measured here because it is the dialog with the most inside it -
 * a fixed 900x640 box, a scrolling parameter list, and the one whose size the maintainer looked at
 * first.
 */
/**
 * The RPC log drawer (task 22, the maintainer's third look at `3.0.0-dev.6`).
 *
 * It used to be a 240 px box that nothing could change, which is two rows of a real log. It opens
 * at half the window now, is dragged by its upper edge, remembers what the user left it at for the
 * session, and - task 19's rule, which the maintainer asked to apply here as well - never grows a
 * horizontal scrollbar whatever is in it.
 */
describe.skipIf(!hasLayout)('the RPC log drawer', () => {
    /** The `--hmm-header-height` of the theme: what stays above the drawer and bounds it. */
    const HEADER = 36;
    const MINIMUM = 120;

    beforeEach(() => {
        forgetDialogGeometry();
        expect(window.innerHeight).toBe(800);
    });

    async function openDrawer(): Promise<{panel: HTMLElement; handle: HTMLElement; stores: Stores}> {
        const {stores} = await mountApp({transport: new MockTransport({demo: true}), hash: '#/BidCos-RF/devices'});
        await fireEvent.click(screen.getByTestId('rpclog-toggle'));
        const panel = await waitFor(() => {
            const found = screen.getByTestId('rpclog');
            expect(found.getBoundingClientRect().height).toBeGreaterThan(0);
            return found;
        });
        return {panel, handle: screen.getByTestId('rpclog-resize'), stores};
    }

    const heightOf = (panel: HTMLElement): number => Math.round(panel.getBoundingClientRect().height);

    it('opens at half the viewport', async () => {
        const {panel} = await openDrawer();
        expect(heightOf(panel)).toBe(Math.round(window.innerHeight / 2));
        expect(heightOf(panel)).toBe(400);
    });

    it('changes its height by exactly what the handle was dragged', async () => {
        const {panel, handle} = await openDrawer();

        // Up is taller: the drawer is glued to the bottom edge.
        await drag(handle, 0, -100);
        expect(heightOf(panel)).toBe(500);

        await drag(handle, 0, 100);
        expect(heightOf(panel)).toBe(400);
    });

    it('stops at the window minus the header, and at its minimum', async () => {
        const {panel, handle} = await openDrawer();

        await drag(handle, 0, -5000);
        expect(heightOf(panel)).toBe(window.innerHeight - HEADER);

        await drag(handle, 0, 5000);
        expect(heightOf(panel)).toBe(MINIMUM);
    });

    it('remembers the height for the session, and opens at it again', async () => {
        const {panel, handle} = await openDrawer();
        await drag(handle, 0, -150);
        expect(heightOf(panel)).toBe(550);
        expect(recallPanelHeight('rpclog')).toBe(550);

        await fireEvent.click(screen.getByTestId('rpclog-toggle'));
        await waitFor(() => expect(screen.queryByTestId('rpclog')).toBeNull());

        await fireEvent.click(screen.getByTestId('rpclog-toggle'));
        const reopened = await waitFor(() => screen.getByTestId('rpclog'));
        expect(heightOf(reopened)).toBe(550);
    });

    it('never scrolls sideways, whatever is in it', async () => {
        const {panel, stores} = await openDrawer();
        stores.rpcLog.entries = [
            {
                id: 1,
                timestamp: Date.parse('2026-09-06T10:00:00Z'),
                interfaceName: 'BidCos-RF',
                method: 'putParamset',
                // The case that pushed the old drawer sideways: one `putParamset` with a paramset
                // in it, on a `1fr` track that grew to its content instead of ellipsising it.
                params: ['MEQ0123456:1', 'MASTER', {['LONG_PARAMETER_NAME_'.repeat(40)]: 'x'.repeat(400)}],
                ok: true,
                result: '',
                durationMs: 12,
                origin: 'ui',
            },
        ];

        await waitFor(() => expect(panel.querySelectorAll('.hmm-rpclog-entry')).toHaveLength(1));
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);

        const list = panel.querySelector<HTMLElement>('.hmm-rpclog-list')!;
        expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
        // and the page behind it does not scroll sideways either
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
    });

    /** The one control a pointer-less user has: the handle is a separator, not a decoration. */
    it('resizes with the arrow keys as well', async () => {
        const {panel, handle} = await openDrawer();
        await fireEvent.keyDown(handle, {key: 'ArrowUp'});
        expect(heightOf(panel)).toBe(420);
        await fireEvent.keyDown(handle, {key: 'ArrowDown'});
        expect(heightOf(panel)).toBe(400);
        // anything else is not a resize
        await fireEvent.keyDown(handle, {key: 'Enter'});
        expect(heightOf(panel)).toBe(400);
    });
});

describe.skipIf(!hasLayout)('a dialog the user has moved or resized', () => {
    beforeEach(() => {
        expect(window.innerWidth).toBe(1280);
        forgetDialogGeometry();
    });

    it('follows the title bar and keeps its size', async () => {
        const dialog = await openParamset();
        const before = frame(dialog);

        await drag(titleBarOf(dialog), 100, 50);

        expect(frame(dialog)).toEqual({
            left: before.left + 100,
            top: before.top + 50,
            width: before.width,
            height: before.height,
        });
        expectNoOverflow(dialog);
    });

    it('reports the new box after a drag on the bottom-right corner', async () => {
        const dialog = await openParamset();
        const before = frame(dialog);

        await drag(handleOf(dialog, 'se'), 120, 80);

        const after = frame(dialog);
        expect(after.left).toBe(before.left);
        expect(after.top).toBe(before.top);
        expect(after.width).toBe(before.width + 120);
        expect(after.height).toBe(before.height + 80);
    });

    it('resizes from an edge and leaves the opposite one where it was', async () => {
        const dialog = await openParamset();
        const before = frame(dialog);

        await drag(handleOf(dialog, 'w'), -80, 0);

        const after = frame(dialog);
        expect(after.width).toBe(before.width + 80);
        expect(after.left).toBe(before.left - 80);
        expect(after.left + after.width).toBe(before.left + before.width);
        expect(after.height).toBe(before.height);
    });

    /** 520x320 is what the paramset editor asks for; below that its rows stop being readable. */
    it('stops at the minimum of its dialog class, however far the pointer goes', async () => {
        const dialog = await openParamset();

        await drag(handleOf(dialog, 'se'), -2000, -2000);

        expect(box(dialog)).toEqual({width: 520, height: 320});
        expectNoOverflow(dialog);
    });

    it('is bounded by the viewport, however far the pointer goes the other way', async () => {
        const dialog = await openParamset();

        await drag(handleOf(dialog, 'se'), 2000, 2000);

        const after = frame(dialog);
        expect(after.left + after.width).toBeLessThanOrEqual(window.innerWidth);
        expect(after.top + after.height).toBeLessThanOrEqual(window.innerHeight);
        expectNoOverflow(dialog);
    });

    it('keeps the box the user chose when the content grows', async () => {
        const dialog = await openParamset();
        await drag(handleOf(dialog, 'se'), 120, 80);
        const chosen = frame(dialog);

        await fireEvent.click(screen.getByTestId('paramset-write-all'));
        const hidden = screen.queryByTestId('paramset-show-hidden');
        if (hidden) {
            await fireEvent.click(hidden);
            await waitFor(() => {
                expect(screen.getAllByTestId(/^param-/).length).toBeGreaterThan(0);
            });
        }
        expect(frame(dialog)).toEqual(chosen);
    });

    /** Task 19's rule survives the resize: down the content area, never across it. */
    it('never scrolls horizontally after a resize, whatever the user squeezed it to', async () => {
        const dialog = await openParamset();
        await drag(handleOf(dialog, 'se'), -2000, -2000);

        const body = dialog.querySelector<HTMLElement>('.hmm-dialog-body')!;
        const list = dialog.querySelector<HTMLElement>('.hmm-paramset-list')!;
        expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
        expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth);
        expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
        // task 67: clipped sideways, and no scroller of its own - the body is the one that scrolls
        expect(getComputedStyle(list).overflowX).toBe('clip');
        expect(getComputedStyle(list).overflowY).toBe('visible');
    });

    /**
     * And the vertical half of it: the settings dialog squeezed to the default minimum is far
     * shorter than what is in it, and the content area is what takes the scrollbar.
     */
    it('scrolls its content vertically after a resize', async () => {
        await mountApp({transport: new MockTransport({demo: true})});
        await fireEvent.click(screen.getByTestId('settings-button'));
        const dialog = await waitFor(() => screen.getByTestId('config-dialog'));

        await drag(handleOf(dialog, 'se'), -2000, -2000);
        // 960 px is the width the settings form was laid out for (task 23: five titled sections in
        // two columns), and its minimum for that reason.
        expect(box(dialog)).toEqual({width: 960, height: 160});

        const body = dialog.querySelector<HTMLElement>('.hmm-dialog-body')!;
        expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
        expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth);
        expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    });

    it('opens again where it was left, for the rest of the session', async () => {
        const dialog = await openParamset();
        await drag(titleBarOf(dialog), 100, 50);
        await drag(handleOf(dialog, 'se'), 120, 80);
        const chosen = frame(dialog);

        // The title bar's ✕: the dialog's footer has a close button of its own with the same name.
        await fireEvent.click(dialog.querySelector<HTMLButtonElement>('.hmm-dialog-close')!);
        await waitFor(() => {
            expect(screen.getByTestId<HTMLDialogElement>('paramset-dialog').open).toBe(false);
        });

        await fireEvent.click(screen.getByTestId(`paramset-${SWITCH_CHANNEL}-MASTER`));
        const again = await waitFor(() => {
            const reopened = screen.getByTestId<HTMLDialogElement>('paramset-dialog');
            expect(reopened.open).toBe(true);
            return reopened;
        });
        expect(frame(again)).toEqual(chosen);
    });

    /**
     * The native `<dialog>` still does the modality, and the handles are `aria-hidden` divs with no
     * tab stop and no accessible name, so nothing a keyboard or a screen reader sees has changed:
     * the focus is trapped inside the open dialog, a drag does not take it out, and ESC closes.
     */
    it('keeps the focus trap and ESC of the native dialog', async () => {
        const first = (await openParamset()) as HTMLDialogElement;
        for (const handle of first.querySelectorAll('[data-resize]')) {
            expect(handle.getAttribute('aria-hidden')).toBe('true');
            expect(handle.getAttribute('tabindex')).toBeNull();
            expect(handle.textContent).toBe('');
        }
        // ESC on a modal dialog is the platform's, and it arrives as `cancel`.
        first.dispatchEvent(new Event('cancel', {cancelable: true}));
        await waitFor(() => {
            expect(first.open).toBe(false);
        });

        // Again, this time opened from a focused button, the way a keyboard user opens it.
        const opener = screen.getByTestId(`paramset-${SWITCH_CHANNEL}-MASTER`);
        opener.focus();
        await fireEvent.click(opener);
        const dialog = await waitFor(() => {
            const reopened = screen.getByTestId<HTMLDialogElement>('paramset-dialog');
            expect(reopened.open).toBe(true);
            return reopened;
        });
        expect(dialog.contains(document.activeElement)).toBe(true);

        await drag(titleBarOf(dialog), 100, 50);
        expect(dialog.contains(document.activeElement)).toBe(true);
        expect(dialog.open).toBe(true);

        dialog.dispatchEvent(new Event('cancel', {cancelable: true}));
        await waitFor(() => {
            expect(dialog.open).toBe(false);
        });
        expect(document.activeElement).toBe(opener);
    });
});
