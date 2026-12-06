import { geom, type Bounds } from './geometry';
import { apply, ID, inv, localMat, mul, scaleOf, translate, type Mat } from './mat';
import { stateAt, valueAt } from './props';
import type { Doc, Layer, LayerState, Pt2 } from './types';
import { symbolById, symTime } from './symbolLib';
import { clamp } from './util';
import { effWarp, skinWarp } from './skin';

/*
 * The scene is a tree stored as a flat list: every layer may name a parent group,
 * and a group's descendants always follow it directly (display order, top first).
 */

/** Children lists per parent id (null = top level), in display order. */
export function treeOf(layers: Layer[]) {
  const kids = new Map<string | null, Layer[]>();
  for (const l of layers) {
    const k = l.parent ?? null;
    let a = kids.get(k);
    if (!a) kids.set(k, (a = []));
    a.push(l);
  }
  return kids;
}

/** Depth-first flattening of a children map. */
export function flatten(kids: Map<string | null, Layer[]>) {
  const out: Layer[] = [];
  const walk = (id: string | null) => {
    for (const l of kids.get(id) ?? []) {
      out.push(l);
      if (l.type === 'group') walk(l.id);
    }
  };
  walk(null);
  return out;
}

/** Repair parent links (missing, not a group, cycles) and restore display order. */
export function orderLayers(layers: Layer[]): Layer[] {
  const byId = new Map(layers.map((l) => [l.id, l]));
  for (const l of layers) {
    if (!l.parent) { delete l.parent; continue; }
    const p = byId.get(l.parent);
    if (!p || p.type !== 'group') delete l.parent;
  }
  for (const l of layers) {
    const seen = new Set([l.id]);
    let p = l.parent;
    while (p) {
      if (seen.has(p)) { delete l.parent; break; }
      seen.add(p);
      p = byId.get(p)?.parent;
    }
  }
  return flatten(treeOf(layers));
}

export const kidsOf = (doc: Doc, id: string | null) => doc.layers.filter((l) => (l.parent ?? null) === id);

/** Editor-only override: swap group id → child to show (the part being edited), never used by exports. */
export type SwapOverride = ReadonlyMap<string, string>;

/** The child a swap group shows at time `t` (null for a normal group or an empty one). */
export function shownChild(doc: Doc, G: Layer, t: number, ov?: SwapOverride): string | null {
  if (G.type !== 'group' || !G.props.swapMode) return null;
  const kids = kidsOf(doc, G.id);
  if (!kids.length) return null;
  const o = ov?.get(G.id);
  if (o && kids.some((k) => k.id === o)) return o;
  const v = String(valueAt(G, 'swap', t));
  return kids.some((k) => k.id === v) ? v : kids[0].id;
}

/** False when a swap group around `L` shows another part at time `t`. */
export function swapShows(doc: Doc, L: Layer, t: number, ov?: SwapOverride) {
  let C = L;
  for (const G of ancestors(doc, L)) {
    const s = shownChild(doc, G, t, ov);
    if (s && s !== C.id) return false;
    C = G;
  }
  return true;
}

/** All layers inside group `id`, in display order. */
export function descendants(doc: Doc, id: string): Layer[] {
  const out: Layer[] = [], set = new Set([id]);
  for (const l of doc.layers) if (l.parent && set.has(l.parent)) { out.push(l); set.add(l.id); }
  return out;
}

/** Parent first, up to the top level. */
export function ancestors(doc: Doc, L: Layer): Layer[] {
  const out: Layer[] = [];
  let p = L.parent;
  while (p) {
    const g = doc.layers.find((l) => l.id === p);
    if (!g || out.includes(g)) break;
    out.push(g);
    p = g.parent;
  }
  return out;
}

export const isInside = (doc: Doc, L: Layer, groupId: string) => ancestors(doc, L).some((g) => g.id === groupId);

/** Visible only when it and every group around it are visible (and, given a time, shown by its swap groups). */
export const shownIn = (doc: Doc, L: Layer, t?: number, ov?: SwapOverride) =>
  L.visible && ancestors(doc, L).every((g) => g.visible) && (t === undefined || swapShows(doc, L, t, ov));
/** Locked when it or any group around it is locked. */
export const lockedIn = (doc: Doc, L: Layer) => L.locked || ancestors(doc, L).some((g) => g.locked);

/* ---------- camera ---------- */

/** Smooth, repeatable wobble in -1…1 (the same in the editor and every export). */
const wob = (t: number, s: number) =>
  (Math.sin(t * 2 * Math.PI + s) + 0.6 * Math.sin(t * 4.62 * Math.PI + s * 1.7) + 0.35 * Math.sin(t * 8.14 * Math.PI + s * 2.9)) / 1.95;

/** A camera's state with its shake added; its zoom is always uniform (scale X). */
export function camState(L: Layer, S: LayerState, t: number): LayerState {
  if (L.type !== 'camera') return S;
  const a = Math.max(0, S.shake), u = t * Math.max(0.1, L.props.shakeSpeed) * 0.5;
  if (a <= 0) return { ...S, scaleY: S.scaleX };
  return { ...S, x: S.x + a * wob(u, 0.3), y: S.y + a * wob(u, 2.1), rotation: S.rotation + a * 0.04 * wob(u, 4.4), scaleY: S.scaleX };
}

export const layerMat = (L: Layer, t: number) => localMat(camState(L, stateAt(L, t), t), L.props.ax, L.props.ay);

