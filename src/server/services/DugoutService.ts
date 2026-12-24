import { redis, realtime } from '@devvit/web/server';
import type { JsonValue } from '@devvit/web/shared';
import { toRealtimeChannel } from '../../shared/formats';
import type {
  CheerStats,
  ReactionCounts,
  ReactionType,
  RealtimeEvent,
} from '../../shared/types';
import { MatchService } from './MatchService';

const REACTION_TYPES: ReactionType[] = ['fire', 'sixer', 'wicket', 'clap', 'clutch'];

function cheersKey(matchId: string): string {
  return `match:${matchId}:cheers`;
}

function reactionsKey(matchId: string): string {
  return `match:${matchId}:reactions`;
}

function mvpCountsKey(matchId: string): string {
  return `match:${matchId}:mvp:counts`;
}

function mvpVotersKey(matchId: string): string {
  return `match:${matchId}:mvp:voters`;
}

function parseNumberMap(raw: Record<string, string>): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw)) {
    const parsed = Number.parseInt(val, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      result[key] = parsed;
    }
  }
  return result;
}

export class DugoutService {
  static async getCheers(matchId: string): Promise<CheerStats> {
    const raw = await redis.hGetAll(cheersKey(matchId));
    return {
      teamA: Number.parseInt(raw.teamA ?? '0', 10) || 0,
      teamB: Number.parseInt(raw.teamB ?? '0', 10) || 0,
    };
  }

  static async cheer(matchId: string, side: 'A' | 'B'): Promise<CheerStats> {
    const field = side === 'A' ? 'teamA' : 'teamB';
    await redis.hIncrBy(cheersKey(matchId), field, 1);
    const cheers = await this.getCheers(matchId);

    const event: RealtimeEvent = { type: 'CHEER_BURST', cheers };
    await realtime.send(toRealtimeChannel(matchId), event as unknown as JsonValue);
    return cheers;
  }

  static async getReactions(matchId: string): Promise<ReactionCounts> {
    const raw = await redis.hGetAll(reactionsKey(matchId));
    const counts: ReactionCounts = {
      fire: 0,
      sixer: 0,
      wicket: 0,
      clap: 0,
      clutch: 0,
    };
    for (const r of REACTION_TYPES) {
      counts[r] = Number.parseInt(raw[r] ?? '0', 10) || 0;
    }
    return counts;
  }

  static async react(matchId: string, reaction: ReactionType): Promise<ReactionCounts> {
    await redis.hIncrBy(reactionsKey(matchId), reaction, 1);
    const reactions = await this.getReactions(matchId);

    const event: RealtimeEvent = {
      type: 'REACTION_BURST',
      reactions,
      lastReaction: reaction,
    };
    await realtime.send(toRealtimeChannel(matchId), event as unknown as JsonValue);
    return reactions;
  }

  static async getMvpState(
    matchId: string,
    username: string
  ): Promise<{ counts: Record<string, number>; userVote?: string }> {
    const [rawCounts, userVote] = await Promise.all([
      redis.hGetAll(mvpCountsKey(matchId)),
      username !== 'anonymous' ? redis.hGet(mvpVotersKey(matchId), username) : Promise.resolve(undefined),
    ]);
    return {
      counts: parseNumberMap(rawCounts),
      userVote: userVote ?? undefined,
    };
  }

  static async voteMvp(
    matchId: string,
    playerName: string,
    username: string
  ): Promise<Record<string, number>> {
    if (username === 'anonymous') {
      throw new Error('Please log in to Reddit to vote for MVP.');
    }

    const cleanPlayer = playerName.trim();
    if (!cleanPlayer) {
      throw new Error('Player name is required.');
    }

    const config = await MatchService.getConfig(matchId);
    const validRoster = [...config.squadA, ...config.squadB];
    if (validRoster.length > 0 && !validRoster.includes(cleanPlayer)) {
      throw new Error('Selected player is not on the match squad.');
    }

    const votersKey = mvpVotersKey(matchId);
    const countsKey = mvpCountsKey(matchId);

    const previousVote = await redis.hGet(votersKey, username);
    if (previousVote === cleanPlayer) {
      const raw = await redis.hGetAll(countsKey);
      return parseNumberMap(raw);
    }

    if (previousVote) {
      await redis.hIncrBy(countsKey, previousVote, -1);
    }
    await Promise.all([
      redis.hSet(votersKey, { [username]: cleanPlayer }),
      redis.hIncrBy(countsKey, cleanPlayer, 1),
    ]);

    const raw = await redis.hGetAll(countsKey);
    const counts = parseNumberMap(raw);

    const event: RealtimeEvent = { type: 'MVP_UPDATE', counts };
    await realtime.send(toRealtimeChannel(matchId), event as unknown as JsonValue);
    return counts;
  }
}
