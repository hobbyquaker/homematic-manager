/**
 * Assigning rows to a node: which objects get which memberships.
 *
 * A device row stands for its channels. Assigning it writes the node into each of them, as a CCU
 * does, so that a consumer that knows channels only (openccu-lite's Control) finds them. A store may
 * still hold a membership of a device itself - every version before 4.0.2 wrote those - and it
 * counts for every channel of the device but `:0` (openccu-lite's meta-format.md, "A device's own
 * assignment"). It is read as that, and taken apart only when one of the channels leaves the node.
 */

import type {MetaObject} from './types.js';

/** The memberships one object has afterwards. `isNew`: the store has no object of this ref yet, it needs a name. */
export interface AssignmentEntry {
    readonly ref: string;
    readonly paths: readonly string[];
    readonly isNew: boolean;
}

/** The device's ref of a channel's ref; `undefined` for a device's own. */
export function deviceRefOf(ref: string): string | undefined {
    const colon = ref.lastIndexOf(':');
    return colon === -1 ? undefined : ref.slice(0, colon);
}

/** The maintenance channel: in no room, as on a CCU, and so not in its device's either. */
export function isMaintenanceRef(ref: string): boolean {
    return ref.endsWith(':0');
}

/** The device whose memberships count for this ref too; `undefined` for a device and for `:0`. */
export function inheritsFrom(ref: string): string | undefined {
    return isMaintenanceRef(ref) ? undefined : deviceRefOf(ref);
}

/**
 * What `assign(refs, path, on)` has to write; empty when everything is as asked already.
 *
 * `channelsOf` answers the refs of a device's channels as its interface reports them - a channel
 * nobody named has no object in the store. The ones the store knows are added to them.
 */
export function planAssignment(
    objects: Readonly<Record<string, Pick<MetaObject, 'enums'>>>,
    refs: readonly string[],
    path: string,
    on: boolean,
    channelsOf: (deviceRef: string) => readonly string[],
): AssignmentEntry[] {
    const holds = (ref: string): boolean => objects[ref]?.enums.includes(path) === true;
    const childrenOf = (device: string): string[] => [
        ...new Set([...channelsOf(device), ...Object.keys(objects).filter((ref) => ref.startsWith(`${device}:`))]),
    ];
    const wanted = new Map<string, boolean>();
    if (on) {
        for (const ref of refs) {
            const channels = deviceRefOf(ref) === undefined ? childrenOf(ref).filter((c) => !isMaintenanceRef(c)) : [];
            // a device whose channels nobody can name keeps the membership itself
            for (const entry of channels.length === 0 ? [ref] : channels) {
                const device = inheritsFrom(entry);
                if (device === undefined || !holds(device)) {
                    wanted.set(entry, true);
                }
            }
        }
    } else {
        for (const ref of refs) {
            wanted.set(ref, false);
            if (deviceRefOf(ref) === undefined) {
                for (const channel of childrenOf(ref)) {
                    wanted.set(channel, false);
                }
            }
        }
        // a channel leaves a node its device is in: the device's membership becomes the other channels'
        for (const ref of refs) {
            const device = inheritsFrom(ref);
            if (device === undefined || wanted.has(device) || !holds(device)) {
                continue;
            }
            if (channelsOf(device).length === 0) {
                throw new Error(`the channels of ${device} are not known right now: nothing was changed`);
            }
            wanted.set(device, false);
            for (const channel of childrenOf(device)) {
                if (!isMaintenanceRef(channel) && !wanted.has(channel)) {
                    wanted.set(channel, true);
                }
            }
        }
    }
    const entries: AssignmentEntry[] = [];
    for (const [ref, member] of wanted) {
        if (holds(ref) === member) {
            continue;
        }
        const current = objects[ref]?.enums ?? [];
        entries.push({
            ref,
            paths: member ? [...current, path] : current.filter((entry) => entry !== path),
            isNew: objects[ref] === undefined,
        });
    }
    return entries;
}
