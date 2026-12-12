<script lang="ts">
    import {eventDeviceAddress, type EventFilter} from '@homematic-manager/core';

    import DataTable from 'occulite-ui/components/DataTable';
    import ToolbarButton from 'occulite-ui/components/ToolbarButton';
    import type {DataTableColumn} from 'occulite-ui/table';
    import {getStores} from '../lib/stores/context.js';
    import type {IndexedEvent} from '../lib/stores/EventsStore.svelte.js';
    import {formatRpcValue, formatTime} from '../lib/util/format.js';

    /** The column of the hide button: one 18px button and the cell's padding. */
    const HIDE_COLUMN_WIDTH = 34;

    const stores = getStores();
    const t = stores.i18n.t;

    let selected = $state<string[]>([]);
    /**
     * The fields of the table's filter row (#173 follow-up): ADDRESS and PARAM are core's filter, with the
     * comma-separated terms and the leading `!`; the other columns keep the table's plain "contains".
     */
    let columnFilters = $state<Record<string, string>>({});
    const addressFilter = $derived(columnFilters['address'] ?? '');
    const datapointFilter = $derived(columnFilters['datapoint'] ?? '');
    /** The page, to give the two fields of the filter row their hint. */
    let pageElement = $state<HTMLDivElement | undefined>(undefined);
    let paused = $state(false);
    /** The rows as they were when the pause started, so a busy CCU stops scrolling them away. */
    let frozen = $state<IndexedEvent[]>([]);

    const interfaceName = $derived(stores.app.selectedInterface);

    /** #173: the devices hidden with the row action, per connection profile in this browser. */
    const hidden = $derived(stores.eventsHidden.list());

    /**
     * The filter is core's, so "which events match" is the same rule everywhere. ADDRESS and PARAM are
     * the fields of the table's own filter row (until 3.11 two more boxes in the toolbar did the same, and
     * the two pairs with the same names confused, #173); they take several terms separated by commas, and
     * a leading `!` hides what matches. The counter column is issue #129.
     */
    const filter = $derived<EventFilter>({
        interfaceName,
        ...(addressFilter.trim() === '' ? {} : {address: addressFilter.trim()}),
        ...(datapointFilter.trim() === '' ? {} : {datapoint: datapointFilter.trim()}),
        ...(hidden.length === 0 ? {} : {hiddenDevices: hidden}),
    });

    const live = $derived(stores.events.filtered(filter));
    const events = $derived(paused ? frozen : live);
    /** #129 counts what is shown (#173): a hidden device or a filtered-out datapoint is not counted. */
    const counts = $derived.by(() => {
        const result: Record<string, number> = {};
        for (const event of events) {
            if (event.address !== undefined) {
                result[event.address] = (result[event.address] ?? 0) + 1;
            }
        }
        return result;
    });
    const filterHint = $derived(
        t('Several terms separated by commas; a leading ! hides what matches (!OEQ123,!OEQ456)'),
    );

    const columns = $derived<DataTableColumn<IndexedEvent>[]>([
        {key: 'timestamp', label: t('Timestamp'), width: 110, value: (event) => formatTime(event.timestamp)},
        {key: 'method', label: t('Method'), width: 110},
        {
            key: 'name',
            label: t('Name'),
            width: 200,
            // Task 47: the copy button; an event without an address has nothing to copy and no button
            copy: 'name',
            value: (event) => (event.address === undefined ? '' : stores.nameOf(event.address)),
        },
        // The rows come filtered by core's rule above; the table's own "contains" on these two fields
        // has to let them through, so the text it compares is the needle itself.
        {key: 'address', label: 'ADDRESS', width: 150, mono: true, copy: 'address', filterValue: () => addressFilter},
        {key: 'datapoint', label: 'PARAM', width: 180, filterValue: () => datapointFilter},
        {key: 'value', label: 'VALUE', width: 140, value: (event) => formatRpcValue(event.value ?? event.payload)},
        {
            key: 'count',
            label: t('Events per device'),
            width: 120,
            align: 'right',
            filterable: false,
            // #129: how often this address has spoken since the buffer was cleared - the column
            // that makes a chattering device visible without exporting the log - among the shown events.
            value: (event) => (event.address === undefined ? '' : (counts[event.address] ?? 0)),
        },
        {
            key: 'hide',
            label: '',
            width: HIDE_COLUMN_WIDTH,
            minWidth: HIDE_COLUMN_WIDTH,
            fixed: true,
            keepMinWidth: true,
            sortable: false,
            filterable: false,
            value: () => '',
        },
    ]);

    /** The kit's filter field has no hint of its own; the two that take the syntax say it. */
    $effect(() => {
        const hint = filterHint;
        void columns;
        for (const key of ['address', 'datapoint']) {
            const field = pageElement?.querySelector<HTMLInputElement>(`input[data-filter-key="${key}"]`);
            if (field) {
                field.title = hint;
                field.dataset['testid'] = key === 'address' ? 'events-filter-address' : 'events-filter-datapoint';
            }
        }
    });

    function togglePause(): void {
        frozen = paused ? [] : [...live];
        paused = !paused;
    }

    /**
     * Hides the device of a row; a paused list drops its rows too, so the click shows at once.
     * Showing one again brings its events back only on the live list: the frozen one is a snapshot.
     */
    function hideDevice(address: string): void {
        stores.eventsHidden.hide(address);
        if (paused) {
            const device = eventDeviceAddress(address).toLowerCase();
            frozen = frozen.filter(
                (event) => event.address === undefined || eventDeviceAddress(event.address).toLowerCase() !== device,
            );
        }
    }
