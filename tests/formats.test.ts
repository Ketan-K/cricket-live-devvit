import { describe, expect, it } from 'vitest';
import {
  MATCH_FORMATS,
  computeRequiredRunRate,
  computeRunRate,
  getMatchPhaseLabel,
  getTeamFlag,
  oversToDecimal,
  toRealtimeChannel,
} from '../src/shared/formats';

describe('cricket format math', () => {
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
    expect(getMatchPhaseLabel('3.4', 'T20')).toBe('PP1 (1–6)');
    expect(getMatchPhaseLabel('10.2', 'T20')).toBe('Middle Overs');
    expect(getMatchPhaseLabel('17.1', 'T20')).toBe('Death Overs');
    expect(getMatchPhaseLabel('8.0', 'ODI')).toBe('PP1 (1–10)');
  });
});
