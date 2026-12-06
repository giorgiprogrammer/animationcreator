import { Pause, Play, SkipBack, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { audioTime, playAudio, soundsReady, stopAudio } from '../core/audio';
import { movieLength, movieSound, renderMovie, segAt, segments } from '../core/program';
import { ed } from '../state/editor';
import { useVersion } from '../state/hooks';
import { fmtTime } from './timeline/ScenesBar';

export function MoviePlayer() {
  useVersion();
  return ed.ui.movie ? <Player /> : null;
}

/** Plays the whole movie as it will be exported: scenes in order, transitions, cameras and sound. */
function Player() {
  const p = ed.project;
  const m = useMemo(() => {
    const segs = segments(p);
    return { segs, len: movieLength(segs), sound: movieSound(p, segs) };
  }, [p]);
  const cv = useRef<HTMLCanvasElement>(null);
  const st = useRef({ T: 0, playing: true, last: performance.now() });
  const [T, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const d0 = p.scenes[0];

  const play = (on: boolean) => {
    const s = st.current;
    if (on && s.T >= m.len - 1e-3) s.T = 0;
    s.playing = on;
    setPlaying(on);
    if (on) playAudio(m.sound, s.T);
    else stopAudio();
  };
  const seek = (t: number) => {
    const s = st.current;
    s.T = Math.max(0, Math.min(m.len, t));
    setT(s.T);
    if (s.playing) playAudio(m.sound, s.T);
  };

  useEffect(() => {
    let raf = 0, alive = true;
    const tick = (now: number) => {
      const s = st.current;
      if (s.playing) {
        // the sound's clock leads while there is sound, otherwise the frame clock
        s.T = audioTime() ?? s.T + Math.min(0.1, (now - s.last) / 1000);
        if (s.T >= m.len) { s.T = m.len; s.playing = false; stopAudio(); setPlaying(false); }
        setT(s.T);
      }
      s.last = now;
      const c = cv.current;
      if (c) {
        const x = c.getContext('2d')!;
        x.setTransform(1, 0, 0, 1, 0, 0);
        renderMovie(x, m.segs, Math.floor(s.T * d0.fps + 1e-6) / d0.fps);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    void soundsReady(m.sound).then(() => { if (alive && st.current.playing) playAudio(m.sound, st.current.T); });
    const key = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === 'Escape') ed.closeMovie();
      else if (k === ' ') play(!st.current.playing);
      else if (k === 'ArrowLeft' || k === 'ArrowRight') seek(st.current.T + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / d0.fps));
      else if (k === 'Home') seek(0);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', key, true);
    return () => { alive = false; cancelAnimationFrame(raf); stopAudio(); removeEventListener('keydown', key, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m]);

  const cur = segAt(m.segs, T);
  const edit = () => {
    ed.closeMovie();
    ed.switchScene(cur);
    ed.setTime(Math.max(0, T - m.segs[cur].start));
  };

  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) ed.closeMovie(); }}>
      <div className="mbox movie" role="dialog" aria-modal="true" aria-labelledby="mv-title">
        <header>
          <h3 id="mv-title">{p.name}</h3>
          <span className="mv-sub">{p.scenes.length} scene{p.scenes.length === 1 ? '' : 's'} · {fmtTime(m.len)}</span>
          <div className="grow" />
          <button className="ib" onClick={ed.closeMovie} aria-label="Close"><X size={16} /></button>
        </header>
        <div className="mbody">
          <div className="pv mv-pv"><canvas ref={cv} width={d0.width} height={d0.height} onClick={() => play(!playing)} /></div>
          <div className="mv-bar">
            <button className="ib" onClick={() => seek(0)} title="Start (Home)" aria-label="Go to start"><SkipBack size={16} /></button>
            <button className="ib on" onClick={() => play(!playing)} title="Play / pause (Space)" aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            <span className="mv-time">{fmtTime(T)} / {fmtTime(m.len)}</span>
            <input type="range" min={0} max={m.len} step={1 / d0.fps} value={T} aria-label="Movie time" onChange={(e) => seek(+e.target.value)} />
          </div>
          <div className="mv-scenes" aria-label="Scenes in the movie">
            {m.segs.map((s) => (
              <button key={s.i} className={'mv-sc' + (s.i === cur ? ' on' : '')} style={{ flexGrow: Math.max(0.01, s.end - s.start) }}
                onClick={() => seek(s.start)} title={`${s.doc.name}: ${fmtTime(s.start)} – ${fmtTime(s.end)}`}>
                {s.i + 1}. {s.doc.name}
              </button>
            ))}
          </div>
          <div className="mact">
            <button className="btn" onClick={edit}>Edit “{m.segs[cur]?.doc.name}” here</button>
            <button className="btn" onClick={() => { ed.closeMovie(); ed.openExport('video'); }}>Export video…</button>
          </div>
        </div>
      </div>
    </div>
  );
}
