// Team Designer (H-080): the helmet builder. A port of the Assets lane's core.js (logo-updates/helmet-builder/web,
// approved by the user 2026-12-04): 20 templates (10 classic on the 1994 dome, 10 modern on the 2026 SpeedFlex) as
// role maps, recolored by the user's shell, facemask and stripe colors, then the logo put on the side of the shell with
// perspective. The result is fitted into the team's shared 15-color palette. Every rule below is the Assets lane's;
// keep it in step with core.js (the designer test checks the port against it when given its path).

import { blankArt, colorsUsed, type Art } from './art';
import { HELMET_SIZE } from './team';

export type Rgb = [number, number, number];
export type HelmetStyle = 'classic' | 'modern';

/** The template file (public/data/designer/helmets.json): role maps as rows of 2-digit hex, 48 × 48. */
export interface HelmetData {
  classic: Record<string, string[]>;
  modern: Record<string, string[]>;
  /** Where a decal may go, per style: 2304 characters of 0 / 1. */
  area: Record<HelmetStyle, string>;
  /** Classic black facemask: the pixels Southern Miss's black facemask has (index → RGB). */
  blackmask: Record<string, Rgb>;
}

export const CLASSIC_TEMPLATES = ['No Stripe', 'Single Stripe', 'Single Stripe Wide', 'Triple Stripe 1', 'Triple Stripe 2', 'Five Stripe', 'Triple 2-Tone', 'Horns', 'Michigan style', 'Wings'];
export const MODERN_TEMPLATES = ['No Stripe', 'Single Stripe', 'Single Stripe Wide', 'Triple Stripe', 'Five Stripe 1', 'Five Stripe 2', 'Triple 2-Tone', 'Horns', 'Michigan style', 'Tiger Stripes'];

export interface DecalParams { CX: number; CY: number; HR: number; WMAX: number; ANG: number; SMIN: number; SS: number; TH: number; FLIP?: boolean }
export const DECAL_DEFAULT: Record<HelmetStyle, DecalParams> = {
  modern: { CX: 11.5, CY: 15, HR: 17, WMAX: 19, ANG: 8, SMIN: 0.85, SS: 4, TH: 0.5 },
  classic: { CX: 18.5, CY: 15, HR: 13, WMAX: 16, ANG: 8, SMIN: 0.75, SS: 4, TH: 0.5 },
};

const LV = [0, 34, 68, 100, 136, 168, 200, 232];
const snap1 = (v: number) => LV.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
export const snap = (c: readonly number[]): Rgb => [snap1(c[0]), snap1(c[1]), snap1(c[2])];
const lvIdx = (v: number) => LV.indexOf(snap1(v));
const clampL = (i: number) => LV[Math.min(7, Math.max(0, i))];
const stepAll = (c: Rgb, n: number): Rgb => snap(c).map((v) => clampL(lvIdx(v) + n)) as Rgb;
const stepDom = (c: Rgb, n: number): Rgb => { const s = snap(c); const m = Math.max(...s); return s.map((v) => (v === m ? clampL(lvIdx(v) + n) : v)) as Rgb; };
const dark = (c: Rgb, f = 0.78): Rgb => snap(c.map((v) => v * f));
const eq = (a: Rgb, b: Rgb) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const WHITE: Rgb = [232, 232, 232], BLACK: Rgb = [0, 0, 0];

export function facemask(c: Rgb): [Rgb, Rgb] {
  c = snap(c);
  if (eq(c, BLACK)) return [[68, 68, 68], [0, 0, 0]];
  return [c, c.map((v) => (v <= 34 ? 0 : snap1(v * 0.68))) as Rgb];
}

