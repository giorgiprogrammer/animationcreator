import { ArrowLeft, ArrowRight, BookOpen, Lightbulb, Play, Search, TriangleAlert, X } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ed } from '../../state/editor';
import { useVersion } from '../../state/hooks';
import { TOPICS, TOUR, UI_TEXT, type Block, type Lang, type T, type Topic } from './helpContent';

/** Text with **bold** and [[keys]]. */
function rich(s: string): ReactNode {
  return s.split(/(\*\*[^*]+\*\*|\[\[[^\]]+\]\])/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith('[[') && part.endsWith(']]')) return <Keys key={i} k={part.slice(2, -2)} />;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** "Ctrl+Shift+Z" as separate keys; "+" alone stays a key. */
function Keys({ k }: { k: string }) {
  const parts = k.length > 1 ? k.split(/\+(?=.)/) : [k];
  return <span className="hk">{parts.map((p, i) => <Fragment key={i}>{i > 0 && '+'}<kbd>{p}</kbd></Fragment>)}</span>;
}

const tx = (v: T, l: Lang) => v[l];
const stepIndex = (id: string) => Math.max(0, TOUR.findIndex((s) => s.id === id));

/** All the words of a topic, for the search. */
function topicText(tp: Topic, l: Lang): string {
  const out: string[] = [tp.title[l]];
  for (const b of tp.blocks) {
    if ('t' in b) out.push(b.t[l]);
    if (b.k === 'steps' || b.k === 'list') out.push(...b.items.map((x) => x[l]));
    if (b.k === 'keys') out.push(...b.rows.map(([k, d]) => k + ' ' + d[l]));
    if (b.k === 'tools') out.push(...b.rows.map(([, k, n, d]) => k + ' ' + n[l] + ' ' + d[l]));
  }
  return out.join(' ').toLowerCase();
}

/** The window drawn small: every part is a button that lights the real one up. */
function ScreenMap({ l, topic }: { l: Lang; topic: string }) {
  const part = (id: string, cls: string) => {
    const s = TOUR[stepIndex(id)];
    return (
      <button type="button" className={'hm-part ' + cls} onClick={() => ed.startTour(stepIndex(id), topic)} title={tx(s.text, l).replace(/\*\*|\[\[|\]\]/g, '')}>
        <i>{stepIndex(id) + 1}</i>{tx(s.short ?? s.title, l)}
      </button>
    );
  };
  return (
    <div className="hmap" role="group" aria-label={tx(UI_TEXT.mapHint, l)}>
      <div className="hm-top">
        {part('file', 'w1')}
        {part('name', 'w1')}
        {part('tools', 'w3')}
        {part('undo', 'w1')}
        {part('view', 'w2')}
        {part('export', 'w1')}
        {part('help', 'w1')}
      </div>
      <div className="hm-mid">
        {part('layers', 'side')}
        {part('stage', 'stage')}
        {part('insp', 'side')}
      </div>
      <div className="hm-bot">
        {part('scenes', 'row')}
        {part('transport', 'row')}
        {part('tracks', 'tracks')}
      </div>
      <p className="hm-hint">{tx(UI_TEXT.mapHint, l)}</p>
    </div>
  );
}

function BlockView({ b, l, topic }: { b: Block; l: Lang; topic: string }) {
  switch (b.k) {
    case 'p': return <p>{rich(tx(b.t, l))}</p>;
    case 'h': return <h3>{rich(tx(b.t, l))}</h3>;
    case 'steps': return <ol className="hsteps">{b.items.map((x, i) => <li key={i}><span className="hn">{i + 1}</span><div>{rich(tx(x, l))}</div></li>)}</ol>;
    case 'list': return <ul className="hlist">{b.items.map((x, i) => <li key={i}>{rich(tx(x, l))}</li>)}</ul>;
    case 'tip': return <div className="hbox tip"><Lightbulb size={16} /><div>{rich(tx(b.t, l))}</div></div>;
    case 'warn': return <div className="hbox warn"><TriangleAlert size={16} /><div>{rich(tx(b.t, l))}</div></div>;
    case 'keys':
      return (
        <table className="hkeys"><tbody>
          {b.rows.map(([k, d], i) => <tr key={i}><td>{k.split(' / ').map((x, j) => <Fragment key={j}>{j > 0 && ' / '}<Keys k={x} /></Fragment>)}</td><td>{rich(tx(d, l))}</td></tr>)}
        </tbody></table>
      );
    case 'tools':
      return (
        <div className="htools">
          {b.rows.map(([Icon, key, name, d], i) => (
            <div key={i} className="htool">
              <span className="hti"><Icon size={18} /></span>
              <div><b>{tx(name, l)}</b>{key && <> <Keys k={key} /></>}<p>{rich(tx(d, l))}</p></div>
            </div>
          ))}
        </div>
      );
    case 'map': return <ScreenMap l={l} topic={topic} />;
    case 'show':
      return <button type="button" className="btn hshow" onClick={() => ed.startTour(stepIndex(b.step), topic)}><Play size={14} /> {tx(b.t, l)}</button>;
  }
}

