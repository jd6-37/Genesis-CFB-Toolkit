// My school → Depth chart, Ultimate Team style (user, 2026-11-29, with Madden 25's lineup screen as the model):
// a column per spot with a big card (headshot, OVR, whether he's a returning starter, up from a backup spot,
// new, a commitment or an open spot), his name and OVR under it, then the backups. Commitments only with the
// switch (off by default).

import { hasTransfers } from '../../core/dynasty/edition';
import { starShort } from '../../core/dynasty/recruitTier';
import { clsLabel } from '../../core/dynasty/redshirts';
import { useMemo, useState } from 'react';
import { Check, Segments } from '../../ui';
import { depthBoard, type DepthSpot, type DepthTag } from '../../core/dynasty/depthBoard';
import type { DPlayer } from '../../core/dynasty/model';
import { scoutLevel } from '../../core/dynasty/recruiting';
import { Headshot, href, mainColor, useDyn } from './ui';

type Unit = 'off' | 'def' | 'st';
/** A column: the spot and the depth spots listed under it. */
type Col = [string, ...string[]];

const UNITS: Record<Unit, { label: string; rows: Col[][] }> = {
  off: { label: 'Offense', rows: [[['LT'], ['LG'], ['C'], ['RG'], ['RT'], ['TE1', 'TE2']], [['SE', 'WR4'], ['WR3'], ['HB1', 'HB2'], ['QB'], ['FB'], ['FL']]] },
  // Defense as Madden 25 lays it out: the back seven's top row, then the corners around the line (user's screenshot).
  def: { label: 'Defense', rows: [[['FS', 'FS2'], ['ROLB'], ['MLB1'], ['MLB2'], ['LOLB'], ['SS']], [['CB1'], ['CB3'], ['RDE'], ['DT1'], ['DT2'], ['LDE'], ['CB2', 'CB4']]] },
  st: { label: 'Special teams', rows: [[['K'], ['P']]] },
};

/** Phones and the Nova: by position, in the user's order (2026-11-29), each with its spots (the label on each row). */
const LIST: Record<Unit, [string, string[]][]> = {
  off: [['QB', ['QB']], ['HB', ['HB1', 'HB2']], ['FB', ['FB']], ['WR', ['SE', 'FL', 'WR3', 'WR4']], ['TE', ['TE1', 'TE2']], ['LT', ['LT']], ['LG', ['LG']], ['C', ['C']], ['RG', ['RG']], ['RT', ['RT']]],
  def: [['LE', ['LDE']], ['DT', ['DT1', 'DT2']], ['RE', ['RDE']], ['LOLB', ['LOLB']], ['MLB', ['MLB1', 'MLB2']], ['ROLB', ['ROLB']], ['CB', ['CB1', 'CB2', 'CB3', 'CB4']], ['FS', ['FS', 'FS2']], ['SS', ['SS']]],
  st: [['K', ['K']], ['P', ['P']]],
};

const TAG: Record<DepthTag, string> = { returning: 'Returning starter', up: 'Up from backup', new: 'New', commit: 'Commit', open: 'Open' };
// 90+ red (user, 2026-11-29), 80s green, 70s yellow, under 70 orange.
const tier = (ovr: number) => (ovr >= 90 ? 's' : ovr >= 80 ? 'a' : ovr >= 70 ? 'b' : 'c');

export function DepthBoard({ team, showCommits = false }: { team: number; /** Start with Show commits on (stories). */ showCommits?: boolean }) {
  const { d } = useDyn();
  const [unit, setUnit] = useState<Unit>('off');
  const [commits, setCommits] = useState(showCommits);
  const spots = useMemo(() => depthBoard(d, team, commits), [d, team, commits]);
  const byLabel = new Map(spots.map((s) => [s.label, s]));
  const count = (t: DepthTag) => spots.filter((s) => s.starter && s.tag === t).length;
  const rs = d.offseason?.recruiting;
  const known = (s: DepthSpot) => !s.commit || !rs || scoutLevel(rs, team, s.commit) >= 1;
  return (
    <section className="dy-dc" style={{ ['--dc-team' as string]: mainColor(d, team) }}>
      <div className="dy-dc-top">
        <dl className="dy-dc-sum">
          <div><dt>Returning starters</dt><dd>{count('returning')}</dd></div>
          <div><dt>Up from backups</dt><dd>{count('up') + count('new')}</dd></div>
          {commits && <div><dt>Commits starting</dt><dd>{count('commit')}</dd></div>}
          <div><dt>Open</dt><dd className={count('open') ? 'dy-dc-gap' : undefined}>{count('open')}</dd></div>
        </dl>
        <Check checked={commits} onChange={setCommits}>Show commits</Check>
      </div>
      <Segments label="Unit" value={unit} onChange={setUnit} options={(['off', 'def', 'st'] as Unit[]).map((k) => ({ value: k, label: UNITS[k].label }))} />
      {/* Phones and the Nova: the same spots as the columns, as lists, like mut.gg's mobile depth chart (user, 2026-11-29). */}
      <div className="dy-dc-list">
        {LIST[unit].map(([name, labels]) => {
          const xs = labels.map((l) => byLabel.get(l)!);
          // The bench backups after the spots, each once (players already listed in a spot aren't repeated).
          const shown = new Set(xs.map((x) => x.player?.id));
          const bench = xs.map((x) => x.bench).filter((b): b is DPlayer => !!b && !shown.has(b.id) && (shown.add(b.id), true));
          return (
            <section key={name}>
              <h4 className="dy-dc-gh">{name}</h4>
              {xs.map((x) => <Row key={x.label} s={x} known={known(x)} />)}
              {bench.map((b) => <BenchRow key={b.id} p={b} />)}
            </section>
          );
        })}
      </div>
      {UNITS[unit].rows.map((row, i) => (
        <div key={i} className="dy-dc-row">
          {row.map(([main, ...under]) => {
            const s = byLabel.get(main)!;
            const subs = under.map((l) => byLabel.get(l)!);
            return (
              <div key={main} className="dy-dc-col">
                <h4 className="dy-dc-pos">{main}</h4>
                <Card s={s} known={known(s)} />
                {subs.map((x) => <Line key={x.label} p={x.player} label={x.label} known={known(x)} commit={!!x.commit} />)}
                {s.bench && <Line p={s.bench} label="Bench" known commit={false} />}
              </div>
            );
          })}
        </div>
      ))}
      <p className="dy-small dy-dim">Next season's depth chart from the players you have now: the best at each spot's own position, then the depth spots and the bench. {hasTransfers(d) ? 'Players in the transfer portal are left out. ' : ''}With Show commits, a commitment takes a spot when he's the best there.</p>
    </section>
  );
}

