import type {
    ApiError,
    DeviceClass,
    DeviceDescription,
    InstallModeOptions,
    MetaHmipKeyDecline,
    MetaHmipPairing,
    MetaHmipPairingAttempts,
    RepairConfigOptions,
    RepairConfigResult,
    Transport,
} from '@homematic-manager/core';
import {DeviceIndex, deviceClassOf} from '@homematic-manager/core';

import {toApiRequestError} from '../transport/error.js';
import type {NoticesStore} from './NoticesStore.svelte.js';

/**
 * The devices of every interface that has been visited, as core's immutable `DeviceIndex`.
 *
 * 2.x kept `listDevices`, `indexChannels`, `indexSourceRoles` and `indexTargetRoles` as globals and
 * rebuilt them while rendering the grid; switching interfaces mid-request could mix two interfaces'
 * devices into one index. Here every interface has its own index, and a late answer for an
 * interface is still stored under that interface - never under the one that happens to be selected.
 */
/** The device list is re-read this often while an install runs (#95, #113). */
export const FIRMWARE_POLL_FAST_MS = 10_000;
/** ... and this often while hmipserver transfers a firmware in the background (B-92). */
export const FIRMWARE_POLL_SLOW_MS = 60_000;
/** The states of an install: seconds to a few minutes. */
const FIRMWARE_FAST_STATES = ['DO_UPDATE_PENDING', 'PERFORMING_UPDATE', 'LIVE_DELIVER_FIRMWARE_IMAGE'];
/** The states of the background transfer: hours, or days for a sleeping device. */
const FIRMWARE_SLOW_STATES = ['NEW_FIRMWARE_AVAILABLE', 'DELIVER_FIRMWARE_IMAGE'];
/**
 * B-94: how long the fast poll goes on after the last install of an interface has finished.
 * hmipserver checks every device for updates again when an install is over, and in that moment it
 * reported the other device of the same type `UP_TO_DATE` - the read that happened to be the last
 * one, because nothing was installing any more. The grid kept it: the twin lost its Install button
 * until the next visit of the tab. A few more reads after the end let the state settle.
 */
export const FIRMWARE_POLL_TAIL_MS = 120_000;

export class DevicesStore {
    /** Interface name -> index. Reassigned on every change so the components re-render. */
    indexes = $state<Record<string, DeviceIndex>>({});
    loading = $state<Record<string, boolean>>({});
    /**
     * Interfaces whose last `devices.list` failed (#143). Without it the grid cannot tell "the
     * answer has not arrived yet" from "it never will": both are an index that is not there, and
     * the page said "Loading Homematic Manager..." for both - forever, after a failure.
     */
    failed = $state<Record<string, boolean>>({});
    /** Addresses whose firmware update was asked for and has not finished; the grid marks them. */
    firmwareBusy = $state<string[]>([]);
    /** B-94: interface name -> until when the fast poll goes on after its last install ended. */
    firmwareTail = $state<Record<string, number>>({});

    readonly #transport: Transport;
    readonly #notices: NoticesStore;
    readonly #unsubscribe: Array<() => void> = [];

