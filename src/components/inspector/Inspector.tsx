import { Brush, Eraser, Sparkles, Grid3x3, Scissors, Bone, ArrowLeft, Package, PencilLine, Unlink, AudioLines, MonitorPlay, Route, Spline, Video, ChevronLeft, ChevronRight, Copy, Crop, Crosshair, Diamond, Group, Music, Replace, Ungroup, Volume2, FlipHorizontal2, FlipVertical2, ImageUp, PenTool, RotateCcw, SlidersHorizontal, Trash2, Combine, Shapes } from 'lucide-react';
import { TRACE_PRESETS } from '../../core/trace';
import { useState } from 'react';
import { getAsset } from '../../core/assets';
import { sourceDur } from '../../core/audio';
import { guessShapes } from '../../core/lipsync';
import { cropOf } from '../../core/geometry';
import { kidsOf, shownChild } from '../../core/scene';
import { BZ_PRESETS, bzOf, EASE_LABEL } from '../../core/easing';
import { FPS_OPTIONS, TRANSITION_NAME, TRANSITIONS, TYPE_NAME } from '../../core/model';
import { transOf } from '../../core/program';
import { PLAY_MODES, PLAY_NAME } from '../../core/symbolLib';
import { hasAnim, numAt, PMAP, valueAt } from '../../core/props';
import { isJoint } from '../../core/bones';
import type { AnimKey, AudioClip, Ease, Fps, Layer, PlayMode, TransitionType } from '../../core/types';
import { num } from '../../core/util';
import { ed, type KeyEntry } from '../../state/editor';
import { paintedOk } from '../../core/skin';
import { replaceImageFile, replaceSoundFile } from '../../state/importFiles';
import { useFrameTime, useVersion } from '../../state/hooks';
import { TypeIcon } from '../icons';
import { CurveEditor } from './CurveEditor';
import { Check, ColorField, KeyButton, NumField, SelectField, TextField } from './fields';

function AnimField({ L, p, t }: { L: Layer; p: AnimKey; t: number }) {
  const P = PMAP[p], v = valueAt(L, p, t), dis = L.locked;
  const kb = <KeyButton L={L} p={p} />;
  return P.color ? (
    <ColorField label={P.label} value={String(v)} disabled={dis} onChange={(c) => ed.setAnim(p, c)} after={kb} />
  ) : (
    <NumField label={P.label} value={v as number} mult={P.mult} dec={P.dec} step={P.step} unit={P.unit} min={P.min} max={P.max}
      disabled={dis} onChange={(n) => ed.setAnim(p, n)} after={kb} />
  );
}

/** Settings of the symbol open for editing. */
function SymbolDocInspector() {
  const d = ed.doc, id = ed.symbol!, n = ed.instancesOf(id).length;
  return (
    <section className="sec">
      <h4><Package size={14} /> Symbol</h4>
      <div className="fw"><span className="cap">Name</span><div className="fld"><TextField label="Symbol name" value={d.name} onChange={(v) => ed.setDocProp('name', v)} /></div></div>
      <div className="g2">
        <NumField label="Length" value={d.duration} step={0.5} unit="s" min={0.05} max={120} lazy onChange={(v) => ed.setDocProp('duration', v)} />
        <div />
      </div>
      <Check label="Loop playback here" checked={d.loop} onChange={(v) => ed.setDocProp('loop', v)} />
      <p className="note">
        The symbol has its own timeline: for a cycle (a walk, a blink, a wing flap) make the last frame lead back into the first,
        and set Length to one round. {n} cop{n === 1 ? 'y uses' : 'ies use'} it; each copy picks how it plays (Loop, Ping-pong, Play once).
      </p>
      <p className="note">⊕ on the stage is the symbol's registration point: a copy's X / Y puts this point there.</p>
      <button type="button" className="btn full" onClick={ed.closeSymbol}><ArrowLeft size={14} /> Back to scene</button>
    </section>
  );
}

/** Bones: pin, and how far the joint may turn. */
function JointSection({ L, t }: { L: Layer; t: number }) {
  const dis = L.locked, P = L.props, joint = isJoint(ed.doc, L, t);
  return (
    <section className="sec">
      <h4><Bone size={14} /> Joint</h4>
      <Check label="Pin: stays put when the body moves" checked={P.pin} disabled={dis} onChange={(v) => ed.setStatic('pin', v)} />
      {joint && <Check label="Limit rotation" checked={P.limit} disabled={dis} onChange={(v) => ed.setStatic('limit', v)} />}
      {joint && P.limit && (
        <div className="g2">
          <NumField label="Min" value={P.rmin} unit="°" dec={0} min={-3600} max={3600} disabled={dis} onChange={(v) => ed.setStatic('rmin', v)} />
          <NumField label="Max" value={P.rmax} unit="°" dec={0} min={-3600} max={3600} disabled={dis} onChange={(v) => ed.setStatic('rmax', v)} />
        </div>
      )}
      <p className="note">
        {joint
          ? `A joint: it turns around its pivot when the bones tool (J) drags a part below it. Rotation now: ${num(numAt(L, 'rotation', t), 1)}°. A limit keeps an elbow or a knee from bending the wrong way.`
          : 'Not a joint: its pivot sits in its middle or where its group turns. Move the pivot to the end it hangs from (a shoulder, a hip) to make it one.'}
      </p>
    </section>
  );
}

