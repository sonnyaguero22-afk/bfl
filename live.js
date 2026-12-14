// Live social posts during games. Each update compares this week's scores, win chances and
// players' points with the last update (history/livestate_<year>.json), and when something
// happened (a touchdown, a big play, a turnover, an injury, a lead change, a big swing, a Bounty Board pick's Gear 5 or Seastoned game, a
// final), and when anyone picks up or drops a player (waivers or free agency, any day of the week),
// asks Claude for a few posts reacting to it, saved to news/live-<year>-<week>.json.
// At most 2 batches (calls) an hour and 20 a day.
// Runs in GitHub Actions after build.js; quiet updates make no API call.
// Usage: node live.js            (post if anything happened)
//        node live.js --dry-run  (print the events; no API calls, nothing saved)
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
const { S, SYSTEM, SOCIAL, LORE, NEWS, who, nameAt, QUOTES, quoteTeam, missingStars, NAMESAKES, NAMESAKE_AWARD, awardRaces, threadPosts, stageOf, D, playoffWeekFacts, postseasonHistory, mgrAt, trackNote, STRAWHATS } = require("./news");

const MODEL = "claude-sonnet-5-5"; // short posts, many times a game day; the articles stay on Opus
const MAX_BATCHES_PER_DAY = 20;    // keeps a wild Sunday's cost predictable
const MAX_BATCHES_PER_HOUR = 2;    // spreads them out, so night games get posts too
const BIG_PLAY = 8;                // points a starter gains between updates to count as a big play
const BIG_SWING = 0.2;             // change in win chance between updates worth reacting to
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

// What the scoreboard looks like right now
const starters = (id) => ((cur.lineups[W] || {})[id] || []).filter((p) => p.slot !== "BN" && p.slot !== "IR");
const now = {
  wk: W,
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
    return q.starting && t && ((cur.lineups[W] || {})[t.id] || []).some((p) => p.n === q.starting && (p.slot === "BN" || p.slot === "IR")); }).map((q) => q.starting),
  // Every rostered player's injury status, for injury news between games
  // status|expected return|out for the season, so a new designation, a moved return date and a comeback all count as news
  rinj: Object.fromEntries(Object.entries(cur.rosters || {}).flatMap(([id, ps]) => ps.filter((p) => p.inj).map((p) => [`${id}|${p.n}`, `${p.inj}|${p.injBack || ""}|${p.injSeason ? 1 : ""}`]))),
  // The playoff picture, for standings news as it happens: clinches and eliminations (odds.js), seeds, playoff odds
  status: Object.fromEntries(cur.teams.map((t) => [t.id, ((cur.odds && cur.odds.picture && cur.odds.picture.status) || {})[t.id] || null])),
  top: Object.fromEntries(cur.teams.map((t) => [t.id, ((cur.odds && cur.odds.picture && cur.odds.picture.seed) || {})[t.id] || null])),
  seed: Object.fromEntries(cur.teams.map((t) => [t.id, t.seed || null])),
  // Games down to a Showdown (one NFL game left, both sides in it), so each one is announced once
  showdowns: games.filter((m) => m.showdown).map((m) => `${m.h}-${m.a}`),
  // The Four Emperors (the top four Laboon ratings, from the site's own code), so a crown changing hands is news
  emperors: (() => { try { return JSON.parse(require("./sitecode").run("JSON.stringify(emperors().map((e) => e.k))")); } catch { return null; } })(),
  // Each team's name and abbreviation, so a rename is news (it's then saved to history/names_<year>.json for the recap)
  names: Object.fromEntries(cur.teams.map((t) => [t.id, `${nameAt(t, W)}|${t.abbrev || ""}`])),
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
    for (const id of [m.h, m.a]) for (const p of starters(id)) {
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
const ORDER = ["CHAMPION", "PLAYOFF FINAL", "BUM BOWL FINAL", "FINAL", "LADDER FINAL", "SHOWDOWN", "EMPEROR", "CLINCHED", "ELIMINATED", "STANDINGS", "LEAD CHANGE", "TOUCHDOWN", "INJURY", "BENCHED", "SWING", "GEAR 5", "SEASTONED", "SCRATCHED", "BIG PLAY", "TURNOVER", "ODDS", "NAME CHANGE", "MOVE"];
const gain = (e) => +((e.match(/\+([\d.]+)/) || [])[1] || 0);
events.sort((a, b) => ORDER.findIndex((k) => a.startsWith(k)) - ORDER.findIndex((k) => b.startsWith(k)) || gain(b) - gain(a)).splice(10);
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
// Skipped for a cap or a missing key: a new Showdown waits for the next run instead of going unannounced
const skip = (why) => { console.log(why); now.showdowns = now.showdowns.filter((k) => !sdNew.includes(k)); save(); process.exit(0); };
if (cameo) { const hs = new Set(Object.values(NAMESAKES).map((x) => x.handle));
  if (feed.social.filter((p) => hs.has(p.handle) && new Date(p.at).toLocaleDateString("en-US", { timeZone: "America/New_York" }) === today).length >= 2) cameo = null; }
// The Straw Hats drop in now and then, like legends with verified accounts: an ad read for a parody sponsor from their
// world or some analysis on their beat, one of them at most once a day (half of the quiet chatter days, now and then on
// a game day), rotating through the crew (Sonny wanted them around every once in a while, not every batch)
let straw = null;
{ const hs = new Set(STRAWHATS.map((x) => x.handle)), mine = feed.social.filter((p) => hs.has(p.handle)), last = mine[mine.length - 1];
  const day = [...todayET].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 11);
  if (!cameo && !mine.some((p) => etDay(p.at) === todayET) && Math.random() < (CHAT ? 0.5 : 0.08) && !events.some((e) => /^(CHAMPION|PLAYOFF FINAL|BUM BOWL FINAL)/.test(e))) {
    let i = day % STRAWHATS.length; if (last && STRAWHATS[i].handle === last.handle) i = (i + 1) % STRAWHATS.length;
    const sh = STRAWHATS[i], race = sh.award ? (awardRaces(cur.year)[sh.award] || []) : [];
    straw = { ...sh, ad: (day >> 3) % 2 === 0, race }; console.log(`Straw Hat drop-in: ${sh.name} (${straw.ad ? "ad read" : "analysis"})`); } }
