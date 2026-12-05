// The Dynasty's reading pages: the news front page, scores, standings, rankings, teams, players,
// stat leaders and history.
import { gradeOfTeam, idIn, slotIn, teamOf } from '../../core/dynasty/programIds';
import { tierOf, usesTiers } from '../../core/dynasty/recruitTier';
import { outsideName, outsideOf } from '../../core/dynasty/outside';
import { TierIcon } from './RecruitTier';
import { clsLabel, redshirting } from '../../core/dynasty/redshirts';
import { WhatsNext } from './GetStarted';
import { playerHonors, seasonAwards } from '../../core/dynasty/awards';
import { academicGrade } from '../../core/dynasty/academics';
import { scheduleLock } from '../../core/dynasty/schedule';
import { Button, Check, Modal, Note, Num, PageHead, Segments, Select, SubHead, Table, Tabs } from '../../ui';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  champions, leaders, playerLines, playerName, seasonView, standings, statValue, teamHistory, weekName,
  INDEPENDENT, type PlayerLine, type StatCategory, confRecText } from '../../core/dynasty/derive';
import { editionOf } from '../../core/dynasty/edition';
import { impactLock, ownImpact, teamImpact } from '../../core/dynasty/impact';
import { offseasonStories, stories, type Story } from '../../core/dynasty/news';
import { preseasonPoll } from '../../core/dynasty/poll';
import { kickoffRanks } from '../../core/dynasty/kickoffRanks';
import { kickoffOf } from '../../core/dynasty/schedule';
import { StoryLink } from './StoryWindows';
import { TeamRivalries } from './TrophyPages';
import { OffseasonSide, PreseasonTop25, SeasonMore, SeasonSide } from './HomeSide';
import { AddPlayer, EditLook, EditPlayer } from './EditPlayer';
import { prestigeStars } from '../../core/dynasty/offseason';
import { MAX_PRESTIGE } from '../../core/dynasty/prestige';
import { GoalsBox, SeasonCoach, TeamCoach } from './CoachPages';
import type { SaveGame } from '../../core/dynasty/save';
import { fcsLabel } from '../../core/dynasty/fcs';
import type { DPlayer } from '../../core/dynasty/model';
import { GROUP_COLUMNS, type Attr } from '../../core/rosterLayouts';
import { fineAt, GROUP_OF_ROLE, RATINGS, roleOfPos, shownAt, shownFineInSlot, shownInSlot } from '../../core/dynasty/ratings';
import { trainingYears, experienceOf } from '../../core/dynasty/career';
import { seasonDone } from '../../core/dynasty/offseason';
import type { Dynasty } from '../../core/dynasty/model';
import { backupLabel, isBackup, lineupLock, moveToSpot, slotKind, slotOfSpot, spotLabel, spotsFor, SPOTS } from '../../core/dynasty/lineup';
import { playerOvr, roleOfSlot } from '../../core/dynasty/ovr';
import { UniformsBox } from './UniformsBox';
import { POS_GROUPS } from './RostersPage';
import { hasNil, money, payroll } from '../../core/dynasty/nil';
import { CfpArt, CfpLink, useCfpLabel } from './CfpBracket';
import { BowlLink } from './BowlsPage';
import { AsOfSeason, accentOn, Empty, Headshot, ImpactDot, Locked, StoryArt, OutsideTeam, TeamLink, TeamMark, href, heightText, hometownText, inkColor, mainColor, onColor, playerOf, rankText, recordText, teamCss, useDyn, Ranked, CeilingTag, ceilingsOf } from './ui';

// ---- front page

function NoResults() {
  const { readOnly } = useDyn();
  return (
    <Empty>
      <p>{readOnly ? 'No results yet in this snapshot.' : 'No results yet. Play a week in the game, then import your save on the Manage page.'}</p>
      {!readOnly && <Button href={href('manage')}>Import a save</Button>}
    </Empty>
  );
}

/** The latest week with a result (or the first week). */
function latestWeek(games: SaveGame[]) {
  let w = 0;
  for (const g of games) if (g.vs !== null && g.week > w) w = g.week;
  return w;
}

function Ticker() {
  const { d, v } = useDyn();
  const week = latestWeek(v.games);
  const mine = (g: SaveGame) => d.userTeams.some((u) => u === g.visitor || u === g.home);
  const top = (g: SaveGame) => Math.min(g.visitor === null ? 999 : v.rank[g.visitor], g.home === null ? 999 : v.rank[g.home]);
  const games = v.games
    .filter((g) => g.week === week && g.visitor !== null && g.home !== null)
    .sort((a, b) => Number(mine(b)) - Number(mine(a)) || top(a) - top(b));
  const done = seasonDone(d) && !d.offseason;
  return (
    <section className={`dy-ticker${done ? ' dy-ticker-done' : ''}`} aria-label={`${weekName(v, week)} scores`}>
      <a className="dy-ticker-week" href={href(`scores/${week}`)}>{weekName(v, week)}</a>
      <div className="dy-ticker-games">
        {games.map((g) => (
          <a key={g.index} className={`dy-tick${mine(g) ? ' dy-tick-mine' : ''}`} href={href(`scores/${week}`)}>
            {[g.visitor!, g.home!].map((t, k) => {
              const pts = k ? g.hs : g.vs;
              const other = k ? g.vs : g.hs;
              const lost = pts !== null && other !== null && pts < other;
              return (
                <span key={k} className={`dy-tick-row${lost ? ' dy-lost' : ''}`}>
                  <TeamMark team={t} size={16} />
                  <span className="dy-tick-rank">{rankText(v, t)}</span>
                  <span className="dy-tick-name">{d.teams[t].school}</span>
                  <span className="dy-tick-pts">{pts ?? ''}</span>
                </span>
              );
            })}
            <span className="dy-tick-state">{g.vs !== null ? 'Final' : 'Upcoming'}</span>
          </a>
        ))}
      </div>
      {/* After the last game: the way to the offseason in the ticker's empty space (user, 2026-11-30); its own row on phones. */}
      {done && (
        <div className="dy-ticker-cta">
          <p className="dy-ticker-cta-text"><strong>The {v.season.year} season is complete.</strong> Next up: the offseason.</p>
          <Button href={href('offseason')}>Start the offseason</Button>
        </div>
      )}
    </section>
  );
}

export function Home() {
  const { d, v } = useDyn();
  // In the offseason (and before the first game of a season) the news is the offseason's.
  const offEvents = d.offseason ? d.offseason.events : !v.save ? v.season.events : undefined;
  const list = useMemo(
    () => (offEvents?.length ? offseasonStories(d, offEvents, d.offseason ? d.offseason.year : v.season.year - 1) : stories(d, v)),
    [d, v, offEvents],
  );
  // A side column much longer than the main one (many headlines, big games, the Heisman watch) would leave a gap
  // under the main column (user, 2026-11-27: "make the layout a little more intelligent and adaptable"). When the gap
  // is bigger than most of what's below (the playoff picture, leaders, conference: their height across the page), that
  // goes under the main column, beside the side column; otherwise it stays across the page. One column on a phone,
  // in the same order as before.
  const mainRef = useRef<HTMLDivElement>(null), sideRef = useRef<HTMLElement>(null), restRef = useRef<HTMLDivElement>(null);
  const restWide = useRef(0);
  const [tall, setTall] = useState(false);
  useLayoutEffect(() => {
    const m = mainRef.current, sd = sideRef.current, r = restRef.current;
    if (!m || !sd || !r || typeof ResizeObserver === 'undefined') return;
    const check = () => {
      const two = window.matchMedia('(min-width: 901px)').matches;
      const front = r.parentElement;
      if (front && !front.classList.contains('is-tall')) restWide.current = r.offsetHeight;
      const gap = sd.offsetHeight - m.offsetHeight;
      setTall(two && restWide.current > 0 && gap > Math.max(300, 0.6 * restWide.current));
    };
    const ro = new ResizeObserver(check);
    ro.observe(m); ro.observe(sd); ro.observe(r);
    check();
    return () => ro.disconnect();
  }, [list.length]);
  if (!list.length) return <WhatsNext />;
  const [lead, ...rest] = list;
  const second = rest.slice(0, 3);
  const heads = rest.slice(3);
  return (
    <>
      {v.save && !d.offseason && <Ticker />}
      <div className={tall ? 'dy-front is-tall' : 'dy-front'}>
        <div className="dy-front-main" ref={mainRef}>
          {lead && (
            <article className="dy-lead">
              <HeadArt s={lead} big />
              <h2><StoryLink s={lead} /></h2>
              <p>{lead.dek}</p>
            </article>
          )}
          <div className="dy-seconds">
            {second.map((s) => (
              <article key={s.id} className="dy-second">
                <HeadArt s={s} />
                <h3><StoryLink s={s} /></h3>
                <p>{s.dek}</p>
              </article>
            ))}
          </div>
          {v.save && <HomePoll />}
        </div>
        <aside className="dy-front-side" ref={sideRef}>
          <SideHeads heads={heads} />
          <SeasonSide />
          <OffseasonSide />
        </aside>
        <div className="dy-front-rest" ref={restRef}><SeasonMore /></div>
      </div>
      {/* With headlines on the page, What's next goes to the bottom (user, 2026-11-17); with none, it's the whole page. */}
      <WhatsNext />
    </>
  );
}

