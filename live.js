// Live social posts during games. Each update compares this week's scores, win chances and
// players' points with the last update (history/livestate_<year>.json), and when something
// happened (a touchdown, a big play, a turnover, an injury, a lead change, a big swing, a Bounty Board pick's Gear 5 or Seastoned game, a
// final), and when anyone picks up or drops a player (waivers or free agency, any day of the week),
// asks Claude for a few posts reacting to it, saved to news/live-<year>-<week>.json.
// At most 2 batches (calls) an hour and 20 a day; plays that hit a cap wait for the next run.
// Runs in GitHub Actions after build.js; quiet updates make no API call.
// Usage: node live.js            (post if anything happened)
//        node live.js --dry-run  (print the events; no API calls, nothing saved)
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
// The prompt text (the asks for game-day batches and chatter) lives in prompts/live.js
const prompts = require("./prompts/live");
const { REGULARS, S, SYSTEM, SOCIAL, LORE, NEWS, who, nameAt, QUOTES, quoteTeam, missingStars, NAMESAKES, NAMESAKE_AWARD, awardRaces, threadPosts, stageOf, D, playoffWeekFacts, postseasonHistory, mgrAt, trackNote, STRAWHATS } = require("./news");

const MODEL = "claude-sonnet-5-5"; // short posts, many times a game day; the articles stay on Opus
const MAX_BATCHES_PER_DAY = 20;    // keeps a wild Sunday's cost predictable
const CRASH_DAY = 2, CRASH_REST = 4 * 864e5; // crashouts a day, and how long a fan who had one rests
const MAX_BATCHES_PER_HOUR = 2;    // spreads them out, so night games get posts too
const BIG_PLAY = 8;                // points a starter gains between updates to count as a big play
const BIG_SWING = 0.2;             // change in win chance between updates worth reacting to
const DECIDED = 0.05;              // a win chance this close to 0% or 100% is a game that's over in all but name
const HOLD_HOURS = 3;              // how long plays that hit the hourly cap wait for a free slot before they're old news
const DECIDER_HOURS = 6;           // how long before the last kickoff a playoff matchup it decides gets its buildup
const DRY = process.argv.includes("--dry-run");

// The season in progress, or one whose last week just ended: the Buckaroo Bowl's final makes ESPN call the season over,
// and the champion's moment mustn't be lost to that, so a finished season stays live until its last finals are posted
const stateOf = (y) => path.join(__dirname, "history", `livestate_${y}.json`), lastWk = (s) => Math.max(...s.matchups.map((m) => m.wk));
const cur = Object.values(S).filter((s) => !s.done).sort((a, b) => b.year - a.year)[0] || Object.values(S).filter((s) => s.done && s.year >= 2026 && fs.existsSync(stateOf(s.year))).sort((a, b) => b.year - a.year)
  .find((s) => { const st = JSON.parse(fs.readFileSync(stateOf(s.year), "utf8")); return st.wk === lastWk(s) && Object.values(st.games || {}).some((g) => g.win == null); });
if (!cur) { console.log("No season in progress."); process.exit(0); }
const W = cur.done ? lastWk(cur) : cur.curWeek, games = cur.matchups.filter((m) => m.wk === W && m.a);
const STATE = stateOf(cur.year);
const FEED = path.join(NEWS, `live-${cur.year}-${W}.json`);
const pct = (p) => `${Math.round(p * 100)}%`;
const team = (id) => who(cur.byId[id], W);

const PLAYS = ["ptd", "rtd", "ctd", "dtd", "fg", "to"];
// "caught a touchdown", "threw 2 touchdown passes and an interception"...
const n2 = (k, one, many) => (k === 1 ? one : `${k} ${many}`);
function told(d, pos) {
  const out = [];
  if (d.ptd) out.push(`threw ${n2(d.ptd, "a touchdown pass", "touchdown passes")}`);
  if (d.rtd) out.push(`ran in ${n2(d.rtd, "a touchdown", "touchdowns")}`);
  if (d.ctd) out.push(`caught ${n2(d.ctd, "a touchdown", "touchdowns")}`);
  if (d.dtd) out.push(`scored ${n2(d.dtd, "a defensive or return touchdown", "defensive or return touchdowns")}`);
  if (d.fg) out.push(`kicked ${n2(d.fg, "a field goal", "field goals")}`);
  if (d.to && pos !== "D/ST") out.push(pos === "QB" ? `turned it over (${n2(d.to, "an interception or fumble", "interceptions or fumbles")})` : `lost ${n2(d.to, "a fumble", "fumbles")}`);
  return out.join(" and ");
}
// Short label for the chart: "TD", "2 TD", "FG", "TO"
const tag = (d) => { const td = d.ptd + d.rtd + d.ctd + d.dtd; return td ? (td > 1 ? `${td} TD` : "TD") : d.fg ? "FG" : d.to ? "TO" : ""; };
// Where a starter's NFL game stands, so the posts don't treat a finished game as one to come
const GAME = { pre: "yet to play", on: "playing now", done: "game over" };
// ESPN's injury designations, in words
const INJ = { QUESTIONABLE: "questionable", DOUBTFUL: "doubtful", OUT: "out", INJURY_RESERVE: "on injured reserve", SUSPENSION: "suspended", DAY_TO_DAY: "day to day" };
const injured = (s) => INJ[s] || (s ? s.toLowerCase().replace(/_/g, " ") : "");

