// The bowl editor of a 1994 dynasty (user, 2026-12-03; core/dynasty/bowlSetup.ts): one card a bowl, in the order
// the bowls choose their teams. Each card: the name, who the home and the visitor side invite, earlier / later, and
// whether home and visitor change places every year. The four top bowls share a card: the three hosts' conferences
// and the pool. `BowlsStep` is the editor with its Save / Undo row, as ConferencesStep is for the conferences.
import { useState } from 'react';
import { Button, Check, Combobox, Field, Note, Select, Tag } from '../../ui';
import {
  anyone, BOWL_LIST_MAX, BOWL_NAME_LEN, bowlIssues, bowlLock, bowlsChanged, bowlsOf, changedBowls, choosesAt, defaultBowls, homeOf, isAnyone,
  setBowls, TOP_BOWLS, visitorOf,
} from '../../core/dynasty/bowlSetup';
import { INDEPENDENT, NAME_CHARS } from '../../core/seasonWide';
import type { BowlRow, BowlSetup, BowlSide, Dynasty } from '../../core/dynasty/model';
import { useDyn } from './ui';
import '../season/season.css';

const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const KINDS = [
  { value: 'champ', label: 'Champion of' },
  { value: 'loser', label: 'Title game loser of' },
  { value: 'next', label: 'Next best from' },
  { value: 'anyone', label: 'Next best of anyone' },
  { value: 'list', label: 'From the team list' },
];

/** One side of a bowl: the rule, then its conference or conferences. */
function SidePick({ side, confs, what, disabled, onChange }: { side: BowlSide; confs: string[]; what: string; disabled?: boolean; onChange: (s: BowlSide) => void }) {
  const [several, setSeveral] = useState(side.kind === 'next' && !isAnyone(side) && side.confs.length !== 1);
  const kind = isAnyone(side) ? 'anyone' : side.kind;
  const one = side.kind === 'champ' || side.kind === 'loser' ? side.conf : side.kind === 'next' && side.confs.length ? side.confs[0] : 0;
  const setKind = (k: string) => {
    if (k === 'champ' || k === 'loser') onChange({ kind: k, conf: Math.min(one, INDEPENDENT - 1) });
    else if (k === 'next') { setSeveral(false); onChange({ kind: 'next', confs: [one] }); }
    else onChange(k === 'anyone' ? anyone() : { kind: 'list' });
  };
  const names = confs.map((n, c) => ({ value: String(c), label: n }));
  return (
    <div className="dy-bowled-pick">
      <Select label={`${what}: who`} hideLabel disabled={disabled} value={kind} options={KINDS} onChange={(v) => setKind(String(v))} />
      {(side.kind === 'champ' || side.kind === 'loser') && (
        <Select label={`${what}: conference`} hideLabel disabled={disabled} value={String(side.conf)} options={names.slice(0, INDEPENDENT)}
          onChange={(v) => onChange({ kind: side.kind, conf: +v })} />
      )}
      {side.kind === 'next' && kind === 'next' && (
        <Select label={`${what}: from`} hideLabel disabled={disabled} value={several ? 'several' : String(one)}
          options={[...names, { value: 'several', label: 'Several conferences…' }]}
          onChange={(v) => { if (v === 'several') setSeveral(true); else { setSeveral(false); onChange({ kind: 'next', confs: [+v] }); } }} />
      )}
      {side.kind === 'next' && kind === 'next' && several && (
        <div className="dy-bowled-confs" role="group" aria-label={`${what}: conferences`}>
          {confs.map((n, c) => (
            <Check key={c} checked={side.confs.includes(c)} disabled={disabled}
              onChange={(on) => onChange({ kind: 'next', confs: on ? [...side.confs, c].sort((a, b) => a - b) : side.confs.filter((x) => x !== c) })}>{n}</Check>
          ))}
        </div>
      )}
    </div>
  );
}

