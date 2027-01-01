<script lang="ts">
    import type {DeviceDescription} from '@homematic-manager/core';
    import {untrack} from 'svelte';

    import GraphFrame from '../../lib/components/GraphFrame.svelte';
    import HideUnverified from '../../lib/components/HideUnverified.svelte';
    import NetworkAddress from '../../lib/components/NetworkAddress.svelte';
    import {getStores} from '../../lib/stores/context.js';
    import {isOlder} from '../../lib/stores/RoutersStore.svelte.js';
    import type {Connection} from '../../lib/util/connection.js';
    import {formatDateTime} from '../../lib/util/format.js';
    import {placeLabels, textWidth, type GraphLabels} from '../../lib/util/graphLabels.js';
    import {networkNames} from '../../lib/util/networkNames.js';
    import {rovingIndex} from '../../lib/util/rovingFocus.js';
    import {
        CROWDED,
        layoutNetwork,
        routingNetwork,
        separate,
        type NetworkEdge,
        type NetworkNode,
    } from '../../lib/util/routingNetwork.js';
    import {routeOf, type RouteHop} from '../../lib/util/routingTable.js';

    import RouterTableDialog from './RouterTableDialog.svelte';

    interface Props {
        interfaceName: string;
    }

    let {interfaceName}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    let dialogOpen = $state(false);
    let dialogRouter = $state('');
    /** The node whose routes the table beside the graph shows first, `''` for none. */
    let focused = $state('');

    const SIZE = 640;

    // which routers route: known from the device table or the list already, read here otherwise
    const indexed = $derived(stores.devices.index(interfaceName) !== undefined);
    $effect(() => {
        const name = interfaceName;
        if (name !== '' && indexed) {
            untrack(() => {
                void stores.routers.ensure(name).then(() => stores.routers.ensureConnections(name));
            });
        }
    });

    const devices = $derived(stores.devices.devices(interfaceName));
    const names = $derived(networkNames(stores, interfaceName));
    /** The centre: the default access point, or - before the gateway list is there - the central's address. */
    const accessPoint = $derived(names.accessPoint);
    const connections = $derived(stores.routers.connections[interfaceName]);
    const addressed = $derived(stores.routers.accessPoints[interfaceName] ?? []);
    /** By its IP address; by the name of the two well-known ones while that has not been read. */
    const isAccessPoint = (device: DeviceDescription): boolean =>
        addressed.includes(device.ADDRESS) || /^HmIPW?-(HAP|DRAP)/i.test(device.TYPE);

    const stored = $derived(stores.routers.tablesOf(interfaceName));
    const progress = $derived(stores.routers.tableProgress[interfaceName]);
    const targets = $derived(stores.routers.tableTargets(interfaceName));
    /**
     * Why there is nothing to read, in words beside the button: a tooltip on a disabled button is
     * never seen on a touch screen and rarely elsewhere.
     */
    const blocked = $derived.by(() => {
        if (targets.length > 0) {
            return '';
        }
        const routing = stores.routers.routers(interfaceName).filter((state) => state.enabled !== false);
        if (stores.routers.isLoading(interfaceName) || !stores.routers.hasRead(interfaceName)) {
            return t('Looking for routers…');
        }
        if (routing.length === 0) {
            return t('No device has routing switched on, so there is no table to read.');
        }
        return routing.some((state) => state.network === true)
            ? t('Only access points on the network route here, and their tables cannot be read.')
            : t('The routers could not be read. Refresh the list and try again.');
    });
    const routers = $derived(
        stores.routers
            .routers(interfaceName)
            .filter((state) => state.enabled === true)
            .map((state) => state.address),
    );

    const network = $derived.by(() => {
        const tables = Object.entries(stored?.tables ?? {}).flatMap(([router, table]) =>
            table.entries ? [{router, entries: table.entries}] : [],
        );
        const accessPoints = devices.filter((device) => isAccessPoint(device));
        // the bus of the wired devices ends at an access point of the HmIPW line; with several of
        // them nothing says which one a device hangs on
        const wired = accessPoints.filter((device) => /^HmIPW-/i.test(device.TYPE));
        return routingNetwork({
            accessPoint,
            tables,
            devices: devices.filter((device) => !names.isOwnPart(device)).map((device) => device.ADDRESS),
            accessPoints: accessPoints.map((device) => device.ADDRESS),
            routers,
            resolve: names.resolve,
            hideUnverified: stores.routers.hideUnverified,
            connections: connections ?? {},
            wiredAccessPoint: wired.length === 1 ? wired[0]?.ADDRESS : undefined,
        });
    });
    /** How many entries of all tables the switch above the graph is about. */
    const unverified = $derived(
        Object.values(stored?.tables ?? {})
            .flatMap((table) => table.entries ?? [])
            .filter((entry) => routeOf(entry, names.resolve).unverified).length,
    );
    /** A large network gets small circles, and a link its values only while one of its ends is active. */
    const crowded = $derived(network.nodes.length > CROWDED);
    const radiusOf = (node: NetworkNode): number =>
        (crowded ? {'access-point': 14, router: 10, device: 7} : {'access-point': 20, router: 15, device: 10})[
            node.kind
        ];
    const positions = $derived.by(() => {
        const laidOut = layoutNetwork(network, SIZE);
        if (!crowded) {
            return laidOut;
        }
        const radii = new Map(network.nodes.map((node) => [node.id, radiusOf(node)]));
        return separate(laidOut, (id) => radii.get(id) ?? 0, SIZE, accessPoint);
    });
    const at = (id: string): {x: number; y: number} => positions.get(id) ?? {x: SIZE / 2, y: SIZE / 2};
    const label = (id: string): string => names.label(id);

    function short(text: string): string {
        return text.length > 18 ? `${text.slice(0, 17)}…` : text;
    }

    function connectionText(connection: Connection): string {
        switch (connection) {
            case 'ip':
                return 'IP';
            case 'radio':
                return t('Radio');
            case 'wired':
                return t('Wired');
            case 'unknown':
                return t('unknown');
        }
    }

    /** Short, so it fits between two nodes: how the link goes where it is not by radio, and its RSSI. */
    function edgeText(edge: NetworkEdge): string {
        const parts: string[] = [];
        if (edge.connection === 'unknown') {
            // nothing is unknown before it was looked up
            parts.push(connections === undefined ? '' : '?');
        } else if (edge.connection !== 'radio') {
            parts.push(connectionText(edge.connection));
        }
        if (edge.rssi !== undefined) {
            parts.push(`${String(edge.rssi)} dBm`);
        }
        return parts.filter((part) => part !== '').join(', ');
    }

    /** The node under the pointer or the focus, `''` for none. */
    let pointed = $state('');
    const active = $derived(positions.has(pointed) ? pointed : positions.has(focused) ? focused : '');
    const activeNode = $derived(network.nodes.find((node) => node.id === active));
    const isAtActive = (edge: NetworkEdge): boolean => active !== '' && (edge.from === active || edge.to === active);
    /** One tab stop for the whole graph: the chosen node, else the first. */
    const tabStop = $derived(positions.has(focused) ? focused : (network.nodes[0]?.id ?? ''));

    const NODE_FONT = 11;
    const EDGE_FONT = 10;
    /** How much wider the name of the active node is, in its heavier weight. */
    const BOLD = 1.12;
    const RANK = {'access-point': 0, router: 1, device: 2} as const;
    const edgeKey = (edge: NetworkEdge): string => `${edge.from}|${edge.to}`;

    function placed(unit: number): GraphLabels {
        const nodes = [...network.nodes]
            .sort((a, b) => RANK[a.kind] - RANK[b.kind])
            .map((node) => ({id: node.id, ...at(node.id), r: radiusOf(node), text: short(label(node.id))}));
        const edges = network.edges
            .filter((edge) => !crowded || isAtActive(edge))
            .map((edge) => ({
                key: edgeKey(edge),
                from: at(edge.from),
                to: at(edge.to),
                text: edgeText(edge),
            }));
        return placeLabels(nodes, edges, {
            size: SIZE,
            nodeFont: NODE_FONT * unit,
            edgeFont: EDGE_FONT * unit,
            measure: textWidth,
        });
    }

    function kindText(node: NetworkNode): string {
        return node.kind === 'access-point' ? t('Access point') : node.kind === 'router' ? t('Router') : t('Device');
    }

    function hopText(hop: RouteHop): string {
        return hop === 'none' ? t('no route') : t('direct');
    }

    /** What the line below the graph says about a node: its kind and the links the tables have for it. */
    function describe(node: NetworkNode): string {
        const values = network.routes
            .filter((route) => route.destination === node.id && route.rssi !== undefined)
            .map((route) => `${String(route.rssi)} dBm (${label(route.router)})`);
        return [
            kindText(node),
            ...values.slice(0, 3),
            network.routes.some((route) => route.destination === node.id && route.hop === 'none') ? t('no route') : '',
            node.unverified ? t('not verified') : '',
        ]
            .filter((part) => part !== '')
            .join(' · ');
    }

    function onkeydown(event: KeyboardEvent, index: number): void {
        const node = network.nodes[index];
        if (node && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            activate(node);
            return;
        }
        const next = rovingIndex(event.key, index, network.nodes.length);
        if (next !== undefined) {
            event.preventDefault();
            const group = (event.currentTarget as Element).parentElement;
            group?.querySelectorAll<SVGElement>('.hmm-network-node')[next]?.focus();
        }
    }

    /** A router whose table was read opens it; anything else puts its routes first in the table. */
    function activate(node: NetworkNode): void {
        if (stored?.tables[node.id] !== undefined) {
            dialogRouter = node.id;
            dialogOpen = true;
            return;
        }
        focused = focused === node.id ? '' : node.id;
    }

    const routes = $derived(
        [...network.routes].sort((a, b) => {
            const fa = focused !== '' && (a.destination === focused || a.router === focused) ? 0 : 1;
            const fb = focused !== '' && (b.destination === focused || b.router === focused) ? 0 : 1;
            return (
                fa - fb ||
                // devices with a name first, the bare addresses after them
                Number(names.isKnown(b.destination)) - Number(names.isKnown(a.destination)) ||
                label(a.destination).localeCompare(label(b.destination), stores.i18n.language, {numeric: true}) ||
                label(a.router).localeCompare(label(b.router))
            );
        }),
    );
    /** What is known of a router's table, in the line of routers above the graph. */
    function tableState(router: string): {
        text: string;
        kind: 'now' | 'waiting' | 'silent' | 'older' | 'read' | 'none';
    } {
        const position = progress?.waiting.indexOf(router) ?? -1;
        if (position === 0) {
            return {text: t('being read…'), kind: 'now'};
        }
        if (position > 0 && progress?.cancelling === false) {
            return {text: t('waiting'), kind: 'waiting'};
        }
        const table = stored?.tables[router];
        if (stored === undefined || table === undefined) {
            return {text: t('not read'), kind: 'none'};
        }
        if (table.error !== undefined) {
            return {text: t('no answer'), kind: 'silent'};
        }
        const time = formatDateTime(table.readAt, stores.i18n.language);
        return isOlder(stored, router)
            ? {text: t('older: {time}', {time}), kind: 'older'}
            : {text: t('read {time}', {time}), kind: 'read'};
    }

    /** The routers that gave no table. */
    const failed = $derived(
        Object.entries(stored?.tables ?? {}).flatMap(([router, table]) => (table.error === undefined ? [] : [router])),
    );
