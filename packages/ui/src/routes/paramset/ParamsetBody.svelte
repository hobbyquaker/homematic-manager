<script lang="ts">
    /**
     * One address's paramset as it is edited: the device editors, the simple view or the raw rows. The dialog of one
     * address and the one of a whole device (`AllMasterDialog`) draw it; the values, the edits and the write are theirs.
     */
    import type {DeviceEditorSpec, ParamsetValue, ValueState} from '@homematic-manager/core';
    import DeviceEditors from 'homematic-device-config/svelte/editors/DeviceEditors';
    import ParameterForm from 'homematic-device-config/svelte/ParameterForm';
    import type {Snippet} from 'svelte';

    import {getStores} from '../../lib/stores/context.js';
    import type {FormField} from '../../lib/util/paramsetForm.js';
    import ParameterRow from './ParameterRow.svelte';
    import type {ParamsetView} from './paramsetView.svelte.js';

    /** What a raw row carries beyond its value: the time and the button of VALUES, the suppression of channel 0. */
    interface RowExtras {
        valueState?: ValueState | undefined;
        onset?: (() => void) | undefined;
        suppressed?: boolean | undefined;
        onsuppress?: ((value: boolean) => void) | undefined;
        suppressLabel?: string;
        suppressTitle?: string;
        suppressChanged?: boolean;
    }

    interface Props {
        form: ParamsetView;
        original: Readonly<Record<string, unknown>>;
        edited: Readonly<Record<string, unknown>>;
        expertView: boolean;
        /** Several parameters at once; one row's change is a map of one. */
        onchange: (values: Readonly<Record<string, ParamsetValue>>) => void;
        /** The editors to draw; every one of the form by default. */
        editors?: readonly DeviceEditorSpec[];
        /** VALUES: an editor sends one datapoint. */
        onset?: ((param: string, value: ParamsetValue) => void) | undefined;
        extras?: ((field: FormField) => RowExtras) | undefined;
        /** Between the editors and the parameters. */
        middle?: Snippet | undefined;
        /** More rows at the end of the parameter table. */
        rows?: Snippet | undefined;
        /** Unique on the page: two addresses' forms stand in one dialog. */
        idPrefix?: string;
        /** Mark the changed parameters in the simple view too, not only in the raw rows. */
        markChanged?: boolean;
        /** The rows are in the page but not shown (the routing table has a picture of its own). */
        hideRows?: boolean;
    }

    const {
        form,
        original,
        edited,
        expertView,
        onchange,
        editors = form.shownEditors,
        onset = undefined,
        extras = undefined,
        middle = undefined,
        rows = undefined,
        idPrefix = 'paramset',
        markChanged = false,
        hideRows = false,
    }: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    function isChanged(field: FormField): boolean {
        return Object.prototype.hasOwnProperty.call(edited, field.name);
    }

    function valueOf(field: FormField): unknown {
        return isChanged(field) ? edited[field.name] : (original[field.name] ?? field.description.DEFAULT);
    }

    function labelOf(field: FormField): string {
        return stores.meta.parameterLabel(field.name, form.channelType);
    }

    /** The CCU's help texts carry a little markup; the dialog shows them as plain text. */
    function helpOf(field: FormField): string | undefined {
        const help = stores.meta.parameterHelp(field.name, form.channelType);
        return help === undefined
            ? undefined
            : help
                  .replace(/<[^>]*>/g, ' ')
                  .replace(/\s+/g, ' ')
                  .trim();
    }
</script>

{#if editors.length > 0}
    <!-- the ids and raw values beside the words, as everywhere in this tool -->
    <DeviceEditors
        specs={editors}
        values={form.merged()}
        editorContext={form.editorContext}
        expert
        {onchange}
        {onset}
        idPrefix={`${idPrefix}-editor`}
    />
{/if}
{@render middle?.()}
{#if expertView && form.easyParams.size > 0}
    <p class="hmm-paramset-legend" data-testid="paramset-easy-legend">
        <span class="hmm-paramset-easy-swatch" aria-hidden="true"></span>{t(
            'Marked: the parameters the easy mode of this channel shows',
        )}
    </p>
{/if}
<div class="hmm-paramset-list hmm-param-table" class:hmm-paramset-raw={hideRows}>
    {#if form.easy}
        <div
            class="hmm-paramset-simple hmm-param-table-wide"
            data-testid="paramset-easy-form"
            data-source={form.simpleView?.source ?? 'loading'}
        >
            {#if form.simpleView && form.easyForm}
                {@const easyForm = form.easyForm}
                <ParameterForm
                    groups={easyForm.groups}
                    empty={form.shownEditors.length > 0 ? undefined : form.simpleView.empty}
                    description={easyForm.description}
                    values={easyForm.values}
                    onchange={(writes) => onchange(easyForm.stored(writes))}
                    idPrefix={`${idPrefix}-easy`}
                    showIds
                    changed={markChanged ? Object.keys(edited) : undefined}
                />
            {/if}
        </div>
    {/if}
    {#each form.textFields as field (field.name)}
        <ParameterRow
            {field}
            value={valueOf(field)}
            label={labelOf(field)}
            help={helpOf(field)}
            changed={isChanged(field)}
            valueLabel={(entry) => stores.meta.valueLabel(field.name, entry, form.channelType)}
            presetLabel={(key) => stores.meta.uiLabel(key)}
            onchange={(value) => onchange({[field.name]: value})}
        />
    {/each}
    {#each form.easy ? [] : form.shownFields as field (field.name)}
        <div
            class="hmm-paramset-easy-mark hmm-param-table-span"
            class:hmm-paramset-easy-marked={form.easyParams.has(field.name)}
        >
            <ParameterRow
                {field}
                value={valueOf(field)}
                label={labelOf(field)}
                help={helpOf(field)}
                changed={isChanged(field)}
                valueLabel={(entry) => stores.meta.valueLabel(field.name, entry, form.channelType)}
                presetLabel={(key) => stores.meta.uiLabel(key)}
                onchange={(value) => onchange({[field.name]: value})}
                {...extras?.(field) ?? {}}
            />
        </div>
    {/each}
    {@render rows?.()}
</div>

<style>
    /* Task 135: the simple view's form across the parameter table */
    .hmm-paramset-simple {
        padding: 6px 0;
        /* the label column of the parameter table; the form's own 14rem leaves no room for the control on a phone */
        --hmm-form-label-width: min(240px, 40%);
    }

    /* Task 63: in the expert view, the rows the easy mode shows - as in the link dialog */
    .hmm-paramset-easy-marked {
        background: var(--hmm-bg-sunken);
        box-shadow: inset 3px 0 0 var(--hmm-accent);
    }

    .hmm-paramset-legend {
        margin: 4px 0;
        font-size: var(--hmm-font-size-small);
        color: var(--hmm-fg-muted);
    }

    .hmm-paramset-easy-swatch {
        display: inline-block;
        width: 12px;
        height: 12px;
        margin-right: 6px;
        vertical-align: -1px;
        background: var(--hmm-bg-sunken);
        box-shadow: inset 3px 0 0 var(--hmm-accent);
        border: 1px solid var(--hmm-border-muted);
    }

    /* Task 67: no scroller of its own - the rows make it as tall as it is and the dialog's body
       scrolls. `clip` rather than `hidden` sideways, because `hidden` would turn the other axis
       into `auto` and bring the second scrollbar back. */
    .hmm-paramset-list {
        flex: 0 0 auto;
        overflow-x: clip;
        overflow-y: visible;
    }

    /* task 26: under the routing graph the raw numbered rows stay reachable, but folded away */
    .hmm-paramset-raw {
        display: none;
    }
</style>
