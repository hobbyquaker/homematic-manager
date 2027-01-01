import type {DeviceDescription, ParamsetDescription, WriteResult} from '@homematic-manager/core';
import {cleanup, fireEvent, screen, waitFor, within} from '@testing-library/svelte';
import {beforeEach, describe, expect, it} from 'vitest';

import {DEMO_DEVICES, isDemoInterface} from '../../lib/transport/demoData.js';
import {ApiRequestError} from '../../lib/transport/error.js';
import {MockTransport} from '../../lib/transport/MockTransport.js';
import {offersAllMaster, type ParamsetContent} from '../../lib/util/deviceGrid.js';
import {buildMasterPreview} from '../../lib/util/paramsetForm.js';
import {mountApp, type MountedApp} from '../../testHarness.js';
import {likeChannel, withoutSent, withValues, type MasterSection} from './allMaster.js';

const SWITCH: ParamsetDescription = {
    TRANSMIT_TRY_MAX: {TYPE: 'INTEGER', OPERATIONS: 3, FLAGS: 1, MIN: 1, MAX: 10, DEFAULT: 6},
    LOGGING: {TYPE: 'ENUM', OPERATIONS: 3, FLAGS: 1, MIN: 0, MAX: 1, DEFAULT: 1, VALUE_LIST: ['OFF', 'ON']},
    COUNTER: {TYPE: 'INTEGER', OPERATIONS: 1, FLAGS: 1, MIN: 0, MAX: 100, DEFAULT: 0},
};
const INPUT: ParamsetDescription = {
    CHANNEL_OPERATION_MODE: {
        TYPE: 'ENUM',
        OPERATIONS: 3,
        FLAGS: 1,
        MIN: 0,
        MAX: 1,
        DEFAULT: 0,
        VALUE_LIST: ['KEY_BEHAVIOR', 'SWITCH_BEHAVIOR'],
    },
};

describe('the changes of one address', () => {
    it('forgets a value that is the device’s again', () => {
        const edits = withValues({}, {A: 1, B: false}, {A: 2, B: true});
        expect(edits).toEqual({A: 2, B: true});
        expect(withValues(edits, {A: 1, B: false}, {A: 1})).toEqual({B: true});
        // nothing known of the stored value: a change stays one
        expect(withValues({}, {}, {C: 0})).toEqual({C: 0});
    });

    it('keeps what was not sent and what was changed again meanwhile', () => {
        expect(withoutSent({A: 2, B: 3, C: 4}, {A: 2, B: 1}, {A: 2, B: 1, C: 4})).toEqual({B: 3, C: 4});
    });

    it('copies the writable values of another channel, with the changes made there', () => {
        const section = (address: string, values: Record<string, number>): MasterSection => ({
            address,
            type: 'SWITCH',
            channel: 1,
            description: SWITCH,
            values,
            paramsetId: '',
            formId: '',
            modePeers: [],
            suppressible: false,
            valuesDescription: undefined,
        });
        expect(
            likeChannel(
                section('D:1', {TRANSMIT_TRY_MAX: 6, LOGGING: 1, COUNTER: 7}),
                {LOGGING: 0},
                section('D:2', {TRANSMIT_TRY_MAX: 6, LOGGING: 1, COUNTER: 9}),
            ),
        ).toEqual({LOGGING: 0});
    });
});

describe('buildMasterPreview', () => {
    it('makes one call per changed address, in order, and says whose problem it is', () => {
        const original = {TRANSMIT_TRY_MAX: 6, LOGGING: 1};
        const preview = buildMasterPreview(
            [
                {address: 'D', original, edited: {LOGGING: 1}, description: SWITCH},
                {address: 'D:1', original, edited: {LOGGING: 0}, description: SWITCH},
                {address: 'D:2', original, edited: {TRANSMIT_TRY_MAX: 99}, description: SWITCH},
                {address: 'D:3', original, edited: {TRANSMIT_TRY_MAX: 7}, description: SWITCH},
            ],
            'BidCos-RF',
        );
        expect(preview.calls).toEqual([
            'putParamset(D:1, MASTER, {"LOGGING":0})',
            'putParamset(D:3, MASTER, {"TRANSMIT_TRY_MAX":7})',
        ]);
        expect(preview.entries.map((entry) => `${entry.address ?? ''} ${entry.param}`)).toEqual([
            'D:1 LOGGING',
            'D:3 TRANSMIT_TRY_MAX',
        ]);
        expect(preview.problems.map((problem) => [problem.address, problem.code])).toEqual([['D:2', 'above-max']]);
    });
});

