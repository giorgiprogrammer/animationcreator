import { mkLayer } from './model';
import type { Layer, LayerProps, LayerType, Pt2 } from './types';

/*
 * Ready-made parts: eyes, mouths, noses, brows, heads, hair, hands, whole characters, speech bubbles,
 * effects and scenery, drawn from plain shapes so everything stays editable. A part is a group placed
 * where it is dropped. Eyes and mouths come as swap groups: eyes that blink, a mouth that lip sync
 * can drive. Characters come rigged: groups with their pivots at the joints.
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

export type PartCat = 'char' | 'eyes' | 'mouth' | 'nose' | 'brows' | 'head' | 'hair' | 'hands' | 'bubble' | 'fx' | 'scene';
export const PART_CATS: [PartCat, string][] = [
  ['char', 'Characters'], ['eyes', 'Eyes'], ['mouth', 'Mouths'], ['nose', 'Noses'], ['brows', 'Brows'], ['head', 'Heads'],
  ['hair', 'Hair'], ['hands', 'Hands'], ['bubble', 'Speech'], ['fx', 'Effects'], ['scene', 'Scenery'],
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

export interface PartDef {
  id: string;
  name: string;
  cat: PartCat;
  /** what it is for, shown on hover */
  hint?: string;
  build: (s: PartStyle) => N;
}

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
const line = (name: string, pts: Pt2[], stroke: string, width: number, more: Partial<LayerProps> = {}): N => ({ type: 'path', name, props: { x: 0, y: 0, pts, closed: false, smooth: true, fill: stroke, stroke, strokeWidth: width, ...more } });
const text = (name: string, x: number, y: number, t: string, size: number, fill: string, weight = 800): N => ({ type: 'text', name, props: { x, y, text: t, fontSize: size, fontWeight: weight, fill, strokeWidth: 0 } });
const star = (name: string, x: number, y: number, w: number, h: number, points: number, inner: number, fill: string, more: Partial<LayerProps> = {}): N => ({ type: 'star', name, props: { x, y, w, h, points, inner, fill, strokeWidth: 0, ...more } });
/** `n` moved to (x, y), its other settings kept. */
const at = (n: N, x: number, y: number): N => ({ ...n, props: { ...n.props, x, y } });
const lw = (s: PartStyle, w = 3) => (s.outline ? w : 0);
/** An outline round the whole of a shape made of overlapping pieces: dark copies, a little bigger, behind. */
function solid(name: string, s: PartStyle, pieces: N[], props: Partial<LayerProps> = {}): N {
  if (!s.outline) return g(name, props, pieces);
  const back = pieces.map((p): N => ({ ...p, name: p.name + ' line', props: { ...p.props, fill: s.line, stroke: s.line, strokeWidth: 6 } }));
  return g(name, props, [...pieces, g(name + ' outline', {}, back)]);
}
/** A pair, mirrored left and right of the middle (`one` is drawn as the right-hand one, centred on 0). */
const pair = (name: string, dx: number, one: (side: 1 | -1) => N, props: Partial<LayerProps> = {}): N =>
  g(name, props, [at(one(1), dx, one(1).props.y ?? 0), at(one(-1), -dx, one(-1).props.y ?? 0)]);

/* ---------- eyes ---------- */

function roundEye(s: PartStyle, big = false): (side: 1 | -1) => N {
  const W = big ? 44 : 34, H = big ? 54 : 40;
  return () => g('Eye', {}, [
    ell('Shine', -W * 0.12, -H * 0.16, W * 0.24, W * 0.24, '#ffffff'),
    ...(big ? [ell('Shine 2', W * 0.14, H * 0.14, W * 0.11, W * 0.11, '#ffffff')] : []),
    ell('Pupil', 0, H * 0.08, W * 0.32, H * 0.34, '#15121a'),
    ell('Iris', 0, H * 0.08, W * 0.64, H * 0.66, s.main),
    ell('White', 0, 0, W, H, '#ffffff', { stroke: s.line, strokeWidth: lw(s) }),
  ]);
}
const halfEye = (s: PartStyle, W: number, H: number) => () => g('Eye', {}, [
  line('Lid', [[-W / 2, 0], [0, -2], [W / 2, 0]], s.line, 4),
  ell('Pupil', 0, H * 0.18, W * 0.5, H * 0.32, '#15121a'),
  ell('White', 0, H * 0.18, W, H * 0.5, '#ffffff', { stroke: s.line, strokeWidth: lw(s) }),
]);
const shutEye = (s: PartStyle, W: number) => () => line('Eye', [[-W / 2, 0], [0, W * 0.22], [W / 2, 0]], s.line, 4);

