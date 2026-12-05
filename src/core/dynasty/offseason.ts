// The offseason between two dynasty seasons, as steps the app runs one after another (user's rules:
// 5-in-5 eligibility with SR+, juniors and seniors may go pro, transfer portal, random signing
// classes for now, cuts to the roster limit after signing day, then walk-ons and the depth chart).
//
//   startOffseason   departures (graduates, early pros, seniors back as SR+), classes move up,
//                    players develop toward their potential
//   runPortal        players without a spot enter the portal; teams with needs take them
//   runSigningDay    random signing classes by need and prestige (recruits made from the league's own
//                    players of the position, as freshmen)
//   applyCuts        every team down to the roster limit (CPU automatically, user teams by choice),
//                    walk-ons for positions below their minimum
//   finishOffseason  depth chart (the best OVR at each spot, depth.ts), jersey numbers (numbers.ts), the
//                    next season
//
// Pure functions: each returns a new dynasty. Randomness is seeded, so the same choices give the
// same offseason. The players before the offseason are kept so it can be started over.

import { idIn, teamOf } from './programIds';
import { moveTeam, writeTeam } from '../designer/write';
import { entryOf, newerRomMessage, readManifest, seasonBaseProblem } from '../manifest';
import { impactTable } from './impact';
import { writeDynastySim, writeDynastyStats } from './seasonSim';
import { creditCoachXp, startCarousel, xpCost } from './carousel';
import { COACH_RATINGS, type DCoach } from './coaches';
import { developmentBoost, headCoach, recruitingLift, simNudges, transferFactor } from './coachEffects';
import { pollSet, preseasonPoll } from './poll';
import { seasonReports } from './walshStore';
import { hasReport, writeOneReport, writeReports } from '../walshReports';
import { newInSlot, newTeamWalsh } from './walshNewTeam';
import { fineSetBytes, putFineOffsets } from './fine';
import { applyKits } from './kit';
import { lastGames, makeSchedule, RELEASE_CONF_WEEKS, rivalriesOf, scheduleSet, seasonDivisions } from './schedule';
import { writeConferences } from './conferences';
import { writeSeasonBowls } from './bowlRom';
import { nextBowls } from './bowlSetup';
import { editionOf, editionOfRom, hasTransfers } from './edition';
import { classByte, hasRedshirts, withRedshirts } from './redshirts';
import { CLASSES, rng, type ClassYear, type DPlayer, type DSeason, type Dynasty, type OffseasonEvent } from './model';
import { playerLines, seasonView } from './derive';
import { NO_NUMBER, assignNumbers } from './numbers';
import { fixChecksums, jerseyByte, openRosterRom, readPlayer, setRating, teamLayout } from '../rosterRom';
import { GROUP_ATTRS, type Attr } from '../rosterLayouts';
import { MAX_PRESTIGE, nextPrestige, seasonPrestige } from './prestige';
import { archStats, archetypeOf } from './scouting';
import { OVR_FORMULAS, OVR_FORMULAS_V8 } from './ovr';
import { readRating } from '../teamRatings';
import { DYNASTY_EDITION, dynastyAreaProblem, dynastyRomId, writeDynastyArea, type DynastyName } from './dynastyArea';
import { TEAM_SIZE } from './rosters';
import { SLOT_DEF, depthChart, slotPosition, teamDepth } from './depth';
import { rosterLayout } from '../rosterLayouts';
import { roleOfSlot } from './ovr';
import { recordYear } from './career';
import { hasNil, moneyPull, nextBudgets, nilDeals, nilStay, offerRates, payRates } from './nil';
import { DEFAULT_RULES, baseGainOf, rulesOf, type OffseasonRules } from './rules';
import { POT_SCALE, drawPotential, expectedGain, migratePotential, performanceGains, potMultiplier, topSlow } from './progression';
import { areaOf, EVEN_TRAINING, trainingFactor, trainingOf, weightGain, type Training } from './training';
import { fromScale, ovrOf, ratingScaleIsV8, roleOfPos, toScale, type Ratings } from './ratings';
import { blackShare, firstOdds, lastOdds, MAX_FIRST, MAX_LAST, namePool, pickName, skinFor, type NamePool } from './appearance';

/** A team is 64 players: the 32 in the game and one backup for each (rosters.ts). */
export const ROSTER_LIMIT = TEAM_SIZE;
export const CLASS_MAX = DEFAULT_RULES.classMax;
/** Walk-ons fill a team up to this many players. */
export const ROSTER_MIN = TEAM_SIZE;

/** How many players a team wants at each position: two for each of its slots in the game (adds up to 64). */
export const POS_TARGET: Record<string, number> = {
  QB: 2, HB: 4, FB: 2, WR: 8, TE: 4, LT: 2, LG: 2, C: 2, RG: 2, RT: 2,
  LE: 2, RE: 2, DT: 4, LOLB: 2, MLB: 4, ROLB: 2, CB: 8, FS: 4, SS: 2, K: 2, P: 2,
};
/** The fewest a team may have at each position: one for each of its slots (cuts stop there; walk-ons fill up to it). */
export const POS_MIN: Record<string, number> = Object.fromEntries(Object.entries(POS_TARGET).map(([p, n]) => [p, n / 2]));
export const POSITIONS = Object.keys(POS_TARGET);
/**
 * Recruiting combines the two sides of a position (user, 2026-11-30: "combine right and left sides of positions of
 * prospects. So, just DE, T, G, OLB"): prospects, needs and filters use the group; a signee gets the side his new
 * team needs more at signing day (`assignSides`, recruiting.ts). Same ratings on both sides.
 */
export const SIDE_GROUP: Record<string, string> = { LT: 'T', RT: 'T', LG: 'G', RG: 'G', LE: 'DE', RE: 'DE', LOLB: 'OLB', ROLB: 'OLB' };
export const GROUP_SIDES: Record<string, string[]> = { T: ['LT', 'RT'], G: ['LG', 'RG'], DE: ['LE', 'RE'], OLB: ['LOLB', 'ROLB'] };
/** The recruiting position: the group for a sided position, else the position. */
export const recruitPos = (pos: string) => SIDE_GROUP[pos] ?? pos;
export const RECRUIT_POSITIONS = [...new Set(POSITIONS.map(recruitPos))];
export const RECRUIT_TARGET: Record<string, number> = Object.fromEntries(RECRUIT_POSITIONS.map((g) => [g, (GROUP_SIDES[g] ?? [g]).reduce((a, x) => a + POS_TARGET[x], 0)]));
/** Starters in a recruiting position (one a side or a third of the target). */
export const recruitStarters = (g: string) => (GROUP_SIDES[g] ?? [g]).reduce((a, x) => a + Math.max(1, Math.round((POS_TARGET[x] ?? 4) / 3)), 0);
/** A real position for a recruiting position (the ratings are the same on both sides). */
export const ratingPos = (g: string) => GROUP_SIDES[g]?.[0] ?? g;
/**
 * Roster minimums by position group (user, 2026-11-12: "do we really need to require the user have 8
 * CBs? Maybe we set min per position"): every Active Roster spot plus a backup (two on the line); the
 * rest of the 64 is the team's choice. Cuts never go below these (nor below POS_MIN at a position).
 */
export function groupMins(R: OffseasonRules = DEFAULT_RULES): { name: string; positions: string[]; min: number }[] {
  return [
    { name: 'QBs', positions: ['QB'], min: R.minQB },
    { name: 'HBs and FBs', positions: ['HB', 'FB'], min: R.minRB },
    { name: 'WRs', positions: ['WR'], min: R.minWR },
    { name: 'TEs', positions: ['TE'], min: R.minTE },
    { name: 'offensive linemen', positions: ['LT', 'LG', 'C', 'RG', 'RT'], min: R.minOL },
    { name: 'defensive linemen', positions: ['LE', 'RE', 'DT'], min: R.minDL },
    { name: 'linebackers', positions: ['LOLB', 'MLB', 'ROLB'], min: R.minLB },
    { name: 'CBs', positions: ['CB'], min: R.minCB },
    { name: 'safeties', positions: ['FS', 'SS'], min: R.minS },
    { name: 'kickers and punters', positions: ['K', 'P'], min: R.minKP },
  ];
}
/** The defaults (rules.ts has the dynasty's own). */
export const GROUP_MIN = groupMins();

export type OffseasonStep = 'xp' | 'carousel' | 'depth' | 'portal' | 'recruiting' | 'signing' | 'cuts' | 'ready';

