import { getAsset, hashId, putAsset } from './assets';
import { inpaint } from './inpaint';
import type { Asset, Cut } from './types';
import { cutsMask, growMask, pixelsOf } from './wand';

/*
 * Filling spots of a picture from what is around them (content-aware fill): the holes left by cut-out
 * parts, or something to remove. The result is a new picture; the layers that showed the old one keep it.
 */

function run(rgba: Uint8ClampedArray, w: number, h: number, hole: Uint8Array, progress?: (f: number) => void): Promise<Uint8ClampedArray> {
  let wk: Worker;
  try {
    wk = new Worker(new URL('./inpaint.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return Promise.resolve(inpaint(rgba, w, h, hole, progress));
  }
  return new Promise((res) => {
    wk.onmessage = (e: MessageEvent<{ progress?: number; out?: Uint8ClampedArray }>) => {
      if (e.data.out) {
        wk.terminate();
        res(e.data.out);
      } else if (e.data.progress !== undefined) progress?.(e.data.progress);
    };
    wk.onerror = () => {
      wk.terminate();
      res(inpaint(rgba, w, h, hole, progress));
    };
    wk.postMessage({ rgba, w, h, hole });
  });
}

/**
 * A copy of picture `asset` with the inside of `cuts` (source fractions, grown by `grow` pixels so no
 * fringe of the old edge stays) filled from around it. Null when the picture is not loaded or nothing is inside.
 */
export async function fillRegion(asset: string, cuts: Cut[], progress?: (f: number) => void, grow = 3): Promise<Asset | null> {
  const img = pixelsOf(asset), a = getAsset(asset);
  if (!img || !a) return null;
  const W = img.width, H = img.height, M = growMask(cutsMask(cuts, W, H), grow);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (M.m[y * W + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  // work on the hole and a margin around it (where the fill is taken from)
  const mg = Math.round(Math.max(48, 0.75 * Math.max(x1 - x0, y1 - y0)));
  const X0 = Math.max(0, x0 - mg), Y0 = Math.max(0, y0 - mg), X1 = Math.min(W, x1 + 1 + mg), Y1 = Math.min(H, y1 + 1 + mg), w = X1 - X0, h = Y1 - Y0;
  const sub = new Uint8ClampedArray(w * h * 4), hole = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    sub.set(img.data.subarray(((Y0 + y) * W + X0) * 4, ((Y0 + y) * W + X1) * 4), y * w * 4);
    hole.set(M.m.subarray((Y0 + y) * W + X0, (Y0 + y) * W + X1), y * w);
  }
  const out = await run(sub, w, h, hole, progress);
  const full = new ImageData(new Uint8ClampedArray(img.data), W, H);
  for (let y = 0; y < h; y++) full.data.set(out.subarray(y * w * 4, (y + 1) * w * 4), ((Y0 + y) * W + X0) * 4);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  cv.getContext('2d')!.putImageData(full, 0, 0);
  // lossless: only the filled spot changes, the rest of the picture stays exactly as it was
  const src = cv.toDataURL('image/png');
  const b: Asset = { id: await hashId(src), name: `${a.name.replace(/ filled$/, '')} filled`.slice(0, 60), src, w: a.w, h: a.h };
  putAsset(b);
  return b;
}
