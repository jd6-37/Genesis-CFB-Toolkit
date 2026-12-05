// Team Designer (H-080): a made-up roster for a custom team, from the ROM's own rosters. Every rating of every slot is
// drawn from what that slot looks like across all the ROM's teams, at the strength the user picks (a percentile: 50 =
// a middle-of-the-pack team in this ROM), shifted by a style, with some spread between players. Jersey numbers come
// from real players of the same slot, with no number twice. On the Season Editions with the v8 tables the ratings are
// fine values (the record's step plus the fine table's offset); elsewhere the game's 16 steps. Players' names and
// classes on the Season Editions stay the replaced team's for now (H-080: Needs from the ROM lane).

import { makeNames } from './names';
import type { DynastyName } from '../dynasty/dynastyArea';
import { shownV8, stepAndOffset, V8_SLOT_POOLS } from '../ratingsV8';
import { FINE_TABLE, readFineOffsets } from '../dynasty/fine';
import { GROUP_ATTRS, type Group, type SlotDef } from '../rosterLayouts';
import { readPlayer, teamLayout, writePlayer, type Player, type RosterRom } from '../rosterRom';
import { romIsV8 } from '../rosterV8';

export type RosterStyle = 'balanced' | 'offense' | 'defense' | 'run' | 'pass';
export const ROSTER_STYLES: { value: RosterStyle; label: string }[] = [
  { value: 'balanced', label: 'Balanced' }, { value: 'offense', label: 'Offense first' }, { value: 'defense', label: 'Defense first' },
  { value: 'run', label: 'Run first' }, { value: 'pass', label: 'Air raid' },
];

/** One generated player: the jersey number byte and the six ratings as fine values (0-247; weight as its step). */
/** A made player; `name` on ROMs with player names (the Season Editions: names.ts). */
export interface MadePlayer { slot: number; numberByte: number; fine: number[]; name?: DynastyName }
export interface MadeRoster { strength: number; style: RosterStyle; seed: number; players: MadePlayer[] }

const OFFENSE: Group[] = ['QB', 'RB', 'OL', 'REC'];
const DEFENSE: Group[] = ['DL', 'LB', 'DB'];
function shift(style: RosterStyle, g: Group): number {
  const d = 0.12;
  if (style === 'offense') return OFFENSE.includes(g) ? d : DEFENSE.includes(g) ? -d : 0;
  if (style === 'defense') return DEFENSE.includes(g) ? d : OFFENSE.includes(g) ? -d : 0;
  if (style === 'run') return g === 'RB' || g === 'OL' ? d : g === 'QB' || g === 'REC' ? -d : 0;
  if (style === 'pass') return g === 'QB' || g === 'REC' ? d : g === 'RB' ? -d : 0;
  return 0;
}

/** A small seeded random (mulberry32), so a roster comes back the same from its seed. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const quantile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];

/** A slot's rating as a fine value (weight: the step). */
function fineOf(rom: RosterRom, v8: boolean, team: number, slot: number, i: number, p: Player): number {
  if (i === 0) return p.ratings[0];
  return v8 ? Math.max(0, 16 * p.ratings[i] + readFineOffsets(rom.data, team, slot)[i]) : 16 * p.ratings[i] + 8;
}

/** Every team's values per slot and rating, sorted (the distributions the generator draws from). */
function distributions(rom: RosterRom, skip: number) {
  const v8 = romIsV8(rom);
  const out = new Map<number, number[][]>();
  for (const t of rom.teams) {
    if (t.index === skip) continue;
    for (const def of teamLayout(rom, t.index)) {
      const p = readPlayer(rom, t.index, def.slot);
      const row = out.get(def.slot) ?? GROUP_ATTRS[def.group].map(() => []);
      GROUP_ATTRS[def.group].forEach((_, i) => row[i].push(fineOf(rom, v8, t.index, def.slot, i, p)));
      out.set(def.slot, row);
    }
  }
  for (const row of out.values()) for (const a of row) a.sort((x, y) => x - y);
  return { v8, dist: out };
}

