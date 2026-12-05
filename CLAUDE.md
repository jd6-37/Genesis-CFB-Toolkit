# Working on this repo

Read this before changing anything. More than one person or Claude session may be working on this repo at the same time, and `main` deploys straight to the live site, https://bw95mod.com. These rules keep work from colliding and keep the site working.

## One working copy per session

- Two sessions must never share a working copy: when one switches branches, the other's files change underneath it.
- Claude sessions work in their own clone in their own workspace (a cloud session clones the repo into its container) and push their branch to GitHub.
- The owner's clone on his Mac (`Bill-Walsh-95-Modding/Genesis-CFB-Toolkit`) is his. Don't edit, commit or switch branches there unless he asks.
- If a session does need to work on the Mac, it uses its own git worktree next to the owner's clone, never the clone itself:
  ```sh
  git fetch origin
  git worktree add -b feature/rosters-tab ../Genesis-CFB-Toolkit-rosters origin/main
  ```

## Branches and pull requests

- Never commit to `main` directly. Start every feature or fix on its own branch from an up-to-date `main`:
  ```sh
  git switch main && git pull
  git switch -c feature/rosters-tab
  ```
- Branch names: `feature/…`, `fix/…` or `docs/…`, short and lowercase.
- One branch per piece of work, and keep it short-lived. Before pushing, bring it up to date with `main`:
  ```sh
  git fetch origin && git rebase origin/main
  ```
- Push the branch and open a pull request into `main`. Vercel builds a preview URL for every branch, so test there before merging.
- The owner (jd6-37) merges pull requests, or tells a Claude session to. Delete the branch after the merge.
- The owner also edits on GitHub, so always pull before starting.

## Shared files

- Every tool touches `src/App.tsx`, `src/styles.css`, `README.md` and `package.json`. The website is `src/site/` (`docs/site.md`): a manual chapter or an Insights post is one new file there. Keep changes to these small, and put a tool's own code in its own files (for example `src/tools/rosters/` and `src/core/rosters*.ts`).
- If two branches change the same lines, resolve the conflict so that both changes survive. Never drop someone else's change to make a merge go through; ask if it's unclear.
- `package-lock.json`: if a rebase conflicts there, take `main`'s version and run `npm install` again instead of editing it by hand.

## Before opening a pull request

