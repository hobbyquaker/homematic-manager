<script lang="ts">
    import type {
        LinkProfile,
        LinkSenderMetadata,
        LinkTemplate,
        Paramset,
        ParamsetDescription,
        ParamsetValue,
        ParamsetWrite,
        WriteResult,
    } from '@homematic-manager/core';
    import {
        EXPERT_PROFILE_ID,
        STORM_EXPERT,
        STORM_PROFILE_NAMES,
        STORM_THRESHOLD,
        UI_HINT,
        applyStormProfile,
        hasTranslationKeys,
        linkProfileTypes,
        paramsetIdentity,
        senderFormFor,
        stormProfile,
        type LinkEnd,
        type LinkTypeQueries,
    } from '@homematic-manager/core';

    import {untrack} from 'svelte';

    import LinkSummary from 'homematic-device-config/svelte/LinkSummary';
    import ParameterForm from 'homematic-device-config/svelte/ParameterForm';
    import ProfilePicker from 'homematic-device-config/svelte/ProfilePicker';
    import Dialog from 'occulite-ui/components/Dialog';
    import MultiSelect from 'occulite-ui/components/MultiSelect';
    import type {MultiSelectOption} from 'occulite-ui';
    import {getStores} from '../../lib/stores/context.js';
    import {linkFields, profileLabel, type LinkField} from '../../lib/util/linkForm.js';
    import {
        buildPreview,
        linkReadBack,
        linkWritePreview,
        linkWriteValues,
        wholeLinkPayload,
        type ReadBackEntry,
    } from '../../lib/util/paramsetForm.js';
    import ParameterRow from '../paramset/ParameterRow.svelte';
    import WritePreviewDialog from '../paramset/WritePreviewDialog.svelte';

    import SenderEasyForm from './SenderEasyForm.svelte';

    interface Props {
        open?: boolean;
        sender?: string;
        receiver?: string;
    }

    let {open = $bindable(false), sender = '', receiver = ''}: Props = $props();

    const stores = getStores();
    const t = stores.i18n.t;

    let receiverDescription = $state<ParamsetDescription | undefined>(undefined);
    let receiverValues = $state<Paramset>({});
    let senderDescription = $state<ParamsetDescription | undefined>(undefined);
    let senderValues = $state<Paramset>({});
    let edited = $state<Record<string, unknown>>({});
    let senderEdited = $state<Record<string, unknown>>({});
    let profiles = $state<LinkProfile[]>([]);
    let metadata = $state<LinkSenderMetadata | undefined>(undefined);
    let profileId = $state(EXPERT_PROFILE_ID);
    let expert = $state(false);
    /**
     * Task 80: the sender's parameters are open by default whenever the sender has any; 2.7 kept them
     * behind the `+`, and they were overlooked there. The toggle still closes them; the choice lasts for
     * the link on screen, and the next link opens with the default again.
     */
    let senderToggled = $state<boolean | undefined>(undefined);
    /**
     * Task 109: the sender's LINK paramset id (`getParamsetId(sender, LINK)`), which names the
     * sender's own form where the WebUI has one, and the profile the user picked in it.
     */
    let senderParamsetId = $state('');
    let senderProfileChoice = $state<number | undefined>(undefined);
    let linkName = $state('');
    let linkDescription = $state('');
    /**
     * B-112: the link's texts as loaded hold a WebUI key (`${deviceLinkOfGroup}1`, a heating group's link). The fields
     * keep the raw text - it is what the interface stores and what Apply writes back - and a line below says how the
     * WebUI and the Links list show it. Fixed at load, so the line does not come and go while typing.
     */
    let infoHasKeys = $state(false);
    let targets = $state<string[]>([]);
    /**
     * Task 113: a link paramset is written whole, as the CCU's WebUI does it; this is the opt-out,
     * "only the changed parameters", which the browser remembers.
     */
    const changedOnly = $derived(stores.app.linkChangedOnly);
    let previewOpen = $state(false);
    let preview = $state<ReturnType<typeof linkWritePreview> | undefined>(undefined);
    /**
     * Task 113: the line under the preview's table. The table lists what changes; written is the
     * whole paramset, and the line says so - the default "n parameters will be written" would not
     * be true. `previewWhole` is the mode the preview on screen was built in.
     */
    let previewWhole = $state(false);
    const previewCount = $derived(
        previewWhole && preview
            ? `${t('{count} parameters change - the link is written with all its parameters', {}, preview.entries.length)} × ${String(preview.targets.length)}`
            : undefined,
    );
    let results = $state<WriteResult[]>([]);
    let readBack = $state<ReadBackEntry[]>([]);
    let loading = $state(false);
    let loadToken = 0;
    /**
     * B-58: which link and which load the values on screen belong to (`<interface>|<sender>|<receiver>#<n>`),
     * `''` while a load runs; and which sender/receiver channel types `profiles` were read for.
     */
    let loadedFor = $state('');
    let profilesFor = $state('');
    let profilesToken = 0;
    /**
     * Task 108: the receiver folder and sender file of the easy-mode data this link's profiles come
     * from, as the WebUI picks them (`linkProfileTypes`): a wired input by its mode, a wired blind
     * actuator run as a shutter by its `channelMode`, and so on. Resolved with each load; `''` while
     * it runs.
     */
    let profileReceiverType = $state('');
    let profileSenderType = $state('');
    /** Issue #21: the name the current values would be saved under, and the chosen template. */
    let templateName = $state('');
    let templateChoice = $state('');

    const interfaceName = $derived(stores.app.selectedInterface);
    const index = $derived(stores.devices.index(interfaceName));
    const senderType = $derived(index?.get(sender)?.TYPE ?? '');
    const receiverType = $derived(index?.get(receiver)?.TYPE ?? '');
    /** Task 108: what the device list says about one end of the link. */
    function linkEnd(address: string): LinkEnd {
        const channel = index?.get(address);
        const device = index?.get(channel?.PARENT ?? '');
        const group = typeof channel?.GROUP === 'string' && channel.GROUP !== '' ? channel.GROUP : undefined;
        return {
            address,
            type: channel?.TYPE ?? '',
            parentType: channel?.PARENT_TYPE ?? device?.TYPE ?? '',
            ...(device?.FIRMWARE === undefined ? {} : {firmware: device.FIRMWARE}),
            ...(group === undefined ? {} : {group}),
        };
    }

    /** Task 108: the reads the WebUI's rules need, through the stores. */
    function linkTypeQueries(interfaceName: string): LinkTypeQueries {
        return {
            master: async (address) => {
                const [values, description] = await Promise.all([
                    stores.paramsets.read(interfaceName, address, 'MASTER'),
                    stores.paramsets.describe(interfaceName, address, 'MASTER'),
                ]);
                return values ? {values, ...(description ? {description} : {})} : undefined;
            },
            channelMode: (address) => stores.paramsets.channelMode(interfaceName, address),
            linkParamsetId: (address) => stores.paramsets.paramsetId(interfaceName, address, 'LINK'),
            linked: (from, to) =>
                Promise.resolve(
                    stores.links.of(interfaceName).some((link) => link.SENDER === from && link.RECEIVER === to),
                ),
        };
    }

    const title = $derived(`${stores.nameOf(sender)} → ${stores.nameOf(receiver)} (${sender} ${receiver})`);
    const profile = $derived(profiles.find((entry) => entry.id === profileId));

    /**
     * Issue #21: what makes two links interchangeable.
     *
     * Both `LINK` paramset identities, joined - device type, firmware, version and channel type on
     * each side. A template may only be applied where this matches, for the same reason multi-apply
     * is limited that way (task 6, item 3): the same parameter can mean something else on another
     * firmware, and `putParamset` takes both without a word.
     */
    const templateIdentity = $derived.by(() => {
        const current = index;
        const receiverChannel = current?.get(receiver);
        const senderChannel = current?.get(sender);
        if (!current || !receiverChannel || !senderChannel) {
            return '';
        }
        const receiverDevice = current.get(receiverChannel.PARENT ?? '');
        const senderDevice = current.get(senderChannel.PARENT ?? '');
        if (!receiverDevice || !senderDevice) {
            return '';
        }
        return [
            paramsetIdentity(interfaceName, receiverChannel, 'LINK', receiverDevice),
            paramsetIdentity(interfaceName, senderChannel, 'LINK', senderDevice),
        ].join('|');
    });

    const templates = $derived(stores.links.templates.filter((entry) => entry.identity === templateIdentity));

    const fields = $derived<LinkField[]>(
        receiverDescription
            ? linkFields(receiverDescription, {metadata, presets: stores.meta.presets, profile, expert})
            : [],
    );
    const senderFields = $derived<LinkField[]>(senderDescription ? linkFields(senderDescription, {expert: true}) : []);
    const senderOpen = $derived(senderToggled ?? senderFields.length > 0);
    /** Task 109: the WebUI's form of the sender side, where its paramset id names one. */
    const senderForm = $derived(
        senderParamsetId === '' || sender === receiver ? undefined : senderFormFor(senderParamsetId, receiverType),
    );
    const senderDeviceType = $derived(index?.get(sender)?.PARENT_TYPE ?? '');
    const senderCurrent = $derived<Paramset>({...senderValues, ...(senderEdited as Paramset)});
    /** The storm form's profile: what the user picked, else what the stored thresholds follow. */
    const senderProfile = $derived(
        senderForm?.kind === 'storm' ? (senderProfileChoice ?? stormProfile(senderForm, senderValues)) : undefined,
    );
    const senderEasy = $derived(
        senderForm !== undefined && !(senderForm.kind === 'storm' && senderProfile === STORM_EXPERT),
    );

    /**
     * Task 109: a change in the sender's form. The HM-WDS100-C6-O-2's form copies its thresholds into
     * the receiver's `SHORT_COND_VALUE_HI` / `_LO` as well (`setActorConditions`), where it has them.
     */
    function changeSender(changes: Record<string, unknown>): void {
        senderEdited = {...senderEdited, ...changes};
        if (senderForm?.kind !== 'storm' || !receiverDescription) {
            return;
        }
        const mirrored: Record<string, unknown> = {};
        for (const [param, target] of Object.entries(senderForm.mirrors(senderDeviceType))) {
            if (param in changes && target in receiverDescription) {
                mirrored[target] = changes[param];
            }
        }
        if (Object.keys(mirrored).length > 0) {
            edited = {...edited, ...mirrored};
        }
    }

    function chooseSenderProfile(id: number): void {
        senderProfileChoice = id;
        if (senderForm?.kind === 'storm' && id === STORM_THRESHOLD) {
            changeSender(applyStormProfile(senderForm, senderCurrent));
        }
    }

    /**
     * Task 135 (task 62, D-54): homematic-device-config's simple view of this link - the profiles on offer as cards,
     * the detected one, the chosen profile's fields in the WebUI's words, and the summary ("Treppenhauslicht, 3 min").
     * Computed from the loaded profiles at the values on screen. Without fields for the chosen profile (no extracted
     * form) every parameter is shown, as before. In the expert view every parameter is shown raw, and the rows the
     * easy mode covers are marked.
     */
    const current = $derived.by(() => merged());
    const linkView = $derived(
        receiverDescription &&
            profiles.length > 0 &&
            profilesFor === `${profileReceiverType}|${profileSenderType}` &&
            loadedFor !== ''
            ? stores.meta.linkView({
                  profiles,
                  receiverType: profileReceiverType,
                  values: current,
                  metadata,
                  profileId: profileId === EXPERT_PROFILE_ID ? undefined : profileId,
                  description: receiverDescription,
                  channelType: receiverType,
              })
            : undefined,
    );
    const profileParams = $derived(
        new Set((linkView?.groups ?? []).flatMap((group) => group.fields.flatMap((field) => field.params))),
    );
    /** The chosen profile's fields; the form shows the parameter ids under the words (decided 2026-12-11). */
    const easyGroups = $derived(
        !expert && linkView?.profile !== undefined && profileParams.size > 0 ? linkView.groups : undefined,
    );
    const easyParams = $derived(expert ? profileParams : new Set<string>());

    /** Other links of the same sender and receiver channel types - the 2.x multi-select. */
    const targetOptions = $derived<MultiSelectOption[]>(
        stores.links
            .of(interfaceName)
            .filter(
                (link) =>
                    !(link.SENDER === sender && link.RECEIVER === receiver) &&
                    (index?.get(link.SENDER)?.TYPE ?? '') === senderType &&
                    (index?.get(link.RECEIVER)?.TYPE ?? '') === receiverType,
            )
            .map((link) => ({
                value: `${link.SENDER};${link.RECEIVER}`,
                label: `${stores.nameOf(link.SENDER)} → ${stores.nameOf(link.RECEIVER)}`,
            })),
    );

    $effect(() => {
        if (!open || interfaceName === '' || sender === '' || receiver === '') {
            return;
        }
        const token = (loadToken += 1);
        const request = {interfaceName, sender, receiver};
        loading = true;
        // B-58: the dialog is mounted once and reused for every link. Drop the previous link's values
        // at once, so that nothing - the profile detection above all - works on them in the meantime.
        loadedFor = '';
        profileReceiverType = '';
        profileSenderType = '';
        receiverDescription = undefined;
        receiverValues = {};
        senderDescription = undefined;
        senderValues = {};
        edited = {};
        senderEdited = {};
        senderToggled = undefined;
        senderParamsetId = '';
        senderProfileChoice = undefined;
        // Task 108: the load runs untracked. Only the link itself (open, interface, sender, receiver)
        // starts a load; what the load reads - the device index, the stores' description cache, which
        // its own requests fill - re-ran this effect and loaded the same link again (twice per open
        // before, three times with the MASTER read of the profile rules).
        void untrack(async () => {
            const ends = {receiver: linkEnd(request.receiver), sender: linkEnd(request.sender)};
            const [receiverDesc, receiverParamset, senderDesc, senderParamset, info, types, senderId] =
                await Promise.all([
                    stores.paramsets.describe(request.interfaceName, request.receiver, 'LINK'),
                    // A LINK paramset is read with the peer address in place of the paramset name.
                    stores.paramsets.read(request.interfaceName, request.receiver, request.sender),
                    stores.paramsets.describe(request.interfaceName, request.sender, 'LINK'),
                    stores.paramsets.read(request.interfaceName, request.sender, request.receiver),
                    stores.links.info(request.interfaceName, request.sender, request.receiver),
                    linkProfileTypes(
                        request.interfaceName,
                        ends.receiver,
                        ends.sender,
                        linkTypeQueries(request.interfaceName),
                    ),
                    // task 109: the sender's form, as `ic_setprofiles.cgi` picks it
                    request.sender === request.receiver
                        ? Promise.resolve('')
                        : stores.paramsets.paramsetId(request.interfaceName, request.sender, 'LINK'),
                ]);
            if (token !== loadToken) {
                return;
            }
            receiverDescription = receiverDesc;
            receiverValues = receiverParamset ?? {};
            senderDescription = senderDesc;
            senderValues = senderParamset ?? {};
            linkName = info?.NAME ?? '';
            linkDescription = info?.DESCRIPTION ?? '';
            infoHasKeys = hasTranslationKeys(linkName) || hasTranslationKeys(linkDescription);
            edited = {};
            senderEdited = {};
            targets = [];
            results = [];
            readBack = [];
            profileReceiverType = types.receiverType;
            profileSenderType = types.senderType;
            senderParamsetId = senderId;
            loading = false;
            loadedFor = `${request.interfaceName}|${request.sender}|${request.receiver}#${String(token)}`;
        });
    });

    /** The profiles of this receiver/sender pair, plus the metadata that orders the easy mode. */
    $effect(() => {
        if (!open) {
            return;
        }
        if (profileReceiverType === '' || profileSenderType === '') {
            // B-101: a link with no profile folder (a wired link without its `hmw_*_ch_link` id) keeps
            // no other link's list: the expert view only, never another pair's profiles
            if (loadedFor !== '' && profilesFor !== '|') {
                profilesToken += 1;
                profilesFor = '|';
                profiles = [];
                metadata = undefined;
                profileId = EXPERT_PROFILE_ID;
                expert = true;
            }
            return;
        }
        const types = `${profileReceiverType}|${profileSenderType}`;
        if (types === profilesFor) {
            return;
        }
        // Another pair of channel types: the old list is not this link's, and a late answer for a
        // pair opened before must not overwrite the current one.
        const token = (profilesToken += 1);
        profilesFor = '';
        profiles = [];
        void Promise.all([
            stores.meta.profilesFor(profileReceiverType, profileSenderType),
            stores.meta.linkMetadataFor(profileReceiverType, profileSenderType),
            stores.meta.loadPresets(),
            stores.meta.loadSimple(),
        ]).then(([list, meta]) => {
            if (token !== profilesToken) {
                return;
            }
            profiles = list;
            metadata = meta;
            profilesFor = types;
        });
    });

    /**
     * Which profile the stored values follow: `UI_HINT` while its profile fits, then the profile
     * whose parameters all hold, as the WebUI decides it (B-77).
     *
     * Once per load of a link, and only on the values loaded for it (B-58: the dialog is reused, and
     * detecting on the previous link's values showed that link's profile). `detectedFor` is a plain
     * variable on purpose, so that the effect neither depends on it nor detects a second time after
     * the user has picked a profile (which would put the dropdown straight back to where it was).
     */
    let detectedFor = '';
    /** B-59: the profile the link's stored values follow, as detected on load. */
    let followedProfileId: number | undefined;
    $effect(() => {
        if (
            loadedFor === '' ||
            profilesFor !== `${profileReceiverType}|${profileSenderType}` ||
            profiles.length === 0
        ) {
            return;
        }
        const key = `${loadedFor}|${profilesFor}`;
        if (detectedFor === key) {
            return;
        }
        detectedFor = key;
        const detected = stores.meta.engine.detectProfile(receiverValues, profiles);
        followedProfileId = detected?.id;
        profileId = detected?.id ?? EXPERT_PROFILE_ID;
        expert = profileId === EXPERT_PROFILE_ID;
    });

    /** #21: the templates that fit this link, re-read whenever the link changes. */
    $effect(() => {
        const identity = templateIdentity;
        if (open && identity !== '') {
            void stores.links.loadTemplates(identity);
        }
    });

    /**
     * Saves the profile and the values as they stand right now - what is on screen, which is the
     * receiver's stored values with the edits on top, plus the sender's where it has any. The
     * profile id goes along so the dialog can show which easy mode a template belongs to.
     */
    async function saveTemplate(): Promise<void> {
        const name = templateName.trim();
        if (name === '' || templateIdentity === '' || !receiverDescription) {
            return;
        }
        const receiverPayload = buildPreview(receiverValues, edited, receiverDescription, {
            interfaceName,
            targets: [receiver],
            writeAll: true,
        }).values;
        const senderPayload = senderDescription
            ? buildPreview(senderValues, senderEdited, senderDescription, {
                  interfaceName,
                  targets: [sender],
                  writeAll: true,
              }).values
            : {};
        const template: LinkTemplate = {
            name,
            identity: templateIdentity,
            ...(profile === undefined
                ? {}
                : {profileId: profile.id, profileName: profileLabel(profile, stores.i18n.language)}),
            receiver: receiverPayload,
            ...(Object.keys(senderPayload).length > 0 ? {sender: senderPayload} : {}),
            createdAt: Date.now(),
        };
        if (await stores.links.saveTemplate(template)) {
            templateName = '';
            templateChoice = name;
            stores.notices.push('info', `${t('Save as template')}: ${name}`);
        }
    }

    /**
     * Applies a template: its values become edits, exactly as if they had been typed in. Nothing is
     * written - the preview and the Write button are still what sends anything, and the change set
     * of #124 can take it instead.
     */
    function applyTemplate(name: string): void {
        const chosen = templates.find((entry) => entry.name === name);
        if (!chosen) {
            return;
        }
        if (chosen.profileId !== undefined && profiles.some((entry) => entry.id === chosen.profileId)) {
            profileId = chosen.profileId;
            expert = profileId === EXPERT_PROFILE_ID;
        }
        edited = {...edited, ...chosen.receiver};
        if (chosen.sender && sender !== receiver) {
            senderEdited = {...senderEdited, ...chosen.sender};
        }
    }

    function chooseProfile(id: number): void {
        profileId = id;
        expert = id === EXPERT_PROFILE_ID;
        const chosen = profiles.find((entry) => entry.id === id);
        if (!chosen || !receiverDescription) {
            return;
        }
        // `applyProfile` also sets UI_HINT, which is what makes the CCU's WebUI recognise the
        // profile afterwards instead of calling the link "expert" (task 6, item 5a).
        //
        // B-59, as the CCU's WebUI: the profile the link follows shows the link's own values, every
        // other profile its own presets - not what happened to be set under the previous one.
        const own = id === followedProfileId;
        const applied = stores.meta.engine.applyProfile(chosen, own ? receiverValues : merged(), receiverDescription, {
            keepCurrent: own,
        });
        const changes: Record<string, ParamsetValue> = {};
        for (const param of [...Object.keys(chosen.params), UI_HINT]) {
            const value = applied.values[param];
            if (value !== undefined) {
                changes[param] = value;
            }
        }
        edited = {...edited, ...changes};
        // the profile data describes a channel type, a firmware may lack some of its parameters:
        // the WebUI leaves those out silently, here they are one line, not one warning each
        const missing = applied.problems.filter((problem) => problem.code === 'unknown-parameter');
        if (missing.length > 0) {
            stores.notices.push(
                'info',
                `${t('The profile names {count} parameters this firmware does not have', {}, missing.length)}: ${missing
                    .map((problem) => problem.param)
                    .join(', ')}`,
            );
        }
        for (const problem of applied.problems.filter((entry) => entry.code !== 'unknown-parameter')) {
            stores.notices.push('warn', `${problem.param}: ${problem.message}`);
        }
    }

    function merged(): Paramset {
        const values: Record<string, ParamsetValue> = {...receiverValues};
        for (const [param, value] of Object.entries(edited)) {
            if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
                values[param] = value;
            }
        }
        return values;
    }

    function valueOf(field: LinkField, values: Paramset, changes: Record<string, unknown>): unknown {
        if (Object.prototype.hasOwnProperty.call(changes, field.name)) {
            return changes[field.name];
        }
        return values[field.name] ?? field.description.DEFAULT;
    }

    async function saveInfo(): Promise<void> {
        await stores.links.setInfo(interfaceName, sender, receiver, linkName, linkDescription);
    }

    function links(): Array<{sender: string; receiver: string}> {
        const chosen = targets.map((entry) => {
            const [s, r] = entry.split(';');
            return {sender: s ?? '', receiver: r ?? ''};
        });
        return [{sender, receiver}, ...chosen];
    }

    /**
     * B-87: the preview covers both ends. The sender's parameters (`EXPECT_AES`, `PEER_NEEDS_BURST`)
     * live in the sender's LINK paramset with the receiver as peer; the preview used to be built from
     * the receiver alone, so a sender-only change read "nothing has changed" and was never written.
     */
    function openPreview(): void {
        if (!receiverDescription) {
            return;
        }
        results = [];
        readBack = [];
        const pairs = links();
        const receiverPart = buildPreview(receiverValues, edited, receiverDescription, {
            interfaceName,
            targets: pairs.map((link) => `${link.receiver}←${link.sender}`),
        });
        const senderPart =
            senderDescription && sender !== receiver
                ? buildPreview(senderValues, senderEdited, senderDescription, {
                      interfaceName,
                      targets: pairs.map((link) => `${link.sender}←${link.receiver}`),
                  })
                : undefined;
        // task 113: the calls show the whole paramsets, as they go out
        const whole = changedOnly
            ? undefined
            : {
                  receiver: wholeLinkPayload(
                      receiverValues,
                      edited,
                      receiverDescription,
                      interfaceName,
                      receiverPart.values,
                  ),
                  sender:
                      senderPart && senderDescription
                          ? wholeLinkPayload(
                                senderValues,
                                senderEdited,
                                senderDescription,
                                interfaceName,
                                senderPart.values,
                            )
                          : {},
              };
        previewWhole = whole !== undefined;
        preview = linkWritePreview(receiverPart, senderPart, pairs, whole);
        previewOpen = true;
    }

    /**
     * Issue #124 for a link paramset. The user's complaint was about links specifically - three
     * direct links meant three waits - so this is the entry point that matters most: the payload
     * of both directions goes into the change set and nothing is sent.
     */
    function stage(): void {
        const payload = preview;
        if (!payload) {
            return;
        }
        const values = linkWriteValues(payload);
        if (values.receiverToSender === undefined && values.senderToReceiver === undefined) {
            return;
        }
        const pairs = links();
        stores.changeSet.stage({
            kind: 'linkParamset',
            interfaceName,
            title: `LINK — ${stores.nameOf(sender)} → ${stores.nameOf(receiver)}`,
            links: pairs,
            values,
            changedOnly,
            calls: [...(payload.calls ?? [])],
            lines: payload.entries.map((entry) => ({
                label: entry.side === 'sender' ? `${t('Sender')}: ${entry.param}` : entry.param,
                from: entry.from,
                to: entry.to,
            })),
        });
        previewOpen = false;
        open = false;
    }

    async function write(): Promise<void> {
        const payload = preview;
        if (!payload) {
            return;
        }
        const values = linkWriteValues(payload);
        if (values.receiverToSender === undefined && values.senderToReceiver === undefined) {
            return;
        }
        const written = await stores.paramsets.putLink(interfaceName, links(), values, {changedOnly});
        results = written;
        // task 113: what went out for the link on screen - the whole paramset unless `changedOnly`
        const sentTo = (owner: string, peer: string, fallback: ParamsetWrite): ParamsetWrite =>
            written.find((result) => result.address === owner && result.peer === peer)?.sent ?? fallback;
        // `ok` means nothing on BidCos: read back what the interface really stored (task 6), on
        // each end that was written (B-87: the sender's too, or its form keeps the old values)
        const back: ReadBackEntry[] = [];
        if (values.receiverToSender !== undefined) {
            const reread = await stores.paramsets.read(interfaceName, receiver, sender);
            if (reread && receiverDescription) {
                back.push(
                    ...linkReadBack(
                        sentTo(receiver, sender, values.receiverToSender),
                        values.receiverToSender,
                        receiverValues,
                        reread,
                        receiverDescription,
                    ).map((entry) => ({...entry, side: 'receiver' as const})),
                );
                receiverValues = reread;
                edited = {};
            }
        }
        if (values.senderToReceiver !== undefined) {
            const reread = await stores.paramsets.read(interfaceName, sender, receiver);
            if (reread && senderDescription) {
                back.push(
                    ...linkReadBack(
                        sentTo(sender, receiver, values.senderToReceiver),
                        values.senderToReceiver,
                        senderValues,
                        reread,
                        senderDescription,
                    ).map((entry) => ({...entry, side: 'sender' as const})),
                );
                senderValues = reread;
                senderEdited = {};
            }
        }
        readBack = back;
        if (written.length > 0 && written.every((result) => result.ok) && !readBack.some((entry) => entry.differs)) {
            previewOpen = false;
        }
    }
