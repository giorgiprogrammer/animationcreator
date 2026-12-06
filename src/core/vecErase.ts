import pc, { type MultiPolygon, type Ring } from 'polygon-clipping';
import type { Pt2 } from './types';

/*
 * The eraser that cuts: a brush stroke (a filled outline, maybe with holes) minus the eraser's swept
 * circle. What is left can be nothing, the same shape with a bite out of it, a shape with a hole, or
 * several pieces.
 */

/**
 * A shape: its outline, then more rings. A ring wound like the outline is filled too (a merged shape can
 * have several separate pieces); a ring wound the other way is a hole. That is how a plain nonzero fill
 * draws it.
 */
export type Shape = Pt2[][];

/** The shape as the clipper takes it: the pieces, minus the holes. */
function geomOf(shape: Shape): MultiPolygon {
  const s0 = Math.sign(area(shape[0])) || 1, outs: Ring[] = [], holes: Ring[] = [];
  for (const r of shape) (Math.sign(area(r)) === -s0 ? holes : outs).push(r as Ring);
  if (outs.length === 1 && !holes.length) return [[outs[0]]];
  const solid = pc.union(...outs.map((r): Ring[] => [r]) as [Ring[], ...Ring[][]]);
  return holes.length ? pc.difference(solid, ...holes.map((h): Ring[] => [h])) : solid;
}

/** The filled area of a shape (pieces count, holes take away). */
const shapeArea = (shape: Shape) => {
  const s0 = Math.sign(area(shape[0])) || 1;
  return Math.abs(shape.reduce((s, r) => s + area(r) * s0, 0));
};

/** How many separate filled pieces a shape has. */
export const pieceCount = (shape: Shape) => {
  const s0 = Math.sign(area(shape[0])) || 1;
  return shape.filter((r) => Math.sign(area(r)) !== -s0).length;
};

/** One shape from several: their pieces and holes, all in one (as `Shape` describes). */
export function joinShapes(pieces: Shape[]): Shape {
  if (!pieces.length) return [];
  return [pieces[0][0], ...pieces[0].slice(1), ...pieces.slice(1).flat()];
}

/** All of `shapes` joined into one area: the pieces left, largest first. */
export function unionShapes(shapes: Shape[], minArea = 0.5): Shape[] {
  const gs = shapes.filter((s) => s.length && s[0].length >= 3).map(geomOf);
  if (!gs.length) return [];
  return tidy(gs.length === 1 ? gs[0] : pc.union(gs[0], ...gs.slice(1)), minArea).map((p) => p.s);
}

/** The eraser between two points: a circle of radius r dragged from a to b, as a polygon. */
export function capsule(a: Pt2, b: Pt2, r: number, seg = 10): Pt2[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], ang = Math.hypot(dx, dy) > 1e-9 ? Math.atan2(dy, dx) : 0, out: Pt2[] = [];
  // half circle round b, then half circle round a
  for (let i = 0; i <= seg; i++) {
    const t = ang - Math.PI / 2 + (Math.PI * i) / seg;
    out.push([b[0] + r * Math.cos(t), b[1] + r * Math.sin(t)]);
  }
  for (let i = 0; i <= seg; i++) {
    const t = ang + Math.PI / 2 + (Math.PI * i) / seg;
    out.push([a[0] + r * Math.cos(t), a[1] + r * Math.sin(t)]);
  }
  return out;
}

const area = (r: Pt2[]) => {
  let s = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return s / 2;
};

const box = (r: Pt2[]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
};

/** Rounded to hundredths, without repeated or closing points. */
function clean(r: Pt2[]): Pt2[] {
  const out: Pt2[] = [];
  for (const [x, y] of r) {
    const p: Pt2 = [Math.round(x * 100) / 100, Math.round(y * 100) / 100], l = out[out.length - 1];
    if (!l || l[0] !== p[0] || l[1] !== p[1]) out.push(p);
  }
  const f = out[0], l = out[out.length - 1];
  if (out.length > 1 && f[0] === l[0] && f[1] === l[1]) out.pop();
  return out;
}

/**
 * `shape` minus polygon `cut` (both in the same space). Null when the eraser does not touch it; else
 * the pieces left, largest first (empty: all of it is gone). Bits smaller than `minArea` are dropped.
 */
export function cutShape(shape: Shape, cut: Pt2[], minArea = 0.5): Shape[] | null {
  if (!shape.length || shape[0].length < 3) return null;
  const a = box(shape.flat()), b = box(cut);
  if (b.x0 > a.x1 || b.x1 < a.x0 || b.y0 > a.y1 || b.y1 < a.y0) return null;
  let res: MultiPolygon;
  try {
    res = pc.difference(geomOf(shape), [cut as Ring]);
  } catch {
    return null; // a shape the clipper cannot take: leave it as it is
  }
  const pieces = tidy(res, minArea);
  // unchanged when nothing was taken
  const before = shapeArea(shape);
  const after = pieces.reduce((s, p) => s + p.a - p.s.slice(1).reduce((t, h) => t + Math.abs(area(h)), 0), 0);
  if (pieces.length === 1 && Math.abs(before - after) < minArea * 0.5) return null;
  return pieces.map((p) => p.s);
}

/** The clipper's polygons as shapes: outline one way, holes the other, bits under minArea gone, largest first. */
function tidy(res: MultiPolygon, minArea: number): { s: Shape; a: number }[] {
  const pieces: { s: Shape; a: number }[] = [];
  for (const poly of res) {
    const rings = poly.map((r) => clean(r as Pt2[])).filter((r) => r.length >= 3 && Math.abs(area(r)) >= minArea);
    if (!rings.length || Math.abs(area(rings[0])) < minArea) continue;
    // outline one way, holes the other
    const outer = area(rings[0]) < 0 ? rings[0].slice().reverse() : rings[0];
    const holes = rings.slice(1).map((h) => (area(h) > 0 ? h.slice().reverse() : h));
    pieces.push({ s: [outer, ...holes], a: Math.abs(area(outer)) });
  }
  return pieces.sort((x, y) => y.a - x.a);
}

/**
 * The lasso: `shape` split by the closed loop `loop` into the pieces inside it and the pieces outside.
 * Null when the loop is nowhere near it.
 */
export function splitShape(shape: Shape, loop: Pt2[], minArea = 0.5): { inside: Shape[]; outside: Shape[] } | null {
  if (!shape.length || shape[0].length < 3 || loop.length < 3) return null;
  const a = box(shape.flat()), b = box(loop);
  if (b.x0 > a.x1 || b.x1 < a.x0 || b.y0 > a.y1 || b.y1 < a.y0) return null;
  try {
    const g = geomOf(shape);
    const inside = tidy(pc.intersection(g, [loop as Ring]), minArea).map((p) => p.s);
    const outside = tidy(pc.difference(g, [loop as Ring]), minArea).map((p) => p.s);
    return { inside, outside };
  } catch {
    return null;
  }
}

/** Is (x, y) inside the closed polygon `r` (even-odd)? */
export function inPoly(r: Pt2[], x: number, y: number): boolean {
  let o = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) o = !o;
  }
  return o;
}
