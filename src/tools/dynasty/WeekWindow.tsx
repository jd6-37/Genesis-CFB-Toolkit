// Recruiting → Advance to week N (user, 2026-11-29: "make progressing weeks of recruiting a bigger deal"): a window
// that asks first (it can't be undone; unspent points), shows the week being recruited, then the week's news: the
// prospects who committed to you, one at a time with the best first, sitting behind a table in your cap with the
// caps of his next two schools in front of him; then your board's prospects who went elsewhere and any flips away
// from you; else "No new commits".

import { starShort, usesTiers } from '../../core/dynasty/recruitTier';
import { TierIcon } from './RecruitTier';
import { recruitPos } from '../../core/dynasty/offseason';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Modal } from '../../ui';
import type { Dynasty } from '../../core/dynasty/model';
import { isTransfer, type Prospect, type RecruitingState } from '../../core/dynasty/recruiting';
import { drawHeadshot, HEAD_SIZE, lookOf } from '../../core/dynasty/headshot';
import { drawSeated, drawTableCap, frameOf, neckHalf, SEAT_H, SEAT_W, tableTopFor, TABLE_CAP_H, TABLE_CAP_W } from '../../core/dynasty/portrait';
import { SCHOOL_COLORS } from '../../core/dynasty/schoolColors';
import { SCHOOL_STATE, stateCode } from '../../core/dynasty/schoolStates';
import { commitQuote } from '../../core/dynasty/commitQuotes';
import { fcsLabel } from '../../core/dynasty/fcs';
import { playerName } from '../../core/dynasty/derive';
import { editionOf } from '../../core/dynasty/edition';
import { GROUP_COLUMNS } from '../../core/rosterLayouts';
import { GROUP_OF_ROLE, roleOfPos, shownAt } from '../../core/dynasty/ratings';
import { heightText, hometownText, mainColor, TeamMark, useDyn } from './ui';
import { estOvrOf, surpriseOf } from '../../core/dynasty/scouting';

/** What recruiting weeks (or signing day) did for your teams. */
export interface WeekNews {
  /** Committed to one of your teams, most stars first. */
  commits: { p: Prospect; team: number }[];
  /** Prospects on your boards who committed elsewhere, or flipped from you. */
  elsewhere: { p: Prospect; to: number; from: number; flipped: boolean }[];
}

const byStars = (a: Prospect, b: Prospect) => b.stars - a.stars || b.player.ovr - a.player.ovr;

/** The news from the recruiting state before and after one or more weeks. `boards`: each user team's board. */
export function weekNews(before: RecruitingState, after: RecruitingState, teams: number[], boards: Record<number, Set<number>>): WeekNews {
  const byId = new Map(after.prospects.map((p) => [p.id, p]));
  const mine = new Set(teams);
  // The last move of each prospect in these weeks (one who flipped twice counts where he ended up).
  const last = new Map<number, (typeof after.log)[number]>();
  for (const e of after.log) if (e.week >= before.week) last.set(e.prospect, e);
  const fresh = [...last.values()];
  const commits = fresh.filter((e) => mine.has(e.team) && byId.get(e.prospect)).map((e) => ({ p: byId.get(e.prospect)!, team: e.team }))
    .sort((a, b) => byStars(a.p, b.p));
  const elsewhere = fresh.flatMap((e) => teams.filter((t) => t !== e.team && (e.flipFrom === t || boards[t]?.has(e.prospect))).map((t) => ({ e, t })))
    .filter(({ e }) => byId.get(e.prospect)).map(({ e, t }) => ({ p: byId.get(e.prospect)!, to: e.team, from: t, flipped: e.flipFrom === t }))
    .sort((a, b) => Number(b.flipped) - Number(a.flipped) || byStars(a.p, b.p));
  return { commits, elsewhere };
}

