import { imageFor } from '../../core/assets';
import { pictureRect } from '../../core/geometry';
import { apply, type Mat } from '../../core/mat';
import { numAt } from '../../core/props';
import { drawLayers, drawPlaced, drawSome } from '../../core/render';
import { brushLook, kindWidth } from '../../core/brush';
import { drawMotion } from './motionPath';
import { drawBoneDraft, drawBones, drawPins } from './bonesView';
import { isBone } from '../../core/bones';
import { drawMesh, meshHover } from './meshView';
import { drawWeightBrush, drawWeights } from './weightView';
import { activeCamera, cameraView, cornersOf, placeAll } from '../../core/scene';
import type { Layer, Pt } from '../../core/types';
import { ed, RULER } from '../../state/editor';

const ACC = '#5b8cff';

/** Corners of a layer's bounds (a group spans its contents) on screen: tl, tr, br, bl. */
export const screenCorners = (L: Layer, t = ed.curT()): Pt[] => cornersOf(ed.doc, L, t, ed.swapPreview()).map((p) => ed.toScreen(p[0], p[1]));

/** A local point of layer space `M` on screen. */
export const toScreenM = (M: Mat, x: number, y: number): Pt => {
  const p = apply(M, x, y);
  return ed.toScreen(p[0], p[1]);
};

/** The pivot of `L` on screen. */
export const pivotScreen = (L: Layer, t = ed.curT()) => toScreenM(ed.worldMat(L, t), L.props.ax, L.props.ay);

/** Rotation handle: sits 26px outside the middle of the top edge. */
export function rotHandle(cs: Pt[]) {
  const tm = { x: (cs[0].x + cs[1].x) / 2, y: (cs[0].y + cs[1].y) / 2 };
  const ctr = { x: (cs[0].x + cs[2].x) / 2, y: (cs[0].y + cs[2].y) / 2 };
  let dx = tm.x - ctr.x, dy = tm.y - ctr.y;
  const l = Math.hypot(dx, dy);
  if (l < 1e-3) { dx = 0; dy = -1; } else { dx /= l; dy /= l; }
  return { tm, p: { x: tm.x + dx * 26, y: tm.y + dy * 26 } };
}

/** Crop handles in screen space: corners tl, tr, br, bl, then the middles of the top, right, bottom and left edges. */
export function cropHandles(L: Layer, M: Mat): Pt[] {
  const w = L.props.w / 2, h = L.props.h / 2;
  return ([[-w, -h], [w, -h], [w, h], [-w, h], [0, -h], [w, 0], [0, h], [-w, 0]] as const).map(([x, y]) => toScreenM(M, x, y));
}

function drawCrop(c: CanvasRenderingContext2D, L: Layer, t: number) {
  const { ui, view } = ed, P = L.props, img = imageFor(P.asset), pic = pictureRect(P), k = view.dpr * ui.zoom;
  const placed = placeAll(ed.doc, t, ed.swapPreview()).get(L.id)!, M = placed.M;
  // the whole picture, dimmed, with the cropped part drawn normally on top
  c.save();
  c.setTransform(k, 0, 0, k, view.dpr * ui.panX, view.dpr * ui.panY);
  c.save();
  c.transform(...M);
  if (img) {
    const fx = P.flipX ? -1 : 1, fy = P.flipY ? -1 : 1;
    c.globalAlpha = 0.35;
    c.scale(fx, fy);
    c.drawImage(img, fx < 0 ? -(pic.x + pic.w) : pic.x, fy < 0 ? -(pic.y + pic.h) : pic.y, pic.w, pic.h);
  }
  c.restore();
  drawPlaced(c, placed);
  c.restore();
  // frame, rule-of-thirds guides, handles
  const hs = cropHandles(L, M), cs = hs.slice(0, 4);
  c.save();
  c.strokeStyle = 'rgba(255,255,255,.35)';
  c.lineWidth = 1;
  c.beginPath();
  for (const f of [1 / 3, 2 / 3]) {
    const lerp = (a: Pt, b: Pt) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
    const v0 = lerp(cs[0], cs[1]), v1 = lerp(cs[3], cs[2]), h0 = lerp(cs[0], cs[3]), h1 = lerp(cs[1], cs[2]);
    c.moveTo(v0.x, v0.y);
    c.lineTo(v1.x, v1.y);
    c.moveTo(h0.x, h0.y);
    c.lineTo(h1.x, h1.y);
  }
  c.stroke();
  c.strokeStyle = '#fff';
  c.lineWidth = 1.5;
  poly(c, cs);
  c.stroke();
  c.fillStyle = '#fff';
  c.strokeStyle = ACC;
  hs.forEach((p, i) => {
    const r = i < 4 ? 5 : 4;
    c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    c.strokeRect(p.x - r, p.y - r, r * 2, r * 2);
  });
  c.restore();
}

