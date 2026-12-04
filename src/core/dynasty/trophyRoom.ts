// The user's trophy room (user, 2026-11-27: "a user trophy room showing all awards, titles, bowls, etc. This should
// carry through dynasties, meaning I might play 10 seasons with Tulane, win a champ, remove them from my user
// controlled teams, and then control another team for a few years"). Everything a team won in the seasons the user
// controlled it (DSeason.userTeams), and the coach awards of the coaches the user managed (DSeason.userCoaches).
import { bowlArt, bracketOf, CFP_TITLE_ART } from './bracket';
import { isOpenSlot } from './outside';
import { bowlOf, bowlWeek, INDEPENDENT, seasonView, standings, weekName, type SeasonView, recText } from './derive';
import { userCoachesOf, userTeamsOf, type DSeason, type Dynasty } from './model';
import { HEISMAN, POSITION_AWARDS, COACH_AWARDS, seasonAwards } from './awards';
import { trophyOf } from './trophies';
import { idIn, schoolOf, slotIn } from './programIds';

export type TrophyKind = 'national' | 'conference' | 'postseason' | 'rivalry' | 'player' | 'coach';
export interface TrophyItem {
  kind: TrophyKind;
  year: number;
  team: number;
  title: string;
  note: string;
  /** The art key (public/media/trophies/<art>.png, or the user's picture). */
  art: string;
  player?: number;
  coach?: number | null;
}
export interface Stint { team: number; from: number; to: number; w: number; l: number; t: number; national: number; conference: number }
export interface TrophyRoom { stints: Stint[]; items: TrophyItem[] }

/** A conference's champion: its title game's winner, else (once the regular season is over) its standings leader. */
export function confChampion(v: SeasonView, conf: number): number | null {
  if (conf === INDEPENDENT) return null;
  const s = v.save?.season;
  if (!s) return null;
  const tw = s.lastRegularWeek + 1;
  if (!v.bowls || tw !== bowlWeek(v)) {
    const g = v.games.find((x) => x.week === tw && x.vs !== null && x.hs !== null && x.visitor !== null && x.home !== null
      && v.season.conf[x.visitor] === conf && v.season.conf[x.home] === conf);
    if (g) return g.vs! > g.hs! ? g.visitor : g.hs! > g.vs! ? g.home : null;
  }
  const regularDone = v.games.filter((g) => g.week <= s.lastRegularWeek).every((g) => g.vs !== null || isOpenSlot(g));
  return regularDone ? standings(v, conf)[0]?.team ?? null : null;
}

const won = (g: { vs: number | null; hs: number | null; visitor: number | null; home: number | null }, t: number) =>
  g.vs !== null && g.hs !== null && g.vs !== g.hs && ((g.visitor === t && g.vs > g.hs) || (g.home === t && g.hs > g.vs));

