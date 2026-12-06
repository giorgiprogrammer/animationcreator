import { Check, X } from 'lucide-react';
import { TRACE_PRESETS } from '../../core/trace';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

/** Settings for tracing a picture into shapes, floating over the stage while the result is tried out. */
export function TraceBar() {
  useVersion();
  const S = ed.traceSession();
  if (!S) return null;
  const o = ed.ui.traceOpts, same = (p: typeof o) => p.colors === o.colors && p.detail === o.detail && p.smooth === o.smooth && p.dropBg === o.dropBg;
  return (
    <div id="brushbar" className="two" role="toolbar" aria-label="Trace options" onPointerDown={(e) => e.stopPropagation()}>
      <div className="bb-row">
        <span className="bb-lbl">Trace {S.L.name}</span>
        {TRACE_PRESETS.map(([name, hint, p]) => (
          <button key={name} className={'tbtn' + (same(p) ? ' on2' : '')} title={hint} onClick={() => ed.setTraceOpts(p)}>{name}</button>
        ))}
        <span className="bb-sep" />
        <span className="bb-lbl" title="Shapes and points made">{S.T.shapes} shapes · {S.T.points.toLocaleString()} pts</span>
      </div>
      <div className="bb-row">
        <label className="bb-size" title="How many colours the picture is made of">
          Colours
          <input type="range" min={2} max={24} step={1} value={o.colors} onChange={(e) => ed.setTraceOpts({ colors: +e.target.value })} aria-label="Colours" />
          <span>{o.colors}</span>
        </label>
        <label className="bb-size" title="Low: big simple shapes · high: small details too (more points)">
          Detail
          <input type="range" min={0} max={100} step={5} value={o.detail} onChange={(e) => ed.setTraceOpts({ detail: +e.target.value })} aria-label="Detail" />
          <span>{o.detail}</span>
        </label>
        <label className="bb-chk" title="Round outlines (off: straight segments)">
          <input type="checkbox" checked={o.smooth} onChange={(e) => ed.setTraceOpts({ smooth: e.target.checked })} /> Smooth
        </label>
        <label className="bb-chk" title="Leave out the colour round the edges: the paper of a drawing, a plain backdrop">
          <input type="checkbox" checked={o.dropBg} onChange={(e) => ed.setTraceOpts({ dropBg: e.target.checked })} /> No background
        </label>
        <span className="bb-sep" />
        <button className="tbtn on2" onClick={ed.traceDone} title="Keep these shapes (Enter)"><Check size={14} /> Done</button>
        <button className="tbtn" onClick={ed.traceCancel} title="Throw the shapes away and show the picture again"><X size={14} /> Cancel</button>
      </div>
    </div>
  );
}
