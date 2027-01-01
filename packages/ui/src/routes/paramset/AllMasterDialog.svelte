<script lang="ts">
    /**
     * "All MASTER": the MASTER paramsets of a device and all its channels in one dialog, one section per address, with
     * one preview and one write (D-60). The dialog of one address (`ParamsetDialog`) stays beside it; both draw the same
     * form. What goes out is one `putParamset` per changed address with its changed parameters only, one after another;
     * one that fails keeps its changes and does not stop the others.
     */
    import type {DeviceDescription, ParamsetDescription, ParamsetValue, WriteResult} from '@homematic-manager/core';
    import {asStringList} from '@homematic-manager/core';
    import Dialog from 'occulite-ui/components/Dialog';
    import {untrack} from 'svelte';

    import {getStores} from '../../lib/stores/context.js';
    import {isHmipInterface} from '../../lib/stores/suppression.js';
    import {AUTO_DETECT_PARAM} from '../../lib/util/blindAutoCalibration.js';
    import {modeParameters} from '../../lib/util/channelModeLinks.js';
    import {
        buildMasterPreview,
        readBack as computeReadBack,
        serviceMessageParameters,
        type MasterPreview,
        type ReadBackEntry,
    } from '../../lib/util/paramsetForm.js';
    import {
        likeChannel,
        masterTwins,
        without,
        withoutSent,
        withValues,
        type Edits,
        type MasterSection,
    } from './allMaster.js';
    import AllMasterSection, {type SectionState} from './AllMasterSection.svelte';
    import ParamsetDialog from './ParamsetDialog.svelte';
    import WritePreviewDialog from './WritePreviewDialog.svelte';

    interface Props {
        open?: boolean;
        interfaceName?: string;
        /** The device. */
        address?: string;
    }

    let {open = $bindable(false), interfaceName = '', address = ''}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;
    const NO_EDITS: Edits = {};

    let sections = $state.raw<readonly MasterSection[]>([]);
    /** By address; raw, so a change of one address leaves the others' objects - and their forms - alone. */
    let edits = $state.raw<Readonly<Record<string, Edits>>>({});
    let results = $state.raw<Readonly<Record<string, WriteResult>>>({});
    let states = $state.raw<Readonly<Record<string, SectionState>>>({});
    let reading = $state<{done: number; total: number} | undefined>(undefined);
    let writing = $state<{done: number; total: number} | undefined>(undefined);
    let expertView = $state(false);
    let showHidden = $state(false);
    /** True until the dialog has decided, or the user has, which view it opens in (as in the dialog of one address). */
    let openingView = $state(false);
    let previewOpen = $state(false);
    let preview = $state.raw<MasterPreview | undefined>(undefined);
    let lastResults = $state.raw<readonly WriteResult[]>([]);
    let readBack = $state.raw<readonly ReadBackEntry[]>([]);
    /** The options' height (two lines on a phone): the head of the section on screen stays right below them. */
    let topHeight = $state(0);
    let ownOpen = $state(false);
    let ownAddress = $state('');
    /** What the dialog was opened on; an answer for an earlier opening is dropped. */
    let session = 0;

    const index = $derived(stores.devices.index(interfaceName));
    const title = $derived(`${t('All MASTER')} — ${stores.nameOf(address)} (${address})`);
    const hmip = $derived(isHmipInterface(interfaceName, stores.interfaces.typeOf(interfaceName)));
    const twins = $derived(masterTwins(sections, index));

    /**
     * One address. Everything its form and its warnings need is read before the section shows, so nothing in it changes
     * by itself afterwards, and a mode cannot be changed before its links are known. `undefined`: nothing to set.
     */
    async function readSection(row: DeviceDescription): Promise<MasterSection | undefined> {
        const name = interfaceName;
        const colon = row.ADDRESS.indexOf(':');
        const base = {
            address: row.ADDRESS,
            type: row.TYPE,
            channel: colon < 0 ? -1 : Number(row.ADDRESS.slice(colon + 1)),
            description: {},
            values: {},
            paramsetId: '',
            formId: '',
            modePeers: [],
            suppressible: false,
            valuesDescription: undefined,
        };
        const loaded = await stores.paramsets.openQuietly(name, row.ADDRESS, 'MASTER');
        if ('error' in loaded) {
            return {...base, error: loaded.error};
        }
        const {description, values} = loaded;
        if (Object.keys(description).length === 0) {
            return undefined;
        }
        const paramsetId = await stores.paramsets.paramsetId(name, row.ADDRESS);
        const formId = await stores.meta.masterFormId(paramsetId);
        const modePeers =
            modeParameters(description).length === 0
                ? []
                : await stores.transport.request('links.peers', name, row.ADDRESS).catch(() => [] as string[]);
        const maintenance = hmip && base.channel === 0;
        let valuesDescription: ParamsetDescription | undefined;
        if (maintenance || description[AUTO_DETECT_PARAM] !== undefined) {
            const found = await stores.paramsets.openQuietly(name, row.ADDRESS, 'VALUES');
            valuesDescription = 'error' in found ? undefined : found.description;
        }
        const suppressible =
            maintenance &&
            valuesDescription !== undefined &&
            serviceMessageParameters(valuesDescription).length > 0 &&
            (await stores.paramsets.suppressedServiceMessages(name, row.ADDRESS)) !== undefined;
        return {...base, description, values, paramsetId, formId, modePeers, suppressible, valuesDescription};
    }

    /** The device, then its channels, one after another: a CCU has one radio, and its interface one queue. */
    async function load(): Promise<void> {
        const token = (session += 1);
        const device = index?.get(address);
        const rows = [...(device ? [device] : []), ...stores.devices.channels(interfaceName, address)].filter(
            (row) => asStringList(row.PARAMSETS)?.includes('MASTER') === true,
        );
        sections = [];
        edits = {};
        results = {};
        states = {};
        expertView = false;
        showHidden = false;
        openingView = true;
        writing = undefined;
        preview = undefined;
        reading = {done: 0, total: rows.length};
        for (const [done, row] of rows.entries()) {
            reading = {done, total: rows.length};
            const section = await readSection(row);
            if (token !== session) {
                return;
            }
            if (section) {
                sections = [...sections, section];
            }
        }
        reading = undefined;
    }

    $effect(() => {
        if (open && interfaceName !== '' && address !== '') {
            untrack(() => void load());
            return () => {
                session += 1;
            };
        }
        return undefined;
    });

    /** One address again: after its own dialog was open, or after a failed read. The user's changes stay. */
    async function reread(which: string): Promise<void> {
        const token = session;
        const row = index?.get(which);
        const section = row ? await readSection(row) : undefined;
        if (token !== session || !section) {
            return;
        }
        // a read that fails now must not take away what is shown, and the changes with it
        if (section.error !== undefined && sections.some((entry) => entry.address === which && !entry.error)) {
            return;
        }
        sections = sections.map((entry) => (entry.address === which ? section : entry));
        setEdits(which, withValues({}, section.values, edits[which] ?? NO_EDITS));
    }

    /**
     * A device none of whose addresses has anything in the simple view opens in the expert view, as the dialog of one
     * address does - decided once, when everything is read, and not after the user has chosen.
     */
    $effect(() => {
        if (!openingView || reading !== undefined || sections.length === 0) {
            return;
        }
        const known = sections.map((section) => states[section.address]);
        if (known.some((state) => state?.ready !== true)) {
            return;
        }
        openingView = false;
        if (known.every((state) => state?.empty === true)) {
            expertView = true;
        }
    });

    function setEdits(which: string, next: Edits): void {
        edits = Object.keys(next).length === 0 ? without(edits, which) : {...edits, [which]: next};
    }

    /** A change, and with it what the last write said of this address is history. */
    function forgetResult(which: string): void {
        results = without(results, which);
    }

    function change(which: string, values: Readonly<Record<string, ParamsetValue>>): void {
        const section = sections.find((entry) => entry.address === which);
        if (section) {
            setEdits(which, withValues(edits[which] ?? NO_EDITS, section.values, values));
            forgetResult(which);
        }
    }

    function copy(from: MasterSection, to: MasterSection): void {
        setEdits(to.address, likeChannel(from, edits[from.address] ?? NO_EDITS, to));
        forgetResult(to.address);
    }

    function discard(): void {
        edits = {};
        results = {};
    }

    function report(which: string, state: SectionState): void {
        untrack(() => {
            states = {...states, [which]: state};
        });
    }

    const changedSections = $derived(sections.filter((section) => edits[section.address] !== undefined));
    const changeCount = $derived(Object.values(edits).reduce((sum, entry) => sum + Object.keys(entry).length, 0));
    const warnings = $derived(
        changedSections.flatMap((section) =>
            (states[section.address]?.warnings ?? []).map((warning) => `${section.address} ${warning}`),
        ),
    );
    const failed = $derived(Object.values(results).filter((result) => !result.ok));
    const status = $derived.by((): {state: string; text: string} => {
        if (writing) {
            return {state: 'writing', text: t('Writing {done} of {total}…', writing)};
        }
        if (reading) {
            return {state: 'reading', text: t('Reading {done} of {total}…', {...reading, done: reading.done + 1})};
        }
        if (failed.length > 0) {
            return {
                state: 'failed',
                text: `${t('not written')}: ${failed.map((result) => `${result.address} ${result.faultString ?? ''}`.trim()).join(', ')}`,
            };
        }
        if (changeCount > 0) {
            return {
                state: 'changed',
                text: `${t('{count} changed', {}, changeCount)} · ${changedSections.map((section) => section.address).join(', ')}`,
            };
        }
        return {state: 'idle', text: t('No changes')};
    });

    function currentPreview(): MasterPreview {
        return buildMasterPreview(
            changedSections.map((section) => ({
                address: section.address,
                original: section.values,
                edited: edits[section.address] ?? NO_EDITS,
                description: section.description,
            })),
            interfaceName,
        );
    }

    function openPreview(): void {
        lastResults = [];
        readBack = [];
        preview = currentPreview();
        previewOpen = true;
    }

    async function write(): Promise<void> {
        const payload = preview;
        if (!payload || writing) {
            return;
        }
        const token = session;
        const name = interfaceName;
        const written: WriteResult[] = [];
        const compared: ReadBackEntry[] = [];
        for (const [done, part] of payload.parts.entries()) {
            if (token === session) {
                writing = {done: done + 1, total: payload.parts.length};
            }
            const [answer] = await stores.paramsets.put(name, [part.address], 'MASTER', part.preview.values);
            const result = answerOf(answer, part.address, name);
            written.push(result);
            const section = sections.find((entry) => entry.address === part.address);
            // Always read back: `ok` means nothing on BidCos, where rfd silently drops, coerces and
            // clamps what it does not like (task 6, measured).
            const reread = result.ok ? await stores.paramsets.read(name, part.address, 'MASTER') : undefined;
            if (token !== session) {
                // closed meanwhile: what the user confirmed still goes out, nothing here is left to update
                continue;
            }
            results = {...results, [part.address]: result};
            if (reread && section) {
                compared.push(
                    ...computeReadBack(part.preview.values, reread, section.description).map((entry) => ({
                        ...entry,
                        address: part.address,
                    })),
                );
                sections = sections.map((entry) =>
                    entry.address === part.address ? {...entry, values: reread} : entry,
                );
                setEdits(
                    part.address,
                    withValues(
                        {},
                        reread,
                        withoutSent(edits[part.address] ?? NO_EDITS, part.preview.values, part.edited),
                    ),
                );
            }
        }
        if (token !== session) {
            return;
        }
        writing = undefined;
        lastResults = written;
        readBack = compared;
        if (written.every((result) => result.ok)) {
            // the preview stays while what was stored differs: the only place where that is visible
            previewOpen = previewOpen && compared.some((entry) => entry.differs);
        } else {
            // what is left is what Write would send now: the addresses that failed
            preview = currentPreview();
        }
    }

    /** The answer for one address, with the reason where the fault has none; no answer at all is a failure too. */
    function answerOf(answer: WriteResult | undefined, which: string, name: string): WriteResult {
        if (answer === undefined) {
            return {
                interfaceName: name,
                address: which,
                paramset: 'MASTER',
                sent: {},
                ok: false,
                problems: [],
                faultString: t('No answer from the interface'),
            };
        }
        return answer.ok || answer.faultString !== undefined
            ? answer
            : {...answer, faultString: answer.problems.map((problem) => problem.message).join('; ')};
    }

    /** Issue #124: the same writes into the change set, one entry per address; the dialog's values are a plan then. */
    function stage(): void {
        for (const part of preview?.parts ?? []) {
            stores.changeSet.stage({
                kind: 'paramset',
                interfaceName,
                title: `MASTER — ${stores.nameOf(part.address)} (${part.address})`,
                targets: [part.address],
                paramset: 'MASTER',
                values: part.preview.values,
                writeAll: false,
                calls: [`putParamset(${part.address}, MASTER, ${JSON.stringify(part.preview.values)})`],
                lines: part.preview.entries.map((entry) => ({label: entry.param, from: entry.from, to: entry.to})),
            });
        }
        previewOpen = false;
        open = false;
    }

    function openOwn(which: string): void {
        ownAddress = which;
        ownOpen = true;
    }
    /** Its own dialog may have written: the section shows what the device holds now. */
    let ownWasOpen = false;
    $effect(() => {
        if (ownOpen) {
            ownWasOpen = true;
        } else if (ownWasOpen) {
            ownWasOpen = false;
            untrack(() => void reread(ownAddress));
        }
    });
