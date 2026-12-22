import { Trophy } from 'lucide-react';
import {
  computePlayerRating,
  formatCompactCount,
  getTeamFlag,
  type PlayerRating,
} from '../../shared/formats';
import type {
  BatterScore,
  BowlerScore,
  GoldSku,
  MatchConfig,
  MatchFormat,
  MatchState,
} from '../../shared/types';
import { CricketBallIcon, CricketBatIcon } from './CricketIcons';
import { RatingBadge } from './RatingBadge';

interface FanDugoutTabProps {
  config: MatchConfig;
  state: MatchState;
  mvpCounts: Record<string, number>;
  userMvpVote?: string;
  paymentsEnabled: boolean;
  skus: GoldSku[];
  onVoteMvp: (playerName: string) => Promise<void>;
}

function namesMatch(a: string, b: string): boolean {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (!na || !nb) return false;
  return na === nb || na.endsWith(` ${nb}`) || nb.endsWith(` ${na}`);
}

function getPlayerPerformance(
  playerName: string,
  state: MatchState,
  format: MatchFormat
): { bat?: string; bowl?: string; rating: PlayerRating | null; sortScore: number } {
  let batter: BatterScore | undefined;
  let bowler: BowlerScore | undefined;

  for (const card of state.scorecards ?? []) {
    if (!batter) {
      batter = card.batters.find((b) => namesMatch(b.name, playerName));
    }
    if (!bowler) {
      bowler = card.bowlers.find((bw) => namesMatch(bw.name, playerName));
    }
  }

  if (!batter && state.strikerStats && namesMatch(state.strikerStats.name, playerName)) {
    batter = { ...state.strikerStats, onStrike: true };
  }
  if (!batter && state.nonStrikerStats && namesMatch(state.nonStrikerStats.name, playerName)) {
    batter = state.nonStrikerStats;
  }
  if (!bowler && state.bowlerStats && namesMatch(state.bowlerStats.name, playerName)) {
    bowler = state.bowlerStats;
  }

  const bat =
    batter && (batter.runs > 0 || batter.balls > 0 || batter.dismissal)
      ? `${batter.runs}${batter.onStrike || !batter.dismissal ? '*' : ''}(${batter.balls})`
      : undefined;

  const hasBowled = Boolean(
    bowler &&
      (bowler.wickets > 0 ||
        bowler.runs > 0 ||
        (bowler.overs && bowler.overs !== '0' && bowler.overs !== '0.0'))
  );

  const bowl = hasBowled && bowler
    ? `${bowler.wickets}/${bowler.runs} (${bowler.overs})`
    : undefined;

  const rating = computePlayerRating(batter, bowler, format);

  return {
    bat,
    bowl,
    rating,
    sortScore: rating?.score ?? 0,
  };
}

export function FanDugoutTab({
  config,
  state,
  mvpCounts,
  userMvpVote,
  paymentsEnabled,
  skus,
  onVoteMvp,
}: FanDugoutTabProps) {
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
                    {[...players]
                      .map((player) => ({
                        player,
                        perf: getPlayerPerformance(player, state, config.format),
                        votes: mvpCounts[player] ?? 0,
                      }))
                      .sort((a, b) => b.perf.sortScore - a.perf.sortScore || b.votes - a.votes)
                      .map(({ player, perf, votes }) => {
                        const pct = totalMvpVotes > 0 ? Math.round((votes / totalMvpVotes) * 100) : 0;
                        const selected = userMvpVote === player;
                        return (
                        <button
                          key={player}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => void onVoteMvp(player)}
                          className={`relative flex min-h-[42px] items-center justify-between overflow-hidden rounded-lg border px-2.5 py-1.5 text-left text-xs transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer ${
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
                          <div className="relative min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{player}</span>
                              {perf.rating && <RatingBadge rating={perf.rating} />}
                            </div>
                            {(perf.bat || perf.bowl) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-normal text-[#8BA2AD] tabular-nums">
                                {perf.bat && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <CricketBatIcon className="h-2.5 w-2.5 text-[#FF875C]" />
                                    {perf.bat}
                                  </span>
                                )}
                                {perf.bowl && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <CricketBallIcon className="h-2.5 w-2.5 text-[#9BB4FF]" />
                                    {perf.bowl}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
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
