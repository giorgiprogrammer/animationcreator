import { useMemo, useState } from 'react';
import { blankDoc } from '../core/model';
import { buildPart, INTO_GROUP, PART_CATS, PARTS, type PartCat, type PartDef, type PartStyle } from '../core/parts';
import { drawSome } from '../core/render';
import { boundsOf, placeAll } from '../core/scene';
import { apply } from '../core/mat';
import { ed } from '../state/editor';
import { useVersion } from '../state/hooks';

/** What the drag of a part carries, for the stage to know it. */
export const PART_MIME = 'application/x-motion-studio-part';

const thumbs = new Map<string, string>();

/** A small picture of a part in the given colours (cached). */
function thumbOf(def: PartDef, s: PartStyle, size = 64): string {
  const key = def.id + JSON.stringify(s);
  const got = thumbs.get(key);
  if (got) return got;
  const doc = { ...blankDoc(), layers: buildPart(def, s) }, pl = placeAll(doc, 0);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const L of doc.layers) {
    const p = pl.get(L.id)!;
    if (!p.visible || L.type === 'group') continue;
    const b = boundsOf(doc, L, 0), e = L.props.strokeWidth / 2;
    for (const [x, y] of [[b.x - e, b.y - e], [b.x + b.w + e, b.y - e], [b.x - e, b.y + b.h + e], [b.x + b.w + e, b.y + b.h + e]]) {
      const q = apply(p.M, x, y);
      x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]);
    }
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1), cv = document.createElement('canvas');
  cv.width = cv.height = size * dpr;
  const c = cv.getContext('2d')!;
  if (isFinite(x0)) {
    const k = (Math.min(size / (x1 - x0 || 1), size / (y1 - y0 || 1)) * 0.86) * dpr;
    c.setTransform(k, 0, 0, k, (size * dpr) / 2 - ((x0 + x1) / 2) * k, (size * dpr) / 2 - ((y0 + y1) / 2) * k);
    drawSome(c, doc, 0, null);
  }
  const url = cv.toDataURL();
  thumbs.set(key, url);
  return url;
}

const COLOURS: [keyof Omit<PartStyle, 'outline'>, string, string][] = [
  ['skin', 'Skin', 'Skin colour'],
  ['hair', 'Hair', 'Hair, fur and brows'],
  ['main', 'Colour', 'Clothes, eyes, a creature’s body'],
  ['line', 'Line', 'Outlines and lines'],
];

/** The Parts tab: ready-made eyes, mouths, hands, characters… click one, or drag it onto the stage. */
export function PartsPanel() {
  useVersion();
  const [cat, setCat] = useState<PartCat>('char');
  const S = ed.ui.partStyle, styleKey = JSON.stringify(S);
  const items = PARTS.filter((p) => p.cat === cat);
  // the pictures, made again only when the colours change
  const pics = useMemo(() => new Map(items.map((d) => [d.id, thumbOf(d, S)])), [cat, styleKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const face = INTO_GROUP.includes(cat), P = ed.primary(), onFace = face ? ed.partFace() : null;
  return (
    <div className="parts scroll-y">
      <div className="pt-style">
        {COLOURS.map(([k, label, hint]) => (
          <label key={k} title={hint}>
            <input type="color" list="ms-palette" value={S[k]} onChange={(e) => ed.setPartStyle({ [k]: e.target.value })} aria-label={hint} />
            <span>{label}</span>
          </label>
        ))}
        <label className="pt-out" title="Shapes get a dark outline"><input type="checkbox" checked={S.outline} onChange={(e) => ed.setPartStyle({ outline: e.target.checked })} /> Outline</label>
      </div>
      <div className="pt-cats" role="tablist" aria-label="Kinds of part">
        {PART_CATS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={cat === k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>{label}</button>
        ))}
      </div>
      <div className="pt-grid">
        {items.map((d) => (
          <button key={d.id} className="pt-item" title={(d.hint ? d.hint + ' · ' : '') + 'Click to add, or drag onto the stage'} draggable
            onDragStart={(e) => { e.dataTransfer.setData(PART_MIME, d.id); e.dataTransfer.effectAllowed = 'copy'; }}
            onClick={() => ed.addPart(d)}>
            <img src={pics.get(d.id)} alt="" draggable={false} />
            <span>{d.name}</span>
          </button>
        ))}
      </div>
      <p className="pt-note">
        {onFace
          ? <>Click: it lands on the face of <b>{onFace.H.name}</b>, sized to it. Drag: it goes where you drop it.</>
          : face && P?.type === 'group' && !P.props.swapMode
          ? <>Goes into <b>{P.name}</b> (selected), so it moves with it.</>
          : face ? <>Tip: select a character or a head first and the part lands on its face, sized to it.</>
          : cat === 'char' ? <>Ready to animate: shoulders, elbows, hips, knees and the neck turn at their joints (Bones tool), the eyes blink, the mouth works with Lip sync.</>
          : cat === 'body' ? <>Bodies come with a blank head: select one, then pick eyes, a mouth, hair, a hat… from the other kinds and they land on its face.</>
          : cat === 'limbs' ? <>Arms turn at the shoulder and bend at the elbow, legs at the hip and the knee; wings and tails turn at their root.</>
          : <>Everything is made of ordinary shapes: change colours in the Inspector, or break it apart.</>}
      </p>
    </div>
  );
}
