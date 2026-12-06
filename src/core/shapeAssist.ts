import type { Pt2 } from './types';

/*
 * Shape assist: a hand-drawn line that looks like a straight line, a circle, an ellipse, a triangle or
 * a rectangle is redrawn as that shape, neatly. For anyone whose circles come out as potatoes.
 */

export type ShapeName = 'line' | 'circle' | 'ellipse' | 'triangle' | 'rectangle' | 'polygon';
export interface Snapped { name: ShapeName; pts: Pt2[]; closed: boolean }

const len = (p: Pt2[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);

function segDist(p: Pt2, a: Pt2, b: Pt2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** The same line with points every `step`. */
function even(p: Pt2[], step: number): Pt2[] {
  const out: Pt2[] = [p[0]];
  let carry = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let at = step - carry;
    while (at <= d) {
      out.push([a[0] + ((b[0] - a[0]) * at) / d, a[1] + ((b[1] - a[1]) * at) / d]);
      at += step;
    }
    carry = d - (at - step);
  }
  return out;
}

/** Douglas–Peucker on an open line: the points that matter. */
function dp(p: Pt2[], eps: number): Pt2[] {
  if (p.length < 3) return p.slice();
  let best = -1, bi = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = segDist(p[i], p[0], p[p.length - 1]);
    if (d > best) { best = d; bi = i; }
  }
  if (best <= eps) return [p[0], p[p.length - 1]];
  return [...dp(p.slice(0, bi + 1), eps).slice(0, -1), ...dp(p.slice(bi), eps)];
}

/** Corners of a closed loop: split at the point farthest from the start, simplify both halves. */
function corners(loop: Pt2[], eps: number): Pt2[] {
  let far = 0, fd = -1;
  for (let i = 0; i < loop.length; i++) {
    const d = Math.hypot(loop[i][0] - loop[0][0], loop[i][1] - loop[0][1]);
    if (d > fd) { fd = d; far = i; }
  }
  const a = dp(loop.slice(0, far + 1), eps), b = dp([...loop.slice(far), loop[0]], eps);
  let c = [...a.slice(0, -1), ...b.slice(0, -1)];
  // the start was an arbitrary point: drop vertices where the loop runs nearly straight
  for (let changed = true; changed && c.length > 3;) {
    changed = false;
    for (let i = 0; i < c.length && c.length > 3; i++) {
      const p = c[(i - 1 + c.length) % c.length], q = c[i], r = c[(i + 1) % c.length];
      if (segDist(q, p, r) < eps) { c.splice(i, 1); changed = true; break; }
    }
  }
  return c;
}

const snapAngle = (a: number, tol: number) => {
  const q = Math.PI / 2, r = Math.round(a / q) * q;
  return Math.abs(a - r) < tol ? r : a;
};

/**
 * What shape the hand drew, if any (null: leave it as drawn). `px` is one screen pixel in world units:
 * how far off a line may be is judged as it looks on the screen.
 */
