import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Button, Check, Combobox, Confirm, Segments, Stepper, Field, LinkSwitch, FileButton, DataTable, Empty, Masthead, Meter, Modal, NavBar, Note, Num, PageHead, Row, Select, Stat, Steps, SubHead, Table, Tabs, ThemeToggle } from './index';

const meta: Meta = { title: 'Components' };
export default meta;
type Story = StoryObj;

export const Buttons: Story = {
  render: () => (
    <Row>
      <Button>Download the 2027 ROM</Button>
      <Button variant="quiet">Later</Button>
      <Button variant="danger">Release him</Button>
      <Button disabled>Import a save</Button>
      <Button href="#records" variant="quiet">Records book</Button>
      <Button variant="link">Undo changes to Tulane</Button>
      <Button variant="link" strong>Sam Reyes</Button>
    </Row>
  ),
};

/** A file picker (it opens the computer's file window) and a message with a list inside. */
export const FilesAndBlocks: Story = {
  render: () => (
    <>
      <Row><FileButton label="Load season file" accept=".json" onFile={() => {}} /><FileButton variant="quiet" label="Use a .bps file" accept=".bps" multiple onFiles={() => {}} /></Row>
      <Note kind="error" block><p>Two rows can't be used:</p><ul><li>Row 4: no jersey number</li><li>Row 9: unknown team</li></ul></Note>
    </>
  ),
};

export const Notes: Story = {
  render: () => (
    <>
      <Note>The season has started: its schedule is set.</Note>
      <Note kind="ok">Week 2: Texas State plays Texas; Troy plays Rice instead.</Note>
      <Note kind="error">This save's season wasn't started with a ROM from this app.</Note>
    </>
  ),
};

export const PageHeads: Story = {
  render: () => (
    <>
      <PageHead title="Records book" actions={<Select label="School" hideLabel value="" options={[{ value: '', label: 'Whole league' }, { value: 1, label: 'Texas State' }]} onChange={() => {}} />}>
        League records since 2026.
      </PageHead>
      <SubHead>Passing yards in a season</SubHead>
    </>
  ),
};

const rows = [
  { team: 'Texas', conf: '0-0', all: '2-0', pf: 66, pa: 38 },
  { team: 'Texas State', conf: '0-0', all: '1-1', pf: 63, pa: 52 },
  { team: 'Ole Miss', conf: '0-0', all: '2-0', pf: 41, pa: 12 },
];
export const Tables: Story = {
  render: () => (
    <>
      <DataTable
        rows={rows}
        rowKey={(r) => r.team}
        mine={(r) => r.team === 'Texas State'}
        columns={[
          { key: 'team', label: 'Team', left: true, cell: (r) => r.team },
          { key: 'conf', num: true, label: 'Conf', cell: (r) => r.conf },
          { key: 'all', num: true, label: 'Overall', cell: (r) => r.all },
          { key: 'pf', num: true, label: 'PF', cell: (r) => r.pf },
          { key: 'pa', num: true, label: 'PA', cell: (r) => r.pa },
        ]}
      />
      <SubHead>No rows</SubHead>
      <DataTable rows={[]} rowKey={() => 0} columns={[]} empty="No stats yet." />
    </>
  ),
};

export const Stats: Story = {
  render: () => (
    <Row>
      <Stat label="Offense" value={72} />
      <Stat label="Defense" value={60} />
      <Stat label="Speed" value={85} note="50th of 276 HBs" />
      <Stat label="Passing yards" value={<Num value={12757} />} />
    </Row>
  ),
};

function ThemeDemo() {
  const [dark, setDark] = useState(false);
  return <div style={{ background: 'var(--masthead)', padding: 'var(--sp-4)' }}><ThemeToggle dark={dark} onChange={setDark} /></div>;
}
/** The switch only; the Dynasty app sets data-theme from it. */
export const ThemeSwitch: Story = { render: () => <ThemeDemo /> };