/** The Help window: topics on the left, the page on the right, Georgian or English. */
export function HelpModal() {
  useVersion();
  const topic = ed.ui.help, l = ed.ui.helpLang;
  const [q, setQ] = useState('');
  const art = useRef<HTMLElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { art.current?.scrollTo(0, 0); }, [topic]);
  useEffect(() => {
    if (!topic) return;
    const prev = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); ed.closeHelp(); }
    };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); prev?.focus?.(); };
  }, [!!topic]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? TOPICS.filter((tp) => topicText(tp, l).includes(s)) : TOPICS;
  }, [q, l]);
  if (!topic) return null;
  const tp = TOPICS.find((x) => x.id === topic) ?? TOPICS[0], i = TOPICS.indexOf(tp);
  const prev = TOPICS[i - 1], next = TOPICS[i + 1];
  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) ed.closeHelp(); }}>
      <div className="mbox help" role="dialog" aria-modal="true" aria-labelledby="h-title" ref={box} tabIndex={-1} lang={l}>
        <header>
          <BookOpen size={18} className="hlogo" />
          <h3 id="h-title">{tx(UI_TEXT.title, l)}</h3>
          <div className="grow" />
          <div className="seg2 sm hlang" role="group" aria-label="Language">
            <button className={l === 'ka' ? 'on' : ''} aria-pressed={l === 'ka'} onClick={() => ed.setHelpLang('ka')}>ქართული</button>
            <button className={l === 'en' ? 'on' : ''} aria-pressed={l === 'en'} onClick={() => ed.setHelpLang('en')}>English</button>
          </div>
          <button className="btn primary" onClick={() => ed.startTour(0, tp.id)}><Play size={14} /> {tx(UI_TEXT.tour, l)}</button>
          <button className="ib" onClick={ed.closeHelp} aria-label={tx(UI_TEXT.close, l)} title={tx(UI_TEXT.close, l) + ' (Esc)'}><X size={16} /></button>
        </header>
        <div className="hbody">
          <nav className="hnav" aria-label="Topics">
            <label className="hsearch"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx(UI_TEXT.search, l)} aria-label={tx(UI_TEXT.search, l)} /></label>
            {shown.map((x) => (
              <button key={x.id} className={x.id === tp.id ? 'on' : ''} aria-current={x.id === tp.id ? 'page' : undefined} onClick={() => ed.openHelp(x.id)}>
                <x.icon size={16} /> {tx(x.title, l)}
              </button>
            ))}
            {!shown.length && <p className="hnone">{tx(UI_TEXT.none, l)}</p>}
          </nav>
          <article className="hart" ref={art}>
            <h2><tp.icon size={22} /> {tx(tp.title, l)}</h2>
            {tp.blocks.map((b, j) => <BlockView key={j} b={b} l={l} topic={tp.id} />)}
            <div className="hpager">
              {prev ? <button className="btn" onClick={() => ed.openHelp(prev.id)}><ArrowLeft size={14} /> {tx(prev.title, l)}</button> : <span />}
              {next && <button className="btn" onClick={() => ed.openHelp(next.id)}>{tx(next.title, l)} <ArrowRight size={14} /></button>}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}

