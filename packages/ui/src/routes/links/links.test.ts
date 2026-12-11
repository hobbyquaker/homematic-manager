import {EasyModeEngine, MemoryDataSource} from '@homematic-manager/core';
import type {LinkProfile, ParamsetDescription, ReceiverProfiles, WriteResult} from '@homematic-manager/core';
import {fireEvent, screen, waitFor, within} from '@testing-library/svelte';
import {beforeEach, describe, expect, it} from 'vitest';

import {MockTransport} from '../../lib/transport/MockTransport.js';
import {linkFields, profileDescription, profileLabel} from '../../lib/util/linkForm.js';
import {mountApp} from '../../testHarness.js';
import hmipBlindLinkRaw from '../../../../core/test/fixtures/hmip-blind-link.json?raw';
import hmipSwitchLinksRaw from '../../../../core/test/fixtures/hmip-switch-links.json?raw';
import shutterVirtualReceiverRaw from 'homematic-device-config/data/profiles/SHUTTER_VIRTUAL_RECEIVER.json?raw';
import switchVirtualReceiverRaw from 'homematic-device-config/data/profiles/SWITCH_VIRTUAL_RECEIVER.json?raw';
import timeSelectorsRaw from 'homematic-device-config/data/easymode-time-selectors.json?raw';
import dimmerProfilesRaw from 'homematic-device-config/data/profiles/DIMMER.json?raw';
import hmwDimmerProfilesRaw from 'homematic-device-config/data/profiles/HMW_DIMMER.json?raw';

/** The link dialog's profile cards: the profile it shows, the ids and labels it offers, a click on one. */
const profileValue = (): string | null => screen.queryByTestId('link-profile')?.getAttribute('data-value') ?? null;
const profileCards = (): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>(
        '[data-testid="link-profile"] [data-profile]:not([data-profile="custom"])',
    ),
];
const profileIds = (): string[] => profileCards().map((card) => card.dataset['profile'] ?? '');
const profileLabels = (): string[] =>
    profileCards().map((card) => card.querySelector('.hdc-card-label')?.textContent.trim() ?? '');
const checkedProfileLabel = (): string | undefined =>
    profileCards()
        .find((card) => card.getAttribute('aria-checked') === 'true')
        ?.querySelector('.hdc-card-label')
        ?.textContent.trim();
async function chooseProfile(id: string): Promise<void> {
    await fireEvent.click(document.querySelector(`[data-testid="link-profile"] [data-profile="${id}"]`)!);
}
/** A field of the link's easy form by its id (`param:SHORT_ON_LEVEL`, `time:SHORT_ON`), and its select. */
const easyField = (id: string): HTMLElement | null =>
    document.querySelector<HTMLElement>(`[data-testid="link-easy-form"] [data-field="${id}"]`);
const easySelect = (id: string): HTMLSelectElement => {
    const select = easyField(id)?.querySelector('select');
    if (!select) throw new Error(`no select in ${id}`);
    return select;
};
/** The field's free input, when it shows (it keeps its place hidden otherwise). */
const freeInput = (id: string): HTMLInputElement | null =>
    easyField(id)?.querySelector<HTMLInputElement>('input:not([disabled])') ?? null;
const selectedText = (select: HTMLSelectElement): string | undefined => select.selectedOptions[0]?.textContent.trim();

const description: ParamsetDescription = {
    SHORT_ON_TIME: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 8590, UNIT: 's', TAB_ORDER: 3},
    SHORT_ON_LEVEL: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 1, UNIT: '100%', TAB_ORDER: 2},
    SHORT_ACTION_TYPE: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['INACTIVE', 'JUMP_TO_TARGET'], TAB_ORDER: 1},
    UI_HINT: {TYPE: 'STRING', OPERATIONS: 3},
    UI_TEMPLATE: {TYPE: 'STRING', OPERATIONS: 3},
};

const profile: LinkProfile = {
    id: 2,
    key: 'staircase',
    name: {de: 'Treppenhauslicht', en: 'Staircase light'},
    description: {de: 'Schaltet für eine Zeit ein', en: 'Switches on for a while'},
    params: {
        SHORT_ACTION_TYPE: {kind: 'fixed', value: 1},
        SHORT_ON_LEVEL: {kind: 'list', values: [0.5, 1]},
        SHORT_ON_TIME: {kind: 'range', min: 0, max: 8590, default: 60},
    },
};

describe('linkFields', () => {
    it('never offers the CCU bookkeeping parameters as editable rows', () => {
        const names = linkFields(description).map((field) => field.name);
        expect(names).not.toContain('UI_HINT');
        expect(names).not.toContain('UI_TEMPLATE');
    });

    it('follows the senderMetadata order in easy mode and TAB_ORDER in expert view', () => {
        const metadata = {parameterOrder: ['SHORT_ON_TIME', 'SHORT_ACTION_TYPE']};
        expect(linkFields(description, {metadata}).map((field) => field.name)).toEqual([
            'SHORT_ON_TIME',
            'SHORT_ACTION_TYPE',
            'SHORT_ON_LEVEL',
        ]);
        expect(linkFields(description, {metadata, expert: true}).map((field) => field.name)).toEqual([
            'SHORT_ACTION_TYPE',
            'SHORT_ON_LEVEL',
            'SHORT_ON_TIME',
        ]);
    });

    it('shows the sender’s full option list and greys out only what the profile fixes', () => {
        const fields = linkFields(description, {profile});
        const byName = new Map(fields.map((field) => [field.name, field]));

        // Every parameter is still on screen - 2.x hid what the profile did not mention.
        expect(fields).toHaveLength(3);
        expect(byName.get('SHORT_ACTION_TYPE')?.fixedByProfile).toBe(true);
        expect(byName.get('SHORT_ON_LEVEL')?.fixedByProfile).toBe(false);
        expect(byName.get('SHORT_ON_LEVEL')?.allowed).toEqual([0.5, 1]);
        expect(byName.get('SHORT_ON_TIME')?.range).toEqual({min: 0, max: 8590});
    });

    it('greys nothing out in the expert view - that is what profile 0 means', () => {
        expect(linkFields(description, {profile, expert: true}).every((field) => !field.fixedByProfile)).toBe(true);
    });

    it('attaches the option preset the metadata names', () => {
        const fields = linkFields(description, {
            metadata: {optionPresets: {SHORT_ON_TIME: 'duration'}},
            presets: {duration: {id: 'duration', allowCustom: true, presets: [{template: '5s', value: 5}]}},
        });
        expect(fields.find((field) => field.name === 'SHORT_ON_TIME')?.preset?.id).toBe('duration');
    });

    it('picks the profile label of the language, falling back to en and de', () => {
        expect(profileLabel(profile, 'de')).toBe('Treppenhauslicht');
        expect(profileLabel(profile, 'tr')).toBe('Staircase light');
        expect(profileDescription(profile, 'en')).toBe('Switches on for a while');
        expect(profileLabel({...profile, name: {}}, 'de')).toBe('staircase');
        expect(profileDescription({...profile, description: {}}, 'de')).toBe('');
    });
});

describe('the links grid', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    it('shows the 2.7 link columns and both device images', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        const labels = screen.getAllByRole('columnheader').map((header) => header.textContent.trim());
        expect(labels).toEqual([
            '',
            'Sender Name',
            'SENDER',
            'TYPE',
            '',
            'Empfänger Name',
            'RECEIVER',
            'TYPE',
            'FLAGS',
            'NAME',
            'DESCRIPTION',
        ]);
        const row = document.querySelector('[data-row-id="JEQ0234567:1->MEQ0123456:1"]');
        expect(row?.textContent).toContain('Taster Flur:1');
        expect(row?.textContent).toContain('Licht Küche:1');
    });

    it('marks a defective link and counts them in the toolbar (#79)', async () => {
        transport.respond('links.list', () => [
            {SENDER: 'A:1', RECEIVER: 'B:1', NAME: 'broken', FLAGS: 1},
            {SENDER: 'A:2', RECEIVER: 'B:1', NAME: 'fine', FLAGS: 0},
        ]);
        await mountApp({transport, hash: '#/BidCos-RF/links'});

        await waitFor(() => {
            expect(screen.getByTestId('links-defective')).toBeTruthy();
        });
        expect(screen.getByTestId('links-defective').textContent).toContain('1');
        const broken = within(document.querySelector<HTMLElement>('[data-row-id="A:1->B:1"]')!).getByRole('img');
        expect(broken.getAttribute('title')).toContain('SENDER_BROKEN');
        // B-35 (#157): the FLAGS column is resizable like any text column, and the mark fits its designed width
        expect(screen.getByTestId('links-table-resize-FLAGS')).toBeTruthy();
        const cell = broken.closest<HTMLElement>('.hmm-td')!;
        expect(cell.classList.contains('hmm-td-fixed')).toBe(false);
        expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth);
    });

    it('does not mark a device-internal link although rfd flags it, and keeps the mark on a missing peer (B-86)', async () => {
        transport.respond('links.list', () => [
            // rfd's answer for a device's own button on its relay, and a dimmer's real and virtual channels
            {SENDER: 'KEQ0000302:1', RECEIVER: 'KEQ0000302:1', FLAGS: 1},
            {SENDER: 'JEQ0000301:1', RECEIVER: 'JEQ0000301:2', FLAGS: 1},
            {SENDER: 'JEQ0000301:2', RECEIVER: 'JEQ0000301:1', FLAGS: 1},
            // a sender that is no device here, and a receiver that is none
            {SENDER: '@1A2B3C:14', RECEIVER: 'GEQ0000308:1', FLAGS: 1},
            {SENDER: 'BidCoS-RF:12', RECEIVER: '@4D5E6F:1', FLAGS: 2},
        ]);
        await mountApp({transport, hash: '#/BidCos-RF/links'});

        await waitFor(() => {
            expect(screen.getByTestId('links-defective')).toBeTruthy();
        });
        expect(screen.getByTestId('links-defective').textContent).toContain('2');
        for (const id of ['KEQ0000302:1->KEQ0000302:1', 'JEQ0000301:1->JEQ0000301:2', 'JEQ0000301:2->JEQ0000301:1']) {
            const row = document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)!;
            expect(row).toBeTruthy();
            expect(row.querySelector('.hmm-link-broken')).toBeNull();
        }
        const sender = document.querySelector<HTMLElement>('[data-row-id="@1A2B3C:14->GEQ0000308:1"] .hmm-link-broken');
        expect(sender?.getAttribute('title')).toBe('SENDER_BROKEN');
        const receiver = document.querySelector<HTMLElement>(
            '[data-row-id="BidCoS-RF:12->@4D5E6F:1"] .hmm-link-broken',
        );
        expect(receiver?.getAttribute('title')).toBe('RECEIVER_BROKEN');
    });

    it('hides the two play buttons on an interface without activateLinkParamset', async () => {
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBeGreaterThan(0);
        });
        expect(screen.queryByTestId('links-play-short')).toBeNull();
    });

    it('activates a link short and long from the toolbar (BidCos-RF only)', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(document.querySelector('[data-row-id="JEQ0234567:1->MEQ0123456:1"]')!);

        await fireEvent.click(screen.getByTestId('links-play-short'));
        expect(transport.lastCall('links.activate')).toEqual(['BidCos-RF', 'MEQ0123456:1', 'JEQ0234567:1', false]);

        await fireEvent.click(screen.getByTestId('links-play-long'));
        expect(transport.lastCall('links.activate')).toEqual(['BidCos-RF', 'MEQ0123456:1', 'JEQ0234567:1', true]);
    });

    it('opens the create-link dialog from the captioned "Add link" button (task 33)', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        const button = screen.getByRole('button', {name: 'Verknüpfung anlegen'});
        expect(button.getAttribute('data-testid')).toBe('links-add');
        expect(button.classList.contains('hmm-primary-button')).toBe(true);

        await waitFor(() => {
            expect(screen.getByTestId('links-add-caption').textContent).toBe('Verknüpfung anlegen');
            expect(screen.getByTestId<HTMLButtonElement>('links-add').disabled).toBe(false);
        });
        await fireEvent.click(button);
        await waitFor(() => {
            expect(screen.getByTestId('add-link-dialog').hasAttribute('open')).toBe(true);
        });
    });

    it('disables "Add link" and says why where no channel can send (task 33)', async () => {
        transport.result('devices.list', []);
        const {stores} = await mountApp({transport, hash: '#/BidCos-RF/links'});
        await waitFor(() => {
            expect(stores.devices.index('BidCos-RF')).toBeDefined();
        });

        await waitFor(() => {
            expect(screen.getByTestId<HTMLButtonElement>('links-add').disabled).toBe(true);
        });
        expect(screen.getByTestId('links-add-tooltip').getAttribute('data-tooltip')).toBe(
            'Verknüpfung anlegen — Kein Kanal dieser Schnittstelle kann Sender einer Verknüpfung sein',
        );
    });
});

