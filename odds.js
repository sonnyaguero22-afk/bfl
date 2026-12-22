// Championship / playoff / last-place odds after every week of a season, by Monte Carlo.
// After week N, each team gets two strengths:
//   - next week: ESPN's projection for the lineup it has actually set, holes included. Tested on
//     2023-25 (127 games), this picked 68% of winners vs 55% for season averages blended in.
//   - later weeks: a blend of points per game (pulled toward the league average) and next week's
//     lineup projection with holes filled, played with a wider spread, since games 2+ weeks out
//     tested as close to coin flips.
//   - later weeks also lose what a team's starters on NFL byes are worth over their best bench fill-in
// The rest of the regular season and the bracket are then played out SIMS times, with ties in
// the standings broken by head-to-head record among the tied teams, then points for.
const SIMS = 5000;
const PRIOR_GAMES = 5;    // how many league-average games each team starts with
const PROJ_WEIGHT = 0.6;  // share of the lineup projection in a team's later-weeks strength
const FAR_SPREAD = 1.9;   // later weeks' spread, as a multiple of the weekly score spread
const DECAY = 0.8;        // each week further back counts this much less in points per game (backtested on 2023-25)

// Small seeded random generator so the odds don't wobble from one rebuild to the next
function rng(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { let x = 0, y = 0; while (x === 0) x = u(); y = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * y); };
}
const r1 = (n) => Math.round(n * 10) / 10;

// Standings order: wins, then head-to-head win share among the teams tied on wins, then points for
function rank(ids, rec, H) {
  const byWins = {};
  for (const id of ids) (byWins[rec[id].w] = byWins[rec[id].w] || []).push(id);
  return Object.keys(byWins).map(Number).sort((a, b) => b - a).flatMap((w) => {
    const g = byWins[w];
    if (g.length === 1) return g;
    const share = (id) => { let won = 0, n = 0; for (const o of g) if (o !== id) { const x = H[id][o] || 0, y = H[o][id] || 0; won += x; n += x + y; } return n ? won / n : 0.5; };
    return g.map((id) => ({ id, sh: share(id) })).sort((a, b) => b.sh - a.sh || rec[b.id].pf - rec[a.id].pf).map((x) => x.id);
  });
}

