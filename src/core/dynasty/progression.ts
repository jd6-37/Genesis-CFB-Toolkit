// Player development's inputs (user, 2026-11-29/30): potential is a hidden growth multiplier on a 40-99 scale with 70
// as average (not a cap on OVR), and how a player performed last season, ranked across the league at his position,
// adds rating points to his position's trainable ratings. offseason.ts (trainPlayers, develop) does the growing.
import type { Dynasty, DPlayer, DSeason } from './model';
import { playerLines, seasonView } from './derive';
import { baseGainOf, type OffseasonRules } from './rules';

export const POT_AVG = 70;
export const POT_MIN = 40;
export const POT_SD = 10;
/** The potential scale this file uses; players without it carry an older potential (an OVR cap). */
export const POT_SCALE = 2;

type Rand = () => number;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const gauss = (r: Rand) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

/**
 * A player's potential: 70 on average for everyone. Not by stars (user, 2026-12-03: "I don't think that rating should be
 * correlated with stars/ovr at all. Some guys are late bloomers"): stars come from a recruit's OVR, so a star tilt
 * counted the same thing twice. (The rare walk-on with 85-99 potential is its own rule, makeRecruit's diamondChance.)
 */
export function drawPotential(r: Rand): number {
  return clamp(Math.round(POT_AVG + POT_SD * gauss(r)), POT_MIN, 99);
}

/** × growth for his potential: 1 at 70; with potEffect 0.75, 1.75 at 99 and about 0.22 at 40. */
export const potMultiplier = (R: OffseasonRules, pot: number | undefined) =>
  Math.max(0.1, 1 + R.potEffect * ((pot ?? POT_AVG) - POT_AVG) / (99 - POT_AVG));

/** × growth by his OVR: a straight line through 1 at slowFrom and 0 at slowFrom + slowSpan, at most catchUp (so players
    far below slowFrom catch up a little faster and the league doesn't spread out). */
export const topSlow = (R: OffseasonRules, ovr: number) => clamp(1 - (ovr - R.slowFrom) / R.slowSpan, 0, R.catchUp);

/** The OVR a player is expected to gain this offseason, without luck, playing time or stats (cuts, made-up careers). */
export const expectedGain = (R: OffseasonRules, p: Pick<DPlayer, 'cls' | 'ovr' | 'pot'>) =>
  baseGainOf(R, p.cls) * potMultiplier(R, p.pot) * topSlow(R, p.ovr);

// ---- older dynasties: potential was the OVR he could grow to

