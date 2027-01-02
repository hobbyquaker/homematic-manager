import type {MessageCatalogue} from '@homematic-manager/core';
import {MESSAGES} from '@homematic-manager/core';

/**
 * The strings the 3.0 shell needs and 2.7 never had: the theme and language switches, the RPC log
 * drawer that replaces the modal RPC dialog, the table's filter row, and the placeholders for what
 * task 8 still has to build.
 *
 * They live here rather than in `packages/core/src/i18n/messages.ts` because they are UI chrome,
 * not domain vocabulary - core's catalogue is the 2.x `language.json` and the message texts the
 * backend can produce. Should any of these turn out to be needed outside the UI, moving a key over
 * is a one-line change; the merged catalogue below keeps the lookup identical either way.
 */
export const UI_MESSAGES: MessageCatalogue = {
    Filter: {de: 'Filter', en: 'Filter'},
    'Filter all columns': {de: 'Alle Spalten filtern', en: 'Filter all columns'},
    Language: {de: 'Sprache', en: 'Language'},
    // D-36: the first entry of the language setting, and the default.
    'Browser language': {de: 'Sprache des Browsers', en: 'Browser language'},
    // #175: under the disabled language setting inside openccu-lite's shell.
    "The system's language applies here": {
        de: 'Hier gilt die Sprache des Systems',
        en: "The system's language applies here",
    },
    // Task 22: the drag handle on the RPC drawer's upper edge.
    'Resize the RPC log': {de: 'Größe des RPC-Protokolls ändern', en: 'Resize the RPC log'},
    Theme: {de: 'Design', en: 'Theme'},
    'Theme: light': {de: 'Design: hell', en: 'Theme: light'},
    'Theme: dark': {de: 'Design: dunkel', en: 'Theme: dark'},
    'Theme: system': {de: 'Design: System', en: 'Theme: system'},
    Close: {de: 'Schließen', en: 'Close'},
    Apply: {de: 'Übernehmen', en: 'Apply'},
    Connected: {de: 'Verbunden', en: 'Connected'},
    'Not connected': {de: 'Nicht verbunden', en: 'Not connected'},
    'Not present': {de: 'Nicht vorhanden', en: 'Not present'},
    // B-28: an interface whose init or probe timed out, and the popup's button that tries those at once
    'Not answering': {de: 'Antwortet nicht', en: 'Not answering'},
    'Retry now': {de: 'Jetzt erneut versuchen', en: 'Retry now'},
    Subscribing: {de: 'Anmeldung läuft', en: 'Subscribing'},
    // Task 56: an interface whose process is not up yet at the start, tried again within seconds
    Waiting: {de: 'Wartet', en: 'Waiting'},
    // B-56: an interface that lost its subscription (no PONG) and is subscribed again
    Reconnecting: {de: 'Verbindet neu', en: 'Reconnecting'},
    'Pending changes': {de: 'Offene Änderungen', en: 'Pending changes'},
    // D-32: shown only where the host has a login at all - the CCU addon in --auth-mode rega
    'Logged in as {user}': {de: 'Angemeldet als {user}', en: 'Logged in as {user}'},
    'Log out': {de: 'Abmelden', en: 'Log out'},
    Team: {de: 'Team', en: 'Team'},
    'Own team': {de: 'Eigenes Team', en: 'Own team'},
    Members: {de: 'Mitglieder', en: 'Members'},
    // Task 57: the heating groups of openccu-lite - the Groups tab of VirtualDevices and its two
    // dialogs. The words are the CCU WebUI's where it has them (Settings → Groups).
    Groups: {de: 'Gruppen', en: 'Groups'},
    Loading: {de: 'Wird geladen', en: 'Loading'},
    'Heating groups': {de: 'Heizungsgruppen', en: 'Heating groups'},
    'New group': {de: 'Neue Gruppe', en: 'New group'},
    'Edit group': {de: 'Gruppe bearbeiten', en: 'Edit group'},
    'Delete group': {de: 'Gruppe löschen', en: 'Delete group'},
    'Group name': {de: 'Gruppenname', en: 'Group name'},
    'Group type': {de: 'Gruppentyp', en: 'Group type'},
    'Virtual device': {de: 'Virtuelles Gerät', en: 'Virtual device'},
    'No groups yet': {de: 'Noch keine Gruppen', en: 'No groups yet'},
    '{count} groups': {
        de: {one: '{count} Gruppe', other: '{count} Gruppen'},
        en: {one: '{count} group', other: '{count} groups'},
    },
    'Select a group': {de: 'Eine Gruppe auswählen', en: 'Select a group'},
    'Addable devices': {de: 'Hinzufügbare Geräte', en: 'Addable devices'},
    'Already connected devices': {de: 'Bereits verknüpfte Geräte', en: 'Already connected devices'},
    'There are no other devices available': {
        de: 'Es sind keine weiteren Geräte vorhanden',
        en: 'There are no other devices available',
    },
    'There are no devices in the group': {
        de: 'Es sind keine Geräte in der Gruppe',
        en: 'There are no devices in the group',
    },
    'Configuration pending: {list}': {de: 'Konfiguration ausstehend: {list}', en: 'Configuration pending: {list}'},
    'The direct device connections of these devices are still being configured': {
        de: 'Die direkten Verknüpfungen dieser Geräte werden noch konfiguriert',
        en: 'The direct device connections of these devices are still being configured',
    },
    'The members leave the group and the virtual device {device} is removed': {
        de: 'Die Mitglieder verlassen die Gruppe, das virtuelle Gerät {device} wird entfernt',
        en: 'The members leave the group and the virtual device {device} is removed',
    },
    'Needs the administrator role on the system': {
        de: 'Erfordert die Administratorrolle auf dem System',
        en: 'Needs the administrator role on the system',
    },
    'Heating groups are not available here': {
        de: 'Heizungsgruppen sind hier nicht verfügbar',
        en: 'Heating groups are not available here',
    },
    // the group types as the system labels them - the WebUI's own keys, and its own words for them
    Heating_Control: {de: 'Heizungssteuerung', en: 'Heating control'},
    'HmIP-Heizungssteuerung': {de: 'HmIP-Heizungssteuerung', en: 'HmIP heating control'},
    'This channel does not belong to a team': {
        de: 'Dieser Kanal gehört zu keinem Team',
        en: 'This channel does not belong to a team',
    },
    'The interface knows no other team yet': {
        de: 'Die Schnittstelle kennt noch kein anderes Team',
        en: 'The interface knows no other team yet',
    },
    // Task 58: smoke groups in the device list - BidCos teams and the HmIP GROUP_n
    'Smoke group': {de: 'Rauchmeldergruppe', en: 'Smoke group'},
    'Smoke group {n}': {de: 'Rauchmeldergruppe {n}', en: 'Smoke group {n}'},
    '{count} detectors': {
        de: {one: '{count} Melder', other: '{count} Melder'},
        en: {one: '{count} detector', other: '{count} detectors'},
    },
    'New smoke group': {de: 'Neue Rauchmeldergruppe', en: 'New smoke group'},
    // Task 64: the MASTER dialog's button to the channel's own button, a link profile of the channel with itself
    'Internal key…': {de: 'Interne Taste…', en: 'Internal key…'},
    'Internal key': {de: 'Interne Taste', en: 'Internal key'},
    // B-64: under the inbox button of the pairing dialog
    'The names reach the CCU once the device is confirmed in the ReGa inbox.': {
        de: 'Die Namen kommen auf der CCU an, sobald das Gerät im ReGa-Posteingang bestätigt ist.',
        en: 'The names reach the CCU once the device is confirmed in the ReGa inbox.',
    },
    // B-59: one line on a link profile change, instead of a warning per parameter
    'The profile names {count} parameters this firmware does not have': {
        de: {
            one: 'Das Profil nennt {count} Parameter, den diese Firmware nicht hat',
            other: 'Das Profil nennt {count} Parameter, die diese Firmware nicht hat',
        },
        en: {
            one: 'The profile names {count} parameter this firmware does not have',
            other: 'The profile names {count} parameters this firmware does not have',
        },
    },
    'Only available on HmIP interfaces': {
        de: 'Nur auf HmIP-Schnittstellen verfügbar',
        en: 'Only available on HmIP interfaces',
    },
    'This interface has no smoke detector': {
        de: 'Diese Schnittstelle hat keinen Rauchmelder',
        en: 'This interface has no smoke detector',
    },
    'All eight smoke groups are in use': {
        de: 'Alle acht Rauchmeldergruppen sind belegt',
        en: 'All eight smoke groups are in use',
    },
    'in {team}': {de: 'in {team}', en: 'in {team}'},
    'also in {groups}': {de: 'auch in {groups}', en: 'also in {groups}'},
    'A new group takes the lowest free number.': {
        de: 'Eine neue Gruppe bekommt die niedrigste freie Nummer.',
        en: 'A new group takes the lowest free number.',
    },
    'Changes are written to the detectors and take effect once each detector has picked them up.': {
        de: 'Änderungen werden in die Melder geschrieben und gelten, sobald jeder Melder sie übernommen hat.',
        en: 'Changes are written to the detectors and take effect once each detector has picked them up.',
    },
    'cannot be grouped - no GROUP parameters': {
        de: 'nicht gruppierbar - keine GROUP-Parameter',
        en: 'cannot be grouped - no GROUP parameters',
    },
    'Confirm the ReGa inbox': {de: 'ReGa-Posteingang bestätigen', en: 'Confirm the ReGa inbox'},
    'Confirm the ReGa inbox automatically': {
        de: 'ReGa-Posteingang automatisch bestätigen',
        en: 'Confirm the ReGa inbox automatically',
    },
    'The ReGa inbox is empty': {de: 'Der ReGa-Posteingang ist leer', en: 'The ReGa inbox is empty'},
    Confirmed: {de: 'Bestätigt', en: 'Confirmed'},
    Template: {de: 'Vorlage', en: 'Template'},
    'Save as template': {de: 'Als Vorlage speichern', en: 'Save as template'},
    'Apply template': {de: 'Vorlage anwenden', en: 'Apply template'},
    'Delete template': {de: 'Vorlage löschen', en: 'Delete template'},
    'Template name': {de: 'Name der Vorlage', en: 'Template name'},
    'No template for this pair of channel types': {
        de: 'Keine Vorlage für diese Kanaltypen',
        en: 'No template for this pair of channel types',
    },
    'Create link as sender': {de: 'Verknüpfung als Sender anlegen', en: 'Create link as sender'},
    'Create link as receiver': {de: 'Verknüpfung als Empfänger anlegen', en: 'Create link as receiver'},
    'Show links': {de: 'Verknüpfungen anzeigen', en: 'Show links'},
    Unreach: {de: 'Ausfälle', en: 'Unreach'},
    'Reset the unreach counters': {de: 'Ausfallzähler zurücksetzen', en: 'Reset the unreach counters'},
    // #147, task 34: the label says when it acts, and switching it on asks about what is already listed
    'Acknowledge STICKY_UNREACH automatically as they occur': {
        de: 'STICKY_UNREACH automatisch bestätigen, sobald sie auftreten',
        en: 'Acknowledge STICKY_UNREACH automatically as they occur',
    },
    'Acknowledging is a write to the device. Switching this on asks once about the messages already in the list.': {
        de: 'Das Bestätigen schreibt in das Gerät. Beim Einschalten wird einmal gefragt, was mit den Meldungen geschieht, die schon in der Liste stehen.',
        en: 'Acknowledging is a write to the device. Switching this on asks once about the messages already in the list.',
    },
    'Acknowledge the messages already in the list?': {
        de: 'Die Meldungen in der Liste auch bestätigen?',
        en: 'Acknowledge the messages already in the list?',
    },
    // #147 (Herbert-Testmann, 2026-09-12): the first wording had to be read twice; the maintainer chose
    // this one - what is there, what happens from now on, and two buttons that say which messages
    '{count} STICKY_UNREACH messages are already listed. New ones are acknowledged automatically from now on.': {
        de: {
            one: 'In der Liste steht schon 1 STICKY_UNREACH-Meldung. Neue werden ab jetzt automatisch bestätigt.',
            other: 'In der Liste stehen schon {count} STICKY_UNREACH-Meldungen. Neue werden ab jetzt automatisch bestätigt.',
        },
        en: {
            one: '1 STICKY_UNREACH message is already listed. New ones are acknowledged automatically from now on.',
            other: '{count} STICKY_UNREACH messages are already listed. New ones are acknowledged automatically from now on.',
        },
    },
    'Each acknowledgement is a write to the device. Afterwards the list no longer shows which devices were away; the unreach counter in the RSSI tab keeps that.':
        {
            de: 'Jede Bestätigung schreibt in das Gerät. Danach zeigt die Liste nicht mehr, welche Geräte nicht erreichbar waren; der Ausfallzähler im Reiter Funk behält das.',
            en: 'Each acknowledgement is a write to the device. Afterwards the list no longer shows which devices were away; the unreach counter in the RSSI tab keeps that.',
        },
    'Acknowledge existing': {de: 'Vorhandene bestätigen', en: 'Acknowledge existing'},
    'Only new ones': {de: 'Nur neue', en: 'Only new ones'},
    '{count} messages in the list are acknowledged when this is saved': {
        de: {
            one: 'Die Meldung in der Liste wird beim Speichern bestätigt',
            other: 'Die {count} Meldungen in der Liste werden beim Speichern bestätigt',
        },
        en: {
            one: 'The message in the list is acknowledged when this is saved',
            other: 'The {count} messages in the list are acknowledged when this is saved',
        },
    },
    'Used for every pair without its own name': {
        de: 'Gilt für jedes Paar ohne eigenen Namen',
        en: 'Used for every pair without its own name',
    },
    'Nothing is staged': {de: 'Nichts vorgemerkt', en: 'Nothing is staged'},
    'Add to pending changes': {de: 'Zu den offenen Änderungen', en: 'Add to pending changes'},
    'Discard all': {de: 'Alle verwerfen', en: 'Discard all'},
    '{count} changes staged': {
        de: {one: 'Eine Änderung vorgemerkt', other: '{count} Änderungen vorgemerkt'},
        en: {one: 'One change staged', other: '{count} changes staged'},
    },
    'The camera is only available over https or on localhost. Open the page with its https address (the CCU serves it on its https port too, with a certificate warning) or type the key in by hand.':
        {
            de:
                'Die Kamera ist nur über https oder auf localhost verfügbar. Öffnen Sie die Seite über ihre ' +
                'https-Adresse (die CCU liefert sie auch über ihren https-Port aus, mit Zertifikatswarnung) ' +
                'oder geben Sie den Schlüssel von Hand ein.',
            en:
                'The camera is only available over https or on localhost. Open the page with its https ' +
                'address (the CCU serves it on its https port too, with a certificate warning) or type the ' +
                'key in by hand.',
        },
    'Add by serial number': {de: 'Per Seriennummer anlernen', en: 'Add by serial number'},
    'RPC log': {de: 'RPC-Protokoll', en: 'RPC log'},
    'Show RPC log': {de: 'RPC-Protokoll anzeigen', en: 'Show RPC log'},
    'No RPC calls yet': {de: 'Noch keine RPC-Aufrufe', en: 'No RPC calls yet'},
    'in progress': {de: 'läuft', en: 'in progress'},
    // Task 93: hmipserver's FIRMWARE_UPDATE_STATE in the device table's firmware column, and rfd's update pending;
    // task 96: in the app's own words, with a tooltip where the state needs explaining
    'up to date': {de: 'aktuell', en: 'up to date'},
    'queued for transfer': {de: 'wartet auf die Übertragung', en: 'queued for transfer'},
    transferring: {de: 'wird übertragen', en: 'transferring'},
    'waiting for the device': {de: 'wartet auf das Gerät', en: 'waiting for the device'},
    installing: {de: 'wird installiert', en: 'installing'},
    'update pending': {de: 'Update ausstehend', en: 'update pending'},
    // task 99: the update or install was asked for and the interface does not report it yet (it was "in progress")
    'firmware requested': {de: 'angefordert …', en: 'requested …'},
    'firmware requested hint': {
        de: 'Das Update ist angefordert. Ein Batteriegerät beginnt erst, wenn es das nächste Mal wach ist; manche Geräte wollen dafür ihre Systemtaste gedrückt bekommen.',
        en: 'The update has been requested. A battery device starts only when it is awake the next time; some want their system button pressed for it.',
    },
    'firmware queued hint': {
        de: 'Die Firmware liegt auf dem System und wartet, bis sie an der Reihe ist: Die Schnittstelle überträgt an ein Gerät nach dem anderen.',
        en: 'The firmware is on the system and waits for its turn: the interface transfers to one device at a time.',
    },
    'firmware transfer hint': {
        de: 'Die Firmware wird im Hintergrund an das Gerät übertragen, an ein Gerät nach dem anderen. Ein Batteriegerät empfängt sie nur, solange es wach ist; das kann 8 bis 42 Stunden dauern. Danach erscheint der Button zum Installieren.',
        en: 'The firmware is being transferred to the device in the background, one device after the other. A battery device receives it only while awake; this can take 8 to 42 hours. The install button appears once it is through.',
    },
    'firmware interrupted hint': {
        de: 'Das Gerät hat nicht geantwortet; die Übertragung wird von selbst dort fortgesetzt, wo sie stehen geblieben ist, sobald das Gerät wieder erreichbar ist.',
        en: 'The device did not answer; the transfer continues by itself from where it stopped once the device is reachable again.',
    },
    'firmware install pending hint': {
        de: 'Das Gerät wartet auf die Installation. Bei einem Batteriegerät muss eventuell die Systemtaste gedrückt werden.',
        en: 'The device waits for the install. A battery device may need its system button pressed.',
    },
    Duration: {de: 'Dauer', en: 'Duration'},
    Method: {de: 'Methode', en: 'Method'},
    Result: {de: 'Ergebnis', en: 'Result'},
    Interface: {de: 'Schnittstelle', en: 'Interface'},
    Channels: {de: 'Kanäle', en: 'Channels'},
    Name: {de: 'Name', en: 'Name'},
    Timestamp: {de: 'Zeitstempel', en: 'Timestamp'},
    Value: {de: 'Wert', en: 'Value'},
    Message: {de: 'Meldung', en: 'Message'},
    Since: {de: 'Seit', en: 'Since'},
    // Task 36: the tooltip of a Since cell - the CCU's Erste Meldung, or this application's first sight
    'First reported, from the CCU': {de: 'Erste Meldung, von der CCU', en: 'First reported, from the CCU'},
    'First seen by the Homematic Manager': {
        de: 'Vom Homematic Manager zuerst gesehen',
        en: 'First seen by the Homematic Manager',
    },
    // Task 82 (task 68): the Since of a remote openccu-lite connection, the state store's last change
    'Last changed, from the openccu-lite system': {
        de: 'Letzte Änderung, vom openccu-lite-System',
        en: 'Last changed, from the openccu-lite system',
    },
    // Task 82: a VALUES row's time from the openccu-lite system's state store, and its tooltip
    'since {time}': {de: 'seit {time}', en: 'since {time}'},
    restored: {de: 'wiederhergestellt', en: 'restored'},
    'Last change: {time}': {de: 'Letzte Änderung: {time}', en: 'Last change: {time}'},
    'Last report: {time}': {de: 'Letzte Meldung: {time}', en: 'Last report: {time}'},
    'Restored by the system from its own file; no device has reported it since the system started.': {
        de: 'Vom System aus seiner eigenen Datei wiederhergestellt; seit dem Start des Systems hat es kein Gerät gemeldet.',
        en: 'Restored by the system from its own file; no device has reported it since the system started.',
    },
    "The openccu-lite system's clock": {de: 'Die Uhr des openccu-lite-Systems', en: "The openccu-lite system's clock"},
    // B-74 (#150): the tooltip of a message only ReGa lists - the WebUI shows it, the interface no longer does
    'Listed by the CCU only; the interface no longer reports it': {
        de: 'Nur von der CCU geführt; die Schnittstelle meldet sie nicht mehr',
        en: 'Listed by the CCU only; the interface no longer reports it',
    },
    Clear: {de: 'Leeren', en: 'Clear'},
    'No data': {de: 'Keine Daten', en: 'No data'},
    'Nothing selected': {de: 'Nichts ausgewählt', en: 'Nothing selected'},
    'Comes with task 8': {
        de: 'Diese Funktion kommt mit Aufgabe 8.',
        en: 'This function arrives with task 8.',
    },
    'Select an interface': {de: 'Schnittstelle auswählen', en: 'Select an interface'},
    // Task 21: the header's summary mark, and the second line under an interface in the popup.
    'All interfaces are connected': {
        de: 'Alle Schnittstellen verbunden',
        en: 'All interfaces are connected',
    },
    'Not every interface is connected': {
        de: 'Nicht jede Schnittstelle ist verbunden',
        en: 'Not every interface is connected',
    },
    // `{count} devices` is core's own plural key and is used as it is.
    'Duty cycle {value} %': {de: 'Duty Cycle {value} %', en: 'Duty cycle {value} %'},
    // B-107: the addon an interface of an openccu-lite system comes from (Logic's)
    'Addon {id}': {de: 'Addon {id}', en: 'Addon {id}'},
    // Task 38: the popup's callback line - why an interface has no callback, and what a container must publish.
    'Callback port {port} is in use': {de: 'Callback-Port {port} ist belegt', en: 'Callback port {port} is in use'},
    'Callback port {port} cannot be opened': {
        de: 'Callback-Port {port} lässt sich nicht öffnen',
        en: 'Callback port {port} cannot be opened',
    },
    'Publish this port unchanged': {
        de: 'Diesen Port unverändert veröffentlichen',
        en: 'Publish this port unchanged',
    },
    'Use ReGa': {de: 'ReGa verwenden', en: 'Use ReGa'},
    'Detect interfaces': {de: 'Schnittstellen erkennen', en: 'Detect interfaces'},
    Interfaces: {de: 'Schnittstellen', en: 'Interfaces'},
    'Callback address': {de: 'Callback-Adresse', en: 'Callback address'},
    // B-53 (#162, #165): the automatic callback address, why it is that one, and a set one that does not fit.
    'Automatic ({address}, {why})': {de: 'Automatisch ({address}, {why})', en: 'Automatic ({address}, {why})'},
    "in the CCU's network": {de: 'im Netz der CCU', en: "in the CCU's network"},
    'on the route to the CCU': {de: 'auf dem Weg zur CCU', en: 'on the route to the CCU'},
    'the CCU is on this machine': {de: 'die CCU ist auf diesem Rechner', en: 'the CCU is on this machine'},
    'no better match': {de: 'keine bessere Wahl', en: 'no better match'},
    "not in the CCU's network": {de: 'nicht im Netz der CCU', en: "not in the CCU's network"},
    'link-local': {de: 'link-lokal', en: 'link-local'},
    'Use automatic': {de: 'Automatisch verwenden', en: 'Use automatic'},
    'The callback address {address} is not an address of this machine; {auto} is used instead': {
        de: 'Die Callback-Adresse {address} ist keine Adresse dieses Rechners; stattdessen wird {auto} verwendet',
        en: 'The callback address {address} is not an address of this machine; {auto} is used instead',
    },
    "The callback address {address} is not in the CCU's network; the CCU may not reach it and send no events": {
        de: 'Die Callback-Adresse {address} liegt nicht im Netz der CCU; die CCU erreicht sie womöglich nicht und sendet keine Ereignisse',
        en: "The callback address {address} is not in the CCU's network; the CCU may not reach it and send no events",
    },
    "Automatic takes this machine's address in the CCU's network, else the one on the route to the CCU": {
        de: 'Automatisch nimmt die Adresse dieses Rechners im Netz der CCU, sonst die auf dem Weg zur CCU',
        en: "Automatic takes this machine's address in the CCU's network, else the one on the route to the CCU",
    },
    'Callback XML-RPC port': {de: 'Callback-Port XML-RPC', en: 'Callback XML-RPC port'},
    'Callback BIN-RPC port': {de: 'Callback-Port BIN-RPC', en: 'Callback BIN-RPC port'},
    'Use TLS': {de: 'TLS verwenden', en: 'Use TLS'},
    'Use Auth': {de: 'Authentifizierung verwenden', en: 'Use Auth'},
    'Auth User': {de: 'Benutzer', en: 'Auth User'},
    'Auth Pass': {de: 'Passwort', en: 'Auth Pass'},
    'RPC Delay (ms)': {de: 'RPC-Pause (ms)', en: 'RPC Delay (ms)'},
    'RPC Log Folder': {de: 'RPC-Log-Verzeichnis', en: 'RPC Log Folder'},
    'Clear Cache': {de: 'Cache leeren', en: 'Clear Cache'},
    'Discovered CCUs': {de: 'Gefundene CCUs', en: 'Discovered CCUs'},
    Discover: {de: 'Suchen', en: 'Discover'},
    'Free port': {de: 'freier Port', en: 'Free port'},
    '0 picks a free port': {de: '0 wählt einen freien Port', en: '0 picks a free port'},
    // Task 35: in the CCU addon a 0 means the addon's fixed port, and a free one only when it is taken
    '0 uses port {port}, or a free one when it is taken': {
        de: '0 verwendet Port {port} oder, wenn er belegt ist, einen freien',
        en: '0 uses port {port}, or a free one when it is taken',
    },
    // Task 38: a callback field the host was started with; `{option}` is `HMM_CALLBACK_IP / --callback-ip`
    'Set at start ({option})': {de: 'Beim Start festgelegt ({option})', en: 'Set at start ({option})'},
    // B-67: a system that redirects to https:// with a certificate nothing trusts
    Certificate: {de: 'Zertifikat', en: 'Certificate'},
    'The certificate of {url} is not trusted ({code})': {
        de: 'Dem Zertifikat von {url} wird nicht vertraut ({code})',
        en: 'The certificate of {url} is not trusted ({code})',
    },
    'The certificate of {url} is not trusted ({code}). Until it is, whether this is an openccu-lite system is not known.':
        {
            de: 'Dem Zertifikat von {url} wird nicht vertraut ({code}). Bis dahin ist unbekannt, ob dies ein openccu-lite-System ist.',
            en: 'The certificate of {url} is not trusted ({code}). Until it is, whether this is an openccu-lite system is not known.',
        },
    '{subject}, issued by {issuer}, valid until {validTo}': {
        de: '{subject}, ausgestellt von {issuer}, gültig bis {validTo}',
        en: '{subject}, issued by {issuer}, valid until {validTo}',
    },
    'Trust this certificate': {de: 'Diesem Zertifikat vertrauen', en: 'Trust this certificate'},
    'Trust the CA {name}': {de: 'Der CA {name} vertrauen', en: 'Trust the CA {name}'},
    'A trusted certificate holds whatever name the system is reached by, until it is renewed; a trusted CA also covers its renewals, but the name must match the certificate.':
        {
            de: 'Ein vertrautes Zertifikat gilt unter jedem Namen des Systems, bis es erneuert wird; eine vertraute CA gilt auch für Erneuerungen, aber der Name muss zum Zertifikat passen.',
            en: 'A trusted certificate holds whatever name the system is reached by, until it is renewed; a trusted CA also covers its renewals, but the name must match the certificate.',
        },
    'Trusted certificates': {de: 'Vertraute Zertifikate', en: 'Trusted certificates'},
    '{count} certificates or CAs of the system are trusted': {
        de: {
            one: '{count} Zertifikat oder CA des Systems wird vertraut',
            other: '{count} Zertifikaten oder CAs des Systems wird vertraut',
        },
        en: {
            one: '{count} certificate or CA of the system is trusted',
            other: '{count} certificates or CAs of the system are trusted',
        },
    },
    'Forget them': {de: 'Vergessen', en: 'Forget them'},
    // B-70 (D-31): the idle time of a host that drops its subscriptions with no page open
    'Unsubscribe when idle': {de: 'Abmelden bei Inaktivität', en: 'Unsubscribe when idle'},
    'Default ({time})': {de: 'Voreinstellung ({time})', en: 'Default ({time})'},
    'Never unsubscribe': {de: 'Nie abmelden', en: 'Never unsubscribe'},
    '{count} seconds': {
        de: {one: '{count} Sekunde', other: '{count} Sekunden'},
        en: {one: '{count} second', other: '{count} seconds'},
    },
    '{count} minutes': {
        de: {one: '{count} Minute', other: '{count} Minuten'},
        en: {one: '{count} minute', other: '{count} minutes'},
    },
    '{count} hours': {
        de: {one: '{count} Stunde', other: '{count} Stunden'},
        en: {one: '{count} hour', other: '{count} hours'},
    },
    'With no page open, the event subscriptions are dropped after this time and taken up again when a page is opened': {
        de: 'Ist keine Seite geöffnet, werden die Event-Anmeldungen nach dieser Zeit beendet und beim Öffnen einer Seite wieder aufgenommen',
        en: 'With no page open, the event subscriptions are dropped after this time and taken up again when a page is opened',
    },
    Dismiss: {de: 'Ausblenden', en: 'Dismiss'},
    // The toast stack collapses everything past the fifth into this counter (D-34).
    '{count} more': {
        de: {one: '{count} weitere', other: '{count} weitere'},
        en: {one: '{count} more', other: '{count} more'},
    },
    'Show fewer': {de: 'Weniger anzeigen', en: 'Show fewer'},
    'Add device': {de: 'Gerät anlernen', en: 'Add device'},
    // Task 28: the Devices tab's captioned main action; "Add device" stays the pairing dialog's title.
    'Pair device': {de: 'Gerät anlernen', en: 'Pair device'},
    'reportValueUsage 0': {de: 'reportValueUsage 0', en: 'reportValueUsage 0'},
    'reportValueUsage 1': {de: 'reportValueUsage 1', en: 'reportValueUsage 1'},
    'Expand row': {de: 'Zeile aufklappen', en: 'Expand row'},
    'Collapse row': {de: 'Zeile zuklappen', en: 'Collapse row'},
    'Sorted ascending': {de: 'Aufsteigend sortiert', en: 'Sorted ascending'},
    'Sorted descending': {de: 'Absteigend sortiert', en: 'Sorted descending'},
    'Showing {shown} of {total}': {de: 'Zeige {shown} von {total}', en: 'Showing {shown} of {total}'},
    'No devices - the interface has not reported any yet': {
        de: 'Keine Geräte - die Schnittstelle hat noch keine gemeldet',
        en: 'No devices - the interface has not reported any yet',
    },
    // #143: the same for the room and function filter, which sits above the grid and is applied
    // before the table sees the rows.
    'No device matches the room or function filter': {
        de: 'Kein Gerät passt zum Raum- oder Gewerkefilter',
        en: 'No device matches the room or function filter',
    },
    // BUGS.md B-1: a filter that leaves nothing has to say so; the old text blamed the interface.
    'No row matches the filter': {de: 'Keine Zeile passt zum Filter', en: 'No row matches the filter'},
    'Clear filter': {de: 'Filter löschen', en: 'Clear filter'},
    // Task 40 (#157): the drag handle on a column label, and the menu of the column labels
    'Resize column {column}': {de: 'Breite der Spalte {column} ändern', en: 'Resize column {column}'},
    'Fit column to content': {de: 'Spaltenbreite an den Inhalt anpassen', en: 'Fit column to content'},
    'Reset column widths': {de: 'Spaltenbreiten zurücksetzen', en: 'Reset column widths'},
    'Column widths': {de: 'Spaltenbreiten', en: 'Column widths'},
    // Task 47: the copy button of a name or an address cell, and what it says after a click
    'Copy name': {de: 'Namen kopieren', en: 'Copy name'},
    'Copy address': {de: 'Adresse kopieren', en: 'Copy address'},
    Copied: {de: 'Kopiert', en: 'Copied'},
    'Could not copy - the text is selected': {
        de: 'Kopieren nicht möglich - der Text ist markiert',
        en: 'Could not copy - the text is selected',
    },
    // BUGS.md B-2: the receiver a BidCos-RF device is configured for, in the Funk dialog.
    Configured: {de: 'Konfiguriert', en: 'Configured'},
    'Use {interface} as receiver': {
        de: '{interface} als Empfänger verwenden',
        en: 'Use {interface} as receiver',
    },
    // Issue #69: the dry run that assigns every BidCos-RF device to the interface that hears it best.
    'Assign the best receiver': {de: 'Besten Empfänger zuweisen', en: 'Assign the best receiver'},
    'Best receiver': {de: 'Bester Empfänger', en: 'Best receiver'},
    'Only one interface': {de: 'Nur eine Schnittstelle', en: 'Only one interface'},
    'Which interface receives each device best, from the levels the interfaces last measured. Nothing is written until you confirm; every device is one setBidcosInterface.':
        {
            de: 'Welche Schnittstelle jedes Gerät am besten empfängt, aus den zuletzt gemessenen Pegeln. Geschrieben wird erst nach Bestätigung, jedes Gerät ist ein setBidcosInterface.',
            en: 'Which interface receives each device best, from the levels the interfaces last measured. Nothing is written until you confirm; every device is one setBidcosInterface.',
        },
    Margin: {de: 'Mindestabstand', en: 'Margin'},
    'A switch is proposed only when the best interface receives the device at least this much better than the configured one - two reads of the same link differ by a few dB.':
        {
            de: 'Ein Wechsel wird nur vorgeschlagen, wenn die beste Schnittstelle das Gerät um mindestens so viel besser empfängt als die konfigurierte - zwei Messungen derselben Strecke unterscheiden sich um einige dB.',
            en: 'A switch is proposed only when the best interface receives the device at least this much better than the configured one - two reads of the same link differ by a few dB.',
        },
    Proposed: {de: 'Vorgeschlagen', en: 'Proposed'},
    // #161: the bands of core's `RSSI_BANDS`, in the tooltip of an RSSI pill ("-65 dBm · Ausreichend")
    'Very good (maximum)': {de: 'Sehr gut (Maximum)', en: 'Very good (maximum)'},
    'Very good': {de: 'Sehr gut', en: 'Very good'},
    Good: {de: 'Gut', en: 'Good'},
    'Good (normal operation)': {de: 'Gut (Normalbetrieb)', en: 'Good (normal operation)'},
    Sufficient: {de: 'Ausreichend', en: 'Sufficient'},
    'Sufficient to weak': {de: 'Ausreichend bis schwach', en: 'Sufficient to weak'},
    Poor: {de: 'Schlecht', en: 'Poor'},
    Critical: {de: 'Kritisch', en: 'Critical'},
    Gain: {de: 'Gewinn', en: 'Gain'},
    'Below the margin': {de: 'Unter dem Mindestabstand', en: 'Below the margin'},
    'Not heard by the configured receiver': {
        de: 'Vom konfigurierten Empfänger nicht gehört',
        en: 'Not heard by the configured receiver',
    },
    'Every device is on the receiver that hears it best': {
        de: 'Jedes Gerät ist auf dem Empfänger, der es am besten hört',
        en: 'Every device is on the receiver that hears it best',
    },
    'Not listed: {keep} on their best receiver, {unmeasured} without a measurement, {roaming} roaming': {
        de: 'Nicht aufgeführt: {keep} auf ihrem besten Empfänger, {unmeasured} ohne Messwert, {roaming} mit Roaming',
        en: 'Not listed: {keep} on their best receiver, {unmeasured} without a measurement, {roaming} roaming',
    },
    'Assign ({count})': {de: 'Zuweisen ({count})', en: 'Assign ({count})'},
    '{done} of {total} assigned': {de: '{done} von {total} zugewiesen', en: '{done} of {total} assigned'},
    install: {de: 'installieren', en: 'install'},
    'Install firmware {version}': {de: 'Firmware {version} installieren', en: 'Install firmware {version}'},

    // The device actions. 2.x had these as German literals that its own translator mapped to
    // themselves in English (#119); here English is the key and German the translation.
    'Overwrite channel names': {de: 'Kanalnamen überschreiben', en: 'Overwrite channel names'},
    'Do you really want to delete the device {name}?': {
        de: 'Wollen Sie das Gerät {name} wirklich löschen?',
        en: 'Do you really want to delete the device {name}?',
    },
    'Unlearn and reset the device to factory defaults': {
        de: 'Ablernen und Gerät auf Werkseinstellungen zurücksetzen',
        en: 'Unlearn and reset the device to factory defaults',
    },
    'Unlearn only (direct links are kept)': {
        de: 'Nur ablernen (Direktverknüpfungen bleiben erhalten)',
        en: 'Unlearn only (direct links are kept)',
    },
    'If the device cannot be reached:': {
        de: 'Falls Gerät nicht erreichbar:',
        en: 'If the device cannot be reached:',
    },
    'Delete at the next opportunity': {
        de: 'Bei nächster Gelegenheit löschen',
        en: 'Delete at the next opportunity',
    },
    'Delete from the interface process only': {
        de: 'Nur aus dem Schnittstellenprozess löschen',
        en: 'Delete from the interface process only',
    },
    'New device': {de: 'Neues Gerät', en: 'New device'},
    'No suitable device available': {de: 'Kein passendes Gerät vorhanden', en: 'No suitable device available'},
    'Select a device': {de: 'Ein Gerät auswählen', en: 'Select a device'},
    'Select one or more channels': {de: 'Einen oder mehrere Kanäle auswählen', en: 'Select one or more channels'},
    'This device carries the DontDelete flag': {
        de: 'Dieses Gerät trägt das Flag DontDelete',
        en: 'This device carries the DontDelete flag',
    },
    // Task 101: the HmIP-CCU3's, RPI-RF-MOD's or HmIP-RFUSB's own device
    "The central's radio module cannot be deleted or replaced": {
        de: 'Das Funkmodul der Zentrale kann nicht gelöscht oder ersetzt werden',
        en: "The central's radio module cannot be deleted or replaced",
    },
    'Only available on BidCos interfaces': {
        de: 'Nur bei BidCos-Schnittstellen verfügbar',
        en: 'Only available on BidCos interfaces',
    },
    // Task 115: hs485d of an eQ-3 CCU3 has no restoreConfigToDevice/clearConfigCache.
    'This interface does not offer this method': {
        de: 'Diese Schnittstelle bietet diese Methode nicht an',
        en: 'This interface does not offer this method',
    },
    // Task 28: VirtualDevices and CUxD have no install mode.
    'This interface cannot pair devices': {
        de: 'Diese Schnittstelle kann keine Geräte anlernen',
        en: 'This interface cannot pair devices',
    },
    'reportValueUsage {value}: {count} datapoints on {channels} channels': {
        de: 'reportValueUsage {value}: {count} Datenpunkte auf {channels} Kanälen',
        en: 'reportValueUsage {value}: {count} datapoints on {channels} channels',
    },

    // The paramset editor.
    'SERVICE Paramset': {de: 'SERVICE Parametersatz', en: 'SERVICE Paramset'},
    Preview: {de: 'Vorschau', en: 'Preview'},
    // Task 150: the MASTER paramsets of a device and all its channels in one dialog.
    'All MASTER': {de: 'Alle MASTER', en: 'All MASTER'},
    'The MASTER paramsets of the device and all its channels in one dialog': {
        de: 'Die MASTER Paramsets des Geräts und aller Kanäle in einem Dialog',
        en: 'The MASTER paramsets of the device and all its channels in one dialog',
    },
    'Like channel {n}': {de: 'Wie Kanal {n}', en: 'Like channel {n}'},
    'Takes over the values of {address}; nothing is written before the preview': {
        de: 'Übernimmt die Werte von {address}; geschrieben wird erst nach der Vorschau',
        en: 'Takes over the values of {address}; nothing is written before the preview',
    },
    '{count} changed': {de: '{count} geändert', en: '{count} changed'},
    'No changes': {de: 'Keine Änderungen', en: 'No changes'},
    'Discard changes': {de: 'Änderungen verwerfen', en: 'Discard changes'},
    written: {de: 'geschrieben', en: 'written'},
    'not written': {de: 'nicht geschrieben', en: 'not written'},
    'No answer from the interface': {
        de: 'Keine Antwort der Schnittstelle',
        en: 'No answer from the interface',
    },
    'Writing {done} of {total}…': {de: 'Schreibe {done} von {total}…', en: 'Writing {done} of {total}…'},
    'Read again': {de: 'Erneut lesen', en: 'Read again'},
    'The MASTER paramset could not be read: {error}': {
        de: 'Das MASTER Paramset konnte nicht gelesen werden: {error}',
        en: 'The MASTER paramset could not be read: {error}',
    },
    '{count} parameters, in the expert view only': {
        de: '{count} Parameter, nur in der Expertenansicht',
        en: {
            one: '{count} parameter, in the expert view only',
            other: '{count} parameters, in the expert view only',
        },
    },
    'In the dialog of this address:': {de: 'Im Dialog dieser Adresse:', en: 'In the dialog of this address:'},
    Write: {de: 'Schreiben', en: 'Write'},
    Parameter: {de: 'Parameter', en: 'Parameter'},
    'Current value': {de: 'Aktueller Wert', en: 'Current value'},
    'New value': {de: 'Neuer Wert', en: 'New value'},
    'Nothing has changed - nothing will be written': {
        de: 'Nichts geändert - es wird nichts geschrieben',
        en: 'Nothing has changed - nothing will be written',
    },
    'Write every parameter, not only the changed ones': {
        de: 'Alle Parameter schreiben, nicht nur die geänderten',
        en: 'Write every parameter, not only the changed ones',
    },
    // Task 112: the create-link dialog offers the channels the CCU offers, all of them on request
    'Show all channels': {de: 'Alle Kanäle zeigen', en: 'Show all channels'},
    'Also the channels the CCU does not offer for a link': {
        de: 'Auch die Kanäle, die die CCU für eine Verknüpfung nicht anbietet',
        en: 'Also the channels the CCU does not offer for a link',
    },
    '{count} channels are left out, as in the CCU': {
        de: {
            one: '{count} Kanal ist ausgeblendet, wie in der CCU',
            other: '{count} Kanäle sind ausgeblendet, wie in der CCU',
        },
        en: {
            one: '{count} channel is left out, as in the CCU',
            other: '{count} channels are left out, as in the CCU',
        },
    },
    // Task 113: link paramsets are written whole; the opt-out in the link dialog
    'Send only the changed parameters': {
        de: 'Nur die geänderten Parameter senden',
        en: 'Send only the changed parameters',
    },
    '{count} parameters change - the link is written with all its parameters': {
        de: {
            one: '{count} Parameter ändert sich - die Verknüpfung wird mit allen ihren Parametern geschrieben',
            other: '{count} Parameter ändern sich - die Verknüpfung wird mit allen ihren Parametern geschrieben',
        },
        en: {
            one: '{count} parameter changes - the link is written with all its parameters',
            other: '{count} parameters change - the link is written with all its parameters',
        },
    },
    'By default a link is written with all its parameters, as the CCU does': {
        de: 'Standardmäßig wird eine Verknüpfung mit allen ihren Parametern geschrieben, wie es die CCU tut',
        en: 'By default a link is written with all its parameters, as the CCU does',
    },
    'Show hidden parameters': {de: 'Ausgeblendete Parameter zeigen', en: 'Show hidden parameters'},
    // Task 26: HmIP service-message suppression - the rows in the channel-0 paramset dialog, the
    // Apply preview underneath, and the per-row action of the service-messages tab.
    'Suppress all': {de: 'Alle unterdrücken', en: 'Suppress all'},
    suppressed: {de: 'unterdrückt', en: 'suppressed'},
    'not suppressed': {de: 'nicht unterdrückt', en: 'not suppressed'},
    Suppress: {de: 'Unterdrücken', en: 'Suppress'},
    Unsuppress: {de: 'Unterdrückung aufheben', en: 'Unsuppress'},
    'Service message suppression': {de: 'Unterdrückung von Servicemeldungen', en: 'Service message suppression'},
    'Nothing is sent until Apply; the preview lists every call first.': {
        de: 'Bis „Übernehmen“ wird nichts gesendet; die Vorschau zeigt vorher jeden Aufruf.',
        en: 'Nothing is sent until Apply; the preview lists every call first.',
    },
    '{count} calls will be made': {
        de: {one: '{count} Aufruf wird gesendet', other: '{count} Aufrufe werden gesendet'},
        en: {one: '{count} call will be made', other: '{count} calls will be made'},
    },
    // Task 26: the ROUTING_TABLE paramset of an HmIP router, as a graph and a table.
    'Routing table': {de: 'Routing-Tabelle', en: 'Routing table'},
    'Read from the device itself; every read costs duty cycle, so it is read once when this opens.': {
        de: 'Direkt vom Gerät gelesen; jedes Lesen kostet Duty Cycle, deshalb einmal beim Öffnen.',
        en: 'Read from the device itself; every read costs duty cycle, so it is read once when this opens.',
    },
    'No routes: the device reported an empty table.': {
        de: 'Keine Routen: das Gerät hat eine leere Tabelle gemeldet.',
        en: 'No routes: the device reported an empty table.',
    },
    Destination: {de: 'Ziel', en: 'Destination'},
    'Next hop': {de: 'Nächster Hop', en: 'Next hop'},
    direct: {de: 'direkt', en: 'direct'},
    'no route': {de: 'keine Route', en: 'no route'},
    Verified: {de: 'Geprüft', en: 'Verified'},
    'Not verified': {de: 'Nicht geprüft', en: 'Not verified'},
    'not verified': {de: 'nicht geprüft', en: 'not verified'},
    'not in the device list': {de: 'nicht in der Geräteliste', en: 'not in the device list'},
    'OM_VALID: the router has verified what it says about the device': {
        de: 'OM_VALID: Der Router hat seine Angaben zum Gerät geprüft',
        en: 'OM_VALID: the router has verified what it says about the device',
    },
    'Hide unverified entries ({count})': {
        de: 'Nicht geprüfte Einträge ausblenden ({count})',
        en: 'Hide unverified entries ({count})',
    },
    'Entries whose details the router marks as not verified (OM_VALID), and entries without a route.': {
        de: 'Einträge, deren Angaben der Router als nicht geprüft kennzeichnet (OM_VALID), und Einträge ohne Route.',
        en: 'Entries whose details the router marks as not verified (OM_VALID), and entries without a route.',
    },
    '{shown} of {total} entries': {de: '{shown} von {total} Einträgen', en: '{shown} of {total} entries'},
    'DISTANCE is the value as the router reports it, 0 to 7. eQ-3 describes it as the number of hops, but routers also report 4 to 7 for devices they reach directly: do not read it as a distance.':
        {
            de: 'DISTANCE ist der Wert, wie ihn der Router meldet, 0 bis 7. eQ-3 beschreibt ihn als Anzahl der Hops, Router melden aber auch für direkt erreichbare Geräte 4 bis 7: Lesen Sie ihn nicht als Entfernung.',
            en: 'DISTANCE is the value as the router reports it, 0 to 7. eQ-3 describes it as the number of hops, but routers also report 4 to 7 for devices they reach directly: do not read it as a distance.',
        },
    'Next hop of other entries, not in the table itself': {
        de: 'Nächster Hop anderer Einträge, selbst nicht in der Tabelle',
        en: 'Next hop of other entries, not in the table itself',
    },
    'Point at a device or choose one, here or in the list, to see its name and its next hop.': {
        de: 'Zeigen Sie auf ein Gerät oder wählen Sie eines, hier oder in der Liste: Name und nächster Hop stehen dann hier.',
        en: 'Point at a device or choose one, here or in the list, to see its name and its next hop.',
    },
    'The router is in the middle. The nearer a device, the stronger its signal; the outer rings are the entries without RSSI. The colours are the RSSI steps of the Radio view. R: router, AP: access point, P: portable. Dotted: not verified.':
        {
            de: 'In der Mitte steht der Router. Je näher ein Gerät, desto stärker sein Signal; auf den äußeren Ringen stehen die Einträge ohne RSSI. Die Farben sind die RSSI-Stufen der Ansicht „Funk“. R: Router, AP: Access Point, P: tragbar. Gepunktet: nicht geprüft.',
            en: 'The router is in the middle. The nearer a device, the stronger its signal; the outer rings are the entries without RSSI. The colours are the RSSI steps of the Radio view. R: router, AP: access point, P: portable. Dotted: not verified.',
        },
    Zoom: {de: 'Zoom', en: 'Zoom'},
    'Zoom in': {de: 'Vergrößern', en: 'Zoom in'},
    'Zoom out': {de: 'Verkleinern', en: 'Zoom out'},
    'Show the whole graph': {de: 'Den ganzen Graph zeigen', en: 'Show the whole graph'},
    Neighbour: {de: 'Nachbar', en: 'Neighbour'},
    Static: {de: 'Statisch', en: 'Static'},
    Router: {de: 'Router', en: 'Router'},
    Portable: {de: 'Tragbar', en: 'Portable'},
    'Listener mode': {de: 'Empfangsmodus', en: 'Listener mode'},
    'Unsuppress all': {de: 'Keine unterdrücken', en: 'Unsuppress all'},
    'A suppressed one reports a value that raises no message; the CCU shows it as inactive.': {
        de: 'Eine unterdrückte meldet einen Wert, der keine Meldung auslöst; die CCU zeigt sie als inaktiv.',
        en: 'A suppressed one reports a value that raises no message; the CCU shows it as inactive.',
    },
    "The CCU stops reporting {datapoint} for this channel: the HmIP interface reports a value that raises no message (suppressServiceMessages). The device's other messages are not affected. Undo with “Unsuppress”.":
        {
            de: 'Die Zentrale meldet {datapoint} für diesen Kanal nicht mehr: die HmIP-Schnittstelle liefert dafür einen Wert, der keine Meldung auslöst (suppressServiceMessages). Andere Meldungen des Geräts sind nicht betroffen. Rückgängig mit „Unterdrückung aufheben“.',
            en: "The CCU stops reporting {datapoint} for this channel: the HmIP interface reports a value that raises no message (suppressServiceMessages). The device's other messages are not affected. Undo with “Unsuppress”.",
        },
    'The CCU reports {datapoint} for this channel again: lifts the suppression (suppressServiceMessages with suppress=false).':
        {
            de: 'Die Zentrale meldet {datapoint} für diesen Kanal wieder: hebt die Unterdrückung auf (suppressServiceMessages mit suppress=false).',
            en: 'The CCU reports {datapoint} for this channel again: lifts the suppression (suppressServiceMessages with suppress=false).',
        },
    'other firmware or device type': {
        de: 'andere Firmware oder anderer Gerätetyp',
        en: 'other firmware or device type',
    },

    // The links tab.
    // Task 33: the captioned button; the dialog it opens keeps its title "Create link".
    'Add link': {de: 'Verknüpfung anlegen', en: 'Add link'},
    'No channel of this interface can be the sender of a link': {
        de: 'Kein Kanal dieser Schnittstelle kann Sender einer Verknüpfung sein',
        en: 'No channel of this interface can be the sender of a link',
    },
    'Select one link': {de: 'Eine Verknüpfung auswählen', en: 'Select one link'},
    'No channel can receive from this sender': {
        de: 'Kein Kanal kann von diesem Sender empfangen',
        en: 'No channel can receive from this sender',
    },
    '{count} defective links': {
        de: {one: '{count} defekte Verknüpfung', other: '{count} defekte Verknüpfungen'},
        en: {one: '{count} defective link', other: '{count} defective links'},
    },
    'Defective link': {de: 'Defekte Verknüpfung', en: 'Defective link'},
    // B-112: a link's NAME/DESCRIPTION with a WebUI key (`${deviceLinkOfGroup}1`): the tooltip and the dialog's hint
    'Raw text: {text}': {de: 'Rohtext: {text}', en: 'Raw text: {text}'},
    'Shown as: {text}': {de: 'Angezeigt als: {text}', en: 'Shown as: {text}'},
    Profile: {de: 'Profil', en: 'Profile'},
    'Expert view': {de: 'Expertenansicht', en: 'Expert view'},
    // Task 118: a channel's mode changed while it has links (the CCU locks the mode then)
    'The channel has {count} direct links. The CCU locks its mode while links exist: their profiles belong to the current mode and no longer fit after the change. Delete the links first, or set them up again afterwards.':
        {
            de: {
                one: 'Der Kanal hat eine Direktverknüpfung. Die CCU sperrt seinen Modus, solange Verknüpfungen bestehen: deren Profile gehören zum jetzigen Modus und passen nach der Änderung nicht mehr. Die Verknüpfung vorher löschen oder danach neu einrichten.',
                other: 'Der Kanal hat {count} Direktverknüpfungen. Die CCU sperrt seinen Modus, solange Verknüpfungen bestehen: deren Profile gehören zum jetzigen Modus und passen nach der Änderung nicht mehr. Die Verknüpfungen vorher löschen oder danach neu einrichten.',
            },
            en: {
                one: 'The channel has a direct link. The CCU locks its mode while links exist: their profiles belong to the current mode and no longer fit after the change. Delete the link first, or set it up again afterwards.',
                other: 'The channel has {count} direct links. The CCU locks its mode while links exist: their profiles belong to the current mode and no longer fit after the change. Delete the links first, or set them up again afterwards.',
            },
        },
    // Task 109: the sender side's own form (weather station, filling level sensor)
    'Threshold active': {de: 'aktiv', en: 'active'},
    'Sender profile': {de: 'Profil des Senders', en: 'Sender profile'},
    // Task 62 (D-54): the CCU easy mode's form in the link dialog.
    'Short key press': {de: 'Kurzer Tastendruck', en: 'Short key press'},
    'Long key press': {de: 'Langer Tastendruck', en: 'Long key press'},
    'Not active': {de: 'Nicht aktiv', en: 'Not active'},
    Permanent: {de: 'dauerhaft', en: 'permanent'},
    'Enter value': {de: 'Wert eingeben', en: 'Enter value'},
    'Marked: the parameters the easy mode of this channel shows': {
        de: 'Markiert: die Parameter, die der Easy-Mode dieses Kanals zeigt',
        en: 'Marked: the parameters the easy mode of this channel shows',
    },
    'Marked: the parameters the easy mode of this profile shows': {
        de: 'Markiert: die Parameter, die der Easy-Mode dieses Profils zeigt',
        en: 'Marked: the parameters the easy mode of this profile shows',
    },
    "The CCU's form for this profile is not known here: every parameter is shown, the ones the profile fixes greyed out.":
        {
            de: 'Die Maske der CCU für dieses Profil ist hier nicht bekannt: alle Parameter werden gezeigt, die vom Profil festgelegten ausgegraut.',
            en: "The CCU's form for this profile is not known here: every parameter is shown, the ones the profile fixes greyed out.",
        },

    // What the lab measured about CONFIG_PENDING and the repair (task 6, docs/config-pending.md).
    'Repair configuration': {de: 'Konfiguration reparieren', en: 'Repair configuration'},
    // Task 92: the names of the service-message badges in the device table, as openccu-lite's status page words them
    'Communication disturbed': {de: 'Kommunikation gestört', en: 'Communication disturbed'},
    'Communication was disturbed': {de: 'Kommunikation war gestört', en: 'Communication was disturbed'},
    'Low battery': {de: 'Batterie schwach', en: 'Low battery'},
    'Configuration pending': {de: 'Konfiguration ausstehend', en: 'Configuration pending'},
    'Update pending': {de: 'Update ausstehend', en: 'Update pending'},
    Sabotage: {de: 'Sabotage', en: 'Sabotage'},
    Fault: {de: 'Fehler', en: 'Fault'},
    'Fault report': {de: 'Fehlermeldung', en: 'Fault report'},
    'The configuration could not be transferred to the device': {
        de: 'Die Konfiguration konnte nicht zum Gerät übertragen werden',
        en: 'The configuration could not be transferred to the device',
    },
    'A configuration is queued; the device takes it when it next wakes up': {
        de: 'Eine Konfiguration ist eingereiht; das Gerät übernimmt sie beim nächsten Aufwachen',
        en: 'A configuration is queued; the device takes it when it next wakes up',
    },
    'On BidCos a pending configuration is normal: it is queued and the device takes it when it next wakes up.': {
        de: 'Bei BidCos ist eine ausstehende Konfiguration normal: sie ist eingereiht und das Gerät übernimmt sie beim nächsten Aufwachen.',
        en: 'On BidCos a pending configuration is normal: it is queued and the device takes it when it next wakes up.',
    },
    'These channels store a parameter their description does not have. No RPC method removes it: the device has to be deleted and paired again, or a CCU backup from before the bad write restored.':
        {
            de: 'Diese Kanäle speichern einen Parameter, den ihre Beschreibung nicht kennt. Keine RPC-Methode entfernt ihn: das Gerät muss gelöscht und neu angelernt werden, oder ein CCU-Backup von vor dem fehlerhaften Schreibvorgang eingespielt werden.',
            en: 'These channels store a parameter their description does not have. No RPC method removes it: the device has to be deleted and paired again, or a CCU backup from before the bad write restored.',
        },
    'Nothing has to be corrected': {de: 'Es muss nichts korrigiert werden', en: 'Nothing has to be corrected'},
    'Additional BidCos recovery': {de: 'Zusätzliche BidCos-Reparatur', en: 'Additional BidCos recovery'},
    Channel: {de: 'Kanal', en: 'Channel'},
    'Read back': {de: 'Rückgelesen', en: 'Read back'},
    'The interface answered ok but stored something else': {
        de: 'Die Schnittstelle hat ok geantwortet, aber etwas anderes gespeichert',
        en: 'The interface answered ok but stored something else',
    },
    'What was sent': {de: 'Gesendet', en: 'What was sent'},

    // The service messages tab.
    'Only STICKY_UNREACH and SABOTAGE can be acknowledged': {
        de: 'Nur STICKY_UNREACH und SABOTAGE lassen sich bestätigen',
        en: 'Only STICKY_UNREACH and SABOTAGE can be acknowledged',
    },
    // Task 36 (#150): the band's total when other interfaces have messages too.
    '{count} of {total} on this box': {
        de: '{count} von {total} auf dieser Zentrale',
        en: '{count} of {total} on this box',
    },
    'Also on this box: {list}. Click to switch to {next}.': {
        de: 'Außerdem auf dieser Zentrale: {list}. Ein Klick wechselt zu {next}.',
        en: 'Also on this box: {list}. Click to switch to {next}.',
    },

    // The events tab.
    Pause: {de: 'Anhalten', en: 'Pause'},
    'Events per device': {de: 'Ereignisse je Gerät', en: 'Events per device'},
    // #173: hiding chosen devices, and the `!` of the filter boxes.
    'Hide this device': {de: 'Dieses Gerät ausblenden', en: 'Hide this device'},
    'Hidden devices': {de: 'Ausgeblendete Geräte', en: 'Hidden devices'},
    'Show {address} again': {de: '{address} wieder anzeigen', en: 'Show {address} again'},
    'Show all again': {de: 'Alle wieder anzeigen', en: 'Show all again'},
    // task 144: the hint of the Events page's ADDRESS and PARAM filters, drawn as the fields' placeholder and tooltip
    'a,b: a or b; !a hides': {de: 'a,b: a oder b; !a blendet aus', en: 'a,b: a or b; !a hides'},

    // The radio tab.
    Peer: {de: 'Gegenstelle', en: 'Peer'},
    'Heard best by {address}': {de: 'Am besten empfangen von {address}', en: 'Heard best by {address}'},

    // The RPC console.
    History: {de: 'Verlauf', en: 'History'},
    optional: {de: 'optional', en: 'optional'},

    // Pairing a device.
    Mode: {de: 'Modus', en: 'Mode'},
    'Serial number': {de: 'Seriennummer', en: 'Serial number'},
    'Temporary key': {de: 'Temporärer Schlüssel', en: 'Temporary key'},
    // Task 76: the key is the other system's security key; the dialog asks for it when rfd refuses a device.
    'The security key of the system the device was last paired to, if it holds one. Leave it empty otherwise: the system asks for it when a device is refused for its key.':
        {
            de: 'Der Sicherheitsschlüssel des Systems, an dem das Gerät zuletzt angelernt war, falls es einen trägt. Sonst leer lassen: Das System fragt danach, wenn ein Gerät wegen seines Schlüssels abgewiesen wird.',
            en: 'The security key of the system the device was last paired to, if it holds one. Leave it empty otherwise: the system asks for it when a device is refused for its key.',
        },
    'Security key of the other system': {
        de: 'Sicherheitsschlüssel des anderen Systems',
        en: 'Security key of the other system',
    },
    'The device {serial} could not be paired: it holds a security key this system does not know. Enter the security key of the system it was paired to and try again.':
        {
            de: 'Das Gerät {serial} konnte nicht angelernt werden: Es trägt einen Sicherheitsschlüssel, den dieses System nicht kennt. Geben Sie den Sicherheitsschlüssel des Systems ein, an dem es angelernt war, und versuchen Sie es erneut.',
            en: 'The device {serial} could not be paired: it holds a security key this system does not know. Enter the security key of the system it was paired to and try again.',
        },
    'Set the key and try again': {de: 'Schlüssel setzen und erneut versuchen', en: 'Set the key and try again'},
    'Normal install mode': {de: 'Normaler Anlernmodus', en: 'Normal install mode'},
    'Write the MASTER defaults and delete the existing links': {
        de: 'Default-Parameter in Paramset MASTER schreiben, bestehende Verknüpfungen löschen',
        en: 'Write the MASTER defaults and delete the existing links',
    },
    'With SGTIN and key': {de: 'Mit SGTIN und Schlüssel', en: 'With SGTIN and key'},
    'With SGTIN only (key server)': {de: 'Nur mit SGTIN (Key Server)', en: 'With SGTIN only (key server)'},
    // Task 28: pairing an HmIP device without its SGTIN, and what each of the three ways needs.
    'Any device (no SGTIN)': {de: 'Beliebiges Gerät (ohne SGTIN)', en: 'Any device (no SGTIN)'},
    'Works offline: the key from the sticker is all the interface needs.': {
        de: 'Funktioniert offline: Der Schlüssel vom Aufkleber ist alles, was die Schnittstelle braucht.',
        en: 'Works offline: the key from the sticker is all the interface needs.',
    },
    "The key comes from eQ-3's key server: the box needs internet access.": {
        de: 'Der Schlüssel kommt vom Key Server von eQ-3: Die Zentrale braucht Internetzugang.',
        en: "The key comes from eQ-3's key server: the box needs internet access.",
    },
    "Pairs the next device in factory state that asks to join. Without a key the interface asks eQ-3's key server, so the box needs internet access unless a local key mapping is configured.":
        {
            de: 'Lernt das nächste Gerät im Werkszustand an, das sich meldet. Ohne Schlüssel fragt die Schnittstelle den Key Server von eQ-3, die Zentrale braucht also Internetzugang, sofern keine lokale Schlüsselzuordnung eingerichtet ist.',
            en: "Pairs the next device in factory state that asks to join. Without a key the interface asks eQ-3's key server, so the box needs internet access unless a local key mapping is configured.",
        },
    // Task 66: on a system whose key mode never asks the key server, the third way pairs only a device whose key is stored there.
    "Pairs the next device in factory state that asks to join, if its key is on the system: the system's key mode never asks eQ-3's key server. {count} device keys are stored on the system.":
        {
            de: {
                one: 'Lernt das nächste Gerät im Werkszustand an, das sich meldet, sofern sein Schlüssel auf dem System liegt: Der Schlüsselmodus des Systems fragt den Key Server von eQ-3 nie. Auf dem System ist {count} Geräteschlüssel gespeichert.',
                other: 'Lernt das nächste Gerät im Werkszustand an, das sich meldet, sofern sein Schlüssel auf dem System liegt: Der Schlüsselmodus des Systems fragt den Key Server von eQ-3 nie. Auf dem System sind {count} Geräteschlüssel gespeichert.',
            },
            en: {
                one: "Pairs the next device in factory state that asks to join, if its key is on the system: the system's key mode never asks eQ-3's key server. {count} device key is stored on the system.",
                other: "Pairs the next device in factory state that asks to join, if its key is on the system: the system's key mode never asks eQ-3's key server. {count} device keys are stored on the system.",
            },
        },
    'The install mode has ended and no device has joined. A device that is still paired with another central sends no inclusion request: reset it to factory state and start again.':
        {
            de: 'Der Anlernmodus ist abgelaufen, und kein Gerät hat sich angemeldet. Ein Gerät, das noch an einer anderen Zentrale angelernt ist, sendet keine Anlernanfrage: Gerät auf Werkseinstellungen zurücksetzen und erneut starten.',
            en: 'The install mode has ended and no device has joined. A device that is still paired with another central sends no inclusion request: reset it to factory state and start again.',
        },
    // Task 88: an HmIP start with a key, where nothing can say that hmipserver declined it - the key is the first suspect.
    'The install mode has ended and no device has joined. If the device did try (its LED lit up red), the key given does not match it: check the key (QR code / KEY) and start again. A device that is still paired with another central sends no inclusion request: reset it to factory state and start again.':
        {
            de: 'Der Anlernmodus ist abgelaufen, und kein Gerät hat sich angemeldet. Hat das Gerät es versucht (seine LED leuchtete rot), passt der angegebene Schlüssel nicht zu ihm: Schlüssel prüfen (QR-Code / KEY) und erneut starten. Ein Gerät, das noch an einer anderen Zentrale angelernt ist, sendet keine Anlernanfrage: Gerät auf Werkseinstellungen zurücksetzen und erneut starten.',
            en: 'The install mode has ended and no device has joined. If the device did try (its LED lit up red), the key given does not match it: check the key (QR code / KEY) and start again. A device that is still paired with another central sends no inclusion request: reset it to factory state and start again.',
        },
    // Task 88: why an HmIP pairing failed, as openccu-lite's pairing route (occulited task 158) and its
    // Status page say it - copied from occulited's catalogue, so the two say the same thing.
    'The device key does not match': {de: 'Der Geräteschlüssel passt nicht', en: 'The device key does not match'},
    'The stored key is not valid': {de: 'Der gespeicherte Schlüssel ist ungültig', en: 'The stored key is not valid'},
    'The pairing was open for another SGTIN': {
        de: 'Das Anlernen war für eine andere SGTIN geöffnet',
        en: 'The pairing was open for another SGTIN',
    },
    'The device type is not known yet': {
        de: 'Der Gerätetyp ist noch nicht bekannt',
        en: 'The device type is not known yet',
    },
    'The system has no key for the device': {
        de: 'Das System hat keinen Schlüssel für das Gerät',
        en: 'The system has no key for the device',
    },
    "eQ-3's key server refused the device": {
        de: 'Der Schlüsselserver von eQ-3 hat das Gerät abgelehnt',
        en: "eQ-3's key server refused the device",
    },
    "eQ-3's key server was not reached": {
        de: 'Der Schlüsselserver von eQ-3 wurde nicht erreicht',
        en: "eQ-3's key server was not reached",
    },
    'The pairing did not complete': {de: 'Das Anlernen wurde nicht abgeschlossen', en: 'The pairing did not complete'},
    'The pairing failed': {de: 'Das Anlernen ist fehlgeschlagen', en: 'The pairing failed'},
    'The device {sgtin} answered, but the key given to the system for it (entered for the pairing, or stored on the Keys page) does not match it. Check the key (QR code or KEY on its sticker) and pair it again; if it no longer tries, reset it to its factory settings first.':
        {
            de: 'Das Gerät {sgtin} hat geantwortet, aber der dem System dafür angegebene Schlüssel (beim Anlernen eingegeben oder auf der Seite Schlüssel gespeichert) passt nicht zu ihm. Den Schlüssel prüfen (QR-Code oder KEY auf dem Aufkleber) und das Gerät erneut anlernen; versucht es das nicht mehr, vorher auf Werkseinstellungen zurücksetzen.',
            en: 'The device {sgtin} answered, but the key given to the system for it (entered for the pairing, or stored on the Keys page) does not match it. Check the key (QR code or KEY on its sticker) and pair it again; if it no longer tries, reset it to its factory settings first.',
        },
    "The key stored for the device {sgtin} is no valid device key (wrong length). Remove it on the Keys page, scan or type the key from the device's sticker again, apply it, and pair the device once more.":
        {
            de: 'Der für das Gerät {sgtin} gespeicherte Schlüssel ist kein gültiger Geräteschlüssel (falsche Länge). Ihn auf der Seite Schlüssel entfernen, den Schlüssel vom Aufkleber des Geräts erneut scannen oder eintippen, übernehmen und das Gerät noch einmal anlernen.',
            en: "The key stored for the device {sgtin} is no valid device key (wrong length). Remove it on the Keys page, scan or type the key from the device's sticker again, apply it, and pair the device once more.",
        },
    "The device {sgtin} asked to join, but the pairing was open for another SGTIN. Compare the SGTIN entered for the pairing with the device's sticker and start the pairing again.":
        {
            de: 'Das Gerät {sgtin} wollte sich anmelden, aber das Anlernen war für eine andere SGTIN geöffnet. Die beim Anlernen eingegebene SGTIN mit dem Aufkleber des Geräts vergleichen und das Anlernen neu starten.',
            en: "The device {sgtin} asked to join, but the pairing was open for another SGTIN. Compare the SGTIN entered for the pairing with the device's sticker and start the pairing again.",
        },
    "The device {sgtin} asked to join, but the system's HmIP software does not know its device type yet, so it cannot be paired. A system update with a newer HmIP software brings it.":
        {
            de: 'Das Gerät {sgtin} wollte sich anmelden, aber die HmIP-Software des Systems kennt seinen Gerätetyp noch nicht, daher kann es nicht angelernt werden. Ein System-Update mit einer neueren HmIP-Software bringt ihn mit.',
            en: "The device {sgtin} asked to join, but the system's HmIP software does not know its device type yet, so it cannot be paired. A system update with a newer HmIP software brings it.",
        },
    "The device {sgtin} asked to join, but the system has no key for it, and in local key mode eQ-3's key server is never asked. Pair it with its key (SGTIN and KEY from its sticker), or store the key on the Keys page first.":
        {
            de: 'Das Gerät {sgtin} wollte sich anmelden, aber das System hat keinen Schlüssel dafür, und im lokalen Schlüsselmodus wird der Schlüsselserver von eQ-3 nie gefragt. Das Gerät mit seinem Schlüssel anlernen (SGTIN und KEY vom Aufkleber) oder den Schlüssel vorher auf der Seite Schlüssel speichern.',
            en: "The device {sgtin} asked to join, but the system has no key for it, and in local key mode eQ-3's key server is never asked. Pair it with its key (SGTIN and KEY from its sticker), or store the key on the Keys page first.",
        },
    "eQ-3's key server did not accept the device {sgtin}. Usually it is still paired with another central unit (a CCU or the Homematic IP app): remove it there, reset it to its factory settings, and pair it again.":
        {
            de: 'Der Schlüsselserver von eQ-3 hat das Gerät {sgtin} nicht angenommen. Meist ist es noch an einer anderen Zentrale angelernt (einer CCU oder der Homematic IP App): es dort entfernen, auf Werkseinstellungen zurücksetzen und erneut anlernen.',
            en: "eQ-3's key server did not accept the device {sgtin}. Usually it is still paired with another central unit (a CCU or the Homematic IP app): remove it there, reset it to its factory settings, and pair it again.",
        },
    "The device {sgtin} asked to join, but the system could not reach eQ-3's key server (secgtw.homematic.com, port 8443). Check the internet connection, the DNS settings and the firewall, then pair it again.":
        {
            de: 'Das Gerät {sgtin} wollte sich anmelden, aber das System hat den Schlüsselserver von eQ-3 nicht erreicht (secgtw.homematic.com, Port 8443). Die Internetverbindung, die DNS-Einstellungen und die Firewall prüfen, dann das Gerät erneut anlernen.',
            en: "The device {sgtin} asked to join, but the system could not reach eQ-3's key server (secgtw.homematic.com, port 8443). Check the internet connection, the DNS settings and the firewall, then pair it again.",
        },
    "The device {sgtin} asked to join, but eQ-3's key server (secgtw.homematic.com, port 8443) answered with HTTP status {status} instead of the device's key. Check the internet connection, a proxy and the firewall, then pair it again; the key server may also be down for a while.":
        {
            de: 'Das Gerät {sgtin} wollte sich anmelden, aber der Schlüsselserver von eQ-3 (secgtw.homematic.com, Port 8443) hat mit dem HTTP-Status {status} statt mit dem Schlüssel des Geräts geantwortet. Die Internetverbindung, einen Proxy und die Firewall prüfen, dann das Gerät erneut anlernen; der Schlüsselserver kann auch zeitweise gestört sein.',
            en: "The device {sgtin} asked to join, but eQ-3's key server (secgtw.homematic.com, port 8443) answered with HTTP status {status} instead of the device's key. Check the internet connection, a proxy and the firewall, then pair it again; the key server may also be down for a while.",
        },
    'The device {sgtin} asked to join, but the pairing did not complete. Keep it close to the system, put it into pairing mode again and pair it once more; if that fails as well, reset it to its factory settings first.':
        {
            de: 'Das Gerät {sgtin} wollte sich anmelden, aber das Anlernen wurde nicht abgeschlossen. Das Gerät nahe am System in den Anlernmodus bringen und erneut anlernen; schlägt das wieder fehl, vorher auf Werkseinstellungen zurücksetzen.',
            en: 'The device {sgtin} asked to join, but the pairing did not complete. Keep it close to the system, put it into pairing mode again and pair it once more; if that fails as well, reset it to its factory settings first.',
        },
    'Enter the key': {de: 'Schlüssel eingeben', en: 'Enter the key'},
    // Task 76: the BidCos text - a device with another system's key does ask; rfd refuses it and the dialog asks for the key.
    "The install mode has ended and no device has joined. Put the device into its pairing mode and start again. A device that holds another system's security key is reported here and that key asked for; a factory reset does not remove it.":
        {
            de: 'Der Anlernmodus ist abgelaufen, und kein Gerät hat sich angemeldet. Bringen Sie das Gerät in den Anlernmodus und starten Sie erneut. Ein Gerät mit dem Sicherheitsschlüssel eines anderen Systems wird hier gemeldet und der Schlüssel abgefragt; ein Zurücksetzen auf Werkseinstellungen entfernt ihn nicht.',
            en: "The install mode has ended and no device has joined. Put the device into its pairing mode and start again. A device that holds another system's security key is reported here and that key asked for; a factory reset does not remove it.",
        },
    'QR scanner': {de: 'QR-Scanner', en: 'QR scanner'},
    Scan: {de: 'Scannen', en: 'Scan'},
    Stop: {de: 'Stoppen', en: 'Stop'},
    // B-72: what the KEY field takes - the printed key or the QR code's.
    'The key from the sticker (26 characters, dashes optional), or scan the QR code.': {
        de: 'Der Schlüssel vom Aufkleber (26 Zeichen, Bindestriche optional), oder den QR-Code scannen.',
        en: 'The key from the sticker (26 characters, dashes optional), or scan the QR code.',
    },
    // openccu-lite task 217: the pairing dialog's line for HmIP access points.
    'An access point (HAP, DRAP) is paired like a device: factory-reset it, start the install mode, then power it. System and access point must be in the same network.':
        {
            de: 'Ein Access Point (HAP, DRAP) wird wie ein Gerät angelernt: auf Werkseinstellungen zurücksetzen, den Anlernmodus starten, dann mit Strom versorgen. System und Access Point müssen im selben Netzwerk sein.',
            en: 'An access point (HAP, DRAP) is paired like a device: factory-reset it, start the install mode, then power it. System and access point must be in the same network.',
        },
    'That is not a HomematicIP device code': {
        de: 'Das ist kein HomematicIP-Gerätecode',
        en: 'That is not a HomematicIP device code',
    },
    'Start install mode': {de: 'Anlernmodus aktivieren', en: 'Start install mode'},
    '{count} seconds left': {
        de: {one: 'Noch {count} Sekunde', other: 'Noch {count} Sekunden'},
        en: {one: '{count} second left', other: '{count} seconds left'},
    },
    'BidCos-Wired has no install mode; the interface searches its bus for new devices.': {
        de: 'BidCos-Wired hat keinen Anlernmodus; die Schnittstelle durchsucht ihren Bus nach neuen Geräten.',
        en: 'BidCos-Wired has no install mode; the interface searches its bus for new devices.',
    },

    // The update notice (D-16); silent without a host bridge. The About dialog that carried the
    // other half of these strings is gone (task 23), and so are its keys.
    'A new version is available': {de: 'Eine neue Version ist verfügbar', en: 'A new version is available'},
    Downloading: {de: 'Wird geladen', en: 'Downloading'},
    'The update is ready and will be installed when you quit': {
        de: 'Die Aktualisierung ist bereit und wird beim Beenden installiert',
        en: 'The update is ready and will be installed when you quit',
    },
    'The update will be installed when you quit': {
        de: 'Die Aktualisierung wird beim Beenden installiert',
        en: 'The update will be installed when you quit',
    },
    Download: {de: 'Herunterladen', en: 'Download'},
    'Install on quit': {de: 'Beim Beenden installieren', en: 'Install on quit'},
    // B-47 (#163): a failed check or download used to take the strip away without a word.
    'The update check failed': {
        de: 'Die Suche nach Aktualisierungen ist fehlgeschlagen',
        en: 'The update check failed',
    },
    'The download of the update failed': {
        de: 'Das Herunterladen der Aktualisierung ist fehlgeschlagen',
        en: 'The download of the update failed',
    },
    'The update failed': {de: 'Die Aktualisierung ist fehlgeschlagen', en: 'The update failed'},
    'Releases on GitHub': {de: 'Versionen auf GitHub', en: 'Releases on GitHub'},
    // Task 53 (#163): on macOS, Windows and for a deb the Download button opens the browser.
    'Opens the installer of the new version in your browser': {
        de: 'Öffnet das Installationsprogramm der neuen Version im Browser',
        en: 'Opens the installer of the new version in your browser',
    },
    'Device data': {de: 'Gerätedaten', en: 'Device data'},
    // Task 23: the accessible name of the GitHub icon that replaced the "?" menu.
    'Homematic Manager on GitHub': {
        de: 'Homematic Manager auf GitHub',
        en: 'Homematic Manager on GitHub',
    },

    // The settings dialog. Task 23 groups it into five titled sections and puts a help line under
    // the fields that need one - the 2.x dialog was one list of eighteen unexplained rows.
    Connection: {de: 'Verbindung', en: 'Connection'},
    Callback: {de: 'Rückruf', en: 'Callback'},
    Behaviour: {de: 'Verhalten', en: 'Behaviour'},
    'Configured interfaces': {de: 'Konfigurierte Schnittstellen', en: 'Configured interfaces'},
    // B-27 (#135): an extra interface is only connected once it is ticked in the list above it
    'An extra interface is connected once it is ticked here': {
        de: 'Eine zusätzliche Schnittstelle wird verbunden, sobald sie hier angehakt ist',
        en: 'An extra interface is connected once it is ticked here',
    },
    // B-107: on openccu-lite the system says which interfaces there are
    'On openccu-lite every interface the system offers is connected, those of addons too; this list is for a CCU': {
        de: 'Auf openccu-lite wird jede Schnittstelle verbunden, die das System anbietet, auch die von Addons; diese Liste gilt für eine CCU',
        en: 'On openccu-lite every interface the system offers is connected, those of addons too; this list is for a CCU',
    },
    'Host name or address of the CCU': {
        de: 'Hostname oder Adresse der CCU',
        en: 'Host name or address of the CCU',
    },
    'Searches the network for CCUs over UDP': {
        de: 'Sucht per UDP im Netz nach CCUs',
        en: 'Searches the network for CCUs over UDP',
    },
    'The encrypted ports of the CCU': {de: 'Die verschlüsselten Ports der CCU', en: 'The encrypted ports of the CCU'},
    'The address the interface processes call back to': {
        de: 'Die Adresse, an die die Schnittstellenprozesse zurückrufen',
        en: 'The address the interface processes call back to',
    },
    'Probes the known ports in the background': {
        de: 'Prüft die bekannten Ports im Hintergrund',
        en: 'Probes the known ports in the background',
    },
    'ReGa supplies the friendly names': {
        de: 'ReGa liefert die Anzeigenamen',
        en: 'ReGa supplies the friendly names',
    },
    'Only possible with ReGa': {de: 'Nur mit ReGa möglich', en: 'Only possible with ReGa'},
    // B-62: the connected system is an openccu-lite, which has no ReGaHSS
    'Switched off: the system has no ReGaHSS': {
        de: 'Abgeschaltet: das System hat kein ReGaHSS',
        en: 'Switched off: the system has no ReGaHSS',
    },
    'Shortest pause between two writes': {
        de: 'Kürzeste Pause zwischen zwei Schreibzugriffen',
        en: 'Shortest pause between two writes',
    },
    'Empty switches the dumps off': {de: 'Leer schaltet die Mitschrift ab', en: 'Empty switches the dumps off'},
    'Discards the caches when this is saved': {
        de: 'Verwirft die Caches beim Speichern',
        en: 'Discards the caches when this is saved',
    },
    'Extra interfaces': {de: 'Zusätzliche Schnittstellen', en: 'Extra interfaces'},
    'Add interface': {de: 'Schnittstelle hinzufügen', en: 'Add interface'},
    Remove: {de: 'Entfernen', en: 'Remove'},
    Host: {de: 'Host', en: 'Host'},
    Port: {de: 'Port', en: 'Port'},
    Path: {de: 'Pfad', en: 'Path'},
    Protocol: {de: 'Protokoll', en: 'Protocol'},
    'Searching...': {de: 'Suche läuft...', en: 'Searching...'},

    // The device-specific editors of task 10. The weekday names are the CCU's own parameter
    // segments (MONDAY..SUNDAY) turned into something readable.
    'Show the raw parameters as well': {
        de: 'Rohe Parameter zusätzlich anzeigen',
        en: 'Show the raw parameters as well',
    },
    Durations: {de: 'Zeitdauern', en: 'Durations'},
    'A duration is stored as a unit and a count; both are shown next to the seconds.': {
        de: 'Eine Zeitdauer wird als Einheit und Faktor gespeichert; beides steht neben den Sekunden.',
        en: 'A duration is stored as a unit and a count; both are shown next to the seconds.',
    },
    seconds: {de: 'Sekunden', en: 'seconds'},
    unit: {de: 'Einheit', en: 'unit'},
    count: {de: 'Faktor', en: 'count'},
    'Not used / for ever': {de: 'Nicht benutzt / dauerhaft', en: 'Not used / for ever'},
    'The device holds a value this pair cannot express': {
        de: 'Das Gerät hält einen Wert, den dieses Paar nicht ausdrücken kann',
        en: 'The device holds a value this pair cannot express',
    },
    'The device can only do {seconds}': {
        de: 'Das Gerät kann nur {seconds}',
        en: 'The device can only do {seconds}',
    },

    'Week programme': {de: 'Wochenprogramm', en: 'Week programme'},
    'Switching programme': {de: 'Schaltprogramm', en: 'Switching programme'},
    Weekday: {de: 'Wochentag', en: 'Weekday'},
    Weekdays: {de: 'Wochentage', en: 'Weekdays'},
    Slot: {de: 'Abschnitt', en: 'Slot'},
    until: {de: 'bis', en: 'until'},
    Copy: {de: 'Kopieren', en: 'Copy'},
    'Copy day to': {de: 'Tag kopieren nach', en: 'Copy day to'},
    'Copy profile to': {de: 'Profil kopieren nach', en: 'Copy profile to'},
    Monday: {de: 'Montag', en: 'Monday'},
    Tuesday: {de: 'Dienstag', en: 'Tuesday'},
    Wednesday: {de: 'Mittwoch', en: 'Wednesday'},
    Thursday: {de: 'Donnerstag', en: 'Thursday'},
    Friday: {de: 'Freitag', en: 'Friday'},
    Saturday: {de: 'Samstag', en: 'Saturday'},
    Sunday: {de: 'Sonntag', en: 'Sunday'},
    'The end times of a day rise until {end}, and the last one is {end}': {
        de: 'Die Endzeiten eines Tages steigen bis {end}, und die letzte ist {end}',
        en: 'The end times of a day rise until {end}, and the last one is {end}',
    },
    '{day}: end time {slot} is not after the one before it': {
        de: '{day}: Endzeit {slot} liegt nicht nach der vorherigen',
        en: '{day}: end time {slot} is not after the one before it',
    },
    '{day}: end time {slot} comes after the day has ended': {
        de: '{day}: Endzeit {slot} liegt hinter dem Ende des Tages',
        en: '{day}: end time {slot} comes after the day has ended',
    },
    '{day}: the last end time must be {end}': {
        de: '{day}: die letzte Endzeit muss {end} sein',
        en: '{day}: the last end time must be {end}',
    },
    'A time between 00:00 and {end}': {de: 'Eine Zeit zwischen 00:00 und {end}', en: 'A time between 00:00 and {end}'},
    Time: {de: 'Zeit', en: 'Time'},
    Level: {de: 'Stufe', en: 'Level'},
    Condition: {de: 'Bedingung', en: 'Condition'},
    'Astro offset': {de: 'Astro-Versatz', en: 'Astro offset'},
    'Target channels': {de: 'Zielkanäle', en: 'Target channels'},
    Unused: {de: 'Unbenutzt', en: 'Unused'},
    'No weekday chosen - the slot does nothing': {
        de: 'Kein Wochentag gewählt - der Abschnitt tut nichts',
        en: 'No weekday chosen - the slot does nothing',
    },

    'Blind calibration': {de: 'Jalousie-Kalibrierung', en: 'Blind calibration'},
    // B-106: the running times of an HmIP blind actuator, as the WebUI's HmIP blind dialog labels them
    // (translate.lang.stringtable.js: stringTableBlindRunningTimeTopBottom, …BlindRunnintTimeBottomTop, …JalousieRunningTimeSlats)
    'Running time top to bottom': {de: 'Fahrzeit von oben nach unten', en: 'Running time top to bottom'},
    'Running time bottom to top': {de: 'Fahrzeit von unten nach oben', en: 'Running time bottom to top'},
    'Slat adjustment time': {de: 'Lamellenverstellzeit', en: 'Slat adjustment time'},
    'The running times of a reference run, in plain seconds next to the value the device stores.': {
        de: 'Die Laufzeiten einer Referenzfahrt, in Sekunden neben dem Wert, den das Gerät speichert.',
        en: 'The running times of a reference run, in plain seconds next to the value the device stores.',
    },

    'Named options': {de: 'Benannte Auswahlen', en: 'Named options'},
    'These values have names in the CCU string table that the description does not carry.': {
        de: 'Diese Werte haben Namen in der CCU-Zeichenkettentabelle, die die Beschreibung nicht mitliefert.',
        en: 'These values have names in the CCU string table that the description does not carry.',
    },

    // D-40, task 25: rooms and functions - the grid columns, the filter, the assign dialog, the
    // tree dialog and the store indicator beside the interface mark.
    Rooms: {de: 'Räume', en: 'Rooms'},
    Functions: {de: 'Gewerke', en: 'Functions'},
    Room: {de: 'Raum', en: 'Room'},
    Function: {de: 'Gewerk', en: 'Function'},
    'All rooms': {de: 'Alle Räume', en: 'All rooms'},
    'All functions': {de: 'Alle Gewerke', en: 'All functions'},
    'Assign to room': {de: 'Raum zuordnen', en: 'Assign to room'},
    'Assign to function': {de: 'Gewerk zuordnen', en: 'Assign to function'},
    'Rooms and functions': {de: 'Räume und Gewerke', en: 'Rooms and functions'},
    // Task 49: the assignment dialog's checkbox list
    'Filter rooms': {de: 'Räume filtern', en: 'Filter rooms'},
    'Filter functions': {de: 'Gewerke filtern', en: 'Filter functions'},
    'No match': {de: 'Kein Treffer', en: 'No match'},
    'New room…': {de: 'Neuer Raum…', en: 'New room…'},
    'New function…': {de: 'Neues Gewerk…', en: 'New function…'},
    'Name of the new room': {de: 'Name des neuen Raums', en: 'Name of the new room'},
    'Name of the new function': {de: 'Name des neuen Gewerks', en: 'Name of the new function'},
    'Not saved: {message}': {de: 'Nicht gespeichert: {message}', en: 'Not saved: {message}'},
    // Task 86: the name field of the one dialog for rooms, functions and the name
    'The name was not saved': {de: 'Der Name wurde nicht gespeichert', en: 'The name was not saved'},
    '{count} changes were not saved': {
        de: {
            one: 'Eine Änderung wurde nicht gespeichert. Sie ist markiert; Übernehmen versucht sie erneut.',
            other: '{count} Änderungen wurden nicht gespeichert. Sie sind markiert; Übernehmen versucht sie erneut.',
        },
        en: {
            one: 'One change was not saved. It is marked; Apply tries it again.',
            other: '{count} changes were not saved. They are marked; Apply tries them again.',
        },
    },
    '{count} rows selected': {
        de: {one: 'Eine Zeile ausgewählt', other: '{count} Zeilen ausgewählt'},
        en: {one: 'One row selected', other: '{count} rows selected'},
    },
    'Select one or more rows': {de: 'Eine oder mehrere Zeilen auswählen', en: 'Select one or more rows'},
    'The store does not take writes': {
        de: 'Der Speicher nimmt keine Änderungen an',
        en: 'The store does not take writes',
    },
    'No store connected': {de: 'Kein Speicher verbunden', en: 'No store connected'},
    'No rooms yet': {de: 'Noch keine Räume', en: 'No rooms yet'},
    'No functions yet': {de: 'Noch keine Gewerke', en: 'No functions yet'},
    Add: {de: 'Anlegen', en: 'Add'},
    'Add below': {de: 'Darunter anlegen', en: 'Add below'},
    Move: {de: 'Verschieben', en: 'Move'},
    'Move to': {de: 'Verschieben nach', en: 'Move to'},
    'Top level': {de: 'Oberste Ebene', en: 'Top level'},
    'New name': {de: 'Neuer Name', en: 'New name'},
    'Delete and detach': {de: 'Löschen und Zuordnungen entfernen', en: 'Delete and detach'},
    'Still assigned here - the assignments are removed with the node:': {
        de: 'Noch zugeordnet - die Zuordnungen werden mit dem Knoten entfernt:',
        en: 'Still assigned here - the assignments are removed with the node:',
    },
    'Nothing is assigned here': {de: 'Hier ist nichts zugeordnet', en: 'Nothing is assigned here'},
    'A floor is a room with rooms below it: add one, then add rooms below it.': {
        de: 'Eine Etage ist ein Raum mit Räumen darunter: erst die Etage anlegen, dann Räume darunter.',
        en: 'A floor is a room with rooms below it: add one, then add rooms below it.',
    },
    'Rooms are a flat list on this system: no floors, no room below another.': {
        de: 'Räume sind auf diesem System eine flache Liste: keine Etagen, kein Raum unter einem anderen.',
        en: 'Rooms are a flat list on this system: no floors, no room below another.',
    },
    // 2026-09-10: the store is an entry of the interface picker with pages of its own - two
    // lists on ReGaHSS, the tree of taxonomies on occulited.
    Metadata: {de: 'Metadaten', en: 'Metadata'},
    Taxonomy: {de: 'Taxonomie', en: 'Taxonomy'},
    'New taxonomy': {de: 'Neue Taxonomie', en: 'New taxonomy'},
    'No taxonomies yet': {de: 'Noch keine Taxonomien', en: 'No taxonomies yet'},
    '{count} taxonomies': {
        de: {one: '{count} Taxonomie', other: '{count} Taxonomien'},
        en: {one: '{count} taxonomy', other: '{count} taxonomies'},
    },
    '{count} rooms': {
        de: {one: '{count} Raum', other: '{count} Räume'},
        en: {one: '{count} room', other: '{count} rooms'},
    },
    '{count} functions': {
        de: {one: '{count} Gewerk', other: '{count} Gewerke'},
        en: {one: '{count} function', other: '{count} functions'},
    },
    'Select a row': {de: 'Eine Zeile auswählen', en: 'Select a row'},
    'Select a node': {de: 'Einen Knoten auswählen', en: 'Select a node'},
    'Select a taxonomy or a node': {
        de: 'Eine Taxonomie oder einen Knoten auswählen',
        en: 'Select a taxonomy or a node',
    },
    'Names and rooms': {de: 'Namen und Räume', en: 'Names and rooms'},
    'Where names, rooms and functions are kept': {
        de: 'Wo Namen, Räume und Gewerke gespeichert sind',
        en: 'Where names, rooms and functions are kept',
    },
    Store: {de: 'Speicher', en: 'Store'},
    Automatic: {de: 'Automatisch', en: 'Automatic'},
    'This profile': {de: 'Dieses Profil', en: 'This profile'},
    'API token': {de: 'API-Token', en: 'API token'},
    'Only needed off the box': {de: 'Nur nötig, wenn nicht auf der Box', en: 'Only needed off the box'},
    // task 72: the connection test and the pairing with an openccu-lite system
    "From the pairing, or the system's API tokens page": {
        de: 'Aus der Kopplung oder von der API-Token-Seite des Systems',
        en: "From the pairing, or the system's API tokens page",
    },
    'Test connection': {de: 'Verbindung testen', en: 'Test connection'},
    'Testing…': {de: 'Test läuft…', en: 'Testing…'},
    'Nothing answers at {url} ({reason})': {
        de: 'Unter {url} antwortet nichts ({reason})',
        en: 'Nothing answers at {url} ({reason})',
    },
    // B-91 (#169): macOS 15+ Local Network privacy; added to the connection test and once as a toast
    'macOS may be blocking the local network: allow Homematic Manager under System Settings → Privacy & Security → Local Network, then quit and restart it':
        {
            de: 'macOS blockiert womöglich das lokale Netzwerk: Homematic Manager unter Systemeinstellungen → Datenschutz & Sicherheit → Lokales Netzwerk erlauben, dann die App beenden und neu starten',
            en: 'macOS may be blocking the local network: allow Homematic Manager under System Settings → Privacy & Security → Local Network, then quit and restart it',
        },
    // B-115 (#174): the HmIP server's metadata file is empty or damaged; added once as a toast
    'The HmIP server cannot read its metadata file /usr/local/etc/config/crRFD/data/metaData.conf (empty or damaged, a fault of the HmIP server up to version 1.5.2): until it is repaired, HmIP devices cannot be deleted and no metadata can be saved. Repair: write {"metaData":{}} into the file on the CCU (e.g. via SSH); no restart is needed':
        {
            de: 'Der HmIP-Server kann seine Metadaten-Datei /usr/local/etc/config/crRFD/data/metaData.conf nicht lesen (leer oder beschädigt, ein Fehler des HmIP-Servers bis Version 1.5.2): bis sie repariert ist, lassen sich HmIP-Geräte nicht löschen und keine Metadaten speichern. Abhilfe: auf der CCU (z. B. per SSH) {"metaData":{}} in die Datei schreiben; ein Neustart ist nicht nötig',
            en: 'The HmIP server cannot read its metadata file /usr/local/etc/config/crRFD/data/metaData.conf (empty or damaged, a fault of the HmIP server up to version 1.5.2): until it is repaired, HmIP devices cannot be deleted and no metadata can be saved. Repair: write {"metaData":{}} into the file on the CCU (e.g. via SSH); no restart is needed',
        },
    'The certificate of {url} is not trusted ({code}); it can be trusted under Names and rooms': {
        de: 'Dem Zertifikat von {url} wird nicht vertraut ({code}); unter Namen und Räume kann es vertraut werden',
        en: 'The certificate of {url} is not trusted ({code}); it can be trusted under Names and rooms',
    },
    'A CCU or OpenCCU at {url}: XML-RPC with callbacks': {
        de: 'Eine CCU oder OpenCCU unter {url}: XML-RPC mit Rückrufen',
        en: 'A CCU or OpenCCU at {url}: XML-RPC with callbacks',
    },
    'openccu-lite ({implementation}) at {url}: lite-rpc, no callbacks': {
        de: 'openccu-lite ({implementation}) unter {url}: lite-rpc, keine Rückrufe',
        en: 'openccu-lite ({implementation}) at {url}: lite-rpc, no callbacks',
    },
    'no API token: pair the application with the system': {
        de: 'kein API-Token: die Anwendung mit dem System koppeln',
        en: 'no API token: pair the application with the system',
    },
    'the API token is refused': {de: 'das API-Token wird abgelehnt', en: 'the API token is refused'},
    'the API token reads names only: pair for devices and values': {
        de: 'das API-Token liest nur Namen: für Geräte und Werte koppeln',
        en: 'the API token reads names only: pair for devices and values',
    },
    'the API token is accepted': {de: 'das API-Token wird akzeptiert', en: 'the API token is accepted'},
    'None: an openccu-lite system does not call a remote client back; the events come from its stream.': {
        de: 'Keiner: ein openccu-lite-System ruft einen entfernten Client nicht zurück; die Ereignisse kommen aus seinem Stream.',
        en: 'None: an openccu-lite system does not call a remote client back; the events come from its stream.',
    },
    Pair: {de: 'Koppeln', en: 'Pair'},
    'Asking the system…': {de: 'Das System wird gefragt…', en: 'Asking the system…'},
    "Approve it on the system's Status page: the same code is shown there.": {
        de: 'Auf der Statusseite des Systems bestätigen: dort wird derselbe Code angezeigt.',
        en: "Approve it on the system's Status page: the same code is shown there.",
    },
    'Paired: the token is in the field above. Save to connect.': {
        de: 'Gekoppelt: das Token steht im Feld oben. Speichern verbindet.',
        en: 'Paired: the token is in the field above. Save to connect.',
    },
    'Asks an openccu-lite system for an API token: a code appears here and on its Status page, where an administrator approves it. The token replaces the one above, and the certificate is trusted from then on.':
        {
            de: 'Fragt ein openccu-lite-System nach einem API-Token: ein Code erscheint hier und auf seiner Statusseite, wo ihn ein Administrator bestätigt. Das Token ersetzt das oben, und dem Zertifikat wird von da an vertraut.',
            en: 'Asks an openccu-lite system for an API token: a code appears here and on its Status page, where an administrator approves it. The token replaces the one above, and the certificate is trusted from then on.',
        },
    Reachable: {de: 'Erreichbar', en: 'Reachable'},
    Unreachable: {de: 'Nicht erreichbar', en: 'Unreachable'},
    'Read-only': {de: 'Nur lesen', en: 'Read-only'},
    Writable: {de: 'Schreibbar', en: 'Writable'},
    // task 77: the parameter row's read-only pill and its default column
    ro: {de: 'ro', en: 'ro'},
    'default {value}': {de: 'Standard {value}', en: 'default {value}'},
    'revision {revision}, {count} objects': {
        de: 'Revision {revision}, {count} Objekte',
        en: 'revision {revision}, {count} objects',
    },
    // Task 97: the HmIP routers - the Radio tab's list, its switch, and the marker in the device table.
    Routers: {de: 'Router', en: 'Routers'},
    Routing: {de: 'Routing', en: 'Routing'},
    View: {de: 'Ansicht', en: 'View'},
    on: {de: 'an', en: 'on'},
    off: {de: 'aus', en: 'off'},
    unknown: {de: 'unbekannt', en: 'unknown'},
    'Reading…': {de: 'Wird gelesen…', en: 'Reading…'},
    'Routes for other HmIP devices': {de: 'Leitet für andere HmIP-Geräte weiter', en: 'Routes for other HmIP devices'},
    'No device of this interface can route': {
        de: 'Kein Gerät dieser Schnittstelle kann routen',
        en: 'No device of this interface can route',
    },
    '{routing} of {capable} route': {
        de: {one: '{routing} von {capable} routet', other: '{routing} von {capable} routen'},
        en: {one: '{routing} of {capable} routes', other: '{routing} of {capable} route'},
    },
    'Switch routing on': {de: 'Routing einschalten', en: 'Switch routing on'},
    'Switch routing off': {de: 'Routing ausschalten', en: 'Switch routing off'},
    'Switch routing on?': {de: 'Routing einschalten?', en: 'Switch routing on?'},
    'Switch routing off?': {de: 'Routing ausschalten?', en: 'Switch routing off?'},
    'Switch on': {de: 'Einschalten', en: 'Switch on'},
    'Switch off': {de: 'Ausschalten', en: 'Switch off'},
    'The device then forwards frames for other HmIP devices that cannot reach the access point directly. The routes of the network change over the next minutes.':
        {
            de: 'Das Gerät leitet dann Funktelegramme anderer HmIP-Geräte weiter, die den Access Point nicht direkt erreichen. Die Routen des Netzes ändern sich in den nächsten Minuten.',
            en: 'The device then forwards frames for other HmIP devices that cannot reach the access point directly. The routes of the network change over the next minutes.',
        },
    'Devices that reach the access point through this one have to find another route; until they do they may be unreachable.':
        {
            de: 'Geräte, die den Access Point über dieses Gerät erreichen, müssen eine andere Route finden; bis dahin sind sie womöglich nicht erreichbar.',
            en: 'Devices that reach the access point through this one have to find another route; until they do they may be unreachable.',
        },
    'Writes ROUTER_MODULE_ENABLED = {value} to the MASTER paramset of {address}.': {
        de: 'Schreibt ROUTER_MODULE_ENABLED = {value} in den MASTER-Parametersatz von {address}.',
        en: 'Writes ROUTER_MODULE_ENABLED = {value} to the MASTER paramset of {address}.',
    },
    'Routing is switched off on this device': {
        de: 'Routing ist an diesem Gerät ausgeschaltet',
        en: 'Routing is switched off on this device',
    },
    'An access point on the network: its routing table cannot be read': {
        de: 'Ein Access Point im Netzwerk: seine Routing-Tabelle lässt sich nicht lesen',
        en: 'An access point on the network: its routing table cannot be read',
    },
    'Asking the router for its table. The system ends the read after about 30 seconds.': {
        de: 'Der Router wird nach seiner Tabelle gefragt. Das System beendet die Abfrage nach etwa 30 Sekunden.',
        en: 'Asking the router for its table. The system ends the read after about 30 seconds.',
    },
    'Read once from the device itself: costs duty cycle': {
        de: 'Einmal direkt vom Gerät gelesen: kostet Duty Cycle',
        en: 'Read once from the device itself: costs duty cycle',
    },
    // Task 98: the routing tables of all routers as one graph of the HmIP network.
    List: {de: 'Liste', en: 'List'},
    Graph: {de: 'Graph', en: 'Graph'},
    'Access point': {de: 'Access Point', en: 'Access point'},
    Routes: {de: 'Routen', en: 'Routes'},
    'Routing graph': {de: 'Routing-Graph', en: 'Routing graph'},
    'Read routing tables': {de: 'Routing-Tabellen lesen', en: 'Read routing tables'},
    'Looking for routers…': {de: 'Router werden gesucht…', en: 'Looking for routers…'},
    'No device has routing switched on, so there is no table to read.': {
        de: 'An keinem Gerät ist Routing eingeschaltet, es gibt also keine Tabelle zu lesen.',
        en: 'No device has routing switched on, so there is no table to read.',
    },
    'Only access points on the network route here, and their tables cannot be read.': {
        de: 'Hier routen nur Access Points im Netzwerk, und deren Tabellen lassen sich nicht lesen.',
        en: 'Only access points on the network route here, and their tables cannot be read.',
    },
    'The routers could not be read. Refresh the list and try again.': {
        de: 'Die Router konnten nicht gelesen werden. Aktualisieren Sie die Liste und versuchen Sie es erneut.',
        en: 'The routers could not be read. Refresh the list and try again.',
    },
    'Each table is read from its router over the air, one after the other: costs duty cycle': {
        de: 'Jede Tabelle wird per Funk von ihrem Router gelesen, eine nach der anderen: kostet Duty Cycle',
        en: 'Each table is read from its router over the air, one after the other: costs duty cycle',
    },
    'The highest duty cycle the interface reports, read when this opened and after every table': {
        de: 'Der höchste Duty Cycle, den die Schnittstelle meldet, gelesen beim Öffnen und nach jeder Tabelle',
        en: 'The highest duty cycle the interface reports, read when this opened and after every table',
    },
    'Read the routing tables now?': {de: 'Routing-Tabellen jetzt lesen?', en: 'Read the routing tables now?'},
    'The duty cycle of {name} is at {value} %.': {
        de: 'Der Duty Cycle von {name} liegt bei {value} %.',
        en: 'The duty cycle of {name} is at {value} %.',
    },
    'Reading asks {count} routers over the air and uses more of it. At 100 % the system cannot send anything until the value has gone down again.':
        {
            de: {
                one: 'Das Lesen fragt {count} Router per Funk und verbraucht weiteren Duty Cycle. Bei 100 % kann das System nichts mehr senden, bis der Wert wieder gesunken ist.',
                other: 'Das Lesen fragt {count} Router per Funk und verbraucht weiteren Duty Cycle. Bei 100 % kann das System nichts mehr senden, bis der Wert wieder gesunken ist.',
            },
            en: {
                one: 'Reading asks {count} router over the air and uses more of it. At 100 % the system cannot send anything until the value has gone down again.',
                other: 'Reading asks {count} routers over the air and uses more of it. At 100 % the system cannot send anything until the value has gone down again.',
            },
        },
    'Read anyway': {de: 'Trotzdem lesen', en: 'Read anyway'},
    'Reading {done} of {total}: {router}': {
        de: 'Lese {done} von {total}: {router}',
        en: 'Reading {done} of {total}: {router}',
    },
    'Cancelled. Only the read of {router} still has to end.': {
        de: 'Abgebrochen. Nur die Abfrage von {router} muss noch enden.',
        en: 'Cancelled. Only the read of {router} still has to end.',
    },
    'Cancelled after {done} of {total} routers, last read {time}': {
        de: 'Nach {done} von {total} Routern abgebrochen, zuletzt gelesen {time}',
        en: 'Cancelled after {done} of {total} routers, last read {time}',
    },
    'Cancel reading': {de: 'Lesen abbrechen', en: 'Cancel reading'},
    'Ends the reading after the router that is being asked; what was read stays': {
        de: 'Beendet das Lesen nach dem Router, der gerade gefragt wird; Gelesenes bleibt',
        en: 'Ends the reading after the router that is being asked; what was read stays',
    },
    'Tables of the routers': {de: 'Tabellen der Router', en: 'Tables of the routers'},
    'being read…': {de: 'wird gelesen…', en: 'being read…'},
    waiting: {de: 'wartet', en: 'waiting'},
    'not read': {de: 'nicht gelesen', en: 'not read'},
    'no answer': {de: 'keine Antwort', en: 'no answer'},
    'read {time}': {de: 'gelesen {time}', en: 'read {time}'},
    'older: {time}': {de: 'älter: {time}', en: 'older: {time}'},
    'Last read {time}': {de: 'Zuletzt gelesen {time}', en: 'Last read {time}'},
    'Not read yet: the graph shows every radio device directly at the access point.': {
        de: 'Noch nicht gelesen: der Graph zeigt jedes Funkgerät direkt am Access Point.',
        en: 'Not read yet: the graph shows every radio device directly at the access point.',
    },
    'Reading costs duty cycle: each router is asked once, over the air, with a pause between them. The result is kept until the next read. Entries of battery devices are what the router last heard and may be stale.':
        {
            de: 'Das Lesen kostet Duty Cycle: Jeder Router wird einmal per Funk gefragt, mit einer Pause dazwischen. Das Ergebnis bleibt bis zum nächsten Lesen. Einträge von Batteriegeräten sind, was der Router zuletzt gehört hat, und können veraltet sein.',
            en: 'Reading costs duty cycle: each router is asked once, over the air, with a pause between them. The result is kept until the next read. Entries of battery devices are what the router last heard and may be stale.',
        },
    'Not answered': {de: 'Nicht geantwortet', en: 'Not answered'},
    Radio: {de: 'Funk', en: 'Radio'},
    Wired: {de: 'Kabel', en: 'Wired'},
    'IP: LAN or WLAN': {de: 'IP: LAN oder WLAN', en: 'IP: LAN or WLAN'},
    '?: the system does not say how the device is connected': {
        de: '?: das System sagt nicht, wie das Gerät verbunden ist',
        en: '?: the system does not say how the device is connected',
    },
    assumed: {de: 'angenommen', en: 'assumed'},
    'Assumed: no table has a way to it': {
        de: 'Angenommen: keine Tabelle nennt einen Weg',
        en: 'Assumed: no table has a way to it',
    },
    'Point at a device to see its name; a router opens its table, any other device its routes.': {
        de: 'Zeigen Sie auf ein Gerät, um seinen Namen zu sehen. Ein Router öffnet seine Tabelle, jedes andere Gerät zeigt seine Routen.',
        en: 'Point at a device to see its name; a router opens its table, any other device its routes.',
    },
    'Not read yet: nothing is known about the routes.': {
        de: 'Noch nicht gelesen: über die Routen ist nichts bekannt.',
        en: 'Not read yet: nothing is known about the routes.',
    },
    'Access points and routers. Choose a device in the list to see its routes here; a router opens its table.': {
        de: 'Access Points und Router. Wählen Sie ein Gerät in der Liste, um seine Routen hier zu sehen. Ein Router öffnet seine Tabelle.',
        en: 'Access points and routers. Choose a device in the list to see its routes here; a router opens its table.',
    },
    'Next hop to the device': {de: 'Nächster Hop zum Gerät', en: 'Next hop to the device'},
    'Find a device': {de: 'Gerät suchen', en: 'Find a device'},
    '{shown} of {total}': {de: '{shown} von {total}', en: '{shown} of {total}'},
    'Neighb.': {de: 'Nachb.', en: 'Neighb.'},
    'Verif.': {de: 'Gepr.', en: 'Verif.'},
    'in no table': {de: 'in keiner Tabelle', en: 'in no table'},
    '{count} routers': {
        de: {one: '{count} Router', other: '{count} Router'},
        en: {one: '{count} router', other: '{count} routers'},
    },
    'The strongest signal: {router}': {de: 'Das stärkste Signal: {router}', en: 'The strongest signal: {router}'},
    'No device matches the search': {de: 'Kein Gerät passt zur Suche', en: 'No device matches the search'},
    'No routes read yet': {de: 'Noch keine Routen gelesen', en: 'No routes read yet'},
    'The router did not answer in time. The system ends the read after about 30 seconds.': {
        de: 'Der Router hat nicht in der Zeit geantwortet. Das System beendet die Abfrage nach etwa 30 Sekunden.',
        en: 'The router did not answer in time. The system ends the read after about 30 seconds.',
    },
    'The router did not answer: {error}': {
        de: 'Der Router hat nicht geantwortet: {error}',
        en: 'The router did not answer: {error}',
    },
    'Read from the device at {time}; not read again here.': {
        de: 'Am {time} vom Gerät gelesen; hier nicht erneut gelesen.',
        en: 'Read from the device at {time}; not read again here.',
    },
    // task 107: the addon's way to the interfaces on openccu-lite
    'Interfaces on openccu-lite': {
        de: 'Schnittstellen auf openccu-lite',
        en: 'Interfaces on openccu-lite',
    },
    'Through the system (lite-rpc, the default)': {
        de: 'Über das System (lite-rpc, Voreinstellung)',
        en: 'Through the system (lite-rpc, the default)',
    },
    'Directly, with callbacks (XML-RPC/BIN-RPC)': {
        de: 'Direkt, mit Rückrufen (XML-RPC/BIN-RPC)',
        en: 'Directly, with callbacks (XML-RPC/BIN-RPC)',
    },
    "lite-rpc: one subscriber at the interface processes for every program, the events replayed after a break, the addon's own token. Directly: the CCU way, for what lite-rpc does not carry (CUxD).":
        {
            de: 'lite-rpc: ein Abonnent an den Schnittstellenprozessen für alle Programme, die Ereignisse nach einer Unterbrechung nachgeliefert, das eigene Token des Addons. Direkt: der CCU-Weg, für das, was lite-rpc nicht trägt (CUxD).',
            en: "lite-rpc: one subscriber at the interface processes for every program, the events replayed after a break, the addon's own token. Directly: the CCU way, for what lite-rpc does not carry (CUxD).",
        },
    "None: the interfaces are reached through this system's lite-rpc; the events come from its stream.": {
        de: 'Keine: Die Schnittstellen werden über das lite-rpc dieses Systems erreicht; die Ereignisse kommen aus seinem Stream.',
        en: "None: the interfaces are reached through this system's lite-rpc; the events come from its stream.",
    },
    // the automatic calibration run of an HmIP blind/shutter actuator, the CCU's "Auto Calibration" button
    'Automatic calibration': {de: 'Automatische Kalibrierung', en: 'Automatic calibration'},
    'Start calibration': {de: 'Kalibrierfahrt starten', en: 'Start calibration'},
    'Stop calibration': {de: 'Kalibrierfahrt stoppen', en: 'Stop calibration'},
    'Start the automatic calibration?': {
        de: 'Automatische Kalibrierung starten?',
        en: 'Start the automatic calibration?',
    },
    'The blind travels all the way to both end positions, and the device measures the running times and stores them. Make sure nothing is in its way. The slat time is not measured. The run can be stopped at any time.':
        {
            de: 'Der Behang fährt vollständig in beide Endlagen, das Gerät misst dabei die Fahrzeiten und speichert sie. Es darf nichts im Weg sein. Die Lamellenverstellzeit wird nicht gemessen. Die Fahrt lässt sich jederzeit stoppen.',
            en: 'The blind travels all the way to both end positions, and the device measures the running times and stores them. Make sure nothing is in its way. The slat time is not measured. The run can be stopped at any time.',
        },
    'Calibration running…': {de: 'Kalibrierfahrt läuft…', en: 'Calibration running…'},
    'Stopping the calibration…': {de: 'Kalibrierfahrt wird gestoppt…', en: 'Stopping the calibration…'},
    'Calibration finished. The measured running times were read from the device.': {
        de: 'Kalibrierfahrt beendet. Die gemessenen Fahrzeiten wurden vom Gerät gelesen.',
        en: 'Calibration finished. The measured running times were read from the device.',
    },
    'Calibration finished. Waiting for the device to report the measured running times…': {
        de: 'Kalibrierfahrt beendet. Warte, bis das Gerät die gemessenen Fahrzeiten meldet…',
        en: 'Calibration finished. Waiting for the device to report the measured running times…',
    },
    'Calibration finished. The device still reports the previous running times.': {
        de: 'Kalibrierfahrt beendet. Das Gerät meldet weiterhin die bisherigen Fahrzeiten.',
        en: 'Calibration finished. The device still reports the previous running times.',
    },
    'Calibration stopped.': {de: 'Kalibrierfahrt gestoppt.', en: 'Calibration stopped.'},
    'No result after 5 minutes. The calibration may have been stopped at the device.': {
        de: 'Nach 5 Minuten kein Ergebnis. Die Kalibrierfahrt wurde möglicherweise am Gerät gestoppt.',
        en: 'No result after 5 minutes. The calibration may have been stopped at the device.',
    },
    'The calibration could not be started.': {
        de: 'Die Kalibrierfahrt konnte nicht gestartet werden.',
        en: 'The calibration could not be started.',
    },
    'Write the change first: the device does not detect its end positions yet.': {
        de: 'Zuerst die Änderung schreiben: Das Gerät erkennt seine Endlagen noch nicht selbst.',
        en: 'Write the change first: the device does not detect its end positions yet.',
    },
    // task 122: the manual calibration of the end positions of an HmIP tubular motor (HmIP-M-TD15); the CCU's words
    // where the WebUI has them (shutterSelfCalibration.js, translate.lang*.js)
    'Calibration of the end positions': {de: 'Kalibrierung der Endlagen', en: 'Calibration of the end positions'},
    'Calibrate…': {de: 'Kalibrieren…', en: 'Calibrate…'},
    'The end positions are calibrated': {de: 'Die Endlagen sind kalibriert', en: 'The end positions are calibrated'},
    'The end positions have not been saved. The tubular motor therefore cannot be used.': {
        de: 'Die Endlagen wurden noch nicht kalibriert. Der Rohrmotor kann daher nicht genutzt werden.',
        en: 'The end positions have not been saved. The tubular motor therefore cannot be used.',
    },
    'Not known yet whether the device holds its end positions.': {
        de: 'Noch nicht bekannt, ob das Gerät seine Endlagen gespeichert hat.',
        en: 'Not known yet whether the device holds its end positions.',
    },
    'The motor moves as soon as a movement button is pressed. Make sure nothing and nobody is in the way of the shutter. STOP stops it at any time; closing this dialog stops it too.':
        {
            de: 'Der Motor fährt, sobald eine Fahrtaste gedrückt wird. Es darf nichts und niemand im Weg des Rollladens sein. STOP hält ihn jederzeit an; das Schließen dieses Dialogs ebenfalls.',
            en: 'The motor moves as soon as a movement button is pressed. Make sure nothing and nobody is in the way of the shutter. STOP stops it at any time; closing this dialog stops it too.',
        },
    'S T O P': {de: 'S T O P', en: 'S T O P'},
    'Upper end position set: Yes': {de: 'Obere Endlage gesetzt: Ja', en: 'Upper end position set: Yes'},
    'Upper end position set: No': {de: 'Obere Endlage gesetzt: Nein', en: 'Upper end position set: No'},
    'Upper end position set: not known': {
        de: 'Obere Endlage gesetzt: unbekannt',
        en: 'Upper end position set: not known',
    },
    'Lower end position set: Yes': {de: 'Untere Endlage gesetzt: Ja', en: 'Lower end position set: Yes'},
    'Lower end position set: No': {de: 'Untere Endlage gesetzt: Nein', en: 'Lower end position set: No'},
    'Lower end position set: not known': {
        de: 'Untere Endlage gesetzt: unbekannt',
        en: 'Lower end position set: not known',
    },
    'Move the shutter to its upper end position and save it. If it moves the wrong way, change the direction of rotation of the motor first.':
        {
            de: 'Den Rollladen in die obere Endlage fahren und sie speichern. Fährt er in die falsche Richtung, zuerst die Drehrichtung des Motors wechseln.',
            en: 'Move the shutter to its upper end position and save it. If it moves the wrong way, change the direction of rotation of the motor first.',
        },
    'Move the shutter to its lower end position and save it.': {
        de: 'Den Rollladen in die untere Endlage fahren und sie speichern.',
        en: 'Move the shutter to its lower end position and save it.',
    },
    'The end positions are calibrated. To calibrate them again, delete them first.': {
        de: 'Die Endlagen sind kalibriert. Um sie neu zu kalibrieren, zuerst die Endlagen löschen.',
        en: 'The end positions are calibrated. To calibrate them again, delete them first.',
    },
    'The end positions have been saved. The tubular motor can be used.': {
        de: 'Die Endlagen wurden gespeichert. Der Rohrmotor kann nun genutzt werden.',
        en: 'The end positions have been saved. The tubular motor can be used.',
    },
    'Movement time': {de: 'Fahrzeit', en: 'Movement time'},
    Seconds: {de: 'Sekunden', en: 'Seconds'},
    Up: {de: 'Auf', en: 'Up'},
    Down: {de: 'Ab', en: 'Down'},
    'Change the direction of rotation of the motor': {
        de: 'Drehrichtung des Motors wechseln',
        en: 'Change the direction of rotation of the motor',
    },
    'Save upper end position': {de: 'Obere Endlage speichern', en: 'Save upper end position'},
    'Save lower end position': {de: 'Untere Endlage speichern', en: 'Save lower end position'},
    'Delete end positions': {de: 'Endlagen löschen', en: 'Delete end positions'},
    'Delete end positions?': {de: 'Endlagen löschen?', en: 'Delete end positions?'},
    'The device forgets both end positions. The tubular motor cannot be used until they are calibrated again.': {
        de: 'Das Gerät vergisst beide Endlagen. Der Rohrmotor kann erst wieder genutzt werden, wenn sie neu kalibriert sind.',
        en: 'The device forgets both end positions. The tubular motor cannot be used until they are calibrated again.',
    },
    'The device did not take the command.': {
        de: 'Das Gerät hat den Befehl nicht angenommen.',
        en: 'The device did not take the command.',
    },
    'Up for 100 ms.': {de: 'Auf für 100 ms.', en: 'Up for 100 ms.'},
    'Down for 100 ms.': {de: 'Ab für 100 ms.', en: 'Down for 100 ms.'},
    'Up for 400 ms.': {de: 'Auf für 400 ms.', en: 'Up for 400 ms.'},
    'Down for 400 ms.': {de: 'Ab für 400 ms.', en: 'Down for 400 ms.'},
    'Up for {seconds} s.': {de: 'Auf für {seconds} s.', en: 'Up for {seconds} s.'},
    'Down for {seconds} s.': {de: 'Ab für {seconds} s.', en: 'Down for {seconds} s.'},
    'The direction of rotation was changed.': {
        de: 'Die Drehrichtung wurde gewechselt.',
        en: 'The direction of rotation was changed.',
    },
    'Stopped.': {de: 'Angehalten.', en: 'Stopped.'},
    'The upper end position was saved.': {
        de: 'Die obere Endlage wurde gespeichert.',
        en: 'The upper end position was saved.',
    },
    'The lower end position was saved.': {
        de: 'Die untere Endlage wurde gespeichert.',
        en: 'The lower end position was saved.',
    },
    'The end positions were deleted.': {de: 'Die Endlagen wurden gelöscht.', en: 'The end positions were deleted.'},
    // Task 127: a display's text line in the paramset dialog.
    'The display cannot show "{char}".': {
        de: 'Das Display kann „{char}“ nicht anzeigen.',
        en: 'The display cannot show "{char}".',
    },
    'The display shows {max} characters of this line.': {
        de: 'Das Display zeigt {max} Zeichen dieser Zeile.',
        en: 'The display shows {max} characters of this line.',
    },
    "Up to {max} characters; Ä Ö Ü ä ö ü ß & = are stored in the display's character set.": {
        de: 'Bis zu {max} Zeichen; Ä Ö Ü ä ö ü ß & = werden im Zeichensatz des Displays gespeichert.',
        en: "Up to {max} characters; Ä Ö Ü ä ö ü ß & = are stored in the display's character set.",
    },
    // Task 128: the LED and MP3 modes of the homebrew signal devices.
    'LED mode': {de: 'LED-Modus', en: 'LED mode'},
    'MP3 mode': {de: 'MP3-Modus', en: 'MP3 mode'},
    'LED effect': {de: 'LED-Effekt', en: 'LED effect'},
    'Composes the value of {param} from the fields, as the CCU does; nothing is sent until "Send".': {
        de: 'Setzt den Wert von {param} aus den Feldern zusammen, wie die CCU; gesendet wird erst mit „Senden“.',
        en: 'Composes the value of {param} from the fields, as the CCU does; nothing is sent until "Send".',
    },
    Volume: {de: 'Lautstärke', en: 'Volume'},
    Off: {de: 'Aus', en: 'Off'},
    Effect: {de: 'Effekt', en: 'Effect'},
    Brightness: {de: 'Helligkeit', en: 'Brightness'},
    'Blink rate (BPM)': {de: 'Blinkfrequenz (BPM)', en: 'Blink rate (BPM)'},
    'Blink interval (in 100 ms)': {de: 'Blinkintervall (in 100 ms)', en: 'Blink interval (in 100 ms)'},
    Repetitions: {de: 'Wiederholungen', en: 'Repetitions'},
    'For the whole strip': {de: 'Für den ganzen Streifen', en: 'For the whole strip'},
    'Effect options': {de: 'Effekt-Optionen', en: 'Effect options'},
    'As the WS2812FX library counts them (segments)': {
        de: 'Wie die WS2812FX-Bibliothek sie zählt (Segmente)',
        en: 'As the WS2812FX library counts them (segments)',
    },
    'Effect speed': {de: 'Effekt-Geschwindigkeit', en: 'Effect speed'},
    Red: {de: 'Rot', en: 'Red'},
    Green: {de: 'Grün', en: 'Green'},
    Blue: {de: 'Blau', en: 'Blue'},
    White: {de: 'Weiß', en: 'White'},
    Yellow: {de: 'Gelb', en: 'Yellow'},
    Orange: {de: 'Orange', en: 'Orange'},
    Purple: {de: 'Violett', en: 'Purple'},
    Turquoise: {de: 'Türkis', en: 'Turquoise'},
    Colour: {de: 'Farbe', en: 'Colour'},
    'Playing time': {de: 'Spieldauer', en: 'Playing time'},
    'As long as the file': {de: 'So lang wie die Datei', en: 'As long as the file'},
    'Set a duration': {de: 'Dauer vorgeben', en: 'Set a duration'},
    'Duration (hh:mm:ss)': {de: 'Dauer (hh:mm:ss)', en: 'Duration (hh:mm:ss)'},
    'MP3 files': {de: 'MP3-Dateien', en: 'MP3 files'},
    'Numbers 1 … 255, up to ten, separated by commas (1 is 0001.mp3)': {
        de: 'Nummern 1 … 255, bis zu zehn, durch Kommas getrennt (1 ist 0001.mp3)',
        en: 'Numbers 1 … 255, up to ten, separated by commas (1 is 0001.mp3)',
    },
    'Up to ten numbers from 1 to 255, separated by commas.': {
        de: 'Bis zu zehn Zahlen von 1 bis 255, durch Kommas getrennt.',
        en: 'Up to ten numbers from 1 to 255, separated by commas.',
    },
    Send: {de: 'Senden', en: 'Send'},
    Done: {de: 'Fertig', en: 'Done'},
};

/** Core's catalogue plus the UI's own keys; the UI's entries win on a collision. */
export const CATALOGUE: MessageCatalogue = {...MESSAGES, ...UI_MESSAGES};
