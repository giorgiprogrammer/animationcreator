/*
 * Filling a hole in a picture with what is around it (exemplar-based inpainting, after Wexler et al.
 * and PatchMatch by Barnes et al.): every small square of the hole is matched with the most similar
 * square of the picture outside it, and the hole takes the blend of those squares. Done from a small
 * copy of the picture up to full size, so big shapes continue first and the texture comes last.
 * Colours are premultiplied by alpha, so a hole next to empty background fills with empty background.
 */

const R = 3; // patches are (2R + 1)²

interface Level {
  w: number;
  h: number;
  /** RGBA, premultiplied, 0–255 */
  px: Float32Array;
  /** 1 = to fill */
  hole: Uint8Array;
}

function down(L: Level): Level {
  const w = Math.max(1, L.w >> 1), h = Math.max(1, L.h >> 1), px = new Float32Array(w * h * 4), hole = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let n = 0, any = 0;
      const acc = [0, 0, 0, 0];
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const X = Math.min(L.w - 1, 2 * x + dx), Y = Math.min(L.h - 1, 2 * y + dy), i = Y * L.w + X;
          if (L.hole[i]) { any = 1; continue; }
          for (let c = 0; c < 4; c++) acc[c] += L.px[i * 4 + c];
          n++;
        }
      const o = y * w + x;
      hole[o] = any;
      if (n) for (let c = 0; c < 4; c++) px[o * 4 + c] = acc[c] / n;
    }
  return { w, h, px, hole };
}

/** Rough first guess at the smallest size: the hole grows in from its edge (averages of known neighbours). */
function diffuse(L: Level) {
  const { w, h, px } = L, known = new Uint8Array(w * h);
  let left = 0;
  for (let i = 0; i < known.length; i++) { known[i] = L.hole[i] ? 0 : 1; left += 1 - known[i]; }
  for (let pass = 0; left > 0 && pass < w + h; pass++) {
    const add: number[] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (known[i]) continue;
        let n = 0;
        const acc = [0, 0, 0, 0];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const X = x + dx, Y = y + dy;
            if (X < 0 || Y < 0 || X >= w || Y >= h || !known[Y * w + X]) continue;
            const j = (Y * w + X) * 4;
            for (let c = 0; c < 4; c++) acc[c] += px[j + c];
            n++;
          }
        if (n) {
          for (let c = 0; c < 4; c++) px[i * 4 + c] = acc[c] / n;
          add.push(i);
        }
      }
    if (!add.length) break;
    for (const i of add) known[i] = 1;
    left -= add.length;
  }
}

/** Squares wholly outside the hole and inside the picture: where patches may be copied from. */
function sources(L: Level): Uint8Array {
  const { w, h, hole } = L, ok = new Uint8Array(w * h);
  // hole pixels counted per column window, then per square
  const col = new Int32Array(w * h);
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = 0; y < h; y++) {
      s += hole[y * w + x];
      if (y - (2 * R + 1) >= 0) s -= hole[(y - 2 * R - 1) * w + x];
      if (y >= 2 * R) col[(y - R) * w + x] = s;
    }
  }
  for (let y = R; y < h - R; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) {
      s += col[y * w + x];
      if (x - (2 * R + 1) >= 0) s -= col[y * w + x - 2 * R - 1];
      if (x >= 2 * R && s === 0) ok[y * w + x - R] = 1;
    }
  }
  return ok;
}

/** Squares that touch the hole (their centres): the ones that get a match. */
function targets(L: Level): Int32Array {
  const { w, h, hole } = L, near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!hole[y * w + x]) continue;
      for (let dy = -R; dy <= R; dy++) {
        const Y = y + dy;
        if (Y < 0 || Y >= h) continue;
        for (let dx = -R; dx <= R; dx++) {
          const X = x + dx;
          if (X >= 0 && X < w) near[Y * w + X] = 1;
        }
      }
    }
  const out: number[] = [];
  for (let i = 0; i < near.length; i++) if (near[i]) out.push(i);
  return Int32Array.from(out);
}

