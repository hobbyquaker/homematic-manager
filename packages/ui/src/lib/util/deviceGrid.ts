import type {DeviceDescription, ServiceMessage} from '@homematic-manager/core';
import {asStringList, deviceAddress} from '@homematic-manager/core';

/**
 * The two derived cells of the device grid that carry more than text: the service-message marks in
 * the "Msgs" column and the firmware column with its update button.
 *
 * Both were built inline as HTML strings in `refreshGridDevices()` (2.x, homematic-manager.js:1469)
 * and both got their state exactly once, when the grid was drawn - which is why the firmware button
 * of a device that had just been updated stayed there until the tab was switched (#95, #113). Here
 * the rules are pure functions and the grid re-renders from them.
 */

/**
 * The icon of a mark (task 92): the line icons openccu-lite's status page draws for the same messages,
 * drawn by `ServiceBadge.svelte` with the same 24x24 paths, so one message looks the same in both.
 */
export type ServiceMarkIcon =
    'unlink' | 'history' | 'battery' | 'alert' | 'shield' | 'x-circle' | 'settings' | 'arrow-up';

/**
 * The colour of a mark, as openccu-lite's status page colours the message kinds: red what is wrong
 * now, orange what needs a hand soon, blue what the system is still doing, grey what is over.
 */
export type ServiceMarkTone = 'red' | 'orange' | 'blue' | 'grey';

/** One mark in the Msgs column. `tone` picks the colour token, so both themes stay legible. */
export interface ServiceMark {
    readonly datapoint: string;
    readonly icon: ServiceMarkIcon;
    readonly tone: ServiceMarkTone;
    /** The message's name, a message key: the tooltip and the screen reader's text. */
    readonly label: string;
    /** The channel that reports it, for the tooltip. */
    readonly address: string;
    /**
     * Task 68: since when it stands, only where the openccu-lite system's state store says so (its
     * last change). The app's own first sight and ReGa's first report are left to the message list,
     * so a CCU's marks read as before.
     */
    readonly since?: number;
}

/**
 * Task 92 (the maintainer, 2026-10-11): one icon per message in a badge of one size, not text glyphs
 * whose widths and baselines differ per font. `UNREACH` and `STICKY_UNREACH` look different - the
 * device is away now, or it was away and nobody has confirmed that yet - and the faults have an icon
 * each. Icons and colours are openccu-lite's status page's (occulited task 27); `SABOTAGE` takes the
 * shield of its card badges.
 */
const MARKS: Readonly<Record<string, {icon: ServiceMarkIcon; tone: ServiceMarkTone; label: string}>> = {
    UNREACH: {icon: 'unlink', tone: 'red', label: 'Communication disturbed'},
    STICKY_UNREACH: {icon: 'history', tone: 'grey', label: 'Communication was disturbed'},
    ERROR: {icon: 'alert', tone: 'red', label: 'Fault'},
    ERROR_CODE: {icon: 'alert', tone: 'red', label: 'Fault'},
    SABOTAGE: {icon: 'shield', tone: 'red', label: 'Sabotage'},
    // B-24: the HM-CC-RT-DN's fault report - a communication error, a stuck valve
    FAULT_REPORTING: {icon: 'x-circle', tone: 'red', label: 'Fault report'},
    LOWBAT: {icon: 'battery', tone: 'orange', label: 'Low battery'},
    LOW_BAT: {icon: 'battery', tone: 'orange', label: 'Low battery'},
    CONFIG_PENDING: {icon: 'settings', tone: 'blue', label: 'Configuration pending'},
    UPDATE_PENDING: {icon: 'arrow-up', tone: 'blue', label: 'Update pending'},
};

/** Most severe first, as the status page sorts its kinds. */
const TONE_RANK: Readonly<Record<ServiceMarkTone, number>> = {red: 0, orange: 1, blue: 2, grey: 3};

/**
 * The width the Msgs column is designed with, and the narrowest it is drawn or dragged (B-34): two
 * marks and the repair button that follows a `CONFIG_PENDING` on HmIP, 67.4 px with the cell's
 * padding in Chromium with the system-ui fallback font. At 48 px the button was cut off, and the
 * column could neither be dragged wider nor show a tooltip.
 */
export const SERVICE_MARKS_COLUMN_WIDTH = 84;

