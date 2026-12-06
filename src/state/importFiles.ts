import { fileToAsset, fileToSound, isSoundFile, putAsset, registerAssets } from '../core/assets';
import { decodeSound } from '../core/audio';
import { normalizeProject } from '../core/model';
import type { Asset, AudioClip, Layer, Pt } from '../core/types';
import { ed } from './editor';

const isPicture = (f: File) => f.type.startsWith('image/');
const isScene = (f: File) => f.type === 'application/json' || /\.json$/i.test(f.name);

/** Open the system file picker; resolves with the chosen files (empty when cancelled). */
export function pickFiles(accept: string, multiple: boolean) {
  return new Promise<File[]>((res) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.multiple = multiple;
    inp.onchange = () => res([...(inp.files ?? [])]);
    inp.addEventListener('cancel', () => res([]));
    inp.click();
  });
}

export async function openSceneFile(f: File) {
  try {
    const raw = JSON.parse(await f.text());
    const p = normalizeProject(raw);
    registerAssets(raw.assets);
    ed.replaceProject(p, `Opened ${f.name}${p.scenes.length > 1 ? ` · ${p.scenes.length} scenes` : ''}`);
  } catch (err) {
    ed.toast('Could not open that file: ' + ((err as Error).message || 'invalid JSON'));
  }
}

const SOUND_ACCEPT = 'audio/*,.mp3,.wav,.ogg,.opus,.m4a,.aac,.flac,.weba';

/** Sounds go on the timeline at `atTime` (default: the playhead). */
export async function importSounds(files: File[], atTime?: number) {
  const out: Asset[] = [];
  const bad: string[] = [];
  for (const f of files) {
    try {
      const a = await fileToSound(f, f.name || 'Sound', decodeSound);
      putAsset(a);
      out.push(a);
    } catch (err) {
      bad.push(`${f.name}: ${(err as Error).message || 'the browser cannot decode it'}`);
    }
  }
  if (out.length) ed.addSounds(out, atTime);
  if (bad.length) ed.toast(`Could not read ${bad.join('; ')}`);
}

export const pickSounds = async () => importSounds(await pickFiles(SOUND_ACCEPT, true));

export async function replaceSoundFile(c: AudioClip) {
  const [f] = await pickFiles(SOUND_ACCEPT, false);
  if (!f) return;
  try {
    const a = await fileToSound(f, f.name, decodeSound);
    putAsset(a);
    ed.replaceSound(c, a);
  } catch (err) {
    ed.toast('Could not read that sound: ' + (err as Error).message);
  }
}

/**
 * Import dropped / pasted / picked files: pictures become image layers at `at`,
 * sounds go on the timeline at `atTime`, a .json scene is opened.
 */
export async function importFiles(files: File[], at?: Pt, atTime?: number) {
  const pics = files.filter(isPicture);
  const sounds = files.filter((f) => !isPicture(f) && isSoundFile(f));
  if (sounds.length) await importSounds(sounds, atTime);
  if (!pics.length) {
    if (sounds.length) return;
    const scene = files.find(isScene);
    if (scene) return openSceneFile(scene);
    if (files.length) ed.toast('Only pictures (PNG, JPG, WebP, GIF, SVG), sounds (MP3, WAV, OGG, M4A) or scene .json files can be imported');
    return;
  }
  const out: Asset[] = [];
  let failed = 0;
  for (const f of pics) {
    try {
      const a = await fileToAsset(f, f.name || 'Pasted image');
      putAsset(a);
      out.push(a);
    } catch {
      failed++;
    }
  }
  if (out.length) ed.addImages(out, at);
  if (failed) ed.toast(`${failed} picture${failed > 1 ? 's' : ''} could not be read`);
  else ed.toast(`Imported ${out.length} picture${out.length > 1 ? 's' : ''} · drag corners to resize, see Effects in the inspector`);
}

export const importImages = async () => importFiles(await pickFiles('image/*', true));

export async function replaceImageFile(L: Layer) {
  const [f] = await pickFiles('image/*', false);
  if (!f) return;
  try {
    const a = await fileToAsset(f, f.name);
    putAsset(a);
    ed.replaceImage(L, a);
  } catch (err) {
    ed.toast('Could not read that picture: ' + (err as Error).message);
  }
}
