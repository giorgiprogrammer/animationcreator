import { drawPlaced } from './render';
import type { Placed } from './scene';
import type { Pt2 } from './types';
import { growMask, simplify, traceOutline, type Mask } from './wand';

/*
 * The paint bucket: what is drawn (lines, shapes, text; not pictures, not earlier fills) is drawn into a
 * mask; the area around the click that no line crosses is flooded; small gaps in the lines can be
 * closed first. The area, grown a little under the lines it touches so no thin seam shows, is traced
 * into an outline with holes (the eyes inside a face stay out of the face's fill).
 */

export type BucketResult =
  | { k: 'fill'; outer: Pt2[]; holes: Pt2[][] }
  /** the click was on a line */
  | { k: 'line' }
  /** the area reaches the edge: a line has a gap, or nothing surrounds the click */
  | { k: 'open' };

export interface BucketOpts {
  /** gaps up to this wide (world units) are closed */
  gap: number;
  /** pixels per world unit to work at */
  res: number;
  /** what makes the lines, in drawing order (bottom first), as placed at the moment shown */
  lines: Placed[];
}

/** Flood the zeros of `wall` 4-connected from (sx, sy). */
function flood(wall: Uint8Array, w: number, h: number, sx: number, sy: number): Uint8Array {
  const out = new Uint8Array(w * h), st = [sy * w + sx];
  out[sy * w + sx] = 1;
  while (st.length) {
    const i = st.pop()!, x = i % w;
    if (x > 0 && !out[i - 1] && !wall[i - 1]) { out[i - 1] = 1; st.push(i - 1); }
    if (x < w - 1 && !out[i + 1] && !wall[i + 1]) { out[i + 1] = 1; st.push(i + 1); }
    if (i >= w && !out[i - w] && !wall[i - w]) { out[i - w] = 1; st.push(i - w); }
    if (i < w * (h - 1) && !out[i + w] && !wall[i + w]) { out[i + w] = 1; st.push(i + w); }
  }
  return out;
}

/** Twice the signed area. */
export const signedArea = (r: Pt2[]) => {
  let s = 0;
  for (let i = 0, n = r.length; i < n; i++) s += r[i][0] * r[(i + 1) % n][1] - r[(i + 1) % n][0] * r[i][1];
  return s;
};

const touchesEdge = (m: Uint8Array, w: number, h: number) => {
  for (let x = 0; x < w; x++) if (m[x] || m[(h - 1) * w + x]) return true;
  for (let y = 0; y < h; y++) if (m[y * w] || m[y * w + w - 1]) return true;
  return false;
};

export function bucketRegion(wx: number, wy: number, area: { x: number; y: number; w: number; h: number }, o: BucketOpts): BucketResult {
  // the working area, at most ~6 million pixels
  let k = o.res;
  k = Math.min(k, Math.sqrt(6e6 / Math.max(1, area.w * area.h)));
  const W = Math.max(8, Math.ceil(area.w * k)), H = Math.max(8, Math.ceil(area.h * k));
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.setTransform(k, 0, 0, k, -area.x * k, -area.y * k);
  for (const p of o.lines) drawPlaced(c, p);
  const px = c.getImageData(0, 0, W, H).data, wall = new Uint8Array(W * H);
  for (let i = 0; i < wall.length; i++) wall[i] = px[i * 4 + 3] > 64 ? 1 : 0;
  const sx = Math.floor((wx - area.x) * k), sy = Math.floor((wy - area.y) * k);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return { k: 'open' };
  if (wall[sy * W + sx]) return { k: 'line' };

  // close gaps: thicken the lines, flood, then give back what the thickening took
  const g = Math.max(0, Math.round(o.gap * k));
  let thick: Uint8Array = wall;
  if (g > 0) {
    const T = growMask({ w: W, h: H, m: wall }, g).m;
    // a click right next to a line would start inside the thickening: close no gaps then
    if (!T[sy * W + sx]) thick = T;
  }
  const g0 = thick === wall ? 0 : g;
  const R = flood(thick, W, H, sx, sy);
  if (touchesEdge(R, W, H)) return { k: 'open' };
  const back = g0 ? growMask({ w: W, h: H, m: R }, g0).m : R;
  // and a little more, under the lines only, so no seam shows between the fill and its lines
  const under = growMask({ w: W, h: H, m: R }, g0 + Math.max(2, Math.round(1.5 * Math.max(1, k)))).m;
  const F0 = new Uint8Array(W * H);
  for (let i = 0; i < F0.length; i++) F0[i] = back[i] || (under[i] && wall[i]) ? 0 : 1;
  // one piece: the one with the click in it (bits of other lines nearby stay out)
  const F = flood(F0, W, H, sx, sy);

  // holes: what the fill surrounds that the outside cannot reach
  const outside = new Uint8Array(W * H), st: number[] = [];
  const seed = (i: number) => { if (!F[i] && !outside[i]) { outside[i] = 1; st.push(i); } };
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  while (st.length) {
    const i = st.pop()!, x = i % W;
    if (x > 0) seed(i - 1);
    if (x < W - 1) seed(i + 1);
    if (i >= W) seed(i - W);
    if (i < W * (H - 1)) seed(i + W);
  }
  const toWorld = (p: Pt2): Pt2 => [area.x + p[0] / k, area.y + p[1] / k];
  const eps = Math.max(0.6, 0.35 * k);
  const outerRaw = traceOutline({ w: W, h: H, m: F });
  if (outerRaw.length < 3) return { k: 'open' };
  const outer = simplify(outerRaw, eps).map(toWorld);
  const holes: Pt2[][] = [], seen = new Uint8Array(W * H), minHole = Math.max(6, 4 * k * k);
  for (let i = 0; i < F.length; i++) {
    if (F[i] || outside[i] || seen[i]) continue;
    // one hole: its pixels, then its outline
    const comp: number[] = [], q = [i];
    seen[i] = 1;
    while (q.length) {
      const j = q.pop()!, x = j % W;
      comp.push(j);
      for (const n of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) {
        if (n >= 0 && n < F.length && !F[n] && !outside[n] && !seen[n]) { seen[n] = 1; q.push(n); }
      }
    }
    if (comp.length < minHole) continue;
    const m: Mask = { w: W, h: H, m: new Uint8Array(W * H) };
    for (const j of comp) m.m[j] = 1;
    const r = traceOutline(m);
    if (r.length < 3) continue;
    const h = simplify(r, eps).map(toWorld);
    // wound against the outline, so the fill leaves it empty
    holes.push(Math.sign(signedArea(h)) === Math.sign(signedArea(outer)) ? h.reverse() : h);
  }
  return { k: 'fill', outer, holes };
}
