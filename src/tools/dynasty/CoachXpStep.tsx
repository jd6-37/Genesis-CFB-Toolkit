// The offseason's first step when the user manages a coach's XP (user, 2026-11-29: "a 'Spend coach XP' step prior to
// coach carousel … Doesn't that affect job offers?"): the season's XP is in, spend it, then the carousel decides firings
// and job offers with the new ratings.

import { useState } from 'react';
import { Button, SubHead } from '../../ui';
import { seasonXp, spendXp } from '../../core/dynasty/carousel';
import type { CoachRating } from '../../core/dynasty/coaches';
import type { Dynasty } from '../../core/dynasty/model';
import { coachOvr } from '../../core/dynasty/coaches';
import { seasonView } from '../../core/dynasty/derive';
import { CoachHeadshot, CoachLink, CoachStars, XpSpender } from './CoachPages';
import { TeamMark, useDyn } from './ui';

export function CoachXpStep({ onContinue, busy }: { onContinue: (d: Dynasty) => void; busy: boolean }) {
  const { d } = useDyn();
  // Unsaved points (the + buttons, not saved yet): Continue saves them first.
  const [picks, setPicks] = useState<Record<number, Partial<Record<CoachRating, number>>>>({});
  const si = d.seasons.length - 1;
  const v = seasonView(d, d.seasons[si]);
  const mine = (d.coaches ?? []).filter((c) => c.manageXp && c.status !== 'retired');
  return (
    <>
      <p>The {d.seasons[si].year} season's XP is in. Spend it now: the coaching carousel comes next, and the job offers your coaches get depend on their OVR and prestige.</p>
      {mine.map((c) => {
        const team = d.seasons[si].coach?.indexOf(c.id) ?? -1;
        // The breakdown only when this season's XP was just added (not after starting the offseason over).
        const earned = team >= 0 && d.offseason?.coachXp?.xp[c.id] !== undefined ? seasonXp(d, si, team, v) : null;
        return (
          <section key={c.id} className="dy-card dy-card-pad dy-xpstep">
            <header className="dy-xpstep-head">
              <CoachHeadshot c={c} size={72} />
              <div>
                <h4><CoachLink coach={c} /> <CoachStars stars={c.prestige} /></h4>
                <p className="dy-small dy-dim">{c.team !== null ? <><TeamMark team={c.team} size={18} /> {d.teams[c.team].school}</> : c.poolNote ?? 'Not coaching'}, OVR {coachOvr(c.ratings)}</p>
              </div>
            </header>
            {earned && (
              <>
                <SubHead>Earned this season: {earned.total.toLocaleString('en-US')} XP</SubHead>
                <ul className="dy-xpstep-parts">{earned.parts.map((x) => <li key={x.label}><span>{x.label}</span><b>+{x.xp}</b></li>)}</ul>
              </>
            )}
            <XpSpender key={c.xp} c={c} onPicks={(a) => setPicks((p) => ({ ...p, [c.id]: a }))} />
          </section>
        );
      })}
      <div className="dy-row dy-next">
        <Button disabled={busy} onClick={() => onContinue(Object.entries(picks).reduce((x, [id, a]) => (Object.values(a).some(Boolean) ? spendXp(x, Number(id), a) : x), d))}>Continue to the coaching carousel</Button>
      </div>
      <p className="dy-small dy-dim">Unsaved points are saved when you continue. XP you don't spend stays for later.</p>
    </>
  );
}
