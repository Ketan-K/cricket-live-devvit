import { useEffect, useState } from 'react';
import { computePlayerRating } from '../../shared/formats';
import type { MatchConfig, MatchState } from '../../shared/types';
import { RatingBadge } from './RatingBadge';
import { WicketCards } from './WicketCards';

interface ScorecardTabProps {
  config: MatchConfig;
  state: MatchState;
}

function formatOrdinalInnings(innings: number): string {
  if (innings === 1) return '1st';
  if (innings === 2) return '2nd';
  if (innings === 3) return '3rd';
  return `${innings}th`;
}

export function ScorecardTab({ config, state }: ScorecardTabProps) {
  const scorecards = state.scorecards ?? [];
  const [selectedInnings, setSelectedInnings] = useState<number>(state.innings);
  const [userPinned, setUserPinned] = useState(false);

  useEffect(() => {
    if (!userPinned) {
      setSelectedInnings(state.innings);
    }
  }, [state.innings, userPinned]);

  const activeCard =
    scorecards.find((c) => c.innings === selectedInnings) ?? scorecards[0] ?? null;

  return (
    <section className="rounded-xl border border-white/10 bg-[#131F23] p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#8BA2AD]">
          Full Scorecard
        </h3>

        {scorecards.length > 1 && (
          <div className="flex items-center gap-1 rounded-lg bg-[#0B1416] p-0.5 border border-white/10">
            {scorecards.map((card) => (
              <button
                key={card.innings}
                type="button"
                onClick={() => {
                  setUserPinned(true);
                  setSelectedInnings(card.innings);
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  selectedInnings === card.innings
                    ? 'bg-[#FF4500] text-white'
                    : 'text-[#8BA2AD] hover:text-[#F2F4F5]'
                }`}
              >
                {card.teamCode} ({formatOrdinalInnings(card.innings)})
              </button>
            ))}
          </div>
        )}
      </div>

      {activeCard ? (
        <div className="mt-2.5 space-y-3">
          <div className="flex items-center justify-between rounded-lg bg-[#0B1416] px-2.5 py-1.5 text-xs border border-white/5">
            <span className="font-semibold text-[#F2F4F5]">{activeCard.teamName}</span>
            <span className="font-bold text-[#F2F4F5] tabular-nums">
              {activeCard.total} ({activeCard.overs} ov)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-[#8BA2AD]">
                  <th className="py-1.5 pr-2 font-medium">Batter</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">R</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">B</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">4s</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">6s</th>
                  <th className="py-1.5 pl-1.5 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activeCard.batters.map((b) => {
                  const sr =
                    b.strikeRate ??
                    (b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0');
                  const rating = computePlayerRating(b, undefined, config.format);
                  return (
                    <tr key={b.name}>
                      <td className="py-1.5 pr-2">
                        <div className="flex items-center gap-1.5 font-medium text-[#F2F4F5]">
                          <span>
                            {b.name}
                            {b.onStrike ? '*' : ''}
                          </span>
                          {rating && <RatingBadge rating={rating} />}
                        </div>
                        <div className="text-[11px] text-[#8BA2AD]">
                          {b.dismissal ?? 'not out'}
                        </div>
                      </td>
                      <td className="py-1.5 px-1.5 text-right font-bold text-[#F2F4F5] tabular-nums">
                        {b.runs}
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#D7DADC] tabular-nums">
                        {b.balls}
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#8BA2AD] tabular-nums">
                        {b.fours ?? 0}
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#8BA2AD] tabular-nums">
                        {b.sixes ?? 0}
                      </td>
                      <td className="py-1.5 pl-1.5 text-right text-[#8BA2AD] tabular-nums">
                        {sr}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {activeCard.extras && (
            <div className="text-[11px] text-[#8BA2AD]">Extras: {activeCard.extras}</div>
          )}

          {activeCard.didNotBat && activeCard.didNotBat.length > 0 && (
            <div className="text-[11px] text-[#8BA2AD]">
              Did not bat: {activeCard.didNotBat.join(', ')}
            </div>
          )}

          {activeCard.fallOfWickets && activeCard.fallOfWickets.length > 0 && (
            <div className="pt-1">
              <WicketCards wickets={activeCard.fallOfWickets} />
            </div>
          )}

          {activeCard.bowlers.length > 0 && (
            <div className="overflow-x-auto pt-1">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] text-[#8BA2AD]">
                    <th className="py-1.5 pr-2 font-medium">Bowler</th>
                    <th className="py-1.5 px-1.5 text-right font-medium">O</th>
                    <th className="py-1.5 px-1.5 text-right font-medium">M</th>
                    <th className="py-1.5 px-1.5 text-right font-medium">R</th>
                    <th className="py-1.5 px-1.5 text-right font-medium">W</th>
                    <th className="py-1.5 pl-1.5 text-right font-medium">EC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {activeCard.bowlers.map((bw) => {
                    const rating = computePlayerRating(undefined, bw, config.format);
                    return (
                      <tr key={bw.name}>
                        <td className="py-1.5 pr-2 font-medium text-[#F2F4F5]">
                          <div className="flex items-center gap-1.5">
                            <span>{bw.name}</span>
                            {rating && <RatingBadge rating={rating} />}
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-right text-[#D7DADC] tabular-nums">
                          {bw.overs}
                        </td>
                        <td className="py-1.5 px-1.5 text-right text-[#8BA2AD] tabular-nums">
                          {bw.maidens ?? 0}
                        </td>
                        <td className="py-1.5 px-1.5 text-right text-[#D7DADC] tabular-nums">
                          {bw.runs}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-bold text-[#FF875C] tabular-nums">
                          {bw.wickets}
                        </td>
                        <td className="py-1.5 pl-1.5 text-right text-[#8BA2AD] tabular-nums">
                          {bw.economy ?? '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#D7DADC]">
          <div className="rounded-lg bg-[#0B1416] p-2.5 border border-white/5">
            <div className="font-semibold text-[#F2F4F5] mb-1">{config.teamA.name}</div>
            <div className="text-[#8BA2AD]">
              {config.squadA.length > 0 ? config.squadA.join(', ') : 'Waiting for Playing XI'}
            </div>
          </div>
          <div className="rounded-lg bg-[#0B1416] p-2.5 border border-white/5">
            <div className="font-semibold text-[#F2F4F5] mb-1">{config.teamB.name}</div>
            <div className="text-[#8BA2AD]">
              {config.squadB.length > 0 ? config.squadB.join(', ') : 'Waiting for Playing XI'}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
