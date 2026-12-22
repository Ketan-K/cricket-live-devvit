# Changelog

All notable changes to `cricket-live-devvit` are documented in this file.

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
