import type { MatchConfig, MatchState } from '../../shared/types';
import type { FeedAdapter, FetchStateOptions } from './FeedAdapter';

/**
 * Native zero-external-HTTP adapter.
 * State updates are pushed directly by subreddit moderators/app owner
 * via the authenticated Mod Live Control Drawer.
 */
export class ModControlAdapter implements FeedAdapter {
  readonly mode = 'MOD_CONTROL' as const;

  async fetchLatestState(
    _config: MatchConfig,
    _options?: FetchStateOptions
  ): Promise<Partial<MatchState> | null> {
    // ModControlAdapter is push-based via Mod endpoints; no external polling needed.
    return null;
  }
}