// What the scoreboard looks like right now. In a two-week matchup (the semifinals) the NFL week on is its latest with
// lineups, and the Bowl after it is a week ahead of its number; SP is that week, SPS all of the matchup's
const SPS = ((cur.periods || {})[W] || [W]).map(Number).sort((a, b) => a - b), SP = [...SPS].reverse().find((sp) => cur.lineups[sp]) ?? W;
const starters = (id) => ((cur.lineups[SP] || {})[id] || []).filter((p) => p.slot !== "BN" && p.slot !== "IR");
const now = {
  wk: W, sp: SP,
  games: Object.fromEntries(games.map((m) => [`${m.h}-${m.a}`, { hp: m.hp, ap: m.ap, p: m.psim, win: m.win }])),
  // Each starter's points and scoring plays so far: [points, TD passes, rushing TDs, receiving TDs, D/ST TDs, field goals, turnovers]
  players: Object.fromEntries(games.flatMap((m) => [m.h, m.a]).flatMap((id) => starters(id).map((p) => [`${id}|${p.n}`, [p.pts, ...PLAYS.map((k) => (p.x || {})[k] || 0)]]))),
  moves: cur.moves.map((m) => `${m.date}|${m.tm}`),
  // Each starter's injury designation, to catch a player getting hurt mid-game or ruled out before his game
  inj: Object.fromEntries(games.flatMap((m) => [m.h, m.a]).flatMap((id) => starters(id).filter((p) => p.inj).map((p) => [`${id}|${p.n}`, p.inj]))),
  // Starters whose NFL game is over, so a Bounty Board pick's Seastoned is told once, when his game ends
  // Bounty Board picks scratched before their game (build.js), so each swap is told once
  scratched: Object.fromEntries(games.flatMap((m) => (m.scratched || []).map((x) => [`${m.h}-${m.a}|${x.n}`, x.by]))),
  done: Object.fromEntries(games.flatMap((m) => [m.h, m.a]).flatMap((id) => starters(id).filter((p) => p.g === "done").map((p) => [`${id}|${p.n}`, 1]))),
  // Players a manager vowed to start in this week's final word (QUOTES) who are now on his bench
  benched: (QUOTES[`final-${cur.year}-${W}`] || []).filter((q) => { const t = quoteTeam(q, cur, W);
    return q.starting && t && ((cur.lineups[SP] || {})[t.id] || []).some((p) => p.n === q.starting && (p.slot === "BN" || p.slot === "IR")); }).map((q) => q.starting),
  // Every rostered player's injury status, for injury news between games
  // status|expected return|out for the season, so a new designation, a moved return date and a comeback all count as news
  rinj: Object.fromEntries(Object.entries(cur.rosters || {}).flatMap(([id, ps]) => ps.filter((p) => p.inj).map((p) => [`${id}|${p.n}`, `${p.inj}|${p.injBack || ""}|${p.injSeason ? 1 : ""}`]))),
  // The playoff picture, for standings news as it happens: clinches and eliminations (odds.js), seeds, playoff odds
  status: Object.fromEntries(cur.teams.map((t) => [t.id, ((cur.odds && cur.odds.picture && cur.odds.picture.status) || {})[t.id] || null])),
  top: Object.fromEntries(cur.teams.map((t) => [t.id, ((cur.odds && cur.odds.picture && cur.odds.picture.seed) || {})[t.id] || null])),
  seed: Object.fromEntries(cur.teams.map((t) => [t.id, t.seed || null])),
  // Games down to a Showdown (one NFL game left, both sides in it), so each one is announced once
  showdowns: games.filter((m) => m.showdown).map((m) => `${m.h}-${m.a}`),
  // Playoff matchups that tonight's last kickoff decides (below), so each buildup is posted once
  deciders: [],
  // The Four Emperors (the top four Laboon ratings, from the site's own code), so a crown changing hands is news
  emperors: (() => { try { return JSON.parse(require("./sitecode").run("JSON.stringify(emperors().map((e) => e.k))")); } catch { return null; } })(),
  // Each team's name and abbreviation, so a rename is news (it's then saved to history/names_<year>.json for the recap)
  names: Object.fromEntries(cur.teams.map((t) => [t.id, `${nameAt(t, W)}|${t.abbrev || ""}`])),
  // Two-week matchups whose first week's scoring is over (build.js m.leg), so the end of week 1 is told once
  legs: games.filter((m) => m.leg && m.win == null && ((m.leg.at === 1 && m.leg.over) || m.leg.pre)).map((m) => `${m.h}-${m.a}`),
  podds: Object.fromEntries(cur.teams.map((t) => { const o = cur.odds && cur.odds.t && cur.odds.t[t.id]; return [t.id, o ? Math.round(o.p[o.p.length - 1]) : null]; })),
  at: Date.now(),
};
const before = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : null;
const save = () => { if (!DRY) { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(now)); } };

