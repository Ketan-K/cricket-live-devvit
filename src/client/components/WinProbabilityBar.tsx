import { computeWinProbability } from '../../shared/formats';
import type { MatchConfig, MatchState } from '../../shared/types';

interface WinProbabilityBarProps {
  config: MatchConfig;
  state: MatchState;
}

export function WinProbabilityBar({ config, state }: WinProbabilityBarProps) {
  const winProb = computeWinProbability(state, config.format);
  if (!winProb) return null;

  return (
    <section
      className="rounded-xl border border-white/10 bg-[#131F23] px-3 py-2"
      aria-label="Live Win Probability"
    >
      <div className="flex items-center justify-between text-[11px] tabular-nums">
        <span className="font-bold text-[#F2F4F5]">
          {config.teamA.code}{' '}
          <span className="text-[#FF875C]">{winProb.teamA}%</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8BA2AD]">
          Win Probability
        </span>
        <span className="font-bold text-[#F2F4F5]">
          <span className="text-[#9BB4FF]">{winProb.teamB}%</span>{' '}
          {config.teamB.code}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${config.teamA.code} win probability ${winProb.teamA}%`}
        aria-valuenow={winProb.teamA}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-[#1A282D]"
      >
        <div
          className="h-full transition-all duration-500"
          style={{
            width: `${winProb.teamA}%`,
            backgroundColor: config.teamA.color || '#FF4500',
          }}
        />
        <div
          className="h-full transition-all duration-500"
          style={{
            width: `${winProb.teamB}%`,
            backgroundColor: config.teamB.color || '#7193FF',
          }}
        />
      </div>
    </section>
  );
}
