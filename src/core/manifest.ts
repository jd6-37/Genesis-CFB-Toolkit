// The Elevated ROM manifest "ELV1" and the save's build stamp "ELVB" (H-033, ROM lane; spec in the claude.ai project
// notes: bw95-manifest-spec.md). 2026 test63 / 1994 test64 on. A ROM without a manifest is generation 0 with no build
// info; so is a save without ELVB. Readers ignore fields and entries they don't know.

/** Where the manifest's header is (fixed for good). */
export const MANIFEST_AT = 0x2dff00;

export interface ManifestEntry {
  /** Four-letter tag, e.g. "SAVE", "FINE". */
  tag: string;
  version: number;
  flags: number;
  /** 0 when the entry only gives a version. */
  address: number;
  size: number;
}

export interface Manifest {
  manifestVersion: number;
  /** 2026 or 1994. */
  editionYear: number;
  seasonTeams: number;
  /** Raised only at an edition break; 0 before the compatibility promise starts. */
  generation: number;
  /** vs the previous mainline: 1 mid-season safe, 2 between seasons, 3 edition / save layout break (a label). */
  releaseClass: number;
  /** major, minor, patch, test (display only). */
  buildNumber: [number, number, number, number];
  /** The oldest build serial a season can have been started on and still be continued on this build. */
  midSeasonFrom: number;
  /** e.g. "v2.0.1-test63". */
  name: string;
  /** +1 on every mainline build of an edition; all comparisons use it. */
  serial: number;
  /** 0 normal, 1 dynasty-test-data. */
  variant: number;
  setupTeams: number;
  entries: ManifestEntry[];
}

const u16 = (d: Uint8Array, a: number) => (d[a] << 8) | d[a + 1];
const u32 = (d: Uint8Array, a: number) => ((d[a] << 24) >>> 0) + (d[a + 1] << 16) + (d[a + 2] << 8) + d[a + 3];
const ascii = (d: Uint8Array, a: number, n: number) => String.fromCharCode(...d.subarray(a, a + n)).replace(/\0+$/, '');

/** The ROM's manifest, or null (no manifest: generation 0). */
export function readManifest(rom: Uint8Array): Manifest | null {
  const h = MANIFEST_AT;
  if (rom.length < h + 0x38 || ascii(rom, h, 4) !== 'ELV1') return null;
  const headerLen = u16(rom, h + 6);
  const count = headerLen >= 0x38 ? u16(rom, h + 0x30) : 0;
  const size = headerLen >= 0x38 ? u16(rom, h + 0x32) : 16;
  const table = headerLen >= 0x38 ? u32(rom, h + 0x34) : 0;
  const entries: ManifestEntry[] = [];
  if (size >= 16 && table && table + count * size <= rom.length) {
    for (let i = 0; i < count; i++) {
      const a = table + i * size;
      entries.push({ tag: ascii(rom, a, 4).trimEnd(), version: u16(rom, a + 4), flags: u16(rom, a + 6), address: u32(rom, a + 8), size: u32(rom, a + 12) });
    }
  }
  return {
    manifestVersion: u16(rom, h + 4),
    editionYear: u16(rom, h + 8),
    seasonTeams: u16(rom, h + 0x0a),
    generation: u16(rom, h + 0x0c),
    releaseClass: u16(rom, h + 0x0e),
    buildNumber: [rom[h + 0x10], rom[h + 0x11], rom[h + 0x12], rom[h + 0x13]],
    midSeasonFrom: u32(rom, h + 0x14),
    name: ascii(rom, h + 0x18, 16),
    serial: u32(rom, h + 0x28),
    variant: u16(rom, h + 0x2c),
    setupTeams: u16(rom, h + 0x2e),
    entries,
  };
}

/** An entry by tag, or null. */
export const entryOf = (m: Manifest | null, tag: string) => m?.entries.find((e) => e.tag === tag) ?? null;

/** The generation a ROM belongs to (0 without a manifest). */
export const generationOf = (rom: Uint8Array) => readManifest(rom)?.generation ?? 0;

