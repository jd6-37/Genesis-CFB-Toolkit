import type { Meta, StoryObj } from '@storybook/react';
import { DesignerTool, scratchTeam } from './DesignerTool';

// The Team Designer tab (H-080), brand Mod Toolkit. Without a ROM: the made-up "Alabama Tech" from scratch (no game art).
const meta: Meta = { title: 'Toolkit/Team Designer', parameters: { viewport: { defaultViewport: 'desktop' } } };
export default meta;
type Story = StoryObj;

const team = { ...scratchTeam([0x22a, 0x226, 0xeee], undefined, 'Alabama Tech', 'Firebirds'), city: 'Huntsville' };
const noop = () => {};
const at = (step: number) => <DesignerTool onFiles={noop} onDownload={noop} onEdit={noop} onSave={noop} initial={step ? { step, team } : undefined} />;

export const Start: Story = { render: () => at(0) };
export const NamesAndColors: Story = { render: () => at(1) };
export const LogoAndArt: Story = { render: () => at(2) };
export const LogoAndArtPortal: Story = { name: 'Logo and art (Odin 2 Portal)', parameters: { viewport: { defaultViewport: 'portal' } }, render: () => at(2) };
export const Uniforms: Story = { render: () => at(3) };
/** No ROM loaded yet: the step asks for one. */
export const ReplaceWithoutRom: Story = { render: () => at(4) };

/** In the Dynasty app (TeamsPanel.tsx): no Replace step; the last step hands the team back ("Use this team"). */
export const DynastyMode: Story = {
  name: 'In the Dynasty app (last step)',
  parameters: { viewport: { defaultViewport: 'portal' } },
  render: () => <DesignerTool onSave={noop} onUse={noop} onCancel={noop} initial={{ step: 3, team }} />,
};
