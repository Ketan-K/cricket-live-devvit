import { context, reddit } from '@devvit/web/server';

export interface ViewerIdentity {
  username: string;
  isMod: boolean;
}

/**
 * Resolves the authenticated Reddit user and checks whether they hold
 * moderator permissions in the current subreddit. Never trusts client input.
 */
export async function resolveViewerIdentity(): Promise<ViewerIdentity> {
  let username = 'anonymous';
  try {
    const currentUser = await reddit.getCurrentUsername();
    if (currentUser) {
      username = currentUser;
    }
  } catch {
    username = 'anonymous';
  }

  if (username === 'anonymous' || !context.subredditName) {
    return { username, isMod: false };
  }

  try {
    const mods = await reddit
      .getModerators({
        subredditName: context.subredditName,
        username,
      })
      .all();
    return {
      username,
      isMod: mods.length > 0,
    };
  } catch {
    return { username, isMod: false };
  }
}
