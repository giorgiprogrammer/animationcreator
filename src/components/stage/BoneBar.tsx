import { Move, PenLine, Pin, PinOff } from 'lucide-react';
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
  const n = ed.ui.bones.chain, P = ed.primary(), canPin = !!P && !!P.parent && P.type !== 'camera', mode = ed.ui.bones.mode, D = ed.ui.boneDraw;
  const modes = (
    <div className="seg2 sm">
      <button className={mode === 'pose' ? 'on' : ''} aria-pressed={mode === 'pose'} onClick={() => ed.setBoneMode('pose')} title="Pose: drag a bone (or a hand, a foot) and the limb bends"><Move size={14} /> Pose</button>
      <button className={mode === 'draw' ? 'on' : ''} aria-pressed={mode === 'draw'} onClick={() => ed.setBoneMode('draw')} title="Draw bones on a picture: click joint after joint (shoulder, elbow, wrist)"><PenLine size={14} /> Draw</button>
    </div>
  );
  if (mode === 'draw')
    return (
      <div id="brushbar" role="toolbar" aria-label="Bones options" onPointerDown={(e) => e.stopPropagation()}>
        {modes}
        <span className="bb-sep" />
        <span className="bb-lbl">{D ? `${D.pts.length - 1} bone${D.pts.length === 2 ? '' : 's'} · click the next joint · double-click or Enter ends` : 'Click where the first bone starts (a shoulder, a hip)'}</span>
        {D && <button className="tbtn" onClick={ed.finishBones} disabled={D.pts.length < 2}>Done</button>}
      </div>
    );
  return (
    <div id="brushbar" role="toolbar" aria-label="Bones options" onPointerDown={(e) => e.stopPropagation()}>
      {modes}
      <span className="bb-sep" />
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
