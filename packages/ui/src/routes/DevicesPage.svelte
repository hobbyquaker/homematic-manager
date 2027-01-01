<script lang="ts">
    import type {DeviceDescription, SmokeGroup} from '@homematic-manager/core';
    import {
        canPairDevices,
        decodeDeviceFlags,
        decodeDirection,
        decodeRxMode,
        deviceAddress,
        hmipSmokeGroups,
        isChannelAddress,
        isChannelDescription,
        isDeviceAddress,
        isMaintenanceAddress,
        isRoaming,
        isSmokeDetectorChannel,
        isSmokeGroupAddress,
        lowestFreeSmokeGroup,
        offersConfigMaintenance,
        offersMethod,
        parseRoles,
        receiverLabel,
        smokeGroupAddress,
        smokeGroupDescription,
        smokeTeams,
        teamDeviceOf,
    } from '@homematic-manager/core';

    import {untrack} from 'svelte';

    import ContextMenu from 'occulite-ui/components/ContextMenu';
    import type {ContextMenuItem} from 'occulite-ui';
    import DataTable from 'occulite-ui/components/DataTable';
    import DeviceImage from '../lib/components/DeviceImage.svelte';
    import RouterBadge from '../lib/components/RouterBadge.svelte';
    import ServiceBadge from '../lib/components/ServiceBadge.svelte';
    import {ICON_COLUMN_WIDTH} from '../lib/components/metrics.js';
    import PrimaryToolbarButton from 'occulite-ui/components/PrimaryToolbarButton';
    import ToolbarButton from 'occulite-ui/components/ToolbarButton';
    import type {DataTableColumn} from 'occulite-ui/table';
    import {getStores} from '../lib/stores/context.js';
    import {STORE_INTERFACE} from '../lib/stores/routing.js';
    import {isHmipInterface} from '../lib/stores/suppression.js';
    import {
        FIRMWARE_COLUMN_WIDTH,
        firmwareCell,
        offeredParamsets,
        offersAllMaster,
        offersRepair,
        PARAMSETS_COLUMN_WIDTH,
        SERVICE_MARKS_COLUMN_WIDTH,
        serviceMarks,
        serviceMessageExplanation,
        type OfferedParamsets,
        type ServiceMark,
    } from '../lib/util/deviceGrid.js';
    import {
        channelNames,
        channelVisible,
        deviceMatches,
        deviceNames,
        indentedLabel,
        type TaxonomyId,
    } from '../lib/util/taxonomy.js';
    import type {AssignTarget} from '../lib/util/assignment.js';
    import {formatDateTime} from '../lib/util/format.js';

    import AddLinkDialog from './links/AddLinkDialog.svelte';
    import SmokeGroupDialog from './devices/SmokeGroupDialog.svelte';
    import TeamDialog from './devices/TeamDialog.svelte';
    import AllMasterDialog from './paramset/AllMasterDialog.svelte';
    import ParamsetDialog from './paramset/ParamsetDialog.svelte';

    import AddDeviceDialog from './devices/AddDeviceDialog.svelte';
    import AssignDialog from './devices/AssignDialog.svelte';
    import DeleteDeviceDialog from './devices/DeleteDeviceDialog.svelte';
    import RenameDialog from './devices/RenameDialog.svelte';
    import RepairConfigDialog from './devices/RepairConfigDialog.svelte';
    import ReplaceDeviceDialog from './devices/ReplaceDeviceDialog.svelte';

    const stores = getStores();
    const t = stores.i18n.t;

    let selected = $state<string[]>([]);
    let expanded = $state<string[]>([]);

    let menuOpen = $state(false);
    let menuX = $state(0);
    let menuY = $state(0);
    let menuAddress = $state('');

    let renameOpen = $state(false);
    let deleteOpen = $state(false);
    let replaceOpen = $state(false);
    let repairOpen = $state(false);
    let addOpen = $state(false);
    let actionAddress = $state('');
    /** #25: the create-link dialog, opened from here with the channel already chosen. */
    let addLinkOpen = $state(false);
    let linkSenders = $state<string[]>([]);
    let linkReceivers = $state<string[]>([]);
    /** #97: the team dialog, for a channel that carries a TEAM_TAG. */
    let teamOpen = $state(false);
    /** Task 58: the members dialog of a smoke group row; `smokeGroupNew` is *New* on HmIP. */
    let smokeGroupOpen = $state(false);
    let smokeGroupAddressOpen = $state('');
    let smokeGroupNew = $state<SmokeGroup | undefined>(undefined);

    let paramsetOpen = $state(false);
    let paramsetAddress = $state('');
    let paramsetName = $state('MASTER');
    /** Task 150: the MASTER paramsets of a device and all its channels. */
    let allMasterOpen = $state(false);
    let allMasterAddress = $state('');

    /** Task 25: the assign dialog for the selection. */
    let assignOpen = $state(false);
    /** Task 86: the side of the dialog - rooms, functions - or the name that gets the focus. */
    let assignFocus = $state<TaxonomyId | 'name'>('room');
    let assignRefs = $state<AssignTarget[]>([]);
    /** The one row's address when the dialog is for one row, whose name it then edits too; `''` for several. */
    let assignAddress = $state('');
    /** The filter above the grid: a node path per taxonomy, `''` for everything. */
    let roomFilter = $state('');
    let functionFilter = $state('');

    const interfaceName = $derived(stores.app.selectedInterface);
    const interfaceType = $derived(stores.interfaces.typeOf(interfaceName));
    const index = $derived(stores.devices.index(interfaceName));
    // ---------------------------------------------------------------- smoke groups (task 58)

    const isHmip = $derived(isHmipInterface(interfaceName, interfaceType));
    /** The smoke channels of an HmIP interface; their MASTER carries `GROUP_1` … `GROUP_8`. */
    const smokeChannels = $derived(
        isHmip && index !== undefined
            ? index
                  .channels()
                  .filter((channel) => isSmokeDetectorChannel(channel))
                  .map((channel) => channel.ADDRESS)
            : [],
    );

    // the memberships follow the index: a detector that arrived is read, one that left is forgotten,
    // and nothing is asked for while the set of detectors is the one already known. The call is
    // untracked: `sync` reads the store's memberships to see what is missing and writes them when
    // the answers arrive, and an effect that depends on what it writes is a loop Svelte refuses
    // (effect_update_depth_exceeded, found by the demo's three HmIP-SWSD).
    $effect(() => {
        if (interfaceName === '' || index === undefined || !isHmip) {
            return;
        }
        const name = interfaceName;
        const channels = smokeChannels;
        untrack(() => void stores.smokeGroups.sync(name, channels));
    });

    // Task 97: which devices route for others, for the marker in the TYPE cell. Read once per
    // device (channel 0's MASTER description and values, both from hmipserver's cache - no frame
    // on air); a device that arrives later is read when the list changes, the rest is not asked again.
    const isHmipRadio = $derived(interfaceType === 'HmIP-RF');
    $effect(() => {
        if (interfaceName === '' || index === undefined || !isHmipRadio) {
            return;
        }
        const name = interfaceName;
        untrack(() => void stores.routers.ensure(name));
    });

    const memberships = $derived(stores.smokeGroups.of(interfaceName));
    /** Every smoke group of this interface: the BidCos teams, then the HmIP groups with a member. */
    const smokeGroups = $derived<SmokeGroup[]>(
        index === undefined ? [] : [...smokeTeams(index), ...(isHmip ? hmipSmokeGroups(memberships) : [])],
    );
    const smokeGroupByAddress = $derived<Record<string, SmokeGroup>>(
        Object.fromEntries(smokeGroups.map((group) => [group.address, group])),
    );
    /** The HmIP groups have no device of their own; the teams are in `listDevices` already. */
    const smokeGroupRows = $derived(
        smokeGroups.filter((group) => group.kind === 'hmip').map((group) => smokeGroupDescription(group.number ?? 0)),
    );
    const freeSmokeGroup = $derived(lowestFreeSmokeGroup(memberships));

    function isSmokeGroupRow(address: string): boolean {
        return address in smokeGroupByAddress;
    }

    /** The member channels of a group row, the ones the index knows. */
    function smokeGroupMembers(address: string): DeviceDescription[] {
        return (smokeGroupByAddress[address]?.members ?? [])
            .map((member) => index?.get(member))
            .filter((channel): channel is DeviceDescription => channel !== undefined);
    }

    /** The groups a detector channel is in, by name: its team, its `GROUP_n`. */
    function smokeGroupNamesOf(channel: string): string[] {
        const names: string[] = [];
        const team = index === undefined ? undefined : teamDeviceOf(index, channel);
        if (team !== undefined) {
            names.push(stores.nameOf(team));
        }
        for (const number of memberships[channel] ?? []) {
            names.push(t('Smoke group {n}', {n: number}));
        }
        return names;
    }

    /** The Group column: a group row counts its detectors, a detector names its groups. */
    function smokeGroupText(row: DeviceDescription): string {
        const group = smokeGroupByAddress[row.ADDRESS];
        if (group !== undefined) {
            return t('{count} detectors', {}, group.members.length);
        }
        const channels = isDeviceAddress(row.ADDRESS)
            ? stores.devices.channels(interfaceName, row.ADDRESS).map((channel) => channel.ADDRESS)
            : [row.ADDRESS];
        return [...new Set(channels.flatMap((channel) => smokeGroupNamesOf(channel)))].join(', ');
    }

    /** The Name column: an HmIP group has no name anywhere, so it is its number. */
    function nameOfRow(address: string): string {
        const number = smokeGroupByAddress[address]?.number;
        return isSmokeGroupAddress(address) && number !== undefined
            ? t('Smoke group {n}', {n: number})
            : stores.nameOf(address);
    }

    /**
     * The Msgs marks of a row. A synthesised HmIP group row has no messages of its own; it shows
     * its members' - a `GROUP_n` written to a battery device is *configuration pending* until the
     * detector has picked it up, and that belongs beside the group.
     */
    function marksOf(row: DeviceDescription): ServiceMark[] {
        if (!isSmokeGroupAddress(row.ADDRESS)) {
            return serviceMarks(row.ADDRESS, messages);
        }
        const marks: Record<string, ServiceMark> = {};
        for (const member of smokeGroupMembers(row.ADDRESS)) {
            for (const mark of serviceMarks(deviceAddress(member.ADDRESS), messages, 99)) {
                marks[mark.datapoint] = mark;
            }
        }
        return Object.values(marks);
    }

    /** A synthesised group row wears its detectors' picture; there is no device to show. */
    function smokeGroupImageType(address: string): string {
        return smokeGroupMembers(address)[0]?.PARENT_TYPE ?? 'HmIP-SWSD';
    }

    function openSmokeGroup(address: string): void {
        smokeGroupNew = undefined;
        smokeGroupAddressOpen = address;
        smokeGroupOpen = true;
    }

    /** *New* on HmIP: the lowest free number, with nobody in it yet. */
    function newSmokeGroup(): void {
        if (freeSmokeGroup === undefined) {
            return;
        }
        smokeGroupNew = {
            address: smokeGroupAddress(freeSmokeGroup),
            kind: 'hmip',
            number: freeSmokeGroup,
            members: [],
        };
        smokeGroupAddressOpen = '';
        smokeGroupOpen = true;
    }

    const smokeGroupDialogTarget = $derived(
        smokeGroupNew ?? (smokeGroupAddressOpen === '' ? undefined : smokeGroupByAddress[smokeGroupAddressOpen]),
    );

    const canNewSmokeGroup = $derived(isHmip && smokeChannels.length > 0 && freeSmokeGroup !== undefined);
    const newSmokeGroupReason = $derived(
        !isHmip
            ? t('Only available on HmIP interfaces')
            : smokeChannels.length === 0
              ? t('This interface has no smoke detector')
              : t('All eight smoke groups are in use'),
    );

    /** Task 58: the smoke group rows come first, as rfd's `*` team devices sort first anyway. */
    const allDevices = $derived([...smokeGroupRows, ...stores.devices.devices(interfaceName)]);
    const messages = $derived(stores.serviceMessages.of(interfaceName));
    /** The BidCos interfaces of this process, for the names of the receivers (B-2). */
    const gateways = $derived(stores.radio.gateways(interfaceName));

    /** B-104: what this view reads by itself, it reads only from an interface the system has. */
    const readable = $derived(stores.interfaces.readable(interfaceName));

    $effect(() => {
        if (interfaceType === 'BidCos-RF' && readable) {
            void stores.radio.ensureGateways(interfaceName);
        }
    });

    // A selection, the expanded rows and the room/function filter belong to the interface they were
    // made on (B-1: state that outlives an interface switch is what emptied the grid). #143: the
    // room and the function filter were the two that still survived it - they are applied to the
    // rows before the table sees them, so the table's own "0 von 31" could not report them either,
    // and a device grid narrowed to a room of BidCos-RF was simply empty on VirtualDevices, whose
    // groups are in no room at all.
    $effect(() => {
        void interfaceName;
        selected = [];
        expanded = [];
        roomFilter = '';
        functionFilter = '';
    });

    // ---------------------------------------------------------------- rooms and functions

    const taxonomy = $derived(stores.taxonomy);
    const roomOptions = $derived(taxonomy.options('room'));
    const functionOptions = $derived(taxonomy.options('function'));
    /** The active filter targets; a parent node matches everything below it. */
    const filterTargets = $derived([roomFilter, functionFilter].filter((target) => target !== ''));

    $effect(() => {
        // a node that was deleted while it was the filter: back to everything, not to an empty grid
        if (roomFilter !== '' && !roomOptions.some((option) => option.path === roomFilter)) {
            roomFilter = '';
        }
        if (functionFilter !== '' && !functionOptions.some((option) => option.path === functionFilter)) {
            functionFilter = '';
        }
    });

    function refOf(address: string): string {
        return taxonomy.refOf(interfaceName, address);
    }

    function viewOf(address: string) {
        return taxonomy.view(refOf(address));
    }

    function channelViewsOf(device: DeviceDescription) {
        return stores.devices.channels(interfaceName, device.ADDRESS).map((channel) => viewOf(channel.ADDRESS));
    }

    /** What the grid prints: the leaf names, for a device its own and its channels', for a channel its device's too. */
    function taxonomyText(row: DeviceDescription, enumId: TaxonomyId): string {
        const names = isDeviceAddress(row.ADDRESS)
            ? deviceNames(viewOf(row.ADDRESS), channelViewsOf(row), enumId)
            : channelNames(refOf(row.ADDRESS), viewOf(row.ADDRESS), viewOf(row.PARENT ?? ''), enumId);
        return names.join(', ');
    }

    /**
     * The filter is applied to the rows before the table sees them, so the per-column text filters
     * and the sort work on what is left. A device stays when it or any of its channels is in the
     * target; under it only the channels that are (or all of them when the device itself is).
     */
    const devices = $derived(
        filterTargets.length === 0
            ? allDevices
            : allDevices.filter((device) =>
                  filterTargets.every((target) =>
                      isSmokeGroupAddress(device.ADDRESS)
                          ? // task 58: a synthesised group row is where its detectors are
                            smokeGroupMembers(device.ADDRESS).some((member) => memberVisible(member, target))
                          : deviceMatches(viewOf(device.ADDRESS), channelViewsOf(device), target),
                  ),
              ),
    );

    /** A member channel under a group row follows its own device through the filter. */
    function memberVisible(member: DeviceDescription, target: string): boolean {
        return channelVisible(viewOf(member.ADDRESS), viewOf(deviceAddress(member.ADDRESS)), target);
    }

    /**
     * #25: the link count in the channel grid needs the links of this interface to be loaded - not
     * of one the system does not have, and a read that failed is not repeated from here (B-104).
     */
    $effect(() => {
        if (readable) {
            void stores.links.ensure(interfaceName);
        }
    });

    /**
     * hmipserver empties its device cache on every `init` and re-sends the whole list (eq-3/occu#45,
     * found in task 4), so an empty grid right after connecting is a normal transient state. It is
     * only "no devices" once a `listDevices` has really answered with nothing, which is what
     * `loading` distinguishes.
     */
    const emptyText = $derived(
        stores.devices.isLoading(interfaceName)
            ? t('Loading Homematic Manager...')
            : // #143: a read that failed leaves no index, exactly like one that has not started.
              // Saying "loading" for both left the grid claiming to be busy for good.
              stores.devices.hasFailed(interfaceName)
              ? t('The device list could not be read - press Refresh to try again')
              : index === undefined
                ? t('Loading Homematic Manager...')
                : allDevices.length > 0
                  ? // #143: the interface *has* reported devices, the room or function filter above the
                    // grid is hiding them. Saying the opposite is what sends somebody hunting for a
                    // fault in the interface.
                    t('No device matches the room or function filter')
                  : t('No devices - the interface has not reported any yet'),
    );

    // ---------------------------------------------------------------- selection

    const one = $derived(selected.length === 1 ? (selected[0] ?? '') : '');
    const oneDevice = $derived(one !== '' && isDeviceAddress(one) ? one : '');
    /** Channels the toolbar may act on: never a device, never the `:0` maintenance channel. */
    const channelSelection = $derived(
        selected.filter((address) => !isDeviceAddress(address) && !isMaintenanceAddress(address)),
    );
    /**
     * The `:0` maintenance channel has no name of its own to change; 2.x greyed rename out there.
     * A synthesised HmIP smoke group row (task 58) has nowhere to keep a name either.
     */
    function renamable(address: string): boolean {
        return address !== '' && !isMaintenanceAddress(address) && !isSmokeGroupAddress(address);
    }
    const canRename = $derived(renamable(one));
    /**
     * `DontDelete` is set on the CCU's own virtual devices and on everything the interface refuses
     * to remove; 2.x greyed delete, replace and rename out for those rows.
     */
    const dontDelete = $derived(oneDevice !== '' && decodeDeviceFlags(index?.get(oneDevice)?.FLAGS).dontDelete);
    /**
     * Task 101: the central's radio module (HmIP-CCU3, RPI-RF-MOD, HmIP-RFUSB) is never deleted or
     * replaced, whatever its flags say - the WebUI offers neither since OpenCCU-Base #210.
     */
    const radioModule = $derived(oneDevice !== '' && (index?.isRadioModule(oneDevice) ?? false));
    /** Task 58: a synthesised smoke group row is no device the interface could delete or replace. */
    const realDevice = $derived(oneDevice !== '' && !isSmokeGroupAddress(oneDevice) ? oneDevice : '');
    const listedMethods = $derived(readable ? stores.interfaces.methodsOf(interfaceName) : undefined);
    const canDelete = $derived(
        realDevice !== '' && !dontDelete && !radioModule && offersMethod(interfaceType, 'deleteDevice', listedMethods),
    );
    const canReplace = $derived(
        realDevice !== '' && !dontDelete && !radioModule && offersMethod(interfaceType, 'replaceDevice', listedMethods),
    );
    /** B-107: an addon's interface (Logic's) has no `reportValueUsage`, and says so in its method list. */
    const offersUsage = $derived(offersMethod(interfaceType, 'reportValueUsage', listedMethods));
    const isBidcos = $derived(interfaceType.startsWith('BidCos'));
    /**
     * `restoreConfigToDevice` and `clearConfigCache` are BidCos methods, as the 2.x menu classes
     * said - and task 115: only where the interface lists them. hs485d of an eQ-3 CCU3 has neither.
     */
    const canRestore = $derived(
        offersConfigMaintenance(interfaceName, interfaceType, 'restoreConfigToDevice', listedMethods),
    );
    const canClear = $derived(offersConfigMaintenance(interfaceName, interfaceType, 'clearConfigCache', listedMethods));
    /** Why a maintenance entry is greyed out: no device, no BidCos, or a process without the method. */
    function maintenanceReason(offered: boolean): string {
        if (offered) {
            return reasonFor('device');
        }
        return isBidcos ? t('This interface does not offer this method') : reasonFor('bidcos');
    }
    /**
     * Task 28: VirtualDevices and CUxD have no install mode, so there is nothing to pair there - nor
     * on an interface whose method list lacks `setInstallMode` (B-107: Logic's variables and programs).
     */
    const canPair = $derived(canPairDevices(interfaceType, listedMethods));

    function reasonFor(kind: 'device' | 'channel' | 'delete' | 'replace' | 'remove' | 'bidcos'): string {
        // B-107: a device that could go, on an interface without the method
        if (
            (kind === 'replace' || kind === 'remove') &&
            realDevice !== '' &&
            !dontDelete &&
            !radioModule &&
            !offersMethod(interfaceType, kind === 'replace' ? 'replaceDevice' : 'deleteDevice', listedMethods)
        ) {
            return t('This interface does not offer this method');
        }
        switch (kind === 'replace' || kind === 'remove' ? 'delete' : kind) {
            case 'device':
                return t('Select a device');
            case 'channel':
                return t('Select one or more channels');
            case 'delete':
                return radioModule
                    ? t("The central's radio module cannot be deleted or replaced")
                    : dontDelete
                      ? t('This device carries the DontDelete flag')
                      : t('Select a device');
            case 'bidcos':
                return t('Only available on BidCos interfaces');
        }
    }

    // ---------------------------------------------------------------- columns

    /**
     * The columns of the 2.7 device grid, in its order: icon, Name, ADDRESS, Msgs, TYPE, SUBTYPE,
     * FIRMWARE, PARAMSETS, FLAGS, RX_MODE. `initDaemon` hid SUBTYPE for everything but HmIP and
     * RX_MODE for BidCos-Wired; the same rules apply here.
     */
    const columns = $derived<DataTableColumn<DeviceDescription>[]>([
        {
            key: 'icon',
            label: '',
            width: ICON_COLUMN_WIDTH,
            fixed: true,
            sortable: false,
            filterable: false,
            align: 'center',
            value: () => '',
        },
        // Task 47: both carry the copy button, the full name and the address whatever the cell shows
        {key: 'name', label: t('Name'), width: 170, copy: 'name', value: (device) => nameOfRow(device.ADDRESS)},
        {key: 'ADDRESS', label: 'ADDRESS', width: 150, mono: true, copy: 'address'},
        // Task 25: the taxonomy of the store, as the arrays of names ReGa's rooms always were;
        // task 85: a double click on the cell opens its dialog for the row
        {
            key: 'rooms',
            label: t('Rooms'),
            width: 120,
            value: (device) => taxonomyText(device, 'room'),
            onactivate: (device) => openAssignFor('room', device.ADDRESS),
        },
        {
            key: 'functions',
            label: t('Functions'),
            width: 110,
            value: (device) => taxonomyText(device, 'function'),
            onactivate: (device) => openAssignFor('function', device.ADDRESS),
        },
        // Task 58: which smoke group a detector is in, and how many detectors a group has. Only
        // where the interface has a smoke group at all - a BidCos team or an HmIP GROUP_n in use.
        {
            key: 'smokeGroup',
            label: t('Smoke group'),
            width: 150,
            // the members button of a group row must stay clickable however the window squeezes
            // the grid (B-35): not narrower than the button and a two-digit count
            minWidth: 70,
            keepMinWidth: true,
            hidden: smokeGroups.length === 0,
            value: (device) => smokeGroupText(device),
        },
        {
            // B-34: two marks and the repair button fit, and it can be dragged wider. Not narrower than
            // they are, like PARAMSETS (B-35): a squeezed repair button slides under the next cell,
            // where its click is lost. A cell cut off after all shows its content as a tooltip (task 42)
            key: 'msgs',
            label: 'Msgs',
            width: SERVICE_MARKS_COLUMN_WIDTH,
            minWidth: SERVICE_MARKS_COLUMN_WIDTH,
            keepMinWidth: true,
            align: 'center',
            filterable: false,
            sortable: false,
            value: (device) =>
                marksOf(device)
                    .map((mark) => mark.datapoint)
                    .join(' '),
        },
        {key: 'TYPE', label: 'TYPE', width: 150},
        {key: 'SUBTYPE', label: 'SUBTYPE', width: 90, hidden: interfaceType !== 'HmIP-RF'},
        {
            key: 'FIRMWARE',
            label: 'FIRMWARE',
            // B-93: the version and the Install button side by side, not narrower than they are - a
            // squeezed column hid the button, the one thing in it to click (as B-35 for PARAMSETS)
            width: FIRMWARE_COLUMN_WIDTH,
            minWidth: FIRMWARE_COLUMN_WIDTH,
            keepMinWidth: true,
            value: (device) => `${device.FIRMWARE ?? ''} ${device.AVAILABLE_FIRMWARE ?? ''}`.trim(),
        },
        {
            key: 'PARAMSETS',
            label: 'PARAMSETS',
            // the buttons in this cell do not shrink with the window: a column that is squeezed
            // below them puts the VALUES button under the next cell, where a click never lands
            // (found by the e2e suite when the rooms and functions columns arrived, task 25). So
            // neither the window nor a drag makes it narrower than they are; wider it can be (B-35, #157).
            width: PARAMSETS_COLUMN_WIDTH,
            minWidth: PARAMSETS_COLUMN_WIDTH,
            keepMinWidth: true,
            sortable: false,
            value: (device) => paramsetsOf(device).names.join(' '),
        },
        {
            key: 'FLAGS',
            label: 'FLAGS',
            width: 130,
            value: (device) => decodeDeviceFlags(device.FLAGS).labels.join(' '),
        },
        {
            // Forum report against beta.5 (BUGS.md B-2, #142): which receiver a BidCos-RF device
            // is routed through is what a user with LAN gateways looks for first, and 2.7 had this
            // column commented out. The value is the receiver's name as `listBidcosInterfaces`
            // describes it (the CCU's own module, a named LAN gateway) and its serial otherwise;
            // the cell adds a mark when ROAMING is on. BidCos-RF only: HmIP and Wired have no
            // receivers.
            key: 'INTERFACE',
            label: 'INTERFACE',
            width: 130,
            hidden: interfaceType !== 'BidCos-RF',
            value: (device) => receiverLabel(device, gateways),
        },
        {
            key: 'RX_MODE',
            label: 'RX_MODE',
            width: 130,
            hidden: interfaceType === 'BidCos-Wired',
            value: (device) => decodeRxMode(device.RX_MODE).join(' '),
        },
    ]);

    /**
     * The channel sub-grid of 2.7 (`subGridChannels`, homematic-manager.js:1321): Name, ADDRESS,
     * TYPE, DIRECTION, PARAMSETS, FLAGS and - on BidCos-RF only - AES_ACTIVE.
     */
    const subColumns = $derived<DataTableColumn<DeviceDescription>[]>([
        {key: 'name', label: t('Name'), width: 170, copy: 'name', value: (channel) => stores.nameOf(channel.ADDRESS)},
        {key: 'ADDRESS', label: 'ADDRESS', width: 150, mono: true, copy: 'address'},
        {
            key: 'rooms',
            label: t('Rooms'),
            width: 120,
            value: (channel) => taxonomyText(channel, 'room'),
            onactivate: (channel) => openAssignFor('room', channel.ADDRESS),
        },
        {
            key: 'functions',
            label: t('Functions'),
            width: 110,
            value: (channel) => taxonomyText(channel, 'function'),
            onactivate: (channel) => openAssignFor('function', channel.ADDRESS),
        },
        {
            key: 'smokeGroup',
            label: t('Smoke group'),
            width: 150,
            hidden: smokeGroups.length === 0,
            value: (channel) => smokeGroupText(channel),
        },
        {key: 'TYPE', label: 'TYPE', width: 150},
        {key: 'DIRECTION', label: 'DIRECTION', width: 100, value: (channel) => decodeDirection(channel.DIRECTION)},
        {
            key: 'PARAMSETS',
            label: 'PARAMSETS',
            // the device's column: a key both depths share is one track, sized from the head
            width: PARAMSETS_COLUMN_WIDTH,
            minWidth: PARAMSETS_COLUMN_WIDTH,
            keepMinWidth: true,
            sortable: false,
            value: (channel) => paramsetsOf(channel).names.join(' '),
        },
        {
            key: 'FLAGS',
            label: 'FLAGS',
            width: 130,
            value: (channel) => decodeDeviceFlags(channel.FLAGS).labels.join(' '),
        },
        {
            // Issue #25 asks for the direct links to be *shown* in the Devices tab as well as
            // created there. A count is what fits in a grid; the context menu opens the list.
            // B-35: resizable like any text column; three digits fit the grid's own minimum.
            key: 'links',
            label: t('Links'),
            width: 60,
            align: 'right',
            filterable: false,
            value: (channel) => {
                const count = stores.links.forAddress(interfaceName, channel.ADDRESS).length;
                return count === 0 ? '' : count;
            },
        },
        {
            key: 'AES_ACTIVE',
            label: 'AES_ACTIVE',
            width: 90,
            hidden: interfaceType !== 'BidCos-RF',
            value: (channel) => (channel.AES_ACTIVE ? '🔑' : ''),
        },
    ]);

    /**
     * B-33: the paramsets a row offers - what it lists, where the description has parameters. The
     * store keeps the answer per paramset identity, so a hundred channels of one kind cost one
     * `getParamsetDescription`, and only for the rows that are drawn.
     */
    function paramsetsOf(row: DeviceDescription): OfferedParamsets {
        const parent = isDeviceAddress(row.ADDRESS) ? undefined : index?.parentOf(row.ADDRESS);
        // Task 26: the MASTER dialog of an HmIP channel 0 also carries the suppression rows of its
        // service messages, which come from VALUES - an empty MASTER there still has something to show
        const suppressible = isHmipInterface(interfaceName, interfaceType) && isMaintenanceAddress(row.ADDRESS);
        // the maintainer's decision on B-33: no SERVICE button on a channel, channel 0 included
        const channel = isChannelAddress(row.ADDRESS) || isChannelDescription(row);
        return offeredParamsets(
            row.PARAMSETS,
            (name) => {
                const content = stores.paramsets.contentOf(interfaceName, row, name, parent);
                if (name !== 'MASTER' || content !== 'empty' || !suppressible) {
                    return content;
                }
                return stores.paramsets.contentOf(interfaceName, row, 'VALUES', parent, 'service-messages');
            },
            {channel, radioModule: index?.isRadioModule(row.ADDRESS) ?? false},
        );
    }

    /** Task 150: does this device row offer "All MASTER"? Never a channel, nor a smoke group's own row. */
    function allMasterOf(row: DeviceDescription): {offered: boolean; pending: boolean} {
        if (!isDeviceAddress(row.ADDRESS) || isChannelDescription(row) || isSmokeGroupAddress(row.ADDRESS)) {
            return {offered: false, pending: false};
        }
        return offersAllMaster(
            stores.devices.channels(interfaceName, row.ADDRESS),
            (channel) => stores.paramsets.contentOf(interfaceName, channel, 'MASTER', row),
            index?.isRadioModule(row.ADDRESS) ?? false,
        );
    }

    function openAllMaster(address: string): void {
        allMasterAddress = address;
        allMasterOpen = true;
    }

    /** #25: what a channel may be in a link, from its roles - the same rule the Links tab uses. */
    function linkRolesOf(address: string): {canSend: boolean; canReceive: boolean; links: number} {
        const channel = index?.get(address);
        return {
            canSend: parseRoles(channel?.LINK_SOURCE_ROLES).length > 0,
            canReceive: parseRoles(channel?.LINK_TARGET_ROLES).length > 0,
            links: stores.links.forAddress(interfaceName, address).length,
        };
    }

    /**
     * The sub-rows of a device: its channels. A smoke group row (task 58) also lists its member
     * channels - the detectors of a BidCos team below the team's own `:0` and `:1`, the detectors
     * of an HmIP group on their own, the synthesised row having no channels.
     */
    function channelsOf(device: DeviceDescription): DeviceDescription[] {
        const channels = stores.devices.channels(interfaceName, device.ADDRESS);
        const members = isSmokeGroupRow(device.ADDRESS) ? smokeGroupMembers(device.ADDRESS) : [];
        if (filterTargets.length === 0) {
            return [...channels, ...members];
        }
        const deviceView = viewOf(device.ADDRESS);
        return [
            ...channels.filter((channel) =>
                filterTargets.every((target) => channelVisible(viewOf(channel.ADDRESS), deviceView, target)),
            ),
            ...members.filter((member) => filterTargets.every((target) => memberVisible(member, target))),
        ];
    }

    /**
     * One row for the assign dialog: its ref, and for a device the refs of its channels - a device is
     * shown in a room when its channels are (task 49), and taken out of it with them.
     */
    function assignTargetOf(address: string): AssignTarget {
        return {
            ref: refOf(address),
            channels: isDeviceAddress(address)
                ? stores.devices.channels(interfaceName, address).map((channel) => refOf(channel.ADDRESS))
                : [],
        };
    }

    /**
     * Task 86: the one dialog for rooms, functions and - for a single row - the name, opened on the side
     * that was asked for. The toolbar buttons work on the selection, the menu entries on the selection
     * when it holds the row the menu was opened on and on that row alone otherwise.
     */
    function openAssignRows(focus: TaxonomyId, rows: readonly string[]): void {
        if (rows.length === 0) {
            return;
        }
        assignFocus = focus;
        assignRefs = rows.map((entry) => assignTargetOf(entry));
        assignAddress = rows.length === 1 ? (rows[0] ?? '') : '';
        assignOpen = true;
    }

    function openAssign(enumId: TaxonomyId, address?: string): void {
        openAssignRows(enumId, address === undefined || selected.includes(address) ? selected : [address]);
    }

    /**
     * Task 85: a double click on a Rooms or Functions cell. The dialog is for the row under the
     * pointer alone - the two clicks in front of it have reduced the selection to that row anyway,
     * unless a modifier was held, and one row is what the double click points at. Nothing while the
     * store takes no writes, as the menu entries are disabled then.
     */
    function openAssignFor(enumId: TaxonomyId, address: string): void {
        if (!taxonomy.writable) {
            return;
        }
        openAssignRows(enumId, [address]);
    }

    const canAssign = $derived(selected.length > 0 && taxonomy.writable);
    const assignReason = $derived(
        !taxonomy.available
            ? t('No store connected')
            : !taxonomy.writable
              ? t('The store does not take writes')
              : t('Select one or more rows'),
    );

    // ---------------------------------------------------------------- firmware

    /**
     * Task 93: the width of the firmware column's version slot, in `ch`, at least three characters.
     * With tabular figures a digit is one `ch` and a dot less, so the label or button after it starts
     * at one x in every row without a wide gap after `1.4`.
     *
     * B-93: the longest version of the rows that show a label or a button, not of the whole table -
     * one long version without either (the radio module's `3.89.11.20260919` on BidCos) pushed every
     * Install button far from its version and out of the column.
     */
    const firmwareSlot = $derived(
        Math.max(
            3,
            ...devices.map((device) => {
                const cell = firmwareOf(device);
                return cell.busy || cell.action !== undefined || cell.status !== undefined ? cell.firmware.length : 0;
            }),
        ),
    );

    /** A device is "update pending" when one of its channels reports the service message. */
    function updatePending(address: string): boolean {
        return serviceMarks(address, messages, 99).some((mark) => mark.datapoint === 'UPDATE_PENDING');
    }

    function firmwareOf(device: DeviceDescription) {
        return firmwareCell(device, {
            busy: stores.devices.firmwareBusy.includes(device.ADDRESS),
            updatePending: updatePending(device.ADDRESS),
        });
    }

    async function startFirmware(device: DeviceDescription): Promise<void> {
        const cell = firmwareOf(device);
        if (cell.action === 'install') {
            await stores.devices.installFirmware(interfaceName, device.ADDRESS);
        } else if (cell.action === 'update') {
            await stores.devices.updateFirmware(interfaceName, [device.ADDRESS]);
        }
    }

    /**
     * While an update is in flight the grid re-reads the device list, because neither rfd nor
     * hmipserver pushes a `newDevices` when only the firmware changed. The pace is the store's
     * (B-92): fast for an install, slow for hmipserver's background transfer, not at all for a
     * device that merely waits for the user to install. The poll stops by itself as soon as
     * nothing is pending any more.
     */
    $effect(() => {
        const name = interfaceName;
        const every = name === '' ? 0 : stores.devices.firmwarePollMs(name);
        if (every <= 0) {
            return;
        }
        const timer = setInterval(() => {
            void stores.devices.load(name, {refresh: true});
        }, every);
        return () => {
            clearInterval(timer);
        };
    });

    // ---------------------------------------------------------------- actions

    function openRename(address: string): void {
        actionAddress = address;
        renameOpen = true;
    }

    function openDelete(address: string): void {
        actionAddress = address;
        deleteOpen = true;
    }

    function openReplace(address: string): void {
        actionAddress = address;
        replaceOpen = true;
    }

    function openRepair(address: string): void {
        actionAddress = address;
        repairOpen = true;
    }

    /**
     * `reportValueUsage` over every parameter of every selected channel (issue #18, PR #138). 2.x
     * could only do the one channel the grid had selected and refused a device outright; here the
     * multi-selection of the grid is the input and a notice reports how many calls went through.
     */
    async function reportValueUsage(refCounter: number): Promise<void> {
        const addresses = [...channelSelection];
        if (addresses.length === 0) {
            return;
        }
        const done = await stores.devices.reportValueUsage(interfaceName, addresses, refCounter);
        stores.notices.push(
            'info',
            t('reportValueUsage {value}: {count} datapoints on {channels} channels', {
                value: refCounter,
                count: done,
                channels: addresses.length,
            }),
        );
    }

    /** Opens the generic paramset editor. LINK is not reachable from here - it is the Links tab. */
    function openParamset(address: string, name: string): void {
        paramsetAddress = address;
        paramsetName = name;
        paramsetOpen = true;
    }

    function openMenu(row: DeviceDescription, event: MouseEvent): void {
        menuAddress = row.ADDRESS;
        menuX = event.clientX;
        menuY = event.clientY;
        menuOpen = true;
    }

    /** B-33: one entry per paramset the row offers, the same set as its buttons. */
    const menuParamsets = $derived.by((): ContextMenuItem[] => {
        const row = index?.get(menuAddress);
        if (row === undefined) {
            return [];
        }
        const entries = paramsetsOf(row).names.map((name) => ({
            id: `paramset:${name}`,
            label: t(`${name} Paramset`),
        }));
        // beside MASTER, as in the row; first where the device has no MASTER of its own
        return allMasterOf(row).offered
            ? entries.toSpliced(entries[0]?.id === 'paramset:MASTER' ? 1 : 0, 0, {
                  id: 'allMaster',
                  label: t('All MASTER'),
              })
            : entries;
    });

    /**
     * The two 2.7 context menus, merged into one that knows which row it was opened on: the device
     * menu had rename / paramsets / restore / clear / replace / delete, the channel menu rename /
     * reportValueUsage / paramsets, both with the entries greyed out that the row cannot do. B-33:
     * the paramsets are the ones the row offers, not a fixed set per kind of row.
     */
    const menuItems = $derived<ContextMenuItem[]>(
        isSmokeGroupAddress(menuAddress)
            ? // task 58: the synthesised HmIP group row does nothing but hold its members
              [{id: 'smokeGroup', label: `${t('Members')}…`}]
            : isDeviceAddress(menuAddress)
              ? [
                    // task 58: a BidCos team is a device of its own; its members come first
                    ...(isSmokeGroupRow(menuAddress)
                        ? [
                              {id: 'smokeGroup', label: `${t('Members')}…`},
                              {id: 'sep0', separator: true},
                          ]
                        : []),
                    {id: 'rename', label: t('Rename')},
                    ...menuParamsets,
                    {id: 'sep1', separator: true},
                    {
                        id: 'restore',
                        label: t('restoreConfigToDevice'),
                        disabled: !canRestore,
                    },
                    {id: 'clear', label: t('clearConfigCache'), disabled: !canClear},
                    {id: 'repair', label: t('Repair configuration')},
                    {id: 'sep2', separator: true},
                    // Task 25: the selection into a room or a function - one entry each
                    {id: 'assign:room', label: `${t('Assign to room')}…`, disabled: !taxonomy.writable},
                    {id: 'assign:function', label: `${t('Assign to function')}…`, disabled: !taxonomy.writable},
                    {id: 'sep3', separator: true},
                    {
                        id: 'replace',
                        label: t('Replace'),
                        disabled:
                            dontDeleteOf(menuAddress) || !offersMethod(interfaceType, 'replaceDevice', listedMethods),
                    },
                    {
                        id: 'delete',
                        label: t('Delete'),
                        danger: true,
                        disabled:
                            dontDeleteOf(menuAddress) || !offersMethod(interfaceType, 'deleteDevice', listedMethods),
                    },
                ]
              : [
                    {id: 'rename', label: t('Rename'), disabled: !renamable(menuAddress)},
                    {
                        id: 'usage1',
                        label: 'reportValueUsage 1',
                        disabled: isMaintenanceAddress(menuAddress) || !offersUsage,
                    },
                    {
                        id: 'usage0',
                        label: 'reportValueUsage 0',
                        disabled: isMaintenanceAddress(menuAddress) || !offersUsage,
                    },
                    {id: 'sep1', separator: true},
                    ...(menuParamsets.length === 0 ? [] : [...menuParamsets, {id: 'sep2', separator: true}]),
                    {id: 'assign:room', label: `${t('Assign to room')}…`, disabled: !taxonomy.writable},
                    {id: 'assign:function', label: `${t('Assign to function')}…`, disabled: !taxonomy.writable},
                    {id: 'sep3', separator: true},
                    // Issue #25: create a link from here, with this channel already chosen
                    {
                        id: 'link:sender',
                        label: t('Create link as sender'),
                        disabled: !linkRolesOf(menuAddress).canSend,
                    },
                    {
                        id: 'link:receiver',
                        label: t('Create link as receiver'),
                        disabled: !linkRolesOf(menuAddress).canReceive,
                    },
                    {
                        id: 'link:show',
                        label: `${t('Show links')} (${String(linkRolesOf(menuAddress).links)})`,
                        disabled: linkRolesOf(menuAddress).links === 0,
                    },
                    // Issue #97: smoke detectors are not linked, they are in a team
                    {
                        id: 'team',
                        label: t('Team'),
                        disabled: (index?.get(menuAddress)?.TEAM_TAG ?? '') === '',
                    },
                ],
    );

    function dontDeleteOf(address: string): boolean {
        return decodeDeviceFlags(index?.get(address)?.FLAGS).dontDelete || (index?.isRadioModule(address) ?? false);
    }

    async function onMenuSelect(id: string): Promise<void> {
        const address = menuAddress;
        if (id.startsWith('paramset:')) {
            openParamset(address, id.slice('paramset:'.length));
            return;
        }
        if (id === 'assign:room' || id === 'assign:function') {
            openAssign(id === 'assign:room' ? 'room' : 'function', address);
            return;
        }
        switch (id) {
            case 'allMaster':
                openAllMaster(address);
                break;
            case 'link:sender':
                linkSenders = [address];
                linkReceivers = [];
                addLinkOpen = true;
                break;
            case 'link:receiver':
                linkSenders = [];
                linkReceivers = [address];
                addLinkOpen = true;
                break;
            case 'team':
                actionAddress = address;
                teamOpen = true;
                break;
            case 'smokeGroup':
                openSmokeGroup(address);
                break;
            case 'link:show':
                stores.app.linksFilter = address;
                stores.app.setTab('links');
                break;
            case 'rename':
                openRename(address);
                break;
            case 'restore':
                await stores.devices.restoreConfig(interfaceName, address);
                break;
            case 'clear':
                await stores.devices.clearConfigCache(interfaceName, address);
                break;
            case 'repair':
                openRepair(address);
                break;
            case 'replace':
                openReplace(address);
                break;
            case 'delete':
                openDelete(address);
                break;
            case 'usage1':
            case 'usage0':
                await stores.devices.reportValueUsage(interfaceName, [address], id === 'usage1' ? 1 : 0);
                break;
            default:
                break;
        }
    }
