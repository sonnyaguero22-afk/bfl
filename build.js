// Turns the raw ESPN files in data/ (plus finished seasons saved in archive/) into the history site.
// Writes public/ (the deployable site) and site/data.js.
// Run: node build.js
const fs = require("fs");
const path = require("path");
const DATA = process.env.DATA_DIR || path.join(__dirname, "data");
const ARCHIVE = path.join(__dirname, "archive");
const load = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const exists = (f) => fs.existsSync(path.join(DATA, f));

const SLOT = { 0: "QB", 2: "RB", 4: "WR", 6: "TE", 16: "D/ST", 17: "K", 20: "BN", 21: "IR", 23: "FLEX" };
const POS = { 1: "QB", 2: "RB", 3: "WR", 4: "TE", 5: "K", 16: "D/ST" };
const PRO = { 0: "FA", 1: "ATL", 2: "BUF", 3: "CHI", 4: "CIN", 5: "CLE", 6: "DAL", 7: "DEN", 8: "DET", 9: "GB", 10: "TEN", 11: "IND", 12: "KC", 13: "LV", 14: "LAR", 15: "MIA", 16: "MIN", 17: "NE", 18: "NO", 19: "NYG", 20: "NYJ", 21: "PHI", 22: "ARI", 23: "PIT", 24: "LAC", 25: "SF", 26: "SEA", 27: "TB", 28: "WSH", 29: "CAR", 30: "JAX", 33: "BAL", 34: "HOU" };
const r2 = (n) => Math.round(n * 100) / 100;
// Normal distribution helper for live win chances
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
const HISTORY = path.join(__dirname, "history");

// Stable short key per manager (so we never publish ESPN account IDs)
const managerKeys = {};
function managerKey(guid, member) {
  if (!managerKeys[guid]) {
    const base = (member && member.firstName ? member.firstName : "mgr").toLowerCase().replace(/[^a-z]/g, "");
    let k = base, i = 2;
    while (Object.values(managerKeys).includes(k)) k = base + i++;
    managerKeys[guid] = k;
  }
  return managerKeys[guid];
}

const seasons = [];
const pendingHistory = []; // in-game win chances to save once the player sim has run
const managers = {};
const years = fs.readdirSync(DATA).map((f) => (f.match(/^league_(\d{4})\.json$/) || [])[1]).filter(Boolean).sort();

