import { redis, realtime } from '@devvit/web/server';
import type { JsonValue } from '@devvit/web/shared';
import { computeRequiredRunRate, computeRunRate, toRealtimeChannel } from '../../shared/formats';
import type {
  MatchConfig,
  MatchFormat,
  MatchSnapshot,
  MatchState,
  OverSummary,
  RealtimeEvent,
} from '../../shared/types';
import { PollService } from './PollService';
import { DugoutService } from './DugoutService';
import { GoldService } from '../monetization/GoldService';

const DEFAULT_MATCH_ID = 'demo-match';

function postMatchKey(postId: string): string {
  return `post:${postId}:matchId`;
}

function stateKey(matchId: string): string {
  return `match:${matchId}:state`;
}

function momentumKey(matchId: string): string {
  return `match:${matchId}:momentum`;
}

function configKey(): string {
  return 'events:index';
}

export function createInitialState(headline = 'Match Center ready. Waiting for first ball.'): MatchState {
  return {
    status: 'UPCOMING',
    innings: 1,
    battingTeam: 'A',
    runs: 0,
    wickets: 0,
    overs: '0.0',
    runRate: '0.00',
    striker: 'Opening Batter 1',
    nonStriker: 'Opening Batter 2',
    bowler: 'Opening Bowler',
    recentBalls: [],
    headline,
    updatedAt: Date.now(),
  };
}

export interface CreateMatchInput {
  matchId: string;
  title: string;
  series: string;
  format: MatchFormat;
  venue: string;
  teamACode: string;
  teamAName: string;
  teamAColor?: string;
  teamBCode: string;
  teamBName: string;
  teamBColor?: string;
  squadA?: string[];
  squadB?: string[];
  externalMatchId?: string;
}

export class MatchService {
  static realtimeChannel(matchId: string): string {
    return toRealtimeChannel(matchId);
  }

  static async bindPostToMatch(postId: string, matchId: string): Promise<void> {
    await redis.set(postMatchKey(postId), matchId);
  }

  static async resolveMatchId(postId?: string): Promise<string> {
    if (!postId) return DEFAULT_MATCH_ID;
    const mapped = await redis.get(postMatchKey(postId));
    return mapped ?? DEFAULT_MATCH_ID;
  }

  static async createMatch(input: CreateMatchInput): Promise<MatchConfig> {
    const config: MatchConfig = {
      matchId: input.matchId.trim().toLowerCase(),
      title: input.title.trim(),
      series: input.series.trim() || 'Live Cricket Series',
      format: input.format,
      venue: input.venue.trim() || 'Stadium',
      teamA: {
        code: input.teamACode.trim().toUpperCase(),
        name: input.teamAName.trim(),
        color: input.teamAColor ?? '#0ea5e9',
      },
      teamB: {
        code: input.teamBCode.trim().toUpperCase(),
        name: input.teamBName.trim(),
        color: input.teamBColor ?? '#6366f1',
      },
      squadA: input.squadA && input.squadA.length > 0 ? input.squadA : [`${input.teamACode.toUpperCase()} Captain`, `${input.teamACode.toUpperCase()} Opener`, `${input.teamACode.toUpperCase()} All-Rounder`, `${input.teamACode.toUpperCase()} Pacer`],
      squadB: input.squadB && input.squadB.length > 0 ? input.squadB : [`${input.teamBCode.toUpperCase()} Captain`, `${input.teamBCode.toUpperCase()} Opener`, `${input.teamBCode.toUpperCase()} All-Rounder`, `${input.teamBCode.toUpperCase()} Spinner`],
      feedMode: input.externalMatchId?.trim() ? 'EXTERNAL_API' : 'MOD_CONTROL',
      ...(input.externalMatchId?.trim() ? { externalMatchId: input.externalMatchId.trim() } : {}),
      createdAt: Date.now(),
    };

    const initialState = createInitialState(`${config.teamA.code} vs ${config.teamB.code} — Toss & Match Updates`);

    await Promise.all([
      redis.hSet(configKey(), { [config.matchId]: JSON.stringify(config) }),
      redis.set(stateKey(config.matchId), JSON.stringify(initialState)),
      redis.set(momentumKey(config.matchId), JSON.stringify([])),
    ]);

    return config;
  }

