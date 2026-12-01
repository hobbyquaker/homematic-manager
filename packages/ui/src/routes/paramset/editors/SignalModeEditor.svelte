<script lang="ts">
    import {
        composeSignalMode,
        defaultSignalMode,
        parseSignalFiles,
        parseSignalMode,
        SIGNAL_FX_EFFECTS,
        SIGNAL_LED_COLORS,
        SIGNAL_MAX_DURATION,
        splitSeconds,
        type SignalMode,
    } from '@homematic-manager/core';
    import {untrack} from 'svelte';

    import {getStores} from '../../../lib/stores/context.js';
    import type {EditorChange, EditorSet, EditorValues, SignalModeSpec} from '../../../lib/util/editors/index.js';

    /**
     * Task 128: the form of the CCU's `setHBOUCFMMode.htm`, `setHBRC6LEDMode.htm` and
     * `setHBOURGBWLEDFXMode.htm`. Each change composes `SUBMIT` (core's `composeSignalMode`) into
     * the dialog's edits, where the row shows it; "Send" writes it with `setValue`. Every control
     * keeps its place whatever is chosen - a field that does not apply is disabled, not removed - so
     * the dialog does not move under the pointer.
     */
    interface Props {
        spec: SignalModeSpec;
        values: EditorValues;
        onchange: EditorChange;
        onset?: EditorSet | undefined;
    }

    let {spec, values, onchange, onset = undefined}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    /** What the form shows: the value in the row if it is one of this layout, the dialog's default otherwise. */
    function initial(): SignalMode {
        const raw = values[spec.param];
        return (typeof raw === 'string' ? parseSignalMode(spec.mode, raw) : undefined) ?? defaultSignalMode(spec.mode);
    }

    let mode = $state<SignalMode>(untrack(initial));
    // The row holds what the form shows from the start: a `SUBMIT` that is not one of this layout (a
    // write-only datapoint reads empty) takes the composed default as an edit, so the row, its
    // setValue and "Send" carry the same value before any field is touched.
    $effect(() => {
        untrack(() => {
            const raw = values[spec.param];
            if (typeof raw !== 'string' || parseSignalMode(spec.mode, raw) === undefined) {
                onchange({[spec.param]: composeSignalMode(mode)});
            }
        });
    });
    let filesText = $state(untrack(() => (mode.kind === 'hb-mp3' ? mode.files.join(', ') : '')));
    const composed = $derived(composeSignalMode(mode));
    const filesValid = $derived(mode.kind !== 'hb-mp3' || parseSignalFiles(filesText) !== undefined);
    const time = $derived(splitSeconds(mode.duration));
    /** The three duration fields: part, value, the field's own maximum. */
    const timeParts = $derived<Array<{part: 'hours' | 'minutes' | 'seconds'; value: number; max: number}>>([
        {part: 'hours', value: time.hours, max: 30},
        {part: 'minutes', value: time.minutes, max: 59},
        {part: 'seconds', value: time.seconds, max: 59},
    ]);
    const fileLength = $derived(mode.kind === 'hb-mp3' && mode.duration >= SIGNAL_MAX_DURATION);

    const heading = $derived(
        spec.mode === 'hb-mp3' ? t('MP3 mode') : spec.mode === 'hb-rgbw-fx' ? t('LED effect') : t('LED mode'),
    );

    function update(change: Partial<Record<string, unknown>>): void {
        mode = {...mode, ...change} as SignalMode;
        onchange({[spec.param]: composeSignalMode(mode)});
    }

    /** A number field: an empty or broken entry changes nothing; the range is core's to clamp. */
    function setNumber(key: string, raw: string): void {
        const value = Number(raw);
        if (raw.trim() === '' || !Number.isFinite(value)) {
            return;
        }
        update({[key]: value});
    }

    function setTime(part: 'hours' | 'minutes' | 'seconds', raw: string): void {
        const value = Number(raw);
        if (raw.trim() === '' || !Number.isFinite(value) || value < 0) {
            return;
        }
        const next = {...time, [part]: Math.trunc(value)};
        update({duration: Math.min(SIGNAL_MAX_DURATION, next.hours * 3600 + next.minutes * 60 + next.seconds)});
    }

    function setFiles(raw: string): void {
        filesText = raw;
        const files = parseSignalFiles(raw);
        if (files !== undefined) {
            update({files});
        }
    }

    function setPlayingTime(raw: string): void {
        update({duration: raw === 'file' ? SIGNAL_MAX_DURATION : 0});
    }

    function numberOf(key: string): number {
        const value = (mode as unknown as Record<string, unknown>)[key];
        return typeof value === 'number' ? value : 0;
    }

    /** The byte fields of each layout, in the WebUI's order. */
    const byteFields = $derived.by((): Array<{key: string; label: string; help?: string}> => {
        switch (spec.mode) {
            case 'hb-led':
                return [
                    {key: 'brightness', label: t('Brightness')},
                    {key: 'rate', label: t('Blink rate (BPM)')},
                ];
            case 'hb-rc6-led':
                return [
                    {key: 'brightness', label: t('Brightness')},
                    {key: 'rate', label: t('Blink interval (in 100 ms)')},
                ];
            case 'hb-mp3':
                return [{key: 'repetitions', label: t('Repetitions')}];
            case 'hb-rgbw-fx':
                return [
                    {key: 'brightness', label: t('Brightness'), help: t('For the whole strip')},
                    {
                        key: 'options',
                        label: t('Effect options'),
                        help: t('As the WS2812FX library counts them (segments)'),
                    },
                    {key: 'speed', label: t('Effect speed')},
                    {key: 'red', label: t('Red')},
                    {key: 'green', label: t('Green')},
                    {key: 'blue', label: t('Blue')},
                    {key: 'white', label: t('White')},
                ];
        }
    });
