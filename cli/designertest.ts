// Team Designer (H-080) core checks: npm run test:designer -- BW95 CF97 [ELEVATED_2026] [ELEVATED_1994]
// - A CF97 team written by the Designer into the original game draws exactly as Team Swap's swap of it does.
// - A team read from a ROM and written back draws as before (logo, wordmark, helmet), with its names and uniforms.
// - The 2026 Season Edition: a team written into a packed slot (36-137) and an in-place slot (0-35); every other team
//   block byte for byte the same, no block across a 64 KB bank, the new team reads back as written.
import { readFileSync } from 'node:fs';
import { rl, rw } from '../src/core/bytes';
import { BW_TABLE, parseBw95 } from '../src/core/bw95';
import { parseCf97 } from '../src/core/cf97';
import { buildRom, defaultSlot } from '../src/core/build';
import { unzipRom } from '../src/core/romfile';
import { artFromSprites, trimArt, type Art } from '../src/core/designer/art';
import { blockBytes, teamFromBw, teamFromCf, type CustomTeam } from '../src/core/designer/team';
import { ktabOf, readKits } from '../src/core/kits';
import { hasReport, readReport, readReports } from '../src/core/walshReports';
import { hasNames, nameTables, readTeamNames } from '../src/core/designer/names';
import { newTeamReport } from '../src/core/designer/walshNew';
import { moveTeam, PACK, PACK94, SEASON_TABLES, writeTeam } from '../src/core/designer/write';
import { helmetFrom, wordmarkFromName } from '../src/core/designer/make';
import { readTeamFile, teamFile } from '../src/core/designer/teamFile';
import { artTiles, newLogo } from '../src/core/designer/team';
import { createRequire } from 'node:module';
import { openRosterRom, readPlayer } from '../src/core/rosterRom';
import { romIsV8 } from '../src/core/rosterV8';
import { readFineOffsets } from '../src/core/dynasty/fine';
import { makeRoster, teamStrengths } from '../src/core/designer/roster';
import { colorsUsed } from '../src/core/designer/art';
import { convertPicture } from '../src/core/designer/convert';
import { CLASSIC_TEMPLATES, DECAL_DEFAULT, MODERN_TEMPLATES, colorCount, decalFromArt, defaultBuild, fitHelmet, renderBuild, templates, type HelmetData } from '../src/core/designer/helmet';

let fails = 0, passes = 0;
const ok = (c: boolean, m: string) => { if (c) passes++; else { fails++; console.log('FAIL', m); } };
async function load(p: string) {
  const b = new Uint8Array(readFileSync(p));
  return p.toLowerCase().endsWith('.zip') ? (await unzipRom(b)).data : b;
}
const same = (a: Art, b: Art) => { const x = trimArt(a), y = trimArt(b); return x.w === y.w && x.h === y.h && x.px.every((v, i) => v === y.px[i]); };
const pal = (t: { mascot: { palette: number[] | null } }) => t.mascot.palette!.join(',');
function drawsAs(rom: Uint8Array, slot: number, t: CustomTeam, label: string, teams = slot + 1) {
  const now = parseBw95(rom, teams)[slot];
  ok(now.school === t.school && now.city === t.city && now.nickname === t.nickname, `${label}: names`);
  ok(now.home.join() === t.home.join() && now.away.join() === t.away.join(), `${label}: uniforms`);
  ok(pal(now) === t.palette.join(','), `${label}: palette`);
  ok(same(artFromSprites(now.mascot.tiles, now.mascot.groups[0]), t.logo), `${label}: big logo`);
  ok(same(artFromSprites(now.mascot.tiles, now.mascot.groups[1]), t.logo), `${label}: small logo`);
  ok(same(artFromSprites(now.mascot.tiles, now.mascot.groups[2]), t.wordmark), `${label}: wordmark`);
  ok(same(artFromSprites(now.helmet.tiles, now.helmet.groups[0]), t.helmet), `${label}: helmet`);
}

const [bwPath, cfPath, widePath, path94] = process.argv.slice(2);
const base = await load(bwPath);
const cfRom = await load(cfPath);
const bw = parseBw95(base);
const cf = parseCf97(cfRom);

