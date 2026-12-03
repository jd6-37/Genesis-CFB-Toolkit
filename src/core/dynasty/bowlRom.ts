// The 1994 ROM's bowl tables (claude.ai project handoff H-073; 1994 v2.2.0-rc.17 on): reading them, and writing a
// season's own bowls (bowlSetup.ts) into its season ROM.
//
// The manifest entry BWL1 points at one block. Its header gives the addresses of:
//   SPEC   15 rows of 10 bytes: game, flags, kind, 0, word, kind, 0, word. Row 0 chooses before the top bowls, the
//          rest after, top to bottom. Slot 1 chooses first and is home unless flags bit 0 (home and visitor exchanged).
//          Kinds: 0 champion of conference `word`; 1 best-ranked team left of the conferences in mask `word`;
//          2 best of the ALLI list; 3 the title game's loser of conference `word`.
//   TOP    12 bytes: the three host conferences (games 1-3), the pool's two champions, the runner-up's conference,
//          the pool's mask (word), and a flags byte for each of games 1-4 (bit 0 as above).
//   names  19 records of 18 bytes in game order: the word 0x0012, then 16 characters, space padded.
//   ROWN   19 records of 16 bytes in game order: the Week Schedule's two lines of 8 characters, space padded.
//   ALLI   16 bytes: up to 15 team numbers, FF-terminated, the rest FF.
// The header and the 144 bytes before the names (the engine's own round names) are never written.

import { entryOf, readManifest } from '../manifest';
import { BOWL_LIST_MAX, BOWL_NAME_LEN, BOWL_ROM_NAMES, bowlsOf, bowlsChanged, defaultBowls, TOP_BOWLS } from './bowlSetup';
import type { BowlRow, BowlSetup, BowlSide, Dynasty, DSeason } from './model';

const u16 = (d: Uint8Array, a: number) => (d[a] << 8) | d[a + 1];
const u32 = (d: Uint8Array, a: number) => ((d[a] << 24) | (d[a + 1] << 16) | (d[a + 2] << 8) | d[a + 3]) >>> 0;
const NB = BOWL_ROM_NAMES.length, ROWS = NB - TOP_BOWLS.length;
const ROW_LEN = 10, NAME_REC = 18, LABEL_REC = 16, LINE = 8, LIST_LEN = 16;
const KIND = { champ: 0, next: 1, list: 2, loser: 3 } as const;

export interface BowlBlock { at: number; size: number; spec: number; top: number; names: number; rown: number; alli: number }

/** The ROM's bowl block, or null (a ROM without the tables: 2026, and 1994 before v2.2.0-rc.17). */
export function bowlBlock(rom: Uint8Array): BowlBlock | null {
  const e = entryOf(readManifest(rom), 'BWL1');
  if (!e || e.version !== 1 || !e.address) return null;
  const at = e.address;
  if (String.fromCharCode(...rom.subarray(at, at + 4)) !== 'BWL1' || u16(rom, at + 4) !== 1 || u16(rom, at + 6) !== NB || u16(rom, at + 8) !== ROWS) return null;
  const b: BowlBlock = { at, size: e.size, spec: u32(rom, at + 0x0c), top: u32(rom, at + 0x10), names: u32(rom, at + 0x14), rown: u32(rom, at + 0x18), alli: u32(rom, at + 0x1c) };
  const inside = (a: number, n: number) => a >= at + 0x20 && a + n <= at + e.size;
  return inside(b.spec, ROWS * ROW_LEN) && inside(b.top, 12) && inside(b.names, NB * NAME_REC) && inside(b.rown, NB * LABEL_REC) && inside(b.alli, LIST_LEN) ? b : null;
}

const confsOf = (mask: number) => Array.from({ length: 11 }, (_, c) => c).filter((c) => mask & (1 << c));
const maskOf = (confs: number[]) => confs.reduce((m, c) => m | (1 << c), 0);
const text = (rom: Uint8Array, a: number, n: number) => String.fromCharCode(...rom.subarray(a, a + n)).replace(/\s+$/, '');
const put = (rom: Uint8Array, a: number, s: string, n: number) => { for (let i = 0; i < n; i++) rom[a + i] = i < s.length ? s.charCodeAt(i) & 0x7f : 0x20; };

