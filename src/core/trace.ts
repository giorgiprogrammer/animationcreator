import type { Pt2 } from './types';
import { simplify, type Mask } from './wand';

/*
 * Tracing a picture into flat-colour shapes (vector trace). The picture is brought down to a working
 * size, its colours are reduced to a few (k-means), specks are tidied away, and each colour becomes one
 * shape with holes. The shapes are stacked: each one also covers the area of the colours above it, so
 * neighbours overlap instead of touching and no hairline gaps show between them.
 */

export interface TraceOpts {
  /** how many colours (2–24) */
  colors: number;
  /** 0–100: the working size, how small a speck survives, how closely outlines follow the pixels */
  detail: number;
  /** round off the outlines (off: straight segments) */
  smooth: boolean;
  /** leave out the colour round the edges (paper, a plain backdrop) */
  dropBg: boolean;
}

export const TRACE_PRESETS: [string, string, TraceOpts][] = [
  ['Line art', 'A drawing on paper: the lines become shapes, the paper goes', { colors: 2, detail: 75, smooth: true, dropBg: true }],
  ['Logo', 'A few flat colours with crisp edges', { colors: 4, detail: 80, smooth: true, dropBg: false }],
  ['Cartoon', 'A cartoon look: a handful of flat colours', { colors: 8, detail: 50, smooth: true, dropBg: false }],
  ['Photo', 'Many colours and more detail (more shapes)', { colors: 16, detail: 70, smooth: true, dropBg: false }],
];

export interface TraceShape {
  color: string;
  /** outlines and holes, as fractions of the picture (0–1); holes wind the other way */
  rings: Pt2[][];
  /** pixels of this colour (at working size) */
  px: number;
}
export interface TraceResult {
  /** back to front */
  shapes: TraceShape[];
  points: number;
}

/** A small seeded random generator: the same picture and settings always trace the same. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/** The picture at working size: colours and which pixels show (at least half covered). */
function shrink(img: ImageData, shown: Mask | null, max: number) {
  const { width: sw, height: sh, data: d } = img;
  const s = Math.min(1, max / Math.max(sw, sh)), W = Math.max(1, Math.round(sw * s)), H = Math.max(1, Math.round(sh * s));
  const R = new Float32Array(W * H), G = new Float32Array(W * H), B = new Float32Array(W * H), op = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor((y * sh) / H), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * sh) / H));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor((x * sw) / W), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * sw) / W));
      let r = 0, g = 0, b = 0, a = 0, c = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = yy * sw + xx, al = shown && !shown.m[i] ? 0 : d[i * 4 + 3];
          r += d[i * 4] * al;
          g += d[i * 4 + 1] * al;
          b += d[i * 4 + 2] * al;
          a += al;
          c++;
        }
      const j = y * W + x;
      if (a / c >= 128) {
        op[j] = 1;
        R[j] = r / a;
        G[j] = g / a;
        B[j] = b / a;
      }
    }
  }
  return { W, H, R, G, B, op };
}

/**
 * Smoothing that keeps edges (a bilateral filter): each pixel becomes the average of the pixels round it
 * that look like it. Grain and noise go; the line between two colours stays sharp.
 */
function denoise(px: ReturnType<typeof shrink>, sigma: number) {
  const { W, H, R, G, B, op } = px, r = 2;
  const R2 = new Float32Array(W * H), G2 = new Float32Array(W * H), B2 = new Float32Array(W * H);
  // weight by colour difference (squared, in steps of 16), and by distance
  const lut = new Float32Array(4096);
  for (let i = 0; i < lut.length; i++) lut[i] = Math.exp(-(i * 16) / (2 * sigma * sigma));
  const sw: number[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) sw.push(Math.exp(-(dx * dx + dy * dy) / 4.5));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const j = y * W + x;
      if (!op[j]) continue;
      let sr = 0, sg = 0, sb = 0, s = 0, k = 0;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++, k++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const i = Y * W + X;
          if (!op[i]) continue;
          const dr = R[i] - R[j], dg = G[i] - G[j], db = B[i] - B[j];
          const w = sw[k] * lut[Math.min(4095, ((dr * dr + dg * dg + db * db) / 16) | 0)];
          sr += R[i] * w; sg += G[i] * w; sb += B[i] * w; s += w;
        }
      R2[j] = sr / s; G2[j] = sg / s; B2[j] = sb / s;
    }
  R.set(R2); G.set(G2); B.set(B2);
}

