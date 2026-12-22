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
      apiKey?: string;
      syncNow?: boolean;
    };
    const matchId = await MatchService.resolveMatchId(context.postId);
    const mode = body.feedMode === 'EXTERNAL_API' ? 'EXTERNAL_API' : 'MOD_CONTROL';

    await FeedSyncService.saveApiCredentials(body.apiKey);
    const config = await MatchService.updateFeedConfig(matchId, mode, body.externalMatchId);

    let syncedState: MatchState | null = null;
    let syncError: string | undefined;
    if (body.syncNow && mode === 'EXTERNAL_API') {
      const result = await FeedSyncService.syncMatch(matchId);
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

app.post('/internal/menu/create-match', (c) => {
  return c.json({
    showForm: {
      name: 'createMatchForm',
      form: {
        title: 'Create CreasePulse Match Center',
        acceptLabel: 'Launch Match Post',
        fields: [
          {
            type: 'string',
            name: 'matchId',
            label: 'Unique Match ID (slug)',
            defaultValue: '2026-12-22-ind-vs-sl-t20',
            required: true,
          },
          {
            type: 'string',
            name: 'title',
            label: 'Post & Match Title',
            defaultValue: 'IND vs SL — Live T20I Match Center & Fan Dugout',
            required: true,
          },
          {
            type: 'string',
            name: 'series',
            label: 'Series / Tournament',
            defaultValue: 'Sri Lanka Tour of India 2026',
            required: true,
          },
          {
            type: 'select',
            name: 'format',
            label: 'Match Format',
            options: [
              { label: 'T20 (20 Overs)', value: 'T20' },
              { label: 'ODI (50 Overs)', value: 'ODI' },
              { label: 'Test Match', value: 'TEST' },
            ],
            defaultValue: ['T20'],
            required: true,
          },
          {
            type: 'string',
            name: 'teamACode',
            label: 'Team A Code (e.g. IND)',
            defaultValue: 'IND',
            required: true,
          },
          {
            type: 'string',
            name: 'teamAName',
            label: 'Team A Full Name',
            defaultValue: 'India',
            required: true,
          },
          {
            type: 'string',
            name: 'teamBCode',
            label: 'Team B Code (e.g. SL)',
            defaultValue: 'SL',
            required: true,
          },
          {
            type: 'string',
            name: 'teamBName',
            label: 'Team B Full Name',
            defaultValue: 'Sri Lanka',
            required: true,
          },
          {
            type: 'string',
            name: 'venue',
            label: 'Venue',
            defaultValue: 'Wankhede Stadium, Mumbai',
          },
          {
            type: 'string',
            name: 'externalMatchId',
            label: 'External Cricket API Match ID (optional, for auto-sync)',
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
    const formatRaw = Array.isArray(v.format) ? v.format[0] : v.format;
    const format = (formatRaw === 'ODI' || formatRaw === 'TEST' ? formatRaw : 'T20') as MatchFormat;

    const matchId = String(v.matchId ?? `match-${Date.now()}`);
    const title = String(v.title ?? 'CreasePulse Live Match Center');

    const config = await MatchService.createMatch({
      matchId,
      title,
      series: String(v.series ?? 'Live Cricket'),
      format,
      venue: String(v.venue ?? 'Stadium'),
      teamACode: String(v.teamACode ?? 'IND'),
      teamAName: String(v.teamAName ?? 'India'),
      teamBCode: String(v.teamBCode ?? 'SL'),
      teamBName: String(v.teamBName ?? 'Sri Lanka'),
      externalMatchId: typeof v.externalMatchId === 'string' ? v.externalMatchId : undefined,
    });

    if (!context.subredditName) {
      return c.json({ showToast: 'Subreddit context missing.' }, 400);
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
