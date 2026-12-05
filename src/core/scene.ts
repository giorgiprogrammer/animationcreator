import { geom, type Bounds } from './geometry';
import { apply, ID, localMat, mul, scaleOf, type Mat } from './mat';
import { stateAt } from './props';
import type { Doc, Layer, LayerState, Pt2 } from './types';
import { clamp } from './util';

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

/** Visible only when it and every group around it are visible. */
export const shownIn = (doc: Doc, L: Layer) => L.visible && ancestors(doc, L).every((g) => g.visible);
/** Locked when it or any group around it is locked. */
export const lockedIn = (doc: Doc, L: Layer) => L.locked || ancestors(doc, L).some((g) => g.locked);

export const layerMat = (L: Layer, t: number) => localMat(stateAt(L, t), L.props.ax, L.props.ay);

/** Transform from the parent group's space to the artboard. */
export function parentMat(doc: Doc, L: Layer, t: number): Mat {
  let M: Mat = ID;
  for (const g of ancestors(doc, L).reverse()) M = mul(M, layerMat(g, t));
  return M;
}

/** Transform from the layer's own (geometry) space to the artboard. */
export const worldMat = (doc: Doc, L: Layer, t: number) => mul(parentMat(doc, L, t), layerMat(L, t));

const EMPTY: Bounds = { x: 0, y: 0, w: 0, h: 0 };

/** Bounds in the layer's own space; a group spans its visible contents. */
export function boundsOf(doc: Doc, L: Layer, t: number): Bounds {
  if (L.type !== 'group') return geom(L).b;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const C of kidsOf(doc, L.id)) {
    if (!C.visible) continue;
    const b = boundsOf(doc, C, t);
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
export function cornersOf(doc: Doc, L: Layer, t: number): Pt2[] {
  const b = boundsOf(doc, L, t), M = worldMat(doc, L, t);
  return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => apply(M, x, y));
}

/** One layer ready to draw: its state, world transform and what it inherits from its groups. */
export interface Placed {
  L: Layer;
  S: LayerState;
  M: Mat;
  alpha: number;
  /** effects to apply, own first then each group's, with the world scale they are measured in */
  fx: { S: LayerState; k: number }[];
  visible: boolean;
  locked: boolean;
  depth: number;
}

/** Evaluate the whole tree at time `t` (display order). */
export function placeAll(doc: Doc, t: number): Map<string, Placed> {
  const out = new Map<string, Placed>();
  for (const L of doc.layers) {
    const par = L.parent ? out.get(L.parent) : undefined, S = stateAt(L, t);
    const M = mul(par ? par.M : ID, localMat(S, L.props.ax, L.props.ay));
    out.set(L.id, {
      L, S, M,
      alpha: (par ? par.alpha : 1) * clamp(S.opacity, 0, 1),
      fx: [{ S, k: scaleOf(M) }, ...(par ? par.fx : [])],
      visible: L.visible && (par ? par.visible : true),
      locked: L.locked || (par ? par.locked : false),
      depth: par ? par.depth + 1 : 0,
    });
  }
  return out;
}