/**
 * The width the PARAMSETS column is designed with, and the narrowest it is drawn or dragged (B-35,
 * #157): the widest set of buttons a row offers, "Alle MASTER" and SERVICE on an HmIP device, whose own
 * MASTER is empty. With the cell's padding they measure 156 px in Chromium with the system-ui fallback
 * font (MASTER and "Alle MASTER" on a BidCos device 150 px, MASTER and VALUES on a channel 125.2 px); the
 * rest is room for other platforms' fonts. All three on one row - an HmIP device whose MASTER description
 * failed - take 213 px: the column is dragged wider then, and the context menu has the same entries. The
 * column was fixed at its width, because a squeezed one put VALUES under the next cell (task 25), and so
 * it could not be dragged at all.
 */
export const PARAMSETS_COLUMN_WIDTH = 180;

/**
 * The width the FIRMWARE column is designed with, and the narrowest it is drawn or dragged (B-93): a
 * version and the Install button side by side, at their longest a `2.2.10` and the German
 * "installieren 2.2.12", 172.8 px with the cell's padding in Chromium with the system-ui fallback
 * font; the rest is room for other platforms' fonts. The column was a proportional 170 that a window
 * squeezed until the button was cut off; a label (a state) that does not fit is cut off with its
 * tooltip instead.
 */
export const FIRMWARE_COLUMN_WIDTH = 190;

/**
 * The width of the suppress column of the service-message tab on HmIP (task 26), and the narrowest
 * it is drawn or dragged (B-35): its one button, at its longest the German "Unterdrückung aufheben" -
 * 159.5 px with the cell's padding in Chromium with the system-ui fallback font, which the fixed
 * 150 px cut off. "Unsuppress" is 86.2 px.
 */
export const SUPPRESS_COLUMN_WIDTH = 180;

/**
 * The marks for one device, from the service messages of its channels. Most severe first and at
 * most two of them, as 2.x did; {@link SERVICE_MARKS_COLUMN_WIDTH} has room for those two and the
 * repair button. `STICKY_UNREACH` beside `UNREACH` says nothing the red mark does not, and would take
 * the second place: it is left out then, as on openccu-lite's status page and card badges.
 */
export function serviceMarks(address: string, messages: readonly ServiceMessage[], limit = 2): ServiceMark[] {
    const marks: ServiceMark[] = [];
    for (const message of messages) {
        if (deviceAddress(message.address) !== address) {
            continue;
        }
        const mark = MARKS[message.datapoint];
        if (!mark || marks.some((known) => known.datapoint === message.datapoint)) {
            continue;
        }
        marks.push({
            datapoint: message.datapoint,
            ...mark,
            address: message.address,
            ...(message.sinceSource === 'system' ? {since: message.since} : {}),
        });
    }
    const unreach = marks.some((mark) => mark.datapoint === 'UNREACH');
    return marks
        .filter((mark) => !(unreach && mark.datapoint === 'STICKY_UNREACH'))
        .sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone])
        .slice(0, limit);
}

/**
 * What a service message means, as a message key - and whether the "repair configuration" action is
 * any use against it.
 *
 * `CONFIG_PENDING` is the one that needs two texts, measured in the lab (task 6,
 * `docs/config-pending.md`): on BidCos it means "a configuration is queued and the device has not
 * picked it up yet", which is the normal state of a battery device for 160-300 s and clears by
 * itself - there is nothing to repair. On HmIP it means the configuration could not be transferred,
 * and the valid full MASTER re-write of `devices.repairConfig` is the recovery that was measured to
 * work. Offering the repair on BidCos would only queue another transfer the device is already
 * waiting for.
 */
export function serviceMessageExplanation(datapoint: string, hmip: boolean): string | undefined {
    if (datapoint !== 'CONFIG_PENDING') {
        return undefined;
    }
    return hmip
        ? 'The configuration could not be transferred to the device'
        : 'A configuration is queued; the device takes it when it next wakes up';
}

/**
 * What the description of a paramset an object lists turned out to hold (B-33): parameters,
 * nothing at all, or no answer - the interface refused or the connection failed.
 */
export type ParamsetContent = 'parameters' | 'empty' | 'failed';

