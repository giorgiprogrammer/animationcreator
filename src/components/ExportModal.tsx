import { Circle, Copy, Download, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { projectData } from '../core/assets';
import { projectMovie, sceneMovie } from '../core/program';
import { buildSVG } from '../core/exportSvg';
import { canRecord, recordWebM } from '../core/recordWebm';
import { ed, type ExportTab } from '../state/editor';
import { useVersion } from '../state/hooks';
import { slugify } from '../core/util';
import { copyText, downloadFile, sceneFileBase } from '../utils/download';

const TABS: [ExportTab, string][] = [['json', 'JSON data'], ['svg', 'Animated SVG'], ['css', 'CSS keyframes'], ['webm', 'WebM video']];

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

function WebmTab() {
  const { doc, project } = ed, many = project.scenes.length > 1;
  const [whole, setWhole] = useState(many);
  const movie = useMemo(() => (whole && many ? projectMovie(project) : sceneMovie(doc)), [whole, many, project, doc]);
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'idle' | 'rec' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const canvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = movie.width;
    c.height = movie.height;
    movie.render(c.getContext('2d')!, whole && many ? 0 : ed.curT());
    return c;
  }, [movie, whole, many]);
  useEffect(() => {
    if (state !== 'done') host.current?.replaceChildren(canvas);
  }, [canvas, state]);
  useEffect(() => () => { abort.current?.abort(); }, []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const record = async () => {
    abort.current = new AbortController();
    setState('rec');
    setResult(null);
    try {
      const blob = await recordWebM(movie, canvas, setProgress, abort.current.signal);
      if (!blob) return;
      setResult({ blob, url: URL.createObjectURL(blob) });
      setState('done');
      ed.toast(`Recorded ${(blob.size / 1024 / 1024).toFixed(2)} MB of WebM`);
    } catch {
      setState('idle');
      ed.toast('Recording is not available in this browser');
    }
  };
  const ok = canRecord();
  return (
    <>
      {many && (
        <div className="seg2" role="radiogroup" aria-label="What to record">
          <button className={whole ? 'on' : ''} role="radio" aria-checked={whole} disabled={state === 'rec'} onClick={() => setWhole(true)}>Whole movie ({project.scenes.length} scenes)</button>
          <button className={!whole ? 'on' : ''} role="radio" aria-checked={!whole} disabled={state === 'rec'} onClick={() => setWhole(false)}>This scene: {doc.name}</button>
        </div>
      )}
      <p className="desc">Records {whole && many ? 'the whole movie' : 'the scene'} in real time with MediaRecorder: {Math.round(movie.duration * 10) / 10}s at {movie.fps} fps, {movie.width}×{movie.height}{movie.sound.audio.some((c) => !c.muted) ? ', with its sound' : ''}. Keep this tab in front while it records.</p>
      <div className="pv" ref={host}>
        {state === 'done' && result && <video src={result.url} controls loop muted={!doc.audio.length} autoPlay playsInline />}
      </div>
      <div className="prog"><i style={{ width: progress * 100 + '%' }} /></div>
      <div className="mact">
        <button className="btn primary" disabled={!ok || state === 'rec'} onClick={record}>
          <Circle size={14} fill="currentColor" /> {state === 'rec' ? 'Recording…' : state === 'done' ? 'Record again' : 'Record WebM'}
        </button>
        {result && <button className="btn" onClick={() => downloadFile(sceneFileBase() + (whole && many ? '' : '-' + slugify(doc.name)) + '.webm', result.blob)}><Download size={14} /> Download {sceneFileBase()}.webm</button>}
      </div>
      {!ok && <p className="desc">This browser cannot record a canvas (MediaRecorder or captureStream is missing). Chrome, Edge and Firefox can.</p>}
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
              <CodePane desc={`A standalone SVG animated with CSS @keyframes (${doc.layers.filter((l) => l.visible).length} visible layers, sampled at ${doc.fps} fps and simplified, ${frames} frames). It plays in any modern browser, in an <img>, or inline.${doc.audio.length ? ' SVG has no sound: use WebM video to keep it.' : ''}${ed.project.scenes.length > 1 ? ` This is the current scene (“${doc.name}”); WebM video records the whole movie.` : ''}`}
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
          {tab === 'webm' && <WebmTab />}
        </div>
      </div>
    </div>
  );
}
