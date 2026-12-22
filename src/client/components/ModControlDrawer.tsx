import { useState } from 'react';
import { RefreshCw, X, Zap } from 'lucide-react';
import type { FeedMode, MatchConfig, MatchState, MatchStatus, OverSummary } from '../../shared/types';

interface ModControlDrawerProps {
  config: MatchConfig;
  state: MatchState;
  onClose: () => void;
  onPushScore: (patch: Partial<MatchState>, newOver?: OverSummary) => Promise<void>;
  onCreatePoll: (question: string, options: string[]) => Promise<void>;
  onUpdateFeed: (
    feedMode: FeedMode,
    externalMatchId: string,
    syncNow: boolean
  ) => Promise<string | undefined>;
}

const QUICK_BALLS: Array<{
  label: string;
  token: string;
  runs: number;
  wicket?: boolean;
  legal: boolean;
}> = [
  { label: '•', token: '0', runs: 0, legal: true },
  { label: '1', token: '1', runs: 1, legal: true },
  { label: '2', token: '2', runs: 2, legal: true },
  { label: '4', token: '4', runs: 4, legal: true },
  { label: '6', token: '6', runs: 6, legal: true },
  { label: 'W', token: 'W', runs: 0, wicket: true, legal: true },
  { label: 'WD', token: 'WD', runs: 1, legal: false },
];

const POLL_PRESETS = [
  {
    label: 'Powerplay Total?',
    q: 'Powerplay (Overs 1–6) score prediction?',
    opts: ['Under 45', '45–55', '56+ Firework'],
  },
  {
    label: 'Match Winner?',
    q: 'Who wins from here?',
    opts: ['Batting Team', 'Bowling Team'],
  },
  {
    label: 'Next Over?',
    q: 'Runs in the next over?',
    opts: ['0–6 Runs', '7–11 Runs', '12+ Runs / Wicket'],
  },
];

function incrementOvers(current: string): string {
  const [wStr, bStr] = current.split('.');
  const whole = Number.parseInt(wStr ?? '0', 10) || 0;
  const ball = Number.parseInt(bStr ?? '0', 10) || 0;
  if (ball >= 5) return `${whole + 1}.0`;
  return `${whole}.${ball + 1}`;
}

