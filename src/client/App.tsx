import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addWebViewModeListener,
  connectRealtime,
  disconnectRealtime,
  getWebViewMode,
  removeWebViewModeListener,
  requestExpandedMode,
} from '@devvit/web/client';
import type { JsonValue } from '@devvit/web/shared';
import { Maximize2, RefreshCw, Sparkles } from 'lucide-react';
import { formatCompactCount, getTeamFlag, toRealtimeChannel } from '../shared/formats';
import type {
  FeedMode,
  MatchConfig,
  MatchSnapshot,
  MatchState,
  OverSummary,
  ReactionCounts,
  ReactionType,
  RealtimeEvent,
} from '../shared/types';
import { ScoreboardHeader } from './components/ScoreboardHeader';
import { LiveTab } from './components/LiveTab';
import { LivePollsTab } from './components/LivePollsTab';
import { ScorecardTab } from './components/ScorecardTab';
import { FanDugoutTab } from './components/FanDugoutTab';
import { ModControlDrawer } from './components/ModControlDrawer';
import { StandoutPlayersCard } from './components/StandoutPlayersCard';
import { WinProbabilityBar } from './components/WinProbabilityBar';
import { CricketBatIcon, CricketStumpsIcon } from './components/CricketIcons';

const STADIUM_REACTIONS: Array<{ id: ReactionType; emoji: string; label: string }> = [
  { id: 'fire', emoji: '🔥', label: 'Fire' },
  { id: 'sixer', emoji: '🚀', label: 'Sixer' },
  { id: 'wicket', emoji: '🎯', label: 'Wicket' },
  { id: 'clap', emoji: '👏', label: 'Clap' },
  { id: 'clutch', emoji: '😱', label: 'Clutch' },
];

interface CheerAndReactionsBarProps {
  config: MatchConfig;
  cheers: MatchSnapshot['cheers'];
  reactions: ReactionCounts;
  onCheer: (side: 'A' | 'B') => void;
  onReaction: (reaction: ReactionType) => void;
}

