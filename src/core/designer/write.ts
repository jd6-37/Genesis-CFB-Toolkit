// Team Designer (H-080): writes a custom team into a team's slot.
// - The original game and its 36-team patches: Team Swap's writer (build.ts) with the team as its "CF97 team", so
//   the menu order, end zone, helmet base and card stunt helpers are the same as a swap's.
// - The 2026 Season Edition (138 teams): teams 0-35 are rebuilt in place (the block keeps its length); teams 36-137
//   are repacked from 0x2317A4 in order, no block crossing a 64 KB bank, the team table updated and the space after
//   the last block filled with FF (the ROM lane's logoswap.py, H-080).
// - The 1994 Season Edition (107 teams + 32 historic): the ROM lane's packing rule (H-080 reply 1): 0-35 in place;
//   36-106 in place when not longer, else moved alone to the first free room at or after 0x26AFA0; the historic teams
//   107-138 in place, else the first free room in 0x3C127E-0x3C37FF (cpuxy.py since rc.31 at 0x3C3800). No new block across a 64 KB line, FF in the
//   old place.
// - Both Season Editions also get the team's end zone (EZT), its card-stunt colors (the generic stunt) and no old
//   short names (the score box and bracket tables), the ROM lane's reply 2 and 3.

import { writeTeamNames } from './names';
import type { DynastyName } from '../dynasty/dynastyArea';
import { emptyKit, hasKits, kitIssues, ktabOf, readKits, writeKits, type TeamKit } from '../kits';
import { hasReport, readReport, reportProblems, showReport, writeOneReport, writeRawReport as putOwnReport } from '../walshReports';
import { rl, rw, wl, ww } from '../bytes';
import { BW_TABLE, parseBw95, type BwTeam } from '../bw95';
import { buildRom, fixChecksums, menuOrder, type SlotConfig } from '../build';
import { is1994Edition, isWideBw95 } from '../romfile';
import { bbox, packTiles, writeGroups, type Sprite } from '../sprites';
import { ratingProblems, readRating, writeRating, writeWeather } from '../teamRatings';
import { parseStyle, readStyle, styleProblems, writeStyle } from '../styles';
import { asCfTeam, blockBytes, MAX_BLOCK, teamProblems, type CustomTeam } from './team';
import { writeRoster, type MadeRoster } from './roster';
import { openRosterRom } from '../rosterRom';

/** The 2026 Season Edition's packed blocks (H-080, logoswap.py). */
export const PACK = { first: 36, last: 137, at: 0x2317a4, limit: 0x290000 };
/** The 1994 Season Edition's areas (H-080, ROM lane's reply 1). */
export const PACK94 = { seasonLast: 106, last: 138, moveAt: 0x26afa0, moveLimit: 0x290000, histAt: 0x3c127e, histLimit: 0x3c3800 };

/** Season Edition tables by team number (H-080, ROM lane's reply 2 and 3; checked in v2.2.0-rc.26). */
export const SEASON_TABLES = {
  endZone: 0x218500, // a word per team; 0 = the stock rule
  stunt: 0x217800, // the card stunt's pointer per team (a long)
  genericStunt: 0x001eef00,
  cheer: { '2026': 0x217a6c, '1994': 0x2179f0 }, // [cards, skirts, tops] per team, for the generic stunt
  shortNames: [0x2db3ea, 0x2de45c], // { word team, long string }, ends with 0xFFFF
  // The A-Z order the team steppers use (Game Setup, season Team Rosters / Stats): a byte per position (the team
  // there), then a byte per team (its position); the season teams only (2026 138, 1994 107). Found in v2.2.0-rc.32.
  order: 0x218300,
  position: 0x218400,
};
/** The teams the steppers step through (the 1994 historic teams aren't in it). */
const STEPPED = { '2026': PACK.last + 1, '1994': PACK94.seasonLast + 1 };

/** Puts the team in `slot` where its name sorts in the steppers' A-Z order; the others keep theirs (as Team Swap's
 *  menuOrder). Left alone when the tables aren't the two matching lists (a ROM that keeps them elsewhere). */