function classicShell(c: Rgb): [Rgb, Rgb, Rgb] { c = snap(c); return [Math.max(...c) < 232 ? stepDom(c, 1) : stepAll(c, 1), c, stepDom(c, -1)]; }
function classicShade(c: Rgb, t: number): Rgb {
  c = snap(c);
  for (let i = 0; i < Math.abs(t); i++) {
    if (t > 0) { c = Math.max(...c) >= 232 ? stepAll(c, 1) : stepDom(c, 1); if (Math.max(...c) === 232) c = stepAll(c, 1); }
    else c = stepDom(c, -1);
  }
  return c;
}
function modernShell(c: Rgb): Rgb[] { c = snap(c); if (eq(c, WHITE)) return [[232, 232, 232], [200, 200, 200], [168, 168, 168], [136, 136, 136]]; return [1, 0.86, 0.72, 0.58].map((f) => snap(c.map((v) => v * f))); }
function modernShade(c: Rgb, t: number): Rgb {
  c = snap(c);
  if (t === 0) return c;
  if (t < 0) { c = dark(c); for (let i = 0; i < -t - 1; i++) c = stepAll(c, -1); return c; }
  for (let i = 0; i < t; i++) c = stepAll(c, 1);
  return c;
}

export type Pixels = (Rgb | null)[];

export function renderClassic(R: ArrayLike<number>, shell: Rgb, mask: Rgb, parts: Rgb[], blackmask: (Rgb | null)[]): Pixels {
  const s = classicShell(shell), g = [stepAll(s[1], 2), stepAll(s[1], 1)], m = facemask(mask), isBlack = eq(snap(mask), BLACK);
  const col: Record<number, Rgb> = { 1: s[0], 2: s[1], 3: s[2], 4: g[0], 5: g[1], 6: m[0], 7: m[1], 8: WHITE, 9: [168, 168, 168], 10: BLACK };
  const out: Pixels = new Array(48 * 48).fill(null);
  for (let i = 0; i < 48 * 48; i++) {
    const r = R[i];
    if (!r) continue;
    let c = r >= 20 ? classicShade(parts[(r - 20) >> 3] || BLACK, ((r - 20) & 7) - 3) : col[r];
    if (isBlack && blackmask[i] && (r === 6 || r === 7 || r === 10)) c = blackmask[i]!;
    out[i] = c;
  }
  return out;
}

export function renderModern(R: ArrayLike<number>, shell: Rgb, mask: Rgb, parts: Rgb[]): Pixels {
  const s = modernShell(shell), m = facemask(mask);
  const col: Record<number, Rgb> = { 1: s[0], 2: s[1], 3: s[2], 4: s[3], 5: m[0], 6: m[1], 7: WHITE, 8: [168, 168, 168], 9: [200, 200, 200], 10: [100, 100, 100], 11: BLACK, 12: s[3] };
  const out: Pixels = new Array(48 * 48).fill(null);
  for (let i = 0; i < 48 * 48; i++) { const r = R[i]; if (!r) continue; out[i] = r >= 20 ? modernShade(parts[(r - 20) >> 3] || BLACK, ((r - 20) & 7) - 3) : col[r]; }
  return out;
}

/** A logo for the decal: palette indexes (0 = transparent) and each index's color. */
export interface DecalLogo { w: number; h: number; px: ArrayLike<number>; pal: Record<number, Rgb> }

export function warp(logo: DecalLogo, p: DecalParams): Int32Array {
  const { w, h, px } = logo, Wd = Math.min(p.WMAX, (p.HR * w) / h), H = (Wd * h) / w, a = (p.ANG * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), Lg = Math.log(1 / p.SMIN), SS = p.SS;
  const out = new Int32Array(48 * 48);
  for (let Y = 0; Y < 48; Y++) for (let X = 0; X < 48; X++) {
    const cnt = new Map<number, number>();
    let n = 0;
    for (let i = 0; i < SS; i++) for (let j = 0; j < SS; j++) {
      const dx = X + (j + 0.5) / SS - p.CX, dy = Y + (i + 0.5) / SS - p.CY, u = dx * c - dy * s, v = dx * s + dy * c, t = (u + Wd / 2) / Wd;
      if (t < 0 || t > 1) continue;
      const sc = p.SMIN + (1 - p.SMIN) * t, vs = v / sc;
      if (vs < -H / 2 || vs >= H / 2) continue;
      const ts = Math.log(sc / p.SMIN) / Lg, iy = Math.min(h - 1, Math.max(0, Math.floor(((vs + H / 2) / H) * h)));
      let ix = Math.min(w - 1, Math.max(0, Math.floor(ts * w)));
      if (p.FLIP) ix = w - 1 - ix;
      const k = px[iy * w + ix];
      if (k) { cnt.set(k, (cnt.get(k) || 0) + 1); n++; }
    }
    if (n >= p.TH * SS * SS) {
      let best = 0, bv = -1;
      for (const [k, v] of cnt) if (v > bv) { bv = v; best = k; } // a tie: the color hit first in sample order
      out[Y * 48 + X] = best;
    }
  }
  return out;
}

