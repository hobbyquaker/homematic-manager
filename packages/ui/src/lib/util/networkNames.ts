import type {DeviceDescription} from '@homematic-manager/core';

import type {Stores} from '../stores/Stores.svelte.js';

import {routingResolver, type Resolver} from './routingNetwork.js';

/**
 * The names behind the addresses of a routing table, the same in the network graph and in the dialog of
 * one router. Reads the stores, so it belongs into a `$derived`.
 */
export interface NetworkNames {
    /** The id of the default access point: the gateway's address, or the central's before that is known. */
    readonly accessPoint: string;
    /** The access point's own devices: the central's virtual remote and the radio module. */
    readonly isOwnPart: (device: DeviceDescription) => boolean;
    readonly resolve: Resolver;
    readonly label: (id: string) => string;
    /** Whether the system has a device of this address; a radio address nobody has stays one. */
    readonly isKnown: (id: string) => boolean;
}

export function networkNames(stores: Stores, interfaceName: string): NetworkNames {
    const devices = stores.devices.devices(interfaceName);
    const central = devices.find((device) => device.TYPE === 'HmIP-RCV-50');
    const isOwnPart = (device: DeviceDescription): boolean =>
        device.TYPE === 'HmIP-RCV-50' ||
        (central?.RF_ADDRESS !== undefined && device.RF_ADDRESS === central.RF_ADDRESS);
    const gateways = stores.radio.gateways(interfaceName);
    const gateway = gateways.find((entry) => entry.DEFAULT === true) ?? gateways[0];
    const accessPoint = gateway?.ADDRESS ?? central?.ADDRESS ?? 'AP';
    const addresses = new Set(devices.map((device) => device.ADDRESS));
    return {
        accessPoint,
        isOwnPart,
        resolve: routingResolver(devices, {
            id: accessPoint,
            radioAddresses: devices.flatMap((device) =>
                isOwnPart(device) && device.RF_ADDRESS !== undefined ? [device.RF_ADDRESS] : [],
            ),
        }),
        label: (id) => {
            if (id === accessPoint) {
                return gateway?.TYPE ?? stores.i18n.t('Access point');
            }
            const name = stores.nameOf(id);
            return name === '' ? id : name;
        },
        isKnown: (id) => id === accessPoint || addresses.has(id),
    };
}
