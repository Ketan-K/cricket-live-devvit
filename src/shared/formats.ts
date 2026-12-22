import type { MatchFormat } from './types';

export interface FormatRules {
  readonly label: string;
  readonly maxOvers: number | null;
  readonly maxInnings: number;
  readonly powerplayOvers: number;
}

export const MATCH_FORMATS: Record<MatchFormat, FormatRules> = {
  T20: {
    label: 'T20',
    maxOvers: 20,
    maxInnings: 2,
    powerplayOvers: 6,
  },
  ODI: {
    label: 'ODI',
    maxOvers: 50,
    maxInnings: 2,
    powerplayOvers: 10,
  },
  TEST: {
    label: 'Test',
    maxOvers: null,
    maxInnings: 4,
    powerplayOvers: 0,
  },
};

/**
 * Converts cricket overs notation (e.g. "14.3") into total decimal overs (14.5).
 * Returns 0 for invalid or empty inputs.
 */
export function oversToDecimal(overs: string): number {
  const trimmed = overs.trim();
  if (!trimmed) return 0;
  const parts = trimmed.split('.');
  const whole = Number.parseInt(parts[0] ?? '0', 10);
  const balls = Number.parseInt(parts[1] ?? '0', 10);
  if (Number.isNaN(whole) || Number.isNaN(balls) || whole < 0 || balls < 0 || balls > 5) {
    return 0;
  }
  return whole + balls / 6;
}

/**
 * Computes formatted current run rate (e.g. "9.24").
 */
export function computeRunRate(runs: number, overs: string): string {
  const decimalOvers = oversToDecimal(overs);
  if (decimalOvers <= 0) return '0.00';
  return (runs / decimalOvers).toFixed(2);
}

/**
 * Computes formatted required run rate for a chase, or undefined if not applicable.
 */
export function computeRequiredRunRate(
  target: number | undefined,
  runs: number,
  overs: string,
  format: MatchFormat
): string | undefined {
  if (!target || target <= 0) return undefined;
  const maxOvers = MATCH_FORMATS[format].maxOvers;
  if (!maxOvers) return undefined;

  const remainingRuns = Math.max(0, target - runs);
  if (remainingRuns === 0) return '0.00';

  const bowledOvers = oversToDecimal(overs);
  const remainingOvers = maxOvers - bowledOvers;
  if (remainingOvers <= 0) return '—';
  return (remainingRuns / remainingOvers).toFixed(2);
}

/**
 * Devvit Realtime channel names may only contain letters, numbers, and underscores.
 */
export function toRealtimeChannel(matchId: string): string {
  return `match_${matchId.replace(/[^a-zA-Z0-9_]/g, '_')}`;
}

const TEAM_FLAG_MAP: Record<string, string> = {
  // International Cricket Teams
  IND: '🇮🇳',
  INDIA: '🇮🇳',
  SL: '🇱🇰',
  'SRI LANKA': '🇱🇰',
  AUS: '🇦🇺',
  AUSTRALIA: '🇦🇺',
  ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  ENGLAND: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  PAK: '🇵🇰',
  PAKISTAN: '🇵🇰',
  NZ: '🇳🇿',
  'NEW ZEALAND': '🇳🇿',
  SA: '🇿🇦',
  RSA: '🇿🇦',
  'SOUTH AFRICA': '🇿🇦',
  WI: '🌴',
  'WEST INDIES': '🌴',
  BAN: '🇧🇩',
  BANGLADESH: '🇧🇩',
  AFG: '🇦🇫',
  AFGHANISTAN: '🇦🇫',
  IRE: '🇮🇪',
  IRELAND: '🇮🇪',
  ZIM: '🇿🇼',
  ZIMBABWE: '🇿🇼',
  SCO: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  SCOTLAND: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  NED: '🇳🇱',
  NETHERLANDS: '🇳🇱',
  USA: '🇺🇸',
  NEP: '🇳🇵',
  NEPAL: '🇳🇵',
  UAE: '🇦🇪',
  NAM: '🇳🇦',
  OMA: '🇴🇲',
  CAN: '🇨🇦',
  // Franchise / T20 League Emblems
  CSK: '🦁',
  MI: '🔵',
  RCB: '🔴',
  KKR: '🟣',
  SRH: '🧡',
  RR: '🩷',
  DC: '🔷',
  PBKS: '🛡️',
  GT: '⚡',
  LSG: '🦅',
};

/**
 * Resolves a country flag or franchise emblem for any cricket team code/name.
 * Falls back to 🏏 for custom or unlisted teams.
 */
export function getTeamFlag(codeOrName: string): string {
  const key = codeOrName.trim().toUpperCase();
  return TEAM_FLAG_MAP[key] ?? '🏏';
}

/**
 * Computes the current Powerplay / match phase badge from overs & format.
 */
export function getMatchPhaseLabel(overs: string, format: MatchFormat): string | undefined {
  const dec = oversToDecimal(overs);
  if (dec <= 0) return undefined;
  const ppOvers = MATCH_FORMATS[format].powerplayOvers;
  if (ppOvers > 0 && dec <= ppOvers) {
    return `PP1 (1–${ppOvers})`;
  }
  if (format === 'T20' && dec > 15) {
    return 'Death Overs';
  }
  if (format === 'ODI' && dec > 40) {
    return 'Death Overs';
  }
  return 'Middle Overs';
}