// ESPN's player ids by name, so a player page can show his headshot (public ids, nothing about the league's accounts)
const ESPN_ID = {};
for (const year of years) {
  const L = load(`league_${year}.json`);
  if (!L.teams) { console.log(`skip ${year} (no data)`); continue; }
  const players = exists(`players_${year}.json`) ? new Map(load(`players_${year}.json`).map((p) => [p.id, p])) : new Map();
  const pname = (id) => (players.get(id) || {}).fullName || `Player ${id}`;
  const ppos = (id) => POS[(players.get(id) || {}).defaultPositionId] || "";
  const ppro = (id) => PRO[(players.get(id) || {}).proTeamId] || "";
  const membersById = new Map((L.members || []).map((m) => [m.id, m]));
  const ss = L.settings.scheduleSettings;
  const regWeeks = ss.matchupPeriodCount;
  const lastWeek = L.status.latestScoringPeriod;
  const done = !L.status.isActive || L.status.isExpired || L.teams.some((t) => t.rankCalculatedFinal > 0);

  const teamMgr = {};
  const teams = L.teams.map((t) => {
    // A team with no owner (someone left mid-way) gets its own "No manager" entry per season
    const guid = t.primaryOwner || t.owners[0] || `none-${year}-${t.id}`;
    const m = membersById.get(guid);
    const key = managerKey(guid, m || { firstName: "nomanager" });
    if (m || !managers[key]) managers[key] = m ? { key, name: `${m.firstName} ${(m.lastName || "")[0] || ""}.`.trim(), first: m.firstName } : { key, name: "No manager", first: "No mgr" };
    teamMgr[t.id] = key;
    const o = t.record.overall;
    return {
      id: t.id, mgr: key, name: (t.name || `${t.location} ${t.nickname}`).trim(), abbrev: t.abbrev,
      // Names the team went by earlier this season (ESPN only gives the current one), so a renamed team keeps its posts,
      // its account and its fans (Randy's fumblers became The Terrorists in December 2026)
      aka: (() => { const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "history", f), "utf8")); } catch { return null; } };
        const now = (t.name || `${t.location} ${t.nickname}`).trim(), base = (read(`names_base_${year}.json`) || {})[t.id], log = read(`names_${year}.json`) || [];
        const xs = [...new Set([base && base.split("|")[0], ...log.filter((c) => c.id === t.id).flatMap((c) => [c.from, c.to])].filter((n) => n && n !== now))];
        return xs.length ? xs : undefined; })(),
      // When each rename was first seen (history/names_<year>.json), so the site shows the name a team had that week and
      // Randy's page says he was the fumblers through most of 2026, not only until 2025
      renames: (() => { try { const log = JSON.parse(fs.readFileSync(path.join(__dirname, "history", `names_${year}.json`), "utf8")).filter((c) => c.id === t.id);
        return log.length ? log.sort((a, b) => a.wk - b.wk).map(({ wk, from, to }) => ({ wk, from, to })) : undefined; } catch { return undefined; } })(),
      // A logo fetch.js saved goes out with the site (logos/), so it loads wherever ESPN refuses to serve it to other pages
      logo: (() => { const dir = path.join(__dirname, "archive", "logos"), f = fs.existsSync(dir) && fs.readdirSync(dir).find((x) => x.startsWith(`${year}_${t.id}.`)); if (!f) return t.logo || "";
        fs.mkdirSync(path.join(__dirname, "public", "logos"), { recursive: true }); fs.copyFileSync(path.join(dir, f), path.join(__dirname, "public", "logos", f)); return `logos/${f}`; })(),
      w: o.wins, l: o.losses, t: o.ties, pf: r2(o.pointsFor), pa: r2(o.pointsAgainst),
      streak: `${o.streakType === "WIN" ? "W" : o.streakType === "LOSS" ? "L" : "T"}${o.streakLength}`,
      seed: t.playoffSeed, final: t.rankCalculatedFinal || 0,
      adds: t.transactionCounter.acquisitions, trades: t.transactionCounter.trades,
    };
  });

  // Matchups (only weeks that have been played)
  const matchups = L.schedule
    .filter((s) => s.away && s.matchupPeriodId <= L.status.currentMatchupPeriod)
    .map((s) => ({
      wk: s.matchupPeriodId, h: s.home.teamId, a: s.away.teamId,
      hp: r2(s.home.totalPoints), ap: r2(s.away.totalPoints),
      win: s.winner === "HOME" ? s.home.teamId : s.winner === "AWAY" ? s.away.teamId : s.winner === "TIE" ? 0 : null,
      tier: s.playoffTierType, // NONE, WINNERS_BRACKET, LOSERS_CONSOLATION_LADDER, ...
    }))
    ;
  // Regular-season games not played yet (the odds simulator needs the rest of the schedule)
  const future = L.schedule
    .filter((s) => s.away && s.matchupPeriodId > L.status.currentMatchupPeriod && s.matchupPeriodId <= ss.matchupPeriodCount)
    .map((s) => ({ wk: s.matchupPeriodId, h: s.home.teamId, a: s.away.teamId }));
  // Byes in playoffs (no away team)
  const byes = L.schedule.filter((s) => !s.away).map((s) => ({ wk: s.matchupPeriodId, h: s.home.teamId, tier: s.playoffTierType }));

  // Injury status by player id. The box scores leave it out, so it comes from the rosters and, fresher, the rostered players'
  // info (fetch.js); ESPN's details, when it has them, say whether he's out for the season and when he's expected back
  const injById = {};
  const injOf = (p) => { if (!p || !p.injuryStatus || ["ACTIVE", "NORMAL"].includes(p.injuryStatus)) return; const d = p.injuryDetails || {}, r = d.expectedReturnDate;
    injById[p.id] = { s: p.injuryStatus, season: d.outForSeason || undefined, back: Array.isArray(r) ? `${r[0]}-${String(r[1]).padStart(2, "0")}-${String(r[2]).padStart(2, "0")}` : typeof r === "string" ? r.slice(0, 10) : undefined }; };
  for (const t of L.teams || []) for (const e of (t.roster || {}).entries || []) injOf(e.playerPoolEntry && e.playerPoolEntry.player);
  if (exists(`rostered_${year}.json`)) for (const e of load(`rostered_${year}.json`).players || []) { const p = e.player || {}; if (p.id) delete injById[p.id]; injOf(p); }
  // ESPN's NFL injury report by player name: expected return date and its one-line comment. Read loosely, since the
  // shape isn't documented: any entry with an athlete's name counts
  const injReport = {};
  if (!done && exists("nfl_injuries.json")) { const walk = (o) => { if (!o || typeof o !== "object") return; if (Array.isArray(o)) return o.forEach(walk);
      const nm = o.athlete && (o.athlete.displayName || o.athlete.fullName), d = o.details || {};
      // Kept per name with the position, since namesakes share a name (a linebacker Josh Allen, a defensive back Lamar Jackson)
      if (nm && (d.returnDate || o.shortComment)) (injReport[nm] = injReport[nm] || []).push({ pos: (o.athlete.position || {}).abbreviation, back: d.returnDate ? String(d.returnDate).slice(0, 10) : undefined, note: o.shortComment ? String(o.shortComment).slice(0, 220) : undefined });
      for (const k in o) if (k !== "athlete") walk(o[k]); };
    try { walk(load("nfl_injuries.json")); } catch (e) { console.log(`::warning::NFL injury report unreadable: ${e.message}`); }
    console.log(`::notice::${year} NFL injury report: ${Object.keys(injReport).length} players, ${Object.values(injReport).flat().filter((x) => x.back).length} with return dates`); }
  // Weekly lineups
  // NFL bye weeks by pro team id (proTeamSchedules_wl)
  const nflBye = {}, nflByes = {}; // by pro team id, and by abbreviation for odds.js (and the same-game measurement)
  const proTeams = exists(`proteams_${year}.json`) ? ((load(`proteams_${year}.json`).settings || {}).proTeams || []) : [];
  for (const t of proTeams) { nflBye[t.id] = t.byeWeek; if (PRO[t.id]) nflByes[PRO[t.id]] = t.byeWeek; }
  const lineups = {};
  const owner = {}; // week -> playerId -> teamId (for trade detection)
  for (let w = 1; w <= lastWeek; w++) {
    if (!exists(`wk_${year}_${w}.json`)) continue;
    const W = load(`wk_${year}_${w}.json`);
    lineups[w] = {}; owner[w] = {};
    for (const s of W.schedule) {
      for (const side of [s.home, s.away]) {
        if (!side || !side.rosterForCurrentScoringPeriod) continue;
        lineups[w][side.teamId] = side.rosterForCurrentScoringPeriod.entries.map((e) => {
          const p = e.playerPoolEntry.player;
          owner[w][e.playerId] = side.teamId;
          // ESPN's projection for that week (statSourceId 1), used for over/underperformance
          const pj = (p.stats || []).find((x) => x.statSourceId === 1 && x.scoringPeriodId === w);
          // st: "bye", or "out" when he has no stats for the week (settled below, once his game is over)
          const act = (p.stats || []).find((x) => x.statSourceId === 0 && x.scoringPeriodId === w);
          if (p.id > 0 && p.fullName) ESPN_ID[p.fullName] = p.id; // for the player pages' headshots
          const st = nflBye[p.proTeamId] === w ? "bye" : !(act && Object.keys(act.stats || {}).length) && !e.playerPoolEntry.appliedStatTotal ? "dnp" : undefined;
          return { n: p.fullName, pos: POS[p.defaultPositionId] || "", pro: PRO[p.proTeamId] || "", slot: SLOT[e.lineupSlotId] || "BN", pts: r2(e.playerPoolEntry.appliedStatTotal || 0), proj: pj ? r2(pj.appliedTotal) : null, st, _pt: p.proTeamId, _x: act && act.stats, _inj: p.injuryStatus || (injById[p.id] || {}).s };
        });
      }
    }
  }

  // Draft
  const draft = (L.draftDetail && L.draftDetail.picks || []).map((p) => ({
    pk: p.overallPickNumber, rd: p.roundId, rp: p.roundPickNumber, tm: p.teamId, n: pname(p.playerId), pos: ppos(p.playerId), pro: ppro(p.playerId), keeper: p.keeper,
  }));

  // Adds/drops
  const moves = [];
  for (let w = 1; w <= lastWeek; w++) {
    if (!exists(`tx_${year}_${w}.json`)) continue;
    for (const x of load(`tx_${year}_${w}.json`).transactions || []) {
      if (x.status !== "EXECUTED" || !["WAIVER", "FREEAGENT", "ROSTER"].includes(x.type)) continue;
      const items = (x.items || []).filter((i) => i.type === "ADD" || i.type === "DROP");
      if (!items.length) continue;
      moves.push({
        wk: x.scoringPeriodId, date: x.processDate || x.proposedDate, tm: x.teamId, kind: x.type === "WAIVER" ? "Waiver" : "Free agent",
        bid: x.bidAmount || 0,
        add: items.filter((i) => i.type === "ADD").map((i) => `${pname(i.playerId)}|${ppos(i.playerId)}`),
        drop: items.filter((i) => i.type === "DROP").map((i) => `${pname(i.playerId)}|${ppos(i.playerId)}`),
      });
    }
  }
  moves.sort((a, b) => a.date - b.date);

  // Trades: players that jumped directly from one team to another between weeks
  // (ESPN keeps trade details behind a login, so we infer them from rosters)
  const trades = [];
  const weeks = Object.keys(owner).map(Number).sort((a, b) => a - b);
  for (let i = 1; i < weeks.length; i++) {
    const prev = owner[weeks[i - 1]], cur = owner[weeks[i]];
    const groups = {};
    for (const pid in cur) {
      const from = prev[pid], to = cur[pid];
      if (from && to && from !== to) {
        const key = [from, to].sort().join("-");
        (groups[key] = groups[key] || { wk: weeks[i], teams: key.split("-").map(Number), got: {} });
        (groups[key].got[to] = groups[key].got[to] || []).push(`${pname(+pid)}|${ppos(+pid)}`);
      }
    }
    trades.push(...Object.values(groups));
  }
  // Players traded in the current week won't show up in a lineup yet; use current rosters as the final snapshot
  if (weeks.length) {
    const prev = owner[weeks[weeks.length - 1]], groups = {};
    for (const t of L.teams) for (const e of t.roster.entries) {
      const from = prev[e.playerId];
      if (from && from !== t.id && e.acquisitionType === "TRADE") {
        const key = [from, t.id].sort().join("-");
        (groups[key] = groups[key] || { wk: lastWeek + 1, teams: key.split("-").map(Number), got: {} });
        (groups[key].got[t.id] = groups[key].got[t.id] || []).push(`${pname(e.playerId)}|${ppos(e.playerId)}`);
      }
    }
    trades.push(...Object.values(groups));
  }
  // Drop players who actually arrived by waiver/free agency, then any empty groups
  for (const tr of trades) for (const to in tr.got)
    tr.got[to] = tr.got[to].filter((p) => !moves.some((m) => m.tm === +to && m.add.includes(p) && m.wk <= tr.wk && m.wk >= tr.wk - 2));
  const inferred = trades.filter((tr) => Object.values(tr.got).some((g) => g.length));
  // A hand-checked list wins when one exists (multi-team deals can't be inferred reliably)
  // Later trades are still inferred automatically.
  let finalTrades = inferred;
  if (exists(`trades_${year}.json`)) {
    const manual = load(`trades_${year}.json`);
    const upTo = Math.max(...manual.map((t) => t.wk));
    finalTrades = [...manual, ...inferred.filter((t) => t.wk > upTo)];
  }

  // Trades that were agreed but never went through (vetoed), from ESPN's transactions. A proposal and its accept,
  // veto or review records point at each other (relatedTransactionId), so they're grouped first. Proposals that were
  // only declined or withdrawn were never public, so they stay out.
  const tradeTx = new Map();
  for (let w = 1; w <= lastWeek + 1; w++) if (exists(`tx_${year}_${w}.json`))
    for (const x of load(`tx_${year}_${w}.json`).transactions || []) if (/TRADE/.test(x.type || "") && x.id) tradeTx.set(x.id, x);
  const root = {}, find = (id) => (root[id] && root[id] !== id ? (root[id] = find(root[id])) : id);
  for (const x of tradeTx.values()) { root[x.id] = root[x.id] || x.id; if (x.relatedTransactionId && tradeTx.has(x.relatedTransactionId)) root[find(x.id)] = find(x.relatedTransactionId); }
  const groups = {}; for (const x of tradeTx.values()) (groups[find(x.id)] = groups[find(x.id)] || []).push(x);
  const vetoed = [];
  for (const g of Object.values(groups)) {
    // A TRADE_VETO record is one team's vote (it's "EXECUTED" once cast); the trade went through if its accept or the
    // review's uphold executed, so a group with votes and neither was vetoed
    // A trade still in review can have a vote or two and go through, so it's vetoed only once ESPN cancels the accept
    const veto = g.some((x) => x.status === "VETOED") || (g.some((x) => x.type === "TRADE_VETO") && g.some((x) => x.type === "TRADE_ACCEPT" && x.status === "CANCELED"));
    if (!veto || g.some((x) => /TRADE_(ACCEPT|UPHOLD)/.test(x.type) && x.status === "EXECUTED")) continue;
    const items = (g.find((x) => x.type === "TRADE_PROPOSAL" && (x.items || []).length) || g.find((x) => (x.items || []).length) || {}).items || [];
    const got = {};
    for (const i of items) if (i.playerId > 0 && i.fromTeamId && i.toTeamId && i.fromTeamId !== i.toTeamId) (got[i.toTeamId] = got[i.toTeamId] || []).push(`${pname(i.playerId)}|${ppos(i.playerId)}`);
    const teams = Object.keys(got).map(Number).sort((a, b) => a - b); if (teams.length < 2) continue;
    const prop = g.find((x) => x.type === "TRADE_PROPOSAL") || g[0];
    // In a league vote, each team's veto is its own TRADE_VETO record, so the voters can be named (the commissioner's veto is one record)
    const voters = [...new Set(g.filter((x) => x.type === "TRADE_VETO" && x.teamId).map((x) => x.teamId))];
    vetoed.push({ wk: prop.scoringPeriodId || lastWeek, teams, got, voters: voters.length ? voters : undefined, // When it happened: the last record already in the past (a cancelled accept is dated when ESPN would have processed it)
      at: new Date(Math.max(...g.map((x) => x.processDate || x.proposedDate || 0).filter((t) => t <= Date.now()))).toISOString() });
  }
  vetoed.sort((a, b) => (a.at < b.at ? -1 : 1));
  // Every trade offer and how it ended, kept for the offseason's what-if stories (history/proposals_<year>.json; not shown on
  // the site). Merged into what's saved, so offers stay even if ESPN stops returning them.
  if (!done && tradeTx.size) {
    const f = path.join(HISTORY, `proposals_${year}.json`), keep = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    for (const g of Object.values(groups)) {
      const prop = g.find((x) => x.type === "TRADE_PROPOSAL"); if (!prop) continue;
      const got = {}; for (const i of prop.items || []) if (i.playerId > 0 && i.fromTeamId && i.toTeamId) (got[i.toTeamId] = got[i.toTeamId] || []).push(`${pname(i.playerId)}|${ppos(i.playerId)}`);
      const has = (t, st) => g.some((x) => x.type === t && (!st || x.status === st)), votes = g.filter((x) => x.type === "TRADE_VETO" && x.teamId).map((x) => x.teamId);
      const status = has("TRADE_ACCEPT", "EXECUTED") || has("TRADE_UPHOLD", "EXECUTED") ? "accepted" : votes.length && has("TRADE_ACCEPT") ? (prop.status === "PENDING" && !has("TRADE_ACCEPT", "CANCELED") ? "in review" : "vetoed")
        : has("TRADE_DECLINE") ? "declined" : has("TRADE_ACCEPT") ? "in review" : prop.status === "CANCELED" ? "withdrawn or expired" : "open";
      keep[prop.id] = { wk: prop.scoringPeriodId, from: prop.teamId, to: Object.keys(got).map(Number).find((t) => t !== prop.teamId), got, status, veto_votes: votes.length ? votes : undefined,
        proposed: new Date(prop.proposedDate || 0).toISOString() };
    }
    fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(f, JSON.stringify(keep));
    const by = {}; for (const x of Object.values(keep)) by[x.status] = (by[x.status] || 0) + 1;
    console.log(`::notice::${year} trade offers saved: ${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(", ")}`);
  }
  // How each group with veto votes is made up (types, statuses, teams, dates), while the veto story is new
  if (!done) for (const g of Object.values(groups)) if (g.some((x) => x.type === "TRADE_VETO"))
    console.log(`::notice::${year} veto group: ${g.map((x) => `${x.type}/${x.status} team ${x.teamId} wk ${x.scoringPeriodId} ${new Date(x.processDate || x.proposedDate || 0).toISOString().slice(0, 16)} items ${(x.items || []).length}`).join(" | ")}`);
  // What the trade records look like (types and statuses only), so a veto ESPN marks some other way can be spotted
  if (!done && tradeTx.size) { const k = {}; for (const x of tradeTx.values()) k[`${x.type}/${x.status}${x.type !== "TRADE_PROPOSAL" && x.teamId ? ` team ${x.teamId}` : ""}`] = (k[`${x.type}/${x.status}`] || 0) + 1;
    console.log(`::notice::${year} trade records: ${Object.entries(k).map(([a, n]) => `${a} x${n}`).join(", ")}; vetoed: ${vetoed.map((v) => `wk ${v.wk} teams ${v.teams.join(" & ")}${v.voters ? ` voted down by ${v.voters.join(", ")}` : ""} (${Object.values(v.got).flat().map((x) => x.split("|")[0]).join(", ")})`).join("; ") || "none"}`); }

  // Share of each NFL team's game still to play this week: 1 before kickoff, 0 when final
  // or on bye, in between by the game clock. Null when the saved scoreboard is for another week.
  let nflClock = null, nflGame = () => undefined, gamesOn = false, kicks;
  if (exists("nfl_scoreboard.json")) {
    const sb = load("nfl_scoreboard.json");
    if (sb.season && sb.season.year === +year && sb.week && sb.week.number === L.status.latestScoringPeriod) {
      const games = {};
      for (const ev of sb.events || []) {
        const st = ev.status || {}, state = st.type && st.type.state;
        const played = Math.min(60, (Math.max(1, st.period || 1) - 1) * 15 + (15 - (st.clock || 0) / 60));
        const f = state === "pre" ? 1 : state === "post" ? 0 : Math.max(0, 1 - played / 60);
        for (const c of ev.competitions[0].competitors) games[+c.team.id] = f;
      }
      nflClock = (proTeamId) => games[proTeamId] ?? 0;
      nflGame = (proTeamId) => games[proTeamId]; // undefined on a bye
      gamesOn = (sb.events || []).some((ev) => ev.status && ev.status.type && ev.status.type.state === "in");
      kicks = [...new Set((sb.events || []).map((ev) => ev.date && new Date(ev.date).toISOString()).filter(Boolean))].sort(); // this NFL week's kickoff times, for when.js and news.js
    }
  }
  // Share of a player's game still to play for him: none once he's ruled out mid-game (hurt and not coming back),
  // so Luffy stops counting on points he won't score
  const leftFor = (p, w) => { const f = nflClock ? nflClock(p.proTeamId) : nflBye[p.proTeamId] === w ? 0 : 1; return f > 0 && f < 1 && ["OUT", "INJURY_RESERVE"].includes(p.injuryStatus) ? 0 : f; };
  // A player with no stats only counts as out once his NFL game is over (earlier weeks always are)
  for (const w in lineups) for (const id in lineups[w]) for (const p of lineups[w][id]) {
    if (p.st === "dnp") p.st = +w < L.status.latestScoringPeriod || (nflClock && nflClock(p._pt) === 0) ? "out" : undefined;
    if (!p.st) delete p.st;
    // This week's scoring plays (ESPN stat ids) and whether his game is still to come, under way or over,
    // so live posts and the win chance chart can tell a touchdown from yardage and a finished game from one to come
    if (!done && +w === L.status.latestScoringPeriod) {
      const x = p._x || {}, n = (...ids) => ids.reduce((t, k) => t + (x[k] || 0), 0);
      const plays = { ptd: n(4), rtd: n(25), ctd: n(43), dtd: n(93, 101, 102, 103, 104), fg: n(83), to: n(20, 72) };
      for (const k in plays) if (plays[k]) (p.x = p.x || {})[k] = plays[k];
      if (nflClock && p.st !== "bye") { const f = nflClock(p._pt); p.g = f === 1 ? "pre" : f === 0 ? "done" : "on"; }
      // ESPN's injury designation (questionable, out...), which it also changes when a player gets hurt during a game
      if (p._inj && !["ACTIVE", "NORMAL"].includes(p._inj)) p.inj = p._inj;
    }
    delete p._pt; delete p._x; delete p._inj;
  }
  // So the stat ids can be checked against the box scores from a cloud session
  if (!done && nflClock && lineups[L.status.latestScoringPeriod]) console.log(`::notice::${year} scoring plays so far: ${Object.values(lineups[L.status.latestScoringPeriod]).flat().filter((p) => p.x).map((p) => `${p.n} ${JSON.stringify(p.x)} (${p.pts})`).join("; ") || "none"}`);
  // Live scores for the week in progress
  // The NFL week now on: in a two-week matchup (the semifinals) its second week, and the Bowl after it, run a week ahead of
  // the matchup's number, and each week's file holds that week's starters and points
  const csp = L.status.latestScoringPeriod;
  // A starter's projection for each later week of a two-week matchup: ESPN's once it has one, else this week's (none on his
  // bye; on a bye this week, his recent ones)
  const recentProj = (n) => { const ps = Object.keys(lineups).map(Number).sort((a, b) => b - a).flatMap((w) => Object.values(lineups[w]).flat().filter((q) => q.n === n && q.proj > 0)).slice(0, 3);
    return ps.length ? ps.reduce((t, q) => t + q.proj, 0) / ps.length : 0; };
  const moreFor = (p, now, later) => later.map((sp) => { const pj = (p.stats || []).find((x) => x.statSourceId === 1 && x.scoringPeriodId === sp);
    return pj ? pj.appliedTotal : nflBye[p.proTeamId] === sp ? 0 : now > 0 ? now : nflBye[p.proTeamId] === csp ? recentProj(p.fullName) : 0; });
  // ...and what each starter put up in its earlier weeks, counted in his points (players who started then but not now
  // carry their points as starters with nothing left to play)
  const bank = (tid, earlier, rows) => { if (!earlier.length) return rows;
    const b = {}; for (const sp of earlier) for (const q of ((lineups[sp] || {})[tid] || [])) if (q.slot !== "BN" && q.slot !== "IR") b[q.n] = { q, pts: ((b[q.n] || {}).pts || 0) + (q.pts || 0) };
    const out = rows.map((p) => (b[p.n] ? { ...p, pts: (p.pts || 0) + b[p.n].pts, early: b[p.n].pts } : p));
    for (const n in b) if (!rows.some((p) => p.n === n)) out.push({ n, pos: b[n].q.pos, pro: b[n].q.pro || `FA-${n}`, proj: 0, pts: b[n].pts, early: b[n].pts, left: 0 });
    return out; };
  if (exists(`wk_${year}_${csp}.json`)) {
    const W = load(`wk_${year}_${csp}.json`);
    for (const m of matchups) {
      if (m.win !== null || m.wk !== L.status.currentMatchupPeriod) continue;
      const s = W.schedule.find((x) => x.matchupPeriodId === m.wk && x.home.teamId === m.h);
      if (!s) continue;
      // ESPN only marks winners and updates records hours after Monday night's game. Once every starter's NFL game
      // in the matchup's last week is final, settle it ourselves (ESPN's result replaces it on the next run if a stat correction flips it)
      const sps = (ss.matchupPeriods[m.wk] || [m.wk]).map(Number), later = sps.filter((sp) => sp > csp), earlier = sps.filter((sp) => sp < csp), starters = [s.home, s.away].flatMap((side) => (side.rosterForCurrentScoringPeriod || { entries: [] }).entries.filter((e) => e.lineupSlotId !== 20 && e.lineupSlotId !== 21));
      // (whether or not another NFL game is on: waiting for none flipped Sunday's finished games back to live during Monday
      // night, and took their clinches and eliminations with them)
      if (nflClock && L.status.latestScoringPeriod === Math.max(...sps) && starters.length && starters.every((e) => nflClock(e.playerPoolEntry.player.proTeamId) === 0)) {
        m.hp = r2(s.home.totalPointsLive ?? s.home.totalPoints); m.ap = r2(s.away.totalPointsLive ?? s.away.totalPoints);
        m.win = m.hp > m.ap ? m.h : m.ap > m.hp ? m.a : 0; m.early = true;
        if (m.wk <= ss.matchupPeriodCount) for (const [id, p, op] of [[m.h, m.hp, m.ap], [m.a, m.ap, m.hp]]) {
          const t = teams.find((x) => x.id === id), r = m.win === id ? "W" : m.win === 0 ? "T" : "L";
          t[r === "W" ? "w" : r === "L" ? "l" : "t"]++; t.pf = r2(t.pf + p); t.pa = r2(t.pa + op);
          t.streak = t.streak[0] === r ? `${r}${+t.streak.slice(1) + 1}` : `${r}1`;
        }
        console.log(`::notice::${year} week ${m.wk} settled before ESPN: ${teams.find((x) => x.id === m.h).name} ${m.hp}, ${teams.find((x) => x.id === m.a).name} ${m.ap}`);
        continue;
      }
      m.live = true;
      m.on = gamesOn; // an NFL game is being played right now
      if (s.home.winProbability != null) m.espn = Math.round(s.home.winProbability * 1000) / 1000; // ESPN's own win chance for the home team
      m.hp = r2(s.home.totalPointsLive || 0);
      m.ap = r2(s.away.totalPointsLive || 0);
      // ESPN's live score should be the whole matchup; checked against the starters' points week by week until a two-week one has run
      if (earlier.length) { const ours = (tid) => r2(sps.filter((sp) => sp <= csp).reduce((t, sp) => t + ((lineups[sp] || {})[tid] || []).filter((q) => q.slot !== "BN" && q.slot !== "IR").reduce((u, q) => u + (q.pts || 0), 0), 0));
        console.log(`::notice::${year} matchup ${m.wk} (NFL weeks ${sps.join(", ")}, now ${csp}): ESPN ${m.hp} to ${m.ap}, the weeks added up ${ours(m.h)} to ${ours(m.a)}`); }
      // Live projected finals: points so far plus what each starter is still expected to score.
      // (ESPN's totalProjectedPoints is only the pre-game total, so it can't be used here.)
      // Starters for the player-level sim (players.js), run once every season is loaded.
      // left: share of his NFL game still to play. Without a scoreboard, only a game that hasn't started can be simulated.
      // A two-week matchup has a Bounty Board for each NFL week (m.watchSp), picked before that week's first kickoff
      // Where a two-week matchup stands: which NFL week of it is on, and whether that week's scoring is over (every starter's
      // game final) or the next week hasn't kicked off, so the site and live posts can call the end of week 1 (Sonny, 2026 semifinals)
      if (sps.length > 1) { const i = [...sps].sort((a, b) => a - b).indexOf(csp), pros = starters.map((e) => e.playerPoolEntry.player.proTeamId).filter((id) => nflGame(id) !== undefined);
        m.leg = { at: i + 1, of: sps.length, sp: csp,
          over: !!nflClock && pros.length > 0 && pros.every((id) => nflGame(id) === 0),
          pre: i > 0 && (nflClock ? pros.every((id) => nflGame(id) === 1) : [m.h, m.a].every((id) => !((lineups[csp] || {})[id] || []).some((q) => q.slot !== "BN" && q.slot !== "IR" && q.pts))) };
        m.leg.split = [...sps].sort((a, b) => a - b).filter((sp) => sp <= csp).map((sp) => [m.h, m.a].map((id) => r2(((lineups[sp] || {})[id] || []).filter((q) => q.slot !== "BN" && q.slot !== "IR").reduce((t, q) => t + (q.pts || 0), 0)))); }
      if (sps.length > 1) { m.watchSp = csp; m._spPre = (lineups[csp] || {})[m.h] && [m.h, m.a].every((id) => ((lineups[csp] || {})[id] || []).filter((q) => q.slot !== "BN" && q.slot !== "IR").every((q) => (q.g ? q.g === "pre" : !q.pts))); }
      if (nflClock || (m.hp === 0 && m.ap === 0)) { m._sp = csp; m._later = later; m._sides = [s.home, s.away].map((side) => bank(side.teamId, earlier, (side.rosterForCurrentScoringPeriod || { entries: [] }).entries
        .filter((e) => e.lineupSlotId !== 20 && e.lineupSlotId !== 21).map((e) => {
          const p = e.playerPoolEntry.player, pj = (p.stats || []).find((x) => x.statSourceId === 1 && x.scoringPeriodId === csp);
          const left = leftFor(p, csp), proj = pj ? pj.appliedTotal : 0;
          return { n: p.fullName, pos: POS[p.defaultPositionId] || "", pro: PRO[p.proTeamId] || `FA-${p.id}`, proj, pts: e.playerPoolEntry.appliedStatTotal || 0, left, inj: p.injuryStatus, ...(later.length ? { more: moreFor(p, proj, later) } : {}) };
        }))); }
      // Starters on bye or ruled out whose spot can still be filled, and the lineup with each swapped for the best
      // bench player at his position whose game hasn't started, so stories can tell "as set" from "if he fixes it"
      if (m._sides && m.win === null) {
        const OUT = ["OUT", "INJURY_RESERVE", "SUSPENSION"];
        m.holes = []; m._fixed = [s.home, s.away].map((side, k) => {
          const es = (side.rosterForCurrentScoringPeriod || { entries: [] }).entries, used = new Set();
          const row = (e) => { const p = e.playerPoolEntry.player, pj = (p.stats || []).find((x) => x.statSourceId === 1 && x.scoringPeriodId === csp);
            const bye = nflBye[p.proTeamId] === csp, left = leftFor(p, csp), proj = pj ? pj.appliedTotal : 0;
            return { n: p.fullName, pos: POS[p.defaultPositionId] || "", pro: PRO[p.proTeamId] || `FA-${p.id}`, proj, pts: e.playerPoolEntry.appliedStatTotal || 0, left, ...(later.length ? { more: moreFor(p, proj, later) } : {}),
              why: bye ? "on bye" : left === 1 && OUT.includes(p.injuryStatus) ? "ruled out" : null }; };
          const bench = es.filter((e) => e.lineupSlotId === 20).map(row).filter((p) => !p.why && p.left === 1);
          return bank(side.teamId, earlier, es.filter((e) => e.lineupSlotId !== 20 && e.lineupSlotId !== 21).map(row).map((p) => {
            if (!p.why) return p;
            m.holes.push({ id: k ? m.a : m.h, n: p.n, pos: p.pos, why: p.why });
            const sub = bench.filter((b) => b.pos === p.pos && !used.has(b)).sort((a, b) => b.proj - a.proj)[0];
            if (sub) used.add(sub);
            return sub || { ...p, proj: 0 };
          }));
        });
        if (!m.holes.length) { delete m.holes; delete m._fixed; }
      }
      if (nflClock) {
        for (const [side, key] of [[s.home, "h"], [s.away, "a"]]) {
          // Each player's remaining points can miss by about 60% either way (booms and busts)
          let rem = 0, left = 0, play = 0, vr = 0;
          for (const e of (side.rosterForCurrentScoringPeriod || { entries: [] }).entries) {
            if (e.lineupSlotId === 20 || e.lineupSlotId === 21) continue; // bench / IR
            const p = e.playerPoolEntry.player;
            const pj = (p.stats || []).find((x) => x.statSourceId === 1 && x.scoringPeriodId === csp);
            const f = leftFor(p, csp), r = (pj ? pj.appliedTotal : 0) * f, more = moreFor(p, pj ? pj.appliedTotal : 0, later);
            if (f > 0 || more.some((x) => x > 0)) left++; // a two-week matchup isn't over when its first week's games are
            if (f > 0 && f < 1) play++; // his game is on right now
            rem += r;
            vr += (0.6 * r) ** 2;
            for (const x of more) { rem += x; vr += (0.6 * x) ** 2; } // the weeks still to come in a two-week matchup
          }
          m[key + "proj"] = r2(m[key + "p"] + rem);
          m[key + "left"] = left;
          m[key + "play"] = play;
          m[key + "var"] = r2(vr);
        }
      }
    }
  }

  const histFile = path.join(HISTORY, `live_${year}.json`);
  const wp = fs.existsSync(histFile) ? JSON.parse(fs.readFileSync(histFile, "utf8")) : {};
  pendingHistory.push({ matchups, wp, histFile });

  // Current rosters
  const rosters = {};
  for (const t of L.teams) {
    rosters[t.id] = t.roster.entries.map((e) => {
      const p = e.playerPoolEntry.player;
      const inj = injById[p.id], reps = (inj && injReport[p.fullName]) || [], fpos = { K: "PK" }[POS[p.defaultPositionId]] || POS[p.defaultPositionId];
      // The report entry at his position; with namesakes and no position to tell them apart, none rather than the wrong man's news
      const rep = reps.find((r) => r.pos === fpos) || (reps.length === 1 && !reps[0].pos ? reps[0] : null);
      return { n: p.fullName, pos: POS[p.defaultPositionId] || "", pro: PRO[p.proTeamId] || "", slot: SLOT[e.lineupSlotId] || "BN", how: e.acquisitionType, pts: r2(e.playerPoolEntry.appliedStatTotal || 0),
        inj: inj && inj.s, injSeason: inj && inj.season, injBack: inj && (inj.back || (rep && rep.back)), injNote: rep && rep.note };
    });
  }
  if (!done) console.log(`::notice::${year} injured on rosters: ${Object.entries(rosters).flatMap(([id, ps]) => ps.filter((p) => p.inj).map((p) => `${p.n} (team ${id}, ${p.inj}${p.injSeason ? ", out for the season" : ""}${p.injBack ? `, back ${p.injBack}` : ""}${p.injNote ? `: ${p.injNote}` : ""})`)).join("; ") || "none"}`);

  seasons.push({
    year: +year, name: L.settings.name, done, curWeek: L.status.currentMatchupPeriod, curSp: L.status.latestScoringPeriod, regWeeks,
    // Weekly points (actual, every week, on a roster or not) for traded players, from fetch.js
    tradedPts: (() => { if (!exists(`traded_${year}.json`)) return undefined; const out = {};
      for (const e of load(`traded_${year}.json`).players || []) { const p = e.player || {}, wk = {};
        for (const st of p.stats || []) if (st.statSourceId === 0 && st.statSplitTypeId === 1 && st.scoringPeriodId > 0) wk[st.scoringPeriodId] = r2(st.appliedTotal || 0);
        if (p.fullName && Object.keys(wk).length) out[p.fullName] = wk; }
      console.log(`::notice::${year} weekly points for ${Object.keys(out).length} traded players`); return out; })(),
    // The waiver wire (fetch.js): top free agents by how widely they're rostered, with weekly points and this week's projection
    freeAgents: (() => { if (done || !exists(`freeagents_${year}.json`)) return undefined;
      const out = (load(`freeagents_${year}.json`).players || []).map((e) => { const p = e.player || {}, wk = {}; let proj = null;
        for (const st of p.stats || []) { if (st.statSplitTypeId !== 1) continue; if (st.statSourceId === 0 && st.scoringPeriodId > 0) wk[st.scoringPeriodId] = r2(st.appliedTotal || 0);
          if (st.statSourceId === 1 && st.scoringPeriodId === L.status.latestScoringPeriod) proj = r2(st.appliedTotal || 0); }
        return { n: p.fullName, pos: POS[p.defaultPositionId] || "", pro: PRO[p.proTeamId] || "", owned: Math.round((p.ownership || {}).percentOwned || 0), inj: p.injuryStatus && p.injuryStatus !== "ACTIVE" ? p.injuryStatus : undefined, status: e.status, wk, proj }; }).filter((x) => x.n);
      console.log(`::notice::${year} waiver wire: ${out.length} players, top WRs ${out.filter((x) => x.pos === "WR").slice(0, 5).map((x) => x.n).join(", ")}`); return out; })(),
    on: matchups.some((m) => m.on), nflByes: done ? undefined : nflByes, kicks: done ? undefined : kicks, playoffTeams: ss.playoffTeamCount, periods: ss.matchupPeriods, teams, future, matchups, byes, lineups, draft, moves, trades: finalTrades, vetoed, rosters, wp,
  });
  for (const w of [L.status.latestScoringPeriod - 1, L.status.latestScoringPeriod]) if (lineups[w]) {
    const all = Object.values(lineups[w]).flat(), names = (st) => all.filter((p) => p.st === st).map((p) => p.n).join(", ") || "none";
    console.log(`::notice::${year} week ${w}: on bye ${names("bye")}; out ${names("out")}; games on now: ${gamesOn}`); }
  if (!done) {
    const sch = L.settings.scheduleSettings || {};
    console.log(`::notice::${year} ESPN tiebreak settings: ${JSON.stringify(Object.fromEntries(Object.entries({ ...sch, ...(L.settings.scoringSettings || {}) }).filter(([k]) => /tie|seed|rule/i.test(k))))}`);
  }
  if (!done) console.log(`::notice::${year} trades found: ${finalTrades.map((t) => `before week ${t.wk}, teams ${t.teams.join(" & ")}`).join("; ") || "none"}`);
  console.log(`${year}: ${teams.length} teams, ${matchups.length} matchups, ${Object.keys(lineups).length} weeks of lineups, ${draft.length} picks, ${moves.length} moves, ${trades.length} trades`);
}

