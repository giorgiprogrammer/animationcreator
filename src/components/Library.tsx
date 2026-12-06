import { Copy, Package, PencilLine, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { mkLayer } from '../core/model';
import { drawLayers } from '../core/render';
import { boundsOf } from '../core/scene';
import type { SymbolDef } from '../core/types';
import { num } from '../core/util';
import { ed } from '../state/editor';

/** The symbol's first frame, fitted into a small square. */
export function SymbolThumb({ S, size = 44 }: { S: SymbolDef; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const v = ed.version;
  useEffect(() => {
    const id = setTimeout(() => {
      const c = ref.current;
      if (!c) return;
      const k = window.devicePixelRatio || 1;
      c.width = c.height = Math.round(size * k);
      const x = c.getContext('2d')!;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, c.width, c.height);
      // bounds around the registration point, as an instance at time 0 sees them
      const b = boundsOf(S, mkLayer('symbol', { symbol: S.id, play: 'once' }, ''), 0);
      const pad = 4, s = Math.min((size - pad * 2) / Math.max(b.w, 1), (size - pad * 2) / Math.max(b.h, 1), 2);
      x.setTransform(k * s, 0, 0, k * s, k * (size / 2 - (b.x + b.w / 2) * s), k * (size / 2 - (b.y + b.h / 2) * s));
      x.translate(-S.ox, -S.oy);
      drawLayers(x, S, 0);
    }, 150);
    return () => clearTimeout(id);
  }, [S, v, size]);
  return <canvas ref={ref} className="sym-th" style={{ width: size, height: size }} aria-hidden="true" />;
}

/** The movie's symbols: place a copy, edit, duplicate, delete, rename (double-click the name). */
export function Library() {
  const syms = ed.project.symbols;
  const [renaming, setRenaming] = useState<string | null>(null);
  const cancel = useRef(false);
  const canMake = ed.selLayers().length > 0;
  return (
    <>
      <div className="scroll-y">
        {!syms.length && (
          <div className="empty">
            No symbols yet. A symbol is a drawing or a little animation you make once and use many times: a walk cycle,
            blinking eyes, a tree, a flag. Select layers and press <b>F8</b> (or the button below).
          </div>
        )}
        {syms.map((S) => {
          const n = ed.instancesOf(S.id).length, open = ed.symbol === S.id;
          return (
            <div key={S.id} className={'sym' + (open ? ' on' : '')} draggable={false}
              onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button,input,.sym-n')) ed.editSymbol(S.id); }}>
              <SymbolThumb S={S} />
              <div className="sym-t">
                {renaming === S.id ? (
                  <input className="rn" autoFocus defaultValue={S.name} aria-label="Symbol name" maxLength={80}
                    onFocus={(e) => e.target.select()}
                    onBlur={(e) => { if (!cancel.current) ed.renameSymbol(S.id, e.target.value); setRenaming(null); }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') { cancel.current = true; e.currentTarget.blur(); }
                    }} />
                ) : (
                  <span className="sym-n" title="Double-click to rename" onDoubleClick={() => { cancel.current = false; setRenaming(S.id); }}>{S.name}</span>
                )}
                <span className="sym-d">{num(S.duration, 2)}s · {n} cop{n === 1 ? 'y' : 'ies'}</span>
              </div>
              <button className="ib sm" onClick={() => ed.placeSymbol(S.id)} title="Place a copy in the middle of the stage" aria-label={`Place ${S.name}`}><Plus size={15} /></button>
              <button className="ib sm" disabled={open} onClick={() => ed.editSymbol(S.id)} title="Edit the symbol (every copy changes)" aria-label={`Edit ${S.name}`}><PencilLine size={14} /></button>
              <button className="ib sm" onClick={() => ed.duplicateSymbol(S.id)} title="Duplicate: a separate symbol to change on its own" aria-label={`Duplicate ${S.name}`}><Copy size={14} /></button>
              <button className="ib sm" onClick={() => ed.deleteSymbol(S.id)} title={`Delete the symbol${n ? ` and its ${n} cop${n === 1 ? 'y' : 'ies'}` : ''}`} aria-label={`Delete ${S.name}`}><Trash2 size={14} /></button>
            </div>
          );
        })}
      </div>
      <div className="pfoot">
        <button className="btn grow" disabled={!canMake} onClick={ed.makeSymbol} title="The selected layers become a symbol; a copy of it takes their place (F8)">
          <Package size={14} /> Make symbol <kbd>F8</kbd>
        </button>
      </div>
    </>
  );
}
