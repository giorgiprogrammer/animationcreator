import { Combine, Group, Trash2 } from 'lucide-react';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

/** Options for the lasso, floating over the stage. */
export function LassoBar() {
  useVersion();
  const poly = ed.ui.lassoPoly, n = ed.ui.sel.length;
  return (
    <div id="brushbar" role="toolbar" aria-label="Lasso options" onPointerDown={(e) => e.stopPropagation()}>
      <div className="seg2 sm" role="group" aria-label="Lasso shape">
        <button className={!poly ? 'on' : ''} aria-pressed={!poly} onClick={() => ed.setLassoPoly(false)} title="Drag a loop freehand">Freehand</button>
        <button className={poly ? 'on' : ''} aria-pressed={poly} onClick={() => ed.setLassoPoly(true)} title="Click the corners; click the first one, double-click or Enter closes the loop">Polygon</button>
      </div>
      <span className="bb-sep" />
      <span className="bb-lbl">{n ? `${n} picked` : 'Nothing picked'}</span>
      <button className="tbtn" disabled={!n} onClick={() => ed.groupSelection()} title="Put the picked pieces in one group, to turn, resize or animate them together (Ctrl+G)"><Group size={14} /> Group</button>
      <button className="tbtn" disabled={ed.mergeables().length < 2} onClick={ed.mergeSelection} title="Join the picked strokes of one colour into one shape (Ctrl+M)"><Combine size={14} /> Merge</button>
      <button className="tbtn" disabled={!n} onClick={ed.deleteLayers} title="Delete the picked pieces (Del)"><Trash2 size={14} /> Delete</button>
    </div>
  );
}
