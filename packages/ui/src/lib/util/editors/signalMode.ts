import {SIGNAL_MODE_PARAM, signalModeKind, type SignalModeKind} from '@homematic-manager/core';

import type {DeviceEditorBase, EditorTarget} from './types.js';

/**
 * Task 128: the LED and MP3 modes of the homebrew signal devices (`signalModeKind` in core). The
 * form composes the combined value of `SUBMIT` from fields, as the CCU's WebUI does in its own
 * dialogs, and is offered only where that layout applies: the VALUES of a channel whose device and
 * channel type are in core's table and whose description has a writable `SUBMIT` string.
 *
 * It covers nothing: the `SUBMIT` row stays, shows what the form composed, and can still be typed
 * into and sent by hand.
 */
export interface SignalModeSpec extends DeviceEditorBase {
    readonly kind: 'signal-mode';
    readonly mode: SignalModeKind;
    readonly param: string;
}

export function detectSignalMode(target: EditorTarget): SignalModeSpec | undefined {
    if (target.paramset !== 'VALUES') {
        return undefined;
    }
    const mode = signalModeKind(target.deviceType, target.channelType, target.description);
    if (mode === undefined) {
        return undefined;
    }
    return {kind: 'signal-mode', id: 'signal-mode', covers: [], mode, param: SIGNAL_MODE_PARAM};
}