describe('the add-link dialog', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    it('offers only channels that can send, and only receivers the role matrix allows', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));

        const senders = screen.getByTestId('add-link-senders');
        await fireEvent.click(within(senders).getByRole('button'));
        const senderValues = within(senders)
            .getAllByRole('option')
            .map((option) => option.textContent);
        // MEQ0123456:1 ("Licht Küche:1") is a SWITCH receiver with no LINK_SOURCE_ROLES: not a sender.
        expect(senderValues.join('|')).not.toContain('Licht Küche:1');
        expect(senderValues.join('|')).toContain('Taster Flur:1');

        await fireEvent.click(within(senders).getAllByRole('option')[0]!);

        const receivers = screen.getByTestId('add-link-receivers');
        await fireEvent.click(within(receivers).getByRole('button'));
        const receiverValues = within(receivers)
            .getAllByRole('option')
            .map((option) => option.textContent)
            .join('|');
        // The BidCoS-RF virtual keys share the SWITCH role with the dimmer and the switch actuator.
        expect(receiverValues).toContain('Licht Küche:1');
        expect(receiverValues).toContain('Dimmer Wohnzimmer:1');
    });

    /**
     * Task 31: an entry is the channel name, the device name after it and `index: TYPE` under it.
     * The address is not printed any more - it is what the filter still finds.
     */
    it('lists channel name, device name and index: TYPE, and finds a channel by its address', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));

        const senders = screen.getByTestId('add-link-senders');
        await fireEvent.click(within(senders).getByRole('button'));
        await fireEvent.input(within(senders).getByLabelText('Filter'), {target: {value: 'jeq0234567:1'}});
        const [entry, ...rest] = within(senders).getAllByRole('option');
        expect(rest).toHaveLength(0);
        expect(entry!.classList.contains('hmm-multiselect-two-lines')).toBe(true);
        expect(entry!.querySelector('.hmm-multiselect-label')?.textContent).toBe('Taster Flur:1');
        expect(entry!.querySelector('.hmm-multiselect-hint')?.textContent).toBe('Taster Flur');
        expect(entry!.querySelector('.hmm-multiselect-description')?.textContent).toMatch(/^1: [A-Z_]+$/);
        expect(entry!.textContent).not.toContain('JEQ0234567');

        // part of a device name and part of a type find it as well
        await fireEvent.input(within(senders).getByLabelText('Filter'), {target: {value: 'taster flur'}});
        expect(within(senders).getAllByRole('option').length).toBeGreaterThanOrEqual(2);
    });

    it('creates one link per sender/receiver combination and reloads the grid', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));

        const senders = screen.getByTestId('add-link-senders');
        await fireEvent.click(within(senders).getByRole('button'));
        await fireEvent.click(within(senders).getAllByRole('option')[0]!);
        await fireEvent.click(within(senders).getAllByRole('option')[1]!);

        const receivers = screen.getByTestId('add-link-receivers');
        await fireEvent.click(within(receivers).getByRole('button'));
        await fireEvent.click(within(receivers).getAllByRole('option')[0]!);

        await fireEvent.click(screen.getByTestId('add-link-create'));

        await waitFor(() => {
            expect(transport.countOf('links.add')).toBe(2);
        });
    });

    it('gives every pair its own name and description (#87)', async () => {
        // 2.7 had one name field for the whole dialog: one switch against two actuators produced
        // two links with the same name, and telling them apart meant opening each one afterwards.
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));

        const senders = screen.getByTestId('add-link-senders');
        await fireEvent.click(within(senders).getByRole('button'));
        await fireEvent.click(within(senders).getAllByRole('option')[0]!);

        const receivers = screen.getByTestId('add-link-receivers');
        await fireEvent.click(within(receivers).getByRole('button'));
        const first = within(receivers).getAllByRole('option')[0]!;
        const second = within(receivers).getAllByRole('option')[1]!;
        await fireEvent.click(first);
        await fireEvent.click(second);

        const rows = await screen.findByTestId('add-link-pairs');
        const inputs = within(rows).getAllByRole('textbox');
        // one row per pair, four inputs each pair: name and description
        expect(inputs).toHaveLength(4);

        await fireEvent.input(screen.getByTestId('add-link-name-all'), {target: {value: 'Hallway'}});
        await fireEvent.input(inputs[2] as HTMLInputElement, {target: {value: 'Second blind'}});

        await fireEvent.click(screen.getByTestId('add-link-create'));
        await waitFor(() => {
            expect(transport.countOf('links.add')).toBe(2);
        });
        const calls = transport.calls.filter((call) => call.method === 'links.add').map((call) => call.params);
        // the shared box fills the row that was left empty, the row that was typed into wins
        expect(calls[0]?.[3]).toBe('Hallway');
        expect(calls[1]?.[3]).toBe('Second blind');
    });

    it('offers no pair table for a single link, where one name is the whole story', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));
        const senders = screen.getByTestId('add-link-senders');
        await fireEvent.click(within(senders).getByRole('button'));
        await fireEvent.click(within(senders).getAllByRole('option')[0]!);
        const receivers = screen.getByTestId('add-link-receivers');
        await fireEvent.click(within(receivers).getByRole('button'));
        await fireEvent.click(within(receivers).getAllByRole('option')[0]!);

        expect(screen.queryByTestId('add-link-pairs')).toBeNull();
        await fireEvent.input(screen.getByTestId('add-link-name-all'), {target: {value: 'Kitchen'}});
        await fireEvent.click(screen.getByTestId('add-link-create'));
        await waitFor(() => {
            expect(transport.lastCall('links.add')?.[3]).toBe('Kitchen');
        });
    });

    it('says so when the chosen sender has no possible receiver', async () => {
        transport.respond('devices.list', () => [
            {ADDRESS: 'A', TYPE: 'HM-X', PARENT: '', CHILDREN: ['A:1']},
            {ADDRESS: 'A:1', TYPE: 'KEY', PARENT: 'A', LINK_SOURCE_ROLES: 'NOBODY_HAS_THIS'},
        ]);
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));

        const senders = screen.getByTestId('add-link-senders');
        await fireEvent.click(within(senders).getByRole('button'));
        await fireEvent.click(within(senders).getAllByRole('option')[0]!);

        await waitFor(() => {
            expect(screen.getByTestId('add-link-none')).toBeTruthy();
        });
        expect(screen.getByTestId<HTMLButtonElement>('add-link-create').disabled).toBe(true);
    });
});

describe("the add-link dialog offers the CCU's choice of channels (task 112)", () => {
    let transport: MockTransport;

    const channel = (
        address: string,
        parentType: string,
        type: string,
        direction: 1 | 2,
        extra: Record<string, unknown> = {},
    ): Record<string, unknown> => ({
        ADDRESS: address,
        TYPE: type,
        PARENT: address.split(':')[0],
        PARENT_TYPE: parentType,
        INDEX: Number(address.split(':')[1]),
        FLAGS: 1,
        DIRECTION: direction,
        ...(direction === 1 ? {LINK_SOURCE_ROLES: 'REMOTE_CONTROL'} : {LINK_TARGET_ROLES: 'REMOTE_CONTROL'}),
        ...extra,
    });

    /** A wall switch, a dimmer plug (own key, three virtual channels) and an RGBW controller. */
    const DEVICES = [
        {ADDRESS: 'WRC', TYPE: 'HmIP-WRC2', PARENT: '', FLAGS: 1},
        channel('WRC:1', 'HmIP-WRC2', 'KEY_TRANSCEIVER', 1),
        {ADDRESS: 'PDT', TYPE: 'HmIP-PDT', PARENT: '', FLAGS: 1},
        channel('PDT:1', 'HmIP-PDT', 'KEY_TRANSCEIVER', 1),
        channel('PDT:3', 'HmIP-PDT', 'DIMMER_VIRTUAL_RECEIVER', 2),
        channel('PDT:4', 'HmIP-PDT', 'DIMMER_VIRTUAL_RECEIVER', 2),
        channel('PDT:5', 'HmIP-PDT', 'DIMMER_VIRTUAL_RECEIVER', 2),
        {ADDRESS: 'RGB', TYPE: 'HmIP-RGBW', PARENT: '', FLAGS: 1},
        {ADDRESS: 'RGB:0', TYPE: 'MAINTENANCE', PARENT: 'RGB', PARENT_TYPE: 'HmIP-RGBW', INDEX: 0, FLAGS: 1},
        channel('RGB:1', 'HmIP-RGBW', 'UNIVERSAL_LIGHT_RECEIVER', 2),
        channel('RGB:2', 'HmIP-RGBW', 'UNIVERSAL_LIGHT_RECEIVER', 2),
        channel('RGB:3', 'HmIP-RGBW', 'UNIVERSAL_LIGHT_RECEIVER', 2),
        channel('RGB:4', 'HmIP-RGBW', 'UNIVERSAL_LIGHT_RECEIVER', 2),
    ];

    /** What a list of the dialog offers, as channel addresses. */
    async function offered(testId: string): Promise<string[]> {
        const list = screen.getByTestId(testId);
        if (within(list).queryAllByRole('option').length === 0) {
            await fireEvent.click(within(list).getByRole('button'));
        }
        return within(list)
            .queryAllByRole('option')
            .map((option) => /[A-Z]+:\d+/.exec(option.textContent)?.[0] ?? option.textContent);
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        transport.respond('devices.list', (interfaceName) => (interfaceName === 'HmIP-RF' ? DEVICES : []) as never);
        const read = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            // the controller runs as tunable white: two lights, on channels 1 and 2
            address === 'RGB:0' && paramset === 'MASTER'
                ? {DEVICE_OPERATION_MODE: 2}
                : read(interfaceName, address, paramset),
        );
    });

    it('leaves out the own key of a plug, the second and third virtual channel, and what the mode does not use', async () => {
        await mountApp({transport, hash: '#/HmIP-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));
        expect(screen.getByTestId<HTMLInputElement>('add-link-show-all').checked).toBe(false);

        expect(await offered('add-link-senders')).toEqual(['WRC:1']);
        await fireEvent.click(within(screen.getByTestId('add-link-senders')).getAllByRole('option')[0]!);
        await waitFor(async () => {
            expect(await offered('add-link-receivers')).toEqual(['PDT:3', 'RGB:1', 'RGB:2']);
        });
        // the dimmer plug's key, its channels 4 and 5, the controller's channels 3 and 4
        expect(screen.getByTestId('add-link-hidden-count').textContent).toBe(
            '5 Kanäle sind ausgeblendet, wie in der CCU',
        );
        expect(transport.calls.filter((call) => call.method === 'paramset.get').map((call) => call.params[1])).toEqual([
            'RGB:0',
        ]);
    });

    it('shows every channel the roles allow with "Show all channels", and remembers that', async () => {
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));
        await fireEvent.click(screen.getByTestId('add-link-show-all'));
        expect(stores.app.linkShowAllChannels).toBe(true);

        expect(await offered('add-link-senders')).toEqual(['PDT:1', 'WRC:1']);
        await fireEvent.click(within(screen.getByTestId('add-link-senders')).getAllByRole('option')[1]!);
        expect(await offered('add-link-receivers')).toEqual([
            'PDT:3',
            'PDT:4',
            'PDT:5',
            'RGB:1',
            'RGB:2',
            'RGB:3',
            'RGB:4',
        ]);
        expect(screen.getByTestId('add-link-hidden-count').textContent).toBe(
            'Auch die Kanäle, die die CCU für eine Verknüpfung nicht anbietet',
        );

        // back to the CCU's choice: what is chosen stays in its list, the rest goes
        await fireEvent.click(within(screen.getByTestId('add-link-receivers')).getAllByRole('option')[1]!);
        await fireEvent.click(screen.getByTestId('add-link-show-all'));
        await waitFor(async () => {
            expect(await offered('add-link-receivers')).toEqual(['PDT:3', 'PDT:4', 'RGB:1', 'RGB:2']);
        });
    });

    it('hides nothing by a mode it could not read, and raises no notice for it', async () => {
        transport.respond('paramset.get', () => {
            throw new Error('unreachable');
        });
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await fireEvent.click(screen.getByTestId('links-add'));
        await fireEvent.click(within(screen.getByTestId('add-link-senders')).getByRole('button'));
        await fireEvent.click(within(screen.getByTestId('add-link-senders')).getAllByRole('option')[0]!);
        await waitFor(async () => {
            expect(await offered('add-link-receivers')).toEqual(['PDT:3', 'RGB:1', 'RGB:2', 'RGB:3', 'RGB:4']);
        });
        expect(stores.notices.items).toEqual([]);
    });
});

