// Long-run study of player development (user, 2026-11-30: potential as a growth multiplier, performance tiers): plays
// made-up seasons (stat lines calibrated on a real season, cli/statcal-2026.json) and reports league talent by season
// and careers (players who arrive as freshmen and stay four seasons or more).
//   npx tsx cli/progstudy.ts ROM SEEDS SEASONS [RULES_JSON] [OUT.json]
import { writeFileSync } from 'node:fs';
import * as sim from './dynastysim';
import { roleOfPos, setRatingScale, toScale } from '../src/core/dynasty/ratings';
import { bestTiers as performanceTiers } from '../src/core/dynasty/progression';
import type { Attr } from '../src/core/rosterLayouts';

const [romPath, seedsArg = '2', seasonsArg = '10', rulesArg = '{}', out] = process.argv.slice(2);
const rules = JSON.parse(rulesArg);
const rom = await sim.loadRom(romPath);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
const q = (xs: number[], f: number) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(f * (s.length - 1))]; };
type Snap = { k: number; cls: string; ovr: number; pot: number; pos: string; r: Record<string, number>; tier: number };
const hist = new Map<string, Snap[]>();
const rows: any[] = [];
const ATTRS = ['Speed', 'Quickness', 'Awareness', 'Power', 'Hands', 'Tackling', 'Range'];
for (let seed = 1; seed <= Number(seedsArg); seed++) {
  let d = sim.newDynasty(rom, seed);
  d = { ...d, rules: { ...(d.rules ?? {}), ...rules } };
  setRatingScale(d.ratingsV === 8);
  for (let k = 0; k < Number(seasonsArg); k++) {
    d = sim.playSeason(d, rom, seed * 1000 + k);
    const tiers = performanceTiers(d);
    for (const p of d.players) {
      if (p.status !== 'active') continue;
      const key = `${seed}:${p.id}`;
      if (!hist.has(key)) hist.set(key, []);
      const r: Record<string, number> = {};
      for (const a of ATTRS) r[a] = p.ratings[a as 'Speed'] === undefined ? NaN : toScale(p.ratings[a as 'Speed']!, a as Attr, roleOfPos(p.pos));
      hist.get(key)!.push({ k, cls: p.cls, ovr: p.ovr, pot: p.pot ?? NaN, pos: p.pos, r, tier: tiers.get(p.id) ?? 0 });
    }
    d = sim.runOffseason(d, seed * 7919 + k, {});
    const ovr = d.players.filter((p) => p.status === 'active').map((p) => p.ovr);
    // Where the talent is: 85+ players at the schools with 5 or 6 prestige stars (user, 2026-12-03: potential no longer by stars).
    const pres = d.seasons[d.seasons.length - 1].prestige ?? [];
    const top = new Set(pres.map((x, t) => ((x ?? 0) >= 5 ? t : -1)).filter((t) => t >= 0));
    const act = d.players.filter((p) => p.status === 'active');
    const ovr85Top = act.filter((p) => p.ovr >= 85 && p.team !== null && top.has(p.team)).length;
    rows.push({ seed, season: k + 1, ovrMean: +mean(ovr).toFixed(2), ovrSd: +sd(ovr).toFixed(2), ovr85: ovr.filter((o) => o >= 85).length, ovr90: ovr.filter((o) => o >= 90).length, topSchools: top.size, ovr85Top });
    console.error(`seed ${seed} season ${k + 1}: ovr ${rows.at(-1).ovrMean}±${rows.at(-1).ovrSd} 85+ ${rows.at(-1).ovr85} 90+ ${rows.at(-1).ovr90}`);
  }
}
// Careers: first seen as FR (not in season one), four seasons or more in the dynasty.
const careers = [...hist.values()].filter((h) => h[0].cls === 'FR' && h[0].k > 0 && h.length >= 4).map((h) => {
  const last = h[h.length - 1], first = h[0];
  const gain = (a: string) => last.r[a] - first.r[a];
  return { ovr: last.ovr - first.ovr, start: first.ovr, end: last.ovr, pot: first.pot, perf: h.reduce((s, x) => s + x.tier, 0), tiered: h.filter((x) => x.tier).length,
    spd: gain('Speed'), qui: first.pos === 'K' || first.pos === 'P' ? NaN : gain('Quickness'), awr: gain('Awareness') };
});
const line = (name: string, xs: number[]) => { xs = xs.filter((x) => Number.isFinite(x)); return `${name.padEnd(30)} n ${String(xs.length).padStart(5)}  p10 ${q(xs, 0.1).toFixed(1)}  median ${q(xs, 0.5).toFixed(1)}  p90 ${q(xs, 0.9).toFixed(1)}  max ${q(xs, 1).toFixed(1)}`; };
const report = [
  line('career OVR, all', careers.map((c) => c.ovr)),
  line('career OVR, potential < 60', careers.filter((c) => c.pot < 60).map((c) => c.ovr)),
  line('career OVR, potential 60-79', careers.filter((c) => c.pot >= 60 && c.pot < 80).map((c) => c.ovr)),
  line('career OVR, potential 80+', careers.filter((c) => c.pot >= 80).map((c) => c.ovr)),
  line('career OVR, potential 80+, tiered 2+ yrs', careers.filter((c) => c.pot >= 80 && c.tiered >= 2).map((c) => c.ovr)),
  line('career OVR, never tiered', careers.filter((c) => !c.tiered).map((c) => c.ovr)),
  line('career Speed', careers.map((c) => c.spd)),
  line('career Quickness (not K/P)', careers.map((c) => c.qui)),
  line('career Awareness', careers.map((c) => c.awr)),
  line('start OVR', careers.map((c) => c.start)),
  line('end OVR', careers.map((c) => c.end)),
];
const late = rows.filter((r) => r.season > Number(seasonsArg) / 2);
report.push(`second half: 85+ at 5-6 star schools ${mean(late.map((r) => r.ovr85Top)).toFixed(0)} (${mean(late.map((r) => r.topSchools)).toFixed(1)} schools)`);
report.push(`league, second half: ovr ${mean(late.map((r) => r.ovrMean)).toFixed(2)} ± ${mean(late.map((r) => r.ovrSd)).toFixed(2)}, 85+ ${mean(late.map((r) => r.ovr85)).toFixed(0)}, 90+ ${mean(late.map((r) => r.ovr90)).toFixed(0)}`);
console.log(report.join('\n'));
if (out) writeFileSync(out, JSON.stringify({ rules, rows, careers }));