</script>

<!-- One box whatever is in it, one scroller (its body), the options at its top: as the dialog of one address (D-56). -->
<Dialog
    bind:open
    {title}
    width="960px"
    height="calc(100vh - 32px)"
    minWidth={340}
    minHeight={320}
    testId="all-master-dialog"
>
    {#if open}
        <div class="hmm-all-master-top" bind:offsetHeight={topHeight}>
            <label class="hmm-all-master-option" class:hmm-all-master-off={!stores.meta.available}>
                <input
                    type="checkbox"
                    bind:checked={expertView}
                    disabled={!stores.meta.available}
                    onchange={() => (openingView = false)}
                    data-testid="all-master-expert"
                />
                <span>{t('Expert view')}</span>
            </label>
            <label class="hmm-all-master-option" class:hmm-all-master-off={!expertView && stores.meta.available}>
                <input
                    type="checkbox"
                    bind:checked={showHidden}
                    disabled={(!expertView && stores.meta.available) ||
                        !Object.values(states).some((state) => state.hidden)}
                    data-testid="all-master-show-hidden"
                />
                <span>{t('Show hidden parameters')}</span>
            </label>
        </div>
        {#each sections as section (section.address)}
            <AllMasterSection
                {interfaceName}
                {section}
                edited={edits[section.address] ?? NO_EDITS}
                {expertView}
                {showHidden}
                twin={twins.get(section.address)}
                result={results[section.address]}
                onchange={change}
                oncopy={copy}
                onstate={report}
                onown={openOwn}
                onretry={(which) => void reread(which)}
                headTop={topHeight - 10}
            />
        {/each}
        {#if reading === undefined && sections.length === 0}
            <p data-testid="all-master-none">{t('No data')}</p>
        {/if}
    {/if}

    {#snippet buttons()}
        <span
            class="hmm-all-master-status"
            data-state={status.state}
            data-testid="all-master-status"
            role="status"
            title={status.text}>{status.text}</span
        >
        <button
            type="button"
            class="hmm-button"
            disabled={changeCount === 0 || writing !== undefined}
            data-testid="all-master-discard"
            onclick={discard}>{t('Discard changes')}</button
        >
        <button type="button" class="hmm-button" data-testid="all-master-close" onclick={() => (open = false)}
            >{t('Close')}</button
        >
        <button
            type="button"
            class="hmm-button"
            disabled={changeCount === 0 || writing !== undefined}
            data-testid="all-master-preview"
            onclick={openPreview}>{t('Preview')}</button
        >
    {/snippet}
</Dialog>

<!-- Mounted while it is open only, like the address's own dialog: one write preview in the page at a time. -->
{#if previewOpen}
    <WritePreviewDialog
        bind:open={previewOpen}
        {preview}
        {warnings}
        results={lastResults}
        {readBack}
        writing={writing !== undefined}
        countText={`${t('{count} parameters will be written', {}, preview?.entries.length ?? 0)} · ${String(preview?.parts.length ?? 0)} × putParamset`}
        onstage={stage}
        onconfirm={() => void write()}
    />
{/if}
{#if ownOpen}
    <ParamsetDialog bind:open={ownOpen} {interfaceName} address={ownAddress} paramset="MASTER" />
{/if}

<style>
    .hmm-all-master-top {
        position: sticky;
        top: -10px;
        z-index: 2;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 16px;
        margin-top: -10px;
        padding: 10px 0 6px;
        background: var(--hmm-bg);
        border-bottom: 1px solid var(--hmm-border);
    }

    .hmm-all-master-option {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    .hmm-all-master-off {
        color: var(--hmm-fg-muted);
    }

    /* one line of a width that does not depend on its text: the buttons beside it never move */
    .hmm-all-master-status {
        flex: 1 1 200px;
        min-width: 0;
        align-self: center;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--hmm-fg-muted);
    }

    .hmm-all-master-status[data-state='changed'] {
        color: var(--hmm-fg);
    }

    .hmm-all-master-status[data-state='failed'] {
        color: var(--hmm-error);
    }
</style>
