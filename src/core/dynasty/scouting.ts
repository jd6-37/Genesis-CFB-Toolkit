// Recruiting: archetypes and what scouting knows (user, 2026-11-29).
// - Archetypes ("define and show them … from the start"): each position group has a few, scored from the player's
//   own ratings and size against the league's players of his group (z-scores), so the label fits the player.
// - Shown ratings ("show all ratings for all recruits … what's shown isn't always accurate"): every prospect's
//   ratings are shown as estimates; nearly every rating is a point off and a couple 2-5 points off; about one in
//   ten is a gem (his true OVR well above what the estimates add up to) or a bust (well below). Scouting once
//   reveals half his ratings (picked at random), twice the rest and his OVR. Transfers are known in full.
// Estimates are made from the prospect's ID and his true ratings, so a recruiting period already open gets them too.

import { GROUP_COLUMNS, type Attr } from '../rosterLayouts';
import { fromScale, GROUP_OF_ROLE, ovrAt, ratingScaleIsV8, roleOfPos, shownAt, toScale } from './ratings';
import { OVR_FORMULAS, OVR_FORMULAS_V8 } from './ovr';
import type { DPlayer, Dynasty } from './model';
type Ratings = DPlayer['ratings'];

// ---- archetypes

export type ArchGroup = 'QB' | 'HB' | 'FB' | 'WR' | 'TE' | 'OL' | 'DE' | 'DT' | 'LB' | 'CB' | 'S' | 'K' | 'P';
export const ARCH_GROUP: Record<string, ArchGroup> = {
  QB: 'QB', HB: 'HB', FB: 'FB', WR: 'WR', TE: 'TE', LT: 'OL', LG: 'OL', C: 'OL', RG: 'OL', RT: 'OL',
  LE: 'DE', RE: 'DE', DT: 'DT', LOLB: 'LB', MLB: 'LB', ROLB: 'LB', CB: 'CB', FS: 'S', SS: 'S', K: 'K', P: 'P',
};

type Trait = Attr | 'wt';
/** An archetype: weights on the z-scores of his ratings, or a fixed score (the balanced ones win when nothing stands out). */
interface Arch { name: string; w?: Partial<Record<Trait, number>>; base?: number }
// Only ratings the game uses for what the name says (user, 2026-11-29: "I want all the archetypes to mean something in
// terms of which ratings actually matter"; no height, which BW95 doesn't use). What they do in the engine
// (bw95-cfb27-ratings-notes): Speed top speed; Quickness acceleration (K/P: kick distance); Awareness reactions, a QB's
// accuracy; QB Range throw distance; Power breaking tackles (QB, backs, receivers, TE) or drive force (OL, DL); Hands
// catches and ball security; Tackling tackles; Weight collision mass. OL Blocking and K/P Range are (nearly) unused.
export const ARCHETYPES: Record<ArchGroup, Arch[]> = {
  QB: [
    { name: 'Field General', w: { Awareness: 1.3 } },
    { name: 'Strong Arm', w: { Range: 1.3 } },
    { name: 'Dual Threat', w: { Speed: 0.7, Quickness: 0.6, Awareness: 0.5 } },
    { name: 'Scrambler', w: { Speed: 0.7, Quickness: 0.7, Power: 0.6, Range: -0.5 } },
  ],
  HB: [
    { name: 'Power Back', w: { Power: 1, wt: 0.8 } },
    { name: 'Speed Back', w: { Speed: 1.3 } },
    { name: 'Elusive Back', w: { Quickness: 1.3 } },
    { name: 'Receiving Back', w: { Hands: 1.3 } },
    { name: 'All-Purpose', base: 0.6 },
  ],
  FB: [
    { name: 'Lead Blocker', w: { wt: 1, Quickness: 0.6 } },
    { name: 'Utility', w: { Hands: 0.8, Speed: 0.8 } },
  ],
  WR: [
    { name: 'Deep Threat', w: { Speed: 1.3 } },
    { name: 'Slot', w: { Quickness: 1.3 } },
    { name: 'Possession', w: { Hands: 1.3 } },
    { name: 'Physical', w: { Power: 1, wt: 0.7 } },
  ],
  TE: [
    { name: 'Blocking TE', w: { wt: 1, Quickness: 0.6 } },
    { name: 'Vertical Threat', w: { Speed: 1.3 } },
    { name: 'Possession', w: { Hands: 1.3 } },
  ],
  OL: [
    { name: 'Road Grader', w: { Power: 1, wt: 0.8 } },
    { name: 'Agile', w: { Speed: 1.3 } },
    { name: 'Technician', w: { Awareness: 1.3 } },
  ],
  DE: [
    { name: 'Speed Rusher', w: { Speed: 1.3 } },
    { name: 'Power Rusher', w: { Power: 1, wt: 0.7 } },
    { name: 'Run Stopper', w: { Tackling: 1, Awareness: 0.6 } },
  ],
  DT: [
    { name: 'Nose Tackle', w: { wt: 1, Tackling: 0.7 } },
    { name: 'Power Rusher', w: { Power: 1.3 } },
    { name: 'Penetrator', w: { Speed: 1.3 } },
  ],
  LB: [
    { name: 'Run Stopper', w: { Tackling: 1, wt: 0.7 } },
    { name: 'Coverage', w: { Speed: 0.6, Quickness: 0.6, Hands: 0.6 } },
    { name: 'Field General', w: { Awareness: 1.3 } },
  ],
  CB: [
    { name: 'Lockdown', w: { Speed: 0.6, Quickness: 0.6, Awareness: 0.5 } },
    // Hands and Awareness (user, 2026-11-29: "Ballhawk should take into account Awareness, right?").
    { name: 'Ballhawk', w: { Hands: 0.9, Awareness: 0.8 } },
    { name: 'Physical', w: { Tackling: 1, wt: 0.7 } },
  ],
  S: [
    { name: 'Box Safety', w: { Tackling: 1, wt: 0.7 } },
    { name: 'Center Fielder', w: { Speed: 0.9, Awareness: 0.8 } },
    { name: 'Ballhawk', w: { Hands: 0.9, Awareness: 0.8 } },
  ],
  // Kickers' and punters' Quickness is their kick distance.
  K: [{ name: 'Big Leg', w: { Quickness: 1.3 } }, { name: 'Accurate', w: { Accuracy: 1.3 } }],
  P: [{ name: 'Big Leg', w: { Quickness: 1.3 } }, { name: 'Accurate', w: { Accuracy: 1.3 } }],
};

