/**
 * Task 40 (#157): resizable grid columns and the full text of a cut-off cell.
 *
 * "In den Spalten Räume / Gewerke / RX-Mode sind die Namen teilweise abgeschnitten. Es wäre schön,
 * wenn die Spaltenbreite anpassbar wäre. Oder es erscheint ein MouseOver mit dem vollständigen
 * Inhalt des Feldes." Both are in the shared `DataTable`, so the Devices tab stands in for every
 * grid here; what is driven is the real mouse on the real handle, and a real reload of the page.
 *
 * Task 42 adds what task 40 left out: the handle of a column only the channel sub-grid has, and the
 * tooltip of a cut-off cell reached with the keyboard.
 */

import type {Locator, Page} from '@playwright/test';

import {BIDCOS_SWITCH, HMIP_BUTTON, HMIP_DIMMER, expect, simulatorReady, test} from './fixtures.js';

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

async function widthOf(locator: Locator): Promise<number> {
    const box = await locator.boundingBox();
    return Math.round(box?.width ?? 0);
}

/** Presses the handle, moves the mouse by `dx` in steps, as a hand would, and lets go. */
async function drag(page: Page, handle: Locator, dx: number): Promise<void> {
    const box = await handle.boundingBox();
    expect(box).not.toBeNull();
    const x = box!.x + box!.width / 2;
    const y = box!.y + box!.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y, {steps: 6});
    await page.mouse.move(x + dx, y, {steps: 6});
    await page.mouse.up();
}

async function openDevices(page: Page, url: string): Promise<Locator> {
    await page.goto(`${url}#/HmIP-RF/devices`);
    const table = page.getByTestId('devices-table');
    await expect(table.locator(`[data-row-id="${HMIP_DIMMER}"]`)).toBeVisible();
    return table;
}

test('a column is dragged wider, fitted by a double click, kept over a reload and reset', async ({page, host}) => {
    let table = await openDevices(page, host.url);
    const typeHeader = (): Locator => table.getByRole('columnheader', {name: 'TYPE', exact: true});
    const handle = (): Locator => table.getByTestId('devices-table-resize-TYPE');
    const designed = await widthOf(typeHeader());

    await drag(page, handle(), 140);
    // the column is as much wider as the mouse moved; the columns nobody sized share the rest
    await expect.poll(() => widthOf(typeHeader())).toBeGreaterThanOrEqual(designed + 137);
    const dragged = await widthOf(typeHeader());
    expect(dragged).toBeLessThanOrEqual(designed + 143);

    await handle().dblclick();
    await expect.poll(() => widthOf(typeHeader())).toBeLessThan(dragged);
    const cutOff = await table
        .locator('.hmm-td[data-column-key="TYPE"]')
        .evaluateAll((cells) => cells.filter((cell) => cell.scrollWidth > cell.clientWidth).length);
    expect(cutOff).toBe(0);
    const fitted = await widthOf(typeHeader());

    await page.reload();
    table = await openDevices(page, host.url);
    await expect.poll(() => widthOf(typeHeader())).toBe(fitted);

    await typeHeader().click({button: 'right'});
    await page.getByTestId('devices-table-columns-menu').getByRole('menuitem', {name: 'Reset column widths'}).click();
    await expect.poll(() => widthOf(typeHeader())).toBe(designed);

    await page.reload();
    table = await openDevices(page, host.url);
    await expect.poll(() => widthOf(typeHeader())).toBe(designed);
});

/**
 * B-34, the maintainer: "msgs table colum not wide enough and not resizable. if 3 icons/buttons appear the third is
 * cut off". The widest the column gets is two marks and the repair button of an HmIP CONFIG_PENDING. Since B-34's
 * follow-up it stops there, like the button columns of B-35 - `SERVICE_MARKS_COLUMN_WIDTH`, 84 px.
 */
