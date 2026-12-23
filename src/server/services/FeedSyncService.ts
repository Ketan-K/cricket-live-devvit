import { redis, settings } from '@devvit/web/server';
import { getMatchPhaseLabel } from '../../shared/formats';
import type { MatchConfig, MatchState } from '../../shared/types';
import { ExternalApiAdapter } from '../adapters/ExternalApiAdapter';
import { MatchService } from './MatchService';
import { PollService } from './PollService';

const DEFAULT_CRICAPI_BASE = 'https://api.cricapi.com/v1';

export class FeedSyncService {
  private static async getAdapter(): Promise<{
    adapter: ExternalApiAdapter;
    hasKey: boolean;
    baseUrl: string;
  }> {
    const envKey = process.env.CRICAPI_KEY?.trim();
    const envBase = process.env.CRICAPI_BASE_URL?.trim();

    const [settingKey, settingBase] = await Promise.all([
      envKey ? Promise.resolve(envKey) : settings.get<string>('cricketApiKey').catch(() => undefined),
      envBase
        ? Promise.resolve(envBase)
        : settings.get<string>('cricketApiBaseUrl').catch(() => undefined),
    ]);

    const apiKey = envKey || settingKey;
    const baseUrl = envBase || settingBase || DEFAULT_CRICAPI_BASE;
    return {
      adapter: new ExternalApiAdapter(baseUrl, apiKey),
      hasKey: Boolean(apiKey),
      baseUrl,
    };
  }

  /**
   * Syncs a single match from its configured external cricket feed
   * and broadcasts `SCORE_UPDATE` if new data is returned.
   */
  static async syncMatch(
    matchId: string,
    options?: { bypassCache?: boolean }
  ): Promise<{ state: MatchState | null; error?: string }> {
    const config = await MatchService.getConfig(matchId);
    if (config.feedMode !== 'EXTERNAL_API' || !config.externalMatchId) {
      return { state: null, error: 'Set Feed Mode to Auto API and provide External Match ID.' };
    }

    const { adapter, hasKey, baseUrl } = await this.getAdapter();
    const isCrexOrProxy =
      config.externalMatchId.includes('crex.com') ||
      config.externalMatchId.startsWith('crex:') ||
      !baseUrl.includes('cricapi.com');

    if (!hasKey && !isCrexOrProxy) {
      return {
        state: null,
        error: 'CRICAPI_KEY is not configured in .env or Reddit App Settings.',
      };
    }

    try {
      const patch = await adapter.fetchLatestState(config, {
        bypassCache: options?.bypassCache,
      });
      if (!patch) {
        return { state: null, error: 'No score data returned from external API.' };
      }
      const { state } = await MatchService.updateScore(matchId, patch);
      await this.maybeAutoLaunchPoll(config, state);
      return { state };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'External API sync failed';
      return { state: null, error: msg };
    }
  }

  /**
   * Automatically launches a contextual Live Poll once per match phase
   * (Powerplay, Middle Overs, Death Overs, Innings Break) so mods don't
   * have to create polls manually during a live match.
   */
  static async maybeAutoLaunchPoll(config: MatchConfig, state: MatchState): Promise<void> {
    if (state.status !== 'LIVE' && state.status !== 'INNINGS_BREAK') return;

    const phase =
      state.status === 'INNINGS_BREAK'
        ? 'INNINGS_BREAK'
        : getMatchPhaseLabel(state.overs, config.format) ?? 'LIVE';
    const phaseKey = `match:${config.matchId}:auto_poll:inn${state.innings}:${phase}`;
    const alreadyCreated = await redis.get(phaseKey);
    if (alreadyCreated) return;

    const batting = state.battingTeam === 'A' ? config.teamA.code : config.teamB.code;
    let question = `Who wins ${config.teamA.code} vs ${config.teamB.code} from here?`;
    let options = [`${config.teamA.code} Win`, `${config.teamB.code} Win`];

    if (phase.startsWith('PP1')) {
      question = `${batting} Powerplay (Overs 1–6) score prediction?`;
      options = ['Under 45', '45–55', '56+ Firework'];
    } else if (phase === 'Death Overs') {
      question = `Death overs drama! How many runs in the last 5 overs?`;
      options = ['Under 45', '45–60', '60+ Carnage'];
    } else if (state.status === 'INNINGS_BREAK' && state.target) {
      question = `Target ${state.target}! Will ${config.teamA.code} or ${config.teamB.code} take it?`;
      options = [`Chased down!`, `Defended!`];
    }

    await PollService.createPoll(config.matchId, question, options);
    await redis.set(phaseKey, '1');
  }

  /**
   * Syncs all active (`UPCOMING` / `LIVE` / `INNINGS_BREAK`) matches configured
   * with `feedMode === 'EXTERNAL_API'`. Triggered by the Devvit Scheduler cron.
   */
  static async syncAllActiveMatches(): Promise<number> {
    const activeMap = await redis.hGetAll('events:active');
    let candidateIds = Object.keys(activeMap);

    // One-time backfill of `events:active` from `events:index` for legacy matches
    if (candidateIds.length === 0 && !(await redis.get('events:active:backfilled'))) {
      const allConfigs = await redis.hGetAll('events:index');
      const entries = Object.values(allConfigs).map((raw) => JSON.parse(raw) as MatchConfig);
      const nonCompleted: string[] = [];
      for (const c of entries) {
        if (c.feedMode !== 'EXTERNAL_API' || !c.externalMatchId) continue;
        const ticker = await MatchService.getTicker(c.matchId);
        if (ticker.status !== 'COMPLETED') {
          nonCompleted.push(c.matchId);
        }
      }
      candidateIds = nonCompleted;
      if (candidateIds.length > 0) {
        await redis.hSet(
          'events:active',
          Object.fromEntries(candidateIds.map((id) => [id, '1']))
        );
      }
      await redis.set('events:active:backfilled', '1');
    }

    if (candidateIds.length === 0) return 0;

    let syncedCount = 0;
    const BATCH_SIZE = 5;

    for (let i = 0; i < candidateIds.length; i += BATCH_SIZE) {
      const batch = candidateIds.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map(async (matchId) => {
          const [config, ticker] = await Promise.all([
            MatchService.getConfig(matchId),
            MatchService.getTicker(matchId),
          ]);

          if (ticker.status === 'COMPLETED') {
            await redis.hDel('events:active', [matchId]);
            return false;
          }

          if (config.feedMode !== 'EXTERNAL_API' || !config.externalMatchId) {
            return false;
          }

          // Smart throttling: poll UPCOMING matches every 3 minutes instead of every 1 minute
          if (ticker.status === 'UPCOMING' && Date.now() - ticker.updatedAt < 180_000) {
            return false;
          }

          const { state: updated } = await this.syncMatch(matchId);
          return Boolean(updated);
        })
      );

      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) {
          syncedCount += 1;
        }
      }
    }

    return syncedCount;
  }
}
