import { Droplet, Eraser, Plus } from 'lucide-react';
import { ancestors } from '../../core/scene';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';
import type { WeightMode } from '../../core/skin';
import { weightColor } from './weightView';

const MODES: [WeightMode, string, typeof Plus, string][] = [
  ['add', 'Add', Plus, 'Paint: the part follows this bone more (red = fully)'],
  ['sub', 'Remove', Eraser, 'Take away: the part follows this bone less (Alt while painting)'],
  ['smooth', 'Smooth', Droplet, 'Even out the weights between neighbouring points: softer bends (Shift while painting)'],
];

/** The weight brush, floating over the stage while a picture's bone weights are painted. */
export function WeightBar() {
  useVersion();
  const L = ed.weightLayer();
  if (!L) return null;
  const o = ed.ui.wpaint, P = L.props, col = Math.min(ed.ui.weightCol, P.skin.length);
  const carry = new Set(ancestors(ed.doc, L).map((A) => A.id));
  return (
    <div id="brushbar" role="toolbar" aria-label="Weight brush" title="Paint on the picture · Alt takes away · Shift smooths · Ctrl+click a bone to pick it" onPointerDown={(e) => e.stopPropagation()}>
      <span className="bb-lbl">Bone</span>
      <select className="bb-sel" value={col} onChange={(e) => ed.setWeightCol(+e.target.value)} aria-label="Bone to paint">
        {P.skin.map((b, j) => (
          <option key={b.id} value={j}>{(ed.byId(b.id)?.name ?? 'deleted part') + (carry.has(b.id) ? ' (carries it)' : '')}</option>
        ))}
        <option value={P.skin.length}>Stay still</option>
      </select>
      <span className="bb-sep" />
      <div className="seg2 sm">
        {MODES.map(([m, label, Icon, title]) => (
          <button key={m} className={o.mode === m ? 'on' : ''} aria-pressed={o.mode === m} onClick={() => ed.setWeightBrush({ mode: m })} title={title}><Icon size={13} /> {label}</button>
        ))}
      </div>
      <label className="bb-size" title="Brush size on the screen">
        Size
        <input type="range" min={10} max={250} step={1} value={o.size} onChange={(e) => ed.setWeightBrush({ size: +e.target.value })} aria-label="Brush size" />
        <span>{o.size}</span>
      </label>
      <label className="bb-size" title="How much one stroke changes the weights">
        Strength
        <input type="range" min={5} max={100} step={5} value={Math.round(o.strength * 100)} onChange={(e) => ed.setWeightBrush({ strength: +e.target.value / 100 })} aria-label="Brush strength" />
        <span>{Math.round(o.strength * 100)}%</span>
      </label>
      <span className="bb-ramp" title="Blue: does not follow the bone · red: follows it fully" style={{ background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(weightColor).join(',')})` }} />
      <span className="bb-sep" />
      <button className="tbtn" onClick={ed.stopWeights} title="Stop painting (Esc)">Done</button>
    </div>
  );
}