/** k-means colours (k-means++ start), each pixel labelled with its colour (255: does not show). */
function quantize(px: ReturnType<typeof shrink>, k: number): Uint8Array {
  const { W, H, R, G, B, op } = px, N = W * H, rnd = rng(7);
  const idx: number[] = [];
  for (let j = 0; j < N; j++) if (op[j]) idx.push(j);
  const lab = new Uint8Array(N).fill(255);
  if (!idx.length) return lab;
  const sample = idx.length <= 20000 ? idx : Array.from({ length: 20000 }, () => idx[Math.floor(rnd() * idx.length)]);
  const n = sample.length;
  // distance with the eye's weights: green counts most, blue least
  const dist = (j: number, r: number, g: number, b: number) => {
    const dr = R[j] - r, dg = G[j] - g, db = B[j] - b;
    return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
  };
  const cr: number[] = [], cg: number[] = [], cb: number[] = [];
  const first = sample[Math.floor(rnd() * n)];
  cr.push(R[first]); cg.push(G[first]); cb.push(B[first]);
  const D = new Float64Array(n).fill(Infinity);
  while (cr.length < k) {
    const c = cr.length - 1;
    let tot = 0;
    for (let i = 0; i < n; i++) {
      D[i] = Math.min(D[i], dist(sample[i], cr[c], cg[c], cb[c]));
      tot += D[i];
    }
    if (tot <= 0) break;
    let r = rnd() * tot, pick = n - 1;
    for (let i = 0; i < n; i++) if ((r -= D[i]) <= 0) { pick = i; break; }
    const j = sample[pick];
    cr.push(R[j]); cg.push(G[j]); cb.push(B[j]);
  }
  const K = cr.length, near = (j: number) => {
    let best = 0, bd = Infinity;
    for (let c = 0; c < K; c++) {
      const v = dist(j, cr[c], cg[c], cb[c]);
      if (v < bd) { bd = v; best = c; }
    }
    return best;
  };
  const sr = new Float64Array(K), sg = new Float64Array(K), sb = new Float64Array(K), cnt = new Float64Array(K);
  for (let it = 0; it < 12; it++) {
    sr.fill(0); sg.fill(0); sb.fill(0); cnt.fill(0);
    for (const j of sample) {
      const c = near(j);
      sr[c] += R[j]; sg[c] += G[j]; sb[c] += B[j]; cnt[c]++;
    }
    let moved = 0;
    for (let c = 0; c < K; c++) {
      if (!cnt[c]) continue;
      const r = sr[c] / cnt[c], g = sg[c] / cnt[c], b = sb[c] / cnt[c];
      moved = Math.max(moved, Math.abs(r - cr[c]) + Math.abs(g - cg[c]) + Math.abs(b - cb[c]));
      cr[c] = r; cg[c] = g; cb[c] = b;
    }
    if (moved < 0.5) break;
  }
  for (const j of idx) lab[j] = near(j);
  return lab;
}

/** Each pixel takes the colour most of its 3×3 neighbours have (5 of 9): ragged edges and lone dots go. */
function majority(lab: Uint8Array, W: number, H: number): Uint8Array {
  const out = lab.slice(), ls = new Uint8Array(9), cs = new Uint8Array(9);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const j = y * W + x;
      if (lab[j] === 255) continue;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const l = lab[Y * W + X];
          if (l === 255) continue;
          let f = 0;
          while (f < n && ls[f] !== l) f++;
          if (f === n) { ls[n] = l; cs[n++] = 0; }
          cs[f]++;
        }
      for (let f = 0; f < n; f++) if (cs[f] >= 5 && ls[f] !== lab[j]) out[j] = ls[f];
    }
  return out;
}

