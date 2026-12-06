import { easeFn } from './easing';
import type { Keyframe, Layer, Pt2 } from './types';

/*
 * Motion paths. Between two position keys (an x key and a y key at the same moment, at both ends)
 * the layer can travel along a cubic curve instead of a straight line. The curve's handles live on
 * the x key that starts the segment (`sp`: out handle from this point, in handle from the next one).
 * The key's easing still sets the speed: it is applied to the distance along the curve.
 */

export type Sp = [number, number, number, number];

const EPS = 1e-4;
const at = (tr: Keyframe[], t: number) => tr.find((k) => Math.abs(k.t - t) < EPS);

export interface PosSeg {
  /** index of the x key that starts the segment */
  i: number;
  a: Keyframe;
  b: Keyframe;
  p0: Pt2;
  p1: Pt2;
  c1: Pt2;
  c2: Pt2;
}

/** The two ends of position segment `i` when x and y keys pair up there (and no y key sits between), else null. */
export function posEnds(L: Layer, i: number): { a: Keyframe; b: Keyframe; p0: Pt2; p1: Pt2 } | null {
  const xs = L.tracks.x, ys = L.tracks.y;
  if (!xs || !ys) return null;
  const a = xs[i], b = xs[i + 1];
  if (!a || !b) return null;
  const ya = at(ys, a.t), yb = at(ys, b.t);
  if (!ya || !yb || ys.some((k) => k.t > a.t + EPS && k.t < b.t - EPS)) return null;
  return { a, b, p0: [a.v as number, ya.v as number], p1: [b.v as number, yb.v as number] };
}

/** Segment `i` as a curve, or null when it is a straight line. */
export function curveSeg(L: Layer, i: number): PosSeg | null {
  const e = L.tracks.x?.[i]?.sp ? posEnds(L, i) : null;
  if (!e) return null;
  const sp = e.a.sp!;
  return { i, ...e, c1: [e.p0[0] + sp[0], e.p0[1] + sp[1]], c2: [e.p1[0] + sp[2], e.p1[1] + sp[3]] };
}

export function bez(s: PosSeg, u: number): Pt2 {
  const v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, D = u * u * u;
  return [A * s.p0[0] + B * s.c1[0] + C * s.c2[0] + D * s.p1[0], A * s.p0[1] + B * s.c1[1] + C * s.c2[1] + D * s.p1[1]];
}

/** Curve parameter at fraction `f` of the length, so a linear key moves at an even speed. */
export function paramAt(s: PosSeg, f: number): number {
  const N = 32, len = [0];
  let prev = s.p0;
  for (let j = 1; j <= N; j++) {
    const p = bez(s, j / N);
    len.push(len[j - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
    prev = p;
  }
  const total = len[N];
  if (total < 1e-9) return f;
  const want = Math.min(1, Math.max(0, f)) * total;
  let j = 1;
  while (j < N && len[j] < want) j++;
  const d = len[j] - len[j - 1];
  return (j - 1 + (d > 0 ? (want - len[j - 1]) / d : 0)) / N;
}

/** Where the layer is on a curved segment at time `t` (parent space), or null when `t` is not on one. */
export function curvePos(L: Layer, t: number): Pt2 | null {
  const xs = L.tracks.x;
  if (!xs || xs.length < 2 || !xs.some((k) => k.sp)) return null;
  if (t <= xs[0].t || t >= xs[xs.length - 1].t) return null;
  let i = 0;
  while (i < xs.length - 2 && xs[i + 1].t <= t) i++;
  const s = curveSeg(L, i);
  if (!s) return null;
  const f = easeFn(s.a);
  if (!f || s.b.t <= s.a.t) return s.p0;
  return bez(s, paramAt(s, f((t - s.a.t) / (s.b.t - s.a.t))));
}

/** Split a curve at parameter `u`: handles for the part before and the part after, and the point between. */
export function splitCurve(s: PosSeg, u: number): { first: Sp; second: Sp; m: Pt2 } {
  const L = (p: Pt2, q: Pt2): Pt2 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
  const a = L(s.p0, s.c1), b = L(s.c1, s.c2), c = L(s.c2, s.p1), d = L(a, b), e = L(b, c), m = L(d, e);
  return {
    first: [a[0] - s.p0[0], a[1] - s.p0[1], d[0] - m[0], d[1] - m[1]],
    second: [e[0] - m[0], e[1] - m[1], c[0] - s.p1[0], c[1] - s.p1[1]],
    m,
  };
}

/**
 * Handles of a smooth curve through `pts` (Catmull-Rom, the same curve a smooth pen path draws).
 * A point where the layer rests (the same place twice) gets no tangent, so it stops there without a loop.
 */
export function smoothHandles(pts: Pt2[], closed = false): Sp[] {
  const n = pts.length, same = (p: Pt2, q: Pt2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5;
  const get = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.min(n - 1, Math.max(0, i))]);
  const tan = (i: number): Pt2 => {
    const p = get(i);
    if (!closed && n > 1 && ((i > 0 && same(p, get(i - 1))) || (i < n - 1 && same(p, get(i + 1))))) return [0, 0];
    const a = get(i - 1), b = get(i + 1);
    return [(b[0] - a[0]) / 6, (b[1] - a[1]) / 6];
  };
  const out: Sp[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const t0 = tan(i), t1 = tan(i + 1);
    out.push([t0[0], t0[1], -t1[0], -t1[1]]);
  }
  return out;
}

/** Handles that bend a straight segment so it passes through `m` halfway. */
export function bendThrough(p0: Pt2, p1: Pt2, m: Pt2): Sp {
  // the quadratic through m at u = 1/2, written as a cubic
  const q: Pt2 = [2 * m[0] - (p0[0] + p1[0]) / 2, 2 * m[1] - (p0[1] + p1[1]) / 2];
  return [((q[0] - p0[0]) * 2) / 3, ((q[1] - p0[1]) * 2) / 3, ((q[0] - p1[0]) * 2) / 3, ((q[1] - p1[1]) * 2) / 3];
}
