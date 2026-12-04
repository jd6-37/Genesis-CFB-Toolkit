// Season awards (awards.ts; user, 2026-11-12): the Heisman, position awards, the All-American teams and each
// conference's first team, for any finished season. Mobile first: one column of tables on phones.
import { Button, PageHead, Select, SubHead, Table } from '../../ui';
import { HeismanCeremony } from './HeismanCeremony';
import { useMemo, useState } from 'react';
import { AWARD_SPOTS, COACH_AWARDS, HEISMAN, POSITION_AWARDS, seasonAwards, type Candidate } from '../../core/dynasty/awards';
import { Trophy } from './TrophyPages';
import { playerTag } from '../../core/dynasty/derive';
import { AsOfSeason, Empty, TeamLink, href, playerOf, useDyn } from './ui';

function spotOf(c: Candidate) {
  return AWARD_SPOTS.find((s) => s.roles.includes(c.role))?.label ?? c.role;
}

function TeamTable({ list }: { list: Candidate[] }) {
  const { d } = useDyn();
  return (
    <div className="dy-scroll-x">
      <Table className="dy-awards-table">
        <tbody>
          {list.map((c) => {
            const p = playerOf(d, c.player);
            return (
              <tr key={c.player}>
                <td className="ui-left dy-dim">{AWARD_SPOTS.some((x) => x.roles.includes(c.role)) ? spotOf(c) : c.role}</td>
                <td className="ui-left">{p ? <a href={href(`player/${p.id}`)}>{playerTag(p)}</a> : 'Unknown player'}<div className="dy-small dy-dim">{c.line}</div></td>
                <td className="ui-left"><TeamLink team={c.team} rank={false} size={16} /></td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}

export function Awards({ arg }: { arg?: string }) {
  const { d } = useDyn();
  const all = useMemo(() => d.seasons.map((s) => ({ s, a: seasonAwards(d, s) })).filter((x) => x.a), [d]);
  const asked = Number(arg);
  const pick = all.find((x) => x.s.year === asked) ?? all[all.length - 1];
  const confs = pick ? Object.keys(pick.a!.allConference).map(Number) : [];
  const [conf, setConf] = useState<number | null>(null);
  const [show, setShow] = useState(false);
  if (!pick) return <Empty><p>The awards are handed out after the conference championships: import the save with those games played.</p></Empty>;
  const a = pick.a!;
  const c = conf !== null && confs.includes(conf) ? conf : (confs.find((x) => d.userTeams.some((u) => pick.s.conf[u] === x)) ?? confs[0]);
  const winner = a.heisman[0];
  const wp = winner ? playerOf(d, winner.player) : undefined;
  return (
    <AsOfSeason season={pick.s}>
    <section className="dy-awards">
      <PageHead
        title={`${a.year} awards`}
        actions={all.length > 1 ? <Select label="Season" hideLabel value={a.year} options={all.slice().reverse().map((x) => ({ value: x.s.year, label: `${x.s.year}` }))} onChange={(x) => { location.hash = href(`awards/${x}`); }} /> : undefined}
      />
      <p className="dy-dim dy-small">Handed out after the conference championships, from the season's stats and the players' OVR: the leaders by stats are considered, then the better players win out (offensive linemen, who have no stats, by OVR and team wins).</p>
      {wp && winner && (
        <div className="dy-heisman">
          <Trophy art={HEISMAN.art} size={2} label="" />
          <p className="dy-heisman-title">Heisman Trophy</p>
          <p className="dy-heisman-name"><a href={href(`player/${wp.id}`)}>{playerTag(wp)}</a></p>
          <p className="dy-heisman-team"><TeamLink team={winner.team} rank={false} /><span className="dy-dim">{wp.pos}</span></p>
          {a.votes?.length ? <div className="dy-heisman-replay"><Button onClick={() => setShow(true)}>Watch the Heisman ceremony</Button></div> : null}
          {show && <HeismanCeremony season={pick.s} awards={a} onClose={() => setShow(false)} />}
          {a.heisman.length > 1 && (
            <p className="dy-small dy-dim">Finalists: {a.heisman.slice(1).map((h, i) => { const p = playerOf(d, h.player); return <span key={h.player}>{i ? ', ' : ''}{p ? <a href={href(`player/${p.id}`)}>{playerTag(p)}</a> : ''} ({d.teams[h.team].school})</span>; })}</p>
          )}
        </div>
      )}
      <SubHead>The awards</SubHead>
      <ul className="dy-award-list">
        {a.position.map((x) => {
          const p = x.winner ? playerOf(d, x.winner.player) : undefined;
          const na = POSITION_AWARDS.find((y) => y.key === x.key);
          return (
            <li key={x.key}>
              <Trophy art={na?.art ?? 'poy'} size={2} />
              <div>
                <p className="dy-award-name">{x.label}<span className="dy-small dy-dim"> {na?.what}</span></p>
                {x.winner ? <p>{p ? <a href={href(`player/${p.id}`)}>{playerTag(p)}</a> : 'Unknown player'} <TeamLink team={x.winner.team} rank={false} size={16} /><span className="dy-small dy-dim dy-award-line">{x.winner.line}</span></p> : <p className="dy-dim">Not given</p>}
              </div>
            </li>
          );
        })}
        {a.coach.map((x) => {
          const c = x.coach !== null ? d.coaches?.find((k) => k.id === x.coach) : undefined;
          const ca = COACH_AWARDS.find((y) => y.key === x.key)!;
          return (
            <li key={x.key}>
              <Trophy art={ca.art} size={2} />
              <div>
                <p className="dy-award-name">{x.label}<span className="dy-small dy-dim"> {ca.what}</span></p>
                {x.team >= 0 ? <p>{c ? <a href={href(`coach/${c.id}`)}>{c.name}</a> : 'Head coach'} <TeamLink team={x.team} rank={false} size={16} /></p> : <p className="dy-dim">Not given</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="dy-team-cols">
        <div>
          <SubHead>All-American first team</SubHead>
          <TeamTable list={a.allAmerican[0]} />
        </div>
        <div>
          <SubHead>All-American second team</SubHead>
          <TeamTable list={a.allAmerican[1]} />
        </div>
      </div>
      <SubHead>All-Conference first teams</SubHead>
      <div className="dy-row dy-awards-pick">
        <Select label="Conference" hideLabel value={c} options={confs.map((x) => ({ value: x, label: pick.s.confNames[x] }))} onChange={(x) => setConf(Number(x))} />
      </div>
      <TeamTable list={a.allConference[c] ?? []} />
    </section>
    </AsOfSeason>
  );
}
