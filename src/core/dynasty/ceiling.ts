// High and low ceilings (user, 2026-11-29: "add the label 'high ceiling' or 'low ceiling' to players who are high or
// low potential, but … only AFTER/with their first training results"; high-school signees after their first year,
// transfers in the offseason they sign). The tag is his potential rating alone (user, 2026-11-29: "that's all it
// means - his potential rating"): among the highest or the lowest of the players of his position group and class.

import { POT_SCALE } from './progression';
import type { DPlayer, Dynasty } from './model';
import { ARCH_GROUP } from './scouting';

export type Ceiling = 'high' | 'low';
/** The share of a position group and class tagged at each end. */
export const CEILING_SHARE = 0.15;

/** Every active player's ceiling tag, once he has trained in the dynasty. */
export function ceilings(d: Dynasty): Map<number, Ceiling> {
  const out = new Map<number, Ceiling>();
  const groups = new Map<string, DPlayer[]>();
  for (const p of d.players) {
    if (p.status !== 'active' || !(p.trained ?? 0) || p.pot === undefined || p.potScale !== POT_SCALE) continue;
    const k = `${ARCH_GROUP[p.pos] ?? p.pos}|${p.cls}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  for (const list of groups.values()) {
    if (list.length < 8) continue;
    const sorted = list.slice().sort((a, b) => b.pot! - a.pot! || a.id - b.id);
    const n = Math.max(1, Math.round(sorted.length * CEILING_SHARE));
    for (const p of sorted.slice(0, n)) out.set(p.id, 'high');
    for (const p of sorted.slice(-n)) if (!out.has(p.id)) out.set(p.id, 'low');
  }
  return out;
}
