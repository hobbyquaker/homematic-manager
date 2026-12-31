/**
 * Task 97: the HmIP routers, against the real backend and hm-simulator.
 *
 * Its own device set, so the shared fixture's counts stay what the other specs expect: an HMIP-PSM
 * whose router module is on, an HmIP-PSMCO that could route but does not, and an HmIP-WRC2 that
 * has only `ENABLE_ROUTING` (it may use a router, it is none). The Radio tab's Routers view lists
 * the two capable ones; the switch asks, then writes exactly `ROUTER_MODULE_ENABLED` to channel 0's
 * MASTER (the simulator's write log); the device table marks the device that routes and nothing
 * else.
 */

import {startForTest, type TestHost} from 'homematic-manager';

import {expect, simulatorReady, test} from './fixtures.js';

const PLUG = '0001D709A1B101';
const IDLE = '0001D709A1B201';
const WRC2 = '0001D8A9B7C601';

const BOOL = {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: false, MIN: false, MAX: true};

function device(
    serial: string,
    type: string,
    firmware: string,
    rxMode: number,
    channel: string,
    radio: number,
): unknown[] {
    return [
        {
            ADDRESS: serial,
            TYPE: type,
            VERSION: 1,
            FIRMWARE: firmware,
            CHILDREN: [`${serial}:0`, `${serial}:1`],
            PARAMSETS: ['MASTER'],
            RX_MODE: rxMode,
            RF_ADDRESS: radio,
        },
        {
            ADDRESS: `${serial}:0`,
            TYPE: 'MAINTENANCE',
            VERSION: 1,
            PARENT: serial,
            PARENT_TYPE: type,
            PARAMSETS: ['MASTER', 'VALUES'],
            INDEX: 0,
        },
        {
            ADDRESS: `${serial}:1`,
            TYPE: channel,
            VERSION: 1,
            PARENT: serial,
            PARENT_TYPE: type,
            PARAMSETS: ['MASTER', 'VALUES'],
            INDEX: 1,
        },
    ];
}

const MAINTENANCE_VALUES = {
    UNREACH: {...BOOL, OPERATIONS: 5, FLAGS: 9},
    RSSI_DEVICE: {TYPE: 'INTEGER', OPERATIONS: 5, FLAGS: 1, DEFAULT: -60, MIN: -128, MAX: 0},
};

