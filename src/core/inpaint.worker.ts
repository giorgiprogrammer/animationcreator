import { inpaint } from './inpaint';

/** Fills a hole off the main thread (see inpaint.ts). */
self.onmessage = (e: MessageEvent<{ rgba: Uint8ClampedArray; w: number; h: number; hole: Uint8Array }>) => {
  const { rgba, w, h, hole } = e.data;
  let last = 0;
  const out = inpaint(rgba, w, h, hole, (f) => {
    if (f - last >= 0.04) {
      last = f;
      (self as unknown as Worker).postMessage({ progress: f });
    }
  });
  (self as unknown as Worker).postMessage({ out }, [out.buffer]);
};
