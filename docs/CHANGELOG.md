# Changelog

All notable changes to `cricket-live-devvit` are documented in this file.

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
