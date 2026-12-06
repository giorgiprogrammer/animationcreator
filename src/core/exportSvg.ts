import { getAsset } from './assets';
import { bakeDoc } from './symbols';
import { cropOf, pathD, srcToLocal, starPts } from './geometry';
import { filterCss, hasAnim, stateAt } from './props';
import { activeCamera, cameraView, shownChild, treeOf } from './scene';
import type { Doc, Layer, LayerState, Cut } from './types';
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
      return `<path d="${pathD(P.pts, P.closed, P.smooth)}${P.closed ? P.subs.map((s) => ' ' + pathD(s, true, false)).join('') : ''}"${P.closed ? '' : ' fill="none"'}${st}/>`;
    case 'group':
    case 'camera':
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
      // cut-out parts: clipped to each outline, holes masked away
      const d = (c: Cut) => pathD(c.p.map(([u, v]) => srcToLocal(P, u, v)), true, c.s);
      let body = r > 0 ? `<g clip-path="url(#${id}-clip)">${pic}</g>` : pic, defs = clip;
      P.clips.forEach((c, i) => {
        defs += `<clipPath id="${id}-cut${i}"><path d="${d(c)}"/></clipPath>`;
        body = `<g clip-path="url(#${id}-cut${i})">${body}</g>`;
      });
      if (P.holes.length) {
        defs += `<mask id="${id}-holes" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff"/>${P.holes.map((c) => `<path d="${d(c)}" fill="#000"/>`).join('')}</mask>`;
        body = `<g mask="url(#${id}-holes)">${body}</g>`;
      }
      return defs + body + (P.clips.length ? '' : border);
    }
  }
}

export interface SvgExport { svg: string; css: string; markup: string }

/** Standalone SVG animated with CSS @keyframes, sampled per frame and simplified. */
export function buildSVG(scene: Doc): SvgExport {
  // symbol instances become plain groups first: the SVG has no symbols
  const doc = bakeDoc(scene);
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
    let parts = (kids.get(L.id) ?? []).filter((c) => c.visible && c.type !== 'camera');
    const swapKeys = L.props.swapMode ? L.tracks.swap : undefined;
    if (L.props.swapMode && !swapKeys?.length) {
      // a still swap group: only the part it shows
      const s = shownChild(doc, L, 0);
      parts = parts.filter((c) => c.id === s);
    }
    const inner = parts.reverse().map((c) => {
      const m = emit(c, pad + '  ');
      if (!swapKeys?.length) return m;
      // an animated swap group: each part switches its visibility on the swap keys (stepped)
      const vid = `${id}-v-${c.id.replace(/[^a-z0-9_-]/gi, '')}`, vis = (t: number) => (shownChild(doc, L, t) === c.id ? 'visible' : 'hidden');
      const times = [...new Set([0, ...swapKeys.map((k) => clamp(k.t, 0, D))])].sort((a, b) => a - b);
      css.push(`#${vid} {\n  visibility: ${vis(0)};\n  animation: ${vid}-anim ${num(D, 3)}s step-end ${doc.loop ? 'infinite' : '1 both'};\n}`);
      css.push(`@keyframes ${vid}-anim {\n` + [...times.map((t) => `  ${num((t / D) * 100, 3)}% { visibility: ${vis(t)}; }`), `  100% { visibility: ${vis(D)}; }`].join('\n') + '\n}');
      return `${pad}  <g id="${vid}">\n${m}\n${pad}  </g>`;
    });
    return `${pad}<g id="${id}">${inner.length ? '\n' + inner.join('\n') + '\n' + pad : ''}</g>`;
  };
  const cam = activeCamera(doc), pad0 = cam ? '    ' : '  ';
  const marks = (kids.get(null) ?? []).filter((l) => l.visible && l.type !== 'camera').reverse().map((l) => emit(l, pad0));
  let content = marks.join('\n');
  if (cam) {
    // the camera: one group around the whole scene, moved by the inverse of the camera frame
    const mt = (f: number) => cameraView(doc, (f / F) * D);
    const M = Array.from({ length: F + 1 }, (_, f) => mt(f)), mx = (m: readonly number[]) => `matrix(${m.map((v, i) => num(v, i < 4 ? 5 : 2)).join(', ')})`;
    const keep = simplify(M.map((m) => [...m]), [0.0005, 0.0005, 0.0005, 0.0005, 0.05, 0.05]);
    const still = M.every((m) => m.every((v, i) => Math.abs(v - M[0][i]) < 1e-6));
    css.push(`#ms-camera {\n  transform-box: view-box;\n  transform-origin: 0 0;\n  transform: ${mx(M[0])};` +
      (still ? '\n}' : `\n  animation: ms-camera-anim ${num(D, 3)}s linear ${doc.loop ? 'infinite' : '1 both'};\n}`));
    if (!still) css.push(`@keyframes ms-camera-anim {\n` + keep.map((f) => `  ${num((f / F) * 100, 3)}% { transform: ${mx(M[f])}; }`).join('\n') + '\n}');
    content = `  <g id="ms-camera">\n${content}\n  </g>`;
  }
  const cssText = `/* ${doc.name} · ${D}s · generated by Motion Studio */\n` + css.join('\n');
  const body = `  <rect width="${W}" height="${H}" fill="${doc.background}"/>\n${content}`;
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`;
  return {
    svg: `${open}\n  <title>${esc(doc.name)}</title>\n  <style>\n${cssText}\n  </style>\n${body}\n</svg>\n`,
    css: cssText,
    markup: `${open}\n${body}\n</svg>\n`,
  };
}