export function applyDecal(out: Pixels, style: HelmetStyle, R: ArrayLike<number>, area: ArrayLike<number>, logo: DecalLogo, p: DecalParams, ring: Rgb | null): Pixels {
  const d = warp(logo, p);
  for (let i = 0; i < 48 * 48; i++) {
    if (!d[i] || !area[i]) { d[i] = 0; continue; }
    let c = snap(logo.pal[d[i]]);
    if (style === 'modern' && (R[i] === 3 || R[i] === 4)) c = dark(c, 0.85);
    out[i] = c;
  }
  if (ring) for (let i = 0; i < 48 * 48; i++) {
    if (d[i] || !area[i]) continue;
    const y = (i / 48) | 0, x = i % 48;
    let hit = false;
    for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1; b++) {
      const yy = y + a, xx = x + b;
      if (yy >= 0 && yy < 48 && xx >= 0 && xx < 48 && d[yy * 48 + xx]) { hit = true; break; }
    }
    if (hit) out[i] = snap(ring);
  }
  return out;
}

// ---------- the Team Designer's side: settings, template data, palette fit ----------

/** What the user chose, saved with the team (H-080: "save the placement settings with the team"). */
export interface HelmetBuild {
  style: HelmetStyle;
  template: string;
  shell: Rgb;
  mask: Rgb;
  /** Stripe colors A-D (the template uses as many as it has parts). */
  parts: Rgb[];
  /** The decal: the team's logo, an uploaded one (kept with the team), or none. */
  logo: 'primary' | 'upload' | 'none';
  upload?: DecalLogo;
  decal: { CX: number; CY: number; HR: number; WMAX: number; ANG: number; SMIN: number; FLIP: boolean };
  /** Outline color, or null for none. */
  ring: Rgb | null;
}

export function defaultBuild(style: HelmetStyle = 'classic'): HelmetBuild {
  const d = DECAL_DEFAULT[style];
  return {
    style, template: 'No Stripe', shell: [0, 34, 100], mask: [232, 232, 232], parts: [[232, 100, 0], [232, 232, 232], [100, 168, 232], [0, 0, 0]],
    logo: 'primary', decal: { CX: d.CX, CY: d.CY, HR: d.HR, WMAX: d.WMAX, ANG: d.ANG, SMIN: d.SMIN, FLIP: false }, ring: null,
  };
}

export interface Templates { roles: (s: HelmetStyle, t: string) => Uint8Array; area: (s: HelmetStyle) => Uint8Array; blackmask: (Rgb | null)[] }
export function templates(data: HelmetData): Templates {
  const cache = new Map<string, Uint8Array>();
  const rows = (r: string[]) => { const a = new Uint8Array(48 * 48); r.forEach((row, y) => { for (let x = 0; x < 48; x++) a[y * 48 + x] = parseInt(row.slice(2 * x, 2 * x + 2), 16); }); return a; };
  const bm: (Rgb | null)[] = new Array(48 * 48).fill(null);
  for (const [k, v] of Object.entries(data.blackmask)) bm[+k] = v;
  return {
    roles: (s, t) => {
      const key = `${s}/${t}`;
      if (!cache.has(key)) { const r = data[s][t]; if (!r) throw new Error(`No ${s} helmet template "${t}".`); cache.set(key, rows(r)); }
      return cache.get(key)!;
    },
    area: (s) => { const key = `area/${s}`; if (!cache.has(key)) cache.set(key, Uint8Array.from(data.area[s], (ch) => (ch === '1' ? 1 : 0))); return cache.get(key)!; },
    blackmask: bm,
  };
}

