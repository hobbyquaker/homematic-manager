import {describe, expect, it} from 'vitest';

import {readSources} from '../scripts/lib/paths.mjs';
import {PINNED_ARTIFACT, syncFileList, treeUrl} from '../scripts/lib/upstream-files.mjs';

describe('syncFileList (task 127)', () => {
    const current = {
        'easymode_extract.json.gz': 'aaa',
        'profiles/DIMMER.json.gz': 'bbb',
        'profiles/GONE.json.gz': 'ccc',
        'translation_custom/parameters_de.json': 'ddd',
    };
    const tree = [
        'README.md',
        'openccu_data/data/__init__.py',
        'openccu_data/data/easymode_extract.json.gz',
        'openccu_data/data/profiles/DIMMER.json.gz',
        'openccu_data/data/profiles/FAN.json.gz',
        'openccu_data/data/profiles/_receiver_type_aliases.json',
        'openccu_data/data/translation_custom/parameters_de.json',
        'openccu_data/data/device_images/250/hb-ou-mot-fan.png',
        'openccu_data/profiles/extractor.py',
    ];

    it('adds what upstream added, drops what it dropped and keeps the hashes it has', () => {
        const synced = syncFileList(current, tree);
        expect(synced.files).toEqual({
            'easymode_extract.json.gz': 'aaa',
            'profiles/DIMMER.json.gz': 'bbb',
            'profiles/FAN.json.gz': null,
            'profiles/_receiver_type_aliases.json': null,
            'translation_custom/parameters_de.json': 'ddd',
        });
        expect(synced.added).toEqual(['profiles/_receiver_type_aliases.json', 'profiles/FAN.json.gz']);
        expect(synced.removed).toEqual(['profiles/GONE.json.gz']);
    });

    it('refuses a tree without artifacts rather than emptying the list', () => {
        expect(() => syncFileList(current, ['README.md'])).toThrow(/refusing/);
    });

    it('pins every artifact sources.json pins today, and no picture or code', () => {
        for (const file of Object.keys(readSources().openccuData.files)) {
            expect(PINNED_ARTIFACT.test(file), file).toBe(true);
        }
        expect(PINNED_ARTIFACT.test('device_images/250/x.png')).toBe(false);
        expect(PINNED_ARTIFACT.test('__init__.py')).toBe(false);
    });

    it("builds the tree URL of the pinned tag from the repository's URL", () => {
        expect(treeUrl('https://github.com/SukramJ/openccu-data', '2026.9.1')).toBe(
            'https://api.github.com/repos/SukramJ/openccu-data/git/trees/2026.9.1?recursive=1',
        );
        expect(treeUrl('https://github.com/SukramJ/openccu-data.git', 'v1')).toContain('/openccu-data/git/trees/v1');
        expect(() => treeUrl('https://example.com/x', '1')).toThrow(/GitHub/);
    });
});
