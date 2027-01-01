import {
    paramsetIdentity,
    type DeviceDescription,
    type Paramset,
    type ParamsetDescription,
    type ParamsetWrite,
    type RpcValue,
    type RpcWriteValue,
    type Transport,
    type ValueState,
    type WriteOptions,
    type WriteResult,
} from '@homematic-manager/core';

import type {ParamsetContent} from '../util/deviceGrid.js';
import {serviceMessageParameters} from '../util/paramsetForm.js';

import {toApiRequestError} from '../transport/error.js';

import type {NoticesStore} from './NoticesStore.svelte.js';
import {readSuppressed, writeSuppressed} from './suppression.js';

/**
 * What counts as content of a description: any parameter, or - for the suppression rows the MASTER
 * dialog of an HmIP channel 0 draws from VALUES (task 26) - a service-message parameter.
 */
export type ContentMeasure = 'parameters' | 'service-messages';

/** Cache key of a description or a value set. */
function key(interfaceName: string, address: string, paramset: string): string {
    return `${interfaceName}|${address}|${paramset}`;
}

/**
 * B-33: what the content of a paramset is kept under - its identity (interface, device type,
 * firmware, version, channel type, paramset), so that every channel of the same kind shares one
 * answer. A channel whose device is not in the index has no identity and gets the address key.
 */
function contentKey(
    interfaceName: string,
    description: DeviceDescription,
    paramset: string,
    parent: DeviceDescription | undefined,
): string {
    try {
        return paramsetIdentity(interfaceName, description, paramset, parent);
    } catch {
        return key(interfaceName, description.ADDRESS, paramset);
    }
}

/**
 * Paramset descriptions, paramset values and the writes.
 *
 * Descriptions are cached here as well as in the backend (which keys them by the description
 * identity), because a dialog asks for the same one on every open and a `getParamsetDescription`
 * of a sleeping BidCos device is not free. Values are never cached across opens: a paramset the
 * dialog shows must be what the device holds now, otherwise the changed-only diff compares against
 * a stale reading and sends parameters nobody touched - which is exactly the failure mode of #98.
 */
export class ParamsetStore {
    descriptions = $state<Record<string, ParamsetDescription>>({});
    loading = $state(false);
    /** The results of the last write, one per target; the dialog shows them under the form. */
    results = $state<WriteResult[]>([]);
    writing = $state(false);
    /** B-33: per paramset identity, what its description holds (see {@link contentOf}). */
    contents = $state<Record<string, ParamsetContent>>({});

    readonly #transport: Transport;
    readonly #notices: NoticesStore;
    /** The identities whose description is being asked for; plain, only `contentOf` reads it. */
    #probing: string[] = [];

    constructor(transport: Transport, notices: NoticesStore) {
        this.#transport = transport;
        this.#notices = notices;
    }

    description(interfaceName: string, address: string, paramset: string): ParamsetDescription | undefined {
        return this.descriptions[key(interfaceName, address, paramset)];
    }

    /** `getParamsetDescription`, cached. `undefined` when the interface refused. */
    async describe(interfaceName: string, address: string, paramset: string): Promise<ParamsetDescription | undefined> {
        const cacheKey = key(interfaceName, address, paramset);
        const cached = this.descriptions[cacheKey];
        if (cached) {
            return cached;
        }
        try {
            const description = await this.#transport.request('paramset.description', interfaceName, address, paramset);
            this.descriptions = {...this.descriptions, [cacheKey]: description};
            return description;
        } catch (error) {
            this.#notices.fromError(error, `getParamsetDescription ${address} ${paramset}`);
            return undefined;
        }
    }

    /**
     * B-33: whether the description of a paramset an object lists has parameters - what decides if
     * the device grid offers it. `undefined` while that is not known yet.
     *
     * The first question for an identity starts one `getParamsetDescription` (the backend answers
     * it from its own identity cache when it can); every other object of the same kind gets the
     * same answer without a request. The request starts in a microtask, because this is asked while
     * the grid renders, and a render must not change state. A failure is kept as `failed` and
     * raises no notice: nobody asked for this description, and the dialog reports the failure when
     * somebody does.
     */
    contentOf(
        interfaceName: string,
        description: DeviceDescription,
        paramset: string,
        parent: DeviceDescription | undefined,
        measure: ContentMeasure = 'parameters',
    ): ParamsetContent | undefined {
        const identity = `${contentKey(interfaceName, description, paramset, parent)}#${measure}`;
        const known = this.contents[identity];
        if (known !== undefined || this.#probing.includes(identity)) {
            return known;
        }
        this.#probing.push(identity);
        const address = description.ADDRESS;
        queueMicrotask(() => {
            void this.#probe(identity, interfaceName, address, paramset, measure);
        });
        return undefined;
    }

