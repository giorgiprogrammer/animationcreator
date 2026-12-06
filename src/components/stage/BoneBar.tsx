import { Pin, PinOff } from 'lucide-react';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

const CHAINS: [number, string, string][] = [
  [1, '1', 'Only the joint above the part you drag'],
  [2, '2', 'Two joints: an arm (shoulder, elbow) or a leg (hip, knee)'],
  [3, '3', 'Three joints'],
  [99, 'All', 'Every joint up to the top of the character'],
];

/** Options for the bones tool, floating over the stage. */
export function BoneBar() {
  useVersion();
  const n = ed.ui.bones.chain, P = ed.primary(), canPin = !!P && !!P.parent && P.type !== 'camera';
  return (
    <div id="brushbar" role="toolbar" aria-label="Bones options" onPointerDown={(e) => e.stopPropagation()}>
      <span className="bb-lbl">Joints</span>
      <div className="seg2 sm">
        {CHAINS.map(([v, l, title]) => (
          <button key={v} className={n === v ? 'on' : ''} aria-pressed={n === v} onClick={() => ed.setBoneChain(v)} title={title}>{l}</button>
        ))}
      </div>
      <span className="bb-sep" />
      <button className={'tbtn' + (P?.props.pin ? ' on' : '')} disabled={!canPin} onClick={ed.togglePin}
        title="A pinned part stays where it is when you move the body: feet on the floor, a hand on a table">
        {P?.props.pin ? <PinOff size={14} /> : <Pin size={14} />} {P?.props.pin ? 'Unpin' : 'Pin'}{P && canPin ? ` ${P.name}` : ''}
      </button>
    </div>
  );
}