/** The bowls a ROM plays, as a setup (no `rotate`: that is the app's own), or null without the tables. */
export function readBowls(rom: Uint8Array): BowlSetup | null {
  const b = bowlBlock(rom);
  if (!b) return null;
  const side = (a: number): BowlSide => {
    const kind = rom[a], word = u16(rom, a + 2);
    return kind === KIND.champ ? { kind: 'champ', conf: word } : kind === KIND.loser ? { kind: 'loser', conf: word } : kind === KIND.list ? { kind: 'list' } : { kind: 'next', confs: confsOf(word) };
  };
  const rows: BowlRow[] = Array.from({ length: ROWS }, (_, k) => {
    const a = b.spec + k * ROW_LEN;
    return { bowl: rom[a], first: side(a + 2), second: side(a + 6), ...(rom[a + 1] & 1 ? { swap: true } : {}) };
  });
  const list: number[] = [];
  for (let i = 0; i < LIST_LEN - 1 && rom[b.alli + i] !== 0xff; i++) list.push(rom[b.alli + i]);
  const t = b.top;
  return {
    names: Array.from({ length: NB }, (_, k) => text(rom, b.names + k * NAME_REC + 2, BOWL_NAME_LEN)),
    rows,
    top: { hosts: [rom[t], rom[t + 1], rom[t + 2]], champs: [rom[t + 3], rom[t + 4]], runnerUp: rom[t + 5], confs: confsOf(u16(rom, t + 6)), ...(rom[t + 8] & 1 ? { swap: true } : {}) },
    list,
  };
}

/**
 * The Week Schedule's two lines for a bowl's name, 8 characters each: "Outback Bowl" → Outback / Bowl. Words fill the
 * first line, the rest go on the second; a word longer than a line is cut to 7 letters and a period.
 */
export function rowLabel(name: string): [string, string] {
  const words = name.trim().split(/\s+/).filter(Boolean).map((w) => (w.length > LINE ? `${w.slice(0, LINE - 1)}.` : w));
  const lines: string[] = ['', ''];
  let k = 0;
  for (const w of words) {
    const join = lines[k] ? `${lines[k]} ${w}` : w;
    if (join.length <= LINE) lines[k] = join;
    else if (k === 0) { k = 1; lines[1] = w; }
    else break;
  }
  return [lines[0], lines[1]];
}

/** Writes a setup into the ROM's bowl tables. A name the ROM already has keeps its own Week Schedule label. */
export function writeBowls(rom: Uint8Array, s: BowlSetup): void {
  const b = bowlBlock(rom);
  if (!b) throw new Error("This ROM has no bowl tables to write (the 1994 Season Edition's v2.2.0-rc.17 or later has them).");
  if (s.names.length !== NB || s.rows.length !== ROWS || s.list.length > BOWL_LIST_MAX) throw new Error('The bowls are not valid.');
  const side = (a: number, x: BowlSide) => {
    const word = x.kind === 'champ' || x.kind === 'loser' ? x.conf : x.kind === 'next' ? maskOf(x.confs) : 0;
    rom[a] = KIND[x.kind]; rom[a + 1] = 0; rom[a + 2] = word >> 8; rom[a + 3] = word & 0xff;
  };
  s.rows.forEach((r, k) => {
    const a = b.spec + k * ROW_LEN;
    rom[a] = r.bowl; rom[a + 1] = r.swap ? 1 : 0;
    side(a + 2, r.first); side(a + 6, r.second);
  });
  const t = b.top, mask = maskOf(s.top.confs);
  rom.set([...s.top.hosts, ...s.top.champs, s.top.runnerUp, mask >> 8, mask & 0xff, ...TOP_BOWLS.map(() => (s.top.swap ? 1 : 0))], t);
  for (let k = 0; k < NB; k++) {
    const name = s.names[k].trim();
    if (name === text(rom, b.names + k * NAME_REC + 2, BOWL_NAME_LEN)) continue;
    put(rom, b.names + k * NAME_REC + 2, name, BOWL_NAME_LEN);
    const [l1, l2] = rowLabel(name);
    put(rom, b.rown + k * LABEL_REC, l1, LINE); put(rom, b.rown + k * LABEL_REC + LINE, l2, LINE);
  }
  for (let i = 0; i < LIST_LEN; i++) rom[b.alli + i] = i < s.list.length ? s.list[i] : 0xff;
}

/**
 * A season's bowls into its season ROM (seasonRom): nothing when the season plays the ROM's own bowls; a season with
 * its own needs a ROM that has the tables.
 */
export function writeSeasonBowls(rom: Uint8Array, d: Dynasty, s: DSeason): void {
  if (!s.bowls) return;
  const want = bowlsOf(d, s);
  const has = readBowls(rom);
  if (!has) {
    if (!bowlsChanged(want, defaultBowls(d), false)) return;
    throw new Error(`The ${s.year} season has its own bowls, and this ROM can't carry them: use the 1994 Season Edition's v2.2.0-rc.17 or later.`);
  }
  if (bowlsChanged(want, has, false)) writeBowls(rom, want);
}
