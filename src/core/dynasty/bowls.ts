// The bowl picture of a 1994 dynasty's season (user, 2026-12-02: bowl projections during the season): which teams the
// 19 bowls would invite as things stand, and once the game has set its bowl week, the real lineup.
//
// The projection mirrors the 1994 ROM's own invitations (bowls94.py's BOWLSET, the claude.ai project's
// `claude/tools/bowls94.py`), the way playoffPicture mirrors the 2026 ROM's CFPSET, so what the app shows the week
// before the bowls is what the game then does:
//   - A team needs 6 wins and one invitation at most. A conference's champion is its title game's winner, else the
//     first of its standings; if he can't go, the conference's best-ranked team that can.
//   - Rose: Big Ten champion against the Pac-10 champion.
//   - The Bowl Coalition: the Big Eight, SEC and SWC champions host the Orange, Sugar and Cotton. The pool of five is
//     the ACC champion, the Big East champion, Notre Dame, then the best-ranked teams left of the SEC, ACC, Big Eight,
//     SWC and Big East and the Pac-10's runner-up. No. 1 and No. 2 both in the pool: they meet in the Fiesta. Else
//     Notre Dame goes to the Fiesta (against the pool's fourth), or the pool's last two do. The best-ranked host gets
//     the best-ranked pool team left, and so on.
//   - Then the other bowls in the ROM's order, each slot the best-ranked team left of its conferences.
//   - An empty slot takes the best-ranked team with 6 wins of any conference; once none is left, the best-ranked team
//     whatever its record (and, as in the ROM, the record no longer counts for the slots after it).
// Conferences are the ROM's by their place in the list (0 SEC, 1 Big Ten, 2 ACC, 3 Big Eight, 4 SWC, 5 Pac-10,
// 6 Big East, 7 WAC, 8 MAC, 9 Big West, 10 Independents), not by name: an edited conference keeps its bowls.
// The rules above are the 1994 bowls. A season whose bowls were edited (bowlSetup.ts) is projected the same way from
// its own table: its names, each side's rule, the order, the top bowls' conferences, and home and visitor exchanged
// where a bowl says so.
//
// During the season a team "has 6 wins" when it has them, or is at .500 or better and can still get there.

import { bowlsOf } from './bowlSetup';
import { BOWLS_1994, bowlLabel, bowlWeek, standings, type SeasonView } from './derive';
import type { BowlSide, Dynasty } from './model';

const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MIN_WINS = 6;

export interface BowlGame { bowl: string; home: number | null; visitor: number | null }
export interface BowlPicture {
  /** The 19 bowls in the game's order (Rose first). */
  games: BowlGame[];
  /** The game has set its bowl week: this is the real lineup. */
  final: boolean;
  /** A projection made before every team has played its regular season. */
  early: boolean;
}

/** A conference's title game in this season, if it has been played: winner and loser. */
function titleResult(v: SeasonView, conf: number, bw: number): { winner: number; loser: number } | null {
  for (const g of v.games) {
    if (g.week <= v.lastRegularWeek || g.week >= bw || g.visitor === null || g.home === null || g.vs === null || g.hs === null) continue;
    if (v.season.conf[g.visitor] !== conf || v.season.conf[g.home] !== conf) continue;
    return g.vs > g.hs ? { winner: g.visitor, loser: g.home } : { winner: g.home, loser: g.visitor };
  }
  return null;
}

/**
 * The bowl picture; null for a season without bowls (2026, Postseason "None", or before the season's first import).
 * `project` skips the save's own lineup (tests: the projection against what the game did).
 */
