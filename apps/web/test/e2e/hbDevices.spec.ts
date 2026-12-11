/**
 * The homebrew devices end to end (tasks 127, 128): a display's text lines in the display's character
 * set, the LED and MP3 modes composed by a form and sent with `setValue`, and the generic picture of
 * a device type that has no picture anywhere.
 *
 * The devices are built here from the HB XMLs of OpenCCU-Base#414 (`hb-rc-4-dis-th.xml`,
 * `hb-ou-mp3-led.xml`): hm-simulator bundles no homebrew descriptions. The simulator's own CCU has
 * no web server, so no picture is found for them, which is the case the generic picture is for.
 */

import {startForTest, type TestHost} from 'homematic-manager';
import type {Page} from '@playwright/test';
import type HmSim from 'hm-simulator/sim.mjs';

import {SIMULATOR_FIXTURE, expect, simulatorReady, test, type Simulator} from './fixtures.js';

const DISPLAY = 'JPDIS00001';
const MP3 = 'JPMP300001';

function hbDevice(address: string, type: string, channels: string[]): HmSim.DeviceDescription[] {
    return [
        {
            ADDRESS: address,
            TYPE: type,
            VERSION: 1,
            FIRMWARE: '1.0',
            CHILDREN: channels.map((_, index) => `${address}:${String(index)}`),
            PARAMSETS: ['MASTER'],
            RF_ADDRESS: 0x4a0001,
            INTERFACE: 'OEQ0123456',
            ROAMING: 0,
        } as HmSim.DeviceDescription,
        ...channels.map(
            (channel, index) =>
                ({
                    ADDRESS: `${address}:${String(index)}`,
                    TYPE: channel,
                    VERSION: 1,
                    PARENT: address,
                    PARENT_TYPE: type,
                    INDEX: index,
                    PARAMSETS: ['MASTER', 'VALUES'],
                }) as HmSim.DeviceDescription,
        ),
    ];
}

const STRING_MASTER = (tab: number) => ({TYPE: 'STRING', OPERATIONS: 3, FLAGS: 1, DEFAULT: '', TAB_ORDER: tab});
const SIGNAL_VALUES = {
    STATE: {TYPE: 'BOOL', OPERATIONS: 7, FLAGS: 1, DEFAULT: false, MIN: false, MAX: true},
    SUBMIT: {TYPE: 'STRING', OPERATIONS: 2, FLAGS: 1, DEFAULT: ''},
};

function fixture(): Record<string, unknown> {
    const base = structuredClone(SIMULATOR_FIXTURE) as Record<string, unknown> & {
        devices: Record<string, {devices: HmSim.DeviceDescription[]}>;
        paramsetDescriptions: Record<string, unknown>;
    };
    base.devices['rfd'] = {
        devices: [
            ...(base.devices['rfd']?.devices ?? []),
            ...hbDevice(DISPLAY, 'HB-RC-4-Dis-TH', ['MAINTENANCE', 'KEY']),
            ...hbDevice(MP3, 'HB-OU-MP3-LED', ['MAINTENANCE', 'SIGNAL_LED', 'SIGNAL_CHIME']),
        ],
    };
    base.paramsetDescriptions = {
        ...base.paramsetDescriptions,
        'BidCos-RF/HB-RC-4-Dis-TH/1.0/1/KEY/MASTER': {
            HB_HEADERLINE: STRING_MASTER(1),
            HBTEXTLINE_UPPER: STRING_MASTER(2),
            HBTEXTLINE_LOWER: STRING_MASTER(3),
        },
        'BidCos-RF/HB-RC-4-Dis-TH/1.0/1/KEY/VALUES': {
            PRESS_SHORT: {TYPE: 'ACTION', OPERATIONS: 6, FLAGS: 1, DEFAULT: false, MIN: false, MAX: true},
        },
        'BidCos-RF/HB-OU-MP3-LED/1.0/1/SIGNAL_LED/VALUES': SIGNAL_VALUES,
        'BidCos-RF/HB-OU-MP3-LED/1.0/1/SIGNAL_CHIME/VALUES': SIGNAL_VALUES,
    };
    base['paramsets'] = {
        rfd: {[`${DISPLAY}:1`]: {MASTER: {HB_HEADERLINE: 'K}che', HBTEXTLINE_UPPER: 'Gr|~e', HBTEXTLINE_LOWER: ''}}},
    };
    return base;
}

let host: TestHost | undefined;
/** Every `setValue` the interface received for these devices, as "address datapoint value". */
let writes: string[] = [];

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

test.afterEach(async () => {
    await host?.close();
    host = undefined;
});

async function start(): Promise<Simulator> {
    host = await startForTest({simulator: true, simulatorOptions: fixture(), connection: {rega: true, language: 'en'}});
    const sim = host.simulator as Simulator;
    writes = [];
    const setValue = sim.setValue.bind(sim);
    sim.setValue = (iface, address, datapoint, value, options) => {
        if (options?.strict && address.startsWith('JP')) {
            writes.push(`${address} ${datapoint} ${String(value)}`);
        }
        return setValue(iface, address, datapoint, value, options);
    };
    return sim;
}

