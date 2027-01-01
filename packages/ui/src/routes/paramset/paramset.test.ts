import type {MasterView, ParamsetDescription} from '@homematic-manager/core';
import {cleanup, fireEvent, screen, waitFor, within} from '@testing-library/svelte';
import {beforeEach, describe, expect, it} from 'vitest';

import {MockTransport} from '../../lib/transport/MockTransport.js';
import {
    buildPreview,
    buildSuppressPreview,
    fieldKind,
    floatStep,
    formFields,
    displayValue,
    linkReadBack,
    linkWritePreview,
    linkWriteValues,
    wholeLinkPayload,
    serviceMessageParameters,
} from '../../lib/util/paramsetForm.js';
import {expandRowName, expertView, mountApp, simpleField} from '../../testHarness.js';

const description: ParamsetDescription = {
    ON_TIME: {
        TYPE: 'FLOAT',
        OPERATIONS: 3,
        MIN: 0,
        MAX: 100,
        UNIT: 's',
        TAB_ORDER: 2,
        SPECIAL: [{ID: 'NOT_USED', VALUE: 111_600}],
    },
    LOGGING: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['OFF', 'ON'], TAB_ORDER: 1},
    LEVEL: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 1, UNIT: '100%', TAB_ORDER: 3},
    STATE: {TYPE: 'BOOL', OPERATIONS: 5, TAB_ORDER: 4},
};

describe('formFields', () => {
    it('maps every CCU type to a control, and anything else to "unknown"', () => {
        expect(fieldKind({TYPE: 'BOOL', OPERATIONS: 3})).toBe('bool');
        expect(fieldKind({TYPE: 'ACTION', OPERATIONS: 3})).toBe('action');
        expect(fieldKind({TYPE: 'ENUM', OPERATIONS: 3})).toBe('enum');
        expect(fieldKind({TYPE: 'INTEGER', OPERATIONS: 3})).toBe('integer');
        expect(fieldKind({TYPE: 'FLOAT', OPERATIONS: 3})).toBe('float');
        expect(fieldKind({TYPE: 'STRING', OPERATIONS: 3})).toBe('string');
        expect(fieldKind({TYPE: 'CUSTOM', OPERATIONS: 3})).toBe('unknown');
    });

    it('orders by TAB_ORDER without metadata, and takes the units and bounds along', () => {
        const fields = formFields(description);
        expect(fields.map((field) => field.name)).toEqual(['LOGGING', 'ON_TIME', 'LEVEL', 'STATE']);

        const onTime = fields[1]!;
        expect(onTime.unit).toBe('s');
        expect(onTime.min).toBe(0);
        expect(onTime.max).toBe(100);
        expect(onTime.special).toEqual([{ID: 'NOT_USED', VALUE: 111_600}]);

        // `100%` is a fraction on the wire and a percentage on screen (#96 neighbourhood).
        const level = fields[2]!;
        expect(level.unit).toBe('%');
        expect(level.max).toBe(100);

        expect(fields[3]!.writable).toBe(false);
    });

    it('steps a FLOAT by the last decimal of its range, 0.1 at the coarsest (task 111)', () => {
        const fields = formFields({
            ...description,
            POWER: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0.01, MAX: 3680, UNIT: 'W'},
            WP_LEVEL: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 1.005},
            COUNT: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 10},
        });
        const step = (name: string): number | undefined => fields.find((field) => field.name === name)?.step;
        expect(step('ON_TIME')).toBe(0.1);
        expect(step('LEVEL')).toBe(0.1);
        expect(step('POWER')).toBe(0.01);
        expect(step('WP_LEVEL')).toBe(0.001);
        expect(step('COUNT')).toBe(1);
        expect(floatStep(undefined, undefined)).toBe(0.1);
    });

    it('follows the metadata order, visibility and presets when there is a MasterView', () => {
        const view: MasterView = {
            channelType: 'SWITCH',
            parameters: [
                {name: 'ON_TIME', description: description['ON_TIME']!, visible: true},
                {name: 'LOGGING', description: description['LOGGING']!, visible: false},
            ],
            problems: [],
        };
        const fields = formFields(description, view);
        expect(fields.map((field) => field.name)).toEqual(['ON_TIME', 'LOGGING']);
        expect(fields[1]!.visible).toBe(false);
    });

    it('drops a metadata name the firmware description does not have', () => {
        const view: MasterView = {
            channelType: 'SWITCH',
            parameters: [
                {name: 'GONE', description: {TYPE: 'BOOL', OPERATIONS: 3}, visible: true},
                {name: 'LOGGING', description: description['LOGGING']!, visible: true},
            ],
            problems: [],
        };
        expect(formFields(description, view).map((field) => field.name)).toEqual(['LOGGING']);
    });
});

describe('buildPreview', () => {
    const original = {LOGGING: 1, ON_TIME: 5, LEVEL: 0.5};

    it('lists only what changed, with the enum name rather than its index', () => {
        const preview = buildPreview(original, {LOGGING: 0}, description, {
            interfaceName: 'BidCos-RF',
            targets: ['A:1'],
        });
        expect(preview.entries).toEqual([{param: 'LOGGING', from: 'ON', to: 'OFF'}]);
        expect(preview.values).toEqual({LOGGING: 0});
    });

    it('says nothing will be written when the value is set back to what it was', () => {
        const preview = buildPreview(original, {ON_TIME: 5}, description, {
            interfaceName: 'BidCos-RF',
            targets: ['A:1'],
        });
        expect(preview.entries).toEqual([]);
        expect(preview.values).toEqual({});
        expect(preview.skipped).toEqual([{param: 'ON_TIME', reason: 'unchanged'}]);
    });

    it('takes every writable parameter with writeAll, the explicit opt-out of task 6.1', () => {
        const preview = buildPreview(original, {}, description, {
            interfaceName: 'BidCos-RF',
            targets: ['A:1'],
            writeAll: true,
        });
        expect(preview.entries.map((entry) => entry.param).sort()).toEqual(['LEVEL', 'LOGGING', 'ON_TIME']);
        // STATE is read-only and is never in the payload, whatever the checkbox says.
        expect(preview.skipped).toContainEqual({param: 'STATE', reason: 'not-writable'});
    });

    it('reports a value outside MIN..MAX instead of sending it', () => {
        const preview = buildPreview(original, {ON_TIME: 500}, description, {
            interfaceName: 'BidCos-RF',
            targets: ['A:1'],
        });
        expect(preview.values).toEqual({});
        expect(preview.problems[0]?.code).toBe('above-max');
    });

    it('lets a SPECIAL value through even though it is out of range (#96)', () => {
        const preview = buildPreview(original, {ON_TIME: 111_600}, description, {
            interfaceName: 'BidCos-RF',
            targets: ['A:1'],
        });
        expect(preview.problems).toEqual([]);
        expect(preview.entries).toEqual([{param: 'ON_TIME', from: '5', to: '111600'}]);
    });

    it('prints an absent value as a dash and unwraps an explicitDouble', () => {
        expect(displayValue(undefined, undefined)).toBe('—');
        expect(displayValue({explicitDouble: 0.5}, description['LEVEL'])).toBe('0.5');
        expect(displayValue(true, description['STATE'])).toBe('true');
    });
});

describe('linkWritePreview (B-87)', () => {
    const bool = {TYPE: 'BOOL', OPERATIONS: 7, DEFAULT: false, MIN: false, MAX: true} as const;
    const senderDescription: ParamsetDescription = {EXPECT_AES: bool, PEER_NEEDS_BURST: bool};
    const receiverDescription: ParamsetDescription = {
        SHORT_ON_TIME: {TYPE: 'FLOAT', OPERATIONS: 7, MIN: 0, MAX: 108000, DEFAULT: 0},
    };
    const pairs = [
        {sender: 'S:1', receiver: 'R:1'},
        {sender: 'S:2', receiver: 'R:1'},
    ];
    const part = (
        original: Record<string, boolean | number>,
        edited: Record<string, unknown>,
        description: ParamsetDescription,
    ) => buildPreview(original, edited, description, {interfaceName: 'BidCos-RF', targets: []});

    it('writes the sender alone when only a sender parameter changed', () => {
        const preview = linkWritePreview(
            part({SHORT_ON_TIME: 0}, {}, receiverDescription),
            part({EXPECT_AES: false}, {EXPECT_AES: true}, senderDescription),
            pairs,
        );
        expect(preview.entries).toEqual([{param: 'EXPECT_AES', from: 'false', to: 'true', side: 'sender'}]);
        expect(preview.calls).toEqual([
            'putParamset(S:1←R:1, LINK, {"EXPECT_AES":true})',
            'putParamset(S:2←R:1, LINK, {"EXPECT_AES":true})',
        ]);
        expect(linkWriteValues(preview)).toEqual({senderToReceiver: {EXPECT_AES: true}});
    });

    it('writes the receiver alone when only a receiver parameter changed', () => {
        const preview = linkWritePreview(
            part({SHORT_ON_TIME: 0}, {SHORT_ON_TIME: 0.4}, receiverDescription),
            part({EXPECT_AES: false}, {}, senderDescription),
            pairs.slice(0, 1),
        );
        expect(preview.entries.map((entry) => entry.side)).toEqual(['receiver']);
        expect(preview.calls).toEqual(['putParamset(R:1←S:1, LINK, {"SHORT_ON_TIME":{"explicitDouble":0.4}})']);
        expect(linkWriteValues(preview)).toEqual({receiverToSender: {SHORT_ON_TIME: {explicitDouble: 0.4}}});
    });

    it('writes both ends, receiver first, and nothing at all when nothing changed', () => {
        const both = linkWritePreview(
            part({SHORT_ON_TIME: 0}, {SHORT_ON_TIME: 1}, receiverDescription),
            part({PEER_NEEDS_BURST: false}, {PEER_NEEDS_BURST: true}, senderDescription),
            pairs.slice(0, 1),
        );
        expect(both.calls?.map((call) => call.slice(0, 22))).toEqual([
            'putParamset(R:1←S:1, L',
            'putParamset(S:1←R:1, L',
        ]);
        expect(Object.keys(linkWriteValues(both))).toEqual(['receiverToSender', 'senderToReceiver']);

        const none = linkWritePreview(part({SHORT_ON_TIME: 0}, {}, receiverDescription), undefined, pairs);
        expect(none.entries).toEqual([]);
        expect(none.calls).toEqual([]);
        expect(linkWriteValues(none)).toEqual({});
    });
});

