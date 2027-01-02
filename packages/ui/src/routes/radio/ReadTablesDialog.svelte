<script lang="ts">
    import Dialog from 'occulite-ui/components/Dialog';
    import {getStores} from '../../lib/stores/context.js';

    /** Asks before the tables of all routers are read while a transmitter has used much of its duty cycle. */
    interface Props {
        open?: boolean;
        /** The transmitter and its duty cycle in percent. */
        name: string;
        dutyCycle: number;
        /** How many routers would be asked. */
        count: number;
        onconfirm: () => void;
    }

    let {open = $bindable(false), name, dutyCycle, count, onconfirm}: Props = $props();

    const t = getStores().i18n.t;

    function confirm(): void {
        open = false;
        onconfirm();
    }
</script>

<Dialog bind:open title={t('Read the routing tables now?')} width="460px" testId="read-tables-dialog">
    <p class="hmm-read-tables-question" data-testid="read-tables-text">
        {t('The duty cycle of {name} is at {value} %.', {name, value: dutyCycle})}
    </p>
    <p>
        {t(
            'Reading asks {count} routers over the air and uses more of it. At 100 % the system cannot send anything until the value has gone down again.',
            {count},
        )}
    </p>

    {#snippet buttons()}
        <button type="button" class="hmm-button" data-testid="read-tables-cancel" onclick={() => (open = false)}
            >{t('Cancel')}</button
        >
        <button type="button" class="hmm-button" data-testid="read-tables-confirm" onclick={confirm}
            >{t('Read anyway')}</button
        >
    {/snippet}
</Dialog>

<style>
    p {
        margin: 0 0 6px;
    }

    .hmm-read-tables-question {
        font-weight: 600;
    }
</style>