/**
 * Entry versions this app knows, by generation (flags bit 0 = it must know the version to write a season ROM).
 * Generation 0 = 2026 test63 / 1994 test64 on (the promise hasn't started; the app writes what it writes today).
 */
export const KNOWN_ENTRIES: Record<number, Record<string, number[]>> = {
  0: {
    SAVE: [2], DHOK: [1], DHDR: [1], DYNA: [1], ROST: [1], ROSD: [1], OVRF: [1], SIMW: [1], SIMS: [1], SST1: [1],
    CTG1: [1], CONF: [1], KIT1: [1], JRSY: [1], NAM1: [1, 2], FINE: [1], IMPK: [2], SCHD: [1], POLL: [1], POST: [1], WLSH: [1],
    OVRT: [1], DEF4: [1], TEAM: [1], ART: [1], NUMB: [1],
    BWL1: [1], FCS1: [1],
  },
};
/**
 * Entries only some builds have: BWL1, the 1994 bowl tables (claude.ai project handoff H-073; 1994 v2.2.0-rc.17 on,
 * never in the 2026 edition), and FCS1, the hidden FCS / I-AA opponents of the Real schedule (H-075; rc.20 on).
 * A ROM without one is fine.
 */
export const OPTIONAL_ENTRIES = ['BWL1', 'FCS1'];

/** Entries the ROM marks as required whose version (or generation) this app doesn't know; empty = fine. */
export function unknownRequired(m: Manifest | null): ManifestEntry[] {
  if (!m) return [];
  const known = KNOWN_ENTRIES[m.generation];
  return m.entries.filter((e) => e.flags & 1 && !(known?.[e.tag] ?? []).includes(e.version));
}

/** The message when a ROM is newer than this app (null when the app knows it). */
export function newerRomMessage(m: Manifest | null): string | null {
  if (!m) return null;
  if (!KNOWN_ENTRIES[m.generation]) return `This ROM (${m.name}) is from a newer edition than this version of the Dynasty app knows. Reload the page to get the latest app.`;
  const u = unknownRequired(m);
  return u.length ? `This ROM (${m.name}) is newer than this version of the Dynasty app (${u.map((e) => `${e.tag} ${e.version}`).join(', ')}). Reload the page to get the latest app.` : null;
}

/** The save's build stamp (season block +0x1340). */
export interface Elvb {
  startSerial: number;
  startBuild: [number, number, number, number];
  generation: number;
  manifestVersion: number;
  lastSerial: number;
  lastBuild: [number, number, number, number];
  saveLayout: number;
  editionYear: number;
  variant: number;
}

/** ELVB from its 32 bytes, or null (a ROM without a manifest wrote none). */
export function readElvb(b: Uint8Array | null): Elvb | null {
  if (!b || b.length < 0x20 || ascii(b, 0, 4) !== 'ELVB') return null;
  const n = (a: number): [number, number, number, number] => [b[a], b[a + 1], b[a + 2], b[a + 3]];
  return {
    startSerial: u32(b, 4), startBuild: n(8), generation: u16(b, 0x0c), manifestVersion: u16(b, 0x0e),
    lastSerial: u32(b, 0x10), lastBuild: n(0x14), saveLayout: u16(b, 0x18), editionYear: u16(b, 0x1a), variant: u16(b, 0x1c),
  };
}

/** A build number as text, e.g. "2.0.1 test 63". */
export const buildText = (n: readonly number[]) => `${n[0]}.${n[1]}.${n[2]}${n[3] ? ` test ${n[3]}` : ''}`;

/**
 * Releases the app knows, per edition: serial → mid-season-from. Used for the mid-season check when the user didn't
 * give the app the ROM the save was last written by. Add each mainline's line when it's delivered.
 */