// A postseason final says what it decided: a champion, a team into the Bowl (or the next round) and one whose season is
// over, last place in the Bum Bowl, or a team safe from last on the consolation ladder
function postseasonFinal(m, b, label) {
  const st = stageOf(cur, m); if (!st || b.win === 0) return null;
  const lo = b.win === m.h ? m.a : m.h, wn = team(b.win), ln = team(lo), sc = `${Math.max(b.hp, b.ap)} to ${Math.min(b.hp, b.ap)}`;
  const hist = (id) => postseasonHistory(mgrAt(cur.byId[id], W), cur.year, W);
  if (st.kind === "bowl") { const h = hist(b.win), r = hist(lo);
    return `CHAMPION: ${wn} won ${st.name}, beating ${ln} ${sc}: the ${cur.year} Buckaroo Football League champion. ${h.n_titles ? `Title No. ${h.n_titles + 1} for its manager (before: ${h.titles})` : "Its manager's first title, which puts him in Laugh Tale, the Hall of Fame"}; ฿300M of bounty, the gold trophy and rings for his players come with it. ${ln} finishes second${r.buckaroo_bowl_losses ? ` (its manager also lost the Bowl in ${r.buckaroo_bowl_losses})` : ""} (${label})`; }
  if (st.kind === "winin") return `PLAYOFF FINAL: ${wn} beat ${ln} ${sc} in a Win and In game, a playoff game in all but name, and takes the playoff spot; ${ln}'s season is over (${label})`;
  if (st.kind === "playoff") return `PLAYOFF FINAL: ${wn} beat ${ln} ${sc} in the ${st.name.toLowerCase()} and advances ${st.next ? `to ${st.next}` : "to the next round"}; ${ln}'s title hopes are over (${label})`;
  if (st.kind === "bum") return `BUM BOWL FINAL: ${ln} lost the Bum Bowl to ${wn}, ${sc}, and finishes last in the league; the Marines collect the ฿25M fine, and ${wn} escapes (${label})`;
  if (st.kind === "ladder") return `LADDER FINAL: ${wn} beat ${ln} ${sc} on the consolation ladder and is safe from last place; ${ln} drops toward the Bum Bowl (${label})`;
  return `FINAL: ${wn} won ${sc} in the ${st.name.toLowerCase()} game (${label})`;
}
// What changed since the last update
const events = [], plays = {};
if (before && before.wk === W) {
  for (const m of games) {
    const k = `${m.h}-${m.a}`, a = before.games[k], b = now.games[k];
    if (!a || !b) continue;
    const label = `${team(m.h)} vs ${team(m.a)}`;
    if (b.win != null && a.win == null) events.push(postseasonFinal(m, b, label) || `FINAL: ${team(b.win === 0 ? m.h : b.win)} ${b.win === 0 ? "tied" : "won"}, ${Math.max(b.hp, b.ap)} to ${Math.min(b.hp, b.ap)} (${label})`);
    else {
      const lead = (g) => Math.sign(g.hp - g.ap);
      if (a.hp + a.ap > 0 && lead(a) !== 0 && lead(b) !== 0 && lead(a) !== lead(b)) events.push(`LEAD CHANGE: ${team(b.hp > b.ap ? m.h : m.a)} now leads ${Math.max(b.hp, b.ap)} to ${Math.min(b.hp, b.ap)} (${label})`);
      // A swing with no points scored comes from lineup changes or injury news, not from the games
      const quiet = a.hp === b.hp && a.ap === b.ap;
      if (a.p != null && b.p != null && Math.abs(b.p - a.p) >= BIG_SWING) events.push(`SWING: ${team(m.h)}'s win chance went ${pct(a.p)} to ${pct(b.p)} (${label}, now ${b.hp} to ${b.ap}${quiet ? "; no points were scored since the last update, so this came from a lineup change or injury news, not a play" : ""})`);
    }
    for (const x of m.scratched || []) if (!(before.scratched || {})[`${k}|${x.n}`]) {
      const y = (m.watch || []).find((w) => w.n === x.by);
      events.push(`SCRATCHED: Bounty Board pick ${x.n} (${x.pos}, ${x.pro}) was ${x.why} before his game, so the bounty moved to ${x.by}${y ? `, whose lines are ${y.boomAt}+ points (a ${y.boom}% win chance) and under ${y.bustAt} (${y.bust}%)` : ""}, for ${team(x.id)} (${label})`);
    }
    const list = [];
    // Player by player only within one NFL week: a two-week matchup's second week starts everyone back at zero
    if ((before.sp ?? before.wk) === SP) for (const id of [m.h, m.a]) for (const p of starters(id)) {
      const k = `${id}|${p.n}`, nowP = now.players[k];
      // Saves from before scoring plays were kept only have points: count his plays so far as already seen
      const old = before.players[k] == null ? [0, 0, 0, 0, 0, 0, 0] : Array.isArray(before.players[k]) ? before.players[k] : [before.players[k], ...nowP.slice(1)];
      const was = old[0], gain = Math.round((p.pts - was) * 10) / 10;
      const d = Object.fromEntries(PLAYS.map((q, i) => [q, Math.max(0, nowP[i + 1] - old[i + 1])]));
      const what = told(d, p.pos), status = p.g ? `, ${GAME[p.g]}` : "";
      if (d.ptd + d.rtd + d.ctd + d.dtd) events.push(`TOUCHDOWN: ${p.n} (${p.pos}, ${p.pro}) ${what}, +${gain} since the last update, ${p.pts} now${status}, for ${team(id)} (${label})`);
      else if (gain >= BIG_PLAY) events.push(`BIG PLAY: ${p.n} (${p.pos}, ${p.pro})${what ? ` ${what},` : ""} +${gain} since the last update, ${p.pts} now${status}, for ${team(id)} (${label})`);
      else if (d.to && p.pos !== "D/ST") events.push(`TURNOVER: ${p.n} (${p.pos}, ${p.pro}) ${what}, ${p.pts} now${status}, for ${team(id)} (${label})`);
      const x = (m.watch || []).find((w) => w.n === p.n && w.id === id);
      // (each NFL week of a two-week matchup has its own board, with this week's lines)
      if (x && was < x.boomAt && p.pts >= x.boomAt) events.push(`GEAR 5: Bounty Board pick ${p.n} cleared his ${x.boomAt}-point line for ${team(id)}; that line was worth a ${x.boom}% win chance (${label})`);
      if (x && p.g === "done" && before.done && !before.done[k] && p.pts < x.bustAt) events.push(`SEASTONED: Bounty Board pick ${p.n}'s game is over and he finished with ${p.pts}, under his ${x.bustAt}-point line, for ${team(id)}; under that line his team's win chance was ${x.bust}% (${label})`);
      if (Math.abs(gain) >= 1 || tag(d)) list.push([id === m.h ? 0 : 1, p.n, gain, tag(d)]);
      // Injuries: hurt during his game (any new designation), or ruled out before it while still in the lineup.
      // Saves from before injuries were kept count every designation as already seen.
      const wasInj = before.inj ? before.inj[k] : p.inj;
      if (p.inj && p.inj !== wasInj) {
        if (p.g === "on" || (p.g === "done" && was !== p.pts)) {
          events.push(`INJURY: ${p.n} (${p.pos}, ${p.pro}) got hurt during his game and is now listed ${injured(p.inj)}, with ${p.pts} points so far, for ${team(id)} (${label})`);
          const mine = list.find((x) => x[1] === p.n && !x[3]); if (mine) mine[3] = "INJ"; else list.push([id === m.h ? 0 : 1, p.n, gain, "INJ"]); }
        else if (p.g === "pre" && ["OUT", "DOUBTFUL", "INJURY_RESERVE", "SUSPENSION"].includes(p.inj)) events.push(`INJURY NEWS: ${p.n} (${p.pos}, ${p.pro}) is now listed ${injured(p.inj)} before his game, and he's still in ${team(id)}'s starting lineup (${label})`);
      }
    }
    // The plays behind this update's point on the win chance chart
    if (list.length) plays[`${W}-${m.h}-${m.a}`] = list.sort((x, y) => !!y[3] - !!x[3] || Math.abs(y[2]) - Math.abs(x[2])).slice(0, 6);
  }
}
// Pinned to the point build.js just added to the win chance history (newer than the last update)
const HIST = path.join(__dirname, "history", `live_${cur.year}.json`);
if (!DRY && Object.keys(plays).length && fs.existsSync(HIST)) {
  const wp = JSON.parse(fs.readFileSync(HIST, "utf8"));
  let changed = false;
  for (const k in plays) { const pts = wp[k], last = pts && pts[pts.length - 1]; if (last && last[0] > (before.at || 0) && !last[4]) { last[4] = plays[k]; changed = true; } }
  if (changed) fs.writeFileSync(HIST, JSON.stringify(wp));
}
// A manager benching a player after promising GLSN he wouldn't
if (before && before.wk === W && fs.existsSync(path.join(NEWS, `final-${cur.year}-${W}.json`))) for (const q of QUOTES[`final-${cur.year}-${W}`] || [])
  if (now.benched.includes(q.starting) && !(before.benched || []).includes(q.starting))
    events.push(`BENCHED: ${q.manager} told GLSN "${q.quote}" when asked ${q.asked}, and has now benched ${q.starting} anyway`);
