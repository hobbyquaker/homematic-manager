/**
 * Device images (D-10), one implementation for every host.
 *
 * Which file belongs to a device type is the mapping `data/dist/device-icons.json` of task 9. That
 * mapping is also what makes the bundled fallback work: `data/scripts/icons-subset.mjs` wrote the
 * same base names as webp, so `4_hm-lc-sw1-fm.png` on the CCU is `4_hm-lc-sw1-fm.webp` here.
 *
 * *Where* the CCU serves that file from was measured on the lab CCU during task 13, against all 278
 * distinct file names in the mapping:
 *
 * | url | files found |
 * | --- | --- |
 * | `/config/img/devices/250/<file>` | 267 |
 * | `/config/img/devices/250/coupling/<file>` | 11 |
 * | `/config/img/devices/50/<base>_thumb<ext>` | 254 |
 * | `/config/img/devices/50/<file>` | **0** |
 *
 * The `50` directory holds the WebUI's list thumbnails and suffixes every name with `_thumb`, so a
 * plain `50/<file>` never exists and every picture came from the bundled subset - which only covers
 * the BidCos types, so an HmIP device had none at all. The two `250` shapes together cover all 278
 * and are tried first; the `_thumb` shape stays as a fallback in case a firmware differs, and the
 * historical one is kept because it costs nothing.
 *
 * The order is memory -> disk -> CCU -> bundled -> none. A CCU that is off therefore costs one
 * failed request per device type and then serves the bundled picture, and a Homegear or bare rfd
 * installation - which has no `/config/img` at all - only ever sees the bundled one (D-2: the app
 * has to work fully without a CCU's web server).
 *
 * Task 11 and task 13 both asked for this to live in one place: `apps/electron` had a second copy
 * that still asked for `50/<file>` only, so the desktop app showed the bundled subset and nothing
 * else. The hosts keep their own wrappers (an HTTP route in `apps/web`, an `hmm-image://` protocol
 * handler in `apps/electron`) but the chain, the caching and the safety checks are this module.
 *
 * **A type the mapping lacks** (task 127: the homebrew devices, which openccu-data 2026.9.1 has none
 * of; a device newer than the pinned data) is asked of the CCU itself before giving up: first its
 * own catalogue `DEVDB.tcl` (`/config/devdescr/DEVDB.tcl`, served as text by a CCU, OpenCCU and
 * openccu-lite alike; `DEV_PATHS` names each type's 250 and 50 px picture), then the picture named
 * after the type in lower case (`hb-ou-mot-fan.png`, how the homebrew set names 71 of its 93). A
 * picture found that way is cached under the type's own lower-case name, since the next start has no
 * mapping to find it by. Nothing found is "no picture" - not the unknown-device one: the UI then
 * draws a generic picture of the device's class, which says more than a question mark. A miss is
 * remembered for {@link MISS_TTL_MS}, so a grid of such devices does not ask again on every draw.
 *
 * **Known limitation**: with `tls` the CCU's certificate is self-signed, and `fetch` has no
 * per-request way to accept it. Such a request fails and the bundled picture is served instead.
 * The addon of task 13 runs on the CCU and talks plain http to `127.0.0.1`, so it is unaffected.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import {dataKey} from '@homematic-manager/core';

/** Where the CCU keeps its device pictures, in one directory per size. */
export const CCU_IMAGE_BASE = '/config/img/devices';

/** The key `device-icons.json` uses for "no idea what this is". */
export const UNKNOWN_DEVICE_KEY = 'DEVICE';

/** How long a fetch from the CCU may take before the bundled picture wins. */
export const DEFAULT_IMAGE_TIMEOUT_MS = 5000;

/** The CCU's own device catalogue (task 127): type -> picture, for a type the mapping lacks. */
export const CCU_DEVDB_PATH = '/config/devdescr/DEVDB.tcl';

