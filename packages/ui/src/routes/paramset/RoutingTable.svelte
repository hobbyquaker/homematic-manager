<script lang="ts">
    import {rssiBand, type Paramset} from '@homematic-manager/core';

    import GraphFrame from '../../lib/components/GraphFrame.svelte';
    import HideUnverified from '../../lib/components/HideUnverified.svelte';
    import NetworkAddress from '../../lib/components/NetworkAddress.svelte';
    import {getStores} from '../../lib/stores/context.js';
    import {formatDateTime} from '../../lib/util/format.js';
    import {placeLabels, textWidth} from '../../lib/util/graphLabels.js';
    import {networkNames} from '../../lib/util/networkNames.js';
    import {rovingIndex} from '../../lib/util/rovingFocus.js';
    import {routerGraph, type RouterNode} from '../../lib/util/routerGraph.js';
    import {parseRoutingTable, routeOf, type Route, type RoutingEntry} from '../../lib/util/routingTable.js';

    /**
     * Task 26 (openccu-lite 28.9): the ROUTING_TABLE paramset of an HmIP router, as the table
     * eQ-3 documents and, below it, as a graph seen from the router. Both show the devices by name,
     * and choosing one in either marks it in the other.
     */
    interface Props {
        interfaceName: string;
        values?: Paramset;
        /** Task 98: the entries of a table read earlier, instead of `values`. */
        cached?: readonly RoutingEntry[] | undefined;
        /** Task 98: when `cached` was read; the hint then says so instead of "read when this opens". */
        readAt?: number | undefined;
        /** The device address (the channel's device part). */
        self: string;
    }
    let {interfaceName, values = {}, cached = undefined, readAt = undefined, self}: Props = $props();
    const stores = getStores();
    const t = stores.i18n.t;

    const SIZE = 640;
    const FONT = 11;
    /** How much wider the name of the active device is, in its heavier weight. */
    const BOLD = 1.12;

    const names = $derived(networkNames(stores, interfaceName));
    const compare = (a: string, b: string): number =>
        // devices with a name first, the bare addresses after them
        Number(names.isKnown(b)) - Number(names.isKnown(a)) ||
        names.label(a).localeCompare(names.label(b), stores.i18n.language, {numeric: true});

    const entries = $derived(cached === undefined ? parseRoutingTable(values) : [...cached]);
    const all = $derived(
        entries
            .map((entry) => routeOf(entry, names.resolve))
            .sort((a, b) => compare(a.destination, b.destination) || a.entry.index - b.entry.index),
    );
    const unverified = $derived(all.filter((route) => route.unverified).length);
    const routes = $derived(stores.routers.hideUnverified ? all.filter((route) => !route.unverified) : all);
    const graph = $derived(routerGraph(self, routes, SIZE, compare));

    /** The chosen device, `''` for none, and the one under the pointer or the focus. */
    let chosen = $state('');
    let pointed = $state('');
    const isShown = (id: string): boolean => id !== '' && graph.positions.has(id);
    const active = $derived(isShown(pointed) ? pointed : isShown(chosen) ? chosen : '');
    const activeNode = $derived(graph.nodes.find((node) => node.id === active));
    /** The next hop of the active device, where it is another one. */
    const activeHop = $derived(activeNode?.route?.hop === 'via' ? activeNode.route.nextHop : '');
    /** One tab stop for the whole graph: the chosen node, else the first. */
    const tabStop = $derived(isShown(chosen) && chosen !== self ? chosen : (graph.nodes[0]?.id ?? ''));
    const at = (id: string): {x: number; y: number} => graph.positions.get(id) ?? {x: SIZE / 2, y: SIZE / 2};

    const SELF_RADIUS = 18;

    function placed(unit: number): ReadonlyMap<string, {x: number; y: number}> {
        const rank = {'access-point': 0, router: 1, device: 2} as const;
        const nodes = [...graph.nodes].sort((a, b) => rank[a.kind] - rank[b.kind]);
        return placeLabels(
            [
                {id: self, ...at(self), r: SELF_RADIUS, text: names.label(self)},
                ...nodes.map((node) => ({
                    id: node.id,
                    ...at(node.id),
                    r: graph.radius,
                    text: names.label(node.id),
                })),
            ],
            [],
            {size: SIZE, nodeFont: FONT * unit, edgeFont: FONT * unit, measure: textWidth},
        ).nodes;
    }

    function mark(node: RouterNode): string {
        return node.kind === 'access-point'
            ? 'AP'
            : node.kind === 'router'
              ? 'R'
              : node.route?.entry.omValid === true && node.route.entry.portable
                ? 'P'
                : '';
    }

    function hopText(route: Route): string {
        return route.hop === 'none' ? t('no route') : route.hop === 'direct' ? t('direct') : names.label(route.nextHop);
    }

    /** What the line below the graph says about a device. */
    function describe(node: RouterNode): string {
        const route = node.route;
        if (!route) {
            return t('Next hop of other entries, not in the table itself');
        }
        return [
            route.entry.rssi === undefined ? '' : `${String(route.entry.rssi)} dBm`,
            route.neighbour ? t('Neighbour') : '',
            `${t('Next hop')}: ${hopText(route)}`,
            route.unverified ? t('not verified') : '',
        ]
            .filter((part) => part !== '')
            .join(' · ');
    }

    function choose(id: string): void {
        chosen = chosen === id ? '' : id;
    }

    function onkeydown(event: KeyboardEvent, index: number): void {
        const node = graph.nodes[index];
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            choose(node?.id ?? '');
            return;
        }
        const next = rovingIndex(event.key, index, graph.nodes.length);
        if (next !== undefined) {
            event.preventDefault();
            const group = (event.currentTarget as Element).parentElement;
            group?.querySelectorAll<SVGElement>('.hmm-router-node')[next]?.focus();
        }
    }
