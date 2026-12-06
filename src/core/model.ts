import { isEase } from './easing';
import { PLAY_MODES } from './symbolLib';
import { cleanWarp } from './warp';
import { PROPS } from './props';
import { orderLayers } from './scene';
import type { Cut, SkinBone, Project, SymbolDef, Transition, TransitionType, Bz, Doc, Ease, Fps, Keyframe, Layer, LayerProps, LayerType, PropValue, Pt2 } from './types';
import { clamp, isHex, num, uid } from './util';

export const TYPES: LayerType[] = ['rect', 'ellipse', 'star', 'text', 'path', 'image', 'group', 'camera', 'symbol'];
export const TYPE_NAME: Record<LayerType, string> = { rect: 'Rectangle', ellipse: 'Ellipse', star: 'Star', text: 'Text', path: 'Path', image: 'Image', group: 'Group', camera: 'Camera', symbol: 'Symbol' };
export const PALETTE = ['#5b8cff', '#ff6b6b', '#f2c14e', '#3ddc97', '#b06bff', '#ff9f5b', '#4fd1e8'];
export const FPS_OPTIONS: Fps[] = [24, 30, 60];
export const TRANSITIONS: TransitionType[] = ['cut', 'fade', 'dissolve'];
export const TRANSITION_NAME: Record<TransitionType, string> = { cut: 'Cut', fade: 'Fade through black', dissolve: 'Dissolve' };

/** A movie with one scene. */
export const projectOf = (d: Doc, name = d.name): Project => ({ kind: 'motion-studio-project', version: 1, name: String(name).slice(0, 80), scenes: [d], symbols: [], palette: [] });

/** Scenes share the first scene's size and frame rate (and cameras keep the artboard's shape). */
export function syncScenes(p: Project) {
  const s0 = p.scenes[0];
  for (const d of [...p.scenes, ...p.symbols]) {
    d.width = s0.width;
    d.height = s0.height;
    d.fps = s0.fps;
    for (const L of d.layers) if (L.type === 'camera') { L.props.w = d.width; L.props.h = d.height; }
  }
  return p;
}

/** Validate a saved movie; a file with a single scene (older saves) becomes a one-scene movie. */
/** A saved palette, checked: hex colours, each once, at most 48. */
const paletteOf = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter(isHex).map((c) => c.toLowerCase()))].slice(0, 48) : [];

export function normalizeProject(input: unknown): Project {
  const d = input as Record<string, unknown> | null;
  if (d && typeof d === 'object' && Array.isArray(d.scenes)) {
    const scenes: Doc[] = [];
    for (const s of d.scenes) {
      try { scenes.push(normalize(s)); } catch { /* skip a broken scene */ }
    }
    if (!scenes.length) throw new Error('This movie has no readable scenes.');
    const symbols: SymbolDef[] = [], ids = new Set<string>();
    for (const s of Array.isArray(d.symbols) ? (d.symbols as Record<string, unknown>[]) : []) {
      try {
        const id = String(s?.id || '');
        if (!id || ids.has(id)) continue;
        ids.add(id);
        // a symbol may be shorter than a scene (a blink, a wing flap): down to one frame
        const S = normalize(s), D = clamp(+(s.duration as number) || 1, 1 / 60, 120);
        symbols.push({ ...S, duration: num(D, 4), id, ox: num(+(s.ox as number) || 0, 2), oy: num(+(s.oy as number) || 0, 2) });
      } catch { /* skip a broken symbol */ }
    }
    return syncScenes({ kind: 'motion-studio-project', version: 1, name: String(d.name || scenes[0].name).slice(0, 80), scenes, symbols, palette: paletteOf(d.palette) });
  }
  return projectOf(normalize(input));
}

export function baseProps(type: LayerType): LayerProps {
  const b: LayerProps = {
    x: 480, y: 270, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, ax: 0, ay: 0,
    fill: '#5b8cff', stroke: '#ffffff', strokeWidth: 0, w: 120, h: 120,
    radius: 0, points: 5, inner: 0.45,
    text: 'Text', fontSize: 48, fontWeight: 700, fontFamily: 'Inter',
    pts: [], closed: false, smooth: false, subs: [], bucket: false,
    asset: '', flipX: false, flipY: false, swapMode: false, swap: '', cropX: 0, cropY: 0, cropW: 1, cropH: 1,
    blur: 0, brightness: 1, contrast: 1, saturate: 1, hue: 0, shake: 0, shakeSpeed: 8, orient: false,
    symbol: '', play: 'loop', start: 0, offset: 0, speed: 1, pin: false, limit: false, rmin: -90, rmax: 90, clips: [], holes: [], meshC: 0, meshR: 0, warp: '', skin: [], skinBlend: 4, skinReach: 0.75, skinW: [], boneX: 0, boneY: 0,
  };
  if (type === 'rect') b.radius = 12;
  if (type === 'star') b.fill = '#f2c14e';
  if (type === 'text') b.fill = '#ffffff';
  if (type === 'path') Object.assign(b, { fill: '#ff6b8b', stroke: '#ff6b8b', strokeWidth: 4 });
  if (type === 'image') Object.assign(b, { fill: '#ffffff', stroke: '#ffffff' });
  if (type === 'camera') Object.assign(b, { fill: '#f2a33a', w: 960, h: 540 });
  return b;
}

