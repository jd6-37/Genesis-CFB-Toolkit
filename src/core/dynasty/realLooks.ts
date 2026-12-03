// The real 2026 players' looks for the app's portraits (H-067, Rosters lane, 2026-11-30): skin tone on the 16-tone
// scale, hair color and style, facial hair and headwear, called from each player's 2026 roster headshot
// (rosters-2026/appearance on the owner's Mac; public/data/looks-2026.json, built by cli/looksdata.ts). App only:
// the game keeps one skin tone.
//
// A starting player of a 2026 dynasty (one with a CFB 27 srcId) gets his row's look as `DPlayer.real`, between the
// generated look and the user's own changes (`look`). Matched by his first season's team and ROM slot (exact),
// else by team and name. Players without a row (no photo, no match) and generated players keep the generated look.
//
// Decisions (user, 2026-11-30): existing dynasties get the looks too; "for this time, imported look wins" (the first
// time a dynasty gets them, earlier Edit appearance changes to those players are dropped; later edits win as usual);
// red hair is its own color (Red), from the rows noted reddish / red / auburn. A later version of the data
// (REAL_LOOKS_V) replaces the real looks and keeps the user's changes.
import type { Dynasty, DPlayer } from './model';
import type { LookEdit } from './headshot';
import type { CoachLookEdit } from './coachLook';
import { editionOf } from './edition';

/** One player's row: slots in his team's 32 (empty = not one of them), his normalized name, then the look. */
export type LookRow = [slots: number[], name: string, skin16: number, hairColor: number, hair: string, beard: string, headwear: string];
export interface LooksData {
  /** The source file's SHA-1 (first 8 hex digits). */
  source: string;
  teams: Record<string, LookRow[]>;
}

/** The version of the looks a dynasty has (Dynasty.realLooks); bump when the data is re-delivered or LOOK_FIXES changes. */
export const REAL_LOOKS_V = 2;

/**
 * Fixes for single players, from the owner's review of the portraits (user, 2026-12-02). Mostly jaw and neck: the
 * photo data has neither, so the app picks them by position (`jawNeckFor`), and a few well-known players came out
 * wrong. Also a hair color called too dark. Keyed by the 2026 team and the normalized name (`normName`); they go
 * into the player's real look, over his row.
 */
export const LOOK_FIXES: Record<string, LookEdit> = {
  'Ohio State|jeremiah smith': { jaw: 'medium', neck: 'thick' },
  'Ole Miss|kewan lacy': { jaw: 'medium' },
  'Texas|arch manning': { hairColor: 1 }, // Brown (his row says Dark brown)
  'Texas|colin simmons': { neck: 'thick' },
};

/** A name for matching: lower case, letters only, without Jr./Sr./II-V. */
export function normName(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, ' ').replace(/[^a-z ]/g, '').split(/\s+/).filter(Boolean).join(' ');
}

const rowLook = (r: LookRow): LookEdit => ({
  skin16: r[2], hairColor: r[3], hair: r[4] as LookEdit['hair'], beard: r[5] as LookEdit['beard'], headwear: r[6] as LookEdit['headwear'],
});
/** The old four-tone skin (0-3, White 0-1, Black 2-3) nearest a 16-tone value (the old four are 3, 7, 11 and 14). */
const fourOf = (t: number) => [2, 6, 10, 13].reduce((b, v, i) => (Math.abs(v - t) < Math.abs([2, 6, 10, 13][b] - t) ? i : b), 0);

/** Whether the dynasty still needs this version of the player looks. */
export const needsPlayerLooks = (d: Dynasty): boolean => editionOf(d).id === '2026' && (d.realLooks ?? 0) < REAL_LOOKS_V;
/** Whether the dynasty still needs this version of the coach looks (H-069). */
export const needsCoachLooks = (d: Dynasty): boolean => editionOf(d).id === '2026' && !!d.coaches?.length && (d.realCoachLooks ?? 0) < REAL_COACH_LOOKS_V;
/** Whether the dynasty still needs either. */
export const needsRealLooks = (d: Dynasty): boolean => needsPlayerLooks(d) || needsCoachLooks(d);

/**
 * Gives a 2026 dynasty's starting players their real looks. Returns the dynasty and counts (players matched by slot
 * and by name; starting players left generated, with the names that found no row).
 */
