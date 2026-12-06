import { ChevronDown, ChevronRight, ChevronUp, Copy, Diamond, Eye, EyeOff, Group, Layers, Library as LibraryIcon, Lock, Smile, LockOpen, Package, Replace, Trash2, Ungroup } from 'lucide-react';
import { useState } from 'react';
import { hasAnim } from '../core/props';
import { ancestors, shownChild } from '../core/scene';
import type { Layer } from '../core/types';
import { ed } from '../state/editor';
import { useFrameTime, useVersion } from '../state/hooks';
import { TypeIcon } from './icons';
import { Library } from './Library';
import { PartsPanel } from './PartsPanel';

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
  const t = useFrameTime();
  const { doc, ui } = ed;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; where: 'before' | 'after' | 'inside' } | null>(null);
  const [tab, setTab] = useState<'layers' | 'library' | 'parts'>('layers');
  const has = ui.sel.length > 0, hasGroup = ed.selLayers().some((l) => l.type === 'group');

  return (
    <aside id="layers" className="panel" aria-label="Layers">
      <div className="ph ptabs" role="tablist">
        <button role="tab" aria-selected={tab === 'layers'} className={tab === 'layers' ? 'on' : ''} onClick={() => setTab('layers')}>
          <Layers size={15} /> Layers <span className="badge">{doc.layers.length}</span>
        </button>
        <button role="tab" aria-selected={tab === 'library'} className={tab === 'library' ? 'on' : ''} onClick={() => setTab('library')}
          title="Symbols: drawings and animations used many times">
          <LibraryIcon size={15} /> Library <span className="badge">{ed.project.symbols.length}</span>
        </button>
        <button role="tab" id="parts-tab" aria-selected={tab === 'parts'} className={tab === 'parts' ? 'on' : ''} onClick={() => setTab('parts')}
          title="Ready-made parts: eyes, mouths, hands, whole characters, speech bubbles…">
          <Smile size={15} /> Parts
        </button>
      </div>
      {tab === 'parts' ? <PartsPanel /> : tab === 'library' ? <Library /> : <>
      <div className="scroll-y">
        {!doc.layers.length && <div className="empty">No layers yet. Pick a shape tool in the toolbar and drag on the stage.</div>}
        {doc.layers.filter((L) => !ed.isFolded(L)).map((L) => {
          const depth = ancestors(doc, L).length, group = L.type === 'group', folded = ui.folded.has(L.id);
          // parts of a swap group: a dot marks the one shown at the playhead, click another to show it
          const sg = L.parent ? ed.byId(L.parent) : undefined, swapG = sg?.props.swapMode ? sg : undefined;
          const showing = swapG ? shownChild(doc, swapG, t) === L.id : false;
          const dz = drop?.id === L.id ? { before: 'db', after: 'da', inside: 'di' }[drop.where] : null;
          const cls = ['li', ui.sel.includes(L.id) && 'sel', !ed.shown(L) && 'hid', swapG && !showing && 'off', dz].filter(Boolean).join(' ');
          return (
            <div key={L.id} className={cls} draggable={renaming !== L.id} style={{ paddingLeft: 4 + depth * 14 }}
              onClick={(e) => { if ((e.target as HTMLElement).closest('button,input')) return; if (e.shiftKey || e.ctrlKey || e.metaKey) ed.toggleSel(L.id); else ed.setSel([L.id]); }}
              onDragStart={(e) => { setDragId(L.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', L.id); }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                if (dragId === L.id) return setDrop(null);
                // groups take a drop in their middle third as "put inside"
                const r = e.currentTarget.getBoundingClientRect(), f = (e.clientY - r.top) / r.height;
                const where = group && f > 0.28 && f < 0.72 ? 'inside' : f >= 0.5 ? 'after' : 'before';
                if (drop?.id !== L.id || drop.where !== where) setDrop({ id: L.id, where });
              }}
              onDrop={(e) => { e.preventDefault(); if (dragId && drop) ed.moveLayerTo(dragId, drop.id, drop.where); setDragId(null); setDrop(null); }}
              onDragEnd={() => { setDragId(null); setDrop(null); }}>
              {group
                ? <button className="fold" onClick={() => ed.toggleFold(L.id)} aria-label={`${folded ? 'Expand' : 'Collapse'} ${L.name}`} aria-expanded={!folded}>
                    {folded ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                  </button>
                : <span className="fold" />}
              {swapG && (
                <button className={'swapdot' + (showing ? ' on' : '')} onClick={() => ed.showSwap(swapG, L.id)}
                  title={showing ? 'Shown at this frame' : 'Show this part at this frame'} aria-label={`Show ${L.name}`} aria-pressed={showing} />
              )}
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
        <button className="ib" disabled={!has} onClick={() => ed.groupSelection()} title="Group (Ctrl+G)" aria-label="Group"><Group size={16} /></button>
        <button className="ib" disabled={!has} onClick={ed.makeSwapGroup} title="Swap group: shows one part at a time (mouths, eyes, hands)" aria-label="Make swap group"><Replace size={16} /></button>
        <button className="ib" disabled={!has} onClick={ed.makeSymbol} title="Make symbol: reuse it anywhere, loop it as a cycle (F8)" aria-label="Make symbol"><Package size={16} /></button>
        <button className="ib" disabled={!hasGroup} onClick={ed.ungroupSelection} title="Ungroup (Ctrl+Shift+G)" aria-label="Ungroup"><Ungroup size={16} /></button>
        <button className="ib" disabled={!has} onClick={ed.duplicateLayers} title="Duplicate (Ctrl+D)" aria-label="Duplicate layer"><Copy size={16} /></button>
        <button className="ib" disabled={!has} onClick={ed.deleteLayers} title="Delete (Del)" aria-label="Delete layer"><Trash2 size={16} /></button>
      </div>
      </>}
    </aside>
  );
}
