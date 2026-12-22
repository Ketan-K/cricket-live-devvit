# Monetization Strategy — DQE & Devvit Payments

`cricket-live-devvit` is designed around **both** official Reddit Devvit earning streams:

---

## Pillar 1: Reddit Developer Funds (Monthly Recurring DQE)

Effective August 1, 2026, Reddit Developer Funds pays monthly recurring grants based on **Daily Qualified Engagers (DQEs)**—unique Redditors who meaningfully interact with your app inside subreddit posts.

### How Our App Maximizes DQE During Live Cricket
Live T20 matches create 3–4 hours of high-frequency emotional peaks. Every screen is engineered for **zero-friction, 1-tap engagement**:
1. **Live Polls (Every 2–3 Overs):** Quick binary/3-option polls (*"IND 180+?"*, *"Wicket in next 2 overs?"*, *"Super Over?"*).
2. **Fan Dugout Cheer Button:** Instant team cheer tap with live counter + momentum bar feedback.
3. **Live MVP Voting:** Opens in the 2nd innings (or anytime via mod toggle); users can pick and update their Match MVP.
4. **Multi-Subreddit Distribution:** Because the app is event-scoped (`matchId`), any cricket subreddit can install it and spin up their own Match Center post, multiplying DQEs across communities.

---

## Pillar 2: Devvit Payments (Reddit Gold IAP)

Devvit Payments (`@devvit/payments` v0.15.9) lets Redditors spend **Reddit Gold** on virtual items inside your app.

### Prerequisites (Required Before Enabling in Production)
1. **Stripe Verification:** Complete identity & tax onboarding in the Reddit Developer Portal (`developers.reddit.com`).
2. **Earn Terms Compliance:** Ensure all SKUs comply with Reddit Earn Terms & Policies (no gambling/real-money wagering, no pay-to-win outcomes—cosmetic & community perks only).
3. **SKU Admin Review:** Submit SKUs for Reddit review.

### Planned Gold SKUs (Feature-Flagged Behind `PAYMENTS_ENABLED`)

| SKU ID | Display Name | Suggested Gold | Perk (Non-Gambling / Cosmetic) |
| :--- | :--- | :--- | :--- |
| `supporter_badge` | Match Supporter Badge | 50 Gold | Displays a golden cricket bat badge next to user's Dugout cheers for the match. |
| `dugout_shoutout` | Pinned Dugout Shoutout | 100 Gold | Posts a highlighted 1-line fan cheer in the Dugout ticker (mod-safe preset or sanitized). |
| `mvp_power_boost` | Super Fan MVP Boost | 50 Gold | Grants a golden MVP cheer animation + highlights the user's MVP pick. |

### Rollout Rule
- Default `config:payments_enabled` = `'false'` (cleanly hidden or marked "Coming Soon" in UI; no broken payment buttons).
- Once Stripe + SKU review is approved, flip `config:payments_enabled` to `'true'` without redeploying.
