import { projectData } from '../core/assets';
import { slugify } from '../core/util';
import { ed } from '../state/editor';

export function downloadFile(name: string, data: string | Blob, type = 'application/octet-stream') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  ed.toast(`Saved ${name}`);
}

export const sceneFileBase = () => slugify(ed.project.name);

export const saveJSON = () => downloadFile(sceneFileBase() + '.json', JSON.stringify(projectData(ed.project), null, 2), 'application/json');

export async function copyText(text: string, fallback?: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(text);
    ed.toast('Copied to clipboard');
  } catch {
    try {
      if (fallback) {
        fallback.focus();
        fallback.select();
        if (document.execCommand('copy')) return ed.toast('Copied to clipboard');
      }
    } catch { /* ignore */ }
    ed.toast('Copy was blocked: select the text and press Ctrl+C');
  }
}
