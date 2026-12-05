import { bzOf } from '../../core/easing';
import type { Keyframe } from '../../core/types';
import { clamp, num } from '../../core/util';
import { ed } from '../../state/editor';

const X = (x: number) => num(20 + x * 200, 2);
const Y = (v: number) => num(10 + (1.5 - v) * 100, 2);

/** Cubic-bezier graph for the selected key's outgoing segment; both handles are draggable. */
export function CurveEditor({ k, disabled }: { k: Keyframe; disabled?: boolean }) {
  const drag = (h: number) => (e: React.PointerEvent<SVGCircleElement>) => {
    if (disabled) return;
    e.preventDefault();
    const svg = e.currentTarget.ownerSVGElement!;
    svg.setPointerCapture(e.pointerId);
    ed.begin();
    const mv = (ev: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      const vx = ((ev.clientX - r.left) / r.width) * 240, vy = ((ev.clientY - r.top) / r.height) * 220;
      ed.setBzHandle(h, num(clamp((vx - 20) / 200, 0, 1), 3), num(clamp(1.5 - (vy - 10) / 100, -0.5, 1.5), 3));
    };
    const up = () => {
      svg.removeEventListener('pointermove', mv);
      svg.removeEventListener('pointerup', up);
      svg.removeEventListener('pointercancel', up);
      ed.end();
    };
    svg.addEventListener('pointermove', mv);
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
  };
  const [x1, y1, x2, y2] = bzOf(k);
  return (
    <svg id="curve" viewBox="0 0 240 220" role="img" aria-label="Easing curve editor: drag the two handles">
      <rect className="cv-box" x={20} y={Y(1)} width={200} height={100} />
      {[1, 2, 3].map((i) => (
        <g key={i}>
          <line className="cv-g" x1={X(i / 4)} y1={Y(1)} x2={X(i / 4)} y2={Y(0)} />
          <line className="cv-g" x1={20} y1={Y(i / 4)} x2={220} y2={Y(i / 4)} />
        </g>
      ))}
      <line className="cv-diag" x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} />
      {k.ease === 'hold' ? (
        <path className="cv-line" d={`M${X(0)} ${Y(0)} H${X(1)} V${Y(1)}`} />
      ) : (
        <>
          <line className="cv-arm" x1={X(0)} y1={Y(0)} x2={X(x1)} y2={Y(y1)} />
          <line className="cv-arm" x1={X(1)} y1={Y(1)} x2={X(x2)} y2={Y(y2)} />
          <path className="cv-line" d={`M${X(0)} ${Y(0)} C${X(x1)} ${Y(y1)} ${X(x2)} ${Y(y2)} ${X(1)} ${Y(1)}`} />
          <circle className="cv-h" cx={X(x1)} cy={Y(y1)} r={6} onPointerDown={drag(0)} />
          <circle className="cv-h" cx={X(x2)} cy={Y(y2)} r={6} onPointerDown={drag(1)} />
        </>
      )}
      <circle className="cv-end" cx={X(0)} cy={Y(0)} r={3} />
      <circle className="cv-end" cx={X(1)} cy={Y(1)} r={3} />
    </svg>
  );
}
