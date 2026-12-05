import { fileToAsset, putAsset, registerAssets } from '../core/assets';
import { normalize } from '../core/model';
import type { Asset, Layer, Pt } from '../core/types';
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
    const doc = normalize(raw);
    registerAssets(raw.assets);
    ed.replaceDoc(doc, `Opened ${f.name}`);
  } catch (err) {
    ed.toast('Could not open that file: ' + ((err as Error).message || 'invalid JSON'));
  }
}

/** Import dropped / pasted / picked files: pictures become image layers at `at`, a .json scene is opened. */
export async function importFiles(files: File[], at?: Pt) {
  const pics = files.filter(isPicture);
  if (!pics.length) {
    const scene = files.find(isScene);
    if (scene) return openSceneFile(scene);
    if (files.length) ed.toast('Only pictures (PNG, JPG, WebP, GIF, SVG) or scene .json files can be imported');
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
