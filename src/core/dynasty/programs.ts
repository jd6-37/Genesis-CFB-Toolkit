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

import { createCoach } from './carousel';
import { coachOvr, type CoachRatings, type DCoach } from './coaches';
import type { DPlayer, DSeason, DTeam, Dynasty } from './model';
import type { CustomTeam } from '../designer/team';
import { drawStars, develop, makeRecruit, recruitTemplates, type RecruitTemplates } from './offseason';
import { expectedGain } from './progression';
import { DEFAULT_RULES } from './rules';
import { rng } from './model';
import { tierOfRank } from './prestige';

export * from './programIds';
import { AWAY_BASE, gradeOfTeam, idIn, slotIn, type DAway, type SlotUniforms } from './programIds';
import { kitIssues, type TeamKit } from '../kits';
import { seasonView } from './derive';
import { depthChart } from './depth';
import { assignNumbers } from './numbers';

const recordsOf = (d: Dynasty, s: DSeason) => seasonView(d, s).records;

function remap(d: Dynasty, from: number, to: number) {
  // Before the first season is played (setup), that season is the new team's already.
  const played = d.offseason ? d.seasons : d.seasons.slice(0, -1);
  for (const s of played) {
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
  /** The user coaches the new team (it joins d.userTeams). */
  userTeam?: boolean;
  /** Its head coach (absent: the pool's most prestigious). */
  headCoach?: HeadCoach;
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
    id, team: { ...team, index: id, ...(team.custom ? {} : { romSlot: team.romSlot ?? slot }) }, ...(team.custom ? { custom: team.custom } : {}),
    lastYear: d.offseason ? s.year : s.year - 1, slot, replacedBy, coach: coachChoice === 'stay' && coach ? coach.id : null, players,
    prestige: (d.offseason?.prestige ?? s.prestige)?.[slot] ?? 3, academics: gradeOfTeam(team),
    uniforms: uniformsOf(d, slot),
    ...(coach ? { formerCoach: coach.id } : {}),
    ...(!d.offseason ? { setupDepth: { slots: s.slots[slot], bw: s.bw?.[slot], bench: s.bench?.[slot], benchBw: s.benchBw?.[slot], teamOvr: s.teamOvr?.[slot] } } : {}),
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

/** The uniforms of the team in `slot` now (the user's changes, else its ROM's: the slot's own, or for a game team in
 *  another slot, its own slot's). */
export function uniformsOf(d: Dynasty, slot: number): SlotUniforms {
  const from = d.teams[slot].romSlot ?? slot;
  const own = d.ownEdits?.[slot] ?? (d.teams[slot].custom ? undefined : d.romUniforms?.own[from]);
  const kit = d.kitEdits?.[slot] ?? (d.teams[slot].custom ? undefined : d.romUniforms?.kits[from]);
  return { ...(own ? { own } : {}), ...(kit ? { kit } : {}), whiteHome: !!d.whiteHome?.[slot] };
}

/** Puts uniforms on a slot (programs.ts replace / bring back): the dynasty's edits for it, written into its ROMs
 *  (kit.ts applyKits). Nothing on a dynasty without the uniform table. */
function setUniforms(d: Dynasty, slot: number, u: SlotUniforms) {
  if (!d.romUniforms) return;
  const own = { ...(d.ownEdits ?? {}) };
  if (u.own) own[slot] = { home: u.own.home.slice(), away: u.own.away.slice() }; else delete own[slot];
  d.ownEdits = Object.keys(own).length ? own : undefined;
  const kits = { ...(d.kitEdits ?? {}) };
  kits[slot] = { ...(u.kit ?? { helmets: [], dark: [], white: [], pants: [] }), whiteHome: false } as TeamKit;
  const issues = kitIssues(d.romUniforms.kits.map((k, t) => kits[t] ?? k), undefined, d.romUniforms.room);
  if (issues.length) throw new Error(`Alternate uniforms: ${issues[0]}`);
  d.kitEdits = kits;
  if (d.whiteHome) { d.whiteHome = d.whiteHome.slice(); d.whiteHome[slot] = !!u.whiteHome; }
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
  // the season the players play first: the next one, or (before the first season) the first
  const year = d.offseason ? d.offseason.year + 1 : lastSeason(d).year;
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

/** Offseason steps a team can be changed in: before the portal and recruiting, so the new team recruits for itself. */
export const CHANGE_STEPS = ['xp', 'carousel', 'depth'] as const;

/** Where teams can change: early in the offseason (CHANGE_STEPS) or before the first season is played. */
export function canChangeTeams(d: Dynasty): string | null {
  if (d.offseason) return (CHANGE_STEPS as readonly string[]).includes(d.offseason.step) ? null : 'Teams can be changed before the transfer portal opens (the first steps of the offseason).';
  if (d.seasons.length === 1 && !d.seasons[0].imports.length) return null;
  return 'Teams can be changed between seasons (start the offseason) or before the first season is played.';
}

/** Before the first season (setup): its depth charts, game ratings, team OVR and head coaches follow the change. */
function firstSeason(d: Dynasty, slot: number) {
  const s = lastSeason(d);
  // new players get numbers now (in an offseason the end of the offseason gives them: assignNumbers)
  const mine = d.players.filter((p) => p.team === slot && p.status === 'active');
  if (mine.some((p) => p.jersey < 0 || p.jersey > 99)) {
    const numbered = new Map(assignNumbers(mine, s.year - 1, [], rng(slot + 1)).players.map((p) => [p.id, p]));
    d.players = d.players.map((p) => numbered.get(p.id) ?? p);
  }
  const dc = depthChart(d);
  const put = <T,>(a: T[] | undefined, v: T[] | undefined) => { if (a && v) a[slot] = v[slot]; };
  s.slots = s.slots.slice(); s.slots[slot] = dc.slots[slot];
  if (s.bw) { s.bw = s.bw.slice(); put(s.bw, dc.bw); }
  if (s.bench) { s.bench = s.bench.slice(); put(s.bench, dc.bench); }
  if (s.benchBw) { s.benchBw = s.benchBw.slice(); put(s.benchBw, dc.benchBw); }
  if (s.teamOvr) { s.teamOvr = s.teamOvr.slice(); put(s.teamOvr, dc.teamOvr); }
  // a first-season ROM already downloaded: download it again (as setup's own changes do)
  if (s.romDownloaded) { s.rosterVersion = s.lineupEdited ? s.rosterVersion ?? 1 : (s.rosterVersion ?? 1) + 1; s.lineupEdited = true; }
  if (d.coaches && s.coach) s.coach = d.teams.map((t) => d.coaches!.find((c) => c.team === t.index && c.status === 'coach')?.id ?? null);
}

/** The offseason's start-over copy of the players (OffseasonState.before) gets the same changes, so starting a step
 *  over doesn't bring a team's players back. */
function patchBefore(d: Dynasty, d0: Dynasty, slot: number) {
  if (!d.offseason) return firstSeason(d, slot);
  const was = new Map(d0.players.map((p) => [p.id, p]));
  const now = new Map(d.players.map((p) => [p.id, p]));
  const changed = new Set(d.players.filter((p) => was.get(p.id) !== undefined && JSON.stringify(was.get(p.id)) !== JSON.stringify(p)).map((p) => p.id));
  const added = d.players.filter((p) => !was.has(p.id));
  d.offseason = { ...d.offseason, before: [...d.offseason.before.map((p) => (changed.has(p.id) ? now.get(p.id)! : p)), ...added] };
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
  d.teams = d.teams.map((t) => (t.index === slot ? { ...incoming.team, romSlot: undefined, index: slot, ...(incoming.custom ? { custom: incoming.custom } : {}), ...(o.academics ? { academics: o.academics } : {}) } : t));
  const tpl = recruitTemplates(d);
  d.players = [...d.players, ...makeRoster(d, tpl, slot, shape, o.strength, o.seed)];
  setUniforms(d, slot, incoming.custom
    ? { own: { home: incoming.custom.home, away: incoming.custom.away }, kit: incoming.custom.kit, whiteHome: incoming.custom.kit?.whiteHome }
    : {});
  setPrestige(d, slot, o.prestige ?? starsOfStrength(d.teams.length, o.strength));
  placeCoach(d, slot, leaving, o.headCoach);
  if (o.userTeam && !d.userTeams.includes(slot)) d.userTeams = [...d.userTeams, slot];
  patchBefore(d, d0, slot);
  return d;
}

/** A slot left without a head coach hires the best coach in the pool (by prestige, then OVR order). */
function hireIfVacant(d: Dynasty, slot: number, not?: number) {
  if (!d.coaches || d.coaches.some((c) => c.team === slot && c.status === 'coach')) return;
  const pick = defaultHire(d, not);
  if (pick) seat(d, pick.id, slot);
}

/** The coaches a new team can hire: the pool (not the coach who just left the slot), best first (OVR, then prestige). */
export function poolCoaches(d: Dynasty, not?: number): DCoach[] {
  return (d.coaches ?? []).filter((c) => c.status === 'pool' && c.team === null && c.id !== not)
    .sort((a, b) => coachOvr(b.ratings) - coachOvr(a.ratings) || b.prestige - a.prestige);
}
/** The coach a team new to the game hires unless the user picks another: the pool's most prestigious. */
export const defaultHire = (d: Dynasty, not?: number): DCoach | undefined =>
  (d.coaches ?? []).filter((c) => c.status === 'pool' && c.team === null && c.id !== not).sort((a, b) => b.prestige - a.prestige)[0];

function seat(d: Dynasty, id: number, slot: number) {
  d.coaches = d.coaches!.map((c) => (c.id === id ? { ...c, team: slot, status: 'coach', poolNote: undefined, awayWith: undefined }
    : c.team === slot && c.status === 'coach' ? { ...c, team: null, status: 'pool', poolNote: `Replaced at ${d.teams[slot].school}` } : c));
}

/** The new team's head coach (H-080, user 2026-12-05): one from the pool, or one the user creates (a regular dynasty
 *  coach from then on, as Create a coach makes him). Absent = the pool's most prestigious. */
export type HeadCoach = { kind: 'pool'; id: number } | { kind: 'create'; name: string; age: number; ratings: CoachRatings };

function placeCoach(d: Dynasty, slot: number, leaving: number | undefined, h: HeadCoach | undefined) {
  if (!d.coaches) return;
  if (!h) return hireIfVacant(d, slot, leaving);
  if (h.kind === 'pool') {
    if (!poolCoaches(d, leaving).some((c) => c.id === h.id)) throw new Error('That coach is not in the coach pool.');
    return seat(d, h.id, slot);
  }
  const made = createCoach(d, { name: h.name, age: h.age, ratings: h.ratings });
  d.coaches = made.coaches;
  seat(d, d.coaches!.length - 1, slot);
}

export interface BringBackOptions {
  /** 'asWas': its players as they left; 'aged': its players a season older for every season away (seniors gone),
   *  the gaps filled; 'new': a made roster of `strength`. */
  roster: 'asWas' | 'aged' | 'new';
  strength: number;
  seed: number;
  /** The team it replaces: its coach's choice, as for replaceTeam. */
  coach: 'pool' | 'stay';
  /** The user coaches it (it joins d.userTeams). */
  userTeam?: boolean;
  /** Its head coach when its own didn't come back with it (absent: the pool's most prestigious). */
  headCoach?: HeadCoach;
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
  const year = d.offseason ? d.offseason.year + 1 : lastSeason(d).year;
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
  if (!d.coaches?.some((c) => c.team === slot && c.status === 'coach')) placeCoach(d, slot, leaving, o.headCoach);
  setUniforms(d, slot, back.uniforms ?? {});
  setPrestige(d, slot, back.prestige);
  if (o.userTeam && !d.userTeams.includes(slot)) d.userTeams = [...d.userTeams, slot];
  patchBefore(d, d0, slot);
  return d;
}

/**
 * Undoes a custom team at setup (before the first season): the team it replaced comes back as it was (its players,
 * its coach if he's still free) and the custom team goes to the "Bring back" list (H-080).
 */
export function removeCustomAtSetup(d: Dynasty, slot: number): Dynasty {
  if (d.offseason || d.seasons.length !== 1 || d.seasons[0].imports.length) throw new Error('A custom team can be removed this way only before the first season is played.');
  const t = d.teams[slot];
  if (!t.custom) throw new Error('That team is not a custom team.');
  const back = [...(d.away ?? [])].reverse().find((a) => a.slot === slot && a.replacedBy === t.school);
  if (!back) throw new Error(`The team ${t.school} replaced is not saved.`);
  const coach = back.coach === null && back.formerCoach !== undefined && d.coaches?.find((c) => c.id === back.formerCoach && c.status === 'pool' && c.team === null);
  const leaving = d.coaches?.find((c) => c.team === slot && c.status === 'coach');
  // the custom team's coach goes back to the pool; the old team's coach is hired back (if free)
  const out = bringBack(d, back.id, slot, {
    roster: 'asWas', strength: 50, seed: 1, coach: 'pool', userTeam: d.userTeams.includes(slot),
    ...(coach && coach.id !== leaving?.id ? { headCoach: { kind: 'pool' as const, id: coach.id } } : {}),
  });
  // its first season's depth chart as it was (not one worked out again)
  const dep = back.setupDepth, s = out.seasons[0];
  if (dep) {
    const put = (k: 'bw' | 'bench' | 'benchBw' | 'teamOvr', v: unknown) => { const a = s[k] as unknown[] | undefined; if (a && v !== undefined) { const b = a.slice(); b[slot] = v; (s as unknown as Record<string, unknown>)[k] = b; } };
    s.slots = s.slots.slice(); s.slots[slot] = dep.slots;
    put('bw', dep.bw); put('bench', dep.bench); put('benchBw', dep.benchBw); put('teamOvr', dep.teamOvr);
  }
  return out;
}

/** The custom teams in the game now, by slot (written into every season ROM). */
export const customTeams = (d: Dynasty): { slot: number; team: CustomTeam }[] =>
  d.teams.filter((t) => t.custom).map((t) => ({ slot: t.index, team: t.custom! }));

/** A custom team as the dynasty's team: its names and its home uniform's colors (team color, helmet, jersey, pants,
 *  as createDynasty reads them from a ROM). */
export function incomingOf(custom: CustomTeam, academics?: string): Incoming {
  const h = custom.home;
  return { team: { school: custom.school, nickname: custom.nickname, city: custom.city, colors: [h[3], h[5], h[11], h[14]], ...(academics ? { academics } : {}) }, custom };
}

/** A program's seasons in the game so far, and its record in them (the "Bring back" list). */
export function programSummary(d: Dynasty, id: number): { seasons: number; w: number; l: number; t: number } {
  let seasons = 0, w = 0, l = 0, t = 0;
  for (const s of d.seasons) {
    const slot = slotIn(d, s, id);
    if (slot === null || !s.imports.length) continue; // seasons with a save imported
    seasons++;
    const r = recordsOf(d, s)[slot];
    if (r) { w += r.w; l += r.l; t += r.t; }
  }
  return { seasons, w, l, t };
}