    async #probe(
        identity: string,
        interfaceName: string,
        address: string,
        paramset: string,
        measure: ContentMeasure,
    ): Promise<void> {
        let content: ParamsetContent;
        try {
            const description =
                this.descriptions[key(interfaceName, address, paramset)] ??
                (await this.#transport.request('paramset.description', interfaceName, address, paramset));
            const names =
                measure === 'service-messages' ? serviceMessageParameters(description) : Object.keys(description);
            content = names.length === 0 ? 'empty' : 'parameters';
        } catch {
            content = 'failed';
        }
        this.#probing = this.#probing.filter((entry) => entry !== identity);
        this.contents = {...this.contents, [identity]: content};
    }

    /** `getParamset`. Never cached - see the note on the class. */
    async read(interfaceName: string, address: string, paramset: string): Promise<Paramset | undefined> {
        try {
            return await this.#transport.request('paramset.get', interfaceName, address, paramset);
        } catch (error) {
            this.#notices.fromError(error, `getParamset ${address} ${paramset}`);
            return undefined;
        }
    }

    /**
     * `getParamset` for something nobody asked for by name (task 112: the device modes the link
     * dialog's channel filter looks at): a failure is `undefined` and raises no notice.
     */
    async readQuietly(interfaceName: string, address: string, paramset: string): Promise<Paramset | undefined> {
        try {
            return await this.#transport.request('paramset.get', interfaceName, address, paramset);
        } catch {
            return undefined;
        }
    }

    /** Loads description and values together - what opening the dialog needs. */
    /**
     * Task 64: `getParamsetId(address, MASTER)`; `''` where the interface has none or on a failure.
     * Task 108: `LINK` for a link receiver's easy-mode key.
     */
    async paramsetId(
        interfaceName: string,
        address: string,
        paramsetType: 'MASTER' | 'LINK' = 'MASTER',
    ): Promise<string> {
        try {
            return paramsetType === 'MASTER'
                ? await this.#transport.request('paramset.id', interfaceName, address)
                : await this.#transport.request('paramset.id', interfaceName, address, paramsetType);
        } catch {
            return '';
        }
    }

    /** Task 75: the channel's `channelMode` metadata (blind, shutter); `''` where unset or on a failure. */
    async channelMode(interfaceName: string, address: string): Promise<string> {
        try {
            return await this.#transport.request('channel.mode', interfaceName, address);
        } catch {
            return '';
        }
    }

    async open(
        interfaceName: string,
        address: string,
        paramset: string,
    ): Promise<{description: ParamsetDescription; values: Paramset} | undefined> {
        this.loading = true;
        try {
            const [description, values] = await Promise.all([
                this.describe(interfaceName, address, paramset),
                this.read(interfaceName, address, paramset),
            ]);
            if (!description) {
                return undefined;
            }
            return {description, values: values ?? {}};
        } finally {
            this.loading = false;
        }
    }

    /**
     * Description and values of one of several addresses that are read one after another: a failure is the answer, not
     * a notice, so the address that failed can say so in its own place. The values of an empty description are not
     * asked for.
     */
    async openQuietly(
        interfaceName: string,
        address: string,
        paramset: string,
    ): Promise<{description: ParamsetDescription; values: Paramset} | {error: string}> {
        const cacheKey = key(interfaceName, address, paramset);
        try {
            let description = this.descriptions[cacheKey];
            if (!description) {
                description = await this.#transport.request('paramset.description', interfaceName, address, paramset);
                this.descriptions = {...this.descriptions, [cacheKey]: description};
            }
            if (Object.keys(description).length === 0) {
                return {description, values: {}};
            }
            return {
                description,
                values: await this.#transport.request('paramset.get', interfaceName, address, paramset),
            };
        } catch (error) {
            return {error: toApiRequestError(error).message};
        }
    }

    /**
     * `putParamset` on one or more channels. The backend computes the changed-only payload again
     * from its own reading (task 6), so what is sent here is the edited values, not a diff.
     */
    async put(
        interfaceName: string,
        addresses: string[],
        paramset: string,
        values: ParamsetWrite,
        options?: WriteOptions,
    ): Promise<WriteResult[]> {
        this.writing = true;
        try {
            const results = await this.#transport.request(
                'paramset.put',
                interfaceName,
                addresses,
                paramset,
                values,
                options,
            );
            this.results = results;
            return results;
        } catch (error) {
            this.#notices.fromError(error, `putParamset ${paramset}`);
            this.results = [];
            return [];
        } finally {
            this.writing = false;
        }
    }

    /** The LINK variant, keyed by direction. */
    async putLink(
        interfaceName: string,
        links: Array<{sender: string; receiver: string}>,
        values: {senderToReceiver?: ParamsetWrite; receiverToSender?: ParamsetWrite},
        options?: WriteOptions,
    ): Promise<WriteResult[]> {
        this.writing = true;
        try {
            const results = await this.#transport.request('paramset.putLink', interfaceName, links, values, options);
            this.results = results;
            return results;
        } catch (error) {
            this.#notices.fromError(error, 'putParamset LINK');
            this.results = [];
            return [];
        } finally {
            this.writing = false;
        }
    }

    /**
     * Task 122: a command of datapoints that go together (`MANUAL_SELF_CALIBRATION` with its level
     * and duration) as one `putParamset` on the channel's VALUES, exactly as given (the backend's
     * `command` write: nothing read first, nothing dropped as unchanged). `true` when the interface
     * took it; a failure is a notice. Leaves {@link results} alone - it is no edit of the dialog's.
     */
    async command(interfaceName: string, address: string, values: ParamsetWrite): Promise<boolean> {
        const context = `putParamset ${address} VALUES ${Object.keys(values).join(', ')}`;
        try {
            const [result] = await this.#transport.request('paramset.put', interfaceName, [address], 'VALUES', values, {
                command: true,
            });
            if (result?.ok === true && result.skipped !== true) {
                return true;
            }
            const reason = result?.problems.map((problem) => problem.message).join('; ') || 'not sent';
            this.#notices.push('error', `${context}: ${reason}`);
            return false;
        } catch (error) {
            this.#notices.fromError(error, context);
            return false;
        }
    }

    /** One datapoint, the button next to a VALUES row. */
    async setValue(interfaceName: string, address: string, parameter: string, value: RpcWriteValue): Promise<boolean> {
        try {
            await this.#transport.request('value.set', interfaceName, address, parameter, value);
            return true;
        } catch (error) {
            this.#notices.fromError(error, `setValue ${address} ${parameter}`);
            return false;
        }
    }

    /**
     * `getValue`; `undefined` on a failure. `quiet` raises no notice for it - for a caller to whom
     * an unreadable value is an answer (hmipserver's -5 for a value it does not know yet, #172).
     */
    async getValue(
        interfaceName: string,
        address: string,
        parameter: string,
        options: {quiet?: boolean} = {},
    ): Promise<RpcValue | undefined> {
        try {
            return await this.#transport.request('value.get', interfaceName, address, parameter);
        } catch (error) {
            if (!options.quiet) {
                this.#notices.fromError(error, `getValue ${address} ${parameter}`);
            }
            return undefined;
        }
    }

    /**
     * Task 82 (task 68): the state store's times of a channel's VALUES on a remote openccu-lite
     * connection - `{}` on a CCU, and on a failure, which only means the rows show no times.
     */
    async valueStates(interfaceName: string, address: string): Promise<Record<string, ValueState>> {
        try {
            return await this.#transport.request('paramset.valueStates', interfaceName, address);
        } catch {
            return {};
        }
    }

    /**
     * Task 68: the events of one channel, datapoint and value, while a VALUES dialog shows the
     * system's times for it. Answers the function that ends the subscription.
     */
    onChannelEvent(
        interfaceName: string,
        address: string,
        handler: (datapoint: string, value: RpcValue) => void,
    ): () => void {
        return this.#transport.on('rpc.event', (record) => {
            if (
                record.method === 'event' &&
                record.interfaceName === interfaceName &&
                record.address === address &&
                record.datapoint !== undefined &&
                record.value !== undefined
            ) {
                handler(record.datapoint, record.value);
            }
        });
    }

    /**
     * Task 26 (openccu-lite 28.9): the service parameters of a channel whose messages the HmIP
     * server suppresses - eQ-3's `getSuppressedServiceMessages`, HmIP only. `undefined` when the
     * interface does not offer the method (BidCos, Homegear): the dialog then shows nothing, and
     * no notice is raised for what is simply not there.
     */
    async suppressedServiceMessages(interfaceName: string, address: string): Promise<string[] | undefined> {
        return readSuppressed(this.#transport, interfaceName, address);
    }

    /**
     * `suppressServiceMessages(channelAddress, parameter, suppress)`: `parameter` is one with the
     * service flag, or `''` for every service parameter of the channel. Suppression works by the
     * interface reporting a value that raises no message (`UNREACH` becomes `false`).
     */
    async suppressServiceMessages(
        interfaceName: string,
        address: string,
        parameter: string,
        suppress: boolean,
    ): Promise<boolean> {
        try {
            await writeSuppressed(this.#transport, interfaceName, address, parameter, suppress);
            return true;
        } catch (error) {
            this.#notices.fromError(error, `suppressServiceMessages ${address} ${parameter || '*'}`);
            return false;
        }
    }

    clearResults(): void {
        this.results = [];
    }
}
