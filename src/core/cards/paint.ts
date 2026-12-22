/**
 * Draw a card with its name, HP and attack text gone.
 *
 * The scan is the real card. In the header only the ink is lifted off, so the foil
 * and swooshes under it stay. The attack area is dense with text and symbols, so it
 * is replaced by the plate: blank stock for the same frame. Scans vary in colour, so
 * the plate is first matched to the paper around the text, then feathered in.
 */

import { scanUrl, type Card } from './card-index';
import { CARD_H, CARD_W, LAYOUT, lightInk, type Box } from './layout';

const FEATHER = 6;
const BLOCK = 28;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Couldn't load ${url}`));
    img.src = url;
  });
}

const plates = new Map<string, Promise<HTMLImageElement>>();
function loadPlate(card: Card): Promise<HTMLImageElement> {
  const url = `/cards/plates/${card.era}-${card.type}.webp`;
  let plate = plates.get(url);
  if (!plate) {
    plate = loadImage(url);
    plate.catch(() => plates.delete(url));
    plates.set(url, plate);
  }
  return plate;
}

function pixels(source: CanvasImageSource, sx: number, sy: number, w: number, h: number): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, sx, sy, w, h, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

const histogram = new Uint32Array(256);
/** Brightness of the paper in a block: past the median, on the side away from the ink. */
function paperLevel(data: Uint8ClampedArray, w: number, x0: number, y0: number, x1: number, y1: number, channel: number, whiteInk: boolean): number {
  histogram.fill(0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) histogram[data[(y * w + x) * 4 + channel]]++;
  let left = (x1 - x0) * (y1 - y0) * (whiteInk ? 0.28 : 0.72);
  for (let v = 0; v < 256; v++) if ((left -= histogram[v]) <= 0) return v;
  return 255;
}

/** Plate pixels recoloured, block by block, to the paper of this particular scan. */
function matchPlate(scan: ImageData, plate: ImageData, whiteInk: boolean): Float32Array {
  const { width: w, height: h, data: a } = scan;
  const b = plate.data;
  const cols = Math.max(2, Math.floor(w / BLOCK));
  const rows = Math.max(2, Math.floor(h / BLOCK));
  const out = new Float32Array(a.length);
  for (let c = 0; c < 3; c++) {
    const raw = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const area = [Math.floor((k * w) / cols), Math.floor((r * h) / rows), Math.floor(((k + 1) * w) / cols), Math.floor(((r + 1) * h) / rows)] as const;
        const diff = paperLevel(a, w, ...area, c, whiteInk) - paperLevel(b, w, ...area, c, whiteInk);
        raw[r * cols + k] = Math.max(-40, Math.min(40, diff));
      }
    }
    // A median over neighbours ignores blocks filled by an energy symbol.
    const diff = raw.map((_, i) => {
      const r = Math.floor(i / cols), k = i % cols, near: number[] = [];
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) {
        for (let x = Math.max(0, k - 1); x <= Math.min(cols - 1, k + 1); x++) near.push(raw[y * cols + x]);
      }
      return near.sort((x, y) => x - y)[near.length >> 1];
    });
    for (let y = 0; y < h; y++) {
      const v = Math.max(0, Math.min(rows - 1, ((y + 0.5) * rows) / h - 0.5));
      const r0 = Math.floor(v), r1 = Math.min(rows - 1, r0 + 1), fy = v - r0;
      for (let x = 0; x < w; x++) {
        const u = Math.max(0, Math.min(cols - 1, ((x + 0.5) * cols) / w - 0.5));
        const k0 = Math.floor(u), k1 = Math.min(cols - 1, k0 + 1), fx = u - k0;
        const shift =
          (diff[r0 * cols + k0] * (1 - fx) + diff[r0 * cols + k1] * fx) * (1 - fy) +
          (diff[r1 * cols + k0] * (1 - fx) + diff[r1 * cols + k1] * fx) * fy;
        const i = (y * w + x) * 4 + c;
        out[i] = b[i] + shift;
      }
    }
  }
  return out;
}

/** How far a pixel is from blank stock, in the channel that shows it most. */
const inkAt = (a: Uint8ClampedArray, out: Float32Array, i: number) =>
  Math.max(Math.abs(a[i] - out[i]), Math.abs(a[i + 1] - out[i + 1]), Math.abs(a[i + 2] - out[i + 2]));

/**
 * Put blank stock over a whole patch. Edges are softened, except where the scan has
 * ink there: that has to go entirely. Nothing inside `keep` changes.
 */
function coverPatch(scan: ImageData, plate: ImageData, whiteInk: boolean, keep?: { x: number; y: number; r: number }): void {
  const { width: w, height: h, data: a } = scan;
  const out = matchPlate(scan, plate, whiteInk);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const edge = Math.min(x + 1, w - x, y + 1, h - y) / FEATHER;
      let mix = Math.min(1, Math.max(edge, (inkAt(a, out, i) - 14) / 22));
      if (keep) mix *= Math.max(0, Math.min(1, Math.hypot(x - keep.x, y - keep.y) - keep.r));
      for (let c = 0; c < 3; c++) a[i + c] = a[i + c] * (1 - mix) + out[i + c] * mix;
    }
  }
}

/** The middle of the longest stretch of rows with the least ink. */
function gapBelowLabel(ink: number[]): number {
  const least = Math.min(...ink);
  let best = 0, length = 0;
  for (let y = 0, start = 0; y <= ink.length; y++) {
    if (ink[y] === least) continue;
    if (y - start > length) { length = y - start; best = start + (length >> 1); }
    start = y + 1;
  }
  return best;
}

