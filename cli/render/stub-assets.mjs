// The ES-module side of stub-assets.cjs.
import { register } from 'node:module';
register(new URL('./stub-assets-hooks.mjs', import.meta.url));
