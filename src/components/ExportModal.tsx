import { Circle, Copy, Download, Film, Square, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { projectData } from '../core/assets';
import { projectMovie, sceneMovie } from '../core/program';
import { buildSVG } from '../core/exportSvg';
import { canRecord, recordWebM } from '../core/recordWebm';
import { canMp4, exportGif, exportMp4, outSize, type GifSettings } from '../core/exportVideo';
import { ed, type ExportTab } from '../state/editor';
import { useVersion } from '../state/hooks';
import { slugify } from '../core/util';
import { GameTab } from './GameExport';
import { copyText, downloadFile, sceneFileBase } from '../utils/download';

const TABS: [ExportTab, string][] = [['json', 'JSON data'], ['svg', 'Animated SVG'], ['css', 'CSS keyframes'], ['video', 'Video · MP4 · GIF'], ['game', 'Game · Sprite sheet']];

function CodePane({ desc, code, file, mime }: { desc: string; code: string; file: string; mime: string }) {
  const ta = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <p className="desc">{desc}</p>
      <textarea ref={ta} className="code" readOnly spellCheck={false} value={code} aria-label={file} />
      <div className="mact">
        <button className="btn primary" onClick={() => copyText(code, ta.current)}><Copy size={14} /> Copy</button>
        <button className="btn" onClick={() => downloadFile(file, code, mime)}><Download size={14} /> Download {file}</button>
      </div>
    </>
  );
}

function SvgPreview({ svg }: { svg: string }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), [svg]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <div className="pv"><img alt="Preview of the exported animated SVG" src={url} width={ed.doc.width} height={ed.doc.height} /></div>;
}

type Fmt = 'mp4' | 'gif' | 'webm';
const FMTS: [Fmt, string][] = [['mp4', 'MP4'], ['gif', 'GIF'], ['webm', 'WebM']];
const SCALES = [1, 0.75, 0.5, 0.25];
const mb = (b: Blob) => (b.size / 1024 / 1024).toFixed(2) + ' MB';