test('the Msgs column shows two marks and the repair button whole, is resized, kept, stops at them and is reset (B-34)', async ({
    page,
    host,
    sim,
}) => {
    const MSGS_MIN = 84;
    let table = await openDevices(page, host.url);
    const maintenance = `${HMIP_DIMMER}:0`;
    // stored, not only sent: the messages are still there after the reload below. A sticky
    // CONFIG_PENDING is the #98 case, and on HmIP the one the repair button is offered for.
    // One after the other: every setValue sends all values of the channel, each in a callback of
    // its own, and the first one's `CONFIG_PENDING: false` arriving last would clear the second.
    sim.api.emit('setValue', 'hmip', maintenance, 'STICKY_UNREACH', true);
    await expect(
        table.locator(`[data-row-id="${HMIP_DIMMER}"]`).getByLabel('Communication was disturbed'),
    ).toBeVisible();
    sim.setConfigPending('hmip', maintenance, {sticky: true});

    const header = (): Locator => table.getByRole('columnheader', {name: 'Msgs', exact: true});
    const cell = (): Locator => table.locator(`[data-row-id="${HMIP_DIMMER}"] .hmm-td[data-column-key="msgs"]`);
    const layoutOfCell = (): Promise<{items: number; inside: boolean; cutOff: boolean}> =>
        cell().evaluate((element) => {
            const box = element.getBoundingClientRect();
            // task 92: the badges and the button sit in one row of their own inside the cell
            const row = element.querySelector('.hmm-msg-cell') ?? element;
            const items = [...row.children].map((child) => child.getBoundingClientRect());
            return {
                items: items.length,
                inside: items.every((item) => item.left >= box.left - 0.5 && item.right <= box.right + 0.5),
                cutOff: element.scrollWidth > element.clientWidth,
            };
        });

    await expect(table.getByTestId(`repair-${HMIP_DIMMER}`)).toBeVisible();
    for (const width of [1400, 1280, 1024]) {
        await page.setViewportSize({width, height: 900});
        await expect.poll(layoutOfCell).toEqual({items: 3, inside: true, cutOff: false});
    }

    await page.setViewportSize({width: 1400, height: 900});
    const designed = await widthOf(header());
    await drag(page, table.getByTestId('devices-table-resize-msgs'), 60);
    await expect.poll(() => widthOf(header())).toBeGreaterThanOrEqual(designed + 57);
    const dragged = await widthOf(header());
    const stored = await page.evaluate(
        () =>
            JSON.parse(localStorage.getItem('hmm.columnWidths') ?? '{}') as Record<
                string,
                Record<string, Record<string, number>>
            >,
    );
    expect(Object.values(stored)[0]?.['devices']).toEqual({msgs: dragged});

    await page.reload();
    table = await openDevices(page, host.url);
    await expect.poll(() => widthOf(header())).toBe(dragged);
    await expect(table.getByTestId(`repair-${HMIP_DIMMER}`)).toBeAttached();

    // dragged narrow it stops at what it holds, like the button columns (B-35): the marks and the repair
    // button stay whole, and the button still takes a click instead of sliding under the next cell
    await drag(page, table.getByTestId('devices-table-resize-msgs'), -300);
    await expect.poll(() => widthOf(header())).toBe(MSGS_MIN);
    await expect.poll(layoutOfCell).toEqual({items: 3, inside: true, cutOff: false});
    expect((await storedWidths(page))['devices']).toEqual({msgs: MSGS_MIN});
    await table.getByTestId(`repair-${HMIP_DIMMER}`).click({trial: true});

    // a width a drag stored below it before, while the column could still go there, comes back at it
    await page.evaluate(() => {
        const stored = JSON.parse(localStorage.getItem('hmm.columnWidths') ?? '{}') as Record<
            string,
            Record<string, Record<string, number>>
        >;
        for (const tables of Object.values(stored)) {
            tables['devices'] = {msgs: 50};
        }
        localStorage.setItem('hmm.columnWidths', JSON.stringify(stored));
    });
    await page.reload();
    table = await openDevices(page, host.url);
    expect((await storedWidths(page))['devices']).toEqual({msgs: 50});
    await expect(table.getByTestId(`repair-${HMIP_DIMMER}`)).toBeVisible();
    await expect.poll(() => widthOf(header())).toBe(MSGS_MIN);
    await expect.poll(layoutOfCell).toEqual({items: 3, inside: true, cutOff: false});

    await header().click({button: 'right'});
    await page.getByTestId('devices-table-columns-menu').getByRole('menuitem', {name: 'Reset column widths'}).click();
    await expect.poll(() => widthOf(header())).toBe(designed);
});

