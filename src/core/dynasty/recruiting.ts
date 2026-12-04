// Full recruiting for the offseason (the later replacement of the random signing classes): five
// weeks in which every team spends recruiting points on prospects, high-school recruits and players
// in the transfer portal alike; prospects commit when one team's interest is high enough and clearly
// ahead; signing day settles the rest.
//
//   portalEntries    who leaves his team for the portal (bench players after two seasons; see
//                    transferChance); they become prospects
//   startRecruiting  the high-school pool (sized to the open spots, positions by the country's needs),
//                    each prospect's priorities (playing time, prestige, close to home)
//   runRecruitingWeek  CPU teams pick targets and offers; the user teams' plans; interest, commitments,
//                    flips
//   signingDay       uncommitted prospects pick among the teams that offered; then cuts as before
//
// Interest gained in a week = points × (the pitch's reaction) × (0.5 + fit) × (1.2 with an offer, 0.6 without) × reach (a
// prospect above the school's prestige level is harder to reach), where fit =
// his priorities · (playing time he'd get, prestige, closeness to home). He commits when the leader
// reaches the threshold for his stars, leads the second by 25% and has offered with a spot open; the
// best prospects don't decide before week 3 (4★) or 4 (5★).

import { academicsOfTeam } from './programIds';
import { CLASSES, rng, type DPlayer, type Dynasty, type OffseasonEvent } from './model';
import { rulesOf, type OffseasonRules } from './rules';
import { expectedGain } from './progression';
import { conferencePitch } from './confPrestige';
import { ARCHETYPES, ARCH_GROUP, attrsOfPos, drawSurprise, estimatedOvr, estOvrOf, listedStars, type Surprise } from './scouting';
import { FCS_STARS, fcsSeasons, fcsSchools, pickFcs } from './fcs';
import { hasNil, type Market, marketValue, money, offerRates, moneyFactor, nilPitch, payRates, payroll, prospectValue, NIL } from './nil';
import { academicsOf } from './academics';
import { seasonView } from './derive';
import { transferFactor } from './coachEffects';
import { headCoach, recruitingDiscount } from './coachEffects';
import { GROUP_SIDES, POSITIONS, POS_TARGET, RECRUIT_TARGET, ROSTER_LIMIT, recruitPos, recruitStarters, STAR_POINTS, chooseTransfers, develop, drawPoolStars, fillMinimums, makeRecruit, prestige, prestigeStars, suggestCuts, type RecruitTemplates } from './offseason';
import { SCHOOL_STATE, closeness, stateCode } from './schoolStates';
import { hasJc, hasTransfers } from './edition';

// The numbers below come from the dynasty's offseason rules (rules.ts): weeks, points, board, scouting,
// thresholds, pitches. Defaults: 5 weeks, 1,000 points a week, 60 a prospect, a board of 35.
/**
 * Scouting (user, 2026-11-12): a user team sees a high-school prospect's stars, position, hometown and
 * size; scouting reveals his OVR (10 points), then all his ratings (20 more; both in one week is fine).
 * The points come out of the week's 1,000 and don't count toward a prospect's 60. What's revealed stays
 * revealed. Portal players have played college ball: everything shows. CPU teams don't scout.
 */
/** Scouting costs by level (0, OVR, all ratings). */
export const scoutCosts = (R: OffseasonRules) => [0, R.scoutOvr, R.scoutRatings];
export type ScoutLevel = 0 | 1 | 2;

export interface Prospect {
  /** Negative for high-school recruits (a player ID only when he signs), the player's ID for portal players. */
  id: number;
  player: DPlayer;
  stars: number;
  /** Team he left, for a portal player. */
  from: number | null;
  /** The FCS school he comes up from (fcs.ts): a portal player who isn't in the dynasty yet (negative ID). */
  fcs?: string;
  /** A junior college transfer (1994 dynasties): recruited and scouted like a high-school prospect, but he arrives as a junior or a sophomore. */
  jc?: true;
  /** How much he cares about playing time, prestige and being close to home (they add up to 1). */
  wants: Wants;
  interest: Record<number, number>;
  offers: number[];
  committed: number | null;
  /** A gem or bust (scouting.ts): how far his estimates are off, set when the pool was made (older pools: drawn from his ID). */
  surprise?: Surprise;
}

export interface TeamPlan {
  /** Points per prospect this week (rules: per prospect and in all). */
  points: Record<number, number>;
  /** Prospects to offer a scholarship (offers stay). */
  offers: number[];
  /** The pitch made to a prospect this week (optional). */
  pitches?: Record<number, PitchKey>;
  /** Offers taken back this week, before the new ones (computer teams; user teams withdraw at once: withdrawOffer). */
  withdraw?: number[];
  /** NIL (nil.ts): the yearly dollars offered with a scholarship (new offers, or a changed amount). */
  nil?: Record<number, number>;
  /** The computer made this plan for a simmed user team: next week it may reweight its points (simBoard). */
  auto?: boolean;
}

/** The six pitches (conference prestige since 2026-11-21: confPrestige.ts). */
export type PitchKey = 'pt' | 'prestige' | 'conference' | 'home' | 'academics' | 'contender' | 'nil';
export const PITCHES: PitchKey[] = ['pt', 'prestige', 'conference', 'home', 'academics', 'contender'];
/** With NIL (nil.ts): the seventh pitch, NIL opportunities. */
export const ALL_PITCHES: PitchKey[] = [...PITCHES, 'nil'];
/** The pitches a dynasty's schools can make. */
export const pitchesOf = (d: Dynasty): PitchKey[] => (hasNil(d) ? ALL_PITCHES : PITCHES);
/** A prospect's reaction to a pitch: his interest and the school strong (good), in between (ok), weak (bad); not his interest (no). */
export type PitchReaction = 'good' | 'ok' | 'bad' | 'no';

export interface RecruitingState {
  week: number;
  prospects: Prospect[];
  /** Open scholarships per team when recruiting started. */
  spots: Record<number, number>;
  /** Each week's commitments and flips, newest last. */
  log: { week: number; prospect: number; team: number; flipFrom?: number }[];
  /** The user teams' plans as they were last used (the page starts from them). */
  plans: Record<number, TeamPlan>;
  /** The board as the user is setting it this week, kept as it changes so leaving the page doesn't lose it
      (user, 2026-11-29); only used while `week` matches. */
  drafts?: { week: number; plans: Record<number, TeamPlan> };
  /** Per user team, how far it has scouted each prospect (1 OVR, 2 all ratings). */
  scouted: Record<number, Record<number, ScoutLevel>>;
  /** Per user team, points spent on scouting this week. */
  scoutSpent: Record<number, number>;
  /** Per user team and prospect, his reactions to the pitches made so far (user, 2026-11-12). */
  reactions?: Record<number, Record<number, Partial<Record<PitchKey, PitchReaction>>>>;
  /**
   * NIL (nil.ts): each team's dollars on its offers (team → prospect → dollars a year), its room when recruiting
   * began (next season's budget less the returning players' pay), its pay rate, next season's budgets and the year.
   */
  nil?: { offers: Record<number, Record<number, number>>; room: Record<number, number>; rate: number[]; offerRate?: number[]; budget: number[]; market: Market };
}

type Rand = () => number;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const seeded = (seed: number, salt: number) => rng((seed ^ Math.imul(salt + 11, 0x85ebca6b)) >>> 0);

/**
 * What a prospect cares about (his pitches), adding up to 1: random, then by stars (user, 2026-11-12: "3
 * star and lower should have more chance of Location pitch. Higher star recruits, Program Prestige").
 */
export interface Wants { pt: number; prestige: number; home: number; academics: number; contender: number; /** Absent on prospects made before 2026-11-21 (counts 0). */ conference?: number; /** NIL opportunities (NIL dynasties only). */ nil?: number }
const exp1 = (r: Rand) => -Math.log(1 - r());
/** His pitches (rules: pitch weights by stars; academics and championship contender from 2026-11-12). */
function wants(R: OffseasonRules, r: Rand, rc: Rand, stars = 3, pt?: number, rn?: Rand): Wants {
  const w = { pt: pt ?? exp1(r), prestige: exp1(r) * R.pitchPrestige[stars], home: exp1(r) * R.pitchHome[stars], academics: exp1(r) * R.pitchAcademics[stars], contender: exp1(r) * R.pitchContender[stars] };
  // From its own random stream (rc), so the prospect pool and the other draws are the same as before it existed.
  const conference = exp1(rc) * R.pitchConference[stars];
  // NIL opportunities (NIL dynasties): a third stream, so the rest is drawn as before.
  const nil = rn ? exp1(rn) * NIL.pitchWeight[stars] : 0;
  const s = w.pt + w.prestige + w.home + w.academics + w.contender + conference + nil || 1;
  return { pt: w.pt / s, prestige: w.prestige / s, home: w.home / s, academics: w.academics / s, contender: w.contender / s, conference: conference / s, ...(rn ? { nil: nil / s } : {}) };
}

/** Stars a portal player counts as (by OVR). */
/** A portal player: from an FBS team in the dynasty (his player ID) or up from an FCS school. */
export const isTransfer = (p: Pick<Prospect, 'id' | 'fcs'>) => p.id > 0 || !!p.fcs;

// A transfer's stars come from his OVR less points for fewer seasons left (user, 2026-11-29: a 75 OVR
// high-school recruit is worth more than a 75 OVR junior transfer): SO 0, JR 2, SR 4, SR+ 6.
const CLASS_OFF: Record<string, number> = { JR: 2, SR: 4, 'SR+': 6 };
/** Junior college transfers: what they were as high-school recruits (1 to 4 stars), and how many arrive as juniors. */
export const JC_STARS = [0.2, 0.45, 0.3, 0.05];
export const JC_JUNIORS = 0.8;
const portalStars = (p: { ovr: number; cls: string }) => {
  const ovr = p.ovr - (CLASS_OFF[p.cls] ?? 0);
  return ovr >= 85 ? 5 : ovr >= 80 ? 4 : ovr >= 74 ? 3 : ovr >= 68 ? 2 : 1;
};