/** Signing day's news: where each prospect still open went (`went`, from signingDay). */
export function signingNews(rs: RecruitingState, went: Map<number, number | null>, teams: number[], boards: Record<number, Set<number>>): WeekNews {
  const mine = new Set(teams);
  const open = rs.prospects.filter((p) => p.committed === null);
  const commits = open.filter((p) => mine.has(went.get(p.id) ?? -1)).map((p) => ({ p, team: went.get(p.id)! })).sort((a, b) => byStars(a.p, b.p));
  const elsewhere = open.flatMap((p) => teams.filter((t) => boards[t]?.has(p.id) && went.get(p.id) !== t && (went.get(p.id) ?? null) !== null).map((t) => ({ p, to: went.get(p.id)!, from: t, flipped: false })))
    .sort((a, b) => byStars(a.p, b.p));
  return { commits, elsewhere };
}

/** Gem or bust (scouting.ts): a green or red tag with how far his true OVR is from his estimates. */
export function SurpriseTag({ s }: { s: { kind: 'gem' | 'bust'; by: number } | null }) {
  if (!s) return null;
  return s.kind === 'gem'
    ? <span className="dy-surprise dy-gem" title={`His true OVR is ${s.by} higher than his estimates showed`}>▲ Gem +{s.by}</span>
    : <span className="dy-surprise dy-bust" title={`His true OVR is ${s.by} lower than his estimates showed`}>▼ Bust −{s.by}</span>;
}

/** His next two schools by interest, after the one he chose. */
const runnersUp = (p: Prospect, team: number) => Object.entries(p.interest).map(([t, v]) => [Number(t), v] as const)
  .filter(([t, v]) => t !== team && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => t);

const trimOf = (d: Dynasty, t: number) => SCHOOL_COLORS[d.teams[t].school]?.[1] ?? '#ffffff';
const fromLine = (d: Dynasty, p: Prospect) => (p.fcs ? fcsLabel(p.fcs) : p.from !== null ? d.teams[p.from].school : '');

export type WeekPhase = 'confirm' | 'working' | 'done';
/** What the window advances: one week, a simmed week, the rest of the weeks, or signing day. */
export type WeekKind = 'week' | 'sim' | 'simRest' | 'signing';

export function WeekWindow({ phase, kind, nextWeek, unspent, news, onConfirm, onClose }: {
  phase: WeekPhase; kind: WeekKind;
  /** The week it advances to (shown 1-based), or the weeks' end. */
  nextWeek: number;
  /** Recruiting points not on anyone this week (an advanced week only). */
  unspent: number;
  news: WeekNews | null; onConfirm: () => void; onClose: () => void;
}) {
  const { d } = useDyn();
  const root = typeof document !== 'undefined' ? document.querySelector('.dy[data-brand="dynasty"]') ?? document.body : null;
  if (!root) return null;
  const users = d.userTeams.length > 1 ? 'your teams' : d.teams[d.userTeams[0]]?.school ?? 'your team';
  const ask = {
    week: { title: `Advance to week ${nextWeek}?`, go: `Advance to week ${nextWeek}`, text: "Every school recruits this week's prospects. This can't be undone." },
    sim: { title: `Sim week ${nextWeek - 1}?`, go: `Sim week ${nextWeek - 1}`, text: `The computer recruits for ${users} this week, starting from your board: your points, pitches and offers stay, and it spends the points you have left. This can't be undone.` },
    simRest: { title: 'Sim the rest of recruiting?', go: 'Sim the rest', text: `The computer recruits for ${users} every week that's left, up to signing day, starting from your board: your points, pitches and offers stay, and it fills the board as prospects commit elsewhere. This can't be undone.` },
    signing: { title: 'Go to signing day?', go: 'Signing day', text: "Every prospect still open signs where he's wanted most, and recruiting is over. This can't be undone." },
  }[kind];
  const after = kind === 'signing' ? 'Signing day' : kind === 'simRest' ? 'Signing day is next' : `Week ${nextWeek}`;
  let body;
  if (phase === 'confirm') {
    body = (
      <Modal title={ask.title} onClose={onClose} actions={<><Button onClick={onConfirm}>{ask.go}</Button><Button variant="quiet" onClick={onClose}>Not yet</Button></>}>
        <p>{ask.text}</p>
        {kind === 'week' && unspent > 0 && <p className="dy-ww-warn"><strong>You have {unspent.toLocaleString('en-US')} points left.</strong> Points don't carry over: what you don't spend this week is lost.</p>}
      </Modal>
    );
  } else if (phase === 'working' || !news) {
    body = (
      <Modal title={kind === 'signing' ? 'Signing day' : kind === 'simRest' ? 'The rest of recruiting' : `Week ${nextWeek - 1} of recruiting`} actions={null}>
        <div className="dy-ww-working" role="status"><span className="dy-ww-ball" aria-hidden />{kind === 'signing' ? 'Prospects are signing…' : 'Schools are making their pitches…'}</div>
      </Modal>
    );
  } else {
    body = <WeekResults news={news} title={after} none={kind === 'signing' ? 'No one else signed with you on signing day.' : kind === 'simRest' ? 'No new commits in those weeks.' : 'No new commits this week.'} onClose={onClose} />;
  }
  return createPortal(body, root);
}

