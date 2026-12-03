// Opponents outside the season teams: the FCS (1994: I-AA and Division II) schools of the ROM's Real schedule
// (v2.2.0-rc.20 on; claude.ai project handoff H-075). The ROM has them as hidden teams after the historic teams,
// named in the manifest's FCS1 block: a team-table entry and a small block with names, no roster of their own, no
// record, no poll points, no stats. A game against one counts in the season team's record, never as a conference game.
// A dynasty has them only in a first season on the Real schedule; the schedules the app makes are season teams only.

import { rl, rw } from '../bytes';
import { entryOf, readManifest } from '../manifest';
import type { Dynasty } from './model';
import type { SaveGame } from './save';

/** The team byte of the engine's "to be decided"; a hidden team's number is below it and past the season teams. */
const TBD = 254;

/** True for a game-list team byte that is a hidden team (`teams` = the season teams; no historic team plays a season). */
export const isOutside = (t: number, teams: number) => t >= teams && t < TBD;

/** The hidden teams' names by team number, from the ROM ({} on a ROM without them). */
export function outsideTeams(rom: Uint8Array): Record<number, string> {
  const e = entryOf(readManifest(rom), 'FCS1');
  if (!e || e.address + 0x16 > rom.length || String.fromCharCode(...rom.subarray(e.address, e.address + 4)) !== 'FCS1') return {};
  const first = rw(rom, e.address + 6), count = rw(rom, e.address + 8), generic = rw(rom, e.address + 0xa);
  const out: Record<number, string> = {};
  for (const t of [...Array.from({ length: count }, (_, i) => first + i), generic]) {
    const block = rl(rom, 0x28dc + 4 * t);
    if (block < 0x200 || block + 0x20 > rom.length) continue;
    // The names: the block's third header word is their offset; the school's name is the first string (a word
    // with its length, then the text).
    const p = block + rw(rom, block + 4), len = rw(rom, p);
    if (len < 2 || len > 64 || p + len > rom.length) continue;
    let s = '';
    for (let i = p + 2; i < p + len && rom[i] !== 0; i++) s += String.fromCharCode(rom[i]);
    if (s) out[t] = s;
  }
  return out;
}

/** A hidden opponent's name: the ROM's ("Furman (AA)", "UC Davis (FCS)"), else what the edition calls such a school. */
export const outsideName = (d: Pick<Dynasty, 'outside' | 'edition'>, t: number): string =>
  d.outside?.[t] ?? (d.edition === '1994' ? 'I-AA opponent' : 'FCS opponent');

/** A game's hidden opponent (its team number), or null: one side is a season team and the other a hidden team. */
export const outsideOf = (g: SaveGame): number | null => (g.outside !== undefined && (g.visitor === null) !== (g.home === null) ? g.outside : null);

/** True for a game slot with a side still to be decided (a bowl or playoff slot), not a game against a hidden opponent. */
export const isOpenSlot = (g: SaveGame): boolean => (g.visitor === null || g.home === null) && outsideOf(g) === null;

/** A played game from one team's side: its points and the other side's, or null when the team isn't in it. */
export function sideOf(g: SaveGame, team: number): { us: number; them: number; home: boolean } | null {
  if (g.vs === null || g.hs === null || (g.visitor !== team && g.home !== team)) return null;
  if ((g.visitor === null || g.home === null) && outsideOf(g) === null) return null;
  const home = g.home === team;
  return { us: home ? g.hs : g.vs, them: home ? g.vs : g.hs, home };
}
