// The Walsh Report of a team new to its slot this season (H-080, user 2026-12-05): a custom team's first season, or a
// team back in the game after time away. Its slot's last-season facts belong to the team it replaced, so walshGen's
// report doesn't fit; the Team Designer's template (designer/walshNew.ts) does, with the dynasty's coach and players.

import type { DSeason, Dynasty } from './model';
import { idIn, teamOf } from './programIds';
import { newTeamReport, type NewTeamPlayer } from '../designer/walshNew';
import { parseStyle } from '../styles';
import { ovrOf } from './ratings';
import type { Report } from '../walsh';

/** Whether the team in `slot` is new there this season: not in that slot the season before, or (the first season) a
 *  custom team or a team moved from its own slot. */
export function newInSlot(d: Dynasty, season: DSeason, slot: number): boolean {
  const prev = d.seasons[season.index - 1];
  if (!prev) { const t = teamOf(d, idIn(season, slot)); return !!t.custom || (t.romSlot ?? slot) !== slot; }
  return idIn(prev, slot) !== idIn(season, slot);
}

/** Seasons the team now in `slot` was out of the game just before this one (0: none, or it never played). */
function awaySeasons(d: Dynasty, season: DSeason, slot: number): number {
  const id = idIn(season, slot);
  let n = 0;
  for (let i = season.index - 1; i >= 0; i--) {
    const s = d.seasons[i];
    const inGame = s.slotTeam ? s.slotTeam.includes(id) : id < d.teams.length;
    if (inGame) return n;
    n++;
  }
  return n;
}

/** Whether the team now in `slot` was in the game in an earlier season of the dynasty (a game team always was, in
 *  the game it comes from: a game team back before the first season counts as back). */
function playedBefore(d: Dynasty, season: DSeason, slot: number): boolean {
  const id = idIn(season, slot);
  if (!teamOf(d, id).custom) return true;
  return d.seasons.slice(0, season.index).some((s) => (s.slotTeam ? s.slotTeam.includes(id) : id < d.teams.length));
}

/** The report: the team, its head coach, a custom team's offense and defense styles, and its best starters. */
export function newTeamWalsh(d: Dynasty, season: DSeason, slot: number, variant = 0): Report {
  // the team that held the slot that season, and its coach then (the season's coaches; the current one before it's set)
  const t = teamOf(d, idIn(season, slot));
  const was = season.coach?.[slot];
  const coach = (was !== undefined && was !== null ? d.coaches?.find((c) => c.id === was) : undefined) ?? d.coaches?.find((c) => c.team === slot && c.status === 'coach');
  const byId = new Map(d.players.map((p) => [p.id, p]));
  const players: NewTeamPlayer[] = (season.slots[slot] ?? []).flatMap((i) => {
    const p = i === null ? undefined : byId.get(i);
    return p ? [{ pos: p.pos, number: p.jersey >= 0 && p.jersey <= 99 ? p.jersey : null, name: `${p.first} ${p.last}`.trim(), ovr: ovrOf(p) }] : [];
  });
  const style = (k: 'offense' | 'defense') => { try { const v = t.custom?.[k]; return v === undefined ? undefined : parseStyle(k, v); } catch { return undefined; } };
  return newTeamReport({
    school: t.school, nickname: t.nickname, coach: coach?.name, offense: style('offense'), defense: style('defense'), players,
    back: playedBefore(d, season, slot) ? { seasons: awaySeasons(d, season, slot) } : undefined,
    level: d.edition === '1994' ? 'Division I-A' : 'the FBS', variant,
  });
}