const roster = (d: Dynasty, team: number) => d.players.filter((p) => p.status === 'active' && p.team === team);

// ---- 1. the portal: who leaves

/** Who enters the portal (full recruiting): the players chosen with the departures (transferChance). */
export function portalEntries(d: Dynasty, seed: number): DPlayer[] {
  if (!hasTransfers(d)) return [];
  return (d.offseason?.portal ?? chooseTransfers(d, seed)).map((id) => d.players[id - 1]).filter((p) => p.status === 'active' && p.team !== null);
}

// ---- 2. the pool

/** The high-school pool and the portal players, as prospects with priorities. */
/** Each archetype's least share of a position's high-school prospects in a new pool. */
export const ARCH_MIN = 0.15;

export function startRecruiting(d: Dynasty, tpl: RecruitTemplates, portal: DPlayer[], seed: number, year: number): RecruitingState {
  const R = rulesOf(d);
  const r = seeded(seed, 22);
  const rc = seeded(seed, 23);
  const rn = hasNil(d) ? seeded(seed, 24) : undefined;
  const portalIds = new Set(portal.map((p) => p.id));
  const spots: Record<number, number> = {};
  const need: Record<string, number> = {};
  for (const t of d.teams) {
    const team = roster(d, t.index).filter((p) => !portalIds.has(p.id));
    spots[t.index] = clamp(ROSTER_LIMIT - team.length, 0, R.classMax);
    for (const pos of POSITIONS) need[pos] = (need[pos] ?? 0) + Math.max(0, POS_TARGET[pos] - team.filter((p) => p.pos === pos).length);
  }
  const totalSpots = Object.values(spots).reduce((a, b) => a + b, 0);
  const totalNeed = Object.values(need).reduce((a, b) => a + b, 0) || 1;
  // About 1.4 prospects per open spot; positions in proportion to the country's needs.
  // Players up from FCS schools (fcs.ts; 2026: dynasties with the portal), out of the high-school share.
  const fcsCount = hasTransfers(d) ? Math.round(R.fcsPerTeam * d.teams.length) : 0;
  // Junior college transfers (1994 dynasties), out of the high-school share too.
  const jcCount = hasJc(d) ? Math.round(totalSpots * R.poolPerSpot * R.jcShare) : 0;
  const size = Math.round(totalSpots * R.poolPerSpot) - portal.length - fcsCount - jcCount;
  const prospects: Prospect[] = [];
  let tempId = -1;
  // Positions and stars first, then each position's archetypes: every archetype at least ARCH_MIN of the position's
  // prospects, spread over the star levels (user, 2026-11-29: "a minimum amount of each in each recruiting class
  // pool, and not all the same star rating"); the rest as their models are. Then the gems and busts (scouting.ts):
  // their true ratings as made, only the estimates off; his listed stars follow the estimates.
  const slots: { pos: string; stars: number; want?: string }[] = [];
  for (let k = 0; k < size; k++) {
    let x = r() * totalNeed, pos = POSITIONS[0];
    for (const p of POSITIONS) if ((x -= need[p]) <= 0) { pos = p; break; }
    slots.push({ pos, stars: drawPoolStars(r) });
  }
  for (const pos of POSITIONS) {
    const g = ARCH_GROUP[pos], archs = g ? ARCHETYPES[g].map((a) => a.name) : [];
    const mine = slots.filter((x) => x.pos === pos).sort((a, b) => b.stars - a.stars);
    const per = Math.min(Math.ceil(ARCH_MIN * mine.length), Math.floor(mine.length / Math.max(1, archs.length)));
    // Every archetype gets slots spread through the list by stars: archetype j takes j, j + A, j + 2A …
    for (let j = 0; j < archs.length; j++) for (let n = 0; n < per; n++) { const s = mine[j + n * archs.length]; if (s) s.want = archs[j]; }
  }
  for (const sl of slots) {
    const player = makeRecruit(d, tpl, r, tempId, -1, sl.pos, sl.stars, year, sl.want);
    let surprise = drawSurprise(tempId, sl.stars);
    // A gem or bust only if his estimates can be that far off (a kicker at the bottom of every rating can't look worse).
    if (surprise.kind) {
      const d0 = player.ovr - estimatedOvr({ id: tempId, stars: sl.stars, surprise, player }, attrsOfPos(sl.pos));
      if (surprise.kind === 'gem' ? d0 < 2 : d0 > -2) surprise = { kind: null, ovr: 0 };
    }
    const stars = listedStars(sl.stars, surprise);
    prospects.push({ id: tempId--, player: { ...player, team: null }, stars, surprise, from: null, wants: wants(R, r, rc, stars, undefined, rn), interest: {}, offers: [], committed: null });
  }
  // Junior college transfers (user, 2026-12-03): older prospects, juniors mostly and some sophomores, who were
  // ordinary high-school recruits a year or two ago and have grown since. Rated by what they are now (like a
  // transfer: a junior counts for a little less), scouted like any high-school prospect ("treat them just like HS
  // recruits in terms of showing ratings"), and they care about playing time.
  const rj = seeded(seed, 27);
  for (let k = 0; k < jcCount; k++) {
    let x = rj() * totalNeed, pos = POSITIONS[0];
    for (const p of POSITIONS) if ((x -= need[p]) <= 0) { pos = p; break; }
    let y = rj(), base = 2;
    for (let s = 0; s < JC_STARS.length; s++) if ((y -= JC_STARS[s]) <= 0) { base = s + 1; break; }
    const years = rj() < JC_JUNIORS ? 2 : 1;
    let player = makeRecruit(d, tpl, rj, tempId, -1, pos, base, year - years);
    for (let j = 0; j < years; j++) player = develop(player, expectedGain(R, { ...player, cls: (['FR', 'SO'] as const)[j] }), rj);
    player = { ...player, team: null, cls: years === 2 ? 'JR' : 'SO', recruit: undefined };
    const now = portalStars(player);
    let surprise = drawSurprise(tempId, now);
    if (surprise.kind) {
      const d0 = player.ovr - estimatedOvr({ id: tempId, stars: now, surprise, player }, attrsOfPos(pos));
      if (surprise.kind === 'gem' ? d0 < 2 : d0 > -2) surprise = { kind: null, ovr: 0 };
    }
    const stars = listedStars(now, surprise);
    prospects.push({ id: tempId--, player, stars, surprise, jc: true, from: null, wants: wants(R, rj, rc, stars, R.portalPlayingTime + 0.5 * rj(), rn), interest: {}, offers: [], committed: null });
  }
  const rf = seeded(seed, 25);
  const fcsList = fcsSchools(d.teams.map((t) => t.school));
  for (let k = 0; k < fcsCount && fcsList.length; k++) {
    let x = rf() * totalNeed, pos = POSITIONS[0];
    for (const p of POSITIONS) if ((x -= need[p]) <= 0) { pos = p; break; }
    // The top programs send more, and better, players.
    const school = pickFcs(fcsList, rf);
    const odds = FCS_STARS[school.tier];
    let y = rf(), stars = 2;
    for (let s = 0; s < odds.length; s++) if ((y -= odds[s]) <= 0) { stars = s + 2; break; }
    let z = rf(), years = 1;
    for (const [n, w] of [[1, 0.3], [2, 0.4], [3, 0.3]] as const) if ((z -= w) <= 0) { years = n; break; }
    let player = makeRecruit(d, tpl, rf, tempId, -1, pos, stars, year - years);
    for (let j = 0; j < years; j++) player = develop(player, expectedGain(R, { ...player, cls: (['FR', 'SO', 'JR'] as const)[j] }), rf);
    player = { ...player, team: null, cls: (['FR', 'SO', 'JR', 'SR'] as const)[years], recruit: undefined, fcs: { school: school.name, seasons: fcsSeasons(player, years, year - 1, rf) } };
    prospects.push({ id: tempId--, player, stars: portalStars(player), from: null, fcs: school.name, wants: wants(R, rf, rc, portalStars(player), R.portalPlayingTime + 0.5 * rf(), rn), interest: {}, offers: [], committed: null });
  }
  for (const p of portal) {
    prospects.push({ id: p.id, player: p, stars: portalStars(p), from: p.team, wants: wants(R, r, rc, portalStars(p), R.portalPlayingTime + 0.5 * r(), rn), interest: {}, offers: [], committed: null });
  }
  topSchools(d, prospects, r);
  // A user team's own players in the portal start on its board (user: "i should have a good chance at
  // being able to recruit him back").
  const plans: Record<number, TeamPlan> = {};
  for (const u of d.userTeams) {
    const own = prospects.filter((pr) => pr.from === u);
    if (own.length) plans[u] = { points: Object.fromEntries(own.map((pr) => [pr.id, 0])), offers: [] };
  }
  return { week: 0, prospects, spots, log: [], plans, scouted: {}, scoutSpent: {}, ...(hasNil(d) && d.offseason?.nil ? { nil: startNil(d, portalIds) } : {}) };
}

/**
 * NIL at the start of recruiting (nil.ts): each team's room is next season's budget less what its returning players
 * are paid (portal players out), and its pay rate.
 */
function startNil(d: Dynasty, portalIds: Set<number>): NonNullable<RecruitingState['nil']> {
  const { budget, market } = d.offseason!.nil!;
  const staying = d.players.filter((p) => !portalIds.has(p.id));
  const room: Record<number, number> = {};
  for (const t of d.teams) room[t.index] = Math.max(0, budget[t.index] - payroll(staying, t.index));
  const rate = payRates(staying, budget, market);
  return { offers: {}, room, rate, offerRate: offerRates(budget, rate), budget, market };
}