export const KNOWN_BUILDS: Record<number, Record<number, { name: string; midSeasonFrom: number }>> = {
  2026: { 63: { name: 'v2.0.1-test63', midSeasonFrom: 63 }, 64: { name: 'v2.0.1-test64', midSeasonFrom: 64 }, 65: { name: 'v2.0.1-test65', midSeasonFrom: 65 }, 66: { name: 'v2.0.1-test66', midSeasonFrom: 66 }, 67: { name: 'v2.0.1-test67', midSeasonFrom: 67 }, 68: { name: 'v2.0.1-test68', midSeasonFrom: 68 }, 69: { name: 'v2.0.1-test69', midSeasonFrom: 69 }, 70: { name: 'v2.0.1-test70', midSeasonFrom: 70 }, 71: { name: 'v2.0.1-test71', midSeasonFrom: 71 }, 72: { name: 'v2.0.1-test72', midSeasonFrom: 72 }, 73: { name: 'v2.1.0', midSeasonFrom: 72 }, 74: { name: 'v2.1.1-test1', midSeasonFrom: 72 }, 75: { name: 'v2.1.1-test2', midSeasonFrom: 72 }, 76: { name: 'v2.1.1-test3', midSeasonFrom: 72 }, 77: { name: 'v2.1.1-test4', midSeasonFrom: 72 }, 79: { name: 'v2.1.1-test5', midSeasonFrom: 72 }, 81: { name: 'v2.1.1-test6', midSeasonFrom: 72 }, 83: { name: 'v2.1.1-test7', midSeasonFrom: 72 }, 85: { name: 'v2.1.1-test8', midSeasonFrom: 72 }, 87: { name: 'v2.1.1-test9', midSeasonFrom: 72 }, 89: { name: 'v2.1.1-test10', midSeasonFrom: 72 }, 91: { name: 'v2.1.1-test11', midSeasonFrom: 72 }, 93: { name: 'v2.1.1-test12', midSeasonFrom: 72 }, 95: { name: 'v2.1.1-test13', midSeasonFrom: 72 }, 97: { name: 'v2.1.1-test14', midSeasonFrom: 72 }, 99: { name: 'v2.1.1-test15', midSeasonFrom: 72 }, 101: { name: 'v2.1.1-test16', midSeasonFrom: 72 }, 103: { name: 'v2.1.1-test17', midSeasonFrom: 72 }, 105: { name: 'v2.1.1-test18', midSeasonFrom: 72 }, 107: { name: 'v2.1.1-test19', midSeasonFrom: 72 }, 109: { name: 'v2.1.1-test20', midSeasonFrom: 72 }, 111: { name: 'v2.1.1-test21', midSeasonFrom: 72 }, 113: { name: 'v2.1.1-test22', midSeasonFrom: 72 }, 115: { name: 'v2.1.1-test23', midSeasonFrom: 72 }, 117: { name: 'v2.1.1-test24', midSeasonFrom: 72 }, 119: { name: 'v2.2.0-rc.1', midSeasonFrom: 72 }, 121: { name: 'v2.2.0-rc.2', midSeasonFrom: 72 }, 123: { name: 'v2.2.0-rc.3', midSeasonFrom: 72 }, 125: { name: 'v2.2.0-rc.4', midSeasonFrom: 72 }, 127: { name: 'v2.2.0-rc.5', midSeasonFrom: 72 }, 129: { name: 'v2.2.0-rc.6', midSeasonFrom: 72 }, 131: { name: 'v2.2.0-rc.7', midSeasonFrom: 72 }, 133: { name: 'v2.2.0-rc.8', midSeasonFrom: 72 }, 135: { name: 'v2.2.0-rc.9', midSeasonFrom: 72 }, 137: { name: 'v2.2.0-rc.10', midSeasonFrom: 72 }, 139: { name: 'v2.2.0-rc.11', midSeasonFrom: 72 }, 141: { name: 'v2.2.0-rc.12', midSeasonFrom: 72 }, 143: { name: 'v2.2.0-rc.13', midSeasonFrom: 72 }, 145: { name: 'v2.2.0-rc.14', midSeasonFrom: 72 }, 149: { name: 'v2.2.0-rc.16', midSeasonFrom: 72 }, 157: { name: 'v2.2.0-rc.23', midSeasonFrom: 72 }, 159: { name: 'v2.2.0-rc.24', midSeasonFrom: 72 }, 161: { name: 'v2.2.0-rc.25', midSeasonFrom: 72 }, 163: { name: 'v2.2.0-rc.26', midSeasonFrom: 72 }, 165: { name: 'v2.2.0-rc.27', midSeasonFrom: 72 }, 167: { name: 'v2.2.0-rc.28', midSeasonFrom: 72 }, 169: { name: 'v2.2.0-rc.29', midSeasonFrom: 72 }, 171: { name: 'v2.2.0-rc.30', midSeasonFrom: 72 }, 173: { name: 'v2.2.0-rc.31', midSeasonFrom: 72 }, 175: { name: 'v2.2.0-rc.32', midSeasonFrom: 72 }, 177: { name: 'v2.2.0-rc.33', midSeasonFrom: 72 }, 179: { name: 'v2.2.0-rc.34', midSeasonFrom: 72 }, 181: { name: 'v2.2.0-rc.35', midSeasonFrom: 72 } },
  1994: { 64: { name: 'v2.0.1-test64', midSeasonFrom: 64 }, 65: { name: 'v2.0.1-test65', midSeasonFrom: 65 }, 66: { name: 'v2.0.1-test66', midSeasonFrom: 66 }, 67: { name: 'v2.0.1-test67', midSeasonFrom: 67 }, 68: { name: 'v2.0.1-test68', midSeasonFrom: 68 }, 69: { name: 'v2.0.1-test69', midSeasonFrom: 69 }, 70: { name: 'v2.0.1-test70', midSeasonFrom: 70 }, 71: { name: 'v2.0.1-test71', midSeasonFrom: 71 }, 72: { name: 'v2.0.1-test72', midSeasonFrom: 72 }, 73: { name: 'v2.0.1-test73', midSeasonFrom: 73 }, 74: { name: 'v2.1.0', midSeasonFrom: 73 }, 75: { name: 'v2.1.1-test1', midSeasonFrom: 73 }, 76: { name: 'v2.1.1-test2', midSeasonFrom: 73 }, 77: { name: 'v2.1.1-test3', midSeasonFrom: 73 }, 78: { name: 'v2.1.1-test4', midSeasonFrom: 73 }, 80: { name: 'v2.1.1-test5', midSeasonFrom: 73 }, 82: { name: 'v2.1.1-test6', midSeasonFrom: 73 }, 84: { name: 'v2.1.1-test7', midSeasonFrom: 73 }, 86: { name: 'v2.1.1-test8', midSeasonFrom: 73 }, 88: { name: 'v2.1.1-test9', midSeasonFrom: 73 }, 90: { name: 'v2.1.1-test10', midSeasonFrom: 73 }, 92: { name: 'v2.1.1-test11', midSeasonFrom: 73 }, 94: { name: 'v2.1.1-test12', midSeasonFrom: 73 }, 96: { name: 'v2.1.1-test13', midSeasonFrom: 73 }, 98: { name: 'v2.1.1-test14', midSeasonFrom: 73 }, 100: { name: 'v2.1.1-test15', midSeasonFrom: 73 }, 102: { name: 'v2.1.1-test16', midSeasonFrom: 73 }, 104: { name: 'v2.1.1-test17', midSeasonFrom: 73 }, 106: { name: 'v2.1.1-test18', midSeasonFrom: 73 }, 108: { name: 'v2.1.1-test19', midSeasonFrom: 73 }, 110: { name: 'v2.2.0-rc.1', midSeasonFrom: 73 }, 112: { name: 'v2.2.0-rc.2', midSeasonFrom: 73 }, 114: { name: 'v2.2.0-rc.3', midSeasonFrom: 73 }, 116: { name: 'v2.2.0-rc.4', midSeasonFrom: 73 }, 118: { name: 'v2.2.0-rc.5', midSeasonFrom: 73 }, 120: { name: 'v2.2.0-rc.6', midSeasonFrom: 73 }, 122: { name: 'v2.2.0-rc.7', midSeasonFrom: 73 }, 124: { name: 'v2.2.0-rc.8', midSeasonFrom: 73 }, 126: { name: 'v2.2.0-rc.9', midSeasonFrom: 73 }, 128: { name: 'v2.2.0-rc.10', midSeasonFrom: 73 }, 130: { name: 'v2.2.0-rc.11', midSeasonFrom: 73 }, 132: { name: 'v2.2.0-rc.12', midSeasonFrom: 73 }, 134: { name: 'v2.2.0-rc.13', midSeasonFrom: 73 }, 136: { name: 'v2.2.0-rc.14', midSeasonFrom: 73 }, 140: { name: 'v2.2.0-rc.16', midSeasonFrom: 73 }, 142: { name: 'v2.2.0-rc.17', midSeasonFrom: 73 }, 154: { name: 'v2.2.0-rc.23', midSeasonFrom: 73 }, 156: { name: 'v2.2.0-rc.24', midSeasonFrom: 73 }, 158: { name: 'v2.2.0-rc.25', midSeasonFrom: 73 }, 160: { name: 'v2.2.0-rc.26', midSeasonFrom: 73 }, 162: { name: 'v2.2.0-rc.27', midSeasonFrom: 73 }, 164: { name: 'v2.2.0-rc.28', midSeasonFrom: 73 }, 166: { name: 'v2.2.0-rc.29', midSeasonFrom: 73 }, 168: { name: 'v2.2.0-rc.30', midSeasonFrom: 73 }, 170: { name: 'v2.2.0-rc.31', midSeasonFrom: 73 }, 172: { name: 'v2.2.0-rc.32', midSeasonFrom: 73 }, 174: { name: 'v2.2.0-rc.33', midSeasonFrom: 73 }, 176: { name: 'v2.2.0-rc.34', midSeasonFrom: 73 }, 178: { name: 'v2.2.0-rc.35', midSeasonFrom: 73 } },
};

