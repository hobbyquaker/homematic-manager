/**
 * B-115 (#174): the HmIP server's broken metadata file.
 *
 * Up to version 1.5.2 eQ-3's HmIP server keeps its metadata (`setMetadata`, `reportValueUsage`,
 * channel modes, smoke detector groups) in `metaData.conf`, and when that file is empty, truncated
 * or holds `{"metaData":null}` its map stays `null` (OpenCCU/OpenCCU-Base#505, fixed in 1.5.3).
 * Every call that writes or removes metadata then fails with a Java NullPointerException as fault
 * -321 - `deleteDevice` among them, since a removed device takes its metadata along. The message
 * names a class and a null map, not the file, so the UI adds a hint naming the file and the repair.
 * The server reloads the file on every call while its map is `null`: writing an empty map into it
 * is enough, no restart.
 */

/** The hint's catalogue key (de/en in `uiMessages.ts`). */
export const HMIP_METADATA_HINT =
    'The HmIP server cannot read its metadata file /usr/local/etc/config/crRFD/data/metaData.conf (empty or damaged, a fault of the HmIP server up to version 1.5.2): until it is repaired, HmIP devices cannot be deleted and no metadata can be saved. Repair: write {"metaData":{}} into the file on the CCU (e.g. via SSH); no restart is needed';

/** The fault text the HmIP server answers with while its metadata map is `null`. */
const NULL_METADATA = /MetadataUtil\.metaData"? is null/;

/** True when a message (a toast, a fault string) carries the HmIP server's null-metadata fault. */
export function looksLikeHmipMetadataFault(message: string | undefined): boolean {
    return message !== undefined && NULL_METADATA.test(message);
}
