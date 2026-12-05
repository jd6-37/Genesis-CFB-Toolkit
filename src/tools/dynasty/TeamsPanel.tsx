// Teams in the game (H-080, user 2026-12-04): between seasons (and at setup), put a custom team from the Team Designer
// in place of a team in the game, or bring back a team replaced earlier. The team that leaves is saved with its
// history, art and players (programs.ts). Mockups "Team Designer (mockups)" D2-D4, approved.
import { newTeamWalsh } from '../../core/dynasty/walshNewTeam';
import { showReport } from '../../core/walshReports';
import type { Report } from '../../core/walsh';
import { WalshField } from '../walsh/WalshEditor';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Check, Field, FileButton, Modal, Note, Select, Stepper, SubHead } from '../../ui';
import type { DCoach } from '../../core/dynasty/coaches';
import type { Dynasty } from '../../core/dynasty/model';
import {
  bringBack, canChangeTeams, removeCustomAtSetup, defaultHire, incomingOf, poolCoaches, programSummary, replaceTeam, starsOfStrength, type BringBackOptions, type DAway, type HeadCoach,
} from '../../core/dynasty/programs';
import { COACH_RATINGS, COACH_RATING_LABELS, coachOvr, type CoachRatings } from '../../core/dynasty/coaches';
import { gradeOfTeam } from '../../core/dynasty/programIds';
import { GRADES } from '../../core/dynasty/academics';
import { rivalriesOf } from '../../core/dynasty/schedule';
import { rivalryOf } from '../../core/dynasty/rivalries';
import { dynastyArt } from '../../core/dynasty/art';
import { INDEPENDENT } from '../../core/dynasty/derive';
import { writeProblems } from '../../core/designer/write';
import { readTeamFile } from '../../core/designer/teamFile';
import type { CustomTeam } from '../../core/designer/team';
import { openRom, type OpenedRom } from '../../core/romfile';
import { DesignerTool } from '../designer/DesignerTool';
import { TeamMark, useDyn } from './ui';
import '../designer/designer.css';

/** A radio card (the Upgrade page's version picker). */
function Choice<T extends string>({ name, value, on, title, children, onPick }: { name: string; value: T; on: T; title: string; children: ReactNode; onPick: (v: T) => void }) {
  return (
    <label className={`dy-ed${value === on ? ' is-on' : ''}`}>
      <span className="dy-ed-top">
        <input type="radio" name={name} checked={value === on} onChange={() => onPick(value)} />
        <strong>{title}</strong>
      </span>
      <p className="dy-ed-text">{children}</p>
    </label>
  );
}

const headCoach = (d: Dynasty, slot: number): DCoach | undefined => d.coaches?.find((c) => c.team === slot && c.status === 'coach');
const nextYear = (d: Dynasty) => (d.offseason ? d.offseason.year + 1 : d.seasons[d.seasons.length - 1].year);
const confOf = (d: Dynasty, slot: number) => {
  const s = d.seasons[d.seasons.length - 1];
  return s.conf[slot] === INDEPENDENT ? 'Independent' : s.confNames[s.conf[slot]];
};

/** The teams a team can go in place of, A to Z, with their conference. */
function slotOptions(d: Dynasty) {
  return d.teams.map((t) => ({ value: String(t.index), label: `${t.school} (${confOf(d, t.index)})` })).sort((a, b) => a.label.localeCompare(b.label));
}

/** A school's protected rivalries, as text ("Alabama (Iron Bowl), Georgia"). */
function rivalsText(d: Dynasty, school: string): string {
  const list = rivalriesOf(d).filter((r) => r.a === school || r.b === school).map((r) => (r.a === school ? r.b : r.a));
  return list.map((o) => { const n = rivalryOf(school, o); return n ? `${o} (${n})` : o; }).join(', ');
}

function CoachChoice({ d, slot, value, onPick }: { d: Dynasty; slot: number; value: 'pool' | 'stay'; onPick: (v: 'pool' | 'stay') => void }) {
  const c = headCoach(d, slot);
  const school = d.teams[slot].school;
  if (!c) return null;
  return (
    <fieldset className="dy-eds">
      <legend>Coach {c.name}</legend>
      <div className="dy-eds-grid">
        <Choice name="dy-coach" value="pool" on={value} title={`Leaves ${school} and joins the coach pool`} onPick={onPick}>Any school can hire him. If {school} comes back, it gets a new coach.</Choice>
        <Choice name="dy-coach" value="stay" on={value} title={`Stays with ${school}`} onPick={onPick}>He leaves the game with the team and comes back with it.</Choice>
      </div>
    </fieldset>
  );
}

