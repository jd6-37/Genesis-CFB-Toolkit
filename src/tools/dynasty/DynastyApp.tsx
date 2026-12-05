// The Dynasty section (/dynasty): a news site for the user's dynasty, kept in the browser, with its
// own pages. Spec: docs/dynasty.md.
import { BowlsPage } from './BowlsPage';
import { needsRealLooks, withRealLooks } from '../../core/dynasty/realLooks';
import { needsRedshirts, withRedshirts } from '../../core/dynasty/redshirts';
import { freezeAwards, HEISMAN } from '../../core/dynasty/awards';
import { HeismanCeremony } from './HeismanCeremony';
import { downloadRom } from '../shared/downloadRom';
import { zipName } from '../../core/zip';
import { setRatingScale } from '../../core/dynasty/ratings';
import { TrainingResults } from './TrainingPage';
import { Rules } from './RulesPage';
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { openRom } from '../../core/romfile';
import { fetchCfb27Latest } from '../../core/cfb27Latest';
import { TrophyArtPanel, TrophyRoomPage } from './TrophyPages';
import { createDynasty, DYNASTY_FILE, importSave, OLD_DYNASTY, rememberUser, romBuildOf, type Dynasty, type DSeason } from '../../core/dynasty/model';
import { createDynasty1994 } from '../../core/dynasty/create1994';
import { editionOf, editionOfRom } from '../../core/dynasty/edition';
import { fetchRosters1994 } from '../../core/dynasty/rosters1994';
import { applyEdits, editLock, playersCsv, readPlayersCsv, type CsvImport } from '../../core/dynasty/edit';
import { seasonView, weekName } from '../../core/dynasty/derive';
import { dynastyArt, teamArt } from '../../core/dynasty/art';
import { assetRomProblem, refreshRomAssets } from '../../core/dynasty/assets';
import {
  deleteDynasty, dynastyFileName, dynastyFileText, listDynasties, loadArt, loadAwayArt, loadDynasty, loadRom, readDynastyFile, saveArt, saveAwayArt, saveDynasty, saveRom,
  type DynastySummary, type TeamArt,
} from '../../core/dynasty/storage';
import { AsOfSeason, Ctx, SEASON_PAGES, href, TeamMark, type DynCtx } from './ui';
import { ImportsTable, RomName } from './KeptSaves';
import { keepFile } from '../../core/dynasty/keptSaves';
import { SharePanel } from './SharePanel';
import { Awards } from './AwardsPage';
import { Records } from './RecordsPage';
import { ScheduleEditor } from './SchedulePage';
import { CfpBracket } from './CfpBracket';
import { History, Home, Player, Rankings, Scores, Standings, Team, teamRoute, Teams } from './pages';
import { Stats } from './StatsPage';
import { Offseason, type OffseasonActions } from './OffseasonPage';
import { Coach, Coaches } from './CoachPages';
import { Rosters } from './RostersPage';
import { fetchCoachData } from '../../core/dynasty/coachData';
import { withCoaches } from '../../core/dynasty/coaches';
import { newRomId, romStem, seasonDone, seasonRom, seasonRomName, uniformRom } from '../../core/dynasty/offseason';
import { canReplaceBench, randomBench } from '../../core/dynasty/bench';
import { AppBar, Button, Check, Field, FileButton, Masthead, MenuDrawer, Modal, NavBar, Note, Select, Table, Tabs, ThemeToggle } from '../../ui';
import { UpdateNotice } from '../../ui/update';
import { navClick } from '../../appNav';
import { benchSource, GetStarted, Renumbered, SeasonGuide, type StartActions } from './GetStarted';
import { UpgradeCard, upgradeLine, useUpgrade, VersionRows, type Upgrader } from './Upgrade';
import { SetupPage } from './SetupPage';
import { SETUP_STEPS, startSetup, type SetupStep } from '../../core/dynasty/setup';
import { PadLayer } from '../../ui/pad';
import { ControllerPanel } from './ControllerPanel';
import { disableNil, enableNil, hasNil, NIL_TEXT } from '../../core/dynasty/nil';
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
  { id: 'offseason', label: 'Offseason' },
  { id: 'manage', label: 'Manage' },
] as const;

const parseHash = () => {
  // The page, then the rest as its argument ("team/12/roster" → team, "12/roster").
  const [page, ...rest] = window.location.hash.replace(/^#/, '').split('/');
  return { page: page || 'home', arg: rest.length ? rest.join('/') : undefined };
};

const CURRENT = 'dynasty.current';
const getCurrent = () => {
  try {
    return localStorage.getItem(CURRENT);
  } catch {
    return null;
  }
};
const setCurrent = (id: string | null) => {
  try {
    if (id) localStorage.setItem(CURRENT, id);
    else localStorage.removeItem(CURRENT);
  } catch {
    /* storage off: the dynasty list still works */
  }
};

function download(name: string, text: BlobPart, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const readFile = async (f: File) => new Uint8Array(await f.arrayBuffer());

/** Asks for a file (from a click: the browser only opens the picker then). */
function chooseFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/** A message on top of the page; `action` is a button after it (after an import: on to Home). */
type Note = { kind: 'error' | 'ok'; text: string; action?: ReactNode } | null;

/**
 * Several of your teams: the masthead's logo is a menu to switch between them (user, 2026-11-16: "the logo at the
 * top right becomes a dropdown to switch between their teams"). Picking one opens its page, and pages that show
 * one of your teams (the offseason steps, the schedule, Walsh Reports) start on it.
 */
function TeamMenu({ focus, onPick, compact }: { focus?: number; onPick: (t: number) => void; /** In the AppBar: a small mark, no name. */ compact?: boolean }) {
  const { d } = useContext(Ctx)!;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); };
  }, [open]);
  const cur = focus !== undefined && d.userTeams.includes(focus) ? focus : d.userTeams[0];
  return (
    <div className="dy-teammenu" ref={ref}>
      <button type="button" className="dy-teammenu-btn" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={`Your teams: ${d.teams[cur].school}`}>
        <TeamMark team={cur} size={compact ? 28 : 48} exact={!compact} />
        {!compact && <span className="dy-teammenu-name">{d.teams[cur].school}</span>}
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 5l5 5 5-5" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
      </button>
      {open && (
        <ul className="dy-teammenu-list" aria-label="Your teams">
          {d.userTeams.map((t) => {
            const coach = d.coaches?.find((c) => c.team === t);
            return (
              <li key={t}>
                <a href={href(`team/${t}`)} aria-current={t === cur ? 'true' : undefined} onClick={() => { onPick(t); setOpen(false); }}>
                  <TeamMark team={t} size={32} />
                  <span>{d.teams[t].school}{coach && <><br /><span className="dy-small dy-dim">Coach: {coach.name}{coach.manageXp ? ' (you manage his XP)' : ''}</span></>}</span>
                </a>
              </li>
            );
          })}
          <li><a href={href('manage')} onClick={() => setOpen(false)} className="dy-small">Change your teams in Manage</a></li>
        </ul>
      )}
    </div>
  );
}

