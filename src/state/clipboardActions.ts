import { clipText, parseClip } from '../core/clipboard';
import { ed } from './editor';

/*
 * Copy / paste from menus and buttons. The keyboard goes through the browser's own
 * copy, cut and paste events instead (see useKeyboard), which need no permission.
 */

export async function copyToClipboard(cut = false) {
  const c = cut ? ed.cutSelection() : ed.copySelection();
  if (c) await navigator.clipboard?.writeText(clipText(c)).catch(() => {});
}

export async function pasteFromClipboard(inPlace = false) {
  let c = null;
  try {
    c = parseClip(await navigator.clipboard.readText());
  } catch {
    // reading the clipboard was refused: use the last copy made here
  }
  c ??= ed.clipboard;
  if (!c) return ed.toast('Nothing to paste: copy layers, keyframes or a sound first (Ctrl+C)');
  await ed.paste(c, inPlace);
}
