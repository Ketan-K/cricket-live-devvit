---
description: Core engineering, documentation, and Devvit platform rules for cricket-live-devvit.
---

# Project Rules — `cricket-live-devvit`

This repository hosts a **multi-event Cricket Live Match Center, Polls & Fan Dugout** built on **Reddit Devvit Web** (`devvit` / `@devvit/web` v0.15.9, React, Tailwind CSS, Hono, Redis, Realtime, Scheduler).
- **First Target Event:** IND vs SL T20 (`2026-12-22-ind-vs-sl-t20`)
- **Long-Term Goal:** Reusable, zero-redeploy platform for all future cricket events (bilateral series, IPL, World Cups) generating revenue via **Reddit Developer Funds (DQE)** and **Devvit Payments (Reddit Gold IAP)**.

---

## 1. Document Everything Always
- Every architectural decision, Redis key pattern, API route, Realtime event schema, and operational procedure **must** be documented in `docs/`.
- Whenever you add or modify:
  - Redis keys or data models → update `docs/ARCHITECTURE.md`
  - Monetization SKUs or DQE triggers → update `docs/MONETIZATION.md`
  - Setup, playtest, or live-match mod workflows → update `docs/RUNBOOK.md`
  - Significant features or fixes → append an entry to `docs/CHANGELOG.md`
- Never leave undocumented magic strings, undocumented environment/Redis flags, or unverified claims in docs.

## 2. Multi-Event Isolation (Never Hardcode a Match)
- **Zero match hardcoding:** Never hardcode team names, player rosters, or `IND vs SL` into core components or server logic.
- Every match is identified by a unique `matchId` (e.g., `2026-12-22-ind-vs-sl-t20`) mapped from `postId` via Redis (`post:{postId}:matchId`).
- All Redis keys and Realtime channels **must** be namespaced by `matchId`:
  - Keys: `match:{matchId}:*`
  - Realtime channel: `match:{matchId}`
- New matches must be creatable by subreddit moderators via the Reddit Post Menu action without code changes or redeploys.

## 3. Devvit Platform & Performance Rules
- **External HTTP Allowlist:** Devvit server `fetch` calls require exact hostnames in `devvit.json` (`permissions.http.domains`) and take 1–2 business days for production approval.
  - Always keep `ModControlAdapter` working 100% natively (zero external HTTP) so live matches never depend on external API approval.
  - Route any external cricket API calls strictly through `src/server/adapters/ExternalApiAdapter.ts` with Redis caching (15–30s TTL).
- **Server-Side Auth:** Never trust client-supplied usernames or mod flags. Always verify identity via `@devvit/web/server` (`reddit.getCurrentUsername()`) and check moderator/owner permissions before allowing `ModControlAdapter` mutations.
- **Redis Efficiency:** Use hashes, batch operations, and bounded lists. Avoid N+1 loops over Redis keys.
- **Realtime:** Broadcast compact JSON deltas on `match:{matchId}` so clients update live without polling or full-page reloads.

## 4. Monetization & DQE Rules
- **DQE First:** Every fan action (live poll vote, MVP vote, dugout cheer burst) must be 1-tap, fast, and frictionless inside the Reddit post.
- **Payments Feature-Flagged:** Keep `@devvit/payments` SKU definitions and fulfillment isolated in `src/server/monetization/` behind `PAYMENTS_ENABLED` (default `false` until Stripe + Reddit SKU review is approved).

## 5. Code Quality & Verification
- Use strict TypeScript across `src/client`, `src/server`, and `src/shared`.
- Keep shared types and constants in `src/shared/` so client and server stay type-safe.
- Write unit tests for match state transitions, poll tallying, and adapter parsing before deploying to a live match.
