# Architecture — Multi-Event Cricket Live Match Center

## 1. High-Level System Overview

`cricket-live-devvit` is a **Reddit Devvit Web** application (`@devvit/web` v0.15.9) that turns any Reddit post into a real-time, interactive Cricket Match Center, Live Polling Arena, and Fan Dugout.

```mermaid
flowchart LR
  User["Redditors (Post Webview)"] -->|1-tap Votes, Cheers, MVP| Client["React + Tailwind + connectRealtime"]
  Mod["Subreddit Mod / Owner"] -->|Live Score & Poll Controls| Client
  Client -->|HTTP /api/*| Server["Hono Server (@devvit/web/server)"]
  Server -->|Read / Write| Redis["Devvit Redis (match:{matchId}:*)"]
  Server -->|Broadcast Deltas| Realtime["Devvit Realtime (channel: match:{matchId})"]
  Realtime -->|Live Push| Client
  Scheduler["Devvit Scheduler"] -->|Periodic Sync| Server
  Server -->|Optional Pluggable Feed| ExtAPI["External Cricket API (Allowlisted)"]
```

---

## 2. Directory Structure

```text
cricket-live-devvit/
├── AGENTS.md                  # Always-on project & agent rules
├── devvit.json                # Devvit v1 config (creasepulse, redis, realtime, menu, forms)
├── package.json
├── tsconfig.json              # Server, shared & test TypeScript config
├── tsconfig.client.json       # Client TypeScript config (browser customConditions)
├── vite.client.config.ts      # React + Tailwind v4 client bundle -> dist/client
├── vite.server.config.ts      # Hono SSR server bundle -> dist/server/index.cjs
├── docs/
│   ├── ARCHITECTURE.md        # System design, Redis keyspace, API & Realtime contracts
│   ├── MONETIZATION.md        # DQE strategy & @devvit/payments Gold SKU architecture
│   ├── RUNBOOK.md             # Reddit setup, playtest, and live match-day ops
│   └── CHANGELOG.md           # Versioned history of all changes
├── tests/
│   ├── external-adapter.test.ts # Unit tests for CricAPI & generic feed parsing
│   ├── formats.test.ts          # Unit tests for overs, run-rate, ratings, result & standout helpers
│   ├── match-state.test.ts      # Unit tests for applyScorePatch, momentum & chase completion
│   └── poll-service.test.ts     # Unit tests for poll creation/voting logic
└── src/
    ├── shared/
    │   ├── types.ts           # MatchConfig, MatchState, Poll, CheerStats, RealtimeEvent
    │   └── formats.ts         # Format rules, CRR/RRR, win prob, player ratings, result & standout helpers
    ├── server/
    │   ├── index.ts           # Hono routes, Devvit menu & createMatchForm handlers
    │   ├── adapters/          # FeedAdapter, ModControlAdapter, ExternalApiAdapter
    │   ├── services/          # AuthService, MatchService, PollService, DugoutService, FeedSyncService
    │   └── monetization/      # GoldService (feature-flagged Gold SKUs)
    └── client/
        ├── App.tsx            # Match Center shell + connectRealtime subscription
        └── components/        # ScoreboardHeader, LiveTab, ScorecardTab, LivePollsTab, FanDugoutTab,
                               # StandoutPlayersCard, RatingBadge, WinProbabilityBar, WicketCards,
                               # SparkleBurst, CricketIcons, ModControlDrawer
```