export interface OffseasonState {
  /** The season that just ended. */
  year: number;
  step: OffseasonStep;
  seed: number;
  /** The players as they were when the offseason started (to start it over). */
  before: DPlayer[];
  /** Spend coach XP (step 'xp', user 2026-11-29): the season's XP per head coach, and the coaches and queue as they
      were before it was added (starting over from this step gives it back fresh). */
  coachXp?: { xp: Record<number, number>; before: DCoach[]; queueBefore?: { player: number; year: number }[]; fresh: boolean };
  events: OffseasonEvent[];
  /** Development of every returning player: OVR before and after (filled at the end of the offseason). */
  growth: { player: number; from: number; to: number }[];
  /**
   * The returning players who develop at the end of the offseason (user, 2026-11-12: "training progression
   * should happen after recruiting … just prior to the final depth chart phase"): the class they're leaving
   * and whether they were on last season's Active Roster. New signees and walk-ons aren't in it.
   */
  train?: { player: number; leaving: DPlayer['cls']; starter: boolean; /** 1994: the season was his redshirt year. */ redshirt?: boolean }[];
  /** Players who enter the transfer portal (decided after the projected depth chart; Players Leaving lists them). */
  portal?: number[];
  /**
   * The user teams' projected depth charts for next season (32 player IDs in slot order), as they set
   * them before the portal (user, 2026-11-12: "move a HB2 to HB1 if we really want to ensure he doesn't
   * transfer"). A player there in a starting spot counts as a starter for the transfer chances.
   */
  projected?: Record<number, (number | null)[]>;
  /**
   * After full recruiting: for each user team, the prospects it offered who signed elsewhere or with nobody
   * ("the ones that got away"), best first, ten at most. `to` null = he signed nowhere; `place` = the team's
   * place among his schools by interest (0 = none).
   */
  missed?: Record<number, { name: string; pos: string; stars: number; to: number | null; place: number }[]>;
  /**
   * The user has picked the cuts (they are in suggestedCuts) and is on the training step (user, 2026-11-13:
   * cuts and training focus "should probably be separate steps"). The cuts and the training still run together.
   */
  cutsPicked?: boolean;
  /** After signing day: the cuts suggested for each user team (the user can change them). */
  suggestedCuts?: Record<number, number[]>;
  /** Next season's prestige stars, set when the season ends (one star at most toward the final poll's tier). */
  prestige?: number[];
  /** 'random' signing classes (the default) or 'full' recruiting weeks. */
  mode?: 'random' | 'full';
  recruiting?: import('./recruiting').RecruitingState;
  /** The coaching carousel (carousel.ts), the first step when the dynasty has coaches. */
  carousel?: import('./carousel').CarouselState;
  /**
   * NIL (nil.ts): next season's budgets (set when the offseason starts), the user teams' players kept at their old
   * pay, and after the deals each kept player's shortfall (0-1).
   */
  nil?: import('./nil').SeasonNil & { keep?: number[]; short?: Record<number, number> };
}

// ---- small helpers

