// Small pieces the Dynasty pages share: the data they read, team marks and story art.
import { AWAY_BASE, idIn, teamOf } from '../../core/dynasty/programIds';
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { drawHeadshot, HEAD_SIZE, lookOf } from '../../core/dynasty/headshot';
import { SpriteCanvas } from '../../components';
import { toLevels, LEVELS } from '../../core/colors';
import type { Dynasty, DPlayer } from '../../core/dynasty/model';
import { SCHOOL_COLORS } from '../../core/dynasty/schoolColors';
import { ceilings, type Ceiling } from '../../core/dynasty/ceiling';
import type { SeasonView } from '../../core/dynasty/derive';
import { outsideArtOf } from '../../core/dynasty/art';
import { outsideName } from '../../core/dynasty/outside';
import type { TeamArt } from '../../core/dynasty/storage';
import type { Picture } from '../../core/render';
import { recText } from '../../core/dynasty/derive';

export interface DynCtx {
  d: Dynasty;
  v: SeasonView;
  art: TeamArt[] | null;
  /** Pages of a past season: the team numbers they pass are that season's slots, shown as the teams that held them
   *  then (AsOfSeason; programs.ts). */
  asOf?: import('../../core/dynasty/model').DSeason;
  /** Art of the teams out of the game, by team id (programs.ts; H-080). */
  awayArt?: Record<number, TeamArt> | null;
  /** Hash path on /dynasty, e.g. "team/12". */
  go: (path: string) => void;
  /** Saves a changed dynasty (the lineup editor). */
  commit: (next: Dynasty) => Promise<void>;
  /** The dark theme is on (team colors for charts are picked to show on it). */
  dark: boolean;
  /** Downloads the season's ROM (needs the user's ROM, kept in the browser). */
  downloadRom: (year: number) => void;
  /** The user team picked in the masthead's team menu (with several teams), for pages that show one of them. */
  focus?: number;
  /** Downloads the dynasty file (a backup) and remembers when. */
  backup?: () => void;
  /** A shared snapshot (/dynasty/s/<id>): read-only, no saves, no ROM. */
  readOnly?: boolean;
  /** The user's ROM (kept in the browser, else he picks it); null when he doesn't. */
  getRom?: () => Promise<Uint8Array | null>;
  /** Saves new team art (a team replaced or brought back, programs.ts): the slots' art and the away teams'. */
  setTeamArt?: (art: TeamArt[], away: Record<number, TeamArt>) => Promise<void>;
  /** A newer Elevated version that can be taken now, for the What's next card (Upgrade.tsx). */
  upgradeLine?: string | null;
}

/** The user team a page starts on: the one picked in the masthead's menu, else the first. */
export const firstTeam = (d: Dynasty, focus?: number) => (focus !== undefined && d.userTeams.includes(focus) ? focus : d.userTeams[0]);
export const Ctx = createContext<DynCtx | null>(null);
export const useDyn = () => useContext(Ctx)!;

