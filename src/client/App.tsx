import { useEffect, useState } from 'react';
import { connectRealtime, disconnectRealtime } from '@devvit/web/client';
import type { JsonValue } from '@devvit/web/shared';
import { toRealtimeChannel } from '../shared/formats';
import type { MatchSnapshot, MatchState, OverSummary, RealtimeEvent } from '../shared/types';
import { ScoreboardHeader } from './components/ScoreboardHeader';
import { LivePollsTab } from './components/LivePollsTab';
import { FanDugoutTab } from './components/FanDugoutTab';
import { ModControlDrawer } from './components/ModControlDrawer';

export default function App() {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<'polls' | 'dugout'>('polls');
  const [showModDrawer, setShowModDrawer] = useState(false);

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
    }
  }

  async function handleCheer(side: 'A' | 'B') {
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
        prev ? { ...prev, polls: [data.poll, ...prev.polls] } : prev
      );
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
      <div className="p-6 text-center text-sm text-slate-400 animate-pulse">
        Loading CreasePulse Match Center...
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-3 p-3">
      <ScoreboardHeader
        config={snapshot.config}
        state={snapshot.state}
        connected={connected}
        isMod={snapshot.viewer.isMod}
        onToggleModDrawer={() => setShowModDrawer((v) => !v)}
      />

      {showModDrawer && snapshot.viewer.isMod && (
        <ModControlDrawer
          state={snapshot.state}
          onClose={() => setShowModDrawer(false)}
          onPushScore={handlePushScore}
          onCreatePoll={handleCreatePoll}
        />
      )}

      {/* Navigation Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-900 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('polls')}
          className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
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
          className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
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
