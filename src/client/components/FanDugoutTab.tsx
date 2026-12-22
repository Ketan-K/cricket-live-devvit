import { Trophy } from 'lucide-react';
import { formatCompactCount, getTeamFlag } from '../../shared/formats';
import type { GoldSku, MatchConfig, OverSummary } from '../../shared/types';

interface FanDugoutTabProps {
  config: MatchConfig;
  momentum: OverSummary[];
  mvpCounts: Record<string, number>;
  userMvpVote?: string;
  paymentsEnabled: boolean;
  skus: GoldSku[];
  onVoteMvp: (playerName: string) => Promise<void>;
}

export function FanDugoutTab({
  config,
  mvpCounts,
  userMvpVote,
  paymentsEnabled,
  skus,
  onVoteMvp,
}: Omit<FanDugoutTabProps, 'momentum'>) {
  const teamGroups = [
    { team: config.teamA, players: config.squadA },
    { team: config.teamB, players: config.squadB },
  ];

  return (
    <div className="space-y-2.5">
      {/* Live MVP Voting */}
      <section className="rounded-xl border border-white/10 bg-[#131F23] p-3 space-y-2.5">
        {(() => {
          const totalMvpVotes = Object.values(mvpCounts).reduce((sum, n) => sum + n, 0);
          return (
            <>
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8BA2AD]">
                  <Trophy className="h-3.5 w-3.5 text-[#FF4500]" />
                  MVP Vote
                </h3>
                {totalMvpVotes > 0 && (
                  <span className="text-[11px] text-[#8BA2AD] tabular-nums">
                    {formatCompactCount(totalMvpVotes)} votes
                  </span>
                )}
              </div>

              {teamGroups.map(({ team, players }) => (
                <div key={team.code} className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#D7DADC]">
                    <span aria-hidden="true">{getTeamFlag(team.code)}</span>
                    <span>{team.name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {players.map((player) => {
                      const votes = mvpCounts[player] ?? 0;
                      const pct = totalMvpVotes > 0 ? Math.round((votes / totalMvpVotes) * 100) : 0;
                      const selected = userMvpVote === player;
                      return (
                        <button
                          key={player}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => void onVoteMvp(player)}
                          className={`relative flex min-h-[38px] items-center justify-between overflow-hidden rounded-lg border px-2.5 py-1.5 text-xs transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer ${
                            selected
                              ? 'border-[#FF4500] bg-[#FF4500]/10 text-[#F2F4F5] font-semibold'
                              : 'border-white/10 bg-[#0B1416] text-[#D7DADC] hover:border-white/25'
                          }`}
                        >
                          <div
                            className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                              selected ? 'bg-[#FF4500]/20' : 'bg-white/5'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                          <span className="relative truncate">{player}</span>
                          <span
                            key={votes}
                            className="animate-cp-count relative ml-2 shrink-0 tabular-nums text-[11px] text-[#8BA2AD]"
                          >
                            {formatCompactCount(votes)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          );
        })()}
      </section>

      {/* Supporter Gold Perks (only shown if enabled or kept minimal) */}
      {skus.length > 0 && (
        <section className="rounded-xl border border-white/10 bg-[#131F23] p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#8BA2AD]">
              Reddit Gold Perks
            </h3>
            {!paymentsEnabled && (
              <span className="text-[10px] font-semibold text-[#8BA2AD]">Coming Soon</span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {skus.map((sku) => (
              <div
                key={sku.sku}
                className="rounded-lg border border-white/5 bg-[#0B1416] p-2 text-[11px]"
              >
                <div className="font-semibold text-[#F2F4F5]">{sku.name}</div>
                <div className="mt-0.5 text-[#8BA2AD] leading-snug">{sku.description}</div>
                <div className="mt-1 font-bold text-[#FF875C]">{sku.goldCost} Gold</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