// 1. Original game: the Designer and Team Swap give the same team.
const tulane = cf.find((t) => t.school === 'Tulane')!;
const pitt = bw.findIndex((t) => t.school === 'Pitt');
const swap = buildRom(base, bw, cf, [defaultSlot(bw[pitt], tulane)]).rom;
const team = teamFromCf(tulane, bw[pitt]);
const des = writeTeam(base, pitt, { ...team, ...{ school: defaultSlot(bw[pitt], tulane).school } });
const a = parseBw95(swap)[pitt], b = parseBw95(des)[pitt];
for (const g of [0, 1, 2]) ok(same(artFromSprites(a.mascot.tiles, a.mascot.groups[g]), artFromSprites(b.mascot.tiles, b.mascot.groups[g])), `base: Tulane group ${g} as Team Swap draws it`);
ok(same(artFromSprites(a.helmet.tiles, a.helmet.groups[0]), artFromSprites(b.helmet.tiles, b.helmet.groups[0])), 'base: Tulane helmet as Team Swap draws it');
drawsAs(des, pitt, team, 'base: Tulane in Pitt');
for (let i = 0; i < 36; i++) if (i !== pitt) {
  const x = rl(base, BW_TABLE + 4 * i), n = rw(base, x) + 0x80;
  ok(base.subarray(x, x + n).every((v, k) => des[x + k] === v), `base: team ${i} unchanged`);
}

// 2. Read and write back: every BW95 team (its small logo becomes both logos).
let back = 0;
for (const t of bw) {
  const ct = teamFromBw(t);
  try {
    const out = writeTeam(base, t.index, ct);
    drawsAs(out, t.index, ct, `base: ${t.school} back`);
    back++;
  } catch (e) { console.log(`  ${t.school}: ${(e as Error).message}`); }
}
console.log(`base: ${back} of 36 teams written back (${bw.filter((t) => blockBytes(teamFromBw(t)) > 3800).length} over 3,800 bytes)`);

// 2b. A team made here from nothing: a drawn logo, the made wordmark and helmet; the team file round trip.
const logo = newLogo();
for (let y = 0; y < logo.h; y++) for (let x = 0; x < logo.w; x++) { const d = Math.hypot(x - 36, y - 24); if (d < 22) logo.px[y * logo.w + x] = d > 19 ? 2 : 1; }
const made: CustomTeam = {
  school: 'Alabama Tech', city: 'Huntsville', nickname: 'Firebirds',
  palette: [0, 0x22a, 0xeee, 0x622, 0x0, 0x444, 0x888, 0xccc, 0x0, 0x0, 0x0, 0x0, 0x0, 0x0, 0x0, 0x0],
  logo, wordmark: wordmarkFromName('Alabama Tech', 1, 3), helmet: helmetFrom({ shell: 1, shade: 3, stripe: 2, mask: 2, logo }),
  home: bw[pitt].home.slice(), away: bw[pitt].away.slice(), endZone: 0x22a, celebration: [0xeee, 0x22a, 0x22a],
};
ok(artTiles(made).helmetTiles <= 36, `made: helmet ${artTiles(made).helmetTiles} tiles`);
const madeRom = writeTeam(base, pitt, made);
drawsAs(madeRom, pitt, made, 'base: a made team');
const again = readTeamFile(JSON.stringify(teamFile(made)));
ok(JSON.stringify(teamFile(again)) === JSON.stringify(teamFile(made)), 'team file: same team back');
let bad = 0; try { readTeamFile('{"app":"x"}'); } catch { bad++; } ok(bad === 1, 'team file: refuses another file');
console.log(`made team: ${blockBytes(made)} bytes, tiles ${JSON.stringify(artTiles(made))}`);