function WeekResults({ news, title, none, onClose }: { news: WeekNews; title: string; none: string; onClose: () => void }) {
  const { d } = useDyn();
  const [at, setAt] = useState(0);
  const [ratings, setRatings] = useState(false);
  const p = news.commits[at]?.p;
  const team = news.commits[at]?.team ?? d.userTeams[0];
  const n = news.commits.length;
  const schools = [...new Set(news.commits.map((c) => c.team))].map((t) => d.teams[t].school).join(' and ');
  const sub = n ? `${n === 1 ? 'A new commitment' : `${n} new commitments`} for ${schools}` : 'No new commitments to you';
  return (
    <Modal wide title={title} sub={sub} onClose={onClose} actions={<Button onClick={onClose}>Continue</Button>}>
      {p ? (
        <div className="dy-ww-commit">
          <div className="dy-ww-stage"><Quote p={p} team={team} /><CommitScene p={p} team={team} /></div>
          <div className="dy-ww-who">
            <p className="dy-ww-kicker">Commits to {d.teams[team].school}</p>
            <h3>{playerName(p.player)}</h3>
            <p className="dy-ww-line">{usesTiers(d) ? <TierIcon stars={p.stars} name /> : <span className="dy-ww-stars" aria-label={`${p.stars} stars`}>{'★'.repeat(p.stars)}</span>} {recruitPos(p.player.pos)}{isTransfer(p) ? `, ${p.player.cls} transfer` : p.jc ? `, ${p.player.cls} (JC)` : ''}</p>
            <p className="dy-ww-ovr"><span>OVR</span>{p.player.ovr}</p>
            {(() => { const s = surpriseOf(p); return s.kind ? <p><SurpriseTag s={{ kind: s.kind, by: Math.abs(p.player.ovr - estOvrOf(p)) }} /></p> : null; })()}
            <p className="dy-dim">{isTransfer(p) && fromLine(d, p) ? `From ${fromLine(d, p)}. ` : ''}{hometownText(p.player)}. {heightText(p.player.heightIn)}, {p.player.weight} lb</p>
            <Chose p={p} team={team} />
            <Button variant="quiet" onClick={() => setRatings((v) => !v)}>{ratings ? 'Hide his ratings' : 'See all his ratings'}</Button>
          </div>
          {ratings && <Ratings p={p} />}
          {n > 1 && (
            <div className="dy-row dy-ww-cycle">
              <Button variant="quiet" data-pad="prev" disabled={at === 0} onClick={() => { setAt(at - 1); setRatings(false); }} label="Previous commitment">◀</Button>
              <span>{at + 1} of {n}</span>
              <Button variant="quiet" data-pad="next" disabled={at === n - 1} onClick={() => { setAt(at + 1); setRatings(false); }} label="Next commitment">▶</Button>
            </div>
          )}
        </div>
      ) : !news.elsewhere.length && <p className="dy-ww-none">{none}</p>}
      {news.elsewhere.length > 0 && (
        <>
          <h3 className="dy-ww-h">From your board</h3>
          <ul className="dy-ww-list">
            {news.elsewhere.slice(0, 8).map(({ p: q, to, from, flipped }) => (
              <li key={`${q.id}-${from}`} className={flipped ? 'dy-ww-flip' : undefined}>
                <TeamMark team={to} size={28} />
                <span><strong>{`${starShort(d, q.stars)} ${recruitPos(q.player.pos)}`.trim()} {playerName(q.player)}</strong>{flipped ? ` flipped from ${d.userTeams.length > 1 ? d.teams[from].school : 'you'} to ${d.teams[to].school}` : ` ${d.userTeams.length > 1 ? `(${d.teams[from].school}'s board) ` : ''}committed to ${d.teams[to].school}`}</span>
              </li>
            ))}
          </ul>
          {news.elsewhere.length > 8 && <p className="dy-small dy-dim">And {news.elsewhere.length - 8} more from your board.</p>}
        </>
      )}
    </Modal>
  );
}

/** What he says (commitQuotes.ts): from his main interest, in his voice. */
function Quote({ p, team }: { p: Prospect; team: number }) {
  const { d } = useDyn();
  const t = d.teams[team];
  const role = roleOfPos(p.player.pos);
  const text = commitQuote({
    id: p.id, wants: p.wants, awareness: shownAt(p.player.ratings.Awareness ?? 0, 'Awareness', role),
    school: t.school, nick: t.nickname, city: t.city, state: p.player.state, pos: p.player.pos,
    homeState: !!stateCode(p.player.state) && stateCode(p.player.state) === SCHOOL_STATE[t.school], edition: editionOf(d).id,
  });
  return <blockquote className="dy-ww-quote">“{text}”</blockquote>;
}

function Chose({ p, team }: { p: Prospect; team: number }) {
  const { d } = useDyn();
  const others = runnersUp(p, team).map((t) => d.teams[t].school);
  if (!others.length) return null;
  return <p className="dy-small">He picked you over {others.join(' and ')}.</p>;
}

/**
 * The whole scene in one pixel grid, after a real signing-day photo (user, 2026-11-29): his headshot's head, neck and
 * collar in your cap over a seated body in a plain dark gray shirt (drawSeated), his arms down behind the table; a
 * table in a cloth of your color; the caps of his next two schools on it. The wall behind is the page (transparent).
 */
const SW = SEAT_W, SH = SEAT_H;
/** A plain dark gray shirt (user, 2026-11-29: "Don't put him in school jacket"), its crew collar a shade darker. */
const SHIRT = '#4a4d54', SHIRT_COLLAR = '#2e3035';
type RGB = number[];
const hexOf = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixC = (a: RGB, b: RGB, t: number) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
const shades = (c: RGB) => [mixC(c, [0, 0, 0], 0.45), mixC(c, [0, 0, 0], 0.24), c, mixC(c, [255, 255, 240], 0.18)];

function drawScene(head: Uint8ClampedArray, look: Parameters<typeof drawSeated>[0], body: { weight: number; heightIn: number }, main: string, caps: Uint8ClampedArray[]): Uint8ClampedArray<ArrayBuffer> {
  const TABLE_TOP = tableTopFor(body.heightIn);
  const H = HEAD_SIZE, px = new Uint8ClampedArray(new ArrayBuffer(SW * SH * 4));
  const set = (x: number, y: number, c: RGB) => { if (x < 0 || y < 0 || x >= SW || y >= SH) return; const i = (y * SW + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; };
  const layer = (l: Uint8ClampedArray) => { for (let i = 0; i < l.length; i += 4) if (l[i + 3]) { px[i] = l[i]; px[i + 1] = l[i + 1]; px[i + 2] = l[i + 2]; px[i + 3] = 255; } };
  const hp = (x: number, y: number): RGB => { const k = (y * H + x) * 4; return [head[k], head[k + 1], head[k + 2]]; };
  const isBg = (c: RGB) => c[0] === 0x55 && c[1] === 0x55 && c[2] === 0x55;
  const tone = (ramp: RGB[], v: number) => ramp[Math.max(0, Math.min(3, Math.round(v * 3)))];
  layer(drawSeated(look, SHIRT, TABLE_TOP, frameOf(body.weight)));
  // His head, neck and collar from the headshot (its shirt the same gray).
  const nw = neckHalf(look.build) + 2.5;
  for (let y = 0; y < 47; y++) for (let x = 0; x < H; x++) { const c = hp(x, y); if (!isBg(c) && (y < 40 || Math.abs(x + 0.5 - H / 2) <= nw)) set(x + SW / 2 - H / 2, y, c); }
  // The table in a cloth of the school's color: its top, then the front hanging down.
  const C = shades(mixC(hexOf(main), [0, 0, 0], 0.08));
  for (let y = TABLE_TOP; y < SH; y++) for (let x = 0; x < SW; x++) {
    const v = y === TABLE_TOP ? 1 : y < TABLE_TOP + 8 ? 0.72 : y === TABLE_TOP + 8 ? 0.2 : 0.5 + ((x + 3) % 16 < 2 ? -0.18 : 0);
    set(x, y, tone(C, v));
  }
  // The caps of his next two schools on the table at either end.
  caps.forEach((cap, n) => {
    const ox = n === 0 ? 1 : SW - TABLE_CAP_W - 1, oy = TABLE_TOP + 6 - TABLE_CAP_H;
    for (let y = 0; y < TABLE_CAP_H; y++) for (let x = 0; x < TABLE_CAP_W; x++) { const k = (y * TABLE_CAP_W + x) * 4; if (cap[k + 3]) set(ox + x, oy + y, [cap[k], cap[k + 1], cap[k + 2]]); }
  });
  return px;
}

/** The pixel scene: the recruit at the table in your cap; the caps of his next two schools in front of him. */
export function CommitScene({ p, team }: { p: Prospect; team: number }) {
  const { d } = useDyn();
  const ref = useRef<HTMLCanvasElement>(null);
  const main = mainColor(d, team);
  const trim = trimOf(d, team);
  const caps = runnersUp(p, team);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    const look = { ...lookOf(p.player), hat: 'cap' as const, hatColors: [main, trim] as [string, string], capPlain: true, headwear: 'none' as const };
    const head = drawHeadshot(look, SHIRT, SHIRT_COLLAR);
    c.putImageData(new ImageData(drawScene(head, look, p.player, main, caps.map((t) => drawTableCap(mainColor(d, t), trimOf(d, t), look.build ?? 'medium'))), SW, SH), 0, 0);
  }, [p, main, trim, caps.join(), d]);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className="dy-ww-scene" >
      <div className="dy-ww-backdrop" aria-hidden>{Array.from({ length: 6 }, (_, i) => <span key={i}><TeamMark team={team} size={44} /></span>)}</div>
      <canvas ref={ref} width={SW} height={SH} role="img" aria-label={`${p.player.first} ${p.player.last} at a table in a ${d.teams[team].school} cap`} />
      <span className="dy-ww-logo" style={{ left: pct(SW / 2, SW), top: pct(8.5, SH) }}><TeamMark team={team} size={21} exact /></span>
      {caps.map((t, n) => (
        <span key={t} className="dy-ww-logo" title={d.teams[t].school} style={{ left: pct(n === 0 ? 1 + TABLE_CAP_W / 2 : SW - 1 - TABLE_CAP_W / 2, SW), top: pct(tableTopFor(p.player.heightIn) + 6 - TABLE_CAP_H + 8.5, SH) }}><TeamMark team={t} size={21} exact /></span>
      ))}
    </div>
  );
}

/** All his ratings (once he commits you know everything about him). */
function Ratings({ p }: { p: Prospect }) {
  const role = roleOfPos(p.player.pos);
  const attrs = useMemo(() => GROUP_COLUMNS[GROUP_OF_ROLE[role] ?? 'QB'].filter((a) => a !== 'Weight'), [role]);
  return (
    <dl className="dy-ww-ratings">
      {attrs.map((a) => <div key={a}><dt>{a}</dt><dd>{shownAt(p.player.ratings[a] ?? 0, a, role)}</dd></div>)}
    </dl>
  );
}
