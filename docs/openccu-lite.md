# openccu-lite

[openccu-lite](https://github.com/hobbyquaker/openccu-lite) is a Homematic CCU firmware **without
ReGaHSS**. The radio stack is unchanged — `rfd`, `hs485d`, `multimacd`, `hmipserver` are the same
processes on the same ports — and everything above it is replaced: there is no ReGa DOM, no
HM-Script interpreter, no CCU WebUI and no JSON-RPC API. The box boots into a system UI that can
administer the hardware and install addons, and it installs a frontend from its catalogue to
configure devices. **The Homematic Manager is that frontend**, and the addon package is the same
one a CCU3 or OpenCCU installs (`hmm-ccu-<arch>-<version>.tar.gz`).

The box supplies what ReGa used to: a **metadata store** — friendly names, rooms, functions and any
other taxonomy the user makes — behind a small JSON API. On openccu-lite the Homematic Manager is
not a consumer of that store, it is its **editor**: renaming a device or a channel, creating a
room, moving a channel into it are writes to the box, and every other program on the box sees them
immediately.

## What works, and what it looks like

| | on a CCU / OpenCCU | on openccu-lite |
| --- | --- | --- |
| Devices, channels, paramsets, direct links, RSSI, service messages, events, the RPC console | XML-RPC / BIN-RPC to `rfd`, `hs485d`, `hmipserver`, with callback servers the CCU pushes its events to | through the system's **lite-rpc** — the requests over its web port, the events from a stream the app opens; no callback servers. **On the system** (the addon, since 3.4.0): with the addon's own token, by default; the direct connection to the interface processes over the loopback, callbacks included, stays selectable in the settings (see [below](#the-addon-on-the-box)). **From off the system** (a desktop, a server, Docker): with an API token, nothing to open in a firewall (see [below](#off-the-system-a-desktop-a-server-docker)) |
| Friendly names | ReGa when it is on, else this profile's own store | the box's metadata store; a rename is written there |
| Rooms, functions, floors | ReGa's own rooms and functions when ReGa is on (a flat list, no floors), else this profile's own store | the box's, as trees; shared with every other program on the box |
| The login of the addon | the WebUI session (`settings.cgi`), optionally a CCU user (`--auth-mode rega`) | the session openccu-lite's shell hands over (`--auth-mode occulite`) |
| Device images | fetched from the CCU | the bundled subset — the box has no `/config/img/devices/` |
| Heating groups (the `VirtualDevices` group devices) | shown and their paramsets edited; created, changed and deleted in the WebUI only — the group process has no RPC for it and its own pages need a WebUI session | the **Groups** tab of `VirtualDevices`: list, create, rename, add and remove members, delete — through the box's `/api/system/v1/groups`, with the same login as the metadata store; administrators only |
| Pairing an HmIP device | the three ways (SGTIN and key, SGTIN only through eQ-3's key server, any device) on every CCU alike | the same three — unless the system's key mode is _local_ and never asks the key server: then _SGTIN only_ is not offered and _any device_ pairs only a device whose key is stored on the system (the count is shown). Read from the system's `GET /api/meta/v1/version` (`hmip`) each time the dialog opens; no key leaves the system |
| System variables, programs, HM-Script | ReGa | **not available** — see below |

Nothing has to be configured for any of this. The Homematic Manager asks
`GET /api/meta/v1/version` on the host it is configured for, once per connection: an openccu-lite
box answers with `{"api":"meta","version":1,…}` and its store is used, a CCU answers 404 and
the rooms and functions come from ReGa when it is on (and answered), else from this profile. The
same grid columns, the same filter and the same dialog work against all three; the indicator
beside the interface mark says which one it is. A profile that is moved from one to the other and back needs no
edit — which is the point, because moving between OpenCCU and openccu-lite in both directions is a
supported operation of that project.

An openccu-lite system answers `http://` with a redirect to `https://`. The Homematic Manager follows
it and uses the `https://` address for everything it asks the system from then on. When the
system's certificate is not one the machine trusts — a LAN CA, or one the system made itself, the
common case — the settings dialog shows it under _Names and rooms_ (subject, issuer, validity,
SHA-256 fingerprint and the error) and offers _Trust this certificate_ and, where the system sent
its CA, _Trust the CA_. Until then it is not known whether the system is an openccu-lite, and the
store is this profile's. A trusted certificate holds under any name, an IP address included, until
it is renewed; a trusted CA covers renewals too, but then the host must be given by a name the
certificate carries.

## What has no replacement

Copied from openccu-lite's own porting guide rather than paraphrased, because these are the
answers that save a round trip:

- **System variables** and **programs**: there is no ReGa DOM. Users who need them run automation
  in Node-RED (RedMatic), Home Assistant, or whatever the box is bridged to. The Homematic Manager
  never had a variable or program editor, so nothing is missing here that used to be there.
- **`exec()` of HM-Script**, `dom.GetObject`, `system.GetSessionVarStr` from application code:
  gone. The Tcl form `rega_script` used by addon settings pages for the **session check** keeps
  working through openccu-lite's `tclrega.so` shim, and this addon's `settings.cgi` uses exactly
  that one call and no other. Since 3.0.0-beta.18 the settings page reads the gate's
  `X-Occulite-Session` first, confirmed with `GET /api/auth/v1/state`, and needs no
  `?sid=` on openccu-lite at all; the shim answers the `?sid=` of older shells as before.
- **ReGa ids** (`dom.GetObject(1234)`): there are none. The identity of an object is its **ref**,
  `<interface>.<address>` — `BidCos-RF.XEQ0000001:1` for a channel, `HmIP-RF.0001D3C99C7D4B` for a
  device.
- **Service messages / alarms as ReGa variables** (40 and 41): interface-level state only. The
  Homematic Manager reads service messages from the interface processes anyway, so its list is the
  same on both firmwares; what it cannot do on openccu-lite is acknowledge the CCU's *own* alarm
  afterwards, because there is none.
- **The CCU WebUI's JSON-RPC API**: not present, and never used by this application.
- **The CCU's inbox** (issue #54, "confirm newly paired devices"): a ReGa concept. The option stays
  in the settings and does nothing on openccu-lite.

## The addon on the box

Install it from the box's catalogue (it is listed there as `hmm`) or upload the package for the
box's architecture on the addon page. The `update_script` is the same one a CCU runs; nothing in
the package is openccu-lite-specific. What the addon does differently is decided **at every start**
(the Config-Url at every install and every `rc.d/hmm info`) from the firmware's own markers: a
`LITE=` line in `/VERSION` (written next to `VARIANT=lite`), or openccu-lite's system service
`/usr/bin/occulited`. A CCU3 and OpenCCU have neither; since 3.0.0-beta.30 `VARIANT=lite` alone no
longer counts (the rule every addon for openccu-lite follows):

- **the login**: `--auth-mode occulite`. openccu-lite's shell opens the addon with the user's
  session on the URL (`?sid=@xxxxxxxxxx@`, the CCU convention), the addon checks that session
  against the box's metadata API and turns it into a session of its own. There is no login form of
  its own — the users are the box's — so a browser that arrives without a session is sent to the
  box's login. The token hand-over of `settings.cgi` keeps working unchanged next to it. Since
  3.0.0-beta.16 the addon also accepts the session openccu-lite's lighttpd gate passes as the
  `X-Occulite-Session` header on every request it lets through (the gate
  removes a copy a browser sent). The header is only a claim until `GET /api/auth/v1/state`
  confirms it, and the confirmation is kept for a minute; so a bookmark without `?sid=` opens the UI
  on an image that sets the header, and nothing changes on one that does not. The other two auth
  modes never read it, because a CCU's lighttpd passes a client's header through. Since
  3.0.0-beta.18 a confirmed header also comes **before** a `?sid=` on the URL: on current openccu-lite
  images what a shell puts there is the session's ten-character legacy alias, which the box's API
  refuses, so the header signs the request in and the `?sid=` only comes off the URL. A `?sid=` that
  cannot be an openccu-lite session is not asked about at all: anything but 26 characters of base32
  (the current session ids) or ten alphanumerics (before), and a ten-character one when the
  gate names a 26-character session.
- **the Config-Url**: on a CCU it is the Systemsteuerung button that opens the app, and the settings
  page is linked from the description. On openccu-lite the app has its own entry in the addon menu
  and the shell frames the Config-Url behind ⚙ and the *Settings* button, so there the install
  (`update_script`) and `rc.d/hmm info` name the settings page, `/addons/hmm/settings.cgi?cmd=config`.
- **the look**: inside the system's menu the app follows the system's theme, and since 4.0.3 the system's
  language, both at once when they are changed. The language setting of the app is disabled there; the
  choice stored in it applies when the app is opened in a tab of its own.
- **the settings page is for administrators** (since 3.0.0-beta.18): the settings page and
  `service.cgi` (start, stop, restart, status, the log view) want a session the box names as `admin`
  in `GET /api/auth/v1/state` - the gate's header, or where the box does not confirm it, the session
  id in `?sid=`. A `user` account, the session's legacy alias (which carries no role the addon can
  see) and the addon's token cookie get "Nur für Administratoren / Administrators only" and change
  nothing. Since 3.0.0 the same holds for `settings.cgi` without `?cmd=config`, the hand-over that
  issues the addon's token cookie: a session that is not an administrator's gets the same page and
  no cookie. The app's own entry in the addon menu is not affected. On a CCU and OpenCCU any WebUI
  session keeps its access.
- **the credentials for the store**: reads use the box's local token
  (`/usr/local/etc/occulite/local-token`, role `user`, read-only by design); writes use the session
  of the person looking at the page. A rename is therefore attributed to a user, and nothing
  renames a device unless somebody asked for it.
- **the interfaces** (since 3.4.0): through the system's **lite-rpc**, by default, with the
  **addon's own token** — the system mints it at every start from the scopes the addon's manifest
  declares (`api_scopes: ["rpc:admin"]`, the tier the app needs for pairing, deleting, re-keying and
  firmware) and hands it to the addon in `/run/occulite/addon-tokens/hmm.api`. One subscriber at the
  interface processes serves every program on the system, the events are replayed after a break,
  nothing is registered with `init`, and the callback ports are not used. The interface popup says
  *lite-rpc*. Every method the app calls is carried (lite-rpc checks a `system.multicall` per inner
  call, and an unknown method needs `rpc:admin`, which the addon has); only `init` is not, and the
  app does not need it there. The **direct connection** — XML-RPC/BIN-RPC on the processes' own
  ports with callback servers, as on a CCU — stays selectable in the settings dialog, *Interfaces on
  openccu-lite*: for CUxD, which lite-rpc does not carry, or for whoever wants the old way. **A
  profile that connected directly is moved to lite-rpc once**, at the first start of 3.4.0 or later
  that finds the token (`localRpc: "lite"` and `connectionMigrated: 1` in `config.json`); a choice
  made afterwards is never changed again, by any later version. Without the token — an older
  openccu-lite, or the same `/usr/local` moved to a CCU — the addon connects directly as before and
  says so in its log.

Nothing is written into `etc/hmm.env` for any of this. The auth mode has one line per firmware
there: `HMM_AUTH_MODE` is the CCU's and is not read on openccu-lite, `HMM_AUTH_MODE_LITE` is
openccu-lite's (`occulite` unless it says `token`) and is not read on a CCU — so the same
`/usr/local` can move between the two firmwares and each keeps its own choice, and the
`HMM_AUTH_MODE=token` every install from the CCU days carries does not keep the addon out of the
box's login after an upgrade. The addon's settings page
(`/addons/hmm/settings.cgi?cmd=config`) offers the two modes that fit the firmware it is running
on and writes that firmware's line.

## Off the system: a desktop, a server, Docker

The same detection applies wherever the Homematic Manager runs: point it at the system's address
and it finds the metadata API. An openccu-lite system never calls a remote client back, so from off the system the interfaces are not reached the CCU way. Since 3.0.0-beta.33 the
app uses the system's **lite-rpc** instead, through
[occulite-client](https://www.npmjs.com/package/occulite-client): every request goes to the
system's web port (`/api/rpc/v1/json/<interface>`) with an **API token**, and the events come
from a stream the app opens itself (`/api/rpc/v1/events`) — resumed after a break, re-read after
a restart of the system. No callback servers, no callback address, no ports to open on this
machine or to publish from a container; a system behind NAT or a VPN works as well as one next
door. The interface popup says *lite-rpc* and the system's address for such an interface.

**Getting the token** is one click on each side. In the settings dialog, *Test connection*
under the address says what is there (an openccu-lite system with its occulited version, a CCU,
nothing) and what the token in the profile is worth. *Pair with the system* under *Names and
rooms* asks the system for a token (openccu-lite's pairing): the app shows a six-digit code, the
system's **Status page** shows the same code to its administrators, and one click there approves
it. The token lands in the *API token* field, the system's certificate is trusted from then on,
and *Save & Restart* connects. The app asks for the access it needs — devices *administer*
(pairing, deleting, re-keying, firmware, links and paramsets), names *configure*, system
*configure* (heating groups) — and the administrator sees exactly that on the Status page. A
token made by hand on the system's *API tokens* page works too, pasted into the field; what it
may do is what its scopes allow (`rpc:read` for the grids, `rpc:operate` for `setValue`,
`rpc:configure` for paramsets and links, `rpc:admin` for the rest). A token from the days when
only the names came from the system (`meta:read` alone) shows the names and nothing else, and the
interfaces say so: pair, or grant the token more access on the system.

**What the token decides, per call.** A method the token may not call is refused per call, with
the missing scope in the error — the interface stays connected, the grids stay filled; it is not
a connection failure. The RPC console shows the refusal like a fault of the interface process.

**Without a token** the profile connects the CCU way, as before: the system's classic ports where
its owner switched them on (openccu-lite's classic mode), callbacks included. The metadata store
then answers `401` and the app runs with the names it has in its own store, says so in the
connection state, and tries again on the next reconnect. It never fails to start because a system
refused a credential.

**The system's clock.** The system keeps the time of every datapoint it stores (its state store):
the last report and the last change. The app shows them on such a connection, and on the system
itself when the addon reaches the interfaces through lite-rpc (its default since 3.4.0; with the
direct connection there are no such times).
A VALUES dialog says *since …* beside a value — its last change, the tooltip adds the last report —
and greys a value the system restored from its own file that no device has reported since the
system started (*restored*). While it is open it follows the channel's events, so a new value and
its time appear as the device reports them (a value being edited is left alone). The service-message list dates a message by the last change of its
datapoint instead of by the moment this app first saw it, so a restart of the app does not reset
it; the tooltip of the *Since* cell says whose clock it is — the system's, the CCU's (*Erste
Meldung*, on a CCU with ReGa) or this app's. The service-message marks in the device list say
the same time in their tooltip (*since …*, the system's clock) where the system dates the message.
The store keeps what the system chose to keep; a datapoint without a time there keeps this app's,
and a CCU's marks read as before.

**Two streams per token.** The app opens one stream for the events and one for the metadata
store; the system allows two per token. A second installation must pair on its own — never copy
a token between two of them, the second one gets `too-many-streams`.

`metaUrl` in `config.json` overrides the address the store is looked for at — for a reverse proxy
on a non-standard port, and for the integration tests. It is not needed for a normal installation.

## What is in the profile

| Key in `config.json` → `connection` | Meaning |
| --- | --- |
| `metaProvider` | `auto` (the default: probe once per connect, then ReGa when it is on and answered, else this profile), `local` (never probe, keep everything in this profile), `occulite` (insist on the box and say so when it does not answer), `rega` (insist on ReGa's rooms and functions; a flat list, no floors) |
| `metaToken` | the API token for an installation that is not on the system — from the pairing in the settings dialog, or made on the system's *API tokens* page. With it the interfaces are reached through lite-rpc; without it the CCU way |
| `metaUrl` | the box's base URL when it is not `http(s)://<host>` |
| `localRpc` | the addon on the system (`local`): `lite` (the default) reaches the interfaces through the system's lite-rpc with the addon's own token, `direct` the CCU way with callbacks. Read only where the system minted the addon's token |
| `connectionMigrated` | `1` once the one-time move of a `local` profile to lite-rpc has run; from then on `localRpc` is the user's and never changed by an update |

The `local` store is `meta.json` in the profile directory, next to `config.json` — the user's own
work, like the link templates, so `config.clearCaches` never touches it and
[moving a profile](moving-between-installs.md) takes it along. The box's last snapshot is cached in
the per-CCU cache directory instead, so a restart while the box is unreachable still shows names.

## For other integrations

The provider is deliberately readable as a reference: openccu-lite's format and API are implemented
in [`packages/core/src/meta/`](../packages/core/src/meta) (the document, its validation, the store
with every operation and its revisions, and `applyEvent` for following the change stream), and the
backend side in [`packages/backend/src/meta/`](../packages/backend/src/meta) (the three providers -
`local`, `occulite`, and `rega` over the CCU's script interface - the detection and the
credentials). The wire itself - the requests, the change stream, the certificate check - is
[occulite-client](https://www.npmjs.com/package/occulite-client), openccu-lite's own package for
programs that talk to such a system; a new integration should start there. Both halves run
openccu-lite's **conformance
corpus** — the contract between the Go implementation and this one — from
`packages/core/test/fixtures/meta/`, refreshed with `node scripts/sync-meta-fixtures.mjs
<checkout>`, and there is an integration test against a real `occulited` in
`packages/backend/test/occulite/`.

The normative documents are `docs/meta-format.md`, `docs/meta-api.md` and `docs/PORTING-PROMPT.md`
in the openccu-lite repository. Nothing here may diverge from them without a change there first.
