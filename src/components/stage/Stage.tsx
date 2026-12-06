import { useEffect, useRef, useState } from 'react';
import { steady, type Sample } from '../../core/brush';
import { BrushBar } from './BrushBar';
import { BoneBar } from './BoneBar';
import { WandBar } from './WandBar';
import { BucketBar } from './BucketBar';
import { PART_MIME } from '../PartsPanel';
import { PARTS } from '../../core/parts';
import { LassoBar } from './LassoBar';
import { TraceBar } from './TraceBar';
import { DropperBar, PalettePanel } from './Palette';
import { WeightBar } from './WeightBar';
import type { WeightMode } from '../../core/skin';
import { boneAt } from './bonesView';
import { meshHover, meshPtAt } from './meshView';
import { meshRect } from '../../core/warp';
import { effWarp, skinLinear } from '../../core/skin';

/** Inverse of a 2 × 2 matrix [a, b, c, d] (columns), or null. */
const inv2 = (m: [number, number, number, number] | null): [number, number, number, number] | null => {
  if (!m) return null;
  const D = m[0] * m[3] - m[1] * m[2];
  return Math.abs(D) < 1e-9 ? null : [m[3] / D, -m[1] / D, -m[2] / D, m[0] / D];
};
import { ikChain, solveIK } from '../../core/bones';
import { motionHit, type MotionHit } from './motionPath';
import { geom, imageHit, pictureRect, pointInPath, pointInStroke, type Bounds } from '../../core/geometry';
import { apply, applyV, det, ID, inv, mul, scaleOf, translate, type Mat } from '../../core/mat';
import { symbolById, symTime } from '../../core/symbolLib';
import { mkLayer } from '../../core/model';
import { numAt, stateAt } from '../../core/props';
import { ancestors, kidsOf, placeAll } from '../../core/scene';
import type { Layer, LayerState, Pt, Pt2 } from '../../core/types';
import { clamp, num } from '../../core/util';
import { ed, type Hold, type Tool } from '../../state/editor';
import { importFiles } from '../../state/importFiles';
import { useEd } from '../../state/hooks';
import { cropHandles, drawStage, pivotScreen, rotHandle, screenCorners, toScreenM } from './drawStage';

const TOOL_HINT: Partial<Record<Tool, string>> = {
  pen: 'Click to add points · click the first point to close · Enter or double-click to finish · Esc to stop',
  rect: 'Drag to draw a rectangle · hold Shift for a square',
  ellipse: 'Drag to draw an ellipse · hold Shift for a circle',
  star: 'Drag to draw a star · hold Shift to keep it even',
  text: 'Click on the stage to place a text layer',
  brush: 'Draw · hold still at the end: a neat shape · Shift: a straight line · Alt erases · New frame for frame-by-frame',
  bucket: 'Click inside a closed area to fill it with the colour · click a fill again to recolour it · Alt+click picks a colour · Gap closes small gaps in the lines',
  lasso: 'Draw a loop round part of a drawing to cut it out · drag the picked pieces to move them · Shift adds',
  dropper: 'Click anything on the stage to pick its colour (pictures too) · Shift+click gives the colour to the selected layers',
  bone: 'Drag a hand, a foot or a bone: the joints above it bend · drag the body to move the whole character · pinned parts stay put',
  hand: 'Drag to pan · Ctrl + wheel to zoom',
};

const CROP_HINT = 'Drag the handles to crop · drag inside to move the frame · Shift keeps the proportions · Enter, Esc or double-click to finish';
const EDIT_HINT = 'Drag points to reshape · double-click the outline to add a point · Del removes the selected point · Enter or Esc to finish';

type Drag =
  | { k: 'pan'; s: Pt; px: number; py: number }
  | { k: 'create'; L: Layer; w0: Pt }
  /** Pinv: artboard → parent-group space, so drags follow the mouse inside rotated / scaled groups */
  | { k: 'move'; w0: Pt; moved: boolean; starts: { L: Layer; x: number; y: number; Pinv: Mat }[]; holds?: Hold[] }
  | { k: 'scale'; L: Layer; S0: LayerState; i: number; b: Bounds; Pinv: Mat; moved: boolean; holds?: Hold[] }
  | { k: 'rot'; L: Layer; S0: LayerState; c: Pt; sign: number; prev: number; acc: number; moved: boolean; holds?: Hold[] }
  | { k: 'mesh'; L: Layer; Mi: Mat; d0: Float64Array; wts: Float64Array; g0: Pt2; A: [number, number, number, number] | null }
  | { k: 'ik'; eff: Layer; local: Pt2; chain: Layer[]; holds: Hold[]; moved: boolean }
  | { k: 'pivot'; L: Layer; M: Mat; Mi: Mat; b: Bounds }
  | { k: 'vertex'; L: Layer; i: number; Mi: Mat }
  /** h: crop handle 0–7 (see cropHandles) or 8 = move the frame */
  | { k: 'crop'; L: Layer; Mi: Mat; a0: Pt; pic: Bounds; r0: [number, number, number, number]; h: number; p0: Pt }
  | { k: 'marquee' }
  | { k: 'lasso' }
  | { k: 'weights'; L: Layer; mode: WeightMode; last: Pt }
  | { k: 'brush'; end: Sample; moved: Pt }
  | { k: 'symaxis' }
  | { k: 'erase'; last: Pt; cut: boolean }
  /** dragging on the motion path; Mi: artboard → the layer's parent space at that key */
  | { k: 'motion'; L: Layer; h: Exclude<MotionHit, { k: 'trail' }>; Mi: Mat; free: boolean };

/** Pen pressure (a mouse draws at full width). */
const pressureOf = (e: PointerEvent) => (e.pointerType === 'pen' ? Math.max(0.05, e.pressure || 0.5) : 1);

/** Space-bar state shared with the keyboard hook: hold Space + drag pans, a tap toggles playback. */
export const space = { held: false, used: false };

/** The top-most drawn (non-group) layer under artboard point (wx, wy). */
function hitLeaf(wx: number, wy: number): Layer | null {
  const pl = placeAll(ed.doc, ed.curT(), ed.swapPreview());
  for (const L of ed.doc.layers) {
    if (L.type === 'group') continue;
    const p = pl.get(L.id)!;
    if (!p.visible || p.locked) continue;
    // the camera is picked by its frame only, so what it films stays clickable
    if (L.type === 'camera') {
      const Mi = inv(p.M);
      if (Mi && pointInStroke(geom(L).path, ...apply(Mi, wx, wy), 12 / ed.ui.zoom / Math.max(scaleOf(p.M), 0.01))) return L;
      continue;
    }
    if (hitDrawn(L, p.M, p.t, wx, wy, 0)) return L;
  }
  return null;
}

