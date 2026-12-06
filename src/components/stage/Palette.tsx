import { ArrowRightLeft, Palette as PaletteIcon, Pipette, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';

function Swatch({ c, title }: { c: string; title?: string }) {
  const on = c === ed.ui.brush.color;
  return <button className={'sw' + (on ? ' on' : '')} style={{ background: c }} onClick={() => ed.pickColor(c)} title={title ?? c} aria-label={`Colour ${c}`} aria-pressed={on} />;
}

/** The colour box, the eyedropper, the first colours of the palette (or the last used) and the colours panel button. */
export function ColorTools({ label }: { label: string }) {
  const B = ed.ui.brush, pal = ed.project.palette, quick = (pal.length ? pal : ed.ui.recent).slice(0, 8);
  return (
    <>
      <input type="color" list="ms-palette" value={B.color} onChange={(e) => ed.setBrush({ color: e.target.value })} onBlur={() => ed.useColor(B.color)} aria-label={label} title={label} />
      <button className={'ib' + (ed.ui.tool === 'dropper' ? ' on' : '')} onClick={ed.startDropper} title="Eyedropper (D): click the stage to pick a colour, from pictures too" aria-label="Eyedropper" aria-pressed={ed.ui.tool === 'dropper'}><Pipette size={15} /></button>
      {quick.length > 0 && <span className="sw-row">{quick.map((c) => <Swatch key={c} c={c} />)}</span>}
      <button className={'ib' + (ed.ui.palOpen ? ' on' : '')} onClick={ed.togglePalette} title="Colours: the palette, the scene's colours, replacing a colour everywhere" aria-label="Colours" aria-pressed={ed.ui.palOpen}><PaletteIcon size={15} /></button>
    </>
  );
}

/** The colours panel: the movie's palette, the colours the scene uses (and replacing one everywhere), the last used. */
export function PalettePanel() {
  useVersion();
  const [movie, setMovie] = useState(false);
  const B = ed.ui.brush, pal = ed.project.palette, scene = ed.sceneColors(), recent = ed.ui.recent;
  return (
    <div id="palpop" role="dialog" aria-label="Colours" onPointerDown={(e) => e.stopPropagation()}>
      <div className="pp-head">
        <span className="sw big" style={{ background: B.color }} />
        <code>{B.color}</code>
        <button className="tbtn" onClick={() => ed.paletteAdd()} title="Keep the current colour in the palette (saved with the movie)"><Plus size={13} /> Add to palette</button>
        <button className="ib pp-x" onClick={ed.togglePalette} aria-label="Close colours" title="Close"><X size={14} /></button>
      </div>
      <h4>Palette <span className="dim">· saved with the movie</span></h4>
      {pal.length ? (
        <div className="sw-grid">
          {pal.map((c) => (
            <span className="swb" key={c}>
              <Swatch c={c} />
              <button className="sw-act" onClick={() => ed.paletteRemove(c)} title={`Take ${c} out of the palette`} aria-label={`Remove ${c}`}><X size={9} /></button>
            </span>
          ))}
        </div>
      ) : <p className="pp-note">Empty. <b>Add to palette</b> keeps the current colour here; <b>Save all</b> keeps every colour of the scene.</p>}
      <h4>In this scene <button className="tbtn sm" onClick={ed.paletteAddScene} disabled={!scene.length} title="Every colour of the scene into the palette">Save all</button></h4>
      {scene.length ? (
        <>
          <div className="sw-grid">
            {scene.map((c) => (
              <span className="swb" key={c}>
                <Swatch c={c} />
                {c !== B.color && <button className="sw-act rep" onClick={() => ed.replaceColor(c, B.color, movie)} title={`Replace ${c} with ${B.color} ${movie ? 'in the whole movie' : 'in this scene'}`} aria-label={`Replace ${c}`}><ArrowRightLeft size={9} /></button>}
              </span>
            ))}
          </div>
          <p className="pp-note">To change a colour everywhere: pick the new colour, then press <ArrowRightLeft size={10} /> on the old one.</p>
          <label className="bb-chk"><input type="checkbox" checked={movie} onChange={(e) => setMovie(e.target.checked)} /> Replace in the whole movie (every scene and symbol)</label>
        </>
      ) : <p className="pp-note">Nothing drawn yet.</p>}
      {recent.length > 0 && (
        <>
          <h4>Recent</h4>
          <div className="sw-grid">{recent.map((c) => <span className="swb" key={c}><Swatch c={c} /></span>)}</div>
        </>
      )}
    </div>
  );
}

/** The palette offered by every colour box's picker (the browser shows it as suggested colours). */
export function PaletteList() {
  useVersion();
  const cs = [...new Set([...ed.project.palette, ...ed.sceneColors().slice(0, 12)])];
  return <datalist id="ms-palette">{cs.map((c) => <option key={c} value={c} />)}</datalist>;
}

/** The eyedropper's bar. */
export function DropperBar() {
  useVersion();
  const back = ed.ui.dropBack;
  return (
    <div id="brushbar" role="toolbar" aria-label="Eyedropper options" onPointerDown={(e) => e.stopPropagation()}>
      <ColorTools label="Colour" />
      <span className="bb-sep" />
      <span className="bb-lbl">{back ? `One pick, then back to the ${back}` : 'Click: pick · Shift+click: give it to the selected layers'}</span>
      {back && <button className="tbtn" onClick={() => ed.setTool(back)}>Cancel</button>}
    </div>
  );
}