/** How an instance plays its symbol. */
function SymbolFields({ L }: { L: Layer }) {
  const P = L.props, dis = L.locked, S = ed.symDef(P.symbol);
  const opts: [string, string][] = ed.project.symbols.map((s) => [s.id, s.name]);
  if (!S) opts.unshift([P.symbol, '(deleted symbol)']);
  const n = S ? ed.instancesOf(S.id).length : 0;
  return (
    <>
      <SelectField<string> label="Symbol" value={P.symbol} options={opts} disabled={dis} onChange={(v) => ed.setInstanceSymbol(v)} />
      <SelectField<PlayMode> label="Play" value={P.play} options={PLAY_MODES.map((m) => [m, PLAY_NAME[m]])} disabled={dis} onChange={(v) => ed.setStatic('play', v)} />
      <div className="g2">
        <NumField label="Start" value={P.start} unit="s" step={0.1} dec={2} min={0} max={600} disabled={dis} onChange={(v) => ed.setStatic('start', v)} />
        <NumField label="Speed" value={P.speed} unit="×" step={0.1} dec={2} min={0} max={8} disabled={dis} onChange={(v) => ed.setStatic('speed', v)} />
      </div>
      <div className="g2">
        <NumField label="First frame" value={P.offset} unit="s" step={1 / ed.doc.fps} dec={2} min={0} max={S ? S.duration : 600} disabled={dis} onChange={(v) => ed.setStatic('offset', v)} />
        <div />
      </div>
      <div className="btnrow">
        <button type="button" className="btn" disabled={!S} onClick={() => S && ed.editSymbol(S.id)} title="Double-click the copy on the stage does the same"><PencilLine size={14} /> Edit symbol</button>
        <button type="button" className="btn" disabled={dis || !S} onClick={ed.breakApart} title="Turn this copy into a group of ordinary layers"><Unlink size={14} /> Break apart</button>
      </div>
      <p className="note">
        {S
          ? `${S.name}: ${num(S.duration, 2)}s, used ${n} time${n === 1 ? '' : 's'}. Loop repeats it, Ping-pong plays it forward then back, Play once stops on its last frame. Start: when it begins in this scene. First frame: where in the symbol it begins (copies of one cycle out of step look less alike).`
          : 'Its symbol was deleted: pick another one, or delete this layer.'}
      </p>
    </>
  );
}

