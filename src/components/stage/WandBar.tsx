import { ArrowLeftRight, Copy, Eraser, Scissors } from 'lucide-react';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

/** Options for the magic wand, floating over the stage. */
export function WandBar() {
  useVersion();
  const o = ed.ui.wand, path = ed.cutPathLayer(), busy = ed.ui.filling !== null;
  const has = !!path && !!ed.cutTarget(path);
  return (
    <div id="brushbar" role="toolbar" aria-label="Magic wand options" title="Click a picture · Shift+click adds · Alt+click takes away" onPointerDown={(e) => e.stopPropagation()}>
      <label className="bb-size" title="How alike the pixels must be: low picks one flat colour, high picks a whole area">
        Tolerance
        <input type="range" min={0} max={100} step={1} value={o.tol} onChange={(e) => ed.setWand({ tol: +e.target.value })} aria-label="Tolerance" />
        <span>{o.tol}</span>
      </label>
      <label className="bb-chk" title="Only pixels connected to the one clicked (off: every such pixel of the picture)">
        <input type="checkbox" checked={o.contiguous} onChange={(e) => ed.setWand({ contiguous: e.target.checked })} /> Connected
      </label>
      <label className="bb-size" title="Grow (or shrink) the outline: a little growth leaves no fringe of the old edge behind">
        Grow
        <input type="range" min={-10} max={20} step={1} value={o.grow} onChange={(e) => ed.setWand({ grow: +e.target.value })} aria-label="Grow outline" />
        <span>{o.grow}px</span>
      </label>
      <button className="tbtn" disabled={!ed.ui.wandSel} onClick={ed.wandInvert} title="Pick the opposite: click the background, then Invert, and the whole figure is picked"><ArrowLeftRight size={14} /> Invert</button>
      <span className="bb-sep" />
      <button className="tbtn" disabled={!has || busy} onClick={() => ed.cutOut(false)} title="The picked part becomes a layer; the picture keeps a hole (X)"><Scissors size={14} /> Cut out</button>
      <button className="tbtn" disabled={!has || busy} onClick={() => ed.cutOut(true)} title="The picked part becomes a layer; the picture stays whole (Shift+X)"><Copy size={14} /> Copy out</button>
      <button className="tbtn" disabled={!has || busy} onClick={() => void ed.eraseUnder()} title="Remove the picked part from the picture and paint in what would be behind it"><Eraser size={14} /> Erase</button>
    </div>
  );
}
