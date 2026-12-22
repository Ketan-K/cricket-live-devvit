import { Radio, Shield } from 'lucide-react';
import { getMatchPhaseLabel, getTeamFlag } from '../../shared/formats';
import type { MatchConfig, MatchState } from '../../shared/types';
import { CricketBallIcon, CricketBatIcon, CricketStumpsIcon } from './CricketIcons';

interface ScoreboardHeaderProps {
  config: MatchConfig;
  state: MatchState;
  connected: boolean;
  isMod: boolean;
  compact?: boolean;
  onToggleModDrawer: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

const BALL_STYLES: Record<string, string> = {
  '4': 'bg-sky-500/20 text-sky-300 border-sky-400/50 font-bold',
  '6': 'bg-emerald-500/25 text-emerald-300 border-emerald-400/60 font-extrabold',
  W: 'bg-rose-500/25 text-rose-300 border-rose-400/60 font-extrabold',
  '0': 'bg-slate-800/90 text-slate-400 border-slate-700',
  '•': 'bg-slate-800/90 text-slate-400 border-slate-700',
};

const EVENT_CALLOUT: Record<string, { label: string; className: string }> = {
  '6': { label: 'SIX!', className: 'bg-emerald-500 text-slate-950' },
  '4': { label: 'FOUR!', className: 'bg-sky-400 text-slate-950' },
  W: { label: 'WICKET!', className: 'bg-rose-500 text-white' },
};

export function ScoreboardHeader({
  config,
  state,
  connected,
  isMod,
  compact = false,
  onToggleModDrawer,
}: ScoreboardHeaderProps) {
  const batting = state.battingTeam === 'A' ? config.teamA : config.teamB;
  const bowling = state.battingTeam === 'A' ? config.teamB : config.teamA;
  const battingFlag = getTeamFlag(batting.code || batting.name);
  const bowlingFlag = getTeamFlag(bowling.code || bowling.name);
  const lastBall = state.recentBalls[state.recentBalls.length - 1];
  const callout = lastBall ? EVENT_CALLOUT[lastBall] : undefined;
  const phaseLabel = state.powerplay || getMatchPhaseLabel(state.overs, config.format);

  return (
    <header
      className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-3 shadow-xl"
      style={{
        boxShadow: `inset 0 2px 0 0 ${batting.color}, 0 10px 30px -12px ${batting.color}40`,
      }}
    >
      {/* Stadium Lights Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-10 h-32 w-32 rounded-full blur-2xl opacity-25"
        style={{ backgroundColor: batting.color }}
      />

      {/* Top Meta Bar */}
      <div className="relative flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-bold border border-emerald-500/30 shrink-0">
            <span aria-hidden="true">🏏</span>
            <span className="cp-shimmer-text font-extrabold">CreasePulse</span>
          </span>
          <span className="truncate text-slate-400">
            {config.series} • {config.format}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {phaseLabel && (
            <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 border border-sky-500/30">
              ⚡ {phaseLabel}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${
              state.status === 'LIVE'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            <Radio
              className={`h-2.5 w-2.5 ${
                connected ? 'animate-pulse text-emerald-400' : 'text-slate-500'
              }`}
            />
            {state.status.replace('_', ' ')}
          </span>

          {isMod && (
            <button
              type="button"
              onClick={onToggleModDrawer}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition cursor-pointer"
            >
              <Shield className="h-3 w-3" />
              Mod Live
            </button>
          )}
        </div>
      </div>

      {/* Main Score & Callout */}
      <div className="mt-2 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-base leading-none" aria-hidden="true">
              {battingFlag}
            </span>
            <span className="text-base font-extrabold tracking-tight text-white">
              {batting.code}
            </span>
            <span className="text-[11px] text-slate-400">
              vs {bowlingFlag} {bowling.code} • Inn {state.innings}
            </span>
            {callout && (
              <span
                className={`animate-cp-pop inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-black tracking-wider ${callout.className}`}
              >
                {lastBall === 'W' && <CricketStumpsIcon className="h-3 w-3" />}
                {callout.label}
              </span>
            )}
          </div>

          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-3xl font-black tracking-tight text-white tabular-nums">
              {state.runs}/{state.wickets}
            </span>
            <span className="text-xs font-semibold text-slate-300 tabular-nums">
              ({state.overs} ov)
            </span>
          </div>
        </div>

        <div className="text-right text-[11px] leading-relaxed">
          <div className="text-slate-400">
            CRR <span className="font-bold text-slate-100 tabular-nums">{state.runRate}</span>
          </div>
          {state.target && state.innings === 2 ? (
            <div className="font-semibold text-emerald-400 tabular-nums">
              Target {state.target} • RRR {state.requiredRunRate ?? '—'}
            </div>
          ) : (
            <div className="text-slate-500 truncate max-w-[150px]">{config.venue}</div>
          )}
        </div>
      </div>

      {/* Toss & Partnership Pills (when available) */}
      {(state.toss || state.partnership) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
          {state.toss && (
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5 text-slate-300 border border-slate-700/70 truncate max-w-full">
              🪙 {state.toss}
            </span>
          )}
          {state.partnership && (
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5 text-emerald-300 border border-slate-700/70">
              🤝 P&apos;ship: {state.partnership}
            </span>
          )}
        </div>
      )}

      {/* Structured Batters & Bowler Cards */}
      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-950/75 px-2.5 py-1.5 text-[11px] border border-slate-800/80">
        <div className="flex items-start gap-1.5 min-w-0 text-slate-200">
          <CricketBatIcon className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0 truncate">
            <span className="font-semibold text-white">{state.striker}</span>
            {!compact && state.nonStriker && (
              <div className="truncate text-[10px] text-slate-400">{state.nonStriker}</div>
            )}
            {compact && state.nonStriker && (
              <span className="text-slate-400"> • {state.nonStriker}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 min-w-0 text-slate-300 sm:justify-end">
          <CricketBallIcon className="h-3.5 w-3.5 text-rose-400 shrink-0" />
          <span className="truncate">{state.bowler}</span>
        </div>
      </div>

      {/* Recent Balls + Headline (zero horizontal scroll) */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {state.recentBalls.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {state.recentBalls.slice(compact ? -6 : -10).map((ball, idx) => (
              <span
                key={`${idx}-${ball}`}
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 text-[11px] tabular-nums ${
                  BALL_STYLES[ball] ?? 'bg-slate-800/80 text-slate-200 border-slate-700'
                }`}
              >
                {ball}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-[11px] font-medium text-amber-300/90 truncate">
            {state.headline}
          </span>
        )}
      </div>

      {state.recentBalls.length > 0 && (
        <p className="mt-1 text-[11px] font-medium text-amber-300/90 truncate">
          {state.headline}
        </p>
      )}
    </header>
  );
}