/** Specks: connected bits smaller than `min` pixels take the colour they touch most. */
function mergeSmall(lab: Uint8Array, W: number, H: number, min: number) {
  const N = W * H, seen = new Uint8Array(N), q = new Int32Array(N), touch = new Int32Array(256), touched: number[] = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || lab[s] === 255) continue;
    const l = lab[s];
    let qe = 0;
    q[qe++] = s;
    seen[s] = 1;
    for (let qi = 0; qi < qe; qi++) {
      const j = q[qi], x = j % W;
      const nb = [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W];
      for (const k of nb) {
        if (k < 0 || k >= N) continue;
        const m = lab[k];
        if (m === l) {
          if (!seen[k]) { seen[k] = 1; q[qe++] = k; }
        } else if (m !== 255 && qe < min) {
          if (!touch[m]) touched.push(m);
          touch[m]++;
        }
      }
    }
    if (qe < min && touched.length) {
      let best = touched[0];
      for (const m of touched) if (touch[m] > touch[best]) best = m;
      for (let i = 0; i < qe; i++) lab[q[i]] = best;
    }
    for (const m of touched) touch[m] = 0;
    touched.length = 0;
  }
}

/**
 * Every outline of a mask (pieces and holes) along the pixel edges, as the corners passed. The piece is
 * always on the right (y down): outlines go clockwise on screen, holes the other way round. Where two
 * pixels touch only at a corner the walk turns right, so they stay separate pieces.
 */
function outlines(m: Uint8Array, W: number, H: number): Int32Array[] {
  const VW = W + 1, V = VW * (H + 1), o1 = new Int8Array(V).fill(-1), o2 = new Int8Array(V).fill(-1);
  const add = (v: number, d: number) => { if (o1[v] < 0) o1[v] = d; else o2[v] = d; };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const j = y * W + x;
      if (!m[j]) continue;
      if (y === 0 || !m[j - W]) add(y * VW + x, 0);
      if (x === W - 1 || !m[j + 1]) add(y * VW + x + 1, 1);
      if (y === H - 1 || !m[j + W]) add((y + 1) * VW + x + 1, 2);
      if (x === 0 || !m[j - 1]) add((y + 1) * VW + x, 3);
    }
  const DV = [1, VW, -1, -VW];
  const take = (v: number, din: number): number => {
    let d = -1;
    if (din < 0) d = o1[v] >= 0 ? o1[v] : o2[v];
    else for (const want of [(din + 1) % 4, din, (din + 3) % 4]) if (o1[v] === want || o2[v] === want) { d = want; break; }
    if (d < 0) d = o1[v] >= 0 ? o1[v] : o2[v];
    if (o1[v] === d) o1[v] = -1;
    else o2[v] = -1;
    return d;
  };
  const out: Int32Array[] = [], buf: number[] = [];
  for (let v0 = 0; v0 < V; v0++) {
    while (o1[v0] >= 0 || o2[v0] >= 0) {
      buf.length = 0;
      let v = v0, d = take(v0, -1);
      for (let guard = 0; guard < 4 * V; guard++) {
        buf.push(v);
        v += DV[d];
        if (v === v0) break;
        if (o1[v] < 0 && o2[v] < 0) break;
        d = take(v, d);
      }
      out.push(Int32Array.from(buf));
    }
  }
  return out;
}

/** Corners cut off (Chaikin), each cut at most `r` long: curves get round, long straight sides stay straight. */
function soften(p: Pt2[], r: number, times: number): Pt2[] {
  for (let t = 0; t < times && p.length >= 3; t++, r /= 2) {
    const n = p.length, q: Pt2[] = [];
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, f = Math.min(0.25, r / L);
      q.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], [a[0] + (b[0] - a[0]) * (1 - f), a[1] + (b[1] - a[1]) * (1 - f)]);
    }
    p = q;
  }
  return p;
}