/** A prospect's market value (nil.ts): high-school recruits by stars, portal players by OVR. */
export const valueOf = (pr: Prospect, m: Market) => (isTransfer(pr) ? marketValue(pr.player, m) : prospectValue(pr.player.pos, pr.stars, m));

/** A team's dollars still free for offers: its room less what its open offers and commitments hold. */
export function nilRoom(rs: RecruitingState, team: number): number {
  const n = rs.nil;
  if (!n) return 0;
  const mine = n.offers[team] ?? {};
  let held = 0;
  for (const p of rs.prospects) if (mine[p.id] !== undefined && (p.committed === null || p.committed === team) && p.offers.includes(team)) held += mine[p.id];
  return n.room[team] - held;
}

/** What the CPU would put on an offer to him: his value at the school's offer rate, to $10,000. */
export function nilSuggest(rs: RecruitingState, team: number, pr: Prospect): number {
  const n = rs.nil;
  if (!n) return 0;
  return Math.round((valueOf(pr, n.market) * (n.offerRate ?? n.rate)[team]) / 1e4) * 1e4;
}

/**
 * The CPU manages a user team's NIL (Dynasty.nil.auto): each new offer without dollars gets the suggested amount, while the
 * room lasts (the most valuable prospects first); amounts the user set stay.
 */
export function withAutoNil(rs: RecruitingState, team: number, plan: TeamPlan): TeamPlan {
  if (!rs.nil) return plan;
  const fresh = plan.offers.filter((id) => plan.nil?.[id] === undefined && rs.nil!.offers[team]?.[id] === undefined);
  if (!fresh.length) return plan;
  const byId = new Map(rs.prospects.map((p) => [p.id, p]));
  let free = nilRoom(rs, team) - Object.values(plan.nil ?? {}).reduce((a, x) => a + x, 0);
  const nil = { ...(plan.nil ?? {}) };
  for (const id of fresh.slice().sort((a, b) => valueOf(byId.get(b)!, rs.nil!.market) - valueOf(byId.get(a)!, rs.nil!.market))) {
    const want = nilSuggest(rs, team, byId.get(id)!);
    const dollars = Math.max(0, Math.min(want, free));
    nil[id] = dollars; free -= dollars;
  }
  return { ...plan, nil };
}

/** Interest a prospect needs from a school to commit (portal players less: rules). */
export const commitNeed = (R: OffseasonRules, pr: Pick<Prospect, 'stars' | 'id' | 'fcs'>) => R.commitThreshold[pr.stars] * (isTransfer(pr) ? R.portalThreshold : 1);

/**
 * Every prospect starts with five interested schools (user, 2026-11-12: "every recruit should start with a
 * list of his interested/top schools. Maybe 5?"): schools whose prestige reaches him, close to home, that
 * need his position, with chance. A portal player's old school is his third (user: "Players transferring
 * from a school should have that school somewhere in their top schools. 3rd?").
 */
function topSchools(d: Dynasty, prospects: Prospect[], r: Rand) {
  const R = rulesOf(d);
  const stars = new Map(d.teams.map((t) => [t.index, prestigeStars(d, t.index)]));
  const counts = new Map(d.teams.map((t) => [t.index, new Map<string, number>()]));
  for (const p of d.players) if (p.status === 'active' && p.team !== null) counts.get(p.team)!.set(recruitPos(p.pos), (counts.get(p.team)!.get(recruitPos(p.pos)) ?? 0) + 1);
  for (const pr of prospects) {
    const need = commitNeed(R, pr);
    const scored = d.teams.filter((t) => t.index !== pr.from).map((t) => {
      const short = (RECRUIT_TARGET[recruitPos(pr.player.pos)] ?? 0) - (counts.get(t.index)!.get(recruitPos(pr.player.pos)) ?? 0) > 0;
      return { t: t.index, w: reach(pr.stars, stars.get(t.index)!) * (0.4 + closeness(pr.player.state, t.school)) * (short ? 1.3 : 1) * (0.5 + r()) };
    }).sort((a, b) => b.w - a.w);
    const top = scored.slice(0, 5).map((x) => x.t);
    if (pr.from !== null) top.splice(2, 0, pr.from), top.pop();
    top.forEach((t, i) => { pr.interest[t] = Math.round(R.topStart[i] * need); });
  }
}

// ---- 3. a week

/**
 * How far a school's pitch reaches a prospect of some stars: full when its prestige is at or above
 * his level (a 6-star program for a 5-star player), 20% less for each star he is above it.
 */
export const reach = (stars: number, prestigeStars: number) => clamp(1 - 0.2 * (stars - (prestigeStars - 1)), 0.3, 1.15);

/** What the week's decisions read, computed once: each team's OVRs by position (portal players out) and prestige. */
export interface WeekContext {
  depth: Map<number, Map<string, number[]>>;
  prestige: Map<number, number>;
  stars: Map<number, number>;
  portalIds: Set<number>;
  /** Conference prestige, 0-1 (confPrestige.ts). */
  conference: Map<number, number>;
  /** NIL opportunities per team, 0-1 (NIL dynasties). */
  nil?: Map<number, number>;
  /** How many transfers each school looks for beyond the players it lost to the portal (portalExtra). */
  portalExtra?: Map<number, number>;
  /** Championship Contender, 0-1 (contenderScores). */
  contender: Map<number, number>;
  /** Each team's pipeline states (pipelineStates). */
  pipelines: Map<number, Set<string>>;
}

/**
 * Pipeline states (user, 2026-11-12: "if a team has 4(?) players from a state, it becomes a pipeline and
 * slightly lowers (not as much as in-state) the recruiting cost"): states with at least pipelineMin players
 * on the team (its active roster), with the count.
 */
export function pipelineStates(d: Dynasty, team: number): { state: string; n: number }[] {
  const R = rulesOf(d);
  const c = new Map<string, number>();
  for (const p of d.players) if (p.status === 'active' && p.team === team) { const s = stateCode(p.state); if (s) c.set(s, (c.get(s) ?? 0) + 1); }
  return [...c].filter(([, n]) => n >= R.pipelineMin).map(([state, n]) => ({ state, n })).sort((a, b) => b.n - a.n || a.state.localeCompare(b.state));
}

/**
 * What a point on a prospect costs a school, as a share (user: "In-state recruits should have lower
 * recruiting costs"; 2026-11-13: "instead of the points counting more, it just costs fewer points"):
 * less for prospects from its state, a little less for its pipeline states.
 */
export function pointCost(d: Dynasty, ctx: Pick<WeekContext, 'pipelines'>, pr: Prospect, team: number): number {
  const R = rulesOf(d);
  const s = stateCode(pr.player.state);
  const base = s && SCHOOL_STATE[d.teams[team].school] === s ? R.inStateCost : s && ctx.pipelines.get(team)?.has(s) ? R.pipelineCost : 1;
  // The head coach's Recruiting makes every point go a little further (coachEffects.ts).
  return base * (1 - recruitingDiscount(headCoach(d, team)));
}

/** What `points` on a prospect take out of the week's budget (whole points). */
export const costOf = (d: Dynasty, ctx: Pick<WeekContext, 'pipelines'>, pr: Prospect, team: number, points: number) =>
  Math.round(points * pointCost(d, ctx, pr, team));

/** What a team's plan costs this week (scouting not counted). */
export function planCost(d: Dynasty, ctx: Pick<WeekContext, 'pipelines'>, rs: RecruitingState, team: number, plan: TeamPlan): number {
  const byId = new Map(rs.prospects.map((p) => [p.id, p]));
  let c = 0;
  for (const [id, pts] of Object.entries(plan.points)) {
    const p = byId.get(Number(id));
    c += p ? costOf(d, ctx, p, team, pts) : pts;
  }
  return c;
}

/**
 * Championship Contender (user, 2026-11-12: "look at last year's results and the current roster so far,
 * eg. a top returning class means the team has a shot"), 0-1 per team: last season's final poll place
 * (top 4: 1, then less down to 0 at 64th) and the roster as it stands (its best 22 OVRs, commitments in,
 * portal players out), ranked against the country; weighted by the rules (contenderLastSeason).
 */
export function contenderScores(d: Dynasty, depth: Map<number, Map<string, number[]>>): Map<number, number> {
  const R = rulesOf(d);
  const v = seasonView(d, d.seasons[d.seasons.length - 1]);
  const strength = d.teams.map((t) => {
    const all = [...depth.get(t.index)!.values()].flat().sort((a, b) => b - a).slice(0, 22);
    return { t: t.index, s: all.reduce((a, b) => a + b, 0) / Math.max(1, all.length) };
  }).sort((a, b) => b.s - a.s);
  const n = strength.length;
  const out = new Map<number, number>();
  strength.forEach((x, i) => {
    const rank = v.save ? v.rank[x.t] : 69;
    const last = rank <= 4 ? 1 : clamp(1 - (rank - 4) / 60, 0, 1);
    const now = (1 - i / (n - 1)) ** 2;
    out.set(x.t, R.contenderLastSeason * last + (1 - R.contenderLastSeason) * now);
  });
  return out;
}

export function weekContext(d: Dynasty, rs: RecruitingState): WeekContext {
  const portalIds = new Set(rs.prospects.filter((p) => p.id > 0).map((p) => p.id));
  const depth = new Map<number, Map<string, number[]>>(d.teams.map((t) => [t.index, new Map()]));
  const add = (team: number, pos: string, ovr: number) => {
    const m = depth.get(team)!;
    m.set(pos, [...(m.get(pos) ?? []), ovr]);
  };
  // By recruiting position (both sides together).
  for (const p of d.players) if (p.status === 'active' && p.team !== null && !portalIds.has(p.id)) add(p.team, recruitPos(p.pos), p.ovr);
  for (const q of rs.prospects) if (q.committed !== null) add(q.committed, recruitPos(q.player.pos), q.player.ovr);
  return { depth, prestige: new Map(d.teams.map((t) => [t.index, prestige(d, t.index)])), stars: new Map(d.teams.map((t) => [t.index, prestigeStars(d, t.index)])), portalIds, conference: conferencePitch(d), portalExtra: portalExtra(d), ...(rs.nil ? { nil: new Map(d.teams.map((t) => [t.index, nilPitch(rs.nil!.budget[t.index], rs.nil!.market)])) } : {}), contender: contenderScores(d, depth), pipelines: new Map(d.teams.map((t) => [t.index, new Set(pipelineStates(d, t.index).map((x) => x.state))])) };
}

