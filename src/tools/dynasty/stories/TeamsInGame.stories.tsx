// Teams in the game (TeamsPanel.tsx, H-080) on the sample dynasty, at the offseason's depth chart step: the panel
// with a team already replaced (its "Bring back" row and the custom team), the replace window and the bring-back
// window. Storybook has no ROM, so the panel's Design and Open buttons wait for one and the windows skip the fit check.
import type { Meta, StoryObj } from '@storybook/react';
import { useContext, useMemo, useState } from 'react';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';
import { BringBackWindow, ReplaceWindow, TeamsInGame } from '../TeamsPanel';
import { incomingOf, replaceTeam } from '../../../core/dynasty/programs';
import { scratchTeam } from '../../designer/DesignerTool';
import type { Dynasty } from '../../../core/dynasty/model';

const meta: Meta = { title: 'Dynasty/Teams in the game', parameters: { viewport: { defaultViewport: 'portal' } } };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

const made = scratchTeam([0x22a, 0x226, 0xeee], undefined, 'Alabama Tech', 'Comets');

/** The sample with a team replaced by a made-up custom team (the first SEC-sized school that isn't the user's). */
function withReplaced(d: Dynasty): Dynasty {
  const slot = d.teams.find((t) => t.school === 'Auburn')?.index ?? d.teams.findIndex((t) => !d.userTeams.includes(t.index));
  return replaceTeam(d, slot, incomingOf(made, 'B'), { coach: 'pool', strength: 55, seed: 3 });
}

/** The sample as if before its first season (setup): its first season only, nothing imported, no offseason. */
const atSetup = (d: Dynasty): Dynasty => ({ ...d, offseason: undefined, seasons: [{ ...d.seasons[0], imports: [] }] });

function Live({ replaced, show, setup = false }: { replaced: boolean; show?: 'replace' | 'back'; setup?: boolean }) {
  const ctx = useContext(Ctx)!;
  const start = useMemo(() => { const base = setup ? atSetup(ctx.d) : ctx.d; return replaced ? withReplaced(base) : base; }, [ctx.d, replaced, setup]);
  const [d, setD] = useState<Dynasty>(start);
  const value = { ...ctx, d, commit: async (n: Dynasty) => setD(n), getRom: async () => null };
  return (
    <Ctx.Provider value={value}>
      <TeamsInGame setup={setup} />
      {show === 'replace' && <ReplaceWindow team={{ ...made, school: 'Gulf Coast', nickname: 'Pelicans' }} rom={null} onDone={async (n) => setD(n)} onClose={() => {}} />}
      {show === 'back' && d.away?.[0] && <BringBackWindow away={d.away[0]} onDone={async (n) => setD(n)} onClose={() => {}} />}
    </Ctx.Provider>
  );
}

export const Empty: S = { name: 'No teams changed yet', render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <Live replaced={false} />}</DynastyStory> };
export const Replaced: S = { name: 'A team replaced', render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <Live replaced />}</DynastyStory> };
export const Replace: S = { name: 'Replace window', render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <Live replaced={false} show="replace" />}</DynastyStory> };
export const BringBack: S = { name: 'Bring back window', render: (_, c) => <DynastyStory stage="carousel" dark={dark(c.globals)}>{() => <Live replaced show="back" />}</DynastyStory> };
export const Setup: S = { name: 'Setup: a custom team added (Remove, Walsh Report)', render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <Live replaced setup />}</DynastyStory> };