const BLANK: CoachRatings = { passing: 60, running: 60, defense: 60, recruiting: 60, development: 60 };

/** The new team's head coach (user, 2026-12-05): one from the coach pool, or one the user creates. Either way he's a
 *  regular dynasty coach from then on (the carousel, his record and his page). `value` null = the pool's default. */
function HeadCoachChoice({ d, school, not, value, onChange }: { d: Dynasty; school: string; not?: number; value: HeadCoach | null; onChange: (h: HeadCoach | null) => void }) {
  const pool = useMemo(() => poolCoaches(d, not), [d, not]);
  const first = defaultHire(d, not);
  const [mode, setMode] = useState<'pool' | 'create'>(value?.kind ?? 'pool');
  const [name, setName] = useState(value?.kind === 'create' ? value.name : '');
  const [age, setAge] = useState(value?.kind === 'create' ? String(value.age) : '40');
  const [r, setR] = useState<CoachRatings>(value?.kind === 'create' ? value.ratings : BLANK);
  if (!d.coaches) return null;
  const made = (n = name, a = age, rr = r) => onChange(n.trim() ? { kind: 'create', name: n, age: Number(a), ratings: rr } : null);
  const picked = value?.kind === 'pool' ? value.id : first?.id;
  return (
    <fieldset className="dy-eds">
      <legend>{school}'s head coach</legend>
      <div className="dy-eds-grid">
        <Choice name="dy-head" value="pool" on={mode} title="Hire from the coach pool" onPick={() => { setMode('pool'); onChange(null); }}>
          {first ? `${first.name} (${coachOvr(first.ratings)}) unless you pick another.` : 'The pool is empty.'}
        </Choice>
        <Choice name="dy-head" value="create" on={mode} title="Create a coach" onPick={() => { setMode('create'); made(); }}>
          A new coach of your own, with his name and ratings.
        </Choice>
      </div>
      {mode === 'pool' && pool.length > 0 && (
        <Select label="Coach" value={String(picked ?? '')} onChange={(v) => onChange(Number(v) === first?.id ? null : { kind: 'pool', id: Number(v) })}
          options={pool.map((c) => ({ value: String(c.id), label: `${c.name}, OVR ${coachOvr(c.ratings)}${c.poolNote ? ` (${c.poolNote})` : ''}` }))} />
      )}
      {mode === 'create' && (
        <>
          <div className="dy-createcoach-fields">
            <Field label="Name" value={name} maxLength={30} onChange={(v) => { setName(v); made(v); }} />
            <Field label="Age" type="number" min={25} max={85} value={age} onChange={(v) => { setAge(v); made(name, v); }} />
            {COACH_RATINGS.map((k) => (
              <Field key={k} label={COACH_RATING_LABELS[k]} type="number" min={30} max={99} value={String(r[k])} onChange={(x) => { const rr = { ...r, [k]: Number(x) }; setR(rr); made(name, age, rr); }} />
            ))}
          </div>
          <p className="dy-small">OVR {coachOvr(r)}. He's a regular coach from then on: the coaching carousel can move him, and he can be fired or retire.</p>
        </>
      )}
    </fieldset>
  );
}