describe('removing links', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    it('removes the whole selection in one dialog (#80)', async () => {
        await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(document.querySelector('[data-row-id="JEQ0234567:1->MEQ0123456:1"]')!);
        await fireEvent.click(document.querySelector('[data-row-id="JEQ0234567:2->GEQ0567890:1"]')!, {ctrlKey: true});
        await fireEvent.click(screen.getByTestId('links-delete'));

        const dialog = screen.getByTestId('remove-link-dialog');
        expect(dialog.textContent).toContain('JEQ0234567:1');
        expect(dialog.textContent).toContain('JEQ0234567:2');

        await fireEvent.click(screen.getByTestId('remove-link-confirm'));
        await waitFor(() => {
            expect(transport.countOf('links.remove')).toBe(2);
        });
    });

    it('keeps the dialog open when one removal failed', async () => {
        transport.respond('links.remove', (_interfaceName, sender) => {
            if (sender === 'JEQ0234567:2') {
                throw new Error('Unknown instance');
            }
            return null;
        });
        const {stores} = await mountApp({transport, hash: '#/BidCos-RF/links'});
        await fireEvent.click(document.querySelector('[data-row-id="JEQ0234567:1->MEQ0123456:1"]')!);
        await fireEvent.click(document.querySelector('[data-row-id="JEQ0234567:2->GEQ0567890:1"]')!, {ctrlKey: true});
        await fireEvent.click(screen.getByTestId('links-delete'));
        await fireEvent.click(screen.getByTestId('remove-link-confirm'));

        await waitFor(() => {
            expect(stores.notices.items.at(-1)?.message).toContain('Unknown instance');
        });
        expect(screen.getByTestId('remove-link-dialog').hasAttribute('open')).toBe(true);
    });
});