export function trophyRoom(d: Dynasty): TrophyRoom {
  const items: TrophyItem[] = [];
  const perSeason: { s: DSeason; v: SeasonView; users: number[] }[] = d.seasons.map((s) => ({ s, v: seasonView(d, s), users: userTeamsOf(d, s) }));
  for (const { s, v, users } of perSeason) {
    const year = s.year;
    // Items and stints name team ids (programIds.ts): a team the user coached keeps its trophies if it leaves the game.
    const id = (t: number) => idIn(s, t);
    const school = (t: number) => schoolOf(d, id(t));
    for (const t of users) {
      const rec = v.records[t];
      // The CFP's title game has its own trophy (user, 2026-11-28: "a CFP National Championship (change from National
      // title)"); BCS 2 seasons and 1994's final poll keep the national title cup.
      const br = v.bowls ? null : bracketOf(d, v);
      const cfp = br !== null && br.size !== 2;
      if (v.done && v.champion === t) {
        items.push({ kind: 'national', year, team: id(t), title: cfp ? 'CFP National Championship' : br ? 'BCS National Championship' : 'National champions', note: `${recText(rec)}`, art: cfp ? CFP_TITLE_ART : 'national' });
      }
      const c = s.conf[t];
      if (confChampion(v, c) === t && (v.done || v.games.some((g) => g.week > (v.save?.season?.lastRegularWeek ?? 99) && g.vs !== null))) {
        items.push({ kind: 'conference', year, team: id(t), title: `${s.confNames[c]} champions`, note: `${recText(rec)}`, art: 'conference' });
      }
      for (const g of v.games) {
        // A tied bowl (1994: no overtime in the bowls): both teams take the bowl's trophy home (user, 2026-12-03, after
        // the 1990 Independence Bowl, where both did).
        if (g.visitor !== null && g.home !== null && g.vs !== null && g.vs === g.hs && (g.visitor === t || g.home === t)) {
          const tiedBowl = v.bowls ? bowlOf(v, g) : null;
          if (tiedBowl) items.push({ kind: 'postseason', year, team: id(t), title: tiedBowl, note: `tied ${school(g.visitor === t ? g.home : g.visitor)} ${g.vs}-${g.hs}`, art: bowlArt(tiedBowl) });
          continue;
        }
        if (g.visitor === null || g.home === null || !won(g, t)) continue;
        const opp = g.visitor === t ? g.home : g.visitor;
        const score = `${Math.max(g.vs!, g.hs!)}-${Math.min(g.vs!, g.hs!)}`;
        // Bowls (1994) and playoff wins short of the title game (the title is its own trophy).
        const bowl = v.bowls ? bowlOf(v, g) : null;
        const lastWeek = Math.max(...v.games.map((x) => x.week));
        // Each bowl has its own trophy (1994's bowls, the CFP's quarterfinal and semifinal bowls); playoff games without a
        // bowl (first and second rounds) keep the playoff win trophy (user, 2026-11-28).
        const cfpBowl = br?.games.flat().find((x) => x.game === g.index && x.bowl)?.bowl ?? null;
        if (bowl) items.push({ kind: 'postseason', year, team: id(t), title: bowl, note: `beat ${school(opp)} ${score}`, art: bowlArt(bowl) });
        else if (!v.bowls && g.week > (v.save?.season?.lastRegularWeek ?? 99) + 1 && g.week < lastWeek) {
          const round = weekName(v, g.week).replace(/s$/, '');
          if (cfpBowl) items.push({ kind: 'postseason', year, team: id(t), title: cfpBowl, note: `CFP ${round}: beat ${school(opp)} ${score}`, art: bowlArt(cfpBowl) });
          else items.push({ kind: 'postseason', year, team: id(t), title: `Playoff ${round.toLowerCase()} win`, note: `beat ${school(opp)} ${score}`, art: 'playoff' });
        }
        const tr = trophyOf(school(t), school(opp));
        if (tr && (tr.since === null || tr.since <= year)) items.push({ kind: 'rivalry', year, team: id(t), title: tr.trophy, note: `beat ${school(opp)} ${score}`, art: tr.art });
      }
    }
    const aw = seasonAwards(d, s);
    if (!aw) continue;
    const h = aw.heisman[0];
    if (h && users.includes(h.team)) items.push({ kind: 'player', year, team: id(h.team), title: HEISMAN.name, note: '', art: HEISMAN.art, player: h.player });
    for (const p of aw.position) {
      if (!p.winner || !users.includes(p.winner.team)) continue;
      items.push({ kind: 'player', year, team: id(p.winner.team), title: p.label, note: '', art: POSITION_AWARDS.find((x) => x.key === p.key)?.art ?? 'poy', player: p.winner.player });
    }
    const mine = userCoachesOf(d, s);
    for (const c of aw.coach) {
      if (c.team < 0 || !(users.includes(c.team) || (c.coach !== null && mine.includes(c.coach)))) continue;
      const r = v.records[c.team];
      items.push({ kind: 'coach', year, team: id(c.team), title: c.label, note: `${recText(r)} at ${school(c.team)}`, art: COACH_AWARDS.find((x) => x.key === c.key)!.art, coach: c.coach });
    }
  }
  // Stints: the runs of seasons each team was the user's.
  const stints: Stint[] = [];
  const teams = [...new Set(perSeason.flatMap((x) => x.users.map((u) => idIn(x.s, u))))];
  for (const t of teams) {
    let cur: Stint | null = null;
    for (const { s, v, users } of perSeason) {
      const slot = slotIn(d, s, t);
      if (slot === null || !users.includes(slot)) { if (cur) { stints.push(cur); cur = null; } continue; }
      cur ??= { team: t, from: s.year, to: s.year, w: 0, l: 0, t: 0, national: 0, conference: 0 };
      cur.to = s.year;
      cur.w += v.records[slot].w; cur.l += v.records[slot].l; cur.t += v.records[slot].t;
    }
    if (cur) stints.push(cur);
  }
  for (const st of stints) {
    const mine = items.filter((i) => i.team === st.team && i.year >= st.from && i.year <= st.to);
    st.national = mine.filter((i) => i.kind === 'national').length;
    st.conference = mine.filter((i) => i.kind === 'conference').length;
  }
  stints.sort((a, b) => a.from - b.from || a.team - b.team);
  items.sort((a, b) => a.year - b.year);
  return { stints, items };
}