export function BowlEditor({ teams, confs, setup, loaded, disabled, onChange }: {
  teams: string[]; confs: string[]; setup: BowlSetup;
  /** The bowls to compare with (the saved ones): changed cards are outlined. */
  loaded: BowlSetup; disabled?: boolean; onChange: (b: BowlSetup) => void;
}) {
  const edit = (f: (b: BowlSetup) => void) => { const b: BowlSetup = JSON.parse(JSON.stringify(setup)); f(b); onChange(b); };
  const changed = changedBowls(loaded, setup);
  const name = (k: number) => setup.names[k].trim() || `Bowl ${k + 1}`;
  const nameField = (k: number) => (
    <div className="dy-bowled-name">
      <Field label={`Name of the ${name(k)}`} hideLabel value={setup.names[k]} maxLength={BOWL_NAME_LEN} invalid={!setup.names[k].trim()} disabled={disabled}
        onChange={(v) => edit((b) => (b.names[k] = v))} note={<>{setup.names[k].length}/{BOWL_NAME_LEN}</>} />
    </div>
  );
  const move = (i: number, by: number) => edit((b) => { const [r] = b.rows.splice(i, 1); b.rows.splice(i + by, 0, r); });
  const setSide = (i: number, home: boolean, s: BowlSide) => edit((b) => { const r = b.rows[i]; if (home !== !!r.swap) r.first = s; else r.second = s; });
  const usesList = (r: BowlRow) => r.first.kind === 'list' || r.second.kind === 'list';
  const confOptions = (label: (n: string) => string) => confs.slice(0, INDEPENDENT).map((n, c) => ({ value: String(c), label: label(n) }));
  const card = (r: BowlRow, i: number) => (
    <div className={`sea-conf${changed.includes(r.bowl) ? ' sea-conf-changed' : ''}`} key={r.bowl}>
      <div className="dy-bowled-top">
        <Tag>{`Chooses ${nth(choosesAt(i))}`}</Tag>
        <div className="dy-bowled-move">
          <Button variant="quiet" label={`${name(r.bowl)}: choose earlier`} disabled={disabled || i === 0} onClick={() => move(i, -1)}>▲</Button>
          <Button variant="quiet" label={`${name(r.bowl)}: choose later`} disabled={disabled || i === setup.rows.length - 1} onClick={() => move(i, 1)}>▼</Button>
        </div>
      </div>
      {nameField(r.bowl)}
      <div className="dy-bowled-side"><span>Home</span><SidePick side={homeOf(r)} confs={confs} what={`${name(r.bowl)}, home`} disabled={disabled} onChange={(s) => setSide(i, true, s)} /></div>
      <div className="dy-bowled-side"><span>Visitor</span><SidePick side={visitorOf(r)} confs={confs} what={`${name(r.bowl)}, visitor`} disabled={disabled} onChange={(s) => setSide(i, false, s)} /></div>
      <div className="dy-bowled-rot"><Check checked={!!r.rotate} disabled={disabled} onChange={(on) => edit((b) => (b.rows[i].rotate = on || undefined))}>Rotate home and visitor each year</Check></div>
      {usesList(r) && (
        <div className="dy-bowled-list">
          <p>The team list ({setup.list.length} of {BOWL_LIST_MAX}):</p>
          <ul>
            {setup.list.map((t) => (
              <li key={t}><span>{teams[t]}</span><Button variant="quiet" label={`Take ${teams[t]} off the list`} disabled={disabled} onClick={() => edit((b) => (b.list = b.list.filter((x) => x !== t)))}>Remove</Button></li>
            ))}
          </ul>
          {!disabled && setup.list.length < BOWL_LIST_MAX && (
            <Combobox label="Add a team to the list" placeholder="Add a team"
              options={teams.map((n, t) => ({ value: String(t), label: n })).filter((o) => !setup.list.includes(+o.value))}
              onPick={(v) => edit((b) => { b.list.push(+v); })} />
          )}
        </div>
      )}
    </div>
  );
  const top = setup.top;
  return (
    <div className="dy-confedit dy-bowled">
      <div className="sea-confs">
        {setup.rows.slice(0, 1).map((r) => card(r, 0))}
        <div className={`sea-conf dy-bowled-topcard${TOP_BOWLS.some((k) => changed.includes(k)) ? ' sea-conf-changed' : ''}`}>
          <div className="dy-bowled-top"><b className="dy-bowled-h">The top bowls</b><Tag>Choose 2nd to 5th</Tag></div>
          <div className="dy-bowled-four">
            {TOP_BOWLS.map((k, h) => (
              <div key={k}>
                {nameField(k)}
                {h < 3 ? <>
                  <div className="dy-bowled-host">
                    <span>{top.swap ? 'Visitor' : 'Home'}: champion of</span>
                    <Select label={`${name(k)}: host conference`} hideLabel disabled={disabled} value={String(top.hosts[h])} options={confOptions((n) => n)}
                      onChange={(v) => edit((b) => (b.top.hosts[h] = +v))} />
                    <span>{top.swap ? 'Home' : 'Visitor'}: from the pool</span>
                  </div>
                </> : <div className="dy-bowled-host"><span>Home and visitor: from the pool</span></div>}
              </div>
            ))}
          </div>
          <div className="dy-bowled-side"><span>Pool</span>
            <div className="dy-bowled-pool">
              {[0, 1].map((i) => (
                <Select key={i} label={`Pool champion ${i + 1}`} hideLabel disabled={disabled} value={String(top.champs[i])} options={confOptions((n) => `Champion of ${n}`)}
                  onChange={(v) => edit((b) => (b.top.champs[i] = +v))} />
              ))}
              <Select label="Pool runner-up" hideLabel disabled={disabled} value={String(top.runnerUp)} options={confOptions((n) => `Runner-up of ${n}`)}
                onChange={(v) => edit((b) => (b.top.runnerUp = +v))} />
            </div>
          </div>
          <div className="dy-bowled-side"><span>Then the best of</span>
            <div className="dy-bowled-confs" role="group" aria-label="The pool's other conferences">
              {confs.map((n, c) => (
                <Check key={c} checked={top.confs.includes(c)} disabled={disabled}
                  onChange={(on) => edit((b) => (b.top.confs = on ? [...b.top.confs, c].sort((x, y) => x - y) : b.top.confs.filter((x) => x !== c)))}>{n}</Check>
              ))}
            </div>
          </div>
          <div className="dy-bowled-rot"><Check checked={!!top.rotate} disabled={disabled} onChange={(on) => edit((b) => (b.top.rotate = on || undefined))}>Rotate home and visitor each year</Check></div>
          <p className="dy-bowled-p">
            The pool has five teams: the two champions, Notre Dame when it has 6 wins, then the best-ranked teams left of the
            checked conferences and the runner-up. The best-ranked host gets the best-ranked pool team. If No. 1 and No. 2
            are both in the pool, they meet in the {name(TOP_BOWLS[3])}.
          </p>
        </div>
        {setup.rows.slice(1).map((r, i) => card(r, i + 1))}
      </div>
    </div>
  );
}

