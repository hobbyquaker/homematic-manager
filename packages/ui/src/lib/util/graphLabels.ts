/**
 * Where the texts of the routing graph go, so that none covers another one or a node.
 *
 * The names come first, access points and routers before the devices: each takes the first free
 * place around its node. The labels of the links then take what is left on or beside their line. A text
 * that finds no place is left out rather than drawn over another one - the name is in the node's
 * tooltip, the value of a link in the table.
 */
export interface Point {
    readonly x: number;
    readonly y: number;
}

export interface LabelledNode extends Point {
    readonly id: string;
    /** The radius of its circle. */
    readonly r: number;
    readonly text: string;
}

export interface LabelledEdge {
    readonly key: string;
    readonly from: Point;
    readonly to: Point;
    readonly text: string;
}

export interface GraphLabels {
    /** Node id -> the middle of its name's baseline. */
    readonly nodes: ReadonlyMap<string, Point>;
    /** Edge key -> the middle of its label's baseline. */
    readonly edges: ReadonlyMap<string, Point>;
}

export interface LabelOptions {
    /** The side of the square drawing. */
    readonly size: number;
    readonly nodeFont: number;
    readonly edgeFont: number;
    /** The width of a text at a font size. */
    readonly measure: (text: string, fontSize: number) => number;
}

interface Box {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
}

/** Kept free around every text. */
const GAP = 1.5;

function overlaps(a: Box, b: Box): boolean {
    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** The nodes in the order in which they may choose a place; the first ones get the best. */
export function placeLabels(
    nodes: readonly LabelledNode[],
    edges: readonly LabelledEdge[],
    options: LabelOptions,
): GraphLabels {
    const {size, nodeFont, edgeFont, measure} = options;
    const taken: Box[] = nodes.map(({x, y, r}) => ({left: x - r, right: x + r, top: y - r, bottom: y + r}));

    /** The first of the places that is free and inside the drawing, which is then taken. */
    const choose = (text: string, font: number, places: readonly Point[]): Point | undefined => {
        const half = measure(text, font) / 2 + GAP;
        for (const place of places) {
            const box = {
                left: place.x - half,
                right: place.x + half,
                top: place.y - font - GAP,
                bottom: place.y + font * 0.3 + GAP,
            };
            const inside = box.left >= 0 && box.right <= size && box.top >= 0 && box.bottom <= size;
            if (inside && !taken.some((other) => overlaps(box, other))) {
                taken.push(box);
                return place;
            }
        }
        return undefined;
    };

    const nodeLabels = new Map<string, Point>();
    for (const {id, x, y, r, text} of nodes) {
        const half = measure(text, nodeFont) / 2;
        const below = y + r + nodeFont + 3;
        const above = y - r - nodeFont * 0.3 - 3;
        // away from the middle first, where the node's own line comes from: over it in the upper half,
        // under it otherwise; moved sideways where the edge of the drawing or a neighbour is
        const rows = y < size / 2 - r ? [above, below] : [below, above];
        const middle = y + nodeFont * 0.35;
        const inner = Math.min(Math.max(x, half + GAP), size - half - GAP);
        const place = choose(text, nodeFont, [
            ...rows.map((row) => ({x: inner, y: row})),
            {x: x + r + half + 4, y: middle},
            {x: x - r - half - 4, y: middle},
            ...[0.5, -0.5, 0.9, -0.9].flatMap((shift) => rows.map((row) => ({x: inner + half * shift, y: row}))),
        ]);
        if (place) {
            nodeLabels.set(id, place);
        }
    }

    const edgeLabels = new Map<string, Point>();
    for (const {key, from, to, text} of edges) {
        if (text === '') {
            continue;
        }
        const on = (along: number, aside = 0): Point => ({
            x: from.x + (to.x - from.x) * along + aside,
            y: from.y + (to.y - from.y) * along + edgeFont * 0.35,
        });
        // on the line, else right beside it
        const aside = measure(text, edgeFont) / 2 + 5;
        const place = choose(text, edgeFont, [
            ...[0.5, 0.58, 0.42, 0.66, 0.34, 0.74, 0.26].map((along) => on(along)),
            ...[0.5, 0.6, 0.4].flatMap((along) => [on(along, -aside), on(along, aside)]),
        ]);
        if (place) {
            edgeLabels.set(key, place);
        }
    }
    return {nodes: nodeLabels, edges: edgeLabels};
}

let context: CanvasRenderingContext2D | null | undefined;

/** The width of a text in the page's font, or an estimate on the wide side where there is no canvas. */
export function textWidth(text: string, fontSize: number): number {
    context ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    if (!context) {
        return text.length * fontSize * 0.65;
    }
    context.font = `${String(fontSize)}px ${getComputedStyle(document.body).fontFamily}`;
    return context.measureText(text).width;
}
