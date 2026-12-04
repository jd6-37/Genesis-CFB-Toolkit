import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { HelmetBuilder } from './HelmetBuilder';
import { scratchTeam } from './DesignerTool';
import type { CustomTeam } from '../../core/designer/team';

// The Team Designer's helmet builder (H-080) with the made-up "Alabama Tech" badge as the logo (no game art).
const meta: Meta = { title: 'Toolkit/Team Designer/Helmet builder', parameters: { viewport: { defaultViewport: 'desktop' } } };
export default meta;
type Story = StoryObj;

function Demo({ modern }: { modern?: boolean }) {
  const [team, setTeam] = useState<CustomTeam>(() => {
    const t = { ...scratchTeam([0x22a, 0x226, 0xeee], undefined, 'Alabama Tech', 'Firebirds'), city: 'Huntsville' };
    return modern ? { ...t, helmetBuild: { ...(t.helmetBuild ?? {}), style: 'modern', template: 'Five Stripe 1', shell: [232, 232, 232], mask: [100, 0, 0], parts: [[168, 0, 0], [0, 34, 100], [232, 232, 232], [0, 0, 0]], logo: 'primary', decal: { CX: 11.5, CY: 15, HR: 17, WMAX: 19, ANG: 8, SMIN: 0.85, FLIP: false }, ring: null } } : t;
  });
  return <HelmetBuilder team={team} put={(p) => setTeam((t) => ({ ...t, ...p }))} />;
}
export const Classic: Story = { render: () => <Demo /> };
export const Modern: Story = { render: () => <Demo modern /> };
export const Portal: Story = { name: 'Classic (Odin 2 Portal)', parameters: { viewport: { defaultViewport: 'portal' } }, render: () => <Demo /> };