</script>

{#snippet check(value: boolean)}{value ? '✔' : ''}{/snippet}

<div class="hmm-routing" data-testid="routing-table">
    <p class="hmm-routing-hint">
        {readAt === undefined
            ? t('Read from the device itself; every read costs duty cycle, so it is read once when this opens.')
            : t('Read from the device at {time}; not read again here.', {
                  time: formatDateTime(readAt, stores.i18n.language),
              })}
    </p>
    {#if entries.length === 0}
        <p>{t('No routes: the device reported an empty table.')}</p>
    {:else}
        <div class="hmm-routing-bar">
            <HideUnverified count={unverified} testId="routing-hide-unverified" />
            <span class="hmm-routing-count" data-testid="routing-count"
                >{t('{shown} of {total} entries', {shown: routes.length, total: all.length})}</span
            >
        </div>
        <!-- a list that scrolls has to be reachable by keyboard -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="hmm-routing-scroll" role="region" aria-label={t('Routing table')} tabindex="0">
            <table class="hmm-routing-list">
                <thead>
                    <tr>
                        <th scope="col">{t('Destination')}</th>
                        <th scope="col">{t('Next hop')}</th>
                        <th scope="col" class="hmm-routing-num">RSSI</th>
                        <th scope="col">{t('Neighbour')}</th>
                        <th scope="col" title={t('OM_VALID: the router has verified what it says about the device')}
                            >{t('Verified')}</th
                        >
                        <th scope="col">{t('Router')}</th>
                        <th scope="col" title="OM_ACCESS_CONTROLLER">{t('Access point')}</th>
                        <th scope="col">{t('Portable')}</th>
                        <th scope="col">{t('Static')}</th>
                        <th scope="col">{t('Listener mode')}</th>
                        <th scope="col" class="hmm-routing-num">DISTANCE</th>
                        <th scope="col" class="hmm-routing-num">#</th>
                    </tr>
                </thead>
                <tbody>
                    {#each routes as route (route.entry.index)}
                        {@const entry = route.entry}
                        <tr
                            class:hmm-routing-unverified={route.unverified}
                            class:hmm-routing-chosen={chosen === route.destination}
                            data-testid={`route-${String(entry.index)}`}
                            onclick={() => choose(route.destination)}
                        >
                            <th scope="row"
                                ><NetworkAddress
                                    name={names.label(route.destination)}
                                    address={entry.destination}
                                    known={names.isKnown(route.destination)}
                                /></th
                            >
                            <td
                                >{#if route.hop === 'via'}<NetworkAddress
                                        name={names.label(route.nextHop)}
                                        address={entry.nextHop}
                                        known={names.isKnown(route.nextHop)}
                                    />{:else}<span class="hmm-routing-word">{hopText(route)}</span>{/if}</td
                            >
                            <td class="hmm-routing-num"
                                >{entry.rssi === undefined ? '' : `${String(entry.rssi)} dBm`}</td
                            >
                            <td>{@render check(entry.isNeighbour)}</td>
                            <td>{@render check(entry.omValid)}</td>
                            <td>{@render check(entry.router)}</td>
                            <td>{@render check(entry.accessController)}</td>
                            <td>{@render check(entry.portable)}</td>
                            <td>{@render check(entry.isStatic)}</td>
                            <td>{entry.listenerMode}</td>
                            <td class="hmm-routing-num">{entry.distance}</td>
                            <td class="hmm-routing-num">{entry.index}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
        <p class="hmm-routing-hint" data-testid="routing-distance-note">
            {t(
                'DISTANCE is the value as the router reports it, 0 to 7. eQ-3 describes it as the number of hops, but routers also report 4 to 7 for devices they reach directly: do not read it as a distance.',
            )}
        </p>

        <figure class="hmm-routing-figure">
            <GraphFrame
                size={SIZE}
                label={t('Routing graph')}
                testId="router-graph"
                centre={active === '' ? undefined : at(active)}
            >
                {#snippet children(unit)}
                    {@const labels = placed(unit)}
                    {#each graph.edges as edge (edge.to)}
                        {@const a = at(edge.from)}
                        {@const b = at(edge.to)}
                        <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            class="hmm-router-edge"
                            class:hmm-router-static={edge.isStatic}
                            class:hmm-router-dim={edge.unverified}
                            class:hmm-router-active={active !== '' && edge.to === active}
                            data-testid={`router-edge-${edge.from}-${edge.to}`}
                        />
                    {/each}
                    {#if activeHop !== '' && isShown(activeHop)}
                        {@const a = at(activeHop)}
                        {@const b = at(active)}
                        <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            class="hmm-router-edge hmm-router-active hmm-router-hop"
                            data-testid="router-next-hop"
                        />
                    {/if}
                    <circle cx={SIZE / 2} cy={SIZE / 2} r={SELF_RADIUS} class="hmm-router-self" />
                    <text x={SIZE / 2} y={SIZE / 2 + 6} class="hmm-router-self-mark">R</text>
                    <g>
                        {#each graph.nodes as node, index (node.id)}
                            {@const p = at(node.id)}
                            {@const step = rssiBand(node.route?.entry.rssi)?.step}
                            <g
                                class="hmm-router-node"
                                class:hmm-router-dim={node.unverified}
                                class:hmm-router-chosen={chosen === node.id}
                                class:hmm-router-via={activeHop === node.id}
                                role="button"
                                tabindex={node.id === tabStop ? 0 : -1}
                                aria-pressed={chosen === node.id}
                                aria-label={`${names.label(node.id)}, ${describe(node)}`}
                                data-testid={`router-node-${node.id}`}
                                onclick={() => choose(node.id)}
                                onpointerenter={(event) => {
                                    if (event.pointerType !== 'touch') {
                                        pointed = node.id;
                                    }
                                }}
                                onpointerleave={() => (pointed = '')}
                                onfocus={(event) => {
                                    if (event.currentTarget.matches(':focus-visible')) {
                                        pointed = node.id;
                                    }
                                }}
                                onblur={() => (pointed = '')}
                                onkeydown={(event) => onkeydown(event, index)}
                            >
                                <circle
                                    cx={p.x}
                                    cy={p.y}
                                    r={graph.radius}
                                    style:fill={step === undefined ? undefined : `var(--hmm-rssi-${String(step)})`}
                                />
                                {#if mark(node) !== ''}
                                    <text
                                        x={p.x}
                                        y={p.y + graph.radius * 0.36}
                                        class="hmm-router-mark"
                                        style:font-size={`${String(graph.radius)}px`}
                                        style:fill={step === undefined
                                            ? undefined
                                            : `var(--hmm-rssi-${String(step)}-text)`}>{mark(node)}</text
                                    >
                                {/if}
                            </g>
                        {/each}
                    </g>
                    <g class="hmm-router-labels" style:font-size={`${String(FONT * unit)}px`}>
                        {#each [self, ...graph.nodes.map((node) => node.id)] as id (id)}
                            {@const place = labels.get(id)}
                            {#if place && id !== active}
                                <text x={place.x} y={place.y} class="hmm-router-label">{names.label(id)}</text>
                            {/if}
                        {/each}
                        {#each [activeHop, active].filter((id) => isShown(id)) as id (id)}
                            {@const p = at(id)}
                            {@const half = (textWidth(names.label(id), FONT * unit) * BOLD) / 2 + 6 * unit}
                            {@const x = Math.min(Math.max(p.x, half), SIZE - half)}
                            {@const y = p.y > SIZE / 2 ? p.y + graph.radius + 15 * unit : p.y - graph.radius - 7 * unit}
                            <rect
                                x={x - half}
                                y={y - 12 * unit}
                                width={2 * half}
                                height={17 * unit}
                                rx={3 * unit}
                                class="hmm-router-plate"
                            />
                            <text {x} {y} class="hmm-router-active-label" data-testid="router-active-label"
                                >{names.label(id)}</text
                            >
                        {/each}
                    </g>
                {/snippet}
            </GraphFrame>
            <figcaption>
                <!-- its box is fixed, so nothing moves when a device is pointed at -->
                <p class="hmm-router-detail" data-testid="router-detail" aria-live="polite">
                    {#if activeNode}
                        <strong>{names.label(activeNode.id)}</strong>{activeNode.route &&
                        activeNode.route.entry.destination !== names.label(activeNode.id)
                            ? ` (${activeNode.route.entry.destination})`
                            : ''}: {describe(activeNode)}
                    {:else}
                        {t('Point at a device or choose one, here or in the list, to see its name and its next hop.')}
                    {/if}
                </p>
                <p class="hmm-routing-hint">
                    {t(
                        'The router is in the middle. The nearer a device, the stronger its signal; the outer rings are the entries without RSSI. The colours are the RSSI steps of the Radio view. R: router, AP: access point, P: portable. Dotted: not verified.',
                    )}
                </p>
            </figcaption>
        </figure>
    {/if}
</div>

<style>
    .hmm-routing {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .hmm-routing-hint {
        margin: 0;
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-routing-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px 16px;
    }

    .hmm-routing-count {
        color: var(--hmm-fg-muted);
        font-variant-numeric: tabular-nums;
    }

    /* the list scrolls in itself, so that the graph is not 150 rows away */
    .hmm-routing-scroll {
        max-height: 46vh;
        min-height: 120px;
        overflow: auto;
        border: 1px solid var(--hmm-border-muted);
        border-radius: var(--hmm-radius);
    }

    .hmm-routing-list {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        font-size: var(--hmm-font-size-grid);
    }

    .hmm-routing-list th,
    .hmm-routing-list td {
        padding: 3px 8px;
        border-bottom: 1px solid var(--hmm-border-muted);
        background: var(--hmm-bg);
        text-align: left;
        white-space: nowrap;
    }

    .hmm-routing-list thead th {
        position: sticky;
        top: 0;
        z-index: 2;
        color: var(--hmm-fg-muted);
        font-weight: 600;
    }

    /* the name stays while the columns scroll sideways */
    .hmm-routing-list th:first-child {
        position: sticky;
        left: 0;
        z-index: 1;
    }

    .hmm-routing-list thead th:first-child {
        z-index: 3;
    }

    .hmm-routing-list tbody th {
        font-weight: inherit;
    }

    .hmm-routing-list tbody tr {
        cursor: pointer;
    }

    .hmm-routing-list .hmm-routing-num {
        text-align: right;
        font-variant-numeric: tabular-nums;
    }

    .hmm-routing-word {
        color: var(--hmm-fg-muted);
    }

    .hmm-routing-list tr.hmm-routing-unverified > * {
        color: var(--hmm-fg-muted);
        font-style: italic;
    }

    .hmm-routing-list tr.hmm-routing-chosen > * {
        background: var(--hmm-row-selected);
        color: var(--hmm-row-selected-text);
    }

    .hmm-routing-list tr.hmm-routing-chosen :global(*) {
        color: inherit;
    }

    .hmm-routing-figure {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        margin: 0;
    }

    .hmm-routing-figure figcaption {
        width: 100%;
        max-width: 720px;
    }

    .hmm-router-detail {
        height: 2.8em;
        margin: 0 0 4px;
        overflow: auto;
        line-height: 1.4;
    }

    @media (max-width: 600px) {
        .hmm-router-detail {
            height: 4.2em;
        }
    }

    .hmm-router-edge {
        stroke: var(--hmm-border-strong);
        stroke-width: 0.75;
        opacity: 0.6;
    }

    .hmm-router-edge.hmm-router-static {
        stroke-dasharray: 5 4;
    }

    .hmm-router-edge.hmm-router-dim {
        stroke-dasharray: 1.5 3;
    }

    .hmm-router-edge.hmm-router-active {
        opacity: 1;
        stroke: var(--hmm-accent);
        stroke-width: 2;
    }

    .hmm-router-edge.hmm-router-hop {
        stroke-dasharray: 6 3;
    }

    .hmm-router-self {
        fill: var(--hmm-accent);
    }

    .hmm-router-self-mark {
        fill: var(--hmm-bg);
        font-size: 16px;
        font-weight: 600;
        text-anchor: middle;
    }

    .hmm-router-node {
        cursor: pointer;
    }

    .hmm-router-node:focus {
        outline: none;
    }

    .hmm-router-node circle {
        fill: var(--hmm-bg-sunken);
        stroke: var(--hmm-fg-muted);
        stroke-width: 1;
    }

    .hmm-router-node.hmm-router-dim circle {
        stroke-dasharray: 2 2;
    }

    .hmm-router-node:hover circle,
    .hmm-router-node.hmm-router-via circle {
        stroke: var(--hmm-accent);
        stroke-width: 2.5;
    }

    .hmm-router-node:focus-visible circle,
    .hmm-router-node.hmm-router-chosen circle {
        stroke: var(--hmm-focus);
        stroke-width: 3.5;
        stroke-dasharray: none;
    }

    .hmm-router-mark {
        fill: var(--hmm-fg);
        font-weight: 700;
        text-anchor: middle;
        pointer-events: none;
    }

    .hmm-router-labels {
        pointer-events: none;
    }

    .hmm-router-labels text {
        fill: var(--hmm-fg);
        text-anchor: middle;
    }

    .hmm-router-label {
        paint-order: stroke;
        stroke: var(--hmm-bg);
        stroke-width: 0.28em;
        stroke-linejoin: round;
    }

    .hmm-router-plate {
        fill: var(--hmm-bg);
        stroke: var(--hmm-accent);
        stroke-width: 1;
    }

    .hmm-router-active-label {
        font-weight: 600;
    }
</style>
