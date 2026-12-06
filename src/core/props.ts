import { easeFn } from './easing';
import { curvePos } from './motion';
import { lerpWarp } from './warp';
import type { AnimKey, Keyframe, Layer, LayerState, PropValue } from './types';
import { hex2rgb, num, rgb2hex } from './util';

export interface PropDef {
  k: AnimKey;
  label: string;
  step: number;
  dec: number;
  mult?: number;
  unit?: string;
  min?: number;
  max?: number;
  color?: boolean;
  /** stepped value (no blending between keys) */
  discrete?: boolean;
  /** mesh warp: a list of offsets, blended point by point */
  warp?: boolean;
}

export const PROPS: PropDef[] = [
  { k: 'x', label: 'X', step: 1, dec: 1 },
  { k: 'y', label: 'Y', step: 1, dec: 1 },
  { k: 'rotation', label: 'Rotation', step: 1, dec: 1, unit: '°' },
  { k: 'scaleX', label: 'Scale X', step: 1, mult: 100, dec: 1, unit: '%' },
  { k: 'scaleY', label: 'Scale Y', step: 1, mult: 100, dec: 1, unit: '%' },
  { k: 'opacity', label: 'Opacity', step: 1, mult: 100, dec: 0, unit: '%', min: 0, max: 1 },
  { k: 'fill', label: 'Fill', step: 1, dec: 0, color: true },
  { k: 'blur', label: 'Blur', step: 0.5, dec: 1, unit: 'px', min: 0, max: 200 },
  { k: 'brightness', label: 'Brightness', step: 1, mult: 100, dec: 0, unit: '%', min: 0, max: 5 },
  { k: 'contrast', label: 'Contrast', step: 1, mult: 100, dec: 0, unit: '%', min: 0, max: 5 },
  { k: 'saturate', label: 'Saturation', step: 1, mult: 100, dec: 0, unit: '%', min: 0, max: 5 },
  { k: 'hue', label: 'Hue', step: 1, dec: 0, unit: '°' },
  { k: 'swap', label: 'Show', step: 1, dec: 0, discrete: true },
  { k: 'shake', label: 'Shake', step: 0.5, dec: 1, unit: 'px', min: 0, max: 200 },
  { k: 'warp', label: 'Warp', step: 1, dec: 0, warp: true },
];

export const EFFECT_KEYS = ['blur', 'brightness', 'contrast', 'saturate', 'hue'] as const;

export const PMAP = Object.fromEntries(PROPS.map((p) => [p.k, p])) as Record<AnimKey, PropDef>;

export function lerpVal(p: AnimKey, a: PropValue, b: PropValue, u: number): PropValue {
  if (PMAP[p].discrete) return a;
  if (PMAP[p].warp) return lerpWarp(String(a), String(b), u);
  if (PMAP[p].color) {
    const A = hex2rgb(String(a)), B = hex2rgb(String(b));
    return rgb2hex(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u);
  }
  return (a as number) + ((b as number) - (a as number)) * u;
}

/** Display text for a value; `nameOf` turns a swap value (layer id) into the layer's name. */
export const fmtVal = (p: AnimKey, v: PropValue, nameOf?: (id: string) => string | undefined) => {
  const P = PMAP[p];
  if (P.discrete) return (nameOf && nameOf(String(v))) || (v ? String(v) : 'top layer');
  if (P.warp) return v ? 'bent' : 'at rest';
  return P.color ? String(v) : num((v as number) * (P.mult ?? 1), P.dec) + (P.unit ?? '');
};

/** The keyframe within half a frame of `t`, if any. */
export const keyAt = (tr: Keyframe[] | undefined, t: number, fps: number) =>
  tr ? tr.find((k) => Math.abs(k.t - t) < 0.49 / fps) : undefined;

