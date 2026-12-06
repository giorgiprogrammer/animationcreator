import { imagesReady } from './assets';
import { renderScene } from './render';
import type { Doc, Project, Transition } from './types';
import { clamp } from './util';

/*
 * The movie: scenes one after another. A dissolve overlaps two scenes (the movie
 * gets shorter by its length); a fade goes through black (half out, half in).
 */

export const transOf = (d: Doc): Transition => d.transition ?? { type: 'cut', dur: 0.5 };

export interface Seg {
  i: number;
  doc: Doc;
  /** movie time the scene starts / ends at */
  start: number;
  end: number;
  /** dissolve: seconds shared with the scene before */
  ov: number;
  /** fade through black: seconds of fade-in at the start / fade-out at the end */
  fadeIn: number;
  fadeOut: number;
}

export function segments(p: Project): Seg[] {
  const out: Seg[] = [];
  let s = 0;
  p.scenes.forEach((d, i) => {
    const tr = transOf(d), prev = out[i - 1];
    let ov = 0, fadeIn = 0;
    if (prev && tr.type === 'dissolve') ov = Math.min(tr.dur, prev.end - prev.start, d.duration);
    if (prev && tr.type === 'fade') {
      fadeIn = Math.min(tr.dur / 2, d.duration / 2);
      prev.fadeOut = Math.min(tr.dur / 2, (prev.end - prev.start) / 2);
    }
    s -= ov;
    out.push({ i, doc: d, start: s, end: s + d.duration, ov, fadeIn, fadeOut: 0 });
    s += d.duration;
  });
  return out;
}

export const movieLength = (segs: Seg[]) => (segs.length ? segs[segs.length - 1].end : 0);

/** The scene playing at movie time `T` (the incoming one during a dissolve). */
export function segAt(segs: Seg[], T: number) {
  let k = segs.length - 1;
  while (k > 0 && segs[k].start > T + 1e-9) k--;
  return k;
}

let off: HTMLCanvasElement | null = null;

/** Draw movie frame `T` in output coordinates. */
export function renderMovie(c: CanvasRenderingContext2D, segs: Seg[], T: number) {
  if (!segs.length) return;
  const k = segAt(segs, T), B = segs[k], W = B.doc.width, H = B.doc.height, tb = clamp(T - B.start, 0, B.doc.duration);
  if (k > 0 && B.ov > 0 && T < B.start + B.ov) {
    // dissolve: the outgoing scene keeps playing under the incoming one
    const A = segs[k - 1];
    renderScene(c, A.doc, clamp(T - A.start, 0, A.doc.duration));
    off ??= document.createElement('canvas');
    if (off.width !== W || off.height !== H) { off.width = W; off.height = H; }
    const o = off.getContext('2d')!;
    o.setTransform(1, 0, 0, 1, 0, 0);
    renderScene(o, B.doc, tb);
    c.save();
    c.globalAlpha = clamp((T - B.start) / B.ov, 0, 1);
    c.drawImage(off, 0, 0, W, H);
    c.restore();
  } else renderScene(c, B.doc, tb);
  let black = 0;
  if (B.fadeIn > 0 && tb < B.fadeIn) black = 1 - tb / B.fadeIn;
  if (B.fadeOut > 0 && tb > B.doc.duration - B.fadeOut) black = Math.max(black, (tb - (B.doc.duration - B.fadeOut)) / B.fadeOut);
  if (black > 0) {
    c.save();
    c.globalAlpha = clamp(black, 0, 1);
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    c.restore();
  }
}

/** Every scene's sound placed on the movie timeline (a clip stops where its scene ends). */
export function movieSound(p: Project, segs: Seg[]): Doc {
  const audio = segs.flatMap((s) =>
    s.doc.audio
      .filter((c) => c.start < s.doc.duration - 0.01)
      .map((c) => ({ ...c, id: s.i + ':' + c.id, start: s.start + c.start, dur: Math.min(c.dur, s.doc.duration - c.start) })),
  );
  return { ...p.scenes[0], name: p.name, layers: [], audio, duration: movieLength(segs), transition: undefined };
}

/** Something that can be recorded to video: one scene or the whole movie. */
export interface Movie {
  width: number;
  height: number;
  fps: number;
  duration: number;
  render: (c: CanvasRenderingContext2D, t: number) => void;
  /** a document whose clips are the sound to record */
  sound: Doc;
  /** wait for the pictures it shows */
  ready: () => Promise<void>;
}

export const sceneMovie = (doc: Doc): Movie => ({
  width: doc.width, height: doc.height, fps: doc.fps, duration: doc.duration,
  render: (c, t) => renderScene(c, doc, t), sound: doc, ready: () => imagesReady(doc),
});

export function projectMovie(p: Project): Movie {
  const segs = segments(p), d0 = p.scenes[0];
  return {
    width: d0.width, height: d0.height, fps: d0.fps, duration: movieLength(segs),
    render: (c, t) => renderMovie(c, segs, t), sound: movieSound(p, segs),
    ready: async () => { for (const d of p.scenes) await imagesReady(d); },
  };
}