/** The widths the app keeps in `localStorage`, for the one profile of a test. */
async function storedWidths(page: Page): Promise<Record<string, Record<string, number>>> {
    const stored = await page.evaluate(
        () =>
            JSON.parse(localStorage.getItem('hmm.columnWidths') ?? '{}') as Record<
                string,
                Record<string, Record<string, number>>
            >,
    );
    return Object.values(stored)[0] ?? {};
}

/**
 * B-35, #157, Herbert-Testmann on beta.16 (macOS): "Die Spalte "Paramsets" kann nicht in der Breite angepasst werden."
 * The column was fixed because a squeezed one put VALUES under the next cell, where a click never landed (task 25).
 * It is resizable now, down to its buttons and no further - `PARAMSETS_COLUMN_WIDTH`, 180 px.
 */
test('PARAMSETS keeps its buttons whole, is resized, kept, reset, and stops at its buttons (B-35)', async ({
    page,
    host,
}) => {
    const PARAMSETS_MIN = 180;
    const channel = `${HMIP_DIMMER}:3`;
    let table = await openDevices(page, host.url);
    const header = (): Locator => table.getByRole('columnheader', {name: 'PARAMSETS', exact: true});
    const handle = (): Locator => table.getByTestId('devices-table-resize-PARAMSETS');
    const expand = async (): Promise<void> => {
        await table.locator(`[data-row-id="${HMIP_DIMMER}"]`).getByRole('button', {name: 'Expand row'}).click();
        await expect(page.getByTestId(`paramsets-${channel}`)).toHaveAttribute('aria-busy', 'false');
    };
    /** The buttons of a row's PARAMSETS cell: how many, all inside the cell, and nothing cut off. */
    const layoutOf = (address: string): Promise<{buttons: number; inside: boolean; cutOff: boolean}> =>
        table.locator(`[data-row-id="${address}"] .hmm-td[data-column-key="PARAMSETS"]`).evaluate((element) => {
            const box = element.getBoundingClientRect();
            const buttons = [...element.querySelectorAll('button')].map((button) => button.getBoundingClientRect());
            return {
                buttons: buttons.length,
                inside: buttons.every((item) => item.left >= box.left - 0.5 && item.right <= box.right + 0.5),
                cutOff: element.scrollWidth > element.clientWidth,
            };
        });

    // a device with All MASTER and SERVICE and a channel with MASTER and VALUES, at three window widths
    await expand();
    for (const width of [1400, 1280, 1024]) {
        await page.setViewportSize({width, height: 900});
        await expect.poll(() => layoutOf(channel)).toEqual({buttons: 2, inside: true, cutOff: false});
        await expect.poll(() => layoutOf(HMIP_DIMMER)).toEqual({buttons: 2, inside: true, cutOff: false});
    }

    await page.setViewportSize({width: 1400, height: 900});
    const designed = await widthOf(header());
    await drag(page, handle(), 60);
    await expect.poll(() => widthOf(header())).toBeGreaterThanOrEqual(designed + 57);
    const dragged = await widthOf(header());
    expect((await storedWidths(page))['devices']).toEqual({PARAMSETS: dragged});

    await page.reload();
    table = await openDevices(page, host.url);
    await expect.poll(() => widthOf(header())).toBe(dragged);

    await header().click({button: 'right'});
    await page.getByTestId('devices-table-columns-menu').getByRole('menuitem', {name: 'Reset column widths'}).click();
    await expect.poll(() => widthOf(header())).toBe(designed);

    // as far left as a hand drags it: it stops at its buttons, and VALUES still takes its click
    await drag(page, handle(), -400);
    await expect.poll(() => widthOf(header())).toBe(PARAMSETS_MIN);
    await expand();
    await expect.poll(() => layoutOf(channel)).toEqual({buttons: 2, inside: true, cutOff: false});
    await page.getByTestId(`paramset-${channel}-VALUES`).click();
    await expect(page.getByTestId('paramset-dialog')).toHaveAttribute('open', '');
});

