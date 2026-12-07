import { blankDoc, demoDoc, FPS_OPTIONS, K, mkLayer, nextName, normalize, normalizeProject, PALETTE, projectOf, syncScenes, TRANSITIONS } from '../core/model';
import { transOf } from '../core/program';
import { brushLook, smoothSamples, strokeShape, type BrushKind, type Sample } from '../core/brush';
import { recognize, type ShapeName } from '../core/shapeAssist';
import { buildPart, buildPartSplit, fitOf, INTO_GROUP, PART_STYLE, type PartDef, type PartStyle } from '../core/parts';
import { TRACE_PRESETS, traceImage, type TraceOpts, type TraceResult } from '../core/trace';
import { onAssetChange, getAsset } from '../core/assets';
import { fillRegion } from '../core/fill';
import { drawPlaced } from '../core/render';
import { capsule, cutShape, inPoly, joinShapes, pieceCount, splitShape, unionShapes, type Shape } from '../core/vecErase';
import { bucketRegion, signedArea } from '../core/bucket';
import { growMask, maskCount, maskOutline, pixelsOf, shownMask, solidPiece, wandSelect, type Mask } from '../core/wand';
import { characterDoc } from '../core/demoCharacter';
import { clipAssetsReady, cloneLayers, makeClip, type Clip, type KeyItem } from '../core/clipboard';
import { bendThrough, bez, curveSeg, paramAt, posEnds, smoothHandles, splitCurve, type PosSeg, type Sp } from '../core/motion';
import { easeFn } from '../core/easing';
import { audioSig, audioTime, bufferFor, playAudio, scrubAudio, setMuted, sourceDur, stopAudio, unlockAudio } from '../core/audio';
import { frameLoudness, shapeFrames } from '../core/lipsync';
import { cropOf, geom, imageHit, localToSrc, srcToLocal, pictureRect, pointInPath, pointInStroke, type Bounds } from '../core/geometry';
import { apply, applyV, det, ID, inv, isIdentity, localMat, mul, scaleOf, type Mat } from '../core/mat';
import { activeCamera, ancestors, boundsOf, descendants, flatten, kidsOf, layerMat, lockedIn, orderLayers, parentMat, placeAll, shownChild, shownIn, treeOf, worldMat, type Placed } from '../core/scene';
import { setSymbolSource, usedBy } from '../core/symbolLib';
import { breakInstance } from '../core/symbols';
import { bonesOf, ikChain, isBone, jointPt, solveIK, tipLocal, tipWorld } from '../core/bones';
import { fmtWarp, latticePt, meshRect, parseWarp } from '../core/warp';
import { dabWeights, effWarp, paintedOk, skinWeights, storeWeights, type WeightMode } from '../core/skin';
import { animProps, EFFECT_KEYS, hasAnim, keyAt, numAt, PMAP, stateAt, valueAt } from '../core/props';
import type { Cut, SkinBone, AnimKey, Asset, AudioClip, Bz, Project, SymbolDef, Transition, Doc, Ease, Fps, Keyframe, Layer, LayerProps, Pt, Pt2, PropValue } from '../core/types';
import { bzOf, EASE_LABEL } from '../core/easing';
import { clamp, isHex, num, uid } from '../core/util';

export type Tool = 'select' | 'rect' | 'ellipse' | 'star' | 'text' | 'pen' | 'wand' | 'brush' | 'bucket' | 'dropper' | 'lasso' | 'bone' | 'hand';
/** Magic wand options: how alike pixels must be (0–100), only connected ones, and how far the outline grows (px). */
export interface WandOpts { tol: number; contiguous: boolean; grow: number }
/** A pinned part held at a point while the body above it moves. */
export interface Hold { P: Layer; local: Pt2; target: Pt2; chain: Layer[] }
/** eraseMode: cut takes the eraser's path out of strokes and fills (pieces and holes stay); whole removes every line it touches */
export interface BrushOpts {
  size: number; color: string; pressure: boolean; erase: boolean; eraseMode: 'cut' | 'whole'; steady: number; hold: number;
  kind: BrushKind;
  /** every stroke that looks like a line, circle, rectangle… is redrawn neatly */
  shapes: boolean;
  /** symmetry: mirrored across a vertical line (v), a horizontal one (h) or both */
  sym: 'off' | 'v' | 'h' | 'vh';
}
/** The Help window's language: the one picked before, else Georgian. */
function helpLang(): 'ka' | 'en' {
  try {
    const v = localStorage.getItem('ms-help-lang');
    if (v === 'ka' || v === 'en') return v;
  } catch { /* blocked */ }
  return 'ka';
}

/** Onion skin: ghosts of the moments around the playhead; mode 'keys' = the neighbouring keyframes, a number = every n frames. */
export interface OnionOpts { on: boolean; mode: 'keys' | number; count: number }
export type ExportTab = 'json' | 'svg' | 'css' | 'video' | 'game';
export interface KeyEntry { L: Layer; p: AnimKey; k: Keyframe }

export interface UIState {
  time: number;
  playing: boolean;
  tool: Tool;
  zoom: number;
  panX: number;
  panY: number;
  grid: boolean;
  rulers: boolean;
  autoKey: boolean;
  /** selected layer ids; the last one is the "primary" shown in the inspector */
  sel: string[];
  selKeys: Set<string>;
  expanded: Set<string>;
  /** groups shown collapsed in the Layers panel and timeline */
  folded: Set<string>;
  pen: { pts: Pt2[] } | null;
  /** id of the path layer whose points are being edited */
  editPath: string | null;
  /** picture whose warp mesh is being edited */
  editMesh: string | null;
  /** mesh editing: a dragged point pulls its neighbours too */
  meshSoft: boolean;
  wand: WandOpts;
  /** paint bucket: gaps in the lines up to this many screen pixels are closed (0: none) */
  bucketGap: number;
  /** the colours ready-made parts are made in */
  partStyle: PartStyle;
  /** where the symmetry mirror is (world; null: the middle of the stage) */
  symAxis: Pt | null;
  /** the stroke being drawn was held still at its end: it will become a neat shape */
  strokeSnap: boolean;
  /** the eyedropper was opened from this tool and goes back to it after one pick */
  dropBack: Tool | null;
  /** colours used lately (newest first) */
  recent: string[];
  /** the colours panel under the brush / bucket bar is open */
  palOpen: boolean;
  /** the lasso being drawn (world points): dragged freehand or clicked point by point; add: Shift, adds to the selection */
  lasso: { pts: Pt2[]; add: boolean } | null;
  /** the lasso is clicked point by point (straight sides) */
  lassoPoly: boolean;
  /** tracing a picture into shapes: the picture, the group of shapes made, the undo step it amends, what came out */
  trace: { pic: string; group: string; base: string | null; shapes: number; points: number } | null;
  traceOpts: TraceOpts;
  /** the Help window: the topic shown (null = closed); the guided tour: the step lit up; the guide's language */
  help: string | null;
  tour: { i: number; back: string | null } | null;
  helpLang: 'ka' | 'en';
  /** weight painting: the picture whose bone weights are painted, the column painted (a bone, or the last: stay still), and the brush */
  weightPic: string | null;
  weightCol: number;
  wpaint: { mode: WeightMode; size: number; strength: number };
  /** the wand's current pick: the picture, the pixels picked (before growing) and the outline path made of them */
  wandSel: { pic: string; raw: Mask; path: string | null } | null;
  /** a fill running (0 … 1), else null */
  filling: number | null;
  /** selected point index while editing a path */
  editPt: number | null;
  /** id of the image layer being cropped */
  crop: string | null;
  /** id of the selected sound clip (the inspector shows it when no layer is selected) */
  clip: string | null;
  /** silence the editor's sound (exports keep it) */
  mute: boolean;
  /** the stage shows the shot through the camera (as exported); editing on the stage pauses */
  camView: boolean;
  hover: Layer | null;
  marquee: { a: Pt; b: Pt; base: string[]; scope: string | null } | null;
  mouse: Pt | null;
  showLayers: boolean;
  showInsp: boolean;
  exportTab: ExportTab | null;
  /** the movie player (all scenes) is open */
  movie: boolean;
  brush: BrushOpts;
  /** the stroke being drawn (world units) */
  stroke: Sample[] | null;
  /** group that receives brush strokes */
  drawTarget: string | null;
  onion: OnionOpts;
  /** bones tool: how many joints a drag may turn (99 = all the way up) */
  bones: { chain: number; mode: 'pose' | 'draw' };
  /** bones being drawn: the points clicked (artboard), the bone the chain grows from, the picture to bind */
  boneDraw: { pts: Pt2[]; parent: string | null; pic: string | null } | null;
  /** bones tool: the joints the next drag would turn (highlighted) */
  ikHover: string[] | null;
  toast: { msg: string; id: number } | null;
}

const STORE_KEY = 'motion-studio.doc.v1';
const PROJECT_KEY = 'motion-studio.project.v1';
export const RULER = 20;

/** The autosaved movie (or a scene saved by an older version). */
function loadSaved(): { p: Project; s: number } | null {
  try {
    const s = localStorage.getItem(PROJECT_KEY);
    if (s) {
      const o = JSON.parse(s) as { p: unknown; s: number };
      const p = normalizeProject(o.p);
      return { p, s: clamp(Math.round(+o.s || 0), 0, p.scenes.length - 1) };
    }
    const old = localStorage.getItem(STORE_KEY);
    return old ? { p: projectOf(normalize(JSON.parse(old))), s: 0 } : null;
  } catch {
    return null;
  }
}

/**
 * Single source of truth: the scene document, editor UI state and undo history.
 * React components subscribe through hooks (see hooks.ts); the canvas redraws when `viewVersion` changes.
 */
class Editor {
  /** the movie: every scene */
  project: Project;
  /** index of the scene being edited */
  scene = 0;
  /** id of the symbol being edited, or null when editing a scene */
  symbol: string | null = null;
  /** what is being edited: the symbol open for editing, else the current scene */
  get doc(): Doc { return (this.symbol && this.symDef(this.symbol)) || this.project.scenes[this.scene]; }
  symDef = (id: string): SymbolDef | undefined => this.project.symbols.find((s) => s.id === id);
  ui: UIState;
  view = { w: 0, h: 0, dpr: 1, fitted: false };
  /** bumps (batched) on any document/UI change */
  version = 0;
  /** bumps on anything that needs a canvas redraw */
  viewVersion = 0;
  /** true while the stage is mid-drag: undo is blocked then */
  dragging = false;

  private past: string[] = [];
  private future: string[] = [];
  private pending: string | null = null;
  private listeners = new Set<() => void>();
  private timeListeners = new Set<() => void>();
  private queued = false;
  private saveTimer = 0;
  private toastSeq = 0;
  private lastFrame = -1;

