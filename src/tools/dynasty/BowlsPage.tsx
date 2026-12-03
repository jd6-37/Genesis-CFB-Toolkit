// The bowl picture of a 1994 dynasty's season (core/dynasty/bowls.ts): a card for the home page's side column (the
// five major bowls and the user's teams) and the page with all 19 under Scores. During the season it is a projection
// by the game's own invitation rules ("if the season ended today"); once the game sets its bowl week, the lineup.

import { useMemo } from 'react';
import { bowlOfTeam, bowlPicture, type BowlGame, type BowlPicture } from '../../core/dynasty/bowls';
import { bowlWeek } from '../../core/dynasty/derive';
import { PageHead, SubHead, Table } from '../../ui';
import { TeamLink, href, recordText, useDyn } from './ui';

/** The season's bowl picture, worked out once per season view; null without bowls. */
function usePicture(): BowlPicture | null {
  const { d, v } = useDyn();
  return useMemo(() => bowlPicture(d, v), [d, v]);
}

const lead = (p: BowlPicture) => (p.final
  ? 'The bowl lineup.'
  : `${p.early ? 'If the season ended today' : 'With the regular season done'}: conference champions go to their bowls and the Bowl Coalition pairs the best of the rest. A team needs 6 wins.`);

/** The link beside the Scores title (only in seasons with bowls). */
export function BowlLink() {
  const p = usePicture();
  return p ? <a href={href('scores/bowls')}>{p.final ? 'Bowls' : 'Bowl picture'}</a> : null;
}

/** The home page's card: your teams' bowls, then the five major bowls. */
export function BowlCard() {
  const { d, v } = useDyn();
  const p = usePicture();
  if (!p) return null;
  const game = (g: BowlGame) => (
    <li key={g.bowl}>
      <span className="dy-bowl-name">{g.bowl}</span>
      <span>{g.home !== null ? <TeamLink team={g.home} /> : 'Open'}</span>
      <span>{g.visitor !== null ? <TeamLink team={g.visitor} /> : 'Open'}</span>
    </li>
  );
  return (
    <section>
      <SubHead level={2}>Bowl picture</SubHead>
      <p className="dy-dim dy-small">{lead(p)}</p>
      <ul className="dy-bowls dy-bowls-mine">
        {d.userTeams.map((t) => {
          const k = bowlOfTeam(p, t), g = k >= 0 ? p.games[k] : null, opp = g ? (g.home === t ? g.visitor : g.home) : null;
          return (
            <li key={t}>
              <span className="dy-bowl-name">{d.teams[t].school}</span>
              {g
                ? <><span className="dy-strong">{g.bowl}</span><span><span className="dy-dim">vs.</span> {opp !== null ? <TeamLink team={opp} /> : 'Open'}</span></>
                : <span>{p.final ? `No bowl (${recordText(v.records[t])})` : `No bowl as things stand (${recordText(v.records[t])})`}</span>}
            </li>
          );
        })}
      </ul>
      <ul className="dy-bowls">{p.games.slice(0, 5).map(game)}</ul>
      <p className="dy-small"><a href={href('scores/bowls')}>All 19 bowls</a></p>
    </section>
  );
}

/** Scores → Bowls: all 19, with the result once a bowl is played. */
export function BowlsPage() {
  const { d, v } = useDyn();
  const p = usePicture();
  if (!p) {
    return (
      <section>
        <p className="dy-small"><a href={href('scores')}>‹ Scores</a></p>
        <PageHead title="Bowls" />
        <p className="dy-dim">The bowl picture shows once this season's first save is imported.</p>
      </section>
    );
  }
  const played = v.games.filter((g) => g.week === bowlWeek(v));
  const mine = (g: BowlGame) => d.userTeams.some((t) => t === g.home || t === g.visitor);
  const side = (t: number | null) => (t === null ? <span className="dy-dim">Open</span> : <span className="dy-bowl-side"><TeamLink team={t} /><span className="dy-dim dy-small">{recordText(v.records[t])}</span></span>);
  return (
    <section>
      <p className="dy-small"><a href={href('scores')}>‹ Scores</a></p>
      <PageHead title={p.final ? `${v.season.year} bowls` : `${v.season.year} bowl picture`} />
      <p className="dy-dim">{lead(p)}{!p.final && ' It changes every week until the regular season ends.'}</p>
      <Table>
        <thead><tr><th className="ui-left">Bowl</th><th className="ui-left">Home</th><th className="ui-left">Visitor</th>{p.final && <th>Result</th>}</tr></thead>
        <tbody>
          {p.games.map((g, k) => {
            const s = p.final ? played[k] : undefined;
            return (
              <tr key={g.bowl} className={mine(g) ? 'ui-row-mine' : undefined}>
                <td className="ui-left dy-strong">{g.bowl}</td><td className="ui-left">{side(g.home)}</td><td className="ui-left">{side(g.visitor)}</td>
                {p.final && <td className="ui-num">{s && s.vs !== null && s.hs !== null ? `${s.hs}-${s.vs}` : ''}</td>}
              </tr>
            );
          })}
        </tbody>
      </Table>
    </section>
  );
}
