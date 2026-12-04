// The Dynasty: a multi-season record kept by the app (the app owns the players; the ROM and the save
// only show them). Creation from the user's 138-team ROM and the built-in College Football 27 ratings,
// and importing battery saves into seasons. Pure functions, no DOM. Spec: claude.ai project notes
// bw95-dynasty-spec.md (also Bill-Walsh-95-Modding/dynasty/).

import { openRosterRom, readPlayer } from '../rosterRom';
import { outsideTeams } from './outside';
import { parseCsv, type Sheet } from '../rosterSheet';
import { readWideSeason, wideSeasonProblems } from '../seasonWide';
import type { ConfWeeks, DSchedule } from './schedule';
import type { DSnapshot } from './snapshot';
import type { SeasonAwards } from './awards';
import { parseBw95 } from '../bw95';
import { teamsOf } from '../wide';
import type { Attr, Group } from '../rosterLayouts';
import { ratingProblems, readRating, type TeamRating } from '../teamRatings';
import { readDynastySave, type DynastySave } from './save';
import { midSeasonProblem, newerRomMessage, readManifest, type Elvb } from '../manifest';
import { startingPrestige } from './prestige';
import { buildRosters } from './rosters';
import { ovrOf, ratingsFromSlot, setRatingScale, valueOfFine, type Ratings } from './ratings';
import { GROUP_ATTRS } from '../rosterLayouts';
import { hasFineRatings, readFineOffsets } from './fine';
import { romUniformsOf, whiteHomeOf } from './kit';
import { assignBlack, skinFor } from './appearance';
import { recordYear, type YearRecord } from './career';
import { DYNASTY_EDITION, dynastyRomId, hasDynastyHooks, readStamp } from './dynastyArea';
import { editionOf, editionOfRom } from './edition';

/** Version 2 (2026-11-12): players keep the Bill Walsh '95 ratings (ratings.ts); version 1 dynasties (CFB 27 ratings) aren't supported. */
export const DYNASTY_FILE = { app: 'genesis-cfb-toolkit', tool: 'dynasty', version: 2 } as const;

export const CLASSES = ['FR', 'SO', 'JR', 'SR', 'SR+'] as const;
export type ClassYear = (typeof CLASSES)[number];

export interface DTeam {
  /** The ROM's team number (index in the team table). */
  index: number;
  school: string;
  nickname: string;
  city: string;
  /** Home uniform colors from the ROM (Genesis color words): team color, helmet, jersey, pants. */
  colors: number[];
  /** A custom team (H-080, programs.ts): its Team Designer team, written into every season ROM, and its own
   *  academic grade (absent = the school's). */
  custom?: import('../designer/team').CustomTeam;
  academics?: string;
  /** A game team now in another slot (or out of the game): the slot its art is in, in the dynasty's ROM. Absent = its
   *  own slot (programs.ts). */
  romSlot?: number;
}

export interface DPlayer {
  id: number;
  first: string;
  last: string;
  pos: string;
  /** Current team (null once he has left). */
  team: number | null;
  cls: ClassYear;
  jersey: number;
  heightIn: number;
  weight: number;
  /** His weight when he joined the dynasty (new players are modeled on this, not on the pounds put on since). Absent = `weight`. */
  weight0?: number;
  hometown: string;
  state: string;
  /** OVR at his position from his ratings (ovr.ts formulas on the shown numbers). */
  ovr: number;
  /** His Bill Walsh '95 ratings: the numbers the game shows, 0-100 (Weight in the game's pounds); ratings.ts. */
  ratings: Ratings;
  /** Skin tone 0-3 (SKIN_TONES in appearance.ts: 0-1 White players, 2-3 Black players), for the app's portraits only (the game uses one tone). */
  skin: number;
  /** Changes the user made to his generated portrait (headshot.ts `LookEdit`; editable any time, not in the ROM). */
  look?: import('./headshot').LookEdit;
  /** His real look from his 2026 roster headshot (realLooks.ts; starting players of 2026 dynasties): between the generated look and `look`. */
  real?: import('./headshot').LookEdit;
  /** 2 = made since the headshots' new hair styles (2026-11-18): his generated look can use any style. Absent = the earlier styles, so existing players keep their hair. */
  lookV?: 2;
  /** 1994 dynasties (redshirts.ts): he has used his redshirt year; shown as "SO(RS)". */
  rs?: boolean;
  /** NIL pay this season, dollars (nil.ts; NIL dynasties only). */
  nil?: number;
  /** The FCS school he transferred up from and his seasons there, with stats (fcs.ts; not in the dynasty's records). */
  fcs?: { school: string; seasons: import('./fcs').FcsSeason[] };
  /** 'away': on a team that's out of the game (programs.ts); he comes back with it, or not. */
  status: 'active' | 'graduated' | 'pro' | 'transferred' | 'cut' | 'away';
  /** status 'away': the id of the team he's out of the game with (programs.ts); `team` is null meanwhile. */
  awayWith?: number;
  /** The CFB 27 player ID for the starting players. */
  srcId?: number;
  /** His archetype (scouting.ts), from the player he was modeled on; older players have none (worked out when shown). */
  arch?: string;
  /** Hidden potential, 40-99 with 70 average: how fast he grows (progression.ts), set at the first offseason or when he
      signs. Before 2026-11-30 it was the OVR he could reach (no potScale); migratePotential converts it. */
  pot?: number;
  potScale?: number;
  /** Offseason trainings he has had in the dynasty (his ceiling tag shows from the first; ceiling.ts). */
  trained?: number;
  /** Signed in a dynasty signing class (stars 1-5; 0 = walk-on), and the year he signed. */
  recruit?: { stars: number; year: number; /** Signed out of a junior college (1994 dynasties): he arrived as a sophomore or a junior. */ jc?: true };
  /** Year he left (graduated, went pro, transferred out, cut). */
  leftYear?: number;
  /** Moves through the transfer portal. */
  transfers?: { year: number; from: number; to: number | null }[];
  /** His last position change in the lineup editor: the season's year and the position he had. */
  posChange?: { year: number; from: string };
  /** His ratings each season he was on a team, oldest first (career.ts). */
  years?: YearRecord[];
}