function dist(L: Level, p: number, q: number, cut: number) {
  const { w, h, px } = L, px0 = p % w, py0 = (p / w) | 0, qx0 = q % w, qy0 = (q / w) | 0;
  let d = 0;
  for (let dy = -R; dy <= R; dy++) {
    const py = py0 + dy;
    if (py < 0 || py >= h) continue;
    const qy = qy0 + dy;
    for (let dx = -R; dx <= R; dx++) {
      const px1 = px0 + dx;
      if (px1 < 0 || px1 >= w) continue;
      const a = (py * w + px1) * 4, b = (qy * w + qx0 + dx) * 4;
      const e0 = px[a] - px[b], e1 = px[a + 1] - px[b + 1], e2 = px[a + 2] - px[b + 2], e3 = px[a + 3] - px[b + 3];
      d += e0 * e0 + e1 * e1 + e2 * e2 + e3 * e3;
    }
    if (d >= cut) return d;
  }
  return d;
}

let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

/** Improve the matches (PatchMatch: neighbours' matches, then random tries ever closer). */
function patchMatch(L: Level, T: Int32Array, nnf: Int32Array, nd: Float64Array, ok: Uint8Array, srcList: Int32Array, iters: number) {
  const { w, h } = L, idx = new Int32Array(w * h).fill(-1);
  for (let k = 0; k < T.length; k++) idx[T[k]] = k;
  const tryQ = (k: number, p: number, q: number) => {
    if (q < 0 || q >= w * h || !ok[q]) return;
    const d = dist(L, p, q, nd[k]);
    if (d < nd[k]) { nd[k] = d; nnf[k] = q; }
  };
  for (let it = 0; it < iters; it++) {
    const fwd = it % 2 === 0, s = fwd ? 1 : -1;
    for (let n = 0; n < T.length; n++) {
      const k = fwd ? n : T.length - 1 - n, p = T[k], x = p % w;
      // propagation: the match of the neighbour, shifted by one
      const nx = p - s, ny = p - s * w;
      if (x - s >= 0 && x - s < w && idx[nx] >= 0) {
        const q = nnf[idx[nx]] + s, qx = q % w;
        if (Math.abs(qx - (nnf[idx[nx]] % w)) === 1) tryQ(k, p, q);
      }
      if (ny >= 0 && ny < w * h && idx[ny] >= 0) tryQ(k, p, nnf[idx[ny]] + s * w);
      // random search around the current match
      let rad = Math.max(w, h);
      const q0 = nnf[k], qx = q0 % w, qy = (q0 / w) | 0;
      while (rad >= 1) {
        const X = Math.round(qx + (rnd() * 2 - 1) * rad), Y = Math.round(qy + (rnd() * 2 - 1) * rad);
        if (X >= 0 && Y >= 0 && X < w && Y < h) tryQ(k, p, Y * w + X);
        rad >>= 1;
      }
      // now and then a wholly random source (gets out of a poor neighbourhood)
      if (rnd() < 0.05) tryQ(k, p, srcList[(rnd() * srcList.length) | 0]);
    }
  }
}

/** Hole pixels become the weighted blend of the matched squares covering them. */
function vote(L: Level, T: Int32Array, nnf: Int32Array, nd: Float64Array) {
  const { w, h, px, hole } = L, acc = new Float64Array(w * h * 5);
  const sorted = Float64Array.from(nd).sort(), sig = Math.max(1, sorted[Math.floor(sorted.length * 0.75)] || 1);
  for (let k = 0; k < T.length; k++) {
    const p = T[k], q = nnf[k], wt = Math.exp(-nd[k] / (2 * sig)) + 1e-6, px0 = p % w, py0 = (p / w) | 0, qx0 = q % w, qy0 = (q / w) | 0;
    for (let dy = -R; dy <= R; dy++) {
      const y = py0 + dy;
      if (y < 0 || y >= h) continue;
      for (let dx = -R; dx <= R; dx++) {
        const x = px0 + dx;
        if (x < 0 || x >= w) continue;
        const i = y * w + x;
        if (!hole[i]) continue;
        const j = ((qy0 + dy) * w + qx0 + dx) * 4;
        acc[i * 5] += wt * px[j];
        acc[i * 5 + 1] += wt * px[j + 1];
        acc[i * 5 + 2] += wt * px[j + 2];
        acc[i * 5 + 3] += wt * px[j + 3];
        acc[i * 5 + 4] += wt;
      }
    }
  }
  for (let i = 0; i < w * h; i++) {
    const s = acc[i * 5 + 4];
    if (!hole[i] || !s) continue;
    for (let c = 0; c < 4; c++) px[i * 4 + c] = acc[i * 5 + c] / s;
  }
}

/**
 * Fill the pixels of `hole` (1 = fill) in a w × h RGBA picture. Returns the new pixels (straight alpha).
 * `progress` gets 0 … 1.
 */