const ROUTER_FIXTURE: Record<string, unknown> = {
    devices: {
        rfd: {devices: []},
        hmip: {
            devices: [
                ...device(PLUG, 'HMIP-PSM', '2.6.2', 0, 'SWITCH_VIRTUAL_RECEIVER', 0x10_20_30),
                ...device(IDLE, 'HmIP-PSMCO', '1.26.22', 0, 'SWITCH_VIRTUAL_RECEIVER', 0x1a_2b_3c),
                ...device(WRC2, 'HmIP-WRC2', '1.2.6', 8, 'KEY_TRANSCEIVER', 0x4d_5e_6f),
            ],
        },
    },
    config: {listenAddress: '127.0.0.1', binrpcListenPort: 0, xmlrpcListenPort: 0},
    paramsetDescriptions: {
        'HmIP-RF/HMIP-PSM/2.6.2/1//MASTER': {},
        // the first plug routes: the simulator starts every value at its default
        'HmIP-RF/HMIP-PSM/2.6.2/1/MAINTENANCE/MASTER': {
            ROUTER_MODULE_ENABLED: {...BOOL, DEFAULT: true},
            ENABLE_ROUTING: {...BOOL, DEFAULT: true},
        },
        'HmIP-RF/HMIP-PSM/2.6.2/1/MAINTENANCE/VALUES': MAINTENANCE_VALUES,
        'HmIP-RF/HMIP-PSM/2.6.2/1/SWITCH_VIRTUAL_RECEIVER/MASTER': {},
        'HmIP-RF/HMIP-PSM/2.6.2/1/SWITCH_VIRTUAL_RECEIVER/VALUES': {STATE: {...BOOL, OPERATIONS: 7}},
        'HmIP-RF/HmIP-PSMCO/1.26.22/1//MASTER': {},
        'HmIP-RF/HmIP-PSMCO/1.26.22/1/MAINTENANCE/MASTER': {
            ROUTER_MODULE_ENABLED: BOOL,
            ENABLE_ROUTING: {...BOOL, DEFAULT: true},
        },
        'HmIP-RF/HmIP-PSMCO/1.26.22/1/MAINTENANCE/VALUES': MAINTENANCE_VALUES,
        'HmIP-RF/HmIP-PSMCO/1.26.22/1/SWITCH_VIRTUAL_RECEIVER/MASTER': {},
        'HmIP-RF/HmIP-PSMCO/1.26.22/1/SWITCH_VIRTUAL_RECEIVER/VALUES': {STATE: {...BOOL, OPERATIONS: 7}},
        'HmIP-RF/HmIP-WRC2/1.2.6/1//MASTER': {},
        // a battery remote: it may talk through a router, it routes for nobody
        'HmIP-RF/HmIP-WRC2/1.2.6/1/MAINTENANCE/MASTER': {ENABLE_ROUTING: {...BOOL, DEFAULT: true}},
        'HmIP-RF/HmIP-WRC2/1.2.6/1/MAINTENANCE/VALUES': MAINTENANCE_VALUES,
        'HmIP-RF/HmIP-WRC2/1.2.6/1/KEY_TRANSCEIVER/MASTER': {},
        'HmIP-RF/HmIP-WRC2/1.2.6/1/KEY_TRANSCEIVER/VALUES': {PRESS_SHORT: {TYPE: 'ACTION', OPERATIONS: 6, FLAGS: 1}},
    },
    rega: {
        port: 0,
        listenAddress: '127.0.0.1',
        channels: [
            {id: 6000, address: PLUG, name: 'Steckdose Terrasse'},
            {id: 6010, address: IDLE, name: 'Steckdose Wohnzimmer'},
            {id: 6020, address: WRC2, name: 'Wandtaster Diele'},
        ],
    },
    interfaces: {hmip: {configPendingMode: 'hmip'}},
};

let host: TestHost;

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

test.beforeEach(async () => {
    host = await startForTest({
        simulator: true,
        simulatorOptions: structuredClone(ROUTER_FIXTURE),
        connection: {rega: true, language: 'en'},
    });
});

test.afterEach(async () => {
    await host.close();
});

test('the device table marks the device that routes, and only that one', async ({page}, testInfo) => {
    await page.goto(`${host.url}#/HmIP-RF/devices`);
    const marker = page.getByTestId(`router-${PLUG}`);
    await expect(marker).toBeVisible();
    await expect(marker).toHaveAttribute('title', 'Routes for other HmIP devices');
    await expect(page.locator(`[data-row-id="${PLUG}"]`)).toContainText('HMIP-PSM');
    await expect(page.locator(`[data-row-id="${IDLE}"]`)).toBeVisible();
    await expect(page.getByTestId(`router-${IDLE}`)).toHaveCount(0);
    await expect(page.getByTestId(`router-${WRC2}`)).toHaveCount(0);
    await page.getByTestId('devices-table').screenshot({path: testInfo.outputPath('router-marker-light.png')});
    await page.emulateMedia({colorScheme: 'dark'});
    await page.getByTestId('devices-table').screenshot({path: testInfo.outputPath('router-marker-dark.png')});
});

