import { mkLayer } from './model';
import type { Layer, LayerProps, LayerType, Pt2 } from './types';

/*
 * Ready-made parts: whole characters, bodies to dress up, arms and legs, heads, eyes, mouths, noses, brows,
 * hair, hats and glasses, hands, speech bubbles, effects and scenery, drawn from plain shapes so everything
 * stays editable. A part is a group placed where it is dropped. Eyes and mouths come as swap groups: eyes
 * that blink, a mouth that lip sync can drive. Characters and bodies come rigged: groups with their pivots at
 * the joints (shoulder › elbow, hip › knee, neck).
 *
 * Bodies and characters are put together from the same pieces: a build (kid, adult, slim, chubby, strong),
 * an outfit (top, bottom, shoes) and a head (shape, hair, eyes, nose, extras such as glasses or a hat).
 */

export interface PartStyle {
  skin: string;
  hair: string;
  /** clothes, the iris, a creature's body */
  main: string;
  /** outlines and dark lines */
  line: string;
  /** shapes get an outline */
  outline: boolean;
}

export const PART_STYLE: PartStyle = { skin: '#f5c7a1', hair: '#4a3428', main: '#5b8cff', line: '#2b2230', outline: true };

export type PartCat = 'char' | 'body' | 'limbs' | 'head' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'hair' | 'wear' | 'hands' | 'bubble' | 'fx' | 'scene';
export const PART_CATS: [PartCat, string][] = [
  ['char', 'Characters'], ['body', 'Bodies'], ['limbs', 'Arms & legs'], ['head', 'Heads'], ['eyes', 'Eyes'], ['brows', 'Brows'],
  ['nose', 'Noses'], ['mouth', 'Mouths'], ['hair', 'Hair'], ['wear', 'Hats & glasses'], ['hands', 'Hands'],
  ['bubble', 'Speech'], ['fx', 'Effects'], ['scene', 'Scenery'],
];

/** A part being built: a layer with its children (front first). */
interface N {
  type: LayerType;
  name: string;
  props: Partial<LayerProps>;
  kids?: N[];
  /** swap group: the name of the part it shows */
  show?: string;
}

/** Where a part sits on a face it is put on: down from the face's middle as a share of its height, and the face width it was drawn for. */
export interface FaceFit {
  dy: number;
  fw: number;
}

export interface PartDef {
  id: string;
  name: string;
  cat: PartCat;
  /** what it is for, shown on hover */
  hint?: string;
  build: (s: PartStyle) => N;
  /** a piece that goes behind the face it is put on (the back of long hair, a bun) */
  back?: (s: PartStyle) => N;
  /** the whole part goes behind the face it is put on (animal ears, a big afro) */
  behind?: boolean;
  /** how it sits on a face (else the kind's own way; false: it is not put on faces) */
  fit?: FaceFit | false;
}

/** The face width the head-sized parts (hair, hats, glasses, ears) are drawn for: a head 130 wide, its middle at 0, 0. */
const HEAD_W = 130;
/** How each kind of part sits on a face: eyes a little above the middle, a mouth below… */
export const FACE_FIT: Partial<Record<PartCat, FaceFit>> = {
  eyes: { dy: -0.05, fw: 116 },
  brows: { dy: -0.27, fw: 116 },
  nose: { dy: 0.11, fw: 116 },
  mouth: { dy: 0.28, fw: 116 },
  hair: { dy: 0, fw: HEAD_W },
  wear: { dy: 0, fw: HEAD_W },
};
/** How a part sits on a face, or null when it is not a face part. */
export const fitOf = (def: PartDef): FaceFit | null => (def.fit === false ? null : def.fit ?? FACE_FIT[def.cat] ?? null);

/** Kinds of part that go into the selected group (a head), so they move with it. */
export const INTO_GROUP: PartCat[] = ['eyes', 'mouth', 'nose', 'brows', 'hair', 'wear', 'hands', 'head'];

/* ---------- small helpers ---------- */

/** `hex` lighter (k > 0) or darker (k < 0). */
export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const m = ch.map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return '#' + m.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

const g = (name: string, props: Partial<LayerProps>, kids: N[]): N => ({ type: 'group', name, props, kids });
const swapG = (name: string, props: Partial<LayerProps>, kids: N[], show: string): N => ({ type: 'group', name, props: { ...props, swapMode: true }, kids, show });
const ell = (name: string, x: number, y: number, w: number, h: number, fill: string, more: Partial<LayerProps> = {}): N => ({ type: 'ellipse', name, props: { x, y, w, h, fill, strokeWidth: 0, ...more } });
const rect = (name: string, x: number, y: number, w: number, h: number, radius: number, fill: string, more: Partial<LayerProps> = {}): N => ({ type: 'rect', name, props: { x, y, w, h, radius, fill, strokeWidth: 0, ...more } });
const shape = (name: string, pts: Pt2[], fill: string, more: Partial<LayerProps> = {}): N => ({ type: 'path', name, props: { x: 0, y: 0, pts, closed: true, smooth: true, fill, strokeWidth: 0, ...more } });
const poly = (name: string, pts: Pt2[], fill: string, more: Partial<LayerProps> = {}): N => shape(name, pts, fill, { smooth: false, ...more });
const line = (name: string, pts: Pt2[], stroke: string, width: number, more: Partial<LayerProps> = {}): N => ({ type: 'path', name, props: { x: 0, y: 0, pts, closed: false, smooth: true, fill: stroke, stroke, strokeWidth: width, ...more } });
const text = (name: string, x: number, y: number, t: string, size: number, fill: string, weight = 800): N => ({ type: 'text', name, props: { x, y, text: t, fontSize: size, fontWeight: weight, fill, strokeWidth: 0 } });
const star = (name: string, x: number, y: number, w: number, h: number, points: number, inner: number, fill: string, more: Partial<LayerProps> = {}): N => ({ type: 'star', name, props: { x, y, w, h, points, inner, fill, strokeWidth: 0, ...more } });
/** `n` moved to (x, y), its other settings kept. */
const at = (n: N, x: number, y: number): N => ({ ...n, props: { ...n.props, x, y } });
/** `n` in a group of its own, moved and scaled. */
const place = (name: string, n: N | N[], x: number, y: number, k = 1, more: Partial<LayerProps> = {}): N => g(name, { x, y, scaleX: k, scaleY: k, ...more }, Array.isArray(n) ? n : [n]);
const lw = (s: PartStyle, w = 3) => (s.outline ? w : 0);
/** An outline round the whole of a shape made of overlapping pieces: dark copies, a little bigger, behind. */
function solid(name: string, s: PartStyle, pieces: N[], props: Partial<LayerProps> = {}): N {
  if (!s.outline) return g(name, props, pieces);
  const back = pieces.map((p): N => ({ ...p, name: p.name + ' line', props: { ...p.props, fill: s.line, stroke: s.line, strokeWidth: (p.props.strokeWidth || 0) + 6 } }));
  return g(name, props, [...pieces, g(name + ' outline', {}, back)]);
}
/** A pair, mirrored left and right of the middle (`one` is drawn as the right-hand one, centred on 0). */
const pair = (name: string, dx: number, one: (side: 1 | -1) => N, props: Partial<LayerProps> = {}): N =>
  g(name, props, [at(one(1), dx, one(1).props.y ?? 0), at(one(-1), -dx, one(-1).props.y ?? 0)]);
/** A ring drawn as a line (a lens frame): `n` 2 is an ellipse, higher a rounded square. */
function ring(name: string, x: number, y: number, w: number, h: number, stroke: string, width: number, n = 2): N {
  const pts: Pt2[] = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2, c = Math.cos(a), si = Math.sin(a);
    pts.push([x + Math.sign(c) * Math.abs(c) ** (2 / n) * (w / 2), y + Math.sign(si) * Math.abs(si) ** (2 / n) * (h / 2)]);
  }
  return line(name, pts, stroke, width, { smooth: false });
}
/** Points round an ellipse (for outlines with holes). */
function oval(x: number, y: number, w: number, h: number, n = 20, rev = false): Pt2[] {
  const pts: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((rev ? -i : i) / n) * Math.PI * 2;
    pts.push([x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * h) / 2]);
  }
  return pts;
}
const O = (s: PartStyle, w = 3) => ({ stroke: s.line, strokeWidth: lw(s, w) });
const sideName = (side: 1 | -1, what: string) => (side > 0 ? 'Right ' : 'Left ') + what;

/* ---------- eyes ---------- */

const PUPIL = '#15121a';
function roundEye(s: PartStyle, W = 34, H = 40, shine2 = false): (side: 1 | -1) => N {
  return () => g('Eye', {}, [
    ell('Shine', -W * 0.12, -H * 0.16, W * 0.24, W * 0.24, '#ffffff'),
    ...(shine2 ? [ell('Shine 2', W * 0.14, H * 0.14, W * 0.11, W * 0.11, '#ffffff')] : []),
    ell('Pupil', 0, H * 0.08, W * 0.32, H * 0.34, PUPIL),
    ell('Iris', 0, H * 0.08, W * 0.64, H * 0.66, s.main),
    ell('White', 0, 0, W, H, '#ffffff', O(s)),
  ]);
}
const lashes = (s: PartStyle, W: number, H: number, side: 1 | -1, y0 = 0): N[] => [
  line('Lash', [[W * 0.3 * side, y0 - H * 0.4], [W * 0.56 * side, y0 - H * 0.62]], s.line, 3.5),
  line('Lash 2', [[W * 0.44 * side, y0 - H * 0.22], [W * 0.72 * side, y0 - H * 0.36]], s.line, 3.5),
];
const halfEye = (s: PartStyle, W: number, H: number, lash = false) => (side: 1 | -1) => g('Eye', {}, [
  ...(lash ? lashes(s, W, H * 0.5, side, H * 0.1) : []),
  line('Lid', [[-W / 2, 0], [0, -2], [W / 2, 0]], s.line, 4),
  ell('Pupil', 0, H * 0.18, W * 0.5, H * 0.32, PUPIL),
  ell('White', 0, H * 0.18, W, H * 0.5, '#ffffff', O(s)),
]);
const shutEye = (s: PartStyle, W: number, lash = false) => (side: 1 | -1) => (lash
  ? g('Eye', {}, [line('Lash', [[W * 0.42 * side, W * 0.08], [W * 0.66 * side, -W * 0.06]], s.line, 3.5), line('Lid', [[-W / 2, 0], [0, W * 0.22], [W / 2, 0]], s.line, 4)])
  : line('Eye', [[-W / 2, 0], [0, W * 0.22], [W / 2, 0]], s.line, 4));

export type EyeKind = 'round' | 'big' | 'dot' | 'small' | 'lash' | 'bean' | 'anime' | 'robot';
const EYE_SIZE: Record<EyeKind, [number, number, number]> = {
  round: [34, 40, 28], big: [44, 54, 34], dot: [14, 18, 24], small: [26, 30, 25], lash: [32, 38, 28], bean: [16, 26, 26], anime: [38, 50, 30], robot: [30, 22, 28],
};

/** A pair of eyes that can blink: a swap group (Open, Half, Closed); key its part to blink. */
function blinkEyes(s: PartStyle, kind: EyeKind): N {
  const [W, H, dx] = EYE_SIZE[kind];
  let open: N;
  if (kind === 'dot' || kind === 'bean') open = pair('Open', dx, () => g('Eye', {}, [ell('Shine', -W * 0.15, -H * 0.22, W * 0.36, W * 0.36, '#ffffff'), ell('Dot', 0, 0, W, H, PUPIL)]));
  else if (kind === 'lash') open = pair('Open', dx, (side) => g('Eye', {}, [...lashes(s, W, H, side), ...roundEye(s, W, H)(side).kids!]));
  else if (kind === 'anime') {
    open = pair('Open', dx, (side) => g('Eye', {}, [
      line('Lid', [[-W * 0.55 * side, -H * 0.38], [0, -H * 0.52], [W * 0.62 * side, -H * 0.3]], s.line, 6),
      ell('Shine', -W * 0.14, -H * 0.18, W * 0.3, W * 0.3, '#ffffff'),
      ell('Shine 2', W * 0.16, H * 0.2, W * 0.12, W * 0.12, '#ffffff'),
      ell('Pupil', 0, H * 0.06, W * 0.36, H * 0.4, PUPIL),
      ell('Iris', 0, H * 0.06, W * 0.8, H * 0.82, s.main),
      ell('Iris dark', 0, -H * 0.1, W * 0.8, H * 0.5, shade(s.main, -0.35)),
      ell('White', 0, 0, W, H, '#ffffff'),
    ]));
  } else if (kind === 'robot') open = pair('Open', dx, () => g('Eye', {}, [rect('Glint', -W * 0.2, -H * 0.18, W * 0.22, H * 0.22, 2, '#ffffff'), rect('Light', 0, 0, W, H, 6, '#5ff2ff', O(s))]));
  else open = pair('Open', dx, roundEye(s, W, H, kind === 'big'));
  const lash = kind === 'lash' || kind === 'anime';
  const half = kind === 'robot' ? pair('Half', dx, () => rect('Light', 0, H * 0.2, W, H * 0.4, 4, '#5ff2ff', O(s))) : pair('Half', dx, halfEye(s, W, H, lash));
  const closed = kind === 'robot' ? pair('Closed', dx, () => rect('Light', 0, H * 0.3, W, 5, 2, s.line)) : pair('Closed', dx, shutEye(s, W, lash));
  return swapG('Eyes', {}, [open, half, closed], 'Open');
}

/* ---------- mouths ---------- */

const DARK_MOUTH = '#6e2232', TONGUE = '#ee7b8c';
const openMouth = (s: PartStyle, w: number, h: number, teeth = true): N => g('Open', {}, [
  ...(teeth ? [rect('Teeth', 0, -h * 0.32, w * 0.6, h * 0.22, 3, '#ffffff')] : []),
  ell('Tongue', 0, h * 0.25, w * 0.5, h * 0.4, TONGUE),
  shape('Mouth', [[-w / 2, -h * 0.4], [0, -h * 0.45], [w / 2, -h * 0.4], [w * 0.3, h * 0.3], [0, h / 2], [-w * 0.3, h * 0.3]], DARK_MOUTH, O(s)),
]);
const smileLine = (s: PartStyle, w: number, name = 'Smile') => line(name, [[-w / 2, -w * 0.1], [0, w * 0.18], [w / 2, -w * 0.1]], s.line, 4);

/** A mouth for lip sync: Closed, Oh, Open (and Smile to rest on). The lip sync button picks these by name. */
function talkMouth(s: PartStyle): N {
  return swapG('Mouth', {}, [
    smileLine(s, 40),
    line('Closed', [[-16, 0], [0, 3], [16, 0]], s.line, 4),
    g('Oh', {}, [ell('Tongue', 0, 6, 10, 7, TONGUE), ell('Mouth', 0, 0, 20, 24, DARK_MOUTH, O(s))]),
    openMouth(s, 40, 30),
  ], 'Smile');
}
/** Red lips that talk: Smile, Closed, Oh, Open. */
function lipsMouth(s: PartStyle, red = '#d8435a'): N {
  const lips = (name: string, h: number): N => g(name, {}, [
    ...(h > 6 ? [rect('Teeth', 0, -h * 0.25, 22, h * 0.25, 3, '#ffffff'), ell('Inside', 0, 0, 30, h, DARK_MOUTH)] : []),
    shape('Lips', [[-20, 0], [-8, -6 - h / 2], [0, -3 - h / 2], [8, -6 - h / 2], [20, 0], [8, 6 + h / 2], [-8, 6 + h / 2]], red, { ...O(s, 2), subs: h > 6 ? [oval(0, 0, 28, h, 16, true)] : [] }),
  ]);
  return swapG('Mouth', {}, [
    g('Smile', {}, [line('Line', [[-18, -2], [0, 3], [18, -2]], shade(red, -0.45), 2.5), shape('Lips', [[-22, -4], [-8, -8], [0, -5], [8, -8], [22, -4], [8, 8], [-8, 8]], red, O(s, 2))]),
    lips('Closed', 2), lips('Oh', 14), lips('Open', 20),
  ], 'Smile');
}