type Rand = () => number;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const between = (r: Rand, lo: number, hi: number) => lo + (hi - lo) * r();
const pick = <T>(r: Rand, a: T[]): T => a[Math.floor(r() * a.length)];
/** Normal(0, 1) by Box-Muller. */
const gauss = (r: Rand) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const stepRand = (st: { seed: number }, salt: number) => rng((st.seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0);

const active = (d: Dynasty) => d.players.filter((p) => p.status === 'active' && p.team !== null);
const lastSeason = (d: Dynasty) => d.seasons[d.seasons.length - 1];

/** Potential for a player who has none yet: more room the younger he is. */
/** A season-one player's potential (40-99, 70 average; progression.ts). */
function givePotential(r: Rand): number {
  return drawPotential(r);
}

/** A school's prestige stars now: the offseason's new stars once it has started, else the season's. */
export function prestigeStars(d: Dynasty, team: number): number {
  return d.offseason?.prestige?.[team] ?? seasonPrestige(d, lastSeason(d))[team];
}

/** A team's standing for recruiting and the portal, 0-1, from its prestige stars (1-6). */
export function prestige(d: Dynasty, team: number): number {
  return (prestigeStars(d, team) - 1) / (MAX_PRESTIGE - 1);
}

/** Whether the season can end: every game played (or the user forces it). */
export function seasonDone(d: Dynasty): boolean {
  return seasonView(d, lastSeason(d)).done;
}

// ---- 1. departures, classes, development

/** How fast a rating grows compared with the others (Offseason rules, Development), with the team's training focus. */
export function paceOf(R: OffseasonRules, a: string, t: Training = EVEN_TRAINING): number {
  const area = areaOf(a);
  return basePace(R, a) * (area ? trainingFactor(R, t[area]) : 1);
}
function basePace(R: OffseasonRules, a: string): number {
  switch (a) {
    case 'Speed': return R.speedPace;
    case 'Quickness': return R.paceQuickness;
    case 'Range': return R.paceRange;
    case 'Power': return R.pacePower;
    case 'Awareness': return R.paceAwareness;
    case 'Hands': case 'Blocking': case 'Tackling': case 'Accuracy': return R.paceTechnique;
    default: return 1;
  }
}

/** The most a rating can move in one offseason (rating points), with the team's training focus. */
export function capOf(R: OffseasonRules, a: string, t: Training = EVEN_TRAINING): number {
  const area = areaOf(a);
  const base = a === 'Speed' ? R.capSpeed : a === 'Quickness' ? R.capQuickness : a === 'Range' ? R.capQuickRange : a === 'Awareness' ? R.capAwareness : R.capOther;
  return base * (area ? trainingFactor(R, t[area]) : 1);
}

/**
 * Grows a player toward his potential: an OVR gain raises the ratings his position's OVR formula counts,
 * by the shown numbers, so he can be part of the way to the next step. The gain is shared out by each
 * rating's pace (Awareness fastest, Speed slowest; user, 2026-11-12: "SPD shouldn't be able to progress
 * as much as AWR"), scaled so his OVR still moves by the gain. Everyone but kickers also puts on a few pounds, more with
 * a bigger Strength program (training.ts).
 */
export function develop(p: DPlayer, gain: number, r: Rand, R: OffseasonRules = DEFAULT_RULES, t: Training = EVEN_TRAINING): DPlayer {
  const role = roleOfPos(p.pos);
  // v8 dynasties (H-039): the v8 OVR formulas, and the ratings move in shown points (toScale), so +1 is the same at
  // every position; older dynasties move the stored numbers as before.
  const v8 = ratingScaleIsV8();
  const f = (v8 ? OVR_FORMULAS_V8 : OVR_FORMULAS)[role];
  if (!f) return p;
  if (Math.abs(gain) < 0.25) { // no rating moves, but he still puts on weight
    const lbs0 = weightGain(R, role, p.weight, t, r());
    return lbs0 ? { ...p, weight: clamp(p.weight + lbs0, 150, 400), ratings: { ...p.ratings, Weight: clamp((p.ratings.Weight ?? 140) + lbs0, 140, 380) } } : p;
  }
  const per = gain / f.scale; // the weighted average moves by this many points
  const ws = (Object.entries(f.weights) as [keyof Ratings, number][]).filter(([, w]) => w > 0);
  const norm = ws.reduce((s, [a, w]) => s + w * paceOf(R, a, t), 0) / ws.reduce((s, [, w]) => s + w, 0) || 1; // the weighted average pace
  const ratings: Ratings = { ...p.ratings };
  const cur: Ratings = Object.fromEntries(ws.map(([a]) => [a, toScale(p.ratings[a] ?? 0, a as Attr, role)]));
  const top = v8 ? 99 : 100;
  // Each rating's share, at most its yearly cap (user, 2026-11-12: "+30 AWR? Doesn't that seem like A LOT?
  // … yeah cap them"); a rating at its cap, 0 or 100 passes what it can't take to the others (by weight ×
  // pace), and whatever none of them can take is lost.
  const start = new Map(ws.map(([a]) => [a, cur[a] ?? 0] as const));
  const lo = (a: keyof Ratings) => Math.max(0, start.get(a)! - capOf(R, a, t));
  const hi = (a: keyof Ratings) => Math.min(top, start.get(a)! + capOf(R, a, t));
  let want = new Map(ws.map(([a]) => [a, per * (paceOf(R, a, t) / norm) * between(r, 0.6, 1.4)] as const));
  for (let round = 0; round < 5 && want.size; round++) {
    let left = 0;
    const open: [keyof Ratings, number][] = [];
    for (const [a, step] of want) {
      const was = cur[a] ?? 0, to = clamp(was + step, lo(a), hi(a));
      cur[a] = v8 ? to : Math.round(to * 10) / 10;
      const w = ws.find(([x]) => x === a)![1];
      left += (step - (to - was)) * w;
    }
    for (const [a, w] of ws) {
      const v = cur[a] ?? 0;
      if (left > 0 ? v < hi(a) - 0.05 : v > lo(a) + 0.05) open.push([a, w * paceOf(R, a, t)]);
    }
    const tot = open.reduce((s2, [, x]) => s2 + x, 0);
    if (Math.abs(left) < 0.01 || !tot) break;
    want = new Map(open.map(([a, x]) => [a, (left * x) / tot / ws.find(([y]) => y === a)![1]] as const));
  }
  for (const [a] of ws) ratings[a] = v8 ? fromScale(cur[a] ?? 0, a as Attr, role) : cur[a];
  const lbs = weightGain(R, role, p.weight, t, r());
  ratings.Weight = clamp((ratings.Weight ?? 140) + lbs, 140, 380);
  const weight = clamp(p.weight + lbs, 150, 400);
  const q = { ...p, ratings, weight };
  return { ...q, ovr: ovrOf(q) };
}


/**
 * Ends the season: SR+ leave; seniors go pro, come back as SR+ or graduate; juniors may go pro; the
 * others move up a class and develop. In a 1994 dynasty there is no SR+: a player who was off the Active Roster
 * that season and hasn't redshirted keeps his class instead (redshirts.ts). Then the transfer portal is next.
 */
export function startOffseason(d: Dynasty, opt: { seed?: number; force?: boolean } = {}): Dynasty {
  if (d.offseason) throw new Error('The offseason has already started.');
  if (!opt.force && !seasonDone(d)) throw new Error('The season isn\'t over yet: import the save after the last game first.');
  const year = lastSeason(d).year;
  const st: OffseasonState = { year, step: 'depth', seed: opt.seed ?? (Date.now() >>> 0), before: d.players, events: [], growth: [], train: [] };
  // Prestige: one star toward the tier of the final poll place (no change without a save).
  const v = seasonView(d, lastSeason(d));
  const was = seasonPrestige(d, lastSeason(d));
  const R = rulesOf(d);
  st.prestige = was.map((stars, t) => (v.save ? nextPrestige(stars, v.rank[t], [R.tier6, R.tier5, R.tier4, R.tier3, R.tier2]) : stars));
  st.prestige.forEach((to, t) => { if (to !== was[t]) st.events.push({ kind: 'prestige', team: t, from: was[t], to, finalRank: v.rank[t] }); });
  // NIL: next season's budgets from the conference, the new prestige and the boosters after this season (nil.ts).
  if (hasNil(d)) st.nil = nextBudgets(d, st.prestige, st.seed);
  const r = stepRand(st, 1);
  const inGame = new Set(lastSeason(d).slots.flat().filter((x): x is number => x !== null));
  const redshirts = hasRedshirts(d);
  const players = migratePotential(withRedshirts(d).players).map((p0) => {
    if (p0.status !== 'active' || p0.team === null) return p0;
    let p = p0.pot === undefined ? { ...p0, pot: givePotential(r), potScale: POT_SCALE } : p0;
    const team = p.team!;
    const leave = (kind: 'graduated' | 'pro'): DPlayer => {
      st.events.push({ kind, player: p.id, team, ovr: p.ovr });
      return { ...p, status: kind === 'pro' ? 'pro' : 'graduated', team: null, leftYear: year };
    };
    if (p.cls === 'SR+') return leave('graduated');
    // 1994 (redshirts.ts): a season off the Active Roster is his redshirt year, once: he keeps his class.
    if (redshirts && !p.rs && !inGame.has(p.id)) {
      st.train!.push({ player: p.id, leaving: p.cls, starter: false, redshirt: true });
      return { ...p, rs: true, years: p.years?.map((y) => (y.year === year ? { ...y, sat: true } : y)) };
    }
    // NIL (nil.ts nilStay): a well-paid player is less likely to leave early for the pros.
    const stay = st.nil ? nilStay(p, st.nil.market) : 1;
    if (p.cls === 'SR') {
      if (r() < stay * clamp((p.ovr - R.proSeniorBase) / R.proSeniorScale, 0, R.proSeniorMax)) return leave('pro');
      if (!redshirts && r() < R.srPlusReturn) st.events.push({ kind: 'returns', player: p.id, team, ovr: p.ovr });
      else return leave('graduated');
    }
    if (p.cls === 'JR' && r() < stay * clamp((p.ovr - R.proJuniorBase) / R.proJuniorScale, 0, R.proJuniorMax)) return leave('pro');
    // Moves up a class; he develops at the end of the offseason (trainPlayers).
    st.train!.push({ player: p.id, leaving: p.cls, starter: inGame.has(p.id) });
    return { ...p, cls: CLASSES[Math.min(4, CLASSES.indexOf(p.cls) + 1)] };
  });
  // Coaches (carousel.ts): the season's XP (once a season: starting the offseason over keeps what was spent; user,
  // 2026-11-29), then, when the user manages a coach's XP, the Spend coach XP step; then retirements, firings and
  // job offers, the carousel.
  if (d.coaches) {
    const fresh = d.coachXpYear !== year;
    const credited = fresh ? creditCoachXp({ ...d, players }, st.seed) : { coaches: d.coaches, xp: {} };
    const x: Dynasty = { ...d, players, coaches: credited.coaches, coachXpYear: year, offseason: st };
    // The step shows whenever one of the user's coaches has XP he can spend (user, 2026-11-29: also left over after
    // starting the offseason over).
    if (credited.coaches.some(canSpendXp)) {
      return { ...x, offseason: { ...st, step: 'xp', coachXp: { xp: credited.xp, before: d.coaches, queueBefore: d.coachQueue, fresh } } };
    }
    return runCarousel(x, credited.xp);
  }
  return { ...d, players, offseason: st };
}

/** A coach whose XP the user manages and who has enough for at least one point. */
export const canSpendXp = (c: DCoach) => !!c.manageXp && c.status !== 'retired' && COACH_RATINGS.some((k) => c.ratings[k] < 99 && xpCost(c.ratings[k]) <= (c.xp ?? 0));

/** The carousel's firings, retirements and offers on the coaches as they are now (after any XP spent). */
function runCarousel(d: Dynasty, xp: Record<number, number>): Dynasty {
  const st = d.offseason!;
  const c = startCarousel(d, st.seed);
  const { coachXp: _done, ...rest } = st;
  return { ...d, coaches: c.coaches, coachQueue: c.coachQueue.length ? c.coachQueue : undefined, offseason: { ...rest, step: 'carousel', carousel: { ...c.carousel, xp: { ...xp, ...(st.coachXp?.xp ?? {}) } }, events: [...st.events, ...c.events] } };
}

/** Spend coach XP is done: on to the coaching carousel, which decides firings and offers with the new ratings. */
export function finishCoachXp(d: Dynasty): Dynasty {
  if (d.offseason?.step !== 'xp') throw new Error('This isn\'t the Spend coach XP step.');
  return runCarousel(d, d.offseason.coachXp?.xp ?? {});
}

/** A team's projected depth chart for next season: the one the user set, else the computer's. */
export function projectedDepth(d: Dynasty, team: number): (number | null)[] {
  return d.offseason?.projected?.[team] ?? teamDepth(active(d).filter((p) => p.team === team), true).slots;
}

/** Why a projected depth chart can't be used (empty when it can): his own players, each once. */
export function projectedProblems(d: Dynasty, team: number, slots: (number | null)[]): string[] {
  const ids = slots.filter((x): x is number => x !== null);
  const out: string[] = [];
  if (slots.length !== LAYOUT.length) out.push('The depth chart needs every spot.');
  if (ids.some((id) => d.players[id - 1]?.team !== team || d.players[id - 1]?.status !== 'active')) out.push('Some of the players aren\'t on the team.');
  // Spots may be empty: before signing day rosters are thin, and a spot with nobody of its own position
  // stays open (the computer's chart leaves it so; see teamDepth).
  return out;
}

/**
 * After the projected depth chart: the user teams' charts are kept, and who enters the transfer portal is
 * decided (Players Leaving shows them with the graduates and early entries).
 */
export function confirmDepth(d: Dynasty, projected: Record<number, (number | null)[]> = {}): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'depth') throw new Error('The projected depth chart comes first in the offseason.');
  for (const [t, slots] of Object.entries(projected)) {
    const bad = projectedProblems(d, Number(t), slots);
    if (bad.length) throw new Error(`${d.teams[Number(t)].school}: ${bad.join(' ')}`);
  }
  let next: Dynasty = { ...d, offseason: { ...st, projected: { ...st.projected, ...projected } } };
  // NIL (nil.ts): the one-year deals for next season before anyone decides to leave (a user team's kept players
  // stay at their old pay and are likelier to go).
  if (hasNil(d) && st.nil) {
    const { players, short } = nilDeals(next.players, st.nil.budget, st.nil.market, new Set(st.nil.keep ?? []));
    next = { ...next, players, offseason: { ...next.offseason!, nil: { ...st.nil, short: Object.fromEntries(short) } } };
  }
  return { ...next, offseason: { ...next.offseason!, step: 'portal', portal: chooseTransfers(next, st.seed) } };
}

