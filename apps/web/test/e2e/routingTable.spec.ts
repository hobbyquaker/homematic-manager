/**
 * A router's table with 150 entries, in the dialog and in the network graph.
 *
 * The real backend against hm-simulator, with one answer put in on the way: the simulator has no
 * `ROUTING_TABLE` paramset, so the page's WebSocket is routed through the test, which answers the
 * read of that paramset with the table of `packages/ui/test/fixtures/routingTable150.ts` and passes
 * everything else on.
 */

import {startForTest, type TestHost} from 'homematic-manager';
import type {Page} from '@playwright/test';

import {DEVICES, ROUTER, routingTableOf} from '../../../../packages/ui/test/fixtures/routingTable150.js';
import {expect, simulatorReady, test} from './fixtures.js';

const BOOL = {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: false, MIN: false, MAX: true};
const UNREACH = {UNREACH: {...BOOL, OPERATIONS: 5, FLAGS: 9}};
const IP = {...UNREACH, IP_ADDRESS: {TYPE: 'STRING', OPERATIONS: 5, FLAGS: 1, DEFAULT: '192.0.2.21'}};
const ROUTING = {ROUTER_MODULE_ENABLED: {...BOOL, DEFAULT: true}, ENABLE_ROUTING: {...BOOL, DEFAULT: true}};
const KINDS = {
    'HMIP-PSM': {firmware: '2.6.2', master: ROUTING, values: UNREACH},
    // it could route: the table says which do, this keeps the test at one table to read
    'HmIP-PSMCO': {firmware: '1.26.22', master: {...ROUTING, ROUTER_MODULE_ENABLED: BOOL}, values: UNREACH},
    'HmIP-WRC2': {firmware: '1.2.6', master: {}, values: UNREACH},
    'HmIP-HAP': {firmware: '2.4.12', master: ROUTING, values: IP},
    'HmIP-RCV-50': {firmware: '1.0.0', master: {}, values: UNREACH},
} as const;

/** `routers`: how many routers have a table to read; the other plugs could route and do not. */
function simulatorOptions(routers: number): Record<string, unknown> {
    const plugs = DEVICES.filter(({type}) => type === 'HmIP-PSMCO').slice(0, routers - 1);
    const devices = DEVICES.map((device) => (plugs.includes(device) ? {...device, type: ROUTER.type} : device));
    return {
        devices: {
            rfd: {devices: []},
            hmip: {
                devices: devices.flatMap(({address, type, radio}) => [
                    {
                        ADDRESS: address,
                        TYPE: type,
                        VERSION: 1,
                        FIRMWARE: KINDS[type].firmware,
                        CHILDREN: [`${address}:0`],
                        PARAMSETS: ['MASTER'],
                        RX_MODE: 0,
                        RF_ADDRESS: radio,
                    },
                    {
                        ADDRESS: `${address}:0`,
                        TYPE: 'MAINTENANCE',
                        VERSION: 1,
                        PARENT: address,
                        PARENT_TYPE: type,
                        PARAMSETS: ['MASTER', 'VALUES'],
                        INDEX: 0,
                    },
                ]),
            },
        },
        config: {listenAddress: '127.0.0.1', binrpcListenPort: 0, xmlrpcListenPort: 0},
        paramsetDescriptions: Object.fromEntries(
            Object.entries(KINDS).flatMap(([type, {firmware, master, values}]) => [
                [`HmIP-RF/${type}/${firmware}/1//MASTER`, {}],
                [`HmIP-RF/${type}/${firmware}/1/MAINTENANCE/MASTER`, master],
                [`HmIP-RF/${type}/${firmware}/1/MAINTENANCE/VALUES`, values],
            ]),
        ),
        rega: {
            port: 0,
            listenAddress: '127.0.0.1',
            channels: DEVICES.filter(({type}) => type !== 'HmIP-RCV-50').map(({address, name}, i) => ({
                id: 6000 + 10 * i,
                address,
                name,
            })),
        },
        interfaces: {hmip: {configPendingMode: 'hmip'}},
    };
}

type Answer = 'table' | 'silent' | 'never';

