import type {
  BatterScore,
  BowlerScore,
  LiveTickerState,
  MatchFormat,
  MatchState,
  WinProbability,
} from './types';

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
 * Converts cricket overs notation (e.g. "14.3") into total legal balls bowled (e.g. 87).
 * Returns 0 for invalid or empty inputs.
 */
export function oversToBalls(overs: string): number {
  const trimmed = overs.trim();
  if (!trimmed) return 0;
  const parts = trimmed.split('.');
  const whole = Number.parseInt(parts[0] ?? '0', 10);
  const balls = Number.parseInt(parts[1] ?? '0', 10);
  if (Number.isNaN(whole) || Number.isNaN(balls) || whole < 0 || balls < 0 || balls > 5) {
    return 0;
  }
  return whole * 6 + balls;
}

/**
 * Formats canonical legal balls bowled into cricket overs notation (e.g. 87 -> "14.3").
 */
export function formatOvers(ballsBowled: number): string {
  const safeBalls = Math.max(0, Math.floor(ballsBowled));
  const whole = Math.floor(safeBalls / 6);
  const rem = safeBalls % 6;
  return `${whole}.${rem}`;
}

/**
 * Converts cricket overs notation (e.g. "14.3") into total decimal overs (14.5).
 * Returns 0 for invalid or empty inputs.
 */
export function oversToDecimal(overs: string): number {
  return oversToBalls(overs) / 6;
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
    return `PP1 (1-${ppOvers})`;
  }
  if (format === 'T20' && dec > 15) {
    return 'Death Overs';
  }
  if (format === 'ODI' && dec > 40) {
    return 'Death Overs';
  }
  return 'Middle Overs';
}

export function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(count);
}

export interface ChaseEquation {
  runsNeeded: number;
  ballsRemaining: number;
  requiredRunRate: string;
  equationText: string;
}

/**
 * Computes remaining runs & balls in a 2nd-innings chase (e.g. "Need 34 off 18 balls").
 */
export function computeChaseEquation(
  target: number | undefined,
  runs: number,
  overs: string,
  format: MatchFormat
): ChaseEquation | null {
  if (!target || target <= 0) return null;
  const maxOvers = MATCH_FORMATS[format].maxOvers;
  if (!maxOvers) return null;

  const runsNeeded = Math.max(0, target - runs);
  const bowledBalls = oversToBalls(overs);
  const ballsRemaining = Math.max(0, maxOvers * 6 - bowledBalls);

  if (runsNeeded === 0) {
    return {
      runsNeeded: 0,
      ballsRemaining,
      requiredRunRate: '0.00',
      equationText: 'Target achieved',
    };
  }

  const rrr = ballsRemaining > 0 ? ((runsNeeded / ballsRemaining) * 6).toFixed(2) : '-';
  return {
    runsNeeded,
    ballsRemaining,
    requiredRunRate: rrr,
    equationText: `Need ${runsNeeded} off ${ballsRemaining} ${ballsRemaining === 1 ? 'ball' : 'balls'}`,
  };
}

export interface MatchTension {
  level: 'CALM' | 'RISING' | 'CRITICAL';
  label: string;
}

/**
 * Derives a live match tension indicator from RRR vs CRR, remaining balls, and recent wickets.
 */
export function computeMatchTension(
  state: MatchState | LiveTickerState,
  format: MatchFormat
): MatchTension | null {
  if (state.status !== 'LIVE') return null;

  const lastBall = state.recentBalls[state.recentBalls.length - 1];
  const recentWickets = state.recentBalls.slice(-6).filter((b) => b === 'W').length;
  const crr = Number.parseFloat(state.runRate) || 0;
  const rrr = state.requiredRunRate ? Number.parseFloat(state.requiredRunRate) : 0;
  const chase = state.innings === 2 ? computeChaseEquation(state.target, state.runs, state.overs, format) : null;

  if (chase && chase.runsNeeded > 0 && chase.ballsRemaining <= 12 && chase.runsNeeded <= 24) {
    return { level: 'CRITICAL', label: `Nail-Biter: ${chase.equationText}` };
  }

  if (state.innings === 2 && rrr > 0 && crr > 0) {
    const gap = rrr - crr;
    if (gap >= 2.5 || rrr >= 12) {
      return {
        level: 'CRITICAL',
        label: `RRR Rising (${rrr.toFixed(2)} vs CRR ${crr.toFixed(2)})`,
      };
    }
    if (gap >= 1.0) {
      return {
        level: 'RISING',
        label: `Pressure Building: RRR ${rrr.toFixed(2)}`,
      };
    }
  }

  if (recentWickets >= 2) {
    return { level: 'CRITICAL', label: `${recentWickets} Wickets in Last 6 Balls` };
  }

  if (lastBall === 'W') {
    return { level: 'RISING', label: 'Wicket! New Batter Under Pressure' };
  }

  const dec = oversToDecimal(state.overs);
  if ((format === 'T20' && dec >= 16) || (format === 'ODI' && dec >= 42)) {
    return { level: 'RISING', label: 'Death Overs: Every Ball Counts' };
  }

  return null;
}

