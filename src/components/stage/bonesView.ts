import { bonesOf, isJoint, jointPt, tipWorld, type Bone } from '../../core/bones';
import type { Layer, Pt } from '../../core/types';
import { ed } from '../../state/editor';

const scr = (p: readonly [number, number]): Pt => ed.toScreen(p[0], p[1]);

/** The bone under screen point (sx, sy), if any (the nearest within a few pixels). */
export function boneAt(sx: number, sy: number): Bone | null {
  let best: Bone | null = null, bd = 7;
  for (const B of bonesOf(ed.doc, ed.curT())) {
    const a = scr(B.a), b = scr(B.b), dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const u = L2 ? Math.max(0, Math.min(1, ((sx - a.x) * dx + (sy - a.y) * dy) / L2)) : 0;
    const d = Math.hypot(sx - (a.x + u * dx), sy - (a.y + u * dy));
    if (d < bd && !ed.isLocked(B.owner)) { bd = d; best = B; }
  }
  return best;
}

/** A bone: a long thin diamond from joint to joint, like a drawn skeleton. */
function bone(c: CanvasRenderingContext2D, a: Pt, b: Pt, hot: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  if (len < 2) return;
  const w = Math.min(9, Math.max(3, len * 0.12)), nx = (-dy / len) * w, ny = (dx / len) * w, k = Math.min(0.25, 14 / len);
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(a.x + dx * k + nx, a.y + dy * k + ny);
  c.lineTo(b.x, b.y);
  c.lineTo(a.x + dx * k - nx, a.y + dy * k - ny);
  c.closePath();
  c.fillStyle = hot ? 'rgba(91,140,255,.55)' : 'rgba(242,193,78,.28)';
  c.strokeStyle = hot ? '#9fbcff' : 'rgba(242,193,78,.9)';
  c.lineWidth = 1.2;
  c.fill();
  c.stroke();
}

/** A pin on the floor under a pinned part's far end. */
function pinMark(c: CanvasRenderingContext2D, p: Pt) {
  c.save();
  c.fillStyle = '#ff6b6b';
  c.strokeStyle = '#11141a';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(p.x, p.y);
  c.lineTo(p.x - 5, p.y - 9);
  c.arc(p.x, p.y - 12, 6, Math.PI * 0.8, Math.PI * 0.2);
  c.closePath();
  c.fill();
  c.stroke();
  c.beginPath();
  c.arc(p.x, p.y - 12, 2, 0, Math.PI * 2);
  c.fillStyle = '#11141a';
  c.fill();
  c.restore();
}

/** Pins of pinned parts (shown with every tool, so it is clear why a limb bends). */
export function drawPins(c: CanvasRenderingContext2D, t: number) {
  const doc = ed.doc;
  for (const L of doc.layers) if (L.props.pin && L.parent && ed.shown(L)) pinMark(c, scr(tipWorld(doc, L, t)));
}

/** Bones being drawn (bones tool, Draw): the chain so far, the next bone to the pointer, joints to start from. */
export function drawBoneDraft(c: CanvasRenderingContext2D) {
  const D = ed.ui.boneDraw, m = ed.ui.mouse;
  c.save();
  for (const s of ed.boneSnaps()) {
    const p = scr(s.p);
    c.beginPath();
    c.arc(p.x, p.y, 6, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(91,140,255,.8)';
    c.lineWidth = 1.5;
    c.stroke();
  }
  if (D) {
    const pts = D.pts.map(scr);
    for (let i = 0; i + 1 < pts.length; i++) bone(c, pts[i], pts[i + 1], true);
    if (m) {
      c.setLineDash([5, 4]);
      c.strokeStyle = '#9fbcff';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      c.lineTo(m.x, m.y);
      c.stroke();
      c.setLineDash([]);
    }
    for (const p of pts) {
      c.beginPath();
      c.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      c.fillStyle = '#5b8cff';
      c.strokeStyle = '#fff';
      c.lineWidth = 2;
      c.fill();
      c.stroke();
    }
  }
  c.restore();
}

/** The skeleton (bones tool): bones, joints, and the joints the next drag turns highlighted. */
export function drawBones(c: CanvasRenderingContext2D, t: number) {
  const doc = ed.doc, hot = new Set(ed.ui.ikHover ?? []);
  c.save();
  for (const B of bonesOf(doc, t)) bone(c, scr(B.a), scr(B.b), hot.has(B.owner.id));
  for (const L of doc.layers as Layer[]) {
    if (!ed.shown(L) || !isJoint(doc, L, t)) continue;
    const p = scr(jointPt(doc, L, t));
    c.beginPath();
    c.arc(p.x, p.y, hot.has(L.id) ? 5 : 4, 0, Math.PI * 2);
    c.fillStyle = hot.has(L.id) ? '#5b8cff' : '#11141a';
    c.strokeStyle = L.props.limit ? '#3ddc97' : hot.has(L.id) ? '#ffffff' : '#f2c14e';
    c.lineWidth = 2;
    c.fill();
    c.stroke();
  }
  c.restore();
}