// Standings news as it happens, not only in Tuesday's recap: a clinch, an elimination, a team moving into or out of the
// playoff spots or into first, and a big swing in playoff odds (they move once a week is final)
if (before && before.status) {
  const rec = (id) => { const t = cur.byId[id]; return `${t.w}-${t.l}${t.t ? `-${t.t}` : ""}`; }, n = cur.playoffTeams || 4;
  // The manager's playoff track record (a debut, a first-ever miss, a drought ended), the angle fans jump on
  const track = (id, inNow) => { const x = trackNote(mgrAt(cur.byId[id], W), cur.year, inNow); return x ? ` (${x})` : ""; };
  for (const t of cur.teams) { const id = t.id;
    if (now.top[id] && now.top[id] !== before.top[id] && !(before.top[id] || "").startsWith("clinched")) events.push(`CLINCHED: ${team(id)} ${now.top[id].startsWith("all but") ? "all but clinched the No. 1 seed (only a huge points-for swing in a tiebreak could stop it)" : `${(before.top[id] || "").startsWith("all but") ? "officially " : ""}clinched the No. 1 seed`} at ${rec(id)}`);
    else if (now.status[id] === "clinched" && before.status[id] !== "clinched") events.push(`CLINCHED: ${team(id)} ${before.status[id] === "all but clinched" ? "officially " : ""}clinched a playoff spot at ${rec(id)}${track(id, true)}`);
    else if (now.status[id] === "all but clinched" && !before.status[id]) events.push(`CLINCHED: ${team(id)} all but clinched a playoff spot at ${rec(id)}: in on every result left unless a points-for tiebreak swings far past anyone's pace`);
    if (now.status[id] === "eliminated" && before.status[id] !== "eliminated") events.push(`ELIMINATED: ${team(id)} was ${before.status[id] === "all but eliminated" ? "officially " : ""}eliminated from the playoff race at ${rec(id)}${track(id, false)}`);
    else if (now.status[id] === "all but eliminated" && !before.status[id]) events.push(`ELIMINATED: ${team(id)} is all but eliminated at ${rec(id)}: still alive on paper, but only through a points-for tiebreak that needs a huge points swing`);
    const was = before.seed[id], is = now.seed[id];
    if (was && is && was !== is && !now.status[id]) {
      if (is === 1) events.push(`STANDINGS: ${team(id)} took over first place at ${rec(id)} (was No. ${was})`);
      else if (is <= n && was > n) events.push(`STANDINGS: ${team(id)} moved into a playoff spot, now the No. ${is} seed at ${rec(id)}`);
      else if (is > n && was <= n) events.push(`STANDINGS: ${team(id)} fell out of the playoff spots, now No. ${is} at ${rec(id)}`); }
    const a = before.podds[id], b = now.podds[id];
    if (a != null && b != null && Math.abs(b - a) >= 15 && !now.status[id]) events.push(`ODDS: ${team(id)}'s playoff odds went ${a}% to ${b}% at ${rec(id)}`); }
}
// A new Emperor: someone climbed into the top four Laboon ratings and knocked someone out
if (before && before.emperors && now.emperors) {
  const mt = (k) => { const t = cur.teams.find((x) => mgrAt(x, W) === k); return t ? team(t.id) : k; };
  const up = now.emperors.filter((k) => !before.emperors.includes(k)), down = before.emperors.filter((k) => !now.emperors.includes(k));
  up.forEach((k, i) => events.push(`EMPEROR: ${mt(k)}'s manager is now one of the Four Emperors (the league's top four Laboon ratings)${down[i] ? `, taking the crown from ${mt(down[i])}'s manager` : ""}`));
}
// A team renamed itself on ESPN (Randy's fumblers, December 2026): the timeline reacts to the new name, and the recap gets it
const NAMES = path.join(__dirname, "history", `names_${cur.year}.json`);
// A rename counts as announced once its posts are up (logged in names_<year>.json), so one the live feed missed (Randy's
// fumblers became The Terrorists in December 2026 just before this watched for renames) is announced on the next run.
// Each team's last announced name: its latest logged rename, else the names saved by hand when this went in, else the last run's
const BASE = path.join(__dirname, "history", `names_base_${cur.year}.json`);
const nameLog = fs.existsSync(NAMES) ? JSON.parse(fs.readFileSync(NAMES, "utf8")) : [], baseNames = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, "utf8")) : {};
const renames = [];
for (const t of cur.teams) {
  const logged = nameLog.filter((c) => c.id === t.id).slice(-1)[0], [was, wasAb] = (logged ? `${logged.to}|` : baseNames[t.id] || (before && before.names && before.names[t.id]) || "").split("|"), [is, ab] = now.names[t.id].split("|");
  if (!was || was === is) continue;
  renames.push({ id: t.id, wk: W, from: was, to: is });
  events.push(`NAME CHANGE: ${D.managers[mgrAt(t, W)].first} renamed his team from "${was}" to "${is}"${wasAb && ab && wasAb !== ab ? ` (abbreviation ${wasAb} to ${ab})` : ""}; it's ${t.w}-${t.l}${t.t ? `-${t.t}` : ""}`);
}
// A Showdown: a matchup down to one NFL game with players on both sides in it (build.js). The matchup comes first: who's
// left, the score, what one side needs; then what's riding on it; how the players got there only as a footnote
const sdLine = (m) => { const sd = m.showdown, d = Math.round((m.hp - m.ap) * 100) / 100, lead = d > 0 ? m.h : d < 0 ? m.a : null, chase = lead === m.h ? m.a : m.h;
  const ps = (id) => (id === m.h ? sd.h : sd.a).map((p) => `${p.n} (${p.pos}, ${p.pro}, ${p.pts ? `${p.pts} so far, ` : ""}projected ${p.proj})`).join(" and ");
  return `${team(m.h)} ${m.hp} vs ${team(m.a)} ${m.ap}, everything else final; left: ${ps(m.h)} for ${team(m.h)}, ${ps(m.a)} for ${team(m.a)}, all in ${sd.game}. ${lead ? `${team(chase)} needs its side to outscore the other by more than ${Math.abs(d)}` : "It's tied"}; Luffy has ${team(m.h)} at ${pct(m.psim)}`; };
const sdStakes = (m) => { const P = cur.odds && cur.odds.picture, out = [];
  if (!P || P.week !== W - 1) return "";
  for (const id of [m.h, m.a]) { const st = (P.status || {})[id], sc = ((P.scenarios || {})[id] || []).find((x) => x.with.length === 1), t = P.teams[id] || {};
    if (st) out.push(`${team(id)} is ${st.startsWith("all but") ? st : `already ${st}`}`);
    else if (sc) out.push(`${team(id)} ${sc.clinches ? "clinches a playoff spot with a win" : "is eliminated with a loss"}`);
    else if (t.ifWin && t.ifLose && t.ifWin.p != null) out.push(`${team(id)}'s playoff odds go to ${Math.round(t.ifWin.p)}% with a win, ${Math.round(t.ifLose.p)}% with a loss`); }
  return out.length ? ` Stakes: ${out.join("; ")}.` : ""; };
const sdHow = (m) => { const out = [];
  for (const [id, ps] of [[m.h, m.showdown.h], [m.a, m.showdown.a]]) for (const p of ps) {
    const tr = [...cur.trades].reverse().find((t) => (t.got[id] || []).some((x) => x.startsWith(`${p.n}|`)));
    if (tr) out.push(`${p.n} came to ${team(id)} in a week ${tr.wk} trade with ${team(tr.teams.find((x) => x !== id))}`); }
  return out.length ? ` How they got here (a footnote at most, not the story): ${out.join("; ")}.` : ""; };
const sdNew = [];
if (before && before.wk === W) for (const m of games) if (m.showdown && !(before.showdowns || []).includes(`${m.h}-${m.a}`)) {
  events.push(`SHOWDOWN: ${sdLine(m)}.${sdStakes(m)}${sdHow(m)}`); sdNew.push(`${m.h}-${m.a}`); }
