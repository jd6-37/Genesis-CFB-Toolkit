// Teams that come and go in a dynasty (H-080, user 2026-12-04): a custom team made in the Team Designer takes the
// place of a team in the game, at setup or between seasons, and a team taken out can be brought back later in place
// of any team, with its history.
//
// A *team id* names a program for the whole dynasty: the teams in the game have their ROM slot as their id (so all
// the code that works on the current season keeps working on slots), and a team that is out of the game gets an id
// from AWAY_BASE up. Every season keeps what it stored by slot (its arrays, its save's results, its events); its
// `slotTeam` says which program held each slot that season (absent = the slot's own, unchanged since the start).
// When teams move, only those maps are rewritten. History across seasons goes by id: `idIn` per season, `teamOf` for
// the names, `seasonTeams` for a past season's names by slot.

import type { DPlayer, DSeason, DTeam, Dynasty } from './model';
import type { CustomTeam } from '../designer/team';
import { drawStars, develop, makeRecruit, recruitTemplates, type RecruitTemplates } from './offseason';
import { expectedGain } from './progression';
import { DEFAULT_RULES } from './rules';
import { rng } from './model';
import { tierOfRank } from './prestige';
import { academicGrade } from './academics';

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
  /** Its players when it left (they're out of the game too: status 'away'). */
  players: number[];
  /** Its prestige stars and academic grade when it left. */
  prestige: number;
  academics?: string;
}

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

function remap(d: Dynasty, from: number, to: number) {
  for (const s of d.seasons) {
    const n = d.teams.length;
    for (let slot = 0; slot < n; slot++) {
      if (idIn(s, slot) !== from) continue;
      s.slotTeam ??= Array.from({ length: n }, (_, i) => i);
      s.slotTeam[slot] = to;
    }
    if (s.slotTeam && s.slotTeam.every((v, i) => v === i)) delete s.slotTeam;
  }
}

/** A new team for a slot: names, colors and (a custom team's) Designer team. */
export interface Incoming { team: Omit<DTeam, 'index'>; custom?: CustomTeam }

export interface ReplaceOptions {
  /** The leaving team's coach: 'pool' = he stays in the game, out of a job; 'stay' = he leaves with the school. */
  coach: 'pool' | 'stay';
  /** Its roster: made like a real team of this strength (0-100 among the dynasty's teams, 50 = the middle). */
  strength: number;
  seed: number;
  /** Prestige stars from the roster unless set; the academic grade from the team unless set. */
  prestige?: number;
  academics?: string;
}

const lastSeason = (d: Dynasty) => d.seasons[d.seasons.length - 1];

/** The leaving program goes out of the game (a deep copy of `d` comes back). */
function sendAway(d: Dynasty, slot: number, replacedBy: string, coachChoice: 'pool' | 'stay'): Dynasty {
  const s = lastSeason(d);
  const id = AWAY_BASE + (d.away?.length ? Math.max(...d.away.map((a) => a.id)) - AWAY_BASE + 1 : 0);
  const team = d.teams[slot];
  const coach = d.coaches?.find((c) => c.team === slot) ?? null;
  const players = d.players.filter((p) => p.team === slot && p.status === 'active').map((p) => p.id);
  const away: DAway = {
    id, team: { ...team, index: id }, ...(team.custom ? { custom: team.custom } : {}),
    lastYear: s.year, slot, replacedBy, coach: coachChoice === 'stay' && coach ? coach.id : null, players,
    prestige: (d.offseason?.prestige ?? s.prestige)?.[slot] ?? 3, academics: gradeOfTeam(team),
  };
  remap(d, slot, id);
  d.away = [...(d.away ?? []), away];
  const gone = new Set(players);
  d.players = d.players.map((p) => (gone.has(p.id) ? { ...p, status: 'away', team: null, awayWith: id } : p));
  if (coach) {
    d.coaches = d.coaches!.map((c) => c.id !== coach.id ? c : coachChoice === 'stay'
      ? { ...c, team: null, status: 'away', awayWith: id, poolNote: `With ${team.school}, out of the game` }
      : { ...c, team: null, status: 'pool', poolNote: 'Not coaching' });
  }
  d.userTeams = d.userTeams.filter((t) => t !== slot);
  return d;
}