/** A pair of eyes that can blink: a swap group (Open, Half, Closed); key its part to blink. */
function blinkEyes(s: PartStyle, kind: 'round' | 'big' | 'dot'): N {
  const W = kind === 'big' ? 44 : kind === 'dot' ? 14 : 34, H = kind === 'big' ? 54 : kind === 'dot' ? 18 : 40, dx = kind === 'big' ? 34 : kind === 'dot' ? 24 : 28;
  const open = kind === 'dot'
    ? pair('Open', dx, () => g('Eye', {}, [ell('Shine', -2, -4, 5, 5, '#ffffff'), ell('Dot', 0, 0, W, H, '#15121a')]))
    : pair('Open', dx, roundEye(s, kind === 'big'));
  return swapG('Eyes', {}, [open, pair('Half', dx, halfEye(s, W, H)), pair('Closed', dx, shutEye(s, W))], 'Open');
}

/* ---------- mouths ---------- */

const DARK_MOUTH = '#6e2232', TONGUE = '#ee7b8c';
const openMouth = (s: PartStyle, w: number, h: number, teeth = true): N => g('Open', {}, [
  ...(teeth ? [rect('Teeth', 0, -h * 0.32, w * 0.6, h * 0.22, 3, '#ffffff')] : []),
  ell('Tongue', 0, h * 0.25, w * 0.5, h * 0.4, TONGUE),
  shape('Mouth', [[-w / 2, -h * 0.4], [0, -h * 0.45], [w / 2, -h * 0.4], [w * 0.3, h * 0.3], [0, h / 2], [-w * 0.3, h * 0.3]], DARK_MOUTH, { stroke: s.line, strokeWidth: lw(s) }),
]);
const smileLine = (s: PartStyle, w: number, name = 'Smile') => line(name, [[-w / 2, -w * 0.1], [0, w * 0.18], [w / 2, -w * 0.1]], s.line, 4);

/** A mouth for lip sync: Closed, Oh, Open (and Smile to rest on). The lip sync button picks these by name. */
function talkMouth(s: PartStyle): N {
  return swapG('Mouth', {}, [
    smileLine(s, 40),
    line('Closed', [[-16, 0], [0, 3], [16, 0]], s.line, 4),
    g('Oh', {}, [ell('Tongue', 0, 6, 10, 7, TONGUE), ell('Mouth', 0, 0, 20, 24, DARK_MOUTH, { stroke: s.line, strokeWidth: lw(s) })]),
    openMouth(s, 40, 30),
  ], 'Smile');
}

/* ---------- characters ---------- */

