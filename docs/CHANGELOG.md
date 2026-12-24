# Changelog

All notable changes to `cricket-live-devvit` are documented in this file.

## [0.10.4] - 2026-12-23
### Added
- **Punchline Arena Policy Pages (`vercel-api/public/`):** Added `/punchline-terms` (`punchline-terms.html`) and `/punchline-privacy` (`punchline-privacy.html`) for `punchline-arena` Devvit public publish compliance.

## [0.10.3] - 2026-12-23
### Fixed (v0.1.14 Review Compliance)
- **Removed Proxy Domain (`devvit.json`):** Removed `creasepulse-api.vercel.app` from `permissions.http.domains` so only direct cricket API providers (`api.cricapi.com`, `api.bigballsdata.com`) are requested.
- **Removed Build-Time Secret Injection (`vite.server.config.ts`, `FeedSyncService.ts`):** Removed `define` injection of `process.env.CRICAPI_KEY` / `CRICAPI_BASE_URL` from the server bundle; `FeedSyncService.getAdapter()` now reads `cricketApiKey` and `cricketApiBaseUrl` exclusively from Devvit `settings.get()`.
- **MVP Roster Validation (`DugoutService.ts`):** Validated `playerName` against `squadA`/`squadB` on the server in `voteMvp`.
- **README (`README.md`):** Removed references to `sourceIgnores`-excluded `docs/` files and documented `cricketApiKey`, `cricketApiBaseUrl`, and Mod Controls.

## [0.10.2] - 2026-12-23
### Added (Big Ball Sports API Support)
- **ExternalApiAdapter (`src/server/adapters/ExternalApiAdapter.ts`):** Added support for Big Ball Sports API (`https://api.bigballsdata.com/v1/cricket/matches/{id}/state`) with `x-api-key` header auth and live state normalization (`innings_number`, `batting_team`, `runs_scored`, `wickets_fallen`, `overs_bowled`, `target`, `dls_target`, `required_run_rate`, `result_method`).
- **Config & Tests:** Added `api.bigballsdata.com` to `devvit.json` (`permissions.http.domains`) and unit tests in `tests/external-adapter.test.ts`.

## [0.10.1] - 2026-12-23
### Fixed (Inline Scroll Trap & Public Publish Readiness)
- **Inline View Fixed Height (`src/client/App.tsx`):** Replaced `min-h-screen ... overflow-y-auto` on the inline `<main>` container with `h-screen ... overflow-hidden` and constrained the inner content wrapper (`min-h-0 flex-1 overflow-hidden`) with `shrink-0` on the `Open Full Match Arena` CTA button so inline posts never scroll.
- **Policy Pages (`vercel-api/`):** Added `/terms` (`vercel-api/public/terms.html`) and `/privacy` (`vercel-api/public/privacy.html`) with `cleanUrls: true` in `vercel-api/vercel.json` for Devvit public publish compliance.

## [0.10.0] - 2026-12-23
### Added & Changed (Completed Match UX, Standout Performers & Cron Active Index)
- **Completed Match UX:** Added `computeMatchResultSummary` and `getStandoutPlayers` in `src/shared/formats.ts` and new `StandoutPlayersCard.tsx` (`POTM` badge + `RatingBadge` for top performers). `App.tsx` now defaults completed matches to the `scorecard` tab and shows `StandoutPlayersCard` inline/expanded instead of live cheer/win-probability bars; `ScoreboardHeader.tsx` and `LiveTab.tsx` refine completed-match display.
- **Auto-Complete Chase:** Updated `MatchService.applyScorePatch` to automatically mark `LIVE` 2nd-innings chases as `COMPLETED` once `runs >= target`, populating `resultText` from `computeMatchResultSummary` when missing.
- **Centralized Commentary Badges:** Widened `CommentaryEntry.event` to `string` (`src/shared/types.ts`) and added ball-by-ball outcome lookup (`over.ball -> label`) in `vercel-api/api/matches/[id].ts` so commentary entries show normalized delivery badges.
- **Momentum Sync & Broadcast:** Added optional `momentum?: OverSummary[]` to `MatchState` and `SCORE_UPDATE` Realtime payloads; updated `ExternalApiAdapter.ts`, `MatchService.ts`, and `App.tsx` to merge and broadcast per-innings momentum updates from external feeds.
- **Cron Active-Index Backfill Guard:** Added `events:active:backfilled` Redis sentinel in `FeedSyncService.ts` so the legacy `events:index` backfill runs only once and skips `COMPLETED` matches.
- **Tests:** Expanded `tests/formats.test.ts` with tests for result summaries and standout player ranking.

