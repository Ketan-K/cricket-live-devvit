import { redis } from '@devvit/web/server';
import type { MatchConfig, MatchState, MatchStatus } from '../../shared/types';
import type { FeedAdapter } from './FeedAdapter';

const CACHE_TTL_SECONDS = 20;

interface CricApiScoreEntry {
  r?: number;
  w?: number;
  o?: number;
  inning?: string;
}

interface CricApiMatchData {
  id?: string;
  name?: string;
  status?: string;
  matchStarted?: boolean;
  matchEnded?: boolean;
  score?: CricApiScoreEntry[];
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
  if (typeof raw.runs === 'number' || typeof raw.overs === 'string') {
    const statusRaw = typeof raw.status === 'string' ? raw.status.toUpperCase() : undefined;
    const validStatus: MatchStatus | undefined =
      statusRaw === 'UPCOMING' ||
      statusRaw === 'LIVE' ||
      statusRaw === 'INNINGS_BREAK' ||
      statusRaw === 'COMPLETED'
        ? statusRaw
        : undefined;

    return {
      ...(validStatus ? { status: validStatus } : {}),
      ...(typeof raw.innings === 'number' && (raw.innings === 1 || raw.innings === 2)
        ? { innings: raw.innings }
        : {}),
      ...(raw.battingTeam === 'A' || raw.battingTeam === 'B'
        ? { battingTeam: raw.battingTeam }
        : {}),
      ...(typeof raw.runs === 'number' ? { runs: raw.runs } : {}),
      ...(typeof raw.wickets === 'number' ? { wickets: raw.wickets } : {}),
      ...(typeof raw.overs === 'string' ? { overs: raw.overs } : {}),
      ...(typeof raw.target === 'number' ? { target: raw.target } : {}),
      ...(typeof raw.toss === 'string' ? { toss: raw.toss } : {}),
      ...(typeof raw.powerplay === 'string' ? { powerplay: raw.powerplay } : {}),
      ...(typeof raw.partnership === 'string' ? { partnership: raw.partnership } : {}),
      ...(typeof raw.striker === 'string' ? { striker: raw.striker } : {}),
      ...(typeof raw.nonStriker === 'string' ? { nonStriker: raw.nonStriker } : {}),
      ...(typeof raw.bowler === 'string' ? { bowler: raw.bowler } : {}),
      ...(Array.isArray(raw.recentBalls)
        ? { recentBalls: raw.recentBalls.map(String).slice(-12) }
        : {}),
      ...(typeof raw.headline === 'string' ? { headline: raw.headline } : {}),
      updatedAt: Date.now(),
    };
  }

  // Case 2: CricAPI `/v1/match_info` payload
  const data = raw.data as CricApiMatchData | undefined;
  if (!data || typeof data !== 'object') {
    return null;
  }

  const scores = Array.isArray(data.score) ? data.score : [];
  const latestScore = scores[scores.length - 1];
  const firstScore = scores[0];

  let status: MatchStatus = 'UPCOMING';
  if (data.matchEnded) {
    status = 'COMPLETED';
  } else if (data.matchStarted) {
    status = 'LIVE';
  }

  const innings: 1 | 2 = scores.length >= 2 ? 2 : 1;
  const inningLabel = (latestScore?.inning ?? '').toLowerCase();
  const battingTeam: 'A' | 'B' =
    inningLabel.includes(config.teamB.name.toLowerCase()) ||
    inningLabel.includes(config.teamB.code.toLowerCase())
      ? 'B'
      : 'A';

  const target =
    innings === 2 && typeof firstScore?.r === 'number' ? firstScore.r + 1 : undefined;

  return {
    status,
    innings,
    battingTeam,
    runs: typeof latestScore?.r === 'number' ? latestScore.r : 0,
    wickets: typeof latestScore?.w === 'number' ? latestScore.w : 0,
    overs: typeof latestScore?.o === 'number' ? String(latestScore.o) : '0.0',
    ...(target ? { target } : {}),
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

  async fetchLatestState(config: MatchConfig): Promise<Partial<MatchState> | null> {
    if (!this.baseUrl || !config.externalMatchId) {
      return null;
    }

    const cacheKey = `match:${config.matchId}:ext_cache`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as Partial<MatchState>;
    }

    const trimmedBase = this.baseUrl.replace(/\/$/, '');
    const isCricApi = trimmedBase.includes('cricapi.com');
    const url = isCricApi
      ? `${trimmedBase}/match_info?apikey=${encodeURIComponent(this.apiKey ?? '')}&id=${encodeURIComponent(config.externalMatchId)}`
      : `${trimmedBase}/matches/${encodeURIComponent(config.externalMatchId)}`;

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: !isCricApi && this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : undefined,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${isCricApi ? 'CricAPI' : 'External API'}`);
      }

      const raw = (await res.json()) as Record<string, unknown>;
      if (raw.status === 'failure' && typeof raw.reason === 'string') {
        throw new Error(`CricAPI: ${raw.reason}`);
      }

      const normalized = parseExternalCricketPayload(raw, config);
      if (!normalized) {
        throw new Error('Unrecognized cricket payload format');
      }

      await redis.set(cacheKey, JSON.stringify(normalized), {
        expiration: new Date(Date.now() + CACHE_TTL_SECONDS * 1000),
      });
      return normalized;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'External fetch failed');
    }
  }
}
