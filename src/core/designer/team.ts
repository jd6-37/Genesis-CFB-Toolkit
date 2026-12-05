// Team Designer (H-080): a custom team, as the user designs it and as the team file stores it. A custom team always
// takes the place of a team in the ROM (user, 2026-12-04); write.ts writes it.

import type { TeamKit } from '../kits';
import type { Report } from '../walsh';
import type { BwTeam } from '../bw95';
import type { CfTeam } from '../cf97';
import { CITY, MAX_LEN, NAME_CHARS, NICKNAME_FIX } from '../defaults';
import { defaultEndZone, mapUniform } from '../colors';
import { defaultCelebration } from '../celebration';
import { artFromSprites, blankArt, coverArt, joinCovers, trimArt, type Art } from './art';
import { writeGroups } from '../sprites';
import type { HelmetBuild } from './helmet';

export interface CustomTeam {
  school: string;
  city: string;
  nickname: string;
  /** The mascot palette: 16 Genesis color words; 0 is transparent. Logo, wordmark and helmet share it. */
  palette: number[];
  logo: Art;
  wordmark: Art;
  helmet: Art;
  /** 16 uniform words each, BW95's layout (colors.ts UNIFORM_FIELDS). */
  home: number[];
  away: number[];
  endZone: number;
  /** [cards, skirts and pom-poms, tops] of the cheerleaders' card stunt. */
  celebration: [number, number, number];
  /** Home weather weights [Fair, Windy, Rain, Snow], 0-15. */
  weather?: [number, number, number, number];
  /** Team OVR [offense, defense], 0-99. */
  ovr?: [number, number];
  offense?: string;
  defense?: string;
  /** Dynasty only: stars 1-6 (from the roster's OVR unless the user sets it) and the academic grade. */
  prestige?: number;
  academics?: string;
  /** The helmet builder's settings (template, colors, logo placement), when the helmet was built with it. */
  helmetBuild?: HelmetBuild;
  /** Alternate uniforms for the controller screen's picker (Season Editions; kits.ts): extra helmets, jerseys and
   *  pants, and whether it wears white at home. Absent = none (the replaced team's are cleared). */
  kit?: TeamKit;
  /** The head coach's name for the Walsh Report (the Toolkit; a dynasty uses its own coach). */
  coach?: string;
  /** The Walsh Report (walshNew.ts makes one; the user can edit it). Absent = written when the team is placed. */
  walsh?: Report;
}

/** Where new art sits in the game's sprite coordinates (medians of BW95's and CF97's teams). */
export const LOGO_SIZE = { w: 72, h: 56 };
export const WORDMARK_SIZE = { w: 104, h: 16, centerX: 3, y: -16 };
/** New wordmarks are drawn on 104 × 16 (the Assets lane's size); the game's own run to 120 wide and 24 tall (BYU, 1994 editions), so up to
 *  that is accepted for art read from a ROM. */
export const WORDMARK_MAX = { w: 120, h: 24 };
export const HELMET_SIZE = { w: 48, h: 48, ox: -26, oy: -25 };

export const newWordmark = () => blankArt(WORDMARK_SIZE.w, WORDMARK_SIZE.h, WORDMARK_SIZE.centerX - WORDMARK_SIZE.w / 2, WORDMARK_SIZE.y);
export const newHelmet = () => blankArt(HELMET_SIZE.w, HELMET_SIZE.h, HELMET_SIZE.ox, HELMET_SIZE.oy);
export const newLogo = () => blankArt(LOGO_SIZE.w, LOGO_SIZE.h, -LOGO_SIZE.w / 2, -LOGO_SIZE.h);

/** A BW95 team (the original game or a Season Edition) as a starting point: its small logo, wordmark and helmet. */
export function teamFromBw(bw: BwTeam): CustomTeam {
  const pal = bw.mascot.palette ?? Array(16).fill(0);
  return {
    school: bw.school, city: bw.city, nickname: bw.nickname,
    palette: pal.slice(),
    logo: artFromSprites(bw.mascot.tiles, bw.mascot.groups[1] ?? []),
    wordmark: artFromSprites(bw.mascot.tiles, bw.mascot.groups[2] ?? []),
    helmet: artFromSprites(bw.helmet.tiles, bw.helmet.groups[0] ?? []),
    home: bw.home.slice(), away: bw.away.slice(),
    endZone: defaultEndZone(bw.home),
    celebration: defaultCelebration(bw.home),
  };
}

