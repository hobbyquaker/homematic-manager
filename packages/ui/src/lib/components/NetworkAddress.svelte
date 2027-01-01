<script lang="ts">
    import {getStores} from '../stores/context.js';

    /** A device of a routing table: its name, and the address the table has for it behind that. */
    interface Props {
        name: string;
        /** As the table writes it, `''` for a link that is not from a table. */
        address?: string;
        /** The system has a device of this address. */
        known: boolean;
    }

    let {name, address = '', known}: Props = $props();

    const t = getStores().i18n.t;
</script>

<span class:hmm-network-unknown={!known}>{known || address === '' ? name : address}</span>
{#if !known}
    <span class="hmm-network-address">{t('not in the device list')}</span>
{:else if address !== '' && address !== name}
    <span class="hmm-network-address">{address}</span>
{/if}

<style>
    .hmm-network-address {
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-network-unknown {
        font-family: var(--hmm-font-mono);
    }

    /* a phone has no room for both side by side */
    @media (max-width: 600px) {
        .hmm-network-address {
            display: block;
        }
    }
</style>
