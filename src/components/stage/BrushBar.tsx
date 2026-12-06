import { Brush, CopyPlus, Eraser, Ghost, PenLine } from 'lucide-react';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

/** Options for the brush tool, floating over the stage. */
export function BrushBar() {
  useVersion();
  const B = ed.ui.brush, o = ed.ui.onion;
  return (
    <div id="brushbar" role="toolbar" aria-label="Brush options" onPointerDown={(e) => e.stopPropagation()}>
      <div className="seg2 sm">
        <button className={!B.erase ? 'on' : ''} aria-pressed={!B.erase} onClick={() => ed.setBrush({ erase: false })} title="Brush"><Brush size={14} /></button>
        <button className={B.erase ? 'on' : ''} aria-pressed={B.erase} onClick={() => ed.setBrush({ erase: true })} title="Eraser: drag over strokes to remove them (or hold Alt)"><Eraser size={14} /></button>
      </div>
      <input type="color" value={B.color} onChange={(e) => ed.setBrush({ color: e.target.value })} aria-label="Brush colour" title="Brush colour" />
      <label className="bb-size" title="Brush size ([ and ] with Shift)">
        <input type="range" min={1} max={80} step={0.5} value={B.size} onChange={(e) => ed.setBrush({ size: +e.target.value })} aria-label="Brush size" />
        <span>{B.size}</span>
      </label>
      <label className="bb-chk" title="Pen tablets: pressing harder draws wider"><input type="checkbox" checked={B.pressure} onChange={(e) => ed.setBrush({ pressure: e.target.checked })} />Pressure</label>
      <label className="bb-size" title="Steadies a shaky hand (smoother, slightly behind the pointer)">
        <PenLine size={13} />
        <input type="range" min={0} max={0.85} step={0.05} value={B.steady} onChange={(e) => ed.setBrush({ steady: +e.target.value })} aria-label="Smoothing" />
      </label>
      <span className="bb-sep" />
      <button className="tbtn" onClick={ed.newDrawing} title="The next stroke starts a new drawing (its own group)">New drawing</button>
      <button className="tbtn" onClick={ed.newFrame} title="Frame-by-frame: a new empty drawing in a swap group, shown from the playhead on (moves on by the hold first)"><CopyPlus size={14} /> New frame</button>
      <label className="bb-chk" title="Frames each drawing stays on screen">hold
        <select value={B.hold} onChange={(e) => ed.setBrush({ hold: +e.target.value })} aria-label="Hold">
          {[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n}f</option>)}
        </select>
      </label>
      <button className={'ib' + (o.on ? ' on' : '')} onClick={ed.toggleOnion} title="Onion skin (O)" aria-pressed={o.on} aria-label="Onion skin"><Ghost size={15} /></button>
    </div>
  );
}
