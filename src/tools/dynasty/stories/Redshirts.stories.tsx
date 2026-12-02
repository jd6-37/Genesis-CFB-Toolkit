// Redshirts (1994 dynasties, redshirts.ts): the Depth chart step's list of who redshirts this season. The sample
// dynasty is a 2026 one, so the story shows it as a 1994 dynasty (only this section reads the edition here), with
// its SR+ players as seniors (a 1994 dynasty has no SR+).
import type { Meta, StoryObj } from '@storybook/react';
import { useContext } from 'react';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';
import { RedshirtNote } from '../OffseasonPage';

const meta: Meta = { title: 'Dynasty/Redshirts' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

function As1994({ none }: { none?: boolean }) {
  const ctx = useContext(Ctx)!;
  const d = { ...ctx.d, edition: '1994' as const, players: ctx.d.players.map((p) => ({ ...p, cls: p.cls === 'SR+' ? ('SR' as const) : p.cls, rs: none ? true : p.rs })) };
  return <Ctx.Provider value={{ ...ctx, d }}><RedshirtNote team={d.userTeams[0]} /></Ctx.Provider>;
}
/** The list under the Depth chart step's lineup: everyone off the Active Roster who hasn't redshirted. */
export const DepthStepList: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <As1994 />}</DynastyStory> };
/** When every backup has already redshirted. */
export const NobodyRedshirts: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <As1994 none />}</DynastyStory> };
