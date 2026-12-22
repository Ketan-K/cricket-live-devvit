import { useEffect, useState } from 'react';
import { connectRealtime, disconnectRealtime } from '@devvit/web/client';
import type { JsonValue } from '@devvit/web/shared';
import { Flame } from 'lucide-react';
import { toRealtimeChannel } from '../shared/formats';
import type { MatchSnapshot, MatchState, OverSummary, RealtimeEvent } from '../shared/types';
import { ScoreboardHeader } from './components/ScoreboardHeader';
import { LivePollsTab } from './components/LivePollsTab';
import { FanDugoutTab } from './components/FanDugoutTab';
import { ModControlDrawer } from './components/ModControlDrawer';

export default function App() {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<'polls' | 'dugout'>('polls');
  const [showModDrawer, setShowModDrawer] = useState(false);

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
              case 'SCORE_UPDATE':
                return {
                  ...prev,
                  state: event.state,
                  momentum: event.momentum ?? prev.momentum,
                };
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
    }
  }

  async function handleCheer(side: 'A' | 'B') {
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

  return (
    <main className="mx-auto max-w-2xl space-y-2.5 p-2.5 sm:p-3">
      <ScoreboardHeader
        config={snapshot.config}
        state={snapshot.state}
        connected={connected}
        isMod={snapshot.viewer.isMod}
        onToggleModDrawer={() => setShowModDrawer((v) => !v)}
      />

      {toast && (
        <div className="animate-cp-pop rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-center text-xs font-semibold text-emerald-300">
          {toast}
        </div>
      )}

      {showModDrawer && snapshot.viewer.isMod && (
        <ModControlDrawer
          state={snapshot.state}
          onClose={() => setShowModDrawer(false)}
          onPushScore={handlePushScore}
          onCreatePoll={handleCreatePoll}
        />
      )}

      {/* Above-the-fold 1-Tap Cheer Bar */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleCheer('A')}
          className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 active:scale-[0.97] transition cursor-pointer tabular-nums"
          style={{
            borderColor: `${snapshot.config.teamA.color}70`,
            backgroundColor: `${snapshot.config.teamA.color}22`,
          }}
        >
          <Flame className="h-3.5 w-3.5 text-orange-400" />
          {snapshot.config.teamA.code} ({snapshot.cheers.teamA})
        </button>
        <button
          type="button"
          onClick={() => void handleCheer('B')}
          className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 active:scale-[0.97] transition cursor-pointer tabular-nums"
          style={{
            borderColor: `${snapshot.config.teamB.color}70`,
            backgroundColor: `${snapshot.config.teamB.color}22`,
          }}
        >
          <Flame className="h-3.5 w-3.5 text-orange-400" />
          {snapshot.config.teamB.code} ({snapshot.cheers.teamB})
        </button>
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