// 2c. The helmet builder: every template, both styles, with the made logo, fitted into the palette and written.
{
  const T = templates(JSON.parse(readFileSync(new URL('../public/data/designer/helmets.json', import.meta.url), 'utf8')) as HelmetData);
  for (const [style, list] of [['classic', CLASSIC_TEMPLATES], ['modern', MODERN_TEMPLATES]] as const) for (const template of list) {
    const b = { ...defaultBuild(style), template };
    const px = renderBuild(T, b, decalFromArt(made.logo, made.palette));
    const fit = fitHelmet(px, made.palette, [made.logo, made.wordmark]);
    const t2 = { ...made, palette: fit.palette, helmet: fit.helmet, helmetBuild: b };
    ok(colorCount(px) <= 15 && artTiles(t2).helmetTiles <= 36, `helmet ${style} ${template}: ${colorCount(px)} colors, ${artTiles(t2).helmetTiles} tiles`);
    ok(made.palette.every((w, i) => !colorsUsed(made.logo).has(i) || fit.palette[i] === w), `helmet ${style} ${template}: the logo's colors keep their slots`);
    if (template === list[5]) drawsAs(writeTeam(base, pitt, t2), pitt, t2, `base: built ${style} helmet`);
  }
  // The port against the Assets lane's core.js, when its path is given: HELMET_CORE=/path/web/core.js
  if (process.env.HELMET_CORE) {
    const ref = createRequire(import.meta.url)(process.env.HELMET_CORE);
    let diff = 0;
    for (const [style, list] of [['classic', CLASSIC_TEMPLATES], ['modern', MODERN_TEMPLATES]] as const) for (const template of list) {
      const b = { ...defaultBuild(style), template }, R = Array.from(T.roles(style, template)), lg = decalFromArt(made.logo, made.palette);
      const a = renderBuild(T, b, lg);
      const r = style === 'classic' ? ref.renderClassic(R, b.shell, b.mask, b.parts, T.blackmask) : ref.renderModern(R, b.shell, b.mask, b.parts);
      ref.applyDecal(r, style, R, Array.from(T.area(style)), lg, { ...DECAL_DEFAULT[style], ...b.decal }, b.ring);
      for (let i = 0; i < 2304; i++) if (String(a[i]) !== String(r[i])) diff++;
    }
    ok(diff === 0, `helmet: the port draws as core.js (${diff} pixels differ)`);
  }
}

// 2d. A made roster: written with the team, read back as made; its strength lands near the target.
for (const [label, rom] of [['base', base]] as [string, Uint8Array][]) checkRoster(label, rom, pitt);
function checkRoster(label: string, rom: Uint8Array, slot: number) {
  const rr = openRosterRom(rom);
  const made = makeRoster(rr, slot, 50, 'balanced', 3);
  const out = writeTeam(rom, slot, teamFromBw(parseBw95(rom, slot + 1)[slot]), made);
  const back = openRosterRom(out);
  const v8 = romIsV8(back);
  let same = 0;
  for (const m of made.players) {
    const p = readPlayer(back, slot, m.slot);
    const fine = p.ratings.map((v, i) => (i === 0 ? v : v8 ? 16 * v + readFineOffsets(out, slot, m.slot)[i] : 16 * v + 8));
    if (p.numberByte === m.numberByte && fine.every((f, i) => i === 0 ? f === m.fine[0] : Math.abs(f - m.fine[i]) <= (v8 ? 0 : 8))) same++;
  }
  ok(same === made.players.length, `${label}: made roster reads back (${same} of ${made.players.length})`);
  ok(new Set(made.players.map((m) => m.numberByte)).size === made.players.length, `${label}: no jersey number twice`);
  const st = teamStrengths(back).find((t) => t.index === slot)!.strength;
  ok(st >= 25 && st <= 75, `${label}: strength 50 made, measured ${st}`);
  // names (H-080, NAM1): the made players' names and classes, every other team's as before
  if (hasNames(rom)) {
    const names = readTeamNames(out, slot)!;
    ok(made.players.every((m) => m.name && names[m.slot]?.first === m.name.first && names[m.slot]?.last === m.name.last && names[m.slot]?.cls === m.name.cls), `${label}: made players' names written`);
    const teams = nameTables(rom).map((t) => (rom[t + 4] << 8) | rom[t + 5])[0];
    let others = 0;
    for (let i = 0; i < teams; i++) if (i !== slot && JSON.stringify(readTeamNames(out, i)) === JSON.stringify(readTeamNames(rom, i))) others++;
    ok(others === teams - 1, `${label}: every other team's names as before (${others} of ${teams - 1})`);
    // the long way: names that don't fit in place go into the free room, both tables repointed
    const long = { ...made, players: made.players.map((m, k) => ({ ...m, name: { cls: k % 4, first: 'Bartholomew', last: `Montgomeryville${k}` } })) };
    const out2 = writeTeam(rom, slot, teamFromBw(parseBw95(rom, slot + 1)[slot]), long);
    const n2 = readTeamNames(out2, slot)!;
    ok(long.players.every((m) => n2[m.slot]?.last === m.name.last), `${label}: long names moved to the free room`);
    const tabs = nameTables(out2);
    const ptr = (d: Uint8Array, t: number) => ((d[t + 8 + 4 * slot] << 24) | (d[t + 9 + 4 * slot] << 16) | (d[t + 10 + 4 * slot] << 8) | d[t + 11 + 4 * slot]) >>> 0;
    ok(tabs.length === 2 && ptr(out2, tabs[0]) === ptr(out2, tabs[1]) && ptr(out2, tabs[0]) !== ptr(rom, tabs[0]), `${label}: both names tables repointed`);
    let others2 = 0;
    for (let i = 0; i < teams; i++) if (i !== slot && JSON.stringify(readTeamNames(out2, i)) === JSON.stringify(readTeamNames(rom, i))) others2++;
    ok(others2 === teams - 1, `${label}: the long way leaves every other team's names`);
  }
}

