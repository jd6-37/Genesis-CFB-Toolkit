// A 1994 dynasty's bowls as its user may set them (user, 2026-12-03: "let's build the bowl editor … we can change
// the name of a bowl, and we can change the tie-ins"; the rotate box: "sounds good. Let's do it").
//
// The 19 bowls stay 19. What can change is what the ROM keeps as data (bowls94.py; claude.ai project handoff H-073):
//   - a bowl's name (16 characters);
//   - for the 15 bowls outside the top four: each side's rule (a conference's champion, its title game's loser, the
//     best-ranked team left of some conferences, or the best of the team list), and the order the bowls choose in;
//   - for the top four (Orange, Sugar, Cotton, Fiesta): the three host conferences and the pool (two champions, a
//     runner-up, and the conferences the rest come from). Notre Dame's place and the No. 1 against No. 2 rule stay;
//   - home and visitor exchanged every year (`rotate`: nextBowls flips `swap` when the next season is made).
// The bowls choose in turn and a team goes once, so an earlier bowl takes a team before a later one can.
//
// A season keeps its own bowls (DSeason.bowls; absent: the 1994 bowls), so history shows each season's names.
// The editor needs a 1994 build that carries the tables (BOWL_EDITOR_FROM; bowlRom.ts writes them).

import { ALLOWED, INDEPENDENT, NAME_CHARS } from '../seasonWide';
import { BOWL_ROM_NAMES, bowlLabel } from './derive';

export { BOWL_ROM_NAMES, bowlLabel };
import { editionOf } from './edition';
import type { BowlRow, BowlSetup, BowlSide, Dynasty, DSeason } from './model';

export const BOWL_NAME_LEN = 16;
export const BOWL_LIST_MAX = 15;
/** The top bowls' numbers: the three hosts' bowls, then the pool's own. */
export const TOP_BOWLS = [1, 2, 3, 4];
/** The Liberty Bowl's list in 1994: the independents that formed Conference USA (bowls94.py's ALLIANCE). */
const ALLIANCE = ['East Carolina', 'Southern Miss', 'Memphis', 'Tulane', 'Louisville'];
const ANYONE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ch = (conf: number): BowlSide => ({ kind: 'champ', conf });
const nx = (...confs: number[]): BowlSide => ({ kind: 'next', confs: confs.sort((a, b) => a - b) });

/**
 * The first 1994 build (serial) whose manifest gives the bowl tables (H-073): v2.2.0-rc.17. On an older build the
 * editor is off and every season plays the 1994 bowls. (Null would switch the editor off everywhere.)
 */
export const BOWL_EDITOR_FROM: number | null = 142;

/** The 1994 bowls (bowls94.py's SPEC and COAL; conferences by their place in the list). */
export function defaultBowls(d: Dynasty): BowlSetup {
  const [SEC, B10, ACC, B8, SWC, P10, BE, WAC, MAC, BW] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  return {
    names: BOWL_ROM_NAMES.slice(),
    rows: [
      { bowl: 0, first: ch(B10), second: ch(P10) },
      { bowl: 5, first: { kind: 'loser', conf: SEC }, second: nx(B10) },
      { bowl: 6, first: ch(WAC), second: nx(B10) },
      { bowl: 18, first: ch(BW), second: ch(MAC) },
      { bowl: 7, first: nx(SEC), second: nx(ACC, BE) },
      { bowl: 8, first: nx(ACC), second: nx(SEC) },
      { bowl: 9, first: nx(SWC), second: nx(ACC, BE, B8) },
      { bowl: 10, first: nx(B10), second: nx(ACC) },
      { bowl: 11, first: nx(WAC), second: nx(P10) },
      { bowl: 12, first: nx(SWC), second: nx(P10) },
      { bowl: 13, first: nx(WAC), second: nx(B8) },
      { bowl: 14, first: nx(B8), second: nx(...ANYONE) },
      { bowl: 15, first: nx(SEC), second: nx(BE) },
      { bowl: 16, first: { kind: 'list' }, second: nx(B10) },
      { bowl: 17, first: nx(...ANYONE), second: nx(...ANYONE) },
    ],
    top: { hosts: [B8, SEC, SWC], champs: [ACC, BE], runnerUp: P10, confs: [SEC, ACC, B8, SWC, BE] },
    list: ALLIANCE.map((n) => d.teams.find((t) => t.school === n)?.index ?? -1).filter((t) => t >= 0),
  };
}