function sortInMenu(d: Uint8Array, slot: number, kind: '2026' | '1994') {
  const n = STEPPED[kind], T = SEASON_TABLES;
  if (slot >= n) return;
  const ord = [...d.subarray(T.order, T.order + n)];
  const ok = [...ord].sort((a, b) => a - b).every((x, i) => x === i) && ord.every((t, i) => d[T.position + t] === i);
  if (!ok) return;
  const names = parseBw95(d, n).map((t) => t.school);
  const next = menuOrder(names, new Set([slot]), ord);
  next.forEach((t, i) => { d[T.order + i] = t; d[T.position + t] = i; });
}

const G0 = { x: 3, y: -38 };
const G1 = { x: 3, y: -21 };
const shift = (g: Sprite[], dx: number, dy: number): Sprite[] => g.map((s) => ({ ...s, x: s.x + dx, y: s.y + dy }));
function strBytes(s: string): Uint8Array {
  const n = 2 + s.length;
  const out = new Uint8Array(n + (n & 1));
  ww(out, 0, out.length);
  for (let i = 0; i < s.length; i++) out[2 + i] = s.charCodeAt(i);
  return out;
}

/**
 * A team block for `t` laid out as Team Swap's writeBlock does (header, ratings group from `group`, uniforms,
 * mascot g0 / g1 / g2, helmet, names), then `roster` (0x80 bytes). With `size` the block is padded to that roster
 * offset (an in-place slot); without, it is as long as it needs to be.
 */
export function teamBlock(t: CustomTeam, group: Uint8Array, roster: Uint8Array, size?: number): Uint8Array {
  const cf = asCfTeam(t, -1);
  const lb = bbox(cf.logo);
  const cx = (lb.x0 + lb.x1) / 2, cy = (lb.y0 + lb.y1) / 2;
  const g0 = shift(cf.logo, Math.round(G0.x - cx), Math.round(G0.y - cy));
  const g1 = shift(cf.logo, Math.round(G1.x - cx), Math.round(G1.y - cy));
  const mascot = packTiles(cf.tiles, [g0, g1, cf.wordmark]);
  const helmet = packTiles(cf.tiles, [cf.helmet]);
  const mt = mascot.tiles.length / 32, ht = helmet.tiles.length / 32;
  const mmap = writeGroups(mascot.groups), hmap = writeGroups(helmet.groups);
  const names = [t.school, t.city, t.nickname].map(strBytes);
  const used = 0x54 + 10 + 32 * mt + 32 + mmap.length + 10 + 32 * ht + hmap.length + names.reduce((s, b) => s + b.length, 0);
  const rosterOff = size ?? used;
  if (used > rosterOff) throw new Error(`${t.school} needs ${used} bytes; this slot has ${rosterOff}.`);
  const out = new Uint8Array(rosterOff + 0x80);
  out.set(group.subarray(0, 8), 0x0c);
  t.home.forEach((c, i) => ww(out, 0x14 + 2 * i, c));
  t.away.forEach((c, i) => ww(out, 0x34 + 2 * i, c));
  let a = 0x54;
  wl(out, a, 10 + 32 * mt);
  wl(out, a + 4, 10 + 32 * mt + 32);
  ww(out, a + 8, mt);
  out.set(mascot.tiles, a + 10);
  t.palette.forEach((c, i) => ww(out, a + 10 + 32 * mt + 2 * i, c));
  out.set(mmap, a + 10 + 32 * mt + 32);
  a += 10 + 32 * mt + 32 + mmap.length;
  const helmetOff = a;
  wl(out, a, 0xffffffff);
  wl(out, a + 4, 10 + 32 * ht);
  ww(out, a + 8, ht);
  out.set(helmet.tiles, a + 10);
  out.set(hmap, a + 10 + 32 * ht);
  a += 10 + 32 * ht + hmap.length;
  const namesOff = a;
  for (const b of names) { out.set(b, a); a += b.length; }
  ww(out, 0, rosterOff);
  ww(out, 2, 0x14);
  ww(out, 4, namesOff);
  ww(out, 6, 0x0c);
  ww(out, 8, 0x54);
  ww(out, 10, helmetOff);
  out.set(roster.subarray(0, 0x80), rosterOff);
  return out;
}

export type DesignerRom = '36' | '2026' | '1994';
export const designerRomOf = (rom: Uint8Array): DesignerRom => (!isWideBw95(rom) ? '36' : is1994Edition(rom) ? '1994' : '2026');