// Finished seasons are saved to archive/ (only what the site shows, no ESPN account IDs),
// so they don't need raw ESPN files again. Load any archived season we didn't build from raw data.
fs.mkdirSync(ARCHIVE, { recursive: true });
for (const s of seasons) if (s.done) {
  const mg = Object.fromEntries([...new Set(s.teams.map((t) => t.mgr))].map((k) => [k, managers[k]]));
  fs.writeFileSync(path.join(ARCHIVE, `${s.year}.json`), JSON.stringify({ season: s, managers: mg }));
}
for (const f of fs.readdirSync(ARCHIVE).filter((f) => /^\d{4}\.json$/.test(f))) {
  const y = +f.slice(0, 4);
  if (seasons.some((s) => s.year === y)) continue;
  const A = JSON.parse(fs.readFileSync(path.join(ARCHIVE, f), "utf8"));
  // NFL byes for the odds (saved schedule, by team abbreviation)
  const nf = path.join(ARCHIVE, `nfl_${y}.json`);
  if (fs.existsSync(nf)) A.season.nflByes = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(nf, "utf8")).byes).filter(([id]) => PRO[id]).map(([id, w]) => [PRO[id], w]));
  seasons.push(A.season);
  for (const k in A.managers) if (!managers[k]) managers[k] = A.managers[k];
  console.log(`${y}: loaded from archive`);
}
seasons.sort((a, b) => a.year - b.year);

