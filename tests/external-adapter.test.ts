import { describe, expect, it } from 'vitest';
import { parseExternalCricketPayload } from '../src/server/adapters/ExternalApiAdapter';
import type { MatchConfig } from '../src/shared/types';

const SAMPLE_CONFIG: MatchConfig = {
  matchId: '2026-12-22-ind-vs-sl-t20',
  title: 'IND vs SL — 1st T20I',
  series: 'Sri Lanka Tour of India 2026',
  format: 'T20',
  venue: 'Wankhede Stadium, Mumbai',
  teamA: { code: 'IND', name: 'India', color: '#0ea5e9' },
  teamB: { code: 'SL', name: 'Sri Lanka', color: '#6366f1' },
  squadA: ['Suryakumar Yadav'],
  squadB: ['Wanindu Hasaranga'],
  feedMode: 'EXTERNAL_API',
  externalMatchId: 'cric-123',
  createdAt: 1700000000000,
};

describe('ExternalApiAdapter payload parser', () => {
  it('parses CricAPI match_info 2nd innings chase payload', () => {
    const payload = {
      data: {
        id: 'cric-123',
        status: 'Sri Lanka need 42 runs in 24 balls',
        matchStarted: true,
        matchEnded: false,
        score: [
          { r: 195, w: 4, o: 20, inning: 'India Inning 1' },
          { r: 154, w: 5, o: 16, inning: 'Sri Lanka Inning 1' },
        ],
      },
    };

    const parsed = parseExternalCricketPayload(payload, SAMPLE_CONFIG);
    expect(parsed).not.toBeNull();
    expect(parsed?.status).toBe('LIVE');
    expect(parsed?.innings).toBe(2);
    expect(parsed?.battingTeam).toBe('B');
    expect(parsed?.runs).toBe(154);
    expect(parsed?.wickets).toBe(5);
    expect(parsed?.overs).toBe('16');
    expect(parsed?.target).toBe(196);
    expect(parsed?.headline).toBe('Sri Lanka need 42 runs in 24 balls');
  });

  it('parses generic normalized cricket JSON payload', () => {
    const payload = {
      status: 'LIVE',
      innings: 1,
      battingTeam: 'A',
      runs: 88,
      wickets: 2,
      overs: '9.4',
      toss: 'IND won toss & bat',
      powerplay: 'PP1: 54/1',
      partnership: '42*(21)',
      striker: 'Suryakumar Yadav 34*(18)',
      bowler: 'Hasaranga 1/19 (2.4)',
      recentBalls: ['1', '4', '0', '6'],
      headline: 'SKY launches one into the stands!',
    };

    const parsed = parseExternalCricketPayload(payload, SAMPLE_CONFIG);
    expect(parsed?.runs).toBe(88);
    expect(parsed?.wickets).toBe(2);
    expect(parsed?.overs).toBe('9.4');
    expect(parsed?.toss).toBe('IND won toss & bat');
    expect(parsed?.powerplay).toBe('PP1: 54/1');
    expect(parsed?.partnership).toBe('42*(21)');
    expect(parsed?.recentBalls).toEqual(['1', '4', '0', '6']);
  });
});