/** The paramset buttons of one row, and whether a listed paramset is still being asked about. */
export interface OfferedParamsets {
    readonly names: string[];
    readonly pending: boolean;
}

/**
 * B-33: the paramsets a row of the device grid offers - as a button in the PARAMSETS cell and as an
 * entry of the context menu.
 *
 * Only what the object itself lists in `PARAMSETS`, and only when its description has parameters.
 * What interfaces list empty is mostly `MASTER` - every HmIP device, the virtual keys of the CCU's own
 * radio module - and a button for it opened an empty dialog. LINK is never a button: it is the Links
 * tab.
 *
 * SERVICE is never a button on a channel (the maintainer, 2026-09-13), whatever it holds: hmipserver
 * lists it on most HmIP channels and describes it there as a copy of the device's (lab, 2026-09-13),
 * so the device's button is the one place for it. It is not even asked about.
 *
 * The central's radio module (`row.radioModule`, HmIP-CCU3 / RPI-RF-MOD / HmIP-RFUSB) has no
 * settings: MASTER is never offered on it or its channels, as the WebUI has none for it since
 * OpenCCU-Base #210. Its VALUES - the duty cycle and the carrier sense level - stay.
 *
 * A paramset whose description has not been answered yet is not offered: a button that appears is
 * better than one that appears and disappears under the pointer. One whose description failed is
 * offered, because hiding it would hide the failure too - the dialog reports it.
 */
export function offeredParamsets(
    listed: unknown,
    contentOf: (paramset: string) => ParamsetContent | undefined,
    row: {readonly channel: boolean; readonly radioModule?: boolean} = {channel: false},
): OfferedParamsets {
    const names: string[] = [];
    let pending = false;
    for (const name of asStringList(listed) ?? []) {
        if (name === 'LINK' || (row.channel && name === 'SERVICE') || (row.radioModule === true && name === 'MASTER')) {
            continue;
        }
        const content = contentOf(name);
        if (content === undefined) {
            pending = true;
        } else if (content !== 'empty') {
            names.push(name);
        }
    }
    return {names, pending};
}

/**
 * Whether a device row offers "All MASTER", the one dialog for the device and all its channels: at least one channel
 * lists a MASTER paramset that has parameters. The channels are asked about in order and only up to the first that
 * has, so a row costs one description as a rule. `radioModule` has no settings, as in {@link offeredParamsets}; a
 * description that failed does not count against the button, the dialog reports it.
 */
export function offersAllMaster(
    channels: readonly DeviceDescription[],
    contentOf: (channel: DeviceDescription) => ParamsetContent | undefined,
    radioModule = false,
): {offered: boolean; pending: boolean} {
    if (radioModule) {
        return {offered: false, pending: false};
    }
    let failed = false;
    for (const channel of channels) {
        if (asStringList(channel.PARAMSETS)?.includes('MASTER') !== true) {
            continue;
        }
        const content = contentOf(channel);
        if (content === undefined) {
            return {offered: false, pending: true};
        }
        if (content === 'parameters') {
            return {offered: true, pending: false};
        }
        failed ||= content === 'failed';
    }
    return {offered: failed, pending: false};
}

/** Is `devices.repairConfig` worth offering for this service message on this interface? */
export function offersRepair(datapoint: string, hmip: boolean): boolean {
    return hmip && datapoint === 'CONFIG_PENDING';
}

/** What the FIRMWARE column shows besides the version. */
export type FirmwareAction =
    /** rfd: `updateFirmware`, the interface fetches the image and sends it at the next wake-up. */
    | 'update'
    /** hmipserver: the image is on the access point already, `installFirmware` starts the flash. */
    | 'install';

export interface FirmwareCell {
    readonly firmware: string;
    /** The version the button offers, when there is one. */
    readonly available?: string;
    readonly action?: FirmwareAction;
    /**
     * What is going on, in the app's own words - a message key (task 93, task 96): `queued for
     * transfer`, `transferring`, `waiting for the device`, `installing`, `up to date`, `update pending`.
     */
    readonly status?: string;
    /** The tooltip of the status, a message key, when the status needs explaining. */
    readonly hint?: string;
    /** How far the background transfer is, when openccu-lite's daemon reported it (task 96). */
    readonly percent?: number;
    /** An update this session asked for has not shown up in `listDevices` yet. */
    readonly busy: boolean;
}