export interface SaveImport {
  /** ISO time of the import. */
  at: string;
  /** Games with a result in this save. */
  played: number;
  /** Completed weeks (every game with a result). */
  weeksDone: number;
  /** The save's data bytes (packed), base64. */
  data: string;
  /** The save's build stamp at import (save layout 2; H-033), when the ROM wrote one. */
  elvb?: Elvb;
  /** The uploaded file itself, gzipped, base64: kept on the 10 newest imports so it can be downloaded again
   *  (keptSaves.ts; user, 2026-11-27). The stats come from `data`, which every import keeps. */
  file?: string;
  /** The uploaded file's name. */
  fileName?: string;
}

/** The base ROM's build a season ROM was written from (H-033), from its manifest. */
/** One side of a bowl: who it invites (the ROM's four slot kinds, bowls94.py). Conference 10 = Independents. */
export type BowlSide =
  | { kind: 'champ'; conf: number }
  | { kind: 'loser'; conf: number }
  | { kind: 'next'; confs: number[] }
  | { kind: 'list' };
/** A bowl outside the top four. `first` chooses first and is the home team, unless `swap`. */
export interface BowlRow { bowl: number; first: BowlSide; second: BowlSide; swap?: boolean; rotate?: boolean }
/** A season's bowls (bowlSetup.ts). */
export interface BowlSetup {
  /** The 19 names as the game shows them (16 characters), by bowl number (Rose 0 … Las Vegas 18). */
  names: string[];
  /** The 15 bowls outside the top four, in the order they choose: the first before the top bowls, the rest after. */
  rows: BowlRow[];
  /** The top bowls (1-4): the host conferences of bowls 1-3, the pool's two champions, runner-up and conferences. */
  top: { hosts: [number, number, number]; champs: [number, number]; runnerUp: number; confs: number[]; swap?: boolean; rotate?: boolean };
  /** The team list a `list` side chooses from (team numbers). */
  list: number[];
}

export interface RomBuild {
  name: string;
  serial: number;
  number: [number, number, number, number];
  generation: number;
  variant: number;
  midSeasonFrom: number;
}

/** A ROM's build record, or undefined without a manifest. */
export function romBuildOf(rom: Uint8Array): RomBuild | undefined {
  const m = readManifest(rom);
  return m ? { name: m.name, serial: m.serial, number: m.buildNumber, generation: m.generation, variant: m.variant, midSeasonFrom: m.midSeasonFrom } : undefined;
}