/** Answers the reads of a routing table, the nth one as told; everything else goes to the backend and back. */
async function answerRoutingTable(
    page: Page,
    answers: readonly Answer[],
    asked: unknown[],
    dutyCycle: number | undefined,
): Promise<void> {
    await page.routeWebSocket(/.*/, (socket) => {
        const server = socket.connectToServer();
        socket.onMessage((message) => {
            const frame = JSON.parse(String(message)) as {id?: number; m?: string; p?: unknown[]};
            if (frame.m === 'bidcos.interfaces' && dutyCycle !== undefined) {
                // every table costs something
                const gateway = {ADDRESS: 'HmIP-RCV-1', TYPE: 'HMIP_CCU2', CONNECTED: true, DEFAULT: true};
                socket.send(
                    JSON.stringify({t: 'res', id: frame.id, r: [{...gateway, DUTY_CYCLE: dutyCycle + asked.length}]}),
                );
                return;
            }
            if (frame.m !== 'paramset.get' || frame.p?.[2] !== 'ROUTING_TABLE') {
                server.send(message);
                return;
            }
            const nth = asked.length;
            const answer = answers[nth] ?? 'table';
            asked.push(frame.p[1]);
            if (answer === 'table') {
                socket.send(JSON.stringify({t: 'res', id: frame.id, r: routingTableOf(nth)}));
            } else if (answer === 'silent') {
                const error = {message: 'HmIP-RF: getParamset: Invalid XML-RPC message', kind: 'connection'};
                socket.send(JSON.stringify({t: 'err', id: frame.id, e: error}));
            }
        });
    });
}

let host: TestHost;

test.beforeAll(async () => {
    test.skip(!(await simulatorReady()), 'hm-simulator is not installed');
});

test.afterEach(async () => {
    await host.close();
});

/** Opens the list of routers; what is returned fills with the routers that are asked for their table. */
async function start(
    page: Page,
    {
        language = 'de',
        answers = ['table'],
        dutyCycle,
    }: {language?: 'de' | 'en'; answers?: readonly Answer[]; dutyCycle?: number} = {},
): Promise<unknown[]> {
    const asked: unknown[] = [];
    host = await startForTest({
        simulator: true,
        simulatorOptions: simulatorOptions(answers.length),
        connection: {rega: true, language},
    });
    await answerRoutingTable(page, answers, asked, dutyCycle);
    await page.goto(`${host.url}#/HmIP-RF/rssi`);
    await page.getByTestId('radio-view-routers').click();
    await expect(page.getByTestId(`routing-table-${ROUTER.address}`)).toBeEnabled();
    return asked;
}

test('the dialog lists 150 entries by name, marks the chosen one in the graph and hides what is not verified', async ({
    page,
}, testInfo) => {
    await start(page);
    await page.getByTestId(`routing-table-${ROUTER.address}`).click();
    const dialog = page.getByTestId('router-table-dialog');
    const rows = dialog.locator('tbody tr');
    await expect(rows).toHaveCount(150);
    await expect(rows.first()).toContainText('Access Point Dachboden C00004');
    await expect(rows.last()).toContainText('nicht in der Geräteliste');
    await expect(dialog).not.toContainText('000000');
    // the list stands over the graph, and scrolls in itself
    const list = await dialog.locator('table').locator('..').boundingBox();
    const graph = await page.getByTestId('router-graph').boundingBox();
    expect((list?.y ?? 0) + (list?.height ?? 0)).toBeLessThanOrEqual(graph?.y ?? 0);
    await page.screenshot({path: testInfo.outputPath('table-light.png')});

    await rows.filter({hasText: 'Stehlampe Bibliothek'}).first().click();
    const detail = page.getByTestId('router-detail');
    await expect(detail).toContainText('Stehlampe Bibliothek');
    await expect(detail).toContainText('Nächster Hop: Access Point Dachboden');
    // the pointer names any other device while it is there
    await detail.scrollIntoViewIfNeeded();
    const hap = page.getByTestId('router-node-3014F711C00A01');
    await hap.hover();
    await expect(detail).toContainText('Access Point Werkstatt');
    await page.screenshot({path: testInfo.outputPath('graph-light.png')});
    await page.emulateMedia({colorScheme: 'dark'});
    await page.screenshot({path: testInfo.outputPath('graph-dark.png')});

    await page.getByTestId('routing-hide-unverified').check();
    await expect(rows).toHaveCount(131);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // the same on the page
    await page.getByTestId('routers-mode-graph').click();
    const routes = page.getByTestId('routing-routes');
    await expect(routes).toContainText('Stehlampe Bibliothek');
    await expect(routes).not.toContainText('keine Route');
    await page.getByTestId('network-hide-unverified').uncheck();
    await expect(routes.locator('tr', {hasText: '0A1005'})).toContainText('keine Route');
    await expect(page.getByTestId('node-000000')).toHaveCount(0);
    await page.screenshot({path: testInfo.outputPath('network-dark.png')});
});

