import { imageFor } from './assets';
import { cropOf, fontOf, geom, cutPath } from './geometry';
import { filterCss } from './props';
import { cameraView, placeAll, type Placed, type SwapOverride } from './scene';
import type { Doc, Layer, LayerState } from './types';
import { symbolById, symTime } from './symbolLib';

/** Draw one placed layer with its world transform, inherited opacity and effects. */
export function drawPlaced(c: CanvasRenderingContext2D, p: Placed) {
  if (p.L.type === 'group' || p.L.type === 'camera') return;
  const m = c.getTransform(), k0 = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
  c.save();
  c.transform(...p.M);
  c.globalAlpha *= p.alpha;
  // canvas filters work in bitmap pixels: blur is scaled so it stays in layer units
  const f = p.fx.map((e) => filterCss(e.S, k0 * e.k)).filter((s) => s !== 'none').join(' ');
  if (f) c.filter = f;
  if (p.L.type === 'symbol') drawInstance(c, p.L, p.t);
  else drawShape(c, p.L, p.S);
  c.restore();
}

let depth = 0;

/** A symbol instance: the symbol's layers at the instance's moment of the symbol, around its registration point. */
function drawInstance(c: CanvasRenderingContext2D, L: Layer, t: number) {
  const S = symbolById(L.props.symbol);
  if (!S || depth > 6) {
    // the symbol is gone (or nests too deep): a marker keeps the layer visible and selectable
    c.setLineDash([4, 4]);
    c.strokeStyle = 'rgba(242,193,78,.8)';
    c.lineWidth = 2;
    c.strokeRect(-24, -24, 48, 48);
    return;
  }
  depth++;
  try {
    c.translate(-S.ox, -S.oy);
    drawLayers(c, S, symTime(L.props, S.duration, t));
  } finally {
    depth--;
  }
}

/** Draw every visible layer, bottom first, in the current (artboard) coordinate system. */
export function drawLayers(c: CanvasRenderingContext2D, doc: Doc, t: number, ov?: SwapOverride) {
  const pl = placeAll(doc, t, ov);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const p = pl.get(doc.layers[i].id)!;
    if (p.visible) drawPlaced(c, p);
  }
}

/** Draw only layers `ids` (null = all) at time `t`: onion-skin ghosts. */
export function drawSome(c: CanvasRenderingContext2D, doc: Doc, t: number, ids: ReadonlySet<string> | null) {
  const pl = placeAll(doc, t);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i], p = pl.get(L.id)!;
    if (p.visible && (!ids || ids.has(L.id))) drawPlaced(c, p);
  }
}

/** A layer's own drawing, in its local (geometry) space. */
function drawShape(c: CanvasRenderingContext2D, L: Layer, S: LayerState) {
  const P = L.props;
  c.lineJoin = 'round';
  c.lineCap = 'round';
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
}

function drawImageLayer(c: CanvasRenderingContext2D, L: Layer) {
  const P = L.props, { path } = geom(L), img = imageFor(P.asset);
  c.save();
  if (P.radius > 0) c.clip(geom({ ...L, type: 'rect' }).path);
  // cut out: only inside every outline, and not in the holes
  for (const cut of P.clips) c.clip(cutPath(P, cut));
  for (const cut of P.holes) {
    const h = new Path2D();
    h.rect(-P.w / 2 - 2, -P.h / 2 - 2, P.w + 4, P.h + 4);
    h.addPath(cutPath(P, cut));
    c.clip(h, 'evenodd');
  }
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

/** Draw the finished frame at time `t` (through the camera, if the scene has one) in output coordinates. */
export function renderScene(c: CanvasRenderingContext2D, doc: Doc, t: number) {
  c.fillStyle = doc.background;
  c.fillRect(0, 0, doc.width, doc.height);
  c.save();
  c.transform(...cameraView(doc, t));
  drawLayers(c, doc, t);
  c.restore();
}