/**
 * B-35: the other columns that were fixed for a text or a button are dragged, kept and reset like every column - FLAGS
 * on the Links tab, and the suppress column of the HmIP service messages, which holds a real Suppress button since
 * hm-simulator 1.3.0 answers `getSuppressedServiceMessages` (task 78). The button whole at the column's minimum is
 * `messagesAndEvents.test.ts`; here it is whole at the designed width after the reset.
 */
test('FLAGS on the Links tab and the suppress column are dragged, kept over a reload and reset (B-35)', async ({
    page,
    host,
    sim,
}) => {
    sim.fireEvent('hmip', `${HMIP_DIMMER}:0`, 'STICKY_UNREACH', true);
    const cases = [
        {
            hash: '#/HmIP-RF/links',
            tableId: 'links',
            testId: 'links-table',
            key: 'FLAGS',
        },
        {
            hash: '#/HmIP-RF/messages',
            tableId: 'messages',
            testId: 'messages-table',
            key: 'suppress',
        },
    ];
    for (const {hash, tableId, testId, key} of cases) {
        await page.goto(`${host.url}${hash}`);
        const head = (): Locator => page.getByTestId(testId).locator(`.hmm-table-head [data-column-key="${key}"]`);
        await expect(head()).toBeVisible();
        const designed = await widthOf(head());
        expect(designed).toBeGreaterThan(0);

        await drag(page, page.getByTestId(`${testId}-resize-${key}`), 50);
        await expect.poll(() => widthOf(head())).toBeGreaterThanOrEqual(designed + 47);
        const dragged = await widthOf(head());
        expect((await storedWidths(page))[tableId]).toEqual({[key]: dragged});

        await page.reload();
        await expect.poll(() => widthOf(head())).toBe(dragged);

        await head().click({button: 'right'});
        await page.getByTestId(`${testId}-columns-menu`).getByRole('menuitem', {name: 'Reset column widths'}).click();
        await expect.poll(() => widthOf(head())).toBe(designed);
        if (key === 'suppress') {
            const button = page.getByTestId(`suppress-${HMIP_DIMMER}:0-STICKY_UNREACH`);
            await expect(button).toHaveText('Suppress');
            const cell = page.getByTestId(testId).locator(`.hmm-td[data-column-key="${key}"]`).first();
            expect(await cell.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
        }
    }
});

test('a cut-off cell shows its full text on hover, a cell that fits shows nothing, in both themes', async ({
    page,
    host,
}) => {
    const table = await openDevices(page, host.url);
    await drag(page, table.getByTestId('devices-table-resize-name'), -600);

    const row = table.locator(`[data-row-id="${HMIP_BUTTON}"]`);
    const nameCell = row.locator('.hmm-td[data-column-key="name"]');
    await expect.poll(() => nameCell.evaluate((cell) => cell.scrollWidth > cell.clientWidth)).toBe(true);
    const tooltip = page.getByRole('tooltip');

    const grounds: Record<string, string> = {};
    for (const theme of ['light', 'dark'] as const) {
        await page.evaluate((value) => {
            document.documentElement.setAttribute('data-theme', value);
        }, theme);
        await nameCell.hover();
        await expect(tooltip).toHaveText('Wandtaster');
        const paint = await tooltip.evaluate((element) => {
            const style = getComputedStyle(element);
            return {background: style.backgroundColor, color: style.color};
        });
        // legible: text and ground are not the same colour
        expect(paint.color).not.toBe(paint.background);
        grounds[theme] = paint.background;

        // off the grid, and the tooltip is gone
        await page.mouse.move(1, 1);
        await expect(tooltip).toHaveCount(0);
    }
    // and the bubble follows the theme rather than keeping one colour for both
    expect(grounds['dark']).not.toBe(grounds['light']);

    const addressCell = row.locator('.hmm-td[data-column-key="ADDRESS"]');
    expect(await addressCell.evaluate((cell) => cell.scrollWidth <= cell.clientWidth)).toBe(true);
    await addressCell.hover();
    // longer than the tooltip delay: a tooltip that was going to appear has appeared by now
    await page.waitForTimeout(900);
    await expect(tooltip).toHaveCount(0);
});

test('a column only the channel sub-grid has is dragged, kept over a reload and reset on its own', async ({
    page,
    host,
}) => {
    let table = await openDevices(page, host.url);
    const typeHeader = (): Locator => table.getByRole('columnheader', {name: 'TYPE', exact: true});
    const direction = (): Locator => table.locator('.hmm-tr-subhead .hmm-td[data-column-key="DIRECTION"]');
    const channelDirection = (): Locator =>
        table.locator(`[data-row-id="${HMIP_DIMMER}:3"] .hmm-td[data-column-key="DIRECTION"]`);
    const expand = async (): Promise<void> => {
        await table.locator(`[data-row-id="${HMIP_DIMMER}"]`).getByRole('button', {name: 'Expand row'}).click();
        await expect(direction()).toHaveCount(1);
    };

    // a width in the head first, so that the sub-grid's reset can be seen to leave it alone
    await drag(page, table.getByTestId('devices-table-resize-TYPE'), 60);
    await expand();
    const typeWidth = await widthOf(typeHeader());
    const designed = await widthOf(direction());

    await drag(page, table.getByTestId('devices-table-sub-resize-DIRECTION'), 120);
    await expect.poll(() => widthOf(direction())).toBeGreaterThanOrEqual(designed + 117);
    const dragged = await widthOf(direction());
    expect(dragged).toBeLessThanOrEqual(designed + 123);
    // the channel's cell stands under its label, and the head's column kept its pixels
    expect(Math.abs((await widthOf(channelDirection())) - dragged)).toBeLessThanOrEqual(1);
    expect(await widthOf(typeHeader())).toBe(typeWidth);

    // kept like the head's widths, per profile, under the sub-grid's own table id
    const stored = await page.evaluate(
        () =>
            JSON.parse(localStorage.getItem('hmm.columnWidths') ?? '{}') as Record<
                string,
                Record<string, Record<string, number>>
            >,
    );
    const profiles = Object.values(stored);
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.['devices-channels']).toEqual({DIRECTION: dragged});
    expect(Object.keys(profiles[0]?.['devices'] ?? {})).toEqual(['TYPE']);

    await page.reload();
    table = await openDevices(page, host.url);
    await expand();
    await expect.poll(() => widthOf(direction())).toBe(dragged);

    await direction().click({button: 'right'});
    await page.getByTestId('devices-table-columns-menu').getByRole('menuitem', {name: 'Reset column widths'}).click();
    await expect.poll(() => widthOf(direction())).toBe(designed);
    expect(await widthOf(typeHeader())).toBe(typeWidth);
});

