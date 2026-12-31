/**
 * One RPC client per interface process: XML-RPC over HTTP(S) or eQ-3's binary BIN-RPC.
 *
 * Three things this adds over calling the libraries directly.
 *
 * **Promises with a timeout.** `binrpc` has a response timeout of its own, `homematic-xmlrpc` has
 * none at all - a CCU that accepts the TCP connection and then says nothing leaves the callback
 * pending forever, which is how 2.x's RPC dialog could sit on "in progress" until the app was
 * killed. Every call here rejects after `timeoutMs`.
 *
 * **One fault shape.** `homematic-xmlrpc` throws an `Error` carrying `faultCode`/`faultString`;
 * `binrpc` decodes a fault (message type `0xff`) into an ordinary result struct with those two
 * fields and does not tell the caller that it was a fault. Both become a `BackendError` with
 * `kind: 'rpc'` and the fault code intact.
 *
 * **A socket that is really there.** `binrpc` reconnects from a timer 2.5 s after its socket
 * died, and destroys whatever socket it holds on the way; a call in between writes into a
 * destroyed stream, which node answers with `Cannot call write after a stream was destroyed`
 * instead of the real reason. See {@link createTransport} - the timer is off and the socket is
 * replaced before a call needs it.
 *
 * **ISO-8859-1.** The interface processes speak ISO-8859-1 and their XML carries no encoding
 * declaration, so `responseEncoding: 'latin1'` is set on every XML-RPC client; without it a `°C`
 * unit arrives as the replacement character, which is the mojibake 2.x showed and which
 * `unitLabel()` in the core still repairs. See the README for what remains broken in the libraries
 * (BIN-RPC decodes strings as UTF-8, and both request paths write UTF-8).
 */

import binrpc from 'binrpc';
import xmlrpc from 'homematic-xmlrpc';

import type {ExplicitDouble, RpcOrigin, RpcProtocol, RpcValue} from '@homematic-manager/core';

import {BackendError, connectionError, isRpcFault, rpcFaultError} from '../errors.js';
import {withTimeout} from '../util/net.js';

/**
 * What may be sent to an interface: everything an answer can carry, plus the explicit-double
 * wrapper both encoders understand. A paramset payload is full of them, and an interface that gets
 * an integer where it expects a double answers with a type fault.
 */
export type RpcOutValue = boolean | number | string | ExplicitDouble | RpcOutValue[] | {[key: string]: RpcOutValue};

/** What the RPC log records for one call - every call, task 48. */
export interface RpcCallRecord {
    readonly interfaceName: string;
    readonly method: string;
    readonly params: RpcOutValue[];
    readonly ok: boolean;
    readonly result?: RpcValue;
    readonly error?: string;
    readonly durationMs: number;
    /** Milliseconds since epoch. */
    readonly timestamp: number;
    /** Who asked: the console, a UI action, or the backend on its own. */
    readonly origin: RpcOrigin;
}

/** Per-call options of {@link RpcClient.call}. */
export interface RpcCallOptions {
    /** The origin of this call, when the caller knows it better than the client's resolver does. */
    readonly origin?: RpcOrigin;
    /** How long this call may take, for a method that is known to need longer than the client's limit. */
    readonly timeoutMs?: number;
}

/** Anything that answers `methodCall`; the tests pass a fake instead of a socket. */
export interface RpcTransport {
    methodCall(
        method: string,
        params: RpcOutValue[],
        callback: (error: Error | null | undefined, value?: RpcValue) => void,
    ): void;
    /** Not every library has one; the client closes what it can. */
    close?: () => void;
}

