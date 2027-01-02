<script lang="ts">
    import type {DeviceDescription} from '@homematic-manager/core';
    import {tick, untrack} from 'svelte';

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
        groupRoutes,
        layoutNetwork,
        layoutOverview,
        overviewOf,
        routingNetwork,
        type NetworkEdge,
        type NetworkNode,
        type RouteGroup,
    } from '../../lib/util/routingNetwork.js';
    import {routeOf, type RouteHop} from '../../lib/util/routingTable.js';

    import ReadTablesDialog from './ReadTablesDialog.svelte';
    import RouterTableDialog from './RouterTableDialog.svelte';

    interface Props {
        interfaceName: string;
    }

    let {interfaceName}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    let dialogOpen = $state(false);
    let dialogRouter = $state('');
    /** The chosen node: the graph shows its links, and the list its routes. `''` for none. */
    let focused = $state('');

    /** From this duty cycle on, in percent, the button asks before it reads. */
    const ASK_FROM = 50;
    let askOpen = $state(false);
    /** The duty cycle is being read for the button. */
    let checking = $state(false);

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
    /** The transmitter with the least air left. Its value is as old as the last list of gateways. */
    const busiest = $derived(stores.radio.busiestGateway(interfaceName));
    // when the view opens, and after every table: what the reading cost is seen beside the button
    $effect(() => {
        const name = interfaceName;
        void stored?.readAt;
        untrack(() => {
            if (stores.interfaces.readable(name)) {
                void stores.radio.refreshGateways(name);
            }
        });
    });

    async function read(): Promise<void> {
        const name = interfaceName;
        checking = true;
        try {
            await stores.radio.refreshGateways(name);
        } finally {
            checking = false;
        }
        if ((stores.radio.busiestGateway(name)?.dutyCycle ?? 0) >= ASK_FROM) {
            askOpen = true;
            return;
        }
        void stores.routers.readTables(name);
    }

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
    /**
     * A large network shows its access points and routers only, and a device with its routes when it is
     * pointed at or chosen; a link has its values only then, too.
     */
    const crowded = $derived(network.nodes.length > CROWDED);
    const known = $derived(new Set(network.nodes.map((node) => node.id)));
    /** The node under the pointer or the focus, in the graph or in the list, `''` for none. */
    let pointed = $state('');
    const active = $derived(known.has(pointed) ? pointed : known.has(focused) ? focused : '');
    const all = $derived(crowded ? overviewOf(network, '') : {...network, hops: []});
    /** The links of everybody stay behind those of the active node, faint. */
    const drawn = $derived(crowded ? overviewOf(network, active) : all);
    const radiusOf = (node: NetworkNode): number =>
        (crowded ? {'access-point': 16, router: 12, device: 12} : {'access-point': 20, router: 15, device: 10})[
            node.kind
        ];
    const compare = (a: string, b: string): number =>
        // devices with a name first, the bare addresses after them
        Number(names.isKnown(b)) - Number(names.isKnown(a)) ||
        label(a).localeCompare(label(b), stores.i18n.language, {numeric: true});
    const positions = $derived(
        crowded
            ? layoutOverview(drawn.nodes, SIZE, (a, b) =>
                  // the central one of the access points stands on top
                  a === accessPoint ? -1 : b === accessPoint ? 1 : compare(a, b),
              )
            : layoutNetwork(network, SIZE),
    );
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

    const activeNode = $derived(network.nodes.find((node) => node.id === active));
    const isAtActive = (edge: NetworkEdge): boolean => active !== '' && (edge.from === active || edge.to === active);
    /** One tab stop for the whole graph: the chosen node, else the first. */
    const tabStop = $derived(positions.has(focused) ? focused : (drawn.nodes[0]?.id ?? ''));

    const NODE_FONT = 11;
    const EDGE_FONT = 10;
    /** How much wider the name of the active node is, in its heavier weight. */
    const BOLD = 1.12;
    const RANK = {'access-point': 0, router: 1, device: 2} as const;
    const edgeKey = (edge: NetworkEdge): string => `${edge.from}|${edge.to}`;

    function placed(unit: number): GraphLabels {
        const nodes = [...drawn.nodes]
            .sort((a, b) => RANK[a.kind] - RANK[b.kind])
            .map((node) => ({id: node.id, ...at(node.id), r: radiusOf(node), text: short(label(node.id))}));
        const edges = drawn.edges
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
            .sort((a, b) => (b.rssi ?? 0) - (a.rssi ?? 0))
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
        const node = drawn.nodes[index];
        if (node && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            activate(node);
            return;
        }
        const next = rovingIndex(event.key, index, drawn.nodes.length);
        if (next !== undefined) {
            event.preventDefault();
            const group = (event.currentTarget as Element).parentElement;
            group?.querySelectorAll<SVGElement>('.hmm-network-node')[next]?.focus();
        }
    }

    /** A router whose table was read opens it; anything else is chosen. */
    function activate(node: NetworkNode): void {
        if (stored?.tables[node.id] !== undefined) {
            dialogRouter = node.id;
            dialogOpen = true;
            return;
        }
        void choose(node.id, true);
    }

    let list = $state<HTMLElement | undefined>(undefined);

    /** Shows the routes of a node in the graph and unfolds them in the list; once more lets go of it. */
    async function choose(id: string, scroll = false): Promise<void> {
        focused = focused === id ? '' : id;
        if (!scroll || focused === '') {
            return;
        }
        if (!matches(id)) {
            search = '';
        }
        await tick();
        // in the list only: the page stays where it is
        const row = list?.querySelector<HTMLElement>('.hmm-network-row-focus');
        if (list && row) {
            const head = list.querySelector('thead')?.offsetHeight ?? 0;
            list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - head;
        }
    }

    let search = $state('');
    const groups = $derived(
        groupRoutes(
            network,
            // without a table there is nothing to say about a device in a small network: the graph shows it
            stored === undefined && !crowded
                ? []
                : network.nodes.map((node) => node.id).filter((id) => id !== accessPoint),
        ).sort((a, b) => compare(a.destination, b.destination)),
    );
    const addresses = $derived(new Map(groups.map((group) => [group.destination, group.address])));
    function matches(id: string): boolean {
        const text = `${label(id)} ${id} ${addresses.get(id) ?? ''}`.toLocaleLowerCase();
        return search
            .toLocaleLowerCase()
            .split(/\s+/)
            .every((word) => text.includes(word));
    }
    const found = $derived(groups.filter((group) => matches(group.destination)));

    function onsearch(event: KeyboardEvent): void {
        const first = found[0];
        if (event.key === 'Enter' && first && first.destination !== focused) {
            void choose(first.destination, true);
        }
    }

    /** Who lists a device, in a word or two. */
    function sources(group: RouteGroup): string {
        const only = group.routes[0];
        if (only === undefined) {
            return t('in no table');
        }
        // a link by IP or wire is in no router's table
        const listed = group.routes.filter((route) => route.destinationAddress !== '').length;
        return group.routes.length === 1 || listed === 0 ? label(only.router) : t('{count} routers', {count: listed});
    }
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
            disabled={checking || progress !== undefined || targets.length === 0}
            title={blocked === ''
                ? t('Each table is read from its router over the air, one after the other: costs duty cycle')
                : blocked}
            aria-describedby="hmm-routing-read-status"
            data-testid="routing-read"
            onclick={() => void read()}>{t('Read routing tables')}</button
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
            {:else if crowded}
                {t('Not read yet: nothing is known about the routes.')}
            {:else}
                {t('Not read yet: the graph shows every radio device directly at the access point.')}
            {/if}
        </span>
        <!-- its box is there before the value is, and stays empty where no interface reports one -->
        <span
            class="hmm-network-duty"
            class:hmm-network-duty-high={(busiest?.dutyCycle ?? 0) >= ASK_FROM}
            data-testid="routing-duty-cycle"
            title={busiest === undefined
                ? undefined
                : t('The highest duty cycle the interface reports, read when this opened and after every table')}
        >
            {#if busiest !== undefined}
                {t('Duty cycle {value} %', {value: busiest.dutyCycle})}
                <span class="hmm-network-duty-name">{busiest.name}</span>
            {/if}
        </span>
    </div>
    <p class="hmm-network-hint">
        {t(
            'Reading costs duty cycle: each router is asked once, over the air, with a pause between them. The result is kept until the next read. Entries of battery devices are what the router last heard and may be stale.',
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
                    {#if crowded && active !== ''}
                        {#each all.edges as edge (edgeKey(edge))}
                            {@const a = at(edge.from)}
                            {@const b = at(edge.to)}
                            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="hmm-network-edge hmm-network-behind" />
                        {/each}
                        {#each drawn.hops as hop (`${hop.from}|${hop.to}`)}
                            {@const a = at(hop.from)}
                            {@const b = at(hop.to)}
                            <line
                                x1={a.x}
                                y1={a.y}
                                x2={b.x}
                                y2={b.y}
                                class="hmm-network-edge hmm-network-hop"
                                data-testid={`hop-${hop.from}-${hop.to}`}
                            >
                                <title>{`${label(hop.from)} → ${label(hop.to)} → ${label(active)}`}</title>
                            </line>
                        {/each}
                    {/if}
                    {#each drawn.edges as edge (edgeKey(edge))}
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
                        {#each drawn.nodes as node, index (node.id)}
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
                        {#each drawn.edges as edge (edgeKey(edge))}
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
                        {#each drawn.nodes as node (node.id)}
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
                {:else if crowded}
                    {t(
                        'Access points and routers. Choose a device in the list to see its routes here; a router opens its table.',
                    )}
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
                {#if crowded}
                    <span><span class="hmm-legend-line hmm-legend-hop"></span>{t('Next hop to the device')}</span>
                {/if}
                <span><span class="hmm-legend-dot hmm-legend-unverified"></span>{t('Not verified')}</span>
            </figcaption>
        </figure>

        <div class="hmm-network-list">
            <div class="hmm-network-search">
                <strong id="hmm-routing-list-title">{t('Routes')}</strong>
                <input
                    type="search"
                    class="hmm-input"
                    placeholder={t('Find a device')}
                    aria-label={t('Find a device')}
                    data-testid="routing-search"
                    bind:value={search}
                    onkeydown={onsearch}
                />
                <span class="hmm-network-count" data-testid="routing-list-count"
                    >{t('{shown} of {total}', {shown: found.length, total: groups.length})}</span
                >
            </div>
            <div class="hmm-network-table-wrap" bind:this={list}>
                <table class="hmm-network-table" aria-labelledby="hmm-routing-list-title" data-testid="routing-routes">
                    <colgroup>
                        <col />
                        <col style:width="94px" />
                        <col style:width="22%" />
                        <col style:width="74px" />
                        <col style:width="66px" />
                        <col style:width="50px" />
                    </colgroup>
                    <thead>
                        <tr>
                            <th scope="col">{t('Destination')} / {t('Router')}</th>
                            <th scope="col">{t('Connection')}</th>
                            <th scope="col">{t('Next hop')}</th>
                            <th scope="col" class="hmm-network-num">RSSI</th>
                            <th scope="col" title={t('Neighbour')}>{t('Neighb.')}</th>
                            <th scope="col" title={t('Verified')}>{t('Verif.')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each found as group (group.destination)}
                            {@const id = group.destination}
                            {@const open = focused === id}
                            <tr
                                class="hmm-network-group"
                                class:hmm-network-row-focus={open}
                                class:hmm-network-row-unverified={group.unverified}
                                data-testid={`route-group-${id}`}
                                onclick={() => void choose(id)}
                                onpointerenter={(event) => {
                                    if (event.pointerType !== 'touch') {
                                        pointed = id;
                                    }
                                }}
                                onpointerleave={() => (pointed = '')}
                            >
                                <td title={`${label(id)} ${group.address}`}
                                    ><button type="button" class="hmm-network-toggle" aria-expanded={open}
                                        ><span class="hmm-network-arrow" aria-hidden="true">{open ? '▾' : '▸'}</span
                                        ><NetworkAddress
                                            name={label(id)}
                                            address={group.address}
                                            known={names.isKnown(id)}
                                        /></button
                                    ></td
                                >
                                <td>{connectionText(group.routes[0]?.connection ?? connections?.[id] ?? 'unknown')}</td>
                                <td title={sources(group)}
                                    >{group.routes.length > 0 && group.routes.every((route) => route.hop === 'none')
                                        ? t('no route')
                                        : sources(group)}</td
                                >
                                <td
                                    class="hmm-network-num"
                                    title={group.best === undefined
                                        ? undefined
                                        : t('The strongest signal: {router}', {router: label(group.best.router)})}
                                    >{group.best === undefined ? '' : `${String(group.best.rssi)} dBm`}</td
                                >
                                <td></td>
                                <td></td>
                            </tr>
                            {#if open}
                                {#each [...group.routes].sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999) || compare(a.router, b.router)) as route, index (`${route.router}|${String(index)}`)}
                                    <tr
                                        class="hmm-network-route"
                                        class:hmm-network-row-unverified={route.unverified}
                                        data-testid={`route-row-${route.router}-${id}`}
                                    >
                                        <td title={label(route.router)}>{label(route.router)}</td>
                                        <td>{connectionText(route.connection)}</td>
                                        <td title={route.hop === 'via' ? label(route.nextHop) : ''}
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
                                {/each}
                            {/if}
                        {:else}
                            <tr>
                                <td colspan="6" class="hmm-network-empty"
                                    >{groups.length === 0
                                        ? t('No routes read yet')
                                        : t('No device matches the search')}</td
                                >
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>

<ReadTablesDialog
    bind:open={askOpen}
    name={busiest?.name ?? ''}
    dutyCycle={busiest?.dutyCycle ?? 0}
    count={targets.length}
    onconfirm={() => void stores.routers.readTables(interfaceName)}
/>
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

    /* wide enough for the value and the name of a transmitter, whether there is one or not */
    .hmm-network-duty {
        display: flex;
        flex: 0 0 170px;
        flex-direction: column;
        min-height: 2.8em;
        line-height: 1.4;
        text-align: right;
        font-variant-numeric: tabular-nums;
    }

    .hmm-network-duty-high {
        color: var(--hmm-warn);
        font-weight: 600;
    }

    .hmm-network-duty-name {
        overflow: hidden;
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
        font-weight: 400;
        text-overflow: ellipsis;
        white-space: nowrap;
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

    /* every router knows nearly every other one: thin, so that the names and the chosen one stand out */
    .hmm-network-crowded {
        stroke: var(--hmm-border-strong);
        stroke-width: 0.6;
    }

    /* what the active node has nothing to do with, and where a router passes on what is for it */
    .hmm-network-behind {
        stroke: var(--hmm-border-muted);
        stroke-width: 0.5;
    }

    .hmm-network-hop {
        stroke: var(--hmm-accent);
        stroke-width: 1.25;
        stroke-dasharray: 5 4;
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

    .hmm-legend-hop {
        border-top: 1.5px dashed var(--hmm-accent);
    }

    .hmm-legend-assumed {
        border-top: 1.5px dotted var(--hmm-border-strong);
    }

    .hmm-network-list {
        display: flex;
        flex: 1 1 420px;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }

    .hmm-network-search {
        display: flex;
        gap: 8px;
        align-items: center;
    }

    .hmm-network-search .hmm-input {
        flex: 1 1 120px;
        min-width: 0;
        max-width: 320px;
    }

    .hmm-network-count {
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    /* as high as the graph beside it, and scrolling in itself */
    .hmm-network-table-wrap {
        box-sizing: border-box;
        height: max(320px, min(720px, 84vh));
        overflow: auto;
        border: 1px solid var(--hmm-border-muted);
        border-radius: var(--hmm-radius);
    }

    @media (max-width: 600px) {
        .hmm-network-table-wrap {
            height: 60vh;
        }
    }

    /* columns of a fixed width: unfolding a row moves none of them */
    .hmm-network-table {
        width: 100%;
        min-width: 600px;
        table-layout: fixed;
        border-collapse: separate;
        border-spacing: 0;
        font-size: var(--hmm-font-size-grid);
    }

    .hmm-network-table thead th {
        position: sticky;
        z-index: 1;
        top: 0;
        background: var(--hmm-bg);
    }

    .hmm-network-group {
        cursor: pointer;
    }

    .hmm-network-route td:first-child {
        padding-left: 34px;
    }

    .hmm-network-toggle {
        overflow: hidden;
        width: 100%;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        text-overflow: ellipsis;
        white-space: nowrap;
        cursor: pointer;
    }

    .hmm-network-toggle:focus-visible {
        outline: 2px solid var(--hmm-focus);
        outline-offset: -2px;
    }

    .hmm-network-arrow {
        display: inline-block;
        width: 1.2em;
    }

    .hmm-network-table th,
    .hmm-network-table td {
        padding: 3px 6px;
        border-bottom: 1px solid var(--hmm-border-muted);
        overflow: hidden;
        text-align: left;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-network-table th {
        color: var(--hmm-fg-muted);
        font-weight: 600;
    }

    .hmm-network-table .hmm-network-num {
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
