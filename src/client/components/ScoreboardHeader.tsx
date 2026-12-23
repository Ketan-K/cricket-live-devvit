import { useEffect, useRef, useState } from 'react';
import { Clock, Shield, Trophy } from 'lucide-react';
import {
  computeChaseEquation,
  computeMatchResultSummary,
  computeMatchTension,
  getTeamFlag,
} from '../../shared/formats';
import type {
  BatterScore,
  BowlerScore,
  MatchConfig,
  MatchState,
  OverSummary,
} from '../../shared/types';
import { CricketBallIcon, CricketBatIcon } from './CricketIcons';

interface ScoreboardHeaderProps {
  config: MatchConfig;
  state: MatchState;
  momentum?: OverSummary[];
  connected: boolean;
  isMod: boolean;
  compact?: boolean;
  onToggleModDrawer: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

function parseBallRuns(token: string): number {
  const t = token.trim().toUpperCase();
  if (!t || t === '•' || t === 'W' || t === '0') return 0;
  if (/^\d+$/.test(t)) return Number.parseInt(t, 10);
  const numMatch = t.match(/(\d+)/);
  const base = numMatch ? Number.parseInt(numMatch[1] ?? '0', 10) : 0;
  if (t.includes('WD') || t.includes('NB')) return base > 0 ? base : 1;
  return base;
}

const EVENT_BADGE: Record<string, { label: string; className: string }> = {
  '6': { label: '6', className: 'bg-[#FF4500] text-white' },
  '4': { label: '4', className: 'bg-[#7193FF] text-[#0B1416]' },
  W: { label: 'W', className: 'bg-rose-500 text-white' },
  WD: { label: 'WD', className: 'bg-amber-500/20 text-amber-300 border border-amber-400/40' },
  NB: { label: 'NB', className: 'bg-amber-500/20 text-amber-300 border border-amber-400/40' },
};

function getInlineEventBadge(lastBall?: string): { label: string; className: string } | undefined {
  if (!lastBall) return undefined;
  const token = lastBall.trim().toUpperCase();
  if (EVENT_BADGE[token]) return EVENT_BADGE[token];
  if (token.includes('WD')) return EVENT_BADGE.WD;
  if (token.includes('NB')) return EVENT_BADGE.NB;
  return undefined;
}

const BALL_STYLES: Record<string, string> = {
  '4': 'bg-[#7193FF]/20 text-[#9BB4FF] border-[#7193FF]/40 font-bold',
  '6': 'bg-[#FF4500]/20 text-[#FF875C] border-[#FF4500]/50 font-extrabold',
  W: 'bg-rose-500/20 text-rose-300 border-rose-400/50 font-extrabold',
  '0': 'bg-[#1A282D] text-[#8BA2AD] border-white/10',
  '•': 'bg-[#1A282D] text-[#8BA2AD] border-white/10',
};

function formatBatterName(stats: BatterScore | undefined, fallback: string): string {
  return stats ? stats.name : fallback;
}

function formatBatterScore(stats: BatterScore | undefined): string | null {
  if (!stats) return null;
  return `${stats.runs} (${stats.balls})`;
}

function formatBowlerName(stats: BowlerScore | undefined, fallback: string): string {
  return stats ? stats.name : fallback;
}

function formatBowlerFig(stats: BowlerScore | undefined): string | null {
  if (!stats) return null;
  return `${stats.wickets}/${stats.runs} (${stats.overs})`;
}

export function ScoreboardHeader({
  config,
  state,
  momentum = [],
  connected,
  isMod,
  compact = false,
  onToggleModDrawer,
}: ScoreboardHeaderProps) {
  const batting = state.battingTeam === 'A' ? config.teamA : config.teamB;
  const bowling = state.battingTeam === 'A' ? config.teamB : config.teamA;
  const battingFlag = getTeamFlag(batting.code || batting.name);
  const lastBall = state.recentBalls[state.recentBalls.length - 1];

  const chase =
    state.innings === 2
      ? computeChaseEquation(state.target, state.runs, state.overs, config.format)
      : null;
  const tension = computeMatchTension(state, config.format);

  const isUpcoming = state.status === 'UPCOMING';
  const targetAchieved =
    state.innings === 2 && Boolean(state.target && state.target > 0 && state.runs >= state.target);
  const isCompleted = state.status === 'COMPLETED' || targetAchieved;
  const isBreak = !isCompleted && state.status === 'INNINGS_BREAK';
  const displayStatus = isCompleted ? 'COMPLETED' : state.status;
  const resultSummary = isCompleted ? computeMatchResultSummary(state, config) : null;

  const prevScoreRef = useRef({
    runs: state.runs,
    wickets: state.wickets,
    innings: state.innings,
  });
  const [scoreDelta, setScoreDelta] = useState<{
    id: number;
    runsAdded: number;
    wicketsAdded: number;
  } | null>(null);

  useEffect(() => {
    const prev = prevScoreRef.current;
    if (prev.innings === state.innings) {
      const runsAdded = Math.max(0, state.runs - prev.runs);
      const wicketsAdded = Math.max(0, state.wickets - prev.wickets);
      if (runsAdded > 0 || wicketsAdded > 0) {
        setScoreDelta({ id: Date.now(), runsAdded, wicketsAdded });
        const timer = window.setTimeout(() => setScoreDelta(null), 2700);
        prevScoreRef.current = { runs: state.runs, wickets: state.wickets, innings: state.innings };
        return () => window.clearTimeout(timer);
      }
    }
    prevScoreRef.current = { runs: state.runs, wickets: state.wickets, innings: state.innings };
  }, [state.runs, state.wickets, state.innings]);

  return (
    <header
      className="rounded-xl border border-white/10 bg-[#131F23] p-3"
      style={{ borderTop: `2px solid ${batting.color || '#FF4500'}` }}
    >
      {/* Top Meta Bar */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-[#8BA2AD]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-bold text-[#F2F4F5] shrink-0">CreasePulse</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">
            {config.series} · {config.format}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
              displayStatus === 'LIVE'
                ? 'bg-[#FF4500]/15 text-[#FF875C] border-[#FF4500]/40'
                : displayStatus === 'COMPLETED'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-[#1A282D] text-[#F2F4F5] border-white/10'
            }`}
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              {displayStatus === 'LIVE' && (
                <span className="animate-cp-ping absolute inline-flex h-full w-full rounded-full bg-[#FF4500]" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  displayStatus === 'LIVE'
                    ? 'bg-[#FF4500]'
                    : displayStatus === 'COMPLETED'
                      ? 'bg-emerald-400'
                      : 'bg-[#8BA2AD]'
                }`}
              />
            </span>
            {displayStatus.replace('_', ' ')}
          </span>

          {isMod && (
            <button
              type="button"
              onClick={onToggleModDrawer}
              aria-label="Open Mod Live Control Panel"
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-[#1A282D] px-2.5 py-0.5 text-[11px] font-semibold text-[#F2F4F5] border border-white/10 hover:bg-[#223238] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] transition cursor-pointer"
            >
              <Shield className="h-3 w-3 text-[#FF4500]" />
              Mod
            </button>
          )}
        </div>
      </div>

      {/* UPCOMING / PRE-TOSS */}
      {isUpcoming ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#F2F4F5]">
                <span aria-hidden="true">{getTeamFlag(config.teamA.code)}</span>
                <span className="truncate">{config.teamA.name}</span>
                <span className="text-xs font-normal text-[#8BA2AD]">vs</span>
                <span aria-hidden="true">{getTeamFlag(config.teamB.code)}</span>
                <span className="truncate">{config.teamB.name}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#8BA2AD] truncate">{config.venue}</p>
            </div>
            {state.scheduledStart && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#1A282D] px-2 py-1 text-[11px] font-semibold text-[#F2F4F5] shrink-0">
                <Clock className="h-3 w-3 text-[#FF4500]" />
                {state.scheduledStart}
              </span>
            )}
          </div>

          <div className="rounded-lg bg-[#0B1416] px-2.5 py-1.5 text-xs text-[#D7DADC] border border-white/5">
            {state.toss ? `Toss: ${state.toss}` : 'Waiting for Toss & Playing XI'}
          </div>
        </div>
      ) : (
        <>
          {isCompleted ? (() => {
            const lowerRes = (resultSummary || '').toLowerCase();
            const bowlingWon =
              !targetAchieved &&
              ((state.innings === 2 && Boolean(state.target && state.runs < state.target - 1)) ||
                lowerRes.includes(`${bowling.name.toLowerCase()} won`) ||
                lowerRes.includes(`${bowling.code.toLowerCase()} won`));
            const battingWon =
              targetAchieved ||
              (!bowlingWon &&
                (lowerRes.includes(`${batting.name.toLowerCase()} won`) ||
                  lowerRes.includes(`${batting.code.toLowerCase()} won`)));

            return (
              <div className="mt-2.5 space-y-2">
                {/* Clean Final Score Comparison (Winning Team Highlighted) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 border ${
                      battingWon
                        ? 'border-emerald-500/45 bg-emerald-500/10'
                        : bowlingWon
                          ? 'border-white/5 bg-[#0B1416]/50 opacity-75'
                          : 'border-white/10 bg-[#0B1416]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-lg shadow-sm ${
                          battingWon
                            ? 'border-emerald-400/60 bg-emerald-500/20 ring-1 ring-emerald-400/30'
                            : 'border-white/10 bg-[#1A282D]'
                        }`}
                      >
                        {battingFlag}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-[#F2F4F5]">
                            {batting.name}
                          </span>
                          {battingWon && (
                            <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-extrabold leading-none text-emerald-300">
                              WIN
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#8BA2AD]">CRR {state.runRate}</div>
                      </div>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <span className="text-lg font-black text-[#F2F4F5]">
                        {state.runs}/{state.wickets}
                      </span>
                      <span className="ml-1 text-[11px] text-[#8BA2AD]">({state.overs})</span>
                    </div>
                  </div>

                  {(state.firstInningsScore || state.target || (state.inningsSummaries && state.inningsSummaries.length > 0)) && (
                    <div
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 border ${
                        bowlingWon
                          ? 'border-emerald-500/45 bg-emerald-500/10'
                          : battingWon
                            ? 'border-white/5 bg-[#0B1416]/50 opacity-75'
                            : 'border-white/5 bg-[#0B1416]/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-lg shadow-sm ${
                            bowlingWon
                              ? 'border-emerald-400/60 bg-emerald-500/20 ring-1 ring-emerald-400/30'
                              : 'border-white/10 bg-[#1A282D]'
                          }`}
                        >
                          {getTeamFlag(bowling.code || bowling.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-[#D7DADC]">
                              {bowling.name}
                            </span>
                            {bowlingWon && (
                              <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-extrabold leading-none text-emerald-300">
                                WIN
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[10px] text-[#8BA2AD]">{config.venue}</div>
                        </div>
                      </div>
                      <div className="text-right text-sm font-bold text-[#D7DADC] tabular-nums shrink-0">
                        {state.inningsSummaries && state.inningsSummaries.length > 0
                          ? state.inningsSummaries[0]?.score
                          : state.firstInningsScore ?? `${(state.target ?? 1) - 1}`}
                      </div>
                    </div>
                  )}
                </div>

                {/* Result Banner */}
                <div className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#FF4500]/15 via-[#1A282D] to-emerald-500/10 px-3 py-2 text-xs font-bold text-[#F2F4F5] border border-emerald-500/25">
                  <Trophy className="h-4 w-4 text-amber-400 shrink-0" />
                  <span className="truncate">{resultSummary || state.headline}</span>
                </div>
              </div>
            );
          })() : (
            <>
              {/* LIVE / BREAK SCORE */}
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-[#8BA2AD]">
                    <span aria-hidden="true">{battingFlag}</span>
                    <span className="font-bold text-sm text-[#F2F4F5]">{batting.name}</span>
                    <span>vs {bowling.code}</span>
                    {lastBall && (lastBall === '4' || lastBall === '6' || lastBall === 'W') && state.status === 'LIVE' && (
                      <span
                        className={`animate-cp-pop rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          lastBall === '6'
                            ? 'bg-[#FF4500] text-white'
                            : lastBall === '4'
                              ? 'bg-[#7193FF] text-[#0B1416]'
                              : 'bg-rose-500 text-white'
                        }`}
                      >
                        {lastBall === '6' ? 'SIX' : lastBall === '4' ? 'FOUR' : 'WICKET'}
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                    <span
                      key={`${state.runs}-${state.wickets}-${state.overs}`}
                      className="animate-cp-pop text-2xl sm:text-3xl font-black tracking-tight text-[#F2F4F5] tabular-nums"
                    >
                      {state.runs}/{state.wickets}
                    </span>
                    <span className="text-xs font-medium text-[#8BA2AD] tabular-nums">
                      ({state.overs} ov)
                    </span>
                    {scoreDelta && scoreDelta.runsAdded > 0 && (
                      <span
                        key={`r-${scoreDelta.id}`}
                        className="animate-cp-delta rounded bg-[#FF4500]/20 px-1.5 py-0.5 text-[11px] font-extrabold text-[#FF875C] tabular-nums"
                      >
                        +{scoreDelta.runsAdded}
                      </span>
                    )}
                    {scoreDelta && scoreDelta.wicketsAdded > 0 && (
                      <span
                        key={`w-${scoreDelta.id}`}
                        className="animate-cp-delta rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-extrabold text-rose-300 tabular-nums"
                      >
                        +{scoreDelta.wicketsAdded} WKT
                      </span>
                    )}
                    {state.innings > 1 && (
                      state.inningsSummaries && state.inningsSummaries.length > 0 ? (
                        <span className="text-[11px] text-[#8BA2AD] tabular-nums">
                          ·{' '}
                          {state.inningsSummaries
                            .map((s) => `${s.teamCode} ${s.score}`)
                            .join(' · ')}
                        </span>
                      ) : (state.firstInningsScore || state.target) ? (
                        <span className="text-[11px] text-[#8BA2AD] tabular-nums">
                          · {bowling.code} {state.firstInningsScore ?? (state.target ?? 1) - 1}
                        </span>
                      ) : null
                    )}
                  </div>
                </div>

                <div className="text-right text-xs shrink-0 tabular-nums">
                  <div className="text-[#8BA2AD]">
                    CRR <span className="font-bold text-[#F2F4F5]">{state.runRate}</span>
                  </div>
                  {state.target && state.innings === 2 ? (
                    <div className="font-semibold text-[#FF875C]">
                      Target {state.target} · RRR {state.requiredRunRate ?? '-'}
                    </div>
                  ) : (
                    <div
                      title={config.venue}
                      className="text-[11px] text-[#8BA2AD] truncate max-w-[180px] sm:max-w-[260px]"
                    >
                      {config.venue}
                    </div>
                  )}
                </div>
              </div>

              {/* Single-line Break / Chase / Tension Strip */}
              {isBreak ? (
                <div className="mt-2 rounded-lg bg-[#1A282D] px-2.5 py-1.5 text-xs font-medium text-[#F2F4F5]">
                  Innings Break · {bowling.code} need {state.target ?? state.runs + 1} runs
                </div>
              ) : (chase || tension) ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {chase && (
                    <span className="font-bold text-[#F2F4F5] tabular-nums">
                      {chase.equationText}
                    </span>
                  )}
                  {chase && tension && <span className="text-[#8BA2AD]">·</span>}
                  {tension && (
                    <span
                      className={`font-semibold ${
                        tension.level === 'CRITICAL' ? 'text-[#FF875C]' : 'text-[#9BB4FF]'
                      }`}
                    >
                      {tension.label}
                    </span>
                  )}
                </div>
              ) : null}

              {/* Spacious Batters & Bowler Strip */}
              {(state.striker || state.bowler) && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg bg-[#0B1416] px-3 py-2 text-xs border border-white/5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-[#F2F4F5]">
                      <span className="flex items-center gap-1.5 min-w-0 font-semibold">
                        <CricketBatIcon className="h-3.5 w-3.5 text-[#FF4500] shrink-0" />
                        <span className="truncate">
                          {formatBatterName(state.strikerStats, state.striker)}*
                        </span>
                      </span>
                      {formatBatterScore(state.strikerStats) && (
                        <span className="shrink-0 font-bold tabular-nums">
                          {formatBatterScore(state.strikerStats)}
                        </span>
                      )}
                    </div>

                    {!compact && (state.nonStrikerStats || state.nonStriker) && (
                      <div className="flex items-center justify-between gap-2 pl-5 text-[#8BA2AD]">
                        <span className="truncate">
                          {formatBatterName(state.nonStrikerStats, state.nonStriker)}
                        </span>
                        {formatBatterScore(state.nonStrikerStats) && (
                          <span className="shrink-0 tabular-nums text-[#D7DADC]">
                            {formatBatterScore(state.nonStrikerStats)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 min-w-0 text-[#D7DADC] sm:border-l sm:border-white/10 sm:pl-3">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <CricketBallIcon className="h-3.5 w-3.5 text-[#7193FF] shrink-0" />
                      <span className="truncate">
                        {formatBowlerName(state.bowlerStats, state.bowler)}
                      </span>
                    </span>
                    {formatBowlerFig(state.bowlerStats) && (
                      <span className="shrink-0 font-semibold tabular-nums text-[#F2F4F5]">
                        {formatBowlerFig(state.bowlerStats)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Recent Balls (with Over Separation) + Headline stacked cleanly below */}
              {(state.recentBalls.length > 0 || (!compact && state.headline)) && (
                <div className="mt-2 space-y-1.5">
                  {state.recentBalls.length > 0 && (() => {
                    const limit = compact ? -6 : -10;
                    const structured = state.recentBallEvents?.slice(limit);
                    const displayed = structured
                      ? structured.map((b) => b.label)
                      : state.recentBalls.slice(limit);

                    const [ovWholeStr, ovBallStr] = state.overs.split('.');
                    const ovWhole = Number.parseInt(ovWholeStr ?? '0', 10) || 0;
                    const ballsInCurr = Number.parseInt(ovBallStr ?? '0', 10) || 0;
                    const ballsForSplit = ballsInCurr > 0 ? ballsInCurr : 6;
                    const fallbackSplitIdx =
                      ballsForSplit < displayed.length ? displayed.length - ballsForSplit : -1;
                    const currentOverNum = ballsInCurr > 0 ? ovWhole + 1 : ovWhole;
                    const remainingBalls = ballsInCurr > 0 && ballsInCurr < 6 ? 6 - ballsInCurr : 0;

                    const getOverTotal = (overNumber: number, fallbackSlice: string[]): number => {
                      const found = momentum.find(
                        (m) => (m.innings ?? 1) === state.innings && m.over === overNumber
                      );
                      if (found) return found.runs;
                      return fallbackSlice.reduce((sum, b) => sum + parseBallRuns(b), 0);
                    };

                    const trailingOverTotal =
                      ballsInCurr === 0 && ovWhole > 0 && displayed.length > 0
                        ? getOverTotal(
                            ovWhole,
                            fallbackSplitIdx > 0 ? displayed.slice(fallbackSplitIdx) : displayed.slice(-6)
                          )
                        : null;

                    return (
                      <div className="flex flex-wrap items-center gap-1" aria-label="Recent deliveries">
                        {displayed.map((ball, idx) => {
                          const isNewest = idx === displayed.length - 1;
                          const prevEvent = structured && idx > 0 ? structured[idx - 1] : undefined;
                          const currEvent = structured ? structured[idx] : undefined;
                          const showSep = structured
                            ? Boolean(prevEvent && currEvent && currEvent.over !== prevEvent.over)
                            : idx === fallbackSplitIdx;
                          const sepOverNum = currEvent ? currEvent.over : currentOverNum;
                          const prevOverNum = prevEvent ? prevEvent.over : Math.max(1, sepOverNum - 1);
                          const prevOverRuns = showSep
                            ? getOverTotal(
                                prevOverNum,
                                structured
                                  ? displayed.slice(0, idx).filter((_, i) => structured[i]?.over === prevOverNum)
                                  : displayed.slice(0, idx)
                              )
                            : null;
                          return (
                            <span key={`${state.overs}-${idx}-${ball}`} className="inline-flex items-center gap-1">
                              {showSep && (
                                <>
                                  {prevOverRuns !== null && (
                                    <span
                                      className="rounded bg-[#1A282D] px-1.5 py-0.5 text-[10px] font-bold text-[#F2F4F5] tabular-nums border border-white/10"
                                      aria-label={`Over ${prevOverNum} total ${prevOverRuns} runs`}
                                    >
                                      = {prevOverRuns}
                                    </span>
                                  )}
                                  <span
                                    className="mx-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#8BA2AD]"
                                    aria-label={`Over ${sepOverNum}`}
                                  >
                                    <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
                                    <span>Ov {sepOverNum}</span>
                                  </span>
                                </>
                              )}
                              <span
                                className={`inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 text-[11px] tabular-nums ${
                                  isNewest ? 'animate-cp-ball-in ring-1 ring-white/25' : ''
                                } ${BALL_STYLES[ball] ?? 'bg-[#1A282D] text-[#D7DADC] border-white/10'}`}
                              >
                                {ball}
                              </span>
                            </span>
                          );
                        })}
                        {Array.from({ length: remainingBalls }).map((_, i) => (
                          <span
                            key={`rem-${i}`}
                            aria-hidden="true"
                            className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-dashed border-white/15 bg-transparent"
                          />
                        ))}
                        {trailingOverTotal !== null && (
                          <span
                            className="rounded bg-[#1A282D] px-1.5 py-0.5 text-[10px] font-bold text-[#F2F4F5] tabular-nums border border-white/10"
                            aria-label={`Over ${ovWhole} total ${trailingOverTotal} runs`}
                          >
                            = {trailingOverTotal}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                  {!compact && state.headline && (() => {
                    const badge = getInlineEventBadge(lastBall);
                    return (
                      <div className="flex items-start gap-1.5 text-[11px] text-[#8BA2AD]">
                        {badge && (
                          <span
                            className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        )}
                        <p className="line-clamp-2">{state.headline}</p>
                      </div>
                    );
                  })()}
                </div>
              )}
            </>
          )}
        </>
      )}
    </header>
  );
}