test('the Routers view lists the capable devices and switches one after asking', async ({page}, testInfo) => {
    await page.goto(`${host.url}#/HmIP-RF/rssi`);
    await page.getByTestId('radio-view-routers').click();
    const table = page.getByTestId('routers-table');
    await expect(table.locator(`[data-row-id="${PLUG}"]`)).toContainText('Steckdose Terrasse');
    await expect(table.locator(`[data-row-id="${IDLE}"]`)).toContainText('Steckdose Wohnzimmer');
    await expect(table.locator(`[data-row-id="${PLUG}"]`)).toContainText(PLUG);
    await expect(table.locator(`[data-row-id="${PLUG}"]`)).toContainText('HMIP-PSM');
    await expect(table.locator(`[data-row-id="${WRC2}"]`)).toHaveCount(0);
    await expect(table).toContainText('1 of 2 route');
    await expect(page.getByTestId(`routing-switch-${PLUG}`)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId(`routing-switch-${IDLE}`)).toHaveAttribute('aria-checked', 'false');
    // the first plug routes and has a table to read, the PSMCO does not
    await expect(page.getByTestId(`routing-table-${PLUG}`)).toBeEnabled();
    await expect(page.getByTestId(`routing-table-${IDLE}`)).toBeDisabled();
    await expect(page.getByTestId(`routing-table-${IDLE}`)).toHaveAttribute(
        'title',
        'Routing is switched off on this device',
    );
    await page.screenshot({path: testInfo.outputPath('routers-light.png')});

    // cancel writes nothing
    const before = (host.simulator.getWriteLog() as unknown[]).length;
    await page.getByTestId(`routing-switch-${IDLE}`).click();
    const dialog = page.getByTestId('routing-switch-dialog');
    await expect(dialog).toContainText('Switch routing on?');
    await expect(dialog).toContainText(`Steckdose Wohnzimmer (${IDLE})`);
    await page.getByTestId('routing-switch-cancel').click();
    await expect(dialog).toBeHidden();
    expect(host.simulator.getWriteLog()).toHaveLength(before);

    // confirmed: one MASTER write of exactly the switch, on channel 0
    await page.getByTestId(`routing-switch-${IDLE}`).click();
    await page.getByTestId('routing-switch-confirm').click();
    await expect(page.getByTestId(`routing-switch-${IDLE}`)).toHaveAttribute('aria-checked', 'true');
    await expect(table).toContainText('2 of 2 route');
    const writes = (host.simulator.getWriteLog() as {address: string; paramset: string; values: unknown}[]).slice(
        before,
    );
    expect(writes.map((write) => [write.address, write.paramset, write.values])).toEqual([
        [`${IDLE}:0`, 'MASTER', {ROUTER_MODULE_ENABLED: true}],
    ]);

    // the device table now marks it too
    await page.goto(`${host.url}#/HmIP-RF/devices`);
    await expect(page.getByTestId(`router-${IDLE}`)).toBeVisible();

    // dark mode and a phone's width: the view still fits and nothing overflows the page
    await page.emulateMedia({colorScheme: 'dark'});
    await page.setViewportSize({width: 390, height: 800});
    await page.goto(`${host.url}#/HmIP-RF/rssi`);
    await page.getByTestId('radio-view-routers').click();
    await expect(page.getByTestId(`routing-switch-${PLUG}`)).toBeVisible();
    await page.screenshot({path: testInfo.outputPath('routers-dark-phone.png')});
});

test('the Graph reads the routing tables on the click only, and a router that does not answer is named', async ({
    page,
}, testInfo) => {
    // hm-simulator 1.4 has no ROUTING_TABLE paramset (it answers with a fault, as a router out of
    // reach would end); the network drawn from a table that was read is covered by the component
    // tests against the demo transport
    await page.goto(`${host.url}#/HmIP-RF/rssi`);
    await page.getByTestId('radio-view-routers').click();
    await page.getByTestId('routers-mode-graph').click();
    const status = page.getByTestId('routing-read-status');
    await expect(status).toContainText('Not read yet');
    await expect(page.getByTestId('routing-read')).toBeEnabled();
    // before the read every device hangs on the access point, assumed
    await expect(page.locator(`[data-testid$="-${WRC2}"].hmm-network-assumed`)).toHaveCount(1);
    await expect(page.locator(`[data-testid$="-${IDLE}"].hmm-network-assumed`)).toHaveCount(1);
    await expect(page.getByTestId(`node-${PLUG}`)).toHaveClass(/hmm-network-router/);
    await expect(page.getByTestId('routing-routes')).toContainText('No routes read yet');

    await page.getByTestId('routing-read').click();
    await expect(status).toContainText('Last read');
    await expect(page.getByTestId('routing-read-failures')).toContainText('Not answered: Steckdose Terrasse');
    await page.screenshot({path: testInfo.outputPath('routing-graph-light.png')});

    // the router's node opens what the read brought: here the error
    await page.getByTestId(`node-${PLUG}`).click();
    await expect(page.getByTestId('router-table-error')).toContainText('The router did not answer');
    await page.keyboard.press('Escape');

    await page.emulateMedia({colorScheme: 'dark'});
    await page.screenshot({path: testInfo.outputPath('routing-graph-dark.png')});
    await page.setViewportSize({width: 390, height: 900});
    await expect(page.getByTestId('routing-graph')).toBeVisible();
    await page.screenshot({path: testInfo.outputPath('routing-graph-dark-phone.png'), fullPage: true});
});