describe('the link paramset dialog', () => {
    let transport: MockTransport;

    async function openLink(): Promise<void> {
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBeGreaterThan(0);
        });
        await fireEvent.dblClick(document.querySelector('[data-row-id="0001D8A9B7C6D5:1->000A1B2C3D4E5F:4"]')!);
        await waitFor(() => {
            expect(screen.getByTestId('param-SHORT_ACTION_TYPE')).toBeTruthy();
        });
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    it('reads the LINK paramset with the peer address in place of the paramset name', async () => {
        await openLink();
        const reads = transport.calls.filter((call) => call.method === 'paramset.get').map((call) => call.params);
        expect(reads).toContainEqual(['HmIP-RF', '000A1B2C3D4E5F:4', '0001D8A9B7C6D5:1']);
        expect(reads).toContainEqual(['HmIP-RF', '0001D8A9B7C6D5:1', '000A1B2C3D4E5F:4']);
    });

    it('offers the profiles of the data set as cards', async () => {
        await openLink();
        await waitFor(() => {
            expect(profileLabels()).toEqual(['Einschalten', 'Treppenhauslicht']);
        });
    });

    it('applies a profile, greys out what it fixes and sets UI_HINT', async () => {
        await openLink();
        await waitFor(() => {
            expect(profileIds()).toHaveLength(2);
        });
        await chooseProfile('2');

        await waitFor(() => {
            const row = screen.getByTestId('param-SHORT_ACTION_TYPE');
            expect((within(row).getByRole('combobox') as HTMLSelectElement).disabled).toBe(true);
        });
        // SHORT_ON_TIME is a range in this profile: still editable.
        expect(
            (within(screen.getByTestId('param-SHORT_ON_TIME')).getByRole('spinbutton') as HTMLInputElement).disabled,
        ).toBe(false);

        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('write-preview')).toBeTruthy();
        });
        // The profile id goes out as UI_HINT so the CCU WebUI does not call the link "expert".
        expect(screen.getByTestId('preview-UI_HINT').textContent).toContain('2');
    });

    it('fills a profile the link does not follow with its defaults and its own profile with the link values (B-59)', async () => {
        // the link follows the staircase profile with 30 s - inside its range, not its default of 60
        const demo = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === '000A1B2C3D4E5F:4' && paramset === '0001D8A9B7C6D5:1'
                ? {SHORT_ON_TIME: 30, SHORT_ON_LEVEL: 1, SHORT_ACTION_TYPE: 1, UI_HINT: '2'}
                : demo(interfaceName, address, paramset),
        );
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBeGreaterThan(0);
        });
        await fireEvent.dblClick(document.querySelector('[data-row-id="0001D8A9B7C6D5:1->000A1B2C3D4E5F:4"]')!);
        await waitFor(() => {
            expect(profileValue()).toBe('2');
        });
        const time = (): string =>
            (within(screen.getByTestId('param-SHORT_ON_TIME')).getByRole('spinbutton') as HTMLInputElement).value;
        expect(time()).toBe('30');

        // away and back: the WebUI shows the link's own values for its profile, not the last profile's
        await chooseProfile('1');
        await chooseProfile('2');
        await waitFor(() => {
            expect(time()).toBe('30');
        });
        const before = stores.notices.items.length;

        // the two parameters this firmware lacks: one line, not a warning each
        await chooseProfile('1');
        await chooseProfile('2');
        const added = stores.notices.items.slice(before);
        expect(added.filter((notice) => notice.level === 'warn')).toEqual([]);
        expect(added.map((notice) => notice.message)).toEqual([
            'Das Profil nennt 2 Parameter, die diese Firmware nicht hat: SHORT_OPTICAL_SIGNAL_COLOR, SHORT_OPTICAL_SIGNAL_BEHAVIOUR',
        ]);
    });

    it('shows every LINK parameter and greys nothing out in the expert view', async () => {
        await openLink();
        await fireEvent.click(screen.getByTestId('link-expert'));
        await waitFor(() => {
            const row = screen.getByTestId('param-SHORT_ACTION_TYPE');
            expect((within(row).getByRole('combobox') as HTMLSelectElement).disabled).toBe(false);
        });
    });

    it('writes the link paramset through putParamset with the peer', async () => {
        await openLink();
        const input = within(screen.getByTestId('param-SHORT_ON_LEVEL')).getByRole('spinbutton');
        await fireEvent.input(input, {target: {value: '50'}});

        await fireEvent.click(screen.getByTestId('link-preview'));
        await fireEvent.click(screen.getByTestId('write-confirm'));

        await waitFor(() => {
            const call = transport.lastCall('paramset.putLink');
            expect(call?.[1]).toEqual([{sender: '0001D8A9B7C6D5:1', receiver: '000A1B2C3D4E5F:4'}]);
            expect(call?.[2]).toEqual({receiverToSender: {SHORT_ON_LEVEL: {explicitDouble: 0.5}}});
        });
    });

    /** B-87: a BidCos-like sender with its own LINK parameter, stored as `stored` says. */
    function senderWithAes(stored: {EXPECT_AES: boolean}): void {
        const SENDER = '0001D8A9B7C6D5:1';
        const RECEIVER = '000A1B2C3D4E5F:4';
        const describe = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === SENDER && paramset === 'LINK'
                ? {
                      EXPECT_AES: {TYPE: 'BOOL', OPERATIONS: 7, DEFAULT: false, MIN: false, MAX: true},
                      PEER_NEEDS_BURST: {TYPE: 'BOOL', OPERATIONS: 7, DEFAULT: false, MIN: false, MAX: true},
                  }
                : describe(interfaceName, address, paramset),
        );
        const read = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === SENDER && paramset === RECEIVER
                ? {EXPECT_AES: stored.EXPECT_AES, PEER_NEEDS_BURST: false}
                : read(interfaceName, address, paramset),
        );
        transport.respond('paramset.putLink', (interfaceName, links, values) => {
            const sent = (values as {senderToReceiver?: {EXPECT_AES?: boolean}}).senderToReceiver;
            if (sent?.EXPECT_AES !== undefined) {
                stored.EXPECT_AES = sent.EXPECT_AES;
            }
            return (links as Array<{sender: string; receiver: string}>).map((link) => ({
                interfaceName: interfaceName as string,
                address: link.sender,
                peer: link.receiver,
                paramset: 'LINK',
                sent: sent ?? {},
                ok: true,
                problems: [],
            }));
        });
    }

    it('previews and writes a change on the sender side alone (B-87)', async () => {
        const stored = {EXPECT_AES: false};
        senderWithAes(stored);
        await openLink();
        const row = await waitFor(() =>
            within(screen.getByTestId('link-sender-params')).getByTestId('param-EXPECT_AES'),
        );
        await fireEvent.click(within(row).getByRole('checkbox'));

        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-sender-EXPECT_AES')).toBeTruthy();
        });
        expect(screen.queryByTestId('preview-empty')).toBeNull();
        // only the sender's call: its LINK paramset with the receiver as peer, nothing for the receiver
        expect(screen.getByTestId('preview-call-0').textContent).toBe(
            'putParamset(0001D8A9B7C6D5:1←000A1B2C3D4E5F:4, LINK, {"EXPECT_AES":true,"PEER_NEEDS_BURST":false})',
        );
        expect(screen.queryByTestId('preview-call-1')).toBeNull();
        expect(screen.getByTestId('preview-sender-EXPECT_AES').textContent).toContain('Sender');
        const confirm = screen.getByTestId<HTMLButtonElement>('write-confirm');
        expect(confirm.disabled).toBe(false);

        await fireEvent.click(confirm);
        await waitFor(() => {
            expect(transport.lastCall('paramset.putLink')?.[2]).toEqual({senderToReceiver: {EXPECT_AES: true}});
        });
        // read back on the sender: stored as sent, and the form shows the stored value without an edit mark
        await waitFor(() => {
            expect(stored.EXPECT_AES).toBe(true);
            const reads = transport.calls.filter((call) => call.method === 'paramset.get').map((call) => call.params);
            expect(reads.filter((params) => params[1] === '0001D8A9B7C6D5:1').length).toBeGreaterThanOrEqual(2);
        });
    });

    it('writes the link whole by default and only the changed parameters when asked (task 113)', async () => {
        const stored = {EXPECT_AES: false};
        senderWithAes(stored);
        const options: unknown[] = [];
        const put = transport.handlerFor('paramset.putLink');
        transport.respond('paramset.putLink', (interfaceName, links, values, given) => {
            options.push(given);
            // the backend answers with what it sent: the whole paramset unless told otherwise
            const results = put(interfaceName, links, values, given) as WriteResult[];
            return given?.changedOnly === true
                ? results
                : results.map((result) => ({...result, sent: {...result.sent, PEER_NEEDS_BURST: false}}));
        });
        await openLink();
        const box = screen.getByTestId<HTMLInputElement>('link-changed-only');
        expect(box.checked).toBe(false);
        const row = await waitFor(() =>
            within(screen.getByTestId('link-sender-params')).getByTestId('param-EXPECT_AES'),
        );
        await fireEvent.click(within(row).getByRole('checkbox'));

        // the default: the call shows every parameter of the paramset, the table the changed one
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-call-0').textContent).toBe(
                'putParamset(0001D8A9B7C6D5:1←000A1B2C3D4E5F:4, LINK, {"EXPECT_AES":true,"PEER_NEEDS_BURST":false})',
            );
        });
        expect(screen.queryByTestId('preview-sender-PEER_NEEDS_BURST')).toBeNull();
        expect(screen.getByTestId('write-preview').textContent).toContain(
            '1 Parameter ändert sich - die Verknüpfung wird mit allen ihren Parametern geschrieben',
        );
        await fireEvent.click(screen.getByTestId('write-confirm'));
        await waitFor(() => {
            expect(options).toEqual([{changedOnly: false}]);
            expect(stored.EXPECT_AES).toBe(true);
        });

        // the opt-out: ticked, the call carries the one parameter
        // read back as sent: the table lists the changed parameter, not the rest that went out with it
        await waitFor(() => {
            expect(screen.getByTestId('readback-sender-EXPECT_AES')).toBeTruthy();
        });
        expect(screen.queryByTestId('readback-sender-PEER_NEEDS_BURST')).toBeNull();
        await fireEvent.click(box);
        expect(box.checked).toBe(true);
        await fireEvent.click(within(row).getByRole('checkbox'));
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-call-0').textContent).toBe(
                'putParamset(0001D8A9B7C6D5:1←000A1B2C3D4E5F:4, LINK, {"EXPECT_AES":false})',
            );
        });
        expect(screen.getByTestId('write-preview').textContent).toContain('1 Parameter wird geschrieben');
        await fireEvent.click(screen.getByTestId('write-confirm'));
        await waitFor(() => {
            expect(options).toEqual([{changedOnly: false}, {changedOnly: true}]);
        });
    });

    it('previews and writes both ends when both changed (B-87)', async () => {
        senderWithAes({EXPECT_AES: false});
        await openLink();
        const row = await waitFor(() =>
            within(screen.getByTestId('link-sender-params')).getByTestId('param-EXPECT_AES'),
        );
        await fireEvent.click(within(row).getByRole('checkbox'));
        await fireEvent.input(within(screen.getByTestId('param-SHORT_ON_LEVEL')).getByRole('spinbutton'), {
            target: {value: '50'},
        });

        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-SHORT_ON_LEVEL')).toBeTruthy();
        });
        expect(screen.getByTestId('preview-sender-EXPECT_AES')).toBeTruthy();
        expect(screen.getByTestId('preview-call-0').textContent).toContain(
            'putParamset(000A1B2C3D4E5F:4←0001D8A9B7C6D5:1',
        );
        expect(screen.getByTestId('preview-call-1').textContent).toContain(
            'putParamset(0001D8A9B7C6D5:1←000A1B2C3D4E5F:4',
        );

        await fireEvent.click(screen.getByTestId('write-confirm'));
        await waitFor(() => {
            expect(transport.lastCall('paramset.putLink')?.[2]).toEqual({
                receiverToSender: {SHORT_ON_LEVEL: {explicitDouble: 0.5}},
                senderToReceiver: {EXPECT_AES: true},
            });
        });
    });

    it('says nothing changed and offers no write when neither end changed (B-87)', async () => {
        senderWithAes({EXPECT_AES: false});
        await openLink();
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-empty')).toBeTruthy();
        });
        expect(screen.queryByTestId('preview-call-0')).toBeNull();
        expect(screen.getByTestId<HTMLButtonElement>('write-confirm').disabled).toBe(true);
    });

    it('stages a sender-only change with its call and a Sender line (B-87, #124)', async () => {
        senderWithAes({EXPECT_AES: false});
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBeGreaterThan(0);
        });
        await fireEvent.dblClick(document.querySelector('[data-row-id="0001D8A9B7C6D5:1->000A1B2C3D4E5F:4"]')!);
        const row = await waitFor(() =>
            within(screen.getByTestId('link-sender-params')).getByTestId('param-EXPECT_AES'),
        );
        await fireEvent.click(within(row).getByRole('checkbox'));
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-sender-EXPECT_AES')).toBeTruthy();
        });
        await fireEvent.click(screen.getByTestId('write-stage'));

        const staged = stores.changeSet.changes.at(-1);
        expect(staged).toMatchObject({
            kind: 'linkParamset',
            values: {senderToReceiver: {EXPECT_AES: true}},
            // task 113: the whole paramset goes out, the changed parameter is what putLink is given
            calls: [
                'putParamset(0001D8A9B7C6D5:1←000A1B2C3D4E5F:4, LINK, {"EXPECT_AES":true,"PEER_NEEDS_BURST":false})',
            ],
            lines: [{label: 'Sender: EXPECT_AES', from: 'false', to: 'true'}],
            changedOnly: false,
        });
        // task 113: the mode chosen when it was staged is the mode it is applied in
        await stores.changeSet.apply();
        expect(transport.lastCall('paramset.putLink')?.[3]).toEqual({changedOnly: false});
    });

    it('saves name and description through setLinkInfo', async () => {
        await openLink();
        await fireEvent.input(screen.getByTestId('link-name'), {target: {value: 'Flurlicht'}});
        await fireEvent.input(screen.getByTestId('link-description'), {target: {value: 'kurz an'}});
        await fireEvent.click(screen.getByTestId('link-info-save'));

        await waitFor(() => {
            expect(transport.lastCall('links.info.set')).toEqual([
                'HmIP-RF',
                '0001D8A9B7C6D5:1',
                '000A1B2C3D4E5F:4',
                'Flurlicht',
                'kurz an',
            ]);
        });
    });

    it('detects each link’s profile from its own values, even when they arrive late (B-58)', async () => {
        // Two buttons of one remote linked to the same actuator channel: same sender and receiver
        // types, so the same profile list, but each link follows another profile. HmIP writes no
        // UI_HINT, so the profile is detected from the values alone.
        const first = {SENDER: '0001D8A9B7C6D5:1', RECEIVER: '000A1B2C3D4E5F:4', NAME: '', DESCRIPTION: '', FLAGS: 0};
        const second = {SENDER: '0001D8A9B7C6D5:2', RECEIVER: '000A1B2C3D4E5F:4', NAME: '', DESCRIPTION: '', FLAGS: 0};
        transport.respond('links.list', (interfaceName) => (interfaceName === 'HmIP-RF' ? [first, second] : []));
        let releaseSecond: () => void = () => undefined;
        transport.respond('paramset.get', async (_interfaceName, address, paramset) => {
            if (address !== '000A1B2C3D4E5F:4') {
                return {LONG_PRESS_TIME: 0.4};
            }
            if (paramset === second.SENDER) {
                // The second link's values answer only when the test says so.
                await new Promise<void>((resolve) => {
                    releaseSecond = resolve;
                });
                return {SHORT_ACTION_TYPE: 1, SHORT_ON_LEVEL: 1, SHORT_ON_TIME: 60};
            }
            return {SHORT_ACTION_TYPE: 1, SHORT_ON_LEVEL: 1, SHORT_ON_TIME: 111_600};
        });
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBe(2);
        });

        await fireEvent.dblClick(document.querySelector(`[data-row-id="${first.SENDER}->${first.RECEIVER}"]`)!);
        await waitFor(() => {
            expect(profileValue()).toBe('1');
        });
        await fireEvent.click(screen.getByTestId('link-paramset-dialog').querySelector('.hmm-dialog-close')!);

        await fireEvent.dblClick(document.querySelector(`[data-row-id="${second.SENDER}->${second.RECEIVER}"]`)!);
        // Not the first link's profile while the second link's values are still on their way.
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(profileValue()).not.toBe('1');
        releaseSecond();
        await waitFor(() => {
            expect(profileValue()).toBe('2');
        });
        expect(screen.queryByTestId('param-SHORT_ON_TIME')).toBeTruthy();
    });

    it('opens the sender paramset by default when the sender has link parameters (task 80)', async () => {
        transport.respond('paramset.description', (_interfaceName, address, paramset) =>
            address === '0001D8A9B7C6D5:1' && paramset === 'LINK'
                ? {STORM_UPPER_THRESHOLD: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 255, DEFAULT: 0}}
                : description,
        );
        await openLink();
        const toggle = screen.getByTestId('link-sender-toggle');
        await waitFor(() => {
            expect(screen.getByTestId('link-sender-params')).toBeTruthy();
        });
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(toggle.textContent).toBe('−');
        expect(
            within(screen.getByTestId('link-sender-params')).getByTestId('param-STORM_UPPER_THRESHOLD'),
        ).toBeTruthy();

        // the toggle still closes it, and opens it again
        await fireEvent.click(toggle);
        await waitFor(() => {
            expect(screen.queryByTestId('link-sender-params')).toBeNull();
        });
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        await fireEvent.click(toggle);
        await waitFor(() => {
            expect(screen.getByTestId('link-sender-params')).toBeTruthy();
        });

        // closed on one link, the next link opens with the default again
        await fireEvent.click(toggle);
        await fireEvent.click(screen.getByTestId('link-paramset-dialog').querySelector('.hmm-dialog-close')!);
        await fireEvent.dblClick(document.querySelector('[data-row-id="0001D8A9B7C6D5:1->000A1B2C3D4E5F:4"]')!);
        await waitFor(() => {
            expect(screen.getByTestId('link-sender-params')).toBeTruthy();
        });
    });

    it('keeps the sender section collapsed when the sender has no link parameters (task 80)', async () => {
        transport.respond('paramset.description', (_interfaceName, address, paramset) =>
            address === '0001D8A9B7C6D5:1' && paramset === 'LINK' ? {} : description,
        );
        await openLink();
        const toggle = screen.getByTestId('link-sender-toggle');
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByTestId('link-sender-params')).toBeNull();
    });
});

