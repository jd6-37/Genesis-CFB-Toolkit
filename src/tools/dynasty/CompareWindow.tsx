// Recruiting → a prospect's card → Compare (user, 2026-11-29): the prospect or transfer on the left, your best
// player at his position on the right (◀ ▶ through all of them), a spider chart of both between them, and a row per
// rating with the bars growing out from the middle, green on the side that's higher.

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
  const pos = p.player.pos;
  const role = roleOfPos(pos);
  const group = GROUP_OF_ROLE[role] ?? 'QB';
  const attrs = GROUP_COLUMNS[group].filter((a) => a !== 'Weight');
  // Your players at his position, best first; players in the transfer portal are still yours until they leave.
  const mine = useMemo(() => d.players.filter((x) => x.status === 'active' && x.team === team && x.pos === pos).sort((a, b) => b.ovr - a.ovr), [d, team, pos]);
  const [at, setAt] = useState(0);
  const other = mine[at] ?? null;
  const known = !rs || scoutLevel(rs, team, p) >= 2;
  const ovrKnown = !rs || scoutLevel(rs, team, p) >= 1;
  const val = (x: DPlayer, a: Attr) => shownAt(x.ratings[a] ?? 0, a, role);
  const color = inkColor(d, team, dark);
  const rows = [
    { key: 'OVR', label: 'OVR', l: ovrKnown ? p.player.ovr : null, r: other?.ovr ?? null },
    ...attrs.map((a) => ({ key: a, label: attrName(group, a), l: known ? val(p.player, a) : null, r: other ? val(other, a) : null })),
  ];
  const step = (k: number) => setAt((i) => (i + k + mine.length) % mine.length);

  // The spider chart: the position's ratings, 100 at the rim.
  const C = 130, CY = 118, R = 84;
  const pt = (k: number, r: number) => {
    const ang = (-90 + (360 / attrs.length) * k) * (Math.PI / 180);
    return [C + r * Math.cos(ang), CY + r * Math.sin(ang)];
  };
  const poly = (f: (a: Attr) => number) => attrs.map((a, k) => pt(k, (Math.max(0, Math.min(100, f(a))) / 100) * R).map((z) => z.toFixed(1)).join(',')).join(' ');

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
        {side(p.player, true, `${p.stars}★ ${p.id > 0 || p.fcs ? 'transfer' : 'prospect'}, ${heightText(p.player.heightIn)}, ${p.player.weight} lb`)}
        <figure className="dy-shape dy-cmp-chart">
          <svg viewBox="0 0 260 236" role="img" aria-label={`${p.player.last}'s ratings against ${other ? other.last : 'nobody'}'s`}>
            <polygon points={poly(() => 100)} className="dy-shape-rim" />
            <polygon points={poly(() => 50)} className="dy-shape-mid" />
            {attrs.map((a, k) => { const [x, y] = pt(k, R); return <line key={a} x1={C} y1={CY} x2={x} y2={y} className="dy-shape-mid" />; })}
            {other && <polygon points={poly((a) => val(other, a))} style={{ fill: color, stroke: color }} className="dy-shape-him" />}
            {known && <polygon points={poly((a) => val(p.player, a))} className="dy-cmp-them" />}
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
          {other ? side(other, false, `${at + 1} of ${mine.length} at ${pos}, ${other.cls}, #${other.jersey}, ${heightText(other.heightIn)}, ${other.weight} lb`) : <p className="dy-dim">You have no {pos} on the roster.</p>}
          {mine.length > 1 && (
            <div className="dy-cmp-cycle">
              <button type="button" className="ui-button ui-button-quiet" data-pad="prev" aria-label={`Previous ${pos}`} onClick={() => step(-1)}>◀</button>
              <button type="button" className="ui-button ui-button-quiet" data-pad="next" aria-label={`Next ${pos}`} onClick={() => step(1)}>▶</button>
            </div>
          )}
        </div>
      </div>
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
              <span className="dy-cmp-n" role="cell">{x.r ?? '–'}</span>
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
