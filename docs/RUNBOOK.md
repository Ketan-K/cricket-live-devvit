# Operations Runbook — Setup, Playtest & Live Match Day

## 1. One-Time Reddit Developer Setup (First-Time Onboarding)

Since you are starting fresh with a Reddit account:
1. **Create a Test Subreddit:**
   - On Reddit, create a private or restricted subreddit (e.g., `r/CreasePulseTest`) with **fewer than 200 subscribers**. (Devvit `playtest` only runs on subreddits under 200 subscribers.)
2. **Register as a Reddit Developer:**
   - Visit `https://developers.reddit.com`, sign in with your Reddit account, and accept the Developer Terms.
3. **Authenticate the Devvit CLI:**
   ```bash
   npx devvit login
   ```
4. **Link Your App Slug:**
   - Register your app name (`creasepulse`) on `developers.reddit.com` or via `npx devvit init`, and ensure `"name"` in `devvit.json` matches your registered slug.

---

## 2. Local Development & Playtest

```bash
# Install dependencies
npm install

# Run unit tests
npm test

# Start live playtest against your test subreddit
npx devvit playtest r/CreasePulseTest
```

Once `playtest` is running:
- Open `https://www.reddit.com/r/CreasePulseTest` in your browser.
- Click the subreddit **`...` / Mod Menu** → **Create CreasePulse Match Center**.
- Fill in the match details (e.g. `IND` vs `SL`, Format `T20`, Match ID `2026-12-22-ind-vs-sl-t20`).

---

## 3. Live Match-Day Ops (IND vs SL T20 Checklist)

### Pre-Match (30 mins before toss)
- [ ] Create the Match Center post and pin it to the top of the subreddit.
- [ ] Open the **Mod Live Control Drawer** (shield icon visible only to mods/owner).
- [ ] Set status to `UPCOMING` and post a pre-match poll: *"Who wins tonight? IND vs SL"*.

### During Live Play
- [ ] At Toss / 1st Ball: Switch status to `LIVE`, set batting team & opening batters/bowler.
- [ ] Update score at key moments (boundaries, wickets, end of each over) — takes ~2 seconds per update in the Mod Drawer.
- [ ] Powerplay (Overs 1–6): Launch poll *"Powerplay score prediction?"*.
- [ ] Innings Break: Switch status to `INNINGS_BREAK`, set `target`, launch *"Can the chasing team defend/chase this?"*.
- [ ] 2nd Innings (Over 12+): Open **MVP Voting** so fans pick the Player of the Match.

### Option B: Automated Live Cricket Feed (No Manual Ball-by-Ball)
1. Set `CRICAPI_KEY` and `CRICAPI_BASE_URL` in your local `.env` (see `.env.example`, ignored by git) before running `npm run build` / `npx devvit upload` (injected into the server bundle only, never exposed to client). You can also set `cricketApiKey` in Reddit App Settings.
2. In the **Mod Live Control Panel** inside any match post:
   - Switch **Feed Mode** to **Auto API**, paste the match's `External Match ID`, and click **Save Feed & Sync Now**.
   - Devvit Scheduler (`* * * * *`) automatically polls the feed every 1 minute (with 20s Redis caching) and broadcasts `SCORE_UPDATE` to all connected fans.
   - *Note:* `api.cricapi.com` and `api.bigballsdata.com` are declared in `devvit.json` (`permissions.http.domains`) and require Reddit domain approval (1–2 business days) for production subreddits >200 members. To use Big Ball Sports API, set `cricketApiBaseUrl` to `https://api.bigballsdata.com/v1` and `cricketApiKey` to your `x-api-key` token.

### Post-Match
- [ ] Switch status to `COMPLETED` and set final `headline` (e.g., *"India win by X runs / Y wickets!"*).
- [ ] Screenshot engagement metrics & note any UX improvements in `docs/CHANGELOG.md` before the next cricket event.
