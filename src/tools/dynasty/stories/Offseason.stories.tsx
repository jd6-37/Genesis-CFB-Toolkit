// The Offseason page on the sample dynasty: Players leaving (its Next buttons) and recruiting week by week.
import type { Meta, StoryObj } from '@storybook/react';
import { useContext, useState } from 'react';
import { Offseason, type OffseasonActions } from '../OffseasonPage';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';
import type { Dynasty } from '../../../core/dynasty/model';

const meta: Meta = { title: 'Dynasty/Offseason' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

/** The page with its saves kept in the story, so its buttons move the offseason on. */
function Live() {
  const ctx = useContext(Ctx)!;
  const [d, setD] = useState<Dynasty>(ctx.d);
  const actions = { commit: async (next: Dynasty) => setD(next), run: async (_: string, f: () => Promise<void>) => f(), getRom: async () => null, downloadRom: () => {} } as unknown as OffseasonActions;
  return <Ctx.Provider value={{ ...ctx, d, commit: async (n) => setD(n) }}><Offseason actions={actions} busy={null} /></Ctx.Provider>;
}

export const PlayersLeaving: S = { render: (_, c) => <DynastyStory stage="leaving" dark={dark(c.globals)}>{() => <Live />}</DynastyStory> };
export const RecruitingWeek: S = { render: (_, c) => <DynastyStory stage="recruiting" dark={dark(c.globals)}>{() => <Live />}</DynastyStory> };