/** Positions and classes of a roster to copy (a leaving team's), so the new one has the same shape. */
function shapeOf(d: Dynasty, ids: number[]): { pos: string; cls: DPlayer['cls'] }[] {
  return ids.map((i) => d.players.find((p) => p.id === i)!).filter(Boolean).map((p) => ({ pos: p.pos, cls: p.cls }));
}

/** Prestige stars for a team of this strength (the same tiers the starting prestige uses, by rank). */
export function starsOfStrength(teams: number, strength: number): number {
  const rank = Math.max(1, Math.round(((100 - strength) / 100) * teams));
  return tierOfRank(rank);
}

/** New players for `slot` in the leaving team's shape, recruited and developed like a team of this strength. */
function makeRoster(d: Dynasty, tpl: RecruitTemplates, slot: number, shape: { pos: string; cls: DPlayer['cls'] }[], strength: number, seed: number): DPlayer[] {
  const r = rng(seed);
  const year = (d.offseason?.year ?? lastSeason(d).year) + 1;
  const pres = starsOfStrength(d.teams.length, strength);
  let id = Math.max(0, ...d.players.map((p) => p.id)) + 1;
  return shape.map(({ pos, cls }) => {
    const years = Math.min(3, ['FR', 'SO', 'JR', 'SR', 'SR+'].indexOf(cls));
    let p = makeRecruit(d, tpl, r, id++, slot, pos, drawStars(r, pres), year - years);
    for (let k = 0; k < years; k++) p = develop(p, expectedGain(DEFAULT_RULES, { ...p, cls: (['FR', 'SO', 'JR'] as const)[k] }), r);
    return { ...p, cls, recruit: undefined };
  });
}

function setPrestige(d: Dynasty, slot: number, stars: number) {
  const s = lastSeason(d);
  if (d.offseason) {
    const pr = (d.offseason.prestige ?? s.prestige ?? []).slice();
    pr[slot] = stars;
    d.offseason = { ...d.offseason, prestige: pr };
  } else if (s.prestige) {
    s.prestige = s.prestige.slice();
    s.prestige[slot] = stars;
  }
}

/** Where teams can change: between seasons (an offseason in progress) or before the first season is played. */
export function canChangeTeams(d: Dynasty): string | null {
  if (d.offseason) return null;
  if (d.seasons.length === 1 && !d.seasons[0].imports.length) return null;
  return 'Teams can be changed between seasons (start the offseason) or before the first season is played.';
}

/**
 * Puts `incoming` in place of the team in `slot` (H-080): the leaving team goes out of the game with its history and
 * players (and its coach, if the user says so); the new team starts with no history and a made roster.
 */
export function replaceTeam(d0: Dynasty, slot: number, incoming: Incoming, o: ReplaceOptions): Dynasty {
  const why = canChangeTeams(d0);
  if (why) throw new Error(why);
  if (slot < 0 || slot >= d0.teams.length) throw new Error('Pick a team to replace.');
  const d: Dynasty = structuredClone(d0);
  const shape = shapeOf(d, d.players.filter((p) => p.team === slot && p.status === 'active').map((p) => p.id));
  const leaving = d.coaches?.find((c) => c.team === slot)?.id;
  sendAway(d, slot, incoming.team.school, o.coach);
  d.teams = d.teams.map((t) => (t.index === slot ? { ...incoming.team, index: slot, ...(incoming.custom ? { custom: incoming.custom } : {}), ...(o.academics ? { academics: o.academics } : {}) } : t));
  const tpl = recruitTemplates(d);
  d.players = [...d.players, ...makeRoster(d, tpl, slot, shape, o.strength, o.seed)];
  setPrestige(d, slot, o.prestige ?? starsOfStrength(d.teams.length, o.strength));
  hireIfVacant(d, slot, leaving);
  return d;
}

/** A slot left without a head coach hires the best coach in the pool (by prestige, then OVR order). */
function hireIfVacant(d: Dynasty, slot: number, not?: number) {
  if (!d.coaches || d.coaches.some((c) => c.team === slot && c.status === 'coach')) return;
  const pick = d.coaches.filter((c) => c.status === 'pool' && c.team === null && c.id !== not).sort((a, b) => b.prestige - a.prestige)[0];
  if (!pick) return;
  d.coaches = d.coaches.map((c) => (c.id === pick.id ? { ...c, team: slot, status: 'coach', poolNote: undefined } : c));
}