/** Put a custom team in place of a team in the game (mockup D3). */
export function ReplaceWindow({ team, rom, onDone, onClose }: { team: CustomTeam; /** For the fit check (null in Storybook: no ROM there). */ rom: Uint8Array | null; onDone: (d: Dynasty, slot: number) => Promise<void>; onClose: () => void }) {
  const { d } = useDyn();
  const options = useMemo(() => slotOptions(d), [d]);
  const [slot, setSlot] = useState(Number(options[0]?.value ?? 0));
  const [coach, setCoach] = useState<'pool' | 'stay'>('pool');
  const [strength, setStrength] = useState(50);
  const [stars, setStars] = useState<number | null>(null);
  const [grade, setGrade] = useState('C');
  const [mine, setMine] = useState<boolean | null>(null);
  const [head, setHead] = useState<HeadCoach | null>(null);
  const [error, setError] = useState<string | null>(null);
  const old = d.teams[slot];
  const coachIt = mine ?? d.userTeams.includes(slot);
  const leaving = headCoach(d, slot)?.id;
  const fit = useMemo(() => (rom ? writeProblems(rom, slot, team) : []), [rom, slot, team]);
  const prestige = stars ?? starsOfStrength(d.teams.length, strength);
  const rivals = rivalsText(d, old.school);
  const go = async () => {
    setError(null);
    try {
      const next = replaceTeam(d, slot, incomingOf(team, grade), { coach, strength, seed: (Date.now() & 0x7fffffff) >>> 0, prestige, userTeam: coachIt, ...(head ? { headCoach: head } : {}) });
      await onDone(next, slot);
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <Modal title={`Replace ${old.school} with ${team.school}`} sub={`From the ${nextYear(d)} season`} onClose={onClose} wide
      actions={<><Button disabled={fit.length > 0 || (head?.kind === 'create' && !head.name.trim())} onClick={go}>Replace {old.school}</Button><Button variant="quiet" onClick={onClose}>Cancel</Button></>}>
      <Select label="In place of" value={String(slot)} options={options} onChange={(v) => setSlot(Number(v))} />
      {fit.length > 0 && <Note kind="error">{fit.join(' ')}</Note>}
      <p>{team.school} starts with an empty history and a roster of new players. {old.school} leaves the game with its players; its art, settings and history are saved, so you can bring it back later.</p>
      <CoachChoice d={d} slot={slot} value={coach} onPick={setCoach} />
      <HeadCoachChoice d={d} school={team.school} not={leaving} value={head} onChange={setHead} />
      <Check checked={coachIt} onChange={setMine}>You coach {team.school}</Check>
      <SubHead>{team.school}'s roster</SubHead>
      <span className="dy-small dy-dim">Roster strength</span>
      <Stepper label="Roster strength" value={strength} downLabel="Weaker roster" upLabel="Stronger roster" onDown={() => setStrength((x) => Math.max(0, x - 5))} onUp={() => setStrength((x) => Math.min(100, x + 5))} atMin={strength <= 0} atMax={strength >= 100} />
      <p className="dy-small dy-dim">50 is a team in the middle of the game's teams, 100 the best. The players are recruited and developed like any team's.</p>
      <div className="dy-row">
        <Select label="Prestige" value={String(prestige)} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? 'star' : 'stars'}` }))} onChange={(v) => setStars(Number(v))} note={stars === null ? 'From the roster strength' : undefined} />
        <Select label="Academics" value={grade} options={GRADES.map((g) => ({ value: g, label: g }))} onChange={setGrade} />
      </div>
      <SubHead>{old.school}'s rivalries</SubHead>
      <p>{rivals ? `${rivals}. They're on hold while ${old.school} is gone.` : `${old.school} has no protected rivalries.`} To give {team.school} rivals, add them in the Rivalries editor on the offseason's Schedule step.</p>
      {error && <Note kind="error">{error}</Note>}
    </Modal>
  );
}

