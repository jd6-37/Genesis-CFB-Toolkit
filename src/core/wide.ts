// The 138-team 2026 Season Edition (Elevated v2.0.0 on): a 4 MB ROM whose team table (0x28DC) grew to
// one pointer per FBS team, with the per-team tables above 2 MB. The team blocks have the original
// format (names, group, roster), so the roster and rating code works on them; only the team count and
// the tables move. Layout from the build (claude/tools/t138_build.mts in the project notes):
//   0x218000 "OVR1" + N x {OFF, DEF}      0x218200 CPU style sets, 8 x 32 bytes (team t: byte t>>3, bit t&7)
//   0x218300 menu order, 0x218400 inverse  0x218500 end zones, N words     0x218700 fight songs, N bytes
//   0x218800 Walsh paragraph table, 6 + 2N longs (text from 0x219000)       0x230000 the new team blocks

import { rl } from './bytes';
import { isWideBw95 } from './romfile';
import { ktabOf } from './kits';

export const WIDE = {
  teamTable: 0x0028dc,
  ovr: 0x218000,
  styles: 0x218200,
  styleSet: 32,
  order: 0x218300,
  inverse: 0x218400,
  endZones: 0x218500,
  songs: 0x218700,
  walshTable: 0x218800,
  walsh: 0x219000,
  blocks: 0x230000,
} as const;

/** Teams in a wide ROM's team table (pointers to blocks, up to the first entry that isn't one). */
export function wideTeamCount(d: Uint8Array): number {
  let n = 0;
  while (n < 256) {
    const b = rl(d, WIDE.teamTable + 4 * n);
    if (b < 0x200 || b >= d.length || b === 0xffffffff) break;
    n++;
  }
  return n;
}

/** Why a wide ROM isn't the layout the tools know; empty if it is. */
export function wideLayoutProblems(d: Uint8Array): string[] {
  if (!isWideBw95(d)) return ['not the 138-team edition'];
  const n = wideTeamCount(d);
  if (n <= 36 || n > 256) return [`the team table has ${n} teams`];
  if (String.fromCharCode(...d.subarray(WIDE.ovr, WIDE.ovr + 4)) !== 'OVR1') return ['no team OVR table at 0x218000'];
  const intro = rl(d, WIDE.walshTable);
  if (String.fromCharCode(...d.subarray(intro, intro + 15)) !== 'Welcome to {c}.') return ['no Walsh Report table at 0x218800'];
  return [];
}

/**
 * The season teams (138 / 107): since 2026 test72 / 1994 test73 the team table also lists the 32 historic teams
 * (Exhibition only, after the season teams; H-045), so the season count is KTAB's ("KIT1" where the manifest's KIT1
 * entry says, else 0x2B6000; a word at +4), which the manifest's season-team count also gives. Without KTAB, the team table's count.
 */
export function seasonTeamCount(d: Uint8Array): number {
  const n = wideTeamCount(d);
  const { at: KTAB } = ktabOf(d);
  if (String.fromCharCode(...d.subarray(KTAB, KTAB + 4)) !== 'KIT1') return n;
  const k = (d[KTAB + 4] << 8) | d[KTAB + 5];
  return k > 36 && k <= n ? k : n;
}

/** The manifest ("ELV1" at 0x2DFF00, src/core/manifest.ts): the word at +0x2E is the number of teams Game Setup offers. */
const MANIFEST = 0x2dff00;

/**
 * Every team Game Setup offers (season teams, then the historic teams). The team table also has the hidden
 * FCS / I-AA opponents of the Real schedule after them (rc.20 on; claude.ai project handoff H-075), which no tool
 * lists: the count is the manifest's, and the team table's on a ROM without one.
 */
export function setupTeamsOf(d: Uint8Array): number {
  if (!isWide(d)) return 36;
  const n = wideTeamCount(d);
  if (String.fromCharCode(...d.subarray(MANIFEST, MANIFEST + 4)) !== 'ELV1') return n;
  const k = (d[MANIFEST + 0x2e] << 8) | d[MANIFEST + 0x2f];
  return k >= teamsOf(d) && k <= n ? k : n;
}

// The tools ask this for every team and bit, and no tool rewrites the team table or the tables checked
// above, so the answer is kept per buffer.
const known = new WeakMap<Uint8Array, number>();

/** How many teams a BW95 ROM has: 36, or the wide ROM's count (0 for a wide ROM with another layout). */
function count(d: Uint8Array): number {
  let n = known.get(d);
  if (n === undefined) {
    n = !isWideBw95(d) ? 36 : wideLayoutProblems(d).length ? 0 : seasonTeamCount(d);
    known.set(d, n);
  }
  return n;
}

/** True for a wide ROM with the known layout. */
export const isWide = (d: Uint8Array) => count(d) > 36;

/**
 * How many season teams a BW95 ROM has: 36, or the wide ROM's season count (138 / 107). Every tool and the Dynasty
 * app work on these; the historic teams after them are never written (H-045). `setupTeamsOf` counts them too.
 */
export const teamsOf = (d: Uint8Array) => (isWide(d) ? count(d) : 36);
