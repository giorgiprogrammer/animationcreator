import { ChevronDown, ChevronRight, ChevronUp, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EASE_LABEL } from '../../core/easing';
import { animProps, fmtVal, PMAP, valueAt } from '../../core/props';
import { drawWave } from '../../core/audio';
import { ancestors } from '../../core/scene';
import type { AnimKey, AudioClip, Layer, PropValue } from '../../core/types';
import { clamp, num } from '../../core/util';
import { ed } from '../../state/editor';
import { useFrameTime, useVersion } from '../../state/hooks';
import { KeyButton } from '../inspector/fields';
import { ScenesBar } from './ScenesBar';
import { TransportBar } from './TransportBar';

function drawRuler(c: HTMLCanvasElement, box: HTMLElement) {
  const w = box.clientWidth, h = box.clientHeight, d = window.devicePixelRatio || 1;
  if (!w || !h) return;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
  }
  const x = c.getContext('2d')!;
  x.setTransform(d, 0, 0, d, 0, 0);
  x.clearRect(0, 0, w, h);
  const { fps, duration: D } = ed.doc, frames = Math.round(D * fps), pxF = w / Math.max(1, frames), secPx = w / D;
  const lab = [0.25, 0.5, 1, 2, 5, 10, 15, 30].find((s) => s * secPx >= 56) ?? 60;
  const fstep = [1, 2, 5, 10, fps / 2, fps, fps * 5].find((s) => s * pxF >= 5) ?? fps * 10;
  x.strokeStyle = '#3a404d';
  x.lineWidth = 1;
  x.beginPath();
  for (let f = 0; f <= frames; f += fstep) {
    const X = Math.round(f * pxF) + 0.5;
    x.moveTo(X, h - 5);
    x.lineTo(X, h);
  }
  x.stroke();
  x.strokeStyle = '#5a6170';
  x.fillStyle = '#8a909b';
  x.font = '10px "JetBrains Mono", monospace';
  x.textBaseline = 'top';
  x.beginPath();
  for (let i = 0; i * lab <= D + 1e-9; i++) {
    const s = i * lab, X = Math.round(s * secPx) + 0.5, right = X > w - 30;
    x.moveTo(X, h - 11);
    x.lineTo(X, h);
    x.textAlign = right ? 'right' : 'left';
    x.fillText(lab < 1 ? num(s, 2) + 's' : s + 's', right ? X - 3 : X + 3, 5);
  }
  x.stroke();
}

/** Value readout in a property row label. */
const nameOf = (id: string) => ed.byId(id)?.name;
const isZoom = (L: Layer, p: AnimKey) => L.type === 'camera' && p === 'scaleX';
const propLabel = (L: Layer, p: AnimKey) => (isZoom(L, p) ? 'Zoom' : PMAP[p].label);
const fmtProp = (L: Layer, p: AnimKey, v: PropValue) => (isZoom(L, p) ? Math.round(100 / Math.max(1e-6, Math.abs(+v))) + '%' : fmtVal(p, v, nameOf));

function PropValue({ L, p }: { L: Layer; p: AnimKey }) {
  const t = useFrameTime(), s = fmtProp(L, p, valueAt(L, p, t));
  return <span className="tv" title={s}>{s}</span>;
}

