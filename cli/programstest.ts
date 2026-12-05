// Teams that come and go in a dynasty (src/core/dynasty/programs.ts, H-080): replace a team with a custom one between
// seasons, play on, bring the old team back in place of another, and check the history follows each program.
// npm run test:programs -- ELEVATED_2026_138
import { loadRom, newDynasty, playSeason, runOffseason } from './dynastysim';
import { AWAY_BASE, bringBack, idIn, incomingOf, poolCoaches, removeCustomAtSetup, replaceTeam, seasonTeams, slotIn, teamOf, uniformsOf } from '../src/core/dynasty/programs';
import { newTeamWalsh } from '../src/core/dynasty/walshNewTeam';
import { withCoaches } from '../src/core/dynasty/coaches';
import type { CoachData } from '../src/core/dynasty/coachData';
import { editionOfRom } from '../src/core/dynasty/edition';
import { readFileSync } from 'node:fs';
import { readReport } from '../src/core/walshReports';
import { seasonReports } from '../src/core/dynasty/walshStore';
import type { Dynasty } from '../src/core/dynasty/model';
import { champions, seasonRecords, RECORD_STATS, teamHistory } from '../src/core/dynasty/derive';
import { careerRecords, teamRecords } from '../src/core/dynasty/records';
import { trophyRoom } from '../src/core/dynasty/trophyRoom';
import { seasonRom, withSeasonTeams } from '../src/core/dynasty/offseason';
import { parseBw95 } from '../src/core/bw95';
import { teamFromBw } from '../src/core/designer/team';
import { artFromSprites, trimArt } from '../src/core/designer/art';

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log('FAIL', what); } };

const rom = await loadRom(process.argv[2]);
let d: Dynasty = newDynasty(rom, 7);
const A = 10, B = 20;
const nameA = d.teams[A].school, nameB = d.teams[B].school;
const rosterA = d.players.filter((p) => p.team === A && p.status === 'active').length;
const coachA = d.coaches?.find((c) => c.team === A)?.id;
d = playSeason(d, rom, 1);

// Season 1 offseason: a custom team takes A's place; A's coach goes with A.
const kit = { helmets: [[0x0e00, 0x0a00, 0x0eee]], dark: [], white: [], pants: [], whiteHome: true };
const custom = { ...teamFromBw(parseBw95(rom, 6)[5]), school: 'Alabama Tech', nickname: 'Comets', city: 'Huntsville', kit, offense: 'Shotgun', defense: '4-3' };
const uniA = uniformsOf(d, A);
d = runOffseason(d, 11, { beforeDepth: (x) => replaceTeam(x, A, { team: { ...x.teams[A], school: 'Alabama Tech', nickname: 'Comets' }, custom }, { coach: 'stay', strength: 60, seed: 3 }) });
ok(d.teams[A].school === 'Alabama Tech', 'the custom team holds the slot');
ok(d.away?.length === 1 && d.away[0].team.school === nameA, `${nameA} is out of the game`);
const awayA = d.away![0].id;
ok(awayA >= AWAY_BASE, 'away ids start at AWAY_BASE');
ok(idIn(d.seasons[0], A) === awayA, 'season 1 slot A belongs to the old team');
ok(seasonTeams(d, d.seasons[0])[A].school === nameA, 'season 1 shows the old name');
ok(slotIn(d, d.seasons[0], awayA) === A, 'the old team is found in season 1');
ok(slotIn(d, d.seasons[1], awayA) === null, 'the old team is not in season 2');
ok(d.players.filter((p) => p.status === 'away' && p.awayWith === awayA).length > 0, 'its players went with it');
const newRoster = d.players.filter((p) => p.team === A && p.status === 'active').length;
ok(Math.abs(newRoster - rosterA) <= 12, `the new roster is about the size of the old (${newRoster} vs ${rosterA})`);
if (coachA !== undefined) {
  const c = d.coaches!.find((x) => x.id === coachA)!;
  ok(c.status === 'away' && c.awayWith === awayA, 'the old coach left with his school');
  ok(d.coaches!.some((x) => x.team === A && x.status === 'coach'), 'the new team has a head coach');
}
ok(teamOf(d, awayA).school === nameA, 'teamOf finds the away team');
ok(!d.romUniforms || JSON.stringify(d.away![0].uniforms) === JSON.stringify(uniA), `${nameA}'s uniforms saved with it`);
ok(!d.romUniforms || (JSON.stringify(d.kitEdits?.[A]?.helmets) === JSON.stringify(kit.helmets) && d.whiteHome?.[A] === true && d.ownEdits?.[A]?.home.join() === custom.home.join()), 'the custom team wears its own uniforms');

