# Documentation

The user-facing documentation of the Homematic Manager. The starting point is the
[README](../Readme.md), which has the install matrix; this is the index of everything else.

## Installing

One page per install type. All four run the same backend and the same UI and share one
`config.json` format.

| Page | For |
| --- | --- |
| [install-addon.md](install-addon.md) | the **CCU addon** — CCU3 firmware ≥ 3.61.5, ELV-Charly, OpenCCU, in three architectures |
| [install-electron.md](install-electron.md) | the **desktop app** — Windows, macOS, Linux |
| [install-lxc.md](install-lxc.md) | the **npm package with a systemd service**, in a Proxmox LXC — the recommended server deployment |
| [install-docker.md](install-docker.md) | the **Docker image**, and what the CCU's event callback means in a container |
| [moving-between-installs.md](moving-between-installs.md) | taking a profile from one of those to another, and what does not travel with it |

Reverse-proxy examples for the two server install types, commented with what each one has to pass
through and why the token is still required behind it:

- [lighttpd-homematic-manager.conf](lighttpd-homematic-manager.conf)
- [nginx-homematic-manager.conf](nginx-homematic-manager.conf)
- [Caddyfile-homematic-manager](Caddyfile-homematic-manager)

## openccu-lite

- [openccu-lite.md](openccu-lite.md) — the CCU firmware without ReGaHSS: what the Homematic
  Manager does there, where names, rooms and functions come from and go to, how the addon's login
  works on it, what has no replacement, and what to configure off the box.

## Coming from 2.x

- [migration-from-2.x.md](migration-from-2.x.md) — where 2.x kept its configuration, what the
  one-time import takes over, what changed in behaviour and which issue each answers.
- [../CHANGELOG.md](../CHANGELOG.md) — everything that changed, grouped by what a user notices.

## Understanding what the app does to your devices

- [config-pending.md](config-pending.md) — the lab study of the paramset write path: what `rfd` and
  `hmipserver` really do with a bad `putParamset`, why a channel can end up permanently unwritable,
  which recoveries work on which interface, and what was **not** tested.
- [hardware-checklist.md](hardware-checklist.md) — what was actually run on real CCUs, per run and
  per box, with the results and what each pass found. Where a page here says "measured on
  hardware", this is the run it means.

## Building and contributing

- [../BUILD.md](../BUILD.md) — the monorepo, the scripts, the tests, the release workflows, the
  SBOMs and the lab scripts.
- [../AGENTS.md](../AGENTS.md) — where the working rules for this repository are kept.

## Releasing

For the maintainer; nothing here is run by an agent.

- [release-checklist.md](release-checklist.md) — the steps for a beta and for 3.0.0: the one-time
  setup, the version bump, the tag, the four independent release workflows and how to re-run one
  alone, verifying every asset's SBOM and attestation, publishing the draft, and the issue list to
  close with its comments.
- [announcement-3.0-beta.md](announcement-3.0-beta.md) — the draft of the forum post for the beta.

## Background

- The roadmap (tasks, the decisions **D-n**, the open questions **OQ-n**) and the reports of the
  finished tasks — where a page here says something was measured, that is where the number comes
  from — are kept outside this repository (see [../AGENTS.md](../AGENTS.md)).
- [analysis-2026-09.md](analysis-2026-09.md) — the analysis the plan is built on: the state of the
  2.x code, the feature inventory to preserve, the write-path problem, and the issue triage.
- The device metadata (where it comes from, how it is renewed, under which terms it may be used) moved to the
  package homematic-device-config on 2026-12-10: its `data/README.md` and `data/NOTICE.md`.
- [upstream/](upstream/) — the two library bugs found while building 3.0, as patches for `binrpc`
  and `homematic-xmlrpc`: what each one is, what was measured, and which repository and file it
  belongs in.

## Screenshots

`hmm1.png`, `hmm2.png` and `hmm3.png` in this directory are the ones the README shows, and
`hmm1-dark.png`, `hmm2-dark.png`, `hmm3-dark.png` are the same three in the dark theme, all
1280×800 in German. Since 3.1.2 they come from real devices rather than the demo fixture:
`hmm1` is the Devices tab with an HmIP-WRC2's channels open and `hmm2` a WRC2 → HmIP-BBL direct
link in easy mode, both from the addon on a lab installation; `hmm3` is the week programme of an
HM-CC-RT-DN, from the web host against [hm-simulator](https://github.com/hobbyquaker/hm-simulator)'s
fixture with the device's real paramset descriptions, because no thermostat was paired in the lab.
[`../tools/screenshots.mjs`](../tools/screenshots.mjs) (`npm run screenshots`) still takes the
earlier demo-mode set (`apps/web` in `--demo` mode); it overwrites these files unless given
`--out <dir>`.
