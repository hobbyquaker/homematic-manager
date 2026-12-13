/**
 * `@homematic-manager/core` - the domain logic of the Homematic Manager.
 *
 * Pure TypeScript: no I/O, no DOM, no timers, no clock. Everything that talks to a CCU lives in
 * `packages/backend`, everything that draws lives in `packages/ui`; both use only what is exported
 * here, and both can be tested against it without a device.
 */

/** Name of this package; the workspace smoke tests and the About dialog use it. */
export const PACKAGE = '@homematic-manager/core';

// The device-configuration data contract and engine, shared with lite-addon-devices: easymodes, paramset values,
// links, labels, the HmIP key. They live in homematic-device-config since 2026-12-10 and are re-exported here, so
// backend and UI keep importing everything from this package.
export * from 'homematic-device-config/engine';

// The contract between backend and UI (task 4/7)
export * from './api/types.js';

// The CCU model
export * from './interfaces/table.js';
export * from './address/names.js';
export * from './devices/deviceClass.js';
export * from './devices/smokeGroups.js';

// The RPC method catalogue, value texts and the multi-device apply (task 6)
export * from './rpc/methods.js';
export * from './rpc/text.js';
export * from './paramset/multiApply.js';

// State the tabs show
export * from './serviceMessages/index.js';
export * from './rssi/index.js';
export * from './events/ringBuffer.js';

// The openccu-lite metadata store (task 24): names, rooms and functions as data
export * from './meta/index.js';

// Texts
export * from './i18n/messages.js';
export * from './i18n/translate.js';
export * from './i18n/webuiText.js';