/** An editor table: compact dropdowns and fields in the cells; a changed row and changed cells are marked. */
export const EditTable: Story = {
  render: () => (
    <Table edit>
      <thead><tr><th>Pos</th><th>No.</th><th>Speed</th><th>Hands</th></tr></thead>
      <tbody>
        <tr>
          <th scope="row">HB1</th>
          <td><Field label="HB1 jersey number" hideLabel compact digits maxLength={2} value="4" onChange={() => {}} onBlur={() => {}} /></td>
          <td><Select label="HB1 Speed" hideLabel compact tone="strong" value={86} options={[{ value: 80, label: '80' }, { value: 86, label: '86' }]} onChange={() => {}} /></td>
          <td><Select label="HB1 Hands" hideLabel compact tone="dim" value={13} options={[{ value: 13, label: '13' }, { value: 20, label: '20' }]} onChange={() => {}} /></td>
        </tr>
        <tr className="ui-row-mine">
          <th scope="row">HB2</th>
          <td><Field label="HB2 jersey number" hideLabel compact digits maxLength={2} value="28" onChange={() => {}} onBlur={() => {}} /></td>
          <td><Select label="HB2 Speed" hideLabel compact changed value={80} options={[{ value: 80, label: '80' }, { value: 86, label: '86' }]} onChange={() => {}} /></td>
          <td><Select label="HB2 Hands" hideLabel compact value={53} options={[{ value: 53, label: '53' }, { value: 60, label: '60' }]} onChange={() => {}} /></td>
        </tr>
      </tbody>
    </Table>
  ),
};

/** Checkboxes: a short phrase, a longer explanation, and one that can't be changed. */
export const Checks: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 'var(--sp-3)', maxWidth: '60ch' }}>
      <Check checked onChange={() => {}}>Only teams on this ROM (36)</Check>
      <Check checked={false} onChange={() => {}}>Show offensive linemen 25 lb heavier on the roster screen (display only). The conversion keeps the original weights so the line play stays the same.</Check>
      <Check checked={false} disabled onChange={() => {}}>Use the 2026 Walsh Reports for these teams</Check>
    </div>
  ),
};

/** A hand-written table: a caption, a word column inside figures, and a totals row. */
export const HandTable: Story = {
  render: () => (
    <Table figures>
      <caption>Rushing</caption>
      <thead><tr><th className="ui-left">Season</th><th>Class</th><th>Att</th><th>Yds</th><th>TD</th></tr></thead>
      <tbody>
        <tr><td className="ui-left">2026</td><td className="ui-text">SO</td><td>148</td><td>812</td><td>7</td></tr>
        <tr><td className="ui-left">2027</td><td className="ui-text">JR</td><td>201</td><td>1,204</td><td>12</td></tr>
        <tr className="ui-total"><td className="ui-left" colSpan={2}>Career</td><td>349</td><td>2,016</td><td>19</td></tr>
      </tbody>
    </Table>
  ),
};

export const EmptyState: Story = {
  render: () => <Empty><p>Awards are handed out once a season is over: import the save after the national championship game.</p></Empty>,
};

function ModalDemo() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open the window</Button>
      {open && (
        <Modal title="Download the 2027 ROM" onClose={() => setOpen(false)} actions={<><Button onClick={() => setOpen(false)}>Download the 2027 ROM</Button><Button variant="quiet" onClick={() => setOpen(false)}>Later</Button></>}>
          <p>The 2027 season is set up. Download its ROM and start a New Season in the game with it.</p>
        </Modal>
      )}
    </>
  );
}
export const Modals: Story = { render: () => <ModalDemo /> };

/** A wide window (720 px on big screens): a headline's game, two teams side by side (user, 2026-11-26). */
export const ModalWide: Story = {
  render: () => (
    <Modal wide title="The Battle for the Bell goes to Tulane" sub="Week 4, the Battle for the Bell" onClose={() => {}} actions={<><Button>Week 4 scores</Button><Button variant="quiet">Close</Button></>}>
      <p>Southern Miss 17, Tulane 24. Final, at Tulane.</p>
      <p>Tulane has won 3 straight in the series. Biggest win: Tulane 45-10 (2028).</p>
    </Modal>
  ),
};