describe('whole link paramsets (task 113)', () => {
    const description: ParamsetDescription = {
        SHORT_ON_TIME: {TYPE: 'FLOAT', OPERATIONS: 7, MIN: 0, MAX: 108000, DEFAULT: 0},
        SHORT_ON_LEVEL: {TYPE: 'FLOAT', OPERATIONS: 7, MIN: 0, MAX: 1, DEFAULT: 1},
        UI_HINT: {TYPE: 'STRING', OPERATIONS: 7, DEFAULT: ''},
        PEER_ID: {TYPE: 'INTEGER', OPERATIONS: 5, DEFAULT: 0},
        LONG_ON_TIME: {TYPE: 'FLOAT', OPERATIONS: 7, MIN: 0, MAX: 108000, DEFAULT: 5},
    };
    const stored = {SHORT_ON_TIME: 10, SHORT_ON_LEVEL: 0.8, UI_HINT: '2', PEER_ID: 4};
    const options = {interfaceName: 'HmIP-RF', targets: []};

    it('is what was read with the edits on top, and nothing the interface did not return', () => {
        const edited = {SHORT_ON_TIME: 20};
        const changed = buildPreview(stored, edited, description, options).values;
        expect(wholeLinkPayload(stored, edited, description, 'HmIP-RF', changed)).toEqual({
            SHORT_ON_TIME: {explicitDouble: 20},
            SHORT_ON_LEVEL: {explicitDouble: 0.8},
            UI_HINT: '2',
        });
    });

    it('is empty when nothing changed: such a link is not written at all', () => {
        const changed = buildPreview(stored, {SHORT_ON_TIME: 10}, description, options).values;
        expect(wholeLinkPayload(stored, {SHORT_ON_TIME: 10}, description, 'HmIP-RF', changed)).toEqual({});
    });

    it('prints the whole paramset for the link on screen and "…" for a further link', () => {
        const edited = {SHORT_ON_TIME: 20};
        const receiver = buildPreview(stored, edited, description, options);
        const whole = wholeLinkPayload(stored, edited, description, 'HmIP-RF', receiver.values);
        const preview = linkWritePreview(
            receiver,
            undefined,
            [
                {sender: 'S:1', receiver: 'R:1'},
                {sender: 'S:2', receiver: 'R:2'},
            ],
            {receiver: whole, sender: {}},
        );
        expect(preview.calls).toEqual([
            `putParamset(R:1←S:1, LINK, ${JSON.stringify(whole)})`,
            'putParamset(R:2←S:2, LINK, {"SHORT_ON_TIME":{"explicitDouble":20},…})',
        ]);
        // what putLink is given, and what the table lists, is still the change
        expect(linkWriteValues(preview)).toEqual({receiverToSender: {SHORT_ON_TIME: {explicitDouble: 20}}});
        expect(preview.entries.map((entry) => entry.param)).toEqual(['SHORT_ON_TIME']);
    });

    it('reads back the changed parameters, and of the rest only what is not as sent', () => {
        const changed = {SHORT_ON_TIME: {explicitDouble: 20}};
        const sent = {...changed, SHORT_ON_LEVEL: {explicitDouble: 0.8}, UI_HINT: '2'};
        expect(linkReadBack(sent, changed, stored, {...stored, SHORT_ON_TIME: 20}, description)).toEqual([
            {param: 'SHORT_ON_TIME', sent: '20', stored: '20', differs: false},
        ]);
        expect(
            linkReadBack(sent, changed, stored, {...stored, SHORT_ON_TIME: 20, SHORT_ON_LEVEL: 1}, description),
        ).toEqual([
            {param: 'SHORT_ON_TIME', sent: '20', stored: '20', differs: false},
            {param: 'SHORT_ON_LEVEL', sent: '0.8', stored: '1', differs: true},
        ]);
    });

    it('shows a parameter that was not sent and reads differently after the write', () => {
        const changed = {SHORT_ON_TIME: {explicitDouble: 20}};
        // only the change went out, and the device put the level back to its default
        expect(
            linkReadBack(changed, changed, stored, {...stored, SHORT_ON_TIME: 20, SHORT_ON_LEVEL: 1}, description),
        ).toEqual([
            {param: 'SHORT_ON_TIME', sent: '20', stored: '20', differs: false},
            {param: 'SHORT_ON_LEVEL', sent: '—', stored: '1', differs: true},
        ]);
        // a value the interface returns that the description does not have is not this dialog's business
        expect(
            linkReadBack(changed, changed, {...stored, X: 1}, {...stored, SHORT_ON_TIME: 20, X: 2}, description),
        ).toEqual([{param: 'SHORT_ON_TIME', sent: '20', stored: '20', differs: false}]);
    });
});