export function valueAt(L: Layer, p: AnimKey, t: number): PropValue {
  const tr = L.tracks[p];
  if (!tr || !tr.length) return L.props[p];
  if (p === 'x' || p === 'y') {
    // on a bent stretch of the motion path
    const c = curvePos(L, t);
    if (c) return c[p === 'x' ? 0 : 1];
  }
  if (t <= tr[0].t) return tr[0].v;
  const last = tr[tr.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (i < tr.length - 2 && tr[i + 1].t <= t) i++;
  const a = tr[i], b = tr[i + 1], f = PMAP[p].discrete ? null : easeFn(a);
  if (!f || b.t - a.t <= 0) return a.v;
  return lerpVal(p, a.v, b.v, f((t - a.t) / (b.t - a.t)));
}

export const numAt = (L: Layer, p: Exclude<AnimKey, 'fill' | 'swap' | 'warp'>, t: number) => valueAt(L, p, t) as number;

export const stateAt = (L: Layer, t: number): LayerState => ({
  x: numAt(L, 'x', t),
  y: numAt(L, 'y', t),
  rotation: numAt(L, 'rotation', t) + (L.props.orient ? headingAt(L, t) : 0),
  scaleX: numAt(L, 'scaleX', t),
  scaleY: numAt(L, 'scaleY', t),
  opacity: numAt(L, 'opacity', t),
  fill: String(valueAt(L, 'fill', t)),
  blur: numAt(L, 'blur', t),
  brightness: numAt(L, 'brightness', t),
  contrast: numAt(L, 'contrast', t),
  saturate: numAt(L, 'saturate', t),
  hue: numAt(L, 'hue', t),
  shake: numAt(L, 'shake', t),
  warp: L.type === 'image' ? String(valueAt(L, 'warp', t)) : '',
});

/**
 * The direction the layer travels at `t` (degrees, parent space), for "turn along the path".
 * Where it stands still it keeps the last direction it moved in (or the first one it will move in).
 */
export function headingAt(L: Layer, t: number): number {
  const ks = [...(L.tracks.x ?? []), ...(L.tracks.y ?? [])];
  if (ks.length < 2) return 0;
  let t0 = Infinity, t1 = -Infinity;
  for (const k of ks) {
    if (k.t < t0) t0 = k.t;
    if (k.t > t1) t1 = k.t;
  }
  if (t1 - t0 <= 1e-6) return 0;
  const pos = (u: number): [number, number] => [numAt(L, 'x', u), numAt(L, 'y', u)];
  const dir = (a: number, b: number) => {
    const p = pos(a), q = pos(b), dx = q[0] - p[0], dy = q[1] - p[1];
    return Math.hypot(dx, dy) > 1e-6 ? (Math.atan2(dy, dx) * 180) / Math.PI : null;
  };
  const tt = Math.min(t1, Math.max(t0, t)), h = Math.min(1 / 240, (t1 - t0) / 8);
  let d = dir(Math.max(t0, tt - h), Math.min(t1, tt + h));
  const step = (t1 - t0) / 120;
  for (let k = 1; d === null && k <= 120; k++) {
    if (tt - k * step >= t0 - 1e-9) d = dir(tt - k * step, tt - (k - 1) * step);
    if (d === null && tt + k * step <= t1 + 1e-9) d = dir(tt + (k - 1) * step, tt + k * step);
  }
  return d ?? 0;
}

/** CSS / canvas filter for the effect values; `blurK` converts blur from layer units to the target's pixels. */
export function filterCss(S: LayerState, blurK = 1) {
  const f: string[] = [];
  if (S.blur > 0.01) f.push(`blur(${num(S.blur * blurK, 2)}px)`);
  if (Math.abs(S.brightness - 1) > 1e-4) f.push(`brightness(${num(Math.max(0, S.brightness), 4)})`);
  if (Math.abs(S.contrast - 1) > 1e-4) f.push(`contrast(${num(Math.max(0, S.contrast), 4)})`);
  if (Math.abs(S.saturate - 1) > 1e-4) f.push(`saturate(${num(Math.max(0, S.saturate), 4)})`);
  if (Math.abs(S.hue % 360) > 0.01) f.push(`hue-rotate(${num(S.hue, 2)}deg)`);
  return f.length ? f.join(' ') : 'none';
}

export const animProps = (L: Layer) => PROPS.filter((p) => L.tracks[p.k]?.length).map((p) => p.k);
export const hasAnim = (L: Layer) => PROPS.some((p) => L.tracks[p.k]?.length);
