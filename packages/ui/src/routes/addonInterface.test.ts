/**
 * B-107: on openccu-lite every interface the system offers is there, an addon's too - Logic's
 * variables and programs as devices. Such an interface is selected like a configured one, offers
 * only what its method list names (no pairing, no links, no delete), and leaves the picker again
 * when the system no longer offers it.
 */

import type {DeviceDescription, InterfaceState} from '@homematic-manager/core';
import {fireEvent, screen, waitFor} from '@testing-library/svelte';
import {beforeEach, describe, expect, it} from 'vitest';

import {MockTransport} from '../lib/transport/MockTransport.js';
import {mountApp} from '../testHarness.js';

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

const HMIP: InterfaceState = {
    name: 'HmIP-RF',
    type: 'HmIP-RF',
    protocol: 'xmlrpc',
    host: 'lite.lan',
    port: 80,
    lite: true,
    connected: true,
};
const LOGIC: InterfaceState = {
    name: 'Logic',
    type: 'custom',
    protocol: 'xmlrpc',
    host: 'lite.lan',
    port: 80,
    lite: true,
    addon: 'logic',
    discovered: true,
    connected: true,
};

const LOGIC_DEVICES = [
    {ADDRESS: 'SV0000001', TYPE: 'LOGIC_VARIABLE', VERSION: 1, CHILDREN: ['SV0000001:0', 'SV0000001:1']},
    {ADDRESS: 'SV0000001:0', TYPE: 'MAINTENANCE', PARENT: 'SV0000001', VERSION: 1, PARAMSETS: ['MASTER', 'VALUES']},
    {ADDRESS: 'SV0000001:1', TYPE: 'VARIABLE', PARENT: 'SV0000001', VERSION: 1, PARAMSETS: ['MASTER', 'VALUES']},
] as unknown as DeviceDescription[];

describe('an interface an openccu-lite addon provides (B-107)', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        transport.respond('config.get', () => ({
            version: '3.0.0-dev.0',
            connection: {
                host: 'lite.lan',
                interfaces: ['HmIP-RF'],
                autoDetect: false,
                extraInterfaces: [],
                tls: false,
                rega: false,
                callback: {ip: '', xmlrpcPort: 0, binrpcPort: 0},
                language: 'de' as const,
                writePaceMs: 250,
                rpcLogFolder: '',
            },
            localAddresses: [],
            discovered: [],
        }));
        transport.result('interfaces.list', [HMIP, LOGIC]);
        transport.respond('interfaces.methodNames', (name) => (name === 'Logic' ? LOGIC_METHODS : null));
        const demoDevices = transport.handlerFor('devices.list');
        transport.respond('devices.list', (name, options) =>
            name === 'Logic' ? LOGIC_DEVICES : demoDevices(name, options),
        );
    });

    it('is a selection like a configured interface, with its devices, and offers only what it lists', async () => {
        const {stores} = await mountApp({transport, hash: '#/Logic/devices'});
        expect(stores.app.selectedInterface).toBe('Logic');
        await waitFor(() => {
            expect(document.querySelector('[data-row-id="SV0000001"]')).not.toBeNull();
        });
        // no install mode in its list: nothing to pair
        await waitFor(() => {
            expect(screen.getByTestId<HTMLButtonElement>('devices-add').disabled).toBe(true);
        });
        // no getLinks: no Links tab
        await waitFor(() => {
            expect(stores.tabs).toEqual(['devices', 'console', 'messages', 'events']);
        });
        // the picker names it with its addon
        await fireEvent.click(screen.getByTestId('interface-select-trigger'));
        expect(screen.getByTestId('interface-item-Logic').textContent).toContain('Addon logic');
    });

    it('keeps the interface selected when the configuration is applied again', async () => {
        const {stores} = await mountApp({transport, hash: '#/Logic/devices'});
        const config = stores.app.config;
        expect(config).toBeDefined();
        stores.app.applyConfig(config!);
        expect(stores.app.selectedInterface).toBe('Logic');
    });

    it('leaves the selection to a configured interface when the system no longer offers it', async () => {
        const {stores} = await mountApp({transport, hash: '#/Logic/devices'});
        expect(stores.app.selectedInterface).toBe('Logic');
        transport.emit('interfaces.changed', [HMIP]);
        await waitFor(() => {
            expect(stores.app.selectedInterface).toBe('HmIP-RF');
        });
        // and a configuration applied then does not bring it back
        stores.app.applyConfig(stores.app.config!);
        expect(stores.app.selectedInterface).toBe('HmIP-RF');
    });

    it('starts on the first configured interface for a name neither the configuration nor the system has', async () => {
        const {stores} = await mountApp({transport, hash: '#/Nope/devices'});
        expect(stores.app.selectedInterface).toBe('HmIP-RF');
    });

    it('keeps pairing on a configured interface whatever an unknown list would say', async () => {
        transport.respond('interfaces.methodNames', () => LOGIC_METHODS);
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        await waitFor(() => {
            expect(screen.getByTestId<HTMLButtonElement>('devices-add').disabled).toBe(false);
        });
    });
});