function kid(s: PartStyle): N {
  const shirt = s.main, pants = shade(s.main, -0.55), shoe = '#2a2a33', o = { stroke: s.line, strokeWidth: lw(s) };
  const arm = (side: 1 | -1): N => g(side > 0 ? 'Right arm' : 'Left arm', { x: 54 * side, y: -60 }, [
    g(side > 0 ? 'Forearm R' : 'Forearm L', { x: 0, y: 58 }, [
      ell('Hand', 0, 54, 28, 28, s.skin, o),
      rect('Lower arm', 0, 0, 20, 56, 10, s.skin, { ay: -28, ...o }),
    ]),
    rect('Upper arm', 0, 0, 24, 66, 12, shirt, { ay: -33, ...o }),
  ]);
  const leg = (side: 1 | -1): N => g(side > 0 ? 'Right leg' : 'Left leg', { x: 24 * side, y: 66 }, [
    ell('Shoe', 8 * side, 92, 40, 20, shoe, o),
    rect('Leg', 0, 0, 30, 92, 13, pants, { ay: -46, ...o }),
  ]);
  return g('Kid', {}, [
    arm(1),
    g('Head', { x: 0, y: -80 }, [
      shape('Hair', [[-52, -78], [-30, -104], [6, -110], [40, -100], [56, -74], [40, -84], [12, -78], [-20, -84]], s.hair, o),
      g('Face parts', { x: 0, y: -50 }, [
        at(blinkEyes(s, 'round'), 0, -10),
        ell('Nose', 0, 12, 12, 9, shade(s.skin, -0.18)),
        at(talkMouth(s), 0, 32),
        ell('Cheek R', 38, 18, 18, 10, '#ff8a9a', { opacity: 0.45 }),
        ell('Cheek L', -38, 18, 18, 10, '#ff8a9a', { opacity: 0.45 }),
      ]),
      ell('Face', 0, -50, 116, 120, s.skin, o),
      ell('Ear R', 58, -48, 22, 30, s.skin, o),
      ell('Ear L', -58, -48, 22, 30, s.skin, o),
      rect('Neck', 0, 4, 26, 24, 8, shade(s.skin, -0.1)),
    ]),
    rect('Body', 0, 0, 100, 140, 34, shirt, o),
    arm(-1),
    leg(1),
    leg(-1),
  ]);
}

function blob(s: PartStyle): N {
  const o = { stroke: s.line, strokeWidth: lw(s) };
  const arm = (side: 1 | -1): N => g(side > 0 ? 'Right arm' : 'Left arm', { x: 66 * side, y: 0 }, [ell('Arm', 16 * side, 10, 40, 22, s.main, { ...o, rotation: 30 * side })]);
  return g('Blob', {}, [
    arm(1),
    g('Face', { x: 0, y: -14 }, [at(blinkEyes(s, 'big'), 0, -16), at(talkMouth(s), 0, 32)]),
    shape('Body', [[0, -86], [56, -66], [80, 0], [66, 60], [0, 76], [-66, 60], [-80, 0], [-56, -66]], shade(s.main, 0.25), o),
    arm(-1),
    ell('Foot R', 34, 74, 40, 22, shade(s.main, -0.25), o),
    ell('Foot L', -34, 74, 40, 22, shade(s.main, -0.25), o),
  ]);
}

function cat(s: PartStyle): N {
  const fur = s.hair, o = { stroke: s.line, strokeWidth: lw(s) };
  return g('Cat', {}, [
    g('Head', { x: 0, y: -60 }, [
      g('Face parts', { x: 0, y: -40 }, [
        blinkEyes({ ...s, main: '#7bd36b' }, 'round'),
        shape('Nose', [[-6, 18], [6, 18], [0, 25]], '#ff8fa3', { smooth: false }),
        line('Mouth', [[-10, 30], [-4, 34], [0, 28], [4, 34], [10, 30]], s.line, 3),
        line('Whiskers R', [[24, 26], [56, 20]], s.line, 2),
        line('Whiskers R2', [[24, 32], [56, 34]], s.line, 2),
        line('Whiskers L', [[-24, 26], [-56, 20]], s.line, 2),
        line('Whiskers L2', [[-24, 32], [-56, 34]], s.line, 2),
      ]),
      ell('Face', 0, -36, 120, 100, fur, o),
      shape('Ear R', [[22, -70], [54, -108], [56, -56]], fur, { ...o, smooth: false }),
      shape('Ear L', [[-22, -70], [-54, -108], [-56, -56]], fur, { ...o, smooth: false }),
    ]),
    ell('Paw R', 26, 66, 30, 20, shade(fur, 0.2), o),
    ell('Paw L', -26, 66, 30, 20, shade(fur, 0.2), o),
    ell('Body', 0, 20, 110, 110, fur, o),
    g('Tail', { x: 50, y: 50, rotation: 0 }, [line('Tail', [[0, 0], [40, -10], [56, -50], [44, -80]], fur, 14)]),
  ]);
}

/* ---------- hands (a closed fist and fingers, as one outlined shape) ---------- */

