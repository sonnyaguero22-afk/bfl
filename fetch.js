// Downloads raw ESPN data for the given seasons into data/.
// Usage: node fetch.js 2023 2024 2025   or   node fetch.js current
// Login comes from the ESPN_S2 / ESPN_SWID environment variables (GitHub secrets),
// or from espn-login.txt on this computer. Never prints those values.
const fs = require("fs");
const path = require("path");
const LEAGUE = 198668966;
const DATA = path.join(__dirname, "data");
const BASE = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl";

function cookie() {
  if (process.env.ESPN_S2 && process.env.ESPN_SWID) return `espn_s2=${process.env.ESPN_S2.trim()}; SWID=${process.env.ESPN_SWID.trim()}`;
  const home = process.env.USERPROFILE || "";
  const spots = [
    path.join(home, "Desktop", "espn-login.txt"),
    path.join(home, "OneDrive", "Desktop", "espn-login.txt"),
    path.join(__dirname, "espn-login.txt"),
  ];
  const f = spots.find((p) => fs.existsSync(p) && /espn_s2\s*=\s*\S/i.test(fs.readFileSync(p, "utf8")));
  if (!f) return "";
  const txt = fs.readFileSync(f, "utf8");
  const get = (k) => ((txt.match(new RegExp(`^\\s*${k}\\s*=\\s*(.+?)\\s*$`, "mi")) || [])[1] || "").replace(/^"|"$/g, "");
  const s2 = get("espn_s2"), swid = get("SWID");
  return s2 && swid ? `espn_s2=${s2}; SWID=${swid}` : "";
}
const COOKIE = cookie();

async function get(url, file, headers = {}) {
  const res = await fetch(url, { headers: { ...(COOKIE ? { cookie: COOKIE } : {}), ...headers } });
  const body = await res.text();
  if (res.status === 200) fs.writeFileSync(path.join(DATA, file), body);
  return res.status;
}