/**
 * How many transfers a school signs beyond the players it lost to the portal: about none in a normal year
 * (rules: portalExtra), more after a playoff season (it reloads) or with a new head coach (he brings his own).
 */
function portalExtra(d: Dynasty): Map<number, number> {
  const R = rulesOf(d);
  const s = d.seasons[d.seasons.length - 1];
  const v = seasonView(d, s);
  return new Map(d.teams.map((t) => {
    let x = R.portalExtra;
    if (v.save && v.rank[t.index] <= 12) x += 2;
    if (transferFactor(d, t.index).plus > 0) x += 3;
    return [t.index, x];
  }));
}

/**
 * The players a school is losing to the portal so far: the ones committed elsewhere, plus the uncommitted ones as
 * likely to leave as an unsigned player is to transfer down (rules: portalDown; the rest go back to it).
 */
function portalLoss(R: OffseasonRules, prs: Prospect[], team: number): number {
  let n = 0;
  for (const p of prs) if (p.from === team && p.committed !== team) n += p.committed === null ? R.portalDown : 1;
  return Math.round(n);
}

/**
 * How a computer school values a high-school prospect against his stars (scouting.ts; user, 2026-11-29: schools
 * recruit "off the shown ratings. But can we let them scout?"): it scouts the prospects it has offered, so for those it
 * knows his true OVR, and a gem is worth more to it, a bust less; the others it takes at their estimates.
 */
export function seenBy(d: Dynasty, p: Prospect, team: number): number {
  if (!p.offers.includes(team) || isTransfer(p)) return 1;
  // How often it gets a good read follows its head coach's Recruiting (user, 2026-11-29: "cpu recruiting should be
  // affected by the coach"): about 35% for a poor recruiter to 65% for a great one, half without coaches.
  const rec = headCoach(d, team)?.ratings.recruiting;
  const read = rec === undefined ? 0.5 : clamp(0.35 + 0.3 * (rec - 50) / 49, 0.35, 0.65);
  if (rng((Math.imul(p.id, 0x9e3779b1) ^ Math.imul(team + 1, 0x85ebca6b)) >>> 0)() >= read) return 1;
  return clamp(1 + (p.player.ovr - estOvrOf(p)) / 30, 0.75, 1.3);
}

/** A high-school prospect as a school that hasn't scouted him sees him: his OVR what his estimates add up to (so
    whether he'd start for it, in the playing-time pitch, isn't read off his true ratings). */
const asSeen = (p: Prospect): Prospect => ({ ...p, player: { ...p.player, ovr: estOvrOf(p) } });

/** How well a team fits what a prospect wants, 0-1. */
/** How good a school is at each pitch for this prospect, 0-1. */
export function pitchScores(d: Dynasty, ctx: WeekContext, pr: Prospect, team: number): Record<PitchKey, number> {
  const ahead = (ctx.depth.get(team)!.get(recruitPos(pr.player.pos)) ?? []).filter((o) => o > pr.player.ovr).length;
  const starters = recruitStarters(recruitPos(pr.player.pos));
  const pt = ahead < starters ? 1 : ahead < starters + 1 ? 0.65 : ahead < starters + 3 ? 0.35 : 0.15;
  return {
    pt, prestige: ctx.prestige.get(team)!, home: closeness(pr.player.state, d.teams[team].school),
    academics: academicsOfTeam(d.teams[team]), contender: ctx.contender.get(team)!, conference: ctx.conference.get(team) ?? 0, nil: ctx.nil?.get(team) ?? 0,
  };
}

/** How well a school fits what he wants: each pitch's weight for him × the school's score (his old school too). */
export function fit(d: Dynasty, ctx: WeekContext, pr: Prospect, team: number): number {
  const sc = pitchScores(d, ctx, pr, team);
  return ALL_PITCHES.reduce((a, k) => a + (pr.wants[k] ?? 0) * sc[k], 0);
}

/**
 * The next pitch from the reactions so far, or none. `value` is what a known pitch is worth (the
 * multiplier it got), `main` whether a known pitch is his main interest. A known pitch worth more than
 * no pitch is kept once his main interest is found or the pitch got a +; otherwise an untried pitch;
 * with all his interests found (or nothing left to try) and nothing worth more than no pitch, no pitch.
 */
export function learnedPitch(
  known: Partial<Record<PitchKey, PitchReaction>>, r: () => number,
  value: (k: PitchKey) => number = (k) => ({ good: 1.5, ok: 1.1, bad: 0.7, no: 0.9 })[known[k]!],
  main: (k: PitchKey) => boolean = (k) => known[k] !== 'no',
  interests = 2,
  keys: PitchKey[] = PITCHES,
): PitchKey | undefined {
  const tried = keys.filter((k) => known[k]);
  const found = tried.filter((k) => known[k] !== 'no');
  const best = tried.slice().sort((a, b) => value(b) - value(a))[0];
  if (best && value(best) > 1 && (found.some(main) || known[best] === 'good')) return best;
  const untried = keys.filter((k) => !known[k]);
  if (untried.length && found.length < interests) return untried[Math.floor(r() * untried.length)];
  return best && value(best) > 1 ? best : undefined;
}

/** His interests, the main one first: his top pitches (rules: pitchInterests). */
export const interestsOf = (R: OffseasonRules, pr: Prospect): PitchKey[] =>
  ALL_PITCHES.slice().sort((a, b) => (pr.wants[b] ?? 0) - (pr.wants[a] ?? 0)).slice(0, R.pitchInterests);

/**
 * Where a pitch stands among his interests: 1 his main interest, 2 and up a minor one, 0 not an interest
 * (user, 2026-11-13: ranked interests, so that the first hit isn't the end of it). The page shows it
 * only for pitches that got a reaction.
 */
export const interestRank = (R: OffseasonRules, pr: Prospect, pitch: PitchKey): number => interestsOf(R, pr).indexOf(pitch) + 1;

/**
 * A pitch's reaction (user, 2026-11-12: "you get rewarded if your school matches what the player is
 * interested in"): his interest and the school strong, in between or weak at it; or not his interest.
 */
export function pitchReaction(R: OffseasonRules, pr: Prospect, scores: Record<PitchKey, number>, pitch: PitchKey): PitchReaction {
  if (!interestsOf(R, pr).includes(pitch)) return 'no';
  const v = scores[pitch];
  return v >= R.pitchStrongAt ? 'good' : v < R.pitchWeakBelow ? 'bad' : 'ok';
}
/** What the week's points count after a pitch: his main interest swings more than a minor one (`rank` from interestRank). */
export const reactionValue = (R: OffseasonRules, x: PitchReaction, rank = 1) =>
  x === 'no' ? R.pitchNotInterested
    : rank > 1 ? (x === 'good' ? R.pitchMinorGood : x === 'ok' ? R.pitchMinorOk : R.pitchMinorBad)
      : x === 'good' ? R.pitchGood : x === 'ok' ? R.pitchOk : R.pitchBad;

/** A CPU team's plan for the week: targets by need and level, points by fit and stars. */
/**
 * `board`: a simmed user team's board this week (user, 2026-11-30: "it would be nice if it at least tried to
 * honor the board"; people choose how much of recruiting they do, then hand the rest of the week to the
 * computer). Its prospects who haven't committed elsewhere stay targets, ahead of the computer's own; the
 * points the user set (more than 0, and not a plan the computer made, `auto`) and pitches stay as set, and the
 * computer spends what's left of the user's points on the rest; offers to the board are never taken back,
 * and its new offers go first. The empty spots, and those of prospects who committed elsewhere, get the
 * computer's usual picks.
 */