export interface RpcClientOptions {
    /** The interface name, for error messages and the call log. */
    readonly name: string;
    readonly host: string;
    readonly port: number;
    readonly protocol: RpcProtocol;
    readonly path?: string;
    readonly tls?: boolean;
    readonly auth?: {readonly user: string; readonly password: string} | undefined;
    /** How long a call may take before it rejects with `kind: 'connection'`. */
    readonly timeoutMs?: number;
    /** Encoding of an XML-RPC answer; `latin1` unless a test says otherwise. */
    readonly encoding?: string;
    /** A CCU's TLS certificate is self-signed, so this is false by default. */
    readonly rejectUnauthorized?: boolean;
    /** Called for every finished call - the RPC log hangs off it. */
    readonly onCall?: (record: RpcCallRecord) => void;
    /**
     * The origin of a call that names none: the backend answers from its request context (task
     * 48). Without a resolver every call is `background`, which is right for a client on its own.
     */
    readonly originOf?: () => RpcOrigin;
    /** Injected by the tests in place of the real libraries. */
    readonly createTransport?: (options: RpcClientOptions) => RpcTransport;
}

export const DEFAULT_RPC_TIMEOUT_MS = 20_000;

/** The interface processes answer in ISO-8859-1; Node's `latin1` is exactly that. */
export const INTERFACE_ENCODING = 'latin1';

function createTransport(options: RpcClientOptions): RpcTransport {
    if (options.protocol === 'binrpc') {
        const client = binrpc.createClient({
            host: options.host,
            port: options.port,
            responseTimeout: options.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS,
        });
        /*
         * No timer-driven reconnect. `binrpc` schedules one 2.5 s after its socket dies - from the
         * socket's `error`, `end` *and* `close` handlers, and every reconnect destroys the current
         * socket, which makes its old handlers fire and schedule more. Measured against a refused
         * port: 2 connection attempts in the first 4 s, 90 after half a minute, 377 after a
         * minute, for one interface that is not there. And in the window between the death and the
         * reconnect - which for a refused port is practically all of it - a call writes into a
         * destroyed stream and gets `Cannot call write after a stream was destroyed` back, so the
         * caller never learns that the port is closed. That is the line the lab saw on the
         * resubscribe after an idle unsubscribe (D-31, task 17): `BidCos-Wired: init failed:
         * Cannot call write after a stream was destroyed`, on a box that has no wired gateway.
         *
         * `reconnectTimeout: 0` in the options cannot do it (`options.reconnectTimeout || 2500`),
         * and the field is not in the library's type - but the handlers read it on every reconnect.
         */
        (client as unknown as {reconnectTimeout: number}).reconnectTimeout = 0;
        let closed = false;
        /**
         * A live socket for the next call: reconnecting here means the failure a caller sees is the
         * connection's own (`ECONNREFUSED`, a timeout), which is what `isConnectionRefused()` and
         * the interface back-off are built on. A socket that is still connecting is left alone -
         * it is writable, and the library's write queues behind it.
         */
        const ensureSocket = (): void => {
            if (closed) {
                return;
            }
            const {socket} = client;
            if (socket.destroyed || !socket.writable) {
                client.connect();
            }
        };
        return {
            methodCall: (method, params, callback) => {
                ensureSocket();
                client.methodCall(method, params as never, callback);
            },
            close: () => {
                closed = true;
                // `closed` and the disabled timer above should be enough; the handlers still go
                // first, because the library reconnects from the socket's own close/end/error
                // handlers and a closed client that dials again is very hard to see
                const {socket} = client;
                socket.removeAllListeners();
                socket.on('error', () => undefined);
                socket.destroy();
                client.connect = () => undefined;
            },
        };
    }
    const clientOptions = {
        host: options.host,
        port: options.port,
        path: options.path ?? '/',
        responseEncoding: options.encoding ?? INTERFACE_ENCODING,
        rejectUnauthorized: options.rejectUnauthorized ?? false,
        // B-44: one connection per call, closed after the answer. Node's agent keeps sockets alive
        // since Node 19, and the CCU's Java interface process (VirtualDevices, HmIP on its host)
        // closes a connection after each answer without saying so: the next call on the pooled
        // socket failed with "socket hang up" - every listDevices after the init. 2.x ran on a
        // Node without the pool and never reused a socket either.
        agent: false as const,
        headers: {Connection: 'close'},
        ...(options.auth ? {basic_auth: {user: options.auth.user, pass: options.auth.password}} : {}),
    };
    const client = options.tls === true ? xmlrpc.createSecureClient(clientOptions) : xmlrpc.createClient(clientOptions);
    return {
        methodCall: (method, params, callback) => {
            client.methodCall(method, params as never, callback);
        },
    };
}