/** How many stripe colors a template uses (its highest part + 1). */
export function stripeParts(R: ArrayLike<number>): number {
  let n = 0;
  for (let i = 0; i < R.length; i++) if (R[i] >= 20) n = Math.max(n, ((R[i] - 20) >> 3) + 1);
  return n;
}

const rgbOf = (word: number): Rgb => [LV[(word >> 1) & 7], LV[(word >> 5) & 7], LV[(word >> 9) & 7]];
export const wordOf = (c: Rgb) => (lvIdx(c[0]) << 1) | (lvIdx(c[1]) << 5) | (lvIdx(c[2]) << 9);
export const rgbOfWord = rgbOf;

/** A team Art (its palette indexes) as a decal logo. */
export function decalFromArt(a: Art, palette: number[]): DecalLogo {
  let x0 = a.w, y0 = a.h, x1 = -1, y1 = -1;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (a.px[y * a.w + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return { w: 1, h: 1, px: [0], pal: {} };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Array(w * h).fill(0), pal: Record<number, Rgb> = {};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = a.px[(y + y0) * a.w + x + x0]; px[y * w + x] = v; if (v) pal[v] = rgbOf(palette[v]); }
  return { w, h, px, pal };
}

/** Renders a build: the template recolored, the logo on it (null logo = none). */
export function renderBuild(T: Templates, b: HelmetBuild, logo: DecalLogo | null): Pixels {
  const R = T.roles(b.style, b.template);
  const out = b.style === 'classic' ? renderClassic(R, b.shell, b.mask, b.parts, T.blackmask) : renderModern(R, b.shell, b.mask, b.parts);
  if (logo && b.logo !== 'none') applyDecal(out, b.style, R, T.area(b.style), logo, { ...DECAL_DEFAULT[b.style], ...b.decal }, b.ring);
  return out;
}

export const colorCount = (px: Pixels) => new Set(px.filter(Boolean).map((c) => c!.join())).size;

/** Merge cost between two colors (H-062's palette fit: 2Δr² + 4Δg² + 3Δb²). */
const cost = (a: Rgb, b: Rgb) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;

/**
 * Puts a rendered helmet into the team's shared palette. The logo's and wordmark's colors keep their slots; the helmet
 * reuses a slot with the same color, takes a free slot for a new color, and, when the 15 slots run out, its rarest extra
 * colors are merged into the nearest color it already has. Returns the new palette, the helmet Art and how many
 * colors were merged.
 */
export function fitHelmet(px: Pixels, palette: number[], keep: Art[]): { palette: number[]; helmet: Art; merged: number } {
  const pal = palette.slice();
  const used = new Set<number>();
  for (const a of keep) for (const v of colorsUsed(a)) used.add(v);
  const free = [...Array(15).keys()].map((i) => i + 1).filter((i) => !used.has(i));
  // the helmet's colors, most used first
  const counts = new Map<number, number>();
  for (const c of px) if (c) { const w = wordOf(c); counts.set(w, (counts.get(w) ?? 0) + 1); }
  const colors = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
  const slot = new Map<number, number>();
  for (const w of colors) {
    const same = [...used].find((i) => pal[i] === w) ?? [...slot.values()].find((i) => pal[i] === w);
    if (same !== undefined) { slot.set(w, same); continue; }
    if (free.length) { const i = free.shift()!; pal[i] = w; slot.set(w, i); }
  }
  let merged = 0;
  for (const w of colors) {
    if (slot.has(w)) continue;
    const c = rgbOf(w);
    const options = [...new Set([...slot.values(), ...used])];
    let best = options[0], bc = Infinity;
    for (const i of options) { const k = cost(c, rgbOf(pal[i])); if (k < bc) { bc = k; best = i; } }
    slot.set(w, best);
    merged++;
  }
  const helmet = blankArt(HELMET_SIZE.w, HELMET_SIZE.h, HELMET_SIZE.ox, HELMET_SIZE.oy);
  px.forEach((c, i) => { if (c) helmet.px[i] = slot.get(wordOf(c))!; });
  return { palette: pal, helmet, merged };
}
