// Long-run study of scouting (gems / busts, archetype minimums, CPU scouting): run in a repo dir, write rows.
//   npx tsx cli/scoutstudy.ts REPO ROM SEEDS SEASONS OUT.json   (REPO: this checkout, or a worktree of an older main to compare)
import { writeFileSync } from 'node:fs';
const [repo, romPath, seedsArg = '2', seasonsArg = '12', out] = process.argv.slice(2);
const sim = await import(`${repo}/cli/dynastysim.ts`);
const { seasonView } = await import(`${repo}/src/core/dynasty/derive.ts`);
const { setRatingScale } = await import(`${repo}/src/core/dynasty/ratings.ts`);
let sc: any = null; try { sc = await import(`${repo}/src/core/dynasty/scouting.ts`); } catch { /* old code */ }
const rom = await sim.loadRom(romPath);
const P4 = new Set(['SEC', 'Big Ten', 'ACC', 'Big 12']);
const BB = new Set(['Alabama', 'Georgia', 'Ohio State', 'Texas', 'Michigan', 'Notre Dame', 'Oregon', 'LSU', 'Clemson', 'USC', 'Oklahoma', 'Penn State']);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
const q = (xs: number[], f: number) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(f * (s.length - 1))]; };
const rows: any[] = [], signings: any[] = [];
for (let seed = 1; seed <= Number(seedsArg); seed++) {
  let d = sim.newDynasty(rom, seed);
  setRatingScale(d.ratingsV === 8);
  for (let k = 0; k < Number(seasonsArg); k++) {
    d = sim.playSeason(d, rom, seed * 1000 + k);
    const s0 = d.seasons[d.seasons.length - 1];
    const conf = (t: number) => s0.confNames[s0.conf[t]];
    const tier = (t: number) => (P4.has(conf(t)) ? 'P4' : conf(t) === 'Independents' ? 'IND' : 'G5');
    const v = seasonView(d, s0);
    d = sim.runOffseason(d, seed * 7919 + k, {
      beforeSigning: (x: any) => {
        for (const p of x.offseason.recruiting.prospects) {
          if (p.committed === null || p.id > 0 || p.fcs) continue;
          signings.push({ seed, k, stars: p.stars, ovr: p.player.ovr, pot: p.player.pot, tier: tier(p.committed), kind: sc ? sc.surpriseOf(p).kind : null, arch: p.player.arch ?? '' });
        }
      },
    });
    const s = d.seasons[d.seasons.length - 1];
    const str: number[] = sim.strengths(d, rom);
    const teams = d.teams.map((t: any) => t.index);
    const p4 = teams.filter((t: number) => tier(t) === 'P4'), g5 = teams.filter((t: number) => tier(t) === 'G5');
    const act = d.players.filter((p: any) => p.status === 'active');
    const ovr = act.map((p: any) => p.ovr);
    const sorted = teams.slice().sort((a: number, b: number) => str[b] - str[a]);
    rows.push({
      seed, season: k + 1, year: s.year,
      strP4: +mean(p4.map((t: number) => str[t])).toFixed(2), strG5: +mean(g5.map((t: number) => str[t])).toFixed(2), strSd: +sd(str).toFixed(2),
      top10: +mean(sorted.slice(0, 10).map((t: number) => str[t])).toFixed(2), g5InTop25Str: sorted.slice(0, 25).filter((t: number) => tier(t) === 'G5').length,
      champG5: v.champion !== null && tier(v.champion) === 'G5' ? 1 : 0, bb10: v.order.slice(0, 10).filter((t: number) => BB.has(d.teams[t].school)).length,
      ovrMean: +mean(ovr).toFixed(2), ovrSd: +sd(ovr).toFixed(2), ovrP90: q(ovr, 0.9), ovr85: ovr.filter((o: number) => o >= 85).length, ovr90: ovr.filter((o: number) => o >= 90).length,
    });
    console.error(`seed ${seed} season ${k + 1}: P4 ${rows.at(-1).strP4} G5 ${rows.at(-1).strG5} ovr ${rows.at(-1).ovrMean}±${rows.at(-1).ovrSd} 90+ ${rows.at(-1).ovr90}`);
  }
  if (sc) {
    const st = sc.archStats(d);
    const cnt: Record<string, Record<string, number>> = {};
    for (const p of d.players.filter((p: any) => p.status === 'active')) { const g = sc.ARCH_GROUP[p.pos]; const a = p.arch ?? sc.archetypeOf(p, st); (cnt[g] ??= {})[a] = (cnt[g][a] ?? 0) + 1; }
    rows.push({ seed, archetypes: cnt });
  }
}
writeFileSync(out, JSON.stringify({ rows, signings }));
