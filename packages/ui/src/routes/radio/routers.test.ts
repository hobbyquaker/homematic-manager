import {fireEvent, screen, waitFor, within} from '@testing-library/svelte';
import {beforeEach, describe, expect, it} from 'vitest';

import {MockTransport} from '../../lib/transport/MockTransport.js';
import {mountApp} from '../../testHarness.js';
import {CENTRAL, DEVICES, HAPS, radioText, ROUTER, ROUTING_TABLE} from '../../../test/fixtures/routingTable150.js';

/** The demo's plugs: one routes, the other could. An HmIP-BSM has no router module. */
const PLUG = '0001D709A1B2C3';
const IDLE = '0001D70AB2C3D4';
const HAP = '3014F711A0002B';

function rowOf(table: HTMLElement, address: string): HTMLElement {
    const row = table.querySelector<HTMLElement>(`[data-row-id="${address}"]`);
    if (!row) {
        throw new Error(`no row ${address}`);
    }
    return row;
}

/** Is there a cell in this row that says exactly this? */
function hasCell(table: HTMLElement, address: string, text: string): boolean {
    return [...rowOf(table, address).querySelectorAll('*')].some((cell) => cell.textContent.trim() === text);
}

/** The reads that went out for a routing table. */
function tableReadsOf(transport: MockTransport): unknown[] {
    return transport.calls
        .filter((call) => call.method === 'paramset.get' && call.params[2] === 'ROUTING_TABLE')
        .map((call) => call.params);
}

describe('the routers of the radio tab (task 97)', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    it('offers the routers view on HmIP-RF only', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/rssi'});
        await waitFor(() => screen.getByTestId('radio-table'));
        expect(screen.queryByTestId('radio-views')).toBeNull();
    });

    it('lists every router-capable device with its switch, its RSSI and the count of those that route', async () => {
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        const table = await waitFor(() => screen.getByTestId('routers-table'));
        await waitFor(() => {
            expect(table.querySelectorAll('[data-row-id]')).toHaveLength(4);
        });
        // the first plug routes, the second plug could but does not; the battery devices are not listed
        expect(rowOf(table, PLUG).textContent).toContain('Steckdose Wohnzimmer');
        expect(rowOf(table, IDLE).textContent).toContain('Steckdose Büro');
        expect(rowOf(table, IDLE).textContent).toContain(IDLE);
        expect(rowOf(table, IDLE).textContent).toContain('HmIP-PSMCO');
        expect(table.querySelector('[data-row-id="0001D8A9B7C6D5"]')).toBeNull();
        // mains-powered, but without a router module
        expect(table.querySelector('[data-row-id="000A1B2C3D4E5F"]')).toBeNull();
        expect(screen.getByTestId(`routing-switch-${PLUG}`).getAttribute('aria-checked')).toBe('true');
        expect(screen.getByTestId(`routing-switch-${IDLE}`).getAttribute('aria-checked')).toBe('false');
        expect(screen.getByTestId(`routing-switch-${PLUG}`).textContent).toContain('an');
        expect(screen.getByTestId(`routing-switch-${IDLE}`).textContent).toContain('aus');
        await waitFor(() => {
            expect(table.textContent).toContain('3 von 4 routen');
        });
        // how each is connected: the access points by IP, the actuator by radio
        await waitFor(() => {
            expect(hasCell(table, HAP, 'IP')).toBe(true);
        });
        expect(hasCell(table, PLUG, 'Funk')).toBe(true);
        // the receive level against the access point, from the maintenance channel's values
        await waitFor(() => {
            expect(screen.getByTestId(`router-rssi-${PLUG}-rx`).textContent).toBe('-64');
        });
        expect(screen.getByTestId(`router-rssi-${IDLE}-tx`).textContent).toBe('-72');
    });

    it('asks before it switches, writes nothing on cancel, and the switch follows the write', async () => {
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        const toggle = await waitFor(() => {
            const button = screen.getByTestId(`routing-switch-${IDLE}`);
            expect(button.hasAttribute('disabled')).toBe(false);
            return button;
        });

        await fireEvent.click(toggle);
        const dialog = await waitFor(() => screen.getByTestId('routing-switch-dialog'));
        expect(within(dialog).getByText('Routing einschalten?')).toBeTruthy();
        expect(within(dialog).getByTestId('routing-switch-text').textContent).toContain(`Steckdose Büro (${IDLE})`);
        expect(dialog.textContent).toContain(`ROUTER_MODULE_ENABLED = true`);
        await fireEvent.click(within(dialog).getByTestId('routing-switch-cancel'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-switch-dialog').hasAttribute('open')).toBe(false);
        });
        expect(transport.countOf('paramset.put')).toBe(0);

        await fireEvent.click(toggle);
        await fireEvent.click(await waitFor(() => screen.getByTestId('routing-switch-confirm')));
        await waitFor(() => {
            expect(screen.getByTestId(`routing-switch-${IDLE}`).getAttribute('aria-checked')).toBe('true');
        });
        expect(transport.lastCall('paramset.put')).toEqual([
            'HmIP-RF',
            [`${IDLE}:0`],
            'MASTER',
            {ROUTER_MODULE_ENABLED: true},
        ]);
        await waitFor(() => {
            expect(screen.getByTestId('routers-table').textContent).toContain('4 von 4 routen');
        });

        // and off again: the question names what is lost
        await fireEvent.click(screen.getByTestId(`routing-switch-${PLUG}`));
        const off = await waitFor(() => screen.getByTestId('routing-switch-dialog'));
        expect(within(off).getByText('Routing ausschalten?')).toBeTruthy();
        expect(off.textContent).toContain('ROUTER_MODULE_ENABLED = false');
        await fireEvent.click(within(off).getByTestId('routing-switch-confirm'));
        await waitFor(() => {
            expect(screen.getByTestId(`routing-switch-${PLUG}`).getAttribute('aria-checked')).toBe('false');
        });
    });

    it('reads the routing table of a router that routes, and of no other', async () => {
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        const plug = await waitFor(() => screen.getByTestId(`routing-table-${PLUG}`));
        const idle = await waitFor(() => screen.getByTestId(`routing-table-${IDLE}`));
        expect(idle.hasAttribute('disabled')).toBe(true);
        expect(idle.getAttribute('title')).toBe('Routing ist an diesem Gerät ausgeschaltet');
        expect(plug.hasAttribute('disabled')).toBe(false);

        transport.reset();
        await fireEvent.click(plug);
        await waitFor(() => {
            expect(tableReadsOf(transport)).toEqual([['HmIP-RF', PLUG, 'ROUTING_TABLE']]);
        });
        // one read, no description asked for, and the table is there
        const dialog = screen.getByTestId('router-table-dialog');
        await waitFor(() => {
            expect(within(dialog).getByTestId('route-3').textContent).toContain('3014F711A0001F');
        });
        expect(tableReadsOf(transport)).toHaveLength(1);
        expect(
            transport.calls.some(
                (call) => call.method === 'paramset.description' && call.params[2] === 'ROUTING_TABLE',
            ),
        ).toBe(false);
    });

    it('reads the values again on Refresh, never by itself', async () => {
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await waitFor(() => {
            expect(screen.getByTestId(`routing-switch-${IDLE}`).hasAttribute('disabled')).toBe(false);
            expect(screen.getByTestId(`routing-switch-${PLUG}`).hasAttribute('disabled')).toBe(false);
            // the connections are read last
            expect(hasCell(screen.getByTestId('routers-table'), HAP, 'IP')).toBe(true);
        });
        transport.reset();
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(transport.countOf('paramset.get')).toBe(0);

        await fireEvent.click(screen.getByTestId('routers-refresh'));
        await waitFor(() => {
            // the switches of the four capable devices, the addresses of the two access points
            expect(transport.countOf('paramset.get')).toBe(6);
        });
    });
});