export function bowlPicture(d: Dynasty, v: SeasonView, project = false): BowlPicture | null {
  const bw = bowlWeek(v);
  if (!v.bowls || bw < 0) return null;
  const set = v.games.filter((g) => g.week === bw);
  const setup = bowlsOf(d, v.season);
  const name = (k: number) => bowlLabel(setup, k);
  if (!project && set.length >= BOWLS_1994.length && set.every((g) => g.visitor !== null && g.home !== null)) {
    return { games: BOWLS_1994.map((_, k) => ({ bowl: name(k), home: set[k].home, visitor: set[k].visitor })), final: true, early: false };
  }
  const n = d.teams.length, conf = v.season.conf;
  const left = Array.from({ length: n }, () => 0);
  for (const g of v.games) if (g.week <= v.lastRegularWeek && g.vs === null && g.visitor !== null && g.home !== null) { left[g.visitor]++; left[g.home]++; }
  const early = left.some((x) => x > 0);
  const enough = (t: number) => { const r = v.records[t]; return r.w >= MIN_WINS || (left[t] > 0 && r.w >= r.l && r.w + left[t] >= MIN_WINS); };
  const used = new Set<number>();
  let anyRecord = false;                                        // the ROM's MINW cleared: no team with 6 wins is left
  const elig = (t: number) => !used.has(t) && (anyRecord || enough(t));
  const best = (confs: number[], extra: number[] = []): number => {
    let pick = -1;
    for (let t = 0; t < n; t++) if ((confs.includes(conf[t]) || extra.includes(t)) && elig(t) && (pick < 0 || v.rank[t] < v.rank[pick])) pick = t;
    return pick;
  };
  const take = (t: number) => { if (t >= 0) used.add(t); return t; };
  const bestAny = (confs: number[], extra: number[] = []): number => {
    let t = best(confs, extra);
    if (t < 0) t = best(ALL);
    if (t < 0) { anyRecord = true; t = best(ALL); }
    return take(t);
  };
  const champ = (c: number): number => {
    const t = titleResult(v, c, bw)?.winner ?? standings(v, c)[0]?.team;
    return t !== undefined && elig(t) ? take(t) : bestAny([c]);
  };
  const nd = d.teams.find((t) => t.school === 'Notre Dame')?.index ?? -1;
  const slot = (s: BowlSide): number => {
    if (s.kind === 'champ') return champ(s.conf);
    if (s.kind === 'loser') { const t = titleResult(v, s.conf, bw)?.loser; return t !== undefined && elig(t) ? take(t) : bestAny([s.conf]); }
    return s.kind === 'list' ? bestAny([], setup.list) : bestAny(s.confs);
  };
  const games: BowlGame[] = BOWLS_1994.map((_, k) => ({ bowl: name(k), home: null, visitor: null }));
  const put = (k: number, home: number, visitor: number, swap = false) => {
    const [h, a] = swap ? [visitor, home] : [home, visitor];
    games[k] = { bowl: name(k), home: h >= 0 ? h : null, visitor: a >= 0 ? a : null };
  };
  const rk = (t: number) => (t >= 0 ? v.rank[t] : Infinity);
  const row = (k: number) => { const r = setup.rows[k]; const home = slot(r.first); put(r.bowl, home, slot(r.second), r.swap); };

  row(0);                                                       // 1994: the Rose
  // The top bowls (1994: the Bowl Coalition).
  const top = setup.top;
  const hosts = top.hosts.map((c) => champ(c));                 // 1994: Orange, Sugar, Cotton
  let pool: number[] = [];
  for (const t of top.champs.map((c) => champ(c))) if (t >= 0) pool.push(t);
  if (nd >= 0 && elig(nd)) pool.push(take(nd));
  const ru = standings(v, top.runnerUp)[1]?.team;
  while (pool.length < 5) {
    const t = bestAny(top.confs, ru !== undefined ? [ru] : []);
    if (t < 0) break;
    pool.push(t);
  }
  pool.sort((a, b) => rk(a) - rk(b));
  let fiesta: [number, number];
  if (pool.length >= 2 && rk(pool[0]) === 1 && rk(pool[1]) === 2) { fiesta = [pool[0], pool[1]]; pool = pool.slice(2); }
  else if (pool.includes(nd)) { pool = pool.filter((t) => t !== nd); fiesta = [nd, pool[3] ?? -1]; }
  else fiesta = [pool[3] ?? -1, pool[4] ?? -1];
  const done = new Set<number>();
  for (let k = 0; k < 3; k++) {
    let h = -1;
    for (let i = 2; i >= 0; i--) if (!done.has(i) && (h < 0 || rk(hosts[i]) < rk(hosts[h]))) h = i;
    done.add(h);
    put(h + 1, hosts[h], pool[k] ?? -1, top.swap);
  }
  put(4, fiesta[0], fiesta[1], top.swap);
  for (let k = 1; k < setup.rows.length; k++) row(k);
  return { games, final: false, early };
}

/** The bowl a team is in (its index in the picture's games), or -1. */
export const bowlOfTeam = (p: BowlPicture, team: number): number => p.games.findIndex((g) => g.home === team || g.visitor === team);
