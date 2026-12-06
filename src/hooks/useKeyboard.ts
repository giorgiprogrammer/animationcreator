import { useEffect } from 'react';
import { numAt } from '../core/props';
import { num } from '../core/util';
import { ed, type Tool } from '../state/editor';
import { space } from '../components/stage/Stage';
import { openFileRef } from '../components/Toolbar';
import { saveJSON } from '../utils/download';
import { importFiles, importImages } from '../state/importFiles';
import { clipText, parseClip } from '../core/clipboard';

/** Ctrl+Shift+V pastes in place; the paste event itself does not say whether Shift was held. */
let pasteInPlace = false;

/** Copy / cut / paste belong to the page unless a field has focus or text is selected. */
const nativeClipboard = (e: ClipboardEvent) => {
  const t = e.target as HTMLElement;
  if (ed.ui.exportTab || ed.ui.movie || t.closest?.('input,textarea,select,[contenteditable]')) return true;
  const s = getSelection();
  return !!s && !s.isCollapsed && String(s).trim() !== '';
};

const TOOL_KEYS: Record<string, Tool> = { v: 'select', r: 'rect', e: 'ellipse', s: 'star', t: 'text', p: 'pen', q: 'wand', b: 'brush', f: 'bucket', d: 'dropper', a: 'lasso', j: 'bone', h: 'hand' };

