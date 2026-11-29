// A study of the coaching carousel's numbers (not a test): firings, retirements, hires and offers over many
// seeds, on a dynasty with one full season imported (the 1994 edition, or the 2026 one with 2026 last).
//   npx tsx cli/carouselstudy.ts ELEVATED_ROM SAVE.srm [SEEDS] [2026]
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { openRom } from '../src/core/romfile';
import { createDynasty1994 } from '../src/core/dynasty/create1994';
import { ROSTERS_1994 } from '../src/core/dynasty/rosters1994';
import { CFB27_LATEST } from '../src/core/cfb27Latest';
import { createDynasty, importSave } from '../src/core/dynasty/model';
import { withCoaches, coachOvr } from '../src/core/dynasty/coaches';
import { setManageXp, hotSeat, finishCarousel, tenure } from '../src/core/dynasty/carousel';
import { finishCoachXp, startOffseason } from '../src/core/dynasty/offseason';
import type { CoachData } from '../src/core/dynasty/coachData';

const [romPath, savePath, n = '20', ed = '1994'] = process.argv.slice(2);
const rom = (await openRom(basename(romPath), new Uint8Array(readFileSync(romPath)))).data;
const d0 = ed === '2026'
  ? createDynasty(rom, readFileSync(new URL(`../public/${CFB27_LATEST.file}`, import.meta.url), 'utf8'), { name: 'Study', seed: 7, id: 'study', created: '2026-11-15T00:00:00Z' })
  : createDynasty1994(rom, readFileSync(new URL(`../public/${ROSTERS_1994.file}`, import.meta.url), 'utf8'), { name: 'Study', seed: 7, id: 'study', created: '2026-11-15T00:00:00Z' });
const d1 = withCoaches(importSave(d0, new Uint8Array(readFileSync(savePath))).dynasty, JSON.parse(readFileSync(`public/data/coaches-${ed}.json`, 'utf8')) as CoachData);
const heats = d1.coaches!.filter((c) => c.team !== null).map((c) => hotSeat(d1, c)!).sort((a, b) => a - b);
console.log('hot seat after the season: min', heats[0], 'median', heats[heats.length >> 1], 'p90', heats[Math.floor(heats.length * 0.9)], 'max', heats.at(-1), '≥60:', heats.filter((h) => h >= 60).length);
const managed = setManageXp(d1, d1.coaches!.find((c) => c.team === 0)!.id, true);
let rehired = 0, fired = 0, retired = 0, hired = 0, offers = 0, former = 0, queued = 0;
const names: Record<string, number> = {};
const byYears: Record<string, number> = {};
const si = managed.seasons.length - 1;
for (let s = 1; s <= +n; s++) {
  let o = startOffseason(managed, { seed: s, force: true });
  if (o.offseason!.step === 'xp') o = finishCoachXp(o);
  const st = o.offseason!.carousel!;
  fired += st.fired.length; retired += st.retired.filter((x) => x.team !== null).length;
  offers += Object.values(st.offers).flat().length;
  former += st.former?.length ?? 0; queued += o.coachQueue?.length ?? 0;
  for (const f of st.fired) {
    names[o.coaches![f.coach].name] = (names[o.coaches![f.coach].name] ?? 0) + 1;
    const y = Math.min(4, tenure(managed, managed.coaches!.find((c) => c.id === f.coach)!, si));
    byYears[y === 4 ? '4+' : String(y)] = (byYears[y === 4 ? '4+' : String(y)] ?? 0) + 1;
  }
  const fin = finishCarousel(o).offseason!.carousel!;
  hired += fin.moves.length;
  rehired += fin.moves.filter((m) => st.fired.some((x) => x.coach === m.coach && x.team === m.to)).length;
}
console.log(`per offseason: fired ${(fired / +n).toFixed(1)}, head coaches retired ${(retired / +n).toFixed(1)}, hires ${(hired / +n).toFixed(1)}, offers to the first team's coach ${(offers / +n).toFixed(1)}, former players into the pool ${(former / +n).toFixed(1)} now and ${(queued / +n).toFixed(1)} after a pro career`);
console.log('hired back by the school that fired him (must be 0):', rehired);
console.log('fired by years at the school (all seeds):', JSON.stringify(byYears));
console.log('fired most often:', Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(', '));
console.log('first team coach OVR', coachOvr(d1.coaches!.find((c) => c.team === 0)!.ratings));
