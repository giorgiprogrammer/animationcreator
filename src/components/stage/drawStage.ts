import { cornersW, toWorldPt } from '../../core/geometry';
import { numAt, stateAt } from '../../core/props';
import { drawLayer } from '../../core/render';
import type { Layer, LayerState, Pt } from '../../core/types';
import { clamp } from '../../core/util';
import { ed, RULER } from '../../state/editor';

const ACC = '#5b8cff';

export const screenCorners = (L: Layer, S: LayerState): Pt[] => cornersW(L, S).map((p) => ed.toScreen(p[0], p[1]));

/** Rotation handle: sits 26px outside the middle of the top edge. */
export function rotHandle(cs: Pt[]) {
  const tm = { x: (cs[0].x + cs[1].x) / 2, y: (cs[0].y + cs[1].y) / 2 };
  const ctr = { x: (cs[0].x + cs[2].x) / 2, y: (cs[0].y + cs[2].y) / 2 };
  let dx = tm.x - ctr.x, dy = tm.y - ctr.y;
  const l = Math.hypot(dx, dy);
  if (l < 1e-3) { dx = 0; dy = -1; } else { dx /= l; dy /= l; }
  return { tm, p: { x: tm.x + dx * 26, y: tm.y + dy * 26 } };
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

function drawOverlay(c: CanvasRenderingContext2D, t: number) {
  const { doc, ui } = ed, L0 = ed.primary();
  // motion path of the primary layer
  if (L0 && L0.visible && (L0.tracks.x || L0.tracks.y)) {
    const N = clamp(Math.round(doc.duration * doc.fps), 2, 600);
    c.save();
    c.setLineDash([3, 4]);
    c.strokeStyle = 'rgba(91,140,255,.6)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 0; i <= N; i++) {
      const tt = (i / N) * doc.duration, p = ed.toScreen(numAt(L0, 'x', tt), numAt(L0, 'y', tt));
      if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y);
    }
    c.stroke();
    c.setLineDash([]);
    const times = new Set([...(L0.tracks.x ?? []), ...(L0.tracks.y ?? [])].map((k) => k.t));
    c.fillStyle = '#f2c14e';
    c.strokeStyle = '#0b0c0f';
    c.lineWidth = 1;
    for (const tt of times) {
      const p = ed.toScreen(numAt(L0, 'x', tt), numAt(L0, 'y', tt));
      c.beginPath();
      c.moveTo(p.x, p.y - 4.5);
      c.lineTo(p.x + 4.5, p.y);
      c.lineTo(p.x, p.y + 4.5);
      c.lineTo(p.x - 4.5, p.y);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.restore();
  }
  // hover outline
  const hv = ui.hover;
  if (hv && hv.visible && !ui.sel.includes(hv.id) && doc.layers.includes(hv)) {
    c.strokeStyle = 'rgba(91,140,255,.75)';
    c.lineWidth = 1;
    poly(c, screenCorners(hv, stateAt(hv, t)));
    c.stroke();
  }
  // selection boxes + transform handles
  const sel = ed.selLayers().filter((l) => l.visible), EL = ed.editPathLayer();
  for (const L of sel) {
    if (L === EL) continue;
    const S = stateAt(L, t), cs = screenCorners(L, S);
    c.save();
    c.strokeStyle = L.locked ? '#7d838e' : ACC;
    c.lineWidth = 1.5;
    if (L.locked) c.setLineDash([4, 3]);
    poly(c, cs);
    c.stroke();
    c.restore();
    if (sel.length === 1 && !L.locked) {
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
      const ctr = ed.toScreen(S.x, S.y);
      c.beginPath();
      c.moveTo(ctr.x - 5, ctr.y);
      c.lineTo(ctr.x + 5, ctr.y);
      c.moveTo(ctr.x, ctr.y - 5);
      c.lineTo(ctr.x, ctr.y + 5);
      c.stroke();
    }
  }
  // path point editing: control polygon + draggable points
  if (EL) {
    const S = stateAt(EL, t);
    const pts = EL.props.pts.map((p) => { const w = toWorldPt(S, p[0], p[1]); return ed.toScreen(w[0], w[1]); });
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
  if (ui.grid) drawGrid(c);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i];
    if (L.visible) drawLayer(c, L, stateAt(L, t));
  }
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
  drawOverlay(c, t);
  if (ui.rulers) drawRulers(c);
}
