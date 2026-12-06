import type { AudioClip, Layer } from './types';

/*
 * Automatic lip sync: the loudness of each frame of a sound picks a mouth shape
 * (silence → closed, quiet → small, loud → wide open). It reads loudness, not
 * words, so it gives a believable "talking" mouth that the animator can refine.
 */

/** RMS loudness of each scene frame in [f0, f1) that the clip covers. */
export function frameLoudness(buf: AudioBuffer, c: AudioClip, f0: number, f1: number, fps: number) {
  const out = new Float32Array(Math.max(0, f1 - f0)), sr = buf.sampleRate;
  const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  for (let f = f0; f < f1; f++) {
    // source seconds under this frame
    const a = c.offset + (f / fps - c.start), b = a + 1 / fps;
    const i0 = Math.max(0, Math.floor(a * sr)), i1 = Math.min(buf.length, Math.floor(b * sr));
    let sum = 0;
    for (const d of chans) for (let i = i0; i < i1; i++) sum += d[i] * d[i];
    out[f - f0] = i1 > i0 ? Math.sqrt(sum / ((i1 - i0) * chans.length)) : 0;
  }
  return out;
}

export interface LipSyncOpts {
  /** below this share of the loud level a frame counts as silence (0–1) */
  gate: number;
  /** a shape stays at least this many frames (stops flicker) */
  hold: number;
}

/**
 * Shape index for each frame: 0 = silence, 1…levels-1 = louder and louder.
 * Loudness is measured against the sound's own loud parts, so quiet and loud recordings both work.
 */
export function shapeFrames(loud: Float32Array, levels: number, o: LipSyncOpts): number[] {
  const sorted = [...loud].filter((v) => v > 1e-4).sort((a, b) => a - b);
  const ref = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 1;
  const k = Math.max(1, levels - 1), gate = Math.min(0.95, Math.max(0, o.gate));
  const raw = [...loud].map((v) => {
    const l = v / ref;
    if (l < gate || levels < 2) return 0;
    return 1 + Math.min(k - 1, Math.floor(((l - gate) / (1 - gate)) * k));
  });
  // a new shape only after the current one was held long enough
  const out: number[] = [];
  let cur = raw[0] ?? 0, held = 0;
  for (const r of raw) {
    if (r !== cur && held >= Math.max(1, o.hold)) { cur = r; held = 0; }
    out.push(cur);
    held++;
  }
  return out;
}

/** Guess which parts of a mouth swap group are silence / quiet / medium / loud, from their names. */
export function guessShapes(kids: Layer[]): [string, string, string, string] {
  const find = (re: RegExp, not: string[] = []) => kids.find((k) => re.test(k.name) && !not.includes(k.id))?.id ?? '';
  const silent = find(/closed|close|rest|shut|mbp|^m$/i) || kids[kids.length - 1]?.id || '';
  const loud = find(/open|wide|ah|aa|^a$/i, [silent]) || kids.find((k) => k.id !== silent)?.id || '';
  const mid = find(/^oh|^o$|ee|^e$|mid|small/i, [silent, loud]);
  return [silent, '', mid, loud];
}