/** How long the CCU's catalogue and a type with no picture anywhere are remembered. */
export const MISS_TTL_MS = 10 * 60_000;

/** How many pictures are kept decoded in memory; the rest is one `readFile` away. */
export const MEMORY_CACHE_LIMIT = 200;

/** The content types the CCU's pictures and the bundled subset use. */
export const IMAGE_MIME_TYPES: Readonly<Record<string, string>> = {
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
};

/** The content type for a file name, or `undefined` for one we would not serve. */
export function imageMimeType(file: string): string | undefined {
    return IMAGE_MIME_TYPES[path.extname(file).toLowerCase()];
}

/**
 * Whether a body is a picture, by its first bytes (B-57): PNG, JPEG, GIF, WebP or SVG. A box
 * without `/config/img` (openccu-lite) answered the request with its UI's HTML page and 200, and
 * that page was cached and served as the device picture.
 */
export function looksLikeImage(body: Buffer): boolean {
    if (body.length < 4) {
        return false;
    }
    if (body[0] === 0x89 && body.subarray(1, 4).toString('latin1') === 'PNG') {
        return true;
    }
    if (body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) {
        return true;
    }
    const head = body.subarray(0, 12).toString('latin1');
    if (head.startsWith('GIF8') || (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP')) {
        return true;
    }
    // SVG is text: an <svg> root, possibly after an XML declaration or a comment - never an HTML page
    const text = body.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
    return !text.startsWith('<!doctype html') && !text.startsWith('<html') && text.includes('<svg');
}

/**
 * A file name from `device-icons.json`, as a name and nothing else.
 *
 * The map is generated data, but it decides a path under the cache directory and a URL on the CCU,
 * so it is treated as input: anything with a separator or a `..` in it is refused rather than
 * cleaned up.
 */
export function isSafeIconName(file: string): boolean {
    return /^[A-Za-z0-9][A-Za-z0-9._@ +-]*$/.test(file) && !file.includes('..') && imageMimeType(file) !== undefined;
}

/**
 * The paths to try for one file of `device-icons.json`, best first. See the table at the top for
 * what each of them is worth on a real CCU.
 */
export function ccuImagePaths(iconFile: string): string[] {
    const parsed = path.parse(iconFile);
    const extension = parsed.ext === '' ? '.png' : parsed.ext;
    return [
        `${CCU_IMAGE_BASE}/250/${iconFile}`,
        `${CCU_IMAGE_BASE}/250/coupling/${iconFile}`,
        `${CCU_IMAGE_BASE}/50/${parsed.name}_thumb${extension}`,
        `${CCU_IMAGE_BASE}/50/${iconFile}`,
    ];
}

/**
 * The picture paths of `DEVDB.tcl`'s `DEV_PATHS`, by device type in lower case: the 250 px one first,
 * then the 50 px one. The file is Tcl - `array set DEV_PATHS {<type> {{50 <path>} {250 <path>}} ...}`,
 * a type with a space in braces (occulited's `devimg` reads it the same way). Only paths under
 * `/config/img/devices/` with a safe file name are taken: the file comes from the network.
 */
export function parseDevDb(text: string): Map<string, string[]> {
    const out = new Map<string, string[]>();
    const start = text.indexOf('array set DEV_PATHS');
    if (start < 0) {
        return out;
    }
    const open = text.indexOf('{', start);
    const body = open < 0 ? undefined : braced(text, open);
    if (body === undefined) {
        return out;
    }
    const items = tclList(body);
    for (let index = 0; index + 1 < items.length; index += 2) {
        const type = (items[index] ?? '').split(/\s+/).filter(Boolean).join(' ').toLowerCase();
        const bySize = new Map<string, string>();
        for (const pair of tclList(items[index + 1] ?? '')) {
            const [size, file, ...rest] = tclList(pair);
            if (size !== undefined && file !== undefined && rest.length === 0 && isSafeCcuImagePath(file)) {
                bySize.set(size, file);
            }
        }
        const paths = ['250', '50'].map((size) => bySize.get(size)).filter((file) => file !== undefined);
        if (type !== '' && paths.length > 0) {
            out.set(type, paths);
        }
    }
    return out;
}

/** A path of `DEV_PATHS` the service may request: under the pictures, no way out, a picture's name. */
export function isSafeCcuImagePath(file: string): boolean {
    if (!file.startsWith(`${CCU_IMAGE_BASE}/`) || file.includes('..')) {
        return false;
    }
    const parts = file.slice(CCU_IMAGE_BASE.length + 1).split('/');
    const name = parts.pop() ?? '';
    return parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part)) && isSafeIconName(name);
}