</script>

<div class="hmm-page">
    <div class="hmm-page-grid">
        <DataTable
            rows={devices}
            {columns}
            {subColumns}
            getId={(device) => device.ADDRESS}
            subRows={channelsOf}
            bind:selected
            bind:expanded
            scope={interfaceName}
            caption={t('Devices')}
            filterLabel={t('Filter')}
            {emptyText}
            noMatchText={t('No row matches the filter')}
            clearFilterLabel={t('Clear filter')}
            showingText={(shown, total) => t('Showing {shown} of {total}', {shown, total})}
            onrowcontextmenu={openMenu}
            canRename={(row) => renamable(row.ADDRESS)}
            onrename={(row) => openRename(row.ADDRESS)}
            toolbarLabel={t('Devices')}
            countText={t('{count} devices', {}, devices.length)}
            tableId="devices"
            subTableId="devices-channels"
            testId="devices-table"
        >
            {#snippet toolbar()}
                <PrimaryToolbarButton
                    caption={t('Pair device')}
                    icon="+"
                    disabled={!canPair}
                    reason={t('This interface cannot pair devices')}
                    testId="devices-add"
                    onclick={() => (addOpen = true)}
                />
                <ToolbarButton
                    title={t('Rename device')}
                    icon="✎"
                    disabled={!canRename}
                    reason={reasonFor('device')}
                    testId="devices-rename"
                    onclick={() => openRename(one)}
                />
                <ToolbarButton
                    title={t('Assign to room')}
                    icon="⌂"
                    disabled={!canAssign}
                    reason={assignReason}
                    testId="devices-assign-room"
                    onclick={() => openAssign('room')}
                />
                <ToolbarButton
                    title={t('Assign to function')}
                    icon="⚑"
                    disabled={!canAssign}
                    reason={assignReason}
                    testId="devices-assign-function"
                    onclick={() => openAssign('function')}
                />
                <!--
                    2026-09-10: the tree dialog of task 25 is gone - the store has its own pages
                    behind its entry in the interface picker, and this button goes there.
                -->
                <ToolbarButton
                    title={t('Rooms and functions')}
                    icon="⊞"
                    disabled={!taxonomy.available}
                    reason={t('No store connected')}
                    testId="devices-taxonomy"
                    onclick={() => void stores.selectInterface(STORE_INTERFACE)}
                />
                <ToolbarButton
                    title="reportValueUsage 1"
                    icon="⇩"
                    disabled={channelSelection.length === 0 || !offersUsage}
                    reason={offersUsage ? reasonFor('channel') : t('This interface does not offer this method')}
                    testId="devices-usage-1"
                    onclick={() => void reportValueUsage(1)}
                />
                <ToolbarButton
                    title="reportValueUsage 0"
                    icon="⇧"
                    disabled={channelSelection.length === 0 || !offersUsage}
                    reason={offersUsage ? reasonFor('channel') : t('This interface does not offer this method')}
                    testId="devices-usage-0"
                    onclick={() => void reportValueUsage(0)}
                />
                <ToolbarButton
                    title={t('restoreConfigToDevice')}
                    icon="⟲"
                    disabled={oneDevice === '' || !canRestore}
                    reason={maintenanceReason(canRestore)}
                    testId="devices-restore"
                    onclick={() => void stores.devices.restoreConfig(interfaceName, oneDevice)}
                />
                <ToolbarButton
                    title={t('clearConfigCache')}
                    icon="⌫"
                    disabled={oneDevice === '' || !canClear}
                    reason={maintenanceReason(canClear)}
                    testId="devices-clear"
                    onclick={() => void stores.devices.clearConfigCache(interfaceName, oneDevice)}
                />
                <ToolbarButton
                    title={t('Repair configuration')}
                    icon="⚒"
                    disabled={realDevice === ''}
                    reason={reasonFor('device')}
                    testId="devices-repair"
                    onclick={() => openRepair(realDevice)}
                />
                <!-- Task 58: an HmIP smoke group is born when its first detector gets GROUP_n -->
                <ToolbarButton
                    title={t('New smoke group')}
                    icon="◎"
                    disabled={!canNewSmokeGroup}
                    reason={newSmokeGroupReason}
                    testId="devices-smoke-group-new"
                    onclick={newSmokeGroup}
                />
                <ToolbarButton
                    title={t('Replace device')}
                    icon="⇄"
                    disabled={!canReplace}
                    reason={reasonFor('replace')}
                    testId="devices-replace"
                    onclick={() => openReplace(oneDevice)}
                />
                <ToolbarButton
                    title={t('Delete device')}
                    icon="🗑"
                    disabled={!canDelete}
                    reason={reasonFor('remove')}
                    testId="devices-delete"
                    onclick={() => openDelete(oneDevice)}
                />
                <ToolbarButton
                    title={t('Refresh')}
                    icon="⟳"
                    testId="devices-refresh"
                    onclick={() => {
                        void stores.devices.load(interfaceName, {refresh: true});
                        // task 58: the detectors' GROUP_n are read again with the list
                        void stores.smokeGroups.refresh(interfaceName, smokeChannels);
                    }}
                />
            {/snippet}

            {#snippet status()}
                <!--
                    Task 25: the filter by room and by function, which is what the taxonomy is
                    for. A parent node - a floor - matches everything under it.
                -->
                {#if taxonomy.available}
                    <select
                        class="hmm-select hmm-taxonomy-filter"
                        bind:value={roomFilter}
                        aria-label={t('Room')}
                        data-testid="devices-filter-room"
                    >
                        <option value="">{t('All rooms')}</option>
                        {#each roomOptions as option (option.path)}
                            <option value={option.path}>{indentedLabel(option, ' ')}</option>
                        {/each}
                    </select>
                    <select
                        class="hmm-select hmm-taxonomy-filter"
                        bind:value={functionFilter}
                        aria-label={t('Function')}
                        data-testid="devices-filter-function"
                    >
                        <option value="">{t('All functions')}</option>
                        {#each functionOptions as option (option.path)}
                            <option value={option.path}>{indentedLabel(option, ' ')}</option>
                        {/each}
                    </select>
                {/if}
            {/snippet}

            {#snippet cell(row, column, flatRow)}
                {#if column.key === 'icon'}
                    {@const imageType = isSmokeGroupAddress(row.ADDRESS) ? smokeGroupImageType(row.ADDRESS) : row.TYPE}
                    <DeviceImage
                        deviceType={imageType}
                        src={stores.host.deviceImageUrl(imageType)}
                        kind={stores.devices.classOf(imageType)}
                        testId={`device-image-${row.ADDRESS}`}
                    />
                {:else if column.key === 'smokeGroup' && isSmokeGroupRow(row.ADDRESS) && flatRow.depth === 0}
                    <!-- task 58: the members are changed from the group's row. The button comes first
                         so a squeezed column cuts the count, never the button (B-35's lesson). -->
                    <button
                        type="button"
                        class="hmm-inline-button hmm-inline-button-first"
                        data-testid={`smoke-group-members-${row.ADDRESS}`}
                        title={t('Members')}
                        onclick={(event) => {
                            event.stopPropagation();
                            openSmokeGroup(row.ADDRESS);
                        }}>✎</button
                    >
                    <span data-testid={`smoke-group-${row.ADDRESS}`}>{smokeGroupText(row)}</span>
                {:else if column.key === 'msgs' && flatRow.depth === 0}
                    <span class="hmm-msg-cell" data-testid={`msgs-${row.ADDRESS}`}>
                        {#each marksOf(row) as mark (mark.datapoint)}
                            {@const explanation = serviceMessageExplanation(mark.datapoint, !isBidcos)}
                            <ServiceBadge
                                {mark}
                                label={t(mark.label)}
                                title={`${t(mark.label)} (${mark.datapoint} ${mark.address})${mark.since === undefined ? '' : `, ${t('since {time}', {time: formatDateTime(mark.since)})} (${t("The openccu-lite system's clock")})`}${explanation === undefined ? '' : ` — ${t(explanation)}`}`}
                            />
                            {#if offersRepair(mark.datapoint, !isBidcos)}
                                <button
                                    type="button"
                                    class="hmm-inline-button"
                                    data-testid={`repair-${row.ADDRESS}`}
                                    title={t('Repair configuration')}
                                    onclick={(event) => {
                                        event.stopPropagation();
                                        openRepair(row.ADDRESS);
                                    }}>⚒</button
                                >
                            {/if}
                        {/each}
                    </span>
                {:else if column.key === 'FIRMWARE' && flatRow.depth === 0}
                    <!-- task 93: the version in a slot of its own with tabular figures, the label or the
                         button in a second one, so both start at the same x in every row -->
                    {@const cellState = firmwareOf(row)}
                    <!-- a version alone is not held to the slot: the radio module's 3.89.11.20260919 sets no
                         slot width (B-93) and must not be cut to it either -->
                    <span
                        class="hmm-firmware-cell"
                        style:grid-template-columns={cellState.busy ||
                        cellState.action !== undefined ||
                        cellState.status !== undefined
                            ? `${firmwareSlot}ch minmax(0, max-content)`
                            : 'minmax(0, max-content)'}
                        data-testid={`firmware-cell-${row.ADDRESS}`}
                    >
                        <span class="hmm-firmware-version">{cellState.firmware}</span>
                        {#if cellState.busy && cellState.status === undefined}
                            <!-- task 99: asked for, and the interface does not report it yet; once it
                                 does (installing, update pending) its state is shown -->
                            <span
                                class="hmm-firmware-status"
                                title={t('firmware requested hint')}
                                data-testid={`firmware-status-${row.ADDRESS}`}>{t('firmware requested')}</span
                            >
                        {:else if cellState.action && !cellState.busy}
                            <button
                                type="button"
                                class="hmm-inline-button hmm-firmware-action"
                                data-testid={`firmware-${row.ADDRESS}`}
                                title={t('Install firmware {version}', {version: cellState.available ?? ''})}
                                onclick={(event) => {
                                    event.stopPropagation();
                                    void startFirmware(row);
                                }}>{t('install')} {cellState.available ?? ''}</button
                            >
                        {:else if cellState.status}
                            <!-- task 96: the state in the app's words, the percent when openccu-lite reports the transfer -->
                            <span
                                class="hmm-firmware-status"
                                title={t(cellState.hint ?? cellState.status)}
                                data-testid={`firmware-status-${row.ADDRESS}`}
                                >{t(
                                    cellState.status,
                                )}{#if cellState.percent !== undefined}{` · ${String(cellState.percent)} %`}{/if}</span
                            >
                        {/if}
                    </span>
                {:else if column.key === 'PARAMSETS'}
                    <!-- #143: `offeredParamsets` reads the list with `asStringList`: a value that is
                         not a list at all (the group process sends `PARAMSETS` as a string on some
                         boxes) must not throw here - one throw in a reactive grid blanks the whole
                         page. The backend shapes it too; this is the second lock on the same door.
                         B-33: busy while a listed paramset's description is still being asked for. -->
                    {@const offered = paramsetsOf(row)}
                    {@const all = allMasterOf(row)}
                    {#snippet allMasterButton()}
                        <button
                            type="button"
                            class="hmm-inline-button"
                            data-testid={`all-master-${row.ADDRESS}`}
                            title={t('The MASTER paramsets of the device and all its channels in one dialog')}
                            onclick={(event) => {
                                event.stopPropagation();
                                openAllMaster(row.ADDRESS);
                            }}>{t('All MASTER')}</button
                        >
                    {/snippet}
                    <span data-testid={`paramsets-${row.ADDRESS}`} aria-busy={offered.pending || all.pending}>
                        {#if all.offered && offered.names[0] !== 'MASTER'}{@render allMasterButton()}{/if}
                        {#each offered.names as name, position (name)}
                            <button
                                type="button"
                                class="hmm-inline-button"
                                data-testid={`paramset-${row.ADDRESS}-${name}`}
                                onclick={(event) => {
                                    event.stopPropagation();
                                    openParamset(row.ADDRESS, name);
                                }}>{name}</button
                            >
                            {#if all.offered && position === 0 && name === 'MASTER'}{@render allMasterButton()}{/if}
                        {/each}
                    </span>
                {:else if column.key === 'AES_ACTIVE'}
                    {#if row.AES_ACTIVE}
                        <span title="AES_ACTIVE" aria-label="AES_ACTIVE" role="img">🔑</span>
                    {/if}
                {:else if column.key === 'TYPE' && flatRow.depth === 0 && isHmipRadio && stores.routers.isRouting(interfaceName, row.ADDRESS)}
                    <!-- task 97: a device whose router module is on forwards frames for other HmIP
                         devices; capable devices with the module off show only in the Radio tab -->
                    <span class="hmm-type-cell">
                        <span class="hmm-type-text">{row.TYPE}</span>
                        <RouterBadge
                            title={t('Routes for other HmIP devices')}
                            label={t('Router')}
                            testId={`router-${row.ADDRESS}`}
                        />
                    </span>
                {:else if column.key === 'INTERFACE' && flatRow.depth === 0}
                    <span data-testid={`receiver-${row.ADDRESS}`}>{receiverLabel(row, gateways)}</span>
                    {#if isRoaming(row)}
                        <span class="hmm-roaming" title="ROAMING" aria-label="ROAMING" role="img">⇄</span>
                    {/if}
                {:else}
                    {column.value
                        ? (column.value(row) ?? '')
                        : ((row as unknown as Record<string, string>)[column.key] ?? '')}
                {/if}
            {/snippet}
        </DataTable>
    </div>
</div>

<ContextMenu
    bind:open={menuOpen}
    items={menuItems}
    x={menuX}
    y={menuY}
    label={t('Devices')}
    testId="devices-menu"
    onselect={(id) => void onMenuSelect(id)}
/>

<RenameDialog bind:open={renameOpen} address={actionAddress} />
<DeleteDeviceDialog bind:open={deleteOpen} address={actionAddress} />
<ReplaceDeviceDialog bind:open={replaceOpen} address={actionAddress} />
<AddDeviceDialog bind:open={addOpen} />
<AddLinkDialog bind:open={addLinkOpen} presetSenders={linkSenders} presetReceivers={linkReceivers} />
<TeamDialog bind:open={teamOpen} address={actionAddress} />
<SmokeGroupDialog bind:open={smokeGroupOpen} group={smokeGroupDialogTarget} isNew={smokeGroupNew !== undefined} />
<RepairConfigDialog bind:open={repairOpen} address={actionAddress} />
<AssignDialog
    bind:open={assignOpen}
    focus={assignFocus}
    targets={assignRefs}
    address={assignAddress}
    canRename={renamable(assignAddress)}
/>
<ParamsetDialog bind:open={paramsetOpen} {interfaceName} address={paramsetAddress} paramset={paramsetName} />
<AllMasterDialog bind:open={allMasterOpen} {interfaceName} address={allMasterAddress} />

<style>
    .hmm-page {
        display: flex;
        flex-direction: column;
        gap: 6px;
        height: 100%;
        min-height: 0;
    }

    .hmm-page-grid {
        flex: 1 1 auto;
        min-height: 0;
    }

    .hmm-taxonomy-filter {
        max-width: 160px;
        height: 22px;
        padding: 0 4px;
        font-size: var(--hmm-font-size-small);
    }

    /* task 92: the badges of one row stand at one distance, the repair button after them */
    .hmm-msg-cell {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        vertical-align: middle;
    }

    .hmm-msg-cell .hmm-inline-button {
        margin-left: 0;
    }

    /* task 97: the type, cut off with an ellipsis if need be, and the router badge always whole after it */
    .hmm-type-cell {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        max-width: 100%;
        vertical-align: middle;
    }

    .hmm-type-text {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .hmm-roaming {
        padding-left: 4px;
        color: var(--hmm-fg-muted);
    }

    /* task 93: two slots - the version, as wide as the table's longest in tabular figures, then the label or
       the button. Both of those take the inline button's box, so their text starts at one x. */
    .hmm-firmware-cell {
        display: grid;
        align-items: center;
        column-gap: 6px;
        width: 100%;
    }

    .hmm-firmware-version {
        overflow: hidden;
        font-variant-numeric: tabular-nums;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-firmware-status,
    .hmm-firmware-action {
        box-sizing: border-box;
        height: 18px;
        min-width: 0;
        padding: 0 4px;
        overflow: hidden;
        border: 1px solid transparent;
        line-height: 16px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-firmware-status {
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-firmware-cell .hmm-firmware-action {
        margin-left: 0;
        border-color: var(--hmm-border);
    }

    .hmm-inline-button {
        height: 18px;
        padding: 0 4px;
        margin-left: 3px;
        border: 1px solid var(--hmm-border);
        border-radius: var(--hmm-radius);
        background: var(--hmm-control-bg);
        color: var(--hmm-fg-muted);
        cursor: pointer;
        font-size: var(--hmm-font-size-small);
        line-height: 1;
        vertical-align: middle;
    }

    .hmm-inline-button-first {
        margin-left: 0;
        margin-right: 4px;
    }

    .hmm-inline-button:hover {
        background: var(--hmm-control-bg-hover);
        color: var(--hmm-fg);
    }
</style>