describe('offersAllMaster', () => {
    const channel = (address: string, paramsets: string[]): DeviceDescription => ({
        ADDRESS: address,
        TYPE: 'X',
        PARAMSETS: paramsets,
    });
    const channels = [channel('D:0', ['VALUES']), channel('D:1', ['MASTER']), channel('D:2', ['MASTER'])];

    it('asks the channels in order, up to the first with parameters', () => {
        const asked: string[] = [];
        const answers: Record<string, ParamsetContent> = {'D:1': 'empty', 'D:2': 'parameters'};
        const contentOf = (row: DeviceDescription): ParamsetContent | undefined => {
            asked.push(row.ADDRESS);
            return answers[row.ADDRESS];
        };
        expect(offersAllMaster(channels, contentOf)).toEqual({offered: true, pending: false});
        expect(asked).toEqual(['D:1', 'D:2']);
    });

    it('is not offered without such a channel, on the radio module, or before the answer', () => {
        expect(offersAllMaster(channels, () => 'empty')).toEqual({offered: false, pending: false});
        expect(offersAllMaster([channels[0]!], () => 'parameters')).toEqual({offered: false, pending: false});
        expect(offersAllMaster(channels, () => 'parameters', true)).toEqual({offered: false, pending: false});
        expect(offersAllMaster(channels, () => undefined)).toEqual({offered: false, pending: true});
        // the dialog reports the failure
        expect(offersAllMaster(channels, () => 'failed')).toEqual({offered: true, pending: false});
    });
});