/* ---------- noses ---------- */

type NoseKind = 'dot' | 'button' | 'round' | 'long' | 'pointy' | 'none';
function nose(s: PartStyle, kind: NoseKind): N | null {
  const dark = shade(s.skin, -0.25);
  switch (kind) {
    case 'dot': return ell('Nose', 0, 0, 12, 9, dark);
    case 'button': return g('Nose', {}, [ell('Nostril R', 5, 2, 4, 3, shade(s.skin, -0.45)), ell('Nostril L', -5, 2, 4, 3, shade(s.skin, -0.45)), line('Tip', [[-9, 0], [0, 7], [9, 0]], shade(s.skin, -0.3), 2.5)]);
    case 'round': return g('Nose', {}, [ell('Shine', -4, -4, 6, 5, '#ffffff', { opacity: 0.6 }), ell('Nose', 0, 0, 24, 20, shade(s.skin, -0.12), O(s))]);
    case 'long': return ell('Nose', 0, 0, 18, 34, shade(s.skin, -0.1), O(s));
    case 'pointy': return line('Nose', [[0, -12], [-8, 8], [2, 8]], shade(s.skin, -0.4), 3, { smooth: false });
    default: return null;
  }
}

/* ---------- heads ---------- */

type HeadShape = 'round' | 'oval' | 'square' | 'wide' | 'robot';
/** Face shapes: width, height and the shape (centred on 0, 0). */
const FACES: Record<HeadShape, { w: number; h: number; make: (fill: string, s: PartStyle) => N }> = {
  round: { w: 116, h: 120, make: (f, s) => ell('Face', 0, 0, 116, 120, f, O(s)) },
  oval: { w: 104, h: 130, make: (f, s) => ell('Face', 0, 0, 104, 130, f, O(s)) },
  square: { w: 116, h: 120, make: (f, s) => rect('Face', 0, 0, 116, 120, 38, f, O(s)) },
  wide: { w: 130, h: 112, make: (f, s) => shape('Face', [[0, -56], [50, -48], [65, -6], [56, 34], [26, 56], [-26, 56], [-56, 34], [-65, -6], [-50, -48]], f, O(s)) },
  robot: { w: 118, h: 108, make: (f, s) => rect('Face', 0, 0, 118, 108, 16, f, O(s)) },
};

type HairKey = 'short' | 'spiky' | 'bob' | 'curly' | 'pony' | 'tuft' | 'long' | 'side' | 'pigtails' | 'bun' | 'mohawk' | 'afro' | 'bald' | 'buzz' | 'wavy' | 'fringe';
interface Hair { front?: N; back?: N }

/** Hair styles, drawn for a head 130 wide with its middle at 0, 0 (the top of the head at about -68). */
const HAIR: Record<HairKey, (s: PartStyle) => Hair> = {
  short: (s) => ({ front: shape('Hair', [[-66, 6], [-60, -40], [-24, -68], [24, -70], [60, -44], [68, 6], [52, -18], [20, -30], [-16, -24], [-46, -14]], s.hair, O(s)) }),
  spiky: (s) => ({ front: poly('Hair', [[-66, 4], [-70, -40], [-50, -40], [-48, -84], [-22, -58], [-4, -96], [12, -60], [40, -88], [42, -50], [70, -50], [66, 4], [40, -24], [0, -30], [-40, -22]], s.hair, O(s)) }),
  bob: (s) => ({ front: shape('Hair', [[-74, 60], [-78, -20], [-52, -66], [0, -80], [52, -66], [78, -20], [74, 60], [52, 56], [56, -10], [30, -36], [-24, -28], [-54, -6], [-52, 56]], s.hair, O(s)) }),
  curly: (s) => ({ front: solid('Hair', s, [[-54, -10], [-44, -46], [-14, -66], [20, -66], [48, -44], [58, -8], [0, -40]].map(([x, y], i) => ell('Curl ' + (i + 1), x, y, i === 6 ? 90 : 46, i === 6 ? 50 : 44, s.hair))) }),
  pony: (s) => ({ front: g('Hair', {}, [shape('Hair', [[-66, 4], [-58, -44], [-20, -70], [26, -70], [62, -42], [68, 4], [46, -24], [0, -36], [-44, -22]], s.hair, O(s)), ell('Tie', 66, -40, 14, 14, s.main, O(s)), shape('Tail', [[64, -50], [104, -30], [112, 30], [92, 60], [86, 10], [70, -24]], s.hair, O(s))]) }),
  tuft: (s) => ({ front: g('Hair', {}, [line('Strand', [[0, -60], [-6, -84], [8, -98]], s.hair, 5), line('Strand 2', [[4, -60], [14, -82], [30, -86]], s.hair, 5), line('Strand 3', [[-4, -60], [-20, -76], [-30, -72]], s.hair, 5)]) }),
  fringe: (s) => ({ front: shape('Bangs', [[-66, 10], [-62, -40], [-26, -70], [26, -70], [62, -40], [66, 10], [56, -22], [36, -34], [18, -24], [0, -36], [-18, -24], [-36, -34], [-56, -22]], s.hair, O(s)) }),
  long: (s) => ({
    front: shape('Bangs', [[-66, 10], [-62, -40], [-26, -70], [26, -70], [62, -40], [66, 10], [56, -22], [36, -34], [18, -24], [0, -36], [-18, -24], [-36, -34], [-56, -22]], s.hair, O(s)),
    back: shape('Hair back', [[-70, -40], [-40, -80], [40, -80], [70, -40], [80, 60], [72, 130], [30, 112], [0, 128], [-30, 112], [-72, 130], [-80, 60]], s.hair, O(s)),
  }),
  wavy: (s) => ({
    front: shape('Hair', [[-68, 30], [-64, -40], [-26, -72], [30, -72], [64, -40], [70, 10], [54, -24], [10, -40], [-30, -30], [-52, -6]], s.hair, O(s)),
    back: shape('Hair back', [[-72, -30], [-30, -84], [30, -84], [72, -30], [86, 20], [74, 56], [90, 96], [64, 120], [40, 100], [-40, 100], [-64, 120], [-90, 96], [-74, 56], [-86, 20]], s.hair, O(s)),
  }),
  side: (s) => ({ front: shape('Hair', [[-66, 6], [-64, -36], [-40, -66], [6, -76], [50, -64], [68, -34], [68, 4], [60, -18], [44, -36], [10, -44], [-20, -36], [-44, -28], [-56, -10]], s.hair, O(s)) }),
  pigtails: (s) => ({
    front: g('Hair', {}, [
      ell('Tie R', 66, -26, 14, 14, s.main, O(s)), ell('Tie L', -66, -26, 14, 14, s.main, O(s)),
      shape('Bangs', [[-66, 4], [-60, -42], [-24, -70], [24, -70], [60, -42], [66, 4], [54, -24], [24, -34], [0, -26], [-24, -34], [-54, -24]], s.hair, O(s)),
    ]),
    back: g('Tails', {}, [
      shape('Tail R', [[66, -34], [96, -24], [106, 20], [94, 56], [80, 30], [70, -10]], s.hair, O(s)),
      shape('Tail L', [[-66, -34], [-96, -24], [-106, 20], [-94, 56], [-80, 30], [-70, -10]], s.hair, O(s)),
    ]),
  }),
  bun: (s) => ({
    front: shape('Hair', [[-66, 0], [-60, -42], [-24, -70], [24, -70], [60, -42], [66, 0], [52, -26], [20, -40], [0, -34], [-20, -40], [-52, -26]], s.hair, O(s)),
    back: g('Bun', {}, [ell('Bun', 0, -84, 58, 50, s.hair, O(s))]),
  }),
  mohawk: (s) => ({ front: poly('Hair', [[-14, -60], [-22, -86], [-8, -80], [-10, -108], [4, -94], [8, -118], [16, -92], [26, -102], [20, -70], [14, -60]], s.hair, O(s)) }),
  afro: (s) => ({
    front: solid('Hair', s, [[-50, -40], [-20, -58], [16, -58], [48, -40]].map(([x, y], i) => ell('Curl ' + (i + 1), x, y, 46, 40, s.hair))),
    back: solid('Afro', s, [ell('Afro', 0, -26, 190, 170, s.hair)]),
  }),
  bald: (s) => ({ front: g('Hair', {}, [shape('Side R', [[56, -34], [70, -20], [72, 10], [62, 18], [58, -8]], s.hair, O(s)), shape('Side L', [[-56, -34], [-70, -20], [-72, 10], [-62, 18], [-58, -8]], s.hair, O(s))]) }),
  buzz: (s) => ({ front: shape('Hair', [[-64, -8], [-58, -42], [-26, -66], [26, -66], [58, -42], [64, -8], [50, -30], [0, -44], [-50, -30]], shade(s.hair, 0.2), { opacity: 0.85 }) }),
};

/* ---------- hats, glasses and beards (drawn for a head 130 wide, its middle at 0, 0) ---------- */

const GOLD = '#ffd23f';
const WEAR = {
  cap: (s: PartStyle) => solid('Cap', s, [ell('Brim', 0, -30, 150, 26, shade(s.main, -0.25)), ell('Button', 0, -88, 14, 8, shade(s.main, -0.2)), shape('Crown', [[-68, -28], [-62, -64], [-30, -88], [30, -88], [62, -64], [68, -28]], s.main)]),
  beanie: (s: PartStyle) => solid('Beanie', s, [rect('Band', 0, -28, 142, 26, 12, shade(s.main, -0.2)), ell('Pompom', 0, -96, 28, 26, '#ffffff'), shape('Hat', [[-66, -24], [-62, -62], [-30, -92], [30, -92], [62, -62], [66, -24]], s.main)]),
  tophat: (s: PartStyle) => solid('Top hat', s, [rect('Band', 0, -80, 86, 16, 0, s.main), rect('Brim', 0, -66, 150, 14, 7, '#2b2b33'), rect('Crown', 0, -116, 84, 92, 6, '#2b2b33')]),
  crown: (s: PartStyle) => g('Crown', {}, [ell('Gem', 0, -82, 14, 14, '#e8343e', O(s, 2)), ell('Gem R', 28, -78, 9, 9, '#4aa3ff', O(s, 2)), ell('Gem L', -28, -78, 9, 9, '#4aa3ff', O(s, 2)), poly('Crown', [[-46, -62], [-52, -116], [-26, -90], [0, -126], [26, -90], [52, -116], [46, -62]], GOLD, O(s))]),
  party: (s: PartStyle) => g('Party hat', {}, [ell('Pompom', 0, -150, 22, 22, GOLD, O(s)), ell('Dot', -10, -96, 10, 10, '#ffffff'), ell('Dot 2', 12, -76, 10, 10, '#ffffff'), ell('Dot 3', 4, -122, 8, 8, '#ffffff'), poly('Hat', [[-40, -58], [0, -150], [40, -58]], s.main, O(s))]),
  wizard: (s: PartStyle) => g('Wizard hat', {}, [star('Star', -6, -100, 20, 20, 5, 0.45, GOLD), star('Star 2', 18, -76, 12, 12, 5, 0.45, GOLD), solid('Hat', s, [ell('Brim', 0, -60, 170, 28, shade(s.main, -0.3)), shape('Cone', [[-52, -60], [-26, -110], [10, -150], [54, -166], [26, -132], [52, -60]], shade(s.main, -0.3))])]),
  cowboy: (s: PartStyle) => solid('Cowboy hat', s, [rect('Band', 0, -64, 96, 12, 2, '#5a3a22'), shape('Brim', [[-104, -66], [-74, -52], [0, -48], [74, -52], [104, -66], [86, -40], [0, -32], [-86, -40]], '#b07a45'), shape('Crown', [[-50, -56], [-46, -102], [-18, -112], [0, -100], [18, -112], [46, -102], [50, -56]], '#b07a45')]),
  bow: (s: PartStyle) => g('Bow', { x: 44, y: -60, rotation: 18 }, [ell('Knot', 0, 0, 14, 16, shade(s.main, -0.2), O(s)), shape('Wing R', [[0, 0], [30, -18], [34, 0], [30, 18]], s.main, O(s)), shape('Wing L', [[0, 0], [-30, -18], [-34, 0], [-30, 18]], s.main, O(s))]),
  headband: (s: PartStyle) => g('Headband', {}, [line('Band', [[-64, -22], [-44, -56], [0, -70], [44, -56], [64, -22]], s.main, 12)]),
  glasses: (s: PartStyle) => g('Glasses', {}, [line('Bridge', [[-10, -8], [0, -12], [10, -8]], s.line, 4), line('Arm R', [[46, -10], [64, -12]], s.line, 4), line('Arm L', [[-46, -10], [-64, -12]], s.line, 4), ring('Frame R', 28, -7, 36, 36, s.line, 4), ring('Frame L', -28, -7, 36, 36, s.line, 4)]),
  square: (s: PartStyle) => g('Glasses', {}, [line('Bridge', [[-10, -9], [10, -9]], s.line, 5), line('Arm R', [[48, -10], [64, -12]], s.line, 5), line('Arm L', [[-48, -10], [-64, -12]], s.line, 5), ring('Frame R', 29, -6, 40, 30, s.line, 5, 6), ring('Frame L', -29, -6, 40, 30, s.line, 5, 6)]),
  shades: (s: PartStyle) => g('Sunglasses', {}, [ell('Shine R', 20, -12, 10, 6, '#ffffff', { opacity: 0.6 }), ell('Shine L', -36, -12, 10, 6, '#ffffff', { opacity: 0.6 }), line('Bridge', [[-12, -10], [12, -10]], s.line, 5), line('Arms', [[-64, -12], [64, -12]], s.line, 4), shape('Lens R', [[12, -14], [48, -16], [46, 4], [28, 10], [14, 2]], '#1d1d26', O(s)), shape('Lens L', [[-12, -14], [-48, -16], [-46, 4], [-28, 10], [-14, 2]], '#1d1d26', O(s))]),
  patch: (s: PartStyle) => g('Eye patch', {}, [ell('Patch', -28, -6, 36, 32, '#1d1d26', O(s, 2)), line('Strap', [[-64, -30], [-28, -16], [20, -40], [64, -44]], '#1d1d26', 4)]),
  mask: (s: PartStyle) => g('Mask', {}, [shape('Mask', [[-70, -14], [-58, -28], [-30, -26], [0, -18], [30, -26], [58, -28], [70, -14], [60, 8], [30, 14], [0, 4], [-30, 14], [-60, 8]], s.main, { ...O(s), smooth: false, subs: [oval(28, -7, 26, 18, 16, true), oval(-28, -7, 26, 18, 16, true)] })]),
  bowtie: (s: PartStyle) => g('Bow tie', {}, [ell('Knot', 0, 0, 14, 14, shade(s.main, -0.2), O(s)), shape('Wing R', [[0, 0], [28, -16], [32, 0], [28, 16]], s.main, O(s)), shape('Wing L', [[0, 0], [-28, -16], [-32, 0], [-28, 16]], s.main, O(s))]),
  tie: (s: PartStyle) => g('Tie', {}, [poly('Knot', [[-9, -8], [9, -8], [6, 8], [-6, 8]], shade(s.main, -0.2), O(s)), poly('Tie', [[-6, 6], [6, 6], [12, 60], [0, 74], [-12, 60]], s.main, O(s))]),
  scarf: (s: PartStyle) => g('Scarf', {}, [rect('End', 26, 30, 22, 54, 6, s.main, { rotation: -8, ...O(s) }), rect('Stripe', 0, 0, 130, 8, 4, '#ffffff', { opacity: 0.7 }), rect('Wrap', 0, 0, 132, 30, 15, s.main, O(s))]),
  necklace: () => g('Necklace', {}, [ell('Pendant', 0, 22, 14, 18, '#e8343e'), line('Chain', [[-40, -10], [-20, 12], [0, 18], [20, 12], [40, -10]], GOLD, 4)]),
};
const BEARD = {
  moustache: (s: PartStyle) => shape('Moustache', [[0, 20], [14, 15], [30, 18], [42, 30], [30, 31], [14, 28], [0, 30], [-14, 28], [-30, 31], [-42, 30], [-30, 18], [-14, 15]], s.hair, O(s, 2)),
  curly: (s: PartStyle) => g('Moustache', {}, [line('Moustache', [[-44, 14], [-46, 24], [-30, 30], [0, 22], [30, 30], [46, 24], [44, 14]], s.hair, 8)]),
  beard: (s: PartStyle) => shape('Beard', [[-64, -6], [-60, 40], [-36, 80], [0, 92], [36, 80], [60, 40], [64, -6], [52, 8], [42, 40], [20, 56], [0, 60], [-20, 56], [-42, 40], [-52, 8]], s.hair, O(s)),
  goatee: (s: PartStyle) => shape('Goatee', [[-14, 58], [0, 56], [14, 58], [8, 80], [0, 86], [-8, 80]], s.hair, O(s, 2)),
  stubble: (s: PartStyle) => shape('Stubble', [[-58, 10], [-48, 46], [-20, 66], [20, 66], [48, 46], [58, 10], [40, 30], [0, 40], [-40, 30]], s.hair, { opacity: 0.25 }),
};

