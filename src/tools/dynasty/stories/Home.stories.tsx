// The front page on the sample dynasty: the ticker, the headlines and the side column. After the last game of a
// season the ticker also has the way to the offseason (its own row on phones).
import type { Meta, StoryObj } from '@storybook/react';
import { Home } from '../pages';
import { DynastyStory } from './sampleDynasty';

const meta: Meta = { title: 'Dynasty/Home' };
export default meta;
type S = StoryObj;

const dark = (g: Record<string, unknown>) => g.theme === 'dark';
export const Default: S = { render: (_, c) => <DynastyStory stage="season" dark={dark(c.globals)}>{() => <Home />}</DynastyStory> };