function Card({ s, known }: { s: DepthSpot; known: boolean }) {
  const { d } = useDyn();
  const p = s.player;
  return (
    <div className={`dy-dc-card dy-dc-${s.tag}`}>
      {p ? <Headshot p={p} size={96} plain={!!s.commit} /> : <span className="dy-dc-empty">Open</span>}
      {p && <span className={`dy-dc-badge dy-ovr-${known ? tier(p.ovr) : 'c'}`}>{known ? p.ovr : '?'}</span>}
      {p && (
        <span className="dy-dc-cardname" title={`${p.first} ${p.last}`}>
          {s.commit ? <><span className="dy-dc-first">{p.first}</span><span className="dy-dc-last">{p.last}</span></>
            : <a href={href(`player/${p.id}`)}><span className="dy-dc-first">{p.first}</span><span className="dy-dc-last">{p.last}</span></a>}
        </span>
      )}
      {p && <span className="dy-dc-ribbon">{s.commit ? ['Commit', starShort(d, s.commit.stars)].filter(Boolean).join(', ') : TAG[s.tag]}{!s.commit && <>, {clsLabel(p)}</>}</span>}
      {s.lost && s.tag !== 'returning' && <span className="dy-dc-lost">Lost #{s.lost.player.jersey} {s.lost.player.last} ({s.lost.player.ovr}), {s.lost.why.toLowerCase()}</span>}
    </div>
  );
}

function Line({ p, label, known, commit, main }: { p: DPlayer | null; label: string | null; known: boolean; commit: boolean; main?: boolean }) {
  return (
    <div className={`dy-dc-line${main ? ' dy-dc-line-main' : ''}`}>
      <span className="dy-dc-who">
        {label && <span className="dy-dc-at">{label}</span>}
        {p ? (commit ? <span title={`${p.first} ${p.last}`}><span className="dy-dc-first">{p.first} </span><span className="dy-dc-last">{p.last}</span></span> : <a href={href(`player/${p.id}`)} title={`${p.first} ${p.last}`}><span className="dy-dc-first">{p.first} </span><span className="dy-dc-last">{p.last}</span></a>) : <span className="dy-dc-none">Nobody</span>}
      </span>
      {p && <span className={`dy-dc-chip dy-ovr-${known ? tier(p.ovr) : 'c'}`}>{known ? p.ovr : '?'}</span>}
    </div>
  );
}

function Row({ s, known }: { s: DepthSpot; known: boolean }) {
  const { d } = useDyn();
  const p = s.player;
  return (
    <div className={`dy-dc-item dy-dc-${s.tag}`}>
      <span className="dy-dc-tile">
        {p && <Headshot p={p} size={72} plain={!!s.commit} />}
        <span className={`dy-dc-tile-ovr${p ? ` dy-ovr-${known ? tier(p.ovr) : 'c'}` : ''}`}><small>OVR</small>{p ? (known ? p.ovr : '?') : '–'}</span>
      </span>
      <span className="dy-dc-who2">
        {p ? (s.commit ? <><span className="dy-dc-first">{p.first}</span><b>{p.last}</b></> : <a href={href(`player/${p.id}`)}><span className="dy-dc-first">{p.first}</span><b>{p.last}</b></a>) : <b className="dy-dc-none">Open</b>}
        {s.lost && s.tag !== 'returning' && <span className="dy-dc-lost2">Lost #{s.lost.player.jersey} {s.lost.player.last} ({s.lost.player.ovr}), {s.lost.why.toLowerCase()}</span>}
      </span>
      <span className="dy-dc-meta">
        <b>{s.label}</b>
        <span>{s.commit ? ['Commit', starShort(d, s.commit.stars)].filter(Boolean).join(', ') : TAG[s.tag]}</span>
        {p && !s.commit && <span>{clsLabel(p)}</span>}
      </span>
    </div>
  );
}

function BenchRow({ p }: { p: DPlayer }) {
  return (
    <div className="dy-dc-item dy-dc-bench">
      <span className="dy-dc-tile"><Headshot p={p} size={72} /><span className={`dy-dc-tile-ovr dy-ovr-${tier(p.ovr)}`}><small>OVR</small>{p.ovr}</span></span>
      <span className="dy-dc-who2"><a href={href(`player/${p.id}`)}><span className="dy-dc-first">{p.first}</span><b>{p.last}</b></a></span>
      <span className="dy-dc-meta"><b>Bench</b><span>{clsLabel(p)}</span></span>
    </div>
  );
}
