import type { Asset, Doc, Project } from './types';
import { symbolById } from './symbolLib';
import { uid } from './util';

/*
 * Imported pictures and sounds live here, not in the document: undo snapshots and the
 * localStorage autosave only carry the asset id. The pictures themselves are
 * kept in IndexedDB and bundled into saved JSON files.
 */

const store = new Map<string, Asset>();
const imgs = new Map<string, HTMLImageElement>();
const ready = new Set<string>();
let notify = () => {};

/** Called whenever a picture finishes loading or an asset is added (the editor redraws). */
export const onAssetChange = (f: () => void) => { notify = f; };

export const getAsset = (id: string) => store.get(id);
/** Tell the editor something about the assets changed (a sound finished decoding). */
export const assetsChanged = () => notify();

export function putAsset(a: Asset, persist = true) {
  if (store.has(a.id)) return;
  store.set(a.id, a);
  if (persist) void idb('readwrite', (s) => s.put(a));
  notify();
}

/** The decoded picture for `id`, or null while it loads (or when the data is missing). */
export function imageFor(id: string): HTMLImageElement | null {
  let im = imgs.get(id);
  if (!im) {
    const a = store.get(id);
    if (!a) return null;
    im = new Image();
    im.onload = () => { ready.add(id); notify(); };
    im.src = a.src;
    imgs.set(id, im);
  }
  return ready.has(id) ? im : null;
}

/** Pictures a scene shows, including those inside the symbols its instances use. */
function imageIds(doc: Doc) {
  const out = new Set<string>(), seen = new Set<string>();
  const walk = (d: Doc) => {
    for (const l of d.layers) {
      if (l.type === 'image' && l.props.asset) out.add(l.props.asset);
      if (l.type === 'symbol' && !seen.has(l.props.symbol)) {
        seen.add(l.props.symbol);
        const S = symbolById(l.props.symbol);
        if (S) walk(S);
      }
    }
  };
  walk(doc);
  return out;
}
const assetIds = (doc: Doc) => new Set([...imageIds(doc), ...(doc.audio ?? []).map((c) => c.asset)]);

/** Resolves once every picture the scene uses has decoded (before recording video). */
export async function imagesReady(doc: Doc) {
  await Promise.all(
    [...imageIds(doc)].map(async (id) => {
      imageFor(id);
      const im = imgs.get(id);
      if (im && !ready.has(id)) await im.decode().then(() => { ready.add(id); }, () => {});
    }),
  );
}

/** The movie plus the pictures and sounds its scenes use: what a saved .json file holds. */
export function projectData(p: Project) {
  const assets: Record<string, Asset> = {};
  for (const d of [...p.scenes, ...p.symbols]) {
    for (const id of assetIds(d)) {
      const a = store.get(id);
      if (a) assets[id] = a;
    }
  }
  return Object.keys(assets).length ? { ...p, assets } : p;
}

/** Register the pictures and sounds bundled in an opened scene file. */
export function registerAssets(raw: unknown) {
  if (!raw || typeof raw !== 'object') return;
  for (const [key, v] of Object.entries(raw as Record<string, Partial<Asset>>)) {
    if (!v || typeof v.src !== 'string') continue;
    const id = String(v.id || key);
    if (v.kind === 'audio') {
      if (!v.src.startsWith('data:')) continue;
      putAsset({ id, name: String(v.name || 'Sound').slice(0, 80), src: v.src, w: 0, h: 0, kind: 'audio', dur: Math.max(0.05, +(v.dur ?? 0) || 1) });
    } else if (v.src.startsWith('data:image/')) {
      putAsset({ id, name: String(v.name || 'Image').slice(0, 80), src: v.src, w: +(v.w ?? 0) || 512, h: +(v.h ?? 0) || 512 });
    }
  }
}

