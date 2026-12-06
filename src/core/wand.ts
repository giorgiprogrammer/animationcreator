import { getAsset, imageFor } from './assets';
import { cropOf, pathD } from './geometry';
import type { Cut, LayerProps, Pt2 } from './types';

/*
 * Picking parts of a picture by their pixels: the magic wand (pixels like the one clicked, as an
 * outline the cut-out tools use), and masks of outlines in picture pixels (for filling holes).
 * Everything works on the picture's source pixels; outlines come out as source fractions.
 */

export interface Mask { w: number; h: number; m: Uint8Array }

const pix = new Map<string, ImageData>();

/** A picture's source pixels (kept for the next click on the same picture). */
export function pixelsOf(asset: string): ImageData | null {
  let d = pix.get(asset);
  if (d) return d;
  const img = imageFor(asset), a = getAsset(asset);
  if (!img || !a) return null;
  const w = img.naturalWidth || a.w, h = img.naturalHeight || a.h;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(img, 0, 0, w, h);
  d = c.getImageData(0, 0, w, h);
  if (pix.size > 4) pix.clear();
  pix.set(asset, d);
  return d;
}

/** Pixels inside outlines (source fractions), as a mask of a w × h picture. */
export function cutsMask(cuts: Cut[], w: number, h: number): Mask {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#fff';
  for (const cut of cuts) c.fill(new Path2D(pathD(cut.p.map(([u, v]): Pt2 => [u * w, v * h]), true, cut.s)));
  const d = c.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 96 ? 1 : 0;
  return { w, h, m };
}

/** The part of a picture that shows: inside its crop and every outline it is cut to, not in a hole. */
export function shownMask(P: LayerProps, w: number, h: number): Mask {
  const m = new Uint8Array(w * h), cr = cropOf(P);
  const x0 = Math.max(0, Math.floor(cr.x * w)), x1 = Math.min(w, Math.ceil((cr.x + cr.w) * w));
  const y0 = Math.max(0, Math.floor(cr.y * h)), y1 = Math.min(h, Math.ceil((cr.y + cr.h) * h));
  for (let y = y0; y < y1; y++) m.fill(1, y * w + x0, y * w + x1);
  for (const c of P.clips) {
    const k = cutsMask([c], w, h).m;
    for (let i = 0; i < m.length; i++) m[i] &= k[i];
  }
  if (P.holes.length) {
    const k = cutsMask(P.holes, w, h).m;
    for (let i = 0; i < m.length; i++) if (k[i]) m[i] = 0;
  }
  return { w, h, m };
}

/**
 * The magic wand: pixels like the one at (sx, sy), within `tol` (0–255 per channel). Contiguous: only
 * those connected to it. Clicking empty (transparent) picture picks the empty area.
 */
export function wandSelect(img: ImageData, sx: number, sy: number, tol: number, contiguous: boolean, allowed?: Mask): Mask {
  const { width: w, height: h, data: d } = img, m = new Uint8Array(w * h);
  sx = Math.max(0, Math.min(w - 1, Math.floor(sx)));
  sy = Math.max(0, Math.min(h - 1, Math.floor(sy)));
  const s = (sy * w + sx) * 4, R = d[s], G = d[s + 1], B = d[s + 2], A = d[s + 3];
  const clear = A < 16;
  const like = (i: number) => {
    if (allowed && !allowed.m[i]) return false;
    const k = i * 4, a = d[k + 3];
    if (clear) return a <= Math.max(15, tol);
    if (a < 16) return false;
    return Math.abs(d[k] - R) <= tol && Math.abs(d[k + 1] - G) <= tol && Math.abs(d[k + 2] - B) <= tol && Math.abs(a - A) <= Math.max(tol, 40);
  };
  if (!contiguous) {
    for (let i = 0; i < m.length; i++) if (like(i)) m[i] = 1;
    return { w, h, m };
  }
  const st = new Int32Array(w * h);
  let n = 0;
  const seed = sy * w + sx;
  if (!like(seed)) return { w, h, m };
  m[seed] = 1;
  st[n++] = seed;
  while (n) {
    const i = st[--n], x = i % w;
    if (x > 0 && !m[i - 1] && like(i - 1)) { m[i - 1] = 1; st[n++] = i - 1; }
    if (x < w - 1 && !m[i + 1] && like(i + 1)) { m[i + 1] = 1; st[n++] = i + 1; }
    if (i >= w && !m[i - w] && like(i - w)) { m[i - w] = 1; st[n++] = i - w; }
    if (i < w * (h - 1) && !m[i + w] && like(i + w)) { m[i + w] = 1; st[n++] = i + w; }
  }
  return { w, h, m };
}

/** Grow (r > 0) or shrink (r < 0) a mask by r pixels (round corners). */
export function growMask(M: Mask, r: number): Mask {
  if (!r) return M;
  const { w, h } = M, inv = r < 0, R = Math.abs(r);
  // distance (chamfer 3-4, in thirds of a pixel) from the nearest pixel of the other kind
  const INF = 1e9, dist = new Float64Array(w * h);
  for (let i = 0; i < dist.length; i++) dist[i] = (M.m[i] ? 1 : 0) !== (inv ? 0 : 1) ? INF : 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = dist[i];
      if (!v) continue;
      if (x > 0) v = Math.min(v, dist[i - 1] + 3);
      if (y > 0) {
        v = Math.min(v, dist[i - w] + 3);
        if (x > 0) v = Math.min(v, dist[i - w - 1] + 4);
        if (x < w - 1) v = Math.min(v, dist[i - w + 1] + 4);
      }
      dist[i] = v;
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = dist[i];
      if (!v) continue;
      if (x < w - 1) v = Math.min(v, dist[i + 1] + 3);
      if (y < h - 1) {
        v = Math.min(v, dist[i + w] + 3);
        if (x < w - 1) v = Math.min(v, dist[i + w + 1] + 4);
        if (x > 0) v = Math.min(v, dist[i + w - 1] + 4);
      }
      dist[i] = v;
    }
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) {
    const near = dist[i] <= R * 3;
    m[i] = inv ? (M.m[i] && !near ? 1 : 0) : M.m[i] || near ? 1 : 0;
  }
  return { w, h, m };
}