/** The camera that films the scene: the top-most visible camera layer. */
export const activeCamera = (doc: Doc) => doc.layers.find((l) => l.type === 'camera' && shownIn(doc, l));

/** Artboard → output transform at time `t` (identity when there is no camera). */
export function cameraView(doc: Doc, t: number): Mat {
  const C = activeCamera(doc);
  if (!C) return ID;
  const Mi = inv(worldMat(doc, C, t));
  return Mi ? mul(translate(doc.width / 2, doc.height / 2), Mi) : ID;
}

/** Transform from the parent group's space to the artboard. */
export function parentMat(doc: Doc, L: Layer, t: number): Mat {
  let M: Mat = ID;
  for (const g of ancestors(doc, L).reverse()) M = mul(M, layerMat(g, t));
  return M;
}

/** Transform from the layer's own (geometry) space to the artboard. */
export const worldMat = (doc: Doc, L: Layer, t: number) => mul(parentMat(doc, L, t), layerMat(L, t));

const EMPTY: Bounds = { x: 0, y: 0, w: 0, h: 0 };

/** Bounds in the layer's own space; a group spans its visible contents, an instance its symbol's drawing. */
export function boundsOf(doc: Doc, L: Layer, t: number, ov?: SwapOverride): Bounds {
  if (L.type === 'symbol') return instanceBounds(L, t);
  if (L.type === 'image') return geom(L, effWarp(doc, L, t)).b;
  if (L.type !== 'group') return geom(L).b;
  const b = contentBounds(doc, L.id, t, ov, shownChild(doc, L, t, ov)), P = L.props;
  if (!P.boneX && !P.boneY) return b;
  // a drawn bone: its line (and what it holds)
  const pad = 4, xs = [P.ax, P.boneX], ys = [P.ay, P.boneY];
  if (b.w || b.h) xs.push(b.x, b.x + b.w), ys.push(b.y, b.y + b.h);
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  return { x: x0, y: y0, w: Math.max(...xs) + pad - x0, h: Math.max(...ys) + pad - y0 };
}

/** What an instance whose symbol is missing (or nested too deep) takes up. */
const NO_SYMBOL: Bounds = { x: -24, y: -24, w: 48, h: 48 };
let symDepth = 0;

function instanceBounds(L: Layer, t: number): Bounds {
  const S = symbolById(L.props.symbol);
  if (!S || symDepth > 6) return NO_SYMBOL;
  symDepth++;
  try {
    const b = contentBounds(S, null, symTime(L.props, S.duration, t));
    return b.w || b.h ? { x: b.x - S.ox, y: b.y - S.oy, w: b.w, h: b.h } : NO_SYMBOL;
  } finally {
    symDepth--;
  }
}

/** Bounds of the visible children of `parent` (null = the top level), in the parent's space. */
function contentBounds(doc: Doc, parent: string | null, t: number, ov?: SwapOverride, only?: string | null): Bounds {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const C of kidsOf(doc, parent)) {
    if (!C.visible || (only && C.id !== only)) continue;
    const b = boundsOf(doc, C, t, ov);
    if (C.type === 'group' && !b.w && !b.h) continue;
    const M = layerMat(C, t);
    for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]) {
      const p = apply(M, x, y);
      x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
    }
  }
  return x0 === Infinity ? EMPTY : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Corners of the layer's bounds on the artboard (tl, tr, br, bl). */
export function cornersOf(doc: Doc, L: Layer, t: number, ov?: SwapOverride): Pt2[] {
  const b = boundsOf(doc, L, t, ov), M = worldMat(doc, L, t);
  return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => apply(M, x, y));
}

/** One layer ready to draw: its state, world transform and what it inherits from its groups. */
export interface Placed {
  L: Layer;
  S: LayerState;
  M: Mat;
  /** the time it was placed at (an instance needs it to pick its symbol's moment) */
  t: number;
  alpha: number;
  /** effects to apply, own first then each group's, with the world scale they are measured in */
  fx: { S: LayerState; k: number }[];
  visible: boolean;
  locked: boolean;
  depth: number;
}

/** Evaluate the whole tree at time `t` (display order). */
export function placeAll(doc: Doc, t: number, ov?: SwapOverride): Map<string, Placed> {
  const out = new Map<string, Placed>(), shows = new Map<string, string | null>();
  for (const L of doc.layers) {
    const par = L.parent ? out.get(L.parent) : undefined, S = camState(L, stateAt(L, t), t);
    if (L.type === 'group') shows.set(L.id, shownChild(doc, L, t, ov));
    const pick = L.parent ? shows.get(L.parent) : null;
    const M = mul(par ? par.M : ID, localMat(S, L.props.ax, L.props.ay));
    out.set(L.id, {
      L, S, M, t,
      alpha: (par ? par.alpha : 1) * clamp(S.opacity, 0, 1),
      fx: [{ S, k: scaleOf(M) }, ...(par ? par.fx : [])],
      visible: L.visible && (par ? par.visible : true) && (!pick || pick === L.id),
      locked: L.locked || (par ? par.locked : false),
      depth: par ? par.depth + 1 : 0,
    });
  }
  // pictures bound to bones bend with them
  for (const p of out.values())
    if (p.L.type === 'image' && p.L.props.skin.length) p.S = { ...p.S, warp: skinWarp(doc, p.L, p.S.warp, (X) => out.get(X.id)?.M ?? ID) };
  return out;
}
