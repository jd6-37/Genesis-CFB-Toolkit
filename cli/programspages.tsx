// Every Dynasty page rendered (react-dom/server) for a dynasty where teams came and went (programs.ts, H-080): five
// simulated seasons with the carousel, a custom team in and out and back, a game team out and back in another slot.
// Each page must render without an error, and away teams show by name.
// npm run test:programs-pages -- ELEVATED_2026_138 (node -r cli/render/stub-assets.cjs --import tsx …)
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { loadRom, newDynasty, playSeason, runOffseason } from './dynastysim';
import { bringBack, incomingOf, replaceTeam } from '../src/core/dynasty/programs';
import { withCoaches } from '../src/core/dynasty/coaches';
import type { CoachData } from '../src/core/dynasty/coachData';
import { seasonView } from '../src/core/dynasty/derive';
import { parseBw95 } from '../src/core/bw95';
import { teamFromBw } from '../src/core/designer/team';
import type { Dynasty } from '../src/core/dynasty/model';
import { AsOfSeason, Ctx, type DynCtx } from '../src/tools/dynasty/ui';
import { History, Home, Player, Rankings, Scores, Standings, Team, Teams } from '../src/tools/dynasty/pages';
import { Records } from '../src/tools/dynasty/RecordsPage';
import { TrophyRoomPage, AwardWatch } from '../src/tools/dynasty/TrophyPages';
import { Coach, Coaches } from '../src/tools/dynasty/CoachPages';
import { Awards } from '../src/tools/dynasty/AwardsPage';
import { Stats } from '../src/tools/dynasty/StatsPage';
import { TeamsInGame } from '../src/tools/dynasty/TeamsPanel';
import type { ReactNode } from 'react';

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log('FAIL', what); } };

const rom = await loadRom(process.argv[2]);
const n = parseBw95(rom, 200).length;
const ed = n > 120 ? '2026' : '1994';
let d: Dynasty = withCoaches(newDynasty(rom, 31), JSON.parse(readFileSync(`public/data/coaches-${ed}.json`, 'utf8')) as CoachData);
d = { ...d, userTeams: [10] };
const base = parseBw95(rom, d.teams.length);
const custom = { ...teamFromBw(base[3]), school: 'Gulf Coast', nickname: 'Pelicans', city: 'Biloxi' };
d = playSeason(d, rom, 1);
const oldSchool = d.teams[10].school;
let mid: Dynasty | null = null;
d = runOffseason(d, 201, { beforeDepth: (x) => (mid = replaceTeam(x, 10, incomingOf(custom, 'B'), { coach: 'stay', strength: 60, seed: 1, userTeam: true })) });
d = playSeason(d, rom, 2);
const awayOld = d.away![0];
d = runOffseason(d, 202, { beforeDepth: (x) => bringBack(x, awayOld.id, 20, { roster: 'aged', strength: 50, seed: 2, coach: 'stay' }) });
d = playSeason(d, rom, 3);
const away20 = d.away!.find((a) => a.slot === 20)!;
d = runOffseason(d, 203, { beforeDepth: (x) => bringBack(x, away20.id, 10, { roster: 'new', strength: 50, seed: 3, coach: 'pool', userTeam: true }) });
d = playSeason(d, rom, 4);

// In the offseason right after the replace, the season just played still shows the team that played it.
{
  const m = mid as unknown as Dynasty;
  const mctx: DynCtx = { d: m, v: seasonView(m, m.seasons[m.seasons.length - 1]), art: null, awayArt: {}, go: () => {}, commit: async () => {}, dark: false, downloadRom: () => {} };
  for (const [name, el] of [['Scores (week 2)', <Scores week={2} />], ['Standings', <Standings />], ['Rankings', <Rankings />], ['Stats (teams)', <Stats arg="teams/overview/sort=team" />], ['Home', <Home />]] as const) {
    try {
      // as DynastyApp shows them: SEASON_PAGES as of the season in view
      const html = renderToString(<Ctx.Provider value={mctx}>{name === 'Home' ? el : <AsOfSeason season={mctx.v.season}>{el}</AsOfSeason>}</Ctx.Provider>);
      ok(html.includes(oldSchool), `offseason ${name}: shows ${oldSchool}, who played the season`);
    } catch (e) { ok(false, `offseason ${name}: ${(e as Error).message.split('\n')[0]}`); }
  }
}
const v = seasonView(d, d.seasons[d.seasons.length - 1]);
const ctx: DynCtx = { d, v, art: null, awayArt: {}, go: () => {}, commit: async () => {}, dark: false, downloadRom: () => {} };
function page(name: string, el: ReactNode, expect?: RegExp) {
  try {
    const html = renderToString(<Ctx.Provider value={ctx}>{el}</Ctx.Provider>);
    ok(html.length > 50, `${name}: renders`);
    if (expect) ok(expect.test(html), `${name}: shows ${expect}`);
  } catch (e) { ok(false, `${name}: ${(e as Error).message.split('\n')[0]}`); }
}
const away = d.away ?? [];
const names = away.map((a) => a.team.school).join('|');
page('Home', <Home />);
page('Scores', <Scores />);
page('Standings', <Standings />);
page('Rankings', <Rankings />);
page('Teams', <Teams />);
page('History', <History />, /Not in FBS/);
page('Records', <Records />);
page('Records (Gulf Coast)', <Records arg={String(d.teams.findIndex((t) => t.school === 'Gulf Coast'))} />);
page('Trophy room', <TrophyRoomPage />);
page('Award watch', <AwardWatch />);
page('Coaches', <Coaches />);
for (const s of d.seasons) page(`Awards ${s.year}`, <Awards arg={String(s.year)} />);
for (const slot of [10, 20, 30, ...d.teams.filter((t) => t.custom).map((t) => t.index)]) {
  for (const tab of ['overview', 'roster', 'stats', 'rivalries', 'uniforms'] as const) page(`Team ${d.teams[slot].school} ${tab}`, <Team team={slot} tab={tab} />);
}
const gc = d.teams.find((t) => t.school === 'Gulf Coast');
if (gc) page('Gulf Coast overview', <Team team={gc.index} />, /Not in FBS/);
const ap = d.players.find((p) => p.status === 'away');
if (ap) page(`Player (away) ${ap.first} ${ap.last}`, <Player id={ap.id} />, /out of the game/);
const moved = d.players.find((p) => (p.years?.length ?? 0) > 1 && p.status === 'active' && p.team === 20);
if (moved) page('Player with seasons in two slots', <Player id={moved.id} />);
for (const c of (d.coaches ?? []).filter((c) => c.status === 'away' || c.created).slice(0, 4)) page(`Coach ${c.name} (${c.status})`, <Coach id={c.id} />);
page('Stats', <Stats />);
ok(renderToString(<Ctx.Provider value={ctx}><TeamsInGame /></Ctx.Provider>) === '', 'Teams in the game: closed after the portal step (renders nothing)');
console.log(`away: ${names}; seasons ${d.seasons.length}`);
console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