/** The text between the brace at `open` and its partner, or `undefined` when it never closes. */
function braced(text: string, open: number): string | undefined {
    let depth = 0;
    for (let index = open; index < text.length; index += 1) {
        const char = text[index];
        if (char === '{') {
            depth += 1;
        } else if (char === '}') {
            depth -= 1;
            if (depth === 0) {
                return text.slice(open + 1, index);
            }
        }
    }
    return undefined;
}

/** A Tcl list's elements: words, or braced groups without their braces. */
function tclList(text: string): string[] {
    const out: string[] = [];
    let index = 0;
    while (index < text.length) {
        while (index < text.length && /\s/.test(text[index] ?? '')) {
            index += 1;
        }
        if (index >= text.length) {
            break;
        }
        if (text[index] === '{') {
            const inner = braced(text, index);
            if (inner === undefined) {
                break;
            }
            out.push(inner);
            index += inner.length + 2;
            continue;
        }
        const end = text.slice(index).search(/\s/);
        const word = end < 0 ? text.slice(index) : text.slice(index, index + end);
        out.push(word);
        index += word.length;
    }
    return out;
}

/** The CCU to ask, as the image service needs it. */
export interface ImageUpstream {
    readonly host: string;
    readonly tls?: boolean | undefined;
    readonly auth?: {user: string; password: string} | undefined;
}

/** The URL of the CCU's web server, or `undefined` when no host is configured. */
export function ccuOrigin(upstream: ImageUpstream | undefined): string | undefined {
    if (upstream === undefined || upstream.host === '') {
        return undefined;
    }
    return `${upstream.tls === true ? 'https' : 'http'}://${upstream.host}`;
}

/**
 * The cache file of a picture: named after the CCU's file, not after the device type (B-103). The
 * cache used to be keyed by the type, so a type the mapping missed stored the "unknown device"
 * picture under its own name, and that copy would have outlived the fix of the lookup forever.
 * Types that share a picture now share the file, too. Cannot escape the cache directory.
 */
export function cacheFileName(iconFile: string): string {
    const parsed = path.parse(iconFile);
    const extension = parsed.ext || '.png';
    return `${parsed.name
        .replace(/[^A-Za-z0-9._-]/g, '_')
        .replace(/^\.+/, '_')
        .slice(0, 120)}${extension}`;
}

/** Where a picture came from; `memory` and `disk` are the two cache levels. */
export type DeviceImageSource = 'memory' | 'disk' | 'ccu' | 'bundled';

export interface DeviceImage {
    readonly mime: string;
    readonly body: Buffer;
    readonly source: DeviceImageSource;
}

/**
 * The two levels this module logs at. `apps/web`'s `Logger` satisfies it as it is; the Electron
 * host wraps its error log.
 */
export interface DeviceImageLog {
    warn(...parts: unknown[]): void;
    debug(...parts: unknown[]): void;
}

const silentLog: DeviceImageLog = {warn: () => undefined, debug: () => undefined};