test('the dialog fits a phone, and its graph zooms within its box', async ({browser}, testInfo) => {
    const context = await browser.newContext({
        viewport: {width: 390, height: 844},
        hasTouch: true,
    });
    const page = await context.newPage();
    await start(page, {language: 'en'});
    await page.getByTestId(`routing-table-${ROUTER.address}`).click();
    const dialog = page.getByTestId('router-table-dialog');
    await expect(dialog.locator('tbody tr')).toHaveCount(150);
    const graph = page.getByTestId('router-graph');
    const frame = graph.locator('..');
    await frame.scrollIntoViewIfNeeded();
    const before = await frame.boundingBox();
    expect((before?.x ?? 0) + (before?.width ?? 999)).toBeLessThanOrEqual(390);

    await page.getByTestId('router-node-3014F711C00A01').tap();
    await expect(page.getByTestId('router-detail')).toContainText('Access Point Werkstatt');
    const detail = await page.getByTestId('router-detail').boundingBox();
    await page.getByTestId('router-graph-zoom-in').tap();
    await page.getByTestId('router-graph-zoom-in').tap();
    await expect(page.getByTestId('router-graph-zoom-reset')).toHaveText('200 %');
    expect((await graph.boundingBox())?.width).toBeGreaterThan((before?.width ?? 999) * 1.9);
    expect((await frame.boundingBox())?.width).toBe(before?.width);
    expect((await page.getByTestId('router-detail').boundingBox())?.height).toBe(detail?.height);
    // the chosen device stays in view
    await expect(page.getByTestId('router-node-3014F711C00A01')).toBeInViewport();
    await page.screenshot({path: testInfo.outputPath('graph-phone.png')});
    await context.close();
});

test('reading nine routers shows each result at once, names the one being read, and stops on cancel', async ({
    page,
}, testInfo) => {
    const answers: Answer[] = ['table', 'silent', 'never', ...Array<Answer>(6).fill('table')];
    const asked = await start(page, {answers});
    await page.getByTestId('routers-mode-graph').click();
    const status = page.getByTestId('routing-read-status');
    const routers = page.getByTestId('routing-routers').locator('li');
    await expect(routers).toHaveCount(9);
    const top = async (): Promise<number | undefined> => (await page.getByTestId('routing-graph').boundingBox())?.y;
    const before = await top();

    await page.getByTestId('routing-read').click();
    // the first table is drawn while the others are still to come
    await expect(page.getByTestId('routing-routes')).toContainText('Stehlampe Bibliothek');
    await expect(status).toContainText(/Lese [23] von 9: /);
    await expect(status).toContainText('Lese 3 von 9: ');
    await expect.poll(() => asked.length).toBe(3);
    await expect(page.locator('[data-state="read"]')).toHaveCount(1);
    await expect(page.locator('[data-state="silent"]')).toHaveCount(1);
    await expect(page.locator('[data-state="now"]')).toHaveCount(1);
    await expect(page.locator('[data-state="waiting"]')).toHaveCount(6);
    await expect(page.getByTestId('routing-read-failures')).toContainText('Nicht geantwortet: ');
    expect(await top()).toBe(before);
    await page.screenshot({path: testInfo.outputPath('reading-light.png')});
    await page.emulateMedia({colorScheme: 'dark'});
    await page.screenshot({path: testInfo.outputPath('reading-dark.png')});

    // by keyboard: it is the next stop after the disabled button
    await page.getByTestId('routing-cancel').focus();
    await page.keyboard.press('Enter');
    await expect(status).toContainText('Abgebrochen. Nur die Abfrage von');
    await expect(page.getByTestId('routing-cancel')).toBeDisabled();
    expect(await top()).toBe(before);
    await page.setViewportSize({width: 390, height: 844});
    const box = await page.getByTestId('routing-cancel').boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
    await page.screenshot({path: testInfo.outputPath('reading-dark-phone.png')});
    // longer than the pause between two routers: nobody else is asked
    await page.waitForTimeout(2500);
    expect(asked).toHaveLength(3);
});

