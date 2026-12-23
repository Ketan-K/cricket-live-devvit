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

function inferBallBadge(event: string | undefined, text: string): string | undefined {
  if (event && event !== 'INFO' && event !== 'TENSION') return event;
  const t = text.toLowerCase();
  if (/\bout\b|\bwicket\b|\bbowled\b|\bcaught\b|\blbw\b|\bstumped\b|\brun out\b/.test(t)) return 'W';
  if (/\bsix\b/.test(t)) return '6';
  if (/\bfour\b|\bboundary\b/.test(t)) return '4';
  if (/\bwide\b/.test(t)) return 'WD';
  if (/\bno[\s-]ball\b/.test(t)) return 'NB';
  if (/\bthree runs?\b/.test(t)) return '3';
  if (/\btwo runs?\b|\bcouple of runs?\b/.test(t)) return '2';
  if (/\bsingle\b|\b1 run\b/.test(t)) return '1';
  if (/\bno run\b|\bdot\b|\bducks under\b|\bleaves\b|\bmisses\b/.test(t)) return '0';
  return undefined;
}

function buildCentralBallMap(state: MatchState): Map<string, string> {
  const map = new Map<string, string>();
  const events = state.recentBallEvents ?? [];
  if (events.length === 0) return map;

  const legalTotals = new Map<number, number>();
  let maxOver = 0;
  for (const ev of events) {
    if (ev.over > maxOver) maxOver = ev.over;
    if (ev.isLegal) legalTotals.set(ev.over, (legalTotals.get(ev.over) ?? 0) + 1);
  }

  const seenLegal = new Map<number, number>();
  for (const ev of events) {
    const totalInSlice = legalTotals.get(ev.over) ?? 0;
    const startOffset =
      ev.over < maxOver && totalInSlice < 6 ? 6 - totalInSlice : 0;
    const prevSeen = seenLegal.get(ev.over) ?? 0;
    const nextSeen = ev.isLegal ? prevSeen + 1 : Math.max(1, prevSeen);
    if (ev.isLegal) seenLegal.set(ev.over, nextSeen);
    const overPrefix = Math.max(0, ev.over - 1);
    map.set(`${overPrefix}.${startOffset + nextSeen}`, ev.label);
  }

  return map;
}

export function LiveTab({ config, state, momentum, polls, onVote }: LiveTabProps) {
  const isCompleted =
    state.status === 'COMPLETED' ||
    (state.innings === 2 && Boolean(state.target && state.target > 0 && state.runs >= state.target));
  const chase =
    !isCompleted && state.innings === 2
      ? computeChaseEquation(state.target, state.runs, state.overs, config.format)
      : null;
  const tension = !isCompleted ? computeMatchTension(state, config.format) : null;
  const commentary = state.commentary ?? [];
  const inningsMomentum = momentum.filter((o) => (o.innings ?? 1) === state.innings);
  const centralBallMap = buildCentralBallMap(state);

  return (
    <div className="space-y-2.5">
      {/* Active Polls (hidden once match is completed) */}
      {!isCompleted && polls.length > 0 && <LivePollsTab polls={polls} onVote={onVote} />}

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
              const completedOverNum = overNum + 1;
              const overSummary = showOverBreak
                ? inningsMomentum.find((o) => o.over === completedOverNum)
                : undefined;

              return (
                <li key={entry.id} className="py-2 text-xs">
                  {showOverBreak && (
                    <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#8BA2AD]">
                      <span className="h-px flex-1 bg-white/10" />
                      <span className="tabular-nums">
                        End of Over {completedOverNum}
                        {overSummary
                          ? ` · ${overSummary.runs} ${overSummary.runs === 1 ? 'run' : 'runs'}${
                              overSummary.wickets > 0
                                ? `, ${overSummary.wickets} ${overSummary.wickets === 1 ? 'wkt' : 'wkts'}`
                                : ''
                            }`
                          : ''}
                      </span>
                      <span className="h-px flex-1 bg-white/10" />
                    </div>
                  )}
                  <div className="flex items-start gap-2.5">
                    <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                      <span className="font-mono text-[11px] font-bold text-[#8BA2AD] tabular-nums">
                        {entry.over}
                      </span>
                      {(() => {
                        const stored = centralBallMap.get(entry.over.trim());
                        const badge = inferBallBadge(
                          entry.event && entry.event !== 'INFO' && entry.event !== 'TENSION'
                            ? entry.event
                            : stored,
                          entry.text
                        );
                        if (!badge) return null;
                        return (
                          <span
                            className={`inline-flex min-w-5 items-center justify-center rounded px-1 py-0.5 text-[10px] font-extrabold leading-none tabular-nums ${
                              badge === '6'
                                ? 'bg-[#FF4500] text-white'
                                : badge === '4'
                                  ? 'bg-[#7193FF] text-[#0B1416]'
                                  : badge === 'W'
                                    ? 'bg-rose-500 text-white'
                                    : badge.includes('WD') || badge.includes('NB')
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                      : 'bg-[#1A282D] text-[#D7DADC] border border-white/10'
                            }`}
                          >
                            {badge}
                          </span>
                        );
                      })()}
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
