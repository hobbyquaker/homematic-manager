# vendor

Packed tarballs of packages that are not on npm yet. The root `package.json` depends on the file; the workspaces that
import the package depend on `^<version>`, so switching to the registry later changes one line.

| File | Package | Packed from |
| --- | --- | --- |
| `homematic-device-config-0.1.0.tgz` | the device-configuration data, engine and form components, shared with lite-addon-devices | `openccu-lite/homematic-device-config` commit `37f61189446a4949f825ea6eef8b0c53c972929d` (`npm ci && npm pack` in a clean clone), sha256 `be9fe4372da343cf06eac6c55deb9377d1c2b1b499b65cd7ef4bf1452da5da90` |

The data in it is under the Homematic Software License 2.0, the code AGPL-3.0-or-later (the package's `NOTICE.md`).
