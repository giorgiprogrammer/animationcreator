import { valueAt } from '../../core/props';
import type { Layer, Pt } from '../../core/types';
import { latticePt, meshOf, meshRect, warpPt } from '../../core/warp';
import { ed } from '../../state/editor';
import { toScreenM } from './drawStage';

/** Screen positions of a picture's mesh points at the playhead. */
export function meshScreenPts(L: Layer): Pt[] {
  const P = L.props, warp = String(valueAt(L, 'warp', ed.curT())), M = ed.worldMat(L), n = (P.meshC + 1) * (P.meshR + 1);
  return Array.from({ length: n }, (_, i) => {
    const [x, y] = latticePt(P, warp, i);
    return toScreenM(M, x, y);
  });
}

/** The mesh point under screen point (sx, sy), or -1. */
export function meshPtAt(L: Layer, sx: number, sy: number) {
  let best = -1, bd = 9;
  meshScreenPts(L).forEach((p, i) => {
    const d = Math.hypot(p.x - sx, p.y - sy);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

/** The mesh over a picture being bent: curved grid lines (as the picture bends) and the points. */
export function drawMesh(c: CanvasRenderingContext2D, L: Layer, hot: number) {
  const P = L.props, warp = String(valueAt(L, 'warp', ed.curT())), m = meshOf(P, warp), M = ed.worldMat(L), R = meshRect(P);
  const at = (x: number, y: number) => {
    const q = m ? warpPt(m, x, y) : [x, y];
    return toScreenM(M, q[0], q[1]);
  };
  c.save();
  c.strokeStyle = 'rgba(61,220,151,.75)';
  c.lineWidth = 1;
  const S = 12;
  for (let j = 0; j <= P.meshR; j++) {
    c.beginPath();
    for (let k = 0; k <= P.meshC * S; k++) {
      const p = at(R.x + (R.w * k) / (P.meshC * S), R.y + (R.h * j) / P.meshR);
      if (k) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y);
    }
    c.stroke();
  }
  for (let i = 0; i <= P.meshC; i++) {
    c.beginPath();
    for (let k = 0; k <= P.meshR * S; k++) {
      const p = at(R.x + (R.w * i) / P.meshC, R.y + (R.h * k) / (P.meshR * S));
      if (k) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y);
    }
    c.stroke();
  }
  meshScreenPts(L).forEach((p, i) => {
    c.beginPath();
    c.arc(p.x, p.y, i === hot ? 6 : 4.5, 0, Math.PI * 2);
    c.fillStyle = i === hot ? '#3ddc97' : '#11141a';
    c.strokeStyle = '#3ddc97';
    c.lineWidth = 2;
    c.fill();
    c.stroke();
  });
  c.restore();
}

/** Mesh point under the mouse (highlighted). */
export const meshHover = { i: -1 };
