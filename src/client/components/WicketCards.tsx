import { CricketStumpsIcon } from './CricketIcons';
import type { FallOfWicket } from '../../shared/types';

interface WicketCardsProps {
  wickets: FallOfWicket[];
  title?: string;
}

export function WicketCards({ wickets, title = 'Fall of Wickets' }: WicketCardsProps) {
  if (wickets.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8BA2AD]">
          <CricketStumpsIcon className="h-3.5 w-3.5 text-rose-400" />
          {title}
        </h4>
        <span className="text-[10px] font-semibold text-[#8BA2AD] tabular-nums">
          {wickets.length} {wickets.length === 1 ? 'wicket' : 'wickets'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {wickets.map((f) => (
          <div
            key={`${f.wicket}-${f.score}-${f.batter}`}
            className="rounded-lg border border-rose-500/20 bg-[#0B1416] px-2.5 py-2 text-xs"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-300 tabular-nums">
                W{f.wicket}
              </span>
              <span className="font-bold text-[#F2F4F5] tabular-nums">{f.score}</span>
            </div>
            <div className="mt-1 truncate font-medium text-[#D7DADC]" title={f.batter}>
              {f.batter}
            </div>
            {f.over && (
              <div className="text-[10px] text-[#8BA2AD] tabular-nums">{f.over} ov</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
