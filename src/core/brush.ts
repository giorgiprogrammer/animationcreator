import type { Pt2 } from './types';

/*
 * Freehand brush: the pointer samples (with pen pressure and time) become the outline of a filled
 * shape, so a stroke is an ordinary closed path layer afterwards. Each kind of brush shapes the width
 * along the line its own way.
 */

export interface Sample {
  x: number;
  y: number;
  /** pressure 0–1 (1 for a mouse) */
  p: number;
  /** when (ms): how fast the hand moved */
  t?: number;
}

export type BrushKind = 'pen' | 'marker' | 'ink' | 'pencil' | 'calli' | 'soft' | 'shape';

export const BRUSH_KINDS: { k: BrushKind; label: string; hint: string }[] = [
  { k: 'pen', label: 'Pen', hint: 'Pen: an even line, the same width all along. Clean outlines' },
  { k: 'ink', label: 'Ink', hint: 'Ink: thin at the ends, thinner where you move fast. Lively lines, with a mouse too' },
  { k: 'marker', label: 'Marker', hint: 'Marker: wide and a little see-through; where strokes cross it gets darker' },
  { k: 'pencil', label: 'Pencil', hint: 'Pencil: thin and slightly uneven, for sketching' },
  { k: 'calli', label: 'Calligraphy', hint: 'Calligraphy: a slanted nib; thick one way, thin the other' },
  { k: 'soft', label: 'Soft', hint: 'Soft: blurred edges, for shading, blush and glow' },
  { k: 'shape', label: 'Shape', hint: 'Shape brush: draw round an area and it is filled. Quick blobs, shadows and patches of colour' },
];

interface Profile {
  /** width = size × scale */
  scale: number;
  /** ends taper */
  taper: boolean;
  /** fast movement thins the line */
  speed: boolean;
  /** how much pen pressure counts (0: not at all) */
  press: number;
  /** a slanted nib */
  calli: boolean;
  /** a slightly uneven width */
  rough: boolean;
}

const PROFILE: Record<Exclude<BrushKind, 'shape'>, Profile> = {
  pen: { scale: 1, taper: false, speed: false, press: 0.5, calli: false, rough: false },
  ink: { scale: 1, taper: true, speed: true, press: 0.7, calli: false, rough: false },
  marker: { scale: 1.8, taper: false, speed: false, press: 0, calli: false, rough: false },
  pencil: { scale: 0.45, taper: true, speed: false, press: 0.5, calli: false, rough: true },
  calli: { scale: 1.4, taper: false, speed: false, press: 0.4, calli: true, rough: false },
  soft: { scale: 1.6, taper: true, speed: false, press: 0.5, calli: false, rough: false },
};

/** How wide a kind draws at brush size `size` (for the cursor). */
export const kindWidth = (kind: BrushKind, size: number) => (kind === 'shape' ? size : size * PROFILE[kind].scale);

/** What a kind gives its layer besides the outline: opacity and blur (world units). */
export function brushLook(kind: BrushKind, size: number): { opacity: number; blur: number } {
  if (kind === 'marker') return { opacity: 0.8, blur: 0 };
  if (kind === 'pencil') return { opacity: 0.9, blur: 0 };
  if (kind === 'soft') return { opacity: 0.85, blur: Math.round(size * 0.35 * 10) / 10 };
  return { opacity: 1, blur: 0 };
}

/** Steady the hand a little: each point moves part of the way towards the pointer. */
export function steady(prev: Sample | undefined, s: Sample, amount = 0.45): Sample {
  if (!prev) return s;
  const k = 1 - Math.min(0.9, Math.max(0, amount));
  return { x: prev.x + (s.x - prev.x) * k, y: prev.y + (s.y - prev.y) * k, p: prev.p + (s.p - prev.p) * k, t: s.t };
}