const inv = (q: number) => { // the normal distribution's quantile (Acklam's approximation is more than enough here)
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (q < lo) { const t = Math.sqrt(-2 * Math.log(q)); return (((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1); }
  if (q > 1 - lo) { const t = Math.sqrt(-2 * Math.log(1 - q)); return -(((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1); }
  const t = q - 0.5, u = t * t;
  return (((((a[0] * u + a[1]) * u + a[2]) * u + a[3]) * u + a[4]) * u + a[5]) * t / (((((b[0] * u + b[1]) * u + b[2]) * u + b[3]) * u + b[4]) * u + 1);
};

/**
 * Players with an older potential (the OVR he could reach) get the new scale by rank: within his position and class,
 * the most room to grow gets the highest potential, at the same place on the new scale's spread.
 */
export function migratePotential(players: DPlayer[]): DPlayer[] {
  const groups = new Map<string, DPlayer[]>();
  for (const p of players) {
    if (p.pot === undefined || p.potScale === POT_SCALE) continue;
    const k = `${p.pos}|${p.cls}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(p);
  }
  if (!groups.size) return players;
  const to = new Map<number, number>();
  for (const list of groups.values()) {
    list.sort((a, b) => (a.pot! - a.ovr) - (b.pot! - b.ovr) || a.id - b.id);
    list.forEach((p, i) => to.set(p.id, clamp(Math.round(POT_AVG + POT_SD * inv((i + 0.5) / list.length)), POT_MIN, 99)));
  }
  return players.map((p) => (to.has(p.id) ? { ...p, pot: to.get(p.id)!, potScale: POT_SCALE } : p));
}

// ---- last season's performance (user, 2026-11-30: "how a user utilizes their players should affect their progression
// in almost all areas"): every stat a player puts up raises the ratings that make him better at it.

/** Positions ranked together. */
export const PERF_GROUP: Record<string, string> = {
  QB: 'QB', HB: 'RB', FB: 'RB', WR: 'WR', TE: 'TE', LT: 'OL', LG: 'OL', C: 'OL', RG: 'OL', RT: 'OL',
  LE: 'DL', RE: 'DL', DT: 'DL', LOLB: 'LB', MLB: 'LB', ROLB: 'LB', CB: 'DB', FS: 'DB', SS: 'DB', K: 'K', P: 'P',
};
export type PerfCat = 'pass' | 'rush' | 'rec' | 'block' | 'tkl' | 'sack' | 'int' | 'kick' | 'punt';
/** The ratings each stat raises, and each one's share of the points (Speed only a little: user, 2026-11-30). */
export const CAT_RATINGS: Record<PerfCat, Record<string, number>> = {
  pass: { Awareness: 1, Range: 1 },
  rush: { Power: 1, Quickness: 0.5, Hands: 0.25, Speed: 0.25 },
  rec: { Hands: 1, Awareness: 0.5, Quickness: 0.25, Speed: 0.25 },
  block: { Power: 1, Awareness: 0.5 },
  tkl: { Tackling: 1, Awareness: 0.5 },
  sack: { Power: 1, Quickness: 0.5, Speed: 0.25 },
  int: { Hands: 1, Awareness: 0.5 },
  kick: { Quickness: 1, Accuracy: 1 },
  punt: { Quickness: 1 },
};
/** Which groups each stat ranks, and at what share (TE and FB block at half points). */
const CAT_GROUPS: Record<PerfCat, Record<string, number>> = {
  pass: { QB: 1 }, rush: { QB: 1, RB: 1 }, rec: { RB: 1, WR: 1, TE: 1 }, block: { OL: 1, TE: 0.5, FB: 0.5 },
  tkl: { DL: 1, LB: 1, DB: 1 }, sack: { DL: 1, LB: 1 }, int: { LB: 1, DB: 1 }, kick: { K: 1 }, punt: { P: 1 },
};

/** The tier for a place from the top (0-based) among n: 4 top 0.5%, 3 top 1%, 2 top 5%, 1 top 10%, else 0. */
function tierAt(i: number, n: number): number {
  const c4 = Math.max(1, Math.round(0.005 * n)), c3 = Math.round(0.01 * n), c2 = Math.round(0.05 * n), c1 = Math.round(0.1 * n);
  return i < c4 ? 4 : i < c3 ? 3 : i < c2 ? 2 : i < c1 ? 1 : 0;
}
export const perfPoints = (R: OffseasonRules, tier: number) => [0, R.perf10, R.perf5, R.perf1, R.perf05][tier] ?? 0;

/**
 * Each player's performance points by rating from a season's stats (before his potential). Per stat, the players of a
 * group with stats in it (more than 0) are ranked across the league: each gets usage points by his place (usageMax at
 * the top, nothing at the bottom) plus the tier points of the top 10% / 5% / 1% / 0.5%, then × each rating's share.
 * Scores: passing yds + 20 TD − 45 INT; rushing yds + 20 TD − 30 fumbles; receiving yds + 20 TD − 15 drops; blocking
 * his team's rushing yards per carry (Active Roster OL, TE, FB); tackles; sacks; interceptions; kicking FGs made +
 * FG % + long / 10; punting yards per punt.
 */
export function performanceGains(d: Dynasty, R: OffseasonRules, season: DSeason = d.seasons[d.seasons.length - 1]): Map<number, Record<string, number>> {
  const out = new Map<number, Record<string, number>>();
  const v = seasonView(d, season);
  if (!v.save) return out;
  const score: Record<PerfCat, Map<number, number>> = { pass: new Map(), rush: new Map(), rec: new Map(), block: new Map(), tkl: new Map(), sack: new Map(), int: new Map(), kick: new Map(), punt: new Map() };
  const add = (cat: PerfCat, id: number | null, x: number) => { if (id) score[cat].set(id, (score[cat].get(id) ?? 0) + x); };
  const rush: { att: number; yds: number }[] = d.teams.map(() => ({ att: 0, yds: 0 }));
  for (const l of playerLines(v)) {
    const s = l.s as unknown as Record<string, number>;
    switch (l.cat) {
      case 'passing': if (s.att) add('pass', l.player, s.yds + 20 * s.td - 45 * s.int); break;
      case 'rushing': rush[l.team].att += s.att; rush[l.team].yds += s.yds; if (s.att) add('rush', l.player, s.yds + 20 * s.td - 30 * s.fum); break;
      case 'receiving': if (s.rec) add('rec', l.player, s.yds + 20 * s.td - 15 * s.drops); break;
      case 'kicking': if (s.fga) add('kick', l.player, s.fgm + (10 * s.fgm) / s.fga + s.long / 10); break;
      case 'punting': if (s.punts) add('punt', l.player, s.yds / s.punts); break;
      case 'defense': add('tkl', l.player, s.tkl); add('sack', l.player, s.sacks); add('int', l.player, s.int); break;
    }
  }
  season.slots.forEach((slots, team) => {
    const ypc = rush[team].att ? rush[team].yds / rush[team].att : 0;
    for (const id of slots ?? []) if (id) score.block.set(id, ypc);
  });
  const groupOf = (id: number, cat: PerfCat) => {
    const pos = d.players[id - 1]?.pos;
    if (!pos) return null;
    const g = cat === 'block' && (pos === 'TE' || pos === 'FB') ? pos : PERF_GROUP[pos];
    return g && CAT_GROUPS[cat][g] ? g : null;
  };
  for (const cat of Object.keys(score) as PerfCat[]) {
    const byGroup = new Map<string, [number, number][]>();
    for (const [id, x] of score[cat]) {
      const g = groupOf(id, cat);
      if (!g || !(x > 0)) continue;
      if (!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g)!.push([id, x]);
    }
    for (const [g, list] of byGroup) {
      list.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      const n = list.length;
      // Tied players share the place of the middle of their run.
      let i = 0;
      while (i < n) {
        let j = i;
        while (j + 1 < n && list[j + 1][1] === list[i][1]) j++;
        const mid = (i + j) / 2;
        const usage = R.usageMax * (n > 1 ? 1 - mid / (n - 1) : 1);
        for (let k = i; k <= j; k++) {
          const pts = (usage + perfPoints(R, tierAt(k, n))) * CAT_GROUPS[cat][g];
          if (pts <= 0) continue;
          const id = list[k][0];
          const o = out.get(id) ?? {};
          for (const [a, share] of Object.entries(CAT_RATINGS[cat])) o[a] = (o[a] ?? 0) + pts * share;
          out.set(id, o);
        }
        i = j + 1;
      }
    }
  }
  return out;
}

/** The top tier a player reached in any stat this season (studies, tests). */
export function bestTiers(d: Dynasty, season: DSeason = d.seasons[d.seasons.length - 1]): Map<number, number> {
  const R0 = { usageMax: 0, perf10: 1, perf5: 2, perf1: 3, perf05: 4 } as OffseasonRules;
  const g = performanceGains(d, R0, season);
  const out = new Map<number, number>();
  // With no usage points and tier n worth n, a player's biggest rating share (1) carries his best tier.
  for (const [id, o] of g) out.set(id, Math.round(Math.max(...Object.values(o))));
  return out;
}
