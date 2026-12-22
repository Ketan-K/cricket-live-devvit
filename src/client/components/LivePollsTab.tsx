import { CheckCircle2, Lock, BarChart3 } from 'lucide-react';
import type { PollWithCounts } from '../../shared/types';

interface LivePollsTabProps {
  polls: PollWithCounts[];
  onVote: (pollId: string, optionId: string) => Promise<void>;
}

export function LivePollsTab({ polls, onVote }: LivePollsTabProps) {
  if (polls.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-center">
        <BarChart3 className="mx-auto h-7 w-7 text-slate-500" />
        <p className="mt-2 text-sm font-medium text-slate-300">No live polls yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Mods will drop 1-tap prediction polls during key overs!
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {polls.map((poll) => {
        const totalVotes = Object.values(poll.counts).reduce((sum, n) => sum + n, 0);
        const isClosed = poll.status === 'CLOSED';

        return (
          <div
            key={poll.pollId}
            className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">{poll.question}</h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                  isClosed
                    ? 'bg-slate-800 text-slate-400'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {isClosed && <Lock className="h-2.5 w-2.5" />}
                {isClosed ? 'CLOSED' : 'LIVE POLL'}
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {poll.options.map((opt) => {
                const count = poll.counts[opt.id] ?? 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const isSelected = poll.userVote === opt.id;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isClosed}
                    onClick={() => void onVote(poll.pollId, opt.id)}
                    className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'border-emerald-500/70 bg-emerald-500/10 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-200 hover:border-slate-700'
                    } ${isClosed ? 'cursor-default opacity-85' : 'cursor-pointer'}`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-emerald-500/15 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-medium">
                        {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                        {opt.label}
                      </span>
                      <span className="font-semibold tabular-nums text-slate-300">
                        {pct}% ({count})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
              {totalVotes} total {totalVotes === 1 ? 'vote' : 'votes'}
            </div>
          </div>
        );
      })}
    </div>
  );
}