export function inpaint(rgba: Uint8ClampedArray, w: number, h: number, hole: Uint8Array, progress?: (f: number) => void): Uint8ClampedArray {
  seed = 12345;
  const px = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3] / 255;
    px[i * 4] = rgba[i * 4] * a;
    px[i * 4 + 1] = rgba[i * 4 + 1] * a;
    px[i * 4 + 2] = rgba[i * 4 + 2] * a;
    px[i * 4 + 3] = rgba[i * 4 + 3];
  }
  // pyramid down until the hole is a few pixels across (or the picture gets small)
  const levels: Level[] = [{ w, h, px, hole: Uint8Array.from(hole) }];
  let extent = 0;
  {
    // the hole's thickness: how far its deepest pixel is from the edge (rough, by peeling)
    let cur = Uint8Array.from(hole), any = true;
    while (any && extent < 4096) {
      any = false;
      const nx = new Uint8Array(cur.length);
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (cur[i] && cur[i - 1] && cur[i + 1] && cur[i - w] && cur[i + w]) { nx[i] = 1; any = true; }
        }
      cur = nx;
      extent++;
    }
  }
  while (levels.length < 10) {
    const L = levels[levels.length - 1];
    if (Math.min(L.w, L.h) < 4 * (2 * R + 1) || extent >> (levels.length - 1) <= 3) break;
    levels.push(down(L));
  }
  const top = levels.length - 1;
  diffuse(levels[top]);
  let nnf: Int32Array | null = null, prevT: Int32Array | null = null, prevW = 0;
  const work = levels.map((L, i) => (L.w * L.h) / (i + 1));
  const total = work.reduce((a, b) => a + b, 0);
  let done = 0;
  for (let li = top; li >= 0; li--) {
    const L = levels[li], ok = sources(L), T = targets(L);
    const srcs: number[] = [];
    for (let i = 0; i < ok.length; i++) if (ok[i]) srcs.push(i);
    if (!srcs.length || !T.length) continue;
    const srcList = Int32Array.from(srcs);
    // first guess at each match: from the smaller size, else random
    const next = new Int32Array(T.length), nd = new Float64Array(T.length);
    const prevIdx = new Map<number, number>();
    if (nnf && prevT) for (let k = 0; k < prevT.length; k++) prevIdx.set(prevT[k], nnf[k]);
    for (let k = 0; k < T.length; k++) {
      const p = T[k], x = p % L.w, y = (p / L.w) | 0;
      let q = -1;
      const pq = prevIdx.get((y >> 1) * prevW + (x >> 1));
      if (pq !== undefined) {
        const X = Math.min(L.w - 1, 2 * (pq % prevW) + (x & 1)), Y = Math.min(L.h - 1, 2 * ((pq / prevW) | 0) + (y & 1));
        if (ok[Y * L.w + X]) q = Y * L.w + X;
      }
      if (q < 0) q = srcList[(rnd() * srcList.length) | 0];
      next[k] = q;
    }
    if (li < top) {
      // fill the new size's hole from the guesses before matching
      for (let k = 0; k < T.length; k++) nd[k] = 0;
      vote(L, T, next, nd);
    }
    for (let k = 0; k < T.length; k++) nd[k] = dist(L, T[k], next[k], Infinity);
    const em = li === 0 ? 3 : li === top ? 6 : 4, pm = li === 0 ? 2 : 4;
    for (let e = 0; e < em; e++) {
      patchMatch(L, T, next, nd, ok, srcList, pm);
      vote(L, T, next, nd);
      for (let k = 0; k < T.length; k++) nd[k] = dist(L, T[k], next[k], Infinity);
      progress?.((done + (work[li] * (e + 1)) / em) / total);
    }
    done += work[li];
    nnf = next;
    prevT = T;
    prevW = L.w;
  }
  const out = new Uint8ClampedArray(rgba);
  const F = levels[0].px;
  for (let i = 0; i < w * h; i++) {
    if (!hole[i]) continue;
    const a = F[i * 4 + 3];
    out[i * 4 + 3] = a;
    if (a > 0.5) {
      out[i * 4] = (F[i * 4] * 255) / a;
      out[i * 4 + 1] = (F[i * 4 + 1] * 255) / a;
      out[i * 4 + 2] = (F[i * 4 + 2] * 255) / a;
    }
  }
  return out;
}
