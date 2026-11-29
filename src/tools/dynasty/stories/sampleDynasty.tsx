// Storybook for the Dynasty app (owner, 2026-11-29: "use storybook for the dynasty app … testing all of this with a
// sample dynasty"): the site's sample dynasty (public/data/sample-dynasty.snap, Tulane 2026 after week 4), as the
// season or taken on into the offseason's recruiting, with the app's context around a story. Recruiting: the
// offseason started from the sample, coaches carousel and projected depth chart as the computer would do them,
// four weeks of recruiting simmed; carousel: the offseason's coaching carousel done, and five prospects committed to the user team (picked by their interest in it:
// a story's data, not a real result).

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { readSnapshot, type Snapshot } from '../../../core/dynasty/snapshot';
import { seasonView } from '../../../core/dynasty/derive';
import { setRatingScale } from '../../../core/dynasty/ratings';
import { confirmDepth, finishCoachXp, recruitTemplates, startOffseason } from '../../../core/dynasty/offseason';
import { finishCarousel } from '../../../core/dynasty/carousel';
import { openRecruiting, simRecruiting } from '../../../core/dynasty/recruiting';
import { surpriseOf } from '../../../core/dynasty/scouting';
import type { Dynasty } from '../../../core/dynasty/model';
import { Ctx, type DynCtx } from '../ui';
import '../dynasty.css';

export type Stage = 'season' | 'carousel' | 'leaving' | 'recruiting';

let snap: Promise<Snapshot> | null = null;
const loads: Partial<Record<Stage, Promise<Snapshot>>> = {};

/** The sample's offseason with the coaching carousel done (every opening filled by the computer). */
function carousel(s: Snapshot): Snapshot {
  let x = startOffseason(s.dynasty, { seed: 7, force: true });
  if (x.offseason!.step === 'xp') x = finishCoachXp(x);
  return { ...s, dynasty: x.offseason!.step === 'carousel' ? finishCarousel(x) : x };
}

/** On to Players leaving (the carousel and the projected depth chart done). */
function leaving(s: Snapshot): Snapshot {
  const c = carousel(s);
  return { ...c, dynasty: confirmDepth(c.dynasty) };
}

function recruiting(s: Snapshot): Snapshot {
  let x = startOffseason(s.dynasty, { seed: 7, force: true });
  if (x.offseason!.step === 'xp') x = finishCoachXp(x);
  if (x.offseason!.step === 'carousel') x = finishCarousel(x);
  x = confirmDepth(x);
  x = openRecruiting(x, recruitTemplates(x));
  x = simRecruiting(x, 4);
  const team = x.userTeams[0];
  const rs = x.offseason!.recruiting!;
  const pick = new Set(rs.prospects.filter((p) => p.committed === null).sort((a, b) => (b.interest[team] ?? 0) - (a.interest[team] ?? 0)).slice(0, 5).map((p) => p.id));
  // Scouting (story data): a gem and a bust scouted in full, and a few prospects scouted halfway.
  const open = rs.prospects.filter((p) => p.committed === null && p.id < 0 && !p.fcs && !pick.has(p.id)).sort((a, b) => b.stars - a.stars);
  const gem = open.find((p) => surpriseOf(p).kind === 'gem'), bust = open.find((p) => surpriseOf(p).kind === 'bust');
  const scouted: Record<number, 0 | 1 | 2> = { ...(rs.scouted[team] ?? {}) };
  for (const p of [gem, bust]) if (p) scouted[p.id] = 2;
  for (const p of open.slice(0, 4)) scouted[p.id] = 1;
  const d: Dynasty = {
    ...x,
    offseason: { ...x.offseason!, recruiting: { ...rs, scouted: { ...rs.scouted, [team]: scouted }, prospects: rs.prospects.map((p) => (pick.has(p.id) ? { ...p, committed: team, offers: [...p.offers, team] } : p)) } },
  };
  return { ...s, dynasty: d };
}

export function loadSample(stage: Stage): Promise<Snapshot> {
  snap ??= fetch('/data/sample-dynasty.snap').then(async (r) => readSnapshot(new Uint8Array(await r.arrayBuffer())));
  return (loads[stage] ??= snap.then((s) => (stage === 'recruiting' ? recruiting(s) : stage === 'carousel' ? carousel(s) : stage === 'leaving' ? leaving(s) : s)));
}

/** The app's root and context around a story, on the sample dynasty. */
export function DynastyStory({ stage, dark, children }: { stage: Stage; dark: boolean; children: (d: Dynasty) => ReactNode }) {
  const [s, setS] = useState<Snapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { loadSample(stage).then(setS, (e) => setErr(String(e))); }, [stage]);
  const d = s?.dynasty ?? null;
  if (d) setRatingScale(d.ratingsV === 8);
  const ctx: DynCtx | null = useMemo(() => (s && d ? {
    d, v: seasonView(d, d.seasons[d.seasons.length - 1]), art: s.art, dark, focus: s.team,
    go: () => {}, commit: async () => {}, downloadRom: () => {},
  } : null), [s, d, dark]);
  return (
    <div className="dy" data-brand="dynasty" data-theme={dark ? 'dark' : 'light'} style={{ padding: 16 }}>
      {err ? <p>{err}</p> : ctx ? <Ctx.Provider value={ctx}>{children(ctx.d)}</Ctx.Provider> : <p>Loading the sample dynasty{stage === 'recruiting' ? ' and running its offseason to recruiting' : ''}…</p>}
    </div>
  );
}
