import { imagesReady } from './assets';
import { drawLayers } from './render';
import type { Project } from './types';
import { UNITY_IMPORTER } from './unityImporter';
import { makeZip, type ZipEntry } from './zip';

/*
 * Sprite sheets for games: each chosen scene is one animation (idle, walk, attack…). Every frame is
 * drawn on a see-through background (no stage colour, no camera), all frames of all animations are
 * cut to the same box (the space the character ever uses), so they line up in the game, and laid out
 * in a plain grid: any engine can slice it by cell size alone. Next to each sheet: a JSON in the
 * TexturePacker "hash" layout (Phaser, PixiJS, Cocos…), and for the whole set a summary that the
 * Unity script included in the download turns into sprites, animation clips, an Animator and a prefab.
 */

export interface SheetClipOpt { scene: number; name: string; loop: boolean }

export interface SheetOpts {
  /** file and folder name */
  name: string;
  fps: number;
  scale: number;
  /** cut away the empty space around the character */
  trim: boolean;
  pivot: 'feet' | 'center';
  /** also each frame as its own PNG */
  frames: boolean;
  /** Unity: pixels of the picture in one world unit */
  ppu: number;
}

export interface SheetOut {
  name: string;
  frames: number;
  cols: number;
  rows: number;
  w: number;
  h: number;
  fps: number;
  loop: boolean;
  blob: Blob;
}

export interface SheetResult { zip: Blob; cell: { w: number; h: number }; pivot: { x: number; y: number }; sheets: SheetOut[]; file: string }

/** The largest sheet side a game texture should have (Unity's own limit is 16384, phones often 4096). */
export const SHEET_MAX = 8192;

/** A name safe for files and engines: letters, digits, _ and -. */
export const clipName = (s: string, fallback: string) => s.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]+/g, '').slice(0, 40) || fallback;

export const frameCount = (duration: number, fps: number) => Math.max(1, Math.round(duration * fps));

const pngOf = (c: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('the browser could not make a PNG'))), 'image/png'));

const tick = () => new Promise((r) => setTimeout(r, 0));

/** Grid for n cells about square overall. */
export function gridOf(n: number, w: number, h: number) {
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * h) / Math.max(1, w))) || 1));
  return { cols, rows: Math.ceil(n / cols) };
}