/** Shows its children as of a past season: team numbers in them are that season's slots (programs.ts, H-080). */
export function AsOfSeason({ season, children }: { season: import('../../core/dynasty/model').DSeason; children: ReactNode }) {
  const c = useDyn();
  const value = useMemo(() => (season.slotTeam ? { ...c, asOf: season } : c), [c, season]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
/** A team number on a page: the team id it stands for (that season's slot under AsOfSeason). */
const idOf = (c: DynCtx, team: number) => (c.asOf && team < AWAY_BASE ? idIn(c.asOf, team) : team);
/** A team number's school name as text, for the season shown (AsOfSeason). */
export function useSchoolOf() {
  const c = useDyn();
  return (team: number) => teamOf(c.d, idOf(c, team)).school;
}
/** The pages that show one season's games (the latest season's slots): in the offseason after a team is replaced they
 *  still show the team that played it. */
export const SEASON_PAGES = ['scores', 'standings', 'rankings', 'stats'];

export const href = (path: string) => `#${path}`;

/** The app's mark of an impact player (impact.ts): a gold dot, like the game's on Team Rosters (user, 2026-11-18: a star
 * was tried and dropped, since the Pos menus already mark Active Roster spots with ★). */
export function ImpactDot() {
  return <span className="dy-impact" role="img" aria-label="Impact player" title="Impact player" />;
}

/**
 * An editor or action on a page a snapshot's visitor can open (user, 2026-11-17: "leave it but disable it with a
 * hint that it's not available in read-only shared snapshots"): in a snapshot its controls are disabled (a
 * disabled fieldset) and a line says why; elsewhere it's just its children.
 */
export function Locked({ children }: { children: ReactNode }) {
  const c = useContext(Ctx);
  if (!c?.readOnly) return <>{children}</>;
  return (
    <div className="dy-locked">
      <fieldset disabled className="dy-locked-set">{children}</fieldset>
      <p className="dy-small dy-dim">Not available in a read-only snapshot. <a href="/dynasty">Start your own dynasty</a>.</p>
    </div>
  );
}

const css = (c: number) => `#${toLevels(c).map((x) => LEVELS[x].toString(16).padStart(2, '0')).join('')}`;
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};
const rgbOf = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const near = (a: string, b: string) => { const x = rgbOf(a), y = rgbOf(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90; };
/** Colors are CSS hex strings. */
export const teamCss = (c: string) => c;
/** Black or white, whichever reads on the color. */
export const onColor = (c: string) => (lum(c) > 150 ? '#000' : '#fff');
/** The school's primary color: its official one, or the ROM's team color (the jersey when that is near black or white). */
export function mainColor(d: Dynasty, t: number): string {
  const x = teamOf(d, t);
  const official = SCHOOL_COLORS[x.school];
  if (official) return official[0];
  const [team, , jersey] = x.colors;
  const l = lum(css(team));
  return css(l < 24 || l > 235 ? jersey : team);
}
/** A school color that shows on the page (for marks, meters and charts): primary, else secondary, else gray. */
export function inkColor(d: Dynasty, t: number, dark = false): string {
  const shows = (c: string) => (dark ? lum(c) >= 90 : lum(c) <= 150);
  const main = mainColor(d, t);
  if (shows(main)) return main;
  const second = SCHOOL_COLORS[d.teams[t].school]?.[1];
  return second && shows(second) ? second : 'var(--text-muted)';
}

export const playerOf = (d: Dynasty, id: number | null): DPlayer | undefined => (id ? d.players[id - 1] : undefined);

export const recordText = recText;
export const rankText = (v: SeasonView, t: number) => (v.save && v.rank[t] <= 25 ? `${v.rank[t]}` : '');

const scaleFor = (pic: Picture, height: number) => Math.max(1, Math.floor(height / pic.height)) || 1;

/** The team's logo from the ROM at an integer scale (or a color chip with initials without art). */
export function TeamMark({ team: slot, size = 24, kind = 'logo', exact = false }: { team: number; size?: number; kind?: 'logo' | 'helmet'; exact?: boolean }) {
  const ctx = useDyn();
  const { d, art, awayArt } = ctx;
  const team = idOf(ctx, slot);
  const pic = (team >= AWAY_BASE ? awayArt?.[team] : art?.[team])?.[kind] ?? null;
  const t = teamOf(d, team);
  if (pic) {
    // Whole-number scales keep the pixels even; `exact` fills the size anyway.
    const scale = size >= pic.height && !exact ? scaleFor(pic, size) : size / pic.height;
    return (
      <span className="dy-mark" style={{ height: size, minWidth: size }}>
        <SpriteCanvas pic={pic} scale={scale} label={`${t.school} ${kind}`} />
      </span>
    );
  }
  const c = mainColor(d, team);
  return (
    <span className="dy-chip" style={{ width: size, height: size, background: teamCss(c), color: onColor(c), fontSize: size * 0.42 }} aria-hidden>
      {t.school.replace(/[^A-Z]/g, '').slice(0, 3) || t.school.slice(0, 2)}
    </span>
  );
}

/**
 * An opponent outside the game's teams (outside.ts: an FCS / I-AA school of the first season's Real schedule): the
 * ROM's generic logo for them, when the dynasty's art has it, and the name. No link: it has no page.
 */
export function OutsideTeam({ team, size = 20 }: { team: number; size?: number }) {
  const { d, art } = useDyn();
  const pic = outsideArtOf(art, d.teams.length)?.logo ?? null;
  const name = outsideName(d, team);
  return (
    <span className="dy-team dy-team-outside">
      {pic && (
        <span className="dy-mark" style={{ height: size, minWidth: size }}>
          <SpriteCanvas pic={pic} scale={size >= pic.height ? scaleFor(pic, size) : size / pic.height} label="" />
        </span>
      )}
      <span>{name}</span>
    </span>
  );
}

/** A team name that links to its page, with its logo and rank. */
export function TeamLink({ team: slot, mark = true, rank = true, full = false, size = 20, rankAt, rankNow = false }: {
  team: number; mark?: boolean; rank?: boolean; full?: boolean; size?: number;
  /** A rank to show in place of today's (Scores: the rank going into the game); 0 or over 25 shows none. */
  rankAt?: number;
  /** rankAt is today's rank standing in for one no save has (Scores; user, 2026-11-26): drawn in another color. */
  rankNow?: boolean;
}) {
  const ctx = useDyn();
  const { d, v } = ctx;
  const team = idOf(ctx, slot);
  // A team out of the game (programs.ts) has no page and no rank this season.
  if (team >= AWAY_BASE) {
    const x = teamOf(d, team);
    return <span className="dy-team">{mark && <TeamMark team={slot} size={size} />}<span>{full ? `${x.school} ${x.nickname}` : x.school}</span></span>;
  }
  const r = !rank ? '' : rankAt !== undefined ? (rankAt >= 1 && rankAt <= 25 ? String(rankAt) : '') : rankText(v, team);
  return (
    <a className="dy-team" href={href(`team/${team}`)}>
      {mark && <TeamMark team={slot} size={size} />}
      {r && <span className={rankNow ? 'dy-rank dy-rank-now' : 'dy-rank'} title={rankNow ? 'Current rank: no save from that week has the ranks' : undefined}>{r}</span>}
      <span>{full ? `${d.teams[team].school} ${d.teams[team].nickname}` : d.teams[team].school}</span>
    </a>
  );
}

/** A school's name with its Top 25 rank in front (user, 2026-11-27: "show the top 25 ranking before the team name …
 * basically everywhere"), for names inside a line of text, link or not: "#10 Ohio State" (user, 2026-11-28: "#11", not "No. 11"; TeamLink's small number
 * would read as part of a player's name or a jersey number next to it). */
export function Ranked({ team: slot }: { team: number }) {
  const ctx = useDyn();
  const { d, v } = ctx;
  const team = idOf(ctx, slot);
  if (team >= AWAY_BASE) return <>{teamOf(d, team).school}</>;
  const r = rankText(v, team);
  return <>{r ? `#${r} ` : ''}{d.teams[team].school}</>;
}

/** Story art: the first team's logo on its color, split with the second team's color for a game. */
export function StoryArt({ teams, big = false }: { teams: number[]; big?: boolean }) {
  const { d } = useDyn();
  if (!teams.length) return null;
  const c1 = mainColor(d, teams[0]);
  let c2 = teams[1] !== undefined ? mainColor(d, teams[1]) : null;
  // Two similar colors (Louisiana and USC reds) don't show a split: the second team's other color does.
  if (c2 !== null && near(c1, c2)) {
    const alt = SCHOOL_COLORS[d.teams[teams[1]].school]?.[1];
    if (alt && !near(c1, alt)) c2 = alt;
  }
  const bg = c2 === null || teams.length > 2
    ? teamCss(c1)
    : `linear-gradient(112deg, ${teamCss(c1)} 0 62%, ${teamCss(c2)} 62% 100%)`;
  const h = big ? 168 : 84;
  return (
    <div className={`dy-art${big ? ' dy-art-big' : ''}`} style={{ background: bg }} aria-hidden>
      {teams.length > 2 ? (
        <div className="dy-art-row">
          {teams.slice(0, 4).map((t) => <TeamMark key={t} team={t} size={h / 2} />)}
        </div>
      ) : (
        <>
          <div className="dy-art-main"><TeamMark team={teams[0]} size={h} /></div>
          {teams[1] !== undefined && <div className="dy-art-side"><TeamMark team={teams[1]} size={big ? h * 0.58 : h / 2} kind="helmet" /></div>}
        </>
      )}
    </div>
  );
}

export { Empty } from '../../ui';

export const heightText = (inches: number) => (inches ? `${Math.floor(inches / 12)}'${inches % 12}"` : '');

/** "Town, State" (CFB 27 writes "Non-US" as the state of players from abroad: just the town then). */
export const hometownText = (p: { hometown: string; state: string }) =>
  [p.hometown, p.state && p.state !== 'Non-US' ? p.state : ''].filter(Boolean).join(', ');

/** A player's 16-bit headshot (headshot.ts) in his team's colors, drawn crisp at any size. */
export function Headshot({ p, size = 120, plain = false }: { p: DPlayer; size?: number; /** A gray jersey whatever his team (prospects; user, 2026-11-13). */ plain?: boolean }) {
  const { d } = useDyn();
  const ref = useRef<HTMLCanvasElement>(null);
  const own = !plain && p.team !== null;
  const jersey = own ? mainColor(d, p.team!) : '#6b6e75';
  const trim = (own && SCHOOL_COLORS[d.teams[p.team!].school]?.[1]) || '#ffffff';
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.putImageData(new ImageData(drawHeadshot(lookOf(p), jersey, trim), HEAD_SIZE, HEAD_SIZE), 0, 0);
  }, [p, jersey, trim]);
  return <canvas ref={ref} className="dy-headshot" width={HEAD_SIZE} height={HEAD_SIZE} style={{ width: size, height: size }} role="img" aria-label={`${p.first} ${p.last}`} />;
}

/**
 * The accent for text on a team's color (the player page's jersey number, as LSU's roster shows it in gold on
 * purple; user, 2026-11-12): the school's second color when it stands out from the first, else plain text.
 */
export function accentOn(d: Dynasty, t: number): string {
  const main = mainColor(d, t);
  const second = SCHOOL_COLORS[d.teams[t].school]?.[1];
  if (second && !near(second, main) && Math.abs(lum(second) - lum(main)) > 70) return second;
  return onColor(main);
}

/** High or low ceiling (ceiling.ts), once a player has trained in the dynasty. */
export function CeilingTag({ c }: { c: Ceiling | null }) {
  if (!c) return null;
  return c === 'high'
    ? <span className="dy-surprise dy-gem" title="His room to grow is among the most of his position and class">▲ High ceiling</span>
    : <span className="dy-surprise dy-bust" title="His room to grow is among the least of his position and class">▼ Low ceiling</span>;
}
const ceilingMemo = new WeakMap<Dynasty, Map<number, Ceiling>>();
export const ceilingsOf = (d: Dynasty) => { let m = ceilingMemo.get(d); if (!m) { m = ceilings(d); ceilingMemo.set(d, m); } return m; };

