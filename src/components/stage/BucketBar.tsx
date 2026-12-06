import { PaintBucket } from 'lucide-react';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

const GAPS: [number, string][] = [[0, 'None'], [3, 'Small'], [8, 'Medium'], [16, 'Large']];

/** Options for the paint bucket, floating over the stage. */
export function BucketBar() {
  useVersion();
  const B = ed.ui.brush, g = ed.ui.bucketGap;
  return (
    <div id="brushbar" role="toolbar" aria-label="Paint bucket options" onPointerDown={(e) => e.stopPropagation()}>
      <PaintBucket size={14} aria-hidden />
      <input type="color" value={B.color} onChange={(e) => ed.setBrush({ color: e.target.value })} aria-label="Fill colour" title="Fill colour (the brush uses it too)" />
      <label className="bb-chk" title="Lines often do not quite meet: the bucket closes gaps up to this wide (on screen) so the fill does not run out">Gap
        <select value={GAPS.some(([v]) => v === g) ? g : 3} onChange={(e) => ed.setBucketGap(+e.target.value)} aria-label="Close gaps">
          {GAPS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </label>
    </div>
  );
}
