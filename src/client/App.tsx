import { useEffect, useState } from 'react';
import {
  addWebViewModeListener,
  connectRealtime,
  disconnectRealtime,
  getWebViewMode,
  removeWebViewModeListener,
  requestExpandedMode,
} from '@devvit/web/client';
import type { JsonValue } from '@devvit/web/shared';
import { Maximize2, Sparkles } from 'lucide-react';
import { getTeamFlag, toRealtimeChannel } from '../shared/formats';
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
import { LivePollsTab } from './components/LivePollsTab';
import { FanDugoutTab } from './components/FanDugoutTab';
import { ModControlDrawer } from './components/ModControlDrawer';
import { SparkleBurst, type SparkleTrigger } from './components/SparkleBurst';
import { CricketBatIcon, CricketStumpsIcon } from './components/CricketIcons';

const STADIUM_REACTIONS: Array<{ id: ReactionType; emoji: string; label: string }> = [
  { id: 'fire', emoji: '🔥', label: 'Fire' },
  { id: 'sixer', emoji: '🚀', label: 'Sixer' },
  { id: 'wicket', emoji: '🎯', label: 'Wicket' },
  { id: 'clap', emoji: '👏', label: 'Clap' },
  { id: 'clutch', emoji: '😱', label: 'Clutch' },
];