// 2e. A picture converted into the logo: fits the canvas, the palette's other pieces keep their colors, at most 15.
{
  const W = 300, H = 200, rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = 4 * (y * W + x), d = Math.hypot(x - 150, y - 100);
    if (d < 95) { rgba[i] = (x * 255) / W; rgba[i + 1] = (y * 255) / H; rgba[i + 2] = d > 80 ? 255 : 40; rgba[i + 3] = 255; }
  }
  const r = convertPicture(rgba, W, H, made.logo, made.palette, [made.wordmark, made.helmet]);
  const tr = trimArt(r.art);
  ok(tr.w <= made.logo.w && tr.h <= made.logo.h && tr.w > 40, `convert: fits the logo canvas (${tr.w} × ${tr.h})`);
  ok(made.palette.every((w, i) => ![...colorsUsed(made.wordmark), ...colorsUsed(made.helmet)].includes(i) || r.palette[i] === w), 'convert: the other pieces keep their colors');
  ok(new Set([...colorsUsed(r.art), ...colorsUsed(made.wordmark), ...colorsUsed(made.helmet)]).size <= 15, `convert: at most 15 colors (${r.merged} merged)`);
}

// 3. The 2026 Season Edition.
if (widePath) {
  const wide = await load(widePath);
  const all = parseBw95(wide, PACK.last + 1);
  for (const slot of [10, 50, PACK.first, PACK.last]) {
    const ct = teamFromCf(tulane, all[slot]);
    const out = writeTeam(wide, slot, ct);
    drawsAs(out, slot, ct, `2026: Tulane in ${all[slot].school} (${slot})`);
    for (let i = 0; i <= PACK.last; i++) if (i !== slot) {
      const x0 = rl(wide, BW_TABLE + 4 * i), x1 = rl(out, BW_TABLE + 4 * i), n = rw(wide, x0) + 0x80;
      ok(wide.subarray(x0, x0 + n).every((v, k) => out[x1 + k] === v), `2026 (${slot}): team ${i} unchanged`);
      if (i >= PACK.first) ok(x1 >> 16 === (x1 + rw(out, x1) + 0x80 - 1) >> 16, `2026 (${slot}): team ${i} inside one bank`);
    }
    const others = (rom: Uint8Array) => { const out: number[] = []; for (let i = PACK.last + 1; i < 300; i++) { const v = rl(rom, BW_TABLE + 4 * i); out.push(v); } return out.join(); };
    ok(others(wide) === others(out), `2026 (${slot}): the table past the season teams unchanged`);
    const roster = (rom: Uint8Array) => { const x = rl(rom, BW_TABLE + 4 * slot); return Array.from(rom.subarray(x + rw(rom, x), x + rw(rom, x) + 0x80)).join(); };
    ok(roster(wide) === roster(out), `2026 (${slot}): roster kept`);
    const after = rl(out, BW_TABLE + 4 * PACK.last) + rw(out, rl(out, BW_TABLE + 4 * PACK.last)) + 0x80;
    const before = rl(wide, BW_TABLE + 4 * PACK.last) + rw(wide, rl(wide, BW_TABLE + 4 * PACK.last)) + 0x80;
    ok(after <= PACK.limit, `2026 (${slot}): blocks end below 0x290000`);
    for (let k = Math.min(after, before); k < Math.max(after, before); k++) if (k >= after && out[k] !== 0xff) { ok(false, `2026 (${slot}): FF after the blocks`); break; }
    for (let k = before; k < PACK.limit; k++) if (out[k] !== wide[k]) { ok(false, `2026 (${slot}): bytes past the old end changed at ${k.toString(16)}`); break; }
  }
  checkRoster('2026', wide, 50);
  const m50 = writeTeam(wide, 50, made);
  drawsAs(m50, 50, made, '2026: a made team in 50');
  let wback = 0;
  for (const t of all) {
    try { const out = writeTeam(wide, t.index, teamFromBw(t)); drawsAs(out, t.index, teamFromBw(t), `2026: ${t.school} back`); wback++; }
    catch (e) { console.log(`  2026 ${t.school}: ${(e as Error).message}`); }
  }
  console.log(`2026: ${wback} of ${all.length} teams written back`);
  seasonTableChecks('2026', wide, 20, teamFromCf(tulane, all[20]));
  moveChecks('2026', wide, [[10, 60], [60, 40], [100, 137], [40, 0]], PACK.last + 1);
}

