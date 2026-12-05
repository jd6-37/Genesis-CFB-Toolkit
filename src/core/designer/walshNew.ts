// A Walsh Report for a team new to the game (H-080, user 2026-12-05: "auto generate one at the end and then let the
// user edit it … something talking about how the <team name> led by coach <name> joins the FBS/DI for the first
// time, then talk about their strengths by looking at highest rated players and their style of defense/offense").
// Used by the Team Designer's Replace step (the Toolkit) and by the Dynasty app for a custom team's (or a returning
// team's) first season back. The project's Walsh Report rules: Bill Walsh's scouting voice, third person, plain and
// factual with a little opinion at the end, a player's position and jersey number before his name, the game's font
// only, no word over 20 characters, both paragraphs together at most 650 characters (walsh.ts).

import { REPORT_LIMIT, type Report } from '../walsh';
import { OFFENSE, DEFENSE } from '../styles';

export interface NewTeamPlayer {
  /** Roster label (QB, HB1, SE, LDE, MLB1 …) or a position (QB, WR, DE …). */
  pos: string;
  number?: number | null;
  /** Full name, when the ROM or the dynasty has one. */
  name?: string;
  /** 0-99. */
  ovr: number;
}

export interface NewTeamInfo {
  school: string;
  nickname: string;
  coach?: string;
  /** Index in OFFENSE / DEFENSE (styles.ts), when known. */
  offense?: number;
  defense?: number;
  players: NewTeamPlayer[];
  /** A team coming back after `seasons` seasons out of the game (0: back before its first season). */
  back?: { seasons: number };
  /** What the top level is called: "the FBS" (2026, the default) or "Division I-A" (1994 and the original game). */
  level?: string;
  /** "Write it again": another wording. */
  variant?: number;
}

/** A position as Walsh says it: no depth number, the line and the backs by their usual names. */
export function spokenPos(label: string): string {
  const p = label.replace(/\d+$/, '');
  const map: Record<string, string> = { SE: 'WR', FL: 'WR', LDE: 'DE', RDE: 'DE', LOLB: 'LB', ROLB: 'LB', MLB: 'LB', OLB: 'LB', RB: 'HB' };
  return map[p] ?? p;
}
const OFF = new Set(['QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT', 'OL']);
const DEF = new Set(['DE', 'DT', 'DL', 'LB', 'CB', 'SS', 'FS', 'S', 'DB']);
export const sideOf = (label: string): 'off' | 'def' | null => (OFF.has(spokenPos(label)) ? 'off' : DEF.has(spokenPos(label)) ? 'def' : null);

