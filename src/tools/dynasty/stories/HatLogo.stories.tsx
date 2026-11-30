// Coach headshots with the school's logo on the cap or visor, at the sizes the app uses (120, 72, 48).
import type { Meta, StoryObj } from '@storybook/react';
import { useContext } from 'react';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';
import { Coach, CoachHeadshot, TeamCoach } from '../CoachPages';
import { coachLookChoices } from '../../../core/dynasty/coachLook';

const meta: Meta = { title: 'Dynasty/Coach hat logo' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

function Sheet() {
  const { d, v } = useContext(Ctx)!;
  const coaches = d.coaches!.filter((c) => c.team !== null);
  const pick = (hat: string) => coaches.filter((c) => coachLookChoices(c, v.season.year).hat === hat).slice(0, 3);
  const row = [...pick('cap'), ...pick('visor')];
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {[120, 72, 48].map((size) => (
        <div key={size} style={{ display: 'flex', gap: 16, alignItems: 'end' }}>
          {row.map((c) => <CoachHeadshot key={c.id} c={c} size={size} />)}
        </div>
      ))}
    </div>
  );
}
export const Sizes: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <Sheet />}</DynastyStory> };

/** The coach page's header (team colors, where team logos are sized up): the hat logo keeps its own size. */
function CoachPageHead() {
  const { d, v } = useContext(Ctx)!;
  const c = d.coaches!.find((x) => x.team !== null && coachLookChoices(x, v.season.year).hat === 'cap')!;
  return <Coach id={c.id} />;
}
export const CoachPage: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <CoachPageHead />}</DynastyStory> };

/** The team page's coach box (48 px headshot inline with his name): the logo stays on the cap. */
function TeamBox() {
  const { d, v } = useContext(Ctx)!;
  const c = d.coaches!.find((x) => x.team !== null && coachLookChoices(x, v.season.year).hat === 'cap')!;
  return <TeamCoach team={c.team!} />;
}
export const TeamCoachBox: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <TeamBox />}</DynastyStory> };
