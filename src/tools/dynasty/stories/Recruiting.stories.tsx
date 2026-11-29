// Recruiting on the sample dynasty (sampleDynasty.tsx): the depth chart in My school and the Compare window.
import type { Meta, StoryObj } from '@storybook/react';
import { DepthBoard } from '../DepthBoard';
import { CompareWindow } from '../CompareWindow';
import { DynastyStory } from './sampleDynasty';
import type { Dynasty } from '../../../core/dynasty/model';

const meta: Meta = { title: 'Dynasty/Recruiting' };
export default meta;
type S = StoryObj;

const dark = (g: Record<string, unknown>) => g.theme === 'dark';
const rs = (d: Dynasty) => d.offseason!.recruiting!;

export const DepthChart: S = { render: (_, c) => <DynastyStory stage="recruiting" dark={dark(c.globals)}>{(d) => <DepthBoard team={d.userTeams[0]} />}</DynastyStory> };
export const DepthChartWithCommits: S = { render: (_, c) => <DynastyStory stage="recruiting" dark={dark(c.globals)}>{(d) => <DepthBoard team={d.userTeams[0]} showCommits />}</DynastyStory> };

/** A portal player (all his ratings shown) against your best at his position. */
export const CompareTransfer: S = {
  render: (_, c) => (
    <DynastyStory stage="recruiting" dark={dark(c.globals)}>
      {(d) => {
        const t = d.userTeams[0];
        const p = rs(d).prospects.filter((x) => x.id > 0 && x.committed === null && x.from !== t).sort((a, b) => b.stars - a.stars || b.player.ovr - a.player.ovr)[0];
        return <CompareWindow p={p} team={t} onClose={() => {}} />;
      }}
    </DynastyStory>
  ),
};

/** A high-school prospect not scouted yet: his side shows "?" until his ratings are scouted. */
export const CompareUnscouted: S = {
  render: (_, c) => (
    <DynastyStory stage="recruiting" dark={dark(c.globals)}>
      {(d) => {
        const p = rs(d).prospects.filter((x) => x.id < 0 && x.committed === null).sort((a, b) => b.stars - a.stars)[0];
        return <CompareWindow p={p} team={d.userTeams[0]} onClose={() => {}} />;
      }}
    </DynastyStory>
  ),
};

/** One of your own players in the portal: he isn't on the right side; your commitments at his position are. */
export const CompareOwnPortalPlayer: S = {
  render: (_, c) => (
    <DynastyStory stage="recruiting" dark={dark(c.globals)}>
      {(d) => {
        const t = d.userTeams[0];
        const p = rs(d).prospects.filter((x) => x.id > 0 && x.from === t).sort((a, b) => b.player.ovr - a.player.ovr)[0];
        return <CompareWindow p={p} team={t} onClose={() => {}} />;
      }}
    </DynastyStory>
  ),
};