/** Bring back a team replaced earlier (mockup D4). */
export function BringBackWindow({ away, onDone, onClose }: { away: DAway; onDone: (d: Dynasty, slot: number) => Promise<void>; onClose: () => void }) {
  const { d } = useDyn();
  const options = useMemo(() => slotOptions(d), [d]);
  const [slot, setSlot] = useState(Number(options[0]?.value ?? 0));
  const year = nextYear(d);
  const missed = year - 1 - away.lastYear;
  const [roster, setRoster] = useState<BringBackOptions['roster']>(missed > 0 ? 'aged' : 'asWas');
  const [strength, setStrength] = useState(50);
  const [coach, setCoach] = useState<'pool' | 'stay'>('pool');
  const [mine, setMine] = useState<boolean | null>(null);
  const [head, setHead] = useState<HeadCoach | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = away.team.school;
  const coachIt = mine ?? d.userTeams.includes(slot);
  const missedText = missed === 1 ? `${away.lastYear + 1} shows` : missed > 1 ? `${away.lastYear + 1} to ${year - 1} show` : '';
  const its = away.coach !== null ? d.coaches?.find((c) => c.id === away.coach) : undefined;
  const comesBack = !!its && its.status === 'away';
  const go = async () => {
    setError(null);
    try {
      await onDone(bringBack(d, away.id, slot, { roster, strength, seed: (Date.now() & 0x7fffffff) >>> 0, coach, userTeam: coachIt, ...(head && !comesBack ? { headCoach: head } : {}) }), slot);
    } catch (e) { setError((e as Error).message); }
  };
  const other = d.teams[slot].school;
  return (
    <Modal title={`Bring back ${name}`} sub={`From the ${year} season`} onClose={onClose} wide
      actions={<><Button disabled={head?.kind === 'create' && !head.name.trim()} onClick={go}>Bring back {name}</Button><Button variant="quiet" onClick={onClose}>Cancel</Button></>}>
      <Select label="In place of" value={String(slot)} options={options} onChange={(v) => setSlot(Number(v))} />
      <p>{name} gets its history back{missedText ? `; ${missedText} as “Not in FBS”` : ''}. {other} leaves the game and is saved the same way.</p>
      <fieldset className="dy-eds">
        <legend>{name}'s roster</legend>
        <div className="dy-eds-grid">
          <Choice name="dy-roster" value="asWas" on={roster} title={`As it was in ${away.lastYear}`} onPick={setRoster}>The same players, the same ratings.</Choice>
          {missed > 0 && <Choice name="dy-roster" value="aged" on={roster} title={missed === 1 ? 'A year on' : `${missed} years on`} onPick={setRoster}>Its players progress {missed === 1 ? 'a season' : `${missed} seasons`}; seniors graduate; open spots are filled with new players.</Choice>}
          <Choice name="dy-roster" value="new" on={roster} title="A new roster" onPick={setRoster}>New players at a roster strength you pick.</Choice>
        </div>
      </fieldset>
      {roster === 'new' && <span className="dy-small dy-dim">Roster strength</span>}
      {roster === 'new' && <Stepper label="Roster strength" value={strength} downLabel="Weaker roster" upLabel="Stronger roster" onDown={() => setStrength((x) => Math.max(0, x - 5))} onUp={() => setStrength((x) => Math.min(100, x + 5))} atMin={strength <= 0} atMax={strength >= 100} />}
      <SubHead>Coach</SubHead>
      {comesBack && <p>{its!.name} comes back with {name}.</p>}
      <CoachChoice d={d} slot={slot} value={coach} onPick={setCoach} />
      {!comesBack && <HeadCoachChoice d={d} school={name} not={headCoach(d, slot)?.id} value={head} onChange={setHead} />}
      <Check checked={coachIt} onChange={setMine}>You coach {name}</Check>
      {error && <Note kind="error">{error}</Note>}
    </Modal>
  );
}

/** A custom team's first Walsh Report (setup): the written one, or the user's edit (kept with the team). */
function FirstWalsh({ slot }: { slot: number }) {
  const { d, commit } = useDyn();
  const t = d.teams[slot];
  const written = useMemo(() => newTeamWalsh(d, d.seasons[0], slot), [d, slot]);
  const own = t.custom?.walsh;
  const save = (r: Report) => {
    const same = r.offense === written.offense && r.defense === written.defense;
    const { walsh: _w, ...rest } = t.custom!;
    void commit({ ...d, teams: d.teams.map((x) => (x.index === slot ? { ...x, custom: same ? rest : { ...rest, walsh: r } } : x)) });
  };
  return (
    <WalshField team={t.school} value={showReport(own ?? written)} original={showReport(written)} edited={!!own} trims={[]} onSave={save}
      hint={`Written for ${t.school} from its coach, its styles and its best players.`} originalLabel="Back to the written report" />
  );
}

