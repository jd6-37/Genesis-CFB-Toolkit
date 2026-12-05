// Player names and classes of a team the Team Designer writes (H-080; ROM lane's reply 3, 2026-12-04): the Season
// Editions' names set "NAM1" (Team Rosters: class, first and last name per roster slot). The game reads the copy that
// also holds the historic teams (its address at 0x2B107A: 2026 0x339728, 1994 0x3399E8); the copy at 0x2C0000 (the
// season teams only) shares the season teams' records. Both: "NAM1", team count (word), 0 (word), a long per team =
// its records' address; a record per roster slot: class byte (0 FR … 4 SR+, 0xFF none), first name, NUL, last
// name, NUL (packed). One team's records are rewritten in place when the new ones aren't longer; else they go into
// the free room (2026 0x2D0812-0x2D0FFF, 1994 0x2CADA3-0x2D0FFF, checked FF) and both tables are repointed.
// A team made by the Designer gets made-up names from the ROM's own name pool (a first name and a last name of
// different players, never a real player's full name).

import { gameText, type DynastyName } from '../dynasty/dynastyArea';
import { rng } from '../dynasty/model';

const NAM1 = [0x4e, 0x41, 0x4d, 0x31];
const GAME_NAMES_PTR = 0x2b107a;
const SEASON_NAMES = 0x2c0000;
/** Free room for a team's records that don't fit in place (ROM lane, 2026-12-04). */
const FREE: Record<number, [number, number]> = { 138: [0x2d0812, 0x2d1000], 107: [0x2cada3, 0x2d1000] };

const u16 = (d: Uint8Array, a: number) => (d[a] << 8) | d[a + 1];
const u32 = (d: Uint8Array, a: number) => ((d[a] << 24) | (d[a + 1] << 16) | (d[a + 2] << 8) | d[a + 3]) >>> 0;
const put32 = (d: Uint8Array, a: number, v: number) => { d[a] = v >>> 24; d[a + 1] = (v >>> 16) & 255; d[a + 2] = (v >>> 8) & 255; d[a + 3] = v & 255; };
const isSet = (d: Uint8Array, a: number) => a >= 0 && a + 8 <= d.length && NAM1.every((b, k) => d[a + k] === b);

/** The names sets in the ROM: the one the game reads first, then the season-teams copy (no repeats). */
export function nameTables(d: Uint8Array): number[] {
  const out: number[] = [];
  if (d.length > GAME_NAMES_PTR + 4) { const a = u32(d, GAME_NAMES_PTR); if (isSet(d, a)) out.push(a); }
  if (isSet(d, SEASON_NAMES) && !out.includes(SEASON_NAMES)) out.push(SEASON_NAMES);
  return out;
}
export const hasNames = (d: Uint8Array) => nameTables(d).length > 0;

/** A team's 32 records at `at`: the names and the bytes they take. */
function readRecords(d: Uint8Array, at: number): { names: (DynastyName | null)[]; len: number } {
  const names: (DynastyName | null)[] = [];
  let a = at;
  const str = () => { let s = ''; while (a < d.length && d[a] !== 0) s += String.fromCharCode(d[a++]); a++; return s; };
  for (let k = 0; k < 32; k++) {
    const cls = d[a++];
    const first = str(), last = str();
    names.push(cls === 0xff && !first && !last ? null : { cls, first, last });
  }
  return { names, len: a - at };
}

/** A team's names as the game shows them (null: no names set in this ROM, or no such team). */
export function readTeamNames(d: Uint8Array, slot: number): (DynastyName | null)[] | null {
  const t = nameTables(d)[0];
  if (t === undefined || slot >= u16(d, t + 4)) return null;
  return readRecords(d, u32(d, t + 8 + 4 * slot)).names;
}

