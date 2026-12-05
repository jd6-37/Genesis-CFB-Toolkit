// A shared dynasty snapshot (/dynasty/s/<id>; user, 2026-11-17): the dynasty's pages as they were when it was
// shared, read-only. The active team heads it (its logo in the masthead, its news first) and everything else can
// be browsed; Offseason and Manage aren't here, and editors are disabled with a line that says why (ui.tsx Locked).
import { BowlsPage } from './BowlsPage';
import { CfpBracket } from './CfpBracket';
import { TrophyRoomPage } from './TrophyPages';
import { setRatingScale } from '../../core/dynasty/ratings';
import { useEffect, useMemo, useState } from 'react';
import { seasonView, weekName } from '../../core/dynasty/derive';
import { readSnapshot, type Snapshot } from '../../core/dynasty/snapshot';
import { SAMPLE_FILE, SAMPLE_ID, snapshotExpires, SNAPSHOT_DAYS } from '../../core/dynasty/snapshotId';
import { AppBar, Button, Masthead, MenuDrawer, NavBar, Note, ThemeToggle } from '../../ui';
import { navClick } from '../../appNav';
import { AsOfSeason, Ctx, SEASON_PAGES, href, TeamMark, type DynCtx } from './ui';
import { Awards } from './AwardsPage';
import { Records } from './RecordsPage';
import { History, Home, Player, Rankings, Scores, Standings, Team, teamRoute, Teams } from './pages';
import { Stats } from './StatsPage';
import { Coach, Coaches } from './CoachPages';
import { Rosters } from './RostersPage';
import { PadLayer } from '../../ui/pad';
import './dynasty.css';

const THEME_KEY = 'dynasty-theme';
const PAGES = [
  { id: 'home', label: 'Home' },
  { id: 'scores', label: 'Scores' },
  { id: 'standings', label: 'Standings' },
  { id: 'rankings', label: 'Top 25' },
  { id: 'teams', label: 'Teams' },
  { id: 'rosters', label: 'Rosters' },
  { id: 'coaches', label: 'Coaches' },
  { id: 'stats', label: 'Stats' },
  { id: 'history', label: 'History' },
] as const;

