import { useSyncExternalStore } from 'react';
import { ed } from './editor';

/** Re-render on any document / UI change. */
export const useVersion = () => useSyncExternalStore(ed.subscribe, () => ed.version);

/** Re-render whenever the displayed frame changes (playback, scrubbing). Returns the frame time in seconds. */
export const useFrameTime = () => useSyncExternalStore(ed.subscribeTime, ed.curT);

/** Re-render only when the selected primitive value changes. */
export const useEd = <T extends string | number | boolean | null>(sel: () => T) => useSyncExternalStore(ed.subscribe, sel);