interface HeadOpts {
  shape?: HeadShape;
  hair?: HairKey | null;
  eyes?: EyeKind | null;
  nose?: NoseKind;
  /** brows in this colour (default: none) */
  brows?: string;
  cheeks?: boolean;
  /** red lips that talk, in place of the plain mouth */
  lips?: string;
  /** no face at all: a blank head to put eyes, a mouth and hair on */
  blank?: boolean;
  /** on top of the hair (hats), head-sized */
  hat?: (s: PartStyle) => N;
  /** over the face (glasses, a moustache, a beard), head-sized */
  extras?: ((s: PartStyle) => N)[];
  ears?: boolean;
}

/**
 * A head: its group's pivot is at the bottom of the neck (`y` there in the body), so it nods and turns there.
 * Inside, the face's middle is at 0, 0.
 */
function head(s: PartStyle, o: HeadOpts, y = 0, k = 1): N {
  const F = FACES[o.shape ?? 'round'], hk = F.w / HEAD_W, hair = o.hair ? HAIR[o.hair](s) : {};
  const hs = (n: N, name: string) => place(name, n, 0, 0, hk);
  const brow = (c: string) => pair('Brows', 28, () => line('Brow', [[-13, 2], [0, -3], [13, 1]], c, 5));
  const parts: N[] = o.blank ? [] : [
    ...(o.brows ? [at(brow(o.brows), 0, -32)] : []),
    ...(o.eyes ? [at(blinkEyes(s, o.eyes), 0, -6)] : []),
    ...((() => { const n = nose(s, o.nose ?? 'dot'); return n ? [at(n, 0, 13)] : []; })()),
    at(o.lips ? lipsMouth(s, o.lips) : talkMouth(s), 0, 33),
    ...(o.cheeks ? [ell('Cheek R', 38, 16, 18, 10, '#ff8a9a', { opacity: 0.45 }), ell('Cheek L', -38, 16, 18, 10, '#ff8a9a', { opacity: 0.45 })] : []),
  ];
  const ears = o.ears === false ? [] : o.shape === 'robot'
    ? [rect('Ear R', F.w / 2 + 4, 0, 14, 34, 4, shade(s.skin, -0.2), O(s)), rect('Ear L', -F.w / 2 - 4, 0, 14, 34, 4, shade(s.skin, -0.2), O(s))]
    : [ell('Ear R', F.w / 2 - 2, 2, 22, 30, s.skin, O(s)), ell('Ear L', -F.w / 2 + 2, 2, 22, 30, s.skin, O(s))];
  const neckH = 30, pivot = F.h / 2 + neckH - 12;
  return g('Head', { x: 0, y, ay: pivot, scaleX: k, scaleY: k }, [
    ...(o.hat ? [hs(o.hat(s), 'Hat')] : []),
    ...(hair.front ? [hs(hair.front, 'Hair')] : []),
    ...(o.extras ?? []).map((e) => hs(e(s), 'Extra')),
    ...(parts.length ? [g('Face parts', {}, parts)] : []),
    F.make(s.skin, s),
    ...ears,
    rect('Neck', 0, F.h / 2 + neckH / 2 - 16, 28, neckH + 8, 8, shade(s.skin, -0.1), O(s)),
    ...(hair.back ? [hs(hair.back, 'Hair back')] : []),
  ]);
}

/* ---------- bodies: a build, an outfit, a head ---------- */

type Build = 'kid' | 'adult' | 'slim' | 'chubby' | 'strong';
interface Dims {
  /** torso width, height, corner */
  tw: number; th: number; r: number;
  /** upper arm, forearm, arm width */
  ua: number; la: number; aw: number;
  /** how far the shoulders sit in from the torso's sides, and down from its top */
  inset: number; drop: number;
  /** hips apart, thigh, shin, leg width */
  hipX: number; thigh: number; shin: number; lw: number;
  /** head size */
  head: number;
}
const BUILDS: Record<Build, Dims> = {
  kid: { tw: 100, th: 118, r: 30, ua: 56, la: 50, aw: 22, inset: 8, drop: 14, hipX: 22, thigh: 46, shin: 44, lw: 28, head: 1 },
  adult: { tw: 112, th: 166, r: 30, ua: 80, la: 72, aw: 24, inset: 8, drop: 16, hipX: 27, thigh: 78, shin: 74, lw: 30, head: 0.84 },
  slim: { tw: 92, th: 158, r: 28, ua: 78, la: 70, aw: 20, inset: 6, drop: 14, hipX: 22, thigh: 80, shin: 76, lw: 25, head: 0.82 },
  chubby: { tw: 156, th: 160, r: 72, ua: 68, la: 60, aw: 28, inset: 20, drop: 40, hipX: 34, thigh: 54, shin: 50, lw: 36, head: 0.9 },
  strong: { tw: 166, th: 160, r: 36, ua: 80, la: 72, aw: 36, inset: 12, drop: 20, hipX: 30, thigh: 70, shin: 66, lw: 38, head: 0.78 },
};

type Top = 'tee' | 'shirt' | 'tank' | 'hoodie' | 'sweater' | 'suit' | 'dress' | 'robot';
type Bottom = 'pants' | 'shorts' | 'skirt' | 'bare';
type Shoe = 'sneaker' | 'shoe' | 'boot' | 'bare' | 'robot';
interface Outfit { top: Top; bottom: Bottom; shoe: Shoe; topC?: string; botC?: string; shoeC?: string }
const SLEEVE: Record<Top, 'bare' | 'short' | 'long'> = { tee: 'short', shirt: 'long', tank: 'bare', hoodie: 'long', sweater: 'long', suit: 'long', dress: 'short', robot: 'bare' };

/** A hand at the end of an arm (a mitten and a thumb). */
const mitt = (s: PartStyle, aw: number, side: 1 | -1, fill = s.skin): N =>
  solid('Hand', s, [ell('Thumb', -side * aw * 0.46, -aw * 0.12, aw * 0.42, aw * 0.68, fill, { rotation: side * 24 }), ell('Palm', 0, aw * 0.06, aw * 1.2, aw * 1.3, fill)]);
const claw = (s: PartStyle, aw: number, side: 1 | -1, fill: string): N => g('Hand', {}, [
  rect('Finger', -aw * 0.32 * side, aw * 0.5, 8, aw * 0.8, 4, fill, { rotation: 14 * side, ...O(s) }),
  rect('Finger 2', aw * 0.32 * side, aw * 0.5, 8, aw * 0.8, 4, fill, { rotation: -14 * side, ...O(s) }),
  ell('Wrist', 0, 0, aw * 1.1, aw * 0.9, shade(fill, -0.2), O(s)),
]);

/** An arm hung at the shoulder: upper arm › forearm (its pivot at the elbow) › hand. */
function arm(s: PartStyle, D: Dims, side: 1 | -1, sleeve: 'bare' | 'short' | 'long', cloth: string, x: number, y: number, more: { cuff?: string; robot?: boolean } = {}): N {
  const o = O(s), { ua, la, aw } = D, fw = aw - 2;
  const skin = s.skin, long = sleeve === 'long';
  return g(sideName(side, 'arm'), { x: x * side, y }, [
    g(side > 0 ? 'Forearm R' : 'Forearm L', { x: 0, y: ua - aw * 0.45 }, [
      at(more.robot ? claw(s, aw, side, skin) : mitt(s, aw, side), 0, la),
      ...(more.cuff ? [rect('Cuff', 0, la - aw * 0.55, fw + 2, 9, 3, more.cuff, o)] : []),
      ...(more.robot ? [ell('Elbow', 0, 0, aw * 0.9, aw * 0.9, shade(skin, -0.25), o)] : []),
      rect('Forearm', 0, 0, fw, la, fw / 2, long ? cloth : skin, { ay: -la / 2, ...o }),
    ]),
    ...(sleeve === 'short' ? [rect('Sleeve', 0, -3, aw + 6, ua * 0.5, (aw + 6) / 2, cloth, { ay: -ua * 0.25, ...o })] : []),
    ...(more.robot ? [ell('Shoulder', 0, 0, aw * 1.1, aw * 1.1, shade(skin, -0.25), o)] : []),
    rect('Upper arm', 0, 0, aw, ua, aw / 2, long ? cloth : skin, { ay: -ua / 2, ...o }),
  ]);
}

/** A foot, its ankle at 0, 0. */
function foot(s: PartStyle, D: Dims, side: 1 | -1, kind: Shoe, c?: string): N {
  const w = D.lw, sx = 6 * side;
  switch (kind) {
    case 'sneaker': return solid('Shoe', s, [line('Laces', [[sx - w * 0.25, -2], [sx + w * 0.2, -4]], '#ffffff', 3), rect('Sole', sx + 2 * side, w * 0.32, w * 1.75, w * 0.32, 4, '#ffffff'), ell('Shoe', sx, 0, w * 1.6, w * 0.9, c ?? '#e8434f')]);
    case 'boot': return solid('Boot', s, [ell('Toe', sx + 2 * side, w * 0.2, w * 1.6, w * 0.8, c ?? '#7a4a2a'), rect('Shaft', 0, -w * 0.3, w + 4, w * 1.1, 6, c ?? '#7a4a2a')]);
    case 'robot': return solid('Foot', s, [rect('Foot', sx, w * 0.1, w * 1.7, w * 0.7, 6, c ?? '#6b7480')]);
    case 'bare': return ell('Foot', sx, w * 0.1, w * 1.3, w * 0.6, s.skin, O(s));
    default: return ell('Shoe', sx, w * 0.12, w * 1.6, w * 0.72, c ?? '#2a2a33', O(s));
  }
}

/** A leg hung at the hip: thigh › shin (its pivot at the knee) › foot. */
function leg(s: PartStyle, D: Dims, side: 1 | -1, bottom: Bottom, cloth: string, shoe: Shoe, y: number, shoeC?: string): N {
  const o = O(s), { thigh, shin, lw: w } = D, long = bottom === 'pants';
  const sock = (bottom === 'shorts' || bottom === 'skirt') && shoe === 'sneaker';
  return g(sideName(side, 'leg'), { x: D.hipX * side, y }, [
    g(side > 0 ? 'Shin R' : 'Shin L', { x: 0, y: thigh - w * 0.4 }, [
      at(foot(s, D, side, shoe, shoeC), 0, shin),
      ...(sock ? [rect('Sock', 0, shin - w * 0.4, w - 1, w * 0.55, 5, '#ffffff', o)] : []),
      ...(shoe === 'robot' ? [ell('Knee', 0, 0, w * 0.9, w * 0.9, shade(cloth, -0.25), o)] : []),
      rect('Shin', 0, 0, w - 2, shin, (w - 2) / 2, long ? cloth : s.skin, { ay: -shin / 2, ...o }),
    ]),
    ...(bottom === 'shorts' ? [rect('Shorts leg', 0, -6, w + 8, thigh * 0.7, 8, cloth, { ay: -thigh * 0.35, ...o })] : []),
    rect('Thigh', 0, 0, w, thigh, w / 2, long ? cloth : s.skin, { ay: -thigh / 2, ...o }),
  ]);
}

/** The torso and what is worn on it: [in front of the torso…, the torso, behind it…]. */
function torso(s: PartStyle, D: Dims, b: Build, top: Top, cloth: string): { front: N[]; body: N; back: N[] } {
  const o = O(s), { tw, th, r } = D, T = -th / 2, dark = shade(cloth, -0.3);
  const body = b === 'strong'
    ? shape('Torso', [[-tw / 2 + 14, T], [tw / 2 - 14, T], [tw / 2, T + 18], [tw / 2 - 10, T + th * 0.45], [tw * 0.32, th / 2], [-tw * 0.32, th / 2], [-tw / 2 + 10, T + th * 0.45], [-tw / 2, T + 18]], top === 'tank' ? s.skin : cloth, o)
    : rect('Torso', 0, 0, tw, th, r, top === 'robot' || top === 'tank' ? s.skin : cloth, o);
  const front: N[] = [], back: N[] = [];
  switch (top) {
    case 'tee': case 'dress':
      front.push(line('Collar', [[-18, T + 2], [0, T + 14], [18, T + 2]], dark, 3));
      break;
    case 'shirt':
      front.push(ell('Button', 0, T + th * 0.32, 6, 6, dark), ell('Button 2', 0, T + th * 0.52, 6, 6, dark), ell('Button 3', 0, T + th * 0.72, 6, 6, dark),
        poly('Collar R', [[2, T + 2], [22, T - 2], [16, T + 18]], shade(cloth, 0.35), o), poly('Collar L', [[-2, T + 2], [-22, T - 2], [-16, T + 18]], shade(cloth, 0.35), o));
      break;
    case 'tank': {
      // the vest over a bare torso: straps at the top, open at the arms
      const e = r * 0.6, sx = (y: number) => (b === 'strong' ? (y < T + th * 0.45 ? tw / 2 - 12 : tw * 0.32 + 2) : tw / 2 - 1);
      const pts: Pt2[] = b === 'strong'
        ? [[tw * 0.1, T + 1], [tw * 0.22, T + 1], [sx(T) , T + th * 0.3], [tw / 2 - 11, T + th * 0.45], [tw * 0.32 - 1, th / 2 - 1]]
        : [[tw * 0.12, T + 1], [tw * 0.26, T + 1], [sx(T), T + th * 0.34], [sx(0), th / 2 - e], [tw / 2 - e, th / 2 - 1]];
      front.push(poly('Vest', [[0, T + 22], ...pts, ...pts.map(([x, y]): Pt2 => [-x, y]).reverse()], cloth, o));
      break;
    }
    case 'hoodie':
      front.push(line('String R', [[8, T + 6], [10, T + 36]], '#ffffff', 3), line('String L', [[-8, T + 6], [-10, T + 36]], '#ffffff', 3),
        rect('Pocket', 0, th * 0.24, tw * 0.62, th * 0.24, 12, shade(cloth, -0.12), o));
      back.push(ell('Hood', 0, T + 2, tw * 0.74, 44, shade(cloth, -0.15), o));
      break;
    case 'sweater':
      front.push(rect('Collar', 0, T + 4, 46, 12, 6, dark, o), rect('Stripe', 0, -th * 0.08, tw - 4, 14, 0, shade(cloth, 0.45)), rect('Stripe 2', 0, th * 0.08, tw - 4, 8, 0, shade(cloth, 0.45)),
        rect('Hem', 0, th / 2 - 8, tw - r * 0.7, 16, 8, dark, o));
      break;
    case 'suit':
      front.push(ell('Button', 0, T + th * 0.62, 7, 7, shade(cloth, -0.5)), ell('Button 2', 0, T + th * 0.78, 7, 7, shade(cloth, -0.5)),
        line('Lapel R', [[24, T + 2], [4, T + th * 0.44]], shade(cloth, -0.4), 3, { smooth: false }), line('Lapel L', [[-24, T + 2], [-4, T + th * 0.44]], shade(cloth, -0.4), 3, { smooth: false }),
        poly('Tie', [[-6, T + 8], [6, T + 8], [9, T + th * 0.36], [0, T + th * 0.42], [-9, T + th * 0.36]], '#d83a4a', o),
        poly('Shirt', [[-24, T], [24, T], [0, T + th * 0.44]], '#ffffff', o));
      break;
    case 'robot':
      front.push(ell('Light', -18, -th * 0.1, 12, 12, '#ff5a5a', o), ell('Light 2', 0, -th * 0.1, 12, 12, '#ffd23f', o), ell('Light 3', 18, -th * 0.1, 12, 12, '#6fdc6f', o),
        rect('Panel', 0, 0, tw * 0.6, th * 0.5, 8, shade(s.skin, -0.2), o));
      break;
  }
  return { front, body, back };
}