export interface DSeason {
  /** 0 = the first dynasty season. */
  index: number;
  /** Which program held each slot this season (programs.ts: team ids, AWAY_BASE up for a team now out of the game).
   *  Absent = every slot its own. */
  slotTeam?: number[];
  year: number;
  /** Conference of each team this season (0-9, 10 Independents) and the conference names. */
  conf: number[];
  confNames: string[];
  /** Per team, the dynasty player in each of the 32 roster slots (null = nobody known). */
  slots: (number | null)[][];
  /** Per team and slot, the Bill Walsh '95 ratings the slot's player has in the game this season. */
  bw?: (BwSlot | null)[][];
  /** Per team and slot, the slot's backup on the bench and his ratings on the game's scale (not in the ROM). */
  bench?: (number | null)[][];
  benchBw?: (BwSlot | null)[][];
  /** Each team's prestige this season, 1-6 stars (prestige.ts). */
  /** NIL budgets and booster money (nil.ts; NIL dynasties only). */
  nil?: import('./nil').SeasonNil;
  prestige?: number[];
  /** Each team's offense and defense OVR in the ROM this season (what Game Setup shows). */
  teamOvr?: TeamRating[];
  /** Imports of this season's save, oldest first; one per number of completed weeks (the newest kept). */
  imports: SaveImport[];
  /**
   * Every team the user controlled at any time this season, and every coach the user managed (user, 2026-11-27:
   * "make sure the dynasty file remembers everything about every team I've ever user controlled"): the trophy room
   * counts these teams' seasons and these coaches' awards. Kept by rememberUser; older files get the user's teams
   * of the moment for the seasons they already have.
   */
  userTeams?: number[];
  userCoaches?: number[];
  /** What happened in the offseason before this season (departures, transfers, signings …), for the news. */
  events?: OffseasonEvent[];
  /** A user changed a team's lineup after the ROM was last written (download it again). */
  lineupEdited?: boolean;
  /** Roster version in the season ROM's ID block: 1, then one more for each lineup change after a download. */
  rosterVersion?: number;
  /** The season's ROM has been downloaded (the "download the ROM" window stops asking). */
  romDownloaded?: boolean;
  /** Uniforms changed after the ROM was downloaded (download it again; not a new roster version: the save keeps no uniform). */
  kitsEdited?: boolean;
  /** The season ROM's file name ID (user, 2026-11-18: "…-my_dynasty-fxh834"), made at the first download; the same for the season's later downloads, so the save stays with the file. */
  romId?: string;
  /** The base ROM's file name (without extension) this season's ROM file name starts with, fixed with romId at its
   *  first download so a re-download keeps the same name (user, 2026-11-23). Older seasons have none. */
  romFile?: string;
  /** The base ROM's build (H-033): at creation for the first season, at each download of the season ROM after. */
  romBuild?: RomBuild;
  /** A newer Elevated version taken mid-season (upgrade.ts): waits until a save from the new ROM is imported. */
  upgrade?: { from: RomBuild; to: RomBuild; /** The new ROM has been downloaded. */ downloaded?: boolean };
  /** The ROM's conference week settings (first conference week and conference games per conference). */
  confWeeks?: ConfWeeks;
  /** Title game switches per conference (seasonWide.ts, CTG1); absent: the edition's defaults (conferences.ts). */
  titleGames?: number[];
  /**
   * The 1994 SEC divisions' East (team numbers; seasonWide.ts `east`), written into the season ROM's CTG1 list. Null:
   * off (the conference's number of teams changed). Absent: the ROM's list (the 1994 East schools).
   */
  secEast?: number[] | null;
  /** The season's bowls as the user set them (1994 dynasties; bowlSetup.ts); absent: the 1994 bowls. */
  bowls?: BowlSetup;
  /** From the second season: the dynasty's schedule (schedule.ts), written into the season ROM. */
  schedule?: DSchedule;
  /** Each team's head coach this season (coaches.ts: a coach's id; null = none). Absent before the dynasty had coaches. */
  coach?: (number | null)[];
  /** Walsh Reports (walshStore.ts): the wording picked per team ("Write it again") and the user's own edits. */
  walsh?: { variants?: Record<number, number>; edited?: Record<number, import('../walsh').Report> };
  /** The user's own impact players per team (impact.ts, H-028): three player ids; other teams get the game's pick. */
  impact?: Record<number, number[]>;
  /** The season's awards, handed out after the conference championships (awards.ts, freezeAwards). */
  awards?: SeasonAwards;
  /** The Heisman ceremony has been shown for this season (it opens by itself once). */
  heismanSeen?: boolean;
}

export type OffseasonEvent =
  | { kind: 'graduated' | 'pro' | 'returns'; player: number; team: number; ovr: number }
  | { kind: 'transfer'; player: number; from: number; to: number | null; ovr: number; /** Nobody signed him: the FCS school he went down to (fcs.ts). */ down?: string }
  /** A player up from an FCS school (fcs.ts): a new player in the dynasty. */
  | { kind: 'fcs'; player: number; school: string; to: number; ovr: number }
  | { kind: 'signed'; player: number; team: number; stars: number; ovr: number; /** A junior college transfer (1994 dynasties). */ jc?: true }
  | { kind: 'cut'; player: number; team: number; ovr: number }
  | { kind: 'walkon'; player: number; team: number; ovr: number }
  | { kind: 'class'; team: number; rank: number; signed: number; points: number }
  /** The transfer class: portal and FCS players a school signed, ranked by their stars (recruiting.ts). */
  | { kind: 'transferClass'; team: number; rank: number; signed: number; points: number }
  | { kind: 'prestige'; team: number; from: number; to: number; finalRank: number }
  | { kind: 'coachRetired'; coach: number; team: number }
  | { kind: 'coachFired'; coach: number; team: number; heat: number }
  | { kind: 'coachHired'; coach: number; team: number; from: number | null }
  | { kind: 'coachFormer'; coach: number; player: number; drafted: boolean };

/** A roster slot's ratings in the game: 0-15 steps and fine offsets, in the roster screen's column order. */
export interface BwSlot {
  /** The slot's label on the game's roster screen (QB, HB1, LT, LDE …). */
  label: string;
  group: Group;
  attrs: Attr[];
  steps: number[];
  /** Fine-ratings offsets, −8..+7 sixteenths of a step (ratings.ts): the game plays 16 × step + offset. */
  offs: number[];
  /** Pounds the ROM adds to the shown weight (the OL weight tweak). */
  weightPlus: number;
}

