import { redis, settings } from '@devvit/web/server';
import type { MatchConfig, MatchState } from '../../shared/types';
import { ExternalApiAdapter } from '../adapters/ExternalApiAdapter';
import { MatchService } from './MatchService';

const DEFAULT_CRICAPI_BASE = 'https://api.cricapi.com/v1';

export class FeedSyncService {
  private static async getAdapter(): Promise<ExternalApiAdapter> {
    const [apiKey, baseUrl] = await Promise.all([
      settings.get<string>('cricketApiKey'),
      settings.get<string>('cricketApiBaseUrl'),
    ]);
    return new ExternalApiAdapter(baseUrl || DEFAULT_CRICAPI_BASE, apiKey);
  }

  /**
   * Syncs a single match from its configured external cricket feed
   * and broadcasts `SCORE_UPDATE` if new data is returned.
   */
  static async syncMatch(matchId: string): Promise<MatchState | null> {
    const config = await MatchService.getConfig(matchId);
    if (config.feedMode !== 'EXTERNAL_API' || !config.externalMatchId) {
      return null;
    }

    const adapter = await this.getAdapter();
    const patch = await adapter.fetchLatestState(config);
    if (!patch) return null;

    const { state } = await MatchService.updateScore(matchId, patch);
    return state;
  }

  /**
   * Syncs all active (`UPCOMING` / `LIVE` / `INNINGS_BREAK`) matches configured
   * with `feedMode === 'EXTERNAL_API'`. Triggered by the Devvit Scheduler cron.
   */
  static async syncAllActiveMatches(): Promise<number> {
    const allConfigs = await redis.hGetAll('events:index');
    let syncedCount = 0;

    for (const rawConfig of Object.values(allConfigs)) {
      const config = JSON.parse(rawConfig) as MatchConfig;
      if (config.feedMode !== 'EXTERNAL_API' || !config.externalMatchId) continue;

      const state = await MatchService.getState(config.matchId);
      if (state.status === 'COMPLETED') continue;

      const updated = await this.syncMatch(config.matchId);
      if (updated) syncedCount += 1;
    }

    return syncedCount;
  }
}