/**
 * A whole rigged body: arms at the shoulders, legs at the hips, a head (or none) at the neck. Its middle is
 * the middle of the torso.
 */
function figure(s: PartStyle, b: Build, f: Outfit, h: HeadOpts | null): N {
  const D = BUILDS[b], T = -D.th / 2, cloth = f.topC ?? s.main, botC = f.botC ?? (f.top === 'dress' ? cloth : shade(s.main, -0.55));
  const o = O(s), sleeve = SLEEVE[f.top], robot = f.top === 'robot';
  const shX = D.tw / 2 + D.aw / 2 - D.inset, shY = T + D.drop, hipY = D.th / 2 - 6;
  const cuff = f.top === 'suit' ? '#ffffff' : f.top === 'sweater' ? shade(cloth, -0.3) : undefined;
  const { front, body, back } = torso(s, D, b, f.top, cloth);
  const skirt: N[] = [];
  if (f.top === 'dress' || f.bottom === 'skirt') {
    const c = f.top === 'dress' ? cloth : botC, y0 = f.top === 'dress' ? D.th / 2 - 34 : D.th / 2 - 22, y1 = D.th / 2 + D.thigh * (f.top === 'dress' ? 0.78 : 0.58);
    const w0 = Math.min(D.tw / 2 - 4, D.hipX + D.lw / 2 + 8), w1 = D.hipX + D.lw / 2 + D.thigh * 0.42;
    skirt.push(poly('Skirt', [[-w0, y0], [w0, y0], [w1, y1], [w1 * 0.5, y1 + 6], [0, y1 + 8], [-w1 * 0.5, y1 + 6], [-w1, y1]], c, o));
    if (f.top === 'dress') front.push(rect('Sash', 0, D.th / 2 - 30, D.tw - 6, 12, 6, shade(cloth, -0.25), o));
  }
  const hips = f.bottom === 'pants' || f.bottom === 'shorts'
    ? [rect('Hips', 0, D.th / 2 - 6, Math.min(D.tw - 4, (D.hipX + D.lw / 2) * 2 + 6), 40, 14, botC, o)] : [];
  const bottom: Bottom = f.top === 'dress' ? 'bare' : f.bottom === 'skirt' ? 'bare' : f.bottom;
  const legBottom: Bottom = f.bottom === 'skirt' ? 'skirt' : bottom;
  return g('Body', {}, [
    arm(s, D, 1, sleeve, cloth, shX, shY, { cuff, robot }),
    arm(s, D, -1, sleeve, cloth, shX, shY, { cuff, robot }),
    ...(h ? [head(s, h, T + 6, D.head)] : []),
    ...front,
    body,
    ...skirt,
    ...back,
    ...hips,
    leg(s, D, 1, legBottom, robot ? shade(s.skin, -0.1) : botC, f.shoe, hipY, f.shoeC),
    leg(s, D, -1, legBottom, robot ? shade(s.skin, -0.1) : botC, f.shoe, hipY, f.shoeC),
  ]);
}

/** A character: a body with a head, named. */
const person = (name: string, b: Build, f: Outfit, h: HeadOpts, tweak?: (s: PartStyle) => PartStyle) => (s0: PartStyle): N => {
  const s = tweak ? tweak(s0) : s0;
  return { ...figure(s, b, f, h), name };
};

/* ---------- creatures ---------- */

function blob(s: PartStyle): N {
  const o = O(s);
  const arm = (side: 1 | -1): N => g(sideName(side, 'arm'), { x: 66 * side, y: 0 }, [ell('Arm', 16 * side, 10, 40, 22, s.main, { ...o, rotation: 30 * side })]);
  return g('Blob', {}, [
    arm(1),
    g('Face', { x: 0, y: -14 }, [at(blinkEyes(s, 'big'), 0, -16), at(talkMouth(s), 0, 32)]),
    shape('Body', [[0, -86], [56, -66], [80, 0], [66, 60], [0, 76], [-66, 60], [-80, 0], [-56, -66]], shade(s.main, 0.25), o),
    arm(-1),
    ell('Foot R', 34, 74, 40, 22, shade(s.main, -0.25), o),
    ell('Foot L', -34, 74, 40, 22, shade(s.main, -0.25), o),
  ]);
}

type Ears = 'cat' | 'dog' | 'bunny' | 'bear';
interface Animal { fur: string; belly: string; ears: Ears; tail: 'cat' | 'dog' | 'bunny' | 'bear'; eyes: EyeKind; iris?: string; talk: boolean }
/** A sitting animal: the head nods at the neck, the arms wave at the shoulders, the tail turns at its root. */
function animal(s0: PartStyle, name: string, a: Animal): N {
  const s = a.iris ? { ...s0, main: a.iris } : s0, o = O(s), fur = a.fur, dark = shade(fur, -0.25), pink = '#ff9fb2';
  const ears: { front: N[]; back: N[] } = { front: [], back: [] };
  if (a.ears === 'cat') ears.back.push(poly('Ear R', [[22, -88], [54, -128], [60, -70]], fur, o), poly('Ear L', [[-22, -88], [-54, -128], [-60, -70]], fur, o), poly('Inner R', [[32, -88], [50, -114], [52, -80]], pink), poly('Inner L', [[-32, -88], [-50, -114], [-52, -80]], pink));
  if (a.ears === 'dog') ears.front.push(ell('Ear R', 60, -50, 30, 66, dark, { ...o, rotation: -18 }), ell('Ear L', -60, -50, 30, 66, dark, { ...o, rotation: 18 }));
  if (a.ears === 'bunny') ears.back.push(ell('Inner R', 26, -136, 14, 62, pink, { rotation: 8 }), ell('Inner L', -26, -136, 14, 62, pink, { rotation: -8 }), ell('Ear R', 26, -132, 30, 86, fur, { ...o, rotation: 8 }), ell('Ear L', -26, -132, 30, 86, fur, { ...o, rotation: -8 }));
  if (a.ears === 'bear') ears.back.push(ell('Inner R', 44, -92, 18, 18, a.belly), ell('Inner L', -44, -92, 18, 18, a.belly), ell('Ear R', 44, -92, 36, 36, fur, o), ell('Ear L', -44, -92, 36, 36, fur, o));
  const muzzle = a.ears !== 'cat';
  const noseN = a.ears === 'cat' || a.ears === 'bunny' ? poly('Nose', [[-6, -36], [6, -36], [0, -29]], pink) : g('Nose', {}, [ell('Shine', -3, -45, 5, 3, '#ffffff', { opacity: 0.7 }), ell('Nose', 0, -42, 18, 12, '#2b2230')]);
  const mouth = a.talk ? at(place('Mouth', talkMouth(s), 0, 0, 0.7), 0, -20) : line('Mouth', [[-10, -26], [-4, -22], [0, -28], [4, -22], [10, -26]], s.line, 3);
  const whiskers = a.ears === 'cat' || a.ears === 'bunny'
    ? [line('Whiskers R', [[24, -30], [56, -36]], s.line, 2), line('Whiskers R2', [[24, -24], [56, -22]], s.line, 2), line('Whiskers L', [[-24, -30], [-56, -36]], s.line, 2), line('Whiskers L2', [[-24, -24], [-56, -22]], s.line, 2)] : [];
  const armN = (side: 1 | -1): N => g(sideName(side, 'arm'), { x: 42 * side, y: 4, rotation: -16 * side }, [
    ell('Paw', 0, 44, 26, 22, shade(fur, 0.2), o),
    rect('Arm', 0, 0, 22, 48, 11, fur, { ay: -24, ...o }),
  ]);
  const tail = a.tail === 'cat' ? line('Tail', [[0, 0], [40, -10], [56, -50], [44, -80]], fur, 14)
    : a.tail === 'dog' ? line('Tail', [[0, 0], [30, -16], [44, -46]], fur, 16)
    : ell('Tail', 10, -6, 30, 28, a.tail === 'bunny' ? '#ffffff' : fur, o);
  return g(name, {}, [
    armN(1), armN(-1),
    g('Head', { x: 0, y: -26, ay: 0 }, [
      ...ears.front,
      g('Face parts', {}, [at(blinkEyes(s, a.eyes), 0, -72), noseN, mouth, ...whiskers]),
      ...(muzzle ? [ell('Muzzle', 0, -34, 54, 36, a.belly)] : []),
      ell('Face', 0, -56, 124, 104, fur, o),
      ...ears.back,
    ]),
    ell('Belly', 0, 40, 62, 66, a.belly),
    ell('Body', 0, 30, 112, 116, fur, o),
    ell('Foot R', 40, 84, 38, 22, shade(fur, 0.15), o),
    ell('Foot L', -40, 84, 38, 22, shade(fur, 0.15), o),
    g('Tail', { x: 48, y: 60 }, [tail]),
  ]);
}

function bird(s: PartStyle): N {
  const o = O(s), body = '#ffd23f', beak = '#ff9a2a';
  const wing = (side: 1 | -1): N => g(sideName(side, 'wing'), { x: 52 * side, y: -6 }, [ell('Wing', 14 * side, 22, 30, 56, shade(body, -0.12), { ...o, rotation: -16 * side, ay: -22 })]);
  return g('Bird', {}, [
    wing(1), wing(-1),
    g('Face parts', { x: 0, y: -24 }, [
      at(blinkEyes(s, 'bean'), 0, -10),
      swapG('Mouth', { x: 0, y: 14 }, [
        poly('Closed', [[-12, -4], [12, -4], [0, 12]], beak, o),
        g('Oh', {}, [poly('Top', [[-12, -8], [12, -8], [0, 2]], beak, o), poly('Bottom', [[-9, 6], [9, 6], [0, 14]], shade(beak, -0.15), o), ell('Inside', 0, 2, 16, 10, DARK_MOUTH)]),
        g('Open', {}, [poly('Top', [[-12, -10], [12, -10], [0, 0]], beak, o), poly('Bottom', [[-10, 10], [10, 10], [0, 20]], shade(beak, -0.15), o), ell('Inside', 0, 4, 18, 16, DARK_MOUTH)]),
      ], 'Closed'),
      ell('Cheek R', 34, 8, 16, 9, '#ff8a9a', { opacity: 0.5 }), ell('Cheek L', -34, 8, 16, 9, '#ff8a9a', { opacity: 0.5 }),
    ]),
    line('Tuft', [[0, -80], [-6, -98]], body, 6), line('Tuft 2', [[4, -80], [14, -96]], body, 6),
    ell('Belly', 0, 26, 76, 70, shade(body, 0.45)),
    ell('Body', 0, 0, 130, 140, body, o),
    line('Foot R', [[16, 66], [18, 82], [10, 88]], beak, 5), line('Foot R2', [[18, 82], [28, 88]], beak, 5),
    line('Foot L', [[-16, 66], [-18, 82], [-10, 88]], beak, 5), line('Foot L2', [[-18, 82], [-28, 88]], beak, 5),
  ]);
}

function ghost(s: PartStyle): N {
  const o = O(s), c = '#f4f6ff';
  const arm = (side: 1 | -1): N => g(sideName(side, 'arm'), { x: 54 * side, y: -8 }, [ell('Arm', 18 * side, 6, 44, 24, c, { ...o, rotation: 24 * side })]);
  return g('Ghost', { opacity: 0.95 }, [
    arm(1), arm(-1),
    g('Face parts', { x: 0, y: -30 }, [at(blinkEyes(s, 'bean'), 0, -8), at(talkMouth(s), 0, 26), ell('Cheek R', 36, 12, 16, 9, '#ff8a9a', { opacity: 0.5 }), ell('Cheek L', -36, 12, 16, 9, '#ff8a9a', { opacity: 0.5 })]),
    shape('Body', [[-60, -10], [-56, -64], [-24, -96], [24, -96], [56, -64], [60, -10], [64, 60], [46, 82], [26, 62], [8, 84], [-10, 62], [-28, 84], [-46, 62], [-64, 76]], c, o),
  ]);
}

function monster(s: PartStyle): N {
  const o = O(s), c = '#8e6cff';
  const arm = (side: 1 | -1): N => g(sideName(side, 'arm'), { x: 70 * side, y: 0 }, [
    g(side > 0 ? 'Forearm R' : 'Forearm L', { x: 0, y: 50 }, [at(claw(s, 26, side, shade(c, 0.2)), 0, 46), rect('Forearm', 0, 0, 22, 46, 11, c, { ay: -23, ...o })]),
    rect('Upper arm', 0, 0, 26, 60, 13, c, { ay: -30, ...o }),
  ]);
  return g('Monster', {}, [
    arm(1), arm(-1),
    g('Face parts', { x: 0, y: -30 }, [
      swapG('Eye', { x: 0, y: -14 }, [
        g('Open', {}, [ell('Shine', -8, -10, 12, 12, '#ffffff'), ell('Pupil', 0, 4, 18, 22, PUPIL), ell('Iris', 0, 4, 34, 36, '#7bd36b'), ell('White', 0, 0, 56, 56, '#ffffff', o)]),
        g('Half', {}, [line('Lid', [[-28, 0], [0, -3], [28, 0]], s.line, 5), ell('Pupil', 0, 10, 26, 16, PUPIL), ell('White', 0, 10, 56, 28, '#ffffff', o)]),
        line('Closed', [[-28, 0], [0, 12], [28, 0]], s.line, 5),
      ], 'Open'),
      at(place('Mouth', talkMouth(s), 0, 0, 1.3), 0, 40),
      poly('Fang R', [[10, 32], [20, 32], [15, 46]], '#ffffff', o), poly('Fang L', [[-10, 32], [-20, 32], [-15, 46]], '#ffffff', o),
    ]),
    poly('Horn R', [[34, -80], [62, -124], [52, -70]], '#fff2d6', o), poly('Horn L', [[-34, -80], [-62, -124], [-52, -70]], '#fff2d6', o),
    ell('Spot', 40, 30, 20, 16, shade(c, -0.15)), ell('Spot 2', -44, 10, 14, 12, shade(c, -0.15)),
    shape('Body', [[0, -96], [60, -78], [84, -10], [76, 60], [0, 84], [-76, 60], [-84, -10], [-60, -78]], c, o),
    g('Right leg', { x: 30, y: 70 }, [ell('Foot', 8, 34, 44, 24, shade(c, -0.25), o), rect('Leg', 0, 0, 28, 36, 12, c, { ay: -18, ...o })]),
    g('Left leg', { x: -30, y: 70 }, [ell('Foot', -8, 34, 44, 24, shade(c, -0.25), o), rect('Leg', 0, 0, 28, 36, 12, c, { ay: -18, ...o })]),
  ]);
}

/* ---------- hands (fingers and a palm, as one outlined shape) ---------- */

