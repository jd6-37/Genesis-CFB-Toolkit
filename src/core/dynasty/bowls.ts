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
//
// During the season a team "has 6 wins" when it has them, or is at .500 or better and can still get there.

import { BOWLS_1994, bowlWeek, standings, type SeasonView } from './derive';
import type { Dynasty } from './model';

const [SEC, B10, ACC, B8, SWC, P10, BE, WAC, MAC, BW] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
type Slot = { kind: 'champ'; conf: number } | { kind: 'best'; confs: number[] } | { kind: 'alliance' } | { kind: 'runnerUp'; conf: number };
const ch = (conf: number): Slot => ({ kind: 'champ', conf });
const mk = (...confs: number[]): Slot => ({ kind: 'best', confs });
/** bowls94.py's SPEC after the Rose and the coalition: (bowl, slot 1 = home, slot 2). */
const SPEC: [number, Slot, Slot][] = [
  [5, { kind: 'runnerUp', conf: SEC }, mk(B10)],
  [6, ch(WAC), mk(B10)],
  [18, ch(BW), ch(MAC)],
  [7, mk(SEC), mk(ACC, BE)],
  [8, mk(ACC), mk(SEC)],
  [9, mk(SWC), mk(ACC, BE, B8)],
  [10, mk(B10), mk(ACC)],
  [11, mk(WAC), mk(P10)],
  [12, mk(SWC), mk(P10)],
  [13, mk(WAC), mk(B8)],
  [14, mk(B8), mk(...ALL)],
  [15, mk(SEC), mk(BE)],
  [16, { kind: 'alliance' }, mk(B10)],
  [17, mk(...ALL), mk(...ALL)],
];
/** The Liberty Bowl's side: the independents that formed Conference USA (bowls94.py's ALLIANCE). */
const ALLIANCE = ['East Carolina', 'Southern Miss', 'Memphis', 'Tulane', 'Louisville'];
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
  if (!project && set.length >= BOWLS_1994.length && set.every((g) => g.visitor !== null && g.home !== null)) {
    return { games: BOWLS_1994.map((bowl, k) => ({ bowl, home: set[k].home, visitor: set[k].visitor })), final: true, early: false };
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
  const byName = (school: string) => d.teams.find((t) => t.school === school)?.index ?? -1;
  const alliance = ALLIANCE.map(byName).filter((t) => t >= 0);
  const slot = (s: Slot): number => {
    if (s.kind === 'champ') return champ(s.conf);
    if (s.kind === 'runnerUp') { const t = titleResult(v, s.conf, bw)?.loser; return t !== undefined && elig(t) ? take(t) : bestAny([s.conf]); }
    return s.kind === 'alliance' ? bestAny([], alliance) : bestAny(s.confs);
  };
  const games: BowlGame[] = BOWLS_1994.map((bowl) => ({ bowl, home: null, visitor: null }));
  const put = (k: number, home: number, visitor: number) => { games[k] = { bowl: BOWLS_1994[k], home: home >= 0 ? home : null, visitor: visitor >= 0 ? visitor : null }; };
  const rk = (t: number) => (t >= 0 ? v.rank[t] : Infinity);

  { const home = champ(B10); put(0, home, champ(P10)); }       // Rose
  // The coalition.
  const hosts = [champ(B8), champ(SEC), champ(SWC)];            // Orange, Sugar, Cotton
  let pool: number[] = [];
  for (const t of [champ(ACC), champ(BE)]) if (t >= 0) pool.push(t);
  const nd = byName('Notre Dame');
  if (nd >= 0 && elig(nd)) pool.push(take(nd));
  const p10 = standings(v, P10)[1]?.team;
  while (pool.length < 5) {
    const t = bestAny([SEC, ACC, B8, SWC, BE], p10 !== undefined ? [p10] : []);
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
    put(h + 1, hosts[h], pool[k] ?? -1);
  }
  put(4, fiesta[0], fiesta[1]);
  for (const [k, a, b] of SPEC) { const home = slot(a); put(k, home, slot(b)); }
  return { games, final: false, early };
}

/** The bowl a team is in (its index in the picture's games), or -1. */
export const bowlOfTeam = (p: BowlPicture, team: number): number => p.games.findIndex((g) => g.home === team || g.visitor === team);
