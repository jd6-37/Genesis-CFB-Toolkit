// Trophies (user, 2026-11-27; mockups approved: "Looks good … Build it"): the award watches (Stats → Award watch),
// the user's trophy room, a team's rivalry trophies (Team → Rivalries) and Manage → Trophy art, where the user's own
// pictures replace the app's pixel art.
import { editionOf } from '../../core/dynasty/edition';
import { BOWL_TROPHIES, bowlArt, CFP_TITLE_ART } from '../../core/dynasty/bracket';
import { useMemo, useRef, useState } from 'react';
import { Button, Modal, PageHead, SubHead, Table, Tag } from '../../ui';
import { COACH_AWARDS, HEISMAN, POSITION_AWARDS, awardWatch, awardsIn, candidates, coachWatch, type Candidate } from '../../core/dynasty/awards';
import { heismanWatch } from '../../core/dynasty/outlook';
import { kickoffRanks } from '../../core/dynasty/kickoffRanks';
import { playerTag, recText } from '../../core/dynasty/derive';
import { TROPHIES, isSide, realSeries, trophiesOf, type RivalryTrophy } from '../../core/dynasty/trophies';
import { trophyRoom, type TrophyItem } from '../../core/dynasty/trophyRoom';
import { meetings } from '../../core/dynasty/series';
import type { Dynasty } from '../../core/dynasty/model';
import { Empty, TeamLink, TeamMark, href, playerOf, useDyn, Ranked } from './ui';

/** A trophy's picture: the user's, else the app's pixel art (32×40, scaled by whole steps so it stays sharp). */
export function Trophy({ art, size = 2, label = '' }: { art: string; size?: number; label?: string }) {
  const { d } = useDyn();
  const own = d.trophyArt?.[art];
  return <img className="dy-trophy" src={own ?? `/media/trophies/${art}.png`} width={32 * size} height={40 * size} alt={label} />;
}

// ---- Stats → Award watch