const ringArea = (p: Pt2[]) => {
  let a = 0;
  for (let i = 0, n = p.length; i < n; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % n];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
};

/** Trace a picture (its source pixels; `shown`: the part of them that shows) into flat-colour shapes. */
export function traceImage(img: ImageData, shown: Mask | null, o: TraceOpts): TraceResult {
  const detail = Math.max(0, Math.min(100, o.detail)) / 100;
  const px = shrink(img, shown, Math.round(200 + detail * 600)), { W, H } = px, N = W * H;
  denoise(px, 22);
  if (detail < 0.75) denoise(px, 22);
  let lab = quantize(px, Math.max(2, Math.min(24, Math.round(o.colors))));
  // tidy: ragged edges, then specks (smaller ones survive at more detail)
  lab = majority(lab, W, H);
  if (detail < 0.6) lab = majority(lab, W, H);
  const min = Math.max(3, Math.round(N * (0.00002 + (1 - detail) ** 2 * 0.0015)));
  mergeSmall(lab, W, H, min);
  mergeSmall(lab, W, H, min);
  // each colour: the average of its pixels
  const sr = new Float64Array(256), sg = new Float64Array(256), sb = new Float64Array(256), cnt = new Float64Array(256);
  for (let j = 0; j < N; j++) {
    const l = lab[j];
    if (l === 255) continue;
    sr[l] += px.R[j]; sg[l] += px.G[j]; sb[l] += px.B[j]; cnt[l]++;
  }
  // the backdrop: the colour that covers most of the outer edge
  if (o.dropBg) {
    const edge = new Float64Array(256);
    let all = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const j = y * W + x;
        if (lab[j] === 255) continue;
        const rim = x === 0 || y === 0 || x === W - 1 || y === H - 1 || lab[j - 1] === 255 || lab[j + 1] === 255 || lab[j - W] === 255 || lab[j + W] === 255;
        if (rim) { edge[lab[j]]++; all++; }
      }
    let bg = -1;
    for (let l = 0; l < 255; l++) if (edge[l] && (bg < 0 || edge[l] > edge[bg])) bg = l;
    if (bg >= 0 && edge[bg] >= all * 0.35) {
      for (let j = 0; j < N; j++) if (lab[j] === bg) lab[j] = 255;
      cnt[bg] = 0;
    }
  }
  // biggest at the back
  const order: number[] = [];
  for (let l = 0; l < 255; l++) if (cnt[l]) order.push(l);
  order.sort((a, b) => cnt[b] - cnt[a]);
  const rank = new Int16Array(256).fill(-1);
  order.forEach((l, i) => { rank[l] = i; });

  const eps = Math.max(0.6, 1.6 - detail);
  const minRing = Math.max(2, min * 0.5);
  const shapes: TraceShape[] = [];
  let points = 0;
  const m = new Uint8Array(N);
  for (let k = 0; k < order.length; k++) {
    for (let j = 0; j < N; j++) m[j] = lab[j] !== 255 && rank[lab[j]] >= k ? 1 : 0;
    const rings: Pt2[][] = [];
    for (const loop of outlines(m, W, H)) {
      const n = loop.length;
      if (n < 4) continue;
      const c: Pt2[] = Array.from(loop, (v) => [v % (W + 1), Math.floor(v / (W + 1))] as Pt2);
      if (Math.abs(ringArea(c)) < minRing) continue;
      // through the middles of the pixel edges: stairs become slopes
      let p: Pt2[] = c.map((a, i) => { const b = c[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; });
      p = simplify(p, eps);
      if (o.smooth) p = soften(p, 3, 2);
      if (p.length < 3) continue;
      rings.push(p.map(([x, y]): Pt2 => [x / W, y / H]));
      points += p.length;
    }
    if (!rings.length) continue;
    // the largest outline first: it is the shape's main outline
    rings.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)));
    const l = order[k];
    shapes.push({ color: hex(sr[l] / cnt[l], sg[l] / cnt[l], sb[l] / cnt[l]), rings, px: cnt[l] });
  }
  return { shapes, points };
}