const strawAsk = !straw ? "" : `\nA Straw Hat legend drops in: ${straw.name} (${straw.handle}, kind pundit, heat 2 to 5), one of the Straw Hat Pirates, who have verified accounts and turn up on the timeline now and then the way retired legends do. In character (${straw.style}), write 1 or 2 posts from them (a second one replies to the first, as a thread): ${straw.ad
  ? `a sponsored post, an ad read for ${straw.sponsor} (a parody sponsor from their world, never a real company), worked into a quick take on the league right now from the facts here (a team, a game or a manager's decision): a little awkward, very sincere, ending with #ad`
  : `a bit of real analysis on ${straw.beat}${straw.race.length ? ` (the race so far: ${straw.race.join("; ")})` : ""}, from the facts here only, in their voice`}. A fan or two can reply to them. Their event is 0.\n`;
// A champion, a team knocked out, last place decided or a team's new name is posted whatever the caps say: it happens once and can't wait
const decided = events.some((e) => /^(CHAMPION|PLAYOFF FINAL|BUM BOWL FINAL|NAME CHANGE)/.test(e));
if (!decided && feed.batches.filter((b) => new Date(b).toLocaleDateString("en-US", { timeZone: "America/New_York" }) === today).length >= MAX_BATCHES_PER_DAY) skip("Daily cap on live posts reached; skipping.");
if (!decided && feed.batches.filter((b) => Date.now() - new Date(b).getTime() < 3600e3).length >= MAX_BATCHES_PER_HOUR) skip("Hourly cap on live posts reached; skipping.");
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
const sdAsk = sdBig ? `\nA SHOWDOWN is the biggest thing on the timeline: a matchup down to one NFL game, with players on both sides of it. Write 5 to 7 posts this time, not 2 to 4. Lead with the matchup itself: the two teams, who's left on each side, the score and what one needs from the other, the way people talk when a fantasy game comes down to one night (GLSN's own account with a 🚨 laying it out, both fanbases, both team accounts, Professor Clover or Haredas on the coin flip, a neutral fan who just wants chaos). Then the stakes: what the result does to the playoff race. How the players got to these teams is a footnote at most; the story is these two teams, not anyone else.\n` : "";
// The playoffs on the timeline: every game labeled with its round and stakes, more tension, more posts, and the big
// finals (a champion, a team knocked out, last place) as events of their own
const poW = playoffWeekFacts(cur, W), has = (k) => events.some((e) => e.startsWith(k)), wiGames = games.filter((m) => (stageOf(cur, m) || {}).kind === "winin");
// A Win and In game in the regular season: the playoff mood for that game, and its final as a PLAYOFF FINAL
const wiAsk = poW || !wiGames.length ? "" : `\nA Win and In game is on: ${wiGames.map((m) => `${team(m.h)} vs ${team(m.a)}`).join("; ")}. Both teams need it: the winner takes the playoff spot and the loser's season is over, a playoff game in all but name, so the timeline treats every swing in it like January football (nervous fans, superstitions, both fanbases loud).${has("PLAYOFF FINAL") ? " A PLAYOFF FINAL just decided it: write 5 to 7 posts for it alone, the winner's fans celebrating the clinch, the loser's fans in mourning (melodrama about the fantasy season, never the person), GLSN's account with the result and what's next, the team accounts." : ""}\n`;
const poAsk = !poW ? wiAsk : `\nIt's the playoffs: ${poW.round}. ${poW.champion ? `${poW.champion}.` : `Still alive: ${poW.still_alive.join("; ") || "none"}.`}${poW.eliminated.length ? ` Already out: ${poW.eliminated.join("; ")}.` : ""} Every game on the scoreboard is labeled with its round and what's riding on it. The playoff timeline is different from a regular Sunday: every touchdown is bigger, fans are more nervous and more superstitious, a season can end on one play, and the consolation ladder has its own dread about finishing last; let that tension show while staying real. Write 3 to 5 posts this time instead of 2 to 4.${
  has("CHAMPION") ? ` A CHAMPION was just crowned: that's the biggest moment of the league's year. Write 8 to 12 posts: GLSN's own account with a 🏆 alert, the league's official account (kind league) congratulating the champion plainly, the champion's team account celebrating, its fans losing their minds, the runner-up's fans heartbroken, panelists who picked the champion gloating and the ones who didn't eating it, Morgans on what it means in league history, ${poW.special_guest ? `the week's special guest ${poW.special_guest.name} (${poW.special_guest.handle}, kind pundit) raising a glass in character (${poW.special_guest.style}), ` : ""}and a rival grudgingly tipping his cap.` : ""}${
  has("PLAYOFF FINAL") ? ` A PLAYOFF FINAL ended a season: write 5 to 7 posts for it alone, the winner's fans booking their trip to the Bowl, the loser's fans in mourning (melodrama about the fantasy season, never the person), GLSN's account with the result and what's next, the team accounts.` : ""}${
  has("BUM BOWL FINAL") ? ` The BUM BOWL is decided: 4 to 6 posts in mock solemnity, the league office (kind league) announcing the Marines' ฿25M fine in official language, rivals roasting the fantasy season, the escapee's relief.` : ""}\n`;
const sdNow = sdOn.length ? `\nShowdowns under way (a matchup down to one NFL game; a play in that game decides it, so say so when one happens):\n${sdOn.map(sdLine).join("\n")}\n` : "";
const ask = `It's week ${W}, ${clock} ET. Write 2 to 4 social posts reacting to what just happened around the league, the way the timeline does: fans of the teams involved (celebrating, panicking, raging), a GLSN staffer with a quick take (Haredas on how the win chances just swung, Shakky on a lock going up in smoke, Absalom on a roster move, Pandaman from the stands), GLSN's own account for a final or a 🚨 big moment, maybe a team's official account after a big play, a final or a pickup ("welcome to the squad"). React to the play itself, the way people do when it happens: name the touchdown, the interception or the final and what it does to their matchup, and say it the way a real person in a group chat or on the timeline would, in their own voice. Vary it: some fans are hyped, some deadpan, some bitter, some just relieved; avoid stock hype phrases, catchphrases and forced slang, and don't open several posts the same way. Talk about players and what they did, never in stat-line shorthand like "+8.4". INJURY NEWS between games is about how much he matters: a team's best player on IR or out for the season in a playoff race sets off that fanbase (melodramatic despair: the season's over, deleting the app, begging the manager for a trade, blaming the injury-prone pick; never self-harm jokes) while rivals smell blood, and those posts can run hot; a role player ruled out for a week gets a shrug or nothing. A setback on his return date is a fresh gut punch, while an earlier return or a star coming back off IR is a revival: hope, I-never-doubted-him posts, rivals nervous. Standings news (CLINCHED, ELIMINATED, STANDINGS, ODDS) gets the timeline's take on the race: the team's fans celebrating a clinch or panicking at a slide, rivals gloating over an elimination, GLSN's account with the 🚨 for a clinch, a numbers account on a big odds swing; an elimination stings, so the jokes are about the fantasy team, never the person. The note in parentheses on a clinch or elimination (a playoff debut, a first-ever miss, a drought over) is what fans jump on, in their own words: never recite it. A player getting hurt gets the real mix: worry, lineup panic, and gallows humor about the fantasy fallout (the manager's luck, a curse, the bench guy who now has to save the week), the way fans actually react; aim the jokes at the fantasy side, not at how badly he's hurt. A NAME CHANGE is an event: write 5 to 7 posts for it, as a thread. Post 1 is the team's official account (kind team) announcing the new name like a real rebrand: a proud, slightly over-produced announcement (new name, same crew, "the era starts now"), nothing else in it. Then the replies, each with reply_to 1 (or replying to one another): the team's own fans hyped or embarrassed, rival fans trolling, a send-off for the old name, maybe the league's account noting it plainly and GLSN's account with a short 🚨 alert. The trolling reads what the name says about the team as it actually is, from the facts: its record, its roster, its manager's decisions (a 3-11 team calling itself something menacing gets "he finally admitted what his players have been doing to his season", "first accurate thing about this team all year"); supportive fans make it a rallying cry. The joke is always the fantasy team, never what the name refers to in real life. Only a numbers person (Dr. Nina Kessler, or a stats account) cites win chances. A depth add or a drop of a nobody gets a post only if there's a joke in it; a big bid, a big name dropped, or a pickup that fills a hole is worth talking about. Keep each post short, one or two sentences, and react to these events only; use the scores and game statuses as context. Mind the clock and each player's status: a player whose game is over has played (don't say he's due, or still to come), and one yet to play hasn't. event is the number of the event a post reacts to; minutes_ago is how long ago it was posted, from 0 to 14.