/** Each award's top five so far; your players highlighted. Once the awards are handed out, the final top fives. */
export function AwardWatch() {
  const { d, v } = useDyn();
  const all = useMemo(() => candidates(v), [v]);
  const pre = useMemo(() => kickoffRanks(d, v.season)[0] ?? null, [d, v]);
  const byP = new Map(all.map((c) => [c.player, c]));
  const heis = heismanWatch(v, 5).map((h) => byP.get(h.player)).filter((c): c is Candidate => !!c);
  const year = v.season.year;
  // Once the awards are handed out (after the conference championships), their final top fives, so playoff and bowl
  // games don't reshuffle a race that's over.
  const fin = v.season.awards?.watch ? v.season.awards : null;
  // Once handed out, the watch turns into the results: the winner first and marked, the Heisman by the vote
  // (user, 2026-11-28).
  const winFirst = (list: Candidate[], w: number | undefined): Candidate[] => {
    if (w === undefined) return list;
    const win = list.find((x) => x.player === w) ?? (fin?.position.find((p) => p.winner?.player === w)?.winner ?? undefined);
    return win ? [win, ...list.filter((x) => x.player !== w)].slice(0, 5) : list;
  };
  const votes = fin?.votes?.slice(0, 5);
  const points = new Map(votes?.map((x) => [x.player, x]) ?? []);
  const heisList: Candidate[] = votes
    ? votes.map((x) => ({ ...(byP.get(x.player) ?? fin!.watch!.heisman?.find((c) => c.player === x.player) ?? ({ player: x.player, team: x.team } as Candidate)), line: x.line }))
    : fin?.watch?.heisman ?? heis;
  const cards: { key: string; name: string; what: string; art: string; list: Candidate[]; win?: number }[] = [
    ...(HEISMAN.since <= year ? [{ ...HEISMAN, list: heisList, win: fin ? (votes?.[0]?.player ?? fin.heisman[0]?.player) : undefined }] : []),
    ...awardsIn(year).map((a) => {
      const w = fin?.position.find((p) => p.key === a.key)?.winner?.player;
      return { key: a.key, name: a.name, what: a.what, art: a.art, list: winFirst(fin?.watch?.[a.key] ?? awardWatch(v, a, all, 5), w), win: w };
    }),
  ];
  const mine = (t: number) => d.userTeams.includes(t);
  const cls = (team: number, win: boolean) => [mine(team) ? 'dy-watch-mine' : '', win ? 'dy-watch-win' : ''].filter(Boolean).join(' ') || undefined;
  return (
    <>
      <p className="dy-small dy-dim">{fin
        ? <>The {year} awards were handed out after the conference championships. The winners are marked, then the rest of each final top five; the Heisman by the voters' points. <a href={href(`awards/${year}`)}>The {year} awards</a></>
        : "The players in the running for each award, from the stats so far and the players' OVR. The winners are named after the conference championships."}</p>
      <div className="dy-watch">
        {cards.map((c) => (
          <article key={c.key} className="dy-watch-card">
            <header><Trophy art={c.art} size={2} /><div><h3>{c.name}</h3><p className="dy-small dy-dim">{c.what}</p></div></header>
            {c.list.length ? (
              <ol className="dy-watch-list">
                {c.list.map((x, i) => {
                  const p = playerOf(d, x.player);
                  const win = c.win === x.player;
                  const vote = c.key === HEISMAN.key ? points.get(x.player) : undefined;
                  return (
                    <li key={x.player} className={cls(x.team, win)}>
                      <span className="dy-watch-n">{i + 1}</span><TeamMark team={x.team} size={20} />
                      <span>{p ? <a href={href(`player/${p.id}`)}>{playerTag(p)}</a> : 'Unknown player'} <span className="dy-small dy-dim"><Ranked team={x.team} /></span>{win && <> <Tag tone="accent">Winner</Tag></>}<span className="dy-small dy-dim dy-watch-line">{x.line}</span></span>
                      {vote && <span className="dy-watch-pts"><strong>{vote.points.toLocaleString('en-US')}</strong><span className="dy-small dy-dim">{vote.first.toLocaleString('en-US')} first</span></span>}
                    </li>
                  );
                })}
              </ol>
            ) : <p className="dy-small dy-dim">Nobody yet: the watch starts with the first stats.</p>}
          </article>
        ))}
        {COACH_AWARDS.filter((a) => a.since <= year).map((a) => {
          const winTeam = fin?.coach.find((k) => k.key === a.key)?.team;
          const list0 = fin?.coachWatch?.[a.key] ?? coachWatch(v, a.key, pre, 5);
          const list = winTeam === undefined ? list0 : [...list0.filter((x) => x.team === winTeam), ...list0.filter((x) => x.team !== winTeam)];
          return (
            <article key={a.key} className="dy-watch-card">
              <header><Trophy art={a.art} size={2} /><div><h3>{a.name}</h3><p className="dy-small dy-dim">{a.what}: {a.how}</p></div></header>
              <ol className="dy-watch-list">
                {list.map((x, i) => {
                  const c = x.coach !== null ? d.coaches?.find((k) => k.id === x.coach) : undefined;
                  const win = winTeam === x.team;
                  return (
                    <li key={x.team} className={cls(x.team, win)}>
                      <span className="dy-watch-n">{i + 1}</span><TeamMark team={x.team} size={20} />
                      <span>{c ? <a href={href(`coach/${c.id}`)}>{c.name}</a> : 'Head coach'} <span className="dy-small dy-dim"><Ranked team={x.team} /></span>{win && <> <Tag tone="accent">Winner</Tag></>}<span className="dy-small dy-dim dy-watch-line">{x.line}</span></span>
                    </li>
                  );
                })}
              </ol>
            </article>
          );
        })}
      </div>
    </>
  );
}

// ---- the trophy room

const SHELVES: { kind: TrophyItem['kind'][]; title: string }[] = [
  { kind: ['national', 'conference'], title: 'Titles' },
  { kind: ['postseason'], title: 'Bowls and the playoff' },
  { kind: ['rivalry'], title: 'Rivalry trophies' },
  { kind: ['player'], title: "Your players' awards" },
  { kind: ['coach'], title: 'Coach awards' },
];