(async () => {
  fs.mkdirSync(DATA, { recursive: true });
  console.log(COOKIE ? "Using ESPN login from espn-login.txt" : "No ESPN login found; public data only");
  // "current" = this NFL season (a new season's league exists from August on)
  const now = new Date();
  const current = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const seasons = process.argv.slice(2).map((a) => (a === "current" ? current : +a));
  const nowWeek = {}; // each season's NFL week by ESPN's fantasy clock
  for (const y of seasons) {
    const lg = `${BASE}/seasons/${y}/segments/0/leagues/${LEAGUE}`;
    const st = await get(`${lg}?view=mTeam&view=mRoster&view=mMatchupScore&view=mSettings&view=mStandings&view=mDraftDetail&view=mNav&view=mBoxscore`, `league_${y}.json`);
    if (st !== 200) {
      console.log(`${y}: ESPN said ${st}${st === 401 ? " (ESPN login missing or expired: update the ESPN_S2 and ESPN_SWID secrets)" : ""}`);
      process.exitCode = 1; // fail the run so GitHub emails the owner
      continue;
    }
    const L = JSON.parse(fs.readFileSync(path.join(DATA, `league_${y}.json`), "utf8"));
    const last = L.status.latestScoringPeriod || L.status.finalScoringPeriod;
    nowWeek[y] = L.status.latestScoringPeriod;
    await get(`${BASE}/seasons/${y}/players?scoringPeriodId=0&view=players_wl`, `players_${y}.json`, { "x-fantasy-filter": '{"filterActive":null}' });
    // NFL bye weeks, to tell a player on bye from one who didn't play
    await get(`${BASE}/seasons/${y}?view=proTeamSchedules_wl`, `proteams_${y}.json`);
    for (let w = 1; w <= last; w++) {
      await get(`${lg}?view=mMatchupScore&view=mBoxscore&scoringPeriodId=${w}`, `wk_${y}_${w}.json`);
      await get(`${lg}?view=mTransactions2&scoringPeriodId=${w}`, `tx_${y}_${w}.json`);
    }
    // Team logos, saved with the site so they show even where ESPN won't serve them to other pages (custom uploads)
    for (const t of L.teams || []) { if (!t.logo || /default_logos/.test(t.logo)) continue;
      try { const res = await fetch(t.logo, { headers: COOKIE && /espn\.com/.test(t.logo) ? { cookie: COOKIE } : {} }), type = res.headers.get("content-type") || "";
        const ext = /svg/.test(type) ? "svg" : /png/.test(type) ? "png" : /webp/.test(type) ? "webp" : /gif/.test(type) ? "gif" : /jpe?g/.test(type) ? "jpg" : null;
        // archive/logos/ is saved with the repo, so a logo outlives the season (and its ESPN link)
        if (res.ok && ext) { const dir = path.join(__dirname, "archive", "logos"); fs.mkdirSync(dir, { recursive: true });
          for (const old of fs.readdirSync(dir).filter((x) => x.startsWith(`${y}_${t.id}.`))) fs.unlinkSync(path.join(dir, old));
          fs.writeFileSync(path.join(dir, `${y}_${t.id}.${ext}`), Buffer.from(await res.arrayBuffer())); }
        console.log(`::notice::logo for team ${t.id}: ${res.status} ${type}${res.ok && ext ? "" : " (not saved)"}`); } catch (e) { console.log(`::warning::logo for team ${t.id}: ${e.message}`); } }
    // The top of the waiver wire (free agents and players on waivers), with every week's points and this week's projection
    if (!L.status.isExpired) await get(`${lg}?view=kona_player_info&scoringPeriodId=${last}`, `freeagents_${y}.json`, {
      "x-fantasy-filter": JSON.stringify({ players: { filterStatus: { value: ["FREEAGENT", "WAIVERS"] }, filterSlotIds: { value: [0, 2, 4, 6, 17, 16] }, limit: 120,
        sortPercOwned: { sortPriority: 1, sortAsc: false }, filterStatsForTopScoringPeriodIds: { value: last + 1, additionalValue: [`00${y}`, `10${y}`] } } }),
    });
    // Weekly points for every player who was traded, rostered or not, so a trade story can count what he scored as a free agent
    const traded = new Set();
    for (let w = 1; w <= last; w++) { try { const T = JSON.parse(fs.readFileSync(path.join(DATA, `tx_${y}_${w}.json`), "utf8"));
      for (const t of T.transactions || []) if (/TRADE/.test(t.type || "")) for (const it of t.items || []) if (it.playerId > 0) traded.add(it.playerId); } catch {} }
    if (traded.size) await get(`${lg}?view=kona_player_info&scoringPeriodId=${last}`, `traded_${y}.json`, {
      "x-fantasy-filter": JSON.stringify({ players: { filterIds: { value: [...traded] }, filterStatsForTopScoringPeriodIds: { value: last + 1, additionalValue: [`00${y}`] } } }),
    });
    // Every rostered player's injury status (the box score views leave it out), for lineups, rosters and injury news
    if (!L.status.isExpired) await get(`${lg}?view=kona_player_info&scoringPeriodId=${last}`, `rostered_${y}.json`, {
      "x-fantasy-filter": JSON.stringify({ players: { filterStatus: { value: ["ONTEAM"] }, limit: 300 } }),
    });
    // Activity feed (has full trade details when logged in)
    await get(`${lg}/communication/?view=kona_league_communication`, `comm_${y}.json`, {
      "x-fantasy-filter": JSON.stringify({ topics: { filterType: { value: ["ACTIVITY_TRANSACTIONS"] }, limit: 1000, limitPerMessageSet: { value: 25 }, offset: 0, sortMessageDate: { sortPriority: 1, sortAsc: false }, sortFor: { sortPriority: 2, sortAsc: false }, filterIncludeMessageTypeIds: { value: [178, 180, 179, 239, 181, 244] } } }),
    });
    console.log(`${y}: ${L.teams.length} teams, ${last} weeks downloaded`);
  }
  // Past seasons' NFL schedules (opponents and byes), saved once to archive/ (public info, no account IDs)
  const ARCHIVE = path.join(__dirname, "archive");
  for (let y = 2023; y < current; y++) {
    const f = path.join(ARCHIVE, `nfl_${y}.json`);
    if (fs.existsSync(f)) continue;
    try {
      const res = await fetch(`${BASE}/seasons/${y}?view=proTeamSchedules_wl`);
      if (!res.ok) { console.log(`${y} NFL schedule: ESPN said ${res.status}`); continue; }
      const teams = (((await res.json()).settings || {}).proTeams || []);
      const games = {};
      for (const t of teams) for (const [wk, gs] of Object.entries(t.proGamesByScoringPeriod || {})) for (const g of gs) {
        const k = `${g.homeProTeamId}-${g.awayProTeamId}`;
        if (!(games[wk] = games[wk] || []).some((x) => `${x[0]}-${x[1]}` === k)) games[wk].push([g.homeProTeamId, g.awayProTeamId]);
      }
      fs.mkdirSync(ARCHIVE, { recursive: true });
      fs.writeFileSync(f, JSON.stringify({ byes: Object.fromEntries(teams.map((t) => [t.id, t.byeWeek])), games }));
      console.log(`${y} NFL schedule saved`);
    } catch (err) { console.log(`${y} NFL schedule unavailable (${err.message})`); }
  }
  // The NFL scoring plays of each finished season's Buckaroo Bowl and Bum Bowl weeks, saved once to archive/
  // (public NFL data), so the Bowl articles can tell the games in the order things happened
  for (let y = 2023; y <= current; y++) {
    const A = path.join(ARCHIVE, `${y}.json`), f = path.join(ARCHIVE, `plays_${y}.json`);
    if (!fs.existsSync(A) || fs.existsSync(f)) continue;
    try {
      const s = JSON.parse(fs.readFileSync(A, "utf8")).season, bw = s.regWeeks + (s.playoffTeams >= 3 ? 2 : 1);
      const weeks = [...new Set([bw - 1, bw].flatMap((w) => ((s.periods || {})[w] || [w]).map(Number)))].sort((a, b) => a - b);
      const out = {};
      for (const w of weeks) {
        const sb = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${y}&seasontype=2&week=${w}`)).json();
        out[w] = [];
        for (const ev of sb.events || []) {
          const sum = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${ev.id}`)).json();
          out[w].push({ game: ev.shortName, start: ev.date, plays: (sum.scoringPlays || []).map((p) => ({ q: p.period && p.period.number, clock: p.clock && p.clock.displayValue, team: p.team && p.team.abbreviation, type: p.scoringType && p.scoringType.abbreviation, text: p.text })) });
        }
      }
      if (!Object.values(out).some((g) => g.length)) { console.log(`${y} Bowl-week plays: none returned`); continue; }
      fs.writeFileSync(f, JSON.stringify(out));
      console.log(`${y} Bowl-week scoring plays saved (NFL weeks ${weeks.join(", ")})`);
    } catch (err) { console.log(`${y} Bowl-week plays unavailable (${err.message})`); }
  }
  // NFL game states and clocks, so live win chances know who still has to play
  if (process.argv.slice(2).includes("current")) {
    try {
      const res = await fetch("https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard");
      if (res.ok) { let text = await res.text();
        // Fantasy moves on to the next NFL week on Tuesday morning, the scoreboard not until Wednesday; in between, ask for
        // the fantasy week's games, or the build has no clock: in 2026's two-week semifinals Luffy's chances went missing
        const sb = JSON.parse(text), wk = nowWeek[current];
        if (wk && sb.season && sb.season.type === 2 && sb.season.year === current && sb.week && sb.week.number !== wk && wk <= 18) {
          const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${current}&seasontype=2&week=${wk}`);
          if (r.ok) { const t = await r.text(), x = JSON.parse(t); if ((x.events || []).length && x.week && x.week.number === wk) { text = t; console.log(`NFL scoreboard is on week ${sb.week.number}; using week ${wk}'s`); } } }
        fs.writeFileSync(path.join(DATA, "nfl_scoreboard.json"), text); console.log("NFL scoreboard saved"); }
    } catch (err) { console.log(`NFL scoreboard unavailable (${err.message})`); }
    // ESPN's NFL injury report: expected return dates and a line on each injury, which the fantasy views leave out
    try {
      const res = await fetch("https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries");
      if (res.ok) { fs.writeFileSync(path.join(DATA, "nfl_injuries.json"), await res.text()); console.log("NFL injury report saved"); }
    } catch (err) { console.log(`NFL injury report unavailable (${err.message})`); }
  }
})();