describe('the paramset dialog', () => {
    let transport: MockTransport;

    async function openMaster(address = 'MEQ0123456:1'): Promise<void> {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const [device] = address.split(':');
        if (address.includes(':') && device !== undefined) {
            const parent = document.querySelector<HTMLElement>(`[data-row-id="${device}"]`)!;
            await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        }
        await fireEvent.click(screen.getByTestId(`paramset-${address}-MASTER`));
        await expertView();
    }

    /** The rows in the order the dialog draws them. */
    function paramRows(): (string | null)[] {
        return [...document.querySelectorAll('[data-testid^="param-"]')].map((row) => row.getAttribute('data-testid'));
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    it('opens from the PARAMSETS button and shows the description-driven form', async () => {
        await openMaster();

        expect(screen.getByTestId('paramset-dialog').getAttribute('aria-label')).toContain('MEQ0123456:1');
        // The metadata's order first (TRANSMIT_TRY_MAX, LOGGING, ON_TIME), then what it does not
        // name, by TAB_ORDER - which is exactly what the CCU's own dialog does.
        await waitFor(() => {
            expect(paramRows()).toEqual([
                'param-TRANSMIT_TRY_MAX',
                'param-LOGGING',
                'param-ON_TIME',
                'param-STATUSINFO_MINDELAY',
            ]);
        });
    });

    it('hides a parameter whose visibility trigger no longer holds, and shows it on request', async () => {
        await openMaster();
        // The rule shows STATUSINFO_MINDELAY only while LOGGING is 1, which is the current value.
        await waitFor(() => {
            expect(screen.getByTestId('param-STATUSINFO_MINDELAY')).toBeTruthy();
        });

        await fireEvent.change(within(screen.getByTestId('param-LOGGING')).getByRole('combobox'), {
            target: {value: '0'},
        });
        await waitFor(() => {
            expect(screen.queryByTestId('param-STATUSINFO_MINDELAY')).toBeNull();
        });

        await fireEvent.click(screen.getByTestId('paramset-show-hidden'));
        await waitFor(() => {
            expect(screen.getByTestId('param-STATUSINFO_MINDELAY')).toBeTruthy();
        });
    });

    // B-121: the CCU's form takes the help text from the engine, not from the row of the expert view
    it("shows a help text without its markup in the CCU's form as well", async () => {
        await openMaster();
        await fireEvent.click(screen.getByTestId('paramset-expert'));
        const form = await screen.findByTestId('paramset-easy-form');
        const field = await waitFor(() => simpleField('param:LOGGING', form));
        expect(field.textContent).toContain('Sendet zyklisch den Status.');
        expect(field.textContent).not.toContain('<b>');
    });

    it('translates the label, the enum values and the help text of the CCU string table', async () => {
        await openMaster();
        const row = await waitFor(() => {
            const found = screen.getByTestId('param-LOGGING');
            expect(found.textContent).toContain('Statusmeldungen');
            return found;
        });
        expect(row.textContent).toContain('Sendet');
        expect(row.textContent).not.toContain('<b>');
        const options = within(row).getAllByRole('option') as HTMLOptionElement[];
        expect(options.map((option) => option.textContent)).toEqual(['aus', 'an']);
    });

    it('offers the SPECIAL value of the description rather than a hard-coded 111600 (#96)', async () => {
        await openMaster();
        const row = screen.getByTestId('param-ON_TIME');
        const special = await waitFor(() => within(row).getByLabelText(/SPECIAL/) as HTMLSelectElement);
        expect([...special.options].map((option) => option.value)).toEqual(['', 'NOT_USED']);
        expect(special.value).toBe('NOT_USED');
    });

    // B-80: as in the WebUI, a chosen special is its select alone - the number, the unit and the range are hidden
    it('shows a chosen special as its select alone, named and not as its id (B-80)', async () => {
        await openMaster();
        const row = screen.getByTestId('param-ON_TIME');
        const special = await waitFor(() => within(row).getByLabelText(/SPECIAL/) as HTMLSelectElement);
        expect(within(row).queryByRole('spinbutton')).toBeNull();
        expect(row.querySelector('.hmm-param-range')).toBeNull();
        expect(row.querySelector('.hmm-param-unit')).toBeNull();
        expect([...special.options].map((option) => option.textContent)).toEqual(['Wert eingeben', 'Nicht benutzt']);
        // B-81 (refined): the preset dropdown beside it shows the preset the value is, not "…"
        await waitFor(() => {
            expect(within(row).getByLabelText<HTMLSelectElement>(/presets/).value).toBe('111600');
        });
    });

    // B-81: "Enter value" opens the number, prefilled with the default, and writes nothing until it is edited
    it('opens the number on "Enter value", prefilled and focused, and writes only what is typed (B-81)', async () => {
        await openMaster();
        const row = screen.getByTestId('param-ON_TIME');
        const special = await waitFor(() => within(row).getByLabelText(/SPECIAL/) as HTMLSelectElement);
        await fireEvent.change(special, {target: {value: ''}});
        const number = await waitFor(() => within(row).getByRole('spinbutton') as HTMLInputElement);
        expect(number.disabled).toBe(false);
        expect(number.value).toBe('0');
        await waitFor(() => {
            expect(document.activeElement).toBe(number);
        });
        expect(row.querySelector('.hmm-param-range')).toBeTruthy();

        // nothing changed yet: the row is not marked, the value is still the special
        expect(row.classList.contains('hmm-param-changed')).toBe(false);

        await fireEvent.input(number, {target: {value: '30'}});
        await waitFor(() => {
            expect(within(row).getByLabelText<HTMLSelectElement>(/presets/).value).toBe('30');
        });
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-ON_TIME')).toBeTruthy();
        });
        await fireEvent.click(screen.getByTestId('write-confirm'));
        await waitFor(() => {
            expect(transport.lastCall('paramset.put')?.[3]).toEqual({ON_TIME: {explicitDouble: 30}});
        });
    });

    it('previews only the changed parameter and writes exactly that', async () => {
        await openMaster();
        const logging = within(screen.getByTestId('param-LOGGING')).getByRole('combobox');
        await fireEvent.change(logging, {target: {value: '0'}});

        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('write-preview')).toBeTruthy();
        });
        expect(screen.getByTestId('preview-LOGGING').textContent).toContain('OFF');
        expect(screen.queryByTestId('preview-TRANSMIT_TRY_MAX')).toBeNull();

        await fireEvent.click(screen.getByTestId('write-confirm'));
        await waitFor(() => {
            expect(transport.lastCall('paramset.put')).toEqual([
                'BidCos-RF',
                ['MEQ0123456:1'],
                'MASTER',
                {LOGGING: 0},
                undefined,
            ]);
        });
    });

    it('refuses to write when nothing changed, and says so', async () => {
        await openMaster();
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-empty')).toBeTruthy();
        });
        expect(screen.getByTestId<HTMLButtonElement>('write-confirm').disabled).toBe(true);
        expect(transport.countOf('paramset.put')).toBe(0);
    });

    it('sends writeAll when the box is ticked - the explicit opt-out of task 6.1', async () => {
        await openMaster();
        await fireEvent.click(screen.getByTestId('paramset-write-all'));
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('write-preview')).toBeTruthy();
        });
        await fireEvent.click(screen.getByTestId('write-confirm'));

        await waitFor(() => {
            expect(transport.lastCall('paramset.put')?.[4]).toEqual({writeAll: true});
        });
    });

    it('shows the fault of a failed write and keeps the preview open', async () => {
        transport.respond('paramset.put', (interfaceName, addresses, paramset, values) =>
            addresses.map((address) => ({
                interfaceName,
                address,
                paramset,
                sent: values,
                ok: false,
                problems: [],
                faultCode: -5,
                faultString: 'Unknown parameter',
            })),
        );
        await openMaster();
        await fireEvent.change(within(screen.getByTestId('param-LOGGING')).getByRole('combobox'), {
            target: {value: '0'},
        });
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await fireEvent.click(screen.getByTestId('write-confirm'));

        await waitFor(() => {
            expect(screen.getByTestId('preview-results').textContent).toContain('Unknown parameter');
        });
        expect(screen.getByTestId('write-preview').hasAttribute('open')).toBe(true);
    });

    it('offers only channels with the same paramset identity for a multi-apply (task 6.3)', async () => {
        await openMaster('JEQ0234567:1');
        // JEQ0234567:2 is the same device, same channel type, same firmware: eligible.
        await fireEvent.click(within(await waitFor(() => screen.getByTestId('paramset-targets'))).getByRole('button'));
        const options = within(screen.getByTestId('paramset-targets')).getAllByRole('option');
        expect(options.map((option) => option.textContent).join('|')).toContain('Taster Flur:2 (JEQ0234567:2)');
    });

    it('writes a multi-apply to every chosen channel in one call', async () => {
        await openMaster('JEQ0234567:1');
        const picker = await waitFor(() => screen.getByTestId('paramset-targets'));
        await fireEvent.click(within(picker).getByRole('button'));
        await fireEvent.click(within(picker).getAllByRole('option')[0]!);

        const input = within(screen.getByTestId('param-LONG_PRESS_TIME')).getByRole('spinbutton');
        await fireEvent.input(input, {target: {value: '0.8'}});
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await fireEvent.click(screen.getByTestId('write-confirm'));

        await waitFor(() => {
            expect(transport.lastCall('paramset.put')?.[1]).toEqual(['JEQ0234567:1', 'JEQ0234567:2']);
        });
    });

    it('offers a setValue button per datapoint of the VALUES paramset, and never for a read-only one', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:1-VALUES'));

        await waitFor(() => {
            expect(screen.getByTestId('set-STATE')).toBeTruthy();
        });
        expect(screen.queryByTestId('set-WORKING')).toBeNull();

        await fireEvent.click(within(screen.getByTestId('param-STATE')).getByRole('checkbox'));
        await fireEvent.click(screen.getByTestId('set-STATE'));

        await waitFor(() => {
            expect(transport.lastCall('value.set')).toEqual(['BidCos-RF', 'MEQ0123456:1', 'STATE', false]);
        });
        // Task 19: the toast used to say "setValue MEQ0123456:1 STATE" and nothing about the value,
        // so a write that did nothing was indistinguishable from one that worked.
        await waitFor(() => {
            expect(screen.getByTestId('notices').textContent).toContain('MEQ0123456:1');
        });
        expect(screen.getByTestId('notices').textContent).toContain('STATE = false');
    });

    it("task 82: a VALUES row says since when its value stands on the system's clock, and greys a restored one", async () => {
        const lc = new Date(2026, 8, 30, 7, 15, 0).getTime();
        transport.respond('paramset.valueStates', (_interfaceName, address) =>
            address === 'MEQ0123456:1'
                ? {
                      STATE: {ts: lc + 60_000, lc, confirmed: true, source: 'event'},
                      WORKING: {ts: lc, confirmed: false, source: 'restored'},
                  }
                : {},
        );
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:1-VALUES'));

        const since = await waitFor(() => screen.getByTestId('since-STATE'));
        expect(transport.lastCall('paramset.valueStates')).toEqual(['BidCos-RF', 'MEQ0123456:1']);
        expect(since.textContent).toMatch(/^seit .*07:15:00$/);
        expect(since.dataset['confirmed']).toBe('true');
        expect(since.getAttribute('title')).toContain('Letzte Änderung:');
        expect(since.getAttribute('title')).toContain('Letzte Meldung:');
        expect(since.getAttribute('title')).toContain('Die Uhr des openccu-lite-Systems');

        const restored = screen.getByTestId('since-WORKING');
        expect(restored.textContent).toBe('wiederhergestellt');
        expect(restored.dataset['confirmed']).toBe('false');
        expect(restored.classList.contains('hmm-param-restored')).toBe(true);
        expect(restored.getAttribute('title')).toContain('Letzte Änderung: –');
        expect(restored.getAttribute('title')).toContain('seit dem Start des Systems hat es kein Gerät gemeldet');
    });

    it("task 68: an event of the channel moves the value and its time along while the system's times show", async () => {
        const lc = new Date(2026, 10, 21, 7, 15, 0).getTime();
        let current = {ts: lc, lc, confirmed: true, source: 'event'};
        transport.respond('paramset.valueStates', (_interfaceName, address) =>
            address === 'MEQ0123456:1' ? {STATE: current} : {},
        );
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:1-VALUES'));
        await waitFor(() => {
            expect(screen.getByTestId('since-STATE').textContent).toMatch(/07:15:00$/);
        });
        const box = within(screen.getByTestId('param-STATE')).getByRole<HTMLInputElement>('checkbox');
        const before = box.checked;
        const reads = transport.countOf('paramset.valueStates');

        // the system files the change, then the event arrives
        const changed = new Date(2026, 10, 21, 8, 40, 0).getTime();
        current = {ts: changed, lc: changed, confirmed: true, source: 'event'};
        transport.emit('rpc.event', {
            timestamp: changed,
            interfaceName: 'BidCos-RF',
            method: 'event',
            address: 'MEQ0123456:1',
            datapoint: 'STATE',
            value: !before,
        });
        await waitFor(() => {
            expect(box.checked).toBe(!before);
        });
        await waitFor(() => {
            expect(screen.getByTestId('since-STATE').textContent).toMatch(/08:40:00$/);
        });
        expect(transport.countOf('paramset.valueStates')).toBe(reads + 1);

        // another channel's event changes nothing here
        transport.emit('rpc.event', {
            timestamp: changed,
            interfaceName: 'BidCos-RF',
            method: 'event',
            address: 'MEQ0123456:2',
            datapoint: 'STATE',
            value: before,
        });
        await new Promise((resolve) => setTimeout(resolve, 400));
        expect(box.checked).toBe(!before);
        expect(transport.countOf('paramset.valueStates')).toBe(reads + 1);
    });

    it('task 68: an open VALUES dialog on a CCU stays as it was read when an event arrives', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:1-VALUES'));
        await waitFor(() => {
            expect(screen.getByTestId('set-STATE')).toBeTruthy();
        });
        const box = within(screen.getByTestId('param-STATE')).getByRole<HTMLInputElement>('checkbox');
        const before = box.checked;
        transport.emit('rpc.event', {
            timestamp: 1,
            interfaceName: 'BidCos-RF',
            method: 'event',
            address: 'MEQ0123456:1',
            datapoint: 'STATE',
            value: !before,
        });
        await new Promise((resolve) => setTimeout(resolve, 400));
        expect(box.checked).toBe(before);
        expect(transport.countOf('paramset.valueStates')).toBe(1);
    });

    it('shows no times where the connection answers none, as on a CCU (task 82)', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:1-VALUES'));
        await waitFor(() => {
            expect(screen.getByTestId('set-STATE')).toBeTruthy();
        });
        expect(screen.queryByTestId('since-STATE')).toBeNull();
        expect(transport.countOf('paramset.valueStates')).toBe(1);
    });

    /**
     * The task 19 defect, at the unit level: the dialog must hand the raw value to the transport.
     * Casting it here as well wrapped a `FLOAT` in `{explicitDouble}`, which the backend then cast
     * a second time into `0`.
     */
    it('sends a float datapoint uncast, so the backend is the only place that casts', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="GEQ0567890"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-GEQ0567890:1-VALUES'));

        // LEVEL has UNIT `100%`, so the input shows percent and the store keeps the fraction.
        const row = await waitFor(() => screen.getByTestId('param-LEVEL'));
        await fireEvent.input(within(row).getByRole('spinbutton'), {target: {value: '50'}});
        await fireEvent.click(screen.getByTestId('set-LEVEL'));

        await waitFor(() => {
            expect(transport.lastCall('value.set')).toEqual(['BidCos-RF', 'GEQ0567890:1', 'LEVEL', 0.5]);
        });
        expect(screen.getByTestId('notices').textContent).toContain('LEVEL = 0.5');
    });

    it('shows no multi-apply picker for VALUES - it is a MASTER affair', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:1-VALUES'));
        await waitFor(() => {
            expect(screen.getByTestId('param-STATE')).toBeTruthy();
        });
        expect(screen.queryByTestId('paramset-targets')).toBeNull();
    });

    it('reports a failing getParamsetDescription instead of drawing an empty dialog', async () => {
        transport.fail('paramset.description', 'Unknown instance');
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456-MASTER'));

        await waitFor(() => {
            expect(screen.getByTestId('paramset-failed')).toBeTruthy();
        });
    });
});

