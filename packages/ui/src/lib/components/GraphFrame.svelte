<script lang="ts">
    import {tick, type Snippet} from 'svelte';

    import {getStores} from '../stores/context.js';

    /**
     * The frame of a square graph: zoom by buttons (or `+`, `-`, `0` while the focus is in the graph),
     * moving by scrolling, which works with a wheel, a finger and the arrow keys alike. Its own box never
     * changes, so nothing around it moves.
     */
    interface Props {
        /** The side of the drawing in its own units. */
        size: number;
        label: string;
        testId: string;
        /** What stays in the middle while zooming, in the drawing's units; the middle of the view without it. */
        centre?: {readonly x: number; readonly y: number} | undefined;
        /** `unit`: how many of the drawing's units one pixel of the screen is, so a text keeps its size. */
        children: Snippet<[unit: number]>;
    }

    let {size, label, testId, centre = undefined, children}: Props = $props();

    const t = getStores().i18n.t;
    const STEPS = [1, 1.5, 2, 3, 4, 6] as const;

    let step = $state(0);
    let width = $state(0);
    let view = $state<HTMLElement | undefined>(undefined);
    const zoom = $derived(STEPS[step] ?? 1);
    const unit = $derived(width === 0 ? 1 : size / (width * zoom));

    async function zoomTo(next: number): Promise<void> {
        if (next < 0 || next >= STEPS.length || next === step || !view) {
            return;
        }
        const side = view.scrollWidth;
        const x = centre ? centre.x / size : (view.scrollLeft + view.clientWidth / 2) / side;
        const y = centre ? centre.y / size : (view.scrollTop + view.clientHeight / 2) / side;
        step = next;
        await tick();
        view.scrollLeft = x * view.scrollWidth - view.clientWidth / 2;
        view.scrollTop = y * view.scrollHeight - view.clientHeight / 2;
    }

    function onkeydown(event: KeyboardEvent): void {
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        const next = {'+': step + 1, '-': step - 1, '0': 0}[event.key];
        if (next !== undefined) {
            event.preventDefault();
            void zoomTo(next);
        }
    }
</script>

<div class="hmm-graph">
    <div class="hmm-graph-zoom" role="group" aria-label={t('Zoom')}>
        <button
            type="button"
            class="hmm-button"
            disabled={step === 0}
            title={t('Zoom out')}
            aria-label={t('Zoom out')}
            data-testid={`${testId}-zoom-out`}
            onclick={() => void zoomTo(step - 1)}>−</button
        >
        <button
            type="button"
            class="hmm-button hmm-graph-percent"
            title={t('Show the whole graph')}
            aria-label={`${t('Show the whole graph')} (${String(zoom * 100)} %)`}
            data-testid={`${testId}-zoom-reset`}
            onclick={() => void zoomTo(0)}>{zoom * 100} %</button
        >
        <button
            type="button"
            class="hmm-button"
            disabled={step === STEPS.length - 1}
            title={t('Zoom in')}
            aria-label={t('Zoom in')}
            data-testid={`${testId}-zoom-in`}
            onclick={() => void zoomTo(step + 1)}>+</button
        >
    </div>
    <div class="hmm-graph-view" class:hmm-graph-zoomed={step > 0} bind:this={view} bind:offsetWidth={width}>
        <!-- the keys bubble up from the nodes in it, which take the focus -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <svg
            viewBox={`0 0 ${String(size)} ${String(size)}`}
            role="group"
            aria-label={label}
            data-testid={testId}
            style:width={`${String(zoom * 100)}%`}
            {onkeydown}
        >
            {@render children(unit)}
        </svg>
    </div>
</div>

<style>
    .hmm-graph {
        display: flex;
        flex-direction: column;
        gap: 4px;
        width: 100%;
        max-width: max(320px, min(720px, 84vh));
    }

    .hmm-graph-zoom {
        display: flex;
        justify-content: flex-end;
        gap: 4px;
    }

    .hmm-graph-zoom .hmm-button {
        min-width: 32px;
        padding-inline: 6px;
    }

    .hmm-graph-zoom .hmm-graph-percent {
        width: 60px;
        font-variant-numeric: tabular-nums;
    }

    .hmm-graph-view {
        box-sizing: border-box;
        width: 100%;
        aspect-ratio: 1;
        overflow: hidden;
        border: 1px solid var(--hmm-border-muted);
        border-radius: var(--hmm-radius);
    }

    .hmm-graph-view.hmm-graph-zoomed {
        overflow: auto;
    }

    svg {
        display: block;
        height: auto;
    }
</style>
