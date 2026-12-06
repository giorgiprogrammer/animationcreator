import { apply, det, localMat, mul, type Mat } from './mat';
import { numAt, stateAt } from './props';
import { ancestors, boundsOf, kidsOf, shownIn } from './scene';
import type { Doc, Layer, Pt2 } from './types';

/*
 * Bones come from the layer tree the character is already built with: every group or part that turns
 * around its own pivot (a shoulder, an elbow, a hip) is a joint. Dragging a hand or a foot turns the joints
 * above it so it follows the pointer (inverse kinematics, CCD); a pinned part stays where it is while the
 * body above it moves.
 */

/** A group drawn as a bone (bones tool, Draw): it turns around its pivot and reaches to (boneX, boneY). */
export const isBone = (L: Layer) => L.type === 'group' && (L.props.boneX !== 0 || L.props.boneY !== 0);

/** A part's pivot point, in its parent's space. */
const pivotIn = (L: Layer, t: number): Pt2 => [numAt(L, 'x', t), numAt(L, 'y', t)];

function centre(doc: Doc, L: Layer, t: number): Pt2 {
  const b = boundsOf(doc, L, t);
  return [b.x + b.w / 2, b.y + b.h / 2];
}

/** True when the pivot sits well away from the middle of the shape (a limb hung from one end). */
function offCentre(doc: Doc, L: Layer, t: number) {
  const b = boundsOf(doc, L, t), c = centre(doc, L, t);
  return Math.hypot(L.props.ax - c[0], L.props.ay - c[1]) > Math.max(2, Math.max(b.w, b.h) / 8);
}

/**
 * A joint: a part inside a group that turns around a point of its own: a group, or a shape whose pivot is moved
 * to one end, and not at the same spot as its group's pivot (an upper arm hung at the shoulder turns with the arm).
 */
export function isJoint(doc: Doc, L: Layer, t: number): boolean {
  if (isBone(L)) return true;
  if (!L.parent || L.type === 'camera') return false;
  if (L.type !== 'group' && !offCentre(doc, L, t)) return false;
  const P = doc.layers.find((l) => l.id === L.parent);
  if (!P) return false;
  const [x, y] = pivotIn(L, t);
  return Math.hypot(x - P.props.ax, y - P.props.ay) > 1;
}

/** The far end of a part, in its own space: the other end of a limb, or for a group the farthest end of its contents. */
export function tipLocal(doc: Doc, L: Layer, t: number, depth = 0): Pt2 {
  const a: Pt2 = [L.props.ax, L.props.ay];
  if (isBone(L)) return [L.props.boneX, L.props.boneY];
  if (L.type !== 'group') {
    if (!offCentre(doc, L, t)) return a;
    const c = centre(doc, L, t);
    return [2 * c[0] - a[0], 2 * c[1] - a[1]];
  }
  let best = a, bd = -1;
  if (depth > 8) return a;
  for (const C of kidsOf(doc, L.id)) {
    if (C.type === 'camera' || !shownIn(doc, C, t)) continue;
    const p = apply(localMat(stateAt(C, t), C.props.ax, C.props.ay), ...tipLocal(doc, C, t, depth + 1));
    const d = Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > bd) { bd = d; best = p; }
  }
  return best;
}

/** World transform of L, with some joints' rotation values replaced. */
export function matWith(doc: Doc, L: Layer, t: number, over?: ReadonlyMap<string, number>, depth = 0): Mat {
  const P = L.parent && depth < 32 ? doc.layers.find((l) => l.id === L.parent) : undefined;
  const S = stateAt(L, t), r = over?.get(L.id);
  if (r !== undefined) S.rotation += r - numAt(L, 'rotation', t);
  const M = localMat(S, L.props.ax, L.props.ay);
  return P ? mul(matWith(doc, P, t, over, depth + 1), M) : M;
}

export const jointPt = (doc: Doc, L: Layer, t: number, over?: ReadonlyMap<string, number>): Pt2 =>
  apply(matWith(doc, L, t, over), L.props.ax, L.props.ay);

