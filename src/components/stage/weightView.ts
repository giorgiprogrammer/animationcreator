import { bonesOf } from '../../core/bones';
import { apply } from '../../core/mat';
import { effWarp, skinWeights } from '../../core/skin';
import type { Layer, Pt } from '../../core/types';
import { meshOf, meshRect, warpPt } from '../../core/warp';
import { ed } from '../../state/editor';

/** Weight 0 … 1 as a colour: blue (does not follow) through green and yellow to red (follows fully). */
export const weightColor = (w: number) => `hsl(${Math.round(240 * (1 - Math.max(0, Math.min(1, w))))},90%,52%)`;

let off: HTMLCanvasElement | null = null;

/**
 * Weight painting: the picture tinted by how much each part follows the bone being painted (a heat map
 * over its bent mesh), that bone drawn bright, and the brush circle at the mouse.
 */
export function drawWeights(c: CanvasRenderingContext2D, L: Layer, t: number) {
  const P = L.props, C = P.meshC | 0, Rr = P.meshR | 0, k = P.skin.length + 1, col = Math.min(ed.ui.weightCol, k - 1);
  const W = skinWeights(P), m = meshOf(P, effWarp(ed.doc, L, t)), M = ed.worldMat(L, t), R = meshRect(P);
  const S = 3, nx = C * S, ny = Rr * S;
  const pts: Pt[] = [], ws: number[] = [];
  const wAt = (i: number, j: number) => W[(j * (C + 1) + i) * k + col];
  for (let y = 0; y <= ny; y++)
    for (let x = 0; x <= nx; x++) {
      const lx = R.x + (R.w * x) / nx, ly = R.y + (R.h * y) / ny, q = m ? warpPt(m, lx, ly) : [lx, ly], g = apply(M, q[0], q[1]);
      pts.push(ed.toScreen(g[0], g[1]));
      // weights between mesh points: bilinear
      const u = x / S, v = y / S, i = Math.min(C - 1, Math.floor(u)), j = Math.min(Rr - 1, Math.floor(v)), fu = u - i, fv = v - j;
      ws.push((wAt(i, j) * (1 - fu) + wAt(i + 1, j) * fu) * (1 - fv) + (wAt(i, j + 1) * (1 - fu) + wAt(i + 1, j + 1) * fu) * fv);
    }
  // drawn solid on a canvas of its own, then laid over see-through (no seams between the little quads)
  off ??= document.createElement('canvas');
  if (off.width !== c.canvas.width || off.height !== c.canvas.height) {
    off.width = c.canvas.width;
    off.height = c.canvas.height;
  }
  const o = off.getContext('2d')!;
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, off.width, off.height);
  o.setTransform(c.getTransform());
  o.lineWidth = 1;
  o.lineJoin = 'round';
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const a = y * (nx + 1) + x, q = [a, a + 1, a + nx + 2, a + nx + 1], w = (ws[q[0]] + ws[q[1]] + ws[q[2]] + ws[q[3]]) / 4;
      o.beginPath();
      o.moveTo(pts[q[0]].x, pts[q[0]].y);
      for (let e = 1; e < 4; e++) o.lineTo(pts[q[e]].x, pts[q[e]].y);
      o.closePath();
      o.fillStyle = o.strokeStyle = weightColor(w);
      o.fill();
      o.stroke();
    }
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 0.55;
  c.drawImage(off, 0, 0);
  c.restore();
  // the mesh points, coloured by their weight
  c.save();
  for (let j = 0; j <= Rr; j++)
    for (let i = 0; i <= C; i++) {
      const p = pts[j * S * (nx + 1) + i * S];
      c.beginPath();
      c.arc(p.x, p.y, 3, 0, Math.PI * 2);
      c.fillStyle = weightColor(wAt(i, j));
      c.strokeStyle = 'rgba(0,0,0,.6)';
      c.lineWidth = 1;
      c.fill();
      c.stroke();
    }
  c.restore();
}

/** Over the skeleton: the bone being painted, bright, and the brush circle. */
export function drawWeightBrush(c: CanvasRenderingContext2D, L: Layer, t: number) {
  const P = L.props, k = P.skin.length + 1, col = Math.min(ed.ui.weightCol, k - 1);
  c.save();
  const id = col < k - 1 ? P.skin[col].id : null;
  for (const B of id ? bonesOf(ed.doc, t) : []) {
    if (B.owner.id !== id) continue;
    const a = ed.toScreen(B.a[0], B.a[1]), b = ed.toScreen(B.b[0], B.b[1]);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(0,0,0,.7)';
    c.lineWidth = 7;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    c.strokeStyle = '#ffd84d';
    c.lineWidth = 3.5;
    c.stroke();
  }
  // the brush
  const ms = ed.ui.mouse;
  if (ms) {
    c.beginPath();
    c.arc(ms.x, ms.y, ed.ui.wpaint.size, 0, Math.PI * 2);
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(0,0,0,.55)';
    c.stroke();
    c.lineWidth = 1.5;
    c.strokeStyle = '#fff';
    c.stroke();
  }
  c.restore();
}