export function nextName(doc: Doc | null, type: LayerType) {
  const base = TYPE_NAME[type], names = new Set(doc ? doc.layers.map((l) => l.name) : []);
  let n = 1;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export const mkLayer = (type: LayerType, props: Partial<LayerProps>, name: string): Layer => ({
  id: uid(), name, type, visible: true, locked: false, props: { ...baseProps(type), ...props }, tracks: {},
});

export const K = (t: number, v: PropValue, ease: Ease = 'easeInOut', bz?: Bz): Keyframe => {
  const k: Keyframe = { id: uid(), t, v, ease };
  if (bz) k.bz = bz;
  return k;
};

export function demoDoc(): Doc {
  const backOut: Bz = [0.34, 1.56, 0.64, 1];
  const title = mkLayer('text', { x: 480, y: 92, text: 'Motion Studio', fontSize: 56, fontWeight: 800 }, 'Title');
  title.tracks.y = [K(0, 136, 'bezier', backOut), K(0.9, 92, 'linear')];
  title.tracks.opacity = [K(0, 0, 'easeOut'), K(0.7, 1, 'linear'), K(3.4, 1, 'easeIn'), K(4, 0, 'linear')];

  const wavePts: Pt2[] = [];
  for (let i = 0; i <= 8; i++) wavePts.push([-150 + i * 37.5, Math.round(Math.sin((i * Math.PI) / 2) * 14)]);
  const wave = mkLayer('path', { x: 480, y: 158, pts: wavePts, smooth: true, stroke: '#ff6b8b', fill: '#ff6b8b', strokeWidth: 5 }, 'Wave');
  wave.tracks.scaleX = [K(0, 0, 'bezier', [0.16, 1, 0.3, 1]), K(1.1, 1, 'linear'), K(3.4, 1, 'easeIn'), K(4, 0, 'linear')];

  const ball = mkLayer('ellipse', { x: 320, y: 250, w: 84, h: 84, fill: '#ff6b6b' }, 'Ball');
  const shadow = mkLayer('ellipse', { x: 320, y: 474, w: 92, h: 12, fill: '#000000', opacity: 0.35 }, 'Shadow');
  ball.tracks.x = [K(0, 320), K(2, 640), K(4, 320, 'linear')];
  shadow.tracks.x = [K(0, 320), K(2, 640), K(4, 320, 'linear')];
  const by: Keyframe[] = [], bsx: Keyframe[] = [], bsy: Keyframe[] = [], ssx: Keyframe[] = [], sop: Keyframe[] = [];
  for (let i = 0; i < 4; i++) {
    const f = i + 0.5;
    by.push(K(i, 250, 'easeIn'), K(f, 438, 'easeOut'));
    bsx.push(K(f - 0.1, 1, 'easeIn'), K(f, 1.28, 'easeOut'), K(f + 0.1, 1, 'easeInOut'));
    bsy.push(K(f - 0.1, 1, 'easeIn'), K(f, 0.72, 'easeOut'), K(f + 0.1, 1, 'easeInOut'));
    ssx.push(K(i, 0.55, 'easeIn'), K(f, 1.05, 'easeOut'));
    sop.push(K(i, 0.14, 'easeIn'), K(f, 0.42, 'easeOut'));
  }
  by.push(K(4, 250, 'linear'));
  ssx.push(K(4, 0.55, 'linear'));
  sop.push(K(4, 0.14, 'linear'));
  Object.assign(ball.tracks, { y: by, scaleX: bsx, scaleY: bsy });
  Object.assign(shadow.tracks, { scaleX: ssx, opacity: sop });

  const star = mkLayer('star', { x: 792, y: 330, w: 140, h: 140, fill: '#f2c14e' }, 'Star');
  star.tracks.rotation = [0, 1, 2, 3, 4].map((t) => K(t, t * 72, 'bezier', backOut));

  const sq = mkLayer('rect', { x: 168, y: 330, w: 110, h: 110, radius: 22, fill: '#5b8cff' }, 'Square');
  sq.tracks.rotation = [K(0, 0), K(2, 180), K(4, 360, 'linear')];
  sq.tracks.fill = [K(0, '#5b8cff'), K(2, '#b06bff'), K(4, '#5b8cff', 'linear')];

  const floor = mkLayer('rect', { x: 480, y: 483, w: 760, h: 6, radius: 3, fill: '#262b36' }, 'Floor');

  return {
    version: 1, name: 'Bouncing intro', width: 960, height: 540, background: '#11141a',
    duration: 4, fps: 30, loop: true, layers: [title, wave, ball, shadow, star, sq, floor], audio: [],
  };
}

export const blankDoc = (): Doc => ({
  version: 1, name: 'Untitled scene', width: 960, height: 540, background: '#11141a', duration: 4, fps: 30, loop: true, layers: [], audio: [],
});

/** Picture outlines read from a file: closed shapes of 3+ points, within reason. */
function skinOf(v: unknown): SkinBone[] {
  if (!Array.isArray(v)) return [];
  const out: SkinBone[] = [];
  const pt = (q: unknown): Pt2 | null => (Array.isArray(q) && isFinite(+q[0]) && isFinite(+q[1]) ? [+q[0], +q[1]] : null);
  for (const b of v.slice(0, 32) as { id?: unknown; a?: unknown; b?: unknown; k?: unknown }[]) {
    const a = pt(b?.a), e = pt(b?.b), k = Array.isArray(b?.k) ? (b.k as unknown[]).map(Number) : [];
    if (typeof b?.id !== 'string' || !a || !e || k.length !== 6 || !k.every(isFinite)) continue;
    out.push({ id: b.id, a, b: e, k: k as SkinBone['k'] });
  }
  return out;
}

function cutsOf(v: unknown): Cut[] {
  if (!Array.isArray(v)) return [];
  const out: Cut[] = [];
  for (const c of v.slice(0, 64) as { p?: unknown; s?: unknown }[]) {
    if (!c || !Array.isArray(c.p)) continue;
    const p = (c.p as unknown[]).slice(0, 4000).filter((q): q is number[] => Array.isArray(q) && q.length >= 2 && isFinite(+q[0]) && isFinite(+q[1]))
      .map((q): Pt2 => [clamp(+q[0], -4, 5), clamp(+q[1], -4, 5)]);
    if (p.length >= 3) out.push({ p, s: !!c.s });
  }
  return out;
}

/** Validate and repair anything that claims to be a scene (imported JSON, localStorage). */
export function normalize(input: unknown): Doc {
  const d = input as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || !Array.isArray(d.layers)) throw new Error('This file is not a Motion Studio scene.');
  const fps = +(d.fps as number);
  const o: Doc = {
    version: 1,
    name: String(d.name || 'Imported scene').slice(0, 80),
    width: Math.round(clamp(+(d.width as number) || 960, 16, 4096)),
    height: Math.round(clamp(+(d.height as number) || 540, 16, 4096)),
    background: isHex(d.background) ? d.background : '#11141a',
    duration: clamp(+(d.duration as number) || 4, 0.5, 120),
    fps: (FPS_OPTIONS as number[]).includes(fps) ? (fps as Fps) : 30,
    loop: d.loop !== false,
    layers: [],
    audio: [],
  };
  const seen = new Set<string>(), idMap = new Map<string, string>();
  const fresh = (id: unknown) => {
    let s = String(id || '');
    if (!s || seen.has(s)) s = uid();
    seen.add(s);
    return s;
  };
  const parents = new Map<Layer, string>();
  for (const raw of d.layers as Record<string, unknown>[]) {
    if (!raw || !TYPES.includes(raw.type as LayerType)) continue;
    const type = raw.type as LayerType;
    const base = baseProps(type);
    const props = { ...base } as LayerProps;
    const src = (raw.props || {}) as Record<string, unknown>;
    for (const key of Object.keys(base) as (keyof LayerProps)[]) {
      const v = src[key];
      if (v === undefined) continue;
      const bv = base[key];
      const out = props as unknown as Record<string, unknown>;
      if (typeof bv === 'number') out[key] = isFinite(+(v as number)) ? +(v as number) : bv;
      else if (typeof bv === 'boolean') out[key] = !!v;
      else if (key === 'pts')
        out.pts = Array.isArray(v) ? v.filter((p) => Array.isArray(p) && p.length >= 2).map((p) => [+p[0] || 0, +p[1] || 0]) : [];
      else if (key === 'subs')
        out.subs = Array.isArray(v)
          ? v.filter((r) => Array.isArray(r)).slice(0, 500).map((r: unknown[]) => r.filter((p) => Array.isArray(p) && p.length >= 2).map((p) => [+(p as number[])[0] || 0, +(p as number[])[1] || 0] as Pt2)).filter((r) => r.length >= 3)
          : [];
      else if (key === 'fill' || key === 'stroke') out[key] = isHex(v) ? v.toLowerCase() : bv;
      else if (key === 'clips' || key === 'holes') out[key] = cutsOf(v);
      else if (key === 'warp') out.warp = cleanWarp(v);
      else if (key === 'skin') out.skin = skinOf(v);
      else if (key === 'skinW') out.skinW = Array.isArray(v) && v.length <= 17 * 17 * 33 && v.every((x) => isFinite(+x)) ? v.map((x) => clamp(+x, 0, 1)) : [];
      else out[key] = String(v);
    }
    if (!PLAY_MODES.includes(props.play)) props.play = 'loop';
    props.speed = clamp(props.speed, 0, 8);
    props.start = Math.max(0, props.start);
    props.offset = Math.max(0, props.offset);
    props.rmin = clamp(props.rmin, -3600, 3600);
    props.rmax = clamp(props.rmax, -3600, 3600);
    props.meshC = Math.round(clamp(props.meshC, 0, 16));
    props.meshR = Math.round(clamp(props.meshR, 0, 16));
    props.skinBlend = clamp(props.skinBlend, 1, 12);
    props.skinReach = clamp(props.skinReach, 0.1, 10);
    if (type !== 'group') props.boneX = props.boneY = 0;
    const lid = fresh(raw.id);
    if (raw.id && !idMap.has(String(raw.id))) idMap.set(String(raw.id), lid);
    const L: Layer = {
      id: lid, name: String(raw.name || TYPE_NAME[type]).slice(0, 60), type,
      visible: raw.visible !== false, locked: !!raw.locked, props, tracks: {},
    };
    const tracks = (raw.tracks || {}) as Record<string, unknown>;
    for (const p of PROPS) {
      const tr = tracks[p.k];
      if (!Array.isArray(tr)) continue;
      const keys = (tr as Record<string, unknown>[])
        .filter((k) => k && isFinite(+(k.t as number)))
        .map((k) => {
          const kf: Keyframe = {
            id: fresh(k.id),
            t: Math.max(0, +(k.t as number)),
            v: p.warp ? cleanWarp(k.v) : p.discrete ? String(k.v ?? '') : p.color ? (isHex(k.v) ? k.v.toLowerCase() : '#ffffff') : isFinite(+(k.v as number)) ? +(k.v as number) : 0,
            ease: p.discrete ? 'hold' : isEase(k.ease) ? k.ease : 'linear',
          };
          if (Array.isArray(k.bz) && k.bz.length === 4 && k.bz.every((n) => isFinite(+n))) kf.bz = k.bz.map(Number) as Bz;
          if (p.k === 'x' && Array.isArray(k.sp) && k.sp.length === 4 && k.sp.every((n) => isFinite(+n) && Math.abs(+n) < 1e6))
            kf.sp = k.sp.map(Number) as [number, number, number, number];
          return kf;
        })
        .sort((a, b) => a.t - b.t);
      if (keys.length) L.tracks[p.k] = keys;
    }
    if (typeof raw.parent === 'string' && raw.parent) parents.set(L, raw.parent);
    o.layers.push(L);
  }
  for (const [L, p] of parents) {
    const id = idMap.get(p);
    if (id && id !== L.id) L.parent = id;
  }
  for (const L of o.layers) {
    const m = (v: string) => idMap.get(v) ?? v;
    if (L.props.swap) L.props.swap = m(L.props.swap);
    for (const k of L.tracks.swap ?? []) k.v = m(String(k.v));
    for (const b of L.props.skin) b.id = m(b.id);
  }
  o.layers = orderLayers(o.layers);
  const tr = d.transition as Partial<Transition> | undefined;
  if (tr && TRANSITIONS.includes(tr.type as TransitionType)) o.transition = { type: tr.type as TransitionType, dur: clamp(+(tr.dur ?? 0.5) || 0.5, 0.05, 5) };
  for (const raw of (Array.isArray(d.audio) ? d.audio : []) as Record<string, unknown>[]) {
    if (!raw || typeof raw.asset !== 'string' || !raw.asset) continue;
    const n = (v: unknown, def: number) => (isFinite(+(v as number)) ? +(v as number) : def);
    o.audio.push({
      id: fresh(raw.id), name: String(raw.name || 'Sound').slice(0, 60), asset: raw.asset,
      start: Math.max(0, n(raw.start, 0)), offset: Math.max(0, n(raw.offset, 0)), dur: Math.max(0.05, n(raw.dur, 1)),
      volume: clamp(n(raw.volume, 1), 0, 2), muted: !!raw.muted,
    });
  }
  return o;
}
