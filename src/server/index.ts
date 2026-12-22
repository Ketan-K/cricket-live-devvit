import { Hono } from 'hono';
import { getRequestListener } from '@hono/node-server';
import { context, createServer, getServerPort, reddit } from '@devvit/web/server';
import type { MatchFormat, MatchState, OverSummary, ReactionType } from '../shared/types';
import { resolveViewerIdentity } from './services/AuthService';
import { MatchService } from './services/MatchService';
import { PollService } from './services/PollService';
import { DugoutService } from './services/DugoutService';
import { FeedSyncService } from './services/FeedSyncService';

const app = new Hono();

// ---------------------------------------------------------------------------
// Public Fan Endpoints (DQE-optimized, scoped by context.postId -> matchId)
// ---------------------------------------------------------------------------

app.get('/api/match/snapshot', async (c) => {
  try {
    const [matchId, viewer] = await Promise.all([
      MatchService.resolveMatchId(context.postId),
      resolveViewerIdentity(),
    ]);
    const snapshot = await MatchService.getSnapshot(matchId, viewer);
    return c.json(snapshot);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to load match' }, 500);
  }
});

app.get('/api/match/scorecards', async (c) => {
  try {
    const matchId = await MatchService.resolveMatchId(context.postId);
    const scorecards = await MatchService.getScorecards(matchId);
    return c.json({ scorecards });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to load scorecards' }, 500);
  }
});

app.post('/api/match/poll/vote', async (c) => {
  try {
    const body = (await c.req.json()) as { pollId?: string; optionId?: string };
    if (!body.pollId || !body.optionId) {
      return c.json({ error: 'pollId and optionId are required' }, 400);
    }
    const [matchId, viewer] = await Promise.all([
      MatchService.resolveMatchId(context.postId),
      resolveViewerIdentity(),
    ]);
    const counts = await PollService.castVote(matchId, body.pollId, body.optionId, viewer.username);
    return c.json({ ok: true, counts });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Vote failed' }, 400);
  }
});

app.post('/api/match/dugout/cheer', async (c) => {
  try {
    const body = (await c.req.json()) as { side?: 'A' | 'B' };
    if (body.side !== 'A' && body.side !== 'B') {
      return c.json({ error: 'side must be A or B' }, 400);
    }
    const matchId = await MatchService.resolveMatchId(context.postId);
    const cheers = await DugoutService.cheer(matchId, body.side);
    return c.json({ ok: true, cheers });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Cheer failed' }, 500);
  }
});

const VALID_REACTIONS = new Set<ReactionType>(['fire', 'sixer', 'wicket', 'clap', 'clutch']);

app.post('/api/match/dugout/react', async (c) => {
  try {
    const body = (await c.req.json()) as { reaction?: ReactionType };
    if (!body.reaction || !VALID_REACTIONS.has(body.reaction)) {
      return c.json({ error: 'Invalid reaction type' }, 400);
    }
    const matchId = await MatchService.resolveMatchId(context.postId);
    const reactions = await DugoutService.react(matchId, body.reaction);
    return c.json({ ok: true, reactions });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Reaction failed' }, 500);
  }
});

app.post('/api/match/mvp/vote', async (c) => {
  try {
    const body = (await c.req.json()) as { playerName?: string };
    if (!body.playerName) {
      return c.json({ error: 'playerName is required' }, 400);
    }
    const [matchId, viewer] = await Promise.all([
      MatchService.resolveMatchId(context.postId),
      resolveViewerIdentity(),
    ]);
    const counts = await DugoutService.voteMvp(matchId, body.playerName, viewer.username);
    return c.json({ ok: true, counts });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'MVP vote failed' }, 400);
  }
});

// ---------------------------------------------------------------------------
// Authenticated Moderator Live Control Endpoints (ModControlAdapter)
// ---------------------------------------------------------------------------

app.post('/api/mod/score', async (c) => {
  const viewer = await resolveViewerIdentity();
  if (!viewer.isMod) {
    return c.json({ error: 'Moderator permissions required' }, 403);
  }

  try {
    const body = (await c.req.json()) as {
      patch: Partial<MatchState>;
      newOver?: OverSummary;
    };
    const matchId = await MatchService.resolveMatchId(context.postId);
    const result = await MatchService.updateScore(matchId, body.patch ?? {}, body.newOver);
    return c.json({ ok: true, ...result });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Score update failed' }, 400);
  }
});

app.post('/api/mod/poll/create', async (c) => {
  const viewer = await resolveViewerIdentity();
  if (!viewer.isMod) {
    return c.json({ error: 'Moderator permissions required' }, 403);
  }

  try {
    const body = (await c.req.json()) as { question?: string; options?: string[] };
    if (!body.question || !Array.isArray(body.options)) {
      return c.json({ error: 'question and options[] are required' }, 400);
    }
    const matchId = await MatchService.resolveMatchId(context.postId);
    const poll = await PollService.createPoll(matchId, body.question, body.options);
    return c.json({ ok: true, poll });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to create poll' }, 400);
  }
});

