/**
 * The routing table of a radio router (HMIP-PSM) in a large installation: 150 entries.
 *
 * **The shape is a real one, everything in it is invented** - serials, radio addresses, names and the order. What it
 * keeps of the real table, and what the smaller demo table does not have:
 * - addresses are six hexadecimal digits, numbered from 1;
 * - most entries are neighbours, and a neighbour's next hop is usually another device;
 * - `DISTANCE` is 4 to 7 for neighbours with good reception too;
 * - entries without `OM_VALID` have no RSSI, mostly 7 as `DISTANCE`, and half of them `000000` as next hop;
 * - some radio addresses belong to no device of the system, two of them flagged as access controllers.
 */
export interface FixtureDevice {
    readonly address: string;
    readonly type: 'HMIP-PSM' | 'HmIP-PSMCO' | 'HmIP-WRC2' | 'HmIP-HAP' | 'HmIP-RCV-50';
    readonly name: string;
    readonly radio: number;
}

interface FixtureEntry {
    readonly destination: number;
    readonly nextHop: number;
    readonly distance: number;
    readonly rssi?: number;
    readonly neighbour?: boolean;
    readonly router?: boolean;
    readonly accessController?: boolean;
    readonly listener: string;
    readonly valid: boolean;
}

/** The router whose table this is. */
export const ROUTER: FixtureDevice = {
    address: '0001D7C0FFEE01',
    type: 'HMIP-PSM',
    name: 'Steckdose Treppenhaus',
    radio: 0xc0_00_01,
};

export const CENTRAL: FixtureDevice = {
    address: 'HmIP-RCV-1',
    type: 'HmIP-RCV-50',
    name: 'HmIP-RCV-1',
    radio: 0xc0_00_02,
};

export const HAPS: readonly FixtureDevice[] = [
    {address: '3014F711C00A01', type: 'HmIP-HAP', name: 'Access Point Werkstatt', radio: 0xc0_00_03},
    {address: '3014F711C00A02', type: 'HmIP-HAP', name: 'Access Point Dachboden', radio: 0xc0_00_04},
];

const ROOMS = [
    'Bibliothek',
    'Werkstatt',
    'Dachboden',
    'Atelier',
    'Wintergarten',
    'Vorratsraum',
    'Musikzimmer',
    'Galerie',
    'Remise',
    'Lesezimmer',
];
const PLUGS = ['Steckdose', 'Stehlampe'];
const SENSORS = [
    'Fenster',
    'Heizung',
    'Wandtaster',
    'Bewegungsmelder',
    'Rauchmelder',
    'Thermostat',
    'Rollladen',
    'Jalousie',
    'Türkontakt',
    'Deckenlicht',
    'Luftfeuchte',
];

/** 18 mains devices that route, and 110 that do not. */
const PLUG_DEVICES: readonly FixtureDevice[] = Array.from({length: 18}, (_, i) => ({
    address: `0001D7C0AB${String(i + 10).padStart(4, '0')}`,
    type: 'HmIP-PSMCO' as const,
    name: `${PLUGS[i % 2] ?? ''} ${ROOMS[Math.floor(i / 2)] ?? ''}`,
    radio: 0xc1_00_10 + i * 0x0b_07,
}));
const SENSOR_DEVICES: readonly FixtureDevice[] = Array.from({length: 110}, (_, i) => ({
    address: `0001D8C0CD${String(i + 100).padStart(4, '0')}`,
    type: 'HmIP-WRC2' as const,
    name: `${SENSORS[i % 11] ?? ''} ${ROOMS[Math.floor(i / 11)] ?? ''}${i % 7 === 0 ? ' Nordseite' : ''}`,
    radio: 0x31_00_20 + i * 0x01_3d_1b,
}));

/** Every device of the installation, the router and the access points included. */
export const DEVICES: readonly FixtureDevice[] = [CENTRAL, ...HAPS, ROUTER, ...PLUG_DEVICES, ...SENSOR_DEVICES];

const LISTENERS = ['EVENT_LISTENER', 'PERMANENT_LISTENER', 'EVENT_LISTENER', 'TRIPLE_BURST_LISTENER'];
/** -25 to -101 dBm, spread over the devices without a pattern the layout could profit from. */
const rssiOf = (i: number): number => -(58 + ((i * 37) % 44)) + (i % 29 === 0 ? 33 : 0);

const radioOf = (devices: readonly FixtureDevice[], i: number): number => devices[i % devices.length]?.radio ?? 0;

