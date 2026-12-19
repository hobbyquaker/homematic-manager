import {createTranslator} from '@homematic-manager/core';
import {describe, expect, it} from 'vitest';

import {CATALOGUE} from '../i18n/uiMessages.js';
import {createStores} from '../stores/Stores.svelte.js';
import {MockTransport} from '../transport/MockTransport.js';

import {HMIP_METADATA_HINT, looksLikeHmipMetadataFault} from './hmipMetadata.js';

/** B-115 (#174): the HmIP server's null metadata map, a fault -321 that names a class, not the file. */

// The fault string exactly as the HmIP server sent it to the reporter (deleteDevice, FLAGS 5).
const FAULT =
    'deleteDevice: Cannot invoke "java.util.HashMap.keySet()" because "de.eq3.cbcs.legacy.bidcos.rpc.internal.MetadataUtil.metaData" is null';

describe('looksLikeHmipMetadataFault', () => {
    it.each([
        FAULT,
        // setMetadata / reportValueUsage hit the same map through put()
        'Cannot invoke "java.util.HashMap.put(Object, Object)" because "de.eq3.cbcs.legacy.bidcos.rpc.internal.MetadataUtil.metaData" is null',
        `deleteDevice 003965A997FEE6: HmIP-RF (127.0.0.1:32010, xmlrpc): ${FAULT} (-321) (${FAULT}, -321)`,
    ])('matches %s', (message) => {
        expect(looksLikeHmipMetadataFault(message)).toBe(true);
    });

    it.each([
        undefined,
        '',
        'deleteDevice: Generic error (-1)',
        'Cannot invoke "java.util.HashMap.keySet()" because "x" is null',
    ])('does not match %s', (message) => {
        expect(looksLikeHmipMetadataFault(message)).toBe(false);
    });

    it('is translated, and names the file and the repair in both languages', () => {
        const de = createTranslator('de', {catalogue: CATALOGUE}).t(HMIP_METADATA_HINT);
        const en = createTranslator('en', {catalogue: CATALOGUE}).t(HMIP_METADATA_HINT);
        expect(en).toBe(HMIP_METADATA_HINT);
        expect(de).not.toBe(en);
        for (const text of [de, en]) {
            expect(text).toContain('/usr/local/etc/config/crRFD/data/metaData.conf');
            expect(text).toContain('{"metaData":{}}');
            expect(text).toContain('1.5.2');
        }
    });
});

describe('Stores: the HmIP metadata hint (B-115)', () => {
    it('follows a refused deleteDevice once, in the UI language, on every host', async () => {
        const transport = new MockTransport();
        transport.fail('devices.delete', {message: FAULT, kind: 'rpc', faultCode: -321, faultString: FAULT});
        const stores = createStores(transport, {hostScope: {}});
        stores.i18n.language = 'de';

        expect(await stores.devices.remove('HmIP-RF', '003965A997FEE6', 5)).toBe(false);
        const messages = stores.notices.items.map((notice) => notice.message);
        expect(messages).toHaveLength(2);
        expect(messages[0]).toContain('deleteDevice 003965A997FEE6');
        expect(messages[1]).toMatch(/^Der HmIP-Server kann seine Metadaten-Datei/);
        expect(stores.notices.items[1]!.level).toBe('error');

        // once per session: a second refusal adds only its own toast
        await stores.devices.remove('HmIP-RF', '003965A997FEE6', 5);
        expect(stores.notices.items).toHaveLength(3);
    });

    it('not for another fault', async () => {
        const transport = new MockTransport();
        transport.fail('devices.delete', {message: 'Generic error', kind: 'rpc', faultCode: -1, faultString: 'x'});
        const stores = createStores(transport, {hostScope: {}});
        await stores.devices.remove('HmIP-RF', '003965A997FEE6', 5);
        expect(stores.notices.items).toHaveLength(1);
    });
});
