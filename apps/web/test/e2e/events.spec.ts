/**
 * "Events, filtered". The events tab is the one place where the callback server is visible to the
 * user: the interface process calls back, the backend forwards the event and the grid grows. The
 * spec raises real events in the simulator and then filters for them.
 *
 * The grid does not start empty. `init` makes the interface process answer with `newDevices`, and
 * that is an RPC event like any other - 2.7 listed it too - and it can land after the table is
 * already visible. Every count below is therefore taken behind a filter that the connection's own
 * rows cannot match: a count taken before that row and compared after it was off by one on a
 * loaded worker.
 */

import {HMIP_BUTTON, HMIP_DIMMER, expect, simulatorReady, test} from './fixtures.js';

const CHANNEL = `${HMIP_DIMMER}:3`;
const MAINTENANCE = `${HMIP_DIMMER}:0`;

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

test('an event from the interface process arrives and the filters narrow it down', async ({page, host, sim}) => {
    await page.goto(`${host.url}#/HmIP-RF/events`);
    await expect(page.getByTestId('events-table')).toBeVisible();
    const rows = page.locator('[data-row-kind="row"]');

    // The `newDevices` of the connection has no address, so narrowed to the dimmer the grid holds
    // only what this spec raises, whenever that row arrives.
    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill(HMIP_DIMMER);
    await expect(rows).toHaveCount(0);

    sim.fireEvent('hmip', CHANNEL, 'STATE', true);
    sim.fireEvent('hmip', MAINTENANCE, 'RSSI_DEVICE', -55);

    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId('events-table')).toContainText('STATE');
    await expect(page.getByTestId('events-table')).toContainText('RSSI_DEVICE');

    // Filters are plain search inputs, matched as a case-insensitive substring, no debounce.
    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill('');
    await page.getByLabel('Filter: PARAM', {exact: true}).fill('rssi');
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId('events-table')).toContainText('RSSI_DEVICE');

    await page.getByLabel('Filter: PARAM', {exact: true}).fill('');
    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill(':3');
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId('events-table')).toContainText('STATE');

    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill('nothing-matches-this');
    await expect(rows).toHaveCount(0);
});

test('pausing freezes the grid and unpausing catches up', async ({page, host, sim}) => {
    await page.goto(`${host.url}#/HmIP-RF/events`);
    await expect(page.getByTestId('events-table')).toBeVisible();

    // Only the two STATE events, so the `newDevices` of the connection cannot blur the counting.
    await page.getByLabel('Filter: PARAM', {exact: true}).fill('STATE');
    const rows = page.locator('[data-row-kind="row"]');
    await expect(rows).toHaveCount(0);

    sim.fireEvent('hmip', CHANNEL, 'STATE', true);
    await expect(rows).toHaveCount(1);

    await page.getByTestId('events-pause').click();
    await expect(page.getByTestId('events-paused')).toBeVisible();

    sim.fireEvent('hmip', CHANNEL, 'STATE', false);
    // The frozen snapshot does not grow. `toHaveCount` retries, so this can only pass by staying 1.
    await expect(rows).toHaveCount(1);

    await page.getByTestId('events-pause').click();
    await expect(page.getByTestId('events-paused')).toHaveCount(0);
    await expect(rows).toHaveCount(2);
});

// #173: both HmIP devices end in the same serial part, so `D3C99ABCDE` narrows the grid to what
// these specs raise and leaves out the connection's own `newDevices`.
const BOTH = 'D3C99ABCDE';

test('a leading ! in the ADDRESS and PARAM fields of the filter row hides what matches, several terms separated by commas (#173)', async ({
    page,
    host,
    sim,
}) => {
    await page.goto(`${host.url}#/HmIP-RF/events`);
    await expect(page.getByTestId('events-table')).toBeVisible();
    const rows = page.locator('[data-row-kind="row"]');
    const address = page.getByLabel('Filter: ADDRESS', {exact: true});
    const datapoint = page.getByLabel('Filter: PARAM', {exact: true});
    // one field per column: the table's own filter row, no second pair of the same names in the toolbar
    await expect(page.locator('.hmm-table-filters').getByLabel('Filter: ADDRESS', {exact: true})).toHaveCount(1);
    await expect(page.locator('.hmm-table-band input')).toHaveCount(0);

    await address.fill(BOTH);
    await expect(rows).toHaveCount(0);
    sim.fireEvent('hmip', CHANNEL, 'STATE', true);
    sim.fireEvent('hmip', MAINTENANCE, 'RSSI_DEVICE', -55);
    sim.fireEvent('hmip', `${HMIP_BUTTON}:1`, 'PRESS_SHORT', true);
    await expect(rows).toHaveCount(3);

    // Includes narrow, excludes remove.
    await address.fill(`${BOTH},!${HMIP_BUTTON}`);
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId('events-table')).not.toContainText('PRESS_SHORT');

    await address.fill(`${BOTH}, !${HMIP_BUTTON}, !${HMIP_DIMMER}`);
    await expect(rows).toHaveCount(0);

    // A lone `!` while typing hides nothing.
    await address.fill(`${BOTH},!`);
    await expect(rows).toHaveCount(3);

    await address.fill(BOTH);
    await datapoint.fill('!rssi');
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId('events-table')).not.toContainText('RSSI_DEVICE');
    await datapoint.fill('!rssi,!press');
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId('events-table')).toContainText('STATE');
});