export interface Dynasty {
  /** The file name (without extension) of the ROM the dynasty builds on, e.g. "Bill Walsh College Football 95 (USA)
   *  [Elevated 2026 Season v2.2.0-rc.3]": season ROMs are named after it (user, 2026-11-23). Set at creation, upgrade
   *  and Manage's "Update logos and uniforms from a ROM". */
  romFile?: string;
  app: typeof DYNASTY_FILE.app;
  tool: typeof DYNASTY_FILE.tool;
  version: number;
  /** The edition it's played in (edition.ts; absent = 2026, the dynasties made before the 1994 edition). */
  edition?: import('./edition').EditionId;
  /** The names of the ROM's hidden opponents by team number (outside.ts; absent on a ROM without them). */
  outside?: Record<number, string>;
  /** The version of the real player looks its starting players have (realLooks.ts REAL_LOOKS_V; absent = none yet). */
  realLooks?: number;
  /** The version of the real coach looks its real coaches have (realLooks.ts REAL_COACH_LOOKS_V; absent = none yet). */
  realCoachLooks?: number;
  /** The version of the redshirt data (redshirts.ts; 1994 dynasties). */
  redshirts?: number;
  /** Protected rivalries the user set (schedule.ts setRivalries); absent = the edition's built-in list. */
  rivalries?: import('./rivalries').Rivalry[];
  id: string;
  name: string;
  created: string;
  startYear: number;
  /**
   * 8: made on a ROM with the v8 ratings (H-039; 2026 test60 on): the conversion's fine values, the CFB-style numbers
   * and the v8 OVR formulas (ratings.ts setRatingScale). Unset: the older conversion and numbers (user, 2026-11-18:
   * dynasties started before keep them).
   */
  ratingsV?: 8;
  /** The year of the real coaches it started with, when it isn't the starting year (coaches.ts withCoaches). */
  coachYear?: number;
  userTeams: number[];
  /** The user's own pictures for trophies, by art key (Manage → Trophy art): data URLs (user, 2026-11-27). */
  trophyArt?: Record<string, string>;
  teams: DTeam[];
  /** Teams taken out of the game, with what they took with them (programs.ts; H-080). */
  away?: import('./programIds').DAway[];
  players: DPlayer[];
  seasons: DSeason[];
  /** The offseason in progress (after the last season, before the next one). */
  offseason?: import('./offseason').OffseasonState;
  /** The offseason rules the user changed from the defaults (rules.ts; user, 2026-11-12). */
  rules?: Partial<import('./rules').OffseasonRules>;
  /** Each user team's training focus for the next offseason (training.ts; user, 2026-11-12). */
  training?: Record<number, import('./training').Training>;
  /** Per team: wears its white jersey at home (kit.ts; the ROM's alternate-uniforms table). Absent on a ROM without it. */
  whiteHome?: boolean[];
  /** The ROM's own uniforms, for the uniform editor (kit.ts); absent on older dynasties until the editor gets the ROM. */
  romUniforms?: import('./kit').RomUniforms;
  /** The teams whose extra uniforms the user changed (kit.ts): written over the ROM's in every season ROM. */
  kitEdits?: Record<number, import('../kits').TeamKit>;
  /** The teams whose own home and away uniforms the user changed (kit.ts; the editor warns first): written into every season ROM. */
  ownEdits?: Record<number, import('../kits').OwnUniforms>;
  /** Every coach (coaches.ts; index = id): the real coaches of the edition's year, then any made in the dynasty. Absent until the app adds them. */
  coaches?: import('./coaches').DCoach[];
  /** Drafted players who will come back as coaches after their pro careers (carousel.ts): player id, the offseason he joins the pool. */
  coachQueue?: { player: number; year: number }[];
  /** The user's teams' coaches can be fired too (spec: a setting; absent = yes). */
  yourCoachFired?: boolean;
  /** The season whose coach XP has been added (offseason.ts): starting the offseason over doesn't add it twice. */
  coachXpYear?: number;
  /** Coach job security, 0-10 (Offseason rules; absent = 5, about real life): how easily coaches are fired. 0 fires
      about 6× as often, 10 fires nobody (user, 2026-11-29). */
  coachSecurity?: number;
  /** Head coaches nudge their team's OFF and DEF in the season ROM, ±2 at most (coachEffects.ts `simNudge`). Absent = off. */
  coachSim?: boolean;
  /** NIL (nil.ts; 2026 dynasties made with it): budgets, pay, money in recruiting. */
  nil?: {
    on: true;
    /** The CPU sets the user teams' NIL offers (user, 2026-11-22: "let the cpu manage all nil, similar to letting cpu manage coach xp"). */
    auto?: boolean;
  };
  /** The season sim's settings for this dynasty's season ROMs (seasonSim.ts); absent = the ROM's own. */
  sim?: import('../simSettings').SimSettings;
  /** Sim stat multipliers for its season ROMs (seasonSim.ts, H-021); absent = the ROM's own (×1). */
  simStats?: import('../simStats').SimStats;
  /** Players whose number from the rosters file the game doesn't allow at their position, renumbered at creation
   *  (the first season's ROM still shows the old ones). Names as they were then; absent = none. */
  renumbered?: { pos: string; name: string; school: string; from: number; to: number }[];
  /** ISO time of the last dynasty file download (Manage, the home page's backup line). Absent = never. */
  backedUp?: string;
  /**
   * The first season is played on a ROM the app builds, like every later one (setup, user 2026-11-20), so its coaches,
   * rosters, conferences and schedule set in Get started are in the game. Dynasties made before keep their first
   * season on the user's own ROM.
   */
  seasonOneRom?: boolean;
  /**
   * Light or dark, as the user last chose it in this dynasty (user, 2026-11-22: "remember the preference in the
   * dynasty save"); kept in the dynasty file, so it comes back on another device. Absent: the browser's last choice.
   */
  theme?: 'light' | 'dark';
  /** Setup's starting point: each team's head coach (coach ids) and conference, for "Your changes" and the summary. */
  setupCoaches?: (number | null)[];
  setupConf?: number[];
  /** The backups were generated (randomBench) instead of the real ones. */
  benchGenerated?: boolean;
  /** "Not now" on the offer of this Elevated version (upgrade.ts): not offered again after an import. */
  upgradeLater?: string;
  /** Manage → Rules: offer release candidates and test builds too (the experimental list; user, 2026-11-27). */
  experimentalBuilds?: boolean;
  /** Shared snapshots (Manage, Share), at most SNAPSHOT_LIMIT, newest first, with their delete keys. */
  snapshots?: DSnapshot[];
}

