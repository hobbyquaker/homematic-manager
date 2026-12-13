import {describe, expect, it} from 'vitest';

import {hasWebuiKey, WEBUI_TEXT_KEYS, webuiText} from './webuiText.js';

describe('webuiText (B-112)', () => {
    it('shows a heating group link as the WebUI does', () => {
        expect(webuiText('${deviceLinkOfGroup}1', 'de')).toBe('Verknüpfung durch Gruppe 1');
        expect(webuiText('${deviceLinkOfGroup}12', 'en')).toBe('Connection by group 12');
    });

    it('falls back to English for a language the table lacks', () => {
        expect(webuiText('${deviceLinkOfGroup}3', 'tr')).toBe('Connection by group 3');
    });

    it('asks the string tables first', () => {
        const lookup = (key: string) => (key === 'deviceLinkOfGroup' ? 'Gruppe ' : key === 'other' ? 'X' : undefined);
        expect(webuiText('${deviceLinkOfGroup}2 ${other}', 'de', lookup)).toBe('Gruppe 2 X');
        expect(webuiText('${deviceLinkOfGroup}2', 'de', () => '')).toBe('Verknüpfung durch Gruppe 2');
    });

    it('leaves plain text and unknown keys as they are', () => {
        expect(webuiText('Flur', 'de')).toBe('Flur');
        expect(webuiText('', 'de')).toBe('');
        expect(webuiText('${unknownKey} a', 'en', () => undefined)).toBe('${unknownKey} a');
        expect(webuiText('cost ${ 5', 'en')).toBe('cost ${ 5');
    });

    it('tells a text with a key', () => {
        expect(hasWebuiKey('${deviceLinkOfGroup}1')).toBe(true);
        expect(hasWebuiKey('${ x')).toBe(false);
        expect(hasWebuiKey('plain')).toBe(false);
    });

    it('carries German and English for every key', () => {
        for (const texts of Object.values(WEBUI_TEXT_KEYS)) {
            expect(texts.de).toBeTruthy();
            expect(texts.en).toBeTruthy();
        }
    });
});