/** Waveform of the visible part [t0, t1] of a clip. */
function Wave({ c, t0, t1 }: { c: AudioClip; t0: number; t1: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const cv = ref.current!, box = cv.parentElement!;
    const ro = new ResizeObserver(() => setSize({ w: box.clientWidth, h: box.clientHeight }));
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  // redraw on every render: the timeline re-renders when the clip changes or its sound finishes decoding
  useLayoutEffect(() => {
    const cv = ref.current!, d = window.devicePixelRatio || 1, w = Math.min(8000, size.w), h = size.h;
    if (!w || !h) return;
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
    cv.style.width = w + 'px';
    const x = cv.getContext('2d')!;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = c.muted ? '#59606e' : '#7fd3b0';
    drawWave(x, c, t0, t1, w, h);
  });
  return <canvas ref={ref} className="wave" aria-hidden="true" />;
}

function ClipRow({ c }: { c: AudioClip }) {
  const D = ed.doc.duration, sel = ed.ui.clip === c.id;
  const t0 = Math.min(c.start, D), t1 = Math.min(D, c.start + c.dur), cut = c.start + c.dur > D + 1e-6;
  const span = `${num(c.start, 2)}s – ${num(c.start + c.dur, 2)}s`;
  return (
    <div className={'tr aud' + (sel ? ' sel' : '') + (c.muted ? ' hid' : '')} data-a={c.id}>
      <div className="tl-lab">
        <button className="tw" onClick={() => ed.act(() => ed.setClip(c, { muted: !c.muted }))} title={c.muted ? 'Unmute this sound' : 'Mute this sound'}
          aria-label={`${c.muted ? 'Unmute' : 'Mute'} ${c.name}`} aria-pressed={c.muted}>
          {c.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>
        <span className="nm" title={c.name}>{c.name}</span>
      </div>
      <div className="tl-trk"><div className="in">
        {t1 > t0 && (
          <div className={'clip' + (sel ? ' on' : '')} style={{ left: num((t0 / D) * 100, 4) + '%', width: num(((t1 - t0) / D) * 100, 4) + '%' }}
            title={`${c.name} · ${span}${cut ? ' · continues past the scene end' : ''} · drag to move, drag an edge to trim`}>
            <Wave c={c} t0={t0} t1={t1} />
            <span className="cn">{c.name}</span>
            <i className="h l" data-h="l" />
            {!cut && <i className="h r" data-h="r" />}
          </div>
        )}
      </div></div>
    </div>
  );
}

function Playhead({ main, rulerIn }: { main: React.RefObject<HTMLDivElement | null>; rulerIn: React.RefObject<HTMLDivElement | null> }) {
  const t = useFrameTime();
  const ref = useRef<HTMLDivElement>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    const m = main.current!, onScroll = () => bump((n) => n + 1);
    const ro = new ResizeObserver(onScroll);
    m.addEventListener('scroll', onScroll);
    ro.observe(m);
    return () => { m.removeEventListener('scroll', onScroll); ro.disconnect(); };
  }, [main]);
  useLayoutEffect(() => {
    const m = main.current, r = rulerIn.current, ph = ref.current;
    if (!m || !r || !ph) return;
    const mr = m.getBoundingClientRect(), rr = r.getBoundingClientRect();
    const x = rr.left - mr.left + (t / ed.doc.duration) * rr.width;
    ph.style.transform = `translateX(${num(x, 2)}px)`;
    ph.style.top = m.scrollTop + 'px';
    ph.style.height = m.clientHeight + 'px';
  });
  return <div id="playhead" ref={ref} />;
}

