/*
 * Animated GIF writer. Each frame gets its own palette of up to 256 colours (median cut);
 * after the first, a frame stores only the rectangle that changed, and unchanged pixels
 * in it are transparent, which keeps cartoons small.
 */

export interface GifOptions {
  /** loop forever (else plays once) */
  loop: boolean;
  /** Floyd–Steinberg dithering: smoother gradients, larger files */
  dither: boolean;
}

interface Frame {
  bytes: Uint8Array;
  /** where the delay (centiseconds, little-endian) sits in `bytes` */
  delayAt: number;
  delay: number;
}

const BITS = 5, SH = 8 - BITS, BINS = 1 << (BITS * 3);
const key = (r: number, g: number, b: number) => ((r >> SH) << (BITS * 2)) | ((g >> SH) << BITS) | (b >> SH);

export class GifWriter {
  private frames: Frame[] = [];
  private prev: Uint32Array | null = null;
  // reused work buffers
  private hist = new Uint32Array(BINS);
  private sums = new Float64Array(BINS * 3);
  private cache = new Int16Array(BINS);
  private w: number;
  private h: number;
  private o: GifOptions;

  constructor(w: number, h: number, o: GifOptions) {
    this.w = w;
    this.h = h;
    this.o = o;
  }

  /** Add an RGBA frame shown for `delay` centiseconds. */
  add(rgba: Uint8ClampedArray, delay: number) {
    const { w, h } = this, px = new Uint32Array(rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + w * h * 4)), prev = this.prev;
    // the rectangle that changed since the last frame
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
    if (prev) {
      x0 = w; y0 = h; x1 = -1; y1 = -1;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          if (px[row + x] !== prev[row + x]) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            y1 = y;
          }
        }
      }
      if (x1 < 0) {
        // nothing moved: the last frame simply stays longer
        const f = this.frames[this.frames.length - 1];
        if (f.delay + delay <= 0xffff) {
          f.delay += delay;
          return;
        }
        x0 = x1 = y0 = y1 = 0;
      }
    }
    const rw = x1 - x0 + 1, rh = y1 - y0 + 1, trans = !!prev;
    const same = (i: number) => trans && px[i] === prev![i];

    // palette from the changed pixels
    const hist = this.hist, sums = this.sums;
    hist.fill(0);
    sums.fill(0);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        if (same(i)) continue;
        const v = px[i], r = v & 255, g = (v >>> 8) & 255, b = (v >>> 16) & 255, k = key(r, g, b);
        hist[k]++;
        sums[k * 3] += r;
        sums[k * 3 + 1] += g;
        sums[k * 3 + 2] += b;
      }
    const pal = medianCut(hist, sums, trans ? 255 : 256);
    const n = pal.length / 3, ti = trans ? n : -1;
    const bits = Math.max(1, Math.ceil(Math.log2(Math.max(2, n + (trans ? 1 : 0)))));
    const size = 1 << bits;

    // indices (with optional error diffusion)
    const idx = new Uint8Array(rw * rh), cache = this.cache;
    cache.fill(-1);
    const nearest = (r: number, g: number, b: number) => {
      const k = key(r, g, b);
      let c = cache[k];
      if (c < 0) {
        let best = 0, bd = Infinity;
        for (let j = 0; j < n; j++) {
          const dr = pal[j * 3] - r, dg = pal[j * 3 + 1] - g, db = pal[j * 3 + 2] - b;
          const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
          if (d < bd) { bd = d; best = j; }
        }
        cache[k] = c = best;
      }
      return c;
    };
    if (this.o.dither) {
      const err = new Float32Array((rw + 2) * 2 * 3);
      for (let y = 0; y < rh; y++) {
        const cur = (y & 1) * (rw + 2) * 3, nxt = ((y + 1) & 1) * (rw + 2) * 3;
        err.fill(0, nxt, nxt + (rw + 2) * 3);
        for (let x = 0; x < rw; x++) {
          const i = (y + y0) * w + x + x0;
          if (same(i)) { idx[y * rw + x] = ti; continue; }
          const v = px[i], e = cur + (x + 1) * 3;
          const r = clamp8((v & 255) + err[e]), g = clamp8(((v >>> 8) & 255) + err[e + 1]), b = clamp8(((v >>> 16) & 255) + err[e + 2]);
          const c = nearest(r, g, b);
          idx[y * rw + x] = c;
          const er = r - pal[c * 3], eg = g - pal[c * 3 + 1], eb = b - pal[c * 3 + 2];
          spread(err, e + 3, er, eg, eb, 7 / 16);
          spread(err, nxt + x * 3, er, eg, eb, 3 / 16);
          spread(err, nxt + (x + 1) * 3, er, eg, eb, 5 / 16);
          spread(err, nxt + (x + 2) * 3, er, eg, eb, 1 / 16);
        }
      }
    } else {
      for (let y = 0; y < rh; y++)
        for (let x = 0; x < rw; x++) {
          const i = (y + y0) * w + x + x0;
          if (same(i)) { idx[y * rw + x] = ti; continue; }
          const v = px[i];
          idx[y * rw + x] = nearest(v & 255, (v >>> 8) & 255, (v >>> 16) & 255);
        }
    }

    const out = new Bytes();
    // graphic control: keep the frame under the next one (disposal 1), maybe transparent
    out.push(0x21, 0xf9, 4, (1 << 2) | (trans ? 1 : 0));
    const delayAt = out.n;
    out.push(0, 0, trans ? ti : 0, 0);
    // image descriptor with its own colour table
    out.push(0x2c);
    out.u16(x0); out.u16(y0); out.u16(rw); out.u16(rh);
    out.push(0x80 | (bits - 1));
    for (let j = 0; j < size; j++) out.push(pal[j * 3] ?? 0, pal[j * 3 + 1] ?? 0, pal[j * 3 + 2] ?? 0);
    lzwEncode(out, idx, Math.max(2, bits));
    this.frames.push({ bytes: out.done(), delayAt, delay });
    this.prev = px;
  }

  /** The finished file. */
  finish(): Blob {
    const head = new Bytes();
    head.push(...[...'GIF89a'].map((c) => c.charCodeAt(0)));
    head.u16(this.w); head.u16(this.h);
    head.push(0x70, 0, 0);
    if (this.o.loop) {
      head.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1);
      head.u16(0);
      head.push(0);
    }
    for (const f of this.frames) {
      f.bytes[f.delayAt] = f.delay & 255;
      f.bytes[f.delayAt + 1] = (f.delay >> 8) & 255;
    }
    return new Blob([head.done(), ...this.frames.map((f) => f.bytes), new Uint8Array([0x3b])] as BlobPart[], { type: 'image/gif' });
  }
}