test('a device hidden from its row goes with all its channels, stays hidden and comes back from its chip', async ({
    page,
    host,
    sim,
}) => {
    await page.goto(`${host.url}#/HmIP-RF/events`);
    await expect(page.getByTestId('events-table')).toBeVisible();
    const rows = page.locator('[data-row-kind="row"]');
    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill(BOTH);
    await expect(page.getByTestId('events-hidden')).toHaveCount(0);

    sim.fireEvent('hmip', CHANNEL, 'STATE', true);
    sim.fireEvent('hmip', MAINTENANCE, 'RSSI_DEVICE', -55);
    sim.fireEvent('hmip', `${HMIP_BUTTON}:1`, 'PRESS_SHORT', true);
    await expect(rows).toHaveCount(3);

    // Hiding from the STATE row of channel 3 takes the RSSI row of channel 0 as well.
    await rows.filter({hasText: 'STATE'}).locator('[data-testid^="events-hide-"]').click();
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId('events-table')).toContainText('PRESS_SHORT');
    await expect(page.getByTestId(`events-hidden-${HMIP_DIMMER}`)).toBeVisible();

    // The table does not move while events arrive; the chip strip is above it and does not change.
    const grid = page.getByTestId('events-table');
    const before = await grid.boundingBox();
    sim.fireEvent('hmip', CHANNEL, 'STATE', false);
    sim.fireEvent('hmip', `${HMIP_BUTTON}:1`, 'PRESS_LONG', true);
    await expect(rows).toHaveCount(2);
    expect(await grid.boundingBox()).toEqual(before);
    await expect(page.getByTestId('events-table')).not.toContainText(CHANNEL);

    // Remembered in the browser: after a reload the device is still hidden.
    await page.reload();
    await expect(page.getByTestId(`events-hidden-${HMIP_DIMMER}`)).toBeVisible();

    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill(BOTH);
    await page.getByTestId(`events-hidden-${HMIP_DIMMER}`).click();
    await expect(page.getByTestId('events-hidden')).toHaveCount(0);
    sim.fireEvent('hmip', CHANNEL, 'STATE', true);
    await expect(page.getByTestId('events-table')).toContainText(CHANNEL);
});

test('a paused grid drops a hidden device at once, and "show all" brings every one back', async ({page, host, sim}) => {
    await page.goto(`${host.url}#/HmIP-RF/events`);
    await expect(page.getByTestId('events-table')).toBeVisible();
    const rows = page.locator('[data-row-kind="row"]');
    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill(BOTH);

    sim.fireEvent('hmip', CHANNEL, 'STATE', true);
    sim.fireEvent('hmip', `${HMIP_BUTTON}:1`, 'PRESS_SHORT', true);
    await expect(rows).toHaveCount(2);

    await page.getByTestId('events-pause').click();
    await rows.filter({hasText: 'STATE'}).locator('[data-testid^="events-hide-"]').click();
    await expect(rows).toHaveCount(1);
    await rows.filter({hasText: 'PRESS_SHORT'}).locator('[data-testid^="events-hide-"]').click();
    await expect(rows).toHaveCount(0);
    await expect(page.getByTestId('events-hidden-clear')).toBeVisible();

    await page.getByTestId('events-pause').click();
    await page.getByTestId('events-hidden-clear').click();
    await expect(page.getByTestId('events-hidden')).toHaveCount(0);
    await expect(rows).toHaveCount(2);
});

test('switching the interface away and back shows every event once (B-113)', async ({page, host, sim}) => {
    await page.goto(`${host.url}#/HmIP-RF/events`);
    await expect(page.getByTestId('events-table')).toBeVisible();
    const rows = page.locator('[data-row-kind="row"]');
    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill(HMIP_DIMMER);
    for (let level = 1; level <= 3; level += 1) {
        sim.fireEvent('hmip', CHANNEL, 'LEVEL', level / 10);
    }
    await expect(rows).toHaveCount(3);
    const before = await rows.evaluateAll((els) => els.map((el) => el.textContent));

    // every switch reloads the backend's recent events; they replace the list, they are not added to it
    for (const iface of ['BidCos-RF', 'HmIP-RF', 'BidCos-RF', 'HmIP-RF']) {
        await page.goto(`${host.url}#/${iface}/events`);
        await expect(page.getByTestId('events-table')).toBeVisible();
    }
    await page.getByLabel('Filter: ADDRESS', {exact: true}).fill(HMIP_DIMMER);
    await expect(rows).toHaveCount(3);
    expect(await rows.evaluateAll((els) => els.map((el) => el.textContent))).toEqual(before);
    // and a live event after the switches comes once
    sim.fireEvent('hmip', CHANNEL, 'LEVEL', 0.9);
    await expect(rows).toHaveCount(4);
});
