import { apply } from '../../core/mat';
import { bez, curveSeg, posEnds } from '../../core/motion';
import { numAt } from '../../core/props';
import type { Layer, Pt } from '../../core/types';
import { clamp } from '../../core/util';
import { ed } from '../../state/editor';

/*
 * The motion path on the stage: the route a layer travels, a dot per frame (close dots = slow),
 * a square per position key, a ◇ in the middle of each stretch to bend it, and round handles on
 * bent stretches. Everything is drawn where it is at that moment (an animated parent moves it).
 */

export type MotionHit = { k: 'key' | 'bend' | 'out' | 'in'; t: number } | { k: 'trail'; t: number };

interface Model {
  keys: { t: number; s: Pt }[];
  segs: { t: number; mid: Pt; c1?: Pt; c2?: Pt; a: Pt; b: Pt }[];
  trail: { t: number; s: Pt }[];
}

const scr = (L: Layer, t: number, x: number, y: number): Pt => {
  const w = apply(ed.parentMat(L, t), x, y);
  return ed.toScreen(w[0], w[1]);
};

/** Whether `L` has a path to show (two or more moments with position keys). */
export function hasMotion(L: Layer) {
  const ts = new Set([...(L.tracks.x ?? []), ...(L.tracks.y ?? [])].map((k) => Math.round(k.t * 1e4)));
  return ts.size >= 2;
}

function model(L: Layer): Model {
  const { doc } = ed, fps = doc.fps, pk = ed.posKeys(L);
  const keys = pk.map((k) => ({ t: k.t, s: scr(L, k.t, k.x, k.y) }));
  const trail: Model['trail'] = [];
  if (pk.length >= 2) {
    const a = pk[0].t, b = pk[pk.length - 1].t, n = clamp(Math.round((b - a) * fps), 1, 1200);
    for (let i = 0; i <= n; i++) {
      const t = a + ((b - a) * i) / n;
      trail.push({ t, s: scr(L, t, numAt(L, 'x', t), numAt(L, 'y', t)) });
    }
  }
  const segs: Model['segs'] = [];
  const xs = L.tracks.x ?? [];
  for (let j = 0; j < pk.length - 1; j++) {
    const A = pk[j], B = pk[j + 1], i = xs.findIndex((k) => Math.abs(k.t - A.t) < 1e-4);
    const s = i >= 0 ? curveSeg(L, i) : null;
    const a = scr(L, A.t, A.x, A.y), b = scr(L, B.t, B.x, B.y);
    if (s) {
      const m = bez(s, 0.5);
      segs.push({ t: A.t, a, b, mid: scr(L, A.t, m[0], m[1]), c1: scr(L, A.t, s.c1[0], s.c1[1]), c2: scr(L, B.t, s.c2[0], s.c2[1]) });
    } else if (Math.hypot(B.x - A.x, B.y - A.y) > 0.5) {
      // a straight stretch: the ◇ sits halfway (only between x / y keys that pair up, or that can be paired)
      const e = i >= 0 ? posEnds(L, i) : null;
      const m = e ? [(e.p0[0] + e.p1[0]) / 2, (e.p0[1] + e.p1[1]) / 2] : [(A.x + B.x) / 2, (A.y + B.y) / 2];
      segs.push({ t: A.t, a, b, mid: scr(L, A.t, m[0], m[1]) });
    }
  }
  return { keys, segs, trail };
}

/** Draw the path of `L`; `edit` adds the squares' handles for reshaping. */
export function drawMotion(c: CanvasRenderingContext2D, L: Layer, edit: boolean) {
  if (!hasMotion(L)) return;
  const m = model(L), sel = ed.ui.selKeys, ACC = '#5b8cff';
  c.save();
  // the route
  c.strokeStyle = 'rgba(91,140,255,.55)';
  c.lineWidth = 1.5;
  c.beginPath();
  m.trail.forEach((p, i) => (i ? c.lineTo(p.s.x, p.s.y) : c.moveTo(p.s.x, p.s.y)));
  c.stroke();
  // a dot per frame: the gaps show the speed
  const avg = m.trail.length > 1 ? m.trail.slice(1).reduce((n, p, i) => n + Math.hypot(p.s.x - m.trail[i].s.x, p.s.y - m.trail[i].s.y), 0) / (m.trail.length - 1) : 0;
  if (avg > 2.5) {
    c.fillStyle = 'rgba(140,175,255,.9)';
    for (const p of m.trail) {
      c.beginPath();
      c.arc(p.s.x, p.s.y, 1.6, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (edit) {
    // handles of bent stretches
    c.lineWidth = 1;
    for (const s of m.segs) {
      if (!s.c1 || !s.c2) continue;
      c.strokeStyle = 'rgba(91,140,255,.8)';
      c.beginPath();
      c.moveTo(s.a.x, s.a.y);
      c.lineTo(s.c1.x, s.c1.y);
      c.moveTo(s.b.x, s.b.y);
      c.lineTo(s.c2.x, s.c2.y);
      c.stroke();
      for (const h of [s.c1, s.c2]) {
        c.beginPath();
        c.arc(h.x, h.y, 4, 0, Math.PI * 2);
        c.fillStyle = '#14161b';
        c.fill();
        c.strokeStyle = ACC;
        c.stroke();
      }
    }
    // bend points
    for (const s of m.segs) {
      c.beginPath();
      c.moveTo(s.mid.x, s.mid.y - 4.5);
      c.lineTo(s.mid.x + 4.5, s.mid.y);
      c.lineTo(s.mid.x, s.mid.y + 4.5);
      c.lineTo(s.mid.x - 4.5, s.mid.y);
      c.closePath();
      c.fillStyle = s.c1 ? ACC : '#14161b';
      c.fill();
      c.strokeStyle = ACC;
      c.stroke();
    }
  }
  // the keys
  c.lineWidth = 1;
  for (const k of m.keys) {
    const on = [...(L.tracks.x ?? []), ...(L.tracks.y ?? [])].some((q) => Math.abs(q.t - k.t) < 1e-4 && sel.has(q.id));
    c.fillStyle = on ? '#ffffff' : '#f2c14e';
    c.strokeStyle = '#0b0c0f';
    c.fillRect(k.s.x - 4, k.s.y - 4, 8, 8);
    c.strokeRect(k.s.x - 4, k.s.y - 4, 8, 8);
  }
  c.restore();
}

/** What is under screen point (x, y) on the path of `L`: handles first, then keys, bend points, the route. */
export function motionHit(L: Layer, x: number, y: number): MotionHit | null {
  if (!hasMotion(L)) return null;
  const m = model(L), near = (p: Pt, r: number) => Math.hypot(p.x - x, p.y - y) <= r;
  for (const s of m.segs) {
    if (s.c1 && near(s.c1, 7)) return { k: 'out', t: s.t };
    if (s.c2 && near(s.c2, 7)) return { k: 'in', t: s.t };
  }
  for (const k of m.keys) if (near(k.s, 7)) return { k: 'key', t: k.t };
  for (const s of m.segs) if (near(s.mid, 7)) return { k: 'bend', t: s.t };
  let best: { t: number; d: number } | null = null;
  for (const p of m.trail) {
    const d = Math.hypot(p.s.x - x, p.s.y - y);
    if (d <= 6 && (!best || d < best.d)) best = { t: p.t, d };
  }
  return best ? { k: 'trail', t: best.t } : null;
}
