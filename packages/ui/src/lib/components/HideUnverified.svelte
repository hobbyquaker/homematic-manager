<script lang="ts">
    import {getStores} from '../stores/context.js';

    /** The switch over every list and graph of routing tables; grey where there is nothing to hide. */
    interface Props {
        count: number;
        testId: string;
    }

    let {count, testId}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;
</script>

<label
    class="hmm-hide-unverified"
    class:hmm-hide-unverified-off={count === 0}
    title={t('Entries whose details the router marks as not verified (OM_VALID), and entries without a route.')}
>
    <input type="checkbox" bind:checked={stores.routers.hideUnverified} disabled={count === 0} data-testid={testId} />
    <span>{t('Hide unverified entries ({count})', {count})}</span>
</label>

<style>
    .hmm-hide-unverified {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
    }

    .hmm-hide-unverified-off {
        color: var(--hmm-fg-muted);
        cursor: default;
    }
</style>
