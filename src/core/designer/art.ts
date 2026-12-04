// Team Designer (H-080): a team's art as editable pixels, and back to the game's tiles and sprites.
// An Art is a grid of palette indices (0 = transparent, 1-15 = the team's mascot palette, which the logo, the
// wordmark and the helmet share). `ox` / `oy` place the grid's top-left in the game's sprite coordinates, so art read
// from a ROM goes back where it was.

import { Sprite, spriteH, spriteTiles, spriteW, bbox } from '../sprites';
import { LEVELS } from '../colors';

export interface Art {
  w: number;
  h: number;
  /** Palette index per pixel, row by row. */
  px: Uint8Array;
  ox: number;
  oy: number;
}

export const blankArt = (w: number, h: number, ox = 0, oy = 0): Art => ({ w, h, px: new Uint8Array(w * h), ox, oy });

export const artGet = (a: Art, x: number, y: number) => (x < 0 || y < 0 || x >= a.w || y >= a.h ? 0 : a.px[y * a.w + x]);

/** Draws sprite groups from 4bpp tiles into an Art (its box is the sprites' bounding box). */
export function artFromSprites(tiles: Uint8Array, group: Sprite[]): Art {
  if (!group.length) return blankArt(8, 8);
  const b = bbox(group);
  const a = blankArt(b.x1 - b.x0, b.y1 - b.y0, b.x0, b.y0);
  for (const s of group) {
    const sw = spriteW(s), sh = spriteH(s);
    for (let cx = 0; cx < sw; cx++) for (let cy = 0; cy < sh; cy++) {
      const t = s.tile + cx * sh + cy;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const byte = tiles[t * 32 + y * 4 + (x >> 1)] ?? 0;
        const v = x & 1 ? byte & 15 : byte >> 4;
        if (v) a.px[(s.y - b.y0 + 8 * cy + y) * a.w + s.x - b.x0 + 8 * cx + x] = v;
      }
    }
  }
  return a;
}

/** The tile (32 bytes, 4bpp) at cell (cx, cy) of an Art. */
function tileAt(a: Art, cx: number, cy: number): Uint8Array {
  const t = new Uint8Array(32);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) {
    t[y * 4 + (x >> 1)] = (artGet(a, 8 * cx + x, 8 * cy + y) << 4) | artGet(a, 8 * cx + x + 1, 8 * cy + y);
  }
  return t;
}

export interface Covered {
  /** 4bpp tiles, 32 bytes each. */
  tiles: Uint8Array;
  /** Sprites in game coordinates (the Art's ox / oy), tiles numbered from 0. */
  sprites: Sprite[];
}

/**
 * Covers an Art with sprites of 1-4 × 1-4 tiles, leaving out empty 8 × 8 cells and never drawing an empty tile
 * (the same aim as the ROM lane's autosprites.py: a greedy cover, the biggest rectangle of uncovered non-empty cells
 * at the top-left-most uncovered cell first). Tiles are column-major inside a sprite, as the game reads them.
 */
export function coverArt(a: Art): Covered {
  const cw = Math.ceil(a.w / 8), ch = Math.ceil(a.h / 8);
  const full: boolean[] = [];
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    let any = false;
    for (let y = 0; y < 8 && !any; y++) for (let x = 0; x < 8 && !any; x++) any = artGet(a, 8 * cx + x, 8 * cy + y) !== 0;
    full[cy * cw + cx] = any;
  }
  const done = full.map((f) => !f);
  const free = (cx: number, cy: number) => cx < cw && cy < ch && !done[cy * cw + cx];
  const chunks: Uint8Array[] = [];
  const sprites: Sprite[] = [];
  let next = 0;
  for (let cx = 0; cx < cw; cx++) for (let cy = 0; cy < ch; cy++) {
    if (!free(cx, cy)) continue;
    let best = { w: 1, h: 1 };
    for (let w = 1; w <= 4; w++) for (let h = 1; h <= 4; h++) {
      let ok = true;
      for (let i = 0; i < w && ok; i++) for (let j = 0; j < h && ok; j++) ok = free(cx + i, cy + j);
      if (ok && w * h > best.w * best.h) best = { w, h };
    }
    for (let i = 0; i < best.w; i++) for (let j = 0; j < best.h; j++) {
      done[(cy + j) * cw + cx + i] = true;
      chunks.push(tileAt(a, cx + i, cy + j));
    }
    sprites.push({ x: a.ox + 8 * cx, y: a.oy + 8 * cy, tile: next, size: ((best.w - 1) << 2) | (best.h - 1) });
    next += best.w * best.h;
  }
  const tiles = new Uint8Array(32 * next);
  chunks.forEach((c, i) => tiles.set(c, 32 * i));
  return { tiles, sprites };
}