/** Starts the offseason over (the players as they were before it). */
export function cancelOffseason(d: Dynasty): Dynasty {
  if (!d.offseason) return d;
  const o = d.offseason;
  // From the XP step: the coaches as they were, and the season's XP not added yet. Later: the coaches as the carousel
  // found them, so the XP spent stays and isn't added again (coachXpYear).
  if (o.coachXp) return { ...d, players: o.before, coaches: o.coachXp.before, coachQueue: o.coachXp.queueBefore, coachXpYear: o.coachXp.fresh ? undefined : d.coachXpYear, offseason: undefined };
  return { ...d, players: o.before, ...(o.carousel ? { coaches: o.carousel.before, coachQueue: o.carousel.queueBefore } : {}), offseason: undefined };
}

// ---- 2. transfer portal

const countBy = (ps: DPlayer[], team: number) => {
  const m: Record<string, number> = {};
  for (const p of ps) if (p.team === team) m[p.pos] = (m[p.pos] ?? 0) + 1;
  return m;
};

/** How badly a team needs a position: target minus what it has (negative = too many). */
const need = (counts: Record<string, number>, pos: string) => (POS_TARGET[pos] ?? 0) - (counts[pos] ?? 0);

/** Seasons each player spent on the bench (not one of his team's 32 in the game). */
export function benchSeasons(d: Dynasty): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of d.seasons) {
    const inGame = new Set(s.slots.flat());
    for (const id of new Set(s.bench?.flat() ?? [])) if (id !== null && !inGame.has(id)) out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

/**
 * The chance a player enters the transfer portal (user, 2026-11-12: nobody leaves too soon for
 * playing time, since the game can't give a backup a few snaps). Players in the game never; bench
 * players only after two seasons on the bench: 10%, +10% when the starter ahead of him stays, +10%
 * for a senior (graduate transfer).
 */
/**
 * Who may want to leave (user, 2026-11-12: "The third or fourth WR on a depth chart should try and find a
 * starting job elsewhere"; "they should have lower chances of transferring if they actually get playing
 * time … A player as the second WR who is still making a lot of catches and yards should be content").
 * By his role last season: starters 1%, the Active Roster's depth spots (HB2, the 3rd and 4th WRs, TE2, DT2,
 * MLB2, the 3rd and 4th CBs, FS2) 8%, backups 12%; +10% when next season's depth chart still has him
 * behind someone, +5% for seniors; then up to 80% less with playing time: his touches (carries and catches,
 * or tackles, sacks and interceptions) against half of what a typical starter at his position gets.
 * Linemen and backups have no stats, so they keep the full chance. Players signed this offseason never.
 */
export function transferChance(d: Dynasty, p: DPlayer, ctx: PortalContext = portalContext(d)): number {
  if (!hasTransfers(d) || p.status !== 'active' || p.team === null || p.recruit?.year === lastSeason(d).year + 1) return 0;
  const R = rulesOf(d);
  const role = ctx.role.get(p.id) ?? 'backup';
  let c = role === 'starter' ? R.transferStarter : role === 'depth' ? R.transferDepth : R.transferBackup;
  if (!ctx.nextStarters.has(p.id)) c += R.transferBlocked;
  if (p.cls === 'SR' || p.cls === 'SR+') c += R.transferSenior;
  // His coach (2026): a good one keeps players a little more; a coach who left makes them likelier to go, starters too.
  const cf = transferFactor(d, p.team);
  let pull = 0;
  // NIL (nil.ts): a school that would start him and pays more pulls him; so does being kept at his old pay.
  const st = d.offseason;
  if (ctx.nilRates && st?.nil) {
    let best = 0;
    ctx.nilRates.forEach((rate, t) => { if (t !== p.team && rate > best && wouldStart(ctx, p, t)) best = rate; });
    pull = moneyPull(p, best, st.nil.market, st.nil.short?.[p.id] ?? 0);
  }
  return clamp(c * (1 - R.playingTimeCut * playingTime(ctx, p, R.playingTimeShare)) * cf.times + cf.plus + pull, 0, 1);
}

/** Labels of the Active Roster spots that aren't starting jobs. */
export const DEPTH_SLOTS = new Set(['HB2', 'WR3', 'WR4', 'TE2', 'DT2', 'MLB2', 'CB3', 'CB4', 'FS2']);
const LAYOUT = SLOT_DEF; // by slot number

export interface PortalContext {
  /** His role last season. */
  role: Map<number, 'starter' | 'depth' | 'backup'>;
  /** Touches last season (carries + catches; tackles + sacks + interceptions). */
  touches: Map<number, number>;
  /** A typical starter's touches by role (HB, WR, LB …). */
  typical: Map<string, number>;
  /** Next season's projected starters (the depth chart the rosters would give now). */
  nextStarters: Set<number>;
  /** Per team and position, the weakest projected starter's OVR (who a transfer would have to beat). */
  starterBar: Map<number, Map<string, number>>;
  /** NIL: what each school would offer a newcomer next season, as a share of his value (nil.ts offerRates). */
  nilRates?: number[];
}

/** What the transfer rules need from last season and the current rosters. */
export function portalContext(d: Dynasty): PortalContext {
  const s = lastSeason(d);
  const role = new Map<number, 'starter' | 'depth' | 'backup'>();
  s.slots.forEach((team) => team.forEach((id, slot) => { if (id !== null) role.set(id, DEPTH_SLOTS.has(LAYOUT[slot].label) ? (role.get(id) === 'starter' ? 'starter' : 'depth') : 'starter'); }));
  const touches = new Map<number, number>();
  const starterTouches = new Map<string, number[]>();
  const v = seasonView(d, s);
  const per = new Map<string, number>(); // team:slot → touches
  for (const l of playerLines(v)) {
    const st = l.s as unknown as Record<string, number>;
    const n = l.cat === 'rushing' ? st.att : l.cat === 'receiving' ? st.rec : l.cat === 'defense' ? st.tkl + st.sacks + st.int : 0;
    if (!n) continue;
    per.set(`${l.team}:${l.slot}`, (per.get(`${l.team}:${l.slot}`) ?? 0) + n);
    if (l.player !== null) touches.set(l.player, (touches.get(l.player) ?? 0) + n);
  }
  s.slots.forEach((team, t) => team.forEach((id, slot) => {
    if (id === null || DEPTH_SLOTS.has(LAYOUT[slot].label)) return;
    const n = per.get(`${t}:${slot}`);
    if (n === undefined) return;
    const r = roleOfSlot(slot);
    starterTouches.set(r, [...(starterTouches.get(r) ?? []), n]);
  }));
  const typical = new Map([...starterTouches].map(([r, xs]) => [r, xs.reduce((a, b) => a + b, 0) / xs.length]));
  const nextStarters = new Set<number>();
  const starterBar = new Map<number, Map<string, number>>();
  for (const t of d.teams) {
    const bar = new Map<string, number>();
    projectedDepth(d, t.index).forEach((id, slot) => {
      if (id === null || DEPTH_SLOTS.has(LAYOUT[slot].label)) return;
      nextStarters.add(id);
      const pos = slotPosition(LAYOUT[slot].label);
      bar.set(pos, Math.min(bar.get(pos) ?? 99, d.players[id - 1].ovr));
    });
    starterBar.set(t.index, bar);
  }
  const nil = d.offseason?.nil;
  // What each school would offer him (nil.ts offerRates), against what he's paid.
  const nilRates = hasNil(d) && nil ? offerRates(nil.budget, payRates(d.players, nil.budget, nil.market)) : undefined;
  return { role, touches, typical, nextStarters, starterBar, ...(nilRates ? { nilRates } : {}) };
}

/** His playing time last season, 0-1 (1 = at least half of a typical starter's touches at his position). */
export function playingTime(ctx: PortalContext, p: DPlayer, share = DEFAULT_RULES.playingTimeShare): number {
  const typ = ctx.typical.get(roleOfPos(p.pos));
  const n = ctx.touches.get(p.id) ?? 0;
  return typ ? clamp(n / (share * typ), 0, 1) : 0;
}

/** Whether he'd start at a team (beats its weakest projected starter at his position). */
export const wouldStart = (ctx: PortalContext, p: DPlayer, team: number) => p.ovr > (ctx.starterBar.get(team)?.get(p.pos) ?? 0);

/** The players who enter the portal this offseason (decided once, at the start: Players Leaving lists them). */
export function chooseTransfers(d: Dynasty, seed: number): number[] {
  const r = rng((seed ^ 0x51ed27) >>> 0);
  const ctx = portalContext(d);
  return d.players.filter((p) => p.status === 'active' && p.team !== null && r() < transferChance(d, p, ctx)).map((p) => p.id);
}

/**
 * Bench players who have waited two seasons may enter the portal (transferChance); teams that need the position take them, the best players first.
 * Players nobody takes leave the dynasty (they transfer down).
 */
export function runPortal(d: Dynasty): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'portal') throw new Error('The transfer portal comes after the season ends.');
  const r = stepRand(st, 2);
  let players = d.players.slice();
  const ctx = portalContext(d);

  // Who enters: decided with the departures (st.portal).
  const entries = (hasTransfers(d) ? st.portal ?? chooseTransfers(d, st.seed) : []).map((id) => players[id - 1]).filter((p) => p.status === 'active' && p.team !== null);
  entries.sort((a, b) => b.ovr - a.ovr || a.id - b.id);

  // Where they go: only where they'd start (user, 2026-11-12: "find a starting job elsewhere, if
  // available"), the better programs first in line; nobody would start him: he stays.
  const pres = new Map(d.teams.map((t) => [t.index, prestige(d, t.index)]));
  const took = new Map<number, number>();
  const events: OffseasonEvent[] = [];
  const moved = new Map<number, number>();
  for (const p of entries) {
    const from = p.team!;
    // A player whose coach left follows him if his new school would start him (it gets first pick; 2026 only).
    const follow = transferFactor(d, from).followTo;
    const fits = d.teams
      .map((t) => t.index)
      .filter((t) => t !== from && (took.get(t) ?? 0) < rulesOf(d).transfersPerTeam && wouldStart(ctx, p, t))
      .map((t) => ({ t, w: t === follow ? 1e6 : (0.5 + pres.get(t)!) * between(r, 0.5, 1.5) }))
      .sort((a, b) => b.w - a.w);
    if (!fits.length) continue;
    const to = fits[0].t;
    moved.set(p.id, to);
    took.set(to, (took.get(to) ?? 0) + 1);
    // The job is his now: the next transfer at that position has to beat him.
    const bar = ctx.starterBar.get(to)!;
    bar.set(p.pos, Math.max(bar.get(p.pos) ?? 0, p.ovr));
    events.push({ kind: 'transfer', player: p.id, from, to, ovr: p.ovr });
  }
  players = players.map((p) => {
    if (!moved.has(p.id)) return p;
    const to = moved.get(p.id)!;
    return { ...p, team: to, transfers: [...(p.transfers ?? []), { year: st.year, from: p.team!, to }] };
  });
  return { ...d, players, offseason: { ...st, step: 'signing', events: [...st.events, ...events] } };
}