/**
 * Task 26 (openccu-lite 28.9): the suppression of channel 0's service messages on an HmIP
 * interface - rows in the table, a checkbox each, and an Apply button whose preview lists the
 * exact `suppressServiceMessages` calls. Nothing goes out when a checkbox is toggled.
 */
describe('service-message suppression in the channel-0 dialog', () => {
    let transport: MockTransport;
    let suppressedNow: string[];

    function rpcCalls(): ReadonlyArray<readonly unknown[]> {
        return transport.calls.filter((call) => call.method === 'rpc.call').map((call) => call.params);
    }

    /** The write preview that is open - the paramset's own one stays in the DOM, closed. */
    function openPreview(): HTMLElement {
        const dialog = screen.getAllByTestId<HTMLDialogElement>('write-preview').find((element) => element.open);
        expect(dialog, 'no open write preview').toBeDefined();
        return dialog!;
    }

    async function openHmip(paramset: 'MASTER' | 'VALUES'): Promise<void> {
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="000A1B2C3D4E5F"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        // B-33: the MASTER of this channel 0 is empty in the demo; its button is offered because the
        // dialog carries the suppression rows from VALUES, which takes a second description
        await fireEvent.click(await screen.findByTestId(`paramset-000A1B2C3D4E5F:0-${paramset}`));
        await waitFor(() => {
            expect(screen.getByTestId('suppress-LOWBAT')).toBeTruthy();
        });
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        suppressedNow = ['UNREACH'];
        transport.respond('rpc.call', (_interfaceName, method, params) => {
            if (method === 'suppressServiceMessages') {
                const [, parameter, suppress] = params;
                const name = typeof parameter === 'string' ? parameter : '';
                suppressedNow = suppressedNow.filter((entry) => entry !== name);
                if (suppress === true) {
                    suppressedNow.push(name);
                }
                return true;
            }
            return method === 'getSuppressedServiceMessages' ? [...suppressedNow] : '';
        });
    });

    it('lists the service parameters of a VALUES description, DUTY_CYCLE only where it is a boolean', () => {
        expect(
            serviceMessageParameters({
                UNREACH: {TYPE: 'BOOL', OPERATIONS: 5, TAB_ORDER: 2},
                LOWBAT: {TYPE: 'BOOL', OPERATIONS: 5, TAB_ORDER: 1},
                DUTY_CYCLE: {TYPE: 'INTEGER', OPERATIONS: 5, TAB_ORDER: 3},
                ERROR_CODE: {TYPE: 'INTEGER', OPERATIONS: 5, TAB_ORDER: 4},
                RSSI_DEVICE: {TYPE: 'INTEGER', OPERATIONS: 5, TAB_ORDER: 5},
            }),
        ).toEqual(['LOWBAT', 'UNREACH', 'ERROR_CODE']);
        expect(serviceMessageParameters({DUTY_CYCLE: {TYPE: 'BOOL', OPERATIONS: 5}})).toEqual(['DUTY_CYCLE']);
    });

    it('previews one call per checkbox that differs from the interface, and nothing for the rest', () => {
        const preview = buildSuppressPreview({
            address: '000A1B2C3D4E5F:0',
            suppressed: ['UNREACH'],
            edits: {UNREACH: true, LOWBAT: true, STICKY_UNREACH: false, CONFIG_PENDING: true},
            labels: {suppressed: 'on', unsuppressed: 'off'},
        });
        expect(preview.targets).toEqual(['000A1B2C3D4E5F:0']);
        expect(preview.entries).toEqual([
            {param: 'CONFIG_PENDING', from: 'off', to: 'on'},
            {param: 'LOWBAT', from: 'off', to: 'on'},
        ]);
        expect(preview.calls).toEqual([
            'suppressServiceMessages(000A1B2C3D4E5F:0, "CONFIG_PENDING", true)',
            'suppressServiceMessages(000A1B2C3D4E5F:0, "LOWBAT", true)',
        ]);
        expect(preview.values).toEqual({});
        // unsuppressing one that is suppressed is a call as well
        expect(
            buildSuppressPreview({
                address: 'A:0',
                suppressed: ['UNREACH'],
                edits: {UNREACH: false},
                labels: {suppressed: 'on', unsuppressed: 'off'},
            }).calls,
        ).toEqual(['suppressServiceMessages(A:0, "UNREACH", false)']);
    });

    it('draws the service parameters as rows of the MASTER dialog, read from the VALUES description', async () => {
        await openHmip('MASTER');
        // the maintenance channel's MASTER paramset of the demo has no parameters; the rows are the
        // service datapoints of its VALUES paramset, at the end of the table
        expect(screen.getByTestId('suppress-row-UNREACH')).toBeTruthy();
        expect(screen.getByTestId('suppress-row-STICKY_UNREACH')).toBeTruthy();
        expect(screen.getByTestId<HTMLInputElement>('suppress-UNREACH').checked).toBe(true);
        expect(screen.getByTestId<HTMLInputElement>('suppress-LOWBAT').checked).toBe(false);
        expect(rpcCalls()).toEqual([['HmIP-RF', 'getSuppressedServiceMessages', ['000A1B2C3D4E5F:0']]]);
        expect(screen.getByTestId<HTMLButtonElement>('suppress-apply').disabled).toBe(true);
    });

    it('sends nothing on a toggle; Apply previews the exact calls and confirmation sends them', async () => {
        await openHmip('MASTER');

        await fireEvent.click(screen.getByTestId('suppress-LOWBAT'));
        await fireEvent.click(screen.getByTestId('suppress-UNREACH'));
        // toggling back and forth is not a change
        await fireEvent.click(screen.getByTestId('suppress-UNREACH'));
        expect(rpcCalls()).toHaveLength(1);
        expect(screen.getByTestId<HTMLButtonElement>('suppress-apply').disabled).toBe(false);

        await fireEvent.click(screen.getByTestId('suppress-apply'));
        // the paramset's own (closed) preview is in the DOM as well; the open one is the suppression's
        const preview = await waitFor(() => openPreview());
        expect(within(preview).getByTestId('preview-call-0').textContent).toBe(
            'suppressServiceMessages(000A1B2C3D4E5F:0, "LOWBAT", true)',
        );
        expect(within(preview).queryByTestId('preview-call-1')).toBeNull();
        expect(within(preview).getByTestId('preview-LOWBAT')).toBeTruthy();
        expect(within(preview).queryByTestId('write-stage')).toBeNull();
        expect(rpcCalls()).toHaveLength(1);

        await fireEvent.click(within(preview).getByTestId('write-confirm'));
        await waitFor(() => {
            expect(rpcCalls()).toEqual([
                ['HmIP-RF', 'getSuppressedServiceMessages', ['000A1B2C3D4E5F:0']],
                ['HmIP-RF', 'suppressServiceMessages', ['000A1B2C3D4E5F:0', 'LOWBAT', true]],
                ['HmIP-RF', 'getSuppressedServiceMessages', ['000A1B2C3D4E5F:0']],
            ]);
        });
        await waitFor(() => {
            expect(screen.getByTestId<HTMLButtonElement>('suppress-apply').disabled).toBe(true);
        });
        expect(screen.getByTestId<HTMLInputElement>('suppress-LOWBAT').checked).toBe(true);
    });

    it('lets "Suppress all" tick every row, still sending nothing until Apply', async () => {
        await openHmip('MASTER');
        await fireEvent.click(screen.getByTestId('suppress-all'));
        expect(screen.getByTestId<HTMLInputElement>('suppress-LOWBAT').checked).toBe(true);
        expect(screen.getByTestId<HTMLInputElement>('suppress-STICKY_UNREACH').checked).toBe(true);
        expect(rpcCalls()).toHaveLength(1);
        await fireEvent.click(screen.getByTestId('unsuppress-all'));
        expect(screen.getByTestId<HTMLInputElement>('suppress-UNREACH').checked).toBe(false);
        await fireEvent.click(screen.getByTestId('suppress-apply'));
        const preview = await waitFor(() => openPreview());
        expect(within(preview).getByTestId('preview-call-0').textContent).toBe(
            'suppressServiceMessages(000A1B2C3D4E5F:0, "UNREACH", false)',
        );
    });

    it('puts the checkbox on the datapoint rows themselves in the VALUES dialog', async () => {
        await openHmip('VALUES');
        const row = screen.getByTestId('param-UNREACH');
        expect(within(row).getByTestId('suppress-UNREACH')).toBeTruthy();
        expect(within(row).getByTestId<HTMLInputElement>('suppress-UNREACH').checked).toBe(true);
        expect(screen.queryByTestId('suppress-row-UNREACH')).toBeNull();
        // no box on top of the dialog any more (the maintainer's first point)
        expect(screen.queryByTestId('suppress-UNREACH')?.closest('[data-testid="param-UNREACH"]')).not.toBeNull();
    });

    it('shows none of it on BidCos, and asks the interface nothing', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:0-VALUES'));
        await waitFor(() => {
            expect(screen.getByTestId('param-UNREACH')).toBeTruthy();
        });
        expect(screen.queryByTestId('suppress-UNREACH')).toBeNull();
        expect(screen.queryByTestId('paramset-service-messages')).toBeNull();
        expect(rpcCalls()).toEqual([]);
    });
});