### Server HTTP Endpoints (`src/server/index.ts`)

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/match/snapshot` | Public | Returns full `MatchSnapshot` for `context.postId` |
| `GET` | `/api/match/scorecards` | Public | Returns `InningsScorecard[]` when updated out-of-band |
| `POST` | `/api/match/poll/vote` | Reddit User | Casts/updates 1-tap poll vote & broadcasts `POLL_VOTE` |
| `POST` | `/api/match/dugout/cheer` | Public | Increments team cheer & broadcasts `CHEER_BURST` |
| `POST` | `/api/match/dugout/react` | Public | Increments stadium reaction (`fire`\|`sixer`\|`wicket`\|`clap`\|`clutch`) & broadcasts `REACTION_BURST` |
| `POST` | `/api/match/mvp/vote` | Reddit User | Casts/updates MVP vote & broadcasts `MVP_UPDATE` |
| `POST` | `/api/mod/score` | Subreddit Mod | Updates live score/balls & broadcasts `SCORE_UPDATE` |
| `POST` | `/api/mod/poll/create` | Subreddit Mod | Opens a new live poll & broadcasts `POLL_OPEN` |
| `POST` | `/api/mod/poll/close` | Subreddit Mod | Closes an active poll & broadcasts `POLL_CLOSE` |
| `POST` | `/api/mod/feed` | Subreddit Mod | Switches `MOD_CONTROL` / `EXTERNAL_API`, sets `externalMatchId`, and optionally syncs immediately |
| `POST` | `/internal/scheduler/sync-matches` | Devvit Scheduler | Cron (`* * * * *`) that auto-syncs all active `EXTERNAL_API` matches |
| `POST` | `/internal/menu/create-match` | Subreddit Mod | Opens `createMatchForm` modal in Reddit |
| `POST` | `/internal/form/create-match` | Subreddit Mod | Creates match in Redis, submits custom post, binds `postId` |

---

- **Inline vs Expanded View Modes (`devvit.json` + `getWebViewMode()`):**
  - `default` (`inline: true`, `height: "tall"`): Locked to `h-screen overflow-hidden` with zero horizontal/vertical scroll traps; renders compact `ScoreboardHeader`, 1-tap Cheer Bar, Stadium Reactions, top featured poll, and `"Open Full Match Arena"` CTA (`requestExpandedMode(event, 'expanded')`).
  - `expanded` (`inline: false`): Full scrollable Match Arena hosting all Live Polls, Fan Dugout & MVP voting, Over-by-Over Momentum, Supporter Gold Perks, and `ModControlDrawer`.

## 3. Multi-Event Data Model (`src/shared/types.ts`)

Every event is isolated by `matchId` (e.g., `2026-12-22-ind-vs-sl-t20`).

### `MatchConfig`
- `matchId`: string (unique slug)
- `title`: string (e.g., `"IND vs SL — 1st T20I"`)
- `series`: string (e.g., `"Sri Lanka Tour of India 2026"`)
- `format`: `'T20' | 'ODI' | 'TEST'`
- `teamA`: `{ code: string; name: string; color: string }` (e.g., `{ code: 'IND', name: 'India', color: '#0070f3' }`)
- `teamB`: `{ code: string; name: string; color: string }` (e.g., `{ code: 'SL', name: 'Sri Lanka', color: '#003580' }`)
- `squadA` / `squadB`: string[] (used for MVP voting & player callouts)
- `feedMode`: `'MOD_CONTROL' | 'EXTERNAL_API'`
- `externalMatchId?`: string

### `LiveTickerState` & `MatchState`
- `status`: `'UPCOMING' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED'`
- `innings`: `number` (1–2 for T20/ODI, 1–4 for Test)
- `battingTeam`: `'A' | 'B'`
- `runs`: number
- `wickets`: number
- `ballsBowled`: number (canonical legal deliveries bowled, e.g. `87`)
- `overs`: string (e.g., `"14.3"`)
- `target?`: number (set in 2nd innings)
- `inningsSummaries?`: `Array<{ innings: number; teamCode: string; score: string }>`
- `runRate`: string
- `requiredRunRate?`: string
- `striker`: string (e.g., `"Suryakumar Yadav 42*(21)"`)
- `nonStriker`: string
- `bowler`: string (e.g., `"Wanindu Hasaranga 2/24 (3.3)"`)
- `recentBalls`: string[] (last 12 balls, e.g., `["1", "4", "W", "0", "6", "2"]`)
- `recentBallEvents?`: `Array<{ over: number; label: string; isLegal: boolean }>`
- `winProbability?`: `{ teamA: number; teamB: number; source?: 'FEED' | 'MODEL' }`
- `headline`: string (short live commentary ticker)
- `version?`: number (monotonic ticker version used to drop out-of-order Realtime events)
- `updatedAt`: number (epoch ms)
- `MatchState` extends `LiveTickerState` with separately-stored `scorecards?: InningsScorecard[]`, `commentary?: CommentaryEntry[]`, and `momentum?: OverSummary[]`.
- `CommentaryEntry.event` is typed as `string` to carry central ball outcome labels (e.g., `'0'`, `'1'`, `'4'`, `'6'`, `'W'`, `'WD'`, `'NB'`, `'INFO'`).
- `applyScorePatch` auto-transitions `LIVE` 2nd-innings chases to `COMPLETED` once `runs >= target` and populates `resultText` via `computeMatchResultSummary` if unset.