</script>

<Dialog
    bind:open
    {title}
    width="960px"
    height="min(640px, calc(100vh - 32px))"
    minWidth={560}
    minHeight={320}
    testId="link-paramset-dialog"
>
    {#if loading && !receiverDescription}
        <p>{t('Loading Homematic Manager...')}</p>
    {:else if !receiverDescription}
        <p data-testid="link-paramset-failed">{t('No data')}</p>
    {:else}
        <div class="hmm-link-info">
            <label>
                <span>{t('Name')}</span>
                <input class="hmm-input" bind:value={linkName} data-testid="link-name" />
            </label>
            <label>
                <span>DESCRIPTION</span>
                <input class="hmm-input" bind:value={linkDescription} data-testid="link-description" />
            </label>
            <button type="button" class="hmm-button" data-testid="link-info-save" onclick={() => void saveInfo()}
                >{t('Apply')}</button
            >
            {#if infoHasKeys}
                <p class="hmm-link-info-shown" data-testid="link-info-shown">
                    {t('Shown as: {text}', {
                        text: [linkName, linkDescription]
                            .filter((text) => text !== '')
                            .map((text) => stores.meta.webuiText(text))
                            .join(' · '),
                    })}
                </p>
            {/if}
        </div>

        {#if targetOptions.length > 0}
            <div class="hmm-link-targets">
                <MultiSelect
                    options={targetOptions}
                    bind:selected={targets}
                    label={t('Please choose one or more links')}
                    placeholder={t('Please choose one or more links')}
                    filterLabel={t('Filter')}
                    checkAllLabel={t('Check all')}
                    uncheckAllLabel={t('Uncheck all')}
                    summary={(chosen) => t('{count} links', {}, chosen.length)}
                    testId="link-targets"
                />
            </div>
        {/if}

        <!--
            Task 113: a link paramset goes out whole by default, as the CCU's WebUI writes it; the box
            is the way back to "only what changed", remembered in this browser.
        -->
        <label
            class="hmm-link-option"
            title={t('By default a link is written with all its parameters, as the CCU does')}
        >
            <input
                type="checkbox"
                checked={changedOnly}
                data-testid="link-changed-only"
                onchange={(event) => stores.app.setLinkChangedOnly(event.currentTarget.checked)}
            />
            <span>{t('Send only the changed parameters')}</span>
        </label>

        <!-- Task 64: an internal key is the channel's link with itself; there is one paramset, the receiver's -->
        {#if sender !== receiver}
            <section class="hmm-link-section">
                <h4>
                    <button
                        type="button"
                        class="hmm-link-toggle"
                        aria-expanded={senderOpen}
                        data-testid="link-sender-toggle"
                        onclick={() => (senderToggled = !senderOpen)}>{senderOpen ? '−' : '+'}</button
                    >
                    {t('Sender')}: {stores.nameOf(sender)} ({sender})
                </h4>
                {#if senderOpen}
                    {#if senderForm?.kind === 'storm'}
                        <div class="hmm-link-row">
                            <label>
                                <span>{t('Sender profile')}</span>
                                <select
                                    class="hmm-select"
                                    data-testid="link-sender-profile"
                                    value={String(senderProfile)}
                                    onchange={(event) => chooseSenderProfile(Number(event.currentTarget.value))}
                                >
                                    {#each [STORM_EXPERT, STORM_THRESHOLD] as id (id)}
                                        <option value={String(id)}
                                            >{stores.i18n.language === 'de'
                                                ? STORM_PROFILE_NAMES[id]?.de
                                                : STORM_PROFILE_NAMES[id]?.en}</option
                                        >
                                    {/each}
                                </select>
                            </label>
                        </div>
                    {/if}
                    {#if senderForm && senderEasy && senderDescription}
                        <SenderEasyForm
                            form={senderForm}
                            {senderDeviceType}
                            channelType={senderType}
                            description={senderDescription}
                            values={senderCurrent}
                            changed={(param) => Object.prototype.hasOwnProperty.call(senderEdited, param)}
                            onchange={changeSender}
                        />
                    {:else}
                        <div class="hmm-link-list hmm-param-table" data-testid="link-sender-params">
                            {#each senderFields as field (field.name)}
                                <ParameterRow
                                    {field}
                                    value={valueOf(field, senderValues, senderEdited)}
                                    label={stores.meta.parameterLabel(field.name, senderType)}
                                    help={stores.meta.parameterHelp(field.name, senderType)}
                                    changed={Object.prototype.hasOwnProperty.call(senderEdited, field.name)}
                                    valueLabel={(entry) => stores.meta.valueLabel(field.name, entry, senderType)}
                                    presetLabel={(key) => stores.meta.uiLabel(key)}
                                    onchange={(value) => (senderEdited = {...senderEdited, [field.name]: value})}
                                />
                            {/each}
                        </div>
                    {/if}
                {/if}
            </section>
        {/if}

        <section class="hmm-link-section">
            <h4>{t('Receiver')}: {stores.nameOf(receiver)} ({receiver})</h4>

            <!--
                Three stacked blocks, not one long flex row (D-34): the profile picker, the
                profile's description *underneath* the picker it explains, and the template
                controls. As one row the description sat to the right of the selector and the last
                two buttons were pushed out of the dialog.
            -->
            <div class="hmm-link-profile">
                <div class="hmm-link-row">
                    <span class="hmm-link-summary" data-testid="link-summary">
                        <span class="hmm-link-summary-label">{t('Profile')}:</span>
                        {#if linkView}
                            <LinkSummary view={linkView} />
                        {:else}
                            <span>{profile ? profileLabel(profile, stores.i18n.language) : '—'}</span>
                        {/if}
                    </span>
                    <label class="hmm-link-expert">
                        <input type="checkbox" bind:checked={expert} data-testid="link-expert" />
                        <span>{t('Expert view')}</span>
                    </label>
                </div>

                {#if linkView}
                    <!-- Task 135: the profiles as cards; choosing one applies its values, nothing is written yet -->
                    <div class="hmm-link-profiles" data-testid="link-profile" data-value={String(profileId)}>
                        <ProfilePicker
                            offered={linkView.offered}
                            selected={profileId === EXPERT_PROFILE_ID ? undefined : profileId}
                            custom={linkView.custom && linkView.profile === undefined}
                            customLabel={linkView.summaryParts.profile}
                            label={t('Profile')}
                            onselect={chooseProfile}
                        />
                    </div>
                {/if}

                <div class="hmm-link-row">
                    <!--
                    Issue #21: the profile of the metadata plus the values it was tuned to, under a
                    name. Only templates of the same description identity are offered; applying one
                    fills the form and writes nothing.
                -->
                    <label>
                        <span>{t('Template')}</span>
                        <select
                            class="hmm-select"
                            data-testid="link-template"
                            disabled={templates.length === 0}
                            value={templateChoice}
                            onchange={(event) => {
                                templateChoice = event.currentTarget.value;
                                applyTemplate(templateChoice);
                            }}
                        >
                            <option value=""
                                >{templates.length === 0
                                    ? t('No template for this pair of channel types')
                                    : t('Apply template')}</option
                            >
                            {#each templates as entry (entry.name)}
                                <option value={entry.name}
                                    >{entry.name}{entry.profileName === undefined
                                        ? ''
                                        : ` — ${entry.profileName}`}</option
                                >
                            {/each}
                        </select>
                    </label>
                    <label>
                        <span>{t('Template name')}</span>
                        <input class="hmm-input" bind:value={templateName} data-testid="link-template-name" />
                    </label>
                    <button
                        type="button"
                        class="hmm-button"
                        disabled={templateName.trim() === '' || templateIdentity === ''}
                        data-testid="link-template-save"
                        onclick={() => void saveTemplate()}>{t('Save as template')}</button
                    >
                    <button
                        type="button"
                        class="hmm-button"
                        disabled={templateChoice === ''}
                        data-testid="link-template-delete"
                        onclick={() => {
                            const name = templateChoice;
                            templateChoice = '';
                            void stores.links.removeTemplate(name, templateIdentity);
                        }}>{t('Delete template')}</button
                    >
                </div>
            </div>

            {#if expert && easyParams.size > 0}
                <p class="hmm-link-hint" data-testid="link-easy-legend">
                    <span class="hmm-link-easy-swatch" aria-hidden="true"></span>{t(
                        'Marked: the parameters the easy mode of this profile shows',
                    )}
                </p>
            {:else if !expert && !easyGroups && profile && profile.id !== EXPERT_PROFILE_ID}
                <p class="hmm-link-hint" data-testid="link-easy-unknown">
                    {t(
                        "The CCU's form for this profile is not known here: every parameter is shown, the ones the profile fixes greyed out.",
                    )}
                </p>
            {/if}
            <div class="hmm-link-list hmm-param-table" data-testid="link-receiver-params">
                {#if easyGroups && receiverDescription}
                    <div class="hmm-link-simple hmm-param-table-wide" data-testid="link-easy-form">
                        <ParameterForm
                            groups={easyGroups}
                            description={receiverDescription}
                            values={current}
                            onchange={(writes) => (edited = {...edited, ...writes})}
                            idPrefix="link-easy"
                            showIds
                        />
                    </div>
                {:else}
                    {#each fields as field (field.name)}
                        <div
                            class="hmm-link-easy-mark hmm-param-table-span"
                            class:hmm-link-easy-marked={easyParams.has(field.name)}
                        >
                            <ParameterRow
                                {field}
                                value={valueOf(field, receiverValues, edited)}
                                label={stores.meta.parameterLabel(field.name, receiverType)}
                                help={stores.meta.parameterHelp(field.name, receiverType)}
                                changed={Object.prototype.hasOwnProperty.call(edited, field.name)}
                                disabled={field.fixedByProfile}
                                valueLabel={(entry) => stores.meta.valueLabel(field.name, entry, receiverType)}
                                presetLabel={(key) => stores.meta.uiLabel(key)}
                                onchange={(value) => (edited = {...edited, [field.name]: value})}
                            />
                        </div>
                    {/each}
                {/if}
            </div>
        </section>

        {#if results.length > 0}
            <ul class="hmm-link-results" data-testid="link-results">
                {#each results as result (`${result.address}-${result.peer ?? ''}`)}
                    <li class:hmm-link-failed={!result.ok}>
                        <span class="hmm-mono">{result.address}</span>
                        {result.ok ? '✔' : `✕ ${result.faultString ?? ''}`}
                    </li>
                {/each}
            </ul>
        {/if}
    {/if}

    {#snippet buttons()}
        <button type="button" class="hmm-button" onclick={() => (open = false)}>{t('Close')}</button>
        <button
            type="button"
            class="hmm-button"
            disabled={!receiverDescription}
            data-testid="link-preview"
            onclick={openPreview}>{t('Preview')}</button
        >
    {/snippet}
</Dialog>

<WritePreviewDialog
    bind:open={previewOpen}
    {preview}
    paramset="LINK"
    countText={previewCount}
    {results}
    {readBack}
    writing={stores.paramsets.writing}
    onstage={stage}
    onconfirm={() => void write()}
/>

<style>
    .hmm-link-hint {
        margin: 4px 0;
        font-size: var(--hmm-font-size-small);
        color: var(--hmm-fg-muted);
    }

    /* Task 62: in the expert view, the rows the easy mode shows - a bar and a tinted background,
       unlike the accent background of a changed row */
    .hmm-link-easy-marked {
        background: var(--hmm-bg-sunken);
        box-shadow: inset 3px 0 0 var(--hmm-accent);
    }

    .hmm-link-easy-swatch {
        display: inline-block;
        width: 12px;
        height: 12px;
        margin-right: 6px;
        vertical-align: -1px;
        background: var(--hmm-bg-sunken);
        box-shadow: inset 3px 0 0 var(--hmm-accent);
        border: 1px solid var(--hmm-border-muted);
    }

    .hmm-link-info {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: flex-end;
        padding-bottom: 6px;
        border-bottom: 1px solid var(--hmm-border);
    }

    .hmm-link-info-shown {
        flex: 1 0 100%;
        margin: 0;
        color: var(--hmm-fg-muted);
        font-size: 0.85em;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .hmm-link-info label {
        display: flex;
        flex-direction: column;
        gap: 2px;
        flex: 1 1 auto;
    }

    .hmm-link-targets {
        padding: 6px 0;
    }

    .hmm-link-option {
        display: flex;
        align-items: center;
        gap: 4px;
        padding-top: 4px;
    }

    .hmm-link-section h4 {
        margin: 8px 0 4px;
    }

    .hmm-link-toggle {
        width: 18px;
        height: 18px;
        padding: 0;
        border: 1px solid var(--hmm-border);
        border-radius: 2px;
        background: var(--hmm-bg);
        cursor: pointer;
        line-height: 1;
    }

    .hmm-link-profile {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-bottom: 6px;
    }

    .hmm-link-row {
        display: flex;
        align-items: center;
        gap: 12px;
        /* Nothing leaves the dialog sideways: a narrow window puts the template controls on a
           second line instead of pushing the last button past the right edge. */
        flex-wrap: wrap;
        min-width: 0;
    }

    .hmm-link-row label {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .hmm-link-expert {
        white-space: nowrap;
    }

    /* Task 135: the link's summary in one line, truncated with the whole sentence as its tooltip */
    .hmm-link-summary {
        display: flex;
        align-items: baseline;
        gap: 6px;
        flex: 1 1 auto;
        min-width: 0;
    }

    .hmm-link-summary-label {
        flex: none;
    }

    .hmm-link-simple {
        padding: 6px 0;
        --hmm-form-label-width: min(240px, 40%);
    }

    .hmm-link-list {
        flex: 1 1 auto;
        /* Shrinks, but never away: a tall device editor above it makes the body scroll
           instead of squeezing the list to nothing. */
        min-height: 120px;
        overflow-y: auto;
        overflow-x: hidden;
    }

    .hmm-link-results {
        margin: 6px 0 0;
        padding-left: 18px;
        color: var(--hmm-ok);
    }

    .hmm-link-failed {
        color: var(--hmm-error);
    }
</style>
