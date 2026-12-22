import { Radio, Shield } from 'lucide-react';
import type { MatchConfig, MatchState } from '../../shared/types';

interface ScoreboardHeaderProps {
  config: MatchConfig;
  state: MatchState;
  connected: boolean;
  isMod: boolean;
  onToggleModDrawer: () => void;
}

const BALL_STYLES: Record<string, string> = {
  '4': 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  '6': 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50 font-bold',
  W: 'bg-rose-500/25 text-rose-300 border-rose-500/50 font-bold',
  '0': 'bg-slate-800 text-slate-400 border-slate-700',
};

export function ScoreboardHeader({
  config,
  state,
  connected,
  isMod,
  onToggleModDrawer,
}: ScoreboardHeaderProps) {
  const batting = state.battingTeam === 'A' ? config.teamA : config.teamB;
  const bowling = state.battingTeam === 'A' ? config.teamB : config.teamA;

  return (
    <header className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-4 shadow-xl">
      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-2 truncate">
          <span className="rounded-md bg-slate-800 px-2 py-0.5 font-semibold text-emerald-400">
            CreasePulse
          </span>
          <span className="truncate">{config.series} • {config.format}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              state.status === 'LIVE'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Radio className={`h-3 w-3 ${connected ? 'animate-pulse text-emerald-400' : 'text-slate-500'}`} />
            {state.status.replace('_', ' ')}
          </span>

          {isMod && (
            <button
              type="button"
              onClick={onToggleModDrawer}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition cursor-pointer"
            >
              <Shield className="h-3 w-3" />
              Mod Live
            </button>
          )}
        </div>
      </div>

      {/* Main Score Row */}
      <div className="mt-3 flex items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-white">{batting.code}</span>
            <span className="text-xs text-slate-400">vs {bowling.code} • Inn {state.innings}</span>
          </div>
          <div className="mt-0.5 flex items-baseline gap-2.5">
            <span className="text-3xl font-extrabold tracking-tight text-white tabular-nums">
              {state.runs}/{state.wickets}
            </span>
            <span className="text-sm font-medium text-slate-300 tabular-nums">
              ({state.overs} ov)
            </span>
          </div>
        </div>

        <div className="text-right text-xs">
          <div className="text-slate-400">
            CRR <span className="font-semibold text-slate-200 tabular-nums">{state.runRate}</span>
          </div>
          {state.target && state.innings === 2 && (
            <div className="mt-0.5 text-emerald-400 font-medium tabular-nums">
              Target {state.target} • RRR {state.requiredRunRate ?? '—'}
            </div>
          )}
        </div>
      </div>

      {/* Batters & Bowler */}
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-950/60 px-3 py-2 text-xs border border-slate-800/80">
        <div className="truncate text-slate-300">
          <span className="text-emerald-400 font-semibold">BAT:</span> {state.striker} • {state.nonStriker}
        </div>
        <div className="truncate text-slate-300 sm:text-right">
          <span className="text-sky-400 font-semibold">BOWL:</span> {state.bowler}
        </div>
      </div>

      {/* Recent Balls */}
      {state.recentBalls.length > 0 && (
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">Recent:</span>
          {state.recentBalls.slice(-12).map((ball, idx) => (
            <span
              key={`${idx}-${ball}`}
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1.5 text-xs tabular-nums ${
                BALL_STYLES[ball] ?? 'bg-slate-800/80 text-slate-200 border-slate-700'
              }`}
            >
              {ball}
            </span>
          ))}
        </div>
      )}

      {/* Live Headline Ticker */}
      <p className="mt-2.5 text-xs font-medium text-amber-300/90 truncate">
        {state.headline}
      </p>
    </header>
  );
}