export function cpuPlan(d: Dynasty, rs: RecruitingState, ctx: WeekContext, team: number, r: Rand, board?: TeamPlan): TeamPlan {
  const R = rulesOf(d);
  const pres = ctx.prestige.get(team)!;
  const committed = rs.prospects.filter((p) => p.committed === team);
  const open = rs.spots[team] - committed.length;
  const byIdAll = new Map(rs.prospects.map((p) => [p.id, p]));
  const mine0 = (id: number) => byIdAll.get(id)?.committed === team;
  // The user's own points this week (kept as set), and the board's prospects still to recruit.
  const fixed: Record<number, number> = {};
  if (board && !board.auto) for (const [k, v] of Object.entries(board.points)) if (v > 0 && byIdAll.has(+k) && !mine0(+k)) fixed[+k] = v;
  const onBoard = board ? Object.keys(board.points).map(Number).filter((id) => { const p = byIdAll.get(id); return !!p && (p.committed === null || id in fixed); }) : [];
  if (open <= 0) return board ? { points: fixed, offers: [], pitches: { ...board.pitches }, auto: true } : { points: {}, offers: [] };
  const counts: Record<string, number> = {};
  for (const [pos, list] of ctx.depth.get(team)!) counts[pos] = list.length;
  const maxStar = clamp(2 + Math.round(pres * 4), 1, 5);
  const minStar = Math.max(1, maxStar - 2);
  // Transfers are judged on the field, not by stars (user, 2026-11-22: incoming transfers should fill the gaps
  // that departures left): a school goes after a portal player who would start for it, whatever its prestige,
  // and favors the positions where it has the fewest players.
  const startsHere = (p: Prospect) => {
    const ahead = (ctx.depth.get(team)!.get(recruitPos(p.player.pos)) ?? []).filter((o) => o >= p.player.ovr).length;
    return ahead < recruitStarters(recruitPos(p.player.pos));
  };
  const needAt = (p: Prospect) => (RECRUIT_TARGET[recruitPos(p.player.pos)] ?? 0) - (counts[recruitPos(p.player.pos)] ?? 0);
  // The players it lost to the portal, by position: it looks for transfers at least about as good to replace
  // them (user, 2026-11-22: schools sign about as many transfers, as good, as they lose, at those positions).
  const lost = new Map<string, number[]>();
  for (const q of rs.prospects) if (q.from === team && q.committed !== team) lost.set(recruitPos(q.player.pos), [...(lost.get(recruitPos(q.player.pos)) ?? []), q.player.ovr]);
  const replaces = (p: Prospect) => (lost.get(recruitPos(p.player.pos)) ?? []).some((o) => p.player.ovr >= o - 3);
  // About as many transfers as it lost (more in the cases portalExtra lists), then high-school players only.
  const lostCount = [...lost.values()].reduce((a, x) => a + x.length, 0);
  const takesTransfers = committed.filter((p) => isTransfer(p) && p.from !== team).length < Math.min(lostCount, portalLoss(R, rs.prospects, team)) + (ctx.portalExtra?.get(team) ?? R.portalExtra);
  const picks = rs.prospects
    .filter((p) => (p.committed === null || (p.committed !== team && p.stars >= 4 && ctx.stars.get(team)! > ctx.stars.get(p.committed)! + 1)) &&
      (isTransfer(p) && p.from !== team
        ? takesTransfers && (replaces(p) || (startsHere(p) && needAt(p) > -2) || (p.stars <= maxStar && p.stars >= minStar && needAt(p) > 0))
        : p.stars <= maxStar && p.stars >= minStar && needAt(p) > 0))
    .map((p) => ({ p, score: (isTransfer(p) ? R.portalPrefer * (replaces(p) ? 2 : startsHere(p) ? 1.4 : 1) : seenBy(d, p, team)) * (p.stars + 1) * (0.3 + fit(d, ctx, isTransfer(p) || seenBy(d, p, team) !== 1 ? p : asSeen(p), team)) * Math.max(needAt(p), isTransfer(p) ? 1 : 0) * (0.7 + 0.6 * r()) + (p.interest[team] ?? 0) / 400 }))
    .sort((a, b) => b.score - a.score);
  // A simmed user team's board first (scored the same way, without the computer's filters), then its own picks.
  const scoreOf = (p: Prospect) => (isTransfer(p) ? R.portalPrefer * (replaces(p) ? 2 : startsHere(p) ? 1.4 : 1) : seenBy(d, p, team)) * (p.stars + 1) * (0.3 + fit(d, ctx, isTransfer(p) || seenBy(d, p, team) !== 1 ? p : asSeen(p), team)) * Math.max(needAt(p), 1) * (0.7 + 0.6 * r()) + (p.interest[team] ?? 0) / 400;
  const boardSet = new Set(onBoard);
  const cands = [
    ...onBoard.map((id) => ({ p: byIdAll.get(id)!, score: scoreOf(byIdAll.get(id)!) })).sort((a, b) => b.score - a.score),
    ...picks.filter((c) => !boardSet.has(c.p.id)).slice(0, Math.max(0, Math.min(R.boardSize, open + 6) - onBoard.length)),
  ].slice(0, Math.max(R.boardSize, onBoard.length));
  // Points go mostly to the best targets (score squared), up to the most one prospect can take; a user's
  // points stay as set, and the rest of the user's week (less scouting) goes to the others.
  const free = cands.filter((c) => !(c.p.id in fixed));
  const total = free.reduce((a, c) => a + c.score * c.score, 0) || 1;
  const points: Record<number, number> = { ...fixed };
  const budget = board ? Math.max(0, R.userPoints - (rs.scoutSpent?.[team] ?? 0) - planCost(d, ctx, rs, team, { points: fixed, offers: [] })) : R.cpuPoints;
  let left = budget;
  for (const c of free) {
    // What's left buys more with a prospect who costs less (in-state, pipeline).
    const share = pointCost(d, ctx, c.p, team);
    const pts = Math.min(R.maxPerProspect, Math.floor(left / share), Math.round((budget * c.score * c.score) / total / share));
    if (pts <= 0) continue;
    points[c.p.id] = pts;
    left -= costOf(d, ctx, c.p, team, pts);
  }
  // The board's prospects stay on it even with no points this week (the board is the plan's prospects).
  for (const id of onBoard) points[id] ??= 0;
  // Its pitch for each target, learned the way the user learns it (user, 2026-11-12: prestige shouldn't
  // make a school better at reading recruits): keep a pitch that got +, try one not tried yet over a ~,
  // never repeat − or ✗; with nothing better left, the best reaction so far.
  const pitches: Record<number, PitchKey> = {};
  const memory = rs.reactions?.[team] ?? {};
  for (const c of cands) {
    if (!points[c.p.id]) continue;
    const set = board && !board.auto ? board.pitches?.[c.p.id] : undefined;
    if (set) { pitches[c.p.id] = set; continue; }
    const known = memory[c.p.id] ?? {};
    const pitch = learnedPitch(known, r, (k) => reactionValue(R, known[k]!, interestRank(R, c.p, k)), (k) => interestRank(R, c.p, k) === 1, R.pitchInterests, pitchesOf(d));
    if (pitch) pitches[c.p.id] = pitch;
  }
  // Offers within the cap: it keeps the offers to its targets and to prospects it is among the top three
  // schools for, takes the others back, and offers its best new targets while there is room.
  const targets = new Set(cands.map((c) => c.p.id));
  const mine = rs.prospects.filter((p) => p.committed === null && p.offers.includes(team));
  const keep = mine.filter((p) => targets.has(p.id) || boardSet.has(p.id) || (board && p.id in board.points) || interestRanking(p).slice(0, 3).some((x) => x.team === team));
  const kept = new Set(keep.map((p) => p.id));
  const room = offerCap(R, rs, team) - keep.length;
  // The user's own new offers this week go first.
  const asked = board && !board.auto ? board.offers.filter((id) => byIdAll.get(id)?.committed === null && !byIdAll.get(id)!.offers.includes(team)) : [];
  const fresh = [...new Set([...asked, ...cands.filter((c) => !c.p.offers.includes(team) && c.p.committed === null).map((c) => c.p.id)])].slice(0, Math.max(0, room));
  // A prospect committed elsewhere whom it tries to flip keeps its offer (those don't count toward the cap).
  const flips = cands.filter((c) => c.p.committed !== null).map((c) => c.p.id);
  const withdraw = mine.filter((p) => !kept.has(p.id)).map((p) => p.id);
  // NIL (nil.ts): each new offer's dollars, his value at the school's pay rate, while its budget has room (offers
  // it takes back free their money); without room for most of it, no offer.
  if (rs.nil) {
    const nil: Record<number, number> = {};
    const byId = new Map(rs.prospects.map((p) => [p.id, p]));
    let free = nilRoom(rs, team) + withdraw.reduce((a, id) => a + (rs.nil!.offers[team]?.[id] ?? 0), 0);
    const offers: number[] = [];
    for (const id of [...fresh, ...flips]) {
      const p = byId.get(id)!;
      const want = board && !board.auto && board.nil?.[id] ? board.nil[id] : Math.round(valueOf(p, rs.nil.market) * (rs.nil.offerRate ?? rs.nil.rate)[team] * (0.9 + 0.2 * r()));
      const dollars = Math.min(want, free);
      if (dollars < NIL.offerAtLeast * want) continue;
      nil[id] = dollars;
      free -= dollars;
      offers.push(id);
    }
    return { points, offers, pitches, withdraw, nil, ...(board ? { auto: true } : {}) };
  }
  return { points, offers: [...fresh, ...flips], pitches, withdraw, ...(board ? { auto: true } : {}) };
}

/** Why a user team's plan can't be used (empty when it can). */
/**
 * Offers are capped (user, 2026-11-13: "I think we do cap offers"; "Plus 5 sounds okay. yes cap cpu teams
 * too"): a team may have its open spots (those not yet filled by commitments) plus offerExtra offers out
 * at one time. Only offers to prospects who haven't committed anywhere count. A team over the cap (its
 * commitments came in, or a dynasty from before the cap) keeps its offers and can't make new ones.
 */
export const offersOut = (rs: RecruitingState, team: number) => rs.prospects.filter((p) => p.committed === null && p.offers.includes(team)).length;
export const offerCap = (R: OffseasonRules, rs: RecruitingState, team: number) =>
  Math.max(0, (rs.spots[team] ?? 0) - rs.prospects.filter((p) => p.committed === team).length) + R.offerExtra;
/** A plan's offers that are new and would count (he hasn't committed, the team hasn't offered yet). */
export const newOffers = (rs: RecruitingState, team: number, plan: TeamPlan) => {
  const byId = new Map(rs.prospects.map((p) => [p.id, p]));
  return [...new Set(plan.offers)].filter((id) => { const p = byId.get(id); return !!p && p.committed === null && !p.offers.includes(team); });
};

/** How far a team sees a prospect: portal players fully, high-school recruits as far as it scouted. */
/** How far a team has scouted a prospect: transfers and its own commitments are known in full (user, 2026-11-29:
    "Reveal all real ratings after signing"). */
export const scoutLevel = (rs: RecruitingState, team: number, p: Prospect): ScoutLevel =>
  isTransfer(p) || p.committed === team ? 2 : rs.scouted?.[team]?.[p.id] ?? 0;

/** Points to scout a prospect from where the team stands up to a level. */
export function scoutCost(R: OffseasonRules, rs: RecruitingState, team: number, p: Prospect, level: ScoutLevel): number {
  let c = 0;
  const costs = scoutCosts(R);
  for (let l = scoutLevel(rs, team, p) + 1; l <= level; l++) c += costs[l];
  return c;
}

