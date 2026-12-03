// Recruiting → a prospect's card → Compare (user, 2026-11-29): the prospect or transfer on the left, your best
// player at his position on the right (◀ ▶ through all of them), a spider chart of both between them, and a row per
// rating with the bars growing out from the middle, green on the side that's higher.

import { starShort } from '../../core/dynasty/recruitTier';
import { clsLabel } from '../../core/dynasty/redshirts';
import { recruitPos } from '../../core/dynasty/offseason';
import { createPortal } from 'react-dom';
import { useMemo, useState } from 'react';
import { Button, Modal } from '../../ui';
import type { DPlayer } from '../../core/dynasty/model';
import type { Prospect } from '../../core/dynasty/recruiting';
import { scoutLevel } from '../../core/dynasty/recruiting';
import { GROUP_COLUMNS, type Attr } from '../../core/rosterLayouts';
import { GROUP_OF_ROLE, roleOfPos, shownAt } from '../../core/dynasty/ratings';
import { Headshot, heightText, inkColor, useDyn } from './ui';

/** A kicker's or punter's Quickness is his kick distance in the game. */
const attrName = (group: string, a: Attr) => (group === 'KP' && a === 'Quickness' ? 'Kick distance' : a);

export function CompareWindow({ p, team, onClose }: { p: Prospect; team: number; onClose: () => void }) {
  const { d, dark } = useDyn();
  const rs = d.offseason?.recruiting;
  const pos = recruitPos(p.player.pos); // both sides together (DE, T, G, OLB)
  const role = roleOfPos(p.player.pos);
  const group = GROUP_OF_ROLE[role] ?? 'QB';
  const attrs = GROUP_COLUMNS[group].filter((a) => a !== 'Weight');
  // Your players at his position, best first; players in the transfer portal are still yours until they leave.
  // Your players at his position, best first, then your commitments there (user, 2026-11-29); never the prospect
  // himself (a portal player of yours is still on your roster).
  const mine = useMemo(() => [
    ...d.players.filter((x) => x.status === 'active' && x.team === team && recruitPos(x.pos) === pos && x.id !== p.id).sort((a, b) => b.ovr - a.ovr).map((x) => ({ pl: x, commit: undefined as Prospect | undefined })),
    ...(rs?.prospects ?? []).filter((x) => x.committed === team && x.id !== p.id && recruitPos(x.player.pos) === pos && !d.players.some((y) => y.id === x.id && y.team === team && y.status === 'active'))
      .sort((a, b) => b.stars - a.stars).map((x) => ({ pl: x.player, commit: x as Prospect | undefined })),
  ], [d, rs, team, pos, p.id]);
  const [at, setAt] = useState(0);
  const pick = mine[at] ?? null;
  const other = pick?.pl ?? null;
  // A commitment's ratings and OVR as far as he's been scouted.
  const otherKnown = !pick?.commit || !rs || scoutLevel(rs, team, pick.commit) >= 2;
  const otherOvrKnown = !pick?.commit || !rs || scoutLevel(rs, team, pick.commit) >= 2;
  const known = !rs || scoutLevel(rs, team, p) >= 2;
  const ovrKnown = !rs || scoutLevel(rs, team, p) >= 2;
  const val = (x: DPlayer, a: Attr) => shownAt(x.ratings[a] ?? 0, a, role);
  const color = inkColor(d, team, dark);
  const rows = [
    { key: 'OVR', label: 'OVR', l: ovrKnown ? p.player.ovr : null, r: other && otherOvrKnown ? other.ovr : null },
    ...attrs.map((a) => ({ key: a, label: attrName(group, a), l: known ? val(p.player, a) : null, r: other && otherKnown ? val(other, a) : null })),
  ];
  const step = (k: number) => setAt((i) => (i + k + mine.length) % mine.length);

  // The spider chart: the position's ratings, 100 at the rim and a center that fits the two players (user,
  // 2026-11-29: with 0 at the center the shapes sat close together, ratings being 60-90 for most).
  const C = 130, CY = 118, R = 84;
  const shown = [...(other && otherKnown ? attrs.map((a) => val(other, a)) : []), ...(known ? attrs.map((a) => val(p.player, a)) : [])];
  // 30 below the middle of the two players' ratings: most of them spread out, and the odd one far below the rest
  // (a back's Hands) sits at the center instead of squeezing the shapes (its number is in the rows below).
  const sorted = shown.slice().sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 70;
  const floor = Math.max(0, Math.min(80, Math.floor((median - 30) / 5) * 5));
  const mid = Math.round((floor + 100) / 2 / 5) * 5;
  const rr = (v: number) => (Math.max(0, Math.min(1, (v - floor) / (100 - floor)))) * R;
  const pt = (k: number, r: number) => {
    const ang = (-90 + (360 / attrs.length) * k) * (Math.PI / 180);
    return [C + r * Math.cos(ang), CY + r * Math.sin(ang)];
  };
  const poly = (f: (a: Attr) => number) => attrs.map((a, k) => pt(k, rr(f(a))).map((z) => z.toFixed(1)).join(',')).join(' ');
  const dots = (f: (a: Attr) => number, cls: string) => attrs.map((a, k) => { const [x, y] = pt(k, rr(f(a))); return <circle key={a} cx={x} cy={y} r={3} className={cls} />; });
  /** A ring's number, between the first two axes. */
  const ringLabel = (v: number) => { const ang = (-90 + 180 / attrs.length) * (Math.PI / 180), r = rr(v); return <text key={v} x={C + r * Math.cos(ang) + 3} y={CY + r * Math.sin(ang)} className="dy-cmp-ring">{v}</text>; };

  const side = (x: DPlayer, plain: boolean, sub: string) => (
    <div className="dy-cmp-who">
      <Headshot p={x} size={88} plain={plain} />
      <b>{x.first} {x.last}</b>
      <span className="dy-small dy-dim">{sub}</span>
    </div>
  );

  const root = document.querySelector<HTMLElement>('.dy[data-brand="dynasty"]') ?? document.body;
  return createPortal(
    <Modal wide title={`Compare at ${pos}`} onClose={onClose} actions={<Button variant="quiet" onClick={onClose}>Close</Button>}>
      <div className="dy-cmp-top">
        {side(p.player, true, `${`${starShort(d, p.stars)} ${p.id > 0 || p.fcs ? `${clsLabel(p.player)} transfer` : p.jc ? `${clsLabel(p.player)} (JC) prospect` : 'prospect'}`.trim()}, ${heightText(p.player.heightIn)}, ${p.player.weight} lb`)}
        <figure className="dy-shape dy-cmp-chart">
          <svg viewBox="0 0 260 236" role="img" aria-label={`${p.player.last}'s ratings against ${other ? other.last : 'nobody'}'s`}>
            <polygon points={poly(() => 100)} className="dy-shape-rim" />
            <polygon points={poly(() => mid)} className="dy-shape-mid" />
            {attrs.map((a, k) => { const [x, y] = pt(k, R); return <line key={a} x1={C} y1={CY} x2={x} y2={y} className="dy-shape-mid" />; })}
            {[floor, mid, 100].map(ringLabel)}
            {other && otherKnown && <polygon points={poly((a) => val(other, a))} style={{ fill: color, stroke: color }} className="dy-shape-him" />}
            {known && <polygon points={poly((a) => val(p.player, a))} className="dy-cmp-them" />}
            {other && otherKnown && <g style={{ fill: color }}>{dots((a) => val(other, a), 'dy-cmp-dot')}</g>}
            {known && dots((a) => val(p.player, a), 'dy-cmp-dot dy-cmp-dot-them')}
            {attrs.map((a, k) => {
              const [x, y] = pt(k, R + 14);
              return <text key={a} x={x} y={y + 4} textAnchor={Math.abs(x - C) < 5 ? 'middle' : x > C ? 'start' : 'end'}>{attrName(group, a)}</text>;
            })}
          </svg>
          <figcaption>
            <span><i className="dy-cmp-key-them" /> {p.player.last}</span>
            {other && <span><i style={{ background: color }} /> {other.last}</span>}
          </figcaption>
        </figure>
        <div className="dy-cmp-right">
          {other ? side(other, !!pick?.commit, pick?.commit
            ? `${at + 1} of ${mine.length} at ${pos}, ${`${starShort(d, pick.commit.stars)} commitment`.trim()}, ${heightText(other.heightIn)}, ${other.weight} lb`
            : `${at + 1} of ${mine.length} at ${pos}, ${clsLabel(other)}, #${other.jersey}, ${heightText(other.heightIn)}, ${other.weight} lb`) : <p className="dy-dim">You have no other {pos} on the roster or committed.</p>}
          {mine.length > 1 && (
            <div className="dy-cmp-cycle">
              <button type="button" className="ui-button ui-button-quiet" data-pad="prev" aria-label={`Previous ${pos}`} onClick={() => step(-1)}>◀</button>
              <button type="button" className="ui-button ui-button-quiet" data-pad="next" aria-label={`Next ${pos}`} onClick={() => step(1)}>▶</button>
            </div>
          )}
        </div>
      </div>
      {other && !otherKnown && <p className="dy-small dy-dim">Scout your commitment's ratings to see them here.</p>}
      {!known && <p className="dy-small dy-dim">Scout all of his ratings to compare them{ovrKnown ? '' : ' (his OVR too)'}.</p>}
      <div className="dy-cmp-rows" role="table" aria-label="Ratings side by side">
        {rows.map((x) => {
          const lw = x.l !== null && x.r !== null && x.l > x.r, rw = x.l !== null && x.r !== null && x.r > x.l;
          return (
            <div key={x.key} className="dy-cmp-row" role="row">
              <span className="dy-cmp-n" role="cell">{x.l ?? '?'}</span>
              <span className="dy-cmp-bar dy-cmp-left" role="presentation"><i className={lw ? 'dy-cmp-win' : undefined} style={{ width: `${x.l ?? 0}%` }} /></span>
              <span className="dy-cmp-label" role="rowheader">{x.label}</span>
              <span className="dy-cmp-bar" role="presentation"><i className={rw ? 'dy-cmp-win' : undefined} style={{ width: `${x.r ?? 0}%` }} /></span>
              <span className="dy-cmp-n" role="cell">{x.r ?? (other ? '?' : '–')}</span>
            </div>
          );
        })}
        {/* Size (user, 2026-11-29: weight is the one that matters, height if there's room): no bars, since bigger isn't better at every position. */}
        {[{ key: 'w', label: 'Weight', l: `${p.player.weight} lb`, r: other ? `${other.weight} lb` : '–' }, { key: 'h', label: 'Height', l: heightText(p.player.heightIn), r: other ? heightText(other.heightIn) : '–' }].map((x) => (
          <div key={x.key} className="dy-cmp-row dy-cmp-size" role="row">
            <span className="dy-cmp-n" role="cell">{x.l}</span><span /><span className="dy-cmp-label" role="rowheader">{x.label}</span><span /><span className="dy-cmp-n" role="cell">{x.r}</span>
          </div>
        ))}
      </div>
    </Modal>,
    root,
  );
}