// ---- 3. signing day (random classes)

export interface RecruitTemplates {
  /** The league's players of each position (their ratings), lowest OVR first. */
  byPos: Record<string, { ratings: Ratings; ovr: number; heightIn: number; weight: number; gained: number; arch: string }[]>;
  /** Names of the starting (CFB 27) players, short enough for the game, weighted by how often and for whom they occur. */
  firstNames: NamePool;
  lastNames: NamePool;
  /** Every dynasty player's full name, never given to a new player. */
  realNames: Set<string>;
  towns: { hometown: string; state: string }[];
}

/**
 * What new players are made from, all from the dynasty itself: the league's players of each position now
 * (their ratings, size), and the starting players' names and hometowns.
 */
export function recruitTemplates(d: Dynasty): RecruitTemplates {
  const byPos: RecruitTemplates['byPos'] = {};
  const first = new Map<string, number>(), last = new Map<string, number>(), real = new Set<string>();
  const towns: RecruitTemplates['towns'] = [];
  for (const p of d.players) {
    real.add(`${p.first} ${p.last}`);
    if (p.srcId === undefined) continue; // names and towns from the starting players only
    if (p.first && p.last) { // a 1994 player the ROM has no name for has none
      first.set(p.first, (first.get(p.first) ?? 0) + 1);
      last.set(p.last, (last.get(p.last) ?? 0) + 1);
    }
    if (p.hometown && p.state && p.state !== 'Non-US') towns.push({ hometown: p.hometown, state: p.state });
  }
  const stats = archStats(d);
  for (const p of active(d)) (byPos[p.pos] ??= []).push({ ratings: p.ratings, ovr: p.ovr, heightIn: p.heightIn, weight: p.weight, gained: p.weight - (p.weight0 ?? p.weight), arch: archetypeOf(p, stats) });
  for (const list of Object.values(byPos)) list.sort((a, b) => a.ovr - b.ovr);
  return { byPos, firstNames: namePool(first, firstOdds, MAX_FIRST), lastNames: namePool(last, lastOdds, MAX_LAST), realNames: real, towns };
}

/**
 * Where in the league's players of a position a recruit of each star rating is modeled on (OVR percentile), before
 * the freshman gap. With the real star mix (POOL_STARS; user, 2026-11-22) the bands sit so that a class brings in
 * as much talent as the earlier mix did (more 3-stars, each a little better), or the league would get weaker.
 */
const STAR_BAND: Record<number, [number, number]> = { 5: [0.99, 1], 4: [0.9, 0.99], 3: [0.4, 0.9], 2: [0.12, 0.4], 1: [0, 0.12], 0: [0, 0.08] };
/**
 * The high-school pool's star mix (full recruiting), as in real classes: about 1% five-stars, 10-11% four-stars
 * (247Sports composites: ~35 five-stars and ~350-400 four-stars a year among about 3,000 FBS signees).
 */
export const POOL_STARS = [0.08, 0.27, 0.53, 0.11, 0.011]; // 1★ … 5★
/**
 * A diamond in the rough (user, 2026-11-12: "a few rare ones would be cool"): a walk-on with the potential
 * of a top recruit. He starts as weak as any walk-on and grows fast (development is a share of his room).
 */
export const DIAMOND_CHANCE = DEFAULT_RULES.diamondChance;
export const DIAMOND_POT: [number, number] = [DEFAULT_RULES.diamondPotMin, DEFAULT_RULES.diamondPotMax];

/** Stars for one high-school prospect in the full-recruiting pool (POOL_STARS). */
export function drawPoolStars(r: Rand): number {
  let x = r() * POOL_STARS.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 5; i++) if ((x -= POOL_STARS[i]) <= 0) return i + 1;
  return 3;
}

/** Stars for one recruit of a program with this prestige (0-1). */
export function drawStars(r: Rand, pres: number): number {
  // Blue chips mostly at the top programs (a 6-star program: ~45% four-stars, ~13% five-stars; a 2-star one ~3%).
  const w = [0.1 * (1 - pres), 0.4 * (1 - pres) + 0.03, 0.45, 0.01 + 0.55 * pres * pres, 0.15 * pres ** 3]; // 1★ … 5★
  let x = r() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 5; i++) if ((x -= w[i]) <= 0) return i + 1;
  return 3;
}

/**
 * One new player: modeled on a league player of the position at the star rating's place, younger (the
 * freshman gap, less for Speed), every rating a little different; a new name and hometown.
 */