const finger = (x: number, y: number, len: number, rot: number, fill: string, w = 13): N => rect('Finger', x, y, w, len, w / 2, fill, { rotation: rot, ay: len / 2 - w / 2 });
type HandKind = 'open' | 'fist' | 'point' | 'thumb' | 'peace' | 'ok' | 'rock' | 'wave';
function hand(s: PartStyle, kind: HandKind, glove = false): N {
  const k = glove ? '#ffffff' : s.skin, P: N[] = [], fw = glove ? 16 : 13;
  if (kind === 'open' || kind === 'wave') {
    if (glove) P.push(finger(-12, -10, 38, -12, k, fw), finger(3, -12, 42, 0, k, fw), finger(17, -8, 34, 14, k, fw), finger(-20, 4, 30, -64, k, fw), ell('Palm', 0, 0, 54, 48, k));
    else P.push(finger(-16, -10, 36, -14, k), finger(-5, -12, 40, -4, k), finger(7, -12, 38, 6, k), finger(18, -8, 30, 16, k), finger(-20, 4, 30, -62, k), ell('Palm', 0, 0, 52, 46, k));
  } else {
    P.push(rect('Palm', 0, 0, glove ? 54 : 50, glove ? 46 : 44, 18, k));
    if (kind === 'point') P.push(finger(-12, -14, 44, 0, k, fw));
    if (kind === 'peace') P.push(finger(-12, -14, 42, -10, k, fw), finger(4, -14, 42, 10, k, fw));
    if (kind === 'rock') P.push(finger(-14, -14, 40, -6, k, fw), finger(16, -12, 34, 8, k, fw));
    if (kind === 'ok') P.push(finger(2, -16, 34, 2, k, fw), finger(14, -14, 32, 12, k, fw), finger(24, -8, 26, 22, k, fw));
    if (kind === 'thumb') P.push(finger(-20, -10, 40, -8, k, fw + 2));
    else if (kind !== 'ok') P.push(finger(-22, 4, 26, -70, k, fw));
  }
  const crease = shade(k, glove ? -0.2 : -0.35);
  const extra: N[] = [];
  if (kind === 'ok') extra.push(ring('Ring', -16, -16, 26, 26, s.outline ? s.line : crease, glove ? 9 : 7), ring('Ring fill', -16, -16, 26, 26, k, glove ? 5 : 4));
  const creases = kind === 'open' || kind === 'wave' || kind === 'ok' ? [] : [line('Crease', [[-6, -6], [18, -6]], crease, 2.5), line('Crease 2', [[-6, 6], [18, 6]], crease, 2.5)];
  const cuff = glove ? [rect('Cuff', 0, 30, 46, 16, 8, '#ffffff', O(s))] : [];
  const rot = kind === 'wave' ? -18 : 0;
  return g('Hand', { rotation: rot }, [...extra.reverse(), ...creases, solid('Shape', s, P), ...cuff]);
}

/* ---------- the catalogue ---------- */

const o3 = (s: PartStyle) => O(s);
const grey = (s: PartStyle): PartStyle => ({ ...s, hair: '#d6d6dc' });
const blankHead: HeadOpts = { shape: 'round', blank: true };
const bodyHint = 'A rigged body with a blank head: select it, then add eyes, a mouth, hair: they land on its face';
/** A hair style as a part: on a face, its back part (if any) goes behind the head. */
function hairDef(id: string, name: string, key: HairKey, hint?: string): PartDef {
  const H = HAIR[key], probe = H(PART_STYLE);
  if (!probe.front) return { id, name, cat: 'hair', hint, behind: true, build: (s) => H(s).back! };
  return { id, name, cat: 'hair', hint: hint ?? (probe.back ? 'On a face, its back part goes behind the head' : undefined), build: (s) => H(s).front!, back: probe.back ? (s) => H(s).back! : undefined };
}

