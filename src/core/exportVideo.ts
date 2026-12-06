import { bufferFor, scheduleClips, soundsReady } from './audio';
import { GifWriter } from './gif';
import { muxMp4, type Mp4Sample, type Mp4Track } from './mp4';
import type { Movie } from './program';

/*
 * Video files made frame by frame (faster than real time, every frame exact):
 * MP4 with WebCodecs (H.264 + AAC or Opus), and animated GIF.
 */

export const canMp4 = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

/** Output size at `scale`; H.264 wants even sides. */
export function outSize(m: Movie, scale: number, even: boolean) {
  const r = (v: number) => (even ? Math.max(2, Math.round((v * scale) / 2) * 2) : Math.max(1, Math.round(v * scale)));
  return { w: r(m.width), h: r(m.height) };
}

const tick = () => new Promise<void>((res) => setTimeout(res, 0));

function draw(m: Movie, c: CanvasRenderingContext2D, t: number) {
  c.setTransform(c.canvas.width / m.width, 0, 0, c.canvas.height / m.height, 0, 0);
  m.render(c, t);
}

/** The movie's sound mixed down to one stereo buffer, or null when it has none. */
export async function movieAudio(m: Movie, rate = 48000): Promise<AudioBuffer | null> {
  await soundsReady(m.sound);
  if (!m.sound.audio.some((c) => !c.muted && c.volume > 0 && bufferFor(c.asset))) return null;
  if (typeof OfflineAudioContext === 'undefined') return null;
  const oc = new OfflineAudioContext(2, Math.max(1, Math.ceil(m.duration * rate)), rate);
  scheduleClips(oc, oc.destination, m.sound, 0, 0, m.duration);
  return oc.startRendering();
}

const H264 = ['avc1.640028', 'avc1.640033', 'avc1.4d0028', 'avc1.4d0033', 'avc1.42e01f', 'avc1.42e028'];

async function videoConfig(w: number, h: number, fps: number, bitrate: number) {
  for (const codec of H264) {
    const cfg: VideoEncoderConfig = { codec, width: w, height: h, bitrate, framerate: fps, avc: { format: 'avc' } };
    const s = await VideoEncoder.isConfigSupported(cfg).catch(() => null);
    if (s?.supported) return cfg;
  }
  return null;
}

async function audioConfig(ch: number, rate: number) {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const [codec, kind] of [['mp4a.40.2', 'aac'], ['opus', 'opus']] as const) {
    const cfg: AudioEncoderConfig = { codec, sampleRate: rate, numberOfChannels: ch, bitrate: 192000 };
    const s = await AudioEncoder.isConfigSupported(cfg).catch(() => null);
    if (s?.supported) return { cfg, kind };
  }
  return null;
}

const bytesOf = (c: EncodedVideoChunk | EncodedAudioChunk) => {
  const b = new Uint8Array(c.byteLength);
  c.copyTo(b);
  return b;
};
const descOf = (d: AllowSharedBufferSource | undefined) =>
  d ? (ArrayBuffer.isView(d) ? new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)) : new Uint8Array(d.slice(0))) : undefined;

export interface Mp4Result {
  blob: Blob;
  /** the sound was left out: the browser cannot encode it */
  soundSkipped: boolean;
}

/**
 * Encode `m` to MP4 at `scale`, drawing every frame on `canvas` (resized to the output).
 * `quality` 1 = standard, higher = more bits. Null when aborted.
 */