export async function makeSpriteSheets(p: Project, clips: SheetClipOpt[], o: SheetOpts, onProgress: (f: number) => void, signal: AbortSignal): Promise<SheetResult | null> {
  if (!clips.length) throw new Error('pick at least one scene');
  const first = p.scenes[clips[0].scene], W = Math.max(1, Math.ceil(first.width * o.scale)), H = Math.max(1, Math.ceil(first.height * o.scale));
  const frame = document.createElement('canvas');
  frame.width = W;
  frame.height = H;
  const fc = frame.getContext('2d', { willReadFrequently: true })!;
  const draw = (s: number, i: number) => {
    const doc = p.scenes[s];
    fc.setTransform(1, 0, 0, 1, 0, 0);
    fc.clearRect(0, 0, W, H);
    fc.setTransform(o.scale, 0, 0, o.scale, 0, 0);
    drawLayers(fc, doc, Math.min(doc.duration, i / o.fps));
  };
  const counts = clips.map((c) => frameCount(p.scenes[c.scene].duration, o.fps));
  const total = counts.reduce((a, b) => a + b, 0) * (o.trim ? 2 : 1);
  let done = 0;
  for (const c of clips) await imagesReady(p.scenes[c.scene]);

  // the box every frame fits in
  let x0 = 0, y0 = 0, x1 = W, y1 = H;
  if (o.trim) {
    x0 = W; y0 = H; x1 = 0; y1 = 0;
    for (let k = 0; k < clips.length; k++)
      for (let i = 0; i < counts[k]; i++) {
        if (signal.aborted) return null;
        draw(clips[k].scene, i);
        const d = fc.getImageData(0, 0, W, H).data;
        for (let y = 0; y < H; y++) {
          const row = y * W * 4;
          for (let x = 0; x < W; x++)
            if (d[row + x * 4 + 3] > 4) {
              if (x < x0) x0 = x;
              if (x >= x1) x1 = x + 1;
              if (y < y0) y0 = y;
              if (y >= y1) y1 = y + 1;
            }
        }
        onProgress(++done / total);
        if (done % 4 === 0) await tick();
      }
    if (x1 <= x0) throw new Error('nothing to draw: every frame is empty (hidden layers are left out)');
    // a see-through margin keeps neighbouring frames from bleeding into each other in the game
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(W, x1 + 2); y1 = Math.min(H, y1 + 2);
  }
  const cw = x1 - x0, ch = y1 - y0;
  // feet: the bottom middle of what is drawn (inside the see-through margin)
  const px = 0.5, py = o.pivot === 'feet' ? (o.trim ? (ch - 2) / ch : 1) : 0.5;

  const files: ZipEntry[] = [], sheets: SheetOut[] = [], root = o.name + '/';
  const fr = document.createElement('canvas');
  fr.width = cw;
  fr.height = ch;
  const frc = fr.getContext('2d')!;
  for (let k = 0; k < clips.length; k++) {
    const c = clips[k], n = counts[k], { cols, rows } = gridOf(n, cw, ch), sw = cols * cw, sh = rows * ch;
    if (sw > SHEET_MAX || sh > SHEET_MAX) throw new Error(`“${c.name}” makes a ${sw}×${sh} sheet, too big for a game texture: use a smaller size or fewer frames per second`);
    const sheet = document.createElement('canvas');
    sheet.width = sw;
    sheet.height = sh;
    const sc = sheet.getContext('2d')!;
    const tp: Record<string, unknown> = {}, names: string[] = [];
    for (let i = 0; i < n; i++) {
      if (signal.aborted) return null;
      draw(c.scene, i);
      const col = i % cols, row = Math.floor(i / cols), nm = `${c.name}_${String(i).padStart(3, '0')}`;
      sc.drawImage(frame, x0, y0, cw, ch, col * cw, row * ch, cw, ch);
      names.push(nm);
      tp[nm] = {
        frame: { x: col * cw, y: row * ch, w: cw, h: ch }, rotated: false, trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: cw, h: ch }, sourceSize: { w: cw, h: ch }, pivot: { x: px, y: py }, duration: Math.round(1000 / o.fps),
      };
      if (o.frames) {
        frc.clearRect(0, 0, cw, ch);
        frc.drawImage(frame, x0, y0, cw, ch, 0, 0, cw, ch);
        files.push({ name: `${root}frames/${nm}.png`, data: new Uint8Array(await (await pngOf(fr)).arrayBuffer()) });
      }
      onProgress(++done / total);
      if (done % 4 === 0) await tick();
    }
    const blob = await pngOf(sheet);
    files.push({ name: `${root}${c.name}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
    files.push({
      name: `${root}${c.name}.json`,
      data: JSON.stringify({
        frames: tp,
        animations: { [c.name]: names },
        meta: { app: 'Motion Studio', version: '1.0', image: `${c.name}.png`, format: 'RGBA8888', size: { w: sw, h: sh }, scale: '1', frameRate: o.fps, loop: c.loop },
      }, null, 1),
    });
    sheets.push({ name: c.name, frames: n, cols, rows, w: sw, h: sh, fps: o.fps, loop: c.loop, blob });
  }

  const summary = {
    format: 'motion-studio-sprites', version: 1, name: o.name, fps: o.fps, cellWidth: cw, cellHeight: ch, pivotX: px, pivotY: py, pixelsPerUnit: o.ppu,
    clips: sheets.map((s) => ({ name: s.name, sheet: `${s.name}.png`, atlas: `${s.name}.json`, frames: s.frames, columns: s.cols, rows: s.rows, fps: s.fps, loop: s.loop, width: s.w, height: s.h })),
  };
  files.push({ name: `${root}${o.name}.motionstudio.json`, data: JSON.stringify(summary, null, 2) });
  files.push({ name: `${root}Unity/Editor/MotionStudioImporter.cs`, data: UNITY_IMPORTER });
  files.push({ name: `${root}README.txt`, data: readme(o, sheets, cw, ch, px, py) });
  return { zip: makeZip(files), cell: { w: cw, h: ch }, pivot: { x: px, y: py }, sheets, file: `${o.name}-sprites.zip` };
}

function readme(o: SheetOpts, sheets: SheetOut[], cw: number, ch: number, px: number, py: number) {
  const list = sheets.map((s) => `  ${s.name}.png  ${s.frames} frames, ${s.cols} columns x ${s.rows} rows, ${s.fps} fps, ${s.loop ? 'loops' : 'plays once'}`).join('\r\n');
  const ph = sheets[0];
  return [
    `${o.name}: sprite sheets made with Motion Studio`,
    '',
    `Every frame: ${cw} x ${ch} px, see-through background, no gaps between frames.`,
    `Pivot: ${o.pivot === 'feet' ? 'feet (bottom middle)' : 'centre'} = ${px.toFixed(3)}, ${py.toFixed(3)} from the top left.`,
    '',
    list,
    '',
    '=== Unity ===',
    '1. Unzip, then drag this whole folder into the Project window (anywhere under Assets).',
    '2. Wait a moment. The script in Unity/Editor makes, next to the sheets:',
    '   sliced sprites, an animation clip per sheet (.anim), ' + o.name + '.controller (a state per clip) and ' + o.name + '.prefab.',
    '3. Drag ' + o.name + '.prefab into the scene and press Play.',
    '   Switch animations from code: GetComponent<Animator>().Play("' + (sheets[1]?.name ?? ph.name) + '");',
    `Pixels per unit: ${o.ppu}. Changed the animation? Export again and replace the files: Unity rebuilds by itself`,
    '(or right-click the .motionstudio.json file > Motion Studio > Rebuild animations).',
    'The script needs the "2D Sprite" package: 2D projects have it, otherwise Window > Package Manager > 2D Sprite.',
    'Without the script: select a sheet, Sprite Mode = Multiple, Sprite Editor > Slice > Grid By Cell Size ' + cw + ' x ' + ch + '.',
    '',
    '=== Godot 4 ===',
    'AnimatedSprite2D > Sprite Frames > New SpriteFrames > "Add frames from sprite sheet" > pick the PNG,',
    'Horizontal = columns, Vertical = rows (see the list above), select all frames, set the speed (fps) and loop.',
    'Or a frames/ folder of single PNGs if you exported them.',
    '',
    '=== Phaser 3 ===',
    `this.load.atlas('${ph.name}', '${ph.name}.png', '${ph.name}.json');`,
    `this.anims.create({ key: '${ph.name}', frames: this.anims.generateFrameNames('${ph.name}', { prefix: '${ph.name}_', start: 0, end: ${ph.frames - 1}, zeroPad: 3 }), frameRate: ${ph.fps}, repeat: ${ph.loop ? -1 : 0} });`,
    `Or: this.load.spritesheet('${ph.name}', '${ph.name}.png', { frameWidth: ${cw}, frameHeight: ${ch} });`,
    '',
    '=== PixiJS, Cocos, Defold, GameMaker, Construct… ===',
    'Each <name>.json is in the TexturePacker "JSON (Hash)" layout with an "animations" list.',
    `Engines that cut a sheet by cell size: ${cw} x ${ch}, no offset, no spacing.`,
    '',
    '--- ქართულად ---',
    'Unity: გახსენი ZIP და ეს საქაღალდე გადაათრიე Unity-ის Project ფანჯარაში (Assets-ში).',
    'სკრიპტი თვითონ დაჭრის სურათებს და შექმნის ანიმაციებს (.anim), Animator Controller-ს და prefab-ს.',
    o.name + '.prefab სცენაზე გადაათრიე და Play. ანიმაციის გადართვა კოდიდან: GetComponent<Animator>().Play("სახელი");',
    'სკრიპტს სჭირდება "2D Sprite" პაკეტი (2D პროექტებს აქვს).',
    'სხვა ძრავები: კადრის ზომა ' + cw + ' x ' + ch + ' px, ბადეში, დაშორების გარეშე.',
    '',
  ].join('\r\n');
}
