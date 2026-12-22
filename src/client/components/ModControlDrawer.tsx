import { useState } from 'react';
import { X } from 'lucide-react';
import type { MatchState, MatchStatus, OverSummary } from '../../shared/types';

interface ModControlDrawerProps {
  state: MatchState;
  onClose: () => void;
  onPushScore: (patch: Partial<MatchState>, newOver?: OverSummary) => Promise<void>;
  onCreatePoll: (question: string, options: string[]) => Promise<void>;
}

export function ModControlDrawer({
  state,
  onClose,
  onPushScore,
  onCreatePoll,
}: ModControlDrawerProps) {
  const [status, setStatus] = useState<MatchStatus>(state.status);
  const [innings, setInnings] = useState<1 | 2>(state.innings);
  const [battingTeam, setBattingTeam] = useState<'A' | 'B'>(state.battingTeam);
  const [runs, setRuns] = useState(String(state.runs));
  const [wickets, setWickets] = useState(String(state.wickets));
  const [overs, setOvers] = useState(state.overs);
  const [target, setTarget] = useState(state.target ? String(state.target) : '');
  const [striker, setStriker] = useState(state.striker);
  const [bowler, setBowler] = useState(state.bowler);
  const [headline, setHeadline] = useState(state.headline);
  const [ballInput, setBallInput] = useState('');

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState('Yes, easily|No, tight finish');
  const [saving, setSaving] = useState(false);

  async function handleScoreSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const nextBalls = ballInput.trim()
        ? [...state.recentBalls, ballInput.trim()].slice(-12)
        : state.recentBalls;

      await onPushScore({
        status,
        innings,
        battingTeam,
        runs: Number.parseInt(runs, 10) || 0,
        wickets: Number.parseInt(wickets, 10) || 0,
        overs: overs.trim() || '0.0',
        target: target.trim() ? Number.parseInt(target, 10) : undefined,
        striker: striker.trim(),
        bowler: bowler.trim(),
        headline: headline.trim(),
        recentBalls: nextBalls,
      });
      setBallInput('');
    } finally {
      setSaving(false);
    }
  }

  async function handlePollSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pollQuestion.trim()) return;
    setSaving(true);
    try {
      await onCreatePoll(
        pollQuestion.trim(),
        pollOptions.split('|').map((s) => s.trim()).filter(Boolean)
      );
      setPollQuestion('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-amber-500/40 bg-slate-900 p-4 shadow-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-amber-300">Mod Live Control Panel</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={(e) => void handleScoreSubmit(e)} className="space-y-2.5 text-xs">
        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="text-slate-400">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as MatchStatus)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
            >
              <option value="UPCOMING">UPCOMING</option>
              <option value="LIVE">LIVE</option>
              <option value="INNINGS_BREAK">INNINGS_BREAK</option>
              <option value="COMPLETED">COMPLETED</option>
            </select>
          </label>
          <label className="block">
            <span className="text-slate-400">Innings</span>
            <select
              value={innings}
              onChange={(e) => setInnings(Number(e.target.value) as 1 | 2)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
            >
              <option value={1}>1st Inn</option>
              <option value={2}>2nd Inn</option>
            </select>
          </label>
          <label className="block">
            <span className="text-slate-400">Batting</span>
            <select
              value={battingTeam}
              onChange={(e) => setBattingTeam(e.target.value as 'A' | 'B')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
            >
              <option value="A">Team A</option>
              <option value="B">Team B</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <label className="block">
            <span className="text-slate-400">Runs</span>
            <input
              type="number"
              value={runs}
              onChange={(e) => setRuns(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
            />
          </label>
          <label className="block">
            <span className="text-slate-400">Wkts</span>
            <input
              type="number"
              value={wickets}
              onChange={(e) => setWickets(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
            />
          </label>
          <label className="block">
            <span className="text-slate-400">Overs</span>
            <input
              type="text"
              value={overs}
              onChange={(e) => setOvers(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
            />
          </label>
          <label className="block">
            <span className="text-slate-400">Target</span>
            <input
              type="number"
              placeholder="—"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            placeholder="Striker (e.g. SKY 42*)"
            value={striker}
            onChange={(e) => setStriker(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="text"
            placeholder="Bowler (e.g. Bumrah 2/18)"
            value={bowler}
            onChange={(e) => setBowler(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="text"
            placeholder="Add ball (0,1,4,6,W)"
            value={ballInput}
            onChange={(e) => setBallInput(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
        </div>

        <input
          type="text"
          placeholder="Live headline ticker"
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
        />

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-emerald-500 px-3 py-2 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Broadcasting...' : 'Broadcast Live Score Update'}
        </button>
      </form>

      <form onSubmit={(e) => void handlePollSubmit(e)} className="border-t border-slate-800 pt-3 space-y-2 text-xs">
        <div className="font-semibold text-slate-300">Launch Instant Live Poll</div>
        <input
          type="text"
          placeholder="Poll question (e.g. Will IND cross 190?)"
          value={pollQuestion}
          onChange={(e) => setPollQuestion(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
        />
        <input
          type="text"
          placeholder="Options separated by |"
          value={pollOptions}
          onChange={(e) => setPollOptions(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
        />
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-amber-500 px-3 py-2 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
        >
          Push Live Poll
        </button>
      </form>
    </div>
  );
}
