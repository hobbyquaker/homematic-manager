# End-to-end tests of the web host

One spec per workflow of the feature inventory in
[`docs/analysis-2026-09.md`](../../../../docs/analysis-2026-09.md) §2.1, driving the real UI in
chromium against the real backend and an in-process
[hm-simulator](https://github.com/hobbyquaker/hm-simulator). Nothing is mocked below the browser:
the WebSocket, the XML-RPC and BIN-RPC clients, the callback servers, the caches, the write queue
and ReGa are all the ones that ship.

```sh
npm install --no-save ../hm-simulator     # once; the package is not published yet
npx playwright install --with-deps chromium
npm run build                             # the host serves the *built* UI bundle
npm run test:e2e
```

`npm test` does not build the UI, which is why `npm run build` is a separate step here and a
separate step in `ci.yml`. Every `npm install` prunes the unsaved hm-simulator, so it has to be
re-installed after one.

## What is where

| Spec | Workflow |
| --- | --- |
| `connect.spec.ts` | connect, pick an interface, see the devices and open the channel sub-grid |
| `rename.spec.ts` | rename a device, through ReGa; open the dialog by a double click on a device or channel name, by F2, and by a double tap on a touch screen (task 46) |
| `copy.spec.ts` | the copy button of name and address cells: the full name of a cut-off cell and the address onto the clipboard, without selecting the row, renaming or widening the column; Tab, Enter and Space in the Funk grid without its dialog; the copy without the Clipboard API; always shown and tapped on a touch screen (task 47) |
| `paramset.spec.ts` | edit a paramset, preview it, write it - and write *only* what changed; a paramset button only where the row lists the paramset and it has parameters, and SERVICE on devices only (B-33) |
| `multiApply.spec.ts` | multi-apply refuses a channel on another firmware (#98) |
| `links.spec.ts` | add a link, edit its paramset, remove it again |
| `serviceMessages.spec.ts` | a message arrives, is acknowledged and goes away; an HmIP message suppressed from its row and lifted again (task 26); a device out of reach, on low battery and back, the tab's count following (task 78) |
| `events.spec.ts` | live events, the two filters, pause and catch up |
| `console.spec.ts` | pick a method, fill the generated argument form, read the answer, see a fault; `getVersion`, `getMetadata` and rfd's missing `getLGWStatus` as measured (task 78) |
| `installMode.spec.ts` | open and close the install mode; name a device paired while the dialog is open (#24); a device with another system's key refused, its key asked for and paired, by install mode and by serial (task 76, on hm-simulator's `scriptKeyMismatch`) |
| `replace.spec.ts` | replace a device: the candidates `listReplaceableDevices` names, the old one gone on the interface; nothing to replace on HmIP (task 8, task 78) |
| `channelMode.spec.ts` | a blind receiver's MASTER form drawn by its `channelMode` metadata - shutter without the slat rule, blind or unset with it - on the HmIP-BBL of hm-simulator's lab fixture (task 75, task 78) |
| `noUpdate.spec.ts` | the UI served under `/addons/hmm/` in `local` mode, as the addon runs it, has no host bridge and shows no update strip, download, install or releases link, nor one in the settings dialog (task 54) |
| `settings.spec.ts` | the settings dialog, and the theme switch of D-22 in a real browser |
| `rssi.spec.ts` | the eight steps of the RSSI pill in the Funk grid, light and dark: fill, ink, bars, tooltip, no unit in the pill, nothing cut off by its column (#161) |
| `assign.spec.ts` | "Assign to room" as a list of checkboxes against the profile's own store seeded with 24 rooms: all of them at once in a 1080 px window without radios, one channel gains and loses a room (Enter on a box saves); two device rows with indeterminate boxes, all / none / as it was, only the changes written; the filter by keyboard without saving, Space, Escape without a write, and "New room…" assigned with Apply (task 49); a double click on a channel's or a device's Rooms cell opens the room dialog for that row, on the Functions cell the function dialog, and on ADDRESS nothing (task 85); the one dialog for the name, rooms and functions: both halves side by side with the double-clicked one focused, the name, a room and a function saved with one Apply, and the halves stacked inside a 360 px window (task 86) |
| `columns.spec.ts` | drag a grid column wider, fit it, keep it over a reload, reset it; the full text of a cut-off cell (#157); a column of the channel sub-grid, and the tooltip on keyboard focus (task 42); the Msgs column with two marks and the repair button at three window widths, resized, kept and reset (B-34); PARAMSETS with its buttons whole at three window widths, resized, kept, dragged down to its buttons with VALUES still clickable, and reset, and FLAGS on the Links tab and the suppress column resized, kept and reset (B-35) |
| `smokeGroups.spec.ts` | smoke groups in the device list (task 58) with a device set of its own: a BidCos team row with its detectors under it, the detectors' team column and the members dialog, a detector leaving its team and joining it again with `setTeam` (task 70); an HmIP smoke group created from the toolbar with one `GROUP_1` write per detector in the simulator's write log, its row and column, a member taken out with one `GROUP_1: false` write |
| `routers.spec.ts` | the HmIP routers (task 97) with a device set of its own: the device table marks the device whose router module is on and no other; the Radio tab's Routers view lists the router-capable devices (not the battery remote with only `ENABLE_ROUTING`), "1 of 2 route", a cancelled switch writes nothing, a confirmed one is one MASTER write of exactly `ROUTER_MODULE_ENABLED` on channel 0 in the simulator's write log; the Graph (task 98) draws every device at the access point until "Read routing tables" is clicked, then names the router that did not answer (hm-simulator has no `ROUTING_TABLE` paramset; the network drawn from a table that was read is covered by the component tests); screenshots light, dark and at phone width |
| `routingTable.spec.ts` | a routing table with 150 entries (`packages/ui/test/fixtures/routingTable150.ts`, the shape of a real one with invented devices), answered by the test on the page's WebSocket because hm-simulator has no `ROUTING_TABLE`: the dialog lists the devices by name with the graph below it, a chosen or pointed-at device is named with its next hop, `000000` is no device, entries that are not verified can be hidden in the dialog and on the page; on a phone the graph zooms within its box; nine routers, one without an answer and one still being read: the tables read so far are shown, each router has its state, and cancelling keeps them; the graph of all nine shows access points and routers only, a device found by the search with its routes, the duty cycle grows with each table and from 50 % on the button asks first; the same view on a phone; screenshots light, dark and at phone width |
| `groups.spec.ts` | the heating groups of openccu-lite (task 57) against `occuliteStub.ts`, a stand-in for the system's metadata and groups APIs: the Groups tab on VirtualDevices only, the list with type, virtual device and members by name; a group created with a member, its members changed as a whole (the unchanged name not sent), the other type's candidates and already-connected devices, the group deleted; and no tab at all on a CCU |

`fixtures.ts` holds the device set and the Playwright fixture. Each test gets its own host, backend,
simulator and profile directory, all on port 0, so the file runs in parallel and nothing leaks
between workflows. That costs about a second per test and buys independence.

## No screenshots

D-22 asks that both themes be legible, not that they be pixel-identical between runs.
`packages/ui/src/theme.test.ts` already asserts the part that can be asserted - every token exists
in all three places with a different dark value, no component hard-codes a colour, and the elements
whose colour carries meaning keep their semantic class. What `settings.spec.ts` adds is that the
switch is really wired to `document.documentElement` and to `localStorage` in a browser, and that
the two themes paint different backgrounds. A screenshot suite would add a maintenance burden and a
font-rendering flake per runner, and would not catch anything those two do not.

`rssi.spec.ts` writes two screenshots per theme into its output directory under `test-results/` (the
Funk grid with a pill per step, #161). They are there to be looked at, not compared: the spec's
assertions are the computed fill and ink, the bars and whether the pill fits its column.

## Without hm-simulator

Every spec asks `simulatorReady()` in a `test.beforeAll` and skips itself when the package is
missing, with one warning line (and a `::warning::` annotation under CI) so that a green run cannot
hide a suite that did not execute. `SIMULATOR_REQUIRED=1` turns the skip into a failure - the switch
to set in CI once hm-simulator 1.0 is published (roadmap task 5), and the one to set locally, where
it is installed.

## What the suite found

- **An omitted optional parameter arrives as `null` over the WebSocket.** `JSON.stringify([undefined])`
  is `[null]`, so `serviceMessages.list()` from the web UI asked the backend for the interface named
  `null` and got an empty list: the refresh button emptied a list the backend still had. Electron IPC
  uses the structured clone algorithm and does not have the problem, which is why no unit test saw
  it. Fixed in `Backend.#dispatch`.
- **hm-simulator 1.0 has no `setTempKey`**, so the temporary key of issue #20 cannot be exercised
  here; the call faults with "Invalid XML-RPC message" and the install mode never opens.
  `installMode.spec.ts` says so where it leaves the field out.
- **A write preview stays open when the read-back differs** from what was written. That is by
  design - the user is told that the interface answered `ok` and stored something else - but it
  means a spec has to close two stacked modals, innermost first.