/**
 * Builds no season ROM can be made from: v2.2.0-rc.18 to rc.22 (serials 2026 151-155, 1994 144-152). On them New
 * Season with a dynasty schedule ends in a black screen (claude.ai project handoff H-078; fixed in rc.23). They are
 * not in KNOWN_BUILDS either. Returns the message, or null for any other ROM.
 */
export function seasonBaseProblem(m: Manifest | null): string | null {
  if (!m) return null;
  const [lo, hi] = m.editionYear === 1994 ? [144, 152] : [151, 155];
  return m.serial >= lo && m.serial <= hi
    ? `Elevated ${m.name} can't start a season from a dynasty's ROM (a fault of v2.2.0-rc.18 to rc.22). Use v2.2.0-rc.23 or later.`
    : null;
}

/**
 * The mid-season check (spec section 3): a season started on one build and saved last on another, when the start is
 * older than the later build's mid-season-from. Returns null when fine or unknown, else the message.
 * `last` is the manifest of the ROM that wrote the save last, when the app has it.
 */
export function midSeasonProblem(e: Elvb | null, last?: { serial: number; midSeasonFrom: number } | null): string | null {
  if (!e || e.lastSerial === e.startSerial) return null;
  const msf = last && last.serial === e.lastSerial ? last.midSeasonFrom : KNOWN_BUILDS[e.editionYear]?.[e.lastSerial]?.midSeasonFrom;
  if (msf === undefined || e.startSerial >= msf) return null;
  // A known build by its name ("v2.2.0-rc.1"): the build number's bytes have no test part for -rc.N and releases.
  const known = (serial: number, n: readonly number[]) => KNOWN_BUILDS[e.editionYear]?.[serial]?.name ?? buildText(n);
  const start = known(e.startSerial, e.startBuild);
  return `This season was started on Elevated ${start} and saved on ${known(e.lastSerial, e.lastBuild)}, which isn't safe to switch to in the middle of a season. Results may not count right; finish the season on ${start}, or start a New Season on the newer ROM.`;
}