/** A promise-shaped RPC client for one interface process. */
export class RpcClient {
    readonly name: string;
    readonly host: string;
    readonly port: number;
    readonly protocol: RpcProtocol;

    readonly #transport: RpcTransport;
    readonly #timeoutMs: number;
    readonly #onCall: (record: RpcCallRecord) => void;
    readonly #originOf: () => RpcOrigin;
    #closed = false;

    constructor(options: RpcClientOptions) {
        this.name = options.name;
        this.host = options.host;
        this.port = options.port;
        this.protocol = options.protocol;
        this.#timeoutMs = options.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;
        this.#onCall = options.onCall ?? (() => undefined);
        this.#originOf = options.originOf ?? (() => 'background');
        this.#transport = (options.createTransport ?? createTransport)(options);
    }

    /** A short description for error messages: `HmIP-RF (ccu.lan:2010, xmlrpc)`. */
    get description(): string {
        return `${this.name} (${this.host}:${String(this.port)}, ${this.protocol})`;
    }

    /**
     * Calls a method. Rejects with a `BackendError`: `kind: 'rpc'` for a fault the interface
     * answered, `kind: 'connection'` for a timeout or a socket problem. Every call, however it
     * ends, is reported through `onCall` with its origin - the one given here, or the resolver's.
     */
    async call(method: string, params: readonly RpcOutValue[] = [], options: RpcCallOptions = {}): Promise<RpcValue> {
        if (this.#closed) {
            throw connectionError(`${this.description}: the client is closed`);
        }
        // resolved before the first await: the context that asked is the one that counts
        const origin = options.origin ?? this.#originOf();
        const timeoutMs = options.timeoutMs ?? this.#timeoutMs;
        const started = Date.now();
        try {
            const result = await withTimeout(this.#invoke(method, [...params]), timeoutMs, () =>
                connectionError(`${this.description}: ${method} timed out after ${String(timeoutMs)} ms`),
            );
            this.#record(method, params, started, origin, {ok: true, result});
            return result;
        } catch (error) {
            const failure = this.#asBackendError(method, error);
            this.#record(method, params, started, origin, {ok: false, error: failure.message});
            throw failure;
        }
    }

    /** Closes the underlying socket, if the library has one. */
    close(): void {
        this.#closed = true;
        this.#transport.close?.();
    }

    get closed(): boolean {
        return this.#closed;
    }

    #invoke(method: string, params: RpcOutValue[]): Promise<RpcValue> {
        return new Promise<RpcValue>((resolve, reject) => {
            let settled = false;
            this.#transport.methodCall(method, params, (error, value) => {
                if (settled) {
                    return;
                }
                settled = true;
                if (error !== null && error !== undefined) {
                    reject(error);
                    return;
                }
                // binrpc hands a fault (message type 0xff) back as an ordinary struct
                if (isRpcFault(value)) {
                    reject(rpcFaultError(`${this.description}: ${method}`, value));
                    return;
                }
                resolve(value ?? '');
            });
        });
    }

    #asBackendError(method: string, error: unknown): BackendError {
        if (error instanceof BackendError) {
            return error;
        }
        if (isRpcFault(error)) {
            return rpcFaultError(`${this.description}: ${method}`, error);
        }
        const message = error instanceof Error ? error.message : String(error);
        return connectionError(`${this.description}: ${method} failed: ${message}`, error);
    }

    #record(
        method: string,
        params: readonly RpcOutValue[],
        started: number,
        origin: RpcOrigin,
        outcome: {ok: boolean; result?: RpcValue; error?: string},
    ): void {
        this.#onCall({
            interfaceName: this.name,
            method,
            params: [...params],
            ok: outcome.ok,
            ...(outcome.result === undefined ? {} : {result: outcome.result}),
            ...(outcome.error === undefined ? {} : {error: outcome.error}),
            durationMs: Date.now() - started,
            timestamp: started,
            origin,
        });
    }
}