describe('the router marker in the device table (task 97)', () => {
    it('marks the devices that route, not the capable ones that do not', async () => {
        const transport = new MockTransport({demo: true});
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        const marker = await waitFor(() => screen.getByTestId(`router-${PLUG}`));
        expect(marker.getAttribute('title')).toBe('Leitet für andere HmIP-Geräte weiter');
        expect(marker.getAttribute('aria-label')).toBe('Router');
        // the type is still in the cell, before the marker
        expect(marker.closest('.hmm-type-cell')?.textContent).toContain('HMIP-PSM');
        expect(screen.queryByTestId(`router-${IDLE}`)).toBeNull();
    });

    it('draws no marker on BidCos', async () => {
        const transport = new MockTransport({demo: true});
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        await waitFor(() => screen.getByTestId('devices-table'));
        expect(document.querySelector('[data-testid^="router-"]')).toBeNull();
        expect(transport.calls.some((call) => call.method === 'paramset.get' && call.params[2] === 'MASTER')).toBe(
            false,
        );
    });
});

/** Unfolds the routes of a destination in the list beside the network graph. */
async function unfold(destination: string): Promise<void> {
    const row = screen.getByTestId(`route-group-${destination}`);
    if (!row.classList.contains('hmm-network-row-focus')) {
        await fireEvent.click(within(row).getByRole('button'));
    }
}

