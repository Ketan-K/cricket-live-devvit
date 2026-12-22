# CreasePulse Vercel Cricket Proxy

A lightweight Vercel serverless proxy that normalizes external cricket APIs (CricAPI `match_info` + `match_scorecard`) into CreasePulse's `MatchState` JSON contract—including **toss**, **not-out batters**, **active bowler figures**, **target**, and **Edge caching (`s-maxage=15`)**.

## Why Use This Proxy?
- **One Domain Approval:** Get your single `*.vercel.app` domain approved once in Reddit Devvit (`permissions.http.domains`). Afterward, you can switch or combine cricket data providers behind Vercel without ever waiting for Reddit domain review again.

## Deploy to Vercel
```bash
cd vercel-api
npm install
npx vercel --prod
```

Set these Environment Variables in your Vercel project:
- `CRICAPI_KEY`: Your CricAPI key
- `CRICKET_PROXY_TOKEN` *(optional)*: Bearer token if you want to restrict access to your Devvit app

Then set `CRICAPI_BASE_URL=https://your-project.vercel.app/api` and `CRICAPI_KEY=<CRICKET_PROXY_TOKEN>` in your CreasePulse `.env`, and add `your-project.vercel.app` to `devvit.json` `permissions.http.domains`.