// Clinching before the last three weeks, exactly, without listing every outcome. Whether a team can
// be passed (or can still get in) comes down to whether the remaining games can be won in a way
// that gets enough rivals far enough, and rivals play each other. That is an orientation problem:
// games can be handed out so each team in a group gets at least need[t] wins (or at most cap[t])
// exactly when every subgroup passes a counting check (Hall's condition). Ties count against the
// team, so a clinch here never depends on a tiebreaker.
const subsetsOk = (grp, games, ok) => {
  for (let m = 1; m < 1 << grp.length; m++) {
    const S = new Set(grp.filter((_, i) => (m >> i) & 1));
    if (!ok(S, games.filter(([h, a]) => S.has(h) && S.has(a)).length, games.filter(([h, a]) => S.has(h) || S.has(a)).length)) return false;
  }
  return true;
};
const combos = (arr, k) => (k === 0 ? [[]] : arr.flatMap((x, i) => combos(arr.slice(i + 1), k - 1).map((c) => [x, ...c])));
// Is team t sure to finish in the top k (by wins, ties counted against it)?
function surelyTop(ids, wins, games, t, k) {
  const tw = wins[t], others = ids.filter((x) => x !== t);
  return !combos(others, k).some((A) => {
    const inA = new Set(A), inner = games.filter(([h, a]) => inA.has(h) && inA.has(a));
    // Rivals in A win every game against t and outside A; they need the rest from games among themselves
    const need = Object.fromEntries(A.map((a) => [a, tw - wins[a] - games.filter(([h, x]) => (h === a || x === a) && !(inA.has(h) && inA.has(x))).length]));
    return subsetsOk(A, inner, (S, _in, touch) => [...S].reduce((n, a) => n + Math.max(0, need[a]), 0) <= touch);
  });
}
// Can team t still finish in the top k (by wins, ties in its favor)?
function canTop(ids, wins, games, t, k) {
  const others = ids.filter((x) => x !== t), tmax = wins[t] + games.filter(([h, a]) => h === t || a === t).length;
  return combos(others, others.length - (k - 1)).some((L) => {
    const inL = new Set(L), inner = games.filter(([h, a]) => inL.has(h) && inL.has(a));
    // Teams in L lose every game against t and outside L; the games among them must fit under t's total
    const cap = Object.fromEntries(L.map((l) => [l, tmax - wins[l]]));
    if (L.some((l) => cap[l] < 0)) return false;
    return subsetsOk(L, inner, (S, inside) => inside <= [...S].reduce((n, l) => n + cap[l], 0));
  });
}
function boundScenarios(ids, base, rest, N, po) {
  const wins0 = Object.fromEntries(ids.map((id) => [id, base[id].w]));
  const after = (fixed) => { const w = { ...wins0 }; for (const { i, won } of fixed) w[won ? rest[i][0] : rest[i][1]]++; return { w, g: rest.filter((_, i) => !fixed.some((f) => f.i === i)) }; };
  const status = {}, seed = {}, lines = {};
  const next = rest.map((g, i) => i).filter((i) => rest[i][2] === N + 1);
  for (const id of ids) {
    const { w, g } = after([]);
    if (surelyTop(ids, w, g, id, 1)) seed[id] = "clinched the No. 1 seed";
    status[id] = surelyTop(ids, w, g, id, po) ? "clinched" : !canTop(ids, w, g, id, po) ? "eliminated" : null;
    if (status[id]) continue;
    const own = next.find((i) => rest[i][0] === id || rest[i][1] === id), others = next.filter((i) => i !== own);
    const ownWin = own == null ? null : rest[own][0] === id ? 1 : 0, found = [];
    for (const want of [true, false]) {
      const test = (fixed) => { const x = after(fixed); return want ? surelyTop(ids, x.w, x.g, id, po) : !canTop(ids, x.w, x.g, id, po); };
      const ownRes = ownWin == null ? [] : [{ i: own, won: want ? ownWin : 1 - ownWin }];
      if (ownRes.length && test(ownRes)) { found.push({ want, conds: ownRes }); continue; }
      search: for (const i of others) for (const won of [1, 0]) { const c = [...ownRes, { i, won }]; if (test(c)) { found.push({ want, conds: c }); break search; } }
    }
    lines[id] = found.map(({ want, conds }) => ({ clinches: want, with: conds.map(({ i, won }) => { const [h, a] = rest[i]; return { winner: won ? h : a, loser: won ? a : h }; }) }));
  }
  return { status, seed, scenarios: lines };
}

// Clinching and elimination with three or fewer weeks left, worked out from every way the remaining
// games can go. Ties on wins go to head-to-head, then points for. Points for can't be known ahead, so a team
// is only clinched (or eliminated) when it holds even losing (or winning) every points-for tiebreak; when it
// holds only on each team's pace from here, it's all but clinched (or all but eliminated). Zoe in 2026 still had
// a path at 7-7 on paper, needing 160+ points on a rival in two weeks: all but eliminated, not eliminated.
function scenarios(ids, base, h2h, rest, N, po, pace) {
  const weeksLeft = new Set(rest.map((g) => g[2]));
  if (!rest.length) return {};
  if (weeksLeft.size > 3 || rest.length > 14) return boundScenarios(ids, base, rest, N, po);
  const next = rest.map((g, i) => i).filter((i) => rest[i][2] === N + 1);
  const pf = Object.fromEntries(ids.map((id) => [id, base[id].pf + pace(id) * rest.filter((g) => g[0] === id || g[1] === id).length]));
  const total = 1 << rest.length;
  // The standings for outcome o, with team t's points for pushed to the top or bottom when asked
  const order = (o, t, edge) => {
    const rec = Object.fromEntries(ids.map((id) => [id, { w: base[id].w, pf: id === t ? edge : pf[id] }]));
    const H = Object.fromEntries(ids.map((id) => [id, { ...h2h[id] }]));
    rest.forEach(([h, a], i) => { const hw = (o >> i) & 1, w = hw ? h : a, l = hw ? a : h; rec[w].w++; H[w][l] = (H[w][l] || 0) + 1; });
    return rank(ids, rec, H);
  };
  const pace0 = [...Array(total)].map((_, o) => order(o));
  const name = (i, won) => ({ i, won });
  const status = {}, lines = {}, seed = {};
  for (const id of ids) {
    const worst = [...Array(total)].map((_, o) => order(o, id, -Infinity)), best = [...Array(total)].map((_, o) => order(o, id, Infinity));
    const inW = worst.map((r) => r.slice(0, po).includes(id)), inB = best.map((r) => r.slice(0, po).includes(id)), inP = pace0.map((r) => r.slice(0, po).includes(id));
    if (worst.every((r) => r[0] === id)) seed[id] = "clinched the No. 1 seed";
    else if (pace0.every((r) => r[0] === id)) seed[id] = "all but clinched the No. 1 seed";
    status[id] = inW.every(Boolean) ? "clinched" : inP.every(Boolean) ? "all but clinched" : !inB.some(Boolean) ? "eliminated" : !inP.some(Boolean) ? "all but eliminated" : null;
    if (status[id]) continue;
    // Next week's results that settle it for sure (whatever the points): own game alone, then own game plus one other result
    const own = next.find((i) => rest[i][0] === id || rest[i][1] === id), others = next.filter((i) => i !== own);
    const ownWin = own == null ? null : rest[own][0] === id ? 1 : 0;
    const holds = (conds, want) => (want ? inW : inB).every((f, o) => conds.some(({ i, won }) => ((o >> i) & 1) !== won) || f === want);
    const found = [];
    for (const want of [true, false]) {
      const ownRes = ownWin == null ? [] : [name(own, want ? ownWin : 1 - ownWin)];
      if (ownRes.length && holds(ownRes, want)) { found.push({ want, conds: ownRes }); continue; }
      search: for (const i of others) for (const won of [1, 0]) {
        const c = [...ownRes, name(i, won)];
        if (holds(c, want)) { found.push({ want, conds: c }); break search; }
      }
    }
    lines[id] = found.map(({ want, conds }) => ({ clinches: want, with: conds.map(({ i, won }) => { const [h, a] = rest[i]; return { winner: won ? h : a, loser: won ? a : h }; }) }));
  }
  return { status, seed, scenarios: lines };
}

