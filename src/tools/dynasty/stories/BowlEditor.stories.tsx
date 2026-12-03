// The bowl editor (1994 dynasties; BowlEditor.tsx, the rules: core/dynasty/bowlSetup.ts): the Conferences step's
// Bowls tab. The sample dynasty is a 2026 one, so the stories show its newest season as a 1994 season before its
// first save: the conference names in the menus are the sample's, an illustration only.
import type { Meta, StoryObj } from '@storybook/react';
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { defaultBowls } from '../../../core/dynasty/bowlSetup';
import { seasonView } from '../../../core/dynasty/derive';
import type { BowlSetup, Dynasty } from '../../../core/dynasty/model';
import { BowlEditor, BowlsStep } from '../BowlEditor';
import { Ctx } from '../ui';
import { DynastyStory } from './sampleDynasty';

const meta: Meta = { title: 'Dynasty/Bowl editor (1994)' };
export default meta;
type S = StoryObj;
const dark = (g: Record<string, unknown>) => g.theme === 'dark';

/** The sample as a 1994 dynasty; `open`: its newest season has no save yet, so the bowls can be edited. */
function As1994({ open, children }: { open: boolean; children: ReactNode }) {
  const ctx = useContext(Ctx)!;
  const value = useMemo(() => {
    const last = ctx.d.seasons[ctx.d.seasons.length - 1];
    const d = { ...ctx.d, edition: '1994' as const, seasonOneRom: true, seasons: [...ctx.d.seasons.slice(0, -1), open ? { ...last, imports: [] } : last] };
    return { ...ctx, d, v: seasonView(d, d.seasons[d.seasons.length - 1]) };
  }, [ctx, open]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
const story = (open: boolean, body: (d: Dynasty) => ReactNode): S => ({
  render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <As1994 open={open}><Ctx.Consumer>{(x) => body(x!.d)}</Ctx.Consumer></As1994>}</DynastyStory>,
});

/** A few edits against the 1994 bowls: a new name, a tie-in moved, several conferences, a rotating bowl, an earlier choice. */
function Edited({ d }: { d: Dynasty }) {
  const loaded = useMemo(() => defaultBowls(d), [d]);
  const [b, setB] = useState<BowlSetup>(() => {
    const x: BowlSetup = JSON.parse(JSON.stringify(loaded));
    x.names[10] = 'Outback Bowl';
    x.rows[2].first = { kind: 'champ', conf: 8 };
    x.rows[4].rotate = true;
    x.rows[6].second = { kind: 'next', confs: [] };
    const [r] = x.rows.splice(13, 1); x.rows.splice(1, 0, r);
    x.top.hosts[2] = 9; x.top.rotate = true; x.top.swap = true;
    return x;
  });
  const last = d.seasons[d.seasons.length - 1];
  return <BowlEditor teams={d.teams.map((t) => t.school)} confs={last.confNames} setup={b} loaded={loaded} onChange={setB} />;
}

/** The Bowls tab before the season's first save: the 1994 bowls, nothing changed yet. */
export const Step = story(true, () => <BowlsStep commit={async () => {}} busy={false} />);
/** Changed cards are outlined; the Liberty Bowl (moved up to choose 6th) shows the team list. */
export const Changed = story(true, (d) => <Edited d={d} />);
/** Once the season has started the bowls are set: the editor is read-only. */
export const Locked = story(false, () => <BowlsStep commit={async () => {}} busy={false} />);
