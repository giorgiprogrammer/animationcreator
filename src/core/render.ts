import { fontOf, geom } from './geometry';
import { stateAt } from './props';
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
  if (L.type === 'text') {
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

/** Draw the whole artboard at time `t` in artboard coordinates. */
export function renderScene(c: CanvasRenderingContext2D, doc: Doc, t: number) {
  c.fillStyle = doc.background;
  c.fillRect(0, 0, doc.width, doc.height);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i];
    if (L.visible) drawLayer(c, L, stateAt(L, t));
  }
}
