import { imagesReady } from './assets';
import { renderScene } from './render';
import type { Doc } from './types';

export const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';

/**
 * Plays the scene once in real time on `canvas` and records it with MediaRecorder.
 * Resolves with the WebM blob, or null when `signal` aborted the recording.
 */
export async function recordWebM(doc: Doc, canvas: HTMLCanvasElement, onProgress: (p: number) => void, signal: AbortSignal) {
  const ctx = canvas.getContext('2d')!;
  await imagesReady(doc);
  renderScene(ctx, doc, 0);
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const stream = canvas.captureStream(doc.fps);
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : { videoBitsPerSecond: 8e6 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((res) => { rec.onstop = () => res(); });
  rec.start(100);

  const t0 = performance.now(), D = doc.duration, fps = doc.fps;
  await new Promise<void>((res) => {
    const step = () => {
      if (signal.aborted || rec.state !== 'recording') return res();
      const el = (performance.now() - t0) / 1000;
      renderScene(ctx, doc, Math.min(D, Math.floor(el * fps) / fps));
      onProgress(Math.min(1, el / D));
      if (el >= D + 1 / fps) return res();
      requestAnimationFrame(step);
    };
    step();
  });
  if (rec.state === 'recording') rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  return signal.aborted ? null : new Blob(chunks, { type: 'video/webm' });
}
