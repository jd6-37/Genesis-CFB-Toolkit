// The Team Designer's helmet builder (H-080): the Assets lane's 20 templates (classic 1994 dome, modern 2026
// SpeedFlex), the user's shell, facemask and stripe colors, and the team's logo (or an uploaded one) put on the side
// with perspective; then "Use this helmet" fits it into the team's 15-color palette, and the pixel editor takes over.
// Defaults and controls as on the approved test page ("Helmet builder test").
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  CLASSIC_TEMPLATES, DECAL_DEFAULT, MODERN_TEMPLATES, colorCount, decalFromArt, defaultBuild, fitHelmet, renderBuild, rgbOfWord,
  stripeParts, templates, wordOf, type DecalLogo, type HelmetBuild, type HelmetData, type HelmetStyle, type Pixels, type Rgb, type Templates,
} from '../../core/designer/helmet';
import { colorsUsed } from '../../core/designer/art';
import type { CustomTeam } from '../../core/designer/team';
import { Button, Check, FileButton, Note, Segments, Select, Stepper, SubHead } from '../../ui';
import { Swatch } from '../../components';

let loading: Promise<Templates> | null = null;
/** The template file is fetched once, the first time the helmet builder opens. */
export function loadTemplates(url = '/data/designer/helmets.json'): Promise<Templates> {
  loading ??= fetch(url).then((r) => { if (!r.ok) throw new Error(`The helmet templates didn't load (${r.status}).`); return r.json(); }).then((d: HelmetData) => templates(d));
  return loading;
}

const STRIPE = ['Stripe A', 'Stripe B', 'Stripe C', 'Stripe D'];

/** A starting build for a team: shell and stripes from its palette's first colors. */
export function startBuild(team: CustomTeam): HelmetBuild {
  if (team.helmetBuild) return team.helmetBuild;
  const b = defaultBuild('classic');
  const p = team.palette.map(rgbOfWord);
  return { ...b, shell: p[1] ?? b.shell, parts: [p[3] ?? b.parts[0], p[2] ?? b.parts[1], p[1] ?? b.parts[2], b.parts[3]] };
}

async function readUpload(f: File): Promise<DecalLogo | string> {
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp) return `${f.name} isn't a picture the browser can read.`;
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d')!;
  x.drawImage(bmp, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) if (d[(y * c.width + X) * 4 + 3] >= 128) { x0 = Math.min(x0, X); y0 = Math.min(y0, y); x1 = Math.max(x1, X); y1 = Math.max(y1, y); }
  if (x1 < 0) return `${f.name} is empty: the logo needs a transparent background and something drawn on it.`;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, map = new Map<string, number>(), px: number[] = [], pal: Record<number, Rgb> = {};
  for (let y = y0; y <= y1; y++) for (let X = x0; X <= x1; X++) {
    const i = (y * c.width + X) * 4;
    if (d[i + 3] < 128) { px.push(0); continue; }
    const k = `${d[i]},${d[i + 1]},${d[i + 2]}`;
    if (!map.has(k)) { map.set(k, map.size + 1); pal[map.size] = [d[i], d[i + 1], d[i + 2]]; }
    px.push(map.get(k)!);
  }
  if (map.size > 15) return `${f.name} has ${map.size} colors; a pixel-art logo of up to 15 colors works.`;
  return { w, h, px, pal };
}

function Preview({ px, scale, label }: { px: Pixels; scale: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const x = c.getContext('2d')!;
    x.clearRect(0, 0, 48, 48);
    px.forEach((v, i) => { if (!v) return; x.fillStyle = `rgb(${v.join(',')})`; x.fillRect(i % 48, (i / 48) | 0, 1, 1); });
  }, [px]);
  return <canvas ref={ref} width={48} height={48} className="des-hb-canvas" style={{ width: 48 * scale, height: 48 * scale }} role="img" aria-label={label} />;
}