/**
 * The sidebar's headlines. Your teams' stories keep their place and are highlighted like your team everywhere else
 * (the ticker, standings): the highlight color, a bar and the team's logo (user, 2026-11-26, option B).
 */
function SideHeads({ heads }: { heads: Story[] }) {
  const { d } = useDyn();
  return (
    <>
      {heads.length > 0 && (
        <section>
          <SubHead level={2}>Headlines</SubHead>
          <ul className="dy-headlines">
            {heads.map((s) => {
              const t = mineOf(d.userTeams, s);
              return (
                <li key={s.id} className={t !== null ? 'dy-head-mine' : undefined}>
                  {t !== null && <TeamMark team={t} size={16} />}
                  <StoryLink s={s} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <YourTeams />
    </>
  );
}

/** The user team a story is about, if any: either team of a game; otherwise the story's own team. */
export function mineOf(users: number[], s: Story): number | null {
  const own = s.game !== undefined || s.kind === 'unbeaten' ? s.teams : s.teams.slice(0, 1);
  return own.find((t) => users.includes(t)) ?? null;
}

/** The Top 25 on the front page: on wider screens the top four as cards, the rest in columns. */
function HomePoll() {
  const { v } = useDyn();
  const prev = v.save?.season?.lastRanks ?? [];
  const row = (t: number, i: number) => {
    const was = prev[t];
    const move = was ? was - (i + 1) : 0;
    return { was, move, text: !was || was > 25 ? 'New' : move > 0 ? `Up ${move}` : move < 0 ? `Down ${-move}` : 'No change' };
  };
  const top = v.order.slice(0, 25);
  return (
    <section className="dy-poll">
      <SubHead level={2}><a href={href('top25')}>Top 25</a></SubHead>
      <ol className="dy-poll-top">
        {top.slice(0, 4).map((t, i) => {
          const m = row(t, i);
          return (
            <li key={t}>
              <span className="dy-top-n">{i + 1}</span>
              <span className="dy-poll-big"><TeamMark team={t} size={48} /></span>
              <TeamLink team={t} rank={false} />
              <span className="dy-num">{recordText(v.records[t])}</span>
              <span className={`dy-move${m.move > 0 ? ' dy-up' : m.move < 0 ? ' dy-down' : ''}`}>{m.text}</span>
            </li>
          );
        })}
      </ol>
      <ol className="dy-poll-rest" start={5}>
        {top.slice(4).map((t, k) => (
          <li key={t}>
            <span className="dy-top-n">{k + 5}</span>
            <TeamLink team={t} rank={false} />
            <span className="dy-num">{recordText(v.records[t])}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function YourTeams() {
  const { d, v } = useDyn();
  if (!d.userTeams.length) return null;
  return (
    <section>
      <SubHead level={2}>Your {d.userTeams.length > 1 ? 'teams' : 'team'}</SubHead>
      {d.userTeams.map((t) => {
        const next = v.games.find((g) => g.vs === null && (g.visitor === t || g.home === t));
        const opp = next ? (next.visitor === t ? next.home : next.visitor) : null;
        return (
          <div key={t} className="dy-yours">
            <TeamLink team={t} />
            <span className="dy-num">{recordText(v.records[t])}</span>
            {next && (
              <span className="dy-yours-next">
                Next: {weekName(v, next.week)}, {next.visitor === t ? 'at' : 'vs.'} {opp !== null ? d.teams[opp].school : outsideOf(next) !== null ? outsideName(d, outsideOf(next)!) : 'to be decided'}
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** A story's art: the CFP's black and gold for playoff stories (user, 2026-11-28), the teams' colors otherwise. */
function HeadArt({ s, big = false }: { s: Story; big?: boolean }) {
  const cfp = useCfpLabel(s);
  return cfp ? <CfpArt teams={s.teams} label={cfp} big={big} /> : <StoryArt teams={s.teams} big={big} />;
}

// ---- scores

export function Scores({ week: asked }: { week?: number }) {
  const { d, v } = useDyn();
  if (!v.save) return <NoResults />;
  const week = asked !== undefined && asked >= 0 && asked < v.weeks ? asked : latestWeek(v.games);
  const games = v.games.filter((g) => g.week === week);
  // Ranks as the teams went into this week's games (user, 2026-11-26), not today's. A week no imported save covers
  // shows today's ranks in another color (user: "I'd rather show something than nothing").
  const kick = kickoffRanks(d, v.season)[week] ?? null;
  // The season's named opening game (Kickoff Classic, Aflac Kickoff Game; schedule.ts), named on its card.
  const kickoffName = (g: { week: number; home: number | null; visitor: number | null }) =>
    kickoffOf(v.season, g)?.name ?? null;
  const ranks = kick ?? v.rank;
  return (
    <section>
      <div className="cfp-scoreshead"><PageHead title="Scores" actions={<><CfpLink /><BowlLink /></>} /></div>
      {/* Weeks as tabs (L1 / R1 on a controller; user, 2026-11-22). */}
      <Tabs
        label="Weeks" value={String(week)} onChange={(x) => (window.location.hash = href(`scores/${x}`))}
        tabs={Array.from({ length: v.weeks }, (_, w) => ({ value: String(w), label: weekName(v, w) }))}
      />
      <div className="dy-games">
        {games.map((g) => (
          <div key={g.index} className={`dy-game${d.userTeams.some((u) => u === g.visitor || u === g.home) ? ' dy-game-mine' : ''}`}>
            {[g.visitor, g.home].map((t, k) => {
              const pts = k ? g.hs : g.vs, other = k ? g.vs : g.hs;
              const won = pts !== null && other !== null && pts > other;
              return (
                <div key={k} className={`dy-game-row${won ? ' dy-won' : ''}`}>
                  {t !== null ? <TeamLink team={t} rankAt={ranks[t] ?? 0} rankNow={!kick} /> : (outsideOf(g) !== null ? <OutsideTeam team={outsideOf(g)!} /> : <span className="dy-dim">To be decided</span>)}
                  {/* A team outside the game's teams has no record: the empty cell keeps the points in their column. */}
                  {t !== null ? <span className="dy-dim dy-small">{recordText(v.records[t])}</span> : <span />}
                  <span className="dy-game-pts">{pts ?? ''}</span>
                </div>
              );
            })}
            <div className="dy-game-state">{kickoffName(g) && <><strong>{kickoffName(g)}</strong>, </>}{g.vs !== null ? 'Final' : 'Not played yet'}</div>
          </div>
        ))}
      </div>
      {!kick && games.length > 0 && <p className="dy-small dy-dim">Ranks in gold are today's: no save you imported has the ranks these teams had going into this week.</p>}
    </section>
  );
}

// ---- standings and rankings

export function Standings() {
  const { d, v } = useDyn();
  const confs = v.save ? v.season.confNames.map((name, c) => ({ name, c })).filter(({ c }) => v.season.conf.includes(c)) : [];
  // One conference at a time, as tabs (L1 / R1 on a controller; user, 2026-11-22); your team's first.
  const mine = d.userTeams.length ? v.season.conf[d.userTeams[0]] : undefined;
  const [open, setOpen] = useState<number>(mine !== undefined && confs.some((x) => x.c === mine) ? mine : confs[0]?.c ?? 0);
  if (!v.save) return <NoResults />;
  const name = (c: number) => (c === INDEPENDENT ? 'Independents' : v.season.confNames[c]);
  const rows = standings(v, open);
  const table = (part: typeof rows, from: number) => (
    <Table figures>
      <thead>
        <tr><th>#</th><th className="ui-left">Team</th>{open !== INDEPENDENT && <th>Conf</th>}<th>Overall</th><th className="dy-stand-more">PF</th><th className="dy-stand-more">PA</th><th>Streak</th></tr>
      </thead>
      <tbody>
        {part.map((r, i) => (
          <tr key={r.team} className={d.userTeams.includes(r.team) ? 'ui-row-mine' : undefined}>
            <td>{from + i + 1}</td>
            <td className="ui-left"><TeamLink team={r.team} /></td>
            {open !== INDEPENDENT && <td>{confRecText(r)}</td>}
            <td>{recordText(r)}</td>
            <td className="dy-stand-more">{r.pf}</td>
            <td className="dy-stand-more">{r.pa}</td>
            <td className="ui-text">{r.streak ? `${r.streak > 0 ? 'W' : 'L'}${Math.abs(r.streak)}` : ''}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
  const half = Math.ceil(rows.length / 2);
  return (
    <section>
      <PageHead title="Standings" />
      <Tabs label="Conferences" value={String(open)} onChange={(x) => setOpen(Number(x))} tabs={confs.map(({ c }) => ({ value: String(c), label: name(c) }))} />
      {/* A wide, short screen (the Odin 2 Portal) shows the conference in two halves, so it fits without scrolling. */}
      <div className={rows.length > 8 ? 'dy-stand-full' : undefined}>{table(rows, 0)}</div>
      {rows.length > 8 && <div className="dy-stand-split">{table(rows.slice(0, half), 0)}{table(rows.slice(half), half)}</div>}
    </section>
  );
}

function Top25({ compact = false }: { compact?: boolean }) {
  const { v } = useDyn();
  const prev = v.save?.season?.lastRanks ?? [];
  return (
    <ol className={`dy-top25${compact ? ' dy-compact' : ''}`}>
      {/* The page lists every team the game ranks (user, 2026-11-26), 26 and on in shorter rows; Home keeps 25. */}
      {(compact ? v.order.slice(0, 25) : v.order).map((t, i) => {
        const was = prev[t];
        const move = was ? was - (i + 1) : 0;
        const rest = i >= 25;
        return (
          <li key={t} className={rest ? `dy-top-rest${i === 25 ? ' dy-top-rest-first' : ''}` : undefined}>
            <span className="dy-top-n">{i + 1}</span>
            <TeamLink team={t} rank={false} size={compact || rest ? 20 : 48} />
            <span className="dy-num">{recordText(v.records[t])}</span>
            {!compact && (
              <span className={`dy-move${move > 0 ? ' dy-up' : move < 0 ? ' dy-down' : ''}`}>
                {!rest && (!was || was > 25) ? 'New' : move > 0 ? `Up ${move}` : move < 0 ? `Down ${-move}` : ''}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function Rankings() {
  const { d, v } = useDyn();
  const poll = v.save ? null : preseasonPoll(d, v.season);
  if (poll?.[0]?.real) {
    return (
      <section>
        <PageHead title="Preseason Top 25">
          The real {editionOf(d).startYear} preseason AP poll, as the ROM sets it. The game starts the season from it.
        </PageHead>
        <PreseasonTop25 />
      </section>
    );
  }
  if (poll) {
    return (
      <section>
        <PageHead title="Preseason Top 25">
          {v.season.year} preseason poll: 62 voters, 25 points for a first-place vote down to 1 for 25th; first-place votes in
          brackets; "Was" is last season's final poll. It comes from each team's rating, last season's finish, its returning starters and its prestige, and the
          season ROM starts the game's poll from it.
        </PageHead>
        <PreseasonTop25 />
      </section>
    );
  }
  if (!v.save) return <NoResults />;
  return (
    <section>
      <PageHead title="Top 25">The game's own poll as of your latest save, then every other team as the game ranks it.</PageHead>
      <Top25 />
    </section>
  );
}

// ---- stats tables

const STAT_TABLES: { cat: StatCategory; title: string; sort: string; cols: [string, string][] }[] = [
  { cat: 'passing', sort: 'yds', title: 'Passing', cols: [['comp', 'Comp'], ['att', 'Att'], ['yds', 'Yds'], ['td', 'TD'], ['int', 'Int']] },
  { cat: 'rushing', sort: 'yds', title: 'Rushing', cols: [['att', 'Att'], ['yds', 'Yds'], ['long', 'Long'], ['td', 'TD'], ['fum', 'Fum']] },
  { cat: 'receiving', sort: 'yds', title: 'Receiving', cols: [['rec', 'Rec'], ['yds', 'Yds'], ['long', 'Long'], ['td', 'TD'], ['drops', 'Drops']] },
  { cat: 'defense', sort: 'tkl', title: 'Defense', cols: [['tkl', 'Tackles'], ['sacks', 'Sacks'], ['int', 'Int']] },
  { cat: 'kicking', sort: 'fgm', title: 'Kicking', cols: [['fgm', 'FG'], ['fga', 'FGA'], ['long', 'Long'], ['xpm', 'XP'], ['xpa', 'XPA']] },
  { cat: 'punting', sort: 'yds', title: 'Punting', cols: [['punts', 'Punts'], ['yds', 'Yds'], ['long', 'Long'], ['in10', 'Inside 10']] },
];

function PlayerCell({ line }: { line: PlayerLine }) {
  const { d } = useDyn();
  const p = playerOf(d, line.player);
  return p ? <a href={href(`player/${p.id}`)}>{p.jersey >= 0 && (p.first || p.last) && `#${p.jersey} `}{playerName(p)}</a> : <span className="dy-dim">Unknown player</span>;
}

/** The season's stat tables. With team (the Team page's Stats tab), each ends with View all: that category on the
 *  Stats page, filtered to the team (user, 2026-11-26). */
function StatTables({ lines, team }: { lines: PlayerLine[]; team?: number }) {
  const { d, v } = useDyn();
  return (
    <div className="dy-stat-tables">
      {STAT_TABLES.map((t) => {
        const rows = lines.filter((l) => l.cat === t.cat && t.cols.some(([k]) => statValue(l, k) > 0));
        if (!rows.length) return null;
        rows.sort((a, b) => statValue(b, t.sort) - statValue(a, t.sort));
        return (
          <Table key={t.cat} figures>
            <caption>{t.title}</caption>
            <thead><tr><th className="ui-left">Player</th><th>Pos</th>{t.cols.map(([k, label]) => <th key={k}>{label}</th>)}</tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={`${l.cat}-${l.slot}`}>
                  <td className="ui-left"><PlayerCell line={l} /></td>
                  <td className="ui-text">{v.season.bw?.[l.team]?.[l.slot]?.label ?? playerOf(d, l.player)?.pos ?? ''}</td>
                  {t.cols.map(([k]) => <td key={k}><Num value={statValue(l, k)} /></td>)}
                </tr>
              ))}
            </tbody>
            {team !== undefined && (
              <tfoot><tr><td colSpan={t.cols.length + 2} className="ui-left"><a className="dy-viewall" href={href(`stats/players/${t.cat}/team=${team}`)}>View all</a></td></tr></tfoot>
            )}
          </Table>
        );
      })}
    </div>
  );
}

// ---- teams

/** Prestige as stars out of six. */
function Prestige({ stars }: { stars: number }) {
  return (
    <span className="dy-prestige" role="img" aria-label={`Prestige: ${stars} of ${MAX_PRESTIGE} stars`} title={`Prestige: ${stars} of ${MAX_PRESTIGE} stars`}>
      {'★'.repeat(stars)}<span>{'★'.repeat(MAX_PRESTIGE - stars)}</span>
    </span>
  );
}

export function Teams() {
  const { d, v } = useDyn();
  const confs = v.season.confNames.map((name, c) => ({ name, c })).filter(({ c }) => v.season.conf.includes(c));
  // Below desktop size one conference at a time, as tabs, your team's first (user, 2026-11-22); a desktop shows all.
  const mine = d.userTeams.length ? v.season.conf[d.userTeams[0]] : undefined;
  const [open, setOpen] = useState(mine !== undefined && confs.some((x) => x.c === mine) ? mine : confs[0]?.c ?? 0);
  const name = (c: number) => (c === INDEPENDENT ? 'Independents' : v.season.confNames[c]);
  return (
    <section>
      <PageHead title="Teams" />
      <div className="ui-handheld-only">
        <Tabs label="Conferences" value={String(open)} onChange={(x) => setOpen(Number(x))} tabs={confs.map(({ c }) => ({ value: String(c), label: name(c) }))} />
      </div>
      <div className="dy-team-index" data-open={open}>
        {confs.map(({ c }) => (
          <div key={c} className={c === open ? 'dy-conf-open' : undefined}>
            <h3>{name(c)}</h3>
            <ul>
              {d.teams
                .filter((t) => v.season.conf[t.index] === c)
                .sort((a, b) => a.school.localeCompare(b.school))
                .map((t) => <li key={t.index}><TeamLink team={t.index} size={48} /></li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The team page's tabs (user, 2026-11-18: "The team page is getting kind of long ... Stats on the main page could just
 * be the stat leaders. Rosters can go to its own tab. uniforms on its own"); each has its own address, team/12/roster. */
export const TEAM_TABS = ['overview', 'roster', 'stats', 'rivalries', 'nil', 'uniforms'] as const;
export type TeamTab = (typeof TEAM_TABS)[number];
const TEAM_TAB_LABELS: Record<TeamTab, string> = { overview: 'Overview', roster: 'Roster', stats: 'Stats', rivalries: 'Rivalries', nil: 'NIL', uniforms: 'Uniforms' };
/** "12" or "12/roster" → the team and tab (null when it isn't one). */
export function teamRoute(arg: string | undefined): { team: number; tab: TeamTab } | null {
  const m = /^(\d+)(?:\/(roster|stats|rivalries|nil|uniforms))?$/.exec(arg ?? '');
  return m ? { team: Number(m[1]), tab: (m[2] as TeamTab | undefined) ?? 'overview' } : null;
}
export const teamHref = (team: number, tab: TeamTab = 'overview') => href(`team/${team}${tab === 'overview' ? '' : `/${tab}`}`);

/**
 * A team's NIL (NIL dynasties; user-approved mockup 2026-11-23): this season's budget, payroll and room, the booster
 * money's change, the CPU-manages switch for your teams, and the highest-paid players.
 */
function TeamNil({ team }: { team: number }) {
  const { d, v, commit, readOnly } = useDyn();
  const sn = d.offseason?.nil ?? v.season.nil;
  const budget = sn?.budget[team] ?? 0;
  const pay = payroll(d.players, team);
  const boost = sn?.boost[team] ?? 0;
  const donor = (sn?.donor?.[team] ?? 0) > 0;
  const mine = d.userTeams.includes(team);
  const paid = d.players.filter((p) => p.team === team && p.status === 'active' && (p.nil ?? 0) > 0).sort((a, b) => (b.nil ?? 0) - (a.nil ?? 0)).slice(0, 10);
  const origin = (p: DPlayer) => {
    const last = p.transfers?.at(-1);
    if (p.fcs) return `From ${p.fcs.school} (FCS)`;
    if (last && last.to === team && last.from !== null) return `Transfer from ${d.teams[last.from]?.school ?? '?'}`;
    return p.recruit ? `${usesTiers(d) ? `${tierOf(p.recruit.stars)?.name ?? ''} ${p.recruit.jc ? 'JC transfer' : 'recruit'}`.trim().replace(/^r/, 'R') : `${p.recruit.stars}★ recruit`}, ${p.recruit.year}` : '';
  };
  return (
    <>
      <SubHead>NIL</SubHead>
      <div className="dy-nil-grid">
        <dl className="dy-nil-tiles">
          <div><dt>Budget</dt><dd>{money(budget)}</dd></div>
          <div><dt>Payroll</dt><dd>{money(pay)}</dd></div>
          <div><dt>Room</dt><dd className={budget - pay < 0 ? 'dy-down' : 'dy-up'}>{money(Math.max(0, budget - pay))}</dd></div>
        </dl>
        <p className="dy-small">
          Boosters: <b className={boost >= 0 ? 'dy-up' : 'dy-down'}>{boost >= 0 ? '+' : ''}{Math.round(boost * 100)}%</b> this year, from how the team finished. Winning adds more; a losing season costs some.
          {donor && <> A big donor backs the program.</>}
        </p>
        {mine && !readOnly && (
          <Check checked={!!d.nil?.auto} onChange={(x) => void commit({ ...d, nil: { ...d.nil!, auto: x } })}>
            Let the CPU manage NIL <span className="dy-dim">(it sets the amount on each new recruiting offer, within your room)</span>
          </Check>
        )}
      </div>
      <SubHead>Highest paid</SubHead>
      {paid.length === 0 ? <p className="dy-dim">No one on this roster has an NIL deal yet.</p> : (
        <Table figures>
          <thead><tr><th className="ui-left">Pos</th><th className="ui-left">Player</th><th>OVR</th><th>Pay</th><th className="ui-left dy-wide">How he got here</th></tr></thead>
          <tbody>
            {paid.map((p) => (
              <tr key={p.id}>
                <td className="ui-left">{p.pos}</td>
                <td className="ui-left"><a href={href(`player/${p.id}`)}>{playerName(p)}</a></td>
                <td>{p.ovr}</td>
                <td>{money(p.nil ?? 0)}</td>
                <td className="ui-left ui-text dy-wide">{origin(p)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="dy-small dy-dim">Deals run one season; the offseason renews them at each player's new price.</p>
    </>
  );
}

/** The season's leaders of a team (user, 2026-11-18: passing, rushing and receiving yards, tackles, sacks, interceptions). */
const LEADERS: { cat: StatCategory; key: string; what: string; more?: [string, string] }[] = [
  { cat: 'passing', key: 'yds', what: 'pass yds', more: ['td', 'TD'] },
  { cat: 'rushing', key: 'yds', what: 'rush yds', more: ['td', 'TD'] },
  { cat: 'receiving', key: 'yds', what: 'rec yds', more: ['rec', 'rec'] },
  { cat: 'defense', key: 'tkl', what: 'tackles' },
  { cat: 'defense', key: 'sacks', what: 'sacks' },
  { cat: 'defense', key: 'int', what: 'INT' },
];
function StatLeaders({ team, lines }: { team: number; lines: PlayerLine[] }) {
  const { d } = useDyn();
  const cards = LEADERS.flatMap((l) => {
    const best = lines.filter((x) => x.cat === l.cat && statValue(x, l.key) > 0).sort((a, b) => statValue(b, l.key) - statValue(a, l.key))[0];
    const p = best ? playerOf(d, best.player) : null;
    return best && p ? [{ l, best, p }] : [];
  });
  return (
    <>
      <SubHead>Stat leaders</SubHead>
      {cards.length ? (
        <ul className="dy-leaders">
          {cards.map(({ l, best, p }) => (
            <li key={`${l.cat}${l.key}`}>
              <Headshot p={p} size={48} />
              <div>
                <a href={href(`player/${p.id}`)}>{playerName(p)}</a> <span className="dy-dim">{p.pos}</span>
                <span className="dy-leader-stat">
                  <strong>{statValue(best, l.key).toLocaleString('en-US')}</strong> {l.what}
                  {l.more && statValue(best, l.more[0]) > 0 && <>, {statValue(best, l.more[0]).toLocaleString('en-US')} {l.more[1]}</>}
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="dy-dim">No stats yet.</p>}
      {cards.length > 0 && <p className="dy-small"><a href={teamHref(team, 'stats')}>All season stats</a></p>}
    </>
  );
}

export function Team({ team, tab = 'overview' }: { team: number; tab?: TeamTab }) {
  const { d, v, downloadRom, commit, readOnly, go } = useDyn();
  // The slot this team played the latest season in: another slot if it moved there, none if it's new to the game
  // (in the offseason after a team is replaced or brought back; programs.ts, H-080).
  const ps = d.teams[team] ? slotIn(d, v.season, team) : null;
  const lines = useMemo(() => (ps === null ? [] : playerLines(v).filter((l) => l.team === ps)), [v, ps]);
  const [moveError, setMoveError] = useState<string | null>(null);
  // The roster tab's position group ('' = everyone; user, 2026-11-22 mockup).
  const [grp, setGrp] = useState('');
  const t = d.teams[team];
  if (!t) return <Empty><p>There's no such team.</p></Empty>;
  const c = mainColor(d, team);
  const r = ps !== null ? v.records[ps] : null;
  // The team's 32 in the ROM, in the game's roster order, then their backups (QB2, HB3 …), then anyone else.
  const row = (spot: number) => {
    if (ps === null) return [];
    const slot = slotOfSpot(spot);
    const p = playerOf(d, isBackup(spot) ? v.season.bench?.[ps]?.[slot] ?? null : v.season.slots[ps][slot]);
    const bw = (isBackup(spot) ? v.season.benchBw : v.season.bw)?.[ps]?.[slot] ?? null;
    return p ? [{ p, spot, label: spotLabel(spot), ovr: bw ? playerOvr(slot, bw) : null }] : [];
  };
  const roster = SPOTS.filter((x) => !isBackup(x)).flatMap(row);
  const bench = SPOTS.filter(isBackup).flatMap(row);
  const placed = new Set([...roster, ...bench].map((x) => x.p.id));
  const reserves = d.players.filter((p) => p.team === team && p.status === 'active' && !placed.has(p.id));
  const mine = d.userTeams.includes(team);
  const lock = mine ? lineupLock(d, team) : null;
  // In a snapshot the lineup is shown, not edited.
  const edit = mine && !lock && !readOnly && ps === team ? { team, onError: setMoveError } : undefined;
  const games = ps === null ? [] : v.games.filter((g) => g.visitor === ps || g.home === ps);
  const ovr = ps !== null ? v.season.teamOvr?.[ps] : undefined;
  const conf = v.season.conf[team];
  const hist = teamHistory(d, team);
  const impact = ps !== null ? teamImpact(d, v.season, ps) : [];
  const group = POS_GROUPS.find((g) => g.id === grp);
  const inGroup = <T extends { p: DPlayer }>(rows: T[]) => (group ? rows.filter((r) => group.pos.includes(r.p.pos)) : rows);
  // Previous / next team, A to Z (L2 / R2 on a controller; user, 2026-11-22).
  const az = d.teams.map((x, i) => ({ i, s: x.school })).sort((a, b) => a.s.localeCompare(b.s)).map((x) => x.i);
  const at = az.indexOf(team);
  const step = { prev: az[(at - 1 + az.length) % az.length], next: az[(at + 1) % az.length] };
  return (
    <section>
      <header className="dy-teamhead" style={{ background: teamCss(c), color: onColor(c) }}>
        <div className="dy-teamhead-id">
          <TeamMark team={team} size={96} />
          <div>
            <h2>{v.save && ps !== null && v.rank[ps] <= 25 && <span className="dy-teamrank" style={{ color: accentOn(d, team) }}>#{v.rank[ps]}</span>}{t.school} {t.nickname}</h2>
            <p>
              <Prestige stars={prestigeStars(d, team)} />
              <span>{conf === INDEPENDENT ? 'Independent' : v.season.confNames[conf]}</span>
              <span className="dy-academics" role="img" aria-label={`Academics: ${gradeOfTeam(t)}`} title={`Academics: ${gradeOfTeam(t)}`}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 4 1 9l11 5 8-3.6V16h2V9L12 4zM5 12.7V16c0 1.7 3.1 3 7 3s7-1.3 7-3v-3.3l-7 3.2-7-3.2z" /></svg>
                {gradeOfTeam(t)}
              </span>
              {v.save && r && <span className="dy-record"><strong>{recordText(r)}</strong>{conf !== INDEPENDENT && <>{' '}({r.cw}-{r.cl} in conference)</>}</span>}
            </p>
          </div>
        </div>
        {ovr && (
          <dl className={`dy-teamovr${onColor(c) === '#000' ? ' dy-on-light' : ''}`}>
            <div><dt>Offense</dt><dd>{ovr.off}</dd></div>
            <div><dt>Defense</dt><dd>{ovr.def}</dd></div>
          </dl>
        )}
        <span className="dy-teamhead-helmet"><TeamMark team={team} size={96} kind="helmet" /></span>
        <nav className="dy-teamstep" aria-label="Other teams">
          <a href={teamHref(step.prev, tab)} data-pad="prev" data-pad-label={d.teams[step.prev].school} aria-label={`Previous team: ${d.teams[step.prev].school}`}>◀</a>
          <a href={teamHref(step.next, tab)} data-pad="next" data-pad-label={d.teams[step.next].school} aria-label={`Next team: ${d.teams[step.next].school}`}>▶</a>
        </nav>
      </header>

      <div className="dy-teamtabs">
        <Tabs label={`${t.school} sections`} value={tab} onChange={(x) => go(teamHref(team, x).slice(1))} tabs={TEAM_TABS.filter((x) => x !== 'nil' || hasNil(d)).map((x) => ({ value: x, label: TEAM_TAB_LABELS[x] }))} />
      </div>

      {tab === 'overview' && <>
      <ImpactBox team={team} at={ps ?? team} ids={impact} />

      <div className="dy-team-cols">
        <div>
          <TeamCoach team={team} />
          <GoalsBox team={team} />
          {/* Phone order (user, 2026-11-18): coach, goals, stat leaders, then the schedule and history. */}
          <StatLeaders team={team} lines={lines} />
        </div>
        <div>
          <SubHead>Schedule</SubHead>
          {mine && !readOnly && v.season.schedule && !scheduleLock(v.season) && <p className="dy-small"><a href={href(`schedule/${team}`)}>Change the schedule</a></p>}
          {games.length ? (
            <AsOfSeason season={v.season}>
            <Table figures>
              <tbody>
                {games.map((g) => {
                  const home = g.home === ps;
                  const opp = home ? g.visitor : g.home;
                  const us = home ? g.hs : g.vs, them = home ? g.vs : g.hs;
                  return (
                    <tr key={g.index}>
                      <td className="ui-left dy-dim">{weekName(v, g.week)}</td>
                      <td className="ui-left">{home ? 'vs.' : 'at'} {opp !== null ? <TeamLink team={opp} /> : outsideOf(g) !== null ? <OutsideTeam team={outsideOf(g)!} /> : 'To be decided'}</td>
                      <td>{us !== null && them !== null ? <span className={us > them ? 'dy-w' : 'dy-l'}>{us > them ? 'W' : us < them ? 'L' : 'T'} {us}-{them}</span> : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            </AsOfSeason>
          ) : <p className="dy-dim">{ps === null ? (hist.some((h) => h.slot !== null && !h.away) ? `No games last season: ${t.school} is back in ${v.season.year + 1}.` : `No games yet: ${t.school}'s first season is ${v.season.year + 1}.`) : 'No games in the imported season.'}</p>}

          <SubHead>History</SubHead>
          <Table figures>
            <thead><tr><th className="ui-left">Season</th><th className="ui-left">Coach</th><th>Record</th><th>Final rank</th><th></th></tr></thead>
            <tbody>
              {hist.map((h, i) => (
                <tr key={h.year}>
                  <td className="ui-left">{h.year}</td>
                  <td className="ui-left">{h.slot !== null && <SeasonCoach team={h.slot} seasonIndex={i} />}</td>
                  <td className={h.away ? 'ui-text' : undefined}>{h.away ? 'Not in FBS' : h.imported && h.record ? recordText(h.record) : ''}</td>
                  <td>{h.imported && h.rank <= 25 ? h.rank : ''}</td>
                  <td className="ui-text">{h.champion ? 'National champions' : ''}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </div>
      </>}

      {tab === 'stats' && <>
        <SubHead>Season stats</SubHead>
        {lines.some((l) => Object.values(l.s).some((x) => x > 0)) ? <StatTables lines={lines} team={team} /> : <p className="dy-dim">No stats yet.</p>}
      </>}

      {tab === 'nil' && hasNil(d) && <TeamNil team={team} />}
      {tab === 'uniforms' && <UniformsBox team={team} />}
      {tab === 'rivalries' && <TeamRivalries team={team} />}

      {tab === 'roster' && <div className="ui-sided">
      <Segments
        label="Positions" side value={grp} onChange={setGrp}
        options={[{ value: '', label: 'All' }, ...POS_GROUPS.map((g) => ({ value: g.id, label: g.id === 'ST' ? 'K / P' : g.id }))]}
      />
      {ps === null ? <div>
      {/* New to the game (or back) in this offseason: no lineup yet (programs.ts, H-080). */}
      <SubHead>Roster</SubHead>
      <p className="dy-dim dy-small">{reserves.length} players. The lineup for {v.season.year + 1} is set at the end of the offseason.</p>
      <RosterTable rows={inGroup(reserves.map((p) => ({ p, spot: null, label: p.pos, ovr: null })))} impact={impact} />
      </div> : <div>
      <SubHead>Active Roster</SubHead>
      <p className="dy-dim dy-small">
        The {roster.length} players in Bill Walsh '95 this season.
        {trainingYears(d).length > 0 && <> <a href={href(`training/${team}-${trainingYears(d)[0]}`)}>Training results</a></>}
      </p>
      {edit && <p className="dy-small">Choose a player's position to move him: the player there takes his place. ★ marks the Active Roster spots. A player can change position once a season (HB and FB, FB and TE, DE and OLB, OLB and MLB, K and P).</p>}
      {lock && mine && <p className="dy-dim dy-small">{lock}</p>}
      {mine && !readOnly && v.season.lineupEdited && (
        <Note>
          You changed the lineup. Download the {v.season.year} ROM again before you start the New Season.{' '}
          <Button variant="quiet" onClick={() => downloadRom(v.season.year)}>Download the {v.season.year} ROM</Button>
        </Note>
      )}
      {moveError && <Note kind="error">{moveError}</Note>}
      <RosterTable rows={inGroup(roster)} edit={edit} impact={impact} />
      <SubHead>Backups</SubHead>
      <p className="dy-dim dy-small">{bench.length + reserves.length} players who aren't on the Active Roster this season. Each backs up a spot and can move up when it opens.</p>
      <RosterTable rows={inGroup([...bench, ...reserves.map((p) => ({ p, spot: null, label: p.pos, ovr: null }))])} edit={edit} impact={impact} />
      <Locked><AddPlayer team={team} /></Locked>
      </div>}
      </div>}
    </section>
  );
}

/** The ratings each impact pick weighs, by the slot's group (impact.ts), to show with the player. */
const IMPACT_KEYS: Record<string, Attr[]> = {
  QB: ['Speed', 'Awareness', 'Range'],
  RB: ['Speed', 'Quickness', 'Awareness', 'Power'],
  REC: ['Speed', 'Quickness', 'Awareness', 'Hands'],
  DL: ['Speed', 'Power', 'Awareness', 'Tackling'],
  LB: ['Speed', 'Awareness', 'Tackling'],
  DB: ['Speed', 'Awareness', 'Hands', 'Tackling'],
};

/** Short rating labels for the impact box (user, 2026-11-18: "SPD, QUICK, AWR, HANDS, TAK"). */
const IMPACT_ABBR: Record<string, string> = { Speed: 'SPD', Quickness: 'QUICK', Awareness: 'AWR', Hands: 'HANDS', Tackling: 'TAK', Power: 'PWR', Range: 'RNG' };

/** A team's three impact players (the game's pick for this season's Active Roster, or the user's: H-028). */
function ImpactBox({ team, at = team, ids }: { team: number; /** The team's slot in the season shown. */ at?: number; ids: number[] }) {
  const { d, v, readOnly } = useDyn();
  if (!ids.length) return null;
  const own = ownImpact(v.season, at);
  const latest = v.season === d.seasons[d.seasons.length - 1];
  const canPick = !readOnly && latest && d.userTeams.includes(team) && !impactLock(d);
  return (
    <section className="dy-impactbox" aria-labelledby="dy-impact-h">
      <SubHead level={2} id="dy-impact-h">Impact players</SubHead>
      <ul>
        {ids.map((id) => {
          const p = d.players[id - 1];
          const slot = v.season.slots[at].indexOf(id);
          const bw = v.season.bw?.[at]?.[slot];
          const group = bw?.group ?? GROUP_OF_ROLE[roleOfPos(p.pos)];
          return (
            <li key={id}>
              <Headshot p={p} size={72} />
              <div>
                <p className="dy-impactbox-name"><ImpactDot /><a href={href(`player/${id}`)}>{playerName(p)}</a></p>
                <p className="dy-small dy-dim">{slot >= 0 ? spotLabel(slot) : p.pos}, {clsLabel(p)}{redshirting(d, p) ? ' (redshirting)' : ''}, OVR {bw ? playerOvr(slot, bw) : p.ovr}</p>
                <dl className="dy-impactbox-r">
                  {(IMPACT_KEYS[group] ?? []).map((a) => <div key={a}><dt><abbr title={a}>{IMPACT_ABBR[a] ?? a}</abbr></dt><dd>{p.ratings[a] === undefined ? '' : shownAt(p.ratings[a]!, a, roleOfPos(p.pos))}</dd></div>)}
                </dl>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="dy-small dy-dim">
        {/* User, 2026-11-18: "The team's top players. A hot streak puts them in the zone. You can manually pick impact
            players, only in the offseason." The last line only on the user's own teams (the others can't be picked). */}
        {own ? 'Picked by you in the offseason. ' : "The team's top players. "}
        A hot streak puts them in the zone.
        {d.userTeams.includes(team) && !readOnly && (canPick
          ? <> <a href={href('offseason/impact')}>Change them</a> before you start the season.</>
          : ' You can pick your impact players yourself, only in the offseason.')}
      </p>
    </section>
  );
}

type RosterRow = { p: DPlayer; spot: number | null; label: string; ovr: number | null };

/** The roster tables' sortable columns (user, 2026-11-18: "make the tables in the roster tab sortable by column"). */
type RosterSort = 'pos' | 'num' | 'name' | 'ovr' | 'cls' | 'ht' | 'wt' | 'home';
const CLASS_ORDER = ['FR', 'SO', 'JR', 'SR', 'SR+'];

function RosterTable({ rows: given, edit, impact = [] }: { rows: RosterRow[]; edit?: { team: number; onError: (m: string | null) => void }; impact?: number[] }) {
  const { d, commit } = useDyn();
  // Position = the game's roster order (the default); names and hometowns start A-Z, numbers high to low; blanks last.
  const [sort, setSort] = useState<{ key: RosterSort; desc: boolean }>({ key: 'pos', desc: false });
  const valueOf = (r: RosterRow, i: number, k: RosterSort): number | string | null => {
    const p = r.p;
    switch (k) {
      case 'pos': return i;
      case 'num': return p.jersey < 0 ? null : p.jersey;
      case 'name': return p.first || p.last ? `${p.last} ${p.first}`.toLowerCase() : null; // unnamed players ("TE #83") last
      case 'ovr': return r.ovr ?? null;
      case 'cls': return CLASS_ORDER.indexOf(p.cls);
      case 'ht': return p.heightIn || null;
      case 'wt': return p.weight || null;
      case 'home': return hometownText(p) || null;
    }
  };
  const rows = given.map((r, i) => ({ r, i })).sort((a, b) => {
    const x = valueOf(a.r, a.i, sort.key), y = valueOf(b.r, b.i, sort.key);
    if (x === null || y === null) return x === y ? a.i - b.i : x === null ? 1 : -1;
    const c = typeof x === 'string' ? x.localeCompare(y as string, 'en') : x - (y as number);
    return (sort.desc ? -c : c) || a.i - b.i;
  }).map((x) => x.r);
  const head = (key: RosterSort, label: string, cls?: string) => {
    const on = sort.key === key;
    return (
      <th className={cls} aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
        <button type="button" className="dy-sort" onClick={() => setSort({ key, desc: on ? !sort.desc : !['pos', 'name', 'home', 'cls'].includes(key) })}>
          {label}{on && !(key === 'pos' && !sort.desc) ? (sort.desc ? ' ▼' : ' ▲') : ''}
        </button>
      </th>
    );
  };
  const move = (p: DPlayer, spot: number) => {
    try {
      edit!.onError(null);
      void commit(moveToSpot(d, edit!.team, p.id, spot));
    } catch (e) {
      edit!.onError((e as Error).message);
    }
  };
  return (
    <div className="dy-scroll">
      <Table className="dy-roster">
        <thead>
          <tr>{head('pos', 'Pos', 'ui-left')}{head('num', '#')}{head('name', 'Name', 'ui-left')}{head('ovr', 'OVR')}{head('cls', 'Class')}{head('ht', 'Ht', 'dy-wide')}{head('wt', 'Wt', 'dy-wide')}{head('home', 'Hometown', 'ui-left dy-wide')}</tr>
        </thead>
        <tbody>
          {rows.map(({ p, spot, label, ovr }) => (
            <tr key={`${spot ?? label}-${p.id}`}>
              <td className="ui-left dy-strong">
                <span className="dy-poscell">
                {impact.includes(p.id) && spot !== null && !isBackup(spot) && <ImpactDot />}
                {edit ? (
                  <Select
                    label={`Position of ${playerName(p)}`} hideLabel compact value={spot ?? ''}
                    options={(() => {
                      // By position, Active Roster spots (★) before their backups.
                      const ok = spotsFor(d, edit.team, p);
                      const kinds = [...new Set(ok.map((x) => slotKind(slotOfSpot(x))))];
                      return [
                        ...(spot === null ? [{ value: '', label, disabled: true }] : []),
                        ...kinds.flatMap((k) => ok.filter((x) => slotKind(slotOfSpot(x)) === k).map((x) => ({ value: x, label: `${spotLabel(x)}${isBackup(x) ? '' : ' ★'}`, group: k }))),
                      ];
                    })()}
                    onChange={(x) => move(p, Number(x))}
                  />
                ) : label}
                </span>
              </td>
              <td className="ui-num">{p.jersey < 0 ? '' : p.jersey}</td>
              <td className="ui-left"><a href={href(`player/${p.id}`)}>{playerName(p)}</a></td>
              <td className="ui-num">{ovr ?? ''}</td>
              <td>{clsLabel(p)}{redshirting(d, p) ? <span className="dy-dim"> (redshirting)</span> : null}</td>
              <td className="dy-wide">{heightText(p.heightIn)}</td>
              <td className="dy-wide ui-num">{p.weight || ''}</td>
              <td className="ui-left dy-dim dy-wide">{hometownText(p)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

// ---- players

/** Awards he won (awards.ts), newest first; nothing shows until he has one. */
function Honors({ id }: { id: number }) {
  const { d } = useDyn();
  const list = useMemo(() => playerHonors(d, id, d.seasons.map((s) => seasonAwards(d, s))), [d, id]);
  if (!list.length) return null;
  return (
    <>
      <SubHead>Honors</SubHead>
      <ul className="dy-honors">
        {list.map((h, i) => <li key={i}><a href={href(`awards/${h.year}`)}>{h.year}</a> {h.label}</li>)}
      </ul>
    </>
  );
}

export function Player({ id }: { id: number }) {
  const { d, v, dark } = useDyn();
  const p = d.players[id - 1];
  const seasons = useMemo(() => {
    if (!p) return [];
    // Every season he has stats in, newest first, with the school he played for (transfers show).
    return d.seasons.slice().reverse().map((s) => {
      const sv = s === v.season ? v : seasonView(d, s);
      const lines = playerLines(sv).filter((l) => l.player === p.id);
      return { year: s.year, team: lines[0] ? idIn(s, lines[0].team) : null, lines };
    });
  }, [d, v, p]);
  if (!p) return <Empty><p>There's no such player.</p></Empty>;
  const ceil = ceilingsOf(d).get(p.id) ?? null;
  const team = p.team;
  const experience = experienceOf(p, lastDoneYear(d), d.startYear);
  // His roster slots in the ROM this season (a kicker can also be the punter).
  const bwSlots = team === null ? [] : v.season.slots[team].flatMap((id, slot) => (id === p.id && v.season.bw?.[team]?.[slot] ? [slot] : []));
  // Or the slots he backs up on the bench.
  const benchSlots = team === null || bwSlots.length ? [] : (v.season.bench?.[team] ?? []).flatMap((id, slot) => (id === p.id && v.season.benchBw?.[team]?.[slot] ? [slot] : []));
  const onBench = benchSlots.length > 0;
  const shownSlots = onBench ? benchSlots : bwSlots;
  const rated = (slot: number) => (onBench ? v.season.benchBw : v.season.bw)![team!][slot]!;
  const c = team !== null ? mainColor(d, team) : '#ffffff';
  return (
    <section>
      <header className="dy-teamhead" style={team !== null ? { background: teamCss(c), color: onColor(c) } : undefined}>
        <div className="dy-teamhead-id">
        <Headshot p={p} size={120} />
        <div>
          {/* The number before the name in the school's second color, then a thin bar (user, 2026-11-12: "make the jersey number bigger, more prominent"; "i like how LSU roster puts the player number in yellow before the name"). */}
          <h2 className="dy-player-name">{p.jersey >= 0 && <><span className="dy-jersey" aria-label={`Number ${p.jersey}`} style={team !== null ? { color: accentOn(d, team) } : undefined}>{p.jersey}</span><span className="dy-jersey-bar" aria-hidden="true" /></>}<span>{playerName(p)}</span></h2>
          <p>
            <span>{shownSlots.length ? shownSlots.map((x) => (onBench ? backupLabel(x) : rated(x).label)).join(', ') : p.pos}</span>
            {team !== null && <span className="dy-status">{bwSlots.length ? 'Active Roster' : 'Backup'}</span>}
            <span>{clsLabel(p)}{redshirting(d, p) ? ' (redshirting)' : ''}</span>
            <Experience p={p} />
            {p.recruit && <span title={`Signed in ${p.recruit.year}`}>{!p.recruit.stars ? 'Walk-on' : !usesTiers(d) ? `${'★'.repeat(p.recruit.stars)} recruit` : tierOf(p.recruit.stars) ? <><TierIcon stars={p.recruit.stars} size={1} name /> {p.recruit.jc ? 'JC transfer' : 'recruit'}</> : p.recruit.jc ? 'JC transfer' : 'Recruit'} ({p.recruit.year})</span>}
            {p.arch && <span>{p.arch}</span>}
            <CeilingTag c={ceil} />
            <span>{heightText(p.heightIn)}, {p.weight} lb</span>
            {team !== null && <a href={href(`team/${team}`)}><Ranked team={team} /></a>}
            {p.status === 'away' && p.awayWith !== undefined && <span>With {teamOf(d, p.awayWith).school}, out of the game</span>}
            {p.hometown && <span>{hometownText(p)}</span>}
            {(p.transfers ?? []).filter((x) => x.to !== null && !(x.to === team && experience.label === 'TR')).map((x) => <span key={`${x.year}-${x.from}`}>Transferred from {d.teams[x.from].school} ({x.year + 1})</span>)}
            {p.fcs && <span>Came up from {p.fcs.school} (FCS)</span>}
          </p>
        </div>
        </div>
        <div className="dy-player-side">
          {(shownSlots.length > 0 || (hasNil(d) && (p.nil ?? 0) > 0)) && (
            <dl className={`dy-teamovr${team !== null && onColor(c) === '#000' ? ' dy-on-light' : ''}`}>
              {shownSlots.length > 0 && <div><dt>OVR</dt><dd>{playerOvr(shownSlots[0], rated(shownSlots[0]))}</dd></div>}
              {/* His NIL pay this season (NIL dynasties; user-approved mockup 2026-11-23). */}
              {hasNil(d) && (p.nil ?? 0) > 0 && <div><dt>NIL</dt><dd className="dy-nil-pay">{money(p.nil!)}</dd></div>}
            </dl>
          )}
          {/* The team's logo (user, 2026-11-12: "the team logo should go in the header too"). */}
          {team !== null && <a className="dy-player-logo" href={href(`team/${team}`)} aria-label={d.teams[team].school}><TeamMark team={team} size={96} /></a>}
        </div>
      </header>
      {seasons.filter((s) => s.year === v.season.year && s.lines.length > 0).map((s) => (
        <div key={s.year}>
          <SubHead>{s.year} season{s.team !== null && <span className="dy-sub-team"> at <TeamLink team={s.team} rank={false} /></span>}</SubHead>
          <StatTables lines={s.lines} />
        </div>
      ))}
      <Locked><div className="dy-edit-wrap">{p.status === 'active' && team !== null && <EditPlayer key={p.id} p={p} />}<EditLook key={`look-${p.id}`} p={p} /></div></Locked>
      <SubHead>Attribute ratings</SubHead>
      {shownSlots.length ? shownSlots.map((slot) => <BwRatings key={slot} team={team!} slot={slot} name={playerName(p)} bench={onBench} player={p} />) : (
        <p className="dy-dim">
          {v.season.bw ? `He isn't one of ${team !== null ? d.teams[team].school : 'his team'}'s 32 players in Bill Walsh '95 this season, so he has no ratings.` : 'Start this dynasty again to see the ratings (it was made before the app kept them).'}
        </p>
      )}
      <Honors id={p.id} />
      <Progression p={p} color={team !== null ? inkColor(d, team, dark) : 'var(--ink)'} />
      <CareerStats p={p} seasons={seasons} />
    </section>
  );
}

/**
 * His ratings season by season (user, 2026-11-12: a small chart of how each rating grew), from his year
 * records (`DPlayer.years`): OVR and the ratings his position uses, one small line each on the same 0-100
 * scale, so a big jump looks big. Shown from his second season.
 */
function Progression({ p, color }: { p: DPlayer; color: string }) {
  const years = (p.years ?? []).slice().sort((a, b) => a.year - b.year);
  if (years.length < 2) return null;
  const last = years[years.length - 1];
  const group = GROUP_OF_ROLE[roleOfPos(last.pos)];
  const attrs = (GROUP_COLUMNS[group] ?? []).filter((a) => a !== 'Weight');
  const kp = group === 'KP';
  const series = [
    { label: 'OVR', values: years.map((y) => y.ovr) },
    ...attrs.map((a) => ({ label: kp && a === 'Quickness' ? 'Kick distance' : a, values: years.map((y) => y.r[RATINGS.indexOf(a)] ?? 0) })),
  ];
  const W = 160, H = 44, PAD = 4;
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / (years.length - 1);
  const y = (v: number) => PAD + (1 - v / 100) * (H - 2 * PAD);
  return (
    <>
      <SubHead>Progression</SubHead>
      <p className="dy-dim dy-small">{years[0].year} to {last.year}, each season as he started it (0-100 for every line).</p>
      <div className="dy-prog">
        {series.map((s) => {
          // The change is between the two figures shown (22 → 20 is −2), not the rounded difference of the exact values.
          const first = s.values[0], end = s.values[s.values.length - 1], change = Math.round(end) - Math.round(first);
          return (
            <figure key={s.label} className="dy-prog-tile">
              <figcaption>
                <span>{s.label}</span>
                <span className="dy-prog-nums">{Math.round(first)} → <b>{Math.round(end)}</b> <span className={change > 0 ? 'dy-train-up' : change < 0 ? 'dy-train-down' : 'dy-dim'}>{change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '±0'}</span></span>
              </figcaption>
              <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${s.label} by season: ${s.values.map((v, i) => `${years[i].year} ${Math.round(v)}`).join(', ')}`}>
                <line x1={PAD} x2={W - PAD} y1={y(50)} y2={y(50)} className="dy-prog-grid" />
                <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
                {s.values.map((v, i) => (
                  <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={color} stroke="var(--surface)" strokeWidth={2}>
                    <title>{years[i].year} ({years[i].cls}): {Math.round(v)}</title>
                  </circle>
                ))}
              </svg>
              <div className="dy-prog-years"><span>{years[0].year}</span><span>{last.year}</span></div>
            </figure>
          );
        })}
      </div>
    </>
  );
}

/**
 * Career stats below the ratings (user, 2026-11-12: "Do we have career stats? Do they appear after one year
 * of stats below the ratings?"): a row per season (the school he played for, his class) and a career row,
 * per category he has stats in. Shown once he has stats from a season before this one, or from two seasons.
 */
function CareerStats({ p, seasons }: { p: DPlayer; seasons: { year: number; team: number | null; lines: PlayerLine[] }[] }) {
  const { v } = useDyn();
  // His seasons at an FCS school first (fcs.ts; user, 2026-11-22): in his career line, not in the dynasty's records.
  const fcs = (p.fcs?.seasons ?? []).map((f) => ({
    year: f.year, team: null, school: p.fcs!.school, cls: f.cls,
    lines: (Object.keys(f.stats) as StatCategory[]).map((cat) => ({ player: p.id, team: -1, slot: -1, cat, s: f.stats[cat]! }) as PlayerLine),
  }));
  type Row = { year: number; team: number | null; lines: PlayerLine[]; school?: string; cls?: string };
  const withStats: Row[] = [...fcs, ...seasons.filter((s) => s.lines.length > 0).slice().reverse()]; // oldest first
  if (!withStats.length || (withStats.length === 1 && withStats[0].year === v.season.year)) return null;
  const sum = (l: PlayerLine[], k: string) => (k === 'long' ? Math.max(0, ...l.map((x) => statValue(x, k))) : l.reduce((a, x) => a + statValue(x, k), 0));
  return (
    <>
      <SubHead>Career stats</SubHead>
      <div className="dy-stat-tables">
        {STAT_TABLES.map((t) => {
          const rows = withStats.map((s) => ({ s, lines: s.lines.filter((l) => l.cat === t.cat) })).filter((r) => r.lines.some((l) => t.cols.some(([k]) => statValue(l, k) > 0)));
          if (!rows.length) return null;
          const all = rows.flatMap((r) => r.lines);
          return (
            <div key={t.cat} className="dy-scroll-x">
            <Table figures>
              <caption>{t.title}</caption>
              <thead><tr><th className="ui-left">Season</th><th className="ui-left">Team</th><th>Class</th>{t.cols.map(([k, label]) => <th key={k}>{label}</th>)}</tr></thead>
              <tbody>
                {rows.map(({ s, lines }) => (
                  <tr key={`${s.year}-${s.school ? 'fcs' : 'fbs'}`}>
                    <td className="ui-left">{s.year}</td>
                    <td className="ui-left">{s.school ? fcsLabel(s.school) : s.team !== null ? <TeamLink team={s.team} rank={false} size={16} /> : ''}</td>
                    <td className="ui-text">{s.cls ?? ((y) => (y ? `${clsLabel(y)}${y.sat ? ', redshirt' : ''}` : ''))(p.years?.find((y) => y.year === s.year))}</td>
                    {t.cols.map(([k]) => <td key={k}><Num value={sum(lines, k)} /></td>)}
                  </tr>
                ))}
                {rows.length > 1 && (
                  <tr className="ui-total">
                    <td className="ui-left" colSpan={3}>Career</td>
                    {t.cols.map(([k]) => <td key={k}><Num value={sum(all, k)} /></td>)}
                  </tr>
                )}
              </tbody>
            </Table>
            </div>
          );
        })}
      </div>
      {fcs.length > 0 && <p className="dy-small dy-dim">His {fcsLabel(p.fcs!.school)} seasons count in his career line, not in the dynasty's records.</p>}
    </>
  );
}

// ---- the game's ratings: a shape against the league average and a tile per rating

/** What each position group is called (singular, plural). */
const ROLE_NAMES: Record<string, [string, string]> = {
  QB: ['QB', 'QBs'], HB: ['HB', 'HBs'], FB: ['FB', 'FBs'], WR: ['WR', 'WRs'], TE: ['TE', 'TEs'],
  OL: ['offensive lineman', 'offensive linemen'], DE: ['DE', 'DEs'], DT: ['DT', 'DTs'], LB: ['LB', 'LBs'],
  CB: ['CB', 'CBs'], S: ['safety', 'safeties'], K: ['kicker', 'kickers'], P: ['punter', 'punters'],
};

const ordinal = (n: number) => {
  const t = n % 100, u = n % 10;
  return `${n}${t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'}`;
};

function BwRatings({ team, slot, name, bench = false, player }: { team: number; slot: number; name: string; bench?: boolean; player?: DPlayer }) {
  const { d, v, dark } = useDyn();
  // A bench player is rated on the game's scale too (what he'd have if he played), against the players in the game.
  const b = (bench ? v.season.benchBw : v.season.bw)![team][slot]!;
  // Everyone at his position on every team (the OVR's groups): HB1 and HB2 together, all five linemen …
  const role = roleOfSlot(slot);
  const league = v.season.bw!.flatMap((t) => t.filter((x, k): x is NonNullable<typeof x> => !!x && roleOfSlot(k) === role));
  const n = league.length;
  // Fine values (16 × step + offset, ratings.ts): what the game plays with since the fine-ratings mod.
  const fv = (x: typeof b, i: number) => fineAt(x, i);
  const avg = b.attrs.map((_, i) => league.reduce((a, x) => a + fv(x, i), 0) / n);
  const rank = b.attrs.map((_, i) => 1 + league.filter((x) => fv(x, i) > fv(b, i)).length);
  const self = bench ? 0 : 1; // he's one of the league's players unless he's on the bench
  const tied = b.attrs.map((_, i) => league.filter((x) => fv(x, i) === fv(b, i)).length - self);
  // Weight: the share of starters he outweighs, counting those at his weight as half.
  const heavier = b.attrs.map((_, i) => league.reduce((a, x) => a + (fv(x, i) < fv(b, i) ? 1 : fv(x, i) === fv(b, i) ? 0.5 : 0), 0) - 0.5 * self);
  const color = inkColor(d, team, dark); // a color that shows on the page
  const [one, who] = ROLE_NAMES[role] ?? [b.label, `${b.label}s`];

  // Shape: the five ratings other than weight, 100 at the rim.
  // A rating everyone in the group has the same (linemen's Hands: 0) says nothing: no rank, not in the shape.
  const flat = b.attrs.map((_, i) => league.every((x) => x.steps[i] === league[0].steps[i]) && league.every((x) => x.steps[i] === 0));
  const axes = b.attrs.map((a, i) => ({ a, i })).filter((x) => x.a !== 'Weight' && !flat[x.i]);
  const C = 150, CY = 130, R = 96;
  const pt = (k: number, r: number) => {
    const ang = (-90 + (360 / axes.length) * k) * (Math.PI / 180);
    return [C + r * Math.cos(ang), CY + r * Math.sin(ang)];
  };
  const poly = (f: (i: number) => number) => axes.map((x, k) => pt(k, (Math.min(240, f(x.i)) / 240) * R).map((z) => z.toFixed(1)).join(',')).join(' ');
  // A kicker's or punter's Quick is his kick distance in the game.
  const label = (a: string) => (b.group === 'KP' && a === 'Quickness' ? 'Kick distance' : a);
  const tiles = b.attrs.map((a, i) => ({ a, i })).sort((x, y) => Number(x.a === 'Weight' || flat[x.i]) - Number(y.a === 'Weight' || flat[y.i]) || rank[x.i] - rank[y.i]);

  return (
    <div className="dy-bw">
      <p className="dy-dim">{bench ? `${d.teams[team].school}'s ${backupLabel(slot)}, not on the Active Roster this season: his ratings if he played, ranked against all ${n} active ${who}.` : `${d.teams[team].school}'s ${b.label}, ranked among all ${n} ${who}.`}</p>
      <div className="dy-bw-grid">
        <figure className="dy-shape">
          <svg viewBox="0 0 300 250" role="img" aria-label={`${name}'s ratings against the average ${one}`}>
            <polygon points={poly(() => 240)} className="dy-shape-rim" />
            <polygon points={poly(() => 120)} className="dy-shape-mid" />
            {axes.map((x, k) => { const [px, py] = pt(k, R); return <line key={x.a} x1={C} y1={CY} x2={px} y2={py} className="dy-shape-mid" />; })}
            <polygon points={poly((i) => avg[i])} className="dy-shape-avg" />
            <polygon points={poly((i) => fv(b, i))} style={{ fill: color, stroke: color }} className="dy-shape-him" />
            {axes.map((x, k) => {
              const [px, py] = pt(k, R + 18);
              return <text key={x.a} x={px} y={py + 4} textAnchor={Math.abs(px - C) < 5 ? 'middle' : px > C ? 'start' : 'end'}>{label(x.a)}</text>;
            })}
          </svg>
          <figcaption>
            <span><i style={{ background: color }} /> {name}</span>
            <span><i className="dy-key-avg" /> Average {one}</span>
          </figcaption>
        </figure>
        <div className="dy-tiles">
          {tiles.map(({ a, i }) => {
            const weight = a === 'Weight';
            const f = fv(b, i);
            const shown = weight ? `${140 + f + b.weightPlus} lb` : shownInSlot(slot, b, i);
            const avgShown = weight ? `${Math.round(140 + avg[i] + b.weightPlus)} lb` : shownFineInSlot(slot, b.group, a, Math.round(avg[i]));
            return (
              <div key={a} className="dy-tile">
                <div className="dy-tile-top"><span>{label(a)}</span><strong>{weight ? <>{parseInt(`${shown}`, 10)}<small> lb</small></> : shown}</strong></div>
                <div className="dy-pips" role="img" aria-label={`${shown}; average ${one} ${avgShown}`}>
                  {Array.from({ length: 15 }, (_, k) => {
                    // 15 pips of 16 fine points each; the one he's part of the way through is partly filled.
                    const part = Math.max(0, Math.min(1, (Math.min(240, f) - 16 * k) / 16));
                    return <span key={k} style={part >= 1 ? { background: color } : part > 0 ? { background: `linear-gradient(90deg, ${color} ${Math.round(part * 100)}%, transparent ${Math.round(part * 100)}%)` } : undefined} />;
                  })}
                  <i style={{ left: `calc(${(Math.min(240, avg[i]) / 240) * 100}% - 1px)` }} title={`Average ${one}`} />
                </div>
                <div className="dy-tile-note">
                  {flat[i] ? `The same for all ${n} ${who}` : weight ? `Heavier than ${Math.round((heavier[i] / Math.max(1, n - self)) * 100)}% of ${who}` : tied[i] > 0 ? <><strong>Tied for {ordinal(rank[i])}</strong> of {n} {who}, with {tied[i]} {tied[i] === 1 ? 'other' : 'others'}</> : <><strong>{ordinal(rank[i])}</strong> of {n} {who}</>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---- leaders

// ---- history

export function History() {
  const { d } = useDyn();
  const champs = useMemo(() => champions(d), [d]);
  const hasAwards = useMemo(() => d.seasons.some((s) => seasonAwards(d, s)), [d]);
  return (
    <section>
      <PageHead title="History">Every season of this dynasty since {d.startYear}.</PageHead>
      <div className="dy-row"><Button variant="quiet" href={href('trophies')}>Your trophy room</Button><Button variant="quiet" href={href('records')}>Records book</Button>{hasAwards && <Button variant="quiet" href={href('awards')}>Season awards</Button>}</div>
      <div className="dy-team-cols">
        <div>
          <SubHead>National champions</SubHead>
          {champs.length ? (
            <Table figures>
              <tbody>
                {champs.slice().reverse().map((c) => (
                  <tr key={c.year}><td className="ui-left">{c.year}</td><td className="ui-left"><TeamLink team={c.team} rank={false} full /></td><td>{recordText(c.record)}</td></tr>
                ))}
              </tbody>
            </Table>
          ) : <p className="dy-dim">No champion yet. The national championship game crowns the first one.</p>}
          {d.userTeams.map((t) => (
            <div key={t}>
              <SubHead>{d.teams[t].school} by season</SubHead>
              <Table figures>
                <tbody>
                  {teamHistory(d, t).map((h) => (
                    <tr key={h.year}>
                      <td className="ui-left">{h.year}</td>
                      <td className={h.imported ? undefined : 'ui-text'}>{h.away ? 'Not in FBS' : h.imported && h.record ? recordText(h.record) : 'No save yet'}</td>
                      <td>{h.imported && h.rank <= 25 ? `#${h.rank}` : ''}</td>
                      <td className="ui-text">{h.champion ? 'National champions' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The last completed season: the one the offseason follows, else the current one once it's over. */
function lastDoneYear(d: Dynasty): number {
  const s = d.seasons[d.seasons.length - 1];
  if (d.offseason) return d.offseason.year;
  return seasonDone(d) ? s.year : s.year - 1;
}

/** Letters at his school ("2L"), "TR (Louisville)" or "HS", with an explanation on tap or hover. */
function Experience({ p }: { p: DPlayer }) {
  const { d } = useDyn();
  const [open, setOpen] = useState(false);
  if (p.team === null) return null;
  const x = experienceOf(p, lastDoneYear(d), d.startYear);
  const school = d.teams[p.team].school;
  const help = `Experience at ${school}: letters earned, one per season played there (2L = two seasons). TR: transferred in, no season there yet. HS: first season out of high school.`;
  const text = x.label === 'TR' && x.from !== null ? `TR (${d.teams[x.from].school})` : x.label;
  return (
    <span className="dy-exp">
      <button type="button" className="dy-exp-btn" title={help} aria-expanded={open} onClick={() => setOpen(!open)}>{text}</button>
      {open && <span className="dy-exp-help" role="note">{help}</span>}
    </span>
  );
}
