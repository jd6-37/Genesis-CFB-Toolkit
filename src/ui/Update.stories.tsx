// "A new version of the app is ready" (update.tsx): the bar an open app shows under its header once a newer build
// is live. In the stories it is always shown; the buttons do nothing.
import type { Meta, StoryObj } from '@storybook/react';
import { UpdateBanner } from './update';

const meta: Meta = { title: 'UI/Update banner' };
export default meta;
type S = StoryObj;

export const Default: S = { render: () => <UpdateBanner onReload={() => {}} onHide={() => {}} /> };
