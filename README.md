# CreasePulse — Multi-Event Live Cricket Match Center for Reddit Devvit

**CreasePulse** is a real-time, multi-event Cricket Match Center, Live Polling Arena, and Fan Dugout built on **Reddit Devvit Web** (`@devvit/web` v0.15.9, React, Tailwind CSS v4, Hono, Redis, Realtime).

Designed for rapid launch on live matches (starting with **IND vs SL T20**) and zero-redeploy reuse across all future cricket events (bilaterals, IPL, World Cups).

## Features
- **Zero-Redeploy Match Creation:** Subreddit moderators can launch a new Match Center post from the subreddit menu (`Create CreasePulse Match Center`).
- **Event-Scoped Isolation:** All Redis keys (`match:{matchId}:*`) and Realtime channels (`match_<sanitized_matchId>`) are isolated per match and mapped from `postId`.
- **Hybrid Live Data Feed:**
  - `ModControlAdapter`: Instant, zero-external-HTTP live score, recent balls, and poll controls for subreddit mods.
  - `ExternalApiAdapter`: Pluggable external cricket API adapter with Redis caching (15–30s TTL) for automated feeds once domain allowlists are approved.
- **1-Tap Fan Engagement (DQE-Optimized):** Live prediction polls, Fan Dugout team cheer battle, over-by-over momentum bars, and live MVP voting.
- **Feature-Flagged Monetization:** `@devvit/payments` Gold SKUs isolated in `src/server/monetization/` behind `config:payments_enabled`.

## Documentation
- [Architecture & Redis Keyspace](docs/ARCHITECTURE.md)
- [Monetization Strategy (DQE & Gold)](docs/MONETIZATION.md)
- [Operations Runbook](docs/RUNBOOK.md)
- [Changelog](docs/CHANGELOG.md)

## Quick Start
```bash
npm install
npm run typecheck
npm test
npx devvit login
npx devvit upload
npx devvit install <your-test-subreddit>
```
