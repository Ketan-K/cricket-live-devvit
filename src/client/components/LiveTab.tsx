import { computeChaseEquation, computeMatchTension } from '../../shared/formats';
import type { MatchConfig, MatchState, OverSummary, PollWithCounts } from '../../shared/types';
import { LivePollsTab } from './LivePollsTab';

interface LiveTabProps {
  config: MatchConfig;
  state: MatchState;
  momentum: OverSummary[];
  polls: PollWithCounts[];
  onVote: (pollId: string, optionId: string) => Promise<void>;
}

export function LiveTab({ config, state, momentum, polls, onVote }: LiveTabProps) {
  const chase =
    state.innings === 2
      ? computeChaseEquation(state.target, state.runs, state.overs, config.format)
      : null;
  const tension = computeMatchTension(state, config.format);
  const commentary = state.commentary ?? [];
  const inningsMomentum = momentum.filter((o) => (o.innings ?? 1) === state.innings);

  return (
    <div className="space-y-2.5">
      {/* Active Polls (shown at top when open) */}
      {polls.length > 0 && <LivePollsTab polls={polls} onVote={onVote} />}

      {/* Over-by-Over Momentum */}
      {inningsMomentum.length > 0 && (
        <section className="rounded-xl border border-white/10 bg-[#131F23] p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#8BA2AD]">
              Over Momentum
            </h3>
            <div className="flex items-center gap-2.5 text-[10px] text-[#8BA2AD]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-[#FF4500]" />
                Runs
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-rose-500" />
                Wicket
              </span>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2 pb-1">
            {(() => {
              const slice = inningsMomentum.slice(-12);
              const maxRuns = Math.max(10, ...slice.map((o) => o.runs));
              return slice.map((ov) => {
                const heightPx = Math.max(6, Math.round((ov.runs / maxRuns) * 44));
                return (
                  <div key={ov.over} className="flex flex-col items-center gap-0.5 min-w-6">
                    {ov.wickets > 0 && (
                      <span className="text-[9px] font-extrabold text-rose-400 leading-none">
                        {ov.wickets > 1 ? `${ov.wickets}W` : 'W'}
                      </span>
                    )}
                    <span className="text-[10px] font-semibold text-[#F2F4F5] tabular-nums">
                      {ov.runs}
                    </span>
                    <div
                      className={`w-4 rounded-t transition-all duration-300 ${
                        ov.wickets > 0 ? 'bg-rose-500' : 'bg-[#FF4500]'
                      }`}
                      style={{ height: `${heightPx}px` }}
                      title={`Over ${ov.over}: ${ov.runs} runs, ${ov.wickets} wkts`}
                    />
                    <span className="text-[10px] text-[#8BA2AD] tabular-nums">Ov {ov.over}</span>
                  </div>
                );
              });
            })()}
          </div>
        </section>
      )}

      {/* Ball-by-Ball Commentary */}
      <section className="rounded-xl border border-white/10 bg-[#131F23] p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8BA2AD]">
            Commentary
          </h3>
          {tension && (
            <span
              className={`text-[11px] font-semibold ${
                tension.level === 'CRITICAL' ? 'text-[#FF875C]' : 'text-[#9BB4FF]'
              }`}
            >
              {tension.label}
            </span>
          )}
        </div>

        {chase && (
          <div className="mt-2 rounded-lg bg-[#0B1416] px-2.5 py-1.5 text-xs font-semibold text-[#F2F4F5] tabular-nums border border-white/5">
            {chase.equationText} · RRR {chase.requiredRunRate} vs CRR {state.runRate}
          </div>
        )}

        {commentary.length > 0 ? (
          <ul className="mt-2 divide-y divide-white/5">
            {commentary.slice(0, 12).map((entry, idx, arr) => {
              const overNum = Number.parseInt(entry.over.split('.')[0] ?? '', 10);
              const prevOverNum =
                idx > 0
                  ? Number.parseInt(arr[idx - 1]?.over.split('.')[0] ?? '', 10)
                  : overNum;
              const showOverBreak = idx > 0 && Number.isFinite(overNum) && overNum !== prevOverNum;

              return (
                <li key={entry.id} className="py-2 text-xs">
                  {showOverBreak && (
                    <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#8BA2AD]">
                      <span className="h-px flex-1 bg-white/10" />
                      <span>End of Over {overNum + 1}</span>
                      <span className="h-px flex-1 bg-white/10" />
                    </div>
                  )}
                  <div className="flex items-start gap-2.5">
                    <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                      <span className="font-mono text-[11px] font-bold text-[#8BA2AD] tabular-nums">
                        {entry.over}
                      </span>
                      {entry.event && entry.event !== 'INFO' && (
                        <span
                          className={`rounded px-1 py-0.5 text-[10px] font-extrabold leading-none ${
                            entry.event === '6'
                              ? 'bg-[#FF4500] text-white'
                              : entry.event === '4'
                                ? 'bg-[#7193FF] text-[#0B1416]'
                                : 'bg-rose-500 text-white'
                          }`}
                        >
                          {entry.event}
                        </span>
                      )}
                    </div>
                    <p className="text-[#D7DADC] leading-relaxed">{entry.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-2 text-xs text-[#8BA2AD]">
            {state.headline || 'Ball-by-ball commentary appears here once play starts.'}
          </div>
        )}
      </section>
    </div>
  );
}
