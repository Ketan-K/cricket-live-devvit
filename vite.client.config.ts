import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { computeRequiredRunRate, computeRunRate, oversToBalls } from './src/shared/formats';
import type { MatchSnapshot, ReactionType } from './src/shared/types';

const CACHE_FILE = resolve(__dirname, '.local-match-cache.json');

interface LocalCacheData {
  crexUrl: string;
  lastScoreSig: string;
  playerMap: Record<string, string>;
  teamAKey?: string;
  snapshot: MatchSnapshot;
}

function createLocalMockPlugin(): Plugin {
  const defaultSnapshot: MatchSnapshot = {
    config: {
      matchId: 'live-crex-match',
      title: 'Live Cricket Match Center',
      series: 'Live Series',
      format: 'T20',
      venue: '',
      teamA: { code: 'T1', name: 'Team 1', color: '#0EA5E9' },
      teamB: { code: 'T2', name: 'Team 2', color: '#6366F1' },
      squadA: [],
      squadB: [],
      feedMode: 'EXTERNAL_API',
      createdAt: Date.now(),
    },
    state: {
      status: 'UPCOMING',
      innings: 1,
      battingTeam: 'A',
      runs: 0,
      wickets: 0,
      overs: '0.0',
      runRate: '0.00',
      striker: '',
      nonStriker: '',
      bowler: '',
      recentBalls: [],
      commentary: [],
      headline: 'Connecting to live feed...',
      updatedAt: Date.now(),
    },
    momentum: [],
    polls: [],
    mvpCounts: {},
    cheers: { teamA: 0, teamB: 0 },
    reactions: { fire: 0, sixer: 0, wicket: 0, clap: 0, clutch: 0 },
    viewer: { username: 'local_mod', isMod: true },
    monetization: {
      paymentsEnabled: false,
      skus: [],
    },
  };

  let cache: LocalCacheData = {
    crexUrl:
      'https://crex.com/cricket-live-score/ind-vs-sl-1st-t20i-sri-lanka-tour-of-india-2026-match-updates-11AT',
    lastScoreSig: '',
    playerMap: {},
    snapshot: defaultSnapshot,
  };

  try {
    if (existsSync(CACHE_FILE)) {
      const saved = JSON.parse(readFileSync(CACHE_FILE, 'utf8')) as Partial<LocalCacheData>;
      if (saved.snapshot && saved.crexUrl) {
        cache = {
          crexUrl: saved.crexUrl,
          lastScoreSig: saved.lastScoreSig ?? '',
          playerMap: saved.playerMap ?? {},
          teamAKey: saved.teamAKey,
          snapshot: saved.snapshot,
        };
      }
    }
  } catch {
    // Ignore corrupt cache
  }

  function persistCache() {
    try {
      writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
    } catch {
      // Non-fatal
    }
  }

  const snapshot = cache.snapshot;
  let lastTick = 0;

  function extractMatchKey(url: string): string | null {
    const clean = url.split('?')[0]?.replace(/\/+$/, '') ?? '';
    const m = clean.match(/-([A-Za-z0-9]+)$/);
    return m?.[1] ?? null;
  }

  function mergeOverSummaries(sv3: Record<string, unknown> | undefined) {
    const byOver = new Map(snapshot.momentum.map((o) => [o.over, o]));
    for (const field of ['l', 'm', 'n'] as const) {
      const val = sv3?.[field];
      if (typeof val !== 'string' || !val.includes(':')) continue;
      const [ovStr, ballsStr] = val.split(':');
      const overNum = Number.parseInt(ovStr ?? '', 10);
      if (!Number.isFinite(overNum) || !ballsStr) continue;
      let ovRuns = 0;
      let ovWkts = 0;
      for (const tok of ballsStr.split('.')) {
        const t = tok.trim().toUpperCase();
        if (!t) continue;
        if (t === 'W') ovWkts += 1;
        else ovRuns += Number.parseInt(t, 10) || 0;
      }
      byOver.set(overNum, { over: overNum, runs: ovRuns, wickets: ovWkts });
    }
    snapshot.momentum = Array.from(byOver.values()).sort((a, b) => a.over - b.over);
  }

  async function syncFromCrex(force = false) {
    if (!force && snapshot.state.status === 'COMPLETED') return;
    if (!force && Date.now() - lastTick < 10_000) return;
    lastTick = Date.now();

    const matchKey = extractMatchKey(cache.crexUrl);
    try {
      // Step 1: Tiny 2KB heartbeat from goscorer if we already have metadata
      let sv3: Record<string, unknown> | undefined;
      if (matchKey && Object.keys(cache.playerMap).length >= 11 && !force) {
        const sv3Res = await fetch(`https://api.goscorer.com/api/v3/getSV3?key=${matchKey}`);
        if (sv3Res.ok) {
          sv3 = (await sv3Res.json()) as Record<string, unknown>;
        }
      }

      const sv3Sig = sv3 ? `${sv3.j ?? ''}|${sv3.B ?? ''}|${sv3.ms ?? ''}` : '';
      const pairKeys = typeof sv3?.p === 'string' ? sv3.p.split('.') : [];
      const bowlerKey = typeof sv3?.b === 'string' ? sv3.b : '';
      const needsPlayerMap =
        Object.keys(cache.playerMap).length < 11 ||
        (pairKeys[0] && !cache.playerMap[pairKeys[0]]) ||
        (pairKeys[1] && !cache.playerMap[pairKeys[1]]) ||
        (bowlerKey && !cache.playerMap[bowlerKey]);

      const scoreChanged = Boolean(sv3Sig && sv3Sig !== cache.lastScoreSig);

      // Step 2: Fetch full CREX SSR HTML (and /match-scorecard if playerMap < 11) when metadata missing or score changed
      if (force || needsPlayerMap || scoreChanged || !sv3) {
        const [res, scHtmlRes] = await Promise.all([
          fetch(cache.crexUrl, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
            },
          }),
          needsPlayerMap
            ? fetch(`${cache.crexUrl.replace(/\/+$/, '')}/match-scorecard`, {
                headers: {
                  'User-Agent':
                    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
                },
              }).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (scHtmlRes && scHtmlRes.ok) {
          const scHtml = await scHtmlRes.text();
          const scStateMatch = scHtml.match(/<script id="app-root-state"[^>]*>([\s\S]*?)<\/script>/i);
          if (scStateMatch?.[1]) {
            const scDecoded = JSON.parse(
              scStateMatch[1]
                .replace(/&q;/g, '"')
                .replace(/&l;/g, '<')
                .replace(/&g;/g, '>')
                .replace(/&a;/g, '&')
            ) as Record<string, unknown>;
            const hm = Object.entries(scDecoded).find(
              ([k]) => k.includes('getHomeMapData') && !k.includes('liveparsing')
            )?.[1] as { p?: Array<{ f_key?: string; n?: string }> } | undefined;
            for (const p of hm?.p ?? []) {
              if (p.f_key && p.n) cache.playerMap[p.f_key] = p.n;
            }
          }
        }
        if (res.ok) {
          const html = await res.text();
          const title = html.match(/<title>(.*?)<\/title>/i)?.[1]?.trim() ?? '';
          const stateMatch = html.match(/<script id="app-root-state"[^>]*>([\s\S]*?)<\/script>/i);
          if (stateMatch?.[1]) {
            const decoded = JSON.parse(
              stateMatch[1]
                .replace(/&q;/g, '"')
                .replace(/&l;/g, '<')
                .replace(/&g;/g, '>')
                .replace(/&a;/g, '&')
            ) as Record<string, unknown>;

            sv3 =
              (Object.entries(decoded).find(([k]) => k.includes('getSV3'))?.[1] as
                | Record<string, unknown>
                | undefined) ?? sv3;
            const mapData = Object.entries(decoded).find(([k]) =>
              k.includes('getHomeMapDataliveparsing')
            )?.[1] as
              | {
                  p?: Array<{ f_key?: string; n?: string }>;
                  t?: Array<{ f_key?: string; n?: string; sn?: string }>;
                }
              | undefined;
              const ballFeeds = Object.entries(decoded).find(([k]) =>
                k.includes('getBallFeeds')
              )?.[1] as
                | Array<{
                    o?: string;
                    c1?: string;
                    c2?: string;
                    b?: string;
                    id?: number;
                    bat_team_fkey?: string;
                    bowl_tfkey?: string;
                    pf?: string;
                    bf?: string;
                  }>
                | undefined;
            const metaData = Object.entries(decoded).find(([k]) =>
              k.includes('getMatchMetaData')
            )?.[1] as
              | Array<{ s?: number; winner_team_fkey?: string | null; v?: string }>
              | undefined;

            for (const p of mapData?.p ?? []) {
              if (p.f_key && p.n) cache.playerMap[p.f_key] = p.n;
            }

            const teams = mapData?.t ?? [];
            if (teams[0]?.n) {
              cache.teamAKey = teams[0].f_key;
              snapshot.config.teamA = {
                code: teams[0].sn || teams[0].n.slice(0, 3).toUpperCase(),
                name: teams[0].n,
                color: '#0EA5E9',
              };
            }
            if (teams[1]?.n) {
              snapshot.config.teamB = {
                code: teams[1].sn || teams[1].n.slice(0, 3).toUpperCase(),
                name: teams[1].n,
                color: '#6366F1',
              };
            }
            if (metaData?.[0]?.v) snapshot.config.venue = metaData[0].v;
            snapshot.config.title = `${snapshot.config.teamA.code} vs ${snapshot.config.teamB.code}`;
            snapshot.config.series =
              title.split('|')[1]?.replace(/\s*-\s*CREX$/, '').trim() || snapshot.config.series;

            const ms = typeof sv3?.ms === 'number' ? sv3.ms : metaData?.[0]?.s;
            const winner = metaData?.[0]?.winner_team_fkey;
            snapshot.state.status = winner ? 'COMPLETED' : ms === 0 ? 'UPCOMING' : 'LIVE';

            const batKey = ballFeeds?.[0]?.bat_team_fkey;
            if (batKey && cache.teamAKey) {
              snapshot.state.battingTeam = batKey === cache.teamAKey ? 'A' : 'B';
            }

            const batterMatches = [
              ...title.matchAll(/([A-Za-z][A-Za-z .'-]+?)\s+(\d+)\((\d+)\)/g),
            ];
            const toBatterStats = (m: RegExpMatchArray | undefined, onStrike: boolean) => {
              if (!m) return undefined;
              const r = Number.parseInt(m[2] ?? '0', 10);
              const b = Number.parseInt(m[3] ?? '0', 10);
              return {
                name: (m[1] ?? '').trim(),
                runs: r,
                balls: b,
                strikeRate: b > 0 ? ((r / b) * 100).toFixed(1) : '0.0',
                onStrike,
              };
            };
            if (batterMatches.length > 0) {
              snapshot.state.strikerStats = toBatterStats(batterMatches[0], true);
              snapshot.state.nonStrikerStats = toBatterStats(batterMatches[1], false);
              if (snapshot.state.strikerStats) {
                snapshot.state.striker = snapshot.state.strikerStats.name;
              }
              if (snapshot.state.nonStrikerStats) {
                snapshot.state.nonStriker = snapshot.state.nonStrikerStats.name;
              }
            }

            if (ballFeeds && ballFeeds.length > 0) {
              const cleanText = (raw: string) =>
                raw
                  .replace(/<[^>]*>/g, ' ')
                  .replace(/&nbsp;/gi, ' ')
                  .replace(/&s;/gi, "'")
                  .replace(/&amp;/gi, '&')
                  .replace(/&quot;/gi, '"')
                  .replace(/&#39;/gi, "'")
                  .replace(/\s+/g, ' ')
                  .trim();

              const incoming = ballFeeds
                .filter((bf) => (bf.c1 || bf.c2) && typeof bf.o === 'string' && bf.o.includes('.'))
                .map((bf, idx) => ({
                  id: String(bf.id ?? idx),
                  over: bf.o ?? '',
                  text: cleanText([bf.c1, bf.c2].filter(Boolean).join(' - ')),
                  event:
                    bf.b === '4' || bf.b === '6' || bf.b === 'W'
                      ? (bf.b as '4' | '6' | 'W')
                      : ('INFO' as const),
                }))
                .filter((c) => c.text.length > 0);

              const seen = new Set<string>();
              snapshot.state.commentary = [...incoming, ...(snapshot.state.commentary ?? [])]
                .filter((c) => {
                  if (seen.has(c.id)) return false;
                  seen.add(c.id);
                  return true;
                })
                .slice(0, 40);

              if (snapshot.state.commentary[0]?.text) {
                snapshot.state.headline = snapshot.state.commentary[0].text;
              }
            }

            const squadASet = new Set<string>();
            const squadBSet = new Set<string>();
            for (const bf of ballFeeds ?? []) {
              const pName = bf.pf ? cache.playerMap[bf.pf] : undefined;
              const bName = bf.bf ? cache.playerMap[bf.bf] : undefined;
              if (pName && bf.bat_team_fkey) {
                if (bf.bat_team_fkey === cache.teamAKey) squadASet.add(pName);
                else squadBSet.add(pName);
              }
              if (bName && bf.bowl_tfkey) {
                if (bf.bowl_tfkey === cache.teamAKey) squadASet.add(bName);
                else squadBSet.add(bName);
              }
            }
            if (squadASet.size > 0) snapshot.config.squadA = Array.from(squadASet);
            if (squadBSet.size > 0) snapshot.config.squadB = Array.from(squadBSet);
          }
        }
      }

      // Step 3: Always apply fast sv3 fields & accumulate momentum
      if (sv3) {
        const rbArr = Array.isArray(sv3.rb)
          ? (sv3.rb as Array<{
              o?: number;
              r?: number;
              i?: number;
              b?: Array<{ u?: string }>;
            }>)
          : [];
        // Step 3b: Filter recentBalls & momentum using accurate nextInnings
        const hasInn2InRb = rbArr.some((ov) => ov.i === 1);
        const prevInnings = snapshot.state.innings;
        const nextInnings: 1 | 2 = sv3.B === '2' || hasInn2InRb || prevInnings === 2 ? 2 : 1;
        if (prevInnings === 1 && nextInnings === 2 && !snapshot.state.firstInningsScore) {
          snapshot.state.firstInningsScore = `${snapshot.state.runs}/${snapshot.state.wickets} (${snapshot.state.overs} ov)`;
          snapshot.momentum = []; // Start fresh momentum chart for 2nd innings while keeping 1st innings total
        }
        snapshot.state.innings = nextInnings;

        const jRaw = typeof sv3.j === 'string' ? sv3.j : '';
        const jm = jRaw.match(/(\d+)\/(\d+)\(([\d.]+)/);
        if (jm) {
          snapshot.state.runs = Number.parseInt(jm[1], 10);
          snapshot.state.wickets = Number.parseInt(jm[2], 10);
          snapshot.state.overs = jm[3];
        }

        const maxOv = snapshot.config.format === 'T20' ? '20.0' : snapshot.config.format === 'ODI' ? '50.0' : null;
        const firstInnDone =
          snapshot.state.innings === 1 &&
          snapshot.state.status !== 'COMPLETED' &&
          ((maxOv !== null && snapshot.state.overs === maxOv) || snapshot.state.wickets >= 10);

        if (firstInnDone) {
          snapshot.state.status = 'INNINGS_BREAK';
          snapshot.state.firstInningsScore = `${snapshot.state.runs}/${snapshot.state.wickets} (${snapshot.state.overs} ov)`;
          snapshot.state.target = snapshot.state.runs + 1;
        } else if (snapshot.state.innings === 1) {
          snapshot.state.firstInningsScore = undefined;
          snapshot.state.target = undefined;
        }

        const pshipRaw = typeof sv3.R === 'string' ? sv3.R.split('+')[0] : '';
        snapshot.state.partnership = pshipRaw ? `${pshipRaw}*` : snapshot.state.partnership;
        snapshot.state.runRate = computeRunRate(snapshot.state.runs, snapshot.state.overs);
        snapshot.state.requiredRunRate = computeRequiredRunRate(
          snapshot.state.target,
          snapshot.state.runs,
          snapshot.state.overs,
          snapshot.config.format
        );

        const pKeys = typeof sv3.p === 'string' ? sv3.p.split('.') : [];
        if (pKeys[0] && cache.playerMap[pKeys[0]]) {
          snapshot.state.striker = cache.playerMap[pKeys[0]]!;
        }
        if (pKeys[1] && cache.playerMap[pKeys[1]]) {
          snapshot.state.nonStriker = cache.playerMap[pKeys[1]]!;
        }
        const bKey = typeof sv3.b === 'string' ? sv3.b : '';
        if (bKey && cache.playerMap[bKey]) {
          snapshot.state.bowler = cache.playerMap[bKey]!;
        }

        const cRaw = typeof sv3.c === 'string' ? sv3.c.split('.') : [];
        if (cRaw.length >= 3) {
          const bRuns = Number.parseInt(cRaw[0] ?? '0', 10) || 0;
          const bBalls = Number.parseInt(cRaw[1] ?? '0', 10) || 0;
          const bWkts = Number.parseInt(cRaw[2] ?? '0', 10) || 0;
          snapshot.state.bowlerStats = {
            name: snapshot.state.bowler,
            overs: `${Math.floor(bBalls / 6)}.${bBalls % 6}`,
            runs: bRuns,
            wickets: bWkts,
            economy: bBalls > 0 ? ((bRuns / bBalls) * 6).toFixed(2) : '0.00',
          };
        }

        // Step 3b: Filter recentBalls & momentum using accurate nextInnings

        if (rbArr.length > 0) {
          const currentInnIdx = snapshot.state.innings === 2 ? 1 : 0;
          const innOvers = rbArr.filter((ov) => (ov.i ?? 0) === currentInnIdx);

          if (innOvers.length > 0) {
            snapshot.momentum = innOvers
              .filter((ov) => typeof ov.o === 'number')
              .map((ov) => ({
                over: ov.o!,
                runs: ov.r ?? 0,
                wickets: (ov.b ?? []).filter(
                  (ball) => (ball.u ?? '').trim().toLowerCase() === 'w'
                ).length,
              }))
              .sort((a, b) => a.over - b.over);

            snapshot.state.recentBalls = innOvers
              .slice(-2)
              .flatMap((ov) => (ov.b ?? []).map((ball) => (ball.u ?? '0').trim().toUpperCase()))
              .filter(Boolean)
              .slice(-12);
          } else if (snapshot.state.innings === 2) {
            // Do not leak 1st-innings balls/momentum into 2nd innings; derive from commentary if available
            const inn2Balls = (snapshot.state.commentary ?? [])
              .filter((c) => c.over.includes('.'))
              .slice(0, 12)
              .reverse()
              .map((c) => (c.event && c.event !== 'INFO' ? c.event : '•'));
            snapshot.state.recentBalls = inn2Balls;
            snapshot.momentum = [];
          }
        }
        cache.lastScoreSig = `${sv3.j ?? ''}|${sv3.B ?? ''}|${sv3.ms ?? ''}`;

        // Step 4: Fetch getSC4 full scorecard when scorecards missing or score changed (or during innings break / 2nd innings)
        if (
          matchKey &&
          (!snapshot.state.scorecards ||
            scoreChanged ||
            force ||
            snapshot.state.status === 'INNINGS_BREAK' ||
            snapshot.state.innings === 2)
        ) {
          try {
            const sc4Res = await fetch(`https://api.goscorer.com/api/v3/getSC4?key=${matchKey}`);
            if (sc4Res.ok) {
              const sc4 = (await sc4Res.json()) as Array<{
                c?: string;
                d?: string;
                e?: string;
                a?: string[];
                b?: string[];
              }>;
              const builtCards = [];
              for (let idx = 0; idx < sc4.length; idx++) {
                const inn = sc4[idx]!;
                const isTeamA = inn.c === cache.teamAKey;
                const teamInfo = isTeamA ? snapshot.config.teamA : snapshot.config.teamB;
                const teamSquad: string[] = [];

                const batters = [];
                const didNotBat: string[] = [];
                const fow: Array<{ wicket: number; score: string; batter: string; over: string }> = [];

                for (const bEntry of inn.b ?? []) {
                  const mainPart = bEntry.split('/')[0] ?? '';
                  const parts = mainPart.split('.');
                  const pKey = parts[0] ?? '';
                  const pName = cache.playerMap[pKey] || pKey;
                  if (pName) teamSquad.push(pName);

                  if (parts.length < 5) {
                    if (pName) didNotBat.push(pName);
                    continue;
                  }
                  const r = Number.parseInt(parts[1] ?? '0', 10) || 0;
                  const b = Number.parseInt(parts[2] ?? '0', 10) || 0;
                  const fours = Number.parseInt(parts[3] ?? '0', 10) || 0;
                  const sixes = Number.parseInt(parts[4] ?? '0', 10) || 0;
                  const isOut = parts.length >= 8;
                  const bowlerP = parts[8] ? cache.playerMap[parts[8]] || parts[8] : undefined;
                  const fielderP = parts[9] ? cache.playerMap[parts[9]] || parts[9] : undefined;
                  let dismissal: string | undefined;
                  if (isOut) {
                    const dType = parts[7];
                    if (dType === '1') dismissal = `b ${bowlerP ?? ''}`.trim();
                    else if (dType === '2') {
                      dismissal = fielderP ? `c ${fielderP} b ${bowlerP ?? ''}` : `c & b ${bowlerP ?? ''}`;
                    } else if (dType === '3') dismissal = `lbw b ${bowlerP ?? ''}`.trim();
                    else dismissal = bowlerP ? `out b ${bowlerP}` : 'out';

                    if (parts[5]) {
                      const fScore = Number.parseInt(parts[5], 10) || 0;
                      const fBalls = parts[6] ? Number.parseInt(parts[6], 10) || 0 : 0;
                      const maxBalls = snapshot.config.format === 'T20' ? 120 : snapshot.config.format === 'ODI' ? 300 : 9999;
                      fow.push({
                        wicket: fScore, // temporary sort key; re-numbered below
                        score: String(fScore),
                        batter: pName,
                        over:
                          fBalls > 0 && fBalls <= maxBalls
                            ? `${Math.floor(fBalls / 6)}.${fBalls % 6}`
                            : '',
                      });
                    }
                  }

                  batters.push({
                    name: pName,
                    runs: r,
                    balls: b,
                    fours,
                    sixes,
                    strikeRate: b > 0 ? ((r / b) * 100).toFixed(1) : '0.0',
                    ...(dismissal ? { dismissal } : {}),
                    onStrike: pName === snapshot.state.striker,
                  });
                }

                if (teamSquad.length > 0) {
                  if (isTeamA) snapshot.config.squadA = teamSquad;
                  else snapshot.config.squadB = teamSquad;
                }

                const bowlers = (inn.a ?? []).map((aEntry) => {
                  const ap = aEntry.split('.');
                  const bwKey = ap[0] ?? '';
                  const bwName = cache.playerMap[bwKey] || bwKey;
                  const bwRuns = Number.parseInt(ap[1] ?? '0', 10) || 0;
                  const bwBalls = Number.parseInt(ap[2] ?? '0', 10) || 0;
                  const bwMaidens = Number.parseInt(ap[3] ?? '0', 10) || 0;
                  const bwWkts = Number.parseInt(ap[4] ?? '0', 10) || 0;
                  return {
                    name: bwName,
                    overs: `${Math.floor(bwBalls / 6)}.${bwBalls % 6}`,
                    maidens: bwMaidens,
                    runs: bwRuns,
                    wickets: bwWkts,
                    economy: bwBalls > 0 ? ((bwRuns / bwBalls) * 6).toFixed(2) : '0.00',
                  };
                });

                const dm = (inn.d ?? '').match(/(\d+\/\d+)\((\d+)/);
                const totalStr = dm?.[1] ?? '0/0';
                const totalBalls = dm?.[2] ? Number.parseInt(dm[2], 10) : 0;
                const oversStr = `${Math.floor(totalBalls / 6)}.${totalBalls % 6}`;

                fow.sort((a, b) => a.wicket - b.wicket);
                const sortedFow = fow.map((item, fIdx) => ({
                  ...item,
                  wicket: fIdx + 1,
                  score: `${item.score}/${fIdx + 1}`,
                }));

                const ep = (inn.e ?? '').split('.').map((n) => Number.parseInt(n, 10) || 0);
                const extPartsSum = (ep[0] ?? 0) + (ep[1] ?? 0) + (ep[2] ?? 0) + (ep[3] ?? 0) + (ep[4] ?? 0);
                const extrasStr =
                  ep.length >= 4 && extPartsSum > 0
                    ? `${extPartsSum} (b ${ep[0] ?? 0}, lb ${ep[1] ?? 0}, wd ${ep[2] ?? 0}, nb ${ep[3] ?? 0})`
                    : undefined;

                if (batters.length > 0 || bowlers.length > 0) {
                  builtCards.push({
                    innings: (idx === 0 ? 1 : 2) as 1 | 2,
                    teamCode: teamInfo.code,
                    teamName: teamInfo.name,
                    total: totalStr,
                    overs: oversStr,
                    ...(extrasStr ? { extras: extrasStr } : {}),
                    batters,
                    bowlers,
                    ...(sortedFow.length > 0 ? { fallOfWickets: sortedFow } : {}),
                    ...(didNotBat.length > 0 ? { didNotBat } : {}),
                  });
                }
              }
              if (builtCards.length > 0) {
                snapshot.state.scorecards = builtCards;
              }

              // If sc4[1].d exists, 2nd innings is LIVE — override stale sv3.j 1st-innings score!
              const inn1 = sc4[0];
              const inn2 = sc4[1];
              if (inn1?.d && inn2?.d) {
                const m1 = inn1.d.match(/(\d+)\/(\d+)\((\d+)/);
                const m2 = inn2.d.match(/(\d+)\/(\d+)\((\d+)/);
                if (m1) {
                  const r1 = Number.parseInt(m1[1], 10);
                  const w1 = Number.parseInt(m1[2], 10);
                  const b1 = Number.parseInt(m1[3], 10);
                  snapshot.state.firstInningsScore = `${r1}/${w1} (${Math.floor(b1 / 6)}.${b1 % 6} ov)`;
                  snapshot.state.target = r1 + 1;
                }
                if (m2) {
                  const r2 = Number.parseInt(m2[1], 10);
                  const w2 = Number.parseInt(m2[2], 10);
                  const b2 = Number.parseInt(m2[3], 10);
                  snapshot.state.innings = 2;
                  snapshot.state.status = 'LIVE';
                  snapshot.state.battingTeam = inn2.c === cache.teamAKey ? 'A' : 'B';
                  snapshot.state.runs = r2;
                  snapshot.state.wickets = w2;
                  snapshot.state.overs = `${Math.floor(b2 / 6)}.${b2 % 6}`;
                  snapshot.state.runRate = computeRunRate(r2, snapshot.state.overs);
                  snapshot.state.requiredRunRate = computeRequiredRunRate(
                    snapshot.state.target,
                    r2,
                    snapshot.state.overs,
                    snapshot.config.format
                  );
                }
              }
            }
          } catch {
            // Keep existing scorecards on error
          }
        }
      }

      snapshot.state.updatedAt = Date.now();
      persistCache();
    } catch {
      // Keep persisted snapshot on transient network errors
    }
  }

  return {
    name: 'creasepulse-local-mock',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();

        const readBody = () =>
          new Promise<Record<string, unknown>>((resolveBody) => {
            let raw = '';
            req.on('data', (chunk) => {
              raw += chunk;
            });
            req.on('end', () => {
              try {
                resolveBody(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
              } catch {
                resolveBody({});
              }
            });
          });

        const sendJson = (data: unknown) => {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        };

        if (req.url.startsWith('/api/match/snapshot') && req.method === 'GET') {
          return sendJson(snapshot);
        }
        if (req.url === '/api/match/poll/vote' && req.method === 'POST') {
          const body = await readBody();
          const poll = snapshot.polls.find((p) => p.pollId === body.pollId);
          if (poll && typeof body.optionId === 'string') {
            if (poll.userVote && poll.counts[poll.userVote]) {
              poll.counts[poll.userVote] = Math.max(0, poll.counts[poll.userVote] - 1);
            }
            poll.counts[body.optionId] = (poll.counts[body.optionId] ?? 0) + 1;
            poll.userVote = body.optionId;
            persistCache();
            return sendJson({ counts: poll.counts });
          }
          return sendJson({ counts: {} });
        }
        if (req.url === '/api/match/dugout/cheer' && req.method === 'POST') {
          const body = await readBody();
          if (body.side === 'A') snapshot.cheers.teamA += 1;
          else snapshot.cheers.teamB += 1;
          persistCache();
          return sendJson({ cheers: snapshot.cheers });
        }
        if (req.url === '/api/match/dugout/react' && req.method === 'POST') {
          const body = await readBody();
          const r = body.reaction as ReactionType;
          if (r && r in snapshot.reactions) {
            snapshot.reactions[r] += 1;
            persistCache();
          }
          return sendJson({ reactions: snapshot.reactions });
        }
        if (req.url === '/api/match/mvp/vote' && req.method === 'POST') {
          const body = await readBody();
          if (typeof body.playerName === 'string') {
            snapshot.mvpCounts[body.playerName] = (snapshot.mvpCounts[body.playerName] ?? 0) + 1;
            snapshot.userMvpVote = body.playerName;
            persistCache();
          }
          return sendJson({ counts: snapshot.mvpCounts });
        }
        if (req.url === '/api/mod/score' && req.method === 'POST') {
          const body = await readBody();
          const rawPatch = (body.patch ?? {}) as Partial<typeof snapshot.state> & {
            squadA?: string[];
            squadB?: string[];
          };
          const { squadA: nextSquadA, squadB: nextSquadB, ...patch } = rawPatch;

          if (Array.isArray(nextSquadA) && nextSquadA.length > 0) {
            snapshot.config.squadA = Array.from(
              new Set([...(snapshot.config.squadA ?? []), ...nextSquadA])
            );
          }
          if (Array.isArray(nextSquadB) && nextSquadB.length > 0) {
            snapshot.config.squadB = Array.from(
              new Set([...(snapshot.config.squadB ?? []), ...nextSquadB])
            );
          }

          if (Object.keys(snapshot.mvpCounts).length === 0) {
            snapshot.userMvpVote = undefined;
          }

          if (Array.isArray(patch.commentary) && patch.commentary.length > 0) {
            const seen = new Set<string>();
            patch.commentary = [...patch.commentary, ...(snapshot.state.commentary ?? [])]
              .filter((c) => {
                if (!c?.id || seen.has(c.id)) return false;
                seen.add(c.id);
                return true;
              })
              .slice(0, 40);
          }

          if (Array.isArray(patch.momentum) && patch.momentum.length > 0) {
            const byKey = new Map(
              snapshot.momentum.map((o) => [`${o.innings ?? 1}:${o.over}`, o])
            );
            for (const ov of patch.momentum) {
              byKey.set(`${ov.innings ?? patch.innings ?? snapshot.state.innings}:${ov.over}`, ov);
            }
            snapshot.momentum = Array.from(byKey.values()).sort(
              (a, b) => (a.innings ?? 1) - (b.innings ?? 1) || a.over - b.over
            );
          }

          snapshot.state = { ...snapshot.state, ...patch, updatedAt: Date.now() };
          snapshot.state.ballsBowled = oversToBalls(snapshot.state.overs);
          snapshot.state.runRate = computeRunRate(snapshot.state.runs, snapshot.state.overs);
          snapshot.state.requiredRunRate = computeRequiredRunRate(
            snapshot.state.target,
            snapshot.state.runs,
            snapshot.state.overs,
            snapshot.config.format
          );
          persistCache();
          return sendJson({ state: snapshot.state, momentum: snapshot.momentum });
        }
        if (req.url === '/api/mod/poll/create' && req.method === 'POST') {
          const body = await readBody();
          const opts = Array.isArray(body.options) ? body.options : ['Yes', 'No'];
          const poll = {
            pollId: `poll-${Date.now()}`,
            question: String(body.question ?? 'Live Poll'),
            options: opts.map((label, idx) => ({ id: `opt-${idx}`, label: String(label) })),
            status: 'OPEN' as const,
            createdAt: Date.now(),
            counts: Object.fromEntries(opts.map((_, idx) => [`opt-${idx}`, 0])),
          };
          snapshot.polls.unshift(poll);
          persistCache();
          return sendJson({ poll });
        }
        if (req.url?.startsWith('/api/mod/matches') && req.method === 'GET') {
          const urlObj = new URL(req.url, 'http://localhost');
          const q = (urlObj.searchParams.get('q') ?? '').trim().toLowerCase();
          const envText = existsSync(resolve(__dirname, '.env'))
            ? readFileSync(resolve(__dirname, '.env'), 'utf8')
            : '';
          const envBase =
            process.env.CRICAPI_BASE_URL ||
            envText.match(/^CRICAPI_BASE_URL=(.+)$/m)?.[1]?.trim() ||
            'https://api.cricapi.com/v1';
          const apiKey =
            process.env.CRICAPI_KEY ||
            process.env.BIGBALLS_API_KEY ||
            envText.match(/^(?:CRICAPI_KEY|BIGBALLS_API_KEY)=(.+)$/m)?.[1]?.trim();
          if (!apiKey) {
            return sendJson({ matches: [] });
          }

          if (envBase.includes('cricapi.com')) {
            type CricItem = {
              id?: string;
              name?: string;
              status?: string;
              date?: string;
              matchStarted?: boolean;
              matchEnded?: boolean;
            };
            const [curRes, matRes] = await Promise.all([
              fetch(
                `${envBase.replace(/\/$/, '')}/currentMatches?apikey=${encodeURIComponent(apiKey)}&offset=0`
              ).catch(() => null),
              fetch(
                `${envBase.replace(/\/$/, '')}/matches?apikey=${encodeURIComponent(apiKey)}&offset=0`
              ).catch(() => null),
            ]);
            const combined: CricItem[] = [];
            const seen = new Set<string>();
            for (const r of [curRes, matRes]) {
              if (!r?.ok) continue;
              const j = (await r.json()) as { data?: CricItem[] };
              for (const m of j.data ?? []) {
                if (m.id && m.name && !seen.has(m.id)) {
                  seen.add(m.id);
                  combined.push(m);
                }
              }
            }
            let matches = combined.map((m) => {
              const st = m.matchEnded ? 'FINISHED' : m.matchStarted ? 'LIVE' : 'SCHEDULED';
              const dateStr = m.date ? ` (${m.date})` : '';
              return {
                id: m.id!,
                label: `${m.name}${dateStr} · ${st} (${m.status ?? ''})`,
                status: st,
              };
            });
            if (q) {
              const TEAM_ALIASES: Record<string, string> = {
                ind: 'india',
                sl: 'sri lanka',
                aus: 'australia',
                eng: 'england',
                sa: 'south africa',
                nz: 'new zealand',
                pak: 'pakistan',
                ban: 'bangladesh',
                wi: 'west indies',
                afg: 'afghanistan',
              };
              const term = TEAM_ALIASES[q] ?? q;
              matches = matches.filter(
                (m) => m.label.toLowerCase().includes(q) || m.label.toLowerCase().includes(term)
              );
              if (matches.length === 0) {
                const sRes = await fetch(
                  `${envBase.replace(/\/$/, '')}/series?apikey=${encodeURIComponent(apiKey)}&offset=0&search=${encodeURIComponent(term)}`
                ).catch(() => null);
                if (sRes?.ok) {
                  const sJson = (await sRes.json()) as {
                    data?: Array<{ id?: string; name?: string; startDate?: string }>;
                  };
                  const topSeries = (sJson.data ?? [])
                    .filter((s) => s.id && s.name)
                    .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))
                    .slice(0, 3);
                  const infoRes = await Promise.all(
                    topSeries.map((s) =>
                      fetch(
                        `${envBase.replace(/\/$/, '')}/series_info?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(s.id!)}`
                      ).catch(() => null)
                    )
                  );
                  for (const ir of infoRes) {
                    if (!ir?.ok) continue;
                    const ij = (await ir.json()) as {
                      data?: {
                        matchList?: Array<{
                          id?: string;
                          name?: string;
                          status?: string;
                          date?: string;
                          matchStarted?: boolean;
                          matchEnded?: boolean;
                        }>;
                      };
                    };
                    for (const m of ij.data?.matchList ?? []) {
                      if (!m.id || !m.name) continue;
                      const st = m.matchEnded ? 'FINISHED' : m.matchStarted ? 'LIVE' : 'SCHEDULED';
                      const dateStr = m.date ? ` (${m.date})` : '';
                      matches.push({
                        id: m.id,
                        label: `${m.name}${dateStr} · ${st} (${m.status ?? ''})`,
                        status: st,
                      });
                    }
                  }
                }
              }
            }
            return sendJson({ matches });
          }

          const today = new Date().toISOString().slice(0, 10);
          const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
          const [todayRes, ydayRes, recentRes] = await Promise.all([
            fetch(
              `https://api.bigballsdata.com/v1/cricket/matches?date=${today}&tz=Asia/Kolkata&limit=35`,
              { headers: { 'x-api-key': apiKey } }
            ).catch(() => null),
            fetch(
              `https://api.bigballsdata.com/v1/cricket/matches?date=${yesterday}&tz=Asia/Kolkata&limit=25`,
              { headers: { 'x-api-key': apiKey } }
            ).catch(() => null),
            fetch(`https://api.bigballsdata.com/v1/cricket/matches?limit=25`, {
              headers: { 'x-api-key': apiKey },
            }).catch(() => null),
          ]);
          type BBMatch = {
            id?: string;
            league?: string;
            status?: string;
            kickoff_utc?: string;
            home?: { name?: string; short_name?: string | null } | null;
            away?: { name?: string; short_name?: string | null } | null;
          };
          const combined: BBMatch[] = [];
          const seen = new Set<string>();
          for (const r of [todayRes, ydayRes, recentRes]) {
            if (!r?.ok) continue;
            const j = (await r.json()) as { data?: BBMatch[] };
            for (const m of j.data ?? []) {
              if (m.id && !seen.has(m.id)) {
                seen.add(m.id);
                combined.push(m);
              }
            }
          }
          let matches = combined
            .filter((m) => m.id && m.home?.name && m.away?.name)
            .map((m) => {
              const homeName = m.home!.name!;
              const awayName = m.away!.name!;
              const dateStr = m.kickoff_utc ? m.kickoff_utc.slice(0, 10) : '';
              const st = (m.status ?? 'scheduled').toUpperCase();
              return {
                id: m.id!,
                label: `${homeName} vs ${awayName} (${dateStr}) · ${st} — ${m.league ?? 'Cricket'}`,
                status: st,
              };
            });
          if (q) {
            matches = matches.filter((m) => m.label.toLowerCase().includes(q));
          }
          return sendJson({ matches });
        }
        if (req.url === '/api/mod/feed' && req.method === 'POST') {
          const body = await readBody();
          if (typeof body.externalMatchId === 'string' && body.externalMatchId.trim()) {
            const raw = body.externalMatchId.trim();
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
            snapshot.config.externalMatchId = raw;
            if (isUuid && body.feedMode === 'EXTERNAL_API') {
              const envText = existsSync(resolve(__dirname, '.env'))
                ? readFileSync(resolve(__dirname, '.env'), 'utf8')
                : '';
              const envBase =
                process.env.CRICAPI_BASE_URL ||
                envText.match(/^CRICAPI_BASE_URL=(.+)$/m)?.[1]?.trim() ||
                'https://api.cricapi.com/v1';
              const apiKey =
                process.env.CRICAPI_KEY ||
                process.env.BIGBALLS_API_KEY ||
                envText.match(/^(?:CRICAPI_KEY|BIGBALLS_API_KEY)=(.+)$/m)?.[1]?.trim();
              if (!apiKey) {
                res.statusCode = 400;
                return sendJson({ error: 'Missing CRICAPI_KEY or BIGBALLS_API_KEY in .env' });
              }
              if (envBase.includes('cricapi.com')) {
                const cRes = await fetch(
                  `${envBase.replace(/\/$/, '')}/match_scorecard?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(raw)}`
                );
                const cJson = (await cRes.json()) as {
                  status?: string;
                  reason?: string;
                  data?: {
                    name?: string;
                    matchType?: string;
                    status?: string;
                    venue?: string;
                    tossWinner?: string;
                    tossChoice?: string;
                    matchWinner?: string;
                    matchStarted?: boolean;
                    matchEnded?: boolean;
                    teams?: string[];
                    score?: Array<{ r?: number; w?: number; o?: number; inning?: string }>;
                    scorecard?: Array<{
                      inning?: string;
                      batting?: Array<{
                        batsman?: { name?: string };
                        dismissal?: string;
                        'dismissal-text'?: string;
                        r?: number;
                        b?: number;
                        '4s'?: number;
                        '6s'?: number;
                        sr?: number;
                      }>;
                      bowling?: Array<{
                        bowler?: { name?: string };
                        o?: number;
                        m?: number;
                        r?: number;
                        w?: number;
                        eco?: number;
                      }>;
                      extras?: { r?: number; b?: number; lb?: number; w?: number; nb?: number };
                      totals?: { R?: number; O?: number; W?: number };
                    }>;
                  };
                };
                if (!cRes.ok || cJson.status === 'failure' || !cJson.data) {
                  res.statusCode = cRes.status || 502;
                  return sendJson({ error: cJson.reason ?? `CricAPI HTTP ${cRes.status}` });
                }
                const d = cJson.data;
                const scores = Array.isArray(d.score) ? d.score : [];
                const latest = scores[scores.length - 1];
                const first = scores[0];
                const tA = d.teams?.[0] ?? 'Team A';
                const tB = d.teams?.[1] ?? 'Team B';
                const toCode = (n: string) => {
                  const words = n.trim().split(/\s+/).filter(Boolean);
                  if (words.length >= 2) {
                    return words.map((w) => w[0]).join('').toUpperCase().slice(0, 4);
                  }
                  return n.trim().slice(0, 3).toUpperCase() || 'TM';
                };
                const codeA = toCode(tA);
                const codeB = toCode(tB);
                snapshot.config.teamA = { ...snapshot.config.teamA, name: tA, code: codeA };
                snapshot.config.teamB = { ...snapshot.config.teamB, name: tB, code: codeB };
                snapshot.config.title = d.name ?? `${tA} vs ${tB}`;
                snapshot.config.venue = d.venue ?? snapshot.config.venue;
                snapshot.config.format =
                  d.matchType?.toUpperCase() === 'ODI'
                    ? 'ODI'
                    : d.matchType?.toUpperCase() === 'TEST'
                      ? 'TEST'
                      : 'T20';
                snapshot.config.series = d.name?.split(',').slice(1).join(',').trim() || 'Cricket';
                snapshot.mvpCounts = {};

                const scorecards = (d.scorecard ?? []).map((inn, idx) => {
                  const innLabel = (inn.inning ?? '').toLowerCase();
                  const isTeamB =
                    innLabel.includes(tB.toLowerCase()) || innLabel.includes(codeB.toLowerCase());
                  const matchedScore = scores[idx];
                  const totalR = matchedScore?.r ?? inn.totals?.R ?? 0;
                  const totalW = matchedScore?.w ?? inn.totals?.W ?? 0;
                  const totalO = String(matchedScore?.o ?? inn.totals?.O ?? '0.0');
                  return {
                    innings: idx + 1,
                    teamCode: isTeamB ? codeB : codeA,
                    teamName: isTeamB ? tB : tA,
                    total: `${totalR}/${totalW}`,
                    overs: totalO,
                    extras:
                      inn.extras && typeof inn.extras.r === 'number'
                        ? `${inn.extras.r} (b ${inn.extras.b ?? 0}, lb ${inn.extras.lb ?? 0}, wd ${inn.extras.w ?? 0}, nb ${inn.extras.nb ?? 0})`
                        : undefined,
                    batters: (inn.batting ?? []).map((b) => ({
                      name: b.batsman?.name ?? 'Batter',
                      runs: b.r ?? 0,
                      balls: b.b ?? 0,
                      fours: b['4s'] ?? 0,
                      sixes: b['6s'] ?? 0,
                      strikeRate: typeof b.sr === 'number' ? b.sr.toFixed(1) : undefined,
                      dismissal: b['dismissal-text'] || b.dismissal || 'not out',
                    })),
                    bowlers: (inn.bowling ?? []).map((bw) => ({
                      name: bw.bowler?.name ?? 'Bowler',
                      overs: String(bw.o ?? '0'),
                      maidens: bw.m ?? 0,
                      runs: bw.r ?? 0,
                      wickets: bw.w ?? 0,
                      economy: typeof bw.eco === 'number' ? bw.eco.toFixed(2) : undefined,
                    })),
                  };
                });

                const cardA = scorecards.find((c) => c.teamCode === codeA);
                const cardB = scorecards.find((c) => c.teamCode === codeB);
                const uniq = (arr: string[]) => Array.from(new Set(arr.filter(Boolean)));
                snapshot.config.squadA = uniq([
                  ...(cardA?.batters ?? []).map((b) => b.name),
                  ...(cardB?.bowlers ?? []).map((b) => b.name),
                ]);
                snapshot.config.squadB = uniq([
                  ...(cardB?.batters ?? []).map((b) => b.name),
                  ...(cardA?.bowlers ?? []).map((b) => b.name),
                ]);

                const latestCard = scorecards[scorecards.length - 1];
                const notOut = (latestCard?.batters ?? []).filter(
                  (b) =>
                    !b.dismissal ||
                    b.dismissal.toLowerCase() === 'not out' ||
                    b.dismissal.toLowerCase() === 'batting'
                );
                const strikerStats = notOut[0];
                const nonStrikerStats = notOut[1];
                const bowlerStats = latestCard?.bowlers[latestCard.bowlers.length - 1];

                const isDone = Boolean(d.matchEnded || d.matchWinner);
                const runs = typeof latest?.r === 'number' ? latest.r : 0;
                const wickets = typeof latest?.w === 'number' ? latest.w : 0;
                const overs = typeof latest?.o === 'number' ? String(latest.o) : '0.0';
                const innings = Math.min(4, Math.max(1, scores.length || 1));
                const target =
                  innings === 2 && typeof first?.r === 'number' ? first.r + 1 : undefined;
                snapshot.state = {
                  ...snapshot.state,
                  status: isDone ? 'COMPLETED' : d.matchStarted || scores.length > 0 ? 'LIVE' : 'UPCOMING',
                  innings,
                  battingTeam: (latest?.inning ?? '').toLowerCase().includes(tB.toLowerCase())
                    ? 'B'
                    : 'A',
                  runs,
                  wickets,
                  overs,
                  runRate: computeRunRate(runs, overs),
                  requiredRunRate: computeRequiredRunRate(
                    target,
                    runs,
                    overs,
                    snapshot.config.format
                  ),
                  target,
                  firstInningsScore:
                    innings >= 2 && typeof first?.r === 'number'
                      ? `${first.r}/${first.w ?? 0} (${first.o ?? 0} ov)`
                      : undefined,
                  resultText: isDone ? d.status : undefined,
                  headline: d.status ?? snapshot.config.title,
                  toss:
                    d.tossWinner && d.tossChoice
                      ? `${d.tossWinner} won toss & ${d.tossChoice}`
                      : undefined,
                  scorecards,
                  commentary: [],
                  recentBalls: [],
                  recentBallEvents: [],
                  inningsSummaries: [],
                  striker: strikerStats?.name ?? '',
                  nonStriker: nonStrikerStats?.name ?? '',
                  bowler: bowlerStats?.name ?? '',
                  strikerStats,
                  nonStrikerStats,
                  bowlerStats,
                  powerplay: undefined,
                  partnership: undefined,
                  updatedAt: Date.now(),
                };
                snapshot.momentum = [];
                persistCache();
                return sendJson({ config: snapshot.config, syncedState: snapshot.state });
              }
              const [bbRes, matchRes] = await Promise.all([
                fetch(
                  `https://api.bigballsdata.com/v1/cricket/matches/${encodeURIComponent(raw)}/state`,
                  { headers: { 'x-api-key': apiKey } }
                ),
                fetch(
                  `https://api.bigballsdata.com/v1/cricket/matches/${encodeURIComponent(raw)}`,
                  { headers: { 'x-api-key': apiKey } }
                ).catch(() => null),
              ]);
              const bbJson = (await bbRes.json()) as {
                data?: {
                  state?: {
                    innings_number?: number;
                    batting_team?: { name?: string | null } | null;
                    overs_bowled?: number;
                    runs_scored?: number;
                    wickets_fallen?: number;
                    target?: number | null;
                    dls_target?: number | null;
                    required_run_rate?: number | null;
                    result_method?: string | null;
                  } | null;
                };
                error?: { message?: string };
              };
              if (!bbRes.ok || bbJson.error) {
                res.statusCode = bbRes.status || 502;
                return sendJson({ error: bbJson.error?.message ?? `BigBalls HTTP ${bbRes.status}` });
              }
              if (matchRes?.ok) {
                const mJson = (await matchRes.json()) as {
                  data?: {
                    league?: string;
                    home?: { name?: string; short_name?: string | null } | null;
                    away?: { name?: string; short_name?: string | null } | null;
                  };
                };
                const md = mJson.data;
                if (md?.home?.name && md?.away?.name) {
                  const toCode = (n: string, s?: string | null) =>
                    s?.trim().toUpperCase().slice(0, 4) ||
                    n
                      .split(/\s+/)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 4) ||
                    'TM';
                  snapshot.config.teamA = {
                    ...snapshot.config.teamA,
                    name: md.home.name,
                    code: toCode(md.home.name, md.home.short_name),
                  };
                  snapshot.config.teamB = {
                    ...snapshot.config.teamB,
                    name: md.away.name,
                    code: toCode(md.away.name, md.away.short_name),
                  };
                  snapshot.config.title = `${md.home.name} vs ${md.away.name}`;
                  snapshot.config.series = md.league ?? snapshot.config.series;
                }
              }
              snapshot.state.scorecards = [];
              snapshot.state.commentary = [];
              snapshot.state.firstInningsScore = undefined;
              snapshot.state.resultText = undefined;
              snapshot.momentum = [];
              const st = bbJson.data?.state;
              if (st) {
                const innings = Math.min(4, Math.max(1, Number(st.innings_number) || 1));
                const teamName = (st.batting_team?.name ?? '').toLowerCase();
                const battingTeam: 'A' | 'B' =
                  teamName &&
                  (teamName.includes(snapshot.config.teamB.name.toLowerCase()) ||
                    teamName.includes(snapshot.config.teamB.code.toLowerCase()))
                    ? 'B'
                    : 'A';
                const runs = typeof st.runs_scored === 'number' ? st.runs_scored : 0;
                const wickets = typeof st.wickets_fallen === 'number' ? st.wickets_fallen : 0;
                const overs = typeof st.overs_bowled === 'number' ? String(st.overs_bowled) : '0.0';
                const target =
                  typeof st.dls_target === 'number'
                    ? st.dls_target
                    : typeof st.target === 'number'
                      ? st.target
                      : undefined;
                const isCompletedChase =
                  innings === 2 && Boolean(target && target > 0 && runs >= target);
                snapshot.state = {
                  ...snapshot.state,
                  status: isCompletedChase ? 'COMPLETED' : 'LIVE',
                  innings,
                  battingTeam,
                  runs,
                  wickets,
                  overs,
                  runRate: computeRunRate(runs, overs),
                  requiredRunRate: computeRequiredRunRate(
                    target,
                    runs,
                    overs,
                    snapshot.config.format
                  ),
                  ...(target ? { target } : { target: undefined }),
                  firstInningsScore: target ? `${target - 1}` : undefined,
                  striker: undefined,
                  nonStriker: undefined,
                  bowler: undefined,
                  strikerStats: undefined,
                  nonStrikerStats: undefined,
                  bowlerStats: undefined,
                  recentBalls: [],
                  recentBallEvents: [],
                  inningsSummaries: [],
                  powerplay: undefined,
                  partnership: undefined,
                  toss: undefined,
                  headline:
                    target && st.result_method
                      ? `Target ${target} (${st.result_method})`
                      : typeof st.required_run_rate === 'number'
                        ? `RRR ${st.required_run_rate.toFixed(2)}`
                        : `${snapshot.config.title} — Live`,
                  updatedAt: Date.now(),
                };
                snapshot.config.squadA = [];
                snapshot.config.squadB = [];
                snapshot.mvpCounts = {};
              } else {
                snapshot.state = { ...snapshot.state, status: 'UPCOMING', updatedAt: Date.now() };
              }
              persistCache();
              return sendJson({ config: snapshot.config, syncedState: snapshot.state });
            }

            const nextUrl = raw.startsWith('http')
              ? raw
              : `https://crex.com/cricket-live-score/${raw.replace(/^crex:/, '')}`;
            if (nextUrl !== cache.crexUrl) {
              cache.crexUrl = nextUrl;
              cache.lastScoreSig = '';
              cache.playerMap = {};
              snapshot.momentum = [];
              snapshot.state.commentary = [];
            }
            if (body.feedMode === 'EXTERNAL_API') {
              await syncFromCrex(true);
              return sendJson({ config: snapshot.config, syncedState: snapshot.state });
            }
          }
          persistCache();
          return sendJson({ config: snapshot.config, syncedState: null });
        }

        return next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), createLocalMockPlugin()],
  root: 'src/client',
  base: './',
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'src/client/index.html'),
        expanded: resolve(__dirname, 'src/client/expanded.html'),
      },
    },
  },
});
