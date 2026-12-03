// Roster editing on the player and team pages (edit.ts). Mobile first: one column of fields on phones.

import { editionOf } from '../../core/dynasty/edition';
import { clsLabel, hasRedshirts, parseCls, RS_CLASSES } from '../../core/dynasty/redshirts';
import { Button, Check, Confirm, Field, Note, Select, SubHead } from '../../ui';
import { useState } from 'react';
import { applyEdits, editLock, editLook, newSkin, type PlayerEdit } from '../../core/dynasty/edit';
import { AGE_LABELS, AGES, BEARD_LABELS, BEARD_STYLES, EYE_COLOR_LABELS, HAIR_COLOR_LABELS, HAIR_STYLE_LABELS, HAIR_STYLES, HEADWEAR, HEADWEAR_COLOR_LABELS, HEADWEAR_LABELS, JAWS, lookChoices, MOUTH_LABELS, MOUTHS, NECKS, SIZE_LABELS, type LookEdit } from '../../core/dynasty/headshot';
import { SKIN16 } from '../../core/dynasty/portrait';
import { SwatchPicker } from '../../ui/swatches';
import { CLASSES, type ClassYear, type DPlayer } from '../../core/dynasty/model';
import { makeRecruit, POSITIONS, recruitTemplates } from '../../core/dynasty/offseason';
import { GROUP_OF_ROLE, RATINGS, ratingScaleIsV8, roleOfPos, shownAt, shownOf, valueOfShown, type Ratings } from '../../core/dynasty/ratings';
import { GROUP_COLUMNS } from '../../core/rosterLayouts';
import { rng } from '../../core/dynasty/model';
import { Headshot, useDyn } from './ui';
import { playerName } from '../../core/dynasty/derive';

const LABEL: Partial<Record<string, string>> = { Weight: 'Game weight (lb)', Quickness: 'Quickness (K/P: kick distance)' };

