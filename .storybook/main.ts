import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  framework: { name: '@storybook/react-vite', options: {} },
  // Screen sizes in the toolbar: the handhelds the Dynasty app is made for (preview.tsx).
  addons: ['@storybook/addon-viewport'],
  core: { disableTelemetry: true },
  // The site's screenshots and clips, for the Screen stories.
  staticDirs: [{ from: '../public/media', to: '/media' }, { from: '../public/data', to: '/data' }],
  // Storybook copies the two folders above itself. Vite's own copy of all of `public` ran at the same time into the
  // same folders, and the build failed now and then when both made a folder at once ("EEXIST … media/rosters").
  // It also put the site's service worker and robots.txt into Storybook, which no story uses.
  viteFinal: (c) => ({ ...c, publicDir: false }),
};
export default config;