export function makeRecruit(d: Dynasty, tpl: RecruitTemplates, r: Rand, id: number, team: number, pos: string, stars: number, year: number, want?: string): DPlayer {
  const own = (tpl.byPos[pos]?.length ?? 0) >= 5;
  const pool = own ? tpl.byPos[pos] : tpl.byPos[pos === 'FB' ? 'TE' : 'WR'];
  const [lo, hi] = STAR_BAND[stars];
  let t = pool[Math.min(pool.length - 1, Math.floor(between(r, lo, hi) * pool.length))];
  // An archetype asked for (a class's minimums, scouting.ts): the model is a player of that archetype in the star
  // band, or the one nearest to it.
  if (want && own) {
    const mid = ((lo + hi) / 2) * pool.length;
    const of = pool.map((x, i) => ({ x, i })).filter((e) => e.x.arch === want);
    const inBand = of.filter((e) => e.i >= lo * pool.length && e.i < Math.max(hi * pool.length, lo * pool.length + 1));
    const pickFrom = inBand.length ? inBand : of.sort((a, b) => Math.abs(a.i - mid) - Math.abs(b.i - mid)).slice(0, 3);
    if (pickFrom.length) t = pickFrom[Math.floor(r() * pickFrom.length)].x;
  }
  const role = roleOfPos(pos);
  const f = (ratingScaleIsV8() ? OVR_FORMULAS_V8 : OVR_FORMULAS)[role];
  const R = rulesOf(d);
  const gap = between(r, R.freshmanGapMin, R.freshmanGapMax) / (f?.scale ?? 0.5);
  // He arrives at the weight his model arrived at (without the pounds put on since), so the league
  // doesn't get heavier every year.
  const ratings: Ratings = {};
  for (const [a, v] of Object.entries(t.ratings) as [keyof Ratings, number][]) {
    if (a === 'Weight') { ratings.Weight = clamp(Math.round(v - t.gained + 8 * gauss(r)), 140, 380); continue; }
    const counts = !!f?.weights[a];
    const drop = counts ? gap * (a === 'Speed' ? 0.4 : 1) * between(r, 0.6, 1.4) : 0;
    // On a v8 dynasty the drop and the spread are in shown points (toScale); fine ratings: every point plays.
    ratings[a] = ratingScaleIsV8()
      ? fromScale(clamp(toScale(v, a as Attr, role) - drop + 3 * gauss(r), 0, 99), a as Attr, role)
      : clamp(Math.round((v - drop + 3 * gauss(r)) * 10) / 10, 0, 100);
  }
  const ovr = ovrOf({ pos, ratings });
  const pot = stars === 0 && r() < R.diamondChance ? Math.round(between(r, R.diamondPotMin, R.diamondPotMax)) : drawPotential(r);
  const town = pick(r, tpl.towns);
  // White or Black by the position's share; names that fit, never a real player's full name.
  const black = r() < blackShare(pos);
  let first = '', last = '';
  for (let k = 0; k < 20 && (!first || tpl.realNames.has(`${first} ${last}`)); k++) {
    first = pickName(tpl.firstNames, black, r);
    last = pickName(tpl.lastNames, black, r);
  }
  const w0 = clamp(Math.round(t.weight - t.gained + 6 * gauss(r)), 150, 380);
  return {
    id, first, last, pos, team, cls: 'FR', jersey: NO_NUMBER,
    heightIn: clamp(Math.round(t.heightIn + gauss(r)), 64, 82), weight: w0, weight0: w0,
    hometown: town.hometown, state: town.state, ovr, ratings, skin: skinFor(black, r), status: 'active', lookV: 2,
    pot, potScale: POT_SCALE, recruit: { stars, year }, ...(own && t.arch ? { arch: t.arch } : {}),
  };
}

/** Class points for rankings: 5★ 100, 4★ 60, 3★ 30, 2★ 12, 1★ 4. */
export const STAR_POINTS = [0, 4, 12, 30, 60, 100];

/**
 * Every team signs a class: as many as it has open spots up to 64 (at most 25), position by
 * position where the need is biggest, stars by the program's prestige.
 */
export function runSigningDay(d: Dynasty, tpl: RecruitTemplates): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'signing') throw new Error('Signing day comes after the transfer portal.');
  const r = stepRand(st, 3);
  const players = d.players.slice();
  let nextId = players.reduce((a, p) => Math.max(a, p.id), 0) + 1;
  const events: OffseasonEvent[] = [];
  const classes: { team: number; points: number; signed: number }[] = [];
  for (const t of d.teams) {
    // A good recruiter lifts the class a little (coachEffects.ts).
    const pres = clamp(prestige(d, t.index) + recruitingLift(headCoach(d, t.index)), 0, 1);
    const counts = countBy(players, t.index);
    const roster = Object.values(counts).reduce((a, b) => a + b, 0);
    const n = clamp(ROSTER_LIMIT - roster, 0, rulesOf(d).classMax);
    let points = 0;
    for (let k = 0; k < n; k++) {
      // The biggest need (ties at random).
      const pos = POSITIONS.map((p) => ({ p, g: need(counts, p) + r() * 0.9 })).sort((a, b) => b.g - a.g)[0].p;
      const stars = drawStars(r, pres);
      const rec = makeRecruit(d, tpl, r, nextId++, t.index, pos, stars, st.year + 1);
      players.push(rec);
      counts[pos] = (counts[pos] ?? 0) + 1;
      points += STAR_POINTS[stars];
      events.push({ kind: 'signed', player: rec.id, team: t.index, stars, ovr: rec.ovr });
    }
    if (n > 0) classes.push({ team: t.index, points, signed: n });
  }
  classes.sort((a, b) => b.points - a.points || a.team - b.team);
  classes.forEach((c, i) => events.push({ kind: 'class', team: c.team, rank: i + 1, signed: c.signed, points: c.points }));
  const filled = fillMinimums(d, players, tpl, r, st.year + 1, events);
  const next: Dynasty = { ...d, players: filled, offseason: { ...st, step: 'cuts', events: [...st.events, ...events] } };
  const suggestedCuts: Record<number, number[]> = {};
  for (const t of d.userTeams) suggestedCuts[t] = suggestCuts(next, t);
  return { ...next, offseason: { ...next.offseason!, suggestedCuts } };
}

// ---- 4. cuts and walk-ons

/**
 * Walk-ons for every position a team has fewer players at than it has slots for (so every slot in
 * the game has a player of its position). Run at the end of signing day, before the cuts.
 */
export function fillMinimums(d: Dynasty, players: DPlayer[], tpl: RecruitTemplates, r: Rand, year: number, events: OffseasonEvent[]): DPlayer[] {
  let out = players;
  let nextId = out.reduce((a, p) => Math.max(a, p.id), 0) + 1;
  for (const t of d.teams) {
    const counts = countBy(out, t.index);
    for (const pos of POSITIONS) {
      for (let k = counts[pos] ?? 0; k < POS_MIN[pos]; k++) {
        const w = makeRecruit({ ...d, players: out }, tpl, r, nextId++, t.index, pos, 0, year);
        out = [...out, w];
        events.push({ kind: 'walkon', player: w.id, team: t.index, ovr: w.ovr });
      }
    }
    // Then each group up to its minimum, at the group's position with the fewest players for its slots.
    for (const g of groupMins(rulesOf(d))) {
      const c = countBy(out, t.index);
      for (let k = g.positions.reduce((a, pos) => a + (c[pos] ?? 0), 0); k < g.min; k++) {
        const pos = g.positions.slice().sort((a, b) => (c[a] ?? 0) / POS_MIN[a] - (c[b] ?? 0) / POS_MIN[b])[0];
        const w = makeRecruit({ ...d, players: out }, tpl, r, nextId++, t.index, pos, 0, year);
        out = [...out, w];
        c[pos] = (c[pos] ?? 0) + 1;
        events.push({ kind: 'walkon', player: w.id, team: t.index, ovr: w.ovr });
      }
    }
  }
  return out;
}

/**
 * What a backup is worth to his team when it has to cut (user, 2026-11-12: "I'd rather not cut a 75 OVR FR
 * when i have a 76 OVR senior that i could cut"). Backups aren't in the game, so only the seasons he could
 * start count: his expected OVR next season and the one after (development by class and potential). A SR
 * or SR+ has no season left after this one: lowest of all, the better ones last.
 */
export function keepValue(p: DPlayer, R: OffseasonRules = DEFAULT_RULES, redshirts = false): number {
  const i = CLASSES.indexOf(p.cls);
  // Seasons after this one: FR 3, SO 2, JR 1, SR 0, SR+ -1; in a 1994 dynasty one more for a backup who hasn't
  // redshirted (redshirts.ts: the coming season on the backups would be his redshirt year).
  const left = 3 - i + (redshirts && !p.rs ? 1 : 0);
  if (left <= 0) return p.ovr - 100;
  const n1 = p.ovr + expectedGain(R, p);
  if (left === 1) return n1;
  const n2 = n1 + expectedGain(R, { cls: CLASSES[i + 1], ovr: n1, pot: p.pot });
  return (n1 + n2) / 2;
}

/** Players under a team's minimums if these were cut (messages; empty when fine). */
function minimumProblems(roster: DPlayer[], cut: Set<number>, R: OffseasonRules): string[] {
  const c: Record<string, number> = {};
  for (const p of roster) if (!cut.has(p.id)) c[p.pos] = (c[p.pos] ?? 0) + 1;
  const out: string[] = [];
  const short = new Set<string>();
  for (const g of groupMins(R)) if (g.positions.reduce((a, pos) => a + (c[pos] ?? 0), 0) < g.min) { out.push(`Keep at least ${g.min} ${g.name}.`); g.positions.forEach((pos) => short.add(pos)); }
  // A position below its Active Roster spots (said once: not again when its group is short already).
  for (const pos of POSITIONS) if ((c[pos] ?? 0) < POS_MIN[pos] && !short.has(pos)) out.push(`Keep ${POS_MIN[pos] === 1 ? `a ${pos}` : `${POS_MIN[pos]} ${pos}s`} for the Active Roster.`);
  return out;
}

/** The order a team would cut in: backups by value (lowest first), then the Active Roster by OVR. */
export function cutOrder(roster: DPlayer[], R: OffseasonRules = DEFAULT_RULES, redshirts = false): { order: DPlayer[]; active: Set<number> } {
  const active = new Set(teamDepth(roster).slots.filter((x): x is number => x !== null));
  const order = [
    ...roster.filter((p) => !active.has(p.id)).sort((a, b) => keepValue(a, R, redshirts) - keepValue(b, R, redshirts) || a.ovr - b.ovr || b.id - a.id),
    ...roster.filter((p) => active.has(p.id)).sort((a, b) => a.ovr - b.ovr || b.id - a.id),
  ];
  return { order, active };
}

