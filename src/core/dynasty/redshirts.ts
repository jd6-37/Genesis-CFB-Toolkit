// Redshirts, in 1994 dynasties only (user, 2026-12-02: "making red shirt a thing in the 94 dynasty app … a better
// experience for people looking to play a dynasty set in 1994"; the 2026 edition keeps the NCAA's five-year rule
// with SR+). The 1994 rule was five years to play four seasons, and only the 32 players of the Active Roster are
// in the game, so: a player who spends a season off the Active Roster redshirts (the 32 can't change during a season, so there are
// no partial seasons: "a season", never "a whole season", in what the user reads; user, 2026-12-02), automatically, once in his
// career (user: "Anybody on the 32-man backups roster is simply redshirted that year because it's not like we can
// switch them mid-year anyway"; "the player can only redshirt once, of course"). He keeps his class for the next
// season and shows as FR(RS), SO(RS) … from then on. There is no SR+ year in a 1994 dynasty.
//
// `DPlayer.rs`: he has used his redshirt year. At the start of a dynasty the real status is used where a source
// printed it (five schools: rosters-1994.csv's `redshirt` column); the others are estimated at the rates those
// sources show (about half of the listed freshmen were redshirt freshmen; 85-90% of the older players had
// redshirted).
import { CLASSES, type ClassYear, type Dynasty, type DPlayer } from './model';
import type { Roster1994Row } from './rosters1994';
import { editionOf } from './edition';

/** The version of the redshirt data a dynasty has (Dynasty.redshirts). */
export const REDSHIRTS_V = 1;
/** Share of a starting roster already redshirted, where no source says: the freshmen listed, and the older players. */
export const RS_FRESHMEN = 0.5, RS_OLDER = 0.85;

/** Whether this dynasty has redshirts. */
export const hasRedshirts = (d: Dynasty): boolean => editionOf(d).id === '1994';
export const needsRedshirts = (d: Dynasty): boolean => hasRedshirts(d) && (d.redshirts ?? 0) < REDSHIRTS_V;

/** His class as shown: "SO(RS)" once he has redshirted (user, 2026-12-02: "instead of RS SR it should read SR(RS)"). */
export const clsLabel = (p: Pick<DPlayer, 'cls' | 'rs'>): string => (p.rs ? `${p.cls}(RS)` : p.cls);
/** The classes a player can have in a 1994 dynasty, as shown (Edit player, the players CSV): no SR+. */
export const RS_CLASSES = ['FR', 'FR(RS)', 'SO', 'SO(RS)', 'JR', 'JR(RS)', 'SR', 'SR(RS)'] as const;
/** A shown class back to the class and the redshirt flag ("so(rs)" → SO, true). */
export function parseCls(s: string): { cls: string; rs: boolean } {
  const t = s.toUpperCase().replace(/\s+/g, '');
  const m = /^(.*)\(RS\)$/.exec(t);
  return { cls: m ? m[1] : t, rs: !!m };
}

/** Whether he is redshirting the current season: on a team's backups this season, and not redshirted before. */
export function redshirting(d: Dynasty, p: DPlayer): boolean {
  if (!hasRedshirts(d) || d.offseason || p.rs || p.status !== 'active' || p.team === null) return false;
  const slots = d.seasons[d.seasons.length - 1]?.slots[p.team];
  return !!slots && !slots.includes(p.id);
}

const chance = (id: number) => { let x = Math.imul(id ^ 0x5253, 0x9e3779b1) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };

/**
 * Gives a 1994 dynasty its redshirt data, once: the starting players' status (the lists' where known: `rows` at
 * creation; else estimated), an SR+ of an older dynasty becomes an SR(RS), and players signed in the dynasty have
 * not redshirted.
 */
export function withRedshirts(d: Dynasty, rows?: Roster1994Row[]): Dynasty {
  if (!needsRedshirts(d)) return d;
  const one = (p: DPlayer): DPlayer => {
    if (p.rs !== undefined) return p.cls === 'SR+' ? { ...p, cls: 'SR', rs: true } : p;
    if (p.cls === 'SR+') return { ...p, cls: 'SR', rs: true };
    if (p.srcId == null) return p;
    const row = rows && p.srcId >= 200000 ? rows[p.srcId - 200000] : undefined;
    const rs = row?.rs === 'Y' ? true : row?.rs === 'N' ? false : chance(p.id) < (p.cls === 'FR' ? RS_FRESHMEN : RS_OLDER);
    return rs ? { ...p, rs: true } : p;
  };
  // An offseason in progress keeps the players as they were before it (Start the offseason over): those too.
  const offseason = d.offseason ? { ...d.offseason, before: d.offseason.before.map(one) } : d.offseason;
  return { ...d, players: d.players.map(one), ...(offseason ? { offseason } : {}), redshirts: REDSHIRTS_V };
}

/**
 * The class byte of the game's names set (NAM1; claude.ai project handoff H-072, v2.2.0-rc.16): 0 FR, 1 SO, 2 JR, 3 SR,
 * 4 SR+, and from NAM1 version 2 0x10-0x13 for a redshirt class (bit 4 on a class 0-3), which Team Rosters prints as
 * R-FR, R-SO, R-JR, R-SR. A version 1 ROM prints nothing for those, so it gets the plain class.
 */
export const RS_CLASS_BIT = 0x10;
export function classByte(p: Pick<DPlayer, 'cls' | 'rs'>, nam1Version: number): number {
  const c = CLASSES.indexOf(p.cls);
  return p.rs && nam1Version >= 2 && c >= 0 && c <= 3 ? RS_CLASS_BIT | c : c;
}
/** A class byte read from a names table: the class and whether it is a redshirt class; no class for anything else (0xFF, and 5 in the 1994 ROM's own table). */
export function classOfByte(b: number): { cls?: ClassYear; rs: boolean } {
  if (b >= 0 && b <= 4) return { cls: CLASSES[b], rs: false };
  if (b >= RS_CLASS_BIT && b <= (RS_CLASS_BIT | 3)) return { cls: CLASSES[b & 3], rs: true };
  return { rs: false };
}
