// Offseason rules on the sample dynasty (it has coaches): the Coaches part with the job security slider.
import type { Meta, StoryObj } from '@storybook/react';
import { useContext, useState } from 'react';
import { Rules } from '../RulesPage';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';
import type { Dynasty } from '../../../core/dynasty/model';
import type { OffseasonActions } from '../OffseasonPage';

const meta: Meta = { title: 'Dynasty/Offseason rules' };
export default meta;
type S = StoryObj;

/** The page with its saves kept in the story, so the switches and the slider move. */
function Live({ start }: { start?: Partial<Dynasty> }) {
  const ctx = useContext(Ctx)!;
  const [d, setD] = useState<Dynasty>({ ...ctx.d, ...start });
  const actions = { commit: async (next: Dynasty) => setD(next), run: async (_: string, f: () => Promise<void>) => f() } as unknown as OffseasonActions;
  return <Ctx.Provider value={{ ...ctx, d }}><Rules actions={actions} busy={null} /></Ctx.Provider>;
}

const dark = (g: Record<string, unknown>) => g.theme === 'dark';
export const Default: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <Live />}</DynastyStory> };
export const LowJobSecurity: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <Live start={{ coachSecurity: 2 }} />}</DynastyStory> };
