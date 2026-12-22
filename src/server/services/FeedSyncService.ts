import { redis, settings } from '@devvit/web/server';
import type { MatchConfig, MatchState } from '../../shared/types';
import { ExternalApiAdapter } from '../adapters/ExternalApiAdapter';
import { MatchService } from './MatchService';

const DEFAULT_CRICAPI_BASE = 'https://api.cricapi.com/v1';
const REDIS_API_KEY = 'config:cricket_api_key';
const REDIS_API_BASE = 'config:cricket_api_base_url';

export class FeedSyncService {
  static async saveApiCredentials(apiKey?: string, baseUrl?: string): Promise<void> {
    if (apiKey !== undefined && apiKey.trim()) {
      await redis.set(REDIS_API_KEY, apiKey.trim());
    }
    if (baseUrl !== undefined && baseUrl.trim()) {
      await redis.set(REDIS_API_BASE, baseUrl.trim());
    }
  }

  private static async getAdapter(): Promise<{ adapter: ExternalApiAdapter; hasKey: boolean }> {
    const [redisKey, redisBase, settingKey, settingBase] = await Promise.all([
      redis.get(REDIS_API_KEY),
      redis.get(REDIS_API_BASE),
      settings.get<string>('cricketApiKey').catch(() => undefined),
      settings.get<string>('cricketApiBaseUrl').catch(() => undefined),
    ]);
    const apiKey = redisKey || settingKey;
    const baseUrl = redisBase || settingBase || DEFAULT_CRICAPI_BASE;
    return {
      adapter: new ExternalApiAdapter(baseUrl, apiKey),
      hasKey: Boolean(apiKey),
    };
  }

  /**
   * Syncs a single match from its configured external cricket feed
   * and broadcasts `SCORE_UPDATE` if new data is returned.
   */
  static async syncMatch(matchId: string): Promise<{ state: MatchState | null; error?: string }> {
    const config = await MatchService.getConfig(matchId);
    if (config.feedMode !== 'EXTERNAL_API' || !config.externalMatchId) {
      return { state: null, error: 'Set Feed Mode to Auto API and provide External Match ID.' };
    }

    const { adapter, hasKey } = await this.getAdapter();
    if (!hasKey) {
      return { state: null, error: 'API Key missing — paste your CricAPI key above and save.' };
    }

    try {
      const patch = await adapter.fetchLatestState(config);
      if (!patch) {
        return { state: null, error: 'No score data returned from external API.' };
      }
      const { state } = await MatchService.updateScore(matchId, patch);
      return { state };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'External API sync failed';
      return { state: null, error: msg };
    }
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

      const { state: updated } = await this.syncMatch(config.matchId);
      if (updated) syncedCount += 1;
    }

    return syncedCount;
  }
}
