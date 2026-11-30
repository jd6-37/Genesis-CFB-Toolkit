// The fixed-palette color picker (swatches.tsx), with the 16 skin tones of the headshots: closed, and open with the
// current tone outlined.
import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { SwatchPicker } from './swatches';
import { SKIN16 } from '../core/dynasty/portrait';

const meta: Meta = { title: 'UI/Swatch picker' };
export default meta;
type S = StoryObj;

function Demo({ start }: { start: number }) {
  const [v, setV] = useState(start);
  return <SwatchPicker label="Skin tone" colors={SKIN16} value={v} onChange={setV} name={(i) => `Tone ${i + 1}`} />;
}
export const SkinTone: S = { render: () => <Demo start={6} /> };
export const Darkest: S = { render: () => <Demo start={15} /> };