/** A window with a picture beside the title and a line under it (the box score of a player's game). */
export const ModalWithMedia: Story = {
  render: () => (
    <Modal title="Sam Reyes" media={<div style={{ width: 64, height: 64, background: 'var(--row)' }} />} sub="#22 HB, Texas State" onClose={() => {}} actions={<><Button>Player page</Button><Button variant="quiet">Close</Button></>}>
      <p>184 rushing yards and three touchdowns: Texas State 34, Rice 20.</p>
    </Modal>
  ),
};

function TabsDemo() {
  const [tab, setTab] = useState<'board' | 'prospects' | 'portal' | 'school' | 'classes'>('board');
  return (
    <>
      <Tabs label="Recruiting sections" value={tab} onChange={setTab} tabs={[
        { value: 'board', label: 'Board', count: 12 }, { value: 'prospects', label: 'Prospects' }, { value: 'portal', label: 'Transfer portal' },
        { value: 'school', label: 'My school' }, { value: 'classes', label: 'Top classes' },
      ]} />
      <p>The open section: {tab}.</p>
    </>
  );
}
/** The sections of a hub page; a count is optional. */
export const TabsRow: Story = { render: () => <TabsDemo /> };

/** Shares from 0 to 1: a prospect's top schools, the user's school in its team color. */
export const Meters: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 32px', gap: '8px 12px', alignItems: 'center', maxWidth: 420 }}>
      <b>Texas State</b><Meter value={0.78} label="Interest in Texas State" color="#501214" /><span>78</span>
      <span>Houston</span><Meter value={0.66} label="Interest in Houston" /><span>66</span>
      <span>UTSA</span><Meter value={0.58} label="Interest in UTSA" /><span>58</span>
    </div>
  ),
};

/** A process in order: steps before the current one are done; a step with a link can be jumped to. On a phone only the current step shows. */
export const StepsBar: Story = {
  render: () => (
    <Steps label="Offseason steps" current={2} steps={[
      { label: 'Projected depth chart' }, { label: 'Players leaving' }, { label: 'Recruiting' }, { label: 'Signing day and cuts' },
      { label: 'Training results' }, { label: 'Depth chart', href: '#depth' }, { label: 'Schedule', href: '#schedule' }, { label: 'Download the ROM', href: '#rom' },
    ]} />
  ),
};

/** Dropdowns and one-line fields: plain, with groups, compact (for table cells), and a field with a note. */
export const Fields: Story = {
  render: () => (
    <Row>
      <Select label="Class" value="JR" options={['FR', 'SO', 'JR', 'SR'].map((x) => ({ value: x, label: x }))} onChange={() => {}} />
      <Select
        label="Team" value={1}
        options={[{ value: 1, label: 'Texas State', group: 'Your teams' }, { value: 2, label: 'Rice', group: 'All teams' }, { value: 3, label: 'Troy', group: 'All teams' }]}
        onChange={() => {}}
      />
      <Select label="Position of Sam Reyes" hideLabel compact value="HB1" options={[{ value: 'HB1', label: 'HB1 ★' }, { value: 'HB2', label: 'HB2 ★' }]} onChange={() => {}} />
      <Field label="First name" value="Sam" onChange={() => {}} />
      <Field label="Awareness" type="number" min={0} max={100} value="71.5" note="In the game: 72" onChange={() => {}} />
      <Field label="Search" type="search" value="" placeholder="Name or hometown" onChange={() => {}} />
      <Field label="Conference name" value="" maxLength={12} invalid note="0/12" onChange={() => {}} />
      <Select label="Move Rice to another conference" hideLabel compact value="" placeholder="Move" options={[{ value: 0, label: 'SEC' }, { value: 1, label: 'Big 12' }]} onChange={() => {}} />
    </Row>
  ),
};

