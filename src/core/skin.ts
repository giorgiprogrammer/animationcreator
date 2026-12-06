import { apply, inv, mul, type Mat } from './mat';
import { valueAt } from './props';
import { ancestors, worldMat } from './scene';
import type { Doc, Layer, LayerProps, Pt2, SkinBone } from './types';
import { fmtWarp, meshRect, parseWarp } from './warp';

/*
 * A picture's mesh bound to bones: every mesh point follows the bones near it, blended by distance
 * (linear blend skinning). A bone is a part that turns (the arm, the forearm); the picture follows
 * its turn *relative to the picture*, so a bone the picture already sits inside (its own group, the
 * body) changes nothing, and one beside it (the forearm next to the upper-arm picture) bends the
 * picture towards where it went. The pose at binding is the rest pose: there the picture is unbent.
 */

const segDist = (p: Pt2, a: Pt2, b: Pt2) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const u = l2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
};

const wcache = new WeakMap<SkinBone[], { key: string; w: Float64Array }>();

/** Painted weights (see LayerProps.skinW) fit the picture's mesh and bones. */
export const paintedOk = (P: LayerProps) => P.skinW.length > 0 && P.skinW.length === ((P.meshC | 0) + 1) * ((P.meshR | 0) + 1) * (P.skin.length + 1);

const pcache = new WeakMap<number[], Float64Array>();

/**
 * Weights of each bone at every mesh point, and last a weight for staying still: n points × (bones + 1),
 * rows sum to 1. Painted by hand when there are painted weights that fit, else worked out (autoWeights).
 */
export function skinWeights(P: LayerProps): Float64Array {
  if (!paintedOk(P)) return autoWeights(P);
  let w = pcache.get(P.skinW);
  if (!w) pcache.set(P.skinW, (w = Float64Array.from(P.skinW)));
  return w;
}

/**
 * Weights worked out from the distances: a point follows the bones near it, more the nearer, and
 * stays still when it is farther from every bone than the reach.
 */
export function autoWeights(P: LayerProps): Float64Array {
  const c = P.meshC | 0, r = P.meshR | 0, R = meshRect(P), B = P.skin, nb = B.length, k = nb + 1;
  const key = `${c},${r},${R.x},${R.y},${R.w},${R.h},${P.skinBlend},${P.skinReach}`;
  const hit = wcache.get(B);
  if (hit && hit.key === key) return hit.w;
  const n = (c + 1) * (r + 1), w = new Float64Array(n * k);
  const e = 0.03 * Math.max(Math.abs(R.w), Math.abs(R.h), 1), pw = Math.max(1, P.skinBlend);
  const longest = Math.max(1, ...B.map((b) => Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1])));
  const still = Math.pow(longest * P.skinReach + e, -pw);
  for (let i = 0; i < n; i++) {
    const p: Pt2 = [R.x + ((i % (c + 1)) / c) * R.w, R.y + (Math.floor(i / (c + 1)) / r) * R.h];
    let s = still;
    for (let j = 0; j < nb; j++) {
      const v = Math.pow(segDist(p, B[j].a, B[j].b) + e, -pw);
      w[i * k + j] = v;
      s += v;
    }
    w[i * k + nb] = still;
    for (let j = 0; j < k; j++) w[i * k + j] /= s;
  }
  wcache.set(B, { key, w });
  return w;
}

const nearId = (M: Mat) =>
  Math.abs(M[0] - 1) < 1e-7 && Math.abs(M[1]) < 1e-7 && Math.abs(M[2]) < 1e-7 && Math.abs(M[3] - 1) < 1e-7 && Math.abs(M[4]) < 1e-5 && Math.abs(M[5]) < 1e-5;

/**
 * How each bound bone moves the picture's own space since binding (null = not at all).
 * `matOf` gives world transforms at the moment drawn.
 */
function boneMoves(doc: Doc, L: Layer, matOf: (X: Layer) => Mat): (Mat | null)[] | null {
  const Wi = inv(matOf(L));
  if (!Wi) return null;
  const carry = new Set([L.id, ...ancestors(doc, L).map((A) => A.id)]);
  return L.props.skin.map((b) => {
    if (carry.has(b.id)) return null;
    const O = doc.layers.find((l) => l.id === b.id);
    if (!O) return null;
    const D = mul(mul(Wi, matOf(O)), b.k);
    return nearId(D) ? null : D;
  });
}