/** Why a team can't go into `slot` of `rom` (empty if it can). */
export function writeProblems(rom: Uint8Array, slot: number, t: CustomTeam): string[] {
  const out = teamProblems(t);
  const kind = designerRomOf(rom);
  const n = blockBytes(t);
  if (n > MAX_BLOCK) out.push(`The team needs ${n} bytes; at most ${MAX_BLOCK} fit every slot. Use fewer tiles.`);
  {
    const teams = kind === '36' ? 36 : kind === '1994' ? PACK94.last + 1 : PACK.last + 1;
    if (slot < 0 || slot >= teams) out.push('Pick a team to replace.');
    else if (slot < 36) {
      const b = rl(rom, BW_TABLE + 4 * slot);
      if (n > rw(rom, b)) out.push(`The team needs ${n} bytes; this slot has ${rw(rom, b)}. Pick another team to replace, or use fewer tiles.`);
    }
  }
  if (t.walsh) out.push(...reportProblems(showReport(t.walsh)).map((p) => `Walsh Report: ${p}`));
  return out;
}

function rateAndStyle(rom: Uint8Array, slot: number, t: CustomTeam) {
  if (t.ovr || t.weather) {
    const p = ratingProblems(rom);
    if (p.length) throw new Error(`Team ratings can't be changed in this ROM: ${p.join('; ')}.`);
    if (t.ovr) writeRating(rom, slot, { off: t.ovr[0], def: t.ovr[1] });
    if (t.weather) writeWeather(rom, slot, t.weather);
  }
  if (t.offense !== undefined || t.defense !== undefined) {
    const p = styleProblems(rom);
    if (p.length) throw new Error(`Team styles can't be changed in this ROM: ${p.join('; ')}.`);
    const now = readStyle(rom, slot);
    writeStyle(rom, slot, {
      offense: t.offense === undefined ? now.offense : parseStyle('offense', t.offense),
      defense: t.defense === undefined ? now.defense : parseStyle('defense', t.defense),
    });
  }
}

/** A copy of `rom` with `t` in place of the team in `slot`; with `roster`, made players instead of the slot's. */
export function writeTeam(rom: Uint8Array, slot: number, t: CustomTeam, roster?: MadeRoster): Uint8Array {
  const out = writeTeamOnly(rom, slot, t);
  if (!roster) return out;
  writeRoster(openRosterRom(out, true), slot, roster);
  // its players' names and classes on the Season Editions (names.ts; the replaced team's otherwise stay)
  if (roster.players.some((p) => p.name)) {
    const names: (DynastyName | null)[] = Array.from({ length: 32 }, () => null);
    for (const p of roster.players) if (p.name) names[p.slot] = p.name;
    writeTeamNames(out, slot, names);
  }
  fixChecksums(out);
  return out;
}

function writeTeamOnly(rom: Uint8Array, slot: number, t: CustomTeam): Uint8Array {
  const errs = writeProblems(rom, slot, t);
  if (errs.length) throw new Error(errs.join(' '));
  if (designerRomOf(rom) === '36') {
    const bw = parseBw95(rom);
    const index = 0x7f00 + slot;
    const sc: SlotConfig = {
      slot, cf97: index, cf97School: t.school, school: t.school, city: t.city, nickname: t.nickname,
      home: t.home, away: t.away, endZone: t.endZone, celebration: t.celebration,
      offense: t.offense, defense: t.defense, ovr: t.ovr, weather: t.weather,
    };
    const built = buildRom(rom, bw, [asCfTeam(t, index)], [sc]).rom;
    if (t.walsh) { writeOneReport(built, slot, t.walsh); fixChecksums(built); }
    return built;
  }
  const out = rom.slice();
  if (designerRomOf(rom) === '1994') write1994(out, slot, designed(t));
  else writeWide(out, slot, designed(t));
  seasonTables(out, slot, { endZone: t.endZone, celebration: t.celebration }, designerRomOf(rom) as '2026' | '1994');
  sortInMenu(out, slot, designerRomOf(rom) as '2026' | '1994');
  rateAndStyle(out, slot, t);
  putKit(out, slot, t.kit ?? emptyKit());
  if (t.walsh && hasReport(out, slot)) writeOneReport(out, slot, t.walsh);
  fixChecksums(out);
  return out;
}