app.post('/api/mod/poll/close', async (c) => {
  const viewer = await resolveViewerIdentity();
  if (!viewer.isMod) {
    return c.json({ error: 'Moderator permissions required' }, 403);
  }

  try {
    const body = (await c.req.json()) as { pollId?: string };
    if (!body.pollId) {
      return c.json({ error: 'pollId is required' }, 400);
    }
    const matchId = await MatchService.resolveMatchId(context.postId);
    await PollService.closePoll(matchId, body.pollId);
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to close poll' }, 400);
  }
});

app.post('/api/mod/feed', async (c) => {
  const viewer = await resolveViewerIdentity();
  if (!viewer.isMod) {
    return c.json({ error: 'Moderator permissions required' }, 403);
  }

  try {
    const body = (await c.req.json()) as {
      feedMode?: 'MOD_CONTROL' | 'EXTERNAL_API';
      externalMatchId?: string;
      syncNow?: boolean;
    };
    const matchId = await MatchService.resolveMatchId(context.postId);
    const mode = body.feedMode === 'EXTERNAL_API' ? 'EXTERNAL_API' : 'MOD_CONTROL';

    const config = await MatchService.updateFeedConfig(matchId, mode, body.externalMatchId);

    let syncedState: MatchState | null = null;
    let syncError: string | undefined;
    if (body.syncNow && mode === 'EXTERNAL_API') {
      const result = await FeedSyncService.syncMatch(matchId, { bypassCache: true });
      syncedState = result.state;
      syncError = result.error;
    }
    return c.json({ ok: true, config, syncedState, syncError });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to update feed config' }, 400);
  }
});

app.post('/internal/scheduler/sync-matches', async (c) => {
  try {
    const synced = await FeedSyncService.syncAllActiveMatches();
    return c.json({ ok: true, synced });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Scheduler sync failed' }, 500);
  }
});

// ---------------------------------------------------------------------------
// Devvit Menu & Form Handlers (Zero-Redeploy Match Creation for Future Events)
// ---------------------------------------------------------------------------

function parseCrexUrlDefaults(rawUrl: string): {
  matchId: string;
  title: string;
  series: string;
  format: MatchFormat;
  teamACode: string;
  teamAName: string;
  teamBCode: string;
  teamBName: string;
} {
  const clean = rawUrl.trim().split('?')[0]?.replace(/\/+$/, '') ?? '';
  const slug = clean.replace(/^https?:\/\/(www\.)?crex\.com\/cricket-live-score\//, '');
  const keyMatch = slug.match(/-([A-Za-z0-9]+)$/);
  const matchId = (keyMatch?.[1] ?? slug.slice(-24) ?? `match-${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-');

  const vsMatch = slug.match(/^([a-z0-9]+)-vs-([a-z0-9]+)-(.*)/i);
  const teamACode = (vsMatch?.[1] ?? 'T1').toUpperCase();
  const teamBCode = (vsMatch?.[2] ?? 'T2').toUpperCase();
  const rest = vsMatch?.[3] ?? slug;

  const format: MatchFormat = /\bodi\b/i.test(rest)
    ? 'ODI'
    : /\btest\b/i.test(rest)
      ? 'TEST'
      : 'T20';

  const title = `${teamACode} vs ${teamBCode} - Live Match Center`;
  return {
    matchId,
    title,
    series: 'Live Cricket',
    format,
    teamACode,
    teamAName: teamACode,
    teamBCode,
    teamBName: teamBCode,
  };
}

app.post('/internal/menu/create-match', (c) => {
  return c.json({
    showForm: {
      name: 'createMatchForm',
      form: {
        title: 'Create CreasePulse Match Center',
        description: 'Paste a CREX match URL to launch an auto-synced live match post.',
        acceptLabel: 'Launch Match Post',
        fields: [
          {
            type: 'string',
            name: 'crexUrl',
            label: 'CREX Match URL',
            helpText: 'e.g. https://crex.com/cricket-live-score/ind-vs-sl-1st-t20i-...-11AT',
            required: true,
          },
        ],
      },
    },
  });
});

app.post('/internal/form/create-match', async (c) => {
  try {
    const body = (await c.req.json()) as Record<string, unknown> & { values?: Record<string, unknown> };
    const v = (body.values ?? body) as Record<string, unknown>;
    const crexUrl = String(v.crexUrl ?? '').trim();
    if (!crexUrl) {
      return c.json({ showToast: 'Please paste a valid CREX match URL.' }, 400);
    }

    const parsed = parseCrexUrlDefaults(crexUrl);
    const config = await MatchService.createMatch({
      matchId: parsed.matchId,
      title: parsed.title,
      series: parsed.series,
      format: parsed.format,
      venue: 'Live Stadium',
      teamACode: parsed.teamACode,
      teamAName: parsed.teamAName,
      teamBCode: parsed.teamBCode,
      teamBName: parsed.teamBName,
      externalMatchId: crexUrl,
    });

    if (!context.subredditName) {
      return c.json({ showToast: 'Subreddit context missing.' }, 400);
    }

    try {
      await FeedSyncService.syncMatch(config.matchId);
    } catch {
      // Non-fatal: scheduler will retry on next 1-minute tick
    }

    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title: config.title,
      entry: 'default',
    });

    await MatchService.bindPostToMatch(post.id, config.matchId);

    return c.json({
      navigateTo: post.url,
    });
  } catch (err) {
    return c.json({
      showToast: `Failed to create match: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  }
});

const server = createServer(getRequestListener(app.fetch));
server.listen(getServerPort());
