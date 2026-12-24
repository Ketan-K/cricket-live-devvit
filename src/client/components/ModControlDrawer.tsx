import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, X } from 'lucide-react';
import type { FeedMode, MatchConfig, MatchState, MatchStatus, OverSummary } from '../../shared/types';

interface ModControlDrawerProps {
  config: MatchConfig;
  state: MatchState;
  onClose: () => void;
  onCreatePoll: (question: string, options: string[]) => Promise<void>;
  onUpdateFeed: (
    feedMode: FeedMode,
    externalMatchId: string,
    syncNow: boolean
  ) => Promise<string | undefined>;
  onPushScore: (patch: Partial<MatchState>, newOver?: OverSummary) => Promise<void>;
}

const POLL_PRESETS = [
  {
    label: 'Powerplay Total?',
    q: 'Powerplay (Overs 1-6) score prediction?',
    opts: ['Under 45', '45-55', '56+ Firework'],
  },
  {
    label: 'Match Winner?',
    q: 'Who wins from here?',
    opts: ['Batting Team', 'Bowling Team'],
  },
  {
    label: 'Next Over?',
    q: 'Runs in the next over?',
    opts: ['0-6 Runs', '7-11 Runs', '12+ Runs / Wicket'],
  },
];

export function ModControlDrawer({
  config,
  state,
  onClose,
  onCreatePoll,
  onUpdateFeed,
  onPushScore,
}: ModControlDrawerProps) {
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState('Yes, easily|No, tight finish');
  const [externalMatchId, setExternalMatchId] = useState(config.externalMatchId ?? '');
  const [feedStatus, setFeedStatus] = useState<string | null>(null);
  const [teamQuery, setTeamQuery] = useState('');
  const [matchOptions, setMatchOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [saving, setSaving] = useState(false);

  const [showManualScore, setShowManualScore] = useState(false);
  const [status, setStatus] = useState<MatchStatus>(state.status);
  const [innings, setInnings] = useState<number>(state.innings);
  const [battingTeam, setBattingTeam] = useState<'A' | 'B'>(state.battingTeam);
  const [runs, setRuns] = useState<string>(String(state.runs));
  const [wickets, setWickets] = useState<string>(String(state.wickets));
  const [overs, setOvers] = useState<string>(state.overs);
  const [target, setTarget] = useState<string>(state.target ? String(state.target) : '');
  const [headline, setHeadline] = useState<string>(state.headline);

  async function handleManualScoreSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedRuns = Number.parseInt(runs, 10);
      const parsedWickets = Number.parseInt(wickets, 10);
      const parsedTarget = Number.parseInt(target, 10);
      await onPushScore({
        status,
        innings,
        battingTeam,
        runs: Number.isNaN(parsedRuns) ? state.runs : Math.max(0, parsedRuns),
        wickets: Number.isNaN(parsedWickets) ? state.wickets : Math.min(10, Math.max(0, parsedWickets)),
        overs: overs.trim() || state.overs,
        ...(Number.isFinite(parsedTarget) && parsedTarget > 0 ? { target: parsedTarget } : {}),
        headline: headline.trim() || state.headline,
      });
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handlePollSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pollQuestion.trim()) return;
    setSaving(true);
    try {
      await onCreatePoll(
        pollQuestion.trim(),
        pollOptions
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean)
      );
      setPollQuestion('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0B1416]/85 p-3 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mod-drawer-title"
        className="my-2 w-full max-w-lg rounded-xl border border-white/10 bg-[#131F23] p-4 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2
            id="mod-drawer-title"
            className="text-xs font-bold uppercase tracking-wider text-[#FF4500]"
          >
            Mod Controls
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mod Control Panel"
            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 text-[#8BA2AD] hover:bg-[#1A282D] hover:text-[#F2F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live External Feed */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#F2F4F5]">Live External Feed</span>
            <span className="text-[11px] text-[#8BA2AD]">BigBalls / CricAPI</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              aria-label="Filter matches by team"
              placeholder="Filter team (e.g. India, IND, SL)"
              value={teamQuery}
              onChange={(e) => setTeamQuery(e.target.value)}
              className="flex-1 rounded-lg border border-white/10 bg-[#0B1416] px-2.5 py-1.5 text-[#F2F4F5]"
            />
            <button
              type="button"
              disabled={loadingMatches}
              onClick={async () => {
                setLoadingMatches(true);
                setFeedStatus(null);
                try {
                  const res = await fetch(
                    `/api/mod/matches?q=${encodeURIComponent(teamQuery.trim())}`
                  );
                  if (!res.ok) throw new Error(`HTTP ${res.status}`);
                  const data = (await res.json()) as {
                    matches?: Array<{ id: string; label: string }>;
                  };
                  const list = data.matches ?? [];
                  setMatchOptions(list);
                  if (list.length === 0) setFeedStatus('No matching fixtures found.');
                } catch (err) {
                  setFeedStatus(err instanceof Error ? err.message : 'Failed to load matches');
                } finally {
                  setLoadingMatches(false);
                }
              }}
              className="rounded-lg border border-white/10 bg-[#1A282D] px-2.5 py-1.5 font-semibold text-[#F2F4F5] hover:bg-white/10 cursor-pointer disabled:opacity-50"
            >
              {loadingMatches ? 'Loading...' : 'Find Matches'}
            </button>
          </div>
          {matchOptions.length > 0 && (
            <select
              aria-label="Select match from feed"
              value={externalMatchId}
              onChange={(e) => setExternalMatchId(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0B1416] px-2.5 py-2 text-[#F2F4F5]"
            >
              <option value="">-- Choose a match --</option>
              {matchOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            aria-label="External Match ID"
            placeholder="Or paste BigBalls Match UUID / CricAPI ID"
            value={externalMatchId}
            onChange={(e) => setExternalMatchId(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0B1416] px-2.5 py-2 text-[#F2F4F5]"
          />
          {feedStatus && (
            <div className="rounded-lg border border-white/10 bg-[#1A282D] px-2.5 py-1.5 text-[11px] text-[#D7DADC]">
              {feedStatus}
            </div>
          )}
          <button
            type="button"
            disabled={saving || !externalMatchId.trim()}
            onClick={async () => {
              setSaving(true);
              setFeedStatus(null);
              try {
                const err = await onUpdateFeed('EXTERNAL_API', externalMatchId, true);
                if (err) setFeedStatus(err);
                else setFeedStatus('Synced live match data!');
              } finally {
                setSaving(false);
              }
            }}
            className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#FF4500] px-3 py-2 font-bold text-white hover:bg-[#FF5719] disabled:bg-[#1A282D] disabled:text-[#8BA2AD] disabled:border disabled:border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer disabled:cursor-not-allowed"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Live Feed Now
          </button>
        </div>

        {/* Launch Live Poll */}
        <form
          onSubmit={(e) => void handlePollSubmit(e)}
          className="border-t border-white/10 pt-3.5 space-y-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[#F2F4F5] mr-1">Poll Presets:</span>
            {POLL_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setPollQuestion(p.q);
                  setPollOptions(p.opts.join('|'));
                }}
                className="min-h-[30px] rounded-md border border-white/10 bg-[#0B1416] px-2.5 py-1 text-[11px] text-[#D7DADC] hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            aria-label="Poll question"
            placeholder="Poll question (e.g. Will IND cross 190?)"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0B1416] px-2.5 py-2 text-[#F2F4F5]"
          />
          <input
            type="text"
            aria-label="Poll options separated by pipe"
            placeholder="Options separated by |"
            value={pollOptions}
            onChange={(e) => setPollOptions(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0B1416] px-2.5 py-2 text-[#F2F4F5]"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[38px] rounded-full bg-[#1A282D] border border-white/15 px-3 py-2 font-bold text-[#F2F4F5] hover:bg-[#223238] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4500] cursor-pointer"
          >
            Push Live Poll
          </button>
        </form>

        {/* Manual Score Override (Zero-HTTP ModControlAdapter) */}
        <div className="border-t border-white/10 pt-3.5 text-xs">
          <button
            type="button"
            onClick={() => setShowManualScore((v) => !v)}
            className="flex w-full items-center justify-between font-bold text-[#F2F4F5] cursor-pointer"
          >
            <span>Manual Score Override (Zero-HTTP)</span>
            {showManualScore ? (
              <ChevronUp className="h-4 w-4 text-[#8BA2AD]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#8BA2AD]" />
            )}
          </button>

          {showManualScore && (
            <form onSubmit={(e) => void handleManualScoreSubmit(e)} className="mt-2.5 space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Match Status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MatchStatus)}
                  className="rounded-lg border border-white/10 bg-[#0B1416] px-2 py-1.5 text-[#F2F4F5]"
                >
                  <option value="UPCOMING">UPCOMING</option>
                  <option value="LIVE">LIVE</option>
                  <option value="INNINGS_BREAK">INNINGS_BREAK</option>
                  <option value="COMPLETED">COMPLETED</option>
                </select>
                <select
                  aria-label="Batting Team"
                  value={battingTeam}
                  onChange={(e) => setBattingTeam(e.target.value as 'A' | 'B')}
                  className="rounded-lg border border-white/10 bg-[#0B1416] px-2 py-1.5 text-[#F2F4F5]"
                >
                  <option value="A">{config.teamA.code}</option>
                  <option value="B">{config.teamB.code}</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={4}
                  aria-label="Innings"
                  value={innings}
                  onChange={(e) => setInnings(Number.parseInt(e.target.value, 10) || 1)}
                  className="rounded-lg border border-white/10 bg-[#0B1416] px-2 py-1.5 text-[#F2F4F5]"
                  placeholder="Innings"
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                <input
                  type="number"
                  min={0}
                  aria-label="Runs"
                  value={runs}
                  onChange={(e) => setRuns(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B1416] px-2 py-1.5 text-[#F2F4F5]"
                  placeholder="Runs"
                />
                <input
                  type="number"
                  min={0}
                  max={10}
                  aria-label="Wickets"
                  value={wickets}
                  onChange={(e) => setWickets(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B1416] px-2 py-1.5 text-[#F2F4F5]"
                  placeholder="Wkts"
                />
                <input
                  type="text"
                  aria-label="Overs"
                  value={overs}
                  onChange={(e) => setOvers(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B1416] px-2 py-1.5 text-[#F2F4F5]"
                  placeholder="14.3"
                />
                <input
                  type="number"
                  min={0}
                  aria-label="Target"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B1416] px-2 py-1.5 text-[#F2F4F5]"
                  placeholder="Target"
                />
              </div>

              <input
                type="text"
                aria-label="Headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0B1416] px-2.5 py-2 text-[#F2F4F5]"
                placeholder="Live commentary headline"
              />

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[36px] rounded-full bg-[#1A282D] border border-white/15 px-3 py-1.5 font-bold text-[#F2F4F5] hover:bg-[#223238] disabled:opacity-50 cursor-pointer"
              >
                Push Score Update
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