const finger = (x: number, y: number, len: number, rot: number, fill: string, w = 13): N => rect('Finger', x, y, w, len, w / 2, fill, { rotation: rot, ay: len / 2 - w / 2 });
const fistBase = (s: PartStyle): N[] => [
  rect('Palm', 0, 0, 50, 44, 18, s.skin),
];
function hand(s: PartStyle, kind: 'open' | 'fist' | 'point' | 'thumb' | 'peace'): N {
  const k = s.skin, P: N[] = [];
  if (kind === 'open') {
    P.push(finger(-16, -10, 36, -14, k), finger(-5, -12, 40, -4, k), finger(7, -12, 38, 6, k), finger(18, -8, 30, 16, k), finger(-20, 4, 30, -62, k), ell('Palm', 0, 0, 52, 46, k));
  } else {
    P.push(...fistBase(s));
    if (kind === 'point') P.push(finger(-12, -14, 44, 0, k));
    if (kind === 'peace') P.push(finger(-12, -14, 42, -10, k), finger(4, -14, 42, 10, k));
    if (kind === 'thumb') P.push(finger(-20, -10, 40, -8, k, 15));
    else P.push(finger(-22, 4, 26, -70, k));
  }
  const creases = kind === 'open' ? [] : [line('Crease', [[-6, -6], [18, -6]], shade(k, -0.35), 2.5), line('Crease 2', [[-6, 6], [18, 6]], shade(k, -0.35), 2.5)];
  return g('Hand', {}, [...creases, solid('Shape', s, P)]);
}

/* ---------- the catalogue ---------- */

const o3 = (s: PartStyle) => ({ stroke: s.line, strokeWidth: lw(s) });