/** The league's mean and spread of each trait by archetype group (the yardstick for archetypes). */
export type ArchStats = Map<ArchGroup, Map<Trait, { m: number; s: number }>>;
const traitOf = (p: Pick<DPlayer, 'ratings'>, t: Trait) => (t === 'wt' ? p.ratings.Weight ?? 0 : p.ratings[t] ?? 0);
const TRAITS: Trait[] = ['wt', 'Speed', 'Quickness', 'Power', 'Awareness', 'Hands', 'Range', 'Accuracy', 'Blocking', 'Tackling'];

/** The yardstick from a set of players: the league's (archStats(d)) or a recruiting pool's own (recruits are younger,
    so they're measured against each other). */
export function archStatsOf(players: Pick<DPlayer, 'pos' | 'ratings'>[]): ArchStats {
  const by = new Map<ArchGroup, Pick<DPlayer, 'pos' | 'ratings'>[]>();
  for (const p of players) if (ARCH_GROUP[p.pos]) by.set(ARCH_GROUP[p.pos], [...(by.get(ARCH_GROUP[p.pos]) ?? []), p]);
  const out: ArchStats = new Map();
  for (const [g, ps] of by) {
    const m = new Map<Trait, { m: number; s: number }>();
    for (const t of TRAITS) {
      const v = ps.map((p) => traitOf(p, t));
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1;
      m.set(t, { m: mean, s: sd });
    }
    out.set(g, m);
  }
  return out;
}
export const archStats = (d: Dynasty) => archStatsOf(d.players.filter((p) => p.status === 'active'));

/** A player's archetype: the best-scoring one of his group. */
export function archetypeOf(p: Pick<DPlayer, 'pos' | 'ratings'>, stats: ArchStats): string {
  const g = ARCH_GROUP[p.pos];
  const st = g && stats.get(g);
  if (!g || !st) return '';
  let best = '', score = -Infinity;
  for (const a of ARCHETYPES[g]) {
    let s = a.base ?? 0;
    for (const [t, w] of Object.entries(a.w ?? {}) as [Trait, number][]) { const q = st.get(t)!; s += w * (traitOf(p, t) - q.m) / q.s; }
    if (s > score) { score = s; best = a.name; }
  }
  return best;
}

// ---- estimates

const hash = (a: number, b: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};

/** Gem, bust or neither (about one in twenty each), and by how many OVR points. Transfers: neither. */
export function surpriseOf(p: { id: number; fcs?: string }): { kind: 'gem' | 'bust' | null; ovr: number } {
  if (p.id > 0 || p.fcs) return { kind: null, ovr: 0 };
  const r = hash(p.id, 1);
  const size = 5 + Math.floor(hash(p.id, 2) * 6); // 5-10 OVR points
  return r < 0.05 ? { kind: 'gem', ovr: size } : r < 0.1 ? { kind: 'bust', ovr: size } : { kind: null, ovr: 0 };
}

/** The ratings of his group that the card and the list show (Weight aside). */
export const shownAttrs = (attrs: Attr[]) => attrs.filter((a) => a !== 'Weight');