describe('the CCU easy mode form (task 62, D-54)', () => {
    // An HmIP link as the WebUI sees it: no UI_HINT, the on time as a base/factor pair, and a
    // profile whose extracted form shows the on time and the level - nothing of the jump table.
    const RECEIVER = '000A1B2C3D4E5F:4';
    const SENDER = '0001D8A9B7C6D5:1';
    const baseList = [
        'BASE_100_MS',
        'BASE_1_S',
        'BASE_5_S',
        'BASE_10_S',
        'BASE_1_M',
        'BASE_5_M',
        'BASE_10_M',
        'BASE_1_H',
    ];
    const linkDescription: ParamsetDescription = {
        SHORT_ACTION_TYPE: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['INACTIVE', 'JUMP_TO_TARGET'], TAB_ORDER: 1},
        SHORT_JT_ON: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: ['NOP', 'ON_DELAY', 'RAMP_ON', 'ON'], TAB_ORDER: 2},
        SHORT_ON_LEVEL: {TYPE: 'FLOAT', OPERATIONS: 3, MIN: 0, MAX: 1, UNIT: '100%', TAB_ORDER: 3},
        SHORT_ON_TIME_BASE: {TYPE: 'ENUM', OPERATIONS: 3, VALUE_LIST: baseList, TAB_ORDER: 4},
        SHORT_ON_TIME_FACTOR: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 31, TAB_ORDER: 5},
    };
    const profiles = {
        receiverType: 'SWITCH_VIRTUAL_RECEIVER',
        senders: {
            KEY_TRANSCEIVER: [
                {
                    id: 1,
                    key: 'switch_on',
                    name: {de: 'Einschalten', en: 'Switch on'},
                    description: {de: 'Schaltet ein', en: 'Switches on'},
                    params: {
                        SHORT_ACTION_TYPE: {kind: 'fixed', value: 1},
                        SHORT_JT_ON: {kind: 'fixed', value: 3},
                        SHORT_ON_LEVEL: {kind: 'range', min: 0, max: 1, default: 1},
                        SHORT_ON_TIME_BASE: {kind: 'range', min: 0, max: 7, default: 7},
                        SHORT_ON_TIME_FACTOR: {kind: 'range', min: 0, max: 31, default: 31},
                    },
                    controls: [
                        {kind: 'time', prefix: 'SHORT_ON_TIME', selector: 'timeOnOff', label: {de: 'Einschaltdauer'}},
                        {kind: 'param', param: 'SHORT_ON_LEVEL', option: 'DIM_ONLEVEL', label: {de: 'Einschaltpegel'}},
                        // an optical-signal control: not on this device's form
                        {kind: 'param', param: 'SHORT_OPTICAL_SIGNAL_COLOR', requires: ['SHORT_OPTICAL_SIGNAL_COLOR']},
                    ],
                },
                {
                    id: 2,
                    key: 'switch_off',
                    name: {de: 'Ausschalten', en: 'Switch off'},
                    description: {de: 'Schaltet aus', en: 'Switches off'},
                    params: {SHORT_ACTION_TYPE: {kind: 'fixed', value: 1}, SHORT_JT_ON: {kind: 'fixed', value: 0}},
                },
            ],
        },
    };
    const timeSelectors = {
        source: 'test',
        types: {
            timeOnOff: [
                {special: 'notActive', label: {de: 'Nicht aktiv'}},
                {seconds: 60, label: {de: '1 Minute'}},
                {special: 'permanent', label: {de: 'dauerhaft'}},
                {special: 'enterValue', label: {de: 'Wert eingeben'}},
            ],
        },
    };
    let transport: MockTransport;

    async function openLink(): Promise<Awaited<ReturnType<typeof mountApp>>['stores']> {
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBeGreaterThan(0);
        });
        await fireEvent.dblClick(document.querySelector(`[data-row-id="${SENDER}->${RECEIVER}"]`)!);
        await waitFor(() => {
            expect(profileValue()).toBe('1');
        });
        return stores;
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            if (path === 'data/profiles/SWITCH_VIRTUAL_RECEIVER.json') return profiles;
            if (path === 'data/easymode-time-selectors.json') return timeSelectors;
            if (path === 'data/option-presets.json') {
                return {
                    ...(demoFile(path) as object),
                    DIM_ONLEVEL: {
                        id: 'DIM_ONLEVEL',
                        allowCustom: true,
                        presets: [
                            {template: '50%', value: 0.5},
                            {template: '100%', value: 1},
                        ],
                    },
                };
            }
            return demoFile(path);
        });
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === RECEIVER && paramset === 'LINK'
                ? linkDescription
                : demoDescription(interfaceName, address, paramset),
        );
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === RECEIVER
                ? {
                      SHORT_ACTION_TYPE: 1,
                      SHORT_JT_ON: 3,
                      SHORT_ON_LEVEL: 1,
                      SHORT_ON_TIME_BASE: 7,
                      SHORT_ON_TIME_FACTOR: 31,
                  }
                : demoGet(interfaceName, address, paramset),
        );
    });

    it('shows only the controls of the CCU form, the time as one selector', async () => {
        await openLink();
        await waitFor(() => {
            expect(easyField('time:SHORT_ON')).toBeTruthy();
        });
        // the level as the WebUI's combo box, on its current preset; no free field
        expect(selectedText(easySelect('param:SHORT_ON_LEVEL'))).toBe('100%');
        expect(freeInput('param:SHORT_ON_LEVEL')).toBeNull();
        expect(screen.queryByTestId('param-SHORT_ON_LEVEL')).toBeNull();
        // what the profile writes by itself, and what this device lacks, are not on the form
        expect(screen.queryByTestId('param-SHORT_ACTION_TYPE')).toBeNull();
        expect(screen.queryByTestId('param-SHORT_JT_ON')).toBeNull();
        expect(screen.queryByTestId('param-SHORT_ON_TIME_BASE')).toBeNull();
        expect(screen.queryByTestId('param-SHORT_OPTICAL_SIGNAL_COLOR')).toBeNull();
        // BASE_1_H x 31 is "for ever"
        expect(selectedText(easySelect('time:SHORT_ON'))).toBe('dauerhaft');
        // the words and, as in the expert view, the parameter's id
        const onTime = easyField('time:SHORT_ON');
        expect(onTime?.querySelector('.hdc-label-text')?.textContent).toBe('Einschaltdauer');
        expect(onTime?.querySelector('.hdc-label-id')?.textContent.trim()).toBe(
            'SHORT_ON_TIME_BASE, SHORT_ON_TIME_FACTOR',
        );
    });

    it("renders a preset's WebUI template in the current language (B-82)", async () => {
        const files = transport.handlerFor('data.file');
        const labels: Record<string, Record<string, string>> = {
            de: {after: 'nach', inactive: 'Inaktiv'},
            en: {after: 'after', inactive: 'Inactive'},
        };
        transport.respond('data.file', (path) => {
            const found = files(path) as Record<string, unknown>;
            if (path === 'data/option-presets.json') {
                return {
                    ...found,
                    DIM_ONLEVEL: {
                        id: 'DIM_ONLEVEL',
                        allowCustom: true,
                        presets: [
                            {template: '${after} 1min', value: 0.5},
                            {template: '${inactive}', value: 1},
                        ],
                    },
                };
            }
            const language = /^data\/translations\/(de|en)\.json$/u.exec(path)?.[1];
            return language === undefined
                ? found
                : {...found, uiLabels: {...(found as {uiLabels: object}).uiLabels, ...labels[language]}};
        });
        const stores = await openLink();
        const options = (): string[] =>
            [...easySelect('param:SHORT_ON_LEVEL').options].map((option) => option.textContent.trim());
        await waitFor(() => {
            expect(options().slice(0, 2)).toEqual(['nach 1min', 'Inaktiv']);
        });
        // the string tables of the other language, as a restart in English loads them
        await stores.meta.setLanguage('en');
        await waitFor(() => {
            expect(options().slice(0, 2)).toEqual(['after 1min', 'Inactive']);
        });
    });

    it('writes a preset as base and factor', async () => {
        await openLink();
        const select = await waitFor(() => easySelect('time:SHORT_ON'));
        await fireEvent.change(select, {target: {value: '1'}});
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('write-preview')).toBeTruthy();
        });
        // 60 s = BASE_5_S (index 2) x 12, the smallest base that hits it exactly
        expect(screen.getByTestId('preview-SHORT_ON_TIME_FACTOR').textContent).toContain('12');
        expect(screen.getByTestId('preview-SHORT_ON_TIME_BASE').textContent).toContain('BASE_5_S');
    });

    /** The receiver's stored link values with some of them changed. */
    function storedWith(changed: Record<string, number>): void {
        const stored = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === RECEIVER
                ? {...(stored(interfaceName, address, paramset) as object), ...changed}
                : stored(interfaceName, address, paramset),
        );
    }

    it('writes the value of a preset of a combo box', async () => {
        await openLink();
        const select = await waitFor(() => easySelect('param:SHORT_ON_LEVEL'));
        const fifty = [...select.options].find((option) => option.textContent.trim() === '50%')!.value;
        await fireEvent.change(select, {target: {value: fifty}});
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-SHORT_ON_LEVEL').textContent).toContain('0.5');
        });
    });

    it('opens the free field of a combo box for a value none of its presets has', async () => {
        storedWith({SHORT_ON_LEVEL: 0.3});
        await openLink();
        const input = await waitFor(() => {
            const found = freeInput('param:SHORT_ON_LEVEL');
            expect(found).toBeTruthy();
            return found!;
        });
        expect(selectedText(easySelect('param:SHORT_ON_LEVEL'))).toBe('Wert eingeben');
        await fireEvent.change(input, {target: {value: '40'}});
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-SHORT_ON_LEVEL').textContent).toContain('0.4');
        });
    });

    it('labels a raw link parameter by the name behind its prefix, and an untranslated one once (B-75)', async () => {
        // the string tables know ON_TIME_FACTOR, not SHORT_ON_TIME_FACTOR - the dialog showed the identifier twice
        const files = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            const found = files(path);
            return path === 'data/translations/de.json'
                ? {
                      ...(found as object),
                      parameters: {...(found as {parameters: object}).parameters, ON_TIME_FACTOR: 'Zeitfaktor'},
                  }
                : found;
        });
        await openLink();
        await waitFor(() => screen.getByTestId('link-easy-form'));
        await fireEvent.click(screen.getByTestId('link-expert'));
        const factor = await waitFor(() => screen.getByTestId('param-SHORT_ON_TIME_FACTOR'));
        expect(factor.querySelector('.hmm-param-label span')?.textContent).toBe('Zeitfaktor');
        expect(factor.querySelector('.hmm-param-id')?.textContent).toBe('SHORT_ON_TIME_FACTOR');
        // nobody translated the base: its identifier, once
        const base = screen.getByTestId('param-SHORT_ON_TIME_BASE');
        expect(base.querySelector('.hmm-param-label')?.textContent.trim()).toBe('SHORT_ON_TIME_BASE');
        expect(base.querySelector('.hmm-param-id')).toBeNull();
    });

    it('shows a time none of the selector has as "enter value" in seconds, and writes it as base and factor', async () => {
        // BASE_1_S x 17: 17 s
        storedWith({SHORT_ON_TIME_BASE: 1, SHORT_ON_TIME_FACTOR: 17});
        await openLink();
        const input = await waitFor(() => {
            const found = freeInput('time:SHORT_ON');
            expect(found).toBeTruthy();
            return found!;
        });
        expect(selectedText(easySelect('time:SHORT_ON'))).toBe('Wert eingeben');
        expect(input.value).toBe('17');
        expect(screen.queryByTestId('param-SHORT_ON_TIME_BASE')).toBeNull();
        await fireEvent.change(input, {target: {value: '90'}});
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            // 90 s = BASE_5_S x 18
            expect(screen.getByTestId('preview-SHORT_ON_TIME_FACTOR').textContent).toContain('18');
        });
        expect(screen.getByTestId('preview-SHORT_ON_TIME_BASE').textContent).toContain('BASE_5_S');
    });

    it('shows every parameter raw in the expert view, the easy-mode ones marked', async () => {
        await openLink();
        await waitFor(() => screen.getByTestId('link-easy-form'));
        await fireEvent.click(screen.getByTestId('link-expert'));
        await waitFor(() => {
            expect(screen.getByTestId('param-SHORT_ACTION_TYPE')).toBeTruthy();
        });
        expect(screen.queryByTestId('link-easy-form')).toBeNull();
        expect(screen.getByTestId('link-easy-legend')).toBeTruthy();
        const marked = (param: string): boolean =>
            screen.getByTestId(`param-${param}`).parentElement?.classList.contains('hmm-link-easy-marked') ?? false;
        expect(marked('SHORT_ON_TIME_BASE')).toBe(true);
        expect(marked('SHORT_ON_TIME_FACTOR')).toBe(true);
        expect(marked('SHORT_ON_LEVEL')).toBe(true);
        expect(marked('SHORT_ACTION_TYPE')).toBe(false);
        expect(marked('SHORT_JT_ON')).toBe(false);
        // raw: the time is two fields again, nothing greyed out
        expect(
            (within(screen.getByTestId('param-SHORT_ACTION_TYPE')).getByRole('combobox') as HTMLSelectElement).disabled,
        ).toBe(false);
    });

    it('falls back to every parameter, with a hint, for a profile without a form', async () => {
        await openLink();
        await chooseProfile('2');
        await waitFor(() => {
            expect(screen.getByTestId('link-easy-unknown')).toBeTruthy();
        });
        expect(screen.queryByTestId('link-easy-form')).toBeNull();
        expect(screen.getByTestId('param-SHORT_ACTION_TYPE')).toBeTruthy();
    });
});