/** A team's alternate uniforms into the Season Editions' table (the replaced team's go; kits.ts). */
function putKit(d: Uint8Array, slot: number, kit: TeamKit) {
  if (!hasKits(d)) return;
  const kits = readKits(d);
  if (slot >= kits.length) return; // the 1994 historic teams aren't in the table
  kits[slot] = kit;
  const issues = kitIssues(kits, undefined, ktabOf(d).size);
  if (issues.length) throw new Error(`Alternate uniforms: ${issues[0]}`);
  writeKits(d, kits);
}

function blockAt(d: Uint8Array, i: number) { return rl(d, BW_TABLE + 4 * i); }
const blockLen = (d: Uint8Array, b: number) => rw(d, b) + 0x80;

/** The 2026 edition: rebuild in place (0-35) or repack the season blocks (36-137). */
type MakeBlock = (group: Uint8Array, roster: Uint8Array, size?: number) => Uint8Array;
const designed = (t: CustomTeam): MakeBlock => (group, roster, size) => teamBlock(t, group, roster, size);

function writeWide(d: Uint8Array, slot: number, make: MakeBlock) {
  const src = d.slice();
  const bl = Array.from({ length: PACK.last + 1 }, (_, i) => blockAt(src, i));
  for (let i = PACK.first; i < PACK.last; i++) if (!(bl[i] < bl[i + 1])) throw new Error("This ROM's team blocks aren't in the expected order.");
  if (bl[PACK.first] !== PACK.at) throw new Error("This ROM's team blocks don't start where the 2026 Season Edition's do.");
  const own = bl[slot];
  const group = src.slice(own + rw(src, own + 6), own + rw(src, own + 6) + 8);
  const roster = src.slice(own + rw(src, own), own + rw(src, own) + 0x80);
  if (slot < PACK.first) {
    const blk = make(group, roster, rw(src, own));
    d.set(blk, own);
    return;
  }
  const oldEnd = bl[PACK.last] + blockLen(src, bl[PACK.last]);
  let pos = PACK.at;
  const next = bl.slice();
  for (let i = PACK.first; i <= PACK.last; i++) {
    const blk = i === slot ? make(group, roster) : src.subarray(bl[i], bl[i] + blockLen(src, bl[i]));
    if (pos >> 16 !== (pos + blk.length - 1) >> 16) pos = (pos + 0xffff) & ~0xffff;
    if (pos + blk.length > PACK.limit) throw new Error('The team blocks no longer fit in their area. Use fewer tiles.');
    d.fill(0xff, i === PACK.first ? PACK.at : next[i - 1] + blockLen(d, next[i - 1]), pos);
    d.set(blk, pos);
    next[i] = pos;
    pos += blk.length;
  }
  if (pos < oldEnd) d.fill(0xff, pos, oldEnd);
  for (let i = PACK.first; i <= PACK.last; i++) wl(d, BW_TABLE + 4 * i, next[i]);
}

const crosses = (at: number, len: number) => at >> 16 !== (at + len - 1) >> 16;

/** Where a block can go in [from, limit): all FF, no other team's block, no 64 KB line, its roster 4-aligned. */
function freeRoom(d: Dynasty94Blocks, from: number, limit: number, len: number, rosterOff: number): number | null {
  for (let at = from + (from & 1); at + len <= limit; at += 2) {
    if ((at + rosterOff) & 3 || crosses(at, len) || d.used.some(([a, b]) => at < b && a < at + len)) continue;
    let k = 0;
    while (k < len && d.rom[at + k] === 0xff) k++;
    if (k === len) return at;
    at += k & ~1; // the next try starts past the byte that isn't free
  }
  return null;
}
interface Dynasty94Blocks { rom: Uint8Array; used: [number, number][] }