/** The samples evenly spaced `step` apart (pressure and time follow along). */
function resample(s: Sample[], step: number): Sample[] {
  if (s.length < 2) return s.slice();
  const out: Sample[] = [s[0]];
  let carry = 0;
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1], b = s[i], d = Math.hypot(b.x - a.x, b.y - a.y);
    let at = step - carry;
    while (at <= d) {
      const k = at / d;
      out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, p: a.p + (b.p - a.p) * k, t: a.t !== undefined && b.t !== undefined ? a.t + (b.t - a.t) * k : b.t });
      at += step;
    }
    carry = d - (at - step);
  }
  const l = s[s.length - 1], q = out[out.length - 1];
  if (Math.hypot(l.x - q.x, l.y - q.y) > step * 0.25) out.push(l);
  return out;
}

/**
 * Take the wobble out of a hand-drawn line once it is drawn: evenly spaced points, then each pulled
 * towards its neighbours. `amount` 0–0.9; `px` is one screen pixel in world units (the wobble is the hand's,
 * on the screen). The ends stay where they were.
 */
export function smoothSamples(s: Sample[], amount: number, px: number, closed = false): Sample[] {
  if (s.length < 3 || amount <= 0.01) return s;
  const r = resample(s, 2 * px), n = r.length, it = Math.round(amount * 34);
  if (n < 4) return r;
  let xs = r.map((q) => q.x), ys = r.map((q) => q.y);
  for (let k = 0; k < it; k++) {
    const nx = xs.slice(), ny = ys.slice();
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const a = (i - 1 + n) % n, b = (i + 1) % n;
      nx[i] = (xs[a] + 2 * xs[i] + xs[b]) / 4;
      ny[i] = (ys[a] + 2 * ys[i] + ys[b]) / 4;
    }
    xs = nx;
    ys = ny;
  }
  return r.map((q, i) => ({ ...q, x: xs[i], y: ys[i] }));
}

/** A tiny repeatable wobble along the line (the pencil's uneven width). */
const wobble = (d: number) => Math.sin(d * 0.9) * 0.5 + Math.sin(d * 2.3 + 1.3) * 0.3 + Math.sin(d * 5.1 + 0.4) * 0.2;

export interface StrokeOpts {
  size: number;
  kind: BrushKind;
  /** pen pressure counts */
  pressure: boolean;
  /** the line goes all the way round (a snapped circle, a rectangle): a ring, no ends */
  closed?: boolean;
  /** one screen pixel in world units */
  px: number;
}

/**
 * The stroke as a filled shape (world units): its outline, and for a line that goes all the way round,
 * its inner edge as a hole. The shape brush fills the area drawn round instead.
 */
