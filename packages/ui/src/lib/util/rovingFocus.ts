/**
 * The arrow keys in a set of things with one tab stop (the nodes of a graph: a hundred tab stops would
 * bar the way to what comes after it). The index to go to, `undefined` for any other key.
 */
export function rovingIndex(key: string, index: number, length: number): number | undefined {
    if (length === 0) {
        return undefined;
    }
    switch (key) {
        case 'ArrowRight':
        case 'ArrowDown':
            return (index + 1) % length;
        case 'ArrowLeft':
        case 'ArrowUp':
            return (index - 1 + length) % length;
        case 'Home':
            return 0;
        case 'End':
            return length - 1;
        default:
            return undefined;
    }
}