function seasonOdds(s) {
  const ids = s.teams.map((t) => t.id);
  const isStart = (p) => p.slot !== "BN" && p.slot !== "IR";
  const spans = (mp) => ((s.periods || {})[mp] || [mp]).map(Number).sort((a, b) => a - b);
  const reg = s.matchups.filter((m) => m.wk <= s.regWeeks);
  const done = (m) => m.win !== null && !m.live;
  // Last week whose games are all finished
  let lastDone = 0;
  for (let w = 1; w <= s.regWeeks + 8; w++) { const ms = s.matchups.filter((m) => m.wk === w); if (ms.length && ms.every(done)) lastDone = w; else if (ms.length || w <= s.regWeeks) break; }
  const scores = []; // finished regular-season team scores
  for (const m of reg.filter(done)) scores.push(m.hp, m.ap);
  if (!scores.length && !s.lineups[1]) return null;
  const leagueAvg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 100;
  // Spread of a team's weekly score around its own average
  const byTeam = {};
  for (const m of reg.filter(done)) { (byTeam[m.h] = byTeam[m.h] || []).push(m.hp); (byTeam[m.a] = byTeam[m.a] || []).push(m.ap); }
  let ss = 0, n = 0;
  for (const id in byTeam) { const a = byTeam[id]; const mu = a.reduce((x, y) => x + y, 0) / a.length; for (const v of a) { ss += (v - mu) ** 2; n++; } }
  const sd = n > 8 ? Math.sqrt(ss / (n - Object.keys(byTeam).length)) : 25;
  // ESPN projections run a bit high or low; scale them to what teams actually scored
  let act = 0, prj = 0;
  for (const wk in s.lineups) for (const id in s.lineups[wk]) for (const p of s.lineups[wk][id]) if (isStart(p) && p.proj != null && s.played.some((m) => m.wk === (s.sp2mp?.[wk] ?? +wk))) { act += p.pts; prj += p.proj; }
  const calib = prj > 0 ? act / prj : 1;
  // Next week's projected starting lineup. Starters projected at zero (byes, injuries) are treated
  // like an average starter, since a manager normally fills that spot.
  // Scaled to a full lineup (the most starters any team has set), so a slot left empty, a starter moved to IR and not yet
  // replaced, gets the same fill-in as a hole instead of counting as zero for the rest of the season: it cut the 2026 HULK's
  // title odds from 30% to 11% the week Kenneth Walker went to IR. Backtest on 2023-25 games 2+ weeks out (669): Brier
  // 0.2554 against 0.2557 before; using the best lineup the roster could field instead tested worse (0.2569) and wasn't kept.
  const fullLineup = Math.max(0, ...Object.values(s.lineups).flatMap((W) => Object.values(W).map((L) => L.filter(isStart).length)));
  const projFor = (id, mp) => {
    const L = (s.lineups[spans(mp)[0]] || {})[id]; if (!L) return null;
    const st = L.filter(isStart), live = st.filter((p) => p.proj != null && p.proj > 0.5);
    if (live.length < 5) return null;
    return (live.reduce((a, p) => a + p.proj, 0) / live.length) * Math.max(st.length, fullLineup) * calib;
  };

  // The lineup a team has actually set for a week, as ESPN projects it (byes and injuries count as zero)
  const setFor = (id, mp) => {
    const L = (s.lineups[spans(mp)[0]] || {})[id]; if (!L) return null;
    const st = L.filter(isStart);
    return st.length ? st.reduce((a, p) => a + (p.proj || 0), 0) * calib : null;
  };

  // Points a team loses in week wk to NFL byes: each starter on bye (in its lineup set for week from)
  // minus the best bench player at his position who isn't also off that week. Needs s.nflByes.
  // Backtested on 2023-25 games 2-5 weeks out: Brier 0.2497 to 0.2417 (0.2451 to 0.2322 where a bye applied).
  const byeLoss = (id, from, wk) => {
    const byes = s.nflByes; if (!byes) return 0;
    const L = (s.lineups[spans(from)[0]] || {})[id]; if (!L) return 0;
    const off = (p) => byes[p.pro] === wk, used = new Set();
    let loss = 0;
    for (const p of L.filter((p) => isStart(p) && off(p) && p.proj > 0)) {
      const sub = L.filter((b) => b.slot === "BN" && !used.has(b) && !off(b) && b.pos === p.pos && b.proj != null).sort((a, b) => b.proj - a.proj)[0];
      if (sub) used.add(sub);
      loss += Math.max(0, p.proj - (sub ? sub.proj : 0)) * calib;
    }
    return loss;
  };

  const lastCheck = s.done ? Math.max(...s.matchups.map((m) => m.wk)) : Math.min(lastDone, s.regWeeks);
  const weeks = [];
  let picture = null;
  const out = Object.fromEntries(ids.map((id) => [id, { c: [], p: [], l: [], str: [], far: [] }]));
  const po = s.playoffTeams;
  const seedActual = Object.fromEntries(s.teams.map((t) => [t.id, t.seed]));

  for (let N = 0; N <= lastCheck; N++) {
    weeks.push(N);
    // Records and points through week N
    const base = Object.fromEntries(ids.map((id) => [id, { w: 0, pf: 0, wsum: 0, wpts: 0 }]));
    const h2h = Object.fromEntries(ids.map((id) => [id, {}])); // h2h[a][b] = a's wins over b (ties count half)
    const beat = (H, a, b, x) => { H[a][b] = (H[a][b] || 0) + x; };
    for (const m of reg.filter((m) => done(m) && m.wk <= N)) {
      base[m.h].pf += m.hp; base[m.a].pf += m.ap;
      const wt = DECAY ** (N - m.wk); // recent weeks count more
      base[m.h].wsum += wt; base[m.a].wsum += wt; base[m.h].wpts += wt * m.hp; base[m.a].wpts += wt * m.ap;
      if (m.win === m.h) { base[m.h].w++; beat(h2h, m.h, m.a, 1); } else if (m.win === m.a) { base[m.a].w++; beat(h2h, m.a, m.h, 1); }
      else { base[m.h].w += 0.5; base[m.a].w += 0.5; beat(h2h, m.h, m.a, 0.5); beat(h2h, m.a, m.h, 0.5); }
    }
    const far = {}, next = {};
    for (const id of ids) {
      const b = base[id];
      const avg = (b.wpts + PRIOR_GAMES * leagueAvg) / (b.wsum + PRIOR_GAMES);
      const pj = projFor(id, N + 1);
      far[id] = pj != null ? (1 - PROJ_WEIGHT) * avg + PROJ_WEIGHT * pj : avg;
      next[id] = setFor(id, N + 1) ?? far[id];
      out[id].str.push(r1(next[id]));
      out[id].far.push(r1(far[id]));
    }
    // A game's scores: next week's from the set lineups, later weeks' from the wider blend minus bye losses
    const score = (id, mp, len = 1) => mp === N + 1 ? next[id] * len + gauss() * sd * Math.sqrt(len) : (far[id] - byeLoss(id, N + 1, mp)) * len + gauss() * sd * FAR_SPREAD * Math.sqrt(len);
    // The week in progress: games already over (settled before ESPN, build.js) count as played in the newest odds, so a
    // team that's in shows as in on Sunday, not after Monday night (Sonny: Kai was in once his game ended in 2026 week 14,
    // the standings only showed his record). Earlier weeks' odds never see later results.
    const over = !s.done && N === lastCheck && N < s.regWeeks ? reg.filter((m) => m.wk > N && done(m)) : [];
    for (const m of over) {
      base[m.h].pf += m.hp; base[m.a].pf += m.ap;
      if (m.win === m.h) { base[m.h].w++; beat(h2h, m.h, m.a, 1); } else if (m.win === m.a) { base[m.a].w++; beat(h2h, m.a, m.h, 1); }
      else { base[m.h].w += 0.5; base[m.a].w += 0.5; beat(h2h, m.h, m.a, 0.5); beat(h2h, m.a, m.h, 0.5); }
    }
    // Remaining regular-season games (anything after week N, finished or not, less the ones just counted)
    const rest = [...reg.filter((m) => m.wk > N && !over.includes(m)).map((m) => [m.h, m.a, m.wk]), ...(s.future || []).filter((m) => m.wk > N).map((m) => [m.h, m.a, m.wk])];
    const regOver = N >= s.regWeeks;
    const gauss = rng(s.year * 1000 + N);
    const cnt = Object.fromEntries(ids.map((id) => [id, { c: 0, p: 0, l: 0 }]));
    // What's at stake next week: each team's odds in the seasons where it wins or loses that game
    const stake = Object.fromEntries(ids.map((id) => [id, { w: { n: 0, p: 0, c: 0 }, l: { n: 0, p: 0, c: 0 } }]));
    let nextWon = {};
    // Who to root for: each team's playoff odds by the result of every other game next week
    const nextGames = rest.filter((g) => g[2] === N + 1);
    const root = Object.fromEntries(ids.map((id) => [id, nextGames.map(() => [{ n: 0, p: 0 }, { n: 0, p: 0 }])]));
    let nextRes = [];
    const playRound = (mp, a, b) => {
      // A round that already happened keeps its real winner
      if (s.done && mp <= N) { const m = s.matchups.find((x) => x.wk === mp && [x.h, x.a].includes(a) && [x.h, x.a].includes(b)); if (m && m.win) return m.win; }
      const len = spans(mp).length;
      const sa = score(a, mp, len), sb = score(b, mp, len);
      return sa >= sb ? a : b;
    };
    for (let i = 0; i < SIMS; i++) {
      let seeds;
      if (regOver && s.done) seeds = [...ids].sort((a, b) => (seedActual[a] || 99) - (seedActual[b] || 99));
      else {
        const rec = Object.fromEntries(ids.map((id) => [id, { w: base[id].w, pf: base[id].pf }]));
        const H = Object.fromEntries(ids.map((id) => [id, { ...h2h[id] }]));
        nextWon = {}; nextRes = [];
        for (const [h, a, wk] of rest) {
          const sh = score(h, wk), sa = score(a, wk);
          rec[h].pf += sh; rec[a].pf += sa;
          if (sh >= sa) { rec[h].w++; beat(H, h, a, 1); } else { rec[a].w++; beat(H, a, h, 1); }
          if (wk === N + 1) { nextWon[h] = sh >= sa; nextWon[a] = sh < sa; nextRes.push(sh >= sa ? 1 : 0); }
        }
        seeds = rank(ids, rec, H);
      }
      const field = seeds.slice(0, po);
      field.forEach((id) => cnt[id].p++);
      // Bracket: 1v4 & 2v3, or the top seed gets a bye with 3 teams; winners meet in the final
      const r1mp = s.regWeeks + 1, r2mp = s.regWeeks + 2;
      // Last place is settled by the losers' ladder among the non-playoff teams, as ESPN does it:
      // 2 teams: the final-round game's loser. 3 teams: the loser of the top two (the worst seed
      // sits out). 4 teams: 5 plays 6 and 7 plays 8 (ESPN's pairings, seen in 2026), the losers meet and that loser is last.
      const bottom = seeds.slice(po), lastMp = po >= 3 ? r2mp : r1mp;
      const loser = (mp, a, b) => (playRound(mp, a, b) === a ? b : a);
      let lastTeam = seeds[seeds.length - 1];
      if (bottom.length === 2) lastTeam = loser(lastMp, bottom[0], bottom[1]);
      else if (bottom.length === 3) lastTeam = loser(r1mp, bottom[0], bottom[1]);
      else if (bottom.length === 4) lastTeam = loser(lastMp, loser(r1mp, bottom[0], bottom[1]), loser(r1mp, bottom[2], bottom[3]));
      cnt[lastTeam].l++;
      let champ;
      if (po >= 4) { const w1 = playRound(r1mp, field[0], field[3]), w2 = playRound(r1mp, field[1], field[2]); champ = playRound(r2mp, w1, w2); }
      else if (po === 3) { const w = playRound(r1mp, field[1], field[2]); champ = playRound(r2mp, field[0], w); }
      else if (po === 2) champ = playRound(r1mp, field[0], field[1]);
      else champ = field[0];
      cnt[champ].c++;
      nextRes.forEach((hw, j) => { for (const id of ids) { const x = root[id][j][hw]; x.n++; if (field.includes(id)) x.p++; } });
      for (const id in nextWon) { const x = stake[id][nextWon[id] ? "w" : "l"]; x.n++; if (field.includes(+id)) x.p++; if (champ === +id) x.c++; }
    }
    // The playoff picture, for the newest week of a season in progress
    if (!s.done && N === lastCheck && N < s.regWeeks) {
      const pc = (x, k) => (x.n ? r1((x[k] / x.n) * 100) : null);
      picture = { week: N, teams: Object.fromEntries(ids.map((id) => [id, { ifWin: { p: pc(stake[id].w, "p"), c: pc(stake[id].w, "c") }, ifLose: { p: pc(stake[id].l, "p"), c: pc(stake[id].l, "c") } }])) };
      // Root for: the other games next week that move a team's playoff odds at least a point, biggest first
      picture.rootFor = Object.fromEntries(ids.map((id) => [id, nextGames.map(([h, a], j) => {
        if (h === id || a === id) return null;
        const [aw, hw] = root[id][j];
        if (!aw.n || !hw.n) return null;
        const d = ((hw.p / hw.n) - (aw.p / aw.n)) * 100;
        return { winner: d >= 0 ? h : a, loser: d >= 0 ? a : h, gain: r1(Math.abs(d)) };
      }).filter((x) => x && x.gain >= 1).sort((x, y) => y.gain - x.gain)]));
      // Strength of the rest of the schedule: opponents' long-run strength (the later-weeks blend), averaged
      picture.sos = Object.fromEntries(ids.map((id) => {
        const opp = rest.filter((g) => g[0] === id || g[1] === id).map(([h, a, wk]) => ({ wk, id: h === id ? a : h }));
        return [id, { opp, avg: opp.length ? r1(opp.reduce((x, o) => x + far[o.id], 0) / opp.length) : null }];
      }));
      Object.assign(picture, scenarios(ids, base, h2h, rest, N, po, (id) => far[id]));
    }
    for (const id of ids) { out[id].c.push(r1((cnt[id].c / SIMS) * 100)); out[id].p.push(r1((cnt[id].p / SIMS) * 100)); out[id].l.push(r1((cnt[id].l / SIMS) * 100)); }
  }
  // Once the playoffs are on: each team's strength from its newest lineup, for the round after this one (postseasonOdds)
  let now;
  if (!s.done && lastDone >= s.regWeeks) {
    const sp = Math.max(...Object.keys(s.lineups).map(Number)), last = weeks.length - 1;
    now = Object.fromEntries(ids.map((id) => { const L = ((s.lineups[sp] || {})[id] || []).filter(isStart), live = L.filter((p) => p.proj > 0.5);
      if (live.length < 5) return [id, out[id].far[last]];
      const b = scoresOf(id), pj = (live.reduce((a, p) => a + p.proj, 0) / live.length) * Math.max(L.length, fullLineup) * calib;
      return [id, r1((1 - PROJ_WEIGHT) * b + PROJ_WEIGHT * pj)]; }));
  }
  return { weeks, t: out, sims: SIMS, sd: r1(sd), farSd: r1(sd * FAR_SPREAD), picture, now };

  // A team's points per game over the regular season, recent weeks counting more, pulled toward the league average
  function scoresOf(id) {
    let w = PRIOR_GAMES, p = PRIOR_GAMES * leagueAvg;
    for (const m of reg.filter((m) => done(m) && (m.h === id || m.a === id))) { const wt = DECAY ** (s.regWeeks - m.wk); w += wt; p += wt * (m.h === id ? m.hp : m.ap); }
    return p / w;
  }
}