## [0.9.1] - 2026-12-22
### Added & Fixed (MVP Stats, Word Ratings & Striker Matching)
- **Player Word Ratings:** Added `PlayerRating`, `PlayerRatingTier`, and format-aware `computePlayerRating` in `src/shared/formats.ts` (`On Fire`, `Standout`, `Solid`, `Quiet`, `Dull`) plus `RatingBadge.tsx`.
- **MVP & Scorecard Integration:** Added batting/bowling stat lines and word ratings to `FanDugoutTab.tsx` and `ScorecardTab.tsx`.
- **Striker Matching Fix:** Updated `vercel-api/api/matches/[id].ts` (`parseCrexHtml`) to match parsed batters against `sv3.p[0]` (striker) and `sv3.p[1]` (non-striker) with starred fallback, preventing swapped striker/non-striker display.
- **Tests:** Added unit tests for `computePlayerRating` in `tests/formats.test.ts`.

## [0.9.0] - 2026-12-22
### Changed (Match Score Architecture Overhaul)
- **Split Redis & Realtime State:** Separated `match:{matchId}:ticker` (`LiveTickerState`) from `match:{matchId}:scorecards`, `match:{matchId}:commentary`, and per-innings `match:{matchId}:momentum`. `SCORE_UPDATE` Realtime events now broadcast compact ticker + delta payloads instead of full scorecards and 40-item commentary arrays; added `GET /api/match/scorecards` for out-of-band scorecard refreshes.
- **Canonical Overs & Multi-Innings Support:** Added `ballsBowled` (`oversToBalls`, `formatOvers`), `inningsSummaries`, `recentBallEvents` (`BallEvent`), and `innings: number` (supporting 1–4 innings for Test matches) across `src/shared/types.ts`, `src/shared/formats.ts`, `MatchService.ts`, `ScoreboardHeader.tsx`, `ScorecardTab.tsx`, and `LiveTab.tsx`.
- **Per-Innings Momentum:** Keyed `OverSummary` by `(innings, over)` in `MatchService.applyScorePatch` and filtered `LiveTab.tsx` by active innings so 2nd-innings overs no longer overwrite 1st-innings bars.
- **Feed Sync & Mod Controls:** Added `events:active` Redis index with bounded parallel batching in `FeedSyncService.syncAllActiveMatches()`, added `bypassCache` for manual mod `syncNow` requests in `ExternalApiAdapter.ts`, and restored collapsible Manual Score Override controls in `ModControlDrawer.tsx`.
- **Win Probability Bar:** Added `WinProbability` type, `computeWinProbability` model in `src/shared/formats.ts` (with `FEED` override support in `ExternalApiAdapter.ts`), and a live two-tone Win Probability bar in `ScoreboardHeader.tsx`.
- **Tests & Guards:** Added monotonic `version` on `LiveTickerState` (checked in `App.tsx` to drop out-of-order Realtime events), synced legacy `striker`/`nonStriker`/`bowler` strings from structured stats in `applyScorePatch`, updated `vercel-api/api/matches/[id].ts` to emit `recentBallEvents` and per-innings `momentum`, and added `tests/match-state.test.ts` + `tests/poll-service.test.ts`.

## [0.8.0] - 2026-12-22
### Added (Cricket Domain UX & Accessibility Audit Fixes)
- Extended `MatchState` in `src/shared/types.ts` with `firstInningsScore`, `scheduledStart`, `resultText`, structured `strikerStats`/`nonStrikerStats`/`bowlerStats`, `scorecards` (`InningsScorecard[]`), and `commentary` (`CommentaryEntry[]`).
- Added `computeChaseEquation` and `computeMatchTension` helpers in `src/shared/formats.ts` (e.g., `"Need 34 off 18 balls"`, `"RRR Rising"`, `"Death Overs"`).
- Upgraded `ScoreboardHeader.tsx` with lifecycle-aware views for `UPCOMING` (waiting for toss / scheduled start), `INNINGS_BREAK`, `COMPLETED` (result banner), full team names, 1st-innings score context, on-strike indicator, chase equation, and tension badges.
- Added `ScorecardTab.tsx` with 1st/2nd innings switcher, full batting/bowling tables, Fall of Wickets, squads fallback, and live commentary & tension feed.
- Updated `ExternalApiAdapter.ts` to populate `firstInningsScore` and `resultText` when available.

