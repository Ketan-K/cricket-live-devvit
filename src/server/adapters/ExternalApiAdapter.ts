import { redis } from '@devvit/web/server';
import { formatOvers, oversToBalls } from '../../shared/formats';
import type { BallEvent, MatchConfig, MatchState, MatchStatus } from '../../shared/types';
import type { FeedAdapter, FetchStateOptions } from './FeedAdapter';

const DEFAULT_CACHE_TTL_SECONDS = 20;
const CRICAPI_CACHE_TTL_SECONDS = 150; // ~2.5 min cache keeps 100 hits/day free tier covering a full T20 match

interface CricApiScoreEntry {
  r?: number;
  w?: number;
  o?: number;
  inning?: string;
}

interface CricApiBatterEntry {
  batsman?: { name?: string };
  dismissal?: string;
  'dismissal-text'?: string;
  r?: number;
  b?: number;
  '4s'?: number;
  '6s'?: number;
  sr?: number;
}

interface CricApiBowlerEntry {
  bowler?: { name?: string };
  o?: number;
  m?: number;
  r?: number;
  w?: number;
  eco?: number;
}

interface CricApiScorecardInning {
  inning?: string;
  batting?: CricApiBatterEntry[];
  bowling?: CricApiBowlerEntry[];
  extras?: { r?: number; b?: number; lb?: number; w?: number; nb?: number; p?: number };
  totals?: { R?: number; O?: number; W?: number };
}

interface CricApiMatchData {
  id?: string;
  name?: string;
  status?: string;
  venue?: string;
  tossWinner?: string;
  tossChoice?: string;
  matchWinner?: string;
  matchStarted?: boolean;
  matchEnded?: boolean;
  score?: CricApiScoreEntry[];
  scorecard?: CricApiScorecardInning[];
}

interface BigBallsLiveState {
  innings_number?: number;
  batting_team?: { id?: string; name?: string | null } | null;
  overs_bowled?: number;
  runs_scored?: number;
  wickets_fallen?: number;
  current_run_rate?: number | null;
  target?: number | null;
  required_run_rate?: number | null;
  dls_target?: number | null;
  result_method?: string | null;
}

interface BigBallsStateEnvelope {
  match_id?: string;
  state?: BigBallsLiveState | null;
  match?: {
    status?: string;
    home?: { name?: string; short_name?: string | null } | null;
    away?: { name?: string; short_name?: string | null } | null;
    score?: { home?: number; away?: number } | null;
  } | null;
}

/**
 * Pure parser that normalizes either:
 * 1. CricAPI `/v1/match_info` payloads (`{ data: { matchStarted, matchEnded, status, score: [...] } }`)
 * 2. Generic normalized cricket JSON (`{ runs, wickets, overs, status, headline, striker, bowler, recentBalls }`)
 *
 * Exported separately so it can be unit-tested without network or Redis.
 */
