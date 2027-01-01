import type {Paramset, ParamsetDescription, PowerThresholdScale, SimpleGroup, Writes} from '@homematic-manager/core';
import {fromScaledDisplay, powerThresholdScale, toScaledDisplay} from '@homematic-manager/core';

/** The names as a set nobody changes afterwards: a new one is computed instead, so it needs no reactivity of its own. */
export function paramSet(names: Iterable<string>): ReadonlySet<string> {
    return new Set(names);
}

/** The simple view's groups with the values and the description they are drawn from, and the way back. */
export interface ScaledForm {
    readonly groups: SimpleGroup[];
    readonly description: ParamsetDescription;
    readonly values: Paramset;
    /** What the form wrote, in the paramset's own units. */
    readonly stored: (writes: Writes) => Writes;
}

/**
 * Task 110 in the simple view: a power meter's switching thresholds are stored in hundredths of a watt and shown in
 * watts, capped at what the device can switch. homematic-device-config's simple view draws the parameter as the
 * interface describes it, so the frame hands the form the thresholds in watts (a FLOAT field with the device's range
 * and the unit) and turns what it writes back into hundredths, rounded as the WebUI does.
 */
export function withPowerScale(
    groups: readonly SimpleGroup[],
    description: ParamsetDescription,
    values: Paramset,
    deviceType: string | undefined,
): ScaledForm {
    const scales = new Map<string, PowerThresholdScale>();
    for (const group of groups) {
        for (const field of group.fields) {
            const scale = field.kind === 'param' ? powerThresholdScale(deviceType, field.param) : undefined;
            if (field.kind === 'param' && scale !== undefined) scales.set(field.param, scale);
        }
    }
    if (scales.size === 0) {
        return {groups: [...groups], description, values, stored: (writes) => writes};
    }
    const scaledDescription: Record<string, ParamsetDescription[string]> = {...description};
    const scaledValues: Record<string, Paramset[string]> = {...values};
    for (const [param, scale] of scales) {
        const parameter = description[param];
        if (parameter === undefined) continue;
        scaledDescription[param] = {...parameter, TYPE: 'FLOAT', MIN: scale.min, MAX: scale.max, UNIT: ''};
        const value = values[param];
        if (typeof value === 'number') scaledValues[param] = toScaledDisplay(value, scale.factor) ?? value;
    }
    return {
        groups: groups.map((group) => ({
            ...group,
            fields: group.fields.map((field) => {
                const scale = field.kind === 'param' ? scales.get(field.param) : undefined;
                return scale === undefined
                    ? field
                    : {
                          ...field,
                          control: 'number' as const,
                          unit: scale.unit,
                          min: scale.min,
                          max: scale.max,
                          step: scale.step,
                      };
            }),
        })),
        description: scaledDescription,
        values: scaledValues,
        stored: (writes) =>
            Object.fromEntries(
                Object.entries(writes).map(([param, value]) => {
                    const scale = scales.get(param);
                    return [
                        param,
                        scale === undefined || typeof value !== 'number'
                            ? value
                            : (fromScaledDisplay(value, scale.factor, description[param]?.TYPE === 'INTEGER') ?? value),
                    ];
                }),
            ),
    };
}