// (printed early: GitHub keeps only the first ten notices of a step)
// NFL status for everyone who has been on a league roster, from ESPN's newest player pool (it lists inactive
// players too): "t" on a team (with its abbreviation), "f" free agent, "r" retired (marked inactive); players it can't find get no status.
// Without a pool file (local builds) there's no status, and player pages fall back to the last team seen.
const nflStatus = (() => { try {
  const y = years[years.length - 1], f = y && path.join(DATA, `players_${y}.json`);
  if (!f || !fs.existsSync(f)) return null;
  // Matched without suffixes: older seasons say "James Cook", ESPN now says "James Cook III"
  const base = (n) => String(n || "").toLowerCase().replace(/[.']/g, "").replace(/\s+(jr|sr|ii|iii|iv|v)$/, "");
  // Every pool player under a name: ESPN lists namesakes (a defensive back also called Lamar Jackson, a Justin Jefferson
  // on the Browns), so a name alone isn't enough
  const pool = new Map();
  for (const p of JSON.parse(fs.readFileSync(f, "utf8"))) { const k = base(p.fullName); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(p); }
  // Each league player's position and the NFL team he was last seen on, newest season and week last
  const seen = new Map();
  for (const s of seasons) { for (const d of s.draft) if (!seen.has(d.n)) seen.set(d.n, { pos: d.pos, pro: d.pro });
    for (const w of Object.keys(s.lineups).map(Number).sort((a, b) => a - b)) for (const L of Object.values(s.lineups[w])) for (const e of L) seen.set(e.n, { pos: e.pos, pro: e.pro }); }
  // The pool player who is ours: same fantasy position, then the team we last saw him on, then whoever is on a team
  const pick = (n) => { const c = pool.get(base(n)) || [], me = seen.get(n) || {};
    if (c.length < 2) return c[0];
    const same = c.filter((p) => POS[p.defaultPositionId] === me.pos), list = same.length ? same : c;
    return list.find((p) => PRO[p.proTeamId] === me.pro) || list.find((p) => p.proTeamId) || list[0]; };
  const names = new Set(seen.keys());
  const out = {};
  for (const n of names) {
    if (/D\/ST$/.test(n)) continue;
    const p = pick(n);
    if (!p) continue; // not found is usually a name change ("Hollywood" Brown), not a retirement
    if (p.id > 0 && !ESPN_ID[n]) ESPN_ID[n] = p.id; // past players' headshots, the right namesake
    out[n] = p.active === false ? "r" : p.proTeamId ? `t:${PRO[p.proTeamId] || "?"}` : "f";
  }
  const c = { t: 0, f: 0, r: 0 }; for (const v of Object.values(out)) c[v[0]]++;
  console.log(`::notice::NFL status from players_${y}.json (${pool.size} in pool): ${c.t} on a team, ${c.f} free agents, ${c.r} retired; not found: ${[...names].filter((n) => !/D\/ST$/.test(n) && !pool.has(base(n))).slice(0, 8).join(", ") || "none"}; e.g. retired: ${Object.keys(out).filter((n) => out[n] === "r").slice(0, 12).join(", ") || "none"}`);
  return out;
  } catch (e) { console.log(`::warning::NFL status skipped: ${e.message}`); return null; } // never worth failing the build over
})();

// Hand corrections where ESPN's records are wrong (see data/overrides.json)
if (exists("overrides.json")) {
  const O = load("overrides.json");
  for (const [from, to] of Object.entries(O.managers || {})) {
    if (!managers[from]) continue;
    delete managers[from];
    managers[to.key] = to;
    for (const s of seasons) for (const t of s.teams) if (t.mgr === from) t.mgr = to.key;
  }
  for (const [year, teams] of Object.entries(O.teams || {})) {
    const s = seasons.find((x) => x.year === +year);
    if (!s) continue;
    for (const [id, o] of Object.entries(teams)) {
      const t = s.teams.find((x) => x.id === +id);
      if (!t) continue;
      if (o.mgr) t.mgr = o.mgr;
      // A team that changed hands mid-season: who ran it (and its name) from which week
      if (o.eras) t.eras = o.eras;
      if (o.note) (s.notes = s.notes || []).push(o.note);
    }
  }
  for (const [k, m] of Object.entries(O.extraManagers || {})) managers[k] = m;
  const used = new Set(seasons.flatMap((s) => s.teams.flatMap((t) => [t.mgr, ...(t.eras || []).map((e) => e.mgr)])));
  for (const k of Object.keys(managers)) if (!used.has(k)) delete managers[k];
}

// Title / playoff / last-place odds after every week (see odds.js)
const { seasonOdds } = require("./odds");
for (const s of seasons) {
  // seasonOdds needs the finished-game list and week mapping the page also uses
  s.played = s.matchups.filter((m) => m.win !== null && !m.live);
  s.sp2mp = {};
  for (const mp in s.periods || {}) for (const sp of s.periods[mp]) s.sp2mp[sp] = +mp;
  s.odds = seasonOdds(s);
  delete s.played; delete s.sp2mp;
  const P = s.odds && s.odds.picture;
  if (P) console.log(`::notice::${s.year} playoff picture after week ${P.week}: ${s.teams.map((t) => `${t.name} ${P.teams[t.id].ifWin.p == null ? "game over" : `${Math.round(P.teams[t.id].ifWin.p)}% win / ${Math.round(P.teams[t.id].ifLose.p)}% loss`}${P.status && P.status[t.id] ? ` (${P.status[t.id]})` : ""}${P.seed && P.seed[t.id] ? ` (${P.seed[t.id]})` : ""}${P.scenarios && P.scenarios[t.id] && P.scenarios[t.id].length ? ` [${P.scenarios[t.id].length} scenario(s)]` : ""}`).join("; ")}`);
  if (P && P.rootFor) console.log(`::notice::${s.year} root for in week ${P.week + 1}: ${s.teams.map((t) => `${t.name} (opponents ${Math.round(P.sos[t.id].avg)}): ${P.rootFor[t.id].slice(0, 2).map((r) => `${s.teams.find((x) => x.id === r.winner).name} over ${s.teams.find((x) => x.id === r.loser).name} +${r.gain}`).join(", ") || "none"}`).join("; ")}`);
  // Odds as they stood when each week ended, frozen (history/odds_<year>.json, saved by GitHub).
  // The newest week's odds keep changing with lineups and trades; this keeps a "before" to compare with.
  if (!s.done && s.odds) {
    const f = path.join(HISTORY, `odds_${s.year}.json`), snap = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    let changed = false;
    // Only the newest week, and only before any trade for the next week, so a "before" never includes the trade
    const newest = s.odds.weeks[s.odds.weeks.length - 1];
    // and only once ESPN has made the week official: a week the site settled early is still missing next week's lineups,
    // which left the week 9 snapshot of 2026 far off
    const official = !s.matchups.some((m) => m.wk === newest && m.early);
    s.odds.weeks.forEach((N, i) => { if (N > 0 && N === newest && official && !snap[N] && !s.trades.some((t) => t.wk === N + 1)) { snap[N] = Object.fromEntries(s.teams.map((t) => [t.id, { c: s.odds.t[t.id].c[i], p: s.odds.t[t.id].p[i] }])); changed = true; } });
    if (changed && process.env.GITHUB_ACTIONS === "true") { fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(f, JSON.stringify(snap)); }
    s.oddsAtWeekEnd = snap;
  }
}

// Each NFL team's opponent by week (by abbreviation), from saved schedules or this season's download
const oppFor = (y) => {
  const opp = {}, add = (wk, h, a) => { (opp[wk] = opp[wk] || {})[PRO[h]] = PRO[a]; opp[wk][PRO[a]] = PRO[h]; };
  const arch = path.join(ARCHIVE, `nfl_${y}.json`);
  if (fs.existsSync(arch)) { for (const [wk, gs] of Object.entries(JSON.parse(fs.readFileSync(arch, "utf8")).games)) for (const [h, a] of gs) add(wk, h, a); return opp; }
  if (exists(`proteams_${y}.json`)) for (const t of ((load(`proteams_${y}.json`).settings || {}).proTeams || [])) for (const [wk, gs] of Object.entries(t.proGamesByScoringPeriod || {})) for (const g of gs) add(wk, g.homeProTeamId, g.awayProTeamId);
  return opp;
};

// Do players in the same NFL game move together? Actual/projected for every rostered player, paired
// with the players on the team they faced. Reported on each run to decide whether players.js should link them.
{
  const pairs = {}, years = [];
  for (const s of seasons) {
    const opp = oppFor(s.year);
    if (!Object.keys(opp).length) continue;
    years.push(s.year);
    for (const w in s.lineups) {
      if (!s.done && +w >= s.curWeek) continue;
      const ps = Object.values(s.lineups[w]).flat().filter((p) => p.proj >= 3 && !p.st), byPro = {};
      for (const p of ps) (byPro[p.pro] = byPro[p.pro] || []).push(p);
      for (const a of ps) for (const b of byPro[(opp[w] || {})[a.pro]] || []) { const k = `${a.pos} vs opposing ${b.pos}`; (pairs[k] = pairs[k] || []).push([a.pts / a.proj, b.pts / b.proj]); }
    }
  }
  const corr = (P) => { const n = P.length, mx = P.reduce((s, p) => s + p[0], 0) / n, my = P.reduce((s, p) => s + p[1], 0) / n; let c = 0, vx = 0, vy = 0; for (const [x, y] of P) { c += (x - mx) * (y - my); vx += (x - mx) ** 2; vy += (y - my) ** 2; } return c / Math.sqrt(vx * vy); };
  console.log(`::notice::Same-game correlation (${years.join(", ") || "no schedules yet"}): ${Object.entries(pairs).filter(([, P]) => P.length >= 30).sort().map(([k, P]) => `${k} ${corr(P).toFixed(2)} (${P.length})`).join("; ") || "not enough pairs yet"}`);
}

// The team-level pregame win chance (odds.js strengths), the same one the site shows for past games
function winOdds(s, m) {
  if (!s.odds) return null;
  let i = -1; s.odds.weeks.forEach((N, j) => { if (N <= m.wk - 1) i = j; });
  if (i < 0 || s.odds.weeks[i] !== m.wk - 1) return null;
  return Math.round(Phi((s.odds.t[m.h].str[i] - s.odds.t[m.a].str[i]) / ((s.odds.sd || 20) * Math.SQRT2)) * 1000) / 1000;
}
// This week's games, simulated player by player (see players.js): win chance and the Ones to Watch
const { fit, simGame } = require("./players");
const playerModel = fit(seasons.map((s) => ({ ...s, lineups: Object.fromEntries(Object.entries(s.lineups).filter(([w]) => s.done || +w < s.curWeek)) })));
for (const s of seasons) for (const m of s.matchups) {
  if (!m._sides) continue;
  const nflOpp = oppFor(s.year), opp = nflOpp[m._sp ?? m.wk] || {}, later = (m._later || []).map((sp) => nflOpp[sp] || {});
  const g = simGame(playerModel, m._sides[0], m._sides[1], s.year * 1000 + m.wk * 10 + m.h, opp, later);
  m.psim = Math.round(g.home * 1000) / 1000;
  // Over once every starter on both sides is done: exactly 100% or 0%, not a simulated 99.9%
  // (not sooner: the team ahead can still lose points, to interceptions or a defense's bad day)
  if (m.hleft === 0 && m.aleft === 0) m.psim = m.hp > m.ap ? 1 : m.hp < m.ap ? 0 : 0.5;
  // The biggest swing on each side, and QB + own receiver both still to play on one side (they boom and bust together)
  const pickOf = ({ side, n, pos, pro, proj, boom, bust, boomAt, bustAt }) => ({ id: side ? m.a : m.h, n, pos, pro: pro.startsWith("FA-") ? "FA" : pro, proj, boom, bust, boomAt, bustAt });
  const watchOf = (g) => [0, 1].map((k) => g.watch.find((x) => x.side === k)).filter(Boolean).sort((a, b) => (b.boom - b.bust) - (a.boom - a.bust)).map(pickOf);
  const stacksOf = (sides) => [0, 1].flatMap((k) => { const L = sides[k].filter((p) => p.left > 0); return L.filter((p) => p.pos === "QB").flatMap((q) => L.filter((r) => (r.pos === "WR" || r.pos === "TE") && r.pro === q.pro).map((r) => ({ id: k ? m.a : m.h, qb: q.n, rec: r.n }))); });
  m.watch = watchOf(g); m.stacks = stacksOf(m._sides);
  // With holes filled too, so the preview's Ones to Watch match its win chances
  if (m._fixed) {
    const f = simGame(playerModel, m._fixed[0], m._fixed[1], s.year * 1000 + m.wk * 10 + m.h, opp, later);
    m.psimFixed = Math.round(f.home * 1000) / 1000; m.watchFixed = watchOf(f); m.stacksFixed = stacksOf(m._fixed);
    delete m._fixed;
  }
  // Each side's starters, and its biggest swings among those still to kick off, for scratching a Bounty Board pick
  // ruled out before his game (below)
  m._yet = [0, 1].map((k) => ({ id: k ? m.a : m.h, starters: Object.fromEntries(m._sides[k].map((p) => [p.n, p])),
    next: g.watch.filter((x) => x.side === k && (m._sides[k].find((p) => p.n === x.n) || {}).left === 1).map(pickOf) }));
  delete m._sides; delete m._sp; delete m._later;
  const nm = (id) => s.teams.find((t) => t.id === id).name;
  console.log(`::notice::Week ${m.wk}: ${nm(m.h)} ${Math.round(m.psim * 100)}%${m.espn != null ? ` (ESPN ${Math.round(m.espn * 100)}%)` : ""} vs ${nm(m.a)} | watch ${m.watch.map((x) => `${x.n} for ${nm(x.id)} (${x.boomAt}+: ${x.boom}%, under ${x.bustAt}: ${x.bust}%)`).join("; ")}${m.stacks.length ? ` | stacks ${m.stacks.map((k) => `${k.qb}+${k.rec}`).join(", ")}` : ""}${m.holes ? ` | holes ${m.holes.map((x) => `${x.n} (${nm(x.id)}, ${x.why})`).join(", ")} -> ${nm(m.h)} ${Math.round(m.psimFixed * 100)}% if fixed` : ""}`);
}
// The playoffs' odds, one point per NFL week (history/odds_playoffs_<year>.json, saved by GitHub): the newest follows the
// games live (odds.js postseasonOdds, from the win chances above) and freezes when the next week kicks off. A finished
// season keeps only the halfway points of its two-week rounds; the season simulation has the rest.
const { postseasonOdds } = require("./odds");
for (const s of seasons) {
  const f = path.join(HISTORY, `odds_playoffs_${s.year}.json`), saved = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}, now = postseasonOdds(s);
  if (now) {
    const top = s.teams.filter((t) => now.t[t.id].c > 0).sort((a, b) => now.t[b.id].c - now.t[a.id].c);
    console.log(`::notice::${s.year} playoff odds at ${now.at}: ${top.map((t) => `${t.name} ${now.t[t.id].c}%`).join(", ")}; last place ${s.teams.filter((t) => now.t[t.id].l > 0).map((t) => `${t.name} ${now.t[t.id].l}%`).join(", ")}`);
    if (now.at > s.regWeeks && JSON.stringify(saved[now.at]) !== JSON.stringify(now.t)) { saved[now.at] = now.t;
      if (process.env.GITHUB_ACTIONS === "true") { fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(f, JSON.stringify(saved)); } }
  }
  if (s.odds) { delete s.odds.now;
    for (const at of Object.keys(saved).map(Number).sort((a, b) => a - b)) {
      if (s.done ? at % 1 === 0 : !now || at > now.at) continue;
      let i = s.odds.weeks.findIndex((N) => N >= at); if (i < 0) i = s.odds.weeks.length;
      s.odds.weeks.splice(i, 0, at);
      for (const t of s.teams) for (const k of ["c", "p", "l", "str", "far"]) s.odds.t[t.id][k].splice(i, 0, saved[at][t.id][k]);
    } }
  // Odds day by day (history/odds_daily_<year>.json, saved by GitHub): each day's latest title, playoff and last-place odds
  // (Eastern time), and the day each trade first showed up, so the Odds page shows a trade's effect when it happens.
  // A new file starts from each finished week's odds on the Tuesday that week ended.
  if (!s.done && s.odds) {
    const f = path.join(HISTORY, `odds_daily_${s.year}.json`), now = new Date(), i = s.odds.weeks.length - 1;
    const etDay = (d) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const vals = (k) => Object.fromEntries(s.teams.map((t) => [t.id, ["c", "p", "l"].map((m) => Math.round(s.odds.t[t.id][m][k] * 10) / 10)]));
    const tradeKey = (tr) => `${tr.wk}-${[...tr.teams].sort((a, b) => a - b).join("-")}`;
    let daily = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
    if (!daily) {
      // Week N ends the Tuesday after its Monday night game: Labor Day plus 8 days for week 1, a week later for each after
      const labor = new Date(Date.UTC(s.year, 8, 1)); while (labor.getUTCDay() !== 1) labor.setUTCDate(labor.getUTCDate() + 1);
      const weekEnd = (N) => { const d = new Date(labor); d.setUTCDate(d.getUTCDate() + (N === 0 ? 1 : 8 + 7 * (N - 1))); return d.toISOString().slice(0, 10); };
      daily = { days: {}, trades: {} };
      s.odds.weeks.forEach((N, k) => { if (k < i) daily.days[weekEnd(N)] = { wk: N, weekly: true, teams: vals(k) }; });
      // Earlier trades are placed the day after the week before them ended; this week's go on today
      for (const tr of s.trades) daily.trades[tradeKey(tr)] = tr.wk - 1 < s.odds.weeks[i] ? new Date(Date.parse(weekEnd(tr.wk - 1)) + 864e5).toISOString().slice(0, 10) : etDay(now);
    }
    const before = JSON.stringify(daily);
    daily.days[etDay(now)] = { wk: s.odds.weeks[i], t: now.toISOString(), teams: vals(i) };
    for (const tr of s.trades) if (!daily.trades[tradeKey(tr)]) daily.trades[tradeKey(tr)] = etDay(now);
    if (JSON.stringify(daily) !== before && process.env.GITHUB_ACTIONS === "true") { fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(f, JSON.stringify(daily)); }
    s.oddsDaily = daily;
  }
}
// Pregame win chances and Ones to Watch, frozen at kickoff for the Report Card (history/pregame_<year>.json,
// saved by GitHub): each game's last ones before any points were scored, as the lineups were set then
for (const s of seasons) {
  if (s.done) { for (const m of s.matchups) delete m._yet; continue; }
  const f = path.join(HISTORY, `pregame_${s.year}.json`), pre = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  let changed = false;
  // A two-week matchup's later weeks have their own boards, under <matchup>-<home>-<away>-<NFL week> (the first week's
  // keeps the matchup's key, with the matchup's pregame win chance); each says its NFL week (sp)
  const keyOf = (m) => { const sps = ((s.periods || {})[m.wk] || [m.wk]).map(Number).sort((a, b) => a - b), base = `${m.wk}-${m.h}-${m.a}`;
    return !m.watchSp || m.watchSp === sps[0] ? base : `${base}-${m.watchSp}`; };
  for (const m of s.matchups) if (m.live && m.psim != null && (m.watchSp ? m._spPre : !m.hp && !m.ap) && process.env.GITHUB_ACTIONS === "true") {
    const k = keyOf(m), watch = JSON.stringify(m.watch || []), stacks = JSON.stringify(m.stacks || []);
    if (!pre[k] || pre[k].p !== m.psim || pre[k].fixed !== m.psimFixed || pre[k].espn !== m.espn || JSON.stringify(pre[k].watch || []) !== watch || JSON.stringify(pre[k].stacks || []) !== stacks) {
      pre[k] = { p: m.psim, fixed: m.psimFixed, odds: winOdds(s, m), espn: m.espn, watch: m.watch, stacks: m.stacks, ...(m.watchSp ? { sp: m.watchSp } : {}), at: new Date().toISOString() }; changed = true; }
  }
  // Once a game is under way its Ones to Watch stay the ones picked at kickoff, with their pregame lines:
  // recomputed live they drift to whoever is left to play, which makes no sense mid-game
  const OUT = ["OUT", "INJURY_RESERVE", "SUSPENSION"];
  for (const m of s.matchups) {
    const k = keyOf(m), yet = m._yet, spPre = m._spPre; delete m._yet; delete m._spPre;
    if (!m.live || (m.watchSp ? spPre : !(m.hp || m.ap)) || !pre[k] || !pre[k].watch) continue;
    // Except a pick scratched before his own game kicks off (ruled out, not projected to play, or benched): his team's
    // biggest swing among the starters still to kick off takes his place, with lines from now. Sonny: Thursday's game
    // locked 2026 week 14's board with Gibbs still Alan's pick, though by Sunday ESPN didn't expect him to play.
    if (yet && process.env.GITHUB_ACTIONS === "true") pre[k].watch = pre[k].watch.map((x) => {
      const side = yet.find((y) => y.id === x.id); if (!side) return x;
      // (his points this week: in a two-week matchup's second week, the first week's don't count against a scratch)
      const p = side.starters[x.n];
      const why = !p ? "benched" : p.left !== 1 || p.pts - (p.early || 0) ? null : OUT.includes(p.inj) ? "ruled out" : !(p.proj > 0) ? "not expected to play" : null;
      const sub = why && side.next.find((y) => !pre[k].watch.some((w) => w.n === y.n));
      if (!sub) return x;
      (pre[k].scratched = pre[k].scratched || []).push({ id: x.id, n: x.n, pos: x.pos, pro: x.pro, why, by: sub.n, at: new Date().toISOString() });
      console.log(`::notice::Bounty Board: ${x.n} scratched (${why}) in week ${m.wk}, ${sub.n} takes his place`);
      changed = true;
      return { ...sub, was: x.n };
    });
    m.scratched = pre[k].scratched;
    const L = Object.assign({}, ...(m.watchSp ? [m.watchSp] : (s.periods || {})[m.wk] || [m.wk]).map((sp) => s.lineups[sp] || {}));
    m.watch = pre[k].watch.map((x) => ({ ...x, proj: x.proj ?? ((L[x.id] || []).find((p) => p.n === x.n) || {}).proj ?? null }));
    m.stacks = pre[k].stacks || []; m.watchLocked = true;
  }
  if (changed) { fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(f, JSON.stringify(pre)); }
}

// A Showdown: everything else in a live matchup is final and what's left on both sides is in one NFL game, like
// Bucky Irving vs Chuba Hubbard deciding Team Pillbert vs Dawgs on Monday night of 2026 week 12 (Sonny wanted those to
// feel special). Saved the first time it's seen (history/showdowns_<year>.json), so the site and the recap can tell
// it was decided that way once it's over.
for (const s of seasons) {
  if (s.done) continue;
  const f = path.join(HISTORY, `showdowns_${s.year}.json`), saved = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  let changed = false;
  for (const m of s.matchups) {
    // Only a coin flip (Luffy 40% to 60%) when it starts: a 42-point lead with one player each left, like Zoe's that
    // night, isn't a showdown. Once it is one it stays one while the game swings
    const k = `${m.wk}-${m.h}-${m.a}`;
    if (!m.live || m.win != null || !m.a || !(saved[k] || (m.psim >= 0.4 && m.psim <= 0.6))) continue;
    const sp = Math.max(...((s.periods || {})[m.wk] || [m.wk])), L = s.lineups[sp] || {}, opp = oppFor(s.year)[sp] || {};
    const left = (id) => (L[id] || []).filter((p) => p.slot !== "BN" && p.slot !== "IR" && (p.g === "pre" || p.g === "on"));
    const H = left(m.h), A = left(m.a);
    if (!H.length || !A.length) continue;
    const one = H[0].pro, game = [one, opp[one]].filter(Boolean);
    if (![...H, ...A].every((p) => game.includes(p.pro))) continue;
    const side = (ps) => ps.map(({ n, pos, pro, pts, proj }) => ({ n, pos, pro, pts, proj }));
    m.showdown = { game: game.join(" vs "), h: side(H), a: side(A) };
    if (!saved[k] && process.env.GITHUB_ACTIONS === "true") { saved[k] = { ...m.showdown, hp: m.hp, ap: m.ap, p: m.psim, at: new Date().toISOString() }; changed = true; }
  }
  if (changed) { fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(f, JSON.stringify(saved)); }
  if (Object.keys(saved).length) s.showdowns = saved;
  const nm = (id) => s.teams.find((t) => t.id === id).name;
  for (const m of s.matchups) if (m.showdown) console.log(`::notice::Showdown, week ${m.wk}: ${nm(m.h)} (${m.showdown.h.map((p) => p.n).join(", ")}) ${m.hp} vs ${nm(m.a)} (${m.showdown.a.map((p) => p.n).join(", ")}) ${m.ap}, all in ${m.showdown.game}`);
}

// Win and In: a regular-season game both teams go into needing (playoff odds 90%+ with a win and 10% or less with a
// loss, neither already in or out), a playoff game in all but name, like Kaushal vs Mekhi in 2026 week 14 with the 4 seed
// on it (Sonny wanted it treated like a Showdown). Saved when first seen (history/winin_<year>.json): once the week is
// final the odds move on, and the recap and the site still need to know
for (const s of seasons) {
  const f = path.join(HISTORY, `winin_${s.year}.json`), saved = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}, P = s.odds && s.odds.picture;
  let changed = false;
  if (!s.done && P) for (const m of s.matchups.filter((x) => x.wk === P.week + 1 && x.wk <= s.regWeeks && x.a)) {
    const need = (id) => { const t = P.teams[id]; return t && !(P.status || {})[id] && t.ifWin.p >= 90 && t.ifLose.p <= 10; }, k = `${m.wk}-${m.h}-${m.a}`;
    if (!need(m.h) || !need(m.a)) continue;
    m.winin = true;
    if (!saved[k] && process.env.GITHUB_ACTIONS === "true") { saved[k] = { at: new Date().toISOString(), h: [P.teams[m.h].ifWin.p, P.teams[m.h].ifLose.p], a: [P.teams[m.a].ifWin.p, P.teams[m.a].ifLose.p] }; changed = true; }
  }
  if (changed) { fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(f, JSON.stringify(saved)); }
  for (const m of s.matchups) if (saved[`${m.wk}-${m.h}-${m.a}`]) m.winin = true;
  const nm = (id) => s.teams.find((t) => t.id === id).name;
  for (const m of s.matchups.filter((x) => x.winin && !s.done && x.wk === s.curWeek)) console.log(`::notice::Win and In, week ${m.wk}: ${nm(m.h)} vs ${nm(m.a)}`);
}

