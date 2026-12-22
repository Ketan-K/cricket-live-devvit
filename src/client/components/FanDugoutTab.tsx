import { Flame, Trophy, Sparkles } from 'lucide-react';
import { getTeamFlag } from '../../shared/formats';
import type { CheerStats, GoldSku, MatchConfig, OverSummary } from '../../shared/types';

interface FanDugoutTabProps {
  config: MatchConfig;
  cheers: CheerStats;
  momentum: OverSummary[];
  mvpCounts: Record<string, number>;
  userMvpVote?: string;
  paymentsEnabled: boolean;
  skus: GoldSku[];
  onCheer: (side: 'A' | 'B') => Promise<void>;
  onVoteMvp: (playerName: string) => Promise<void>;
}

export function FanDugoutTab({
  config,
  cheers,
  momentum,
  mvpCounts,
  userMvpVote,
  paymentsEnabled,
  skus,
  onCheer,
  onVoteMvp,
}: FanDugoutTabProps) {
  const totalCheers = cheers.teamA + cheers.teamB;
  const teamAPct = totalCheers > 0 ? Math.round((cheers.teamA / totalCheers) * 100) : 50;
  const candidates = [...config.squadA, ...config.squadB];

  return (
    <div className="space-y-3">
      {/* 1-Tap Cheer Battle */}
      <section className="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-3.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
            <Flame className="h-4 w-4 text-orange-400" />
            Fan Dugout Cheer Battle
          </h3>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {totalCheers} cheers
          </span>
        </div>

        <div
          className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: config.teamB.color }}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${teamAPct}%`,
              backgroundColor: config.teamA.color,
            }}
          />
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void onCheer('A')}
            className="rounded-xl border px-3 py-2 text-center text-xs font-extrabold text-white hover:brightness-110 active:scale-[0.97] transition cursor-pointer tabular-nums"
            style={{
              borderColor: `${config.teamA.color}88`,
              backgroundColor: `${config.teamA.color}26`,
            }}
          >
            {getTeamFlag(config.teamA.code)} Cheer {config.teamA.code} ({cheers.teamA})
          </button>
          <button
            type="button"
            onClick={() => void onCheer('B')}
            className="rounded-xl border px-3 py-2 text-center text-xs font-extrabold text-white hover:brightness-110 active:scale-[0.97] transition cursor-pointer tabular-nums"
            style={{
              borderColor: `${config.teamB.color}88`,
              backgroundColor: `${config.teamB.color}26`,
            }}
          >
            {getTeamFlag(config.teamB.code)} Cheer {config.teamB.code} ({cheers.teamB})
          </button>
        </div>
      </section>

      {/* Over-by-Over Momentum (flex-wrap, no horizontal scroll trap) */}
      {momentum.length > 0 && (
        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-3.5">
          <h3 className="text-xs sm:text-sm font-bold text-white">Over-by-Over Momentum</h3>
          <div className="mt-2.5 flex flex-wrap items-end gap-1.5 pb-1">
            {momentum.slice(-12).map((ov) => {
              const heightPx = Math.min(48, Math.max(10, ov.runs * 3));
              return (
                <div key={ov.over} className="flex flex-col items-center gap-0.5 min-w-5">
                  <span className="text-[10px] text-slate-400 tabular-nums">{ov.runs}</span>
                  <div
                    className={`w-3.5 rounded-t ${
                      ov.wickets > 0 ? 'bg-rose-500/85' : 'bg-emerald-500/80'
                    }`}
                    style={{ height: `${heightPx}px` }}
                    title={`Over ${ov.over}: ${ov.runs} runs, ${ov.wickets} wkts`}
                  />
                  <span className="text-[10px] text-slate-500 tabular-nums">{ov.over}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Live MVP Voting */}
      <section className="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-3.5">
        <h3 className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
          <Trophy className="h-4 w-4 text-amber-400" />
          Live Fan MVP Vote
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {candidates.map((player) => {
            const votes = mvpCounts[player] ?? 0;
            const selected = userMvpVote === player;
            return (
              <button
                key={player}
                type="button"
                onClick={() => void onVoteMvp(player)}
                className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs transition active:scale-[0.98] cursor-pointer ${
                  selected
                    ? 'border-amber-400/80 bg-amber-500/15 text-amber-200 font-bold'
                    : 'border-slate-800 bg-slate-950/65 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span className="truncate">{player}</span>
                <span className="ml-2 shrink-0 tabular-nums text-slate-400">{votes}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Feature-Flagged Gold Perks */}
      <section className="rounded-2xl border border-amber-500/20 bg-amber-950/10 p-3.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            Supporter Gold Perks
          </h3>
          {!paymentsEnabled && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              Coming Soon
            </span>
          )}
        </div>
        <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {skus.map((sku) => (
            <div
              key={sku.sku}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-[11px]"
            >
              <div className="font-bold text-slate-200">{sku.name}</div>
              <div className="mt-0.5 text-slate-400 leading-snug">{sku.description}</div>
              <div className="mt-1.5 font-extrabold text-amber-300">{sku.goldCost} Gold</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