/** A season's bowls: its own, else the 1994 bowls. */
export const bowlsOf = (d: Dynasty, s: DSeason): BowlSetup => s.bowls ?? defaultBowls(d);

/** The place a row chooses at, from 1: the first row, then the top four, then the rest. */
export const choosesAt = (row: number) => (row === 0 ? 1 : row + TOP_BOWLS.length + 1);
export const homeOf = (r: BowlRow) => (r.swap ? r.second : r.first);
export const visitorOf = (r: BowlRow) => (r.swap ? r.first : r.second);
export const isAnyone = (s: BowlSide) => s.kind === 'next' && ANYONE.every((c) => s.confs.includes(c));
export const anyone = (): BowlSide => nx(...ANYONE);

const sideKey = (s: BowlSide) => (s.kind === 'next' ? `n${[...s.confs].sort((a, b) => a - b).join('.')}` : s.kind === 'list' ? 'l' : `${s.kind[0]}${s.conf}`);
const key = (b: BowlSetup, rotate: boolean) => JSON.stringify([
  b.names.map((n) => n.trim()), b.rows.map((r) => [r.bowl, sideKey(r.first), sideKey(r.second), !!r.swap, rotate && !!r.rotate]),
  b.top.hosts, b.top.champs, b.top.runnerUp, [...b.top.confs].sort((x, y) => x - y), !!b.top.swap, rotate && !!b.top.rotate, b.list,
]);
/** Anything differs. `rotate` false: the rotate boxes don't count (they are the app's own, not in the ROM). */
export const bowlsChanged = (a: BowlSetup, b: BowlSetup, rotate = true) => key(a, rotate) !== key(b, rotate);
/** The bowls (by number; the top four as 1) that differ between two setups, for the editor's count and outlines. */
export function changedBowls(a: BowlSetup, b: BowlSetup): number[] {
  const out: number[] = [];
  const row = (s: BowlSetup, k: number) => { const r = s.rows.find((x) => x.bowl === k); return r ? JSON.stringify([s.rows.indexOf(r), sideKey(r.first), sideKey(r.second), !!r.swap, !!r.rotate]) : ''; };
  const topKey = (s: BowlSetup) => JSON.stringify([s.top.hosts, s.top.champs, s.top.runnerUp, [...s.top.confs].sort((x, y) => x - y), !!s.top.swap, !!s.top.rotate]);
  for (let k = 0; k < BOWL_ROM_NAMES.length; k++) {
    const name = (a.names[k] ?? '').trim() !== (b.names[k] ?? '').trim();
    if (TOP_BOWLS.includes(k)) { if (name || (k === 1 && topKey(a) !== topKey(b))) out.push(k); }
    else if (name || row(a, k) !== row(b, k) || (sideKey(a.rows.find((x) => x.bowl === k)?.first ?? { kind: 'list' }) === 'l' && String(a.list) !== String(b.list))) out.push(k);
  }
  return out;
}

/** Why these bowls can't be used; empty if they can. */
export function bowlIssues(d: Dynasty, b: BowlSetup): string[] {
  const out: string[] = [];
  const nb = BOWL_ROM_NAMES.length;
  if (b.names.length !== nb) return ['The bowl list has the wrong number of bowls.'];
  b.names.forEach((n, k) => {
    const label = n.trim() || `Bowl ${k + 1}`;
    if (!n.trim()) out.push(`Bowl ${k + 1} needs a name.`);
    if (n.length > BOWL_NAME_LEN) out.push(`${label}: names can have at most ${BOWL_NAME_LEN} characters.`);
    if (!ALLOWED.test(n)) out.push(`${label}: the game can only show ${NAME_CHARS}.`);
  });
  const want = Array.from({ length: nb }, (_, k) => k).filter((k) => !TOP_BOWLS.includes(k));
  if (b.rows.length !== want.length || want.some((k) => b.rows.filter((r) => r.bowl === k).length !== 1)) return [...out, 'Every bowl has to be in the list once.'];
  const conf = (c: number) => Number.isInteger(c) && c >= 0 && c < INDEPENDENT;
  const side = (s: BowlSide, label: string) => {
    if ((s.kind === 'champ' || s.kind === 'loser') && !conf(s.conf)) out.push(`${label}: pick a conference.`);
    if (s.kind === 'next' && (!s.confs.length || s.confs.some((c) => !(Number.isInteger(c) && c >= 0 && c <= INDEPENDENT)))) out.push(`${label}: pick at least one conference.`);
    if (s.kind === 'list' && !b.list.length) out.push(`${label}: the team list is empty.`);
  };
  for (const r of b.rows) { const n = b.names[r.bowl].trim() || `Bowl ${r.bowl + 1}`; side(homeOf(r), `${n}, home`); side(visitorOf(r), `${n}, visitor`); }
  if (![...b.top.hosts, ...b.top.champs, b.top.runnerUp].every(conf)) out.push('The top bowls: pick a conference for every host and pool place.');
  if (!b.top.confs.length || b.top.confs.some((c) => !(Number.isInteger(c) && c >= 0 && c <= INDEPENDENT))) out.push('The top bowls: the pool needs at least one conference.');
  if (b.list.length > BOWL_LIST_MAX) out.push(`The team list can have at most ${BOWL_LIST_MAX} teams.`);
  if (b.list.some((t) => !(Number.isInteger(t) && t >= 0 && t < d.teams.length)) || new Set(b.list).size !== b.list.length) out.push('The team list is not valid.');
  return out;
}