/** Is (wx, wy) on what layer L draws with transform M at time t? An instance is hit through its symbol's shapes. */
function hitDrawn(L: Layer, M: Mat, t: number, wx: number, wy: number, depth: number): boolean {
  if (L.type === 'symbol') {
    const S = symbolById(L.props.symbol);
    if (!S || depth > 6) {
      const Mi = inv(M), q = Mi && apply(Mi, wx, wy);
      return !!q && Math.abs(q[0]) <= 24 && Math.abs(q[1]) <= 24;
    }
    const M2 = mul(M, translate(-S.ox, -S.oy)), pl = placeAll(S, symTime(L.props, S.duration, t));
    for (const C of S.layers) {
      if (C.type === 'group' || C.type === 'camera') continue;
      const q = pl.get(C.id)!;
      if (q.visible && hitDrawn(C, mul(M2, q.M), q.t, wx, wy, depth + 1)) return true;
    }
    return false;
  }
  const Mi = inv(M);
  if (!Mi) return false;
  const [lx, ly] = apply(Mi, wx, wy), g = geom(L);
  if (L.type === 'path' && !L.props.closed) return pointInStroke(g.path, lx, ly, Math.max(L.props.strokeWidth, 10 / ed.ui.zoom / Math.max(scaleOf(M), 0.01)));
  if (L.type === 'image') return imageHit(L, lx, ly, effWarp(ed.doc, L, t));
  return pointInPath(g.path, lx, ly);
}

/** A selected layer whose bounding box contains the point (grab a selected group between its parts). */
function hitSelected(wx: number, wy: number): Layer | null {
  const t = ed.curT();
  for (const L of ed.selLayers()) {
    if (!ed.shown(L) || ed.isLocked(L)) continue;
    const Mi = inv(ed.worldMat(L, t));
    if (!Mi) continue;
    const [lx, ly] = apply(Mi, wx, wy), b = ed.bounds(L, t);
    if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) return L;
  }
  return null;
}

/** What a click selects: the item at the current group level; `deep` (Ctrl / ⌘) picks the layer itself. */
function targetAt(wx: number, wy: number, deep = false): Layer | null {
  const leaf = hitLeaf(wx, wy);
  if (leaf) return deep ? leaf : ed.pickTarget(leaf);
  return deep ? null : hitSelected(wx, wy);
}

/** Screen positions of a path's points. */
export function pathScreenPts(L: Layer): Pt[] {
  const M = ed.worldMat(L);
  return L.props.pts.map((p) => toScreenM(M, p[0], p[1]));
}

function vertexAt(L: Layer, sx: number, sy: number) {
  const pts = pathScreenPts(L);
  for (let i = pts.length - 1; i >= 0; i--) if (Math.hypot(pts[i].x - sx, pts[i].y - sy) < 8) return i;
  return -1;
}

/** Nearest spot on the path's control polygon within `tol` screen px: where a new point would go. */
function segmentAt(L: Layer, s: Pt, tol: number): { i: number; p: Pt2 } | null {
  const pts = pathScreenPts(L), n = pts.length, segs = L.props.closed ? n : n - 1;
  let best: { i: number; u: number } | null = null, bd = tol;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const u = l2 ? clamp(((s.x - a.x) * dx + (s.y - a.y) * dy) / l2, 0, 1) : 0;
    const d = Math.hypot(a.x + dx * u - s.x, a.y + dy * u - s.y);
    if (d < bd) { bd = d; best = { i, u }; }
  }
  if (!best) return null;
  const A = L.props.pts[best.i], B = L.props.pts[(best.i + 1) % n];
  return { i: best.i + 1, p: [A[0] + (B[0] - A[0]) * best.u, A[1] + (B[1] - A[1]) * best.u] };
}

function onPathStroke(L: Layer, w: Pt) {
  const M = ed.worldMat(L), Mi = inv(M);
  if (!Mi) return false;
  const [lx, ly] = apply(Mi, w.x, w.y);
  return pointInStroke(geom(L).path, lx, ly, Math.max(L.props.strokeWidth, 12 / ed.ui.zoom / Math.max(scaleOf(M), 0.01)));
}

/** What a press at screen (sx, sy) / world w does in crop mode: a handle 0–7, 8 to move the frame, -1 outside. */
function cropHit(L: Layer, sx: number, sy: number, w: Pt) {
  const M = ed.worldMat(L), hs = cropHandles(L, M);
  for (let i = 0; i < 8; i++) if (Math.hypot(hs[i].x - sx, hs[i].y - sy) < 9) return i;
  const Mi = inv(M), pic = pictureRect(L.props);
  if (!Mi) return -1;
  const [lx, ly] = apply(Mi, w.x, w.y);
  return lx >= pic.x && lx <= pic.x + pic.w && ly >= pic.y && ly <= pic.y + pic.h ? 8 : -1;
}
const CROP_CURSOR = ['nwse-resize', 'nesw-resize', 'nwse-resize', 'nesw-resize', 'ns-resize', 'ew-resize', 'ns-resize', 'ew-resize', 'move'];

function handleAt(sx: number, sy: number): { k: 'scale'; i: number } | { k: 'rot' } | { k: 'pivot' } | null {
  if (ed.editPathLayer() || ed.cropLayer()) return null;
  const sel = ed.selLayers().filter((l) => ed.shown(l));
  if (sel.length !== 1 || ed.isLocked(sel[0])) return null;
  const cs = screenCorners(sel[0]);
  if (Math.hypot(cs[0].x - cs[2].x, cs[0].y - cs[2].y) >= 2) {
    for (let i = 0; i < 4; i++) if (Math.hypot(cs[i].x - sx, cs[i].y - sy) < 8) return { k: 'scale', i };
    const rh = rotHandle(cs).p;
    if (Math.hypot(rh.x - sx, rh.y - sy) < 9) return { k: 'rot' };
  }
  const pv = pivotScreen(sel[0]);
  return Math.hypot(pv.x - sx, pv.y - sy) < 8 ? { k: 'pivot' } : null;
}