/**
 * #157, Herbert-Testmann on beta.15 (macOS): "Die Breite der Spalte zwischen Adress und Type in BidCos / Funk lässt
 * sich nicht anpassen. Dort stehen dBm Werte die erst sichtbar werden, wenn ein Gerät aufgeklappt wird." The peer
 * columns of the Funk tab leave a gap in the head, and task 42 gave them a handle only in the expanded sub-grid.
 */
test('the Funk peer columns are sized from the gap they leave in the head and from the sub-grid (#157)', async ({
    page,
    host,
}) => {
    await page.goto(`${host.url}#/BidCos-RF/rssi`);
    const table = page.getByTestId('radio-table');
    const device = table.locator(`[data-row-id="${BIDCOS_SWITCH}"]`);
    await expect(device).toBeVisible();
    const peerRx = (): Locator => table.locator('.hmm-tr-subhead .hmm-td[data-column-key="rx"]');
    const headRx = (): Locator => table.locator('.hmm-table-head [data-column-key="rx"]');

    // collapsed: the head has a handle over the gap the peer columns leave between ADDRESS and TYPE
    const designed = await widthOf(headRx());
    expect(designed).toBeGreaterThan(0);
    await drag(page, table.getByTestId('radio-table-resize-rx'), 80);
    await expect.poll(() => widthOf(headRx())).toBeGreaterThanOrEqual(designed + 77);
    const fromHead = await widthOf(headRx());

    // expanded: the sub-grid's label stands at the width the head gave the column
    await device.getByRole('button', {name: 'Expand row'}).click();
    await expect(peerRx()).toHaveCount(1);
    expect(Math.abs((await widthOf(peerRx())) - fromHead)).toBeLessThanOrEqual(1);

    await drag(page, table.getByTestId('radio-table-sub-resize-rx'), 60);
    await expect.poll(() => widthOf(peerRx())).toBeGreaterThanOrEqual(fromHead + 57);
    const fromSub = await widthOf(peerRx());
    expect(Math.abs((await widthOf(headRx())) - fromSub)).toBeLessThanOrEqual(1);

    // one owner: both handles write the sub-grid's width, under its own table id
    const stored = await page.evaluate(
        () =>
            JSON.parse(localStorage.getItem('hmm.columnWidths') ?? '{}') as Record<
                string,
                Record<string, Record<string, number>>
            >,
    );
    const profiles = Object.values(stored);
    expect(profiles[0]?.['radio-peers']).toEqual({rx: fromSub});
    expect(profiles[0]?.['radio']).toBeUndefined();

    // the right-click menu over the gap resets the sub-grid's columns
    await headRx().click({button: 'right'});
    await page.getByTestId('radio-table-columns-menu').getByRole('menuitem', {name: 'Reset column widths'}).click();
    await expect.poll(() => widthOf(peerRx())).toBe(designed);
});