export function TrophyRoomPage() {
  const { d } = useDyn();
  const room = useMemo(() => trophyRoom(d), [d]);
  const bowls = editionOf(d).postseason === 'bowls';
  const count = (k: TrophyItem['kind']) => room.items.filter((i) => i.kind === k).length;
  if (!room.stints.length) return <Empty><p>Your trophy room fills up with what your teams win. Pick your teams in Manage.</p></Empty>;
  const totals: [number, string, string][] = [
    [count('national'), 'national title', 'national titles'], [count('conference'), 'conference title', 'conference titles'],
    [count('postseason'), bowls ? 'bowl win' : 'bowl or playoff win', bowls ? 'bowl wins' : 'bowl and playoff wins'], [count('rivalry'), 'rivalry trophy', 'rivalry trophies'],
    [count('player'), 'player award', 'player awards'], [count('coach'), 'coach award', 'coach awards'],
  ];
  return (
    <section>
      <PageHead title="Your trophy room">Everything your teams won while you ran them, and your coaches' awards, across the whole dynasty. Teams you no longer control stay here.</PageHead>
      <div className="dy-room-totals">{totals.map(([n, one, many]) => <p key={many}><strong>{n}</strong> {n === 1 ? one : many}</p>)}</div>
      <SubHead>Your teams</SubHead>
      <div className="dy-room-stints">
        {room.stints.map((s) => (
          <div key={`${s.team}-${s.from}`} className="dy-room-stint">
            <TeamMark team={s.team} size={32} />
            <div>
              <p className="dy-room-stint-name"><TeamLink team={s.team} rank={false} mark={false} /> <span className="dy-dim">{s.from === s.to ? s.from : `${s.from}-${s.to}`}</span></p>
              <p className="dy-small">{recText(s)}{s.national ? `, ${s.national} national title${s.national > 1 ? 's' : ''}` : ''}{s.conference ? `, ${s.conference} conference title${s.conference > 1 ? 's' : ''}` : ''}</p>
            </div>
          </div>
        ))}
      </div>
      {SHELVES.map((sh0) => {
        // A bowls edition (1994) has no playoff.
        const sh = bowls && sh0.title === 'Bowls and the playoff' ? { ...sh0, title: 'Bowls' } : sh0;
        const xs = room.items.filter((i) => sh.kind.includes(i.kind)).slice().sort((a, b) => sh.kind.indexOf(a.kind) - sh.kind.indexOf(b.kind) || a.year - b.year);
        if (!xs.length) return null;
        return (
          <div key={sh.title}>
            <SubHead>{sh.title}</SubHead>
            <ul className="dy-room-shelf">
              {xs.map((it, i) => {
                const p = it.player ? playerOf(d, it.player) : undefined;
                const coach = it.coach != null ? d.coaches?.find((c) => c.id === it.coach) : undefined;
                const note = p ? playerTag(p) : coach ? `${coach.name}, ${it.note}` : it.note;
                return (
                  <li key={`${it.kind}-${it.year}-${it.title}-${i}`}>
                    <Trophy art={it.art} size={3} label={it.title} />
                    <p className="dy-room-cap"><strong>{it.year}</strong> {it.title}</p>
                    <p className="dy-room-cap dy-dim"><TeamMark team={it.team} size={14} /> {p ? <a href={href(`player/${p.id}`)}>{note}</a> : note}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <p className="dy-small dy-dim">The trophies are the app's pixel art. To use your own pictures: Manage, Trophy art.</p>
    </section>
  );
}

// ---- Team → Rivalries

/** A trophy game in this dynasty: every meeting (the series), and the meetings played for the trophy (since `since`). */
function dynastyHistory(d: Dynasty, t: RivalryTrophy) {
  const ia = d.teams.findIndex((x) => isSide(x.school, t.a)), ib = d.teams.findIndex((x) => isSide(x.school, t.b));
  if (ia < 0 || ib < 0) return null;
  const last = d.seasons[d.seasons.length - 1];
  const all = meetings(d, ia, ib, { year: last.year, week: 99 });
  const forIt = all.filter((m) => t.since === null || m.year >= t.since);
  const w = (x: number) => all.filter((m) => m.winner === x).length;
  const ties = all.filter((m) => m.winner === null).length;
  return { ia, ib, all, forIt, wa: w(ia), wb: w(ib), ties };
}

export function TeamRivalries({ team }: { team: number }) {
  const { d } = useDyn();
  const school = d.teams[team].school;
  const list = trophiesOf(school).filter((t) => d.teams.some((x) => isSide(x.school, isSide(school, t.a) ? t.b : t.a)));
  if (!list.length) return <p className="dy-dim">{school} plays for no rivalry trophy the app knows.</p>;
  return (
    <div className="dy-rivals">
      {list.map((t) => {
        const h = dynastyHistory(d, t);
        if (!h) return null;
        const oi = team === h.ia ? h.ib : h.ia;
        const opp = d.teams[oi].school;
        const r = realSeries(t, d.startYear);
        const mineW = team === h.ia ? h.wa : h.wb, theirW = team === h.ia ? h.wb : h.wa;
        const won = [...h.forIt].reverse().find((m) => m.winner !== null); // a tie leaves the trophy where it was
        const holder = won ? d.teams[won.winner!].school : r ? r.series.holder : null;
        const rec = (a: number, b: number, ties: number) => (a === b ? `Tied ${a}-${b}` : `${a > b ? school : opp} leads ${Math.max(a, b)}-${Math.min(a, b)}`) + (ties ? `-${ties}` : '');
        const dynRec = h.all.length ? rec(mineW, theirW, h.ties) : 'Not played yet';
        // All-time: the real series plus this dynasty's games.
        const rn = r?.series.rec.split('-').map(Number) ?? [];
        const realMine = r ? (r.series.lead === school ? rn[0] : r.series.lead === opp ? rn[1] : rn[0]) : 0;
        const allTime = r && h.all.length ? rec(realMine + mineW, rn[0] + rn[1] - realMine + theirW, (rn[2] ?? 0) + h.ties) : null;
        const notYet = t.since !== null && d.seasons[d.seasons.length - 1].year < t.since;
        return (
          <article key={t.trophy + opp} className="dy-rival">
            <Trophy art={t.art} size={3} label={t.trophy} />
            <div className="dy-rival-body">
              <h3>{t.trophy}</h3>
              <p className="dy-small dy-dim">{t.game.includes(t.trophy) ? '' : `${t.game} `}vs. <TeamLink team={oi} size={16} />, first played {t.first}{t.since ? `; for the trophy since ${t.since}` : ''}</p>
              {notYet && <p className="dy-small">The trophy comes in {t.since}: games before then count for the series, not for it.</p>}
              <div className="dy-scroll-x">
                <Table className="dy-rival-table">
                  <thead><tr><th className="ui-left" /><th className="ui-left">Series</th><th className="ui-left">The trophy</th></tr></thead>
                  <tbody>
                    {r && (
                      <tr>
                        <td className="ui-left dy-dim">Real, to {r.through}</td>
                        <td className="ui-left">{r.series.lead ? `${r.series.lead} leads ${r.series.rec}` : `Tied ${r.series.rec}`}</td>
                        <td className="ui-left">{r.series.holder ? `${r.series.holder} holds it` : ''}{r.series.last ? `${r.series.holder ? ' (' : ''}last met ${r.series.last}${r.series.holder ? ')' : ''}` : ''}</td>
                      </tr>
                    )}
                    <tr>
                      <td className="ui-left dy-dim">This dynasty</td>
                      <td className="ui-left">{dynRec}</td>
                      <td className="ui-left">{holder ? `${holder} holds it` : notYet ? '' : '—'}</td>
                    </tr>
                    {allTime && (
                      <tr>
                        <td className="ui-left dy-dim">All-time</td>
                        <td className="ui-left">{allTime}</td>
                        <td className="ui-left" />
                      </tr>
                    )}
                  </tbody>
                </Table>
              </div>
              {h.all.length > 0 && (
                <p className="dy-small">Meetings: {h.all.slice(-6).reverse().map((m) => `${m.year} ${m.winner === null ? `tie ${m.vs}-${m.hs}` : `${d.teams[m.winner].school} ${Math.max(m.vs, m.hs)}-${Math.min(m.vs, m.hs)}`}`).join('; ')}</p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

// ---- Manage → Trophy art

const BIG = 500 * 1024;
const MAX_H = 256;

/** Scales a picture down to at most 256 px tall, by whole steps for pixel art (sharp), as a PNG data URL. */
async function scaleDown(url: string): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const step = Math.max(1, Math.ceil(img.naturalHeight / MAX_H));
  const w = Math.max(1, Math.round(img.naturalWidth / step)), h = Math.max(1, Math.round(img.naturalHeight / step));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d')!;
  cx.imageSmoothingEnabled = false;
  cx.drawImage(img, 0, 0, w, h);
  return cv.toDataURL('image/png');
}

const readUrl = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(f); });
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

/** Every trophy the app draws, by art key, with what uses it. */
export function trophyArtList(): { art: string; label: string }[] {
  const out = new Map<string, string[]>();
  const add = (art: string, label: string) => out.set(art, [...(out.get(art) ?? []), label]);
  add(CFP_TITLE_ART, 'CFP National Championship'); add('national', 'National title (BCS, 1994)'); add('conference', 'Conference title');
  for (const b of BOWL_TROPHIES) add(bowlArt(b), b);
  add('playoff', 'Playoff win');
  add(HEISMAN.art, HEISMAN.name);
  for (const a of POSITION_AWARDS) add(a.art, a.name);
  for (const a of COACH_AWARDS) add(a.art, a.name);
  for (const t of TROPHIES) add(t.art, t.trophy);
  return [...out].map(([art, labels]) => ({ art, label: [...new Set(labels)].join(', ') }));
}

export function TrophyArtPanel({ d, onSave }: { d: Dynasty; onSave: (next: Dynasty) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [big, setBig] = useState<{ art: string; url: string; size: number } | null>(null);
  const list = useMemo(() => trophyArtList(), []);
  const put = async (art: string, url: string | null) => {
    const next = { ...(d.trophyArt ?? {}) };
    if (url) next[art] = url; else delete next[art];
    await onSave({ ...d, trophyArt: Object.keys(next).length ? next : undefined });
  };
  const pick = async (f: File) => {
    if (!target) return;
    const url = await readUrl(f);
    if (f.size > BIG) setBig({ art: target, url, size: f.size });
    else await put(target, url);
  };
  return (
    <section>
      <SubHead>Trophy art</SubHead>
      <p className="dy-small">Use your own picture for any trophy (PNG, JPEG or GIF; pixel art stays sharp). It's kept in the dynasty file, so it goes with it to another browser. Several share a picture where the app uses one for them.</p>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f); }} />
      <ul className="dy-artlist">
        {list.map((x) => {
          const own = d.trophyArt?.[x.art];
          return (
            <li key={x.art}>
              <img className="dy-trophy" src={own ?? `/media/trophies/${x.art}.png`} width={48} height={60} alt="" />
              <span className="dy-artlist-name">{x.label}<span className="dy-small dy-dim">{own ? 'Your picture' : "The app's art"}</span></span>
              <span className="dy-artlist-actions">
                <Button variant="quiet" onClick={() => { setTarget(x.art); input.current?.click(); }}>Upload</Button>
                {own && <Button variant="quiet" onClick={() => void put(x.art, null)}>Use the app's</Button>}
              </span>
            </li>
          );
        })}
      </ul>
      {big && (
        <Modal title="A big picture" onClose={() => setBig(null)}
          actions={<>
            <Button onClick={async () => { const url = await scaleDown(big.url); await put(big.art, url); setBig(null); }}>Scale down</Button>
            <Button variant="quiet" onClick={async () => { await put(big.art, big.url); setBig(null); }}>Keep full size</Button>
            <Button variant="quiet" onClick={() => setBig(null)}>Cancel</Button>
          </>}>
          <p>This picture is {kb(big.size)}, and it's saved in your dynasty file, so the file grows by about that much. Scale it down to at most {MAX_H} pixels tall? For pixel art it shrinks by whole steps, so the pixels stay sharp.</p>
        </Modal>
      )}
    </section>
  );
}