/**
 * A user team scouts a prospect up to a level, at once (the page shows what's revealed right away);
 * `planned` = the points already planned for the week on the board, which must still fit.
 */
export function scoutProspect(d: Dynasty, team: number, id: number, level: ScoutLevel, planned = 0): Dynasty {
  const st = d.offseason;
  const rs = st?.recruiting;
  const R = rulesOf(d);
  if (!st || !rs || st.step !== 'recruiting' || rs.week >= R.weeks) throw new Error('Scouting is only during the recruiting weeks.');
  if (!d.userTeams.includes(team)) throw new Error('Only your teams scout.');
  const p = rs.prospects.find((x) => x.id === id);
  if (!p) throw new Error('No such prospect.');
  const cost = scoutCost(R, rs, team, p, level);
  if (cost === 0) return d;
  const spent = rs.scoutSpent?.[team] ?? 0;
  if (spent + cost + planned > R.userPoints) throw new Error(`Scouting him costs ${cost} points: you have ${R.userPoints - spent - planned} left this week.`);
  const recruiting: RecruitingState = {
    ...rs,
    scouted: { ...rs.scouted, [team]: { ...rs.scouted?.[team], [id]: level } },
    scoutSpent: { ...rs.scoutSpent, [team]: spent + cost },
  };
  return { ...d, offseason: { ...st, recruiting } };
}

/**
 * A user team takes back its offer to a prospect who hasn't committed, at once (user, 2026-11-13: "if
 * we're too far behind on someone midway through recruiting we can shift focus to another recruit").
 * Without an offer he can't commit to the team or pick it at signing day, and its points count as for any
 * school that hasn't offered. His interest stays; the team can offer again later.
 */
export function withdrawOffer(d: Dynasty, team: number, id: number): Dynasty {
  const st = d.offseason;
  const rs = st?.recruiting;
  if (!st || !rs || st.step !== 'recruiting') throw new Error('Offers can only be withdrawn during recruiting.');
  if (!d.userTeams.includes(team)) throw new Error('Only your teams withdraw offers.');
  const p = rs.prospects.find((x) => x.id === id);
  if (!p) throw new Error('No such prospect.');
  if (p.committed === team) throw new Error('He has committed to you: the offer stands.');
  if (!p.offers.includes(team)) return d;
  const prospects = rs.prospects.map((x) => (x.id === id ? { ...x, offers: x.offers.filter((t) => t !== team) } : x));
  return { ...d, offseason: { ...st, recruiting: { ...rs, prospects } } };
}

/** `cost` = what the plan costs after the in-state and pipeline discounts (planCost); without it, its points. */
export function planProblems(R: OffseasonRules, plan: TeamPlan, scoutSpent = 0, cost?: number): string[] {
  const out: string[] = [];
  const vals = Object.values(plan.points);
  const total = (cost ?? vals.reduce((a, b) => a + b, 0)) + scoutSpent;
  if (vals.some((v) => v < 0 || !Number.isFinite(v))) out.push('Points must be zero or more.');
  if (vals.some((v) => v > R.maxPerProspect)) out.push(`At most ${R.maxPerProspect} points for one prospect a week.`);
  if (total > R.userPoints) out.push(`That's ${total} points${scoutSpent ? `, ${scoutSpent} of them on scouting` : ''}: you have ${R.userPoints} a week.`);
  if (Object.keys(plan.points).length > R.boardSize) out.push(`At most ${R.boardSize} prospects on your board.`);
  return out;
}

/**
 * One week of recruiting: every team spends its points (CPU teams by their own plan, user teams by
 * theirs), interest grows, prospects commit or flip. Returns the new state (the input is left as it is).
 */
export function runRecruitingWeek(d: Dynasty, rs0: RecruitingState, userPlans: Record<number, TeamPlan>, seed: number, sim: number[] = []): RecruitingState {
  const R = rulesOf(d);
  if (rs0.week >= R.weeks) throw new Error('Recruiting is over: it\'s signing day.');
  const r = seeded(seed, 100 + rs0.week);
  const rs: RecruitingState = { ...rs0, prospects: rs0.prospects.map((p) => ({ ...p, interest: { ...p.interest }, offers: p.offers.slice() })), log: rs0.log.slice(), plans: { ...rs0.plans, ...userPlans }, scouted: rs0.scouted ?? {}, scoutSpent: {}, reactions: JSON.parse(JSON.stringify(rs0.reactions ?? {})), ...(rs0.nil ? { nil: { ...rs0.nil, offers: Object.fromEntries(Object.entries(rs0.nil.offers).map(([t, o]) => [t, { ...o }])) } } : {}) };
  const ctx = weekContext(d, rs);
  // The CPU manages the user teams' NIL (Dynasty.nil.auto): their new offers get its amounts.
  if (rs0.nil && d.nil?.auto) userPlans = Object.fromEntries(Object.entries(userPlans).map(([t, p]) => [t, withAutoNil(rs0, Number(t), p)]));
  for (const [t, p] of Object.entries(userPlans)) {
    const bad = planProblems(R, p, rs0.scoutSpent?.[Number(t)] ?? 0, planCost(d, ctx, rs, Number(t), p));
    const fresh = newOffers(rs, Number(t), p).length, cap = offerCap(R, rs, Number(t)), out = offersOut(rs, Number(t));
    if (fresh && out + fresh > cap) bad.push(`That's ${out + fresh} offers out: you can have ${cap} (your open spots plus ${R.offerExtra}).`);
    // NIL: the dollars on its offers (old ones, changed amounts and new ones) must fit its room.
    if (rs0.nil && p.nil) {
      const team = Number(t);
      const mine = { ...(rs0.nil.offers[team] ?? {}), ...p.nil };
      const withdrawn = new Set(p.withdraw ?? []);
      const ids = new Set([...rs0.prospects.filter((q) => q.offers.includes(team)).map((q) => q.id), ...p.offers]);
      let held = 0;
      for (const q of rs0.prospects) if (ids.has(q.id) && !withdrawn.has(q.id) && (q.committed === null || q.committed === team)) held += mine[q.id] ?? 0;
      if (held > rs0.nil.room[team]) bad.push(`Those offers come to ${money(held)} a year: your NIL room is ${money(rs0.nil.room[team])}.`);
    }
    if (bad.length) throw new Error(`${d.teams[Number(t)].school}: ${bad.join(' ')}`);
  }
  const byId = new Map(rs.prospects.map((p) => [p.id, p]));
  // Plans: user teams as given, the rest by the computer.
  const plans = new Map<number, TeamPlan>();
  // Simmed user teams (`sim`) recruit as the computer does.
  for (const t of d.teams) {
    const own = d.userTeams.includes(t.index) && !sim.includes(t.index);
    if (own) { plans.set(t.index, userPlans[t.index] ?? { points: {}, offers: [] }); continue; }
    if (!d.userTeams.includes(t.index)) { plans.set(t.index, cpuPlan(d, rs, ctx, t.index, r)); continue; }
    // A simmed user team: the computer starts from its board this week (cpuPlan), and the board it leaves
    // is the one the page shows next week (user, 2026-11-30).
    const board = userPlans[t.index] ?? (rs0.drafts?.week === rs0.week ? rs0.drafts.plans[t.index] : undefined) ?? rs0.plans[t.index] ?? { points: {}, offers: [] };
    const plan = cpuPlan(d, rs, ctx, t.index, r, board);
    plans.set(t.index, plan);
    rs.plans[t.index] = { points: plan.points, offers: [], pitches: plan.pitches, auto: true };
  }
  for (const [team, plan] of plans) {
    for (const id of plan.withdraw ?? []) {
      const p = byId.get(id);
      if (p && p.committed !== team) p.offers = p.offers.filter((t) => t !== team);
    }
    // New offers while the team is under its cap (a user plan over it was refused above).
    let room = offerCap(R, rs, team) - offersOut(rs, team);
    for (const id of plan.offers) {
      const p = byId.get(id);
      if (!p || p.offers.includes(team)) continue;
      if (p.committed === null && room-- <= 0) continue;
      p.offers.push(team);
    }
    // NIL: the dollars on its offers (new ones, or a changed amount).
    if (rs.nil && plan.nil) {
      const mine = (rs.nil.offers[team] ??= {});
      for (const [id, dollars] of Object.entries(plan.nil)) mine[Number(id)] = Math.max(0, Math.round(dollars));
    }
    for (const [idS, pts] of Object.entries(plan.points)) {
      const p = byId.get(Number(idS));
      if (!p || pts <= 0) continue;
      const sc = pitchScores(d, ctx, p, team);
      const f = ALL_PITCHES.reduce((a, k) => a + (p.wants[k] ?? 0) * sc[k], 0);
      const pitch = plan.pitches?.[p.id];
      let pv = 1;
      if (pitch) {
        const x = pitchReaction(R, p, sc, pitch);
        pv = reactionValue(R, x, interestRank(R, p, pitch));
        const mine = (rs.reactions ??= {})[team] ??= {};
        mine[p.id] = { ...mine[p.id], [pitch]: x };
      }
      // NIL: an offer's dollars against what he expects (nil.ts); no dollars on an offer count as the least.
      const mf = rs.nil && p.offers.includes(team) ? moneyFactor(rs.nil.offers[team]?.[p.id] ?? 0, valueOf(p, rs.nil.market), p.stars) : 1;
      p.interest[team] = (p.interest[team] ?? 0) + pts * pv * mf * (0.5 + f) * (p.offers.includes(team) ? R.offerBoost : R.noOffer) * reach(p.stars, ctx.stars.get(team)!) * (0.85 + 0.3 * r());
    }
  }
  // Commitments and flips (best prospects decide first, so spots go to them).
  const count = new Map<number, number>();
  for (const p of rs.prospects) if (p.committed !== null) count.set(p.committed, (count.get(p.committed) ?? 0) + 1);
  const committedCount = (team: number) => count.get(team) ?? 0;
  // Computer schools take about as many transfers as they lost (portalExtra); user teams decide for themselves.
  const extra = ctx.portalExtra ?? portalExtra(d);
  const users = new Set(d.userTeams);
  const trRoom = new Map(d.teams.map((t) => [t.index, users.has(t.index) ? Infinity : portalLoss(R, rs.prospects, t.index) + (extra.get(t.index) ?? 0) - rs.prospects.filter((p) => p.committed === t.index && isTransfer(p) && p.from !== t.index).length]));
  const takes = (p: Prospect, t: number) => !isTransfer(p) || p.from === t || p.committed === t || (trRoom.get(t) ?? 0) > 0;
  for (const p of rs.prospects.slice().sort((a, b) => b.stars - a.stars || b.player.ovr - a.player.ovr)) {
    const ranked = Object.entries(p.interest).map(([t, v]) => ({ t: Number(t), v })).sort((a, b) => b.v - a.v);
    const top = ranked.find((x) => p.offers.includes(x.t) && (committedCount(x.t) < rs.spots[x.t] || p.committed === x.t) && takes(p, x.t));
    if (!top) continue;
    const second = ranked.find((x) => x.t !== top.t)?.v ?? 0;
    const need = commitNeed(R, p);
    if (rs.week + 1 < R.firstWeek[p.stars] - (isTransfer(p) ? 1 : 0)) continue;
    if (p.committed === null) {
      if (top.v >= need && top.v >= R.commitLead * second) {
        p.committed = top.t;
        count.set(top.t, committedCount(top.t) + 1);
        if (isTransfer(p) && p.from !== top.t) trRoom.set(top.t, (trRoom.get(top.t) ?? 0) - 1);
        rs.log.push({ week: rs.week + 1, prospect: p.id, team: top.t });
      }
    } else if (top.t !== p.committed && top.v >= R.flipMargin * (p.interest[p.committed] ?? 0) && r() < R.flipChance) {
      rs.log.push({ week: rs.week + 1, prospect: p.id, team: top.t, flipFrom: p.committed });
      count.set(p.committed, committedCount(p.committed) - 1);
      count.set(top.t, committedCount(top.t) + 1);
      if (isTransfer(p)) { if (p.from !== p.committed) trRoom.set(p.committed, (trRoom.get(p.committed) ?? 0) + 1); if (p.from !== top.t) trRoom.set(top.t, (trRoom.get(top.t) ?? 0) - 1); }
      p.committed = top.t;
    }
  }
  rs.week++;
  return rs;
}

