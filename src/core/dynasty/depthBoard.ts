// The offseason depth chart at a glance (user, 2026-11-29: "a madden ultimate team style depth chart … so I can
// quickly see where my gaps are … who's a returning starter, who's coming from my backups, and where the gaps
// are", with a switch, off by default, for where the commitments would fall in).
//
// Next season's chart is the projected one (teamDepth with open spots: a spot takes only a player of its own
// position) from the players still on the team; players in the transfer portal are left out (they leave unless
// they come back). Each spot is tagged against last season's 32 for the team.

import { DEPTH_SLOTS } from './offseason';
import { SLOT_DEF, teamDepth } from './depth';
import type { DPlayer, Dynasty } from './model';
import type { Prospect } from './recruiting';

export type DepthTag = 'returning' | 'up' | 'new' | 'commit' | 'open';

export interface DepthSpot {
  slot: number;
  label: string;
  /** One of the 11 / kicker / punter (not a depth spot: HB2, WR3 …). */
  starter: boolean;
  player: DPlayer | null;
  /** The commitment in the spot (with the switch on). */
  commit?: Prospect;
  tag: DepthTag;
  /** The spot's backup on the bench (the next best of its position). */
  bench: DPlayer | null;
  /** Last season's player in this spot, when he's gone (or in the portal), and why. */
  lost?: { player: DPlayer; why: string };
}

const WHY: Record<string, string> = { graduated: 'Graduated', pro: 'Went pro', transferred: 'Transferred', cut: 'Left' };

export function depthBoard(d: Dynasty, team: number, withCommits = false): DepthSpot[] {
  const rs = d.offseason?.recruiting;
  const inPortal = new Set((rs?.prospects ?? []).filter((p) => p.id > 0 && p.from === team && p.committed !== team).map((p) => p.id));
  const roster = d.players.filter((p) => p.status === 'active' && p.team === team && !inPortal.has(p.id));
  const commits = withCommits ? (rs?.prospects ?? []).filter((p) => p.committed === team && !roster.some((x) => x.id === p.id)) : [];
  const byCommit = new Map(commits.map((c) => [c.player.id, c]));
  const { slots, bench } = teamDepth([...roster, ...commits.map((c) => c.player)], true);
  const prev = d.seasons[d.seasons.length - 1];
  const prevSlots = prev?.slots?.[team] ?? [];
  const prevStart = new Set(prevSlots.filter((id, s): id is number => id !== null && !DEPTH_SLOTS.has(SLOT_DEF[s].label)));
  const prevAny = new Set([...prevSlots, ...(prev?.bench?.[team] ?? [])].filter((id): id is number => id !== null));
  const byId = new Map(roster.map((p) => [p.id, p]));
  return SLOT_DEF.map((def, slot) => {
    const id = slots[slot];
    const commit = id !== null ? byCommit.get(id) : undefined;
    const player = id === null ? null : commit ? commit.player : byId.get(id) ?? null;
    const tag: DepthTag = !player ? 'open' : commit ? 'commit' : prevStart.has(player.id) ? 'returning' : prevAny.has(player.id) ? 'up' : 'new';
    const b = bench[slot];
    const benchP = b === null ? null : byCommit.get(b)?.player ?? byId.get(b) ?? null;
    const was = prevSlots[slot];
    const old = was != null ? d.players[was - 1] : undefined;
    const gone = old && (old.status !== 'active' || old.team !== team || inPortal.has(old.id)) ? old : undefined;
    return {
      slot, label: def.label, starter: !DEPTH_SLOTS.has(def.label), player, tag, bench: benchP, ...(commit ? { commit } : {}),
      ...(gone ? { lost: { player: gone, why: inPortal.has(gone.id) ? 'In the portal' : WHY[gone.status] ?? 'Left' } } : {}),
    };
  });
}