/** The offseason's Bowls tab: the editor, what stops a save, and Save / Undo / the 1994 bowls. */
export function BowlsStep({ commit, busy }: { commit: (d: Dynasty, done?: string) => Promise<void>; busy: boolean }) {
  const { d } = useDyn();
  const season = d.seasons[d.seasons.length - 1];
  const saved = bowlsOf(d, season);
  const [draft, setDraft] = useState<BowlSetup>(saved);
  const [error, setError] = useState<string | null>(null);
  const lock = bowlLock(d);
  const issues = bowlIssues(d, draft);
  const changed = bowlsChanged(saved, draft);
  const n = changedBowls(saved, draft).length;
  const original = defaultBowls(d);
  const save = async () => {
    setError(null);
    try { await commit(setBowls(d, draft), `The ${season.year} bowls are saved.`); } catch (e) { setError((e as Error).message); }
  };
  return (
    <>
      <p className="dy-bowled-p">
        The {season.year} bowls. <b>The bowls choose their teams in turn, from the 1st down.</b> A team goes to the first bowl
        that wants it, so a bowl further down has to take someone else. Move a bowl up with ▲ to give it an earlier
        choice. A team needs 6 wins; a bowl that finds nobody takes the best-ranked team left. Names can have up
        to {BOWL_NAME_LEN} characters: {NAME_CHARS}.
      </p>
      {lock && <Note>{lock}</Note>}
      {changed && !lock && <Note kind="ok">{n} bowl{n === 1 ? '' : 's'} changed. Save to use {n === 1 ? 'it' : 'them'} in the {season.year} ROM.</Note>}
      {issues.length > 0 && <Note kind="error" block>{issues.map((i) => <p key={i}>{i}</p>)}</Note>}
      <BowlEditor teams={d.teams.map((t) => t.school)} confs={season.confNames} setup={draft} loaded={saved} disabled={!!lock || busy}
        onChange={(b) => { setDraft(b); setError(null); }} />
      {error && <Note kind="error">{error}</Note>}
      <div className="dy-bowled-actions">
        <Button disabled={!changed || !!lock || busy || issues.length > 0} onClick={() => void save()}>Save the bowls</Button>
        <Button variant="quiet" disabled={!changed || busy} onClick={() => { setDraft(saved); setError(null); }}>Undo changes</Button>
        <Button variant="quiet" disabled={!!lock || busy || !bowlsChanged(original, draft)} onClick={() => { setDraft(original); setError(null); }}>Back to the 1994 bowls</Button>
      </div>
    </>
  );
}