export async function exportMp4(m: Movie, canvas: HTMLCanvasElement, scale: number, quality: number, onProgress: (p: number) => void, signal: AbortSignal): Promise<Mp4Result | null> {
  const { w, h } = outSize(m, scale, true), fps = m.fps, n = Math.max(1, Math.round(m.duration * fps));
  const bitrate = Math.round(Math.min(40e6, Math.max(1e6, w * h * fps * 0.11 * quality)));
  const vcfg = await videoConfig(w, h, fps, bitrate);
  if (!vcfg) throw new Error('H.264 encoding is not available in this browser');
  await m.ready();

  // sound first (it is quick): mixed offline, then encoded
  let soundSkipped = false, audio: Mp4Track | null = null;
  const buf = await movieAudio(m);
  if (buf) {
    const ac = await audioConfig(buf.numberOfChannels, buf.sampleRate);
    if (!ac) soundSkipped = true;
    else {
      const samples: Mp4Sample[] = [];
      let config: Uint8Array | undefined, err: unknown = null;
      const ae = new AudioEncoder({
        output: (c, meta) => {
          if (!config && meta?.decoderConfig?.description) config = descOf(meta.decoderConfig.description);
          samples.push({ data: bytesOf(c), time: c.timestamp, dur: c.duration ?? 0, key: true });
        },
        error: (e) => { err = e; },
      });
      ae.configure(ac.cfg);
      const step = 4800, chs = buf.numberOfChannels, rate = buf.sampleRate;
      for (let s = 0; s < buf.length; s += step) {
        const k = Math.min(step, buf.length - s), data = new Float32Array(k * chs);
        for (let c = 0; c < chs; c++) data.set(buf.getChannelData(c).subarray(s, s + k), c * k);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: k, numberOfChannels: chs, timestamp: Math.round((s / rate) * 1e6), data });
        ae.encode(ad);
        ad.close();
      }
      await ae.flush();
      ae.close();
      if (err) throw err;
      audio = { kind: 'audio', codec: ac.kind, scale: rate, samples, config, channels: chs, rate };
    }
  }
  if (signal.aborted) return null;

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const vs: Mp4Sample[] = [];
  let vconf: Uint8Array | undefined, verr: unknown = null;
  const ve = new VideoEncoder({
    output: (c, meta) => {
      if (!vconf && meta?.decoderConfig?.description) vconf = descOf(meta.decoderConfig.description);
      vs.push({ data: bytesOf(c), time: c.timestamp, dur: c.duration ?? Math.round(1e6 / fps), key: c.type === 'key' });
    },
    error: (e) => { verr = e; },
  });
  ve.configure(vcfg);
  const gop = Math.max(1, Math.round(fps * 2));
  try {
    for (let i = 0; i < n; i++) {
      if (signal.aborted || verr) break;
      draw(m, ctx, i / fps);
      const f = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      ve.encode(f, { keyFrame: i % gop === 0 });
      f.close();
      onProgress((i + 1) / n);
      // let the encoder keep up, and the page breathe
      while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
      if (i % 2 === 0) await tick();
    }
    if (!signal.aborted && !verr) await ve.flush();
  } finally {
    if (ve.state !== 'closed') ve.close();
  }
  if (verr) throw verr;
  if (signal.aborted) return null;
  const video: Mp4Track = { kind: 'video', codec: 'avc', scale: fps % 1 === 0 && 90000 % fps === 0 ? 90000 : Math.round(fps * 1000), samples: vs, config: vconf, width: w, height: h };
  return { blob: muxMp4(audio ? [video, audio] : [video]), soundSkipped };
}

export interface GifSettings {
  scale: number;
  fps: number;
  loop: boolean;
  dither: boolean;
}

/** Encode `m` as an animated GIF (no sound), drawing each frame on `canvas`. Null when aborted. */
export async function exportGif(m: Movie, canvas: HTMLCanvasElement, o: GifSettings, onProgress: (p: number) => void, signal: AbortSignal): Promise<Blob | null> {
  const { w, h } = outSize(m, o.scale, false), fps = Math.min(50, o.fps), n = Math.max(1, Math.round(m.duration * fps));
  await m.ready();
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const gif = new GifWriter(w, h, { loop: o.loop, dither: o.dither });
  for (let i = 0; i < n; i++) {
    if (signal.aborted) return null;
    draw(m, ctx, i / fps);
    // GIF counts in hundredths of a second: spread the rounding so the total stays right
    const delay = Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps);
    gif.add(ctx.getImageData(0, 0, w, h).data, delay);
    onProgress((i + 1) / n);
    await tick();
  }
  return gif.finish();
}