</script>

<div class="hmm-editor hmm-signal" data-testid="editor-signal-mode" data-mode={spec.mode}>
    <h3>{heading}</h3>
    <p class="hmm-editor-hint">
        {t('Composes the value of {param} from the fields, as the CCU does; nothing is sent until "Send".', {
            param: spec.param,
        })}
    </p>

    <div class="hmm-signal-grid">
        {#if mode.kind === 'hb-mp3'}
            <label class="hmm-signal-label" for="signal-volume">{t('Volume')}</label>
            <select
                id="signal-volume"
                class="hmm-select hmm-signal-control"
                data-testid="signal-volume"
                value={String(mode.volume)}
                onchange={(event) => update({volume: Number(event.currentTarget.value)})}
            >
                {#each Array.from({length: 11}, (_, index) => index) as step (step)}
                    <option value={String(step)}>{step === 0 ? t('Off') : `${String(step * 10)} %`}</option>
                {/each}
            </select>
        {/if}

        {#if mode.kind === 'hb-rgbw-fx'}
            <label class="hmm-signal-label" for="signal-effect">{t('Effect')}</label>
            <select
                id="signal-effect"
                class="hmm-select hmm-signal-control"
                data-testid="signal-effect"
                value={String(mode.effect)}
                onchange={(event) => update({effect: Number(event.currentTarget.value)})}
            >
                {#each SIGNAL_FX_EFFECTS as name, index (index)}
                    <option value={String(index)}>{index === 0 ? t('Off') : `${String(index)} · ${name}`}</option>
                {/each}
            </select>
        {/if}

        {#each byteFields as field (field.key)}
            <label class="hmm-signal-label" for={`signal-${field.key}`}>{field.label}</label>
            <span class="hmm-signal-control">
                <input
                    id={`signal-${field.key}`}
                    class="hmm-input hmm-signal-number"
                    type="number"
                    min="0"
                    max="255"
                    step="1"
                    data-testid={`signal-${field.key}`}
                    value={numberOf(field.key)}
                    oninput={(event) => setNumber(field.key, event.currentTarget.value)}
                />
                <span class="hmm-signal-range">0 … 255</span>
                {#if field.help}<span class="hmm-signal-help" title={field.help}>{field.help}</span>{/if}
            </span>
        {/each}

        {#if mode.kind === 'hb-led' || mode.kind === 'hb-rc6-led'}
            <label class="hmm-signal-label" for="signal-color">{t('Colour')}</label>
            <select
                id="signal-color"
                class="hmm-select hmm-signal-control"
                data-testid="signal-color"
                value={String(mode.color)}
                onchange={(event) => update({color: Number(event.currentTarget.value)})}
            >
                {#each SIGNAL_LED_COLORS as color (color.value)}
                    <option value={String(color.value)}>{t(color.name)}</option>
                {/each}
            </select>
        {/if}

        {#if mode.kind === 'hb-mp3'}
            <label class="hmm-signal-label" for="signal-playing-time">{t('Playing time')}</label>
            <select
                id="signal-playing-time"
                class="hmm-select hmm-signal-control"
                data-testid="signal-playing-time"
                value={fileLength ? 'file' : 'set'}
                onchange={(event) => setPlayingTime(event.currentTarget.value)}
            >
                <option value="file">{t('As long as the file')}</option>
                <option value="set">{t('Set a duration')}</option>
            </select>
        {/if}

        <span class="hmm-signal-label">{t('Duration (hh:mm:ss)')}</span>
        <span class="hmm-signal-control hmm-signal-time">
            {#each timeParts as { part, value, max } (part)}
                <input
                    class="hmm-input hmm-signal-number"
                    type="number"
                    min="0"
                    {max}
                    step="1"
                    disabled={fileLength}
                    aria-label={`${t('Duration (hh:mm:ss)')} ${part}`}
                    data-testid={`signal-${part}`}
                    value={fileLength ? '' : value}
                    oninput={(event) => setTime(part, event.currentTarget.value)}
                />
            {/each}
        </span>

        {#if mode.kind === 'hb-mp3'}
            <label class="hmm-signal-label" for="signal-files">{t('MP3 files')}</label>
            <span class="hmm-signal-control">
                <input
                    id="signal-files"
                    class="hmm-input hmm-signal-files"
                    class:hmm-signal-invalid={!filesValid}
                    type="text"
                    aria-invalid={filesValid ? undefined : 'true'}
                    data-testid="signal-files"
                    value={filesText}
                    oninput={(event) => setFiles(event.currentTarget.value)}
                />
                <span class="hmm-signal-help" class:hmm-signal-problem={!filesValid} data-testid="signal-files-hint"
                    >{filesValid
                        ? t('Numbers 1 … 255, up to ten, separated by commas (1 is 0001.mp3)')
                        : t('Up to ten numbers from 1 to 255, separated by commas.')}</span
                >
            </span>
        {/if}
    </div>

    <div class="hmm-signal-result">
        <code class="hmm-signal-value" title={composed} data-testid="signal-value">{spec.param} = {composed}</code>
        {#if onset}
            <button
                type="button"
                class="hmm-button"
                data-testid="signal-send"
                disabled={!filesValid}
                onclick={() => onset(spec.param, composed)}>{t('Send')}</button
            >
        {/if}
    </div>
</div>

<style>
    .hmm-editor {
        padding: 4px;
        border-bottom: 1px solid var(--hmm-border);
    }

    .hmm-editor h3 {
        margin: 4px 0;
        font-size: var(--hmm-font-size);
    }

    .hmm-editor-hint {
        margin: 0 0 6px;
        color: var(--hmm-fg-muted);
        font-size: var(--hmm-font-size-small);
    }

    .hmm-signal-grid {
        display: grid;
        grid-template-columns: minmax(140px, 240px) minmax(0, 1fr);
        gap: 4px 8px;
        align-items: center;
        padding: 2px 4px;
    }

    .hmm-signal-control {
        display: flex;
        gap: 6px;
        align-items: center;
        min-width: 0;
        justify-self: start;
    }

    select.hmm-signal-control {
        width: 240px;
        max-width: 100%;
    }

    .hmm-signal-number {
        width: 7ch;
    }

    .hmm-signal-time .hmm-signal-number {
        width: 6ch;
    }

    .hmm-signal-files {
        width: 16ch;
    }

    .hmm-signal-range,
    .hmm-signal-help {
        overflow: hidden;
        font-size: var(--hmm-font-size-small);
        color: var(--hmm-fg-faint);
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .hmm-signal-problem {
        color: var(--hmm-error);
    }

    .hmm-signal-invalid {
        outline: 1px solid var(--hmm-error);
    }

    .hmm-signal-result {
        display: flex;
        gap: 8px;
        align-items: center;
        padding: 6px 4px 2px;
    }

    .hmm-signal-value {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        font-family: var(--hmm-font-mono);
        white-space: nowrap;
        text-overflow: ellipsis;
    }
</style>
