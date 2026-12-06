import { ArrowLeft, Clapperboard, Copy, Package, Plus, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { TRANSITION_NAME } from '../../core/model';
import { movieLength, segments, transOf } from '../../core/program';
import { renderScene } from '../../core/render';
import type { Doc } from '../../core/types';
import { num } from '../../core/util';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

const TR_SHORT = { cut: 'Cut', fade: 'Fade', dissolve: 'Dissolve' } as const;

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** First frame of a scene, as the movie shows it (through its camera). */
function Thumb({ d }: { d: Doc }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const v = ed.version;
  useEffect(() => {
    // redraw shortly after edits settle
    const id = setTimeout(() => {
      const c = ref.current;
      if (!c) return;
      const W = 64, H = Math.round((W * d.height) / d.width), k = window.devicePixelRatio || 1;
      c.width = Math.round(W * k);
      c.height = Math.round(H * k);
      c.style.width = W + 'px';
      c.style.height = H + 'px';
      const x = c.getContext('2d')!;
      x.setTransform((k * W) / d.width, 0, 0, (k * H) / d.height, 0, 0);
      renderScene(x, d, 0);
    }, 120);
    return () => clearTimeout(id);
  }, [d, v]);
  return <canvas ref={ref} className="sc-th" aria-hidden="true" />;
}

/** The movie's scenes in order: switch, add, duplicate, delete, reorder (drag), rename (double-click), transitions. */
export function ScenesBar() {
  useVersion();
  const { project, scene } = ed;
  const [editing, setEditing] = useState<number | null>(null);
  const drag = useRef<number | null>(null);
  const cancel = useRef(false);
  const [over, setOver] = useState<number | null>(null);
  const total = movieLength(segments(project));
  const S = ed.symbol ? ed.symDef(ed.symbol) : undefined;
  if (S) {
    const n = ed.instancesOf(S.id).length;
    return (
      <div id="scenes" className="symbar">
        <button className="tbtn" onClick={ed.closeSymbol} title="Back to the scene (Esc with nothing selected)">
          <ArrowLeft size={14} /> {project.scenes[scene]?.name ?? 'Scene'}
        </button>
        <span className="sb-path">›</span>
        <span className="sb-sym"><Package size={14} /> Symbol: <b>{S.name}</b></span>
        <span className="sb-note">{num(S.duration, 2)}s · {n} cop{n === 1 ? 'y' : 'ies'} · every copy shows what you change here · ⊕ is the point the copies are placed by</span>
        <div className="grow" />
        <button className="tbtn" onClick={ed.openMovie} title="Play the whole movie"><Clapperboard size={14} /> Movie · {fmtTime(total)}</button>
      </div>
    );
  }
  return (
    <div id="scenes">
      <div className="sc-list" role="tablist" aria-label="Scenes">
        {project.scenes.map((d, i) => {
          const tr = transOf(d);
          return (
            <Fragment key={i}>
              {i > 0 && (
                <button className={'sc-tr t-' + tr.type} onClick={() => ed.cycleTransition(i)}
                  title={`Into ${d.name}: ${TRANSITION_NAME[tr.type]}${tr.type === 'cut' ? '' : ` (${num(tr.dur, 2)}s)`} · click to change, length in the scene settings`}>
                  {TR_SHORT[tr.type]}
                </button>
              )}
              <div className={'sc' + (i === scene ? ' on' : '') + (over === i ? ' over' : '')} role="tab" aria-selected={i === scene} tabIndex={0}
                draggable={editing === null}
                onDragStart={(e) => { drag.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', d.name); }}
                onDragOver={(e) => { if (drag.current !== null) { e.preventDefault(); setOver(i); } }}
                onDragLeave={() => setOver((o) => (o === i ? null : o))}
                onDrop={(e) => { e.preventDefault(); if (drag.current !== null) ed.moveScene(drag.current, i); drag.current = null; setOver(null); }}
                onDragEnd={() => { drag.current = null; setOver(null); }}
                onClick={() => ed.switchScene(i)}
                onKeyDown={(e) => { if (e.key === 'Enter' && editing === null) ed.switchScene(i); }}
                onDoubleClick={() => { cancel.current = false; setEditing(i); }}
                title={`${d.name} · ${num(d.duration, 2)}s · double-click to rename, drag to reorder`}>
                <Thumb d={d} />
                <div className="sc-t">
                  {editing === i ? (
                    <input className="sc-in" autoFocus defaultValue={d.name} aria-label="Scene name" maxLength={80}
                      onFocus={(e) => e.target.select()}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => { if (!cancel.current) ed.renameScene(i, e.target.value); setEditing(null); }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') e.currentTarget.blur();
                        if (e.key === 'Escape') { cancel.current = true; e.currentTarget.blur(); }
                      }} />
                  ) : (
                    <span className="sc-n">{i + 1}. {d.name}</span>
                  )}
                  <span className="sc-d">{num(d.duration, 1)}s{d.audio.length ? ' · ♪' : ''}</span>
                </div>
              </div>
            </Fragment>
          );
        })}
        <button className="sc-add" onClick={ed.addScene} title="Add a scene after this one" aria-label="Add scene"><Plus size={16} /></button>
      </div>
      <div className="sc-act">
        <button className="ib" onClick={ed.duplicateScene} title="Duplicate this scene" aria-label="Duplicate scene"><Copy size={15} /></button>
        <button className="ib" disabled={project.scenes.length < 2} onClick={() => ed.deleteScene()} title="Delete this scene" aria-label="Delete scene"><Trash2 size={15} /></button>
        <button className="tbtn" onClick={ed.openMovie} title="Play the whole movie: every scene in order, with transitions and sound">
          <Clapperboard size={14} /> Movie · {fmtTime(total)}
        </button>
      </div>
    </div>
  );
}