### Fixed (UI/UX & Accessibility)
- Replaced `overflow-hidden` with `min-h-screen overflow-y-auto` in inline mode (`App.tsx`) and hid secondary pills in `compact` header so the CTA never clips.
- Deduplicated the Cheer Bar + Reactions block in `App.tsx` and removed the redundant cheer card from `FanDugoutTab.tsx` (now groups MVP candidates by team).
- Converted `ModControlDrawer.tsx` into an accessible modal dialog (`role="dialog"`, `aria-modal="true"`, Escape to close) with `aria-label`s on all controls and inputs for `firstInningsScore`, `scheduledStart`, and `resultText`.
- Added `role="tablist"`/`role="tab"`/`aria-selected`, `aria-pressed`, `role="status"` live toast, error rollback + Retry button, WCAG AA contrast (`text-slate-400`), >=36-40px touch targets, and `prefers-reduced-motion` support (`index.css`).

## [0.7.2] - 2026-12-22
### Changed
- Assigned clean production domain `creasepulse-api.vercel.app` and updated `devvit.json` (`permissions.http.domains`) and `.env.example`.

## [0.7.1] - 2026-12-22
### Added
- Deployed CreasePulse API to `https://cricket-live-devvit-vercel-api.vercel.app` and added `cricket-live-devvit-vercel-api.vercel.app` to `devvit.json` `permissions.http.domains`.

## [0.7.0] - 2026-12-22
### Added
- Built standalone `vercel-api/` serverless cricket proxy (`api/matches/[id].ts`, `vercel.json`, `README.md`) normalizing CricAPI `match_info` + `match_scorecard` into CreasePulse JSON with Edge caching.
- Extended `MatchState` and `ScoreboardHeader` with **Toss** pill, **Powerplay / Phase** badge (`getMatchPhaseLabel`), **Partnership** pill, and structured batter/bowler cards.
- Added `maybeAutoLaunchPoll` in `FeedSyncService.ts` to auto-launch contextual Live Polls at Powerplay, Middle Overs, Death Overs, and Innings Break.
- Added unit tests for `getMatchPhaseLabel` and `toss`/`powerplay`/`partnership` parsing.

## [0.6.1] - 2026-12-22
### Changed
- Moved `CRICAPI_KEY` and `CRICAPI_BASE_URL` to `.env` environment variables (injected into the server bundle via `vite.server.config.ts`, never exposed to client) with `.env.example` template; removed manual API key input from `ModControlDrawer`.

## [0.6.0] - 2026-12-22
### Added (Automated Live Cricket Feed)
- Upgraded `ExternalApiAdapter.ts` with `parseExternalCricketPayload` supporting both CricAPI (`/v1/match_info`) and generic normalized cricket JSON endpoints with 20s Redis caching.
- Added `FeedSyncService.ts` and Devvit Scheduler cron (`* * * * *` -> `/internal/scheduler/sync-matches`) in `devvit.json` to auto-sync active matches without moderator effort.
- Added `cricketApiKey` and `cricketApiBaseUrl` global settings in `devvit.json` and `api.cricapi.com` in `permissions.http.domains`.
- Added **Auto Live Feed** controls (`MOD_CONTROL` / `EXTERNAL_API`, `External Match ID`, **Save Feed & Sync Now**) to `ModControlDrawer.tsx` and `createMatchForm`.
- Added unit tests in `tests/external-adapter.test.ts`.

## [0.5.0] - 2026-12-22
### Fixed (r/Devvit App Review — Inline Scroll Trap)
- Added `expanded` entrypoint (`inline: false`) in `devvit.json` and wired `getWebViewMode()` + `requestExpandedMode()` in `src/client/App.tsx`.
- Locked Inline mode to `h-screen overflow-hidden` with compact `ScoreboardHeader`, 1-tap Cheer Bar, Stadium Reactions, 1 featured poll, and `"Open Full Match Arena"` button.
- Removed all `overflow-x-auto` horizontal scroll containers from `ScoreboardHeader` and `FanDugoutTab` (replaced with `flex-wrap`).