/** Whether this dynasty's bowls can be edited at all: a 1994 dynasty on a build that carries the bowl tables. */
export function bowlEditorOn(d: Dynasty, from: number | null = BOWL_EDITOR_FROM): boolean {
  if (editionOf(d).postseason !== 'bowls' || from === null) return false;
  // The dynasty's ROM as last seen: the newest season that recorded its build (creation, then each ROM download).
  const serial = [...d.seasons].reverse().find((s) => s.romBuild)?.romBuild?.serial;
  return serial !== undefined && serial >= from;
}

/** Why the newest season's bowls can't be changed now, or null (as the conferences: confLock). */
export function bowlLock(d: Dynasty): string | null {
  const s = d.seasons[d.seasons.length - 1];
  if (s.index === 0 && !d.seasonOneRom) return "The first season's bowls are the ROM's. They can be changed in the offseason, before the next season.";
  if (s.imports.length) return `The ${s.year} season has started: its bowls are set. They can be changed in the next offseason.`;
  return null;
}

/** Sets the newest season's bowls. After a ROM download, the ROM has to be written again. */
export function setBowls(d: Dynasty, next: BowlSetup): Dynasty {
  const lock = bowlLock(d);
  if (lock) throw new Error(lock);
  const issues = bowlIssues(d, next);
  if (issues.length) throw new Error(issues[0]);
  const s = d.seasons[d.seasons.length - 1];
  if (!bowlsChanged(bowlsOf(d, s), next)) return d;
  const bowls: BowlSetup = { ...next, names: next.names.map((n) => n.trim()) };
  const season: DSeason = {
    ...s,
    bowls,
    ...(s.romDownloaded ? { lineupEdited: true, rosterVersion: s.lineupEdited ? s.rosterVersion ?? 1 : (s.rosterVersion ?? 1) + 1 } : {}),
  };
  if (!bowlsChanged(defaultBowls(d), bowls)) delete season.bowls;
  return { ...d, seasons: [...d.seasons.slice(0, -1), season] };
}

/** The next season's bowls: the same, with home and visitor exchanged where they rotate. */
export function nextBowls(b: BowlSetup): BowlSetup {
  return {
    names: b.names.slice(),
    rows: b.rows.map((r) => ({ ...r, ...(r.rotate ? { swap: !r.swap } : {}) })),
    top: { ...b.top, hosts: [...b.top.hosts], champs: [...b.top.champs], confs: b.top.confs.slice(), ...(b.top.rotate ? { swap: !b.top.swap } : {}) },
    list: b.list.slice(),
  };
}

/** Where a conference's champion goes (the conference cards' tag): a bowl's name, the top bowls' pool, or null. */
export function bowlTieOf(b: BowlSetup, conf: number): string | null {
  const h = b.top.hosts.indexOf(conf);
  const row = b.rows.find((r) => (r.first.kind === 'champ' && r.first.conf === conf) || (r.second.kind === 'champ' && r.second.conf === conf));
  const first = b.rows[0];
  if (first && row === first) return bowlLabel(b, first.bowl);
  if (h >= 0) return bowlLabel(b, TOP_BOWLS[h]);
  if (b.top.champs.includes(conf)) return 'Bowl Coalition';
  return row ? bowlLabel(b, row.bowl) : null;
}