describe('the CCU MASTER form (task 63, D-55)', () => {
    // An HmIP button channel: its MASTER form on the CCU shows the LED switch and the long-press
    // timeout (one selector over the unit/value pair); PERMANENT_FULL_RX is not on it.
    const CHANNEL = '0001D8A9B7C6D5:1';
    const description: ParamsetDescription = {
        LED_DISABLE_CHANNELSTATE: {TYPE: 'BOOL', OPERATIONS: 3, DEFAULT: false},
        REPEATED_LONG_PRESS_TIMEOUT_UNIT: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['S', 'M', 'H']},
        REPEATED_LONG_PRESS_TIMEOUT_VALUE: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 15},
        PERMANENT_FULL_RX: {TYPE: 'BOOL', OPERATIONS: 3, DEFAULT: true},
        EVENT_DELAY: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 111_600, DEFAULT: 5},
    };
    const masterMetadata = {
        KEY_TRANSCEIVER: {
            channelType: 'KEY_TRANSCEIVER',
            controls: [
                {kind: 'param', param: 'LED_DISABLE_CHANNELSTATE', label: {de: 'Geräte-LED deaktivieren'}},
                {kind: 'param', param: 'EVENT_DELAY', option: 'duration', label: {de: 'Ereignisverzögerung'}},
                {
                    kind: 'time',
                    prefix: 'REPEATED_LONG_PRESS_TIMEOUT',
                    selector: 'timeOnOffShort',
                    label: {de: 'Timeout'},
                },
                {kind: 'param', param: 'SOMETHING_ELSE', requires: ['SOMETHING_ELSE']},
            ],
        },
    };
    let transport: MockTransport;
    /** What the interface describes for the channel's MASTER; a test may replace it before it opens the dialog. */
    let channelDescription: ParamsetDescription = description;

    async function openButton(): Promise<void> {
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="0001D8A9B7C6D5"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(await screen.findByTestId(`paramset-${CHANNEL}-MASTER`));
    }

    /** The time selector of the long-press timeout pair. */
    function timeSelect(form: HTMLElement): HTMLSelectElement {
        const field = form.querySelector<HTMLElement>('[data-field^="time:"]');
        if (field === null) throw new Error('no time field');
        return field.querySelector('select')!;
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        channelDescription = description;
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            if (path === 'data/master-metadata.json') return {...(demoFile(path) as object), ...masterMetadata};
            if (path === 'data/easymode-time-selectors.json') {
                return {
                    source: 'test',
                    types: {
                        timeOnOffShort: [
                            {special: 'notActive', label: {de: 'Nicht aktiv'}},
                            {seconds: 120, label: {de: '2 Minuten'}},
                            {special: 'enterValue', label: {de: 'Wert eingeben'}},
                        ],
                    },
                };
            }
            return demoFile(path);
        });
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? channelDescription
                : demoDescription(interfaceName, address, paramset),
        );
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? {
                      LED_DISABLE_CHANNELSTATE: false,
                      REPEATED_LONG_PRESS_TIMEOUT_UNIT: 1,
                      REPEATED_LONG_PRESS_TIMEOUT_VALUE: 2,
                      PERMANENT_FULL_RX: true,
                  }
                : demoGet(interfaceName, address, paramset),
        );
    });

    it('shows only the CCU form, the time as one selector, and hides the rest', async () => {
        await openButton();
        const form = await screen.findByTestId('paramset-easy-form');
        // task 135: homematic-device-config's form, the parameter id under the words
        const led = await waitFor(() => simpleField('param:LED_DISABLE_CHANNELSTATE', form));
        expect(led.querySelector('.hdc-label-text')?.textContent).toBe('Geräte-LED deaktivieren');
        expect(led.querySelector('.hdc-label-id')?.textContent.trim()).toBe('LED_DISABLE_CHANNELSTATE');
        const select = timeSelect(form);
        // M x 2 = 120 s
        expect(select.selectedOptions[0]?.textContent).toBe('2 Minuten');
        expect(form.querySelector('[data-field="param:PERMANENT_FULL_RX"]')).toBeNull();
        expect(screen.queryByTestId('param-PERMANENT_FULL_RX')).toBeNull();
        expect(screen.queryByTestId('param-REPEATED_LONG_PRESS_TIMEOUT_UNIT')).toBeNull();
        // the duration editor of task 10 would edit the same pair a second time: not in the easy mode
        expect(document.querySelector('[data-editor="duration-pairs"]')).toBeNull();
    });

    // task 67: the expert view is the raw values and nothing else - no form, no device editor, and
    // the list is no scroller of its own, the dialog's body is the one that scrolls
    it('shows no editor in the expert view, and the list does not scroll on its own', async () => {
        await openButton();
        await screen.findByTestId('paramset-easy-form');
        await fireEvent.click(screen.getByTestId('paramset-expert'));
        await waitFor(() => {
            expect(screen.getByTestId('param-REPEATED_LONG_PRESS_TIMEOUT_UNIT')).toBeTruthy();
        });
        expect(document.querySelector('[data-editor="duration-pairs"]')).toBeNull();
        expect(screen.queryByTestId('paramset-easy-form')).toBeNull();
        // "as well" means beside an editor; with none shown the box is not offered
        expect(screen.queryByTestId('paramset-show-covered')).toBeNull();
        const list = screen.getByTestId('paramset-dialog').querySelector<HTMLElement>('.hmm-paramset-list')!;
        expect(getComputedStyle(list).overflowY).toBe('visible');
    });

    // a preset's label key is one of the WebUI's labels (uiLabels), not an enum name: the easy form
    // showed "stringtablelogicor" where the expert view said "OR (höherer Pegel hat Priorität)"
    it("names a preset by the WebUI's label, not by its key", async () => {
        await openButton();
        const form = await screen.findByTestId('paramset-easy-form');
        const select = (await waitFor(() => simpleField('param:EVENT_DELAY', form))).querySelector('select')!;
        const labels = [...select.options].map((option) => option.textContent.trim());
        expect(labels).toEqual(['5s', '30s', 'nicht benutzt', 'Wert eingeben']);
    });

    it('writes a preset as unit and value', async () => {
        await openButton();
        const form = await screen.findByTestId('paramset-easy-form');
        const select = await waitFor(() => timeSelect(form));
        await fireEvent.change(select, {target: {value: '0'}});
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-REPEATED_LONG_PRESS_TIMEOUT_VALUE').textContent).toContain('0');
        });
    });

    it('shows every parameter raw with the expert view, the form ones marked', async () => {
        await openButton();
        const form = await screen.findByTestId('paramset-easy-form');
        await waitFor(() => simpleField('param:LED_DISABLE_CHANNELSTATE', form));
        await fireEvent.click(screen.getByTestId('paramset-expert'));
        await waitFor(() => {
            expect(screen.getByTestId('param-PERMANENT_FULL_RX')).toBeTruthy();
        });
        expect(screen.queryByTestId('paramset-easy-form')).toBeNull();
        expect(screen.getByTestId('paramset-easy-legend')).toBeTruthy();
        const marked = (param: string): boolean =>
            screen.getByTestId(`param-${param}`).parentElement?.classList.contains('hmm-paramset-easy-marked') ?? false;
        expect(marked('LED_DISABLE_CHANNELSTATE')).toBe(true);
        expect(marked('REPEATED_LONG_PRESS_TIMEOUT_UNIT')).toBe(true);
        expect(marked('REPEATED_LONG_PRESS_TIMEOUT_VALUE')).toBe(true);
        expect(marked('PERMANENT_FULL_RX')).toBe(false);
    });

    // task 135: without a form, the simple view's generic fallback - the visible parameters with a word in the string
    // table - replaces the list of every parameter; the expert view still has all of them
    it('shows the labelled parameters where the channel type has no form, and every one in the expert view', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId('paramset-MEQ0123456:1-MASTER'));
        const form = await screen.findByTestId('paramset-easy-form');
        await waitFor(() => expect(form.getAttribute('data-source')).toBe('generic'));
        expect(form.querySelector('[data-field="param:LOGGING"]')).toBeTruthy();
        expect(document.querySelectorAll('[data-testid^="param-"]')).toHaveLength(0);
        await expertView();
        expect(screen.getByTestId('param-LOGGING')).toBeTruthy();
    });

    // task 135, decided 2026-12-11: a channel whose simple view is empty but which has parameters opens straight in
    // the expert view; "Keine Parameter einstellbar" is only for a channel with none at all
    it('opens in the expert view where the simple view is empty but the channel has parameters', async () => {
        channelDescription = {UNLABELLED_THING: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 9, DEFAULT: 1}};
        await openButton();
        await waitFor(() => expect(screen.getByTestId('param-UNLABELLED_THING')).toBeTruthy());
        const expert = screen.getByTestId<HTMLInputElement>('paramset-expert');
        expect(expert.checked).toBe(true);
        expect(screen.queryByTestId('paramset-easy-form')).toBeNull();
        // the choice is the user's afterwards: back in the simple view, it says why it is empty
        await fireEvent.click(expert);
        const form = await screen.findByTestId('paramset-easy-form');
        await waitFor(() => expect(form.getAttribute('data-source')).toBe('none'));
        // the WebUI's "Keine Parameter einstellbar" (the demo's string table has no word for it, so its key)
        expect(form.textContent).toContain('NoParamsToSet');
        expect(form.querySelector('[data-field]')).toBeNull();
        expect(screen.queryByTestId('param-UNLABELLED_THING')).toBeNull();
    });
});

