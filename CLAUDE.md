# CLAUDE.md

Guidance for AI coding agents working in this repository. Follow it unless the user explicitly says otherwise in the current task.

## Project overview

**Halve It** is a daily puzzle game for Reddit, built on Devvit Web for Reddit's "Game of the Day" hackathon (submissions close **8 December 2026, 6 pm PT**). Every day everyone gets the same five shapes and one straight cut for each; the score is how far off 50/50 they were. Judges score **Delightful UX, Polish, Reddit-y and Daily Content**, and Polish explicitly includes compliance with the Devvit Rules. What matters most: a fair, well-calibrated puzzle; a polished, uncluttered UI that fits without scrolling; and never breaking a puzzle people have already played.

- **Stack:** TypeScript, React 19, Vite 8, Devvit Web 0.15.3, Hono for routes (Express sits in front only for Reddit's Journeys telemetry router), Devvit Redis, Vitest, Node 26.
- **Package manager:** npm.
- **Key directories:**
  - `src/client/` — the web views. `splash.tsx` is the inline post in the feed; `game.tsx` is the expanded game; `create.tsx` is the drawing screen for player challenges (also shown inside the game after a round). Components in `components/`, small client helpers in `lib/`.
  - `src/server/` — `index.ts` wires routes; `routes/api.ts` (client calls under `/api`), `routes/menu.ts` and `routes/triggers.ts` (under `/internal`); `core/post.ts` (daily posts, results thread) and `core/store.ts` (all Redis access).
  - `src/shared/` — code used by both: `geometry.ts`, `shapes.ts` (the daily generator), `outlines.ts` + `outlines.json` (the outline pool and its daily schedule, server only), `quality.ts` (`fit` and the fairness check), `drawing.ts` (turning a player's loops into a fair shape: closed, merged, outer outline only; used by the drawing screen and re-run on the server), `trace.ts` (outer outlines of a filled grid, also used by the outline tools), `silhouettes.ts` and `silhouettes-extra.ts` (older generators), `random.ts`, `api.ts` (types and formatting).
  - `tools/` — `preview.config.ts` (local preview with fake data), `dev-config.mjs` + `testing-menu.json` (dev-only menu items), `brand/` (icon, banner, catalog tile and flair emoji generators, sharing the Neon look in `neon.ts`; `featuring.ts` draws the catalog video frame by frame on a canvas, encoded in Chrome with WebCodecs and kept under Reddit's 3 MB limit, plus a GIF of it as the fallback), `silhouettes/` (builds `outlines.json` from Natural Earth and Noto Emoji; needs Chrome and playwright-core from the scratchpad).
  - `assets/brand/` — icon, banner, catalog art and video; `emoji/` holds the subreddit's custom emoji for badge flair, uploaded by hand in mod tools.

## Commands

Run these yourself before telling the user a task is done. Fix anything that fails.

```bash
npm install
npm run test:types      # tsc --build
npm run lint            # eslint; the 3 existing react-refresh warnings are known and harmless
npm run test:unit       # vitest (src only)
npm run test:unit -- src/shared/shapes.test.ts   # a single file
npm run build           # vite build
npm run preview:local   # local preview with fake data at http://localhost:5199
npm run dev             # playtest on r/halve_it_dev (generates devvit.dev.json first)
```

- In the Bash tool, Node isn't on the PATH by default: prefix commands with `export PATH="/c/Program Files/nodejs:$PATH";`.
- Preview scenarios: `splash.html` or `game.html` with `?state=fresh`, `?state=partway` (two shapes already cut), `?state=podium` (a last cut away from the top three), `?state=played`, `?state=huge` (a million-player leaderboard) or `?state=challenge` (a player's challenge post); `create.html` is the drawing screen.
- Shipping to the public subreddit: `npx devvit upload --bump patch` then `npx devvit install halve_it halve-it@latest`.

## How to work

1. **Understand before changing.** Read the relevant code and look for existing patterns, utilities, and tests before writing anything new.
2. **Questions are not instructions.** If the user is asking ("why…?", "what if…?", "do not do anything yet"), answer and recommend; don't change code.
3. **Plan first for anything non-trivial.** For new features, design changes, or edits across several files, state the approach and the files you will touch. Small, clearly requested fixes can go ahead.
4. **Make small, scoped changes.** Do only what the task asks. Don't refactor, rename, reformat, or "improve" unrelated code. If you spot something worth fixing, mention it instead of doing it.
5. **Verify.** Run typecheck, lint and tests. For anything visual, also check it in the local preview (see "UI changes" below). A task isn't done until these pass.
6. **Report honestly.** Summarize what changed and why, and flag anything you're unsure about, anything you couldn't verify (especially behaviour only visible on Reddit itself), and any shortcuts you took. Don't present guesses about Reddit's platform or rules as facts; say when something is unverified.

## Code standards

### Simplicity
- Prefer the simplest solution that fully solves the problem. No speculative abstractions, config options, or extension points "for later".
- No new layers (factories, managers, wrappers, base classes) unless there are already at least two real uses.
- Delete dead code instead of commenting it out. When removing a feature, remove its server routes, types, styles and README mentions too.
- Keep functions short and focused. If a function needs a comment to explain what each section does, split it.

### Reuse and consistency
- Search for existing helpers before writing new ones. Do not create near-duplicates of existing functions.
- Match the conventions already in the surrounding code (naming, file layout, error handling, imports), even where you'd personally choose differently.
- One way to do each thing: Redis access goes through `src/server/core/store.ts` or `core/post.ts`; client fetches go through `lib/api.ts`; analytics through `lib/journey.ts`; moderator reports through `lib/report.ts`.
- From the Devvit template's rules: prefer type aliases over interfaces, named exports over default exports, and avoid type casts.

### Dependencies
- Do not add new dependencies without asking first. Say what it's for and why existing code or the standard library isn't enough.
- Throwaway tooling (screenshots, video encoding) belongs in the scratchpad, not in `package.json`.

### Error handling
- Handle errors that can realistically happen; don't add defensive checks for states the types or invariants already rule out.
- Never swallow errors silently. Either handle them meaningfully or let them propagate; on the server, `console.error` with context before returning a friendly message.
- Error messages should say what failed and include relevant context (IDs, inputs), never secrets.

### Naming and comments
- Use descriptive names that say what something is or does. Avoid `data`, `info`, `temp`, `helper`, `utils2`, `handleStuff`.
- Comments explain *why*, not *what*. Don't add comments that restate the code.
- Don't leave TODOs without context. If you leave one, say what's missing and why.

### Types
- No `any` or untyped escapes unless unavoidable. If you use one, add a comment explaining why.
- Model the domain with precise types rather than loose strings and optional fields everywhere. Shared request and response types live in `src/shared/api.ts`.

## Testing

- New behaviour needs tests. Bug fixes need a test that fails without the fix.
- Test behaviour through public interfaces, not implementation details.
- **Never weaken a test to make it pass**: don't delete assertions, loosen expectations, add `.skip`, or mock out the thing under test. If a test seems wrong, stop and explain why instead of changing it. If a threshold genuinely needs to move (e.g. after a deliberate change to the difficulty measure), say so explicitly and explain why.
- Don't mock what you don't need to. Prefer real implementations or simple fakes.
- Keep tests readable: clear arrange / act / assert, descriptive test names.

## Things you must not do

- Don't commit secrets, credentials, or `.env` files.
- Don't modify generated files (`devvit.dev.json`, `dist/`), lockfiles (except via npm), or the frozen generators and lists described below.
- Don't disable lint rules, type checks, or CI steps to get something passing.
- Don't change public APIs, Redis key formats, or config formats without calling it out explicitly.
- Don't make claims about code you haven't read, tests you haven't run, or screens you haven't looked at.
- **Never publish the app** (`npm run launch`, `devvit publish`). The hackathon rules ask entrants not to submit for review.

## Git

- Work happens on the `half_it_dev` branch. Keep commits focused: one logical change per commit.
- Commit messages: imperative mood, short subject line (≤ 72 chars), body explains *why* if it isn't obvious.
- Don't push or open PRs unless asked.

## Project-specific notes

### Puzzles already played must never change
- Shapes are generated from the date on the server, saved the first time a date is needed (`puzzle:<date>` in Redis, kept without expiry; it is not player data) and sent to the browser with `/api/init`. The browser never runs the generator. A saved day can no longer change, but days not yet saved (on either subreddit) are still generated from the code, so any change to a generator's code, random-number order, builders or silhouette lists **changes past puzzles** and breaks saved results.
- `shapesForDate` dispatches by date: the legacy generator (up to 2026-11-17), v2 (up to 2026-11-19), v3 (up to 2026-11-22) and v4 (from 2026-11-23: five outlines a day from `outlines.json`, one per category, no same-day look-alikes, none back within 30 days). The older generators, `CLASSIC_SILHOUETTES` (order included), `difficulty`, existing builders' random-number use, **`outlines.json` (contents and order) and the schedule in `outlines.ts`** are **frozen**. To change how puzzles are made, add a new generator version gated to a future date.
- The fingerprint test in `shapes.test.ts` must keep passing. When a puzzle date has been played under a new version, add its fingerprint.
- New outlines or shape families must: pass `isWellFormed` (outlines with `OUTLINE_QUALITY`), be rendered and checked by eye in a gallery (`tools/silhouettes/gallery.ts`), and be simulated over ~3,000 days to confirm ordering (easy to hard) and the variety rules (one per category a day, no look-alikes, none back within 30 days).
- Outline sources need licences that allow this use, credited in `THIRD_PARTY_NOTICES.md` and the README. No brand logos, weapons, drugs, death or religious items.

### Player challenges
- Players draw five shapes and post them as a challenge (`POST /api/challenge`), from their own account (`runAs: 'USER'` with `userGeneratedContent`). Every shape is rebuilt from its loops on the server with `drawingFromLoops`; one challenge per player per day. The player gives each game a title (`cleanTitle`, up to `MAX_TITLE_LENGTH`), which leads the game card and the post title and is sent in `userGeneratedContent` for Reddit's safety checks.
- A challenge post carries `postData.kind = 'challenge'`. Its results live under `challenge:<postId>` (daily ones under `day:<date>`), never touch streaks, and the challenge itself expires 30 days after posting. Reports (`POST /api/report`) count once per player; from the 4th on, each goes to the mod queue (`reddit.report`). The app never removes a challenge itself.

### Two subreddits
- **r/halve_it** is the public demo the judges see. It only changes when a version is uploaded and installed. Ship there as the last step of a finished, verified change, and say which version went out.
- **r/halve_it_dev** is the playtest. `npm run dev` reinstalls on every save. If the playtest crashes (e.g. a file watcher `EBUSY`), restart it.
- `devvit.json` is the production config. Moderator testing tools live in `tools/testing-menu.json`, are added only to the generated `devvit.dev.json`, and are refused server-side outside r/halve_it_dev. Never add them to `devvit.json`.

### Devvit Rules (judged under Polish)
- The app never messages users.
- Score comments are posted **as the user**, as replies to the pinned results thread, and only from an explicit button.
- Joining the community is a separate, explicit button and never gates play.
- Any Redis key holding player data must expire (`RETENTION_SECONDS`, 30 days); deleted posts are cleaned up by the `onPostDelete` trigger. Check new keys against this.
- No Reddit branding (no Snoo, no Reddit logo), no links off Reddit, and keep the README accurate. It is the app listing text, and the rules require it to describe the app, who it's for, and how to set it up (≤ 1,000-word summary).

### UI changes
- Don't produce generic-looking UI. The look is "Neon workshop": an indigo-violet background with vivid drifting glows, navy glass panels with a lit top edge, a deep indigo cutting mat, and the sand & periwinkle paper halves (`--paper-a` and `--paper-b`). Use the design tokens in `src/client/index.css` (`:root`): cyan-to-blue (`--act-*`) for actions, magenta-to-violet (`--reward-*`) for rewards. Outfit is the display font and Manrope the body font. Reuse existing components (`Board`, `Mini`, `Logo`, buttons `.cta` for the main action and `.paper-btn` for glass secondary ones).
- Nothing may require scrolling. Check every visual change in the local preview at **700×512 and 390×520** (the inline post) and **700×600 and 390×760** (the expanded game), and confirm the bottom line (countdown and report link) is fully on screen.
- Keep active play free of secondary actions. Keep copy short; the line under the score must fit in at most two lines on a phone.
- Don't animate SVG shapes with CSS transforms (browsers blur them mid-animation); redraw the vectors or use SVG animation, as `Board` and `DemoBoard` do. Respect `prefers-reduced-motion`.
- Look at your screenshots before claiming a visual change works.

### Analytics and platform behaviour
- Journeys events go through `src/client/lib/journey.ts`. Reddit drops them for playtest versions and for apps not yet on its allowlist; "Telemetry event dropped" in the playtest log is expected.
- `localStorage` is used only as a convenience (the inline post's view cache) and every access is wrapped in try/catch.
