import type { PlayerRating } from '../../shared/formats';

const RATING_BADGE_STYLES: Record<PlayerRating['tier'], string> = {
  ELITE: 'bg-[#FF4500]/20 text-[#FF875C] border-[#FF4500]/40',
  STRONG: 'bg-[#7193FF]/20 text-[#9BB4FF] border-[#7193FF]/40',
  SOLID: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  QUIET: 'bg-white/5 text-[#8BA2AD] border-white/10',
  DULL: 'bg-rose-500/10 text-rose-300/80 border-rose-500/20',
};

interface RatingBadgeProps {
  rating: PlayerRating;
}

export function RatingBadge({ rating }: RatingBadgeProps) {
  return (
    <span
      className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-bold leading-none ${RATING_BADGE_STYLES[rating.tier]}`}
    >
      {rating.label}
    </span>
  );
}
