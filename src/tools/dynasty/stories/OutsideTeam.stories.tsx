// An opponent outside the game's teams (ui.tsx OutsideTeam; core/dynasty/outside.ts): an FCS / I-AA school of the
// first season's Real schedule. It has the ROM's generic logo, when the dynasty's art has it, and no link.
// The sample dynasty has no such games, so the stories put two into a team's schedule rows: an illustration only
// (the logo here is a team's own, standing in for the ROM's generic one).
import type { Meta, StoryObj } from '@storybook/react';
import { useContext, useMemo, type ReactNode } from 'react';
import { Table } from '../../../ui';
import { Ctx, OutsideTeam, TeamLink } from '../ui';
import { DynastyStory } from './sampleDynasty';

const meta: Meta = { title: 'Dynasty/Outside opponent (FCS, I-AA)' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

/** The sample with two named outside opponents; `logo`: its art has their shared logo. */
function WithOutside({ logo, children }: { logo: boolean; children: ReactNode }) {
  const ctx = useContext(Ctx)!;
  const value = useMemo(() => {
    const n = ctx.d.teams.length;
    const art = ctx.art ? [...ctx.art.slice(0, n), ...(logo ? [ctx.art[0]] : [])] : null;
    return { ...ctx, art, d: { ...ctx.d, outside: { 170: 'UC Davis (FCS)', 171: 'Youngstown (FCS)' } } };
  }, [ctx, logo]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function Rows() {
  return (
    <Table figures>
      <tbody>
        <tr><td className="ui-left dy-dim">Week 1</td><td className="ui-left">vs. <OutsideTeam team={170} /></td><td><span className="dy-w">W 41-10</span></td></tr>
        <tr><td className="ui-left dy-dim">Week 2</td><td className="ui-left">at <TeamLink team={1} /></td><td><span className="dy-l">L 17-24</span></td></tr>
        <tr><td className="ui-left dy-dim">Week 3</td><td className="ui-left">vs. <OutsideTeam team={171} /></td><td></td></tr>
        <tr><td className="ui-left dy-dim">Week 4</td><td className="ui-left">vs. <OutsideTeam team={199} /></td><td></td></tr>
      </tbody>
    </Table>
  );
}
const story = (logo: boolean): S => ({
  render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <WithOutside logo={logo}><Rows /></WithOutside>}</DynastyStory>,
});

/** With the ROM's logo for these opponents. Week 4: a dynasty without the opponent's name. */
export const WithLogo: S = story(true);
/** A dynasty whose art has no logo for them yet (made before v2.2.0, logos not updated). */
export const NoLogo: S = story(false);
