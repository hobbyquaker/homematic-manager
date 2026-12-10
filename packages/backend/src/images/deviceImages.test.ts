/**
 * The device-image chain, once. Both host suites (`apps/web/src/images.test.ts` and
 * `apps/electron/src/main/images.test.ts`) used to assert this separately and disagreed about it:
 * the Electron copy asked `50/<file>` only, which task 13 measured to exist for none of the 278
 * file names. The behaviour lives here now; the hosts test their own wiring.
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {
    cacheFileName,
    ccuImagePaths,
    ccuOrigin,
    DeviceImageService,
    imageMimeType,
    isSafeCcuImagePath,
    isSafeIconName,
    looksLikeImage,
    MISS_TTL_MS,
    parseDevDb,
    readIconMapFile,
    type DeviceImageLog,
    type DeviceImageServiceOptions,
    type ImageUpstream,
} from './deviceImages.js';

let root: string;
let cacheDir: string;
let warnings: string[];

const ICONS = {
    'HM-LC-SW1-PL': 'OM55_DimmerSwitch.png',
    'HMIP-PDT': '134_hmip-pdt.png',
    DEVICE: 'unknown_device.png',
};

const log: DeviceImageLog = {
    warn: (...parts: unknown[]) => warnings.push(parts.map(String).join(' ')),
    debug: () => undefined,
};

beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'hmm-images-'));
    cacheDir = path.join(root, 'cache');
    warnings = [];
    await fs.mkdir(path.join(root, 'icons'), {recursive: true});
    await fs.writeFile(path.join(root, 'device-icons.json'), JSON.stringify(ICONS));
    // the bundled webp subset knows the BidCos device, not the HmIP one and not "unknown"
    await fs.writeFile(path.join(root, 'icons', 'OM55_DimmerSwitch.webp'), 'BUNDLED');
});

afterEach(async () => {
    await fs.rm(root, {recursive: true, force: true});
});

/** A  the test can inspect; the service only ever needs url and init. */
type FetchMock = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

function service(options: {
    fetch?: FetchMock;
    upstream?: ImageUpstream | undefined;
    icons?: DeviceImageServiceOptions['icons'];
    cacheDir?: string;
}): DeviceImageService {
    return new DeviceImageService({
        icons: options.icons ?? (() => readIconMapFile(path.join(root, 'device-icons.json'), log)),
        fallbackDir: path.join(root, 'icons'),
        cacheDir: options.cacheDir ?? cacheDir,
        upstream: () => options.upstream,
        log,
        ...(options.fetch ? {fetch: options.fetch as unknown as typeof globalThis.fetch} : {}),
    });
}

/** A PNG as far as the service can tell (B-57: it checks the first bytes), carrying a label. */
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
function pic(label: string): Buffer {
    return Buffer.concat([PNG_MAGIC, Buffer.from(label)]);
}
function label(body: Buffer | undefined): string | undefined {
    return body?.subarray(PNG_MAGIC.length).toString();
}
function picture(labelText: string): Response {
    return new Response(new Uint8Array(pic(labelText)), {status: 200, headers: {'Content-Type': 'image/png'}});
}
/** What openccu-lite answered for a picture it does not have (B-57): its UI's page, with 200. */
const HTML_PAGE = '<!doctype html>\n<html lang="de"><head><meta charset="utf-8"></head></html>';
function page(): Response {
    return new Response(HTML_PAGE, {status: 200, headers: {'Content-Type': 'text/html; charset=utf-8'}});
}

function okFetch(body: string): FetchMock {
    return vi.fn(() => Promise.resolve(picture(body)));
}

function answering(match: (url: string) => string | undefined): FetchMock {
    return vi.fn((url: string) => {
        const body = match(url);
        return Promise.resolve(body === undefined ? new Response('nope', {status: 404}) : picture(body));
    });
}