async function openParamset(page: Page, device: string, channel: string, paramset: string): Promise<void> {
    await page.goto(`${host?.url ?? ''}#/BidCos-RF/devices`);
    await page.locator(`[data-row-id="${device}"]`).getByRole('button', {name: 'Expand row'}).click();
    await page.getByTestId(`paramset-${channel}-${paramset}`).click();
}

test("a display's text lines read and write in the display's character set", async ({page}) => {
    const sim = await start();
    await openParamset(page, DISPLAY, `${DISPLAY}:1`, 'MASTER');

    await expect(page.getByTestId('text-HB_HEADERLINE')).toHaveValue('Küche');
    await expect(page.getByTestId('text-HBTEXTLINE_UPPER')).toHaveValue('Größe');
    await expect(page.getByTestId('count-HB_HEADERLINE')).toHaveText('5/10');

    // the field takes no more than the display shows
    await page.getByTestId('text-HBTEXTLINE_LOWER').fill('Tür & Maß offen');
    await expect(page.getByTestId('text-HBTEXTLINE_LOWER')).toHaveValue('Tür & Maß ');
    await page.getByTestId('text-HBTEXTLINE_LOWER').fill('Tür & Maß');

    // a character the font lacks is refused with its reason, in the same line as the hint
    const hint = page.getByTestId('text-hint-HB_HEADERLINE');
    const before = await hint.boundingBox();
    await page.getByTestId('text-HB_HEADERLINE').fill('20°C');
    await expect(hint).toContainText('°');
    expect((await hint.boundingBox())?.height).toBe(before?.height);
    await page.getByTestId('text-HB_HEADERLINE').fill('Küche');

    await page.getByTestId('paramset-preview').click();
    await page.getByTestId('write-confirm').click();
    await expect.poll(() => sim.getParamset('rfd', `${DISPLAY}:1`, 'MASTER')['HBTEXTLINE_LOWER']).toBe('T}r ] Ma~');
    expect(sim.getParamset('rfd', `${DISPLAY}:1`, 'MASTER')['HB_HEADERLINE']).toBe('K}che');
});

test('the MP3 mode is composed by the form and sent with setValue', async ({page}) => {
    await start();
    await openParamset(page, MP3, `${MP3}:2`, 'VALUES');

    const editor = page.locator('[data-editor="signal-mode"]');
    await expect(editor).toHaveAttribute('data-mode', 'hb-mp3');
    await page.locator('[data-editor="signal-mode"] [id$="-volume"]').selectOption('5');
    await page.locator('[data-editor="signal-mode"] [id$="-files"]').fill('3, 12');
    const send = page.locator('[data-editor="signal-mode"] .hdc-signal-result button');
    const box = await send.boundingBox();
    await page.locator('[data-editor="signal-mode"] [id$="-playing-time"]').selectOption('set');
    await page.locator('[data-editor="signal-mode"] input[aria-label$=" seconds"]').fill('45');
    // choosing a duration moves nothing: the fields were there, disabled
    expect(await send.boundingBox()).toEqual(box);
    await expect(page.locator('[data-editor="signal-mode"] .hdc-signal-value')).toHaveText('SUBMIT = 0.5,1,45,3,12');
    await expect(page.getByTestId('param-SUBMIT').getByRole('textbox')).toHaveValue('0.5,1,45,3,12');

    await send.click();
    await expect.poll(() => writes).toContain(`${MP3}:2 SUBMIT 0.5,1,45,3,12`);
    await expect(page.getByTestId('notices')).toContainText('SUBMIT = 0.5,1,45,3,12');
});

test('the LED channel gets the LED form, the display none', async ({page}) => {
    await start();
    await openParamset(page, MP3, `${MP3}:1`, 'VALUES');
    await expect(page.locator('[data-editor="signal-mode"]')).toHaveAttribute('data-mode', 'hb-led');
    await page.locator('[data-editor="signal-mode"] [id$="-color"]').selectOption({label: 'Green'});
    await expect(page.locator('[data-editor="signal-mode"] .hdc-signal-value')).toHaveText('SUBMIT = 0,128,30,60,21');
    await page.locator('[data-editor="signal-mode"] .hdc-signal-result button').click();
    await expect.poll(() => writes).toContain(`${MP3}:1 SUBMIT 0,128,30,60,21`);

    await page.reload();
    await openParamset(page, DISPLAY, `${DISPLAY}:1`, 'VALUES');
    await expect(page.getByTestId('param-PRESS_SHORT')).toBeVisible();
    await expect(page.locator('[data-editor="signal-mode"]')).toHaveCount(0);
});

test('a type with no picture anywhere shows the picture of its class', async ({page}) => {
    await start();
    await page.goto(`${host?.url ?? ''}#/BidCos-RF/devices`);
    await expect(page.getByTestId(`device-image-${MP3}`)).toHaveAttribute('data-kind', 'signal');
    await expect(page.getByTestId(`device-image-${DISPLAY}`)).toHaveAttribute('data-kind', 'display');
    await expect(page.getByTestId(`device-image-${MP3}`).locator('svg')).toBeVisible();
});