/**
 * His estimated ratings (raw values, like DPlayer.ratings): each rating a point off, a couple of them 2-5 points off
 * (in the game's points); a gem's or bust's estimates are moved together so they add up to an OVR off by his surprise.
 */
export function estimatedRatings(p: { id: number; fcs?: string; player: DPlayer }, attrs: Attr[]): Ratings {
  const role = roleOfPos(p.player.pos);
  const shown = shownAttrs(attrs);
  if (p.id > 0 || p.fcs) return p.player.ratings;
  const big = new Set([Math.floor(hash(p.id, 3) * shown.length), Math.floor(hash(p.id, 4) * shown.length)]);
  const out: Ratings = { ...p.player.ratings };
  const sp = surpriseOf(p);
  // A gem looks worse than he is, a bust better: the ratings that make his OVR move together.
  // Only the ratings in his OVR carry a gem's or bust's shift.
  const f = (ratingScaleIsV8() ? OVR_FORMULAS_V8 : OVR_FORMULAS)[role];
  const shift = (bias: number) => {
    shown.forEach((a, i) => {
      const sign = hash(p.id, 10 + i) < 0.5 ? -1 : 1;
      const off = big.has(i) ? 2 + Math.floor(hash(p.id, 20 + i) * 4) : 1;
      const c = toScale(p.player.ratings[a] ?? 0, a, role) + sign * off + (f?.weights[a] ? bias : 0);
      out[a] = fromScale(Math.max(0, Math.min(99, c)), a, role);
    });
  };
  if (!sp.kind) { shift(0); return out; }
  // Find the bias that puts the estimated OVR about sp.ovr points away from the true one.
  const target = p.player.ovr + (sp.kind === 'gem' ? -sp.ovr : sp.ovr);
  let lo = -30, hi = 30;
  for (let k = 0; k < 18; k++) {
    const mid = (lo + hi) / 2;
    shift(mid);
    const o = ovrAt(out, role);
    if (o < target) lo = mid; else hi = mid;
  }
  shift((lo + hi) / 2);
  return out;
}

/** Which of his ratings the first scouting reveals: half of them, picked from his ID. */
export function firstHalf(id: number, attrs: Attr[]): Set<Attr> {
  const shown = shownAttrs(attrs);
  const order = shown.map((a, i) => ({ a, r: hash(id, 40 + i) })).sort((x, y) => x.r - y.r);
  return new Set(order.slice(0, Math.ceil(shown.length / 2)).map((x) => x.a));
}

/** A rating as the team sees it at a scouting level: the true number once revealed, else the estimate. */
export function seenRating(p: { id: number; fcs?: string; player: DPlayer }, a: Attr, attrs: Attr[], level: number, est: Ratings): { value: number; known: boolean } {
  const role = roleOfPos(p.player.pos);
  const known = level >= 2 || (level >= 1 && firstHalf(p.id, attrs).has(a));
  return { value: shownAt((known ? p.player.ratings : est)[a] ?? 0, a, role), known };
}

/** The OVR his estimates add up to (what a school sees before scouting him in full). */
export const estimatedOvr = (p: { id: number; fcs?: string; player: DPlayer }, attrs: Attr[]) => ovrAt(estimatedRatings(p, attrs), roleOfPos(p.player.pos));

/** A position's ratings as the game lists them. */
export const attrsOfPos = (pos: string): Attr[] => GROUP_COLUMNS[GROUP_OF_ROLE[roleOfPos(pos)] ?? 'QB'];

/** What his estimates add up to, for the computer's schools (cached per player). */
const estCache = new WeakMap<DPlayer, number>();
export function estOvrOf(p: { id: number; fcs?: string; player: DPlayer }): number {
  let v = estCache.get(p.player);
  if (v === undefined) { v = estimatedOvr(p, attrsOfPos(p.player.pos)); estCache.set(p.player, v); }
  return v;
}

/**
 * His ratings moved so his OVR changes by about `delta` (a gem's true ratings above what his class rank shows, a
 * bust's below): the ratings in his OVR shift together, on the game's scale.
 */
export function shiftOvr(pl: DPlayer, delta: number): DPlayer {
  const role = roleOfPos(pl.pos);
  const f = (ratingScaleIsV8() ? OVR_FORMULAS_V8 : OVR_FORMULAS)[role];
  const target = pl.ovr + delta;
  const at = (bias: number) => {
    const out: Ratings = { ...pl.ratings };
    for (const a of shownAttrs(attrsOfPos(pl.pos))) if (f?.weights[a]) out[a] = fromScale(Math.max(0, Math.min(99, toScale(pl.ratings[a] ?? 0, a, role) + bias)), a, role);
    return out;
  };
  let lo = -30, hi = 30;
  for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; if (ovrAt(at(mid), role) < target) lo = mid; else hi = mid; }
  const ratings = at((lo + hi) / 2);
  return { ...pl, ratings, ovr: ovrAt(ratings, role) };
}