describe('the small helpers', () => {
    it('keeps the extension and cannot escape the cache directory', () => {
        expect(cacheFileName('134_hmip-pdt.png')).toBe('134_hmip-pdt.png');
        expect(cacheFileName('263 149 +x.png')).toBe('263_149__x.png');
        expect(cacheFileName('../../etc/passwd.webp')).toBe('passwd.webp');
        expect(cacheFileName('..png')).toBe('_.png');
        expect(cacheFileName('no-extension')).toBe('no-extension.png');
    });

    it('maps the extensions the CCU and the subset use', () => {
        expect(imageMimeType('a.png')).toBe('image/png');
        expect(imageMimeType('a.WEBP')).toBe('image/webp');
        expect(imageMimeType('a.exe')).toBeUndefined();
    });

    it('accepts the real file names and refuses paths', () => {
        expect(isSafeIconName('107_hm-es-pmsw1-pl-R2.png')).toBe(true);
        expect(isSafeIconName('hm_resc-win-pcb-sc.png')).toBe(true);
        expect(isSafeIconName('../x.png')).toBe(false);
        expect(isSafeIconName('sub/dir.png')).toBe(false);
        expect(isSafeIconName('x.sh')).toBe(false);
        expect(isSafeIconName('')).toBe(false);
    });

    it('builds the CCU origin from host and tls', () => {
        expect(ccuOrigin({host: 'ccu'})).toBe('http://ccu');
        expect(ccuOrigin({host: 'ccu', tls: true})).toBe('https://ccu');
        expect(ccuOrigin({host: ''})).toBeUndefined();
        expect(ccuOrigin(undefined)).toBeUndefined();
    });
});

