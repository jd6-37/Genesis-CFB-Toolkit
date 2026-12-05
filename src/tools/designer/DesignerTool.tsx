// The Team Designer tab (H-080): design a school (names, colors, logo, wordmark, helmet, uniforms) and put it in the
// game in place of one of its teams. Steps: Start, Names and colors, Logo and art, Uniforms, Replace a team. A custom
// team always replaces a team (user, 2026-12-04); it takes that team's place: conference, schedule, players and fight
// song. Works on the original game and its 36-team patches and both Season Editions (2026 and 1994).
import { readTeamNames } from '../../core/designer/names';
import { emptyKit, hasKits, readKitSprite } from '../../core/kits';
import { KitParts } from '../styles/KitParts';
import { DEFENSE, OFFENSE, parseStyle, readStyle, styleProblems } from '../../core/styles';
import { newTeamReport, sideOf, type NewTeamPlayer } from '../../core/designer/walshNew';
import { hasReport, showReport } from '../../core/walshReports';
import type { Report } from '../../core/walsh';
import { WalshField } from '../walsh/WalshEditor';
import { useMemo, useState } from 'react';
import { CF96_RECORDS, parseCf97, type CfTeam } from '../../core/cf97';
import { unzipRom } from '../../core/romfile';
import type { OpenedRom } from '../../core/romfile';
import { parseBw95, type BwTeam } from '../../core/bw95';
import { teamsOf } from '../../core/wide';
import { toCss } from '../../core/colors';
import { defaultCelebration } from '../../core/celebration';
import { MAX_LEN } from '../../core/defaults';
import { artRgba, artFromRgba, trimArt, type Art } from '../../core/designer/art';
import { artTiles, blockBytes, MAX_BLOCK, newHelmet, newLogo, teamFromBw, teamFromCf, teamProblems, type CustomTeam } from '../../core/designer/team';
import { badgeLogo, wordmarkFromName } from '../../core/designer/make';
import { readTeamFile, teamFile } from '../../core/designer/teamFile';
import { designerRomOf, PACK, PACK94, writeProblems, writeTeam } from '../../core/designer/write';
import { Button, DataTable, Field, FileButton, Note, PageHead, Segments, Select, Steps, Stepper, SubHead } from '../../ui';
import { PixelEditor, type PixelTool } from '../../ui/pixelEditor';
import { SpriteCanvas, Swatch, UniformEditor } from '../../components';
import { HelmetBuilder } from './HelmetBuilder';
import { convertPicture } from '../../core/designer/convert';
import { makeRoster, madeOverall, ROSTER_STYLES, teamStrengths, type MadePlayer, type MadeRoster, type RosterStyle } from '../../core/designer/roster';
import { detectGame, jerseyNumber, openRosterRom, readPlayer, teamLayout, type RosterRom } from '../../core/rosterRom';
import './designer.css';

const STEPS = ['Start', 'Names and colors', 'Logo and art', 'Uniforms', 'Replace a team'];
type Piece = 'logo' | 'wordmark' | 'helmet';
type StartWay = 'scratch' | 'rom' | 'file';

export interface DesignerProps {
  /** The Patch tab's ROM: the one the team goes into. */
  rom?: OpenedRom;
  /** College Football USA '97's teams, when its ROM is loaded. */
  cf?: CfTeam[];
  /** Load ROM files (the Toolkit's shared loader: a BW95 ROM goes to the Patch tab, a CF97 ROM to Team Swap and here). */
  onFiles?: (files: FileList | File[]) => void;
  /** Hand the finished ROM out: download it, or open it in Season, Teams and Rosters. */
  onDownload?: (name: string, data: Uint8Array) => void;
  onEdit?: (name: string, data: Uint8Array) => void;
  /** In the Dynasty app (H-080): no Replace step; the finished team goes back to the dynasty, which picks the team it
   *  replaces. */
  onUse?: (team: CustomTeam) => void;
  /** A Cancel button (the Dynasty app). */
  onCancel?: () => void;
  /** Save a text file (the team file). */
  onSave: (name: string, text: string) => void;
  /** For stories: open on this step with this team. */
  initial?: { step: number; team: CustomTeam };
}