// A Decider: a playoff matchup still open with only the NFL week's last kickoff left, hours away. A Showdown needs players on
// both sides and a coin flip; this one is for the rest (Sonny, December 2026: done at 217, up 54.08 on Alan with Gibbs and
// Likely left Monday night for a trip to the Bowl, and the timeline had nothing to say about it)
const deciderNew = [];
if (before && before.wk === W && !cur.done) { const t = Date.now(), next = (cur.kicks || []).map((k) => new Date(k).getTime()).filter((k) => k > t), told = before.deciders || [];
  const lastWeek = (m) => !m.leg || m.leg.at === m.leg.of;
  for (const m of games) { const k = `${m.h}-${m.a}`, st = stageOf(cur, m) || {};
    if (!["playoff", "bowl", "bum"].includes(st.kind) || m.win != null || m.showdown || !lastWeek(m)) continue;
    if (told.includes(k)) { now.deciders.push(k); continue; }
    if (next.length !== 1 || next[0] - t > DECIDER_HOURS * 3600e3 || m.psim == null || Math.min(m.psim, 1 - m.psim) < DECIDED) continue;
    const left = (id) => starters(id).filter((p) => p.g === "pre"), on = [m.h, m.a].some((id) => starters(id).some((p) => p.g === "on"));
    if (on || !(left(m.h).length + left(m.a).length)) continue;
    const best = (n) => Math.max(0, ...Object.entries(cur.lineups).filter(([w]) => +w < SP).flatMap(([, L]) => Object.values(L).flat()).filter((p) => p.n === n).map((p) => p.pts || 0));
    const ps = (id) => left(id).map((p) => `${p.n} (${p.pos}, ${p.pro}, projected ${p.proj}, season high ${best(p.n)})`).join(" and ") || "nobody, every starter is done";
    const d = Math.round((m.hp - m.ap) * 100) / 100, lead = d >= 0 ? m.h : m.a, chase = lead === m.h ? m.a : m.h;
    const at = new Date(next[0]).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "long", hour: "numeric", minute: "2-digit" });
    events.push(`DECIDER: ${st.name} (${st.stakes}), and the week's last NFL kickoff, ${at} ET, decides it: ${team(lead)} leads ${team(chase)} ${Math.max(m.hp, m.ap)} to ${Math.min(m.hp, m.ap)}. Left for ${team(chase)}: ${ps(chase)}. Left for ${team(lead)}: ${ps(lead)}. ${team(chase)} needs to outscore ${team(lead)} by more than ${Math.abs(d)} the rest of the way; Luffy has ${team(lead)} at ${pct(lead === m.h ? m.psim : 1 - m.psim)}. Nothing is decided yet (${team(m.h)} vs ${team(m.a)})`);
    now.deciders.push(k); deciderNew.push(k); } }
// The end of a two-week matchup's first week (the semifinals and the ladder, NFL weeks 15 and 16): where it stands, what
// the team behind needs in the week left and Luffy's read on it, the storyline before the second week starts (Sonny, 2026:
// Zoe done for the week and Kaushal 50 back with a week to play)
if (before && before.wk === W) for (const m of games) { const k = `${m.h}-${m.a}`;
  if (!now.legs.includes(k) || (before.legs || []).includes(k)) continue;
  const st = stageOf(cur, m) || {}, done = m.leg.pre ? m.leg.at - 1 : m.leg.at, sps = SPS.slice(0, done), rest = SPS.slice(done), d = Math.round((m.hp - m.ap) * 100) / 100;
  const lead = d > 0 ? m.h : d < 0 ? m.a : null, chase = lead === m.h ? m.a : m.h, split = (m.leg.split || []).slice(0, done);
  const proj = (id) => { const p = id === m.h ? m.hproj : m.aproj, now_ = id === m.h ? m.hp : m.ap; return p != null ? Math.round((p - now_) * 10) / 10 : null; };
  const pj = [m.h, m.a].map(proj), luffy = m.psim != null ? (lead ? (lead === m.h ? m.psim : 1 - m.psim) : m.psim) : null;
  events.push(`END OF WEEK: ${st.name ? `${st.name} (${st.stakes}), ` : ""}a two-week matchup, and NFL week ${sps.join(" and ")} is over for both lineups: ${lead ? `${team(lead)} leads ${team(chase)} ${Math.max(m.hp, m.ap)} to ${Math.min(m.hp, m.ap)}` : `${team(m.h)} and ${team(m.a)} are tied at ${m.hp}`}${split.length ? ` (week ${sps.map((sp, i) => `${sp}: ${split[i] ? split[i].join(" to ") : "?"}`).join("; ")})` : ""}, with NFL week ${rest.join(" and ")} still to play. ${lead ? `${team(chase)} needs to outscore ${team(lead)} by more than ${Math.abs(d)} in week ${rest.join(" and ")} to come back` : "It's a one-week game now"}${pj.every((x) => x != null) ? `; projected for the week left: ${team(m.h)} ${pj[0]}, ${team(m.a)} ${pj[1]}` : ""}${luffy != null ? `; Luffy has ${team(lead || m.h)} at ${pct(luffy)} to win the matchup` : ""}. Nothing is decided yet: the matchup ends after week ${rest[rest.length - 1]} (${team(m.h)} vs ${team(m.a)})`); }
// A Showdown's final says so
for (let i = 0; i < events.length; i++) { const m = before && games.find((g) => /^(FINAL|CHAMPION|PLAYOFF FINAL|BUM BOWL FINAL|LADDER FINAL)/.test(events[i]) && events[i].includes(`(${team(g.h)} vs ${team(g.a)})`) && (before.showdowns || []).includes(`${g.h}-${g.a}`));
  if (m) events[i] += "; it came down to a Showdown, one NFL game deciding it"; }