/**
 * Signing day: committed prospects sign; the others pick the team that offered with the most interest
 * and a spot left; portal players nobody takes leave, unsigned high-school players aren't kept.
 * Returns the players (recruits get real IDs) and the events.
 */
export function signingDay(d: Dynasty, rs: RecruitingState, year: number): { players: DPlayer[]; events: OffseasonEvent[]; went: Map<number, number | null> } {
  const prs = rs.prospects.map((p) => ({ ...p }));
  const count = new Map<number, number>();
  for (const p of prs) if (p.committed !== null) count.set(p.committed, (count.get(p.committed) ?? 0) + 1);
  // Who each team has at each position (portal players out), with its commitments.
  const portalIds = new Set(prs.filter((p) => p.id > 0).map((p) => p.id));
  const counts = new Map(d.teams.map((t) => [t.index, new Map<string, number>()]));
  const bump = (team: number, pos0: string) => { const pos = recruitPos(pos0); counts.get(team)!.set(pos, (counts.get(team)!.get(pos) ?? 0) + 1); };
  for (const p of d.players) if (p.status === 'active' && p.team !== null && !portalIds.has(p.id)) bump(p.team, p.pos);
  for (const p of prs) if (p.committed !== null) bump(p.committed, p.player.pos);
  const needs = (team: number, pos: string) => (RECRUIT_TARGET[recruitPos(pos)] ?? 0) - (counts.get(team)!.get(recruitPos(pos)) ?? 0) > 0;
  // Transfers a school may still take: about as many as it lost (portalExtra), counting the ones it has.
  const extra = portalExtra(d);
  const userSet = new Set(d.userTeams);
  const trRoom = new Map(d.teams.map((t) => [t.index, userSet.has(t.index) ? Infinity : portalLoss(rulesOf(d), prs, t.index) + (extra.get(t.index) ?? 0) - prs.filter((p) => p.committed === t.index && isTransfer(p) && p.from !== t.index).length]));
  // The uncommitted pick the school that offered with the most interest, a spot left and a need at his position.
  for (const p of prs.filter((x) => x.committed === null).sort((a, b) => b.stars - a.stars || b.player.ovr - a.player.ovr)) {
    const tr = isTransfer(p);
    const best = Object.entries(p.interest).map(([t, v]) => ({ t: Number(t), v }))
      .filter((x) => p.offers.includes(x.t) && (count.get(x.t) ?? 0) < rs.spots[x.t] && needs(x.t, p.player.pos) && (!tr || x.t === p.from || (trRoom.get(x.t) ?? 0) > 0)).sort((a, b) => b.v - a.v)[0];
    if (best) {
      p.committed = best.t;
      count.set(best.t, (count.get(best.t) ?? 0) + 1);
      bump(best.t, p.player.pos);
      if (tr && best.t !== p.from) trRoom.set(best.t, (trRoom.get(best.t) ?? 0) - 1);
    }
  }
  // The portal's late signings (user, 2026-11-22: "schools are signing transfers, on average, in an equal amount
  // and quality that they are losing … filling those gaps"): a team that lost more players to the portal than it
  // signed takes, for each loss not yet replaced at that position, the best portal player left there who is about
  // as good (the teams that lost the most first). Then the players still left over transfer down (below).
  const portalLeft = prs.filter((p) => p.committed === null && isTransfer(p));
  if (portalLeft.length) {
    const holes = new Map<number, { pos: string; ovr: number }[]>();
    for (const p of prs) if (p.from !== null && p.committed !== p.from) holes.set(p.from, [...(holes.get(p.from) ?? []), { pos: p.player.pos, ovr: p.player.ovr }]);
    // A loss is replaced by a transfer signed at the same position.
    for (const p of prs) {
      if (!isTransfer(p) || p.committed === null || p.committed === p.from) continue;
      const h = holes.get(p.committed);
      const k = h?.findIndex((x) => recruitPos(x.pos) === recruitPos(p.player.pos)) ?? -1;
      if (h && k >= 0) h.splice(k, 1);
    }
    const order2 = [...holes.entries()].filter(([, h]) => h.length).sort((a, b) => b[1].length - a[1].length || prestige(d, b[0]) - prestige(d, a[0]));
    for (let round = 0; round < 12; round++) {
      let any = false;
      for (const [t, h] of order2) {
        if (!h.length || (count.get(t) ?? 0) >= rs.spots[t]) continue;
        h.sort((a, b) => b.ovr - a.ovr);
        const hole = h[0];
        const pick = portalLeft.filter((p) => p.committed === null && p.from !== t && recruitPos(p.player.pos) === recruitPos(hole.pos) && p.player.ovr >= hole.ovr - 6).sort((a, b) => b.player.ovr - a.player.ovr)[0];
        h.shift();
        if (!pick) continue;
        pick.committed = t;
        count.set(t, (count.get(t) ?? 0) + 1);
        bump(t, pick.player.pos);
        any = true;
      }
      if (!any && order2.every(([, h]) => !h.length)) break;
    }
  }
  // Late signings: teams with spots left take the best high-school players nobody signed, at
  // positions they need first (round by round, the stronger programs first in each round).
  const left = prs.filter((p) => p.committed === null && p.id < 0 && !p.fcs).sort((a, b) => b.stars - a.stars || b.player.ovr - a.player.ovr);
  const order = d.teams.map((t) => ({ t: t.index, pres: prestige(d, t.index) })).sort((a, b) => b.pres - a.pres).map((x) => x.t);
  for (let round = 0; round < rulesOf(d).classMax && left.length; round++) {
    for (const t of order) {
      if ((count.get(t) ?? 0) >= rs.spots[t] || !left.length) continue;
      const c = counts.get(t)!;
      const k = left.findIndex((p) => (RECRUIT_TARGET[recruitPos(p.player.pos)] ?? 0) - (c.get(recruitPos(p.player.pos)) ?? 0) > 0);
      if (k < 0) continue;
      const p = left.splice(k, 1)[0];
      p.committed = t;
      count.set(t, (count.get(t) ?? 0) + 1);
      bump(t, p.player.pos);
    }
  }
  const players = d.players.slice();
  let nextId = players.reduce((a, p) => Math.max(a, p.id), 0) + 1;
  const events: OffseasonEvent[] = [];
  const points = new Map<number, { points: number; signed: number }>();
  // NIL (nil.ts): a signee is paid what his school offered; a late signing (no offer) what's left, up to his value
  // at the school's pay rate.
  const n = rs.nil;
  const free = new Map<number, number>();
  if (n) for (const t of d.teams) free.set(t.index, n.room[t.index] - prs.filter((p) => p.committed === t.index).reduce((a, p) => a + (n.offers[t.index]?.[p.id] ?? 0), 0));
  const payOf = (p: Prospect, team: number): number | undefined => {
    if (!n) return undefined;
    const offered = n.offers[team]?.[p.id];
    if (offered !== undefined && p.offers.includes(team)) return offered;
    // Nothing left: no deal (a walk-on's terms).
    const pay = Math.min(Math.round(valueOf(p, n.market) * n.rate[team]), Math.max(0, free.get(team) ?? 0));
    free.set(team, (free.get(team) ?? 0) - pay);
    return pay;
  };
  const down = fcsSchools(d.teams.map((t) => t.school));
  for (const p of prs) {
    if (p.id > 0) {
      // A portal player.
      // Nobody signed him, or his old school got him back: he stays (no transfer).
      const old = players[p.id - 1];
      const to = p.committed;
      // Nobody signed him: most transfer down to an FCS school (rules: portalDown); the rest go back.
      if (to === null && old.team !== null && down.length && rng((p.id * 7919 + year * 31) >>> 0)() < rulesOf(d).portalDown) {
        const school = pickFcs(down, rng((p.id * 104729 + year) >>> 0), old.ovr >= 75 ? 1.5 : 1).name;
        players[p.id - 1] = { ...old, status: 'transferred', team: null, transfers: [...(old.transfers ?? []), { year: year - 1, from: old.team, to: null }], ...(n ? { nil: 0 } : {}) };
        events.push({ kind: 'transfer', player: p.id, from: old.team, to: null, ovr: old.ovr, down: school });
        continue;
      }
      if (to === null || to === old.team) {
        // NIL: back with his school at what it offered him, or, nobody took him, at what it still has room for.
        if (n && old.team !== null) {
          const pay = to === old.team ? payOf(p, to) : Math.min(old.nil ?? 0, Math.max(0, free.get(old.team) ?? 0));
          if (to === null) free.set(old.team, (free.get(old.team) ?? 0) - (pay ?? 0));
          players[p.id - 1] = { ...old, nil: pay };
        }
        continue;
      }
      const pay = payOf(p, to);
      players[p.id - 1] = { ...old, team: to, transfers: [...(old.transfers ?? []), { year: year - 1, from: old.team!, to }], ...(pay !== undefined ? { nil: pay } : {}) };
      events.push({ kind: 'transfer', player: p.id, from: old.team!, to, ovr: old.ovr });
    } else if (p.committed !== null && p.fcs) {
      // Up from an FCS school: a new player in the dynasty (not part of the signing class).
      const id = nextId++;
      const pay = payOf(p, p.committed);
      players.push({ ...p.player, id, team: p.committed, ...(pay !== undefined ? { nil: pay } : {}) });
      events.push({ kind: 'fcs', player: id, school: p.fcs, to: p.committed, ovr: p.player.ovr });
    } else if (p.committed !== null && !p.fcs) {
      const id = nextId++;
      const pay = payOf(p, p.committed);
      players.push({ ...p.player, id, team: p.committed, recruit: { stars: p.stars, year, ...(p.jc ? { jc: true as const } : {}) }, ...(pay !== undefined ? { nil: pay } : {}) });
      events.push({ kind: 'signed', player: id, team: p.committed, stars: p.stars, ovr: p.player.ovr, ...(p.jc ? { jc: true as const } : {}) });
      const c = points.get(p.committed) ?? { points: 0, signed: 0 };
      points.set(p.committed, { points: c.points + STAR_POINTS[p.stars], signed: c.signed + 1 });
    }
  }
  [...points.entries()].sort((a, b) => b[1].points - a[1].points || a[0] - b[0])
    .forEach(([team, c], i) => events.push({ kind: 'class', team, rank: i + 1, signed: c.signed, points: c.points }));
  // The transfer class (user, 2026-11-22): the portal and FCS players a school signed, by their stars, ranked apart.
  const tpts = new Map<number, { points: number; signed: number }>();
  for (const e of events) {
    if ((e.kind !== 'fcs' && e.kind !== 'transfer') || e.to === null) continue;
    const c = tpts.get(e.to) ?? { points: 0, signed: 0 };
    tpts.set(e.to, { points: c.points + STAR_POINTS[portalStars({ ovr: e.ovr, cls: players[e.player - 1]?.cls ?? 'SO' })], signed: c.signed + 1 });
  }
  [...tpts.entries()].sort((a, b) => b[1].points - a[1].points || a[0] - b[0])
    .forEach(([team, c], i) => events.push({ kind: 'transferClass', team, rank: i + 1, signed: c.signed, points: c.points }));
  // Sides: a signee recruited at DE, T, G or OLB plays the side his new team needs more (user, 2026-11-30).
  const joined = events.flatMap((e) => (e.kind === 'signed' ? [{ id: e.player, team: e.team }] : (e.kind === 'fcs' || e.kind === 'transfer') && e.to !== null ? [{ id: e.player, team: e.to }] : []));
  assignSides(players, joined);
  // Where every prospect ended up (by prospect ID; null = nowhere).
  return { players, events, went: new Map(prs.map((p) => [p.id, p.committed])) };
}

