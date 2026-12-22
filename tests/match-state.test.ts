import { describe, expect, it } from 'vitest';
import { applyScorePatch, createInitialTicker } from '../src/server/services/MatchService';
import type { MatchConfig } from '../src/shared/types';

const TEST_CONFIG: MatchConfig = {
  matchId: '2026-12-22-ind-vs-sl-t20',
  title: 'IND vs SL — 1st T20I',
  series: 'Sri Lanka Tour of India 2026',
  format: 'T20',
  venue: 'Wankhede Stadium, Mumbai',
  teamA: { code: 'IND', name: 'India', color: '#0ea5e9' },
  teamB: { code: 'SL', name: 'Sri Lanka', color: '#6366f1' },
  squadA: ['Suryakumar Yadav'],
  squadB: ['Wanindu Hasaranga'],
  feedMode: 'MOD_CONTROL',
  createdAt: 1700000000000,
};

describe('MatchService applyScorePatch state transitions', () => {
  it('canonicalizes ballsBowled and overs in both directions', () => {
    const base = createInitialTicker();
    const fromOvers = applyScorePatch({
      config: TEST_CONFIG,
      currentTicker: base,
      patch: { status: 'LIVE', runs: 45, wickets: 1, overs: '4.3' },
      now: 1000,
    });
    expect(fromOvers.ticker.ballsBowled).toBe(27);
    expect(fromOvers.ticker.overs).toBe('4.3');
    expect(fromOvers.ticker.runRate).toBe('10.00');

    const fromBalls = applyScorePatch({
      config: TEST_CONFIG,
      currentTicker: fromOvers.ticker,
      patch: { runs: 60, ballsBowled: 36 },
      now: 2000,
    });
    expect(fromBalls.ticker.ballsBowled).toBe(36);
    expect(fromBalls.ticker.overs).toBe('6.0');
    expect(fromBalls.ticker.runRate).toBe('10.00');
  });

  it('records inningsSummaries and firstInningsScore on innings transition', () => {
    const inn1 = {
      ...createInitialTicker(),
      status: 'LIVE' as const,
      innings: 1,
      battingTeam: 'A' as const,
      runs: 195,
      wickets: 4,
      ballsBowled: 120,
      overs: '20.0',
    };

    const inn2 = applyScorePatch({
      config: TEST_CONFIG,
      currentTicker: inn1,
      patch: {
        innings: 2,
        battingTeam: 'B',
        runs: 18,
        wickets: 0,
        overs: '2.0',
        target: 196,
      },
    });

    expect(inn2.ticker.firstInningsScore).toBe('195/4 (20.0 ov)');
    expect(inn2.ticker.inningsSummaries).toEqual([
      { innings: 1, teamCode: 'IND', score: '195/4 (20.0 ov)' },
    ]);
    expect(inn2.ticker.requiredRunRate).toBe('9.89');
  });

  it('supports 4-innings Test matches without momentum collisions', () => {
    const testConfig: MatchConfig = { ...TEST_CONFIG, format: 'TEST' };
    const inn1 = {
      ...createInitialTicker(),
      status: 'LIVE' as const,
      innings: 1,
      runs: 350,
      wickets: 10,
      overs: '98.2',
      ballsBowled: 590,
    };

    const inn1Momentum = [{ innings: 1, over: 1, runs: 4, wickets: 0 }];
    const inn2 = applyScorePatch({
      config: testConfig,
      currentTicker: inn1,
      patch: { innings: 2, battingTeam: 'B', runs: 12, wickets: 1, overs: '1.0' },
      currentMomentum: inn1Momentum,
      newOver: { innings: 2, over: 1, runs: 12, wickets: 1 },
    });

    expect(inn2.ticker.innings).toBe(2);
    expect(inn2.ticker.requiredRunRate).toBeUndefined();
    expect(inn2.momentum).toEqual([
      { innings: 1, over: 1, runs: 4, wickets: 0 },
      { innings: 2, over: 1, runs: 12, wickets: 1 },
    ]);

    const inn3 = applyScorePatch({
      config: testConfig,
      currentTicker: inn2.ticker,
      patch: { innings: 3, battingTeam: 'A', runs: 0, wickets: 0, overs: '0.0' },
    });
    expect(inn3.ticker.innings).toBe(3);
    expect(inn3.ticker.inningsSummaries).toHaveLength(2);
  });

  it('separates commentary deltas and scorecards from ticker', () => {
    const result = applyScorePatch({
      config: TEST_CONFIG,
      currentTicker: createInitialTicker(),
      currentCommentary: [{ id: 'c1', over: '0.1', text: 'Dot ball' }],
      patch: {
        runs: 6,
        overs: '0.2',
        commentary: [
          { id: 'c2', over: '0.2', text: 'SIX!', event: '6' },
          { id: 'c1', over: '0.1', text: 'Dot ball' },
        ],
        scorecards: [
          {
            innings: 1,
            teamCode: 'IND',
            teamName: 'India',
            total: '6/0',
            overs: '0.2',
            batters: [],
            bowlers: [],
          },
        ],
      },
    });

    expect(result.newCommentary).toEqual([{ id: 'c2', over: '0.2', text: 'SIX!', event: '6' }]);
    expect(result.commentary).toHaveLength(2);
    expect(result.scorecards).toHaveLength(1);
    expect((result.ticker as unknown as Record<string, unknown>).scorecards).toBeUndefined();
    expect((result.ticker as unknown as Record<string, unknown>).commentary).toBeUndefined();
  });

  it('increments monotonic version and syncs batter/bowler strings from structured stats', () => {
    const base = createInitialTicker();
    expect(base.version).toBe(0);

    const step1 = applyScorePatch({
      config: TEST_CONFIG,
      currentTicker: base,
      patch: {
        status: 'LIVE',
        runs: 42,
        overs: '4.0',
        strikerStats: { name: 'Suryakumar Yadav', runs: 28, balls: 14, onStrike: true },
        bowlerStats: { name: 'Hasaranga', overs: '1.0', runs: 14, wickets: 1 },
      },
    });

    expect(step1.ticker.version).toBe(1);
    expect(step1.ticker.striker).toBe('Suryakumar Yadav 28*(14)');
    expect(step1.ticker.bowler).toBe('Hasaranga 1/14 (1.0)');
  });
});