export function ModControlDrawer({
  config,
  state,
  onClose,
  onPushScore,
  onCreatePoll,
  onUpdateFeed,
}: ModControlDrawerProps) {
  const [status, setStatus] = useState<MatchStatus>(state.status);
  const [innings, setInnings] = useState<1 | 2>(state.innings);
  const [battingTeam, setBattingTeam] = useState<'A' | 'B'>(state.battingTeam);
  const [runs, setRuns] = useState(String(state.runs));
  const [wickets, setWickets] = useState(String(state.wickets));
  const [overs, setOvers] = useState(state.overs);
  const [target, setTarget] = useState(state.target ? String(state.target) : '');
  const [striker, setStriker] = useState(state.striker);
  const [nonStriker, setNonStriker] = useState(state.nonStriker);
  const [bowler, setBowler] = useState(state.bowler);
  const [toss, setToss] = useState(state.toss ?? '');
  const [powerplay, setPowerplay] = useState(state.powerplay ?? '');
  const [partnership, setPartnership] = useState(state.partnership ?? '');
  const [headline, setHeadline] = useState(state.headline);

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState('Yes, easily|No, tight finish');
  const [feedMode, setFeedMode] = useState<FeedMode>(config.feedMode);
  const [externalMatchId, setExternalMatchId] = useState(config.externalMatchId ?? '');
  const [feedStatus, setFeedStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleQuickBall(item: (typeof QUICK_BALLS)[number]) {
    setSaving(true);
    try {
      const nextRuns = (Number.parseInt(runs, 10) || 0) + item.runs;
      const nextWickets = (Number.parseInt(wickets, 10) || 0) + (item.wicket ? 1 : 0);
      const nextOvers = item.legal ? incrementOvers(overs) : overs;
      const nextBalls = [...state.recentBalls, item.token].slice(-12);

      setRuns(String(nextRuns));
      setWickets(String(nextWickets));
      setOvers(nextOvers);
      setStatus('LIVE');

      await onPushScore({
        status: 'LIVE',
        innings,
        battingTeam,
        runs: nextRuns,
        wickets: nextWickets,
        overs: nextOvers,
        target: target.trim() ? Number.parseInt(target, 10) : undefined,
        striker: striker.trim(),
        nonStriker: nonStriker.trim(),
        bowler: bowler.trim(),
        toss: toss.trim() || undefined,
        powerplay: powerplay.trim() || undefined,
        partnership: partnership.trim() || undefined,
        headline: headline.trim(),
        recentBalls: nextBalls,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleScoreSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onPushScore({
        status,
        innings,
        battingTeam,
        runs: Number.parseInt(runs, 10) || 0,
        wickets: Number.parseInt(wickets, 10) || 0,
        overs: overs.trim() || '0.0',
        target: target.trim() ? Number.parseInt(target, 10) : undefined,
        striker: striker.trim(),
        nonStriker: nonStriker.trim(),
        bowler: bowler.trim(),
        toss: toss.trim() || undefined,
        powerplay: powerplay.trim() || undefined,
        partnership: partnership.trim() || undefined,
        headline: headline.trim(),
      });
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
    <div className="rounded-2xl border border-amber-500/40 bg-slate-900 p-3.5 shadow-2xl space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
          Mod Live Control Panel
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 1-Tap Quick Ball Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
        <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-400 mb-2">
          <Zap className="h-3 w-3" />
          1-Tap Live Ball (Auto-updates Score & Overs)
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {QUICK_BALLS.map((b) => (
            <button
              key={b.token}
              type="button"
              disabled={saving}
              onClick={() => void handleQuickBall(b)}
              className={`rounded-lg border py-1.5 text-xs font-extrabold transition active:scale-95 cursor-pointer disabled:opacity-50 ${
                b.token === 'W'
                  ? 'border-rose-500/50 bg-rose-500/20 text-rose-300'
                  : b.token === '6'
                    ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                    : b.token === '4'
                      ? 'border-sky-500/50 bg-sky-500/20 text-sky-300'
                      : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={(e) => void handleScoreSubmit(e)} className="space-y-2 text-xs">
        <div className="grid grid-cols-3 gap-2">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as MatchStatus)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          >
            <option value="UPCOMING">UPCOMING</option>
            <option value="LIVE">LIVE</option>
            <option value="INNINGS_BREAK">INNINGS_BREAK</option>
            <option value="COMPLETED">COMPLETED</option>
          </select>
          <select
            value={innings}
            onChange={(e) => setInnings(Number(e.target.value) as 1 | 2)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          >
            <option value={1}>1st Inn</option>
            <option value={2}>2nd Inn</option>
          </select>
          <select
            value={battingTeam}
            onChange={(e) => setBattingTeam(e.target.value as 'A' | 'B')}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          >
            <option value="A">Team A Bat</option>
            <option value="B">Team B Bat</option>
          </select>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <input
            type="number"
            aria-label="Runs"
            value={runs}
            onChange={(e) => setRuns(e.target.value)}
            placeholder="Runs"
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="number"
            aria-label="Wickets"
            value={wickets}
            onChange={(e) => setWickets(e.target.value)}
            placeholder="Wkts"
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="text"
            aria-label="Overs"
            value={overs}
            onChange={(e) => setOvers(e.target.value)}
            placeholder="Overs"
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="number"
            aria-label="Target"
            placeholder="Target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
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
            placeholder="Non-striker (e.g. Gill 28)"
            value={nonStriker}
            onChange={(e) => setNonStriker(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="text"
            placeholder="Bowler (e.g. Bumrah 2/18)"
            value={bowler}
            onChange={(e) => setBowler(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            placeholder="Toss (e.g. IND won & bat)"
            value={toss}
            onChange={(e) => setToss(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="text"
            placeholder="PP (e.g. PP1 52/1)"
            value={powerplay}
            onChange={(e) => setPowerplay(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
          <input
            type="text"
            placeholder="P'ship (e.g. 48*(26))"
            value={partnership}
            onChange={(e) => setPartnership(e.target.value)}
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
          {saving ? 'Broadcasting...' : 'Save & Broadcast Score'}
        </button>
      </form>

      <form
        onSubmit={(e) => void handlePollSubmit(e)}
        className="border-t border-slate-800 pt-3 space-y-2 text-xs"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-slate-300 mr-1">Poll Presets:</span>
          {POLL_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setPollQuestion(p.q);
                setPollOptions(p.opts.join('|'));
              }}
              className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200 hover:border-amber-400/50 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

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

      {/* Automated Live Cricket Feed Config */}
      <div className="border-t border-slate-800 pt-3 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-bold text-sky-300">Auto Live Feed (CricAPI / Webhook)</span>
          <span className="text-[10px] text-slate-400">Syncs every 1m via Scheduler</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <select
            value={feedMode}
            onChange={(e) => setFeedMode(e.target.value as FeedMode)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          >
            <option value="MOD_CONTROL">Manual Mod</option>
            <option value="EXTERNAL_API">Auto API</option>
          </select>
          <input
            type="text"
            placeholder="External Match ID"
            value={externalMatchId}
            onChange={(e) => setExternalMatchId(e.target.value)}
            className="col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          />
        </div>
        {feedStatus && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
            {feedStatus}
          </div>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            setFeedStatus(null);
            try {
              const err = await onUpdateFeed(
                feedMode,
                externalMatchId,
                feedMode === 'EXTERNAL_API'
              );
              if (err) setFeedStatus(err);
              else if (feedMode === 'EXTERNAL_API') setFeedStatus('Synced successfully!');
            } finally {
              setSaving(false);
            }
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Save Feed &amp; Sync Now
        </button>
      </div>
    </div>
  );
}
