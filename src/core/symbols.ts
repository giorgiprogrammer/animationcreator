import { cloneLayers } from './clipboard';
import { PROPS, stateAt, valueAt, type PropDef } from './props';
import { orderLayers } from './scene';
import { symbolById, symTime } from './symbolLib';
import { lerpWarp, sameWarp } from './warp';
import type { AnimKey, Doc, Keyframe, Layer, PropValue } from './types';
import { hex2rgb, uid } from './util';

/*
 * Turning symbol instances into plain layers: for Break apart, and for exports that know nothing
 * of symbols (SVG / CSS). An instance becomes a group with its id and transform; inside go copies
 * of the symbol's layers, re-timed so they show at every frame what the instance showed.
 */

type TimeMap = (t: number) => number;
const SAME: TimeMap = (t) => t;

/** Every frame time of [0, D]. */
export function frameTimes(D: number, fps: number) {
  const n = Math.max(1, Math.round(D * fps));
  return Array.from({ length: n + 1 }, (_, f) => Math.min(D, f / fps));
}

const close = (P: PropDef, a: PropValue, b: PropValue) => {
  if (P.discrete) return a === b;
  if (P.warp) return sameWarp(String(a), String(b));
  if (P.color) {
    const A = hex2rgb(String(a)), B = hex2rgb(String(b));
    return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]) < 1.5;
  }
  return Math.abs((a as number) - (b as number)) <= 1e-6 * Math.max(1, Math.abs(a as number));
};
const mid = (P: PropDef, a: PropValue, b: PropValue, u: number): PropValue => {
  if (P.discrete) return a;
  if (P.warp) return lerpWarp(String(a), String(b), u);
  if (P.color) {
    const A = hex2rgb(String(a)), B = hex2rgb(String(b));
    return '#' + A.map((c, i) => Math.round(c + (B[i] - c) * u).toString(16).padStart(2, '0')).join('');
  }
  return (a as number) + ((b as number) - (a as number)) * u;
};

/** Keys for sampled values: a key where the change is not a straight line from its neighbours. */
function thin(P: PropDef, times: number[], vals: PropValue[]): Keyframe[] {
  const n = vals.length, out: Keyframe[] = [];
  const ease = P.discrete ? 'hold' : 'linear';
  for (let i = 0; i < n; i++) {
    let keep = i === 0;
    if (!keep && P.discrete) keep = vals[i] !== vals[i - 1];
    else if (!keep) {
      if (i === n - 1) keep = !close(P, vals[i], vals[i - 1]) || out.length > 1;
      else {
        const u = (times[i] - times[i - 1]) / (times[i + 1] - times[i - 1] || 1);
        keep = !close(P, vals[i], mid(P, vals[i - 1], vals[i + 1], u));
      }
    }
    if (keep) out.push({ id: uid(), t: +times[i].toFixed(6), v: vals[i], ease });
  }
  // a value that never changes needs no keys
  return out.length === 1 && times.length > 1 && vals.every((v) => close(P, v, vals[0])) ? [] : out;
}

/** L shows at scene time t what it used to show at map(t): its tracks sampled on every frame. */
function retime(L: Layer, map: TimeMap, times: number[]) {
  const out: Partial<Record<AnimKey, Keyframe[]>> = {};
  for (const P of PROPS) {
    const turn = P.k === 'rotation' && L.props.orient;
    if (!L.tracks[P.k]?.length && !turn) continue;
    const vals = times.map((t) => (turn ? stateAt(L, map(t)).rotation : valueAt(L, P.k, map(t))));
    const ks = thin(P, times, vals);
    if (ks.length) out[P.k] = ks;
    else if (P.k !== 'swap') (L.props as unknown as Record<string, PropValue>)[P.k] = vals[0];
    else L.props.swap = String(vals[0]);
  }
  L.tracks = out;
  L.props.orient = false;
}

/** Move a layer by (dx, dy) in its parent's space (static position and every position key). */
function shift(L: Layer, dx: number, dy: number) {
  L.props.x += dx;
  L.props.y += dy;
  for (const k of L.tracks.x ?? []) k.v = (k.v as number) + dx;
  for (const k of L.tracks.y ?? []) k.v = (k.v as number) + dy;
}

/** Copies of `layers` (fresh ids, display order) whose instances are baked too. */
function bakeLayers(layers: Layer[], map: TimeMap, times: number[], depth: number, keepTime: boolean): Layer[] {
  const out: Layer[] = [];
  for (const C of layers) {
    if (C.type === 'symbol') out.push(...bakeInstance(C, map, times, depth, keepTime));
    else {
      if (!keepTime) retime(C, map, times);
      out.push(C);
    }
  }
  return out;
}

/**
 * Instance → group (same id, parent and transform) holding the symbol's layers as they play in it.
 * `map` turns scene time into the time of the instance's own timeline; `keepTime` means it is the identity.
 */
function bakeInstance(L: Layer, map: TimeMap, times: number[], depth: number, keepTime: boolean): Layer[] {
  const S = symbolById(L.props.symbol);
  const G = JSON.parse(JSON.stringify(L)) as Layer;
  if (!keepTime) retime(G, map, times);
  G.type = 'group';
  Object.assign(G.props, { swapMode: false, swap: '', symbol: '' });
  if (!S || depth > 6) return [G];
  const inner: TimeMap = (t) => symTime(L.props, S.duration, map(t));
  const kids = bakeLayers(cloneLayers(S.layers), inner, times, depth + 1, false);
  for (const C of kids)
    if (!C.parent) {
      C.parent = G.id;
      shift(C, -S.ox, -S.oy);
    }
  return [G, ...kids];
}

/** True when an instance shows its symbol's own timeline unchanged over [0, sceneDur]. */
export function playsAsIs(L: Layer, sceneDur: number) {
  const S = symbolById(L.props.symbol), P = L.props;
  if (!S || P.start || P.offset || P.speed !== 1) return false;
  return P.play === 'once' || S.duration >= sceneDur - 1e-6;
}

/**
 * Break apart: the instance's layers in its place, as a group that keeps the instance's id.
 * Keys are copied as they are when the instance plays the symbol unchanged, else sampled on every frame.
 */
export function breakInstance(L: Layer, doc: Doc): Layer[] {
  const S = symbolById(L.props.symbol);
  if (!S) return [];
  if (playsAsIs(L, doc.duration)) {
    const G = JSON.parse(JSON.stringify(L)) as Layer;
    G.type = 'group';
    Object.assign(G.props, { swapMode: false, swap: '', symbol: '' });
    const kids = cloneLayers(S.layers);
    for (const C of kids)
      if (!C.parent) {
        C.parent = G.id;
        shift(C, -S.ox, -S.oy);
      }
    return [G, ...kids];
  }
  return bakeInstance(L, SAME, frameTimes(doc.duration, doc.fps), 0, true);
}

/** A copy of the scene with every instance baked into plain layers (for SVG / CSS export). */
export function bakeDoc(doc: Doc): Doc {
  if (!doc.layers.some((l) => l.type === 'symbol')) return doc;
  const d = JSON.parse(JSON.stringify(doc)) as Doc, times = frameTimes(d.duration, d.fps);
  const layers: Layer[] = [];
  for (const L of d.layers) layers.push(...(L.type === 'symbol' ? bakeInstance(L, SAME, times, 0, true) : [L]));
  d.layers = orderLayers(layers);
  return d;
}
