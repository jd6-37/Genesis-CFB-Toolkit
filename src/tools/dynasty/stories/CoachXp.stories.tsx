// The offseason's Spend coach XP step on the sample dynasty.
import type { Meta, StoryObj } from '@storybook/react';
import { useContext, useState } from 'react';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';
import type { Dynasty } from '../../../core/dynasty/model';
import { CoachXpStep } from '../CoachXpStep';
import { startOffseason } from '../../../core/dynasty/offseason';

const meta: Meta = { title: 'Dynasty/Spend coach XP' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

/** Spend coach XP (with 2,000 XP left from earlier seasons): the user team's coach with Manage XP on, the offseason started (the step as the app shows it). */
function LiveXp() {
  const ctx = useContext(Ctx)!;
  const [d, setD] = useState<Dynasty>(() => {
    const t = ctx.d.userTeams[0];
    const coaches = ctx.d.coaches!.map((c) => (c.team === t ? { ...c, manageXp: true, xp: (c.xp ?? 0) + 2000 } : c));
    return startOffseason({ ...ctx.d, coaches }, { seed: 7, force: true });
  });
  return <Ctx.Provider value={{ ...ctx, d, commit: async (n) => setD(n) }}><CoachXpStep onContinue={() => {}} busy={false} /></Ctx.Provider>;
}
export const Default: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <LiveXp />}</DynastyStory> };
