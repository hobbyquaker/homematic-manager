/**
 * homematic-device-config's conformance corpus, run against the version this repository pins and through the
 * DataSource the UI uses in production: `TransportDataSource` asking `data.file` for `data/<path>`, answered from the
 * package's `data/dist/` as the web and desktop hosts serve it. A file served under another name, or a pinned package
 * whose data and engine disagree, fails a case here (the package's `fixtures/README.md` is the contract).
 */
import {conformanceResult} from '@homematic-manager/core';
import type {ConformanceDescriptions, ConformanceFile, Transport} from '@homematic-manager/core';
import {describe, expect, it} from 'vitest';

import {TransportDataSource} from './dataSource.js';

const ROOT = '../../../../../node_modules/homematic-device-config';

/** The shipped data, loaded on first use: the corpus asks for a fraction of the 9 MB. */
const dataFiles = import.meta.glob<string>('../../../../../node_modules/homematic-device-config/data/dist/**/*.json', {
    query: '?raw',
    import: 'default',
});
const fixtureFiles = import.meta.glob<string>(
    '../../../../../node_modules/homematic-device-config/fixtures/**/*.json',
    {
        query: '?raw',
        import: 'default',
    },
);

async function fixture<T>(name: string): Promise<T> {
    const load = fixtureFiles[`${ROOT}/fixtures/${name}`];
    if (load === undefined) throw new Error(`fixture ${name} is not in the package`);
    return JSON.parse(await load()) as T;
}

/** `data.file` as the hosts answer it: `data/<path>` from `data/dist/`, a rejection for a file that is not there. */
const transport = {
    async request(method: string, path: string): Promise<unknown> {
        if (method !== 'data.file') throw new Error(`unexpected ${method}`);
        const load = path.startsWith('data/') ? dataFiles[`${ROOT}/data/dist/${path.slice(5)}`] : undefined;
        if (load === undefined) throw new Error(`no such file: ${path}`);
        return JSON.parse(await load()) as unknown;
    },
    on: () => () => {},
    connected: true,
    onConnectionChange: () => () => {},
} as unknown as Transport;

const FILES = ['master.json', 'links.json', 'apply.json', 'real-links.json', 'virtual.json'];

describe('the homematic-device-config conformance corpus', () => {
    it('finds the shipped data and every case file', () => {
        expect(Object.keys(dataFiles).length).toBeGreaterThan(20);
        for (const name of FILES) expect(fixtureFiles[`${ROOT}/fixtures/cases/${name}`]).toBeDefined();
    });

    for (const name of FILES) {
        it(`answers every case of ${name} as the package does`, async () => {
            const corpus = await fixture<ConformanceDescriptions>('descriptions.json');
            const {cases} = await fixture<ConformanceFile>(`cases/${name}`);
            expect(cases.length).toBeGreaterThan(0);
            const source = new TransportDataSource(transport);
            const failed: string[] = [];
            for (const entry of cases) {
                const result = JSON.parse(JSON.stringify(await conformanceResult(entry, source, corpus))) as unknown;
                try {
                    expect(result).toEqual(entry.expect);
                } catch {
                    failed.push(entry.id);
                }
            }
            // the ids, not 700 diffs: run the one case for its diff
            expect(failed).toEqual([]);
        });
    }
});
