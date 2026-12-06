import {
  Brush, ClipboardPaste, Copy, Download, FilePlus, Film, Scissors, ImagePlus, MonitorPlay, Music, Video, PersonStanding, FolderOpen, Grid3x3, Hand, Layers, Maximize, MousePointer2, PenTool, Play, Redo2, Ruler, Save,
  SlidersHorizontal, Undo2, ZoomIn, ZoomOut, Package, Bone, WandSparkles, CircleHelp, Gamepad2, PaintBucket, Pipette, Lasso, type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ed, type Tool } from '../state/editor';
import { copyToClipboard, pasteFromClipboard } from '../state/clipboardActions';
import { importImages, openSceneFile, pickSounds } from '../state/importFiles';
import { useVersion } from '../state/hooks';
import { saveJSON } from '../utils/download';
import { TYPE_ICONS } from './icons';
import { TextField } from './inspector/fields';

const TOOLS: [Tool, LucideIcon, string][] = [
  ['select', MousePointer2, 'Select / move (V)'],
  ['rect', TYPE_ICONS.rect, 'Rectangle (R)'],
  ['ellipse', TYPE_ICONS.ellipse, 'Ellipse (E)'],
  ['star', TYPE_ICONS.star, 'Star (S)'],
  ['text', TYPE_ICONS.text, 'Text (T)'],
  ['pen', PenTool, 'Pen / path (P)'],
  ['wand', WandSparkles, 'Magic wand (Q): click a picture to outline the pixels that look alike · Shift adds · Alt takes away'],
  ['lasso', Lasso, 'Lasso (A): draw a loop round part of a drawing to cut it out and move it'],
  ['brush', Brush, 'Brush (B) · Alt erases'],
  ['bucket', PaintBucket, 'Paint bucket (F): click inside a closed area to fill it'],
  ['dropper', Pipette, 'Eyedropper (D): click the stage to pick a colour'],
  ['bone', Bone, 'Bones (J): drag a hand or a foot and the arm or leg bends'],
  ['hand', Hand, 'Hand / pan (H, or hold Space)'],
];

/** Has the Help window been opened on this computer? Until then its button glows. */
const helpSeen = () => {
  try { return !!localStorage.getItem('ms-help-seen'); } catch { return true; }
};

export const openFileRef: { current: (() => void) | null } = { current: null };

function FileMenu() {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const fileIn = useRef<HTMLInputElement>(null);
  useEffect(() => {
    openFileRef.current = () => fileIn.current?.click();
    if (!open) return;
    const close = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('#file-menu,#file-btn')) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', close);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', close); removeEventListener('keydown', esc); };
  }, [open]);
  const item = (Icon: LucideIcon, label: string, fn: () => void, kbd?: string) => (
    <button role="menuitem" onClick={() => { setOpen(false); fn(); }}><Icon size={16} />{label}{kbd && <kbd>{kbd}</kbd>}</button>
  );
  return (
    <>
      <button className="tb" id="file-btn" aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ left: r.left, top: r.bottom + 6 }); setOpen(!open); }}>File</button>
      {open && (
        <div id="file-menu" className="menu" role="menu" style={pos}>
          {item(FilePlus, 'New blank movie', ed.newScene)}
          {item(FilePlus, 'Add scene', ed.addScene)}
          {item(Play, 'Load demo scene', ed.loadDemo)}
          {item(PersonStanding, 'Load character demo', ed.loadCharacterDemo)}
          <hr />
          {item(FolderOpen, 'Open JSON…', () => fileIn.current?.click(), 'Ctrl O')}
          {item(Save, 'Save JSON', saveJSON, 'Ctrl S')}
          <hr />
          {item(ImagePlus, 'Import image…', importImages, 'I')}
          {item(Music, 'Import sound…', pickSounds)}
          <hr />
          {item(Scissors, 'Cut', () => copyToClipboard(true), 'Ctrl X')}
          {item(Copy, 'Copy', () => copyToClipboard(), 'Ctrl C')}
          {item(ClipboardPaste, 'Paste', () => pasteFromClipboard(), 'Ctrl V')}
          {item(ClipboardPaste, 'Paste in place', () => pasteFromClipboard(true), 'Ctrl Shift V')}
          {item(Package, 'Make symbol', ed.makeSymbol, 'F8')}
          {item(Scissors, 'Cut out of picture (pen outline)', () => ed.cutOut(false), 'X')}
          <hr />
          {item(Download, 'Export…', () => ed.openExport('json'), 'Ctrl E')}
          {item(Film, 'Export video (MP4, GIF)…', () => ed.openExport('video'))}
          {item(Gamepad2, 'Export for games (sprite sheets, Unity)…', () => ed.openExport('game'))}
        </div>
      )}
      <input ref={fileIn} type="file" accept=".json,application/json" hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          await openSceneFile(f);
        }} />
    </>
  );
}