const clamp8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const spread = (e: Float32Array, at: number, r: number, g: number, b: number, k: number) => {
  e[at] += r * k;
  e[at + 1] += g * k;
  e[at + 2] += b * k;
};

/** Growable byte buffer. */
class Bytes {
  buf = new Uint8Array(1 << 16);
  n = 0;
  push(...v: number[]) {
    if (this.n + v.length > this.buf.length) this.grow(v.length);
    for (const x of v) this.buf[this.n++] = x;
  }
  byte(v: number) {
    if (this.n >= this.buf.length) this.grow(1);
    this.buf[this.n++] = v;
  }
  u16(v: number) { this.push(v & 255, (v >> 8) & 255); }
  private grow(k: number) {
    const b = new Uint8Array(Math.max(this.buf.length * 2, this.n + k));
    b.set(this.buf.subarray(0, this.n));
    this.buf = b;
  }
  done() { return this.buf.slice(0, this.n); }
}

/**
 * Median cut over the 15-bit colour histogram: split the box with the most pixels × widest range
 * at its weighted median until there are `max` boxes; each colour is its box's average.
 * Few distinct colours (flat cartoons) come out exactly.
 */
function medianCut(hist: Uint32Array, sums: Float64Array, max: number): number[] {
  const used: number[] = [];
  for (let k = 0; k < BINS; k++) if (hist[k]) used.push(k);
  const ch = (k: number, c: number) => (k >> (BITS * (2 - c))) & ((1 << BITS) - 1);
  interface Box { ks: number[]; n: number; c: number; range: number }
  const mk = (ks: number[]): Box => {
    let n = 0, best = 0, range = 0;
    const lo = [99, 99, 99], hi = [-1, -1, -1];
    for (const k of ks) {
      n += hist[k];
      for (let c = 0; c < 3; c++) {
        const v = ch(k, c);
        if (v < lo[c]) lo[c] = v;
        if (v > hi[c]) hi[c] = v;
      }
    }
    for (let c = 0; c < 3; c++) if (hi[c] - lo[c] > range) { range = hi[c] - lo[c]; best = c; }
    return { ks, n, c: best, range };
  };
  const boxes: Box[] = used.length ? [mk(used)] : [];
  while (boxes.length < max) {
    let bi = -1, score = 0;
    boxes.forEach((b, i) => {
      const s = b.range > 0 ? b.n * b.range : 0;
      if (s > score) { score = s; bi = i; }
    });
    if (bi < 0) break;
    const b = boxes[bi];
    b.ks.sort((p, q) => ch(p, b.c) - ch(q, b.c));
    let acc = 0, cut = 1;
    for (let i = 0; i < b.ks.length - 1; i++) {
      acc += hist[b.ks[i]];
      cut = i + 1;
      if (acc >= b.n / 2) break;
    }
    boxes.splice(bi, 1, mk(b.ks.slice(0, cut)), mk(b.ks.slice(cut)));
  }
  const pal: number[] = [];
  for (const b of boxes) {
    let r = 0, g = 0, bl = 0;
    for (const k of b.ks) {
      r += sums[k * 3];
      g += sums[k * 3 + 1];
      bl += sums[k * 3 + 2];
    }
    pal.push(Math.round(r / b.n), Math.round(g / b.n), Math.round(bl / b.n));
  }
  if (!pal.length) pal.push(0, 0, 0);
  return pal;
}