// Roster moves since the last update (the first run only takes note of them). Each one carries
// what the players have done this season, so the posts know a big pickup from a depth add.
const moveAt = {};
if (before && before.moves) {
  const seen = new Set(before.moves);
  const season = (n) => { let pts = 0, wks = 0; for (const w in cur.lineups) for (const id in cur.lineups[w]) for (const p of cur.lineups[w][id]) if (p.n === n) { pts += p.pts; wks++; } return wks ? `${Math.round(pts * 10) / 10} points in ${wks} weeks` : "no points yet this season"; };
  const fresh = cur.moves.filter((m) => !seen.has(`${m.date}|${m.tm}`)).sort((a, b) => (b.bid || 0) - (a.bid || 0));
  for (const m of fresh) {
    const list = (xs) => xs.map((x) => { const [n, pos] = x.split("|"); return `${n} (${pos}; ${season(n)})`; }).join(", ");
    const e = `MOVE: ${team(m.tm)} ${m.add.length ? `added ${list(m.add)}` : ""}${m.add.length && m.drop.length ? " and " : ""}${m.drop.length ? `dropped ${list(m.drop)}` : ""} (${m.kind.toLowerCase()}${m.bid ? `, $${m.bid} bid` : ""})`;
    events.push(e); moveAt[e] = m.date;
  }
}
// Injury news, games or not: a rostered player who matters to his team (a regular starter or one of its top three scorers)
// newly ruled out, doubtful, on IR or suspended, out for the season, his expected return moved, or back from an absence.
// Carries how much he matters and what's at stake, so the reaction fits:
// a star on IR in a playoff race sets off his team's fans, a role player out for a week barely registers.
const SEVERITY = { QUESTIONABLE: 1, DAY_TO_DAY: 1, DOUBTFUL: 2, OUT: 3, SUSPENSION: 3, INJURY_RESERVE: 4 };
if (before && before.rinj) {
  const odds = (id) => { const t = cur.odds && cur.odds.t && cur.odds.t[id]; return t ? t.p[t.p.length - 1] : null; };
  for (const [id, ps] of Object.entries(cur.rosters || {})) {
    const startedFor = (n) => { let pts = 0, starts = 0, wks = 0; for (const w in cur.lineups) { const e = ((cur.lineups[w] || {})[id] || []).find((q) => q.n === n); if (!e || +w >= W) continue; wks++; if (e.slot !== "BN" && e.slot !== "IR") { starts++; pts += e.pts; } } return { pts: Math.round(pts * 10) / 10, starts, wks }; };
    const ranked = ps.map((p) => ({ p, ...startedFor(p.n) })).sort((a, b) => b.pts - a.pts);
    ranked.forEach((r, i) => {
      const { p } = r, prev = before.rinj[`${id}|${p.n}`], [was, wasBack, wasSeason] = prev ? prev.split("|") : [];
      if (events.some((e) => e.includes(p.n)) || !(i < 3 || (r.wks && r.starts / r.wks >= 0.5))) return;
      const sev = SEVERITY[p.inj] || 0, wasSev = SEVERITY[was] || 0, t = cur.byId[id], left = cur.regWeeks - W, o = odds(id);
      const when = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
      // What changed: worse, a moved return date, ruled out for the season, or back from an absence
      let what = null;
      if (p.injSeason && !wasSeason) what = "has been ruled out for the season";
      else if (sev >= 2 && sev > wasSev) what = p.inj === "INJURY_RESERVE" ? `went on injured reserve, out at least four NFL weeks (${left > 0 ? `${left} regular-season week${left === 1 ? "" : "s"} left after this one` : "the playoffs are next"})` : `is now listed ${injured(p.inj)}`;
      else if (sev >= 2 && p.injBack && wasBack && p.injBack !== wasBack) what = p.injBack > wasBack ? `had a setback: his expected return moved from ${when(wasBack)} to ${when(p.injBack)}` : `is ahead of schedule: his expected return moved up from ${when(wasBack)} to ${when(p.injBack)}`;
      else if (sev >= 2 && p.injBack && !wasBack && wasSev >= 2) what = `now has an expected return date: ${when(p.injBack)}`;
      else if (wasSev >= 3 && sev <= 1) what = sev ? `is back from ${injured(was)} and now listed ${injured(p.inj)}, closer to a return` : `is healthy again after being ${injured(was)}, back in play`;
      if (!what) return;
      events.push(`INJURY NEWS: ${p.n} (${p.pos}, ${p.pro}) ${what}${p.injBack && !p.injSeason && !/expected return/.test(what) ? `, expected back around ${when(p.injBack)}` : ""}${p.injNote ? ` (ESPN: ${p.injNote})` : ""}. For ${team(+id)} he's ${i === 0 ? "the top scorer" : `${i + 1}${["", "st", "nd", "rd"][i + 1] || "th"} in scoring`} with ${r.pts} points in ${r.starts} starts; the team is ${t.w}-${t.l}${o != null ? ` with ${Math.round(o)}% playoff odds` : ""}`);
    });
  }
}
// Most important first, and at most 10 per update: finals, lead changes, touchdowns, injuries, swings, the Bounty Board's Gear 5s and Seastoneds, the biggest plays, turnovers, then moves
const ORDER = ["CHAMPION", "PLAYOFF FINAL", "BUM BOWL FINAL", "FINAL", "LADDER FINAL", "END OF WEEK", "SHOWDOWN", "DECIDER", "EMPEROR", "CLINCHED", "ELIMINATED", "STANDINGS", "LEAD CHANGE", "TOUCHDOWN", "INJURY", "BENCHED", "SWING", "GEAR 5", "SEASTONED", "SCRATCHED", "BIG PLAY", "TURNOVER", "ODDS", "NAME CHANGE", "MOVE"];
const gain = (e) => +((e.match(/\+([\d.]+)/) || [])[1] || 0);
// Plays an earlier run had to skip for the hourly cap wait for this one, marked with when they happened (they used to be
// lost: Jeanty's touchdown in the 2026 semifinal never made the timeline). A lead change or swing that has moved again and a
// game that has gone final since are left out
const label = (m) => `(${team(m.h)} vs ${team(m.a)}`, gameOf = (e) => games.find((m) => e.includes(label(m)));
const heldAt = {}, clockOf = (t) => new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
if (before && before.wk === W && (before.sp ?? before.wk) === SP) for (const { e, at, move } of before.held || []) { const m = gameOf(e), kind = /^(LEAD CHANGE|SWING)/.exec(e);
  if (Date.now() - at > HOLD_HOURS * 3600e3 || events.includes(e) || (m && m.win != null && !/FINAL/.test(e)) || (kind && events.some((x) => x.startsWith(kind[0]) && gameOf(x) === m))) continue;
  events.push(e); heldAt[e] = at; if (move) moveAt[e] = move; }
// In the playoffs a play counts for what it can change: first the title games still open, then everything else, then the
// games already decided (Sonny, December 2026: the ladder's settled games got 39 posts one semifinal Sunday, his 16)
const PLAY = /^(LEAD CHANGE|TOUCHDOWN|INJURY:|SWING|GEAR 5|SEASTONED|SCRATCHED|BIG PLAY|TURNOVER)/;
const postseason = games.some((m) => ["playoff", "bowl"].includes((stageOf(cur, m) || {}).kind));
const settled = (g) => g && g.p != null && Math.min(g.p, 1 - g.p) < DECIDED;
const tier = (e) => { const m = postseason && PLAY.test(e) && gameOf(e); if (!m) return 1;
  // Decided before the play and still decided after it, so a play that reopens a game counts
  const k = `${m.h}-${m.a}`; if (settled(now.games[k]) && settled((before.games || {})[k] || now.games[k])) return 2;
  return ["playoff", "bowl"].includes((stageOf(cur, m) || {}).kind) ? 0 : 1; };