// The site's look back at past Ones to Watch: the picks frozen at kickoff, for every season that has them
for (const s of seasons) {
  const f = path.join(HISTORY, `pregame_${s.year}.json`);
  if (!fs.existsSync(f)) continue;
  s.pregame = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(f, "utf8"))).filter(([, v]) => v.watch && v.watch.length).map(([k, v]) => [k, { p: v.p, espn: v.espn, watch: v.watch, stacks: v.stacks || [], scratched: v.scratched, sp: v.sp }]));
}

// In-game win chance history: GitHub saves one point per update while a week is under way
// (history/live_<year>.json, kept in the repo). Local builds only read it.
if (process.env.GITHUB_ACTIONS === "true") for (const { matchups, wp, histFile } of pendingHistory) {
  let changed = false;
  const now = Date.now();
  for (const m of matchups) {
    const key = `${m.wk}-${m.h}-${m.a}`, pts = wp[key];
    if (m.live && m.psim != null && (m.on || m.hp || m.ap)) {
      const p = Math.round(m.psim * 1000) / 1000, last = pts && pts[pts.length - 1];
      // The second build of a run sees the same data: one point per update
      if (last && now - last[0] < 10 * 60e3 && last[1] === p && last[2] === m.hp && last[3] === m.ap) continue;
      // [time, Luffy, home points, away points, plays (filled in by live.js), ESPN's own live chance]
      (wp[key] = wp[key] || []).push([now, p, m.hp, m.ap, null, m.espn ?? null]);
      changed = true;
    } else if (pts && m.win !== null && !m.live) {
      const fin = m.win === m.h ? 1 : m.win === m.a ? 0 : 0.5;
      if (pts[pts.length - 1][1] !== fin || pts[pts.length - 1][2] !== m.hp) { pts.push([now, fin, m.hp, m.ap, null, fin]); changed = true; }
    }
  }
  if (changed) { fs.mkdirSync(HISTORY, { recursive: true }); fs.writeFileSync(histFile, JSON.stringify(wp)); }
}