// ---- small helpers

/** A seeded random generator (mulberry32), so creation is the same for the same inputs. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const CLASS_OF: Record<string, number> = { freshman: 0, sophomore: 1, junior: 2, senior: 3 };

/** CFB 27's class, one year up when redshirted (user's rule: RS FR → SO … RS SR → SR+). */
export function startingClass(cls: string, redshirt: string): ClassYear {
  const k = CLASS_OF[cls.trim().toLowerCase()] ?? 0;
  return CLASSES[Math.min(4, k + (/^redshirted$/i.test(redshirt.trim()) ? 1 : 0))];
}

// ---- creation

export interface CreateOptions {
  name: string;
  startYear?: number;
  userTeams?: number[];
  /** Seed for the parts that are random (skin tones); default from the time. */
  seed?: number;
  id?: string;
  created?: string;
  /** Told which players got a number other than the file's, because their position can't wear it in the game. */
  onNumbers?: (changed: { player: number; from: number; to: number }[]) => void;
}

/** A new dynasty from the user's 138-team ROM and the CFB 27 ratings CSV (the built-in Week 9 file). */
export function createDynasty(rom: Uint8Array, csvText: string, opt: CreateOptions): Dynasty {
  const roster = openRosterRom(rom);
  // Only ROMs with the dynasty support until the first public release (user, 2026-11-12).
  if (!roster.wide || !hasDynastyHooks(rom)) throw new Error(`A dynasty needs ${DYNASTY_EDITION}.`);
  if (editionOfRom(rom)?.id !== '2026') throw new Error('This is the 1994 Season Edition: its dynasty is made from the ROM\'s own rosters (createDynasty1994).');
  const newer = newerRomMessage(readManifest(rom));
  if (newer) throw new Error(newer);
  const romBuild = romBuildOf(rom);
  const p = wideSeasonProblems(rom);
  if (p.length) throw new Error(`This ROM's season settings can't be read: ${p.join('; ')}.`);
  const n = teamsOf(rom);
  const blocks = parseBw95(rom, n);
  const teams: DTeam[] = roster.teams.map((t, i) => ({
    index: i,
    school: t.school,
    nickname: t.nickname,
    city: t.other,
    colors: [blocks[i].home[3], blocks[i].home[5], blocks[i].home[11], blocks[i].home[14]],
  }));

  const sheet: Sheet = parseCsv(csvText);
  const H = (name: string) => {
    const k = sheet.headers.indexOf(name);
    if (k < 0) throw new Error(`The ratings file has no "${name}" column.`);
    return k;
  };
  const cFirst = H('First Name'), cLast = H('Last Name'), cPos = H('Position'), cJersey = H('Jersey Number');
  const cHeight = H('Height (in)'), cWeight = H('Weight'), cOvr = H('Overall'), cClass = H('Class'), cRs = H('Redshirt Status');
  const cTown = H('Hometown'), cState = H('Home State'), cId = H('EA Player ID');

  // The 32 in the game and the bench (one backup per slot), both from the Rosters tool's conversion;
  // the dynasty keeps only these players, with the converted ratings as their own from now on.
  const build = buildRosters(roster, sheet);
  setRatingScale(build.v8);
  const seed = opt.seed ?? Date.now();
  const random = rng(seed);
  // Fine ratings: the Active Roster's offsets are the ROM's (its table, when the record has the conversion's
  // steps); backups aren't in the ROM, so theirs are drawn evenly (a step's average stays the step).
  const fineRom = hasFineRatings(roster.data);
  const offRand = rng((seed ^ 0x46524331) >>> 0);
  const drawn = () => Math.floor(offRand() * 16) - 8;
  // Nothing below fine 0 (the game reads that as 0). Above step 15 the slot keeps the ROM's offset (fine up to 247, as
  // the game plays it; H-031's impact pick counts it), though the player's number stops at 100.
  const inRange = (step: number, off: number) => Math.max(0, 16 * step + off) - 16 * step;
  // v8 (H-039): the ROM's built-in ratings are the same conversion of the same players, and the first season plays
  // the ROM, so every Active Roster slot takes the ROM's steps and offsets (the conversion's are the same within 1
  // fine point, except weight and the few players the ROM's build couldn't match to CFB 27, which kept older values).
  // Backups keep the conversion's.
  build.bw.forEach((sl, t) => sl.forEach((b, k) => {
    if (!b) return;
    const rec = fineRom ? readPlayer(roster, t, k).ratings : null;
    const order = GROUP_ATTRS[b.group];
    if (build.v8) {
      if (!rec) return;
      const offs = readFineOffsets(roster.data, t, k);
      order.forEach((a, n) => { const i = b.attrs.indexOf(a); b.steps[i] = rec[n]; b.offs[i] = inRange(rec[n], offs[n]); });
      return;
    }
    const same = !!rec && order.every((a, n) => rec[n] === b.steps[b.attrs.indexOf(a)]);
    const rom = same ? readFineOffsets(roster.data, t, k) : null;
    b.offs = b.attrs.map((a, i) => inRange(b.steps[i], rom ? rom[order.indexOf(a)] : drawn()));
  }));
  if (!build.v8) build.benchBw.forEach((sl) => sl.forEach((b) => { if (b) b.offs = b.attrs.map((_, i) => inRange(b.steps[i], drawn())); }));
  const teamOfRow = new Map<number, number>();
  const slotOfRow = new Map<number, BwSlot>();
  build.slots.forEach((sl, t) => sl.forEach((row, k) => { if (row !== null && !teamOfRow.has(row)) { teamOfRow.set(row, t); slotOfRow.set(row, build.bw[t][k]!); } })); // a kicker who also punts: the kicker's ratings
  build.bench.forEach((sl, t) => sl.forEach((row, k) => { if (row !== null && !teamOfRow.has(row)) { teamOfRow.set(row, t); slotOfRow.set(row, build.benchBw[t][k]!); } }));
  const players: DPlayer[] = [];
  const idOfRow = new Map<number, number>();
  for (const row of [...teamOfRow.keys()].sort((x, y) => x - y)) {
    const r = sheet.rows[row];
    const id = players.length + 1;
    idOfRow.set(row, id);
    // His ratings: the steps the conversion gave him (as the game shows them), and the related group's.
    const ratings = ratingsFromSlot(slotOfRow.get(row)!);
    if (build.v8) {
      for (const [a, fine] of Object.entries(build.extraFine.get(row) ?? {}) as [Attr, number][]) if (ratings[a] === undefined) ratings[a] = valueOfFine(fine);
    } else {
      for (const [a, step] of Object.entries(build.extra.get(row) ?? {}) as [Attr, number][]) if (ratings[a] === undefined) ratings[a] = valueOfFine(16 * step + (step ? drawn() : 0));
    }
    const p: DPlayer = {
      id,
      first: r[cFirst].trim(),
      last: r[cLast].trim(),
      pos: r[cPos].trim().replace(/^LEDG$/, 'LE').replace(/^REDG$/, 'RE'),
      team: teamOfRow.get(row)!,
      cls: startingClass(r[cClass], r[cRs]),
      jersey: build.numbers.get(row)?.to ?? (Number(r[cJersey]) || 0),
      heightIn: Number(r[cHeight]) || 0,
      weight: Number(r[cWeight]) || 0,
      hometown: r[cTown].trim(),
      state: r[cState].trim(),
      ovr: 0,
      ratings,
      skin: 0, // set below, from the name and position
      lookV: 2,
      status: 'active',
      srcId: Number(r[cId]) || undefined,
    };
    p.ovr = ovrOf(p);
    players.push(p);
  }
  // Skin tones: each position's share of Black players, given by how the names point (appearance.ts).
  assignBlack(players, random).forEach((black, i) => { players[i].skin = skinFor(black, random); });
  opt.onNumbers?.([...build.numbers].filter(([row]) => idOfRow.has(row)).map(([row, n]) => ({ player: idOfRow.get(row)!, ...n })));
  const ids = (grid: (number | null)[][]) => grid.map((sl) => sl.map((row) => (row === null ? null : idOfRow.get(row) ?? null)));
  const slots = ids(build.slots);
  const bench = ids(build.bench);
  const bw = build.bw;
  const benchBw = build.benchBw;

  const season = readWideSeason(rom);
  const teamOvr = ratingProblems(rom).length ? undefined : Array.from({ length: n }, (_, t) => readRating(rom, t));
  const startYear = opt.startYear ?? 2026;
  return {
    ...DYNASTY_FILE,
    ...(Object.keys(outsideTeams(rom)).length ? { outside: outsideTeams(rom) } : {}),
    id: opt.id ?? `d${Date.now().toString(36)}${Math.floor(random() * 1e6).toString(36)}`,
    name: opt.name.trim() || 'My Dynasty',
    created: opt.created ?? new Date().toISOString(),
    startYear,
    ...(build.v8 ? { ratingsV: 8 as const } : {}),
    userTeams: opt.userTeams ?? [],
    teams,
    whiteHome: whiteHomeOf(rom),
    romUniforms: romUniformsOf(rom, teams.length),
    players: recordYear(players, startYear),
    seasons: [{ index: 0, year: startYear, ...(romBuild ? { romBuild } : {}), conf: season.conf, confNames: season.names, confWeeks: { start: season.start, games: season.games }, ...(season.titleGames ? { titleGames: season.titleGames } : {}), ...(season.east ? { secEast: season.east } : {}), slots, bw, bench, benchBw, teamOvr, prestige: startingPrestige(teams.map((t) => t.school), teamOvr), imports: [] }],
  };
}

