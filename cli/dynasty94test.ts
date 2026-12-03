// Dynasty tests for the 1994 Season Edition (bring your own ROM and save; the ROM may be a .zip):
//   npx tsx cli/dynasty94test.ts ELEVATED_1994 SAVE.srm [PRE_BOWLS.srm] [REAL.srm]
// The ROM is the 107-team 1994 Season Edition (Elevated v2.0.1-test29 or later). The save is a Genesis Plus GX
// (RetroArch) .srm of it with a season started and at least one week played (a whole season, bowls included,
// also tests the champion and the bowl stories); the test puts its dynasty's mark into it.
import { editionOfSig, layoutOfSig } from '../src/core/dynasty/edition';
import { seasonReports } from '../src/core/dynasty/walshStore';
import { readReports, reportProblems } from '../src/core/walshReports';
import { pollSet, preseasonPoll } from '../src/core/dynasty/poll';
import { AP_1994_PRESEASON } from '../src/core/dynasty/prestige';
import { teamOvrs1994 } from '../src/core/dynasty/teamOvr94';
import { hasSimSettings } from '../src/core/simSettings';
import { readFileSync } from 'node:fs';
import type { CoachData } from '../src/core/dynasty/coachData';
import { withCoaches } from '../src/core/dynasty/coaches';
import { tenure } from '../src/core/dynasty/carousel';
import { basename } from 'node:path';
import { strict as assert } from 'node:assert';
import { openRom } from '../src/core/romfile';
import { openRosterRom, readPlayer, teamLayout, jerseyNumber } from '../src/core/rosterRom';
import { GROUP_ATTRS, GROUP_COLUMNS } from '../src/core/rosterLayouts';
import { readDynastySave } from '../src/core/dynasty/save';
import { createDynasty, importSave, CLASSES } from '../src/core/dynasty/model';
import { createDynasty1994, CLASS_MIX_1994 } from '../src/core/dynasty/create1994';
import { EDITIONS, editionOf, editionOfRom, dynastyFormat } from '../src/core/dynasty/edition';
import { parseRosters1994, nameKey, ROSTERS_1994 } from '../src/core/dynasty/rosters1994';
import { readPollSet, DYN_AREA, dynastyHeaderValid, dynastyRomId, readNamesTable, readStamp, scheduleAddress, fineAddress } from '../src/core/dynasty/dynastyArea';
import { hasFineRatings, readFineOffsets } from '../src/core/dynasty/fine';
import { seasonView, weekName, bowlOf, bowlWeek, BOWLS_1994, champions, playerName } from '../src/core/dynasty/derive';
import { stories } from '../src/core/dynasty/news';
import { playoffSize } from '../src/core/dynasty/outlook';
import { checkSchedule, makeSchedule, protectedPairs, setOpponent, teamSchedule, scheduleSet, weeksOf } from '../src/core/dynasty/schedule';
import { eastNow, readTitleGames, readWideSeason, TG_ON } from '../src/core/seasonWide';
import * as Conf from '../src/core/dynasty/conferences';
import { rivalriesOf, setRivalries } from '../src/core/dynasty/schedule';
import { numberAllowed, NO_NUMBER } from '../src/core/dynasty/numbers';
import { hasKits } from '../src/core/kits';
import { SCHOOL_STATE } from '../src/core/dynasty/schoolStates';
import { SCHOOL_COLORS } from '../src/core/dynasty/schoolColors';
import { CFB27_ACADEMICS } from '../src/core/dynasty/academics';
import { rivalryOf } from '../src/core/dynasty/rivalries';
import * as Off from '../src/core/dynasty/offseason';
import * as Rec from '../src/core/dynasty/recruiting';
import * as Sim from '../src/core/dynasty/sim';

const [romPath, savePath, preBowlsPath, realPath] = process.argv.slice(2);
if (!romPath || !savePath) {
  console.error('usage: tsx cli/dynasty94test.ts ELEVATED_1994 SAVE.srm [PRE_BOWLS.srm]   (PRE_BOWLS: the same season, bowl week set and not played)');
  process.exit(2);
}
const rom = (await openRom(basename(romPath), new Uint8Array(readFileSync(romPath)))).data;
const csv = readFileSync(new URL(`../public/${ROSTERS_1994.file}`, import.meta.url), 'utf8');
let passed = 0;
import { coachChecks } from './coachchecks';
const ok = (name: string) => { passed++; console.log('ok -', name); };

// ---- the ROM and the edition
assert.equal(editionOfRom(rom)?.id, '1994', 'a 107-team ROM is the 1994 Season Edition');
assert.ok(hasFineRatings(rom), 'the fine-ratings hook is found behind the impact players\' hook');
assert.ok(hasKits(rom), 'the uniforms table of 107 teams');
assert.throws(() => createDynasty(rom, '', { name: 'x' }), /1994 Season Edition/);
ok('edition: 107 teams, fine ratings, uniforms table; the 2026 creation refuses it');

// ---- the built-in 1994 lists
const rows = parseRosters1994(csv);
const roster = openRosterRom(rom);
const schools = new Set(roster.teams.map((t) => t.school));
assert.ok(rows.length > 8000, 'the merged lists');
assert.ok(rows.every((r) => schools.has(r.school)), 'every row has a school of the ROM');
assert.equal(new Set(rows.map((r) => r.school)).size, 107, 'every school has a list');
assert.ok(rows.every((r) => !r.state || r.state === 'Non-US' || /^[A-Z]{2}$/.test(r.state)), 'two-letter states');
ok(`1994 lists: ${rows.length} players at 107 schools`);