describe('the "All MASTER" dialog', () => {
    const DEVICE = 'MEQ0777777';
    const channel = (index: number, type: string, paramsets: string[]): DeviceDescription => ({
        ADDRESS: `${DEVICE}:${String(index)}`,
        TYPE: type,
        PARENT: DEVICE,
        PARENT_TYPE: 'HM-LC-Sw4-DR',
        INDEX: index,
        PARAMSETS: paramsets,
    });
    let devices: DeviceDescription[];
    let transport: MockTransport;
    /** What the device holds, by address. */
    let stored: Record<string, Record<string, number | boolean | string>>;
    let descriptions: Record<string, ParamsetDescription>;
    /** Addresses whose write, or read, fails. */
    let failing: string[];
    let unreadable: string[];
    let app: MountedApp;

    function dialog(): HTMLElement {
        return screen.getByTestId('all-master-dialog');
    }
    function section(index: number): HTMLElement {
        return screen.getByTestId(`all-master-section-${DEVICE}:${String(index)}`);
    }
    function text(id: string): string {
        return screen.getByTestId(id).textContent.trim();
    }
    async function open(): Promise<void> {
        app = await mountApp({transport, hash: '#/BidCos-RF/devices'});
        await fireEvent.click(await screen.findByTestId(`all-master-${DEVICE}`));
        await waitFor(() => {
            expect(screen.getByTestId('all-master-status').dataset['state']).toBe('idle');
        });
    }
    async function expert(): Promise<void> {
        const box = screen.getByTestId<HTMLInputElement>('all-master-expert');
        if (!box.checked) await fireEvent.click(box);
        await waitFor(() => {
            expect(within(dialog()).queryAllByTestId(/^param-/).length).toBeGreaterThan(0);
        });
    }
    async function setTries(index: number, value: number): Promise<void> {
        const row = within(section(index)).getByTestId('param-TRANSMIT_TRY_MAX');
        await fireEvent.input(within(row).getByRole('spinbutton'), {target: {value: String(value)}});
        await fireEvent.change(within(row).getByRole('spinbutton'), {target: {value: String(value)}});
    }
    /** The open write preview; the page's own paramset dialog has a closed one. */
    function preview(): HTMLElement {
        return document.querySelector<HTMLElement>('dialog[data-testid="write-preview"][open]')!;
    }
    async function openPreview(): Promise<HTMLElement> {
        await fireEvent.click(screen.getByTestId('all-master-preview'));
        await waitFor(() => {
            expect(preview()).not.toBeNull();
        });
        return preview();
    }
    const puts = (): unknown[] =>
        transport.calls.filter((call) => call.method === 'paramset.put').map((call) => call.params.slice(1, 4));

    beforeEach(() => {
        cleanup();
        document.body.innerHTML = '';
        failing = [];
        unreadable = [];
        devices = [
            {
                ADDRESS: DEVICE,
                TYPE: 'HM-LC-Sw4-DR',
                VERSION: 1,
                FIRMWARE: '2.8',
                CHILDREN: [0, 1, 2, 3, 4].map((index) => `${DEVICE}:${String(index)}`),
                PARAMSETS: ['MASTER'],
            },
            channel(0, 'MAINTENANCE', ['VALUES']),
            channel(1, 'SWITCH', ['MASTER', 'VALUES']),
            channel(2, 'SWITCH', ['MASTER', 'VALUES']),
            channel(3, 'EMPTY', ['MASTER', 'VALUES']),
            channel(4, 'MULTI_MODE_INPUT_TRANSMITTER', ['MASTER', 'VALUES']),
        ];
        descriptions = {
            [DEVICE]: {ROAMING: {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: false}},
            [`${DEVICE}:1`]: SWITCH,
            [`${DEVICE}:2`]: SWITCH,
            [`${DEVICE}:3`]: {},
            [`${DEVICE}:4`]: INPUT,
        };
        stored = {
            [DEVICE]: {ROAMING: false},
            [`${DEVICE}:1`]: {TRANSMIT_TRY_MAX: 6, LOGGING: 1, COUNTER: 1},
            [`${DEVICE}:2`]: {TRANSMIT_TRY_MAX: 3, LOGGING: 1, COUNTER: 2},
            [`${DEVICE}:4`]: {CHANNEL_OPERATION_MODE: 0},
        };
        transport = new MockTransport({demo: true});
        transport.respond('devices.list', (interfaceName) =>
            interfaceName === 'BidCos-RF' ? devices : isDemoInterface(interfaceName) ? DEMO_DEVICES[interfaceName] : [],
        );
        transport.respond('paramset.description', (_interfaceName, address, paramset) =>
            paramset === 'MASTER' ? (descriptions[address] ?? {}) : {},
        );
        transport.respond('paramset.get', (_interfaceName, address) => {
            if (unreadable.includes(address)) {
                throw new ApiRequestError({message: 'Failure', kind: 'rpc', faultCode: -1, faultString: 'Failure'});
            }
            return {...stored[address]};
        });
        transport.respond('paramset.put', (interfaceName, addresses, paramset, values) =>
            addresses.map((address): WriteResult => {
                const ok = !failing.includes(address);
                if (ok) stored[address] = {...stored[address], ...(values as Record<string, number>)};
                return {
                    interfaceName,
                    address,
                    paramset,
                    sent: values,
                    ok,
                    problems: ok ? [] : [{message: 'Failure'}],
                    ...(ok ? {} : {faultCode: -1, faultString: 'Unknown instance'}),
                };
            }),
        );
        transport.respond('links.peers', () => []);
    });

    it('has a section for the device and each channel with parameters, and reads them one after another', async () => {
        let running = 0;
        let most = 0;
        const get = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', async (interfaceName, address, paramset) => {
            running += 1;
            most = Math.max(most, running);
            await new Promise((resolve) => setTimeout(resolve, 5));
            running -= 1;
            return get(interfaceName, address, paramset);
        });
        await open();
        const heads = within(dialog())
            .getAllByTestId(/^all-master-section-/)
            .map((element) => element.dataset['testid']);
        expect(heads).toEqual([
            `all-master-section-${DEVICE}`,
            `all-master-section-${DEVICE}:1`,
            `all-master-section-${DEVICE}:2`,
            `all-master-section-${DEVICE}:4`,
        ]);
        expect(text(`all-master-fold-${DEVICE}:1`)).toContain('SWITCH');
        expect(most).toBe(1);
        expect(screen.getByTestId<HTMLButtonElement>('all-master-preview').disabled).toBe(true);
    });

    it('writes one putParamset per changed address with its changed parameters only', async () => {
        await open();
        await expert();
        await setTries(1, 8);
        await setTries(2, 9);
        expect(text(`all-master-badge-${DEVICE}:1`)).toMatch(/^1 /);
        const box = await openPreview();
        expect(within(box).getByTestId('preview-call-0').textContent).toBe(
            `putParamset(${DEVICE}:1, MASTER, {"TRANSMIT_TRY_MAX":8})`,
        );
        expect(within(box).getByTestId(`preview-${DEVICE}:2-TRANSMIT_TRY_MAX`).textContent).toContain('9');
        expect(puts()).toEqual([]);

        await fireEvent.click(within(box).getByTestId('write-confirm'));
        await waitFor(() => {
            expect(preview()).toBeNull();
        });
        expect(puts()).toEqual([
            [[`${DEVICE}:1`], 'MASTER', {TRANSMIT_TRY_MAX: 8}],
            [[`${DEVICE}:2`], 'MASTER', {TRANSMIT_TRY_MAX: 9}],
        ]);
        expect(screen.getByTestId(`all-master-badge-${DEVICE}:1`).dataset['state']).toBe('written');
        expect(screen.getByTestId('all-master-status').dataset['state']).toBe('idle');
    });

    it('keeps the changes of an address that failed, writes the others, and retries only what failed', async () => {
        failing = [`${DEVICE}:1`];
        await open();
        await expert();
        await setTries(1, 8);
        await setTries(2, 9);
        await fireEvent.click(within(await openPreview()).getByTestId('write-confirm'));
        await waitFor(() => {
            expect(screen.getByTestId(`all-master-badge-${DEVICE}:1`).dataset['state']).toBe('failed');
            expect(screen.getByTestId(`all-master-badge-${DEVICE}:2`).dataset['state']).toBe('written');
        });
        expect(stored[`${DEVICE}:2`]?.['TRANSMIT_TRY_MAX']).toBe(9);
        expect(text('all-master-status')).toContain('Unknown instance');
        await waitFor(() => {
            expect(within(preview()).getByTestId('preview-results').textContent).toContain('Unknown instance');
        });
        // the preview is what Write would send now
        expect(within(preview()).queryByTestId('preview-call-1')).toBeNull();

        failing = [];
        await fireEvent.click(within(preview()).getByTestId('write-confirm'));
        await waitFor(() => {
            expect(preview()).toBeNull();
        });
        expect(puts().slice(2)).toEqual([[[`${DEVICE}:1`], 'MASTER', {TRANSMIT_TRY_MAX: 8}]]);
    });

    it('keeps the preview open where the interface stored something else', async () => {
        transport.respond('paramset.put', (interfaceName, addresses, paramset, values) =>
            addresses.map((address) => ({interfaceName, address, paramset, sent: values, ok: true, problems: []})),
        );
        await open();
        await expert();
        await setTries(1, 8);
        await fireEvent.click(within(await openPreview()).getByTestId('write-confirm'));
        await waitFor(() => {
            expect(within(preview()).getByTestId('readback-warning')).toBeTruthy();
        });
        expect(within(preview()).getByTestId(`readback-${DEVICE}:1-TRANSMIT_TRY_MAX`).textContent).toContain('6');
    });

    it('takes over the values of the first channel with the same description, and discards all changes', async () => {
        await open();
        await expert();
        await setTries(1, 8);
        expect(screen.queryByTestId(`all-master-like-${DEVICE}:1`)).toBeNull();
        expect(screen.queryByTestId(`all-master-like-${DEVICE}:4`)).toBeNull();
        await fireEvent.click(screen.getByTestId(`all-master-like-${DEVICE}:2`));
        const box = await openPreview();
        // the read-only COUNTER differs as well and is not taken over
        expect(within(box).getByTestId('preview-call-1').textContent).toBe(
            `putParamset(${DEVICE}:2, MASTER, {"TRANSMIT_TRY_MAX":8})`,
        );
        await fireEvent.click(within(box).getAllByRole('button')[0]!);
        await fireEvent.click(screen.getByTestId('all-master-discard'));
        expect(screen.getByTestId('all-master-status').dataset['state']).toBe('idle');
        expect(screen.getByTestId<HTMLButtonElement>('all-master-preview').disabled).toBe(true);
    });

    it('shows why an address could not be read, lets the rest be used, and reads it again', async () => {
        unreadable = [`${DEVICE}:1`];
        await open();
        expect(text(`all-master-error-${DEVICE}:1`)).toContain('Failure');
        expect(within(section(1)).queryByTestId('paramset-easy-form')).toBeNull();
        expect(section(2)).toBeTruthy();
        unreadable = [];
        await fireEvent.click(screen.getByTestId(`all-master-retry-${DEVICE}:1`));
        await waitFor(() => {
            expect(screen.queryByTestId(`all-master-error-${DEVICE}:1`)).toBeNull();
        });
    });

    it('warns in the section and in the preview when a mode is changed while the channel has links', async () => {
        transport.respond('links.peers', () => ['MEQ0999999:1']);
        await open();
        await expert();
        const row = within(section(4)).getByTestId('param-CHANNEL_OPERATION_MODE');
        await fireEvent.change(within(row).getByRole('combobox'), {target: {value: '1'}});
        await waitFor(() => {
            expect(text(`all-master-warnings-${DEVICE}:4`)).toContain('CHANNEL_OPERATION_MODE');
        });
        expect(within(await openPreview()).getByTestId('preview-warnings').textContent).toContain(`${DEVICE}:4`);
    });

    it('puts one entry per address into the pending changes', async () => {
        await open();
        await expert();
        await setTries(1, 8);
        await setTries(2, 9);
        await fireEvent.click(within(await openPreview()).getByTestId('write-stage'));
        expect(app.stores.changeSet.changes.map((change) => change.kind === 'paramset' && change.targets)).toEqual([
            [`${DEVICE}:1`],
            [`${DEVICE}:2`],
        ]);
        expect(dialog().hasAttribute('open')).toBe(false);
        expect(puts()).toEqual([]);
    });

    it('opens in the expert view where no address has anything in the simple view', async () => {
        const RAW: ParamsetDescription = {AES_ACTIVE: {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: false}};
        descriptions = {[`${DEVICE}:1`]: RAW};
        devices = devices.map((row) => (row.ADDRESS === DEVICE ? {...row, PARAMSETS: []} : row));
        await open();
        await waitFor(() => {
            expect(screen.getByTestId<HTMLInputElement>('all-master-expert').checked).toBe(true);
        });
        expect(within(section(1)).getByTestId('param-AES_ACTIVE')).toBeTruthy();
        // one click back: it says where the parameters are
        await fireEvent.click(screen.getByTestId('all-master-expert'));
        expect(screen.getByTestId(`all-master-expert-only-${DEVICE}:1`)).toBeTruthy();
    });

    it('folds a section, and a long raw list by itself', async () => {
        descriptions[`${DEVICE}:2`] = Object.fromEntries(
            Array.from({length: 101}, (_, index) => [
                `RAW_${String(index)}`,
                {TYPE: 'INTEGER', OPERATIONS: 3, FLAGS: 1, MIN: 0, MAX: 9, DEFAULT: 0},
            ]),
        );
        await open();
        await expert();
        expect(screen.getByTestId(`all-master-fold-${DEVICE}:2`).getAttribute('aria-expanded')).toBe('false');
        expect(within(section(2)).queryByTestId('param-RAW_0')).toBeNull();
        await fireEvent.click(screen.getByTestId(`all-master-fold-${DEVICE}:2`));
        expect(within(section(2)).getByTestId('param-RAW_0')).toBeTruthy();
        await fireEvent.click(screen.getByTestId(`all-master-fold-${DEVICE}:1`));
        expect(within(section(1)).queryByTestId('param-LOGGING')).toBeNull();
    });
});
