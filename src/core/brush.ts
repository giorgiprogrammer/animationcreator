import type { Pt2 } from './types';

/*
 * Freehand brush: the pointer samples (with pen pressure) become the outline of
 * a filled shape, so a stroke is an ordinary closed path layer afterwards.
 */

export interface Sample {
  x: number;
  y: number;
  /** pressure 0–1 (1 for a mouse) */
  p: number;
}

/** Steady the hand a little: each point moves part of the way towards the pointer. */
export function steady(prev: Sample | undefined, s: Sample, amount = 0.45): Sample {
  if (!prev) return s;
  const k = 1 - Math.min(0.9, Math.max(0, amount));
  return { x: prev.x + (s.x - prev.x) * k, y: prev.y + (s.y - prev.y) * k, p: prev.p + (s.p - prev.p) * k };
}

/**
 * Outline (world units) of a stroke of width `size`: pressure thins it, the ends taper and
 * get round caps. A single click gives a dot.
 */
export function strokeOutline(raw: Sample[], size: number, pressure = true): Pt2[] {
  if (!raw.length) return [];
  // drop points closer than a fraction of the width: smoother edges, fewer points
  const gap = Math.max(0.6, size * 0.12), pts: Sample[] = [raw[0]];
  for (const s of raw.slice(1)) {
    const q = pts[pts.length - 1];
    if (Math.hypot(s.x - q.x, s.y - q.y) >= gap) pts.push(s);
  }
  const last = raw[raw.length - 1], q = pts[pts.length - 1];
  if (pts.length > 1 && (q.x !== last.x || q.y !== last.y) && Math.hypot(last.x - q.x, last.y - q.y) > gap * 0.3) pts.push(last);
  const n = pts.length;
  const width = (s: Sample) => size * (pressure ? 0.3 + 0.7 * Math.min(1, Math.max(0, s.p)) : 1);
  if (n === 1) {
    const r = Math.max(0.5, width(pts[0]) / 2), out: Pt2[] = [];
    for (let i = 0; i < 16; i++) out.push([pts[0].x + Math.cos((i / 16) * Math.PI * 2) * r, pts[0].y + Math.sin((i / 16) * Math.PI * 2) * r]);
    return out;
  }
  // distance along the stroke, for the tapered ends
  const dist = [0];
  for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const len = dist[n - 1], taper = Math.min(len * 0.3, size * 2.5);
  const w = pts.map((s, i) => {
    const e = taper > 0 ? Math.min(1, dist[i] / taper, (len - dist[i]) / taper) : 1;
    return Math.max(size * 0.08, width(s) * (0.35 + 0.65 * Math.sqrt(Math.max(0, e))));
  });
  const left: Pt2[] = [], right: Pt2[] = [], dirs: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    dirs.push([dx, dy]);
    const r = w[i] / 2;
    left.push([pts[i].x - dy * r, pts[i].y + dx * r]);
    right.push([pts[i].x + dy * r, pts[i].y - dx * r]);
  }
  // round caps: half circles from one side to the other around each end
  const cap = (c: Sample, r: number, from: number): Pt2[] => {
    const out: Pt2[] = [];
    for (let j = 1; j < 6; j++) {
      const a = from - (Math.PI * j) / 6;
      out.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]);
    }
    return out;
  };
  const nEnd = Math.atan2(dirs[n - 1][0], -dirs[n - 1][1]), nStart = Math.atan2(dirs[0][0], -dirs[0][1]);
  return [
    ...left,
    ...cap(pts[n - 1], w[n - 1] / 2, nEnd),
    ...right.reverse(),
    ...cap(pts[0], w[0] / 2, nStart + Math.PI),
  ];
}
