import { redis, settings } from '@devvit/web/server';
import { getMatchPhaseLabel } from '../../shared/formats';
import type { MatchConfig, MatchState } from '../../shared/types';
import { ExternalApiAdapter } from '../adapters/ExternalApiAdapter';
import { MatchService } from './MatchService';
import { PollService } from './PollService';

const DEFAULT_CRICAPI_BASE = 'https://api.cricapi.com/v1';

export interface ExternalMatchOption {
  id: string;
  label: string;
  title: string;
  series: string;
  teamAName: string;
  teamBName: string;
  teamACode: string;
  teamBCode: string;
  status: string;
}

function toTeamCode(name: string, shortName?: string | null): string {
  if (shortName && shortName.trim()) return shortName.trim().toUpperCase().slice(0, 4);
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 4);
  }
  return name.trim().toUpperCase().slice(0, 3) || 'TM';
}

export class FeedSyncService {
  static async listAvailableMatches(query?: string): Promise<ExternalMatchOption[]> {
    const { hasKey, baseUrl, apiKey } = await this.getAdapterWithKey();
    if (!hasKey || !apiKey) return [];

    const cacheKey = 'ext:matches:list:v1';
    let options: ExternalMatchOption[] | null = null;
    try {
      const cached = await redis.get(cacheKey);
      if (cached) options = JSON.parse(cached) as ExternalMatchOption[];
    } catch {
      // Ignore cache read error
    }

    if (!options) {
      const trimmedBase = baseUrl.replace(/\/$/, '');
      const isBigBalls =
        trimmedBase.includes('bigballsdata.com') ||
        trimmedBase.includes('bbsgateway-production.up.railway.app');

      try {
        if (isBigBalls) {
          const baseWithVersion = trimmedBase.endsWith('/v1') ? trimmedBase : `${trimmedBase}/v1`;
          const today = new Date().toISOString().slice(0, 10);
          const [todayRes, recentRes] = await Promise.all([
            fetch(`${baseWithVersion}/cricket/matches?date=${today}&tz=Asia/Kolkata&limit=25`, {
              headers: { 'x-api-key': apiKey },
            }).catch((err) => {
              console.error('[listAvailableMatches] today fetch error:', err);
              return null;
            }),
            fetch(`${baseWithVersion}/cricket/matches?limit=25`, {
              headers: { 'x-api-key': apiKey },
            }).catch((err) => {
              console.error('[listAvailableMatches] recent fetch error:', err);
              return null;
            }),
          ]);

          type BBMatch = {
            id?: string;
            league?: string;
            status?: string;
            kickoff_utc?: string;
            home?: { name?: string; short_name?: string | null } | null;
            away?: { name?: string; short_name?: string | null } | null;
          };
          const combined: BBMatch[] = [];
          const seen = new Set<string>();
          for (const res of [todayRes, recentRes]) {
            if (!res) continue;
            if (!res.ok) {
              console.error('[listAvailableMatches] BigBalls HTTP', res.status, await res.text().catch(() => ''));
              continue;
            }
            const json = (await res.json()) as { data?: BBMatch[] };
            for (const m of json.data ?? []) {
              if (m.id && !seen.has(m.id)) {
                seen.add(m.id);
                combined.push(m);
              }
            }
          }

          options = combined
            .filter((m) => m.id && m.home?.name && m.away?.name)
            .map((m) => {
              const homeName = m.home!.name!;
              const awayName = m.away!.name!;
              const teamACode = toTeamCode(homeName, m.home?.short_name);
              const teamBCode = toTeamCode(awayName, m.away?.short_name);
              const dateStr = m.kickoff_utc ? m.kickoff_utc.slice(0, 10) : '';
              const st = (m.status ?? 'scheduled').toUpperCase();
              return {
                id: m.id!,
                label: `${teamACode} vs ${teamBCode} (${dateStr}) · ${st} — ${m.league ?? 'Cricket'}`,
                title: `${homeName} vs ${awayName}`,
                series: m.league ?? 'Cricket Series',
                teamAName: homeName,
                teamBName: awayName,
                teamACode,
                teamBCode,
                status: st,
              };
            });
        } else if (trimmedBase.includes('cricapi.com')) {
          type CricMatchItem = {
            id?: string;
            name?: string;
            status?: string;
            date?: string;
            matchStarted?: boolean;
            matchEnded?: boolean;
            teams?: string[];
          };
          const [curRes, matRes] = await Promise.all([
            fetch(`${trimmedBase}/currentMatches?apikey=${encodeURIComponent(apiKey)}&offset=0`).catch(
              () => null
            ),
            fetch(`${trimmedBase}/matches?apikey=${encodeURIComponent(apiKey)}&offset=0`).catch(
              () => null
            ),
          ]);
          const combined: CricMatchItem[] = [];
          const seen = new Set<string>();
          for (const res of [curRes, matRes]) {
            if (!res?.ok) continue;
            const json = (await res.json()) as { data?: CricMatchItem[] };
            for (const m of json.data ?? []) {
              if (m.id && m.name && !seen.has(m.id)) {
                seen.add(m.id);
                combined.push(m);
              }
            }
          }
          options = combined.map((m) => {
            const teamAName = m.teams?.[0] ?? 'Team A';
            const teamBName = m.teams?.[1] ?? 'Team B';
            const teamACode = toTeamCode(teamAName);
            const teamBCode = toTeamCode(teamBName);
            const st = m.matchEnded ? 'FINISHED' : m.matchStarted ? 'LIVE' : 'SCHEDULED';
            const dateStr = m.date ? ` (${m.date})` : '';
            return {
              id: m.id!,
              label: `${m.name}${dateStr} · ${st} (${m.status ?? ''})`,
              title: m.name!,
              series: 'Live Cricket Series',
              teamAName,
              teamBName,
              teamACode,
              teamBCode,
              status: st,
            };
          });
        }
      } catch (err) {
        console.error('[listAvailableMatches] error:', err);
        options = [];
      }

      options = options ?? [];
      if (options.length > 0) {
        await redis
          .set(cacheKey, JSON.stringify(options), { expiration: new Date(Date.now() + 60_000) })
          .catch(() => {});
      }
    }

    const q = query?.trim().toLowerCase();
    if (!q) return options;

    const TEAM_ALIASES: Record<string, string> = {
      ind: 'india',
      sl: 'sri lanka',
      aus: 'australia',
      eng: 'england',
      sa: 'south africa',
      nz: 'new zealand',
      pak: 'pakistan',
      ban: 'bangladesh',
      wi: 'west indies',
      afg: 'afghanistan',
    };
    const searchTerm = TEAM_ALIASES[q] ?? q;
    let filtered = options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.label.toLowerCase().includes(searchTerm) ||
        o.teamAName.toLowerCase().includes(searchTerm) ||
        o.teamBName.toLowerCase().includes(searchTerm) ||
        o.series.toLowerCase().includes(searchTerm)
    );