test.describe('on a touch screen (B-29)', () => {
    test.use({hasTouch: true});

    test('a tap on the right edge of a label sorts, a drag of a finger resizes', async ({page, host}) => {
        const table = await openDevices(page, host.url);
        const typeHeader = table.getByRole('columnheader', {name: 'TYPE', exact: true});
        // the emulated touch screen is what gives the handle its finger-sized area
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
        const designed = await widthOf(typeHeader);
        const box = (await typeHeader.boundingBox())!;
        const y = box.y + box.height / 2;

        // 20 px in from the edge: on the label, and inside the handle's 24 px for a finger
        await page.touchscreen.tap(box.x + box.width - 20, y);
        await expect(typeHeader).toHaveAttribute('aria-sort', 'ascending');
        expect(await widthOf(typeHeader)).toBe(designed);

        // Playwright's touchscreen only taps; a drag goes through the protocol it emulates touch with
        const session = await page.context().newCDPSession(page);
        const x = box.x + box.width - 3;
        await session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
        for (let step = 1; step <= 6; step += 1) {
            await session.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: x + step * 20, y}]});
        }
        await session.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
        await expect.poll(() => widthOf(typeHeader)).toBeGreaterThanOrEqual(designed + 115);
        // and the drag did not sort
        await expect(typeHeader).toHaveAttribute('aria-sort', 'ascending');
    });
});

