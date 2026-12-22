import { redis } from '@devvit/web/server';
import type { MatchConfig, MatchState } from '../../shared/types';
import type { FeedAdapter } from './FeedAdapter';

const CACHE_TTL_SECONDS = 20;

/**
 * Pluggable external cricket API adapter.
 * Requires the exact API hostname to be allowlisted in devvit.json (`permissions.http.domains`)
 * and approved by Reddit before production use.
 */
export class ExternalApiAdapter implements FeedAdapter {
  readonly mode = 'EXTERNAL_API' as const;

  constructor(private readonly endpointBaseUrl?: string) {}

  async fetchLatestState(config: MatchConfig): Promise<Partial<MatchState> | null> {
    if (!this.endpointBaseUrl || !config.externalMatchId) {
      return null;
    }

    const cacheKey = `match:${config.matchId}:ext_cache`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as Partial<MatchState>;
    }

    try {
      const url = `${this.endpointBaseUrl.replace(/\/$/, '')}/matches/${encodeURIComponent(config.externalMatchId)}`;
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) return null;

      const raw = (await res.json()) as Record<string, unknown>;
      const normalized: Partial<MatchState> = {
        runs: typeof raw.runs === 'number' ? raw.runs : undefined,
        wickets: typeof raw.wickets === 'number' ? raw.wickets : undefined,
        overs: typeof raw.overs === 'string' ? raw.overs : undefined,
        headline: typeof raw.headline === 'string' ? raw.headline : undefined,
        updatedAt: Date.now(),
      };

      await redis.set(cacheKey, JSON.stringify(normalized), {
        expiration: new Date(Date.now() + CACHE_TTL_SECONDS * 1000),
      });
      return normalized;
    } catch {
      return null;
    }
  }
}