describe('looksLikeImage', () => {
    it('knows the picture formats by their first bytes', () => {
        expect(looksLikeImage(pic('x'))).toBe(true);
        expect(looksLikeImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe(true);
        expect(looksLikeImage(Buffer.from('GIF89a...'))).toBe(true);
        expect(looksLikeImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))).toBe(true);
        expect(looksLikeImage(Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe(
            true,
        );
    });
    it('refuses a page, text and nothing', () => {
        expect(looksLikeImage(Buffer.from(HTML_PAGE))).toBe(false);
        expect(looksLikeImage(Buffer.from('<html><body><svg/></body></html>'))).toBe(false);
        expect(looksLikeImage(Buffer.from('not found\n'))).toBe(false);
        expect(looksLikeImage(Buffer.alloc(0))).toBe(false);
    });
});

describe('ccuImagePaths', () => {
    // measured against the 278 file names of device-icons.json on the lab CCU (task 13): the two
    // `250` shapes cover all of them, `50/<base>_thumb<ext>` covers 254, and the `50/<file>` the
    // Electron host used to be limited to covers none - the `50` directory suffixes every name.
    it('asks for the 250 picture first and the _thumb of the 50 directory after it', () => {
        expect(ccuImagePaths('134_hmip-pdt.png')).toEqual([
            '/config/img/devices/250/134_hmip-pdt.png',
            '/config/img/devices/250/coupling/134_hmip-pdt.png',
            '/config/img/devices/50/134_hmip-pdt_thumb.png',
            '/config/img/devices/50/134_hmip-pdt.png',
        ]);
    });

    it('assumes .png for a mapping entry without an extension', () => {
        expect(ccuImagePaths('weird')).toContain('/config/img/devices/50/weird_thumb.png');
    });
});

describe('readIconMapFile', () => {
    it('reads the mapping and warns instead of throwing when it is not there', async () => {
        await expect(readIconMapFile(path.join(root, 'device-icons.json'), log)).resolves.toMatchObject(ICONS);
        await expect(readIconMapFile(path.join(root, 'gone.json'), log)).resolves.toEqual({});
        expect(warnings.join(' ')).toContain('device-icons.json is not readable');
    });

    it('is quiet without a logger and survives a file that is not an object', async () => {
        await fs.writeFile(path.join(root, 'broken.json'), '[]');
        await expect(readIconMapFile(path.join(root, 'broken.json'))).resolves.toEqual([]);
        await expect(readIconMapFile(path.join(root, 'nope.json'))).resolves.toEqual({});
    });
});

describe('DeviceImageService', () => {
    it('finds a type the CCU reports with a space, which the mapping files with `_` (B-103)', async () => {
        const icons = {'HMIP-ETRV-B-2_R4M': '180_hmip-etrv-b.png', DEVICE: 'unknown_device.png'};
        const images = service({upstream: undefined, icons: () => Promise.resolve(icons)});
        expect(await images.fileFor('HmIP-eTRV-B-2 R4M')).toBe('180_hmip-etrv-b.png');
        expect(await images.fileFor('HmIP-eTRV-B-2')).toBe('unknown_device.png');
    });

    it('finds every suffixed type of the real device-icons.json under its reported spelling (B-103)', async () => {
        // read here rather than in the module: the mapping is what the pipeline ships in data/dist
        const real = JSON.parse(
            await fs.readFile(
                new URL(
                    '../../../../node_modules/homematic-device-config/data/dist/device-icons.json',
                    import.meta.url,
                ),
                'utf8',
            ),
        ) as Record<string, string>;
        const images = service({upstream: undefined, icons: () => Promise.resolve(real)});
        const suffixed = Object.keys(real).filter((key) => key.includes('_'));
        expect(suffixed).toContain('HMIP-ETRV-B-2_R4M');
        for (const key of suffixed) {
            const reported = key.replaceAll('_', ' ');
            const mixed = reported.replace(/^HMIP-/, 'HmIP-');
            expect(await images.fileFor(reported), key).toBe(real[key]);
            expect(await images.fileFor(mixed), key).toBe(real[key]);
        }
    });

    it('fetches from the CCU, caches it on disk and answers the next call from memory', async () => {
        const upstreamFetch = okFetch('FROM-CCU');
        const images = service({fetch: upstreamFetch, upstream: {host: 'ccu3'}});

        const first = await images.get('HmIP-PDT');
        expect(first).toMatchObject({source: 'ccu', mime: 'image/png'});
        expect(label(first?.body)).toBe('FROM-CCU');
        expect(upstreamFetch.mock.calls[0]?.[0]).toBe('http://ccu3/config/img/devices/250/134_hmip-pdt.png');

        expect(await images.get('HmIP-PDT')).toMatchObject({source: 'memory'});
        expect(upstreamFetch).toHaveBeenCalledTimes(1);

        // a fresh service, same cache directory: the disk copy answers without any request
        const second = service({fetch: okFetch('OTHER'), upstream: {host: 'ccu3'}});
        expect(await second.get('HmIP-PDT')).toMatchObject({source: 'disk'});
        expect(label(await fs.readFile(path.join(cacheDir, '134_hmip-pdt.png')))).toBe('FROM-CCU');
    });

    it('uses https and basic auth when the connection asks for them', async () => {
        const upstreamFetch = okFetch('X');
        const images = service({
            fetch: upstreamFetch,
            upstream: {host: 'ccu3', tls: true, auth: {user: 'admin', password: 'pw'}},
        });
        await images.get('HmIP-PDT');
        const call = upstreamFetch.mock.calls[0];
        expect(call?.[0]).toBe('https://ccu3/config/img/devices/250/134_hmip-pdt.png');
        expect((call?.[1]?.headers as Record<string, string>)['Authorization']).toBe(
            `Basic ${Buffer.from('admin:pw').toString('base64')}`,
        );
    });

    it('tries the coupling subdirectory the CCU keeps eleven of them in', async () => {
        const upstreamFetch = answering((url) =>
            url.endsWith('/250/coupling/134_hmip-pdt.png') ? 'COUPLED' : undefined,
        );
        const image = await service({fetch: upstreamFetch, upstream: {host: 'ccu3'}}).get('HmIP-PDT');
        expect(label(image?.body)).toBe('COUPLED');
    });

    it('takes the _thumb of the 50 directory when the 250 one is not there', async () => {
        const upstreamFetch = answering((url) => (url.endsWith('/50/134_hmip-pdt_thumb.png') ? 'THUMB' : undefined));
        const image = await service({fetch: upstreamFetch, upstream: {host: 'ccu3'}}).get('HmIP-PDT');
        expect(image).toMatchObject({source: 'ccu', mime: 'image/png'});
        expect(label(image?.body)).toBe('THUMB');
    });

    it('falls back to the bundled webp when there is no CCU at all (D-2, D-10)', async () => {
        const images = service({upstream: undefined});
        const image = await images.get('HM-LC-Sw1-Pl');
        expect(image).toMatchObject({source: 'bundled', mime: 'image/webp'});
        expect(image?.body.toString()).toBe('BUNDLED');
        // the fallback is not written to the cache: a CCU that comes back has to be able to win
        await expect(fs.readdir(cacheDir)).rejects.toThrow();
    });

    it('falls back when the CCU answers with an error or refuses the connection', async () => {
        const failing = answering(() => undefined);
        expect(await service({fetch: failing, upstream: {host: 'ccu3'}}).get('HM-LC-Sw1-Pl')).toMatchObject({
            source: 'bundled',
        });
        // every candidate was tried before giving up on the file
        expect(failing).toHaveBeenCalledTimes(ccuImagePaths('x.png').length);

        const throwing: FetchMock = vi.fn(() => Promise.reject(new Error('ECONNREFUSED')));
        expect(await service({fetch: throwing, upstream: {host: 'ccu3'}}).get('HM-LC-Sw1-Pl')).toMatchObject({
            source: 'bundled',
        });
        // but a refused connection or a timeout says nothing about the file name: asking three more
        // times would only make the user wait four timeouts for the bundled picture
        expect(throwing).toHaveBeenCalledTimes(1);
        expect(warnings.join(' ')).toContain('ECONNREFUSED');
    });

    it('looks the device type up upper-cased, the way openccu-data keys it', async () => {
        const images = service({upstream: undefined});
        expect(await images.get('HM-LC-Sw1-Pl')).toMatchObject({source: 'bundled'});
        expect(await images.get('HM-LC-SW1-PL')).toMatchObject({source: 'bundled'});
    });

    it('is undefined when neither the CCU nor the bundle has anything', async () => {
        const images = service({upstream: undefined});
        // an unknown type falls back to DEVICE -> unknown_device.png, which the bundle does not have
        expect(await images.get('WHAT-IS-THIS')).toBeUndefined();
    });

    it('is undefined when the mapping has no entry and no DEVICE fallback', async () => {
        expect(
            await service({upstream: undefined, icons: () => Promise.resolve({'HMIP-PDT': 'a.png'})}).get('NOPE'),
        ).toBeUndefined();
    });

    it('refuses a file name from the map that would leave the cache directory', async () => {
        const images = service({icons: () => Promise.resolve({EVIL: '../../etc/passwd.png'}), upstream: {host: 'c'}});
        await expect(images.get('EVIL')).resolves.toBeUndefined();
    });

    it('reads the mapping once and survives one that rejects', async () => {
        let reads = 0;
        const images = service({
            upstream: undefined,
            icons: () => {
                reads += 1;
                return Promise.resolve(ICONS);
            },
        });
        await images.get('HM-LC-SW1-PL');
        await images.get('HMIP-PDT');
        expect(reads).toBe(1);

        const broken = service({upstream: undefined, icons: () => Promise.reject(new Error('ENOENT'))});
        await expect(broken.get('HM-LC-SW1-PL')).resolves.toBeUndefined();
        expect(warnings.join(' ')).toContain('device-icons.json could not be read');
    });

    it('serves the picture even when the cache directory cannot be written', async () => {
        // a file where a directory should be: mkdir fails, the request must not
        const images = service({
            cacheDir: path.join(root, 'device-icons.json', 'cache'),
            upstream: {host: 'ccu3'},
            fetch: okFetch('FROM-CCU'),
        });
        expect(await images.get('HmIP-PDT')).toMatchObject({source: 'ccu'});
        expect(warnings.join(' ')).toContain('could not be written');
    });

    it('asks the CCU once when a hundred rows want the same type', async () => {
        const upstreamFetch = okFetch('X');
        const images = service({fetch: upstreamFetch, upstream: {host: 'ccu3'}});
        const all = await Promise.all(Array.from({length: 100}, () => images.get('HmIP-PDT')));
        expect(upstreamFetch).toHaveBeenCalledTimes(1);
        expect(all.every((image) => image?.source === 'ccu')).toBe(true);
    });

    // B-57: openccu-lite has no /config/img and answered with its UI's page and 200
    it('takes a page for no picture: the next shape, then the bundled one, and caches none of it', async () => {
        const upstreamFetch: FetchMock = vi.fn((url: string) =>
            Promise.resolve(url.endsWith('/50/134_hmip-pdt_thumb.png') ? picture('THUMB') : page()),
        );
        const image = await service({fetch: upstreamFetch, upstream: {host: 'lite'}}).get('HmIP-PDT');
        expect(label(image?.body)).toBe('THUMB');

        const pagesOnly: FetchMock = vi.fn(() => Promise.resolve(page()));
        const bundled = await service({fetch: pagesOnly, upstream: {host: 'lite'}}).get('HM-LC-Sw1-Pl');
        expect(bundled).toMatchObject({source: 'bundled', mime: 'image/webp'});
        expect(pagesOnly).toHaveBeenCalledTimes(ccuImagePaths('x.png').length);
        await expect(fs.readFile(path.join(cacheDir, 'OM55_DimmerSwitch.png'))).rejects.toThrow();
    });

    it('does not take a picture served with a page type, or a page served as a picture', async () => {
        const wrongType: FetchMock = vi.fn(() =>
            Promise.resolve(
                new Response(new Uint8Array(pic('X')), {status: 200, headers: {'Content-Type': 'text/html'}}),
            ),
        );
        expect(await service({fetch: wrongType, upstream: {host: 'lite'}}).get('HM-LC-Sw1-Pl')).toMatchObject({
            source: 'bundled',
        });
        const disguised: FetchMock = vi.fn(() =>
            Promise.resolve(new Response(HTML_PAGE, {status: 200, headers: {'Content-Type': 'image/png'}})),
        );
        expect(await service({fetch: disguised, upstream: {host: 'lite'}}).get('HM-LC-Sw1-Pl')).toMatchObject({
            source: 'bundled',
        });
    });

    it('removes a page an earlier version cached as the picture and asks again', async () => {
        await fs.mkdir(cacheDir, {recursive: true});
        await fs.writeFile(path.join(cacheDir, '134_hmip-pdt.png'), HTML_PAGE);
        const image = await service({fetch: okFetch('FRESH'), upstream: {host: 'ccu3'}}).get('HmIP-PDT');
        expect(image).toMatchObject({source: 'ccu'});
        expect(label(await fs.readFile(path.join(cacheDir, '134_hmip-pdt.png')))).toBe('FRESH');
        expect(warnings.join(' ')).toContain('is not a picture');
    });

    it('does not serve the unknown-device picture an older version cached under the type (B-103)', async () => {
        // before B-103 the cache was named after the type, and a type the mapping missed got this
        await fs.mkdir(cacheDir, {recursive: true});
        await fs.writeFile(path.join(cacheDir, 'HmIP-eTRV-B-2_R4M.png'), pic('UNKNOWN'));
        const icons = {'HMIP-ETRV-B-2_R4M': '180_hmip-etrv-b.png', DEVICE: 'unknown_device.png'};
        const upstreamFetch = answering((url) => (url.endsWith('/250/180_hmip-etrv-b.png') ? 'ETRV-B' : undefined));
        const images = service({fetch: upstreamFetch, upstream: {host: 'ccu3'}, icons: () => Promise.resolve(icons)});
        const image = await images.get('HmIP-eTRV-B-2 R4M');
        expect(image).toMatchObject({source: 'ccu'});
        expect(label(image?.body)).toBe('ETRV-B');
        expect(label(await fs.readFile(path.join(cacheDir, '180_hmip-etrv-b.png')))).toBe('ETRV-B');
    });

    it('does not grow without bound', async () => {
        const images = service({fetch: okFetch('X'), upstream: {host: 'ccu3'}});
        for (let index = 0; index < 210; index += 1) {
            await images.get(`TYPE-${index}`);
        }
        // still answering, and the oldest entries were dropped rather than kept forever
        expect(await images.get('TYPE-209')).toMatchObject({source: 'memory'});
        expect(await images.get('TYPE-0')).toMatchObject({source: 'disk'});
    });
});

/** A slice of a real DEVDB.tcl (the lab's openccu-lite serves it as text/x-tcl) plus a homebrew entry. */
const DEVDB = `#!/bin/tclsh
set DEV_LIST {HM-RC-8 HmIP-WSC}
array set DEV_PATHS       {HmIP-WSC {{50 /config/img/devices/50/220_hmip-wsc_thumb.png} {250 /config/img/devices/250/220_hmip-wsc.png}} VIR-LG-RGB-DIM {{50 /config/img/devices/50/coupling/hm-coupling-rgb-dim.png} {250 /config/img/devices/250/coupling/hm-coupling-rgb-dim.png}}
{HmIP-eTRV-B-2 R4M} {{50 /config/img/devices/50/180_hmip-etrv-b_thumb.png} {250 /config/img/devices/250/180_hmip-etrv-b.png}}
HB-LC-Sw1-FM {{50 /config/img/devices/50/4_hm-lc-sw1-fm_thumb.png} {250 /config/img/devices/250/4_hm-lc-sw1-fm.png}}
EVIL {{50 /config/img/devices/50/../../../etc/passwd} {250 /etc/shadow.png}}
}
array set DEV_DESCRIPTION {HmIP-WSC {Schaltaktor}}
`;

function devDbResponse(): Response {
    return new Response(DEVDB, {status: 200, headers: {'Content-Type': 'text/x-tcl'}});
}

describe('parseDevDb (task 127)', () => {
    it('reads DEV_PATHS by lower-case type, the 250 picture first', () => {
        const paths = parseDevDb(DEVDB);
        expect(paths.get('hmip-wsc')).toEqual([
            '/config/img/devices/250/220_hmip-wsc.png',
            '/config/img/devices/50/220_hmip-wsc_thumb.png',
        ]);
        expect(paths.get('hmip-etrv-b-2 r4m')?.[0]).toBe('/config/img/devices/250/180_hmip-etrv-b.png');
        expect(paths.get('vir-lg-rgb-dim')?.[0]).toBe('/config/img/devices/250/coupling/hm-coupling-rgb-dim.png');
        expect(paths.get('hb-lc-sw1-fm')?.[0]).toBe('/config/img/devices/250/4_hm-lc-sw1-fm.png');
    });

    it('takes no path that leaves the pictures, and nothing from a file that is not the catalogue', () => {
        expect(parseDevDb(DEVDB).has('evil')).toBe(false);
        expect(parseDevDb('<!doctype html><html></html>').size).toBe(0);
        expect(parseDevDb('array set DEV_PATHS {HmIP-WSC {{250 /config/img/devices/250/a.png}').size).toBe(0);
        expect(parseDevDb('array set DEV_PATHS').size).toBe(0);
        expect(isSafeCcuImagePath('/config/img/devices/250/coupling/x.png')).toBe(true);
        expect(isSafeCcuImagePath('/config/img/devices/250/../x.png')).toBe(false);
        expect(isSafeCcuImagePath('/config/img/devices/250/x.txt')).toBe(false);
        expect(isSafeCcuImagePath('/config/img/devices/2 50/x.png')).toBe(false);
        expect(isSafeCcuImagePath('/www/x.png')).toBe(false);
    });

    it('survives a catalogue whose last entry is cut off', () => {
        const cut =
            'array set DEV_PATHS {A {{250 /config/img/devices/250/a.png}} B {{250 /config/img/devices/250/b.png} ';
        expect(parseDevDb(cut).size).toBe(0);
        const odd =
            'array set DEV_PATHS {A {{250 /config/img/devices/250/a.png extra}} B {} {} {{50 /config/img/devices/50/c.png}}}';
        expect([...parseDevDb(odd).keys()]).toEqual([]);
    });
});

describe('a type the mapping lacks (task 127)', () => {
    it("takes the CCU's catalogue entry and caches it under the type's own name", async () => {
        const upstreamFetch = vi.fn((url: string) =>
            Promise.resolve(
                url.endsWith('/config/devdescr/DEVDB.tcl')
                    ? devDbResponse()
                    : url.endsWith('/250/4_hm-lc-sw1-fm.png')
                      ? picture('SW1-FM')
                      : new Response('nope', {status: 404}),
            ),
        );
        const images = service({fetch: upstreamFetch, upstream: {host: 'ccu3'}});
        const image = await images.get('HB-LC-Sw1-FM');
        expect(image).toMatchObject({source: 'ccu', mime: 'image/png'});
        expect(label(image?.body)).toBe('SW1-FM');
        expect(label(await fs.readFile(path.join(cacheDir, 'hb-lc-sw1-fm.png')))).toBe('SW1-FM');

        // the next start finds it on disk without asking anything
        const offline = service({upstream: undefined});
        expect(await offline.get('HB-LC-Sw1-FM')).toMatchObject({source: 'disk'});
    });

    it('guesses the picture named after the type when the catalogue has none (the homebrew set)', async () => {
        const upstreamFetch = vi.fn((url: string) =>
            Promise.resolve(
                url.endsWith('/config/devdescr/DEVDB.tcl')
                    ? devDbResponse()
                    : url.endsWith('/250/hb-ou-mot-fan.png')
                      ? picture('FAN')
                      : new Response('nope', {status: 404}),
            ),
        );
        const images = service({fetch: upstreamFetch, upstream: {host: 'ccu3'}});
        expect(label((await images.get('HB-OU-MOT-FAN'))?.body)).toBe('FAN');
        // a second unmapped type reads the catalogue from memory
        await images.get('HB-OU-MOT-SERVO');
        const catalogueReads = upstreamFetch.mock.calls.filter(([url]) => url.endsWith('DEVDB.tcl'));
        expect(catalogueReads).toHaveLength(1);
    });

    it('is no picture at all - not the unknown device - when nothing has one, and asks once per while', async () => {
        const upstreamFetch = vi.fn((url: string) =>
            Promise.resolve(
                url.endsWith('/config/devdescr/DEVDB.tcl')
                    ? devDbResponse()
                    : url.includes('unknown_device')
                      ? picture('UNKNOWN')
                      : new Response('nope', {status: 404}),
            ),
        );
        const images = service({fetch: upstreamFetch, upstream: {host: 'ccu3'}});
        expect(await images.fileFor('HB-UNI-Sen-WEA')).toBe('unknown_device.png');
        expect(await images.mappedFileFor('HB-UNI-Sen-WEA')).toBeUndefined();
        expect(await images.get('HB-UNI-Sen-WEA')).toBeUndefined();
        const asked = upstreamFetch.mock.calls.length;
        expect(await images.get('HB-UNI-Sen-WEA')).toBeUndefined();
        expect(upstreamFetch.mock.calls.length).toBe(asked);

        vi.useFakeTimers({now: Date.now() + MISS_TTL_MS + 1, toFake: ['Date']});
        try {
            expect(await images.get('HB-UNI-Sen-WEA')).toBeUndefined();
            expect(upstreamFetch.mock.calls.length).toBeGreaterThan(asked);
        } finally {
            vi.useRealTimers();
        }
    });

    it('treats a mapping entry that is the unknown device as no mapping', async () => {
        const icons = {'HB-X': 'unknown_device.png', DEVICE: 'unknown_device.png'};
        const images = service({upstream: undefined, icons: () => Promise.resolve(icons)});
        expect(await images.mappedFileFor('HB-X')).toBeUndefined();
        expect(await images.get('HB-X')).toBeUndefined();
    });

    it('asks nothing more when the CCU cannot be reached', async () => {
        const throwing: FetchMock = vi.fn(() => Promise.reject(new Error('ECONNREFUSED')));
        const images = service({fetch: throwing, upstream: {host: 'ccu3'}});
        expect(await images.get('HB-OU-MOT-FAN')).toBeUndefined();
        expect(throwing).toHaveBeenCalledTimes(1);
        expect(warnings.join(' ')).toContain('DEVDB.tcl failed');
    });

    it('ignores a catalogue the CCU does not have, and one it answers with a page', async () => {
        const upstreamFetch = vi.fn((url: string) =>
            Promise.resolve(
                url.endsWith('/config/devdescr/DEVDB.tcl')
                    ? page()
                    : url.endsWith('/50/hb-rc-4-dis-th_thumb.png')
                      ? picture('THUMB')
                      : new Response('nope', {status: 404}),
            ),
        );
        const images = service({fetch: upstreamFetch, upstream: {host: 'ccu3'}});
        expect(label((await images.get('HB-RC-4-Dis-TH'))?.body)).toBe('THUMB');

        const missing = answering(() => undefined);
        const elsewhere = path.join(root, 'other-cache');
        expect(
            await service({fetch: missing, upstream: {host: 'ccu4'}, cacheDir: elsewhere}).get('HB-RC-4-Dis-TH'),
        ).toBeUndefined();
    });

    it('reads the catalogue again for another CCU', async () => {
        const upstreamFetch: FetchMock = vi.fn(() => Promise.resolve(devDbResponse()));
        let host = 'ccu3';
        const images = new DeviceImageService({
            icons: () => Promise.resolve({}),
            fallbackDir: path.join(root, 'icons'),
            cacheDir,
            upstream: () => ({host}),
            fetch: upstreamFetch as unknown as typeof globalThis.fetch,
        });
        await images.get('A-1');
        host = 'ccu4';
        await images.get('A-2');
        const catalogues = upstreamFetch.mock.calls.map(([url]) => url).filter((url) => url.endsWith('DEVDB.tcl'));
        expect(catalogues).toEqual(['http://ccu3/config/devdescr/DEVDB.tcl', 'http://ccu4/config/devdescr/DEVDB.tcl']);
    });
});
