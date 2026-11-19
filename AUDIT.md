# Halve It: code audit

First audited on the `half_it_dev` branch at commit `d0d1bb2` (no code changed during the audit). **Updated after commit `43c355f`**, which fixed the quick wins; each finding below now has a status, and line references for open findings are current.

## How the app is organised

- **Client (two web views, React + SVG):**
  - `src/client/splash.tsx` is the inline post in the feed. It shows a looping demo and a "Start cutting" button, or the result card once you've played.
  - `src/client/game.tsx` is the expanded game: five shapes, one drag-cut each, then the result card (`components/Results.tsx`).
  - The client calls the server through `lib/api.ts` (`getJson`) and sends analytics through `lib/journey.ts`.
- **Server (Hono, behind a small Express front for Reddit's telemetry router):**
  - `routes/api.ts`: `GET /api/init`, `POST /api/submit`, `POST /api/share`, `POST /api/join`.
  - `routes/menu.ts`: moderator menu actions.
  - `routes/triggers.ts`: install, upgrade, post-delete and the daily cron.
- **Game loop:**
  1. Shapes are generated from the date in `src/shared/shapes.ts`, identically on client and server.
  2. The client sends all five cuts to `/api/submit` at the end of the round.
  3. The server regenerates the shapes, re-scores the cuts, saves the first submission per user, and returns rank, percentile and streak.
- **Redis** (all access in `core/store.ts` and `core/post.ts`):

  | Key | Type | Holds |
  |---|---|---|
  | `day:{date}:results` | hash | userId → result JSON |
  | `day:{date}:board` | sorted set | username → score |
  | `day:{date}:sum` | counter | running total of scores |
  | `user:{id}` | hash | streak, last day played, joined |
  | `post:{date}`, `post-date:{id}`, `thread:{id}` | strings | post and results-thread lookups |

  Player data expires after 30 days.

## Automated checks (re-run after the fixes)

| Check | Result |
|---|---|
| `tsc --build` | Passes. Now also covers the test file, via `tools/tsconfig.test.json`. |
| `npm run lint` | 0 errors, 3 warnings (`react-refresh/only-export-components` in `game.tsx` and `splash.tsx`; harmless for entry files). Now also lints the test file. |
| `npm run test:unit` | 21/21 tests pass. |
| `npm audit` | Unchanged: 14 advisories (2 high, 10 moderate, 2 low), all in development tooling (the `devvit` CLI and `eslint`). None of these packages appear in the built server or client bundles. |
| Build size | Client upload 486 KB (was 1.8 MB, before source maps were removed). |

## 1. Overall assessment

The code is in reasonable shape for a hackathon build. The most security-critical part is done correctly: identity comes from Devvit's server context, and the server regenerates the puzzle and re-scores every cut instead of trusting a client score. No secrets, `eval` or `innerHTML` were found anywhere. The main weaknesses are fairness, not data safety:
- ~~One try per shape was only enforced in the browser~~ (fixed: each cut is now saved on the server as it is made).
- **The puzzle is fully computable on the client**, so scores can be scripted.

Since the first audit, the quick wins are fixed: the retention job no longer grows over time, source maps are no longer published, tests are type-checked and linted, and the leftovers from removed features are gone. One try per shape (#1) is now enforced on the server. The feed startup cost (#4) is gone too. What's left is scriptable scores (#2), server tests beyond the cut and submit routes (#6) and minor duplication.

## 2. Findings

| # | Severity | Category | File:line | Issue | Suggested fix | Effort | Status |
|---|---|---|---|---|---|---|---|
| 1 | High | Security | `src/client/game.tsx:162-172`, `src/server/routes/api.ts:74` | "One try per shape" is only enforced in the browser. Cuts are sent to the server only after all five are made (`game.tsx:172`). A player who makes a bad cut can close the game, reopen it and get the same shapes fresh, retrying until each cut is good, then submit. This undermines the leaderboard and the "one try" rule. | Send each cut to the server as it is made, store it per user per day (with expiry), and refuse to re-score a shape that already has a stored cut. Restore progress from the server on reopen. | M | **Fixed** in `c6cebdf`: `POST /api/cut` keeps the first cut per shape (`day:<date>:shape:<i>`, 30-day expiry); `/api/submit` scores the saved cuts; reopening resumes the round. Tested in `api.test.ts`. |
| 2 | Medium | Security | `src/shared/geometry.ts:63`, `src/shared/shapes.ts` | The whole puzzle and a perfect-cut solver (`halvingCut`) ship in the client bundle, so a script can compute ideal cuts and POST them to `/api/submit` for a near-zero score. The server validates the format of cuts (`api.ts:38`, `isCut`) but can't tell a drawn cut from a computed one. | It can't be fully prevented with date-seeded puzzles. Cheap deterrents: reject totals below a plausible human floor, or keep perfect scores off the public top 3 pending review. Fix #1 first. | S | **Open** |
| 3 | Medium | Performance | `src/server/core/store.ts` (`applyRetention`) | The daily retention sweep looped over every date since launch, so its cost grew every day and with player count. | Limit the loop to the last 31 days. | S | **Fixed** in `43c355f` |
| 4 | Medium | Performance | `src/shared/silhouettes-extra.ts:41-75` (esp. `:53`) | All 37 new outlines are built when the module loads, by ray-casting 240–360 rays against every part, and `exitAlong` recomputes the polygon's centroid for every edge of every ray. Measured at about 40ms on a desktop CPU, likely 3–5× slower on phones, and it runs on **every post load in the feed** (the splash imports the generator). | Precompute the outline points at build time (a script that writes a static data file), or at least hoist the centroid out of the edge loop and build outlines lazily per name. | M | **Fixed** in `be5935b`: the server generates each day's shapes once, saves them (`puzzle:<date>`) and sends them with `/api/init`; the browser no longer loads the generator or traces outlines. Browser bundle 270KB → 245KB. |
| 5 | Medium | Quality | `tools/tsconfig.shared.json`, `eslint.config.js` | Test files were excluded from both the type check and lint. | Add a test tsconfig and lint the tests. | S | **Fixed** in `43c355f` (verified with a deliberate type error) |
| 6 | Medium | Quality | `src/server/routes/api.ts:38`, `src/server/core/store.ts:58-116` | No tests for the server-side scoring (`score()`), first-submission-wins, streak rules (consecutive days, catching up on old posts), percentile maths, or the verdict-phrase bands. Only the shape generator and geometry are tested. | Extract `score()` into `src/shared` and test it. Unit-test streak and percentile logic with a small in-memory fake of the few Redis calls used. | M | **Partly fixed**: `src/server/routes/api.test.ts` covers the cut and submit routes with an in-memory Redis fake; streaks and percentiles are still untested. |
| 7 | Low | Security | `src/server/routes/menu.ts:13, 38, 67, 80` | The testing endpoints check only that the subreddit is r/halve_it_dev, not that the caller is a moderator. The menu items are moderator-only in the config, so this relies on Reddit enforcing `forUserType` (see "Not checked"). Impact is limited to the dev subreddit. | Optionally also check the caller is a moderator server-side. | S | **Open** |
| 8 | Low | Security | `vite.config.ts` | Client source maps were published with the post. | Disable client source maps; keep the server's. | S | **Fixed** in `43c355f` |
| 9 | Low | Quality | `src/client/lib/verdict.ts:62`, `src/shared/shapes.ts:9`, `src/shared/theme.ts:21` | Three copies of the same FNV-1a string hash. | Export one `hashString` from `src/shared` and reuse it. | S | **Open** |
| 10 | Low | Quality | `src/client/components/Board.tsx:34`, `DemoBoard.tsx:19`, `Mini.tsx:4` (plus `tools/brand/promo.ts`) | The same "half-plane polygon for one side of a cut" helper is written three times in the client. | Move it to `src/shared/geometry.ts` next to `extendCut` and import it. | S | **Open** |
| 11 | Low | Quality | `src/shared/theme.ts:9-35`, `src/client/lib/theme.ts`, `game.tsx:87`, `splash.tsx:40` | The palette system is over-built for a fixed palette: 8 palettes, a `ROTATE_DAILY = false` switch, a hash, and an `applyPalette` call on every load that sets the same two colours already defined in CSS. | Keep only the house colours in CSS and delete `PALETTES`, `paletteForDate` and `applyPalette`, unless daily palettes are realistically coming back. | S | **Open** |
| 12 | Low | Quality | `src/server/routes/api.ts`, `src/client/game.tsx` | `GET /api/results` was dead: `/api/init` always includes results once played. | Remove the endpoint and the client fallback. | S | **Fixed** in `43c355f` |
| 13 | Low | Quality | `src/shared/api.ts:61, 65` | `InitResponse` carries the result twice: `result` and `results.result`. | Keep `results` and derive "has played" from it, or drop `results.result`. | S | **Open** |
| 14 | Low | Quality | `src/server/core/store.ts` | A `games` counter was written but never read. | Remove it. | S | **Fixed** in `43c355f` |
| 15 | Low | Quality | `src/server/core/store.ts` | `setPref` had a dead "turn off" branch. | Replace with `markJoined`. | S | **Fixed** in `43c355f` |
| 16 | Low | Quality | `src/client/index.css` | Leftover styles from removed features (`.chip-meta.hot`, `.versus`, `.sheet-sent`). | Delete them. | S | **Fixed** in `43c355f` |
| 17 | Low | Quality | `menu.ts`, `api.ts`, `shared/api.ts` | Wording left over from removed features (challenges in the reset toast; a "confirming" step and a "preview" that no longer exist). | Update the strings and comments. | S | **Fixed** in `43c355f` |
| 18 | Low | Quality | `package.json` | A `launch` script ran `devvit publish`, which the hackathon rules ask entrants not to do. | Remove the script. | S | **Fixed** in `3c0a7be` |
| 19 | Low | Quality | `src/shared/shapes.ts:831-910` | `v3ShapesForDate` is about 80 lines mixing four steps: dealing from the bags, assigning a slot to the silhouette, choosing families, and picking candidates under bounds. It's correct and well tested, but hard to scan. | Split into `pickDayKinds(...)` and `chooseCandidates(...)`. Careful: v3 is live from 2026-11-20, so any refactor must keep its output identical (add fingerprints first). | M | **Open** |
| 20 | Low | Quality | `src/shared/shapes.ts:442, 769-770, 787, 807`, `src/shared/silhouettes.ts:230, 245` | Several `as` type casts, against the repo's own rule (`AGENTS.md`: "Never cast typescript types"). All are safe indexing or array-literal casts, not unsafe widening. | Replace with typed helpers or tuple types where easy; otherwise leave a comment. | S | **Open** |
| 21 | Low | Quality | `src/client/components/ChallengeSheet.tsx:26` | Clipboard fallback uses the deprecated `document.execCommand('copy')`. | Keep it as a fallback; check on Reddit's iOS and Android web views whether `navigator.clipboard` works there. | S | **Open** |

## 3. Quick wins

All five quick wins from the first audit are **done**: #3 (retention sweep), #18 (`launch` script), the leftovers (#12, #14, #15, #16, #17), #5 (type-check and lint tests) and #8 (source maps).

Next best impact for effort, among what's open:

1. ~~#1, enforce one try per shape on the server.~~ Done.
2. ~~#4, precompute the outlines.~~ Done differently: the shapes are made once on the server and sent to the browser. Removes an estimated 100–200ms from every post load on phones, in the feed where speed matters most.
3. **#2, a floor on impossible scores.** A few lines once #1 is in.
4. **#9, #10, #11, #13, small tidy-ups.** One shared hash, one shared half-plane helper, the palette system reduced to the one palette, and no duplicated result field.
5. **#6, server logic tests.** The scoring and streak rules are the parts players notice when they break.

## 4. Checked and fine

- **Identity:** every route takes the user from `context.userId` and `reddit.getCurrentUsername()` on the server (`api.ts:30`); the client never sends a user ID or name.
- **Scores:**
  - **Recomputed on the server:** `/api/submit` regenerates the day's shapes from the post's own date (`context.postData`, not client input) and re-scores the cuts. Cut values are range-checked (`isCut`), and only the first submission counts (`hSetNX` in `saveResult`).
  - **Comment text comes from the server:** score comments are built from the stored result, not client text (`api.ts:95`).
- **Secrets and unsafe patterns:** no API keys, tokens, `.env` files or secrets anywhere in `src`, `tools` or config. No `eval`, `new Function`, `innerHTML` or `dangerouslySetInnerHTML`. No user-supplied text is written to Redis (only server-computed results, user IDs and usernames).
- **Expiry and cleanup:**
  - **Expiry:** all player data keys get a 30-day expiry when written, and the daily sweep now covers only the last 31 days.
  - **Deleted posts:** cleaned up by the `onPostDelete` trigger.
  - **Leaderboard and percentile:** both use bounded queries (`zRange 0..9`, `zRank`, `zCard`) rather than reading every score.
- **Animation:** the game uses `requestAnimationFrame`, not `setInterval` (`game.tsx:32-44`, `Board.tsx` halves).
- **Clean-up of listeners and timers:** animation frames are cancelled on unmount, intervals cleared (`Results.tsx`), and the `focus` listener removed (`splash.tsx`).
- **One way of calling the server:** every client call goes through `getJson` in `lib/api.ts`.
- **Bundles:**
  - **Client:** 486 KB in total, including fonts that load per character set only when needed.
  - **Server:** `dist/server/index.cjs` (2.4 MB) is server-side only and contains none of the packages flagged by `npm audit`.

## 5. Not checked / uncertain

- **Whether Reddit blocks web views from calling `/internal/*` routes** (menu actions, triggers, cron). The Devvit config schema says "Web views can only fetch from `/api/` endpoints", and those routes have no auth of their own, so this matters. I couldn't verify it against the platform, only the schema text. If it's false, the testing endpoints (#7) and the daily-post trigger could be called by anyone (only the dev-subreddit testing tools would do any harm).
- **Whether `forUserType: "moderator"` is enforced on Reddit's servers,** or only hides the menu item in the UI.
- **Real-device performance:** the 40ms outline-build figure (#4) was measured on this PC only; phone timings are an estimate.
- **Clipboard behaviour** in Reddit's iOS and Android app web views (#21).
- **Reddit's API rate limits:** whether `reddit.getCurrentUsername()` on every request, or the results-thread creation, hit any limits at scale.
- **Load under real traffic:** no load testing was done. The Redis access patterns were reviewed by reading the code only.
- **Runtime parts:** the `@devvit/analytics` telemetry router and the Express front were not audited beyond how they're wired in `src/server/index.ts`.