/** The steppers' A-Z order (0x218300 / 0x218400): sorted by the names now in the ROM, the two lists matching, and every
 *  team but `slot` in the order it had. */
function orderCheck(what: string, rom: Uint8Array, out: Uint8Array, slot: number, n: number) {
  const T = SEASON_TABLES;
  const ord = [...out.subarray(T.order, T.order + n)], before = [...rom.subarray(T.order, T.order + n)];
  const names = parseBw95(out, n).map((t) => t.school);
  ok(ord.every((t, i) => i === 0 || names[ord[i - 1]].localeCompare(names[t], 'en', { sensitivity: 'base' }) <= 0), `${what}: A-Z order sorted with ${names[slot]}`);
  ok(ord.every((t, i) => out[T.position + t] === i), `${what}: the position list matches`);
  ok(ord.filter((t) => t !== slot).join() === before.filter((t) => t !== slot).join(), `${what}: the other teams keep their order`);
}

/** A team moved into another slot (a dynasty's team back in another team's place) draws as it did. */
function moveChecks(ed: string, rom: Uint8Array, pairs: [number, number][], teams: number) {
  const all = parseBw95(rom, teams);
  for (const [from, to] of pairs) {
    let out: Uint8Array;
    try { out = moveTeam(rom, to, rom, from); } catch (e) { ok(false, `${ed}: move ${from} → ${to}: ${(e as Error).message}`); continue; }
    const a = all[from], b = parseBw95(out, teams)[to];
    ok(a.school === b.school && a.city === b.city && a.nickname === b.nickname && a.home.join() === b.home.join(), `${ed}: ${a.school} in ${all[to].school}'s place: names, uniforms`);
    for (const g of [0, 1, 2]) ok(same(artFromSprites(a.mascot.tiles, a.mascot.groups[g]), artFromSprites(b.mascot.tiles, b.mascot.groups[g])), `${ed}: ${a.school} → ${to}: mascot group ${g}`);
    ok(same(artFromSprites(a.helmet.tiles, a.helmet.groups[0]), artFromSprites(b.helmet.tiles, b.helmet.groups[0])), `${ed}: ${a.school} → ${to}: helmet`);
    const T = SEASON_TABLES;
    ok(rw(out, T.endZone + 2 * to) === rw(rom, T.endZone + 2 * from) && rl(out, T.stunt + 4 * to) === rl(rom, T.stunt + 4 * from), `${ed}: ${a.school} → ${to}: end zone and card stunt`);
    orderCheck(`${ed}: ${a.school} → ${to}`, rom, out, to, ed === '1994' ? PACK94.seasonLast + 1 : PACK.last + 1);
    if (from < readKits(rom).length && to < readKits(rom).length) ok(JSON.stringify(readKits(out)[to]) === JSON.stringify(readKits(rom)[from]), `${ed}: ${a.school} → ${to}: its alternate uniforms`);
    if (hasReport(rom, from) && hasReport(rom, to)) ok(readReport(out, to).offense.trimEnd() === readReport(rom, from).offense.trimEnd(), `${ed}: ${a.school} → ${to}: its Walsh Report`);
    const x = rl(out, BW_TABLE + 4 * to), x0 = rl(rom, BW_TABLE + 4 * to);
    ok(out.subarray(x + rw(out, x), x + rw(out, x) + 0x80).join() === rom.subarray(x0 + rw(rom, x0), x0 + rw(rom, x0) + 0x80).join(), `${ed}: ${a.school} → ${to}: the slot's roster kept`);
  }
}

