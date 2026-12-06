import { ensureAssets, getAsset, registerAssets } from './assets';
import { isEase } from './easing';
import { normalize } from './model';
import { PMAP } from './props';
import { cleanWarp } from './warp';
import type { AnimKey, Asset, AudioClip, Bz, Ease, Layer, PropValue, SymbolDef } from './types';
import { clamp, isHex, uid } from './util';

/*
 * Copy and paste: layers (with their groups, keys and pictures), keyframes and sound clips.
 * A clip travels as JSON text on the system clipboard, so it pastes into another scene,
 * another movie, or another tab; text read back from the clipboard is validated like a file.
 */

export const CLIP_KIND = 'motion-studio-clipboard' as const;

export interface KeyItem {
  /** index into `layers` of the layer the key came from */
  l: number;
  p: AnimKey;
  /** seconds after the earliest copied key */
  dt: number;
  v: PropValue;
  ease: Ease;
  bz?: Bz;
  /** swap keys: name of the part shown, to find the same part in another group */
  vName?: string;
  /** x keys: motion path handles */
  sp?: [number, number, number, number];
}

export type ClipBody =
  | { what: 'layers'; layers: Layer[]; symbols?: SymbolDef[] }
  | { what: 'keys'; layers: { id: string; name: string; type: string }[]; keys: KeyItem[] }
  | { what: 'sounds'; clips: AudioClip[] };

export type Clip = ClipBody & { kind: typeof CLIP_KIND; v: 1; assets?: Record<string, Asset> };

/** Pictures and sounds bigger than this together stay out of the clipboard text (they are still found in this browser's store). */
const EMBED_MAX = 12e6;

export function makeClip(body: ClipBody): Clip {
  const ids = new Set<string>();
  if (body.what === 'layers')
    for (const L of [...body.layers, ...(body.symbols ?? []).flatMap((s) => s.layers)]) if (L.type === 'image' && L.props.asset) ids.add(L.props.asset);
  if (body.what === 'layers' && !body.symbols?.length) delete body.symbols;
  if (body.what === 'sounds') for (const c of body.clips) ids.add(c.asset);
  const assets: Record<string, Asset> = {};
  let size = 0;
  for (const id of ids) {
    const a = getAsset(id);
    if (!a) continue;
    size += a.src.length;
    assets[id] = a;
  }
  const clip = JSON.parse(JSON.stringify(body)) as Clip;
  clip.kind = CLIP_KIND;
  clip.v = 1;
  if (ids.size && size <= EMBED_MAX) clip.assets = assets;
  return clip;
}

export const clipText = (c: Clip) => JSON.stringify(c);

/** Copies of `block` (layers in display order) with fresh ids; parents, swap parts and swap keys inside the block follow. */
export function cloneLayers(block: Layer[]): Layer[] {
  const ids = new Map(block.map((l) => [l.id, uid()]));
  const m = (id: string) => ids.get(id) ?? id;
  return block.map((l) => {
    const C = JSON.parse(JSON.stringify(l)) as Layer;
    C.id = m(l.id);
    if (C.parent) C.parent = m(C.parent);
    if (C.props.swap) C.props.swap = m(C.props.swap);
    for (const b of C.props.skin ?? []) b.id = m(b.id);
    for (const p of Object.keys(C.tracks) as AnimKey[])
      for (const k of C.tracks[p]!) {
        k.id = uid();
        if (p === 'swap') k.v = m(String(k.v));
      }
    return C;
  });
}

const finite = (v: unknown) => typeof v === 'number' && isFinite(v);

/** The clip in `text`, checked and repaired, or null when it is not one. */
export function parseClip(text: string | null | undefined): Clip | null {
  if (!text || text.length < 20 || !text.includes(CLIP_KIND)) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || raw.kind !== CLIP_KIND) return null;
  const base = { kind: CLIP_KIND, v: 1 as const, assets: raw.assets as Record<string, Asset> | undefined };
  try {
    if (raw.what === 'layers' && Array.isArray(raw.layers)) {
      const rawLayers = raw.layers as { id?: unknown; parent?: unknown }[];
      const layers = normalize({ layers: rawLayers }).layers;
      if (!layers.length) return null;
      // a top layer keeps its old parent as a hint: pasted where that group still exists
      const hint = new Map(rawLayers.map((l) => [String(l?.id ?? ''), typeof l?.parent === 'string' ? l.parent : undefined]));
      const inBlock = new Set(layers.map((l) => l.id));
      for (const L of layers) if (!L.parent && hint.get(L.id) && !inBlock.has(hint.get(L.id)!)) L.parent = hint.get(L.id);
      // the symbols its instances use, checked like a file's
      const symbols: SymbolDef[] = [];
      for (const s of Array.isArray(raw.symbols) ? (raw.symbols as Record<string, unknown>[]) : []) {
        try {
          if (!s?.id) continue;
          symbols.push({ ...normalize(s), duration: clamp(+(s.duration as number) || 1, 1 / 60, 120), id: String(s.id), ox: +(s.ox as number) || 0, oy: +(s.oy as number) || 0 });
        } catch { /* skip */ }
      }
      return { ...base, what: 'layers', layers, ...(symbols.length ? { symbols } : {}) };
    }
    if (raw.what === 'sounds' && Array.isArray(raw.clips)) {
      const clips = normalize({ layers: [], audio: raw.clips }).audio;
      return clips.length ? { ...base, what: 'sounds', clips } : null;
    }
    if (raw.what === 'keys' && Array.isArray(raw.layers) && Array.isArray(raw.keys)) {
      const layers = (raw.layers as Record<string, unknown>[]).filter(Boolean).map((l) => ({
        id: String(l.id ?? ''), name: String(l.name ?? '').slice(0, 60), type: String(l.type ?? ''),
      }));
      const keys: KeyItem[] = [];
      for (const k of raw.keys as Record<string, unknown>[]) {
        if (!k || !finite(k.l) || !finite(k.dt) || typeof k.p !== 'string') continue;
        const P = PMAP[k.p as AnimKey];
        if (!P || (k.l as number) < 0 || (k.l as number) >= layers.length) continue;
        const v = P.warp ? cleanWarp(k.v) : P.discrete ? String(k.v ?? '') : P.color ? (isHex(k.v) ? k.v.toLowerCase() : null) : finite(k.v) ? (k.v as number) : null;
        if (v === null) continue;
        const item: KeyItem = { l: Math.floor(k.l as number), p: k.p as AnimKey, dt: Math.max(0, k.dt as number), v, ease: P.discrete ? 'hold' : isEase(k.ease) ? k.ease : 'linear' };
        if (Array.isArray(k.bz) && k.bz.length === 4 && k.bz.every(finite)) item.bz = k.bz as Bz;
        if (typeof k.vName === 'string') item.vName = k.vName.slice(0, 60);
        if (item.p === 'x' && Array.isArray(k.sp) && k.sp.length === 4 && k.sp.every(finite)) item.sp = k.sp as KeyItem['sp'];
        keys.push(item);
      }
      return keys.length ? { ...base, what: 'keys', layers, keys } : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Make the pictures and sounds a clip uses available: the ones it carries, else this browser's store. */
export async function clipAssetsReady(c: Clip) {
  if (c.assets) registerAssets(c.assets);
  const ids = c.what === 'layers'
    ? [...c.layers, ...(c.symbols ?? []).flatMap((s) => s.layers)].filter((l) => l.type === 'image' && l.props.asset).map((l) => l.props.asset)
    : c.what === 'sounds' ? c.clips.map((x) => x.asset) : [];
  await ensureAssets(ids);
}