/** Black, white and the three team colors in the first palette slots; the rest gray for shading. */
export function scratchTeam(colors: [number, number, number], like: BwTeam | undefined, school: string, nickname: string): CustomTeam {
  const [primary, secondary, trim] = colors;
  const palette = [0, primary, secondary, trim, 0x000, 0xeee, 0x222, 0x444, 0x666, 0x888, 0xaaa, 0xccc, 0x000, 0x000, 0x000, 0x000];
  const logo = badgeLogo(school, 1, 3, 5);
  const home = like ? like.home.slice() : Array(16).fill(0xeee);
  const away = like ? like.away.slice() : Array(16).fill(0xeee);
  for (const u of [home, away]) { u[3] = primary; u[5] = primary; u[6] = primary; u[7] = trim; }
  home[9] = trim; home[10] = primary; home[11] = primary; home[12] = primary;
  away[9] = primary; away[10] = 0xeee; away[11] = 0xeee; away[12] = 0xccc;
  for (const u of [home, away]) { u[13] = 0xeee; u[14] = 0xccc; u[15] = 0xaaa; }
  return {
    school, city: '', nickname,
    palette, logo,
    wordmark: wordmarkFromName(school, 1, 4),
    // Empty: the helmet builder on the Logo and art step makes it.
    helmet: newHelmet(),
    home, away, endZone: primary, celebration: defaultCelebration(home),
  };
}