function VideoTab() {
  const { doc, project } = ed, many = project.scenes.length > 1;
  const mp4ok = canMp4(), webmOk = canRecord();
  const [fmt, setFmt] = useState<Fmt>(mp4ok ? 'mp4' : 'gif');
  const [whole, setWhole] = useState(many);
  const movie = useMemo(() => (whole && many ? projectMovie(project) : sceneMovie(doc)), [whole, many, project, doc]);
  const [scale, setScale] = useState(1);
  const [quality, setQuality] = useState(1);
  const [gif, setGif] = useState<GifSettings>(() => ({ scale: movie.width > 800 ? 0.5 : 1, fps: Math.min(15, movie.fps), loop: true, dither: false }));
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; url: string; fmt: Fmt } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const preview = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = movie.width;
    c.height = movie.height;
    movie.render(c.getContext('2d')!, whole && many ? 0 : ed.curT());
    return c;
  }, [movie, whole, many]);
  useEffect(() => {
    if (state === 'idle') host.current?.replaceChildren(preview);
  }, [preview, state]);
  useEffect(() => () => { abort.current?.abort(); }, []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  const pick = (f: Fmt) => {
    if (state === 'busy') return;
    setFmt(f);
    setResult(null);
    setState('idle');
    setProgress(0);
  };

  const run = async () => {
    const ac = (abort.current = new AbortController());
    setState('busy');
    setResult(null);
    setProgress(0);
    // a fresh canvas each time, shown while the frames are made
    const cv = document.createElement('canvas');
    cv.width = movie.width;
    cv.height = movie.height;
    host.current?.replaceChildren(cv);
    try {
      let blob: Blob | null = null, note = '';
      if (fmt === 'mp4') {
        const r = await exportMp4(movie, cv, scale, quality, setProgress, ac.signal);
        if (r) {
          blob = r.blob;
          if (r.soundSkipped) note = ' · this browser cannot encode sound, so the MP4 is silent (WebM keeps it)';
        }
      } else if (fmt === 'gif') blob = await exportGif(movie, cv, gif, setProgress, ac.signal);
      else blob = await recordWebM(movie, cv, setProgress, ac.signal);
      if (!blob) {
        setState('idle');
        host.current?.replaceChildren(preview);
        return;
      }
      host.current?.replaceChildren();
      setResult({ blob, url: URL.createObjectURL(blob), fmt });
      setState('done');
      ed.toast(`${fmt.toUpperCase()} ready: ${mb(blob)}${note}`);
    } catch (e) {
      console.warn(e);
      setState('idle');
      host.current?.replaceChildren(preview);
      ed.toast(`${fmt.toUpperCase()} export failed in this browser${e instanceof Error ? ': ' + e.message : ''}`);
    }
  };

  const busy = state === 'busy', ok = fmt === 'mp4' ? mp4ok : fmt === 'webm' ? webmOk : true;
  const len = Math.round(movie.duration * 10) / 10, hasSound = movie.sound.audio.some((c) => !c.muted);
  const what = whole && many ? 'the whole movie' : 'the scene';
  const size = (s: number, even: boolean) => { const o = outSize(movie, s, even); return o.w + '×' + o.h; };
  const name = sceneFileBase() + (many && !whole ? '-' + slugify(doc.name) : '') + '.' + (result?.fmt ?? fmt);
  return (
    <>
      <div className="vrow">
        <div className="seg2" role="radiogroup" aria-label="Video format">
          {FMTS.map(([f, l]) => <button key={f} className={fmt === f ? 'on' : ''} role="radio" aria-checked={fmt === f} disabled={busy} onClick={() => pick(f)}>{l}</button>)}
        </div>
        {many && (
          <div className="seg2" role="radiogroup" aria-label="What to export">
            <button className={whole ? 'on' : ''} role="radio" aria-checked={whole} disabled={busy} onClick={() => { setWhole(true); pick(fmt); }}>Whole movie ({project.scenes.length} scenes)</button>
            <button className={!whole ? 'on' : ''} role="radio" aria-checked={!whole} disabled={busy} onClick={() => { setWhole(false); pick(fmt); }}>This scene: {doc.name}</button>
          </div>
        )}
      </div>
      {fmt === 'mp4' && (
        <>
          <p className="desc">Plays everywhere: phones, video editors, YouTube and social sites. Made frame by frame (H.264{hasSound ? ' with AAC sound' : ''}), faster than real time: {what}, {len}s at {movie.fps} fps.</p>
          <div className="vopts">
            <label>Size <select value={scale} disabled={busy} onChange={(e) => setScale(+e.target.value)}>{SCALES.map((s) => <option key={s} value={s}>{s * 100}% · {size(s, true)}</option>)}</select></label>
            <label>Quality <select value={quality} disabled={busy} onChange={(e) => setQuality(+e.target.value)}><option value={0.6}>Smaller file</option><option value={1}>Standard</option><option value={2}>High</option></select></label>
          </div>
        </>
      )}
      {fmt === 'gif' && (
        <>
          <p className="desc">Loops in chats, documents and web pages. No sound, at most 256 colours a frame; only what changes is stored, so flat cartoons stay small: {what}, {len}s.</p>
          <div className="vopts">
            <label>Size <select value={gif.scale} disabled={busy} onChange={(e) => setGif({ ...gif, scale: +e.target.value })}>{SCALES.map((s) => <option key={s} value={s}>{s * 100}% · {size(s, false)}</option>)}</select></label>
            <label>FPS <select value={gif.fps} disabled={busy} onChange={(e) => setGif({ ...gif, fps: +e.target.value })}>{[...new Set([10, 12, 15, 20, 25, Math.min(50, movie.fps)])].sort((x, y) => x - y).map((f) => <option key={f} value={f}>{f}</option>)}</select></label>
            <label className="chk"><input type="checkbox" checked={gif.loop} disabled={busy} onChange={(e) => setGif({ ...gif, loop: e.target.checked })} />Loop</label>
            <label className="chk" title="Smoother gradients and photos, bigger file"><input type="checkbox" checked={gif.dither} disabled={busy} onChange={(e) => setGif({ ...gif, dither: e.target.checked })} />Dither</label>
          </div>
        </>
      )}
      {fmt === 'webm' && (
        <p className="desc">Records {what} in real time with MediaRecorder: {len}s at {movie.fps} fps, {movie.width}×{movie.height}{hasSound ? ', with its sound' : ''}. Keep this tab in front while it records.</p>
      )}
      <div className="pv" ref={host}>
        {state === 'done' && result && (result.fmt === 'gif'
          ? <img src={result.url} alt="The exported GIF" />
          : <video src={result.url} controls loop muted={!hasSound} autoPlay playsInline />)}
      </div>
      <div className="prog"><i style={{ width: progress * 100 + '%' }} /></div>
      <div className="mact">
        {busy
          ? <button className="btn" onClick={() => abort.current?.abort()}><Square size={13} fill="currentColor" /> Stop</button>
          : <button className="btn primary" disabled={!ok} onClick={run}>
              {fmt === 'webm' ? <Circle size={14} fill="currentColor" /> : <Film size={14} />} {state === 'done' ? 'Make again' : fmt === 'webm' ? 'Record WebM' : `Make ${fmt.toUpperCase()}`}
            </button>}
        {busy && <span className="vbusy">{fmt === 'webm' ? 'Recording' : 'Making frames'}… {Math.round(progress * 100)}%</span>}
        {result && !busy && <button className="btn" onClick={() => downloadFile(name, result.blob)}><Download size={14} /> Download {name} · {mb(result.blob)}</button>}
      </div>
      {!ok && <p className="desc">{fmt === 'mp4' ? 'This browser has no video encoder (WebCodecs). Chrome, Edge and Safari have one; GIF and WebM work here.' : 'This browser cannot record a canvas (MediaRecorder or captureStream is missing). Chrome, Edge and Firefox can.'}</p>}
    </>
  );
}

