// The coaching carousel's results in a window after "Hire for every opening" (user, 2026-11-29: "show a summary of
// who went where rather than just '26 hired' … for the top 3 or so (high profile schools) the coach headshot, wider
// rows; the remaining without headshot and thinner rows").

import { createPortal } from 'react-dom';
import { Button, Modal } from '../../ui';
import { coachOvr } from '../../core/dynasty/coaches';
import { prestigeStars } from '../../core/dynasty/offseason';
import type { CoachMove } from '../../core/dynasty/carousel';
import { seasonView, type SeasonView } from '../../core/dynasty/derive';
import { CoachHeadshot, CoachLink, CoachStars } from './CoachPages';
import { TeamMark, useDyn } from './ui';

/** A team's whole record in a season (bowls and playoff games too): "8-4". */
function recordOf(v: SeasonView, team: number): string {
  let w = 0, l = 0;
  for (const g of v.games) {
    if (g.vs === null || g.hs === null || (g.visitor !== team && g.home !== team)) continue;
    const us = g.home === team ? g.hs : g.vs, them = g.home === team ? g.vs : g.hs;
    if (us > them) w++; else if (us < them) l++;
  }
  return `${w}-${l}`;
}

/** How many of the most prestigious schools get the big rows. */
const TOP = 3;

export function CarouselResults({ onClose }: { onClose: () => void }) {
  const { d } = useDyn();
  const st = d.offseason!.carousel!;
  const c = (id: number) => d.coaches![id];
  // Who left each school: fired, retired, or a move to another school.
  const left = new Map<number, string>();
  for (const f of st.fired) left.set(f.team, `${c(f.coach).name} (fired)`);
  for (const r of st.retired) if (r.team !== null) left.set(r.team, `${c(r.coach).name} (retired)`);
  for (const m of st.moves) if (m.from !== null && !left.has(m.from)) left.set(m.from, `${c(m.coach).name} (left for ${d.teams[m.to].school})`);
  const moves = st.moves.slice().sort((a, b) => prestigeStars(d, b.to) - prestigeStars(d, a.to) || coachOvr(c(b.coach).ratings) - coachOvr(c(a.coach).ratings));
  const top = moves.slice(0, TOP), rest = moves.slice(TOP);
  // What he did last season (user, 2026-11-29: "from the pool" hid that Dabo was fired by Clemson): left a head coaching
  // job, fired this offseason, what he was doing in the pool before it, or not coaching.
  const v = seasonView(d, d.seasons[d.seasons.length - 1]);
  const before = new Map(st.before.map((x) => [x.id, x]));
  // The school with its final ranking when it was in the Top 25 (user, 2026-11-29): "#5 Clemson".
  const ranked = (t: number) => `${v.rank[t] >= 1 && v.rank[t] <= 25 ? `#${v.rank[t]} ` : ''}${d.teams[t].school}`;
  const from = (m: CoachMove) => {
    if (m.from !== null) return `Left ${ranked(m.from)} (${recordOf(v, m.from)})`;
    const f = st.fired.find((x) => x.coach === m.coach);
    if (f) return `Fired by ${ranked(f.team)} (${recordOf(v, f.team)})`;
    return before.get(m.coach)?.poolNote ?? 'Not coaching last season';
  };
  const root = document.querySelector<HTMLElement>('.dy[data-brand="dynasty"]') ?? document.body;
  return createPortal(
    <Modal wide title="Coaching carousel" sub={`${st.retired.filter((r) => r.team !== null).length} retired, ${st.fired.length} fired, ${moves.length} hired`} onClose={onClose}
      actions={<Button onClick={onClose}>Done</Button>}>
      <ol className="dy-cr-top">
        {top.map((m) => (
          <li key={m.coach}>
            <CoachHeadshot c={c(m.coach)} size={72} />
            <div className="dy-cr-who">
              <span className="dy-cr-school"><TeamMark team={m.to} size={24} /> <b>{d.teams[m.to].school}</b></span>
              <span className="dy-cr-coach"><CoachLink coach={c(m.coach)} /> <CoachStars stars={c(m.coach).prestige} /></span>
              <span className="dy-small dy-dim">{from(m)}{left.has(m.to) ? `. Replaces ${left.get(m.to)}` : ''}</span>
            </div>
            <span className="dy-cr-ovr"><small>OVR</small>{coachOvr(c(m.coach).ratings)}</span>
          </li>
        ))}
      </ol>
      {rest.length > 0 && (
        <ul className="dy-cr-rest">
          {rest.map((m) => (
            <li key={m.coach}>
              <TeamMark team={m.to} size={20} />
              <b className="dy-cr-school2">{d.teams[m.to].school}</b>
              <span className="dy-cr-coach2"><CoachLink coach={c(m.coach)} /><span className="dy-small dy-dim"> {from(m)}</span></span>
              <span className="dy-cr-ovr2">{coachOvr(c(m.coach).ratings)}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>,
    root,
  );
}