export function parseExternalCricketPayload(
  raw: Record<string, unknown>,
  config: MatchConfig
): Partial<MatchState> | null {
  // Case 1: Generic normalized JSON payload (e.g. custom Cloudflare Worker / relay)
  if (typeof raw.runs === 'number' || typeof raw.overs === 'string' || typeof raw.ballsBowled === 'number') {
    const statusRaw = typeof raw.status === 'string' ? raw.status.toUpperCase() : undefined;
    const validStatus: MatchStatus | undefined =
      statusRaw === 'UPCOMING' ||
      statusRaw === 'LIVE' ||
      statusRaw === 'INNINGS_BREAK' ||
      statusRaw === 'COMPLETED'
        ? statusRaw
        : undefined;

    const rawOvers = typeof raw.overs === 'string' ? raw.overs : undefined;
    const ballsBowled =
      typeof raw.ballsBowled === 'number'
        ? Math.max(0, Math.floor(raw.ballsBowled))
        : rawOvers !== undefined
          ? oversToBalls(rawOvers)
          : undefined;

    const recentBalls = Array.isArray(raw.recentBalls)
      ? raw.recentBalls.map(String).slice(-12)
      : undefined;

    const recentBallEvents = Array.isArray(raw.recentBallEvents)
      ? (raw.recentBallEvents as BallEvent[]).slice(-12)
      : undefined;

    return {
      ...(validStatus ? { status: validStatus } : {}),
      ...(typeof raw.innings === 'number' && raw.innings >= 1 && raw.innings <= 4
        ? { innings: raw.innings }
        : {}),
      ...(raw.battingTeam === 'A' || raw.battingTeam === 'B'
        ? { battingTeam: raw.battingTeam }
        : {}),
      ...(typeof raw.runs === 'number' ? { runs: raw.runs } : {}),
      ...(typeof raw.wickets === 'number' ? { wickets: raw.wickets } : {}),
      ...(rawOvers !== undefined ? { overs: rawOvers } : {}),
      ...(ballsBowled !== undefined ? { ballsBowled } : {}),
      ...(typeof raw.target === 'number' ? { target: raw.target } : {}),
      ...(typeof raw.firstInningsScore === 'string'
        ? { firstInningsScore: raw.firstInningsScore }
        : {}),
      ...(Array.isArray(raw.inningsSummaries)
        ? { inningsSummaries: raw.inningsSummaries as MatchState['inningsSummaries'] }
        : {}),
      ...(typeof raw.scheduledStart === 'string' ? { scheduledStart: raw.scheduledStart } : {}),
      ...(typeof raw.resultText === 'string' ? { resultText: raw.resultText } : {}),
      ...(typeof raw.toss === 'string' ? { toss: raw.toss } : {}),
      ...(typeof raw.powerplay === 'string' ? { powerplay: raw.powerplay } : {}),
      ...(typeof raw.partnership === 'string' ? { partnership: raw.partnership } : {}),
      ...(typeof raw.striker === 'string' ? { striker: raw.striker } : {}),
      ...(typeof raw.nonStriker === 'string' ? { nonStriker: raw.nonStriker } : {}),
      ...(typeof raw.bowler === 'string' ? { bowler: raw.bowler } : {}),
      ...(raw.strikerStats && typeof raw.strikerStats === 'object'
        ? { strikerStats: raw.strikerStats as MatchState['strikerStats'] }
        : {}),
      ...(raw.nonStrikerStats && typeof raw.nonStrikerStats === 'object'
        ? { nonStrikerStats: raw.nonStrikerStats as MatchState['nonStrikerStats'] }
        : {}),
      ...(raw.bowlerStats && typeof raw.bowlerStats === 'object'
        ? { bowlerStats: raw.bowlerStats as MatchState['bowlerStats'] }
        : {}),
      ...(Array.isArray(raw.scorecards)
        ? { scorecards: raw.scorecards as MatchState['scorecards'] }
        : {}),
      ...(Array.isArray(raw.commentary)
        ? { commentary: raw.commentary as MatchState['commentary'] }
        : {}),
      ...(Array.isArray(raw.momentum)
        ? { momentum: raw.momentum as MatchState['momentum'] }
        : {}),
      ...(recentBalls ? { recentBalls } : {}),
      ...(recentBallEvents ? { recentBallEvents } : {}),
      ...(raw.winProbability &&
      typeof raw.winProbability === 'object' &&
      typeof (raw.winProbability as { teamA?: unknown }).teamA === 'number'
        ? { winProbability: raw.winProbability as MatchState['winProbability'] }
        : {}),
      ...(typeof raw.headline === 'string' ? { headline: raw.headline } : {}),
      updatedAt: Date.now(),
    };
  }

  // Case 2: Big Ball Sports API `/v1/cricket/matches/{id}/state` (+ optional `match`) payload
  const rawData = raw.data as BigBallsStateEnvelope | undefined;
  if (rawData && typeof rawData === 'object' && ('state' in rawData || 'match' in rawData)) {
    const state = rawData.state;
    const matchInfo = rawData.match;
    const isFinishedMatch = matchInfo?.status === 'finished';

    if (!state || typeof state !== 'object') {
      if (isFinishedMatch && matchInfo?.score) {
        const homeName = matchInfo.home?.name ?? config.teamA.name;
        const awayName = matchInfo.away?.name ?? config.teamB.name;
        const homeScore = matchInfo.score.home ?? 0;
        const awayScore = matchInfo.score.away ?? 0;
        const winner =
          awayScore > homeScore ? awayName : homeScore > awayScore ? homeName : undefined;
        const resultText = winner
          ? `${winner} won (${homeName} ${homeScore} - ${awayScore} ${awayName})`
          : `${homeName} ${homeScore} - ${awayScore} ${awayName}`;
        return {
          status: 'COMPLETED',
          runs: Math.max(homeScore, awayScore),
          resultText,
          headline: resultText,
          updatedAt: Date.now(),
        };
      }
      return {
        status: 'UPCOMING',
        updatedAt: Date.now(),
      };
    }

    const innings = Math.min(4, Math.max(1, Number(state.innings_number) || 1));
    const teamName = (state.batting_team?.name ?? '').toLowerCase();
    const battingTeam: 'A' | 'B' =
      teamName &&
      (teamName.includes(config.teamB.name.toLowerCase()) ||
        teamName.includes(config.teamB.code.toLowerCase()))
        ? 'B'
        : 'A';

    let runs = typeof state.runs_scored === 'number' ? state.runs_scored : 0;
    const wickets = typeof state.wickets_fallen === 'number' ? state.wickets_fallen : 0;
    const oversStr = typeof state.overs_bowled === 'number' ? String(state.overs_bowled) : '0.0';
    const ballsBowled = oversToBalls(oversStr);
    const target =
      typeof state.dls_target === 'number'
        ? state.dls_target
        : typeof state.target === 'number'
          ? state.target
          : undefined;
    const isCompletedChase = innings === 2 && Boolean(target && target > 0 && runs >= target);
    const status: MatchStatus = isFinishedMatch || isCompletedChase ? 'COMPLETED' : 'LIVE';

    let resultText: string | undefined;
    if (isFinishedMatch && matchInfo?.score) {
      const homeName = matchInfo.home?.name ?? '';
      const awayName = matchInfo.away?.name ?? '';
      const homeScore = matchInfo.score.home;
      const awayScore = matchInfo.score.away;
      if (typeof homeScore === 'number' && typeof awayScore === 'number') {
        const battingTeamName = state.batting_team?.name?.toLowerCase() ?? '';
        const finalBattingRuns =
          battingTeamName && awayName.toLowerCase().includes(battingTeamName)
            ? awayScore
            : battingTeamName && homeName.toLowerCase().includes(battingTeamName)
              ? homeScore
              : undefined;
        if (typeof finalBattingRuns === 'number' && finalBattingRuns > runs) {
          runs = finalBattingRuns;
        }
        const winner =
          awayScore > homeScore ? awayName : homeScore > awayScore ? homeName : undefined;
        if (winner) {
          resultText = `${winner} won`;
        }
      }
    }

    let headline: string | undefined = resultText;
    if (!headline) {
      if (target && state.result_method) {
        headline = `Target ${target} (${state.result_method})`;
      } else if (typeof state.required_run_rate === 'number') {
        headline = `RRR ${state.required_run_rate.toFixed(2)}`;
      }
    }

    return {
      status,
      innings,
      battingTeam,
      runs,
      wickets,
      ballsBowled,
      overs: oversStr,
      ...(target ? { target } : {}),
      ...(resultText ? { resultText } : {}),
      ...(headline ? { headline } : {}),
      updatedAt: Date.now(),
    };
  }

  // Case 3: CricAPI `/v1/match_info` or `/v1/match_scorecard` payload
  const data = raw.data as CricApiMatchData | undefined;
  if (!data || typeof data !== 'object') {
    return null;
  }

  const scores = Array.isArray(data.score) ? data.score : [];
  const latestScore = scores[scores.length - 1];
  const firstScore = scores[0];

  let status: MatchStatus = 'UPCOMING';
  if (data.matchEnded || (typeof data.matchWinner === 'string' && data.matchWinner.trim())) {
    status = 'COMPLETED';
  } else if (data.matchStarted || scores.length > 0) {
    status = 'LIVE';
  }

  const innings = Math.min(4, Math.max(1, scores.length || 1));
  const inningLabel = (latestScore?.inning ?? '').toLowerCase();
  const battingTeam: 'A' | 'B' =
    inningLabel.includes(config.teamB.name.toLowerCase()) ||
    inningLabel.includes(config.teamB.code.toLowerCase())
      ? 'B'
      : 'A';

  const target =
    innings === 2 && typeof firstScore?.r === 'number' ? firstScore.r + 1 : undefined;
  const firstInningsScore =
    innings >= 2 && typeof firstScore?.r === 'number'
      ? `${firstScore.r}/${firstScore.w ?? 0} (${firstScore.o ?? 0} ov)`
      : undefined;

  const oversStr = typeof latestScore?.o === 'number' ? String(latestScore.o) : '0.0';
  const ballsBowled = oversToBalls(oversStr);

  const rawScorecard = Array.isArray(data.scorecard) ? data.scorecard : [];
  const scorecards = rawScorecard.map((inn, idx) => {
    const innLabel = (inn.inning ?? '').toLowerCase();
    const isTeamB =
      innLabel.includes(config.teamB.name.toLowerCase()) ||
      innLabel.includes(config.teamB.code.toLowerCase());
    const teamCode = isTeamB ? config.teamB.code : config.teamA.code;
    const teamName = isTeamB ? config.teamB.name : config.teamA.name;
    const matchedScore = scores[idx];
    const totalR = matchedScore?.r ?? inn.totals?.R ?? 0;
    const totalW = matchedScore?.w ?? inn.totals?.W ?? 0;
    const totalO = String(matchedScore?.o ?? inn.totals?.O ?? '0.0');
    const extrasStr =
      inn.extras && typeof inn.extras.r === 'number'
        ? `${inn.extras.r} (b ${inn.extras.b ?? 0}, lb ${inn.extras.lb ?? 0}, wd ${inn.extras.w ?? 0}, nb ${inn.extras.nb ?? 0})`
        : undefined;

    return {
      innings: idx + 1,
      teamCode,
      teamName,
      total: `${totalR}/${totalW}`,
      overs: totalO,
      ...(extrasStr ? { extras: extrasStr } : {}),
      batters: (inn.batting ?? []).map((b) => ({
        name: b.batsman?.name ?? 'Batter',
        runs: b.r ?? 0,
        balls: b.b ?? 0,
        fours: b['4s'] ?? 0,
        sixes: b['6s'] ?? 0,
        strikeRate: typeof b.sr === 'number' ? b.sr.toFixed(1) : undefined,
        dismissal: b['dismissal-text'] || b.dismissal || 'not out',
      })),
      bowlers: (inn.bowling ?? []).map((bw) => ({
        name: bw.bowler?.name ?? 'Bowler',
        overs: String(bw.o ?? '0'),
        maidens: bw.m ?? 0,
        runs: bw.r ?? 0,
        wickets: bw.w ?? 0,
        economy: typeof bw.eco === 'number' ? bw.eco.toFixed(2) : undefined,
      })),
    };
  });

  const latestCard = scorecards[scorecards.length - 1];
  const notOutBatters = (latestCard?.batters ?? []).filter(
    (b) =>
      !b.dismissal ||
      b.dismissal.toLowerCase() === 'not out' ||
      b.dismissal.toLowerCase() === 'batting'
  );
  const strikerStats = notOutBatters[0];
  const nonStrikerStats = notOutBatters[1];
  const bowlerStats = latestCard?.bowlers[latestCard.bowlers.length - 1];
  const toss =
    data.tossWinner && data.tossChoice
      ? `${data.tossWinner} won toss & ${data.tossChoice}`
      : undefined;

  return {
    status,
    innings,
    battingTeam,
    runs: typeof latestScore?.r === 'number' ? latestScore.r : 0,
    wickets: typeof latestScore?.w === 'number' ? latestScore.w : 0,
    ballsBowled,
    overs: oversStr,
    ...(target ? { target } : {}),
    ...(firstInningsScore ? { firstInningsScore } : {}),
    ...(toss ? { toss } : {}),
    ...(scorecards.length > 0 ? { scorecards } : {}),
    ...(strikerStats ? { striker: strikerStats.name, strikerStats } : {}),
    ...(nonStrikerStats ? { nonStriker: nonStrikerStats.name, nonStrikerStats } : {}),
    ...(bowlerStats ? { bowler: bowlerStats.name, bowlerStats } : {}),
    ...(status === 'COMPLETED' && typeof data.status === 'string' && data.status.trim()
      ? { resultText: data.status.trim() }
      : {}),
    ...(typeof data.status === 'string' && data.status.trim()
      ? { headline: data.status.trim() }
      : {}),
    updatedAt: Date.now(),
  };
}

