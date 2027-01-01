<script lang="ts">
    /** One address in the "All MASTER" dialog: its head (ADDRESS, TYPE, name) and its MASTER paramset. */
    import type {ParamsetValue, WriteResult} from '@homematic-manager/core';

    import {getStores} from '../../lib/stores/context.js';
    import {offersAutoCalibration} from '../../lib/util/blindAutoCalibration.js';
    import {FOLD_ABOVE, needsOwnDialog, type Edits, type MasterSection} from './allMaster.js';
    import ParamsetBody from './ParamsetBody.svelte';
    import {createParamsetView} from './paramsetView.svelte.js';

    /** What the dialog has to know of a section. */
    export interface SectionState {
        /** The simple view is computed. */
        readonly ready: boolean;
        /** The simple view has nothing to set. */
        readonly empty: boolean;
        readonly warnings: readonly string[];
        /** A rule of the metadata hides a parameter at the current values. */
        readonly hidden: boolean;
    }

    interface Props {
        interfaceName: string;
        section: MasterSection;
        edited: Edits;
        expertView: boolean;
        showHidden: boolean;
        /** The channel whose values "Like channel n" takes over. */
        twin?: MasterSection | undefined;
        /** What the last write did here; gone with the next change. */
        result?: WriteResult | undefined;
        onchange: (address: string, values: Readonly<Record<string, ParamsetValue>>) => void;
        oncopy: (from: MasterSection, to: MasterSection) => void;
        onstate: (address: string, state: SectionState) => void;
        /** Opens the address's own MASTER dialog. */
        onown: (address: string) => void;
        onretry: (address: string) => void;
        /** Where the head sticks while its section is scrolled, in px from the scroller's top. */
        headTop?: number;
    }

    const {
        interfaceName,
        section,
        edited,
        expertView,
        showHidden,
        twin = undefined,
        result = undefined,
        onchange,
        oncopy,
        onstate,
        onown,
        onretry,
        headTop = 0,
    }: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    const form = createParamsetView({
        get active() {
            return section.error === undefined;
        },
        get interfaceName() {
            return interfaceName;
        },
        get address() {
            return section.address;
        },
        paramset: 'MASTER',
        get description() {
            return section.description;
        },
        get original() {
            return section.values;
        },
        get edited() {
            return edited;
        },
        get paramsetId() {
            return section.paramsetId;
        },
        get formId() {
            return section.formId;
        },
        get expertView() {
            return expertView;
        },
        get showHidden() {
            return showHidden;
        },
        showCovered: false,
        get modePeers() {
            return section.modePeers;
        },
    });

    const count = $derived(Object.keys(section.description).length);
    /** The user's choice; until there is one, only a long raw list is folded. */
    let choice = $state<boolean | undefined>(undefined);
    const folded = $derived(choice ?? (expertView && count > FOLD_ABOVE));

    const inlineEditors = $derived(form.shownEditors.filter((editor) => !needsOwnDialog(editor)));
    const HEADINGS: Readonly<Record<string, string>> = {
        'week-profile': 'Week programme',
        'switch-week-profile': 'Switching programme',
        'blind-calibration': 'Blind calibration',
    };
    /** What this dialog does not draw: the address's own dialog has it. */
    const elsewhere = $derived([
        ...form.shownEditors.filter(needsOwnDialog).map((editor) => t(HEADINGS[editor.kind] ?? editor.kind)),
        ...(!expertView && offersAutoCalibration(section.description, form.merged(), section.valuesDescription)
            ? [t('Automatic calibration')]
            : []),
        ...(form.view?.internalKey ? [t('Internal key')] : []),
        ...(section.suppressible ? [t('Service message suppression')] : []),
    ]);

    const empty = $derived(form.easy && form.simpleView?.empty !== undefined);
    /** Nothing to draw in the simple view although the address has parameters. */
    const expertOnly = $derived(empty && form.shownEditors.length === 0 && form.textFields.length === 0);

    $effect(() => {
        onstate(section.address, {
            ready: section.error !== undefined || !form.simpleMode || form.simpleView !== undefined,
            empty: section.error === undefined && expertOnly,
            warnings: form.warnings,
            hidden: form.fields.some((field) => !field.visible),
        });
    });

    const changes = $derived(Object.keys(edited).length);
    const badge = $derived.by((): {state: string; text: string; title: string} => {
        if (result && !result.ok) {
            const reason = result.faultString ?? result.problems.map((problem) => problem.message).join('; ');
            return {state: 'failed', text: t('not written'), title: reason};
        }
        if (changes > 0) {
            return {
                state: 'changed',
                text: t('{count} changed', {}, changes),
                title: Object.keys(edited).sort().join(', '),
            };
        }
        return result ? {state: 'written', text: t('written'), title: ''} : {state: 'none', text: '', title: ''};
    });
</script>

