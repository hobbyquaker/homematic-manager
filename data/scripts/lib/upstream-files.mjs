/**
 * Which of openccu-data's artifacts `sources.json` pins, and how its list follows a new version
 * (task 127).
 *
 * The list is explicit - `fetch.mjs` downloads exactly what it names - so an artifact a new
 * openccu-data version adds is silently missing until somebody adds it by hand. That matters for the
 * homebrew devices of OpenCCU-Base#414: their link profiles arrive as new receiver types
 * (`profiles/FAN.json.gz`, `SERVO`, `AIRFLAP`, `JPWNDCTRL`, `SIGNAL_LEDHB`, ...), and a profile file
 * that is not fetched is a receiver type the app does not know. `npm run fetch -- --sync-files`
 * therefore reads the tree of the pinned tag and brings the list in line with it.
 */

/** The upstream paths (relative to `openccu_data/data/`) the converter reads. */
export const PINNED_ARTIFACT =
    /^(profiles\/[^/]+\.json(\.gz)?|translation_custom\/[^/]+\.json|easymode_extract\.json\.gz|translation_extract\.json\.gz|device_semantics\.json)$/;

/** Where the artifacts sit inside the openccu-data repository. */
export const ARTIFACT_PREFIX = 'openccu_data/data/';

/**
 * The pinned file list after a sync: every artifact of the upstream tree, the known hashes kept, a
 * new one as `null` (fetch records its hash), one upstream dropped left out.
 *
 * @param {Record<string, string|null>} current the `files` of `sources.json`
 * @param {readonly string[]} treePaths every path of the upstream repository at the pinned tag
 * @returns {{files: Record<string, string|null>, added: string[], removed: string[]}}
 */
export function syncFileList(current, treePaths) {
    const upstream = treePaths
        .filter((entry) => entry.startsWith(ARTIFACT_PREFIX))
        .map((entry) => entry.slice(ARTIFACT_PREFIX.length))
        .filter((entry) => PINNED_ARTIFACT.test(entry))
        .sort((a, b) => a.localeCompare(b, 'en'));
    if (upstream.length === 0) {
        throw new Error(`the upstream tree has no artifacts under ${ARTIFACT_PREFIX} - refusing to empty the list`);
    }
    /** @type {Record<string, string|null>} */
    const files = {};
    for (const entry of upstream) {
        files[entry] = Object.prototype.hasOwnProperty.call(current, entry) ? (current[entry] ?? null) : null;
    }
    return {
        files,
        added: upstream.filter((entry) => !Object.prototype.hasOwnProperty.call(current, entry)),
        removed: Object.keys(current).filter((entry) => !upstream.includes(entry)),
    };
}

/**
 * The GitHub API URL of a repository's tree at a tag, from the `repository` of `sources.json`.
 *
 * @param {string} repository `https://github.com/<owner>/<repo>`
 * @param {string} version the tag
 */
export function treeUrl(repository, version) {
    const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(\.git)?\/?$/.exec(repository);
    if (!match) {
        throw new Error(`not a GitHub repository URL: ${repository}`);
    }
    return `https://api.github.com/repos/${match[1]}/${match[2]}/git/trees/${encodeURIComponent(version)}?recursive=1`;
}