function clampPct(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Resolves live win probability (%) for Team A and Team B.
 * Prefers feed-supplied `state.winProbability` when present; otherwise computes
 * a deterministic limited-overs model from score, wickets in hand, and run rates.
 */
export function computeWinProbability(
  state: MatchState | LiveTickerState,
  format: MatchFormat
): WinProbability | null {
  if (state.winProbability) {
    const a = clampPct(state.winProbability.teamA, 0, 100);
    return {
      teamA: a,
      teamB: 100 - a,
      source: state.winProbability.source ?? 'FEED',
    };
  }

  if (state.status !== 'LIVE' && state.status !== 'INNINGS_BREAK') {
    return null;
  }

  const maxOvers = MATCH_FORMATS[format].maxOvers;
  if (!maxOvers) return null;

  const bowledBalls = state.ballsBowled ?? oversToBalls(state.overs);
  const maxBalls = maxOvers * 6;
  const progress = Math.min(1, bowledBalls / maxBalls);
  const wicketsInHand = Math.max(0, 10 - state.wickets);

  let battingWinPct = 50;

  if (state.innings === 2 && state.target && state.target > 0) {
    const runsNeeded = state.target - state.runs;
    const ballsRemaining = Math.max(0, maxBalls - bowledBalls);

    if (runsNeeded <= 0) {
      battingWinPct = 100;
    } else if (wicketsInHand <= 0 || ballsRemaining <= 0) {
      battingWinPct = 0;
    } else {
      const rrr = (runsNeeded / ballsRemaining) * 6;
      const parRate = format === 'T20' ? 8.5 : 5.6;
      const expectedWicketsLost = progress * 6.5;
      const wicketAdvantage = wicketsInHand - (10 - expectedWicketsLost);
      const rateDiff = parRate - rrr;

      // Logistic curve combining run-rate pressure and wickets in hand
      const logit = rateDiff * 0.42 + wicketAdvantage * 0.35;
      const rawPct = 100 / (1 + Math.exp(-logit));
      battingWinPct = clampPct(rawPct, 3, 97);
    }
  } else {
    // 1st innings: compare scoring rate vs format par + wickets in hand, scaled by innings progress
    const parRate = format === 'T20' ? 8.2 : 5.5;
    const crr = bowledBalls > 0 ? (state.runs / bowledBalls) * 6 : parRate;
    const expectedWicketsLost = progress * 6;
    const wicketAdvantage = wicketsInHand - (10 - expectedWicketsLost);
    const scoreSignal = (crr - parRate) * 0.32 + wicketAdvantage * 0.28;
    const weightedLogit = scoreSignal * (0.25 + 0.75 * progress);
    const rawPct = 100 / (1 + Math.exp(-weightedLogit));
    battingWinPct = clampPct(rawPct, 15, 85);
  }

  const teamA = state.battingTeam === 'A' ? battingWinPct : 100 - battingWinPct;
  return {
    teamA,
    teamB: 100 - teamA,
    source: 'MODEL',
  };
}

export type PlayerRatingTier = 'ELITE' | 'STRONG' | 'SOLID' | 'QUIET' | 'DULL';

export interface PlayerRating {
  label: 'On Fire' | 'Standout' | 'Solid' | 'Quiet' | 'Dull';
  tier: PlayerRatingTier;
  score: number;
}

/**
 * Computes a format-aware word rating ("On Fire", "Standout", "Solid", "Quiet", "Dull")
 * from a player's batting and bowling figures, plus an internal score for sorting.
 * Returns null if the player has not batted or bowled yet.
 */
export function computePlayerRating(
  batter: BatterScore | undefined,
  bowler: BowlerScore | undefined,
  format: MatchFormat
): PlayerRating | null {
  const hasBatted = Boolean(batter && (batter.runs > 0 || batter.balls > 0 || batter.dismissal));
  const bowledBalls = bowler?.overs ? oversToBalls(bowler.overs) : 0;
  const hasBowled = Boolean(
    bowler && (bowledBalls > 0 || bowler.wickets > 0 || bowler.runs > 0)
  );

  if (!hasBatted && !hasBowled) return null;

  let score = 5.0;

  if (hasBatted && batter) {
    score += Math.min(4.0, batter.runs * 0.06);
    if (batter.balls >= 6) {
      const sr = (batter.runs / batter.balls) * 100;
      if (format === 'T20') {
        score += Math.max(-0.8, Math.min(1.5, (sr - 130) / 50));
      } else if (format === 'ODI') {
        score += Math.max(-0.8, Math.min(1.5, (sr - 90) / 40));
      } else if (sr >= 70) {
        score += 0.3;
      }
    }
    score += (batter.fours ?? 0) * 0.05 + (batter.sixes ?? 0) * 0.12;
    if ((batter.onStrike || !batter.dismissal) && batter.runs >= 20) {
      score += 0.4;
    }
  }

  if (hasBowled && bowler) {
    score += bowler.wickets * 1.35 + (bowler.maidens ?? 0) * 0.4;
    if (bowledBalls >= 6) {
      const econ = (bowler.runs / bowledBalls) * 6;
      if (format === 'T20') {
        score += Math.max(-1.2, Math.min(1.5, (8.0 - econ) * 0.35));
      } else if (format === 'ODI') {
        score += Math.max(-1.2, Math.min(1.5, (5.5 - econ) * 0.45));
      } else {
        score += Math.max(-0.8, Math.min(1.2, (3.2 - econ) * 0.4));
      }
    }
  }

  // All-rounder synergy bonus
  if (hasBatted && batter && batter.runs >= 15 && hasBowled && bowler && bowler.wickets >= 1) {
    score += 0.5;
  }

  const clamped = Math.max(1.0, Math.min(10.0, score));

  if (clamped >= 8.5) {
    return { label: 'On Fire', tier: 'ELITE', score: clamped };
  }
  if (clamped >= 7.0) {
    return { label: 'Standout', tier: 'STRONG', score: clamped };
  }
  if (clamped >= 5.5) {
    return { label: 'Solid', tier: 'SOLID', score: clamped };
  }
  if (clamped >= 4.4) {
    return { label: 'Quiet', tier: 'QUIET', score: clamped };
  }
  return { label: 'Dull', tier: 'DULL', score: clamped };
}
