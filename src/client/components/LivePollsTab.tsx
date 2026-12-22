import { CheckCircle2, Lock, BarChart3 } from 'lucide-react';
import { formatCompactCount } from '../../shared/formats';
import type { PollWithCounts } from '../../shared/types';

interface LivePollsTabProps {
  polls: PollWithCounts[];
  compact?: boolean;
  onVote: (pollId: string, optionId: string) => Promise<void>;
}

export function LivePollsTab({ polls, compact = false, onVote }: LivePollsTabProps) {
  if (polls.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#131F23] p-5 text-center">
        <BarChart3 className="mx-auto h-5 w-5 text-[#8BA2AD]" />
        <p className="mt-2 text-xs font-semibold text-[#F2F4F5]">No live polls yet</p>
        <p className="mt-0.5 text-[11px] text-[#8BA2AD]">
          Prediction polls appear here as the match unfolds.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {polls.map((poll) => {
        const totalVotes = Object.values(poll.counts).reduce((sum, n) => sum + n, 0);
        const isClosed = poll.status === 'CLOSED';

        return (
          <div
            key={poll.pollId}
            className={`rounded-xl border border-white/10 bg-[#131F23] ${
              compact ? 'p-2.5' : 'p-3'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-semibold text-[#F2F4F5] leading-snug">
                {poll.question}
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                  isClosed
                    ? 'bg-[#1A282D] text-[#8BA2AD]'
                    : 'bg-[#FF4500]/15 text-[#FF875C] border border-[#FF4500]/30'
                }`}
              >
                {isClosed && <Lock className="h-2.5 w-2.5" />}
                {isClosed ? 'CLOSED' : 'LIVE'}
              </span>
            </div>

            <div className={compact ? 'mt-2 space-y-1' : 'mt-2.5 space-y-1.5'}>
              {poll.options.slice(0, compact ? 3 : 4).map((opt) => {
                const count = poll.counts[opt.id] ?? 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const isSelected = poll.userVote === opt.id;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isClosed}
                    aria-pressed={isSelected}
                    onClick={() => void onVote(poll.pollId, opt.id)}
                    className={`relative w-full min-h-[38px] overflow-hidden rounded-lg border px-3 ${
                      compact ? 'py-1.5' : 'py-2'
                    } text-left text-xs transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] ${
                      isSelected
                        ? 'border-[#FF4500] bg-[#FF4500]/10 text-[#F2F4F5]'
                        : 'border-white/10 bg-[#0B1416] text-[#D7DADC] hover:border-white/25'
                    } ${isClosed ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
                  >
                    <div
                      className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                        isSelected ? 'bg-[#FF4500]/20' : 'bg-white/5'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-medium">
                        {isSelected && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#FF4500] shrink-0" />
                        )}
                        {opt.label}
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <span
                          key={count}
                          className="animate-cp-count text-[11px] font-medium text-[#8BA2AD]"
                        >
                          {formatCompactCount(count)}
                        </span>
                        <span className="min-w-[34px] text-right font-bold text-[#F2F4F5]">
                          {pct}%
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {!compact && (
              <div className="mt-2 text-[11px] text-[#8BA2AD] tabular-nums">
                {formatCompactCount(totalVotes)} {totalVotes === 1 ? 'vote' : 'votes'}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
