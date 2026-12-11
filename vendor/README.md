# vendor

Packed tarballs of packages that are not on npm yet. The root `package.json` depends on the file; the workspaces that
import the package depend on `^<version>`, so switching to the registry later changes one line.

| File | Package | Packed from |
| --- | --- | --- |
| `homematic-device-config-0.1.0.tgz` | the device-configuration data, engine and form components, shared with lite-addon-devices | `openccu-lite/homematic-device-config` commit `08564e02382c9fba082f1924f91ed08f5a0049e2` (`npm ci && npm pack` in a clean clone), sha256 `36da8d34a822af2704f5aecb88ef9e25184358c635583ffb14753c0d01f9895f` |

The data in it is under the Homematic Software License 2.0, the code AGPL-3.0-or-later (the package's `NOTICE.md`).
