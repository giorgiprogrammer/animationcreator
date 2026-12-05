export type LayerType = 'rect' | 'ellipse' | 'star' | 'text' | 'path' | 'image' | 'group';
export type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'bezier' | 'hold';
export type Bz = [number, number, number, number];
export type AnimKey =
  | 'x' | 'y' | 'rotation' | 'scaleX' | 'scaleY' | 'opacity' | 'fill'
  | 'blur' | 'brightness' | 'contrast' | 'saturate' | 'hue'
  /** swap groups: id of the child shown (stepped, never blended) */
  | 'swap';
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
}

/** An imported picture. Kept outside the document (IndexedDB) and bundled into saved JSON files. */
export interface Asset {
  id: string;
  name: string;
  /** data: URL */
  src: string;
  /** source pixel size */
  w: number;
  h: number;
}

export interface Pt {
  x: number;
  y: number;
}