export function EditPlayer({ p }: { p: DPlayer }) {
  const { d, commit } = useDyn();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PlayerEdit>({});
  const [error, setError] = useState<string | null>(null);
  const [release, setRelease] = useState(false);
  const lock = editLock(d);
  if (lock) return null;
  const val = <K extends keyof PlayerEdit>(k: K) => (form[k] !== undefined ? form[k] : (p as unknown as PlayerEdit)[k]);
  const rating = (a: keyof Ratings) => form.ratings?.[a] ?? p.ratings[a];
  const set = (k: keyof PlayerEdit, v: unknown) => setForm({ ...form, [k]: v });
  const setRating = (a: keyof Ratings, v: number) => setForm({ ...form, ratings: { ...form.ratings, [a]: v } });
  const save = async (edit: PlayerEdit) => {
    try {
      setError(null);
      await commit(applyEdits(d, new Map([[p.id, edit]])));
      setOpen(false);
      setForm({});
    } catch (e) {
      setError((e as Error).message);
    }
  };
  // The ratings his position uses, and any others he has (the related group's, for position changes).
  const v8 = ratingScaleIsV8();
  // v8: what's typed in each rating box, so a number in progress ("8" on the way to "85") isn't replaced.
  const [typed, setTyped] = useState<Partial<Record<keyof Ratings, string>>>({});
  const role = roleOfPos(String(val('pos')));
  const uses = new Set(GROUP_COLUMNS[GROUP_OF_ROLE[roleOfPos(String(val('pos')))]] ?? []);
  if (!open) return <Button variant="quiet" onClick={() => setOpen(true)}>Edit player</Button>;
  const text = (k: 'first' | 'last' | 'hometown' | 'state', label: string) => (
    <Field label={label} value={String(val(k) ?? '')} onChange={(x) => set(k, x)} />
  );
  const number = (k: 'jersey' | 'heightIn' | 'weight' | 'pot', label: string) => (
    <Field label={label} type="number" value={k === 'jersey' && Number(val(k)) < 0 ? '' : String(val(k) ?? '')} onChange={(x) => set(k, x === '' ? undefined : Number(x))} />
  );
  return (
    <form className="dy-edit" onSubmit={(e) => { e.preventDefault(); void save(form); }}>
      <SubHead>Edit {playerName(p)}</SubHead>
      <div className="dy-edit-grid">
        {text('first', 'First name')}
        {text('last', 'Last name')}
        <Select label="Position" value={String(val('pos'))} options={POSITIONS.map((x) => ({ value: x, label: x }))} onChange={(x) => set('pos', x)} />
        {hasRedshirts(d)
          ? <Select label="Class" value={clsLabel({ cls: val('cls') as ClassYear, rs: !!val('rs') })} options={RS_CLASSES.map((x) => ({ value: x, label: x }))} onChange={(x) => { const k = parseCls(String(x)); setForm({ ...form, cls: k.cls as ClassYear, rs: k.rs }); }} />
          : <Select label="Class" value={String(val('cls'))} options={CLASSES.map((x) => ({ value: x, label: x }))} onChange={(x) => set('cls', x as ClassYear)} />}
        {number('jersey', 'Number')}
        {number('heightIn', 'Height (in)')}
        {number('weight', 'Weight (lb)')}
        {text('hometown', 'Hometown')}
        {text('state', 'State')}
        {number('pot', 'Potential (40-99, 70 average)')}
        <Select
          label="Team" value={String(val('team') ?? '')}
          options={d.teams.slice().sort((a, b) => a.school.localeCompare(b.school)).map((t) => ({ value: t.index, label: t.school }))}
          onChange={(x) => set('team', Number(x))}
        />
      </div>
      <SubHead>Ratings</SubHead>
      <p className="dy-dim dy-small">{v8
        ? `As the game's Team Rosters shows them, on ${editionOf(d).id === '1994' ? 'one scale' : "CFB 27's scale"}: a number means the same at every position.`
        : "As the game's Team Rosters shows them. Every point counts in games (the fine-ratings mod); the game shows whole numbers up to 99."}</p>
      <div className="dy-edit-grid">
        {RATINGS.filter((a) => uses.has(a) || p.ratings[a] !== undefined).map((a) => {
          const v = rating(a);
          const weight = a === 'Weight';
          if (v8 && !weight) {
            // v8: edit the shown number; it's stored as the fine value the curve gives that number (ratingsV8.ts).
            return (
              <Field
                key={a} label={LABEL[a] ?? a} type="number" min={0} max={99}
                value={typed[a] ?? (v === undefined ? '' : String(shownAt(v, a, role)))}
                onChange={(x) => { setTyped({ ...typed, [a]: x }); if (x.trim() !== '' && Number.isFinite(Number(x))) setRating(a, valueOfShown(Number(x), a, role)); }}
                note={typed[a] !== undefined && v !== undefined && String(shownAt(v, a, role)) !== typed[a] ? `The game shows ${shownAt(v, a, role)} (the lowest or highest this rating can be)` : undefined}
              />
            );
          }
          return (
            <Field
              key={a} label={LABEL[a] ?? a} type="number" min={weight ? 140 : 0} max={weight ? 380 : 100}
              value={v === undefined ? '' : String(Math.round(v * 10) / 10)} onChange={(x) => setRating(a, Number(x))}
              note={!weight && v !== undefined ? `In the game: ${shownOf(v)}` : undefined}
            />
          );
        })}
      </div>
      {error && <Note kind="error">{error}</Note>}
      <div className="dy-row">
        <Button type="submit">Save</Button>
        <Button variant="quiet" onClick={() => { setOpen(false); setForm({}); setError(null); }}>Cancel</Button>
        <Button variant="danger" onClick={() => setRelease(true)}>Release him</Button>
      </div>
      {release && (
        <Confirm
          title={`Release ${p.first} ${p.last}?`}
          lose={[`${p.pos} ${p.first} ${p.last} leaves ${p.team !== null ? d.teams[p.team].school : 'his team'} for good, off the roster and the depth chart`]}
          go="Release him" stay="Keep him"
          onStay={() => setRelease(false)}
          onGo={() => { setRelease(false); void save({ team: null }); }}
        />
      )}
    </form>
  );
}

/** "Add a player" on a team page: a generated walk-on at a position, to edit like any other. */
export function AddPlayer({ team }: { team: number }) {
  const { d, commit, go } = useDyn();
  const [pos, setPos] = useState('QB');
  if (editLock(d)) return null;
  const add = async () => {
    const r = rng((Date.now() ^ team) >>> 0);
    const s = d.seasons[d.seasons.length - 1];
    const p = makeRecruit(d, recruitTemplates(d), r, 0, team, pos, 2, s.year);
    const next = applyEdits(d, new Map(), [{ ...p, cls: 'FR', recruit: undefined, skin: newSkin(p) }]);
    await commit(next);
    go(`player/${next.players[next.players.length - 1].id}`);
  };
  return (
    <div className="dy-row">
      <Select label="Position" hideLabel value={pos} options={POSITIONS.map((x) => ({ value: x, label: x }))} onChange={setPos} />
      <Button variant="quiet" onClick={() => void add()}>Add a player</Button>
    </div>
  );
}

