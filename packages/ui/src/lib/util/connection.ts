import type {DeviceDescription, Paramset, ParamsetDescription} from '@homematic-manager/core';

/**
 * How an HmIP device is connected, and what that makes of the link between two of them.
 *
 * Everything here comes from the interface process over RPC and costs no radio traffic:
 *
 * - `IP_ADDRESS` among the VALUES of the maintenance channel. The access points have it (HmIP-HAP,
 *   HmIPW-DRAP); an address in it means the device is on the network.
 * - `RX_MODE` of the device description. An HmIP-DRG-DALI, which has no `IP_ADDRESS`, says 14; the
 *   HmIPW devices say 12; the other values are the receive modes of the radio devices. An HmIP-HAP
 *   says 0 like a mains-powered radio device, which is why the address comes first.
 *
 * No type names: a device this was not written for is judged by the same two values, and one that
 * gives neither is `unknown` rather than taken for a radio device.
 */
export type Connection = 'ip' | 'radio' | 'wired' | 'unknown';

/**
 * Channel 0's VALUES parameter of a device with a network connection of its own, an access point for
 * example. The interface process answers it from its cache.
 */
export const IP_ADDRESS_PARAMETER = 'IP_ADDRESS';

/** `RX_MODE` of a device the interface process reaches over the network. */
const RX_MODE_IP = 14;
/** `RX_MODE` of a device on the wired bus. */
const RX_MODE_WIRED = 12;
/** `RX_MODE` as the radio devices have it: always on, or woken in one way or another. */
const RX_MODES_RADIO: ReadonlySet<number> = new Set([0, 1, 3, 4, 5, 8, 9, 11]);

type Described = Pick<DeviceDescription, 'RX_MODE'>;

/** Does the maintenance channel of this kind of device have an `IP_ADDRESS`, whatever its value? */
export function hasAddressParameter(description: ParamsetDescription | undefined): boolean {
    return description !== undefined && Object.hasOwn(description, IP_ADDRESS_PARAMETER);
}

/** The connection of a device without an `IP_ADDRESS` parameter. */
export function connectionByMode(device: Described): Connection {
    const mode = device.RX_MODE;
    if (mode === RX_MODE_IP) {
        return 'ip';
    }
    if (mode === RX_MODE_WIRED) {
        return 'wired';
    }
    return mode !== undefined && RX_MODES_RADIO.has(mode) ? 'radio' : 'unknown';
}

/**
 * The connection of a device that has an `IP_ADDRESS` parameter. Without an address in it nobody
 * can tell: it may be an access point that works by radio, or one that was not heard yet.
 */
export function connectionByAddress(values: Paramset | undefined): Connection {
    const address = values?.[IP_ADDRESS_PARAMETER];
    return typeof address === 'string' && address.trim() !== '' && address !== '0.0.0.0' ? 'ip' : 'unknown';
}

/**
 * The link between two devices. An access point is on the network and speaks radio or the wired bus
 * at the same time, so its link to a device is the device's kind; two devices on the network speak
 * IP. `undefined` stands for the system itself, which speaks all of them.
 */
export function linkBetween(a: Connection | undefined, b: Connection | undefined): Connection {
    const has = (connection: Connection): boolean => a === connection || b === connection;
    if (has('radio')) {
        return has('wired') ? 'unknown' : 'radio';
    }
    if (has('wired')) {
        return 'wired';
    }
    return has('ip') && !has('unknown') ? 'ip' : 'unknown';
}