export interface DeviceImageServiceOptions {
    /** `data/dist/device-icons.json`, read once and kept; a failure means "no mapping". */
    readonly icons: () => Promise<Readonly<Record<string, string>>>;
    /** `data/dist/icons` - the bundled webp subset. */
    readonly fallbackDir: string;
    /** `<profile>/images` - what was fetched from the CCU. */
    readonly cacheDir: string;
    /** The current connection, read fresh on every miss: the CCU can change while we run. */
    readonly upstream: () => ImageUpstream | undefined;
    readonly fetch?: typeof globalThis.fetch;
    readonly timeoutMs?: number;
    readonly memoryLimit?: number;
    readonly log?: DeviceImageLog;
}

/**
 * Reads `device-icons.json`. Anything unreadable or unparsable is a warning and an empty mapping:
 * a missing picture is never a reason to fail a request.
 */
export async function readIconMapFile(
    file: string,
    log: DeviceImageLog = silentLog,
): Promise<Readonly<Record<string, string>>> {
    try {
        const parsed: unknown = JSON.parse(await fs.readFile(file, 'utf8'));
        return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
    } catch (error) {
        log.warn(`device-icons.json is not readable (${file}):`, error);
        return {};
    }
}

/** Device pictures, cached in memory and on disk. One instance per host. */
export class DeviceImageService {
    readonly #options: DeviceImageServiceOptions;
    readonly #log: DeviceImageLog;
    readonly #memory = new Map<string, DeviceImage>();
    readonly #inFlight = new Map<string, Promise<DeviceImage | undefined>>();
    /** Task 127: types that have no picture anywhere, until when that holds. */
    readonly #misses = new Map<string, number>();
    #icons: Promise<Readonly<Record<string, string>>> | undefined;
    /** Task 127: the CCU's catalogue, per origin, and when it was read. */
    #devDb: {origin: string; at: number; paths: Map<string, string[]>} | undefined;

    constructor(options: DeviceImageServiceOptions) {
        this.#options = options;
        this.#log = options.log ?? silentLog;
    }

