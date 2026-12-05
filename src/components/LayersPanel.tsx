import { ChevronDown, ChevronUp, Copy, Diamond, Eye, EyeOff, Layers, Lock, LockOpen, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { hasAnim } from '../core/props';
import type { Layer } from '../core/types';
import { ed } from '../state/editor';
import { useVersion } from '../state/hooks';
import { TypeIcon } from './icons';

function RenameInput({ L, done }: { L: Layer; done: () => void }) {
  const [v, setV] = useState(L.name);
  const finish = (ok: boolean) => {
    const name = v.trim();
    if (ok && name && name !== L.name) ed.act(() => ed.renameLayer(L, name));
    done();
  };
  return (
    <input className="rn" autoFocus value={v} aria-label="Layer name" onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()}
      onBlur={() => finish(true)}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); }} />
  );
}

export function LayersPanel() {
  useVersion();
  const { doc, ui } = ed;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const has = ui.sel.length > 0;

  return (
    <aside id="layers" className="panel" aria-label="Layers">
      <div className="ph"><Layers size={15} /> Layers <span className="badge">{doc.layers.length}</span></div>
      <div className="scroll-y">
        {!doc.layers.length && <div className="empty">No layers yet. Pick a shape tool in the toolbar and drag on the stage.</div>}
        {doc.layers.map((L) => {
          const cls = ['li', ui.sel.includes(L.id) && 'sel', !L.visible && 'hid', drop?.id === L.id && (drop.after ? 'da' : 'db')].filter(Boolean).join(' ');
          return (
            <div key={L.id} className={cls} draggable={renaming !== L.id}
              onClick={(e) => { if ((e.target as HTMLElement).closest('button,input')) return; if (e.shiftKey || e.ctrlKey || e.metaKey) ed.toggleSel(L.id); else ed.setSel([L.id]); }}
              onDragStart={(e) => { setDragId(L.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', L.id); }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                if (dragId === L.id) return setDrop(null);
                const r = e.currentTarget.getBoundingClientRect();
                const after = e.clientY > r.top + r.height / 2;
                if (drop?.id !== L.id || drop.after !== after) setDrop({ id: L.id, after });
              }}
              onDrop={(e) => { e.preventDefault(); if (dragId && drop) ed.moveLayerTo(dragId, drop.id, drop.after); setDragId(null); setDrop(null); }}
              onDragEnd={() => { setDragId(null); setDrop(null); }}>
              <span className="lt"><TypeIcon type={L.type} size={14} /></span>
              {renaming === L.id
                ? <RenameInput L={L} done={() => setRenaming(null)} />
                : <span className="nm" title="Double-click to rename" onDoubleClick={() => setRenaming(L.id)}>{L.name}</span>}
              {hasAnim(L) && <span className="anim" title="Animated"><Diamond size={11} /></span>}
              <button className={'ib sm' + (L.locked ? ' keep' : '')} onClick={() => ed.toggleLayerFlag(L, 'locked')}
                title={L.locked ? 'Unlock' : 'Lock'} aria-label={`${L.locked ? 'Unlock' : 'Lock'} ${L.name}`}>
                {L.locked ? <Lock size={14} /> : <LockOpen size={14} />}
              </button>
              <button className={'ib sm' + (L.visible ? '' : ' keep')} onClick={() => ed.toggleLayerFlag(L, 'visible')}
                title={L.visible ? 'Hide' : 'Show'} aria-label={`${L.visible ? 'Hide' : 'Show'} ${L.name}`}>
                {L.visible ? <Eye size={14} /> : <EyeOff size={14} />}
              </button>
            </div>
          );
        })}
      </div>
      <div className="pfoot">
        <button className="ib" disabled={!has} onClick={() => ed.moveLayers(-1)} title="Bring forward (Ctrl+])" aria-label="Bring forward"><ChevronUp size={16} /></button>
        <button className="ib" disabled={!has} onClick={() => ed.moveLayers(1)} title="Send backward (Ctrl+[)" aria-label="Send backward"><ChevronDown size={16} /></button>
        <div className="grow" />
        <button className="ib" disabled={!has} onClick={ed.duplicateLayers} title="Duplicate (Ctrl+D)" aria-label="Duplicate layer"><Copy size={16} /></button>
        <button className="ib" disabled={!has} onClick={ed.deleteLayers} title="Delete (Del)" aria-label="Delete layer"><Trash2 size={16} /></button>
      </div>
    </aside>
  );
}
