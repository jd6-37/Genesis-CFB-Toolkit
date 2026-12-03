// The bowl picture (1994 dynasties, BowlsPage.tsx; the rule: core/dynasty/bowls.ts): the home page's card and the
// page with all 19 bowls. The sample dynasty is a 2026 one, so the story shows its season as a 1994 season: the
// same teams, records and rankings, invited by the 1994 rules (the conferences by their place in the list, so the
// tie-ins are only an illustration here).
import type { Meta, StoryObj } from '@storybook/react';
import { useContext, useMemo, type ReactNode } from 'react';
import { seasonView } from '../../../core/dynasty/derive';
import { Ctx } from '../ui';
import { BowlCard, BowlsPage } from '../BowlsPage';
import { DynastyStory } from './sampleDynasty';

const meta: Meta = { title: 'Dynasty/Bowl picture (1994)' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

function As1994({ children }: { children: ReactNode }) {
  const ctx = useContext(Ctx)!;
  const value = useMemo(() => { const d = { ...ctx.d, edition: '1994' as const }; return { ...ctx, d, v: seasonView(d, d.seasons[d.seasons.length - 1]) }; }, [ctx]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
const story = (body: ReactNode): S => ({ render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <As1994>{body}</As1994>}</DynastyStory> });

/** The home page's card during the season: your team's bowl as things stand, then the five major bowls. */
export const Card = story(<div style={{ maxWidth: 320 }}><BowlCard /></div>);
/** Scores → Bowl picture: all 19, your row marked. */
export const Page = story(<BowlsPage />);
