import { K, mkLayer } from './model';
import type { Doc, Keyframe, Layer, LayerProps, LayerType } from './types';

/**
 * A small puppet built from groups and pivots: the arms turn at the shoulder and elbow,
 * the head at the neck, the legs at the hips. Shows how a character is rigged.
 */
export function characterDoc(): Doc {
  const layers: Layer[] = [];
  const add = (type: LayerType, name: string, props: Partial<LayerProps>, parent?: Layer) => {
    const L = mkLayer(type, props, name);
    if (parent) L.parent = parent.id;
    layers.push(L);
    return L;
  };
  // swing between two values every `half` seconds over 4 s
  const swing = (a: number, b: number, half: number, ease: Keyframe['ease'] = 'easeInOut') => {
    const ks: Keyframe[] = [];
    for (let i = 0, t = 0; t <= 4 + 1e-9; i++, t = i * half) ks.push(K(+t.toFixed(3), i % 2 ? b : a, ease));
    return ks;
  };
  const SKIN = '#f5c7a1', SHIRT = '#5b8cff', PANTS = '#2f3a56', DARK = '#1b1e26';

  const title = add('text', 'Caption', { x: 480, y: 64, text: 'Groups + pivots', fontSize: 40, fontWeight: 800, fill: '#ffffff' });
  title.tracks.opacity = [K(0, 0, 'easeOut'), K(0.6, 1, 'linear')];

  const hero = add('group', 'Character', { x: 420, y: 300 });
  hero.tracks.x = [K(0, 420), K(2, 540), K(4, 420, 'linear')];
  hero.tracks.y = swing(300, 292, 0.5);

  // display order is front to back: right arm, head, body, left arm, legs (inside the head: hair, eyes, mouth, face)
  const armR = add('group', 'Right arm', { x: 52, y: -62 }, hero);
  armR.tracks.rotation = [K(0, -20), K(0.6, -150), K(3.4, -150), K(4, -20, 'linear')];
  add('rect', 'Upper arm R', { x: 0, y: 0, w: 22, h: 70, ay: -35, radius: 11, fill: SHIRT }, armR);
  const foreR = add('group', 'Forearm R', { x: 0, y: 62 }, armR);
  foreR.tracks.rotation = swing(-35, 25, 0.25);
  add('rect', 'Lower arm R', { x: 0, y: 0, w: 20, h: 58, ay: -29, radius: 10, fill: SKIN }, foreR);
  add('ellipse', 'Hand R', { x: 0, y: 60, w: 30, h: 30, fill: SKIN }, foreR);

  const head = add('group', 'Head', { x: 0, y: -78 }, hero);
  head.tracks.rotation = swing(-7, 7, 1);
  add('rect', 'Hair', { x: 0, y: -100, w: 96, h: 26, radius: 13, fill: '#3a2a20' }, head);
  const eyes = add('group', 'Eyes', { x: 0, y: -60 }, head);
  eyes.tracks.scaleY = [K(0, 1, 'linear'), K(1.8, 1, 'linear'), K(1.9, 0.1, 'linear'), K(2, 1, 'linear'), K(4, 1, 'linear')];
  add('ellipse', 'Eye L', { x: -19, y: 0, w: 12, h: 17, fill: DARK }, eyes);
  add('ellipse', 'Eye R', { x: 19, y: 0, w: 12, h: 17, fill: DARK }, eyes);
  // swap group: one mouth shape at a time, switched by stepped keys (lip sync)
  const mouth = add('group', 'Mouth', { x: 0, y: -26, swapMode: true }, head);
  const smile = add('path', 'Smile', { x: 0, y: -2, pts: [[-14, -3], [0, 6], [14, -3]], smooth: true, stroke: '#8a3b3a', strokeWidth: 4 }, mouth);
  const open = add('ellipse', 'Open', { x: 0, y: 1, w: 26, h: 17, fill: '#8a3b3a' }, mouth);
  const oh = add('ellipse', 'Oh', { x: 0, y: 1, w: 14, h: 17, fill: '#8a3b3a' }, mouth);
  const shut = add('rect', 'Closed', { x: 0, y: 0, w: 24, h: 5, radius: 2.5, fill: '#8a3b3a' }, mouth);
  mouth.props.swap = smile.id;
  const talk = [open, shut, oh, open, shut, open, oh, shut, open, oh, open, shut, oh, open, shut];
  mouth.tracks.swap = [K(0, smile.id, 'hold'), ...talk.map((m, i) => K(+(0.7 + i * 0.16).toFixed(2), m.id, 'hold')), K(3.2, smile.id, 'hold')];
  add('ellipse', 'Face', { x: 0, y: -52, w: 104, h: 104, fill: SKIN }, head);

  add('rect', 'Body', { x: 0, y: 0, w: 104, h: 150, radius: 30, fill: SHIRT }, hero);

  const armL = add('group', 'Left arm', { x: -52, y: -62 }, hero);
  armL.tracks.rotation = swing(14, -10, 0.5);
  add('rect', 'Upper arm L', { x: 0, y: 0, w: 22, h: 70, ay: -35, radius: 11, fill: '#4a78e6' }, armL);
  add('rect', 'Lower arm L', { x: 0, y: 62, w: 20, h: 58, ay: -29, radius: 10, fill: SKIN }, armL);

  const legL = add('rect', 'Leg L', { x: -24, y: 66, w: 28, h: 96, ay: -48, radius: 12, fill: PANTS }, hero);
  legL.tracks.rotation = swing(16, -16, 0.5);
  const legR = add('rect', 'Leg R', { x: 24, y: 66, w: 28, h: 96, ay: -48, radius: 12, fill: '#26304a' }, hero);
  legR.tracks.rotation = swing(-16, 16, 0.5);

  add('rect', 'Floor', { x: 480, y: 470, w: 820, h: 6, radius: 3, fill: '#262b36' });

  // the camera pushes in on the face while he talks, then pulls back out
  const cam = mkLayer('camera', { x: 480, y: 270, w: 960, h: 540 }, 'Camera');
  cam.tracks.x = [K(0, 480), K(0.8, 480), K(1.5, 505), K(2.8, 515), K(3.5, 480)];
  cam.tracks.y = [K(0, 270), K(0.8, 270), K(1.5, 215), K(2.8, 215), K(3.5, 270)];
  cam.tracks.scaleX = [K(0, 1), K(0.8, 1), K(1.5, 0.6), K(2.8, 0.6), K(3.5, 1)];
  layers.unshift(cam);

  return { version: 1, name: 'Waving character', width: 960, height: 540, background: '#11141a', duration: 4, fps: 30, loop: true, layers, audio: [] };
}