test('without a router that routes the button is grey and the reason stands beside it, the graph where it was', async ({
    page,
}, testInfo) => {
    await page.goto(`${host.url}#/HmIP-RF/rssi`);
    await page.getByTestId('radio-view-routers').click();
    await page.getByTestId('routers-mode-graph').click();
    await expect(page.getByTestId('routing-read')).toBeEnabled();
    const top = async (): Promise<number> => (await page.getByTestId('routing-graph').boundingBox())?.y ?? -1;
    const before = await top();

    await page.getByTestId('routers-mode-list').click();
    await page.getByTestId(`routing-switch-${PLUG}`).click();
    await page.getByTestId('routing-switch-confirm').click();
    await expect(page.getByTestId(`routing-switch-${PLUG}`)).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('routers-mode-graph').click();
    await expect(page.getByTestId('routing-read')).toBeDisabled();
    await expect(page.getByTestId('routing-read-status')).toContainText('No device has routing switched on');
    expect(await top()).toBe(before);
    await page.screenshot({path: testInfo.outputPath('routing-reason-light.png')});
    await page.emulateMedia({colorScheme: 'dark'});
    await page.screenshot({path: testInfo.outputPath('routing-reason-dark.png')});
    await page.setViewportSize({width: 390, height: 900});
    // the whole sentence is on a phone's screen
    const reason = await page.getByTestId('routing-read-status').boundingBox();
    expect((reason?.x ?? 0) + (reason?.width ?? 999)).toBeLessThanOrEqual(390);
    await page.screenshot({path: testInfo.outputPath('routing-reason-dark-phone.png')});
});

/** The kinds of connection, as a system reports them: two access points, a gateway, a wired actuator. */
const HAP = '3014F711A00B01';
const DRAP = '3014F711A00B02';
const DALI = '0031A0C9D1E201';
const DRS8 = '0026DD89E1F201';