    if (filtered.length === 0 && baseUrl.includes('cricapi.com') && apiKey) {
      try {
        const sRes = await fetch(
          `${baseUrl.replace(/\/$/, '')}/series?apikey=${encodeURIComponent(apiKey)}&offset=0&search=${encodeURIComponent(searchTerm)}`
        );
        if (sRes.ok) {
          const sJson = (await sRes.json()) as {
            data?: Array<{ id?: string; name?: string; startDate?: string }>;
          };
          const recentSeries = (sJson.data ?? [])
            .filter((s) => s.id && s.name)
            .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))
            .slice(0, 3);
          const infoResponses = await Promise.all(
            recentSeries.map((s) =>
              fetch(
                `${baseUrl.replace(/\/$/, '')}/series_info?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(s.id!)}`
              ).catch(() => null)
            )
          );
          const extra: ExternalMatchOption[] = [];
          const seen = new Set(options.map((o) => o.id));
          for (const ir of infoResponses) {
            if (!ir?.ok) continue;
            const ij = (await ir.json()) as {
              data?: {
                info?: { name?: string };
                matchList?: Array<{
                  id?: string;
                  name?: string;
                  status?: string;
                  date?: string;
                  matchStarted?: boolean;
                  matchEnded?: boolean;
                  teams?: string[];
                }>;
              };
            };
            const seriesName = ij.data?.info?.name ?? 'Cricket Series';
            for (const m of ij.data?.matchList ?? []) {
              if (!m.id || !m.name || seen.has(m.id)) continue;
              seen.add(m.id);
              const teamAName = m.teams?.[0] ?? 'Team A';
              const teamBName = m.teams?.[1] ?? 'Team B';
              const st = m.matchEnded ? 'FINISHED' : m.matchStarted ? 'LIVE' : 'SCHEDULED';
              const dateStr = m.date ? ` (${m.date})` : '';
              extra.push({
                id: m.id,
                label: `${m.name}${dateStr} · ${st} (${m.status ?? ''})`,
                title: m.name,
                series: seriesName,
                teamAName,
                teamBName,
                teamACode: toTeamCode(teamAName),
                teamBCode: toTeamCode(teamBName),
                status: st,
              });
            }
          }
          filtered = extra;
        }
      } catch {
        // Ignore series search fallback error
      }
    }

    return filtered;
  }

  private static async getAdapterWithKey(): Promise<{
    adapter: ExternalApiAdapter;
    hasKey: boolean;
    baseUrl: string;
    apiKey?: string;
  }> {
    const [settingKey, settingBase] = await Promise.all([
      settings.get<string>('cricketApiKey').catch(() => undefined),
      settings.get<string>('cricketApiBaseUrl').catch(() => undefined),
    ]);

    const apiKey = settingKey?.trim() || undefined;
    const baseUrl = settingBase?.trim() || DEFAULT_CRICAPI_BASE;
    return {
      adapter: new ExternalApiAdapter(baseUrl, apiKey),
      hasKey: Boolean(apiKey),
      baseUrl,
      apiKey,
    };
  }

  private static async getAdapter(): Promise<{
    adapter: ExternalApiAdapter;
    hasKey: boolean;
    baseUrl: string;
  }> {
    const { adapter, hasKey, baseUrl } = await this.getAdapterWithKey();
    return { adapter, hasKey, baseUrl };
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

    const { adapter, hasKey } = await this.getAdapter();
    if (!hasKey) {
      return {
        state: null,
        error: 'cricketApiKey is not configured in Reddit App Settings.',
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