/**
 * The players a team should cut to get to the roster limit: next season's Active Roster (the depth chart
 * the season would start with) stays; backups go lowest value first, across all positions; never below
 * the minimums (POS_MIN, GROUP_MIN).
 */
export function suggestCuts(d: Dynasty, team: number): number[] {
  const roster = active(d).filter((p) => p.team === team);
  const extra = roster.length - ROSTER_LIMIT;
  if (extra <= 0) return [];
  const cut = new Set<number>();
  const R = rulesOf(d);
  for (const p of cutOrder(roster, R, hasRedshirts(d)).order) {
    if (cut.size >= extra) break;
    cut.add(p.id);
    if (minimumProblems(roster, cut, R).length) cut.delete(p.id);
  }
  return [...cut];
}

/** Why a set of cuts can't be used for a team (empty when it can). */
export function cutProblems(d: Dynasty, team: number, cuts: number[]): string[] {
  const roster = active(d).filter((p) => p.team === team);
  const ids = new Set(roster.map((p) => p.id));
  const out: string[] = [];
  if (cuts.some((c) => !ids.has(c))) out.push('Some of the players aren\'t on the team.');
  const left = roster.length - new Set(cuts).size;
  if (left > ROSTER_LIMIT) out.push(`${left} players are still too many: cut ${left - ROSTER_LIMIT} more (the limit is ${ROSTER_LIMIT}).`);
  out.push(...minimumProblems(roster, new Set(cuts), rulesOf(d)));
  return out;
}

/**
 * Cuts every team to the roster limit (user teams: their own list, or the suggestion), then adds
 * walk-ons where a position is below its minimum. Cut players leave the dynasty.
 */
/**
 * The offseason's training: every returning player still on a team (transfers at their new one) closes a
 * share of the gap to his potential, by the class he left, +1 for last season's Active Roster, shaped by
 * his team's training focus. Runs with the cuts, just before the next season's depth charts.
 */
export function trainPlayers(d: Dynasty, players: DPlayer[], st: OffseasonState): { players: DPlayer[]; growth: OffseasonState['growth'] } {
  const R = rulesOf(d);
  const r = stepRand(st, 6);
  const growth: OffseasonState['growth'] = [];
  const out = migratePotential(players);
  // Last season's stats, ranked across the league at his position (progression.ts).
  const perf = performanceGains(d, R);
  for (const t of st.train ?? []) {
    const p = out[t.player - 1];
    if (!p || p.id !== t.player || p.status !== 'active' || p.team === null) continue;
    // An average player's gain for his class, the year's luck and playing time; × his head coach (coachEffects.ts),
    // his potential (40-99, 70 average) and the slowdown near the top (user, 2026-11-30).
    const gain0 = baseGainOf(R, t.leaving) * (t.redshirt ? R.redshirtGain : 1) * between(r, R.growthMin, R.growthMax) + (t.starter ? R.starterBonus : 0) + gauss(r);
    const gain = gain0 > 0 ? gain0 * (1 + developmentBoost(headCoach(d, p.team), p.pos)) * potMultiplier(R, p.pot) * topSlow(R, p.ovr) : gain0;
    const tr = trainingOf(d, R, p.team);
    let q = develop(p, gain, r, R, tr);
    const pts = perf.get(p.id);
    if (pts) q = perfBonus(p, q, pts, potMultiplier(R, p.pot), R, tr);
    q = { ...q, trained: (p.trained ?? 0) + 1 };
    growth.push({ player: q.id, from: p.ovr, to: q.ovr });
    out[t.player - 1] = q;
  }
  return { players: out, growth };
}

/** His performance points (rating → points, × mult) on his ratings: shown points on a v8 dynasty, never past what
    the rating's yearly cap allows over the offseason (p before, q after the year's growth), at most 99. */
function perfBonus(p: DPlayer, q: DPlayer, pts: Record<string, number>, mult: number, R: OffseasonRules, t: Training): DPlayer {
  const role = roleOfPos(p.pos);
  const v8 = ratingScaleIsV8();
  const ratings: Ratings = { ...q.ratings };
  let moved = false;
  for (const [a, x] of Object.entries(pts)) {
    const k = a as keyof Ratings;
    if (q.ratings[k] === undefined || !(x > 0)) continue;
    const was = v8 ? toScale(p.ratings[k] ?? 0, a as Attr, role) : p.ratings[k] ?? 0;
    const now = v8 ? toScale(q.ratings[k] ?? 0, a as Attr, role) : q.ratings[k] ?? 0;
    const to = Math.min(now + x * mult, was + capOf(R, a, t), v8 ? 99 : 100);
    if (to <= now) continue;
    ratings[k] = v8 ? fromScale(to, a as Attr, role) : Math.round(to * 10) / 10;
    moved = true;
  }
  if (!moved) return q;
  const out = { ...q, ratings };
  return { ...out, ovr: ovrOf(out) };
}

export function applyCuts(d: Dynasty, userCuts: Record<number, number[]> = {}, tpl?: RecruitTemplates): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'cuts') throw new Error('Cuts come after signing day.');
  for (const [t, c] of Object.entries(userCuts)) {
    const p = cutProblems(d, Number(t), c);
    if (p.length) throw new Error(`${d.teams[Number(t)].school}: ${p.join(' ')}`);
  }
  const r = stepRand(st, 4);
  const cut = new Set<number>();
  for (const t of d.teams) {
    const list = d.userTeams.includes(t.index) ? (userCuts[t.index] ?? st.suggestedCuts?.[t.index] ?? suggestCuts(d, t.index)) : suggestCuts(d, t.index);
    list.forEach((id) => cut.add(id));
  }
  const events: OffseasonEvent[] = [];
  let players = d.players.map((p) => {
    if (!cut.has(p.id)) return p;
    events.push({ kind: 'cut', player: p.id, team: p.team!, ovr: p.ovr });
    return { ...p, status: 'cut' as const, team: null, leftYear: st.year };
  });
  // Walk-ons up to the roster size, where the need is biggest.
  if (tpl) {
    let nextId = players.reduce((a, p) => Math.max(a, p.id), 0) + 1;
    for (const t of d.teams) {
      for (let k = Object.values(countBy(players, t.index)).reduce((a, b) => a + b, 0); k < ROSTER_MIN; k++) {
        const c = countBy(players, t.index);
        const pos = POSITIONS.map((p) => ({ p, g: need(c, p) + r() * 0.9 })).sort((a, b) => b.g - a.g)[0].p;
        const w = makeRecruit({ ...d, players }, tpl, r, nextId++, t.index, pos, 0, st.year + 1);
        players = [...players, w];
        events.push({ kind: 'walkon', player: w.id, team: t.index, ovr: w.ovr });
      }
    }
  }
  // The offseason's training, then the season's depth charts come next.
  const trained = trainPlayers(d, players, st);
  return { ...d, players: trained.players, offseason: { ...st, step: 'ready', events: [...st.events, ...events], growth: [...st.growth, ...trained.growth] } };
}

// ---- 5. depth chart and the next season

/** Ends the offseason: jersey numbers (numbers.ts), the depth chart, and the next season (same conferences). */
export function finishOffseason(d: Dynasty): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'ready') throw new Error('Finish the cuts first.');
  const r = stepRand(st, 5);
  const players = assignNumbers(d.players, st.year, d.userTeams, r).players;
  const withNumbers = { ...d, players };
  const prev = lastSeason(d);
  const confWeeks = prev.confWeeks ?? RELEASE_CONF_WEEKS;
  const season: DSeason = {
    index: prev.index + 1,
    year: prev.year + 1,
    conf: prev.conf.slice(),
    confNames: prev.confNames.slice(),
    confWeeks,
    ...(prev.titleGames ? { titleGames: prev.titleGames.slice() } : {}),
    ...(prev.secEast !== undefined ? { secEast: prev.secEast && prev.secEast.slice() } : {}),
    ...(prev.bowls ? { bowls: nextBowls(prev.bowls) } : {}),
    // The next season's schedule (user, 2026-11-12: "Generate each year, and then the user can edit").
    schedule: makeSchedule({
      schools: d.teams.map((t) => t.school),
      conf: prev.conf,
      confWeeks,
      last: lastGames(d, prev),
      seed: Math.floor(r() * 0x7fffffff),
      weeks: editionOf(d).regWeeks,
      edition: editionOf(d).id,
      rivalries: rivalriesOf(d),
      divisions: seasonDivisions(d, prev),
      strength: st.prestige ?? seasonPrestige(d, prev),
      confNames: prev.confNames,
    }),
    ...depthChart(withNumbers),
    prestige: st.prestige ?? seasonPrestige(d, prev),
    ...(st.nil ? { nil: { budget: st.nil.budget, boost: st.nil.boost, market: st.nil.market, ...(st.nil.donor ? { donor: st.nil.donor } : {}) } } : {}),
    // Each team's head coach this season (coaches.ts); the coaching carousel will change them before this point.
    ...(d.coaches ? { coach: d.teams.map((t) => d.coaches!.find((c) => c.team === t.index)?.id ?? null) } : {}),
    imports: [],
    events: st.events,
  };
  return { ...withNumbers, players: recordYear(players, season.year), seasons: [...d.seasons, season], offseason: undefined };
}