  static async updateFeedConfig(
    matchId: string,
    feedMode: MatchConfig['feedMode'],
    externalMatchId?: string
  ): Promise<MatchConfig> {
    const current = await this.getConfig(matchId);
    const updated: MatchConfig = {
      ...current,
      feedMode,
      externalMatchId: externalMatchId?.trim() || undefined,
    };
    await redis.hSet(configKey(), { [matchId]: JSON.stringify(updated) });
    return updated;
  }

  static async getConfig(matchId: string): Promise<MatchConfig> {
    const raw = await redis.hGet(configKey(), matchId);
    if (raw) {
      return JSON.parse(raw) as MatchConfig;
    }

    // Fallback config if opened in an uninitialized/demo context
    return {
      matchId,
      title: 'CreasePulse Live Match Center',
      series: 'Live Cricket Event',
      format: 'T20',
      venue: 'Main Stadium',
      teamA: { code: 'TEAM A', name: 'Home XI', color: '#0ea5e9' },
      teamB: { code: 'TEAM B', name: 'Away XI', color: '#6366f1' },
      squadA: ['Team A Captain', 'Team A Opener', 'Team A Bowler'],
      squadB: ['Team B Captain', 'Team B Opener', 'Team B Bowler'],
      feedMode: 'MOD_CONTROL',
      createdAt: Date.now(),
    };
  }

  static async getState(matchId: string): Promise<MatchState> {
    const raw = await redis.get(stateKey(matchId));
    if (raw) {
      return JSON.parse(raw) as MatchState;
    }
    return createInitialState();
  }

  static async getMomentum(matchId: string): Promise<OverSummary[]> {
    const raw = await redis.get(momentumKey(matchId));
    if (!raw) return [];
    return JSON.parse(raw) as OverSummary[];
  }

  static async updateScore(
    matchId: string,
    patch: Partial<MatchState>,
    newOver?: OverSummary
  ): Promise<{ state: MatchState; momentum: OverSummary[] }> {
    const [config, current, currentMomentum] = await Promise.all([
      this.getConfig(matchId),
      this.getState(matchId),
      this.getMomentum(matchId),
    ]);

    const merged: MatchState = {
      ...current,
      ...patch,
      updatedAt: Date.now(),
    };

    merged.runRate = computeRunRate(merged.runs, merged.overs);
    merged.requiredRunRate =
      merged.innings === 2
        ? computeRequiredRunRate(merged.target, merged.runs, merged.overs, config.format)
        : undefined;

    let nextMomentum = currentMomentum;
    if (newOver) {
      const filtered = currentMomentum.filter((o) => o.over !== newOver.over);
      nextMomentum = [...filtered, newOver].sort((a, b) => a.over - b.over).slice(-20);
      await redis.set(momentumKey(matchId), JSON.stringify(nextMomentum));
    }

    await redis.set(stateKey(matchId), JSON.stringify(merged));

    const event: RealtimeEvent = {
      type: 'SCORE_UPDATE',
      state: merged,
      momentum: newOver ? nextMomentum : undefined,
    };
    await realtime.send(this.realtimeChannel(matchId), event as unknown as JsonValue);

    return { state: merged, momentum: nextMomentum };
  }

  static async getSnapshot(
    matchId: string,
    viewer: { username: string; isMod: boolean }
  ): Promise<MatchSnapshot> {
    const [config, state, momentum, polls, mvp, cheers, reactions, paymentsEnabled] =
      await Promise.all([
        this.getConfig(matchId),
        this.getState(matchId),
        this.getMomentum(matchId),
        PollService.listPolls(matchId, viewer.username),
        DugoutService.getMvpState(matchId, viewer.username),
        DugoutService.getCheers(matchId),
        DugoutService.getReactions(matchId),
        GoldService.isPaymentsEnabled(),
      ]);

    return {
      config,
      state,
      momentum,
      polls,
      mvpCounts: mvp.counts,
      userMvpVote: mvp.userVote,
      cheers,
      reactions,
      viewer,
      monetization: {
        paymentsEnabled,
        skus: GoldService.getCatalog(),
      },
    };
  }
}