/**
 * Task 64: the WebUI picks a MASTER form by the paramset id the interface reports
 * (`getParamsetId`) before the channel type, and some BidCos forms show the channel's own button -
 * its internal key - as a link profile of the channel with itself.
 */
describe('the MASTER form by paramset id (task 64)', () => {
    let transport: MockTransport;
    const CHANNEL = 'MEQ0123456:1';

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) =>
            path === 'data/master-forms.json'
                ? {
                      byParamsetId: {
                          switch_ch_master: {
                              controls: [{kind: 'param', param: 'LOGGING'}],
                              internalKey: {receiverType: 'SWITCH'},
                          },
                      },
                  }
                : demoFile(path),
        );
        transport.respond('paramset.id', (_interfaceName, address) => (address === CHANNEL ? 'switch_ch_master' : ''));
    });

    async function openSwitch(): Promise<void> {
        await mountApp({transport, hash: '#/BidCos-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="MEQ0123456"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(screen.getByTestId(`paramset-${CHANNEL}-MASTER`));
    }

    it("shows the form the paramset id names, and asks for the id with the channel's address", async () => {
        await openSwitch();
        const form = await screen.findByTestId('paramset-easy-form');
        await waitFor(() => expect(form.getAttribute('data-source')).toBe('form'));
        expect(simpleField('param:LOGGING', form)).toBeTruthy();
        expect(form.querySelector('[data-field="param:TRANSMIT_TRY_MAX"]')).toBeNull();
        expect(
            transport.calls.filter((call) => call.method === 'paramset.id').map((call) => call.params),
        ).toContainEqual(['BidCos-RF', CHANNEL]);
    });

    it('opens the internal key as the link of the channel with itself, without a sender part', async () => {
        await openSwitch();
        const button = await screen.findByTestId('paramset-internal-key');
        expect(button.textContent).toContain('Interne Taste');
        await fireEvent.click(button);
        await waitFor(() => {
            expect(
                transport.calls.some(
                    (call) =>
                        call.method === 'paramset.get' && call.params[1] === CHANNEL && call.params[2] === CHANNEL,
                ),
            ).toBe(true);
        });
        expect(screen.queryByTestId('link-sender-toggle')).toBeNull();
    });

    it('keeps the channel type and offers no internal key where the interface has no paramset id', async () => {
        transport.result('paramset.id', '');
        await openSwitch();
        const form = await screen.findByTestId('paramset-easy-form');
        await waitFor(() => expect(form.getAttribute('data-source')).toBe('generic'));
        expect(screen.queryByTestId('paramset-internal-key')).toBeNull();
        // the channel type's view: the labelled parameters of the description, LOGGING among them
        expect(form.querySelector('[data-field="param:LOGGING"]')).toBeTruthy();
    });

    // task 135: HM-LC-Sw1-Pl's form holds the internal key alone; the channel opens in the expert view, and the
    // button stays there - it is not a parameter row
    it('offers the internal key in the expert view a form without parameters opens in', async () => {
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) =>
            path === 'data/master-forms.json'
                ? {byParamsetId: {switch_ch_master: {controls: [], internalKey: {receiverType: 'SWITCH'}}}}
                : demoFile(path),
        );
        // firmware 1.9 describes AES_ACTIVE alone, and the string table has no word for it
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? {AES_ACTIVE: {TYPE: 'BOOL', OPERATIONS: 3, DEFAULT: false}}
                : demoDescription(interfaceName, address, paramset),
        );
        await openSwitch();
        await waitFor(() => expect(screen.getByTestId<HTMLInputElement>('paramset-expert').checked).toBe(true));
        expect(await screen.findByTestId('paramset-internal-key')).toBeTruthy();
        expect(screen.getByTestId('param-AES_ACTIVE')).toBeTruthy();
    });
});