## [0.4.2] - 2026-12-22
### Added
- Created custom vector SVG cricket icons (`CricketBatIcon`, `CricketBallIcon`, `CricketStumpsIcon`) in `src/client/components/CricketIcons.tsx` and integrated them into `ScoreboardHeader` and the Stadium Reactions Bar.

## [0.4.1] - 2026-12-22
### Added
- Added universal `getTeamFlag(codeOrName)` resolver in `src/shared/formats.ts` supporting international cricket flags (`🇮🇳`, `🇱🇰`, `🇦🇺`, etc.), franchise emblems, and `🏏` fallback.
- Integrated country flags & `🏏` cricket icons into `ScoreboardHeader`, the 1-tap Cheer Bar, and `FanDugoutTab`.

## [0.4.0] - 2026-12-22
### Added
- Added 5 real-time 1-tap **Stadium Reactions** (`🔥 Fire`, `🚀 Sixer`, `🎯 Wicket`, `👏 Clap`, `😱 Clutch`) with `match:{matchId}:reactions` Redis counters, `POST /api/match/dugout/react`, `REACTION_BURST` Realtime broadcast, and custom `SparkleBurst` particle animations.

## [0.3.1] - 2026-12-22
### Added
- Added `SparkleBurst` particle animations on cheers, boundaries (`4`/`6`), wickets (`W`), and poll/MVP votes.
- Added shimmer brand badge, stadium ambient glow in `ScoreboardHeader`, and above-the-fold team cheer tug-of-war bar.

## [0.3.0] - 2026-12-22
### Improved (UI/UX Upgrade)
- Added team-colored broadcast header accents, `FOUR!` / `SIX!` / `WICKET!` callout pills, and compact above-the-fold layout for Reddit's `512px` post viewport.
- Added an above-the-fold 1-tap Team Cheer Bar + optimistic UI updates and toast confirmations for votes, cheers, and score broadcasts.
- Added 1-tap Quick Ball buttons (`•`, `1`, `2`, `4`, `6`, `W`, `WD`) with auto-incrementing runs/wickets/overs and 1-tap Poll Presets to `ModControlDrawer`.
- Added skeleton loading shimmer state in `App.tsx`.

## [0.2.1] - 2026-12-22
### Fixed
- Sanitized Realtime channel names via `toRealtimeChannel(matchId)` (`match_<sanitized>`) to satisfy `@devvit/realtime`'s `[a-zA-Z0-9_]` channel constraint.
- Updated `/internal/form/create-match` to support direct JSON form payloads (`body.values ?? body`) so custom match metadata is preserved.

## [0.2.0] - 2026-12-22
### Added
- Named the application **CreasePulse** (`creasepulse` in `devvit.json`).
- Built multi-event shared domain types and cricket format/run-rate utilities (`src/shared/types.ts`, `src/shared/formats.ts`).
- Implemented Hono server (`src/server/index.ts`), `AuthService`, `MatchService`, `PollService`, `DugoutService`, `ModControlAdapter`, `ExternalApiAdapter`, and feature-flagged `GoldService`.
- Added Reddit Subreddit Mod Menu (`Create CreasePulse Match Center`) + `createMatchForm` handler for zero-redeploy match creation.
- Built React + Tailwind v4 client (`ScoreboardHeader`, `LivePollsTab`, `FanDugoutTab`, `ModControlDrawer`) wired to `@devvit/web/client` `connectRealtime`.
- Added Vitest unit tests (`tests/formats.test.ts`); verified `typecheck`, `test` (4/4), and `build` (`dist/client` + `dist/server/index.cjs`).

## [0.1.0] - 2026-12-22
### Added
- Created `AGENTS.md` with project-wide engineering, multi-event isolation, Devvit platform, monetization, and documentation rules.
- Created `docs/ARCHITECTURE.md` defining the multi-event Redis keyspace, `FeedAdapter` hybrid ingestion model, and Realtime event contract.
- Created `docs/MONETIZATION.md` detailing the dual DQE (Developer Funds) + `@devvit/payments` Gold SKU strategy.
- Created `docs/RUNBOOK.md` with first-time Reddit Devvit onboarding, playtest instructions, and IND vs SL T20 live match-day checklist.