const ALLOWED = /[A-Za-z0-9 .,!?'"\-&()/:;%+=#]/;
const clean = (s: string) => [...s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"')].filter((c) => ALLOWED.test(c)).join('').replace(/\s+/g, ' ').trim();

function pick<T>(seed: number, k: number, xs: T[]): T {
  let x = (Math.imul(seed, 374761393) + Math.imul(k, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return xs[(x >>> 0) % xs.length];
}

const article = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
const OFF_WORDS = ['option', 'pro-style', 'multiple', 'shotgun', 'power running'];
const DEF_WORDS = ['3-4', '4-3', 'multiple'];

/** The report: an offense paragraph (who they are, the coach, the scheme, the best offensive players) and a defense
 *  paragraph (the front, the best defensive players, a closing opinion). */
export function newTeamReport(t: NewTeamInfo): Report {
  const seed = ([...t.school].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) + (t.variant ?? 0) * 101) | 0;
  const P = (k: number, xs: string[]) => pick(seed, k, xs);
  const seen = new Set<NewTeamPlayer>();
  const ref = (p: NewTeamPlayer) => {
    const pos = spokenPos(p.pos);
    const num = p.number !== null && p.number !== undefined ? ` #${p.number}` : '';
    if (seen.has(p)) return p.name ? p.name.split(' ').slice(-1)[0] : `the ${pos}`;
    seen.add(p);
    return `${pos}${num}${p.name ? ` ${p.name}` : ''}`;
  };
  const best = (side: 'off' | 'def') => t.players.filter((p) => sideOf(p.pos) === side).sort((a, b) => b.ovr - a.ovr);
  const off = best('off'), def = best('def');
  const qb = off.find((p) => spokenPos(p.pos) === 'QB');
  const avg = (xs: NewTeamPlayer[]) => (xs.length ? xs.slice(0, 11).reduce((a, p) => a + p.ovr, 0) / Math.min(11, xs.length) : 0);
  const grade = (o: number) => (o >= 85 ? 'star' : o >= 78 ? 'proven' : o >= 70 ? 'steady' : 'young');

  const who = `${t.school}`;
  const L = t.level ?? 'the FBS';
  const coach = t.coach ? `head coach ${t.coach}` : '';
  const opener = t.back
    ? P(1, [
      `${who} is back in ${L}${t.back.seasons > 0 ? ` after ${t.back.seasons === 1 ? 'a season' : `${t.back.seasons} seasons`} away` : ''}${coach ? `, led by ${coach}` : ''}.`,
      `${who} returns to ${L}${t.back.seasons > 0 ? ` after ${t.back.seasons === 1 ? 'a year' : `${t.back.seasons} years`} away` : ''}${coach ? ` with ${coach} in charge` : ''}.`,
    ])
    : P(1, [
      `${who} joins ${L} for the first time${coach ? `, led by ${coach}` : ''}.`,
      `${who} makes its ${L === 'the FBS' ? 'FBS' : L} debut${coach ? ` under ${coach}` : ''}.`,
      `${who} is new to ${L} this season${coach ? `, and ${coach} has the job of building it` : ''}.`,
    ]);
  const scheme = t.offense !== undefined && OFF_WORDS[t.offense]
    ? P(2, [
      `The ${t.nickname} run ${article(OFF_WORDS[t.offense])} ${OFF_WORDS[t.offense]} offense.`,
      `Expect ${article(OFF_WORDS[t.offense])} ${OFF_WORDS[t.offense]} attack.`,
    ])
    : '';
  const offLines: string[] = [];
  if (qb) { const q = ref(qb); offLines.push(P(3, [`${q} takes the snaps${qb.ovr >= 78 ? ' and can make every throw' : qb.ovr < 68 ? ', and he will take his lumps' : ''}.`, `The offense goes as ${q} goes.`])); }
  const offStars = off.filter((p) => p !== qb).slice(0, 2);
  if (offStars[0]) { const a = ref(offStars[0]), g = grade(offStars[0].ovr); offLines.push(P(4, [`The best of the rest is ${a}, ${article(g)} ${g} player.`, `${a} is the one defenses will have to find.`])); }
  if (offStars[1]) { const a = ref(offStars[1]); offLines.push(P(5, [`${a} gives them a second threat.`, `Keep an eye on ${a} too.`])); }

  const front = t.defense !== undefined && DEF_WORDS[t.defense]
    ? P(6, [`On defense the ${t.nickname} line up in ${t.defense === 2 ? 'a multiple front' : `a ${DEF_WORDS[t.defense]}`}.`, `The defense plays ${t.defense === 2 ? 'a multiple front' : `out of a ${DEF_WORDS[t.defense]}`}.`])
    : P(6, [`On defense the ${t.nickname} are still finding out who they are.`]);
  const defLines: string[] = [];
  const defStars = def.slice(0, 2);
  if (defStars[0]) { const a = ref(defStars[0]), g = grade(defStars[0].ovr); defLines.push(P(7, [`${a} leads the unit.`, `It starts with ${a}, ${article(g)} ${g} player.`])); }
  if (defStars[1]) { const a = ref(defStars[1]); defLines.push(P(8, [`${a} is the other name to know.`, `${a} is not far behind.`])); }
  const ao = avg(off), ad = avg(def);
  const close = ao - ad >= 3
    ? P(9, ['The offense will have to carry them early.', 'They will need to win shootouts until the defense catches up.'])
    : ad - ao >= 3
      ? P(9, ['The defense should keep them in games while the offense finds its feet.', 'Low-scoring games suit them best.'])
      : P(9, ['A new program needs time; a bowl game would be a fine first season.', 'Nobody knows what to expect from them yet, and that may help.']);

  // Both paragraphs within the game's limit: the extra lines go first, the opener and the closer stay.
  let offense = [opener, scheme, ...offLines].filter(Boolean);
  let defense = [front, ...defLines, close];
  const size = () => clean(offense.join(' ')).length + clean(defense.join(' ')).length;
  while (size() > REPORT_LIMIT && defense.length > 2) defense.splice(defense.length - 2, 1);
  while (size() > REPORT_LIMIT && offense.length > 1) offense.pop();
  return { offense: clean(offense.join(' ')), defense: clean(defense.join(' ')) };
}

export { OFFENSE, DEFENSE };
