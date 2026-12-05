import { getAsset } from './assets';
import { cropOf, pathD, starPts } from './geometry';
import { filterCss, hasAnim, stateAt } from './props';
import { treeOf } from './scene';
import type { Doc, Layer, LayerState } from './types';
import { clamp, esc, hex2rgb, num } from './util';

/** Drop samples that linear interpolation between their neighbours reproduces within `eps`. */
export function simplify(V: number[][], eps: number[]) {
  const n = V.length;
  if (n <= 2) return [...Array(n).keys()];
  const keep = [0];
  let a = 0;
  for (let i = 2; i < n; i++) {
    let ok = true;
    for (let j = a + 1; j < i && ok; j++) {
      const u = (j - a) / (i - a);
      for (let c = 0; c < V[j].length; c++) {
        if (Math.abs(V[a][c] + (V[i][c] - V[a][c]) * u - V[j][c]) > eps[c]) { ok = false; break; }
      }
    }
    if (!ok) { keep.push(i - 1); a = i - 1; }
  }
  keep.push(n - 1);
  return keep;
}

export function shapeSVG(L: Layer, id = 'ms') {
  const P = L.props, n = (v: number) => num(v, 2);
  const st = P.strokeWidth > 0
    ? ` stroke="${esc(P.stroke)}" stroke-width="${n(P.strokeWidth)}" stroke-linejoin="round" stroke-linecap="round"`
    : '';
  switch (L.type) {
    case 'rect':
      return `<rect x="${n(-P.w / 2)}" y="${n(-P.h / 2)}" width="${n(P.w)}" height="${n(P.h)}" rx="${n(clamp(P.radius || 0, 0, Math.min(P.w, P.h) / 2))}"${st}/>`;
    case 'ellipse':
      return `<ellipse rx="${n(P.w / 2)}" ry="${n(P.h / 2)}"${st}/>`;
    case 'star':
      return `<polygon points="${starPts(P).map((p) => n(p[0]) + ',' + n(p[1])).join(' ')}"${st}/>`;
    case 'text':
      return `<text text-anchor="middle" dominant-baseline="central" font-family="${esc(P.fontFamily)}, system-ui, sans-serif" font-size="${n(P.fontSize)}" font-weight="${esc(P.fontWeight)}"${st}>${esc(P.text)}</text>`;
    case 'path':
      return `<path d="${pathD(P.pts, P.closed, P.smooth)}"${P.closed ? '' : ' fill="none"'}${st}/>`;
    case 'group':
      return '';
    case 'image': {
      const a = getAsset(P.asset), r = n(clamp(P.radius || 0, 0, Math.min(P.w, P.h) / 2));
      const box = `x="${n(-P.w / 2)}" y="${n(-P.h / 2)}" width="${n(P.w)}" height="${n(P.h)}"`;
      const clip = r > 0 ? `<clipPath id="${id}-clip"><rect ${box} rx="${r}"/></clipPath>` : '';
      const flip = P.flipX || P.flipY ? ` transform="scale(${P.flipX ? -1 : 1} ${P.flipY ? -1 : 1})"` : '';
      const cr = cropOf(P), vb = a ? [cr.x * a.w, cr.y * a.h, cr.w * a.w, cr.h * a.h].map(n).join(' ') : '';
      const pic = a
        ? `<g${flip}><svg ${box} viewBox="${vb}" preserveAspectRatio="none"><image href="${esc(a.src)}" width="${a.w}" height="${a.h}"/></svg></g>`
        : `<rect ${box} fill="#80889640"/>`;
      const border = P.strokeWidth > 0 ? `<rect ${box} rx="${r}" fill="none"${st}/>` : '';
      return clip + (r > 0 ? `<g clip-path="url(#${id}-clip)">${pic}</g>` : pic) + border;
    }
  }
}

export interface SvgExport { svg: string; css: string; markup: string }

/** Standalone SVG animated with CSS @keyframes, sampled per frame and simplified. */
export function buildSVG(doc: Doc): SvgExport {
  const W = doc.width, H = doc.height, D = doc.duration, F = Math.max(1, Math.round(D * doc.fps));
  const tf = (s: LayerState, L: Layer) =>
    `translate(${num(s.x)}px, ${num(s.y)}px) rotate(${num(s.rotation)}deg) scale(${num(s.scaleX, 4)}, ${num(s.scaleY, 4)})` +
    (L.props.ax || L.props.ay ? ` translate(${num(-L.props.ax)}px, ${num(-L.props.ay)}px)` : '');
  const EPS = [0.05, 0.05, 0.05, 0.0005, 0.0005, 0.002, 0.6, 0.6, 0.6, 0.02, 0.002, 0.002, 0.002, 0.1];
  const fl = (s: LayerState) => (filterCss(s) === 'none' ? '' : `\n  filter: ${filterCss(s)};`);
  const css: string[] = [], kids = treeOf(doc.layers);
  // groups become nested <g> elements; children are listed bottom first like the canvas draws them
  const emit = (L: Layer, pad: string): string => {
    const id = 'ms-' + L.id.replace(/[^a-z0-9_-]/gi, ''), s0 = stateAt(L, 0), grp = L.type === 'group';
    const fillRule = (s: LayerState) => (grp ? '' : ` fill: ${s.fill};`);
    const rule =
      `#${id} {\n  transform-box: view-box;\n  transform-origin: 0 0;\n  transform: ${tf(s0, L)};\n  opacity: ${num(s0.opacity, 3)};` +
      (grp ? '' : `\n  fill: ${s0.fill};`) + fl(s0);
    if (hasAnim(L)) {
      const S: LayerState[] = [], V: number[][] = [];
      for (let f = 0; f <= F; f++) {
        const s = stateAt(L, (f / F) * D);
        S.push(s);
        V.push([s.x, s.y, s.rotation, s.scaleX, s.scaleY, s.opacity, ...hex2rgb(s.fill), s.blur, s.brightness, s.contrast, s.saturate, s.hue]);
      }
      const keep = simplify(V, EPS), anyFx = S.some((s) => fl(s));
      const fk = (s: LayerState) => (anyFx ? ` filter: ${filterCss(s)};` : '');
      css.push(rule + `\n  animation: ${id}-anim ${num(D, 3)}s linear ${doc.loop ? 'infinite' : '1 both'};\n}`);
      css.push(
        `@keyframes ${id}-anim {\n` +
          keep.map((f) => `  ${num((f / F) * 100, 3)}% { transform: ${tf(S[f], L)}; opacity: ${num(S[f].opacity, 3)};${fillRule(S[f])}${fk(S[f])} }`).join('\n') +
          '\n}',
      );
    } else css.push(rule + '\n}');
    if (!grp) return `${pad}<g id="${id}">${shapeSVG(L, id)}</g>`;
    const inner = (kids.get(L.id) ?? []).filter((c) => c.visible).reverse().map((c) => emit(c, pad + '  '));
    return `${pad}<g id="${id}">${inner.length ? '\n' + inner.join('\n') + '\n' + pad : ''}</g>`;
  };
  const marks = (kids.get(null) ?? []).filter((l) => l.visible).reverse().map((l) => emit(l, '  '));
  const cssText = `/* ${doc.name} · ${D}s · generated by Motion Studio */\n` + css.join('\n');
  const body = `  <rect width="${W}" height="${H}" fill="${doc.background}"/>\n${marks.join('\n')}`;
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`;
  return {
    svg: `${open}\n  <title>${esc(doc.name)}</title>\n  <style>\n${cssText}\n  </style>\n${body}\n</svg>\n`,
    css: cssText,
    markup: `${open}\n${body}\n</svg>\n`,
  };
}