function CheerAndReactionsBar({
  config,
  cheers,
  reactions,
  compact = false,
  onCheer,
  onReaction,
}: CheerAndReactionsBarProps & { compact?: boolean }) {
  const totalCheers = cheers.teamA + cheers.teamB;
  const teamACheerPct = totalCheers > 0 ? Math.round((cheers.teamA / totalCheers) * 100) : 50;

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-label={`Cheer ${config.teamA.name} (${cheers.teamA} ${cheers.teamA === 1 ? 'cheer' : 'cheers'})`}
          onClick={() => onCheer('A')}
          className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold text-[#F2F4F5] hover:brightness-125 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] transition cursor-pointer tabular-nums"
          style={{
            borderColor: `${config.teamA.color}66`,
            backgroundColor: `${config.teamA.color}22`,
          }}
        >
          <span aria-hidden="true">{getTeamFlag(config.teamA.code)}</span>
          <span>
            {config.teamA.code} (
            <span key={cheers.teamA} className="animate-cp-count">
              {formatCompactCount(cheers.teamA)}
            </span>
            )
          </span>
        </button>
        <button
          type="button"
          aria-label={`Cheer ${config.teamB.name} (${cheers.teamB} ${cheers.teamB === 1 ? 'cheer' : 'cheers'})`}
          onClick={() => onCheer('B')}
          className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold text-[#F2F4F5] hover:brightness-125 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] transition cursor-pointer tabular-nums"
          style={{
            borderColor: `${config.teamB.color}66`,
            backgroundColor: `${config.teamB.color}22`,
          }}
        >
          <span aria-hidden="true">{getTeamFlag(config.teamB.code)}</span>
          <span>
            {config.teamB.code} (
            <span key={cheers.teamB} className="animate-cp-count">
              {formatCompactCount(cheers.teamB)}
            </span>
            )
          </span>
        </button>
      </div>

      <div
        role="progressbar"
        aria-label="Team cheer tug-of-war"
        aria-valuenow={teamACheerPct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1 w-full overflow-hidden rounded-full opacity-90"
        style={{ backgroundColor: config.teamB.color }}
      >
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${teamACheerPct}%`,
            backgroundColor: config.teamA.color,
          }}
        />
      </div>

      {!compact && (
        <div className="grid grid-cols-5 gap-1.5">
          {STADIUM_REACTIONS.map((r) => {
            const count = reactions?.[r.id] ?? 0;
            return (
              <button
                key={r.id}
                type="button"
                aria-label={`${r.label} reaction (${count})`}
                onClick={() => onReaction(r.id)}
                className="flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-white/10 bg-[#131F23] px-1.5 py-1 text-xs font-medium text-[#D7DADC] hover:bg-[#1A282D] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] transition cursor-pointer tabular-nums"
                title={r.label}
              >
                {r.id === 'sixer' ? (
                  <CricketBatIcon className="h-3.5 w-3.5 text-[#FF4500]" />
                ) : r.id === 'wicket' ? (
                  <CricketStumpsIcon className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <span aria-hidden="true">{r.emoji}</span>
                )}
                <span key={count} className="animate-cp-count text-[#8BA2AD]">
                  {formatCompactCount(count)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getDevvitToken(): string | undefined {
  const g = globalThis as { devvit?: { token?: string } };
  if (g.devvit?.token) return g.devvit.token;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('token') ?? params.get('webbit_token') ?? undefined;
  } catch {
    return undefined;
  }
}

function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const token = getDevvitToken();
  if (!token) return fetch(input, init);
  const headers = new Headers(init?.headers);
  if (!headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}

export default function App() {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<'live' | 'scorecard' | 'squads'>('live');
  const initializedTabRef = useRef(false);
  const [showModDrawer, setShowModDrawer] = useState(false);
  const [isInline, setIsInline] = useState<boolean>(() => {
    if ((window as unknown as { __CP_MODE__?: string }).__CP_MODE__ === 'expanded') {
      return false;
    }
    try {
      return getWebViewMode() === 'inline';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if ((window as unknown as { __CP_MODE__?: string }).__CP_MODE__ === 'expanded') {
      setIsInline(false);
      return;
    }
    const listener = (mode: 'inline' | 'expanded') => {
      setIsInline(mode === 'inline');
    };
    addWebViewModeListener(listener);
    return () => {
      removeWebViewModeListener(listener);
    };
  }, []);

  function handleOpenExpanded(e: React.MouseEvent<HTMLButtonElement>) {
    try {
      requestExpandedMode(e.nativeEvent, 'expanded');
    } catch {
      // Fallback for non-Devvit browser preview
    }
  }

  function showToast(msg: string, kind: 'ok' | 'err' = 'ok') {
    setToast({ msg, kind });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 2400);
  }

  const loadSnapshot = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch('/api/match/snapshot');
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).trim().slice(0, 180);
        const hasDevvit = Boolean((globalThis as { devvit?: unknown }).devvit);
        const hasToken = Boolean(getDevvitToken());
        throw new Error(
          `HTTP ${res.status}${detail ? ` — ${detail}` : ''} [devvit=${hasDevvit}, token=${hasToken}]`
        );
      }
      const data = (await res.json()) as MatchSnapshot;
      setSnapshot(data);
      if (!initializedTabRef.current) {
        initializedTabRef.current = true;
        const done =
          data.state.status === 'COMPLETED' ||
          (data.state.innings === 2 &&
            Boolean(data.state.target && data.state.target > 0 && data.state.runs >= data.state.target));
        if (done) setActiveTab('scorecard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load match');
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  // Listen for same-origin moderator score patch messages
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data as { type?: string; patch?: Partial<MatchState> } | null;
      if (!msg || msg.type !== 'CREASEPULSE_SYNC_PATCH' || !msg.patch) return;
      if (!snapshot?.viewer?.isMod) return;
      void handlePushScore(msg.patch);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot?.viewer?.isMod]);

  // Fallback live polling when Devvit Realtime is disconnected (e.g. local browser preview)
  useEffect(() => {
    if (connected) return;
    const timer = window.setInterval(() => {
      void loadSnapshot();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [connected, loadSnapshot]);

  const matchId = snapshot?.config.matchId;

  const refreshScorecards = useCallback(async () => {
    try {
      const res = await apiFetch('/api/match/scorecards');
      if (!res.ok) return;
      const data = (await res.json()) as { scorecards?: MatchState['scorecards'] };
      if (!data.scorecards) return;
      setSnapshot((prev) =>
        prev ? { ...prev, state: { ...prev.state, scorecards: data.scorecards } } : prev
      );
    } catch {
      // Non-fatal: full snapshot refresh will reconcile on reconnect
    }
  }, []);

  useEffect(() => {
    if (!matchId) return;
    const channel = toRealtimeChannel(matchId);

    try {
      connectRealtime<JsonValue>({
        channel,
        onConnect: () => setConnected(true),
        onDisconnect: () => setConnected(false),
        onMessage: (raw) => {
          const event = raw as unknown as RealtimeEvent;
          if (event.type === 'SCORE_UPDATE' && event.scorecardsUpdated) {
            void refreshScorecards();
          }
          setSnapshot((prev) => {
            if (!prev) return prev;
            switch (event.type) {
              case 'SCORE_UPDATE': {
                if (
                  typeof event.ticker.version === 'number' &&
                  typeof prev.state.version === 'number' &&
                  event.ticker.version < prev.state.version
                ) {
                  return prev;
                }
                let nextCommentary = prev.state.commentary;
                if (event.newCommentary && event.newCommentary.length > 0) {
                  const seen = new Set<string>();
                  nextCommentary = [...event.newCommentary, ...(prev.state.commentary ?? [])]
                    .filter((entry) => {
                      if (seen.has(entry.id)) return false;
                      seen.add(entry.id);
                      return true;
                    })
                    .slice(0, 40);
                }

                let nextMomentum = event.momentum ?? prev.momentum;
                if (!event.momentum && event.momentumDelta) {
                  const delta = event.momentumDelta;
                  const deltaInnings = delta.innings ?? event.ticker.innings;
                  const filtered = prev.momentum.filter(
                    (o) => (o.innings ?? 1) !== deltaInnings || o.over !== delta.over
                  );
                  nextMomentum = [...filtered, { ...delta, innings: deltaInnings }]
                    .sort((a, b) => (a.innings ?? 1) - (b.innings ?? 1) || a.over - b.over)
                    .slice(-40);
                }

                return {
                  ...prev,
                  state: {
                    ...event.ticker,
                    ...(prev.state.scorecards ? { scorecards: prev.state.scorecards } : {}),
                    ...(nextCommentary ? { commentary: nextCommentary } : {}),
                  },
                  momentum: nextMomentum,
                };
              }
              case 'POLL_OPEN':
                return {
                  ...prev,
                  polls: [event.poll, ...prev.polls.filter((p) => p.pollId !== event.poll.pollId)],
                };
              case 'POLL_CLOSE':
                return {
                  ...prev,
                  polls: prev.polls.map((p) =>
                    p.pollId === event.pollId ? { ...p, status: 'CLOSED' } : p
                  ),
                };
              case 'POLL_VOTE':
                return {
                  ...prev,
                  polls: prev.polls.map((p) =>
                    p.pollId === event.pollId ? { ...p, counts: event.counts } : p
                  ),
                };
              case 'MVP_UPDATE':
                return { ...prev, mvpCounts: event.counts };
              case 'CHEER_BURST':
                return { ...prev, cheers: event.cheers };
              case 'REACTION_BURST':
                return { ...prev, reactions: event.reactions };
              default:
                return prev;
            }
          });
        },
      });
    } catch {
      setConnected(false);
    }

    return () => {
      disconnectRealtime(channel);
    };
  }, [matchId]);

  async function handlePollVote(pollId: string, optionId: string) {
    const previous = snapshot;
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        polls: prev.polls.map((p) => {
          if (p.pollId !== pollId || p.userVote === optionId) return p;
          const nextCounts = { ...p.counts };
          if (p.userVote && nextCounts[p.userVote]) {
            nextCounts[p.userVote] = Math.max(0, (nextCounts[p.userVote] ?? 0) - 1);
          }
          nextCounts[optionId] = (nextCounts[optionId] ?? 0) + 1;
          return { ...p, counts: nextCounts, userVote: optionId };
        }),
      };
    });

    try {
      const res = await apiFetch('/api/match/poll/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pollId, optionId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { counts: Record<string, number> };
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              polls: prev.polls.map((p) =>
                p.pollId === pollId ? { ...p, counts: data.counts, userVote: optionId } : p
              ),
            }
          : prev
      );
      showToast('Vote recorded!');
    } catch {
      if (previous) setSnapshot(previous);
      showToast('Could not record vote. Please retry.', 'err');
    }
  }

  async function handleCheer(side: 'A' | 'B') {
    const previous = snapshot;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            cheers: {
              teamA: prev.cheers.teamA + (side === 'A' ? 1 : 0),
              teamB: prev.cheers.teamB + (side === 'B' ? 1 : 0),
            },
          }
        : prev
    );

    try {
      const res = await apiFetch('/api/match/dugout/cheer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ side }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { cheers: MatchSnapshot['cheers'] };
      setSnapshot((prev) => (prev ? { ...prev, cheers: data.cheers } : prev));
    } catch {
      if (previous) setSnapshot(previous);
      showToast('Could not send cheer.', 'err');
    }
  }

  async function handleReaction(reaction: ReactionType) {
    const previous = snapshot;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            reactions: {
              ...prev.reactions,
              [reaction]: (prev.reactions[reaction] ?? 0) + 1,
            },
          }
        : prev
    );

    try {
      const res = await apiFetch('/api/match/dugout/react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reaction }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { reactions: ReactionCounts };
      setSnapshot((prev) => (prev ? { ...prev, reactions: data.reactions } : prev));
    } catch {
      if (previous) setSnapshot(previous);
      showToast('Could not send reaction.', 'err');
    }
  }

  async function handleMvpVote(playerName: string) {
    try {
      const res = await apiFetch('/api/match/mvp/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { counts: Record<string, number> };
      setSnapshot((prev) =>
        prev ? { ...prev, mvpCounts: data.counts, userMvpVote: playerName } : prev
      );
      showToast(`MVP vote: ${playerName}`);
    } catch {
      showToast('Could not submit MVP vote.', 'err');
    }
  }

  async function handlePushScore(patch: Partial<MatchState>, newOver?: OverSummary) {
    try {
      const res = await apiFetch('/api/mod/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patch, newOver }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { state: MatchState; momentum: OverSummary[] };
      setSnapshot((prev) =>
        prev ? { ...prev, state: data.state, momentum: data.momentum } : prev
      );
      showToast('Live score broadcast!');
    } catch {
      showToast('Failed to broadcast score update.', 'err');
    }
  }

  async function handleCreatePoll(question: string, options: string[]) {
    try {
      const res = await apiFetch('/api/mod/poll/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, options }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { poll: MatchSnapshot['polls'][number] };
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              polls: [data.poll, ...prev.polls.filter((p) => p.pollId !== data.poll.pollId)],
            }
          : prev
      );
      setActiveTab('live');
      showToast('Live poll launched!');
    } catch {
      showToast('Failed to launch poll.', 'err');
    }
  }

  async function handleUpdateFeed(
    feedMode: FeedMode,
    externalMatchId: string,
    syncNow: boolean
  ): Promise<string | undefined> {
    try {
      const res = await apiFetch('/api/mod/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedMode, externalMatchId, syncNow }),
      });
      if (!res.ok) return 'Failed to update feed config.';
      const data = (await res.json()) as {
        config: MatchConfig;
        syncedState: MatchState | null;
        syncError?: string;
      };
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              config: data.config,
              state: data.syncedState ?? prev.state,
            }
          : prev
      );
      if (data.syncError) {
        return data.syncError;
      }
      showToast(data.syncedState ? 'Live feed synced!' : 'Feed config saved!');
      return undefined;
    } catch {
      return 'Network error updating feed config.';
    }
  }

  async function handleLoadMatches(
    query?: string
  ): Promise<Array<{ id: string; label: string; status?: string }>> {
    const res = await apiFetch(`/api/mod/matches?q=${encodeURIComponent(query ?? '')}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      matches?: Array<{ id: string; label: string; status?: string }>;
    };
    return data.matches ?? [];
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md p-6 text-center space-y-3">
        <p className="text-sm text-rose-300">Unable to load Match Center: {error}</p>
        <button
          type="button"
          onClick={() => void loadSnapshot()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#FF4500] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF5719] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-3 animate-pulse" aria-busy="true">
        <div className="h-32 rounded-xl bg-[#131F23] border border-white/10" />
        <div className="h-10 rounded-lg bg-[#131F23] border border-white/10" />
        <div className="h-28 rounded-xl bg-[#131F23] border border-white/10" />
      </div>
    );
  }

  const featuredPolls = snapshot.polls.slice(0, 1);
  const isCompleted =
    snapshot.state.status === 'COMPLETED' ||
    (snapshot.state.innings === 2 &&
      Boolean(
        snapshot.state.target &&
          snapshot.state.target > 0 &&
          snapshot.state.runs >= snapshot.state.target
      ));

  if (isInline) {
    return (
      <main className="mx-auto flex h-screen max-w-2xl flex-col justify-between gap-1.5 overflow-hidden p-2.5">

        <div className="min-h-0 flex-1 space-y-1.5 overflow-hidden">
          <ScoreboardHeader
            config={snapshot.config}
            state={snapshot.state}
            momentum={snapshot.momentum}
            connected={connected}
            isMod={snapshot.viewer.isMod}
            compact
            onToggleModDrawer={handleOpenExpanded}
          />

          {isCompleted ? (
            <StandoutPlayersCard config={snapshot.config} state={snapshot.state} compact />
          ) : (
            <>
              <WinProbabilityBar config={snapshot.config} state={snapshot.state} />

              <CheerAndReactionsBar
                config={snapshot.config}
                cheers={snapshot.cheers}
                reactions={snapshot.reactions}
                compact
                onCheer={(side) => void handleCheer(side)}
                onReaction={(r) => void handleReaction(r)}
              />

              {featuredPolls.length > 0 ? (
                <LivePollsTab polls={featuredPolls} compact onVote={handlePollVote} />
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#131F23] px-3 py-2.5 text-center text-xs text-[#8BA2AD]">
                  Scorecard, live polls &amp; MVP voting inside the Full Match Arena
                </div>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleOpenExpanded}
          className="flex min-h-[38px] w-full shrink-0 items-center justify-center gap-2 rounded-full bg-[#FF4500] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF5719] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] transition cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Open Full Match Arena
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-2.5 p-2.5 sm:p-3">

      <ScoreboardHeader
        config={snapshot.config}
        state={snapshot.state}
        momentum={snapshot.momentum}
        connected={connected}
        isMod={snapshot.viewer.isMod}
        onToggleModDrawer={() => setShowModDrawer((v) => !v)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`animate-cp-pop pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-center text-xs font-semibold shadow-lg backdrop-blur-sm ${
            toast.kind === 'err'
              ? 'border-rose-500/40 bg-[#131F23]/95 text-rose-200'
              : 'border-white/15 bg-[#1A282D]/95 text-[#F2F4F5]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#FF4500]" />
          {toast.msg}
        </div>
      )}

      {showModDrawer && snapshot.viewer.isMod && (
        <ModControlDrawer
          config={snapshot.config}
          state={snapshot.state}
          onClose={() => setShowModDrawer(false)}
          onCreatePoll={handleCreatePoll}
          onUpdateFeed={handleUpdateFeed}
          onLoadMatches={handleLoadMatches}
          onPushScore={handlePushScore}
        />
      )}

      {isCompleted ? (
        <StandoutPlayersCard config={snapshot.config} state={snapshot.state} />
      ) : (
        <>
          <WinProbabilityBar config={snapshot.config} state={snapshot.state} />

          <CheerAndReactionsBar
            config={snapshot.config}
            cheers={snapshot.cheers}
            reactions={snapshot.reactions}
            onCheer={(side) => void handleCheer(side)}
            onReaction={(r) => void handleReaction(r)}
          />
        </>
      )}

      {/* Reddit-Style Underline 3-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Match Center sections"
        className="grid grid-cols-3 border-b border-white/10 bg-[#131F23] rounded-t-xl"
      >
        {(
          [
            { id: 'live', label: snapshot.polls.length > 0 ? `Live (${snapshot.polls.length})` : 'Live' },
            { id: 'scorecard', label: 'Scorecard' },
            { id: 'squads', label: 'Squads & MVP' },
          ] as const
        ).map((tab, idx, arr) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  setActiveTab(arr[(idx + 1) % arr.length]!.id);
                } else if (e.key === 'ArrowLeft') {
                  setActiveTab(arr[(idx - 1 + arr.length) % arr.length]!.id);
                }
              }}
              className={`min-h-[38px] border-b-2 py-2 px-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer ${
                isActive
                  ? 'border-[#FF4500] text-[#F2F4F5]'
                  : 'border-transparent text-[#8BA2AD] hover:text-[#F2F4F5]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'live' && (
        <LiveTab
          config={snapshot.config}
          state={snapshot.state}
          momentum={snapshot.momentum}
          polls={snapshot.polls}
          onVote={handlePollVote}
        />
      )}
      {activeTab === 'scorecard' && (
        <ScorecardTab config={snapshot.config} state={snapshot.state} />
      )}
      {activeTab === 'squads' && (
        <FanDugoutTab
          config={snapshot.config}
          state={snapshot.state}
          mvpCounts={snapshot.mvpCounts}
          userMvpVote={snapshot.userMvpVote}
          paymentsEnabled={snapshot.monetization.paymentsEnabled}
          skus={snapshot.monetization.skus}
          onVoteMvp={handleMvpVote}
        />
      )}
    </main>
  );
}