function SceneInspector() {
  if (ed.symbol) return <SymbolDocInspector />;
  const d = ed.doc, i = ed.scene, n = ed.project.scenes.length, tr = transOf(d);
  return (
    <>
      <section className="sec">
        <h4>Scene {i + 1} of {n}</h4>
        <div className="fw"><span className="cap">Name</span><div className="fld"><TextField label="Scene name" value={d.name} onChange={(v) => ed.setDocProp('name', v)} /></div></div>
        <div className="g2">
          <NumField label="Width" value={d.width} dec={0} min={16} max={4096} int lazy onChange={(v) => ed.setDocProp('width', v)} />
          <NumField label="Height" value={d.height} dec={0} min={16} max={4096} int lazy onChange={(v) => ed.setDocProp('height', v)} />
        </div>
        <ColorField label="Background" value={d.background} onChange={(v) => ed.setDocProp('background', v)} />
        <div className="g2">
          <NumField label="Length" value={d.duration} step={0.5} unit="s" min={0.5} max={120} lazy onChange={(v) => ed.setDocProp('duration', v)} />
          <SelectField<Fps> label="FPS" value={d.fps} options={FPS_OPTIONS.map((f) => [f, String(f)])} onChange={(v) => ed.setDocProp('fps', v)} />
        </div>
        <Check label="Loop playback" checked={d.loop} onChange={(v) => ed.setDocProp('loop', v)} />
        {i > 0 && (
          <div className="g2" style={{ marginTop: 10 }}>
            <SelectField<TransitionType> label="Transition in" value={tr.type} options={TRANSITIONS.map((t) => [t, TRANSITION_NAME[t]])}
              onChange={(v) => ed.setTransition(i, { type: v })} />
            <NumField label="Transition length" value={tr.dur} unit="s" step={0.05} dec={2} min={0.05} max={5} disabled={tr.type === 'cut'}
              onChange={(v) => ed.setTransition(i, { dur: v })} />
          </div>
        )}
        <p className="note">Size and FPS are the same for every scene of the movie. Scenes: the strip above the timeline (PageUp / PageDown switch).</p>
        <p className="note">Select a layer on the stage or in the Layers panel to edit it. Nothing selected shows these scene settings.</p>
      </section>
      <section className="sec tips">
        <h4>Shortcuts</h4>
        <dl>
          {[
            ['V R E S T P A B F D H', 'Select, rectangle, ellipse, star, text, pen, lasso, brush, paint bucket, eyedropper, hand'],
            ['Space', 'Play / pause · hold and drag to pan'],
            ['K', 'Keyframe selected layers'],
            [', .', 'Step one frame · Shift jumps keyframes'],
            ['Del', 'Delete selected keys, else layers'],
            ['Ctrl Z / ⇧Z', 'Undo / redo'],
            ['Ctrl D', 'Duplicate layer'],
            ['Ctrl G / ⇧G', 'Group / ungroup'],
            ['[ ]', 'Previous / next part of a swap group'],
            ['M', 'Mute / unmute sound in the editor'],
            ['C', 'Camera view: the shot as exported'],
            ['B · Alt', 'Brush · erase while held'],
            ['Ctrl C X V', 'Copy, cut, paste: layers, keyframes or a sound, into any scene'],
            ['Ctrl Shift V', 'Paste in place'],
            ['O', 'Onion skin'],
            ['Dbl-click · Esc', 'Step into a group · back out'],
            ['Ctrl click', 'Pick a layer inside a group directly'],
            ['I · Ctrl V', 'Import / paste a picture (or drop it on the stage)'],
            ['F8', 'Make a symbol of the selection (Library tab)'],
            ['J', 'Bones: drag a hand or foot, the limb bends'],
            ['P · X', 'Outline a part of a picture, cut it out (Shift+X keeps the picture whole)'],
            ['Q', 'Magic wand: click a picture to outline what looks alike (Shift adds, Alt takes away)'],
            ['W', 'Bend the selected picture with a mesh (drag its points; Esc or W when done)'],
            ['F9', 'Ease in-out on selected keys'],
            ['Ctrl wheel', 'Zoom · wheel pans'],
            ['⇧1 ⇧0', 'Fit artboard / 100%'],
          ].map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>
    </>
  );
}

function ShapeFields({ L }: { L: Layer }) {
  const P = L.props, dis = L.locked;
  const wh = (
    <div className="g2">
      <NumField label="W" value={P.w} dec={1} min={1} disabled={dis} onChange={(v) => ed.setStatic('w', v)} />
      <NumField label="H" value={P.h} dec={1} min={1} disabled={dis} onChange={(v) => ed.setStatic('h', v)} />
    </div>
  );
  switch (L.type) {
    case 'symbol':
      return <SymbolFields L={L} />;
    case 'group': {
      const n = kidsOf(ed.doc, L.id).length;
      return (
        <>
          <Check label="Swap group: show one part at a time" checked={P.swapMode} disabled={dis} onChange={(v) => ed.setSwapMode(L, v)} />
          {P.swapMode && <SwapPicker G={L} />}
          {P.swapMode && <LipSyncBox G={L} />}
          <p className="note">
            {n} layer{n === 1 ? '' : 's'} inside. Moving, rotating, scaling or fading the group moves everything in it, and the parts keep
            their own animation. Double-click it on the stage to work inside it; Esc steps back out.
          </p>
          <button type="button" className="btn full" style={{ marginTop: 10 }} disabled={dis} onClick={ed.ungroupSelection}><Ungroup size={14} /> Ungroup</button>
        </>
      );
    }
    case 'rect':
      return <>{wh}<NumField label="Corner radius" value={P.radius} dec={1} min={0} disabled={dis} onChange={(v) => ed.setStatic('radius', v)} /></>;
    case 'ellipse':
      return wh;
    case 'star':
      return (
        <>
          {wh}
          <div className="g2">
            <NumField label="Points" value={P.points} dec={0} min={3} max={32} int disabled={dis} onChange={(v) => ed.setStatic('points', v)} />
            <NumField label="Inner" value={P.inner} mult={100} dec={0} unit="%" min={0.05} max={1} disabled={dis} onChange={(v) => ed.setStatic('inner', v)} />
          </div>
        </>
      );
    case 'text':
      return (
        <>
          <TextField multiline className="ta" label="Text content" value={P.text} disabled={dis} onChange={(v) => ed.setStatic('text', v)} />
          <div className="g2">
            <NumField label="Size" value={P.fontSize} dec={0} min={4} max={800} disabled={dis} onChange={(v) => ed.setStatic('fontSize', v)} />
            <SelectField<number> label="Weight" value={P.fontWeight} disabled={dis} onChange={(v) => ed.setStatic('fontWeight', v)}
              options={[[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Black']]} />
          </div>
          <SelectField<string> label="Font" value={P.fontFamily} disabled={dis} onChange={(v) => ed.setStatic('fontFamily', v)}
            options={[['Inter', 'Inter'], ['JetBrains Mono', 'JetBrains Mono'], ['Georgia', 'Georgia'], ['system-ui', 'System UI']]} />
        </>
      );
    case 'image':
      return <ImageFields L={L} />;
    case 'path': {
      const editing = ed.ui.editPath === L.id, i = ed.ui.editPt, pt = editing && i !== null ? P.pts[i] : undefined;
      return (
        <>
          <div className="g2">
            <Check label="Closed" checked={P.closed} disabled={dis} onChange={(v) => ed.setStatic('closed', v)} />
            <Check label="Smooth" checked={P.smooth} disabled={dis} onChange={(v) => ed.setStatic('smooth', v)} />
          </div>
          <button type="button" className={'btn full' + (editing ? ' primary' : '')} disabled={dis || !L.visible}
            onClick={() => (editing ? ed.exitPathEdit() : ed.enterPathEdit(L))}>
            <PenTool size={14} /> {editing ? 'Done editing points' : 'Edit points'}
          </button>
          {pt && i !== null && (
            <div className="g2" style={{ marginTop: 8 }}>
              <NumField label={`Point ${i + 1} X`} value={pt[0]} dec={1} onChange={(v) => ed.setPathPoint(i, v, P.pts[i][1])} />
              <NumField label={`Point ${i + 1} Y`} value={pt[1]} dec={1} onChange={(v) => ed.setPathPoint(i, P.pts[i][0], v)} />
            </div>
          )}
          {P.closed && P.pts.length >= 3 && <CutBox L={L} />}
          <p className="note">
            {P.pts.length} points.{' '}
            {editing
              ? 'Drag points on the stage (Shift keeps them on a line) · double-click the outline to add one · Delete removes the selected point · arrows nudge it.'
              : 'Double-click the path on the stage, press Enter, or use Edit points to move its points; the shape follows.'}
          </p>
        </>
      );
    }
  }
}

/** The picture as it shows on stage: cropped and flipped. */
function CropPreview({ src, name, aw, ah, L, flip }: { src: string; name: string; aw: number; ah: number; L: Layer; flip: string }) {
  const cr = cropOf(L.props), ratio = (cr.w * aw) / (cr.h * ah);
  return (
    <div className="imgprev">
      <div className="imgcrop" style={{ width: `min(100%, ${96 * ratio}px)`, aspectRatio: String(ratio), transform: flip }}>
        <img src={src} alt={name}
          style={{ width: `${100 / cr.w}%`, height: `${100 / cr.h}%`, left: `${(-cr.x / cr.w) * 100}%`, top: `${(-cr.y / cr.h) * 100}%` }} />
      </div>
    </div>
  );
}

/** A closed path: cut the picture under it along this outline. */
function CutBox({ L }: { L: Layer }) {
  const pic = ed.cutTarget(L);
  return (
    <div className="cutbox">
      <h5><Scissors size={13} /> Cut out of a picture</h5>
      {pic ? (
        <>
          <div className="btnrow">
            <button type="button" className="btn primary" onClick={() => ed.cutOut(false)} title="The part becomes a layer; the picture keeps a hole there (X)"><Scissors size={14} /> Cut out</button>
            <button type="button" className="btn" onClick={() => ed.cutOut(true)} title="The part becomes a layer; the picture stays whole (Shift+X)"><Copy size={14} /> Copy out</button>
            <button type="button" className="btn" disabled={ed.ui.filling !== null} onClick={() => void ed.eraseUnder(L)} title="Remove this part from the picture and paint in what would be behind it"><Eraser size={14} /> Erase</button>
          </div>
          <p className="note">From <b>{pic.name}</b>. The outline becomes a layer of its own (an arm, the head, the mouth) that turns around its pivot. Name the path first (e.g. Arm) and the part gets that name.</p>
        </>
      ) : (
        <p className="note">Draw this outline over a picture (or select the picture too) to cut that part out.</p>
      )}
    </div>
  );
}

const MESH_SIZES = [3, 4, 6, 8];

/** Mesh warp: bend the picture by dragging the points of a grid laid over it. */
function WarpBox({ L }: { L: Layer }) {
  const P = L.props, dis = L.locked, editing = ed.ui.editMesh === L.id, has = P.meshC > 0;
  const bent = has && !!String(valueAt(L, 'warp', ed.curT())), keyed = !!L.tracks.warp?.length;
  return (
    <div className="cutbox">
      <h5><Grid3x3 size={13} /> Mesh (bend the picture)</h5>
      {!has ? (
        <>
          <div className="btnrow">
            {MESH_SIZES.slice(0, 3).map((n) => (
              <button key={n} type="button" className="btn" disabled={dis} onClick={() => ed.addMesh(L, n)}>{n}×{n}</button>
            ))}
          </div>
          <p className="note">Lay a grid over the picture and drag its points to bend it: a cheek puffs, a sleeve curls, a mouth part stretches. Keys animate it (W).</p>
          <SkinBox L={L} />
        </>
      ) : (
        <>
          <div className="btnrow">
            <button type="button" className={'btn' + (editing ? ' primary' : '')} disabled={dis || !L.visible}
              onClick={() => (editing ? ed.exitMeshEdit() : ed.enterMeshEdit(L))} title="W">
              <Grid3x3 size={14} /> {editing ? 'Done bending' : 'Edit mesh'}
            </button>
            <KeyButton L={L} p="warp" />
          </div>
          <div className="btnrow">
            <button type="button" className="btn" disabled={dis || !bent} onClick={() => ed.resetWarp(L)} title="Back to the unbent picture (a key, if Warp is animated)">
              <RotateCcw size={14} /> Straighten
            </button>
            <button type="button" className="btn danger" disabled={dis} onClick={() => ed.removeMesh(L)}><Trash2 size={14} /> Remove mesh</button>
          </div>
          <SelectField label="Grid" value={String(P.meshC)} disabled={dis}
            options={MESH_SIZES.map((n) => [String(n), `${n} × ${n}`] as [string, string])}
            onChange={(v) => { if (+v !== P.meshC && (!bent && !keyed || confirm('A new grid starts unbent: the bending and its keys go. Go on?'))) ed.addMesh(L, +v); }} />
          <Check label="Soft: neighbouring points follow" checked={ed.ui.meshSoft} onChange={ed.setMeshSoft} />
          <p className="note">
            {editing
              ? 'Drag a point on the stage; Alt while dragging flips Soft. Click outside the picture, Esc or W when done.'
              : 'Bent pictures animate like any property: ◆ keys the bend at the playhead, and it blends smoothly between keys.'}
            {' '}SVG export shows the picture unbent.
          </p>
          <SkinBox L={L} />
        </>
      )}
    </div>
  );
}

const BLENDS: [string, string][] = [['2', 'Wide'], ['4', 'Normal'], ['8', 'Tight']];
const REACHES: [string, string][] = [['0.4', 'Near the bones'], ['0.75', 'Normal'], ['1.5', 'Far'], ['10', 'Whole picture']];

/** The mesh bound to bones: the picture bends where the parts next to it turn (an elbow, a knee). */
function SkinBox({ L }: { L: Layer }) {
  const P = L.props, dis = L.locked, parts = [...ed.skinParts(L)];
  const turning = parts.filter(([, p]) => !p.carries);
  const painting = ed.ui.weightPic === L.id, painted = paintedOk(P), col = ed.ui.weightCol;
  return (
    <div className="skinbox">
      <h5><Bone size={13} /> Bones</h5>
      {!P.skin.length ? (
        <>
          <button type="button" className="btn full" disabled={dis} onClick={() => ed.bindSkin(L)}><Bone size={14} /> Bind to bones</button>
          <p className="note">
            Lay the picture over the skeleton in its rest pose (a straight arm), then bind: it bends with the bones that cross it.
            E.g. bind the upper arm and it bends smoothly at the elbow when the forearm turns.
          </p>
        </>
      ) : (
        <>
          <ul className="skinlist">
            {turning.map(([id, p]) => (
              <li key={id} className={(p.gone ? 'gone' : '') + (painting && P.skin[col]?.id === id ? ' on' : '')}
                onClick={painting ? () => ed.setWeightCol(P.skin.findIndex((b) => b.id === id)) : undefined}>
                <Bone size={12} /> <span>{p.name}</span>
                <button type="button" className="ib" disabled={dis} title={`Stop following ${p.name}`} aria-label={`Unbind ${p.name}`} onClick={() => ed.unbindSkin(L, id)}>×</button>
              </li>
            ))}
          </ul>
          <button type="button" className={'btn full' + (painting ? ' on' : '')} disabled={dis} aria-pressed={painting}
            onClick={() => (painting ? ed.stopWeights() : ed.startWeights(L))}
            title="Paint on the picture how much each part follows each bone (red = fully, blue = not at all)"><Brush size={14} /> {painting ? 'Painting weights… (Esc ends)' : 'Paint weights'}</button>
          {painted && (
            <div className="btnrow" style={{ alignItems: 'center', marginBottom: 8 }}>
              <span className="note" style={{ margin: 0, flex: 1 }}>Painted by hand</span>
              <button type="button" className="btn" disabled={dis} onClick={() => ed.resetWeights(L)} title="Drop the painted weights and work them out from the bones again (then Blend and Reach apply)">Auto weights</button>
            </div>
          )}
          <SelectField label="Blend" value={String(P.skinBlend)} disabled={dis || painted}
            options={BLENDS.some(([v]) => +v === P.skinBlend) ? BLENDS : [...BLENDS, [String(P.skinBlend), String(P.skinBlend)]]}
            onChange={(v) => ed.setSkinBlend(L, +v)} />
          <SelectField label="Reach" value={String(P.skinReach)} disabled={dis || painted}
            options={REACHES.some(([v]) => +v === P.skinReach) ? REACHES : [...REACHES, [String(P.skinReach), String(P.skinReach)]]}
            onChange={(v) => ed.setSkinReach(L, +v)} />
          <div className="btnrow">
            <button type="button" className="btn" disabled={dis} onClick={() => ed.bindSkin(L)} title="Bind again: the pose at the playhead becomes the rest pose, where the picture is unbent">Rebind here</button>
            <button type="button" className="btn" disabled={dis} onClick={() => ed.unbindSkin(L)}><Unlink size={14} /> Unbind</button>
          </div>
          <p className="note">
            The picture bends with {turning.length ? turning.map(([, p]) => p.name).join(', ') : 'no bone any more'}.
            Blend: how far the bend spreads from each joint (Wide is softer). Reach: how far from the bones the picture follows them; farther it stays put.
            Paint weights to set by hand where it follows which bone.
          </p>
        </>
      )}
    </div>
  );
}

function ImageFields({ L }: { L: Layer }) {
  const P = L.props, dis = L.locked, a = getAsset(P.asset);
  const [keep, setKeep] = useState(true);
  const ratio = P.w / Math.max(1e-6, P.h);
  const flip = `scale(${P.flipX ? -1 : 1}, ${P.flipY ? -1 : 1})`;
  return (
    <>
      {a
        ? <CropPreview src={a.src} name={a.name} aw={a.w} ah={a.h} L={L} flip={flip} />
        : <p className="note warn">This picture's data is missing (the scene was opened without it). Use Replace to pick it again.</p>}
      <div className="g2">
        <NumField label="W" value={P.w} dec={1} min={1} disabled={dis}
          onChange={(v) => { ed.setStatic('w', v); if (keep) ed.setStatic('h', v / ratio); }} />
        <NumField label="H" value={P.h} dec={1} min={1} disabled={dis}
          onChange={(v) => { ed.setStatic('h', v); if (keep) ed.setStatic('w', v * ratio); }} />
      </div>
      <Check label="Keep aspect ratio" checked={keep} onChange={setKeep} />
      <NumField label="Corner radius" value={P.radius} dec={1} min={0} disabled={dis} onChange={(v) => ed.setStatic('radius', v)} />
      <CropFields L={L} />
      <WarpBox L={L} />
      <TraceBox L={L} />
      {(P.clips.length > 0 || P.holes.length > 0) && (
        <div className="cutbox">
          <h5><Scissors size={13} /> {P.clips.length ? 'Cut-out part' : 'Picture with parts cut out'}</h5>
          <div className="btnrow">
            {P.clips.length > 0 && <button type="button" className="btn" disabled={dis} onClick={() => ed.clearCut(L, 'clips')} title="Remove the outline: the whole picture shows again">Show whole picture</button>}
            {P.holes.length > 0 && <button type="button" className="btn primary" disabled={dis || ed.ui.filling !== null} onClick={() => void ed.fillHoles(L)} title="Paint in what was behind the cut-out parts, from the picture around them (the parts keep their pixels)"><Sparkles size={14} /> {ed.ui.filling !== null ? `Filling… ${Math.round(ed.ui.filling * 100)}%` : `Fill hole${P.holes.length > 1 ? 's' : ''}`}</button>}
            {P.holes.length > 0 && <button type="button" className="btn" disabled={dis} onClick={() => ed.clearCut(L, 'holes')} title="Show the picture whole again where parts were cut out">Close {P.holes.length} hole{P.holes.length > 1 ? 's' : ''}</button>}
          </div>
        </div>
      )}
      <div className="btnrow" style={{ marginTop: 10 }}>
        <button type="button" className={'btn' + (P.flipX ? ' on' : '')} disabled={dis} aria-pressed={P.flipX}
          onClick={() => ed.act(() => ed.setStatic('flipX', !P.flipX))}><FlipHorizontal2 size={14} /> Flip H</button>
        <button type="button" className={'btn' + (P.flipY ? ' on' : '')} disabled={dis} aria-pressed={P.flipY}
          onClick={() => ed.act(() => ed.setStatic('flipY', !P.flipY))}><FlipVertical2 size={14} /> Flip V</button>
      </div>
      <div className="btnrow">
        <button type="button" className="btn" disabled={dis || !a} onClick={() => ed.sizeImages('original')} title="Source pixel size">Original size</button>
        <button type="button" className="btn" disabled={dis} onClick={() => ed.sizeImages('fit')} title="Whole picture inside the artboard, centred">Fit artboard</button>
        <button type="button" className="btn" disabled={dis} onClick={() => ed.sizeImages('cover')} title="Cover the whole artboard, centred">Fill artboard</button>
        <button type="button" className="btn" disabled={dis} onClick={() => void replaceImageFile(L)}><ImageUp size={14} /> Replace…</button>
      </div>
      <p className="note">
        {a ? `${a.name} · source ${a.w}×${a.h}px. ` : ''}
        Corner handles keep the proportions (Shift frees them). Double-click the picture or press Enter to crop it. Animate it with Transform, Opacity and Effects below.
      </p>
    </>
  );
}

/** Trace the picture into flat-colour shapes (vector trace). */
function TraceBox({ L }: { L: Layer }) {
  const dis = L.locked || !getAsset(L.props.asset), on = ed.ui.trace?.pic === L.id;
  return (
    <div className="cutbox">
      <h5><Shapes size={13} /> Trace to shapes</h5>
      <div className="chips">
        {TRACE_PRESETS.map(([name, hint, p]) => (
          <button key={name} type="button" className="chip" disabled={dis || on} title={hint} onClick={() => ed.traceStart(L, p)}>{name}</button>
        ))}
      </div>
      <p className="note">Turns the picture into flat-colour vector shapes: recolour them, erase, cut, group and animate them like your own drawing. A drawing on paper (Line art) becomes clean lines. The picture is hidden, not deleted.</p>
    </div>
  );
}

const ASPECTS: [string, number][] = [['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16]];

function CropFields({ L }: { L: Layer }) {
  const P = L.props, dis = L.locked, a = getAsset(P.asset), cr = cropOf(P), cropping = ed.ui.crop === L.id;
  const full = cr.x === 0 && cr.y === 0 && cr.w === 1 && cr.h === 1;
  // values in source pixels when the picture is known, else in percent
  const sw = a?.w ?? 100, sh = a?.h ?? 100, unit = a ? 'px' : '%';
  const set = (k: 'x' | 'y' | 'w' | 'h', v: number) => ed.cropTo(L, { ...cropOf(L.props), [k]: k === 'x' || k === 'w' ? v / sw : v / sh });
  return (
    <div className="cropbox">
      <div className="btnrow">
        <button type="button" className={'btn' + (cropping ? ' primary' : '')} disabled={dis || !L.visible}
          onClick={() => (cropping ? ed.exitCrop() : ed.enterCrop(L))}>
          <Crop size={14} /> {cropping ? 'Done cropping' : 'Crop'}
        </button>
        <button type="button" className="btn" disabled={dis || full} onClick={() => ed.resetCrop(L)}>Reset crop</button>
      </div>
      <div className="chips">
        {ASPECTS.map(([n, r]) => (
          <button key={n} type="button" className="chip" disabled={dis} title={`Crop to ${n}`} onClick={() => ed.cropAspect(L, r)}>{n}</button>
        ))}
      </div>
      <div className="g2">
        <NumField label="Crop X" value={cr.x * sw} dec={0} min={0} unit={unit} disabled={dis} onChange={(v) => set('x', v)} />
        <NumField label="Crop Y" value={cr.y * sh} dec={0} min={0} unit={unit} disabled={dis} onChange={(v) => set('y', v)} />
      </div>
      <div className="g2">
        <NumField label="Crop W" value={cr.w * sw} dec={0} min={1} unit={unit} disabled={dis} onChange={(v) => set('w', v)} />
        <NumField label="Crop H" value={cr.h * sh} dec={0} min={1} unit={unit} disabled={dis} onChange={(v) => set('h', v)} />
      </div>
    </div>
  );
}

function EffectsSection({ L, t }: { L: Layer; t: number }) {
  return (
    <section className="sec">
      <h4>Effects</h4>
      <div className="g2"><AnimField L={L} p="blur" t={t} /><AnimField L={L} p="hue" t={t} /></div>
      <div className="g2"><AnimField L={L} p="brightness" t={t} /><AnimField L={L} p="contrast" t={t} /></div>
      <div className="g2">
        <AnimField L={L} p="saturate" t={t} />
        <button type="button" className="btn" style={{ alignSelf: 'end' }} disabled={L.locked} onClick={ed.resetEffects}>
          <RotateCcw size={14} /> Reset
        </button>
      </div>
      <p className="note">Saturation 0% makes it black and white. Effects can be keyframed like any other property.</p>
    </section>
  );
}

/** Which part a swap group shows at the playhead; ◆ keys it, so mouths and eyes can be timed frame by frame. */
function SwapPicker({ G }: { G: Layer }) {
  const t = useFrameTime(), kids = kidsOf(ed.doc, G.id), cur = shownChild(ed.doc, G, t), dis = ed.isLocked(G);
  return (
    <div className="swapbox">
      <div className="swaphead">
        <span className="cap">Show at this frame</span>
        <button type="button" className="ib sm" disabled={dis} onClick={() => ed.stepSwap(-1)} title="Previous part ([)" aria-label="Previous part"><ChevronLeft size={14} /></button>
        <button type="button" className="ib sm" disabled={dis} onClick={() => ed.stepSwap(1)} title="Next part (])" aria-label="Next part"><ChevronRight size={14} /></button>
        <KeyButton L={G} p="swap" />
      </div>
      <div className="swaplist">
        {kids.map((k) => (
          <button key={k.id} type="button" className={'chip' + (k.id === cur ? ' on' : '')} disabled={dis} aria-pressed={k.id === cur}
            onClick={() => ed.showSwap(G, k.id)}>{k.name}</button>
        ))}
        {!kids.length && <span className="note">Drag layers into this group in the Layers panel.</span>}
      </div>
    </div>
  );
}

/** Mouth keys from a sound's loudness. */
function LipSyncBox({ G }: { G: Layer }) {
  const kids = kidsOf(ed.doc, G.id), clips = ed.doc.audio, dis = ed.isLocked(G);
  const [clip, setClip] = useState(() => clips[0]?.id ?? '');
  const [shapes, setShapes] = useState<string[]>(() => guessShapes(kids));
  const [gate, setGate] = useState(0.15);
  const [hold, setHold] = useState(2);
  const [after, setAfter] = useState('');
  if (kids.length < 2) return null;
  if (!clips.length) return <p className="note">Add a sound (♪ on the timeline) to make this mouth talk automatically.</p>;
  const cur = clips.some((c) => c.id === clip) ? clip : clips[0].id;
  const parts: [string, string][] = kids.map((k) => [k.id, k.name]);
  const opt: [string, string][] = [['', '— not used —'], ...parts];
  const setShape = (i: number) => (v: string) => setShapes((s) => s.map((x, j) => (j === i ? v : x)));
  return (
    <div className="lipbox">
      <h5><AudioLines size={14} /> Lip sync from sound</h5>
      <SelectField<string> label="Sound" value={cur} options={clips.map((c): [string, string] => [c.id, c.name])} onChange={setClip} />
      <div className="g2">
        <SelectField<string> label="Silence" value={shapes[0]} options={parts} onChange={setShape(0)} />
        <SelectField<string> label="Quiet" value={shapes[1]} options={opt} onChange={setShape(1)} />
        <SelectField<string> label="Medium" value={shapes[2]} options={opt} onChange={setShape(2)} />
        <SelectField<string> label="Loud" value={shapes[3]} options={opt} onChange={setShape(3)} />
        <NumField label="Silence below" value={gate} mult={100} dec={0} unit="%" min={0} max={0.9} onChange={setGate} />
        <NumField label="Hold at least" value={hold} dec={0} int unit="f" min={1} max={12} onChange={setHold} />
      </div>
      <SelectField<string> label="When the sound ends" value={after} options={[['', 'Keep what was there'], ...parts]} onChange={setAfter} />
      <button type="button" className="btn primary full" style={{ marginTop: 8 }} disabled={dis}
        onClick={() => ed.lipSync(G, cur, shapes, { gate, hold, after })}><AudioLines size={14} /> Generate lip sync</button>
      <p className="note">
        Each frame picks a mouth by how loud the sound is there. It replaces this group's keys while the sound plays; Ctrl+Z undoes it.
        Raise "Silence below" if the mouth moves during breaths, raise "Hold" if it flickers.
      </p>
    </div>
  );
}

function KeySection({ es }: { es: KeyEntry[] }) {
  const e = es[0], P = PMAP[e.p], one = es.length === 1, dis = e.L.locked, bz = bzOf(e.k);
  return (
    <section className="sec">
      <h4><Diamond size={12} /> {one ? `Keyframe · ${e.L.name} · ${P.label}` : `${es.length} keyframes selected`}</h4>
      {one && (
        <>
          <div className="g2">
            <NumField label="Frame" value={Math.round(e.k.t * ed.doc.fps)} dec={0} min={0} int lazy disabled={dis} onChange={(v) => ed.setKeyFrame(v)} />
            {!P.color && !P.discrete && !P.warp && (
              <NumField label="Value" value={e.k.v as number} mult={P.mult} dec={P.dec} unit={P.unit} min={P.min} max={P.max} disabled={dis}
                onChange={(v) => ed.setKeyValue(v)} />
            )}
          </div>
          {P.color && <ColorField label="Value" value={String(e.k.v)} disabled={dis} onChange={(v) => ed.setKeyValue(v)} />}
          {P.discrete && (
            <SelectField<string> label="Shows" value={String(e.k.v)} disabled={dis} onChange={(v) => ed.setKeyValue(v)}
              options={kidsOf(ed.doc, e.L.id).map((k): [string, string] => [k.id, k.name])} />
          )}
        </>
      )}
      {P.discrete ? <p className="note">Swap keys switch instantly and hold until the next key.</p> : <>
      <div className="row">
        <span className="lbl">Easing to next key</span>
        <div className="fld">
          <select value={e.k.ease} disabled={dis} aria-label="Easing" onChange={(ev) => ed.act(() => ed.setKeyEase(ev.target.value as Ease))}>
            {(Object.keys(EASE_LABEL) as Ease[]).map((k) => <option key={k} value={k}>{EASE_LABEL[k]}</option>)}
          </select>
        </div>
      </div>
      <CurveEditor k={e.k} disabled={dis} />
      <div className="g4">
        {['x1', 'y1', 'x2', 'y2'].map((n, i) => (
          <NumField key={n} label={n} value={bz[i]} step={0.01} dec={3} disabled={dis} onChange={(v) => ed.setKeyBz(i, v)} />
        ))}
      </div>
      <div className="chips">
        {BZ_PRESETS.map(([n, b]) => <button key={n} type="button" className="chip" disabled={dis} onClick={() => ed.applyBzPreset(b)}>{n}</button>)}
      </div>
      </>}
      <button type="button" className="btn danger full" disabled={dis} onClick={ed.deleteSelectedKeys}>
        <Trash2 size={14} /> Delete keyframe{one ? '' : 's'}
      </button>
    </section>
  );
}

/** The camera: where it looks, how close, its roll and shake. */
function CameraSection({ L, t }: { L: Layer; t: number }) {
  const dis = L.locked, zoom = 1 / Math.max(1e-6, Math.abs(valueAt(L, 'scaleX', t) as number));
  return (
    <section className="sec">
      <h4><Video size={14} /> Camera</h4>
      <div className="g2"><AnimField L={L} p="x" t={t} /><AnimField L={L} p="y" t={t} /></div>
      <div className="g2">
        <NumField label="Zoom" value={zoom} mult={100} dec={0} unit="%" step={5} min={0.05} max={20} disabled={dis}
          onChange={(v) => ed.setAnim('scaleX', num(1 / v, 5))} after={<KeyButton L={L} p="scaleX" />} />
        <AnimField L={L} p="rotation" t={t} />
      </div>
      <div className="g2">
        <AnimField L={L} p="shake" t={t} />
        <NumField label="Shake speed" value={L.props.shakeSpeed} dec={1} min={0.5} max={30} disabled={dis} onChange={(v) => ed.setStatic('shakeSpeed', v)} />
      </div>
      <div className="btnrow" style={{ marginTop: 10 }}>
        <button type="button" className={'btn' + (ed.ui.camView ? ' on' : '')} aria-pressed={ed.ui.camView} onClick={ed.toggleCamView}><MonitorPlay size={14} /> Camera view</button>
        <button type="button" className="btn" disabled={dis} onClick={() => ed.resetCamera(L)} title="Whole artboard, no rotation">Reset framing</button>
      </div>
      <p className="note">
        X / Y is the centre of the shot. Zoom above 100% moves in, below 100% shows more than the artboard. Key X, Y and Zoom at two
        moments for a pan or push-in; key Shake (e.g. 0 → 12 → 0) for a bump or an explosion. Video and SVG exports are filmed through
        this camera; hide it (eye in the Layers panel) to export the whole artboard.
      </p>
    </section>
  );
}

/** Motion path: smooth / straight, turn along it, follow a drawn path. */
function MotionSection({ L }: { L: Layer }) {
  const dis = ed.isLocked(L), keys = ed.posKeys(L), bent = !!L.tracks.x?.some((k) => k.sp);
  const paths = ed.doc.layers.filter((l) => l.type === 'path' && l.id !== L.id && l.props.pts.length > 1);
  const [pid, setPid] = useState('');
  const [dur, setDur] = useState(2);
  const P = paths.find((l) => l.id === pid) ?? paths[0];
  return (
    <section className="sec">
      <h4><Route size={14} /> Motion path</h4>
      {keys.length >= 2 ? (
        <>
          <div className="btnrow">
            <button type="button" className="btn" disabled={dis} onClick={() => ed.smoothPath(L)} title="One smooth curve through all the position keys"><Spline size={14} /> Smooth curve</button>
            <button type="button" className="btn" disabled={dis || !bent} onClick={() => ed.straightPath(L)}>Straight lines</button>
          </div>
          <Check label="Turn along the path" checked={L.props.orient} disabled={dis} onChange={(v) => ed.setStatic('orient', v)} />
          <p className="note">
            On the stage: drag a ▢ to move that key, a ◇ to bend the stretch, the round handles to shape the bend (Alt: one side only).
            Double-click the path to add a key there, a ◇ to straighten it. Dots are frames: close together means slow.
          </p>
        </>
      ) : (
        <p className="note">Key X and Y at two or more moments and the path shows on the stage, ready to bend. Or let the layer follow a path drawn with the pen:</p>
      )}
      {paths.length > 0 && (
        <div className="follow">
          <select value={P?.id ?? ''} disabled={dis} onChange={(e) => setPid(e.target.value)} aria-label="Path to follow">
            {paths.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <NumField label="Seconds" value={dur} dec={1} step={0.5} min={0.1} max={120} disabled={dis} onChange={setDur} />
          <button type="button" className="btn" disabled={dis || !P} onClick={() => P && ed.followPath(L, P, dur)} title="Position keys along the path from the playhead; the path is hidden as a guide">
            <Route size={14} /> Follow path
          </button>
        </div>
      )}
    </section>
  );
}

function LayerInspector({ L, t }: { L: Layer; t: number }) {
  const n = ed.ui.sel.length, es = ed.selKeyEntries(), dis = L.locked;
  return (
    <>
      <section className="sec">
        <div className="lhead"><TypeIcon type={L.type} /><TextField label="Layer name" value={L.name} disabled={dis} onChange={(v) => ed.renameLayer(L, v)} /></div>
        {n > 1 && <p className="note">{n} layers selected · edits apply to all of them, values shown for “{L.name}”.</p>}
        {ed.mergeables().length > 1 && <button className="btn full" onClick={ed.mergeSelection} title="Strokes and fills of one colour become one shape, each colour its own (Ctrl+M)"><Combine size={14} /> Merge {ed.mergeables().length} strokes</button>}
        {dis && <p className="note">This layer is locked. Unlock it in the Layers panel to edit.</p>}
      </section>
      {L.type === 'camera' ? <><CameraSection L={L} t={t} />{n === 1 && <MotionSection L={L} />}</> : <>
      <section className="sec">
        <h4>Transform</h4>
        <div className="g2"><AnimField L={L} p="x" t={t} /><AnimField L={L} p="y" t={t} /></div>
        <div className="g2"><AnimField L={L} p="scaleX" t={t} /><AnimField L={L} p="scaleY" t={t} /></div>
        <div className="g2"><AnimField L={L} p="rotation" t={t} /><AnimField L={L} p="opacity" t={t} /></div>
        <div className="g2">
          <NumField label="Pivot X" value={L.props.ax} dec={1} disabled={dis} onChange={(v) => ed.setPivot(L, v, L.props.ay)} />
          <NumField label="Pivot Y" value={L.props.ay} dec={1} disabled={dis} onChange={(v) => ed.setPivot(L, L.props.ax, v)} />
        </div>
        <button type="button" className="btn full" disabled={dis} onClick={ed.centerPivots}><Crosshair size={14} /> Center pivot</button>
        <p className="note">Rotation and scale turn around the pivot (⊕ on the stage): drag it to a joint, e.g. a shoulder. X / Y is where the pivot sits.</p>
      </section>
      {n === 1 && <MotionSection L={L} />}
      {n === 1 && L.parent && <JointSection L={L} t={t} />}
      {L.type !== 'group' && L.type !== 'symbol' && <section className="sec">
        <h4>Appearance</h4>
        {L.type !== 'image' && <AnimField L={L} p="fill" t={t} />}
        <div className="g2">
          <ColorField label={L.type === 'image' ? 'Border' : 'Stroke'} value={L.props.stroke} disabled={dis} onChange={(v) => ed.setStatic('stroke', v)} />
          <NumField label="Width" value={L.props.strokeWidth} dec={1} min={0} max={200} disabled={dis} onChange={(v) => ed.setStatic('strokeWidth', v)} />
        </div>
      </section>}
      <section className="sec"><h4>{TYPE_NAME[L.type]}</h4><ShapeFields L={L} /></section>
      <EffectsSection L={L} t={t} />
      </>}
      {es.length > 0 && <KeySection es={es} />}
      <section className="sec">
        <div className="btnrow">
          <button type="button" className="btn" disabled={dis} onClick={ed.keySelected}><Diamond size={14} /> Key now</button>
          <button type="button" className="btn" onClick={ed.duplicateLayers}><Copy size={14} /> Duplicate</button>
          <button type="button" className="btn" onClick={() => ed.groupSelection()} title="Ctrl+G"><Group size={14} /> Group</button>
          {n > 1 && <button type="button" className="btn" onClick={ed.makeSwapGroup} title="Show one of these at a time"><Replace size={14} /> Swap group</button>}
          <button type="button" className="btn" disabled={dis || !hasAnim(L)} onClick={ed.clearAnim}>Clear animation</button>
          <button type="button" className="btn danger" onClick={ed.deleteLayers}><Trash2 size={14} /> Delete</button>
        </div>
        <p className="note">◆ next to a property sets or removes a keyframe at the playhead. Once a property has keys, every edit to it writes a key.</p>
      </section>
    </>
  );
}

/** A sound clip on the timeline. */
function ClipInspector({ c }: { c: AudioClip }) {
  const fps = ed.doc.fps, D = ed.doc.duration, src = sourceDur(c), end = c.start + c.dur, s = (v: number) => num(v, 2) + 's';
  return (
    <>
      <section className="sec">
        <h4><Music size={14} /> Sound</h4>
        <div className="fw"><span className="cap">Name</span><div className="fld">
          <TextField label="Sound name" value={c.name} onChange={(v) => ed.act(() => ed.setClip(c, { name: v }))} />
        </div></div>
        <div className="g2">
          <NumField label="Starts at" value={c.start} unit="s" step={1 / fps} dec={3} min={0} onChange={(v) => ed.setClip(c, { start: v })} />
          <NumField label="Length" value={c.dur} unit="s" step={1 / fps} dec={3} min={0.05} onChange={(v) => ed.setClip(c, { dur: v })} />
          <NumField label="Trim start" value={c.offset} unit="s" step={1 / fps} dec={3} min={0} onChange={(v) => ed.setClip(c, { offset: v })} />
          <NumField label="Volume" value={c.volume} mult={100} dec={0} unit="%" min={0} max={2} onChange={(v) => ed.setClip(c, { volume: v })} />
        </div>
        <Check label="Mute this sound" checked={c.muted} onChange={(v) => ed.act(() => ed.setClip(c, { muted: v }))} />
        <div className="btnrow" style={{ marginTop: 10 }}>
          <button type="button" className="btn" onClick={() => ed.act(() => ed.setClip(c, { start: ed.curT() }))} title="Move the clip so it starts at the playhead">Start at playhead</button>
          <button type="button" className="btn" onClick={ed.fitToSound} title="Scene length = where the last sound ends">Fit scene to sound</button>
        </div>
        <div className="btnrow">
          <button type="button" className="btn" onClick={() => void replaceSoundFile(c)}><Volume2 size={14} /> Replace…</button>
          <button type="button" className="btn danger" onClick={() => ed.deleteClip(c.id)}><Trash2 size={14} /> Delete</button>
        </div>
        <p className="note">
          Plays {s(c.start)} – {s(end)} of the scene, from {s(c.offset)} into the {s(src)} recording.
          {end > D + 1e-6 && ` The last ${s(end - D)} is past the scene end and is not heard.`}
        </p>
      </section>
      <section className="sec tips">
        <h4>Lip sync</h4>
        <p className="note" style={{ marginTop: 0 }}>
          Drag the clip on the timeline to move it, drag its edges to trim. Scrubbing the timeline or stepping frames (, and .) plays a little of the sound:
          find each syllable, then key the mouth's swap group there ([ ] and ◆).
        </p>
      </section>
    </>
  );
}

export function Inspector() {
  useVersion();
  const t = useFrameTime();
  const L = ed.primary(), clip = L ? null : ed.selClip();
  return (
    <aside id="insp" className="panel" aria-label="Inspector">
      <div className="ph"><SlidersHorizontal size={15} /> Inspector</div>
      <div id="insp-body" className="scroll-y">
        {L ? <LayerInspector key={L.id} L={L} t={t} /> : clip ? <ClipInspector key={clip.id} c={clip} /> : <SceneInspector />}
      </div>
    </aside>
  );
}
