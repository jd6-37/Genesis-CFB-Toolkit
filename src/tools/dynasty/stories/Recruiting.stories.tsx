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

// ---- Advance to week N (WeekWindow.tsx): the sample's week 5 recruited for real; its commitments to Tulane
// (if the week gave none, the three best prospects interested in Tulane stand in, a story's data).
import { CommitScene, WeekWindow, weekNews, type WeekKind, type WeekNews } from '../WeekWindow';
import { frameOf } from '../../../core/dynasty/portrait';
import { recruitingWeek } from '../../../core/dynasty/recruiting';

function newsOf(d: Dynasty, fake: boolean): WeekNews {
  const t = d.userTeams[0], before = rs(d);
  const board = new Set(before.prospects.filter((p) => p.committed === null).sort((a, b) => (b.interest[t] ?? 0) - (a.interest[t] ?? 0)).slice(0, 25).map((p) => p.id));
  const after = rs(recruitingWeek(d, {}));
  const n = weekNews(before, after, [t], { [t]: board });
  if (!fake || n.commits.length) return n;
  const commits = after.prospects.filter((p) => p.committed === null && (p.interest[t] ?? 0) > 0).sort((a, b) => (b.interest[t] ?? 0) - (a.interest[t] ?? 0)).slice(0, 3)
    .sort((a, b) => b.stars - a.stars).map((p) => ({ p, team: t }));
  return { ...n, commits };
}
const ww = (phase: 'confirm' | 'working' | 'done', opts: { fake?: boolean; none?: boolean; unspent?: number; kind?: WeekKind } = {}): S => ({
  render: (_, c) => (
    <DynastyStory stage="recruiting" dark={dark(c.globals)}>
      {(d) => {
        const news = phase === 'done' ? (opts.none ? { commits: [], elsewhere: [] } : newsOf(d, !!opts.fake)) : null;
        return <WeekWindow phase={phase} kind={opts.kind ?? 'week'} nextWeek={rs(d).week + 2} unspent={opts.unspent ?? 0} news={news} onConfirm={() => {}} onClose={() => {}} />;
      }}
    </DynastyStory>
  ),
});
export const AdvanceConfirm = ww('confirm', { unspent: 350 });
export const SimRestConfirm = ww('confirm', { kind: 'simRest' });
export const SigningConfirm = ww('confirm', { kind: 'signing' });
export const AdvanceWorking = ww('working');
export const AdvanceCommits = ww('done', { fake: true });
export const AdvanceNoCommits = ww('done', { none: true });

/** The seated body by weight (lean, athletic, big, huge) and height: one prospect of each, lightest first. */
export const SeatedFrames: S = {
  render: (_, c) => (
    <DynastyStory stage="recruiting" dark={dark(c.globals)}>
      {(d) => {
        const t = d.userTeams[0];
        const pick = (['lean', 'athletic', 'big', 'huge'] as const).map((f) => rs(d).prospects.filter((p) => frameOf(p.player.weight) === f && Object.keys(p.interest).length > 2).sort((a, b) => b.stars - a.stars)[0]).filter(Boolean);
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {pick.map((p) => <div key={p.id}><CommitScene p={p} team={t} /><p>{p.player.pos}, {Math.floor(p.player.heightIn / 12)}&apos;{p.player.heightIn % 12}&quot;, {p.player.weight} lb ({frameOf(p.player.weight)})</p></div>)}
          </div>
        );
      }}
    </DynastyStory>
  ),
};