- `npm run build` passes (type check and build).
- If the change touches ROM building (`src/core/`), rebuild a known swap with the CLI (see the README) and compare the SHA-1 with the one from before the change. The bytes must only change when the change is meant to change them.
- If the change touches Team Swap (`src/core/build.ts`, `src/core/walsh.ts`, `src/core/celebration.ts`), `npm run test:swap -- BW95 CF97 ELEVATED_2026` passes (the last is optional: the Elevated 2026 Season Edition v1.1.0, the 36-team one whose teams Team Swap swapped; Team Swap doesn't take v2.0.0's 138-team edition).
- If the change touches the Team Designer (`src/core/designer/`, `src/tools/designer/`), `npm run test:designer -- BW95 CF97 ELEVATED_2026 ELEVATED_1994` passes (the last two are optional: the 138-team 2026 and the 1994 Season Editions, v2.2.0-rc.26 or later). Teams that come and go in a dynasty (`src/core/dynasty/programs.ts`): `npm run test:programs -- ELEVATED_2026_138` and `npm run test:programs-long -- ELEVATED_2026_138` (six seasons with the coaching carousel; also with the 1994 edition), and `npm run test:programs-pages -- ELEVATED_2026_138` (every Dynasty page rendered for a dynasty where teams came and went; also with the 1994 edition).
- If the change touches the Walsh Report editor (`src/core/walsh.ts`, `src/core/walshReports.ts`, `src/tools/walsh/`), `npm run test:walsh -- BW95 CF97 ELEVATED_2026` passes (the last is optional, v1.1.0's 2026 edition).
- If the change touches the controller layer (`src/core/pad.ts`, `src/ui/pad.tsx`), `npm run test:pad` passes, and the app is checked with a (fake) controller at 960×540.
- If the change touches the Dynasty app (`src/core/dynasty/`, `src/tools/dynasty/`), `npm run test:dynasty -- ELEVATED_2026_138_DYNASTY SAVE.srm` passes, and `npm run test:dynasty94 -- ELEVATED_1994 SAVE.srm [PRE_BOWLS.srm] [REAL.srm]` for the 1994 Season Edition (v2.0.1-test29 or later, v2.2.0-rc.17 or later to check the bowl tables; a save of it with a season started; the optional third, the same season with the bowl week set and not played, checks the bowl picture against the game; the optional fourth, a season on the Real schedule of v2.2.0-rc.20 or later, checks the games against I-AA opponents). Starting a dynasty (`src/core/dynasty/setup.ts`, `src/tools/dynasty/SetupPage.tsx`, `GetStarted.tsx`): `npm run test:setup -- ELEVATED_2026 ELEVATED_1994 PLAIN_SAVE_2026`. Upgrading (`src/core/dynasty/upgrade.ts`, `Upgrade.tsx`): `npm run test:upgrade -- OLD_ROM NEW_ROM SAVE`. The playoff bracket (`src/core/dynasty/bracket.ts`): `npm run test:bracket -- ELEVATED_2026_138 SAVE.srm...` with finished seasons' saves. The awards (`src/core/dynasty/awards.ts`): `npm run test:awards -- ROM SAVE...` with one season's saves in week order, through the conference championships and on.
- If the change touches the Rosters tool (`src/core/roster*.ts`, `src/tools/rosters/`), `npm run test:rosters -- BW95 CF96 CF97` passes (paths to the three ROMs; zips work; add the 138-team 2026 Season Edition v2.0.0 as a fourth to test it too).
- If the change touches the v8 conversion or numbers (`src/core/ratingsV8.ts`, `src/core/rosterCfb27.ts`), `npm run test:v8 -- ELEVATED_2026_138 ratings26_v8.json` passes (2026 test60 or later).
- If the change touches the manifest or the save reader (`src/core/manifest.ts`, `src/core/dynasty/save.ts`), `npm run test:manifest -- ELEVATED_ROM SAVE.srm` passes on the newest 2026 and 1994 mainlines.
- If the change touches the Season tool (`src/core/season*.ts`, `src/tools/season/`), `npm run test:season -- BW95 CF97` passes (add the 138-team 2026 Season Edition v2.0.0 as a third to test its Season tab too).
- If the change touches the Teams tool (`src/core/styles.ts`, `src/core/teamRatings.ts`, `src/tools/styles/`), `npm run test:styles -- BW95 CF97` and `npm run test:teams -- BW95 CF97 ELEVATED ELEVATED_2026 [ELEVATED_2026_138]` pass (the two Elevated v1.1.0 editions; add the 138-team 2026 Season Edition v2.0.0 as a fifth to test it too).
- If the change touches the alternate uniforms (`src/core/kits.ts`, `src/core/dynasty/kit.ts`, `src/tools/styles/KitEditor.tsx`), `npm run test:kits -- ELEVATED_2026_138` passes (v2.0.1-test14 or later), and `npm run test:kits -- ELEVATED_1994` for the 107-team 1994 Season Edition (test14 or later).
- If the change touches the Patch tab (`src/core/bps.ts`, `src/core/patches.ts`, `src/tools/patch/`), `npm run test:patch -- BW95 path/to/Bill-Walsh-CFB-95-Elevated CF97` passes.
- Saved files keep loading: swap files written by earlier versions must still open (see `isSwapFile` in `src/core/build.ts`). Any new file format gets an `app`, `tool` and `version` field from the start.
- ROM space: every area the app writes must be checked as free first, and every piece of code it patches as unchanged (like `swapProblems` in `src/core/build.ts`), because the tools also take modded ROMs. New areas must not overlap the areas the README lists or those used by Bill Walsh College Football '95 Elevated (formerly Rebalanced).
- No ROMs, ROM data or game art in the repo. Everything is read from the user's own ROMs in the browser. The exceptions: the website's screenshots, GIFs and short clips of the mod under `public/media` (owner, 2026-11-14), and the Rosters section's rosters and logos, `public/data/rosters` and `public/media/rosters`, made by `npm run site:rosters` (owner, 2026-11-19; `docs/site.md`), and the sample dynasty, `public/data/sample-dynasty.snap`, a dynasty snapshot shown at `/dynasty/sample` (owner, 2026-11-19; `docs/dynasty.md`), and the Team Designer's blank helmet bases and their stripe templates (owner, 2026-12-04; H-080).
- Update the README when anything a user sees changes, and the site's manual (`src/site/manual/`) when a control, screen or mode of the game changes.
- If the change touches the website (`src/site/`, `index.html`, `vercel.json`, `src/appNav.ts`), `npm run build` writes every page (the count is printed), and the pages, `/toolkit` and `/dynasty` are checked in the browser at phone and desktop width.
- Follow the design system (`docs/design-system.md`): build UI from the components in `src/ui`, use only its tokens for colors and sizes, and run `npm run lint:design`.
- Storybook first and last (owner, 2026-11-22): **before** building UI, look in Storybook (`npm run storybook`, or the stories in `src/ui/*.stories.tsx`) for a component that fits and use it; **after**, every new or changed component has a story that shows its states, checked in Dynasty light, Dynasty dark and Mod Toolkit (toolbar) at the Odin 2 Portal (960×540), Retroid Pocket Nova (640×480), phone and desktop sizes (viewport menu), and `npm run build-storybook` passes.
- Handhelds first (owner, 2026-11-22): the Dynasty app is made for the Odin 2 Portal and the Retroid Pocket Nova as much as for desktops: touch targets of 44 px, everything reachable with a controller (`src/ui/pad.tsx`), light and dark designed both (the user picks; never one by default).
- Design mobile-first, always: base styles for a phone, then `min-width` media queries for wider screens. Check every page at phone width.
- US English spelling everywhere: code, UI labels, file names, docs ("color", "catalog").

## Commits

- Small commits with a message that says what changed and why.
- Claude sessions end each commit message with the attribution lines the session gives them.
- Claude sessions also record each step and decision in the project notes of the claude.ai project "Bill Walsh 95 Genesis modding" (`claude/bw95-swap-webapp-notes.md` for the app and the Patch tab, `claude/bw95-roster-editor-notes.md` for rosters, `claude/bw95-season-schedule-notes.md` for the Season tool, `claude/bw95-offense-styles-notes.md`, `claude/bw95-defense-styles-notes.md` and `claude/bw95-team-ratings-notes.md` for the Teams tool, `claude/bw95-design-system-notes.md` for the design system, `claude/bw95-alt-uniforms-app-notes.md` for the alternate uniforms, `claude/bw95-website-notes.md` for the website).
