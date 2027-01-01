/**
 * homematic-device-config B-31: what the two positions of a contact are called. On an HM-Sec-SC position A is "closed",
 * on an HmIP-SWDO and an HM-Sec-SCo it is "open", with the same channel type; the simple view and the expert view have to
 * say the same, in the channel's own dialog and in "All MASTER", and the choice has to go to the parameter it stands at.
 */

import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

import {startForTest, type TestHost} from 'homematic-manager';
import type {Locator, Page} from '@playwright/test';
import {SIMULATOR_FIXTURE, expect, simulatorReady, test} from './fixtures.js';

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

const REAL_DESCRIPTIONS = JSON.parse(
    readFileSync(
        createRequire(import.meta.url)
            .resolve('hm-simulator/package.json')
            .replace('package.json', '') + 'data/paramset-descriptions.json',
        'utf8',
    ),
) as Record<string, unknown>;

const contact = (address: string, type: string, firmware: string, version: number) => [
    {
        ADDRESS: address,
        TYPE: type,
        VERSION: version,
        FIRMWARE: firmware,
        CHILDREN: [`${address}:0`, `${address}:1`],
        PARAMSETS: ['MASTER'],
    },
    ...['MAINTENANCE', 'SHUTTER_CONTACT'].map((channel, index) => ({
        ADDRESS: `${address}:${String(index)}`,
        TYPE: channel,
        VERSION: version,
        PARENT: address,
        PARENT_TYPE: type,
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: index,
    })),
];

const CONTACTS = [
    {
        type: 'HM-Sec-SC',
        firmware: '2.1',
        version: 16,
        iface: 'BidCos-RF',
        set: 'rfd',
        address: 'KEQ0000001',
        a: 'closed',
    },
    {type: 'HM-Sec-SCo', firmware: '1.0', version: 3, iface: 'BidCos-RF', set: 'rfd', address: 'OEQ0000001', a: 'open'},
    {
        type: 'HMIP-SWDO',
        firmware: '1.12.2',
        version: 1,
        iface: 'HmIP-RF',
        set: 'hmip',
        address: '0009D3C99ABCDE',
        a: 'open',
    },
] as const;

async function contactHost(): Promise<TestHost> {
    const fixture = structuredClone(SIMULATOR_FIXTURE) as {
        devices: Record<string, {devices: unknown[]}>;
        paramsetDescriptions: Record<string, unknown>;
    };
    for (const {type, firmware, version, iface, set, address} of CONTACTS) {
        fixture.devices[set]?.devices.push(...contact(address, type, firmware, version));
        for (const [key, description] of Object.entries(REAL_DESCRIPTIONS)) {
            if (key.startsWith(`${iface}/${type}/${firmware}/`)) fixture.paramsetDescriptions[key] = description;
        }
    }
    return startForTest({simulator: true, simulatorOptions: fixture, connection: {rega: true, language: 'en'}});
}

const other = (word: string) => (word === 'open' ? 'closed' : 'open');

async function expectPositions(scope: Locator, page: Page, expertId: string, a: string): Promise<void> {
    for (const [param, word] of [
        ['MSG_FOR_POS_A', a],
        ['MSG_FOR_POS_B', other(a)],
    ] as const) {
        const field = scope.locator(`[data-field="param:${param}"]`);
        await expect(field).toContainText(`Message in position ${word}`);
        // by default a contact reports the position it is in
        await expect(field.locator('select option:checked')).toHaveText(word);
    }
    await page.getByTestId(expertId).check();
    await expect(scope.getByTestId('param-MSG_FOR_POS_A')).toContainText(`Message in position ${a}`);
    await expect(scope.getByTestId('param-MSG_FOR_POS_B')).toContainText(`Message in position ${other(a)}`);
}

for (const {type, iface, address, a} of CONTACTS) {
    test(`${type}: position A is ${a}, in both views of both dialogs`, async ({page}, info) => {
        const host = await contactHost();
        try {
            await page.goto(`${host.url}#/${iface}/devices`);
            await page.getByTestId(`all-master-${address}`).click();
            await expect(page.getByTestId('all-master-status')).toHaveAttribute('data-state', 'idle', {
                timeout: 30_000,
            });
            const section = page.getByTestId(`all-master-section-${address}:1`);
            await section.screenshot({path: info.outputPath('simple.png')});
            await expectPositions(section, page, 'all-master-expert', a);
            await section.screenshot({path: info.outputPath('expert.png')});
            await page.getByTestId('all-master-close').click();

            await page.locator(`[data-row-id="${address}"]`).getByRole('button', {name: 'Expand row'}).click();
            await page.getByTestId(`paramsets-${address}:1`).click();
            const master = page.getByRole('menuitem', {name: 'MASTER'});
            if (await master.isVisible()) await master.click();
            const dialog = page.getByTestId('paramset-dialog');
            await expect(dialog).toHaveAttribute('open', '');
            await dialog.locator('[data-field="param:MSG_FOR_POS_A"]').waitFor();
            await expectPositions(dialog, page, 'paramset-expert', a);
        } finally {
            await host.close();
        }
    });
}
