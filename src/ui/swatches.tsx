// A color picker with a fixed palette (user, 2026-11-30: skin tone "open a color picker with 16 palette options
// ranging from light to dark" instead of a select menu). A button with the current color; it opens the palette as a
// grid of swatch buttons (44 px, reachable with a controller), the current one outlined. Picking closes it.
import { useState } from 'react';

export function SwatchPicker({ label, colors, value, onChange, name }: {
  label: string;
  /** The palette, as CSS colors, in order. */
  colors: readonly string[];
  /** The picked index. */
  value: number;
  onChange: (i: number) => void;
  /** What a swatch is called for screen readers, from its index (default "1" … "16"). */
  name?: (i: number) => string;
}) {
  const [open, setOpen] = useState(false);
  const nm = name ?? ((i: number) => `${i + 1}`);
  return (
    <div className="ui-field ui-swatches">
      <span>{label}</span>
      <button type="button" className="ui-swatch-now" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ui-swatch-chip" style={{ background: colors[value] }} />
        <span className="ui-swatch-name">{nm(value)}</span>
      </button>
      {open && (
        <div className="ui-swatch-grid" role="radiogroup" aria-label={label}>
          {colors.map((c, i) => (
            <button key={i} type="button" role="radio" aria-checked={i === value} aria-label={nm(i)} title={nm(i)}
              className={`ui-swatch${i === value ? ' ui-swatch-on' : ''}`} style={{ background: c }}
              onClick={() => { onChange(i); setOpen(false); }} />
          ))}
        </div>
      )}
    </div>
  );
}
