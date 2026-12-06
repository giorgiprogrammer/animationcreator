import { assetsChanged, getAsset } from './assets';
import type { AudioClip, Doc } from './types';

/*
 * Sound playback with the Web Audio API. Clips are scheduled on the audio clock,
 * and while sound plays the editor takes its time from that clock, so pictures
 * stay in step with what is heard.
 */

type Ctor = typeof AudioContext;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** The shared AudioContext (created suspended; a click or key press starts it). */
export function audioCtx(): AudioContext | null {
  if (!ctx) {
    const C: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  return ctx;
}

export const decodeSound = (data: ArrayBuffer) => {
  const c = audioCtx();
  if (!c) return Promise.reject(new Error('this browser cannot play sound'));
  return c.decodeAudioData(data);
};

/** Browsers start sound only after a user gesture: resume on the first click / key, then call `onStart`. */
export function unlockAudio(onStart: () => void) {
  const go = () => {
    const c = audioCtx();
    if (!c) return done();
    if (c.state === 'running') { done(); return; }
    void c.resume().then(() => { done(); onStart(); }, () => {});
  };
  const done = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); };
  addEventListener('pointerdown', go, true);
  addEventListener('keydown', go, true);
}

export const audioRunning = () => ctx?.state === 'running';

export function setMuted(m: boolean) {
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.01);
}

/* ---------- decoded sounds and waveforms ---------- */

const bufs = new Map<string, AudioBuffer | null>();
const loading = new Set<string>();

/** The decoded sound for asset `id`, or null while it decodes (the editor is notified when it is ready). */
export function bufferFor(id: string): AudioBuffer | null {
  const b = bufs.get(id);
  if (b !== undefined) return b;
  if (!loading.has(id)) {
    const a = getAsset(id), c = audioCtx();
    if (a && c) {
      loading.add(id);
      fetch(a.src)
        .then((r) => r.arrayBuffer())
        .then((d) => c.decodeAudioData(d))
        .then((buf) => { bufs.set(id, buf); }, () => { bufs.set(id, null); })
        .finally(() => { loading.delete(id); assetsChanged(); });
    }
  }
  return null;
}

/** Resolves once every sound the scene uses is decoded (before recording video). */
export async function soundsReady(doc: Doc) {
  const ids = [...new Set(doc.audio.map((c) => c.asset))];
  for (let i = 0; i < 200 && ids.some((id) => getAsset(id) && bufferFor(id) === null && !bufs.has(id)); i++) {
    await new Promise((r) => setTimeout(r, 25));
  }
}

/** Length of the clip's source sound in seconds. */
export const sourceDur = (c: AudioClip) => bufs.get(c.asset)?.duration ?? getAsset(c.asset)?.dur ?? c.offset + c.dur;

/** Loudness per 1/PEAK_RATE s (0–1, scaled so the loudest moment is 1). */
export const PEAK_RATE = 200;
const peaks = new Map<string, Float32Array>();
export function peaksFor(id: string): Float32Array | null {
  let p = peaks.get(id);
  if (p) return p;
  const b = bufferFor(id);
  if (!b) return null;
  const n = Math.max(1, Math.ceil(b.duration * PEAK_RATE)), per = b.length / n;
  p = new Float32Array(n);
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      let m = p[i];
      const e = Math.min(d.length, Math.floor((i + 1) * per));
      for (let j = Math.floor(i * per); j < e; j++) {
        const v = d[j] < 0 ? -d[j] : d[j];
        if (v > m) m = v;
      }
      p[i] = m;
    }
  }
  let mx = 0;
  for (const v of p) if (v > mx) mx = v;
  if (mx > 0) for (let i = 0; i < n; i++) p[i] /= mx;
  peaks.set(id, p);
  return p;
}

/** Draw the clip's waveform for timeline seconds [t0, t1] into a w×h box. */
export function drawWave(x: CanvasRenderingContext2D, c: AudioClip, t0: number, t1: number, w: number, h: number) {
  const p = peaksFor(c.asset);
  if (!p || w <= 0) return false;
  const mid = h / 2, amp = (h / 2 - 2) * Math.min(1, 0.35 + 0.65 * c.volume), span = t1 - t0;
  x.beginPath();
  for (let px = 0; px < w; px++) {
    // source seconds covered by this pixel column
    const a = c.offset + (t0 - c.start) + (px / w) * span, b = c.offset + (t0 - c.start) + ((px + 1) / w) * span;
    let m = 0;
    for (let i = Math.floor(a * PEAK_RATE), e = Math.max(i + 1, Math.ceil(b * PEAK_RATE)); i < e && i < p.length; i++) if (i >= 0 && p[i] > m) m = p[i];
    const y = Math.max(0.5, m * amp);
    x.rect(px, mid - y, 1, y * 2);
  }
  x.fill();
  return true;
}