// Headlines (finals, clinches, a Decider) stay on top; the plays under them go by tier, then by kind and size
const head = ORDER.indexOf("LEAD CHANGE"), rank = (e) => ORDER.findIndex((k) => e.startsWith(k));
events.sort((a, b) => (rank(a) >= head) - (rank(b) >= head) || (rank(a) >= head ? tier(a) - tier(b) : 0) || rank(a) - rank(b) || gain(b) - gain(a)).splice(10);
// With a title game still open, a settled game's small plays don't make the cut, only its touchdowns and injuries
const openTitle = games.some((m) => m.win == null && ["playoff", "bowl"].includes((stageOf(cur, m) || {}).kind) && !settled(now.games[`${m.h}-${m.a}`]));
if (openTitle) for (let i = events.length - 1; i >= 0; i--) if (tier(events[i]) === 2 && !/^(TOUCHDOWN|INJURY)/.test(events[i])) events.splice(i, 1);
const minor = openTitle && events.length > 0 && events.every((e) => tier(e) === 2);
// Between games the timeline doesn't go quiet: once a day on a day without NFL games, at an hour picked by the date
// (11am to 8pm ET), a batch of chatter: replies and quote tweets to the last day's posts, hot takes, engagement bait,
// the way Twitter fills the dead days (Sonny wanted threads and real-Twitter randomness between game days)
const etDay = (t) => new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York" }), todayET = etDay(Date.now());
const etHour = +new Date().toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" });
const chatHour = 11 + ([...todayET].reduce((x, c) => x * 31 + c.charCodeAt(0), 7) % 10);
const chatted = (() => { try { return (JSON.parse(fs.readFileSync(FEED, "utf8")).chatter || []).includes(todayET); } catch { return false; } })();
const CHAT = !events.length && !cur.done && before && !(cur.kicks || []).some((k) => etDay(k) === todayET) && etHour >= chatHour && etHour < 22 && !chatted;
if (!events.length && !CHAT) { console.log(before && before.wk === W ? "Nothing new since the last update." : "First snapshot saved."); save(); process.exit(0); }
if (CHAT) console.log(`Between-games chatter (${todayET}, after ${chatHour}:00 ET)`);
// Award namesakes on the timeline: now and then (about one batch in three, at most two a day, checked below) the namesake
// of a position award reacts when a player in its race (top three so far) makes a play, the way legends chime in
const POS_AWARD = { QB: "nami", RB: "sanji", WR: "zoro", TE: "franky", K: "usopp", "D/ST": "jinbe" };
let cameo = null;
if (Math.random() < 1 / 3) { const races = awardRaces(cur.year), cands = [];
  events.forEach((e, i) => { const m = e.match(/^(TOUCHDOWN|BIG PLAY|TURNOVER): (.+?) \((QB|RB|WR|TE|K|D\/ST), /); if (!m) return;
    const k = POS_AWARD[m[3]], race = races[k] || [], rank = race.findIndex((r) => r.startsWith(`${m[2]} (`) || r.startsWith(`${m[2]}:`));
    if (rank >= 0) cands.push({ k, i, rank, player: m[2] }); });
  const c = cands.sort((a, b) => a.rank - b.rank)[0];
  if (c) cameo = { ...c, who: NAMESAKES[c.k], award: NAMESAKE_AWARD[c.k], race: races[c.k] }; }
console.log(`${events.length} live events:\n${events.join("\n")}`);
if (cameo) console.log(`Namesake cameo: ${cameo.who.name} on ${cameo.player} (event ${cameo.i + 1})`);
if (DRY) process.exit(0);

const feed = fs.existsSync(FEED) ? JSON.parse(fs.readFileSync(FEED, "utf8")) : { id: `live-${cur.year}-${W}`, type: "live", year: cur.year, wk: W, created: new Date().toISOString(), title: `Week ${W} Live`, dek: "", body: [], social: [], batches: [] };
const today = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York" });
// Skipped for a cap or a missing key: a new Showdown or Decider waits for the next run instead of going unannounced, and so
// do the plays (held; a rename is found again by itself)
const skip = (why) => { console.log(why); now.showdowns = now.showdowns.filter((k) => !sdNew.includes(k)); now.deciders = now.deciders.filter((k) => !deciderNew.includes(k));
  now.held = events.filter((e) => !/^(SHOWDOWN|DECIDER|NAME CHANGE)/.test(e)).map((e) => ({ e, at: heldAt[e] || Date.now(), move: moveAt[e] })); save(); process.exit(0); };
if (cameo) { const hs = new Set(Object.values(NAMESAKES).map((x) => x.handle));
  if (feed.social.filter((p) => hs.has(p.handle) && new Date(p.at).toLocaleDateString("en-US", { timeZone: "America/New_York" }) === today).length >= 2) cameo = null; }
// The Straw Hats drop in now and then, like legends with verified accounts: an ad read for a parody sponsor from their
// world or some analysis on their beat, one of them at most once a day (half of the quiet chatter days, now and then on
// a game day), rotating through the crew (Sonny wanted them around every once in a while, not every batch)
let straw = null;
{ const hs = new Set(STRAWHATS.map((x) => x.handle)), mine = feed.social.filter((p) => hs.has(p.handle)), last = mine[mine.length - 1];
  const day = [...todayET].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 11);
  if (!cameo && !mine.some((p) => etDay(p.at) === todayET) && Math.random() < (CHAT ? 0.5 : 0.08) && !events.some((e) => /^(CHAMPION|PLAYOFF FINAL|BUM BOWL FINAL|END OF WEEK)/.test(e))) {
    let i = day % STRAWHATS.length; if (last && STRAWHATS[i].handle === last.handle) i = (i + 1) % STRAWHATS.length;
    const sh = STRAWHATS[i], race = sh.award ? (awardRaces(cur.year)[sh.award] || []) : [];
    straw = { ...sh, ad: (day >> 3) % 2 === 0, race }; console.log(`Straw Hat drop-in: ${sh.name} (${straw.ad ? "ad read" : "analysis"})`); } }
const strawAsk = prompts.strawAsk({ straw });
// A champion, a team knocked out, last place decided or a team's new name is posted whatever the caps say: it happens once and can't wait
const decided = events.some((e) => /^(CHAMPION|PLAYOFF FINAL|BUM BOWL FINAL|END OF WEEK|NAME CHANGE)/.test(e));
if (!decided && feed.batches.filter((b) => new Date(b).toLocaleDateString("en-US", { timeZone: "America/New_York" }) === today).length >= MAX_BATCHES_PER_DAY) skip("Daily cap on live posts reached; skipping.");
if (!decided && feed.batches.filter((b) => Date.now() - new Date(b).getTime() < 3600e3).length >= (minor ? 1 : MAX_BATCHES_PER_HOUR)) skip(minor ? "Only settled games' plays and a batch went up within the hour; keeping the slot for the open title games." : "Hourly cap on live posts reached; skipping.");
if (!process.env.ANTHROPIC_API_KEY || !LORE) skip("No API key or lore; skipping live posts.");

const POSTS = { type: "object", additionalProperties: false, required: ["posts"], properties: { posts: { type: "array", items: { ...SOCIAL.items,
  required: SOCIAL.items.required.filter((k) => k !== "when").concat("minutes_ago"),
  properties: { ...Object.fromEntries(Object.entries(SOCIAL.items.properties).filter(([k]) => k !== "when")), minutes_ago: { type: "integer" }, event: { type: "integer" } } } } } };