/** Joins several covers into one tile block (sprites renumbered). */
export function joinCovers(parts: Covered[]): { tiles: Uint8Array; groups: Sprite[][] } {
  let base = 0;
  const groups = parts.map((p) => {
    const g = p.sprites.map((s) => ({ ...s, tile: s.tile + base }));
    base += p.tiles.length / 32;
    return g;
  });
  const tiles = new Uint8Array(32 * base);
  let o = 0;
  for (const p of parts) { tiles.set(p.tiles, o); o += p.tiles.length; }
  return { tiles, groups };
}

export const tileCount = (g: Sprite[]) => g.reduce((n, s) => n + spriteTiles(s), 0);

/** The smallest box around the drawn pixels (an empty Art stays as it is). */
export function trimArt(a: Art): Art {
  let x0 = a.w, y0 = a.h, x1 = -1, y1 = -1;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (a.px[y * a.w + x]) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return a;
  const out = blankArt(x1 - x0 + 1, y1 - y0 + 1, a.ox + x0, a.oy + y0);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.px[(y - y0) * out.w + x - x0] = a.px[y * a.w + x];
  return out;
}

/** The palette indices an Art uses. */
export function colorsUsed(a: Art): Set<number> {
  const s = new Set<number>();
  for (const v of a.px) if (v) s.add(v);
  return s;
}

/** An Art as RGBA pixels in the palette's colors (index 0 transparent), for previews and PNG files. */
export function artRgba(a: Art, palette: number[]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(a.w * a.h * 4);
  for (let i = 0; i < a.px.length; i++) {
    const v = a.px[i];
    if (!v) continue;
    const c = palette[v];
    out[4 * i] = LEVELS[(c >> 1) & 7]; out[4 * i + 1] = LEVELS[(c >> 5) & 7]; out[4 * i + 2] = LEVELS[(c >> 9) & 7]; out[4 * i + 3] = 255;
  }
  return out;
}

/**
 * Reads RGBA pixels back into palette indices (a PNG the user edited elsewhere). Fully transparent pixels are 0; every
 * other pixel must be one of the palette's colors (after rounding to the Genesis' 8 levels). Returns the problems
 * instead when there are any.
 */
export function artFromRgba(rgba: Uint8ClampedArray, w: number, h: number, palette: number[], like: Art): Art | { problems: string[] } {
  const problems: string[] = [];
  if (w !== like.w || h !== like.h) problems.push(`The picture is ${w} × ${h}; it must be ${like.w} × ${like.h}.`);
  const q = (v: number) => Math.round((v / 255) * 7);
  const index = new Map<number, number>();
  palette.forEach((c, i) => { if (i && !index.has(c)) index.set(c, i); });
  const px = new Uint8Array(w * h);
  const stray = new Set<string>();
  for (let i = 0; i < w * h && !problems.length; i++) {
    if (rgba[4 * i + 3] < 128) continue;
    const word = (q(rgba[4 * i]) << 1) | (q(rgba[4 * i + 1]) << 5) | (q(rgba[4 * i + 2]) << 9);
    const k = index.get(word);
    if (k === undefined) stray.add(`#${[rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
    else px[i] = k;
  }
  if (stray.size) problems.push(`${stray.size} color${stray.size > 1 ? 's are' : ' is'} not in the team's palette: ${[...stray].slice(0, 5).join(', ')}${stray.size > 5 ? ' …' : ''}.`);
  return problems.length ? { problems } : { ...like, px };
}
