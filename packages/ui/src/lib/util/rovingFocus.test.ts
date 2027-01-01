import {describe, expect, it} from 'vitest';

import {rovingIndex} from './rovingFocus.js';

describe('the arrow keys in a set with one tab stop', () => {
    it.each([
        ['ArrowRight', 2, 0],
        ['ArrowDown', 0, 1],
        ['ArrowLeft', 0, 2],
        ['ArrowUp', 2, 1],
        ['Home', 2, 0],
        ['End', 0, 2],
        ['a', 1, undefined],
    ])('%s from %i goes to %s', (key, from, to) => {
        expect(rovingIndex(key, from, 3)).toBe(to);
    });

    it('goes nowhere in an empty set', () => {
        expect(rovingIndex('ArrowRight', 0, 0)).toBeUndefined();
    });
});
