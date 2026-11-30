// Coaches' headshots (spec: "new headshot options: visors, caps, glasses, gray hair"; mockups: "Coach headshot
// options"): the players' 16-bit portrait (headshot.ts) with a coach's headwear in his team's colors, glasses, an
// older face's lines, and hair that grays, whitens and thins with age. Generated from the coach's id and age (the
// same every time); the user can change any part (DCoach.look).
import { rng } from './model';
import type { DCoach } from './coaches';
import { eyeColorFor, eyeRgb, type HeadshotLook } from './headshot';
import { BEARD_STYLES, HAIR_STYLES, hexRgb, jawNeckFor, skin16Of, type Beard, type Build, type Jaw, type Mouth, type Neck } from './portrait';
import { HAIR_STYLE_LABELS } from './headshot';
import { toneFor } from './appearance';

export const COACH_HATS = ['none', 'visor', 'cap'] as const;
export const COACH_HAT_LABELS: Record<(typeof COACH_HATS)[number], string> = { none: 'None', visor: 'Visor', cap: 'Cap' };
export const COACH_GLASSES = ['none', 'square', 'round'] as const;
export const COACH_GLASSES_LABELS: Record<(typeof COACH_GLASSES)[number], string> = { none: 'None', square: 'Square', round: 'Round' };
/** Every player hair style and thinning (user, 2026-11-30: "coaches: need all the facial structure and hair options that the players have"). */
export const COACH_HAIR = ['thinning', ...HAIR_STYLES] as const;
export const COACH_HAIR_LABELS: Record<(typeof COACH_HAIR)[number], string> = { thinning: 'Thinning', ...HAIR_STYLE_LABELS };
/** Dark, brown, salt and pepper, gray, white. */
const COACH_HAIR_COLORS = ['#241a15', '#553522', '#6a6662', '#8e8a86', '#c4c2be'];
export const COACH_HAIR_COLOR_LABELS = ['Dark', 'Brown', 'Salt and pepper', 'Gray', 'White'] as const;
export const SKIN_LABELS = ['Light', 'Tan', 'Brown', 'Dark'] as const;

/** A coach's stored changes to his generated look. */
export interface CoachLookEdit {
  hat?: (typeof COACH_HATS)[number];
  glasses?: (typeof COACH_GLASSES)[number];
  hair?: (typeof COACH_HAIR)[number];
  hairColor?: number;
  /** The old four-tone skin (0-3); skin16 (0-15) wins when set. */
  skin?: number;
  skin16?: number;
  beard?: Beard;
  build?: Build;
  mouth?: Mouth;
  /** Young (under 45), middle-aged (45-59) or older (60 and up) by his age; the user can change it. */
  age?: 'young' | 'middle' | 'older';
  /** Face and neck shape (user, 2026-11-29: as players have). */
  jaw?: Jaw;
  neck?: Neck;
}
export const COACH_AGES = ['young', 'middle', 'older'] as const;
export const COACH_BEARDS = BEARD_STYLES;

/** The generated choices: from his id, and his age for the hair color, thinning and lines. */
export function coachLookChoices(c: Pick<DCoach, 'id' | 'born' | 'look' | 'real'>, year: number): Required<CoachLookEdit> {
  const r = rng((Math.imul(c.id + 1, 0x2c1b3c6d) ^ 0x7f4a7c15) >>> 0);
  const age = year - c.born;
  const skin = [0, 0, 0, 1, 1, 1, 2, 3][Math.floor(r() * 8)];
  const hat = COACH_HATS[Math.floor(r() * 3)];
  const glasses = r() < 0.15 + Math.max(0, age - 45) * 0.012 ? (r() < 0.6 ? 'square' : 'round') : 'none';
  // Hair color by age: dark or brown when young, salt and pepper in the 50s, gray, then white from about 65.
  const t = (age - 42) / 8 + (r() - 0.5);
  const hairColor = t < 0 ? (r() < 0.5 ? 0 : 1) : t < 1.2 ? 2 : t < 2.6 ? 3 : 4;
  const thin = r() < Math.max(0, (age - 40) * 0.025);
  const hair: (typeof COACH_HAIR)[number] = r() < 0.08 ? 'bald' : thin ? 'thinning' : (['short', 'short', 'buzz', 'fade', 'curls'] as const)[Math.floor(r() * 5)];
  let beard: Required<CoachLookEdit>['beard'] = r() < 0.12 ? 'stubble' : r() < 0.06 ? 'goatee' : 'none';
  if (beard === 'none' && rng((Math.imul(c.id + 3, 0x165667b1) ^ 0x27d4eb2f) >>> 0)() < 0.08) beard = 'mustache';
  const ageLook = age < 45 ? 'young' : age < 60 ? 'middle' : 'older'; // user, 2026-11-18
  // Jaw and neck: the same draws coachLook has always made (so no coach's face changes), now editable.
  const r2 = rng((Math.imul(c.id + 11, 0x7feb352d) ^ 0x846ca68b) >>> 0);
  const { jaw, neck } = jawNeckFor('QB', r2(), r2());
  // His 16-tone skin from his own draw in his half (White 1-8, Black 7-16), and his mouth as before.
  const skin16 = toneFor(skin >= 2, 'QB', rng((Math.imul(c.id + 31, 0x4cf5ad43) ^ 0x3c6ef372) >>> 0)());
  const mouth: Mouth = age >= 60 ? 'serious' : (['neutral', 'smile', 'serious'] as const)[c.id % 3];
  const gen: Required<CoachLookEdit> = { hat, glasses, hair, hairColor, skin, skin16, beard, age: ageLook, jaw, neck, build: 'medium', mouth };
  // His real look (real 2026 coaches, realLooks.ts), then the user's own changes.
  const out = { ...gen, ...(c.real ?? {}), ...(c.look ?? {}) };
  // A stored four-tone skin (before 2026-11-30) still decides the tone when no 16-tone one was set.
  if (c.look?.skin !== undefined && c.look.skin16 === undefined) out.skin16 = skin16Of(c.look.skin);
  return out;
}

/** The headshot look for drawHeadshot (headshot.ts); hat colors are the team's (or gray without a team). */
export function coachLook(c: Pick<DCoach, 'id' | 'born' | 'look' | 'real'>, year: number, colors: [string, string] | null): HeadshotLook {
  const ch = coachLookChoices(c, year);
  const age = year - c.born;
  const r = rng((Math.imul(c.id + 11, 0x7feb352d) ^ 0x846ca68b) >>> 0);
  r(); r(); // the jaw and neck draws (coachLookChoices), kept so the eye color stays the same
  return {
    skin: ch.skin16, build: ch.build, jaw: ch.jaw, neck: ch.neck, age: ch.age,
    hair: ch.hair === 'thinning' ? 'short' : ch.hair, thinning: ch.hair === 'thinning',
    hairColor: hexRgb(COACH_HAIR_COLORS[ch.hairColor] ?? COACH_HAIR_COLORS[0]),
    beard: ch.beard, mouth: ch.mouth, eyeColor: eyeRgb(eyeColorFor(ch.skin, r())),
    hat: ch.hat, hatColors: colors ?? ['#3a3d44', '#c8cacf'], glasses: ch.glasses,
  };
}
