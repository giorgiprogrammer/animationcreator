import { ChevronLeft, ChevronRight, Diamond, Ghost, Music, Pause, Play, Repeat, SkipBack, SkipForward, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { FPS_OPTIONS } from '../../core/model';
import type { Fps } from '../../core/types';
import { ed } from '../../state/editor';
import { useFrameTime, useVersion } from '../../state/hooks';
import { pickSounds } from '../../state/importFiles';

function TimeReadout() {
  const t = useFrameTime();
  const fps = ed.doc.fps, f = Math.round(t * fps);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      const n = parseFloat(draft);
      if (isFinite(n)) { ed.pauseIfPlaying(); ed.setTime(n / fps); }
    }
    setDraft(null);
  };
  return (
    <div className="tc">
      <span id="t-code">{String(Math.floor(f / fps)).padStart(2, '0')}:{String(f % fps).padStart(2, '0')}</span>
      <div className="fld sm">
        <span className="fl">f</span>
        <input type="number" step={1} min={0} max={Math.round(ed.doc.duration * fps)} aria-label="Current frame"
          value={draft ?? f} onFocus={() => setDraft(String(f))} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />
      </div>
      <span className="tot">/ {Math.round(ed.doc.duration * fps)}</span>
    </div>
  );
}

export function TransportBar() {
  useVersion();
  const { doc, ui } = ed;
  const [dur, setDur] = useState<string | null>(null);
  return (
    <div id="tl-bar">
      <button className="ib" onClick={() => { ed.pauseIfPlaying(); ed.setTime(0); }} title="Go to start (Home)" aria-label="Go to start"><SkipBack size={16} /></button>
      <button className="ib" onClick={() => ed.jumpKey(-1)} title="Previous keyframe (Shift+,)" aria-label="Previous keyframe"><ChevronLeft size={16} /></button>
      <button className={'ib' + (ui.playing ? ' on' : '')} id="t-play" onClick={ed.togglePlay} title="Play / pause (Space)" aria-label={ui.playing ? 'Pause' : 'Play'}>
        {ui.playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <button className="ib" onClick={() => ed.jumpKey(1)} title="Next keyframe (Shift+.)" aria-label="Next keyframe"><ChevronRight size={16} /></button>
      <button className="ib" onClick={() => { ed.pauseIfPlaying(); ed.setTime(doc.duration); }} title="Go to end (End)" aria-label="Go to end"><SkipForward size={16} /></button>
      <button className={'ib' + (doc.loop ? ' on' : '')} onClick={() => ed.act(() => ed.setDocProp('loop', !doc.loop))} title="Loop playback (L)" aria-label="Toggle loop" aria-pressed={doc.loop}><Repeat size={16} /></button>
      <button className="ib" onClick={pickSounds} title="Add sound: music, voice, effects (or drop a sound file on the timeline)" aria-label="Add sound"><Music size={16} /></button>
      {doc.audio.length > 0 && (
        <button className={'ib' + (ui.mute ? ' on' : '')} onClick={ed.toggleMute} title={ui.mute ? 'Sound off in the editor (exports keep it)' : 'Mute the editor (M)'}
          aria-label={ui.mute ? 'Unmute' : 'Mute'} aria-pressed={ui.mute}>{ui.mute ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
      )}
      <TimeReadout />
      <button className={'ib' + (ui.onion.on ? ' on' : '')} onClick={ed.toggleOnion} title="Onion skin (O): the moments before (red) and after (green)" aria-label="Onion skin" aria-pressed={ui.onion.on}><Ghost size={16} /></button>
      {ui.onion.on && (
        <span className="onion-opts">
          <select value={String(ui.onion.mode)} onChange={(e) => ed.setOnion({ mode: e.target.value === 'keys' ? 'keys' : +e.target.value })} aria-label="Onion skin shows" title="Which moments the ghosts show">
            <option value="keys">keys</option>
            {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>every {n}f</option>)}
          </select>
          <select value={ui.onion.count} onChange={(e) => ed.setOnion({ count: +e.target.value })} aria-label="Ghosts each side" title="Ghosts on each side">
            {[1, 2, 3].map((n) => <option key={n} value={n}>×{n}</option>)}
          </select>
        </span>
      )}
      <div className="sep" />
      <label className="mini">FPS
        <select value={doc.fps} onChange={(e) => ed.act(() => ed.setDocProp('fps', +e.target.value as Fps))}>
          {FPS_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </label>
      <label className="mini">Duration
        <span className="fld sm">
          <input type="number" step={0.5} min={0.5} max={120} aria-label="Duration in seconds"
            value={dur ?? doc.duration} onFocus={() => setDur(String(doc.duration))} onChange={(e) => setDur(e.target.value)}
            onBlur={() => { const v = parseFloat(dur ?? ''); if (isFinite(v)) ed.act(() => ed.setDocProp('duration', v)); setDur(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />
          <span className="u">s</span>
        </span>
      </label>
      <div className="sep" />
      <button className={'tbtn' + (ui.autoKey ? ' on' : '')} id="t-auto" onClick={() => ed.toggle('autoKey')} title="Auto-key: any change writes a keyframe at the playhead" aria-pressed={ui.autoKey}>
        <span className="dot" />Auto-key
      </button>
      <button className="tbtn" onClick={ed.keySelected} title="Keyframe selected layers at the playhead (K)"><Diamond size={14} />Add key</button>
      <button className="ib" disabled={!ui.selKeys.size} onClick={ed.deleteSelectedKeys} title="Delete selected keyframes (Del)" aria-label="Delete selected keyframes"><Trash2 size={16} /></button>
      <span className="hint">Double-click a track to add a key · drag keys to retime · Shift-click to multi-select</span>
    </div>
  );
}