test('the graph of nine routers shows them alone, and a device with its routes when it is chosen', async ({
    page,
}, testInfo) => {
    await page.setViewportSize({width: 1440, height: 900});
    const asked = await start(page, {answers: Array<Answer>(9).fill('table'), dutyCycle: 42});
    await page.getByTestId('routers-mode-graph').click();
    const graph = page.getByTestId('routing-graph');
    const nodes = graph.locator('.hmm-network-node');
    const duty = page.getByTestId('routing-duty-cycle');
    await expect(duty).toContainText('Duty Cycle 42 %');
    const place = async (): Promise<unknown> => [await graph.boundingBox(), await duty.boundingBox()];
    const before = await place();

    await page.getByTestId('routing-read').click();
    await expect(duty).toContainText('Duty Cycle 43 %');
    await expect(page.locator('[data-state="read"]')).toHaveCount(9, {timeout: 40_000});
    await expect(duty).toContainText('Duty Cycle 51 %');
    expect(asked).toHaveLength(9);
    expect(await place()).toEqual(before);
    // the central, two access points, nine routers and the plugs the tables call routers
    await expect(nodes).toHaveCount(3 + 19);
    await expect(page.getByTestId('routing-list-count')).toHaveText('151 von 151');
    await page.screenshot({path: testInfo.outputPath('overview-light.png')});

    const search = page.getByTestId('routing-search');
    await search.fill('fenster biblio');
    await expect(page.getByTestId('routing-list-count')).toHaveText('1 von 151');
    await search.press('Enter');
    const chosen = page.locator('.hmm-network-row-focus');
    await expect(chosen).toContainText('Fenster Bibliothek');
    await expect(nodes).toHaveCount(23);
    await expect(page.getByTestId('network-detail')).toContainText('Fenster Bibliothek');
    expect(await page.locator('.hmm-network-route').count()).toBeGreaterThan(4);
    expect(await place()).toEqual(before);
    await page.screenshot({path: testInfo.outputPath('device-light.png')});
    await page.emulateMedia({colorScheme: 'dark'});
    await search.fill('');
    await page.screenshot({path: testInfo.outputPath('device-dark.png')});
    await chosen.click();
    // it is shown as long as the pointer is on its row
    await page.mouse.move(5, 5);
    await expect(nodes).toHaveCount(22);

    // half of the duty cycle is used: now it asks first
    await page.getByTestId('routing-read').click();
    const question = page.getByTestId('read-tables-dialog');
    await expect(question).toContainText('Der Duty Cycle von HMIP_CCU2 liegt bei 51 %.');
    await page.screenshot({path: testInfo.outputPath('question-dark.png')});
    await page.getByTestId('read-tables-cancel').click();
    await expect(question).toBeHidden();
    expect(asked).toHaveLength(9);
});

test('the graph and the list of a large network fit a phone', async ({browser}, testInfo) => {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true});
    const page = await context.newPage();
    await start(page, {language: 'en', answers: ['table', 'table'], dutyCycle: 12});
    await page.getByTestId('routers-mode-graph').click();
    await page.getByTestId('routing-read').tap();
    await expect(page.locator('[data-state="read"]')).toHaveCount(2);
    const list = page.getByTestId('routing-routes').locator('..');
    await list.scrollIntoViewIfNeeded();
    for (const part of [list, page.getByTestId('routing-graph'), page.getByTestId('routing-search')]) {
        const box = await part.boundingBox();
        expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
    }
    await page.getByTestId('routing-search').fill('stehlampe atelier');
    await page.getByTestId('routing-search').press('Enter');
    await expect(page.locator('.hmm-network-row-focus')).toContainText('Stehlampe Atelier');
    await page.screenshot({path: testInfo.outputPath('phone-list.png')});
    await page.getByTestId('routing-graph').scrollIntoViewIfNeeded();
    await page.screenshot({path: testInfo.outputPath('phone-graph.png')});
    await context.close();
});
