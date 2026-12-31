/**
 * B-119 end to end: what the CCU's WebUI shows to everyone is in the simple view, in the WebUI's words, and a bit
 * field is a row of checkboxes. The whisper mode of an HmIP-eTRV-2 used to be drawn by the editor of named options,
 * far below the form and as "active / inactive"; the permission of an HmIP-FWI was a bare number.
 *
 * hm-simulator has the eTRV-2 without the CHANNEL_OPERATION_MODE of a newer firmware, and no HmIP-FWI: that parameter
 * and that device are made here from what the WebUI's forms read.
 */

import {createRequire} from 'node:module';

import type {Locator, Page} from '@playwright/test';
import {startForTest, type TestHost} from 'homematic-manager';
import type HmSim from 'hm-simulator/sim.mjs';

import {SIMULATOR_FIXTURE, expect, simulatorReady, test, type Simulator} from './fixtures.js';

const descriptions = createRequire(import.meta.url)('hm-simulator/data/paramset-descriptions.json') as Record<
    string,
    HmSim.ParamsetDescription
>;
const ETRV = '000AD3C99ABCDE';
const FWI = '000BD3C99ABCDE';
const THERMOSTAT = 'HEATING_CLIMATECONTROL_TRANSCEIVER';

function device(address: string, type: string, firmware: string, version: number, channels: readonly string[]) {
    return [
        {
            ADDRESS: address,
            TYPE: type,
            VERSION: version,
            FIRMWARE: firmware,
            CHILDREN: channels.map((_, index) => `${address}:${String(index)}`),
            PARAMSETS: ['MASTER'],
        },
        ...channels.map((channel, index) => ({
            ADDRESS: `${address}:${String(index)}`,
            TYPE: channel,
            VERSION: version,
            PARENT: address,
            PARENT_TYPE: type,
            PARAMSETS: ['MASTER', 'VALUES'],
            INDEX: index,
        })),
    ];
}

const integer = (ID: string, MAX: number, DEFAULT: number) => ({
    ID,
    TYPE: 'INTEGER',
    MIN: 0,
    MAX,
    DEFAULT,
    OPERATIONS: 3,
    FLAGS: 1,
});

/** As a newer firmware describes it, and hmipserver for a heating group. */
const WHISPER_MODE = {
    ID: 'CHANNEL_OPERATION_MODE',
    TYPE: 'ENUM',
    VALUE_LIST: ['NORMAL_MODE', 'SILENT_MODE'],
    MIN: 'NORMAL_MODE',
    MAX: 'SILENT_MODE',
    DEFAULT: 'NORMAL_MODE',
    OPERATIONS: 3,
    FLAGS: 1,
};

let host: TestHost;

test.beforeEach(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
    const fixture = structuredClone(SIMULATOR_FIXTURE) as {
        devices: Record<string, {devices: unknown[]}>;
        paramsetDescriptions: Record<string, unknown>;
    } & Record<string, unknown>;
    fixture.devices['hmip']?.devices.push(
        ...device(ETRV, 'HmIP-eTRV-2', '2.0.2', 3, ['MAINTENANCE', THERMOSTAT]),
        ...device(FWI, 'HmIP-FWI', '1.0.0', 1, ['MAINTENANCE', ...Array<string>(8).fill('ACCESS_TRANSCEIVER')]),
    );
    const thermostat = `HmIP-RF/HmIP-eTRV-2/2.0.2/3/${THERMOSTAT}/MASTER`;
    fixture.paramsetDescriptions = {
        ...fixture.paramsetDescriptions,
        [thermostat]: {...descriptions[thermostat], CHANNEL_OPERATION_MODE: WHISPER_MODE},
        'HmIP-RF/HmIP-FWI/1.0.0/1/MAINTENANCE/MASTER': {},
        'HmIP-RF/HmIP-FWI/1.0.0/1/ACCESS_TRANSCEIVER/MASTER': {
            INPUT_SELECT_FIELD: integer('INPUT_SELECT_FIELD', 2 ** 21 - 1, 3),
            ABORT_EVENT_SENDING_CHANNELS: integer('ABORT_EVENT_SENDING_CHANNELS', 255, 1),
        },
    };
    fixture['paramsetIds'] = {hmip: {[`${ETRV}:1`]: {MASTER: 'hmip-etrv_1_master'}}};
    host = await startForTest({simulator: true, simulatorOptions: fixture, connection: {rega: true, language: 'de'}});
});

test.afterEach(async () => {
    await host.close();
});

async function openMaster(page: Page, address: string): Promise<Locator> {
    await page.goto(`${host.url}#/HmIP-RF/devices`);
    const row = page.locator(`[data-row-id="${address.split(':')[0] ?? ''}"]`);
    await row.getByRole('button', {name: /Expand row|Zeile aufklappen/u}).click();
    await page.getByTestId(`paramset-${address}-MASTER`).click();
    const form = page.getByTestId('paramset-easy-form');
    await expect(form.locator('[data-field]').first()).toBeVisible();
    return form;
}