export function applyRealLooks(d: Dynasty, data: LooksData): { dynasty: Dynasty; bySlot: number; byName: number; unmatched: string[] } {
  const first = d.seasons[0];
  const byTeam = new Map<number, { slot: Map<number, LookRow>; name: Map<string, LookRow> }>();
  d.teams.forEach((t, i) => {
    const rows = data.teams[t.school];
    if (!rows) return;
    const slot = new Map<number, LookRow>(), name = new Map<string, LookRow>();
    for (const r of rows) { for (const s of r[0]) slot.set(s, r); if (!name.has(r[1])) name.set(r[1], r); }
    byTeam.set(i, { slot, name });
  });
  // Each starting player's first-season team and slot.
  const at = new Map<number, { team: number; slot: number }>();
  first?.slots.forEach((slots, team) => slots.forEach((id, slot) => { if (id != null && !at.has(id)) at.set(id, { team, slot }); }));
  let bySlot = 0, byName = 0;
  const unmatched: string[] = [];
  const again = (d.realLooks ?? 0) > 0;
  const players = d.players.map((p): DPlayer => {
    if (p.srcId == null) return p;
    const team = at.get(p.id)?.team ?? p.transfers?.[0]?.from ?? p.team;
    if (team == null) return p;
    const t = byTeam.get(team);
    let row: LookRow | undefined;
    const s = at.get(p.id);
    if (t && s) { row = t.slot.get(s.slot); if (row && row[1] !== normName(`${p.first} ${p.last}`) && t.name.has(normName(`${p.first} ${p.last}`))) row = t.name.get(normName(`${p.first} ${p.last}`)); if (row) bySlot++; }
    if (!row && t) { row = t.name.get(normName(`${p.first} ${p.last}`)); if (row) byName++; }
    if (!row) { unmatched.push(`${d.teams[team].school}|${p.first} ${p.last}`); return p; }
    const real = { ...rowLook(row), ...LOOK_FIXES[`${d.teams[team].school}|${row[1]}`] };
    // A later version of the looks keeps the user's own changes.
    if (again) return { ...p, real, skin: fourOf(row[2]) };
    const { look, ...rest } = p;
    void look; // "For this time, imported look wins" (user, 2026-11-30): the first time only
    return { ...rest, real, skin: fourOf(row[2]) };
  });
  return { dynasty: { ...d, players, realLooks: REAL_LOOKS_V }, bySlot, byName, unmatched };
}

// The real 2026 coaches' looks (H-069, Rosters lane, 2026-11-30): public/data/coach-looks-2026.json, built by
// cli/coachlooksdata.ts from the Mac's coaches/appearance/looks_2026.csv. A real coach (DCoach.key) gets his row as
// `DCoach.real`. A blank sideline headwear keeps the app's seeded choice (user, 2026-11-30); so does a blank facial
// hair. Same decisions as the players: existing dynasties too; the first time, the import wins over earlier edits.

/** A coach's look: skin 0-15, hair color (COACH_HAIR_COLOR_LABELS; -1 = seeded), hair ('' = seeded: hidden under a cap), facial hair ('' = seeded), glasses, hat ('' = seeded). */
export type CoachLookRow = [skin16: number, hairColor: number, hair: string, beard: string, glasses: string, hat: string];
export interface CoachLooksData {
  source: string;
  coaches: Record<string, CoachLookRow>;
}
/** The version of the coach looks a dynasty has (Dynasty.realCoachLooks). */
export const REAL_COACH_LOOKS_V = 1;

/** Gives a 2026 dynasty's real coaches their real looks; returns the dynasty and counts. */
export function applyRealCoachLooks(d: Dynasty, data: CoachLooksData): { dynasty: Dynasty; matched: number; unmatched: string[] } {
  let matched = 0;
  const unmatched: string[] = [];
  const coaches = (d.coaches ?? []).map((c) => {
    if (!c.key) return c;
    const r = data.coaches[c.key];
    if (!r) { unmatched.push(c.key); return c; }
    matched++;
    const real: CoachLookEdit = { skin16: r[0], skin: fourOf(r[0]), glasses: r[4] as CoachLookEdit['glasses'] };
    if (r[1] >= 0) real.hairColor = r[1];
    if (r[2]) real.hair = r[2] as CoachLookEdit['hair'];
    if (r[3]) real.beard = r[3] as CoachLookEdit['beard'];
    if (r[5]) real.hat = r[5] as CoachLookEdit['hat'];
    const { look, ...rest } = c;
    void look; // "for this time, imported wins" (user, 2026-11-30)
    return { ...rest, real };
  });
  return { dynasty: { ...d, coaches, realCoachLooks: REAL_COACH_LOOKS_V }, matched, unmatched };
}

let coachCache: Promise<CoachLooksData> | null = null;
/** The coach looks data (public/data/coach-looks-2026.json), fetched once. */
export const loadRealCoachLooks = (): Promise<CoachLooksData> => (coachCache ??= fetch('/data/coach-looks-2026.json').then((r) => {
  if (!r.ok) throw new Error(`coach-looks-2026.json: ${r.status}`);
  return r.json() as Promise<CoachLooksData>;
}));

/** Brings a dynasty up to date with whichever looks it still needs. */
export async function withRealLooks(d: Dynasty): Promise<Dynasty> {
  let out = d;
  if (needsPlayerLooks(out)) out = applyRealLooks(out, await loadRealLooks()).dynasty;
  if (needsCoachLooks(out)) out = applyRealCoachLooks(out, await loadRealCoachLooks()).dynasty;
  return out;
}

let cache: Promise<LooksData> | null = null;
/** The looks data (public/data/looks-2026.json), fetched once. */
export const loadRealLooks = (): Promise<LooksData> => (cache ??= fetch('/data/looks-2026.json').then((r) => {
  if (!r.ok) throw new Error(`looks-2026.json: ${r.status}`);
  return r.json() as Promise<LooksData>;
}));
