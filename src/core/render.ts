import { imageFor } from './assets';
import { drawWarpedGL } from './warpGL';
import { cropOf, fontOf, geom, cutPath, localToSrc, warpedOutlines } from './geometry';
import { meshOf, warpPt, type Mesh } from './warp';
import { filterCss } from './props';
import { cameraView, placeAll, type Placed, type SwapOverride } from './scene';
import type { Doc, Layer, LayerState, Pt2 } from './types';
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
  if (L.type === 'image') drawImageLayer(c, L, S.warp);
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

/**
 * A bent picture, inside its outlines: on the GPU when it can (warpGL), else triangle by triangle over
 * a grid that follows the mesh, each an affine piece of the picture (slightly enlarged against seams).
 */
function drawWarped(c: CanvasRenderingContext2D, L: Layer, img: HTMLImageElement, m: Mesh) {
  const P = L.props, iw = img.naturalWidth || 512, ih = img.naturalHeight || 512;
  const o = warpedOutlines(P, m);
  c.save();
  c.clip(o.box);
  for (const p of o.clips) c.clip(p);
  for (const p of o.holes) {
    const h = new Path2D();
    h.rect(-1e5, -1e5, 2e5, 2e5);
    h.addPath(p);
    c.clip(h, 'evenodd');
  }
  if (drawWarpedGL(c, P, img, m)) {
    c.restore();
    return;
  }
  const T = c.getTransform(), px = 1 / Math.max(1e-6, Math.sqrt(Math.abs(T.a * T.d - T.b * T.c)));
  const N = Math.min(32, m.c * 4), M = Math.min(32, m.r * 4);
  const src: Pt2[] = [], dst: Pt2[] = [];
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const x = m.x + (m.w * i) / N, y = m.y + (m.h * j) / M, s = localToSrc(P, x, y);
      src.push([s[0] * iw, s[1] * ih]);
      dst.push(warpPt(m, x, y));
    }
  const at = (i: number, j: number) => j * (N + 1) + i;
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const a = at(i, j), b = at(i + 1, j), d = at(i, j + 1), e = at(i + 1, j + 1);
      tri(c, img, src[a], src[b], src[e], dst[a], dst[b], dst[e], px);
      tri(c, img, src[a], src[e], src[d], dst[a], dst[e], dst[d], px);
    }
  c.restore();
}

/** One triangle of a picture (source pixels s0..s2) drawn onto d0..d2. */
function tri(c: CanvasRenderingContext2D, img: HTMLImageElement, s0: Pt2, s1: Pt2, s2: Pt2, d0: Pt2, d1: Pt2, d2: Pt2, px: number) {
  const den = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
  if (Math.abs(den) < 1e-9) return;
  // affine map: source → destination
  const ux = s1[0] - s0[0], uy = s1[1] - s0[1], vx = s2[0] - s0[0], vy = s2[1] - s0[1];
  const ax = d1[0] - d0[0], ay = d1[1] - d0[1], bx = d2[0] - d0[0], by = d2[1] - d0[1];
  const A = (ax * vy - bx * uy) / den, B = (ay * vy - by * uy) / den, C = (bx * ux - ax * vx) / den, D = (by * ux - ay * vx) / den;
  const E = d0[0] - A * s0[0] - C * s0[1], F = d0[1] - B * s0[0] - D * s0[1];
  // grow the triangle a little around its middle, against seams
  const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3;
  const grow = (p: Pt2): Pt2 => {
    const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1;
    return [p[0] + (dx / l) * px * 0.75, p[1] + (dy / l) * px * 0.75];
  };
  const g0 = grow(d0), g1 = grow(d1), g2 = grow(d2);
  c.save();
  c.beginPath();
  c.moveTo(g0[0], g0[1]);
  c.lineTo(g1[0], g1[1]);
  c.lineTo(g2[0], g2[1]);
  c.closePath();
  c.clip();
  c.transform(A, B, C, D, E, F);
  const x0 = Math.max(0, Math.floor(Math.min(s0[0], s1[0], s2[0])) - 2), y0 = Math.max(0, Math.floor(Math.min(s0[1], s1[1], s2[1])) - 2);
  const x1 = Math.min(img.naturalWidth || 512, Math.ceil(Math.max(s0[0], s1[0], s2[0])) + 2), y1 = Math.min(img.naturalHeight || 512, Math.ceil(Math.max(s0[1], s1[1], s2[1])) + 2);
  if (x1 > x0 && y1 > y0) c.drawImage(img, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  c.restore();
}

function drawImageLayer(c: CanvasRenderingContext2D, L: Layer, warp: string) {
  const P = L.props, { path } = geom(L, warp), img = imageFor(P.asset), m = meshOf(P, warp);
  if (m && img) {
    drawWarped(c, L, img, m);
    if (P.strokeWidth > 0) {
      c.lineWidth = P.strokeWidth;
      c.strokeStyle = P.stroke;
      c.stroke(path);
    }
    return;
  }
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
