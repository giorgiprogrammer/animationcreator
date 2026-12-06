import { cutBounds, type Bounds } from './geometry';
import type { LayerProps, Pt2 } from './types';

/*
 * Mesh warp for pictures: a lattice of (c + 1) × (r + 1) control points over the picture's box
 * (for a cut-out part, over the part's own bounds, so the grid sits on what shows).
 * The 'warp' value lists every point's offset as fractions of that box's width and height
 * ("dx,dy,dx,dy,…", row by row; "" = at rest), so it animates with keys like any other property
 * and survives resizing. Between the points the offset follows a Catmull-Rom spline: smooth,
 * and exactly through every point that was dragged.
 */

const cache = new Map<string, Float64Array>();

export function parseWarp(s: string): Float64Array | null {
  if (!s) return null;
  let a = cache.get(s);
  if (a) return a;
  const parts = s.split(',');
  a = new Float64Array(parts.length);
  for (let i = 0; i < parts.length; i++) {
    const v = +parts[i];
    a[i] = isFinite(v) ? Math.max(-4, Math.min(4, v)) : 0;
  }
  if (cache.size > 600) cache.clear();
  cache.set(s, a);
  return a;
}

export function fmtWarp(a: ArrayLike<number>): string {
  let any = false;
  const out: string[] = [];
  for (let i = 0; i < a.length; i++) {
    const v = Math.round(a[i] * 1e5) / 1e5;
    if (v) any = true;
    out.push(String(v));
  }
  return any ? out.join(',') : '';
}

/** Blend two warps (lattices of different sizes cannot blend: the first holds). */
export function lerpWarp(a: string, b: string, u: number): string {
  const A = parseWarp(a), B = parseWarp(b);
  if (!A && !B) return '';
  if (A && B && A.length !== B.length) return u < 1 ? a : b;
  const n = (A ?? B)!.length, out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = A ? A[i] : 0, y = B ? B[i] : 0;
    out[i] = x + (y - x) * u;
  }
  return fmtWarp(out);
}

export function sameWarp(a: string, b: string, eps = 1e-5) {
  const A = parseWarp(a), B = parseWarp(b);
  if (!A || !B) return (A ?? B ?? []).every((v) => Math.abs(v) <= eps);
  if (A.length !== B.length) return false;
  for (let i = 0; i < A.length; i++) if (Math.abs(A[i] - B[i]) > eps) return false;
  return true;
}

/** Checks a warp read from a file: numbers, and the right count for a lattice of any size. */
export const cleanWarp = (v: unknown) => {
  const a = parseWarp(String(v ?? ''));
  return a && a.length % 2 === 0 && a.length <= 2 * 17 * 17 ? fmtWarp(a) : '';
};

/** The box the lattice spans, in the picture's local space. */
export function meshRect(P: LayerProps): Bounds {
  if (P.clips.length) {
    const b = cutBounds(P);
    if (b.w > 1e-3 && b.h > 1e-3) return b;
  }
  return { x: -P.w / 2, y: -P.h / 2, w: P.w, h: P.h };
}

export interface Mesh {
  c: number;
  r: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** offsets, fractions of w / h */
  d: Float64Array;
}

/** The picture's lattice, if it has one and it is not at rest. */
export function meshOf(P: LayerProps, warp: string): Mesh | null {
  const c = P.meshC | 0, r = P.meshR | 0;
  if (c < 1 || r < 1 || !warp) return null;
  const d = parseWarp(warp);
  if (!d || d.length !== 2 * (c + 1) * (r + 1)) return null;
  let moved = false;
  for (let i = 0; i < d.length && !moved; i++) if (Math.abs(d[i]) > 1e-6) moved = true;
  if (!moved) return null;
  const R = meshRect(P);
  return { c, r, x: R.x, y: R.y, w: Math.max(1e-6, R.w), h: Math.max(1e-6, R.h), d };
}

/** Catmull-Rom weights of the four neighbouring points. */
function crw(t: number): [number, number, number, number] {
  const t2 = t * t, t3 = t2 * t;
  return [0.5 * (-t3 + 2 * t2 - t), 0.5 * (3 * t3 - 5 * t2 + 2), 0.5 * (-3 * t3 + 4 * t2 + t), 0.5 * (t3 - t2)];
}

/** Where local point (x, y) of the picture goes. */
export function warpPt(m: Mesh, x: number, y: number): Pt2 {
  const { c, r, d } = m;
  const u = Math.min(c, Math.max(0, ((x - m.x) / m.w) * c)), v = Math.min(r, Math.max(0, ((y - m.y) / m.h) * r));
  const i = Math.min(c - 1, Math.floor(u)), j = Math.min(r - 1, Math.floor(v));
  const wu = crw(u - i), wv = crw(v - j);
  let dx = 0, dy = 0;
  for (let b = 0; b < 4; b++) {
    const jj = Math.min(r, Math.max(0, j - 1 + b));
    for (let a = 0; a < 4; a++) {
      const ii = Math.min(c, Math.max(0, i - 1 + a)), k = 2 * (jj * (c + 1) + ii), w = wu[a] * wv[b];
      dx += w * d[k];
      dy += w * d[k + 1];
    }
  }
  return [x + dx * m.w, y + dy * m.h];
}

/** Rest position of lattice point i (local units). */
export function latticeRest(P: LayerProps, i: number): Pt2 {
  const c = P.meshC | 0, r = P.meshR | 0, ii = i % (c + 1), jj = Math.floor(i / (c + 1)), R = meshRect(P);
  return [R.x + (ii / c) * R.w, R.y + (jj / r) * R.h];
}

/** Lattice point i where the warp puts it. */
export function latticePt(P: LayerProps, warp: string, i: number): Pt2 {
  const [x, y] = latticeRest(P, i), d = parseWarp(warp), R = meshRect(P);
  return d && d.length === 2 * ((P.meshC | 0) + 1) * ((P.meshR | 0) + 1) ? [x + d[2 * i] * R.w, y + d[2 * i + 1] * R.h] : [x, y];
}