const baseCursor = () => (space.held || ed.ui.tool === 'hand' ? 'grab' : ed.ui.weightPic ? 'crosshair' : ed.ui.tool === 'select' || (ed.ui.tool === 'bone' && ed.ui.bones.mode === 'pose') ? 'default' : 'crosshair');

/**
 * Bones tool: what a drag at (s, w) takes hold of. A bone or a part turns the joints above it (IK);
 * a part with no joint above it (the body) moves its whole top-level group instead.
 */
function ikPick(s: Pt, w: Pt): { eff: Layer; local: Pt2; chain: Layer[] } | { root: Layer } | null {
  const B = boneAt(s.x, s.y), eff = B ? B.owner : hitLeaf(w.x, w.y);
  if (!eff || ed.isLocked(eff)) return null;
  const t = ed.curT(), chain = ikChain(ed.doc, eff, t, ed.ui.bones.chain);
  if (!chain.length) {
    const root = [eff, ...ancestors(ed.doc, eff)].pop()!;
    return ed.isLocked(root) ? null : { root };
  }
  const Mi = inv(ed.worldMat(eff, t));
  return Mi ? { eff, local: apply(Mi, w.x, w.y), chain } : null;
}

export function Stage() {
  const wrap = useRef<HTMLElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const tool = useEd(() => ed.ui.tool);
  const zoom = useEd(() => ed.ui.zoom);
  const editing = useEd(() => ed.ui.editPath !== null);
  const cropping = useEd(() => ed.ui.crop !== null);
  const weighting = useEd(() => ed.ui.weightPic !== null);
  const tracing = useEd(() => ed.ui.trace !== null);
  const palOpen = useEd(() => ed.ui.palOpen);
  const [dropping, setDropping] = useState(false);

  // drop pictures (or a scene .json) anywhere on the page; on the stage they land where they are dropped
  useEffect(() => {
    const cv = cvRef.current!;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const isPart = (e: DragEvent) => !!e.dataTransfer?.types.includes(PART_MIME);
    const over = (e: DragEvent) => {
      if (isPart(e)) {
        e.preventDefault();
        e.dataTransfer!.dropEffect = 'copy';
        return;
      }
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
      setDropping(true);
    };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDropping(false); };
    const drop = (e: DragEvent) => {
      if (isPart(e)) {
        // a ready-made part, dropped where it should go
        e.preventDefault();
        const def = PARTS.find((p) => p.id === e.dataTransfer!.getData(PART_MIME)), r = cv.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top, inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
        if (def) ed.addPart(def, inside ? ed.toWorld(x, y) : undefined);
        return;
      }
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDropping(false);
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      const ruler = document.querySelector('#tl-head .in')?.getBoundingClientRect(), tl = document.getElementById('timeline')?.getBoundingClientRect();
      const onTl = ruler && tl && e.clientY >= tl.top && e.clientX >= ruler.left && e.clientX <= ruler.right;
      void importFiles([...e.dataTransfer!.files], inside ? ed.toWorld(x, y) : undefined, onTl ? ((e.clientX - ruler.left) / ruler.width) * ed.doc.duration : undefined);
    };
    addEventListener('dragover', over);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => { removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', drop); };
  }, []);

  // resize + draw loop
  useEffect(() => {
    const el = wrap.current!, cv = cvRef.current!, ctx = cv.getContext('2d')!;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      cv.width = Math.max(1, Math.round(r.width * dpr));
      cv.height = Math.max(1, Math.round(r.height * dpr));
      cv.style.width = r.width + 'px';
      cv.style.height = r.height + 'px';
      ed.setViewport(r.width, r.height, dpr);
    });
    ro.observe(el);
    let raf = 0, drawn = -1;
    const loop = () => {
      if (ed.viewVersion !== drawn) {
        drawn = ed.viewVersion;
        drawStage(ctx);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    document.fonts?.ready.then(() => ed.redraw());
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  // pointer interaction
  useEffect(() => {
    const cv = cvRef.current!;
    let drag: Drag | null = null;
    // a stroke held still at its end becomes a neat shape
    let snapTimer = 0;
    const holdToSnap = () => {
      clearTimeout(snapTimer);
      snapTimer = window.setTimeout(() => { if (ed.ui.stroke) { ed.ui.strokeSnap = true; ed.redraw(); } }, 450);
    };
    const spos = (e: { clientX: number; clientY: number }): Pt => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const updHud = () => {
      let s = Math.round(ed.ui.zoom * 100) + '%';
      if (ed.ui.mouse) {
        const w = ed.toWorld(ed.ui.mouse.x, ed.ui.mouse.y);
        s = `x ${Math.round(w.x)}  y ${Math.round(w.y)}  ·  ` + s;
      }
      if (hudRef.current) hudRef.current.textContent = s;
    };
    const marqueeSelect = () => {
      const m = ed.ui.marquee!, t = ed.curT();
      const x0 = Math.min(m.a.x, m.b.x), x1 = Math.max(m.a.x, m.b.x), y0 = Math.min(m.a.y, m.b.y), y1 = Math.max(m.a.y, m.b.y);
      const hits = kidsOf(ed.doc, m.scope).filter((L) => {
        if (!ed.shown(L) || ed.isLocked(L)) return false;
        const cs = screenCorners(L, t), xs = cs.map((p) => p.x), ys = cs.map((p) => p.y);
        return Math.max(...xs) >= x0 && Math.min(...xs) <= x1 && Math.max(...ys) >= y0 && Math.min(...ys) <= y1;
      });
      ed.setSel([...m.base, ...hits.map((L) => L.id)]);
    };
    /** The motion path of the only selected layer under screen point `s`. */
    const motionAt = (s: Pt) => {
      const L = ed.ui.sel.length === 1 ? ed.primary() : null;
      if (!L || !ed.shown(L) || ed.isLocked(L) || ed.inCamView()) return null;
      const h = motionHit(L, s.x, s.y);
      return h ? { L, h } : null;
    };
    const penClick = (w: Pt, s: Pt) => {
      const P = (ed.ui.pen ??= { pts: [] });
      if (P.pts.length > 2) {
        const f = ed.toScreen(P.pts[0][0], P.pts[0][1]);
        if (Math.hypot(f.x - s.x, f.y - s.y) < 9) { ed.finishPen(true); ed.setTool('select'); return; }
      }
      P.pts.push([num(w.x, 1), num(w.y, 1)]);
      ed.redraw();
    };

    const down = (e: PointerEvent) => {
      const s = spos(e), w = ed.toWorld(s.x, s.y);
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (e.button === 1 || ed.ui.tool === 'hand' || space.held) {
        e.preventDefault();
        cv.setPointerCapture(e.pointerId);
        drag = { k: 'pan', s, px: ed.ui.panX, py: ed.ui.panY };
        space.used = true;
        cv.style.cursor = 'grabbing';
        return;
      }
      if (e.button !== 0) return;
      if (ed.inCamView()) return ed.toast('Camera view shows the finished shot · press C (or the camera view button) to edit');
      cv.setPointerCapture(e.pointerId);
      const WL = ed.weightLayer();
      if (WL) {
        // Ctrl+click a bone: paint that one
        if (e.ctrlKey || e.metaKey) {
          const B = boneAt(s.x, s.y), j = B ? WL.props.skin.findIndex((b) => b.id === B.owner.id) : -1;
          if (j >= 0) ed.setWeightCol(j);
          else ed.toast(B ? `${WL.name} is not bound to ${B.owner.name}` : 'Ctrl+click a bone to paint it');
          return;
        }
        const mode: WeightMode = e.altKey ? 'sub' : e.shiftKey ? 'smooth' : ed.ui.wpaint.mode;
        ed.pauseIfPlaying();
        ed.begin();
        ed.dragging = true;
        drag = { k: 'weights', L: WL, mode, last: s };
        ed.weightDab(WL, s, mode);
        return;
      }
      const tool = ed.ui.tool;
      if (tool === 'pen') return penClick(w, s);
      if (tool === 'wand') return ed.wandClick(w, e.shiftKey ? 'add' : e.altKey ? 'sub' : 'new');
      if (tool === 'bucket') {
        ed.pauseIfPlaying();
        return e.altKey ? ed.dropperClick(w) : ed.bucketClick(w);
      }
      if (tool === 'dropper') return ed.dropperClick(w, e.shiftKey);
      if (tool === 'lasso') {
        const LS = ed.ui.lasso;
        if (LS) {
          // point by point: a click near the first point closes the loop
          const f = ed.toScreen(LS.pts[0][0], LS.pts[0][1]);
          if (LS.pts.length > 2 && Math.hypot(f.x - s.x, f.y - s.y) < 9) return ed.lassoFinish();
          LS.pts.push([w.x, w.y]);
          return ed.redraw();
        }
        const leaf = e.shiftKey ? null : hitLeaf(w.x, w.y);
        if (leaf && ed.ui.sel.includes(leaf.id)) {
          // drag what the lasso picked
          const t = ed.curT(), ls = ed.topSelected().filter((l) => !ed.isLocked(l));
          ed.pauseIfPlaying();
          ed.begin();
          ed.dragging = true;
          drag = { k: 'move', w0: w, moved: false, starts: ls.map((l) => ({ L: l, x: numAt(l, 'x', t), y: numAt(l, 'y', t), Pinv: inv(ed.parentMat(l, t)) ?? ID })), holds: ed.pinHolds(ls) };
          return;
        }
        if (e.shiftKey || !handleAt(s.x, s.y)) {
          ed.pauseIfPlaying();
          ed.ui.lasso = { pts: [[w.x, w.y]], add: e.shiftKey };
          if (!ed.ui.lassoPoly) drag = { k: 'lasso' };
          return ed.redraw();
        }
        // on a handle of what is picked: turn or resize it, as with Select
      }
      if (tool === 'brush') {
        ed.pauseIfPlaying();
        if (e.altKey || ed.ui.brush.erase) {
          ed.begin();
          ed.dragging = true;
          const cut = ed.ui.brush.eraseMode === 'cut';
          drag = { k: 'erase', last: w, cut };
          if (cut) ed.eraseSeg(w, w);
          else ed.eraseAt(w.x, w.y);
        } else {
          const B = ed.ui.brush, a = ed.toScreen(ed.symAxis().x, ed.symAxis().y);
          if (B.sym !== 'off' && Math.hypot(a.x - s.x, a.y - s.y) < 9) {
            drag = { k: 'symaxis' };
            return;
          }
          ed.ui.stroke = [{ x: w.x, y: w.y, p: pressureOf(e), t: e.timeStamp }];
          ed.ui.strokeSnap = false;
          drag = { k: 'brush', end: ed.ui.stroke[0], moved: s };
          holdToSnap();
        }
        ed.redraw();
        return;
      }
      if (tool === 'text') {
        const L = mkLayer('text', { x: num(w.x, 1), y: num(w.y, 1) }, ed.newName('text'));
        ed.act(() => ed.addLayer(L));
        ed.setTool('select');
        setTimeout(() => {
          const i = document.querySelector<HTMLTextAreaElement>('#insp-body textarea');
          i?.focus();
          i?.select();
        }, 60);
        return;
      }
      if (tool === 'rect' || tool === 'ellipse' || tool === 'star') {
        ed.begin();
        const L = mkLayer(tool, { x: w.x, y: w.y, w: 1, h: 1, fill: ed.nextColor() }, ed.newName(tool));
        ed.addLayer(L);
        drag = { k: 'create', L, w0: w };
        ed.dragging = true;
        return;
      }
      if (tool === 'bone' && ed.ui.bones.mode === 'draw') return ed.boneDrawClick(w);
      if (tool === 'bone') {
        const pk = ikPick(s, w);
        if (!pk) { ed.ui.selKeys.clear(); ed.setSel([]); return; }
        const t = ed.curT();
        ed.begin();
        ed.dragging = true;
        if ('root' in pk) {
          const L = pk.root;
          ed.setSel([L.id]);
          drag = { k: 'move', w0: w, moved: false, starts: [{ L, x: numAt(L, 'x', t), y: numAt(L, 'y', t), Pinv: inv(ed.parentMat(L, t)) ?? ID }], holds: ed.pinHolds([L]) };
        } else {
          ed.setSel([pk.eff.id]);
          ed.ui.ikHover = pk.chain.map((J) => J.id);
          const busy = new Set([pk.eff.id, ...pk.chain.map((J) => J.id)]);
          drag = { k: 'ik', ...pk, holds: ed.pinHolds([pk.chain[pk.chain.length - 1]], busy), moved: false };
        }
        return;
      }
      const ML = ed.meshLayer();
      if (ML) {
        const mi = meshPtAt(ML, s.x, s.y), Mi = inv(ed.worldMat(ML));
        if (mi >= 0 && Mi) {
          ed.pauseIfPlaying();
          ed.begin();
          ed.dragging = true;
          drag = { k: 'mesh', L: ML, Mi, d0: ed.warpNow(ML), wts: ed.meshWeights(ML, mi, e.altKey ? !ed.ui.meshSoft : ed.ui.meshSoft), g0: apply(Mi, w.x, w.y), A: inv2(skinLinear(ed.doc, ML, ed.curT(), mi)) };
          return;
        }
        if (hitLeaf(w.x, w.y) === ML) return;
        ed.exitMeshEdit(); // clicked elsewhere: done bending, treat it as a normal click
      }
      const CL = ed.cropLayer();
      if (CL) {
        const h = cropHit(CL, s.x, s.y, w), Mi = inv(ed.worldMat(CL)), P = CL.props;
        if (h >= 0 && Mi) {
          const p0 = apply(Mi, w.x, w.y);
          ed.begin();
          ed.dragging = true;
          drag = { k: 'crop', L: CL, Mi, a0: { x: P.ax, y: P.ay }, pic: pictureRect(P), r0: [-P.w / 2, -P.h / 2, P.w / 2, P.h / 2], h, p0: { x: p0[0], y: p0[1] } };
          return;
        }
        ed.exitCrop(); // clicked elsewhere: finish cropping and treat it as a normal click
      }
      const EL = ed.editPathLayer();
      if (EL) {
        const vi = vertexAt(EL, s.x, s.y);
        if (vi >= 0) {
          ed.selectPathPoint(vi);
          ed.begin();
          ed.dragging = true;
          drag = { k: 'vertex', L: EL, i: vi, Mi: inv(ed.worldMat(EL)) ?? ID };
          return;
        }
        const onStroke = onPathStroke(EL, w), seg = segmentAt(EL, s, onStroke ? Infinity : 10);
        if (seg || onStroke || hitLeaf(w.x, w.y) === EL) return ed.selectPathPoint(null);
        ed.exitPathEdit(); // clicked elsewhere: leave point editing and treat it as a normal click
      }
      const mh = motionAt(s);
      // a click on the route itself does nothing (a double-click there adds a key)
      if (mh?.h.k === 'trail') return;
      if (mh) {
        const { L: ML, h: H } = mh, next = ed.posKeys(ML).find((k) => k.t > H.t + 1e-4)?.t ?? H.t;
        ed.begin();
        ed.dragging = true;
        if (H.k === 'bend') ed.pairPosKeys(ML);
        if (H.k === 'key') {
          // its keys get selected, as in the timeline
          ed.ui.selKeys = new Set([...(ML.tracks.x ?? []), ...(ML.tracks.y ?? [])].filter((k) => Math.abs(k.t - H.t) < 1e-4).map((k) => k.id));
          ed.changed();
        }
        drag = { k: 'motion', L: ML, h: H as Exclude<MotionHit, { k: 'trail' }>, Mi: inv(ed.parentMat(ML, H.k === 'in' ? next : H.t)) ?? ID, free: e.altKey };
        return;
      }
      const h = handleAt(s.x, s.y);
      if (h) {
        const L = ed.selLayers().find((l) => ed.shown(l))!, S = stateAt(L, ed.curT()), PM = ed.parentMat(L);
        ed.begin();
        ed.dragging = true;
        if (h.k === 'scale') drag = { k: 'scale', L, S0: S, i: h.i, b: ed.bounds(L), Pinv: inv(PM) ?? ID, moved: false, holds: ed.pinHolds([L]) };
        else if (h.k === 'rot') {
          const c = apply(PM, S.x, S.y);
          drag = { k: 'rot', L, S0: S, c: { x: c[0], y: c[1] }, sign: det(PM) < 0 ? -1 : 1, prev: Math.atan2(w.y - c[1], w.x - c[0]), acc: 0, moved: false, holds: ed.pinHolds([L]) };
        } else {
          const M = ed.worldMat(L);
          drag = { k: 'pivot', L, M, Mi: inv(M) ?? ID, b: ed.bounds(L) };
        }
        return;
      }
      const L = targetAt(w.x, w.y, e.ctrlKey || e.metaKey);
      if (L) {
        if (e.shiftKey) {
          if (ed.ui.sel.includes(L.id)) return ed.setSel(ed.ui.sel.filter((i) => i !== L.id));
          ed.setSel([...ed.ui.sel, L.id]);
        } else if (!ed.ui.sel.includes(L.id)) ed.setSel([L.id]);
        else ed.setSel([...ed.ui.sel.filter((i) => i !== L.id), L.id]);
        const t = ed.curT();
        ed.begin();
        ed.dragging = true;
        const ls = ed.topSelected().filter((l) => !ed.isLocked(l));
        drag = {
          k: 'move', w0: w, moved: false,
          starts: ls.map((l) => ({ L: l, x: numAt(l, 'x', t), y: numAt(l, 'y', t), Pinv: inv(ed.parentMat(l, t)) ?? ID })),
          holds: ed.pinHolds(ls),
        };
        return;
      }
      const scope = ed.scope();
      if (!e.shiftKey) { ed.ui.selKeys.clear(); ed.setSel([]); }
      ed.ui.marquee = { a: s, b: s, base: e.shiftKey ? [...ed.ui.sel] : [], scope };
      drag = { k: 'marquee' };
    };

    const move = (e: PointerEvent) => {
      const s = spos(e), w = ed.toWorld(s.x, s.y);
      ed.ui.mouse = s;
      updHud();
      if (ed.ui.rulers || ed.ui.pen || ed.ui.lasso || ed.ui.boneDraw || ed.ui.weightPic || ed.ui.tool === 'brush') ed.redraw();
      if (!drag) {
        let cur = baseCursor();
        if (ed.ui.weightPic && !space.held) { cv.style.cursor = 'crosshair'; return; }
        const ML = ed.meshLayer();
        if (ML && ed.ui.tool === 'select' && !space.held) {
          const mi = meshPtAt(ML, s.x, s.y);
          cv.style.cursor = mi >= 0 ? 'move' : 'default';
          if (mi !== meshHover.i) { meshHover.i = mi; ed.redraw(); }
          return;
        }
        const CL = ed.cropLayer();
        if (CL && ed.ui.tool === 'select' && !space.held) {
          const h = cropHit(CL, s.x, s.y, w);
          cv.style.cursor = h >= 0 ? CROP_CURSOR[h] : 'default';
          if (ed.ui.hover) { ed.ui.hover = null; ed.redraw(); }
          return;
        }
        const EL = ed.editPathLayer();
        if (EL && ed.ui.tool === 'select' && !space.held) {
          cv.style.cursor = vertexAt(EL, s.x, s.y) >= 0 ? 'move' : onPathStroke(EL, w) ? 'copy' : 'default';
          if (ed.ui.hover) { ed.ui.hover = null; ed.redraw(); }
          return;
        }
        if (ed.ui.tool === 'bone' && !space.held) {
          const pk = ikPick(s, w), ids = !pk ? null : 'root' in pk ? [pk.root.id] : pk.chain.map((J) => J.id);
          if (pk) cur = 'grab';
          if (String(ids) !== String(ed.ui.ikHover)) { ed.ui.ikHover = ids; ed.redraw(); }
        }
        if (ed.ui.tool === 'select' && !space.held) {
          const h = handleAt(s.x, s.y), mh = motionAt(s);
          let L: Layer | null = null;
          if (mh) cur = mh.h.k === 'trail' ? 'copy' : mh.h.k === 'key' ? 'move' : 'pointer';
          else if (h) cur = h.k === 'rot' ? 'grab' : h.k === 'pivot' ? 'crosshair' : h.i % 2 ? 'nesw-resize' : 'nwse-resize';
          else if ((L = targetAt(w.x, w.y, e.ctrlKey || e.metaKey))) cur = 'move';
          if (L !== ed.ui.hover) { ed.ui.hover = L; ed.redraw(); }
        }
        cv.style.cursor = cur;
        return;
      }
      const d = drag;
      switch (d.k) {
        case 'weights':
          // dabs about a fifth of the brush apart, however fast the mouse goes
          if (Math.hypot(s.x - d.last.x, s.y - d.last.y) >= ed.ui.wpaint.size * 0.2) {
            d.last = s;
            ed.weightDab(d.L, s, d.mode);
          }
          break;
        case 'mesh': {
          const q = apply(d.Mi, w.x, w.y), B = meshRect(d.L.props), A = d.A;
          // on a picture bent by bones, the pointer's move is taken back through the bones' turn
          let ux = q[0] - d.g0[0], uy = q[1] - d.g0[1];
          if (A) [ux, uy] = [A[0] * ux + A[2] * uy, A[1] * ux + A[3] * uy];
          const dx = ux / B.w, dy = uy / B.h;
          const out = Float64Array.from(d.d0);
          for (let k = 0; k < d.wts.length; k++) {
            out[2 * k] += d.wts[k] * dx;
            out[2 * k + 1] += d.wts[k] * dy;
          }
          ed.setWarp(d.L, out);
          break;
        }
        case 'ik': {
          if (!d.moved) { d.moved = true; ed.pauseIfPlaying(); cv.style.cursor = 'grabbing'; }
          ed.setRotations(solveIK(ed.doc, ed.curT(), d.chain, d.eff, d.local, [w.x, w.y]));
          ed.keepPins(d.holds);
          ed.changed();
          break;
        }
        case 'brush': {
          const st = ed.ui.stroke;
          if (!st) break;
          // every pointer sample since the last event, for smooth fast strokes
          const evs = e.getCoalescedEvents?.() ?? [];
          for (const ce of evs.length ? evs : [e]) {
            const p = spos(ce), q = ed.toWorld(p.x, p.y);
            d.end = { x: q.x, y: q.y, p: pressureOf(ce), t: ce.timeStamp };
            st.push(steady(st[st.length - 1], d.end, ed.ui.brush.steady));
          }
          // Shift: a straight line from where it started
          if (e.shiftKey) st.splice(1, st.length - 1, d.end);
          // moving on (more than a few pixels): no longer held still
          if (Math.hypot(s.x - d.moved.x, s.y - d.moved.y) > 4) {
            d.moved = s;
            if (ed.ui.strokeSnap && !e.shiftKey) ed.ui.strokeSnap = false;
            holdToSnap();
          }
          ed.redraw();
          break;
        }
        case 'motion': {
          const q = apply(d.Mi, w.x, w.y);
          ed.moveMotion(d.L, d.h, [q[0], q[1]], d.free || e.altKey);
          break;
        }
        case 'erase':
          if (d.cut) {
            if (Math.hypot(w.x - d.last.x, w.y - d.last.y) * ed.ui.zoom < 1.5) break;
            ed.eraseSeg(d.last, w);
            d.last = w;
            ed.redraw();
            break;
          }
          // test along the way from the last point, so a quick swipe misses nothing
          for (let i = 1, n = Math.min(48, Math.max(1, Math.ceil(Math.hypot(w.x - d.last.x, w.y - d.last.y) / Math.max(1, ed.ui.brush.size / 3)))); i <= n; i++)
            ed.eraseAt(d.last.x + ((w.x - d.last.x) * i) / n, d.last.y + ((w.y - d.last.y) * i) / n);
          d.last = w;
          ed.redraw();
          break;
        case 'pan':
          ed.ui.panX = d.px + s.x - d.s.x;
          ed.ui.panY = d.py + s.y - d.s.y;
          ed.redraw();
          break;
        case 'create': {
          let dx = w.x - d.w0.x, dy = w.y - d.w0.y;
          if (e.shiftKey) {
            const m = Math.max(Math.abs(dx), Math.abs(dy));
            dx = Math.sign(dx || 1) * m;
            dy = Math.sign(dy || 1) * m;
          }
          Object.assign(d.L.props, { w: Math.max(1, Math.abs(dx)), h: Math.max(1, Math.abs(dy)), x: d.w0.x + dx / 2, y: d.w0.y + dy / 2 });
          ed.changed();
          break;
        }
        case 'move': {
          let dx = w.x - d.w0.x, dy = w.y - d.w0.y;
          if (!d.moved) {
            if (Math.hypot(dx, dy) * ed.ui.zoom < 3) return;
            d.moved = true;
            ed.pauseIfPlaying();
          }
          if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
          for (const o of d.starts) {
            const [px, py] = applyV(o.Pinv, dx, dy);
            ed.setProp(o.L, 'x', num(o.x + px, 1));
            ed.setProp(o.L, 'y', num(o.y + py, 1));
          }
          if (d.holds?.length) ed.keepPins(d.holds);
          ed.changed();
          break;
        }
        case 'scale': {
          if (!d.moved) { d.moved = true; ed.pauseIfPlaying(); }
          // the dragged corner follows the mouse, measured from the pivot in the parent's space
          const S0 = d.S0, q = apply(d.Pinv, w.x, w.y), r = (S0.rotation * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r);
          const dx = q[0] - S0.x, dy = q[1] - S0.y, lx = co * dx + si * dy, ly = -si * dx + co * dy, b = d.b;
          const cx = [b.x, b.x + b.w, b.x + b.w, b.x][d.i] - d.L.props.ax, cy = [b.y, b.y, b.y + b.h, b.y + b.h][d.i] - d.L.props.ay;
          let sx = Math.abs(cx) > 1e-6 ? lx / cx : S0.scaleX, sy = Math.abs(cy) > 1e-6 ? ly / cy : S0.scaleY;
          // pictures keep their proportions unless Shift is held; shapes the other way round
          if (d.L.type === 'camera' || e.shiftKey !== (d.L.type === 'image')) {
            const kx = sx / (S0.scaleX || 1e-6), ky = sy / (S0.scaleY || 1e-6), k = Math.abs(kx) > Math.abs(ky) ? kx : ky;
            sx = S0.scaleX * k;
            sy = S0.scaleY * k;
          }
          if (d.L.type === 'camera') ed.setProp(d.L, 'scaleX', num(Math.max(0.02, Math.abs(sx)), 4));
          else {
            ed.setProp(d.L, 'scaleX', num(sx, 3));
            ed.setProp(d.L, 'scaleY', num(sy, 3));
          }
          if (d.holds?.length) ed.keepPins(d.holds);
          ed.changed();
          break;
        }
        case 'rot': {
          if (!d.moved) { d.moved = true; ed.pauseIfPlaying(); }
          const a1 = Math.atan2(w.y - d.c.y, w.x - d.c.x);
          let da = a1 - d.prev;
          if (da > Math.PI) da -= Math.PI * 2;
          if (da < -Math.PI) da += Math.PI * 2;
          d.acc += da;
          d.prev = a1;
          let rot = d.S0.rotation + (d.sign * d.acc * 180) / Math.PI;
          if (e.shiftKey) rot = Math.round(rot / 15) * 15;
          ed.setProp(d.L, 'rotation', num(rot, 1));
          if (d.holds?.length) ed.keepPins(d.holds);
          ed.changed();
          break;
        }
        case 'pivot': {
          // snaps to the corners, edge middles and centre of the bounds
          const b = d.b, l = apply(d.Mi, w.x, w.y);
          let px = l[0], py = l[1];
          for (const fx of [0, 0.5, 1])
            for (const fy of [0, 0.5, 1]) {
              const x = b.x + b.w * fx, y = b.y + b.h * fy, sp = toScreenM(d.M, x, y);
              if (Math.hypot(sp.x - s.x, sp.y - s.y) < 7) { px = x; py = y; }
            }
          ed.setPivot(d.L, px, py);
          break;
        }
        case 'vertex': {
          const v = apply(d.Mi, w.x, w.y);
          let lp = { x: v[0], y: v[1] };
          if (e.shiftKey) {
            // constrain to the point's original horizontal / vertical line
            const o = d.L.props.pts[d.i];
            lp = Math.abs(lp.x - o[0]) > Math.abs(lp.y - o[1]) ? { x: lp.x, y: o[1] } : { x: o[0], y: lp.y };
          }
          ed.setPathPoint(d.i, lp.x, lp.y);
          break;
        }
        case 'crop': {
          const lp = apply(d.Mi, w.x, w.y);
          const { pic, r0, h } = d, MIN = 2;
          const dx = lp[0] - d.p0.x, dy = lp[1] - d.p0.y;
          let [l, t, r, b] = r0;
          if (h === 8) {
            const mx = clamp(dx, pic.x - r0[0], pic.x + pic.w - r0[2]), my = clamp(dy, pic.y - r0[1], pic.y + pic.h - r0[3]);
            l += mx; r += mx; t += my; b += my;
          } else {
            const L_ = [0, 3, 7].includes(h), R_ = [1, 2, 5].includes(h), T_ = [0, 1, 4].includes(h), B_ = [2, 3, 6].includes(h);
            if (L_) l = clamp(r0[0] + dx, pic.x, r0[2] - MIN);
            if (R_) r = clamp(r0[2] + dx, r0[0] + MIN, pic.x + pic.w);
            if (T_) t = clamp(r0[1] + dy, pic.y, r0[3] - MIN);
            if (B_) b = clamp(r0[3] + dy, r0[1] + MIN, pic.y + pic.h);
            if (e.shiftKey && h < 4) {
              // keep the frame's proportions, anchored at the opposite corner, inside the picture
              const ratio = (r0[2] - r0[0]) / (r0[3] - r0[1]), ax = L_ ? r : l, ay = T_ ? b : t;
              let fw = r - l, fh = b - t;
              if (fw / fh > ratio) fh = fw / ratio; else fw = fh * ratio;
              const maxW = L_ ? ax - pic.x : pic.x + pic.w - ax, maxH = T_ ? ay - pic.y : pic.y + pic.h - ay;
              const k = Math.min(1, maxW / fw, maxH / fh);
              fw *= k;
              fh *= k;
              if (L_) l = ax - fw; else r = ax + fw;
              if (T_) t = ay - fh; else b = ay + fh;
            }
          }
          ed.setCropRect(d.L, d.a0, pic, l, t, r, b);
          break;
        }
        case 'symaxis':
          ed.setSymAxis(w);
          break;
        case 'lasso': {
          const P = ed.ui.lasso?.pts, l = P?.[P.length - 1];
          if (P && l && Math.hypot(w.x - l[0], w.y - l[1]) * ed.ui.zoom > 2) {
            P.push([w.x, w.y]);
            ed.redraw();
          }
          break;
        }
        case 'marquee':
          ed.ui.marquee!.b = s;
          marqueeSelect();
          break;
      }
    };

    const up = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      ed.dragging = false;
      if (d.k === 'pan') cv.style.cursor = baseCursor();
      else if (d.k === 'create') {
        const P = d.L.props;
        if (P.w < 4 && P.h < 4) Object.assign(P, { w: 120, h: 120, x: d.w0.x, y: d.w0.y });
        Object.assign(P, { w: num(P.w, 1), h: num(P.h, 1), x: num(P.x, 1), y: num(P.y, 1) });
        ed.end();
        ed.setTool('select');
      } else if (d.k === 'marquee') ed.ui.marquee = null;
      else if (d.k === 'lasso') ed.lassoFinish();
      else if (d.k === 'brush') {
        const st = ed.ui.stroke;
        ed.ui.stroke = null;
        // the smoothing lags behind: finish the line where the pointer let go
        clearTimeout(snapTimer);
        const snap = ed.ui.strokeSnap;
        ed.ui.strokeSnap = false;
        if (st) {
          const q = st[st.length - 1];
          if (Math.hypot(d.end.x - q.x, d.end.y - q.y) > 0.5) st.push({ ...d.end, p: q.p });
          ed.commitStroke(st, snap);
        }
      } else ed.end();
      ed.changed();
    };

    // pointerdown carries no click count in Chrome, so double-clicks are handled here
    const dbl = (e: MouseEvent) => {
      const s = spos(e), w = ed.toWorld(s.x, s.y);
      if (ed.ui.tool === 'pen') {
        const P = ed.ui.pen;
        if (!P) return;
        const n = P.pts.length;
        // the second click of the double-click added a duplicate point: drop it
        if (n >= 2 && Math.hypot(P.pts[n - 1][0] - P.pts[n - 2][0], P.pts[n - 1][1] - P.pts[n - 2][1]) * ed.ui.zoom < 4) P.pts.pop();
        if (P.pts.length >= 2) { ed.finishPen(false); ed.setTool('select'); }
        return;
      }
      if (ed.ui.tool === 'bone' && ed.ui.boneDraw) return ed.finishBones();
      if (ed.ui.tool === 'lasso' && ed.ui.lasso) {
        // the double-click's second click added a point: drop it
        ed.ui.lasso.pts.pop();
        return ed.lassoFinish();
      }
      if (ed.ui.tool !== 'select' || e.shiftKey || ed.inCamView()) return;
      if (ed.cropLayer()) return ed.exitCrop();
      const EL = ed.editPathLayer();
      if (EL) {
        if (vertexAt(EL, s.x, s.y) >= 0) return;
        const seg = segmentAt(EL, s, onPathStroke(EL, w) ? Infinity : 10);
        if (seg) ed.insertPathPoint(seg.i, seg.p);
        return;
      }
      // on the motion path: a ◇ straightens its stretch, the route gets a key
      const mh = motionAt(s);
      if (mh) {
        if (mh.h.k === 'bend') ed.straightenSeg(mh.L, mh.h.t);
        else if (mh.h.k === 'trail') ed.addPosKey(mh.L, mh.h.t);
        return;
      }
      const leaf = hitLeaf(w.x, w.y);
      if (!leaf) return;
      const L = ed.pickTarget(leaf);
      if (L.type === 'group') {
        // step into the group: select the part under the mouse one level down
        const chain = [leaf, ...ancestors(ed.doc, leaf)];
        ed.ui.selKeys.clear();
        ed.setSel([chain[chain.indexOf(L) - 1].id]);
      } else if (L.type === 'path') ed.enterPathEdit(L);
      else if (L.type === 'image') ed.enterCrop(L);
      else if (L.type === 'symbol') ed.editSymbol(L.props.symbol);
    };

    const leave = () => {
      ed.ui.mouse = null;
      ed.ui.hover = null;
      ed.redraw();
      updHud();
    };

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = spos(e), k = e.deltaMode ? 33 : 1;
      if (e.ctrlKey || e.metaKey) ed.zoomAt(ed.ui.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * k)) * 0.01), s.x, s.y);
      else {
        if (e.shiftKey && !e.deltaX) ed.ui.panX -= e.deltaY * k;
        else { ed.ui.panX -= e.deltaX * k; ed.ui.panY -= e.deltaY * k; }
        ed.redraw();
      }
      updHud();
    };
    const noMenu = (e: Event) => e.preventDefault();

    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('lostpointercapture', up);
    cv.addEventListener('pointerleave', leave);
    cv.addEventListener('dblclick', dbl);
    cv.addEventListener('wheel', wheel, { passive: false });
    cv.addEventListener('contextmenu', noMenu);
    updHud();
    return () => {
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('lostpointercapture', up);
      cv.removeEventListener('pointerleave', leave);
      cv.removeEventListener('dblclick', dbl);
      cv.removeEventListener('wheel', wheel);
      cv.removeEventListener('contextmenu', noMenu);
    };
  }, []);

  useEffect(() => {
    if (cvRef.current) cvRef.current.style.cursor = baseCursor();
  }, [tool]);
  useEffect(() => {
    if (hudRef.current && !ed.ui.mouse) hudRef.current.textContent = Math.round(zoom * 100) + '%';
  }, [zoom]);

  return (
    <section id="stage" ref={wrap} aria-label="Stage">
      <canvas id="cv" ref={cvRef} />
      {(cropping || editing || TOOL_HINT[tool]) && <div id="hint" className={(tool === 'brush' || tool === 'bucket' || tool === 'dropper' || tool === 'lasso' || tool === 'bone') && !cropping && !editing ? 'below' : undefined}>{cropping ? CROP_HINT : editing ? EDIT_HINT : TOOL_HINT[tool]}</div>}
      <div id="hud" ref={hudRef} />
      {tool === 'brush' && <BrushBar />}
      {tool === 'bone' && <BoneBar />}
      {tool === 'wand' && <WandBar />}
      {tool === 'bucket' && <BucketBar />}
      {tool === 'dropper' && <DropperBar />}
      {tool === 'lasso' && <LassoBar />}
      {palOpen && (tool === 'brush' || tool === 'bucket' || tool === 'dropper') && <PalettePanel />}
      {weighting && <WeightBar />}
      {tracing && <TraceBar />}
      {dropping && <div id="dropzone">Drop pictures to add them as image layers</div>}
    </section>
  );
}
