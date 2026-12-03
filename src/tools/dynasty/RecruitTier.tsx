// Recruit ratings of 1994 dynasties as shown (the rule: core/dynasty/recruitTier.ts): each rating has a pixel icon
// (cli/tiericons.py) that says its name on a tap or a hover; an unrated prospect has none.
import { useEffect, useRef, useState } from 'react';
import type { Dynasty } from '../../core/dynasty/model';
import { tierOf, usesTiers } from '../../core/dynasty/recruitTier';

export { TIER_STARS, tierOf, usesTiers } from '../../core/dynasty/recruitTier';

/** A rating's icon (16 px art at a whole scale). With `name` the name stands beside it; without, a tap shows it. Nothing for an unrated prospect. */
export function TierIcon({ stars, size = 2, name = false, open: open0 = false }: { stars: number; size?: 1 | 2 | 3; name?: boolean; /** Start with the name showing (stories). */ open?: boolean }) {
  const t = tierOf(stars);
  const [open, setOpen] = useState(open0);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!t) return null;
  const img = <img className="dy-tier-img" src={`/media/tiers/${t.key}.png`} width={16 * size} height={16 * size} alt="" />;
  if (name) return <span className="dy-tier dy-tier-named">{img}<span>{t.name}</span></span>;
  return (
    <button ref={ref} type="button" className="dy-tier" aria-label={t.name} title={t.name} aria-expanded={open}
      onClick={(e) => { e.stopPropagation(); setOpen((x) => !x); }}>
      {img}
      {open && <span className="dy-tier-tip" role="tooltip">{t.name}</span>}
    </button>
  );
}

/** A recruit's rating in a table cell or a line: "4★" in a 2026 dynasty; in a 1994 one the icon (with its name when `name`), nothing for an unrated prospect. */
export function Rating({ d, stars, name = false, size = 2 }: { d: Dynasty; stars: number; name?: boolean; size?: 1 | 2 | 3 }) {
  return usesTiers(d) ? <TierIcon stars={stars} name={name} size={size} /> : <>{stars}★</>;
}