// ---- creation
const d0 = createDynasty1994(rom, csv, { name: 'Test 94', seed: 7, id: 'test94', created: '2026-11-15T00:00:00Z' });
assert.equal(d0.edition, '1994');
assert.equal(editionOf(d0).teams, 107);
assert.equal(d0.teams.length, 107);
assert.equal(d0.startYear, 1994);
{
  // Another starting year: the seasons count from it; the real 1994 coaches come along.
  const d95 = createDynasty1994(rom, csv, { name: 'Test 95', seed: 7, id: 'test95', created: '2026-11-15T00:00:00Z', startYear: 1995 });
  assert.equal(d95.startYear, 1995);
  assert.equal(d95.seasons[0].year, 1995);
  const data = JSON.parse(readFileSync('public/data/coaches-1994.json', 'utf8')) as CoachData;
  const c95 = withCoaches(d95, data);
  assert.equal(c95.coachYear, 1994);
  assert.equal(c95.coaches!.filter((x) => x.team !== null).length, 107);
  const osborne = c95.coaches!.find((x) => x.name === 'Tom Osborne')!;
  assert.equal(tenure(c95, osborne, 0), tenure(withCoaches(d0, data), osborne, 0));
  ok('another starting year: seasons from 1995, the real 1994 coaches');
}
const s0 = d0.seasons[0];
assert.equal(s0.year, 1994);
assert.deepEqual(s0.confNames, readWideSeason(rom).names);
assert.ok(d0.players.every((p, i) => p.id === i + 1), 'IDs in order');
const names = readNamesTable(rom, 107);
let named = 0, unnamed = 0, fromLists = 0;
for (const t of d0.teams) {
  const list = new Map(rows.filter((r) => r.school === t.school).map((r) => [nameKey(r.first, r.last), r]));
  for (const def of teamLayout(roster, t.index)) {
    const p = d0.players[s0.slots[t.index][def.slot]! - 1];
    const b = s0.bw![t.index][def.slot]!;
    // The game's ratings: the ROM's steps and offsets.
    const rec = readPlayer(roster, t.index, def.slot);
    const offs = readFineOffsets(rom, t.index, def.slot);
    GROUP_COLUMNS[def.group].forEach((a, i) => {
      const k = GROUP_ATTRS[def.group].indexOf(a);
      assert.equal(b.steps[i], rec.ratings[k], `${t.school} ${def.label} ${a} step`);
      const fine = Math.max(0, 16 * rec.ratings[k] + offs[k]); // above step 15 the ROM's offset stays (H-031)
      assert.equal(16 * b.steps[i] + b.offs[i], fine, `${t.school} ${def.label} ${a} fine`);
    });
    assert.equal(p.jersey, jerseyNumber(rec.numberByte) ?? NO_NUMBER);
    const n = names[t.index][def.slot];
    if (n && (n.first || n.last)) {
      named++;
      assert.equal(`${p.first} ${p.last}`, `${n.first} ${n.last}`);
      if (list.has(nameKey(n.first, n.last))) fromLists++;
    } else {
      unnamed++;
      assert.equal(p.first + p.last, '', 'no name where the ROM has none (user: keep names blank)');
      assert.match(playerName(p), /^[A-Z]+ #\d+$|^Unnamed /);
    }
    assert.ok(CLASSES.includes(p.cls), 'everyone has a class');
  }
}
// Class mix: the teams' 32 lean to the 1994 mix (2 FR, 6 SO, 12 JR, 12 SR) where the ROM left classes open.
const mix = new Map(CLASS_MIX_1994);
const off = d0.teams.map((t) => {
  const c = new Map<string, number>();
  for (const id of s0.slots[t.index]) { const p = d0.players[id! - 1]; c.set(p.cls, (c.get(p.cls) ?? 0) + 1); }
  return [...mix].reduce((a, [k, want]) => a + Math.abs((c.get(k) ?? 0) - want), 0);
});
assert.ok(off.filter((x) => x <= 10).length >= 90, `most teams near the class mix (${off.filter((x) => x <= 10).length} of 107)`);
// Backups: real players of the school's list where it has one for the slot.
const real = d0.players.filter((p) => (p.srcId ?? 0) >= 200000);
assert.ok(real.length > 2800, 'most backups are real 1994 players');
for (const p of real) {
  const r = rows[p.srcId! - 200000];
  assert.equal(d0.teams[p.team!].school, r.school);
  assert.equal(`${p.first} ${p.last}`, `${r.first} ${r.last}`);
  if (p.jersey !== NO_NUMBER) assert.ok(numberAllowed(p.pos, p.jersey), `${p.pos} #${p.jersey}`);
}
const startNames = new Set(d0.players.filter((p) => (p.srcId ?? 0) < 200000 && p.first).map((p) => `${p.team}|${nameKey(p.first, p.last)}`));
assert.ok(real.every((p) => !startNames.has(`${p.team}|${nameKey(p.first, p.last)}`)), 'no backup is one of the ROM\'s named 32');
assert.equal(s0.bench!.flat().filter((x) => x !== null).length, 107 * 32, 'a backup for every slot');
assert.ok(s0.prestige!.every((x) => x >= 1 && x <= 6) && s0.prestige![d0.teams.findIndex((t) => t.school === 'Florida')] === 6, '1994 prestige: the preseason poll first');
ok(`creation: ${named} named and ${unnamed} unnamed in the ROM's 32 (${fromLists} found in the lists), ${real.length} real backups, ratings equal the ROM's steps and offsets`);

// ---- school data under the 1994 names
for (const s of ['California', 'Miami (Ohio)', 'N. Illinois', 'NE Louisiana', 'SW Louisiana', 'Pacific']) {
  assert.ok(SCHOOL_STATE[s] && SCHOOL_COLORS[s] && CFB27_ACADEMICS[s], s);
}
assert.equal(rivalryOf('California', 'Stanford'), rivalryOf('Cal', 'Stanford'));
ok('school states, colors, academics and rivalries know the 1994 names and Pacific');

// ---- the season ROM
const out = Off.seasonRom(d0, s0, rom, 1_800_000_000_000);
assert.ok(dynastyHeaderValid(out));
assert.equal(((out[DYN_AREA + 0x10] << 24) | (out[DYN_AREA + 0x11] << 16) | (out[DYN_AREA + 0x12] << 8) | out[DYN_AREA + 0x13]) >>> 0, dynastyFormat(107));
assert.deepEqual(readStamp(out.subarray(DYN_AREA, DYN_AREA + 16)), { dynasty: dynastyRomId('test94'), season: 1, rosterVersion: 1, time: 1_800_000_000 });
// Class bytes (H-072): a redshirt class is 0x10 + class where the ROM prints it (NAM1 version 2, v2.2.0-rc.16 on),
// the plain class on an older build.
const RSB = await import('../src/core/dynasty/redshirts');
const Mf = await import('../src/core/manifest');
const nam1v = Mf.entryOf(Mf.readManifest(rom), 'NAM1')?.version ?? 1;
const setNames = readNamesTable(out, 107, (out[DYN_AREA + 0x20] << 24 | out[DYN_AREA + 0x21] << 16 | out[DYN_AREA + 0x22] << 8 | out[DYN_AREA + 0x23]) >>> 0);
for (const t of [0, 40, 106]) for (let k = 0; k < 32; k++) {
  const p = d0.players[s0.slots[t][k]! - 1];
  assert.equal(setNames[t][k]!.cls, RSB.classByte(p, nam1v));
  assert.equal(`${setNames[t][k]!.first}|${setNames[t][k]!.last}`, `${p.first}|${p.last}`);
}
{
  const all = setNames.flatMap((row, t) => row.map((n, k) => ({ n, p: d0.players[(s0.slots[t][k] ?? 0) - 1] }))).filter((x) => x.n && x.p);
  const rsBytes = all.filter((x) => x.n!.cls >= 0x10 && x.n!.cls <= 0x13);
  assert.ok(all.every((x) => x.n!.cls === RSB.classByte(x.p, nam1v)), 'every class byte');
  if (nam1v >= 2) assert.ok(rsBytes.length > 1000 && rsBytes.every((x) => x.p.rs && CLASSES.indexOf(x.p.cls) === (x.n!.cls & 3)) && all.every((x) => !x.p.rs || x.n!.cls >= 0x10), 'redshirt classes as 0x10-0x13');
  else assert.equal(rsBytes.length, 0, 'an older build gets the plain classes');
  assert.equal(RSB.classByte({ cls: 'SO', rs: true }, 1), 1); assert.equal(RSB.classByte({ cls: 'SO', rs: true }, 2), 0x11);
  assert.equal(RSB.classByte({ cls: 'SR+', rs: true }, 2), 4); assert.equal(RSB.classByte({ cls: 'JR' }, 2), 2);
  assert.deepEqual(RSB.classOfByte(0x13), { cls: 'SR', rs: true }); assert.deepEqual(RSB.classOfByte(2), { cls: 'JR', rs: false });
  for (const b of [5, 0x14, 0x0f, 0xff]) assert.equal(RSB.classOfByte(b).cls, undefined, `class byte ${b} is no class`);
  ok(`class bytes in the season ROM: NAM1 version ${nam1v}, ${rsBytes.length} redshirt classes written`);
}
const fa = fineAddress(out)!;
for (const t of [3, 70]) for (let k = 0; k < 32; k++) assert.deepEqual(readFineOffsets(out, t, k, fa), readFineOffsets(rom, t, k).map((x, i) => {
  const step = readPlayer(roster, t, k).ratings[i];
  return Math.max(0, 16 * step + x) - 16 * step;
}), 'the first season\'s offsets are the ROM\'s');
assert.equal(scheduleAddress(out), null, 'no schedule in the first season');
{
  // The Walsh Reports stay in their own areas (1994 rc.21 keeps the added teams' above the team blocks, H-077), and the
  // hidden I-AA opponents of the Real schedule (H-075) keep their team-table entries.
  const { wideWalshRanges, readWideWalsh } = await import('../src/core/walshWide');
  const { wideTeamCount, setupTeamsOf } = await import('../src/core/wide');
  const rl = (d: Uint8Array, a: number) => ((d[a] << 24) >>> 0) + (d[a + 1] << 16) + (d[a + 2] << 8) + d[a + 3];
  assert.equal(readWideWalsh(out).length, 6 + 2 * 107);
  const areas = wideWalshRanges(rom).slice(1);
  for (let i = 0; i < 6 + 2 * 107; i++) {
    const a = rl(out, 0x218800 + 4 * i);
    assert.ok(areas.some(([s, e]) => a >= s && a < e), `Walsh paragraph ${i} is in a Walsh area`);
  }
  assert.equal(wideTeamCount(out), wideTeamCount(rom), 'the team table keeps its entries');
  for (let t = 0; t < wideTeamCount(rom); t++) {
    const b = rl(rom, 0x28dc + 4 * t);
    assert.equal(rl(out, 0x28dc + 4 * t), b);
    if (t >= 107) assert.deepEqual(out.subarray(b, b + 12), rom.subarray(b, b + 12), `team ${t}'s block header is the ROM's`);
  }
  assert.equal(setupTeamsOf(rom), 139, 'Game Setup teams: the season and historic teams, not the hidden ones');
  ok(`Walsh Reports in ${areas.length} area${areas.length === 1 ? '' : 's'}; ${wideTeamCount(rom)} team-table entries kept, 139 listed`);
}
assert.throws(() => Off.seasonRom({ ...d0, edition: '2026' }, s0, rom), /2026 Season Edition/);
ok('season ROM: format 0x0001006B, 107 teams, names with classes and blanks, the ROM\'s offsets; the other edition refused');

// ---- the save
const stamp = (file: Uint8Array) => {
  const f = file.slice();
  const id = dynastyRomId('test94');
  const b = [0x44, 0x59, 0x4e, 0x31, id >>> 24, (id >>> 16) & 255, (id >>> 8) & 255, id & 255, 0, 1, 0, 1, 0, 0, 0, 1];
  const window = editionOfSig(f[1]) !== null; // layout 1 or 2 (0x94 / 0xE4)
  b.forEach((x, k) => { f[window ? 0xe01 + 2 * (0x1330 + k) : 0x700 + 0x1330 + k] = x; });
  return f;
};
const srm = stamp(new Uint8Array(readFileSync(savePath)));
const save = readDynastySave(srm);
assert.equal(save.teams, 107);
assert.equal(save.stats.length, 107);
assert.ok(save.season && (save.season.lastRegularWeek === 10 || (save.season.realSchedule && save.season.lastRegularWeek === 13)), 'an 11-week regular season (Random), or Weeks 0-13 (Real 1994, test30 on)');
assert.ok(save.season!.games.every((g) => (g.visitor === null || g.visitor < 107) && (g.home === null || g.home < 107)));
const other = srm.slice(); other[1] = layoutOfSig(srm[1]) === 2 ? 0xe6 : 0x6f; // the 2026 signature of the same layout: a save of the other edition
assert.throws(() => importSave(d0, other), /2026 Season Edition/);
const imp = importSave(d0, srm);
assert.equal(imp.warning, undefined);
const d1 = imp.dynasty;
const v = seasonView(d1, d1.seasons[0]);
{
  // The bowl picture (user, 2026-12-02): the app's projection is the ROM's own invitation rule (bowls94.py).
  const Bowls = await import('../src/core/dynasty/bowls');
  const filled = (p: NonNullable<ReturnType<typeof Bowls.bowlPicture>>) => { const all = p.games.flatMap((g) => [g.home, g.visitor]).filter((t): t is number => t !== null); return all.length === 38 && new Set(all).size === 38; };
  const pic = Bowls.bowlPicture(d1, v);
  assert.ok(pic && filled(pic), 'all 19 bowls filled, no team twice');
  assert.equal(Bowls.bowlPicture({ ...d1, edition: '2026' } as typeof d1, { ...v, bowls: false }), null, 'no bowl picture without bowls');
  let strict = 'not checked against a pre-bowls save (give one as the third argument)';
  if (preBowlsPath) {
    const dp = importSave(d0, new Uint8Array(readFileSync(preBowlsPath))).dynasty, vp = seasonView(dp, dp.seasons[0]);
    const real = Bowls.bowlPicture(dp, vp)!, proj = Bowls.bowlPicture(dp, vp, true)!;
    assert.ok(real.final && !proj.early && vp.games.filter((g) => g.week === vp.weeks - 1).every((g) => g.vs === null), 'the pre-bowls save: bowl week set, no bowl played');
    const diff = real.games.flatMap((g, k) => (g.home !== proj.games[k].home || g.visitor !== proj.games[k].visitor ? [g.bowl] : []));
    assert.deepEqual(diff, [], 'the projection after the regular season is the lineup the game set');
    assert.ok(real.games.every((g) => Bowls.bowlOfTeam(real, g.home!) === real.games.indexOf(g)));
    strict = 'the projection after the regular season = the 19 games the ROM set';
  }
  // During the season: a projection with every bowl filled, changing as the weeks go.
  const mid = { ...v, games: v.games.map((g) => (g.week >= 6 ? { ...g, vs: null, hs: null } : g)) };
  const early = Bowls.bowlPicture(d1, { ...mid, currentWeek: 6 }, true)!;
  assert.ok(early.early && filled(early), 'a projection mid-season fills every bowl');
  ok(`bowl picture: ${pic.final ? 'the save\'s lineup' : 'a projection'}; ${strict}`);
}
{
  // The bowl editor's core (user, 2026-12-03; bowlSetup.ts): a season's own names, tie-ins, order and home / visitor.
  const BS = await import('../src/core/dynasty/bowlSetup');
  const Bowls = await import('../src/core/dynasty/bowls');
  const def = BS.defaultBowls(d1);
  assert.deepEqual(BS.bowlIssues(d1, def), []);
  assert.equal(def.rows.length, 15); assert.equal(def.list.length, 5);
  assert.deepEqual(Array.from({ length: 10 }, (_, c) => BS.bowlTieOf(def, c)), Conf.BOWL_TIES_1994, 'the conference tags are the 1994 tie-ins');
  assert.deepEqual(def.rows.map((_, k) => BS.choosesAt(k)), [1, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const withBowls = (b: typeof def) => { const dd = { ...d1, seasons: [{ ...d1.seasons[0], bowls: b }] }; return { dd, vv: seasonView(dd, dd.seasons[0]) }; };
  const proj = (b: typeof def) => { const { dd, vv } = withBowls(b); return Bowls.bowlPicture(dd, vv, true)!; };
  const base = Bowls.bowlPicture(d1, v, true)!;
  assert.deepEqual(proj(def), base, 'the 1994 bowls as a setup give the same picture');
  const edit = (f: (b: typeof def) => void) => { const b: typeof def = JSON.parse(JSON.stringify(def)); f(b); return b; };
  // Home and visitor exchanged: the same two teams.
  const sw = proj(edit((b) => { b.rows[0].swap = true; b.top.swap = true; }));
  assert.equal(sw.games[0].home, base.games[0].visitor); assert.equal(sw.games[0].visitor, base.games[0].home);
  for (const k of BS.TOP_BOWLS) { assert.equal(sw.games[k].home, base.games[k].visitor); assert.equal(sw.games[k].visitor, base.games[k].home); }
  assert.deepEqual(sw.games.slice(5), base.games.slice(5));
  // A new name, and a tie-in moved: the Holiday takes the MAC's champion, so the Las Vegas gets another MAC team.
  const mv = edit((b) => { b.names[10] = 'Outback Bowl'; b.rows[2].first = { kind: 'champ', conf: 8 }; });
  const pm = proj(mv);
  assert.equal(pm.games[10].bowl, 'Outback Bowl'); assert.equal(pm.games[5].bowl, 'Florida Citrus Bowl');
  assert.equal(pm.games[6].home, base.games[18].visitor, 'the Holiday chooses before the Las Vegas');
  assert.notEqual(pm.games[18].visitor, base.games[18].visitor);
  assert.equal(d1.seasons[0].conf[pm.games[18].visitor!], 8);
  assert.equal(BS.bowlTieOf(mv, 8), 'Holiday Bowl'); assert.equal(BS.bowlTieOf(mv, 7), null);
  { const { vv } = withBowls(mv); const g = vv.games.filter((x) => x.week === bowlWeek(vv))[10]; if (g) assert.equal(bowlOf(vv, g), 'Outback Bowl'); }
  // The order: a bowl moved up chooses earlier.
  const up = edit((b) => { const [r] = b.rows.splice(14, 1); b.rows.splice(1, 0, r); });
  assert.equal(up.rows[1].bowl, 17); assert.equal(BS.choosesAt(1), 6);
  assert.ok(v.rank[proj(up).games[17].home!] < v.rank[base.games[17].home!], 'moved to 6th, the Independence gets a better-ranked team than at 19th');
  // The team list, several conferences, anyone.
  assert.ok(BS.isAnyone(def.rows[14].first) && !BS.isAnyone(def.rows[4].second));
  assert.deepEqual(BS.changedBowls(def, mv), [6, 10]);
  assert.deepEqual(BS.changedBowls(def, edit((b) => { b.top.hosts[2] = 9; b.names[3] = 'Lone Star Bowl'; })), [1, 3]);
  // What can't be saved.
  const bad = (f: (b: typeof def) => void, re: RegExp) => assert.match(BS.bowlIssues(d1, edit(f)).join(' | '), re);
  bad((b) => { b.names[0] = 'The Grand Old Rose Bowl'; }, /at most 16/);
  bad((b) => { b.names[1] = ''; }, /needs a name/);
  bad((b) => { b.names[2] = 'Sugar!'; }, /only show/);
  bad((b) => { b.rows[3].bowl = 5; }, /once/);
  bad((b) => { b.rows[4].second = { kind: 'next', confs: [] }; }, /at least one conference/);
  bad((b) => { b.rows[1].first = { kind: 'champ', conf: 10 }; }, /pick a conference/);
  bad((b) => { b.list = []; }, /team list is empty/);
  bad((b) => { b.top.confs = []; }, /pool needs/);
  // Rotation: the next season exchanges home and visitor where the box is on, and only there.
  const rot = edit((b) => { b.rows[4].rotate = true; b.top.rotate = true; });
  const n1 = BS.nextBowls(rot), n2 = BS.nextBowls(n1);
  assert.ok(n1.rows[4].swap && !n1.rows[5].swap && n1.top.swap && !n2.rows[4].swap && !n2.top.swap);
  assert.deepEqual(BS.homeOf(n1.rows[4]), rot.rows[4].second); assert.deepEqual(BS.visitorOf(n1.rows[4]), rot.rows[4].first);
  assert.equal(proj(n1).games[7].home, proj(rot).games[7].visitor);
  // Saving: locked once the season has a save; off until a build has the tables.
  assert.match(BS.bowlLock(d1) ?? '', /bowls/);
  assert.throws(() => BS.setBowls(d1, mv));
  const fresh = { ...d1, seasonOneRom: true, seasons: [{ ...d1.seasons[0], imports: [] }] } as typeof d1;
  const saved = BS.setBowls(fresh, mv);
  assert.equal(saved.seasons[0].bowls!.names[10], 'Outback Bowl');
  assert.equal(BS.setBowls(saved, def).seasons[0].bowls, undefined, 'back to the 1994 bowls: nothing kept');
  assert.equal(BS.setBowls(fresh, def), fresh);
  assert.equal(BS.BOWL_EDITOR_FROM, 142);
  assert.equal(BS.bowlEditorOn(d1), (d1.seasons[0].romBuild?.serial ?? 0) >= 142, 'the editor is on from 1994 v2.2.0-rc.17');
  assert.equal(BS.bowlEditorOn(d1, null), false); assert.equal(BS.bowlEditorOn(d1, 1), !!d1.seasons[0].romBuild);
  assert.equal(BS.bowlEditorOn({ ...d1, seasons: [d1.seasons[0], { ...d1.seasons[0], index: 1, romBuild: undefined }] }), BS.bowlEditorOn(d1), 'a new season goes by the last build seen');
  // The ROM's bowl tables (H-073, bowlRom.ts): the ROM's own bowls are the app's 1994 bowls; a setup written and read back.
  const BR = await import('../src/core/dynasty/bowlRom');
  const blk = BR.bowlBlock(rom);
  assert.deepEqual(BR.rowLabel('Outback Bowl'), ['Outback', 'Bowl']); assert.deepEqual(BR.rowLabel('Las Vegas Bowl'), ['Las', 'Vegas']);
  assert.deepEqual(BR.rowLabel('Independence'), ['Indepen.', '']); assert.deepEqual(BR.rowLabel('Sun Bowl'), ['Sun Bowl', '']);
  let romNote = 'this ROM has no bowl tables (before v2.2.0-rc.17): a season with its own bowls is refused';
  const own = { ...fresh, seasons: [{ ...fresh.seasons[0], bowls: mv }] } as typeof d1;
  if (blk) {
    assert.deepEqual(BR.readBowls(rom), def, "the ROM's own tables are the app's 1994 bowls");
    const same = rom.slice(); BR.writeBowls(same, def);
    assert.deepEqual(same, rom, 'writing the 1994 bowls changes nothing');
    const ed = edit((b) => {
      b.names[10] = 'Outback Bowl'; b.names[15] = 'Micron PC Bowl';
      b.rows[2].first = { kind: 'champ', conf: 8 }; b.rows[4].swap = true; b.rows[6].second = { kind: 'next', confs: [2, 6, 10] };
      const [r] = b.rows.splice(13, 1); b.rows.splice(1, 0, r);
      b.top.hosts = [1, 0, 9]; b.top.champs = [5, 6]; b.top.runnerUp = 3; b.top.confs = [0, 2, 7]; b.top.swap = true;
      b.list = [3, 9, 27, 81];
    });
    const wr = rom.slice(); BR.writeBowls(wr, ed);
    assert.deepEqual(BR.readBowls(wr), ed, 'written and read back');
    const diff: number[] = []; for (let i = 0; i < rom.length; i++) if (wr[i] !== rom[i]) diff.push(i);
    assert.ok(diff.length > 20 && diff.every((a) => a >= blk.at + 0x20 && a < blk.at + blk.size && !(a >= blk.names - 144 && a < blk.names)), 'only the tables change: not the header, not the round names');
    const lab = (k: number) => String.fromCharCode(...wr.subarray(blk.rown + k * 16, blk.rown + k * 16 + 16));
    assert.equal(lab(10), 'Outback Bowl    '); assert.equal(lab(15), 'Micron  PC Bowl ');
    assert.deepEqual(wr.subarray(blk.rown, blk.rown + 16), rom.subarray(blk.rown, blk.rown + 16), 'an unchanged name keeps its label');
    assert.equal(wr[blk.names + 10 * 18] << 8 | wr[blk.names + 10 * 18 + 1], 0x12);
    // The season ROM carries a season's own bowls, and leaves the tables alone otherwise.
    const sr = Off.seasonRom(own, own.seasons[0], rom, 1_800_000_000_000);
    assert.deepEqual(BR.readBowls(sr), mv);
    assert.deepEqual(BR.readBowls(Off.seasonRom(fresh, fresh.seasons[0], rom, 1_800_000_000_000)), def);
    assert.throws(() => BR.writeBowls(rom.slice(), { ...def, rows: def.rows.slice(1) }), /not valid/);
    romNote = `the ROM's tables = the app's 1994 bowls; written, read back, ${diff.length} bytes inside the block; in the season ROM`;
  } else {
    assert.equal(BR.readBowls(rom), null);
    assert.throws(() => Off.seasonRom(own, own.seasons[0], rom, 1_800_000_000_000), /can't carry them/);
    assert.throws(() => BR.writeBowls(rom.slice(), def), /no bowl tables/);
  }
  ok(`bowl tables: ${romNote}`);
  ok('bowl setup: the 1994 bowls as a table, edits (names, tie-ins, order, home and visitor), rotation, the rules');
}
{
  // A tied bowl (1994 v2.2.0-rc.9 on: no overtime in the bowls): the tie is in both records, the bowl has its
  // story, nobody "beat" anybody, and both teams take the bowl's trophy.
  const D = await import('../src/core/dynasty/derive');
  const { trophyRoom } = await import('../src/core/dynasty/trophyRoom');
  const played = v.games.filter((g) => g.week === bowlWeek(v) && g.vs !== null && g.hs !== null && g.vs !== g.hs);
  let note = 'not checked (this save has no bowl played yet)';
  if (played.length) {
    const g = played.find((x) => x.visitor === v.champion || x.home === v.champion) ?? played[0];
    const pat = [g.vs!, g.visitor!, g.hs!, g.home!];
    const hits: number[] = [];
    for (let a = 1; a + 6 < srm.length; a += 2) if (pat.every((b, i) => srm[a + 2 * i] === b)) hits.push(a);
    assert.ok(hits.length >= 1, 'the bowl game in the save');
    const tiedSrm = srm.slice(); tiedSrm[hits[hits.length - 1] + 4] = g.vs!;
    const dt = importSave(d0, tiedSrm).dynasty, vt = seasonView(dt, dt.seasons[0]);
    const [a, b] = [g.visitor!, g.home!];
    for (const t of [a, b]) {
      assert.equal(vt.records[t].t, 1, 'the tie is in the record');
      assert.equal(vt.records[t].w + vt.records[t].l, v.records[t].w + v.records[t].l - 1);
      assert.match(D.recText(vt.records[t]), /^\d+-\d+-1$/);
    }
    assert.equal(D.recText({ w: 9, l: 2, t: 0 }), '9-2'); assert.equal(D.recText({ w: 9, l: 2 }), '9-2'); assert.equal(D.confRecText({ cw: 5, cl: 2, ct: 1 }), '5-2-1');
    const st = stories(dt, vt);
    const bowlSt = st.filter((x) => x.id.endsWith('-bowl'));
    assert.equal(bowlSt.length, 19); assert.equal(new Set(bowlSt.map((x) => x.id)).size, 19);
    const tie = bowlSt.find((x) => x.teams?.includes(a) && x.teams?.includes(b))!;
    assert.match(tie.headline, /tie/); assert.match(tie.dek, /tied \d+-\d+\./); assert.ok(!/beat|wins|takes/.test(tie.headline + tie.dek));
    const champ = st.find((x) => x.kind === 'champion');
    if (champ && (vt.champion === a || vt.champion === b)) { assert.match(champ.dek, / tied /); assert.ok(!/ beat /.test(champ.dek), 'the champion did not beat anyone in a tie'); }
    const bowlName = bowlOf(vt, vt.games.find((x) => x.index === g.index)!);
    const mine = (x: typeof dt) => trophyRoom({ ...x, userTeams: [a, b] }).items.filter((i) => i.kind === 'postseason' && i.title === bowlName);
    assert.equal(mine(d1).length, 1, "the bowl's winner has its trophy");
    assert.match(mine(d1)[0].note ?? '', /^beat /);
    assert.deepEqual(mine(dt).map((i) => i.team).sort((x, y) => x - y), [a, b].sort((x, y) => x - y), 'both teams take the trophy of a tied bowl');
    assert.ok(mine(dt).every((i) => /^tied .+ \d+-\d+$/.test(i.note ?? '')));
    note = `${bowlName} tied: ${dt.teams[a].school} ${D.recText(vt.records[a])}, ${dt.teams[b].school} ${D.recText(vt.records[b])}; "${tie.headline}"`;
  }
  ok(`a tied bowl: ${note}`);
}
assert.ok(v.bowls && playoffSize(v) === 0, 'bowls, no playoff');
assert.equal(weekName(v, 0), 'Week 0'); // Week 0 first, always (user, 2026-11-26)
const post = v.weeks - 1 - v.lastRegularWeek; // 1: the bowls; 2: the SEC Championship Game, then the bowls (test31 on)
if (save.season!.postseason) {
  assert.ok(post === 1 || post === 2, 'one or two postseason weeks');
  assert.equal(bowlWeek(v), v.weeks - 1);
  assert.equal(weekName(v, v.weeks - 1), 'Bowl Games');
  if (post === 2) {
    assert.equal(weekName(v, v.lastRegularWeek + 1), 'SEC Championship');
    const sec = v.games.filter((g) => g.week === v.lastRegularWeek + 1);
    assert.equal(sec.length, 1);
    assert.equal(bowlOf(v, sec[0]), null, 'the SEC title game is not a bowl');
    if (sec[0].visitor !== null) assert.ok([sec[0].visitor, sec[0].home].every((t) => d1.seasons[0].confNames[d1.seasons[0].conf[t!]] === 'SEC'));
  }
}
const bowls = v.games.filter((g) => g.week === bowlWeek(v));
if (bowls.length && bowls[0].visitor !== null) {
  assert.equal(bowls.length, 19);
  assert.deepEqual(bowls.map((g) => bowlOf(v, g)), BOWLS_1994);
}
if (v.done) {
  assert.equal(v.champion, v.order[0], 'the No. 1 team in the final poll is the champion');
  assert.deepEqual(champions(d1).map((c) => c.team), [v.order[0]]);
  const st = stories(d1, v);
  assert.ok(st.some((x) => x.kind === 'champion' && x.headline.includes('national champion')));
  assert.ok(st.filter((x) => x.kind === 'title' && / Bowl/.test(x.headline)).length >= 10, 'bowl result stories');
}
ok(`save: 107 teams, ${save.season!.games.filter((g) => g.vs !== null).length} results${v.done ? `, champion ${d1.teams[v.champion!].school}` : ''}; the other edition's save refused`);

// ---- schedules
const season = readWideSeason(rom);
const schoolList = d0.teams.map((t) => t.school);
const pairs = protectedPairs(schoolList, '1994');
assert.ok(pairs.length >= 40, 'the 1994 protected rivalries');
let finalesIn = 0, finales = 0;
for (let seed = 1; seed <= 20; seed++) {
  const sc = makeSchedule({ schools: schoolList, conf: season.conf, confWeeks: { start: season.start, games: season.games }, seed, weeks: 11, edition: '1994' });
  assert.equal(weeksOf(sc), 12, 'Week 0 and the 11');
  const chk = checkSchedule(sc, schoolList, season.conf, '1994');
  assert.deepEqual(chk.broken, [], 'one game a week, one bye a week (107 teams)');
  assert.deepEqual(chk.missing, [], 'every protected rivalry');
  assert.equal(sc.games.length, 11 * 53);
  { const played = schoolList.map(() => 0); for (const x of sc.games) { played[x.home]++; played[x.visitor]++; }
    assert.ok(Math.min(...played) >= 10 && played.filter((x) => x === 10).length === 11, 'nobody has two byes: 11 teams play 10 games, the rest 11'); }
  for (const p of pairs.filter((x) => x.week === 10)) {
    finales++;
    if (sc.games.some((g) => g.week === 11 && ((g.visitor === p.a && g.home === p.b) || (g.visitor === p.b && g.home === p.a)))) finalesIn++;
  }
  const set = scheduleSet(sc);
  assert.equal(set[4], 12, 'the set says 12 weeks (Week 0 and 11)');
  // The Kickoff Classic in Week 0 (user, 2026-11-26): two strong programs from different conferences, 4 Week 0 games.
  const sk = makeSchedule({ schools: schoolList, conf: season.conf, confWeeks: { start: season.start, games: season.games }, seed, weeks: 11, edition: '1994', strength: season.conf.map((_, t) => (t * 37) % 6 + 1), confNames: season.names });
  const kc = sk.kickoffs?.[0];
  assert.ok(kc && kc.name === 'Kickoff Classic' && kc.week === 0 && season.conf[kc.visitor] !== season.conf[kc.home], 'the Kickoff Classic');
  assert.equal(sk.games.filter((g) => g.week === 0).length, 4);
  // Both from the top half of their conferences (fewer stronger teams than half of it).
  const st = season.conf.map((_, t) => (t * 37) % 6 + 1);
  for (const t of [kc!.visitor, kc!.home]) {
    const mates = season.conf.map((c, u) => (c === season.conf[t] ? u : -1)).filter((u) => u >= 0);
    assert.ok(mates.filter((u) => st[u] > st[t]).length < Math.ceil(mates.length / 2), `Kickoff Classic team ${t} in its conference's top half`);
  }
  assert.deepEqual(checkSchedule(sk, schoolList, season.conf, '1994').broken, []);
}
assert.ok(finalesIn / finales > 0.95, `finales in week 11 (${finalesIn} of ${finales})`);
// A bye: the user's team takes a game in its bye week; the other team's old opponent gets the bye.
const sc = makeSchedule({ schools: schoolList, conf: season.conf, confWeeks: { start: season.start, games: season.games }, seed: 3, weeks: 11, edition: '1994' });
// (Week 0 aside: most teams don't play then; take a bye in the 11 weeks of a team that doesn't.)
const byeTeam = schoolList.findIndex((_, t) => teamSchedule(sc, t)[0] === null && teamSchedule(sc, t).some((x, w) => w > 0 && x === null));
const byeWeek = teamSchedule(sc, byeTeam).findIndex((x, w) => w > 0 && x === null);
const opp = schoolList.findIndex((_, t) => t !== byeTeam && teamSchedule(sc, t)[0] === null && teamSchedule(sc, t)[byeWeek] !== null && !teamSchedule(sc, t).some((x) => x?.opp === byeTeam));
const sc2 = setOpponent(sc, byeWeek, byeTeam, opp);
assert.equal(teamSchedule(sc2, byeTeam)[byeWeek]!.opp, opp);
assert.deepEqual(checkSchedule(sc2, schoolList, season.conf, '1994').broken, []);
ok(`schedules: Week 0 and 11 weeks with a bye a week, the 1994 rivalries, ${finalesIn} of ${finales} finales in week 11, bye edits`);

// ---- the offseason and the 1995 season
const o = Off.startOffseason(d1, { seed: 21, force: true });
{
  // Redshirts (redshirts.ts; user, 2026-12-02): the starting status (real where printed, else estimated); a whole
  // season off the Active Roster is the redshirt year, once: he keeps his class; no SR+ in a 1994 dynasty.
  const RS = await import('../src/core/dynasty/redshirts');
  const Edit = await import('../src/core/dynasty/edit');
  assert.ok(RS.hasRedshirts(d1) && !RS.needsRedshirts(d1), 'a new 1994 dynasty has its redshirt data');
  const act = d1.players.filter((p) => p.status === 'active' && p.team !== null);
  const older = act.filter((p) => p.cls !== 'FR'), fresh = act.filter((p) => p.cls === 'FR');
  const share = (xs: typeof act) => xs.filter((p) => p.rs).length / xs.length;
  assert.ok(share(older) > 0.75 && share(older) < 0.95, `older players redshirted ${share(older)}`);
  assert.ok(share(fresh) > 0.35 && share(fresh) < 0.65, `freshmen redshirted ${share(fresh)}`);
  const bg = d1.teams.find((t) => t.school === 'Bowling Green')!.index;
  assert.ok(d1.players.some((p) => p.team === bg && p.rs === false), 'a real "not redshirted" from the lists');
  const inGame = new Set(d1.seasons[d1.seasons.length - 1].slots.flat());
  const before = new Map(d1.players.map((p) => [p.id, p]));
  const sat = o.players.filter((p) => p.status === 'active' && before.get(p.id)!.status === 'active' && before.get(p.id)!.team !== null && !before.get(p.id)!.rs && !inGame.has(p.id));
  assert.ok(sat.length > 100 && sat.every((p) => p.rs && p.cls === before.get(p.id)!.cls), 'a season on the backups: redshirted, the same class');
  const played = o.players.filter((p) => p.status === 'active' && inGame.has(p.id) && before.get(p.id)!.cls !== 'SR');
  assert.ok(played.every((p) => p.cls !== before.get(p.id)!.cls && !!p.rs === !!before.get(p.id)!.rs), 'a season on the Active Roster: up a class');
  assert.ok(!o.players.some((p) => p.cls === 'SR+') && !o.offseason!.events.some((e) => e.kind === 'returns'), 'no SR+');
  assert.equal(RS.clsLabel({ cls: 'SO', rs: true }), 'SO(RS)');
  // Edit player and the players CSV carry it in the class ("SO(RS)"); no SR+; the career keeps the redshirt year;
  // a backup who hasn't redshirted is worth a season more when cutting; starting the offseason over keeps the data.
  assert.deepEqual(RS.parseCls('so (rs)'), { cls: 'SO', rs: true });
  const someone = d1.players.find((p) => p.status === 'active' && p.team !== null && !p.rs && p.cls === 'SO')!;
  const csv = Edit.playersCsv(d1, someone.team!);
  assert.ok(/,(FR|SO|JR|SR)\(RS\),/.test(csv), 'the CSV\'s class says (RS)');
  const back = Edit.readPlayersCsv(d1, csv);
  assert.equal(back.edits.size, 0, 'the CSV as exported changes nothing');
  const flipped = Edit.readPlayersCsv(d1, csv.replace(`,${someone.first},${someone.last},${someone.pos},SO,`, `,${someone.first},${someone.last},${someone.pos},SO(RS),`));
  assert.equal(flipped.edits.get(someone.id)?.rs, true, 'a class with (RS) in the CSV marks him redshirted');
  assert.ok(Edit.editProblems(d1, someone, { cls: 'SR+' }).length > 0, 'no SR+ in a 1994 dynasty');
  assert.ok(sat.every((p) => p.years?.some((y) => y.sat)), 'his career says which season he redshirted');
  assert.ok(Off.keepValue({ ...someone, cls: 'SR', rs: false }, undefined, true) > Off.keepValue({ ...someone, cls: 'SR', rs: true }, undefined, true), 'a senior backup with his redshirt still to use is back for a season');
  assert.equal(Off.keepValue({ ...someone, cls: 'SR', rs: false }), Off.keepValue({ ...someone, cls: 'SR', rs: true }), 'not in a dynasty without redshirts');
  const mid = RS.withRedshirts({ ...o, redshirts: undefined, offseason: { ...o.offseason!, before: d1.players.map((p, i) => (i === 0 ? { ...p, cls: 'SR+' as const, rs: undefined } : p)) } });
  assert.ok(mid.offseason!.before[0].cls === 'SR' && mid.offseason!.before[0].rs === true, 'the players kept for Start the offseason over get it too');
  const old = RS.withRedshirts({ ...d1, redshirts: undefined, players: d1.players.map((p, i) => (i === 0 ? { ...p, cls: 'SR+' as const, rs: undefined } : p)) });
  assert.ok(old.players[0].cls === 'SR' && old.players[0].rs === true, 'an older dynasty\'s SR+ becomes an SR(RS)');
  ok(`redshirts: ${Math.round(share(older) * 100)}% of the older players and ${Math.round(share(fresh) * 100)}% of the freshmen start redshirted; ${sat.length} redshirt in the first season; no SR+`);
}
const d2 = Sim.simOffseason(o, Off.recruitTemplates(o));
{
  // Period wording (user, 2026-12-02): a 1994 dynasty's texts don't speak of a playoff, the portal or today's slang.
  const CQ = await import('../src/core/dynasty/commitQuotes');
  const News = await import('../src/core/dynasty/news');
  const MODERN = /playoff|portal|\bNIL\b|brand|natty|\bBet\b|hits different|loading…|Ball is life|tryna|getting a dog/i;
  const swaps = CQ.quotes1994();
  assert.ok(swaps.length >= 10 && swaps.every((x) => x.found), 'every swapped line is one of the quotes');
  assert.ok(swaps.every((x) => !MODERN.test(x.to)), 'the 1994 lines are of their time');
  let said = 0;
  for (const key of ['contender', 'home', 'pt', 'prestige', 'conference', 'academics'] as const) for (let id = 1; id <= 400; id++) for (const awareness of [50, 80]) {
    const wants = { contender: 0, home: 0, pt: 0, prestige: 0, conference: 0, academics: 0, [key]: 1 };
    const line = CQ.commitQuote({ id, wants, awareness, school: 'Miami', nick: 'Hurricanes', city: 'Coral Gables', state: 'Florida', pos: 'QB', homeState: true, edition: '1994' });
    assert.ok(!MODERN.test(line), `a 1994 commit quote: ${line}`);
    said++;
  }
  const off = News.offseasonStories(d2, d2.seasons[1].events ?? o.offseason!.events, 1994);
  assert.ok(off.length > 0 && off.every((x) => !MODERN.test(x.headline) && !MODERN.test(x.dek)), 'the 1994 offseason stories');
  // Recruit ratings (user, 2026-12-03): no stars in a 1994 dynasty; Blue Chip, All-State, All-Area, nothing below.
  const RT = await import('../src/core/dynasty/recruitTier');
  const y26 = { ...d2, edition: '2026' } as typeof d2;
  assert.ok(RT.usesTiers(d2) && !RT.usesTiers(y26));
  assert.deepEqual([5, 4, 3, 2, 1, 0].map((n) => RT.starShort(d2, n)), ['Blue Chip', 'All-State', 'All-Area', '', '', '']);
  assert.equal(RT.starShort(y26, 4), '4★');
  assert.equal(RT.rated(d2, 2, 'QB Sam Hill'), 'QB Sam Hill');
  assert.equal(RT.rated(d2, 4, 'QB Sam Hill'), 'All-State QB Sam Hill');
  assert.equal(RT.starNoun(d2, 5, 2), '2 Blue Chip players');
  const STARS = /\d-star (?!prestige|coach)|\d★/;
  assert.ok(off.every((x) => !STARS.test(x.headline) && !STARS.test(x.dek)), `no recruit stars in the 1994 offseason stories: ${off.find((x) => STARS.test(x.headline) || STARS.test(x.dek))?.headline}`);
  assert.ok(off.some((x) => /Blue Chip|All-State/.test(x.headline + x.dek)), 'the stories name the ratings');
  const WG = await import('../src/core/dynasty/walshGen');
  const reps = JSON.stringify(WG.walshReports(d2, d2.seasons[1]));
  assert.ok(!/\d-star (freshman|player|recruit)/.test(reps), 'no recruit stars in the 1994 Walsh Reports');
  // Junior college transfers (user, 2026-12-03): about 6% of the pool, juniors mostly, signed like any recruit.
  const Rec = await import('../src/core/dynasty/recruiting');
  const pool = Rec.startRecruiting(o, Off.recruitTemplates(o), [], 11, o.seasons[o.seasons.length - 1].year + 1).prospects;
  const jcs = pool.filter((x) => x.jc);
  assert.ok(jcs.length / pool.length > 0.045 && jcs.length / pool.length < 0.075, `JC share of the pool: ${jcs.length} of ${pool.length}`);
  assert.ok(jcs.every((x) => (x.player.cls === 'JR' || x.player.cls === 'SO') && x.id < 0 && !x.fcs && x.from === null && !Rec.isTransfer(x)), 'a JC transfer is a junior or a sophomore, recruited like a high-school prospect');
  const jrs = jcs.filter((x) => x.player.cls === 'JR').length / jcs.length;
  assert.ok(jrs > 0.68 && jrs < 0.92, `about 80% juniors: ${jrs}`);
  const hsOvr = pool.filter((x) => !x.jc).reduce((a2, x) => a2 + x.player.ovr, 0) / (pool.length - jcs.length), jcOvr = jcs.reduce((a2, x) => a2 + x.player.ovr, 0) / jcs.length;
  assert.ok(jcOvr > hsOvr + 2, `older and readier: JC ${jcOvr.toFixed(1)} against high school ${hsOvr.toFixed(1)}`);
  const signedJc = d2.players.filter((x) => x.recruit?.jc);
  assert.ok(signedJc.length > 20 && signedJc.every((x) => ['SO', 'JR'].includes(x.cls) && x.recruit!.year === d2.seasons[1].year), `signed JC transfers keep their class: ${signedJc.length}`);
  assert.ok((d2.seasons[1].events ?? []).some((e) => e.kind === 'signed' && e.jc), 'the signing events mark them');
  assert.equal((await import('../src/core/dynasty/rules')).defaultRules({ edition: '2026' }).jcShare, 0, 'none in a 2026 dynasty');
  ok(`period wording: ${swaps.length} commit quotes swapped, ${said} quotes and ${off.length} offseason stories without a modern word; ${jcs.length} JC transfers in a pool of ${pool.length} (${Math.round(jrs * 100)}% juniors), ${signedJc.length} signed`);
}
coachChecks(d1, ok, { seasonRom: (x) => Off.seasonRom(x, x.seasons[0], rom, 1_800_000_000_000), offseason: { at: o, finish: (x) => Sim.simOffseason(x, Off.recruitTemplates(x)) } });
const s2 = d2.seasons[1];
assert.equal(s2.year, 1995);
assert.equal(weeksOf(s2.schedule), 12);
assert.deepEqual(checkSchedule(s2.schedule!, schoolList, s2.conf, '1994').broken, []);
assert.ok(d2.players.filter((p) => p.recruit && p.recruit.year === 1995).every((p) => p.first && p.last), 'new players have names');
const out2 = Off.seasonRom(d2, s2, rom, 1_800_000_100_000);
const sa = scheduleAddress(out2)!;
assert.equal(out2[sa + 4], 12);
assert.equal(readStamp(out2.subarray(DYN_AREA, DYN_AREA + 16))!.season, 2);
// Walsh Reports and the preseason poll for 1995 (the 1994 edition's bowls, its 107 teams), in the season ROM.
{
  const reps = seasonReports(d2, s2)!;
  assert.equal(reps.length, 107);
  for (const [t, x] of reps.entries()) assert.deepEqual(reportProblems(x.report), [], d2.teams[t].school);
  const back = readReports(out2);
  assert.ok(back.every((r, t) => r.offense === reps[t].report.offense && r.defense === reps[t].report.defense));
  const poll = preseasonPoll(d2, s2)!;
  assert.equal(poll.length, 107);
  assert.deepEqual(readPollSet(out2), pollSet(poll));
  ok(`1995 Walsh Reports for all 107 teams and the preseason poll (No. 1 ${d2.teams[poll[0].team].school}) in the season ROM`);
}
// No transfer portal in the 1994 edition (user, H-011): nobody enters it, moves or is offered from it.
{
  assert.equal(EDITIONS['1994'].transfers, false);
  assert.equal(EDITIONS['2026'].transfers, true);
  assert.deepEqual(Off.chooseTransfers(o, 21), []);
  assert.ok(o.players.every((p) => Off.transferChance(o, p) === 0));
  assert.ok(d2.players.every((p) => !(p.transfers ?? []).some((x) => x.year === 1994)), 'nobody transferred');
  const full = Rec.openRecruiting({ ...o, offseason: { ...o.offseason!, step: 'portal', portal: [1, 2, 3] } }, Off.recruitTemplates(o));
  assert.ok(full.offseason!.recruiting!.prospects.every((x) => x.id < 0 && x.from === null), 'no portal players in recruiting, even with an older portal list');
  ok('no transfer portal: no entries, no moves, no portal prospects');
}
ok(`offseason: ${d2.players.filter((p) => p.status === 'active').length} players in 1995, an 11-week schedule in the 1995 ROM`);

// ---- the 1994 SEC divisions in the dynasty's schedules (user, 2026-11-20)
{
  const T = (n: string) => schoolList.indexOf(n);
  const divPlay = (dd: typeof d2, east: number[]) => {
    const s = dd.seasons[1];
    const west = s.conf.map((c, t) => (c === 0 && !east.includes(t) ? t : -1)).filter((t) => t >= 0);
    for (const side of [east, west]) for (const t of side) {
      const opps = new Set(teamSchedule(s.schedule!, t).filter((x) => x).map((x) => x!.opp));
      const missing = side.filter((u) => u !== t && !opps.has(u));
      assert.deepEqual(missing.map((u) => schoolList[u]), [], `${schoolList[t]} plays its whole division`);
    }
    return west.length;
  };
  const east0 = ['Florida', 'Georgia', 'Kentucky', 'South Carolina', 'Tennessee', 'Vanderbilt'].map(T);
  assert.equal(divPlay(d2, east0), 6);
  // Tulane and Kentucky trade conferences: Tulane takes Kentucky's place in the East, the new schedule follows it.
  const cs = Conf.confSetupOf(d2, d2.seasons[1]);
  assert.deepEqual(cs.east!.slice().sort((x, y) => x - y), east0.slice().sort((x, y) => x - y));
  const conf = cs.conf.slice();
  conf[T('Tulane')] = 0; conf[T('Kentucky')] = cs.conf[T('Tulane')];
  const east = eastNow(cs.conf, cs.east!, conf, schoolList)!;
  const d3 = Conf.setConferences(d2, { ...cs, conf, east });
  assert.ok(d3.seasons[1].secEast!.includes(T('Tulane')) && !d3.seasons[1].secEast!.includes(T('Kentucky')));
  divPlay(d3, east);
  const out3 = Off.seasonRom(d3, d3.seasons[1], rom, 1_800_000_200_000);
  assert.deepEqual(readWideSeason(out3).east, east, 'the season ROM has the new East list');
  assert.equal(readTitleGames(out3)![0], 3);
  // Another number of teams: divisions off (the title game stays), and the schedule doesn't follow divisions.
  const conf4 = cs.conf.slice();
  conf4[T('Tulane')] = 0;
  const d4 = Conf.setConferences(d2, { ...cs, conf: conf4, east: eastNow(cs.conf, cs.east!, conf4, schoolList) });
  assert.equal(d4.seasons[1].secEast, null);
  assert.equal(readTitleGames(Off.seasonRom(d4, d4.seasons[1], rom, 1_800_000_300_000))![0], 1);
  ok('1994 SEC divisions: every SEC team plays its whole division; Tulane for Kentucky goes to the East in the schedule and the ROM; 13 teams turn them off');
}

// ---- user-defined rivalries in 1995 (user, 2026-11-16)
{
  const mine = [...rivalriesOf(d2).filter((r) => r.a !== 'Nebraska' && r.b !== 'Nebraska'), { a: 'Nebraska', b: 'Oklahoma', week: 2 }, { a: 'Pacific', b: 'Hawaii', week: 5 }];
  const r1 = setRivalries(d2, mine);
  const sc = r1.seasons[1].schedule!;
  const at = (n: string) => schoolList.indexOf(n);
  const inWeek = (a: string, b: string, w: number) => sc.games.some((x) => x.week === w && [x.visitor, x.home].sort().join() === [at(a), at(b)].sort().join());
  const z = sc.week0 ? 1 : 0; // a rivalry's week counts the weeks without Week 0
  assert.ok(inWeek('Nebraska', 'Oklahoma', 2 + z) && inWeek('Pacific', 'Hawaii', 5 + z));
  const ck = checkSchedule(sc, schoolList, r1.seasons[1].conf, '1994', rivalriesOf(r1));
  assert.deepEqual(ck.broken, []);
  assert.deepEqual(ck.missing, []);
  assert.equal(weeksOf(sc), 12);
  ok(`rivalries: Nebraska-Oklahoma in week 3, Pacific-Hawaii in week 6 (${ck.offWeek.length} out of their week)`);
}

// ---- conferences in the 1995 offseason (user, 2026-11-16)
{
  assert.match(Conf.confLock(d1) ?? '', /first season/);
  assert.equal(Conf.confLock(d2), null);
  const c0 = Conf.confSetupOf(d2, s2);
  assert.deepEqual(c0.titleGames, readTitleGames(rom) ?? EDITIONS['1994'].titleGames, 'the SEC title game with its divisions');
  assert.deepEqual(c0.conf, readWideSeason(rom).conf, 'the first alignment is the ROM\'s');
  const at = (n: string) => schoolList.indexOf(n);
  const c1 = { ...c0, conf: c0.conf.slice(), names: c0.names.slice() };
  c1.conf[at('Penn State')] = 0; // to the SEC (it plays in the West of the title game)
  c1.conf[at('Notre Dame')] = 1;
  // 1994: only the first conference (the SEC title game) needs 2 teams.
  const oneBigEast = { ...c1, conf: c1.conf.map((c, t) => (c === 6 && t !== c1.conf.indexOf(6) ? 10 : c)) };
  assert.deepEqual(Conf.confIssues(d2, oneBigEast), []);
  const oneSec = { ...c1, conf: c1.conf.map((c, t) => (c === 0 && t !== c1.conf.indexOf(0) ? 10 : c)) };
  assert.ok(Conf.confIssues(d2, oneSec).some((x) => /title game/.test(x)));
  const tooLate = { ...c1, start: c1.start.map((x, i) => (i === 0 ? 4 : x)) };
  assert.ok(Conf.confIssues(d2, tooLate).some((x) => /run past week 11/.test(x)), '11 weeks');
  const d3 = Conf.setConferences(d2, c1);
  const s3 = d3.seasons[1];
  assert.equal(weeksOf(s3.schedule), 12);
  assert.deepEqual(checkSchedule(s3.schedule!, schoolList, s3.conf, '1994').broken, []);
  const ps = at('Penn State');
  const psSec = s3.schedule!.games.filter((x) => (x.visitor === ps || x.home === ps) && s3.conf[x.visitor === ps ? x.home : x.visitor] === 0).length;
  assert.ok(psSec >= 7, `Penn State plays an SEC schedule (${psSec}; 13 teams: a bye in one of the 8 rounds)`);
  const out3 = Off.seasonRom(d3, s3, rom, 1_800_000_100_000);
  assert.deepEqual(readWideSeason(out3).conf, c1.conf);
  assert.equal(out3[scheduleAddress(out3)! + 4], 12);
  // Title game switches (H-011): a Big Ten title game, the SEC's without divisions; no new schedule for them.
  const c2 = { ...c1, titleGames: c1.titleGames.slice() };
  c2.titleGames[1] = TG_ON; c2.titleGames[0] = TG_ON;
  const oneBig = { ...c2, conf: c2.conf.map((c, t) => (c === 1 && t !== c2.conf.indexOf(1) ? 10 : c)) };
  assert.ok(Conf.confIssues(d3, oneBig).some((x) => /title game/.test(x)), 'a conference with a title game needs 2 teams');
  const d4 = Conf.setConferences(d3, c2);
  assert.equal(d4.seasons[1].schedule, s3.schedule, 'title games keep the schedule');
  if (readTitleGames(rom)) {
    assert.deepEqual(readTitleGames(Off.seasonRom(d4, d4.seasons[1], rom, 1_800_000_100_000)), c2.titleGames);
  } else {
    assert.throws(() => Off.seasonRom(d4, d4.seasons[1], rom), /title games/, 'a ROM without the switches refuses changed ones');
    assert.ok(Off.seasonRom(d3, s3, rom), 'and takes the default ones');
  }
  ok(`conferences: Penn State to the SEC (${psSec} SEC games), Notre Dame to the Big Ten, into the 1995 ROM; title game switches${readTitleGames(rom) ? ' written' : ' refused by this older ROM'}`);
}

// Team OVRs from the rosters (H-016, ovrfit94): from 1994 test36 the ROM's own OVRs are this method's, so the
// app's port gives them back (within 1 point: the ROM's reference was the OVRs before test36).
{
  const s0 = d0.seasons[0];
  const got = teamOvrs1994(s0.bw!, s0.teamOvr!);
  const off = got.map((g, t) => Math.max(Math.abs(g.off - s0.teamOvr![t].off), Math.abs(g.def - s0.teamOvr![t].def)));
  if (hasSimSettings(rom)) {
    assert.ok(Math.max(...off) <= 1 && off.filter((x) => x).length <= 5, `test36 on: ${off.filter((x) => x).length} teams differ`);
    ok(`team OVRs from the rosters: the ROM's ${off.filter((x) => x === 0).length} of 107 exactly, the rest within 1`);
  } else ok('team OVRs: a ROM before test36 (its OVRs are not from the rosters; not compared)');
}

// The first season's preseason poll: the real 1994 AP poll the ROM sets (POLL94), without points; later seasons the app's.
{
  const p1 = preseasonPoll(d0, d0.seasons[0])!;
  assert.deepEqual(p1.slice(0, AP_1994_PRESEASON.length).map((p) => d0.teams[p.team].school), AP_1994_PRESEASON, 'every AP school found, in order');
  assert.ok(p1.every((p) => p.real) && p1.length === 107);
  ok(`first season's poll: the real 1994 AP poll (No. 1 ${d0.teams[p1[0].team].school}), then the rest by OVR`);
}

if (realPath) {
  // A first season played on the plain ROM with the Real schedule (rc.20 on): the games against hidden I-AA opponents
  // (outside.ts, H-075) count in the season team's record, with the opponent's name from the ROM.
  const { outsideName, outsideOf } = await import('../src/core/dynasty/outside');
  const dr = importSave(d0, stamp(new Uint8Array(readFileSync(realPath)))).dynasty;
  const vr = seasonView(dr, dr.seasons[0]);
  const og = vr.games.filter((g) => outsideOf(g) !== null);
  assert.ok(og.length > 0, 'the save has games against hidden opponents (a Real schedule season of rc.20 or later)');
  assert.ok(og.every((g) => dr.outside?.[g.outside!]), 'each hidden opponent has a name');
  for (const r of vr.records) {
    let n = 0;
    for (const g of vr.games) if (g.vs !== null && (g.visitor === r.team || g.home === r.team)) n++;
    assert.equal(r.w + r.l + r.t, n, `${dr.teams[r.team].school}: every game played is in the record`);
  }
  const g = og.find((x) => x.vs !== null)!, t = (g.visitor ?? g.home)!;
  ok(`a Real schedule season: ${og.length} games against hidden opponents count (${dr.teams[t].school} ${g.visitor === t ? 'at' : 'vs.'} ${outsideName(dr, g.outside!)})`);
}

console.log(`\n${passed} passed (${EDITIONS['1994'].name})`);
