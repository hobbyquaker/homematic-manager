<script lang="ts">
    import type {DeviceClass} from '@homematic-manager/core';

    import {DEVICE_IMAGE_SIZE} from './metrics.js';

    interface Props {
        /** `HmIP-BSM`, `HM-LC-Sw1-Pl-CT-R1`, ... - empty for a channel row. */
        deviceType?: string;
        /** `hmm-image://device/<TYPE>` from the host bridge, or `undefined` in a plain browser. */
        src?: string | undefined;
        size?: number;
        title?: string | undefined;
        testId?: string | undefined;
        /**
         * Task 127: what kind of device it is (`DevicesStore.classOf`). Where there is no picture,
         * the cell draws the class's generic one instead of the type's initials.
         */
        kind?: DeviceClass | undefined;
    }

    let {
        deviceType = '',
        src = undefined,
        size = DEVICE_IMAGE_SIZE,
        title = undefined,
        testId = undefined,
        kind = undefined,
    }: Props = $props();

    /**
     * Task 127: the generic pictures, one line drawing per class on a 24-unit grid, drawn in the
     * placeholder's own colour so they follow the theme. `generic` has none: the initials tell
     * devices apart better than one more neutral box.
     */
    const GLYPHS: Readonly<Partial<Record<DeviceClass, string>>> = {
        display: 'M4 5h16v11H4zM8 20h8M12 16v4M7 9h10M7 12h6',
        lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6zM12 14v3',
        blind: 'M4 4h16v16H4zM4 8h16M4 12h16M4 16h16',
        light: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z',
        motor: 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 10c0-4 2-6 4-6s1 4-4 6M14 12c4 0 6 2 6 4s-4 1-6-4M12 14c0 4-2 6-4 6s-1-4 4-6M10 12c-4 0-6-2-6-4s4-1 6 4',
        switch: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM16 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
        climate: 'M10 4a2 2 0 0 1 4 0v10a4 4 0 1 1-4 0zM12 9v8',
        signal: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
        meter: 'M13 3 6 13h5l-1 8 7-10h-5z',
        sensor: 'M12 12m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8',
        remote: 'M7 3h10v18H7zM10 7h4M10 11h4M10 15h4',
    };
    const glyph = $derived(kind === undefined ? undefined : GLYPHS[kind]);

    /** The image failed to load - a type the CCU has no picture for, or no cache yet (D-10). */
    let broken = $state(false);

    $effect(() => {
        void src;
        broken = false;
    });

    const showImage = $derived(src !== undefined && src !== '' && !broken);
    /** Two letters of the type, so the placeholder still tells devices apart at 16 px. */
    const initials = $derived(
        deviceType
            .replace(/^(HmIPW?|HM|HMW)-/i, '')
            .replace(/[^A-Za-z0-9]/g, '')
            .slice(0, 2)
            .toUpperCase(),
    );
</script>

<!--
    D-10: the picture comes from the connected CCU through the host's `hmm-image://` protocol in
    Electron, or through the web host's `images/<type>` route on the addon and the server
    installs; both cache on disk and fall back to the bundled webp subset. Where neither answers
    (demo mode, a type the CCU has no picture for) the cell degrades to a labelled placeholder
    instead of a broken-image icon; 2.x's bundled 20 000-line `deviceImages.json` is not coming
    back.
-->
{#if showImage}
    <img
        class="hmm-device-image"
        {src}
        alt={deviceType}
        title={title ?? deviceType}
        width={size}
        height={size}
        data-testid={testId}
        onerror={() => (broken = true)}
    />
{:else}
    <span
        class="hmm-device-image hmm-device-image-fallback"
        title={title ?? deviceType}
        aria-label={deviceType === '' ? undefined : deviceType}
        role={deviceType === '' ? undefined : 'img'}
        data-testid={testId}
        data-kind={glyph === undefined ? undefined : kind}
        style:width={`${size}px`}
        style:height={`${size}px`}
        style:font-size={`${Math.max(6, Math.round(size * 0.5))}px`}
        >{#if glyph === undefined}{initials}{:else}<svg
                class="hmm-device-glyph"
                viewBox="0 0 24 24"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"><path d={glyph} /></svg
            >{/if}</span
    >
{/if}

<style>
    /*
        The filter is `none` in light and the inversion in dark (D-22, task 22); the theme owns it,
        the component only applies it. The placeholder carries the class too but is drawn from
        tokens that already follow the theme, so its filter has to be `none` in both - hence the
        rule on the image alone.
    */
    .hmm-device-image {
        display: inline-block;
        vertical-align: middle;
        object-fit: contain;
    }

    img.hmm-device-image {
        filter: var(--hmm-device-image-filter);
    }

    .hmm-device-image-fallback {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--hmm-border-muted);
        border-radius: 2px;
        background: var(--hmm-bg-sunken);
        color: var(--hmm-fg-faint);
        line-height: 1;
        overflow: hidden;
    }

    .hmm-device-glyph {
        width: 85%;
        height: 85%;
    }
</style>
