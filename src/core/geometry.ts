import type { Layer, LayerProps, LayerState, Pt, Pt2 } from './types';
import { clamp, num } from './util';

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

/** Local-space outline (centred on the layer origin) and its bounds. */
export function geom(L: Layer): { path: Path2D; b: Bounds } {
  const P = L.props;
  switch (L.type) {
    case 'rect':
    case 'image': {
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
      const path = new Path2D(pathD(P.pts, P.closed, P.smooth));
      if (!P.pts.length) return { path, b: { x: 0, y: 0, w: 0, h: 0 } };
      const xs = P.pts.map((p) => p[0]), ys = P.pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
      return { path, b: { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 } };
    }
  }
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