/** A signing class ranking (from the events of the offseason in progress or a season's offseason). */
export function classRankings(events: OffseasonEvent[]) {
  return events.filter((e): e is Extract<OffseasonEvent, { kind: 'class' }> => e.kind === 'class').sort((a, b) => a.rank - b.rank);
}

// ---- the season's rosters in the ROM

/**
 * A copy of the user's ROM with a season's 32 per team (jersey numbers and game ratings, on each
 * slot's record) and team OVRs in the dynasty area, which Season mode reads, with the ID block
 * New Season stamps into the save; Exhibition keeps the ROM's own rosters. The season's conferences go into
 * the ROM itself where they differ from its own (conferences.ts). Checksums fixed.
 */
/**
 * The first season's ROM with the dynasty's uniforms (user, 2026-11-18: uniforms editable mid-season): the first season
 * is played on the user's own ROM, so this is that ROM with only the uniform table changed. A save keeps no uniform,
 * so the season goes on with it.
 */
export function uniformRom(d: Dynasty, rom: Uint8Array): Uint8Array {
  const out = openRosterRom(rom);
  if (editionOfRom(out.data)?.id !== editionOf(d).id) throw new Error(`This dynasty is played in the ${editionOf(d).name}: use that ROM.`);
  applyKits(out.data, d);
  fixChecksums(out.data, out.game);
  return out.data;
}

/** A season ROM's file name: the base ROM's name, then the dynasty, the year and the season's ID (user, 2026-11-18:
 *  "…-my_dynasty-fxh834"; 2026-11-23: "Bill Walsh College Football 95 (USA) [Elevated 2026 Season v2.2.0-rc.3]
 *  ndsu_dynasty-2026-eqqavz.zip"). A season downloaded before keeps the name it had (romFile fixed with romId). */
export const seasonRomName = (d: Dynasty, season: DSeason) => {
  const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'dynasty';
  const base = season.romId ? season.romFile : d.romFile;
  return `${base ? `${base} ` : ''}${slug}-${season.year}-${season.romId ?? 'xxxxxx'}.md`;
};
/** A ROM file's name without its folder and extension ("… [Elevated 2026 Season v2.2.0-rc.3]"). */
export const romStem = (fileName: string) => fileName.split(/[\\/]/).pop()!.replace(/\.(zip|md|bin|gen|smd)$/i, '').replace(/ \(\d+\)$/, '').trim();
/** A new file name ID: six lowercase letters and digits. */
export const newRomId = (rand: () => number = Math.random) => Array.from({ length: 6 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(rand() * 31)]).join('');

/**
 * The dynasty's ROM with the season's teams in their slots (programs.ts, H-080): a custom team written by the Team
 * Designer, a game team that came back in another team's place moved there from its own slot. Unchanged when the
 * season has every game team in its own slot.
 */
export function withSeasonTeams(d: Dynasty, season: DSeason | null, rom: Uint8Array): Uint8Array {
  let out = rom;
  for (let slot = 0; slot < d.teams.length; slot++) {
    // null: the teams in the game now (d.teams)
    const t = season ? teamOf(d, idIn(season, slot)) : d.teams[slot];
    if (t.custom) out = writeTeam(out, slot, { ...t.custom, ovr: undefined });
    else if ((t.romSlot ?? slot) !== slot) out = moveTeam(out, slot, rom, t.romSlot!);
  }
  return out;
}

export function seasonRom(d: Dynasty, season: DSeason, rom: Uint8Array, now = Date.now()): Uint8Array {
  const out = openRosterRom(withSeasonTeams(d, season, rom));
  const problem = out.wide ? dynastyAreaProblem(out.data) : `This isn't ${DYNASTY_EDITION}.`;
  if (problem) throw new Error(problem);
  if (editionOfRom(out.data)?.id !== editionOf(d).id) throw new Error(`This dynasty is played in the ${editionOf(d).name}: use that ROM.`);
  // H-033: a ROM whose manifest has a required entry this app doesn't know is newer than the app.
  const newer = newerRomMessage(readManifest(rom));
  if (newer) throw new Error(newer);
  // H-078: v2.2.0-rc.18 to rc.22 can't start a season with a dynasty schedule.
  const faulty = seasonBaseProblem(readManifest(rom));
  if (faulty) throw new Error(faulty);
  const records: Uint8Array[] = [];
  const ovr: { off: number; def: number }[] = [];
  const nudges = simNudges(d, season.coach);
  const names: (DynastyName | null)[][] = [];
  // Redshirt classes (H-072): only where the ROM's names code prints them (NAM1 version 2, v2.2.0-rc.16 on).
  const nam1 = entryOf(readManifest(rom), 'NAM1')?.version ?? 1;
  const redshirtClasses = hasRedshirts(d);
  const fine = new Uint8Array(fineSetBytes(d.teams.length)); // every slot's fine-ratings offsets (fine.ts)
  for (let t = 0; t < d.teams.length; t++) {
    const rec = new Uint8Array(128);
    const teamNames: (DynastyName | null)[] = new Array(32).fill(null);
    for (const def of teamLayout(out, t)) {
      const p = readPlayer(out, t, def.slot);
      const id = season.slots[t][def.slot];
      const b = season.bw?.[t]?.[def.slot];
      if (id && b) {
        putFineOffsets(fine, t, def.slot, b);
        const pl = d.players[id - 1];
        teamNames[def.slot] = { cls: redshirtClasses ? classByte(pl, nam1) : CLASSES.indexOf(pl.cls), first: pl.first, last: pl.last };
        p.numberByte = jerseyByte(pl.jersey);
        for (const attr of GROUP_ATTRS[def.group]) {
          const i = b.attrs.indexOf(attr);
          if (i >= 0) setRating(p, def, attr, b.steps[i]);
        }
      }
      const r = p.ratings.map((x) => Math.max(0, Math.min(15, x | 0)));
      rec.set([p.numberByte & 255, (r[0] << 4) | r[1], (r[2] << 4) | r[3], (r[4] << 4) | r[5]], 4 * def.slot);
    }
    records.push(rec);
    names.push(teamNames);
    const base = season.teamOvr?.[t] ?? readRating(out.data, t);
    const nudge = nudges[t] ?? { off: 0, def: 0 };
    ovr.push(nudge.off || nudge.def ? { ...base, off: Math.max(0, Math.min(99, base.off + nudge.off)), def: Math.max(0, Math.min(99, base.def + nudge.def)) } : base);
  }
  writeDynastyArea(out.data, {
    stamp: { dynasty: dynastyRomId(d.id), season: season.index + 1, rosterVersion: season.rosterVersion ?? 1, time: Math.floor(now / 1000) },
    records,
    ovr,
    names,
    fine,
    schedule: season.schedule ? scheduleSet(season.schedule) : undefined,
    impact: season.index > 0 || d.seasonOneRom ? impactTable(d, season) : undefined, // a first season on the user's ROM: the ROM's own pick
    poll: (() => { const p = preseasonPoll(d, season); return p && !p[0]?.real ? pollSet(p) : undefined; })(), // the first season: the ROM's own
  });
  applyKits(out.data, d);
  writeConferences(out.data, d, season);
  writeSeasonBowls(out.data, d, season);
  writeDynastySim(out.data, d);
  writeDynastyStats(out.data, d);
  // The season's Walsh Reports (walshStore.ts), every team, from the second season on.
  const reports = seasonReports(d, season);
  if (reports) writeReports(out.data, new Map(reports.map((x, t) => [t, x.report])));
  else {
    // The first season keeps the ROM's reports (a game team in another team's place brings its own: moveTeam),
    // but a custom team gets one (H-080).
    for (let t = 0; t < d.teams.length; t++) if (d.teams[t].custom && newInSlot(d, season, t) && hasReport(out.data, t)) writeOneReport(out.data, t, d.teams[t].custom!.walsh ?? newTeamWalsh(d, season, t));
  }
  fixChecksums(out.data, out.game);
  return out.data;
}