function poly(c: CanvasRenderingContext2D, cs: Pt[]) {
  c.beginPath();
  cs.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
}

function drawGrid(c: CanvasRenderingContext2D) {
  const { doc, ui } = ed;
  let s = 10;
  while (s * ui.zoom < 8) s *= 2;
  c.save();
  c.beginPath();
  c.rect(0, 0, doc.width, doc.height);
  c.clip();
  c.lineWidth = 1 / ui.zoom;
  for (const major of [false, true]) {
    c.beginPath();
    c.strokeStyle = major ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.035)';
    for (let x = s; x < doc.width; x += s) {
      if ((Math.round(x / s) % 5 === 0) !== major) continue;
      c.moveTo(x, 0);
      c.lineTo(x, doc.height);
    }
    for (let y = s; y < doc.height; y += s) {
      if ((Math.round(y / s) % 5 === 0) !== major) continue;
      c.moveTo(0, y);
      c.lineTo(doc.width, y);
    }
    c.stroke();
  }
  c.restore();
}

function drawRulers(c: CanvasRenderingContext2D) {
  const { doc, ui, view } = ed, R = RULER, VW = view.w, VH = view.h;
  c.save();
  c.fillStyle = '#14161b';
  c.fillRect(0, 0, VW, R);
  c.fillRect(0, 0, R, VH);
  const a = ed.toScreen(0, 0), b = ed.toScreen(doc.width, doc.height);
  const ax = Math.max(R, a.x), ay = Math.max(R, a.y);
  c.fillStyle = '#1d212a';
  if (b.x > ax) c.fillRect(ax, 0, b.x - ax, R);
  if (b.y > ay) c.fillRect(0, ay, R, b.y - ay);
  const major = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => s * ui.zoom >= 64) ?? 10000, minor = major / 5;
  c.strokeStyle = '#3a404d';
  c.fillStyle = '#7d838e';
  c.font = '10px "JetBrains Mono", monospace';
  c.textBaseline = 'top';
  c.lineWidth = 1;
  c.beginPath();
  const isMajor = (v: number) => Math.abs(v / major - Math.round(v / major)) < 1e-6;
  for (let v = Math.floor(ed.toWorld(R, 0).x / minor) * minor, end = ed.toWorld(VW, 0).x; v <= end; v += minor) {
    const x = Math.round(v * ui.zoom + ui.panX) + 0.5;
    if (x < R) continue;
    c.moveTo(x, isMajor(v) ? 2 : R - 5);
    c.lineTo(x, R);
    if (isMajor(v)) c.fillText(String(Math.round(v)), x + 3, 3);
  }
  for (let v = Math.floor(ed.toWorld(0, R).y / minor) * minor, end = ed.toWorld(0, VH).y; v <= end; v += minor) {
    const y = Math.round(v * ui.zoom + ui.panY) + 0.5;
    if (y < R) continue;
    c.moveTo(isMajor(v) ? 2 : R - 5, y);
    c.lineTo(R, y);
    if (isMajor(v)) {
      c.save();
      c.translate(3, y - 3);
      c.rotate(-Math.PI / 2);
      c.fillText(String(Math.round(v)), 0, 0);
      c.restore();
    }
  }
  c.stroke();
  const m = ui.mouse;
  if (m && m.x > R && m.y > R) {
    c.strokeStyle = ACC;
    c.beginPath();
    c.moveTo(Math.round(m.x) + 0.5, 0);
    c.lineTo(Math.round(m.x) + 0.5, R);
    c.moveTo(0, Math.round(m.y) + 0.5);
    c.lineTo(R, Math.round(m.y) + 0.5);
    c.stroke();
  }
  c.fillStyle = '#14161b';
  c.fillRect(0, 0, R, R);
  c.strokeStyle = '#262a33';
  c.beginPath();
  c.moveTo(0, R + 0.5);
  c.lineTo(VW, R + 0.5);
  c.moveTo(R + 0.5, 0);
  c.lineTo(R + 0.5, VH);
  c.stroke();
  c.restore();
}

let ghost: HTMLCanvasElement | null = null;