describe('an HmIP toggle link with the real profile data (B-77)', () => {
    // An HmIP key channel on an HmIP switch actuator channel, with the LINK paramset and description a
    // lab system answered and the profiles the pipeline ships. The WebUI shows it as "Schalter ein /
    // aus"; the fixed parameters alone made it "Schalter ein", which names more of them.
    const RECEIVER = '000A1B2C3D4E5F:4';
    const SENDER = '0001D8A9B7C6D5:1';
    const links = JSON.parse(hmipSwitchLinksRaw) as {
        toggle: Record<string, number | boolean>;
        on: Record<string, number | boolean>;
        description: ParamsetDescription;
    };
    let transport: MockTransport;

    async function openLink(values: Record<string, number | boolean>): Promise<void> {
        const demoGet = transport.handlerFor('paramset.get');
        transport.respond('paramset.get', (interfaceName, address, paramset) =>
            address === RECEIVER ? values : demoGet(interfaceName, address, paramset),
        );
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBeGreaterThan(0);
        });
        await fireEvent.dblClick(document.querySelector(`[data-row-id="${SENDER}->${RECEIVER}"]`)!);
        await waitFor(() => {
            expect(profileIds().length).toBeGreaterThan(0);
        });
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            if (path === 'data/profiles/SWITCH_VIRTUAL_RECEIVER.json') return JSON.parse(switchVirtualReceiverRaw);
            if (path === 'data/easymode-time-selectors.json') return JSON.parse(timeSelectorsRaw);
            return demoFile(path);
        });
        const demoDescription = transport.handlerFor('paramset.description');
        transport.respond('paramset.description', (interfaceName, address, paramset) =>
            address === RECEIVER && paramset === 'LINK'
                ? links.description
                : demoDescription(interfaceName, address, paramset),
        );
    });

    it('selects "switch on / off", its times "permanent", and saving it unchanged writes nothing', async () => {
        await openLink(links.toggle);
        await waitFor(() => {
            expect(profileValue()).toBe('3');
        });
        expect(checkedProfileLabel()).toContain('ein / aus');
        const onTime = await waitFor(() => easySelect('time:SHORT_ON'));
        expect(selectedText(onTime)).toBe('dauerhaft');
        expect(selectedText(easySelect('time:SHORT_OFF'))).toBe('dauerhaft');

        const before = transport.countOf('paramset.putLink');
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('write-preview')).toBeTruthy();
        });
        expect(screen.getByTestId<HTMLButtonElement>('write-stage').disabled).toBe(true);
        expect(transport.countOf('paramset.putLink')).toBe(before);
    });

    it('still selects "switch on" for a switch-on link', async () => {
        await openLink(links.on);
        await waitFor(() => {
            expect(profileValue()).toBe('1');
        });
        // task 108: one load per open (the description cache the load fills started a second one)
        expect(transport.countOf('links.info.get')).toBe(1);
    });
});

describe('a wired blind actuator linked to a wired input, as a CCU made it (task 108)', () => {
    // An HmIPW-DRBL4 channel run as a shutter (no channelMode set, firmware 1.6) and an HmIPW-DRI32
    // input in key mode. Before task 108 the dialog looked the profiles up as BLIND_VIRTUAL_RECEIVER /
    // MULTI_MODE_INPUT_TRANSMITTER, which offers the expert profile only.
    const DRBL4 = '0029DFFF000001';
    const DRI32 = '0029DFFF000002';
    const RECEIVER = `${DRBL4}:2`;
    const SENDER = `${DRI32}:7`;
    const blindLink = (JSON.parse(hmipBlindLinkRaw) as {description: ParamsetDescription}).description;
    const shutter = JSON.parse(shutterVirtualReceiverRaw) as ReceiverProfiles;
    const device = (address: string, type: string, firmware: string, children: string[]) => ({
        ADDRESS: address,
        TYPE: type,
        FIRMWARE: firmware,
        VERSION: 1,
        CHILDREN: children,
        PARAMSETS: ['MASTER'],
    });
    const channel = (address: string, type: string, parentType: string, extra: Record<string, unknown>) => ({
        ADDRESS: address,
        TYPE: type,
        PARENT: address.slice(0, address.indexOf(':')),
        PARENT_TYPE: parentType,
        VERSION: 1,
        INDEX: Number(address.slice(address.indexOf(':') + 1)),
        PARAMSETS: ['MASTER', 'VALUES', 'LINK'],
        ...extra,
    });
    let transport: MockTransport;
    let channelModeAsked: string[];

    /** What the CCU's WebUI writes for a profile: its presets. */
    function written(key: string): Record<string, number | string | boolean> {
        const profile = shutter.senders['MULTI_MODE_INPUT_TRANSMITTER_1']?.find((entry) => entry.key === key);
        if (!profile) throw new Error(`the pipeline no longer ships ${key}`);
        const engine = new EasyModeEngine(new MemoryDataSource());
        return engine.applyProfile(profile, {}, blindLink, {keepCurrent: false}).values;
    }

    async function openLink(values: Record<string, number | string | boolean>): Promise<void> {
        transport.respond('paramset.get', (_interfaceName, address, paramset) => {
            if (address === RECEIVER && paramset === SENDER) return values;
            if (address === SENDER && paramset === 'MASTER') return {CHANNEL_OPERATION_MODE: 1};
            return {};
        });
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('HmIP-RF').length).toBe(1);
        });
        await fireEvent.dblClick(document.querySelector(`[data-row-id="${SENDER}->${RECEIVER}"]`)!);
        await waitFor(() => {
            expect(profileIds().length).toBeGreaterThan(1);
        });
    }

    beforeEach(() => {
        transport = new MockTransport({demo: true});
        channelModeAsked = [];
        transport.respond('devices.list', (interfaceName) =>
            interfaceName === 'HmIP-RF'
                ? [
                      device(DRBL4, 'HmIPW-DRBL4', '1.6.2', [`${DRBL4}:2`]),
                      channel(RECEIVER, 'BLIND_VIRTUAL_RECEIVER', 'HmIPW-DRBL4', {LINK_TARGET_ROLES: 'SWITCH'}),
                      device(DRI32, 'HmIPW-DRI32', '1.4.6', [`${DRI32}:7`]),
                      channel(SENDER, 'MULTI_MODE_INPUT_TRANSMITTER', 'HmIPW-DRI32', {LINK_SOURCE_ROLES: 'SWITCH'}),
                  ]
                : [],
        );
        transport.respond('links.list', (interfaceName) =>
            interfaceName === 'HmIP-RF' ? [{SENDER, RECEIVER, FLAGS: 0, NAME: '', DESCRIPTION: ''}] : [],
        );
        transport.respond('channel.mode', (_interfaceName, address) => {
            channelModeAsked.push(address);
            return '';
        });
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            if (path === 'data/profiles/SHUTTER_VIRTUAL_RECEIVER.json') return JSON.parse(shutterVirtualReceiverRaw);
            if (path === 'data/easymode-time-selectors.json') return JSON.parse(timeSelectorsRaw);
            return demoFile(path);
        });
        transport.respond('paramset.description', (_interfaceName, address, paramset) => {
            if (address === RECEIVER && paramset === 'LINK') return blindLink;
            if (address === SENDER && paramset === 'MASTER') {
                return {
                    CHANNEL_OPERATION_MODE: {
                        TYPE: 'ENUM',
                        OPERATIONS: 7,
                        VALUE_LIST: ['INACTIVE', 'KEY_BEHAVIOR', 'SWITCH_BEHAVIOR', 'BINARY_BEHAVIOR'],
                    },
                };
            }
            return {};
        });
    });

    it('offers the shutter profiles of a key input and selects the one the CCU wrote', async () => {
        await openLink(written('OpenClose_UpDown'));
        await waitFor(() => {
            expect(profileValue()).toBe('3');
        });
        // the expert profile (0) is the view's checkbox, not a card
        expect(profileIds()).toEqual(['1', '2', '3', '4', '5']);
        expect(checkedProfileLabel()).toBe('auf / zu & hoch / herunter');
        // one load: the reads of the profile rules do not start the dialog's load again
        expect(transport.countOf('links.info.get')).toBe(1);
        expect(channelModeAsked).toEqual([RECEIVER]);
    });

    it('selects "move to position" for such a link too', async () => {
        await openLink(written('TargetPosition'));
        await waitFor(() => {
            expect(profileValue()).toBe('4');
        });
    });
});

