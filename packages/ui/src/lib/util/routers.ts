import type {DeviceDescription, Paramset, ParamsetDescription} from '@homematic-manager/core';

/**
 * Task 97: HmIP routers. A device with a router module has `ROUTER_MODULE_ENABLED` ("Device serves
 * as router") in the MASTER paramset of its maintenance channel; whether it routes is that
 * parameter's value.
 *
 * Not to be confused with `ENABLE_ROUTING` ("Routing active"), which nearly every HmIP device has,
 * battery devices too: it lets the device itself talk through a router when it cannot reach the
 * access point. It says nothing about forwarding for others and is not looked at here.
 *
 * Measured in the lab (2026-10-14): hmipserver answers `getParamset(<device>:0, MASTER)` from its
 * configuration cache (`RESPONSE_CONFIG_DATA`, no frame on air), so reading the values of the
 * router-capable devices costs no duty cycle. The routing table (`ROUTING_TABLE`) is a different
 * matter: that one is read from the device over the air, see `routingTable.ts`.
 */
export const ROUTER_PARAMETER = 'ROUTER_MODULE_ENABLED';

/** The paramset task 26 draws. No interface process lists it in a device's `PARAMSETS`. */
export const ROUTING_TABLE_PARAMSET = 'ROUTING_TABLE';

/** Does this MASTER description of channel 0 belong to a device that can route? */
export function isRouterCapable(description: ParamsetDescription | undefined): boolean {
    return description !== undefined && Object.hasOwn(description, ROUTER_PARAMETER);
}

/** The value of the parameter, `undefined` when the paramset does not carry it. */
export function routingEnabled(values: Paramset | undefined): boolean | undefined {
    const value = values?.[ROUTER_PARAMETER];
    if (value === undefined) {
        return undefined;
    }
    return value === true || value === 1 || value === '1' || value === 'true';
}

/** The maintenance channel of a device, whose MASTER carries the router switch. */
export function maintenanceAddress(deviceAddress: string): string {
    return `${deviceAddress}:0`;
}

/**
 * Channel 0's VALUES parameter of a device with a network connection of its own, an access point for
 * example. The interface process answers it from its cache.
 */
export const IP_ADDRESS_PARAMETER = 'IP_ADDRESS';

/** `RX_MODE` of a device the interface process reaches over the network. */
export const RX_MODE_IP = 14;

/**
 * Is this a device with a network connection? Its description says so, or its maintenance channel
 * has an `IP_ADDRESS` - whatever the address is, and also while it has none.
 */
export function hasNetworkPort(
    device: Pick<DeviceDescription, 'RX_MODE'>,
    maintenanceValues: ParamsetDescription | undefined,
): boolean {
    return (
        device.RX_MODE === RX_MODE_IP ||
        (maintenanceValues !== undefined && Object.hasOwn(maintenanceValues, IP_ADDRESS_PARAMETER))
    );
}

/**
 * Can the routing table of this router be read, and if not, why not?
 *
 * `PARAMSETS` is no help: no interface process lists `ROUTING_TABLE` there, for any device. What
 * counts is that the device routes, and that it is not on the network: a HAP on the LAN did not
 * answer (measured: 30 to 42 s, then `UNREACH`), so an access point like it is never asked.
 */
export type TableAccess = 'readable' | 'off' | 'network' | 'unknown';

export function tableAccess(state: Pick<RouterState, 'enabled' | 'network'>): TableAccess {
    if (state.network === true) {
        return 'network';
    }
    if (state.enabled === undefined || state.network === undefined) {
        return 'unknown';
    }
    return state.enabled ? 'readable' : 'off';
}

/** One router-capable device as the Routers view lists it. */
export interface RouterState {
    readonly address: string;
    /** `undefined` while the MASTER values have not been read (or the read failed). */
    readonly enabled: boolean | undefined;
    /** On the network with a connection of its own; `undefined` while that is not known. */
    readonly network: boolean | undefined;
}

/** "n of m route": how many capable devices have the router module switched on. */
export function routerCount(states: readonly RouterState[]): {routing: number; capable: number} {
    return {routing: states.filter((state) => state.enabled === true).length, capable: states.length};
}