// table[prefix * 256 + char] = (generation << 12) | code; a new generation empties it, so the
// counter only ever grows (shared by every frame and file; cleared for real when it would overflow)
let table: Int32Array | null = null, gen = 0;

/** GIF LZW with variable-width codes, packed into 255-byte sub-blocks. */
function lzwEncode(out: Bytes, idx: Uint8Array, minBits: number) {
  table ??= new Int32Array(4096 * 256);
  const T = table;
  out.byte(minBits);
  const clear = 1 << minBits, eoi = clear + 1;
  let size = minBits + 1, next = eoi + 1;
  const blk = new Uint8Array(255);
  let bn = 0, acc = 0, nb = 0;
  const emit = (code: number) => {
    acc |= code << nb;
    nb += size;
    while (nb >= 8) {
      blk[bn++] = acc & 255;
      acc >>>= 8;
      nb -= 8;
      if (bn === 255) flush();
    }
  };
  const flush = () => {
    if (!bn) return;
    out.byte(bn);
    for (let i = 0; i < bn; i++) out.byte(blk[i]);
    bn = 0;
  };
  const reset = () => {
    if (++gen >= 1 << 19) {
      T.fill(0);
      gen = 1;
    }
    size = minBits + 1;
    next = eoi + 1;
  };
  reset();
  emit(clear);
  if (!idx.length) {
    emit(eoi);
  } else {
    let cur = idx[0];
    for (let i = 1; i < idx.length; i++) {
      const c = idx[i], slot = cur * 256 + c, v = T[slot];
      if (v >>> 12 === gen) {
        cur = v & 4095;
        continue;
      }
      emit(cur);
      if (next < 4096) {
        T[slot] = (gen << 12) | next;
        if (next === 1 << size && size < 12) size++;
        next++;
        // codes are written one wider once `next` passes the current width
      } else {
        emit(clear);
        reset();
      }
      cur = c;
    }
    emit(cur);
    emit(eoi);
  }
  if (nb > 0) {
    blk[bn++] = acc & 255;
    if (bn === 255) flush();
  }
  flush();
  out.byte(0);
}