/** How strong each of the ROM's teams is, as a percentile of its ratings against the same slots elsewhere. */
export function teamStrengths(rom: RosterRom): { index: number; school: string; strength: number; raw: number }[] {
  const { v8, dist } = distributions(rom, -1);
  const rank = (a: number[], v: number) => { let lo = 0; while (lo < a.length && a[lo] < v) lo++; let hi = lo; while (hi < a.length && a[hi] === v) hi++; return (lo + hi) / 2 / a.length; };
  const raw = rom.teams.map((t) => {
    let s = 0, n = 0;
    for (const def of teamLayout(rom, t.index)) {
      const p = readPlayer(rom, t.index, def.slot);
      GROUP_ATTRS[def.group].forEach((_, i) => { if (i) { s += rank(dist.get(def.slot)![i], fineOf(rom, v8, t.index, def.slot, i, p)); n++; } });
    }
    return { index: t.index, school: t.school, raw: s / n };
  });
  const sorted = raw.map((x) => x.raw).sort((a, b) => a - b);
  return raw.map((x) => ({ index: x.index, school: x.school, raw: x.raw, strength: Math.round((100 * sorted.indexOf(x.raw)) / Math.max(1, sorted.length - 1)) }));
}

/** A new roster for `slot`'s place in `rom` (the slot's own players aren't used as a source). */
export function makeRoster(rom: RosterRom, slot: number, strength: number, style: RosterStyle, seed: number): MadeRoster {
  const { dist } = distributions(rom, slot);
  const r = rng(seed);
  // A real team's players are a mix of strong and weak, so a strength percentile maps to the average percentile of the
  // team at that rank in this ROM (drawing every slot at the raw percentile would overshoot both ends).
  const raws = teamStrengths(rom).filter((t) => t.index !== slot).map((t) => t.raw).sort((a, b) => a - b);
  const target = quantile(raws, clamp01(strength / 100));
  const used = new Set<number>();
  const players: MadePlayer[] = [];
  const numbersBySlot = new Map<number, number[]>();
  for (const t of rom.teams) if (t.index !== slot) for (const def of teamLayout(rom, t.index)) {
    const a = numbersBySlot.get(def.slot) ?? [];
    a.push(readPlayer(rom, t.index, def.slot).numberByte);
    numbersBySlot.set(def.slot, a);
  }
  for (const def of teamLayout(rom, slot)) {
    const d = dist.get(def.slot)!;
    const pp = clamp01(target + shift(style, def.group) + 0.12 * gauss(r));
    const fine = GROUP_ATTRS[def.group].map((_, i) => Math.round(quantile(d[i], clamp01(pp + 0.07 * gauss(r)))));
    const nums = numbersBySlot.get(def.slot) ?? [0];
    let numberByte = nums[Math.floor(r() * nums.length)];
    for (let k = 0; k < 50 && used.has(numberByte); k++) numberByte = nums[Math.floor(r() * nums.length)];
    for (let n = 0; used.has(numberByte) && n < 100; n++) numberByte = ((Math.floor(n / 10) << 4) | (n % 10)) & 255; // any free BCD number
    used.add(numberByte);
    players.push({ slot: def.slot, numberByte, fine });
  }
  const names = makeNames(rom.data, players.map((p) => p.slot), seed);
  for (const p of players) { const n = names.get(p.slot); if (n) p.name = n; }
  return { strength, style, seed, players };
}

/** Writes a made roster into `slot` (the record's steps, and on v8 ROMs the fine table's offsets). */
export function writeRoster(rom: RosterRom, slot: number, made: MadeRoster): void {
  const v8 = romIsV8(rom);
  for (const m of made.players) {
    const ratings = m.fine.map((f, i) => (i === 0 ? f : v8 ? stepAndOffset(f).step : Math.max(0, Math.min(15, Math.round((f - 8) / 16)))));
    writePlayer(rom, slot, m.slot, { numberByte: m.numberByte, ratings });
    if (v8) {
      const a = FINE_TABLE + (slot * 32 + m.slot) * 3;
      const offs = m.fine.map((f, i) => (i === 0 ? 0 : stepAndOffset(f).off & 15));
      rom.data.set([(offs[0] << 4) | offs[1], (offs[2] << 4) | offs[3], (offs[4] << 4) | offs[5]], a);
    }
  }
}

/** A player's average rating for previews (weight left out), as Team Rosters numbers it: the v8 0-99 numbers where
 *  the ROM has them, else the 16 steps shown as 0-99. */
export function madeOverall(rom: RosterRom, m: MadePlayer): number {
  const v8 = romIsV8(rom);
  const keys = V8_SLOT_POOLS[m.slot] ?? [];
  const shown = m.fine.slice(1).map((f, k) => (v8 && keys[k + 1] ? shownV8(keys[k + 1]!, f) : Math.floor((Math.max(0, Math.min(15, Math.round((f - 8) / 16))) * 100) / 15)));
  return Math.round(shown.reduce((a, b) => a + b, 0) / shown.length);
}
export type { SlotDef };