// B-73 (#168): an HmIPW-DRBL4's blind channels. The WebUI's BLIND_VIRTUAL_RECEIVER form takes
// one of three branches by the channel's `channelMode` metadata; the extracted form is the union
// of them, so LOGIC_COMBINATION and POSITION_SAVE_TIME are listed three times and the dialog's
// keyed each threw `each_key_duplicate` ("page devices: https://svelte.dev/e/each_key_duplicate")
// instead of drawing anything. Channel 0 has no such form and was fine.
describe('a MASTER form whose controls repeat (B-73, #168)', () => {
    const CHANNEL = '0001D8A9B7C6D5:1';
    const description: ParamsetDescription = {
        LOGIC_COMBINATION: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['LOGICAL_OR', 'LOGICAL_AND']},
        LOGIC_COMBINATION_2: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['LOGICAL_OR', 'LOGICAL_AND']},
        POSITION_SAVE_TIME: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 25.5, DEFAULT: 0.5},
        PERMANENT_FULL_RX: {TYPE: 'BOOL', OPERATIONS: 3, DEFAULT: true},
    };
    // exactly the extract of OpenCCU 3.89.8's hmip/BLIND_VIRTUAL_RECEIVER.tcl before the fix
    const branch = (blind: boolean) => [
        {
            kind: 'param',
            param: 'LOGIC_COMBINATION',
            option: 'LOGIC_COMBINATION',
            requires: ['LOGIC_COMBINATION'],
            label: blind ? {de: 'Verknüpfungsregel Jalousiesteuerung'} : {de: 'Verknüpfungsregel'},
        },
        ...(blind
            ? [
                  {
                      kind: 'param',
                      param: 'LOGIC_COMBINATION_2',
                      option: 'LOGIC_COMBINATION',
                      requires: ['LOGIC_COMBINATION'],
                      label: {de: 'Verknüpfungsregel Lamellensteuerung'},
                  },
              ]
            : []),
        {
            kind: 'param',
            param: 'POSITION_SAVE_TIME',
            requires: ['POSITION_SAVE_TIME'],
            label: {de: 'Position Übernahmezeit'},
        },
    ];
    const masterMetadata = {
        KEY_TRANSCEIVER: {
            channelType: 'KEY_TRANSCEIVER',
            controls: [...branch(true), ...branch(false), ...branch(true)],
        },
    };
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            if (path === 'data/master-metadata.json') return {...(demoFile(path) as object), ...masterMetadata};
            if (path === 'data/cross-validations.json') {
                return [
                    {
                        id: 'cond_tx_threshold_hi_gte_lo',
                        rule: 'gte',
                        errorKey: 'cross_validation.hi_must_be_gte_lo',
                        paramA: 'COND_TX_THRESHOLD_HI',
                        paramB: 'COND_TX_THRESHOLD_LO',
                    },
                ];
            }
            return demoFile(path);
        });
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? description
                : demoDescription(interfaceName, address, paramset),
        );
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? {LOGIC_COMBINATION: 0, LOGIC_COMBINATION_2: 1, POSITION_SAVE_TIME: 0.5, PERMANENT_FULL_RX: true}
                : demoGet(interfaceName, address, paramset),
        );
    });

    it("draws each control once, with the first branch's label, instead of failing the page", async () => {
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="0001D8A9B7C6D5"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(await screen.findByTestId(`paramset-${CHANNEL}-MASTER`));
        const form = await screen.findByTestId('paramset-easy-form');
        await waitFor(() => simpleField('param:POSITION_SAVE_TIME', form));
        expect(form.querySelectorAll('[data-field="param:LOGIC_COMBINATION"]')).toHaveLength(1);
        expect(form.querySelectorAll('[data-field="param:LOGIC_COMBINATION_2"]')).toHaveLength(1);
        expect(form.querySelectorAll('[data-field="param:POSITION_SAVE_TIME"]')).toHaveLength(1);
        const rule = simpleField('param:LOGIC_COMBINATION', form);
        expect(rule.querySelector('.hdc-label-text')?.textContent).toBe('Verknüpfungsregel Jalousiesteuerung');
        expect(rule.querySelector('.hdc-label-id')?.textContent.trim()).toBe('LOGIC_COMBINATION');
        expect(form.querySelector('[data-field="param:PERMANENT_FULL_RX"]')).toBeNull();
    });
});

// Task 75: the WebUI draws a blind channel's form by the channel's channelMode metadata - the shutter
// way has no slat rule. The dialog reads the metadata once when it opens, and only for a form that
// branches on it.
describe("a MASTER form drawn by the channel's channelMode (task 75)", () => {
    const CHANNEL = '0001D8A9B7C6D5:1';
    const description: ParamsetDescription = {
        LOGIC_COMBINATION: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['LOGICAL_OR', 'LOGICAL_AND']},
        LOGIC_COMBINATION_2: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['LOGICAL_OR', 'LOGICAL_AND']},
        POSITION_SAVE_TIME: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 25.5, DEFAULT: 0.5},
    };
    const logic = (label: string) => ({
        kind: 'param',
        param: 'LOGIC_COMBINATION',
        option: 'LOGIC_COMBINATION',
        requires: ['LOGIC_COMBINATION'],
        label: {de: label},
    });
    const slats = {
        kind: 'param',
        param: 'LOGIC_COMBINATION_2',
        requires: ['LOGIC_COMBINATION'],
        label: {de: 'Lamellen'},
    };
    const save = {kind: 'param', param: 'POSITION_SAVE_TIME', label: {de: 'Position Übernahmezeit'}};
    const blind = [logic('Verknüpfungsregel Jalousiesteuerung'), slats, save];
    const shutter = [logic('Verknüpfungsregel'), save];
    const masterMetadata = {
        KEY_TRANSCEIVER: {
            channelType: 'KEY_TRANSCEIVER',
            controls: blind,
            branches: [
                {when: [{channelMode: 'blind'}], controls: blind},
                {when: [{channelMode: 'blind', not: true}, {channelMode: 'shutter'}], controls: shutter},
                {
                    when: [
                        {channelMode: 'blind', not: true},
                        {channelMode: 'shutter', not: true},
                    ],
                    controls: blind,
                },
            ],
        },
    };
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            if (path === 'data/master-metadata.json') return {...(demoFile(path) as object), ...masterMetadata};
            if (path === 'data/cross-validations.json') {
                return [
                    {
                        id: 'cond_tx_threshold_hi_gte_lo',
                        rule: 'gte',
                        errorKey: 'cross_validation.hi_must_be_gte_lo',
                        paramA: 'COND_TX_THRESHOLD_HI',
                        paramB: 'COND_TX_THRESHOLD_LO',
                    },
                ];
            }
            return demoFile(path);
        });
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? description
                : demoDescription(interfaceName, address, paramset),
        );
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? {LOGIC_COMBINATION: 0, LOGIC_COMBINATION_2: 1, POSITION_SAVE_TIME: 0.5}
                : demoGet(interfaceName, address, paramset),
        );
    });

    async function openMaster(address: string): Promise<HTMLElement> {
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        const parent = document.querySelector<HTMLElement>(`[data-row-id="${address.split(':')[0]}"]`)!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(await screen.findByTestId(`paramset-${address}-MASTER`));
        return screen.findByTestId('paramset-easy-form');
    }

    it('draws the shutter way for a channel set to shutter: no slat rule', async () => {
        transport.respond('channel.mode', () => 'shutter');
        const form = await openMaster(CHANNEL);
        await waitFor(() => simpleField('param:LOGIC_COMBINATION', form));
        expect(form.querySelector('[data-field="param:LOGIC_COMBINATION_2"]')).toBeNull();
        const rule = simpleField('param:LOGIC_COMBINATION', form);
        expect(rule.querySelector('.hdc-label-text')?.textContent).toBe('Verknüpfungsregel');
        expect(rule.querySelector('.hdc-label-id')?.textContent.trim()).toBe('LOGIC_COMBINATION');
        expect(transport.calls.filter((call) => call.method === 'channel.mode').map((call) => call.params)).toEqual([
            ['HmIP-RF', CHANNEL],
        ]);
    });

    it('draws the blind way for a blind channel, and for one whose mode is not set yet', async () => {
        transport.respond('channel.mode', () => 'blind');
        let form = await openMaster(CHANNEL);
        await waitFor(() => simpleField('param:LOGIC_COMBINATION_2', form));
        expect(simpleField('param:LOGIC_COMBINATION', form).querySelector('label')?.textContent).toContain(
            'Verknüpfungsregel Jalousiesteuerung',
        );
        cleanup();

        transport.respond('channel.mode', () => '');
        form = await openMaster(CHANNEL);
        await waitFor(() => simpleField('param:LOGIC_COMBINATION_2', form));
    });

    it('reads the metadata once per opened dialog, however often the view is recomputed', async () => {
        transport.respond('channel.mode', () => 'shutter');
        const form = await openMaster(CHANNEL);
        const field = (await waitFor(() => simpleField('param:POSITION_SAVE_TIME', form))).querySelector('input')!;
        await fireEvent.change(field, {target: {value: '1.5'}});
        await fireEvent.change(field, {target: {value: '2'}});
        await waitFor(() => expect(field.value).toBe('2'));
        expect(transport.calls.filter((call) => call.method === 'channel.mode')).toHaveLength(1);
    });
});

