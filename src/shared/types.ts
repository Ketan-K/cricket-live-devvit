export type MatchFormat = 'T20' | 'ODI' | 'TEST';

export type MatchStatus = 'UPCOMING' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED';

export type FeedMode = 'MOD_CONTROL' | 'EXTERNAL_API';

export interface TeamInfo {
  code: string;
  name: string;
  color: string;
}

export interface MatchConfig {
  matchId: string;
  title: string;
  series: string;
  format: MatchFormat;
  venue: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  squadA: string[];
  squadB: string[];
  feedMode: FeedMode;
  externalMatchId?: string;
  createdAt: number;
}

export interface BatterScore {
  name: string;
  runs: number;
  balls: number;
  fours?: number;
  sixes?: number;
  strikeRate?: string;
  dismissal?: string;
  onStrike?: boolean;
}

export interface BowlerScore {
  name: string;
  overs: string;
  maidens?: number;
  runs: number;
  wickets: number;
  economy?: string;
}

export interface FallOfWicket {
  wicket: number;
  score: string;
  batter: string;
  over: string;
}

export interface InningsScorecard {
  innings: number;
  teamCode: string;
  teamName: string;
  total: string;
  overs: string;
  extras?: string;
  batters: BatterScore[];
  bowlers: BowlerScore[];
  fallOfWickets?: FallOfWicket[];
  didNotBat?: string[];
}

export interface CommentaryEntry {
  id: string;
  over: string;
  text: string;
  event?: string;
}

export interface InningsSummary {
  innings: number;
  teamCode: string;
  score: string;
}

export interface BallEvent {
  over: number;
  label: string;
  isLegal: boolean;
}

export interface WinProbability {
  teamA: number;
  teamB: number;
  source?: 'FEED' | 'MODEL';
}

/**
 * Lightweight, high-frequency live score state stored at `match:{matchId}:ticker`
 * and broadcast on every ball via Devvit Realtime.
 */
export interface LiveTickerState {
  status: MatchStatus;
  innings: number;
  battingTeam: 'A' | 'B';
  runs: number;
  wickets: number;
  ballsBowled: number;
  overs: string;
  target?: number;
  firstInningsScore?: string;
  inningsSummaries?: InningsSummary[];
  scheduledStart?: string;
  resultText?: string;
  runRate: string;
  requiredRunRate?: string;
  toss?: string;
  powerplay?: string;
  partnership?: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  strikerStats?: BatterScore;
  nonStrikerStats?: BatterScore;
  bowlerStats?: BowlerScore;
  recentBalls: string[];
  recentBallEvents?: BallEvent[];
  winProbability?: WinProbability;
  headline: string;
  version?: number;
  updatedAt: number;
}

/**
 * Full match state assembled for initial snapshot & client state,
 * combining the live ticker with separately-stored scorecards & commentary.
 */
export interface MatchState extends LiveTickerState {
  scorecards?: InningsScorecard[];
  commentary?: CommentaryEntry[];
  momentum?: OverSummary[];
}

export interface OverSummary {
  innings?: number;
  over: number;
  runs: number;
  wickets: number;
}

export interface PollOption {
  id: string;
  label: string;
}

export interface Poll {
  pollId: string;
  question: string;
  options: PollOption[];
  status: 'OPEN' | 'CLOSED';
  createdAt: number;
}

export interface PollWithCounts extends Poll {
  counts: Record<string, number>;
  userVote?: string;
}

export interface CheerStats {
  teamA: number;
  teamB: number;
}

export type ReactionType = 'fire' | 'sixer' | 'wicket' | 'clap' | 'clutch';

export type ReactionCounts = Record<ReactionType, number>;

export interface GoldSku {
  sku: string;
  name: string;
  description: string;
  goldCost: number;
}

export interface MatchSnapshot {
  config: MatchConfig;
  state: MatchState;
  momentum: OverSummary[];
  polls: PollWithCounts[];
  mvpCounts: Record<string, number>;
  userMvpVote?: string;
  cheers: CheerStats;
  reactions: ReactionCounts;
  viewer: {
    username: string;
    isMod: boolean;
  };
  monetization: {
    paymentsEnabled: boolean;
    skus: GoldSku[];
  };
}

export type RealtimeEvent =
  | {
      type: 'SCORE_UPDATE';
      ticker: LiveTickerState;
      newCommentary?: CommentaryEntry[];
      momentum?: OverSummary[];
      momentumDelta?: OverSummary;
      scorecardsUpdated?: boolean;
    }
  | { type: 'POLL_OPEN'; poll: PollWithCounts }
  | { type: 'POLL_CLOSE'; pollId: string }
  | { type: 'POLL_VOTE'; pollId: string; counts: Record<string, number> }
  | { type: 'MVP_UPDATE'; counts: Record<string, number> }
  | { type: 'CHEER_BURST'; cheers: CheerStats }
  | { type: 'REACTION_BURST'; reactions: ReactionCounts; lastReaction: ReactionType };
