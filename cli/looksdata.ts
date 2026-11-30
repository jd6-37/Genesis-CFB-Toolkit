// Builds public/data/looks-2026.json, the real 2026 players' looks for the Dynasty app's portraits (H-067), from the
// Rosters lane's appearance_2026_all.csv (the owner's Mac folder rosters-2026/appearance/; columns in its README).
//
//   npx tsx cli/looksdata.ts appearance_2026_all.csv [OUT]
//
// Rows with blank looks (no photo) are left out. Hair colors are HAIR_COLOR_LABELS indexes, with Red (5) for rows
// noted reddish / red hair / auburn (user, 2026-11-30); "chin-only goatee" is the app's chin goatee.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseCsv } from '../src/core/rosterSheet';
import { HAIR_STYLES } from '../src/core/dynasty/portrait';
import { normName, type LookRow, type LooksData } from '../src/core/dynasty/realLooks';

const file = process.argv[2];
const out = process.argv[3] ?? 'public/data/looks-2026.json';
if (!file) { console.error('usage: tsx cli/looksdata.ts appearance_2026_all.csv [OUT]'); process.exit(1); }

const text = readFileSync(file, 'utf8');
const s = parseCsv(text);
const col = (h: string) => { const i = s.headers.indexOf(h); if (i < 0) throw new Error(`no column ${h}`); return i; };
const C = Object.fromEntries(['team', 'name', 'rom_slot', 'skin_1_16', 'hair_color', 'hair_style', 'facial_hair', 'head_cover', 'note'].map((h) => [h, col(h)]));
const COLORS: Record<string, number> = { 'Dark brown': 0, Brown: 1, 'Light brown': 2, Blond: 3, Black: 4 };
const BEARDS: Record<string, string> = { none: 'none', stubble: 'stubble', goatee: 'goatee', beard: 'beard', 'chin-only goatee': 'chin' };
const HEAD: Record<string, string> = { none: 'none', cap: 'cap', headband: 'headband' };

const data: LooksData = { source: createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 8), teams: {} };
let kept = 0, blank = 0, red = 0;
for (const r of s.rows) {
  const v = (k: string) => (r[C[k]] ?? '').trim();
  if (!v('skin_1_16')) { blank++; continue; }
  const skin = Number(v('skin_1_16'));
  if (!(skin >= 1 && skin <= 16)) throw new Error(`skin ${v('skin_1_16')}: ${v('team')} ${v('name')}`);
  let color = COLORS[v('hair_color')];
  if (color === undefined) throw new Error(`hair color ${v('hair_color')}: ${v('team')} ${v('name')}`);
  if (/\b(red|reddish|auburn|ginger)\b/i.test(v('note')) && color === 2) { color = 5; red++; }
  const style = v('hair_style');
  if (!(HAIR_STYLES as readonly string[]).includes(style)) throw new Error(`hair style ${style}: ${v('team')} ${v('name')}`);
  const beard = BEARDS[v('facial_hair')], head = HEAD[v('head_cover')];
  if (!beard || !head) throw new Error(`facial hair / head cover ${v('facial_hair')} / ${v('head_cover')}: ${v('team')} ${v('name')}`);
  const slots = v('rom_slot') ? v('rom_slot').split(';').map(Number) : [];
  const row: LookRow = [slots, normName(v('name')), skin - 1, color, style, beard, head];
  (data.teams[v('team')] ??= []).push(row);
  kept++;
}
writeFileSync(out, JSON.stringify(data));
console.log(`${kept} looks (${red} red hair), ${blank} blank rows left out, ${Object.keys(data.teams).length} teams, source ${data.source} → ${out}`);