/** Union of the boxes of the elements a tour step points at (null when none shows). */
function rectOf(sel: string[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of sel) {
    const el = document.querySelector(s);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
  }
  return x0 < x1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** The guided tour: the window dimmed but for one part, with a card that says what it is. */
export function Tour() {
  useVersion();
  const T0 = ed.ui.tour, l = ed.ui.helpLang;
  const [r, setR] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [cs, setCs] = useState({ w: 360, h: 200 });
  const step = T0 ? TOUR[Math.min(T0.i, TOUR.length - 1)] : null;
  useLayoutEffect(() => {
    if (!step) return;
    const upd = () => setR(rectOf(step.sel));
    upd();
    // panels open and the layout settles a frame later
    const id = requestAnimationFrame(upd);
    addEventListener('resize', upd);
    return () => { cancelAnimationFrame(id); removeEventListener('resize', upd); };
  }, [step]);
  useLayoutEffect(() => {
    if (card.current) setCs({ w: card.current.offsetWidth, h: card.current.offsetHeight });
  }, [step, l, r]);
  useEffect(() => {
    if (!T0) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); ed.endTour(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (T0.i < TOUR.length - 1) ed.tourGo(T0.i + 1); else ed.endTour(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (T0.i > 0) ed.tourGo(T0.i - 1); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [T0]);
  useEffect(() => { card.current?.querySelector<HTMLButtonElement>('.tnext')?.focus(); }, [step]);
  if (!T0 || !step) return null;
  const i = TOUR.indexOf(step), last = i === TOUR.length - 1, pad = 6, vw = innerWidth, vh = innerHeight, gap = 14;
  const hole = r ? { left: r.x - pad, top: r.y - pad, width: r.w + pad * 2, height: r.h + pad * 2 } : null;
  // the card goes below the part, else above, else beside it, else in the middle; always on screen
  let left = vw / 2 - cs.w / 2, top = vh / 2 - cs.h / 2;
  if (hole) {
    const below = hole.top + hole.height + gap, above = hole.top - gap - cs.h;
    if (below + cs.h < vh - 8) top = below;
    else if (above > 8) top = above;
    else if (hole.left + hole.width + gap + cs.w < vw - 8) { left = hole.left + hole.width + gap; top = hole.top + hole.height / 2 - cs.h / 2; }
    else if (hole.left - gap - cs.w > 8) { left = hole.left - gap - cs.w; top = hole.top + hole.height / 2 - cs.h / 2; }
    if (top === below || top === above) left = hole.left + hole.width / 2 - cs.w / 2;
    else if (left === vw / 2 - cs.w / 2) {
      // a big part (the stage, a panel): the card sits in its lower right corner, off the middle
      left = hole.left + hole.width - cs.w - 16;
      top = hole.top + hole.height - cs.h - 16;
    }
  }
  left = Math.max(8, Math.min(vw - cs.w - 8, left));
  top = Math.max(8, Math.min(vh - cs.h - 8, top));
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" lang={l}>
      {hole ? <div className="thole" style={hole} /> : <div className="tdim" />}
      <div className="tcard" ref={card} style={{ left, top }}>
        <div className="thead">
          <span className="tnum">{i + 1} {tx(UI_TEXT.of, l)} {TOUR.length}</span>
          <div className="seg2 sm">
            <button className={l === 'ka' ? 'on' : ''} onClick={() => ed.setHelpLang('ka')}>ქარ</button>
            <button className={l === 'en' ? 'on' : ''} onClick={() => ed.setHelpLang('en')}>EN</button>
          </div>
          <button className="ib sm" onClick={() => ed.endTour()} aria-label={tx(UI_TEXT.close, l)} title={tx(UI_TEXT.close, l) + ' (Esc)'}><X size={14} /></button>
        </div>
        <h4 id="tour-title">{tx(step.title, l)}</h4>
        <p>{rich(tx(step.text, l))}</p>
        <div className="tdots" aria-hidden="true">{TOUR.map((s, j) => <i key={s.id} className={j === i ? 'on' : ''} onClick={() => ed.tourGo(j)} />)}</div>
        <div className="tact">
          <button className="btn" onClick={() => ed.endTour(true)}><BookOpen size={14} /> {tx(UI_TEXT.toHelp, l)}</button>
          <div className="grow" />
          {i > 0 && <button className="btn" onClick={() => ed.tourGo(i - 1)} aria-label={tx(UI_TEXT.back, l)}><ArrowLeft size={14} /></button>}
          <button className="btn primary tnext" onClick={() => (last ? ed.endTour() : ed.tourGo(i + 1))}>{last ? tx(UI_TEXT.done, l) : tx(UI_TEXT.next, l)} {!last && <ArrowRight size={14} />}</button>
        </div>
      </div>
    </div>
  );
}
