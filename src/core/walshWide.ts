// Walsh Report text of the 138-team 2026 Season Edition. Unlike the 36-team game (one CR-separated block
// found by counting CRs, src/core/walsh.ts), it has a table of paragraph addresses at WIDE.walshTable:
// 6 intro lines, then offense = 6 + 2*team and defense = 7 + 2*team, each paragraph ending in CR. The
// printer (0x078FBE → 0x2100DC / 0x210108) takes a paragraph's address from the table, so paragraphs
// can be anywhere; the build packs them from WIDE.walsh, and the team blocks start at WIDE.blocks.
//
// The text sits in one or more areas. The first starts at WIDE.walsh and may grow into the 0xFF bytes after
// it up to WIDE.blocks. A build may keep some teams' paragraphs in further areas above the blocks (1994
// v2.2.0-rc.21: the 71 added teams' at 0x33A000 on and 0x3CA000 on; claude.ai project handoff H-077): such
// an area is the paragraphs that follow each other there, and may grow into the 0xFF bytes after them up to
// the next 0x1000.
//
// A write packs each area's paragraphs again from the area's start, in paragraph order. A paragraph that no
// longer fits in its area moves to one with room. Bytes the text no longer uses go back to 0xFF. On a ROM
// with one area this is one packed run from WIDE.walsh.

import { rl, wl } from './bytes';
import { teamsOf, WIDE } from './wide';

/** Number of paragraphs: 6 intro lines and two per team. */
export const wideParaCount = (d: Uint8Array) => 6 + 2 * teamsOf(d);

/** One area of text: [start, end) is what the text may use, `used` one past the last CR in it now. */
interface Area {
  start: number;
  used: number;
  end: number;
}

/** The address one past a paragraph's CR. */
function paraEnd(d: Uint8Array, a: number): number {
  while (d[a] !== 0x0d) a++;
  return a + 1;
}

/** The areas of the text, the one at WIDE.walsh first, then by address. */
function areas(d: Uint8Array): Area[] {
  const spans: [number, number][] = [];
  for (let i = 0; i < wideParaCount(d); i++) {
    const a = rl(d, WIDE.walshTable + 4 * i);
    spans.push([a, paraEnd(d, a)]);
  }
  const first: Area = { start: WIDE.walsh, used: WIDE.walsh, end: WIDE.walsh };
  const more: Area[] = [];
  for (const [a, e] of spans.sort((x, y) => x[0] - y[0])) {
    if (a >= WIDE.walsh && a < WIDE.blocks) first.used = Math.max(first.used, e);
    else {
      const last = more[more.length - 1];
      if (last && a <= last.used) last.used = Math.max(last.used, e);
      else more.push({ start: a, used: e, end: e });
    }
  }
  const grow = (x: Area, cap: number) => {
    let a = x.used;
    while (a < cap && d[a] === 0xff) a++;
    x.end = a;
  };
  grow(first, WIDE.blocks);
  more.forEach((x, k) => grow(x, Math.min(d.length, (x.used + 0xfff) & ~0xfff, more[k + 1]?.start ?? d.length)));
  return [first, ...more];
}

/** The end of the space the first area's text may use: its own bytes and the 0xFF bytes after them, up to the blocks. */
export function wideWalshLimit(d: Uint8Array): number {
  return areas(d)[0].end;
}

export function readWideWalsh(d: Uint8Array): string[] {
  const out: string[] = [];
  for (let i = 0; i < wideParaCount(d); i++) {
    let a = rl(d, WIDE.walshTable + 4 * i);
    let s = '';
    while (d[a] !== 0x0d) s += String.fromCharCode(d[a++]);
    out.push(s);
  }
  return out;
}

/** Writes every paragraph (raw text, no CRs) into the text's areas and points the table at them. */
export function writeWideWalsh(d: Uint8Array, paras: string[]): void {
  const n = wideParaCount(d);
  if (paras.length !== n) throw new Error(`expected ${n} Walsh paragraphs, got ${paras.length}`);
  if (paras.some((p) => p.includes('\r'))) throw new Error('a Walsh paragraph has a line break');
  const ar = areas(d);
  const size = paras.reduce((s, p) => s + p.length + 1, 0);
  const room = ar.reduce((s, x) => s + x.end - x.start, 0);
  if (size > room) throw new Error(`The Walsh Reports need ${size} bytes; this ROM has room for ${room}.`);
  // Each paragraph's area now; then the ones that fit there in order, and the rest wherever there is room.
  const home = paras.map((_, i) => {
    const a = rl(d, WIDE.walshTable + 4 * i);
    const k = ar.findIndex((x) => a >= x.start && a < x.end);
    return k < 0 ? 0 : k;
  });
  const at = ar.map((x) => x.start);
  const where: number[] = new Array(n).fill(-1);
  const left: number[] = [];
  paras.forEach((p, i) => {
    const k = home[i];
    if (at[k] + p.length + 1 <= ar[k].end) {
      where[i] = at[k];
      at[k] += p.length + 1;
    } else left.push(i);
  });
  for (const i of left) {
    const k = ar.findIndex((x, j) => at[j] + paras[i].length + 1 <= x.end);
    if (k < 0) throw new Error(`The Walsh Reports need ${size} bytes; this ROM's room for them (${room}) is in ${ar.length} parts and they don't fit.`);
    where[i] = at[k];
    at[k] += paras[i].length + 1;
  }
  paras.forEach((p, i) => {
    let a = where[i];
    wl(d, WIDE.walshTable + 4 * i, a);
    for (let k = 0; k < p.length; k++) d[a++] = p.charCodeAt(k) & 0xff;
    d[a] = 0x0d;
  });
  ar.forEach((x, k) => {
    if (at[k] < x.used) d.fill(0xff, at[k], x.used);
  });
}

/** The bytes a Walsh edit can change, as [start, end) ranges. */
export const wideWalshRanges = (d: Uint8Array): [number, number][] => [
  [WIDE.walshTable, WIDE.walshTable + 4 * wideParaCount(d)],
  [WIDE.walsh, WIDE.blocks],
  ...areas(d).slice(1).map((x): [number, number] => [x.start, x.end]),
];
