import type { LayerState, Pt2 } from './types';

/** 2D affine matrix in canvas order: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = readonly [number, number, number, number, number, number];

export const ID: Mat = [1, 0, 0, 1, 0, 0];

export const mul = (A: Mat, B: Mat): Mat => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5],
];

export const apply = (M: Mat, x: number, y: number): Pt2 => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];

/** Apply only the linear part (for vectors / deltas). */
export const applyV = (M: Mat, x: number, y: number): Pt2 => [M[0] * x + M[2] * y, M[1] * x + M[3] * y];

export const det = (M: Mat) => M[0] * M[3] - M[1] * M[2];

/** Average linear scale of a matrix (used for line widths and blur). */
export const scaleOf = (M: Mat) => Math.sqrt(Math.abs(det(M)));

export function inv(M: Mat): Mat | null {
  const d = det(M);
  if (Math.abs(d) < 1e-12) return null;
  return [M[3] / d, -M[1] / d, -M[2] / d, M[0] / d, (M[2] * M[5] - M[3] * M[4]) / d, (M[1] * M[4] - M[0] * M[5]) / d];
}

export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];

export const isIdentity = (M: Mat) =>
  Math.abs(M[0] - 1) < 1e-9 && Math.abs(M[1]) < 1e-9 && Math.abs(M[2]) < 1e-9 && Math.abs(M[3] - 1) < 1e-9 && Math.abs(M[4]) < 1e-9 && Math.abs(M[5]) < 1e-9;

/** A layer's own transform: translate(x, y) · rotate · scale · translate(−pivot). */
export function localMat(S: LayerState, ax: number, ay: number): Mat {
  const r = (S.rotation * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r);
  const a = co * S.scaleX, b = si * S.scaleX, c = -si * S.scaleY, d = co * S.scaleY;
  return [a, b, c, d, S.x - (a * ax + c * ay), S.y - (b * ax + d * ay)];
}