export function Toolbar() {
  useVersion();
  const { ui } = ed;
  return (
    <header id="top">
      <div className="brand"><div className="logo" aria-hidden="true" /><span>Motion Studio</span></div>
      <FileMenu />
      <TextField inputId="docname" label="Movie name" value={ed.project.name} onChange={ed.setProjectName} />
      <div className="sep" />
      <div className="tools" role="toolbar" aria-label="Tools">
        {TOOLS.map(([t, Icon, title]) => (
          <button key={t} className={'ib' + (ui.tool === t ? ' on' : '')} title={title} aria-label={title} aria-pressed={ui.tool === t} onClick={() => ed.setTool(t)}>
            <Icon size={16} />
          </button>
        ))}
        <button className="ib" title="Import image (I) · or drop / paste pictures on the stage" aria-label="Import image" onClick={importImages}>
          <ImagePlus size={16} />
        </button>
        <button className="ib" title="Camera: pan, zoom, rotate and shake the shot" aria-label="Add camera" onClick={ed.addCamera}>
          <Video size={16} />
        </button>
      </div>
      <div className="sep" />
      <button className="ib" disabled={!ed.canUndo} onClick={ed.undo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={16} /></button>
      <button className="ib" disabled={!ed.canRedo} onClick={ed.redo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Redo2 size={16} /></button>
      <div className="grow" />
      <button className={'ib' + (ed.inCamView() ? ' on' : '')} onClick={ed.toggleCamView} title="Camera view (C): see the shot as it will be exported"
        aria-label="Camera view" aria-pressed={ed.inCamView()}><MonitorPlay size={16} /></button>
      <button className={'ib' + (ui.grid ? ' on' : '')} onClick={() => ed.toggle('grid')} title="Toggle grid (G)" aria-label="Toggle grid" aria-pressed={ui.grid}><Grid3x3 size={16} /></button>
      <button className={'ib' + (ui.rulers ? ' on' : '')} onClick={() => ed.toggle('rulers')} title="Toggle rulers (Shift+R)" aria-label="Toggle rulers" aria-pressed={ui.rulers}><Ruler size={16} /></button>
      <div className="sep" />
      <button className="ib" onClick={() => ed.zoomAt(ui.zoom / 1.25)} title="Zoom out (-)" aria-label="Zoom out"><ZoomOut size={16} /></button>
      <button id="zoom-lbl" onClick={ed.zoom100} title="Zoom to 100% (Shift+0)">{Math.round(ui.zoom * 100)}%</button>
      <button className="ib" onClick={() => ed.zoomAt(ui.zoom * 1.25)} title="Zoom in (+)" aria-label="Zoom in"><ZoomIn size={16} /></button>
      <button className="ib" onClick={ed.fit} title="Fit artboard (Shift+1)" aria-label="Fit artboard"><Maximize size={16} /></button>
      <div className="sep" />
      <button className={'ib' + (ui.showLayers ? ' on' : '')} onClick={() => ed.toggle('showLayers')} title="Show / hide layers panel" aria-label="Toggle layers panel"><Layers size={16} /></button>
      <button className={'ib' + (ui.showInsp ? ' on' : '')} onClick={() => ed.toggle('showInsp')} title="Show / hide inspector" aria-label="Toggle inspector"><SlidersHorizontal size={16} /></button>
      <button id="help-btn" className={'btn' + (helpSeen() ? '' : ' pulse')} onClick={() => ed.openHelp()} title="Help · დახმარება (F1): where everything is and how to use it"><CircleHelp size={16} />Help</button>
      <button className="btn primary" onClick={() => ed.openExport('json')}><Download size={16} />Export</button>
    </header>
  );
}

