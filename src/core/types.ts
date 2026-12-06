export type LayerType = 'rect' | 'ellipse' | 'star' | 'text' | 'path' | 'image' | 'group' | 'camera' | 'symbol';
/** An outline on a picture, in fractions of the source picture (so crop, flip and size keep it in place); `s` = smooth. */
export interface Cut { p: Pt2[]; s: boolean }
/**
 * A bone a picture's mesh is bound to: the part that turns it, the bone's line in the picture's space,
 * and k, the picture's space in the part's space at binding (the rest pose).
 */
export interface SkinBone { id: string; a: Pt2; b: Pt2; k: [number, number, number, number, number, number] }
/** How a symbol instance runs through the symbol's timeline. */
export type PlayMode = 'loop' | 'once' | 'pingpong';
export type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'bezier' | 'hold';
export type Bz = [number, number, number, number];
export type AnimKey =
  | 'x' | 'y' | 'rotation' | 'scaleX' | 'scaleY' | 'opacity' | 'fill'
  | 'blur' | 'brightness' | 'contrast' | 'saturate' | 'hue'
  /** swap groups: id of the child shown (stepped, never blended) */
  | 'swap'
  /** camera: shake strength in px */
  | 'shake'
  /** pictures: mesh warp (lattice point offsets, see warp.ts) */
  | 'warp';
export type PropValue = number | string;
export type Fps = 24 | 30 | 60;
export type Pt2 = [number, number];

export interface Keyframe {
  id: string;
  /** time in seconds */
  t: number;
  v: PropValue;
  /** easing of the segment that starts at this keyframe */
  ease: Ease;
  bz?: Bz;
  /** x keys: the motion path bends from here to the next position key (out handle, then the next key's in handle) */
  sp?: [number, number, number, number];
}

/** Every layer carries the full prop set; each type uses the fields that apply to it. */
export interface LayerProps {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  /** pivot (anchor) in layer-local units: the point that sits at (x, y) and that rotation and scale turn around */
  ax: number;
  ay: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  w: number;
  h: number;
  radius: number;
  points: number;
  inner: number;
  text: string;
  fontSize: number;
  fontWeight: number;
  fontFamily: string;
  pts: Pt2[];
  closed: boolean;
  smooth: boolean;
  /** paths: more closed outlines drawn with it, wound the other way round, so they are holes (erased bits, the eyes in a fill) */
  subs: Pt2[][];
  /** paths: made by the paint bucket (left out of the lines the next fill looks for) */
  bucket: boolean;
  /** image layers: id of the image in the asset store */
  asset: string;
  flipX: boolean;
  flipY: boolean;
  /** image crop as fractions (0–1) of the source picture */
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  /** groups: show only one child at a time (mouth shapes, eye states, hand poses) */
  swapMode: boolean;
  /** swap groups: id of the child shown; '' = the top one */
  swap: string;
  /** camera: shake strength (px, animatable) and how fast it shakes (1–30) */
  shake: number;
  shakeSpeed: number;
  /** turn the layer to face the way it moves along its motion path */
  orient: boolean;
  /** symbol instances: which symbol, how it plays, from when (scene seconds), from where (symbol seconds), how fast */
  symbol: string;
  play: PlayMode;
  start: number;
  offset: number;
  speed: number;
  /** bones: a pinned part stays where it is when the body above it moves (a foot on the floor) */
  pin: boolean;
  /** bones: keep the rotation between rmin and rmax (an elbow or a knee bends one way) */
  limit: boolean;
  rmin: number;
  rmax: number;
  /** pictures: outlines the picture is cut to (all of them apply), and outlines cut out of it (holes) */
  clips: Cut[];
  holes: Cut[];
  /** pictures: mesh warp lattice size (0 = none) and the warp at rest / when not animated */
  meshC: number;
  meshR: number;
  warp: string;
  /** pictures: bones the mesh follows, and how sharply each point picks its nearest bone (2 wide … 8 tight) */
  skin: SkinBone[];
  skinBlend: number;
  /** pictures: how far from its bones the picture follows them, in lengths of its longest bone (farther stays put) */
  skinReach: number;
  /** pictures: weights painted by hand, (mesh points) × (bones + 1, the last for staying still), each row sums to 1; empty = worked out from the distances */
  skinW: number[];
  /** groups drawn as bones: the bone's far end in the group's own space (0, 0 = not a drawn bone); it starts at the pivot */
  boneX: number;
  boneY: number;
  /** effects (any layer), animatable */
  blur: number;
  brightness: number;
  contrast: number;
  saturate: number;
  hue: number;
}

export type Tracks = Partial<Record<AnimKey, Keyframe[]>>;

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  /** id of the group this layer belongs to; its x / y / rotation / scale are relative to that group */
  parent?: string;
  visible: boolean;
  locked: boolean;
  props: LayerProps;
  tracks: Tracks;
}

export interface Doc {
  version: 1;
  name: string;
  width: number;
  height: number;
  background: string;
  /** seconds */
  duration: number;
  fps: Fps;
  loop: boolean;
  /** index 0 is the top-most layer; a group's descendants always follow it directly */
  layers: Layer[];
  /** sound clips on the timeline (music, voices, effects) */
  audio: AudioClip[];
  /** how the movie goes into this scene from the one before (ignored for the first scene) */
  transition?: Transition;
}

export type TransitionType = 'cut' | 'fade' | 'dissolve';
export interface Transition {
  type: TransitionType;
  /** seconds */
  dur: number;
}

/**
 * A movie: scenes played one after another. Every scene is a Doc; they share
 * size and frame rate so they can be cut together into one video.
 */
export interface Project {
  kind: 'motion-studio-project';
  version: 1;
  name: string;
  scenes: Doc[];
  /** reusable drawings / animations; scenes show them through 'symbol' layers */
  symbols: SymbolDef[];
  /** the movie's own colours, kept for reuse (hex) */
  palette: string[];
}

/**
 * A symbol: a little scene of its own (layers, keys, its own length) used by instances anywhere in the movie.
 * (ox, oy) is its registration point: where the instance's position puts it.
 */
export interface SymbolDef extends Doc {
  id: string;
  ox: number;
  oy: number;
}

/** A sound placed on the timeline. The sound itself is an asset (kind 'audio'). */
export interface AudioClip {
  id: string;
  name: string;
  asset: string;
  /** where the clip starts on the timeline, seconds */
  start: number;
  /** seconds cut from the beginning of the sound */
  offset: number;
  /** seconds of the sound that play */
  dur: number;
  /** 0–2 (1 = as recorded) */
  volume: number;
  muted: boolean;
}

/** Evaluated animatable values of a layer at one moment. */
export interface LayerState {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  fill: string;
  blur: number;
  brightness: number;
  contrast: number;
  saturate: number;
  hue: number;
  shake: number;
  warp: string;
}

/** An imported picture or sound. Kept outside the document (IndexedDB) and bundled into saved JSON files. */
export interface Asset {
  id: string;
  name: string;
  /** data: URL */
  src: string;
  /** source pixel size (0 for sounds) */
  w: number;
  h: number;
  kind?: 'audio';
  /** sounds: length in seconds */
  dur?: number;
}

export interface Pt {
  x: number;
  y: number;
}