// Title and last-place odds once the playoffs are under way, for a season in progress: this round's games at their live
// win chances (players.js; 100% once final), then the round after from each team's newest lineup. The season simulation
// above stops at the regular season, so 2026's odds sat still through week 15 of the semifinals. Two winners' bracket games
// and two ladder games, then the Bowl and the Bum Bowl (8 teams, 4 in the playoffs); null for any other shape.
// at: where this stands on the odds' week scale (o.weeks): 15 is the semifinals over, 14.5 halfway through their two weeks.
const Phi = (z) => { const x = z / Math.SQRT2, t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return 0.5 * (1 + (x >= 0 ? y : -y)); };
function postseasonOdds(s) {
  const o = s.odds; if (s.done || !o || !o.now) return null;
  const r1mp = s.regWeeks + 1, r2mp = s.regWeeks + 2, over = (m) => m.win !== null && !m.live, spans = (mp) => ((s.periods || {})[mp] || [mp]).length;
  const at = (mp, tier) => s.matchups.filter((m) => m.wk === mp && m.a && m.tier === tier);
  const top = at(r1mp, "WINNERS_BRACKET"), low = at(r1mp, "LOSERS_CONSOLATION_LADDER");
  if (top.length !== 2 || low.length !== 2) return null;
  const beats = (a, b, mp) => Phi(((o.now[a] - o.now[b]) * Math.sqrt(spans(mp))) / ((o.farSd || 40) * Math.SQRT2));
  // The home team's chance: decided, simulated live, or (no simulation this run) its lead plus what's left on paper
  const home = (m) => { if (over(m)) return m.win === m.h ? 1 : m.win === m.a ? 0 : 0.5;
    if (m.psim != null) return m.psim;
    const n = spans(m.wk), left = m.leg ? n - (m.leg.pre ? m.leg.at - 1 : m.leg.at) : n;
    return left ? Phi((m.hp - m.ap + (o.now[m.h] - o.now[m.a]) * left) / ((o.sd || 25) * Math.sqrt(2 * left))) : m.hp > m.ap ? 1 : 0; };
  // Each team's chance to come out of its game (as the winner, or as the loser on the ladder), then to do it again
  const twice = (games, tier, lose) => {
    const out = {}, through = games.map((m) => { const p = home(m); return lose ? { [m.h]: 1 - p, [m.a]: p } : { [m.h]: p, [m.a]: 1 - p }; });
    for (const [i, j] of [[0, 1], [1, 0]]) for (const a in through[i]) { out[a] = 0;
      for (const b in through[j]) { const g = at(r2mp, tier).find((m) => [m.h, m.a].includes(+a) && [m.h, m.a].includes(+b));
        const win = g ? (g.h === +a ? home(g) : 1 - home(g)) : beats(a, b, r2mp);
        out[a] += through[i][a] * through[j][b] * (lose ? 1 - win : win); } }
    return out; };
  const c = twice(top, "WINNERS_BRACKET", false), l = twice(low, "LOSERS_CONSOLATION_LADDER", true);
  // How far along: the matchup being played, by the NFL weeks of it that have started
  const mp = at(r2mp, "WINNERS_BRACKET").length ? r2mp : r1mp, ms = s.matchups.filter((m) => m.wk === mp && m.a), n = spans(mp);
  const begun = ms.every(over) ? n : Math.max(...ms.map((m) => (over(m) ? n : m.leg ? (m.leg.pre ? m.leg.at - 1 : m.leg.at) : m.hp || m.ap ? 1 : 0)));
  return { at: mp - 1 + begun / n, t: Object.fromEntries(s.teams.map((t) => [t.id, { c: r1((c[t.id] || 0) * 100), p: t.id in c ? 100 : 0, l: r1((l[t.id] || 0) * 100), str: o.now[t.id], far: o.now[t.id] }])) };
}

module.exports = { seasonOdds, postseasonOdds, _scenarios: scenarios };