Events since the last update:
${events.map((e, i) => `${i + 1}. ${e}`).join("\n")}

Scoreboard now:
${scoreboard.join("\n")}
${sdAsk}${poAsk}${sdNow}
${lineups.length ? `\nStarters by game status:\n${lineups.join("\n")}\n` : ""}${(() => { const x = missingStars(cur, W); return x.length ? `\nStars teams are playing without (background, not news: now and then, not every time, a fan can miss one, mostly when his team is struggling or the guy filling in flops; yearning, nostalgia, counting the days to his return, an old highlight):\n${x.join("\n")}\n` : ""; })()}
${strawAsk}${cameo ? `\nOne of the posts comes from an award's namesake: ${cameo.who.name} (${cameo.who.handle}, kind pundit, heat 2 to 5), the namesake of the ${cameo.award} award, reacting to event ${cameo.i + 1} because ${cameo.player} is in the race for it (${cameo.race.join("; ")}). In character (${cameo.who.style}), a short reaction the way a legend chimes in on someone chasing his award. Stay fully in character: their own voice, quirks and obsessions (Zoro lost but certain, Nami counting berries, Sanji\'s kitchen, Usopp\'s tall tales, Karoo mostly quacks), never a generic sports take that anyone could have written; a parody that never quotes the series.\n` : ""}Recent live posts, so you don't repeat them; reply to one or quote-tweet it with reply_to or quote_of set to its number (101 and up), or to a post in your own batch by its number from 1, the way the timeline argues back and forth:
${recent.map((p, i) => `${101 + i}. ${p.author} (${p.handle}): ${p.text}`).join("\n") || "(none yet)"}`;

// Between-games chatter: no events, just the timeline being the timeline
const standing = cur.teams.map((t) => { const P = cur.odds && cur.odds.picture, st = P && (P.status || {})[t.id]; return `${team(t.id)} ${t.w}-${t.l}${t.t ? `-${t.t}` : ""}${t.seed ? `, seed ${t.seed}` : ""}${st ? `, ${st}` : ""}`; });
const chatAsk = `It's ${clock} ET in week ${W}, a day without NFL games, and the league's timeline doesn't go quiet. Write 5 to 8 posts of between-games chatter, the way Twitter fills a dead day:
- About half answer the recent posts below with reply_to or quote_of (their numbers, 101 and up), or each other (your own posts by number from 1): rival fans picking a fight in a team account's replies, ratio attempts, digging up a bad take and quote-tweeting it, a two- or three-post argument between fan bases, a panelist getting dunked on for a pick.
- The rest are fresh posts with no news hook, the stuff real timelines are made of: engagement bait ("Name a worse lineup decision this season. I'll wait.", "Rank the 8 teams, wrong answers only", "Reply with your team and I'll tell you how it ends"), hot takes, a smug stat flex, a fan posting through a bad week, a shitpost, a prediction someone will regret. Don't copy those examples; find the league's own versions.
Fan bases move as packs. Keep it about the fantasy teams, the standings and the managers' football decisions, same rules as always; use only the facts below and the posts, never invent a result or a move. event is 0 for every post; minutes_ago 0 to 90.

Standings:
${standing.join("\n")}

This week's games:
${scoreboard.join("\n")}
${(() => { const x = missingStars(cur, W); return x.length ? `\nStars teams are without:\n${x.join("\n")}\n` : ""; })()}${strawAsk}
Recent posts (reply or quote with these numbers):
${recent.map((p, i) => `${101 + i}. ${p.author} (${p.handle}): ${p.text}`).join("\n") || "(none yet)"}`;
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