/** Load the stored pictures and sounds the scenes use and drop the ones nothing refers to any more. */
export async function loadStoredAssets(docs: Doc[]) {
  const keep = new Set(docs.flatMap((d) => [...assetIds(d)]));
  const all = await idb<Asset[]>('readonly', (s) => s.getAll());
  if (!all) return;
  for (const a of all) {
    if (keep.has(a.id)) putAsset(a, false);
    else void idb('readwrite', (s) => s.delete(a.id));
  }
}

/** Load the stored pictures and sounds among `ids` that this page does not have yet (pasted from another tab). */
export async function ensureAssets(ids: Iterable<string>) {
  for (const id of new Set(ids)) {
    if (!id || store.has(id)) continue;
    const a = await idb<Asset | undefined>('readonly', (s) => s.get(id));
    if (a && typeof a.src === 'string') putAsset(a, false);
  }
}

/* ---------- import ---------- */

const MAX_SIDE = 2048;

const readDataURL = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('the picture could not be decoded'));
    im.src = src;
  });

export async function hashId(s: string, prefix = 'img-') {
  try {
    const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
    return prefix + [...new Uint8Array(h).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return prefix + uid();
  }
}

const SOUND_EXT = /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|weba|webm)$/i;
export const isSoundFile = (f: File) => f.type.startsWith('audio/') || SOUND_EXT.test(f.name);
const MAX_SOUND = 40e6;

/**
 * Read a sound file. It is kept as recorded (no re-encoding); decoding it once
 * checks that the browser can play it and gives its length.
 */
export async function fileToSound(f: Blob, name: string, decode: (data: ArrayBuffer) => Promise<AudioBuffer>): Promise<Asset> {
  if (f.size > MAX_SOUND) throw new Error(`${name} is larger than 40 MB`);
  const buf = await decode(await f.arrayBuffer());
  let src = await readDataURL(f);
  // files without a type (some .opus / .m4a) still need an audio data URL to be recognised later
  if (!src.startsWith('data:audio/') && !src.startsWith('data:video/')) {
    const ext = (SOUND_EXT.exec(name)?.[1] ?? 'mpeg').toLowerCase().replace('mp3', 'mpeg').replace('m4a', 'mp4');
    src = src.replace(/^data:[^;,]*/, 'data:audio/' + ext);
  }
  return { id: await hashId(src, 'snd-'), name: name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || 'Sound', src, w: 0, h: 0, kind: 'audio', dur: +buf.duration.toFixed(3) };
}

/**
 * Read a picture file. Big pictures are scaled to 2048 px on the long side and
 * re-encoded (WebP) so scenes stay small enough to autosave; SVG stays vector.
 */
export async function fileToAsset(f: Blob, name: string): Promise<Asset> {
  if (!f.type.startsWith('image/')) throw new Error(`${name} is not an image`);
  let src = await readDataURL(f);
  const im = await loadImg(src);
  const svg = f.type === 'image/svg+xml';
  let w = im.naturalWidth || 512, h = im.naturalHeight || 512;
  if (!svg && (Math.max(w, h) > MAX_SIDE || f.size > 1.5e6 || !/^image\/(png|jpeg|webp)$/.test(f.type))) {
    const k = Math.min(1, MAX_SIDE / Math.max(w, h));
    w = Math.max(1, Math.round(w * k));
    h = Math.max(1, Math.round(h * k));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    cv.getContext('2d')!.drawImage(im, 0, 0, w, h);
    const webp = cv.toDataURL('image/webp', 0.9);
    src = webp.startsWith('data:image/webp') ? webp : cv.toDataURL('image/png');
  }
  return { id: await hashId(src), name: name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || 'Image', src, w, h };
}

/* ---------- IndexedDB ---------- */

let dbp: Promise<IDBDatabase> | null = null;
const openDb = () =>
  (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('motion-studio', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('assets', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T>((res, rej) => {
      const req = fn(db.transaction('assets', mode).objectStore('assets'));
      req.onsuccess = () => res(req.result as T);
      req.onerror = () => rej(req.error);
    });
  } catch {
    return null; // private mode or storage blocked: pictures still work for this session
  }
}