</script>

<div class="hmm-page" bind:this={pageElement}>
    {#if hidden.length > 0}
        <!-- #173: the hidden devices, each a chip that shows it again; the strip wraps, so the table moves only when a chip comes or goes, never on an event -->
        <div class="hmm-events-hidden" role="group" aria-label={t('Hidden devices')} data-testid="events-hidden">
            <span class="hmm-events-hidden-label">{t('Hidden devices')}:</span>
            {#each hidden as address (address)}
                {@const name = stores.nameOf(address)}
                <button
                    type="button"
                    class="hmm-events-chip"
                    title={t('Show {address} again', {address})}
                    aria-label={t('Show {address} again', {address})}
                    data-testid={`events-hidden-${address}`}
                    onclick={() => stores.eventsHidden.show(address)}
                    ><span class="hmm-events-chip-text"
                        >{name !== '' && name !== address ? `${name} (${address})` : address}</span
                    > ✕</button
                >
            {/each}
            {#if hidden.length > 1}
                <button
                    type="button"
                    class="hmm-events-chip hmm-events-chip-all"
                    data-testid="events-hidden-clear"
                    onclick={() => stores.eventsHidden.clear()}>{t('Show all again')}</button
                >
            {/if}
        </div>
    {/if}
    <div class="hmm-page-grid">
        <DataTable
            rows={events}
            scope={interfaceName}
            {columns}
            getId={(event) => String(event.seq)}
            bind:selected
            bind:columnFilters
            caption={t('Events')}
            filterLabel={t('Filter')}
            emptyText={t('No data')}
            toolbarLabel={t('Events')}
            countText={t('{count} events', {}, events.length)}
            tableId="events"
            testId="events-table"
        >
            {#snippet toolbar()}
                <ToolbarButton
                    title={t('Pause')}
                    icon="⏸"
                    pressed={paused}
                    testId="events-pause"
                    onclick={() => togglePause()}
                />
                <ToolbarButton
                    title={t('Clear')}
                    icon="⌫"
                    testId="events-clear"
                    onclick={() => void stores.events.clear()}
                />
            {/snippet}

            {#snippet cell(row, column)}
                {#if column.key === 'hide'}
                    {#if row.address !== undefined}
                        <button
                            type="button"
                            class="hmm-inline-button hmm-events-hide"
                            title={t('Hide this device')}
                            aria-label={t('Hide this device')}
                            data-testid={`events-hide-${row.seq}`}
                            onclick={(event) => {
                                event.stopPropagation();
                                if (row.address !== undefined) {
                                    hideDevice(row.address);
                                }
                            }}>⊘</button
                        >
                    {/if}
                {:else}
                    {column.value
                        ? (column.value(row) ?? '')
                        : ((row as unknown as Record<string, string>)[column.key] ?? '')}
                {/if}
            {/snippet}

            {#snippet status()}
                {#if paused}<span data-testid="events-paused">{t('Pause')}</span>{/if}
            {/snippet}
        </DataTable>
    </div>
</div>

<style>
    .hmm-page {
        display: flex;
        flex-direction: column;
        gap: 6px;
        height: 100%;
        min-height: 0;
    }

    .hmm-page-grid {
        flex: 1 1 auto;
        min-height: 0;
    }

    .hmm-events-hidden {
        display: flex;
        flex: 0 0 auto;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        padding: 0 2px;
    }

    .hmm-events-hidden-label {
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    /* The chip of LinksPage's hand-over filter: a click on it undoes it. */
    .hmm-events-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        max-width: 320px;
        border: 1px solid var(--hmm-border);
        border-radius: var(--hmm-radius);
        background: var(--hmm-accent-bg);
        color: var(--hmm-fg);
        font: inherit;
        font-size: var(--hmm-font-size-small);
        line-height: 1;
        padding: 2px 6px;
        cursor: pointer;
    }

    .hmm-events-chip-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-events-chip-all {
        background: var(--hmm-control-bg);
        color: var(--hmm-fg-muted);
    }

    /* The row action, styled like the suppress button of the service messages. */
    .hmm-inline-button {
        height: 18px;
        min-width: 18px;
        padding: 0 3px;
        border: 1px solid var(--hmm-border);
        border-radius: var(--hmm-radius);
        background: var(--hmm-control-bg);
        color: var(--hmm-fg-muted);
        cursor: pointer;
        font-size: var(--hmm-font-size-small);
        line-height: 1;
        vertical-align: middle;
    }

    .hmm-inline-button:hover {
        background: var(--hmm-control-bg-hover);
        color: var(--hmm-fg);
    }
</style>