/** End zone, card stunt and short names in a Season Edition (H-080, ROM lane's reply 2 and 3). */
function seasonTableChecks(ed: '2026' | '1994', rom: Uint8Array, slot: number, ct: ReturnType<typeof teamFromCf>) {
  const T = SEASON_TABLES;
  const shorts = (r: Uint8Array, at: number) => { const o: number[] = []; for (let a = at; rw(r, a) !== 0xffff; a += 6) o.push(rw(r, a)); return o; };
  ok(T.shortNames.some((at) => shorts(rom, at).includes(slot)), `${ed}: team ${slot} has a short name before`);
  const out = writeTeam(rom, slot, { ...ct, endZone: 0x0246, celebration: [0x0eee, 0x0222, 0x0444] });
  ok(rw(out, T.endZone + 2 * slot) === 0x0246, `${ed}: end zone written`);
  orderCheck(`${ed}: ${ct.school} in ${slot}`, rom, out, slot, ed === '1994' ? PACK94.seasonLast + 1 : PACK.last + 1);
  ok(rl(out, T.stunt + 4 * slot) === T.genericStunt, `${ed}: the generic card stunt`);
  ok([0, 1, 2].map((i) => rw(out, T.cheer[ed] + 6 * slot + 2 * i)).join() === [0x0eee, 0x0222, 0x0444].join(), `${ed}: card stunt colors written`);
  ok(T.shortNames.every((at) => !shorts(out, at).includes(slot) && shorts(out, at).length === shorts(rom, at).length), `${ed}: its old short names off, the others kept`);
  // alternate uniforms and the Walsh Report (H-080, 2026-12-05)
  const kit = { helmets: [[0x0e00, 0x0a00, 0x0eee]], dark: [], white: [[0x0e00, 0x0eee, 0x0ccc, 0x0aaa]], pants: [], whiteHome: true };
  const walsh = newTeamReport({ school: ct.school, nickname: ct.nickname, coach: 'Joe Smith', offense: 3, defense: 1, players: [{ pos: 'QB', number: 7, ovr: 80 }, { pos: 'LDE', number: 91, ovr: 84 }] });
  const k2 = writeTeam(rom, slot, { ...ct, kit, walsh });
  ok(JSON.stringify(readKits(k2)[slot]) === JSON.stringify(kit), `${ed}: alternate uniforms written`);
  ok(readKits(k2).every((k, i) => i === slot || JSON.stringify(k) === JSON.stringify(readKits(rom)[i])), `${ed}: other teams' alternate uniforms unchanged`);
  ok(JSON.stringify(readKits(out)[slot]) === JSON.stringify({ helmets: [], dark: [], white: [], pants: [], whiteHome: false }), `${ed}: no alternates = the replaced team's cleared`);
  const rep = readReport(k2, slot);
  ok(rep.offense.trimEnd() === walsh.offense && rep.defense.trimEnd() === walsh.defense, `${ed}: Walsh Report written`);
  ok(readReports(k2).every((r, i) => i === slot || (r.offense === readReports(rom)[i].offense && r.defense === readReports(rom)[i].defense)), `${ed}: other Walsh Reports unchanged`);
  for (const [at, n] of [[T.endZone, 2], [T.stunt, 4], [T.cheer[ed], 6]] as const) {
    let same = true;
    for (let k = 0; k < 140 * n; k++) if (Math.floor(k / n) !== slot && out[at + k] !== rom[at + k]) same = false;
    ok(same, `${ed}: other teams' entries unchanged at ${at.toString(16)}`);
  }
}