export interface BringBackOptions {
  /** 'asWas': its players as they left; 'aged': its players a season older for every season away (seniors gone),
   *  the gaps filled; 'new': a made roster of `strength`. */
  roster: 'asWas' | 'aged' | 'new';
  strength: number;
  seed: number;
  /** The team it replaces: its coach's choice, as for replaceTeam. */
  coach: 'pool' | 'stay';
}

/** Brings a team that's out of the game back, in place of the team in `slot`, with its history (H-080). */
export function bringBack(d0: Dynasty, awayId: number, slot: number, o: BringBackOptions): Dynasty {
  const why = canChangeTeams(d0);
  if (why) throw new Error(why);
  const back = d0.away?.find((a) => a.id === awayId);
  if (!back) throw new Error('That team is not out of the game.');
  const d: Dynasty = structuredClone(d0);
  const shape = shapeOf(d, d.players.filter((p) => p.team === slot && p.status === 'active').map((p) => p.id));
  const leaving = d.coaches?.find((c) => c.team === slot)?.id;
  sendAway(d, slot, back.team.school, o.coach);
  // Its seasons now point at its new slot; it leaves the away list.
  remap(d, awayId, slot);
  d.away = d.away!.filter((a) => a.id !== awayId);
  const { index: _i, ...ident } = back.team;
  d.teams = d.teams.map((t) => (t.index === slot ? { ...ident, index: slot, ...(back.custom ? { custom: back.custom } : {}) } : t));
  const year = (d.offseason?.year ?? lastSeason(d).year) + 1;
  const away = year - 1 - back.lastYear; // seasons it missed
  const own = new Set(back.players);
  const tpl = recruitTemplates(d);
  if (o.roster === 'new') {
    d.players = d.players.map((p) => (own.has(p.id) ? { ...p, status: 'cut', team: null, awayWith: undefined, leftYear: back.lastYear } : p));
    d.players = [...d.players, ...makeRoster(d, tpl, slot, shape, o.strength, o.seed)];
  } else {
    const r = rng(o.seed);
    const CL = ['FR', 'SO', 'JR', 'SR', 'SR+'] as const;
    const kept: DPlayer[] = [];
    d.players = d.players.map((p) => {
      if (!own.has(p.id)) return p;
      if (o.roster === 'asWas' || away <= 0) { const q = { ...p, status: 'active' as const, team: slot, awayWith: undefined }; kept.push(q); return q; }
      const k = CL.indexOf(p.cls) + away;
      if (k > 3) return { ...p, status: 'graduated' as const, team: null, awayWith: undefined, leftYear: back.lastYear + (3 - CL.indexOf(p.cls)) + 1 };
      let q: DPlayer = { ...p, status: 'active', team: slot, awayWith: undefined, cls: CL[k] };
      for (let j = CL.indexOf(p.cls); j < k; j++) q = develop(q, expectedGain(DEFAULT_RULES, { ...q, cls: CL[j] }), r);
      kept.push(q);
      return q;
    });
    // fill the places of the ones who graduated while it was away, in their positions, as freshmen to juniors
    if (o.roster === 'aged') {
      const missing: { pos: string; cls: DPlayer['cls'] }[] = [];
      const byPos = new Map<string, number>();
      for (const x of shapeOf(d0, back.players)) byPos.set(x.pos, (byPos.get(x.pos) ?? 0) + 1);
      for (const k of kept) byPos.set(k.pos, (byPos.get(k.pos) ?? 0) - 1);
      for (const [pos, n] of byPos) for (let i = 0; i < n; i++) missing.push({ pos, cls: (['FR', 'SO', 'JR'] as const)[i % 3] });
      d.players = [...d.players, ...makeRoster(d, tpl, slot, missing, o.strength, o.seed + 1)];
    }
  }
  if (back.coach !== null && d.coaches) {
    // its coach comes back with it, unless another school has hired him meanwhile
    d.coaches = d.coaches.map((c) => (c.id === back.coach && c.status === 'away' && c.awayWith === awayId ? { ...c, team: slot, status: 'coach', awayWith: undefined, poolNote: undefined } : c));
  }
  hireIfVacant(d, slot, leaving);
  setPrestige(d, slot, back.prestige);
  return d;
}

/** The custom teams in the game now, by slot (written into every season ROM). */
export const customTeams = (d: Dynasty): { slot: number; team: CustomTeam }[] =>
  d.teams.filter((t) => t.custom).map((t) => ({ slot: t.index, team: t.custom! }));