/** The warp the picture shows: its own (keyed) bending, then carried by its bones. */
export function skinWarp(doc: Doc, L: Layer, warp: string, matOf: (X: Layer) => Mat): string {
  const P = L.props, c = P.meshC | 0, r = P.meshR | 0;
  if (!P.skin.length || c < 1 || r < 1) return warp;
  const D = boneMoves(doc, L, matOf);
  if (!D || D.every((d) => !d)) return warp;
  const n = (c + 1) * (r + 1), R = meshRect(P), nb = D.length, k = nb + 1, W = skinWeights(P);
  const d0 = parseWarp(warp), own = d0 && d0.length === 2 * n ? d0 : null, out = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    const rx = R.x + ((i % (c + 1)) / c) * R.w, ry = R.y + (Math.floor(i / (c + 1)) / r) * R.h;
    const qx = rx + (own ? own[2 * i] * R.w : 0), qy = ry + (own ? own[2 * i + 1] * R.h : 0);
    let x = W[i * k + nb] * qx, y = W[i * k + nb] * qy;
    for (let j = 0; j < nb; j++) {
      const wt = W[i * k + j], M = D[j];
      if (!wt) continue;
      if (M) {
        const p = apply(M, qx, qy);
        x += wt * p[0];
        y += wt * p[1];
      } else {
        x += wt * qx;
        y += wt * qy;
      }
    }
    out[2 * i] = (x - rx) / (R.w || 1);
    out[2 * i + 1] = (y - ry) / (R.h || 1);
  }
  return fmtWarp(out);
}

/** The warp a picture shows at time t, bones included. */
export function effWarp(doc: Doc, L: Layer, t: number): string {
  const w = String(valueAt(L, 'warp', t));
  return L.type === 'image' && L.props.skin.length ? skinWarp(doc, L, w, (X) => worldMat(doc, X, t)) : w;
}

/**
 * The 2 × 2 part of how bones carry mesh point i at time t: a drag on the stage is turned back
 * through it, so the point goes where the pointer goes even on a bent arm. Null when nothing carries it.
 */
export function skinLinear(doc: Doc, L: Layer, t: number, i: number): [number, number, number, number] | null {
  if (L.type !== 'image' || !L.props.skin.length || L.props.meshC < 1) return null;
  const D = boneMoves(doc, L, (X) => worldMat(doc, X, t));
  if (!D || D.every((d) => !d)) return null;
  const W = skinWeights(L.props), nb = D.length, m = [W[i * (nb + 1) + nb], 0, 0, W[i * (nb + 1) + nb]];
  for (let j = 0; j < nb; j++) {
    const wt = W[i * (nb + 1) + j], M = D[j] ?? [1, 0, 0, 1, 0, 0];
    for (let k = 0; k < 4; k++) m[k] += wt * M[k];
  }
  return m as [number, number, number, number];
}

export type WeightMode = 'add' | 'sub' | 'smooth';

/**
 * One dab of the weight brush: `infl` (0 … 1 per mesh point) says how much of the dab each point gets.
 * Add / sub raise or lower column `col` and scale the other columns so the row still sums to 1
 * (taken away from one bone, weight goes to the others in the proportion the worked-out weights give);
 * smooth pulls every point's whole row towards its neighbours'. Returns a new table.
 */
export function dabWeights(P: LayerProps, W: Float64Array, col: number, infl: Float64Array, mode: WeightMode, strength: number): Float64Array {
  const c = P.meshC | 0, k = P.skin.length + 1, n = infl.length, out = Float64Array.from(W);
  let A: Float64Array | null = null;
  for (let i = 0; i < n; i++) {
    const f = Math.max(0, Math.min(1, infl[i] * strength));
    if (f < 1e-6) continue;
    const o = i * k;
    if (mode === 'smooth') {
      const x = i % (c + 1), y = Math.floor(i / (c + 1)), nb: number[] = [];
      if (x > 0) nb.push(i - 1);
      if (x < c) nb.push(i + 1);
      if (y > 0) nb.push(i - c - 1);
      if (i + c + 1 < n) nb.push(i + c + 1);
      for (let j = 0; j < k; j++) {
        let m = W[o + j];
        for (const q of nb) m += W[q * k + j];
        out[o + j] = W[o + j] + (m / (nb.length + 1) - W[o + j]) * f;
      }
      continue;
    }
    const old = W[o + col], v = mode === 'add' ? old + (1 - old) * f : old * (1 - f), rest = 1 - v, others = 1 - old;
    out[o + col] = v;
    if (others > 1e-6) for (let j = 0; j < k; j++) { if (j !== col) out[o + j] = (W[o + j] / others) * rest; }
    else {
      // the point followed only this bone: share what is taken away as the worked-out weights would
      A ??= autoWeights(P);
      let s = 0;
      for (let j = 0; j < k; j++) if (j !== col) s += A[o + j];
      for (let j = 0; j < k; j++) if (j !== col) out[o + j] = s > 1e-9 ? (A[o + j] / s) * rest : j === k - 1 || (col === k - 1 && j === 0) ? rest : 0;
    }
  }
  // keep rows summing to 1 against drift
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < k; j++) s += out[i * k + j];
    if (s > 1e-9) for (let j = 0; j < k; j++) out[i * k + j] /= s;
  }
  return out;
}

/** A weight table as stored in a file (four decimals). */
export const storeWeights = (W: ArrayLike<number>) => Array.from(W, (v) => Math.round(v * 1e4) / 1e4);
