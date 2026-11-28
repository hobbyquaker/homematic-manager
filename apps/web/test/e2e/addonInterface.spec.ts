/**
 * B-107: connected to an openccu-lite system, every interface the system offers is there without
 * configuring it - lite-addon-logic's `Logic` too, its variables and programs as devices. An addon
 * installed while the app runs appears in the picker, offers only what its process lists (no
 * pairing, no Links tab), and leaves the picker again when the addon is removed. occulite-client's
 * `FakeBox` stands in for the system, as in the backend's tests.
 */

import type {IncomingMessage, ServerResponse} from 'node:http';

import {startForTest, type TestHost} from 'homematic-manager';
import {FakeBox} from 'occulite-client/testing';

import {expect, test} from './fixtures.js';

const TOKEN = 'olt_e2e_b107';
const DEVICE = '0001D3C99A0082';

const LOGIC_METHODS = [
    'getDeviceDescription',
    'getParamset',
    'getParamsetDescription',
    'getServiceMessages',
    'getValue',
    'getVersion',
    'init',
    'listDevices',
    'ping',
    'putParamset',
    'setValue',
    'system.listMethods',
    'system.multicall',
];

const LOGIC_DEVICES = [
    {
        ADDRESS: 'SV0000001',
        TYPE: 'LOGIC_VARIABLE',
        VERSION: 1,
        CHILDREN: ['SV0000001:0', 'SV0000001:1'],
        PARAMSETS: ['MASTER'],
    },
    {ADDRESS: 'SV0000001:0', TYPE: 'MAINTENANCE', PARENT: 'SV0000001', VERSION: 1, PARAMSETS: ['MASTER', 'VALUES']},
    {ADDRESS: 'SV0000001:1', TYPE: 'VARIABLE', PARENT: 'SV0000001', VERSION: 1, PARAMSETS: ['MASTER', 'VALUES']},
];

let fake: FakeBox | undefined;
let host: TestHost | undefined;

test.afterEach(async () => {
    await host?.close();
    host = undefined;
    await fake?.stop();
    fake = undefined;
});

/** FakeBox answers no `system.listMethods`; Logic's process does, and the system forwards it. */
function answerListMethods(box: FakeBox, interfaceName: string, methods: string[]): void {
    const inner = box as unknown as {
        handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
        body: (req: IncomingMessage) => Promise<unknown>;
    };
    const handle = inner.handle.bind(box);
    const body = inner.body.bind(box);
    const read = new WeakMap<IncomingMessage, unknown>();
    inner.body = (req) => (read.has(req) ? Promise.resolve(read.get(req)) : body(req));
    inner.handle = async (req, res) => {
        if (req.method === 'POST' && req.url === `/api/rpc/v1/json/${interfaceName}`) {
            const call = (await body(req)) as {method?: string; id?: unknown} | undefined;
            read.set(req, call);
            if (!Array.isArray(call) && call?.method === 'system.listMethods') {
                res.writeHead(200, {'Content-Type': 'application/json'});
                res.end(JSON.stringify({jsonrpc: '2.0', id: call.id, result: methods}));
                return;
            }
        }
        await handle(req, res);
    };
}

async function connect(): Promise<{host: TestHost; fake: FakeBox}> {
    fake = new FakeBox({
        token: TOKEN,
        interfaces: ['HmIP-RF'],
        devices: {
            'HmIP-RF': [
                {
                    ADDRESS: DEVICE,
                    TYPE: 'HmIP-PS',
                    FIRMWARE: '1.4.8',
                    VERSION: 1,
                    CHILDREN: [`${DEVICE}:0`],
                    PARAMSETS: ['MASTER'],
                },
                {
                    ADDRESS: `${DEVICE}:0`,
                    TYPE: 'MAINTENANCE',
                    PARENT: DEVICE,
                    VERSION: 1,
                    PARAMSETS: ['MASTER', 'VALUES'],
                },
            ],
        },
        descriptions: {'Logic.SV0000001:1': {VALUE: {TYPE: 'FLOAT', OPERATIONS: 7}}},
        values: {'Logic.SV0000001:1.VALUE': {value: 21.5}},
        meta: {revision: 1, objects: {}, enums: {}},
    });
    answerListMethods(fake, 'Logic', LOGIC_METHODS);
    const url = await fake.start();
    host = await startForTest();
    await host.backend!.request('config.set', {
        host: new URL(url).host,
        interfaces: ['HmIP-RF'],
        autoDetect: false,
        extraInterfaces: [],
        tls: false,
        rega: false,
        metaToken: TOKEN,
        callback: {ip: '', xmlrpcPort: 0, binrpcPort: 0},
        language: 'en',
        writePaceMs: 0,
    } as never);
    return {host, fake};
}

test("an addon's interface appears without configuring it, offers what it lists, and goes with the addon (B-107)", async ({
    page,
}) => {
    const {host, fake} = await connect();
    await page.goto(`${host.url}#/HmIP-RF/devices`);
    await expect(page.locator(`[data-row-id="${DEVICE}"]`)).toBeVisible();
    await expect.poll(() => fake.streamsOpened).toBeGreaterThan(0);

    const picker = page.getByTestId('interface-select');
    await picker.getByTestId('interface-select-trigger').click();
    await expect(picker.getByTestId('interface-item-Logic')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // the addon is installed on the system while the page is open
    fake.addInterface('Logic', {devices: LOGIC_DEVICES});
    await picker.getByTestId('interface-select-trigger').click();
    await expect(picker.getByTestId('interface-item-Logic')).toContainText('lite-rpc');
    await picker.getByTestId('interface-item-Logic').click();

    await expect(page).toHaveURL(/#\/Logic\/devices$/);
    await expect(page.locator('[data-row-id="SV0000001"]')).toBeVisible();
    // Logic's process has no install mode and no links, and says so
    await expect(page.getByTestId('devices-add')).toBeDisabled();
    await expect(page.getByRole('tab', {name: 'Devices'})).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', {name: /Links/})).toHaveCount(0);

    // a variable's value, through the system's lite-rpc
    await page.locator('[data-row-id="SV0000001"]').getByRole('button', {name: 'Expand row'}).click();
    await page.getByTestId('paramset-SV0000001:1-VALUES').click();
    await expect(page.getByTestId('param-VALUE').locator('input')).toHaveValue('21.5');
    await page.keyboard.press('Escape');

    // the addon is removed: its interface leaves the picker, and the app goes back to a configured one
    fake.opts.interfaces = ['HmIP-RF'];
    fake.push('interface', {interface: 'Logic', state: 'removed'});
    await expect(page).toHaveURL(/#\/HmIP-RF\/devices$/);
    await picker.getByTestId('interface-select-trigger').click();
    await expect(picker.getByTestId('interface-item-Logic')).toHaveCount(0);
    await expect(picker.getByTestId('interface-item-HmIP-RF')).toBeVisible();
});