/**
 * Task 110: a power meter's switching thresholds are stored in hundredths of a watt. The CCU's
 * WebUI shows them in watts, capped at what the device can switch, and writes `round(W * 100)`.
 */
describe("a power meter's thresholds in watts (task 110)", () => {
    // the demo's HmIP-BSM (1150 W); its channel 4 stands in for the COND_SWITCH_TRANSMITTER channel
    const CHANNEL = '000A1B2C3D4E5F:4';
    const description: ParamsetDescription = {
        COND_TX_THRESHOLD_LO: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 16_777_215, DEFAULT: 1000},
        COND_TX_THRESHOLD_HI: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 16_777_215, DEFAULT: 10_000},
        COND_TX_FALLING: {TYPE: 'BOOL', OPERATIONS: 3, DEFAULT: false},
    };
    const masterMetadata = {
        SWITCH_VIRTUAL_RECEIVER: {
            channelType: 'SWITCH_VIRTUAL_RECEIVER',
            controls: [
                {kind: 'param', param: 'COND_TX_THRESHOLD_LO', label: {de: 'Untere Schwelle'}},
                {kind: 'param', param: 'COND_TX_THRESHOLD_HI', label: {de: 'Obere Schwelle'}},
            ],
        },
    };
    let transport: MockTransport;

    async function openChannel(): Promise<void> {
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="000A1B2C3D4E5F"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(await screen.findByTestId(`paramset-${CHANNEL}-MASTER`));
        await waitFor(() => simpleField('param:COND_TX_THRESHOLD_HI'));
    }

    /** Task 135: the field of homematic-device-config's form in the simple view, the raw row in the expert view. */
    function input(param: string): HTMLInputElement {
        const row = document.querySelector<HTMLElement>(`[data-testid="param-${param}"]`);
        return row === null
            ? simpleField(`param:${param}`).querySelector('input')!
            : within(row).getByRole<HTMLInputElement>('spinbutton');
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            if (path === 'data/master-metadata.json') return {...(demoFile(path) as object), ...masterMetadata};
            if (path === 'data/cross-validations.json') {
                return [
                    {
                        id: 'cond_tx_threshold_hi_gte_lo',
                        rule: 'gte',
                        errorKey: 'cross_validation.hi_must_be_gte_lo',
                        paramA: 'COND_TX_THRESHOLD_HI',
                        paramB: 'COND_TX_THRESHOLD_LO',
                    },
                ];
            }
            return demoFile(path);
        });
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? description
                : demoDescription(interfaceName, address, paramset),
        );
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? {COND_TX_THRESHOLD_LO: 5000, COND_TX_THRESHOLD_HI: 12_345, COND_TX_FALLING: false}
                : demoGet(interfaceName, address, paramset),
        );
    });

    it("shows them in W with two decimals and the device's maximum", async () => {
        await openChannel();
        await waitFor(() => {
            expect(input('COND_TX_THRESHOLD_HI').value).toBe('123.45');
        });
        expect(input('COND_TX_THRESHOLD_LO').value).toBe('50');
        expect(input('COND_TX_THRESHOLD_HI').max).toBe('1150');
        expect(input('COND_TX_THRESHOLD_HI').step).toBe('0.01');
        expect(simpleField('param:COND_TX_THRESHOLD_HI').querySelector('.hdc-unit')?.textContent).toBe('W');
    });

    it('writes the watts typed as hundredths, rounded rather than truncated', async () => {
        await openChannel();
        await fireEvent.change(input('COND_TX_THRESHOLD_LO'), {target: {value: '12.34'}});
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        await screen.findByTestId('write-preview');
        await fireEvent.click(screen.getByTestId('write-confirm'));
        await waitFor(() => {
            expect(transport.lastCall('paramset.put')).toEqual([
                'HmIP-RF',
                [CHANNEL],
                'MASTER',
                {COND_TX_THRESHOLD_LO: 1234},
                undefined,
            ]);
        });
    });

    it('warns while the upper threshold is below the lower one', async () => {
        await openChannel();
        expect(screen.queryByTestId('paramset-warnings')).toBeNull();
        await fireEvent.change(input('COND_TX_THRESHOLD_HI'), {target: {value: '40'}});
        await waitFor(() => {
            expect(screen.getByTestId('paramset-warnings').textContent).toContain('COND_TX_THRESHOLD_HI');
        });
    });

    it('shows the stored hundredths in the expert view', async () => {
        await openChannel();
        await screen.findByTestId('paramset-easy-form');
        expect(input('COND_TX_THRESHOLD_HI').value).toBe('123.45');
        await fireEvent.click(screen.getByTestId('paramset-expert'));
        await waitFor(() => {
            expect(input('COND_TX_THRESHOLD_HI').value).toBe('12345');
        });
        expect(screen.getByTestId('param-COND_TX_THRESHOLD_HI').querySelector('.hmm-param-unit')).toBeNull();
    });
});

/**
 * Task 118: the CCU locks a channel's mode while the channel has links. The Homematic Manager
 * leaves it editable and warns, in the dialog and in the write preview.
 */
describe("a channel's mode changed while it has links (task 118)", () => {
    const CHANNEL = '000A1B2C3D4E5F:1';
    const description: ParamsetDescription = {
        CHANNEL_OPERATION_MODE: {
            TYPE: 'ENUM',
            OPERATIONS: 3,
            MIN: 0,
            MAX: 2,
            DEFAULT: 0,
            VALUE_LIST: ['KEY_BEHAVIOR', 'SWITCH_BEHAVIOR', 'BINARY_BEHAVIOR'],
        },
        LONG_PRESS_TIME: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 25.5, DEFAULT: 0.4},
    };
    let transport: MockTransport;
    let peers: string[];

    async function openChannel(): Promise<void> {
        await mountApp({transport, hash: '#/HmIP-RF/devices'});
        const parent = document.querySelector<HTMLElement>('[data-row-id="000A1B2C3D4E5F"]')!;
        await fireEvent.click(within(parent).getByRole('button', {name: expandRowName()}));
        await fireEvent.click(await screen.findByTestId(`paramset-${CHANNEL}-MASTER`));
        await expertView();
        await screen.findByTestId('param-CHANNEL_OPERATION_MODE');
        await waitFor(() => {
            expect(transport.lastCall('links.peers')).toEqual(['HmIP-RF', CHANNEL]);
        });
    }

    function mode(): HTMLSelectElement {
        return within(screen.getByTestId('param-CHANNEL_OPERATION_MODE')).getByRole<HTMLSelectElement>('combobox');
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        peers = ['0011D3C9A1B2C3:1'];
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? description
                : demoDescription(interfaceName, address, paramset),
        );
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === CHANNEL && paramset === 'MASTER'
                ? {CHANNEL_OPERATION_MODE: 0, LONG_PRESS_TIME: 0.4}
                : demoGet(interfaceName, address, paramset),
        );
        transport.respond('links.peers', () => peers);
    });

    it('warns when the mode is changed, and only then', async () => {
        await openChannel();
        expect(screen.queryByTestId('paramset-warnings')).toBeNull();
        await fireEvent.change(mode(), {target: {value: '1'}});
        await waitFor(() => {
            expect(screen.getByTestId('paramset-warnings').textContent).toContain(
                'CHANNEL_OPERATION_MODE: Der Kanal hat eine Direktverknüpfung.',
            );
        });
        await fireEvent.change(mode(), {target: {value: '0'}});
        await waitFor(() => {
            expect(screen.queryByTestId('paramset-warnings')).toBeNull();
        });
    });

    it('carries the warning into the write preview, and still writes the mode', async () => {
        await openChannel();
        await fireEvent.change(mode(), {target: {value: '2'}});
        await fireEvent.click(screen.getByTestId('paramset-preview'));
        expect((await screen.findByTestId('preview-warnings')).textContent).toContain('CHANNEL_OPERATION_MODE');
        await fireEvent.click(screen.getByTestId('write-confirm'));
        await waitFor(() => {
            expect(transport.lastCall('paramset.put')).toEqual([
                'HmIP-RF',
                [CHANNEL],
                'MASTER',
                {CHANNEL_OPERATION_MODE: 2},
                undefined,
            ]);
        });
    });

    it('says nothing for a channel without links', async () => {
        peers = [];
        await openChannel();
        await fireEvent.change(mode(), {target: {value: '1'}});
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(screen.queryByTestId('paramset-warnings')).toBeNull();
    });
});
