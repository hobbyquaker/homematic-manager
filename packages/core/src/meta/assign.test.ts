import {describe, expect, it} from 'vitest';

import {deviceRefOf, inheritsFrom, planAssignment} from './assign.js';

const DEVICE = 'HmIP-RF.000FA1';
const LISTED: Record<string, readonly string[]> = {
    [DEVICE]: [`${DEVICE}:0`, `${DEVICE}:1`, `${DEVICE}:2`, `${DEVICE}:3`],
};
const channelsOf = (ref: string): readonly string[] => LISTED[ref] ?? [];

type Objects = Record<string, {enums: string[]}>;

/** The store after the plan, only the objects that hold anything or were touched. */
function apply(objects: Objects, refs: readonly string[], path: string, on: boolean): Objects {
    const next: Objects = {...objects};
    for (const entry of planAssignment(objects, refs, path, on, channelsOf)) {
        expect(entry.isNew).toBe(objects[entry.ref] === undefined);
        next[entry.ref] = {enums: [...entry.paths]};
    }
    return next;
}

describe('refs', () => {
    it('names the device of a channel, and what a channel inherits from', () => {
        expect(deviceRefOf(`${DEVICE}:3`)).toBe(DEVICE);
        expect(deviceRefOf(DEVICE)).toBeUndefined();
        expect(inheritsFrom(`${DEVICE}:3`)).toBe(DEVICE);
        expect(inheritsFrom(`${DEVICE}:0`)).toBeUndefined();
        expect(inheritsFrom(DEVICE)).toBeUndefined();
    });
});

describe('planAssignment', () => {
    it('gives a device row to its channels, the ones without an object too, never to :0 or the device', () => {
        const objects = {[DEVICE]: {enums: []}, [`${DEVICE}:2`]: {enums: ['function/licht']}};
        expect(apply(objects, [DEVICE], 'room/bad', true)).toEqual({
            [DEVICE]: {enums: []},
            [`${DEVICE}:1`]: {enums: ['room/bad']},
            [`${DEVICE}:2`]: {enums: ['function/licht', 'room/bad']},
            [`${DEVICE}:3`]: {enums: ['room/bad']},
        });
    });

    it('keeps the membership at a device whose channels are not known', () => {
        expect(planAssignment({}, ['HmIP-RF.GONE'], 'room/bad', true, channelsOf)).toEqual([
            {ref: 'HmIP-RF.GONE', paths: ['room/bad'], isNew: true},
        ]);
    });

    it('takes a device row out of the node with every channel, :0 included', () => {
        const objects = {
            [DEVICE]: {enums: ['room/bad']},
            [`${DEVICE}:0`]: {enums: ['room/bad']},
            [`${DEVICE}:1`]: {enums: ['room/bad', 'room/flur']},
        };
        expect(apply(objects, [DEVICE], 'room/bad', false)).toEqual({
            [DEVICE]: {enums: []},
            [`${DEVICE}:0`]: {enums: []},
            [`${DEVICE}:1`]: {enums: ['room/flur']},
        });
    });

    it('takes one channel out of the node its device is in: the others keep it as their own', () => {
        const objects = {[DEVICE]: {enums: ['room/bad', 'room/flur']}, [`${DEVICE}:1`]: {enums: ['room/bad']}};
        expect(apply(objects, [`${DEVICE}:1`], 'room/bad', false)).toEqual({
            [DEVICE]: {enums: ['room/flur']},
            [`${DEVICE}:1`]: {enums: []},
            [`${DEVICE}:2`]: {enums: ['room/bad']},
            [`${DEVICE}:3`]: {enums: ['room/bad']},
        });
        // two of them at once, and the device with one: no channel comes back in
        expect(apply(objects, [`${DEVICE}:1`, `${DEVICE}:3`], 'room/bad', false)[`${DEVICE}:3`]).toBeUndefined();
        expect(apply(objects, [DEVICE, `${DEVICE}:1`], 'room/bad', false)[`${DEVICE}:2`]).toBeUndefined();
    });

    it('refuses that while the channels are not known, rather than losing the others', () => {
        const objects = {'HmIP-RF.GONE': {enums: ['room/bad']}, 'HmIP-RF.GONE:1': {enums: []}};
        expect(() => planAssignment(objects, ['HmIP-RF.GONE:1'], 'room/bad', false, channelsOf)).toThrow(/not known/);
    });

    it('writes nothing for a channel that is in the node through its device, nor for :0 leaving it', () => {
        const objects = {[DEVICE]: {enums: ['room/bad']}};
        expect(planAssignment(objects, [`${DEVICE}:1`], 'room/bad', true, channelsOf)).toEqual([]);
        expect(planAssignment(objects, [DEVICE], 'room/bad', true, channelsOf)).toEqual([]);
        expect(planAssignment(objects, [`${DEVICE}:0`], 'room/bad', false, channelsOf)).toEqual([]);
        // :0 is not in the device's room, so it can get one of its own
        expect(planAssignment(objects, [`${DEVICE}:0`], 'room/bad', true, channelsOf)).toHaveLength(1);
    });
});