POSTS.properties.posts.items.required.push("event");
// What the timeline has been saying: the live feed's last posts, and for chatter the last day of every story's posts too
const recent = CHAT ? [...D.news.articles.flatMap((a) => a.social || []), ...feed.social].filter((p) => p.at && Date.now() - new Date(p.at).getTime() < 30 * 3600e3 && new Date(p.at).getTime() <= Date.now() && p.text)
  .sort((a, b) => a.at.localeCompare(b.at)).slice(-20) : feed.social.slice(-10);
const scoreboard = games.map((m) => `${(stageOf(cur, m) || {}).name ? `${stageOf(cur, m).name} (${stageOf(cur, m).stakes}): ` : ""}${team(m.h)} ${m.hp} vs ${team(m.a)} ${m.ap}${m.win != null ? " (final)" : m.psim != null ? `, ${nameAt(cur.byId[m.h], W)} win chance ${pct(m.psim)}` : ""}`);
// Every starter's game status, so a post never waits on a player who already played (or cheers one who hasn't)
const where = (id) => { const by = { done: [], on: [], pre: [] }; for (const p of starters(id)) if (p.g) by[p.g].push(`${p.n}${p.g === "pre" ? "" : ` ${p.pts}`}${p.inj ? ` (${injured(p.inj)})` : ""}`);
  return `${team(id)}: ${Object.entries(by).filter(([, xs]) => xs.length).map(([g, xs]) => `${GAME[g]}: ${xs.join(", ")}`).join("; ")}`; };
const lineups = starters(games[0] ? games[0].h : 0).some((p) => p.g) ? games.flatMap((m) => [m.h, m.a]).map(where) : [];
const clock = new Date().toLocaleString("en-US", { timeZone: "America/New_York", weekday: "long", hour: "numeric", minute: "2-digit" });
const sdOn = games.filter((m) => m.showdown), sdBig = events.some((e) => e.startsWith("SHOWDOWN"));
const sdAsk = prompts.sdAsk({ sdBig });
// The playoffs on the timeline: every game labeled with its round and stakes, more tension, more posts, and the big
// finals (a champion, a team knocked out, last place) as events of their own
const poW = playoffWeekFacts(cur, W), has = (k) => events.some((e) => e.startsWith(k)), wiGames = games.filter((m) => (stageOf(cur, m) || {}).kind === "winin");
// A Win and In game in the regular season: the playoff mood for that game, and its final as a PLAYOFF FINAL
const wiAsk = prompts.wiAsk({ poW, wiGames, team, has });
const poAsk = prompts.poAsk({ poW, has, wiAsk });
const sdNow = prompts.sdNow({ sdOn, sdLine });
const deciderAsk = prompts.deciderAsk({ has, openTitle, titles: games.filter((m) => m.win == null && ["playoff", "bowl"].includes((stageOf(cur, m) || {}).kind) && !settled(now.games[`${m.h}-${m.a}`])).map((m) => `${team(m.h)} vs ${team(m.a)}`) });
// Crashouts stay special: one a batch and two a day, more when a season ends or a title's won, and a fan who had one sits
// the next few days out (unless his team's season is what just ended)
const crashBig = has("CHAMPION") || has("PLAYOFF FINAL") || has("BUM BOWL FINAL"), crashedToday = feed.social.filter((p) => p.crashout && etDay(p.at) === todayET).length;
const crashAsk = prompts.crashAsk({ big: crashBig, room: crashBig ? 3 : Math.min(1, CRASH_DAY - crashedToday),
  spent: crashBig ? [] : REGULARS.filter((r) => Date.now() - r.crashed < CRASH_REST).map((r) => r.author) });
const ask = prompts.ask({ crashAsk, W, clock, events: events.map((e) => (heldAt[e] ? `${e} [happened around ${clockOf(heldAt[e])} ET, his points may have moved since]` : e)), deciderAsk, scoreboard, sdAsk, poAsk, sdNow, lineups, missingStars, cur, strawAsk, cameo, recent });

// Between-games chatter: no events, just the timeline being the timeline
const standing = cur.teams.map((t) => { const P = cur.odds && cur.odds.picture, st = P && (P.status || {})[t.id]; return `${team(t.id)} ${t.w}-${t.l}${t.t ? `-${t.t}` : ""}${t.seed ? `, seed ${t.seed}` : ""}${st ? `, ${st}` : ""}`; });
const chatAsk = prompts.chatAsk({ clock, W, standing, scoreboard, missingStars, cur, strawAsk, recent });
(async () => {
  const client = new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // if a safety check declines, Anthropic retries on its recommended fallback model
      cache_control: { type: "ephemeral" },
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: POSTS } },
      messages: [{ role: "user", content: CHAT ? chatAsk : ask }],
    });
    if (res.stop_reason !== "end_turn") { console.log(`::warning::Live posts: stopped (${res.stop_reason}), skipping`); save(); return; }
    const out = JSON.parse(res.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
    const t = Date.now();
    // Posts about a roster move go up shortly after the move itself; the rest within the last 15 minutes
    for (const p of out.posts) for (const n of [p.reply_to, p.quote_of]) { const r = n >= 101 && recent[n - 101]; if (r && r.at) p.minutes_ago = Math.min(p.minutes_ago, Math.max(0, Math.floor((t - new Date(r.at).getTime()) / 60e3) - 2)); }
    const when = (p) => { const m = moveAt[events[p.event - 1]], ago = Math.min(CHAT ? 90 : 14, Math.max(0, p.minutes_ago)); return m ? Math.min(t, m + (3 + (14 - ago) * 4) * 60e3) : t - ago * 60e3; };
    feed.social.push(...threadPosts(out.posts, recent, true).map(({ minutes_ago, event, ...p }) => ({ ...p, about: CHAT ? "chatter" : (events[event - 1] || "").startsWith("MOVE") ? "move" : "game", at: new Date(when({ minutes_ago, event })).toISOString() })));
    feed.batches.push(new Date(t).toISOString());
    if (CHAT) (feed.chatter = feed.chatter || []).push(todayET);
    // Token use per call, cached input included, for working out what live posts cost
    (feed.usage = feed.usage || []).push({ at: new Date(t).toISOString(), model: res.model, ...{ input: res.usage.input_tokens, output: res.usage.output_tokens, cache_write: res.usage.cache_creation_input_tokens || 0, cache_read: res.usage.cache_read_input_tokens || 0 } });
    fs.mkdirSync(NEWS, { recursive: true });
    fs.writeFileSync(FEED, JSON.stringify(feed, null, 1));
    if (renames.length) fs.writeFileSync(NAMES, JSON.stringify([...nameLog, ...renames.map((r) => ({ ...r, at: new Date(t).toISOString() }))], null, 1));
    console.log(`${out.posts.length} live posts (${res.usage.input_tokens} in / ${res.usage.output_tokens} out tokens)`);
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.log(`::warning::Live posts: API error ${err.status}: ${err.message}`);
    else throw err;
  }
  save();
})();
