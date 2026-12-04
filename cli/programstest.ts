// Teams that come and go in a dynasty (src/core/dynasty/programs.ts, H-080): replace a team with a custom one between
// seasons, play on, bring the old team back in place of another, and check the history follows each program.
// npm run test:programs -- ELEVATED_2026_138
import { loadRom, newDynasty, playSeason, runOffseason } from './dynastysim';
import { AWAY_BASE, bringBack, idIn, replaceTeam, seasonTeams, slotIn, teamOf } from '../src/core/dynasty/programs';
import type { Dynasty } from '../src/core/dynasty/model';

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
d = runOffseason(d, 11, { beforeDepth: (x) => replaceTeam(x, A, { team: { ...x.teams[A], school: 'Alabama Tech', nickname: 'Comets', abbr: 'ATU' } }, { coach: 'stay', strength: 60, seed: 3 }) });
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
ok(backRoster > 40, `it has a full roster (${backRoster})`);
if (coachA !== undefined) ok(d.coaches!.find((x) => x.id === coachA)!.team === B, 'its coach came back with it');
d = playSeason(d, rom, 3);
ok(d.seasons.length === 3, 'three seasons played');
console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