/**
 * The portrait's look (user, 2026-11-12: editable any time; nothing of it goes into the ROM). The preview is
 * the same live drawing as the page's headshot, so saving just stores the choices.
 */
export function EditLook({ p }: { p: DPlayer }) {
  const { d, commit } = useDyn();
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<Required<LookEdit>>(() => lookChoices(p));
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return <Button variant="quiet" onClick={() => { setLook(lookChoices(p)); setOpen(true); }}>Edit appearance</Button>;
  }
  const draft: DPlayer = { ...p, look };
  const save = async (change: Parameters<typeof editLook>[2]) => {
    try {
      setError(null);
      await commit(editLook(d, p.id, change));
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const pick = <K extends keyof LookEdit>(k: K, v: Required<LookEdit>[K]) => setLook({ ...look, [k]: v });
  return (
    <form className="dy-edit dy-look" onSubmit={(e) => { e.preventDefault(); void save({ look }); }}>
      <SubHead>Appearance</SubHead>
      <p className="dy-dim dy-small">Only the app's portrait: nothing here changes the game.</p>
      <div className="dy-look-body">
        <Headshot p={draft} size={120} />
        <div className="dy-edit-grid">
          <SwatchPicker label="Skin tone" colors={SKIN16} value={look.skin16} onChange={(i) => pick('skin16', i)} name={(i) => `Tone ${i + 1}`} />
          <Select label="Hair" value={look.hair} options={HAIR_STYLES.map((h) => ({ value: h, label: HAIR_STYLE_LABELS[h] }))} onChange={(x) => pick('hair', x as Required<LookEdit>['hair'])} />
          <Select label="Hair color" value={look.hairColor} options={HAIR_COLOR_LABELS.map((h, i) => ({ value: i, label: h }))} onChange={(x) => pick('hairColor', Number(x))} />
          <Select label="Facial hair" value={look.beard} options={BEARD_STYLES.map((b) => ({ value: b, label: BEARD_LABELS[b] }))} onChange={(x) => pick('beard', x as Required<LookEdit>['beard'])} />
          <Select label="Expression" value={look.mouth} options={MOUTHS.map((m) => ({ value: m, label: MOUTH_LABELS[m] }))} onChange={(x) => pick('mouth', x as Required<LookEdit>['mouth'])} />
          <Select label="Eye color" value={look.eyeColor} options={EYE_COLOR_LABELS.map((h, i) => ({ value: i, label: h }))} onChange={(x) => pick('eyeColor', Number(x))} />
          <Select label="Age" value={look.age} options={AGES.map((a) => ({ value: a, label: AGE_LABELS[a] }))} onChange={(x) => pick('age', x as Required<LookEdit>['age'])} />
          <Select label="Jaw" value={look.jaw} options={JAWS.map((j) => ({ value: j, label: SIZE_LABELS[j] }))} onChange={(x) => pick('jaw', x as Required<LookEdit>['jaw'])} />
          <Select label="Neck" value={look.neck} options={NECKS.map((n) => ({ value: n, label: SIZE_LABELS[n] }))} onChange={(x) => pick('neck', x as Required<LookEdit>['neck'])} />
          <Select label="Headwear" value={look.headwear} options={HEADWEAR.map((h) => ({ value: h, label: HEADWEAR_LABELS[h] }))} onChange={(x) => pick('headwear', x as Required<LookEdit>['headwear'])} />
          {look.headwear !== 'none' && <Select label="Headwear color" value={look.headwearColor} options={HEADWEAR_COLOR_LABELS.map((h, i) => ({ value: i, label: h }))} onChange={(x) => pick('headwearColor', Number(x))} />}
          <Check checked={look.earring} onChange={(v) => pick('earring', v)}>Earrings</Check>
          <Check checked={look.chain} onChange={(v) => pick('chain', v)}>Chain</Check>
        </div>
      </div>
      {error && <Note kind="error">{error}</Note>}
      <div className="dy-row">
        <Button type="submit">Save</Button>
        <Button variant="quiet" onClick={() => setOpen(false)}>Cancel</Button>
        {p.look && <Button variant="quiet" onClick={() => void save({ look: null })}>Back to his original look</Button>}
      </div>
    </form>
  );
}
