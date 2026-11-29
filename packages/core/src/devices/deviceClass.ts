/**
 * What kind of device something is, from its channel types (task 127): the generic picture the UI
 * draws for a device type that has no picture of its own - a homebrew device before the data knows
 * it, a type newer than the pinned mapping, a Homegear or bare-rfd system without the CCU's
 * pictures. "Something with a switch" says more than a question mark or two letters.
 *
 * The class of the device is the class of its most telling channel: an actuator before a sensor,
 * and a sensor before a key, so a switch actuator with two push buttons on it is a switch and a
 * weather station with a key is a sensor. `MAINTENANCE` and the like say nothing.
 */

/** The classes there is a generic picture for. */
export type DeviceClass =
    | 'display'
    | 'lock'
    | 'blind'
    | 'light'
    | 'motor'
    | 'switch'
    | 'climate'
    | 'signal'
    | 'meter'
    | 'sensor'
    | 'remote'
    | 'generic';

/** Every class, in the order the rules below are tried. */
export const DEVICE_CLASSES: readonly DeviceClass[] = [
    'display',
    'lock',
    'blind',
    'light',
    'motor',
    'switch',
    'climate',
    'signal',
    'meter',
    'sensor',
    'remote',
    'generic',
];

/** The channel types of each class, as patterns over the `TYPE` of a channel. */
const RULES: ReadonlyArray<readonly [DeviceClass, RegExp]> = [
    ['display', /DISPLAY/],
    ['lock', /^(KEYMATIC|DOOR_LOCK_|ACCESS_)/],
    ['blind', /^(BLIND|SHUTTER_(TRANSMITTER|VIRTUAL_RECEIVER)|JALOUSIE|WINMATIC|WINDOW_DRIVE|JPWNDCTRL|AKKU)/],
    ['light', /^(DIMMER|VIRTUAL_DIMMER|UNIVERSAL_LIGHT|RGBW_|DUAL_WHITE|VIRTUAL_DUAL_WHITE)/],
    ['motor', /^(FAN|SERVO|AIRFLAP)/],
    ['switch', /^(SWITCH($|_VIRTUAL_RECEIVER|_TRANSMITTER|_PANIC)|SIMPLE_SWITCH|ACTOR_|WATER_SWITCH|UNIVERSAL_ACTOR)/],
    ['climate', /^(CLIMATECONTROL|HEATING_|THERMALCONTROL|HEATINGTHERMOSTAT)/],
    ['signal', /^(SIGNAL_|ALARMACTUATOR|ACOUSTIC_|OPTICAL_SIGNAL)/],
    ['meter', /(POWERMETER|ENERGIE_METER|ENERGY_METER|PW_METER|GAS_|POWER_)/],
    [
        'sensor',
        /^(WEATHER|SHUTTER_CONTACT|ROTARY_HANDLE|MOTION|PRESENCE|SMOKE|WATER_DETECT|TILT|RAIN|CAPACITIVE|CONDITION_|SENSOR|HB_|CLIMATE_TRANSCEIVER|BRIGHTNESS|LUXMETER|ACCELERATION|DOOR_STATE|THERMOSTAT_|HUMIDITY|TEMPERATURE|MULTI_MODE_INPUT)/,
    ],
    ['remote', /^(KEY|VIRTUAL_KEY|REMOTE|BUTTON|CENTRAL_KEY)/],
];

/** The class of one channel type, or `undefined` for one that says nothing (`MAINTENANCE`). */
export function channelClass(channelType: string): DeviceClass | undefined {
    return RULES.find(([, pattern]) => pattern.test(channelType))?.[0];
}

/**
 * The class of a device: the earliest class of {@link DEVICE_CLASSES} any of its channels has. A
 * device type that names a display (`HB-DIS-EP-42BW`, `HM-Dis-WM55`, `HB-RC-4-Dis-TH`) is a display
 * whatever its channels are - those are `KEY`s.
 */
export function deviceClassOf(channelTypes: Iterable<string>, deviceType = ''): DeviceClass {
    if (/(^|-)DIS(-|$)/i.test(deviceType)) {
        return 'display';
    }
    let best = DEVICE_CLASSES.length - 1;
    for (const type of channelTypes) {
        const found = channelClass(type);
        if (found !== undefined) {
            best = Math.min(best, DEVICE_CLASSES.indexOf(found));
        }
    }
    return DEVICE_CLASSES[best] ?? 'generic';
}
