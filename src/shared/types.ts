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

export interface MatchState {
  status: MatchStatus;
  innings: 1 | 2;
  battingTeam: 'A' | 'B';
  runs: number;
  wickets: number;
  overs: string;
  target?: number;
  runRate: string;
  requiredRunRate?: string;
  toss?: string;
  powerplay?: string;
  partnership?: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  recentBalls: string[];
  headline: string;
  updatedAt: number;
}

export interface OverSummary {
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
  | { type: 'SCORE_UPDATE'; state: MatchState; momentum?: OverSummary[] }
  | { type: 'POLL_OPEN'; poll: PollWithCounts }
  | { type: 'POLL_CLOSE'; pollId: string }
  | { type: 'POLL_VOTE'; pollId: string; counts: Record<string, number> }
  | { type: 'MVP_UPDATE'; counts: Record<string, number> }
  | { type: 'CHEER_BURST'; cheers: CheerStats }
  | { type: 'REACTION_BURST'; reactions: ReactionCounts; lastReaction: ReactionType };