/** An app's header with its main menu (Dynasty's; the Toolkit keeps its own title block). */
export const MastheadAndNav: Story = {
  render: () => (
    <Masthead
      title="My Dynasty" sub="2027, Week 3" href="#home"
      left={<><a href="#toolkit">Mod Toolkit</a><ThemeToggle dark={false} onChange={() => {}} /></>}
      right={<div style={{ width: 64, height: 64, background: 'var(--on-masthead)', opacity: 0.2 }} />}
    >
      <NavBar label="Dynasty" items={[
        { label: 'Home', href: '#home', current: true }, { label: 'Scores', href: '#scores' }, { label: 'Standings', href: '#standings' },
        { label: 'Teams', href: '#teams' }, { label: 'Offseason', href: '#offseason', off: true }, { label: 'Manage', href: '#manage' },
      ]} />
    </Masthead>
  ),
};

/** Linked choices in one box (the site's roster editions and views): each choice is its own page. */
export const LinkSwitchStory: Story = {
  name: 'LinkSwitch',
  render: () => (
    <LinkSwitch label="Edition" items={[
      { label: '2026', href: '#2026', current: true }, { label: '1994', href: '#1994' }, { label: '1994 original', href: '#original' }, { label: 'Historic', href: '#historic' },
    ]} />
  ),
};

/** A field that filters a list to pick from (a team among 138). */
export const ComboboxStory: Story = {
  name: 'Combobox',
  render: () => (
    <div style={{ maxWidth: 360, minHeight: 360 }}>
      <Combobox label="Go to a team" placeholder="Type a school" onPick={() => {}} options={[
        { value: 'byu', label: 'BYU', sub: 'Cougars, Provo' }, { value: 'alabama', label: 'Alabama', sub: 'Crimson Tide, Tuscaloosa' },
        { value: 'army', label: 'Army', sub: 'Black Knights, West Point' }, { value: 'auburn', label: 'Auburn', sub: 'Tigers, Auburn' },
      ]} />
    </div>
  ),
};

/** Choices that filter what's under them (a roster by position group). `side`: a column at the left from 760 px. */
export const SegmentsStory: Story = {
  name: 'Segments',
  render: () => {
    const [g, setG] = useState('WR');
    return (
      <div className="ui-sided">
        <Segments label="Positions" side value={g} onChange={setG} options={['All', 'QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB'].map((x) => ({ value: x, label: x }))} />
        <Table figures>
          <thead><tr><th className="ui-left">Name</th><th>OVR</th></tr></thead>
          <tbody><tr><td className="ui-left">Marcus Hale ({g})</td><td>90</td></tr><tr><td className="ui-left">Dorian Webb ({g})</td><td>85</td></tr></tbody>
        </Table>
      </div>
    );
  },
};

/** A value a step at a time (an NIL offer): − and +, ◀ ▶ on a controller. At the limits a button turns off. */
export const StepperStory: Story = {
  name: 'Stepper',
  render: () => {
    const [v, setV] = useState(1_200_000);
    const fmt = (x: number) => `$${(x / 1e6).toFixed(2).replace(/0$/, '')}M`;
    return (
      <div style={{ display: 'grid', gap: 16, maxWidth: 360 }}>
        <Stepper label="NIL offer" value={fmt(v)} onDown={() => setV(Math.max(0, v - 100_000))} onUp={() => setV(Math.min(3_000_000, v + 100_000))} downLabel="$100,000 less" upLabel="$100,000 more" atMin={v <= 0} atMax={v >= 3_000_000} />
        <Stepper label="At the top" value="$3M" onDown={() => {}} onUp={() => {}} downLabel="less" upLabel="more" atMax />
        <Stepper label="Off" value="$0" onDown={() => {}} onUp={() => {}} downLabel="less" upLabel="more" disabled />
      </div>
    );
  },
};

/** Confirm: the warning before an action that can't be undone (safe button first, the action in the danger style). */
export const ConfirmWarning: StoryObj = {
  render: () => (
    <Confirm
      title="Start the offseason over?"
      lose={['The coaching carousel: who was fired, retired and hired', 'Your projected depth chart', 'Who left your team and who entered the transfer portal', 'Recruiting: 3 weeks done, your board and offers, and 5 commitments to you']}
      keep={['The 2026 season, its results and your imported saves', 'Coach XP you already spent']}
      note="The offseason starts again from the end of the season, and everything in it is decided again."
      go="Start the offseason over" stay="Keep going" onGo={() => {}} onStay={() => {}}
    />
  ),
};
