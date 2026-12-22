import { Flame, Trophy, Sparkles } from 'lucide-react';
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
    <div className="space-y-4">
      {/* 1-Tap Cheer Battle */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
            <Flame className="h-4 w-4 text-orange-400" />
            Fan Dugout Cheer Battle
          </h3>
          <span className="text-[11px] text-slate-400 tabular-nums">{totalCheers} cheers</span>
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-indigo-500/40">
          <div
            className="h-full bg-sky-500 transition-all duration-300"
            style={{ width: `${teamAPct}%` }}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void onCheer('A')}
            className="rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2.5 text-center text-xs font-bold text-sky-200 hover:bg-sky-500/25 active:scale-[0.98] transition cursor-pointer"
          >
            Cheer {config.teamA.code} ({cheers.teamA})
          </button>
          <button
            type="button"
            onClick={() => void onCheer('B')}
            className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-2.5 text-center text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 active:scale-[0.98] transition cursor-pointer"
          >
            Cheer {config.teamB.code} ({cheers.teamB})
          </button>
        </div>
      </section>

      {/* Over-by-Over Momentum */}
      {momentum.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <h3 className="text-sm font-semibold text-white">Over-by-Over Momentum</h3>
          <div className="mt-3 flex items-end gap-1.5 h-20 overflow-x-auto pb-1">
            {momentum.map((ov) => {
              const heightPct = Math.min(100, Math.max(15, ov.runs * 5));
              return (
                <div key={ov.over} className="flex flex-col items-center gap-1 min-w-6">
                  <span className="text-[10px] text-slate-400 tabular-nums">{ov.runs}</span>
                  <div
                    className={`w-4 rounded-t ${
                      ov.wickets > 0 ? 'bg-rose-500/80' : 'bg-emerald-500/75'
                    }`}
                    style={{ height: `${heightPct}%` }}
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
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
          <Trophy className="h-4 w-4 text-amber-400" />
          Live Fan MVP Vote
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {candidates.map((player) => {
            const votes = mvpCounts[player] ?? 0;
            const selected = userMvpVote === player;
            return (
              <button
                key={player}
                type="button"
                onClick={() => void onVoteMvp(player)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition cursor-pointer ${
                  selected
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-200 font-semibold'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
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
      <section className="rounded-2xl border border-amber-500/20 bg-amber-950/10 p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-amber-200">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Supporter Gold Perks
          </h3>
          {!paymentsEnabled && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              Coming Soon
            </span>
          )}
        </div>
        <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {skus.map((sku) => (
            <div
              key={sku.sku}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
            >
              <div className="font-semibold text-slate-200">{sku.name}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">{sku.description}</div>
              <div className="mt-2 font-bold text-amber-300">{sku.goldCost} Gold</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