function connectionFixture(): Record<string, unknown> {
    const fixture = structuredClone(ROUTER_FIXTURE) as {
        devices: {hmip: {devices: unknown[]}};
        paramsetDescriptions: Record<string, unknown>;
        rega: {channels: unknown[]};
    };
    fixture.devices.hmip.devices.push(
        ...device(HAP, 'HmIP-HAP', '2.4.12', 0, 'SWITCH_VIRTUAL_RECEIVER', 0xaf_00_01),
        ...device(DRAP, 'HmIPW-DRAP', '2.2.24', 0, 'SWITCH_VIRTUAL_RECEIVER', 0xae_00_01),
        ...device(DALI, 'HmIP-DRG-DALI', '1.4.8', 14, 'UNIVERSAL_LIGHT_RECEIVER', 0x51_00_01),
        ...device(DRS8, 'HmIPW-DRS8', '1.2.4', 12, 'SWITCH_VIRTUAL_RECEIVER', 0x52_00_01),
    );
    const add = (type: string, channel: string, master: unknown, values: unknown): void => {
        fixture.paramsetDescriptions[`HmIP-RF/${type}/1//MASTER`] = {};
        fixture.paramsetDescriptions[`HmIP-RF/${type}/1/MAINTENANCE/MASTER`] = master;
        fixture.paramsetDescriptions[`HmIP-RF/${type}/1/MAINTENANCE/VALUES`] = values;
        fixture.paramsetDescriptions[`HmIP-RF/${type}/1/${channel}/MASTER`] = {};
        fixture.paramsetDescriptions[`HmIP-RF/${type}/1/${channel}/VALUES`] = {STATE: {...BOOL, OPERATIONS: 7}};
    };
    const router = {ROUTER_MODULE_ENABLED: {...BOOL, DEFAULT: true}, ENABLE_ROUTING: {...BOOL, DEFAULT: true}};
    const unreach = {UNREACH: {...BOOL, OPERATIONS: 5, FLAGS: 9}};
    const address = (value: string): unknown => ({
        ...unreach,
        IP_ADDRESS: {TYPE: 'STRING', OPERATIONS: 5, FLAGS: 1, DEFAULT: value},
    });
    add('HmIP-HAP/2.4.12', 'SWITCH_VIRTUAL_RECEIVER', router, address('192.0.2.21'));
    add('HmIPW-DRAP/2.2.24', 'SWITCH_VIRTUAL_RECEIVER', router, address('192.0.2.22'));
    add('HmIP-DRG-DALI/1.4.8', 'UNIVERSAL_LIGHT_RECEIVER', {}, unreach);
    add('HmIPW-DRS8/1.2.4', 'SWITCH_VIRTUAL_RECEIVER', {}, unreach);
    fixture.rega.channels.push(
        {id: 6030, address: HAP, name: 'Access Point Dachboden'},
        {id: 6040, address: DRAP, name: 'Wired Access Point'},
        {id: 6050, address: DALI, name: 'DALI Gateway'},
        {id: 6060, address: DRS8, name: 'Schaltaktor Verteiler'},
    );
    return fixture as unknown as Record<string, unknown>;
}

test('the graph and the table tell radio, IP and wired links apart', async ({page}, testInfo) => {
    await host.close();
    host = await startForTest({
        simulator: true,
        simulatorOptions: connectionFixture(),
        connection: {rega: true, language: 'en'},
    });
    await page.goto(`${host.url}#/HmIP-RF/rssi`);
    await page.getByTestId('radio-view-routers').click();
    const table = page.getByTestId('routers-table');
    // the access points are listed as routers, and their tables are not to be had
    await expect(page.getByTestId(`routing-table-${HAP}`)).toHaveAttribute(
        'title',
        'An access point on the network: its routing table cannot be read',
    );
    await expect(table.locator(`[data-row-id="${HAP}"]`).getByText('IP', {exact: true})).toBeVisible();
    await expect(table.locator(`[data-row-id="${PLUG}"]`).getByText('Radio', {exact: true})).toBeVisible();
    // a gateway routes for nobody
    await expect(table.locator(`[data-row-id="${DALI}"]`)).toHaveCount(0);
    await page.screenshot({path: testInfo.outputPath('connections-list-light.png')});

    await page.getByTestId('routers-mode-graph').click();
    const kindOf = (kind: string) => page.locator(`line.hmm-network-link-${kind}`);
    await expect(kindOf('ip')).toHaveCount(3);
    await expect(kindOf('wired')).toHaveCount(1);
    await expect(kindOf('radio')).toHaveCount(3);
    await expect(kindOf('unknown')).toHaveCount(0);
    await expect(page.getByTestId(`edge-${DRAP}-${DRS8}`)).toHaveClass(/hmm-network-link-wired/);
    const routes = page.getByTestId('routing-routes');
    await expect(routes.locator('tr', {hasText: 'DALI Gateway'})).toContainText('IP');
    await expect(routes.locator('tr', {hasText: 'Schaltaktor Verteiler'})).toContainText('Wired');
    await page.screenshot({path: testInfo.outputPath('connections-light.png')});
    await page.emulateMedia({colorScheme: 'dark'});
    await page.screenshot({path: testInfo.outputPath('connections-dark.png')});
    await page.setViewportSize({width: 390, height: 1100});
    // legend and graph fit the screen
    for (const part of ['routing-graph', 'routing-legend']) {
        const box = await page.getByTestId(part).boundingBox();
        expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
    }
    await page.screenshot({path: testInfo.outputPath('connections-dark-phone.png')});
});