---

## 4. Redis Keyspace Specification

All keys are prefixed cleanly to prevent collisions across matches and subreddits:

| Key Pattern | Type | Purpose |
| :--- | :--- | :--- |
| `post:{postId}:matchId` | String | Maps a Reddit post to its `matchId`. |
| `events:index` | Hash | `matchId -> JSON(MatchConfig)` for listing active/past events. |
| `events:active` | Hash | `matchId -> "1"` for active (non-completed) matches synced by the scheduler. |
| `events:active:backfilled` | String | `'1'` sentinel preventing repeated legacy backfills of `events:active` from `events:index`. |
| `match:{matchId}:ticker` | String (JSON) | High-frequency `LiveTickerState` snapshot (score, overs, active batters/bowler). |
| `match:{matchId}:scorecards` | String (JSON) | Full `InningsScorecard[]` tables, stored & fetched separately from ticker updates. |
| `match:{matchId}:commentary` | String (JSON) | Bounded `CommentaryEntry[]` list (latest 40 entries). |
| `match:{matchId}:momentum` | String (JSON) | Array of per-innings over summaries (`{ innings, over, runs, wickets }`). |
| `match:{matchId}:polls:list` | String (JSON) | Array of poll metadata (`pollId`, `question`, `options`, `status`). |
| `match:{matchId}:poll:{pollId}:counts` | Hash | `optionId -> count` atomic vote tallies. |
| `match:{matchId}:poll:{pollId}:voters` | Hash | `username -> optionId` (deduplicates votes per user). |
| `match:{matchId}:mvp:counts` | Hash | `playerName -> count` MVP vote tallies. |
| `match:{matchId}:mvp:voters` | Hash | `username -> playerName` (1 MVP vote per user, changeable). |
| `match:{matchId}:cheers` | Hash | `teamA -> count`, `teamB -> count` (1-tap Fan Dugout cheers). |
| `match:{matchId}:reactions` | Hash | `fire \| sixer \| wicket \| clap \| clutch -> count` (1-tap stadium reactions). |
| `config:payments_enabled` | String | `'true' | 'false'` feature flag for Reddit Gold IAP. |

---

## 5. Realtime Channel & Event Contract

Channel name: **`match_<sanitized_matchId>`** (generated via `toRealtimeChannel(matchId)` — Devvit Realtime only permits `[a-zA-Z0-9_]`).

| Event Type | Payload | Triggered By |
| :--- | :--- | :--- |
| `SCORE_UPDATE` | `{ ticker: LiveTickerState, newCommentary?: CommentaryEntry[], momentum?: OverSummary[], momentumDelta?: OverSummary, scorecardsUpdated?: boolean }` | Mod Control Drawer or External API sync |
| `POLL_OPEN` | `{ poll: PollWithCounts }` | Mod opens a new live poll |
| `POLL_CLOSE` | `{ pollId: string }` | Mod closes a poll |
| `POLL_VOTE` | `{ pollId: string, counts: Record<string, number> }` | Any fan votes in a poll |
| `MVP_UPDATE` | `{ counts: Record<string, number> }` | Any fan votes for Match MVP |
| `CHEER_BURST` | `{ cheers: CheerStats }` | Any fan taps team cheer in Fan Dugout |
| `REACTION_BURST` | `{ reactions: ReactionCounts, lastReaction: ReactionType }` | Any fan taps a stadium reaction button |

---

## 6. Hybrid Feed Adapter Design

```typescript
export interface FeedAdapter {
  readonly mode: 'MOD_CONTROL' | 'EXTERNAL_API';
  fetchLatestState(config: MatchConfig): Promise<Partial<MatchState> | null>;
}
```
- **`ModControlAdapter`**: Reads/writes directly from Redis via authenticated mod endpoints (`POST /api/mod/match/:matchId/score`). Zero external dependencies.
- **`ExternalApiAdapter`**: Polls an allowlisted external cricket API (`GET https://...`) inside a Devvit `scheduler` job, caches the response for 15–30s in Redis, and normalizes it into `MatchState`.