export function HelmetBuilder({ team, put }: { team: CustomTeam; put: (p: Partial<CustomTeam>) => void }) {
  const [T, setT] = useState<Templates | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [b, setB] = useState<HelmetBuild>(() => startBuild(team));
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => { loadTemplates().then(setT, (e: Error) => setError(e.message)); }, []);
  const set = (p: Partial<HelmetBuild>) => { setB((x) => ({ ...x, ...p })); setMsg(null); };
  const dec = (p: Partial<HelmetBuild['decal']>) => set({ decal: { ...b.decal, ...p } });
  const logo = b.logo === 'upload' ? b.upload ?? null : b.logo === 'primary' ? decalFromArt(team.logo, team.palette) : null;
  const px = useMemo(() => (T ? renderBuild(T, b, logo) : null), [T, b, logo]);
  const parts = T ? stripeParts(T.roles(b.style, b.template)) : 0;
  if (error) return <Note kind="error">{error}</Note>;
  if (!T || !px) return <p className="des-dim">Loading the helmet templates…</p>;

  const n = colorCount(px);
  const others = new Set<number>([...colorsUsed(team.logo), ...colorsUsed(team.wordmark)].map((i) => team.palette[i]));
  const total = new Set([...others, ...px.filter(Boolean).map((c) => wordOf(c!))]).size;
  const style = (s: HelmetStyle) => {
    const list = s === 'classic' ? CLASSIC_TEMPLATES : MODERN_TEMPLATES;
    const d = DECAL_DEFAULT[s];
    set({ style: s, template: list.includes(b.template) ? b.template : 'No Stripe', decal: { CX: d.CX, CY: d.CY, HR: d.HR, WMAX: d.WMAX, ANG: d.ANG, SMIN: d.SMIN, FLIP: b.decal.FLIP } });
  };
  const reset = () => { const d = DECAL_DEFAULT[b.style]; dec({ CX: d.CX, CY: d.CY, HR: d.HR, WMAX: d.WMAX, ANG: d.ANG, SMIN: d.SMIN }); };
  const size = (k: number) => { const d = DECAL_DEFAULT[b.style]; const HR = Math.max(6, Math.min(30, b.decal.HR + k)); dec({ HR, WMAX: Math.round(((HR * d.WMAX) / d.HR) * 10) / 10 }); };
  const keys = (e: KeyboardEvent) => {
    const m: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (m[e.key]) { e.preventDefault(); dec({ CX: b.decal.CX + m[e.key][0], CY: b.decal.CY + m[e.key][1] }); }
  };
  const use = () => {
    const r = fitHelmet(px, team.palette, [team.logo, team.wordmark]);
    put({ helmet: r.helmet, palette: r.palette, helmetBuild: b });
    setMsg({ kind: 'ok', text: r.merged ? `Helmet in place. ${r.merged} color${r.merged > 1 ? 's were' : ' was'} merged into the nearest one to fit the 15-color palette.` : 'Helmet in place. Touch it up below.' });
  };
  const rgbSwatch = (c: Rgb, label: string, onPick: (c: Rgb) => void) => (
    <span key={label} className="des-colorpick"><Swatch color={wordOf(c)} label={label} onPick={(w) => onPick(rgbOfWord(w))} /> {label}</span>
  );

  return (
    <section className="des-hb" aria-label="Helmet builder">
      <SubHead>Build the helmet</SubHead>
      <div className="des-two">
        <div className="des-fields">
          <div className="des-hb-stage" tabIndex={0} onKeyDown={keys} aria-label="Helmet preview: arrow keys move the logo">
            <Preview px={px} scale={8} label="The helmet, 8 times its size" />
            <div className="des-row">
              <Preview px={px} scale={1} label="The helmet at game size" />
              <Preview px={px} scale={2} label="The helmet at twice its size" />
            </div>
          </div>
          <p className={total > 15 ? 'des-bad' : undefined}>
            {n} colors in the helmet; {total} of 15 with the logo and wordmark.{total > 15 ? ' The extra colors are merged into the nearest one when you use it.' : ''}
          </p>
          <div className="des-row"><Button onClick={use}>Use this helmet</Button><span className="des-dim">Puts it in the pixel editor below for touch-ups. Using it again replaces your pixel edits.</span></div>
          {msg && <Note kind={msg.kind}>{msg.text}</Note>}
        </div>
        <div className="des-fields">
          <Segments label="Helmet style" value={b.style} onChange={style} options={[{ value: 'classic', label: 'Classic (1994)' }, { value: 'modern', label: 'Modern (2026)' }]} />
          <Select label="Stripes" value={b.template} options={(b.style === 'classic' ? CLASSIC_TEMPLATES : MODERN_TEMPLATES).map((t) => ({ value: t, label: t }))} onChange={(template) => set({ template })} />
          <div className="des-row">
            {rgbSwatch(b.shell, 'Shell', (shell) => set({ shell }))}
            {rgbSwatch(b.mask, 'Facemask', (mask) => set({ mask }))}
            {STRIPE.slice(0, parts).map((label, i) => rgbSwatch(b.parts[i], label, (c) => set({ parts: b.parts.map((v, k) => (k === i ? c : v)) })))}
          </div>
          <p className="des-dim">Colors snap to the Genesis's 8 levels per channel. A black facemask uses the game's dark-gray bars.</p>
          <Segments label="Logo on the helmet" value={b.logo} onChange={(logo) => set({ logo })} options={[{ value: 'primary', label: 'Team logo' }, { value: 'upload', label: 'Another logo' }, { value: 'none', label: 'None' }]} />
          {b.logo === 'upload' && (
            <div className="des-row">
              <FileButton variant="quiet" label={b.upload ? 'Choose another logo' : 'Choose logo'} accept="image/png,image/gif,image/bmp" onFile={async (f) => { const r = await readUpload(f); if (typeof r === 'string') setMsg({ kind: 'error', text: r }); else set({ upload: r }); }} />
              <span className="des-dim">Pixel art on a transparent background, up to 15 colors.</span>
            </div>
          )}
          {b.logo !== 'none' && (
            <>
              <div className="des-hb-pad" role="group" aria-label="Move the logo">
                <span /><Button variant="quiet" label="Move up" onClick={() => dec({ CY: b.decal.CY - 1 })}>↑</Button><span />
                <Button variant="quiet" label="Move left" onClick={() => dec({ CX: b.decal.CX - 1 })}>←</Button>
                <Button variant="quiet" label="Reset the placement" onClick={reset}>●</Button>
                <Button variant="quiet" label="Move right" onClick={() => dec({ CX: b.decal.CX + 1 })}>→</Button>
                <span /><Button variant="quiet" label="Move down" onClick={() => dec({ CY: b.decal.CY + 1 })}>↓</Button><span />
              </div>
              <span className="des-dim">Size (pixels tall)</span>
              <Stepper label="Size (pixels tall)" value={String(b.decal.HR)} onDown={() => size(-1)} onUp={() => size(1)} downLabel="Smaller" upLabel="Bigger" atMin={b.decal.HR <= 6} atMax={b.decal.HR >= 30} />
              <span className="des-dim">Tilt (degrees)</span>
              <Stepper label="Tilt (degrees)" value={String(b.decal.ANG)} onDown={() => dec({ ANG: b.decal.ANG - 2 })} onUp={() => dec({ ANG: b.decal.ANG + 2 })} downLabel="Tilt back" upLabel="Tilt forward" />
              <div className="des-row">
                <Check checked={b.decal.FLIP} onChange={(FLIP) => dec({ FLIP })}>Flip logo</Check>
                <Check checked={!!b.ring} onChange={(on) => set({ ring: on ? [232, 232, 232] : null })}>Outline</Check>
                {b.ring && rgbSwatch(b.ring, 'Outline color', (ring) => set({ ring }))}
              </div>
              <p className="des-dim">The arrow keys move the logo too, with the preview selected. It stays on the side of the shell: never over the facemask or the bumpers.</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