/** A mask with every gap it encloses filled in, and only its largest piece kept. */
export function solidPiece(M: Mask): Mask {
  const { w, h } = M, out = new Uint8Array(w * h), st = new Int32Array(w * h);
  // outside: empty pixels reachable from the border
  const outside = new Uint8Array(w * h);
  let n = 0;
  const push = (i: number) => { if (!M.m[i] && !outside[i]) { outside[i] = 1; st[n++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (n) {
    const i = st[--n], x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  // largest 4-connected piece of what is not outside
  const lab = new Int32Array(w * h);
  let best = 0, bestN = 0, cur = 0;
  for (let s = 0; s < w * h; s++) {
    if (outside[s] || lab[s]) continue;
    cur++;
    let cnt = 0;
    n = 0;
    st[n++] = s;
    lab[s] = cur;
    while (n) {
      const i = st[--n], x = i % w;
      cnt++;
      const go = (j: number) => { if (!outside[j] && !lab[j]) { lab[j] = cur; st[n++] = j; } };
      if (x > 0) go(i - 1);
      if (x < w - 1) go(i + 1);
      if (i >= w) go(i - w);
      if (i < w * (h - 1)) go(i + w);
    }
    if (cnt > bestN) { bestN = cnt; best = cur; }
  }
  for (let i = 0; i < out.length; i++) out[i] = best && lab[i] === best ? 1 : 0;
  return { w, h, m: out };
}

export const maskCount = (M: Mask) => { let n = 0; for (let i = 0; i < M.m.length; i++) n += M.m[i]; return n; };

/**
 * The outline of a solid piece (see solidPiece), along the pixel edges, clockwise, as points at pixel corners.
 */
export function traceOutline(M: Mask): Pt2[] {
  const { w, h, m } = M, at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  // the first piece pixel (top row first): its top edge is on the outline
  let s = -1;
  for (let i = 0; i < m.length && s < 0; i++) if (m[i]) s = i;
  if (s < 0) return [];
  const sx = s % w, sy = Math.floor(s / w), out: Pt2[] = [];
  // walk along pixel corners with the piece on the right (y down): directions 0 right, 1 down, 2 left, 3 up
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // the pixels ahead-right and ahead-left of corner (x, y) going in direction d
  const right = (x: number, y: number, d: number) => (d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1));
  const left = (x: number, y: number, d: number) => (d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1));
  let x = sx, y = sy, d = 0;
  const max = 4 * (w + 1) * (h + 1);
  for (let k = 0; k < max; k++) {
    out.push([x, y]);
    x += DX[d];
    y += DY[d];
    if (x === sx && y === sy && d === 0) break;
    // turn: left if the pixel ahead-left is in (hug the piece across a diagonal touch), straight if ahead-right is, else right
    if (left(x, y, d)) d = (d + 3) % 4;
    else if (!right(x, y, d)) d = (d + 1) % 4;
    if (x === sx && y === sy && d === 0) break;
  }
  return dropStraight(out);
}

function dropStraight(p: Pt2[]): Pt2[] {
  const n = p.length, out: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b);
  }
  return out.length >= 3 ? out : p;
}

/** Fewer points along nearly the same closed outline (Douglas–Peucker, within eps pixels). */
export function simplify(p: Pt2[], eps: number): Pt2[] {
  const n = p.length;
  if (n < 8) return p;
  // split at the point farthest from the first
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) {
    const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2;
    if (d > fd) { fd = d; far = i; }
  }
  const run = (a: number, b: number, keep: Uint8Array) => {
    const st: [number, number][] = [[a, b]];
    while (st.length) {
      const [i, j] = st.pop()!;
      const A = p[i % n], B = p[j % n], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1;
      let best = -1, bd = eps;
      for (let k = i + 1; k < j; k++) {
        const P = p[k % n], d = Math.abs((P[0] - A[0]) * dy - (P[1] - A[1]) * dx) / l;
        if (d > bd) { bd = d; best = k; }
      }
      if (best >= 0) {
        keep[best % n] = 1;
        st.push([i, best], [best, j]);
      }
    }
  };
  const keep = new Uint8Array(n);
  keep[0] = keep[far] = 1;
  run(0, far, keep);
  run(far, n, keep);
  return p.filter((_, i) => keep[i]);
}

/** A mask's outline in source fractions, with at most ~`max` points. */
export function maskOutline(M: Mask, max = 400): Pt2[] {
  const raw = traceOutline(M);
  if (raw.length < 3) return [];
  let eps = 0.75, p = simplify(raw, eps);
  while (p.length > max && eps < 50) p = simplify(raw, (eps *= 1.5));
  return p.map(([x, y]): Pt2 => [x / M.w, y / M.h]);
}