/* ---------- playback ---------- */

interface Voice { src: AudioBufferSourceNode; g: GainNode }

/** Schedule the scene's clips from timeline time `t` (heard from context time `when`) up to `end`. */
export function scheduleClips(c: BaseAudioContext, dest: AudioNode, doc: Doc, t: number, when: number, end = doc.duration): Voice[] {
  const out: Voice[] = [];
  for (const cl of doc.audio) {
    if (cl.muted || cl.volume <= 0) continue;
    const b = bufferFor(cl.asset);
    if (!b) continue;
    const s = Math.max(t, cl.start), e = Math.min(end, cl.start + cl.dur, cl.start - cl.offset + b.duration);
    if (e <= s + 1e-3) continue;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b;
    g.gain.value = cl.volume;
    src.connect(g).connect(dest);
    src.start(when + (s - t), cl.offset + (s - cl.start), e - s);
    out.push({ src, g });
  }
  return out;
}

const stopVoices = (vs: Voice[]) => {
  for (const v of vs) {
    try { v.src.stop(); } catch { /* not started */ }
    v.src.disconnect();
    v.g.disconnect();
  }
};

let voices: Voice[] = [];
let clock: { c0: number; t0: number } | null = null;

export function stopAudio() {
  stopVoices(voices);
  voices = [];
  clock = null;
}

/** Play the scene's sound from timeline time `t`. Returns false when sound cannot run (no clips, not started yet). */
export function playAudio(doc: Doc, t: number) {
  stopAudio();
  stopVoices(snippet);
  snippet = [];
  const c = audioCtx();
  if (!c || !master || c.state !== 'running' || !doc.audio.length) return false;
  const when = c.currentTime + 0.03;
  voices = scheduleClips(c, master, doc, t, when);
  clock = { c0: when, t0: t };
  return true;
}

/** Timeline time of what is being heard now, or null when sound is not driving playback. */
export function audioTime(): number | null {
  if (!clock || !ctx || ctx.state !== 'running') return null;
  const lat = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
  return clock.t0 + Math.max(0, ctx.currentTime - lat - clock.c0);
}

/** Changes that need the scheduled sound redone while playing. */
export const audioSig = (doc: Doc) => doc.duration + '|' + doc.audio.map((c) => `${c.asset}:${c.start}:${c.offset}:${c.dur}:${c.volume}:${+c.muted}:${+!!bufs.get(c.asset)}`).join(',');

/** A short burst of sound at `t` while scrubbing or stepping frames (to find words for lip sync). */
let snippet: Voice[] = [];
export function scrubAudio(doc: Doc, t: number, len: number) {
  stopVoices(snippet);
  snippet = [];
  const c = audioCtx();
  if (!c || !master || c.state !== 'running' || !doc.audio.length) return;
  const g = c.createGain(), now = c.currentTime;
  g.gain.setValueAtTime(1, now + len * 0.7);
  g.gain.linearRampToValueAtTime(0, now + len);
  g.connect(master);
  snippet = scheduleClips(c, g, doc, t, now, Math.min(doc.duration, t + len));
  const vs = snippet;
  setTimeout(() => { g.disconnect(); if (snippet === vs) snippet = []; }, len * 1000 + 100);
}

/** For video export: the scene's sound as a MediaStream track, started with `start()` at timeline 0. */
export function soundTrack(doc: Doc) {
  const c = audioCtx();
  if (!c || !doc.audio.some((cl) => !cl.muted && bufferFor(cl.asset))) return null;
  const dest = c.createMediaStreamDestination();
  let vs: Voice[] = [];
  return {
    track: dest.stream.getAudioTracks()[0],
    /** schedule the sound; returns the context time that timeline 0 is heard at */
    start: async () => {
      if (c.state !== 'running') await c.resume().catch(() => {});
      const when = c.currentTime + 0.05;
      vs = scheduleClips(c, dest, doc, 0, when);
      return { c, when };
    },
    stop: () => { stopVoices(vs); dest.disconnect(); },
  };
}
