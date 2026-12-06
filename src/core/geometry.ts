import type { Cut, Layer, LayerProps, LayerState, Pt, Pt2 } from './types';
import { clamp, num } from './util';
import { meshOf, warpPt, type Mesh } from './warp';

export interface Bounds { x: number; y: number; w: number; h: number }

const measure = document.createElement('canvas').getContext('2d')!;

export const fontOf = (P: LayerProps) =>
  `${P.fontWeight || 400} ${P.fontSize}px "${String(P.fontFamily || 'Inter').replace(/"/g, '')}", system-ui, sans-serif`;

function rrect(p: Path2D, x: number, y: number, w: number, h: number, r: number) {
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
}

export function starPts(P: LayerProps): Pt2[] {
  const n = clamp(Math.round(P.points) || 5, 3, 32), ir = clamp(P.inner, 0.05, 1), a: Pt2[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ir : 1, ang = -Math.PI / 2 + (i * Math.PI) / n;
    a.push([(Math.cos(ang) * P.w) / 2 * r, (Math.sin(ang) * P.h) / 2 * r]);
  }
  return a;
}

/** SVG path data; `smooth` turns the points into a Catmull-Rom spline. */
export function pathD(pts: Pt2[], closed: boolean, smooth: boolean) {
  if (!pts || !pts.length) return '';
  const f = (v: number) => num(v, 2);
  if (!smooth || pts.length < 3) return 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join(' L') + (closed ? ' Z' : '');
  const n = pts.length, get = (i: number) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + (closed ? ' Z' : '');
}

/** Local-space outline (centred on the layer origin) and its bounds; `warp` = a picture's warp at the moment shown. */
export function geom(L: Layer, warp?: string): { path: Path2D; b: Bounds } {
  const P = L.props;
  switch (L.type) {
    case 'image': {
      const m = meshOf(P, warp ?? P.warp);
      if (m) {
        const poly = (P.clips.length ? cutPoly(P, P.clips[P.clips.length - 1]) : boxPoly(P)).map(([x, y]) => warpPt(m, x, y));
        return { path: polyPath(poly), b: polyBounds(poly) };
      }
      // a cut-out part: its outline; a whole picture is a (rounded) rectangle like a rect
      if (P.clips.length) return { path: cutPath(P, P.clips[P.clips.length - 1]), b: cutBounds(P) };
      return geom({ ...L, type: 'rect' });
    }
    case 'rect': {
      const path = new Path2D(), r = clamp(P.radius || 0, 0, Math.min(P.w, P.h) / 2);
      rrect(path, -P.w / 2, -P.h / 2, P.w, P.h, r);
      return { path, b: { x: -P.w / 2, y: -P.h / 2, w: P.w, h: P.h } };
    }
    case 'ellipse': {
      const path = new Path2D();
      path.ellipse(0, 0, Math.max(0.01, P.w / 2), Math.max(0.01, P.h / 2), 0, 0, Math.PI * 2);
      return { path, b: { x: -P.w / 2, y: -P.h / 2, w: P.w, h: P.h } };
    }
    case 'star': {
      const path = new Path2D();
      starPts(P).forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
      path.closePath();
      return { path, b: { x: -P.w / 2, y: -P.h / 2, w: P.w, h: P.h } };
    }
    case 'text': {
      measure.font = fontOf(P);
      const w = Math.max(8, measure.measureText(P.text || ' ').width), h = P.fontSize * 1.2, path = new Path2D();
      path.rect(-w / 2, -h / 2, w, h);
      return { path, b: { x: -w / 2, y: -h / 2, w, h } };
    }
    case 'group':
    case 'symbol':
      return { path: new Path2D(), b: { x: 0, y: 0, w: 0, h: 0 } };
    case 'camera': {
      // the frame the camera sees (artboard-sized); scaling it down zooms in
      const path = new Path2D();
      path.rect(-P.w / 2, -P.h / 2, P.w, P.h);
      return { path, b: { x: -P.w / 2, y: -P.h / 2, w: P.w, h: P.h } };
    }
    case 'path': {
      const path = new Path2D(pathD(P.pts, P.closed, P.smooth) + (P.closed ? P.subs.map((s) => ' ' + pathD(s, true, false)).join('') : ''));
      if (!P.pts.length) return { path, b: { x: 0, y: 0, w: 0, h: 0 } };
      // a closed path's other rings can lie outside its outline (a merged shape of separate pieces)
      const all = P.closed && P.subs.length ? [P.pts, ...P.subs].flat() : P.pts;
      const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
      return { path, b: { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 } };
    }
  }
}

/** A point of the source picture (fractions) in the image layer's local units, and back. */
export function srcToLocal(P: LayerProps, u: number, v: number): Pt2 {
  const cr = cropOf(P);
  return [(P.flipX ? -1 : 1) * (-P.w / 2 + ((u - cr.x) / cr.w) * P.w), (P.flipY ? -1 : 1) * (-P.h / 2 + ((v - cr.y) / cr.h) * P.h)];
}
export function localToSrc(P: LayerProps, x: number, y: number): Pt2 {
  const cr = cropOf(P), X = (P.flipX ? -1 : 1) * x, Y = (P.flipY ? -1 : 1) * y;
  return [cr.x + ((X + P.w / 2) / P.w) * cr.w, cr.y + ((Y + P.h / 2) / P.h) * cr.h];
}

/** An outline of a picture, as a closed local-space path. */
export const cutPath = (P: LayerProps, c: Cut) => new Path2D(pathD(c.p.map(([u, v]) => srcToLocal(P, u, v)), true, c.s));

