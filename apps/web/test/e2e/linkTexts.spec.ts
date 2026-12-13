/**
 * B-112: the links a heating group makes carry the description `${deviceLinkOfGroup}<n>` (hmipserver's VirtualDevices
 * part), a key of the CCU WebUI's string tables. The Links list shows it as the WebUI does - "Connection by group 1",
 * "Verknüpfung durch Gruppe 1" - with the raw text in the tooltip; the filter finds either, and the link dialog keeps
 * the raw text in its fields and writes it back unchanged.
 */

import {startForTest, type TestHost} from 'homematic-manager';

import {HMIP_BUTTON, HMIP_DIMMER, SIMULATOR_FIXTURE, expect, simulatorReady, test} from './fixtures.js';

const SENDER = `${HMIP_BUTTON}:1`;
const RECEIVER = `${HMIP_DIMMER}:3`;
const ROW = `${SENDER}->${RECEIVER}`;
const RAW = '${deviceLinkOfGroup}1';

function fixture(): Record<string, unknown> {
    const options = structuredClone(SIMULATOR_FIXTURE) as Record<string, unknown> & {links?: Record<string, unknown[]>};
    options.links = {hmip: [{SENDER, RECEIVER, FLAGS: 0, NAME: '', DESCRIPTION: RAW}]};
    return options;
}

let host: TestHost | undefined;

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

test.afterEach(async () => {
    await host?.close();
    host = undefined;
});

test('a heating group link reads as the WebUI shows it, the raw text kept and written back (B-112)', async ({page}) => {
    host = await startForTest({simulator: true, simulatorOptions: fixture(), connection: {rega: true, language: 'en'}});
    await page.goto(`${host.url}#/HmIP-RF/links`);
    const row = page.locator(`[data-row-id="${ROW}"]`);
    await expect(row).toBeVisible();

    const text = row.getByTestId('link-text-translated');
    await expect(text).toHaveText('Connection by group 1');
    await expect(text).toHaveAttribute('data-raw', RAW);
    await expect(text).toHaveAttribute('title', `Connection by group 1\nRaw text: ${RAW}`);

    // the column filter finds the shown text and the raw one
    const filter = page.getByLabel('Filter: DESCRIPTION');
    await filter.fill('connection by group');
    await expect(row).toBeVisible();
    await filter.fill('deviceLinkOfGroup');
    await expect(row).toBeVisible();
    await filter.fill('nothing like it');
    await expect(row).toHaveCount(0);
    await filter.fill('');

    // the dialog: the field holds the raw text, a line says how it is shown
    await row.dblclick();
    await expect(page.getByTestId('link-paramset-dialog')).toHaveAttribute('open', '');
    await expect(page.getByTestId('link-description')).toHaveValue(RAW);
    await expect(page.getByTestId('link-info-shown')).toHaveText('Shown as: Connection by group 1');
    await page.getByTestId('link-name').fill('Flur');
    await page.getByTestId('link-info-save').click();
    await expect
        .poll(() => {
            const link = (
                host?.simulator as {getLinks(iface: string, params: unknown[]): Record<string, unknown>[]}
            ).getLinks('hmip', [])[0];
            return [link?.['NAME'], link?.['DESCRIPTION']];
        })
        .toEqual(['Flur', RAW]);
});

test('in German (B-112)', async ({page}) => {
    host = await startForTest({simulator: true, simulatorOptions: fixture(), connection: {rega: true, language: 'de'}});
    await page.goto(`${host.url}#/HmIP-RF/links`);
    const text = page.locator(`[data-row-id="${ROW}"]`).getByTestId('link-text-translated');
    await expect(text).toHaveText('Verknüpfung durch Gruppe 1');
    await expect(text).toHaveAttribute('title', `Verknüpfung durch Gruppe 1\nRohtext: ${RAW}`);
});