{
  const reps = seasonReports(d, d.seasons[1]);
  const all = seasonReports(d, d.seasons[1]);
  ok(!!reps && /joins|debut|new to/.test(reps[A].report.offense) && reps[A].report.offense.includes('Alabama Tech'), `season 2: Alabama Tech's Walsh Report is a new team's (${reps?.[A].report.offense.slice(0, 70)})`);
  ok(!!all && all.every((r, t) => t === A || !/joins the FBS|FBS debut/.test(r.report.offense)), 'season 2: the other teams\' reports as before');
}
d = playSeason(d, rom, 2);
// Season 2 offseason: A comes back, in place of B, its players a season older.
d = runOffseason(d, 12, { beforeDepth: (x) => bringBack(x, awayA, B, { roster: 'aged', strength: 50, seed: 4, coach: 'pool' }) });
ok(d.teams[B].school === nameA, `${nameA} is back in B's slot`);
ok(d.away?.length === 1 && d.away[0].team.school === nameB, `${nameB} is out now`);
ok(slotIn(d, d.seasons[0], B) === A, `season 1: ${nameA}'s history follows it to its new slot`);
ok(seasonTeams(d, d.seasons[0])[A].school === nameA, 'season 1 still shows it by name');
ok(seasonTeams(d, d.seasons[1])[A].school === 'Alabama Tech', 'season 2 shows the custom team');
ok(seasonTeams(d, d.seasons[2])[B].school === nameA, 'season 3 has it in B');
ok(!d.players.some((p) => p.status === 'away' && p.awayWith === awayA), 'no player is left away with it');
const backRoster = d.players.filter((p) => p.team === B && p.status === 'active').length;
{
  const reps = seasonReports(d, d.seasons[2]);
  ok(!!reps && /back in|returns to/.test(reps[B].report.offense) && reps[B].report.offense.includes(nameA), `season 3: ${nameA} is back (${reps?.[B].report.offense.slice(0, 80)})`);
  ok(!!reps && !/joins|debut|back in|returns to/.test(reps[A].report.offense), 'season 3: Alabama Tech gets a regular report');
}
ok(backRoster > 40, `it has a full roster (${backRoster})`);
ok(!d.romUniforms || JSON.stringify(uniformsOf(d, B)) === JSON.stringify(uniA), `${nameA} wears its own uniforms in B`);
if (coachA !== undefined) ok(d.coaches!.find((x) => x.id === coachA)!.team === B, 'its coach came back with it');
d = playSeason(d, rom, 3);
ok(d.seasons.length === 3, 'three seasons played');

