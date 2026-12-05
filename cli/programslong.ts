// Teams that come and go over six simulated seasons, with the coaching carousel on (programs.ts, H-080): every
// season the offseason replaces or brings back teams, with each coach choice and head-coach choice, and the dynasty
// stays consistent: one head coach per team, no away coach or player on a team, history by program, each season's
// ROM with that season's teams. npm run test:programs-long -- ELEVATED_2026_138 (or the 1994 edition).
import { readFileSync } from 'node:fs';
import { loadRom, newDynasty, playSeason, runOffseason } from './dynastysim';
import { bringBack, incomingOf, poolCoaches, programSummary, replaceTeam, uniformsOf } from '../src/core/dynasty/programs';
import { idIn, seasonTeams, teamOf } from '../src/core/dynasty/programIds';
import { teamHistory, champions } from '../src/core/dynasty/derive';
import { trophyRoom } from '../src/core/dynasty/trophyRoom';
import { careerRecords, teamRecords } from '../src/core/dynasty/records';
import { RECORD_STATS } from '../src/core/dynasty/derive';
import { withCoaches } from '../src/core/dynasty/coaches';
import type { CoachData } from '../src/core/dynasty/coachData';
import { seasonRom, withSeasonTeams } from '../src/core/dynasty/offseason';
import { seasonReports } from '../src/core/dynasty/walshStore';
import { parseBw95 } from '../src/core/bw95';
import { teamFromBw } from '../src/core/designer/team';
import type { Dynasty } from '../src/core/dynasty/model';

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log('FAIL', what); } };

const rom = await loadRom(process.argv[2]);
const n = parseBw95(rom, 200).length;
const ed = n > 120 ? '2026' : '1994';
let d: Dynasty = withCoaches(newDynasty(rom, 21), JSON.parse(readFileSync(`public/data/coaches-${ed}.json`, 'utf8')) as CoachData);
const teams = d.teams.length;
const base = parseBw95(rom, teams);
const made = (k: number) => ({ ...teamFromBw(base[(k * 7) % teams]), school: `Custom ${String.fromCharCode(65 + k)}`, nickname: 'Testers', city: 'Testville' });

function consistent(label: string) {
  const heads = new Map<number, number>();
  for (const c of d.coaches ?? []) if (c.status === 'coach' && c.team !== null) heads.set(c.team, (heads.get(c.team) ?? 0) + 1);
  ok([...heads.values()].every((v) => v === 1), `${label}: no team has two head coaches`);
  ok((d.coaches ?? []).every((c) => c.status !== 'away' || (c.team === null && d.away?.some((a) => a.id === c.awayWith))), `${label}: away coaches belong to an away team`);
  ok(d.players.every((p) => p.status !== 'away' || (p.team === null && d.away?.some((a) => a.id === p.awayWith))), `${label}: away players belong to an away team`);
  ok(d.players.every((p) => p.status !== 'active' || (p.team !== null && p.team < teams)), `${label}: active players are on a team in the game`);
  const ids = new Set([...d.teams.map((t) => t.index), ...(d.away ?? []).map((a) => a.id)]);
  for (const s of d.seasons) for (let i = 0; i < teams; i++) if (!ids.has(idIn(s, i))) { ok(false, `${label}: season ${s.year} slot ${i} has an unknown team`); break; }
  ok(champions(d).every((c) => ids.has(c.team)), `${label}: champions are programs`);
  ok(careerRecords(d, RECORD_STATS[0]).every((r) => ids.has(r.team)), `${label}: career records name programs`);
  const room = trophyRoom(d);
  ok(room.items.every((i) => ids.has(i.team)), `${label}: trophy room names programs`);
  for (const a of d.away ?? []) ok(teamHistory(d, a.id).length === d.seasons.length && teamRecords(d, a.id).every((l) => l.list.every((e) => e.team === a.id)), `${label}: ${a.team.school}'s history and records are its own`);
  const counts = d.teams.map((t) => d.players.filter((p) => p.team === t.index && p.status === 'active').length);
  ok(Math.min(...counts) >= 40, `${label}: every team has a full roster (smallest ${Math.min(...counts)})`);
}

