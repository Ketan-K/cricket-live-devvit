// Executed in the open crex.com match tab via chrome.scripting.executeScript.
// Extracts full live score, getSC4 scorecards (batters/bowlers/extras/FOW/DNB),
// over momentum, last 2-3 overs commentary & balls, and full 11-player squads.
(async () => {
  const href = window.location.href;
  const cleanHref = href.split('?')[0].replace(/\/+$/, '');
  const baseMatchUrl = cleanHref.replace(/\/(?:live|scorecard|info)$/i, '');
  const keyMatch =
    baseMatchUrl.match(/-([A-Za-z0-9]{3,8})$/i) ||
    baseMatchUrl.match(/\/([A-Za-z0-9]{4,6})$/i);
  const matchKey = keyMatch?.[1] || baseMatchUrl.split('/').pop()?.split('-').pop() || '';

  const decodeState = (html) => {
    const m = html.match(/<script id="app-root-state"[^>]*>([\s\S]*?)<\/script>/i);
    if (!m?.[1]) return null;
    try {
      return JSON.parse(
        m[1]
          .replace(/&q;/g, '"')
          .replace(/&l;/g, '<')
          .replace(/&g;/g, '>')
          .replace(/&a;/g, '&')
      );
    } catch {
      return null;
    }
  };

  let sv3 = null;
  const playerMap = {};
  let teamAKey;
  let teamBKey;
  let teamAInfo = { code: 'T1', name: 'Team 1' };
  let teamBInfo = { code: 'T2', name: 'Team 2' };
  let venue;
  let commentary = [];
  let headline;
  let status;
  const squadASet = new Set();
  const squadBSet = new Set();

  // Fetch fresh match HTML, /match-scorecard, live 2KB SV3, and full SC4 scorecard in parallel
  const [liveHtml, scHtml, liveSv3, sc4] = await Promise.all([
    fetch(baseMatchUrl)
      .then((r) => (r.ok ? r.text() : null))
      .catch(() => null),
    fetch(`${baseMatchUrl}/match-scorecard`)
      .then((r) => (r.ok ? r.text() : null))
      .catch(() => null),
    matchKey
      ? fetch(`https://api.goscorer.com/api/v3/getSV3?key=${encodeURIComponent(matchKey)}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : Promise.resolve(null),
    matchKey
      ? fetch(`https://api.goscorer.com/api/v3/getSC4?key=${encodeURIComponent(matchKey)}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  if (scHtml) {
    const scDecoded = decodeState(scHtml);
    if (scDecoded) {
      for (const [k, v] of Object.entries(scDecoded)) {
        if (k.includes('getHomeMapData') && !k.includes('liveparsing') && v && typeof v === 'object') {
          for (const p of v.p || []) {
            if (p.f_key && p.n) playerMap[p.f_key] = p.n;
          }
          const teams = v.t || [];
          if (teams[0]?.n) {
            teamAKey = teams[0].f_key;
            teamAInfo = { code: teams[0].sn || teams[0].n.slice(0, 3).toUpperCase(), name: teams[0].n };
          }
          if (teams[1]?.n) {
            teamBKey = teams[1].f_key;
            teamBInfo = { code: teams[1].sn || teams[1].n.slice(0, 3).toUpperCase(), name: teams[1].n };
          }
        }
      }
    }
  }

  const decoded =
    (liveHtml ? decodeState(liveHtml) : null) ||
    (() => {
      const el = document.getElementById('app-root-state');
      return el?.textContent ? decodeState(`<script id="app-root-state">${el.textContent}</script>`) : null;
    })();

  if (decoded) {
    for (const [k, v] of Object.entries(decoded)) {
      if (k.includes('getSV3') && v && typeof v === 'object') sv3 = v;
      if (k.includes('getHomeMapDataliveparsing') && v && typeof v === 'object') {
        for (const p of v.p || []) {
          if (p.f_key && p.n) playerMap[p.f_key] = p.n;
        }
        const teams = v.t || [];
        if (!teamAKey && teams[0]?.n) {
          teamAKey = teams[0].f_key;
          teamAInfo = { code: teams[0].sn || teams[0].n.slice(0, 3).toUpperCase(), name: teams[0].n };
        }
        if (!teamBKey && teams[1]?.n) {
          teamBKey = teams[1].f_key;
          teamBInfo = { code: teams[1].sn || teams[1].n.slice(0, 3).toUpperCase(), name: teams[1].n };
        }
      }
      if (k.includes('getBallFeeds') && Array.isArray(v)) {
        const cleanText = (raw) =>
          String(raw || '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&s;/gi, "'")
            .replace(/&amp;/gi, '&')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'")
            .replace(/\s+/g, ' ')
            .trim();

        commentary = v
          .filter((bf) => (bf.c1 || bf.c2) && typeof bf.o === 'string' && bf.o.includes('.'))
          .map((bf, idx) => ({
            id: String(bf.id ?? idx),
            over: bf.o,
            text: cleanText([bf.c1, bf.c2].filter(Boolean).join(' - ')),
            event: bf.b === '4' || bf.b === '6' || bf.b === 'W' ? bf.b : 'INFO',
          }))
          .filter((c) => c.text.length > 0)
          .slice(0, 24);
        if (commentary[0]?.text) headline = commentary[0].text;
      }
      if (k.includes('getMatchMetaData') && Array.isArray(v) && v[0]) {
        if (v[0].v) venue = v[0].v;
        if (v[0].winner_team_fkey) status = 'COMPLETED';
        else if (v[0].s === 0) status = 'UPCOMING';
      }
    }
  }

  if (liveSv3 && typeof liveSv3 === 'object') sv3 = liveSv3;

  let runs;
  let wickets = 0;
  let overs;
  let innings = 1;
  let battingTeam = 'A';
  let recentBalls = [];
  let recentBallEvents = [];
  let momentum = [];

  if (sv3) {
    const jRaw = typeof sv3.j === 'string' ? sv3.j : '';
    const jm = jRaw.match(/(\d+)\/(\d+)\(([\d.]+)/);
    if (jm) {
      runs = Number.parseInt(jm[1], 10);
      wickets = Number.parseInt(jm[2], 10);
      overs = jm[3];
    }
    const rbArr = Array.isArray(sv3.rb) ? sv3.rb : [];
    const hasInn2InRb = rbArr.some((ov) => ov.i === 1);
    innings = hasInn2InRb ? 2 : 1;

    const innIndex = innings - 1;
    const filteredRb = rbArr.filter((ov) => (ov.i ?? 0) === innIndex);
    const activeRb = filteredRb.length > 0 ? filteredRb : rbArr;

    for (const ov of activeRb) {
      if (typeof ov.o !== 'number') continue;
      let ovWkts = 0;
      for (const ball of ov.b || []) {
        if (String(ball?.u || '').toUpperCase() === 'W') ovWkts += 1;
      }
      momentum.push({
        innings,
        over: ov.o,
        runs: typeof ov.r === 'number' ? ov.r : 0,
        wickets: ovWkts,
      });
    }

    for (const ov of activeRb.slice(-3)) {
      for (const ball of ov.b || []) {
        if (!ball?.u) continue;
        const label = String(ball.u).toUpperCase();
        recentBalls.push(label);
        recentBallEvents.push({
          over: typeof ov.o === 'number' ? ov.o : 1,
          label,
          isLegal: !/WD|NB/i.test(label),
        });
      }
    }
    recentBalls = recentBalls.slice(-18);
    recentBallEvents = recentBallEvents.slice(-18);

    if (!status) {
      if (sv3.ms === 3 || sv3.ms === '3') status = 'COMPLETED';
      else if (sv3.ms === 0 || sv3.ms === '0') status = 'UPCOMING';
      else status = 'LIVE';
    }
  }

  const title = document.title || '';
  if (runs === undefined) {
    const tm = title.match(/(\d{1,3})\s*[/-]\s*(\d{1,2})\s*\((\d{1,3}(?:\.\d)?)\)/);
    if (tm) {
      runs = Number.parseInt(tm[1], 10);
      wickets = Number.parseInt(tm[2], 10);
      overs = tm[3];
    }
  }

  if (runs === undefined) {
    return { error: 'Could not detect live score from CREX SV3 or title.' };
  }

  const batterMatches = [...title.matchAll(/([A-Za-z][A-Za-z .'-]+?)\s+(\d+)\((\d+)\)/g)];
  const toBatterStats = (m, onStrike) => {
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
  let strikerStats = toBatterStats(batterMatches[0], true);
  let nonStrikerStats = toBatterStats(batterMatches[1], false);
  let bowlerStats;

  // Build full getSC4 scorecards & 11-player squads
  const scorecards = [];
  if (Array.isArray(sc4) && sc4.length > 0) {
    for (let idx = 0; idx < sc4.length; idx += 1) {
      const inn = sc4[idx];
      if (!inn) continue;
      const isTeamA = inn.c === teamAKey || (!teamAKey && idx === 0);
      const tInfo = isTeamA ? teamAInfo : teamBInfo;
      const isStartedInnings = Boolean(inn.d) || (inn.a && inn.a.length > 0);
      if (isStartedInnings) {
        battingTeam = isTeamA ? 'A' : 'B';
      }

      const batters = [];
      const didNotBat = [];
      const fow = [];

      for (const bEntry of inn.b || []) {
        const mainPart = bEntry.split('/')[0] || '';
        const parts = mainPart.split('.');
        const pKey = parts[0] || '';
        const pName = playerMap[pKey] || pKey;
        if (pName) {
          if (isTeamA) squadASet.add(pName);
          else squadBSet.add(pName);
        }

        if (parts.length < 5) {
          if (pName) didNotBat.push(pName);
          continue;
        }
        const r = Number.parseInt(parts[1] || '0', 10) || 0;
        const b = Number.parseInt(parts[2] || '0', 10) || 0;
        const fours = Number.parseInt(parts[3] || '0', 10) || 0;
        const sixes = Number.parseInt(parts[4] || '0', 10) || 0;
        const isOut = parts.length >= 8;
        const bowlerP = parts[8] ? playerMap[parts[8]] || parts[8] : undefined;
        const fielderP = parts[9] ? playerMap[parts[9]] || parts[9] : undefined;
        let dismissal;
        if (isOut) {
          const dType = parts[7];
          if (dType === '1') dismissal = `b ${bowlerP || ''}`.trim();
          else if (dType === '2') {
            dismissal = fielderP ? `c ${fielderP} b ${bowlerP || ''}` : `c & b ${bowlerP || ''}`;
          } else if (dType === '3') dismissal = `lbw b ${bowlerP || ''}`.trim();
          else dismissal = bowlerP ? `out b ${bowlerP}` : 'out';

          if (parts[5]) {
            const fScore = Number.parseInt(parts[5], 10) || 0;
            const fBalls = parts[6] ? Number.parseInt(parts[6], 10) || 0 : 0;
            fow.push({
              wicket: fScore,
              score: String(fScore),
              batter: pName,
              over: fBalls > 0 && fBalls <= 120 ? `${Math.floor(fBalls / 6)}.${fBalls % 6}` : '',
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
          onStrike: strikerStats ? pName === strikerStats.name : false,
        });
      }

      const bowlers = (inn.a || []).map((aEntry) => {
        const ap = aEntry.split('.');
        const bwKey = ap[0] || '';
        const bwName = playerMap[bwKey] || bwKey;
        if (bwName) {
          if (isTeamA) squadBSet.add(bwName);
          else squadASet.add(bwName);
        }
        const bwRuns = Number.parseInt(ap[1] || '0', 10) || 0;
        const bwBalls = Number.parseInt(ap[2] || '0', 10) || 0;
        const bwMaidens = Number.parseInt(ap[3] || '0', 10) || 0;
        const bwWkts = Number.parseInt(ap[4] || '0', 10) || 0;
        return {
          name: bwName,
          overs: `${Math.floor(bwBalls / 6)}.${bwBalls % 6}`,
          maidens: bwMaidens,
          runs: bwRuns,
          wickets: bwWkts,
          economy: bwBalls > 0 ? ((bwRuns / bwBalls) * 6).toFixed(2) : '0.00',
        };
      });

      const dm = (inn.d || '').match(/(\d+\/\d+)\((\d+)/);
      const totalStr = dm?.[1] || `${runs}/${wickets}`;
      const totalBalls = dm?.[2] ? Number.parseInt(dm[2], 10) : 0;
      const oversStr = totalBalls > 0 ? `${Math.floor(totalBalls / 6)}.${totalBalls % 6}` : overs || '0.0';

      fow.sort((a, b) => a.wicket - b.wicket);
      const sortedFow = fow.map((item, fIdx) => ({
        ...item,
        wicket: fIdx + 1,
        score: `${item.score}/${fIdx + 1}`,
      }));

      const ep = (inn.e || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
      const extSum = (ep[0] || 0) + (ep[1] || 0) + (ep[2] || 0) + (ep[3] || 0) + (ep[4] || 0);
      const extrasStr =
        ep.length >= 4 && extSum > 0
          ? `${extSum} (b ${ep[0] || 0}, lb ${ep[1] || 0}, wd ${ep[2] || 0}, nb ${ep[3] || 0})`
          : undefined;

      if (isStartedInnings) {
        scorecards.push({
          innings: idx + 1,
          teamCode: tInfo.code,
          teamName: tInfo.name,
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

    const latestCard = scorecards[scorecards.length - 1];
    if (latestCard) {
      const notOut = latestCard.batters.filter((b) => !b.dismissal);
      if (!strikerStats && notOut[0]) strikerStats = { ...notOut[0], onStrike: true };
      if (!nonStrikerStats && notOut[1]) nonStrikerStats = { ...notOut[1], onStrike: false };
      if (latestCard.bowlers.length > 0) {
        const bName = typeof sv3?.b === 'string' ? playerMap[sv3.b] || sv3.b : undefined;
        bowlerStats =
          (bName ? latestCard.bowlers.find((bw) => bw.name === bName) : undefined) ||
          latestCard.bowlers[latestCard.bowlers.length - 1];
      }
    }
  }

  const oversParts = (overs || '0.0').split('.');
  const ballsBowled =
    (Number.parseInt(oversParts[0] || '0', 10) || 0) * 6 +
    (Number.parseInt(oversParts[1] || '0', 10) || 0);

  return {
    patch: {
      status: status || 'LIVE',
      innings,
      battingTeam,
      runs,
      wickets,
      ...(overs ? { overs, ballsBowled } : {}),
      ...(strikerStats ? { striker: strikerStats.name, strikerStats } : {}),
      ...(nonStrikerStats ? { nonStriker: nonStrikerStats.name, nonStrikerStats } : {}),
      ...(bowlerStats ? { bowler: bowlerStats.name, bowlerStats } : {}),
      ...(recentBalls.length > 0 ? { recentBalls } : {}),
      ...(recentBallEvents.length > 0 ? { recentBallEvents } : {}),
      ...(momentum.length > 0 ? { momentum } : {}),
      ...(scorecards.length > 0 ? { scorecards } : {}),
      ...(commentary.length > 0 ? { commentary } : {}),
      ...(headline ? { headline } : {}),
      ...(squadASet.size > 0 ? { squadA: Array.from(squadASet) } : {}),
      ...(squadBSet.size > 0 ? { squadB: Array.from(squadBSet) } : {}),
      ...(venue ? { venue } : {}),
      updatedAt: Date.now(),
    },
    title,
  };
})();
