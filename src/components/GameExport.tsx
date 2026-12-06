import { Download, Gamepad2, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clipName, frameCount, gridOf, makeSpriteSheets, SHEET_MAX, type SheetClipOpt, type SheetResult } from '../core/spriteSheet';
import { slugify } from '../core/util';
import { ed } from '../state/editor';
import { downloadFile, sceneFileBase } from '../utils/download';

/** Names of moves that play once rather than loop. */
const ONCE = /attack|hit|hurt|die|death|dead|jump|shoot|fire|cast|punch|kick|slash|swing|land|spawn|once/i;

const mb = (b: Blob) => (b.size > 1e6 ? (b.size / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b.size / 1e3)) + ' KB');

/** One animation played from its sheet, cell by cell. */
function ClipPreview({ blob, cols, frames, fps, cw, ch }: { blob: Blob; cols: number; frames: number; fps: number; cw: number; ch: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob), img = new Image();
    let raf = 0, t0 = 0;
    img.onload = () => {
      const step = (now: number) => {
        const c = ref.current;
        if (!c) return;
        t0 ||= now;
        const i = Math.floor(((now - t0) / 1000) * fps) % frames, x = c.getContext('2d')!;
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(img, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch, 0, 0, c.width, c.height);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    img.src = url;
    return () => { cancelAnimationFrame(raf); URL.revokeObjectURL(url); };
  }, [blob, cols, frames, fps, cw, ch]);
  const k = Math.min(1, 150 / Math.max(cw, ch));
  return <canvas ref={ref} width={Math.max(1, Math.round(cw * k))} height={Math.max(1, Math.round(ch * k))} />;
}

/**
 * Sprite sheets for games: a scene is an animation (idle, walk, attack…). Makes a ZIP with the sheets,
 * their JSON, and a script that sets everything up in Unity.
 */
