import { imageFor } from './assets';
import { cropOf, fontOf, geom } from './geometry';
import { filterCss, stateAt } from './props';
import type { Doc, Layer, LayerState } from './types';
import { clamp } from './util';

export function drawLayer(c: CanvasRenderingContext2D, L: Layer, S: LayerState) {
  const P = L.props;
  c.save();
  c.translate(S.x, S.y);
  c.rotate((S.rotation * Math.PI) / 180);
  c.scale(S.scaleX, S.scaleY);
  c.globalAlpha *= clamp(S.opacity, 0, 1);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const fx = filterCss(S, blurScale(c));
  if (fx !== 'none') c.filter = fx;
  if (L.type === 'image') drawImageLayer(c, L);
  else if (L.type === 'text') {
    c.font = fontOf(P);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = S.fill;
    c.fillText(P.text, 0, 0);
    if (P.strokeWidth > 0) {
      c.lineWidth = P.strokeWidth;
      c.strokeStyle = P.stroke;
      c.strokeText(P.text, 0, 0);
    }
  } else {
    const { path } = geom(L);
    if (L.type !== 'path' || P.closed) {
      c.fillStyle = S.fill;
      c.fill(path);
    }
    if (P.strokeWidth > 0) {
      c.lineWidth = P.strokeWidth;
      c.strokeStyle = P.stroke;
      c.stroke(path);
    }
  }
  c.restore();
}

/** Canvas filters work in bitmap pixels, so blur is scaled by the current transform to stay in layer units. */
function blurScale(c: CanvasRenderingContext2D) {
  const m = c.getTransform();
  return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
}

function drawImageLayer(c: CanvasRenderingContext2D, L: Layer) {
  const P = L.props, { path } = geom(L), img = imageFor(P.asset);
  c.save();
  if (P.radius > 0) c.clip(path);
  if (img) {
    const cr = cropOf(P), iw = img.naturalWidth || 512, ih = img.naturalHeight || 512;
    c.scale(P.flipX ? -1 : 1, P.flipY ? -1 : 1);
    c.drawImage(img, cr.x * iw, cr.y * ih, cr.w * iw, cr.h * ih, -P.w / 2, -P.h / 2, P.w, P.h);
  } else {
    // picture missing or still loading: a neutral placeholder keeps the layer visible and selectable
    c.fillStyle = 'rgba(128,136,150,.25)';
    c.fill(path);
    c.strokeStyle = 'rgba(160,168,182,.6)';
    c.lineWidth = Math.max(1, Math.min(P.w, P.h) / 120);
    c.beginPath();
    c.moveTo(-P.w / 2, -P.h / 2);
    c.lineTo(P.w / 2, P.h / 2);
    c.moveTo(P.w / 2, -P.h / 2);
    c.lineTo(-P.w / 2, P.h / 2);
    c.stroke();
  }
  c.restore();
  if (P.strokeWidth > 0) {
    c.lineWidth = P.strokeWidth;
    c.strokeStyle = P.stroke;
    c.stroke(path);
  }
}

/** Draw the whole artboard at time `t` in artboard coordinates. */
export function renderScene(c: CanvasRenderingContext2D, doc: Doc, t: number) {
  c.fillStyle = doc.background;
  c.fillRect(0, 0, doc.width, doc.height);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i];
    if (L.visible) drawLayer(c, L, stateAt(L, t));
  }
}