</script>

<div class="hmm-network" data-testid="routing-network">
    <div class="hmm-network-bar">
        <button
            type="button"
            class="hmm-button"
            disabled={progress !== undefined || targets.length === 0}
            title={blocked === '' ? t('Each table is read from its router over the air, one after the other') : blocked}
            aria-describedby="hmm-routing-read-status"
            data-testid="routing-read"
            onclick={() => void stores.routers.readTables(interfaceName)}>{t('Read routing tables')}</button
        >
        <!-- always there, so that nothing moves when a read begins or ends -->
        <button
            type="button"
            class="hmm-button"
            disabled={progress === undefined || progress.cancelling}
            title={t('Ends the reading after the router that is being asked; what was read stays')}
            data-testid="routing-cancel"
            onclick={() => stores.routers.cancelTables(interfaceName)}>{t('Cancel reading')}</button
        >
        <span
            id="hmm-routing-read-status"
            class="hmm-network-status"
            data-testid="routing-read-status"
            aria-live="polite"
        >
            {#if progress !== undefined}
                {progress.cancelling
                    ? t('Cancelled. Only the read of {router} still has to end.', {
                          router: label(progress.waiting[0] ?? ''),
                      })
                    : t('Reading {done} of {total}: {router}', {
                          done: Math.min(progress.done + 1, progress.total),
                          total: progress.total,
                          router: label(progress.waiting[0] ?? ''),
                      })}
            {:else if blocked !== ''}
                {blocked}
            {:else if stored?.cancelled !== undefined}
                {t('Cancelled after {done} of {total} routers, last read {time}', {
                    ...stored.cancelled,
                    time: formatDateTime(stored.readAt, stores.i18n.language),
                })}
            {:else if stored !== undefined}
                {t('Last read {time}', {time: formatDateTime(stored.readAt, stores.i18n.language)})}
            {:else}
                {t('Not read yet: the graph shows every radio device directly at the access point.')}
            {/if}
        </span>
    </div>
    <p class="hmm-network-hint">
        {t(
            'Each router is asked once per read, over the air, with a pause between them; the result is kept until the next read. Entries of battery devices are what the router last heard and may be stale.',
        )}
    </p>
    <!-- the list and the line below it are there without a router as well: nothing moves the graph -->
    <ul class="hmm-network-routers" aria-label={t('Tables of the routers')} data-testid="routing-routers">
        {#each targets as router (router)}
            {@const state = tableState(router)}
            <li data-testid={`routing-router-${router}`} data-state={state.kind}>
                <span class="hmm-network-router-name" title={label(router)}>{label(router)}</span>
                <span class="hmm-network-router-state hmm-network-state-{state.kind}">{state.text}</span>
            </li>
        {/each}
    </ul>
    <p
        class="hmm-network-failures"
        title={failed.map((router) => label(router)).join(', ')}
        data-testid="routing-read-failures"
    >
        {#if failed.length > 0}{t('Not answered')}: {failed.map((router) => label(router)).join(', ')}{/if}
    </p>

    <HideUnverified count={unverified} testId="network-hide-unverified" />

    <div class="hmm-network-body">
        <figure class="hmm-network-figure">
            <GraphFrame
                size={SIZE}
                label={t('Routing graph')}
                testId="routing-graph"
                centre={active === '' ? undefined : at(active)}
            >
                {#snippet children(unit)}
                    {@const labels = placed(unit)}
                    {#each network.edges as edge (edgeKey(edge))}
                        {@const a = at(edge.from)}
                        {@const b = at(edge.to)}
                        {#if edge.connection === 'ip'}
                            <!-- a double line: the wide one here, its middle in the page's colour below -->
                            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="hmm-network-ip-outer" />
                        {/if}
                        <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            class="hmm-network-edge hmm-network-link-{edge.connection}"
                            class:hmm-network-crowded={crowded && edge.connection === 'radio'}
                            class:hmm-network-assumed={edge.assumed}
                            class:hmm-network-static={edge.isStatic}
                            class:hmm-network-unverified={edge.unverified}
                            class:hmm-network-focus={isAtActive(edge)}
                            data-testid={`edge-${edge.from}-${edge.to}`}
                        >
                            <title
                                >{`${label(edge.from)} – ${label(edge.to)}: ${connectionText(edge.connection)}${edge.assumed ? ` (${t('assumed')})` : ''}${edge.rssi === undefined ? '' : `, ${String(edge.rssi)} dBm`}`}</title
                            >
                        </line>
                    {/each}
                    <g>
                        {#each network.nodes as node, index (node.id)}
                            {@const p = at(node.id)}
                            <g
                                class="hmm-network-node hmm-network-{node.kind}"
                                class:hmm-network-focus={focused === node.id}
                                class:hmm-network-unverified={node.unverified}
                                role="button"
                                tabindex={node.id === tabStop ? 0 : -1}
                                aria-label={`${kindText(node)} ${label(node.id)}`}
                                data-testid={`node-${node.id}`}
                                onclick={() => activate(node)}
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
                                <circle cx={p.x} cy={p.y} r={radiusOf(node)} />
                                {#if node.kind !== 'device'}
                                    <text
                                        x={p.x}
                                        y={p.y + radiusOf(node) * 0.27}
                                        text-anchor="middle"
                                        class="hmm-network-mark"
                                        style:font-size={`${String(radiusOf(node) * 0.75)}px`}
                                        >{node.kind === 'access-point' ? 'AP' : 'R'}</text
                                    >
                                {/if}
                            </g>
                        {/each}
                    </g>
                    <!-- over the circles, so that no name is hidden by one; the pointer goes through them -->
                    <g class="hmm-network-texts">
                        {#each network.edges as edge (edgeKey(edge))}
                            {@const place = labels.edges.get(edgeKey(edge))}
                            {#if place}
                                <text
                                    x={place.x}
                                    y={place.y}
                                    class="hmm-network-edge-text"
                                    style:font-size={`${String(EDGE_FONT * unit)}px`}>{edgeText(edge)}</text
                                >
                            {/if}
                        {/each}
                        {#each network.nodes as node (node.id)}
                            {@const name = labels.nodes.get(node.id)}
                            {#if name && node.id !== active}
                                <text
                                    x={name.x}
                                    y={name.y}
                                    text-anchor="middle"
                                    class="hmm-network-label"
                                    style:font-size={`${String(NODE_FONT * unit)}px`}>{short(label(node.id))}</text
                                >
                            {/if}
                        {/each}
                        {#if activeNode}
                            {@const p = at(activeNode.id)}
                            {@const half = (textWidth(label(activeNode.id), NODE_FONT * unit) * BOLD) / 2 + 6 * unit}
                            {@const x = Math.min(Math.max(p.x, half), SIZE - half)}
                            {@const y =
                                p.y > SIZE / 2
                                    ? p.y + radiusOf(activeNode) + 15 * unit
                                    : p.y - radiusOf(activeNode) - 7 * unit}
                            <rect
                                x={x - half}
                                y={y - 12 * unit}
                                width={2 * half}
                                height={17 * unit}
                                rx={3 * unit}
                                class="hmm-network-plate"
                            />
                            <text
                                {x}
                                {y}
                                text-anchor="middle"
                                class="hmm-network-active-label"
                                data-testid="network-active-label"
                                style:font-size={`${String(NODE_FONT * unit)}px`}>{label(activeNode.id)}</text
                            >
                        {/if}
                    </g>
                {/snippet}
            </GraphFrame>
            <!-- its box is fixed, so nothing moves when a node is pointed at -->
            <p class="hmm-network-detail" data-testid="network-detail" aria-live="polite">
                {#if activeNode}
                    <strong>{label(activeNode.id)}</strong>: {describe(activeNode)}
                {:else}
                    {t('Point at a device to see its name; a router opens its table, any other device its routes.')}
                {/if}
            </p>
            <figcaption class="hmm-network-legend" data-testid="routing-legend">
                <span><span class="hmm-legend-dot hmm-legend-ap"></span>{t('Access point')}</span>
                <span><span class="hmm-legend-dot hmm-legend-router"></span>{t('Router')}</span>
                <span><span class="hmm-legend-dot hmm-legend-device"></span>{t('Device')}</span>
                <span><span class="hmm-legend-line"></span>{t('Radio')}</span>
                <span><span class="hmm-legend-line hmm-legend-ip"></span>{t('IP: LAN or WLAN')}</span>
                <span><span class="hmm-legend-line hmm-legend-wired"></span>{t('Wired')}</span>
                <span
                    ><span class="hmm-legend-line hmm-legend-unknown"></span>{t(
                        '?: the system does not say how the device is connected',
                    )}</span
                >
                <span
                    ><span class="hmm-legend-line hmm-legend-assumed"></span>{t(
                        'Assumed: no table has a way to it',
                    )}</span
                >
                <span><span class="hmm-legend-dot hmm-legend-unverified"></span>{t('Not verified')}</span>
            </figcaption>
        </figure>

        <div class="hmm-network-table-wrap">
            <table class="hmm-network-table" data-testid="routing-routes">
                <caption>{t('Routes')}</caption>
                <thead>
                    <tr>
                        <th scope="col">{t('Destination')}</th>
                        <th scope="col">{t('Router')}</th>
                        <th scope="col">{t('Connection')}</th>
                        <th scope="col">{t('Next hop')}</th>
                        <th scope="col">RSSI</th>
                        <th scope="col">{t('Neighbour')}</th>
                        <th scope="col">{t('Verified')}</th>
                    </tr>
                </thead>
                <tbody>
                    {#each routes as route, index (`${route.router}|${route.destination}|${String(index)}`)}
                        <tr
                            class:hmm-network-row-focus={focused !== '' &&
                                (route.destination === focused || route.router === focused)}
                            class:hmm-network-row-unverified={route.unverified}
                            data-testid={`route-row-${route.router}-${route.destination}`}
                        >
                            <td title={route.destination}
                                ><NetworkAddress
                                    name={label(route.destination)}
                                    address={route.destinationAddress}
                                    known={names.isKnown(route.destination)}
                                /></td
                            >
                            <td title={route.router}>{label(route.router)}</td>
                            <td>{connectionText(route.connection)}</td>
                            <td title={route.hop === 'via' ? route.nextHop : ''}
                                >{#if route.hop === 'via'}<NetworkAddress
                                        name={label(route.nextHop)}
                                        address={route.nextHopAddress}
                                        known={names.isKnown(route.nextHop)}
                                    />{:else}{hopText(route.hop)}{/if}</td
                            >
                            <td class="hmm-network-num"
                                >{route.rssi === undefined ? '' : `${String(route.rssi)} dBm`}</td
                            >
                            <td>{route.neighbour ? '✔' : ''}</td>
                            <td>{route.unverified ? '' : '✔'}</td>
                        </tr>
                    {:else}
                        <tr>
                            <td colspan="7" class="hmm-network-empty">{t('No routes read yet')}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    </div>
</div>

<RouterTableDialog bind:open={dialogOpen} {interfaceName} router={dialogRouter} table={stored?.tables[dialogRouter]} />

<style>
    .hmm-network {
        display: flex;
        flex-direction: column;
        gap: 6px;
        /* the page is wider than a phone; this view fits the screen, so its sentences can be read */
        max-width: calc(100vw - 20px);
        height: 100%;
        min-height: 0;
        overflow: auto;
        padding: 6px;
        box-sizing: border-box;
        border: 1px solid var(--hmm-border);
        border-radius: var(--hmm-radius);
        background: var(--hmm-bg);
    }

    .hmm-network-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }

    /* two lines are kept free, so no message moves the graph */
    .hmm-network-status {
        display: flex;
        flex: 1 1 260px;
        align-items: center;
        min-height: 2.8em;
        line-height: 1.4;
        color: var(--hmm-fg-muted);
    }

    .hmm-network-hint,
    .hmm-network-failures {
        margin: 0;
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-network-failures {
        min-height: 1.5em;
        overflow: hidden;
        color: var(--hmm-warn);
        line-height: 1.5;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    /* one cell of the same size per router, whatever it says; many of them scroll in themselves */
    .hmm-network-routers {
        display: grid;
        flex: none;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
        gap: 2px 16px;
        min-height: 1.5em;
        max-height: 8.5em;
        margin: 0;
        padding: 0;
        overflow-y: auto;
        font-size: var(--hmm-font-size-small);
        list-style: none;
    }

    .hmm-network-routers li {
        display: flex;
        gap: 8px;
        justify-content: space-between;
        line-height: 1.5;
    }

    .hmm-network-router-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-network-router-state {
        flex: none;
        color: var(--hmm-fg-muted);
        font-variant-numeric: tabular-nums;
    }

    .hmm-network-state-now {
        color: var(--hmm-accent);
        font-weight: 600;
    }

    .hmm-network-state-silent {
        color: var(--hmm-warn);
    }

    .hmm-network-state-older {
        font-style: italic;
    }

    /* the graph and the table side by side; below each other where the room is narrow */
    .hmm-network-body {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: flex-start;
    }

    .hmm-network-figure {
        flex: 2 1 320px;
        min-width: 0;
        max-width: 720px;
        margin: 0;
    }

    .hmm-network-detail {
        height: 2.8em;
        margin: 4px 0;
        overflow: auto;
        line-height: 1.4;
    }

    @media (max-width: 600px) {
        .hmm-network-detail {
            height: 4.2em;
        }
    }

    .hmm-network-edge {
        stroke: var(--hmm-fg-muted);
        stroke-width: 1.5;
    }

    .hmm-network-assumed {
        stroke: var(--hmm-border-strong);
        stroke-dasharray: 2 4;
    }

    .hmm-network-static {
        stroke-dasharray: 6 3;
    }

    /* the kinds of link differ in the shape of the line, not in its colour alone: radio is thin,
       IP double, the wired bus thick; what is assumed stays dotted */
    .hmm-network-ip-outer {
        stroke: var(--hmm-accent);
        stroke-width: 6;
    }

    .hmm-network-link-ip {
        stroke: var(--hmm-bg);
        stroke-width: 2.5;
    }

    .hmm-network-link-wired {
        stroke: var(--hmm-fg);
        stroke-width: 4;
    }

    .hmm-network-link-unknown {
        stroke-dasharray: 1 6;
    }

    /* a hundred lines from one router: thin, so that the names and the chosen one stand out */
    .hmm-network-crowded {
        stroke: var(--hmm-border-strong);
        stroke-width: 0.75;
    }

    .hmm-network-edge.hmm-network-unverified {
        stroke: var(--hmm-border-strong);
        stroke-width: 1;
        stroke-dasharray: 1.5 4;
    }

    .hmm-network-edge.hmm-network-focus {
        stroke: var(--hmm-accent);
        stroke-width: 2.5;
    }

    /* a halo in the page's colour keeps a label readable where it crosses a line */
    .hmm-network-edge-text,
    .hmm-network-label {
        paint-order: stroke;
        stroke: var(--hmm-bg);
        stroke-width: 0.28em;
        stroke-linejoin: round;
    }

    .hmm-network-edge-text {
        fill: var(--hmm-fg-muted);
        text-anchor: middle;
    }

    .hmm-network-node {
        cursor: pointer;
    }

    .hmm-network-node:focus {
        outline: none;
    }

    .hmm-network-node:focus-visible circle,
    .hmm-network-node.hmm-network-focus circle {
        stroke: var(--hmm-focus);
        stroke-width: 3;
    }

    .hmm-network-node circle {
        fill: var(--hmm-bg-sunken);
        stroke: var(--hmm-fg-muted);
        stroke-width: 1.5;
    }

    .hmm-network-router circle {
        fill: var(--hmm-accent-bg);
        stroke: var(--hmm-accent);
    }

    .hmm-network-access-point circle {
        fill: var(--hmm-accent);
        stroke: var(--hmm-accent);
    }

    .hmm-network-node.hmm-network-unverified circle {
        stroke-dasharray: 2 2;
    }

    .hmm-network-texts {
        pointer-events: none;
    }

    .hmm-network-label,
    .hmm-network-active-label {
        fill: var(--hmm-fg);
    }

    .hmm-network-active-label {
        font-weight: 600;
    }

    .hmm-network-plate {
        fill: var(--hmm-bg);
        stroke: var(--hmm-accent);
        stroke-width: 1;
    }

    .hmm-network-mark {
        fill: var(--hmm-accent);
        font-weight: 600;
    }

    .hmm-network-access-point .hmm-network-mark {
        fill: var(--hmm-bg);
    }

    .hmm-network-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 14px;
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-network-legend > span {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }

    .hmm-legend-dot {
        display: inline-block;
        box-sizing: border-box;
        width: 12px;
        height: 12px;
        border: 1.5px solid var(--hmm-fg-muted);
        border-radius: 50%;
        background: var(--hmm-bg-sunken);
    }

    .hmm-legend-ap {
        border-color: var(--hmm-accent);
        background: var(--hmm-accent);
    }

    .hmm-legend-router {
        border-color: var(--hmm-accent);
        background: var(--hmm-accent-bg);
    }

    .hmm-legend-unverified {
        border-style: dashed;
    }

    .hmm-legend-line {
        display: inline-block;
        width: 22px;
        border-top: 1.5px solid var(--hmm-fg-muted);
    }

    .hmm-legend-ip {
        box-sizing: border-box;
        height: 6px;
        border-top: 2px solid var(--hmm-accent);
        border-bottom: 2px solid var(--hmm-accent);
    }

    .hmm-legend-wired {
        border-top: 4px solid var(--hmm-fg);
    }

    .hmm-legend-unknown {
        border-top: 1.5px dotted var(--hmm-fg-muted);
    }

    .hmm-legend-assumed {
        border-top: 1.5px dotted var(--hmm-border-strong);
    }

    .hmm-network-table-wrap {
        flex: 1 1 420px;
        min-width: 0;
        overflow-x: auto;
    }

    .hmm-network-table {
        width: 100%;
        border-collapse: collapse;
        font-size: var(--hmm-font-size-grid);
    }

    .hmm-network-table caption {
        padding-bottom: 4px;
        font-weight: 600;
        text-align: left;
    }

    .hmm-network-table th,
    .hmm-network-table td {
        padding: 3px 6px;
        border-bottom: 1px solid var(--hmm-border-muted);
        text-align: left;
        white-space: nowrap;
    }

    .hmm-network-table th {
        color: var(--hmm-fg-muted);
        font-weight: 600;
    }

    .hmm-network-num {
        text-align: right;
    }

    .hmm-network-row-unverified td {
        color: var(--hmm-fg-muted);
        font-style: italic;
    }

    .hmm-network-row-focus td {
        background: var(--hmm-row-selected);
        color: var(--hmm-row-selected-text);
    }

    .hmm-network-empty {
        color: var(--hmm-fg-muted);
    }
</style>