// 4. The 1994 Season Edition (ROM lane's packing rule).
if (path94) {
  const r94 = await load(path94);
  const all = parseBw95(r94, PACK94.last + 1);
  const big = teamFromCf(tulane, all[0]);
  for (const slot of [10, 40, 106, 107, PACK94.last]) {
    const ct = teamFromCf(tulane, all[slot]);
    for (const [what, t] of [['Tulane', ct], ['a large team', { ...big, logo: made.logo, wordmark: made.wordmark }]] as const) {
      let out: Uint8Array;
      try { out = writeTeam(r94, slot, t as typeof ct); } catch (e) { ok(false, `1994: ${what} in ${slot}: ${(e as Error).message}`); continue; }
      drawsAs(out, slot, t as typeof ct, `1994: ${what} in ${all[slot].school} (${slot})`);
      const x = rl(out, BW_TABLE + 4 * slot), len = rw(out, x) + 0x80;
      ok(x % 2 === 0 && (slot < 36 || (x + rw(out, x)) % 4 === 0), `1994 (${slot}): block even${slot < 36 ? '' : ', roster 4-aligned'}`);
      if (slot >= 36) ok(x >> 16 === (x + len - 1) >> 16, `1994 (${slot}): inside one 64 KB line`);
      const spans: [number, number][] = [];
      for (let i = 0; i <= PACK94.last; i++) if (i !== slot) {
        const x0 = rl(r94, BW_TABLE + 4 * i), x1 = rl(out, BW_TABLE + 4 * i), n = rw(r94, x0) + 0x80;
        ok(x0 === x1 && r94.subarray(x0, x0 + n).every((v, k) => out[x0 + k] === v), `1994 (${slot}): team ${i} unchanged`);
        spans.push([x0, x0 + n]);
        if (x < x0 + n && x0 < x + len) ok(false, `1994 (${slot}): overlaps team ${i}`);
      }
      // every changed byte is the slot's old or new block, its table entry, its season tables or the checksum
      const old = rl(r94, BW_TABLE + 4 * slot), oldLen = rw(r94, old) + 0x80;
      const T = SEASON_TABLES;
      const allowed: [number, number][] = [[old, old + oldLen], [x, x + len], [BW_TABLE + 4 * slot, BW_TABLE + 4 * slot + 4], [0x18e, 0x190], [0x1e6430, 0x1e6434],
        [T.endZone + 2 * slot, T.endZone + 2 * slot + 2], [T.stunt + 4 * slot, T.stunt + 4 * slot + 4], [T.cheer['1994'] + 6 * slot, T.cheer['1994'] + 6 * slot + 6],
        ...T.shortNames.map((a) => [a, a + 6 * 60] as [number, number]), [T.order, T.order + 107], [T.position, T.position + 107]]; // the A-Z order
      const ratingsOk = (k: number) => (k >= 0x218000 && k < 0x218400) || (k >= ktabOf(r94).at && k < ktabOf(r94).at + ktabOf(r94).size); // Elevated's OVR table; the uniforms table (the slot's alternates cleared)
      let bad = -1;
      for (let k = 0; k < r94.length; k++) if (out[k] !== r94[k] && !allowed.some(([a, b]) => k >= a && k < b) && !ratingsOk(k)) { bad = k; break; }
      ok(bad < 0, `1994 (${slot}): nothing else changed${bad >= 0 ? ` (first at ${bad.toString(16)})` : ''}`);
    }
  }
  let back = 0;
  for (const t of all) {
    try { const out = writeTeam(r94, t.index, teamFromBw(t)); drawsAs(out, t.index, teamFromBw(t), `1994: ${t.school} back`); back++; }
    catch (e) { console.log(`  1994 ${t.school}: ${(e as Error).message}`); }
  }
  console.log(`1994: ${back} of ${all.length} teams written back`);
  seasonTableChecks('1994', r94, 33, teamFromCf(tulane, all[33]));
  checkRoster('1994', r94, 40);
  moveChecks('1994', r94, [[10, 60], [60, 40], [100, 106], [40, 0], [5, 120]], PACK94.last + 1);
}
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