function recordBytes(names: (DynastyName | null)[]): number[] {
  const out: number[] = [];
  for (let k = 0; k < 32; k++) {
    const n = names[k];
    if (!n) { out.push(0xff, 0, 0); continue; }
    out.push(n.cls & 0xff);
    for (const c of gameText(n.first, 23)) out.push(c.charCodeAt(0));
    out.push(0);
    for (const c of gameText(n.last, 23)) out.push(c.charCodeAt(0));
    out.push(0);
  }
  return out;
}

/** Why a team's names can't be written, or null. */
export function namesProblem(d: Uint8Array, slot: number, names: (DynastyName | null)[]): string | null {
  const tabs = nameTables(d);
  if (!tabs.length) return null; // no names in this ROM: nothing to write
  if (slot >= u16(d, tabs[0] + 4)) return 'This team has no player names in the ROM.';
  const old = readRecords(d, u32(d, tabs[0] + 8 + 4 * slot));
  const need = recordBytes(names).length;
  if (need <= old.len) return null;
  return freeAt(d, need) === null ? 'There is no free room for these player names: use shorter names.' : null;
}

function freeAt(d: Uint8Array, len: number): number | null {
  const tabs = nameTables(d);
  const room = FREE[u16(d, tabs[tabs.length - 1] + 4)] ?? FREE[u16(d, tabs[0] + 4)];
  if (!room) return null;
  for (let a = room[0]; a + len <= room[1]; a++) {
    let k = 0;
    while (k < len && d[a + k] === 0xff) k++;
    if (k === len) return a;
    a += k;
  }
  return null;
}

/** Writes a team's names (in place, or into the free room with both tables repointed). Changes `d`. */
export function writeTeamNames(d: Uint8Array, slot: number, names: (DynastyName | null)[]): void {
  const tabs = nameTables(d);
  if (!tabs.length) return;
  const p = namesProblem(d, slot, names);
  if (p) throw new Error(p);
  const at = u32(d, tabs[0] + 8 + 4 * slot);
  const old = readRecords(d, at);
  const bytes = recordBytes(names);
  if (bytes.length <= old.len) {
    d.set(bytes, at);
    d.fill(0xff, at + bytes.length, at + old.len); // the rest of the old records: unused
    return;
  }
  const to = freeAt(d, bytes.length)!;
  d.set(bytes, to);
  for (const t of tabs) if (slot < u16(d, t + 4) && u32(d, t + 8 + 4 * slot) === at) put32(d, t + 8 + 4 * slot, to);
  // the old records stay where they are, unreferenced (another table might still point there: none does today)
}

/**
 * Made-up names for a made roster: a first and a last name from different players of the ROM (both short enough for
 * the screen), never a real player's full name; classes spread FR to SR. `slots` are the roster slots to name.
 */
export function makeNames(d: Uint8Array, slots: number[], seed: number): Map<number, DynastyName> {
  const tabs = nameTables(d);
  const out = new Map<number, DynastyName>();
  if (!tabs.length) return out;
  const firsts: string[] = [], lasts: string[] = [];
  const real = new Set<string>();
  const t = tabs[0];
  for (let i = 0; i < u16(d, t + 4); i++) {
    for (const n of readRecords(d, u32(d, t + 8 + 4 * i)).names) {
      if (!n || !n.first || !n.last) continue;
      firsts.push(n.first); lasts.push(n.last); real.add(`${n.first} ${n.last}`);
    }
  }
  if (!firsts.length) return out;
  const r = rng(seed ^ 0x5eed);
  const pick = (xs: string[]) => xs[Math.floor(r() * xs.length)];
  const used = new Set<string>();
  for (const s of slots) {
    let first = '', last = '';
    for (let k = 0; k < 30 && (!first || real.has(`${first} ${last}`) || used.has(`${first} ${last}`)); k++) { first = pick(firsts); last = pick(lasts); }
    used.add(`${first} ${last}`);
    out.set(s, { cls: Math.floor(r() * 4), first, last });
  }
  return out;
}