/** How far past solid ink a scan is still tinted or over-sharpened. */
const HALO = 6;
/** Put blank stock over the lettering in a patch, and the halo around it, but nothing else. */
function liftInk(scan: ImageData, plate: ImageData, ink: 'black' | 'white' | 'red', { labelAbove = 0, pictureFrom = Infinity } = {}): void {
  const { width: w, data: a } = scan;
  let h = scan.height;
  const out = matchPlate(scan, plate, ink === 'white');
  // Distance to the nearest solid ink, by two sweeps.
  const far = new Float32Array(w * h).fill(99);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = [a[i * 4], a[i * 4 + 1], a[i * 4 + 2]];
    // Lettering is near-black. Swooshes and gold lines, which vary from card to card, aren't.
    const inked = ink === 'red' ? r - Math.max(g, b) > 70 : ink === 'white' ? Math.min(r, g, b) > 150 : Math.max(r, g, b) < 122;
    if (inked && inkAt(a, out, i * 4) > 48) far[i] = 0;
  }
  const inkInRow = (y: number) => {
    let n = 0;
    for (let x = 0; x < w; x++) if (far[y * w + x] === 0) n++;
    return n;
  };
  for (let y = pictureFrom; y < h; y++) if (inkInRow(y) > w * 0.2) h = y;
  const top = labelAbove && gapBelowLabel(Array.from({ length: labelAbove }, (_, y) => inkInRow(y)));
  far.fill(99, 0, top * w);
  const step = (i: number, from: number, d: number) => { if (far[from] + d < far[i]) far[i] = far[from] + d; };
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    step(i, i - 1, 1); step(i, i - w, 1); step(i, i - w - 1, 1.4); step(i, i - w + 1, 1.4);
  }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) {
    const i = y * w + x;
    step(i, i + 1, 1); step(i, i + w, 1); step(i, i + w + 1, 1.4); step(i, i + w - 1, 1.4);
  }
  for (let i = top * w; i < w * h; i++) {
    const mix = Math.max(0, Math.min(1, (HALO + 3 - far[i]) / 3));
    if (mix) for (let c = 0; c < 3; c++) a[i * 4 + c] = a[i * 4 + c] * (1 - mix) + out[i * 4 + c] * mix;
  }
}

/** Finished cards, so flipping back and forth doesn't repaint. */
const MAX_PAINTED = 12;
const painted = new Map<string, Promise<HTMLCanvasElement>>();

export function paintCard(card: Card): Promise<HTMLCanvasElement> {
  const key = card.id;
  let hit = painted.get(key);
  if (hit) painted.delete(key);
  else {
    hit = paint(card);
    hit.catch(() => painted.delete(key));
  }
  painted.set(key, hit);
  if (painted.size > MAX_PAINTED) painted.delete(painted.keys().next().value!);
  return hit;
}

async function paint(card: Card): Promise<HTMLCanvasElement> {
  const [scan, plate] = await Promise.all([loadImage(scanUrl(card, 'high')), loadPlate(card)]);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(scan, 0, 0, CARD_W, CARD_H);

  const { head, body, bodyParts = [body], bubble, foot, name, labelAbove, pictureFrom, evolvedNameX, evolvedNameY, hp } = LAYOUT[card.era];
  const headH = head.y1 - head.y0;
  const bodyH = body.y1 - body.y0;
  const evolved = card.stage > 0;
  // The plate stacks: header, header for evolved cards, body, body for evolved EX cards, footer.
  const edit = (area: Box, plateY: number, change: (scan: ImageData, plate: ImageData) => void) => {
    const w = area.x1 - area.x0, h = area.y1 - area.y0;
    const x = area.x0 + card.dx, y = area.y0 + card.dy;
    const patch = ctx.getImageData(x, y, w, h);
    change(patch, pixels(plate, area.x0, plateY, w, h));
    ctx.putImageData(patch, x, y);
  };

  const headY = evolved ? headH : 0;
  const nameBox = evolved ? { ...name, x0: evolvedNameX ?? name.x0, y0: evolvedNameY ?? name.y0 } : name;
  const light = lightInk(card);
  edit(nameBox, headY + nameBox.y0 - head.y0, (scan, plate) => liftInk(scan, plate, light.includes('name') ? 'white' : 'black', {
    labelAbove: labelAbove && !evolved ? labelAbove - nameBox.y0 : undefined,
    pictureFrom: pictureFrom && pictureFrom - nameBox.y0,
  }));
  edit(hp, headY + hp.y0 - head.y0, (scan, plate) =>
    liftInk(scan, plate, card.era === 'base' ? 'red' : light.includes('hp') ? 'white' : 'black'));

  const hanging = evolved ? bubble : undefined;
  const bodyY = headH * 2 + (hanging ? bodyH : 0);
  for (const part of bodyParts) {
    const keep = hanging && { x: hanging.x - part.x0, y: hanging.y - part.y0, r: hanging.r };
    edit(part, bodyY + part.y0 - body.y0, (scan, plate) => coverPatch(scan, plate, light.includes('body'), keep));
  }
  if (foot) edit(foot, headH * 2 + bodyH, (scan, plate) => coverPatch(scan, plate, light.includes('body')));
  return canvas;
}
