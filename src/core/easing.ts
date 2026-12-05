import type { Bz, Ease, Keyframe } from './types';
import { clamp } from './util';

export const EASES: Record<'linear' | 'easeIn' | 'easeOut' | 'easeInOut', Bz> = {
  linear: [0, 0, 1, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
};

export const EASE_LABEL: Record<Ease, string> = {
  linear: 'Linear',
  easeIn: 'Ease in',
  easeOut: 'Ease out',
  easeInOut: 'Ease in-out',
  bezier: 'Cubic bezier',
  hold: 'Hold (step)',
};

export const BZ_PRESETS: [string, Bz][] = [
  ['Smooth', [0.25, 0.1, 0.25, 1]],
  ['Expo out', [0.16, 1, 0.3, 1]],
  ['Back out', [0.34, 1.56, 0.64, 1]],
  ['Anticipate', [0.36, 0, 0.66, -0.56]],
  ['Snap', [0.9, 0, 0.1, 1]],
];

export const isEase = (v: unknown): v is Ease => typeof v === 'string' && Object.prototype.hasOwnProperty.call(EASE_LABEL, v);

/** CSS-style cubic-bezier timing function (Newton iterations with bisection fallback). */
export function bezierFn(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dsx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      if (Math.abs(e) < 1e-6) return sy(t);
      const d = dsx(t);
      if (Math.abs(d) < 1e-6) break;
      t = clamp(t - e / d, 0, 1);
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}

export const bzOf = (k: Keyframe): Bz =>
  k.ease === 'bezier' ? k.bz ?? [0.25, 0.1, 0.25, 1] : k.ease === 'hold' ? EASES.linear : EASES[k.ease];

const cache = new Map<string, (x: number) => number>();

/** Easing function for the segment starting at `k`; `null` means hold (no interpolation). */
export function easeFn(k: Keyframe) {
  if (k.ease === 'hold') return null;
  const b = bzOf(k), id = b.join();
  let f = cache.get(id);
  if (!f) {
    f = bezierFn(...b);
    cache.set(id, f);
  }
  return f;
}
