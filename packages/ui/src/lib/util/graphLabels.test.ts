import {describe, expect, it} from 'vitest';

import {placeLabels, textWidth} from './graphLabels.js';

const options = {size: 200, nodeFont: 10, edgeFont: 10, measure: (text: string) => text.length * 6};

describe('the labels of the graph', () => {
    it('puts a name on the outer side of its node, and on the other one at the edge', () => {
        const {nodes} = placeLabels(
            [
                {id: 'a', x: 100, y: 50, r: 10, text: 'one'},
                {id: 'b', x: 100, y: 150, r: 10, text: 'two'},
                {id: 'c', x: 50, y: 12, r: 10, text: 'three'},
                {id: 'd', x: 50, y: 188, r: 10, text: 'four'},
            ],
            [],
            options,
        );
        expect(nodes.get('a')?.y).toBeLessThan(40);
        expect(nodes.get('b')?.y).toBeGreaterThan(160);
        expect(nodes.get('c')?.y).toBeGreaterThan(22);
        expect(nodes.get('d')?.y).toBeLessThan(178);
    });

    it('keeps a name inside the drawing', () => {
        const {nodes} = placeLabels([{id: 'a', x: 195, y: 100, r: 5, text: 'a longer name'}], [], options);
        expect((nodes.get('a')?.x ?? 999) + 39).toBeLessThanOrEqual(200);
    });

    it('moves the label of a link along the line, and leaves it out where there is no room', () => {
        const from = {x: 20, y: 100};
        const to = {x: 180, y: 100};
        const end = [
            {id: 'a', ...from, r: 10, text: ''},
            {id: 'b', ...to, r: 10, text: ''},
        ];
        const link = {key: 'l', from, to, text: '-70 dBm'};
        expect(placeLabels(end, [link], options).edges.get('l')?.x).toBe(100);
        const beside = placeLabels([...end, {id: 'c', x: 60, y: 100, r: 30, text: ''}], [link], options);
        expect(beside.edges.get('l')?.x).toBeGreaterThan(100);
        const full = placeLabels([...end, {id: 'c', x: 100, y: 100, r: 70, text: ''}], [link], options);
        expect(full.edges.has('l')).toBe(false);
        expect(placeLabels(end, [{...link, text: ''}], options).edges.size).toBe(0);
    });

    it('measures a text', () => {
        expect(textWidth('Steckdose', 11)).toBeGreaterThan(textWidth('IP', 11));
    });
});
