import type {
    Paramset,
    ParamsetDescription,
    PowerThresholdScale,
    SimpleField,
    SimpleGroup,
    Writes,
} from '@homematic-manager/core';
import {fromScaledDisplay, powerThresholdScale, timePrefix, toScaledDisplay} from '@homematic-manager/core';

/**
 * The parameter id a field of homematic-device-config's simple view stands for: the parameter, or the common name of a
 * duration pair (`SHORT_ON_TIME` for `SHORT_ON_TIME_BASE` / `_FACTOR`). A choice among value subsets writes several
 * parameters and has no one id.
 */
export function fieldParameterId(field: SimpleField): string | undefined {
    if (field.kind === 'param') return field.param;
    if (field.kind === 'time') return timePrefix(field.pair);
    return undefined;
}

/**
 * Task 135: the Homematic Manager shows the technical parameter names beside the words, in the easy forms too (the
 * decision of 2026-12-11: its users are technically versed). homematic-device-config's `ParameterField` draws the
 * field's label and nothing else, so the id goes into the label, on a line of its own (`white-space: pre-line` under
 * `.hmm-simple-ids`, app.css): "Einschaltdauer" / "SHORT_ON_TIME".
 */
export function withParameterIds(groups: readonly SimpleGroup[]): SimpleGroup[] {
    return groups.map((group) => ({
        ...group,
        fields: group.fields.map((field) => {
            const id = fieldParameterId(field);
            return id === undefined || field.label === id || field.label.endsWith(`\n${id}`)
                ? field
                : {...field, label: `${field.label}\n${id}`};
        }),
    }));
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
