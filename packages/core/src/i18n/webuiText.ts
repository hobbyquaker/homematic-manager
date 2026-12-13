/**
 * B-112: the texts the interface processes write into a link's NAME and DESCRIPTION are partly the CCU WebUI's
 * translation keys. hmipserver names the links a heating group makes `${deviceLinkOfGroup}12` (12: the group's
 * number, its device `INT0000012`), and the WebUI's link list shows every `${key}` through its
 * `translate.lang.*.js` tables (`translateString`). The Links page does the same, with the raw text in the tooltip;
 * the raw text is what is edited and written back, never the translation.
 */
import type {Language} from 'homematic-device-config/engine';

/**
 * The WebUI's texts of the keys seen in link names and descriptions, by language (`translate.lang.group.js`; the
 * trailing space is the WebUI's: the group's number follows).
 *
 * homematic-device-config's `uiLabels` do not carry these keys yet (its task 19). Once a release of it does, the
 * lookup finds them first and this table can go; until then homematic-manager carries the keys itself.
 */
export const WEBUI_TEXT_KEYS: Readonly<Record<string, Readonly<Partial<Record<Language, string>> & {en: string}>>> = {
    deviceLinkOfGroup: {de: 'Verknüpfung durch Gruppe ', en: 'Connection by group '},
};

const TOKEN = /\$\{(\w+)\}/g;

/** True when the text holds a `${key}` the WebUI would translate. */
export function hasWebuiKey(text: string): boolean {
    return text.includes('${') && /\$\{\w+\}/.test(text);
}

/**
 * The text as the WebUI shows it: every `${key}` that `lookup` (the string tables) or {@link WEBUI_TEXT_KEYS} knows
 * replaced by its text in `language` (English for a language the table lacks), an unknown key left as it is.
 *
 * @param lookup answers a key's text, or `undefined` when the string tables do not have it.
 */
export function webuiText(text: string, language: Language, lookup?: (key: string) => string | undefined): string {
    if (!text.includes('${')) {
        return text;
    }
    return text.replace(TOKEN, (token, key: string) => {
        const found = lookup?.(key);
        if (found !== undefined && found !== '') {
            return found;
        }
        const own = WEBUI_TEXT_KEYS[key];
        return own === undefined ? token : (own[language] ?? own.en);
    });
}
