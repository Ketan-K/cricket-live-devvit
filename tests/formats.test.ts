import { describe, expect, it } from 'vitest';
import {
  MATCH_FORMATS,
  computeChaseEquation,
  computeMatchResultSummary,
  computeMatchTension,
  computePlayerRating,
  computeRequiredRunRate,
  computeRunRate,
  computeWinProbability,
  formatOvers,
  getMatchPhaseLabel,
  getStandoutPlayers,
  getTeamFlag,
  oversToBalls,
  oversToDecimal,
  toRealtimeChannel,
} from '../src/shared/formats';
import type { MatchState } from '../src/shared/types';

describe('cricket format math', () => {
  it('converts between canonical ballsBowled and overs notation', () => {
    expect(oversToBalls('0.0')).toBe(0);
    expect(oversToBalls('14.3')).toBe(87);
    expect(oversToBalls('12.6')).toBe(0);
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(87)).toBe('14.3');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('converts overs notation to decimal overs', () => {
    expect(oversToDecimal('0.0')).toBe(0);
    expect(oversToDecimal('10.0')).toBe(10);
    expect(oversToDecimal('14.3')).toBe(14.5);
    expect(oversToDecimal('invalid')).toBe(0);
    expect(oversToDecimal('12.6')).toBe(0);
  });

  it('computes current run rate accurately', () => {
    expect(computeRunRate(0, '0.0')).toBe('0.00');
    expect(computeRunRate(90, '10.0')).toBe('9.00');
    expect(computeRunRate(145, '14.3')).toBe('10.00');
  });

  it('computes required run rate for T20 and ODI chases', () => {
    expect(computeRequiredRunRate(180, 120, '14.0', 'T20')).toBe('10.00');
    expect(computeRequiredRunRate(180, 180, '18.2', 'T20')).toBe('0.00');
    expect(computeRequiredRunRate(180, 170, '20.0', 'T20')).toBe('—');
    expect(computeRequiredRunRate(300, 150, '25.0', 'ODI')).toBe('6.00');
    expect(computeRequiredRunRate(300, 150, '25.0', 'TEST')).toBeUndefined();
  });

  it('defines standard format rules for T20, ODI, and TEST', () => {
    expect(MATCH_FORMATS.T20.maxOvers).toBe(20);
    expect(MATCH_FORMATS.ODI.maxOvers).toBe(50);
    expect(MATCH_FORMATS.TEST.maxOvers).toBeNull();
  });

  it('sanitizes matchId into valid Devvit Realtime channel names', () => {
    expect(toRealtimeChannel('2026-12-22-ind-vs-sl-t20')).toBe('match_2026_12_22_ind_vs_sl_t20');
    expect(toRealtimeChannel('ipl:2027-rcb_vs_mi')).toBe('match_ipl_2027_rcb_vs_mi');
  });

  it('resolves country flags, franchise emblems, and cricket fallback', () => {
    expect(getTeamFlag('IND')).toBe('🇮🇳');
    expect(getTeamFlag('sl')).toBe('🇱🇰');
    expect(getTeamFlag('Australia')).toBe('🇦🇺');
    expect(getTeamFlag('CSK')).toBe('🦁');
    expect(getTeamFlag('CUSTOM_XI')).toBe('🏏');
  });

  it('computes match phase / powerplay labels accurately', () => {
    expect(getMatchPhaseLabel('0.0', 'T20')).toBeUndefined();
    expect(getMatchPhaseLabel('3.4', 'T20')).toBe('PP1 (1-6)');
    expect(getMatchPhaseLabel('10.2', 'T20')).toBe('Middle Overs');
    expect(getMatchPhaseLabel('17.1', 'T20')).toBe('Death Overs');
    expect(getMatchPhaseLabel('8.0', 'ODI')).toBe('PP1 (1-10)');
  });

  it('computes 2nd-innings chase equation accurately', () => {
    const chase = computeChaseEquation(180, 146, '17.0', 'T20');
    expect(chase).toEqual({
      runsNeeded: 34,
      ballsRemaining: 18,
      requiredRunRate: '11.33',
      equationText: 'Need 34 off 18 balls',
    });

    const won = computeChaseEquation(180, 182, '19.2', 'T20');
    expect(won?.equationText).toBe('Target achieved');
    expect(computeChaseEquation(undefined, 50, '5.0', 'T20')).toBeNull();
  });

  it('derives live match tension cues for rising RRR, wickets, and death overs', () => {
    const baseState: MatchState = {
      status: 'LIVE',
      innings: 2,
      battingTeam: 'B',
      runs: 120,
      wickets: 4,
      ballsBowled: 90,
      overs: '15.0',
      target: 180,
      runRate: '8.00',
      requiredRunRate: '12.00',
      striker: 'Batter A',
      nonStriker: 'Batter B',
      bowler: 'Bowler C',
      recentBalls: ['1', '0', '4', '1', '2', '0'],
      headline: 'Chase heats up',
      updatedAt: Date.now(),
    };

    const rising = computeMatchTension(baseState, 'T20');
    expect(rising?.level).toBe('CRITICAL');
    expect(rising?.label).toContain('RRR Rising');

    const wicketPressure = computeMatchTension(
      {
        ...baseState,
        innings: 1,
        requiredRunRate: undefined,
        overs: '10.1',
        recentBalls: ['1', '4', 'W'],
      },
      'T20'
    );
    expect(wicketPressure?.level).toBe('RISING');
    expect(wicketPressure?.label).toContain('Wicket');

    const easyChase = computeMatchTension(
      {
        ...baseState,
        innings: 2,
        runs: 169,
        target: 180,
        overs: '16.2',
        runRate: '10.35',
        requiredRunRate: '3.00',
      },
      'T20'
    );
    expect(easyChase).toBeNull();
  });

  it('computes live win probability for 1st/2nd innings and respects feed overrides', () => {
    const chaseAhead: MatchState = {
      status: 'LIVE',
      innings: 2,
      battingTeam: 'B',
      runs: 150,
      wickets: 2,
      ballsBowled: 96,
      overs: '16.0',
      target: 170,
      runRate: '9.38',
      requiredRunRate: '5.00',
      striker: 'Batter A',
      nonStriker: 'Batter B',
      bowler: 'Bowler C',
      recentBalls: ['4', '1', '1', '2', '1', '1'],
      headline: 'Cruising in the chase',
      updatedAt: Date.now(),
    };

    const probAhead = computeWinProbability(chaseAhead, 'T20');
    expect(probAhead).not.toBeNull();
    expect(probAhead!.teamB).toBeGreaterThan(70);
    expect(probAhead!.teamA + probAhead!.teamB).toBe(100);
    expect(probAhead!.source).toBe('MODEL');

    const won = computeWinProbability({ ...chaseAhead, runs: 170 }, 'T20');
    expect(won?.teamB).toBe(100);
    expect(won?.teamA).toBe(0);

    const feedOverride = computeWinProbability(
      { ...chaseAhead, winProbability: { teamA: 62, teamB: 38, source: 'FEED' } },
      'T20'
    );
    expect(feedOverride).toEqual({ teamA: 62, teamB: 38, source: 'FEED' });

    expect(computeWinProbability(chaseAhead, 'TEST')).toBeNull();
  });

  it('computes word-based player ratings from batting and bowling figures', () => {
    expect(computePlayerRating(undefined, undefined, 'T20')).toBeNull();

    const elite = computePlayerRating(
      { name: 'SKY', runs: 54, balls: 24, fours: 5, sixes: 4, onStrike: true },
      undefined,
      'T20'
    );
    expect(elite?.label).toBe('On Fire');
    expect(elite?.tier).toBe('ELITE');

    const strongBowler = computePlayerRating(
      undefined,
      { name: 'Bumrah', overs: '4.0', maidens: 1, runs: 16, wickets: 3 },
      'T20'
    );
    expect(strongBowler?.label).toBe('On Fire');

    const quietBatter = computePlayerRating(
      { name: 'Opener', runs: 4, balls: 10, dismissal: 'b Starc' },
      undefined,
      'T20'
    );
    expect(quietBatter?.label).toBe('Quiet');

    const dullBowler = computePlayerRating(
      undefined,
      { name: 'Spinner', overs: '4.0', runs: 48, wickets: 0 },
      'T20'
    );
    expect(dullBowler?.label).toBe('Dull');
  });

  it('computes match result summary for completed chases and defenses', () => {
    const chaseWon = computeMatchResultSummary(
      {
        status: 'COMPLETED',
        innings: 2,
        battingTeam: 'A',
        runs: 169,
        wickets: 5,
        ballsBowled: 99,
        overs: '16.3',
        target: 169,
        runRate: '10.24',
        striker: 'Naman Dhir',
        nonStriker: 'Shivam Dube',
        bowler: 'Kamindu Mendis',
        recentBalls: [],
        headline: '',
        updatedAt: Date.now(),
      },
      {
        format: 'T20',
        teamA: { code: 'IND', name: 'India', color: '#0070f3' },
        teamB: { code: 'SL', name: 'Sri Lanka', color: '#003580' },
      }
    );
    expect(chaseWon).toBe('India won by 5 wickets (21 balls left)');
  });

  it('ranks standout players across scorecards and live stats', () => {
    const standouts = getStandoutPlayers(
      {
        status: 'COMPLETED',
        innings: 2,
        battingTeam: 'A',
        runs: 169,
        wickets: 5,
        ballsBowled: 99,
        overs: '16.3',
        target: 169,
        runRate: '10.24',
        striker: 'Naman Dhir',
        nonStriker: 'Shivam Dube',
        bowler: 'Kamindu Mendis',
        strikerStats: { name: 'Naman Dhir', runs: 28, balls: 19, onStrike: true },
        scorecards: [
          {
            innings: 1,
            teamCode: 'SL',
            teamName: 'Sri Lanka',
            total: '168/8',
            overs: '20.0',
            batters: [
              { name: 'Pathum Nissanka', runs: 52, balls: 38, fours: 5, sixes: 1, dismissal: 'b Bumrah' },
            ],
            bowlers: [{ name: 'Jasprit Bumrah', overs: '4.0', maidens: 1, runs: 18, wickets: 3 }],
          },
        ],
        recentBalls: [],
        headline: '',
        updatedAt: Date.now(),
      },
      {
        format: 'T20',
        teamA: { code: 'IND', name: 'India', color: '#0070f3' },
        teamB: { code: 'SL', name: 'Sri Lanka', color: '#003580' },
      },
      3
    );

    expect(standouts).toHaveLength(3);
    expect(standouts[0]?.name).toBe('Jasprit Bumrah');
    expect(standouts[0]?.rating.label).toBe('On Fire');
    expect(standouts[1]?.name).toBe('Naman Dhir');
    expect(standouts[2]?.name).toBe('Pathum Nissanka');
  });
});