describe('link profile templates (#21)', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    /** Opens the link paramset dialog on the first link of the demo. */
    async function openEditor(): Promise<void> {
        await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(document.querySelector('[data-row-id]')).toBeTruthy();
        });
        await fireEvent.dblClick(document.querySelector('[data-row-id]')!);
        await waitFor(() => {
            expect(screen.getByTestId('link-profile')).toBeTruthy();
        });
    }

    it('saves the profile and its values under a name, and offers it again', async () => {
        await openEditor();
        // nothing saved yet: the dropdown says so and is disabled
        const select = screen.getByTestId<HTMLSelectElement>('link-template');
        expect(select.disabled).toBe(true);
        expect(select.textContent).toContain('Keine Vorlage');

        await fireEvent.input(screen.getByTestId('link-template-name'), {target: {value: 'Flur kurz'}});
        await fireEvent.click(screen.getByTestId('link-template-save'));

        await waitFor(() => {
            expect(transport.countOf('linkTemplates.save')).toBe(1);
        });
        const saved = transport.lastCall('linkTemplates.save')?.[0];
        expect(saved?.name).toBe('Flur kurz');
        // the identity carries both sides, so it cannot be applied to a different pair of types
        expect(saved?.identity).toContain('|');
        expect(Object.keys(saved?.receiver ?? {}).length).toBeGreaterThan(0);

        await waitFor(() => {
            expect(screen.getByTestId<HTMLSelectElement>('link-template').disabled).toBe(false);
        });
        expect(screen.getByTestId('link-template').textContent).toContain('Flur kurz');
    });

    it('applies a template into the form and writes nothing on its own', async () => {
        await openEditor();
        await fireEvent.input(screen.getByTestId('link-template-name'), {target: {value: 'Vorlage'}});
        await fireEvent.click(screen.getByTestId('link-template-save'));
        await waitFor(() => {
            expect(screen.getByTestId<HTMLSelectElement>('link-template').disabled).toBe(false);
        });

        const before = transport.countOf('paramset.putLink');
        await fireEvent.change(screen.getByTestId('link-template'), {target: {value: 'Vorlage'}});
        // applying fills the form; the preview and the Write button are still what sends anything
        expect(transport.countOf('paramset.putLink')).toBe(before);

        await fireEvent.click(screen.getByTestId('link-template-delete'));
        await waitFor(() => {
            expect(transport.lastCall('linkTemplates.remove')?.[0]).toBe('Vorlage');
        });
    });

    it('only asks for the templates of this link identity', async () => {
        await openEditor();
        await waitFor(() => {
            expect(transport.countOf('linkTemplates.list')).toBeGreaterThan(0);
        });
        expect(transport.lastCall('linkTemplates.list')?.[0]).toContain('HmIP-RF/');
    });
});

describe('staging link work instead of sending it (#124)', () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    it('stages a removal rather than removing it now', async () => {
        const {stores} = await mountApp({transport, hash: '#/BidCos-RF/links'});
        await waitFor(() => {
            expect(document.querySelector('[data-row-id]')).toBeTruthy();
        });
        await fireEvent.click(document.querySelector('[data-row-id]')!);
        await fireEvent.click(screen.getByTestId('links-delete'));

        await fireEvent.click(await screen.findByTestId('remove-link-stage'));
        expect(transport.countOf('links.remove')).toBe(0);
        expect(stores.changeSet.count).toBe(1);
        const staged = stores.changeSet.changes[0];
        expect(staged?.kind).toBe('linkRemove');
        expect(staged?.calls[0]).toContain('removeLink(');
    });

    it('stages a link paramset write with both directions', async () => {
        const {stores} = await mountApp({transport, hash: '#/HmIP-RF/links'});
        await waitFor(() => {
            expect(document.querySelector('[data-row-id]')).toBeTruthy();
        });
        await fireEvent.dblClick(document.querySelector('[data-row-id]')!);
        await waitFor(() => {
            expect(screen.getByTestId('link-profile')).toBeTruthy();
        });

        const before = transport.countOf('paramset.putLink');
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('write-preview')).toBeTruthy();
        });
        // nothing changed yet, so there is nothing to stage and the button says so
        expect(screen.getByTestId<HTMLButtonElement>('write-stage').disabled).toBe(true);
        expect(transport.countOf('paramset.putLink')).toBe(before);
        expect(stores.changeSet.count).toBe(0);
    });
});

describe('the sender side of a weather station or a filling level sensor (task 109)', () => {
    // The CCU's WebUI draws the sender part of a link from `<sender paramid>.tcl`: the weather
    // stations' storm thresholds (`ks550_ch_link`, `wds100_ch_link`) and the filling level sensor's
    // thresholds (`wa_od_ch_link`).
    const STATION = 'LEQ0000001';
    const SENDER = `${STATION}:1`;
    const ACTOR = 'LEQ0000002';
    const RECEIVER = `${ACTOR}:1`;
    const storm: ParamsetDescription = {
        STORM_UPPER_THRESHOLD: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 200, DEFAULT: 0},
        STORM_LOWER_THRESHOLD: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 200, DEFAULT: 0},
        PEER_NEEDS_BURST: {TYPE: 'BOOL', OPERATIONS: 3, MIN: false, MAX: true, DEFAULT: false},
    };
    const fill: ParamsetDescription = {
        FILL_LEVEL_UPPER_THRESHOLD: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 255, DEFAULT: 0},
        FILL_LEVEL_LOWER_THRESHOLD: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 255, DEFAULT: 0},
        EXPECT_AES: {TYPE: 'BOOL', OPERATIONS: 3, MIN: false, MAX: true, DEFAULT: false},
    };
    const switchLink: ParamsetDescription = {
        SHORT_COND_VALUE_LO: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 255, DEFAULT: 50},
        SHORT_COND_VALUE_HI: {TYPE: 'INTEGER', OPERATIONS: 3, MIN: 0, MAX: 255, DEFAULT: 100},
    };
    let transport: MockTransport;

    function setUp(
        deviceType: string,
        channelType: string,
        paramsetId: string,
        senderDescription: ParamsetDescription,
        stored: Record<string, number | boolean>,
        receiverType = 'SWITCH',
    ): void {
        transport = new MockTransport({demo: true});
        transport.respond('devices.list', (interfaceName) =>
            interfaceName === 'BidCos-RF'
                ? [
                      {ADDRESS: STATION, TYPE: deviceType, FIRMWARE: '1.6', VERSION: 18, CHILDREN: [SENDER]},
                      {
                          ADDRESS: SENDER,
                          TYPE: channelType,
                          PARENT: STATION,
                          PARENT_TYPE: deviceType,
                          INDEX: 1,
                          VERSION: 18,
                          PARAMSETS: ['MASTER', 'VALUES', 'LINK'],
                          LINK_SOURCE_ROLES: 'CONDITIONAL_SWITCH',
                      },
                      {ADDRESS: ACTOR, TYPE: 'HM-LC-Sw1-Pl-2', FIRMWARE: '1.9', VERSION: 1, CHILDREN: [RECEIVER]},
                      {
                          ADDRESS: RECEIVER,
                          TYPE: receiverType,
                          PARENT: ACTOR,
                          PARENT_TYPE: 'HM-LC-Sw1-Pl-2',
                          INDEX: 1,
                          VERSION: 1,
                          PARAMSETS: ['MASTER', 'VALUES', 'LINK'],
                          LINK_TARGET_ROLES: 'CONDITIONAL_SWITCH',
                      },
                  ]
                : [],
        );
        transport.respond('links.list', (interfaceName) =>
            interfaceName === 'BidCos-RF' ? [{SENDER, RECEIVER, FLAGS: 0, NAME: '', DESCRIPTION: ''}] : [],
        );
        transport.respond('paramset.id', (_interfaceName, address, paramset) =>
            address === SENDER && paramset === 'LINK' ? paramsetId : '',
        );
        transport.respond('paramset.description', (_interfaceName, address, paramset) => {
            if (paramset !== 'LINK') return {};
            return address === SENDER ? senderDescription : switchLink;
        });
        transport.respond('paramset.get', (_interfaceName, address, paramset) => {
            if (address === SENDER && paramset === RECEIVER) return stored;
            if (address === RECEIVER && paramset === SENDER) return {SHORT_COND_VALUE_LO: 50, SHORT_COND_VALUE_HI: 100};
            return {};
        });
    }

    async function openLink(): Promise<void> {
        const {stores} = await mountApp({transport, hash: '#/BidCos-RF/links'});
        await waitFor(() => {
            expect(stores.links.of('BidCos-RF').length).toBe(1);
        });
        await fireEvent.dblClick(document.querySelector(`[data-row-id="${SENDER}->${RECEIVER}"]`)!);
        await waitFor(() => {
            expect(screen.getByTestId('link-paramset-dialog')).toBeTruthy();
        });
    }

    it('shows a KS550 link with storm thresholds as "Sturmschwelle" on a Beaufort scale', async () => {
        setUp('KS550', 'WEATHER', 'ks550_ch_link', storm, {STORM_UPPER_THRESHOLD: 50, STORM_LOWER_THRESHOLD: 39});
        await openLink();
        const profile = await waitFor(() => screen.getByTestId<HTMLSelectElement>('link-sender-profile'));
        expect(profile.value).toBe('1');
        const upper = screen.getByTestId<HTMLSelectElement>('link-sender-STORM_UPPER_THRESHOLD');
        expect(upper.value).toBe('50');
        expect(upper.selectedOptions[0]?.textContent).toBe('Windstärke 7 - steifer Wind');
        expect([...upper.options].map((option) => option.value)).toEqual([
            '1',
            '2',
            '5',
            '12',
            '25',
            '29',
            '39',
            '50',
            '62',
            '75',
            '89',
            '103',
            '118',
        ]);
        expect(screen.getByTestId('link-sender-STORM_LOWER_THRESHOLD-description').textContent).toContain(
            'Dicke Äste bewegen sich',
        );
        // the profile's form only - no raw rows
        expect(screen.queryByTestId('link-sender-params')).toBeNull();

        // the parameters this form changes are the point here: only those in the calls (task 113)
        await fireEvent.click(screen.getByTestId('link-changed-only'));
        await fireEvent.change(upper, {target: {value: '62'}});
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-call-0').textContent).toBe(
                `putParamset(${SENDER}←${RECEIVER}, LINK, {"STORM_UPPER_THRESHOLD":62})`,
            );
        });
        expect(screen.queryByTestId('preview-call-1')).toBeNull();
    });

    it('opens a fresh link in the expert view, and "Sturmschwelle" starts it on the first grade', async () => {
        setUp('KS550', 'WEATHER', 'ks550_ch_link', storm, {STORM_UPPER_THRESHOLD: 0, STORM_LOWER_THRESHOLD: 0});
        await openLink();
        const profile = await waitFor(() => screen.getByTestId<HTMLSelectElement>('link-sender-profile'));
        expect(profile.value).toBe('0');
        expect(screen.getByTestId('link-sender-params')).toBeTruthy();
        await fireEvent.change(profile, {target: {value: '1'}});
        await waitFor(() => {
            expect(screen.getByTestId<HTMLSelectElement>('link-sender-STORM_UPPER_THRESHOLD').value).toBe('1');
        });
        expect(screen.getByTestId<HTMLSelectElement>('link-sender-STORM_LOWER_THRESHOLD').value).toBe('1');
    });

    it('copies an HM-WDS100-C6-O-2 threshold into the receiver’s condition, with 20 as grade 4', async () => {
        setUp('HM-WDS100-C6-O-2', 'WEATHER', 'wds100_ch_link', storm, {
            STORM_UPPER_THRESHOLD: 39,
            STORM_LOWER_THRESHOLD: 20,
            PEER_NEEDS_BURST: false,
        });
        await openLink();
        const lower = await waitFor(() => screen.getByTestId<HTMLSelectElement>('link-sender-STORM_LOWER_THRESHOLD'));
        expect(lower.value).toBe('20');
        expect(lower.selectedOptions[0]?.textContent).toBe('Windstärke 4 - mäßige Brise');
        // the parameters this form changes are the point here: only those in the calls (task 113)
        await fireEvent.click(screen.getByTestId('link-changed-only'));
        await fireEvent.change(lower, {target: {value: '29'}});
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            const calls = [
                screen.getByTestId('preview-call-0').textContent,
                screen.getByTestId('preview-call-1').textContent,
            ];
            expect(calls).toContain(`putParamset(${SENDER}←${RECEIVER}, LINK, {"STORM_LOWER_THRESHOLD":29})`);
            expect(calls).toContain(`putParamset(${RECEIVER}←${SENDER}, LINK, {"SHORT_COND_VALUE_LO":29})`);
        });
    });

    it('hides the storm form for a combination sensor as the receiver', async () => {
        setUp(
            'KS550',
            'WEATHER',
            'ks550_ch_link',
            storm,
            {STORM_UPPER_THRESHOLD: 50, STORM_LOWER_THRESHOLD: 39},
            'WS_CS',
        );
        await openLink();
        await waitFor(() => {
            expect(screen.getByTestId('link-sender-params')).toBeTruthy();
        });
        expect(screen.queryByTestId('link-sender-profile')).toBeNull();
    });

    it('shows the filling level thresholds as percentages, 255 as switched off', async () => {
        setUp('HM-Sen-Wa-Od', 'CAPACITIVE_FILLING_LEVEL_SENSOR', 'wa_od_ch_link', fill, {
            FILL_LEVEL_UPPER_THRESHOLD: 160,
            FILL_LEVEL_LOWER_THRESHOLD: 255,
            EXPECT_AES: false,
        });
        await openLink();
        const upper = await waitFor(() =>
            screen.getByTestId<HTMLInputElement>('link-sender-FILL_LEVEL_UPPER_THRESHOLD'),
        );
        expect(upper.value).toBe('80');
        const lower = screen.getByTestId<HTMLInputElement>('link-sender-FILL_LEVEL_LOWER_THRESHOLD');
        expect(lower.disabled).toBe(true);
        expect(screen.getByTestId<HTMLInputElement>('link-sender-FILL_LEVEL_LOWER_THRESHOLD-active').checked).toBe(
            false,
        );
        expect(screen.getByTestId('link-sender-EXPECT_AES')).toBeTruthy();
        expect(screen.queryByTestId('link-sender-profile')).toBeNull();

        // switching the lower one on at 90 % pushes the upper one 5 % above it, as the WebUI does
        await fireEvent.click(screen.getByTestId('link-sender-FILL_LEVEL_LOWER_THRESHOLD-active'));
        // the parameters this form changes are the point here: only those in the calls (task 113)
        await fireEvent.click(screen.getByTestId('link-changed-only'));
        await fireEvent.change(lower, {target: {value: '90'}});
        await fireEvent.click(screen.getByTestId('link-preview'));
        await waitFor(() => {
            expect(screen.getByTestId('preview-call-0').textContent).toBe(
                `putParamset(${SENDER}←${RECEIVER}, LINK, {"FILL_LEVEL_LOWER_THRESHOLD":180,"FILL_LEVEL_UPPER_THRESHOLD":190})`,
            );
        });
    });
});