/** The offseason's "Teams in the game" (mockup D2), and setup's "Custom team" step (`setup`, mockup D1). */
export function TeamsInGame({ setup = false }: { setup?: boolean }) {
  const { d, commit, getRom, setTeamArt, readOnly } = useDyn();
  const [rom, setRom] = useState<OpenedRom | null>(null);
  const [romError, setRomError] = useState<string | null>(null);
  const [designing, setDesigning] = useState(false);
  const [incoming, setIncoming] = useState<CustomTeam | null>(null);
  const [back, setBack] = useState<DAway | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closed = canChangeTeams(d);
  useEffect(() => {
    let live = true;
    void (async () => {
      const data = await getRom?.();
      if (!live) return;
      if (!data) { setRomError('The Team Designer needs the dynasty\'s ROM: add it on the Manage page.'); return; }
      setRom(await openRom('dynasty.md', data));
    })();
    return () => { live = false; };
  }, [getRom]);
  if (closed || readOnly) return null;
  const year = nextYear(d);
  const done = async (next: Dynasty) => {
    if (rom) {
      const { art, away } = dynastyArt(next, rom.data);
      await setTeamArt?.(art, away);
    }
    await commit(next);
    setIncoming(null); setBack(null); setDesigning(false);
  };
  const openFile = async (f: File) => {
    setError(null);
    try { setIncoming(readTeamFile(await f.text())); } catch (e) { setError((e as Error).message); }
  };
  const save = (name: string, text: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  if (designing && rom) {
    return <DesignerTool rom={rom} onSave={save} onUse={(t) => { setDesigning(false); setIncoming(t); }} onCancel={() => setDesigning(false)} />;
  }
  const custom = d.teams.filter((t) => t.custom);
  // Before the first season: a custom team can be removed (its team comes back as it was) and its first Walsh Report
  // edited (later seasons' reports are edited on the offseason's Walsh Reports step).
  const firstSeason = !d.offseason && d.seasons.length === 1 && !d.seasons[0].imports.length;
  const removeAtSetup = async (slot: number) => {
    setError(null);
    try { await done(removeCustomAtSetup(d, slot)); } catch (e) { setError((e as Error).message); }
  };
  return (
    <section className="dy-teams-in-game">
      {setup ? (
        <>
          <h1>Add a custom team (optional)</h1>
          <p>Design your own school and put it in place of one of the game's teams. A custom team always replaces a team that's in the game; the team it replaces is saved, and you can bring it back between seasons.</p>
        </>
      ) : (
        <>
          <SubHead level={2}>Teams in the game</SubHead>
          <p>Before the {year} season: put a custom team or a team you replaced earlier in place of a team that's in the game. A replaced team is saved with its history.</p>
        </>
      )}
      {romError && <Note>{romError}</Note>}
      <div className="dy-row">
        <Button disabled={!rom} onClick={() => setDesigning(true)}>Design a team</Button>
        <FileButton variant="quiet" label="Open a team file" accept=".json,application/json" disabled={!rom} onFile={(f) => void openFile(f)} />
      </div>
      {error && <Note kind="error">{error}</Note>}
      {!!d.away?.length && (
        <>
          <SubHead>Bring back teams you've replaced</SubHead>
          <ul className="dy-teams-list">
            {d.away.map((a) => {
              const s = programSummary(d, a.id);
              const coach = a.coach !== null ? d.coaches?.find((c) => c.id === a.coach) : undefined;
              return (
                <li key={a.id} className="dy-teams-row">
                  <TeamMark team={a.id} size={32} />
                  <span><strong>{a.team.school} {a.team.nickname}</strong><br /><span className="dy-small dy-dim">{s.seasons ? <>Replaced by {a.replacedBy} after {a.lastYear} · {s.seasons} {s.seasons === 1 ? 'season' : 'seasons'}, {s.w}-{s.l}{s.t ? `-${s.t}` : ''}</> : <>Replaced by {a.replacedBy} before its first season</>}{coach && coach.status === 'away' ? ` · coach ${coach.name} with the team` : ''}</span></span>
                  <Button variant="quiet" disabled={!rom} onClick={() => setBack(a)}>Bring back</Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {!!custom.length && (
        <>
          <SubHead>Your custom teams</SubHead>
          <ul className="dy-teams-list">
            {custom.map((t) => {
              const s = programSummary(d, t.index);
              return (
                <li key={t.index} className="dy-teams-row">
                  <TeamMark team={t.index} size={32} />
                  <span><strong>{t.school} {t.nickname}</strong><br /><span className="dy-small dy-dim">{confOf(d, t.index)} · academics {gradeOfTeam(t)}{s.seasons ? ` · ${s.seasons} ${s.seasons === 1 ? 'season' : 'seasons'}, ${s.w}-${s.l}${s.t ? `-${s.t}` : ''}` : ' · first season next'}</span></span>
                  {firstSeason && <Button variant="quiet" disabled={!rom} onClick={() => void removeAtSetup(t.index)}>Remove</Button>}
                  {firstSeason && <div className="dy-teams-walsh"><FirstWalsh slot={t.index} /></div>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {incoming && rom && <ReplaceWindow team={incoming} rom={rom.data} onDone={(x) => done(x)} onClose={() => setIncoming(null)} />}
      {back && <BringBackWindow away={back} onDone={(x) => done(x)} onClose={() => setBack(null)} />}
    </section>
  );
}
