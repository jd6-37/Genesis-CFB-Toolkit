// Team Designer (H-080): art made from the team's own settings, as a starting point the user can edit.
// - A wordmark from the school name, in a 5 × 7 pixel font (doubled when the name fits), with an outline.
// - A helmet: a side view facing right in two shell colors, a white facemask and the logo shrunk on as the decal.
// All of it is drawn here; no game art.

import { artGet, blankArt, trimArt, type Art } from './art';
import { HELMET_SIZE, WORDMARK_SIZE, newWordmark } from './team';

const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'], X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'], Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'], '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'], '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'], "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

/**
 * A wordmark from `text` (capital letters) in palette index `fill` with an outline in `edge` (0 = none), as large as
 * fits 104 × 16: the 5 × 7 letters doubled (10 × 14) if the name fits, else as they are with a bolder stroke.
 */
export function wordmarkFromName(text: string, fill: number, edge: number): Art {
  const s = text.toUpperCase().split('').filter((c) => GLYPHS[c]);
  const out = newWordmark();
  const W = WORDMARK_SIZE.w, H = WORDMARK_SIZE.h;
  const fits = (sx: number, gap: number) => s.length * (5 * sx + gap) - gap + 2 <= W;
  const [sx, sy, gap] = fits(2, 2) ? [2, 2, 2] : fits(1, 2) ? [1, 2, 2] : [1, 1, 1];
  const w = s.length * (5 * sx + gap) - gap, h = 7 * sy;
  const x0 = Math.floor((W - w) / 2), y0 = Math.floor((H - h) / 2);
  const set = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < W && y < H) out.px[y * W + x] = v; };
  s.forEach((ch, i) => GLYPHS[ch].forEach((row, r) => [...row].forEach((b, c) => {
    if (b !== '1') return;
    for (let yy = 0; yy < sy; yy++) for (let xx = 0; xx < sx; xx++) set(x0 + i * (5 * sx + gap) + c * sx + xx, y0 + r * sy + yy, fill);
  })));
  if (edge) {
    const copy = out.px.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (copy[y * W + x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => copy[(y + dy) * W + x + dx] === fill && x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H)) out.px[y * W + x] = edge;
    }
  }
  return out;
}

/**
 * A helmet facing right: shell in `shell` with a darker rim `shade`, a center stripe in `stripe` (0 = none), a white
 * facemask (`mask`) and the logo shrunk to about 16 pixels as the decal.
 */
export function helmetFrom(opts: { shell: number; shade: number; stripe: number; mask: number; logo?: Art }): Art {
  const a = blankArt(HELMET_SIZE.w, HELMET_SIZE.h, HELMET_SIZE.ox, HELMET_SIZE.oy);
  const set = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < a.w && y < a.h) a.px[y * a.w + x] = v; };
  const cx = 22, cy = 24, rx = 20, ry = 19;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
    const cut = y > 30 && x > 30; // the face opening
    if (d < 1 && !cut) set(x, y, d > 0.9 ? opts.shade : opts.shell);
  }
  if (opts.stripe) for (let y = 5; y < 43; y++) for (let x = 20; x <= 23; x++) if (a.px[y * a.w + x] === opts.shell) set(x, y, opts.stripe);
  // facemask: two bars and the cage
  for (let x = 30; x < 46; x++) { set(x, 31, opts.mask); set(x, 37, opts.mask); }
  for (const x of [34, 39, 44]) for (let y = 31; y < 42; y++) set(x, y, opts.mask);
  if (opts.logo) {
    const l = trimArt(opts.logo);
    const k = Math.max(l.w, l.h) / 16;
    const w = Math.round(l.w / k), h = Math.round(l.h / k);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = artGet(l, Math.floor(x * k), Math.floor(y * k));
      if (v) set(6 + x + Math.floor((16 - w) / 2), 14 + y + Math.floor((16 - h) / 2), v);
    }
  }
  return a;
}

/** A starter logo: a round badge in `fill` with a `ring` and the school's initials in `letters` (up to 3). */
export function badgeLogo(school: string, fill: number, ring: number, letters: number): Art {
  const a = blankArt(48, 48, -24, -48);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const d = Math.hypot(x - 23.5, y - 23.5);
    if (d < 23) a.px[y * 48 + x] = d > 20 ? ring : fill;
  }
  const init = school.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).filter((c) => GLYPHS[c]).slice(0, 3);
  const s = init.length > 2 ? 2 : 3;
  const w = init.length * (5 * s + s) - s, x0 = Math.floor((48 - w) / 2), y0 = Math.floor((48 - 7 * s) / 2);
  init.forEach((ch, i) => GLYPHS[ch].forEach((row, r) => [...row].forEach((b, c) => {
    if (b !== '1') return;
    for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) a.px[(y0 + r * s + yy) * 48 + x0 + i * (6 * s) + c * s + xx] = letters;
  })));
  return a;
}