export function DesignerTool({ rom, cf, onFiles = () => {}, onDownload = () => {}, onEdit = () => {}, onSave, initial, onUse, onCancel }: DesignerProps) {
  const steps = onUse ? STEPS.slice(0, 4) : STEPS;
  const [step, setStep] = useState(initial?.step ?? 0);
  const [team, setTeam] = useState<CustomTeam | null>(initial?.team ?? null);
  const bwTeams = useMemo(() => (rom?.known?.kind === 'bw95' ? parseBw95(rom.data, Math.min(teamsOf(rom.data), (designerRomOf(rom.data) === '1994' ? PACK94 : PACK).last + 1)) : []), [rom]);
  const put = (patch: Partial<CustomTeam>) => setTeam((t) => (t ? { ...t, ...patch } : t));
  const go = (i: number) => { setStep(i); window.scrollTo?.({ top: 0 }); };
  const kind = rom ? designerRomOf(rom.data) : null;

  return (
    <div className="des">
      <PageHead title="Team Designer">Design your own school and put it in the game in place of one of its teams.</PageHead>
      <Note>A custom team always replaces a team that's in the game: it takes that team's conference, schedule and fight song. {onUse ? 'You pick the team when you use this one.' : 'You pick the team in the last step.'}</Note>
      <div onClickCapture={(e) => {
        const m = (e.target as HTMLElement).closest('a')?.getAttribute('href')?.match(/^#design-(\d)$/);
        if (m) { e.preventDefault(); go(+m[1]); }
      }}>
        <Steps label="Design a team" steps={steps.map((label, i) => ({ label, href: team && i !== step ? `#design-${i}` : undefined }))} current={step} />
      </div>
      {step === 0 && <StartStep bwTeams={bwTeams} cf={cf} onFiles={onFiles} onStart={(t) => { setTeam(t); go(1); }} />}
      {team && step === 1 && <NamesStep team={team} put={put} dynasty={!!onUse} />}
      {team && step === 2 && <ArtStep team={team} put={put} />}
      {team && step === 3 && <UniformStep team={team} put={put} rom={rom} />}
      {team && onUse && step === steps.length - 1 && teamProblems(team).length > 0 && <Note kind="error">{teamProblems(team).join(' ')}</Note>}
      {team && !onUse && step === 4 && <ReplaceStep team={team} rom={rom} bwTeams={bwTeams} onDownload={onDownload} onEdit={onEdit} />}
      {!team && onCancel && <div className="des-actions"><Button variant="link" onClick={onCancel}>Cancel</Button></div>}
      {team && (
        <div className="des-actions">
          {step > 0 && <Button variant="quiet" onClick={() => go(step - 1)}>Back</Button>}
          {step < steps.length - 1 && <Button onClick={() => go(step + 1)}>Next: {steps[step + 1].toLowerCase()}</Button>}
          {onUse && step === steps.length - 1 && <Button disabled={teamProblems(team).length > 0} onClick={() => onUse(team)}>Use this team</Button>}
          <Button variant="quiet" onClick={() => onSave(`${team.school || 'team'}.bw95team.json`, JSON.stringify(teamFile(team), null, 2))}>Save team file</Button>
          {onCancel && <Button variant="link" onClick={onCancel}>Cancel</Button>}
        </div>
      )}
    </div>
  );
}

function StartStep({ bwTeams, cf, onFiles, onStart }: { bwTeams: BwTeam[]; cf?: CfTeam[]; onFiles: (f: FileList | File[]) => void; onStart: (t: CustomTeam) => void }) {
  const [way, setWay] = useState<StartWay>('scratch');
  const [colors, setColors] = useState<[number, number, number]>([0x22a, 0x226, 0xeee]);
  const [school, setSchool] = useState('');
  const [nickname, setNickname] = useState('');
  const [src, setSrc] = useState<'bw' | 'cf'>('bw');
  // A College Football USA '96 or '97 ROM loaded here (the Toolkit's own '97 ROM is used when there is one).
  const [cfOwn, setCfOwn] = useState<{ title: string; teams: CfTeam[] } | null>(null);
  const cfTeams = cfOwn?.teams ?? cf;
  const loadCf = async (f: File) => {
    setError(null);
    try {
      let data: Uint8Array = new Uint8Array(await f.arrayBuffer());
      if (/\.zip$/i.test(f.name)) data = (await unzipRom(data)).data;
      const game = detectGame(data);
      if (game !== 'cf96' && game !== 'cf97') throw new Error(`${f.name} isn't College Football USA '96 or '97.`);
      const teams = parseCf97(data, game === 'cf96' ? CF96_RECORDS : undefined);
      setCfOwn({ title: game === 'cf96' ? "College Football USA '96" : "College Football USA '97", teams });
      setPick(String(teams[0]?.index ?? 0));
    } catch (e) { setError((e as Error).message); }
  };
  const [pick, setPick] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const list = src === 'bw' ? bwTeams.map((t) => ({ value: String(t.index), label: `${t.school} ${t.nickname}` })) : (cfTeams ?? []).map((t) => ({ value: String(t.index), label: `${t.school} ${t.nickname}` }));
  const start = () => {
    setError(null);
    if (way === 'scratch') return onStart(scratchTeam(colors, bwTeams[0], school.trim() || 'New School', nickname.trim()));
    if (src === 'bw') { const t = bwTeams[+pick]; if (t) onStart(teamFromBw(t)); return; }
    const t = cfTeams?.find((x) => x.index === +pick);
    if (t) onStart(teamFromCf(t, bwTeams[0]));
  };
  return (
    <section className="des-step" aria-label="Start">
      <Segments label="How to start" value={way} onChange={setWay} options={[
        { value: 'scratch', label: 'From scratch' }, { value: 'rom', label: 'A team from your ROMs' }, { value: 'file', label: 'Open a team file' },
      ]} />
      {way === 'scratch' && (
        <div className="des-fields">
          <p>Name the school and pick three colors. The app makes a starter badge with its initials, a wordmark from the name and a helmet; change all of it on the next steps.</p>
          <Field label="School" value={school} maxLength={MAX_LEN.school} placeholder="New School" onChange={setSchool} />
          <Field label="Nickname" value={nickname} maxLength={MAX_LEN.nickname} onChange={setNickname} />
          <div className="des-row">
            {(['Main color', 'Second color', 'Trim'] as const).map((label, i) => (
              <span key={label} className="des-colorpick"><Swatch color={colors[i]} label={label} onPick={(c) => setColors((x) => x.map((v, k) => (k === i ? c : v)) as [number, number, number])} /> {label}</span>
            ))}
          </div>
        </div>
      )}
      {way === 'rom' && (
        <div className="des-fields">
          <p>Start from a team's logo, wordmark, helmet, colors and uniforms. The art is read from your own ROM, in this browser; nothing is uploaded.</p>
          <Segments label="From" value={src} onChange={(v) => { setSrc(v); setPick(String(v === 'bw' ? 0 : cfTeams?.[0]?.index ?? 0)); }} options={[{ value: 'bw', label: 'This Bill Walsh ROM' }, { value: 'cf', label: "College Football USA '96 or '97" }]} />
          {src === 'bw' && !bwTeams.length && <p className="des-dim">Load your Bill Walsh College Football '95 ROM in the Patch tab first.</p>}
          {src === 'cf' && (
            <div className="des-row">
              <FileButton variant={cfTeams ? 'quiet' : undefined} label={cfTeams ? 'Choose another ROM' : "Choose College Football USA '96 or '97 ROM"} accept=".md,.bin,.gen,.zip" onFile={(f) => void loadCf(f)} />
              {cfTeams && <span className="des-dim">{cfOwn?.title ?? "College Football USA '97"} loaded</span>}
            </div>
          )}
          {list.length > 0 && <Select label="Team" value={pick} options={list} onChange={setPick} />}
        </div>
      )}
      {way === 'file' && (
        <div className="des-fields">
          <p>A team made in the Team Designer, by you or someone else (a .json file).</p>
          <FileButton label="Choose team file" accept=".json" onFile={async (f) => { try { onStart(readTeamFile(await f.text())); } catch (e) { setError((e as Error).message); } }} />
        </div>
      )}
      {error && <Note kind="error">{error}</Note>}
      {way !== 'file' && <div className="des-actions"><Button disabled={way === 'rom' && !list.length} onClick={start}>Start</Button></div>}
    </section>
  );
}

function NamesStep({ team, put, dynasty }: { team: CustomTeam; put: (p: Partial<CustomTeam>) => void; dynasty: boolean }) {
  const keep = 'keep';
  return (
    <section className="des-step des-two" aria-label="Names and colors">
      <div className="des-fields">
        <Field label="School" value={team.school} maxLength={MAX_LEN.school} onChange={(v) => put({ school: v })} />
        <Field label="Nickname" value={team.nickname} maxLength={MAX_LEN.nickname} onChange={(v) => put({ nickname: v })} />
        <Field label="City" value={team.city} maxLength={MAX_LEN.city} onChange={(v) => put({ city: v })} />
        <p className="des-dim">The stadium says “Welcome to {team.city || 'your city'}.” Letters, numbers, spaces and . , &amp; ' - only.</p>
        {!dynasty && <Field label="Head coach" value={team.coach ?? ''} maxLength={30} onChange={(v) => put({ coach: v || undefined })} />}
        {!dynasty && <p className="des-dim">For the Walsh Report only: the game doesn't show coaches.</p>}
        <div className="des-row">
          <Select label="Offense" value={team.offense ?? keep} options={[{ value: keep, label: "The replaced team's" }, ...OFFENSE.map((o) => ({ value: o, label: o }))]} onChange={(v) => put({ offense: v === keep ? undefined : v })} />
          <Select label="Defense" value={team.defense ?? keep} options={[{ value: keep, label: "The replaced team's" }, ...DEFENSE.map((o) => ({ value: o, label: o }))]} onChange={(v) => put({ defense: v === keep ? undefined : v })} />
        </div>
        <p className="des-dim">The plays the CPU calls for this team, as on the Teams tab. The Walsh Report mentions them.</p>
      </div>
      <div className="des-fields">
        <SubHead>Team palette</SubHead>
        <p className="des-dim">The logo, wordmark and helmet share these 15 colors. Changing one changes it everywhere it's drawn.</p>
        <Palette team={team} put={put} />
      </div>
    </section>
  );
}

function Palette({ team, put, value, onPick }: { team: CustomTeam; put: (p: Partial<CustomTeam>) => void; value?: number; onPick?: (i: number) => void }) {
  return (
    <div className="des-pal" role={onPick ? 'radiogroup' : undefined} aria-label="Team palette">
      {team.palette.map((c, i) => i === 0 ? null : (
        <span key={i} className={`des-pal-slot${value === i ? ' des-pal-on' : ''}`}>
          {onPick && <button type="button" role="radio" aria-checked={value === i} className="des-pal-use" aria-label={`Draw with color ${i}`} style={{ background: toCss(c) }} onClick={() => onPick(i)} />}
          <Swatch color={c} label={`Color ${i}`} onPick={(n) => put({ palette: team.palette.map((v, k) => (k === i ? n : v)) })} />
        </span>
      ))}
    </div>
  );
}

const pieceLabel: Record<Piece, string> = { logo: 'Logo', wordmark: 'Wordmark', helmet: 'Helmet' };

function ArtStep({ team, put }: { team: CustomTeam; put: (p: Partial<CustomTeam>) => void }) {
  const [piece, setPiece] = useState<Piece>('logo');
  const [tool, setTool] = useState<PixelTool>('pencil');
  const [color, setColor] = useState(1);
  const [zoom, setZoom] = useState(8);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const art = team[piece];
  const colors = useMemo(() => team.palette.map((c, i) => (i ? toCss(c) : 'transparent')), [team.palette]);
  const tiles = artTiles(team);
  const bytes = blockBytes(team);
  const setArt = (a: Art) => put({ [piece]: a } as Partial<CustomTeam>);
  const pic = (a: Art) => { const t = trimArt(a); return { width: t.w, height: t.h, data: artRgba(t, team.palette) }; };

  const downloadPng = async () => {
    const c = document.createElement('canvas');
    c.width = art.w; c.height = art.h;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(artRgba(art, team.palette)), art.w, art.h), 0, 0);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${team.school || 'team'} ${piece}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const convert = async (f: File) => {
    setMsg(null);
    try {
      const bmp = await createImageBitmap(f);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const keep = (['logo', 'wordmark', 'helmet'] as Piece[]).filter((p) => p !== piece).map((p) => team[p]);
      const r = convertPicture(ctx.getImageData(0, 0, bmp.width, bmp.height).data, bmp.width, bmp.height, art, team.palette, keep);
      put({ [piece]: r.art, palette: r.palette } as Partial<CustomTeam>);
      setMsg({ kind: 'ok', text: `${pieceLabel[piece]} made from ${f.name}${r.merged ? `; ${r.merged} of its colors were merged into the nearest to fit the palette` : ''}. Thin lines and small text usually need touching up.` });
    } catch { setMsg({ kind: 'error', text: `${f.name} isn't a picture the browser can read.` }); }
  };
  const uploadPng = async (f: File) => {
    setMsg(null);
    try {
      const bmp = await createImageBitmap(f);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const r = artFromRgba(ctx.getImageData(0, 0, bmp.width, bmp.height).data, bmp.width, bmp.height, team.palette, art);
      if ('problems' in r) setMsg({ kind: 'error', text: r.problems.join(' ') });
      else { setArt(r); setMsg({ kind: 'ok', text: `${pieceLabel[piece]} updated from ${f.name}.` }); }
    } catch { setMsg({ kind: 'error', text: `${f.name} isn't a picture the browser can read.` }); }
  };

  return (
    <section className="des-step" aria-label="Logo and art">
      <Segments label="Piece" value={piece} onChange={(p) => { setPiece(p); setMsg(null); }} options={(['logo', 'wordmark', 'helmet'] as Piece[]).map((p) => ({ value: p, label: pieceLabel[p] }))} />
      {piece === 'helmet' && <Note>This helmet is a logo for the game's menus and cutscenes only. It doesn't change the helmets the players wear on the field: those come from the Uniforms step.</Note>}
      {piece === 'helmet' && <HelmetBuilder team={team} put={put} />}
      {piece === 'helmet' && <SubHead>Touch up the pixels</SubHead>}
      <div className="des-two">
        <div className="des-fields">
          {piece === 'wordmark' && <div className="des-row"><Button variant="quiet" onClick={() => setArt(wordmarkFromName(team.school, color || 1, 4))}>Make from the school name</Button><span className="des-dim">in the color you draw with, outlined in color 4</span></div>}
          {piece === 'logo' && <div className="des-row"><Button variant="quiet" onClick={() => setArt(newLogo())}>Clear</Button><span className="des-dim">72 × 56: logos wider than about 60 pixels cover part of the play menu.</span></div>}
          <PixelEditor w={art.w} h={art.h} px={art.px} colors={colors} color={color} tool={tool} zoom={zoom} label={pieceLabel[piece]}
            onChange={(px) => setArt({ ...art, px })} onPick={(i) => { if (i) setColor(i); setTool('pencil'); }} />
          <Segments label="Tool" value={tool} onChange={setTool} options={[{ value: 'pencil', label: 'Pencil' }, { value: 'fill', label: 'Fill' }, { value: 'erase', label: 'Eraser' }, { value: 'pick', label: 'Pick color' }]} />
          <Stepper label="Zoom" value={`${zoom}×`} onDown={() => setZoom((z) => Math.max(2, z - 1))} onUp={() => setZoom((z) => Math.min(16, z + 1))} downLabel="Zoom out" upLabel="Zoom in" atMin={zoom <= 2} atMax={zoom >= 16} />
        </div>
        <div className="des-fields">
          <SubHead>Draw with</SubHead>
          <Palette team={team} put={put} value={color} onPick={setColor} />
          <p className="des-dim">Tap a color to draw with it; the square under it changes the color itself.</p>
          <SubHead>Size</SubHead>
          <p>Tiles: logo {tiles.logo}, wordmark {tiles.wordmark}, helmet {tiles.helmetTiles} of 36.</p>
          {(() => { const lw = trimArt(team.logo).w; const over = Math.round(lw / 2 - 26); return over > 0 ? <p className="des-bad">The logo is {lw} pixels wide: on the play-call screen it covers about {over} pixels of the play menu. Up to about 52 pixels wide stays clear.</p> : null; })()}
          <p className={bytes > MAX_BLOCK ? 'des-bad' : undefined}>Team data: {bytes.toLocaleString('en-US')} of {MAX_BLOCK.toLocaleString('en-US')} bytes.</p>
          <SubHead>In the game</SubHead>
          <div className="des-prev">
            <figure><div className="des-setup"><SpriteCanvas pic={pic(team.logo)} scale={2} label="Logo on Game Setup" /></div><figcaption>Game Setup</figcaption></figure>
            <figure><div className="des-setup"><SpriteCanvas pic={pic(team.wordmark)} scale={2} label="Wordmark" /></div><figcaption>Wordmark</figcaption></figure>
            <figure><div className="des-setup"><SpriteCanvas pic={pic(team.helmet)} scale={2} label="Helmet" /></div><figcaption>Helmet</figcaption></figure>
          </div>
          <SubHead>Edit somewhere else</SubHead>
          <div className="des-row">
            <Button variant="quiet" onClick={() => void downloadPng()}>Download PNG</Button>
            <FileButton variant="quiet" label="Upload PNG" accept="image/png" onFile={(f) => void uploadPng(f)} />
          </div>
          {piece !== 'helmet' && (
            <>
              <SubHead>Start from a picture</SubHead>
              <div className="des-row"><FileButton variant="quiet" label="Convert a picture" accept="image/*" onFile={(f) => void convert(f)} /></div>
              <p className="des-dim">Any logo picture, best on a transparent background. It's scaled to the {pieceLabel[piece].toLowerCase()}'s size and its colors fitted into the palette; then touch it up here.</p>
            </>
          )}
          <p className="des-dim">Edit the PNG in any paint program and upload it again. It must keep its size and use only the palette's colors.</p>
          {msg && <Note kind={msg.kind}>{msg.text}</Note>}
        </div>
      </div>
    </section>
  );
}

function UniformStep({ team, put, rom }: { team: CustomTeam; put: (p: Partial<CustomTeam>) => void; rom?: OpenedRom }) {
  const kits = !!rom && hasKits(rom.data);
  const sprite = useMemo(() => (rom && kits ? readKitSprite(rom.data) : null), [rom, kits]);
  const kit = team.kit ?? emptyKit();
  return (
    <section className="des-step" aria-label="Uniforms">
      <div className="des-two">
        <UniformEditor title="Home" u={team.home} onChange={(home) => put({ home })} />
        <UniformEditor title="Away" u={team.away} onChange={(away) => put({ away })} />
      </div>
      <SubHead>Field and stands</SubHead>
      <div className="des-row">
        <span className="des-colorpick"><Swatch color={team.endZone} label="End zone" onPick={(c) => put({ endZone: c })} /> End zone</span>
        {(['Cheer cards', 'Cheerleaders’ skirts', 'Cheerleaders’ tops'] as const).map((label, i) => (
          <span key={label} className="des-colorpick"><Swatch color={team.celebration[i]} label={label} onPick={(c) => put({ celebration: team.celebration.map((v, k) => (k === i ? c : v)) as [number, number, number] })} /> {label}</span>
        ))}
      </div>
      <p className="des-dim">Facemasks are white for every team. The cheerleaders' card colors show with the game's GO TEAM! card stunt.</p>
      <SubHead>Alternate uniforms</SubHead>
      {kits ? (
        <>
          <p className="des-dim">Extra helmets, jerseys and pants {team.school || 'your team'} can pick on the controller screen (Y on a 6-button pad). The replaced team's alternates don't come with it: these are {team.school || 'your team'}'s own.</p>
          <Select label="Home jersey" value={kit.whiteHome ? 'white' : 'dark'} options={[{ value: 'dark', label: 'Dark at home' }, { value: 'white', label: 'White at home' }]} onChange={(v) => put({ kit: { ...kit, whiteHome: v === 'white' } })} />
          <KitParts kit={kit} own={{ home: team.home, away: team.away }} sprite={sprite} name={team.school || 'Your team'} put={(k) => put({ kit: { ...k, whiteHome: kit.whiteHome } })} putOwn={(o) => put({ home: o.home, away: o.away })} />
        </>
      ) : (
        <p className="des-dim">{rom ? 'This ROM has no alternate uniforms: only the 2026 and 1994 Season Editions have them.' : 'Alternate uniforms come with the 2026 and 1994 Season Editions: load one in the Patch tab to design them.'}</p>
      )}
    </section>
  );
}

/** The Replace step's Walsh Report: the new team's, from its coach, styles and best players (walshNew.ts). */
function writeNewReport(rom: Uint8Array, rr: RosterRom, slot: number, team: CustomTeam, made: MadeRoster | undefined, variant: number): Report {
  const labels = teamLayout(rr, slot);
  const kept = made ? null : readTeamNames(rom, slot);
  const players: NewTeamPlayer[] = labels.flatMap((def) => {
    if (!sideOf(def.label)) return [];
    const m: MadePlayer = made?.players.find((p) => p.slot === def.slot) ?? (() => { const p = readPlayer(rr, slot, def.slot); return { slot: def.slot, numberByte: p.numberByte, fine: p.ratings.map((r) => r * 16 + 8) }; })();
    const n = m.name ?? kept?.[def.slot] ?? undefined;
    return [{ pos: def.label, number: jerseyNumber(m.numberByte), ovr: madeOverall(rr, m), ...(n && n.first && n.last ? { name: `${n.first} ${n.last}` } : {}) }];
  });
  let st: { offense: number; defense: number } | null = null;
  try { if (!styleProblems(rom).length) st = readStyle(rom, slot); } catch { st = null; }
  const style = (k: 'offense' | 'defense') => { const v = team[k]; try { return v !== undefined ? parseStyle(k, v) : st?.[k]; } catch { return st?.[k]; } };
  return newTeamReport({
    school: team.school, nickname: team.nickname, coach: team.coach, offense: style('offense'), defense: style('defense'), players,
    level: designerRomOf(rom) === '2026' ? 'the FBS' : 'Division I-A', variant,
  });
}

function ReplaceStep({ team, rom, bwTeams, onDownload, onEdit }: { team: CustomTeam; rom?: OpenedRom; bwTeams: BwTeam[]; onDownload: NonNullable<DesignerProps['onDownload']>; onEdit: NonNullable<DesignerProps['onEdit']> }) {
  const [slot, setSlot] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [players, setPlayers] = useState<'keep' | 'make'>('keep');
  const [strength, setStrength] = useState(50);
  const [style, setStyle] = useState<RosterStyle>('balanced');
  const [seed, setSeed] = useState(1);
  const [variant, setVariant] = useState(0);
  const [ownWalsh, setOwnWalsh] = useState<Report | null>(null);
  const rr = useMemo(() => { try { return rom ? openRosterRom(rom.data) : null; } catch { return null; } }, [rom]);
  const strengths = useMemo(() => (rr ? teamStrengths(rr) : []), [rr]);
  if (!rom || !bwTeams.length) return <section className="des-step"><Note>Load your Bill Walsh College Football '95 ROM in the Patch tab: the original game, a 36-team patch or the 2026 Season Edition.</Note></section>;
  const s = slot === '' ? -1 : +slot;
  const problems = s < 0 ? [] : writeProblems(rom.data, s, team);
  const made = rr && s >= 0 && players === 'make' ? makeRoster(rr, s, strength, style, seed) : undefined;
  const like = strengths.filter((t) => t.index !== s).sort((a, b) => Math.abs(a.strength - strength) - Math.abs(b.strength - strength)).slice(0, 2).map((t) => t.school);
  const labels = rr && s >= 0 ? teamLayout(rr, s) : [];
  const replaced = s >= 0 ? bwTeams[s] : null;
  const fileName = () => rom.name.replace(/\.(md|bin|gen|zip)$/i, '') + ` [${team.school}].md`;
  // The Walsh Report (H-080, user 2026-12-05): written from the team, its coach, its styles and its best players
  // (the made ones, or the kept ones), editable; "Write it again" picks other wordings.
  const written = s >= 0 && rr ? writeNewReport(rom.data, rr, s, team, made, variant) : null;
  const walsh = ownWalsh ?? written;
  const placed = walsh ? { ...team, walsh } : team;
  const build = (then: (name: string, data: Uint8Array) => void) => {
    setError(null);
    try { then(fileName(), writeTeam(rom.data, s, placed, made)); } catch (e) { setError((e as Error).message); }
  };
  return (
    <section className="des-step" aria-label="Replace a team">
      <div className="des-two">
        <div className="des-fields">
          <Select label="Replace" value={slot} placeholder="Pick a team" options={[...bwTeams].sort((a, b) => a.school.localeCompare(b.school)).map((t) => ({ value: String(t.index), label: `${t.school} ${t.nickname}` }))} onChange={setSlot} />
          {replaced && <p>{team.school || 'Your team'} takes {replaced.school}'s place: its conference, schedule, players and fight song. {replaced.school} is not in the new ROM.</p>}
          {replaced && rr && (
            <>
              <Segments label="Players" value={players} onChange={setPlayers} options={[{ value: 'keep', label: `Keep ${replaced.school}'s` }, { value: 'make', label: 'Make new players' }]} />
              {players === 'keep' && <p className="des-dim">You can change or import them in the Rosters tab afterwards (Edit in Season, Teams and Rosters).</p>}
              {made && (
                <div className="des-fields">
                  <span className="des-dim">Team strength</span>
                  <Stepper label="Team strength" value={`${strength}`} onDown={() => setStrength((v) => Math.max(5, v - 5))} onUp={() => setStrength((v) => Math.min(95, v + 5))} downLabel="Weaker" upLabel="Stronger" atMin={strength <= 5} atMax={strength >= 95} />
                  <p className="des-dim">Strength {strength} of 100 among this ROM's teams: about like {like.join(' or ')}.</p>
                  <Select label="Style" value={style} options={ROSTER_STYLES} onChange={(v) => setStyle(v as RosterStyle)} />
                  <div className="des-row"><Button variant="quiet" onClick={() => setSeed((x) => x + 1)}>Re-roll</Button><span className="des-dim">Ratings come from what each position looks like across this ROM's teams. Edit any player in the Rosters tab afterwards.</span></div>
                  {made.players.some((m) => m.name) && <p className="des-dim">The new players get made-up names from this ROM's name list (a first and a last name of different players) and classes from freshman to senior. Rename them in the Rosters tab afterwards.</p>}
                  <DataTable rows={made.players} rowKey={(m) => String(m.slot)} columns={[
                    { key: 'pos', label: 'Pos', left: true, cell: (m) => labels.find((d) => d.slot === m.slot)?.label ?? m.slot },
                    { key: 'no', label: '#', num: true, cell: (m) => jerseyNumber(m.numberByte) ?? '' },
                    ...(made.players.some((m) => m.name) ? [
                      { key: 'name', label: 'Name', left: true, cell: (m: MadePlayer) => (m.name ? `${m.name.first} ${m.name.last}` : '') },
                      { key: 'cls', label: 'Class', left: true, cell: (m: MadePlayer) => (m.name ? ['FR', 'SO', 'JR', 'SR', 'SR+'][m.name.cls] ?? '' : '') },
                    ] : []),
                    { key: 'ovr', label: 'Avg rating', num: true, cell: (m) => madeOverall(rr!, m) },
                  ]} />
                </div>
              )}
            </>
          )}
          {walsh && written && hasReport(rom.data, s) && (
            <div className="des-fields">
              <WalshField team={team.school} value={showReport(walsh)} original={showReport(written)} edited={!!ownWalsh} trims={[]}
                onSave={(r) => setOwnWalsh(r.offense === written.offense && r.defense === written.defense ? null : r)}
                hint={`Written for ${team.school || 'your team'} from its coach, its styles and its best players.`} originalLabel="Back to the written report" />
              {!ownWalsh && <div className="des-row"><Button variant="quiet" onClick={() => setVariant((v) => v + 1)}>Write it again</Button></div>}
            </div>
          )}
          {problems.map((p) => <Note key={p} kind="error">{p}</Note>)}
          {s >= 0 && !problems.length && <Note kind="ok">It fits: {blockBytes(team).toLocaleString('en-US')} bytes.</Note>}
          {error && <Note kind="error">{error}</Note>}
        </div>
        <div className="des-fields">
          <div className="des-row">
            <Button disabled={s < 0 || problems.length > 0} onClick={() => build(onDownload)}>Download ROM</Button>
            <Button variant="quiet" disabled={s < 0 || problems.length > 0} onClick={() => build(onEdit)}>Edit in Season, Teams and Rosters</Button>
          </div>
          {designerRomOf(rom.data) === '36' && <p className="des-dim">On the original game, Team Swap can add College Football USA '97 teams to the same ROM afterwards.</p>}
          {teamProblems(team).length > 0 && <p className="des-dim">Fix these first: {teamProblems(team).join(' ')}</p>}
        </div>
      </div>
    </section>
  );
}
