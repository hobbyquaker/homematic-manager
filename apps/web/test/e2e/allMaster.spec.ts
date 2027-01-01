/**
 * "All MASTER": the MASTER paramsets of a device and all its channels in one dialog, one preview, one write. The write
 * log of the simulator says what really went out - per changed address its changed parameters, nothing else - and the
 * device with many channels is a HmIPW-DRS8 with the descriptions of the real one.
 */

import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

import {startForTest, type TestHost} from 'homematic-manager';
import type {Locator, Page} from '@playwright/test';
import {HMIP_BUTTON, HMIP_DIMMER, SIMULATOR_FIXTURE, expect, simulatorReady, test, type Simulator} from './fixtures.js';

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

const DRS8 = '0004D3C99ABCDE';
const WTH = '0005D3C99ABCDE';

/** The simulator's own descriptions, taken from real devices. */
const REAL_DESCRIPTIONS = JSON.parse(
    readFileSync(
        createRequire(import.meta.url)
            .resolve('hm-simulator/package.json')
            .replace('package.json', '') + 'data/paramset-descriptions.json',
        'utf8',
    ),
) as Record<string, unknown>;

interface Row {
    ADDRESS: string;
    [key: string]: unknown;
}

function device(address: string, type: string, firmware: string, version: number, channels: string[]): Row[] {
    return [
        {
            ADDRESS: address,
            TYPE: type,
            VERSION: version,
            FIRMWARE: firmware,
            CHILDREN: channels.map((_, index) => `${address}:${String(index)}`),
            PARAMSETS: ['MASTER', 'SERVICE'],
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

/** 34 channels: the maintenance channel, eight outputs of four channels each, and the week programme. */
const DRS8_CHANNELS = [
    'MAINTENANCE',
    ...Array.from({length: 8}, () => [
        'SWITCH_TRANSMITTER',
        'SWITCH_VIRTUAL_RECEIVER',
        'SWITCH_VIRTUAL_RECEIVER',
        'SWITCH_VIRTUAL_RECEIVER',
    ]).flat(),
    'SWITCH_WEEK_PROFILE',
];

/** A wall thermostat on batteries: two of its channels have settings, one of them two week programmes' worth. */
const WTH_CHANNELS = [
    'MAINTENANCE',
    'HEATING_CLIMATECONTROL_TRANSCEIVER',
    'HEATING_CLIMATECONTROL_RECEIVER',
    'HEATING_CLIMATECONTROL_CL_TRANSMITTER',
    'HEATING_SHUTTER_CONTACT_RECEIVER',
];

async function bigHost(): Promise<TestHost> {
    const fixture = structuredClone(SIMULATOR_FIXTURE) as {
        devices: {hmip: {devices: Row[]}};
        paramsetDescriptions: Record<string, unknown>;
    };
    fixture.devices.hmip.devices.push(
        ...device(DRS8, 'HmIPW-DRS8', '1.2.4', 1, DRS8_CHANNELS),
        ...device(WTH, 'HmIP-WTH-2', '2.0.2', 3, WTH_CHANNELS),
    );
    for (const [key, description] of Object.entries(REAL_DESCRIPTIONS)) {
        if (/^HmIP-RF\/(HmIPW-DRS8\/1\.2\.4|HmIP-WTH-2\/2\.0\.2)\//.test(key)) {
            fixture.paramsetDescriptions[key] = description;
        }
    }
    return startForTest({simulator: true, simulatorOptions: fixture, connection: {rega: true, language: 'en'}});
}

async function open(page: Page, url: string, interfaceName: string, address: string): Promise<Locator> {
    await page.goto(`${url}#/${interfaceName}/devices`);
    await page.getByTestId(`all-master-${address}`).click();
    const dialog = page.getByTestId('all-master-dialog');
    await expect(dialog).toHaveAttribute('open', '');
    await expect(page.getByTestId('all-master-status')).toHaveAttribute('data-state', 'idle', {timeout: 30_000});
    return dialog;
}

/** The open preview: the page's own paramset dialog has a closed one of its own. */
const previewOf = (page: Page): Locator => page.locator('dialog[data-testid="write-preview"][open]');

const mastersOf = (sim: Simulator): Array<{address: string; values: unknown}> =>
    sim
        .getWriteLog()
        .filter((entry) => entry.paramset === 'MASTER')
        .map((entry) => ({address: entry.address ?? '', values: entry.values}));

test('the button and the menu entry are on a device with such channels, and the channels without are left out', async ({
    page,
    host,
}) => {
    const dialog = await open(page, host.url, 'HmIP-RF', HMIP_BUTTON);
    // channel 0 lists a MASTER that has no description, the device one that is empty
    await expect(dialog.getByTestId(`all-master-section-${HMIP_BUTTON}:1`)).toBeVisible();
    await expect(dialog).toContainText('KEY_TRANSCEIVER');
    await page.getByTestId('all-master-close').click();

    // a channel row has none, nor a heating group whose channels have no MASTER
    await page.locator(`[data-row-id="${HMIP_BUTTON}"]`).getByRole('button', {name: 'Expand row'}).click();
    await expect(page.getByTestId(`paramsets-${HMIP_BUTTON}:1`)).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByTestId(`all-master-${HMIP_BUTTON}:1`)).toHaveCount(0);

    await page.locator(`[data-row-id="${HMIP_DIMMER}"]`).click({button: 'right'});
    await page.getByRole('menuitem', {name: 'All MASTER'}).click();
    await expect(dialog).toHaveAttribute('open', '');
    await expect(dialog.getByTestId(`all-master-section-${HMIP_DIMMER}:3`)).toBeVisible();
});

test('a device with many channels: one write, only what changed, and a failed channel keeps its changes', async ({
    page,
}) => {
    const host = await bigHost();
    try {
        const sim = host.simulator as Simulator;
        const dialog = await open(page, host.url, 'HmIP-RF', DRS8);
        // the device's own MASTER is empty; its 34 channels all have settings
        await expect(dialog.getByTestId(/^all-master-section-/)).toHaveCount(34);

        await page.getByTestId('all-master-expert').check();
        // the week programme's 750 raw parameters stay folded, the others are shown
        await expect(page.getByTestId(`all-master-fold-${DRS8}:33`)).toHaveAttribute('aria-expanded', 'false');
        const section = (index: number): Locator => dialog.getByTestId(`all-master-section-${DRS8}:${String(index)}`);
        const first = section(2).getByTestId('param-LOGIC_COMBINATION').getByRole('combobox');
        await first.selectOption({index: 2});
        // channel 3 like channel 2: the same description, so the same change
        await expect(page.getByTestId(`all-master-like-${DRS8}:3`)).toHaveText('Like channel 2');
        await page.getByTestId(`all-master-like-${DRS8}:3`).click();
        await expect(page.getByTestId(`all-master-badge-${DRS8}:3`)).toHaveText('1 changed');

        await page.getByTestId('all-master-preview').click();
        const preview = previewOf(page);
        await expect(preview.getByTestId('preview-call-0')).toContainText(`${DRS8}:2`);
        await expect(preview.getByTestId('preview-call-1')).toContainText(`${DRS8}:3`);
        await expect(preview.getByTestId('preview-call-2')).toHaveCount(0);

        // the first putParamset fails, the second goes through
        sim.injectFault({
            iface: 'hmip',
            method: 'putParamset',
            times: 1,
            fault: {faultCode: -1, faultString: 'Generic error (TRANSMISSION_PENDING)'},
        });
        await preview.getByTestId('write-confirm').click();
        await expect(preview.getByTestId('preview-results')).toContainText('Generic error');
        await expect(page.getByTestId(`all-master-badge-${DRS8}:2`)).toHaveAttribute('data-state', 'failed');
        await expect(page.getByTestId(`all-master-badge-${DRS8}:3`)).toHaveAttribute('data-state', 'written');
        expect(mastersOf(sim)).toEqual([{address: `${DRS8}:3`, values: {LOGIC_COMBINATION: 2}}]);

        // Write again sends the one that is left
        await preview.getByTestId('write-confirm').click();
        await expect(previewOf(page)).toHaveCount(0);
        await expect(page.getByTestId('all-master-status')).toHaveAttribute('data-state', 'idle');
        expect(mastersOf(sim).slice(1)).toEqual([{address: `${DRS8}:2`, values: {LOGIC_COMBINATION: 2}}]);
    } finally {
        await host.close();
    }
});

test('a week programme is in its channel’s own dialog, and the section follows what was written there', async ({
    page,
}) => {
    const host = await bigHost();
    try {
        const dialog = await open(page, host.url, 'HmIP-RF', WTH);
        await expect(dialog.getByTestId(/^all-master-section-/)).toHaveCount(2);
        await expect(page.getByTestId(`all-master-elsewhere-${WTH}:1`)).toContainText('Week programme');
        await expect(dialog.locator('[data-spec="week-profile"]')).toHaveCount(0);

        await page.getByTestId(`all-master-own-${WTH}:1`).click();
        const own = page.locator('dialog[data-testid="paramset-dialog"][open]');
        await expect(own.locator('[data-spec="week-profile"]').first()).toBeVisible();
        await own.getByTestId('paramset-expert').check();
        const field = own.getByTestId('param-TEMPERATURE_OFFSET').getByRole('spinbutton');
        await field.fill('1.5');
        await own.getByTestId('paramset-preview').click();
        await previewOf(page).getByTestId('write-confirm').click();
        await expect(previewOf(page)).toHaveCount(0);
        await own.getByRole('button', {name: 'Close'}).last().click();
        await expect(own).toHaveCount(0);

        await page.getByTestId('all-master-expert').check();
        await page.getByTestId(`all-master-fold-${WTH}:1`).click();
        await expect(
            dialog
                .getByTestId(`all-master-section-${WTH}:1`)
                .getByTestId('param-TEMPERATURE_OFFSET')
                .getByRole('spinbutton'),
        ).toHaveValue('1.5');
    } finally {
        await host.close();
    }
});

/** One scroller, the options and buttons in reach, and nothing that moves when a change, a badge or a status comes. */
for (const size of [
    {width: 1280, height: 800},
    {width: 412, height: 915},
]) {
    test(`the dialog keeps its layout at ${String(size.width)} px`, async ({page}) => {
        const host = await bigHost();
        try {
            await page.setViewportSize(size);
            const dialog = await open(page, host.url, 'HmIP-RF', DRS8);
            await page.getByTestId('all-master-expert').check();
            const section = dialog.getByTestId(`all-master-section-${DRS8}:2`);
            const field = section.getByTestId('param-LOGIC_COMBINATION').getByRole('combobox');
            await field.scrollIntoViewIfNeeded();
            const boxes = async (): Promise<unknown> => [
                await dialog.boundingBox(),
                await field.boundingBox(),
                await page.getByTestId(`all-master-badge-${DRS8}:2`).boundingBox(),
                await page.getByTestId('all-master-status').boundingBox(),
                await page.getByTestId('all-master-discard').boundingBox(),
                await page.getByTestId('all-master-preview').boundingBox(),
                await page.getByTestId(`all-master-like-${DRS8}:3`).boundingBox(),
            ];
            const before = await boxes();
            await field.selectOption({index: 2});
            await expect(page.getByTestId('all-master-status')).toHaveAttribute('data-state', 'changed');
            expect(await boxes()).toEqual(before);

            await expect(page.getByTestId('all-master-expert')).toBeInViewport();
            const body = dialog.locator('.hmm-dialog-body').first();
            expect(await body.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(false);
            const scrollers = await dialog.evaluate(
                (element) =>
                    [element, ...element.querySelectorAll('*')].filter(
                        (node) =>
                            ['auto', 'scroll'].includes(getComputedStyle(node).overflowY) &&
                            node.scrollHeight > node.clientHeight,
                    ).length,
            );
            expect(scrollers).toBe(1);
        } finally {
            await host.close();
        }
    });
}