export function ExportModal() {
  useVersion();
  const tab = ed.ui.exportTab;
  useEffect(() => {
    if (!tab) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') ed.closeExport(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [tab]);
  const svg = useMemo(() => (tab === 'svg' || tab === 'css' ? buildSVG(ed.doc) : null), [tab]);
  if (!tab) return null;
  const { doc } = ed, base = sceneFileBase(), frames = Math.round(doc.duration * doc.fps);

  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) ed.closeExport(); }}>
      <div className="mbox" role="dialog" aria-modal="true" aria-labelledby="m-title">
        <header>
          <h3 id="m-title">Export</h3>
          <nav className="tabs">
            {TABS.map(([t, l]) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => ed.openExport(t)}>{l}</button>)}
          </nav>
          <button className="ib" onClick={ed.closeExport} aria-label="Close"><X size={16} /></button>
        </header>
        <div className="mbody">
          {tab === 'json' && (
            <CodePane desc={`The whole movie “${ed.project.name}”: ${ed.project.scenes.length} scene${ed.project.scenes.length === 1 ? '' : 's'}, with their layers, keyframes, sounds and pictures. Re-open it with File → Open JSON, or drive your own player with it.`}
              code={JSON.stringify(projectData(ed.project), null, 2)} file={base + '.json'} mime="application/json" />
          )}
          {tab === 'svg' && svg && (
            <>
              <SvgPreview svg={svg.svg} />
              <CodePane desc={`A standalone SVG animated with CSS @keyframes (${doc.layers.filter((l) => l.visible).length} visible layers, sampled at ${doc.fps} fps and simplified, ${frames} frames). It plays in any modern browser, in an <img>, or inline.${doc.audio.length ? ' SVG has no sound: export a video (MP4) to keep it.' : ''}${ed.project.scenes.length > 1 ? ` This is the current scene (“${doc.name}”); Video export makes the whole movie.` : ''}`}
                code={svg.svg} file={base + '.svg'} mime="image/svg+xml" />
            </>
          )}
          {tab === 'css' && svg && (
            <>
              <SvgPreview svg={svg.svg} />
              <CodePane desc="Just the CSS: one rule and one @keyframes block per layer. Ids match the markup below, so paste both into a page." code={svg.css} file={base + '.css'} mime="text/css" />
              <CodePane desc="Inline SVG markup for the CSS above." code={svg.markup} file={base + '-markup.svg'} mime="image/svg+xml" />
            </>
          )}
          {tab === 'video' && <VideoTab />}
          {tab === 'game' && <GameTab />}
        </div>
      </div>
    </div>
  );
}
