import {describe, expect, it} from 'vitest';

import {channelClass, DEVICE_CLASSES, deviceClassOf} from './deviceClass.js';

describe('deviceClassOf (task 127)', () => {
    it('classifies the homebrew devices by their channels', () => {
        expect(deviceClassOf(['MAINTENANCE', 'FAN'])).toBe('motor');
        expect(deviceClassOf(['MAINTENANCE', 'SERVO'])).toBe('motor');
        expect(deviceClassOf(['MAINTENANCE', 'JPWNDCTRL'])).toBe('blind');
        expect(deviceClassOf(['MAINTENANCE', 'WEATHER'])).toBe('sensor');
        expect(deviceClassOf(['MAINTENANCE', 'HB_GENERIC_DIST'])).toBe('sensor');
        expect(deviceClassOf(['MAINTENANCE', 'HB_PW_METER'])).toBe('meter');
        expect(deviceClassOf(['MAINTENANCE', 'SIGNAL_LED', 'SIGNAL_CHIME'])).toBe('signal');
        expect(deviceClassOf(['MAINTENANCE', 'RGBW_COLOR', 'RGBW_AUTOMATIC'])).toBe('light');
        expect(deviceClassOf(['MAINTENANCE', 'KEY', 'KEY', 'KEY', 'KEY'])).toBe('remote');
    });

    it('takes the actuator before its keys and the sensor before its key', () => {
        expect(deviceClassOf(['MAINTENANCE', 'KEY', 'KEY', 'SWITCH'])).toBe('switch');
        expect(deviceClassOf(['MAINTENANCE', 'KEY', 'WEATHER'])).toBe('sensor');
        expect(deviceClassOf(['KEY_TRANSCEIVER', 'BLIND_VIRTUAL_RECEIVER', 'BLIND_TRANSMITTER'])).toBe('blind');
        expect(deviceClassOf(['KEY_TRANSCEIVER', 'SWITCH_VIRTUAL_RECEIVER', 'ENERGIE_METER_TRANSMITTER'])).toBe(
            'switch',
        );
    });

    it('makes a display of a type that names one, whatever its channels', () => {
        expect(deviceClassOf(['MAINTENANCE', 'KEY'], 'HB-DIS-EP-42BW')).toBe('display');
        expect(deviceClassOf(['MAINTENANCE', 'KEY'], 'HB-RC-4-Dis-TH')).toBe('display');
        expect(deviceClassOf(['MAINTENANCE', 'KEY'], 'HM-Dis-WM55')).toBe('display');
        expect(deviceClassOf(['MAINTENANCE', 'KEY'], 'HM-PB-4Dis-WM')).toBe('remote');
        expect(deviceClassOf(['ACOUSTIC_DISPLAY_RECEIVER'])).toBe('display');
    });

    it('is generic when nothing says anything', () => {
        expect(deviceClassOf([])).toBe('generic');
        expect(deviceClassOf(['MAINTENANCE', 'GENERIC'])).toBe('generic');
        expect(channelClass('MAINTENANCE')).toBeUndefined();
    });

    it('knows the stock kinds too', () => {
        expect(deviceClassOf(['CLIMATECONTROL_RT_TRANSCEIVER'])).toBe('climate');
        expect(deviceClassOf(['HEATING_CLIMATECONTROL_TRANSCEIVER'])).toBe('climate');
        expect(deviceClassOf(['KEYMATIC'])).toBe('lock');
        expect(deviceClassOf(['DOOR_LOCK_STATE_TRANSMITTER'])).toBe('lock');
        expect(deviceClassOf(['SMOKE_DETECTOR'])).toBe('sensor');
        expect(deviceClassOf(['UNIVERSAL_LIGHT_RECEIVER'])).toBe('light');
        expect(deviceClassOf(['ALARMACTUATOR'])).toBe('signal');
        expect(deviceClassOf(['POWERMETER'])).toBe('meter');
        expect(DEVICE_CLASSES.at(-1)).toBe('generic');
    });
});