// House style for the AI writer's text: Zoe's nickname is written Z², however it comes out, and the
// win-chance model is always Luffy (older stories called it "the model")
const polish = (text) => text.replace(/\bZ[ -]?squared\b|\bZ\^2/gi, "Z²").replace(/\bin the model\b(?!s)/g, "in Luffy's eyes").replace(/\b[Tt]he [Mm]odel\b(?!s)/g, "Luffy");
// AI-written news saved by news.js (news/*.json), newest first, plus each team's latest bio
const NEWSDIR = path.join(__dirname, "news");
const articles = fs.existsSync(NEWSDIR) ? fs.readdirSync(NEWSDIR).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(polish(fs.readFileSync(path.join(NEWSDIR, f), "utf8")))) : [];
// One account per fan: the same name or handle under a new one goes back to the first (fans.js)
require("./fans").mergeFans(articles);
articles.sort((a, b) => b.year - a.year || (b.wk ?? 99) - (a.wk ?? 99) || b.created.localeCompare(a.created));
const bios = {};
for (const a of [...articles].reverse()) if (a.bios) for (const id in a.bios) (bios[a.year] = bios[a.year] || {})[id] = { wk: a.wk, bio: a.bios[id] };
// Each story's in-world publish time and each post's time (see when.js); the page hides posts whose time hasn't come
const { published, postTime } = require("./when");
const periodsOf = Object.fromEntries(seasons.map((s) => [s.year, s.periods]));
const news = { articles: articles.map(({ usage, model, bios: _b, ...a }) => {
  const pub = published(a, periodsOf[a.year]);
  return pub ? { ...a, published: pub.toISOString(), social: (a.social || []).map((p, i) => ({ ...p, at: postTime(a, pub, p, i, periodsOf[a.year]).toISOString() })) } : a;
}), bios };