test('Tab onto a cut-off column label shows its full text; Escape and moving on hide it', async ({page, host}) => {
    const table = await openDevices(page, host.url);
    await drag(page, table.getByTestId('devices-table-resize-ADDRESS'), -600);
    const header = table.getByRole('columnheader', {name: 'ADDRESS', exact: true});
    await expect.poll(() => header.evaluate((cell) => cell.scrollWidth > cell.clientWidth)).toBe(true);
    const tooltip = page.getByRole('tooltip');
    // the mouse off the grid, so that only the keyboard can show anything
    await page.mouse.move(1, 1);
    await expect(tooltip).toHaveCount(0);

    await table.getByTestId('devices-table-resize-name').focus();
    await page.keyboard.press('Tab');
    await expect(header.getByRole('button')).toBeFocused();
    await expect(tooltip).toHaveText('ADDRESS');

    await page.keyboard.press('Escape');
    await expect(tooltip).toHaveCount(0);

    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(tooltip).toHaveText('ADDRESS');
    // on to the column's handle, which names itself
    await page.keyboard.press('Tab');
    await expect(table.getByTestId('devices-table-resize-ADDRESS')).toBeFocused();
    await expect(tooltip).toHaveCount(0);
});

/** B-40: in a column filter the arrow keys, Home and End move the cursor, not the grid's row focus. */
test('the arrow keys, Home and End edit a column filter and leave the rows alone (B-40)', async ({page, host}) => {
    await page.goto(`${host.url}#/BidCos-RF/devices`);
    const table = page.getByTestId('devices-table');
    await expect(table.locator(`[data-row-id="${BIDCOS_SWITCH}"]`)).toContainText('Steckdose');

    const filter = table.getByRole('searchbox').first();
    await filter.fill('teck');
    await filter.press('Home');
    await page.keyboard.type('S');
    await filter.press('End');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('_');
    await expect(filter).toHaveValue('Stec_k');

    // Up and Down are the field's too (start and end of the line in Chromium), not the next row
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await expect(filter).toBeFocused();
    await expect(table.locator('[aria-selected="true"]')).toHaveCount(0);
});

/**
 * Task 144: the Links and Events tables let the user choose and order their columns (occulite-ui 0.9's
 * `columnChooser`); the choice is kept with the widths, per table, over a reload, and *Reset columns* brings the
 * app's columns back. The names cannot be hidden.
 */
test('the Links columns are chosen, kept over a reload and reset; the names stay (task 144)', async ({page, host}) => {
    await page.goto(`${host.url}#/HmIP-RF/links`);
    const table = page.getByTestId('links-table');
    await expect(table).toBeVisible();
    const head = (key: string) => table.locator(`.hmm-table-head .hmm-th[data-column-key="${key}"]`);
    await expect(head('DESCRIPTION')).toHaveCount(1);

    await page.getByTestId('links-table-columns').click();
    const panel = page.getByRole('dialog', {name: 'Columns'});
    await expect(panel).toBeVisible();
    const line = (label: string) => panel.getByRole('listitem').filter({hasText: label});
    await expect(line('Sender Name').getByRole('checkbox')).toBeDisabled();
    await line('DESCRIPTION').getByRole('checkbox').uncheck();
    await expect(head('DESCRIPTION')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.reload();
    await expect(table).toBeVisible();
    await expect(head('NAME')).toHaveCount(1);
    await expect(head('DESCRIPTION')).toHaveCount(0);

    await page.getByTestId('links-table-columns').click();
    await page.getByTestId('links-table-columns-reset').click();
    await expect(head('DESCRIPTION')).toHaveCount(1);
});

test('the Events table offers its columns too, the hide button stays last (task 144)', async ({page, host}) => {
    await page.goto(`${host.url}#/HmIP-RF/events`);
    const table = page.getByTestId('events-table');
    await expect(table).toBeVisible();
    await page.getByTestId('events-table-columns').click();
    const panel = page.getByRole('dialog', {name: 'Columns'});
    await panel.getByRole('listitem').filter({hasText: 'VALUE'}).getByRole('checkbox').uncheck();
    const keys = await table
        .locator('.hmm-table-head .hmm-th[data-column-key]')
        .evaluateAll((cells) => cells.map((cell) => (cell as HTMLElement).dataset['columnKey']));
    expect(keys).not.toContain('value');
    expect(keys.at(-1)).toBe('hide');
    await page.getByTestId('events-table-columns-reset').click();
    await expect(table.locator('.hmm-table-head .hmm-th[data-column-key="value"]')).toHaveCount(1);
});
