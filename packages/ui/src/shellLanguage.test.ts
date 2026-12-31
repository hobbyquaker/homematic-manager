import {fireEvent, screen, waitFor} from '@testing-library/svelte';
import {i18n as kitI18n} from 'occulite-ui/i18n';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';

import {LANGUAGE_STORAGE_KEY} from './lib/stores/AppStore.svelte.js';
import {createStores} from './lib/stores/Stores.svelte.js';
import {DEMO_CONFIG} from './lib/transport/demoData.js';
import {MockTransport} from './lib/transport/MockTransport.js';
import {fakeRouter, fakeShell, MemoryStorage, mountApp, type FakeShell} from './testHarness.js';

/**
 * #175: inside openccu-lite's shell the page follows the system's language, live, as it follows the
 * theme. The choice stored in this browser and in the profile is neither used nor written there; it
 * applies again wherever the shell is not around the page. The demo profile stores German.
 */
describe("the language inside openccu-lite's shell (#175)", () => {
    let transport: MockTransport;

    beforeEach(() => {
        transport = new MockTransport({demo: true});
    });

    afterEach(() => {
        kitI18n.language = 'en';
    });

    function storesIn(shell: FakeShell, storage = new MemoryStorage()) {
        const router = fakeRouter();
        return createStores(transport, {
            location: router.location,
            onHashChange: router.onHashChange,
            storage,
            languages: ['de-DE'],
            shellWindow: shell.window,
        });
    }

    async function openSettings(): Promise<HTMLSelectElement> {
        await fireEvent.click(screen.getByTestId('settings-button'));
        return waitFor(() => screen.getByTestId<HTMLSelectElement>('config-language'));
    }

    it('starts in the language on the URL, before the configuration was read', () => {
        const stores = storesIn(fakeShell('?theme=dark&lang=en'));
        expect(stores.i18n.language).toBe('en');
        stores.dispose();
    });

    it('wins over the choice of this browser and over the profile, and leaves both alone', async () => {
        const storage = new MemoryStorage();
        storage.setItem(LANGUAGE_STORAGE_KEY, 'de');
        const {stores} = await mountApp({transport, storage, shell: fakeShell('?theme=dark&lang=en')});

        expect(stores.i18n.language).toBe('en');
        expect(screen.getByRole('tab', {name: 'Devices'})).toBeTruthy();
        await waitFor(() => expect(document.documentElement.lang).toBe('en'));
        expect(kitI18n.language).toBe('en');
        expect(stores.meta.lookup.languages[0]).toBe('en');
        expect(storage.getItem(LANGUAGE_STORAGE_KEY)).toBe('de');
        expect(stores.app.languageChoice).toBe('de');
        expect(transport.countOf('config.set')).toBe(0);
    });

    it("follows the shell's message: the page, <html lang>, the kit and the CCU's strings", async () => {
        const shell = fakeShell('?theme=dark&lang=en');
        const {stores, storage} = await mountApp({transport, shell});

        shell.post({theme: 'dark', lang: 'de'});

        await waitFor(() => expect(screen.getByRole('tab', {name: 'Geräte'})).toBeTruthy());
        expect(document.documentElement.lang).toBe('de');
        expect(kitI18n.language).toBe('de');
        await waitFor(() => expect(stores.meta.lookup.languages[0]).toBe('de'));

        shell.post({theme: 'dark', lang: 'en'});
        await waitFor(() => expect(screen.getByRole('tab', {name: 'Devices'})).toBeTruthy());
        await waitFor(() => expect(stores.meta.lookup.languages[0]).toBe('en'));
        expect(storage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    });

    it('takes a language that arrives by message alone', async () => {
        const shell = fakeShell('');
        const {stores} = await mountApp({transport, shell});
        expect(stores.i18n.language).toBe('de');
        shell.post({theme: 'light', lang: 'en'});
        await waitFor(() => expect(stores.i18n.language).toBe('en'));
    });

    it('goes by the normal rule for a language it does not have, also when the shell switches to one', async () => {
        const french = storesIn(fakeShell('?theme=dark&lang=fr'));
        expect(french.shellLanguage).toBeUndefined();
        expect(french.i18n.language).toBe('de');
        french.dispose();

        const shell = fakeShell('?theme=dark&lang=en');
        const {stores} = await mountApp({transport, shell});
        expect(stores.i18n.language).toBe('en');
        shell.post({theme: 'dark', lang: 'fr'});
        await waitFor(() => expect(stores.i18n.language).toBe('de'));
    });

    it('stays as it was in a shell that only sends the theme', async () => {
        const {stores, storage} = await mountApp({transport, shell: fakeShell('?theme=dark')});
        expect(stores.shell.embedded).toBe(true);
        expect(stores.i18n.language).toBe('de');

        const select = await openSettings();
        expect(select.disabled).toBe(false);
        expect(screen.queryByTestId('config-language-system')).toBeNull();
        await fireEvent.change(select, {target: {value: 'en'}});
        await fireEvent.click(screen.getByTestId('config-save'));
        await waitFor(() => expect(stores.i18n.language).toBe('en'));
        expect(storage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    });

    it('shows the language field disabled with a note, in the language of the system', async () => {
        const shell = fakeShell('?theme=dark&lang=en');
        await mountApp({transport, shell});
        const select = await openSettings();
        expect(select.disabled).toBe(true);
        expect(select.selectedOptions[0]?.textContent).toBe('English');
        expect(screen.getByTestId('config-language-system').textContent).toBe("The system's language applies here");

        shell.post({theme: 'dark', lang: 'de'});
        await waitFor(() =>
            expect(screen.getByTestId('config-language-system').textContent).toBe('Hier gilt die Sprache des Systems'),
        );
        expect(screen.getByTestId<HTMLSelectElement>('config-language').selectedOptions[0]?.textContent).toBe(
            'Deutsch',
        );
    });

    it.each(['de', undefined] as const)(
        'saves the settings without touching the stored language (profile: %s)',
        async (language) => {
            const connection = {...DEMO_CONFIG.connection};
            delete connection.language;
            transport.result('config.get', {
                ...DEMO_CONFIG,
                connection: language === undefined ? connection : {...connection, language},
            });
            const {stores, storage} = await mountApp({transport, shell: fakeShell('?theme=dark&lang=en')});
            await openSettings();
            await fireEvent.click(screen.getByTestId('config-clear-cache'));
            await fireEvent.click(screen.getByTestId('config-save'));

            await waitFor(() => expect(transport.countOf('config.set')).toBe(1));
            await waitFor(() => expect(stores.app.configDialogOpen).toBe(false));
            expect(transport.lastCall('config.set')?.[0]?.language).toBe(language);
            expect(storage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
            expect(stores.i18n.language).toBe('en');
        },
    );

    it('stops following when it is disposed', async () => {
        const shell = fakeShell('?theme=dark&lang=en');
        const stores = storesIn(shell);
        stores.dispose();
        shell.post({theme: 'dark', lang: 'de'});
        await Promise.resolve();
        expect(stores.i18n.language).toBe('en');
    });

    it('keeps its own choice outside the shell, whatever the address says', async () => {
        const storage = new MemoryStorage();
        storage.setItem(LANGUAGE_STORAGE_KEY, 'de');
        const own = {location: {origin: 'http://system.local', search: '?theme=dark&lang=en'}} as Record<
            string,
            unknown
        >;
        own['self'] = own;
        own['top'] = own;
        own['parent'] = own;
        const {stores} = await mountApp({
            transport,
            storage,
            shell: {window: own as unknown as Window, post: () => undefined},
        });
        expect(stores.i18n.language).toBe('de');
        expect((await openSettings()).disabled).toBe(false);
    });
});
