# CreasePulse — Multi-Event Live Cricket Match Center for Reddit Devvit

**CreasePulse** is a real-time, multi-event Cricket Match Center, Live Polling Arena, and Fan Dugout built on **Reddit Devvit Web** (`@devvit/web` v0.15.9, React, Tailwind CSS v4, Hono, Redis, Realtime).

Designed for rapid launch on live matches (starting with **IND vs SL T20**) and zero-redeploy reuse across all future cricket events (bilaterals, IPL, World Cups).

## Features
- **Zero-Redeploy Match Creation:** Subreddit moderators can launch a new Match Center post from the subreddit menu (`Create CreasePulse Match Center`).
- **Event-Scoped Isolation:** All Redis keys (`match:{matchId}:*`) and Realtime channels (`match_<sanitized_matchId>`) are isolated per match and mapped from `postId`.
- **Hybrid Live Data Feed:**
  - `ModControlAdapter`: Instant, zero-external-HTTP live score, recent balls, and poll controls for subreddit moderators via the in-post **Mod Controls** drawer.
  - `ExternalApiAdapter`: Direct integration with approved cricket data APIs (`api.cricapi.com`, `api.bigballsdata.com`) with Redis caching (20s TTL).
- **1-Tap Fan Engagement (DQE-Optimized):** Live prediction polls, Fan Dugout team cheer battle, over-by-over momentum bars, and live MVP voting.

## Configuration (App Settings & Moderator Controls)
1. **Cricket API Settings (Optional for Automated Feeds):**
   - `cricketApiKey` (secret): Set via `npx devvit settings set cricketApiKey` or Reddit App Settings.
   - `cricketApiBaseUrl`: Defaults to `https://api.cricapi.com/v1` (or set to `https://api.bigballsdata.com/v1`).
2. **Moderator Score Controls (No API Key Required):**
   - Open the **Mod** button inside any CreasePulse post to update match status, runs/wickets/overs, headlines, or launch live polls natively.

## Quick Start
```bash
npm install
npm run typecheck
npm test
npx devvit login
npx devvit upload
npx devvit install <your-test-subreddit>
```