<section class="hmm-all-master-section" data-testid={`all-master-section-${section.address}`}>
    <div class="hmm-all-master-head" style:top={`${String(headTop)}px`}>
        <button
            type="button"
            class="hmm-all-master-fold"
            aria-expanded={!folded}
            data-testid={`all-master-fold-${section.address}`}
            onclick={() => (choice = !folded)}
        >
            <span class="hmm-all-master-arrow" aria-hidden="true">{folded ? '▸' : '▾'}</span>
            <span class="hmm-mono">{section.address}</span>
            <span class="hmm-all-master-type">{section.type}</span>
            <span class="hmm-all-master-name">{stores.nameOf(section.address)}</span>
        </button>
        <!-- always there and always one width, so nothing beside it moves when its text comes and goes -->
        <span
            class="hmm-all-master-badge"
            data-state={badge.state}
            data-testid={`all-master-badge-${section.address}`}
            title={badge.title === '' ? undefined : badge.title}>{badge.text}</span
        >
        {#if twin}
            <button
                type="button"
                class="hmm-button"
                data-testid={`all-master-like-${section.address}`}
                title={t('Takes over the values of {address}; nothing is written before the preview', {
                    address: twin.address,
                })}
                onclick={() => oncopy(twin, section)}>{t('Like channel {n}', {n: twin.channel})}</button
            >
        {/if}
    </div>

    {#if !folded}
        <div class="hmm-all-master-body">
            {#if section.error !== undefined}
                <p class="hmm-all-master-error" role="alert" data-testid={`all-master-error-${section.address}`}>
                    {t('The MASTER paramset could not be read: {error}', {error: section.error})}
                    <button
                        type="button"
                        class="hmm-button"
                        data-testid={`all-master-retry-${section.address}`}
                        onclick={() => onretry(section.address)}>{t('Read again')}</button
                    >
                </p>
            {:else}
                {#if expertOnly}
                    <p class="hmm-all-master-note" data-testid={`all-master-expert-only-${section.address}`}>
                        {t('{count} parameters, in the expert view only', {}, count)}
                    </p>
                {:else}
                    <ParamsetBody
                        {form}
                        original={section.values}
                        {edited}
                        {expertView}
                        editors={inlineEditors}
                        markChanged
                        idPrefix={`all-master-${section.address.replace(':', '-')}`}
                        onchange={(values) => onchange(section.address, values)}
                    />
                {/if}
                {#if elsewhere.length > 0}
                    <p class="hmm-all-master-note" data-testid={`all-master-elsewhere-${section.address}`}>
                        {t('In the dialog of this address:')}
                        {elsewhere.join(', ')}
                        <button
                            type="button"
                            class="hmm-button"
                            data-testid={`all-master-own-${section.address}`}
                            onclick={() => onown(section.address)}>MASTER {section.address}</button
                        >
                    </p>
                {/if}
                <!-- below the parameters: a warning that comes with a change does not move the control just used -->
                {#if form.warnings.length > 0}
                    <ul class="hmm-all-master-warnings" data-testid={`all-master-warnings-${section.address}`}>
                        {#each form.warnings as warning (warning)}
                            <li>{warning}</li>
                        {/each}
                    </ul>
                {/if}
            {/if}
        </div>
    {/if}
</section>

<style>
    .hmm-all-master-section {
        border: 1px solid var(--hmm-border);
        border-radius: var(--hmm-radius);
        margin-top: 8px;
        min-width: 0;
    }

    /* it stays in view while its section is scrolled, so it is always clear whose parameters these are */
    .hmm-all-master-head {
        position: sticky;
        z-index: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
        padding: 4px 8px;
        background: var(--hmm-header-solid);
        border-radius: var(--hmm-radius);
    }

    .hmm-all-master-fold {
        display: flex;
        flex: 1 1 260px;
        align-items: baseline;
        gap: 8px;
        min-width: 0;
        padding: 2px 0;
        border: 0;
        background: none;
        color: var(--hmm-fg);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }

    .hmm-all-master-arrow {
        flex: 0 0 1em;
    }

    .hmm-all-master-type {
        color: var(--hmm-fg-muted);
    }

    .hmm-all-master-type,
    .hmm-all-master-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-all-master-name {
        font-weight: bold;
    }

    .hmm-all-master-badge {
        box-sizing: border-box;
        flex: 0 0 120px;
        height: 20px;
        padding: 0 8px;
        overflow: hidden;
        border: 1px solid transparent;
        border-radius: 999px;
        font-size: var(--hmm-font-size-small);
        line-height: 18px;
        text-align: center;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-all-master-badge[data-state='changed'] {
        border-color: var(--hmm-accent);
    }

    .hmm-all-master-badge[data-state='written'] {
        border-color: var(--hmm-ok);
        color: var(--hmm-ok);
    }

    .hmm-all-master-badge[data-state='failed'] {
        border-color: var(--hmm-error);
        color: var(--hmm-error);
    }

    .hmm-all-master-body {
        padding: 6px 8px;
    }

    .hmm-all-master-note {
        margin: 4px 0;
        color: var(--hmm-fg-muted);
    }

    .hmm-all-master-error {
        margin: 4px 0;
        color: var(--hmm-error);
    }

    .hmm-all-master-warnings {
        margin: 6px 0;
        padding-left: 18px;
        color: var(--hmm-warn);
    }
</style>
