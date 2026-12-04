// Team Designer (H-080): any picture (a modern logo, a photo of one) turned into game pixels for the logo or the
// wordmark: scaled to fit the piece, cut out by its transparency, its colors reduced to what the team's 15-color
// palette has room for, and specks of a pixel or two cleaned away. Thin lines and small text usually need touching
// up in the pixel editor afterwards (H-080's converter rules).

import { blankArt, colorsUsed, type Art } from './art';

type Rgb = [number, number, number];
const LV = [0, 34, 68, 100, 136, 168, 200, 232];
const lvIdx = (v: number) => LV.reduce((best, b, i) => (Math.abs(b - v) < Math.abs(LV[best] - v) ? i : best), 0);
const wordOf = (c: Rgb) => (lvIdx(c[0]) << 1) | (lvIdx(c[1]) << 5) | (lvIdx(c[2]) << 9);
const rgbOf = (w: number): Rgb => [LV[(w >> 1) & 7], LV[(w >> 5) & 7], LV[(w >> 9) & 7]];
const cost = (a: Rgb, b: Rgb) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;

export interface Converted {
  art: Art;
  palette: number[];
  /** How many colors of the picture were merged into others to fit. */
  merged: number;
}

/**
 * Converts RGBA pixels into `like`'s canvas (its size and position): scaled to fit with the aspect kept, centered,
 * colors fitted into `palette`. Slots the other pieces (`keep`) use are kept and reused when a color is close; the
 * rest of the 15 are free for the picture's own colors.
 */
export function convertPicture(rgba: Uint8ClampedArray, w: number, h: number, like: Art, palette: number[], keep: Art[]): Converted {
  // 1. trim the picture to what's drawn
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] >= 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const out = blankArt(like.w, like.h, like.ox, like.oy);
  if (x1 < 0) return { art: out, palette: palette.slice(), merged: 0 };
  const sw = x1 - x0 + 1, sh = y1 - y0 + 1;
  const k = Math.min(like.w / sw, like.h / sh, 1e9);
  const tw = Math.max(1, Math.round(sw * k)), th = Math.max(1, Math.round(sh * k));
  const ox = Math.floor((like.w - tw) / 2), oy = Math.floor((like.h - th) / 2);
  // 2. box-filter each target pixel (alpha-weighted color, coverage)
  const cols: (Rgb | null)[] = new Array(like.w * like.h).fill(null);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const sx0 = x0 + (tx * sw) / tw, sx1 = x0 + ((tx + 1) * sw) / tw, sy0 = y0 + (ty * sh) / th, sy1 = y0 + ((ty + 1) * sh) / th;
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let sy = Math.floor(sy0); sy < Math.ceil(sy1); sy++) for (let sx = Math.floor(sx0); sx < Math.ceil(sx1); sx++) {
      const i = (sy * w + sx) * 4, al = rgba[i + 3] / 255;
      r += rgba[i] * al; g += rgba[i + 1] * al; b += rgba[i + 2] * al; a += al; n++;
    }
    if (n && a / n >= 0.5) cols[(oy + ty) * like.w + ox + tx] = [r / a, g / a, b / a];
  }
  // 3. colors: snap to the Genesis's levels, then merge the rarest into their nearest until they fit
  const pal = palette.slice();
  const used = new Set<number>();
  for (const a of keep) for (const v of colorsUsed(a)) used.add(v);
  const free = [...Array(15).keys()].map((i) => i + 1).filter((i) => !used.has(i));
  const counts = new Map<number, number>();
  for (const c of cols) if (c) { const wd = wordOf(c); counts.set(wd, (counts.get(wd) ?? 0) + 1); }
  let words = [...counts.keys()];
  const keptWords = new Map<number, number>(); // a palette color the other pieces use → its slot
  for (const i of used) keptWords.set(pal[i], i);
  const merge = new Map<number, number>();
  // Merge while the picture has more colors than free slots, and also merge the edge blends a smooth picture has
  // (any color under 5% of the drawn pixels), so the logo keeps clean color areas.
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const room = () => {
    const own = words.filter((wd) => !keptWords.has(wd));
    if (own.length > free.length) return true;
    return own.length > 1 && own.some((wd) => counts.get(wd)! < 0.05 * total);
  };
  let merged = 0;
  while (room()) {
    // the rarest picture color that isn't already a kept palette color goes into its nearest other color
    const cand = words.filter((wd) => !keptWords.has(wd)).sort((a, b) => counts.get(a)! - counts.get(b)!)[0];
    const others = words.filter((wd) => wd !== cand);
    let best = others[0], bc = Infinity;
    for (const o of others) { const c2 = cost(rgbOf(cand), rgbOf(o)); if (c2 < bc) { bc = c2; best = o; } }
    merge.set(cand, best);
    counts.set(best, counts.get(best)! + counts.get(cand)!);
    words = others;
    merged++;
  }
  const slotOf = new Map<number, number>();
  for (const wd of words) {
    if (keptWords.has(wd)) slotOf.set(wd, keptWords.get(wd)!);
    else { const i = free.shift()!; pal[i] = wd; slotOf.set(wd, i); }
  }
  const final = (wd: number): number => { let x = wd; while (merge.has(x)) x = merge.get(x)!; return slotOf.get(x)!; };
  cols.forEach((c, i) => { if (c) out.px[i] = final(wordOf(c)); });
  // 4. specks: a pixel with no neighbor of its own color takes its neighbors' most common color (or goes)
  const px = out.px.slice();
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const v = px[y * out.w + x];
    if (!v) continue;
    const near: number[] = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      near.push(xx < 0 || yy < 0 || xx >= out.w || yy >= out.h ? 0 : px[yy * out.w + xx]);
    }
    if (near.includes(v)) continue;
    const tally = new Map<number, number>();
    for (const n of near) tally.set(n, (tally.get(n) ?? 0) + 1);
    out.px[y * out.w + x] = [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  return { art: out, palette: pal, merged };
}