    constructor(transport: Transport, notices: NoticesStore) {
        this.#transport = transport;
        this.#notices = notices;
        this.#unsubscribe.push(
            transport.on('devices.changed', (change) => {
                if (this.indexes[change.interfaceName]) {
                    void this.load(change.interfaceName, {refresh: false});
                }
            }),
        );
    }

    index(interfaceName: string): DeviceIndex | undefined {
        return this.indexes[interfaceName];
    }

    /** Task 127: device type -> class, rebuilt when an index changes (the indexes object is replaced then). */
    #classes: {of: Record<string, DeviceIndex>; byType: Record<string, DeviceClass>} | undefined;

    /**
     * Task 127: the class of a device type - from the channels of a device of that type on any loaded
     * interface - for the generic picture of a type that has no picture of its own.
     */
    classOf(deviceType: string): DeviceClass {
        const indexes = this.indexes;
        if (this.#classes?.of !== indexes) {
            const byType: Record<string, DeviceClass> = {};
            for (const index of Object.values(indexes)) {
                for (const device of index.devices()) {
                    if (!Object.hasOwn(byType, device.TYPE)) {
                        const channels = index.childrenOf(device.ADDRESS).map((channel) => channel.TYPE);
                        byType[device.TYPE] = deviceClassOf(channels, device.TYPE);
                    }
                }
            }
            this.#classes = {of: indexes, byType};
        }
        // a type no device has: a channel row, whose type is its own class
        return Object.hasOwn(this.#classes.byType, deviceType)
            ? (this.#classes.byType[deviceType] ?? 'generic')
            : deviceClassOf([deviceType], deviceType);
    }

    /** The devices of an interface, sorted by address; empty while nothing is loaded. */
    devices(interfaceName: string): DeviceDescription[] {
        return this.indexes[interfaceName]?.devices() ?? [];
    }

    channels(interfaceName: string, deviceAddress: string): DeviceDescription[] {
        return this.indexes[interfaceName]?.childrenOf(deviceAddress) ?? [];
    }

    isLoading(interfaceName: string): boolean {
        return this.loading[interfaceName] === true;
    }

    /** Did the last read of this interface's device list fail? */
    hasFailed(interfaceName: string): boolean {
        return this.failed[interfaceName] === true;
    }

    /** Loads (or reloads) one interface. `refresh` bypasses the backend's device cache. */
    async load(interfaceName: string, options: {refresh?: boolean} = {}): Promise<void> {
        if (interfaceName === '') {
            return;
        }
        this.loading = {...this.loading, [interfaceName]: true};
        try {
            const descriptions = await this.#transport.request('devices.list', interfaceName, {
                refresh: options.refresh ?? false,
            });
            const installing = this.#installing(interfaceName);
            this.indexes = {...this.indexes, [interfaceName]: new DeviceIndex(interfaceName, descriptions)};
            this.failed = {...this.failed, [interfaceName]: false};
            this.settleFirmware(interfaceName);
            if (installing && !this.#installing(interfaceName)) {
                this.firmwareTail = {...this.firmwareTail, [interfaceName]: Date.now() + FIRMWARE_POLL_TAIL_MS};
            }
        } catch (error) {
            this.failed = {...this.failed, [interfaceName]: true};
            this.#notices.fromError(error, `devices.list ${interfaceName}`);
        } finally {
            this.loading = {...this.loading, [interfaceName]: false};
        }
    }

    /**
     * Issue #97: the teams this interface process knows. A BidCos smoke detector is not linked to
     * the others - it belongs to a team, a pseudo device the interface creates and deletes itself.
     */
    async teams(interfaceName: string): Promise<DeviceDescription[]> {
        try {
            return await this.#transport.request('teams.list', interfaceName);
        } catch (error) {
            this.#notices.fromError(error, `listTeams ${interfaceName}`);
            return [];
        }
    }

    /** `setTeam`: puts a channel into a team, or back into its own with an empty address. */
    async setTeam(interfaceName: string, address: string, teamAddress: string): Promise<boolean> {
        return (await this.setTeams(interfaceName, [{address, teamAddress}])) === 1;
    }

    /**
     * Task 58: `setTeam` for several channels, then one re-read of the device list - the team
     * rows and the detectors' `TEAM` come from `listDevices`, and rfd creates and deletes the team
     * devices by itself. Returns how many calls went through; a failure is a notice, and the rest
     * are still done.
     */
    async setTeams(
        interfaceName: string,
        changes: ReadonlyArray<{address: string; teamAddress: string}>,
    ): Promise<number> {
        let done = 0;
        for (const {address, teamAddress} of changes) {
            try {
                await this.#transport.request('teams.set', interfaceName, address, teamAddress);
                done += 1;
            } catch (error) {
                this.#notices.fromError(error, `setTeam ${address}`);
            }
        }
        if (changes.length > 0) {
            await this.load(interfaceName, {refresh: true});
        }
        return done;
    }

    /**
     * Issue #54: confirm every device that is still in the CCU's inbox. Answers with the addresses,
     * and with nothing at all when ReGa is off (D-2) - which is not an error, just a system that
     * has no inbox.
     */
    async confirmRegaInbox(): Promise<string[]> {
        try {
            return await this.#transport.request('rega.confirmInbox');
        } catch (error) {
            this.#notices.fromError(error, 'rega.confirmInbox');
            return [];
        }
    }

    /** Ensures an interface is loaded once; a second call while it is present does nothing. */
    async ensure(interfaceName: string): Promise<void> {
        if (interfaceName === '' || this.indexes[interfaceName] || this.isLoading(interfaceName)) {
            return;
        }
        await this.load(interfaceName);
    }

    /** Reads an interface again after a failed read - what the grid's "try again" does (#143). */
    async retry(interfaceName: string): Promise<void> {
        if (this.isLoading(interfaceName)) {
            return;
        }
        await this.load(interfaceName, {refresh: true});
    }

    /**
     * The firmware states that mean "something is still happening": hmipserver reports its progress
     * in `FIRMWARE_UPDATE_STATE`, rfd only sets `AVAILABLE_FIRMWARE` and clears it when the device
     * has taken the image. While one of them is true the page polls (issues #95 and #113: 2.x
     * showed the state it had read at start-up until the user switched interfaces and back).
     */
    firmwarePending(interfaceName: string): boolean {
        return this.firmwarePollMs(interfaceName) > 0;
    }

    /**
     * How often the page should re-read the device list, 0 for not at all (B-92). Neither rfd nor
     * hmipserver sends an `updateDevice` when only the firmware state changes (measured on
     * openccu-lite, 2026-10-14), so the page polls - but at the pace of what is going on:
     * - fast: an install (`DO_UPDATE_PENDING`, `PERFORMING_UPDATE`, an access point's
     *   `LIVE_DELIVER_FIRMWARE_IMAGE`) lasts seconds to minutes, and so does an update or install
     *   this session asked for ({@link firmwareBusy});
     * - slow: hmipserver's background transfer (`DELIVER_FIRMWARE_IMAGE`) takes 8 to 42 hours per
     *   device, days for a battery device that sleeps, and `NEW_FIRMWARE_AVAILABLE` waits behind it;
     * - never for `READY_FOR_UPDATE` alone: it lasts until the user installs, possibly forever, and
     *   the grid shows the Install button already;
     * - fast again for {@link FIRMWARE_POLL_TAIL_MS} after the last install ended (B-94): hmipserver
     *   re-checks the other devices of the type then, and the last read must not be that moment.
     */
    firmwarePollMs(interfaceName: string): number {
        if (this.#installing(interfaceName)) {
            return FIRMWARE_POLL_FAST_MS;
        }
        // B-94: a few more reads after the last install ended, until hmipserver's states settle
        if ((this.firmwareTail[interfaceName] ?? 0) > Date.now()) {
            return FIRMWARE_POLL_FAST_MS;
        }
        const slow = this.devices(interfaceName).some((device) =>
            FIRMWARE_SLOW_STATES.includes(device.FIRMWARE_UPDATE_STATE ?? ''),
        );
        return slow ? FIRMWARE_POLL_SLOW_MS : 0;
    }

    /** An update or install this session asked for, or one the interface reports, is going on. */
    #installing(interfaceName: string): boolean {
        if (this.firmwareBusy.length > 0) {
            return true;
        }
        return this.devices(interfaceName).some((device) =>
            FIRMWARE_FAST_STATES.includes(device.FIRMWARE_UPDATE_STATE ?? ''),
        );
    }

    /**
     * `updateFirmware` on BidCos: the interface fetches the image and sends it at the device's next
     * wake-up, so the answer says only "accepted". The addresses stay in {@link firmwareBusy} until
     * a `devices.list` shows the new `FIRMWARE`, which is what makes the button live (#95, #113).
     */
    async updateFirmware(interfaceName: string, addresses: string[]): Promise<boolean[]> {
        if (addresses.length === 0) {
            return [];
        }
        this.firmwareBusy = [...this.firmwareBusy, ...addresses.filter((busy) => !this.firmwareBusy.includes(busy))];
        try {
            const accepted = await this.#transport.request('devices.updateFirmware', interfaceName, addresses);
            await this.load(interfaceName, {refresh: true});
            return accepted;
        } catch (error) {
            this.#notices.fromError(error, `devices.updateFirmware ${addresses.join(' ')}`);
            this.firmwareBusy = this.firmwareBusy.filter((address) => !addresses.includes(address));
            return [];
        }
    }

    /** `installFirmware` on HmIP: the image is already on the access point, this starts the flash. */
    async installFirmware(interfaceName: string, address: string): Promise<boolean> {
        this.firmwareBusy = this.firmwareBusy.includes(address) ? this.firmwareBusy : [...this.firmwareBusy, address];
        try {
            const started = await this.#transport.request('devices.installFirmware', interfaceName, address);
            await this.load(interfaceName, {refresh: true});
            return started;
        } catch (error) {
            this.#notices.fromError(error, `devices.installFirmware ${address}`);
            this.firmwareBusy = this.firmwareBusy.filter((busy) => busy !== address);
            return false;
        }
    }

    /** Forgets the "busy" mark of every address whose firmware is now the available one. */
    settleFirmware(interfaceName: string): void {
        const index = this.indexes[interfaceName];
        if (!index) {
            return;
        }
        const done = this.firmwareBusy.filter((address) => {
            const device = index.get(address);
            return (
                device !== undefined &&
                (device.AVAILABLE_FIRMWARE === undefined || device.AVAILABLE_FIRMWARE === device.FIRMWARE)
            );
        });
        if (done.length > 0) {
            this.firmwareBusy = this.firmwareBusy.filter((address) => !done.includes(address));
        }
    }

    /**
     * `deleteDevice`. The flags are the two dropdowns of the 2.x dialog added together: 1 reset to
     * factory defaults or 0 unlearn only, plus 4 "delete at the next opportunity" or 2 "delete from
     * the interface process only".
     */
    async remove(interfaceName: string, address: string, flags: number): Promise<boolean> {
        try {
            await this.#transport.request('devices.delete', interfaceName, address, flags);
            await this.load(interfaceName, {refresh: true});
            return true;
        } catch (error) {
            this.#notices.fromError(error, `deleteDevice ${address}`);
            return false;
        }
    }

    /** The devices a `replaceDevice` may put in place of this one - same type, already unreachable. */
    async replaceable(interfaceName: string, address: string): Promise<DeviceDescription[]> {
        try {
            return await this.#transport.request('devices.replaceable', interfaceName, address);
        } catch (error) {
            this.#notices.fromError(error, `devices.replaceable ${address}`);
            return [];
        }
    }

    async replace(interfaceName: string, oldAddress: string, newAddress: string): Promise<boolean> {
        try {
            const ok = await this.#transport.request('devices.replace', interfaceName, oldAddress, newAddress);
            await this.load(interfaceName, {refresh: true});
            return ok;
        } catch (error) {
            this.#notices.fromError(error, `replaceDevice ${oldAddress} ${newAddress}`);
            return false;
        }
    }

    /**
     * The recovery of task 6.7: a valid full MASTER re-write built from the channel's own
     * description. `dryRun` works the repair out without sending anything, which is what the dialog
     * shows before it asks.
     */
    async repairConfig(
        interfaceName: string,
        address: string,
        options?: RepairConfigOptions,
    ): Promise<RepairConfigResult | undefined> {
        try {
            return await this.#transport.request('devices.repairConfig', interfaceName, address, options);
        } catch (error) {
            this.#notices.fromError(error, `devices.repairConfig ${address}`);
            return undefined;
        }
    }

    async restoreConfig(interfaceName: string, address: string): Promise<boolean> {
        try {
            await this.#transport.request('devices.restoreConfig', interfaceName, address);
            return true;
        } catch (error) {
            this.#notices.fromError(error, `restoreConfigToDevice ${address}`);
            return false;
        }
    }

    async clearConfigCache(interfaceName: string, address: string): Promise<boolean> {
        try {
            await this.#transport.request('devices.clearConfigCache', interfaceName, address);
            return true;
        } catch (error) {
            this.#notices.fromError(error, `clearConfigCache ${address}`);
            return false;
        }
    }

    /**
     * `reportValueUsage` for every parameter of a channel's VALUES paramset, on any number of
     * channels (issue #18, PR #138 - 2.x could only do the one selected channel).
     *
     * Returns how many calls succeeded. The first failure per channel stops that channel and
     * becomes a notice; the other channels are still done, which is what a bulk action has to do.
     */
    async reportValueUsage(interfaceName: string, addresses: readonly string[], refCounter: number): Promise<number> {
        let done = 0;
        for (const address of addresses) {
            let description;
            try {
                description = await this.#transport.request('paramset.description', interfaceName, address, 'VALUES');
            } catch (error) {
                this.#notices.fromError(error, `getParamsetDescription ${address} VALUES`);
                continue;
            }
            for (const parameter of Object.keys(description)) {
                try {
                    await this.#transport.request(
                        'devices.reportValueUsage',
                        interfaceName,
                        address,
                        parameter,
                        refCounter,
                    );
                    done += 1;
                } catch (error) {
                    this.#notices.fromError(error, `reportValueUsage ${address} ${parameter}`);
                    break;
                }
            }
        }
        return done;
    }

    /** `setInstallMode`, with the BidCos temporary key and the HmIP key of the contract. */
    async setInstallMode(interfaceName: string, on: boolean, options?: InstallModeOptions): Promise<boolean> {
        try {
            await this.#transport.request('devices.installMode.set', interfaceName, on, options);
            return true;
        } catch (error) {
            this.#notices.fromError(error, 'setInstallMode');
            return false;
        }
    }

    /**
     * Task 66: what the system says about HmIP pairing - the key-server mode and how many device
     * keys it holds - or `undefined` where nothing says anything (a CCU, an older system, a system
     * that does not answer). The dialog then offers what it always offered, so a failure here is
     * no notice: there is nothing the user could do about it, and nothing is broken.
     */
    async hmipPairing(): Promise<MetaHmipPairing | undefined> {
        try {
            return (await this.#transport.request('meta.pairing')) ?? undefined;
        } catch {
            return undefined;
        }
    }

    /**
     * Task 88: the devices whose HmIP inclusion the system declined for a wrong key (openccu-lite's
     * warning `hmip-key-declined`), or `undefined` where nothing says it (a CCU, an older system, a
     * credential the system refuses, no answer) - the dialog then says what it always said, so a
     * failure here is no notice either.
     */
    async hmipKeyDeclines(): Promise<MetaHmipKeyDecline[] | undefined> {
        try {
            return (await this.#transport.request('meta.keyDeclines')) ?? undefined;
        } catch {
            return undefined;
        }
    }

    /**
     * Task 88: the HmIP pairing attempts the system read from hmipserver's lines, all of this boot
     * or those since `since` (the `now` of an earlier answer), or `undefined` where nothing says it
     * (a CCU, a system without the route, a refused credential, no answer) - the dialog then asks
     * the warnings, and a failure here is no notice either.
     */
    async hmipPairingAttempts(since?: string): Promise<MetaHmipPairingAttempts | undefined> {
        try {
            return (
                (await (since === undefined
                    ? this.#transport.request('meta.pairingAttempts')
                    : this.#transport.request('meta.pairingAttempts', since))) ?? undefined
            );
        } catch {
            return undefined;
        }
    }

    /**
     * Task 76: `setInstallMode` for the pairing dialog, which tells its own story about a failure -
     * an `addDevice` refused for a security key is a question to the user, not an error notice.
     * Returns the error instead of pushing a notice; `null` when the calls went through.
     */
    async tryInstallMode(interfaceName: string, on: boolean, options?: InstallModeOptions): Promise<ApiError | null> {
        try {
            await this.#transport.request('devices.installMode.set', interfaceName, on, options);
            return null;
        } catch (error) {
            return toApiRequestError(error);
        }
    }

    /**
     * Task 76: the serial of the BidCos device rfd last refused for a security key it does not
     * have, or `''`. Polled while an install mode is open; a failure is no notice, because the
     * countdown's `getInstallMode` already reports a dead interface and hmipserver has no such
     * method at all.
     */
    async keyMismatchDevice(interfaceName: string): Promise<string> {
        try {
            return await this.#transport.request('devices.installMode.keyMismatch', interfaceName);
        } catch {
            return '';
        }
    }

    /** Task 76: `setTempKey` on its own; `''` clears the temporary key. */
    async setTempKey(interfaceName: string, key: string): Promise<boolean> {
        try {
            await this.#transport.request('devices.installMode.tempKey', interfaceName, key);
            return true;
        } catch (error) {
            this.#notices.fromError(error, 'setTempKey');
            return false;
        }
    }

    /** Seconds left of the install mode; 0 when it is off. */
    async installModeSeconds(interfaceName: string): Promise<number> {
        try {
            return await this.#transport.request('devices.installMode.get', interfaceName);
        } catch (error) {
            this.#notices.fromError(error, 'getInstallMode');
            return 0;
        }
    }

    /** Drops one interface's index, or all of them. */
    forget(interfaceName?: string): void {
        if (interfaceName === undefined) {
            this.indexes = {};
            return;
        }
        this.indexes = Object.fromEntries(Object.entries(this.indexes).filter(([name]) => name !== interfaceName));
    }

    dispose(): void {
        for (const off of this.#unsubscribe) {
            off();
        }
        this.#unsubscribe.length = 0;
    }
}
