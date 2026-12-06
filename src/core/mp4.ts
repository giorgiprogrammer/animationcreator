/*
 * A small MP4 writer for WebCodecs output: one H.264 video track and an optional
 * AAC or Opus audio track, the index ('moov') first so the file plays while it loads.
 */

export interface Mp4Sample {
  data: Uint8Array;
  /** microseconds */
  time: number;
  dur: number;
  key: boolean;
}

export interface Mp4Track {
  kind: 'video' | 'audio';
  /** units per second of the track's times */
  scale: number;
  samples: Mp4Sample[];
  /** avcC for H.264, AudioSpecificConfig for AAC, OpusHead (or nothing) for Opus */
  config?: Uint8Array;
  codec: 'avc' | 'aac' | 'opus';
  width?: number;
  height?: number;
  channels?: number;
  rate?: number;
}

const enc = new TextEncoder();
type Part = Uint8Array | number[];

const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const str = (s: string) => [...enc.encode(s)];
const zeros = (n: number) => new Array<number>(n).fill(0);

function cat(parts: Part[]): Uint8Array<ArrayBuffer> {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const box = (type: string, ...parts: Part[]) => {
  const body = cat(parts);
  return cat([u32(body.length + 8), str(type), body]);
};
const full = (type: string, version: number, flags: number, ...parts: Part[]) =>
  box(type, [version, (flags >>> 16) & 255, (flags >>> 8) & 255, flags & 255], ...parts);

const MATRIX = [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

/** MPEG-4 descriptor: tag, length, body. */
const desc = (tag: number, body: Part[]) => {
  const b = cat(body);
  return cat([[tag, 0x80, 0x80, 0x80, b.length & 127], b]);
};

function sampleEntry(t: Mp4Track): Uint8Array {
  if (t.kind === 'video')
    return box('avc1',
      zeros(6), u16(1), zeros(16), u16(t.width!), u16(t.height!), u32(0x480000), u32(0x480000), u32(0), u16(1),
      zeros(32), u16(0x18), u16(0xffff),
      box('avcC', t.config ?? []),
    );
  const ch = t.channels ?? 2, rate = t.rate ?? 48000;
  const head = [...zeros(6), ...u16(1), ...zeros(8), ...u16(ch), ...u16(16), ...zeros(4), ...u32(rate * 65536 >>> 0)];
  if (t.codec === 'aac')
    return box('mp4a', head, full('esds', 0, 0, desc(3, [
      u16(1), [0],
      desc(4, [[0x40, 0x15], [0, 0, 0], u32(0), u32(0), desc(5, [t.config ?? []])]),
      desc(6, [[2]]),
    ])));
  // Opus: dOps is the OpusHead (little-endian) rewritten big-endian
  const c = t.config, dv = c && c.length >= 19 ? new DataView(c.buffer, c.byteOffset, c.byteLength) : null;
  const pre = dv ? dv.getUint16(10, true) : 312, inRate = dv ? dv.getUint32(12, true) : rate;
  return box('Opus', head, box('dOps', [0, ch], u16(pre), u32(inRate), u16(0), [0]));
}

/** Run-length table of sample durations. */
function stts(durs: number[]) {
  const runs: [number, number][] = [];
  for (const d of durs) {
    const r = runs[runs.length - 1];
    if (r && r[1] === d) r[0]++;
    else runs.push([1, d]);
  }
  return full('stts', 0, 0, u32(runs.length), ...runs.flatMap(([n, d]) => [u32(n), u32(d)]));
}

function trak(t: Mp4Track, id: number, offsets: number[], movieMs: number) {
  const ticks = (us: number) => Math.round((us * t.scale) / 1e6);
  // durations from the start times, so rounding never drifts
  const durs = t.samples.map((s, i) => {
    const next = t.samples[i + 1];
    return Math.max(1, ticks(next ? next.time : s.time + s.dur) - ticks(s.time));
  });
  const dur = durs.reduce((a, b) => a + b, 0), video = t.kind === 'video';
  const stbl = box('stbl',
    full('stsd', 0, 0, u32(1), sampleEntry(t)),
    stts(durs),
    ...(video ? [full('stss', 0, 0, u32(t.samples.filter((s) => s.key).length), ...t.samples.flatMap((s, i) => (s.key ? [u32(i + 1)] : [])))] : []),
    full('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)),
    full('stsz', 0, 0, u32(0), u32(t.samples.length), ...t.samples.map((s) => u32(s.data.length))),
    full('stco', 0, 0, u32(offsets.length), ...offsets.map(u32)),
  );
  return box('trak',
    full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(movieMs), zeros(8), u16(0), u16(0), u16(video ? 0 : 0x100), u16(0),
      MATRIX, u32(video ? t.width! * 65536 : 0), u32(video ? t.height! * 65536 : 0)),
    box('mdia',
      full('mdhd', 0, 0, u32(0), u32(0), u32(t.scale), u32(dur), u16(0x55c4), u16(0)),
      full('hdlr', 0, 0, u32(0), str(video ? 'vide' : 'soun'), zeros(12), str(video ? 'VideoHandler' : 'SoundHandler'), [0]),
      box('minf',
        video ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4)),
        box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
        stbl,
      ),
    ),
  );
}

/** The finished file. Samples are interleaved by time in one 'mdat' after the index. */
export function muxMp4(tracks: Mp4Track[]): Blob {
  tracks = tracks.filter((t) => t.samples.length);
  const order = tracks
    .flatMap((t, ti) => t.samples.map((s, si) => ({ ti, si, time: s.time })))
    .sort((a, b) => a.time - b.time || a.ti - b.ti);
  const end = Math.max(0, ...tracks.map((t) => {
    const l = t.samples[t.samples.length - 1];
    return l.time + l.dur;
  }));
  const movieMs = Math.round(end / 1000);
  const ftyp = box('ftyp', str('isom'), u32(0x200), str('isom'), str('iso2'), str('avc1'), str('mp41'));
  const moov = (base: number) => {
    const offs = tracks.map(() => [] as number[]);
    let o = base;
    for (const { ti, si } of order) {
      offs[ti][si] = o;
      o += tracks[ti].samples[si].data.length;
    }
    return box('moov',
      full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(movieMs), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1)),
      ...tracks.map((t, i) => trak(t, i + 1, offs[i], movieMs)),
    );
  };
  // the index size does not depend on the offsets (fixed 32-bit entries): measure, then build for real
  const size = moov(0).length, data = order.reduce((n, { ti, si }) => n + tracks[ti].samples[si].data.length, 0);
  const parts: BlobPart[] = [ftyp, moov(ftyp.length + size + 8), new Uint8Array(u32(data + 8)), enc.encode('mdat')];
  for (const { ti, si } of order) parts.push(tracks[ti].samples[si].data as Uint8Array<ArrayBuffer>);
  return new Blob(parts, { type: 'video/mp4' });
}
