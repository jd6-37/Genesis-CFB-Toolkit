// Builds public/data/coach-looks-2026.json, the real 2026 coaches' looks for the Dynasty app's coach portraits
// (H-069), from the Rosters lane's coaches/appearance/looks_2026.csv on the owner's Mac.
//
//   npx tsx cli/coachlooksdata.ts looks_2026.csv [OUT]
//
// Hair colors are COACH_HAIR_COLOR_LABELS indexes; a blank hair color (-1), hair style, facial hair or headwear is kept blank (the app's seeded
// choice; user, 2026-11-30).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseCsv } from '../src/core/rosterSheet';
import { COACH_GLASSES, COACH_HAIR, COACH_HAIR_COLOR_LABELS, COACH_HATS } from '../src/core/dynasty/coachLook';
import { BEARD_STYLES } from '../src/core/dynasty/portrait';
import type { CoachLookRow, CoachLooksData } from '../src/core/dynasty/realLooks';

const file = process.argv[2];
const out = process.argv[3] ?? 'public/data/coach-looks-2026.json';
if (!file) { console.error('usage: tsx cli/coachlooksdata.ts looks_2026.csv [OUT]'); process.exit(1); }

const s = parseCsv(readFileSync(file, 'utf8'));
const data: CoachLooksData = { source: createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 8), coaches: {} };
const is = (list: readonly string[], v: string, what: string, key: string) => { if (!list.includes(v)) throw new Error(`${what} "${v}": ${key}`); return v; };
let hats = 0, beards = 0;
for (const r of s.rows) {
  const o = Object.fromEntries(s.headers.map((h, i) => [h, (r[i] ?? '').trim()]));
  if (!o.key) continue;
  const skin = Number(o.skin_1_16);
  if (!(skin >= 1 && skin <= 16)) throw new Error(`skin "${o.skin_1_16}": ${o.key}`);
  // Hair hidden under a cap in every photo: blank color and style (-1 / ''), the app's seeded ones.
  const color = o.hair_color ? (COACH_HAIR_COLOR_LABELS as readonly string[]).indexOf(o.hair_color) : -1;
  if (o.hair_color && color < 0) throw new Error(`hair color "${o.hair_color}": ${o.key}`);
  const row: CoachLookRow = [
    skin - 1, color, o.hair_style ? is(COACH_HAIR, o.hair_style, 'hair style', o.key) : '',
    o.facial_hair ? is(BEARD_STYLES, o.facial_hair, 'facial hair', o.key) : '',
    is(COACH_GLASSES, o.glasses || 'none', 'glasses', o.key),
    o.headwear ? is(COACH_HATS, o.headwear, 'headwear', o.key) : '',
  ];
  if (row[5]) hats++;
  if (row[3]) beards++;
  data.coaches[o.key] = row;
}
writeFileSync(out, JSON.stringify(data));
console.log(`${Object.keys(data.coaches).length} coaches (${hats} with headwear, ${beards} with facial hair), source ${data.source} → ${out}`);
