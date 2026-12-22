import { CheckCircle2, Lock, BarChart3 } from 'lucide-react';
import type { PollWithCounts } from '../../shared/types';

interface LivePollsTabProps {
  polls: PollWithCounts[];
  compact?: boolean;
  onVote: (pollId: string, optionId: string) => Promise<void>;
}

export function LivePollsTab({ polls, compact = false, onVote }: LivePollsTabProps) {
  if (polls.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 text-center">
        <BarChart3 className="mx-auto h-6 w-6 text-emerald-400/70" />
        <p className="mt-2 text-xs font-semibold text-slate-200">No live polls yet</p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Prediction polls will appear here automatically as the match unfolds!
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {polls.map((poll) => {
        const totalVotes = Object.values(poll.counts).reduce((sum, n) => sum + n, 0);
        const isClosed = poll.status === 'CLOSED';

        return (
          <div
            key={poll.pollId}
            className={`rounded-2xl border border-slate-800/90 bg-slate-900/85 ${
              compact ? 'p-2.5' : 'p-3.5'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-white leading-snug">
                {poll.question}
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                  isClosed
                    ? 'bg-slate-800 text-slate-400'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {isClosed && <Lock className="h-2.5 w-2.5" />}
                {isClosed ? 'CLOSED' : 'LIVE'}
              </span>
            </div>

            <div className={compact ? 'mt-1.5 space-y-1' : 'mt-2.5 space-y-1.5'}>
              {poll.options.slice(0, compact ? 3 : 4).map((opt) => {
                const count = poll.counts[opt.id] ?? 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const isSelected = poll.userVote === opt.id;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isClosed}
                    onClick={() => void onVote(poll.pollId, opt.id)}
                    className={`relative w-full overflow-hidden rounded-xl border px-3 ${
                      compact ? 'py-1.5' : 'py-2'
                    } text-left text-xs transition active:scale-[0.99] ${
                      isSelected
                        ? 'border-emerald-400/80 bg-emerald-500/10 text-white'
                        : 'border-slate-800 bg-slate-950/65 text-slate-200 hover:border-slate-700'
                    } ${isClosed ? 'cursor-default opacity-85' : 'cursor-pointer'}`}
                  >
                    <div
                      className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                        isSelected ? 'bg-emerald-500/25' : 'bg-slate-700/25'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold">
                        {isSelected && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        )}
                        {opt.label}
                      </span>
                      <span className="font-bold tabular-nums text-slate-300">
                        {pct}% <span className="text-[10px] text-slate-400">({count})</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {!compact && (
              <div className="mt-2 text-[10px] font-medium text-slate-500 tabular-nums">
                {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'} • 1-tap to vote or switch
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
