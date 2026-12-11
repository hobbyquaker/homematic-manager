# vendor

Packed tarballs of packages that are not on npm yet. The root `package.json` depends on the file; the workspaces that
import the package depend on `^<version>`, so switching to the registry later changes one line.

| File | Package | Packed from |
| --- | --- | --- |
| `homematic-device-config-0.1.0.tgz` | the device-configuration data, engine and form components, shared with lite-addon-devices | `openccu-lite/homematic-device-config` commit `cd5dfbca50cc72095026d49a44952cf84f2e037e` (`npm ci && npm pack` in a clean clone), sha256 `093dba48d58f4bb6d2889d6fa4f67fbfe8b57c0dd2f53cb4b48cbaf0e478bc14` |

The data in it is under the Homematic Software License 2.0, the code AGPL-3.0-or-later (the package's `NOTICE.md`).
