import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { PixelEditor, type PixelTool } from './pixelEditor';
import { Segments } from './index';

// The Team Designer's pixel editor (H-080). A made-up 48 × 48 badge in a 4-color palette; draw with the mouse or a
// finger, or Tab to the canvas and use the arrow keys and Space.
const meta: Meta = { title: 'PixelEditor', parameters: { viewport: { defaultViewport: 'desktop' } } };
export default meta;
type Story = StoryObj;

const COLORS = ['transparent', '#922', '#eee', '#226', '#cc4'];
function badge() {
  const w = 48, h = 48, px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - 23.5, y - 23.5);
    if (d < 22) px[y * w + x] = d > 19 ? 2 : d > 17 ? 3 : 1;
  }
  return px;
}

function Demo({ zoom, start }: { zoom: number; start: Uint8Array }) {
  const [px, setPx] = useState(start);
  const [tool, setTool] = useState<PixelTool>('pencil');
  const [color, setColor] = useState(4);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Segments label="Tool" value={tool} onChange={setTool} options={[{ value: 'pencil', label: 'Pencil' }, { value: 'fill', label: 'Fill' }, { value: 'erase', label: 'Eraser' }, { value: 'pick', label: 'Pick color' }]} />
      <Segments label="Color" value={String(color)} onChange={(v) => setColor(+v)} options={[1, 2, 3, 4].map((i) => ({ value: String(i), label: `Color ${i}` }))} />
      <PixelEditor w={48} h={48} px={px} colors={COLORS} color={color} tool={tool} zoom={zoom} label="Logo" onChange={setPx} onPick={(i) => { setColor(i || color); setTool('pencil'); }} />
    </div>
  );
}

/** A badge to draw on. */
export const Default: Story = { render: () => <Demo zoom={9} start={badge()} /> };
/** Empty, at a handheld's zoom. */
export const Empty: Story = { parameters: { viewport: { defaultViewport: 'portal' } }, render: () => <Demo zoom={6} start={new Uint8Array(48 * 48)} /> };