/** The joint (or the top-level part) a joint hangs from. */
function hangsFrom(doc: Doc, L: Layer, t: number): Layer | null {
  const up = ancestors(doc, L);
  return up.find((A) => isJoint(doc, A, t)) ?? up[up.length - 1] ?? null;
}

export interface Bone {
  /** the part that turns this bone */
  owner: Layer;
  a: Pt2;
  b: Pt2;
}

/** The skeleton at time t, in artboard space. */
export function bonesOf(doc: Doc, t: number): Bone[] {
  const out: Bone[] = [];
  const joints = doc.layers.filter((L) => shownIn(doc, L, t) && isJoint(doc, L, t));
  const from = new Map(joints.map((J) => [J.id, hangsFrom(doc, J, t)]));
  const hasKids = new Set([...from.values()].filter(Boolean).map((A) => A!.id));
  for (const J of joints) {
    const A = from.get(J.id), b = jointPt(doc, J, t);
    if (A) out.push({ owner: A, a: jointPt(doc, A, t), b });
    if (!hasKids.has(J.id)) {
      const tip = apply(matWith(doc, J, t), ...tipLocal(doc, J, t));
      if (Math.hypot(tip[0] - b[0], tip[1] - b[1]) > (isBone(J) ? 1 : 20)) out.push({ owner: J, a: b, b: tip });
    }
  }
  return out;
}

/**
 * The joints that turn when `L` is dragged: L itself if it is a joint, then the joints above it,
 * up to `max` of them; never a top-level part, a locked one, or one outside `within`.
 */
export function ikChain(doc: Doc, L: Layer, t: number, max: number, within?: (J: Layer) => boolean): Layer[] {
  const out: Layer[] = [];
  for (const J of [L, ...ancestors(doc, L)]) {
    if (out.length >= max || (!J.parent && !isBone(J)) || J.locked) break;
    if (within && !within(J)) break;
    if (isJoint(doc, J, t)) out.push(J);
  }
  return out;
}

const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** A joint's rotation kept within its limits (when it has them). */
export function limitRot(J: Layer, v: number) {
  const P = J.props;
  if (!P.limit) return v;
  return Math.min(Math.max(v, Math.min(P.rmin, P.rmax)), Math.max(P.rmin, P.rmax));
}

/**
 * Turn the joints of `chain` (nearest to the end first) so that point `local` of layer `eff` reaches `target`.
 * Returns the new rotation value of every joint (cyclic coordinate descent; limits respected).
 */
export function solveIK(doc: Doc, t: number, chain: Layer[], eff: Layer, local: Pt2, target: Pt2, start?: ReadonlyMap<string, number>) {
  const over = new Map<string, number>();
  for (const J of chain) over.set(J.id, start?.get(J.id) ?? numAt(J, 'rotation', t));
  const end = () => apply(matWith(doc, eff, t, over), ...local);
  for (let it = 0; it < 40; it++) {
    for (const J of chain) {
      const P = J.parent ? doc.layers.find((l) => l.id === J.parent) : undefined;
      const sign = P && det(matWith(doc, P, t, over)) < 0 ? -1 : 1;
      const p = jointPt(doc, J, t, over), e = end();
      if (Math.hypot(e[0] - p[0], e[1] - p[1]) < 1e-6 || Math.hypot(target[0] - p[0], target[1] - p[1]) < 1e-6) continue;
      const d = wrap180(((Math.atan2(target[1] - p[1], target[0] - p[0]) - Math.atan2(e[1] - p[1], e[0] - p[0])) * 180) / Math.PI);
      over.set(J.id, limitRot(J, over.get(J.id)! + sign * d));
    }
    const e = end();
    if (Math.hypot(e[0] - target[0], e[1] - target[1]) < 0.05) break;
  }
  return over;
}

/** World position of a part's far end (what a pin holds). */
export const tipWorld = (doc: Doc, L: Layer, t: number, over?: ReadonlyMap<string, number>): Pt2 =>
  apply(over ? matWith(doc, L, t, over) : matWith(doc, L, t), ...tipLocal(doc, L, t));

