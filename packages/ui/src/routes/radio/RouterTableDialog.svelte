<script lang="ts">
    import Dialog from 'occulite-ui/components/Dialog';
    import {getStores} from '../../lib/stores/context.js';
    import type {RouterTable} from '../../lib/stores/RoutersStore.svelte.js';
    import {endedAfter} from '../../lib/util/routers.js';

    import RoutingTable from '../paramset/RoutingTable.svelte';

    interface Props {
        open?: boolean;
        /** The router's device address. */
        router: string;
        table: RouterTable | undefined;
        /** The router is being asked right now; an older table waits until it has answered. */
        reading?: boolean;
    }

    let {open = $bindable(false), router, table, reading = false}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;
    const ended = $derived(table?.error === undefined ? undefined : endedAfter(table.error));
    const name = $derived(stores.nameOf(router));
</script>

<!--
    Task 98: a router's own table from the network graph - task 26's graph and list, drawn from the
    entries the last "Read routing tables" brought, so opening it costs no second read on air. The
    routers' list opens it with a read of that one router.
-->
<Dialog
    bind:open
    title={`${t('Routing table')}: ${name === router ? router : `${name} (${router})`}`}
    width="720px"
    height="80vh"
    minWidth={320}
    movable
    testId="router-table-dialog"
>
    {#if reading}
        <p class="hmm-router-table-reading" data-testid="router-table-reading" aria-live="polite">
            {t(
                'Asking the router for its table. This can take up to two minutes; some systems end the read after 30 seconds.',
            )}
        </p>
    {:else if table?.entries}
        <RoutingTable self={router} cached={table.entries} readAt={table.readAt} />
    {:else if table?.error !== undefined}
        <p class="hmm-router-table-error" data-testid="router-table-error">
            {#if ended !== undefined}
                {t(
                    'The system ended the read after {seconds} seconds. Whether the router would still have answered is not known.',
                    {seconds: ended},
                )}
            {:else}
                {t('The router did not answer: {error}', {error: table.error})}
            {/if}
        </p>
    {/if}
</Dialog>

<style>
    .hmm-router-table-reading {
        margin: 0;
        color: var(--hmm-fg-muted);
    }

    .hmm-router-table-error {
        margin: 0;
        color: var(--hmm-error);
        overflow-wrap: anywhere;
    }
</style>