/** What is left of a cut picture: the box inside every outline and the visible crop. */
export function cutBounds(P: LayerProps): Bounds {
  let x0 = -P.w / 2, y0 = -P.h / 2, x1 = P.w / 2, y1 = P.h / 2;
  for (const c of P.clips) {
    const q = c.p.map(([u, v]) => srcToLocal(P, u, v)), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
    x0 = Math.max(x0, Math.min(...xs)); y0 = Math.max(y0, Math.min(...ys));
    x1 = Math.min(x1, Math.max(...xs)); y1 = Math.min(y1, Math.max(...ys));
  }
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
}

/** An outline as a dense local polygon (smooth ones sampled along the curve), for bending with a mesh. */
export function cutPoly(P: LayerProps, c: Cut): Pt2[] {
  const q = c.p.map(([u, v]) => srcToLocal(P, u, v)), n = q.length, out: Pt2[] = [];
  const step = Math.max(2, (Math.abs(P.w) + Math.abs(P.h)) / 120);
  for (let i = 0; i < n; i++) {
    const p0 = q[(i - 1 + n) % n], p1 = q[i], p2 = q[(i + 1) % n], p3 = q[(i + 2) % n];
    const k = Math.max(1, Math.min(24, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step)));
    for (let s = 0; s < k; s++) {
      const t = s / k;
      if (!c.s || n < 3) out.push([p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t]);
      else {
        // the same Catmull-Rom curve pathD draws
        const t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as Pt2);
      }
    }
  }
  return out;
}

/** The picture's box as a polygon with points along its edges. */
export function boxPoly(P: LayerProps, k = 16): Pt2[] {
  const x0 = -P.w / 2, y0 = -P.h / 2, out: Pt2[] = [];
  for (let i = 0; i < k; i++) out.push([x0 + (P.w * i) / k, y0]);
  for (let i = 0; i < k; i++) out.push([-x0, y0 + (P.h * i) / k]);
  for (let i = 0; i < k; i++) out.push([-x0 - (P.w * i) / k, -y0]);
  for (let i = 0; i < k; i++) out.push([x0, -y0 - (P.h * i) / k]);
  return out;
}

export function polyPath(poly: Pt2[]) {
  const p = new Path2D();
  poly.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

function polyBounds(poly: Pt2[]): Bounds {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
}

/** The outlines of a warped picture, bent with it (box, cut outlines, holes). */
export function warpedOutlines(P: LayerProps, m: Mesh) {
  const bend = (poly: Pt2[]) => polyPath(poly.map(([x, y]) => warpPt(m, x, y)));
  return { box: bend(boxPoly(P)), clips: P.clips.map((c) => bend(cutPoly(P, c))), holes: P.holes.map((c) => bend(cutPoly(P, c))) };
}

/** Is local point (x, y) on what a picture shows: inside its box and outlines, outside its holes? */
export function imageHit(L: Layer, x: number, y: number, warp?: string) {
  const P = L.props, m = meshOf(P, warp ?? P.warp);
  if (m) {
    const o = warpedOutlines(P, m);
    return measure.isPointInPath(o.box, x, y) && o.clips.every((p) => measure.isPointInPath(p, x, y)) && !o.holes.some((p) => measure.isPointInPath(p, x, y));
  }
  const r = clamp(P.radius || 0, 0, Math.min(P.w, P.h) / 2), box = new Path2D();
  rrect(box, -P.w / 2, -P.h / 2, P.w, P.h, r);
  if (!measure.isPointInPath(box, x, y)) return false;
  for (const c of P.clips) if (!measure.isPointInPath(cutPath(P, c), x, y)) return false;
  for (const c of P.holes) if (measure.isPointInPath(cutPath(P, c), x, y)) return false;
  return true;
}

/** Source crop of an image layer as fractions of the picture, clamped to valid values. */
export function cropOf(P: LayerProps): Bounds {
  const w = clamp(P.cropW, 0.001, 1), h = clamp(P.cropH, 0.001, 1);
  return { x: clamp(P.cropX, 0, 1 - w), y: clamp(P.cropY, 0, 1 - h), w, h };
}

/** The crop as it appears on stage (mirrored when the picture is flipped). */
export function dispCrop(P: LayerProps): Bounds {
  const c = cropOf(P);
  return { x: P.flipX ? 1 - c.x - c.w : c.x, y: P.flipY ? 1 - c.y - c.h : c.y, w: c.w, h: c.h };
}

/** The whole, uncropped picture in layer-local units (the visible crop is the w × h box around the origin). */
export function pictureRect(P: LayerProps): Bounds {
  const d = dispCrop(P), w = P.w / d.w, h = P.h / d.h;
  return { x: -P.w / 2 - d.x * w, y: -P.h / 2 - d.y * h, w, h };
}

/** World point → layer-local point (null when the layer is scaled to zero). */
export function toLocal(S: LayerState, wx: number, wy: number): Pt | null {
  if (Math.abs(S.scaleX) < 1e-6 || Math.abs(S.scaleY) < 1e-6) return null;
  const r = (S.rotation * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), dx = wx - S.x, dy = wy - S.y;
  return { x: (c * dx + s * dy) / S.scaleX, y: (-s * dx + c * dy) / S.scaleY };
}

export function toWorldPt(S: LayerState, lx: number, ly: number): Pt2 {
  const r = (S.rotation * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), x = lx * S.scaleX, y = ly * S.scaleY;
  return [S.x + c * x - s * y, S.y + s * x + c * y];
}

export function cornersW(L: Layer, S: LayerState): Pt2[] {
  const b = geom(L).b;
  return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => toWorldPt(S, x, y));
}

export const pointInPath = (path: Path2D, x: number, y: number) => measure.isPointInPath(path, x, y);
export function pointInStroke(path: Path2D, x: number, y: number, width: number) {
  measure.lineWidth = width;
  return measure.isPointInStroke(path, x, y);
}
