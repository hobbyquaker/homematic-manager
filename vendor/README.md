# vendor

Packed tarballs of packages that are not on npm yet. The root `package.json` depends on the file; the workspaces that
import the package depend on `^<version>`, so switching to the registry later changes one line.

| File | Package | Packed from |
| --- | --- | --- |
| `homematic-device-config-0.1.0.tgz` | the device-configuration data and engine, shared with lite-addon-devices | `openccu-lite/homematic-device-config` commit `3d38aedfd382162ba8508d8ab846c484e44b7396` (`npm ci && npm pack` in a clean clone), sha256 `7b47bb62ab15000b4ba4c8af49866d7c179c78ad76f918bec9da3a3369383d61` |

The data in it is under the Homematic Software License 2.0, the code AGPL-3.0-or-later (the package's `NOTICE.md`).