describe('the routing graph of the radio tab (task 98)', () => {
    const AP = '3014F711A0000418971558';
    const SWDO = '0011D3C9A1B2C3';
    const WRC2 = '0001D8A9B7C6D5';
    const ETRV = '3014F711A0001F';

    function tableReads(transport: MockTransport): number {
        return transport.calls.filter((call) => call.method === 'paramset.get' && call.params[2] === 'ROUTING_TABLE')
            .length;
    }

    it('reads the tables only on the button, then draws the network and the routes', async () => {
        const transport = new MockTransport({demo: true});
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        // the List/Graph pair belongs to the Routers view only
        expect(screen.queryByTestId('routers-mode-graph')).toBeNull();
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        const view = await waitFor(() => screen.getByTestId('routing-network'));

        // before the click: every device straight at the access point, nothing read
        await waitFor(() => {
            expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(false);
        });
        expect(screen.getByTestId('routing-read-status').textContent).toContain('Noch nicht gelesen');
        expect(
            view.querySelector(`[data-testid="edge-${AP}-${SWDO}"]`)?.classList.contains('hmm-network-assumed'),
        ).toBe(true);
        expect(tableReads(transport)).toBe(0);

        await fireEvent.click(screen.getByTestId('routing-read'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-status').textContent).toContain('Zuletzt gelesen');
        });
        expect(tableReads(transport)).toBe(1);
        expect(tableReadsOf(transport)).toEqual([['HmIP-RF', PLUG, 'ROUTING_TABLE']]);

        // the plug's neighbours on measured edges, the eTRV behind the wall remote
        const measured = (from: string, to: string): Element | null =>
            view.querySelector(`[data-testid="edge-${from}-${to}"]:not(.hmm-network-assumed)`);
        expect(measured(PLUG, AP)).not.toBeNull();
        expect(measured(PLUG, SWDO)).not.toBeNull();
        expect(measured(PLUG, WRC2)).not.toBeNull();
        expect(measured(WRC2, ETRV)).not.toBeNull();
        // the second plug does not route and nobody lists it: assumed at the access point
        expect(
            view.querySelector(`[data-testid="edge-${AP}-${IDLE}"]`)?.classList.contains('hmm-network-assumed'),
        ).toBe(true);
        expect(screen.getByTestId(`node-${AP}`).classList.contains('hmm-network-access-point')).toBe(true);
        expect(screen.getByTestId(`node-${PLUG}`).classList.contains('hmm-network-router')).toBe(true);
        // the routes beside it
        const routes = within(screen.getByTestId('routing-routes'));
        expect(routes.queryByTestId(`route-row-${PLUG}-${ETRV}`)).toBeNull();
        await unfold(ETRV);
        expect(routes.getByTestId(`route-row-${PLUG}-${ETRV}`).textContent).toContain('Wandtaster Diele');
        // one at a time, and its strongest signal is on its own row
        expect(routes.getByTestId(`route-group-${SWDO}`).textContent).toContain('-71 dBm');
        await unfold(SWDO);
        expect(routes.queryByTestId(`route-row-${PLUG}-${ETRV}`)).toBeNull();
        expect(routes.getByTestId(`route-row-${PLUG}-${SWDO}`).textContent).toContain('-71 dBm');
        expect(routes.getByTestId(`route-group-${IDLE}`).textContent).toContain('in keiner Tabelle');
        expect(screen.getByTestId('routing-legend').textContent).toContain('Angenommen');
    });

    it('tells radio, IP and wired links apart in the graph and in the table, before any table is read', async () => {
        const DRAP = '3014F711A0003C';
        const DALI = '0031A0C9D1E2F3';
        const DRS8 = '0026DD89E1F2A3';
        const transport = new MockTransport({demo: true});
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        const view = await waitFor(() => screen.getByTestId('routing-network'));
        const edge = (from: string, to: string): Element | null =>
            view.querySelector(`[data-testid="edge-${from}-${to}"]`);
        await waitFor(() => {
            expect(edge(AP, HAP)?.classList.contains('hmm-network-link-ip')).toBe(true);
        });
        // the DALI gateway is a device on the network, not an access point, and no assumed radio link
        expect(edge(AP, DALI)?.classList.contains('hmm-network-link-ip')).toBe(true);
        expect(edge(AP, DALI)?.classList.contains('hmm-network-assumed')).toBe(false);
        expect(edge(AP, DALI)?.querySelector('title')?.textContent).toContain('DALI Gateway: IP');
        expect(screen.getByTestId(`node-${DALI}`).classList.contains('hmm-network-device')).toBe(true);
        expect(edge(DRAP, DRS8)?.classList.contains('hmm-network-link-wired')).toBe(true);
        expect(edge(AP, IDLE)?.classList.contains('hmm-network-link-radio')).toBe(true);
        expect(edge(AP, IDLE)?.classList.contains('hmm-network-assumed')).toBe(true);
        expect(edge(AP, IDLE)?.querySelector('title')?.textContent).toContain('Funk (angenommen)');

        const cells = (id: string): string[] =>
            [...screen.getByTestId(`route-row-${id}`).querySelectorAll('td')].map((cell) => cell.textContent);
        await unfold(DALI);
        expect(cells(`${AP}-${DALI}`)[1]).toBe('IP');
        await unfold(DRS8);
        expect(cells(`${DRAP}-${DRS8}`)[1]).toBe('Kabel');
        const legend = screen.getByTestId('routing-legend').textContent;
        for (const text of ['Funk', 'IP: LAN oder WLAN', 'Kabel']) {
            expect(legend).toContain(text);
        }
        expect(tableReads(transport)).toBe(0);

        await waitFor(() => {
            expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(false);
        });
        await fireEvent.click(screen.getByTestId('routing-read'));
        await waitFor(() => screen.getByTestId(`route-group-${SWDO}`));
        await unfold(SWDO);
        const row = screen.getByTestId(`route-row-${PLUG}-${SWDO}`);
        expect([...row.querySelectorAll('td')].map((cell) => cell.textContent)[1]).toBe('Funk');
        // the access points are not asked
        expect(tableReadsOf(transport)).toEqual([['HmIP-RF', PLUG, 'ROUTING_TABLE']]);
    });

    /** The texts of the graph that lie over another text or, for a link's label, over a node. */
    function covered(view: HTMLElement): string[] {
        const box = (element: Element): DOMRect => element.getBoundingClientRect();
        const overlap = (a: DOMRect, b: DOMRect): boolean =>
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const texts = [...view.querySelectorAll('.hmm-network-label, .hmm-network-edge-text')];
        const circles = [...view.querySelectorAll('.hmm-network-node circle')];
        const found: string[] = [];
        texts.forEach((text, index) => {
            for (const other of texts.slice(index + 1)) {
                if (overlap(box(text), box(other))) {
                    found.push(`${text.textContent} / ${other.textContent}`);
                }
            }
            if (text.matches('.hmm-network-edge-text') && circles.some((circle) => overlap(box(text), box(circle)))) {
                found.push(`${text.textContent} / node`);
            }
        });
        return found;
    }

    async function readGraph(transport: MockTransport): Promise<HTMLElement> {
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        const view = await waitFor(() => screen.getByTestId('routing-network'));
        await waitFor(() => {
            expect(view.querySelector('.hmm-network-link-ip')).not.toBeNull();
            expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(false);
        });
        expect(covered(view)).toEqual([]);
        await fireEvent.click(screen.getByTestId('routing-read'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-status').textContent).toContain('Zuletzt gelesen');
        });
        return view;
    }

    it('covers no text of the graph with another one, at any width', async () => {
        const view = await readGraph(new MockTransport({demo: true}));
        expect(covered(view)).toEqual([]);
        // everything has its name, and the links of the demo have room for their values
        expect(view.querySelectorAll('.hmm-network-label')).toHaveLength(
            view.querySelectorAll('.hmm-network-node').length,
        );
        const values = [...view.querySelectorAll('.hmm-network-edge-text')].map((text) => text.textContent);
        expect(values).toEqual(expect.arrayContaining(['IP', 'Kabel', '-64 dBm', '-71 dBm', '-78 dBm']));
        view.style.width = '360px';
        expect(covered(view)).toEqual([]);
    });

    it('covers no text in a network of 26 devices with long names either', async () => {
        const transport = new MockTransport({demo: true});
        const more = Array.from({length: 13}, (_, index) => `0011D3C9B000${String(index + 10)}`);
        const list = transport.handlerFor('devices.list');
        transport.respond('devices.list', async (...params) => {
            const devices = await list(...params);
            const like = devices.filter((device) => device.ADDRESS.startsWith(SWDO));
            const copies = more.flatMap((address) =>
                like.map((device) => ({
                    ...device,
                    ADDRESS: device.ADDRESS.replace(SWDO, address),
                    ...(device.PARENT ? {PARENT: address} : {CHILDREN: [`${address}:0`, `${address}:1`]}),
                })),
            );
            return params[0] === 'HmIP-RF' ? [...devices, ...copies] : devices;
        });
        const names = transport.handlerFor('names.get');
        transport.respond('names.get', async () => ({
            ...(await names()),
            ...Object.fromEntries(more.map((address) => [address, `Wohnzimmerfenster ${address.slice(-2)} Mitte`])),
        }));
        const view = await readGraph(transport);
        await waitFor(() => {
            expect(view.querySelectorAll('.hmm-network-node').length).toBeGreaterThanOrEqual(26);
        });
        expect(covered(view)).toEqual([]);
        expect(view.querySelectorAll('.hmm-network-label')).toHaveLength(
            view.querySelectorAll('.hmm-network-node').length,
        );
    });

    it('says unknown where the system does not tell how a device is connected', async () => {
        const transport = new MockTransport({demo: true});
        const get = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', async (...params) =>
            params[2] === 'VALUES' ? {UNREACH: false, IP_ADDRESS: ''} : get(...params),
        );
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        const table = await waitFor(() => screen.getByTestId('routers-table'));
        await waitFor(() => {
            expect(hasCell(table, HAP, 'unbekannt')).toBe(true);
        });
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        const view = await waitFor(() => screen.getByTestId('routing-network'));
        const line = view.querySelector(`[data-testid="edge-${AP}-${HAP}"]`);
        expect(line?.classList.contains('hmm-network-link-unknown')).toBe(true);
        expect(line?.classList.contains('hmm-network-assumed')).toBe(true);
    });

    it('says beside the button why no table can be read', async () => {
        const transport = new MockTransport({demo: true});
        const get = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', async (...params) =>
            params[2] === 'MASTER' ? {ROUTER_MODULE_ENABLED: false} : get(...params),
        );
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-status').textContent).toContain(
                'An keinem Gerät ist Routing eingeschaltet',
            );
        });
        const button = screen.getByTestId('routing-read');
        expect(button.hasAttribute('disabled')).toBe(true);
        expect(button.getAttribute('aria-describedby')).toBe(screen.getByTestId('routing-read-status').id);
    });

    it('says so where only access points on the network route', async () => {
        const transport = new MockTransport({demo: true});
        const describe = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', async (...params) => ({
            ...(await describe(...params)),
            ...(params[2] === 'VALUES' ? {IP_ADDRESS: {TYPE: 'STRING' as const, OPERATIONS: 5, FLAGS: 1}} : {}),
        }));
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        const button = await waitFor(() => screen.getByTestId(`routing-table-${PLUG}`));
        await waitFor(() => {
            expect(button.getAttribute('title')).toContain('Ein Access Point im Netzwerk');
        });
        expect(button.hasAttribute('disabled')).toBe(true);
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-status').textContent).toContain(
                'Hier routen nur Access Points im Netzwerk',
            );
        });
        expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(true);
    });

    it('opens a router’s own table from its node without reading it again, and focuses any other node', async () => {
        const transport = new MockTransport({demo: true});
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(false);
        });
        await fireEvent.click(screen.getByTestId('routing-read'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-status').textContent).toContain('Zuletzt gelesen');
        });

        await fireEvent.click(screen.getByTestId(`node-${PLUG}`));
        const dialog = await waitFor(() => screen.getByTestId('router-table-dialog'));
        await waitFor(() => {
            expect(within(dialog).getByTestId('route-3').textContent).toContain(ETRV);
        });
        expect(dialog.textContent).toContain('hier nicht erneut gelesen');
        expect(tableReads(transport)).toBe(1);

        await fireEvent.keyDown(screen.getByTestId(`node-${SWDO}`), {key: 'Enter'});
        await waitFor(() => {
            expect(screen.getByTestId(`node-${SWDO}`).classList.contains('hmm-network-focus')).toBe(true);
        });
        expect(screen.getByTestId(`route-group-${SWDO}`).classList.contains('hmm-network-row-focus')).toBe(true);
        expect(screen.getByTestId(`route-row-${PLUG}-${SWDO}`)).toBeTruthy();
    });

    // B-123: one fact in every form the systems give it, and never a parse error
    it.each([
        'HmIP-RF: getParamset: Invalid XML-RPC message',
        'HmIP-RF: getParamset: no answer within 30s',
        'HmIP-RF: getParamset: an empty answer after 30s',
    ])('says that a router did not answer within the time a system gives it: %s', async (message) => {
        const transport = new MockTransport({demo: true});
        const get = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (...params) => {
            if (params[2] === 'ROUTING_TABLE') {
                throw new Error(message);
            }
            return get(...params);
        });
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(false);
        });
        await fireEvent.click(screen.getByTestId('routing-read'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-failures').textContent).toContain('Nicht geantwortet: ');
        });
        expect(screen.getByTestId(`routing-router-${PLUG}`).textContent).toContain('keine Antwort');

        await fireEvent.click(screen.getByTestId(`node-${PLUG}`));
        const error = await waitFor(() => screen.getByTestId('router-table-error'));
        expect(error.textContent).toContain('nicht in der Zeit geantwortet');
        expect(error.textContent).toContain('etwa 30 Sekunden');
        expect(error.textContent).not.toContain('getParamset');
    });

    it('names the router being read, shows its state and moves nothing, and cancels', async () => {
        const transport = new MockTransport({demo: true});
        const get = transport.handlerFor('paramset.get');
        let answer: (() => void) | undefined;
        transport.respond('paramset.get', async (...params) => {
            if (params[2] === 'ROUTING_TABLE') {
                await new Promise<void>((resolve) => {
                    answer = resolve;
                });
            }
            // the second plug routes as well here
            return params[2] === 'MASTER' ? {ROUTER_MODULE_ENABLED: true} : get(...params);
        });
        await mountApp({transport, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        const read = screen.getByTestId('routing-read');
        const cancel = screen.getByTestId('routing-cancel');
        await waitFor(() => {
            expect(read.hasAttribute('disabled')).toBe(false);
            expect(screen.getByTestId(`routing-router-${IDLE}`).dataset['state']).toBe('none');
        });
        expect(cancel.hasAttribute('disabled')).toBe(true);
        const boxes = (): DOMRect[] =>
            ['routing-read', 'routing-cancel', 'routing-read-status', 'routing-routers', 'routing-graph'].map((id) =>
                screen.getByTestId(id).getBoundingClientRect(),
            );
        const before = boxes();

        await fireEvent.click(read);
        const status = screen.getByTestId('routing-read-status');
        await waitFor(() => {
            expect(status.textContent).toMatch(/Lese 1 von 2: \S/);
        });
        const states = (): string[] =>
            [PLUG, IDLE].map((id) => screen.getByTestId(`routing-router-${id}`).dataset['state'] ?? '').sort();
        expect(states()).toEqual(['now', 'waiting']);
        expect(boxes()).toEqual(before);

        await fireEvent.click(cancel);
        expect(status.textContent).toContain('Abgebrochen. Nur die Abfrage von');
        expect(cancel.hasAttribute('disabled')).toBe(true);
        expect(read.hasAttribute('disabled')).toBe(true);
        expect(boxes()).toEqual(before);
        answer?.();
        await waitFor(() => {
            expect(status.textContent).toContain('Nach 1 von 2 Routern abgebrochen');
        });
        expect(tableReads(transport)).toBe(1);
        expect(states()).toEqual(['none', 'read']);
        expect(boxes()).toEqual(before);
        expect(read.hasAttribute('disabled')).toBe(false);
    });

    describe('the duty cycle beside the button', () => {
        const gateway = {ADDRESS: AP, TYPE: 'HMIP_CCU2', CONNECTED: true, DEFAULT: true};

        async function openGraph(dutyCycle: () => number | undefined): Promise<MockTransport> {
            const transport = new MockTransport({demo: true});
            transport.respond('bidcos.interfaces', () => {
                const value = dutyCycle();
                return [{...gateway, ...(value === undefined ? {} : {DUTY_CYCLE: value})}];
            });
            await mountApp({transport, hash: '#/HmIP-RF/rssi'});
            await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
            await fireEvent.click(screen.getByTestId('routers-mode-graph'));
            await waitFor(() => {
                expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(false);
            });
            return transport;
        }

        it('says that reading costs duty cycle, shows the value and reads below the threshold', async () => {
            let value = 49;
            const transport = await openGraph(() => value);
            const duty = screen.getByTestId('routing-duty-cycle');
            await waitFor(() => {
                expect(duty.textContent).toContain('Duty Cycle 49 %');
            });
            expect(duty.textContent).toContain('HMIP_CCU2');
            expect(screen.getByTestId('routing-network').textContent).toContain('Das Lesen kostet Duty Cycle');
            expect(screen.getByTestId('routing-read').title).toContain('kostet Duty Cycle');
            const box = duty.getBoundingClientRect();
            const get = transport.handlerFor('paramset.get');
            transport.respond('paramset.get', (...params) => {
                value = params[2] === 'ROUTING_TABLE' ? 52 : value;
                return get(...params);
            });
            await fireEvent.click(screen.getByTestId('routing-read'));
            await waitFor(() => {
                expect(duty.textContent).toContain('Duty Cycle 52 %');
            });
            expect(tableReads(transport)).toBe(1);
            expect(duty.getBoundingClientRect()).toEqual(box);
        });

        it('asks first from 50 % on, by the value of that moment', async () => {
            let value = 10;
            const transport = await openGraph(() => value);
            value = 50;
            await fireEvent.click(screen.getByTestId('routing-read'));
            await waitFor(() => {
                expect(screen.getByTestId('read-tables-text').textContent).toContain('HMIP_CCU2 liegt bei 50 %');
            });
            await fireEvent.click(screen.getByTestId('read-tables-cancel'));
            expect(tableReads(transport)).toBe(0);
            await fireEvent.click(screen.getByTestId('routing-read'));
            await waitFor(() => {
                expect(screen.getByTestId('read-tables-dialog').hasAttribute('open')).toBe(true);
            });
            await fireEvent.click(screen.getByTestId('read-tables-confirm'));
            await waitFor(() => {
                expect(tableReads(transport)).toBe(1);
            });
        });

        it('shows none where the interface reports none, and reads', async () => {
            const transport = await openGraph(() => undefined);
            expect(screen.getByTestId('routing-duty-cycle').textContent.trim()).toBe('');
            await fireEvent.click(screen.getByTestId('routing-read'));
            await waitFor(() => {
                expect(tableReads(transport)).toBe(1);
            });
        });

        it('reads although the list of gateways gives no answer, and says nothing about it', async () => {
            const transport = await openGraph(() => 20);
            transport.respond('bidcos.interfaces', () => {
                throw new Error('no answer');
            });
            await fireEvent.click(screen.getByTestId('routing-read'));
            await waitFor(() => {
                expect(tableReads(transport)).toBe(1);
            });
            expect(screen.getByTestId('routing-duty-cycle').textContent).toContain('20 %');
            expect(document.body.textContent).not.toContain('listBidcosInterfaces');
        });
    });

    it('keeps the last read across a reload, with its time, and reads nothing for it', async () => {
        const first = new MockTransport({demo: true});
        const {storage} = await mountApp({transport: first, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read').hasAttribute('disabled')).toBe(false);
        });
        await fireEvent.click(screen.getByTestId('routing-read'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-status').textContent).toContain('Zuletzt gelesen');
        });
        document.body.innerHTML = '';

        const second = new MockTransport({demo: true});
        await mountApp({transport: second, storage, hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        await waitFor(() => {
            expect(screen.getByTestId('routing-read-status').textContent).toContain('Zuletzt gelesen');
        });
        await unfold(ETRV);
        expect(screen.getByTestId(`route-row-${PLUG}-${ETRV}`)).toBeTruthy();
        expect(tableReads(second)).toBe(0);
    });
});

describe('a router’s table with 150 entries (B-124)', () => {
    /** The demo with the devices of the fixture instead of its own, and the fixture's table. */
    function large(): MockTransport {
        const transport = new MockTransport({demo: true});
        const list = transport.handlerFor('devices.list');
        transport.respond('devices.list', async (...params) =>
            params[0] === 'HmIP-RF'
                ? DEVICES.flatMap(({address, type, radio}) => [
                      {
                          ADDRESS: address,
                          TYPE: type,
                          CHILDREN: [`${address}:0`],
                          PARAMSETS: ['MASTER'],
                          FIRMWARE: type === 'HMIP-PSM' ? '2.6.2' : '1.0.0',
                          VERSION: 1,
                          RF_ADDRESS: radio,
                          INTERFACE: 'HmIP-RF',
                      },
                      {
                          ADDRESS: `${address}:0`,
                          TYPE: 'MAINTENANCE',
                          PARENT: address,
                          PARENT_TYPE: type,
                          PARAMSETS: ['MASTER', 'VALUES'],
                          INDEX: 0,
                          VERSION: 1,
                      },
                  ])
                : list(...params),
        );
        transport.respond('names.get', () =>
            Object.fromEntries(
                DEVICES.filter((device) => device !== CENTRAL).map((device) => [device.address, device.name]),
            ),
        );
        const bool = {TYPE: 'BOOL' as const, OPERATIONS: 3, FLAGS: 1, DEFAULT: false};
        transport.respond('paramset.description', (_interface, address, paramset) =>
            paramset === 'MASTER' && address === `${ROUTER.address}:0` ? {ROUTER_MODULE_ENABLED: bool} : {},
        );
        transport.respond('paramset.get', (_interface, address, paramset) =>
            paramset === 'ROUTING_TABLE'
                ? {...ROUTING_TABLE}
                : address === `${ROUTER.address}:0` && paramset === 'MASTER'
                  ? {ROUTER_MODULE_ENABLED: true}
                  : {},
        );
        return transport;
    }

    async function openTable(): Promise<HTMLElement> {
        await mountApp({transport: large(), hash: '#/HmIP-RF/rssi'});
        await fireEvent.click(await waitFor(() => screen.getByTestId('radio-view-routers')));
        const button = await waitFor(() => {
            const found = screen.getByTestId(`routing-table-${ROUTER.address}`);
            expect(found.hasAttribute('disabled')).toBe(false);
            return found;
        });
        await fireEvent.click(button);
        const dialog = await waitFor(() => screen.getByTestId('router-table-dialog'));
        await waitFor(() => within(dialog).getByTestId('router-graph'));
        return dialog;
    }

    /** The row of a radio address, and its cells. */
    const rowFor = (dialog: HTMLElement, radio: string): HTMLElement => {
        const row = [...dialog.querySelectorAll<HTMLElement>('tbody tr')].find((found) =>
            found.querySelector('th')?.textContent.includes(radio),
        );
        if (!row) {
            throw new Error(`no row for ${radio}`);
        }
        return row;
    };
    const cells = (row: HTMLElement): string[] =>
        [...row.children].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim());
    const unverifiedRows = (dialog: HTMLElement): number => dialog.querySelectorAll('.hmm-routing-unverified').length;

    it('shows the list first and the graph after it, with the names, and the addresses behind them', async () => {
        const dialog = await openTable();
        const table = dialog.querySelector('table')!;
        const graph = within(dialog).getByTestId('router-graph');
        expect(table.compareDocumentPosition(graph) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(dialog.querySelectorAll('tbody tr')).toHaveLength(150);

        expect(cells(rowFor(dialog, radioText(HAPS[0]!.radio))).slice(0, 4)).toEqual([
            'Access Point Werkstatt C00003',
            'direkt',
            '-76 dBm',
            '✔',
        ]);
        // a neighbour keeps the next hop the router gives it
        const lamp = DEVICES.find((device) => device.name === 'Stehlampe Bibliothek')!;
        expect(cells(rowFor(dialog, radioText(lamp.radio))).slice(0, 2)).toEqual([
            `Stehlampe Bibliothek ${radioText(lamp.radio)}`,
            'Access Point Dachboden C00004',
        ]);
        // the access points have the same mark as on the page
        expect(within(dialog).getByTestId(`router-node-${HAPS[0]!.address}`).textContent.trim()).toBe('AP');
        // the devices with a name come first
        expect(cells(dialog.querySelectorAll<HTMLElement>('tbody tr')[149]!)[0]).toContain('nicht in der Geräteliste');
    });

    it('reads 000000 as no route and draws no device for it', async () => {
        const dialog = await openTable();
        expect(cells(rowFor(dialog, '0A1005')).slice(0, 2)).toEqual(['0A1005 nicht in der Geräteliste', 'keine Route']);
        expect(within(dialog).queryByTestId('router-node-000000')).toBeNull();
        expect(dialog.textContent).not.toContain('000000');
    });

    it('calls DISTANCE by its name, says what it is not, and writes it on no line', async () => {
        const dialog = await openTable();
        expect([...dialog.querySelectorAll('thead th')].map((cell) => cell.textContent)).toContain('DISTANCE');
        expect(within(dialog).getByTestId('routing-distance-note').textContent).toContain('nicht als Entfernung');
        expect(within(dialog).getByTestId('router-graph').textContent).not.toMatch(/Hops|DISTANCE/);
    });

    it('marks the entries that are not verified and hides them in the dialog and on the page', async () => {
        const dialog = await openTable();
        expect(unverifiedRows(dialog)).toBe(19);
        const before = within(dialog).getByTestId('router-graph').getBoundingClientRect();
        const hide = within(dialog).getByTestId('routing-hide-unverified');
        await fireEvent.click(hide);
        expect(dialog.querySelectorAll('tbody tr')).toHaveLength(131);
        expect(within(dialog).getByTestId('routing-count').textContent).toBe('131 von 150 Einträgen');
        expect(within(dialog).queryByTestId('router-node-0A1005')).toBeNull();
        // the switch itself keeps its count, and the graph its place
        expect(hide.closest('label')?.textContent).toContain('(19)');
        expect(within(dialog).getByTestId('router-graph').getBoundingClientRect()).toEqual(before);

        await fireEvent.keyDown(dialog, {key: 'Escape'});
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        const routes = await waitFor(() => screen.getByTestId('routing-routes'));
        expect(screen.getByTestId<HTMLInputElement>('network-hide-unverified').checked).toBe(true);
        expect(within(routes).queryByTestId('route-group-0A1005')).toBeNull();
        await fireEvent.click(screen.getByTestId('network-hide-unverified'));
        const row = within(routes).getByTestId('route-group-0A1005');
        expect(row.classList.contains('hmm-network-row-unverified')).toBe(true);
        expect(row.textContent).toContain('keine Route');
        expect(screen.queryByTestId('node-000000')).toBeNull();
    });

    it('draws the access points and routers of a large network, and a device when it is pointed at or chosen', async () => {
        const dialog = await openTable();
        await fireEvent.keyDown(dialog, {key: 'Escape'});
        await fireEvent.click(screen.getByTestId('routers-mode-graph'));
        const graph = await waitFor(() => screen.getByTestId('routing-graph'));
        const nodes = (): number => graph.querySelectorAll('.hmm-network-node').length;
        // the central, two access points, the router and the 18 plugs its table calls routers
        await waitFor(() => {
            expect(nodes()).toBe(22);
        });
        expect(graph.querySelector('.hmm-network-device')).toBeNull();
        const lamp = DEVICES.find((device) => device.name === 'Fenster Atelier')!;
        const row = screen.getByTestId(`route-group-${lamp.address}`);
        const place = (): string => graph.querySelector(`[data-testid="node-${ROUTER.address}"] circle`)!.outerHTML;
        const before = place();

        await fireEvent.pointerEnter(row);
        expect(nodes()).toBe(23);
        expect(screen.getByTestId('network-detail').textContent).toContain('Fenster Atelier');
        expect(screen.queryByTestId(`route-row-${ROUTER.address}-${lamp.address}`)).toBeNull();
        await fireEvent.pointerLeave(row);
        expect(nodes()).toBe(22);

        const search = screen.getByTestId('routing-search');
        await fireEvent.input(search, {target: {value: 'atelier fenster'}});
        expect(screen.getByTestId('routing-list-count').textContent).toBe('1 von 151');
        await fireEvent.keyDown(search, {key: 'Enter'});
        expect(nodes()).toBe(23);
        expect(place()).toBe(before);
        expect(screen.getByTestId(`route-row-${ROUTER.address}-${lamp.address}`)).toBeTruthy();
        expect(screen.getByTestId(`edge-${ROUTER.address}-${lamp.address}`)).toBeTruthy();
        // its radio address finds it as well, and nonsense nothing
        await fireEvent.input(search, {target: {value: radioText(lamp.radio).toLowerCase()}});
        expect(screen.getByTestId('routing-list-count').textContent).toBe('1 von 151');
        await fireEvent.input(search, {target: {value: 'gibt es nicht'}});
        expect(screen.getByTestId('routing-routes').textContent).toContain('Kein Gerät passt zur Suche');
        // once more on the node lets go of it
        await fireEvent.click(screen.getByTestId(`node-${lamp.address}`));
        expect(nodes()).toBe(22);
    });

    it('names a device that is chosen in the list in the graph, with the next hop', async () => {
        const dialog = await openTable();
        const lamp = DEVICES.find((device) => device.name === 'Stehlampe Bibliothek')!;
        const detail = within(dialog).getByTestId('router-detail');
        const height = detail.getBoundingClientRect().height;
        await fireEvent.click(rowFor(dialog, radioText(lamp.radio)));
        expect(detail.textContent.replace(/\s+/g, ' ')).toContain(`Stehlampe Bibliothek (${radioText(lamp.radio)}): `);
        expect(detail.textContent).toContain('Nächster Hop: Access Point Dachboden');
        expect(
            within(dialog)
                .getAllByTestId('router-active-label')
                .map((label) => label.textContent),
        ).toEqual(['Access Point Dachboden', 'Stehlampe Bibliothek']);
        expect(within(dialog).getByTestId('router-next-hop')).toBeTruthy();
        expect(detail.getBoundingClientRect().height).toBe(height);
        // once more lets go of it
        await fireEvent.click(within(dialog).getByTestId(`router-node-${lamp.address}`));
        expect(within(dialog).queryByTestId('router-active-label')).toBeNull();
    });

    it('is one tab stop, moved in by the arrow keys', async () => {
        const dialog = await openTable();
        const nodes = [...dialog.querySelectorAll<SVGElement>('.hmm-router-node')];
        expect(nodes.filter((node) => node.getAttribute('tabindex') === '0')).toEqual([nodes[0]]);
        nodes[0]!.focus();
        await fireEvent.keyDown(nodes[0]!, {key: 'ArrowRight'});
        expect(document.activeElement).toBe(nodes[1]);
        await fireEvent.keyDown(nodes[1]!, {key: 'Enter'});
        expect(nodes[1]!.getAttribute('aria-pressed')).toBe('true');
        expect(nodes.filter((node) => node.getAttribute('tabindex') === '0')).toEqual([nodes[1]]);
    });

    it('zooms by button and key without moving anything around it, and names more devices then', async () => {
        const dialog = await openTable();
        const named = (): number => dialog.querySelectorAll('.hmm-router-label').length;
        const graph = within(dialog).getByTestId('router-graph');
        const frame = graph.parentElement!;
        const box = frame.getBoundingClientRect();
        const before = named();
        expect(within(dialog).getByTestId('router-graph-zoom-out').hasAttribute('disabled')).toBe(true);
        await fireEvent.click(within(dialog).getByTestId('router-graph-zoom-in'));
        await fireEvent.keyDown(graph, {key: '+'});
        await waitFor(() => {
            expect(graph.getBoundingClientRect().width).toBeGreaterThan(box.width * 1.9);
        });
        expect(frame.getBoundingClientRect()).toEqual(box);
        expect(named()).toBeGreaterThan(before);
        await fireEvent.click(within(dialog).getByTestId('router-graph-zoom-reset'));
        await waitFor(() => {
            expect(graph.getBoundingClientRect().width).toBeLessThanOrEqual(box.width);
        });
        expect(named()).toBe(before);
    });
});
