/**
 * The demo fixture: what `npm run dev -w @homematic-manager/ui` shows and what the component tests
 * use when they need something that looks like a CCU.
 *
 * Two interfaces, ten devices with their channels, friendly names, two direct links, two service
 * messages, an RSSI matrix and a handful of events. The device shapes follow the same rules as
 * `packages/core/test/fixtures/devices.json`: plausible types, firmware and roles, not copied from
 * hardware. Nothing here is a specification - it exists so the UI can be operated without a
 * backend, and so a test can assert against a stable set of rows.
 */

import type {
    AppConfig,
    BidcosInterfaceInfo,
    CallbackAddressInfo,
    ConnectionConfig,
    DeviceDescription,
    EventRecord,
    InterfaceState,
    LinkRecord,
    MetaDocument,
    NameMap,
    Paramset,
    ParamsetDescription,
    RegaState,
    RpcMethodInfo,
    RssiInfo,
    ServiceMessage,
    UnreachCounter,
    RpcLogEntry,
} from '@homematic-manager/core';

export const DEMO_INTERFACE_NAMES = ['BidCos-RF', 'HmIP-RF'] as const;

export type DemoInterfaceName = (typeof DEMO_INTERFACE_NAMES)[number];

const BIDCOS_DEVICES: DeviceDescription[] = [
    {
        ADDRESS: 'BidCoS-RF',
        TYPE: 'HM-RCV-50',
        PARENT: '',
        CHILDREN: ['BidCoS-RF:0', 'BidCoS-RF:1', 'BidCoS-RF:2'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '2.31.25',
        VERSION: 1,
        FLAGS: 9,
        RX_MODE: 1,
        INTERFACE: '',
        RF_ADDRESS: 1_234_567,
    },
    {
        ADDRESS: 'BidCoS-RF:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'BidCoS-RF',
        PARENT_TYPE: 'HM-RCV-50',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 1,
    },
    {
        ADDRESS: 'BidCoS-RF:1',
        TYPE: 'VIRTUAL_KEY',
        PARENT: 'BidCoS-RF',
        PARENT_TYPE: 'HM-RCV-50',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH KEYMATIC WINMATIC',
        LINK_TARGET_ROLES: '',
        FLAGS: 1,
        VERSION: 1,
    },
    {
        ADDRESS: 'BidCoS-RF:2',
        TYPE: 'VIRTUAL_KEY',
        PARENT: 'BidCoS-RF',
        PARENT_TYPE: 'HM-RCV-50',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 2,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH KEYMATIC WINMATIC',
        LINK_TARGET_ROLES: '',
        FLAGS: 1,
        VERSION: 1,
    },
    {
        ADDRESS: 'MEQ0123456',
        TYPE: 'HM-LC-Sw1-Pl-CT-R1',
        PARENT: '',
        CHILDREN: ['MEQ0123456:0', 'MEQ0123456:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '2.5',
        AVAILABLE_FIRMWARE: '2.5',
        VERSION: 8,
        FLAGS: 1,
        RX_MODE: 1,
        INTERFACE: 'BidCoS-RF',
        ROAMING: 0,
        RF_ADDRESS: 4_132_819,
        UPDATABLE: 1,
    },
    {
        ADDRESS: 'MEQ0123456:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'MEQ0123456',
        PARENT_TYPE: 'HM-LC-Sw1-Pl-CT-R1',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 8,
    },
    {
        ADDRESS: 'MEQ0123456:1',
        TYPE: 'SWITCH',
        PARENT: 'MEQ0123456',
        PARENT_TYPE: 'HM-LC-Sw1-Pl-CT-R1',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 2,
        LINK_SOURCE_ROLES: '',
        LINK_TARGET_ROLES: 'SWITCH',
        FLAGS: 1,
        VERSION: 8,
    },
    // Issue #97, task 58: two smoke detectors in one team. rfd lists the team as a pseudo device of
    // its own (`*` plus the serial of the detector it came from, type `HM-Sec-SD-2-Team`) whose
    // `:1` channel carries the members in TEAM_CHANNELS; each detector channel carries TEAM, the
    // team channel it is in. Every detector starts in a team of its own ("im Moment hat jeder
    // Melder seine eigene Gruppe"); here the second one has been moved into the first one's team.
    {
        ADDRESS: 'NEQ1000001',
        TYPE: 'HM-Sec-SD-2',
        PARENT: '',
        CHILDREN: ['NEQ1000001:0', 'NEQ1000001:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.4',
        VERSION: 1,
        FLAGS: 1,
        RX_MODE: 12,
        RF_ADDRESS: 5_000_001,
    },
    {
        ADDRESS: 'NEQ1000001:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'NEQ1000001',
        PARENT_TYPE: 'HM-Sec-SD-2',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 1,
    },
    {
        ADDRESS: 'NEQ1000001:1',
        TYPE: 'SMOKE_DETECTOR',
        PARENT: 'NEQ1000001',
        PARENT_TYPE: 'HM-Sec-SD-2',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        FLAGS: 1,
        VERSION: 1,
        TEAM: '*NEQ1000001:1',
        TEAM_TAG: 'smoke_detector',
    },
    {
        ADDRESS: 'NEQ1000002',
        TYPE: 'HM-Sec-SD-2',
        PARENT: '',
        CHILDREN: ['NEQ1000002:0', 'NEQ1000002:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.4',
        VERSION: 1,
        FLAGS: 1,
        RX_MODE: 12,
        RF_ADDRESS: 5_000_002,
    },
    {
        ADDRESS: 'NEQ1000002:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'NEQ1000002',
        PARENT_TYPE: 'HM-Sec-SD-2',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 1,
    },
    {
        ADDRESS: 'NEQ1000002:1',
        TYPE: 'SMOKE_DETECTOR',
        PARENT: 'NEQ1000002',
        PARENT_TYPE: 'HM-Sec-SD-2',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        FLAGS: 1,
        VERSION: 1,
        TEAM: '*NEQ1000001:1',
        TEAM_TAG: 'smoke_detector',
    },
    {
        ADDRESS: '*NEQ1000001',
        TYPE: 'HM-Sec-SD-2-Team',
        PARENT: '',
        CHILDREN: ['*NEQ1000001:0', '*NEQ1000001:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.0',
        VERSION: 3,
        FLAGS: 9,
        RX_MODE: 0,
    },
    {
        ADDRESS: '*NEQ1000001:0',
        TYPE: 'MAINTENANCE',
        PARENT: '*NEQ1000001',
        PARENT_TYPE: 'HM-Sec-SD-2-Team',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 3,
    },
    {
        ADDRESS: '*NEQ1000001:1',
        TYPE: 'SMOKE_DETECTOR_TEAM_V2',
        PARENT: '*NEQ1000001',
        PARENT_TYPE: 'HM-Sec-SD-2-Team',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 1,
        DIRECTION: 0,
        FLAGS: 1,
        VERSION: 3,
        TEAM_TAG: 'smoke_detector',
        TEAM_CHANNELS: ['NEQ1000001:1', 'NEQ1000002:1'],
    },
    {
        ADDRESS: 'JEQ0234567',
        TYPE: 'HM-PBI-4-FM',
        PARENT: '',
        CHILDREN: ['JEQ0234567:0', 'JEQ0234567:1', 'JEQ0234567:2'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.4',
        VERSION: 15,
        FLAGS: 1,
        RX_MODE: 12,
        INTERFACE: 'BidCoS-RF',
        ROAMING: 0,
        RF_ADDRESS: 4_298_112,
    },
    {
        ADDRESS: 'JEQ0234567:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'JEQ0234567',
        PARENT_TYPE: 'HM-PBI-4-FM',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 15,
    },
    {
        ADDRESS: 'JEQ0234567:1',
        TYPE: 'KEY',
        PARENT: 'JEQ0234567',
        PARENT_TYPE: 'HM-PBI-4-FM',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH KEYMATIC WINMATIC',
        LINK_TARGET_ROLES: '',
        FLAGS: 1,
        VERSION: 15,
    },
    {
        ADDRESS: 'JEQ0234567:2',
        TYPE: 'KEY',
        PARENT: 'JEQ0234567',
        PARENT_TYPE: 'HM-PBI-4-FM',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 2,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH KEYMATIC WINMATIC',
        LINK_TARGET_ROLES: '',
        FLAGS: 1,
        VERSION: 15,
    },
    {
        ADDRESS: 'KEQ0345678',
        TYPE: 'HM-CC-RT-DN',
        PARENT: '',
        CHILDREN: ['KEQ0345678:0', 'KEQ0345678:4'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.10',
        AVAILABLE_FIRMWARE: '1.11',
        VERSION: 20,
        FLAGS: 1,
        RX_MODE: 12,
        INTERFACE: 'BidCoS-RF',
        ROAMING: 0,
        RF_ADDRESS: 5_012_733,
        UPDATABLE: 1,
    },
    {
        ADDRESS: 'KEQ0345678:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'KEQ0345678',
        PARENT_TYPE: 'HM-CC-RT-DN',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 20,
    },
    {
        ADDRESS: 'KEQ0345678:4',
        TYPE: 'CLIMATECONTROL_RT_TRANSCEIVER',
        PARENT: 'KEQ0345678',
        PARENT_TYPE: 'HM-CC-RT-DN',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 4,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'THERMALCONTROL_TRANSMIT',
        LINK_TARGET_ROLES: '',
        FLAGS: 1,
        VERSION: 20,
    },
    {
        ADDRESS: 'LEQ0456789',
        TYPE: 'HM-Sec-SC-2',
        PARENT: '',
        CHILDREN: ['LEQ0456789:0', 'LEQ0456789:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '2.2',
        VERSION: 16,
        FLAGS: 1,
        RX_MODE: 12,
        INTERFACE: 'BidCoS-RF',
        ROAMING: 0,
        RF_ADDRESS: 5_298_004,
    },
    {
        ADDRESS: 'LEQ0456789:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'LEQ0456789',
        PARENT_TYPE: 'HM-Sec-SC-2',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 16,
    },
    {
        ADDRESS: 'LEQ0456789:1',
        TYPE: 'SHUTTER_CONTACT',
        PARENT: 'LEQ0456789',
        PARENT_TYPE: 'HM-Sec-SC-2',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'WINDOW_SWITCH_RECEIVER',
        LINK_TARGET_ROLES: '',
        FLAGS: 1,
        VERSION: 16,
    },
    {
        ADDRESS: 'GEQ0567890',
        TYPE: 'HM-LC-Dim1T-FM',
        PARENT: '',
        CHILDREN: ['GEQ0567890:0', 'GEQ0567890:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '2.2',
        VERSION: 34,
        FLAGS: 1,
        RX_MODE: 1,
        INTERFACE: 'BidCoS-RF',
        ROAMING: 0,
        RF_ADDRESS: 3_912_004,
    },
    {
        ADDRESS: 'GEQ0567890:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'GEQ0567890',
        PARENT_TYPE: 'HM-LC-Dim1T-FM',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 34,
    },
    {
        ADDRESS: 'GEQ0567890:1',
        TYPE: 'DIMMER',
        PARENT: 'GEQ0567890',
        PARENT_TYPE: 'HM-LC-Dim1T-FM',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 2,
        LINK_SOURCE_ROLES: '',
        LINK_TARGET_ROLES: 'SWITCH',
        FLAGS: 1,
        VERSION: 34,
    },
];

const HMIP_DEVICES: DeviceDescription[] = [
    {
        ADDRESS: 'HmIP-RCV-50',
        TYPE: 'HmIP-RCV-50',
        PARENT: '',
        CHILDREN: ['HmIP-RCV-50:0', 'HmIP-RCV-50:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.0.0',
        VERSION: 1,
        FLAGS: 9,
        RX_MODE: 1,
        SUBTYPE: '',
    },
    {
        ADDRESS: 'HmIP-RCV-50:0',
        TYPE: 'MAINTENANCE',
        PARENT: 'HmIP-RCV-50',
        PARENT_TYPE: 'HmIP-RCV-50',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 1,
    },
    {
        ADDRESS: 'HmIP-RCV-50:1',
        TYPE: 'VIRTUAL_KEY',
        PARENT: 'HmIP-RCV-50',
        PARENT_TYPE: 'HmIP-RCV-50',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH',
        FLAGS: 1,
        VERSION: 1,
    },
    {
        ADDRESS: '000A1B2C3D4E5F',
        TYPE: 'HmIP-BSM',
        SUBTYPE: 'BSM',
        PARENT: '',
        CHILDREN: ['000A1B2C3D4E5F:0', '000A1B2C3D4E5F:1', '000A1B2C3D4E5F:4'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '2.10.4',
        AVAILABLE_FIRMWARE: '2.12.0',
        VERSION: 40,
        FLAGS: 1,
        RX_MODE: 1,
        INTERFACE: 'HmIP-RF',
        UPDATABLE: 1,
    },
    {
        ADDRESS: '000A1B2C3D4E5F:0',
        TYPE: 'MAINTENANCE',
        PARENT: '000A1B2C3D4E5F',
        PARENT_TYPE: 'HmIP-BSM',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 40,
    },
    {
        ADDRESS: '000A1B2C3D4E5F:1',
        TYPE: 'KEY_TRANSCEIVER',
        PARENT: '000A1B2C3D4E5F',
        PARENT_TYPE: 'HmIP-BSM',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH',
        FLAGS: 1,
        VERSION: 40,
    },
    {
        ADDRESS: '000A1B2C3D4E5F:4',
        TYPE: 'SWITCH_VIRTUAL_RECEIVER',
        PARENT: '000A1B2C3D4E5F',
        PARENT_TYPE: 'HmIP-BSM',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 4,
        DIRECTION: 2,
        LINK_TARGET_ROLES: 'SWITCH',
        FLAGS: 1,
        VERSION: 40,
    },
    {
        ADDRESS: '0011D3C9A1B2C3',
        TYPE: 'HmIP-SWDO',
        SUBTYPE: 'SWDO',
        PARENT: '',
        CHILDREN: ['0011D3C9A1B2C3:0', '0011D3C9A1B2C3:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.4.6',
        VERSION: 12,
        FLAGS: 1,
        RX_MODE: 8,
        INTERFACE: 'HmIP-RF',
    },
    {
        ADDRESS: '0011D3C9A1B2C3:0',
        TYPE: 'MAINTENANCE',
        PARENT: '0011D3C9A1B2C3',
        PARENT_TYPE: 'HmIP-SWDO',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 12,
    },
    {
        ADDRESS: '0011D3C9A1B2C3:1',
        TYPE: 'SHUTTER_CONTACT',
        PARENT: '0011D3C9A1B2C3',
        PARENT_TYPE: 'HmIP-SWDO',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'WINDOW_SWITCH_RECEIVER',
        FLAGS: 1,
        VERSION: 12,
    },
    {
        ADDRESS: '3014F711A0001F',
        TYPE: 'HmIP-eTRV-2',
        SUBTYPE: 'eTRV',
        PARENT: '',
        CHILDREN: ['3014F711A0001F:0', '3014F711A0001F:1'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '2.4.4',
        VERSION: 34,
        FLAGS: 1,
        RX_MODE: 8,
        INTERFACE: 'HmIP-RF',
    },
    {
        ADDRESS: '3014F711A0001F:0',
        TYPE: 'MAINTENANCE',
        PARENT: '3014F711A0001F',
        PARENT_TYPE: 'HmIP-eTRV-2',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 34,
    },
    {
        ADDRESS: '3014F711A0001F:1',
        TYPE: 'HEATING_CLIMATECONTROL_TRANSCEIVER',
        PARENT: '3014F711A0001F',
        PARENT_TYPE: 'HmIP-eTRV-2',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 2,
        LINK_TARGET_ROLES: 'THERMALCONTROL_TRANSMIT',
        FLAGS: 1,
        VERSION: 34,
    },
    {
        ADDRESS: '0001D8A9B7C6D5',
        TYPE: 'HmIP-WRC2',
        SUBTYPE: 'WRC2',
        PARENT: '',
        CHILDREN: ['0001D8A9B7C6D5:0', '0001D8A9B7C6D5:1', '0001D8A9B7C6D5:2'],
        PARAMSETS: ['MASTER'],
        FIRMWARE: '1.2.6',
        VERSION: 10,
        FLAGS: 1,
        RX_MODE: 8,
        INTERFACE: 'HmIP-RF',
    },
    {
        ADDRESS: '0001D8A9B7C6D5:0',
        TYPE: 'MAINTENANCE',
        PARENT: '0001D8A9B7C6D5',
        PARENT_TYPE: 'HmIP-WRC2',
        PARAMSETS: ['MASTER', 'VALUES'],
        INDEX: 0,
        DIRECTION: 0,
        FLAGS: 3,
        VERSION: 10,
    },
    {
        ADDRESS: '0001D8A9B7C6D5:1',
        TYPE: 'KEY_TRANSCEIVER',
        PARENT: '0001D8A9B7C6D5',
        PARENT_TYPE: 'HmIP-WRC2',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 1,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH',
        FLAGS: 1,
        VERSION: 10,
    },
    {
        ADDRESS: '0001D8A9B7C6D5:2',
        TYPE: 'KEY_TRANSCEIVER',
        PARENT: '0001D8A9B7C6D5',
        PARENT_TYPE: 'HmIP-WRC2',
        PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
        INDEX: 2,
        DIRECTION: 1,
        LINK_SOURCE_ROLES: 'SWITCH',
        FLAGS: 1,
        VERSION: 10,
    },
    // Task 97: two plug actuators, router-capable mains devices: the first routes, the second has its
    // router module switched off (see DEMO_PARAMSET_VALUES)
    ...(
        [
            ['0001D709A1B2C3', 'HMIP-PSM', '2.6.2'],
            ['0001D70AB2C3D4', 'HmIP-PSMCO', '1.26.22'],
        ] as const
    ).flatMap(([serial, type, firmware]): DeviceDescription[] => [
        {
            ADDRESS: serial,
            TYPE: type,
            SUBTYPE: 'PSM',
            PARENT: '',
            CHILDREN: [`${serial}:0`, `${serial}:3`],
            PARAMSETS: ['MASTER'],
            FIRMWARE: firmware,
            VERSION: 9,
            FLAGS: 1,
            RX_MODE: 0,
            INTERFACE: 'HmIP-RF',
        },
        {
            ADDRESS: `${serial}:0`,
            TYPE: 'MAINTENANCE',
            PARENT: serial,
            PARENT_TYPE: type,
            PARAMSETS: ['MASTER', 'VALUES'],
            INDEX: 0,
            DIRECTION: 0,
            FLAGS: 3,
            VERSION: 9,
        },
        {
            ADDRESS: `${serial}:3`,
            TYPE: 'SWITCH_VIRTUAL_RECEIVER',
            PARENT: serial,
            PARENT_TYPE: type,
            PARAMSETS: ['MASTER', 'LINK', 'VALUES'],
            INDEX: 3,
            DIRECTION: 2,
            LINK_TARGET_ROLES: 'SWITCH',
            FLAGS: 1,
            VERSION: 9,
        },
    ]),
    // Task 58: three HmIP smoke detectors. Their smoke channel's MASTER carries GROUP_1 … GROUP_8;
    // the first two share GROUP_1, the third is in no group. The rows `*GROUP_n` the device list
    // draws for them are synthesised from these values - hmipserver has no group object.
    ...['0001D3C9000001', '0001D3C9000002', '0001D3C9000003'].flatMap((serial): DeviceDescription[] => [
        {
            ADDRESS: serial,
            TYPE: 'HmIP-SWSD',
            PARENT: '',
            CHILDREN: [`${serial}:0`, `${serial}:1`],
            PARAMSETS: ['MASTER'],
            FIRMWARE: '1.0.12',
            VERSION: 1,
            FLAGS: 1,
            RX_MODE: 3,
            INTERFACE: 'HmIP-RF',
        },
        {
            ADDRESS: `${serial}:0`,
            TYPE: 'MAINTENANCE',
            PARENT: serial,
            PARENT_TYPE: 'HmIP-SWSD',
            PARAMSETS: ['MASTER', 'VALUES'],
            INDEX: 0,
            DIRECTION: 0,
            FLAGS: 3,
            VERSION: 1,
        },
        {
            ADDRESS: `${serial}:1`,
            TYPE: 'SMOKE_DETECTOR',
            PARENT: serial,
            PARENT_TYPE: 'HmIP-SWSD',
            PARAMSETS: ['MASTER', 'VALUES'],
            INDEX: 1,
            DIRECTION: 1,
            FLAGS: 1,
            VERSION: 1,
        },
    ]),
    // The ways a device is connected: two access points on the network (their channel 0 has an
    // IP_ADDRESS), a gateway that is reached over IP (RX_MODE 14) and an actuator on the wired bus (12)
    ...(
        [
            ['3014F711A0002B', 'HmIP-HAP', '2.4.12', 0, undefined],
            ['3014F711A0003C', 'HmIPW-DRAP', '2.2.24', 0, undefined],
            ['0031A0C9D1E2F3', 'HmIP-DRG-DALI', '1.4.8', 14, 'UNIVERSAL_LIGHT_RECEIVER'],
            ['0026DD89E1F2A3', 'HmIPW-DRS8', '1.2.4', 12, 'SWITCH_VIRTUAL_RECEIVER'],
        ] as const
    ).flatMap(([serial, type, firmware, rxMode, channel]): DeviceDescription[] => [
        {
            ADDRESS: serial,
            TYPE: type,
            PARENT: '',
            CHILDREN: channel === undefined ? [`${serial}:0`] : [`${serial}:0`, `${serial}:1`],
            PARAMSETS: ['MASTER'],
            FIRMWARE: firmware,
            VERSION: 2,
            FLAGS: 1,
            RX_MODE: rxMode,
            INTERFACE: 'HmIP-RF',
        },
        {
            ADDRESS: `${serial}:0`,
            TYPE: 'MAINTENANCE',
            PARENT: serial,
            PARENT_TYPE: type,
            PARAMSETS: ['MASTER', 'VALUES'],
            INDEX: 0,
            DIRECTION: 0,
            FLAGS: 3,
            VERSION: 2,
        },
        ...(channel === undefined
            ? []
            : [
                  {
                      ADDRESS: `${serial}:1`,
                      TYPE: channel,
                      PARENT: serial,
                      PARENT_TYPE: type,
                      PARAMSETS: ['MASTER', 'VALUES'],
                      INDEX: 1,
                      DIRECTION: 2,
                      LINK_TARGET_ROLES: 'SWITCH',
                      FLAGS: 1,
                      VERSION: 2,
                  },
              ]),
    ]),
];

/** The devices of one demo interface, as `devices.list` would answer. */
export const DEMO_DEVICES: Readonly<Record<DemoInterfaceName, DeviceDescription[]>> = {
    'BidCos-RF': BIDCOS_DEVICES,
    'HmIP-RF': HMIP_DEVICES,
};

/** Friendly names as ReGa would deliver them; a few addresses deliberately have none. */
export const DEMO_NAMES: NameMap = {
    'BidCoS-RF': 'CCU',
    MEQ0123456: 'Licht Küche',
    'MEQ0123456:1': 'Licht Küche:1',
    JEQ0234567: 'Taster Flur',
    'JEQ0234567:1': 'Taster Flur:1',
    'JEQ0234567:2': 'Taster Flur:2',
    KEQ0345678: 'Thermostat Bad',
    'KEQ0345678:4': 'Thermostat Bad:4',
    LEQ0456789: 'Fenster Schlafzimmer',
    'LEQ0456789:1': 'Fenster Schlafzimmer:1',
    GEQ0567890: 'Dimmer Wohnzimmer',
    'GEQ0567890:1': 'Dimmer Wohnzimmer:1',
    '000A1B2C3D4E5F': 'Schaltaktor Terrasse',
    '000A1B2C3D4E5F:4': 'Schaltaktor Terrasse:4',
    '0011D3C9A1B2C3': 'Fenster Arbeitszimmer',
    '3014F711A0001F': 'Heizung Arbeitszimmer',
    '0001D8A9B7C6D5': 'Wandtaster Diele',
    '0001D709A1B2C3': 'Steckdose Wohnzimmer',
    '0001D70AB2C3D4': 'Steckdose Büro',
    NEQ1000001: 'Rauchmelder Flur',
    'NEQ1000001:1': 'Rauchmelder Flur:1',
    NEQ1000002: 'Rauchmelder Küche',
    'NEQ1000002:1': 'Rauchmelder Küche:1',
    '*NEQ1000001': 'Rauchmelder Gruppe',
    '0001D3C9000001': 'Rauchmelder Schlafzimmer',
    '0001D3C9000001:1': 'Rauchmelder Schlafzimmer:1',
    '0001D3C9000002': 'Rauchmelder Kinderzimmer',
    '0001D3C9000002:1': 'Rauchmelder Kinderzimmer:1',
    '0001D3C9000003': 'Rauchmelder Keller',
    '0001D3C9000003:1': 'Rauchmelder Keller:1',
    '3014F711A0002B': 'Access Point Dachboden',
    '3014F711A0003C': 'Wired Access Point',
    '0031A0C9D1E2F3': 'DALI Gateway',
    '0026DD89E1F2A3': 'Schaltaktor Verteiler',
};

export const DEMO_LINKS: Readonly<Record<DemoInterfaceName, LinkRecord[]>> = {
    'BidCos-RF': [
        {
            SENDER: 'JEQ0234567:1',
            RECEIVER: 'MEQ0123456:1',
            NAME: 'Taster Flur - Licht Küche',
            DESCRIPTION: 'Standardverknüpfung Taster - Schaltaktor',
            FLAGS: 0,
        },
        {
            SENDER: 'JEQ0234567:2',
            RECEIVER: 'GEQ0567890:1',
            NAME: 'Taster Flur - Dimmer Wohnzimmer',
            DESCRIPTION: 'Dimmer - ein/aus & heller/dunkler',
            FLAGS: 0,
        },
    ],
    'HmIP-RF': [
        {
            SENDER: '0001D8A9B7C6D5:1',
            RECEIVER: '000A1B2C3D4E5F:4',
            NAME: 'Wandtaster Diele - Schaltaktor Terrasse',
            DESCRIPTION: '',
            FLAGS: 0,
        },
    ],
};

export const DEMO_SERVICE_MESSAGES: ServiceMessage[] = [
    {
        interfaceName: 'BidCos-RF',
        address: 'LEQ0456789:0',
        datapoint: 'LOWBAT',
        value: true,
        since: Date.parse('2026-09-04T18:22:00Z'),
    },
    {
        interfaceName: 'BidCos-RF',
        address: 'KEQ0345678:0',
        datapoint: 'STICKY_UNREACH',
        value: true,
        since: Date.parse('2026-09-05T06:14:00Z'),
    },
];

export const DEMO_RSSI: Readonly<Record<DemoInterfaceName, RssiInfo>> = {
    'BidCos-RF': {
        MEQ0123456: {'BidCoS-RF': [-52, -56], JEQ0234567: [-70, 65_536]},
        JEQ0234567: {'BidCoS-RF': [-60, -36]},
        KEQ0345678: {'BidCoS-RF': [-88, -91]},
        LEQ0456789: {'BidCoS-RF': [-112, 65_536]},
        GEQ0567890: {'BidCoS-RF': [-47, -45]},
    },
    // #155: HmIP has no `rssiInfo`; these are the values of the maintenance channel, filed against
    // the access point exactly as `RssiStore.applyHmipValue` does with the real events.
    'HmIP-RF': {
        '000A1B2C3D4E5F': {'3014F711A0000418971558': [-55, -61]},
        '0001D3C99C1234': {'3014F711A0000418971558': [-73, 65_536]},
        '0001D709A1B2C3': {'3014F711A0000418971558': [-64, -66]},
        '0001D70AB2C3D4': {'3014F711A0000418971558': [-70, -72]},
    },
};

/** The HmIP access point, as `listBidcosInterfaces` answers on hmipserver (#155). */
export const DEMO_HMIP_INTERFACES: BidcosInterfaceInfo[] = [
    {
        ADDRESS: '3014F711A0000418971558',
        TYPE: 'HMIP_CCU2',
        DESCRIPTION: 'HMIP_CCU2 3014F711A0000418971558',
        CONNECTED: true,
        DEFAULT: true,
        DUTY_CYCLE: 1,
        FIRMWARE_VERSION: '4.4.18',
    },
];

export const DEMO_BIDCOS_INTERFACES: BidcosInterfaceInfo[] = [
    {
        ADDRESS: 'BidCoS-RF',
        TYPE: 'CCU2',
        DESCRIPTION: 'CCU2-Coprocessor',
        CONNECTED: true,
        DEFAULT: true,
        DUTY_CYCLE: 1,
        FIRMWARE_VERSION: '2.8.6',
    },
];

/**
 * One interface per state the popup of task 21 draws, so the whole thing can be judged in demo
 * mode: two that are connected, one that is not there, one that is re-subscribing and one that is
 * configured but does not answer.
 *
 * Only the first two carry devices (`DEMO_INTERFACE_NAMES`), which is what the real thing looks
 * like too - an interface that is not connected has nothing to list. The names are real CCU
 * interfaces rather than invented ones: `CUxD` is binrpc on 8701, so the second line of the popup
 * shows a protocol other than xmlrpc somewhere, and `VirtualDevices` is the group process.
 */
export const DEMO_INTERFACE_STATES: InterfaceState[] = [
    {
        name: 'BidCos-RF',
        type: 'BidCos-RF',
        protocol: 'xmlrpc',
        host: 'demo.local',
        port: 2001,
        connected: true,
        lastEvent: Date.parse('2026-09-05T09:59:30Z'),
    },
    {
        name: 'HmIP-RF',
        type: 'HmIP-RF',
        protocol: 'xmlrpc',
        host: 'demo.local',
        port: 2010,
        connected: true,
        lastEvent: Date.parse('2026-09-05T09:59:12Z'),
    },
    {
        // in the default interface list, and not there: a CCU without a wired gateway runs no
        // hs485d. The demo carries it so the "not present" mark of the indicator is visible
        // without a CCU, and so nobody re-introduces the red x that made it look broken.
        name: 'BidCos-Wired',
        type: 'BidCos-Wired',
        protocol: 'xmlrpc',
        host: 'demo.local',
        port: 2000,
        connected: false,
        absent: true,
        error: 'connect ECONNREFUSED demo.local:2000',
    },
    {
        // D-31: `init` is through, the interface is re-sending its devices and the grids are not
        // complete yet - neither the tick nor the cross would be honest.
        name: 'CUxD',
        type: 'CUxD',
        protocol: 'binrpc',
        host: 'demo.local',
        port: 8701,
        connected: true,
        subscribing: true,
        lastEvent: Date.parse('2026-09-05T09:59:58Z'),
    },
    {
        // configured, and the subscription failed: the one state that is really a fault and the only
        // one the popup paints red. The error text is what its title carries; a timeout is "not
        // answering" (B-28), which the popup offers to try again.
        name: 'VirtualDevices',
        type: 'VirtualDevices',
        protocol: 'xmlrpc',
        host: 'demo.local',
        port: 9292,
        connected: false,
        unreachable: true,
        error: 'VirtualDevices: init timed out after 10000 ms',
    },
];

/**
 * Issue #26: the unreach counters of the demo. One device that drops out now and then, one that is
 * away right now - enough for the Funk tab's column to have something to show without a CCU.
 */
export const DEMO_UNREACH: UnreachCounter[] = [
    {
        interfaceName: 'BidCos-RF',
        address: 'MEQ0123456',
        count: 7,
        lastAt: Date.parse('2026-09-05T08:12:00Z'),
    },
    {
        interfaceName: 'BidCos-RF',
        address: 'JEQ0234567',
        count: 2,
        lastAt: Date.parse('2026-09-05T09:58:00Z'),
        unreach: true,
    },
];

/**
 * Issue #97: what `listTeams` answers - the team channels rfd also lists with `listDevices`
 * (task 58: the device list reads the members from there and never needs `listTeams`).
 */
export const DEMO_TEAMS: DeviceDescription[] = BIDCOS_DEVICES.filter(
    (description) => (description.TEAM_CHANNELS ?? []).length > 0,
);

/**
 * D-40, task 25: the metadata store of the demo - a house with two floors, a few rooms and three
 * functions, and a handful of the channels above assigned. The mock transport loads it into core's
 * own `MetaStore`, so every write of the dialog behaves exactly as the backend's `local` provider
 * would, revisions and refusals included.
 */
export const DEMO_META: MetaDocument = {
    format: 1,
    revision: 7,
    objects: {
        'BidCos-RF.MEQ0123456:1': {
            name: DEMO_NAMES['MEQ0123456:1'] ?? '',
            enums: ['room/eg/kueche', 'function/licht'],
            meta: {},
        },
        'BidCos-RF.JEQ0234567:1': {name: DEMO_NAMES['JEQ0234567:1'] ?? '', enums: ['room/eg/flur'], meta: {}},
        'BidCos-RF.KEQ0345678:4': {
            name: DEMO_NAMES['KEQ0345678:4'] ?? '',
            enums: ['room/og/bad', 'function/heizung'],
            meta: {},
        },
        'BidCos-RF.LEQ0456789:1': {
            name: DEMO_NAMES['LEQ0456789:1'] ?? '',
            enums: ['room/og/schlafzimmer', 'function/sicherheit'],
            meta: {},
        },
        'BidCos-RF.GEQ0567890:1': {
            name: DEMO_NAMES['GEQ0567890:1'] ?? '',
            enums: ['room/eg/wohnzimmer', 'function/licht'],
            meta: {},
        },
        'HmIP-RF.000A1B2C3D4E5F:4': {
            name: DEMO_NAMES['000A1B2C3D4E5F:4'] ?? '',
            enums: ['room/aussen', 'function/licht'],
            meta: {},
        },
    },
    enums: {
        room: {
            name: {de: 'Räume', en: 'Rooms'},
            tree: [
                {
                    id: 'eg',
                    name: 'Erdgeschoss',
                    children: [
                        {id: 'kueche', name: 'Küche'},
                        {id: 'wohnzimmer', name: 'Wohnzimmer'},
                        {id: 'flur', name: 'Flur'},
                    ],
                },
                {
                    id: 'og',
                    name: 'Obergeschoss',
                    children: [
                        {id: 'bad', name: 'Bad'},
                        {id: 'schlafzimmer', name: 'Schlafzimmer'},
                    ],
                },
                {id: 'aussen', name: 'Außen'},
            ],
        },
        function: {
            name: {de: 'Gewerke', en: 'Functions'},
            tree: [
                {id: 'licht', name: 'Licht'},
                {id: 'heizung', name: 'Heizung'},
                {id: 'sicherheit', name: 'Sicherheit'},
            ],
        },
        floor: {name: {de: 'Etagen', en: 'Floors'}, tree: []},
    },
};

export const DEMO_REGA_STATE: RegaState = {
    enabled: true,
    reachable: true,
    names: Object.keys(DEMO_NAMES).length,
};

export const DEMO_CONNECTION: ConnectionConfig = {
    host: 'demo.local',
    // The backend answers `interfaces.list` with the state of every *configured* interface, in
    // configuration order, so the fixture's configuration is the list of its states - not only the
    // two that carry devices. Without that the popup would show interfaces the settings dialog
    // does not know about.
    interfaces: DEMO_INTERFACE_STATES.map((state) => state.name),
    autoDetect: true,
    extraInterfaces: [],
    tls: false,
    rega: true,
    callback: {ip: '192.168.1.20', xmlrpcPort: 0, binrpcPort: 0},
    // A profile with a language in it, which since D-36 is the "the user chose one" case and wins
    // over the browser - the demo is what the German README's screenshots are taken from, and the
    // one place in the tree that still shows the field being used rather than left to the browser.
    language: 'de',
    writePaceMs: 250,
    rpcLogFolder: '',
};

export const DEMO_CONFIG: AppConfig = {
    version: '3.0.0-dev.0',
    connection: DEMO_CONNECTION,
    localAddresses: ['192.168.1.20', '10.0.0.5'],
    discovered: [
        {
            address: 'demo.local',
            name: 'Demo-CCU',
            serial: 'KEQ0000001',
            firmware: '3.89.8',
            interfaces: [...DEMO_INTERFACE_NAMES],
        },
    ],
};

/**
 * B-53: what the demo machine answers for the callback address - the demo CCU is in the
 * `192.168.1.0/24` network of its first address; any other host is somewhere the route leads.
 */
export function demoCallbackAddresses(host: string = DEMO_CONNECTION.host): CallbackAddressInfo {
    const local = host === DEMO_CONNECTION.host;
    return {
        host,
        ...(host === '' ? {} : {hostAddress: local ? '192.168.1.2' : '172.16.0.2'}),
        auto: {address: '192.168.1.20', reason: host === '' ? 'first' : local ? 'subnet' : 'route'},
        addresses: [
            {address: '192.168.1.20', inSubnet: local},
            {address: '10.0.0.5', inSubnet: false},
            {address: '127.0.0.1', inSubnet: false},
        ],
    };
}

export const DEMO_EVENTS: EventRecord[] = [
    {
        timestamp: Date.parse('2026-09-05T09:58:41Z'),
        interfaceName: 'BidCos-RF',
        method: 'event',
        address: 'JEQ0234567:1',
        datapoint: 'PRESS_SHORT',
        value: true,
    },
    {
        timestamp: Date.parse('2026-09-05T09:58:41Z'),
        interfaceName: 'BidCos-RF',
        method: 'event',
        address: 'MEQ0123456:1',
        datapoint: 'STATE',
        value: true,
    },
    {
        timestamp: Date.parse('2026-09-05T09:59:12Z'),
        interfaceName: 'HmIP-RF',
        method: 'event',
        address: '0011D3C9A1B2C3:1',
        datapoint: 'STATE',
        value: 1,
    },
    {
        timestamp: Date.parse('2026-09-05T09:59:30Z'),
        interfaceName: 'BidCos-RF',
        method: 'event',
        address: 'KEQ0345678:4',
        datapoint: 'ACTUAL_TEMPERATURE',
        value: 21.5,
    },
];

export const DEMO_RPC_LOG: RpcLogEntry[] = [
    {
        id: 1,
        timestamp: Date.parse('2026-09-05T09:57:02Z'),
        interfaceName: 'BidCos-RF',
        method: 'putParamset',
        params: ['MEQ0123456:1', 'MASTER', {LOGGING: 1}],
        ok: true,
        result: '',
        durationMs: 184,
        origin: 'ui',
    },
    {
        id: 2,
        timestamp: Date.parse('2026-09-05T09:57:44Z'),
        interfaceName: 'HmIP-RF',
        method: 'putParamset',
        params: ['000A1B2C3D4E5F:4', 'MASTER', {PROFILE_MODE: 3}],
        ok: false,
        error: 'Unknown parameter PROFILE_MODE',
        durationMs: 902,
        origin: 'ui',
    },
    // task 48: the backend's own calls and the console's are in the log too
    {
        id: 3,
        timestamp: Date.parse('2026-09-05T09:58:00Z'),
        interfaceName: 'HmIP-RF',
        method: 'ping',
        params: ['hmm'],
        ok: true,
        result: '',
        durationMs: 8,
        origin: 'background',
    },
    {
        id: 4,
        timestamp: Date.parse('2026-09-05T09:58:30Z'),
        interfaceName: 'BidCos-RF',
        method: 'getVersion',
        params: [],
        ok: true,
        result: '2.3.4',
        durationMs: 15,
        origin: 'console',
    },
];

/** A short method catalogue so the console tab has something to show before task 8 fills it. */
export const DEMO_RPC_METHODS: RpcMethodInfo[] = [
    {name: 'listDevices', help: 'Returns the device descriptions of the interface.', params: []},
    {
        name: 'getParamset',
        help: 'Reads a paramset of a device or channel.',
        params: [
            {name: 'address', type: 'String'},
            {name: 'paramsetKey', type: 'String', values: ['MASTER', 'VALUES']},
        ],
    },
    {
        name: 'setValue',
        help: 'Writes one value of the VALUES paramset.',
        params: [
            {name: 'address', type: 'String'},
            {name: 'valueKey', type: 'String'},
            {name: 'value', type: 'Any'},
        ],
    },
    {name: 'rssiInfo', help: 'Returns the RSSI matrix.', params: []},
    {
        name: 'putParamset',
        help: 'Writes a paramset of a device or channel.',
        params: [
            {name: 'address', type: 'String'},
            {name: 'paramsetKey', type: 'String', values: ['MASTER', 'VALUES']},
            {name: 'set', type: 'Struct'},
        ],
    },
    {
        name: 'deleteDevice',
        help: 'Removes a device from the interface process.',
        params: [
            {name: 'address', type: 'String'},
            {name: 'flags', type: 'Integer'},
        ],
    },
    {name: 'listBidcosInterfaces', help: 'Returns the BidCos interfaces.', params: []},
];

/** Events the demo mode fires on a timer so the events tab moves without a CCU. */
export const DEMO_EVENT_SCRIPT: ReadonlyArray<Omit<EventRecord, 'timestamp'>> = [
    {interfaceName: 'BidCos-RF', method: 'event', address: 'JEQ0234567:1', datapoint: 'PRESS_SHORT', value: true},
    {interfaceName: 'BidCos-RF', method: 'event', address: 'MEQ0123456:1', datapoint: 'STATE', value: true},
    {interfaceName: 'BidCos-RF', method: 'event', address: 'MEQ0123456:1', datapoint: 'STATE', value: false},
    {
        interfaceName: 'BidCos-RF',
        method: 'event',
        address: 'KEQ0345678:4',
        datapoint: 'ACTUAL_TEMPERATURE',
        value: 21.7,
    },
    {interfaceName: 'HmIP-RF', method: 'event', address: '0011D3C9A1B2C3:1', datapoint: 'STATE', value: 0},
    {interfaceName: 'HmIP-RF', method: 'event', address: '3014F711A0001F:1', datapoint: 'LEVEL', value: 0.35},
    {interfaceName: 'BidCos-RF', method: 'event', address: 'GEQ0567890:1', datapoint: 'LEVEL', value: 0.9},
];

/** Is this one of the two interfaces the fixture knows? */
export function isDemoInterface(name: string): name is DemoInterfaceName {
    return (DEMO_INTERFACE_NAMES as readonly string[]).includes(name);
}

/**
 * Paramset descriptions per channel type, so the paramset editor, the link editor and the write
 * preview can be operated in demo mode and asserted in a test.
 *
 * They are plausible, not dumps: a `SWITCH` really does have `LOGGING`, `TRANSMIT_TRY_MAX` and an
 * `ON_TIME` with a `NOT_USED` special (the 111600 of issue #96), and that is the point - the shapes
 * the editor has to render (bool, enum, integer with bounds, float with a unit, a `SPECIAL` value,
 * a read-only datapoint) are all here.
 */
/** The MASTER description of an HmIP-SWSD smoke channel: REPEAT_ENABLE and the eight group booleans. */
const SWSD_MASTER_DESCRIPTION: ParamsetDescription = Object.fromEntries([
    ['REPEAT_ENABLE', {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: true, TAB_ORDER: 0}],
    ...Array.from({length: 8}, (_, i) => [
        `GROUP_${String(i + 1)}`,
        {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: false, TAB_ORDER: i + 1},
    ]),
]) as ParamsetDescription;

/**
 * Task 97: channel 0's MASTER of a router-capable HmIP device, cut to the two routing switches -
 * `ROUTER_MODULE_ENABLED` (forwards for others) and `ENABLE_ROUTING` (may use a router itself).
 */
const ROUTER_MASTER_DESCRIPTION: ParamsetDescription = {
    ROUTER_MODULE_ENABLED: {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: false, MIN: false, MAX: true},
    ENABLE_ROUTING: {TYPE: 'BOOL', OPERATIONS: 3, FLAGS: 1, DEFAULT: true, MIN: false, MAX: true},
};

/**
 * Task 98: the routing table of the demo's router, the HMIP-PSM - the access point, two neighbours
 * and one device reached through the wall remote, in eQ-3's numbered `DYNAMIC_ROUTE_*` fields.
 */
const PLUG_ROUTES: ReadonlyArray<{
    destination: string;
    nextHop: string;
    distance: number;
    rssi?: number;
    ac?: boolean;
}> = [
    {destination: '3014F711A0000418971558', nextHop: '3014F711A0000418971558', distance: 1, rssi: -64, ac: true},
    {destination: '0011D3C9A1B2C3', nextHop: '0011D3C9A1B2C3', distance: 1, rssi: -71},
    {destination: '0001D8A9B7C6D5', nextHop: '0001D8A9B7C6D5', distance: 1, rssi: -78},
    {destination: '3014F711A0001F', nextHop: '0001D8A9B7C6D5', distance: 2},
];
const PLUG_ROUTING_TABLE: Paramset = Object.fromEntries(
    PLUG_ROUTES.flatMap((route, index): Array<[string, string | number | boolean]> => [
        [`DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_${String(index)}`, route.destination],
        [`DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_${String(index)}`, route.nextHop],
        [`DYNAMIC_ROUTE_DISTANCE_${String(index)}`, route.distance],
        ...(route.rssi === undefined
            ? []
            : [[`DYNAMIC_ROUTE_RSSI_${String(index)}`, route.rssi] satisfies [string, number]]),
        [`DYNAMIC_ROUTE_IS_NEIGHBOUR_${String(index)}`, route.distance === 1],
        [`DYNAMIC_ROUTE_IS_STATIC_ROUTE_${String(index)}`, false],
        [`DYNAMIC_ROUTE_OM_ACCESS_CONTROLLER_${String(index)}`, route.ac === true],
        [`DYNAMIC_ROUTE_OM_VALID_${String(index)}`, true],
    ]),
);

export const DEMO_DESCRIPTIONS: Readonly<Record<string, ParamsetDescription>> = {
    'SWITCH|MASTER': {
        LOGGING: {TYPE: 'ENUM', OPERATIONS: 3, FLAGS: 1, VALUE_LIST: ['OFF', 'ON'], DEFAULT: 1, TAB_ORDER: 1},
        TRANSMIT_TRY_MAX: {TYPE: 'INTEGER', OPERATIONS: 3, FLAGS: 1, MIN: 1, MAX: 10, DEFAULT: 6, TAB_ORDER: 2},
        ON_TIME: {
            TYPE: 'FLOAT',
            OPERATIONS: 3,
            FLAGS: 1,
            MIN: 0,
            MAX: 8590,
            UNIT: 's',
            DEFAULT: 0,
            TAB_ORDER: 3,
            SPECIAL: [{ID: 'NOT_USED', VALUE: 111_600}],
        },
        STATUSINFO_MINDELAY: {TYPE: 'INTEGER', OPERATIONS: 3, FLAGS: 1, MIN: 0, MAX: 15, DEFAULT: 2, TAB_ORDER: 4},
    },
    'SWITCH|VALUES': {
        STATE: {TYPE: 'BOOL', OPERATIONS: 7, FLAGS: 1, DEFAULT: false, TAB_ORDER: 1},
        WORKING: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 1, DEFAULT: false, TAB_ORDER: 2},
        INHIBIT: {TYPE: 'BOOL', OPERATIONS: 7, FLAGS: 1, DEFAULT: false, TAB_ORDER: 3},
    },
    'DIMMER|MASTER': {
        LOGGING: {TYPE: 'ENUM', OPERATIONS: 3, FLAGS: 1, VALUE_LIST: ['OFF', 'ON'], DEFAULT: 1, TAB_ORDER: 1},
        DIM_STEP: {TYPE: 'FLOAT', OPERATIONS: 3, FLAGS: 1, MIN: 0, MAX: 1, UNIT: '100%', DEFAULT: 0.05, TAB_ORDER: 2},
    },
    'DIMMER|VALUES': {
        LEVEL: {TYPE: 'FLOAT', OPERATIONS: 7, FLAGS: 1, MIN: 0, MAX: 1, UNIT: '100%', DEFAULT: 0, TAB_ORDER: 1},
        WORKING: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 1, DEFAULT: false, TAB_ORDER: 2},
    },
    'KEY|MASTER': {
        LONG_PRESS_TIME: {TYPE: 'FLOAT', OPERATIONS: 3, FLAGS: 1, MIN: 0.3, MAX: 1.8, UNIT: 's', DEFAULT: 0.4},
        DBL_PRESS_TIME: {TYPE: 'FLOAT', OPERATIONS: 3, FLAGS: 1, MIN: 0, MAX: 1.5, UNIT: 's', DEFAULT: 0},
    },
    'KEY|VALUES': {
        PRESS_SHORT: {TYPE: 'ACTION', OPERATIONS: 6, FLAGS: 1},
        PRESS_LONG: {TYPE: 'ACTION', OPERATIONS: 6, FLAGS: 1},
    },
    'SWITCH_VIRTUAL_RECEIVER|MASTER': {
        LOGGING: {TYPE: 'ENUM', OPERATIONS: 3, FLAGS: 1, VALUE_LIST: ['OFF', 'ON'], DEFAULT: 1},
    },
    'SWITCH_VIRTUAL_RECEIVER|LINK': {
        SHORT_ON_TIME: {
            TYPE: 'FLOAT',
            OPERATIONS: 3,
            FLAGS: 1,
            MIN: 0,
            MAX: 8590,
            UNIT: 's',
            DEFAULT: 111_600,
            SPECIAL: [{ID: 'NOT_USED', VALUE: 111_600}],
        },
        SHORT_ON_LEVEL: {TYPE: 'FLOAT', OPERATIONS: 3, FLAGS: 1, MIN: 0, MAX: 1, UNIT: '100%', DEFAULT: 1},
        SHORT_ACTION_TYPE: {
            TYPE: 'ENUM',
            OPERATIONS: 3,
            FLAGS: 1,
            VALUE_LIST: ['INACTIVE', 'JUMP_TO_TARGET', 'TOGGLE_TO_COUNTER', 'TOGGLE_INVERSE_TO_COUNTER'],
            DEFAULT: 1,
        },
        UI_HINT: {TYPE: 'STRING', OPERATIONS: 3, FLAGS: 2, DEFAULT: ''},
    },
    'KEY_TRANSCEIVER|LINK': {
        LONG_PRESS_TIME: {TYPE: 'FLOAT', OPERATIONS: 3, FLAGS: 1, MIN: 0.3, MAX: 1.8, UNIT: 's', DEFAULT: 0.4},
    },
    'MAINTENANCE|VALUES': {
        UNREACH: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 9, DEFAULT: false},
        STICKY_UNREACH: {TYPE: 'BOOL', OPERATIONS: 7, FLAGS: 9, DEFAULT: false},
        LOWBAT: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 9, DEFAULT: false},
    },
    /** B-24: the HM-CC-RT-DN's fault report, an ENUM service message on channel 4. */
    'CLIMATECONTROL_RT_TRANSCEIVER|VALUES': {
        FAULT_REPORTING: {
            TYPE: 'ENUM',
            OPERATIONS: 5,
            FLAGS: 9,
            DEFAULT: 0,
            MIN: 0,
            MAX: 7,
            VALUE_LIST: [
                'NO_FAULT',
                'VALVE_TIGHT',
                'ADJUSTING_RANGE_TOO_LARGE',
                'ADJUSTING_RANGE_TOO_SMALL',
                'COMMUNICATION_ERROR',
                '',
                'LOWBAT',
                'VALVE_ERROR_POSITION',
            ],
        },
    },
    /** A device (not a channel) - keyed by the empty channel type. */
    '|MASTER': {
        ARR_TIMEOUT: {TYPE: 'INTEGER', OPERATIONS: 3, FLAGS: 1, MIN: 1, MAX: 20, DEFAULT: 10},
    },
    // Task 97: the maintenance channel of the two router-capable devices
    '0001D709A1B2C3:0|MASTER': ROUTER_MASTER_DESCRIPTION,
    '0001D70AB2C3D4:0|MASTER': ROUTER_MASTER_DESCRIPTION,
    ...Object.fromEntries(
        ['3014F711A0002B', '3014F711A0003C'].flatMap((serial): Array<[string, ParamsetDescription]> => [
            [`${serial}:0|MASTER`, ROUTER_MASTER_DESCRIPTION],
            [
                `${serial}:0|VALUES`,
                {
                    UNREACH: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 9, DEFAULT: false},
                    CONFIG_PENDING: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 9, DEFAULT: false},
                    DUTY_CYCLE: {TYPE: 'BOOL', OPERATIONS: 5, FLAGS: 9, DEFAULT: false},
                    IP_ADDRESS: {TYPE: 'STRING', OPERATIONS: 5, FLAGS: 1, DEFAULT: ''},
                },
            ],
        ]),
    ),
    // Task 58: the HmIP-SWSD smoke channel, by address (see DEMO_PARAMSET_VALUES)
    '0001D3C9000001:1|MASTER': SWSD_MASTER_DESCRIPTION,
    '0001D3C9000002:1|MASTER': SWSD_MASTER_DESCRIPTION,
    '0001D3C9000003:1|MASTER': SWSD_MASTER_DESCRIPTION,
};

/** An HmIP-SWSD smoke channel's MASTER with no group set, as hmipserver answers it. */
const SWSD_MASTER: Paramset = {
    REPEAT_ENABLE: true,
    GROUP_1: false,
    GROUP_2: false,
    GROUP_3: false,
    GROUP_4: false,
    GROUP_5: false,
    GROUP_6: false,
    GROUP_7: false,
    GROUP_8: false,
};

/** Current values per channel type and paramset; anything absent falls back to the DEFAULTs. */
export const DEMO_PARAMSET_VALUES: Readonly<Record<string, Paramset>> = {
    'SWITCH|MASTER': {LOGGING: 1, TRANSMIT_TRY_MAX: 6, ON_TIME: 111_600, STATUSINFO_MINDELAY: 2},
    'SWITCH|VALUES': {STATE: true, WORKING: false, INHIBIT: false},
    'DIMMER|MASTER': {LOGGING: 1, DIM_STEP: 0.05},
    'DIMMER|VALUES': {LEVEL: 0.9, WORKING: false},
    'KEY|MASTER': {LONG_PRESS_TIME: 0.4, DBL_PRESS_TIME: 0},
    'SWITCH_VIRTUAL_RECEIVER|MASTER': {LOGGING: 1},
    'SWITCH_VIRTUAL_RECEIVER|LINK': {
        SHORT_ON_TIME: 111_600,
        SHORT_ON_LEVEL: 1,
        SHORT_ACTION_TYPE: 1,
        UI_HINT: '',
    },
    'KEY_TRANSCEIVER|LINK': {LONG_PRESS_TIME: 0.4},
    'MAINTENANCE|VALUES': {UNREACH: false, STICKY_UNREACH: false, LOWBAT: false},
    '|MASTER': {ARR_TIMEOUT: 10},
    // Task 97: the first plug routes, the second could but does not
    '0001D709A1B2C3:0|MASTER': {ROUTER_MODULE_ENABLED: true, ENABLE_ROUTING: true},
    '0001D70AB2C3D4:0|MASTER': {ROUTER_MODULE_ENABLED: false, ENABLE_ROUTING: true},
    // Task 98: what it reports as its routes
    '0001D709A1B2C3|ROUTING_TABLE': PLUG_ROUTING_TABLE,
    // the access points: they route, and their address says they are on the network
    ...Object.fromEntries(
        (
            [
                ['3014F711A0002B', '192.0.2.21'],
                ['3014F711A0003C', '192.0.2.22'],
            ] as const
        ).flatMap(([serial, address]): Array<[string, Paramset]> => [
            [`${serial}:0|MASTER`, {ROUTER_MODULE_ENABLED: true, ENABLE_ROUTING: true}],
            [`${serial}:0|VALUES`, {UNREACH: false, CONFIG_PENDING: false, DUTY_CYCLE: false, IP_ADDRESS: address}],
        ]),
    ),
    // Task 58: the HmIP-SWSD smoke channels - by address, because the BidCos detectors' channel is
    // a SMOKE_DETECTOR too and has no GROUP_n
    '0001D3C9000001:1|MASTER': {...SWSD_MASTER, GROUP_1: true},
    '0001D3C9000002:1|MASTER': {...SWSD_MASTER, GROUP_1: true},
    '0001D3C9000003:1|MASTER': SWSD_MASTER,
};

/** Every demo description by address, so the mock can answer without a device index. */
export function demoChannelType(address: string): string {
    for (const list of Object.values(DEMO_DEVICES)) {
        const found = list.find((device) => device.ADDRESS === address);
        if (found) {
            return found.PARENT === undefined || found.PARENT === '' ? '' : found.TYPE;
        }
    }
    return '';
}

/** What `getParamsetDescription` answers in demo mode; `{}` for a combination nothing describes. */
export function demoDescription(address: string, paramset: string): ParamsetDescription {
    return (
        DEMO_DESCRIPTIONS[`${address}|${paramset}`] ??
        DEMO_DESCRIPTIONS[`${demoChannelType(address)}|${paramset}`] ??
        {}
    );
}

/** What `getParamset` answers in demo mode: the address's own values first, then its channel type's. */
export function demoParamset(address: string, paramset: string): Paramset {
    return (
        DEMO_PARAMSET_VALUES[`${address}|${paramset}`] ??
        DEMO_PARAMSET_VALUES[`${demoChannelType(address)}|${paramset}`] ??
        {}
    );
}

/**
 * The files `data.file` serves in demo mode - a hand-cut corner of `data/dist/` so the metadata
 * layer (parameter order, hidden parameters, option presets, translations) is visible without the
 * 9.2 MB data set.
 */
export const DEMO_DATA_FILES: Readonly<Record<string, unknown>> = {
    'data/manifest.json': {
        generatedAt: '2026-09-05T00:00:00.000Z',
        sources: [{name: 'openccu-data', version: '2026.7.2'}],
        receiverTypes: ['SWITCH_VIRTUAL_RECEIVER'],
        languages: ['de', 'en'],
    },
    'data/receiver-type-aliases.json': {},
    'data/master-metadata.json': {
        SWITCH: {
            channelType: 'SWITCH',
            parameterOrder: ['TRANSMIT_TRY_MAX', 'LOGGING', 'ON_TIME'],
            conditionalVisibility: [{trigger: 'LOGGING', triggerValue: 1, show: ['STATUSINFO_MINDELAY']}],
            optionPresets: {ON_TIME: 'duration'},
        },
    },
    'data/option-presets.json': {
        duration: {
            id: 'duration',
            allowCustom: true,
            presets: [
                {template: '5s', value: 5},
                {template: '30s', value: 30},
                {template: '${not_used}', value: 111_600},
            ],
        },
    },
    'data/cross-validations.json': [
        {id: 'onTime', rule: 'lte', paramA: 'STATUSINFO_MINDELAY', paramB: 'TRANSMIT_TRY_MAX', errorKey: 'delay_max'},
    ],
    'data/translations/de.json': {
        language: 'de',
        channelTypes: {SWITCH: 'Schaltaktor'},
        deviceModels: {},
        // B-80: a special's bare id is a key of its own, as the WebUI's `NOT_USED` -> `${stringTableNotUsed}`
        parameters: {LOGGING: 'Statusmeldungen', 'SWITCH|ON_TIME': 'Einschaltdauer', NOT_USED: 'Nicht benutzt'},
        parameterValues: {
            'LOGGING|ON': 'an',
            'LOGGING|OFF': 'aus',
            'CLIMATECONTROL_RT_TRANSCEIVER|FAULT_REPORTING|COMMUNICATION_ERROR': 'Kommunikationsstörung',
        },
        parameterHelp: {LOGGING: '<b>Sendet</b> zyklisch den Status.'},
        uiLabels: {
            not_used: 'nicht benutzt',
            delay_max: 'Verzögerung größer als die Sendeversuche',
            // B-112: as homematic-device-config ships it, with the WebUI's trailing space
            devicelinkofgroup: 'Verknüpfung durch Gruppe ',
        },
    },
    'data/translations/en.json': {
        language: 'en',
        channelTypes: {SWITCH: 'Switch actuator'},
        deviceModels: {},
        parameters: {LOGGING: 'Status messages', NOT_USED: 'Unused'},
        parameterValues: {'CLIMATECONTROL_RT_TRANSCEIVER|FAULT_REPORTING|COMMUNICATION_ERROR': 'Communication error'},
        parameterHelp: {},
        uiLabels: {
            not_used: 'not used',
            delay_max: 'delay larger than the transmit tries',
            devicelinkofgroup: 'Connection by group ',
        },
    },
    'data/profiles/SWITCH_VIRTUAL_RECEIVER.json': {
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
                        SHORT_ON_LEVEL: {kind: 'fixed', value: 1},
                        SHORT_ON_TIME: {kind: 'fixed', value: 111_600},
                    },
                },
                {
                    id: 2,
                    key: 'staircase',
                    name: {de: 'Treppenhauslicht', en: 'Staircase light'},
                    description: {de: 'Schaltet für eine Zeit ein', en: 'Switches on for a while'},
                    params: {
                        SHORT_ACTION_TYPE: {kind: 'fixed', value: 1},
                        SHORT_ON_LEVEL: {kind: 'fixed', value: 1},
                        SHORT_ON_TIME: {kind: 'range', min: 0, max: 8590, default: 60},
                        // B-59: named by the channel type's profile, missing on this firmware (as on
                        // a real HmIP-PDT): the dialog says so in one line and writes neither
                        SHORT_OPTICAL_SIGNAL_COLOR: {kind: 'fixed', value: 1},
                        SHORT_OPTICAL_SIGNAL_BEHAVIOUR: {kind: 'fixed', value: 1},
                    },
                },
            ],
        },
        senderMetadata: {
            KEY_TRANSCEIVER: {
                parameterOrder: ['SHORT_ACTION_TYPE', 'SHORT_ON_LEVEL', 'SHORT_ON_TIME'],
                optionPresets: {SHORT_ON_TIME: 'duration'},
            },
        },
    },
    'data/device-icons.json': {},
};