export function strokeShape(raw: Sample[], o: StrokeOpts): Pt2[][] {
  if (!raw.length) return [];
  const dot = (c: Sample, r: number): Pt2[][] => {
    const out: Pt2[] = [];
    for (let i = 0; i < 20; i++) out.push([c.x + Math.cos((i / 20) * Math.PI * 2) * r, c.y + Math.sin((i / 20) * Math.PI * 2) * r]);
    return [out];
  };
  if (o.kind === 'shape') {
    const pts = resample(raw, Math.max(1.5 * o.px, 0.5));
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    if (pts.length < 3 || Math.abs(a / 2) < 4 * o.px * o.px * 9) return dot(raw[raw.length - 1], Math.max(0.5, o.size / 2));
    return [pts.map((p): Pt2 => [p.x, p.y])];
  }
  const P = PROFILE[o.kind], size = o.size * P.scale;
  // drop points closer than a fraction of the width: smoother edges, fewer points
  const gap = Math.max(0.6 * o.px, Math.min(size * 0.12, 3 * o.px)), pts: Sample[] = [raw[0]];
  for (const s of raw.slice(1)) {
    const q = pts[pts.length - 1];
    if (Math.hypot(s.x - q.x, s.y - q.y) >= gap) pts.push(s);
  }
  const last = raw[raw.length - 1], q0 = pts[pts.length - 1];
  if (pts.length > 1 && (q0.x !== last.x || q0.y !== last.y) && Math.hypot(last.x - q0.x, last.y - q0.y) > gap * 0.3) pts.push(last);
  if (o.closed && pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < gap) pts.pop();
  const n = pts.length, closed = !!o.closed && n > 2;
  const press = (s: Sample) => (o.pressure && P.press ? 1 - P.press + P.press * Math.min(1, Math.max(0, s.p)) : 1);
  if (n === 1) return dot(pts[0], Math.max(0.5, (size * press(pts[0])) / 2));

  // along the line: distance, direction
  const dist = [0];
  for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const len = dist[n - 1];
  const seg = (i: number): Pt2 => {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  const dirIn = (i: number) => (i > 0 ? seg(i - 1) : closed ? seg(n - 1) : seg(0));
  const dirOut = (i: number) => (i < n - 1 ? seg(i) : closed ? seg(n - 1) : seg(n - 2));

  // speed (screen pixels per ms), evened out along the line
  let speedK = pts.map(() => 1);
  if (P.speed && pts.every((s) => s.t !== undefined)) {
    const v = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 2)], b = pts[Math.min(n - 1, i + 2)], dt = (b.t! - a.t!) || 16;
      return Math.hypot(b.x - a.x, b.y - a.y) / o.px / Math.max(1, dt);
    });
    const avg = v.map((_, i) => {
      let s = 0, c = 0;
      for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++) { s += v[j]; c++; }
      return s / c;
    });
    speedK = avg.map((x) => Math.max(0.4, 1 / (1 + 0.3 * x)));
  }
  const taper = P.taper && !closed ? Math.min(len * 0.3, size * 2.5) : 0;
  const nib = -Math.PI / 4;
  const w = pts.map((s, i) => {
    let k = press(s) * speedK[i];
    if (taper > 0) {
      const e = Math.min(1, dist[i] / taper, (len - dist[i]) / taper);
      k *= 0.3 + 0.7 * Math.sqrt(Math.max(0, e));
    }
    if (P.calli) {
      const [dx, dy] = dirOut(i), th = Math.atan2(dy, dx);
      k *= 0.18 + 0.82 * Math.abs(Math.sin(th - nib));
    }
    if (P.rough) k *= 1 + 0.22 * wobble(dist[i] / Math.max(0.5, size));
    return Math.max(Math.max(size * 0.06, 0.6 * o.px), size * k);
  });

  // the two edges, mitred at corners (a rectangle keeps its sharp corners)
  const left: Pt2[] = [], right: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const a = dirIn(i), b = dirOut(i);
    let mx = -(a[1] + b[1]), my = a[0] + b[0];
    const ml = Math.hypot(mx, my);
    if (ml < 1e-6) { mx = -b[1]; my = b[0]; } else { mx /= ml; my /= ml; }
    // how much longer the offset is at a corner (limited, so a hairpin does not spike)
    const cos = Math.max(0.3, mx * -b[1] + my * b[0]), r = w[i] / 2 / cos;
    left.push([pts[i].x + mx * r, pts[i].y + my * r]);
    right.push([pts[i].x - mx * r, pts[i].y - my * r]);
  }
  if (closed) return [left, right.reverse()];
  // round caps: half circles from one side to the other around each end
  // (from the angle `base` the half turn goes clockwise in y-down terms: round the front of the end)
  const cap = (c: Sample, r: number, base: number): Pt2[] => {
    const out: Pt2[] = [];
    for (let j = 1; j < 8; j++) {
      const ang = base - (Math.PI * j) / 8;
      out.push([c.x + Math.cos(ang) * r, c.y + Math.sin(ang) * r]);
    }
    return out;
  };
  const e = dirOut(n - 1), s0 = dirIn(0);
  return [[
    ...left,
    // the end: from the left edge round the front to the right edge
    ...cap(pts[n - 1], w[n - 1] / 2, Math.atan2(e[0], -e[1])),
    ...right.reverse(),
    // the start: from the right edge round the back to the left edge
    ...cap(pts[0], w[0] / 2, Math.atan2(-s0[0], s0[1])),
  ]];
}
