// Recruit ratings of 1994 dynasties (RecruitTier.tsx): Blue Chip, All-State, All-Area, and no rating below that.
// A mockup for the user's review: the sample dynasty is a 2026 one, shown here with the 1994 ratings where its
// stars are.
import type { Meta, StoryObj } from '@storybook/react';
import { SubHead, Table } from '../../../ui';
import { playerName } from '../../../core/dynasty/derive';
import { recruitPos } from '../../../core/dynasty/offseason';
import type { Dynasty } from '../../../core/dynasty/model';
import { hometownText } from '../ui';
import { TIER_STARS, TierIcon } from '../RecruitTier';
import { DynastyStory } from './sampleDynasty';

const meta: Meta = { title: 'Dynasty/Recruit ratings (1994)' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';
const center = { textAlign: 'center' } as const;

function Icons() {
  return (
    <>
      <SubHead>The three ratings</SubHead>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'end' }}>
        {TIER_STARS.map((n) => <TierIcon key={n} stars={n} size={3} name />)}
      </div>
      <p className="dy-dim">Everyone else has no rating. Scout him to find out what he is.</p>
    </>
  );
}

const pick = (d: Dynasty) => {
  const all = d.offseason!.recruiting!.prospects.filter((p) => p.from === null && !p.fcs);
  return [5, 4, 4, 3, 3, 2, 2, 1].map((n, i) => all.filter((p) => p.stars === n)[i]).filter(Boolean);
};

/** With room: the icon and the word. */
function Prospects({ d }: { d: Dynasty }) {
  return (
    <>
      <SubHead>In the prospects list</SubHead>
      <Table>
        <thead><tr><th className="ui-left">Rating</th><th className="ui-left">Name</th><th>Pos</th><th className="ui-left">Hometown</th></tr></thead>
        <tbody>{pick(d).map((p) => (
          <tr key={p.id}><td className="ui-left"><TierIcon stars={p.stars} name /></td><td className="ui-left dy-strong">{playerName(p.player)}</td><td>{recruitPos(p.player.pos)}</td><td className="ui-left">{hometownText(p.player)}</td></tr>
        ))}</tbody>
      </Table>
    </>
  );
}

/** Tight (a phone, a narrow column): the icon alone; a tap says its name. */
function ProspectsTight({ d, open }: { d: Dynasty; open?: boolean }) {
  return (
    <>
      <SubHead>The same list where space is tight</SubHead>
      <Table>
        <thead><tr><th /><th className="ui-left">Name</th><th>Pos</th><th className="ui-left">Hometown</th></tr></thead>
        <tbody>{pick(d).map((p, i) => (
          <tr key={p.id}><td style={center}><TierIcon stars={p.stars} open={open && i === 1} /></td><td className="ui-left dy-strong">{playerName(p.player)}</td><td>{recruitPos(p.player.pos)}</td><td className="ui-left">{hometownText(p.player)}</td></tr>
        ))}</tbody>
      </Table>
    </>
  );
}

function Card({ d }: { d: Dynasty }) {
  const all = d.offseason!.recruiting!.prospects.filter((x) => x.from === null);
  const a = all.find((x) => x.stars === 5)!, b = all.find((x) => x.stars === 2)!;
  return (
    <>
      <SubHead>On a prospect's card, in the news, on a player's page</SubHead>
      <p className="dy-strong" style={{ fontSize: 'var(--fs-5)', margin: 0 }}>{playerName(a.player)}</p>
      <p style={{ margin: '4px 0 12px' }}><TierIcon stars={5} name /> {recruitPos(a.player.pos)}, {hometownText(a.player)}</p>
      <p className="dy-strong" style={{ fontSize: 'var(--fs-5)', margin: 0 }}>{playerName(b.player)}</p>
      <p style={{ margin: '4px 0 12px' }}>{recruitPos(b.player.pos)}, {hometownText(b.player)}</p>
      <p className="dy-dim">Headline: “Blue Chip {recruitPos(a.player.pos)} {playerName(a.player)} picks {d.teams[d.userTeams[0]].school}”</p>
      <p className="dy-dim">Headline: “{recruitPos(b.player.pos)} {playerName(b.player)} picks {d.teams[d.userTeams[0]].school}”</p>
      <p className="dy-dim">Walsh Report: “All-State freshman QB #4 Horace Marshall won the starting job.”</p>
      <p className="dy-dim">Filter: Blue Chip · All-State and up · All-Area and up · Everyone</p>
    </>
  );
}

function Classes({ d }: { d: Dynasty }) {
  const counts = [[2, 6, 9, 3], [1, 5, 11, 5], [0, 3, 10, 8], [0, 1, 8, 12]];
  return (
    <>
      <SubHead>Top classes</SubHead>
      <Table figures>
        <thead><tr><th>Rank</th><th className="ui-left">School</th><th>Commits</th>{TIER_STARS.map((n) => <th key={n} style={center}><TierIcon stars={n} /></th>)}<th style={center}>Others</th></tr></thead>
        <tbody>{counts.map((c, i) => (
          <tr key={i}><td>{i + 1}</td><td className="ui-left dy-strong">{d.teams[i * 7 + 3].school}</td><td>{c.reduce((x, y) => x + y, 0)}</td>{c.map((x, k) => <td key={k} style={center}>{x || ''}</td>)}</tr>
        ))}</tbody>
      </Table>
    </>
  );
}

const story = (body: (d: Dynasty) => JSX.Element): S => ({ render: (_, c) => <DynastyStory stage="recruiting" dark={dark(c.globals)}>{body}</DynastyStory> });
export const TheRatings = story(() => <Icons />);
export const ProspectsList = story((d) => <Prospects d={d} />);
/** A tap (or a hover's title) says the rating's name. */
export const ProspectsListTight = story((d) => <ProspectsTight d={d} open />);
export const CardAndNews = story((d) => <Card d={d} />);
export const TopClasses = story((d) => <Classes d={d} />);
export const Everything = story((d) => <><Icons /><Prospects d={d} /><ProspectsTight d={d} open /><Card d={d} /><Classes d={d} /></>);
