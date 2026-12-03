// Recruit ratings of 1994 dynasties (user, 2026-12-03). Recruiting stars are a later invention, and in 1994 there
// was far less to read about a prospect: the best are Blue Chip, then All-State, then All-Area, and a prospect
// below that has no rating at all (scout him; "Local Buzz" for two stars was weighed and dropped, user 2026-12-03). The five star levels stay underneath for the recruiting
// math; this is only what a 1994 dynasty shows and says. 2026 dynasties keep their stars.
import { editionOf } from './edition';
import type { Dynasty } from './model';

export interface Tier { key: 'chip' | 'state' | 'area'; name: string }
const TIERS: (Tier | null)[] = [null, null, null, { key: 'area', name: 'All-Area' }, { key: 'state', name: 'All-State' }, { key: 'chip', name: 'Blue Chip' }];

/** Does this dynasty name its recruits' ratings (1994) in place of stars? */
export const usesTiers = (d: Dynasty): boolean => editionOf(d).id === '1994';
/** The rating a star level shows in a 1994 dynasty; null for an unrated prospect (two stars or one) and a walk-on. */
export const tierOf = (stars: number): Tier | null => TIERS[Math.max(0, Math.min(5, Math.round(stars)))];
/** The rated levels, best first. */
export const TIER_STARS = [5, 4, 3] as const;

/** For prose before a noun: "4-star" in 2026; "All-State" in 1994, '' for an unrated prospect. */
export const starWord = (d: Dynasty, stars: number): string => (usesTiers(d) ? tierOf(stars)?.name ?? '' : `${stars}-star`);
/** Compact: "4★" in 2026; "All-State" in 1994, '' for an unrated prospect. */
export const starShort = (d: Dynasty, stars: number): string => (usesTiers(d) ? tierOf(stars)?.name ?? '' : `${stars}★`);
/** A count of a level's players for prose: "2 5-star players" / "2 Blue Chip players". */
export const starNoun = (d: Dynasty, stars: number, n: number, noun = 'player'): string => `${n} ${starWord(d, stars)} ${noun}${n === 1 ? '' : 's'}`;
/** Joins a rating and what follows it without a stray space when there is no rating. */
export const rated = (d: Dynasty, stars: number, rest: string): string => `${starWord(d, stars)} ${rest}`.trim();
