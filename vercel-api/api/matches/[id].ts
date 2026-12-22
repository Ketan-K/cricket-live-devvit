import type { VercelRequest, VercelResponse } from '@vercel/node';

interface CricApiScore {
  r?: number;
  w?: number;
  o?: number;
  inning?: string;
}

interface CricApiBatter {
  batsman?: { name?: string };
  r?: number;
  b?: number;
  '4s'?: number;
  '6s'?: number;
  'dismissal-text'?: string;
}

interface CricApiBowler {
  bowler?: { name?: string };
  o?: number;
  r?: number;
  w?: number;
}

/**
 * Vercel Serverless Cricket Proxy (`/api/matches/:id`)
 *
 * Normalizes CricAPI (`match_info` + `match_scorecard`) into CreasePulse's
 * `MatchState` JSON contract with toss, batters, bowler, and Edge caching.
 * Once your single Vercel domain is approved in Devvit, you can swap or
 * combine cricket data providers here without waiting for Reddit re-approval.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const pathMatchId = req.url?.split('?')[0]?.split('/').filter(Boolean).pop() ?? '';
  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const matchId = String(rawId || pathMatchId).trim();
  if (!matchId || matchId === 'matches') {
    return res.status(400).json({ error: 'Missing match id' });
  }

  const expectedToken = process.env.CRICKET_PROXY_TOKEN;
  if (expectedToken) {
    const auth = req.headers.authorization ?? '';
    if (auth !== `Bearer ${expectedToken}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  const apiKey = process.env.CRICAPI_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'CRICAPI_KEY not configured on Vercel' });
  }

  try {
    const base = (process.env.CRICAPI_BASE_URL || 'https://api.cricapi.com/v1').replace(/\/$/, '');
    const [infoRes, cardRes] = await Promise.all([
      fetch(`${base}/match_info?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(matchId)}`),
      fetch(
        `${base}/match_scorecard?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(matchId)}`
      ),
    ]);

    if (!infoRes.ok) {
      return res.status(502).json({ error: `Upstream CricAPI HTTP ${infoRes.status}` });
    }

    const infoJson = (await infoRes.json()) as {
      status?: string;
      reason?: string;
      data?: {
        status?: string;
        tossWinner?: string;
        tossChoice?: string;
        matchStarted?: boolean;
        matchEnded?: boolean;
        score?: CricApiScore[];
      };
    };

    if (infoJson.status === 'failure') {
      return res.status(502).json({ error: infoJson.reason || 'CricAPI failure' });
    }

    const info = infoJson.data;
    if (!info) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const scores = Array.isArray(info.score) ? info.score : [];
    const latest = scores[scores.length - 1];
    const first = scores[0];
    const innings = scores.length >= 2 ? 2 : 1;

    let status: 'UPCOMING' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED' = 'UPCOMING';
    if (info.matchEnded) status = 'COMPLETED';
    else if (info.matchStarted) status = 'LIVE';

    let striker = 'Batter 1';
    let nonStriker = 'Batter 2';
    let bowler = 'Bowler';

    if (cardRes.ok) {
      const cardJson = (await cardRes.json()) as {
        data?: {
          scorecard?: Array<{
            batting?: CricApiBatter[];
            bowling?: CricApiBowler[];
          }>;
        };
      };
      const currentCard = cardJson.data?.scorecard?.[scores.length - 1];
      if (currentCard) {
        const notOut = (currentCard.batting ?? []).filter(
          (b) => !b['dismissal-text'] || b['dismissal-text'].toLowerCase() === 'not out'
        );
        if (notOut[0]?.batsman?.name) {
          striker = `${notOut[0].batsman.name} ${notOut[0].r ?? 0}*(${notOut[0].b ?? 0})`;
        }
        if (notOut[1]?.batsman?.name) {
          nonStriker = `${notOut[1].batsman.name} ${notOut[1].r ?? 0}(${notOut[1].b ?? 0})`;
        }
        const activeBowler = (currentCard.bowling ?? []).slice(-1)[0];
        if (activeBowler?.bowler?.name) {
          bowler = `${activeBowler.bowler.name} ${activeBowler.w ?? 0}/${activeBowler.r ?? 0} (${activeBowler.o ?? 0})`;
        }
      }
    }

    const toss =
      info.tossWinner && info.tossChoice
        ? `${info.tossWinner} won toss & ${info.tossChoice}`
        : undefined;

    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30');
    return res.status(200).json({
      status,
      innings,
      runs: latest?.r ?? 0,
      wickets: latest?.w ?? 0,
      overs: latest?.o !== undefined ? String(latest.o) : '0.0',
      target: innings === 2 && typeof first?.r === 'number' ? first.r + 1 : undefined,
      toss,
      striker,
      nonStriker,
      bowler,
      headline: info.status ?? 'Live Match Update',
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Proxy error',
    });
  }
}