/**
 * The background transfer of a firmware to a device, as openccu-lite's daemon reports it on its
 * event stream (occulited task 44): hmipserver's journal says how far the transfer is, which no
 * RPC does. `interrupted`: hmipserver gave the device up for now and continues by itself later.
 */
export interface FirmwareTransfer {
    readonly state: 'running' | 'interrupted' | 'done';
    /** bytes of size in whole numbers; -1 until a progress line was seen */
    readonly percent: number;
}

/**
 * hmipserver's `FIRMWARE_UPDATE_STATE` in the app's words (task 96): the states of the background
 * transfer - `NEW_FIRMWARE_AVAILABLE` waits for its turn, `DELIVER_FIRMWARE_IMAGE` is on its way,
 * 8 to 42 hours per device - and of the install, `DO_UPDATE_PENDING` and `PERFORMING_UPDATE`, which
 * an access point does in one go (`LIVE_DELIVER_FIRMWARE_IMAGE`).
 */
const HMIP_STATUS: Record<string, {status: string; hint?: string}> = {
    UP_TO_DATE: {status: 'up to date'},
    NEW_FIRMWARE_AVAILABLE: {status: 'queued for transfer', hint: 'firmware queued hint'},
    DELIVER_FIRMWARE_IMAGE: {status: 'transferring', hint: 'firmware transfer hint'},
    DO_UPDATE_PENDING: {status: 'installing', hint: 'firmware install pending hint'},
    PERFORMING_UPDATE: {status: 'installing'},
    LIVE_DELIVER_FIRMWARE_IMAGE: {status: 'installing'},
};

/**
 * Is there really a new firmware on offer?
 *
 * Issue #153: hmipserver reports `AVAILABLE_FIRMWARE` `0.0.0` for its access points and for the
 * CCU's own radio module - "none", not a version - and pairs it with `READY_FOR_UPDATE`. The grid
 * took that at face value and offered to install 0.0.0 over a working 4.4.18.
 */
function hasOffer(available: string | undefined, firmware: string): available is string {
    return available !== undefined && available !== '' && available !== '0.0.0' && available !== firmware;
}

export function firmwareCell(
    device: DeviceDescription,
    options: {readonly busy?: boolean; readonly updatePending?: boolean; readonly transfer?: FirmwareTransfer} = {},
): FirmwareCell {
    const firmware = device.FIRMWARE ?? '';
    const available = device.AVAILABLE_FIRMWARE;
    const busy = options.busy === true;
    const state = device.FIRMWARE_UPDATE_STATE;

    if (state !== undefined && state !== '') {
        // READY_FOR_UPDATE: the image is on the access point, installFirmware flashes it; an access
        // point's LIVE_NEW_FIRMWARE_AVAILABLE: installFirmware transfers and flashes in one go
        if (
            (state === 'READY_FOR_UPDATE' || state === 'LIVE_NEW_FIRMWARE_AVAILABLE') &&
            hasOffer(available, firmware)
        ) {
            return {
                firmware,
                available,
                ...(busy ? {} : {action: 'install' as const}),
                busy,
            };
        }
        const words = HMIP_STATUS[state];
        if (words !== undefined) {
            const transfer = options.transfer;
            if (state === 'DELIVER_FIRMWARE_IMAGE' && transfer !== undefined && transfer.state !== 'done') {
                // task 96: openccu-lite's daemon says how far the transfer is, and whether the
                // device answers at all
                const percent = transfer.percent >= 0 ? {percent: transfer.percent} : {};
                if (transfer.state === 'interrupted') {
                    return {
                        firmware,
                        status: 'waiting for the device',
                        hint: 'firmware interrupted hint',
                        ...percent,
                        busy,
                    };
                }
                return {
                    firmware,
                    status: words.status,
                    ...(words.hint === undefined ? {} : {hint: words.hint}),
                    ...percent,
                    busy,
                };
            }
            return {firmware, status: words.status, ...(words.hint === undefined ? {} : {hint: words.hint}), busy};
        }
    }
    if (options.updatePending === true) {
        return {firmware, status: 'update pending', busy};
    }
    if (hasOffer(available, firmware)) {
        return {firmware, available, ...(busy ? {} : {action: 'update' as const}), busy};
    }
    return {firmware, busy};
}
