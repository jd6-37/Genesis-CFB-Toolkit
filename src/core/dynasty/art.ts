// Team art for the Dynasty pages, drawn from the user's own ROM (kept in the browser, never exported).

import { parseBw95 } from '../bw95';
import { renderSprites } from '../render';
import { teamsOf } from '../wide';
import { outsideTeams } from './outside';
import type { TeamArt } from './storage';
import type { Dynasty } from './model';
import { withSeasonTeams } from './offseason';
import { writeTeam } from '../designer/write';

/**
 * Team art of the season teams, or of the first `count` teams (the website's historic teams). Without `count`, a ROM
 * with hidden FCS / I-AA opponents (outside.ts) gets one more entry after the season teams: the generic logo and
 * helmet they all share (`outsideArtOf`).
 */
export function teamArt(rom: Uint8Array, count?: number): TeamArt[] {
  const n = count ?? teamsOf(rom);
  const hidden = count === undefined ? Object.keys(outsideTeams(rom)).map(Number).sort((a, b) => a - b)[0] : undefined;
  const all = parseBw95(rom, hidden !== undefined ? hidden + 1 : n);
  const pics = (hidden !== undefined ? [...all.slice(0, n), all[hidden]] : all).map((t) => {
    const pal = t.mascot.palette;
    const pic = (tiles: Uint8Array, groups: (typeof t.mascot.groups)[number] | undefined) => {
      if (!pal || !groups || !groups.length) return null;
      try {
        return renderSprites(tiles, pal, [groups]);
      } catch {
        return null;
      }
    };
    return {
      logo: pic(t.mascot.tiles, t.mascot.groups[1]),
      helmet: pic(t.helmet.tiles, t.helmet.groups[0]),
      word: pic(t.mascot.tiles, t.mascot.groups[2]),
    };
  });
  return pics;
}

/** The hidden opponents' shared art in a dynasty's art list (the entry after its teams), or null. */
export const outsideArtOf = (art: TeamArt[] | null, teams: number): TeamArt | null => art?.[teams] ?? null;

/**
 * The art of a dynasty's teams as they are now (programs.ts, H-080): custom teams and teams back in another team's
 * place drawn from the ROM with them written in; the teams out of the game by team id.
 */
export function dynastyArt(d: Dynasty, rom: Uint8Array): { art: TeamArt[]; away: Record<number, TeamArt> } {
  const base = teamArt(rom);
  const art = d.teams.some((t, i) => t.custom || (t.romSlot ?? i) !== i) ? teamArt(withSeasonTeams(d, null, rom)) : base;
  const away: Record<number, TeamArt> = {};
  for (const a of d.away ?? []) {
    const custom = a.team.custom ?? a.custom;
    away[a.id] = custom ? teamArt(writeTeam(rom, a.slot, { ...custom, ovr: undefined }))[a.slot] : base[a.team.romSlot ?? a.slot];
  }
  return { art, away };
}
