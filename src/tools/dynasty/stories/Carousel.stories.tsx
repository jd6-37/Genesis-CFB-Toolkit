// The coaching carousel on the sample dynasty: the results window, the Coaches page with this offseason's hires, and
// a coach's page with the look editor.
import type { Meta, StoryObj } from '@storybook/react';
import { CarouselResults } from '../CarouselResults';
import { CarouselSummary } from '../CarouselStep';
import { useContext, useState } from 'react';
import { Coach, Coaches } from '../CoachPages';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';

const meta: Meta = { title: 'Dynasty/Coaching carousel' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

export const Results: S = { render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <CarouselResults onClose={() => {}} />}</DynastyStory> };
/** The later steps' line: a button that opens the window again (it opens by itself once, here too). */
export const ResultsButton: S = { render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <CarouselSummary />}</DynastyStory> };
export const CoachesWithNewHires: S = { render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <Coaches />}</DynastyStory> };

/** A coach's page with the look editor (jaw and neck too): the user team's head coach, his saves kept in the story. */
function LiveCoach() {
  const ctx = useContext(Ctx)!;
  const [d, setD] = useState(ctx.d);
  const id = d.coaches!.find((x) => x.team === d.userTeams[0])!.id;
  return <Ctx.Provider value={{ ...ctx, d, commit: async (n) => setD(n) }}><Coach id={id} /></Ctx.Provider>;
}
export const CoachPageLookEditor: S = { render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <LiveCoach />}</DynastyStory> };