export const PARTS: PartDef[] = [
  // characters
  { id: 'kid', name: 'Kid', cat: 'char', hint: 'A rigged kid: arms, elbows, legs and head turn at their joints; eyes blink, the mouth lip-syncs', build: kid },
  { id: 'blob', name: 'Blob', cat: 'char', hint: 'A round creature: big blinking eyes, a talking mouth, arms that wave', build: blob },
  { id: 'cat', name: 'Cat', cat: 'char', hint: 'A cat: the head and tail turn at their pivots; eyes blink', build: cat },

  // eyes
  { id: 'eyes-round', name: 'Round eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'round') },
  { id: 'eyes-big', name: 'Big shiny eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'big') },
  { id: 'eyes-dot', name: 'Dot eyes', cat: 'eyes', hint: 'A swap group: key it to Half / Closed to blink', build: (s) => blinkEyes(s, 'dot') },
  { id: 'eyes-happy', name: 'Happy eyes', cat: 'eyes', build: (s) => pair('Happy eyes', 28, () => line('Eye', [[-14, 6], [0, -8], [14, 6]], s.line, 5)) },
  { id: 'eyes-angry', name: 'Angry eyes', cat: 'eyes', build: (s) => pair('Angry eyes', 28, (side) => g('Eye', {}, [line('Brow', [[-18 * side, -30], [16 * side, -18]], s.line, 6), ...roundEye(s)(side).kids!])) },
  { id: 'eyes-sad', name: 'Sad eyes', cat: 'eyes', build: (s) => pair('Sad eyes', 28, (side) => g('Eye', {}, [line('Brow', [[-16 * side, -20], [14 * side, -32]], s.line, 5), ...roundEye(s)(side).kids!])) },
  { id: 'eyes-surprised', name: 'Surprised eyes', cat: 'eyes', build: (s) => pair('Surprised eyes', 30, () => g('Eye', {}, [ell('Pupil', 0, 0, 9, 9, '#15121a'), ell('White', 0, 0, 40, 44, '#ffffff', o3(s))])) },
  { id: 'eyes-sleepy', name: 'Sleepy eyes', cat: 'eyes', build: (s) => pair('Sleepy eyes', 28, halfEye(s, 34, 40)) },

  // mouths
  { id: 'mouth-talk', name: 'Talking mouth', cat: 'mouth', hint: 'For lip sync: a swap group with Closed, Oh, Open and Smile. Select it, then Lip sync on a sound', build: talkMouth },
  { id: 'mouth-smile', name: 'Smile', cat: 'mouth', build: (s) => smileLine(s, 44) },
  { id: 'mouth-grin', name: 'Big grin', cat: 'mouth', build: (s) => g('Grin', {}, [rect('Teeth', 0, -9, 40, 9, 3, '#ffffff'), shape('Mouth', [[-30, -12], [30, -12], [16, 12], [0, 18], [-16, 12]], DARK_MOUTH, o3(s))]) },
  { id: 'mouth-laugh', name: 'Laugh', cat: 'mouth', build: (s) => openMouth(s, 50, 40) },
  { id: 'mouth-sad', name: 'Sad', cat: 'mouth', build: (s) => line('Sad', [[-20, 6], [0, -6], [20, 6]], s.line, 4) },
  { id: 'mouth-o', name: 'Oh!', cat: 'mouth', build: (s) => g('Oh', {}, [ell('Tongue', 0, 7, 12, 8, TONGUE), ell('Mouth', 0, 0, 24, 30, DARK_MOUTH, o3(s))]) },
  { id: 'mouth-tongue', name: 'Tongue out', cat: 'mouth', build: (s) => g('Tongue out', {}, [line('Mouth', [[-20, -4], [0, 4], [20, -4]], s.line, 4), shape('Tongue', [[-9, 0], [9, 0], [8, 14], [0, 18], [-8, 14]], TONGUE, o3(s))]) },
  { id: 'mouth-flat', name: 'Flat', cat: 'mouth', build: (s) => line('Flat', [[-16, 0], [16, 0]], s.line, 4, { smooth: false }) },
  { id: 'mouth-smirk', name: 'Smirk', cat: 'mouth', build: (s) => line('Smirk', [[-16, 2], [6, 4], [18, -6]], s.line, 4) },
  { id: 'mouth-wavy', name: 'Worried', cat: 'mouth', build: (s) => line('Worried', [[-20, 2], [-10, -3], [0, 2], [10, -3], [20, 2]], s.line, 4) },

  // noses
  { id: 'nose-dot', name: 'Dot', cat: 'nose', build: (s) => ell('Nose', 0, 0, 12, 9, shade(s.skin, -0.25)) },
  { id: 'nose-round', name: 'Round', cat: 'nose', build: (s) => g('Nose', {}, [ell('Shine', -4, -4, 6, 5, '#ffffff', { opacity: 0.6 }), ell('Nose', 0, 0, 26, 22, shade(s.skin, -0.12), o3(s))]) },
  { id: 'nose-button', name: 'Button', cat: 'nose', build: (s) => g('Nose', {}, [ell('Nostril R', 5, 2, 4, 3, shade(s.skin, -0.45)), ell('Nostril L', -5, 2, 4, 3, shade(s.skin, -0.45)), line('Tip', [[-9, 0], [0, 7], [9, 0]], shade(s.skin, -0.3), 2.5)]) },
  { id: 'nose-line', name: 'Line', cat: 'nose', build: (s) => line('Nose', [[2, -16], [-6, 6], [4, 8]], shade(s.skin, -0.4), 3, { smooth: false }) },
  { id: 'nose-long', name: 'Long', cat: 'nose', build: (s) => ell('Nose', 0, 0, 20, 38, shade(s.skin, -0.1), o3(s)) },
  { id: 'nose-clown', name: 'Clown', cat: 'nose', build: (s) => g('Nose', {}, [ell('Shine', -5, -5, 7, 6, '#ffffff', { opacity: 0.8 }), ell('Nose', 0, 0, 28, 28, '#e8343e', o3(s))]) },

  // brows
  { id: 'brows-normal', name: 'Normal', cat: 'brows', build: (s) => pair('Brows', 28, () => line('Brow', [[-14, 2], [0, -4], [14, 1]], s.hair, 6)) },
  { id: 'brows-angry', name: 'Angry', cat: 'brows', build: (s) => pair('Brows', 26, (side) => line('Brow', [[-14 * side, 8], [14 * side, -4]], s.hair, 7, { smooth: false })) },
  { id: 'brows-worried', name: 'Worried', cat: 'brows', build: (s) => pair('Brows', 26, (side) => line('Brow', [[-14 * side, -6], [14 * side, 6]], s.hair, 6, { smooth: false })) },
  { id: 'brows-raised', name: 'Raised', cat: 'brows', build: (s) => pair('Brows', 28, () => line('Brow', [[-14, 4], [0, -8], [14, 4]], s.hair, 6)) },
  { id: 'brows-thick', name: 'Thick', cat: 'brows', build: (s) => pair('Brows', 28, (side) => rect('Brow', 0, 0, 30, 10, 5, s.hair, { rotation: -6 * side })) },

  // heads
  { id: 'head-round', name: 'Round head', cat: 'head', build: (s) => g('Head', {}, [ell('Face', 0, 0, 130, 136, s.skin, o3(s)), ell('Ear R', 64, 4, 24, 34, s.skin, o3(s)), ell('Ear L', -64, 4, 24, 34, s.skin, o3(s))]) },
  { id: 'head-oval', name: 'Oval head', cat: 'head', build: (s) => g('Head', {}, [ell('Face', 0, 0, 112, 150, s.skin, o3(s)), ell('Ear R', 55, 4, 20, 32, s.skin, o3(s)), ell('Ear L', -55, 4, 20, 32, s.skin, o3(s))]) },
  { id: 'head-square', name: 'Square head', cat: 'head', build: (s) => g('Head', {}, [rect('Face', 0, 0, 130, 136, 40, s.skin, o3(s)), ell('Ear R', 66, 4, 22, 32, s.skin, o3(s)), ell('Ear L', -66, 4, 22, 32, s.skin, o3(s))]) },
  { id: 'head-pear', name: 'Chubby head', cat: 'head', build: (s) => g('Head', {}, [shape('Face', [[0, -70], [46, -56], [64, 0], [56, 52], [0, 72], [-56, 52], [-64, 0], [-46, -56]], s.skin, o3(s))]) },
  { id: 'head-cheeks', name: 'Blush cheeks', cat: 'head', hint: 'Pink cheeks to put on a face', build: () => pair('Cheeks', 40, () => ell('Cheek', 0, 0, 24, 13, '#ff7f93', { opacity: 0.5 })) },

  // hair (sits over the top of a head about 130 wide)
  { id: 'hair-short', name: 'Short', cat: 'hair', build: (s) => shape('Hair', [[-66, 6], [-60, -40], [-24, -68], [24, -70], [60, -44], [68, 6], [52, -18], [20, -30], [-16, -24], [-46, -14]], s.hair, o3(s)) },
  { id: 'hair-spiky', name: 'Spiky', cat: 'hair', build: (s) => shape('Hair', [[-66, 4], [-70, -40], [-50, -40], [-48, -84], [-22, -58], [-4, -96], [12, -60], [40, -88], [42, -50], [70, -50], [66, 4], [40, -24], [0, -30], [-40, -22]], s.hair, { ...o3(s), smooth: false }) },
  { id: 'hair-bob', name: 'Bob', cat: 'hair', build: (s) => shape('Hair', [[-74, 60], [-78, -20], [-52, -66], [0, -80], [52, -66], [78, -20], [74, 60], [52, 56], [56, -10], [30, -36], [-24, -28], [-54, -6], [-52, 56]], s.hair, o3(s)) },
  { id: 'hair-curly', name: 'Curly', cat: 'hair', build: (s) => solid('Hair', s, [[-54, -10], [-44, -46], [-14, -66], [20, -66], [48, -44], [58, -8], [0, -40]].map(([x, y], i) => ell('Curl ' + (i + 1), x, y, i === 6 ? 90 : 46, i === 6 ? 50 : 44, s.hair))) },
  { id: 'hair-pony', name: 'Ponytail', cat: 'hair', build: (s) => g('Hair', {}, [shape('Hair', [[-66, 4], [-58, -44], [-20, -70], [26, -70], [62, -42], [68, 4], [46, -24], [0, -36], [-44, -22]], s.hair, o3(s)), ell('Tie', 66, -40, 14, 14, s.main, o3(s)), shape('Tail', [[64, -50], [104, -30], [112, 30], [92, 60], [86, 10], [70, -24]], s.hair, o3(s))]) },
  { id: 'hair-tuft', name: 'Tuft', cat: 'hair', build: (s) => g('Hair', {}, [line('Strand', [[0, -60], [-6, -84], [8, -98]], s.hair, 5), line('Strand 2', [[4, -60], [14, -82], [30, -86]], s.hair, 5), line('Strand 3', [[-4, -60], [-20, -76], [-30, -72]], s.hair, 5)]) },
  { id: 'hair-long', name: 'Long (back)', cat: 'hair', hint: 'Long hair behind the head: put it below the face in the Layers panel', build: (s) => shape('Hair back', [[-70, -40], [-40, -80], [40, -80], [70, -40], [80, 60], [70, 130], [30, 110], [0, 130], [-30, 110], [-70, 130], [-80, 60]], s.hair, o3(s)) },

  // hands
  { id: 'hand-open', name: 'Open hand', cat: 'hands', build: (s) => hand(s, 'open') },
  { id: 'hand-fist', name: 'Fist', cat: 'hands', build: (s) => hand(s, 'fist') },
  { id: 'hand-point', name: 'Pointing', cat: 'hands', build: (s) => hand(s, 'point') },
  { id: 'hand-thumb', name: 'Thumbs up', cat: 'hands', build: (s) => hand(s, 'thumb') },
  { id: 'hand-peace', name: 'Peace', cat: 'hands', build: (s) => hand(s, 'peace') },

  // speech
  { id: 'bubble-say', name: 'Speech bubble', cat: 'bubble', hint: 'Double-click the text in the Layers panel (or select it) to change what it says', build: (s) => g('Speech', {}, [text('Text', 0, -4, 'Hello!', 30, s.line), solid('Bubble', s, [ell('Bubble', 0, 0, 200, 110, '#ffffff'), shape('Tail', [[-40, 40], [-70, 82], [-6, 50]], '#ffffff', { smooth: false })])]) },
  { id: 'bubble-think', name: 'Thought', cat: 'bubble', build: (s) => g('Thought', {}, [text('Text', 0, -6, 'Hmm…', 28, s.line), solid('Cloud', s, [ell('Puff', 0, 0, 170, 90, '#ffffff'), ell('Puff', -60, -26, 80, 64, '#ffffff'), ell('Puff', 50, -30, 90, 70, '#ffffff'), ell('Puff', -66, 22, 70, 54, '#ffffff'), ell('Puff', 64, 22, 74, 56, '#ffffff')]), ell('Dot', -70, 76, 22, 18, '#ffffff', o3(s)), ell('Dot 2', -90, 100, 13, 11, '#ffffff', o3(s))]) },
  { id: 'bubble-shout', name: 'Shout', cat: 'bubble', build: (s) => g('Shout', {}, [text('Text', 0, 2, 'WOW!', 34, s.line, 900), star('Burst', 0, 0, 220, 140, 14, 0.72, '#fff27a', o3(s))]) },
  { id: 'bubble-box', name: 'Caption', cat: 'bubble', build: (s) => g('Caption', {}, [text('Text', 0, 0, 'Meanwhile…', 24, s.line, 700), rect('Box', 0, 0, 220, 50, 6, '#fff6d8', o3(s))]) },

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

  // scenery
  { id: 'sc-tree', name: 'Tree', cat: 'scene', build: (s) => g('Tree', {}, [solid('Crown', s, [ell('Leaves', 0, -110, 130, 110, '#4caf50'), ell('Leaves', -50, -80, 90, 80, '#4caf50'), ell('Leaves', 50, -80, 90, 80, '#4caf50'), ell('Leaves', 0, -160, 90, 80, '#4caf50')]), rect('Trunk', 0, -20, 30, 100, 8, '#8d5a3b', o3(s))]) },
  { id: 'sc-cloud', name: 'Cloud', cat: 'scene', build: () => g('Cloud', {}, [ell('Puff', 0, 0, 160, 60, '#ffffff'), ell('Puff', -40, -18, 80, 70, '#ffffff'), ell('Puff', 30, -26, 90, 80, '#ffffff')]) },
  { id: 'sc-sun', name: 'Sun', cat: 'scene', build: () => g('Sun', {}, [ell('Sun', 0, 0, 90, 90, '#ffd23f'), star('Rays', 0, 0, 160, 160, 14, 0.65, '#ffb627')]) },
  { id: 'sc-moon', name: 'Moon', cat: 'scene', build: () => shape('Moon', [[10, -50], [-24, -38], [-44, 0], [-24, 38], [10, 50], [-8, 24], [-14, 0], [-8, -24]], '#ffe9a8') },
  { id: 'sc-flower', name: 'Flower', cat: 'scene', build: () => g('Flower', {}, [ell('Middle', 0, -60, 22, 22, '#ffd23f'), g('Petals', { x: 0, y: -60 }, [0, 60, 120, 180, 240, 300].map((a) => ell('Petal', 0, 0, 18, 28, '#ff7eb3', { rotation: a, ay: 16 }))), line('Stem', [[0, -50], [4, -20], [0, 10]], '#3f9b48', 5), ell('Leaf', 12, -18, 22, 10, '#3f9b48', { rotation: -30 })]) },
  { id: 'sc-grass', name: 'Grass', cat: 'scene', build: () => shape('Grass', [[-50, 0], [-40, -30], [-32, 0], [-20, -44], [-10, 0], [0, -36], [10, 0], [22, -48], [32, 0], [42, -28], [50, 0]], '#56b84d', { smooth: false }) },
  { id: 'sc-rock', name: 'Rock', cat: 'scene', build: (s) => shape('Rock', [[-50, 20], [-44, -14], [-14, -36], [22, -32], [50, -6], [54, 20]], '#9aa0a8', o3(s)) },
  { id: 'sc-house', name: 'House', cat: 'scene', build: (s) => g('House', {}, [rect('Door', -24, 34, 30, 52, 4, '#8d5a3b', o3(s)), rect('Window', 30, 10, 34, 30, 4, '#bfe6ff', o3(s)), shape('Roof', [[-90, -30], [0, -100], [90, -30]], '#d9534f', { ...o3(s), smooth: false }), rect('Wall', 0, 20, 150, 120, 4, '#ffe0b2', o3(s))]) },
  { id: 'sc-ball', name: 'Ball', cat: 'scene', build: (s) => g('Ball', {}, [ell('Shine', -12, -14, 14, 10, '#ffffff', { opacity: 0.7 }), line('Stripe', [[-30, -8], [0, 4], [30, -8]], '#ffffff', 6), ell('Ball', 0, 0, 64, 64, '#ff5a5a', o3(s))]) },
  { id: 'sc-star', name: 'Star', cat: 'scene', build: (s) => star('Star', 0, 0, 80, 80, 5, 0.45, '#ffd23f', o3(s)) },
  { id: 'sc-ground', name: 'Ground', cat: 'scene', build: () => g('Ground', {}, [rect('Grass top', 0, -40, 900, 14, 7, '#6fcf5f'), rect('Ground', 0, 0, 900, 90, 0, '#7a5a3a')]) },
];

/** A part's layers (front first, each group before what is in it), its root group first; positions relative to the root. */
export function buildPart(def: PartDef, s: PartStyle): Layer[] {
  const out: Layer[] = [];
  const walk = (n: N, parent: Layer | null): Layer => {
    const L = mkLayer(n.type, { x: 0, y: 0, ...n.props }, n.name);
    if (parent) L.parent = parent.id;
    out.push(L);
    const kids = (n.kids ?? []).map((k) => walk(k, L));
    if (n.type === 'group' && n.show) L.props.swap = kids.find((k) => k.name === n.show)?.id ?? kids[0]?.id ?? '';
    return L;
  };
  const root = def.build(s);
  // the part is always one group (a single shape gets one round it), named after the part
  walk(root.type === 'group' ? { ...root, name: def.name } : g(def.name, {}, [root]), null);
  return out;
}