  constructor() {
    const saved = loadSaved();
    this.project = saved?.p ?? projectOf(demoDoc());
    this.scene = saved?.s ?? 0;
    onAssetChange(() => this.changed());
    setSymbolSource(() => this.project.symbols);
    const first = this.doc.layers.find((l) => l.name === 'Ball') ?? this.doc.layers[0];
    let reduce = false;
    try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* old browsers */ }
    const narrow = window.innerWidth < 820;
    this.ui = {
      time: 0, playing: !reduce, tool: 'select', zoom: 1, panX: 0, panY: 0, grid: true, rulers: true, autoKey: false,
      sel: first ? [first.id] : [], selKeys: new Set(), expanded: new Set(this.doc.layers.map((l) => l.id)), folded: new Set(),
      pen: null, editPath: null, editPt: null, editMesh: null, meshSoft: true, wand: { tol: 30, contiguous: true, grow: 2 }, help: null, tour: null, helpLang: helpLang(), weightPic: null, weightCol: 0, wpaint: { mode: 'add', size: 60, strength: 0.5 }, wandSel: null, filling: null, crop: null, clip: null, mute: false, camView: false, hover: null, marquee: null, mouse: null, showLayers: !narrow, showInsp: !narrow, exportTab: null, movie: false, toast: null,
      brush: { size: 6, color: '#ffffff', pressure: true, erase: false, eraseMode: 'cut', steady: 0.45, hold: 2, kind: 'ink', shapes: false, sym: 'off' }, symAxis: null, strokeSnap: false, bucketGap: 3, partStyle: { ...PART_STYLE }, dropBack: null, recent: [], palOpen: false, lasso: null, lassoPoly: false, trace: null, traceOpts: { ...TRACE_PRESETS[2][2] }, stroke: null, drawTarget: null,
      onion: { on: false, mode: 'keys', count: 1 },
      bones: { chain: 2, mode: 'pose' }, boneDraw: null, ikHover: null,
    };
  }

  /* ---------- subscriptions ---------- */
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  subscribeTime = (f: () => void) => { this.timeListeners.add(f); return () => { this.timeListeners.delete(f); }; };
  changed = () => {
    this.viewVersion++;
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.version++;
      this.listeners.forEach((f) => f());
    });
  };
  redraw = () => { this.viewVersion++; };
  private timeChanged() {
    this.viewVersion++;
    this.timeListeners.forEach((f) => f());
  }

  /* ---------- history ---------- */
  private snap() { return JSON.stringify({ p: this.project, s: this.scene, y: this.symbol }); }
  begin = () => { if (this.pending === null) this.pending = this.snap(); };
  end = () => {
    if (this.pending === null) return;
    const s = this.snap();
    if (s !== this.pending) {
      this.past.push(this.pending);
      if (this.past.length > 200) this.past.shift();
      this.future.length = 0;
      this.autosave();
    }
    this.pending = null;
    this.changed();
  };
  act = (fn: () => void) => { this.begin(); fn(); this.end(); };
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  undo = () => {
    if (this.dragging) return;
    this.end();
    const p = this.past.pop();
    if (p === undefined) return this.toast('Nothing to undo');
    this.future.push(this.snap());
    this.restore(p);
  };
  redo = () => {
    if (this.dragging) return;
    this.end();
    const f = this.future.pop();
    if (f === undefined) return this.toast('Nothing to redo');
    this.past.push(this.snap());
    this.restore(f);
  };
  private restore(json: string) {
    const o = JSON.parse(json) as { p: Project; s: number; y?: string | null };
    const y = o.y && o.p.symbols.some((s) => s.id === o.y) ? o.y : null, moved = o.s !== this.scene || y !== this.symbol;
    this.project = o.p;
    this.scene = clamp(o.s, 0, o.p.scenes.length - 1);
    this.symbol = y;
    // undo can step back into another scene: show it
    if (moved) this.resetSceneUI();
    this.pruneSel();
    this.ui.time = Math.min(this.ui.time, this.doc.duration);
    this.timeChanged();
    this.changed();
    this.autosave();
  }
  private autosave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try { localStorage.setItem(PROJECT_KEY, JSON.stringify({ p: this.project, s: this.scene })); } catch { /* storage full or blocked */ }
    }, 400);
  }

  /* ---------- selection ---------- */
  byId = (id: string) => this.doc.layers.find((l) => l.id === id);
  selLayers = () => this.ui.sel.map(this.byId).filter((l): l is Layer => !!l);
  primary = () => {
    for (let i = this.ui.sel.length - 1; i >= 0; i--) {
      const L = this.byId(this.ui.sel[i]);
      if (L) return L;
    }
    return null;
  };
  keyIndex() {
    const m = new Map<string, KeyEntry>();
    for (const L of this.doc.layers)
      for (const p of Object.keys(L.tracks) as AnimKey[]) for (const k of L.tracks[p]!) m.set(k.id, { L, p, k });
    return m;
  }
  selKeyEntries = () => {
    const km = this.keyIndex();
    return [...this.ui.selKeys].map((id) => km.get(id)).filter((e): e is KeyEntry => !!e);
  };
  setSel = (ids: string[]) => {
    this.ui.sel = [...new Set(ids)].filter((id) => this.byId(id));
    this.ui.clip = null;
    const km = this.keyIndex();
    for (const id of [...this.ui.selKeys]) {
      const e = km.get(id);
      if (!e || !this.ui.sel.includes(e.L.id)) this.ui.selKeys.delete(id);
    }
    if (this.ui.editPath && (this.ui.sel.length !== 1 || this.ui.sel[0] !== this.ui.editPath)) this.ui.editPath = this.ui.editPt = null;
    if (this.ui.editMesh && (this.ui.sel.length !== 1 || this.ui.sel[0] !== this.ui.editMesh)) this.ui.editMesh = null;
    if (this.ui.weightPic && (this.ui.sel.length !== 1 || this.ui.sel[0] !== this.ui.weightPic)) this.ui.weightPic = null;
    if (this.ui.crop && (this.ui.sel.length !== 1 || this.ui.sel[0] !== this.ui.crop)) this.ui.crop = null;
    this.changed();
  };
  /** The group stage clicks pick inside: the parent of the current selection (null = top level). */
  scope = () => this.primary()?.parent ?? null;
  /** What a click on `leaf` selects: the item directly inside the current group, else its top-level group. */
  pickTarget = (leaf: Layer) => {
    const chain = [leaf, ...ancestors(this.doc, leaf)], scope = this.scope();
    const i = scope ? chain.findIndex((l) => l.parent === scope) : -1;
    return i >= 0 ? chain[i] : chain[chain.length - 1];
  };
  /** Ctrl+A: everything selectable at the current level. */
  selectAll = () => this.setSel(kidsOf(this.doc, this.scope()).filter((l) => shownIn(this.doc, l) && !lockedIn(this.doc, l)).map((l) => l.id));
  /** Leave the current group: select it (Esc). Returns false when already at the top level. */
  exitScope = () => {
    const s = this.scope();
    if (!s) return false;
    this.ui.selKeys.clear();
    this.setSel([s]);
    return true;
  };
  shown = (L: Layer, t = this.curT()) => shownIn(this.doc, L, t, this.swapPreview());
  isLocked = (L: Layer) => lockedIn(this.doc, L);
  worldMat = (L: Layer, t = this.curT()) => worldMat(this.doc, L, t);
  parentMat = (L: Layer, t = this.curT()) => parentMat(this.doc, L, t);
  bounds = (L: Layer, t = this.curT()) => boundsOf(this.doc, L, t, this.swapPreview());
  /**
   * Swap groups on the stage show the part that is selected (so a hidden mouth shape can be edited);
   * exports and playback values are not affected.
   */
  swapPreview = () => {
    const m = new Map<string, string>();
    // playback shows the real animation; when stopped, a selected part is shown so it can be edited
    if (this.ui.playing) return m;
    for (const L of this.selLayers()) {
      let C = L;
      for (const G of ancestors(this.doc, L)) {
        if (G.props.swapMode && !m.has(G.id)) m.set(G.id, C.id);
        C = G;
      }
    }
    return m;
  };
  toggleSel = (id: string) => this.setSel(this.ui.sel.includes(id) ? this.ui.sel.filter((i) => i !== id) : [...this.ui.sel, id]);
  /** Select keyframes `ids` of layer `lid` (timeline click). */
  selectKeys = (lid: string, ids: string[], additive: boolean) => {
    if (!this.ui.sel.includes(lid)) this.setSel(additive ? [...this.ui.sel, lid] : [lid]);
    const s = this.ui.selKeys;
    if (additive) {
      const all = ids.every((id) => s.has(id));
      ids.forEach((id) => (all ? s.delete(id) : s.add(id)));
    } else if (!ids.every((id) => s.has(id))) {
      s.clear();
      ids.forEach((id) => s.add(id));
    }
    this.changed();
  };
  clearKeySel = () => { this.ui.selKeys.clear(); this.changed(); };
  private pruneSel() {
    this.ui.sel = this.ui.sel.filter((id) => this.byId(id));
    const km = this.keyIndex();
    for (const id of [...this.ui.selKeys]) if (!km.has(id)) this.ui.selKeys.delete(id);
    if (this.ui.hover && !this.doc.layers.includes(this.ui.hover)) this.ui.hover = null;
    const ep = this.editPathLayer();
    if (!ep) this.ui.editPath = this.ui.editPt = null;
    else if (this.ui.editPt !== null && this.ui.editPt >= ep.props.pts.length) this.ui.editPt = null;
    if (!this.cropLayer()) this.ui.crop = null;
    if (this.ui.clip && !this.clipById(this.ui.clip)) this.ui.clip = null;
  }

  /* ---------- time & playback ---------- */
  frameT = (t: number) => Math.round(t * this.doc.fps) / this.doc.fps;
  /** current time snapped down to the frame grid */
  curT = () => Math.min(this.doc.duration, Math.floor(this.ui.time * this.doc.fps + 1e-6) / this.doc.fps);
  private checkFrame(force = false) {
    const f = this.curT();
    if (force || f !== this.lastFrame) {
      this.lastFrame = f;
      this.timeChanged();
    }
  }
  setTime = (t: number) => {
    this.ui.time = clamp(this.frameT(Number.isFinite(t) ? t : this.ui.time), 0, this.doc.duration);
    this.checkFrame(true);
    this.followFrame();
    if (this.ui.playing) this.syncAudio(true);
    else if (this.doc.audio.length) scrubAudio(this.doc, this.curT(), Math.max(1 / this.doc.fps, 0.06));
  };
  setPlaying = (p: boolean) => {
    if (p && !this.doc.loop && this.ui.time >= this.doc.duration - 1e-6) this.ui.time = 0;
    if (!p) this.ui.time = this.curT();
    this.ui.playing = p;
    this.changed();
    this.checkFrame(true);
    this.followFrame();
    this.syncAudio(true);
  };
  togglePlay = () => this.setPlaying(!this.ui.playing);
  pauseIfPlaying = () => { if (this.ui.playing) this.setPlaying(false); };
  stepFrame = (n: number) => { this.pauseIfPlaying(); this.setTime(this.curT() + n / this.doc.fps); };
  private keyTimes() {
    const ls = this.ui.sel.length ? this.selLayers() : this.doc.layers, s = new Set<number>();
    for (const L of ls) for (const tr of Object.values(L.tracks)) for (const k of tr!) s.add(num(k.t, 6));
    return [...s].sort((a, b) => a - b);
  }
  jumpKey = (dir: number) => {
    this.pauseIfPlaying();
    const t = this.curT(), ts = this.keyTimes(), eps = 0.5 / this.doc.fps;
    const n = dir < 0 ? [...ts].reverse().find((x) => x < t - eps) : ts.find((x) => x > t + eps);
    if (n != null) this.setTime(n);
    else this.toast(dir < 0 ? 'No earlier keyframe' : 'No later keyframe');
  };
  private audioKey = '';
  /** Start, restart or stop the sound to match playback (`force` after a seek). */
  private syncAudio(force = false) {
    if (!this.ui.playing) { stopAudio(); this.audioKey = ''; return; }
    const k = audioSig(this.doc);
    if (!force && k === this.audioKey) return;
    this.audioKey = k;
    playAudio(this.doc, this.ui.time);
  }
  /** Starts the playback clock; call once. */
  start() {
    unlockAudio(() => { if (this.ui.playing) this.syncAudio(true); });
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const ui = this.ui;
      if (ui.playing) {
        this.syncAudio();
        // while sound plays its clock leads; otherwise the frame clock does
        const at = audioTime();
        ui.time = at ?? ui.time + dt;
        if (ui.time >= this.doc.duration) {
          if (this.doc.loop) { ui.time %= this.doc.duration; if (at !== null) this.syncAudio(true); }
          else { ui.time = this.doc.duration; ui.playing = false; this.syncAudio(); this.changed(); }
        }
        this.checkFrame();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ---------- keyframes & animated properties ---------- */
  keyAt = (tr: Keyframe[] | undefined, t: number) => keyAt(tr, t, this.doc.fps);
  upsertKey(L: Layer, p: AnimKey, t: number, v: PropValue) {
    // a new position key on a bent stretch of the motion path splits the curve, so its shape stays
    if ((p === 'x' || p === 'y') && !this.keyAt(L.tracks[p], t)) this.splitPosAt(L, t);
    const tr = L.tracks[p] ?? (L.tracks[p] = []);
    const ex = this.keyAt(tr, t);
    if (ex) { ex.v = v; return ex; }
    let prev: Keyframe | null = null;
    for (const k of tr) if (k.t < t) prev = k;
    const k = PMAP[p].discrete ? K(t, v, 'hold') : K(t, v, prev ? prev.ease : 'easeInOut', prev?.bz ? [...prev.bz] : undefined);
    tr.push(k);
    tr.sort((a, b) => a.t - b.t);
    return k;
  }
  /** Writes a keyframe when the property is animated (or auto-key is on), otherwise the static value. */
  setProp(L: Layer, p: AnimKey, v: PropValue) {
    if (L.locked) return;
    const tr = L.tracks[p];
    if (tr?.length || this.ui.autoKey) {
      if (!tr?.length) (L.props as unknown as Record<string, PropValue>)[p] = v;
      this.upsertKey(L, p, this.curT(), v);
      return;
    }
    (L.props as unknown as Record<string, PropValue>)[p] = v;
  }
  private removeKey(L: Layer, p: AnimKey, k: Keyframe) {
    const tr = L.tracks[p];
    if (!tr) return;
    const i = tr.indexOf(k);
    if (i < 0) return;
    tr.splice(i, 1);
    this.ui.selKeys.delete(k.id);
    if (!tr.length) {
      (L.props as unknown as Record<string, PropValue>)[p] = k.v;
      delete L.tracks[p];
    }
  }
  private keyNow(L: Layer, p: AnimKey, t: number) {
    const v = valueAt(L, p, t);
    if (!L.tracks[p]?.length) (L.props as unknown as Record<string, PropValue>)[p] = v;
    this.upsertKey(L, p, t, v);
  }
  toggleKey = (L: Layer | undefined, p: AnimKey) => {
    if (!L || L.locked) return;
    this.act(() => {
      const t = this.curT(), ex = this.keyAt(L.tracks[p], t);
      if (ex) this.removeKey(L, p, ex);
      else this.keyNow(L, p, t);
    });
  };
  /** Add keys at `t` (double-click on a track); defaults to the animated props, else position. */
  addKeysAt = (L: Layer, props: AnimKey[] | null, t: number) => {
    if (L.locked) return;
    const ps = props ?? (animProps(L).length ? animProps(L) : (['x', 'y'] as AnimKey[]));
    this.act(() => ps.forEach((p) => this.keyNow(L, p, t)));
  };
  keySelected = () => {
    const ls = this.selLayers().filter((l) => !l.locked);
    if (!ls.length) return this.toast('Select a layer to keyframe');
    const t = this.curT();
    this.act(() => {
      for (const L of ls) {
        const ps = animProps(L);
        for (const p of ps.length ? ps : (['x', 'y'] as AnimKey[])) this.keyNow(L, p, t);
      }
    });
    this.toast(`Keyframe set at frame ${Math.round(t * this.doc.fps)}`);
  };
  deleteSelectedKeys = () => {
    const es = this.selKeyEntries();
    if (!es.length) return;
    this.act(() => { for (const e of es) if (!e.L.locked) this.removeKey(e.L, e.p, e.k); });
    this.toast(`Deleted ${es.length} keyframe${es.length > 1 ? 's' : ''}`);
  };
  easeSelected = (ease: Ease) => {
    const es = this.selKeyEntries();
    if (!es.length) return this.toast('Select keyframes first');
    this.act(() => { for (const e of es) e.k.ease = ease; });
    this.toast(`${EASE_LABEL[ease]} applied`);
  };
  clearAnim = () => {
    const t = this.curT();
    this.act(() => {
      for (const L of this.selLayers()) {
        if (L.locked) continue;
        for (const p of Object.keys(L.tracks) as AnimKey[]) (L.props as unknown as Record<string, PropValue>)[p] = valueAt(L, p, t);
        L.tracks = {};
      }
    });
    this.ui.selKeys.clear();
  };

  /** Edits on the selected keyframes (inspector "Keyframe" section). Call inside begin()/end(). */
  private editKeys(fn: (e: KeyEntry) => void) {
    for (const e of this.selKeyEntries()) if (!e.L.locked) fn(e);
    this.changed();
  }
  setKeyEase = (ease: Ease) => this.editKeys((e) => {
    const old = bzOf(e.k);
    e.k.ease = ease;
    if (ease === 'bezier') e.k.bz = [...old];
  });
  setKeyBz = (i: number, v: number) => this.editKeys((e) => {
    const bz = [...bzOf(e.k)] as Bz;
    bz[i] = i % 2 ? clamp(v, -1, 2) : clamp(v, 0, 1);
    e.k.bz = bz;
    e.k.ease = 'bezier';
  });
  setBzHandle = (h: number, x: number, y: number) => this.editKeys((e) => {
    const bz = [...bzOf(e.k)] as Bz;
    bz[h * 2] = x;
    bz[h * 2 + 1] = y;
    e.k.bz = bz;
    e.k.ease = 'bezier';
  });
  applyBzPreset = (bz: Bz) => this.act(() => this.editKeys((e) => { e.k.ease = 'bezier'; e.k.bz = [...bz]; }));
  setKeyValue = (v: PropValue) => {
    const es = this.selKeyEntries();
    if (es.length === 1 && !es[0].L.locked) { es[0].k.v = v; this.changed(); }
  };
  setKeyFrame = (frame: number) => {
    const es = this.selKeyEntries();
    if (es.length !== 1 || es[0].L.locked) return;
    const e = es[0], tr = e.L.tracks[e.p]!;
    const t = clamp(Math.round(frame), 0, Math.round(this.doc.duration * this.doc.fps)) / this.doc.fps;
    for (let i = tr.length - 1; i >= 0; i--)
      if (tr[i] !== e.k && Math.abs(tr[i].t - t) < 1e-6) { this.ui.selKeys.delete(tr[i].id); tr.splice(i, 1); }
    e.k.t = t;
    tr.sort((a, b) => a.t - b.t);
    this.changed();
  };

  /* ---------- property edits from the inspector (call inside begin()/end()) ---------- */
  setAnim = (p: AnimKey, v: PropValue) => { for (const L of this.selLayers()) this.setProp(L, p, v); this.changed(); };
  setStatic = <Key extends keyof LayerProps>(key: Key, v: LayerProps[Key]) => {
    for (const L of this.selLayers()) if (!L.locked) L.props[key] = v;
    this.changed();
  };
  renameLayer = (L: Layer, name: string) => { if (!L.locked) { L.name = name.slice(0, 60); this.changed(); } };
  setDocProp = <Key extends 'name' | 'width' | 'height' | 'background' | 'duration' | 'fps' | 'loop'>(key: Key, v: Doc[Key]) => {
    const d = this.doc;
    if (key === 'width') d.width = Math.round(clamp(v as number, 16, 4096));
    else if (key === 'height') d.height = Math.round(clamp(v as number, 16, 4096));
    else if (key === 'duration') { d.duration = clamp(num(v as number, 3), this.symbol ? Math.min(0.5, 1 / d.fps) : 0.5, 120); this.ui.time = Math.min(this.ui.time, d.duration); }
    else if (key === 'fps') d.fps = FPS_OPTIONS.includes(v as Fps) ? (v as Fps) : 30;
    else if (key === 'loop') d.loop = !!v;
    else if (key === 'name') d.name = String(v).slice(0, 80);
    else if (key === 'background' && isHex(v)) d.background = v;
    // every scene has the same size and frame rate (and a camera frame the artboard's shape)
    if (key === 'width' || key === 'height' || key === 'fps') {
      for (const s of this.project.scenes) { s.width = d.width; s.height = d.height; s.fps = d.fps; }
      syncScenes(this.project);
    }
    this.changed();
    this.checkFrame(true);
  };

  /* ---------- layers ---------- */
  newName = (type: Layer['type']) => nextName(this.doc, type);
  nextColor = () => PALETTE[this.doc.layers.length % PALETTE.length];
  addLayer = (L: Layer) => {
    this.doc.layers.unshift(L);
    this.ui.expanded.add(L.id);
    this.setSel([L.id]);
  };
  deleteLayers = () => {
    const ids = new Set(this.ui.sel);
    if (!ids.size) return;
    for (const id of [...ids]) for (const d of descendants(this.doc, id)) ids.add(d.id);
    this.act(() => { this.doc.layers = this.doc.layers.filter((l) => !ids.has(l.id)); });
    this.setSel([]);
    this.toast(`Deleted ${ids.size} layer${ids.size > 1 ? 's' : ''} · Ctrl+Z to undo`);
  };
  /** Selected layers without the ones already inside another selected group, in display order. */
  topSelected = () => {
    const sel = new Set(this.ui.sel);
    return this.doc.layers.filter((l) => sel.has(l.id) && !ancestors(this.doc, l).some((g) => sel.has(g.id)));
  };
  duplicateLayers = () => {
    const src = this.topSelected();
    if (!src.length) return;
    const out: string[] = [];
    this.act(() => {
      for (const L of src) {
        const copies = cloneLayers([L, ...descendants(this.doc, L.id)]);
        for (const C of copies) this.ui.expanded.add(C.id);
        const C = copies[0];
        C.name = (L.name + ' copy').slice(0, 60);
        C.locked = false;
        this.nudge(C, 20);
        this.doc.layers.splice(this.doc.layers.indexOf(L), 0, ...copies);
        out.push(C.id);
      }
    });
    this.setSel(out);
  };
  /** Move a layer (and its x / y keys) by d in both directions. */
  private nudge(C: Layer, d: number) {
    C.props.x += d;
    C.props.y += d;
    for (const p of ['x', 'y'] as const) for (const k of C.tracks[p] ?? []) k.v = (k.v as number) + d;
  }
  /** dir -1 brings the selection forward (towards the top of its group), +1 sends it back. */
  moveLayers = (dir: -1 | 1) => {
    const ls = this.topSelected();
    if (!ls.length) return;
    this.act(() => {
      const kids = treeOf(this.doc.layers);
      for (const sibs of kids.values()) {
        const idx = sibs.map((l, i) => (ls.includes(l) ? i : -1)).filter((i) => i >= 0).sort((a, b) => (dir < 0 ? a - b : b - a));
        for (const i of idx) {
          const j = i + dir;
          if (j < 0 || j >= sibs.length || ls.includes(sibs[j])) continue;
          [sibs[i], sibs[j]] = [sibs[j], sibs[i]];
        }
      }
      this.doc.layers = flatten(kids);
    });
  };
  /**
   * Move layer `id` before / after `target`, or into group `target` (Layers panel drag).
   * The layer keeps its place on stage when it changes group.
   */
  moveLayerTo = (id: string, target: string, where: 'before' | 'after' | 'inside') => {
    const L = this.byId(id), T = this.byId(target);
    if (!L || !T || L === T) return;
    if (T.id === L.id || ancestors(this.doc, T).includes(L)) return this.toast('A group cannot go inside itself');
    const into = where === 'inside' && T.type === 'group' ? T : null;
    const newParent = into ? into.id : T.parent ?? null;
    this.act(() => {
      if ((L.parent ?? null) !== newParent) this.reparent(L, newParent);
      const arr = this.doc.layers, block = [L, ...descendants(this.doc, L.id)];
      const rest = arr.filter((l) => !block.includes(l));
      let at = rest.indexOf(T);
      if (where === 'inside' && into) at += 1;
      else if (where === 'after') at += 1 + descendants({ ...this.doc, layers: rest }, T.id).length;
      rest.splice(at, 0, ...block);
      this.doc.layers = orderLayers(rest);
    });
    if (into) this.ui.folded.delete(into.id);
  };

  /* ---------- groups ---------- */
  /**
   * Change a layer's own transform so that it looks the same when `D` is applied in front of it
   * (D = new parent space ← old parent space). Exact for moves and uniform scaling; animated
   * position keys are converted key by key.
   */
  private rebase(L: Layer, D: Mat) {
    if (isIdentity(D)) return;
    const P = L.props, rot = (Math.atan2(D[1], D[0]) * 180) / Math.PI, sx = Math.hypot(D[0], D[1]), sy = det(D) / (sx || 1);
    const tx = L.tracks.x, ty = L.tracks.y;
    const nx = tx?.map((k) => apply(D, k.v as number, numAt(L, 'y', k.t))[0]);
    const ny = ty?.map((k) => apply(D, numAt(L, 'x', k.t), k.v as number)[1]);
    const ps = apply(D, P.x, P.y);
    tx?.forEach((k, i) => { k.v = num(nx![i], 2); });
    ty?.forEach((k, i) => { k.v = num(ny![i], 2); });
    P.x = num(ps[0], 2);
    P.y = num(ps[1], 2);
    if (Math.abs(rot) > 1e-6) {
      P.rotation = num(P.rotation + rot, 2);
      for (const k of L.tracks.rotation ?? []) k.v = num((k.v as number) + rot, 2);
    }
    if (Math.abs(sx - 1) > 1e-9 || Math.abs(sy - 1) > 1e-9) {
      P.scaleX = num(P.scaleX * sx, 4);
      P.scaleY = num(P.scaleY * sy, 4);
      for (const k of L.tracks.scaleX ?? []) k.v = num((k.v as number) * sx, 4);
      for (const k of L.tracks.scaleY ?? []) k.v = num((k.v as number) * sy, 4);
    }
  }
  /** Put `L` into group `parentId` (null = top level) without moving it on stage. Call inside begin()/end(). */
  private reparent(L: Layer, parentId: string | null) {
    const t = this.curT(), from = parentMat(this.doc, L, t);
    const P = parentId ? this.byId(parentId) : undefined, to = P ? worldMat(this.doc, P, t) : ID;
    const toInv = inv(to);
    if (toInv) this.rebase(L, mul(toInv, from));
    if (parentId) L.parent = parentId;
    else delete L.parent;
  }
  /** Ctrl+G: wrap the selection in a new group, placed where the top-most selected layer was. */
  groupSelection = (swap = false) => {
    const ls = this.topSelected();
    if (!ls.length) return this.toast(swap ? 'Select the alternatives (e.g. mouth shapes) for the swap group' : 'Select the layers to group');
    const t = this.curT(), parent = ls[0].parent ?? null, PM = ls[0].parent ? parentMat(this.doc, ls[0], t) : ID;
    const PMinv = inv(PM) ?? ID;
    // centre of everything selected, in the new group's parent space
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const L of ls) {
      const b = boundsOf(this.doc, L, t), M = mul(PMinv, worldMat(this.doc, L, t));
      for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]) {
        const p = apply(M, x, y);
        x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
      }
    }
    const G = mkLayer('group', { x: num((x0 + x1) / 2, 2), y: num((y0 + y1) / 2, 2), fill: '#99a0ab', swapMode: swap, swap: swap ? ls[0].id : '' },
      swap ? this.uniqueName('Swap') : this.newName('group'));
    if (parent) G.parent = parent;
    this.act(() => {
      this.doc.layers.splice(this.doc.layers.indexOf(ls[0]), 0, G);
      for (const L of ls) this.reparent(L, G.id);
      this.doc.layers = orderLayers(this.doc.layers);
    });
    this.ui.expanded.add(G.id);
    this.setSel([G.id]);
    this.toast(swap
      ? `Swap group with ${ls.length} part${ls.length > 1 ? 's' : ''} · pick the part to show in the inspector, ◆ keys it, [ and ] step through them`
      : `Grouped ${ls.length} layer${ls.length > 1 ? 's' : ''} · double-click the group on stage to edit inside it`);
  };

  /* ---------- swap groups ---------- */
  /** Make a swap group: from a selected group, or by grouping the selected alternatives. */
  makeSwapGroup = () => {
    const ls = this.selLayers();
    if (ls.length === 1 && ls[0].type === 'group') return this.setSwapMode(ls[0], true);
    this.groupSelection(true);
  };
  setSwapMode = (G: Layer, on: boolean) => {
    if (G.type !== 'group' || this.isLocked(G)) return;
    this.act(() => {
      G.props.swapMode = on;
      if (on && !G.props.swap) G.props.swap = kidsOf(this.doc, G.id)[0]?.id ?? '';
    });
    if (on) this.toast('Swap group: it shows one part at a time · pick which in the inspector');
  };
  /** Show child `id` of swap group `G` (writes a key when the group's Show is animated or auto-key is on). */
  showSwap = (G: Layer, id: string) => {
    if (!G.props.swapMode || this.isLocked(G)) return;
    this.act(() => this.setProp(G, 'swap', id));
  };
  /** Step the shown part of the selected swap group ([ / ]). */
  stepSwap = (dir: -1 | 1) => {
    const G = this.primary();
    if (!G?.props.swapMode) return false;
    const kids = kidsOf(this.doc, G.id);
    if (!kids.length) return true;
    const cur = shownChild(this.doc, G, this.curT()), i = Math.max(0, kids.findIndex((k) => k.id === cur));
    const next = kids[(i + dir + kids.length) % kids.length];
    this.showSwap(G, next.id);
    this.toast(`Showing ${next.name}`);
    return true;
  };
  /** Ctrl+Shift+G: dissolve the selected groups, keeping their contents where they are. */
  ungroupSelection = () => {
    const gs = this.topSelected().filter((l) => l.type === 'group');
    if (!gs.length) return this.toast('Select a group to ungroup');
    const t = this.curT(), out: string[] = [];
    let baked = false;
    this.act(() => {
      for (const G of gs) {
        const S = stateAt(G, t), D = localMat(S, G.props.ax, G.props.ay), op = S.opacity;
        if (Object.keys(G.tracks).length) baked = true;
        for (const C of kidsOf(this.doc, G.id)) {
          this.rebase(C, D);
          if (G.parent) C.parent = G.parent;
          else delete C.parent;
          if (op < 1) {
            C.props.opacity = num(C.props.opacity * op, 4);
            for (const k of C.tracks.opacity ?? []) k.v = num((k.v as number) * op, 4);
          }
          out.push(C.id);
        }
        this.doc.layers.splice(this.doc.layers.indexOf(G), 1);
      }
      this.doc.layers = orderLayers(this.doc.layers);
    });
    this.setSel(out);
    this.toast(baked ? 'Ungrouped · the group was animated: its transform at this frame was applied to the layers' : 'Ungrouped');
  };
  toggleFold = (id: string) => {
    const f = this.ui.folded;
    if (f.has(id)) f.delete(id); else f.add(id);
    this.changed();
  };
  /** Layers hidden in the panels because a group around them is folded. */
  isFolded = (L: Layer) => ancestors(this.doc, L).some((g) => this.ui.folded.has(g.id));

  /* ---------- pivot ---------- */
  /** Move the pivot of `L` to local point (ax, ay) without moving the layer on stage. Call inside begin()/end(). */
  setPivot = (L: Layer, ax: number, ay: number) => {
    if (this.isLocked(L)) return;
    const P = L.props, M = localMat(stateAt(L, this.curT()), P.ax, P.ay);
    const [dx, dy] = applyV(M, ax - P.ax, ay - P.ay);
    P.ax = num(ax, 3);
    P.ay = num(ay, 3);
    P.x = num(P.x + dx, 3);
    P.y = num(P.y + dy, 3);
    for (const k of L.tracks.x ?? []) k.v = num((k.v as number) + dx, 3);
    for (const k of L.tracks.y ?? []) k.v = num((k.v as number) + dy, 3);
    this.changed();
  };
  /** Put the pivot of each selected layer in the middle of its bounds. */
  centerPivots = () => {
    this.act(() => {
      for (const L of this.selLayers()) {
        const b = boundsOf(this.doc, L, this.curT());
        this.setPivot(L, b.x + b.w / 2, b.y + b.h / 2);
      }
    });
  };

  toggleLayerFlag = (L: Layer, flag: 'visible' | 'locked') => this.act(() => { L[flag] = !L[flag]; });
  toggleExpanded = (id: string) => {
    const e = this.ui.expanded;
    if (e.has(id)) e.delete(id); else e.add(id);
    this.changed();
  };
  toggleExpandAll = () => {
    const any = this.doc.layers.some((l) => this.ui.expanded.has(l.id));
    this.ui.expanded = new Set(any ? [] : this.doc.layers.map((l) => l.id));
    this.changed();
  };

  /* ---------- images ---------- */
  private uniqueName(base: string) {
    const names = new Set(this.doc.layers.map((l) => l.name));
    let n = base, i = 2;
    while (names.has(n)) n = `${base} ${i++}`;
    return n;
  }
  /** Add one image layer per picture, fitted inside the artboard, at `at` (default: artboard centre). */
  addImages = (assets: Asset[], at?: Pt) => {
    const d = this.doc, c = at ?? { x: d.width / 2, y: d.height / 2 };
    const ls = assets.map((a, i) => {
      const k = Math.min(1, (d.width * 0.8) / a.w, (d.height * 0.8) / a.h);
      return mkLayer('image', { asset: a.id, w: num(a.w * k, 1), h: num(a.h * k, 1), x: num(c.x + i * 24, 1), y: num(c.y + i * 24, 1) }, this.uniqueName(a.name));
    });
    this.act(() => {
      for (const L of ls) { this.doc.layers.unshift(L); this.ui.expanded.add(L.id); }
    });
    if (this.ui.tool !== 'select') this.setTool('select');
    this.setSel(ls.map((l) => l.id));
  };
  /** Size the selected images: their source pixel size, or contained in / covering the artboard (centred). */
  sizeImages = (mode: 'original' | 'fit' | 'cover') => {
    const ls = this.selLayers().filter((l) => l.type === 'image' && !l.locked);
    if (!ls.length) return;
    const d = this.doc;
    this.act(() => {
      for (const L of ls) {
        const a = getAsset(L.props.asset), cr = cropOf(L.props);
        const r = a ? (a.w * cr.w) / (a.h * cr.h) : L.props.w / Math.max(1e-6, L.props.h);
        if (mode === 'original') {
          if (!a) continue;
          L.props.w = num(a.w * cr.w, 1);
          L.props.h = num(a.h * cr.h, 1);
          continue;
        }
        const k = mode === 'fit' ? Math.min(d.width / r, d.height) : Math.max(d.width / r, d.height);
        L.props.w = num(k * r, 1);
        L.props.h = num(k, 1);
        this.setProp(L, 'x', d.width / 2);
        this.setProp(L, 'y', d.height / 2);
        this.setProp(L, 'scaleX', 1);
        this.setProp(L, 'scaleY', 1);
        this.setProp(L, 'rotation', 0);
      }
    });
  };
  /** Swap the picture of an image layer, keeping its width and the new picture's proportions. */
  replaceImage = (L: Layer, a: Asset) => {
    if (L.locked || L.type !== 'image') return;
    this.act(() => {
      Object.assign(L.props, { asset: a.id, h: num((L.props.w * a.h) / a.w, 1), cropX: 0, cropY: 0, cropW: 1, cropH: 1 });
    });
    this.toast(`Picture replaced with ${a.name}`);
  };
  /* ---------- image crop ---------- */
  /** The image layer in crop mode, if it is still there and editable. */
  cropLayer = () => {
    const id = this.ui.crop, L = id ? this.byId(id) : undefined;
    return L && L.type === 'image' && !this.isLocked(L) && this.shown(L) ? L : null;
  };
  enterCrop = (L: Layer | null = this.primary()) => {
    if (!L || L.type !== 'image') return this.toast('Select an image to crop it');
    if (this.isLocked(L)) return this.toast('Unlock the layer to crop it');
    if (!this.shown(L)) return this.toast('Show the layer to crop it');
    this.pauseIfPlaying();
    if (this.ui.tool !== 'select') this.setTool('select');
    this.ui.sel = [L.id];
    this.ui.selKeys.clear();
    this.ui.editPath = this.ui.editPt = null;
    this.ui.crop = L.id;
    this.changed();
  };
  exitCrop = () => {
    if (!this.ui.crop) return;
    this.ui.crop = null;
    this.changed();
  };
  /**
   * Crop to the box (l,t)–(r,b), in the layer's local units as they were when the gesture started (pivot `a0`,
   * whole picture at `pic`). The picture stays where it is: the box becomes the new local origin and the pivot
   * shifts with it, so position keyframes are untouched. Call inside begin()/end().
   */
  setCropRect = (L: Layer, a0: Pt, pic: Bounds, l: number, t: number, r: number, b: number) => {
    if (L.locked) return;
    const P = L.props, w = r - l, h = b - t;
    const dx = (l - pic.x) / pic.w, dy = (t - pic.y) / pic.h, dw = w / pic.w, dh = h / pic.h;
    P.cropW = num(dw, 6);
    P.cropH = num(dh, 6);
    P.cropX = num(P.flipX ? 1 - dx - dw : dx, 6);
    P.cropY = num(P.flipY ? 1 - dy - dh : dy, 6);
    P.w = num(w, 2);
    P.h = num(h, 2);
    P.ax = num(a0.x - (l + r) / 2, 3);
    P.ay = num(a0.y - (t + b) / 2, 3);
    this.changed();
  };
  /** Crop to a source rectangle given as fractions of the picture. Call inside begin()/end(). */
  cropTo = (L: Layer, src: Bounds) => {
    const P = L.props, a0 = { x: P.ax, y: P.ay }, pic = pictureRect(P);
    const w = clamp(src.w, 0.001, 1), h = clamp(src.h, 0.001, 1), x = clamp(src.x, 0, 1 - w), y = clamp(src.y, 0, 1 - h);
    const dx = P.flipX ? 1 - x - w : x, dy = P.flipY ? 1 - y - h : y;
    this.setCropRect(L, a0, pic, pic.x + dx * pic.w, pic.y + dy * pic.h, pic.x + (dx + w) * pic.w, pic.y + (dy + h) * pic.h);
  };
  /** Largest crop with on-screen aspect `ratio` (w / h), centred on the current crop and kept inside the picture. */
  cropAspect = (L: Layer, ratio: number) => {
    const S = stateAt(L, this.curT()), pic = pictureRect(L.props);
    const rl = (ratio * Math.abs(S.scaleY || 1)) / Math.abs(S.scaleX || 1);
    const w = Math.min(pic.w, pic.h * rl), h = w / rl;
    const l = clamp(-w / 2, pic.x, pic.x + pic.w - w), t = clamp(-h / 2, pic.y, pic.y + pic.h - h);
    this.act(() => this.setCropRect(L, { x: L.props.ax, y: L.props.ay }, pic, l, t, l + w, t + h));
  };
  resetCrop = (L: Layer) => this.act(() => this.cropTo(L, { x: 0, y: 0, w: 1, h: 1 }));

  /** Remove all effects (and their keyframes) from the selected layers. */
  resetEffects = () => {
    this.act(() => {
      for (const L of this.selLayers()) {
        if (L.locked) continue;
        for (const k of EFFECT_KEYS) {
          for (const kf of L.tracks[k] ?? []) this.ui.selKeys.delete(kf.id);
          delete L.tracks[k];
          L.props[k] = k === 'blur' || k === 'hue' ? 0 : 1;
        }
      }
    });
  };

  /* ---------- sound ---------- */
  clipById = (id: string) => this.doc.audio.find((c) => c.id === id);
  selClip = () => (this.ui.clip ? this.clipById(this.ui.clip) ?? null : null);
  selectClip = (id: string | null) => {
    this.ui.sel = [];
    this.ui.selKeys.clear();
    this.ui.editPath = this.ui.editPt = this.ui.crop = this.ui.editMesh = this.ui.weightPic = null;
    this.ui.clip = id && this.clipById(id) ? id : null;
    this.changed();
  };
  /** Place sounds on the timeline from `at` (default: the playhead), one after another. */
  addSounds = (assets: Asset[], at?: number) => {
    if (!assets.length) return;
    if (this.symbol) return this.toast('Sounds go on a scene: go back to the scene to add them');
    const fps = this.doc.fps;
    let t = clamp(Math.round((at ?? this.curT()) * fps) / fps, 0, Math.max(0, this.doc.duration - 1 / fps));
    const made: AudioClip[] = [];
    const D0 = this.doc.duration;
    this.act(() => {
      for (const a of assets) {
        const c: AudioClip = { id: uid(), name: a.name, asset: a.id, start: num(t, 4), offset: 0, dur: num(a.dur ?? 1, 3), volume: 1, muted: false };
        this.doc.audio.push(c);
        made.push(c);
        t += c.dur;
      }
      // the scene grows to hold the sound (up to the 120 s limit)
      const end = Math.max(...made.map((c) => c.start + c.dur));
      if (end > this.doc.duration) this.doc.duration = clamp(Math.ceil(end * 10) / 10, 0.5, 120);
    });
    this.selectClip(made[made.length - 1].id);
    const grew = this.doc.duration > D0 ? ` · scene length is now ${num(this.doc.duration, 1)}s` : '';
    this.toast(`Added ${made.length > 1 ? made.length + ' sounds' : made[0].name}${grew} · drag it on the timeline, trim its edges`);
  };
  /** Change a clip, keeping its timing valid (call inside begin/end or act). */
  setClip = (c: AudioClip, patch: Partial<Pick<AudioClip, 'name' | 'start' | 'offset' | 'dur' | 'volume' | 'muted'>>) => {
    const src = sourceDur(c), MIN = 0.05;
    if (patch.name !== undefined) c.name = String(patch.name).slice(0, 60) || c.name;
    if (patch.offset !== undefined) {
      const o = clamp(patch.offset, 0, Math.max(0, src - MIN));
      c.dur = clamp(c.dur, MIN, src - o);
      c.offset = num(o, 4);
    }
    if (patch.dur !== undefined) c.dur = num(clamp(patch.dur, MIN, Math.max(MIN, src - c.offset)), 4);
    if (patch.start !== undefined) c.start = num(clamp(patch.start, 0, this.doc.duration - 1 / this.doc.fps), 4);
    if (patch.volume !== undefined) c.volume = clamp(num(patch.volume, 3), 0, 2);
    if (patch.muted !== undefined) c.muted = !!patch.muted;
    this.changed();
  };
  deleteClip = (id = this.ui.clip) => {
    const c = id ? this.clipById(id) : null;
    if (!c) return;
    this.act(() => { this.doc.audio = this.doc.audio.filter((x) => x !== c); });
    if (this.ui.clip === c.id) this.ui.clip = null;
    this.changed();
    this.toast(`Deleted ${c.name}`);
  };
  replaceSound = (c: AudioClip, a: Asset) => {
    this.act(() => { c.asset = a.id; c.name = a.name; c.offset = 0; c.dur = num(a.dur ?? c.dur, 3); });
    this.toast(`Sound replaced with ${a.name}`);
  };
  /** Scene length = where the last sound ends. */
  fitToSound = () => {
    if (!this.doc.audio.length) return;
    const end = Math.max(...this.doc.audio.map((c) => c.start + c.dur));
    this.act(() => this.setDocProp('duration', Math.ceil(end * this.doc.fps) / this.doc.fps));
    this.toast(`Scene length is now ${num(this.doc.duration, 2)}s`);
  };
  toggleMute = () => {
    this.ui.mute = !this.ui.mute;
    setMuted(this.ui.mute);
    this.changed();
  };

  /**
   * Write swap keys on mouth group `G` from the loudness of clip `clipId`.
   * `shapes` = parts for silence, quiet, medium, loud ('' skips a level); `after` is shown when the sound ends ('' keeps what was there).
   * Keys of G inside the clip's span are replaced.
   */
  lipSync = (G: Layer, clipId: string, shapes: string[], o: { gate: number; hold: number; after: string }) => {
    const c = this.clipById(clipId), kids = new Set(kidsOf(this.doc, G.id).map((k) => k.id));
    if (!c || !G.props.swapMode || this.isLocked(G)) return;
    const buf = bufferFor(c.asset);
    if (!buf) return this.toast('The sound is still loading, try again in a moment');
    const levels = [shapes[0], ...shapes.slice(1).filter(Boolean)].filter((id) => kids.has(id));
    if (levels.length < 2 || !shapes[0]) return this.toast('Pick a part for silence and at least one for speaking');
    const fps = this.doc.fps, D = this.doc.duration;
    const f0 = Math.max(0, Math.ceil(c.start * fps - 1e-6));
    const f1 = Math.min(Math.round(D * fps), Math.floor((c.start + Math.min(c.dur, sourceDur(c) - c.offset)) * fps + 1e-6));
    if (f1 - f0 < 2) return this.toast('The sound is not inside the scene');
    const idx = shapeFrames(frameLoudness(buf, c, f0, f1, fps), levels.length, o);
    const t0 = f0 / fps, tEnd = f1 / fps, eps = 1e-6;
    let n = 0;
    this.act(() => {
      const had = !!G.tracks.swap?.length;
      const before = shownChild(this.doc, G, 0) ?? '';
      const after = o.after && kids.has(o.after) ? o.after : shownChild(this.doc, G, tEnd) ?? levels[0];
      const tr = (G.tracks.swap ?? []).filter((k) => k.t < t0 - eps || k.t > tEnd + eps);
      // with no keys before, the time ahead of the sound keeps showing the part it showed
      if (!had && t0 > eps && before) tr.push(K(0, before, 'hold'));
      let last = '';
      idx.forEach((i, j) => {
        const id = levels[i];
        if (id === last) return;
        tr.push(K(num((f0 + j) / fps, 6), id, 'hold'));
        last = id;
        n++;
      });
      if (tEnd < D - eps && after !== last) tr.push(K(num(tEnd, 6), after, 'hold'));
      tr.sort((a, b) => a.t - b.t);
      G.tracks.swap = tr;
    });
    this.ui.expanded.add(G.id);
    this.toast(`Lip sync: ${n} mouth change${n === 1 ? '' : 's'} from ${num(t0, 2)}s to ${num(tEnd, 2)}s · play it, then fix any frame with [ ] and ◆`);
  };

  /* ---------- camera ---------- */
  /** True while the stage shows the camera's shot. */
  inCamView = () => this.ui.camView && !!activeCamera(this.doc);
  /** Add the scene's camera (or select the one it has). */
  addCamera = () => {
    const ex = this.doc.layers.find((l) => l.type === 'camera');
    if (ex) {
      this.setSel([ex.id]);
      return this.toast('The scene already has a camera: it is selected');
    }
    const W = this.doc.width, H = this.doc.height;
    const L = mkLayer('camera', { x: W / 2, y: H / 2, w: W, h: H }, 'Camera');
    this.act(() => this.addLayer(L));
    this.toast('Camera added · drag its frame to pan, its corners to zoom, key it like any layer · C shows the shot');
  };
  toggleCamView = () => {
    if (!this.ui.camView && !activeCamera(this.doc)) return this.toast('Add a camera first (camera button in the toolbar)');
    this.ui.camView = !this.ui.camView;
    this.changed();
    this.toast(this.ui.camView ? 'Camera view: this is what the video shows · press C to edit again' : 'Editing view');
  };
  /** Back to the whole artboard (writes keys where the camera is animated). */
  resetCamera = (L: Layer) => {
    if (L.type !== 'camera' || this.isLocked(L)) return;
    this.act(() => {
      this.setProp(L, 'x', this.doc.width / 2);
      this.setProp(L, 'y', this.doc.height / 2);
      this.setProp(L, 'scaleX', 1);
      this.setProp(L, 'rotation', 0);
    });
  };

  /* ---------- mesh warp (pictures) ---------- */
  /** The picture whose mesh is being edited, if it is still editable. */
  meshLayer = () => {
    const id = this.ui.editMesh, L = id ? this.byId(id) : undefined;
    return L && L.type === 'image' && L.props.meshC > 0 && !this.isLocked(L) && this.shown(L) ? L : null;
  };
  /** Give a picture an n × n mesh (any warp it had is dropped) and start editing it. */
  addMesh = (L: Layer, n: number) => {
    if (L.type !== 'image' || this.isLocked(L)) return;
    this.act(() => {
      L.props.meshC = L.props.meshR = n;
      L.props.skinW = [];
      L.props.warp = '';
      delete L.tracks.warp;
    });
    this.enterMeshEdit(L);
  };
  removeMesh = (L: Layer) => {
    if (L.type !== 'image' || this.isLocked(L)) return;
    this.act(() => {
      L.props.meshC = L.props.meshR = 0;
      L.props.warp = '';
      L.props.skin = [];
      L.props.skinW = [];
      delete L.tracks.warp;
    });
    this.exitMeshEdit();
  };
  enterMeshEdit = (L: Layer | null = this.primary()) => {
    if (!L || L.type !== 'image') return this.toast('Select a picture to bend it with a mesh');
    if (this.isLocked(L)) return this.toast('Unlock the layer to bend it');
    if (!L.props.meshC) return this.addMesh(L, 4);
    if (this.ui.tool !== 'select') this.setTool('select');
    this.ui.sel = [L.id];
    this.ui.crop = this.ui.editPath = this.ui.editPt = this.ui.weightPic = null;
    this.ui.editMesh = L.id;
    this.changed();
    this.toast('Bend the picture: drag the mesh points · Soft pulls the neighbours too · Esc or W when done');
  };
  exitMeshEdit = () => {
    if (!this.ui.editMesh) return;
    this.ui.editMesh = null;
    this.changed();
  };
  /** The current warp at the playhead as numbers (zeros at rest). */
  warpNow = (L: Layer): Float64Array => {
    const n = 2 * (L.props.meshC + 1) * (L.props.meshR + 1), d = parseWarp(String(valueAt(L, 'warp', this.curT())));
    return d && d.length === n ? Float64Array.from(d) : new Float64Array(n);
  };
  /** Write a warp (a key where Warp is animated or auto-key is on). Call inside begin()/end(). */
  setWarp = (L: Layer, d: ArrayLike<number>) => { this.setProp(L, 'warp', fmtWarp(d)); this.changed(); };
  /** How much each mesh point follows when point i is dragged (soft: a falloff over about one cell). */
  meshWeights = (L: Layer, i: number, soft = this.ui.meshSoft) => {
    const c = L.props.meshC, r = L.props.meshR, n = (c + 1) * (r + 1), w = new Float64Array(n);
    const ix = i % (c + 1), iy = Math.floor(i / (c + 1));
    for (let k = 0; k < n; k++) {
      const dx = (k % (c + 1)) - ix, dy = Math.floor(k / (c + 1)) - iy;
      w[k] = k === i ? 1 : soft ? Math.exp(-(dx * dx + dy * dy) / 1.1) : 0;
    }
    return w;
  };
  resetWarp = (L: Layer) => {
    if (this.isLocked(L)) return;
    this.act(() => this.setProp(L, 'warp', ''));
  };
  setMeshSoft = (on: boolean) => { this.ui.meshSoft = on; this.changed(); };

  /* ---------- mesh bound to bones ---------- */
  /** The parts whose bones bend a picture (not the ones it already sits inside), by id → name. */
  skinParts = (L: Layer) => {
    const carry = new Set([L.id, ...ancestors(this.doc, L).map((A) => A.id)]), out = new Map<string, { name: string; carries: boolean; gone: boolean }>();
    for (const b of L.props.skin) {
      const O = this.byId(b.id);
      out.set(b.id, { name: O?.name ?? 'deleted part', carries: carry.has(b.id), gone: !O });
    }
    return out;
  };
  /**
   * Bind the picture's mesh to the bones that cross it, in the pose at the playhead (its rest pose):
   * afterwards it bends with them. Gives it a fine mesh first when it has none (or an unused coarse one).
   */
  bindSkin = (L: Layer | null = this.primary()) => {
    if (!L || L.type !== 'image') return this.toast('Select a picture to bind it to bones');
    if (this.isLocked(L)) return this.toast('Unlock the layer to bind it');
    const doc = this.doc, t = this.curT(), Wp = worldMat(doc, L, t), Wi = inv(Wp), P = L.props;
    if (!Wi) return;
    const R = meshRect(P), m = 0.08 * Math.max(Math.abs(R.w), Math.abs(R.h));
    const near = (a: Pt2, b: Pt2) => {
      for (let k = 0; k <= 24; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / 24, y = a[1] + ((b[1] - a[1]) * k) / 24;
        if (Math.hypot(Math.max(R.x - x, 0, x - R.x - R.w), Math.max(R.y - y, 0, y - R.y - R.h)) <= m) return true;
      }
      return false;
    };
    const bones = bonesOf(doc, t)
      .map((B) => ({ O: B.owner, a: apply(Wi, ...B.a), b: apply(Wi, ...B.b) }))
      .filter((x) => x.O.id !== L.id && near(x.a, x.b));
    const carry = new Set(ancestors(doc, L).map((A) => A.id));
    const moving = [...new Set(bones.filter((x) => !carry.has(x.O.id)).map((x) => x.O.name))];
    if (!moving.length)
      return this.toast('No bones cross this picture: lay it over the skeleton (parts in groups, pivots at the joints) and bind again');
    const ids = P.skin.map((b) => b.id).join(), had = paintedOk(P);
    let kept = false;
    this.act(() => {
      if (!P.meshC || (P.meshC < 6 && !P.warp && !L.tracks.warp?.length)) {
        P.meshC = P.meshR = 8;
        P.warp = '';
        delete L.tracks.warp;
      }
      P.skin = bones.map((x): SkinBone => ({ id: x.O.id, a: x.a, b: x.b, k: [...mul(inv(worldMat(doc, x.O, t)) ?? ID, Wp)] as SkinBone['k'] }));
      // painted weights stay when the same bones are bound again on the same mesh
      kept = had && ids === P.skin.map((b) => b.id).join() && paintedOk(P);
      if (!kept) P.skinW = [];
    });
    if (this.ui.weightPic === L.id && !paintedOk(P)) this.ui.weightCol = Math.min(this.ui.weightCol, P.skin.length);
    this.toast(`Bound to ${moving.join(', ')} · turn ${moving.length > 1 ? 'them' : 'it'} and the picture bends · this pose is its rest pose${had ? (kept ? ' · painted weights kept' : ' · painted weights reset (other bones)') : ''}`);
  };
  unbindSkin = (L: Layer, id?: string) => {
    if (this.isLocked(L)) return;
    const P = L.props, j = id ? P.skin.findIndex((b) => b.id === id) : -1;
    this.act(() => {
      if (j >= 0 && paintedOk(P)) {
        // painted weights lose that bone's column; what it had goes to the rest of the row
        const k = P.skin.length + 1, n = P.skinW.length / k, out: number[] = [];
        for (let i = 0; i < n; i++) {
          const row = P.skinW.slice(i * k, i * k + k);
          row.splice(j, 1);
          const s = row.reduce((a, b) => a + b, 0);
          if (s > 1e-9) for (let q = 0; q < row.length; q++) row[q] /= s;
          else row[row.length - 1] = 1;
          out.push(...row);
        }
        P.skinW = storeWeights(out);
      } else if (!id || j >= 0) P.skinW = [];
      P.skin = id ? P.skin.filter((b) => b.id !== id) : [];
    });
    if (!P.skin.length) this.stopWeights();
    else if (this.ui.weightPic === L.id) this.ui.weightCol = Math.min(this.ui.weightCol, P.skin.length);
  };
  setSkinReach = (L: Layer, v: number) => {
    if (this.isLocked(L)) return;
    this.act(() => { L.props.skinReach = v; });
  };
  setSkinBlend = (L: Layer, v: number) => {
    if (this.isLocked(L)) return;
    this.act(() => { L.props.skinBlend = v; });
  };

  /* ---------- painting bone weights ---------- */
  /** The picture whose weights are being painted, while it still can be. */
  weightLayer = () => {
    const id = this.ui.weightPic, L = id ? this.byId(id) : undefined;
    return L && L.type === 'image' && L.props.skin.length && L.props.meshC > 0 && !this.isLocked(L) && this.shown(L) ? L : null;
  };
  /** Paint how much each part of a bound picture follows each bone (starting from the worked-out weights). */
  startWeights = (L: Layer | null = this.primary()) => {
    if (!L || L.type !== 'image' || !L.props.skin.length) return this.toast('Bind a picture to bones first (Mesh › Bones), then paint its weights');
    if (this.isLocked(L)) return this.toast('Unlock the layer to paint its weights');
    if (this.ui.tool !== 'select') this.setTool('select');
    this.ui.sel = [L.id];
    this.ui.crop = this.ui.editPath = this.ui.editPt = this.ui.editMesh = null;
    this.ui.weightPic = L.id;
    const carry = new Set(ancestors(this.doc, L).map((A) => A.id)), j = L.props.skin.findIndex((b) => !carry.has(b.id) && this.byId(b.id));
    this.ui.weightCol = this.ui.weightCol < L.props.skin.length + 1 && this.ui.weightCol > 0 ? this.ui.weightCol : Math.max(0, j);
    this.changed();
    this.toast('Paint where the picture follows the bone: red = fully, blue = not at all · Alt takes away · Shift smooths · Ctrl+click a bone to pick it · Esc when done');
  };
  stopWeights = () => {
    if (!this.ui.weightPic) return;
    this.ui.weightPic = null;
    this.changed();
  };
  setWeightCol = (j: number) => { this.ui.weightCol = j; this.changed(); };
  setWeightBrush = (patch: Partial<UIState['wpaint']>) => { Object.assign(this.ui.wpaint, patch); this.changed(); };
  /** Screen positions of a picture's mesh points as shown now (bent by its bones). */
  meshOnScreen = (L: Layer): Pt[] => {
    const P = L.props, t = this.curT(), warp = effWarp(this.doc, L, t), M = this.worldMat(L, t), n = (P.meshC + 1) * (P.meshR + 1);
    return Array.from({ length: n }, (_, i) => {
      const q = apply(M, ...latticePt(P, warp, i));
      return this.toScreen(q[0], q[1]);
    });
  };
  /** One dab of the weight brush at screen point s. Call inside begin()/end(). */
  weightDab = (L: Layer, s: Pt, mode: WeightMode) => {
    const P = L.props, R = this.ui.wpaint.size, pts = this.meshOnScreen(L), infl = new Float64Array(pts.length);
    let any = false;
    pts.forEach((p, i) => {
      const d = Math.hypot(p.x - s.x, p.y - s.y) / R;
      if (d < 1) { infl[i] = (1 - d * d) * (1 - d * d); any = true; }
    });
    if (!any) return;
    const col = Math.min(this.ui.weightCol, P.skin.length), f = this.ui.wpaint.strength * (mode === 'smooth' ? 0.6 : 0.3);
    P.skinW = storeWeights(dabWeights(P, skinWeights(P), col, infl, mode, f));
    this.changed();
  };
  /** Back to the weights worked out from the distances. */
  resetWeights = (L: Layer) => {
    if (this.isLocked(L) || !L.props.skinW.length) return;
    this.act(() => { L.props.skinW = []; });
    this.toast('Weights worked out from the bones again (Blend and Reach apply)');
  };

  /* ---------- cut out (pictures) ---------- */
  /** A closed outline drawn with the pen: the selected (or else the last) closed path. */
  cutPathLayer = (): Layer | null => {
    const ok = (l: Layer | null | undefined) => !!l && l.type === 'path' && l.props.closed && l.props.pts.length >= 3;
    const P = this.primary();
    return ok(P) ? P : this.selLayers().find(ok) ?? null;
  };
  /** The picture a path outlines: a selected picture, else the top one under the middle of the outline. */
  cutTarget = (path: Layer): Layer | null => {
    const t = this.curT(), M = worldMat(this.doc, path, t), pts = path.props.pts.map(([x, y]) => apply(M, x, y));
    const c = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    const pics = this.doc.layers.filter((l) => l.type === 'image' && l.id !== path.id && this.shown(l) && !this.isLocked(l));
    const sel = pics.find((l) => this.ui.sel.includes(l.id));
    if (sel) return sel;
    const inside = (l: Layer, x: number, y: number) => {
      const Mi = inv(worldMat(this.doc, l, t)), q = Mi && apply(Mi, x, y);
      return !!q && imageHit(l, q[0], q[1]);
    };
    // the top picture under the middle, else the one most of the outline lies on
    return pics.find((l) => inside(l, c[0], c[1]))
      ?? pics.map((l) => ({ l, n: pts.filter((p) => inside(l, p[0], p[1])).length })).filter((o) => o.n).sort((a, b) => b.n - a.n)[0]?.l ?? null;
  };
  /**
   * Cut the picture along a closed pen outline: the part inside becomes a layer of its own (same picture, same
   * place, same animation, its pivot in its middle); `keep` leaves the picture whole, else the part leaves a hole.
   */
  cutOut = (keep = false) => {
    const path = this.cutPathLayer();
    if (!path) return this.toast('Draw a closed outline with the pen (P) around the part, then cut');
    const img = this.cutTarget(path);
    if (!img) return this.toast('The outline is not over a picture');
    const t = this.curT(), cut = this.cutOf(path, img);
    if (!cut) return;
    const P = img.props;
    const [part] = cloneLayers([img]);
    part.name = (/^Path \d+$/.test(path.name) ? `${img.name.replace(/ part( \d+)?$/, '')} part` : path.name).slice(0, 60);
    part.name = this.uniqueName(part.name);
    part.props.clips = [...P.clips.map((c) => ({ p: c.p.map((q): Pt2 => [q[0], q[1]]), s: c.s })), cut];
    part.locked = false;
    this.act(() => {
      this.doc.layers = this.doc.layers.filter((l) => l.id !== path.id);
      this.doc.layers.splice(this.doc.layers.indexOf(img), 0, part);
      if (!keep) P.holes = [...P.holes, cut];
      const b = boundsOf(this.doc, part, t);
      if (b.w && b.h) this.setPivot(part, num(b.x + b.w / 2, 2), num(b.y + b.h / 2, 2));
    });
    this.ui.expanded.add(part.id);
    this.setSel([part.id]);
    this.toast(keep
      ? `Copied out "${part.name}" · the picture stays whole underneath`
      : `Cut out "${part.name}" · drag its pivot (⊕) to the joint, e.g. a shoulder, then rotate · Fill holes (the picture's inspector) paints in what was behind it`);
  };
  /** A closed path as an outline of picture `img` (source fractions). */
  cutOf = (path: Layer, img: Layer): Cut | null => {
    const t = this.curT(), Mp = worldMat(this.doc, path, t), Mi = inv(worldMat(this.doc, img, t));
    if (!Mi) return null;
    return { p: path.props.pts.map(([x, y]): Pt2 => {
      const w = apply(Mp, x, y), l = apply(Mi, w[0], w[1]), s = localToSrc(img.props, l[0], l[1]);
      return [num(s[0], 5), num(s[1], 5)];
    }), s: path.props.smooth };
  };

  /* ---------- filling (content-aware) ---------- */
  /** Fill spots of a picture from around them; the picture then shows the filled copy. */
  private fillPic = async (L: Layer, cuts: Cut[], after: () => void, what: string) => {
    if (this.ui.filling !== null) return this.toast('A fill is still running');
    const a0 = L.props.asset;
    this.ui.filling = 0;
    this.toast(`${what}… 0%`);
    let shown = 0;
    try {
      const b = await fillRegion(a0, cuts, (f) => {
        this.ui.filling = f;
        if (f - shown >= 0.1) { shown = f; this.toast(`${what}… ${Math.round(f * 100)}%`); }
        else this.changed();
      });
      if (!b) return this.toast('The picture is not loaded yet: try again in a moment');
      const L2 = this.byId(L.id);
      if (!L2 || L2.props.asset !== a0) return this.toast('The picture changed meanwhile: fill again');
      this.act(() => {
        L2.props.asset = b.id;
        after();
      });
      this.toast(`${what}: done · Ctrl+Z brings the old picture back`);
    } finally {
      this.ui.filling = null;
      this.changed();
    }
  };
  /** Paint in what was behind the parts cut out of a picture (its holes close, filled). */
  fillHoles = (L: Layer | null = this.primary()) => {
    if (!L || L.type !== 'image' || this.isLocked(L)) return;
    if (!L.props.holes.length) return this.toast('This picture has no holes: cut a part out of it first');
    const holes = L.props.holes;
    return this.fillPic(L, holes, () => { const X = this.byId(L.id); if (X) X.props.holes = []; }, 'Filling the holes');
  };
  /** Remove what a closed outline covers from the picture under it, filled in from around it. */
  eraseUnder = (path: Layer | null = this.cutPathLayer()) => {
    if (!path) return this.toast('Draw a closed outline (pen or magic wand) around what to remove');
    const img = this.cutTarget(path);
    if (!img) return this.toast('The outline is not over a picture');
    const cut = this.cutOf(path, img);
    if (!cut) return;
    return this.fillPic(img, [cut], () => {
      this.doc.layers = this.doc.layers.filter((l) => l.id !== path.id);
      if (this.ui.wandSel?.path === path.id) this.ui.wandSel = null;
      this.ui.sel = [img.id];
    }, 'Erasing');
  };

  /* ---------- magic wand ---------- */
  setWand = (patch: Partial<WandOpts>) => {
    const o = this.ui.wand;
    if (patch.tol !== undefined) o.tol = clamp(Math.round(patch.tol), 0, 100);
    if (patch.contiguous !== undefined) o.contiguous = !!patch.contiguous;
    if (patch.grow !== undefined) o.grow = clamp(Math.round(patch.grow), -20, 40);
    this.changed();
    if (patch.grow !== undefined && this.ui.wandSel) this.wandOutline();
  };
  /** The top picture under artboard point w that can be cut. */
  pictureAt = (w: Pt): Layer | null => {
    const t = this.curT();
    for (const L of this.doc.layers) {
      if (L.type !== 'image' || !this.shown(L) || this.isLocked(L)) continue;
      const Mi = inv(worldMat(this.doc, L, t)), q = Mi && apply(Mi, w.x, w.y);
      if (q && imageHit(L, q[0], q[1])) return L;
    }
    return null;
  };
  /**
   * Magic wand click at artboard point w: pick the pixels of the picture there that look like it (new pick),
   * add them to the pick, or take them away. The pick becomes a closed outline the cut-out tools use.
   */
  wandClick = (w: Pt, mode: 'new' | 'add' | 'sub') => {
    const S = this.ui.wandSel, same = S && this.byId(S.pic) ? this.byId(S.pic)! : null;
    const L = mode !== 'new' && same ? same : this.pictureAt(w);
    if (!L) return this.toast('Click a picture: the wand picks the pixels that look like the one you click');
    const img = pixelsOf(L.props.asset);
    if (!img) return this.toast('The picture is still loading: click again in a moment');
    const Mi = inv(worldMat(this.doc, L, this.curT()));
    if (!Mi) return;
    const q = apply(Mi, w.x, w.y), s = localToSrc(L.props, q[0], q[1]);
    const o = this.ui.wand, pick = wandSelect(img, s[0] * img.width, s[1] * img.height, Math.round(o.tol * 2.55), o.contiguous, shownMask(L.props, img.width, img.height));
    let raw = pick;
    if (mode !== 'new' && S && S.pic === L.id) {
      const m = new Uint8Array(pick.m.length);
      for (let i = 0; i < m.length; i++) m[i] = mode === 'add' ? S.raw.m[i] | pick.m[i] : S.raw.m[i] & (1 - pick.m[i]);
      raw = { w: pick.w, h: pick.h, m };
    } else if (mode === 'sub') return this.toast('Alt+click takes pixels away from the current pick: pick something first');
    // the wand's last outline (if it is still there) gives way to the new one
    this.ui.wandSel = { pic: L.id, raw, path: S?.path ?? null };
    this.wandOutline();
  };
  /** Pick the opposite: everything of the picture the pick left out (click the background, invert: the figure). */
  wandInvert = () => {
    const S = this.ui.wandSel, L = S && this.byId(S.pic);
    if (!S || !L) return this.toast('Pick something with the wand first');
    const shown = shownMask(L.props, S.raw.w, S.raw.h), m = new Uint8Array(S.raw.m.length);
    for (let i = 0; i < m.length; i++) m[i] = shown.m[i] & (1 - S.raw.m[i]);
    S.raw = { w: S.raw.w, h: S.raw.h, m };
    this.wandOutline();
  };
  /** Turn the wand's pick into its outline path (replacing the last one). */
  wandOutline = () => {
    const S = this.ui.wandSel, L = S && this.byId(S.pic);
    if (!S || !L) return;
    const M = solidPiece(growMask(S.raw, this.ui.wand.grow));
    const old = S.path ? this.byId(S.path) : undefined;
    if (!maskCount(M)) {
      if (old) this.act(() => { this.doc.layers = this.doc.layers.filter((l) => l !== old); });
      S.path = null;
      return this.toast('Nothing picked there: raise the tolerance, or click another spot');
    }
    const Mw = worldMat(this.doc, L, this.curT());
    const pts = maskOutline(M).map(([u, v]): Pt2 => {
      const l = srcToLocal(L.props, u, v), p = apply(Mw, l[0], l[1]);
      return [num(p[0], 2), num(p[1], 2)];
    });
    if (pts.length < 3) return;
    const path = this.pathFrom(pts, true);
    path.props.opacity = 0.45;
    if (old) path.name = old.name;
    this.act(() => {
      if (old) this.doc.layers = this.doc.layers.filter((l) => l !== old);
      this.addLayer(path);
    });
    S.path = path.id;
    this.ui.sel = [path.id];
    this.changed();
    const n = Math.round((100 * maskCount(M)) / Math.max(1, maskCount(shownMask(L.props, M.w, M.h))));
    this.toast(`Picked ${n}% of ${L.name} · Shift+click adds, Alt+click takes away · X cuts it out, Shift+X copies it`);
  };
  /** Undo a cut on a picture: show it whole again (`clips`) or close its holes. */
  clearCut = (L: Layer, what: 'clips' | 'holes') => {
    if (L.type !== 'image' || this.isLocked(L) || !L.props[what].length) return;
    this.act(() => { L.props[what] = []; });
  };

  /* ---------- bones ---------- */
  setBoneChain = (n: number) => { this.ui.bones.chain = n; this.changed(); };

  /* ---------- drawing bones ---------- */
  /** Pose: drag bones to bend; Draw: click joint after joint to draw new bones. */
  setBoneMode = (m: 'pose' | 'draw') => {
    if (this.ui.boneDraw && m === 'pose') this.finishBones();
    this.ui.bones.mode = m;
    if (this.ui.tool !== 'bone') this.setTool('bone');
    this.changed();
    if (m === 'draw')
      this.toast('Draw bones: click the shoulder, the elbow, the wrist… · double-click or Enter ends · start on a joint to branch from it');
  };
  /** Joints of drawn bones a click snaps to (their pivot and far end, on the artboard). */
  boneSnaps = () => {
    const t = this.curT(), out: { p: Pt2; L: Layer; end: 'base' | 'tip' }[] = [];
    for (const L of this.doc.layers) {
      if (!isBone(L) || !this.shown(L)) continue;
      out.push({ p: jointPt(this.doc, L, t), L, end: 'base' }, { p: tipWorld(this.doc, L, t), L, end: 'tip' });
    }
    return out;
  };
  /** Bones tool, Draw: a click adds a joint (snapping to the joints of drawn bones within a few screen pixels). */
  boneDrawClick = (w: Pt) => {
    const snap = this.boneSnaps().map((s) => ({ ...s, d: Math.hypot(s.p[0] - w.x, s.p[1] - w.y) * this.ui.zoom })).filter((s) => s.d < 10).sort((a, b) => a.d - b.d)[0];
    const p: Pt2 = snap ? [snap.p[0], snap.p[1]] : [num(w.x, 1), num(w.y, 1)];
    const D = this.ui.boneDraw;
    if (!D) {
      const P = this.primary();
      // on the far end of a bone: the chain grows from it; on its pivot: a branch beside it
      const parent = snap ? (snap.end === 'tip' ? snap.L.id : snap.L.parent ?? null) : null;
      this.ui.boneDraw = { pts: [p], parent, pic: P && P.type === 'image' ? P.id : null };
    } else {
      const last = D.pts[D.pts.length - 1];
      if (Math.hypot(last[0] - p[0], last[1] - p[1]) * this.ui.zoom < 4) return this.finishBones();
      D.pts.push(p);
    }
    this.redraw();
  };
  undoBonePoint = () => {
    const D = this.ui.boneDraw;
    if (!D) return;
    D.pts.pop();
    if (!D.pts.length) this.ui.boneDraw = null;
    this.redraw();
  };
  /**
   * Make the bones drawn: a chain of groups, each turning at its joint and reaching to the next, the first one
   * hung from the bone it started on. The picture under them (or the one selected) is bound to them.
   */
  finishBones = () => {
    const D = this.ui.boneDraw;
    this.ui.boneDraw = null;
    this.redraw();
    if (!D || D.pts.length < 2) return;
    const t = this.curT(), made: Layer[] = [];
    let parent = D.parent && this.byId(D.parent) ? D.parent : null;
    let n = 1;
    while (this.doc.layers.some((l) => l.name === `Bone ${n}`)) n++;
    this.act(() => {
      for (let i = 0; i + 1 < D.pts.length; i++) {
        const PL = parent ? this.byId(parent)! : null, PM = PL ? worldMat(this.doc, PL, t) : ID, Pi = inv(PM) ?? ID;
        const a = apply(Pi, ...D.pts[i]), b = apply(Pi, ...D.pts[i + 1]);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.5) continue;
        const B = mkLayer('group', { x: num(a[0], 2), y: num(a[1], 2), ax: 0, ay: 0, boneX: num(b[0] - a[0], 2), boneY: num(b[1] - a[1], 2) }, `Bone ${n++}`);
        B.parent = parent ?? undefined;
        this.doc.layers.unshift(B);
        this.ui.expanded.add(B.id);
        made.push(B);
        parent = B.id;
      }
      this.doc.layers = orderLayers(this.doc.layers);
    });
    if (!made.length) return;
    this.ui.bones.mode = 'pose';
    // the picture to bind: the one selected when drawing began, else the top one most joints lie on
    let pic = D.pic ? this.byId(D.pic) ?? null : null;
    if (!pic) {
      const mids = D.pts.slice(1).map((q, i): Pt => ({ x: (q[0] + D.pts[i][0]) / 2, y: (q[1] + D.pts[i][1]) / 2 }));
      const count = new Map<Layer, number>();
      for (const m of [...mids, ...D.pts.map((q): Pt => ({ x: q[0], y: q[1] }))]) {
        const L = this.pictureAt(m);
        if (L) count.set(L, (count.get(L) ?? 0) + 1);
      }
      pic = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    }
    this.setSel([made[made.length - 1].id]);
    if (pic) {
      this.bindSkin(pic);
      this.setSel([made[made.length - 1].id]);
      if (pic.props.skin.length) {
        this.toast(`${made.length} bone${made.length > 1 ? 's' : ''} drawn and ${pic.name} bound to them · drag a bone to bend it (Pose) · the picture's Mesh › Bones has the settings`);
        return;
      }
    }
    this.toast(`${made.length} bone${made.length > 1 ? 's' : ''} drawn · to bend a picture with them: select it, then Mesh › Bones › Bind to bones`);
  };
  /** Write the rotations an IK solve found (keys where rotation is animated or auto-key is on). */
  setRotations = (over: ReadonlyMap<string, number>) => {
    const t = this.curT();
    for (const [id, v] of over) {
      const J = this.byId(id);
      if (J && Math.abs(numAt(J, 'rotation', t) - v) > 0.005) this.setProp(J, 'rotation', num(v, 2));
    }
  };
  /**
   * Pins under the parts about to change: each keeps its far end where it is now,
   * bending the joints between it and what moves (never the joints in `busy`).
   */
  pinHolds = (changed: Layer[], busy: ReadonlySet<string> = new Set()): Hold[] => {
    const doc = this.doc, t = this.curT(), ids = new Set(changed.map((l) => l.id));
    const above = new Set(changed.flatMap((C) => ancestors(doc, C).map((a) => a.id)));
    const out: Hold[] = [];
    for (const P of doc.layers) {
      if (!P.props.pin || ids.has(P.id) || busy.has(P.id) || !this.shown(P) || this.isLocked(P)) continue;
      if (!ancestors(doc, P).some((a) => ids.has(a.id))) continue;
      const chain = ikChain(doc, P, t, 4, (J) => !ids.has(J.id) && !above.has(J.id) && !busy.has(J.id));
      if (chain.length) out.push({ P, local: tipLocal(doc, P, t), target: tipWorld(doc, P, t), chain });
    }
    return out;
  };
  /** Bend the pinned limbs back to their pins (during a drag, after the move). */
  keepPins = (holds: Hold[]) => {
    const t = this.curT();
    for (const h of holds) this.setRotations(solveIK(this.doc, t, h.chain, h.P, h.local, h.target));
  };
  /** Pin / unpin the selected parts. */
  togglePin = () => {
    const ls = this.selLayers().filter((l) => l.parent && l.type !== 'camera' && !l.locked);
    if (!ls.length) return this.toast('Select a part inside a character (a foot, a hand) to pin it');
    const on = !ls.every((l) => l.props.pin);
    this.act(() => { for (const L of ls) L.props.pin = on; });
    this.toast(on ? 'Pinned: it stays put when you move the body above it' : 'Unpinned');
  };

  /* ---------- symbols ---------- */
  /** Instances of symbol `id` in every scene and symbol. */
  instancesOf = (id: string) => {
    const out: { doc: Doc; L: Layer }[] = [];
    for (const doc of [...this.project.scenes, ...this.project.symbols])
      for (const L of doc.layers) if (L.type === 'symbol' && L.props.symbol === id) out.push({ doc, L });
    return out;
  };
  private symbolName(base: string) {
    const names = new Set(this.project.symbols.map((s) => s.name));
    if (!names.has(base)) return base;
    let n = 2;
    while (names.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  }
  /**
   * F8: the selected layers become a symbol, and an instance takes their place (same look, same timing).
   * The symbol's registration point is the centre of what was selected.
   */
  makeSymbol = () => {
    this.pauseIfPlaying();
    const ls = this.topSelected();
    if (!ls.length) return this.toast('Select the layers to turn into a symbol (F8)');
    if (ls.some((l) => l.type === 'camera' || descendants(this.doc, l.id).some((d) => d.type === 'camera'))) return this.toast('A camera cannot go into a symbol');
    const parent = ls[0].parent ?? null;
    if (ls.some((l) => (l.parent ?? null) !== parent)) return this.toast('Select layers that are in the same group');
    const t = this.curT(), doc = this.doc;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const L of ls) {
      const b = boundsOf(doc, L, t), M = layerMat(L, t);
      for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]) {
        const p = apply(M, x, y);
        x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
      }
    }
    if (!isFinite(x0)) { x0 = x1 = doc.width / 2; y0 = y1 = doc.height / 2; }
    const ox = num((x0 + x1) / 2, 1), oy = num((y0 + y1) / 2, 1);
    const inBlock = new Set(ls.flatMap((L) => [L.id, ...descendants(doc, L.id).map((d) => d.id)]));
    const block = doc.layers.filter((l) => inBlock.has(l.id));
    // the symbol is as long as its animation (or the scene, for a still drawing)
    let end = 0;
    for (const L of block) {
      for (const tr of Object.values(L.tracks)) for (const k of tr ?? []) end = Math.max(end, k.t);
      // an instance inside runs on its own clock: to its last frame, or (looping) all through the scene
      const IS = L.type === 'symbol' ? this.symDef(L.props.symbol) : undefined, P = L.props;
      if (IS) end = Math.max(end, P.play === 'once' && P.speed > 0 ? Math.min(doc.duration, P.start + Math.max(0, IS.duration - P.offset) / P.speed) : doc.duration);
    }
    const fps = doc.fps, animated = end > 0.5 / fps;
    const layers = cloneLayers(block);
    for (const C of layers) if (!C.parent || !layers.some((o) => o.id === C.parent)) delete C.parent;
    const name = this.symbolName(ls.length === 1 ? ls[0].name : 'Symbol');
    const S: SymbolDef = {
      id: uid(), name, ox, oy, version: doc.version, width: doc.width, height: doc.height, background: doc.background,
      duration: animated ? Math.ceil(end * fps - 1e-6) / fps : Math.max(1, Math.min(doc.duration, 2)), fps: doc.fps, loop: true, layers, audio: [],
    };
    // one layer keeps its id, so a swap group that showed it shows the instance
    const I = mkLayer('symbol', { x: ox, y: oy, symbol: S.id, play: animated ? 'once' : 'loop', fill: '#f2c14e' }, name.slice(0, 60));
    if (ls.length === 1) I.id = ls[0].id;
    if (parent) I.parent = parent;
    this.act(() => {
      const at = doc.layers.indexOf(ls[0]);
      const before = doc.layers.slice(0, at).filter((l) => !inBlock.has(l.id)).length;
      doc.layers = doc.layers.filter((l) => !inBlock.has(l.id));
      doc.layers.splice(before, 0, I);
      doc.layers = orderLayers(doc.layers);
      this.project.symbols.push(S);
    });
    this.setSel([I.id]);
    this.toast(animated
      ? `Symbol "${name}" made · it plays once like before: set Play to Loop in the inspector for a cycle · double-click it to edit`
      : `Symbol "${name}" made · place more copies from the Library · double-click it to edit`);
  };
  /** A new instance of symbol `id` in the middle of the artboard. */
  placeSymbol = (id: string) => {
    const S = this.symDef(id);
    if (!S) return;
    if (this.symbol && usedBy(id).has(this.symbol)) return this.toast('A symbol cannot hold a copy of itself');
    this.pauseIfPlaying();
    const I = mkLayer('symbol', { x: num(this.doc.width / 2, 1), y: num(this.doc.height / 2, 1), symbol: id, play: 'loop', fill: '#f2c14e' }, this.uniqueName(S.name));
    this.act(() => this.addLayer(I));
    this.toast(`Placed ${S.name} · Play, Start and Speed are in the inspector`);
  };
  /** Point the selected instances at another symbol. */
  setInstanceSymbol = (id: string) => {
    if (!this.symDef(id)) return;
    if (this.symbol && usedBy(id).has(this.symbol)) return this.toast('A symbol cannot hold a copy of itself');
    this.act(() => { for (const L of this.selLayers()) if (L.type === 'symbol' && !L.locked) L.props.symbol = id; });
  };
  /** Open symbol `id` for editing: its layers and timeline replace the scene's until "Back to scene" (Esc). */
  editSymbol = (id: string) => {
    const S = this.symDef(id);
    if (!S || this.symbol === id) return;
    this.pauseIfPlaying();
    this.end();
    this.symbol = id;
    this.resetSceneUI();
    this.ui.time = 0;
    this.checkFrame(true);
    this.changed();
    this.toast(`Editing symbol "${S.name}" · every copy of it changes too · Esc or "Back to scene" returns`);
  };
  closeSymbol = () => {
    const id = this.symbol;
    if (!id) return;
    this.pauseIfPlaying();
    this.end();
    this.symbol = null;
    this.resetSceneUI();
    this.ui.time = 0;
    this.setSel(this.doc.layers.filter((l) => l.type === 'symbol' && l.props.symbol === id).map((l) => l.id));
    this.checkFrame(true);
    this.changed();
  };
  renameSymbol = (id: string, name: string) => {
    const S = this.symDef(id), n = name.trim().slice(0, 80);
    if (!S || !n || n === S.name) return;
    this.act(() => { S.name = n; });
  };
  duplicateSymbol = (id: string) => {
    const S = this.symDef(id);
    if (!S) return;
    const C = JSON.parse(JSON.stringify(S)) as SymbolDef;
    Object.assign(C, { id: uid(), name: this.symbolName(S.name + ' copy'), layers: cloneLayers(S.layers) });
    this.act(() => { this.project.symbols.splice(this.project.symbols.indexOf(S) + 1, 0, C); });
    this.toast(`Duplicated as ${C.name}: change it without changing ${S.name}`);
  };
  /** Delete a symbol and every copy of it (undoable). */
  deleteSymbol = (id: string) => {
    const S = this.symDef(id);
    if (!S) return;
    this.pauseIfPlaying();
    const n = this.instancesOf(id).length, leaving = this.symbol === id;
    this.end();
    this.act(() => {
      this.project.symbols = this.project.symbols.filter((s) => s.id !== id);
      for (const doc of [...this.project.scenes, ...this.project.symbols]) doc.layers = doc.layers.filter((l) => !(l.type === 'symbol' && l.props.symbol === id));
      if (leaving) this.symbol = null;
    });
    if (leaving) this.resetSceneUI();
    this.pruneSel();
    this.changed();
    this.toast(`Deleted symbol ${S.name}${n ? ` and its ${n} cop${n > 1 ? 'ies' : 'y'}` : ''} · Ctrl+Z to undo`);
  };
  /** The selected instances become groups of ordinary layers (keys sampled per frame when the timing was changed). */
  breakApart = () => {
    const ls = this.topSelected().filter((l) => l.type === 'symbol' && !this.isLocked(l) && this.symDef(l.props.symbol));
    if (!ls.length) return this.toast('Select a symbol copy to break apart');
    const out: string[] = [];
    this.act(() => {
      for (const L of ls) {
        const parts = breakInstance(L, this.doc);
        if (!parts.length) continue;
        parts[0].name = L.name;
        this.doc.layers.splice(this.doc.layers.indexOf(L), 1, ...parts);
        for (const p of parts) this.ui.expanded.add(p.id);
        out.push(parts[0].id);
      }
      this.doc.layers = orderLayers(this.doc.layers);
    });
    this.setSel(out);
    this.toast('Broken apart into a group of ordinary layers · the symbol itself is unchanged');
  };

  /* ---------- scenes ---------- */
  /** Selection and editing state start fresh in the scene now shown. */
  private resetSceneUI() {
    this.ui.sel = [];
    this.ui.clip = null;
    this.ui.selKeys.clear();
    this.ui.editPath = this.ui.editPt = this.ui.crop = this.ui.editMesh = null;
    this.ui.hover = null;
    this.ui.expanded = new Set(this.doc.layers.map((l) => l.id));
    this.ui.time = Math.min(this.ui.time, this.doc.duration);
  }
  private showScene(i: number) {
    this.scene = clamp(i, 0, this.project.scenes.length - 1);
    this.symbol = null;
    this.resetSceneUI();
    this.ui.time = 0;
    this.checkFrame(true);
    this.changed();
    this.autosave();
  }
  switchScene = (i: number) => {
    if ((i === this.scene && !this.symbol) || !this.project.scenes[i]) return;
    this.pauseIfPlaying();
    this.end();
    this.showScene(i);
  };
  private sceneName(base: string) {
    const names = new Set(this.project.scenes.map((d) => d.name));
    if (!names.has(base)) return base;
    let n = 2;
    while (names.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  }
  /** A new empty scene after the current one (same size, frame rate and background). */
  addScene = () => {
    this.pauseIfPlaying();
    this.symbol = null;
    const d0 = this.doc, d = blankDoc();
    Object.assign(d, { width: d0.width, height: d0.height, fps: d0.fps, background: d0.background, name: this.sceneName(`Scene ${this.project.scenes.length + 1}`) });
    this.act(() => {
      this.project.scenes.splice(this.scene + 1, 0, d);
      this.scene++;
    });
    this.showScene(this.scene);
    this.toast(`Added ${d.name} · the scene strip above the timeline switches scenes · ▶ Movie plays them all`);
  };
  duplicateScene = () => {
    this.pauseIfPlaying();
    this.symbol = null;
    const d = JSON.parse(JSON.stringify(this.doc)) as Doc;
    d.name = this.sceneName(this.doc.name + ' copy');
    this.act(() => {
      this.project.scenes.splice(this.scene + 1, 0, d);
      this.scene++;
    });
    this.showScene(this.scene);
    this.toast(`Duplicated as ${d.name}`);
  };
  deleteScene = (i = this.scene) => {
    const d = this.project.scenes[i];
    if (!d) return;
    if (this.project.scenes.length < 2) return this.toast('A movie needs at least one scene');
    this.pauseIfPlaying();
    this.symbol = null;
    this.act(() => {
      this.project.scenes.splice(i, 1);
      if (i < this.scene || this.scene >= this.project.scenes.length) this.scene = Math.max(0, this.scene - 1);
    });
    this.showScene(this.scene);
    this.toast(`Deleted ${d.name} · Ctrl+Z to undo`);
  };
  /** Reorder: scene `from` goes to position `to`. */
  moveScene = (from: number, to: number) => {
    const ss = this.project.scenes;
    if (from === to || !ss[from] || to < 0 || to >= ss.length) return;
    const cur = this.doc;
    this.act(() => {
      const [d] = ss.splice(from, 1);
      ss.splice(to, 0, d);
      this.scene = ss.indexOf(cur);
    });
    this.changed();
  };
  renameScene = (i: number, name: string) => {
    const d = this.project.scenes[i], n = name.trim().slice(0, 80);
    if (!d || !n || n === d.name) return;
    this.act(() => { d.name = n; });
  };
  /** The transition into scene `i` (call inside act or begin/end). */
  setTransition = (i: number, patch: Partial<Transition>) => {
    const d = this.project.scenes[i];
    if (!d) return;
    const t = { ...transOf(d), ...patch };
    d.transition = { type: TRANSITIONS.includes(t.type) ? t.type : 'cut', dur: clamp(num(t.dur, 3), 0.05, 5) };
    this.changed();
  };
  cycleTransition = (i: number) => {
    const d = this.project.scenes[i];
    if (!d) return;
    const next = TRANSITIONS[(TRANSITIONS.indexOf(transOf(d).type) + 1) % TRANSITIONS.length];
    this.act(() => this.setTransition(i, { type: next }));
  };
  setProjectName = (name: string) => {
    this.project.name = String(name).slice(0, 80);
    this.changed();
    this.autosave();
  };

  /* ---------- motion path ---------- */
  /** Moments with a position key (x or y), with where the layer is then (parent space). */
  posKeys = (L: Layer) => {
    const ts: number[] = [];
    for (const k of [...(L.tracks.x ?? []), ...(L.tracks.y ?? [])]) if (!ts.some((t) => Math.abs(t - k.t) < 1e-4)) ts.push(k.t);
    return ts.sort((a, b) => a - b).map((t) => ({ t, x: numAt(L, 'x', t), y: numAt(L, 'y', t) }));
  };
  /** Write x and y keys at `t` (call inside act / begin-end). */
  setPosKey = (L: Layer, t: number, x: number, y: number) => {
    const P = L.props as unknown as Record<string, PropValue>;
    for (const [p, v] of [['x', x], ['y', y]] as const) {
      if (!L.tracks[p]?.length) P[p] = v;
      this.upsertKey(L, p, t, v);
    }
  };
  /** Every position key gets its partner (an x key with a y key), so the path can bend between them. */
  pairPosKeys = (L: Layer) => {
    for (const k of this.posKeys(L)) this.setPosKey(L, k.t, num(k.x, 2), num(k.y, 2));
  };
  /** Index of the x key at `t`. */
  private xIndex(L: Layer, t: number) {
    return (L.tracks.x ?? []).findIndex((k) => Math.abs(k.t - t) < 1e-4);
  }
  /** Split the bent segment around `t` into two that keep its shape (a key is about to be added at `t`). */
  private splitPosAt(L: Layer, t: number) {
    const xs = L.tracks.x;
    if (!xs?.some((k) => k.sp)) return;
    const i = xs.findIndex((k, j) => j < xs.length - 1 && k.t < t - 1e-4 && xs[j + 1].t > t + 1e-4);
    const s = i >= 0 ? curveSeg(L, i) : null;
    if (!s) return;
    const f = easeFn(s.a), u = f ? paramAt(s, f((t - s.a.t) / (s.b.t - s.a.t))) : 0;
    const { first, second, m } = splitCurve(s, u), r = (h: Sp) => h.map((v) => num(v, 2)) as Sp;
    const ya = L.tracks.y!.find((k) => Math.abs(k.t - s.a.t) < 1e-4)!;
    s.a.sp = r(first);
    const kx = K(t, num(m[0], 2), s.a.ease, s.a.bz ? [...s.a.bz] : undefined), ky = K(t, num(m[1], 2), ya.ease, ya.bz ? [...ya.bz] : undefined);
    kx.sp = r(second);
    xs.push(kx);
    xs.sort((a, b) => a.t - b.t);
    L.tracks.y!.push(ky);
    L.tracks.y!.sort((a, b) => a.t - b.t);
  }
  /** Drag on the motion path: a key square (`t`), a segment's bend point, or a curve handle; `q` in parent space. */
  moveMotion = (L: Layer, h: { k: 'key' | 'bend' | 'out' | 'in'; t: number }, q: Pt2, free = false) => {
    if (h.k === 'key') {
      this.setPosKey(L, h.t, num(q[0], 1), num(q[1], 1));
      return this.changed();
    }
    const xs = L.tracks.x ?? [], i = this.xIndex(L, h.t), e = i >= 0 ? posEnds(L, i) : null;
    if (!e) return;
    const a = xs[i], r = (h: number[]) => h.map((v) => num(v, 2)) as Sp;
    if (h.k === 'bend') a.sp = r(bendThrough(e.p0, e.p1, q));
    else {
      const sp = [...(a.sp ?? [0, 0, 0, 0])] as Sp, out = h.k === 'out', base = out ? e.p0 : e.p1;
      const dx = q[0] - base[0], dy = q[1] - base[1], d = Math.hypot(dx, dy);
      if (out) { sp[0] = dx; sp[1] = dy; } else { sp[2] = dx; sp[3] = dy; }
      a.sp = r(sp);
      // keep the path smooth through the key: the neighbour's handle turns to stay in line (Alt: just this one)
      const j = out ? i - 1 : i + 1, nb = xs[j];
      if (!free && d > 1e-6 && nb?.sp && posEnds(L, j)) {
        const o = out ? [2, 3] : [0, 1], len = Math.hypot(nb.sp[o[0]], nb.sp[o[1]]);
        const n = [...nb.sp] as Sp;
        n[o[0]] = (-dx / d) * len;
        n[o[1]] = (-dy / d) * len;
        nb.sp = r(n);
      }
    }
    this.changed();
  };
  /** The bent segment starting at `t` becomes straight again. */
  straightenSeg = (L: Layer, t: number) => {
    const k = L.tracks.x?.[this.xIndex(L, t)];
    if (!k?.sp || this.isLocked(L)) return;
    this.act(() => { delete k.sp; });
  };
  /** A new position key at `t` where the layer already is (the path keeps its shape). */
  addPosKey = (L: Layer, t: number) => {
    if (this.isLocked(L)) return;
    const fps = this.doc.fps, tf = Math.round(t * fps) / fps, x = numAt(L, 'x', tf), y = numAt(L, 'y', tf);
    this.act(() => {
      this.pairPosKeys(L);
      this.setPosKey(L, tf, num(x, 2), num(y, 2));
    });
    this.toast(`Position key at frame ${Math.round(tf * fps)} · drag its square to reshape the path`);
  };
  /** One smooth curve through all the position keys. */
  smoothPath = (L: Layer) => {
    if (this.isLocked(L)) return;
    this.act(() => {
      this.pairPosKeys(L);
      const ks = this.posKeys(L), hs = smoothHandles(ks.map((k): Pt2 => [k.x, k.y]));
      hs.forEach((h, i) => {
        const k = L.tracks.x![this.xIndex(L, ks[i].t)];
        if (!k) return;
        if (Math.hypot(ks[i + 1].x - ks[i].x, ks[i + 1].y - ks[i].y) < 0.5) delete k.sp;
        else k.sp = h.map((v) => num(v, 2)) as Sp;
      });
    });
    this.toast('Smooth motion path · drag the ◇ points or round handles to shape it');
  };
  straightPath = (L: Layer) => {
    if (this.isLocked(L)) return;
    this.act(() => { for (const k of L.tracks.x ?? []) delete k.sp; });
  };
  /**
   * Move along a drawn path: position keys at its points from the playhead, `dur` seconds in all,
   * spaced so the speed is even, and bent like the path. The path layer is hidden (it is the guide).
   */
  followPath = (L: Layer, P: Layer, dur: number) => {
    if (P.type !== 'path' || P.props.pts.length < 2 || this.isLocked(L)) return;
    const fps = this.doc.fps, D = this.doc.duration;
    let t0 = Math.round(this.curT() * fps) / fps;
    if (t0 > D - 2 / fps) t0 = 0;
    const t1 = Math.min(D, t0 + Math.max(2 / fps, dur));
    // the path's points, in the space the layer moves in
    const M = this.worldMat(P, t0), Pi = inv(this.parentMat(L, t0)) ?? ID;
    let pts = P.props.pts.map((p): Pt2 => {
      const w = apply(M, p[0], p[1]);
      return apply(Pi, w[0], w[1]) as Pt2;
    });
    const closed = P.props.closed && pts.length > 2, smooth = P.props.smooth && pts.length > 2;
    const build = (ps: Pt2[]) => {
      const ring = closed ? [...ps, ps[0]] : ps, hs = smooth ? smoothHandles(ps, closed) : null;
      const seg = (i: number): PosSeg => {
        const h = hs?.[i] ?? [0, 0, 0, 0], p0 = ring[i], p1 = ring[i + 1];
        return { i, a: K(0, 0), b: K(0, 0), p0, p1, c1: [p0[0] + h[0], p0[1] + h[1]], c2: [p1[0] + h[2], p1[1] + h[3]] };
      };
      const lens = ring.slice(1).map((_, i) => {
        const s = seg(i);
        let n = 0, prev = s.p0;
        for (let j = 1; j <= 16; j++) {
          const q = bez(s, j / 16);
          n += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
          prev = q;
        }
        return n;
      });
      return { ring, hs, lens };
    };
    let b = build(pts);
    // even speed: time follows the distance along the path; points that would share a frame are dropped
    const frames = (lens: number[]) => {
      const total = lens.reduce((a, c) => a + c, 0) || 1;
      let acc = 0;
      return [t0, ...lens.map((l) => { acc += l; return Math.round((t0 + ((t1 - t0) * acc) / total) * fps) / fps; })];
    };
    let ts = frames(b.lens);
    if (new Set(ts.map((t) => Math.round(t * fps))).size < ts.length) {
      const keep = ts.map((t, i) => i === 0 || i === ts.length - 1 || Math.round(t * fps) !== Math.round(ts[i - 1] * fps));
      const ring = b.ring.filter((_, i) => keep[i]);
      pts = closed ? ring.slice(0, -1) : ring;
      b = build(pts);
      ts = frames(b.lens);
    }
    this.act(() => {
      for (const p of ['x', 'y'] as const) {
        const tr = L.tracks[p];
        if (!tr) continue;
        L.tracks[p] = tr.filter((k) => k.t < t0 - 1e-4 || k.t > t1 + 1e-4);
        if (!L.tracks[p]!.length) delete L.tracks[p];
      }
      // the stretch leading into the path starts straight
      for (const k of L.tracks.x ?? []) if (k.t < t0 && k.sp) delete k.sp;
      b.ring.forEach((p, i) => this.setPosKey(L, ts[i], num(p[0], 2), num(p[1], 2)));
      for (const p of ['x', 'y'] as const)
        for (const k of L.tracks[p] ?? []) if (k.t >= t0 - 1e-4 && k.t <= t1 + 1e-4) { k.ease = 'linear'; delete k.bz; }
      b.hs?.forEach((h, i) => {
        const k = L.tracks.x![this.xIndex(L, ts[i])];
        if (k) k.sp = h.map((v) => num(v, 2)) as Sp;
      });
      P.visible = false;
    });
    this.setSel([L.id]);
    this.toast(`${L.name} follows ${P.name} from frame ${Math.round(t0 * fps)} to ${Math.round(t1 * fps)} · the path is hidden now (eye in Layers)`);
  };

  /* ---------- copy & paste ---------- */
  /** The last copy, for pasting when the system clipboard cannot be read. */
  clipboard: Clip | null = null;
  /** Ctrl+C: the selected sound clip, else the selected keyframes, else the selected layers. */
  copySelection = (): Clip | null => {
    let c: Clip | null = null, what = '';
    const clip = this.selClip(), keys = this.selKeyEntries(), top = this.topSelected();
    if (clip) {
      c = makeClip({ what: 'sounds', clips: [{ ...clip, start: 0 }] });
      what = clip.name;
    } else if (keys.length) {
      const order = new Map(this.doc.layers.map((l, i) => [l.id, i]));
      const ls = [...new Set(keys.map((e) => e.L))].sort((a, b) => order.get(a.id)! - order.get(b.id)!);
      const t0 = Math.min(...keys.map((e) => e.k.t));
      c = makeClip({
        what: 'keys',
        layers: ls.map((L) => ({ id: L.id, name: L.name, type: L.type })),
        keys: keys.map((e): KeyItem => ({
          l: ls.indexOf(e.L), p: e.p, dt: e.k.t - t0, v: e.k.v, ease: e.k.ease,
          ...(e.k.bz ? { bz: [...e.k.bz] as Bz } : {}),
          ...(e.p === 'swap' ? { vName: this.byId(String(e.k.v))?.name } : {}),
          ...(e.k.sp ? { sp: [...e.k.sp] as Sp } : {}),
        })),
      });
      what = `${keys.length} keyframe${keys.length > 1 ? 's' : ''}`;
    } else if (top.length) {
      const layers = top.flatMap((L) => [L, ...descendants(this.doc, L.id)]);
      const syms = new Set<string>();
      for (const L of layers) if (L.type === 'symbol') usedBy(L.props.symbol, syms);
      c = makeClip({ what: 'layers', layers, symbols: [...syms].map((id) => this.symDef(id)).filter((s): s is SymbolDef => !!s) });
      what = top.length > 1 ? `${top.length} layers` : top[0].name;
    }
    if (!c) {
      this.toast('Select layers, keyframes or a sound to copy');
      return null;
    }
    this.clipboard = c;
    this.toast(`Copied ${what} · Ctrl+V pastes it here, in another scene or another movie`);
    return c;
  };
  /** Ctrl+X: copy, then delete what was copied. */
  cutSelection = (): Clip | null => {
    const c = this.copySelection();
    if (!c) return null;
    if (c.what === 'sounds') this.deleteClip();
    else if (c.what === 'keys') this.deleteSelectedKeys();
    else this.deleteLayers();
    this.toast(`Cut ${c.what === 'keys' ? c.keys.length + ' keyframe' + (c.keys.length > 1 ? 's' : '') : c.what === 'sounds' ? c.clips[0].name : 'layers'} · Ctrl+V pastes them`);
    return c;
  };
  /** Add the symbols this movie does not have (call inside begin/end); returns how many were added. */
  private mergeSymbols(syms: SymbolDef[]) {
    let n = 0;
    for (const S of syms) {
      if (this.symDef(S.id)) continue;
      const d0 = this.project.scenes[0];
      this.project.symbols.push({ ...(JSON.parse(JSON.stringify(S)) as SymbolDef), width: d0.width, height: d0.height, fps: d0.fps });
      n++;
    }
    return n;
  }
  /** Paste a clip into the current scene: layers on top (in place with `inPlace`), keys and sounds at the playhead. */
  paste = async (c: Clip, inPlace = false) => {
    this.pauseIfPlaying();
    await clipAssetsReady(c);
    if (c.what === 'layers') this.pasteLayers(c.layers, inPlace, c.symbols);
    else if (c.what === 'keys') this.pasteKeys(c.layers, c.keys);
    else this.pasteSounds(c.clips);
  };
  private pasteLayers(src: Layer[], inPlace: boolean, syms?: SymbolDef[]) {
    // symbols this movie does not have yet come along (one undo step with the paste)
    this.begin();
    const added = this.mergeSymbols(syms ?? []);
    if (this.symbol) {
      const inside = this.symbol, n = src.length;
      src = src.filter((l) => !(l.type === 'symbol' && usedBy(l.props.symbol).has(inside)));
      if (src.length < n) this.toast('A symbol cannot hold a copy of itself: those copies were left out');
      if (!src.length) return this.end();
    }
    if (added) this.changed();
    const ids = new Set(src.map((l) => l.id));
    const isRoot = (l: Layer) => !l.parent || !ids.has(l.parent);
    // back into the same group when this scene has it, else at the top level
    const parentOf = (l: Layer) => {
      const G = l.parent ? this.byId(l.parent) : null;
      return G && G.type === 'group' && !this.isLocked(G) ? G.id : null;
    };
    // a copy that would land exactly on a layer like it moves on by 20 (again with each paste)
    const tops = src.filter(isRoot);
    const hits = (d: number) => tops.some((l) => this.doc.layers.some((o) =>
      o.type === l.type && (o.parent ?? null) === parentOf(l) && o.props.x === l.props.x + d && o.props.y === l.props.y + d));
    let shift = 0;
    if (!inPlace) while (shift < 2000 && hits(shift)) shift += 20;
    const copies = cloneLayers(src), roots: Layer[] = [];
    const P = this.primary();
    this.act(() => {
      // one block per top layer, inserted in reverse at the same spot so they keep their order
      const blocks: Layer[][] = [];
      copies.forEach((C, i) => {
        if (isRoot(src[i])) blocks.push([C]);
        else blocks[blocks.length - 1]?.push(C);
      });
      const names = new Set(this.doc.layers.map((l) => l.name));
      for (const block of blocks.reverse()) {
        const C = block[0], parent = parentOf(C);
        if (parent) C.parent = parent;
        else delete C.parent;
        if (names.has(C.name)) C.name = (C.name + ' copy').slice(0, 60);
        C.locked = false;
        if (shift) this.nudge(C, shift);
        const at = P && (P.parent ?? null) === parent ? this.doc.layers.indexOf(P) : parent ? this.doc.layers.indexOf(this.byId(parent)!) + 1 : 0;
        this.doc.layers.splice(Math.max(0, at), 0, ...block);
        for (const l of block) this.ui.expanded.add(l.id);
        roots.unshift(C);
      }
    });
    this.setSel(roots.map((l) => l.id));
    const late = copies.some((l) => Object.values(l.tracks).some((tr) => tr!.some((k) => k.t > this.doc.duration + 1e-6)));
    this.toast(`Pasted ${roots.length > 1 ? roots.length + ' layers' : roots[0].name}${shift ? '' : ' in place'}${late ? ' · some keys are after the end of this scene' : ''}`);
  }
  private pasteKeys(from: { id: string; name: string; type: string }[], keys: KeyItem[]) {
    const order = new Map(this.doc.layers.map((l, i) => [l.id, i]));
    const sel = this.selLayers().filter((l) => !this.isLocked(l)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    const same = (s: { id: string; name: string; type: string }) => {
      const L = this.byId(s.id) ?? this.doc.layers.find((l) => l.name === s.name && l.type === s.type);
      return L && !this.isLocked(L) ? [L] : [];
    };
    // one copied layer → every selected layer; as many selected as copied → in order; else the same layers by id or name
    const targets: Layer[][] = sel.length && from.length === 1 ? [sel] : sel.length === from.length ? sel.map((L) => [L]) : from.map(same);
    if (!targets.some((t) => t.length)) return this.toast('Select the layer to paste the keyframes on');
    const t0 = this.curT(), fps = this.doc.fps, D = this.doc.duration, made = new Set<string>(), used = new Set<string>();
    let skipped = 0;
    this.act(() => {
      for (const k of keys) {
        for (const L of targets[k.l] ?? []) {
          let v = k.v;
          if (k.p === 'swap') {
            // the same part, or the part with the same name in this group
            const kids = L.props.swapMode ? kidsOf(this.doc, L.id) : [];
            const part = kids.find((c) => c.id === k.v) ?? kids.find((c) => c.name === k.vName);
            if (!part) { skipped++; continue; }
            v = part.id;
          }
          const t = Math.round((t0 + k.dt) * fps) / fps;
          if (t > D + 1e-6) { skipped++; continue; }
          const nk = this.upsertKey(L, k.p, t, v);
          nk.ease = PMAP[k.p].discrete ? 'hold' : k.ease;
          if (k.bz) nk.bz = [...k.bz] as Bz;
          else delete nk.bz;
          if (k.sp) nk.sp = [...k.sp] as Sp;
          else delete nk.sp;
          made.add(nk.id);
          used.add(L.id);
        }
      }
    });
    if (!made.size) return this.toast(`Nothing pasted: ${skipped ? 'the keys fall after the end of the scene or need a part these layers do not have' : 'no matching layer'}`);
    this.setSel([...used]);
    this.ui.selKeys = made;
    this.changed();
    this.toast(`Pasted ${made.size} keyframe${made.size > 1 ? 's' : ''} at frame ${Math.round(t0 * fps)}${skipped ? ` · ${skipped} left out (past the end or no such part)` : ''}`);
  }
  private pasteSounds(clips: AudioClip[]) {
    if (this.symbol) return this.toast('Sounds go on a scene: go back to the scene to paste them');
    const fps = this.doc.fps, t = clamp(Math.round(this.curT() * fps) / fps, 0, Math.max(0, this.doc.duration - 1 / fps));
    const made: AudioClip[] = [];
    const D0 = this.doc.duration;
    this.act(() => {
      for (const c of clips) {
        const n: AudioClip = { ...c, id: uid(), start: num(t + c.start, 4) };
        this.doc.audio.push(n);
        made.push(n);
      }
      const end = Math.max(...made.map((c) => c.start + c.dur));
      if (end > this.doc.duration) this.doc.duration = clamp(Math.ceil(end * 10) / 10, 0.5, 120);
    });
    this.selectClip(made[made.length - 1].id);
    this.toast(`Pasted ${made[0].name} at frame ${Math.round(t * fps)}${this.doc.duration > D0 ? ` · scene length is now ${num(this.doc.duration, 1)}s` : ''}`);
  }

  /* ---------- brush, frame-by-frame, onion skin ---------- */
  setBrush = (patch: Partial<BrushOpts>) => {
    const b = this.ui.brush;
    if (patch.size !== undefined) b.size = clamp(num(patch.size, 1), 0.5, 200);
    if (patch.color !== undefined && isHex(patch.color)) b.color = patch.color.toLowerCase();
    if (patch.pressure !== undefined) b.pressure = !!patch.pressure;
    if (patch.erase !== undefined) b.erase = !!patch.erase;
    if (patch.eraseMode === 'cut' || patch.eraseMode === 'whole') b.eraseMode = patch.eraseMode;
    if (patch.kind && ['pen', 'marker', 'ink', 'pencil', 'calli', 'soft', 'shape'].includes(patch.kind)) b.kind = patch.kind;
    if (patch.shapes !== undefined) b.shapes = !!patch.shapes;
    if (patch.sym && ['off', 'v', 'h', 'vh'].includes(patch.sym)) b.sym = patch.sym;
    if (patch.steady !== undefined) b.steady = clamp(patch.steady, 0, 0.9);
    if (patch.hold !== undefined) b.hold = clamp(Math.round(patch.hold), 1, 12);
    this.changed();
  };
  private layerName(base: string) {
    const names = new Set(this.doc.layers.map((l) => l.name));
    let n = 1;
    while (names.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  }
  /** Put `L` first inside group `G` (or at the top of the scene). */
  private insertTop(L: Layer, G: Layer | null) {
    if (G) {
      L.parent = G.id;
      this.doc.layers.splice(this.doc.layers.indexOf(G) + 1, 0, L);
    } else this.doc.layers.unshift(L);
  }
  private canDrawIn = (G: Layer | null | undefined): G is Layer =>
    !!G && G.type === 'group' && !G.props.swapMode && !this.isLocked(G) && this.shown(G);
  /** The group a new stroke goes into: the current drawing, a selected group (or the part a swap group shows), else a new "Drawing". */
  private drawingTarget(cx: number, cy: number): Layer {
    let G = this.ui.drawTarget ? this.byId(this.ui.drawTarget) : null;
    if (!this.canDrawIn(G)) {
      const P = this.primary();
      if (P?.type === 'group' && P.props.swapMode) {
        const s = shownChild(this.doc, P, this.curT(), this.swapPreview());
        G = s ? this.byId(s) : null;
      } else G = P;
    }
    if (!this.canDrawIn(G)) {
      G = mkLayer('group', { x: num(cx, 1), y: num(cy, 1), fill: '#99a0ab' }, this.layerName('Drawing'));
      this.insertTop(G, null);
      this.ui.folded.add(G.id);
    }
    this.ui.drawTarget = G.id;
    return G;
  }
  /** Where the symmetry mirror is (world): set by dragging its handle, else the middle of the stage. */
  symAxis = (): Pt => this.ui.symAxis ?? { x: this.doc.width / 2, y: this.doc.height / 2 };
  setSymAxis = (p: Pt | null) => {
    this.ui.symAxis = p && { x: num(p.x, 1), y: num(p.y, 1) };
    this.redraw();
  };
  /**
   * The stroke the samples make, as it will be drawn (world): smoothed, or snapped to a neat shape, and
   * mirrored. `snap`: try to make a shape of it (held still at the end, or Auto shapes on).
   */
  strokeRings = (samples: Sample[], snap = false): { rings: Pt2[][]; shape: ShapeName | null } => {
    const B = this.ui.brush, px = 1 / this.ui.zoom;
    let path = samples, closed = false, shape: ShapeName | null = null;
    if (B.kind !== 'shape' && (snap || B.shapes)) {
      const r = recognize(samples.map((s) => [s.x, s.y]), px);
      if (r) {
        shape = r.name;
        closed = r.closed;
        // evenly along the neat shape, its corners kept
        const v = r.pts, out: Sample[] = [], step = 3 * px;
        for (let i = 0; i < (closed ? v.length : v.length - 1); i++) {
          const a = v[i], b = v[(i + 1) % v.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
          for (let j = 0; j < n; j++) out.push({ x: a[0] + ((b[0] - a[0]) * j) / n, y: a[1] + ((b[1] - a[1]) * j) / n, p: 1 });
        }
        if (!closed) out.push({ x: v[v.length - 1][0], y: v[v.length - 1][1], p: 1 });
        path = out;
      }
    }
    if (!shape) path = smoothSamples(samples, B.steady, px, B.kind === 'shape');
    // the mirror images
    const sets = [path], c = this.symAxis(), fx = (s: Sample) => ({ ...s, x: 2 * c.x - s.x }), fy = (s: Sample) => ({ ...s, y: 2 * c.y - s.y });
    if (B.sym === 'v' || B.sym === 'vh') sets.push(path.map(fx));
    if (B.sym === 'h' || B.sym === 'vh') sets.push(path.map(fy));
    if (B.sym === 'vh') sets.push(path.map((s) => fx(fy(s))));
    const opts = { size: B.size, kind: B.kind, pressure: B.pressure, closed, px };
    const shapes = sets.map((s) => strokeShape(s, opts)).filter((s) => s.length && s[0].length >= 3);
    if (shapes.length < 2) return { rings: shapes[0] ?? [], shape };
    // a stroke and its mirror images: one layer (what overlaps on the axis joins)
    return { rings: joinShapes(unionShapes(shapes, 0.05 * px * px)), shape };
  };
  /** Turn the drawn samples into a filled stroke layer in the current drawing (`snap`: as a neat shape, if it is one). */
  commitStroke = (samples: Sample[], snap = false) => {
    const B = this.ui.brush, { rings, shape } = this.strokeRings(samples, snap);
    if (!rings.length || rings[0].length < 3) return;
    const all = rings.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const look = brushLook(B.kind, B.size);
    let G: Layer | null = null;
    this.act(() => {
      G = this.drawingTarget((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
      // into the drawing's own space, so strokes stay put however the drawing is moved or animated
      const Mi = inv(this.worldMat(G)) ?? ID, loc = rings.map((r) => r.map((p) => apply(Mi, p[0], p[1])));
      const fl = loc.flat(), lx = fl.map((p) => p[0]), ly = fl.map((p) => p[1]);
      const cx = (Math.min(...lx) + Math.max(...lx)) / 2, cy = (Math.min(...ly) + Math.max(...ly)) / 2;
      const rel = (r: number[][]) => r.map((p): Pt2 => [num(p[0] - cx, 2), num(p[1] - cy, 2)]);
      const k = scaleOf(this.worldMat(G)) || 1;
      const L = mkLayer('path', {
        x: num(cx, 2), y: num(cy, 2), pts: rel(loc[0]), subs: loc.slice(1).map(rel),
        closed: true, smooth: false, fill: B.color, strokeWidth: 0, opacity: look.opacity, blur: num(look.blur / k, 1),
      }, `${B.kind === 'shape' ? 'Shape' : 'Stroke'} ${kidsOf(this.doc, G.id).length + 1}`);
      this.insertTop(L, G);
    });
    this.useColor(B.color);
    if (shape) this.toast(`Neat ${shape} · Ctrl+Z gives back the line as drawn`);
    if (G && !this.ui.sel.includes((G as Layer).id)) this.setSel([(G as Layer).id]);
  };
  /** Eraser: remove the strokes (path layers) under world point (x, y). Call inside begin/end. */
  eraseAt = (x: number, y: number) => {
    const r = Math.max(2, this.ui.brush.size / 2), pl = placeAll(this.doc, this.curT(), this.swapPreview()), gone = new Set<string>();
    for (const L of this.doc.layers) {
      if (L.type !== 'path') continue;
      const p = pl.get(L.id)!, Mi = p.visible && !p.locked ? inv(p.M) : null;
      if (!Mi) continue;
      const [lx, ly] = apply(Mi, x, y), g = geom(L), k = Math.max(scaleOf(p.M), 1e-3);
      if ((L.props.closed && pointInPath(g.path, lx, ly)) || pointInStroke(g.path, lx, ly, (r * 2) / k + L.props.strokeWidth)) gone.add(L.id);
    }
    if (!gone.size) return false;
    this.doc.layers = this.doc.layers.filter((l) => !gone.has(l.id));
    this.pruneSel();
    this.changed();
    return true;
  };
  /* ---------- ready-made parts ---------- */
  setPartStyle = (p: Partial<PartStyle>) => {
    const S = this.ui.partStyle;
    for (const k of ['skin', 'hair', 'main', 'line'] as const) if (p[k] !== undefined && isHex(p[k])) S[k] = p[k]!.toLowerCase();
    if (p.outline !== undefined) S.outline = !!p.outline;
    this.changed();
  };
  /**
   * The face a part would go onto: the selected face shape, or the first shape named Face inside the selected
   * group, with the head (group) it is in. Only when it is shown and not locked.
   */
  partFace = (): { F: Layer; H: Layer } | null => {
    const P = this.primary();
    if (!P) return null;
    const isFace = (L: Layer) => L.type !== 'group' && /^face$/i.test(L.name.trim());
    const F = isFace(P) ? P : P.type === 'group' ? descendants(this.doc, P.id).find(isFace) : undefined;
    const H = F?.parent ? this.doc.layers.find((l) => l.id === F.parent) : undefined;
    if (!F || !H || H.props.swapMode || this.isLocked(H) || !this.shown(F)) return null;
    return { F, H };
  };
  /**
   * Put a ready-made part where `at` says (world; else the middle of the view). A face part (eyes, a
   * mouth, hair…) goes into the selected group, so it moves with the head it was put on; clicked with a
   * character or a head selected, it lands on the face, sized to it: eyes at the eyes, hair on top, the
   * back of long hair behind the head.
   */
  addPart = (def: PartDef, at?: Pt) => {
    const fit = fitOf(def), onFace = !at && fit ? this.partFace() : null;
    if (onFace) return this.addPartOnFace(def, onFace.F, onFace.H, fit!);
    const layers = buildPart(def, this.ui.partStyle), root = layers[0];
    const w = at ?? this.toWorld(this.view.w / 2, this.view.h / 2);
    const P = this.primary(), face = INTO_GROUP.includes(def.cat);
    const G = face && P?.type === 'group' && !P.props.swapMode && !this.isLocked(P) && this.shown(P) ? P : null;
    this.act(() => {
      const q = apply((G && inv(this.worldMat(G))) || ID, w.x, w.y);
      root.props.x = num(q[0], 1);
      root.props.y = num(q[1], 1);
      if (G) {
        root.parent = G.id;
        this.doc.layers.splice(this.doc.layers.indexOf(G) + 1, 0, ...layers);
      } else this.doc.layers.unshift(...layers);
      // tidy in the Layers panel: the part folded
      this.ui.folded.add(root.id);
    });
    this.setSel([root.id]);
    const tip = def.cat === 'char' || def.cat === 'body' ? ' · its arms, legs and head turn at their joints (Bones tool, or Rotation)'
      : layers.some((l) => l.props.swapMode) ? ` · a swap group: key its part to ${def.cat === 'mouth' ? 'talk (or use Lip sync)' : 'blink'}` : '';
    this.toast(`${def.name} added${G ? ` into ${G.name}` : ''}${tip}`);
  };
  /** A face part put on face F (in head H): where the kind of part sits on a face, scaled to the face's width. */
  private addPartOnFace = (def: PartDef, F: Layer, H: Layer, fit: { dy: number; fw: number }) => {
    const t = this.curT(), b = boundsOf(this.doc, F, t), S = stateAt(F, t);
    const M = localMat(S, F.props.ax, F.props.ay), c = apply(M, b.x + b.w / 2, b.y + b.h / 2);
    const fw = b.w * Math.abs(S.scaleX), fh = b.h * Math.abs(S.scaleY);
    const k = num(clamp(fw / fit.fw, 0.1, 10), 3);
    const { front, back } = def.behind ? { front: [] as Layer[], back: buildPart(def, this.ui.partStyle) } : buildPartSplit(def, this.ui.partStyle);
    const put = (L: Layer) => {
      L.parent = H.id;
      L.props.x = num(c[0], 1);
      L.props.y = num(c[1] + fit.dy * fh, 1);
      L.props.scaleX = L.props.scaleY = k;
      this.ui.folded.add(L.id);
    };
    this.act(() => {
      if (front.length) {
        put(front[0]);
        this.doc.layers.splice(this.doc.layers.indexOf(H) + 1, 0, ...front);
      }
      if (back?.length) {
        put(back[0]);
        // behind the face: after it in the list
        const i = this.doc.layers.indexOf(F) + 1;
        this.doc.layers.splice(i, 0, ...back);
      }
    });
    const root = front[0] ?? back![0];
    this.setSel([root.id]);
    const swap = [...front, ...(back ?? [])].some((l) => l.props.swapMode);
    const tip = swap ? ` · a swap group: key its part to ${def.cat === 'mouth' ? 'talk (or use Lip sync)' : 'blink'}` : def.behind || back ? ' · behind the face' : '';
    this.toast(`${def.name} put on ${H.name}${tip}`);
  };
  /* ---------- trace (picture to shapes) ---------- */
  /** The picture traced with the current settings (null: its pixels are not loaded yet). */
  private traceOf = (L: Layer): TraceResult | null => {
    const img = pixelsOf(L.props.asset);
    return img && traceImage(img, shownMask(L.props, img.width, img.height), this.ui.traceOpts);
  };
  /** The traced shapes as layers where the picture is: a group (first) and a shape per colour, front first. */
  private traceLayers = (L: Layer, res: TraceResult, name: string): Layer[] => {
    const t = this.curT(), M = mul((L.parent && inv(parentMat(this.doc, L, t))) || ID, worldMat(this.doc, L, t));
    const rings = res.shapes.map((sh) => sh.rings.map((r) => r.map(([u, v]): Pt2 => { const l = srcToLocal(L.props, u, v); return apply(M, l[0], l[1]) as Pt2; })));
    const box = (rs: Pt2[][]) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const r of rs) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      return [(x0 + x1) / 2, (y0 + y1) / 2];
    };
    const [gx, gy] = box(rings.flat()), G = mkLayer('group', { x: num(gx, 2), y: num(gy, 2), fill: '#99a0ab' }, name);
    if (L.parent) G.parent = L.parent;
    const kids = res.shapes.map((sh, i) => {
      const rs = rings[i], [cx, cy] = box(rs), rel = (r: Pt2[]) => r.map(([x, y]): Pt2 => [num(x - cx, 2), num(y - cy, 2)]);
      const P = mkLayer('path', {
        x: num(cx - gx, 2), y: num(cy - gy, 2), pts: rel(rs[0]), subs: rs.slice(1).map(rel),
        closed: true, smooth: false, fill: sh.color, stroke: sh.color, strokeWidth: 0,
      }, `Colour ${res.shapes.length - i}`);
      P.parent = G.id;
      return P;
    });
    return [G, ...kids.reverse()];
  };
  /**
   * Trace a picture into flat-colour shapes (vector trace): a group of shapes in front of it, the picture
   * hidden. The trace bar stays open to try other settings; each try replaces the shapes.
   */
  traceStart = (L: Layer | null = this.primary(), preset?: TraceOpts) => {
    if (!L || L.type !== 'image') return this.toast('Select a picture to trace it into shapes');
    if (this.isLocked(L)) return this.toast(`${L.name} is locked`);
    if (preset) this.ui.traceOpts = { ...preset };
    const res = this.traceOf(L);
    if (!res) return this.toast('The picture is still loading: try again in a moment');
    if (!res.shapes.length) return this.toast('Nothing to trace: the picture is see-through');
    const ls = this.traceLayers(L, res, `${L.name} (traced)`);
    this.act(() => {
      this.doc.layers.splice(this.doc.layers.indexOf(L), 0, ...ls);
      L.visible = false;
    });
    this.ui.trace = { pic: L.id, group: ls[0].id, base: this.past[this.past.length - 1] ?? null, shapes: res.shapes.length, points: res.points };
    this.ui.folded.add(ls[0].id);
    this.setSel([ls[0].id]);
    this.toast(`Traced into ${res.shapes.length === 1 ? 'one shape' : `${res.shapes.length} shapes, one per colour`} · try other settings on the bar, then Done · the photo is hidden, not deleted`);
  };
  private traceTimer = 0;
  /** Change the trace settings: the shapes are traced again a moment later. */
  setTraceOpts = (patch: Partial<TraceOpts>) => {
    this.ui.traceOpts = { ...this.ui.traceOpts, ...patch };
    this.changed();
    clearTimeout(this.traceTimer);
    this.traceTimer = window.setTimeout(this.retrace, 120);
  };
  /** The trace being tried, if its picture and shapes are still there. */
  traceSession = () => {
    const T = this.ui.trace, L = T && this.byId(T.pic), G = T && this.byId(T.group);
    return T && L && G ? { T, L, G } : null;
  };
  private retrace = () => {
    const S = this.traceSession();
    if (!S) { this.ui.trace = null; return this.changed(); }
    const { T, L, G } = S, res = this.traceOf(L);
    if (!res || !res.shapes.length) return this.toast('Nothing left with these settings');
    const ls = this.traceLayers(L, res, G.name);
    ls[0].id = G.id;
    for (const k of ls.slice(1)) k.parent = G.id;
    const swap = () => {
      const old = new Set([G.id, ...descendants(this.doc, G.id).map((l) => l.id)]), i = this.doc.layers.indexOf(G);
      this.doc.layers = [...this.doc.layers.slice(0, i), ...ls, ...this.doc.layers.slice(i).filter((l) => !old.has(l.id))];
    };
    // still the step the trace made: change it rather than add steps to undo
    if (this.pending === null && T.base !== null && this.past[this.past.length - 1] === T.base && !this.future.length) {
      swap();
      this.autosave();
      this.changed();
    } else {
      this.act(swap);
      T.base = this.past[this.past.length - 1] ?? null;
    }
    T.shapes = res.shapes.length;
    T.points = res.points;
    this.pruneSel();
    this.changed();
  };
  /** Keep the shapes and close the trace bar. */
  traceDone = () => {
    const S = this.traceSession();
    this.ui.trace = null;
    this.changed();
    if (S) this.toast(`${S.G.name}: recolour a shape in the Inspector, erase or cut it, group parts to animate them · the photo is still in Layers (hidden)`);
  };
  /** Throw the shapes away and show the picture again. */
  traceCancel = () => {
    const S = this.traceSession();
    this.ui.trace = null;
    if (S) {
      const gone = new Set([S.G.id, ...descendants(this.doc, S.G.id).map((l) => l.id)]);
      this.act(() => {
        this.doc.layers = this.doc.layers.filter((l) => !gone.has(l.id));
        S.L.visible = true;
      });
      this.setSel([S.L.id]);
    }
    this.changed();
  };
  /* ---------- merge ---------- */
  /** The strokes and fills Merge would join: the selected ones and those inside selected groups (top first). */
  mergeables = (): Layer[] => {
    const ids = new Set<string>();
    for (const L of this.selLayers())
      for (const X of [L, ...descendants(this.doc, L.id)]) if (this.cuttable(X) && !this.isLocked(X) && this.shown(X)) ids.add(X.id);
    return this.doc.layers.filter((l) => ids.has(l.id));
  };
  /**
   * Merge: strokes and fills of one colour become one shape (overlaps joined; separate bits stay pieces
   * of the same layer). Each colour gets a shape of its own, in the place of the topmost stroke it is made of.
   */
  mergeSelection = () => {
    const all = this.mergeables(), still = all.filter((L) => !hasAnim(L)), moving = all.length - still.length;
    const byCol = new Map<string, Layer[]>();
    for (const L of still) {
      const k = L.props.fill.toLowerCase() + '|' + L.props.opacity;
      byCol.set(k, [...(byCol.get(k) ?? []), L]);
    }
    const groups = [...byCol.values()].filter((g) => g.length > 1);
    if (!groups.length) {
      return this.toast(all.length < 2
        ? 'Select two or more brush strokes or fills (or a whole drawing) to merge them'
        : moving && still.length < 2 ? 'Animated strokes cannot be merged: take their keys off first'
        : 'Nothing to merge: strokes merge with others of the same colour');
    }
    const pl = placeAll(this.doc, this.curT(), this.swapPreview()), made: string[] = [];
    let n = 0;
    this.act(() => {
      const gone = new Set<string>();
      for (const g of groups) {
        // everything in world space, joined, then into the space of the topmost stroke, which stays
        const top = g[0], world: Shape[] = g.map((L) => {
          const M = pl.get(L.id)!.M;
          return [L.props.pts, ...L.props.subs].map((r) => r.map(([x, y]) => apply(M, x, y) as Pt2));
        });
        const pieces = unionShapes(world, 0.25), Mi = inv(pl.get(top.id)!.M);
        if (!pieces.length || !Mi) continue;
        const loc = joinShapes(pieces).map((r) => r.map(([x, y]): Pt2 => {
          const q = apply(Mi, x, y);
          return [num(q[0], 2), num(q[1], 2)];
        }));
        top.props.pts = loc[0];
        top.props.subs = loc.slice(1);
        top.props.bucket = g.every((L) => L.props.bucket);
        this.centrePiece(top);
        for (const L of g.slice(1)) gone.add(L.id);
        made.push(top.id);
        n += g.length;
      }
      // drawings the merge took every stroke out of go too (not the frames of a frame-by-frame swap group)
      const left = new Set<string>();
      for (const L of this.doc.layers) if (!gone.has(L.id) && L.parent) left.add(L.parent);
      for (const L of this.doc.layers) {
        if (!gone.has(L.id) || !L.parent || left.has(L.parent)) continue;
        const G = this.byId(L.parent), up = G?.parent ? this.byId(G.parent) : null;
        if (G && G.type === 'group' && !up?.props.swapMode && !gone.has(G.id) && !made.includes(G.id)) gone.add(G.id);
      }
      this.doc.layers = this.doc.layers.filter((l) => !gone.has(l.id));
      if (this.ui.drawTarget && gone.has(this.ui.drawTarget)) this.ui.drawTarget = null;
    });
    this.pruneSel();
    if (!made.length) return this.toast('Those strokes could not be merged');
    this.setSel(made);
    this.toast(`${n} strokes merged into ${made.length} shape${made.length > 1 ? 's (one per colour)' : ''}${moving ? ` · ${moving} animated left as they are` : ''}`);
  };
  /** The brush bar's Merge: the picked strokes, else the whole drawing being drawn in. */
  mergeDrawing = () => {
    const G = this.ui.drawTarget ? this.byId(this.ui.drawTarget) : null;
    if (this.mergeables().length < 2 && G) this.setSel([G.id]);
    this.mergeSelection();
  };
  /* ---------- lasso ---------- */
  setLassoPoly = (on: boolean) => {
    this.ui.lassoPoly = on;
    this.ui.lasso = null;
    this.changed();
  };
  lassoCancel = () => {
    this.ui.lasso = null;
    this.redraw();
  };
  /** A piece cut out by the lasso: its outline centred on its own position, so it turns about its middle. */
  private centrePiece(C: Layer) {
    const P = C.props, T = C.tracks;
    if (P.rotation || P.scaleX !== 1 || P.scaleY !== 1 || P.ax || P.ay || T.x?.length || T.y?.length || T.rotation?.length || T.scaleX?.length || T.scaleY?.length) return;
    const all = [P.pts, ...P.subs].flat(), xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
    const cx = num((Math.min(...xs) + Math.max(...xs)) / 2, 2), cy = num((Math.min(...ys) + Math.max(...ys)) / 2, 2);
    const sh = (r: Pt2[]) => r.map(([x, y]): Pt2 => [num(x - cx, 2), num(y - cy, 2)]);
    P.pts = sh(P.pts);
    P.subs = P.subs.map(sh);
    P.x = num(P.x + cx, 2);
    P.y = num(P.y + cy, 2);
  }
  /**
   * The lasso is closed: the parts of strokes and fills inside it become pieces of their own, and those
   * pieces (with every whole layer inside the loop) are selected. A loop over a picture and nothing else
   * becomes an outline to cut the picture with.
   */
  lassoFinish = () => {
    const S = this.ui.lasso;
    this.ui.lasso = null;
    this.redraw();
    if (!S) return;
    const loop = S.pts, z = this.ui.zoom;
    // a click rather than a loop
    if (loop.length < 3 || (Math.abs(signedArea(loop)) / 2) * z * z < 40) {
      if (!S.add) this.setSel([]);
      return;
    }
    const pl = placeAll(this.doc, this.curT(), this.swapPreview());
    const cuts = new Map<Layer, { inside: Pt2[][][]; outside: Pt2[][][] }>(), whole: string[] = [];
    for (const L of this.doc.layers) {
      const p = pl.get(L.id)!;
      if (!p.visible || p.locked || L.type === 'group' || L.type === 'camera') continue;
      if (this.cuttable(L)) {
        const Mi = inv(p.M);
        if (!Mi) continue;
        const k = Math.max(scaleOf(p.M), 1e-3);
        const r = splitShape([L.props.pts, ...L.props.subs], loop.map(([x, y]) => apply(Mi, x, y)), 0.25 / (k * k));
        if (!r || !r.inside.length) continue;
        if (!r.outside.length) whole.push(L.id);
        // what is inside and what is left: one layer each
        else cuts.set(L, { inside: [joinShapes(r.inside)], outside: [joinShapes(r.outside)] });
        continue;
      }
      // other layers: picked when the loop goes all round them
      const b = boundsOf(this.doc, L, this.curT(), this.swapPreview());
      if (b.w + b.h <= 0) continue;
      const cs = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => apply(p.M, x, y));
      if (cs.every(([x, y]) => inPoly(loop, x, y))) whole.push(L.id);
    }
    const picked = [...whole];
    if (cuts.size) {
      this.act(() => {
        const out: Layer[] = [];
        for (const L of this.doc.layers) {
          const c = cuts.get(L);
          if (!c) {
            out.push(L);
            continue;
          }
          // what the loop holds: new layers right above what is left
          for (const s of c.inside) {
            const [C] = cloneLayers([L]);
            C.props.pts = s[0];
            C.props.subs = s.slice(1);
            this.centrePiece(C);
            out.push(C);
            picked.push(C.id);
          }
          const rest = c.outside;
          L.props.pts = rest[0][0];
          L.props.subs = rest[0].slice(1);
          out.push(L);
          for (const s of rest.slice(1)) {
            const [C] = cloneLayers([L]);
            C.props.pts = s[0];
            C.props.subs = s.slice(1);
            out.push(C);
          }
        }
        this.doc.layers = out;
      });
    }
    if (!picked.length) {
      const O = this.pathFrom(loop, true), pic = this.cutTarget(O);
      if (pic) {
        O.props.opacity = 0.45;
        this.act(() => this.addLayer(O));
        return this.toast(`Outline over ${pic.name} · Cut out (X) makes that part a layer of its own, Shift+X copies it`);
      }
      if (!S.add) this.setSel([]);
      return this.toast('Nothing inside the loop: the lasso cuts brush strokes and fills, and picks whole layers it goes all round');
    }
    this.setSel(S.add ? [...new Set([...this.ui.sel, ...picked])] : picked);
    const n = picked.length;
    this.toast(`${n} piece${n > 1 ? 's' : ''} picked${cuts.size ? ` (${cuts.size} cut)` : ''} · drag to move · Del deletes · Group to turn or resize them together`);
  };
  /* ---------- colours: eyedropper, palette ---------- */
  /** Remember `c` among the colours used lately. */
  useColor = (c: string) => {
    if (!isHex(c)) return;
    c = c.toLowerCase();
    this.ui.recent = [c, ...this.ui.recent.filter((x) => x !== c)].slice(0, 12);
  };
  /** The colour the movie shows at world point w (pictures too), over the scene background. */
  colorAt = (w: Pt): string => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const c = cv.getContext('2d', { willReadFrequently: true })!, z = this.ui.zoom;
    c.fillStyle = this.doc.background;
    c.fillRect(0, 0, 1, 1);
    // one screen pixel's worth, centred on w
    c.setTransform(z, 0, 0, z, 0.5 - w.x * z, 0.5 - w.y * z);
    const pl = placeAll(this.doc, this.curT(), this.swapPreview());
    for (let i = this.doc.layers.length - 1; i >= 0; i--) {
      const p = pl.get(this.doc.layers[i].id)!;
      if (p.visible) drawPlaced(c, p);
    }
    const d = c.getImageData(0, 0, 1, 1).data;
    return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  /** Layers a colour can be given to: shapes, lines, text. */
  private colourable = (L: Layer) => !L.locked && L.type !== 'group' && L.type !== 'camera' && L.type !== 'image' && L.type !== 'symbol';
  /**
   * Eyedropper: the colour at w becomes the brush (and bucket) colour. With `toSel`, it fills the
   * selected layers instead.
   */
  dropperClick = (w: Pt, toSel = false) => {
    const c = this.colorAt(w);
    if (toSel) {
      const Ls = this.selLayers().filter(this.colourable);
      if (!Ls.length) return this.toast('Shift+click gives the colour to the selected layers: select a shape or a stroke first');
      this.act(() => { for (const L of Ls) this.setProp(L, 'fill', c); });
      this.useColor(c);
      return this.toast(`${c} given to ${Ls.length} layer${Ls.length > 1 ? 's' : ''}`);
    }
    this.useColor(c);
    this.setBrush({ color: c });
    this.toast(`Picked ${c}`);
    const back = this.ui.dropBack;
    if (back) this.setTool(back);
  };
  /** The eyedropper for one pick, then back to the tool in use. */
  startDropper = () => {
    const back = this.ui.tool === 'dropper' ? null : this.ui.tool;
    this.setTool('dropper');
    this.ui.dropBack = back;
  };
  /** Make `c` the colour to draw and fill with. */
  pickColor = (c: string) => {
    if (!isHex(c)) return;
    this.setBrush({ color: c });
    // a colour picked from the palette is meant for drawing: the eraser gives way to the brush
    if (this.ui.brush.erase) this.setBrush({ erase: false });
  };
  togglePalette = () => {
    this.ui.palOpen = !this.ui.palOpen;
    this.changed();
  };
  paletteAdd = (c = this.ui.brush.color) => {
    if (!isHex(c)) return;
    c = c.toLowerCase();
    const P = this.project.palette;
    if (P.includes(c)) return this.toast('That colour is in the palette already');
    if (P.length >= 48) return this.toast('The palette is full (48 colours): take some out first');
    this.act(() => { P.push(c); });
  };
  paletteRemove = (c: string) => this.act(() => { this.project.palette = this.project.palette.filter((x) => x !== c); });
  /** Every colour of the scene into the palette. */
  paletteAddScene = () => {
    const add = this.sceneColors().filter((c) => !this.project.palette.includes(c));
    if (!add.length) return this.toast('The palette has every colour of this scene already');
    const room = 48 - this.project.palette.length;
    this.act(() => { this.project.palette.push(...add.slice(0, room)); });
    this.toast(`${Math.min(room, add.length)} colour${add.length > 1 ? 's' : ''} added to the palette${add.length > room ? ' (it is full now)' : ''}`);
  };
  /** The colours the scene's shapes, lines and text use (fills, animated ones too, and outlines), most used first. */
  sceneColors = (doc: Doc = this.doc): string[] => {
    const n = new Map<string, number>(), see = (c: unknown) => { if (isHex(c)) n.set(c.toLowerCase(), (n.get(c.toLowerCase()) ?? 0) + 1); };
    for (const L of doc.layers) {
      if (L.type === 'group' || L.type === 'camera' || L.type === 'image' || L.type === 'symbol') continue;
      see(L.props.fill);
      for (const k of L.tracks.fill ?? []) see(k.v);
      if (L.props.strokeWidth > 0) see(L.props.stroke);
    }
    return [...n].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 32);
  };
  /** Everywhere colour `from` is used (fills, their keys, outlines), `to` instead: in this scene, or the whole movie (scenes and symbols). */
  replaceColor = (from: string, to: string, movie = false) => {
    from = from.toLowerCase();
    to = to.toLowerCase();
    if (!isHex(from) || !isHex(to)) return;
    if (from === to) return this.toast('Pick the new colour first (with the colour box or the eyedropper), then replace');
    const docs = movie ? [...this.project.scenes, ...this.project.symbols] : [this.doc];
    let n = 0, locked = 0;
    this.act(() => {
      for (const d of docs)
        for (const L of d.layers) {
          if (L.type === 'group' || L.type === 'camera' || L.type === 'image' || L.type === 'symbol') continue;
          const uses = L.props.fill.toLowerCase() === from || (L.props.strokeWidth > 0 && L.props.stroke.toLowerCase() === from) || (L.tracks.fill ?? []).some((k) => String(k.v).toLowerCase() === from);
          if (!uses) continue;
          if (lockedIn(d, L)) { locked++; continue; }
          if (L.props.fill.toLowerCase() === from) L.props.fill = to;
          if (L.props.stroke.toLowerCase() === from) L.props.stroke = to;
          for (const k of L.tracks.fill ?? []) if (String(k.v).toLowerCase() === from) k.v = to;
          n++;
        }
      const i = this.project.palette.indexOf(from);
      if (i >= 0 && !this.project.palette.includes(to)) this.project.palette[i] = to;
    });
    this.useColor(to);
    this.toast(n ? `${from} → ${to} in ${n} layer${n > 1 ? 's' : ''}${movie ? ' (whole movie)' : ''}${locked ? ` · ${locked} locked left as they are` : ''}` : locked ? 'Only locked layers use that colour: unlock them first' : 'Nothing uses that colour');
  };
  /** Can the cutting eraser take bites out of `L`? Filled outlines without a line round them: brush strokes, fills. */
  private cuttable = (L: Layer) => L.type === 'path' && L.props.closed && !L.props.smooth && L.props.strokeWidth <= 0 && L.props.pts.length >= 3;
  /**
   * The eraser that cuts: the brush's circle dragged from a to b (world) is taken out of the strokes
   * and fills under it. A stroke cut through becomes two; a dab in the middle of a blob leaves a hole.
   * Call inside begin/end.
   */
  eraseSeg = (a: Pt, b: Pt) => {
    const r = Math.max(0.5, this.ui.brush.size / 2), pl = placeAll(this.doc, this.curT(), this.swapPreview());
    const cutW = capsule([a.x, a.y], [b.x, b.y], r, clamp(Math.round((r * this.ui.zoom) / 2), 6, 16));
    const out: Layer[] = [];
    let hit = false;
    for (const L of this.doc.layers) {
      out.push(L);
      if (!this.cuttable(L)) continue;
      const p = pl.get(L.id)!, Mi = p.visible && !p.locked ? inv(p.M) : null;
      if (!Mi) continue;
      const k = Math.max(scaleOf(p.M), 1e-3), P = L.props;
      const shape = [P.pts, ...P.subs];
      let res = cutShape(shape, cutW.map(([x, y]) => apply(Mi, x, y)), 0.25 / (k * k));
      if (!res) continue;
      // a merged shape stays one layer, whatever is rubbed out of it
      if (res.length > 1 && pieceCount(shape) > 1) res = [joinShapes(res)];
      hit = true;
      if (!res.length) {
        out.pop();
        continue;
      }
      P.pts = res[0][0];
      P.subs = res[0].slice(1);
      // the other pieces: copies of the stroke, right under it
      for (const s of res.slice(1)) {
        const [C] = cloneLayers([L]);
        C.props.pts = s[0];
        C.props.subs = s.slice(1);
        out.push(C);
      }
    }
    if (!hit) return false;
    this.doc.layers = out;
    this.pruneSel();
    this.changed();
    return true;
  };
  setBucketGap = (px: number) => {
    this.ui.bucketGap = clamp(Math.round(px), 0, 40);
    this.changed();
  };
  /** The paint bucket's fills under world point w (topmost first), that can be changed. */
  private fillsAt(w: Pt, pl: Map<string, Placed>) {
    return this.doc.layers.filter((L) => {
      if (L.type !== 'path' || !L.props.bucket) return false;
      const p = pl.get(L.id)!, Mi = p.visible && !p.locked ? inv(p.M) : null;
      if (!Mi) return false;
      const [x, y] = apply(Mi, w.x, w.y);
      return pointInPath(geom(L).path, x, y);
    });
  }
  /**
   * Paint bucket: fill the area around w that the lines close in, in the brush colour. The fill goes
   * under the lines it fills, as a shape of its own (holes left for what it surrounds). Clicking a fill
   * of the same area again gives it the new colour.
   */
  bucketClick = (w: Pt) => {
    const t = this.curT(), pl = placeAll(this.doc, t, this.swapPreview()), color = this.ui.brush.color;
    const lines: Placed[] = [];
    // the area worked on: the stage and everything drawn
    let x0 = 0, y0 = 0, x1 = this.doc.width, y1 = this.doc.height;
    for (let i = this.doc.layers.length - 1; i >= 0; i--) {
      const L = this.doc.layers[i], p = pl.get(L.id)!;
      if (!p.visible || L.type === 'group' || L.type === 'camera' || L.type === 'image' || (L.type === 'path' && L.props.bucket)) continue;
      lines.push(p);
      const b = geom(L).b, e = L.props.strokeWidth / 2 + 1;
      for (const [x, y] of [[b.x - e, b.y - e], [b.x + b.w + e, b.y - e], [b.x - e, b.y + b.h + e], [b.x + b.w + e, b.y + b.h + e]]) {
        const q = apply(p.M, x, y);
        x0 = Math.min(x0, q[0]);
        y0 = Math.min(y0, q[1]);
        x1 = Math.max(x1, q[0]);
        y1 = Math.max(y1, q[1]);
      }
    }
    const z = this.ui.zoom, m = 4 / z;
    const area = { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
    const r = bucketRegion(w.x, w.y, area, { gap: this.ui.bucketGap / z, res: clamp(z * 1.5, 1, 4), lines });
    if (r.k === 'line') return this.toast('That is a line: click inside the area to fill');
    if (r.k === 'open') {
      return this.toast(this.ui.bucketGap < 16
        ? 'This area is not closed: close the gap in its line, or pick a bigger Gap'
        : 'This area is not closed: a line around it has a gap too wide to close');
    }
    const worldArea = (o: Pt2[], hs: Pt2[][]) => Math.abs(signedArea(o)) - hs.reduce((s, h) => s + Math.abs(signedArea(h)), 0);
    const want = worldArea(r.outer, r.holes);
    // a fill already there: the same area gets the new colour; a smaller area inside it gets a fill of its own on top
    const old = this.fillsAt(w, pl)[0];
    if (old) {
      const M = pl.get(old.id)!.M, toW = (q: Pt2): Pt2 => apply(M, q[0], q[1]);
      const have = worldArea(old.props.pts.map(toW), old.props.subs.map((s) => s.map(toW)));
      if (Math.abs(have - want) < 0.08 * Math.max(have, want)) {
        if (old.props.fill === color) return this.toast('Already filled with this colour: pick another colour to change it');
        this.act(() => { old.props.fill = color; });
        return this.toast('Fill recoloured');
      }
    }
    // where it goes: under the lines that close it in (the group most of them are in), else in the current drawing
    let at: { parent: Layer | null; i: number } | null = old ? { parent: old.parent ? this.byId(old.parent) ?? null : null, i: this.doc.layers.indexOf(old) } : null;
    if (!at) {
      const near = new Map<string, number>(), step = Math.max(1, Math.floor(r.outer.length / 160)), slack = 3 / z;
      for (const p of lines) {
        if (p.L.type === 'text' || this.isLocked(p.L)) continue;
        const Mi = inv(p.M);
        if (!Mi) continue;
        const g = geom(p.L), k = Math.max(scaleOf(p.M), 1e-3), sw = p.L.props.strokeWidth + (2 * slack) * k;
        let n = 0;
        for (let i = 0; i < r.outer.length; i += step) {
          const [x, y] = apply(Mi, r.outer[i][0], r.outer[i][1]);
          if ((p.L.props.closed || p.L.type !== 'path') && pointInPath(g.path, x, y) || pointInStroke(g.path, x, y, sw)) n++;
        }
        if (n) near.set(p.L.id, n);
      }
      const byParent = new Map<string, number>();
      for (const [id, n] of near) {
        const par = this.byId(id)!.parent ?? '';
        byParent.set(par, (byParent.get(par) ?? 0) + n);
      }
      const best = [...byParent].sort((a, b) => b[1] - a[1])[0];
      const par = best && best[0] ? this.byId(best[0]) ?? null : null;
      if (best && !(par && (par.props.swapMode || this.isLocked(par)))) {
        // under the lowest of those lines in that group
        let i = -1;
        for (const id of near.keys()) if ((this.byId(id)!.parent ?? '') === best[0]) i = Math.max(i, this.doc.layers.indexOf(this.byId(id)!));
        at = { parent: par, i: i + 1 };
      }
    }
    let made: Layer | null = null;
    this.act(() => {
      if (!at) {
        // the bottom of the current drawing
        const G = this.drawingTarget(w.x, w.y), kids = descendants(this.doc, G.id);
        at = { parent: G, i: kids.length ? Math.max(...kids.map((l) => this.doc.layers.indexOf(l))) + 1 : this.doc.layers.indexOf(G) + 1 };
      }
      const Mi = (at.parent && inv(this.worldMat(at.parent))) || ID;
      const loc = (q: Pt2): Pt2 => apply(Mi, q[0], q[1]) as Pt2;
      const outer = r.outer.map(loc), holes = r.holes.map((h) => h.map(loc));
      const xs = outer.map((q) => q[0]), ys = outer.map((q) => q[1]);
      const cx = num((Math.min(...xs) + Math.max(...xs)) / 2, 2), cy = num((Math.min(...ys) + Math.max(...ys)) / 2, 2);
      const rel = (q: Pt2): Pt2 => [num(q[0] - cx, 2), num(q[1] - cy, 2)];
      const L = mkLayer('path', {
        x: cx, y: cy, pts: outer.map(rel), subs: holes.map((h) => h.map(rel)),
        closed: true, smooth: false, fill: color, strokeWidth: 0, bucket: true,
      }, this.layerName('Fill'));
      if (at.parent) L.parent = at.parent.id;
      this.doc.layers.splice(at.i, 0, L);
      made = L;
    });
    if (made) this.useColor(color);
    if (made) this.toast(r.holes.length ? `Filled · ${r.holes.length} hole${r.holes.length > 1 ? 's' : ''} left for what is inside` : 'Filled');
  };
  /**
   * Drawing frame by frame: when the playhead moves, a selected frame of a swap group gives way to
   * the frame shown there, so the stage shows (and the brush draws into) the frame at the playhead.
   */
  private followFrame() {
    if (this.ui.tool !== 'brush' || this.ui.playing || this.ui.sel.length !== 1) return;
    const P = this.primary(), S = P?.parent ? this.byId(P.parent) : null;
    if (!P || !S?.props.swapMode) return;
    const id = shownChild(this.doc, S, this.curT());
    if (!id || id === P.id) return;
    if (this.ui.drawTarget === P.id) this.ui.drawTarget = id;
    this.setSel([id]);
  }
  /** The next stroke starts a new drawing. */
  newDrawing = () => {
    this.ui.drawTarget = null;
    this.setSel([]);
    if (this.ui.tool !== 'brush') this.setTool('brush');
    this.toast('The next stroke starts a new drawing');
  };
  /**
   * Frame-by-frame: a new empty drawing inside a swap group, shown from the playhead on.
   * When the current drawing already has strokes, the playhead first moves on by the hold (frames per drawing).
   */
  newFrame = () => {
    this.pauseIfPlaying();
    const cur = this.ui.drawTarget ? this.byId(this.ui.drawTarget) : null, P = this.primary();
    const parentOf = (L: Layer | null | undefined) => (L?.parent ? this.byId(L.parent) : undefined);
    let S = [parentOf(cur), P, parentOf(P)].find((g) => g?.type === 'group' && g.props.swapMode && !this.isLocked(g)) ?? null;
    const fps = this.doc.fps;
    if (S) {
      const shown = shownChild(this.doc, S, this.curT());
      if (shown && kidsOf(this.doc, shown).length) this.setTime(Math.min(this.doc.duration, this.curT() + this.ui.brush.hold / fps));
    }
    const t = this.curT();
    let F: Layer | null = null;
    this.act(() => {
      if (!S) {
        S = mkLayer('group', { x: this.doc.width / 2, y: this.doc.height / 2, swapMode: true, fill: '#99a0ab' }, this.layerName('Frames'));
        this.insertTop(S, null);
      }
      F = mkLayer('group', { x: 0, y: 0, fill: '#99a0ab' }, `Frame ${kidsOf(this.doc, S.id).length + 1}`);
      this.insertTop(F, S);
      this.ui.folded.add(F.id);
      if (!S.tracks.swap?.length && !S.props.swap) S.props.swap = F.id;
      this.upsertKey(S, 'swap', t, F.id);
      this.ui.drawTarget = F.id;
    });
    if (!F) return;
    const f = F as Layer;
    this.setSel([f.id]);
    if (this.ui.tool !== 'brush') this.setTool('brush');
    if (!this.ui.onion.on) this.ui.onion.on = true;
    this.changed();
    this.toast(`${f.name} at frame ${Math.round(t * fps)} · draw it · onion skin shows the frames around it · New frame again moves on ${this.ui.brush.hold} frame${this.ui.brush.hold > 1 ? 's' : ''}`);
  };

  setOnion = (patch: Partial<OnionOpts>) => {
    Object.assign(this.ui.onion, patch);
    this.ui.onion.count = clamp(Math.round(this.ui.onion.count), 1, 3);
    this.changed();
  };
  toggleOnion = () => {
    this.setOnion({ on: !this.ui.onion.on });
    this.toast(this.ui.onion.on ? 'Onion skin: red = before, green = after (O)' : 'Onion skin off');
  };
  /** What the onion skin shows: the selection (a part of a swap group counts as the whole group), else everything that moves. */
  private onionSubjects(): Layer[] {
    const sel = this.selLayers();
    if (sel.length) return [...new Set(sel.map((L) => ancestors(this.doc, L).find((g) => g.props.swapMode) ?? L))];
    return this.doc.layers.filter((L) => !L.parent && [L, ...descendants(this.doc, L.id)].some((l) => hasAnim(l)));
  }
  /** Layer ids the ghosts draw. */
  onionIds = (): Set<string> => {
    const ids = new Set<string>();
    for (const L of this.onionSubjects()) {
      ids.add(L.id);
      for (const d of descendants(this.doc, L.id)) ids.add(d.id);
    }
    return ids;
  };
  /** Ghost moments: d < 0 before the playhead, d > 0 after (1 = nearest). */
  onionFrames = (): { t: number; d: number }[] => {
    const o = this.ui.onion, t = this.curT(), D = this.doc.duration, fps = this.doc.fps, out: { t: number; d: number }[] = [];
    if (o.mode === 'keys') {
      const all: number[] = [];
      for (const S of this.onionSubjects())
        for (const L of [S, ...descendants(this.doc, S.id), ...ancestors(this.doc, S)])
          for (const tr of Object.values(L.tracks)) for (const k of tr!) all.push(k.t);
      const eps = 0.5 / fps, ts = all.sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 1e-6);
      ts.filter((x) => x < t - eps).reverse().slice(0, o.count).forEach((x, i) => out.push({ t: x, d: -(i + 1) }));
      ts.filter((x) => x > t + eps).slice(0, o.count).forEach((x, i) => out.push({ t: x, d: i + 1 }));
    } else {
      for (let k = 1; k <= o.count; k++) {
        const a = t - (k * o.mode) / fps, b = t + (k * o.mode) / fps;
        if (a >= -1e-6) out.push({ t: Math.max(0, a), d: -k });
        if (b <= D + 1e-6) out.push({ t: Math.min(D, b), d: k });
      }
    }
    return out;
  };

  /* ---------- whole document ---------- */
  /** Replace the whole movie (undoable). */
  replaceProject = (p: Project, msg: string) => {
    this.pauseIfPlaying();
    this.act(() => {
      this.project = p;
      this.scene = 0;
      this.symbol = null;
    });
    this.resetSceneUI();
    this.ui.time = 0;
    this.fit();
    this.checkFrame(true);
    this.changed();
    this.toast(msg);
  };
  replaceDoc = (d: Doc, msg: string) => this.replaceProject(projectOf(d), msg);
  newScene = () => this.replaceDoc(blankDoc(), 'New blank movie · Ctrl+Z brings the old one back');
  loadDemo = () => this.replaceDoc(demoDoc(), 'Demo scene loaded');
  loadCharacterDemo = () => this.replaceDoc(characterDoc(), 'Character demo: double-click the character to step into its groups');

  /* ---------- tools, pen ---------- */
  /* ---------- help ---------- */
  openHelp = (topic = this.ui.help ?? 'start') => {
    this.ui.tour = null;
    this.ui.help = topic;
    try { localStorage.setItem('ms-help-seen', '1'); } catch { /* blocked */ }
    this.changed();
  };
  closeHelp = () => { this.ui.help = null; this.changed(); };
  setHelpLang = (l: 'ka' | 'en') => {
    this.ui.helpLang = l;
    try { localStorage.setItem('ms-help-lang', l); } catch { /* blocked */ }
    this.changed();
  };
  /** Light up part of the window, step i of the tour; `back` = the Help topic to return to. */
  startTour = (i = 0, back: string | null = null) => {
    this.ui.help = null;
    this.ui.showLayers = this.ui.showInsp = true;
    if (this.ui.exportTab) this.closeExport();
    this.ui.tour = { i, back };
    try { localStorage.setItem('ms-help-seen', '1'); } catch { /* blocked */ }
    this.changed();
  };
  tourGo = (i: number) => { if (this.ui.tour) { this.ui.tour = { ...this.ui.tour, i }; this.changed(); } };
  endTour = (toHelp = false) => {
    const back = this.ui.tour?.back ?? null;
    this.ui.tour = null;
    if (toHelp) this.ui.help = back ?? 'start';
    this.changed();
  };

  setTool = (t: Tool) => {
    if (this.ui.tool === 'pen' && t !== 'pen' && this.ui.pen) this.finishPen(false);
    if (t !== 'bone' && this.ui.boneDraw) this.finishBones();
    if (t !== 'dropper') this.ui.dropBack = null;
    if (t !== 'lasso') this.ui.lasso = null;
    if (t !== 'select') this.ui.editPath = this.ui.editPt = this.ui.crop = this.ui.editMesh = this.ui.weightPic = null;
    this.ui.tool = t;
    this.changed();
  };
  finishPen = (close: boolean) => {
    const P = this.ui.pen;
    this.ui.pen = null;
    this.redraw();
    if (!P || P.pts.length < 2) return;
    const L = this.pathFrom(P.pts, close);
    this.act(() => this.addLayer(L));
    const pic = close && P.pts.length >= 3 ? this.cutTarget(L) : null;
    if (pic) {
      // an outline over a picture is most likely a cut: see the picture through it
      L.props.opacity = 0.45;
      this.changed();
      this.toast(`Outline over ${pic.name} · Cut out (inspector, or X) makes that part a layer of its own`);
    } else this.toast('Path created · double-click it or press Enter to edit its points');
  };
  /** A new path layer through artboard points (not added yet). */
  pathFrom = (pts: Pt2[], close: boolean) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const cx = num((Math.min(...xs) + Math.max(...xs)) / 2, 1), cy = num((Math.min(...ys) + Math.max(...ys)) / 2, 1);
    const col = this.nextColor();
    return mkLayer('path', {
      x: cx, y: cy, pts: pts.map((p): Pt2 => [num(p[0] - cx), num(p[1] - cy)]), closed: close, smooth: false,
      fill: col, stroke: close ? '#ffffff' : col, strokeWidth: close ? 0 : 4,
    }, this.newName('path'));
  };
  /** Drop the last pen point while drawing (Backspace). */
  undoPenPoint = () => {
    if (!this.ui.pen) return;
    this.ui.pen.pts.pop();
    if (!this.ui.pen.pts.length) this.ui.pen = null;
    this.redraw();
  };

  /* ---------- path point editing ---------- */
  /** The path layer in point-edit mode, if it still exists and is editable. */
  editPathLayer = () => {
    const id = this.ui.editPath, L = id ? this.byId(id) : undefined;
    return L && L.type === 'path' && !this.isLocked(L) && this.shown(L) ? L : null;
  };
  enterPathEdit = (L: Layer | null = this.primary()) => {
    if (!L || L.type !== 'path') return this.toast('Select a path to edit its points');
    if (this.isLocked(L)) return this.toast('Unlock the layer to edit its points');
    if (!this.shown(L)) return this.toast('Show the layer to edit its points');
    if (this.ui.tool !== 'select') this.setTool('select');
    this.ui.sel = [L.id];
    this.ui.selKeys.clear();
    this.ui.crop = null;
    this.ui.editPath = L.id;
    this.ui.editPt = null;
    this.changed();
  };
  exitPathEdit = () => {
    if (!this.ui.editPath) return;
    this.ui.editPath = this.ui.editPt = null;
    this.changed();
  };
  selectPathPoint = (i: number | null) => { this.ui.editPt = i; this.changed(); };
  /** Move point `i` (layer-local coords). Call inside begin()/end(). */
  setPathPoint = (i: number, x: number, y: number) => {
    const L = this.editPathLayer();
    if (!L || !L.props.pts[i]) return;
    L.props.pts[i] = [num(x, 2), num(y, 2)];
    this.changed();
  };
  insertPathPoint = (i: number, p: Pt2) => {
    const L = this.editPathLayer();
    if (!L) return;
    this.act(() => L.props.pts.splice(i, 0, [num(p[0], 2), num(p[1], 2)]));
    this.ui.editPt = i;
    this.changed();
  };
  deletePathPoint = () => {
    const L = this.editPathLayer(), i = this.ui.editPt;
    if (!L || i === null) return this.toast('Click a point first, then press Delete');
    const min = L.props.closed ? 3 : 2;
    if (L.props.pts.length <= min) return this.toast(`A ${L.props.closed ? 'closed' : 'open'} path needs at least ${min} points`);
    this.act(() => L.props.pts.splice(i, 1));
    this.ui.editPt = null;
    this.changed();
  };

  /* ---------- view ---------- */
  setViewport = (w: number, h: number, dpr: number) => {
    Object.assign(this.view, { w, h, dpr });
    if (!this.view.fitted && w > 0 && h > 0) { this.fit(); this.view.fitted = true; }
    this.redraw();
  };
  fit = () => {
    const { w, h } = this.view;
    if (!w || !h) return;
    const pad = this.ui.rulers ? 56 : 36;
    this.ui.zoom = clamp(Math.min((w - pad * 2) / this.doc.width, (h - pad * 2) / this.doc.height), 0.05, 16);
    this.ui.panX = (w - this.doc.width * this.ui.zoom) / 2 + (this.ui.rulers ? RULER / 2 : 0);
    this.ui.panY = (h - this.doc.height * this.ui.zoom) / 2 + (this.ui.rulers ? RULER / 2 : 0);
    this.changed();
  };
  toWorld = (sx: number, sy: number): Pt => ({ x: (sx - this.ui.panX) / this.ui.zoom, y: (sy - this.ui.panY) / this.ui.zoom });
  toScreen = (x: number, y: number): Pt => ({ x: x * this.ui.zoom + this.ui.panX, y: y * this.ui.zoom + this.ui.panY });
  zoomAt = (z: number, sx = this.view.w / 2, sy = this.view.h / 2) => {
    z = clamp(z, 0.05, 16);
    const w = this.toWorld(sx, sy);
    this.ui.zoom = z;
    this.ui.panX = sx - w.x * z;
    this.ui.panY = sy - w.y * z;
    this.changed();
  };
  zoom100 = () => {
    this.zoomAt(1);
    const a = this.toScreen(this.doc.width / 2, this.doc.height / 2);
    this.ui.panX += this.view.w / 2 - a.x;
    this.ui.panY += this.view.h / 2 - a.y;
    this.changed();
  };
  toggle = (key: 'grid' | 'rulers' | 'autoKey' | 'showLayers' | 'showInsp') => {
    this.ui[key] = !this.ui[key];
    this.changed();
    if (key === 'autoKey') this.toast(this.ui.autoKey ? 'Auto-key on: every change writes a keyframe' : 'Auto-key off');
  };

  /* ---------- overlays ---------- */
  toast = (msg: string) => { this.ui.toast = { msg, id: ++this.toastSeq }; this.changed(); };
  openExport = (tab: ExportTab = 'json') => { this.ui.exportTab = tab; this.changed(); };
  closeExport = () => { this.ui.exportTab = null; this.changed(); };
  openMovie = () => { this.pauseIfPlaying(); this.end(); this.ui.exportTab = null; this.ui.movie = true; this.changed(); };
  closeMovie = () => { this.ui.movie = false; this.changed(); };
}

export const ed = new Editor();
