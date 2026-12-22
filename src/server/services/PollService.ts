import { redis, realtime } from '@devvit/web/server';
import type { JsonValue } from '@devvit/web/shared';
import { toRealtimeChannel } from '../../shared/formats';
import type { Poll, PollOption, PollWithCounts, RealtimeEvent } from '../../shared/types';

function pollsListKey(matchId: string): string {
  return `match:${matchId}:polls:list`;
}

function pollCountsKey(matchId: string, pollId: string): string {
  return `match:${matchId}:poll:${pollId}:counts`;
}

function pollVotersKey(matchId: string, pollId: string): string {
  return `match:${matchId}:poll:${pollId}:voters`;
}

export function parseCounts(
  raw: Record<string, string>,
  options: PollOption[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const opt of options) {
    counts[opt.id] = Number.parseInt(raw[opt.id] ?? '0', 10) || 0;
  }
  return counts;
}

/**
 * Pure poll vote tally transition helper (first vote, duplicate no-op, or vote switch).
 */
export function applyPollVoteCounts(
  counts: Record<string, number>,
  optionId: string,
  previousVote?: string
): Record<string, number> {
  if (previousVote === optionId) {
    return { ...counts };
  }
  const next = { ...counts };
  if (previousVote) {
    next[previousVote] = Math.max(0, (next[previousVote] ?? 0) - 1);
  }
  next[optionId] = (next[optionId] ?? 0) + 1;
  return next;
}

export class PollService {
  static async listPolls(matchId: string, username: string): Promise<PollWithCounts[]> {
    const rawList = await redis.get(pollsListKey(matchId));
    const polls: Poll[] = rawList ? (JSON.parse(rawList) as Poll[]) : [];

    return Promise.all(
      polls.map(async (poll) => {
        const [rawCounts, userVote] = await Promise.all([
          redis.hGetAll(pollCountsKey(matchId, poll.pollId)),
          username !== 'anonymous' ? redis.hGet(pollVotersKey(matchId, poll.pollId), username) : Promise.resolve(undefined),
        ]);
        return {
          ...poll,
          counts: parseCounts(rawCounts, poll.options),
          userVote: userVote ?? undefined,
        };
      })
    );
  }

  static async createPoll(
    matchId: string,
    question: string,
    optionLabels: string[]
  ): Promise<PollWithCounts> {
    const cleanLabels = optionLabels.map((l) => l.trim()).filter(Boolean).slice(0, 4);
    if (cleanLabels.length < 2) {
      throw new Error('Poll requires at least 2 options.');
    }

    const pollId = `p_${Date.now().toString(36)}`;
    const options: PollOption[] = cleanLabels.map((label, idx) => ({
      id: `opt_${idx + 1}`,
      label,
    }));

    const poll: Poll = {
      pollId,
      question: question.trim(),
      options,
      status: 'OPEN',
      createdAt: Date.now(),
    };

    const rawList = await redis.get(pollsListKey(matchId));
    const existing: Poll[] = rawList ? (JSON.parse(rawList) as Poll[]) : [];
    const updated = [poll, ...existing].slice(0, 12);
    await redis.set(pollsListKey(matchId), JSON.stringify(updated));

    const withCounts: PollWithCounts = {
      ...poll,
      counts: parseCounts({}, options),
    };

    const event: RealtimeEvent = { type: 'POLL_OPEN', poll: withCounts };
    await realtime.send(toRealtimeChannel(matchId), event as unknown as JsonValue);

    return withCounts;
  }

  static async closePoll(matchId: string, pollId: string): Promise<void> {
    const rawList = await redis.get(pollsListKey(matchId));
    if (!rawList) return;

    const polls = JSON.parse(rawList) as Poll[];
    const updated = polls.map((p) => (p.pollId === pollId ? { ...p, status: 'CLOSED' as const } : p));
    await redis.set(pollsListKey(matchId), JSON.stringify(updated));

    const event: RealtimeEvent = { type: 'POLL_CLOSE', pollId };
    await realtime.send(toRealtimeChannel(matchId), event as unknown as JsonValue);
  }

  static async castVote(
    matchId: string,
    pollId: string,
    optionId: string,
    username: string
  ): Promise<Record<string, number>> {
    if (username === 'anonymous') {
      throw new Error('Please log in to Reddit to vote.');
    }

    const rawList = await redis.get(pollsListKey(matchId));
    const polls: Poll[] = rawList ? (JSON.parse(rawList) as Poll[]) : [];
    const poll = polls.find((p) => p.pollId === pollId);
    if (!poll) throw new Error('Poll not found.');
    if (poll.status !== 'OPEN') throw new Error('This poll is closed.');
    if (!poll.options.some((o) => o.id === optionId)) throw new Error('Invalid poll option.');

    const votersKey = pollVotersKey(matchId, pollId);
    const countsKey = pollCountsKey(matchId, pollId);

    const previousVote = await redis.hGet(votersKey, username);
    if (previousVote === optionId) {
      const rawCounts = await redis.hGetAll(countsKey);
      return parseCounts(rawCounts, poll.options);
    }

    if (previousVote) {
      await redis.hIncrBy(countsKey, previousVote, -1);
    }
    await Promise.all([
      redis.hSet(votersKey, { [username]: optionId }),
      redis.hIncrBy(countsKey, optionId, 1),
    ]);

    const rawCounts = await redis.hGetAll(countsKey);
    const counts = parseCounts(rawCounts, poll.options);

    const event: RealtimeEvent = { type: 'POLL_VOTE', pollId, counts };
    await realtime.send(toRealtimeChannel(matchId), event as unknown as JsonValue);

    return counts;
  }
}
