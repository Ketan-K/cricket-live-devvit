import type { MatchConfig, MatchState } from '../../shared/types';

/**
 * Pluggable live cricket data adapter interface.
 * Implementations can pull from moderator controls (zero external HTTP)
 * or from an allowlisted external cricket API.
 */
export interface FetchStateOptions {
  bypassCache?: boolean;
}

export interface FeedAdapter {
  readonly mode: MatchConfig['feedMode'];
  fetchLatestState(
    config: MatchConfig,
    options?: FetchStateOptions
  ): Promise<Partial<MatchState> | null>;
}