// History by program: the team back in B has its season 1 and "Not in FBS" for season 2; the custom team has season 2.
const hb = teamHistory(d, B);
ok(!hb[0].away && hb[0].slot === A && hb[1].away && !hb[2].away && hb[2].slot === B, `${nameA}'s history: in, away, in (${hb.map((h) => (h.away ? 'away' : h.slot)).join(', ')})`);
ok(!d.away!.some((a) => a.team.school === 'Alabama Tech'), 'the custom team is still in the game');
const ha = teamHistory(d, A);
ok(ha[0].away && !ha[1].away && !ha[2].away, `Alabama Tech's history: away, in, in (${ha.map((h) => (h.away ? 'away' : h.slot)).join(', ')})`);
const awayB = d.away![0].id;
const hB = teamHistory(d, awayB);
ok(!hB[0].away && !hB[1].away && hB[2].away, `${nameB}'s history: in, in, away`);
const ids = new Set([...d.teams.map((t) => t.index), ...d.away!.map((a) => a.id)]);
ok(champions(d).every((c) => ids.has(c.team)), 'champions are programs');
const st = RECORD_STATS[0];
ok(seasonRecords(d, st).every((r) => ids.has(r.team)), 'season records name programs');
const mine = seasonRecords(d, st, B);
ok(mine.every((r) => r.team === B) && mine.every((r) => r.year !== d.seasons[1].year), `${nameA}'s records skip its season away`);
ok(careerRecords(d, st).every((r) => ids.has(r.team)), 'career records name programs');
ok(teamRecords(d, awayB).every((l) => l.list.every((e) => e.team === awayB)), `${nameB}'s team records are its own`);
const room = trophyRoom(d);
ok(room.items.every((i) => ids.has(i.team)) && room.stints.every((x) => ids.has(x.team)), 'trophy room names programs');
// Each season's ROM has that season's teams.
const n = d.teams.length;
const r0 = withSeasonTeams(d, d.seasons[0], rom), r1 = withSeasonTeams(d, d.seasons[1], rom), r2 = withSeasonTeams(d, d.seasons[2], rom);
ok(r0 === rom, 'season 1: the ROM as it is');
const s1 = parseBw95(r1, n), s2 = parseBw95(r2, n), base = parseBw95(rom, n);
const art = (t: typeof base[number]) => { const a = trimArt(artFromSprites(t.helmet.tiles, t.helmet.groups[0])); return `${a.w}x${a.h}:${a.ox},${a.oy}:${a.px.join('')}`; };
ok(s1[A].school === 'Alabama Tech' && art(s1[A]) === art(base[5]), 'season 2: the custom team in A');
ok(s2[A].school === 'Alabama Tech' && s2[B].school === nameA && art(s2[B]) === art(base[A]), `season 3: the custom team in A, ${nameA} (its own art) in B`);
ok(s2.every((t, i) => i === A || i === B || t.school === base[i].school), 'season 3: every other team as it was');
// At setup (before the first season): the first season's depth chart, coach and ROM follow; the user coaches it.
{
  const ed = editionOfRom(rom)?.id ?? '2026';
  let e: Dynasty = withCoaches({ ...newDynasty(rom, 9), userTeams: [30] }, JSON.parse(readFileSync(`public/data/coaches-${ed}.json`, 'utf8')) as CoachData);
  const slot = 20, u = 30;
  const e0 = e;
  e = replaceTeam(e, u, incomingOf(custom, 'B'), { coach: 'pool', strength: 70, seed: 5, userTeam: true });
  ok(e.userTeams.includes(u) && e.teams[u].school === 'Alabama Tech', 'setup: the user coaches the custom team');
  const ids = new Set(e.players.filter((p) => p.team === u && p.status === 'active').map((p) => p.id));
  ok(e.seasons[0].slots[u].filter(Boolean).every((id) => ids.has(id!)), 'setup: the first season\'s depth chart is the new players');
  ok(e.seasons[0].slots[slot].join() === newDynasty(rom, 9).seasons[0].slots[slot].join(), 'setup: other depth charts unchanged');
  const hc = e.coaches?.find((c) => c.team === u && c.status === 'coach');
  ok(!e.coaches || (!!hc && e.seasons[0].coach?.[u] === hc.id), 'setup: a head coach, in the season\'s coaches');
  const r = seasonRom(e, e.seasons[0], rom);
  ok(parseBw95(r, n)[u].school === 'Alabama Tech', 'setup: the first season\'s ROM has the custom team');
  ok(e.teams[u].academics === 'B', 'setup: its academic grade');
  const nums = e.players.filter((p) => p.team === u && p.status === 'active').map((p) => p.jersey);
  ok(nums.every((n) => n >= 0 && n <= 99), `setup: the new players have numbers (${nums.filter((n) => n < 0).length} without)`);
  // a coach the user creates for it, and one picked from the pool (H-080, 2026-12-05)
  if (e.coaches) {
    const f = replaceTeam(e, 40, incomingOf({ ...custom, school: 'Gulf Coast', nickname: 'Pelicans' }), { coach: 'pool', strength: 50, seed: 6, headCoach: { kind: 'create', name: 'Joe Smith', age: 44, ratings: { passing: 70, running: 65, defense: 72, recruiting: 80, development: 75 } } });
    const js = f.coaches!.find((c) => c.name === 'Joe Smith');
    ok(!!js && js.team === 40 && js.status === 'coach' && !!js.created && f.seasons[0].coach?.[40] === js.id, 'setup: a created coach is the new team\'s head coach');
    ok(newTeamWalsh(f, f.seasons[0], 40).offense.includes('Joe Smith'), 'setup: the Walsh Report names him');
    const pool = poolCoaches(e);
    const pick = pool[pool.length - 1];
    const g = replaceTeam(e, 41, incomingOf({ ...custom, school: 'Gulf Coast', nickname: 'Pelicans' }), { coach: 'pool', strength: 50, seed: 7, headCoach: { kind: 'pool', id: pick.id } });
    ok(g.coaches!.find((c) => c.id === pick.id)!.team === 41 && g.coaches!.filter((c) => c.team === 41 && c.status === 'coach').length === 1, `setup: ${pick.name} hired from the pool`);
    let threw = false;
    try { replaceTeam(e, 42, incomingOf(custom), { coach: 'pool', strength: 50, seed: 8, headCoach: { kind: 'pool', id: e.coaches.find((c) => c.status === 'coach')!.id } }); } catch { threw = true; }
    ok(threw, 'setup: a coach who has a job can\'t be picked');
  }
  // Remove at setup: the replaced team back as it was (players, depth chart, coach), the custom team saved
  const back = removeCustomAtSetup(e, u);
  ok(back.teams[u].school === e0.teams[u].school && !back.teams[u].custom, 'setup remove: the old team is back');
  const act = (x: Dynasty) => x.players.filter((p) => p.team === u && p.status === 'active').map((p) => p.id).sort().join();
  ok(act(back) === act(e0), 'setup remove: its own players');
  ok(back.seasons[0].slots[u].join() === e0.seasons[0].slots[u].join(), 'setup remove: its depth chart');
  const oc = e0.coaches?.find((c) => c.team === u && c.status === 'coach');
  ok(!oc || back.coaches!.find((c) => c.id === oc.id)!.team === u, 'setup remove: its coach back');
  ok(back.away?.some((a) => a.team.school === 'Alabama Tech') === true && back.userTeams.includes(u), 'setup remove: the custom team saved; still your team');
  ok(JSON.stringify(uniformsOf(back, u)) === JSON.stringify(uniformsOf(e0, u)), 'setup remove: its uniforms');
  // an edited first-season report is the one written
  const edw = { ...e, teams: e.teams.map((t) => (t.index === u ? { ...t, custom: { ...t.custom!, walsh: { offense: 'Edited offense.', defense: 'Edited defense.' } } } : t)) };
  ok(readReport(seasonRom(edw, edw.seasons[0], rom), u).offense.trimEnd() === 'Edited offense.', 'setup: the edited Walsh Report is written');
  ok(idIn(e.seasons[0], u) === u && teamHistory(e, e.away![0].id).every((h) => h.away), 'setup: the first season is the new team\'s; the old one has no seasons');
}
console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
