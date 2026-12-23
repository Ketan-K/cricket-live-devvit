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

function cleanCommentaryText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&s;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeAngularState(raw: string): Record<string, unknown> {
  const unescaped = raw
    .replace(/&q;/g, '"')
    .replace(/&l;/g, '<')
    .replace(/&g;/g, '>')
    .replace(/&a;/g, '&');
  return JSON.parse(unescaped) as Record<string, unknown>;
}

function parseCrexHtml(html: string) {
  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  const title = titleMatch?.[1]?.trim() ?? '';

  const stateMatch = html.match(/<script id="app-root-state"[^>]*>([\s\S]*?)<\/script>/i);
  if (!stateMatch?.[1]) {
    throw new Error('CREX app-root-state not found');
  }

  const state = decodeAngularState(stateMatch[1]);
  const sv3 = Object.entries(state).find(([k]) => k.includes('getSV3'))?.[1] as
    | Record<string, unknown>
    | undefined;
  const mapData = Object.entries(state).find(([k]) => k.includes('getHomeMapDataliveparsing'))?.[1] as
    | {
        p?: Array<{ f_key?: string; n?: string }>;
        t?: Array<{ f_key?: string; n?: string; sn?: string }>;
      }
    | undefined;
  const ballFeeds = Object.entries(state).find(([k]) => k.includes('getBallFeeds'))?.[1] as
    | Array<{
        o?: string;
        c1?: string;
        c2?: string;
        b?: string;
        s?: string;
        id?: number;
        inning?: number;
        bat_team_fkey?: string;
      }>
    | undefined;
  const metaData = Object.entries(state).find(([k]) => k.includes('getMatchMetaData'))?.[1] as
    | Array<{ s?: number; winner_team_fkey?: string | null; v?: string }>
    | undefined;

  const playerMap = new Map<string, string>();
  for (const p of mapData?.p ?? []) {
    if (p.f_key && p.n) playerMap.set(p.f_key, p.n);
  }
  const teamMap = new Map<string, { name: string; code: string }>();
  for (const t of mapData?.t ?? []) {
    if (t.f_key && t.n) teamMap.set(t.f_key, { name: t.n, code: t.sn || t.n.slice(0, 3).toUpperCase() });
  }

  // Parse score from sv3.j (e.g. "14/2(2.4") or title ("SL 13-2 (2.3) ...")
  let runs = 0;
  let wickets = 0;
  let overs = '0.0';
  const jRaw = typeof sv3?.j === 'string' ? sv3.j : '';
  const jMatch = jRaw.match(/(\d+)\/(\d+)\(([\d.]+)/);
  if (jMatch) {
    runs = Number.parseInt(jMatch[1], 10);
    wickets = Number.parseInt(jMatch[2], 10);
    overs = jMatch[3];
  } else {
    const tScore = title.match(/(\d+)-(\d+)\s*\(([\d.]+)\)/);
    if (tScore) {
      runs = Number.parseInt(tScore[1], 10);
      wickets = Number.parseInt(tScore[2], 10);
      overs = tScore[3];
    }
  }

  const innings: 1 | 2 = sv3?.B === '2' ? 2 : 1;
  const batKey = ballFeeds?.[0]?.bat_team_fkey;
  const battingTeam: 'A' | 'B' = batKey ? (batKey === 'O' ? 'A' : 'B') : sv3?.F === '^O' ? 'B' : 'A';
  const ms = typeof sv3?.ms === 'number' ? sv3.ms : metaData?.[0]?.s;
  const winner = metaData?.[0]?.winner_team_fkey;
  let status: 'UPCOMING' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED' = winner
    ? 'COMPLETED'
    : ms === 0
      ? 'UPCOMING'
      : 'LIVE';

  // Striker / Non-striker from sv3.p ("LN.4XE") & title fallback
  const pairKeys = typeof sv3?.p === 'string' ? sv3.p.split('.') : [];
  const strikerName = (pairKeys[0] && playerMap.get(pairKeys[0])) || 'Batter 1';
  const nonStrikerName = (pairKeys[1] && playerMap.get(pairKeys[1])) || 'Batter 2';
  const bowlerKey = typeof sv3?.b === 'string' ? sv3.b : '';
  const bowlerName = (bowlerKey && playerMap.get(bowlerKey)) || 'Bowler';
  let bowlerStats;
  const cRaw = typeof sv3?.c === 'string' ? sv3.c.split('.') : [];
  if (cRaw.length >= 3) {
    const bRuns = Number.parseInt(cRaw[0] ?? '0', 10) || 0;
    const bBalls = Number.parseInt(cRaw[1] ?? '0', 10) || 0;
    const bWkts = Number.parseInt(cRaw[2] ?? '0', 10) || 0;
    const bOvers = `${Math.floor(bBalls / 6)}.${bBalls % 6}`;
    bowlerStats = {
      name: bowlerName,
      overs: bOvers,
      runs: bRuns,
      wickets: bWkts,
      economy: bBalls > 0 ? ((bRuns / bBalls) * 6).toFixed(2) : '0.00',
    };
  }

  // Parse batter stats from title: "(Kamindu Mendis 15(10), Lahiru Udara 21(11))"
  // and match against sv3.p[0] (true striker) / sv3.p[1] (true non-striker)
  let striker = strikerName;
  let nonStriker = nonStrikerName;
  const batterMatches = [...title.matchAll(/([A-Za-z][A-Za-z .'-]+?)\*?\s+(\d+)\*?\((\d+)\)/g)];
  const parsedBatters = batterMatches.map((m) => {
    const r = Number.parseInt(m[2] ?? '0', 10);
    const b = Number.parseInt(m[3] ?? '0', 10);
    return {
      name: (m[1] ?? '').trim(),
      runs: r,
      balls: b,
      strikeRate: b > 0 ? ((r / b) * 100).toFixed(1) : '0.0',
      hasStar: m[0].includes('*'),
    };
  });

  const matchName = (a: string, b: string): boolean => {
    const na = a.trim().toLowerCase();
    const nb = b.trim().toLowerCase();
    if (!na || !nb) return false;
    return na === nb || na.endsWith(` ${nb}`) || nb.endsWith(` ${na}`);
  };

  let matchedStriker =
    pairKeys[0] && strikerName !== 'Batter 1'
      ? parsedBatters.find((b) => matchName(b.name, strikerName))
      : undefined;
  let matchedNonStriker =
    pairKeys[1] && nonStrikerName !== 'Batter 2'
      ? parsedBatters.find((b) => matchName(b.name, nonStrikerName) && b !== matchedStriker)
      : undefined;

  if (!matchedStriker && !matchedNonStriker && parsedBatters.length > 0) {
    const starred = parsedBatters.find((b) => b.hasStar);
    matchedStriker = starred ?? parsedBatters[0];
    matchedNonStriker = parsedBatters.find((b) => b !== matchedStriker);
  } else if (matchedStriker && !matchedNonStriker) {
    matchedNonStriker = parsedBatters.find((b) => b !== matchedStriker);
  } else if (!matchedStriker && matchedNonStriker) {
    matchedStriker = parsedBatters.find((b) => b !== matchedNonStriker);
  }

  const strikerStats = matchedStriker
    ? {
        name: matchedStriker.name,
        runs: matchedStriker.runs,
        balls: matchedStriker.balls,
        strikeRate: matchedStriker.strikeRate,
        onStrike: true,
      }
    : undefined;
  const nonStrikerStats = matchedNonStriker
    ? {
        name: matchedNonStriker.name,
        runs: matchedNonStriker.runs,
        balls: matchedNonStriker.balls,
        strikeRate: matchedNonStriker.strikeRate,
        onStrike: false,
      }
    : undefined;

  if (strikerStats) striker = `${strikerStats.name} ${strikerStats.runs}*(${strikerStats.balls})`;
  if (nonStrikerStats) {
    nonStriker = `${nonStrikerStats.name} ${nonStrikerStats.runs}(${nonStrikerStats.balls})`;
  }

  // Recent balls & full over-by-over momentum from sv3.rb
  const rbArr = Array.isArray(sv3?.rb)
    ? (sv3.rb as Array<{ o?: number; r?: number; i?: number; b?: Array<{ u?: string }> }>)
    : [];
  const hasInn2InRb = rbArr.some((ov) => ov.i === 1);
  const effectiveInnings: 1 | 2 = hasInn2InRb ? 2 : innings;
  const currentInnIdx = effectiveInnings === 2 ? 1 : 0;
  const innOvers = rbArr.filter((ov) => (ov.i ?? 0) === currentInnIdx);

  const momentum = innOvers
    .filter((ov) => typeof ov.o === 'number')
    .map((ov) => ({
      innings,
      over: ov.o!,
      runs: ov.r ?? 0,
      wickets: (ov.b ?? []).filter((ball) => (ball.u ?? '').trim().toLowerCase() === 'w').length,
    }))
    .sort((a, b) => a.over - b.over);

  const recentBallEvents = innOvers
    .slice(-2)
    .flatMap((ov) =>
      (ov.b ?? []).map((ball) => {
        const label = (ball.u ?? '0').trim().toUpperCase();
        return {
          over: ov.o ?? 0,
          label,
          isLegal: !label.includes('WD') && !label.includes('NB'),
        };
      })
    )
    .filter((b) => Boolean(b.label))
    .slice(-12);

  const recentBalls = recentBallEvents.map((b) => b.label);

  // Build central ball-by-ball lookup ("15.5" -> "0", "16.1" -> "6") from sv3.rb
  const ballOutcomeByOverBall = new Map<string, string>();
  for (const ov of innOvers) {
    if (typeof ov.o !== 'number') continue;
    const overPrefix = Math.max(0, ov.o - 1);
    let legalCount = 0;
    for (const ball of ov.b ?? []) {
      const label = (ball.u ?? '0').trim().toUpperCase();
      if (!label) continue;
      const isLegal = !label.includes('WD') && !label.includes('NB');
      if (isLegal) legalCount += 1;
      const key = `${overPrefix}.${Math.max(1, legalCount)}`;
      ballOutcomeByOverBall.set(key, label);
    }
  }

  // Commentary from getBallFeeds (filter out empty/ad/over-marker placeholders & strip HTML)
  const commentary = (ballFeeds ?? [])
    .filter((bf) => (bf.c1 || bf.c2) && typeof bf.o === 'string' && bf.o.includes('.'))
    .slice(0, 12)
    .map((bf, idx) => {
      const text = cleanCommentaryText([bf.c1, bf.c2].filter(Boolean).join(' - '));
      const rawBall = typeof bf.b === 'string' ? bf.b.trim().toUpperCase() : '';
      const event = rawBall || (bf.o ? ballOutcomeByOverBall.get(bf.o.trim()) : undefined) || 'INFO';
      return {
        id: String(bf.id ?? idx),
        over: bf.o ?? '',
        text,
        event,
      };
    })
    .filter((c) => c.text.length > 0);

  const isBreak =
    !winner &&
    innings === 1 &&
    (overs === '20.0' || overs === '50.0' || wickets >= 10);
  if (isBreak) {
    status = 'INNINGS_BREAK';
  }

  const partnershipRaw = typeof sv3?.R === 'string' ? sv3.R.split('+')[0] : '';
  const partnership = partnershipRaw ? `${partnershipRaw}*` : undefined;

  const firstInningsScore = isBreak ? `${runs}/${wickets} (${overs} ov)` : undefined;
  const target = isBreak ? runs + 1 : undefined;

  const headline = commentary[0]?.text || title.replace(/\s*-\s*CREX$/, '') || 'Live Match Update';

  return {
    status,
    innings,
    battingTeam,
    runs,
    wickets,
    overs,
    ...(target ? { target } : {}),
    ...(firstInningsScore ? { firstInningsScore } : {}),
    ...(partnership ? { partnership } : {}),
    striker,
    nonStriker,
    bowler: bowlerName,
    ...(strikerStats ? { strikerStats } : {}),
    ...(nonStrikerStats ? { nonStrikerStats } : {}),
    ...(bowlerStats ? { bowlerStats } : {}),
    recentBalls,
    recentBallEvents,
    momentum,
    commentary,
    headline,
  };
}

/**
 * Vercel Serverless Cricket Proxy (`/api/matches/:id`)
 *
 * Supports:
 * 1. CREX live match slugs/keys (e.g. `crex:ind-vs-sl-1st-t20i-sri-lanka-tour-of-india-2026-match-updates-11AT`)
 * 2. CricAPI match UUIDs (when `CRICAPI_KEY` is configured)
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

  try {
    // Route 1: CREX live score URL/slug (no API key required)
    const isCrex = matchId.startsWith('crex:') || matchId.includes('match-updates-');
    if (isCrex) {
      const slug = matchId
        .replace(/^crex:/, '')
        .replace(/^https?:\/\/crex\.com\/cricket-live-score\//, '')
        .replace(/\/+$/, '');
      const crexRes = await fetch(`https://crex.com/cricket-live-score/${slug}`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
        },
      });
      if (!crexRes.ok) {
        return res.status(502).json({ error: `Upstream CREX HTTP ${crexRes.status}` });
      }
      const html = await crexRes.text();
      const parsed = parseCrexHtml(html);
      res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30');
      return res.status(200).json(parsed);
    }

    // Route 2: CricAPI UUID fallback
    const apiKey = process.env.CRICAPI_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'CRICAPI_KEY not configured on Vercel' });
    }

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
