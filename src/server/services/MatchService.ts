import { redis, realtime } from '@devvit/web/server';
import type { JsonValue } from '@devvit/web/shared';
import {
  computeMatchResultSummary,
  computeRequiredRunRate,
  computeRunRate,
  formatOvers,
  oversToBalls,
  toRealtimeChannel,
} from '../../shared/formats';
import type {
  CommentaryEntry,
  InningsScorecard,
  InningsSummary,
  LiveTickerState,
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

function legacyStateKey(matchId: string): string {
  return `match:${matchId}:state`;
}

function tickerKey(matchId: string): string {
  return `match:${matchId}:ticker`;
}

function scorecardsKey(matchId: string): string {
  return `match:${matchId}:scorecards`;
}

function commentaryKey(matchId: string): string {
  return `match:${matchId}:commentary`;
}

function momentumKey(matchId: string): string {
  return `match:${matchId}:momentum`;
}

function configKey(): string {
  return 'events:index';
}

function activeEventsKey(): string {
  return 'events:active';
}

export function createInitialTicker(
  headline = 'Match Center ready. Waiting for first ball.'
): LiveTickerState {
  return {
    status: 'UPCOMING',
    innings: 1,
    battingTeam: 'A',
    runs: 0,
    wickets: 0,
    ballsBowled: 0,
    overs: '0.0',
    runRate: '0.00',
    striker: 'Opening Batter 1',
    nonStriker: 'Opening Batter 2',
    bowler: 'Opening Bowler',
    recentBalls: [],
    headline,
    version: 0,
    updatedAt: Date.now(),
  };
}

export function createInitialState(
  headline = 'Match Center ready. Waiting for first ball.'
): MatchState {
  return createInitialTicker(headline);
}

/**
 * Pure state transition function for applying a score patch to the live ticker,
 * commentary, and per-innings over momentum. Exported for unit testing.
 */
export function applyScorePatch(params: {
  config: MatchConfig;
  currentTicker: LiveTickerState;
  patch: Partial<MatchState>;
  currentCommentary?: CommentaryEntry[];
  currentMomentum?: OverSummary[];
  newOver?: OverSummary;
  now?: number;
}): {
  ticker: LiveTickerState;
  commentary?: CommentaryEntry[];
  newCommentary?: CommentaryEntry[];
  scorecards?: InningsScorecard[];
  momentum: OverSummary[];
  momentumDelta?: OverSummary;
  momentumUpdated: boolean;
} {
  const {
    config,
    currentTicker,
    patch,
    currentCommentary = [],
    currentMomentum = [],
    newOver,
    now = Date.now(),
  } = params;

  const {
    scorecards: patchScorecards,
    commentary: patchCommentary,
    momentum: patchMomentum,
    ...tickerPatch
  } = patch;

  // Canonicalize ballsBowled & overs
  let ballsBowled = currentTicker.ballsBowled ?? oversToBalls(currentTicker.overs);
  let overs = currentTicker.overs;

  if (typeof tickerPatch.ballsBowled === 'number') {
    ballsBowled = Math.max(0, Math.floor(tickerPatch.ballsBowled));
    overs = tickerPatch.overs ?? formatOvers(ballsBowled);
  } else if (typeof tickerPatch.overs === 'string') {
    overs = tickerPatch.overs;
    ballsBowled = oversToBalls(tickerPatch.overs);
  }

  // Track completed innings summaries when advancing innings
  const nextInnings = tickerPatch.innings ?? currentTicker.innings;
  let inningsSummaries: InningsSummary[] | undefined =
    tickerPatch.inningsSummaries ?? currentTicker.inningsSummaries;

  if (nextInnings > currentTicker.innings) {
    const prevTeamCode =
      currentTicker.battingTeam === 'A' ? config.teamA.code : config.teamB.code;
    const prevScoreText = `${currentTicker.runs}/${currentTicker.wickets} (${currentTicker.overs} ov)`;
    const existing = inningsSummaries ?? [];
    if (!existing.some((s) => s.innings === currentTicker.innings)) {
      inningsSummaries = [
        ...existing,
        { innings: currentTicker.innings, teamCode: prevTeamCode, score: prevScoreText },
      ];
    }
  }

  const autoFirstInnings =
    currentTicker.innings === 1 &&
    nextInnings === 2 &&
    !tickerPatch.firstInningsScore &&
    !currentTicker.firstInningsScore
      ? `${currentTicker.runs}/${currentTicker.wickets} (${currentTicker.overs} ov)`
      : undefined;

  const nextStriker =
    tickerPatch.striker ??
    (tickerPatch.strikerStats
      ? `${tickerPatch.strikerStats.name} ${tickerPatch.strikerStats.runs}*(${tickerPatch.strikerStats.balls})`
      : currentTicker.striker);
  const nextNonStriker =
    tickerPatch.nonStriker ??
    (tickerPatch.nonStrikerStats
      ? `${tickerPatch.nonStrikerStats.name} ${tickerPatch.nonStrikerStats.runs}(${tickerPatch.nonStrikerStats.balls})`
      : currentTicker.nonStriker);
  const nextBowler =
    tickerPatch.bowler ??
    (tickerPatch.bowlerStats
      ? `${tickerPatch.bowlerStats.name} ${tickerPatch.bowlerStats.wickets}/${tickerPatch.bowlerStats.runs} (${tickerPatch.bowlerStats.overs})`
      : currentTicker.bowler);

  const ticker: LiveTickerState = {
    ...currentTicker,
    ...tickerPatch,
    innings: nextInnings,
    ballsBowled,
    overs,
    striker: nextStriker,
    nonStriker: nextNonStriker,
    bowler: nextBowler,
    ...(inningsSummaries ? { inningsSummaries } : {}),
    ...(autoFirstInnings ? { firstInningsScore: autoFirstInnings } : {}),
    version: (currentTicker.version ?? 0) + 1,
    updatedAt: now,
  };

  ticker.runRate = computeRunRate(ticker.runs, ticker.overs);
  ticker.requiredRunRate =
    ticker.innings === 2
      ? computeRequiredRunRate(ticker.target, ticker.runs, ticker.overs, config.format)
      : undefined;

  // Auto-complete 2nd innings chases once target is achieved
  if (
    ticker.innings === 2 &&
    ticker.target &&
    ticker.target > 0 &&
    ticker.runs >= ticker.target &&
    ticker.status === 'LIVE'
  ) {
    ticker.status = 'COMPLETED';
    const summary = computeMatchResultSummary(ticker, config);
    if (summary && !ticker.resultText) {
      ticker.resultText = summary;
    }
  }

  // Incremental commentary merge (deduplicate by id, cap at 40)
  let commentary: CommentaryEntry[] | undefined;
  let newCommentary: CommentaryEntry[] | undefined;
  if (patchCommentary && patchCommentary.length > 0) {
    const existingIds = new Set(currentCommentary.map((e) => e.id));
    newCommentary = patchCommentary.filter((e) => !existingIds.has(e.id));
    const seen = new Set<string>();
    commentary = [...patchCommentary, ...currentCommentary]
      .filter((entry) => {
        if (seen.has(entry.id)) return false;
        seen.add(entry.id);
        return true;
      })
      .slice(0, 40);
  }

  // Per-innings momentum deduplication so innings 2 Over 1 never overwrites innings 1 Over 1
  let momentum = currentMomentum;
  let momentumDelta: OverSummary | undefined;
  let momentumUpdated = false;

  if (patchMomentum && patchMomentum.length > 0) {
    const mergedMap = new Map<string, OverSummary>();
    for (const o of currentMomentum) {
      const inn = o.innings ?? 1;
      mergedMap.set(`${inn}:${o.over}`, { ...o, innings: inn });
    }
    for (const o of patchMomentum) {
      const inn = o.innings ?? ticker.innings;
      mergedMap.set(`${inn}:${o.over}`, { ...o, innings: inn });
    }
    momentum = [...mergedMap.values()]
      .sort((a, b) => (a.innings ?? 1) - (b.innings ?? 1) || a.over - b.over)
      .slice(-40);
    momentumUpdated = true;
  }

  if (newOver) {
    const normalizedOver: OverSummary = {
      innings: newOver.innings ?? ticker.innings,
      over: newOver.over,
      runs: newOver.runs,
      wickets: newOver.wickets,
    };
    const filtered = momentum.filter(
      (o) => (o.innings ?? 1) !== normalizedOver.innings || o.over !== normalizedOver.over
    );
    momentum = [...filtered, normalizedOver]
      .sort((a, b) => (a.innings ?? 1) - (b.innings ?? 1) || a.over - b.over)
      .slice(-40);
    momentumDelta = normalizedOver;
    momentumUpdated = true;
  }

  return {
    ticker,
    commentary,
    newCommentary: newCommentary && newCommentary.length > 0 ? newCommentary : undefined,
    scorecards: patchScorecards,
    momentum,
    momentumDelta,
    momentumUpdated,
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

    const initialTicker = createInitialTicker(
      `${config.teamA.code} vs ${config.teamB.code} — Toss & Match Updates`
    );

    await Promise.all([
      redis.hSet(configKey(), { [config.matchId]: JSON.stringify(config) }),
      redis.hSet(activeEventsKey(), { [config.matchId]: '1' }),
      redis.set(tickerKey(config.matchId), JSON.stringify(initialTicker)),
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

  static async getTicker(matchId: string): Promise<LiveTickerState> {
    const raw = await redis.get(tickerKey(matchId));
    if (raw) {
      const parsed = JSON.parse(raw) as LiveTickerState;
      return {
        ...parsed,
        ballsBowled: parsed.ballsBowled ?? oversToBalls(parsed.overs),
      };
    }

    // Backward-compatible fallback for legacy `match:{matchId}:state` records
    const legacyRaw = await redis.get(legacyStateKey(matchId));
    if (legacyRaw) {
      const { scorecards: _s, commentary: _c, ...ticker } = JSON.parse(legacyRaw) as MatchState;
      return {
        ...ticker,
        ballsBowled: ticker.ballsBowled ?? oversToBalls(ticker.overs),
      };
    }

    return createInitialTicker();
  }

  static async getScorecards(matchId: string): Promise<InningsScorecard[]> {
    const raw = await redis.get(scorecardsKey(matchId));
    if (raw) {
      return JSON.parse(raw) as InningsScorecard[];
    }
    const legacyRaw = await redis.get(legacyStateKey(matchId));
    if (legacyRaw) {
      return (JSON.parse(legacyRaw) as MatchState).scorecards ?? [];
    }
    return [];
  }

  static async getCommentary(matchId: string): Promise<CommentaryEntry[]> {
    const raw = await redis.get(commentaryKey(matchId));
    if (raw) {
      return JSON.parse(raw) as CommentaryEntry[];
    }
    const legacyRaw = await redis.get(legacyStateKey(matchId));
    if (legacyRaw) {
      return (JSON.parse(legacyRaw) as MatchState).commentary ?? [];
    }
    return [];
  }

  static async getState(matchId: string): Promise<MatchState> {
    const [ticker, scorecards, commentary] = await Promise.all([
      this.getTicker(matchId),
      this.getScorecards(matchId),
      this.getCommentary(matchId),
    ]);
    return {
      ...ticker,
      ...(scorecards.length > 0 ? { scorecards } : {}),
      ...(commentary.length > 0 ? { commentary } : {}),
    };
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
    const [config, currentTicker, currentCommentary, currentMomentum] = await Promise.all([
      this.getConfig(matchId),
      this.getTicker(matchId),
      patch.commentary?.length ? this.getCommentary(matchId) : Promise.resolve([]),
      newOver || patch.momentum?.length ? this.getMomentum(matchId) : Promise.resolve([]),
    ]);

    const result = applyScorePatch({
      config,
      currentTicker,
      patch,
      currentCommentary,
      currentMomentum,
      newOver,
    });

    const writes: Array<Promise<unknown>> = [
      redis.set(tickerKey(matchId), JSON.stringify(result.ticker)),
    ];

    if (result.commentary) {
      writes.push(redis.set(commentaryKey(matchId), JSON.stringify(result.commentary)));
    }
    if (result.scorecards) {
      writes.push(redis.set(scorecardsKey(matchId), JSON.stringify(result.scorecards)));
    }
    if (result.momentumUpdated) {
      writes.push(redis.set(momentumKey(matchId), JSON.stringify(result.momentum)));
    }

    if (result.ticker.status === 'COMPLETED') {
      writes.push(redis.hDel(activeEventsKey(), [matchId]));
    } else if (currentTicker.status === 'COMPLETED') {
      writes.push(redis.hSet(activeEventsKey(), { [matchId]: '1' }));
    }

    await Promise.all(writes);

    const event: RealtimeEvent = {
      type: 'SCORE_UPDATE',
      ticker: result.ticker,
      ...(result.newCommentary ? { newCommentary: result.newCommentary } : {}),
      ...(result.momentumUpdated && !result.momentumDelta ? { momentum: result.momentum } : {}),
      ...(result.momentumDelta ? { momentumDelta: result.momentumDelta } : {}),
      ...(result.scorecards ? { scorecardsUpdated: true } : {}),
    };
    await realtime.send(this.realtimeChannel(matchId), event as unknown as JsonValue);

    const [scorecards, commentary, momentum] = await Promise.all([
      result.scorecards ? Promise.resolve(result.scorecards) : this.getScorecards(matchId),
      result.commentary ? Promise.resolve(result.commentary) : this.getCommentary(matchId),
      result.momentumUpdated ? Promise.resolve(result.momentum) : this.getMomentum(matchId),
    ]);

    return {
      state: {
        ...result.ticker,
        ...(scorecards.length > 0 ? { scorecards } : {}),
        ...(commentary.length > 0 ? { commentary } : {}),
      },
      momentum,
    };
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