export const PARTS: PartDef[] = [
  // characters
  { id: 'kid', name: 'Kid', cat: 'char', hint: 'A rigged kid: shoulders, elbows, hips, knees and the neck turn at their joints; eyes blink, the mouth lip-syncs', build: person('Kid', 'kid', { top: 'tee', bottom: 'pants', shoe: 'sneaker' }, { hair: 'short', eyes: 'round', cheeks: true }) },
  { id: 'girl', name: 'Girl', cat: 'char', hint: 'A rigged girl in a dress: eyes blink, the mouth lip-syncs', build: person('Girl', 'kid', { top: 'dress', bottom: 'bare', shoe: 'shoe', shoeC: '#c0392b' }, { hair: 'pigtails', eyes: 'lash', cheeks: true }) },
  { id: 'man', name: 'Man', cat: 'char', hint: 'A man in a suit, rigged at every joint', build: person('Man', 'adult', { top: 'suit', bottom: 'pants', shoe: 'shoe', topC: '#3a4256', botC: '#2e3444' }, { shape: 'oval', hair: 'side', eyes: 'small', brows: '#4a3428', nose: 'button' }) },
  { id: 'woman', name: 'Woman', cat: 'char', hint: 'A woman with long hair: the lips lip-sync', build: person('Woman', 'slim', { top: 'shirt', bottom: 'skirt', shoe: 'shoe', botC: '#2e3444', shoeC: '#7a2e3a' }, { shape: 'oval', hair: 'long', eyes: 'lash', lips: '#d8435a', nose: 'dot', cheeks: true }) },
  { id: 'teen', name: 'Teen', cat: 'char', hint: 'A teen in a hoodie and a cap', build: person('Teen', 'adult', { top: 'hoodie', bottom: 'shorts', shoe: 'sneaker', botC: '#3d4a5c' }, { hair: 'short', eyes: 'round', nose: 'dot', hat: WEAR.cap }) },
  { id: 'grandpa', name: 'Grandpa', cat: 'char', hint: 'Grandpa with glasses and a moustache', build: person('Grandpa', 'adult', { top: 'sweater', bottom: 'pants', shoe: 'shoe', topC: '#9b6b4a', botC: '#55565e' }, { shape: 'wide', hair: 'bald', eyes: 'small', nose: 'round', brows: '#d6d6dc', extras: [WEAR.glasses, BEARD.moustache] }, grey) },
  { id: 'grandma', name: 'Grandma', cat: 'char', hint: 'Grandma with a bun and glasses', build: person('Grandma', 'chubby', { top: 'dress', bottom: 'bare', shoe: 'shoe', topC: '#8e6cbf', shoeC: '#5a3a5a' }, { hair: 'bun', eyes: 'small', nose: 'round', cheeks: true, extras: [WEAR.glasses] }, grey) },
  { id: 'strongman', name: 'Strong guy', cat: 'char', hint: 'A big strong guy with a beard', build: person('Strong guy', 'strong', { top: 'tank', bottom: 'pants', shoe: 'boot', topC: '#f2f2f2', botC: '#3b5b8c' }, { shape: 'square', hair: 'buzz', eyes: 'small', nose: 'button', brows: '#4a3428', extras: [BEARD.beard] }) },
  { id: 'chubby', name: 'Chubby', cat: 'char', hint: 'A round, cheerful guy', build: person('Chubby', 'chubby', { top: 'tee', bottom: 'shorts', shoe: 'sneaker', botC: '#4a5a3a' }, { shape: 'wide', hair: 'curly', eyes: 'dot', nose: 'round', cheeks: true }) },
  { id: 'robot', name: 'Robot', cat: 'char', hint: 'A rigged robot: its light eyes blink, its mouth lip-syncs', build: person('Robot', 'adult', { top: 'robot', bottom: 'pants', shoe: 'robot' }, { shape: 'robot', eyes: 'robot', nose: 'none', hat: (s) => g('Antenna', {}, [ell('Ball', 0, -94, 16, 16, '#ff5a5a', O(s)), line('Stick', [[0, -60], [0, -90]], s.line, 4)]) }, (s) => ({ ...s, skin: '#b8c2cc' })) },
  { id: 'blob', name: 'Blob', cat: 'char', hint: 'A round creature: big blinking eyes, a talking mouth, arms that wave', build: blob },
  { id: 'monster', name: 'Monster', cat: 'char', hint: 'A one-eyed monster: the eye blinks, the mouth lip-syncs, arms bend at the elbow', build: monster },
  { id: 'ghost', name: 'Ghost', cat: 'char', hint: 'A friendly ghost: blinks, talks, waves', build: ghost },
  { id: 'cat', name: 'Cat', cat: 'char', hint: 'A cat: the head, arms and tail turn at their pivots; eyes blink', build: (s) => animal(s, 'Cat', { fur: s.hair, belly: shade(s.hair, 0.3), ears: 'cat', tail: 'cat', eyes: 'round', iris: '#7bd36b', talk: false }) },
  { id: 'dog', name: 'Dog', cat: 'char', hint: 'A dog: blinks, talks, wags its tail', build: (s) => animal(s, 'Dog', { fur: '#c98d53', belly: '#f3dcc0', ears: 'dog', tail: 'dog', eyes: 'bean', talk: true }) },
  { id: 'bunny', name: 'Bunny', cat: 'char', hint: 'A bunny: blinks, its arms and head turn', build: (s) => animal(s, 'Bunny', { fur: '#f2ece6', belly: '#ffffff', ears: 'bunny', tail: 'bunny', eyes: 'bean', talk: true }) },
  { id: 'bear', name: 'Bear', cat: 'char', hint: 'A teddy bear: blinks, talks, waves', build: (s) => animal(s, 'Bear', { fur: '#a0673f', belly: '#e8c39a', ears: 'bear', tail: 'bear', eyes: 'dot', talk: true }) },
  { id: 'bird', name: 'Chick', cat: 'char', hint: 'A chick: wings flap at the shoulders, eyes blink, the beak works with Lip sync', build: bird },

  // bodies, ready to dress up with a face
  { id: 'body-tee', name: 'T-shirt', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'kid', { top: 'tee', bottom: 'pants', shoe: 'sneaker' }, blankHead) },
  { id: 'body-dress', name: 'Dress', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'kid', { top: 'dress', bottom: 'bare', shoe: 'shoe' }, blankHead) },
  { id: 'body-shorts', name: 'Shorts', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'kid', { top: 'tank', bottom: 'shorts', shoe: 'sneaker' }, blankHead) },
  { id: 'body-suit', name: 'Suit', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'adult', { top: 'suit', bottom: 'pants', shoe: 'shoe', topC: shade(s.main, -0.5), botC: shade(s.main, -0.6) }, blankHead) },
  { id: 'body-shirt', name: 'Shirt & jeans', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'adult', { top: 'shirt', bottom: 'pants', shoe: 'sneaker', botC: '#3b5b8c' }, blankHead) },
  { id: 'body-hoodie', name: 'Hoodie', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'adult', { top: 'hoodie', bottom: 'pants', shoe: 'sneaker', botC: '#3d4a5c' }, blankHead) },
  { id: 'body-sweater', name: 'Sweater', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'adult', { top: 'sweater', bottom: 'pants', shoe: 'boot' }, blankHead) },
  { id: 'body-skirt', name: 'Skirt', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'slim', { top: 'tee', bottom: 'skirt', shoe: 'shoe' }, blankHead) },
  { id: 'body-long-dress', name: 'Long dress', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'slim', { top: 'dress', bottom: 'bare', shoe: 'shoe' }, blankHead) },
  { id: 'body-chubby', name: 'Chubby', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'chubby', { top: 'tee', bottom: 'pants', shoe: 'sneaker' }, blankHead) },
  { id: 'body-strong', name: 'Strong', cat: 'body', hint: bodyHint, build: (s) => figure(s, 'strong', { top: 'tank', bottom: 'pants', shoe: 'boot' }, blankHead) },
  { id: 'body-robot', name: 'Robot', cat: 'body', hint: bodyHint, build: (s) => figure({ ...s, skin: '#b8c2cc' }, 'adult', { top: 'robot', bottom: 'pants', shoe: 'robot' }, { shape: 'robot', blank: true }) },
  { id: 'body-headless', name: 'No head', cat: 'body', hint: 'A rigged body without a head: put any head at its neck', build: (s) => figure(s, 'kid', { top: 'tee', bottom: 'pants', shoe: 'sneaker' }, null) },

  // arms and legs
  { id: 'arm-short', name: 'Arm, short sleeve', cat: 'limbs', hint: 'Turns at the shoulder; the forearm bends at the elbow', build: (s) => arm(s, BUILDS.adult, 1, 'short', s.main, 0, 0) },
  { id: 'arm-long', name: 'Arm, long sleeve', cat: 'limbs', hint: 'Turns at the shoulder; the forearm bends at the elbow', build: (s) => arm(s, BUILDS.adult, 1, 'long', s.main, 0, 0) },
  { id: 'arm-bare', name: 'Bare arm', cat: 'limbs', hint: 'Turns at the shoulder; the forearm bends at the elbow', build: (s) => arm(s, BUILDS.adult, 1, 'bare', s.main, 0, 0) },
  { id: 'arm-strong', name: 'Strong arm', cat: 'limbs', build: (s) => arm(s, BUILDS.strong, 1, 'bare', s.main, 0, 0) },
  { id: 'arm-robot', name: 'Robot arm', cat: 'limbs', build: (s) => arm({ ...s, skin: '#b8c2cc' }, BUILDS.adult, 1, 'bare', s.main, 0, 0, { robot: true }) },
  { id: 'leg-pants', name: 'Leg, trousers', cat: 'limbs', hint: 'Turns at the hip; the shin bends at the knee', build: (s) => leg(s, BUILDS.adult, 1, 'pants', shade(s.main, -0.55), 'shoe', 0) },
  { id: 'leg-shorts', name: 'Leg, shorts', cat: 'limbs', hint: 'Turns at the hip; the shin bends at the knee', build: (s) => leg(s, BUILDS.adult, 1, 'shorts', shade(s.main, -0.55), 'sneaker', 0) },
  { id: 'leg-bare', name: 'Bare leg', cat: 'limbs', hint: 'Turns at the hip; the shin bends at the knee', build: (s) => leg(s, BUILDS.adult, 1, 'bare', s.main, 'bare', 0) },
  { id: 'leg-boot', name: 'Leg with boot', cat: 'limbs', build: (s) => leg(s, BUILDS.adult, 1, 'pants', '#3b5b8c', 'boot', 0) },
  { id: 'foot-sneaker', name: 'Sneaker', cat: 'limbs', build: (s) => foot(s, BUILDS.adult, 1, 'sneaker', s.main) },
  { id: 'foot-shoe', name: 'Shoe', cat: 'limbs', build: (s) => foot(s, BUILDS.adult, 1, 'shoe') },
  { id: 'foot-boot', name: 'Boot', cat: 'limbs', build: (s) => foot(s, BUILDS.adult, 1, 'boot') },
  { id: 'wings-angel', name: 'Angel wings', cat: 'limbs', hint: 'Each wing turns at its root: key Rotation to flap', build: (s) => pair('Wings', 16, (side) => g(sideName(side, 'wing'), {}, [
    line('Feather line', [[40 * side, 10], [70 * side, 22]], '#d6dce8', 3), line('Feather line 2', [[30 * side, 20], [52 * side, 38]], '#d6dce8', 3),
    shape('Wing', ([[0, 0], [30, -30], [80, -46], [112, -36], [100, -18], [112, -2], [94, 10], [102, 26], [80, 32], [84, 48], [56, 46], [24, 28]] as Pt2[]).map(([x, y]): Pt2 => [x * side, y]), '#ffffff', o3(s)),
  ])) },
  { id: 'wings-bat', name: 'Bat wings', cat: 'limbs', hint: 'Each wing turns at its root: key Rotation to flap', build: (s) => pair('Wings', 16, (side) => g(sideName(side, 'wing'), {}, [poly('Wing', [[0, 0], [50 * side, -40], [100 * side, -30], [90 * side, 0], [74 * side, -4], [66 * side, 20], [44 * side, 8], [30 * side, 26]].map(([x, y]) => [x, y] as Pt2), '#3a2f4a', o3(s))])) },
  { id: 'tail-cat', name: 'Tail', cat: 'limbs', hint: 'Turns at its root: key Rotation to swish', build: (s) => line('Tail', [[0, 0], [40, -10], [56, -50], [44, -80]], s.hair, 14) },

  // heads
  { id: 'head-round', name: 'Round head', cat: 'head', build: (s) => g('Head', {}, [ell('Face', 0, 0, 130, 136, s.skin, o3(s)), ell('Ear R', 64, 4, 24, 34, s.skin, o3(s)), ell('Ear L', -64, 4, 24, 34, s.skin, o3(s))]) },
  { id: 'head-oval', name: 'Oval head', cat: 'head', build: (s) => g('Head', {}, [ell('Face', 0, 0, 112, 150, s.skin, o3(s)), ell('Ear R', 55, 4, 20, 32, s.skin, o3(s)), ell('Ear L', -55, 4, 20, 32, s.skin, o3(s))]) },
  { id: 'head-square', name: 'Square head', cat: 'head', build: (s) => g('Head', {}, [rect('Face', 0, 0, 130, 136, 40, s.skin, o3(s)), ell('Ear R', 66, 4, 22, 32, s.skin, o3(s)), ell('Ear L', -66, 4, 22, 32, s.skin, o3(s))]) },
  { id: 'head-pear', name: 'Chubby head', cat: 'head', build: (s) => g('Head', {}, [shape('Face', [[0, -70], [46, -56], [64, 0], [56, 52], [0, 72], [-56, 52], [-64, 0], [-46, -56]], s.skin, o3(s))]) },
  { id: 'head-wide', name: 'Wide head', cat: 'head', build: (s) => g('Head', {}, [shape('Face', [[0, -62], [56, -52], [74, -6], [64, 38], [30, 62], [-30, 62], [-64, 38], [-74, -6], [-56, -52]], s.skin, o3(s)), ell('Ear R', 72, 0, 22, 32, s.skin, o3(s)), ell('Ear L', -72, 0, 22, 32, s.skin, o3(s))]) },
  { id: 'head-chin', name: 'Long chin', cat: 'head', build: (s) => g('Head', {}, [shape('Face', [[0, -76], [48, -62], [60, -10], [50, 44], [20, 82], [-20, 82], [-50, 44], [-60, -10], [-48, -62]], s.skin, o3(s)), ell('Ear R', 58, 0, 20, 32, s.skin, o3(s)), ell('Ear L', -58, 0, 20, 32, s.skin, o3(s))]) },
  { id: 'head-egg', name: 'Egg head', cat: 'head', build: (s) => g('Head', {}, [shape('Face', [[0, -84], [44, -64], [62, -6], [54, 46], [0, 70], [-54, 46], [-62, -6], [-44, -64]], s.skin, o3(s))]) },
  { id: 'head-robot', name: 'Robot head', cat: 'head', build: (s) => g('Robot head', {}, [ell('Ball', 0, -94, 16, 16, '#ff5a5a', o3(s)), line('Antenna', [[0, -60], [0, -90]], s.line, 4), rect('Face', 0, 0, 130, 120, 18, '#b8c2cc', o3(s)), rect('Ear R', 70, 0, 14, 38, 4, '#8f99a3', o3(s)), rect('Ear L', -70, 0, 14, 38, 4, '#8f99a3', o3(s))]) },
  { id: 'head-cheeks', name: 'Blush cheeks', cat: 'head', hint: 'Pink cheeks to put on a face', fit: { dy: 0.14, fw: 116 }, build: () => pair('Cheeks', 40, () => ell('Cheek', 0, 0, 24, 13, '#ff7f93', { opacity: 0.5 })) },
  { id: 'head-freckles', name: 'Freckles', cat: 'head', fit: { dy: 0.1, fw: 116 }, build: (s) => pair('Freckles', 36, () => g('Freckles', {}, [ell('Dot', -6, -2, 4, 4, shade(s.skin, -0.35)), ell('Dot 2', 4, 0, 4, 4, shade(s.skin, -0.35)), ell('Dot 3', -1, 6, 4, 4, shade(s.skin, -0.35))])) },
  { id: 'ears-cat', name: 'Cat ears', cat: 'head', behind: true, fit: { dy: 0, fw: HEAD_W }, build: (s) => g('Cat ears', {}, [poly('Inner R', [[30, -60], [50, -96], [56, -50]], '#ff9fb2'), poly('Inner L', [[-30, -60], [-50, -96], [-56, -50]], '#ff9fb2'), poly('Ear R', [[20, -60], [54, -110], [64, -40]], s.hair, o3(s)), poly('Ear L', [[-20, -60], [-54, -110], [-64, -40]], s.hair, o3(s))]) },
  { id: 'ears-bunny', name: 'Bunny ears', cat: 'head', behind: true, fit: { dy: 0, fw: HEAD_W }, build: () => g('Bunny ears', {}, [ell('Inner R', 26, -110, 14, 64, '#ff9fb2', { rotation: 10 }), ell('Inner L', -26, -110, 14, 64, '#ff9fb2', { rotation: -10 }), ell('Ear R', 26, -106, 30, 90, '#f2ece6', { rotation: 10, stroke: '#2b2230', strokeWidth: 3 }), ell('Ear L', -26, -106, 30, 90, '#f2ece6', { rotation: -10, stroke: '#2b2230', strokeWidth: 3 })]) },
  { id: 'ears-bear', name: 'Bear ears', cat: 'head', behind: true, fit: { dy: 0, fw: HEAD_W }, build: (s) => g('Bear ears', {}, [ell('Inner R', 48, -58, 20, 20, shade(s.hair, 0.4)), ell('Inner L', -48, -58, 20, 20, shade(s.hair, 0.4)), ell('Ear R', 48, -58, 40, 40, s.hair, o3(s)), ell('Ear L', -48, -58, 40, 40, s.hair, o3(s))]) },
  { id: 'ears-elf', name: 'Elf ears', cat: 'head', behind: true, fit: { dy: 0, fw: HEAD_W }, build: (s) => g('Elf ears', {}, [poly('Ear R', [[56, -16], [100, -46], [64, 18]], s.skin, o3(s)), poly('Ear L', [[-56, -16], [-100, -46], [-64, 18]], s.skin, o3(s))]) },
  { id: 'horns', name: 'Horns', cat: 'head', fit: { dy: 0, fw: HEAD_W }, build: (s) => g('Horns', {}, [shape('Horn R', [[22, -60], [40, -100], [54, -112], [46, -84], [40, -56]], '#e8343e', o3(s)), shape('Horn L', [[-22, -60], [-40, -100], [-54, -112], [-46, -84], [-40, -56]], '#e8343e', o3(s))]) },
  { id: 'antennae', name: 'Antennae', cat: 'head', behind: true, fit: { dy: 0, fw: HEAD_W }, build: (s) => g('Antennae', {}, [ell('Ball R', 40, -112, 16, 16, s.main, o3(s)), ell('Ball L', -40, -112, 16, 16, s.main, o3(s)), line('Stick R', [[16, -56], [30, -90], [40, -108]], s.line, 4), line('Stick L', [[-16, -56], [-30, -90], [-40, -108]], s.line, 4)]) },

  // eyes
  { id: 'eyes-round', name: 'Round eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'round') },
  { id: 'eyes-big', name: 'Big shiny eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'big') },
  { id: 'eyes-dot', name: 'Dot eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'dot') },
  { id: 'eyes-lash', name: 'Eyelashes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'lash') },
  { id: 'eyes-small', name: 'Small eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'small') },
  { id: 'eyes-bean', name: 'Bean eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'bean') },
  { id: 'eyes-anime', name: 'Anime eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'anime') },
  { id: 'eyes-robot', name: 'Robot eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'robot') },
  { id: 'eyes-happy', name: 'Happy eyes', cat: 'eyes', build: (s) => pair('Happy eyes', 28, () => line('Eye', [[-14, 6], [0, -8], [14, 6]], s.line, 5)) },
  { id: 'eyes-wink', name: 'Wink', cat: 'eyes', build: (s) => g('Wink', {}, [at(line('Eye R', [[-14, 0], [0, 6], [14, 0]], s.line, 5), 28, 0), at(roundEye(s)(-1), -28, 0)]) },
  { id: 'eyes-angry', name: 'Angry eyes', cat: 'eyes', build: (s) => pair('Angry eyes', 28, (side) => g('Eye', {}, [line('Brow', [[-18 * side, -30], [16 * side, -18]], s.line, 6), ...roundEye(s)(side).kids!])) },
  { id: 'eyes-sad', name: 'Sad eyes', cat: 'eyes', build: (s) => pair('Sad eyes', 28, (side) => g('Eye', {}, [line('Brow', [[-16 * side, -20], [14 * side, -32]], s.line, 5), ...roundEye(s)(side).kids!])) },
  { id: 'eyes-surprised', name: 'Surprised eyes', cat: 'eyes', build: (s) => pair('Surprised eyes', 30, () => g('Eye', {}, [ell('Pupil', 0, 0, 9, 9, PUPIL), ell('White', 0, 0, 40, 44, '#ffffff', o3(s))])) },
  { id: 'eyes-sleepy', name: 'Sleepy eyes', cat: 'eyes', build: (s) => pair('Sleepy eyes', 28, halfEye(s, 34, 40)) },
  { id: 'eyes-side', name: 'Looking aside', cat: 'eyes', build: (s) => pair('Eyes', 28, () => g('Eye', {}, [ell('Shine', 4, -8, 7, 7, '#ffffff'), ell('Pupil', 9, 2, 11, 14, PUPIL), ell('Iris', 8, 2, 20, 24, s.main), ell('White', 0, 0, 34, 40, '#ffffff', o3(s))])) },
  { id: 'eyes-star', name: 'Star eyes', cat: 'eyes', build: (s) => pair('Star eyes', 30, () => star('Eye', 0, 0, 42, 42, 5, 0.45, GOLD, o3(s))) },
  { id: 'eyes-heart', name: 'Heart eyes', cat: 'eyes', build: (s) => pair('Heart eyes', 30, () => shape('Eye', [[0, -6], [9, -16], [20, -12], [20, 2], [0, 18], [-20, 2], [-20, -12], [-9, -16]], '#ff4d6d', o3(s))) },
  { id: 'eyes-dizzy', name: 'Dizzy', cat: 'eyes', build: (s) => pair('Dizzy eyes', 28, () => line('Eye', Array.from({ length: 28 }, (_, i): Pt2 => { const a = i * 0.5, r = 2 + i * 0.62; return [Math.cos(a) * r, Math.sin(a) * r]; }), s.line, 3.5)) },
  { id: 'eyes-cry', name: 'Crying', cat: 'eyes', build: (s) => pair('Crying eyes', 28, (side) => g('Eye', {}, [shape('Tears', [[-8, 14], [8, 14], [10, 60], [0, 68], [-10, 60]], '#7cc8ff', { opacity: 0.85 }), line('Brow', [[-16 * side, -20], [14 * side, -32]], s.line, 5), ...halfEye(s, 34, 40)(side).kids!])) },
  { id: 'eyes-cyclops', name: 'One eye', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => swapG('Eye', {}, [
    g('Open', {}, [ell('Shine', -8, -10, 12, 12, '#ffffff'), ell('Pupil', 0, 4, 18, 22, PUPIL), ell('Iris', 0, 4, 34, 36, s.main), ell('White', 0, 0, 56, 56, '#ffffff', o3(s))]),
    g('Half', {}, [line('Lid', [[-28, 0], [0, -3], [28, 0]], s.line, 5), ell('Pupil', 0, 10, 26, 16, PUPIL), ell('White', 0, 10, 56, 28, '#ffffff', o3(s))]),
    line('Closed', [[-28, 0], [0, 12], [28, 0]], s.line, 5),
  ], 'Open') },

  // brows
  { id: 'brows-normal', name: 'Normal', cat: 'brows', build: (s) => pair('Brows', 28, () => line('Brow', [[-14, 2], [0, -4], [14, 1]], s.hair, 6)) },
  { id: 'brows-angry', name: 'Angry', cat: 'brows', build: (s) => pair('Brows', 26, (side) => line('Brow', [[-14 * side, 8], [14 * side, -4]], s.hair, 7, { smooth: false })) },
  { id: 'brows-worried', name: 'Worried', cat: 'brows', build: (s) => pair('Brows', 26, (side) => line('Brow', [[-14 * side, -6], [14 * side, 6]], s.hair, 6, { smooth: false })) },
  { id: 'brows-raised', name: 'Raised', cat: 'brows', build: (s) => pair('Brows', 28, () => line('Brow', [[-14, 4], [0, -8], [14, 4]], s.hair, 6)) },
  { id: 'brows-thick', name: 'Thick', cat: 'brows', build: (s) => pair('Brows', 28, (side) => rect('Brow', 0, 0, 30, 10, 5, s.hair, { rotation: -6 * side })) },
  { id: 'brows-thin', name: 'Thin arch', cat: 'brows', build: (s) => pair('Brows', 28, (side) => line('Brow', [[-14 * side, 4], [-2 * side, -5], [14 * side, 0]], s.hair, 3)) },
  { id: 'brows-bushy', name: 'Bushy', cat: 'brows', build: (s) => pair('Brows', 28, (side) => shape('Brow', [[-18 * side, 6], [-12 * side, -6], [0, -10], [14 * side, -6], [20 * side, 4], [8 * side, 0], [-6 * side, 2]], s.hair, o3(s))) },
  { id: 'brows-uni', name: 'Unibrow', cat: 'brows', build: (s) => line('Unibrow', [[-42, 4], [-26, -4], [0, 2], [26, -4], [42, 4]], s.hair, 8) },

  // noses
  { id: 'nose-dot', name: 'Dot', cat: 'nose', build: (s) => nose(s, 'dot')! },
  { id: 'nose-round', name: 'Round', cat: 'nose', build: (s) => g('Nose', {}, [ell('Shine', -4, -4, 6, 5, '#ffffff', { opacity: 0.6 }), ell('Nose', 0, 0, 26, 22, shade(s.skin, -0.12), o3(s))]) },
  { id: 'nose-button', name: 'Button', cat: 'nose', build: (s) => nose(s, 'button')! },
  { id: 'nose-line', name: 'Line', cat: 'nose', build: (s) => line('Nose', [[2, -16], [-6, 6], [4, 8]], shade(s.skin, -0.4), 3, { smooth: false }) },
  { id: 'nose-long', name: 'Long', cat: 'nose', build: (s) => ell('Nose', 0, 0, 20, 38, shade(s.skin, -0.1), o3(s)) },
  { id: 'nose-pointy', name: 'Pointy', cat: 'nose', build: (s) => shape('Nose', [[0, -18], [16, 10], [4, 12], [-2, 8]], shade(s.skin, -0.08), { ...o3(s), smooth: false }) },
  { id: 'nose-big', name: 'Big', cat: 'nose', build: (s) => g('Nose', {}, [ell('Nostril R', 8, 8, 7, 5, shade(s.skin, -0.45)), ell('Nostril L', -8, 8, 7, 5, shade(s.skin, -0.45)), shape('Nose', [[0, -22], [12, -4], [22, 8], [12, 16], [-12, 16], [-22, 8], [-12, -4]], shade(s.skin, -0.08), o3(s))]) },
  { id: 'nose-pig', name: 'Snout', cat: 'nose', build: (s) => g('Snout', {}, [ell('Nostril R', 6, 0, 6, 10, '#b5506a'), ell('Nostril L', -6, 0, 6, 10, '#b5506a'), ell('Snout', 0, 0, 34, 24, '#ffa3b8', o3(s))]) },
  { id: 'nose-animal', name: 'Animal', cat: 'nose', build: () => g('Nose', {}, [ell('Shine', -4, -4, 6, 4, '#ffffff', { opacity: 0.7 }), shape('Nose', [[-12, -6], [12, -6], [4, 8], [-4, 8]], '#2b2230')]) },
  { id: 'nose-clown', name: 'Clown', cat: 'nose', build: (s) => g('Nose', {}, [ell('Shine', -5, -5, 7, 6, '#ffffff', { opacity: 0.8 }), ell('Nose', 0, 0, 28, 28, '#e8343e', o3(s))]) },

  // mouths
  { id: 'mouth-talk', name: 'Talking mouth', cat: 'mouth', hint: 'For lip sync: a swap group with Closed, Oh, Open and Smile. Select it, then Lip sync on a sound', build: talkMouth },
  { id: 'mouth-lips', name: 'Talking lips', cat: 'mouth', hint: 'For lip sync: red lips with Closed, Oh, Open and Smile', build: (s) => lipsMouth(s) },
  { id: 'mouth-smile', name: 'Smile', cat: 'mouth', build: (s) => smileLine(s, 44) },
  { id: 'mouth-grin', name: 'Big grin', cat: 'mouth', build: (s) => g('Grin', {}, [rect('Teeth', 0, -9, 40, 9, 3, '#ffffff'), shape('Mouth', [[-30, -12], [30, -12], [16, 12], [0, 18], [-16, 12]], DARK_MOUTH, o3(s))]) },
  { id: 'mouth-teeth', name: 'Toothy grin', cat: 'mouth', build: (s) => g('Toothy', {}, [line('Gap', [[-12, -10], [-12, 10]], '#c8c8d0', 2, { smooth: false }), line('Gap 2', [[0, -11], [0, 12]], '#c8c8d0', 2, { smooth: false }), line('Gap 3', [[12, -10], [12, 10]], '#c8c8d0', 2, { smooth: false }), line('Middle', [[-28, 0], [28, 0]], '#c8c8d0', 2, { smooth: false }), shape('Teeth', [[-32, -12], [32, -12], [22, 10], [0, 16], [-22, 10]], '#ffffff', o3(s))]) },
  { id: 'mouth-laugh', name: 'Laugh', cat: 'mouth', build: (s) => openMouth(s, 50, 40) },
  { id: 'mouth-shout', name: 'Shout', cat: 'mouth', build: (s) => g('Shout', {}, [rect('Teeth', 0, -18, 30, 7, 3, '#ffffff'), ell('Tongue', 0, 14, 26, 14, TONGUE), ell('Mouth', 0, 0, 44, 50, DARK_MOUTH, o3(s))]) },
  { id: 'mouth-sad', name: 'Sad', cat: 'mouth', build: (s) => line('Sad', [[-20, 6], [0, -6], [20, 6]], s.line, 4) },
  { id: 'mouth-cry', name: 'Wailing', cat: 'mouth', build: (s) => g('Wail', {}, [ell('Tongue', 0, 8, 22, 10, TONGUE), shape('Mouth', [[-24, 12], [-14, -10], [0, -14], [14, -10], [24, 12], [0, 8]], DARK_MOUTH, o3(s))]) },
  { id: 'mouth-o', name: 'Oh!', cat: 'mouth', build: (s) => g('Oh', {}, [ell('Tongue', 0, 7, 12, 8, TONGUE), ell('Mouth', 0, 0, 24, 30, DARK_MOUTH, o3(s))]) },
  { id: 'mouth-tongue', name: 'Tongue out', cat: 'mouth', build: (s) => g('Tongue out', {}, [line('Mouth', [[-20, -4], [0, 4], [20, -4]], s.line, 4), shape('Tongue', [[-9, 0], [9, 0], [8, 14], [0, 18], [-8, 14]], TONGUE, o3(s))]) },
  { id: 'mouth-flat', name: 'Flat', cat: 'mouth', build: (s) => line('Flat', [[-16, 0], [16, 0]], s.line, 4, { smooth: false }) },
  { id: 'mouth-smirk', name: 'Smirk', cat: 'mouth', build: (s) => line('Smirk', [[-16, 2], [6, 4], [18, -6]], s.line, 4) },
  { id: 'mouth-wavy', name: 'Worried', cat: 'mouth', build: (s) => line('Worried', [[-20, 2], [-10, -3], [0, 2], [10, -3], [20, 2]], s.line, 4) },
  { id: 'mouth-cat', name: 'Cat mouth', cat: 'mouth', build: (s) => line('Mouth', [[-16, -2], [-8, 4], [0, -2], [8, 4], [16, -2]], s.line, 4) },
  { id: 'mouth-fangs', name: 'Fangs', cat: 'mouth', build: (s) => g('Fangs', {}, [poly('Fang R', [[6, 4], [14, 3], [10, 16]], '#ffffff', o3(s)), poly('Fang L', [[-6, 4], [-14, 3], [-10, 16]], '#ffffff', o3(s)), smileLine(s, 44)]) },
  { id: 'mouth-buck', name: 'Buck teeth', cat: 'mouth', build: (s) => g('Buck teeth', {}, [rect('Tooth R', 5, 10, 10, 12, 2, '#ffffff', o3(s)), rect('Tooth L', -5, 10, 10, 12, 2, '#ffffff', o3(s)), smileLine(s, 40)]) },
  { id: 'mouth-kiss', name: 'Kiss', cat: 'mouth', build: (s) => g('Kiss', {}, [line('Line', [[-7, 0], [0, 1], [7, 0]], '#7a1f30', 2), shape('Lips', [[0, -6], [7, -10], [12, -4], [9, 5], [0, 9], [-9, 5], [-12, -4], [-7, -10]], '#e8607a', o3(s))]) },
  { id: 'mouth-lipsmile', name: 'Red lips', cat: 'mouth', build: (s) => g('Lips', {}, [line('Line', [[-20, -2], [0, 4], [20, -2]], '#7a1f30', 2.5), shape('Lips', [[-24, -4], [-9, -9], [0, -6], [9, -9], [24, -4], [9, 9], [-9, 9]], '#d8435a', o3(s))]) },

  // hair (drawn for a head about 130 wide; on a face it fits itself)
  hairDef('hair-short', 'Short', 'short'),
  hairDef('hair-side', 'Side part', 'side'),
  hairDef('hair-spiky', 'Spiky', 'spiky'),
  hairDef('hair-buzz', 'Buzz cut', 'buzz'),
  hairDef('hair-mohawk', 'Mohawk', 'mohawk'),
  hairDef('hair-curly', 'Curly', 'curly'),
  hairDef('hair-afro', 'Afro', 'afro'),
  hairDef('hair-bob', 'Bob', 'bob'),
  hairDef('hair-fringe', 'Bangs', 'fringe'),
  hairDef('hair-longs', 'Long', 'long'),
  hairDef('hair-wavy', 'Wavy', 'wavy'),
  hairDef('hair-pony', 'Ponytail', 'pony'),
  hairDef('hair-pigtails', 'Pigtails', 'pigtails'),
  hairDef('hair-bun', 'Bun', 'bun'),
  hairDef('hair-bald', 'Bald', 'bald'),
  hairDef('hair-tuft', 'Tuft', 'tuft'),
  { id: 'hair-long', name: 'Long (back)', cat: 'hair', behind: true, hint: 'Long hair behind the head', build: (s) => HAIR.long(s).back! },
  { id: 'beard-moustache', name: 'Moustache', cat: 'hair', build: BEARD.moustache },
  { id: 'beard-curly', name: 'Curly moustache', cat: 'hair', build: BEARD.curly },
  { id: 'beard-full', name: 'Beard', cat: 'hair', build: BEARD.beard },
  { id: 'beard-goatee', name: 'Goatee', cat: 'hair', build: BEARD.goatee },
  { id: 'beard-stubble', name: 'Stubble', cat: 'hair', build: BEARD.stubble },

  // hats, glasses and more (drawn for a head about 130 wide; on a face they fit themselves)
  { id: 'hat-cap', name: 'Cap', cat: 'wear', build: WEAR.cap },
  { id: 'hat-beanie', name: 'Beanie', cat: 'wear', build: WEAR.beanie },
  { id: 'hat-top', name: 'Top hat', cat: 'wear', build: WEAR.tophat },
  { id: 'hat-cowboy', name: 'Cowboy hat', cat: 'wear', build: WEAR.cowboy },
  { id: 'hat-wizard', name: 'Wizard hat', cat: 'wear', build: WEAR.wizard },
  { id: 'hat-party', name: 'Party hat', cat: 'wear', build: WEAR.party },
  { id: 'hat-crown', name: 'Crown', cat: 'wear', build: WEAR.crown },
  { id: 'hat-bow', name: 'Hair bow', cat: 'wear', build: WEAR.bow },
  { id: 'hat-band', name: 'Headband', cat: 'wear', build: WEAR.headband },
  { id: 'glasses-round', name: 'Glasses', cat: 'wear', build: WEAR.glasses },
  { id: 'glasses-square', name: 'Square glasses', cat: 'wear', build: WEAR.square },
  { id: 'glasses-sun', name: 'Sunglasses', cat: 'wear', build: WEAR.shades },
  { id: 'glasses-patch', name: 'Eye patch', cat: 'wear', build: WEAR.patch },
  { id: 'glasses-mask', name: 'Hero mask', cat: 'wear', build: WEAR.mask },
  { id: 'neck-bowtie', name: 'Bow tie', cat: 'wear', fit: false, build: WEAR.bowtie },
  { id: 'neck-tie', name: 'Tie', cat: 'wear', fit: false, build: WEAR.tie },
  { id: 'neck-scarf', name: 'Scarf', cat: 'wear', fit: false, build: WEAR.scarf },
  { id: 'neck-necklace', name: 'Necklace', cat: 'wear', fit: false, build: WEAR.necklace },

  // hands
  { id: 'hand-open', name: 'Open hand', cat: 'hands', build: (s) => hand(s, 'open') },
  { id: 'hand-wave', name: 'Wave', cat: 'hands', build: (s) => hand(s, 'wave') },
  { id: 'hand-fist', name: 'Fist', cat: 'hands', build: (s) => hand(s, 'fist') },
  { id: 'hand-point', name: 'Pointing', cat: 'hands', build: (s) => hand(s, 'point') },
  { id: 'hand-thumb', name: 'Thumbs up', cat: 'hands', build: (s) => hand(s, 'thumb') },
  { id: 'hand-peace', name: 'Peace', cat: 'hands', build: (s) => hand(s, 'peace') },
  { id: 'hand-ok', name: 'OK', cat: 'hands', build: (s) => hand(s, 'ok') },
  { id: 'hand-rock', name: 'Rock on', cat: 'hands', build: (s) => hand(s, 'rock') },
  { id: 'glove-open', name: 'Glove, open', cat: 'hands', build: (s) => hand(s, 'open', true) },
  { id: 'glove-fist', name: 'Glove, fist', cat: 'hands', build: (s) => hand(s, 'fist', true) },
  { id: 'glove-point', name: 'Glove, pointing', cat: 'hands', build: (s) => hand(s, 'point', true) },
  { id: 'glove-thumb', name: 'Glove, thumbs up', cat: 'hands', build: (s) => hand(s, 'thumb', true) },

  // speech
  { id: 'bubble-say', name: 'Speech bubble', cat: 'bubble', hint: 'Double-click the text in the Layers panel (or select it) to change what it says', build: (s) => g('Speech', {}, [text('Text', 0, -4, 'Hello!', 30, s.line), solid('Bubble', s, [ell('Bubble', 0, 0, 200, 110, '#ffffff'), poly('Tail', [[-40, 40], [-70, 82], [-6, 50]], '#ffffff')])]) },
  { id: 'bubble-say-r', name: 'Speech (right)', cat: 'bubble', build: (s) => g('Speech', {}, [text('Text', 0, -4, 'Hi!', 30, s.line), solid('Bubble', s, [ell('Bubble', 0, 0, 200, 110, '#ffffff'), poly('Tail', [[40, 40], [70, 82], [6, 50]], '#ffffff')])]) },
  { id: 'bubble-square', name: 'Box speech', cat: 'bubble', build: (s) => g('Speech', {}, [text('Text', 0, 0, 'Look!', 28, s.line), solid('Bubble', s, [rect('Bubble', 0, 0, 200, 100, 22, '#ffffff'), poly('Tail', [[-50, 40], [-60, 84], [-20, 46]], '#ffffff')])]) },
  { id: 'bubble-think', name: 'Thought', cat: 'bubble', build: (s) => g('Thought', {}, [text('Text', 0, -6, 'Hmm…', 28, s.line), solid('Cloud', s, [ell('Puff', 0, 0, 170, 90, '#ffffff'), ell('Puff', -60, -26, 80, 64, '#ffffff'), ell('Puff', 50, -30, 90, 70, '#ffffff'), ell('Puff', -66, 22, 70, 54, '#ffffff'), ell('Puff', 64, 22, 74, 56, '#ffffff')]), ell('Dot', -70, 76, 22, 18, '#ffffff', o3(s)), ell('Dot 2', -90, 100, 13, 11, '#ffffff', o3(s))]) },
  { id: 'bubble-shout', name: 'Shout', cat: 'bubble', build: (s) => g('Shout', {}, [text('Text', 0, 2, 'WOW!', 34, s.line, 900), star('Burst', 0, 0, 220, 140, 14, 0.72, '#fff27a', o3(s))]) },
  { id: 'bubble-whisper', name: 'Whisper', cat: 'bubble', build: (s) => g('Whisper', {}, [text('Text', 0, -2, 'psst…', 24, shade(s.line, 0.35), 600), ell('Bubble', 0, 0, 170, 80, '#f4f6ff', { stroke: shade(s.line, 0.5), strokeWidth: 2 })]) },
  { id: 'bubble-box', name: 'Caption', cat: 'bubble', build: (s) => g('Caption', {}, [text('Text', 0, 0, 'Meanwhile…', 24, s.line, 700), rect('Box', 0, 0, 220, 50, 6, '#fff6d8', o3(s))]) },
  { id: 'bubble-sign', name: 'Sign', cat: 'bubble', build: (s) => g('Sign', {}, [text('Text', 0, -40, 'OPEN', 30, s.line, 900), rect('Board', 0, -40, 160, 70, 6, '#ffe0b2', o3(s)), rect('Post', 0, 30, 14, 90, 3, '#8d5a3b', o3(s))]) },

  // effects
  { id: 'fx-motion', name: 'Speed lines', cat: 'fx', build: (s) => g('Speed lines', {}, [rect('Line', 0, -22, 90, 6, 3, s.line), rect('Line', 14, 0, 110, 6, 3, s.line), rect('Line', 0, 22, 80, 6, 3, s.line)]) },
  { id: 'fx-sweat', name: 'Sweat drop', cat: 'fx', build: (s) => g('Sweat', {}, [ell('Shine', -3, 6, 5, 8, '#ffffff', { opacity: 0.8 }), shape('Drop', [[0, -20], [10, 4], [8, 14], [0, 18], [-8, 14], [-10, 4]], '#8fd3ff', o3(s))]) },
  { id: 'fx-tears', name: 'Tears', cat: 'fx', build: () => pair('Tears', 30, () => shape('Tear', [[0, -14], [7, 4], [0, 12], [-7, 4]], '#7cc8ff')) },
  { id: 'fx-sparkle', name: 'Sparkle', cat: 'fx', build: () => g('Sparkle', {}, [star('Small', 30, -24, 22, 22, 4, 0.3, '#fff6b0'), star('Star', 0, 0, 50, 50, 4, 0.28, '#ffe14d')]) },
  { id: 'fx-heart', name: 'Heart', cat: 'fx', build: (s) => shape('Heart', [[0, -14], [14, -30], [34, -24], [36, 0], [0, 32], [-36, 0], [-34, -24], [-14, -30]], '#ff4d6d', o3(s)) },
  { id: 'fx-anger', name: 'Angry mark', cat: 'fx', build: () => g('Angry', {}, [0, 90, 180, 270].map((a) => line('Mark', [[6, 18], [10, 8], [18, 6]], '#e5202e', 6, { rotation: a }))) },
  { id: 'fx-zzz', name: 'Zzz', cat: 'fx', build: (s) => g('Zzz', {}, [text('Z', 30, -40, 'Z', 34, s.main, 900), text('z', 8, -12, 'z', 26, s.main, 900), text('z2', -8, 8, 'z', 18, s.main, 900)]) },
  { id: 'fx-impact', name: 'Impact', cat: 'fx', build: () => g('Impact', {}, [star('Inner', 0, 0, 70, 60, 10, 0.55, '#ff8c2a'), star('Burst', 0, 0, 130, 110, 12, 0.5, '#ffe14d')]) },
  { id: 'fx-dust', name: 'Dust puff', cat: 'fx', build: () => g('Dust', {}, [ell('Puff', -26, 6, 40, 30, '#c9c3b8'), ell('Puff', 0, -6, 50, 40, '#d8d2c6'), ell('Puff', 28, 6, 38, 28, '#c9c3b8')]) },
  { id: 'fx-question', name: '?!', cat: 'fx', build: (s) => g('Marks', {}, [text('Question', -12, 0, '?', 56, '#ffe14d', 900), text('Bang', 18, 4, '!', 56, '#ff5a5a', 900), text('Shadow', -9, 3, '?', 56, s.line, 900)]) },
  { id: 'fx-note', name: 'Music notes', cat: 'fx', build: (s) => g('Notes', {}, [text('Note', 0, 0, '♪', 50, s.main, 700), text('Note 2', 34, -24, '♫', 40, s.main, 700)]) },
  { id: 'fx-idea', name: 'Idea', cat: 'fx', build: (s) => g('Idea', {}, [...[-60, -30, 0, 30, 60].map((a) => line('Ray', [[0, -46], [0, -58]], GOLD, 4, { rotation: a, ay: 0 })), rect('Base', 0, 26, 22, 14, 4, '#9aa0a8', o3(s)), ell('Shine', -8, -10, 8, 12, '#ffffff', { opacity: 0.8 }), shape('Bulb', [[0, -34], [24, -22], [26, 0], [12, 18], [-12, 18], [-26, 0], [-24, -22]], '#fff27a', o3(s))]) },
  { id: 'fx-bolt', name: 'Lightning', cat: 'fx', build: (s) => poly('Lightning', [[8, -50], [-20, 6], [0, 6], [-10, 50], [24, -10], [4, -10], [18, -50]], GOLD, o3(s)) },
  { id: 'fx-fire', name: 'Fire', cat: 'fx', build: () => g('Fire', {}, [shape('Core', [[0, -20], [12, 0], [14, 20], [0, 30], [-14, 20], [-12, 0]], '#fff27a'), shape('Inner', [[0, -46], [18, -14], [26, 14], [14, 34], [-14, 34], [-26, 14], [-14, -4], [-6, -20]], '#ffb627'), shape('Flame', [[4, -70], [30, -30], [40, 10], [26, 40], [0, 48], [-26, 40], [-40, 10], [-26, -20], [-14, -8], [-10, -40]], '#ff5a2a')]) },
  { id: 'fx-rain', name: 'Rain', cat: 'fx', build: () => g('Rain', {}, [[-40, -30], [-10, 0], [20, -40], [40, 10], [-30, 30], [10, 40]].map(([x, y]) => line('Drop', [[x, y], [x - 6, y + 20]], '#7cc8ff', 4, { smooth: false }))) },
  { id: 'fx-dizzy', name: 'Dizzy stars', cat: 'fx', build: () => g('Dizzy', {}, [star('Star', 40, 0, 22, 22, 5, 0.45, GOLD), star('Star 2', -40, -4, 20, 20, 5, 0.45, GOLD), star('Star 3', 0, -16, 18, 18, 5, 0.45, GOLD), ring('Orbit', 0, 0, 100, 30, '#ffe14d', 2)]) },
  { id: 'fx-blush', name: 'Blush lines', cat: 'fx', build: () => pair('Blush', 34, () => g('Blush', {}, [-8, 0, 8].map((x) => line('Line', [[x + 3, -6], [x - 3, 6]], '#ff6f8a', 3, { smooth: false })))) },
  { id: 'fx-smoke', name: 'Smoke', cat: 'fx', build: () => g('Smoke', {}, [ell('Puff', 0, 0, 50, 44, '#9aa0a8', { opacity: 0.8 }), ell('Puff', 20, -36, 40, 36, '#b3b8bf', { opacity: 0.7 }), ell('Puff', 4, -70, 30, 28, '#c9cdd3', { opacity: 0.6 })]) },

  // scenery
  { id: 'sc-tree', name: 'Tree', cat: 'scene', build: (s) => g('Tree', {}, [solid('Crown', s, [ell('Leaves', 0, -110, 130, 110, '#4caf50'), ell('Leaves', -50, -80, 90, 80, '#4caf50'), ell('Leaves', 50, -80, 90, 80, '#4caf50'), ell('Leaves', 0, -160, 90, 80, '#4caf50')]), rect('Trunk', 0, -20, 30, 100, 8, '#8d5a3b', o3(s))]) },
  { id: 'sc-pine', name: 'Pine tree', cat: 'scene', build: (s) => g('Pine', {}, [poly('Top', [[0, -200], [40, -130], [-40, -130]], '#2f8f4e', o3(s)), poly('Middle', [[0, -160], [56, -80], [-56, -80]], '#2f8f4e', o3(s)), poly('Bottom', [[0, -120], [70, -30], [-70, -30]], '#2f8f4e', o3(s)), rect('Trunk', 0, -10, 24, 50, 4, '#8d5a3b', o3(s))]) },
  { id: 'sc-palm', name: 'Palm tree', cat: 'scene', build: (s) => g('Palm', {}, [...[-150, -110, -70, -30, 10].map((a, i) => ell('Leaf ' + (i + 1), 0, -50, 26, 100, '#3fa34d', { rotation: a + 80, ay: 50, x: 6, y: -170, ...o3(s) })), ell('Coconut', -6, -164, 16, 16, '#7a4a2a'), ell('Coconut 2', 10, -162, 16, 16, '#7a4a2a'), shape('Trunk', [[-10, 0], [10, 0], [12, -80], [6, -170], [-2, -170], [-6, -80]], '#b07a45', o3(s))]) },
  { id: 'sc-bush', name: 'Bush', cat: 'scene', build: (s) => solid('Bush', s, [ell('Leaves', -36, -20, 70, 56, '#4caf50'), ell('Leaves', 36, -20, 70, 56, '#4caf50'), ell('Leaves', 0, -40, 80, 66, '#56b84d'), rect('Bottom', 0, -6, 130, 24, 10, '#4caf50')]) },
  { id: 'sc-flower', name: 'Flower', cat: 'scene', build: () => g('Flower', {}, [ell('Middle', 0, -60, 22, 22, '#ffd23f'), g('Petals', { x: 0, y: -60 }, [0, 60, 120, 180, 240, 300].map((a) => ell('Petal', 0, 0, 18, 28, '#ff7eb3', { rotation: a, ay: 16 }))), line('Stem', [[0, -50], [4, -20], [0, 10]], '#3f9b48', 5), ell('Leaf', 12, -18, 22, 10, '#3f9b48', { rotation: -30 })]) },
  { id: 'sc-grass', name: 'Grass', cat: 'scene', build: () => poly('Grass', [[-50, 0], [-40, -30], [-32, 0], [-20, -44], [-10, 0], [0, -36], [10, 0], [22, -48], [32, 0], [42, -28], [50, 0]], '#56b84d') },
  { id: 'sc-rock', name: 'Rock', cat: 'scene', build: (s) => shape('Rock', [[-50, 20], [-44, -14], [-14, -36], [22, -32], [50, -6], [54, 20]], '#9aa0a8', o3(s)) },
  { id: 'sc-mountains', name: 'Mountains', cat: 'scene', build: (s) => g('Mountains', {}, [poly('Snow', [[-60, -126], [-40, -160], [-20, -126], [-32, -118], [-40, -130], [-50, -116]], '#ffffff'), poly('Mountain', [[-160, 0], [-40, -160], [80, 0]], '#7d8fa8', o3(s)), poly('Mountain 2', [[-20, 0], [90, -110], [200, 0]], '#9aaabd', o3(s))]) },
  { id: 'sc-cloud', name: 'Cloud', cat: 'scene', build: () => g('Cloud', {}, [ell('Puff', 0, 0, 160, 60, '#ffffff'), ell('Puff', -40, -18, 80, 70, '#ffffff'), ell('Puff', 30, -26, 90, 80, '#ffffff')]) },
  { id: 'sc-sun', name: 'Sun', cat: 'scene', build: () => g('Sun', {}, [ell('Sun', 0, 0, 90, 90, '#ffd23f'), star('Rays', 0, 0, 160, 160, 14, 0.65, '#ffb627')]) },
  { id: 'sc-moon', name: 'Moon', cat: 'scene', build: () => shape('Moon', [[10, -50], [-24, -38], [-44, 0], [-24, 38], [10, 50], [-8, 24], [-14, 0], [-8, -24]], '#ffe9a8') },
  { id: 'sc-rainbow', name: 'Rainbow', cat: 'scene', build: () => g('Rainbow', {}, ['#ff5a5a', '#ffb627', '#ffe14d', '#6fcf5f', '#4aa3ff', '#8e6cff'].map((c, i) => line('Band', Array.from({ length: 19 }, (_, j): Pt2 => { const a = Math.PI + (j / 18) * Math.PI, r = 120 - i * 12; return [Math.cos(a) * r, Math.sin(a) * r]; }), c, 12))) },
  { id: 'sc-star', name: 'Star', cat: 'scene', build: (s) => star('Star', 0, 0, 80, 80, 5, 0.45, GOLD, o3(s)) },
  { id: 'sc-house', name: 'House', cat: 'scene', build: (s) => g('House', {}, [rect('Door', -24, 34, 30, 52, 4, '#8d5a3b', o3(s)), rect('Window', 30, 10, 34, 30, 4, '#bfe6ff', o3(s)), poly('Roof', [[-90, -30], [0, -100], [90, -30]], '#d9534f', o3(s)), rect('Wall', 0, 20, 150, 120, 4, '#ffe0b2', o3(s))]) },
  { id: 'sc-fence', name: 'Fence', cat: 'scene', build: (s) => g('Fence', {}, [...[-60, -20, 20, 60].map((x, i) => poly('Board ' + (i + 1), [[x - 14, 0], [x - 14, -70], [x, -84], [x + 14, -70], [x + 14, 0]], '#f2f2f2', o3(s))), rect('Rail', 0, -50, 170, 12, 2, '#e0e0e0', o3(s)), rect('Rail 2', 0, -18, 170, 12, 2, '#e0e0e0', o3(s))]) },
  { id: 'sc-window', name: 'Window', cat: 'scene', build: (s) => g('Window', {}, [rect('Bar', 0, 0, 6, 100, 0, '#ffffff'), rect('Bar 2', 0, 0, 100, 6, 0, '#ffffff'), rect('Glass', 0, 0, 100, 100, 4, '#bfe6ff', { stroke: '#ffffff', strokeWidth: 8 }), rect('Frame', 0, 0, 116, 116, 6, '#8d5a3b', o3(s)), rect('Sill', 0, 62, 132, 12, 3, '#a06b45', o3(s))]) },
  { id: 'sc-door', name: 'Door', cat: 'scene', build: (s) => g('Door', {}, [ell('Knob', 26, 6, 12, 12, GOLD, o3(s)), rect('Panel', 0, -40, 56, 50, 4, shade('#8d5a3b', 0.15)), rect('Panel 2', 0, 34, 56, 60, 4, shade('#8d5a3b', 0.15)), rect('Door', 0, 0, 84, 170, 6, '#8d5a3b', o3(s))]) },
  { id: 'sc-table', name: 'Table', cat: 'scene', build: (s) => g('Table', {}, [rect('Top', 0, -60, 200, 16, 4, '#b07a45', o3(s)), rect('Leg', -84, 0, 14, 110, 3, '#8d5a3b', o3(s)), rect('Leg 2', 84, 0, 14, 110, 3, '#8d5a3b', o3(s))]) },
  { id: 'sc-chair', name: 'Chair', cat: 'scene', build: (s) => g('Chair', {}, [rect('Seat', 0, 0, 80, 14, 4, '#d9534f', o3(s)), rect('Back', -34, -50, 12, 100, 4, '#b04440', o3(s)), rect('Leg', -32, 40, 10, 70, 3, '#8d5a3b', o3(s)), rect('Leg 2', 32, 40, 10, 70, 3, '#8d5a3b', o3(s))]) },
  { id: 'sc-car', name: 'Car', cat: 'scene', hint: 'The wheels are their own parts: key Rotation to roll them', build: (s) => g('Car', {}, [
    g('Wheel R', { x: 56, y: 30 }, [ell('Hub', 0, 0, 14, 14, '#c9cdd3'), rect('Spoke', 0, 0, 30, 4, 2, '#9aa0a8'), ell('Tyre', 0, 0, 40, 40, '#2a2a33', o3(s))]),
    g('Wheel L', { x: -56, y: 30 }, [ell('Hub', 0, 0, 14, 14, '#c9cdd3'), rect('Spoke', 0, 0, 30, 4, 2, '#9aa0a8'), ell('Tyre', 0, 0, 40, 40, '#2a2a33', o3(s))]),
    ell('Light', 94, 4, 10, 14, '#fff27a'), rect('Window', 22, -38, 44, 30, 6, '#bfe6ff', o3(s)), rect('Window 2', -28, -38, 44, 30, 6, '#bfe6ff', o3(s)),
    solid('Body', s, [rect('Bottom', 0, 6, 200, 50, 18, '#e8434f'), shape('Top', [[-70, -14], [-50, -60], [50, -60], [76, -14]], '#e8434f')]),
  ]) },
  { id: 'sc-ball', name: 'Ball', cat: 'scene', build: (s) => g('Ball', {}, [ell('Shine', -12, -14, 14, 10, '#ffffff', { opacity: 0.7 }), line('Stripe', [[-30, -8], [0, 4], [30, -8]], '#ffffff', 6), ell('Ball', 0, 0, 64, 64, '#ff5a5a', o3(s))]) },
  { id: 'sc-balloon', name: 'Balloon', cat: 'scene', build: (s) => g('Balloon', {}, [ell('Shine', -12, -66, 10, 16, '#ffffff', { opacity: 0.6 }), poly('Knot', [[-5, -16], [5, -16], [0, -24]], '#e8343e'), ell('Balloon', 0, -60, 64, 76, '#e8343e', o3(s)), line('String', [[0, -16], [-6, 20], [4, 50], [-2, 80]], s.line, 2)]) },
  { id: 'sc-gift', name: 'Gift', cat: 'scene', build: (s) => g('Gift', {}, [ell('Bow R', 14, -46, 26, 16, GOLD, { rotation: -20, ...o3(s) }), ell('Bow L', -14, -46, 26, 16, GOLD, { rotation: 20, ...o3(s) }), rect('Ribbon', 0, 0, 14, 80, 0, GOLD), rect('Lid', 0, -30, 96, 22, 4, shade(s.main, -0.15), o3(s)), rect('Box', 0, 4, 84, 64, 4, s.main, o3(s))]) },
  { id: 'sc-lamp', name: 'Street lamp', cat: 'scene', build: (s) => g('Lamp', {}, [ell('Glow', 0, -200, 60, 60, '#fff27a', { opacity: 0.35 }), rect('Light', 0, -196, 26, 28, 6, '#fff27a', o3(s)), poly('Hood', [[-22, -210], [22, -210], [0, -232]], '#3a4256', o3(s)), rect('Post', 0, -90, 10, 190, 3, '#3a4256', o3(s)), rect('Base', 0, 0, 34, 14, 4, '#3a4256', o3(s))]) },
  { id: 'sc-ground', name: 'Ground', cat: 'scene', build: () => g('Ground', {}, [rect('Grass top', 0, -40, 900, 14, 7, '#6fcf5f'), rect('Ground', 0, 0, 900, 90, 0, '#7a5a3a')]) },
];

/** A part's layers (front first, each group before what is in it), its root group first; positions relative to the root. */
function layersOf(root: N, name: string): Layer[] {
  const out: Layer[] = [];
  const walk = (n: N, parent: Layer | null): Layer => {
    const L = mkLayer(n.type, { x: 0, y: 0, ...n.props }, n.name);
    if (parent) L.parent = parent.id;
    out.push(L);
    const kids = (n.kids ?? []).map((k) => walk(k, L));
    if (n.type === 'group' && n.show) L.props.swap = kids.find((k) => k.name === n.show)?.id ?? kids[0]?.id ?? '';
    return L;
  };
  // the part is always one group placed at 0, 0 (a single shape, or a group moved or turned, gets one round it), named after the part
  const P = root.props, moved = !!(P.x || P.y || P.rotation || (P.scaleX ?? 1) !== 1 || (P.scaleY ?? 1) !== 1);
  walk(root.type === 'group' && !moved ? { ...root, name } : g(name, {}, [root]), null);
  return out;
}

/** A part's layers (front first, each group before what is in it), its root group first; positions relative to the root. */
export function buildPart(def: PartDef, s: PartStyle): Layer[] {
  const front = def.build(s), back = def.back?.(s);
  return layersOf(back ? g(def.name, {}, [front, back]) : front, def.name);
}

/** A part in two: what goes in front of a face and what goes behind it (null when nothing does). */
export function buildPartSplit(def: PartDef, s: PartStyle): { front: Layer[]; back: Layer[] | null } {
  if (!def.back) return { front: buildPart(def, s), back: null };
  return { front: layersOf(def.build(s), def.name), back: layersOf(def.back(s), def.name + ' (back)') };
}