    /** The device-type to file-name mapping, read once. */
    async icons(): Promise<Readonly<Record<string, string>>> {
        this.#icons ??= this.#options.icons().catch((error: unknown) => {
            this.#icons = undefined;
            this.#log.warn('device-icons.json could not be read:', error);
            return {};
        });
        return this.#icons;
    }

    /** The file name the CCU knows this device type under (the unknown device's for a type the mapping lacks). */
    async fileFor(deviceType: string): Promise<string | undefined> {
        const mapped = await this.mappedFileFor(deviceType);
        if (mapped !== undefined) {
            return mapped;
        }
        const unknown = (await this.icons())[UNKNOWN_DEVICE_KEY];
        return unknown !== undefined && isSafeIconName(unknown) ? unknown : undefined;
    }

    /** The mapping's own file for this type, or `undefined` when the mapping does not know it. */
    async mappedFileFor(deviceType: string): Promise<string | undefined> {
        const icons = await this.icons();
        // the pipeline keys the mapping by the upper-cased type with spaces as `_`; the CCU reports
        // `HM-LC-Sw1-Pl` and `HmIP-eTRV-B-2 R4M` (B-103)
        const file = icons[deviceType] ?? icons[dataKey(deviceType)];
        if (file === undefined || file === icons[UNKNOWN_DEVICE_KEY]) {
            return undefined;
        }
        return isSafeIconName(file) ? file : undefined;
    }

    /**
     * The picture for a device type, or `undefined` when there is not even a fallback. Two requests
     * for the same type while one is in flight share the answer - the device grid asks for a
     * hundred rows at once and most of them are the same handful of types.
     */
    async get(deviceType: string): Promise<DeviceImage | undefined> {
        const cached = this.#memory.get(deviceType);
        if (cached) {
            return {...cached, source: 'memory'};
        }
        const running = this.#inFlight.get(deviceType);
        if (running) {
            return running;
        }
        const pending = this.#resolve(deviceType).finally(() => this.#inFlight.delete(deviceType));
        this.#inFlight.set(deviceType, pending);
        return pending;
    }

    async #resolve(deviceType: string): Promise<DeviceImage | undefined> {
        const iconFile = await this.mappedFileFor(deviceType);
        if (iconFile === undefined) {
            return this.#resolveUnmapped(deviceType);
        }
        const cacheFile = path.join(this.#options.cacheDir, cacheFileName(iconFile));
        let fromDisk = await readIfPresent(cacheFile);
        if (fromDisk && !looksLikeImage(fromDisk)) {
            // B-57: an earlier version cached what the box answered, a page included
            this.#log.warn(`cached ${cacheFile} is not a picture - removed`);
            await fs.rm(cacheFile, {force: true}).catch(() => undefined);
            fromDisk = undefined;
        }
        if (fromDisk) {
            return this.#remember(deviceType, {mime: mimeOrDefault(cacheFile), body: fromDisk, source: 'disk'});
        }
        const fetched = await this.#fetch(iconFile);
        if (fetched) {
            await this.#store(cacheFile, fetched);
            return this.#remember(deviceType, {mime: mimeOrDefault(iconFile), body: fetched, source: 'ccu'});
        }
        const fallbackFile = path.join(this.#options.fallbackDir, `${path.parse(iconFile).name}.webp`);
        const fallback = await readIfPresent(fallbackFile);
        if (fallback) {
            // deliberately not written to the cache directory: it is not what the CCU would send,
            // and a CCU that comes back later has to be able to replace it
            return this.#remember(deviceType, {mime: 'image/webp', body: fallback, source: 'bundled'});
        }
        this.#log.debug(`no image for device type ${deviceType} (${iconFile})`);
        return undefined;
    }

    /**
     * Task 127: a type the mapping lacks - the CCU's catalogue, then the picture named after the type,
     * then nothing (see the top of this module).
     */
    async #resolveUnmapped(deviceType: string): Promise<DeviceImage | undefined> {
        const until = this.#misses.get(deviceType);
        if (until !== undefined && until > Date.now()) {
            return undefined;
        }
        const own = `${deviceType.toLowerCase()}.png`;
        const ownSafe = isSafeIconName(own);
        const cacheFile = path.join(this.#options.cacheDir, cacheFileName(own));
        const fromDisk = ownSafe ? await readIfPresent(cacheFile) : undefined;
        if (fromDisk && looksLikeImage(fromDisk)) {
            return this.#remember(deviceType, {mime: mimeOrDefault(cacheFile), body: fromDisk, source: 'disk'});
        }
        const catalogue = await this.#catalogue();
        const candidates = [
            ...(catalogue?.get(deviceType.toLowerCase()) ?? []),
            ...(ownSafe ? ccuImagePaths(own) : []),
        ];
        const found = catalogue === undefined ? undefined : await this.#fetchPaths(candidates);
        if (found) {
            if (ownSafe) {
                await this.#store(cacheFile, found.body);
            }
            return this.#remember(deviceType, {mime: mimeOrDefault(found.path), body: found.body, source: 'ccu'});
        }
        this.#misses.set(deviceType, Date.now() + MISS_TTL_MS);
        this.#log.debug(`no image for device type ${deviceType}: not in the mapping, nor on the CCU`);
        return undefined;
    }

    /**
     * The CCU's `DEVDB.tcl`, read once per origin and again after {@link MISS_TTL_MS} (an addon may
     * bring devices). An empty map when it is not there or not the catalogue; `undefined` when the
     * CCU cannot be reached at all, so the caller does not try a handful of paths more.
     */
    async #catalogue(): Promise<Map<string, string[]> | undefined> {
        const origin = ccuOrigin(this.#options.upstream());
        if (origin === undefined) {
            return undefined;
        }
        const cached = this.#devDb;
        if (cached && cached.origin === origin && Date.now() - cached.at < MISS_TTL_MS) {
            return cached.paths;
        }
        const request = this.#options.fetch ?? globalThis.fetch;
        let paths = new Map<string, string[]>();
        try {
            const response = await request(`${origin}${CCU_DEVDB_PATH}`, {
                headers: this.#headers(),
                signal: AbortSignal.timeout(this.#options.timeoutMs ?? DEFAULT_IMAGE_TIMEOUT_MS),
            });
            if (response.ok) {
                paths = parseDevDb(await response.text());
            }
        } catch (error) {
            this.#log.warn(`${origin}${CCU_DEVDB_PATH} failed:`, error);
            this.#devDb = {origin, at: Date.now(), paths};
            return undefined;
        }
        this.#devDb = {origin, at: Date.now(), paths};
        return paths;
    }

    #headers(): Record<string, string> {
        const auth = this.#options.upstream()?.auth;
        return auth ? {Authorization: `Basic ${Buffer.from(`${auth.user}:${auth.password}`).toString('base64')}`} : {};
    }

    async #fetch(iconFile: string): Promise<Buffer | undefined> {
        return (await this.#fetchPaths(ccuImagePaths(iconFile)))?.body;
    }

    /** The first of these CCU paths that answers with a picture, or `undefined`. */
    async #fetchPaths(paths: readonly string[]): Promise<{path: string; body: Buffer} | undefined> {
        const origin = ccuOrigin(this.#options.upstream());
        if (origin === undefined) {
            return undefined;
        }
        const request = this.#options.fetch ?? globalThis.fetch;
        const headers = this.#headers();
        for (const candidate of [...new Set(paths)]) {
            const url = `${origin}${candidate}`;
            try {
                const response = await request(url, {
                    headers,
                    signal: AbortSignal.timeout(this.#options.timeoutMs ?? DEFAULT_IMAGE_TIMEOUT_MS),
                });
                if (response.ok) {
                    const body = Buffer.from(await response.arrayBuffer());
                    const type = (response.headers.get('content-type') ?? '').toLowerCase();
                    if ((type === '' || type.startsWith('image/')) && looksLikeImage(body)) {
                        return {path: candidate, body};
                    }
                    // B-57: a box without the file answered with a page; the next shape may exist
                    this.#log.debug(`${url} answered ${response.status} with ${type || 'no type'}, not a picture`);
                    continue;
                }
                this.#log.debug(`${url} answered ${response.status}`);
            } catch (error) {
                // a refused connection or a timeout is about the CCU, not about this file name:
                // trying the other three would only multiply the wait before the bundled picture
                this.#log.warn(`${url} failed:`, error);
                return undefined;
            }
        }
        return undefined;
    }

    async #store(file: string, body: Buffer): Promise<void> {
        try {
            await fs.mkdir(path.dirname(file), {recursive: true});
            // written next to the target and renamed, so a crash mid-write cannot leave a
            // truncated picture that the disk level would then serve forever
            await fs.writeFile(`${file}.tmp`, body);
            await fs.rename(`${file}.tmp`, file);
        } catch (error) {
            // a read-only profile directory is a nuisance, never a reason to fail the request
            this.#log.warn(`image cache could not be written (${file}):`, error);
        }
    }

    #remember(deviceType: string, image: DeviceImage): DeviceImage {
        const limit = this.#options.memoryLimit ?? MEMORY_CACHE_LIMIT;
        if (this.#memory.size >= limit) {
            const oldest = this.#memory.keys().next();
            if (!oldest.done) {
                this.#memory.delete(oldest.value);
            }
        }
        this.#memory.set(deviceType, image);
        return image;
    }
}

function mimeOrDefault(file: string): string {
    return imageMimeType(file) ?? 'application/octet-stream';
}

async function readIfPresent(file: string): Promise<Buffer | undefined> {
    try {
        return await fs.readFile(file);
    } catch {
        return undefined;
    }
}