/** The dynasty with its coaches: the real coaches of its edition, added once (a new dynasty, or one made before coaches). */
async function addCoaches(dyn: Dynasty): Promise<Dynasty> {
  if (dyn.coaches) return dyn;
  return withCoaches(dyn, await fetchCoachData(editionOf(dyn).id));
}

export default function DynastyApp({ toolkitHref }: { toolkitHref: string }) {
  const [route, setRoute] = useState(parseHash);
  const [romLater, setRomLater] = useState<number | null>(null);
  // The out-of-date ROM window (user, 2026-11-18: "The prompts to download the new rom need to be very clear, probably
  // a modal"): shows once the user moves to another page after a change; "Later" hides it until the ROM is downloaded.
  const [staleAt, setStaleAt] = useState<string | null>(null);
  const [staleLater, setStaleLater] = useState<string | null>(null);
  const [list, setList] = useState<DynastySummary[] | null>(null);
  const [d, setD] = useState<Dynasty | null>(null);
  // The v8 numbers for a dynasty made on a v8 ROM (ratings.ts), set before any page renders a rating.
  setRatingScale(d?.ratingsV === 8);
  const [art, setArt] = useState<TeamArt[] | null>(null);
  const [awayArt, setAwayArt] = useState<Record<number, TeamArt> | null>(null);
  // A dynasty file opened in a browser that has neither its logos nor its ROM (user, 2026-11-24: moved to another
  // browser, then no logos; "it's not intuitive to do it after the fact"): a window asks for the ROM right away.
  const [askRom, setAskRom] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (route.page !== 'manage') setNote(null);
  }, [route.page, route.arg]);
  const stale = d ? romStale(d) : null;
  const here = `${route.page}/${route.arg ?? ''}`;
  useEffect(() => {
    if (!stale) { setStaleAt(null); setStaleLater(null); } else if (staleAt === null) setStaleAt(here);
  }, [stale?.key, here, staleAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => setList(await listDynasties()), []);
  const open = useCallback(async (id: string) => {
    const dyn = await loadDynasty(id);
    if (!dyn) return false;
    // Earlier test versions (CFB 27 ratings) can't be opened: delete them on the Manage page.
    if ((dyn.version ?? 1) < DYNASTY_FILE.version) {
      setNote({ kind: 'error', text: `${dyn.name}: ${OLD_DYNASTY}` });
      return false;
    }
    setD(dyn);
    setArt(await loadArt(id));
    setAwayArt(await loadAwayArt(id));
    setCurrent(id);
    // A dynasty made before coaches gets them now (the coaches file is fetched once; if it can't be, next time).
    if (!dyn.coaches) {
      try {
        const next = await addCoaches(dyn);
        await saveDynasty(next);
        setD((cur) => (cur?.id === next.id ? next : cur));
      } catch { /* offline: the Coaches page says they're on their way */ }
    }
    return true;
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await refresh();
        const id = getCurrent();
        if (!id || !(await open(id))) {
          const all = await listDynasties();
          if (all[0]) await open(all[0].id);
          else if (parseHash().page !== 'manage') window.location.hash = href('start');
        }
      } catch (e) {
        setNote({ kind: 'error', text: (e as Error).message });
      }
    })();
  }, [refresh, open]);

  const commit = useCallback(async (raw: Dynasty) => {
    // Every team the user ever controlled, and every coach managed, season by season (the trophy room).
    const next = rememberUser(raw);
    setD(next);
    await saveDynasty(next);
    await refresh();
  }, [refresh]);

  // A dynasty whose title-games save came in before the awards were frozen at import (before #180) gets its
  // awards, and so its Heisman ceremony, when it's opened (user, 2026-11-28).
  useEffect(() => {
    if (!d) return;
    const fz = freezeAwards(d);
    if (fz.froze) void commit(fz.dynasty);
  }, [d, commit]);
  // A 1994 dynasty from before redshirts gets them when it's opened (redshirts.ts; user, 2026-12-02).
  useEffect(() => {
    if (d && needsRedshirts(d)) void commit(withRedshirts(d));
  }, [d, commit]);

  // The real 2026 players' looks for the portraits (H-067; user, 2026-11-30: existing dynasties too), once per
  // version of the data. Read-only snapshots are left as they were shared.
  const latest = useRef(d);
  latest.current = d;
  const looksId = d && needsRealLooks(d) ? d.id : null;
  useEffect(() => {
    if (!looksId) return;
    let gone = false;
    // Fetch the data first, then apply it to the dynasty as it is when the data arrives.
    const cur0 = latest.current;
    if (!cur0) return;
    withRealLooks(cur0).then(() => {
      const cur = latest.current;
      if (!gone && cur && cur.id === looksId && needsRealLooks(cur)) return withRealLooks(cur).then((n) => { if (!gone) void commit(n); });
    }).catch(() => {});
    return () => { gone = true; };
  }, [looksId, commit]);

  const dlRef = useRef<(year: number) => void>(() => {});
  const backupRef = useRef<(dyn: Dynasty) => Promise<void>>(async () => {});
  const romRef = useRef<() => Promise<Uint8Array | null>>(async () => null);
  const v = useMemo(() => (d ? seasonView(d, d.seasons[d.seasons.length - 1]) : null), [d]);
  // A newer Elevated version for the dynasty (Upgrade.tsx; user, 2026-11-20).
  // A ROM's logos and helmets for this dynasty (an upgrade, Manage's update).
  const refreshArt = useCallback(async (rom: Uint8Array) => {
    if (!d) return;
    const { art: pics, away } = dynastyArt(d, rom);
    // The teams' art, and after it the hidden opponents' shared logo when the ROM has them (art.ts).
    if (pics.length < d.teams.length || pics.length > d.teams.length + 1) return;
    await saveArt(d.id, pics);
    await saveAwayArt(d.id, away);
    setArt(pics);
    setAwayArt(away);
  }, [d]);
  // The app menu on smaller screens (AppBar's button, Start on a controller); closes on a page change too.
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const up = useUpgrade(d, commit, (y) => dlRef.current(y), refreshArt);
  const upLine = d ? upgradeLine(d, up.info) : null;
  // Light or dark: kept in the dynasty (its file too, user 2026-11-22) and in this browser for pages without a
  // dynasty (Get started) and dynasties that have no choice yet.
  const [browserDark, setBrowserDark] = useState(() => { try { return localStorage.getItem(THEME_KEY) === 'dark'; } catch { return false; } });
  const dark = d?.theme ? d.theme === 'dark' : browserDark;
  const setDark = (on: boolean) => {
    setBrowserDark(on);
    try { localStorage.setItem(THEME_KEY, on ? 'dark' : 'light'); } catch { /* private mode: the choice lasts for this visit */ }
    if (d) void commit({ ...d, theme: on ? 'dark' : 'light' });
  };
  // The team picked in the masthead's team menu (with several of your teams), kept in this browser per dynasty.
  const [focus, setFocusState] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!d) return;
    try { const x = localStorage.getItem(`dynasty.focus.${d.id}`); setFocusState(x === null ? undefined : Number(x)); } catch { setFocusState(undefined); }
  }, [d?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const setFocus = (t: number) => { setFocusState(t); try { if (d) localStorage.setItem(`dynasty.focus.${d.id}`, String(t)); } catch { /* private mode */ } };
  const ctx: DynCtx | null = useMemo(
    () => (d && v ? {
      d, v, art, awayArt, go: (p: string) => (window.location.hash = href(p)), commit, downloadRom: (y: number) => dlRef.current(y), dark, focus, backup: () => void backupRef.current(d), getRom: () => romRef.current(), upgradeLine: upLine,
      setTeamArt: async (a: TeamArt[], away: Record<number, TeamArt>) => { await saveArt(d.id, a); await saveAwayArt(d.id, away); setArt(a); setAwayArt(away); },
    } : null),
    [d, v, art, awayArt, commit, dark, focus, upLine],
  );

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setNote({ kind: 'error', text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const actions: ManageActions = {
    importSave: (f, allowOlder) => run('Importing the save…', async () => {
      if (!d) return;
      let r: ReturnType<typeof importSave>;
      const bytes = await readFile(f), at = new Date().toISOString();
      try {
        r = importSave(d, bytes, { allowOlder, at });
      } catch (e) {
        // A first season that wasn't started on the dynasty's ROM (setup): the way to that ROM (user, 2026-11-20).
        if (d.seasonOneRom && d.seasons.length === 1 && !d.seasons[0].imports.length) {
          setNote({ kind: 'error', text: (e as Error).message, action: <Button href={href('setup/download')}>Download the {d.seasons[0].year} ROM</Button> });
          return;
        }
        throw e;
      }
      // The file itself too, for the last 10 imports (keptSaves.ts; user, 2026-11-27).
      // The awards are handed out once the conference championships are in (awards.ts, freezeAwards; user, 2026-11-28).
      const fz = freezeAwards(r.dynasty).dynasty;
      await commit(await keepFile(fz, at, bytes, f.name).catch(() => fz));
      const nv = seasonView(r.dynasty, r.season);
      const added = r.newUserTeams.map((t) => r.dynasty.teams[t].school);
      setNote({
        kind: 'ok',
        text: `Imported: ${r.played} games played${r.newGames > 0 ? ` (${r.newGames} new)` : ''}, next up ${nv.currentWeek < nv.weeks ? weekName(nv, nv.currentWeek) : 'nothing (the season is over)'}.` +
          (added.length ? ` Your ${added.length > 1 ? 'teams' : 'team'}: ${added.join(', ')}.` : '') +
          (r.warning ? ` ${r.warning}` : '') +
          (r.upgraded ? ` This save is from ${r.upgraded}: your upgrade is done.` : ''),
        // User, 2026-11-17: "After importing a save, there should be a big CTA to continue to the Home/news headlines".
        action: <Button href={href('home')}>{seasonDone(r.dynasty) ? 'Continue to Home' : 'See the headlines'}</Button>,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }),
    // Logos, helmets, colors and uniforms from a ROM (user, 2026-11-20): the dynasty's own version, maybe with art the
    // user changed; it becomes the ROM the dynasty builds its seasons on. Another version is an upgrade.
    addArt: (romFile) => run('Reading the ROM…', async () => {
      if (!d) return;
      const rom = (await openRom(romFile.name, await readFile(romFile))).data;
      const problem = assetRomProblem(d, await loadRom(d.id).catch(() => null), rom);
      if (problem) throw new Error(problem);
      const { art: pics, away } = dynastyArt(d, rom);
      await saveArt(d.id, pics);
      await saveAwayArt(d.id, away);
      setAwayArt(away);
      await saveRom(d.id, rom);
      setArt(pics);
      await commit({ ...refreshRomAssets(d, rom), romFile: romStem(romFile.name) });
      setAskRom(false);
      setNote({ kind: 'ok', text: art
        ? `Logos, helmets, colors and uniforms updated from ${romFile.name}. They reach the game with the next ROM you download from the app.`
        : `Team logos added from ${romFile.name}, and the app builds your season ROMs on it.` });
    }),
    exportFile: () => { if (d) void backupRef.current(d); },
    importFile: (f) => run('Opening the dynasty file…', async () => {
      const dyn = readDynastyFile(await f.text());
      await saveDynasty(dyn);
      await open(dyn.id);
      await refresh();
      const [pics, rom] = await Promise.all([loadArt(dyn.id), loadRom(dyn.id).catch(() => null)]);
      setNote({ kind: 'ok', text: `${dyn.name} opened.` });
      if (!pics || !rom) setAskRom(true);
    }),
    open: (id) => run('Opening…', async () => {
      await open(id);
      window.location.hash = href('home');
    }),
    remove: (id) => run('Deleting…', async () => {
      await deleteDynasty(id);
      const all = await listDynasties();
      setList(all);
      if (d?.id === id) {
        setD(null);
        setArt(null);
        setCurrent(null);
        if (all[0]) await open(all[0].id);
        else window.location.hash = href('start');
      }
    }),
    rename: (name) => run('Saving…', async () => {
      if (d && name.trim()) await commit({ ...d, name: name.trim() });
    }),
    setUserTeams: (teams) => run('Saving…', async () => {
      if (d) await commit({ ...d, userTeams: teams });
    }),
    downloadRom: (year) => dlRef.current(year),
    commit,
    download: (name, text, type) => download(name, text, type),
    randomBench: () => run('Making random backups…', async () => {
      if (!d) return;
      await commit(randomBench(d));
      setNote({ kind: 'ok', text: 'Every team has new, generated backups. The Active Rosters are the same.' });
    }),
  };

  // The dynasty file, with the time of this download in it (the home page's backup line compares it with the last import).
  backupRef.current = async (dyn: Dynasty) => {
    const next = { ...dyn, backedUp: new Date().toISOString() };
    download(dynastyFileName(next), dynastyFileText(next));
    if (d?.id === next.id) await commit(next);
    else await saveDynasty(next);
  };

  // Makes the dynasty from the ROM, starting in `year` (the edition's own year unless the user picks another).
  const build = async (rom: Uint8Array, year?: number): Promise<Dynasty> => {
    let renumbered: { player: number; from: number; to: number }[] = [];
    // The 1994 Season Edition: rosters from the ROM, backups from the built-in 1994 lists; 2026: the built-in CFB 27 file.
    const made = editionOfRom(rom)?.id === '1994'
      ? createDynasty1994(rom, await fetchRosters1994(), { name: '', startYear: year })
      : createDynasty(rom, new TextDecoder().decode(await fetchCfb27Latest()), { name: '', startYear: year, onNumbers: (list) => { renumbered = list; } });
    const named = renumbered.map((n) => {
      const p = made.players[n.player - 1];
      return { pos: p.pos, name: `${p.first} ${p.last}`.trim(), school: made.teams[p.team!].school, from: n.from, to: n.to };
    });
    return addCoaches(named.length ? { ...made, renumbered: named } : made).catch(() => made);
  };
  const startActions: StartActions = {
    prepare: async ({ name, data: rom }) => ({ dyn: await build(rom), rom, pics: teamArt(rom), fileName: name }),
    downloadRom: (name, data) => void downloadRom(name, data),
    finish: async (p, o) => {
      // Another starting year (user, 2026-11-17: "if someone wants to make a 2027 roster next year, they can ... start
      // their dynasty with year 2027"): made again from the same ROM, starting then.
      const base = o.year !== p.dyn.startYear ? await build(p.rom, o.year) : p.dyn;
      let dyn: Dynasty = { ...base, name: o.name.trim() || base.name, userTeams: o.teams, ...(o.coachSim ? { coachSim: true } : {}), romFile: romStem(p.fileName) };
      if (o.generated) dyn = { ...randomBench(dyn), benchGenerated: true };
      // Setup (user, 2026-11-20): the first season on a ROM the app builds, the real schedule to start.
      dyn = startSetup(dyn, p.rom);
      await saveDynasty(dyn);
      await saveArt(dyn.id, p.pics as TeamArt[]);
      await saveRom(dyn.id, p.rom);
      setD(dyn);
      setArt(p.pics as TeamArt[]);
      setCurrent(dyn.id);
      await refresh();
      return dyn;
    },
    exportFile: (dyn) => void backupRef.current(dyn),
  };

  const getRom = async (): Promise<Uint8Array | null> => {
    if (!d) return null;
    const kept = await loadRom(d.id);
    if (kept) return kept;
    const f = await chooseFile('.md,.bin,.gen,.zip');
    if (!f) return null;
    const rom = (await openRom(f.name, await readFile(f))).data;
    await saveRom(d.id, rom);
    return rom;
  };
  const offActions: OffseasonActions = {
    commit: async (next, done) => {
      await commit(next);
      if (done) setNote({ kind: 'ok', text: done });
    },
    getRom,
    run,
    upgrade: up,
    downloadRom: (year) => void run('Writing the ROM…', async () => {
      if (!d) return;
      const season = d.seasons.find((s) => s.year === year);
      if (!season) return;
      const rom = await getRom();
      if (!rom) throw new Error('Choose your ROM to write the season into it.');
      // The first season is played on the user's own ROM: only its uniforms change. Later seasons: the season ROM.
      const first = season.index === 0 && !d.seasonOneRom;
      const again = !!season.romDownloaded;
      // H-033: the base ROM's build, for the mid-season check at import.
      const romBuild = romBuildOf(rom);
      // The file name is fixed at the season's first download (re-downloads keep it, so the save stays linked).
      const named = (x: DSeason) => (x.romId ? {} : { romId: newRomId(), ...(d.romFile ? { romFile: d.romFile } : {}) });
      const build = romBuild ? { romBuild } : {};
      const done: DSeason = first
        ? { ...season, ...build, ...named(season), kitsEdited: false } // the first season's lineup never goes into a ROM
        : { ...season, ...build, ...named(season), lineupEdited: false, kitsEdited: false, romDownloaded: true };
      if (done.upgrade) done.upgrade = { ...done.upgrade, downloaded: true };
      const name = seasonRomName(d, done);
      await downloadRom(name, first ? uniformRom(d, rom) : seasonRom(d, done, rom));
      await commit({ ...d, seasons: d.seasons.map((x) => (x === season ? done : x)) });
      setNote({
        kind: 'ok',
        text: first
          ? `Downloaded ${zipName(name)}: your ROM with this dynasty's uniforms. Put it in place of the ROM you play the ${year} season on, with that ROM's file name, so the game finds your save.`
          : again
            ? `Downloaded ${zipName(name)} again. Put it in place of the one you have (same file name, so the game finds your save) and keep playing.`
            : `Downloaded ${zipName(name)}. Start a New Season with it in the game: Season mode plays the dynasty's rosters, Exhibition keeps the ROM's own.`,
      });
    }),
  };
  dlRef.current = offActions.downloadRom;
  romRef.current = getRom;

  const { page, arg } = route;
  const lastSeason = d?.seasons[d.seasons.length - 1];
  const ceremony = lastSeason?.awards?.votes?.length && !lastSeason.heismanSeen && HEISMAN.since <= lastSeason.year && page !== 'start' && page !== 'manage' ? lastSeason : null;
  const num = arg !== undefined && /^\d+$/.test(arg) ? Number(arg) : undefined;
  const body = (() => {
    if (page === 'start') return <GetStarted actions={startActions} busy={!!busy} />;
    if (page === 'manage' || !ctx) return <Manage d={d} art={art} list={list} busy={busy} note={note} actions={actions} focus={focus} ctx={ctx} up={up} />;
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
      case 'schedule': return <ScheduleEditor arg={arg} />;
      case 'offseason': return <Offseason actions={offActions} busy={busy} arg={arg} />;
      case 'rules': return <Rules actions={offActions} busy={busy} />;
      case 'training': return <TrainingResults arg={arg} />;
      case 'guide': return <Guide />;
      case 'setup': return <SetupPage step={(SETUP_STEPS as readonly string[]).includes(arg ?? '') ? (arg as SetupStep) : 'teams'} busy={!!busy} actions={{
        commit, downloadRom: offActions.downloadRom, getRom, exportFile: (x) => void backupRef.current(x),
        playersCsv: <PlayersCsv d={d!} actions={actions} />,
      }} />;
      default: return <Home />;
    }
  })();
  const navPage = page === 'team' || page === 'player' || page === 'schedule' ? (page === 'player' ? 'stats' : 'teams') : page === 'rules' || page === 'guide' || page === 'start' || page === 'setup' ? 'manage' : page === 'training' ? 'offseason' : page === 'awards' || page === 'records' || page === 'trophies' ? 'history' : page;
  const navItems = PAGES.map((p) => ({ label: p.label, href: href(p.id), current: navPage === p.id, off: !ctx && p.id !== 'manage' }));
  const week = d?.offseason ? 'Offseason' : v && v.save ? (v.currentWeek < v.weeks ? weekName(v, v.currentWeek) : 'Season complete') : d && d.seasons.length > 1 ? 'Preseason' : null;
  const mastSub = d ? `${d.offseason ? d.offseason.year : d.seasons[d.seasons.length - 1].year}${week ? `, ${week}` : ''}` : undefined;

  return (
    <div className="dy" data-brand="dynasty" data-theme={dark ? 'dark' : 'light'}>
      <PadLayer>
      {/* Desktop: the masthead and its menu. Smaller screens (handhelds, tablets, phones): the AppBar and its menu. */}
      <div className="ui-desktop-only">
      <Masthead
        title={d?.name ?? 'Dynasty'} href={href('home')}
        sub={mastSub}
        left={<><a href="/">BW95 Elevated</a><a href={toolkitHref} onClick={navClick(toolkitHref)}>Mod Toolkit</a><ThemeToggle dark={dark} onChange={setDark} /></>}
        right={ctx && (d!.userTeams.length > 1
          ? <Ctx.Provider value={ctx}><TeamMenu focus={focus} onPick={setFocus} /></Ctx.Provider>
          : d!.userTeams.map((t) => (
            <Ctx.Provider key={t} value={ctx}><a href={href(`team/${t}`)} aria-label={d!.teams[t].school}><TeamMark team={t} size={64} exact /></a></Ctx.Provider>
          )))}
      >
        <NavBar label="Dynasty" items={navItems} />
      </Masthead>
      </div>
      <div className="ui-handheld-only">
        <AppBar
          label="Dynasty" items={navItems} page={PAGES.find((p) => p.id === navPage)?.label ?? 'Dynasty'} onMenu={() => setMenu(true)}
          right={ctx && (d!.userTeams.length > 1
            ? <Ctx.Provider value={ctx}><TeamMenu focus={focus} onPick={setFocus} compact /></Ctx.Provider>
            : d!.userTeams.map((t) => (
              <Ctx.Provider key={t} value={ctx}><a href={href(`team/${t}`)} aria-label={d!.teams[t].school}><TeamMark team={t} size={28} /></a></Ctx.Provider>
            )))}
        />
      </div>
      {/* A newer build is live: reload (src/ui/update.tsx). */}
      <UpdateNotice />
      {menu && (
        <MenuDrawer
          title={d?.name ?? 'Dynasty'} sub={mastSub} items={navItems} onClose={closeMenu}
          footer={<><ThemeToggle dark={dark} onChange={setDark} /><a href={toolkitHref} onClick={navClick(toolkitHref)}>Mod Toolkit</a><a href="/">BW95 Elevated</a></>}
        />
      )}
      <main className={`dy-main${navPage === 'home' ? ' dy-main-home' : ''}`}>
        {note && page !== 'manage' && <Note kind={note.kind}>{note.text}</Note>}
        <Ctx.Provider value={ctx}>
          {v && SEASON_PAGES.includes(page) ? <AsOfSeason season={v.season}>{body}</AsOfSeason> : body}
          {/* The Heisman ceremony opens by itself once, after the import that hands the awards out. */}
          {ceremony && d && (
            <HeismanCeremony season={ceremony} awards={ceremony.awards!}
              onClose={() => void commit({ ...d, seasons: d.seasons.map((x) => (x === ceremony ? { ...x, heismanSeen: true } : x)) })} />
          )}
        </Ctx.Provider>
        {up.modal}
        {d && askRom && (
          <Modal
            title="Load your ROM"
            onClose={() => setAskRom(false)}
            actions={<>
              <FileButton label="Load ROM" accept=".md,.bin,.gen,.zip" disabled={!!busy} onFile={actions.addArt} />
              <Button variant="quiet" onClick={() => setAskRom(false)}>Later</Button>
            </>}
          >
            <p>
              A dynasty file doesn't carry the team logos or the ROM the app builds your season ROMs on, so this browser
              doesn't have them yet. Load the Elevated ROM {d.name} plays on (the release .zip works).
            </p>
            <p className="dy-small dy-dim">Later: Manage, Team logos and uniforms, Load ROM for logos.</p>
          </Modal>
        )}
        {d && !askRom && !d.offseason && (d.seasons.length > 1 || d.seasonOneRom) && page !== 'setup' && (() => {
          // The new season's ROM (user, 2026-11-12: the download "needs to be VERY obvious, like a modal window"):
          // asks until it's downloaded or the season's first save is imported; "Later" hides it until the next visit.
          const s = d.seasons[d.seasons.length - 1];
          // Not on the offseason's own pages: its last step is the download (user, 2026-11-13).
          if (s.romDownloaded || s.imports.length || romLater === s.year || page === 'offseason' || page === 'schedule') return null;
          return (
            <Modal
              title={`Download the ${s.year} ROM`}
              actions={<>
                <Button disabled={!!busy} onClick={() => offActions.downloadRom(s.year)}>Download the {s.year} ROM</Button>
                {s.index === 0
                  ? <Button variant="quiet" onClick={() => { location.hash = href('setup/teams'); }}>Set up the season first</Button>
                  : <Button variant="quiet" onClick={() => { location.hash = href('offseason/players'); }}>Players, depth chart and schedule first</Button>}
                <Button variant="quiet" onClick={() => setRomLater(s.year)}>Later</Button>
              </>}
            >
                <p>The {s.year} season is set up. Download its ROM and start a <b>New Season</b> in the game with it: it has {s.index === 0 ? 'your coaches, rosters, conferences and schedule' : `the new rosters${s.schedule ? ' and schedule' : ''}`}, and the app can only import saves of seasons started with it.</p>
                <p className="dy-small dy-dim">{s.index === 0
                  ? 'You can change the setup (coaches, rosters, conferences, schedule) until your first import; download the ROM again if you do.'
                  : <>The offseason's last steps are your depth chart, your impact players{s.schedule ? ', your schedule' : ''} and this download. If you change any of them after downloading, download the ROM again.</>}</p>
            </Modal>
          );
        })()}
        {d && !askRom && stale && staleAt !== null && staleAt !== here && staleLater !== stale.key && page !== 'offseason' && page !== 'setup' && (() => {
          const s = d.seasons[d.seasons.length - 1];
          const name = seasonRomName(d, s);
          return (
            <Modal
              title={stale.first ? `Download your ${s.year} ROM with the new uniforms` : `Download the ${s.year} ROM again`}
              actions={<>
                <Button disabled={!!busy} onClick={() => offActions.downloadRom(s.year)}>{stale.first ? 'Download the ROM' : `Download the ${s.year} ROM`}</Button>
                <Button variant="quiet" onClick={() => setStaleLater(stale.key)}>Later</Button>
              </>}
            >
              <p>You changed {stale.what} after {stale.first ? `you started the ${s.year} season` : `downloading the ${s.year} ROM`}. The ROM you play on doesn't have {stale.what === 'the uniforms' ? 'them' : 'that'} yet.</p>
              <ol className="dy-steps">
                <li>Download the ROM.</li>
                {stale.first
                  ? <li>Put it in place of the ROM you play the {s.year} season on and give it <b>that ROM's file name</b>, so the game finds your save.</li>
                  : <li>Put it in place of the one you have{s.romId ? <>, with the same name.<RomName name={zipName(name)} /></> : <>, with the same name as the ROM you have, so the game finds your save.</>}</li>}
                <li>{stale.uniformsOnly ? 'Keep playing: your season goes on, the save keeps no uniform.' : `Load your save with it and play on${s.imports.length ? '' : ` (or start the New Season with it if you haven't yet)`}.`}</li>
              </ol>
            </Modal>
          );
        })()}
      </main>
      </PadLayer>
    </div>
  );
}

/** What the season's ROM is missing, or null when it's up to date (the current season, outside the offseason). */
function romStale(d: Dynasty): { key: string; what: string; first: boolean; uniformsOnly: boolean } | null {
  if (d.offseason) return null;
  const s = d.seasons[d.seasons.length - 1];
  const lineup = !!(s.romDownloaded && s.lineupEdited);
  const kits = !!s.kitsEdited;
  // A mid-season upgrade (Upgrade.tsx) whose ROM isn't downloaded yet.
  const version = !!(s.upgrade && !s.upgrade.downloaded);
  if (!lineup && !kits && !version) return null;
  const what = [version && `the game version (to ${s.upgrade!.to.name})`, kits && 'the uniforms', lineup && 'the lineup, schedule, conferences or impact players'].filter(Boolean).join(' and ');
  return { key: `${s.year}/${lineup}/${kits}/${version}/${s.rosterVersion ?? 1}`, what, first: s.index === 0 && !d.seasonOneRom, uniformsOnly: !lineup && !version };
}

// ---- Manage

interface ManageActions {
  commit: (next: Dynasty) => Promise<void>;
  download: (name: string, text: string, type?: string) => void;
  downloadRom: (year: number) => void;
  importSave: (f: File, allowOlder: boolean) => void;
  addArt: (rom: File) => void;
  exportFile: () => void;
  importFile: (f: File) => void;
  open: (id: string) => void;
  remove: (id: string) => void;
  rename: (name: string) => void;
  setUserTeams: (teams: number[]) => void;
  randomBench: () => void;
}

function BenchChoice({ onRandom, busy, source }: { onRandom: () => void; busy: boolean; /** Where the backups came from. */ source: string }) {
  const [sure, setSure] = useState(false);
  return (
    <>
      <h3>Backups</h3>
      <p>
        Every team has a backup for each of the 32 players on its Active Roster, who moves up when a spot opens. The backups start as{' '}
        {source}. In the first season you can replace them with generated players instead; the Active Rosters stay the same.
      </p>
      <div className="dy-row">
        {sure ? (
          <>
            <Button disabled={busy} onClick={() => { onRandom(); setSure(false); }}>Replace every team's backups</Button>
            <Button variant="quiet" onClick={() => setSure(false)}>Keep the real players</Button>
          </>
        ) : (
          <Button variant="quiet" onClick={() => setSure(true)}>Generate random backups</Button>
        )}
      </div>
    </>
  );
}


/** How a season works, on its own page (from Manage and the home page's What's next). */
function Guide() {
  const { d, backup } = useContext(Ctx)!;
  const s = d.seasons[d.seasons.length - 1];
  return (
    <div className="dy-start">
      <h1>How a season works</h1>
      <SeasonGuide
        year={d.offseason ? d.offseason.year + 1 : s.year}
        first={d.seasons.length === 1 && !d.offseason && !d.seasonOneRom}
        setup={d.seasons.length === 1 && !d.offseason && !!d.seasonOneRom}
        backup={backup && <Button variant="quiet" onClick={backup}>Download dynasty file</Button>}
      />
    </div>
  );
}

/** Manage's sections, as tabs (one open at a time). */
const MANAGE_SECTIONS = [
  { id: 'dy-m-season', label: 'This season' },
  { id: 'dy-m-teams', label: 'Your teams' },
  { id: 'dy-m-players', label: 'Players' },
  { id: 'dy-m-files', label: 'Files' },
  { id: 'dy-m-trophies', label: 'Trophy art' },
  { id: 'dy-m-share', label: 'Share' },
  { id: 'dy-m-help', label: 'Rules' },
  { id: 'dy-m-pad', label: 'Controller' },
  { id: 'dy-m-others', label: 'Dynasties' },
];

function Manage({ d, art, list, busy, note, actions, focus, ctx, up }: {
  /** A newer Elevated version (Upgrade.tsx). */
  up: Upgrader;
  /** The masthead's active team (Share follows it). */
  focus?: number;
  ctx: DynCtx | null;
  d: Dynasty | null;
  art: TeamArt[] | null;
  list: DynastySummary[] | null;
  busy: string | null;
  note: Note;
  actions: ManageActions;
}) {
  const [rename, setRename] = useState<string | null>(null);
  const [older, setOlder] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [addTeam, setAddTeam] = useState('');
  const season = d?.seasons[d.seasons.length - 1];
  const others = (list ?? []).filter((x) => x.id !== d?.id);
  const [sec, setSec] = useState(MANAGE_SECTIONS[0].id);
  const when = (iso: string) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="dy-manage" data-sec={d && season ? sec : undefined}>
      {busy && <Note>{busy}</Note>}
      {note && (note.action
        ? <Note kind={note.kind} block><p>{note.text}</p><div className="dy-row dy-note-action">{note.action}</div></Note>
        : <Note kind={note.kind}>{note.text}</Note>)}

      {d && season && (
        <>
          <UpgradeCard d={d} up={up} />
          <div className="dy-manage-head">
            <h1>{d.name}</h1>
            <p className="dy-dim">Started {new Date(d.created).toLocaleDateString('en-US', { dateStyle: 'medium' })} with the {d.startYear} rosters.</p>
          </div>
          {/* Sections as tabs, one open at a time (L1 / R1 on a controller; user, 2026-11-22). */}
          <Tabs
            label="Manage sections" value={sec} onChange={setSec}
            tabs={MANAGE_SECTIONS.map((x) => ({ value: x.id, label: x.id === 'dy-m-others' && !others.length ? 'New dynasty' : x.label }))}
          />

          <section className="dy-panel" id="dy-m-season">
            <h2>This season</h2>
            <h3>Import your save</h3>
            <p>
              After you play, load the game's battery save (the <code>.srm</code> file from RetroArch's Genesis Plus GX core). The
              app reads the results, rankings and season stats, and keeps every season.
            </p>
            <div className="dy-row">
              <FileButton label="Import save" accept=".srm,.sav,.bin" disabled={!!busy} onFile={(f) => actions.importSave(f, older)} />
              <Check checked={older} onChange={setOlder}>Allow a save with fewer results than the last one</Check>
            </div>
            <ImportsTable d={d} commit={actions.commit} busy={!!busy} />
            <Renumbered d={d} />
            <VersionRows d={d} up={up} busy={!!busy} commit={actions.commit} />
            <h3>Season ROM</h3>
            {!d.offseason && season.index === 0 && !d.seasonOneRom && (season.upgrade || season.kitsEdited) ? (
              <>
                <p>
                  Your ROM with this dynasty's {season.upgrade ? `game version (${season.upgrade.to.name})` : 'uniforms'}: put it in place of the ROM you play the {season.year} season on, with that ROM's file name, so the game finds your save.
                </p>
                <Button disabled={!!busy} onClick={() => actions.downloadRom(season.year)}>Download the {season.year} ROM</Button>
              </>
            ) : !d.offseason && (d.seasons.length > 1 || d.seasonOneRom) ? (
              <>
                <p>
                  The {season.year} rosters and team OVRs in your ROM's dynasty area: Season mode plays them, Exhibition keeps the ROM's own
                  rosters, and New Season marks the save with the dynasty and season, so the app knows it. Start the {season.year} season in the
                  game with this ROM; saves of seasons started with another ROM can't be imported.
                </p>
                <Button disabled={!!busy} onClick={() => actions.downloadRom(season.year)}>Download the {season.year} ROM</Button>
              </>
            ) : (
              <p>
                {d.offseason
                  ? `The offseason's last step gives you the ${d.offseason.year + 1} ROM; after that you can download it again here.`
                  : 'The first season needs no download: play it on your ROM as it is. From the second season on, the offseason gives you the season\'s ROM, and you can download it again here.'}
              </p>
            )}
          </section>

          <section className="dy-panel" id="dy-m-teams">
            <h2>Your teams</h2>
            <p>The save marks the teams you play as; you can add or remove teams here too.</p>
            <ul className="dy-chips">
              {d.userTeams.map((t) => (
                <li key={t}>
                  {d.teams[t].school}
                  <button type="button" aria-label={`Remove ${d.teams[t].school}`} onClick={() => actions.setUserTeams(d.userTeams.filter((x) => x !== t))}>Remove</button>
                </li>
              ))}
            </ul>
            <div className="dy-row">
              <Select
                label="Team to add" hideLabel value={addTeam}
                options={[
                  { value: '', label: 'Choose a team' },
                  ...d.teams.filter((t) => !d.userTeams.includes(t.index)).sort((a, b) => a.school.localeCompare(b.school)).map((t) => ({ value: t.index, label: t.school })),
                ]}
                onChange={setAddTeam}
              />
              <Button disabled={addTeam === ''} onClick={() => { actions.setUserTeams([...d.userTeams, Number(addTeam)]); setAddTeam(''); }}>Add team</Button>
            </div>
          </section>

          <section className="dy-panel" id="dy-m-players">
            <h2>Players</h2>
            {canReplaceBench(d) && <BenchChoice onRandom={actions.randomBench} busy={!!busy} source={benchSource(editionOf(d).id)} />}
            <PlayersCsv d={d} actions={actions} />
          </section>

          <section className="dy-panel" id="dy-m-trophies">
            <h2>Trophy art</h2>
            <TrophyArtPanel d={d} onSave={actions.commit} />
          </section>

          <section className="dy-panel" id="dy-m-files">
            <h2>Backup and files</h2>
            <h3>Dynasty file</h3>
            <p>Your dynasty is saved in this browser, so you don't need to open a file each time. Download it after each import: the file brings the dynasty back if the browser's data is cleared, and opens it in another browser or on another computer.</p>
            <div className="dy-row">
              <Button onClick={actions.exportFile}>Download dynasty file</Button>
              <span className="dy-small dy-dim">{d.backedUp ? `Last download: ${when(d.backedUp)}` : 'Not downloaded yet.'}</span>
            </div>
            <h3>Team logos and uniforms</h3>
            {art ? (
              <p>Team logos, helmets, colors and uniforms come from your ROM; the logos stay in this browser (they aren't in the dynasty file). An upgrade to a new Elevated version updates them. If you changed them in your ROM (the same version), load it here: the app builds your next season ROMs on it.</p>
            ) : (
              <p>This browser doesn't have the team logos yet (a dynasty file doesn't carry them). Load your ROM to add them.</p>
            )}
            <FileButton label={art ? 'Update logos and uniforms from a ROM' : 'Load ROM for logos'} accept=".md,.bin,.gen,.zip" disabled={!!busy} onFile={actions.addArt} />
            <h3>Name and delete</h3>
            <div className="dy-row">
              {rename === null ? (
                <Button variant="quiet" onClick={() => setRename(d.name)}>Rename</Button>
              ) : (
                <form className="dy-row" onSubmit={(e) => { e.preventDefault(); actions.rename(rename); setRename(null); }}>
                  <Field label="Dynasty name" hideLabel value={rename} onChange={setRename} maxLength={40} />
                  <Button type="submit">Save name</Button>
                  <Button variant="quiet" onClick={() => setRename(null)}>Cancel</Button>
                </form>
              )}
              {confirm === d.id ? (
                <>
                  <Button variant="danger" onClick={() => { actions.remove(d.id); setConfirm(null); }}>Delete {d.name} for good</Button>
                  <Button variant="quiet" onClick={() => setConfirm(null)}>Keep it</Button>
                </>
              ) : (
                <Button variant="quiet" onClick={() => setConfirm(d.id)}>Delete</Button>
              )}
            </div>
          </section>

          <SharePanel d={d} art={art} focus={focus} commit={actions.commit} ctx={ctx} />

          <section className="dy-panel" id="dy-m-help">
            <h2>Rules and help</h2>
            <p>Offseason rules: every number the computer's offseason uses (departures, development, {editionOf(d).transfers ? 'transfers, ' : ''}recruiting, walk-ons, prestige) and the sim settings, to change for this dynasty or move to another one. Spoilers.</p>
            <div className="dy-row">
              <Button variant="quiet" href={href('rules')}>Offseason rules</Button>
              <Button variant="quiet" href={href('guide')}>How a season works</Button>
            </div>
            {/* NIL for a 2026 dynasty already running: on between seasons (the offseason sets the budgets it starts from). */}
            {editionOf(d).id === '2026' && (
              <div className="dy-setup-switch">
                <Check checked={hasNil(d)} disabled={!!d.offseason || !!busy} onChange={(on) => void actions.commit(on ? enableNil(d!) : disableNil(d!))}><strong>NIL</strong></Check>
                <p className="dy-small">{NIL_TEXT}{d.offseason ? ' It can be turned on or off once the offseason is done.' : hasNil(d) ? ' Turning it off drops every budget and deal.' : ''}</p>
              </div>
            )}
          </section>
        </>
      )}

      <ControllerPanel />

      <section className="dy-panel" id="dy-m-others">
        {others.length > 0 && (
          <>
            <h2>Other dynasties</h2>
            <ul className="dy-list">
              {others.map((x) => (
                <li key={x.id}>
                  <span><strong>{x.name}</strong> <span className="dy-dim">{x.year}{x.schools.length ? `, ${x.schools.join(', ')}` : ''}</span></span>
                  <Button onClick={() => actions.open(x.id)}>Open</Button>
                  {confirm === x.id ? (
                    <Button variant="danger" onClick={() => { actions.remove(x.id); setConfirm(null); }}>Delete for good</Button>
                  ) : (
                    <Button variant="quiet" onClick={() => setConfirm(x.id)}>Delete</Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        {!others.length && <h2>{d ? 'Start a new dynasty' : 'Dynasty'}</h2>}
        <p>A new dynasty starts from your ROM, step by step. A dynasty file you downloaded opens here too.</p>
        <div className="dy-row">
          <Button href={href('start')}>Start a new dynasty</Button>
          <FileButton label="Open dynasty file" variant="quiet" accept=".json" disabled={!!busy} onFile={actions.importFile} />
        </div>
      </section>
    </div>
  );
}

/** Players CSV (edit.ts): download every player, import an edited file with a preview first. */
export function PlayersCsv({ d, actions }: { d: Dynasty; actions: Pick<ManageActions, 'download' | 'commit'> }) {
  const [pending, setPending] = useState<CsvImport | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const lock = editLock(d);
  const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dynasty';
  const year = d.offseason ? d.offseason.year + 1 : d.seasons[d.seasons.length - 1].year;
  return (
    <>
      <h3>Players (CSV)</h3>
      <p>
        Every player with his attribute ratings as the game shows them (0-100), to edit in a spreadsheet. Import the file again:
        rows with an ID change that player, rows without one add a player, a cleared Team releases him. You see every change before it's applied.
      </p>
      <div className="dy-row">
        <Button variant="quiet" onClick={() => actions.download(`${slug}-players-${year}.csv`, playersCsv(d), 'text/csv')}>Download players CSV</Button>
        {lock ? <span className="dy-dim dy-small">{lock}</span> : (
          <FileButton label="Import players CSV" accept=".csv,text/csv" onFile={async (f) => {
            setMsg(null);
            setPending(readPlayersCsv(d, new TextDecoder().decode(await readFile(f))));
          }} />
        )}
      </div>
      {pending && (
        <div className="dy-note">
          {pending.problems.length > 0 && (
            <>
              <p><strong>{pending.problems.length} {pending.problems.length === 1 ? 'problem' : 'problems'}</strong>: fix the file and import it again.</p>
              <ul className="dy-small">{pending.problems.slice(0, 20).map((m) => <li key={m}>{m}</li>)}</ul>
            </>
          )}
          {pending.problems.length === 0 && pending.warnings.length > 0 && (
            <>
              <p><strong>{pending.warnings.length} {pending.warnings.length === 1 ? 'number was' : 'numbers were'} replaced</strong>:</p>
              <ul className="dy-small">{pending.warnings.slice(0, 50).map((m) => <li key={m}>{m}</li>)}</ul>
            </>
          )}
          {pending.problems.length === 0 && (
            pending.changes.length ? (
              <>
                <p><strong>{pending.changes.length} {pending.changes.length === 1 ? 'player changes' : 'players change'}</strong>:</p>
                <ul className="dy-small dy-changes">{pending.changes.slice(0, 200).map((m, i) => <li key={i}>{m}</li>)}</ul>
                {pending.changes.length > 200 && <p className="dy-small dy-dim">and {pending.changes.length - 200} more.</p>}
                <div className="dy-row">
                  <Button onClick={async () => {
                    try {
                      await actions.commit(applyEdits(d, pending.edits, pending.adds));
                      setMsg({ kind: 'ok', text: `${pending.changes.length} ${pending.changes.length === 1 ? 'player' : 'players'} changed.${d.offseason ? '' : ' Download the season ROM again before you start the New Season.'}` });
                      setPending(null);
                    } catch (e) { setMsg({ kind: 'error', text: (e as Error).message }); }
                  }}>Apply the changes</Button>
                  <Button variant="quiet" onClick={() => setPending(null)}>Cancel</Button>
                </div>
              </>
            ) : <p>Nothing in the file differs from the dynasty.</p>
          )}
        </div>
      )}
      {msg && <Note kind={msg.kind}>{msg.text}</Note>}
    </>
  );
}