/** Global keyboard shortcuts. Typing in a field keeps its native keys. */
export function useKeyboard() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement, tag = t.tagName, type = (t as HTMLInputElement).type;
      const typing = (tag === 'INPUT' && !['checkbox', 'color', 'button', 'range'].includes(type)) || tag === 'TEXTAREA' || tag === 'SELECT';
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ed.ui.exportTab || ed.ui.movie || ed.ui.help || ed.ui.tour) return; // the modal handles its own keys
      if (e.key === 'F1' || (e.key === '?' && !typing)) { e.preventDefault(); ed.openHelp(); return; }
      if (mod && (k === 'z' || k === 'y')) {
        if (typing && (type === 'text' || tag === 'TEXTAREA')) return;
        e.preventDefault();
        if (typing) t.blur();
        if (k === 'y' || e.shiftKey) ed.redo(); else ed.undo();
        return;
      }
      if (mod && k === 's') { e.preventDefault(); saveJSON(); return; }
      if (mod && k === 'e') { e.preventDefault(); ed.openExport('json'); return; }
      if (mod && k === 'o') { e.preventDefault(); openFileRef.current?.(); return; }
      if (typing) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) { space.held = true; space.used = false; }
        return;
      }
      if (mod && k === 'v') pasteInPlace = e.shiftKey;
      if (mod && k === 'd') { e.preventDefault(); ed.duplicateLayers(); return; }
      if (mod && k === 'm') { e.preventDefault(); ed.mergeSelection(); return; }
      if (mod && k === 'a') { e.preventDefault(); ed.selectAll(); return; }
      if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) ed.ungroupSelection(); else ed.groupSelection(); return; }
      if (mod && (e.key === ']' || e.key === '[')) { e.preventDefault(); ed.moveLayers(e.key === ']' ? -1 : 1); return; }
      if (mod || e.altKey) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (ed.ui.pen) return ed.undoPenPoint();
        if (ed.ui.lasso && ed.ui.lasso.pts.length > 1) { ed.ui.lasso.pts.pop(); return ed.redraw(); }
        if (ed.ui.boneDraw) return ed.undoBonePoint();
        if (ed.editPathLayer()) return ed.deletePathPoint();
        if (ed.ui.clip) ed.deleteClip(); else if (ed.ui.selKeys.size) ed.deleteSelectedKeys(); else ed.deleteLayers();
        return;
      }
      if (e.key === 'Escape') {
        if (ed.traceSession()) ed.traceDone();
        else if (ed.ui.weightPic) ed.stopWeights();
        else if (ed.meshLayer()) ed.exitMeshEdit();
        else if (ed.ui.pen) { ed.finishPen(false); ed.setTool('select'); }
        else if (ed.ui.lasso) ed.lassoCancel();
        else if (ed.ui.boneDraw) ed.finishBones();
        else if (ed.cropLayer()) ed.exitCrop();
        else if (ed.editPathLayer()) ed.exitPathEdit();
        else if (ed.ui.tool !== 'select') ed.setTool('select');
        else if (ed.exitScope()) { /* stepped out of the group */ }
        else if (ed.symbol && !ed.ui.sel.length) ed.closeSymbol();
        else { ed.ui.selKeys.clear(); ed.setSel([]); }
        return;
      }
      if (e.key === 'Enter') {
        if (ed.ui.pen) { ed.finishPen(false); ed.setTool('select'); return; }
        if (ed.ui.lasso) return ed.lassoFinish();
        if (ed.traceSession()) return ed.traceDone();
        if (ed.ui.boneDraw) return ed.finishBones();
        if (ed.cropLayer()) return ed.exitCrop();
        if (ed.editPathLayer()) return ed.exitPathEdit();
        const P = ed.primary();
        if (P?.type === 'path' && ed.ui.sel.length === 1) return ed.enterPathEdit(P);
        if (P?.type === 'image' && ed.ui.sel.length === 1) return ed.enterCrop(P);
        return;
      }
      if ((e.key === '[' || e.key === ']') && ed.stepSwap(e.key === '[' ? -1 : 1)) { e.preventDefault(); return; }
      if (e.key === 'F8') { e.preventDefault(); ed.makeSymbol(); return; }
      if (e.key === 'F9') { e.preventDefault(); ed.easeSelected('easeInOut'); return; }
      if (e.key === 'Home') { e.preventDefault(); ed.pauseIfPlaying(); ed.setTime(0); return; }
      if (e.key === 'End') { e.preventDefault(); ed.pauseIfPlaying(); ed.setTime(ed.doc.duration); return; }
      if (e.code === 'Comma' || e.code === 'Period') {
        e.preventDefault();
        const dir = e.code === 'Comma' ? -1 : 1;
        if (e.shiftKey) ed.jumpKey(dir); else ed.stepFrame(dir);
        return;
      }
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        const EL = ed.editPathLayer(), pi = ed.ui.editPt;
        if (EL && pi !== null) {
          const [px, py] = EL.props.pts[pi];
          ed.act(() => ed.setPathPoint(pi, px + dx, py + dy));
          return;
        }
        const ls = ed.topSelected().filter((l) => !ed.isLocked(l));
        if (ls.length) {
          const tt = ed.curT();
          ed.act(() => {
            for (const L of ls) {
              if (dx) ed.setProp(L, 'x', num(numAt(L, 'x', tt) + dx, 1));
              if (dy) ed.setProp(L, 'y', num(numAt(L, 'y', tt) + dy, 1));
            }
          });
        } else if (dx) ed.stepFrame(dx);
        return;
      }
      if (e.shiftKey && e.code === 'Digit1') return ed.fit();
      if (e.shiftKey && e.code === 'Digit0') return ed.zoom100();
      if (e.key === '+' || e.key === '=') return ed.zoomAt(ed.ui.zoom * 1.25);
      if (e.key === '-' || e.key === '_') return ed.zoomAt(ed.ui.zoom / 1.25);
      if (e.shiftKey && k === 'r') return ed.toggle('rulers');
      if (!e.shiftKey && TOOL_KEYS[k]) return ed.setTool(TOOL_KEYS[k]);
      if (k === 'i' && !e.shiftKey) { void importImages(); return; }
      if (k === 'g') return ed.toggle('grid');
      if (k === 'k') return ed.keySelected();
      if (k === 'w' && !e.shiftKey) return ed.meshLayer() ? ed.exitMeshEdit() : ed.enterMeshEdit();
      if (k === 'x' && ed.cutPathLayer()) return ed.cutOut(e.shiftKey);
      if (k === 'l') return ed.act(() => ed.setDocProp('loop', !ed.doc.loop));
      if (k === 'm' && ed.doc.audio.length) return ed.toggleMute();
      if (k === 'c' && !e.shiftKey) return ed.toggleCamView();
      if (k === 'o' && !e.shiftKey) return ed.toggleOnion();
      // brush size with { and } (Shift + [ ])
      if (ed.ui.tool === 'brush' && (e.key === '{' || e.key === '}')) return ed.setBrush({ size: ed.ui.brush.size * (e.key === '}' ? 1.25 : 0.8) });
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); return ed.switchScene(ed.scene + (e.key === 'PageUp' ? -1 : 1)); }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !space.held) return;
      e.preventDefault();
      space.held = false;
      if (!space.used) ed.togglePlay();
    };
    const blur = () => { space.held = false; };
    const copy = (cut: boolean) => (e: ClipboardEvent) => {
      if (nativeClipboard(e)) return;
      e.preventDefault();
      const c = cut ? ed.cutSelection() : ed.copySelection();
      if (c) e.clipboardData?.setData('text/plain', clipText(c));
    };
    const onCopy = copy(false), onCut = copy(true);
    const paste = (e: ClipboardEvent) => {
      if (nativeClipboard(e)) return;
      const inPlace = pasteInPlace;
      pasteInPlace = false;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      const c = parseClip(text);
      if (c) {
        e.preventDefault();
        void ed.paste(c, inPlace);
        return;
      }
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        void importFiles(files);
        return;
      }
      // nothing usable on the system clipboard: the last copy made here
      if (!text && ed.clipboard) {
        e.preventDefault();
        void ed.paste(ed.clipboard, inPlace);
      }
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', blur);
    addEventListener('paste', paste);
    addEventListener('copy', onCopy);
    addEventListener('cut', onCut);
    return () => {
      removeEventListener('copy', onCopy);
      removeEventListener('cut', onCut);
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', blur);
      removeEventListener('paste', paste);
    };
  }, []);
}