const parseHash = () => {
  // The page, then the rest as its argument ("team/12/roster" → team, "12/roster").
  const [page, ...rest] = window.location.hash.replace(/^#/, '').split('/');
  return { page: page || 'home', arg: rest.length ? rest.join('/') : undefined };
};

type Load = { state: 'loading' } | { state: 'gone' } | { state: 'error'; message: string } | { state: 'ok'; snap: Snapshot };

async function fetchSnapshot(id: string): Promise<Snapshot | null> {
  if (id === SAMPLE_ID) {
    const file = await fetch(SAMPLE_FILE);
    if (!file.ok) throw new Error("The sample dynasty can't be loaded right now. Try again in a moment.");
    return readSnapshot(new Uint8Array(await file.arrayBuffer()));
  }
  const r = await fetch(`/api/snapshot?id=${encodeURIComponent(id)}`);
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error("The snapshot can't be loaded right now. Try again in a moment.");
  const { url, expires } = (await r.json()) as { url: string; expires?: string };
  const file = await fetch(url);
  if (file.status === 404) return null;
  if (!file.ok) throw new Error("The snapshot can't be loaded right now. Try again in a moment.");
  // The server's end date counts an extension (the file keeps its first sharedAt).
  return { ...(await readSnapshot(new Uint8Array(await file.arrayBuffer()))), ...(expires ? { expires } : {}) };
}

export default function SnapshotApp({ id, toolkitHref }: { id: string; toolkitHref: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [route, setRoute] = useState(parseHash);
  const [dark, setDarkState] = useState(() => { try { return localStorage.getItem(THEME_KEY) === 'dark'; } catch { return false; } });
  const setDark = (on: boolean) => { setDarkState(on); try { localStorage.setItem(THEME_KEY, on ? 'dark' : 'light'); } catch { /* this visit only */ } };

  useEffect(() => {
    let live = true;
    fetchSnapshot(id)
      .then((snap) => live && setLoad(snap ? { state: 'ok', snap } : { state: 'gone' }))
      .catch((e) => live && setLoad({ state: 'error', message: (e as Error).message }));
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route.page, route.arg]);

  const sample = id === SAMPLE_ID;
  const snap = load.state === 'ok' ? load.snap : null;
  const d = snap?.dynasty ?? null;
  // The v8 numbers for a dynasty made on a v8 ROM (ratings.ts), set before any page renders a rating.
  setRatingScale(d?.ratingsV === 8);
  const v = useMemo(() => (d ? seasonView(d, d.seasons[d.seasons.length - 1]) : null), [d]);
  const ctx: DynCtx | null = useMemo(
    () => (snap && d && v ? {
      d, v, art: snap.art, dark, focus: snap.team, readOnly: true,
      go: (p: string) => { window.location.hash = href(p); },
      commit: async () => { /* read-only */ },
      downloadRom: () => { /* no ROM in a snapshot */ },
    } : null),
    [snap, d, v, dark],
  );

  useEffect(() => {
    document.title = sample ? 'A sample dynasty' : d ? `${d.name}: a dynasty snapshot` : 'Dynasty snapshot';
  }, [d, sample]);

  const { page, arg } = route;
  const num = arg !== undefined && /^\d+$/.test(arg) ? Number(arg) : undefined;
  const body = (() => {
    if (!ctx) return null;
    switch (page) {
      case 'scores': return arg === 'bracket' ? <CfpBracket /> : arg === 'bowls' ? <BowlsPage /> : <Scores week={num} />;
      case 'standings': return <Standings />;
      case 'rankings': return <Rankings />;
      case 'teams': return <Teams />;
      case 'rosters': return <Rosters key={arg ?? ''} arg={arg} />;
      case 'coaches': return <Coaches />;
      case 'coach': return num !== undefined ? <Coach id={num} /> : <Coaches />;
      case 'team': { const tr = teamRoute(arg); return tr ? <Team team={tr.team} tab={tr.tab} /> : <Teams />; }
      case 'player': return num !== undefined ? <Player id={num} /> : <Home />;
      case 'stats': return <Stats key={(arg ?? '').split('/').slice(0, 2).join('/')} arg={arg} />;
      case 'history': return <History />;
      case 'awards': return <Awards arg={arg} />;
      case 'trophies': return <TrophyRoomPage />;
      case 'records': return <Records arg={arg} />;
      default: return <Home />;
    }
  })();
  const navPage = page === 'team' ? 'teams' : page === 'player' ? 'stats' : page === 'coach' ? 'coaches' : page === 'awards' || page === 'records' || page === 'trophies' ? 'history' : page;
  const [menu, setMenu] = useState(false);
  const navItems = PAGES.map((p) => ({ label: p.label, href: href(p.id), current: navPage === p.id }));
  const week = d?.offseason ? 'Offseason' : v && v.save ? (v.currentWeek < v.weeks ? weekName(v, v.currentWeek) : 'Season complete') : 'Preseason';
  const shared = snap ? new Date(snap.sharedAt).toLocaleDateString('en-US', { dateStyle: 'medium' }) : '';
  const until = snap ? (snap.expires ? new Date(snap.expires) : snapshotExpires(snap.sharedAt)).toLocaleDateString('en-US', { dateStyle: 'medium' }) : '';

  return (
    <div className="dy" data-brand="dynasty" data-theme={dark ? 'dark' : 'light'}>
      <PadLayer>
      {snap && d && (
        <div className="dy-snapbar">
          {sample
            ? <p><span className="dy-snaptag">Sample</span>A sample dynasty with {d.teams[snap.team]?.school}, {snap.label}. Read-only: browse it to see what yours will look like.</p>
            : <p><span className="dy-snaptag">Snapshot</span>{d.name} with {d.teams[snap.team]?.school}, {snap.label}. Shared {shared}, link works until {until}. Read-only: it doesn't change.</p>}
          <a href="/dynasty">Start your own dynasty</a>
        </div>
      )}
      <div className="ui-desktop-only">
      <Masthead
        title={d?.name ?? 'Dynasty'} href={href('home')}
        sub={d ? `${d.offseason ? d.offseason.year : d.seasons[d.seasons.length - 1].year}, ${week}` : undefined}
        left={<><a href="/">BW95 Elevated</a><a href={toolkitHref} onClick={navClick(toolkitHref)}>Mod Toolkit</a><ThemeToggle dark={dark} onChange={setDark} /></>}
        right={ctx && snap && <Ctx.Provider value={ctx}><a href={href(`team/${snap.team}`)} aria-label={d!.teams[snap.team]?.school}><TeamMark team={snap.team} size={64} exact /></a></Ctx.Provider>}
      >
        {ctx && <NavBar label="Dynasty" items={navItems} />}
      </Masthead>
      </div>
      <div className="ui-handheld-only">
        <AppBar
          label="Dynasty" items={ctx ? navItems : []} page={PAGES.find((p) => p.id === navPage)?.label ?? 'Dynasty'} onMenu={() => setMenu(true)}
          right={ctx && snap && <Ctx.Provider value={ctx}><a href={href(`team/${snap.team}`)} aria-label={d!.teams[snap.team]?.school}><TeamMark team={snap.team} size={28} /></a></Ctx.Provider>}
        />
      </div>
      {menu && (
        <MenuDrawer
          title={d?.name ?? 'Dynasty'} sub={d ? `${d.offseason ? d.offseason.year : d.seasons[d.seasons.length - 1].year}, ${week}` : undefined} items={ctx ? navItems : []} onClose={() => setMenu(false)}
          footer={<><ThemeToggle dark={dark} onChange={setDark} /><a href="/dynasty">Start your own dynasty</a><a href="/">BW95 Elevated</a></>}
        />
      )}
      <main className={`dy-main${navPage === 'home' ? ' dy-main-home' : ''}`}>
        {load.state === 'loading' && <Note>Loading the snapshot…</Note>}
        {load.state === 'error' && <Note kind="error">{load.message}</Note>}
        {load.state === 'gone' && (
          <section className="dy-gone">
            <h1>This snapshot is gone</h1>
            <p>Its owner deleted it, it expired (a link works for {SNAPSHOT_DAYS} days), or the link is wrong. A snapshot is a copy of someone's dynasty at one moment: ask them for a new link.</p>
            <div className="dy-row"><Button href="/dynasty">Start your own dynasty</Button><Button variant="quiet" href="/">About the mod</Button></div>
          </section>
        )}
        <Ctx.Provider value={ctx}>{v && SEASON_PAGES.includes(page) ? <AsOfSeason season={v.season}>{body}</AsOfSeason> : body}</Ctx.Provider>
      </main>
      </PadLayer>
    </div>
  );
}
