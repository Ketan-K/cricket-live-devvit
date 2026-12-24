# CreasePulse — Multi-Event Live Cricket Match Center for Reddit Devvit

**CreasePulse** is a real-time, multi-event Cricket Match Center, Live Polling Arena, and Fan Dugout built on **Reddit Devvit Web** (`@devvit/web` v0.15.9, React, Tailwind CSS v4, Hono, Redis, Realtime).

Designed for rapid launch on live matches and zero-redeploy reuse across all cricket events (bilaterals, IPL, World Cups) with **zero external HTTP calls** (`permissions.http.enable: false`).

## Features
- **Zero-Redeploy Match Creation:** Subreddit moderators can launch a new Match Center post from the subreddit menu (`Create CreasePulse Match Center`).
- **Event-Scoped Isolation:** All Redis keys (`match:{matchId}:*`) and Realtime channels (`match_<sanitized_matchId>`) are isolated per match and mapped from `postId`.
- **Zero-HTTP Mod Control (`ModControlAdapter`):** Instant, native live score, recent balls, scorecard JSON import, and poll controls for subreddit moderators via the in-post **Mod Controls** drawer (`POST /api/mod/score` & `POST /api/mod/poll/create`).
- **1-Tap Fan Engagement (DQE-Optimized):** Live prediction polls, Fan Dugout team cheer battle, over-by-over momentum bars, and live MVP voting.

## Moderator Controls
- Open the **Mod** button inside any CreasePulse post to:
  - Launch quick **Poll Presets** or custom live prediction polls.
  - Update match status, batting team, innings, runs, wickets, overs, target, and headline via **Manual Score Override**.
  - Push full scorecard/momentum/commentary updates via **Import Live JSON Patch**.

## Quick Start
```bash
npm install
npm run typecheck
npm test
npx devvit login
npx devvit upload
npx devvit install <your-test-subreddit>
```