describe('a wired dimmer linked to its own input (B-101)', () => {
    // HMW-LC-Dim1L-DR: the dimmer channel is DIMMER and the input KEY - the radio types. Up to 3.4.0 the
    // dialog offered BidCos-RF's DIMMER/KEY profiles here, and profile 3 wrote RF's jump table (one too
    // high for hs485d) and RF's 111600 s. Without the wired id hs485d names, nothing but the expert view.
    const DIM = 'XEQ0000301';
    const RECEIVER = `${DIM}:3`;
    const SENDER = `${DIM}:2`;
    const jt = {
        TYPE: 'ENUM',
        OPERATIONS: 7,
        VALUE_LIST: ['ONDELAY', 'RAMPON', 'ON', 'OFFDELAY', 'RAMPOFF', 'OFF', 'NO_JUMP_IGNORE_COMMAND'],
    };
    const dimmerLink: ParamsetDescription = {
        SHORT_JT_OFF: jt,
        SHORT_JT_ONDELAY: jt,
        SHORT_ON_TIME: {
            TYPE: 'FLOAT',
            OPERATIONS: 7,
            MIN: 0,
            MAX: 982980,
            SPECIAL: [{ID: 'NOT_USED', VALUE: 16383000}],
        },
        UI_HINT: {TYPE: 'STRING', OPERATIONS: 3, DEFAULT: ''},
    } as ParamsetDescription;
    let transport: MockTransport;
    let files: string[];

    function setUp(linkParamsetId: string): void {
        transport = new MockTransport({demo: true});
        files = [];
        transport.respond('devices.list', (interfaceName) =>
            interfaceName === 'BidCos-Wired'
                ? [
                      {
                          ADDRESS: DIM,
                          TYPE: 'HMW-LC-Dim1L-DR',
                          FIRMWARE: '3.03',
                          VERSION: 11,
                          CHILDREN: [SENDER, RECEIVER],
                      },
                      {
                          ADDRESS: SENDER,
                          TYPE: 'KEY',
                          PARENT: DIM,
                          PARENT_TYPE: 'HMW-LC-Dim1L-DR',
                          INDEX: 2,
                          VERSION: 11,
                          PARAMSETS: ['MASTER', 'VALUES', 'LINK'],
                          LINK_SOURCE_ROLES: 'SWITCH',
                      },
                      {
                          ADDRESS: RECEIVER,
                          TYPE: 'DIMMER',
                          PARENT: DIM,
                          PARENT_TYPE: 'HMW-LC-Dim1L-DR',
                          INDEX: 3,
                          VERSION: 11,
                          PARAMSETS: ['MASTER', 'VALUES', 'LINK'],
                          LINK_TARGET_ROLES: 'SWITCH',
                      },
                  ]
                : [],
        );
        transport.respond('links.list', (interfaceName) =>
            interfaceName === 'BidCos-Wired' ? [{SENDER, RECEIVER, FLAGS: 0, NAME: '', DESCRIPTION: ''}] : [],
        );
        transport.respond('paramset.id', (_interfaceName, address, paramset) =>
            address === RECEIVER && paramset === 'LINK' ? linkParamsetId : '',
        );
        // the demo's BidCos-Wired is absent, and an absent interface is never read (B-104)
        const demoStates = transport.handlerFor('interfaces.list');
        transport.respond('interfaces.list', async () =>
            (await demoStates()).map((state) =>
                state.name === 'BidCos-Wired' ? {...state, connected: true, absent: false} : state,
            ),
        );
        const demoFile = transport.handlerFor('data.file');
        transport.respond('data.file', (path) => {
            files.push(path);
            if (path === 'data/profiles/DIMMER.json') return JSON.parse(dimmerProfilesRaw);
            if (path === 'data/profiles/HMW_DIMMER.json') return JSON.parse(hmwDimmerProfilesRaw);
            return demoFile(path);
        });
        transport.respond('paramset.description', (_interfaceName, address, paramset) => {
            if (address === RECEIVER && paramset === 'LINK') return dimmerLink;
            if (address === SENDER && paramset === 'MASTER') {
                return {INPUT_TYPE: {TYPE: 'ENUM', OPERATIONS: 7, VALUE_LIST: ['SWITCH', 'PUSHBUTTON']}};
            }
            return {};
        });
        transport.respond('paramset.get', (_interfaceName, address, paramset) => {
            if (address === RECEIVER && paramset === SENDER) {
                return {SHORT_JT_OFF: 0, SHORT_JT_ONDELAY: 1, SHORT_ON_TIME: 16383000, UI_HINT: ''};
            }
            if (address === SENDER && paramset === 'MASTER') return {INPUT_TYPE: 1};
            return {};
        });
    }

    async function openLink(): Promise<void> {
        const {stores} = await mountApp({transport, hash: '#/BidCos-Wired/links'});
        await waitFor(() => {
            expect(stores.links.of('BidCos-Wired').length).toBe(1);
        });
        await fireEvent.dblClick(document.querySelector(`[data-row-id="${SENDER}->${RECEIVER}"]`)!);
        await waitFor(() => {
            expect(screen.getByTestId('link-receiver-params').textContent).not.toBe('');
        });
    }

    it('offers the wired profiles when hs485d names hmw_dimmer_ch_link', async () => {
        setUp('hmw_dimmer_ch_link');
        await openLink();
        const hmw = (JSON.parse(hmwDimmerProfilesRaw) as ReceiverProfiles).senders['KEY_1']!;
        await waitFor(() => {
            expect(profileIds()).toEqual(hmw.filter((entry) => entry.id !== 0).map((entry) => String(entry.id)));
        });
        expect(files).not.toContain('data/profiles/DIMMER.json');
    });

    it('offers no radio profile, and no profile at all, without that id', async () => {
        setUp('');
        await openLink();
        // the load has finished and the receiver's rows are raw: no profile list, no easy form
        await waitFor(() => {
            expect(screen.getByTestId('link-receiver-params').textContent).not.toBe('');
        });
        await waitFor(() => {
            expect(profileIds()).toEqual([]);
        });
        expect(screen.queryByTestId('link-easy-form')).toBeNull();
        expect(screen.getByTestId<HTMLInputElement>('link-expert').checked).toBe(true);
        expect(files).not.toContain('data/profiles/DIMMER.json');
    });
});