/** Onion skin: the moments before (red) and after (green) the playhead, faint, over the current frame. */
function drawOnion(c: CanvasRenderingContext2D) {
  const frames = ed.onionFrames().sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  if (!frames.length) return;
  const ids = ed.onionIds(), W = c.canvas.width, H = c.canvas.height, M = c.getTransform();
  ghost ??= document.createElement('canvas');
  if (ghost.width !== W || ghost.height !== H) { ghost.width = W; ghost.height = H; }
  const g = ghost.getContext('2d')!;
  for (const f of frames) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    g.setTransform(M);
    drawSome(g, ed.doc, f.t, ids);
    // tint: keep the shapes, colour them
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = f.d < 0 ? 'rgb(255,80,100)' : 'rgb(70,220,150)';
    g.fillRect(0, 0, W, H);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 0.42 / Math.abs(f.d);
    c.drawImage(ghost, 0, 0);
    c.restore();
  }
}

/** The stroke being drawn and the brush / eraser outline under the pointer. */
function drawBrush(c: CanvasRenderingContext2D) {
  const { ui } = ed, B = ui.brush;
  // symmetry: the mirror line(s), and the handle that moves them
  if (ui.tool === 'brush' && !B.erase && B.sym !== 'off') {
    const a = ed.toScreen(ed.symAxis().x, ed.symAxis().y);
    c.save();
    c.strokeStyle = 'rgba(91,140,255,.75)';
    c.lineWidth = 1;
    c.setLineDash([6, 5]);
    c.beginPath();
    if (B.sym !== 'h') { c.moveTo(a.x + 0.5, 0); c.lineTo(a.x + 0.5, ed.view.h); }
    if (B.sym !== 'v') { c.moveTo(0, a.y + 0.5); c.lineTo(ed.view.w, a.y + 0.5); }
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = ACC;
    c.strokeStyle = '#fff';
    c.beginPath();
    c.arc(a.x, a.y, 6, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }
  if (ui.stroke) {
    const { rings } = ed.strokeRings(ui.stroke, ui.strokeSnap), look = brushLook(B.kind, B.size);
    if (rings.length && rings[0].length > 2) {
      c.save();
      c.beginPath();
      for (const r of rings) {
        r.forEach(([x, y], i) => { const p = ed.toScreen(x, y); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
        c.closePath();
      }
      c.globalAlpha = look.opacity;
      if (look.blur) c.filter = `blur(${(look.blur * ui.zoom).toFixed(1)}px)`;
      c.fillStyle = B.color;
      c.fill();
      c.restore();
    }
  }
  if (ui.tool === 'brush' && ui.mouse && !ui.stroke) {
    c.save();
    c.beginPath();
    c.arc(ui.mouse.x, ui.mouse.y, Math.max(1.5, ((B.erase ? B.size : kindWidth(B.kind, B.size)) / 2) * ui.zoom), 0, Math.PI * 2);
    c.lineWidth = 1;
    if (B.erase) {
      c.setLineDash([3, 3]);
      c.strokeStyle = '#ff8a8a';
    } else c.strokeStyle = 'rgba(255,255,255,.75)';
    c.stroke();
    c.restore();
  }
}

function drawOverlay(c: CanvasRenderingContext2D, t: number) {
  const { doc, ui } = ed, L0 = ed.primary();
  // the skeleton: with the bones tool, or when a drawn bone is selected (it has no picture of its own)
  if (ui.tool === 'bone' || ed.selLayers().some(isBone)) drawBones(c, t);
  if (ui.tool === 'bone' && ui.bones.mode === 'draw') drawBoneDraft(c);
  drawPins(c, t);
  // motion path of the primary layer (editable when it is the only one selected)
  if (L0 && ed.shown(L0)) drawMotion(c, L0, ui.tool === 'select' && ui.sel.length === 1 && !ed.isLocked(L0));
  // hover outline
  const hv = ui.hover;
  if (hv && ed.shown(hv) && !ui.sel.includes(hv.id) && doc.layers.includes(hv)) {
    c.strokeStyle = 'rgba(91,140,255,.75)';
    c.lineWidth = 1;
    poly(c, screenCorners(hv, t));
    c.stroke();
  }
  // inside a symbol: its registration point
  const S = ed.symbol ? ed.symDef(ed.symbol) : undefined;
  if (S) {
    const p = ed.toScreen(S.ox, S.oy);
    c.save();
    c.strokeStyle = '#f2c14e';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(p.x, p.y, 7, 0, Math.PI * 2);
    c.moveTo(p.x - 11, p.y); c.lineTo(p.x + 11, p.y);
    c.moveTo(p.x, p.y - 11); c.lineTo(p.x, p.y + 11);
    c.stroke();
    c.restore();
  }
  // the group being edited: dashed outline
  const scope = ed.scope() ? ed.byId(ed.scope()!) : undefined;
  if (scope && ed.shown(scope)) {
    c.save();
    c.setLineDash([5, 4]);
    c.strokeStyle = 'rgba(153,160,171,.7)';
    c.lineWidth = 1;
    poly(c, screenCorners(scope, t));
    c.stroke();
    c.restore();
  }
  // selection boxes + transform handles
  const sel = ed.selLayers().filter((l) => ed.shown(l)), EL = ed.editPathLayer(), CL = ed.cropLayer(), ML = ed.meshLayer();
  const WL = ed.weightLayer();
  if (WL) {
    drawWeights(c, WL, t);
    if (ui.tool !== 'bone' && !ed.selLayers().some(isBone)) drawBones(c, t);
    drawWeightBrush(c, WL, t);
  }
  if (ML) drawMesh(c, ML, meshHover.i);
  else meshHover.i = -1;
  if (CL) drawCrop(c, CL, t);
  for (const L of sel) {
    if (L === EL || L === CL || L === ML || L === WL) continue;
    const cs = screenCorners(L, t), locked = ed.isLocked(L);
    c.save();
    c.strokeStyle = locked ? '#7d838e' : ACC;
    c.lineWidth = 1.5;
    if (locked) c.setLineDash([4, 3]);
    poly(c, cs);
    c.stroke();
    c.restore();
    if (sel.length === 1 && !locked) {
      const rh = rotHandle(cs);
      c.strokeStyle = ACC;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(rh.tm.x, rh.tm.y);
      c.lineTo(rh.p.x, rh.p.y);
      c.stroke();
      c.fillStyle = '#fff';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(rh.p.x, rh.p.y, 5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      for (const p of cs) {
        c.fillRect(p.x - 4, p.y - 4, 8, 8);
        c.strokeRect(p.x - 4, p.y - 4, 8, 8);
      }
      // pivot: rotation and scale turn around it; drag it to move it
      const pv = pivotScreen(L, t);
      c.beginPath();
      c.arc(pv.x, pv.y, 5.5, 0, Math.PI * 2);
      c.fillStyle = 'rgba(11,12,15,.6)';
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(pv.x - 9, pv.y);
      c.lineTo(pv.x + 9, pv.y);
      c.moveTo(pv.x, pv.y - 9);
      c.lineTo(pv.x, pv.y + 9);
      c.stroke();
    }
  }
  // path point editing: control polygon + draggable points
  if (EL) {
    const M = ed.worldMat(EL, t);
    const pts = EL.props.pts.map((p) => toScreenM(M, p[0], p[1]));
    c.save();
    c.strokeStyle = 'rgba(91,140,255,.85)';
    c.lineWidth = 1;
    if (EL.props.smooth) c.setLineDash([3, 3]);
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    if (EL.props.closed) c.closePath();
    c.stroke();
    c.setLineDash([]);
    c.lineWidth = 1.5;
    pts.forEach((p, i) => {
      c.fillStyle = i === ui.editPt ? ACC : '#fff';
      c.strokeStyle = ACC;
      c.beginPath();
      c.rect(p.x - 4.5, p.y - 4.5, 9, 9);
      c.fill();
      c.stroke();
    });
    c.restore();
  }
  // marquee
  if (ui.marquee) {
    const { a, b } = ui.marquee, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    c.fillStyle = 'rgba(91,140,255,.1)';
    c.strokeStyle = ACC;
    c.lineWidth = 1;
    c.fillRect(x, y, w, h);
    c.strokeRect(x + 0.5, y + 0.5, w, h);
  }
  // the lasso being drawn
  if (ui.lasso && ui.lasso.pts.length) {
    const pts = ui.lasso.pts.map((p) => ed.toScreen(p[0], p[1]));
    c.save();
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    if (ui.lassoPoly && ui.mouse) c.lineTo(ui.mouse.x, ui.mouse.y);
    c.closePath();
    c.fillStyle = 'rgba(91,140,255,.08)';
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = '#000';
    c.stroke();
    c.setLineDash([5, 4]);
    c.strokeStyle = '#fff';
    c.stroke();
    c.setLineDash([]);
    if (ui.lassoPoly) pts.forEach((p, i) => {
      c.fillStyle = i === 0 ? ACC : '#fff';
      c.fillRect(p.x - 3, p.y - 3, 6, 6);
    });
    c.restore();
  }
  // pen in progress
  if (ui.pen && ui.pen.pts.length) {
    const pts = ui.pen.pts.map((p) => ed.toScreen(p[0], p[1]));
    c.strokeStyle = ACC;
    c.lineWidth = 1.5;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    if (ui.mouse) c.lineTo(ui.mouse.x, ui.mouse.y);
    c.stroke();
    pts.forEach((p, i) => {
      c.fillStyle = i === 0 ? ACC : '#fff';
      c.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
    });
    if (ui.mouse && pts.length > 2 && Math.hypot(pts[0].x - ui.mouse.x, pts[0].y - ui.mouse.y) < 9) {
      c.strokeStyle = '#fff';
      c.beginPath();
      c.arc(pts[0].x, pts[0].y, 8, 0, Math.PI * 2);
      c.stroke();
    }
  }
}

/** The camera's frame: what it does not film is shaded, the frame is outlined and labelled. */
function drawCamera(c: CanvasRenderingContext2D, t: number) {
  const { doc, ui } = ed, cam = activeCamera(doc);
  if (!cam) return;
  const pts = cornersOf(doc, cam, t).map((p) => ed.toScreen(p[0], p[1])), a = ed.toScreen(0, 0), z = ui.zoom;
  const quad = () => { c.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) c.lineTo(p.x, p.y); c.closePath(); };
  c.save();
  c.beginPath();
  c.rect(a.x, a.y, doc.width * z, doc.height * z);
  quad();
  c.fillStyle = 'rgba(0,0,0,.34)';
  c.fill('evenodd');
  c.beginPath();
  quad();
  c.strokeStyle = '#f2a33a';
  c.lineWidth = 1.5;
  c.setLineDash([7, 4]);
  c.stroke();
  c.setLineDash([]);
  const zoom = Math.round(100 / Math.max(1e-6, Math.abs(numAt(cam, 'scaleX', t))));
  const label = `${cam.name} · ${zoom}%`;
  c.font = '600 11px Inter, system-ui, sans-serif';
  c.textBaseline = 'middle';
  const lw = c.measureText(label).width + 10;
  c.fillStyle = 'rgba(11,12,15,.85)';
  c.beginPath();
  c.roundRect(pts[0].x, pts[0].y - 21, lw, 17, 4);
  c.fill();
  c.fillStyle = '#f2a33a';
  c.fillText(label, pts[0].x + 5, pts[0].y - 12.5);
  c.restore();
}

/** Full stage repaint: workspace, artboard, layers, dimmed outside area, overlays, rulers. */
export function drawStage(c: CanvasRenderingContext2D) {
  const { doc, ui, view } = ed, t = ed.curT();
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  c.fillStyle = '#0b0c0f';
  c.fillRect(0, 0, view.w, view.h);
  c.save();
  c.translate(ui.panX, ui.panY);
  c.scale(ui.zoom, ui.zoom);
  c.save();
  c.shadowColor = 'rgba(0,0,0,.55)';
  c.shadowBlur = 36;
  c.shadowOffsetY = 8;
  c.fillStyle = doc.background;
  c.fillRect(0, 0, doc.width, doc.height);
  c.restore();
  const camView = ed.inCamView();
  if (camView) c.transform(...cameraView(doc, t));
  else if (ui.grid) drawGrid(c);
  drawLayers(c, doc, t, camView ? undefined : ed.swapPreview());
  if (ui.onion.on && !camView) drawOnion(c);
  c.restore();
  const a = ed.toScreen(0, 0), z = ui.zoom;
  c.save();
  c.beginPath();
  c.rect(0, 0, view.w, view.h);
  c.rect(a.x, a.y, doc.width * z, doc.height * z);
  c.fillStyle = 'rgba(11,12,15,.74)';
  c.fill('evenodd');
  c.strokeStyle = 'rgba(255,255,255,.08)';
  c.lineWidth = 1;
  c.strokeRect(Math.round(a.x) - 0.5, Math.round(a.y) - 0.5, Math.round(doc.width * z) + 1, Math.round(doc.height * z) + 1);
  c.restore();
  if (camView) {
    c.save();
    c.font = '600 11px Inter, system-ui, sans-serif';
    c.fillStyle = '#f2a33a';
    c.textBaseline = 'bottom';
    c.fillText('● CAMERA VIEW · C to edit', a.x + 2, a.y - 5);
    c.restore();
  } else {
    drawCamera(c, t);
    drawOverlay(c, t);
    drawBrush(c);
  }
  if (ui.rulers) drawRulers(c);
}
