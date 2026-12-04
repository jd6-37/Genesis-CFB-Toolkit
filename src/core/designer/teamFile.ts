// Team Designer (H-080): the team file people can trade. JSON with the art as palette-index rows (one hex digit a
// pixel), so it holds only the user's own art and settings, never ROM data. `app`, `tool` and `version` from the start
// (CLAUDE.md: new file formats).
import type { Art } from './art';
import type { CustomTeam } from './team';

export interface TeamFile {
  app: 'genesis-cfb-toolkit';
  tool: 'team-designer';
  version: 1;
  team: Omit<CustomTeam, 'logo' | 'wordmark' | 'helmet'> & { logo: ArtJson; wordmark: ArtJson; helmet: ArtJson };
}
interface ArtJson { ox: number; oy: number; rows: string[] }

const artOut = (a: Art): ArtJson => ({
  ox: a.ox, oy: a.oy,
  rows: Array.from({ length: a.h }, (_, y) => Array.from(a.px.subarray(y * a.w, (y + 1) * a.w), (v) => v.toString(16)).join('')),
});
function artIn(j: ArtJson): Art {
  const h = j.rows.length, w = h ? j.rows[0].length : 0;
  if (!h || !w || j.rows.some((r) => r.length !== w || !/^[0-9a-f]*$/.test(r))) throw new Error('The team file has damaged art.');
  const px = new Uint8Array(w * h);
  j.rows.forEach((r, y) => [...r].forEach((c, x) => (px[y * w + x] = parseInt(c, 16))));
  return { w, h, px, ox: j.ox | 0, oy: j.oy | 0 };
}

export function teamFile(t: CustomTeam): TeamFile {
  return { app: 'genesis-cfb-toolkit', tool: 'team-designer', version: 1, team: { ...t, logo: artOut(t.logo), wordmark: artOut(t.wordmark), helmet: artOut(t.helmet) } };
}

export function readTeamFile(text: string): CustomTeam {
  let j: TeamFile;
  try { j = JSON.parse(text); } catch { throw new Error("That isn't a team file."); }
  if (j?.app !== 'genesis-cfb-toolkit' || j.tool !== 'team-designer') throw new Error("That isn't a Team Designer file.");
  if (j.version !== 1) throw new Error('That team file is from a newer version of the Toolkit.');
  const t = j.team;
  const words = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every((v) => Number.isInteger(v) && v >= 0 && v <= 0xeee);
  if (!words(t.palette, 16) || !words(t.home, 16) || !words(t.away, 16)) throw new Error('The team file has damaged colors.');
  return { ...t, logo: artIn(t.logo), wordmark: artIn(t.wordmark), helmet: artIn(t.helmet) };
}