export function Timeline() {
  useVersion();
  const mainRef = useRef<HTMLDivElement>(null);
  const rulerInRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const { doc, ui } = ed;

  useEffect(() => {
    const box = rulerInRef.current!, c = rulerRef.current!;
    const ro = new ResizeObserver(() => drawRuler(c, box));
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { drawRuler(rulerRef.current!, rulerInRef.current!); }, [doc.duration, doc.fps]);

  const xToT = (clientX: number) => {
    const r = rulerInRef.current!.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * ed.doc.duration;
  };
  const startScrub = (clientX: number) => {
    ed.pauseIfPlaying();
    ed.setTime(xToT(clientX));
    const mv = (ev: PointerEvent) => ed.setTime(xToT(ev.clientX));
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  };
  const startKeyDrag = (x0: number) => {
    const es = ed.selKeyEntries().filter((x) => !x.L.locked);
    if (!es.length) return;
    const w = rulerInRef.current!.getBoundingClientRect().width, orig = es.map((x) => x.k.t);
    const mn = Math.min(...orig), mx = Math.max(...orig);
    let begun = false;
    const mv = (ev: PointerEvent) => {
      if (!begun) {
        if (Math.abs(ev.clientX - x0) < 3) return;
        begun = true;
        ed.begin();
      }
      const fps = ed.doc.fps;
      let d = ((ev.clientX - x0) / w) * ed.doc.duration;
      d = clamp(Math.round(d * fps) / fps, -mn, ed.doc.duration - mx);
      es.forEach((x, i) => (x.k.t = num(orig[i] + d, 6)));
      for (const x of es) x.L.tracks[x.p]?.sort((a, b) => a.t - b.t);
      ed.changed();
    };
    const up = () => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      if (!begun) return;
      // a moved key replaces any unselected key it landed on
      for (const x of es) {
        const tr = x.L.tracks[x.p];
        if (!tr) continue;
        for (let i = tr.length - 1; i >= 0; i--) {
          const k = tr[i];
          if (!ui.selKeys.has(k.id) && tr.some((o) => o !== k && ui.selKeys.has(o.id) && Math.abs(o.t - k.t) < 1e-6)) tr.splice(i, 1);
        }
      }
      ed.end();
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  };

  /** Move a clip (body) or trim it (edge handles); times snap to frames. */
  const startClipDrag = (c: AudioClip, h: string | undefined, x0: number) => {
    const w = rulerInRef.current!.getBoundingClientRect().width, o = { start: c.start, offset: c.offset, dur: c.dur };
    let begun = false;
    const mv = (ev: PointerEvent) => {
      if (!begun) {
        if (Math.abs(ev.clientX - x0) < 3) return;
        begun = true;
        ed.begin();
      }
      const fps = ed.doc.fps, dt = ((ev.clientX - x0) / w) * ed.doc.duration, snap = (t: number) => Math.round(t * fps) / fps;
      if (h === 'l') {
        const s = clamp(snap(o.start + dt), Math.max(0, o.start - o.offset), o.start + o.dur - 0.05), d = s - o.start;
        ed.setClip(c, { offset: o.offset + d, dur: o.dur - d, start: s });
      } else if (h === 'r') ed.setClip(c, { dur: snap(o.start + o.dur + dt) - o.start });
      else ed.setClip(c, { start: snap(o.start + dt) });
    };
    const up = () => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      if (begun) ed.end();
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  };

  const onRowsDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const arow = target.closest<HTMLElement>('.tr.aud');
    if (arow) {
      const c = ed.clipById(arow.dataset.a!);
      if (!c || target.closest('button')) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      ed.selectClip(c.id);
      if (target.closest('.clip')) { e.preventDefault(); startClipDrag(c, target.dataset.h, e.clientX); }
      else if (target.closest('.tl-trk')) { e.preventDefault(); startScrub(e.clientX); }
      return;
    }
    const row = target.closest<HTMLElement>('.tr');
    if (!row || target.closest('button')) return;
    const lid = row.dataset.l!, L = ed.byId(lid);
    if (!L) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const kd = target.closest<HTMLElement>('.kd');
    if (kd) {
      e.preventDefault();
      ed.pauseIfPlaying();
      const sumT = kd.dataset.t !== undefined ? +kd.dataset.t : null;
      const ids = sumT !== null
        ? Object.values(L.tracks).flat().filter((k) => k && Math.abs(k.t - sumT) < 1e-6).map((k) => k!.id)
        : [kd.dataset.k!];
      ed.selectKeys(lid, ids, e.shiftKey);
      const k = sumT ?? ed.keyIndex().get(kd.dataset.k!)?.k.t;
      if (k !== undefined) ed.setTime(k);
      startKeyDrag(e.clientX);
      return;
    }
    if (target.closest('.tl-trk')) {
      e.preventDefault();
      if (!e.shiftKey) ui.selKeys.clear();
      if (!ui.sel.includes(lid)) ed.setSel([lid]); else ed.changed();
      startScrub(e.clientX);
      return;
    }
    if (e.shiftKey || e.ctrlKey || e.metaKey) ed.toggleSel(lid);
    else ed.setSel([lid]);
  };
  const onRowsDbl = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement, row = target.closest<HTMLElement>('.tr');
    if (!row || !target.closest('.tl-trk') || target.closest('.kd')) return;
    const L = ed.byId(row.dataset.l!);
    if (!L) return;
    const t = clamp(ed.frameT(xToT(e.clientX)), 0, ed.doc.duration);
    ed.setTime(t);
    ed.addKeysAt(L, row.dataset.p ? [row.dataset.p as AnimKey] : null, t);
  };

  const D = doc.duration, pct = (t: number) => num((t / D) * 100, 4) + '%';
  const anyExp = doc.layers.some((l) => ui.expanded.has(l.id));

  return (
    <section id="timeline" aria-label="Timeline">
      <TimelineResizer />
      <ScenesBar />
      <TransportBar />
      <div id="tl-main" ref={mainRef}>
        <div id="tl-head" className="tr">
          <div className="tl-lab">
            <span>Layers &amp; properties</span>
            <button className="tw" onClick={ed.toggleExpandAll} title="Expand / collapse all" aria-label="Expand or collapse all">
              {anyExp ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
          <div className="tl-trk" onPointerDown={(e) => { e.preventDefault(); startScrub(e.clientX); }}>
            <div className="in" ref={rulerInRef}><canvas ref={rulerRef} /></div>
          </div>
        </div>
        <div id="tl-rows" onPointerDown={onRowsDown} onDoubleClick={onRowsDbl}>
          {doc.audio.length > 0 && <div id="tl-audio">{doc.audio.map((c) => <ClipRow key={c.id} c={c} />)}</div>}
          {!doc.layers.length && <div className="empty">The timeline fills in as you add layers and keyframes.</div>}
          {doc.layers.filter((L) => !ed.isFolded(L)).map((L) => {
            const sel = ui.sel.includes(L.id), exp = ui.expanded.has(L.id), aps = animProps(L), depth = ancestors(doc, L).length, hid = !ed.shown(L);
            const times = [...new Set(aps.flatMap((p) => L.tracks[p]!.map((k) => num(k.t, 6))))];
            const sumOn = (t: number) => aps.some((p) => L.tracks[p]!.some((k) => Math.abs(k.t - t) < 1e-6 && ui.selKeys.has(k.id)));
            return (
              <div key={L.id} style={{ display: 'contents' }}>
                <div className={'tr lay' + (sel ? ' sel' : '') + (hid ? ' hid' : '')} data-l={L.id}>
                  <div className="tl-lab" style={{ paddingLeft: 8 + depth * 12 }}>
                    <button className="tw" onClick={() => ed.toggleExpanded(L.id)} aria-label={`${exp ? 'Collapse' : 'Expand'} ${L.name}`}
                      style={aps.length ? undefined : { visibility: 'hidden' }}>
                      {exp ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>
                    {L.type === 'group' ? <span className="sw grp" /> : <span className="sw" style={{ background: L.props.fill }} />}
                    <span className="nm">{L.name}</span>
                  </div>
                  <div className="tl-trk"><div className="in">
                    {times.map((t) => (
                      <i key={t} className={'kd sum' + (sumOn(t) ? ' on' : '')} data-t={t} style={{ left: pct(t) }} title={`All keys at ${num(t * doc.fps, 1)}f`} />
                    ))}
                  </div></div>
                </div>
                {exp && aps.map((p) => {
                  const tr = L.tracks[p]!;
                  return (
                    <div key={p} className={'tr prop' + (hid ? ' hid' : '')} data-l={L.id} data-p={p}>
                      <div className="tl-lab" style={{ paddingLeft: 32 + depth * 12 }}><span>{propLabel(L, p)}</span><PropValue L={L} p={p} /><KeyButton L={L} p={p} compact /></div>
                      <div className="tl-trk"><div className="in">
                        {tr.slice(0, -1).map((a, i) => {
                          const b = tr[i + 1];
                          if (a.v === b.v && a.ease !== 'hold') return null;
                          return <b key={a.id} className={'seg' + (a.ease === 'hold' ? ' hold' : '')} style={{ left: pct(a.t), width: num(((b.t - a.t) / D) * 100, 4) + '%' }} />;
                        })}
                        {tr.map((k) => (
                          <i key={k.id} className={`kd e-${k.ease}` + (ui.selKeys.has(k.id) ? ' on' : '')} data-k={k.id} style={{ left: pct(k.t) }}
                            title={`${propLabel(L, p)} · frame ${num(k.t * doc.fps, 1)} · ${fmtProp(L, p, k.v)} · ${EASE_LABEL[k.ease]}`} />
                        ))}
                      </div></div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <Playhead main={mainRef} rulerIn={rulerInRef} />
      </div>
    </section>
  );
}

function TimelineResizer() {
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    const y0 = e.clientY, h0 = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().height;
    const mv = (ev: PointerEvent) =>
      document.documentElement.style.setProperty('--tlh', clamp(h0 - (ev.clientY - y0), 120, Math.max(140, innerHeight - 220)) + 'px');
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  };
  return <div id="tl-resize" onPointerDown={down} title="Drag to resize the timeline" />;
}