export default function App() {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<'polls' | 'dugout'>('polls');
  const [showModDrawer, setShowModDrawer] = useState(false);
  const [sparkle, setSparkle] = useState<SparkleTrigger | null>(null);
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

  function fireSparkle(kind: SparkleTrigger['kind'], color?: string) {
    setSparkle({ id: Date.now() + Math.random(), kind, color });
  }

  function handleOpenExpanded(e: React.MouseEvent<HTMLButtonElement>) {
    try {
      requestExpandedMode(e.nativeEvent, 'expanded');
    } catch {
      // Fallback for non-Devvit browser preview
    }
  }

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2200);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/match/snapshot');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as MatchSnapshot;
        if (!cancelled) setSnapshot(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load match');
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const matchId = snapshot?.config.matchId;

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
          setSnapshot((prev) => {
            if (!prev) return prev;
            switch (event.type) {
              case 'SCORE_UPDATE': {
                const lastBall = event.state.recentBalls[event.state.recentBalls.length - 1];
                if (lastBall === '6') fireSparkle('six', '#10b981');
                else if (lastBall === '4') fireSparkle('four', '#38bdf8');
                else if (lastBall === 'W') fireSparkle('wicket', '#f43f5e');
                return {
                  ...prev,
                  state: event.state,
                  momentum: event.momentum ?? prev.momentum,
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
    // Optimistic UI update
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

    const res = await fetch('/api/match/poll/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pollId, optionId }),
    });
    if (res.ok) {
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
      fireSparkle('vote', '#10b981');
    }
  }

  async function handleCheer(side: 'A' | 'B') {
    fireSparkle(
      side === 'A' ? 'cheerA' : 'cheerB',
      side === 'A' ? snapshot?.config.teamA.color : snapshot?.config.teamB.color
    );
    // Optimistic bump for instant 1-tap feedback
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

    const res = await fetch('/api/match/dugout/cheer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ side }),
    });
    if (res.ok) {
      const data = (await res.json()) as { cheers: MatchSnapshot['cheers'] };
      setSnapshot((prev) => (prev ? { ...prev, cheers: data.cheers } : prev));
    }
  }

  async function handleReaction(reaction: ReactionType) {
    fireSparkle(reaction);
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

    const res = await fetch('/api/match/dugout/react', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reaction }),
    });
    if (res.ok) {
      const data = (await res.json()) as { reactions: ReactionCounts };
      setSnapshot((prev) => (prev ? { ...prev, reactions: data.reactions } : prev));
    }
  }

  async function handleMvpVote(playerName: string) {
    const res = await fetch('/api/match/mvp/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName }),
    });
    if (res.ok) {
      const data = (await res.json()) as { counts: Record<string, number> };
      setSnapshot((prev) =>
        prev ? { ...prev, mvpCounts: data.counts, userMvpVote: playerName } : prev
      );
      showToast(`MVP vote: ${playerName}`);
      fireSparkle('vote', '#f59e0b');
    }
  }

  async function handlePushScore(patch: Partial<MatchState>, newOver?: OverSummary) {
    const res = await fetch('/api/mod/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patch, newOver }),
    });
    if (res.ok) {
      const data = (await res.json()) as { state: MatchState; momentum: OverSummary[] };
      setSnapshot((prev) =>
        prev ? { ...prev, state: data.state, momentum: data.momentum } : prev
      );
      showToast('Live score broadcast!');
    }
  }

  async function handleCreatePoll(question: string, options: string[]) {
    const res = await fetch('/api/mod/poll/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, options }),
    });
    if (res.ok) {
      const data = (await res.json()) as { poll: MatchSnapshot['polls'][number] };
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              polls: [data.poll, ...prev.polls.filter((p) => p.pollId !== data.poll.pollId)],
            }
          : prev
      );
      setActiveTab('polls');
      showToast('Live poll launched!');
    }
  }

  async function handleUpdateFeed(
    feedMode: FeedMode,
    externalMatchId: string,
    apiKey: string,
    syncNow: boolean
  ): Promise<string | undefined> {
    const res = await fetch('/api/mod/feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feedMode, externalMatchId, apiKey, syncNow }),
    });
    if (res.ok) {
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
    }
    return 'Failed to update feed config.';
  }

  if (error) {
    return (
      <div className="p-6 text-center text-sm text-rose-400">
        Unable to load Match Center: {error}
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-3 animate-pulse">
        <div className="h-36 rounded-2xl bg-slate-900 border border-slate-800" />
        <div className="h-10 rounded-xl bg-slate-900 border border-slate-800" />
        <div className="h-32 rounded-2xl bg-slate-900 border border-slate-800" />
      </div>
    );
  }

  const totalCheers = snapshot.cheers.teamA + snapshot.cheers.teamB;
  const teamACheerPct = totalCheers > 0 ? Math.round((snapshot.cheers.teamA / totalCheers) * 100) : 50;
  const featuredPolls = snapshot.polls.slice(0, 1);

  if (isInline) {
    return (
      <main className="mx-auto flex h-screen max-w-2xl flex-col justify-between overflow-hidden p-2.5">
        <SparkleBurst trigger={sparkle} />

        <div className="space-y-2">
          <ScoreboardHeader
            config={snapshot.config}
            state={snapshot.state}
            connected={connected}
            isMod={snapshot.viewer.isMod}
            compact
            onToggleModDrawer={handleOpenExpanded}
          />

          {/* 1-Tap Cheer Bar + Tug-of-War */}
          <div className="space-y-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCheer('A')}
                className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold text-white hover:brightness-125 active:scale-[0.96] transition cursor-pointer tabular-nums"
                style={{
                  borderColor: `${snapshot.config.teamA.color}88`,
                  backgroundColor: `${snapshot.config.teamA.color}28`,
                }}
              >
                <span aria-hidden="true">{getTeamFlag(snapshot.config.teamA.code)}</span>
                <span>
                  {snapshot.config.teamA.code} ({snapshot.cheers.teamA})
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleCheer('B')}
                className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold text-white hover:brightness-125 active:scale-[0.96] transition cursor-pointer tabular-nums"
                style={{
                  borderColor: `${snapshot.config.teamB.color}88`,
                  backgroundColor: `${snapshot.config.teamB.color}28`,
                }}
              >
                <span aria-hidden="true">{getTeamFlag(snapshot.config.teamB.code)}</span>
                <span>
                  {snapshot.config.teamB.code} ({snapshot.cheers.teamB})
                </span>
              </button>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full opacity-90"
              style={{ backgroundColor: snapshot.config.teamB.color }}
            >
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${teamACheerPct}%`,
                  backgroundColor: snapshot.config.teamA.color,
                }}
              />
            </div>
          </div>

          {/* 1-Tap Stadium Reactions Row */}
          <div className="grid grid-cols-5 gap-1.5">
            {STADIUM_REACTIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => void handleReaction(r.id)}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 px-1.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-emerald-500/40 hover:bg-slate-800 active:scale-95 transition cursor-pointer tabular-nums"
                title={r.label}
              >
                {r.id === 'sixer' ? (
                  <CricketBatIcon className="h-3.5 w-3.5 text-emerald-400" />
                ) : r.id === 'wicket' ? (
                  <CricketStumpsIcon className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <span>{r.emoji}</span>
                )}
                <span className="text-slate-400">{snapshot.reactions?.[r.id] ?? 0}</span>
              </button>
            ))}
          </div>

          {/* Single Featured Poll (fits cleanly inside inline height) */}
          {featuredPolls.length > 0 ? (
            <LivePollsTab polls={featuredPolls} compact onVote={handlePollVote} />
          ) : (
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-center text-[11px] text-slate-400">
              Live polls &amp; MVP voting open in the Full Match Arena
            </div>
          )}
        </div>

        {/* Expand CTA */}
        <button
          type="button"
          onClick={handleOpenExpanded}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 active:scale-[0.99] transition cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Open Full Match Arena (All Polls, Momentum &amp; MVP)
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-2.5 p-2.5 sm:p-3">
      <SparkleBurst trigger={sparkle} />

      <ScoreboardHeader
        config={snapshot.config}
        state={snapshot.state}
        connected={connected}
        isMod={snapshot.viewer.isMod}
        onToggleModDrawer={() => setShowModDrawer((v) => !v)}
      />

      {toast && (
        <div className="animate-cp-pop flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-center text-xs font-semibold text-emerald-300">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          {toast}
        </div>
      )}

      {showModDrawer && snapshot.viewer.isMod && (
        <ModControlDrawer
          config={snapshot.config}
          state={snapshot.state}
          onClose={() => setShowModDrawer(false)}
          onPushScore={handlePushScore}
          onCreatePoll={handleCreatePoll}
          onUpdateFeed={handleUpdateFeed}
        />
      )}

      {/* Above-the-fold 1-Tap Cheer Bar + Tug-of-War */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCheer('A')}
            className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold text-white hover:brightness-125 active:scale-[0.96] transition cursor-pointer tabular-nums"
            style={{
              borderColor: `${snapshot.config.teamA.color}88`,
              backgroundColor: `${snapshot.config.teamA.color}28`,
            }}
          >
            <span aria-hidden="true">{getTeamFlag(snapshot.config.teamA.code)}</span>
            <span>
              {snapshot.config.teamA.code} ({snapshot.cheers.teamA})
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleCheer('B')}
            className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold text-white hover:brightness-125 active:scale-[0.96] transition cursor-pointer tabular-nums"
            style={{
              borderColor: `${snapshot.config.teamB.color}88`,
              backgroundColor: `${snapshot.config.teamB.color}28`,
            }}
          >
            <span aria-hidden="true">{getTeamFlag(snapshot.config.teamB.code)}</span>
            <span>
              {snapshot.config.teamB.code} ({snapshot.cheers.teamB})
            </span>
          </button>
        </div>

        <div
          className="h-1.5 w-full overflow-hidden rounded-full opacity-90"
          style={{ backgroundColor: snapshot.config.teamB.color }}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${teamACheerPct}%`,
              backgroundColor: snapshot.config.teamA.color,
            }}
          />
        </div>

        {/* 1-Tap Stadium Reactions Row */}
        <div className="grid grid-cols-5 gap-1.5">
          {STADIUM_REACTIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => void handleReaction(r.id)}
              className="flex items-center justify-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 px-1.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-emerald-500/40 hover:bg-slate-800 active:scale-95 transition cursor-pointer tabular-nums"
              title={r.label}
            >
              {r.id === 'sixer' ? (
                <CricketBatIcon className="h-3.5 w-3.5 text-emerald-400" />
              ) : r.id === 'wicket' ? (
                <CricketStumpsIcon className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <span>{r.emoji}</span>
              )}
              <span className="text-slate-400">{snapshot.reactions?.[r.id] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('polls')}
          className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === 'polls'
              ? 'bg-emerald-500 text-slate-950 shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Live Polls ({snapshot.polls.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('dugout')}
          className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === 'dugout'
              ? 'bg-emerald-500 text-slate-950 shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Fan Dugout & MVP
        </button>
      </div>

      {activeTab === 'polls' ? (
        <LivePollsTab polls={snapshot.polls} onVote={handlePollVote} />
      ) : (
        <FanDugoutTab
          config={snapshot.config}
          cheers={snapshot.cheers}
          momentum={snapshot.momentum}
          mvpCounts={snapshot.mvpCounts}
          userMvpVote={snapshot.userMvpVote}
          paymentsEnabled={snapshot.monetization.paymentsEnabled}
          skus={snapshot.monetization.skus}
          onCheer={handleCheer}
          onVoteMvp={handleMvpVote}
        />
      )}
    </main>
  );
}