/**
 * Pluggable external cricket API adapter.
 * Supports CricAPI (`https://api.cricapi.com/v1`) or any custom normalized JSON endpoint.
 * Requires the exact hostname to be allowlisted in `devvit.json` (`permissions.http.domains`).
 */
export class ExternalApiAdapter implements FeedAdapter {
  readonly mode = 'EXTERNAL_API' as const;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey?: string
  ) {}

  async fetchLatestState(
    config: MatchConfig,
    options?: FetchStateOptions
  ): Promise<Partial<MatchState> | null> {
    if (!this.baseUrl || !config.externalMatchId) {
      return null;
    }

    const cacheKey = `match:${config.matchId}:ext_cache`;
    if (!options?.bypassCache) {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as Partial<MatchState>;
      }
    }

    const trimmedBase = this.baseUrl.replace(/\/$/, '');
    const isCricApi = trimmedBase.includes('cricapi.com');
    const isBigBalls =
      trimmedBase.includes('bigballsdata.com') ||
      trimmedBase.includes('bbsgateway-production.up.railway.app');
    const normalizedExternalId = config.externalMatchId.includes('crex.com/cricket-live-score/')
      ? `crex:${(
          config.externalMatchId
            .replace(/^https?:\/\/(www\.)?crex\.com\/cricket-live-score\//, '')
            .split('?')[0] ?? ''
        ).replace(/\/+$/, '')}`
      : config.externalMatchId;

    let url: string;
    if (isCricApi) {
      url = `${trimmedBase}/match_scorecard?apikey=${encodeURIComponent(this.apiKey ?? '')}&id=${encodeURIComponent(normalizedExternalId)}`;
    } else if (isBigBalls) {
      const baseWithVersion = trimmedBase.endsWith('/v1') ? trimmedBase : `${trimmedBase}/v1`;
      url = `${baseWithVersion}/cricket/matches/${encodeURIComponent(normalizedExternalId)}/state`;
    } else {
      url = `${trimmedBase}/matches/${encodeURIComponent(normalizedExternalId)}`;
    }

    const headers: Record<string, string> | undefined = isBigBalls && this.apiKey
      ? { 'x-api-key': this.apiKey }
      : !isCricApi && this.apiKey
        ? { Authorization: `Bearer ${this.apiKey}` }
        : undefined;

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers,
      });
      if (!res.ok) {
        const provider = isCricApi ? 'CricAPI' : isBigBalls ? 'BigBalls API' : 'External API';
        throw new Error(`HTTP ${res.status} from ${provider}`);
      }

      const raw = (await res.json()) as Record<string, unknown>;
      if (raw.status === 'failure' && typeof raw.reason === 'string') {
        throw new Error(`CricAPI: ${raw.reason}`);
      }
      const errObj = raw.error as { message?: unknown } | undefined;
      if (errObj && typeof errObj.message === 'string') {
        throw new Error(`BigBalls API: ${errObj.message}`);
      }

      if (isBigBalls && raw.data && typeof raw.data === 'object') {
        const baseWithVersion = trimmedBase.endsWith('/v1') ? trimmedBase : `${trimmedBase}/v1`;
        const matchUrl = `${baseWithVersion}/cricket/matches/${encodeURIComponent(normalizedExternalId)}`;
        const matchRes = await fetch(matchUrl, { method: 'GET', headers }).catch(() => null);
        if (matchRes?.ok) {
          const matchJson = (await matchRes.json()) as { data?: unknown };
          if (matchJson?.data && typeof matchJson.data === 'object') {
            (raw.data as Record<string, unknown>).match = matchJson.data;
          }
        }
      }

      const normalized = parseExternalCricketPayload(raw, config);
      if (!normalized) {
        throw new Error('Unrecognized cricket payload format');
      }

      const ttlSeconds = isCricApi ? CRICAPI_CACHE_TTL_SECONDS : DEFAULT_CACHE_TTL_SECONDS;
      await redis.set(cacheKey, JSON.stringify(normalized), {
        expiration: new Date(Date.now() + ttlSeconds * 1000),
      });
      return normalized;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'External fetch failed');
    }
  }
}