/** The 1994 edition (ROM lane's packing rule, H-080 reply 1). */
function write1994(d: Uint8Array, slot: number, make: MakeBlock) {
  const src = d.slice();
  const own = blockAt(src, slot);
  const group = src.slice(own + rw(src, own + 6), own + rw(src, own + 6) + 8);
  const roster = src.slice(own + rw(src, own), own + rw(src, own) + 0x80);
  if (slot < PACK.first) { d.set(make(group, roster, rw(src, own)), own); return; }
  const blk = make(group, roster);
  const oldLen = blockLen(src, own);
  if (blk.length <= oldLen && !crosses(own, blk.length) && !((own + rw(blk, 0)) & 3)) {
    d.fill(0xff, own, own + oldLen);
    d.set(blk, own);
    return;
  }
  const used: [number, number][] = [];
  for (let i = 0; i <= PACK94.last; i++) if (i !== slot) { const b = blockAt(src, i); used.push([b, b + blockLen(src, b)]); }
  const room = { rom: src, used };
  const at = slot <= PACK94.seasonLast
    ? freeRoom(room, PACK94.moveAt, PACK94.moveLimit, blk.length, rw(blk, 0))
    : freeRoom(room, PACK94.histAt, PACK94.histLimit, blk.length, rw(blk, 0));
  if (at === null) throw new Error('There is no free room for a team this size in this ROM. Use fewer tiles.');
  d.fill(0xff, own, own + oldLen);
  d.set(blk, at);
  wl(d, BW_TABLE + 4 * slot, at);
}

/** End zone, card-stunt colors and short names (both Season Editions). */
function seasonTables(d: Uint8Array, slot: number, t: { endZone: number; celebration: number[]; stunt?: number }, kind: '2026' | '1994') {
  const T = SEASON_TABLES;
  ww(d, T.endZone + 2 * slot, t.endZone);
  wl(d, T.stunt + 4 * slot, t.stunt ?? T.genericStunt);
  t.celebration.forEach((c, i) => ww(d, T.cheer[kind] + 6 * slot + 2 * i, c));
  for (const at of T.shortNames) {
    for (let a = at; rw(d, a) !== 0xffff && a < at + 6 * 300; a += 6) if (rw(d, a) === slot) ww(d, a, 0x7ffe); // never matches
  }
}

/**
 * A team's block as it is in `src` (a Season Edition ROM), its group and roster from the slot it goes into, its roster
 * moved to `size` when given (an in-place slot).
 */
function rawBlock(src: Uint8Array, srcSlot: number): MakeBlock {
  const b = blockAt(src, srcSlot);
  const namesOff = rw(src, b + 4);
  let end = namesOff;
  for (let k = 0; k < 3; k++) end += rw(src, b + end);
  end += end & 1;
  return (group, roster, size) => {
    const rosterOff = size ?? end;
    if (end > rosterOff) throw new Error(`The team needs ${end} bytes; this slot has ${rosterOff}.`);
    const out = new Uint8Array(rosterOff + 0x80).fill(0xff, end, rosterOff);
    out.set(src.subarray(b, b + end));
    ww(out, 0, rosterOff);
    out.set(group.subarray(0, 8), rw(src, b + 6));
    out.set(roster.subarray(0, 0x80), rosterOff);
    return out;
  };
}

/**
 * A copy of `rom` with the team of `src`'s `srcSlot` in `slot` (both Season Editions of the same edition): its block as
 * it is (logos, helmet, names, uniforms), its end zone, card stunt and cheer colors; the slot's ratings group and
 * roster stay. For a dynasty's team that comes back in another team's place (programs.ts, H-080).
 */
export function moveTeam(rom: Uint8Array, slot: number, src: Uint8Array, srcSlot: number): Uint8Array {
  const kind = designerRomOf(rom);
  if (kind === '36' || designerRomOf(src) !== kind) throw new Error('Teams move only between ROMs of the same Season Edition.');
  const out = rom.slice();
  if (kind === '1994') write1994(out, slot, rawBlock(src, srcSlot));
  else writeWide(out, slot, rawBlock(src, srcSlot));
  const T = SEASON_TABLES;
  seasonTables(out, slot, {
    endZone: rw(src, T.endZone + 2 * srcSlot),
    celebration: [0, 1, 2].map((i) => rw(src, T.cheer[kind] + 6 * srcSlot + 2 * i)),
    stunt: rl(src, T.stunt + 4 * srcSlot),
  }, kind);
  sortInMenu(out, slot, kind);
  // its alternate uniforms and Walsh Report go with it
  if (hasKits(src) && srcSlot < readKits(src).length) putKit(out, slot, readKits(src)[srcSlot]);
  if (hasReport(src, srcSlot) && hasReport(out, slot)) putOwnReport(out, slot, readReport(src, srcSlot));
  fixChecksums(out);
  return out;
}

/** The team now in `slot` (for read-back checks and the Replace step's preview). */
export const teamInSlot = (rom: Uint8Array, slot: number): BwTeam => parseBw95(rom, slot + 1)[slot];
export { readRating };
