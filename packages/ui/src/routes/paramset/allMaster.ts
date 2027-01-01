import type {
    DeviceEditorSpec,
    DeviceIndex,
    Paramset,
    ParamsetDescription,
    ParamsetValue,
} from '@homematic-manager/core';
import {isWritable, sameValue} from '@homematic-manager/core';

/** The user's changes of one address, by parameter. */
export type Edits = Readonly<Record<string, ParamsetValue>>;

/** One address of the "All MASTER" dialog: the device itself or a channel, as it was read. */
export interface MasterSection {
    readonly address: string;
    readonly type: string;
    /** The channel's number, -1 for the device. */
    readonly channel: number;
    readonly description: ParamsetDescription;
    readonly values: Paramset;
    readonly paramsetId: string;
    readonly formId: string;
    /** Task 118: the link peers of a channel whose mode a parameter switches, else empty. */
    readonly modePeers: readonly string[];
    /** The channel has service messages that can be suppressed, and an automatic calibration run. */
    readonly suppressible: boolean;
    readonly valuesDescription: ParamsetDescription | undefined;
    /** Why it could not be read; nothing of it can be changed then. */
    readonly error?: string;
}

/** A section with more raw parameters than this starts folded in the expert view (a week programme has hundreds). */
export const FOLD_ABOVE = 100;

/** The editors with a dialog's worth of controls of their own: here a button opens the address's own dialog for them. */
const OWN_DIALOG_EDITORS: ReadonlySet<DeviceEditorSpec['kind']> = new Set([
    'week-profile',
    'switch-week-profile',
    'blind-calibration',
]);

export function needsOwnDialog(editor: DeviceEditorSpec): boolean {
    return OWN_DIALOG_EDITORS.has(editor.kind);
}

/** The changes with new values on top; a value that is the device's again is no change any more. */
export function withValues(edits: Edits, original: Paramset, values: Edits): Edits {
    return Object.fromEntries(
        Object.entries({...edits, ...values}).filter(([param, value]) => {
            const stored = original[param];
            return !(param in values) || stored === undefined || !sameValue(stored, value);
        }),
    );
}

/** What is left to write after `sent` went out: the parameters not in it, and those changed again meanwhile. */
export function withoutSent(
    edits: Edits,
    sent: Readonly<Record<string, unknown>>,
    from: Readonly<Record<string, unknown>>,
): Edits {
    return Object.fromEntries(
        Object.entries(edits).filter(
            ([param, value]) => !Object.prototype.hasOwnProperty.call(sent, param) || from[param] !== value,
        ),
    );
}

/**
 * "Like channel n": for each channel the first one before it with the same paramset identity - interface, device type,
 * firmware, version and channel type, the rule of the multi-apply (task 6.3). Channel 0 and the device have none.
 */
export function masterTwins(
    sections: readonly MasterSection[],
    index: DeviceIndex | undefined,
): Map<string, MasterSection> {
    const twins = new Map<string, MasterSection>();
    const first = new Map<string, MasterSection>();
    for (const section of sections) {
        if (section.channel < 1 || section.error !== undefined) continue;
        const identity = index?.paramsetIdentity(section.address, 'MASTER');
        if (identity === undefined) continue;
        const known = first.get(identity);
        if (known) twins.set(section.address, known);
        else first.set(identity, section);
    }
    return twins;
}

/** A record without one address's entry. */
export function without<T>(record: Readonly<Record<string, T>>, address: string): Record<string, T> {
    return Object.fromEntries(Object.entries(record).filter(([key]) => key !== address));
}

/** The changes that make a channel hold what another one shows: every writable value of it, its changes included. */
export function likeChannel(from: MasterSection, fromEdits: Edits, to: MasterSection): Edits {
    const source: Paramset = {...from.values, ...fromEdits};
    const values: Record<string, ParamsetValue> = {};
    for (const [param, parameter] of Object.entries(to.description)) {
        const value = source[param];
        if (value !== undefined && isWritable(parameter)) values[param] = value;
    }
    return withValues({}, to.values, values);
}