const ENTRIES: readonly FixtureEntry[] = [
    {
        destination: CENTRAL.radio,
        nextHop: CENTRAL.radio,
        distance: 4,
        rssi: -55,
        neighbour: true,
        accessController: true,
        listener: 'PERMANENT_LISTENER',
        valid: true,
    },
    ...HAPS.map((hap, i) => ({
        destination: hap.radio,
        nextHop: hap.radio,
        distance: 6 - 2 * i,
        rssi: -76 - 5 * i,
        neighbour: true,
        accessController: true,
        listener: 'PERMANENT_LISTENER',
        valid: true,
    })),
    ...PLUG_DEVICES.map((device, i) => ({
        destination: device.radio,
        nextHop: radioOf(HAPS, i),
        distance: 4 + (i % 3),
        rssi: rssiOf(i + 5),
        neighbour: true,
        router: true,
        listener: 'PERMANENT_LISTENER',
        valid: true,
    })),
    ...SENSOR_DEVICES.slice(0, 108).map((device, i) => ({
        destination: device.radio,
        nextHop: i % 3 === 0 ? device.radio : radioOf(i % 3 === 1 ? HAPS : PLUG_DEVICES, i),
        distance: 5 + ((i * 5) % 3),
        rssi: rssiOf(i),
        neighbour: true,
        listener: LISTENERS[i % LISTENERS.length] ?? '',
        valid: true,
    })),
    // two behind another router, heard once
    ...SENSOR_DEVICES.slice(108).map((device, i) => ({
        destination: device.radio,
        nextHop: radioOf(PLUG_DEVICES, i + 3),
        distance: 6,
        rssi: -80 - 21 * i,
        listener: 'CYCLIC_AND_TRIPLE_BURST_LISTENER',
        valid: true,
    })),
    // what the router knows by address only: half of it without a next hop
    ...Array.from({length: 19}, (_, i) => ({
        destination: 0x0a_10_05 + i * 0x01_21_0d,
        nextHop: i % 2 === 0 ? 0 : i % 4 === 1 ? CENTRAL.radio : radioOf(HAPS, 1),
        distance: i === 7 ? 4 : 7,
        router: i === 5,
        accessController: i === 7 || i === 9,
        listener: 'PERMANENT_LISTENER',
        valid: false,
    })),
];

const hex = (radio: number): string => radio.toString(16).toUpperCase().padStart(6, '0');

/** The radio address as the table writes it. */
export const radioText = hex;

/** In the order of a hash table, as a device gives them: every entry once, none beside its kin. */
const SHUFFLED = ENTRIES.map((_, i) => ENTRIES[(i * 47 + 11) % ENTRIES.length]).filter((entry) => entry !== undefined);

const paramsetOf = (entries: readonly FixtureEntry[]): Readonly<Record<string, string | number | boolean>> =>
    Object.fromEntries(
        entries.flatMap((entry, i): Array<[string, string | number | boolean]> => {
            const n = String(i + 1);
            return [
                [`DYNAMIC_ROUTE_IP_DESTINATION_ADDRESS_${n}`, hex(entry.destination)],
                [`DYNAMIC_ROUTE_NEXT_HOP_ADDRESS_${n}`, hex(entry.nextHop)],
                [`DYNAMIC_ROUTE_DISTANCE_${n}`, entry.distance],
                ...(entry.rssi === undefined
                    ? []
                    : [[`DYNAMIC_ROUTE_RSSI_${n}`, entry.rssi] satisfies [string, number]]),
                [`DYNAMIC_ROUTE_IS_NEIGHBOUR_${n}`, entry.neighbour === true],
                [`DYNAMIC_ROUTE_IS_STATIC_ROUTE_${n}`, false],
                [`DYNAMIC_ROUTE_IS_MAC_SEQUENCE_NUMBER_VALID_${n}`, entry.valid],
                [`DYNAMIC_ROUTE_OM_ACCESS_CONTROLLER_${n}`, entry.accessController === true],
                [`DYNAMIC_ROUTE_OM_ROUTER_${n}`, entry.router === true],
                [`DYNAMIC_ROUTE_OM_PORTABLE_DEVICE_${n}`, false],
                [`DYNAMIC_ROUTE_OM_LISTENER_MODE_${n}`, entry.listener],
                [`DYNAMIC_ROUTE_OM_VALID_${n}`, entry.valid],
            ];
        }),
    );

/** The answer of `getParamset(<router>, "ROUTING_TABLE")`. */
export const ROUTING_TABLE = paramsetOf(SHUFFLED);

/**
 * The table of the nth router of several (the first has {@link ROUTING_TABLE}): each hears the same devices
 * with a level of its own, and a quarter of the battery devices not at all.
 */
export function routingTableOf(n: number): typeof ROUTING_TABLE {
    if (n === 0) {
        return ROUTING_TABLE;
    }
    return paramsetOf(
        SHUFFLED.filter(
            (entry, i) => !(entry.valid && entry.listener !== 'PERMANENT_LISTENER' && (i + n) % 4 === 0),
        ).map((entry, i) => (entry.rssi === undefined ? entry : {...entry, rssi: -(56 + ((i * 31 + n * 17) % 46))})),
    );
}
