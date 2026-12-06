import { Brush, Cloud, Columns2, Combine, CopyPlus, Eraser, Feather, Ghost, Grid2x2, Highlighter, Pencil, PenLine, Rows2, Shapes, Signature, Spline, SprayCan, type LucideIcon } from 'lucide-react';
import { BRUSH_KINDS, type BrushKind } from '../../core/brush';
import { ed, type BrushOpts } from '../../state/editor';
import { useVersion } from '../../state/hooks';
import { ColorTools } from './Palette';

const KIND_ICON: Record<BrushKind, LucideIcon> = { pen: PenLine, ink: Feather, marker: Highlighter, pencil: Pencil, calli: Signature, soft: SprayCan, shape: Cloud };

const SYM: [BrushOpts['sym'], LucideIcon | null, string][] = [
  ['off', null, 'No mirror'],
  ['v', Columns2, 'Mirror left ↔ right: draw one side, the other appears (faces, bodies). Drag the blue dot to move the mirror line'],
  ['h', Rows2, 'Mirror top ↕ bottom. Drag the blue dot to move the mirror line'],
  ['vh', Grid2x2, 'Mirror both ways: four at once (flowers, patterns)'],
];

/** Options for the brush tool, floating over the stage: two rows. */
export function BrushBar() {
  useVersion();
  const B = ed.ui.brush, o = ed.ui.onion;
  return (
    <div id="brushbar" className="two" role="toolbar" aria-label="Brush options" onPointerDown={(e) => e.stopPropagation()}>
      <div className="bb-row">
        <div className="seg2 sm">
          <button className={!B.erase ? 'on' : ''} aria-pressed={!B.erase} onClick={() => ed.setBrush({ erase: false })} title="Brush"><Brush size={14} /></button>
          <button className={B.erase ? 'on' : ''} aria-pressed={B.erase} onClick={() => ed.setBrush({ erase: true })} title="Eraser: drag over strokes to rub them out (or hold Alt)"><Eraser size={14} /></button>
        </div>
        {B.erase ? (
          <div className="seg2 sm" role="group" aria-label="Eraser mode">
            <button className={B.eraseMode === 'cut' ? 'on' : ''} aria-pressed={B.eraseMode === 'cut'} onClick={() => ed.setBrush({ eraseMode: 'cut' })} title="Rub out only where the eraser goes: a stroke cut through becomes two pieces, a dab inside a shape leaves a hole (brush strokes and fills)">Cut</button>
            <button className={B.eraseMode === 'whole' ? 'on' : ''} aria-pressed={B.eraseMode === 'whole'} onClick={() => ed.setBrush({ eraseMode: 'whole' })} title="Remove every whole line the eraser touches (any path, pen lines too)">Whole</button>
          </div>
        ) : (
          <div className="seg2 sm bb-kinds" role="group" aria-label="Brush kind">
            {BRUSH_KINDS.map(({ k, label, hint }) => {
              const I = KIND_ICON[k];
              return <button key={k} className={B.kind === k ? 'on' : ''} aria-pressed={B.kind === k} aria-label={label} title={hint} onClick={() => ed.setBrush({ kind: k })}><I size={14} /></button>;
            })}
          </div>
        )}
        {!B.erase && <ColorTools label="Brush colour" />}
        <label className="bb-size" title="Brush size ([ and ] with Shift)">
          <input type="range" min={1} max={80} step={0.5} value={B.size} onChange={(e) => ed.setBrush({ size: +e.target.value })} aria-label="Brush size" />
          <span>{B.size}</span>
        </label>
      </div>
      <div className="bb-row">
        <label className="bb-size" title="Smoothing: takes the wobble out of the line (a shaky hand, a mouse)">
          <Spline size={13} />
          <input type="range" min={0} max={0.85} step={0.05} value={B.steady} onChange={(e) => ed.setBrush({ steady: +e.target.value })} aria-label="Smoothing" />
        </label>
        <button className={'tbtn' + (B.shapes ? ' on2' : '')} aria-pressed={B.shapes} disabled={B.erase || B.kind === 'shape'} onClick={() => ed.setBrush({ shapes: !B.shapes })}
          title="Auto shapes: a line that looks like a straight line, circle, ellipse, triangle or rectangle is redrawn neatly. Off: hold still at the end of a stroke for the same. Shift draws a straight line">
          <Shapes size={14} /> Shapes
        </button>
        <div className="seg2 sm" role="group" aria-label="Mirror">
          {SYM.map(([k, I, hint]) => (
            <button key={k} className={B.sym === k ? 'on' : ''} aria-pressed={B.sym === k} aria-label={hint} title={hint} disabled={B.erase} onClick={() => ed.setBrush({ sym: k })}>{I ? <I size={14} /> : 'Off'}</button>
          ))}
        </div>
        <label className="bb-chk" title="Pen tablets: pressing harder draws wider"><input type="checkbox" checked={B.pressure} onChange={(e) => ed.setBrush({ pressure: e.target.checked })} />Pressure</label>
        <span className="bb-sep" />
        <button className="tbtn" onClick={ed.mergeDrawing} title="Join the strokes of the drawing (or the picked ones) into one shape per colour (Ctrl+M)"><Combine size={14} /> Merge</button>
        <button className="tbtn" onClick={ed.newDrawing} title="The next stroke starts a new drawing (its own group)">New drawing</button>
        <button className="tbtn" onClick={ed.newFrame} title="Frame-by-frame: a new empty drawing in a swap group, shown from the playhead on (moves on by the hold first)"><CopyPlus size={14} /> New frame</button>
        <label className="bb-chk" title="Frames each drawing stays on screen">hold
          <select value={B.hold} onChange={(e) => ed.setBrush({ hold: +e.target.value })} aria-label="Hold">
            {[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n}f</option>)}
          </select>
        </label>
        <button className={'ib' + (o.on ? ' on' : '')} onClick={ed.toggleOnion} title="Onion skin (O)" aria-pressed={o.on} aria-label="Onion skin"><Ghost size={15} /></button>
      </div>
    </div>
  );
}