export function recognize(raw: Pt2[], px: number): Snapped | null {
  if (raw.length < 3) return null;
  const L = len(raw);
  if (L < 24 * px) return null;
  const p = even(raw, Math.max(px, L / 300)), a = p[0], b = raw[raw.length - 1], chord = Math.hypot(b[0] - a[0], b[1] - a[1]);

  // a straight line
  const dev = Math.max(...p.map((q) => segDist(q, a, b)));
  if (chord > 0.8 * L && dev < Math.max(7 * px, 0.07 * chord)) {
    // nearly level or upright: exactly so
    const ang = snapAngle(Math.atan2(b[1] - a[1], b[0] - a[0]), (5 * Math.PI) / 180), d = chord;
    const m: Pt2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return { name: 'line', closed: false, pts: [[m[0] - (Math.cos(ang) * d) / 2, m[1] - (Math.sin(ang) * d) / 2], [m[0] + (Math.cos(ang) * d) / 2, m[1] + (Math.sin(ang) * d) / 2]] };
  }
  // anything else must come back round to where it started
  if (chord > Math.max(40 * px, 0.22 * L)) return null;
  // the loop: up to where it comes closest to the start again (an overshoot is cut off)
  let end = p.length - 1;
  {
    let bd = Infinity;
    for (let i = Math.floor(p.length * 0.7); i < p.length; i++) {
      const d = Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
      if (d < bd) { bd = d; end = i; }
    }
  }
  const loop = p.slice(0, end + 1);
  if (loop.length < 8) return null;

  // the ellipse that fits best (moments of the evenly spaced points)
  let cx = 0, cy = 0;
  for (const q of loop) { cx += q[0]; cy += q[1]; }
  cx /= loop.length;
  cy /= loop.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const q of loop) {
    const dx = q[0] - cx, dy = q[1] - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  sxx /= loop.length;
  syy /= loop.length;
  sxy /= loop.length;
  let th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ct = Math.cos(th), st = Math.sin(th);
  let ra = 0, rb = 0;
  for (const q of loop) {
    const u = (q[0] - cx) * ct + (q[1] - cy) * st, v = -(q[0] - cx) * st + (q[1] - cy) * ct;
    ra += u * u;
    rb += v * v;
  }
  ra = Math.sqrt((2 * ra) / loop.length);
  rb = Math.sqrt((2 * rb) / loop.length);
  const R = Math.sqrt(Math.max(1e-9, ra * rb));
  let errE = 0;
  for (const q of loop) {
    const u = (q[0] - cx) * ct + (q[1] - cy) * st, v = -(q[0] - cx) * st + (q[1] - cy) * ct;
    errE += Math.abs(Math.hypot(u / ra, v / rb) - 1) * R;
  }
  errE /= loop.length;

  // the polygon that fits best
  const cs = corners(loop, Math.max(4 * px, 0.045 * L));
  let errP = Infinity;
  if (cs.length >= 3 && cs.length <= 5) {
    errP = 0;
    for (const q of loop) {
      let d = Infinity;
      for (let i = 0; i < cs.length; i++) d = Math.min(d, segDist(q, cs[i], cs[(i + 1) % cs.length]));
      errP += d;
    }
    errP /= loop.length;
  }

  if (errP < errE * 0.75 && errP < 0.09 * R) {
    if (cs.length === 4) {
      // a rectangle: its sides at the angle the drawn sides lean on average (level if nearly so)
      let s = 0, c = 0;
      for (let i = 0; i < 4; i++) {
        const u = cs[i], w = cs[(i + 1) % 4], g = Math.atan2(w[1] - u[1], w[0] - u[0]) * 4;
        s += Math.sin(g);
        c += Math.cos(g);
      }
      const ang = snapAngle(Math.atan2(s, c) / 4, (6 * Math.PI) / 180), ca = Math.cos(ang), sa = Math.sin(ang);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const q of cs) {
        const u = q[0] * ca + q[1] * sa, v = -q[0] * sa + q[1] * ca;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      const at = (u: number, v: number): Pt2 => [u * ca - v * sa, u * sa + v * ca];
      return { name: 'rectangle', closed: true, pts: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)] };
    }
    return { name: cs.length === 3 ? 'triangle' : 'polygon', closed: true, pts: cs };
  }
  if (errE < 0.1 * R) {
    const round = Math.max(ra, rb) / Math.min(ra, rb) < 1.18;
    if (round) ra = rb = (ra + rb) / 2;
    else th = snapAngle(th, (7 * Math.PI) / 180);
    const n = 72, pts: Pt2[] = [], c2 = Math.cos(th), s2 = Math.sin(th);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2, u = Math.cos(t) * ra, v = Math.sin(t) * rb;
      pts.push([cx + u * c2 - v * s2, cy + u * s2 + v * c2]);
    }
    return { name: round ? 'circle' : 'ellipse', closed: true, pts };
  }
  return null;
}