const year0 = d.seasons[0].year;
d = playSeason(d, rom, 1);
// 1: A replaces slot 10; its coach stays with the school; a created head coach
d = runOffseason(d, 101, { beforeDepth: (x) => replaceTeam(x, 10, incomingOf(made(0)), { coach: 'stay', strength: 70, seed: 1, headCoach: { kind: 'create', name: 'Ann Alpha', age: 45, ratings: { passing: 70, running: 70, defense: 70, recruiting: 70, development: 70 } } }) });
consistent('after season 1');
const away10 = d.away!.find((a) => a.slot === 10)!;
d = playSeason(d, rom, 2);
// 2: B replaces slot 20 (coach to the pool, a pool pick); slot 10's old team back in slot 30, a year older
d = runOffseason(d, 102, { beforeDepth: (x) => {
  const pick = poolCoaches(x).at(-1)!;
  const y = replaceTeam(x, 20, incomingOf(made(1)), { coach: 'pool', strength: 30, seed: 2, headCoach: { kind: 'pool', id: pick.id } });
  return bringBack(y, away10.id, 30, { roster: 'aged', strength: 50, seed: 3, coach: 'stay' });
} });
consistent('after season 2');
ok(d.teams[30].school === away10.team.school, `${away10.team.school} is back in 30`);
const c10 = d.coaches!.find((c) => c.id === away10.coach);
ok(!!c10 && c10.team === 30 && c10.status === 'coach', `its coach came back with it (${c10?.name} ${c10?.status} ${c10?.team} awayWith ${c10?.awayWith}; away coach ${away10.coach})`);
d = playSeason(d, rom, 3);
// 3: custom A (slot 10) out, slot 30's displaced team back in its own slot 10, new roster
const away30 = d.away!.find((a) => a.slot === 30)!;
d = runOffseason(d, 103, { beforeDepth: (x) => bringBack(x, away30.id, 10, { roster: 'new', strength: 80, seed: 4, coach: 'pool' }) });
consistent('after season 3');
ok(d.away!.some((a) => a.team.school === 'Custom A') && d.teams[10].school === away30.team.school, 'custom A out, the team from 30 in 10');
d = playSeason(d, rom, 4);
// 4: custom A back in slot 50 (as it was), with a created coach
const awayA = d.away!.find((a) => a.team.school === 'Custom A')!;
d = runOffseason(d, 104, { beforeDepth: (x) => bringBack(x, awayA.id, 50, { roster: 'asWas', strength: 50, seed: 5, coach: 'pool', headCoach: { kind: 'create', name: 'Abe Again', age: 50, ratings: { passing: 60, running: 60, defense: 60, recruiting: 60, development: 60 } } }) });
consistent('after season 4');
const ha = teamHistory(d, 50);
ok(ha.map((h) => (h.away ? 'x' : 'o')).join('') === 'xoooxo'.slice(0, d.seasons.length).replace(/./g, (c, i) => (i === 0 ? 'x' : i <= 2 ? 'o' : i === 3 ? 'x' : 'o')), `Custom A's history: away, in, in, away, in (${ha.map((h) => (h.away ? 'x' : 'o')).join('')})`);
d = playSeason(d, rom, 5);
consistent('after season 5');

// every season's ROM has that season's teams, and its reports name its new teams
for (const s of d.seasons) {
  const r = parseBw95(withSeasonTeams(d, s, rom), teams);
  const names = seasonTeams(d, s);
  const bad = r.filter((t, i) => t.school !== names[i].school).map((t) => t.school);
  ok(!bad.length, `season ${s.year}: the ROM's teams are the season's (${bad.slice(0, 3).join(', ')})`);
}
for (const s of d.seasons.slice(1)) {
  const reps = seasonReports(d, s);
  if (!reps) continue;
  for (let i = 0; i < teams; i++) {
    const prev = d.seasons[s.index - 1];
    if (idIn(prev, i) === idIn(s, i)) continue;
    ok(/joins|debut|new to|back in|returns to/.test(reps[i].report.offense) && reps[i].report.offense.includes(teamOf(d, idIn(s, i)).school), `season ${s.year}: slot ${i}'s report is a new team's`);
  }
}
const last = d.seasons.at(-1)!;
const rr = seasonRom(d, last, rom);
ok(rr.length === rom.length, 'the last season\'s ROM builds');
ok(programSummary(d, 50).seasons >= 3, 'Custom A has its seasons');
void year0; void uniformsOf;
console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
