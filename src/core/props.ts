import { easeFn } from './easing';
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
];

export const EFFECT_KEYS = ['blur', 'brightness', 'contrast', 'saturate', 'hue'] as const;

export const PMAP = Object.fromEntries(PROPS.map((p) => [p.k, p])) as Record<AnimKey, PropDef>;

export function lerpVal(p: AnimKey, a: PropValue, b: PropValue, u: number): PropValue {
  if (PMAP[p].discrete) return a;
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
  return P.color ? String(v) : num((v as number) * (P.mult ?? 1), P.dec) + (P.unit ?? '');
};

/** The keyframe within half a frame of `t`, if any. */
export const keyAt = (tr: Keyframe[] | undefined, t: number, fps: number) =>
  tr ? tr.find((k) => Math.abs(k.t - t) < 0.49 / fps) : undefined;

export function valueAt(L: Layer, p: AnimKey, t: number): PropValue {
  const tr = L.tracks[p];
  if (!tr || !tr.length) return L.props[p];
  if (t <= tr[0].t) return tr[0].v;
  const last = tr[tr.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (i < tr.length - 2 && tr[i + 1].t <= t) i++;
  const a = tr[i], b = tr[i + 1], f = PMAP[p].discrete ? null : easeFn(a);
  if (!f || b.t - a.t <= 0) return a.v;
  return lerpVal(p, a.v, b.v, f((t - a.t) / (b.t - a.t)));
}

export const numAt = (L: Layer, p: Exclude<AnimKey, 'fill' | 'swap'>, t: number) => valueAt(L, p, t) as number;

export const stateAt = (L: Layer, t: number): LayerState => ({
  x: numAt(L, 'x', t),
  y: numAt(L, 'y', t),
  rotation: numAt(L, 'rotation', t),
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
});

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