// Where everyone was each season (hand-maintained, data/locations.json)
const locations = exists("locations.json") ? load("locations.json") : null;
// Stable manager order (first season they appear, then team ID) so badge colors never shuffle
const order = [];
for (const s of seasons) for (const t of [...s.teams].sort((a, b) => a.id - b.id)) for (const k of [t.mgr, ...(t.eras || []).map((e) => e.mgr)]) if (!order.includes(k)) order.push(k);
const orderedManagers = Object.fromEntries(order.filter((k) => managers[k]).map((k) => [k, managers[k]]));
// Awards ceremony decks (deck.js, saved once per finished season in archive/decks) go out with the site
const decks = (() => { const dir = path.join(__dirname, "archive", "decks"); if (!fs.existsSync(dir)) return [];
  fs.mkdirSync(path.join(__dirname, "public", "decks"), { recursive: true });
  return fs.readdirSync(dir).filter((f) => /^awards-\d{4}\.pptx$/.test(f)).map((f) => { fs.copyFileSync(path.join(dir, f), path.join(__dirname, "public", "decks", f)); return +f.match(/\d{4}/)[0]; }); })();
// Account bios the fans and pundits wrote for themselves (news.js, history/bios.json)
const fanBios = fs.existsSync(path.join(HISTORY, "bios.json")) ? JSON.parse(fs.readFileSync(path.join(HISTORY, "bios.json"), "utf8")) : {};
// The year each player came into the NFL, for the Shanks award (rookies.js, archive/rookies.json); only years the league has played
const rookies = (() => { const f = path.join(__dirname, "archive", "rookies.json"); if (!fs.existsSync(f)) return {};
  return Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(f, "utf8"))).filter(([, y]) => y >= 2023)); })();
