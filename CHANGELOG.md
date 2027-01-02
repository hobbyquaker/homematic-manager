# Changelog

All notable changes to the Homematic Manager. Grouped by what a user notices rather than by
component; the numbers in brackets are GitHub issues and pull requests.

Versions before 3.0 are in the [releases](https://github.com/hobbyquaker/homematic-manager/releases);
2.7.1 (2023-01-28) is the last 2.x release.

## [Unreleased]

## [4.1.0-rc.3] — 2027-01-02

A release candidate. The new graph of all routers has been tested with invented tables of nine routers, not with a real
network: feedback is welcome in the [issues](https://github.com/hobbyquaker/homematic-manager/issues).

### Added

- **The graph of all routers says that reading the routing tables costs duty cycle.** Beside the button stands the
  highest duty cycle the interface reports, read again after every table. From 50 % on, the button asks before it reads.
  How much one table costs is not known. (@Dodai, #174)

### Changed

- **The graph of all routers should be readable in a large network now.** With nine routers and more than a hundred
  devices it was one bundle of lines. With more than 60 devices it shows the access points and routers only. A device appears
  with its routes when it is pointed at or chosen: solid lines lead to the routers that list it, dashed ones to their
  next hop. Smaller networks are drawn as before. (@Dodai, #174)
- The list beside the graph has one row per device, with its strongest signal; choosing it unfolds what each router says
  about it. The list can be searched by name or address, scrolls in itself, and also names the devices that are in no
  table. (@Dodai, #174)

## [4.1.0-rc.2] — 2027-01-01

A release candidate. The new view of the routing tables has been tested with an invented table of 150 entries, not with
a real one: feedback is welcome in the [issues](https://github.com/hobbyquaker/homematic-manager/issues).

### Changed

- **The routing table of a radio router in a large network should be readable now.** With about a hundred devices in a
  table, the circles and names of its graph lay on top of each other. The dialog now shows the list first and the graph
  below it. Both name the devices, with the radio address behind the name. In the graph no circle covers another one:
  the router is in the middle, and the stronger the signal, the nearer the device. Pointing at a device, or choosing it
  in the graph or in the list, shows its name, RSSI and next hop. Both graphs can be enlarged. (@Dodai, #174)
- **Reading the tables of several routers should no longer look stuck.** A router that does not answer takes about 30
  seconds, and the page showed nothing but a counter until the last one was done. Each table now appears as soon as it
  is read. The page names the router being read and says for each one whether it was read, is waiting or did not
  answer. "Cancel reading" ends the reading and keeps what was read; tables from an earlier reading are marked as
  older. (@Dodai, #174)
- Entries whose details the router marks as not verified are dimmed in the lists and dotted in the graphs, and can be
  hidden. What such an entry says about a device, such as "access point", no longer makes it one in the graph. (#174)
- The page and the dialog treat neighbours alike: both show the next hop the router reports for them. (#174)
- The dialog's column "Hops" is now called `DISTANCE`, as in the router's answer. The value is no longer on the lines or
  in the page's list. eQ-3 describes it as the number of hops, but a real router reports 4 to 7 even for devices that it
  reaches directly. (#174)

### Fixed

- The next hop `000000` should no longer be drawn as a device. It now reads "no route". (#174)

## [4.1.0-rc.1] — 2027-01-01

A release candidate. Writing with "All MASTER" has been tested with simulated devices only, not with real ones, and no
real radio router has been seen yet that gives no answer: feedback is welcome in the
[issues](https://github.com/hobbyquaker/homematic-manager/issues).

### Added

- **"All MASTER": the settings of a device and all its channels in one dialog.** The button is in the device's row
  beside `MASTER`, and in its context menu. The device and every channel with MASTER parameters stand below each other,
  each with its address, type and name, in the simple or the expert view. One preview lists all changes, and one write
  sends each changed address its changed parameters only. If one address fails, the others are written and the failed
  one keeps its changes. "Like channel n" takes over the values of a channel of the same kind. Week programmes,
  calibration runs, the internal key and the suppression of service messages stay in the dialog of their address, which
  a button opens. The dialog per address is unchanged. (@FernetMenta, ioBroker forum)

### Fixed

- **The labels of a contact's two positions were swapped** in the simple view of HM-Sec-SC, HM-Sec-SC-2 and HM-SCI-3-FM,
  in German and English: "Message in position open" stood at the closed position and the reverse. They should be right
  now. Only the labels were wrong, the values read and written always belonged to the parameter. Whoever changed these
  two settings by their label should check them. Every version since 3.0.0 has the swapped labels, the stable 4.0.x
  included. In the expert view the same should be fixed for HmIP contacts (HmIP-SWDO, HmIP-SWDM, HmIP-SRH, HmIP-FCI,
  HmIP-DRSI) and the HM-Sec-SCo.
- The simple view of BidCos contacts also shows the message delay, the transmission attempts and, where the device has
  it, the LED time, as the CCU does.
- **Radio > Routers: a router that does not answer should be named as such.** The page spoke of up to two minutes for
  reading a routing table, but every system ends the read after about 30 seconds, and the page then could show
  "Invalid XML-RPC message". It should now name the 30 seconds and say that the router did not answer in time.
- **Help texts should show neither markup nor gaps.** The expert view left out the text between two angle brackets, as in
  the help on the screens of a display ("the symbols < and >"), and the simple view would have shown markup as text.

## [4.1.0-rc.0] — 2026-12-31

A release candidate. Reading the table of a real radio router and a real HmIP-DRG-DALI have not been tested: feedback is
welcome in the [issues](https://github.com/hobbyquaker/homematic-manager/issues).

### Added

- **The routing graph and its table tell radio, IP and wired links apart.** An access point on the network
  (HmIP-HAP, HmIPW-DRAP) and a gateway such as the HmIP-DRG-DALI have an IP link to the system, drawn as a double line;
  the wired devices behind an HmIPW-DRAP have a thick one; what a device does by radio stays a thin line. The table has a
  column "Connection", as has the list of the routers. The links by IP and wire are there before any routing table is
  read. A connection the system says nothing about is shown as unknown.

### Fixed

- **Radio > Routers: "Read routing tables" should now be usable.** The button in the graph and the one of each router in
  the list waited for something no CCU reports and stayed grey on every system. They should be available for each HmIP
  device that has routing switched on, except access points on the network, which did not answer such a request. Where
  there is nothing to read, the reason stands beside the button. A read ends after about 30 seconds per
  router, on every system. (#174, @Dodai)
- **The routing graph should be readable:** no name and no value covers another one, and the devices use the whole drawing
  instead of its middle. Where a link has no room for its value, the table has it.

## [4.0.4] — 2026-12-31

### Fixed

- **HmIP-eTRV: the whisper mode is where the CCU has it**, in the easy view with the thermostat's other settings, as
  "Normal mode / Whisper mode" and with its help text. It stood below the week profile as "Inactive / Active". The
  descaling day has the names of the weekdays; its list had shown wrong ones. (@FernetMenta, ioBroker forum)
- **Times and percentages instead of the numbers a device stores**, with the entries the CCU has: an HmIP-eTRV's descaling
  time is "11:00", no longer 22, its valve positions "15 %" and "100 %", no longer 0.15 and 1. The same goes for the
  boost duration, the temperature offset and the open-window temperature of the thermostats, the intervals and the
  brightness filter of the motion and presence detectors, and the hysteresis of the heating controllers. A value the
  list lacks is shown and stays as it is. The expert view keeps the numbers. (@FernetMenta, ioBroker forum)
- **Parameters the CCU keeps to its expert users are in the expert view only**, such as the mode of the temperature fall
  detection of an HmIP-eTRV.

### Changed

- **Bit fields are checkboxes instead of a number:** the permission of an HmIP-FWI's channels (codes 1 to 20 and the
  bell button), the channels whose running transmissions a new one cancels (HmIP-FWI, keys and inputs), and the DALI
  groups of an HmIP-DRG-DALI. The expert view keeps the number. (@FernetMenta, ioBroker forum)

## [4.0.3] — 2026-12-31

### Fixed

- **openccu-lite: inside the system's menu, Homematic Manager is in the system's language**, and follows it at once when
  it is changed, as it already did with the light and dark theme. The language setting is disabled there and says so.
  The language chosen in Homematic Manager itself stays stored and applies as before wherever it is opened on its own: in a
  tab of its own, on a CCU and in the desktop app. (#175, @FernetMenta)

## [4.0.2] — 2026-12-30

### Fixed

- **openccu-lite: a room or function assigned to a device row goes to the device's channels**, as on a CCU, also to
  those without a name of their own. It used to reach the device alone, so Control showed an empty room. Taking the
  device out of a room takes out the device and all of its channels. The same goes for rooms and functions that are
  kept in the profile. (@FernetMenta, ioBroker forum)
- **Rooms and functions stored at a device by earlier versions keep working:** the device list shows them on the
  device's channels as well, and taking a single channel out leaves the other channels in the room. A device row lists
  its own rooms and those of its channels.

## [4.0.1] — 2026-12-24

### Fixed

- **The addon on openccu-lite keeps working when the system service restarts.** The system issues the addon a new
  access token at each of its starts; the addon read its token once and, refused after such a restart, stayed without
  interfaces and events until it was restarted itself ("refuses the API token: pair this application with it
  again"). It now reads the token again and reconnects within seconds.

## [4.0.0] — 2026-12-24

Version 4 is the current release and replaces 3.11.1: the desktop app and the CCU addon offer it as an update, also
to an installed 4.0 beta, `npm install -g homematic-manager` installs it, and the Docker image's `latest` is 4.0.0.
Its code is that of 4.0.0-beta.2 plus the fix of 3.11.1. What it brings over 3.11 is summed up below; the details are
in the sections of the three betas.

### Changed

- **The device data and the easymode engine come from the package `homematic-device-config`**, which
  homematic-manager shares with the openccu-lite addon lite-addon-devices: the profiles, forms, translations and the
  logic that works on them are maintained in one place, and both tools show a device the same way.
- **New parameter dialogs.** The simple view of a MASTER paramset, the device editors (week profiles, durations,
  option lists, blind calibration, signal modes) and the profiles of a link are drawn by the components of
  `homematic-device-config`. The profiles of a link are cards under a one-line summary of what the link does; a time
  the CCU offers as "enter value" is typed in seconds; a paramset the CCU has no form for shows its labelled
  parameters in the simple view; the technical parameter name stays beside its label, and every parameter is in the
  expert view as before.
- **Blind, shutter and slat levels can be typed**, and HmIP levels are shown and typed in whole percent.
- **The Events page** has one ADDRESS and one PARAM filter, in the table's filter row, with the comma-separated terms
  and the leading `!` of 3.11.0 and a short hint of that syntax in the field. (#173, @DKathome)
- **The links of a heating group read as in the WebUI** ("Verknüpfung durch Gruppe 1", "Connection by group 1")
  instead of the CCU's text key; the stored text stays in the tooltip and is written back unchanged.

### Added

- **Columns to choose on the Links and Events pages**: show, hide and reorder them; the choice is kept per table and
  connection.

### Fixed

- **The Events page lists every event once**, also after switching between interfaces.
- **A hint when the HmIP server cannot read its metadata file.** Up to version 1.5.2 the HmIP server stops working with
  its metadata when `/usr/local/etc/config/crRFD/data/metaData.conf` is empty or damaged (OpenCCU/OpenCCU-Base#505):
  deleting an HmIP device then fails with a message about `MetadataUtil.metaData` being null, and no metadata can be
  saved. homematic-manager cannot repair the server, but it now explains the message once per session and names the
  repair: write `{"metaData":{}}` into that file on the CCU; no restart is needed. (#174, @Dodai)

## [4.0.0-beta.2] — 2026-12-13

The third beta of version 4, a pre-release: 3.11.0 stays the current release. The beta is installed from this
release's assets, with `npm install -g homematic-manager@beta`, or as the Docker image
`ghcr.io/hobbyquaker/homematic-manager:4.0.0-beta.2`.

### Changed

- **homematic-device-config 0.3.1.** The texts of the CCU WebUI that the interface processes write into link names
  (a heating group's links) now come from its string tables, which it ships whole, instead of a table of
  homematic-manager's own.

### Fixed

- **The Events page lists every event once.** Each switch to another interface added the whole list of recent events
  again, so after a few switches every event stood there two, three or four times, and the per-device counter counted
  the copies.

### Known issues

- The CCU addon's update check compares its version with GitHub's latest release and offers 3.11.0 as an update to an
  installed beta. Updating the beta means installing the next beta's addon package by hand.

## [4.0.0-beta.1] — 2026-12-13

The second beta of version 4, a pre-release like 4.0.0-beta.0: 3.11.0 stays the current release. The beta is
installed from this release's assets, with `npm install -g homematic-manager@beta`, or as the Docker image
`ghcr.io/hobbyquaker/homematic-manager:4.0.0-beta.1`.

### Added

- **Columns to choose on the Links and Events pages.** The Columns button in the table's band shows and hides columns
  and puts them in another order (also by dragging a column label onto another); the choice is kept per table and
  connection beside the column widths, and _Reset columns_ brings the default back. The names always stay.

### Changed

- **The Events page's ADDRESS and PARAM filters say their syntax in the field.** A short hint -
  `a,b: a or b; !a hides` - is the empty field's placeholder and its tooltip. (#173, @DKathome)

### Fixed

- **The links of a heating group read as in the WebUI.** The CCU names the links a heating group makes with a WebUI
  text key (`${deviceLinkOfGroup}1`); the Links list showed that key. NAME and DESCRIPTION now show it as the WebUI
  does - "Connection by group 1", "Verknüpfung durch Gruppe 1" - with the stored text in the tooltip, the filter finds
  either, and the link dialog keeps the stored text in its fields, so Apply writes it back unchanged.

### Known issues

- The CCU addon's update check compares its version with GitHub's latest release and offers 3.11.0 as an update to an
  installed beta. Updating the beta means installing the next beta's addon package by hand.

## [4.0.0-beta.0] — 2026-12-12

The first beta of version 4. It is a pre-release: 3.11.0 stays the current release, and the desktop app, the CCU
addon and `npm install -g homematic-manager` keep offering it. The beta is installed from this release's assets, with
`npm install -g homematic-manager@beta`, or as the Docker image `ghcr.io/hobbyquaker/homematic-manager:4.0.0-beta.0`.
It contains everything of 3.11.0 (hiding devices on the Events page, #173, @DKathome).

### Changed

- **One ADDRESS and one PARAM filter on the Events page.** The comma-separated terms and the leading `!` of 3.11.0
  now work in the fields of the table's filter row above the ADDRESS and PARAM columns, whose tooltip says how; the
  second pair of boxes with the same names in the toolbar is gone. (#173, @DKathome)
- **Blind, shutter and slat levels can be typed.** The level lists of a blind or shutter link (`BLIND_LEVEL`,
  `BLIND_LEVEL_2`) offer "Enter value" like the dimmer levels, and a stored level between the CCU's steps of ten -
  35 % - is shown as 35 % instead of 0 %. The levels of HmIP links, which the device stores as a fraction, are shown
  and typed in whole percent, for blinds and dimmers alike, and a MASTER field with such a list shows `%` beside it.
- **The device data and the easymode engine come from the new package `homematic-device-config`.** The profiles,
  forms, translations and the logic that works on them are now maintained in one place together with the openccu-lite
  addon lite-addon-devices. Nothing changes in what homematic-manager shows or writes.
- **The parameter dialogs share their forms with lite-addon-devices.** The simple view of a MASTER paramset, the
  device editors (week profiles, durations, option lists, blind calibration, signal modes) and the profiles of a link
  are drawn by the components of `homematic-device-config`, so both tools show a device the same way. The technical
  parameter name stays beside its label. The profiles of a link are cards under a one-line summary of what the link
  does; choosing "Expert" is the expert view's checkbox. A time that the CCU's selector offers as "enter value" is
  typed in seconds, to the hundredth, instead of as base and factor. A paramset the CCU has no form for shows its
  labelled parameters in the simple view; every parameter is in the expert view as before. The connection rules
  (logic combination) and parameters the CCU has no label for are in the expert view only. A channel with parameters
  but nothing for the simple view opens straight in the expert view; "No parameter to set" is only shown for a channel
  without any.

## [3.11.1] — 2026-12-19

### Fixed

- **A hint when the HmIP server cannot read its metadata file.** Up to version 1.5.2 the HmIP server stops working with
  its metadata when `/usr/local/etc/config/crRFD/data/metaData.conf` is empty or damaged (OpenCCU/OpenCCU-Base#505):
  deleting an HmIP device then fails with a message about `MetadataUtil.metaData` being null, and no metadata can be
  saved. homematic-manager cannot repair the server, but it now explains the message once per session and names the
  repair: write `{"metaData":{}}` into that file on the CCU; no restart is needed. (#174, @Dodai)

## [3.11.0] — 2026-12-11

### Added

- **Hide chosen devices on the Events page.** Every event row has a button that hides its device, with all its
  channels; the hidden devices are listed above the table, and a click on one shows it again ("Show all again" for all
  of them). The list is remembered in the browser, per connection. The ADDRESS and PARAM filter boxes take several
  terms separated by commas, and a term with a leading `!` hides what it matches: `!OEQ123,!OEQ456` hides two devices,
  `!RSSI` every RSSI value; included terms narrow, excluded ones remove. The counter "Events per device" counts the
  events that are shown. (#173, @DKathome)

## [3.10.1] — 2026-12-01

### Fixed

- **The LED and MP3 forms fill the `SUBMIT` row from the start.** The form showed its default value, but the row below
  stayed empty until a field was changed; the row now holds the composed value as soon as the dialog opens, and its
  setValue sends the same value as the form's button.

## [3.10.0] — 2026-12-01

### Added

- **Forms for the LED and MP3 modes of the homebrew signal devices.** On the HB-OU-MP3-LED, the HB-RC-6-PBU-LED and
  the HB-OU-RGBW-LED-FX the VALUES dialog of the LED or chime channel composes the combined value of `SUBMIT` from
  fields - brightness, colour, blink rate, duration, volume, the MP3 files, the effect and its colours - exactly as the
  CCU's own dialogs write it, and sends it with one button. The form is offered only on the channels whose layout it
  knows; the `SUBMIT` row stays and shows what was composed.
- **Display texts in the display's character set.** The text lines of the e-paper displays and display remotes
  (`HB-DIS-EP-*`, `HB-RC-12-EP-*`, `HB-RC-4-Dis-TH*`) and the `TEXTLINE_1`/`_2` of the stock displays are shown and
  typed as the display shows them: ä, ö, ü, ß, & and = are stored in the display's own character set, the length is
  the device's, and a character the display cannot show is refused with the reason instead of being written.
- **A picture for every device.** A device type the pinned data has no picture for - the homebrew devices, a device
  newer than the data - is looked up in the CCU's own device catalogue and by its name on the CCU; where there is no
  picture at all, the grids show a generic picture of the kind of device (switch, light, blind, sensor, display, ...)
  instead of a question mark.

## [3.9.1] — 2026-11-28

### Changed

- **The Docker image is built for `linux/amd64` and `linux/arm64`, with Node.js 26.** 3.9.0 has no image: the official
  Node.js images no longer exist for 32-bit ARM, and the build stopped there. `linux/arm/v7` is not offered as an image
  any more; on an armv7 board the CCU / OpenCCU addon and the npm package still run.

## [3.9.0] — 2026-11-28

### Added

- **On openccu-lite every interface the system offers appears by itself.** Connected to an openccu-lite system, or
  running on it as the addon, the Homematic Manager follows the system's own list of interfaces instead of the ones
  ticked in the settings - BidCos-Wired where the system has it, and the interfaces of addons such as Logic, whose
  variables and programs then show as devices with their values. An addon installed or removed while the app runs
  appears in the interface picker or leaves it without a restart, and the picker names the addon an interface comes
  from. Such an interface offers only what its process supports: no pairing, no links, no delete or replace where it
  has none of them.

### Changed

- **Node.js 26** runs the CCU / OpenCCU addon on all three architectures and the Docker image, and CI tests on Node 22,
  24 and 26. The npm package still runs on Node 22.12 and later.
- On openccu-lite the Addons page and the catalogue show a short description of what the addon does; what it needs,
  opens and contacts stays under _Details_ and in the install question.

## [3.8.0] — 2026-11-22

### Added

- **The end positions of an HmIP tubular motor can be calibrated by hand.** The values of the shutter channel of a
  motor that has this calibration (the HmIP-M-TD15 and its twin RM-110-45/15) show whether the end positions are
  saved, and _Calibrate…_ opens the steps of the CCU's WebUI "Calibration of the end positions": move the shutter up
  or down by 100 ms, 400 ms or a number of seconds, change the motor's direction, save the upper and then the lower
  end position, or delete them. The dialog warns that the motor moves, its STOP is always there, and closing it stops
  a motor it set moving. Built from the WebUI's code and tested against a device description derived from it only,
  not on a real motor: feedback from a real one is welcome.
- `paramset.put` takes a `command` option for the VALUES of one channel: the given datapoints go out together in one
  `putParamset`, without reading first and without dropping a value as unchanged.

### Fixed

- **The running times measured by the automatic calibration show in the open settings.** The device reports the end of
  the run a few seconds before the system has its measured times, so the dialog said they were read but kept the old
  ones until it was opened again. It now reads them again until they arrive, for up to a minute, and says so while it
  waits; the new times count as the device's values, not as changes to write. (#172, @agross)
- **The running times of the calibration block have readable labels.** An HmIP blind channel showed the raw parameter
  name, cut off, over the same raw name; the rows now carry the CCU's labels ("Running time top to bottom", "Fahrzeit
  von oben nach unten" and so on) with the raw name below. A label longer than its column wraps instead of being cut
  off, a parameter without a label shows its raw name once, and on a phone the calibration and duration rows put the
  label above the input. (#172, @agross)

## [3.7.1] — 2026-11-21

### Fixed

- **The automatic calibration of a blind starts on a real HmIP-BBL.** It stopped at once with "Unknown Parameter value
  for value key: SELF_CALIBRATION_RESULT (-5)", and the blind did not move: the system answers that fault while it has
  not yet heard the calibration result from the device, which is the normal case before a first run. An unknown result
  now starts the run as the CCU's WebUI does (start, stop, start), the end of the run is taken from the device's report
  as soon as it arrives, and the fault is no longer shown. (#172, @agross)

## [3.7.0] — 2026-11-21

### Added

- **A blind or shutter actuator can be calibrated automatically from its channel settings.** The settings of the blind
  channel of an HmIP actuator that detects its end positions itself (HmIP-BROLL, HmIP-BBL on a current firmware) have a
  _Start calibration_ button, where the CCU's WebUI has its "Auto Calibration": after a question, the blind travels to
  both end positions and the device measures the running times. The run can be stopped, and when it has finished the
  measured times are read from the device. As on the CCU, the button is only there while _Automatic detection of the
  end position_ is switched on. Tested against the devices' descriptions in a simulator only, not yet on a real
  device: feedback from a real run is welcome. (openccu-lite/openccu-lite#24, @agross)

### Fixed

- **A change made while a channel's settings dialog was still loading is no longer lost.** The dialog could read the
  device's settings a second time while it loaded, and a value changed in between went back to the device's.

## [3.6.1] — 2026-11-21

### Fixed

- **The HmIP-eTRV-B-2 R4M shows its device picture.** Device types reported with a space in the name, such as the
  HmIP-eTRV-B-2 R4M or the Roto ZEL STG RM devices, showed no picture, in the desktop app and in the addon alike.
  (#171, @McPan)
- **An interface the system does not have no longer floods the app with errors.** On an openccu-lite system with
  BidCos-RF switched off (HmIP only), the app opened on BidCos-RF and asked it for its direct links over and over, each
  failure another error message. It now opens on the first interface that is there, reads nothing from one that is not,
  and a failed read of the links is not repeated by itself. (#170, @agross)

## [3.6.0] — 2026-11-21

### Added

- **The pairing dialog says why an HmIP device did not join.** On openccu-lite 2.0.0-beta.11 and later it shows, for
  each device that tried during the install mode, the reason the system read from the HmIP service: the device key does
  not match (with a button to enter the right one), the stored key is not valid, the pairing was open for another SGTIN,
  the system has no key for the device in local key mode, eQ-3's key server refused the device or was not reached (with
  the HTTP status when it answered one), the device type is not known yet, or the pairing did not complete. Older
  openccu-lite systems still report a wrong key; on a CCU, a pairing with a key that runs out names the key as a
  possible cause.

### Changed

- **Since when a service message stands, in the device list too.** On openccu-lite the tooltip of a service-message
  mark in the device list says since when the message stands, from the system's own clock, as the service-message list
  and the VALUES dialog already do. An open VALUES dialog now follows the device: a new value and its _since_ appear as
  the device reports them, instead of at the next read; a value being edited is left alone. On a CCU both read as
  before.
- **The central's radio module is treated like the central.** The own device of an HmIP-CCU3, an RPI-RF-MOD or an
  HmIP-RFUSB shows the CCU3 picture (the HmIP-RFUSB had none), cannot be deleted or replaced, and offers no settings
  dialog on the device or its channel, as in the WebUI; its duty cycle and carrier sense level stay visible.
- **Icons chosen in openccu-lite's Control stay as they are.** Renaming a channel or changing its rooms and functions
  here leaves the icons Control keeps for it (one per switch, or one per state of a switch or a contact) untouched, as it
  does any other addon's data on the channel. The metadata store of a profile without openccu-lite now passes the same
  test cases as openccu-lite's own store, including these icons and that a name cannot be cleared.

### Fixed

- **openccu-lite no longer asks for a reboot after the addon is installed.** The system starts the addon right
  away, but the installer still answered as on a CCU, so the Addons page and the welcome page asked for a reboot for
  an addon that was already running. A CCU and OpenCCU still reboot after a first install.
- **A link to a Homematic Wired actuator never gets a radio actuator's profile.** Up to 3.4.0 the link dialog offered
  the BidCos-RF profiles for a wired dimmer, switch or blind actuator, because their channels have the same types. A
  profile chosen there wrote the radio device's step numbers and its "not used" time, which a wired dimmer reads
  differently: it then ignored presses and stayed in a running on-timer without reporting its end state. 3.4.1 already
  takes the wired profiles, as the CCU does; now, when the CCU does not say which wired form a link has, the dialog
  shows the expert view only instead of falling back to the radio profiles. Links set up with such a profile before
  are worth a look in the expert view: jump targets one higher than the CCU's own profile, and on/off times of
  111600 s.
- **The addon's uninstall on openccu-lite ends without error lines.** It no longer tries to remove the parts the
  system removes itself (its Systemsteuerung entry, its start script and web link), which it may not touch there and
  which showed up as "permission denied" in the uninstall's output.

## [3.5.1] — 2026-11-20

### Changed

- **Far fewer writes to the CCU's SD card.** The cache files are written only when their content changed - the device
  list is no longer rewritten after every connect, nor the names and the metadata at every start - and the paramset
  descriptions are kept in one file per device type, so opening a device of a new type writes that type's file instead
  of all descriptions (several megabytes on a large installation). The existing cache is converted on the first start.
  The unreach counters are written a minute after an outage instead of at once.

## [3.5.0] — 2026-11-20

### Added

- **The switching thresholds of the HmIP power meters are shown and entered in watts** (HmIP-PSM, -PSM-2, -PSMCO,
  ELV-SH-PSMCI, -BSM, -FSM, -FSM16, -USBSM), as the CCU's WebUI does, with the most the device can switch as the upper
  end (3680 W, 3000 W, 1150 W or 60 W) instead of the stored hundredths and `0 … 16777215`. The expert view still
  shows the stored value. An upper threshold below the lower one is pointed out, for every device with conditional
  transmitting.
- **A thermostat's eco temperature above its comfort temperature is pointed out** (HM-CC-RT-DN, HM-TC-IT-WM-W-EU,
  HM-CC-VG-1 and the HmIP heating channels), as the CCU's WebUI does, and compared with the half degrees: comfort
  21.0 °C with eco 21.5 °C counts.
- **Changing a channel's mode while the channel has direct links is warned about** (the operation mode of HmIP
  multi-mode inputs, the channel function of the HM-MOD-EM-8, the behaviour of the Wired I/O modules), in the
  parameter dialog and in the write preview. The CCU locks the mode in that case, because the links' profiles belong
  to it; the Homematic Manager leaves it editable and says what the change does.

### Changed

- **The dialog for a new link offers the channels the CCU's WebUI offers**, not every channel whose roles would fit.
  Left out are, as there: the own button of a plug, dimmer plug or PCB switch as the sender of a link to another device
  (HmIP-PS, -PSM, -PDT, -PCBS, ELV-SH-SW1-BAT), the second and third virtual channel of every actuator channel, the
  channels an HmIP-RGBW, an HmIP-DRG-DALI or a glass switch (HmIP(W)-WGS) does not use in the mode it is set to, the
  week program and other channels no link is made with, and the virtual channels of the BidCos dimmers. "Show all
  channels" brings every channel back and is remembered in the browser; a line says how many are left out. Existing
  links are shown and edited as before, whatever channels they use.
- **A direct link is saved with all its parameters**, as the CCU's WebUI saves it, instead of only the ones that were
  changed. On some devices a link lost other settings when only the changed parameters were sent - the brightness
  thresholds went back to their defaults when the on-time was changed, for example. The preview shows the whole
  call and lists what changes; a link in which nothing was changed is still not written. "Send only the changed
  parameters" in the link dialog brings the former behaviour back and is remembered in the browser. With it, the
  check after the write also shows a parameter that was not sent and reads differently afterwards.

- **Device data from openccu-data 2026.9.1**: the operation modes of the HmIP door lock drive's channels are named,
  and its channel type is spelt right in German. The CCU's settings forms are read from OpenCCU-Base 3.89.13.

### Fixed

- **The settings forms show every row the CCU's WebUI draws as a selection list**, which the easy view left out
  before (they were only in the expert view): on the HmIP thermostats and wall thermostats the window-open
  temperature, the temperature fall mode, the valve positions, the offset, decalcification and boost; on
  HM-CC-RT-DN, HM-TC-IT-WM-W-EU and HM-CC-VG-1 the fall mode, decalcification, boost and display rows; the motion
  detectors' sensitivity and operation mode, the contacts' messages per position, the HmIP-WGD's language and display
  time, and more.
- **Decimal parameters are written without floating-point residue**, and a value that was not changed is no longer
  sent because it differs from the device's in the fifteenth decimal. The number fields step by the last decimal of
  the parameter's range (0.01 W where the range is 0.01–3680 W) instead of 0.1 everywhere.

- **Restoring a device's configuration and clearing its configuration cache are offered only where the interface has
  them.** The device menu, the toolbar and the repair dialog asked every interface except HmIP-RF, so on an eQ-3 CCU3's
  BidCos-Wired, whose hs485d lacks both, the call failed; on HmIP it was answered with an error. A greyed-out entry now
  says that the interface does not offer the method.
- **Service messages read from ReGa on a classic CCU survive device names with tabs or line breaks.** The script wrote
  names and values unescaped, so such a name shifted the fields and the message landed under the wrong device or was
  lost; they are now written URL-encoded and decoded again.

## [3.4.2] — 2026-10-30

### Added

- **The sender side of a link has the easy mode the CCU's WebUI draws for it**, where the WebUI has one, instead of
  the raw parameters:
  - the weather stations KS550, HM-WDS100-C6-O and HM-WDS100-C6-O-2: the profile "Sturmschwelle" with the switch-on
    and switch-off threshold as a Beaufort grade and what it means outside; on the HM-WDS100-C6-O-2 the thresholds are
    copied into the actuator's switching condition, as the WebUI does;
  - the filling level sensor HM-Sen-Wa-Od: the upper and lower filling level as a percentage, each switchable off, the
    lower one kept below the upper one.

### Fixed

- **Shutter and blind links made by a CCU before June 2026 show their profile** ("auf / hoch", "zu / herunter",
  "Position anfahren", and on blind actuators "auf / zu & hoch / herunter") instead of the expert profile. eQ-3 changed
  what the WebUI writes for the long key press of these profiles; a link made with the older WebUI is now recognised
  too, and keeps its value when it is saved unchanged.

## [3.4.1] — 2026-10-30

### Fixed

- **Direct links get the easy modes the CCU's WebUI offers for them**, where the Homematic Manager offered only the
  expert profile or another device's profiles. The WebUI picks a link's profiles not by the two channel types alone,
  and the Homematic Manager now picks them the same way:
  - the inputs of wired input modules such as HmIPW-DRI16 and HmIPW-DRI32 (and other multi-mode inputs) by the mode
    the input is set to - key, switch or contact - which gave the expert profile only;
  - a wired blind actuator (HmIPW-DRBL4 and the other HmIPW actuators, HmIP-DRBLI4, HmIP-FBL) run as a shutter with the
    shutter profiles, as a blind with the blind profiles;
  - rotary controls by their channel, HmIP-MOD-RC8 key channels by their mode, level command senders, the universal
    actor, the RGBW and DALI light controllers by their mode, and the wired BidCos actors by the input type of the key.
- **An existing link shows the profile the WebUI shows** when the values fit more than one profile: the first one by
  number, as the WebUI decides it. A shutter link from a button made on the CCU as "auf / zu & hoch / herunter" was
  shown as "Toggle".
- The link dialog loads a link once when it opens; it used to read it twice.

## [3.4.0] — 2026-10-27

### Changed

- **On openccu-lite the addon reaches the interfaces through the system's lite-rpc by default**, with a token the
  system mints for it, instead of registering its own callback servers with `rfd`, `hmipserver` and the group process:
  one subscriber at the interface processes serves every program on the system, and the events are replayed after a
  break. The direct connection with callbacks stays selectable in the settings dialog (_Interfaces on openccu-lite_),
  for CUxD and for whoever prefers it. An existing profile is moved to lite-rpc once, at the first start that finds the
  token; a choice made afterwards is kept by every later version. On a CCU and OpenCCU nothing changes.

## [3.3.0] — 2026-10-27

### Changed

- **The dark theme is blue-grey.** The general controls, tables and dialogs now come from the
  [occulite-ui](https://www.npmjs.com/package/occulite-ui) package, which openccu-lite's own pages and its addons use
  as well, so the Homematic Manager looks like them: the dark palette moves from neutral grey to blue-grey of the same
  lightness, and the device pictures in dark mode are tuned to it. The light theme is unchanged.
- The button that opens a device's channels is now named in the UI language for screen readers ("Zeile aufklappen").

### Fixed

- **The close button of a dialog is named in the UI language for screen readers** ("Schließen"); it was English in
  every language. The labels that come with the shared controls now follow the UI language, also when it is changed in
  the settings.

## [3.2.3] — 2026-10-16

### Changed

- **The backend stays registered with the interfaces when no page is open.** Until now a server install (the CCU addon,
  npm and Docker) dropped its event subscriptions after five minutes without an open page, and the next page that was
  opened registered again with every interface. On a CCU3 with many devices that registration kept `hmipserver` busy
  for several seconds each time. The registration now stays up, and is renewed only when an interface restarts. A time
  after which to drop the subscriptions can still be chosen in the settings dialog, on the addon's settings page or with
  `--idle-unsubscribe` / `HMM_IDLE_UNSUBSCRIBE`.

## [3.2.2] — 2026-10-15

### Fixed

- **A long firmware version is shown in full again.** 3.2.1 cut a version with nothing beside it - the radio module's
  `3.89.11.20260919` on BidCos-RF - to the width of the short versions next to install buttons.

## [3.2.1] — 2026-10-15

### Changed

- **"requested …" after an install click.** Until the interface reports the update, the firmware cell said
  _in progress_ ("läuft") - and kept saying it over the states that followed. It now says _requested …_
  ("angefordert …"), with a tooltip that a battery device starts on its next wake-up, and as soon as the interface
  reports a state (_installing_, _update pending_) the cell shows that.

### Fixed

- **The install button right after its version.** On BidCos-RF the button sat far right of the version, pushed there
  by the radio module's long version in another row, and the column was so narrow that it could be cut off. It now
  follows its version with a small gap, and the column is wide enough for both and not squeezed below that.
- **The other device of the same type keeps its install button.** After one HmIP device was installed, its twin could
  show _up to date_ and no button until the tab was visited again: the page stopped re-reading the device list the
  moment the install was over, and kept a passing state it had read in that moment. It now reads on for two minutes
  after an install ends.

## [3.2.0] — 2026-10-14

### Added

- **HmIP routers at a glance.** On HmIP-RF the Radio tab has a second view, _Routers_: every device that can route for
  others (a router module in its channel-0 settings), with a switch to turn routing on or off - asked first, since it
  changes how the network routes -, its receive levels against the access point, a button to its routing table and
  "n of m route" on top. In the device table a device whose router module is on carries a router badge in its TYPE
  cell.
- **The HmIP network as one graph.** The Routers view can show a graph that merges the routing tables of every router
  that routes: the access point in the middle, the routers, and the devices each one serves, with the receive level
  the router reported on each measured link. A device no table lists hangs on the access point on a dotted "assumed"
  line, so the picture never claims more than the tables say. A routing table is read from the router over the air,
  so nothing is read until _Read routing tables_ is clicked - one router after the other, never on a timer - and the
  result is kept with the time it was read. A table of the routes sits beside the graph.

### Changed

- **The firmware column in plain words.** Instead of hmipserver's states it says _queued for transfer_,
  _transferring_ (the background transfer takes 8 to 42 hours per device; the tooltip says so, and that the install
  button appears once it is through), _installing_ and _up to date_. An access point whose new firmware is ready offers
  the install button too.

### Fixed

- **The routing table of an HmIP router opens again.** The app asked for its description the wrong way, and real
  routers refused it.
- **No device list every 10 s while an HmIP firmware is pending.** While any device was transferring a firmware in the
  background - hours, days for a sleeping battery device - or waited for its install, the Devices page re-read the
  whole device list every 10 s. It now does so every 10 s only during an install, every 60 s during the background
  transfer, and not at all while a firmware just waits to be installed.

## [3.1.5] — 2026-10-14

### Changed

- **Service messages in the device table as badges.** The marks in the Msgs column were text characters of different
  widths that never lined up, and some looked alike. Every message is now a round badge of one size with an icon of its
  own, the icons and colours of openccu-lite's status page: _communication disturbed_ (UNREACH) is a filled red badge,
  _communication was disturbed_ (STICKY_UNREACH) an outlined grey one; low battery orange; configuration and update
  pending blue; a fault, sabotage and a fault report each red with an icon of their own. The tooltip names the message
  in German or English, then the datapoint and the channel.
- **The firmware column lines up.** The version now has a slot of its own in figures of equal width, so the "up to
  date" label and the update button start at the same place in every row. hmipserver's update states are translated.

### Fixed

- **openccu-lite: a heating group's device has a name.** A VirtualDevices group device that has no name in the
  system's store - and its channels - now shows the name the CCU gives it, `<group name> INT0000001`, and follows a
  rename in the Groups tab at once. As on the CCU, it stays an ordinary device name: one set in the device table wins
  and does not rename the group.

## [3.1.4] — 2026-10-09

### Fixed

- **macOS 15 and later: the app gets onto the local network again.** Since macOS 15 an app needs the user's permission
  for the local network. 3.1.x never got the question: its program file carried the same build ID as every other app
  on the same Electron version, so macOS took it for one of them, and every connection to the CCU failed with
  `EHOSTUNREACH` or a timeout. The app and its helpers now have IDs of their own, and the app says what it needs the
  network for, so macOS asks on the first connection: choose _Allow_. If the question was missed, or the app still
  cannot reach the CCU, the app now names the place to switch it on: _System Settings → Privacy & Security → Local
  Network_, switch on Homematic Manager, then quit it and start it again. As long as the macOS builds are not signed,
  macOS may ask again after an update. (#169, @esbol42)

## [3.1.3] — 2026-10-03

### Fixed

- **No more subscribing again every few seconds to a slow VirtualDevices.** Where the group process behind VirtualDevices
  took long to answer the subscription - seen on openccu-lite while it ran without HmIP-RF - the app sent the next one
  before the first was through, every 10 s for as long as it ran, and kept the process busy with them. There is now
  never more than one subscription per interface on its way, and one that does not come back in time is repeated after
  15 s, then 30 s, 60 s and so on up to 5 minutes, instead of every 3 s.
- **Umlauts in the easy mode's labels.** Some link profiles showed their German labels, names and descriptions with the
  CCU's escapes instead of the letters - "Herunterfahrverz%F6gerungszeit" for "Herunterfahrverzögerungszeit",
  "%DCberschreiten" for "Überschreiten", "T%FCr" for "Tür" - in the blind, shutter, dimmer, light, switch, door lock and
  threshold profiles among others. The device data now carries the letters, and a test keeps every shipped string
  free of such escapes.

## [3.1.2] — 2026-10-03

### Changed

- **An icon for openccu-lite.** The addon manifest declares the app's icon (`www/icon.png`), so openccu-lite shows it
  in its addon menu, tab bar, Services rows, Addons page and catalogue instead of the addon's initial. The application
  is the same as in 3.1.1.

## [3.1.1] — 2026-10-02

### Changed

- **Catalogue description updated.** The addon catalogue of openccu-lite describes the Homematic Manager as "Pair and
  configure devices, manage direct links." (German: "Geräte anlernen und konfigurieren, Direktverknüpfungen
  verwalten."). Only the addon's `openccu-lite.json` changed; the application is the same as in 3.1.0.

## [3.1.0] — 2026-10-02

### Added

- **A double click on a Rooms or Functions cell opens its dialog.** In the device list, a double click on the Rooms cell
  of a device or a channel opens "Assign to room" for that row, one on the Functions cell "Assign to function" - the
  dialogs the toolbar buttons and the row's menu open, here for the row under the pointer alone. Nothing happens while
  the store takes no writes, as with the menu entries.

### Changed

- **One dialog for the name, the rooms and the functions.** "Assign to room" and "Assign to function" open the same
  dialog now: rooms on the left, functions on the right - a channel filed into a room usually wants a function too - and,
  for a single row, its name above them, with a device's "Overwrite channel names" as in Rename. One Apply saves all
  three and sends only what changed; the side that was asked for - the toolbar button, the menu entry, the double click
  on the cell - has the focus. On a phone the halves stack, rooms above functions.

## [3.0.1] — 2026-10-01

### Fixed

- **The link editor writes the sender's parameters.** A change in the sender section alone - AES (`EXPECT_AES`), burst
  (`PEER_NEEDS_BURST`) or any other parameter of the sender's side of the link - was missing from the preview, which said
  "nothing has changed" and offered no write, so it never reached the device. The preview now lists both ends, each
  parameter marked with its end and one `putParamset` line per end that has something to write; writing sends only
  those, reads each written end back, and the pending-changes set gets the same calls.
- **The write preview is big enough to read.** It opens as wide as the link editor and at least tall enough for ten
  parameter rows, so a `putParamset` call with one or two parameters stays on one line and a longer list does not
  start as a strip; on a phone it takes the screen, and a call that is wider scrolls sideways in its own line instead
  of breaking inside an address.
- **Links within one device are no longer marked as defective.** A switch actuator's own button linked to its relay, or
  a dimmer's channel linked to its virtual channels, carried the red mark in the Links list and counted in the toolbar's
  "defective" number, although the links work: the interface process reports every such link as broken on the sender
  side. The mark now stays on links to or from a peer that is not a device of the interface (`@1A2B3C:14`) and on links
  between two devices whose flags say one side was not written.

### Removed

- **The 2.7.1 sources are no longer in the repository.** `legacy/` held them as the reference for the rebuild; the
  reference is the tag [`2.7.1`](https://github.com/hobbyquaker/homematic-manager/tree/2.7.1) now. The 2.7.1 easy-mode
  data the metadata converter still reads stays under `data/easymodes-2.7.1/`. Nothing changes in the application.

## [3.0.0] — 2026-09-30

**The first stable release of the rebuild.** 3.0 is a new Homematic Manager on current Electron, Svelte 5, a tested
TypeScript core and a Node backend, with the tabs, grids, dialogs and workflows of 2.7.1. The betas since 2026-09-06 went
into it; what changed for a 2.x user is in [docs/migration-from-2.x.md](docs/migration-from-2.x.md),
and every beta's section below says what it changed.

Thanks to @Herbert-Testmann, @Baxxy13, @EdyWenz, @ChrWi and @FraatTailscale for the reports and ideas of the beta, to
@pvizeli, @litti, @finerider, @thoduh, @soosp, @poidi, @oradke, @maxxiger, @maxbec, @MarkSau, @jp112sdl, @janwidmer,
@Hypnos3, @hoedlmoser, @github6043, @Flole998, @envas, @djiwondee, @corbolais and @banolka, whose 2.x issues 3.0
closes, and to @mbronk and @ngehrsitz, whose pull requests (#130, #138) are in it in spirit.

### What 3.0 is, compared with 2.7.1

- **Four ways to run it, one backend and one configuration**: the desktop app for Windows, macOS and Linux (the
  AppImage updates itself, the others offer the new installer), the addon for the CCU3, the ELV-Charly, OpenCCU and
  openccu-lite, the npm package as a server with `--install` for an LXC or any Linux host, and a multi-arch Docker
  image. Moving between them is a copy of `config.json`.
- **Writes that cannot break a device**: the paramset editor sends only changed, validated parameters, shows the exact
  `putParamset` first and reads the result back; applying to several channels is limited to channels with an identical
  description (#98). `CONFIG_PENDING` is explained and repaired.
- **ReGa is optional**: with or without the logic layer, on a CCU, on openccu-lite and on bare interface
  processes. Rooms and functions come from ReGa, from openccu-lite's metadata store or from the app's own profile.
- **openccu-lite**: the addon is the system's device frontend and edits its names, rooms and functions; from off the
  system the app talks lite-rpc with an API token it can pair for itself, and shows values and their age on the
  system's clock.
- **Links** with the WebUI's easy modes for BidCos and HmIP receivers, profile templates, one name and description per
  pair, and several links changed and written with one Apply; **pairing** of BidCos (with a foreign key), BidCos-Wired
  and HmIP (SGTIN and key, QR scanner); **firmware updates**; the **radio** view with HmIP's matrix and the best
  receiver for every BidCos device (#69); **service messages** of all interfaces, acknowledged, suppressed and dated as
  the WebUI does.
- **German and English**, light and dark, the grids' columns adjustable, the RPC console with a generated form for 51
  methods.
- **A supply chain that can be checked**: every installer, package and image carries an SBOM and signed build
  provenance.

### Known issues

- The Windows installers are not code-signed (#68) and the macOS app is not notarised: both show their system's
  warning at the first start, and on those two the app opens the new installer in the browser instead of updating
  itself.

### Since 3.0.0-beta.33

#### Added

- **Since when, on the openccu-lite system's clock.** From off an openccu-lite system (lite-rpc with an API token), a
  VALUES dialog now says _since …_ beside a value - the last change the system's state store keeps, the last report in
  the tooltip - and greys a value the system restored from its own file that no device has reported since it
  started. The service-message list dates a message by the last change of its datapoint on the system, so a restart
  of the app no longer resets it, and the tooltip of _Since_ names the clock: the system's, the CCU's _Erste Meldung_
  or the app's own. Nothing changes on a CCU or for the addon on the system.

#### Changed

- **An interface that is not up yet is found within 3 seconds, and a missing one is checked quietly.** For the first
  90 seconds after the start - or after an interface went away - its port is tried every 3 seconds, then every 15
  seconds for as long as it is missing: a plain TCP connect first, and the `init` only once the port answers. When
  one interface appears, every missing one is tried at once, since rfd and hmipserver come up close together. With
  the addon started early on a Raspberry Pi 4, hmipserver answers about 50-55 seconds after the start. This replaces
  the steps of 1, 2, 4, 8 seconds, then every 2 seconds for two minutes, then a back-off of up to five minutes. The
  log says once how long after the start an interface was found. BidCos-Wired on a CCU
  without a wired gateway costs one refused connection every 15 seconds and no log line.

#### Fixed

- **The easy view's presets read as the CCU's do.** A Keymatic's _Lock automatically_ offered "after" six times and
  _inactive_: the entries of the WebUI's option sets are a label and a text (`${after} 1min`), and only the label was
  kept. Every option set now comes from the WebUI's own `options.tcl` and is rendered from the string table in the
  current language - "nach 1min" … "nach 1h", "Inaktiv". The time bases no longer list DELAY's values, a switch
  actuator's current-detection behaviour names its three choices apart, and the dimmer step widths of the
  universal-light forms get their preset lists.

## [3.0.0-beta.33] — 2026-09-30

### Added

- **An openccu-lite system is reached without callbacks from off the system.** A desktop, server or Docker install
  pointed at an openccu-lite system with an API token now talks to the system's lite-rpc through occulite-client:
  every request over the system's web port, the events from a stream the app opens itself - resumed after a break,
  re-read after a restart of the system. No callback servers, no callback address, nothing to open in a firewall or
  to publish from a container; the interface popup says _lite-rpc_ and the system's address. The settings dialog gets
  _Test connection_ (what is at the address: an openccu-lite system and what the token is worth there, a CCU, nothing
  and why, or a certificate to trust first) and _Pair with the system_: a six-digit code shown here and on the
  system's Status page, one click by an administrator there, and the token is in the profile with the system's
  certificate trusted. What a token may call is decided per call - a refused method names the missing scope and
  never counts as a lost connection. The addon on the system itself keeps its loopback callbacks, a profile without
  a token connects the CCU way, and nothing changes for a CCU or OpenCCU.

### Changed

- **The link editor opens with the sender's parameters visible.** The sender's section of a direct link (a weather
  station's storm thresholds, say) was collapsed behind a `+` until clicked; it is open now whenever the sender has
  link parameters, and the `−`/`+` still closes it for the link on screen. A sender without link parameters keeps its
  collapsed empty header.
- **The Create link dialog is as big as its content.** It took nearly the whole window, most of it empty below the
  four rows, and its name and description fields were as narrow as the channel buttons. It is 720 pixels wide at
  most now, as high as its rows, grows downwards while a channel list is open (the button you clicked stays where it
  was) and scrolls inside past the window; name and description take the rest of their row, and the role hints wrap
  under their button on a narrow screen.

### Fixed

- **A link time with a special value can be edited again.** In the easy view of a link, times the profile starts at a
  given value - a blind's _Duration for status "Up"_ at "unlimited", its up-delay at 0, a KeyMatic's _Lock
  automatically_ - were shown as a greyed-out number with a greyed-out select beside it. The WebUI draws them as
  editable choices, and so does the app now: the presets of the CCU (_continuously_ / _unendlich_, _none_ / _keine_,
  and the time steps) with _Enter value_ for anything else.
- **A special value reads as the CCU names it, and alone.** In the expert view, a parameter on a special value showed
  its raw id (`NOT_USED`) next to a disabled number and its range. The special is named now ("Unused" / "Nicht
  benutzt"), the number and range are hidden while it is chosen, and the select's first option - an unlabelled `—`
  that set the value to the minimum - reads _Enter value_ / _Wert eingeben_: it opens the number, prefilled with the
  default and focused, and nothing is written until you type.

## [3.0.0-beta.32] — 2026-09-29

### Changed

- **The interface processes get their answer before the app's windows get the news.** An event or a `newDevices`
  from rfd or hmipserver used to be sent on to every open browser tab (or window of the desktop app) before the
  callback was answered, so a busy tab made the interface process wait - and hmipserver logs a stack trace every
  second for a listener that keeps it waiting. The answer goes out first now, and the tabs get the events right after,
  in the same order. A test drives both callback servers with a burst of 500 events and a `newDevices` of 100 devices
  while twenty tabs are connected, one of which never reads: the answers take a few milliseconds, and each tab still
  sees an event its own request caused before the answer to that request.
- **Names, rooms and heating groups on openccu-lite go through occulite-client.** The app talked to an openccu-lite
  system's metadata and system APIs with a client of its own - its own HTTP requests, its own reader of the change
  stream, its own certificate check. It now uses [occulite-client](https://www.npmjs.com/package/occulite-client),
  openccu-lite's package for every program that talks to such a system, and about a thousand lines of duplicated code
  are gone. Nothing changes in what you see: the store is detected, read, followed and written as before, a
  certificate or CA you trusted stays trusted, and the addon still reads with its local token and writes as the person
  looking at the page. occulite-client is a new dependency of the npm package, the desktop app and the addon; it has no
  dependencies of its own.

### Fixed

- **An addon update stops only the old backend.** The installer's update script took every process whose command
  line named the addon's `app/` directory for the backend and stopped it - an ssh session that ran the install with a
  version check in its command line, a `tail -f` of a file in there, an editor. It now stops a process only when it is
  a node running the addon's app.

## [3.0.0-beta.31] — 2026-09-29

### Fixed

- **A direct link's easy mode shows the profile the WebUI shows.** The profile of a link was recognised by the
  parameters a profile fixes alone, and the one with the most of them won; the WebUI checks every parameter a profile
  names, lists and ranges too. An HmIP toggle link ("Schalter ein / aus") was therefore shown as "Switch - on", with
  its permanent on time as "Enter value": the two profiles differ only in the jump table, and "Switch - on" fixes more
  parameters. The profile the CCU's hint names is taken only while the link's values still fit it.

## [3.0.0-beta.30] — 2026-09-29

### Changed

- **On openccu-lite the addon's hand-over into the app is for administrators too.** `settings.cgi` without
  `?cmd=config` - the page that hands out the addon's token cookie - now wants a session the system names as an
  administrator, like the settings page and the service control since beta.18; any other session gets the same
  "Nur für Administratoren / Administrators only" page and no cookie. The app's own entry in the addon menu is not
  affected. On a CCU and OpenCCU nothing changes.
- **The addon recognises openccu-lite by its `LITE=` line or by occulited.** It used to look only for `VARIANT=lite`
  in `/VERSION`. Now a `LITE=` line there, or openccu-lite's system service, is what counts - the rule every addon for
  openccu-lite follows. Today's images carry both lines, so nothing changes on them; an image or system with only one
  of the two markers no longer puts the addon on the CCU path (log file instead of the journal, the CCU's login).
- **Install with a plain `npm install -g homematic-manager`.** The README of the npm package and the install and
  migration guides still said `@next`; every 3.0 version is published as `latest`, and a release no longer sets the
  `next` tag.

## [3.0.0-beta.29] — 2026-09-28

### Fixed

- **The Devices column of the rooms and functions pages counts on a CCU too.** It counted devices that are members
  of a room or function as a whole - which a CCU never has, the WebUI assigns channels only - so on a CCU it was blank
  on every row. It now counts the distinct devices among the members: a device that is a member itself, or one with
  at least one member channel (#167, @Herbert-Testmann).

## [3.0.0-beta.28] — 2026-09-28

### Changed

- **The parameter rows of the paramset and link dialogs are a table.** The range, the default and the read-only mark
  used to trail each row as free text at whatever width the row needed, the controls were as wide as their content,
  and a `setValue` button sat wherever the control ended. Now the list is one grid: the `setValue` buttons, the
  read-only marks, the ranges and the defaults each have a column of their own and line up down the whole dialog, a
  dropdown or a number field is the same width on every row, and read-only is a small `ro` pill with the word in its
  tooltip. On a narrow screen the rows still wrap instead of being cut off.

### Fixed

- **A link's parameters have their names, not their identifiers twice.** The CCU's string tables label a link
  parameter by the name behind the key press - `ON_TIME`, not `SHORT_ON_TIME` - so the raw rows of the link dialog
  (and the parameters of an easy mode opened for "enter value") showed the identifier as the label and once more as
  the identifier. They now find the label, the help and the value names behind the `SHORT_` or `LONG_` prefix, as
  2.7.1 did for the help texts; a parameter nobody translated shows its name once.

## [3.0.0-beta.27] — 2026-09-28

### Added

- **Pairing a BidCos device that holds another system's security key.** Such a device asks to join, rfd refuses it for
  the key it cannot verify and tells nobody - the CCU WebUI polls for it and asks for the key. The pairing dialog now does
  the same: while a BidCos install mode runs it asks rfd every five seconds for a refused device (and once after a failed
  _Add by serial number_), stops the install mode, names the device and asks for the security key of the system it was
  paired to; _Set the key and try again_ sends it as the temporary key and starts the same pairing again. The
  _Temporary key_ field stays for those who know the key up front, with a line saying what it is for. A key that was
  sent is cleared again once the device has joined or the window is over, so a mistyped one does not linger for the
  next pairing. The hint at the end of an empty BidCos install mode names the key case instead of a factory reset, which
  does not remove the key.

## [3.0.0-beta.26] — 2026-09-27

### Fixed

- **Service messages that only the CCU still lists are shown.** The list came from the interface process
  (`getServiceMessages`), the WebUI's from ReGa's pending alarms - and an alarm stays pending until it is acknowledged,
  whatever rfd reports meanwhile (it forgets a `STICKY_UNREACH` at a restart, ReGa does not). On a CCU with ReGa such a
  message is now a row of its own, with the CCU's value and first report and a tooltip saying that only the CCU lists
  it; acknowledging it clears the alarm, so it leaves the WebUI too, and _acknowledge the existing ones as well_ takes
  these rows along (#150, @Herbert-Testmann).

## [3.0.0-beta.25] — 2026-09-27

### Changed

- **A blind channel's MASTER dialog follows the channel's operating mode, as the WebUI does.** The WebUI draws the form of
  a blind actuator channel (HmIPW-DRBL4, HmIP-DRBLI4, HmIP-BBL, HmIP-FBL, …) by the channel's `channelMode`: set to
  shutter, it has the plain link rule and no slat rule or slat running time. The dialog reads that setting when it opens
  and draws the same form; where it was never set, it takes the WebUI's default (shutter where the channel has
  `CHANNEL_OPERATION_MODE`, blind otherwise). The other forms the WebUI chooses by device or channel follow it as well:
  the HmIP-DLP's tilt sensor, the HmIP-ESI and HmIP-ESI-IND channels, and the sabotage contact of an HmIP-ASIR, which
  has no form there. The mode itself is still set in the WebUI (#168, @EdyWenz).

## [3.0.0-beta.24] — 2026-09-26

### Fixed

- **The MASTER dialog of a blind channel opens again.** On an HmIPW-DRBL4 (and the other HmIP blind actuators, the
  HmIP-SAM/STV tilt sensors, the HmIP-ESI meters and channel 1 of the HmIP-WTH) the MASTER button of a channel ended in
  _page devices: each_key_duplicate_ instead of the dialog. The CCU's form of such a channel takes one of several
  branches by the device's mode or type; the form the Homematic Manager carries was the union of them and listed the
  same parameter two or three times. A parameter is drawn once now, from its first branch (#168, @EdyWenz).

## [3.0.0-beta.23] — 2026-09-26

### New

- **The CCU package tells openccu-lite what the addon needs.** It carries `openccu-lite.json` at its root, which
  openccu-lite reads at the install and applies: the addon runs as its own user with its profile directory
  `/usr/local/hmm`, it keeps a process running, it talks to BidCos-RF and HmIP-RF, and it starts early at boot,
  before the interface processes, and waits for them quietly. The system's Addons page shows it as declared and
  confined, and no longer depends on the catalogue for that. A CCU3 and OpenCCU ignore the file.
- **The CCU's MASTER forms for BidCos devices and device-specific HmIP forms.** The MASTER dialog showed the CCU's
  form only by channel type (HmIP). The WebUI picks a form by the paramset id the interface reports first; so does
  the dialog now (`getParamsetId`, asked once per channel), which adds the BidCos channel and device forms (thermostats
  HM-CC-TC and HM-CC-RT-DN, the heating group, the power meters and condition channels, motion detectors, the
  dual-white controllers, …) and the HmIP device-specific ones (floor heating controllers, eTRV, the WGD displays,
  switch actuators with power metering, …). A BidCos switch, dimmer, blind or dual-white channel has an _Internal
  key…_ button there: the channel's own button, as a link profile of the channel with itself, in the link dialog -
  what the WebUI shows on the same page. Forms that are the WebUI's own JavaScript keep the full parameter list, and
  an interface without `getParamsetId` keeps the channel type's form.
- **Inside openccu-lite's menu the header has no user, logout and theme buttons of its own.** Where the addon page
  is shown in the system's own frame, the system offers all three already; the Homematic Manager follows the system's
  light or dark theme there instead. Opened on its own - in a tab of its own, on a CCU, as the desktop app - it keeps
  every button.
- **_Since_ is the CCU's own first report where there is one.** On a CCU or OpenCCU the service messages tab reads
  the CCU's pending messages from ReGa (the WebUI's _Erste Meldung_) with every refresh and shows that time; the cell's
  tooltip says whether the time is the CCU's or when the Homematic Manager first saw the message. Without ReGa - on
  openccu-lite, or with ReGa switched off - it is the Homematic Manager's own time, as before (#150, @Herbert-Testmann).

### Fixed

- **HmIP pairing with SGTIN and key takes the real QR code and the printed key.** The pairing dialog expected a code
  format no HomematicIP device has, so every scan of a sticker's QR code was refused as _not a HomematicIP device code_,
  and the key as the sticker prints it (26 characters, `XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX`) kept _Start_ disabled. The
  dialog now reads the QR code (`EQ01SG…DLK…`, as 2.x did) and takes the printed key with or without dashes, as well as
  the 32 hex digits of the QR code. The SGTIN's first digits are not checked: devices sold under another brand start
  with another company prefix.
- **A key pressed right after a dialog closed reaches the grid.** A dialog handed the focus back to the row it was
  opened from while it was still modal, so the browser dropped it and put it back a moment later on its own; an F2
  (rename) or an arrow key pressed in that moment went nowhere. The dialog now closes first and then focuses the row.
- **Home, End and the arrow keys work in a column filter.** The grid took them for its row focus: Home and End jumped
  to the first and last row instead of moving the cursor in the field, and Up and Down moved the selection. They now
  stay with the field; from the grid itself they move the rows as before.
- **Switching the interface in the address bar, or with back and forward, loads it.** Only the interface picker loaded
  the devices, links and messages of the interface it switched to; a changed URL switched the header and left the
  Devices tab at _Loading_ until something else loaded that interface. The same held for _Open in console_ on an RPC
  log entry of another interface.
- **No more "rename … .tmp: ENOENT" warnings when rooms are assigned quickly.** Two saves of the metadata cache (or
  of the profile's own store) that overlapped shared one temporary file, and the second one failed; the saves of a
  file now wait for each other, and the last one is what stays on disk.
- **VirtualDevices on a CCU or OpenCCU lists its devices again, and the interface process no longer runs out of
  files.** Since Node 19 every XML-RPC call went out on a kept-alive connection. The CCU's Java interface process
  closes its connection after each answer without saying so, so the call after `init` - the device list - failed with
  _socket hang up_ every time. The other way round, it asked our callback server for keep-alive and never closed its
  own side when we did: each subscription left it one dead socket, until a lab OpenCCU's process held 4063 of them and
  stopped answering. Calls now use a connection each, and the callback server answers with `Connection: close`, as the
  2.x releases effectively did.
- **Saving the settings no longer waits half a minute for a ReGa that does not answer.** A connect waited for ReGa's
  names before it returned; a CCU whose ReGa port swallows the requests (a firewall, a filtered network) held the
  settings dialog's save for the full 30 s script timeout. It now waits at most 3 s; the names still arrive whenever
  ReGa answers, and a new save or quitting does not wait for them either.
- **The link profile dropdown behaves like the CCU's WebUI.** Choosing another profile kept every value it allowed
  from the previous one - switching a dimmer link from _on/brighter_ to _off/darker_ kept the on-level of 100 %;
  now a profile the link does not follow starts from its own presets, and the profile it does follow shows the
  link's stored values, as the WebUI's forms do. The parameters a profile names but the device's firmware lacks (the
  optical-signal ones of an HmIP-PDT) are one line now instead of a warning each, and they no longer keep a link
  from being recognised as following its profile.
- **The parameter rows fit a phone.** In the paramset and link dialogs on a narrow screen (412 px) a row was wider
  than the dialog and its range and default were cut off at the edge; the value and then the range now move under the
  parameter's name.
- **Names given at pairing reach the CCU.** A device that has just been paired sits in the CCU's inbox and has no ReGa
  object yet, so the names typed in the pairing dialog stayed in this application and were replaced by the CCU's at the
  next reconnect. They now wait, the dialog says so, and they are written to ReGa as soon as the inbox is confirmed
  here (the button, or the automatic confirmation). The `:0` channel is no longer renamed twice in the same script.
- **An acknowledged sticky message leaves the CCU's own list too.** Acknowledging a _STICKY_UNREACH_ (by hand, or
  automatically, the existing ones included) cleared the datapoint and the Homematic Manager's list, but the CCU's
  WebUI kept showing the message: the ReGa half of the acknowledgement addressed the datapoint instead of its alarm,
  and did nothing. It now finds the alarm the way the WebUI does and receipts it (#166, @Herbert-Testmann).
- **The addon's settings page and `service.cgi` change nothing on a plain link.** Switching the login mode, the log
  location or the idle time, and starting, stopping or restarting the service, were `GET` links - a crafted link
  opened by an administrator who was signed in could make them. They are buttons that `POST` now, and a `GET` only
  shows the page (the settings page says that nothing was changed; `service.cgi` answers _405_).

## [3.0.0-beta.22] — 2026-09-23

### New

- **Smoke groups in the device list.** Which smoke detectors alarm together is now shown and changed where the
  detectors are: each group is a row of the device list that expands to its detectors, a _Smoke group_ column on
  every detector names its group, and the members are added and removed from the group's row (the pencil in that
  column, or _Members…_ in its context menu). On BidCos these are the teams rfd lists as pseudo devices
  (`HM-Sec-SD-Team`, `HM-Sec-SD-2-Team`, address `*` plus a detector's serial) - their rows were there before, but
  expanded to their own two channels instead of their members; a member moves with `setTeam`, and leaving a team is
  `setTeam` with an empty team, which puts the detector back into a team of its own. On HmIP the groups are the eight
  MASTER parameters `GROUP_1` … `GROUP_8` of the smoke channel of an HmIP-SWSD - what the WebUI shows as checkboxes
  in the channel settings - and there is no group object anywhere: the rows `*GROUP_n` are synthesised from the
  detectors' values (one `getParamset MASTER` per smoke channel), a group exists while a detector is in it, and _New
  smoke group_ in the toolbar takes the lowest free number. A change is one MASTER write per detector carrying exactly
  the one `GROUP_n` that changed, validated against the channel's description as every paramset write is; a detector
  of the older channel type, which has no `GROUP_n`, is listed in the dialog and cannot be ticked. Those writes go
  to battery devices and stay _configuration pending_ until the detector wakes up or is pressed; the group row's
  Msgs column shows its members' marks, and the row shows what the interface reports, not what was sent. Both sides
  are plain XML-RPC to the interface processes, so they work on a CCU and on openccu-lite alike (#97, @pvizeli).
- **Heating groups on openccu-lite.** The `VirtualDevices` interface has a Groups tab there: the heating groups
  (the group devices `INT000000N` - BidCos `HM-CC-VG-1` and the HmIP heating groups) are listed with their type,
  their virtual device and their members, and a group is created, renamed, given or relieved of members and deleted
  in the Homematic Manager - what the CCU's WebUI offers under _Settings → Groups_ and nothing else ever could,
  because the group process has no RPC for any of it. The tab goes through the system's own HTTP API for the
  groups (`/api/system/v1/groups`), with the login the application already has for the system's metadata store
  (the session on the system, the API token off it), and it exists only where that API answers; on a CCU there is
  no such API and no tab, and the CCU JSON-API stays out. After a change the members whose configuration is
  still pending are named beside the count, as the WebUI's popup named them. Only an administrator changes groups
  on the system; the buttons say so. The tab reads the system's API and not the group process, so it works from
  the desktop as well - even while the `VirtualDevices` interface itself shows as not connected there.
- **The pairing dialog offers only the HmIP modes the system can do.** An openccu-lite system whose key mode is
  _local_ never asks eQ-3's key server, so _With SGTIN only (key server)_ cannot work there: the dialog leaves it
  out (a choice already made falls back to _With SGTIN and key_), and _Any device (no SGTIN)_ says that it pairs
  only a device whose key is stored on the system, with the number of stored keys. The system says so in the same
  answer the application already reads to detect it (`GET /api/meta/v1/version`, its `hmip` object), asked afresh
  each time the dialog opens; a CCU, an older system and a system that does not answer keep all three modes, and
  no key ever leaves the system. _With SGTIN and key_ is never touched.
- **The _Suppress_ button on the HmIP service messages says what it does.** Its tooltip - on pointer and keyboard
  focus, and as the button's accessible description - names the message and the call: the CCU stops reporting that
  service message for this channel (`suppressServiceMessages`; the interface reports a value that raises no message),
  the device's other messages are not affected, and _Unsuppress_ undoes it. (#164, @Herbert-Testmann)

### Changed

- **An interface that is not up yet at the start is waited for, not given up on.** In the first two minutes after the
  start, an interface whose port refuses or does not answer is tried again after 1, 2, 4 and 8 seconds and then every
  2 seconds, instead of on the 15-second watchdog with a back-off of up to five minutes. It shows as _waiting_, says
  so in one line of the log (the retries are at debug level), and connects as soon as its process answers. This is
  what lets the addon start before the interface processes on openccu-lite: measured there, HmIP-RF used to be asked
  again only 17 seconds after hmipserver answered, and now connects before the addon would otherwise even have started. After the two minutes, an interface that still refuses is _not present_
  as before - BidCos-Wired on a CCU without a wired gateway.
- **Naming a newly paired device names its channels too.** The _New_ section of the pairing dialog has the rename
  dialog's _Overwrite channel names_ box, and in both dialogs it is ticked whenever they open: a device's name
  becomes `<name>:<index>` on each of its channels. The maintenance channel `:0` is always `<name>:0` and is never
  renamed on its own. The channels a device has are read when _Apply_ is pressed; one whose channels have not
  arrived yet gets its name and `:0`.
- **The MASTER paramset dialog has one scrollbar.** The parameter list was a box with a scroller of its own under
  the options, so the expert view of a long channel scrolled inside the dialog; now the dialog's content scrolls as
  a whole, the option row stays at its top and the buttons at its bottom. The expert view shows only the raw
  values: the CCU's form and the device editors (duration pairs, week profile, ...) are gone there, the marks of the
  easy-mode parameters stay. _Show the raw parameters as well_ still shows the raw rows beside the editors.
- **openccu-lite: the addon no longer writes lighttpd's configuration directory.** Its proxy rule is rendered into
  the addon's own directory (`etc/lighttpd.conf`), and the system makes its own checked copy of it for lighttpd; a
  port changed in `etc/hmm.env` reaches the rule with a restart of the addon. On a CCU and OpenCCU nothing changes.

### Fixed

- **The addon lets go of the interfaces also when nobody opened it after its start, and the time is a setting.**
  With no browser connected for five minutes, the addon (and the npm and Docker installs) drops its event
  subscriptions - but the five minutes only started when the last browser disconnected, so an addon nobody opened
  after a restart of the system stayed subscribed for good. The time now also runs from the start. It is a setting
  now: _Unsubscribe when idle_ in the settings dialog of the addon, npm and Docker installs (the default of five
  minutes, 15 or 30 minutes, 1 or 4 hours, or _never_), and on the addon's own settings page as well, which writes
  `HMM_IDLE_UNSUBSCRIBE` into `etc/hmm.env` and then wins over the dialog; a time given at start
  (`--idle-unsubscribe`, `HMM_IDLE_UNSUBSCRIBE`) is shown read-only in the dialog. The desktop app never drops its
  subscriptions and offers no such setting.
- **An openccu-lite system given by its IP address is found again, and a certificate it is not trusted with is
  shown.** The system answers `http://` with a redirect to `https://`, and its certificate is usually one of a LAN
  CA the computer does not know; the Homematic Manager then took it for a CCU, asked ReGa for names and kept the
  rooms in its own profile. It now follows the redirect and talks to the system over `https://` from then on (the
  metadata store, the heating groups, the pairing modes). A certificate it cannot check is shown in the settings
  under _Names and rooms_ - who it is for, who issued it, until when, its fingerprint and the error - with _Trust
  this certificate_ (holds under any name, an IP address included, until the certificate is renewed) and _Trust the
  CA_ (covers renewals too, but the name has to fit the certificate); the store's tooltip says it as well. Nothing
  is sent to a system whose certificate did not pass, not even the request.
- **VirtualDevices without virtual groups is no longer subscribed again every 75 seconds.** The group process answers
  no ping, so it is watched by its events alone - and on a system without heating groups it has nothing to send, so
  its 60 s timeout ran out over and over and the Homematic Manager sent it a new `init` about every 75 s. While it
  lists no device its silence is not counted any more; once it lists one (a group was created) it is judged by its
  events as before.
- **An interface that is not there stays quiet when a browser connects again.** The addon drops its subscriptions
  when no browser has been connected for five minutes, and subscribes again when one connects. Each time, an
  interface that does not exist on the system - BidCos-Wired without a wired gateway - was waited for again for two
  minutes, tried every 2 s, and then reported as not present once more. It now goes straight back to the slow
  retry it had before, without a new message.
- **No re-subscription of every interface when the date jumps at boot.** A system without a real-time clock - a
  Raspberry Pi - starts with an old date, and the time server moves it months forward a few seconds later. The
  watchdog measured the silence of an interface on the date, so every interface looked silent for months at once
  and was subscribed again. Silence and waiting times are now measured on a clock that only moves forward.
- **HomematicIP events come back by themselves after hmipserver restarts.** A restarted hmipserver reads its list of
  subscribers back, but sends them nothing until they subscribe again - and the Homematic Manager kept showing
  HmIP-RF as connected and received no events for up to ten minutes, until its watchdog gave up on the silence. It
  now pings HmIP-RF after 30 s without an event, and at once when hmipserver announces its devices after a restart;
  when the answer (an event of its own) does not arrive within 10 s, the interface shows _Reconnecting_ and is
  subscribed again at once, and while hmipserver is still starting it is tried every few seconds as at the start of
  the app. An interface that never sent anything since it was subscribed - a callback address the CCU cannot reach -
  is not subscribed again over and over.
- **The addon no longer fails its start at boot for a backend that was alive.** On a fast openccu-lite system the
  service script's check right after the start - is the new process still there? - read the process's command line
  while it was still being exec'd (sh, then systemd-cat, then node) and found nothing of the addon in it; two such
  looks a few milliseconds apart said "exited right after the start", the unit failed, and the system stopped the
  backend before it had logged a line. A restart by hand always worked. The check now asks whether the process is
  alive and leaves the command line to the status and stop paths, where it tells a stale pidfile from a running
  addon; a real crash at start is still reported, now with what was found.
- **No ReGa calls on an openccu-lite system, and an unreachable ReGa says so once.** On a system without ReGaHSS the
  Homematic Manager asked ReGa for its names at every connect, after every pairing and every acknowledgement, and
  warned each time that it did not answer. It now asks the system itself first (its `/api/meta/v1/version`, the same
  question that finds its metadata store) and, where it is an openccu-lite, leaves ReGa alone: nothing is called,
  nothing is logged, _Use ReGa_ in the settings is greyed out with that reason, and the ReGa inbox - its button in
  the pairing dialog and its row in the settings - is not offered, as there is none. A CCU that only keeps its rooms
  on an openccu-lite keeps its ReGa. Everywhere, a ReGa that stops answering is reported once and stays quiet until
  it answers again, instead of repeating the same warning at every rename and acknowledgement.
- **No more warning from hmipserver at every connect.** The answer to hmipserver's `listDevices` left out the
  CCU's virtual remote control (`HmIP-RCV-1`) - a workaround for CCU3 firmware 3.43.15 from 2019. Without it,
  current hmipservers logged a `handleIDMigration` warning and sent all 52 descriptions of the virtual remote
  again with `newDevices` at every start of the Homematic Manager. It is listed again, like every other device.
- **The easy form's dropdowns show the CCU's words, not its internal keys.** A preset named by one of the WebUI's
  labels - the logic combination of a dimmer's virtual channel, say - showed the key ("stringtablelogicor") in the
  easy form and in the preset list next to a parameter, where the expert view already said "OR (höherer Pegel hat
  Priorität)".

## [3.0.0-beta.21] — 2026-09-19

### New

- **The link dialog's easy mode looks like the CCU's.** With a profile chosen and the expert view off, the dialog now
  shows only what the CCU's own easy mode shows for that profile, in its order: for "Dimmer - ein/heller" on an HmIP
  dimmer that is the ramp time, the on time, the on level and the minimum level for a short press, and the on time,
  the maximum level and the step for a long one - instead of all 84 parameters. A time is one selector with the CCU's
  presets ("500 ms", "dauerhaft", "Wert eingeben"), a level one with its option set ("100%", "Wert eingeben"); "Wert
  eingeben" opens the raw fields. What the profile sets by itself is still written, as the CCU does. With the expert
  view ticked every parameter is shown raw, and the ones the easy mode shows are marked. The forms were read out of
  the CCU's own easy mode files (OpenCCU 3.89.8) for about 2200 profiles; a profile without one keeps the full list,
  with a hint.
- **The MASTER dialog shows the CCU's form too.** A channel's or device's settings (MASTER) now show what the CCU's own
  settings page shows for that channel type - for an HmIP button: the channel on/off, the LED and sound confirmations,
  the double-click and long-press times, and the long-press timeout as one selector ("2 Minuten") - instead of every
  parameter of the paramset. A new **Expertenansicht** checkbox shows every parameter raw, the ones of the form marked.
  The forms were read out of the CCU for 63 HmIP channel types; BidCos channels and the rest keep the full list.

## [3.0.0-beta.20] — 2026-09-19

### Fixed

- **Device pictures on a box that does not serve them.** A box without the WebUI's pictures answered the request for
  one with a web page, which the app stored and showed as the picture, so every device had a broken image. A picture
  now only counts as one when it is one; a page already stored is thrown away and fetched again. And the pictures the
  app ships for exactly this case cover every device type now, HomematicIP included (278 pictures, 238 KiB, from the
  CCU's own thumbnails), where they used to cover the BidCos types only.
- **The link dialog shows the profile the link really follows.** Opening a second link with the same kinds of sender
  and receiver channel - two buttons of one remote to the same dimmer, say - showed the profile of the link opened
  before, because the profile was read off the values still on screen from that link. On HomematicIP, which stores no
  profile number with the link, choosing the profile the link actually had then changed nothing, and the preview had
  nothing to write. The profile is now read only from the values of the link that is open.

## [3.0.0-beta.19] — 2026-09-16

### New

- **A favicon.** The browser tab shows the Homematic Manager logo (16, 32 and 48 px, taken from the desktop app's
  icon). The login page stays without it: it loads nothing but itself.

### Fixed

- **With no callback address chosen, the CCU calls back on the address that reaches it.** Without a chosen address the
  app used to take the first address of the machine, and on a Mac with a VPN, a virtual-machine bridge, a second adapter
  or a link-local address listed first that was not one the CCU could reach: the interfaces showed as connected, no
  events arrived and the device list never loaded. The automatic address is now this machine's address in the CCU's
  network, otherwise the one the route to the CCU leaves from, otherwise the first one that is not link-local, and it is
  worked out again at every connect, so a new network or lease is followed. The settings dialog names it and why
  (_Automatic (192.168.1.20, in the CCU's network)_) and marks the addresses outside the CCU's network. A chosen address
  that is no address of this machine any more is replaced by the automatic one; it, and a chosen address outside the
  CCU's network, get a warning in the settings dialog and beside the interface picker, with a one-click **Use
  automatic**. The CCU addon and a callback address set at start or in a container are unchanged. (#162, #165,
  @Herbert-Testmann, @ChrWi)
- **The desktop app's "Download" in the update bar finds the file, and a failed update says so.** The in-app download
  never worked from any release on macOS, Windows or the AppImage: the update manifests named the files
  `Homematic-Manager-…`, the release carried them as `Homematic.Manager-…`, and the app asked GitHub for a file that
  did not exist. The bar then vanished without a word. The installers are now called `Homematic-Manager-…` everywhere
  (the x64 AppImage `Homematic-Manager-<version>-x86_64.AppImage`), the build checks every manifest entry against the
  files, and a failed check or download stays in the bar with its reason and a link to the releases. Installed
  Windows and AppImage copies of the earlier betas can take this version from the bar. **On macOS, download the dmg
  of this version from the release by hand:** the Mac build is not signed, macOS installs an update only into a
  signed app, and the earlier betas do not know the download link below yet. (#163, @Herbert-Testmann)
- **On macOS and Windows, "Download" in the update bar opens the installer in your browser.** The app no longer tries
  to download and install an update it cannot install unsigned: from this version on, the bar's "Download" (and the
  one in _Check for Updates…_) opens the matching file of the new release - the universal dmg on macOS, the Setup
  exe on Windows, the portable exe of your architecture when you run the portable one, and the deb of your
  architecture on a deb install - or the release page if that file is missing. The AppImage keeps updating itself:
  download in the bar, install on quit. (#163, @Herbert-Testmann)
- **The desktop app's update downloads go to a folder called `homematic-manager-updater`.** Up to beta.18 it was
  `@homematic-managerelectron-updater`, after an internal package name, in the user's cache directory
  (`%LOCALAPPDATA%` on Windows, `~/Library/Caches` on macOS, `~/.cache` on Linux). The old folder stays where it is
  and can be deleted; on Windows it holds a copy of the previously installed Setup exe.

## [3.0.0-beta.18] — 2026-09-15

### New

- **The RPC log shows every outgoing call, and the RPC console has no history of its own.** The drawer used to list
  the writes and nothing else; now every call the app makes is in it - `init` and de-init, the keep-alive `ping`,
  `listDevices`, the descriptions and paramsets, `setValue`, `getServiceMessages`, the console's calls - each with
  its time, interface, method, parameters, duration, result or fault, and where it came from: console, UI, or
  background. The background calls are the bulk of it and are drawn muted; "Hide background calls" in the drawer's
  header takes them out of view without taking them out of the log. Every entry has "open in console", which puts
  that call - anybody's, not only the console's - back into the console's form; that replaces the history list the
  console kept under its response field, and the response takes the whole column now. What bounds the log on a CCU:
  1000 entries, 4 MiB in total, an answer over 8 KiB kept as a preview with its size; a passphrase (`changeKey`,
  `setTempKey`) or a whitelist device key is logged as `***`. Only the writes are still persisted across sessions
  (`write-log.json`) and the 2.x `rpcLogFolder` dump of `putParamset` is unchanged. For the API: `writeLog.*` is
  `rpcLog.*`, the entry carries `origin`, and the drawer's labels are in German now too.

- **CCU addon on openccu-lite: the settings page and the Systemsteuerung hand-over take the box's session header.**
  `settings.cgi` (and `service.cgi`) read the `X-Occulite-Session` that openccu-lite's gate sets behind a session it
  validated, confirm it with the box (`GET /api/auth/v1/state` must say `authenticated` and name that very `sid`; an
  API token, another session or a box that cannot be asked mean refused), and only then fall back to `?sid=` and the
  token cookie. With the frontend reading the header since beta.16, the whole addon now works without `?sid=` in its
  URLs, and the openccu-lite addon catalogue can declare `session.header_since` for it, after which the box stops
  putting the session id into the addon's addresses (history, bookmarks, referrers). The header is read on openccu-lite
  only; a CCU passes a client's header through and ignores it.
- **A double click on a device or channel name in the device grid opens the rename dialog** for exactly that row -
  the same dialog as the ✎ button and _Rename_ in the row menu. **F2** opens it for the selected row, and so does
  **Enter**. A single click still only selects, the double click neither opens nor closes the channels, and a double
  click anywhere else in the row or on a column edge does what it did before. The `:0` channel, which has no name of
  its own to change, opens nothing.
- **A tiny copy button on names and addresses.** Every grid cell with the name or the address of a device, a channel
  or an interface - Devices and its channels, both ends of a link, the Funk tab's gateways, devices and peers, the
  service messages and the events - has a small copy icon at its end. It appears when the pointer is over the row
  (on a touch screen it is always there), copies the whole name or address even when the column cuts it off, and says
  "Copied". It lies over the end of the text, so no column gets wider, and a click on it neither selects the row nor
  opens anything; the name next to it still renames on a double click. From the keyboard, Tab reaches the buttons of
  the selected row and Enter or Space copies. Where the browser has no clipboard access for the page - the CCU addon
  opened over plain HTTP - it copies the old way, and if that fails too it says so and selects the text for Ctrl+C.
  On the way, Space and Enter on a focused button inside a grid (a paramset button, the repair button) press that
  button instead of selecting the row or opening its dialog, and a space can be typed into a column filter again.

### Changed

- **_Assign to room_ and _Assign to function_ are a list of checkboxes** instead of "Add to" / "Remove from" and a
  small list to pick one room from. The dialog is as tall as its rooms need, up to the window, so every room is seen at
  once; only in a window too short for all of them does the list scroll, and the buttons stay in view.
  - **A checkbox per room:** checked when the selected row is in it. For several rows, a room that holds only some of
    them shows a dash; a click puts all of them in, the next takes all out, a third leaves it as it was. A device row
    counts as in a room when all its channels are (the `:0` channel aside).
  - **Apply writes only what was changed.** If the store refuses a room, the dialog stays open, marks that room with
    the reason, and Apply tries just that one again.
  - **With more than ten rooms** a filter field is shown (`kuche` finds _Küche_; Enter there jumps to the list and saves
    nothing). **New room…** makes a room and checks it; it is assigned with Apply.
  - **Keys:** Space toggles, Enter on a checkbox saves, Escape cancels.
  - **On a CCU** (rooms and functions from ReGa), assigning a device row to a room took its channels out of every other
    room and function, and taking a device row out of a room did nothing. Now only that one room changes, channel by
    channel.
- **CCU addon on openccu-lite: the addon's settings page and `service.cgi` are for administrators.** Any account signed
  in to the box could open `settings.cgi?cmd=config`, switch the addon's login mode (which restarts it) and start,
  stop or restart the service through `service.cgi`. On openccu-lite both now want a session the box names as `admin`:
  the gate's `X-Occulite-Session`, confirmed with `GET /api/auth/v1/state`, which has to say `"role": "admin"` - or,
  where the box does not confirm the header, the session id in `?sid=`. The session's legacy alias in `?sid=` and the
  addon's `hmm_token` cookie cannot tell whose role they carry, so they do not open these pages there. Any other
  session gets a 403 page, "Nur für Administratoren / Administrators only", and nothing is changed. The hand-over into
  the app (`settings.cgi` without `?cmd=config`) is unchanged, and so is a CCU or OpenCCU, where any WebUI session
  keeps its access.
- **RSSI values are coloured in eight steps instead of three, with signal bars.** Until now nearly every real link
  (-40 to -90 dBm) was the same yellow "medium", because the steps came from the 2.x gradient (good from -20 dBm, bad
  below -100). The new scale has a step every 10 dB from -30 to -90 dBm, and OpenCCU's edges at -70 and -90 dBm are
  edges of it too. (#161, @Baxxy13, @Herbert-Testmann)
  - **The pill** shows the value without its unit and up to four bars, so the step can be read without telling the
    colours apart; the unit stays in the column head (`← dBm` / `→ dBm`), and the pill is narrower than before.
  - **The tooltip** names value, unit and band, e.g. "-65 dBm · Ausreichend".
  - **The colours** are the same in the light and the dark theme; the text and bars on them are dark or white,
    whichever reads better, at a contrast of at least 4.5 : 1.
  - The same pill is used in the Funk grid, its peer sub-grid, the setBidcosInterface dialog and the best-receiver
    dialog.

### Fixed

- **Escape closes a dialog on the Devices and the Links tab again.** While one of those two tabs was shown, Escape
  closed no dialog at all - rename, create link, and the settings dialog as well - in the browser and in the desktop
  app alike; only the ✕ button and Cancel did. The row menu of the two grids took every Escape, also while it was not
  open. It now takes Escape only when it is open.

- **CCU addon on openccu-lite: an `HMM_AUTH_MODE=token` left in `etc/hmm.env` by a CCU install no longer keeps the
  addon out of the box's login.** Every install from the CCU days has that line, `hmm.env` survives updates, and a
  `/usr/local` upgraded from CCU firmware to openccu-lite therefore ran the backend in token mode, where the box's
  shell could not open the addon (every socket from the frame was refused).
  - **The rule:** `HMM_AUTH_MODE` is the CCU's setting and is not read on openccu-lite. openccu-lite reads
    `HMM_AUTH_MODE_LITE` — `occulite`, the box's own login, unless it says `token` — and a CCU does not read that one,
    so the same `/usr/local` can move between the firmwares and each keeps its own choice. A lite value that is neither
    `token` nor `occulite` runs `occulite`, and the syslog says so.
  - **The settings page** (`settings.cgi?cmd=config`) writes the line of the firmware it runs on and, on openccu-lite,
    names a CCU line it found in the file.
  - **If you chose `token` on an openccu-lite box with 3.0.0-beta.17 or earlier**, that choice was written as
    `HMM_AUTH_MODE=token`, which is indistinguishable from the CCU's line: the box runs `occulite` after this update, and
    the settings page puts `token` back as `HMM_AUTH_MODE_LITE=token`.
- **On openccu-lite the addon takes the session of the box's gate before a `?sid=` on the URL.**
  - **Before:** a `?sid=` was checked first. Since openccu-lite's session ids have 26 characters, the ten-character
    `?sid=` its shell put on the URL is only an alias the box's API refuses, so Homematic Manager sent its frame back to
    the box's start page, although the same request carried a valid `X-Occulite-Session`. openccu-lite no longer puts a
    `?sid=` on the addon's URL; this makes the addon independent of that.
  - **Now:** a request whose gate header the box confirms is signed in, whatever `?sid=` says, and the `?sid=` comes off
    the URL. Without a confirmed header the `?sid=` hand-over works as before, for boxes from before the header.
  - **Not asked at all:** a `?sid=` or header that cannot be an openccu-lite session (neither 26 characters of base32
    nor ten alphanumerics, an API token among them), and a ten-character `?sid=` next to a header of the long shape.
- **On openccu-lite the gear of Homematic Manager opens the addon settings, not the app.** The install and
  `rc.d/hmm info` name `/addons/hmm/settings.cgi?cmd=config` as the Config-Url there, because openccu-lite's shell
  frames the Config-Url behind the gear and the _Settings_ button, and the app has its own entry in the addon menu. On
  a CCU the Systemsteuerung button still opens the app.
- **The device grid offers only the paramsets that have something in them.**
  - **The rule:** a button in the PARAMSETS column, and an entry in the context menu of a device or a channel, is there
    when the device or channel lists the paramset and the interface describes it with parameters.
  - **Before:** the buttons followed the list alone, and the context menu offered a fixed set per kind of row, so a
    MASTER button opened an empty dialog: the MASTER of every HmIP device is empty, and so is the MASTER of the virtual
    keys of the CCU's own radio module.
  - **SERVICE is offered on devices only.** hmipserver lists it on most HmIP channels too and describes it there with the
    device's own five service parameters, so a channel, channel 0 included, gets no SERVICE button or menu entry.
  - **Channel 0 of an HmIP device** keeps its MASTER button when the dialog has service messages to suppress.
  - **One description per kind of device and channel** is asked for, only for the rows on screen. A description that
    cannot be read keeps its button, and the dialog says why.
- **The Msgs column of the device grid is wide enough for two service-message marks and the repair button**, which it
  used to cut off.
  - **Resizing:** it can be dragged wider like the other columns, keeps its width over a reload, and "Reset column
    widths" includes it.
  - **Never narrower than the marks and the button:** neither a narrow window nor a drag makes it narrower than that,
    like the PARAMSETS column, so the repair button stays whole and takes its click. A width stored narrower by an
    earlier build of this version is drawn at that minimum.
  - **Tooltip:** a cell that is cut off shows its content when the pointer rests on it.
- **The PARAMSETS column of the device grid can be resized** (#157, @Herbert-Testmann).
  - **Resizing:** it can be dragged wider, keeps its width over a reload, and "Reset column widths" and "Fit column to
    content" include it.
  - **Its buttons stay whole:** the column is never narrower than the buttons a row offers, neither in a narrow window
    nor after a drag, so every button still takes its click.
  - **The other columns that could not be resized** now can: the Links count of the channel sub-grid, FLAGS on the
    Links tab, the Devices and Channels counts of the metadata store, and the suppress button of the HmIP service
    messages. That button column is never narrower than its button either, and now fits the German
    "Unterdrückung aufheben", which it used to cut off.
  - **Still fixed:** the device pictures and the receiver marks of the Funk tab.

## [3.0.0-beta.17] — 2026-09-13

**A hotfix for the CCU addon of 3.0.0-beta.16, which could not be opened on openccu-lite.** beta.16 started the addon's
backend with `--lite-mode`, and that flag broke every web request the backend makes itself. **If you stay on beta.16
for now**, set `HMM_NODE_FLAGS=` (empty) in `/usr/local/addons/hmm/etc/hmm.env` and restart the addon. **After the
update to this version**, remove that line again: the update keeps an empty `HMM_NODE_FLAGS=`, and without the line
the addon uses its new memory flags.

### Fixed

- **The CCU addon can be opened on openccu-lite again, and the backend's own web requests work again everywhere.**
  beta.16 started node with `--lite-mode` to save memory. That flag switches off WebAssembly, and node's built-in
  `fetch` needs it, so every request of the backend failed with `fetch failed`. On openccu-lite the addon asks the box
  with such a request whether a session is valid: it refused every session, and the box's start page appeared in the
  addon's frame instead of the Homematic Manager. On every firmware the device pictures the addon fetches from the CCU
  fell back to the bundled ones. The addon now starts node with `--max-semi-space-size=1 --optimize-for-size`, which
  keep WebAssembly and still save memory: measured with the addon's own runtime against a simulated CCU, about 30 MiB
  less PSS after the start and 5–35 MiB less with a page open, about the same after the idle unsubscribe, and far less
  scatter from garbage collection (the addon's README, "Memory"). `--lite-mode` and `--jitless` are dropped from
  `HMM_NODE_FLAGS` wherever they are set, with a line in the log, and the update takes them out of `etc/hmm.env`; any
  other flag set there stays, and so does an empty `HMM_NODE_FLAGS=`.

## [3.0.0-beta.16] — 2026-09-12

Thanks to @Herbert-Testmann for reports and ideas.

**Docker: the image's callback ports move to 2031/2032.** If you publish `-p 2126:2126 -p 2127:2127`, change the
mapping to `-p 2031:2031 -p 2032:2032`, or no events arrive after the update (see _Changed_). The CCU addon's backend
runs with `--lite-mode` and uses less memory, "Check for Updates..." in the desktop app answers every outcome (#160),
the Funk tab's dBm columns can be resized from the header row (#157), an interface that does not answer in time is no
longer shown as "not present", and on openccu-lite the addon also takes the session from the box's gate.

### New

- **On openccu-lite the addon also takes the session from the box's gate.** openccu-lite's web server passes the
  session it let through to the addon as the `X-Occulite-Session` header and removes any copy a browser sent. The
  addon asks the box to confirm that session (`/api/auth/v1/state`) and then lets the request in, so a bookmark, or
  a reload after the addon's own login expired, opens the UI instead of going back to the box's start page. The
  `?sid=` hand-over from the box's menu and the addon's cookie work as before, so openccu-lite images without the
  header keep working; on a CCU and OpenCCU the header is not read at all. It needs an openccu-lite image that sets
  the header.

### Changed

- **Breaking for the Docker image: its callback ports are now 2031/2032 instead of 2126/2127.** That is the pair the
  CCU addon uses, so every install type that fixes its callback ports uses the same one, and it no longer collides
  with hm2mqtt.js, whose default is 2126/2127. **If you publish `-p 2126:2126 -p 2127:2127`**, change the mapping to
  `-p 2031:2031 -p 2032:2032`, or keep the old ports with `HMM_CALLBACK_XMLRPC_PORT=2126` and
  `HMM_CALLBACK_BINRPC_PORT=2127`; otherwise the CCU calls back on a port that is not published and no events
  arrive. With `--network host` nothing has to change. `compose.yml` and `docs/install-docker.md` are updated.
- **The CCU addon's backend uses less memory.** Node runs with `--lite-mode`, V8 without its optimising compilers.
  Measured with the addon's own runtime against a simulated CCU, that is about 30–50 MiB less while it is
  subscribed or a page is open and 15–18 MiB less after the idle unsubscribe, and the figure no longer jumps with
  garbage collection (the addon's README, "Memory"). `HMM_NODE_FLAGS=` in `etc/hmm.env` switches it off.

### Fixed

- **An interface that does not answer in time is no longer shown as "not present".** A user-defined interface
  such as CCU-Jack or a remote CUxD that was slow at the start, or briefly unreachable, was marked "not present"
  by the background port probe, which never asked it at all, and a built-in interface whose probe timed out was
  marked the same way. Only a port that refuses the connection means "not present" now. One that times out, or
  whose host cannot be reached, is shown as "Not answering" ("Antwortet nicht") in the interface popup, stays
  configured and is tried again; a "Retry now" button under the list tries it at once.
- **On a touch screen a tap near the right edge of a column label sorts again.** Since the resize handle got a
  finger-sized area in beta.15, a tap on the right part of a label landed on the handle and did nothing. Under a
  finger or a pen only a drag resizes a column now; a tap sorts, as it does on the rest of the label, and the
  double tap does not fit the column. A mouse works as before.
- **"Check for Updates..." in the desktop app always answers.** A check that found no newer version, or that failed,
  showed nothing at all: the bar at the top of the window only appears when there is something to download or
  install. The menu entry now answers in a message box: the app is up to date, a newer version is available (the bar
  offers the download), or the check failed and why. A version you dismissed earlier is offered again when you check
  from the menu (#160, @Herbert-Testmann).
- **The Funk tab's ← dBm / → dBm columns can be resized from the header row.** They only have values in an expanded
  device, and their resize handle was only in the expanded device's own label row; the gap they leave in the header
  row between ADDRESS and TYPE had none. That gap now has the handle too, whether a device is expanded or not, and a
  right click there offers "Fit column to content" and "Reset column widths" for those columns. The same holds for
  the columns only the channel rows of the devices table have, such as DIRECTION (#157, @Herbert-Testmann).

## [3.0.0-beta.15] — 2026-09-12

Thanks to @Baxxy13, @Herbert-Testmann and @FraatTailscale for reports and ideas.

The addon's log moves to `/var/log` on a CCU and OpenCCU, with the addon directory as a choice (#159), and to the
journal on openccu-lite. CUxD is no longer asked for service messages every five minutes (#158), an extra interface
such as CCU-Jack can be switched on in the settings dialog (#135), and the columns of the expanded sub-grids can be
resized too (#157).

### New

- **The columns only a sub-grid has can be resized too.** These are DIRECTION (and AES_ACTIVE on BidCos-RF) in the
  channel rows of the devices table, and ← dBm / → dBm in the peer rows of the Funk tab. The handle works as in the
  header: drag, double click to fit, arrow keys and Enter, and the right-click menu. One width applies to every
  expanded sub-grid, so the rows stay aligned, and "Reset column widths" there resets only the sub-grid's columns
  (#157, @Herbert-Testmann).
- **A cut-off column label, or a button in a cut-off cell, shows its full text on keyboard focus too**, not only
  on hover. Escape hides it (#157, @Herbert-Testmann).
- **The column resize handle is easier to hit on a touch screen**: a finger-sized area around the thin line, which
  stays as it is for a mouse (#157, @Herbert-Testmann).

### Changed

- **On openccu-lite the CCU addon logs to the journal instead of a file.** This follows openccu-lite's rule that
  everything logs to the journal. The backend's output goes there under `addon-hmm`: the box's Log page shows it
  with that unit chosen, and `journalctl -t addon-hmm` on the box. The old `var/hmm.log` on the SD card is removed
  at the first start. There, `service.cgi?…&cmd=log` and the addon's settings page lead to the Log page. On a CCU
  and OpenCCU the log stays a file, see the next entry.
- **On a CCU and OpenCCU the addon's log is now `/var/log/hmm.log`.** That is where a CCU keeps its logs,
  in memory, so the addon no longer writes its log to the SD card; the log is empty after a reboot. To keep it
  across reboots, the new _Log_ section on the addon's settings page moves it back to the addon directory
  (`/usr/local/addons/hmm/var/hmm.log`, or `HMM_ADDON_LOG=addon` in `etc/hmm.env`). Both are rotated at 1 MB. The
  file at the other location is removed at the next start. The settings page shows the last lines of the log, and
  `service.cgi?…&cmd=log` follows the setting. When `/var/log` cannot be written, the log goes to the addon
  directory. On openccu-lite the log stays in the journal, and the settings page only says so (#159, @Baxxy13).

### Fixed

- **CUxD no longer writes a warning into the CCU's log every five minutes.** The app asked every
  interface for its service messages every five minutes, including CUxD, which has no such method. CUxD
  logged `called unknown request method 'getServiceMessages'` each time, and the app logged the refusal
  just as often, because it did not recognise CUxD's wording of it. CUxD is no longer asked. An interface
  you configured yourself is asked only if its own list of methods names `getServiceMessages`; if it has
  no such list, it is asked once, as before. A service-message read that keeps failing for another reason
  is logged once, not every five minutes, and once more when it works again (#158, @Baxxy13).
- **An extra interface such as CCU-Jack can be switched on.** A CCU-Jack added under "Extra interfaces" never
  connected. Only the interfaces ticked under "Configured interfaces" are
  connected, and that list offered the built-in interfaces and whatever was ticked already, never an extra
  interface. It now lists every extra interface that has a name, after the built-in ones. One added in the dialog is
  ticked by itself as soon as it has a name, a rename keeps the tick, and removing it removes the tick. An extra
  interface that is already saved without a tick stays as it is: tick it once under "Configured interfaces"
  ("Konfigurierte Schnittstellen") and save (#135, @FraatTailscale, @Baxxy13).

## [3.0.0-beta.14] — 2026-09-12

Herbert-Testmann's two requests on beta.13 (#157, #147), the addon's start that said OK when nothing
started, and the callback settings of the Docker image that the settings dialog could quietly undo.

### New

- **Grid columns can be resized** (#157). In every table — devices, links, Funk, service messages,
  events, the metadata pages — the right edge of a column header can be dragged, and a double click on
  it fits the column to its content. The arrow keys move a focused edge, Enter fits.
- **Column widths are remembered** per table and connection profile, in this browser or app, and the
  right-click menu on the column headers resets them ("Reset column widths") or fits one column.
- **A cell whose text is cut off shows its full text as a tooltip** (#157), only where something is
  actually cut off, with the app's own tooltip rather than the browser's.

### Changed

- **Callback address and ports set at start win over the settings dialog.** In the Docker image
  (`HMM_CALLBACK_XMLRPC_PORT`, `HMM_CALLBACK_BINRPC_PORT`, `HMM_CALLBACK_IP`) or with `--callback-*`
  on the command line, the dialog now shows them read-only with the option that set them. Until now
  a port changed there moved the listener away from the port the container publishes at once, and
  was silently overwritten again at the next start. `config.json` keeps the value you saved.
- **The interface popup shows the callback URL each interface was given**, and in the Docker image
  adds "Publish this port unchanged" beside it. The image's ports are unchanged (2126/2127).
- **The automatic acknowledgement's one-time question is easier to read** (#147). It says what is
  already there and what happens from now on — "1 STICKY_UNREACH message is already listed. New ones
  are acknowledged automatically from now on." — and its buttons say which messages they mean:
  "Acknowledge existing" and "Only new ones" ("Vorhandene bestätigen" / "Nur neue").

### Fixed

- **A fixed callback port that is already in use is a clear error.** The log names the port and the
  option that set it, and the interface popup says "Callback port N is in use". The interfaces of the
  other protocol keep working, and a reconnect tries again. Before, a bare `EADDRINUSE` left every
  interface disconnected. There is still no fallback to a free port for a fixed port — in a container
  that is the port nobody published; the CCU addon's default ports keep theirs.

- **The CCU addon says so when its backend did not start.** `rc.d/hmm start` answered "OK" as soon
  as the process was forked, so a backend that could not run looked started: on openccu-lite, where
  the addon runs as its own user, a pidfile left behind by root after a live install kept it from
  starting after a crash, and the service page, the Zusatzsoftware list and systemd all showed it as
  running. The start now refuses with the reason when the stale pidfile cannot be removed or the
  addon's `var/` cannot be written, checks that the backend is still alive three seconds after the
  start, and otherwise reports FAILED with the last lines of `var/hmm.log` and exit code 1.

## [3.0.0-beta.13] — 2026-09-12

The decisions of the issue round of 2026-09-12 (#147, #144, #150), the two reports that came in on
beta.12 (#156, #150), and changes to the link dialog, the pairing and link buttons
and the RPC console.

### Fixed

- **A thermostat's fault report is a service message** (#150). The CCU WebUI lists
  "Kommunikationsstörung" for an HM-CC-RT-DN; that is `FAULT_REPORTING` on its thermostat channel,
  which the app dropped because it was not on its list of service-message datapoints. It is listed
  now, marked in the device grid, and shown with the CCU's own text for its value instead of a bare
  number. Like in the WebUI it cannot be acknowledged; it clears when the device reports
  `NO_FAULT`.
- **Refresh on the service messages tab no longer drops the other interfaces' messages** until
  their next event.
- **The Funk tab counts HmIP outages too.** The periodic status read of HmIP devices now feeds the
  unreach counter the way the BidCos poll does, so an outage that no event reported is counted as
  well. Nothing is acknowledged on HmIP; there is nothing to acknowledge there.
- **Umlauts in a link's name and description** (#156): "StandardverknÃ¼pfung" reads
  "Standardverknüpfung" again. rfd hands these two fields back as the UTF-8 bytes their writer sent,
  and the app read them as ISO-8859-1 like every other answer. They are now read again as UTF-8 —
  only when they really are UTF-8, so real ISO-8859-1 text such as `°C` stays as it is.

### Changed

- **The CCU addon uses fixed callback ports: 2031 for XML-RPC, 2032 for BIN-RPC** (#144). Until now
  every start took a free port from the kernel and so registered a new callback URL; the process
  behind VirtualDevices keeps its handlers by URL and does not drop the entry of an HMM that ended
  hard (kill, power loss), so each such start left one more entry. With a fixed port the next start
  overwrites its own. A taken port is logged once and replaced by a free one for that start. Ports
  set in the settings dialog always win and survive updates; `etc/hmm.env` can move the defaults, or
  set `0` for the old behaviour. On the CCU the callback servers listen on the loopback only. The
  desktop app, npm and Docker keep a free port.
- **Switching on the automatic acknowledgement asks about the messages already there** (#147). The
  option acknowledged a `STICKY_UNREACH` only at the moment it appeared while the app was running,
  so messages older than the tick — or older than the last restart — stayed in the list for good.
  Switching it on now asks once whether the `STICKY_UNREACH` messages already listed should be
  acknowledged as well, and says what that costs: the list no longer shows which devices were away,
  while the unreach counter in the Funk tab keeps it. "Acknowledge them" sends one acknowledgement
  per message after _Save & Restart_, the same write the acknowledge button does, with progress and
  errors in the RPC log; "only new ones" keeps today's behaviour. The label now reads "Acknowledge
  STICKY_UNREACH automatically as they occur".
- **"Saving and reconnecting…" stands out** (#149): a highlighted status with a spinner beside the
  buttons of the settings dialog, announced by screen readers, instead of grey text that was easy
  to miss.
- **The RPC console's response field uses the height of the window** instead of a fixed 220 px box;
  the history stays below it with a capped height, and a long method help scrolls on its own.
- **The service messages band counts the whole box** (#150): "4 of 7 on this box" while other
  interfaces have messages too. The list stays per interface; a click on
  the total switches to the next interface that has messages, and its tooltip lists them. "First
  reported" from ReGa, the other half of that decision, is not in this release.
- **The "Create link" dialog is larger**: at least 650 px tall and 920 px wide, clamped to the
  window; its buttons wrap on a phone instead of running off the screen.
- **The link dialog's channel lists are easier to read**: each entry shows the channel's name, the
  device's name after it, and the channel index with its type on a second line
  (`3: VIRTUAL_SWITCH_TRANSMITTER`). The address is no longer printed; the filter still finds a
  channel by it.
- **"Pair device" and "Add link" are real buttons**: larger than the toolbar
  icons, with the `+` and a caption ("Pair device" / "Gerät anlernen", "Add link" / "Verknüpfung
  anlegen"), in the accent colour at the start of the band. When the band runs out of room they
  shrink to their icon. "Pair device" is disabled on VirtualDevices and CUxD, which have no install
  mode; "Add link" is disabled where no channel can send.

### New

- **HmIP devices can be paired without their SGTIN**: the pairing dialog offers a third way, "Any
  device (no SGTIN)", next to "SGTIN and key" and "SGTIN only". It arms the interface for whatever
  device in factory state asks to join next, the way the CCU WebUI does it. The dialog says what each
  way needs — only "SGTIN and key" works without eQ-3's key server — and, when the window runs out
  with nothing paired, why that can happen (a device paired elsewhere sends no request).
- HmIP interfaces no longer receive BidCos's install-mode parameter as a third argument; hmipserver
  ignores the whole call when it gets one.

### Known issues

- "First reported" (the WebUI's "Erste Meldung") is still the time this app first saw a message,
  not the CCU's own time (#150).

## [3.0.0-beta.12] — 2026-09-11

The cause of #143, found in the reporter's own developer console, and the two small things the
beta.11 round left over. Fixes only, nothing new.

- **The device list of VirtualDevices is there** (#143, open since beta.5). His console had the
  answer: `(row(...).PARAMSETS ?? []).filter is not a function`, nine times, out of the grid's
  reactivity. The CCU's group process sends `PARAMSETS` as a plain string on his box, and
  `CHILDREN` as an empty string on every box; `?? []` catches null and undefined, not a string, so
  the grid threw while it drew. That is why the list stayed on "Loading Homematic Manager..." while
  the device count beside it said 31 — the two numbers came from different places, one of which had
  already crashed. Two causes were found and fixed before this one (the column filter in beta.7,
  the room and function filter in beta.9); they were real, and they were not what he was seeing.
  The list fields of a description — `CHILDREN`, `PARAMSETS`, `TEAM_CHANNELS` — are made into lists
  in the backend now, once, for every interface, and the grid uses the same helper where it
  iterates over them.

- **A tab that cannot be drawn says so** instead of leaving an empty page behind. One bad value used
  to take the whole page with it, and what a user saw was a loading text that never went away. A
  fault in a tab is now a sentence with the reason and a button to try again, one tab wide; the
  rest of the window keeps working.

- **"Save & Restart" says that it is working** (#149). It rebuilds the whole connection — on the
  reporter's CCU eleven seconds passed before the dialog closed, with nothing to show for it. It
  says "Saving and reconnecting…" while it runs. Saving itself was never broken, which is what he
  established: his settings had been saved all along.

### Changed

- **The metadata store is an entry of the interface picker with pages of its own**. The store line under the host in the
  picker — `ReGaHSS`, `occulited`, "This profile" — is selectable now, like an interface: half the
  height of an interface item, with its dot and its state in the tooltip, reached by the arrow keys
  above the first interface, and marked as current when it is the selection. A store that does not
  answer is still shown, greyed, with the reason in its title. Selecting it loads nothing of the
  interfaces and shows the store's tabs instead of the device tabs; going back to an interface
  gives it the tab it had. The hash is `#/%23store/<tab>` and works as a bookmark.
- **ReGaHSS has two tabs, "Rooms" and "Functions"**: one row per room or function in the grid the
  device tab uses — name, devices, channels, the path in the address font — with add, rename,
  delete and refresh on the toolbar. Enter or a double click on a row renames it; a deletion
  asks first and lists what is still assigned there, then removes node and assignments in one
  revision. Refresh reads ReGaHSS again — it has no change stream, so a room made in the WebUI
  arrives here on request.
- **occulited has one tab, "Metadata"**: the whole tree. Every taxonomy is a row, its nodes sit
  under it to any depth with the depth drawn as indentation, and both levels are edited: a new
  taxonomy from a name, rename and delete of a taxonomy with everything in it, add, add below,
  rename, move (a dialog that picks the new parent) and delete of a node. The profile's own store
  is the same document model and gets the same tab. The editor is self-contained (`MetadataEditor`
  takes the trees, the objects, a translator and callbacks; the row building, indentation and
  move targets are plain functions in `lib/util/metaTree.ts`) so that occulited's own web UI can
  carry it over.
- **The "Rooms and functions" dialog of the device grid is gone**; its toolbar button opens the
  store's pages instead. The rooms and functions columns, the filters and "assign to room /
  function" of the device grid are unchanged.

### Known issues

- **#150 is half open**: the "Since" column survives a refresh since beta.11, but the service
  message list still differs from the CCU's. Three are missing on the reporter's box: two
  `STICKY_UNREACH` and one "Kommunikationsstörung" on a device channel rather than the maintenance
  channel. What settles it is the answer of `getServiceMessages` on his BidCos-RF, which the RPC
  console shows.
- Everything under beta.11's "Known issues" that is not named above still applies.

## [3.0.0-beta.11] — 2026-09-10

Two reports from Baxxy13 against beta.10 and one change of our own. Fixes only,
nothing new.

- **RSSI values that cannot be a receive level are read for what they are** (#154). A level in dBm
  is always negative, and yet the grid showed `37 dBm`, elsewhere `-208` and `-128`. Three
  different things arrive in that field. eQ-3's placeholders: `65536` ("keine Informationen", as
  the WebUI's own API documents it), `0` and `1` for "nothing received in this direction since the
  start", `±256` and `-65536` in the same role. The radio chip's `128` / `-128` (`0x80`), which
  means "no RSSI available". And real levels that lost their sign or carry an offset of 256 on the
  way through ReGaHss, which creates the maintenance datapoints as an unsigned byte although the
  paramset says `INTEGER`. They are separated now: `130…255` is `value - 256`, `-255…-130` is
  `-value - 256`, a bare `2…126` is the level without its minus, and every placeholder becomes
  "no value" — the dash the grid already drew for `65536`. The reported `37 dBm` is -37 dBm, next
  to the -38 dBm of the other direction; a `-208` is -48 dBm. The mapping is the one Home
  Assistant's `aiohomematic` applies; OpenCCU's WebUI does the `- 256` half of it in its
  maintenance dialog. What no eQ-3 source confirms is the last rule, that a small positive value is
  only a missing minus — if a positive value ever turns up that is nonsense as a negative one, it
  belongs in the issue.

- **The Funk tab is back for HmIP** (#155). It was BidCos-RF's alone, on the assumption that HmIP
  has no RSSI matrix. It has: hmipserver answers no `rssiInfo`, but the levels sit in the
  maintenance channel as `RSSI_DEVICE` and `RSSI_PEER`, arrive as events, and the matrix behind the
  tab has been built from them all along — 2.x showed exactly that, and OpenCCU's WebUI assembles
  its HmIP list the same way. The tab is offered again, with the access point above and the level
  pair below, and without the parts that exist only on BidCos: `setBidcosInterface`, the receiver
  marker, the `INTERFACE` and `ROAMING` columns and "assign the best receiver".

### Changed

- **The store the names come from is said inside the interface picker**. It was a
  second control beside the picker — a dot and one word. It is now one line inside the picker,
  under the host it belongs to and above the interfaces, half the height of an interface item and
  separated by a rule: something to read, not to click. The settings, where the store is chosen,
  stay one click away on the gear.
- **The stores are called by their own names**: `occulited` instead of "openccu-lite" and `ReGaHSS`
  instead of "ReGa", in the picker and in the settings. Those are the programs; the other two are
  the products they are part of.

### Known issues

- Everything under beta.10's "Known issues" still applies: #143 is not fixed, #149 and #150 are
  half fixed and wait on the reporter, and "Since" of a service message is still the moment this
  app first saw it.

## [3.0.0-beta.10] — 2026-09-10

Six reports from the beta.9 testers, all of one day: Herbert-Testmann on the Funk tab (#151), the
service messages (#150), the settings dialog (#149) and the device grid on VirtualDevices (#143),
Baxxy13 on the interface table (#152) and on a firmware offer (#153). Fixes only, nothing new.

- **The Funk tab reads the levels again after a start** (#151). It decided whether to ask the
  interface for `rssiInfo` by looking at whether the list of BidCos interfaces was already there -
  and the Devices tab fills exactly that list on its own, because it needs the receivers' names for
  its own column. The Devices tab is drawn first, so the answer was always "already there", the
  matrix was never read, and the Funk grid showed every device with empty dBm columns until the
  user pressed Refresh. The gateway list and the matrix are now tracked apart, and the tab reads
  the matrix once per interface.

- **The Refresh button of the service messages keeps the "Since" column** (#150). The refresh threw
  away what was stored for the interface and rebuilt it from the fresh `getServiceMessages` answer,
  which stamped every row with the moment of the refresh - a message from last week suddenly read
  "today, 09:52". A message that is still there with the same value keeps the time it was first
  seen; only a changed value or a new message gets the current time.

- **The settings dialog says why a save failed** (#149). It is a modal dialog, which the browser
  draws in a layer above everything else - including the notices. A `config.set` that failed was
  therefore reported into a stack nobody could see: the button went grey for a moment and, from the
  outside, nothing happened at all. The reason now stands in the dialog itself, next to the
  buttons. And "Save & Restart" is only live when something was actually changed, so a click on an
  untouched dialog no longer looks like a button that does nothing.

- **A column label stands over its own column** (#152). Where the values are centred or
  right-aligned - CONNECTED, DEFAULT and DUTY_CYCLE in the interface table of the Funk tab, and
  every centred column of the other grids - the label stayed on the left, because a sortable label
  is a button and the button did not take the column's alignment. It does now.

- **Firmware `0.0.0` is not offered for installation** (#153). hmipserver reports
  `AVAILABLE_FIRMWARE` `0.0.0` for HmIP access points and for the CCU's own radio module - "none",
  not a version - and pairs it with the state that means "ready". The grid took both at face value
  and offered to install 0.0.0 over a working 4.4.18. `0.0.0` now counts as nothing on offer.

- **A device list that could not be read says so** (#143). When `listDevices` failed there was
  neither an index nor a request in flight, and the grid showed "Loading Homematic Manager..." for
  that state - for good. It now says that the list could not be read and points at Refresh. This is
  a diagnostic improvement, not the cause of #143: the empty grid on VirtualDevices is still open
  and the reporter has been asked for four details.

### Known issues

- **#143 is not fixed.** The grid stays empty for one reporter on VirtualDevices while the app
  counts 31 devices. Two causes were found and fixed before (the column filter in beta.7, the room
  and function filter in beta.9); what is left does not fit together yet - the device count and the
  count over the grid come from the same loaded list, so with no filter set the grid cannot be
  empty. Four questions are on the issue.
- **#149 and #150 are half fixed.** Why the save failed on the reporter's Mac is unknown - the
  dialog now shows the reason, which is what the next report needs. And the service message count
  differs from the CCU's: the list is per interface where the CCU WebUI merges them all, and
  whether two `STICKY_UNREACH` rows are missing depends on what `getServiceMessages` answers on
  that box, which has been asked for.
- **"Since" of a service message** is the moment this app first saw it, not the CCU's own first
  occurrence: after a restart of the app it is the restart's time. The CCU's own column comes from
  ReGa's bookkeeping, which the app does not read today.
- None of the six fixes has been on a CCU; they are guarded by unit and component tests and by the
  e2e suite against hm-simulator.
- Everything under beta.9's "Known issues" still applies.

## [3.0.0-beta.9] — 2026-09-09

Five reports from the beta.8 testers, all of one evening: Herbert-Testmann on the device grid on
VirtualDevices (#143), the tooltips (#145), the refresh button (#146) and a dot in the Funk grid
(#148), Baxxy13 on the callback registrations of the addon (#144). Fixes only, nothing new.

- **On the CCU the interface processes are told to call back on `127.0.0.1`** (#144). Running as
  the addon, the app registered its callback server under the box's LAN address - the one address
  that changes, while an `init` registration outlives the change in the interface process's
  handler list, and the one address that stands out in that list, where every other local
  subscriber is on the loopback. A callback address configured by hand still wins, and nothing
  changes for an installation that talks to a CCU over the network.

- **The tooltips of the toolbar buttons are the app's own** (#145). They were the browser's
  `title`, which means the browser decides how long the pointer has to rest: four to five seconds
  on the reporter's macOS against a few hundred milliseconds elsewhere - and on a **disabled**
  button there was no tooltip at all, because a disabled control dispatches no pointer events. The
  text that never appeared was therefore exactly the one that matters most: the reason a button is
  greyed out. A toolbar button now draws its own tooltip after 300 ms, at once when it is reached
  with the keyboard, on disabled buttons as well, positioned so no toolbar can clip it and closed
  by Escape, a click or the pointer leaving.

- **The room and the function filter belong to the interface they were set on** (#143). 3.0.0-beta.7 gave
  the column filters of a grid to their interface; the two selects above the
  device grid still outlived a switch, and they are applied to the rows before the table sees
  them, so not even the table's own "0 von 31" could report them. A grid narrowed to a room of
  BidCos-RF was therefore empty on VirtualDevices, whose groups are in no room - and the empty
  grid said the interface had reported nothing. Both are cleared with the interface now, and when
  a filter is what empties the grid the text says so. The filter a caller sets from outside (#25
  opens the Links tab narrowed to a channel) is cleared with the interface for the same reason.

- **The refresh button of the service-message tab reads the CCU again** (#146). It asked
  `serviceMessages.list`, which the backend answers out of its cache - that cache is filled by the
  events and by a poll every five minutes, so the button could not change anything about the list
  it was looking at. There is a `serviceMessages.refresh` now that makes the round trip
  (`getServiceMessages` per BidCos interface, the `:0` sweep on HmIP) and answers with the fresh
  list. Both refresh buttons - the Funk tab's as well - turn while they work and cannot be pressed
  twice, so an action that takes a moment is visible; the Funk one re-reads the device list too,
  because which receiver a device is configured for is part of its description.

- **The Funk grid no longer draws a dot behind every receiver marker** (#148). The marker column
  was 30 px wide for a 22 px button, so the cell overflowed and the browser abbreviated it with an
  ellipsis - of which one dot was visible, in every row of both marker columns. The track is now
  the marker plus the cell's padding (`--hmm-mark-size`, the arithmetic the picture column already
  used), and a cell of a fixed column - a picture, a glyph, a control, never running text - clips
  instead of abbreviating.

### Known issues

- The pile-up of `init` registrations in the VirtualDevices group process (#144) is only half
  addressed: the loopback address keeps the LAN address out of a registration that outlives it, but
  the callback port still defaults to `0`, so every start registers under a new port - and the
  group process does not drop a handler on `init(url, '')` (an eQ-3 defect the reporter documented),
  so the old entries stay. Fixed ports are configurable under settings → Callback; whether they
  become the default is an open decision.
- The automatic acknowledgement of `STICKY_UNREACH` (#147) fires on the edge of the unreach counter
  while the app runs - never for a message that was already in the list when the option was ticked,
  never after a restart, and never for an HmIP message that came from the `:0` sweep. Whether it
  should also clear what is already there is a product decision; nothing changed for it in this
  release.
- None of the five fixes has been on a CCU: the loopback address is guarded by a unit test, the
  filter, the tooltips and the marker by component tests, the refresh against hm-simulator.
- Everything under beta.8's "Known issues" still applies.

## [3.0.0-beta.8] — 2026-09-09

Two reports from Baxxy13 against the CCU addon on OpenCCU (#140, #141), both in the addon's
packaging scripts, the oldest open wish of the tracker (#69) in the Funk tab, and CCU-Jack
confirmed as a user-defined interface (#135).

- **Assign the best receiver** (#69). The Funk tab has a button next to `setBidcosInterface` that
  proposes, for every BidCos-RF device, the interface that receives it best - from the levels the
  interfaces last measured, as a list the user confirms and never as a write on its own. A device
  whose best interface clears the configured one by at least the margin (6 dB by default, the
  noise between two reads of the same link; changeable in the dialog) is ticked, one that is
  better by less is listed unticked and says so, one whose configured receiver has no level of it
  while another has is listed unticked as well; devices already on their best receiver, devices no
  interface has measured and devices that roam are a line of counts. Each ticked device is one
  `setBidcosInterface` with roaming off, in order, with a progress line; the device list and the
  levels are re-read afterwards, a refused write leaves the dialog open with the device still in
  it. With a single interface the button is off. Core's `proposeReceivers` is the pure part, with
  its own tests; the dialog is tested against the mock transport. Not tried against hardware with
  two receivers - the lab has none.
- **The Zusatzsoftware page shows the addon's umlauts as `GerÃ¤te`** (#140). The
  WebUI reads an addon's `rc.d/<name> info` lines through a Tcl pipe whose system encoding is
  Latin-1 on the CCU3 and OpenCCU alike and prints them into its Latin-1 page as they are, so the
  UTF-8 umlauts of the `Info:` line - and of the description in `hm_addons.cfg`, which the
  Systemsteuerung page renders the same way - came out as two characters each. Both now spell
  their umlauts as HTML entities (`Ger&auml;te`), which every encoding survives; the package test
  and the container test check that nothing outside ASCII is in either.
- **The WebUI now reports an addon update as finished** (#141). On OpenCCU the
  WebUI runs `/bin/install_addon` inside its own `cp_software.cgi` request and shows its
  "installation successful" popup only when that has returned. The addon's `update_script` ran
  `/etc/init.d/S50lighttpd restart` on every install - even an update whose proxy rule was byte
  for byte the same - and that restart cut the very connection the popup goes out on: the browser
  never heard back and the Zusatzsoftware dialog sat there until an F5. The rule is now compared
  with the installed one and lighttpd is left alone when nothing changed; when the rule is new or
  changed, lighttpd is told with `S50lighttpd reload` - a graceful restart on both firmwares
  (SIGUSR1 with `server.graceful-restart-bg` on OpenCCU, SIGHUP to lighttpd-angel on the CCU3
  firmware), so the running request finishes and the new rule is live at once - and where an init
  script has no `reload`, with a detached restart a few seconds later. The uninstall, which the
  WebUI runs the same way, does the same. The container test now runs lighttpd the way OpenCCU
  does (under lighttpd-angel, with its `S50lighttpd`) and drives the install and the uninstall
  through a stand-in for `cp_software.cgi`: against the beta.6 package every one of those requests
  died with an empty reply, against this one they are answered.

- **CCU-Jack as a user-defined interface works** (#135). Verified for the first time, against a
  CCU-Jack built from its `master` with two virtual devices and no CCU behind it: host, port 2121,
  XML-RPC, path `/RPC3` - `init` with the callback, the `newDevices` callback, the device list,
  paramset descriptions and values, `setValue` and the event it raises, `ping` and its `PONG`; the
  watchdog keeps the interface connected. No code changed for it; `docs/migration-from-2.x.md`
  names the five fields.

### Known issues

- Neither addon fix has been on a CCU yet: the encoding was reproduced from the WebUI's own `cp_software.cgi`
  and Tcl's system encoding on the lab boxes, the lost answer in the container with the real
  installer flow. The first update from beta.7 to the release that carries this still goes through
  beta.7's `update_script`, which is the old one - the popup appears from the update _after_ that.
- The best-receiver dialog has only met the mock transport: the lab has one BidCos-RF receiver
  per box, so no CCU with a LAN gateway has confirmed the proposals yet.
- Everything under beta.7's "Known issues" still applies.

## [3.0.0-beta.7] — 2026-09-08

Two reports from the first tester of beta.5 (NickHM, in the forum thread of the announcement and
then as #142 and #143), both about what the grids say - fixed the way 2.7 had it.

- **The receiver of a BidCos-RF device is named in the device grid and over its Funk columns**
  (#142). The device grid on BidCos-RF has an `INTERFACE` column that names the
  receiver a device is routed through - the CCU's own radio module, a LAN gateway - as
  `listBidcosInterfaces` describes it, and by serial when the gateway has no description; `⇄`
  behind it says roaming is on. The Funk grid has 2.7's second header row back: one cell per
  interface over its `← dBm` / `→ dBm` columns with the serial and, in small print, the
  description (the serials had been squeezed into every dBm label, where they were cut off), and
  next to the two levels the marker of the configured receiver - `◉` for the one the device is
  set to, `○` for the others; clicking a marker opens `setBidcosInterface` on that gateway. In
  that dialog the bold row is now the configured receiver; it was the one heard best, which is
  still named under the table. HmIP and Wired have no receivers and show none of this.
- **VirtualDevices: the grid lists what the header counts** (#143). A filter typed
  into a column of the device grid outlived the switch to another interface: the reporter's 31
  groups were counted in the popup, hidden by a filter typed for BidCos-RF addresses, and the
  empty grid said the interface had reported nothing. The column filters and the scroll position
  now belong to the interface they were typed for and are cleared on a switch, the device grid
  drops its selection with them, and while a filter hides rows the count says "Showing 0 of 31"
  and the grid says that no row matches, with a button to clear the filter - in every grid that
  has a filter row. The groups themselves were never the problem: 31 of them in the exact shape
  a CCU3 sends render in the component test, and one goes through the real XML-RPC path in the
  backend and e2e suites.

### Known issues

- The receiver names, the header row and the marker have met hm-simulator's one interface and the
  demo data; a CCU with a LAN gateway has not shown them yet. The VirtualDevices fix reproduces
  the reporter's screenshot in a test, not on his CCU.
- #140 (umlauts in the addon overview) and #141 (no feedback when an addon update has finished),
  both reported against the CCU addon on OpenCCU, are open and not in this release.
- Everything under beta.6's "Known issues" still applies.

## [3.0.0-beta.6] — 2026-09-08

Rooms and functions - in the grids, in a dialog, and on a CCU straight from ReGa - plus the
reworked HmIP service-message suppression, and the Docker cookie question answered.

- **Rooms and functions can be edited**. The device and channel grids gain a
  _Rooms_ and a _Functions_ column; select rows and use _Assign to room_ / _Assign to function_
  (toolbar or context menu) to put them into, or take them out of, a node - one write for the
  whole selection. A filter by room and by function sits above the grid; a floor - a room with
  rooms below it - matches everything under it. The new _Rooms and functions_ dialog adds,
  renames, moves and deletes nodes and lists what is still assigned before a non-empty node
  goes. Beside the interface mark a small indicator says where names and rooms come from (this
  profile, an openccu-lite box, or ReGa) and whether the store answers and takes writes; the
  settings dialog has a _Names and rooms_ section for the provider choice and the API token.
- **Rooms and functions on a CCU come from ReGa**. With ReGa switched on and no
  openccu-lite box, the rooms and functions are the CCU's own - read and written through ReGa's
  objects, so what is assigned here is what the WebUI shows, and the other way round. ReGa's
  rooms are a flat list: the dialog says so and offers no floors there. A ⟳ in the dialog reads
  the CCU's lists again (ReGa announces no changes by itself). `metaProvider` accepts `rega` to
  insist on it. Tried against a CCU3 (firmware 3.89.8) on 2026-09-08: create, rename, assign,
  read back, remove and delete all did what ReGa's own objects then showed; the roadmap archive
  has the run. Found there and fixed: the rooms and functions a CCU comes with are stored under
  translation keys (`roomKitchen`), which the WebUI translates on display - the list here now
  shows them the same way (German, or English when the profile's language is English).
- **The Docker image's cookie default is decided:** the image keeps
  `HMM_ISSUE_COOKIE=true`, and the host now prints one warning line at start whenever it hands
  the token cookie to every browser on a non-loopback bind - whoever reaches that port is in -
  with the three ways to lock it down. `HMM_ISSUE_COOKIE=false` silences it.

- **HmIP service-message suppression, reworked after a look at beta.5.** The
  _Service messages_ box on top of the VALUES dialog is gone. Instead, the paramset dialog of
  channel 0 on an HmIP interface shows a _suppressed_ checkbox per service parameter inside the
  parameter table: in the MASTER dialog as rows of their own at the end (the parameters live in
  the VALUES paramset), in the VALUES dialog on the datapoints' own rows. A checkbox sends nothing;
  _Apply_ under the table opens the write preview with the exact `suppressServiceMessages`
  calls, one per changed checkbox, and sends them on confirmation. The service-messages tab has a
  _Suppress_ / _Unsuppress_ action per row on HmIP. The RPC console draws the argument form for
  `suppressServiceMessages` and `getSuppressedServiceMessages` once the interface lists them.
- **Removed: the "quiet mode" of the service-messages tab** (#102's bell button). It only muted
  the toast for a new message and was stored in the browser; Homematic has no such state for a
  service message, and the suppression above is what the interface really offers.

- **Fixed (found by the e2e suite before the tag):** with ReGa switched on but not answering the
  rooms-and-functions script - hm-simulator's ReGa, or a ReGa that runs no script - the automatic
  choice took ReGa as the store anyway, showed it as unreachable, and a rename never reached the
  CCU. `auto` now falls back to the profile's store after a failed first read (`metaProvider:
rega` still insists), and a rename goes through the name service for every object the ReGa store
  does not hold. And the _PARAMSETS_ column no longer shrinks with the window: the new _Rooms_ and
  _Functions_ columns had squeezed it until the VALUES button sat under the next cell.

### Known issues

- **Not seen on hardware yet:** the suppression checkboxes and the per-row action have
  only met the demo transport - no real HmIP server has answered `getSuppressedServiceMessages`
  here - and `ROUTING_TABLE` has not been read from a real router. The rooms and functions dialog was not clicked through against a CCU; the ReGa provider behind it was.
- **ReGa behind the CCU's firewall:** a desktop or Docker install reaches ReGa's port 8181 only
  from a network the CCU's firewall lists (`restricted` is the CCU's default for that port). The
  header's indicator then says ReGa did not answer, and rooms and functions stay in the profile.
- A `°` from `rfd` or CUxD over **BIN-RPC** still arrives as U+FFFD (`binrpc@4.2` decodes strings
  as UTF-8); addon and CUxD paths only.

## [3.0.0-beta.5] — 2026-09-08

The first beta that talks to the HmIP addendum, and a smaller change for a box.

- **HmIP service messages can be suppressed.** The VALUES dialog of a channel on an HmIP
  interface shows a _Service messages_ section: one checkbox per service datapoint (`UNREACH`,
  `LOWBAT`, the `ERROR*` family…), _Suppress all_ / _Unsuppress all_, backed by eQ-3's
  `getSuppressedServiceMessages` and `suppressServiceMessages`. A suppressed message is one
  whose parameter reports a value that raises none — the CCU shows it as inactive. An interface
  that does not offer the methods (BidCos, Homegear) shows nothing. Not yet tried against a
  real HmIP server; the demo transport has no such method.
- **An HmIP router's routing table, as a graph.** Opening `ROUTING_TABLE` on a device with the
  router module enabled draws the router in the middle, its neighbours and next hops on a ring,
  what is routed through them outside, hops and RSSI on the edges, static routes dashed, with the
  full table underneath. Read once when the dialog opens: every read goes to the device over the
  air. Not yet seen with a real router.
- **`127.0.0.1` is offered as a callback address.** On an openccu-lite box the interface
  processes bind the loopback only, so for the Homematic Manager running on the box it is the
  one address they can call back; it was never in the list. Appended last, so nothing that took
  the first candidate changes.
- **Fixed:** a name written to a metadata store may no longer contain control characters
  (openccu-lite refuses them; the store now says so before the box does).

## [3.0.0-beta.4] — 2026-09-06

- **Fixed:** stopping the backend did not wait for the metadata detection, so a store that
  finished loading afterwards could write a cache file back into a profile directory its owner had
  already deleted. Nothing a user would have seen, everything CI saw: three unrelated suites failed
  with `ENOTEMPTY` on 3.0.0-beta.3, whose npm package was therefore never published.

## [3.0.0-beta.3] — 2026-09-06

Rooms and functions, and openccu-lite.

- **Rooms, functions, floors — and any other taxonomy you make.** The Homematic Manager now keeps a
  taxonomy of its own in the profile (`meta.json`), so a user on Homegear, on a bare `rfd` or on
  the desktop has one for the first time. It is reachable through the API today; the grid column,
  the "assign to room" of a multi-selection and the tree dialog follow in a later beta.
- **[openccu-lite](docs/openccu-lite.md) support.** On that CCU firmware without ReGaHSS, names,
  rooms and functions come from the box's metadata store and are **written back** to it: a rename
  in the grid, a new room, a channel moved into one. A change made anywhere else on the box is in
  the grid within a second, over the box's change stream. Which store is used is decided at
  runtime by one call (`GET /api/meta/v1/version`) on the host that is configured — a profile that
  moves between a CCU and a box needs no edit, and on a CCU nothing about ReGa changes.
- **The addon's login on openccu-lite** (`--auth-mode occulite`, the default there): the box's
  shell hands the addon the user's session, the addon checks it against the box and takes it from
  there; there is no second login page, because the users are the box's. Reads use the box's
  read-only local token, writes use that user's session — so a rename is attributed to a person.
  The ReGa login on a CCU is untouched.
- Off the box (desktop, npm, Docker) the store needs an API token from the box's _Users_ page,
  pasted into the connection settings; without one the app runs on its own names and says so.
- New connection options: `metaProvider` (`auto`, `local`, `occulite`), `metaToken`, `metaUrl`.
- **Fixed:** a connection option added by a newer version was silently dropped when the profile was
  loaded or saved, because the connection is rebuilt field by field. Found while testing this.

## [3.0.0-beta.2] — 2026-09-06

The second public pre-release, cut from `master`. Everything of beta.0 plus:

- No "unknown method setReadyConfig" notices at start: the callback every interface process sends
  after `init` is known now, and a genuinely unknown method is reported once per session.
- The RPC log drawer takes half the window and can be dragged; the page itself never scrolls any
  more, only the grid inside a tab, and the header stays put (the app shell bounds itself to the
  viewport instead of trusting its mount element).
- The settings dialog is grouped into titled sections (connection, callback, interfaces, ReGa,
  behaviour) in a two-column form; version, device data and licence sit at its foot.
- A GitHub icon in the header opens the project page; the "?" menu and the About dialog are gone.
- beta.1 (not released): the two fixes above for the start-up notices and the drawer.

## [3.0.0-beta.0] — 2026-09-06

The first public pre-release of the rebuild, for testers: install with
`npm install -g homematic-manager@next`, the addon packages and the desktop installers from the
GitHub release, `ghcr.io/hobbyquaker/homematic-manager:3.0.0-beta.0`. Everything below is what
3.0.0 will contain; "Known issues" is what is still open at the beta.

**A complete rebuild.** The 2.7.1 code (Electron 4 from 2019, jQuery, free-jqgrid, no tests) was
replaced by a tested TypeScript core, a Svelte 5 user interface and a Node backend. The tabs, grids,
dialogs and workflows are deliberately the same as 2.7 — the implementation changed, not the design.
The 2.7.1 sources stay under `legacy/` for reference until 3.0 ships.

Development runs on `master` with the `3.0.0-beta.n` counter. **3.0.0-beta.0 is a
published pre-release** (2026-09-06) with the desktop installers, the CCU addon packages and the
Docker image; the beta's npm package follows. What a 2.x user should read first is
[docs/migration-from-2.x.md](docs/migration-from-2.x.md).

### Delivery: four install types instead of one

2.x was a desktop app. 3.0 runs the same backend and the same UI in four places, sharing one
`config.json` format so a user can move between them:

- **CCU addon** for CCU3 firmware ≥ 3.61.5, ELV-Charly and OpenCCU, in three architectures
  (`armv7l`, `aarch64`, `x86_64`) — on the CCU itself, behind its own lighttpd, opened from
  _Systemsteuerung_, with no address to configure and no port to open.
- **Desktop app** for Windows 10+ (x64, arm64), macOS 12+ (universal — Apple Silicon, #139) and
  Linux glibc 2.31+ (x64, arm64) [#115].
- **npm package** with `--install`, which creates a system user, a hardened systemd unit and a state
  directory, with a Proxmox LXC as the recommended server deployment.
- **Docker image** for `amd64`, `arm64` and `arm/v7`.

**32-bit ARM desktop builds are gone**: Electron 44 publishes no `linux-armv7l` binary. Such a
machine runs the CCU addon or the npm package, both of which are plain Node [#115, #139].

The **npm package is `homematic-manager`** — the name 2.x had on npm. `npm install -g
homematic-manager` used to give the 2.x desktop app and now gives the server; the desktop app is an
installer from the release. The 1.x versions under that name stay deprecated, and until 3.0.0 moves
the `latest` tag a pre-release has to be asked for by name: `npm install -g homematic-manager@next`.

### Safety: the paramset write path

This is the change with the largest consequence, and it comes out of a measurement on real hardware
(the study is [docs/config-pending.md](docs/config-pending.md)).

- **`putParamset` sends only changed, validated parameters**, and every write shows a preview of the
  exact `putParamset(address, paramset, struct)` call first, with a reason for every parameter that
  was dropped [#98].
- **Multi-apply is restricted to channels with an identical paramset description.** 2.x matched by
  channel _type_, and `MAINTENANCE` has 23, 21 or 9 MASTER parameters depending on the device.
  Channels that do not qualify are listed with the reason instead of being silently included [#98].
- **Every write is read back**, because `rfd` answers `ok` to writes it silently ignores (a `FLOAT`
  sent as a plain integer) or clamps (an `INTEGER` above `MAX`).
- **The two meanings of `CONFIG_PENDING` are distinguished**: a BidCos device with a queued
  configuration that will take it at its next wake-up, versus an HmIP channel that rejected
  something. Only the second gets a repair action.
- **`devices.repairConfig`** dry-runs first, lists the corrections it can make, offers the
  BidCos-only recoveries (`clearConfigCache`, `restoreConfigToDevice`, `determineParameter` — all of
  which answer `-1` on hmipserver) and says plainly when a channel is beyond repair and needs
  re-pairing.
- **ENUM values are sent as their index** everywhere. Both interface processes were measured to
  accept both encodings and to read back the index, so an enum no longer looks changed on every
  write.

### Devices

- The 2.7 grid with its channel sub-grid, device images, decoded flags, `RX_MODE` and `SUBTYPE`
  columns with the rules of 2.x (`SUBTYPE` on HmIP only, `RX_MODE` not on BidCos-Wired).
- The firmware column's update button really disappears when the update has arrived [#95, #113].
- Rename (device, `:0` and optionally every channel), delete with the two flag dropdowns, replace
  through `listReplaceableDevices`, `restoreConfigToDevice`, `clearConfigCache` and repair.
- `reportValueUsage` over a whole selection of channels [#18, PR #138].
- Naming a device right after it pairs [#24].
- BidCos install mode with mode, serial and **temporary key** [#20]; `searchDevices` on
  BidCos-Wired; HmIP with SGTIN and key or key server; a QR scanner that works more than once,
  loaded lazily and started only on request [#112]. The scanner says that it needs https instead
  of failing inside the decoder — a browser hands out no camera on a plain-http page.
- A link count per channel, and "create a link as sender / as receiver" straight from the channel
  sub-grid [#25].
- An **unreach counter per device**, edge-triggered and persisted per CCU, plus an opt-in automatic
  `STICKY_UNREACH` acknowledgement [#26].
- **Smoke-detector teams** on BidCos through `listTeams` / `setTeam` [#97]. (This entry once said
  HmIP smoke groups were built through the group process on `/groups`, outside the RPC catalogue.
  That was wrong: they are eight MASTER parameters of the detector's smoke channel, and the
  _Unreleased_ section above has them.)

### Paramset editor

- The control for each parameter is decided from the description alone, with the generated device
  metadata layered on top: display order, conditional visibility, option presets, cross-validation,
  labels, enum value names and help texts.
- "Not used" / "infinite" comes from the parameter's own `SPECIAL` entry instead of the hard-coded
  111600 s, which was the BidCos-RF value and wrong on BidCos-Wired (16383000 s) and elsewhere
  [#96].
- A `100%` unit is a fraction on the wire and a percentage on screen.
- `VALUES` has the per-datapoint `setValue` back.
- **Five device-specific editors** on a plug-in point above the generic form: the heating week
  programme (four naming shapes recognised from the description, including the 24-slot
  `TIMEOUT`/`TEMPERATUR` shape a Max! thermostat answers through Homegear) [#100], the HmIP
  switching programme, blind and shutter calibration in seconds beside the raw value, duration
  pickers for every base/factor and HmIP unit/value pair, and plain names for enum values the
  description only knows as numbers. A checkbox shows the raw parameters as well.

### Links

- The grid with both device images and the defective mark the WebUI uses [#79].
- Add through the role matrix, live as the sender selection changes.
- Remove a whole selection at once [#80].
- Play short and long on BidCos-RF only; `setLinkInfo` [#82].
- The link paramset editor with the easy-mode profiles of the receiver/sender pair, the sender's full
  option list with only the profile's _fixed_ parameters greyed out, an expert view that shows
  everything immediately [#105], and `UI_HINT` written on apply so the CCU's own WebUI does not call
  the link "expert".
- **Easy modes for every HmIP receiver** and for WINMATIC, from pinned openccu-data artifacts: 3521
  link profiles over 725 receiver/sender combinations [#50, #22].
- **A name and a description per pair** of a multi-link, instead of one name for the whole set
  [#87].
- **Link profile templates**: a tuned profile saved under a name and applied to another link of the
  same receiver/sender kind. Only templates whose paramset description is identical are offered,
  and applying one fills the form and writes nothing [#21].
- **Changes across several links (and paramsets) staged and written with one Apply** [#124]: a
  review dialog over the paced write queue with progress and cancel; a failed entry keeps its
  reason and stays in the set.

### Radio (RSSI)

- The gateway grid with a receive/send pair per gateway and a peer sub-grid.
- The HmIP matrix built from `RSSI_DEVICE`/`RSSI_PEER` events against the access point.
- "Heard best by" per device [#69].
- `setBidcosInterface` reads the assignment out of the device's own `INTERFACE` and re-reads it
  afterwards, so no interface is falsely marked active while roaming [#122].

### Service messages and events

- Acknowledge one or all — only `STICKY_UNREACH` and `SABOTAGE` can be acknowledged, and the button
  says so when it is off. Where ReGa is available the acknowledgement is also written there, so the
  CCU's own WebUI stops showing the message [#94].
- **Toasts and an RPC log drawer instead of the modal pop-up** [#77], with a persisted quiet mode
  [#102].
- The event view has two filter boxes, a pause that freezes the view, and a per-device counter,
  which is what makes it useful for duty-cycle hunting [#129].

### RPC console

- A generated argument form for the whole 51-method catalogue: struct rows for a paramset, checkboxes
  for a bit field, a select for a fixed value set, the interface's addresses as a datalist [#27].
- The exact tuple is printed above the form, so `device:channel` cannot be lost between the field and
  the call [#136].
- A history that refills the form, and the raw response including faults.

### Configuration and startup

- **The endless "loading"** on a slow or partly reachable CCU is gone: the interface manager has an
  init / ping watchdog / re-init handshake, and the port probe runs in the background and never
  blocks the UI [#121, #126, #134, #93].
- **2.7.1 not starting on Windows 10/11** is answered by the new Electron host [#132, #133]; macOS
  Sonoma likewise [#137].
- **A configuration change no longer restarts the app.** 2.x saved the file, called `app.relaunch()`
  and killed the process; the backend reconnects instead and the open tab survives.
- **Quitting waits for the backend** to de-register its callbacks at the interface processes, bounded
  to eight seconds, instead of racing a 15 s timer against `process.exit(0)`.
- CCU discovery over UDP as a button in the settings dialog.
- **User-defined extra interfaces** (name, host, port, protocol, path) with validation [#135];
  CUxD and VirtualDevices are configured explicitly instead of only being port-probed [#128].
- **ReGa is optional**: a system without it works fully on locally stored names and shows a
  status indicator. A ReGa 401 no longer crashes the app [#127]. Where it is there it can also
  confirm new devices in the inbox [#54].
- **An interface whose port refuses backs off** from 15 seconds to five minutes with one notice per
  outage, is marked as not present in the header, and stops filling the log. BidCos-Wired is
  enabled in the default interface list and does exactly this on every system without a wired
  gateway.
- **The web host and the addon de-register from the interface processes while no browser is
  connected** and re-subscribe on the next page load (`init('')` after five minutes). Default
  on for the addon, the npm install and Docker, off in the desktop app, and configurable with
  `--idle-unsubscribe` / `HMM_IDLE_UNSUBSCRIBE`.
- Per-interface host, port, TLS and authentication [#106].
- **The CCU addon can ask for a CCU login**: the button in _Systemsteuerung_ opens the app
  directly as before, but a bookmark straight to `/addons/hmm/` gets a login page checked against
  the CCU's own users, with a session cookie, a logout, and five failed attempts a minute before
  the CCU is asked no further. Off by default, switched on from the addon's own settings page.
- Unhandled errors are always logged, not only when `showUnhandled` was set, and the dialog appears
  once rather than once per error.

### Interface, language and appearance

- **The whole UI is German and English**, with plurals and interpolation, switchable at runtime
  [#119, #29, #28, PR #130]. Turkish easy-mode strings are kept as a fallback locale.
- **Dark mode** follows the OS setting by default, with a manual switch that is remembered; every
  colour that carries meaning (RSSI classes, service-message severity, connection marks) is asserted
  in both themes.
- Cut, copy and paste work on Windows and Linux. 2.x built its Edit menu from macOS-only `selector:`
  strings, so those three items did nothing anywhere else.
- There is a View menu (reload, developer tools, zoom) and a Help menu with the issue tracker and the
  log folder.
- Device pictures come from the connected CCU with a local cache, and a small bundled webp subset
  answers for installations without one (Homegear, a bare `rfd`).

### Updates and releases

- The updater **downloads nothing and installs nothing without being asked**: it notifies, the user
  asks for the download, the user confirms install-on-quit. It can be switched off through
  `host.json` or `HMM_DISABLE_AUTO_UPDATE`. The "install update" exception is gone [#90].
- Every release artefact ships a **CycloneDX 1.6 SBOM** and a signed GitHub attestation, so
  `gh attestation verify` works offline against a downloaded file. The SBOMs list the runtime
  that is not an npm dependency — Electron with its Chromium, Node and V8, the bundled Node and
  Alpine packages of the addon, the base image of the Docker build — so a CVE in one of them is
  searchable per release.
- Release notes are generated from the commits [#66].

### Removed

- **The "prefer BIN-RPC" option** and any protocol choice in the settings dialog. No CCU listens for
  BIN-RPC on the LAN: `rfd` and `hs485d` take it on the loopback (32001/32000) and the public ports
  2001/2000 are lighttpd's XML-RPC proxies. Off the CCU everything built-in is XML-RPC; BIN-RPC
  remains for the addon's local mode and for CUxD on 8701.
- **Support for the HVL addon** — the project is dead [#123].
- **Homegear-specific code**, including the `setName` special case. Homegear keeps working through
  the generic XML-RPC path where it behaves like a CCU [#41, #59, #60, #100, #106].
- **32-bit ARM desktop builds** (see above).
- The 2015 easy-mode conversion, the bundled 34 MB of device images and the hand-maintained string
  table, all replaced by pinned openccu-data artifacts. No receiver type and no sender combination
  was lost; 832 of 837 shared profiles are parameter-identical, and 10 profiles, 1 parameter and 4
  fixed values differ because the CCU's own data moved on since 2015.

### Migration from 2.x

- On the very first start the 2.x configuration is imported **once** — CCU address, TLS,
  authentication, language, RPC pacing, RPC log folder and callback address — from
  `%APPDATA%\hm-manager\config`, `~/Library/Preferences/hm-manager/config` or `~/.hm-manager/config`.
  The 2.x caches are discarded on purpose, and 2.x itself is left untouched.
- Details, and everything that changed in behaviour, in
  [docs/migration-from-2.x.md](docs/migration-from-2.x.md).

### Licence

- The 3.0 code base is **AGPL-3.0-or-later**; 2.x was GPL-3.0. The 2.x sources under `legacy/` keep
  the contributions of others and stay **GPL-3.0-or-later**, which GPLv3 section 13 lets the AGPL
  work combine with. The generated device data under `data/dist/` is eQ-3 data and stays under the
  **Homematic Software License 2.0** — see [data/NOTICE.md](data/NOTICE.md).

### Known issues

- A `°` from `rfd` or CUxD over **BIN-RPC** arrives as U+FFFD: `binrpc@4.2` decodes strings as UTF-8.
  This affects the CCU addon and CUxD, not the XML-RPC path; the fix is a one-line change upstream.
- The **Docker image issues its session cookie on a non-loopback bind** (`HMM_ISSUE_COOKIE=true`),
  so whoever reaches the published port is in. This is still an open question and
  [docs/install-docker.md](docs/install-docker.md) names three ways to lock it down; the warning line
  the recommendation asks for is not implemented yet.
- The **beta.0 desktop build** shows harmless "unknown method setReadyConfig" notices at start and
  an RPC log drawer that lengthens the page; both are fixed on `master` (beta.1) and ship with the
  next tag.

### Not in this rebuild yet

Automatic best-interface assignment [#69 shows the information, it does not act on it]; HmIP
smoke-detector groups [#97 — this once claimed they are built through the group process on
`/groups`, outside the RPC catalogue; they are MASTER parameters of the smoke channel, and the
_Unreleased_ section above has them]; CCU-Jack as a pre-defined interface [#135 — it serves
XML-RPC on `/RPC3` of port 2121, so a user-defined interface reaches it, but no CCU-Jack was
available to verify that against]; and the extended set of device-specific editors (universal light
effects, RGBW/dual-white, alarm panel, the ESI energy meter, door locks).

[4.1.0-rc.3]: https://github.com/hobbyquaker/homematic-manager/compare/v4.1.0-rc.2...v4.1.0-rc.3
[4.1.0-rc.2]: https://github.com/hobbyquaker/homematic-manager/compare/v4.1.0-rc.1...v4.1.0-rc.2
[4.1.0-rc.1]: https://github.com/hobbyquaker/homematic-manager/compare/v4.1.0-rc.0...v4.1.0-rc.1
[4.1.0-rc.0]: https://github.com/hobbyquaker/homematic-manager/compare/v4.0.4...v4.1.0-rc.0
[4.0.4]: https://github.com/hobbyquaker/homematic-manager/compare/v4.0.3...v4.0.4
[4.0.3]: https://github.com/hobbyquaker/homematic-manager/compare/v4.0.2...v4.0.3
[4.0.2]: https://github.com/hobbyquaker/homematic-manager/compare/v4.0.1...v4.0.2
[4.0.1]: https://github.com/hobbyquaker/homematic-manager/compare/v4.0.0...v4.0.1
[4.0.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.11.1...v4.0.0
[4.0.0-beta.2]: https://github.com/hobbyquaker/homematic-manager/compare/v4.0.0-beta.1...v4.0.0-beta.2
[4.0.0-beta.1]: https://github.com/hobbyquaker/homematic-manager/compare/v4.0.0-beta.0...v4.0.0-beta.1
[4.0.0-beta.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.11.0...v4.0.0-beta.0
[3.11.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.11.0...v3.11.1
[3.11.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.10.1...v3.11.0
[3.10.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.10.0...v3.10.1
[3.10.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.9.1...v3.10.0
[3.9.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.9.0...v3.9.1
[3.9.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.8.0...v3.9.0
[3.8.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.7.1...v3.8.0
[3.7.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.7.0...v3.7.1
[3.7.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.6.1...v3.7.0
[3.6.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.6.0...v3.6.1
[3.6.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.5.1...v3.6.0
[3.5.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.5.0...v3.5.1
[3.5.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.4.2...v3.5.0
[3.4.2]: https://github.com/hobbyquaker/homematic-manager/compare/v3.4.1...v3.4.2
[3.4.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.4.0...v3.4.1
[3.4.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.3.0...v3.4.0
[3.3.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.2.3...v3.3.0
[3.2.3]: https://github.com/hobbyquaker/homematic-manager/compare/v3.2.2...v3.2.3
[3.2.2]: https://github.com/hobbyquaker/homematic-manager/compare/v3.2.1...v3.2.2
[3.2.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.2.0...v3.2.1
[3.2.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.1.5...v3.2.0
[3.1.5]: https://github.com/hobbyquaker/homematic-manager/compare/v3.1.4...v3.1.5
[3.1.4]: https://github.com/hobbyquaker/homematic-manager/compare/v3.1.3...v3.1.4
[3.1.3]: https://github.com/hobbyquaker/homematic-manager/compare/v3.1.2...v3.1.3
[3.1.2]: https://github.com/hobbyquaker/homematic-manager/compare/v3.1.1...v3.1.2
[3.1.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.1.0...v3.1.1
[3.1.0]: https://github.com/hobbyquaker/homematic-manager/compare/v3.0.1...v3.1.0
[3.0.1]: https://github.com/hobbyquaker/homematic-manager/compare/v3.0.0...v3.0.1
[3.0.0]: https://github.com/hobbyquaker/homematic-manager/compare/2.7.1...v3.0.0
[3.0.0-beta.33]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.33
[3.0.0-beta.32]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.32
[3.0.0-beta.31]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.31
[3.0.0-beta.30]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.30
[3.0.0-beta.29]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.29
[3.0.0-beta.28]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.28
[3.0.0-beta.27]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.27
[3.0.0-beta.26]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.26
[3.0.0-beta.25]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.25
[3.0.0-beta.24]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.24
[3.0.0-beta.23]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.23
[3.0.0-beta.22]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.22
[3.0.0-beta.21]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.21
[3.0.0-beta.20]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.20
[3.0.0-beta.19]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.19
[3.0.0-beta.18]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.18
[3.0.0-beta.17]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.17
[3.0.0-beta.16]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.16
[3.0.0-beta.15]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.15
[3.0.0-beta.14]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.14
[3.0.0-beta.13]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.13
[3.0.0-beta.12]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.12
[3.0.0-beta.11]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.11
[3.0.0-beta.10]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.10
[3.0.0-beta.9]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.9
[3.0.0-beta.8]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.8
[3.0.0-beta.7]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.7
[3.0.0-beta.6]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.6
[3.0.0-beta.5]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.5
[3.0.0-beta.2]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.2
[3.0.0-beta.0]: https://github.com/hobbyquaker/homematic-manager/releases/tag/v3.0.0-beta.0