/**
 * Puts each newcomer at a sided position (LE/RE, LT/RT, LG/RG, LOLB/ROLB) on the side his team is shorter at
 * (POS_TARGET less the players already there), best newcomers first; a tie keeps his side. Changes `players`.
 */
export function assignSides(players: DPlayer[], joined: { id: number; team: number }[]) {
  const byId = new Map(players.map((p, i) => [p.id, i]));
  const newIds = new Set(joined.map((j) => j.id));
  const teams = [...new Set(joined.map((j) => j.team))];
  for (const team of teams) {
    const have = new Map<string, number>();
    for (const p of players) if (p.team === team && p.status === 'active' && !newIds.has(p.id)) have.set(p.pos, (have.get(p.pos) ?? 0) + 1);
    const mine = joined.filter((j) => j.team === team).map((j) => players[byId.get(j.id)!]).filter((p) => p && GROUP_SIDES[recruitPos(p.pos)]).sort((a, b) => b.ovr - a.ovr);
    for (const p of mine) {
      const sides = GROUP_SIDES[recruitPos(p.pos)];
      const room = (x: string) => POS_TARGET[x] - (have.get(x) ?? 0);
      const best = sides.reduce((a, x) => (room(x) > room(a) ? x : a), p.pos);
      have.set(best, (have.get(best) ?? 0) + 1);
      if (best !== p.pos) players[byId.get(p.id)!] = { ...p, pos: best };
    }
  }
}

/** A prospect's interest from each team, best first. */
export const interestRanking = (p: Prospect) => Object.entries(p.interest).map(([t, v]) => ({ team: Number(t), v })).sort((a, b) => b.v - a.v);

// ---- the offseason steps (full recruiting instead of random signing classes)

/** After departures: who enters the portal, the high-school pool, week 0 of recruiting. */
export function openRecruiting(d: Dynasty, tpl: RecruitTemplates): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'portal') throw new Error('Recruiting starts after the departures.');
  const portal = portalEntries(d, st.seed);
  const recruiting = startRecruiting(d, tpl, portal, st.seed, st.year + 1);
  return { ...d, offseason: { ...st, step: 'recruiting', mode: 'full', recruiting } };
}

/** One recruiting week with the user teams' plans; teams in `sim` let the computer recruit for them. */
export function recruitingWeek(d: Dynasty, userPlans: Record<number, TeamPlan>, sim: number[] = []): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'recruiting' || !st.recruiting) throw new Error('It isn\'t recruiting time.');
  return { ...d, offseason: { ...st, recruiting: runRecruitingWeek(d, st.recruiting, userPlans, st.seed, sim) } };
}

/**
 * Sims recruiting weeks for every user team (all that are left, or `weeks` of them); signing day stays a step.
 * `boards` = the user teams' boards this week as the page has them (else their saved drafts or last plans):
 * the computer starts from them (cpuPlan's `board`), and each week after from the board it left.
 */
export function simRecruiting(d: Dynasty, weeks = Infinity, boards: Record<number, TeamPlan> = {}): Dynasty {
  const W = rulesOf(d).weeks;
  let x = d;
  for (let i = 0; i < weeks && x.offseason?.recruiting && x.offseason.recruiting.week < W; i++) x = recruitingWeek(x, i === 0 ? boards : {}, x.userTeams);
  return x;
}

/** After the last week: signing day, then the cuts. */
export function finishRecruiting(d: Dynasty, tpl: RecruitTemplates): Dynasty {
  const st = d.offseason;
  if (!st || st.step !== 'recruiting' || !st.recruiting) throw new Error('It isn\'t recruiting time.');
  const W = rulesOf(d).weeks;
  if (st.recruiting.week < W) throw new Error(`Recruiting has ${W - st.recruiting.week} weeks left.`);
  const { players: signed, events, went } = signingDay(d, st.recruiting, st.year + 1);
  // The ones that got away: prospects a user team offered who ended up elsewhere.
  const missed: NonNullable<typeof st.missed> = {};
  for (const t of d.userTeams) {
    missed[t] = st.recruiting.prospects
      .filter((p) => p.offers.includes(t) && went.get(p.id) !== t && p.from !== t)
      .sort((a, b) => b.stars - a.stars || b.player.ovr - a.player.ovr).slice(0, 10)
      .map((p) => ({ name: `${p.player.first} ${p.player.last}`, pos: p.player.pos, stars: p.stars, to: went.get(p.id) ?? null, place: interestRanking(p).findIndex((x) => x.team === t) + 1 }));
  }
  const players = fillMinimums(d, signed, tpl, seeded(st.seed, 30), st.year + 1, events);
  // Transfers up from FCS schools train this offseason like the FBS transfers (user, 2026-11-29: "Transfers however
  // should progress in the same year they sign"); high-school signees first train next offseason.
  const fcsTrain = events.filter((e): e is Extract<OffseasonEvent, { kind: 'fcs' }> => e.kind === 'fcs')
    .map((e) => { const p = players[e.player - 1]; return { player: e.player, leaving: CLASSES[Math.max(0, CLASSES.indexOf(p?.cls ?? 'SO') - 1)], starter: false }; });
  const next: Dynasty = { ...d, players, offseason: { ...st, step: 'cuts', recruiting: undefined, missed, events: [...st.events, ...events], train: [...(st.train ?? []), ...fcsTrain] } };
  const suggestedCuts: Record<number, number[]> = {};
  for (const t of d.userTeams) suggestedCuts[t] = suggestCuts(next, t);
  return { ...next, offseason: { ...next.offseason!, suggestedCuts } };
}