const dataJs = "window.LEAGUE = " + JSON.stringify({ league: "Buckaroo Football League", firstYear: 2023, built: new Date().toISOString(), managers: orderedManagers, seasons, locations, news, nflStatus, decks, fanBios, espnIds: ESPN_ID, rookies }) + ";\n";
fs.mkdirSync(path.join(__dirname, "site"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "site", "data.js"), dataJs);
// public/ is the standalone website: site/index.html is a page body, so give it a full document shell
const PUB = path.join(__dirname, "public");
fs.mkdirSync(PUB, { recursive: true });
// site/index.html is a shell: each "<!-- include: <file> -->" line is swapped for that file under site/ (the stylesheet and
// the script by area, all one script in one scope), so the page goes out as the single file it always was
const SITE = path.join(__dirname, "site");
const shell = fs.readFileSync(path.join(SITE, "index.html"), "utf8").replace(/^<!-- include: (\S+) -->\n/gm, (_, f) => fs.readFileSync(path.join(SITE, f), "utf8"));
// data.js gets a version stamp so a fresh page never pairs with a cached copy of old data
// The cast (site/cast.js, shared with news.js) goes into the page itself
const page = shell.replace('<script src="data.js">', `<script src="data.js?v=${Date.now()}">`)
  .replace('<script src="cast.js"></script>', () => `<script>\n${fs.readFileSync(path.join(__dirname, "site", "cast.js"), "utf8")}</script>`);
fs.writeFileSync(path.join(PUB, "index.html"), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="robots" content="noindex">\n<meta http-equiv="Cache-Control" content="no-cache">\n<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>\n</head>\n<body>\n${page}\n</body>\n</html>\n`);
fs.writeFileSync(path.join(PUB, "data.js"), dataJs);
fs.writeFileSync(path.join(PUB, ".nojekyll"), "");
// Saved team logos (archive/logos/, see fetch.js) go out with the site, archived seasons included
{ const dir = path.join(__dirname, "archive", "logos"); if (fs.existsSync(dir)) { fs.mkdirSync(path.join(PUB, "logos"), { recursive: true }); for (const f of fs.readdirSync(dir)) fs.copyFileSync(path.join(dir, f), path.join(PUB, "logos", f)); } }
console.log("wrote public/ and site/data.js", (Buffer.byteLength(dataJs) / 1024).toFixed(0) + " KB");
// A finished season's championship banner (designed ahead, through 2035) and Hall of Shame mark (often built off the lore) are one of a kind
// (BANNER_FORM and SHAME in site/js/awards.js): flag any season still borrowing an unused design, or out of designs
try {
  const { run } = require("./sitecode");
  for (const w of run(`D.seasons.filter((s) => s.done).flatMap((s) => { const y = s.year, out = [], fin = D.seasons.filter((x) => x.done).map((x) => x.year);
    if (!BANNER_FORM[y]) out.push(\`\${y} has no banner of its own (BANNER_FORM); using \${uniqueForm(y, BANNER_FORM, BANNER_FORMS, fin) || "a repeat of the point, out of designs"}: draw a new one, majestic, never a repeat\`);
    if (bumLoser(s) && !SHAME[y]) out.push(\`\${y} has no Hall of Shame mark of its own (SHAME); using \${uniqueForm(y, Object.fromEntries(Object.entries(SHAME).map(([k, v]) => [k, v.form])), SHAME_FORMS, D.seasons.filter((x) => bumLoser(x)).map((x) => x.year)) || "a repeat of the toilet paper, out of designs"}: design one with Sonny, from the season's lore\`);
    return out; })`)) console.log(`::warning::${w}`);
} catch (e) { console.log(`::warning::Banner and shame check failed: ${e.message}`); }
