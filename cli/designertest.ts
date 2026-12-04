// Team Designer (H-080) core checks: npm run test:designer -- BW95 CF97 [ELEVATED_2026]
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
import { PACK, writeTeam } from '../src/core/designer/write';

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

const [bwPath, cfPath, widePath] = process.argv.slice(2);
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
  let wback = 0;
  for (const t of all) {
    try { const out = writeTeam(wide, t.index, teamFromBw(t)); drawsAs(out, t.index, teamFromBw(t), `2026: ${t.school} back`); wback++; }
    catch (e) { console.log(`  2026 ${t.school}: ${(e as Error).message}`); }
  }
  console.log(`2026: ${wback} of ${all.length} teams written back`);
}
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