export function GameTab() {
  const { project } = ed;
  const [clips, setClips] = useState<(SheetClipOpt & { on: boolean })[]>(() =>
    project.scenes.map((d, i) => {
      const name = clipName(slugify(d.name) === 'scene' ? '' : d.name.toLowerCase(), 'anim' + (i + 1));
      return { scene: i, name, loop: !ONCE.test(d.name), on: true };
    }),
  );
  const fps0 = ed.doc.fps;
  const [fps, setFps] = useState(Math.min(24, fps0));
  const [scale, setScale] = useState(ed.doc.width > 1200 ? 0.5 : 1);
  const [trim, setTrim] = useState(true);
  const [pivot, setPivot] = useState<'feet' | 'center'>('feet');
  const [frames, setFrames] = useState(false);
  const [ppu, setPpu] = useState(100);
  const [name, setName] = useState(() => clipName(sceneFileBase(), 'character'));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [res, setRes] = useState<SheetResult | null>(null);
  const [err, setErr] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const chosen = clips.filter((c) => c.on);
  // names must differ: a second "walk" becomes walk_2
  const unique = useMemo(() => {
    const seen = new Map<string, number>();
    return chosen.map((c) => {
      const n = (seen.get(c.name) ?? 0) + 1;
      seen.set(c.name, n);
      return { ...c, name: n > 1 ? `${c.name}_${n}` : c.name };
    });
  }, [chosen]);
  // the sheet if nothing were trimmed: the most it can be
  const W = Math.ceil(ed.doc.width * scale), H = Math.ceil(ed.doc.height * scale);
  const worst = Math.max(0, ...unique.map((c) => {
    const g = gridOf(frameCount(project.scenes[c.scene].duration, fps), W, H);
    return Math.max(g.cols * W, g.rows * H);
  }));
  const set = (i: number, p: Partial<SheetClipOpt & { on: boolean }>) => { setClips(clips.map((c, j) => (j === i ? { ...c, ...p } : c))); setRes(null); };
  const changed = <T,>(f: (v: T) => void) => (v: T) => { f(v); setRes(null); setErr(''); };

  const run = async () => {
    const ac = (abort.current = new AbortController());
    setBusy(true);
    setErr('');
    setRes(null);
    setProgress(0);
    try {
      const r = await makeSpriteSheets(project, unique, { name, fps, scale, trim, pivot, frames, ppu }, setProgress, ac.signal);
      if (r) {
        setRes(r);
        ed.toast(`Sprite sheets ready: ${r.sheets.length} animation${r.sheets.length > 1 ? 's' : ''}, frames ${r.cell.w}×${r.cell.h} · ${mb(r.zip)}`);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  return (
    <>
      <p className="desc">
        Animations for a game. Each scene is one animation: make a scene per move (idle, walk, run, attack…) with the character in the same place.
        Every frame is drawn on a see-through background (the stage colour and the camera are left out; hide backgrounds with the eye),
        all frames are cut to one size so they line up, and laid out in a grid. The ZIP has the sheets, a JSON for each (Phaser, PixiJS…)
        and a script that sets everything up in <b>Unity</b> by itself; README.txt says how for Godot and others.
      </p>
      <table className="gclips">
        <thead><tr><th /><th>Scene</th><th>Animation name</th><th>Frames</th><th>Loop</th></tr></thead>
        <tbody>
          {clips.map((c, i) => {
            const d = project.scenes[c.scene];
            return (
              <tr key={i} className={c.on ? '' : 'off'}>
                <td><input type="checkbox" checked={c.on} disabled={busy} onChange={(e) => set(i, { on: e.target.checked })} aria-label={`Export ${d.name}`} /></td>
                <td>{d.name} <span className="dim">{Math.round(d.duration * 100) / 100}s</span></td>
                <td><input className="gname" value={c.name} disabled={busy || !c.on} maxLength={40} aria-label="Animation name"
                  onChange={(e) => set(i, { name: clipName(e.target.value, 'anim' + (i + 1)) })} /></td>
                <td className="dim">{frameCount(d.duration, fps)}</td>
                <td><input type="checkbox" checked={c.loop} disabled={busy || !c.on} onChange={(e) => set(i, { loop: e.target.checked })} aria-label={`Loop ${c.name}`} title="Loops (walk, idle) or plays once (attack, jump)" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="vopts">
        <label>Name <input className="gname" value={name} disabled={busy} maxLength={40} onChange={(e) => changed(setName)(clipName(e.target.value, 'character'))} /></label>
        <label>FPS <select value={fps} disabled={busy} onChange={(e) => changed(setFps)(+e.target.value)}>
          {[...new Set([8, 10, 12, 15, 20, 24, 30, 60, fps0])].sort((a, b) => a - b).map((f) => <option key={f} value={f}>{f}</option>)}
        </select></label>
        <label>Size <select value={scale} disabled={busy} onChange={(e) => changed(setScale)(+e.target.value)}>
          {[1, 0.75, 0.5, 0.35, 0.25].map((s) => <option key={s} value={s}>{Math.round(s * 100)}%</option>)}
        </select></label>
        <label title="Where the character stands: the point the game places at its position">Pivot <select value={pivot} disabled={busy} onChange={(e) => changed(setPivot)(e.target.value as 'feet' | 'center')}>
          <option value="feet">Feet (bottom middle)</option><option value="center">Centre</option>
        </select></label>
        <label title="Unity: how many pixels make one world unit">Pixels per unit <input type="number" className="gnum" min={1} max={1000} value={ppu} disabled={busy} onChange={(e) => changed(setPpu)(Math.max(1, Math.min(1000, Math.round(+e.target.value) || 100)))} /></label>
        <label className="chk" title="Cut away the empty space around the character (the same box for every frame)"><input type="checkbox" checked={trim} disabled={busy} onChange={(e) => changed(setTrim)(e.target.checked)} />Trim empty space</label>
        <label className="chk" title="Also every frame as its own PNG (frames/ folder)"><input type="checkbox" checked={frames} disabled={busy} onChange={(e) => changed(setFrames)(e.target.checked)} />Single PNG frames too</label>
      </div>
      {!trim && worst > SHEET_MAX && <p className="desc warn">Untrimmed, a sheet would be {worst}px wide: turn Trim on or pick a smaller size.</p>}
      {err && <p className="desc warn">{err}</p>}
      {res && (
        <div className="gres">
          {res.sheets.map((s) => (
            <figure key={s.name}>
              <ClipPreview blob={s.blob} cols={s.cols} frames={s.frames} fps={s.fps} cw={res.cell.w} ch={res.cell.h} />
              <figcaption><b>{s.name}</b> · {s.frames} frames · {s.cols}×{s.rows} · {s.w}×{s.h}px{s.loop ? ' · loop' : ''}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <div className="prog"><i style={{ width: progress * 100 + '%' }} /></div>
      <div className="mact">
        {busy
          ? <button className="btn" onClick={() => abort.current?.abort()}><Square size={13} fill="currentColor" /> Stop</button>
          : <button className="btn primary" disabled={!unique.length} onClick={run}><Gamepad2 size={14} /> {res ? 'Make again' : 'Make sprite sheets'}</button>}
        {busy && <span className="vbusy">Drawing frames… {Math.round(progress * 100)}%</span>}
        {res && !busy && <button className="btn" onClick={() => downloadFile(res.file, res.zip)}><Download size={14} /> Download {res.file} · {mb(res.zip)}</button>}
      </div>
      {res && res.sheets.some((x) => x.w > 4096 || x.h > 4096) && <p className="desc warn">A sheet is bigger than 4096px: fine on computers, too big for many phones. For mobile pick a smaller Size or fewer FPS.</p>}
      {res && <p className="desc">Every frame is {res.cell.w}×{res.cell.h}px. <b>Unity:</b> unzip and drag the <b>{name}</b> folder into the Project window; the animations, an Animator Controller and <b>{name}.prefab</b> appear next to the sheets. Drag the prefab into the scene and press Play.</p>}
    </>
  );
}
