// Team ids across a dynasty's seasons (programs.ts, H-080): the slot for a team in the game, AWAY_BASE up for a team
// out of it. Kept apart from programs.ts (no imports but types) so the history code can use it without a cycle.

import type { DSeason, DTeam, Dynasty } from './model';
import type { CustomTeam } from '../designer/team';
import type { OwnUniforms, TeamKit } from '../kits';
import { academicGrade, gradeValue } from './academics';

export const AWAY_BASE = 1000;

/** A team out of the game: what it was, and what it takes with it. */
export interface DAway {
  /** Its team id while it's out (AWAY_BASE + n). */
  id: number;
  /** Its names and colors (index = id). */
  team: DTeam;
  /** Its Team Designer art and settings, for a custom team (written into the season ROMs while it's in the game). */
  custom?: CustomTeam;
  /** The season year it was last in the game, and the slot it held. */
  lastYear: number;
  slot: number;
  /** The team that took its place. */
  replacedBy: string;
  /** Its coach went with it (the user's choice); null = he stayed in the coach pool. */
  coach: number | null;
  /** Its head coach when it left (with it or not): Remove at setup puts him back. */
  formerCoach?: number;
  /** Replaced at setup: its first season's depth chart, game ratings and OVR as they were (Remove puts them back). */
  setupDepth?: { slots: (number | null)[]; bw?: unknown; bench?: unknown; benchBw?: unknown; teamOvr?: unknown };
  /** Its players when it left (they're out of the game too: status 'away'). */
  players: number[];
  /** Its prestige stars and academic grade when it left. */
  prestige: number;
  academics?: string;
  /** Its uniforms when it left (H-080: they come back with it): its own home and away, its alternates for the
   *  controller screen, and whether it wears white at home. */
  uniforms?: SlotUniforms;
}

/** A team's uniforms as the dynasty keeps them for its slot (kit.ts: ownEdits, kitEdits, whiteHome). */
export interface SlotUniforms { own?: OwnUniforms; kit?: TeamKit; whiteHome?: boolean }

/** A season's program in a slot. */
export const idIn = (season: DSeason, slot: number) => season.slotTeam?.[slot] ?? slot;

/** The slot a program held in a season, or null (not in the game that season: "Not in FBS"). */
export function slotIn(d: Dynasty, season: DSeason, id: number): number | null {
  if (!season.slotTeam) return id < d.teams.length ? id : null;
  const i = season.slotTeam.indexOf(id);
  if (i >= 0) return i;
  // a slot without an entry holds its own program
  return id < d.teams.length && season.slotTeam[id] === undefined ? id : null;
}

/** A program's names and colors, in the game or out of it. */
export function teamOf(d: Dynasty, id: number): DTeam {
  if (id < AWAY_BASE) return d.teams[id];
  const a = d.away?.find((x) => x.id === id);
  if (!a) throw new Error(`No team ${id} in this dynasty.`);
  return a.team;
}

/** The teams of a season by slot, with the names they had then. */
export function seasonTeams(d: Dynasty, season: DSeason): DTeam[] {
  if (!season.slotTeam) return d.teams;
  return d.teams.map((t, slot) => { const id = idIn(season, slot); return id === slot ? t : { ...teamOf(d, id), index: slot }; });
}

/** A dynasty seen as it was in a season (its teams' names then): for the pages of a past season. */
export const asOfSeason = (d: Dynasty, season: DSeason): Dynasty => (season.slotTeam ? { ...d, teams: seasonTeams(d, season) } : d);

/** Every program the dynasty has had: the teams in the game, then the ones out of it. */
export const allPrograms = (d: Dynasty): DTeam[] => [...d.teams, ...(d.away ?? []).map((a) => a.team)];

/** A program's academic grade (a custom team's own, else the school's). */
export const gradeOfTeam = (t: DTeam) => t.academics ?? academicGrade(t.school);
/** A program's academics, 0-1 (a custom team's own grade, else the school's). */
export const academicsOfTeam = (t: DTeam) => gradeValue(gradeOfTeam(t));


/** The team id that held `slot` in the season of `year` (a player's or coach's past season; the slot itself if no
 *  such season). */
export function idAtYear(d: Dynasty, year: number, slot: number): number {
  const s = d.seasons.find((x) => x.year === year);
  return s ? idIn(s, slot) : slot;
}

/** A team id's school name (in the game or out of it). */
export const schoolOf = (d: Dynasty, id: number) => teamOf(d, id).school;