/** A College Football USA '96 / '97 team as a starting point. Its uniforms are mapped onto `slotTeam`'s layout. */
export function teamFromCf(cf: CfTeam, slotTeam?: BwTeam): CustomTeam {
  const home = slotTeam ? mapUniform(cf.home, slotTeam.home) : cf.home.slice();
  const away = slotTeam ? mapUniform(cf.away, slotTeam.away) : cf.away.slice();
  let nickname = NICKNAME_FIX[cf.school] ?? cf.nickname;
  if (nickname.length > MAX_LEN.nickname) nickname = nickname.split(' ').slice(1).join(' ') || nickname;
  return {
    school: cf.school.slice(0, MAX_LEN.school), city: (CITY[cf.school] ?? '').slice(0, MAX_LEN.city), nickname: nickname.slice(0, MAX_LEN.nickname),
    palette: cf.logoPalette.slice(),
    logo: artFromSprites(cf.tiles, cf.logo),
    wordmark: artFromSprites(cf.tiles, cf.wordmark),
    helmet: artFromSprites(cf.tiles, cf.helmet),
    home, away,
    endZone: defaultEndZone(home),
    celebration: defaultCelebration(home),
  };
}

/** What's wrong with a team before it can be written (empty when nothing). */
export function teamProblems(t: CustomTeam): string[] {
  const out: string[] = [];
  for (const k of ['school', 'city', 'nickname'] as const) {
    const v = t[k];
    if (!v.trim()) out.push(`The ${k} is empty.`);
    if (v.length > MAX_LEN[k]) out.push(`The ${k} is longer than ${MAX_LEN[k]} characters.`);
    if (!NAME_CHARS.test(v)) out.push(`The ${k} has a character the game can't show (letters, numbers, space and . , & ' - only).`);
  }
  if (t.palette.length !== 16) out.push('The palette needs 16 colors.');
  const { mascotTiles, helmetTiles } = artTiles(t);
  if (!mascotTiles) out.push('The logo is empty.');
  if (!helmetTiles) out.push('The helmet is empty: build it on the Logo and art step.');
  if (helmetTiles > 36) out.push(`The helmet uses ${helmetTiles} tiles; the game takes 36 at most.`);
  const wm = trimArt(t.wordmark);
  if (wm.w > WORDMARK_MAX.w || wm.h > WORDMARK_MAX.h) out.push(`The wordmark is bigger than ${WORDMARK_MAX.w} × ${WORDMARK_MAX.h}.`);
  return out;
}

/** The team as CF97-style art (what Team Swap's block writer takes): one tile block, logo / wordmark / helmet groups. */
export function teamArt(t: CustomTeam) {
  const logo = coverArt(trimArt(t.logo));
  const wordmark = coverArt(trimArt(t.wordmark));
  const helmet = coverArt(trimArt(t.helmet));
  const { tiles, groups } = joinCovers([logo, wordmark, helmet]);
  return { tiles, logo: groups[0], wordmark: groups[1], helmet: groups[2] };
}

export function artTiles(t: CustomTeam) {
  const a = teamArt(t);
  const n = (g: { size: number }[]) => g.reduce((s, x) => s + (((x.size >> 2) & 3) + 1) * ((x.size & 3) + 1), 0);
  // The logo is drawn twice (big and small) from the same tiles.
  return { mascotTiles: n(a.logo) + n(a.wordmark), helmetTiles: n(a.helmet), logo: n(a.logo), wordmark: n(a.wordmark) };
}

const strLen = (s: string) => { const n = 2 + s.length; return n + (n & 1); };

/** Bytes the team block needs before the roster (H-080: a team must stay at or under 3,800 to fit any slot). */
export function blockBytes(t: CustomTeam): number {
  const a = teamArt(t);
  const mt = a.tiles.length / 32 - a.helmet.reduce((s, x) => s + (((x.size >> 2) & 3) + 1) * ((x.size & 3) + 1), 0);
  const ht = a.tiles.length / 32 - mt;
  const mmap = writeGroups([a.logo, a.logo, a.wordmark]).length;
  const hmap = writeGroups([a.helmet]).length;
  return 0x54 + 10 + 32 * mt + 32 + mmap + 10 + 32 * ht + hmap + strLen(t.school) + strLen(t.city) + strLen(t.nickname);
}
export const MAX_BLOCK = 3800;

/** The team as a CfTeam, so Team Swap's writer (build.ts) can write it. `index` must not be a real CF97 record. */
export function asCfTeam(t: CustomTeam, index: number): CfTeam {
  const a = teamArt(t);
  return {
    index, school: t.school, stadium: '', nickname: t.nickname,
    tiles: a.tiles, logoPalette: t.palette.slice(), home: t.home.slice(), away: t.away.slice(),
    logo: a.logo, wordmark: a.wordmark, helmet: a.helmet,
    weather: 0, offense: 0, defense: 0,
  };
}
