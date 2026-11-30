// Edit appearance on the sample dynasty: a player's (skin tone picker, hair, facial hair, headwear) and a coach's
// (the same face and hair options, plus age, hat and glasses). Press Edit appearance to open each.
import type { Meta, StoryObj } from '@storybook/react';
import { useContext } from 'react';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';
import { EditLook } from '../EditPlayer';
import { EditCoachLook } from '../CoachPages';

const meta: Meta = { title: 'Dynasty/Edit appearance' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

function PlayerLook() {
  const { d } = useContext(Ctx)!;
  const p = d.players.find((x) => x.status === 'active' && x.team === d.userTeams[0])!;
  return <EditLook p={p} />;
}
function CoachLookEd() {
  const { d } = useContext(Ctx)!;
  return <EditCoachLook c={d.coaches!.find((c) => c.team === d.userTeams[0])!} />;
}
export const Player: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <PlayerLook />}</DynastyStory> };
export const Coach: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <CoachLookEd />}</DynastyStory> };
