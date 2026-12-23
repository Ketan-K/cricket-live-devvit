import { Trophy } from 'lucide-react';
import { getStandoutPlayers, getTeamFlag } from '../../shared/formats';
import type { MatchConfig, MatchState } from '../../shared/types';
import { CricketBallIcon, CricketBatIcon } from './CricketIcons';
import { RatingBadge } from './RatingBadge';

interface StandoutPlayersCardProps {
  config: MatchConfig;
  state: MatchState;
  compact?: boolean;
}

export function StandoutPlayersCard({
  config,
  state,
  compact = false,
}: StandoutPlayersCardProps) {
  const standouts = getStandoutPlayers(state, config, compact ? 2 : 3);
  if (standouts.length === 0) return null;

  return (
    <section
      className="rounded-xl border border-white/10 bg-[#131F23] p-3 space-y-2"
      aria-label="Standout Performers"
    >
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8BA2AD]">
          <Trophy className="h-3.5 w-3.5 text-amber-400" />
          Standout Performers
        </h3>
        <span className="text-[10px] font-semibold text-[#8BA2AD]">Match Leaders</span>
      </div>

      <div className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'}`}>
        {standouts.map((p, idx) => {
          const isTop = idx === 0;
          return (
            <div
              key={p.name}
              className={`rounded-lg border px-2.5 py-2 text-xs ${
                isTop
                  ? 'border-amber-400/35 bg-amber-500/5'
                  : 'border-white/10 bg-[#0B1416]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-[#F2F4F5]">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#1A282D] border border-white/10 text-xs"
                  >
                    {getTeamFlag(p.teamCode)}
                  </span>
                  <span className="truncate">{p.name}</span>
                </span>
                {isTop ? (
                  <span className="shrink-0 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-amber-300">
                    POTM
                  </span>
                ) : (
                  <RatingBadge rating={p.rating} />
                )}
              </div>

              {(p.bat || p.bowl) && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#8BA2AD] tabular-nums">
                  {p.bat && (
                    <span className="inline-flex items-center gap-1 text-[#D7DADC]">
                      <CricketBatIcon className="h-3 w-3 text-[#FF875C]" />
                      {p.bat}
                    </span>
                  )}
                  {p.bowl && (
                    <span className="inline-flex items-center gap-1 text-[#D7DADC]">
                      <CricketBallIcon className="h-3 w-3 text-[#9BB4FF]" />
                      {p.bowl}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
