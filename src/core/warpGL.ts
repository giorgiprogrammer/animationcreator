import { localToSrc } from './geometry';
import type { LayerProps } from './types';
import { warpPt, type Mesh } from './warp';

/*
 * Bent pictures drawn on the GPU: the picture's grid, bent by its mesh, is drawn by WebGL into a
 * shared hidden canvas, and that canvas is drawn onto the 2D canvas in the picture's own space.
 * Thousands of triangles cost under a millisecond this way, where the 2D canvas needs one clip
 * per triangle. The grid spans the mesh's box (all that shows of a cut-out part). Returns false when WebGL is not available (the caller then draws it the slow way).
 */

const VS = `attribute vec2 p;attribute vec2 uv;varying vec2 v;void main(){v=uv;gl_Position=vec4(p,0.,1.);}`;
const FS = `precision mediump float;varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,v);}`;

interface GL {
  cv: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  two: boolean;
  pb: WebGLBuffer;
  ub: WebGLBuffer;
  ib: WebGLBuffer;
  max: number;
  tex: WeakMap<HTMLImageElement, WebGLTexture>;
}

let G: GL | null | undefined;

function setup(): GL | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  const opts = { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true, alpha: true };
  const gl2 = cv.getContext('webgl2', opts) as WebGLRenderingContext | null;
  const gl = gl2 ?? (cv.getContext('webgl', opts) as WebGLRenderingContext | null);
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const pb = gl.createBuffer()!, ub = gl.createBuffer()!, ib = gl.createBuffer()!;
  const ap = gl.getAttribLocation(pr, 'p'), au = gl.getAttribLocation(pr, 'uv');
  gl.bindBuffer(gl.ARRAY_BUFFER, pb);
  gl.enableVertexAttribArray(ap);
  gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, ub);
  gl.enableVertexAttribArray(au);
  gl.vertexAttribPointer(au, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.disable(gl.BLEND);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  cv.addEventListener('webglcontextlost', () => { G = undefined; });
  const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, (gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array)[0]);
  return { cv, gl, two: !!gl2, pb, ub, ib, max, tex: new WeakMap() };
}

function texture(g: GL, img: HTMLImageElement) {
  let t = g.tex.get(img);
  if (t) return t;
  const gl = g.gl;
  t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (g.two) {
    // mipmaps keep a picture shown much smaller than its pixels from shimmering
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  g.tex.set(img, t);
  return t;
}

/** Index lists of an (N + 1) × (M + 1) grid, kept per size. */
const grids = new Map<number, Uint16Array>();
function gridIndex(N: number, M: number) {
  const key = N * 1000 + M;
  let a = grids.get(key);
  if (a) return a;
  a = new Uint16Array(N * M * 6);
  let k = 0;
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const p = j * (N + 1) + i, q = p + N + 1;
      a.set([p, p + 1, q + 1, p, q + 1, q], k);
      k += 6;
    }
  grids.set(key, a);
  return a;
}

/** Draw the bent picture into c, whose transform is the picture's own space. Clipping is the caller's. */
export function drawWarpedGL(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, P: LayerProps, img: HTMLImageElement, m: Mesh): boolean {
  if (G === undefined) G = setup();
  const g = G;
  if (!g || g.gl.isContextLost()) return false;
  const gl = g.gl;
  const N = Math.min(64, m.c * 12), M = Math.min(64, m.r * 12), n = (N + 1) * (M + 1);
  const pos = new Float32Array(2 * n), uv = new Float32Array(2 * n);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let j = 0, k = 0; j <= M; j++)
    for (let i = 0; i <= N; i++, k += 2) {
      const x = m.x + (m.w * i) / N, y = m.y + (m.h * j) / M, s = localToSrc(P, x, y), d = warpPt(m, x, y);
      uv[k] = s[0];
      uv[k + 1] = s[1];
      pos[k] = d[0];
      pos[k + 1] = d[1];
      if (d[0] < x0) x0 = d[0];
      if (d[0] > x1) x1 = d[0];
      if (d[1] < y0) y0 = d[1];
      if (d[1] > y1) y1 = d[1];
    }
  const bw = Math.max(1e-6, x1 - x0), bh = Math.max(1e-6, y1 - y0);
  // pixels the picture covers on the target, at most the GPU's limit
  const T = c.getTransform(), sx = Math.hypot(T.a, T.b), sy = Math.hypot(T.c, T.d);
  let W = Math.ceil(bw * sx), H = Math.ceil(bh * sy);
  const f = Math.min(1, g.max / Math.max(W, H, 1));
  W = Math.max(1, Math.floor(W * f));
  H = Math.max(1, Math.floor(H * f));
  for (let k = 0; k < pos.length; k += 2) {
    pos[k] = ((pos[k] - x0) / bw) * 2 - 1;
    pos[k + 1] = 1 - ((pos[k + 1] - y0) / bh) * 2;
  }
  // the hidden canvas only grows; the picture is drawn into its top-left corner
  if (g.cv.width < W || g.cv.height < H) {
    g.cv.width = Math.max(g.cv.width, W, 256);
    g.cv.height = Math.max(g.cv.height, H, 256);
  }
  const ch = g.cv.height;
  gl.viewport(0, ch - H, W, H);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, ch - H, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.SCISSOR_TEST);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture(g, img));
  gl.bindBuffer(gl.ARRAY_BUFFER, g.pb);
  gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STREAM_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, g.ub);
  gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STREAM_DRAW);
  const idx = gridIndex(N, M);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STREAM_DRAW);
  gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  c.drawImage(g.cv, 0, 0, W, H, x0, y0, bw, bh);
  return true;
}