/** `HMM_SHOTS=<directory>` keeps a picture of the dialog, for a report. */
async function shot(page: Page, name: string): Promise<void> {
    const directory = process.env['HMM_SHOTS'];
    if (directory !== undefined) await page.screenshot({path: `${directory}/${name}.png`});
}

test('the whisper mode of an HmIP-eTRV-2 is in the simple view, in the words of the WebUI', async ({page}) => {
    const form = await openMaster(page, `${ETRV}:1`);
    await shot(page, 'etrv-top');
    await page.getByText('CHANNEL_OPERATION_MODE').first().scrollIntoViewIfNeeded();
    await shot(page, 'etrv-mode');
    const mode = form.locator('[data-field="param:CHANNEL_OPERATION_MODE"]');
    await expect(mode.locator('option')).toHaveText(['Normalbetrieb', 'Flüsterbetrieb']);
    await expect(mode.locator('.hdc-help')).toBeVisible();
    // drawn once: the editor of named options leaves the form its parameters, and the experts theirs
    await expect(page.getByText('CHANNEL_OPERATION_MODE')).toHaveCount(1);
    await expect(page.getByText('TEMPERATUREFALL_MODUS')).toHaveCount(0);
    await expect(form.locator('[data-field="param:DECALCIFICATION_WEEKDAY"] option').first()).toHaveText('Sonntag');
});

test('the thermostat shows times and percentages, not the numbers it stores, and writes the exact value', async ({
    page,
}) => {
    const sim = host.simulator as Simulator;
    sim.putParamset('hmip', `${ETRV}:1`, 'MASTER', {VALVE_MAXIMUM_POSITION: 0.17});
    const form = await openMaster(page, `${ETRV}:1`);
    const select = (param: string) => form.locator(`[data-field="param:${param}"]`).getByRole('combobox');
    await expect(select('DECALCIFICATION_WEEKDAY')).toHaveValue('6');
    await expect(select('DECALCIFICATION_TIME').locator('option:checked')).toHaveText('11:00');
    await expect(select('BOOST_TIME_PERIOD').locator('option:checked')).toHaveText('5 min');
    await expect(select('VALVE_ERROR_RUN_POSITION').locator('option:checked')).toHaveText('15 %');
    await expect(select('TEMPERATURE_OFFSET').locator('option:checked')).toHaveText('0.0 °C');
    await expect(select('VALVE_MAXIMUM_POSITION').locator('option:checked')).toHaveText('17 %');

    await select('VALVE_ERROR_RUN_POSITION').selectOption({label: '35 %'});
    await select('DECALCIFICATION_TIME').selectOption({label: '09:00'});
    await page.getByTestId('paramset-preview').click();
    await page.getByTestId('write-confirm').click();
    await expect(page.getByTestId('preview-results')).toContainText(`${ETRV}:1`);
    const written = sim.getWriteLog().filter((entry) => entry.paramset === 'MASTER');
    // 17 % is no choice of the WebUI's: it is shown, and stays
    expect(written.at(-1)?.values).toEqual({VALVE_ERROR_RUN_POSITION: 0.35, DECALCIFICATION_TIME: 18});
});

test('the bit fields of an HmIP-FWI are checkboxes, and one box changes one bit', async ({page}) => {
    const form = await openMaster(page, `${FWI}:1`);
    await shot(page, 'fwi');
    await page.setViewportSize({width: 390, height: 844});
    await shot(page, 'fwi-phone');
    await page.setViewportSize({width: 1400, height: 900});
    const permission = form.getByRole('group', {name: /Berechtigung/u});
    await expect(permission.getByRole('checkbox')).toHaveCount(21);
    await expect(permission.getByRole('checkbox', {name: 'Code 2', exact: true})).toBeChecked();
    await expect(permission.getByRole('checkbox', {name: 'Klingeltaster'})).not.toBeChecked();
    const channels = form.locator('[data-field="param:ABORT_EVENT_SENDING_CHANNELS"]');
    await expect(channels.getByRole('checkbox')).toHaveCount(8);
    await expect(channels.getByRole('checkbox', {name: 'Kanal 1', exact: true})).toBeChecked();

    await permission.getByRole('checkbox', {name: 'Klingeltaster'}).check();
    await shot(page, 'fwi-changed');
    await page.emulateMedia({colorScheme: 'dark'});
    await shot(page, 'fwi-dark');
    // the expert view keeps the raw number
    await page.getByTestId('paramset-expert').check();
    await expect(page.getByTestId('param-INPUT_SELECT_FIELD').getByRole('spinbutton')).toHaveValue(String(2 ** 20 + 3));

    // only the changed parameter is written
    await page.getByTestId('paramset-preview').click();
    await page.getByTestId('write-confirm').click();
    await expect(page.getByTestId('preview-results')).toContainText(`${FWI}:1`);
    const written = (host.simulator as Simulator).getWriteLog().filter((entry) => entry.paramset === 'MASTER');
    expect(written.map((entry) => [entry.address, entry.values])).toEqual([
        [`${FWI}:1`, {INPUT_SELECT_FIELD: 2 ** 20 + 3}],
    ]);
});