// ---- importing a save

export interface ImportResult {
  dynasty: Dynasty;
  season: DSeason;
  /** What changed, for a message. */
  played: number;
  newGames: number;
  /** Teams the save marks as the user's that the dynasty didn't have yet. */
  newUserTeams: number[];
  /** Something to tell the user about the save (an out-of-date ROM). */
  warning?: string;
  /** This import's save came from the new ROM of a mid-season upgrade, which is now done. */
  upgraded?: string;
}

const packed = (file: Uint8Array, save: DynastySave): Uint8Array => {
  if (save.format === 'packed') return file.slice();
  const out = new Uint8Array(file.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = file[2 * i + 1];
  return out;
};

const playedOf = (s: DynastySave) => s.season?.games.filter((g) => g.vs !== null).length ?? 0;

/** Weeks whose games all have results. */
export function weeksDone(s: DynastySave): number {
  if (!s.season) return 0;
  let w = 0;
  while (w < s.season.weeks && s.season.games.filter((g) => g.week === w).every((g) => g.vs !== null)) w++;
  return w;
}

/**
 * Adds a save to the dynasty's current season (a new dynasty object; the input is left as it is).
 * Refuses a save without a season, one whose teams or games don't fit, and one that is older than the
 * season's last import (fewer results), unless `allowOlder`.
 */
export function importSave(d: Dynasty, file: Uint8Array, opt: { at?: string; allowOlder?: boolean } = {}): ImportResult {
  const save = readDynastySave(file);
  if (save.teams !== d.teams.length) {
    const other = save.teams === 107 ? '1994' : '2026';
    throw new Error(`This is a save of the ${other} Season Edition, and this dynasty is played in the ${editionOf(d).name}.`);
  }
  if (!save.season) throw new Error('This save has no season yet: start a New Season in the game and play at least one week.');
  const season = d.seasons[d.seasons.length - 1];
  if (save.season.games.some((g) => (g.visitor !== null && g.visitor >= d.teams.length) || (g.home !== null && g.home >= d.teams.length))) {
    throw new Error("This save's games use teams this dynasty doesn't have.");
  }
  // The season must have been started with a ROM this app wrote: New Season copies its ID block into the save.
  // Exception (user's save, 2026-11-12): the first season started with the plain 2026 ROM (no stamp) is taken,
  // since that ROM has the same rosters as the app's first-season ROM, with a warning about lineup changes.
  const stamp = readStamp(save.stamp);
  let warning: string | undefined;
  if (!stamp && d.seasons.length === 1 && !d.seasonOneRom) {
    warning = `This season was started with the plain ${season.year} ROM, not the one from this app. That's fine for the first season: it has the same rosters. If you changed a lineup in the app, the stats are counted for the app's lineup.`;
  } else if (!stamp && d.seasons.length === 1) {
    // A dynasty started with setup (user, 2026-11-20): only saves of a season started on its own ROM.
    throw new Error(`This save isn't from your dynasty's ${season.year} ROM. Download it, start a New Season in the game with it and play your first season on it: only saves from that ROM can be imported.`);
  } else if (!stamp) {
    throw new Error(`This save's season wasn't started with a ROM from this app. Download the ${season.year} ROM (Manage, Season ROM), start a New Season in the game with it, play, then import.`);
  } else if (stamp.dynasty !== dynastyRomId(d.id)) throw new Error("This save's season was started with a ROM of another dynasty.");
  else if (stamp.season !== season.index + 1) {
    const year = d.seasons[stamp.season - 1]?.year;
    throw new Error(`This save's season was started with the ${year ?? 'another season\'s'} ROM, and the dynasty is in ${season.year}.${year !== undefined && year < season.year ? ` Start a New Season in the game with the ${season.year} ROM.` : ''}`);
  }
  // H-037 (save layout 2): the ROM that saved the season last, so a season started on an earlier download and played
  // on the newest one isn't flagged. Without it, the ROM the season was started with.
  const lastRom = readStamp(save.lastPlayed);
  const played_on = lastRom && lastRom.dynasty === stamp?.dynasty && lastRom.season === stamp?.season ? lastRom : stamp;
  if (played_on && played_on.rosterVersion !== (season.rosterVersion ?? 1)) {
    warning = lastRom && played_on === lastRom
      ? `This season was last played on version ${played_on.rosterVersion} of the ${season.year} ROM, from before your last lineup or schedule change (the newest is ${season.rosterVersion ?? 1}): its stats are counted for the lineup the app has now.`
      : `This season was started with an earlier ${season.year} ROM, from before your last lineup or schedule change: its stats are counted for the lineup the app has now.`;
  }
  // H-033: a season started on one Elevated build and saved on another that isn't safe to switch to mid-season.
  const mid = midSeasonProblem(save.elvb, season.romBuild);
  if (mid) warning = warning ? `${mid} ${warning}` : mid;
  // The dynasty's schedule (second season on): the save's regular season should be the same games.
  if (season.schedule && !warning) {
    const want = new Set(season.schedule.games.map((g) => `${g.week}/${g.visitor}/${g.home}`));
    const reg = save.season.games.filter((g) => g.week <= save.season!.lastRegularWeek);
    const same = reg.length === want.size && reg.every((g) => want.has(`${g.week}/${g.visitor}/${g.home}`));
    if (!same) warning = `This season's schedule isn't the dynasty's ${season.year} schedule: the season was started with another ROM, or a ROM that doesn't read dynasty schedules yet. The results count as they were played.`;
  }
  const played = playedOf(save);
  const last = season.imports[season.imports.length - 1];
  if (last && !opt.allowOlder) {
    const prev = readDynastySave(fromBase64(last.data));
    if (played < last.played) {
      throw new Error(`This save has ${played} results, the last import of ${season.year} had ${last.played}. Is it an older save, or a new season? Start the next season in the app first.`);
    }
    // Same season: every game the last import had must still be there with the same teams.
    const same = prev.season && prev.season.games.length === save.season.games.length &&
      prev.season.games.every((g, i) => {
        const h = save.season!.games[i];
        return (g.visitor === null || g.visitor === h.visitor) && (g.home === null || g.home === h.home) && (g.vs === null || (g.vs === h.vs && g.hs === h.hs));
      });
    if (!same) throw new Error(`This save's season isn't the one imported for ${season.year} so far (its games differ).`);
  }
  // A mid-season upgrade (upgrade.ts): done once a save from the new ROM comes in; a save still from the old one says so.
  let upgrade = season.upgrade;
  let upgraded: string | undefined;
  if (upgrade && save.elvb) {
    if (save.elvb.lastSerial === upgrade.to.serial) { upgraded = upgrade.to.name; upgrade = undefined; }
    else if (save.elvb.lastSerial === upgrade.from.serial) {
      const still = `This save is still from ${upgrade.from.name}: you upgraded to ${upgrade.to.name}, but the game ran the old ROM. Put the new ${season.year} ROM in place of the old file (same name), load this save with it and keep playing.`;
      warning = warning ? `${still} ${warning}` : still;
    }
  }
  const imp: SaveImport = { at: opt.at ?? new Date().toISOString(), played, weeksDone: weeksDone(save), data: toBase64(packed(file, save)), ...(save.elvb ? { elvb: save.elvb } : {}) };
  const imports = season.imports.filter((i) => i.weeksDone !== imp.weeksDone);
  imports.push(imp);
  imports.sort((a, b) => a.played - b.played);
  const { upgrade: _old, ...kept } = season;
  const newSeason: DSeason = { ...kept, ...(upgrade ? { upgrade } : {}), imports };
  const newUserTeams = save.season.userTeams.filter((t) => !d.userTeams.includes(t));
  return {
    dynasty: { ...d, userTeams: [...d.userTeams, ...newUserTeams], seasons: [...d.seasons.slice(0, -1), newSeason] },
    season: newSeason,
    played,
    newGames: played - (last?.played ?? 0),
    newUserTeams,
    warning,
    ...(upgraded ? { upgraded } : {}),
  };
}

/** The season's latest save, parsed (null before the first import). */
export function latestSave(season: DSeason): DynastySave | null {
  const last = season.imports[season.imports.length - 1];
  return last ? readDynastySave(fromBase64(last.data)) : null;
}

/** Checks a parsed dynasty file; returns the dynasty or throws. */
export const OLD_DYNASTY = 'This dynasty was made by an earlier test version of the app (CFB 27 ratings). Start a new dynasty.';

export function dynastyFromFile(json: unknown): Dynasty {
  const d = json as Dynasty;
  if (!d || d.app !== DYNASTY_FILE.app || d.tool !== DYNASTY_FILE.tool) throw new Error("This isn't a dynasty file of this app.");
  if (d.version > DYNASTY_FILE.version) throw new Error('This dynasty file was saved by a newer version of the app.');
  if (d.version < DYNASTY_FILE.version) throw new Error(OLD_DYNASTY);
  if (!Array.isArray(d.teams) || !Array.isArray(d.players) || !Array.isArray(d.seasons) || !d.seasons.length) {
    throw new Error('This dynasty file is damaged.');
  }
  return d;
}

/**
 * Adds the user's teams and managed coaches of the moment to the current season's lists (they only grow), and gives
 * seasons from before the lists existed the user's teams and coaches as they are now. Returns the same object when
 * nothing changes.
 */
export function rememberUser(d: Dynasty): Dynasty {
  const coaches = (d.coaches ?? []).filter((c) => c.manageXp).map((c) => c.id);
  const last = d.seasons.length - 1;
  let changed = false;
  const union = (a: number[] | undefined, b: number[]) => {
    const out = [...new Set([...(a ?? []), ...b])].sort((x, y) => x - y);
    if (!a || out.length !== a.length) changed = true;
    return out;
  };
  const seasons = d.seasons.map((s, i) => {
    if (i === last) return { ...s, userTeams: union(s.userTeams, d.userTeams), userCoaches: union(s.userCoaches, coaches) };
    if (s.userTeams && s.userCoaches) return s;
    return { ...s, userTeams: s.userTeams ?? (changed = true, d.userTeams.slice()), userCoaches: s.userCoaches ?? (changed = true, coaches.slice()) };
  });
  return changed ? { ...d, seasons } : d;
}

/** The teams the user controlled in a season (any time during it). */
export const userTeamsOf = (d: Dynasty, s: DSeason): number[] => s.userTeams ?? d.userTeams;
/** The coaches the user managed in a season. */
export const userCoachesOf = (d: Dynasty, s: DSeason): number[] => s.userCoaches ?? (d.coaches ?? []).filter((c) => c.manageXp).map((c) => c.id);
