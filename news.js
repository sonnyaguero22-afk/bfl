// Writes league news with Claude: draft-day coverage of each season's draft, a recap after every finished week (with fan/pundit social
// posts, fresh team bios and quick takes on how earlier trades are aging), a preview before each week's first game and a short
// Sunday-morning final word, a reaction to every trade, and a look back at each finished season.
// Each article is saved once in news/ and never rewritten.
// Stories that fail are logged as ::warning:: lines so they show on the run's summary page.
// Runs in GitHub Actions after build.js; does nothing without ANTHROPIC_API_KEY.
// Usage: node news.js            (write what's missing)
//        node news.js --dry-run  (print the facts that would be sent; no API calls)
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
const { published, natural, etLabel, eastern, thursday } = require("./when");
// The prompt text (the system prompt, the asks, the playoff and storyline notes) lives in prompts/news.js
const { system, STORYLINE_VOICE, PLAYOFF_ASK, asks, bylineNote, datedNote, avoidNote, biosAsk } = require("./prompts/news");

const MODEL = "claude-opus-5-5";
const MODELS = { final: "claude-sonnet-5-5" }; // short and fact-driven, so the cheaper model
const MAX_PER_RUN = 16; // keeps any one run's cost predictable; the rest are written next run
const NEWS = path.join(__dirname, "news");
const DRY = process.argv.includes("--dry-run");

// ---------- League data (the same data.js the site uses) ----------
global.window = {};
eval(fs.readFileSync(path.join(__dirname, "public", "data.js"), "utf8"));
const D = window.LEAGUE;
const S = Object.fromEntries(D.seasons.map((s) => [s.year, s]));
for (const s of D.seasons) s.byId = Object.fromEntries(s.teams.map((t) => [t.id, t]));
const mgr = (k) => D.managers[k].first;
// Teams can change hands mid-season (Ramon, 2025)
const eraAt = (t, wk) => { let e = (t.eras || [])[0] || null; for (const x of t.eras || []) if (wk >= x.from) e = x; return e; };
const mgrAt = (t, wk) => (eraAt(t, wk) || t).mgr;
const nameAt = (t, wk) => (eraAt(t, wk) || t).name;
const who = (t, wk) => `${nameAt(t, wk)} (${mgr(mgrAt(t, wk))})`;
const ordinal = (n) => `${n}${["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th"}`;
const r1 = (n) => Math.round(n * 10) / 10;
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
const done = (m) => m.win !== null && !m.live;
const STATUS = { bye: "on bye", out: "did not play (injured, inactive or out)" };
// (ESPN lists a two-week matchup's weeks in any order: 2026's semifinals came as 16, 15, which left the week 15 preview
// without lineups)
const spans = (s, wk) => ((s.periods || {})[wk] || [wk]).map(Number).sort((a, b) => a - b);
// The NFL week a matchup's stories are about: the one on now in a two-week matchup under way (build.js m.leg), else its first
const legOf = (s, W) => (s.matchups.find((m) => m.wk === W && m.a && m.live && m.leg) || {}).leg;
const nowSp = (s, W) => (legOf(s, W) || {}).sp || spans(s, W)[0];

// ---------- Facts for each kind of story ----------
function recordsThrough(s, W) {
  const r = Object.fromEntries(s.teams.map((t) => [t.id, { w: 0, l: 0, t: 0, pf: 0, seq: [] }]));
  for (const m of s.matchups.filter((m) => m.wk <= Math.min(W, s.regWeeks) && done(m)).sort((a, b) => a.wk - b.wk)) {
    for (const [id, p] of [[m.h, m.hp], [m.a, m.ap]]) {
      const x = r[id]; x.pf += p;
      const res = m.win === id ? "W" : m.win === 0 ? "T" : "L";
      x[res === "W" ? "w" : res === "L" ? "l" : "t"]++; x.seq.push(res);
    }
  }
  for (const x of Object.values(r)) { let k = x.seq.length - 1, n = 0; while (k >= 0 && x.seq[k] === x.seq[x.seq.length - 1]) { n++; k--; } x.streak = x.seq.length ? x.seq[x.seq.length - 1] + n : ""; }
  return r;
}
function oddsAt(s, N, id, key = "c") { if (!s.odds) return null; const i = s.odds.weeks.indexOf(N); return i < 0 ? null : s.odds.t[id][key][i]; }
function pregameWin(s, m) {
  if (!s.odds) return null;
  let i = -1; s.odds.weeks.forEach((N, j) => { if (N <= m.wk - 1) i = j; });
  if (i < 0) return null;
  const len = spans(s, m.wk).length;
  const near = m.wk === s.odds.weeks[i] + 1 || !s.odds.t[m.h].far, k = near ? "str" : "far", spread = near ? s.odds.sd || 20 : s.odds.farSd || s.odds.sd || 20;
  return Phi(((s.odds.t[m.h][k][i] - s.odds.t[m.a][k][i]) * len) / (spread * Math.sqrt(2 * len)));
}
// The cast (GLSN's staff and panel, guest stars, namesakes, Straw Hats) lives in site/cast.js, shared with the site;
// each list here keeps only the fields the stories use
const CAST = require("./site/cast");
const pick = (o, ...ks) => Object.fromEntries(ks.filter((k) => k in o).map((k) => [k, o[k]]));
// Guest stars join the panel now and then: "crew" guests in regular-season slots, "legend" guests only in the playoffs and the Bowl
const GUESTS = CAST.GUESTS.map((g) => pick(g, "name", "handle", "tier", "role", "epithet", "style"));
// This week's guest: a crew guest every third regular-season week (2, 5, 8, 11, 14), a legend every playoff week.
// Each season shuffles both lists (seeded by the year), so the order changes and nobody repeats within a season.
const guestWeek = (W, reg) => W > reg || W % 3 === 2;
const guestOrder = (tier, year) => { let x = year * 7919 + (tier === "legend" ? 17 : 3); const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  return GUESTS.filter((g) => g.tier === tier).map((g) => [rnd(), g]).sort((a, b) => a[0] - b[0]).map((p) => p[1]); };
const guestFor = (s, W) => { if (!guestWeek(W, s.regWeeks)) return null;
  if (W > s.regWeeks) { const L = guestOrder("legend", s.year); return L[(W - s.regWeeks - 1) % L.length]; }
  const C = guestOrder("crew", s.year); let n = 0; for (let w = 1; w < W; w++) if (guestWeek(w, s.regWeeks)) n++;
  return C[n % C.length]; };
// GLSN, the Grand Line Sports Network: the league's made-up network, its writers and whose byline each story type runs under
const STAFF = CAST.STAFF.map((p) => pick(p, "name", "handle", "role", "beat", "voice"));
const GLSN = pick(CAST.GLSN, "name", "handle");
const BYLINE = CAST.BYLINE;
// The preview panel, and who held each seat before GLSN took over (2026, week 12): a seat's record and berries carry over
const PANEL = CAST.PANEL.map((p) => pick(p, "name", "handle", "role", "style"));
const SEAT = Object.fromEntries(CAST.FORMER.map((f) => [f.name, f.seat]));
// Saved stories of a type for a season, oldest first
const saved = (type, year) => (fs.existsSync(NEWS) ? fs.readdirSync(NEWS).filter((f) => f.startsWith(`${type}-${year}-`)).map((f) => JSON.parse(fs.readFileSync(path.join(NEWS, f), "utf8"))).sort((a, b) => a.wk - b.wk) : []);
// Each panelist's season record on picks so far, how last week's picks went, and their berry bankroll: ฿100M a
// season, lean ฿5M, confident ฿10M, lock ฿25M, paid at Luffy's pregame odds (the same rules as the site)
const STAKE = { lean: 5e6, confident: 10e6, lock: 25e6 }, BANKROLL = 100e6;
const berries = (v) => `${v < 0 ? "-" : ""}฿${Math.round(Math.abs(v) / 1e6)}M`;
function panelRecords(s, before) {
  const rec = Object.fromEntries(PANEL.map((p) => [p.name, { w: 0, l: 0, locks_w: 0, locks_l: 0, last_week: [], b: BANKROLL }]));
  for (const pv of saved("preview", s.year).filter((a) => a.wk < before)) for (const g of pv.picks || []) {
    const m = s.matchups.find((x) => x.wk === pv.wk && [x.h, x.a].includes(g.h) && [x.h, x.a].includes(g.a));
    if (!m || m.win === null || m.live) continue;
    for (const p of g.panel) { const r = rec[SEAT[p.panelist] || p.panelist]; if (!r) continue; const ok = p.id === m.win;
      r[ok ? "w" : "l"]++; if (p.confidence === "lock") r[ok ? "locks_w" : "locks_l"]++;
      const hp = pregameWin(s, m), pr = Math.min(0.95, Math.max(0.05, hp == null ? 0.5 : p.id === m.h ? hp : 1 - hp)), stake = STAKE[p.confidence] || STAKE.lean;
      r.b += ok ? (stake * (1 - pr)) / pr : -stake;
      if (pv.wk === before - 1) r.last_week.push(`${ok ? "hit" : "missed"} on ${p.pick}${p.confidence === "lock" ? " (lock)" : ""}`); }
  }
  return Object.fromEntries(Object.entries(rec).map(([k, r]) => [k, { record: `${r.w}-${r.l}`, locks: `${r.locks_w}-${r.locks_l}`, berries: `${berries(r.b)} (started the season with ${berries(BANKROLL)})`, last_week: r.last_week.length ? r.last_week : undefined }]));
}
// All-time head-to-head between two managers, before a given week of a season
function h2hBefore(a, b, year, wk) {
  let w = 0, l = 0, last = null;
  for (const s of D.seasons) for (const m of s.matchups) {
    if (m.win === null || m.live || s.year > year || (s.year === year && m.wk >= wk)) continue;
    const x = mgrAt(s.byId[m.h], m.wk), y = mgrAt(s.byId[m.a], m.wk);
    if (!((x === a && y === b) || (x === b && y === a))) continue;
    const aWon = (m.win === m.h && x === a) || (m.win === m.a && y === a);
    if (m.win !== 0) aWon ? w++ : l++;
    last = `${s.year} week ${m.wk}: ${mgr(aWon ? a : b)} won ${Math.max(m.hp, m.ap)} to ${Math.min(m.hp, m.ap)}`;
  }
  return { record: `${mgr(a)} ${w}-${l} ${mgr(b)}`, last_meeting: last };
}
const pct = (p) => (p == null ? null : `${Math.round(p * 100)}%`);
// Starters by team for the NFL week being played (nowSp), as names
const startersAt = (s, W) => Object.fromEntries(Object.entries(s.lineups[nowSp(s, W)] || {}).map(([id, ps]) => [id, ps.filter((p) => p.slot !== "BN" && p.slot !== "IR").map((p) => p.n)]));
// Revenge games (a starter facing a manager he played for before) pile up as the league ages, so the preview gets
// at most the week's best one, and only a fresh one: he left that manager this season or last, after a real stint
// (3+ weeks; this season, any), or a long one (a full season's worth) that ended within three years
function revengeGames(s, W) {
  const out = [];
  for (const m of s.matchups.filter((x) => x.wk === W && x.a)) for (const [id, opp] of [[m.h, m.a], [m.a, m.h]]) { const ok = mgrAt(s.byId[opp], W);
    for (const p of ((s.lineups[nowSp(s, W)] || {})[id] || []).filter((q) => q.slot !== "BN" && q.slot !== "IR" && q.pos !== "K" && q.pos !== "D/ST" && (q.proj || 0) >= 8)) {
      const had = stints(p.n).filter((x) => x.k === ok && x.y * 100 + x.wk < s.year * 100 + W), l = had[had.length - 1];
      if (!had.length) continue;
      const ago = s.year - l.y, fresh = ago === 0 || (ago === 1 && had.length >= 3) || (ago <= 3 && had.length >= 14);
      if (!fresh) continue;
      out.push({ score: p.proj + 1.5 * Math.min(had.length, 10) + [8, 3, 0, 0][ago], txt: `${p.n} (${who(s.byId[id], W)}) faces ${mgrFirst(ok)}, who had him in ${span(had)}` }); } }
  return out.length ? out.sort((a, b) => b.score - a.score).slice(0, 1).map((x) => x.txt) : undefined;
}
// A team's best players who can't play this week (on bye or ruled out), benched or not: a top-three scorer as a starter
// this season, or a regular starter among its top six. A manager who already benched them leaves no hole, so without this the preview
// never knew Kaushal was without Lamb and Prescott (both Dallas, on bye) in 2026 week 14's elimination game
function missingThisWeek(s, id, W) {
  const sps = legOf(s, W) ? [nowSp(s, W)] : spans(s, W), now = sps.flatMap((sp) => (s.lineups[sp] || {})[id] || []), seen = {}, starts = {}, wks = {};
  for (const w in s.lineups) if (+w < sps[0]) for (const p of (s.lineups[w][id] || [])) { wks[p.n] = (wks[p.n] || 0) + 1; if (p.slot !== "BN" && p.slot !== "IR") { seen[p.n] = (seen[p.n] || 0) + (p.pts || 0); starts[p.n] = (starts[p.n] || 0) + 1; } }
  const rank = Object.keys(seen).sort((a, b) => seen[b] - seen[a]), out = [];
  for (const p of now.filter((q, i) => now.findIndex((x) => x.n === q.n) === i)) {
    const r = rank.indexOf(p.n), regular = wks[p.n] && (starts[p.n] || 0) / wks[p.n] >= 0.5;
    if (r < 0 || !(r < 3 || (regular && r < 6))) continue;
    const bye = s.nflByes && sps.includes(s.nflByes[p.pro]), out_ = ["OUT", "INJURY_RESERVE", "SUSPENSION"].includes(p.inj);
    if (!bye && !out_) continue;
    out.push(`${p.n} (${p.pos}, ${p.pro}): ${r1(seen[p.n])} points as a starter this season, the team's ${r === 0 ? "top scorer" : `No. ${r + 1} scorer`}; ${bye ? `${p.pro} is on bye this week` : p.inj === "INJURY_RESERVE" ? "on injured reserve" : p.inj === "SUSPENSION" ? "suspended" : "ruled out"}`);
  }
  return out.length ? out : undefined;
}
// What the panel needs before a week: matchups with records, win chances, Ones to Watch, history, odds
function previewFacts(s, W) {
  const rec = recordsThrough(s, W - 1), N = s.odds ? s.odds.weeks[s.odds.weeks.length - 1] : null;
  const rk = (saved("rankings", s.year).filter((a) => a.wk === W - 1)[0] || {}).power_rankings;
  return {
    season: s.year, week: W, regular_season_weeks: s.regWeeks,
    games: s.matchups.filter((m) => m.wk === W && m.a).map((m) => {
      const holes = new Set((m.holes || []).map((x) => x.n));
      const t = (id) => ({ team: who(s.byId[id], W), record: `${rec[id].w}-${rec[id].l}`, streak: rec[id].streak, last_three: rec[id].seq.slice(-3).join(""), points_for: r1(rec[id].pf),
        last_three_scores: s.matchups.filter((x) => x.wk < W && x.a && done(x) && (x.h === id || x.a === id)).sort((a, b) => a.wk - b.wk).slice(-3).map((x) => (x.h === id ? x.hp : x.ap)),
        starters: (((s.lineups[nowSp(s, W)] || {})[id]) || []).filter((p) => p.slot !== "BN" && p.slot !== "IR" && !holes.has(p.n)).map((p) => `${p.n} (${p.pos}, ${p.pro}${p.proj ? `, projected ${r1(p.proj)}` : ""})`),
        title_odds: N == null ? null : `${Math.round(oddsAt(s, N, id))}%`, playoff_odds: N == null ? null : `${Math.round(oddsAt(s, N, id, "p"))}%`,
        best_players_missing_this_week: missingThisWeek(s, id, W) });
      return { game: `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`, home: t(m.h), away: t(m.a),
        // Managers fill most holes by Sunday, so the preview leads with the lineup as it should be set
        home_win_chance: pct(m.psimFixed ?? m.psim),
        spots_to_fill: m.holes ? m.holes.map((x) => `${x.n} (${x.pos}) for ${who(s.byId[x.id], W)}: ${x.why}`) : undefined,
        head_to_head: h2hBefore(mgrAt(s.byId[m.h], W), mgrAt(s.byId[m.a], W), s.year, W),
        ones_to_watch: (m.watchFixed || m.watch || []).map((x) => ({ player: `${x.n} (${x.pos}, ${x.pro})`, for: who(s.byId[x.id], W), [`win_chance_if_he_scores_${x.boomAt}_or_more`]: `${x.boom}%`, [`if_under_${x.bustAt}`]: `${x.bust}%` })),
        stacks: (m.stacksFixed || m.stacks || []).map((k) => `${k.qb} and ${k.rec} for ${who(s.byId[k.id], W)}`),
        playoff: playoffGameFacts(s, m, W) };
    }),
    playoff_week: playoffWeekFacts(s, W),
    revenge_games: revengeGames(s, W),
    on_the_line: seasonNotesFacts(s.year, (x) => x.still_in_play, 8),
    last_week_power_rankings: rk ? rk.map((x) => `${x.rank}. ${x.team}`) : undefined,
    playoff_picture: pictureFacts(s, W - 1),
    recent_trades: s.trades.filter((t) => t.wk >= W - 1).map((t) => ({ teams: t.teams.map((id) => who(s.byId[id], W)), received: Object.fromEntries(Object.entries(t.got).map(([id, g]) => [who(s.byId[id], W), g.map((x) => x.split("|")[0])])) })),
    panel: PANEL.map((p) => ({ name: p.name, role: p.role, style: p.style, season_picks: panelRecords(s, W)[p.name] })),
    // The first preview after GLSN took over the panel says so
    new_panel: saved("preview", s.year).some((pv) => (pv.picks || []).some((g) => g.panel.some((p) => PANEL.some((q) => q.name === p.panelist)))) ? undefined
      : `GLSN, the Grand Line Sports Network, takes over the broadcast this week: ${Object.entries(SEAT).map(([o, n]) => `${n} takes ${o}'s seat`).join(", ")}, inheriting each seat's season_picks record and berries. Open with a short, fun welcome to the new crew and a send-off for the old one.`,
    guest: (() => { const g = guestFor(s, W); if (!g) return undefined;
      const before = saved("preview", s.year).filter((a) => a.wk < W && (a.picks || []).some((x) => x.panel.some((p) => p.panelist === g.name))).length;
      return { name: g.name, handle: g.handle, billing: g.tier === "legend" ? "special guest for the playoffs" : "guest", epithet: g.epithet, style: g.style, first_appearance: !before }; })(),
  };
}
// Real quotes managers gave GLSN, keyed by story id. "starting" is the player the quote is about: if the
// manager benches him anyway, the facts say so, and live.js posts about it if he does it later
const QUOTES = {
  "final-2026-11": [{ manager: "Sonny", starting: "Jaxon Smith-Njigba", asked: "why Jaxon Smith-Njigba is still in his lineup Sunday morning", quote: "I'm not resting my sunshine" }],
};
const quoteTeam = (q, s, W) => s.teams.find((x) => mgr(mgrAt(x, W)) === q.manager);
function quotesFor(id, s, W) {
  const now = startersAt(s, W);
  return (QUOTES[id] || []).map((q) => { const t = quoteTeam(q, s, W), benched = q.starting && t && !(now[t.id] || []).includes(q.starting);
    return { manager: q.manager, asked: q.asked, said: q.quote, then: benched ? `since saying it, ${q.manager} has taken ${q.starting} out of his starting lineup anyway` : undefined }; });
}
// The Sunday final word: what changed since the preview (lineups, injuries, the early games' points) and holes still open
function finalFacts(s, W) {
  // In a two-week matchup's second week it follows up on that week's own preview
  const leg = legOf(s, W), later = leg && leg.at > 1, pv = saved(later ? "second" : "preview", s.year).find((a) => a.wk === W) || {}, was = pv.starters || {}, now = startersAt(s, W);
  return {
    season: s.year, week: later ? leg.sp : W, two_week_matchup: later ? legNote(s, W) : undefined, preview_title: pv.title, preview_went_up: pv.created ? etLabel(new Date(pv.created)) : undefined,
    games: s.matchups.filter((m) => m.wk === W && m.a).map((m) => {
      const then = (pv.chances || []).find((x) => x.h === m.h && x.a === m.a);
      const side = (id) => { const before = was[id] || [], after = now[id] || [];
        return { team: who(s.byId[id], W), points_so_far: id === m.h ? m.hp : m.ap, points_by_week: later ? legSplit(s, m, id) : undefined,
          moved_into_lineup: was[id] ? after.filter((n) => !before.includes(n)) : undefined, moved_out: was[id] ? before.filter((n) => !after.includes(n)) : undefined,
          best_players_missing_this_week: missingThisWeek(s, id, W),
          already_played: (s.lineups[nowSp(s, W)] || {})[id]?.filter((p) => p.slot !== "BN" && p.slot !== "IR" && p.pts).map((p) => `${p.n} ${p.pts}`) }; };
      return { game: `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`, home: side(m.h), away: side(m.a),
        home_win_chance_at_preview: then ? pct(then.p) : undefined,
        home_win_chance_now: pct(m.psim),
        unfilled_spots: m.holes ? m.holes.map((x) => `${x.n} (${x.pos}) for ${who(s.byId[x.id], W)}: ${x.why}`) : undefined,
        home_win_chance_if_filled: m.holes && m.psimFixed != null ? pct(m.psimFixed) : undefined,
        panel_picks: ((pv.picks || []).find((g) => g.h === m.h && g.a === m.a) || { panel: [] }).panel.map((p) => `${p.panelist}: ${p.pick} (${p.confidence})`),
        ones_to_watch: (m.watch || []).map((x) => ({ player: `${x.n} (${x.pos}, ${x.pro})`, for: who(s.byId[x.id], W), [`win_chance_if_he_scores_${x.boomAt}_or_more`]: `${x.boom}%`, [`if_under_${x.bustAt}`]: `${x.bust}%` })),
        playoff: (() => { const x = playoffGameFacts(s, m, W); return x && { round: x.round, stakes: x.stakes, seeds: `${x.home.seed || "-"} vs ${x.away.seed || "-"}` }; })() };
    }),
    playoff_week: playoffWeekFacts(s, W), panel_checkins: pv.checkins ? pv.checkins.map((g) => ({ game: g.game, panel: g.panel.map((p) => `${p.panelist}: ${p.pick} (${p.stance})`) })) : undefined,
    moves_since_preview: pv.created ? s.moves.filter((x) => x.date >= Date.parse(pv.created) && s.byId[x.tm]).map((x) => ({ team: who(s.byId[x.tm], W), added: x.add.map((n) => n.split("|")[0]), dropped: x.drop.map((n) => n.split("|")[0]) })) : undefined,
    panel: PANEL.map((p) => ({ name: p.name, role: p.role, style: p.style })),
    manager_quotes: quotesFor(`final-${s.year}-${W}${later ? `-${leg.sp}` : ""}`, s, W),
  };
}
// ---------- Between the weeks of a two-week matchup ----------
// The semifinals run over two NFL weeks, one score: ESPN has no result until the second is over, so the recap waits, and
// week 16 of 2026 would have had no story at all (Sonny: it's the playoffs, we can't leave it dead). The first week gets a
// Halftime Report, the second its own preview and final word.
const legNote = (s, W) => { const sps = spans(s, W), leg = legOf(s, W);
  return `One game over NFL weeks ${sps.join(" and ")}, points added up; the winner is decided only when week ${sps[sps.length - 1]} ends. Week ${leg.sp - 1} is over and nobody has advanced, been eliminated or won yet. Call them week ${sps.join(" and week ")}, never "matchup ${W}"`; };
const isStarter = (p) => p.slot !== "BN" && p.slot !== "IR";
const legSplit = (s, m, id) => Object.fromEntries(((m.leg || {}).split || []).slice(0, (m.leg || {}).pre ? m.leg.at - 1 : undefined).map((x, i) => [`week_${spans(s, m.wk)[i]}`, x[id === m.h ? 0 : 1]]));
// Each game with its first week told in full (starters against their projections, the bench, the Bounty Board), what the
// team behind needs, and the week to come
function legFacts(s, W) {
  const leg = legOf(s, W), was = leg.sp - 1, pv = saved("preview", s.year).find((a) => a.wk === W) || {}, N = s.odds ? s.odds.weeks[s.odds.weeks.length - 1] : null, rec = recordsThrough(s, s.regWeeks);
  const line = (p) => `${p.n} (${p.pos}, ${p.pro}) ${p.pts}${p.proj ? `, projected ${r1(p.proj)}` : ""}${p.st ? ` (${STATUS[p.st] || p.st})` : ""}`;
  return {
    season: s.year, week_just_finished: was, week_to_come: leg.sp, two_week_matchup: legNote(s, W),
    games: s.matchups.filter((m) => m.wk === W && m.a).map((m) => {
      const d = r1((m.hp - m.ap) * 10) / 10, lead = d >= 0 ? m.h : m.a, chase = lead === m.h ? m.a : m.h, gap = Math.round(Math.abs(m.hp - m.ap) * 100) / 100;
      const holes = new Set((m.holes || []).map((x) => x.n)), pre = (s.pregame || {})[`${m.wk}-${m.h}-${m.a}`], p = m.psimFixed ?? m.psim;
      const side = (id) => { const L = (s.lineups[was] || {})[id] || [], st = L.filter(isStarter).sort((a, b) => b.pts - a.pts), next = ((s.lineups[leg.sp] || {})[id] || []).filter(isStarter);
        return { team: who(s.byId[id], W), regular_season_record: `${rec[id].w}-${rec[id].l}`, points_so_far: id === m.h ? m.hp : m.ap, points_by_week: legSplit(s, m, id),
          [`week_${was}_starters`]: st.map(line), [`week_${was}_best_on_the_bench`]: L.filter((q) => q.slot === "BN" && q.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 2).map(line),
          [`week_${leg.sp}_starters`]: next.filter((q) => !holes.has(q.n)).map((q) => `${q.n} (${q.pos}, ${q.pro}${q.proj ? `, projected ${r1(q.proj)}` : ""}${q.inj && q.inj !== "ACTIVE" ? `, ${q.inj.toLowerCase().replace(/_/g, " ")}` : ""})`),
          [`week_${leg.sp}_projected_total`]: r1(next.reduce((x, q) => x + (q.proj || 0), 0)),
          title_odds_now: m.tier === "WINNERS_BRACKET" && N > s.regWeeks ? `${Math.round(oddsAt(s, N, id))}%` : undefined, last_place_odds_now: m.tier !== "WINNERS_BRACKET" && N > s.regWeeks ? `${Math.round(oddsAt(s, N, id, "l"))}%` : undefined,
          best_players_missing_this_week: missingThisWeek(s, id, W) }; };
      return { game: `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`, home: side(m.h), away: side(m.a),
        standing: gap ? `${who(s.byId[lead], W)} leads by ${gap}; ${who(s.byId[chase], W)} has to outscore them by more than ${gap} in week ${leg.sp} to win` : `tied going into week ${leg.sp}`,
        home_win_chance_before_the_matchup: pre ? pct(pre.p) : undefined, home_win_chance_now: pct(p),
        [`week_${was}_bounty_board`]: (watchResults(s, m, W) || []).filter((x) => x.nfl_week === was),
        [`week_${leg.sp}_ones_to_watch`]: (m.watchFixed || m.watch || []).map((x) => ({ player: `${x.n} (${x.pos}, ${x.pro})`, for: who(s.byId[x.id], W), [`win_chance_if_he_scores_${x.boomAt}_or_more_in_week_${leg.sp}`]: `${x.boom}%`, [`if_under_${x.bustAt}`]: `${x.bust}%` })),
        spots_to_fill: m.holes ? m.holes.map((x) => `${x.n} (${x.pos}) for ${who(s.byId[x.id], W)}: ${x.why}`) : undefined,
        head_to_head: h2hBefore(mgrAt(s.byId[m.h], W), mgrAt(s.byId[m.a], W), s.year, W),
        panel_picks_before_the_matchup: ((pv.picks || []).find((g) => g.h === m.h && g.a === m.a) || { panel: [] }).panel.map((x) => `${x.panelist}: ${x.pick} (${x.confidence})`),
        playoff: playoffGameFacts(s, m, W) };
    }),
    playoff_week: playoffWeekFacts(s, W),
    whats_next: `The two semifinal winners play for ${bowlTitle(s)} in NFL week ${spans(s, W + 1)[0]}; the two ladder losers play the Bum Bowl that week for last place`,
    missing_stars: (() => { const x = missingStars(s, leg.sp); return x.length ? x : undefined; })(),
  };
}
// The second week's preview: the same facts, the first week told in short, plus the moves made since it ended and the panel
function secondFacts(s, W) {
  const f = legFacts(s, W), was = f.week_just_finished, ht = saved("halftime", s.year).find((a) => a.wk === W);
  for (const g of f.games) for (const x of [g.home, g.away]) { const k = `week_${was}_starters`; x[`week_${was}_best_starters`] = x[k].slice(0, 3); delete x[k]; delete x[`week_${was}_best_on_the_bench`]; }
  const since = ht ? Date.parse(ht.created) : Infinity;
  return { ...f, halftime_report_title: ht ? ht.title : undefined,
    moves_since_halftime: s.moves.filter((x) => x.date >= since && s.byId[x.tm]).map((x) => ({ team: who(s.byId[x.tm], W), added: x.add.map((n) => n.split("|")[0]), dropped: x.drop.map((n) => n.split("|")[0]) })),
    revenge_games: revengeGames(s, W), on_the_line: seasonNotesFacts(s.year, (x) => x.still_in_play, 5),
    panel: PANEL.map((p) => ({ name: p.name, role: p.role, style: p.style })), guest: (() => { const g = guestFor(s, W); return g ? { name: g.name, handle: g.handle, epithet: g.epithet, style: g.style } : undefined; })() };
}
// The Buckaroo Bowl's and the Bum Bowl's games, for the stories that build up to them on championship week
const stageGame = (s, kind) => s.matchups.find((m) => m.a && m.wk > s.regWeeks && (stageOf(s, m) || {}).kind === kind);
const bowlGame = (s) => stageGame(s, "bowl");
// This season's meetings between two teams, and each finalist's facts for the Bowl buildup
const seasonSeries = (s, m) => s.matchups.filter((x) => x.wk < m.wk && x.a && done(x) && [x.h, x.a].includes(m.h) && [x.h, x.a].includes(m.a))
  .map((x) => ({ wk: x.wk, win: x.win, h: x.h === m.h ? x.hp : x.ap, a: x.h === m.h ? x.ap : x.hp }));
const GROUPS = ["QB", "RB", "WR", "TE", "K", "D/ST"];
// Tale of the Tape: the two finalists side by side. rows are the numbers the site shows in the table, straight from here
function tapeFacts(s, W, m = bowlGame(s)) {
  const bum = stageOf(s, m).kind === "bum", sp = nowSp(s, W), rec = recordsThrough(s, s.regWeeks), byPf = [...s.teams].sort((a, b) => rec[b.id].pf - rec[a.id].pf).map((t) => t.id);
  const past = Object.keys(s.lineups).map(Number).filter((w) => w < sp), series = seasonSeries(s, m);
  const lineup = (id) => ((s.lineups[sp] || {})[id] || []).filter(isStarter);
  // What each position scored a week as starters, and where that ranks in the league
  const perWeek = (id, g) => past.reduce((x, w) => x + ((s.lineups[w] || {})[id] || []).filter((p) => isStarter(p) && p.pos === g).reduce((y, p) => y + (p.pts || 0), 0), 0) / past.length;
  const rank = (id, g) => 1 + s.teams.filter((t) => perWeek(t.id, g) > perWeek(id, g)).length;
  const starts = (id, n) => past.flatMap((w) => ((s.lineups[w] || {})[id] || []).filter((p) => p.n === n && isStarter(p)));
  const side = (id) => { const t = s.byId[id], h = postseasonHistory(mgrAt(t, W), s.year, m.wk), wins = series.filter((x) => x.win === id).length;
    const games = s.matchups.filter((x) => x.wk <= s.regWeeks && done(x) && [x.h, x.a].includes(id)).map((x) => (x.h === id ? x.hp : x.ap));
    return { id, h, wins, rec: `${rec[id].w}-${rec[id].l}${rec[id].t ? `-${rec[id].t}` : ""}`, high: Math.max(...games), games, proj: r1(lineup(id).reduce((x, p) => x + (p.proj || 0), 0)) }; };
  const A = side(m.h), B = side(m.a), p = m.psimFixed ?? m.psim, two = (f) => [f(A), f(B)], last = (n) => n.replace(/ (Jr\.|Sr\.|I{2,3}|IV)$/, "").split(" ").slice(1).join(" ") || n;
  const rows = [["Record", ...two((x) => x.rec)], ["Seed", ...two((x) => String(s.byId[x.id].seed || "–"))],
    ["Points a week", ...two((x) => `${(rec[x.id].pf / x.games.length).toFixed(1)} (${ordinal(byPf.indexOf(x.id) + 1)})`)], ["Season high", ...two((x) => x.high.toFixed(2))],
    ["Season series", ...two((x) => String(x.wins))], ["Buckaroo Bowl titles", ...two((x) => String(x.h.n_titles))], bum ? ["Last-place finishes", ...two((x) => x.h.last_place_finishes || "None")] : ["Playoff record", ...two((x) => x.h.playoff_record)],
    ...GROUPS.map((g) => [g, ...two((x) => { const ps = lineup(x.id).filter((q) => q.pos === g); return ps.length ? `${ps.map((q) => (g === "D/ST" ? q.n.replace(" D/ST", "") : last(q.n))).join(", ")} (${r1(ps.reduce((y, q) => y + (q.proj || 0), 0))})` : "–"; })]),
    ["Projected", ...two((x) => x.proj.toFixed(1))], ...(p == null ? [] : [["Luffy", pct(p), pct(1 - p)]])];
  const team = (x) => ({ team: who(s.byId[x.id], W), record: x.rec, seed: s.byId[x.id].seed, points_rank: byPf.indexOf(x.id) + 1,
    starters: lineup(x.id).map((q) => { const st = starts(x.id, q.n); return `${q.n} (${q.pos}, ${q.pro}), projected ${r1(q.proj || 0)}${st.length ? `, ${r1(st.reduce((y, z) => y + z.pts, 0))} points in ${st.length} starts for this team, best ${Math.max(...st.map((z) => z.pts))}` : ", no starts for this team yet"}${q.inj && q.inj !== "ACTIVE" ? `, ${q.inj.toLowerCase().replace(/_/g, " ")}` : ""}`; }),
    points_a_week_by_position: Object.fromEntries(GROUPS.map((g) => [g, `${r1(perWeek(x.id, g))} (${ordinal(rank(x.id, g))} in the league)`])), best_players_missing_this_week: missingThisWeek(s, x.id, W) });
  return { season: s.year, week: sp, lineups_note: "lineups as set right now; the game runs from Thursday night through Monday night's last kickoff, so nothing is decided Thursday, and each spot can be changed until that player's own game starts", bowl: bum ? undefined : bowlTitle(s), home: team(A), away: team(B), tape: rows,
    season_series: series.map((x) => `week ${x.wk}: ${who(s.byId[x.win], x.wk)} won ${Math.max(x.h, x.a)} to ${Math.min(x.h, x.a)}`), all_time: h2hBefore(mgrAt(s.byId[m.h], W), mgrAt(s.byId[m.a], W), s.year, W),
    home_win_chance: pct(p), playoff: playoffGameFacts(s, m, W), playoff_week: playoffWeekFacts(s, W), on_the_line: seasonNotesFacts(s.year, () => true, 8) };
}
// The Bum Bowl's own preview, once its two teams are set: the same tape, how each season got here, everyone who has finished
// last, and what the panel said when the ladder was drawn (Sonny, December 2026: the first two champion against last place
// deserved more than a paragraph in the week's preview)
function bumFacts(s, W) {
  const m = stageGame(s, "bum"), drawn = saved("ladder", s.year)[0];
  const arc = (id) => ({ team: who(s.byId[id], W), season_arc: seasonArc(s, id, s.regWeeks), track_record: trackNote(mgrAt(s.byId[id], W), s.year, false) });
  const names = [m.h, m.a].flatMap((id) => [nameAt(s.byId[id], W), mgr(mgrAt(s.byId[id], W))]), notes = seasonNotesFacts(s.year, (x) => names.some((n) => x.note.includes(n)), 6);
  return { ...tapeFacts(s, W, m), on_the_line: notes, game: `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`,
    at_stake: "the loser finishes last, pays the Marines a ฿25M fine and goes up in the Hall of Shame for good; the winner finishes second to last and is spared all of it",
    how_they_got_here: [arc(m.h), arc(m.a)],
    last_place_finishers: D.seasons.filter((z) => z.done && z.year < s.year).map((z) => { const t = z.teams.find((x) => x.final === z.teams.length), r = recordsThrough(z, z.regWeeks)[t.id]; return `${z.year}: ${who(t, z.regWeeks)}, ${r.w}-${r.l}`; }),
    panel_picks_when_the_ladder_was_drawn: drawn && drawn.panel ? drawn.panel.map((p) => `${p.panelist}: ${p.last_place}`) : undefined,
    panel: PANEL.map((p) => ({ name: p.name, role: p.role, style: p.style })) };
}
// Bowl Media Day: only what the managers really said (QUOTES), with the game's background
function mediaFacts(s, W) {
  const m = bowlGame(s), p = m.psimFixed ?? m.psim;
  return { season: s.year, week: nowSp(s, W), bowl: bowlTitle(s), game: `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`, home_win_chance: pct(p), manager_quotes: quotesFor(`media-${s.year}-${W}`, s, W),
    season_series: seasonSeries(s, m).map((x) => `week ${x.wk}: ${who(s.byId[x.win], x.wk)} won ${Math.max(x.h, x.a)} to ${Math.min(x.h, x.a)}`),
    playoff: playoffGameFacts(s, m, W), playoff_week: playoffWeekFacts(s, W) };
}
// Power rankings after week W: each team's record, last result, form, odds movement and what's next
function rankingsFacts(s, W) {
  const rec = recordsThrough(s, W), prev = (saved("rankings", s.year).filter((a) => a.wk === W - 1)[0] || {}).power_rankings || [];
  const byPf = [...s.teams].sort((a, b) => rec[b.id].pf - rec[a.id].pf).map((t) => t.id), post = W > s.regWeeks, runNow = (id) => { const r = s.matchups.filter((m) => m.wk <= W && m.a && done(m) && [m.h, m.a].includes(id)).sort((a, b) => b.wk - a.wk).map((m) => (m.win === id ? "W" : m.win === 0 ? "T" : "L")), n = r.findIndex((x) => x !== r[0]); return r.length ? `${r[0]}${n < 0 ? r.length : n}` : undefined; }, fin = s.done && !s.matchups.some((m) => m.wk > W);
  return {
    edition: !post ? undefined : fin ? `the final power rankings of the season, after ${bowlTitle(s)}` : `Bowl week edition: the semifinals are over and all ${s.teams.length} teams have one game left`,
    playoff_week: post ? playoffWeekFacts(s, fin ? W : W + 1) : undefined,
    season: s.year, week: W, regular_season_weeks: s.regWeeks,
    teams: s.teams.map((t) => {
      const m = s.matchups.find((x) => x.wk === W && (x.h === t.id || x.a === t.id));
      const nx = [...s.matchups, ...(s.future || [])].find((x) => x.wk === W + 1 && (x.h === t.id || x.a === t.id) && x.a);
      const mine = m && (m.h === t.id ? [m.hp, m.ap, m.a] : [m.ap, m.hp, m.h]);
      const starters = [];
      for (const sp of spans(s, W)) for (const p of ((s.lineups[sp] || {})[t.id] || [])) if (p.slot !== "BN" && p.slot !== "IR") starters.push(p);
      const top = starters.sort((a, b) => b.pts - a.pts)[0];
      const odds = (k, N) => (oddsAt(s, N, t.id, k) == null ? null : `${Math.round(oddsAt(s, N, t.id, k))}%`);
      return {
        team: who(t, W), record: `${rec[t.id].w}-${rec[t.id].l}${rec[t.id].t ? "-" + rec[t.id].t : ""}`, streak: post ? undefined : rec[t.id].streak, streak_with_the_postseason: post ? runNow(t.id) : undefined,
        points_for: r1(rec[t.id].pf), points_for_rank: byPf.indexOf(t.id) + 1,
        round: post && m ? (stageOf(s, m) || {}).name : undefined, final_place: fin ? t.final : undefined,
        this_week: mine ? `${m.win === t.id ? "won" : m.win === 0 ? "tied" : "lost"} ${mine[0]} to ${mine[1]} vs ${who(s.byId[mine[2]], W)}` : "bye",
        top_scorer_this_week: top ? `${top.n} (${top.pos}) ${top.pts}` : undefined,
        title_odds: odds("c", W), [post ? "title_odds_before_this_round" : "title_odds_last_week"]: odds("c", W - 1), playoff_odds: post ? undefined : odds("p", W), playoff_odds_last_week: post ? undefined : odds("p", W - 1),
        last_week_rank: (prev.find((x) => x.id === t.id) || {}).rank,
        next: nx ? `${(W >= s.regWeeks && (stageOf(s, nx) || {}).name) ? `${stageOf(s, nx).name}, ` : ""}vs ${who(s.byId[nx.h === t.id ? nx.a : nx.h], W + 1)}` : s.done ? undefined : W >= s.regWeeks ? "playoffs" : "bye",
      };
    }),
    playoff_picture: pictureFacts(s, W),
    season_notes: seasonNotesFacts(s.year, () => true, 8),
    trades_this_week: s.trades.filter((t) => t.wk === W || t.wk === W + 1).map((t) => ({ teams: t.teams.map((id) => who(s.byId[id], W)), received: Object.fromEntries(Object.entries(t.got).map(([id, g]) => [who(s.byId[id], W), g.map((x) => x.split("|")[0])])) })),
  };
}
// The week's awards, picked from the numbers (the writer only writes them up)
function awardFacts(s, W) {
  const ms = s.matchups.filter((m) => m.wk === W && m.a && m.win !== null && m.win !== 0);
  const sides = ms.flatMap((m) => [{ id: m.h, p: m.hp, o: m.ap, m }, { id: m.a, p: m.ap, o: m.hp, m }]);
  const rows = [];
  for (const sp of spans(s, W)) for (const id in s.lineups[sp] || {}) for (const p of s.lineups[sp][id]) rows.push({ ...p, id: +id });
  const st = rows.filter((p) => p.slot !== "BN" && p.slot !== "IR"), bn = rows.filter((p) => p.slot === "BN" && !p.st);
  const fmt = (p) => `${p.n} (${p.pos}, ${p.pro}) for ${who(s.byId[p.id], W)}`;
  const out = {};
  const mow = [...sides].sort((a, b) => b.p - a.p)[0];
  if (mow) out.rayleighs_manager_of_the_week = `${who(s.byId[mow.id], W)}, ${mow.p} points`;
  const pow = [...st].sort((a, b) => b.pts - a.pts)[0];
  if (pow) out.karoos_player_of_the_week = `${fmt(pow)}: ${pow.pts} points`;
  const bust = st.filter((p) => !p.st && p.proj >= 8).sort((a, b) => (a.pts - a.proj) - (b.pts - b.proj))[0];
  if (bust) out.bust_of_the_week = `${fmt(bust)}: ${bust.pts} points on a ${bust.proj} projection`;
  // A bench player who outscored a starter at his position on the same team
  const FLEX = ["RB", "WR", "TE"];
  let shd = null;
  for (const b of bn) for (const p of st.filter((p) => p.id === b.id && (p.pos === b.pos || (p.slot === "RB/WR/TE" || p.slot === "FLEX") && FLEX.includes(b.pos)))) {
    const d = b.pts - p.pts; if (d > 0 && (!shd || d > shd.d)) shd = { b, p, d };
  }
  if (shd) out.shouldve_started_him = `${shd.b.n} scored ${shd.b.pts} on ${who(s.byId[shd.b.id], W)}'s bench while ${shd.p.n} started and scored ${shd.p.pts}`;
  // Picked up in the last three weeks
  const recent = new Set(s.moves.filter((m) => m.wk > W - 3 && m.wk <= W).flatMap((m) => m.add.map((x) => `${m.tm}|${x.split("|")[0]}`)));
  const steal = st.filter((p) => recent.has(`${p.id}|${p.n}`)).sort((a, b) => b.pts - a.pts)[0];
  if (steal) out.waiver_steal = `${fmt(steal)}: ${steal.pts} points, picked up within the last three weeks`;
  const close = [...ms].sort((a, b) => Math.abs(a.hp - a.ap) - Math.abs(b.hp - b.ap))[0], blow = [...ms].sort((a, b) => Math.abs(b.hp - b.ap) - Math.abs(a.hp - a.ap))[0];
  const game = (m) => `${who(s.byId[m.win], W)} beat ${who(s.byId[m.win === m.h ? m.a : m.h], W)} ${Math.max(m.hp, m.ap)} to ${Math.min(m.hp, m.ap)}`;
  if (close && Math.abs(close.hp - close.ap) < 10) out.nail_biter = game(close); // only a genuinely close one
  if (blow && blow !== close) out.blowout = game(blow);
  return out;
}
// The season's streaks, award runs, Bounty Board line beats and records broken or in reach, from the site's own
// seasonNotes (sitecode.js), so stories and the season and player pages say the same thing; pick narrows them
function seasonNotesFacts(y, pick = () => true, n = 10) {
  try { const { run } = require("./sitecode"); const xs = JSON.parse(run(`JSON.stringify(notesFacts(${y}))`)).filter(pick).slice(0, n); return xs.length ? xs : undefined; }
  catch (err) { console.log(`::warning::Season notes unavailable: ${err.message}`); return undefined; }
}
// The playoff picture after week W (stakes for the next game, clinches and eliminations), when it's current
function pictureFacts(s, W) {
  const P = s.odds && s.odds.picture;
  if (!P || P.week !== W) return undefined;
  const nm = (id) => who(s.byId[id], W + 1);
  return Object.fromEntries(s.teams.map((t) => { const x = P.teams[t.id] || {}, st = (P.status || {})[t.id], sd = (P.seed || {})[t.id];
    const said = { "all but eliminated": "all but eliminated (alive on paper, but only through a points-for tiebreak that needs a huge points swing; not officially out)", "all but clinched": "all but clinched (in on every result left unless a points-for tiebreak swings far past anyone's pace; not officially in)" }[st] || st;
    return [nm(t.id), st ? (sd ? `${said}, and ${sd}` : said) : { playoff_odds_with_a_win_next_week: x.ifWin && x.ifWin.p != null ? `${Math.round(x.ifWin.p)}%` : null, with_a_loss: x.ifLose && x.ifLose.p != null ? `${Math.round(x.ifLose.p)}%` : null,
      scenarios: ((P.scenarios || {})[t.id] || []).map((sc) => `${sc.clinches ? "clinches" : "is eliminated"} with ${sc.with.map((w) => w.winner === t.id ? "a win" : w.loser === t.id ? "a loss" : `${nm(w.winner)} beating ${nm(w.loser)}`).join(" and ")}`) }]; }));
}
// ---------- The postseason ----------
// Playoff weeks get the NFL postseason treatment. Each game's round and what's riding on it come from the site's own
// playoffStage (through sitecode.js, so the stories, live posts and game sheets agree), plus both managers' postseason
// résumés, each team's road so far and earlier playoff meetings, for the legacy angles a network leans on in January
const stageCache = {};
function stageOf(s, m) {
  if (!m || ((!m.tier || m.tier === "NONE") && !m.winin)) return null;
  if (!(s.year in stageCache)) try { const { run } = require("./sitecode"); stageCache[s.year] = JSON.parse(run(`JSON.stringify(stagesOf(${s.year}))`)); }
  catch (e) { console.log(`::warning::Playoff stages unavailable: ${e.message}`); stageCache[s.year] = {}; }
  return stageCache[s.year][`${m.wk}-${m.h}-${m.a}`] || null;
}
const bowlTitle = (s) => `Buckaroo Bowl ${["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][s.year - D.firstYear + 1] || s.year - D.firstYear + 1}`;
// A manager's postseason history before a given week: titles, Bowl losses, playoff record and last-place finishes
function postseasonHistory(k, year, wk) {
  let w = 0, l = 0; const titles = [], lost = [], last = [];
  for (const z of D.seasons) {
    for (const m of z.matchups) { if (m.tier !== "WINNERS_BRACKET" || !done(m) || !m.a || m.win === 0 || z.year > year || (z.year === year && m.wk >= wk)) continue;
      const a = mgrAt(z.byId[m.h], m.wk), b = mgrAt(z.byId[m.a], m.wk); if (a !== k && b !== k) continue; (m.win === m.h ? a : b) === k ? w++ : l++; }
    if (!z.done || z.year >= year) continue;
    const at = (place) => z.teams.find((u) => u.final === place && mgrAt(u, 99) === k);
    if (at(1)) titles.push(z.year); if (at(2)) lost.push(z.year); if (at(z.teams.length)) last.push(z.year);
  }
  return { titles: titles.length ? `${titles.length} (${titles.join(", ")})` : "none yet", buckaroo_bowl_losses: lost.length ? lost.join(", ") : undefined,
    playoff_record: `${w}-${l}`, last_place_finishes: last.length ? last.join(", ") : undefined, n_titles: titles.length };
}
// A team's postseason so far this season: byes, wins and losses by round
function roadSoFar(s, id, wk) {
  const out = (s.byes || []).filter((b) => b.h === id && b.wk < wk && b.wk > s.regWeeks).map((b) => ({ wk: b.wk, txt: `week ${b.wk}: a ${b.tier === "WINNERS_BRACKET" ? "first-round " : ""}bye` }));
  for (const m of s.matchups.filter((x) => x.wk > s.regWeeks && x.wk < wk && x.a && done(x) && (x.h === id || x.a === id))) {
    const st = stageOf(s, m), me = m.h === id, o = s.byId[me ? m.a : m.h];
    out.push({ wk: m.wk, txt: `${st ? st.name : `week ${m.wk}`}: ${m.win === id ? "beat" : m.win === 0 ? "tied" : "lost to"} ${who(o, m.wk)} ${me ? m.hp : m.ap}-${me ? m.ap : m.hp}${spans(s, m.wk).length > 1 ? " (two-week totals)" : ""}` }); }
  return out.length ? out.sort((a, b) => a.wk - b.wk).map((x) => x.txt) : undefined;
}
// Earlier postseason meetings between two managers (playoffs and consolation ladder), before a given week
function playoffMeetings(a, b, year, wk) {
  const out = [];
  for (const z of D.seasons.filter((z) => z.year <= year)) for (const x of z.matchups.filter((x) => done(x) && x.a && x.tier && x.tier !== "NONE" && !(z.year === year && x.wk >= wk))) {
    const p = mgrAt(z.byId[x.h], x.wk), q = mgrAt(z.byId[x.a], x.wk), st = stageOf(z, x);
    if ([p, q].includes(a) && [p, q].includes(b) && p !== q) out.push(`${z.year} ${st ? st.name : "postseason"}: ${mgr(mgrAt(z.byId[x.win], x.wk))} won ${Math.max(x.hp, x.ap)}-${Math.min(x.hp, x.ap)}`); }
  return out.length ? out : undefined;
}
// ---------- Playoff storylines ----------
// The angles a network digs up in January: a playoff debut, a first-ever miss, a drought ending, a streak, the defending
// champion's fate, a rubber match, a rematch, a first trip to the Bowl. All by manager, across every finished season.
const ord = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
const yrs = (a) => (a.length > 2 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a.join(" and "));
// Each finished season before `year` that k managed a team through: in the playoffs or not, seed and finish
function playoffPast(k, year) {
  return D.seasons.filter((z) => z.done && z.year < year).map((z) => { const t = z.teams.find((u) => mgrAt(u, z.regWeeks) === k); if (!t) return null;
    return { year: z.year, in: !!(t.seed && t.seed <= z.playoffTeams), seed: t.seed, final: t.final, bowl: t.final <= 2 && !!(t.seed && t.seed <= z.playoffTeams), last: t.final === z.teams.length }; }).filter(Boolean);
}
// One line on a manager's playoff track record, given whether he's in this season
function trackNote(k, year, inNow) {
  const p = playoffPast(k, year), name = mgr(k), ins = p.filter((x) => x.in).map((x) => x.year), outs = p.filter((x) => !x.in).map((x) => x.year);
  let run = 0; for (let i = p.length - 1; i >= 0 && p[i].in === inNow; i--) run++;
  if (!p.length) return inNow ? `${name} makes the playoffs in his first BFL season` : undefined;
  if (inNow) {
    if (!ins.length) return `${name}'s first playoff trip ever, after missing in ${yrs(outs)}`;
    if (!outs.length) return `${name} is ${run + 1} for ${run + 1}: never missed the playoffs`;
    if (run === 0) { const gap = outs.filter((y) => y > ins[ins.length - 1]); return gap.length > 1 ? `${name} is back in the playoffs for the first time since ${ins[ins.length - 1]}, ending a ${gap.length}-season drought` : `${name} is back in the playoffs after missing in ${gap[0]}`; }
    return `${name}'s ${ord(run + 1)} straight playoff trip`;
  }
  if (!outs.length) return `${name} misses the playoffs for the first time ever, after making it ${p.length === 1 ? `in ${p[0].year}` : `every season from ${p[0].year} to ${p[p.length - 1].year}`}`;
  if (!ins.length) return `${name} is still looking for his first playoff trip: 0 for ${p.length + 1}`;
  if (run >= 1) return `${name} misses the playoffs for the ${ord(run + 1)} straight season (last in: ${ins[ins.length - 1]})`;
  return `${name} misses the playoffs after making it in ${p[p.length - 1].year}`;
}
// Every team's storyline once the field is set: its track record, plus seeds, the defending champion and last season's last place
function fieldStorylines(s, pick = () => true) {
  const W = s.regWeeks, out = [];
  for (const t of s.teams.filter(pick).sort((a, b) => (a.seed || 99) - (b.seed || 99))) {
    const k = mgrAt(t, W), inNow = !!(t.seed && t.seed <= s.playoffTeams), p = playoffPast(k, s.year), last = p[p.length - 1], xs = [];
    const tr = trackNote(k, s.year, inNow); if (tr) xs.push(tr);
    if (last && last.year === s.year - 1 && last.final === 1) xs.push(inNow ? `the defending champion is back to defend the title` : `the defending champion won't get to defend it`);
    if (last && last.year === s.year - 1 && last.last && inNow) xs.push(`finished last in ${last.year} and is a playoff team now`);
    if (last && last.year === s.year - 1 && last.bowl && last.final === 2) xs.push(inNow ? `lost the Buckaroo Bowl last season and gets another shot` : `a year after losing the Buckaroo Bowl, out of the playoffs`);
    if (inNow && t.seed === 1) { const n = p.filter((x) => x.seed === 1).length; xs.push(n ? `the No. 1 seed for the ${ord(n + 1)} time` : `${mgr(k)}'s first No. 1 seed`); }
    if (xs.length) out.push(`${who(t, W)}: ${xs.join("; ")}`);
  }
  return out.length ? out : undefined;
}
// One postseason game's storylines: the postseason series (a rubber match, a first meeting, a rematch of last year), this
// season's regular-season series, playoff debuts and first trips to the Bowl
function gameStorylines(s, m, W) {
  const st = stageOf(s, m); if (!st || !m.a) return undefined;
  const A = s.byId[m.h], B = s.byId[m.a], a = mgrAt(A, W), b = mgrAt(B, W), xs = [];
  const meets = [];
  for (const z of D.seasons.filter((z) => z.year <= s.year)) for (const x of z.matchups.filter((x) => done(x) && x.a && x.win && x.tier && x.tier !== "NONE" && !(z.year === s.year && x.wk >= m.wk))) {
    const p = mgrAt(z.byId[x.h], x.wk), q = mgrAt(z.byId[x.a], x.wk); if (![p, q].includes(a) || ![p, q].includes(b) || p === q) continue;
    const y = stageOf(z, x); meets.push({ year: z.year, wk: x.wk, w: mgrAt(z.byId[x.win], x.wk), name: y ? y.name : "a postseason game", bowl: y && y.kind === "bowl" }); }
  const wa = meets.filter((x) => x.w === a).length, wb = meets.length - wa, po = st.kind !== "winin";
  if (po && meets.length && wa === wb) xs.push(`${wa === 1 ? "a postseason rubber match: " : ""}${mgr(a)} and ${mgr(b)} are ${wa}-${wb} against each other in the postseason, and this one breaks the tie`);
  else if (po && meets.length) { const [hi, lo, nh, nl] = wa > wb ? [a, b, wa, wb] : [b, a, wb, wa]; xs.push(nl ? `${mgr(hi)} leads their postseason series ${nh}-${nl}` : `${mgr(lo)} is 0-${nh} against ${mgr(hi)} in the postseason`); }
  else if ((st.kind === "playoff" || st.kind === "bowl") && playoffPast(a, s.year).length && playoffPast(b, s.year).length) xs.push(`their first postseason meeting`);
  const lastMeet = meets.sort((x, y) => x.year - y.year || x.wk - y.wk)[meets.length - 1];
  if (po && lastMeet && lastMeet.year >= s.year - 1) xs.push(`a rematch of ${lastMeet.year === s.year ? "this postseason's" : "last season's"} ${lastMeet.name}, which ${mgr(lastMeet.w)} won`);
  const reg = s.matchups.filter((x) => x.wk <= s.regWeeks && x.wk < m.wk && done(x) && x.a && [x.h, x.a].includes(m.h) && [x.h, x.a].includes(m.a));
  if (reg.length) { const ra = reg.filter((x) => x.win === m.h).length, rb = reg.filter((x) => x.win === m.a).length;
    xs.push(reg.length === 1 ? `met once in the regular season: ${mgr(ra ? a : b)} won ${reg.map((x) => `${Math.max(x.hp, x.ap)}-${Math.min(x.hp, x.ap)}`)[0]} in week ${reg[0].wk}`
      : ra === rb ? `split their ${reg.length} regular-season games${po ? ", so this is the rubber match" : ""}` : !Math.min(ra, rb) ? `${mgr(ra ? a : b)} swept the regular-season series ${reg.length}-0${reg.length === 2 ? ", and now has to beat them a third time" : ""}` : `${mgr(ra > rb ? a : b)} took the regular-season series ${Math.max(ra, rb)}-${Math.min(ra, rb)}`); }
  if (st.kind === "playoff" || st.kind === "bowl") for (const [k, T] of [[a, A], [b, B]]) {
    const h = postseasonHistory(k, s.year, m.wk), [w, l] = h.playoff_record.split("-").map(Number), p = playoffPast(k, s.year);
    if (st.kind === "playoff" && !w && !l && !s.matchups.some((x) => x.tier === "WINNERS_BRACKET" && x.wk < m.wk && x.a && [x.h, x.a].includes(T.id))) xs.push(`${mgr(k)}'s first playoff game ever`);
    if (st.kind === "playoff" && !w && l >= 2) xs.push(`${mgr(k)} is 0-${l} in playoff games and still looking for his first`);
    if (st.kind === "bowl") { const n = p.filter((x) => x.bowl).length; xs.push(n ? `${mgr(k)}'s ${ord(n + 1)} Buckaroo Bowl (${p.filter((x) => x.bowl).map((x) => `${x.year} ${x.final === 1 ? "won" : "lost"}`).join(", ")})` : `${mgr(k)}'s first Buckaroo Bowl`); }
  }
  if (st.kind === "bowl" && meets.some((x) => x.bowl)) xs.push(`a Buckaroo Bowl rematch`);
  if (st.kind === "bowl") { const all = D.seasons.filter((z) => z.done && z.year < s.year).map((z) => z.teams.filter((t) => t.final <= 2).map((t) => mgrAt(t, z.regWeeks)).sort().join("-"));
    if (all.includes([a, b].sort().join("-"))) xs.push(`these two have met in the Buckaroo Bowl before`); }
  if (st.kind === "bum" || st.kind === "ladder") for (const k of [a, b]) { const n = playoffPast(k, s.year).filter((x) => x.last).length;
    if (n) xs.push(`${mgr(k)} has finished last before (${playoffPast(k, s.year).filter((x) => x.last).map((x) => x.year).join(", ")})`); }
  return xs.length ? [...new Set(xs)] : undefined;
}
// What's riding on one postseason game, for the preview, the final word and the recap
function playoffGameFacts(s, m, W) {
  const st = stageOf(s, m); if (!st || !m.a) return undefined;
  const title = st.kind === "bowl" || st.kind === "playoff";
  const side = (id) => { const t = s.byId[id], h = postseasonHistory(mgrAt(t, W), s.year, m.wk), { n_titles, ...hist } = h;
    return { team: who(t, W), seed: t.seed || undefined, road_so_far: roadSoFar(s, id, m.wk), manager_postseason_history: hist,
      a_title_would_be: title ? (n_titles ? `title No. ${n_titles + 1} for ${mgr(mgrAt(t, W))}` : `${mgr(mgrAt(t, W))}'s first title, and with it a place in Laugh Tale, the Hall of Fame`) : undefined }; };
  return { round: st.name, stakes: st.stakes, result: st.after || undefined, home: side(m.h), away: side(m.a),
    earlier_postseason_meetings: playoffMeetings(mgrAt(s.byId[m.h], W), mgrAt(s.byId[m.a], W), s.year, m.wk), storylines: gameStorylines(s, m, W) };
}
// The week as a whole: the round, who's alive and their title odds, who's out, what the champion and last place get
function playoffWeekFacts(s, W) {
  if (W <= s.regWeeks) return undefined;
  const ms = s.matchups.filter((m) => m.wk === W && m.a), sts = ms.map((m) => stageOf(s, m)).filter(Boolean);
  const bowl = sts.some((x) => x.kind === "bowl"), N = s.odds ? s.odds.weeks[s.odds.weeks.length - 1] : null;
  const out = new Set(s.matchups.filter((m) => m.tier === "WINNERS_BRACKET" && m.a && done(m) && m.win !== 0 && m.wk <= W).map((m) => (m.win === m.h ? m.a : m.h)));
  const field = s.teams.filter((t) => t.seed && t.seed <= s.playoffTeams).sort((a, b) => a.seed - b.seed);
  const prev = D.seasons.filter((z) => z.done && z.year < s.year).slice(-1)[0], champ = prev && prev.teams.find((t) => t.final === 1);
  const g = guestFor(s, W), final = ms.find((m) => (stageOf(s, m) || {}).kind === "bowl" && done(m) && m.win);
  return {
    champion: final ? `${who(s.byId[final.win], W)} won ${bowlTitle(s)}` : undefined,
    round: bowl ? `championship week: ${bowlTitle(s)}` : ((sts.find((x) => x.kind === "playoff") || {}).name || "playoff") + "s",
    still_alive: final ? undefined : field.filter((t) => !out.has(t.id)).map((t) => `(${t.seed}) ${who(t, W)}${N != null && oddsAt(s, N, t.id) != null ? `, ${Math.round(oddsAt(s, N, t.id))}% to win it all` : ""}`),
    eliminated: field.filter((t) => out.has(t.id)).map((t) => `(${t.seed}) ${who(t, W)}`),
    defending_champion: champ ? `${who(champ, 99)}, ${prev.year}` : undefined,
    what_the_champion_gets: `the ${bowlTitle(s)} title, ฿300M of bounty (each playoff win pays ฿50M, and both Bowl teams already banked ฿25M for the berth and ฿50M for the trip), the gold trophy with the straw hat, a championship ring for his players, and for a first-time champion a place in Laugh Tale, the Hall of Fame`,
    what_last_place_gets: "the Bum Bowl loser finishes last and the Marines collect a ฿25M fine",
    special_guest: g && g.tier === "legend" ? { name: g.name, handle: g.handle, epithet: g.epithet, style: g.style } : undefined,
  };
}
// How each frozen Ones to Watch pick did: Gear 5 at or over his top line, Seastoned under his bottom line
// (a two-week matchup has a board for each NFL week, each graded on its own week)
function watchResults(s, m, W) {
  const base = `${m.wk}-${m.h}-${m.a}`, sps = spans(s, m.wk), boards = [(s.pregame || {})[base], ...sps.slice(1).map((sp) => (s.pregame || {})[`${base}-${sp}`])].filter(Boolean);
  if (!boards.length) return undefined;
  return boards.flatMap((pre) => pre.watch.map((x) => { const ps = (pre.sp ? [pre.sp] : sps).map((sp) => ((s.lineups[sp] || {})[x.id] || []).find((q) => q.n === x.n)).filter(Boolean);
    const pts = r1(ps.reduce((a, q) => a + (q.pts || 0), 0)), started = ps.some((q) => q.slot !== "BN" && q.slot !== "IR");
    return { player: `${x.n} (${x.pos}, ${x.pro})`, for: who(s.byId[x.id], W), nfl_week: pre.sp, points: pts, top_line: x.boomAt, bottom_line: x.bustAt,
      result: !started ? "benched" : pts >= x.boomAt ? "Gear 5" : pts < x.bustAt ? "Seastoned" : "in between",
      replaced_on_the_board: x.was ? `${x.was}, scratched before his game (${((pre.scratched || []).find((y) => y.by === x.n) || {}).why || "out"})` : undefined }; }));
}
// Stars a team is playing without: a top-three scorer or regular starter who's out, suspended or on IR right now (the
// season in progress only; rosters are current), with how long he's been gone, when he's due back and ESPN's line on it,
// so fans can miss him now and then
function missingStars(s, W) {
  if (s.done || !s.rosters) return [];
  const out = [];
  for (const [id, ps] of Object.entries(s.rosters)) {
    const st = (n) => { let pts = 0, starts = 0, wks = 0, last = 0; for (const w in s.lineups) { const e = ((s.lineups[w] || {})[id] || []).find((q) => q.n === n); if (!e || +w > W) continue; wks++; if (e.slot !== "BN" && e.slot !== "IR") { starts++; pts += e.pts; if (e.pts) last = Math.max(last, +w); } } return { pts: r1(pts), starts, wks, last }; };
    const ranked = ps.map((p) => ({ p, ...st(p.n) })).sort((a, b) => b.pts - a.pts);
    ranked.forEach((r, i) => { const { p } = r; if (!["OUT", "INJURY_RESERVE", "SUSPENSION"].includes(p.inj) || !(i < 3 || (r.wks && r.starts / r.wks >= 0.5))) return;
      const gone = r.last ? W - r.last : null;
      const rank = i === 0 ? "the team's top scorer" : `its ${["", "", "second", "third"][i + 1] || `No. ${i + 1}`} scorer`;
      const status = p.injSeason ? "out for the season" : p.inj === "INJURY_RESERVE" ? "on IR" : p.inj === "SUSPENSION" ? "suspended" : "out";
      out.push(`${p.n} (${p.pos}) for ${who(s.byId[id], W)}: ${rank} (${r.pts} points in ${r.starts} starts), ${status}${gone ? `, last played week ${r.last}` : ""}`
        + `${p.injBack && !p.injSeason ? `, expected back around ${p.injBack}` : ""}${p.injNote ? `; ESPN: ${p.injNote}` : ""}`); });
  }
  return out;
}
// A team's season arc in playoff odds: its high and low points (with the record at each) and where it ended, for the
// end-of-season stories to use when that's the team's story (a 3-0 start at 88% that fell apart, a climb from nowhere)
function seasonArc(s, id, upTo) {
  const O = s.odds, p = O && O.t && (O.t[id] || {}).p; if (!p) return undefined;
  const ks = O.weeks.map((wk, k) => [wk, k]).filter(([wk]) => wk >= 1 && wk <= upTo); if (ks.length < 3) return undefined;
  const hi = ks.reduce((a, b) => (p[b[1]] > p[a[1]] ? b : a)), lo = ks.reduce((a, b) => (p[b[1]] < p[a[1]] ? b : a)), end = ks[ks.length - 1];
  const at = ([wk, k]) => { const r = recordsThrough(s, wk)[id]; return `${Math.round(p[k])}% at ${r.w}-${r.l} after week ${wk}`; };
  const pts = [[hi, "high"], [lo, "low"]].filter(([x], i, arr) => i === 0 || x !== arr[0][0]).sort((x, y) => x[0][0] - y[0][0]);
  return `playoff odds ${pts.map(([x, l]) => `${l} ${at(x)}`).join(", ")}${end !== hi && end !== lo ? `, ended ${at(end)}` : ""}`;
}
// The awards' namesakes pop up on the feed now and then, the way real legends weigh in on the award named for them, and the
// Straw Hats turn up as legends of the timeline (live.js) with an ad read or some analysis on their beat
const NAMESAKES = Object.fromEntries(Object.entries(CAST.NAMESAKES).map(([k, n]) => [k, pick(n, "name", "handle", "style")]));
const STRAWHATS = CAST.STRAWHATS.map((p) => pick(p, "name", "handle", "style", "sponsor", "beat", "award"));
const NAMESAKE_AWARD = CAST.NAMESAKE_AWARD;
// Each award's race so far, from the site's own award code (players by name and team, managers by first name)
function awardRaces(y) {
  try { const { run } = require("./sitecode");
    return JSON.parse(run(`JSON.stringify((() => { const s = S[${y}], a = seasonAwards(s), m = seasonMgrAwards(s), out = {};
      for (const k in a) if (a[k]) out[k] = (a[k].top5 || [{ p: a[k].p, t: a[k].t, stat: a[k].stat }]).slice(0, 3).map((x) => x.p.n + (x.t ? " (" + x.t.name + ")" : "") + ": " + x.stat);
      for (const k in m) if (m[k]) out[k] = (m[k].top5 || [{ k: m[k].ks[0], stat: m[k].stat }]).slice(0, 3).map((x) => mgrName(x.k) + ": " + x.stat);
      return out; })())`)); } catch (e) { return {}; }
}
// About one week in three, one namesake weighs in on his award's race in the recap's posts (which one, by week)
const hashOf = (k) => { let x = 2166136261; for (const c of k) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x; };
function namesakeCameo(s, W) {
  if (hashOf(`cameo-${s.year}-${W}`) % 3 !== 0) return undefined;
  const races = awardRaces(s.year), keys = Object.keys(NAMESAKES).filter((k) => k !== "shanks" && (races[k] || []).length); // Shanks stays a special guest
  if (!keys.length) return undefined;
  const k = keys[hashOf(`pick-${s.year}-${W}`) % keys.length], c = NAMESAKES[k];
  return { character: c.name, handle: c.handle, style: c.style, award: NAMESAKE_AWARD[k], race_so_far: races[k] };
}
// A game that came down to a Showdown (build.js): one NFL game left with players on both sides, everything else final
function showdownFact(s, m) {
  const sd = (s.showdowns || {})[`${m.wk}-${m.h}-${m.a}`];
  if (!sd) return undefined;
  const sp = Math.max(...spans(s, m.wk)), pts = (id, p) => ((s.lineups[sp] || {})[id] || []).find((x) => x.n === p.n)?.pts ?? p.pts;
  const side = (id, ps) => ps.map((p) => `${p.n} (${p.pos}, ${p.pro}) scored ${pts(id, p)}`).join(" and ");
  return `It came down to one NFL game, ${sd.game}, with everything else final and ${who(s.byId[m.h], m.wk)} at ${sd.hp} to ${sd.ap}${sd.p != null ? `, Luffy at ${Math.round(sd.p * 100)}% for ${who(s.byId[m.h], m.wk)}` : ""}: ${side(m.h, sd.h)} for ${who(s.byId[m.h], m.wk)}, ${side(m.a, sd.a)} for ${who(s.byId[m.a], m.wk)}`;
}
function recapFacts(s, W) {
  const rec = recordsThrough(s, W), recBefore = recordsThrough(s, W - 1);
  const games = s.matchups.filter((m) => m.wk === W).map((m) => {
    const p = pregameWin(s, m), th = s.byId[m.h], ta = s.byId[m.a];
    return {
      home: who(th, W), away: who(ta, W), home_score: m.hp, away_score: m.ap,
      score_by_nfl_week: spans(s, W).length > 1 ? Object.fromEntries(spans(s, W).map((sp) => [`week_${sp}`, [m.h, m.a].map((id) => Math.round(((s.lineups[sp] || {})[id] || []).filter(isStarter).reduce((x, q) => x + (q.pts || 0), 0) * 100) / 100).join(" to ")])) : undefined,
      winner: m.win === m.h ? who(th, W) : m.win === m.a ? who(ta, W) : "tie",
      home_pregame_win_chance: p == null ? null : `${Math.round(p * 100)}%`,
      bracket: m.tier && m.tier !== "NONE" ? m.tier.toLowerCase().replace(/_/g, " ") : "regular season",
      ones_to_watch: watchResults(s, m, W),
      showdown: showdownFact(s, m),
      playoff: playoffGameFacts(s, m, W),
    };
  });
  const starts = [], bench = [];
  for (const sp of spans(s, W)) for (const id in s.lineups[sp] || {}) for (const p of s.lineups[sp][id]) {
    const row = { player: `${p.n} (${p.pos}, ${p.pro})`, team: who(s.byId[id], W), points: p.pts, projected: p.proj, status: STATUS[p.st] };
    if (p.slot === "BN") bench.push(row); else if (p.slot !== "IR") starts.push(row);
  }
  const standings = [...s.teams].sort((a, b) => rec[b.id].w - rec[a.id].w || rec[b.id].pf - rec[a.id].pf).map((t, i) => ({
    rank: i + 1, team: who(t, W), record: `${rec[t.id].w}-${rec[t.id].l}${rec[t.id].t ? "-" + rec[t.id].t : ""}`, points_for: r1(rec[t.id].pf), streak: rec[t.id].streak,
    title_odds_now: oddsAt(s, W, t.id) == null ? null : `${Math.round(oddsAt(s, W, t.id))}%`,
    title_odds_last_week: oddsAt(s, W - 1, t.id) == null ? null : `${Math.round(oddsAt(s, W - 1, t.id))}%`,
    playoff_odds_now: oddsAt(s, W, t.id, "p") == null ? null : `${Math.round(oddsAt(s, W, t.id, "p"))}%`,
  }));
  const moves = s.moves.filter((m) => m.wk === W).map((m) => { const k = mgrAt(s.byId[m.tm], W), back = m.add.filter((x) => !/\|(K|D\/ST)$/.test(x)).map((x) => [x.split("|")[0], reunion(x.split("|")[0], k, s.year, W + 1)]).filter(([, r]) => r);
    return { team: who(s.byId[m.tm], W), added: m.add.map((x) => x.split("|")[0]), dropped: m.drop.map((x) => x.split("|")[0]), reunions: back.length ? back.map(([n, r]) => `${n}: ${r}`) : undefined }; });
  const trades = s.trades.filter((t) => t.wk === W || t.wk === W + 1).map((t) => ({ teams: t.teams.map((id) => who(s.byId[id], W)), received: Object.fromEntries(Object.entries(t.got).map(([id, g]) => [who(s.byId[id], W), g.map((x) => x.split("|")[0])])) }));
  const next = [...s.matchups, ...(s.future || [])].filter((m) => m.wk === W + 1 && m.a).map((m) => `${who(s.byId[m.h], W + 1)} vs ${who(s.byId[m.a], W + 1)}`);
  // From the player sim: who swings next week's games most (a boom/bust is a top/bottom-20% game for him)
  const watch = s.matchups.filter((m) => m.wk === W + 1 && m.watch).map((m) => ({ game: `${who(s.byId[m.h], W + 1)} vs ${who(s.byId[m.a], W + 1)}`,
    ones_to_watch: m.watch.map((x) => ({ player: `${x.n} (${x.pos}, ${x.pro})`, for: who(s.byId[x.id], W + 1), [`team_win_chance_if_he_scores_${x.boomAt}_or_more`]: `${x.boom}%`, [`if_he_scores_under_${x.bustAt}`]: `${x.bust}%` })),
    stacks: (m.stacks || []).map((k) => `${k.qb} and ${k.rec} for ${who(s.byId[k.id], W + 1)}`) }));
  return {
    season: s.year, buckaroo_bowl_number: s.year - D.firstYear + 1, week: W, regular_season_weeks: s.regWeeks, playoff_teams: s.playoffTeams,
    games, top_performances: starts.sort((a, b) => b.points - a.points).slice(0, 6),
    awards: awardFacts(s, W), playoff_picture: pictureFacts(s, W), playoff_week: playoffWeekFacts(s, W),
    // The last regular-season week sets the field: who's making a debut, missing for the first time, ending a drought
    playoff_storylines: W === s.regWeeks && s.matchups.every((m) => m.wk > W || done(m)) ? fieldStorylines(s) : undefined,
    // The Four Emperors (top four Laboon ratings) and each manager's Haki this season, from the site's own code
    grand_line: (() => { try { const { run } = require("./sitecode"); return JSON.parse(run(`JSON.stringify({ four_emperors: emperors().map((e) => D.managers[e.k].first + " (Laboon " + e.r + ")"),
      haki: Object.fromEntries(Object.keys(hakiAll()[${s.year}] || {}).map((k) => { const h = hakiOf(k, ${s.year}); return [D.managers[k].first, "Observation " + h.obs + ", Armament " + h.arm + ", Conqueror's " + h.con]; })) })`)); } catch { return undefined; } })(),
    season_notes: seasonNotesFacts(s.year, (x) => x.new_this_week || x.still_in_play, 10),
    // How Luffy's pregame win chances did this week and this season, beside ESPN's (the Odds page's Report Card)
    luffy_report_card: (() => { try { return JSON.parse(require("./sitecode").run(`JSON.stringify(luffyFacts(${s.year}, ${W}))`)) || undefined; } catch { return undefined; } })(),
    missing_stars: (() => { const x = missingStars(s, W + 1); return x.length ? x : undefined; })(),
    // Teams that renamed themselves this week (live.js saves them as it sees them)
    name_changes: (() => { try { const x = JSON.parse(fs.readFileSync(path.join(__dirname, "history", `names_${s.year}.json`), "utf8")).filter((c) => c.wk === W);
      return x.length ? x.map((c) => `${mgr(mgrAt(s.byId[c.id], W))} renamed his team from "${c.from}" to "${c.to}"`) : undefined; } catch { return undefined; } })(),
    namesake_cameo: namesakeCameo(s, W),
    // From week 8 until the regular season's last week: the bracket as the seeds stand (ESPN's current seeds), so the league's
    // account can post "if the playoffs started today" from real standings, never made-up matchups
    if_the_playoffs_started_today: (() => { if (W < 8 || W >= s.regWeeks) return undefined; const n = s.playoffTeams || 4;
      const seeded = s.teams.filter((t) => t.seed).sort((a, b) => a.seed - b.seed); if (seeded.length < n) return undefined;
      const field = seeded.slice(0, n), lab = (t) => `(${t.seed}) ${who(t, W)}`, out = [];
      if (n === 4) out.push(`${lab(field[0])} vs ${lab(field[3])}`, `${lab(field[1])} vs ${lab(field[2])}`);
      else if (n === 3) out.push(`${lab(field[0])} gets a first-round bye`, `${lab(field[1])} vs ${lab(field[2])}`);
      else out.push(...field.map(lab));
      return { matchups: out, first_out: seeded[n] ? lab(seeded[n]) : undefined }; })(),
    biggest_busts: starts.filter((x) => x.projected != null).sort((a, b) => (a.points - a.projected) - (b.points - b.projected)).slice(0, 3),
    bench_blunders: bench.sort((a, b) => b.points - a.points).slice(0, 3),
    starters_who_did_not_play: starts.filter((x) => x.status),
    standings_after_week: standings, roster_moves_this_week: moves, trades, next_week_matchups: next, next_week_ones_to_watch: watch, trade_watch: tradeWatchFacts(s, W),
    waiver_king_race: (() => { try { const { run } = require("./sitecode");
      const a = JSON.parse(run(`JSON.stringify(((seasonMgrAwards(S[${s.year}]) || {}).wapol || {}).top5 || [])`));
      return a.length ? a.slice(0, 3).map((x) => `${(D.managers[x.k] || {}).name || x.k}: ${x.stat}`) : undefined; } catch { return undefined; } })(),
    records_before_this_week: Object.fromEntries(s.teams.map((t) => [who(t, W), `${recBefore[t.id].w}-${recBefore[t.id].l}`])),
  };
}
// How each earlier trade is aging: what the players did this week and since the deal
const tradeId = (s, tr) => `trade-${s.year}-${tr.wk}-${[...tr.teams].sort((a, b) => a - b).join("-")}`;
function tradeWatchFacts(s, W) {
  const now = spans(s, W);
  return s.trades.filter((tr) => tr.wk <= W).map((tr) => ({
    id: tradeId(s, tr), happened_before_week: tr.wk, weeks_since: W - tr.wk + 1,
    sides: tr.teams.map((id) => ({
      team: who(s.byId[id], W),
      received: (tr.got[id] || []).map((x) => {
        const n = x.split("|")[0], o = { player: n, points_this_week: 0, started_this_week: false, points_since_trade: 0, points_in_this_teams_lineup_since_trade: 0 };
        for (const wk in s.lineups) if (+wk >= tr.wk && +wk <= Math.max(...now)) for (const tid in s.lineups[wk]) for (const p of s.lineups[wk][tid]) {
          if (p.n !== n) continue;
          const started = p.slot !== "BN" && p.slot !== "IR";
          o.points_since_trade += p.pts;
          if (started && +tid === id) o.points_in_this_teams_lineup_since_trade += p.pts;
          if (now.includes(+wk)) { o.points_this_week += p.pts; o.started_this_week = started; o.rostered_by = who(s.byId[tid], W); if (p.st) o.status_this_week = STATUS[p.st]; }
        }
        for (const k of ["points_this_week", "points_since_trade", "points_in_this_teams_lineup_since_trade"]) o[k] = r1(o[k]);
        if (!o.rostered_by) o.rostered_by = "not on a roster this week";
        return o;
      }),
    })),
  }));
}
// Title odds before a trade (frozen when the week before it ended) and after (with the new rosters)
function tradeOdds(s, tr, id) {
  const pct = (v) => (v == null ? null : `${Math.round(v)}%`);
  const frozen = ((s.oddsAtWeekEnd || {})[tr.wk - 1] || {})[id];
  const latest = s.odds ? s.odds.weeks[s.odds.weeks.length - 1] : null;
  // Finished-week odds already include a trade made before the next week; mid-week, the newest odds are "after"
  const after = oddsAt(s, tr.wk, id) ?? (latest === tr.wk - 1 ? oddsAt(s, latest, id) : null);
  return { title_odds_before: frozen ? pct(frozen.c) : null, title_odds_after: pct(after), playoff_odds_before: frozen ? pct(frozen.p) : null, playoff_odds_after: pct(oddsAt(s, tr.wk, id, "p") ?? (latest === tr.wk - 1 ? oddsAt(s, latest, id, "p") : null)) };
}
// Every stint a player has had with a manager, from every week's rosters since the league began (any slot), so stories
// can tell a reunion (back with a manager who had him before, after time elsewhere) or a revenge game (facing one who let him go)
let PH = null;
const stints = (n) => {
  if (!PH) { PH = {}; for (const z of D.seasons) for (const wk in z.lineups) for (const id in z.lineups[wk]) { const k = mgrAt(z.byId[id], +wk);
    for (const p of z.lineups[wk][id]) ((PH[p.n] = PH[p.n] || []).push({ k, y: z.year, wk: +wk })); } }
  return PH[n] || [];
};
const mgrFirst = (k) => (D.managers[k] || {}).first || k;
const span = (list) => { const ys = [...new Set(list.map((x) => x.y))].sort(); return `${ys.join(" and ")} (${list.length} week${list.length === 1 ? "" : "s"})`; };
// "back with Sonny, who had him in 2024 (6 weeks)": only when he spent time with someone else in between
function reunion(n, k, y, wk) {
  const before = stints(n).filter((x) => x.y * 100 + x.wk < y * 100 + wk).sort((a, b) => a.y * 100 + a.wk - (b.y * 100 + b.wk));
  const mine = before.filter((x) => x.k === k); if (!mine.length) return undefined;
  const last = mine[mine.length - 1], since = before.filter((x) => x.y * 100 + x.wk > last.y * 100 + last.wk);
  if (!since.length || since.every((x) => x.k === k)) return undefined;
  return `back with ${mgrFirst(k)}, who had him in ${span(mine)}; since then he played for ${[...new Set(since.map((x) => mgrFirst(x.k)))].join(", ")}`;
}
// Managers he played for before, newest first, leaving out the current one
const formerManagers = (n, k, y, wk) => { const by = {}; for (const x of stints(n)) if (x.k !== k && x.y * 100 + x.wk < y * 100 + wk) (by[x.k] = by[x.k] || []).push(x);
  return Object.entries(by).sort((a, b) => b[1][b[1].length - 1].y - a[1][a[1].length - 1].y).map(([m, l]) => `${mgrFirst(m)}: ${span(l)}`); };
function howGot(s, n, tid, beforeWk) {
  const nm = (x) => x.split("|")[0], c = [];
  const add = [...(s.moves || [])].reverse().find((m) => m.tm === tid && m.wk < beforeWk && m.add.some((x) => nm(x) === n));
  if (add) c.push({ wk: add.wk, txt: `${add.kind === "Waiver" ? "a waiver claim" : "a free-agent pickup"} in week ${add.wk}` });
  const t = [...s.trades].reverse().find((x) => x.wk < beforeWk && (x.got[tid] || []).some((y) => nm(y) === n));
  if (t) c.push({ wk: t.wk - 0.5, txt: `a trade before week ${t.wk} with ${who(s.byId[t.teams.find((id) => id !== tid)], t.wk)}` });
  const d = (s.draft || []).find((x) => x.tm === tid && x.n === n);
  if (d) c.push({ wk: 0, txt: `drafted in round ${d.rd}` });
  return (c.sort((a, b) => b.wk - a.wk)[0] || {}).txt;
}
function tradeFacts(s, tr) {
  const pointsFor = (n) => { let pts = 0, gp = 0; const on = new Set();
    for (const wk in s.lineups) for (const id in s.lineups[wk]) for (const p of s.lineups[wk][id]) if (p.n === n && +wk < tr.wk) { pts += p.pts; gp++; on.add(+wk); }
    const out = { points_on_a_roster_before_trade: r1(pts), weeks_on_a_roster: gp };
    // Every week he played, on a roster or not (fetch.js), so a pickup who produced as a free agent gets his due
    const wk = (s.tradedPts || {})[n];
    if (wk) { const before = Object.entries(wk).filter(([w]) => +w < tr.wk), fa = before.filter(([w]) => !on.has(+w));
      out.season_points_before_trade = r1(before.reduce((t, [, v]) => t + v, 0));
      if (fa.length) { out.points_as_free_agent_before_trade = r1(fa.reduce((t, [, v]) => t + v, 0)); out.weeks_as_free_agent = fa.length; }
      const last3 = before.sort((a, b) => b[0] - a[0]).slice(0, 3);
      if (last3.length) out.last_three_weeks = last3.map(([w, v]) => `week ${w}: ${v}`); }
    return out; };
  return {
    season: s.year, happened_before_week: tr.wk,
    sides: tr.teams.map((id) => ({
      team: who(s.byId[id], tr.wk),
      received: (tr.got[id] || []).map((x) => { const [n, pos] = x.split("|"), from = tr.teams.find((o) => o !== id);
        const k = mgrAt(s.byId[id], tr.wk), past = formerManagers(n, k, s.year, tr.wk);
        return { player: n, position: pos, ...pointsFor(n), how_the_other_side_got_him: howGot(s, n, from, tr.wk), reunion: reunion(n, k, s.year, tr.wk), former_managers: past.length ? past : undefined }; }),
      ...tradeOdds(s, tr, id),
    })),
  };
}
// A trade both sides agreed to that got vetoed: the same player facts as a real trade, but no before/after odds
// (nothing changed hands), just where each team stands now
const vetoId = (s, v) => `veto-${s.year}-${v.wk}-${v.teams.join("-")}`;
function vetoFacts(s, v) {
  const f = tradeFacts(s, { ...v, wk: v.wk + 1 }), rec = recordsThrough(s, s.curWeek - 1), N = s.odds ? s.odds.weeks[s.odds.weeks.length - 1] : null;
  for (const side of f.sides) { for (const k of Object.keys(side)) if (/_odds_/.test(k)) delete side[k];
    const id = v.teams.find((t) => who(s.byId[t], v.wk + 1) === side.team), r = rec[id] || { w: 0, l: 0 };
    side.record = `${r.w}-${r.l}`; if (N != null) { side.title_odds_now = `${Math.round(oddsAt(s, N, id) ?? 0)}%`; side.playoff_odds_now = `${Math.round(oddsAt(s, N, id, "p") ?? 0)}%`; } }
  return { ...f, status: "agreed by both teams, then vetoed; it did not go through and both rosters stay as they were (the player facts describe the deal as agreed: a reunion means he would have been back with that manager)", vetoed_at: etLabel(new Date(v.at)), happened_before_week: undefined, week: s.curWeek,
    voted_to_veto: v.voters ? v.voters.map((t) => who(s.byId[t], v.wk)) : undefined,
    did_not_vote_to_veto: v.voters ? s.teams.filter((t) => !v.voters.includes(t.id) && !v.teams.includes(t.id)).map((t) => who(t, v.wk)) : undefined,
    earlier_vetoes_this_season: (s.vetoed || []).filter((x) => x.at < v.at).length };
}
// Report cards: grades for every team when the regular season ends (stage "reg") and again when the playoffs and the
// consolation ladder are done (stage "final"), from the season's numbers
function gradesFacts(s, stage) {
  const rec = recordsThrough(s, s.regWeeks), reg = s.matchups.filter((m) => m.wk <= s.regWeeks && done(m) && m.a);
  const n = s.teams.length, place = [...s.teams].sort((a, b) => rec[b.id].w - rec[a.id].w || rec[b.id].pf - rec[a.id].pf).map((t) => t.id);
  const pfRank = [...s.teams].sort((a, b) => rec[b.id].pf - rec[a.id].pf).map((t) => t.id);
  // All-play: how often a team's score would have beaten each other team's that week, so luck is wins minus expected wins
  const wks = [...new Set(reg.map((m) => m.wk))], allPlay = {};
  for (const w of wks) { const sc = reg.filter((m) => m.wk === w).flatMap((m) => [[m.h, m.hp], [m.a, m.ap]]);
    for (const [id, p] of sc) allPlay[id] = (allPlay[id] || 0) + sc.filter(([o, q]) => o !== id && q < p).length / (sc.length - 1); }
  const N = s.odds ? s.odds.weeks.filter((w) => w <= s.regWeeks).slice(-1)[0] : null;
  const team = (t) => { const id = t.id, r = rec[id], weeks = reg.filter((m) => m.h === id || m.a === id).map((m) => ({ wk: m.wk, p: m.h === id ? m.hp : m.ap }));
    const hi = [...weeks].sort((a, b) => b.p - a.p)[0], lo = [...weeks].sort((a, b) => a.p - b.p)[0], exp = allPlay[id] || 0;
    const out = { team: who(t, s.regWeeks), regular_season_record: `${r.w}-${r.l}${r.t ? `-${r.t}` : ""}`, standing: place.indexOf(id) + 1, points_for: r1(r.pf), points_for_rank: pfRank.indexOf(id) + 1,
      expected_wins_from_scoring: r1(exp), luck: r1(r.w - exp), best_week: hi && `${hi.p} in week ${hi.wk}`, worst_week: lo && `${lo.p} in week ${lo.wk}`, last_five: r.seq.slice(-5).join(""),
      title_odds_on_draft_day: s.odds ? `${Math.round(oddsAt(s, 0, id) ?? 0)}%` : undefined, playoff_odds_on_draft_day: s.odds ? `${Math.round(oddsAt(s, 0, id, "p") ?? 0)}%` : undefined,
      title_odds_after_regular_season: N != null ? `${Math.round(oddsAt(s, N, id) ?? 0)}%` : undefined,
      season_arc: seasonArc(s, id, s.regWeeks),
      trades_made: s.trades.filter((x) => x.teams.includes(id)).length, waiver_and_free_agent_adds: s.moves.filter((m) => m.tm === id).reduce((k, m) => k + m.add.length, 0) };
    if (stage === "final") {
      const games = s.matchups.filter((m) => m.wk > s.regWeeks && done(m) && (m.h === id || m.a === id)).sort((a, b) => a.wk - b.wk);
      out.final_place = t.final || undefined; out.playoff_seed = t.seed || undefined;
      out.postseason = games.map((m) => { const me = m.h === id, o = s.byId[me ? m.a : m.h];
        return `${m.tier === "WINNERS_BRACKET" ? "playoffs" : "consolation ladder"}: ${m.win === id ? "beat" : m.win === 0 ? "tied" : "lost to"} ${who(o, m.wk)} ${me ? m.hp : m.ap}-${me ? m.ap : m.hp}${spans(s, m.wk).length > 1 ? " (two-week total)" : ""}`; });
      if (!games.length) out.postseason = ["bye or no postseason games"];
    }
    return out; };
  const champ = s.teams.find((t) => t.final === 1), last = s.teams.find((t) => t.final === n);
  return { season: s.year, stage: stage === "reg" ? "end of the regular season" : "end of the season, playoffs and consolation ladder included", teams: n, playoff_teams: s.playoffTeams,
    champion: stage === "final" && champ ? who(champ, s.regWeeks) : undefined, last_place: stage === "final" && last ? who(last, s.regWeeks) : undefined,
    regular_season_grades: stage === "final" ? ([...saved("regseason", s.year), ...saved("grades", s.year)].find((a) => a.type === "regseason" || a.stage === "reg") || {}).grades?.map((g) => `${g.team}: ${g.grade}`) : undefined,
    report_card: s.teams.map(team).sort((a, b) => (a.final_place || a.standing) - (b.final_place || b.standing)) };
}
// The postseason report card: a deep look at every team's season, a week after the Buckaroo Bowl. Built on the
// regular-season report card's numbers plus how each manager drafted, worked the wire, traded and set lineups.
const FLEXPOS = ["RB", "WR", "TE"];
// The best lineup a team could have started from its roster that week (same slots it used), and its points
function optimal(entries) {
  const st = entries.filter((e) => e.slot !== "BN" && e.slot !== "IR"), pool = entries.filter((e) => e.slot !== "IR").map((e) => ({ ...e })), used = new Set();
  const take = (ok) => { const c = pool.filter((e) => !used.has(e) && ok(e)).sort((a, b) => b.pts - a.pts)[0]; if (c) used.add(c); return c ? c.pts : 0; };
  let pts = 0;
  for (const sl of st.filter((e) => e.slot !== "FLEX")) pts += take((e) => e.pos === sl.slot);
  for (const sl of st.filter((e) => e.slot === "FLEX")) pts += take((e) => FLEXPOS.includes(e.pos));
  return pts;
}
function cardFacts(s) {
  const base = gradesFacts(s, "final"), last = Math.max(...s.matchups.map((m) => m.wk)), n = s.teams.length;
  const games = s.matchups.filter((m) => m.a && done(m));
  const draftedBy = {}; for (const d of s.draft || []) draftedBy[d.n] = d.tm;
  // Awards from the site's own code, so the card matches the Awards page
  let aw = { ply: [], mgr: [] };
  try { const { run } = require("./sitecode"); aw = JSON.parse(run(`JSON.stringify((() => { const s = S[${s.year}], a = seasonAwards(s), m = seasonMgrAwards(s);
    return { ply: AWARDS.filter(([k]) => a[k] && a[k].t).map(([k, e, nm, cat]) => ({ id: a[k].t.id, txt: nm + " (" + cat + "): " + a[k].p.n + ", " + a[k].stat })),
      mgr: MGR_AWARDS.filter(([k]) => m[k]).map(([k, e, nm, cat]) => ({ ks: m[k].ks, txt: nm + " (" + cat + "): " + m[k].stat })) }; })())`)); } catch {}
  const per = {};
  for (const t of s.teams) per[t.id] = { start: {}, posPts: {}, bench: 0, actual: 0, best: 0, weeks: 0, draft: 0, pickup: 0, traded_in: 0, traded_away: 0, blunders: [], adds: 0, drops: 0, starters: {} };
  for (const m of games) for (const [id, o] of [[m.h, m.a], [m.a, m.h]]) {
    const P = per[id], myPts = id === m.h ? m.hp : m.ap, oppPts = id === m.h ? m.ap : m.hp;
    let act = 0, best = 0;
    for (const sp of spans(s, m.wk)) { const L = (s.lineups[sp] || {})[id] || []; best += optimal(L);
      for (const e of L) { if (e.slot === "IR") continue;
        if (e.slot === "BN") { P.bench += e.pts; continue; }
        act += e.pts; P.posPts[e.pos] = (P.posPts[e.pos] || 0) + e.pts; P.starters[e.n] = P.starters[e.n] || { n: e.n, pos: e.pos, pts: 0, starts: 0 }; P.starters[e.n].pts += e.pts; P.starters[e.n].starts++;
        const tr = s.trades.find((x) => x.wk <= sp && (x.got[id] || []).some((g) => g.split("|")[0] === e.n));
        if (draftedBy[e.n] === id) P.draft += e.pts; else if (tr) P.traded_in += e.pts; else P.pickup += e.pts; } }
    P.actual += act; P.best += best; P.weeks++;
    if (myPts < oppPts && best - act > oppPts - myPts) P.blunders.push(`week ${m.wk}: lost by ${r1(oppPts - myPts)}, best possible lineup was ${r1(best - act)} better`);
  }
  // What players a team traded away went on to score as starters for the team that got them
  for (const tr of s.trades) for (const id of tr.teams) { const other = tr.teams.find((x) => x !== id);
    for (const g of tr.got[other] || []) { const nm = g.split("|")[0];
      for (const sp in s.lineups) if (+sp >= tr.wk) for (const e of (s.lineups[sp][other] || [])) if (e.n === nm && e.slot !== "BN" && e.slot !== "IR") per[id].traded_away += e.pts; } }
  for (const mv of s.moves) if (per[mv.tm]) { per[mv.tm].adds += mv.add.length; per[mv.tm].drops += mv.drop.length; }
  const avgAdds = s.moves.reduce((k, m) => k + m.add.length, 0) / n, avgTrades = s.trades.length * 2 / n;
  // Each position group's points per week as starters, ranked across the league (1 = best)
  const POS = ["QB", "RB", "WR", "TE", "K", "D/ST"], pos = {};
  for (const p of POS) { const order = s.teams.map((t) => [t.id, (per[t.id].posPts[p] || 0) / Math.max(1, per[t.id].weeks)]).sort((a, b) => b[1] - a[1]);
    order.forEach(([id, v], i) => ((pos[id] = pos[id] || {})[p] = `${r1(v)} a week, ${i + 1} of ${n}`)); }
  const cards = base.report_card.map((rc) => { const t = s.teams.find((x) => rc.team === who(x, s.regWeeks)), P = per[t.id], k = mgrAt(t, last);
    const picks = (s.draft || []).filter((d) => d.tm === t.id).sort((a, b) => a.pk - b.pk), stPts = (nm) => (P.starters[nm] || { pts: 0 }).pts;
    return { ...rc,
      position_groups: pos[t.id],
      top_starters: Object.values(P.starters).sort((a, b) => b.pts - a.pts).slice(0, 4).map((x) => `${x.n} (${x.pos}) ${r1(x.pts)} in ${x.starts} starts`),
      draft: { points_as_starters_from_own_picks: r1(P.draft),
        first_three_picks: picks.slice(0, 3).map((d) => `${d.n} (${d.pos}, pick ${d.pk}): ${r1(stPts(d.n))} as his starter`),
        best_value_pick: (() => { const v = picks.filter((d) => d.rd > 3).sort((a, b) => stPts(b.n) - stPts(a.n))[0]; return v && `${v.n} (round ${v.rd}): ${r1(stPts(v.n))}`; })() },
      waivers: { adds: P.adds, league_average_adds: r1(avgAdds), drops: P.drops, points_as_starters_from_pickups: r1(P.pickup) },
      trades: { trades_made: rc.trades_made, league_average: r1(avgTrades), points_from_players_acquired: r1(P.traded_in), points_players_traded_away_scored_for_new_team: r1(P.traded_away) },
      lineups: { points_left_on_bench: r1(P.bench), lineup_efficiency: `${Math.round((100 * P.actual) / Math.max(1, P.best))}% of the best possible lineup's points`,
        points_left_vs_best_lineup: r1(P.best - P.actual), losses_the_bench_would_have_flipped: P.blunders },
      awards: [...aw.ply.filter((a) => a.id === t.id).map((a) => a.txt), ...aw.mgr.filter((a) => a.ks.includes(k)).map((a) => a.txt)] };
  });
  return { season: s.year, teams: n, playoff_teams: s.playoffTeams, champion: base.champion, last_place: base.last_place, next_season: s.year + 1,
    league_format: "redraft: every roster is drafted fresh next season, nothing carries over (no keepers, not a dynasty league)",
    regular_season_grades: base.regular_season_grades, report_card: cards };
}
// The end-of-season run (2026 on): a regular season review with every team's grade once week 14 is final, a playoff
// preview and a Bum Bowl preview as the brackets are set, then a season review per team as the season ends (worst to best,
// one a day from the Tuesday after the Bowl, the report card inside), and the league's season review
function regseasonFacts(s) {
  const base = gradesFacts(s, "reg");
  return { ...base, playoff_field: s.teams.filter((t) => t.seed && t.seed <= s.playoffTeams).sort((a, b) => a.seed - b.seed).map((t) => `${t.seed}. ${who(t, s.regWeeks)}`),
    consolation_ladder: s.teams.filter((t) => !(t.seed && t.seed <= s.playoffTeams)).map((t) => who(t, s.regWeeks)), playoff_storylines: fieldStorylines(s) };
}
function bracketTeam(s, t) {
  const rec = recordsThrough(s, s.regWeeks)[t.id], O = s.odds, i = O ? (O.weeks.includes(s.regWeeks) ? O.weeks.indexOf(s.regWeeks) : O.weeks.length - 1) : -1; // as the regular season ended
  const last3 = s.matchups.filter((m) => m.wk <= s.regWeeks && m.a && (m.h === t.id || m.a === t.id)).sort((a, b) => a.wk - b.wk).slice(-3).map((m) => (m.h === t.id ? m.hp : m.ap));
  const top = []; for (const w in s.lineups) if (+w <= s.regWeeks) for (const p of (s.lineups[w][t.id] || [])) if (p.slot !== "BN" && p.slot !== "IR") { const x = top.find((q) => q.n === p.n) || (top.push({ n: p.n, pos: p.pos, pts: 0 }), top[top.length - 1]); x.pts += p.pts; }
  const onRoster = new Set(((s.rosters || {})[t.id] || []).map((p) => p.n));
  return { team: who(t, s.regWeeks), seed: t.seed, record: `${rec.w}-${rec.l}`, points_for: r1(rec.pf), last_three_scores: last3,
    title_odds: i >= 0 ? `${Math.round(O.t[t.id].c[i])}%` : undefined, last_place_odds: i >= 0 ? `${Math.round(O.t[t.id].l[i])}%` : undefined,
    best_players: top.filter((x) => !onRoster.size || onRoster.has(x.n)).sort((a, b) => b.pts - a.pts).slice(0, 4).map((x) => `${x.n} (${x.pos}) ${r1(x.pts)}`) };
}
const firstRound = (s, tier) => { const W = s.regWeeks + 1, x = s.matchups.filter((m) => m.wk === W && m.tier === tier && m.a).map((m) => ({ game: `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`, storylines: gameStorylines(s, m, W) })).filter((g) => g.storylines);
  return x.length ? x : undefined; };
const pairs = (ts) => ts.flatMap((a, i) => ts.slice(i + 1).map((b) => [a, b]));
function playoffsFacts(s) {
  const field = s.teams.filter((t) => t.seed && t.seed <= s.playoffTeams).sort((a, b) => a.seed - b.seed), W = s.regWeeks + 1;
  return { season: s.year, playoff_teams: s.playoffTeams, rounds: Object.keys(s.periods || {}).map(Number).filter((wk) => wk > s.regWeeks && wk <= s.regWeeks + 3).map((wk) => `round ${wk - s.regWeeks}: NFL week${(s.periods[wk] || [wk]).length > 1 ? "s" : ""} ${(s.periods[wk] || [wk]).join(" and ")}`),
    first_round: s.matchups.filter((m) => m.wk === W && m.tier === "WINNERS_BRACKET" && m.a).map((m) => `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`),
    byes: (s.byes || []).filter((b) => b.wk === W && b.tier === "WINNERS_BRACKET").map((b) => who(s.byId[b.h], W)),
    teams: field.map((t) => bracketTeam(s, t)), storylines: fieldStorylines(s, (t) => t.seed && t.seed <= s.playoffTeams),
    first_round_storylines: firstRound(s, "WINNERS_BRACKET"),
    head_to_head: pairs(field).map(([a, b]) => ({ teams: `${nameAt(a, W)} vs ${nameAt(b, W)}`, ...h2hBefore(mgrAt(a, W), mgrAt(b, W), s.year, W) })),
    panel: PANEL.map((p) => ({ name: p.name, role: p.role, style: p.style })) };
}
function ladderFacts(s) {
  const field = s.teams.filter((t) => !(t.seed && t.seed <= s.playoffTeams)).sort((a, b) => (a.seed || 99) - (b.seed || 99)), W = s.regWeeks + 1;
  return { season: s.year, how_it_works: "the teams that missed the playoffs play a consolation ladder; the loser of its final, the Bum Bowl, finishes last and pays the Marines a ฿25M fine",
    first_round: s.matchups.filter((m) => m.wk === W && m.tier === "LOSERS_CONSOLATION_LADDER" && m.a).map((m) => `${who(s.byId[m.h], W)} vs ${who(s.byId[m.a], W)}`),
    teams: field.map((t) => bracketTeam(s, t)), storylines: fieldStorylines(s, (t) => !(t.seed && t.seed <= s.playoffTeams)),
    first_round_storylines: firstRound(s, "LOSERS_CONSOLATION_LADDER"), head_to_head: pairs(field).map(([a, b]) => ({ teams: `${nameAt(a, W)} vs ${nameAt(b, W)}`, ...h2hBefore(mgrAt(a, W), mgrAt(b, W), s.year, W) })),
    panel: PANEL.map((p) => ({ name: p.name, role: p.role, style: p.style })) };
}
let CARD_FACTS = null;
function teamFacts(s, id) {
  if (!CARD_FACTS || CARD_FACTS.year !== s.year) CARD_FACTS = { year: s.year, f: cardFacts(s) };
  const f = CARD_FACTS.f, t = s.byId[id], me = f.report_card.find((rc) => rc.team === who(t, s.regWeeks));
  return { season: s.year, teams: f.teams, champion: f.champion, last_place: f.last_place, next_season: f.next_season, league_format: f.league_format,
    final_standings: s.teams.slice().sort((a, b) => a.final - b.final).map((x) => `${x.final}. ${who(x, s.regWeeks)}`),
    // The namesakes of the awards this team won, any of whom may post about it
    award_namesakes: (() => { try { const { run } = require("./sitecode"); const won = JSON.parse(run(`JSON.stringify((() => { const s = S[${s.year}], a = seasonAwards(s), m = seasonMgrAwards(s), k = mgrAt(s.byId[${id}], 99);
        return [...Object.keys(a).filter((x) => a[x] && a[x].t && a[x].t.id === ${id}).map((x) => [x, a[x].p.n]), ...Object.keys(m).filter((x) => m[x] && m[x].ks.includes(k)).map((x) => [x, mgrName(k)])]; })())`));
      const x = won.filter(([k]) => NAMESAKES[k]).map(([k, who_]) => ({ character: NAMESAKES[k].name, handle: NAMESAKES[k].handle, style: NAMESAKES[k].style, award: NAMESAKE_AWARD[k], winner: who_ }));
      return x.length ? x : undefined; } catch { return undefined; } })(),
    team: me, other_report_cards_so_far: saved("team", s.year).filter((a) => a.card).map((a) => `${a.card.team}: ${a.card.grade}`) };
}
// Games a lineup call decided: a winner who benched a player who scored below zero (with the spot empty, or ESPN projecting
// him at least as high as the starter), so starting him would have tied or lost
// it (Sonny's empty D/ST spot in 2026 week 3, with the Eagles' -1 on his bench, beat Kai by 1), or a loser who left a spot
// empty with a bench player who'd have won it. Single-week games only.
const ELIG = { QB: ["QB"], RB: ["RB", "FLEX"], WR: ["WR", "FLEX"], TE: ["TE", "FLEX"], K: ["K"], "D/ST": ["D/ST"] };
function lineupTwists(s) {
  const need = {}; // a full lineup's spots: the most of each any team filled
  for (const wk in s.lineups) for (const id in s.lineups[wk]) { const c = {};
    for (const p of s.lineups[wk][id]) if (p.slot !== "BN" && p.slot !== "IR") c[p.slot] = (c[p.slot] || 0) + 1;
    for (const k in c) need[k] = Math.max(need[k] || 0, c[k]); }
  const out = [];
  for (const m of s.matchups.filter((x) => done(x) && x.a && x.win && spans(s, x.wk).length === 1)) {
    const margin = r1(Math.abs(m.hp - m.ap)), W = m.win, L = W === m.h ? m.a : m.h;
    for (const [id, won] of [[W, true], [L, false]]) {
      const ps = (s.lineups[spans(s, m.wk)[0]] || {})[id] || [], st = ps.filter((p) => p.slot !== "BN" && p.slot !== "IR");
      const isEmpty = (k) => st.filter((p) => p.slot === k).length < (need[k] || 0);
      let best = null;
      for (const b of ps.filter((p) => p.slot === "BN")) for (const slot of ELIG[b.pos] || []) {
        const inSlot = st.filter((p) => p.slot === slot), empty = isEmpty(slot); if (!empty && !inSlot.length) continue;
        const out_ = empty ? null : inSlot.reduce((a, c) => (c.pts < a.pts ? c : a)), swing = r1(b.pts - (out_ ? out_.pts : 0));
        // A real call: the spot was empty, or ESPN projected the benched player at least as high as the starter
        const hit = (empty || (b.proj || 0) >= (out_.proj || 0)) && (won ? b.pts < 0 && -swing >= margin : empty && swing >= margin);
        if (hit && (!best || Math.abs(swing) > Math.abs(best.swing))) best = { b, out_, slot, empty, swing };
      }
      if (!best) continue;
      const { b, out_, slot, empty, swing } = best, opp = id === W ? L : W, verdict = Math.abs(swing) === margin ? "a tie" : won ? "a loss" : "a win";
      out.push({ wk: m.wk, teams: [id, opp], text: won
        ? `${who(s.byId[id], m.wk)} beat ${who(s.byId[opp], m.wk)} by ${margin} in week ${m.wk}${empty ? ` with nobody in the ${slot} spot` : ""}; ${b.n} (${b.pos}) scored ${b.pts} on his bench, and starting him${empty ? "" : ` over ${out_.n} (${out_.pts})`} would have made it ${verdict}`
        : `${who(s.byId[id], m.wk)} lost to ${who(s.byId[opp], m.wk)} by ${margin} in week ${m.wk} with nobody in the ${slot} spot, while ${b.n} (${b.pos}) scored ${b.pts} on his bench; starting him would have made it ${verdict}` });
    }
  }
  return out;
}
function reviewFacts(s) {
  const last = Math.max(...s.matchups.map((m) => m.wk));
  const rec = recordsThrough(s, s.regWeeks);
  const byFinal = [...s.teams].sort((a, b) => a.final - b.final);
  const games = s.matchups.filter(done);
  // Single weeks only: 2023-24 playoff rounds were two-week totals
  const sides = games.filter((m) => spans(s, m.wk).length === 1).flatMap((m) => [{ t: s.byId[m.h], p: m.hp, wk: m.wk }, { t: s.byId[m.a], p: m.ap, wk: m.wk }]);
  const hi = [...sides].sort((a, b) => b.p - a.p)[0], lo = [...sides].sort((a, b) => a.p - b.p)[0];
  const playoffs = games.filter((m) => m.tier === "WINNERS_BRACKET").map((m) => `${who(s.byId[m.h], m.wk)} ${m.hp} - ${m.ap} ${who(s.byId[m.a], m.wk)}${spans(s, m.wk).length > 1 ? " (two-week total)" : ""}`);
  return {
    season: s.year, buckaroo_bowl_number: s.year - D.firstYear + 1, teams: s.teams.length,
    final_standings: byFinal.map((t) => ({ finish: t.final, team: who(t, last), managers: (t.eras || [{ mgr: t.mgr }]).map((e) => mgr(e.mgr)).join(" then "), regular_season_record: `${rec[t.id].w}-${rec[t.id].l}`, points_for: r1(rec[t.id].pf), playoff_seed: t.seed, season_arc: seasonArc(s, t.id, s.regWeeks) })),
    playoff_games: playoffs,
    highest_single_week: `${who(hi.t, hi.wk)} ${hi.p} in week ${hi.wk}`, lowest_single_week: `${who(lo.t, lo.wk)} ${lo.p} in week ${lo.wk}`,
    trades: s.trades.length, notes: s.notes || [],
    // Flagged when the two teams finished within a game of each other on opposite sides of the playoff line or of last place
    lineup_twists: (() => { const x = lineupTwists(s).map((tw) => { const [a, b] = tw.teams.map((id) => s.byId[id]), gap = Math.abs(rec[a.id].w - rec[b.id].w);
      const line = !!a.seed !== !!b.seed || [a.final, b.final].includes(s.teams.length);
      return { game: tw.text, decided_the_race: gap <= 1 && line ? `${who(a, last)} and ${who(b, last)} finished within a game of each other${!!a.seed !== !!b.seed ? " with only one making the playoffs" : " with last place between them"}` : undefined }; });
      return x.length ? x : undefined; })(),
  };
}

// The NFL scoring plays of a fantasy game's weeks that involved its starters, in the order they happened
// (archive/plays_<year>.json, saved once by fetch.js). Extra points are left out as noise.
const playsFile = (y) => path.join(__dirname, "archive", `plays_${y}.json`);
function scoringSequence(s, m, sps) {
  const f = playsFile(s.year); if (!fs.existsSync(f)) return null;
  const P = JSON.parse(fs.readFileSync(f, "utf8")), out = [];
  const starters = [m.h, m.a].flatMap((id) => sps.flatMap((sp) => ((s.lineups[sp] || {})[id] || []).filter((e) => e.slot !== "BN" && e.slot !== "IR").map((e) => ({ ...e, sp, team: who(s.byId[id], m.wk) }))));
  const secs = (c) => { const [mm, ss] = String(c || "0:00").split(":").map(Number); return (mm || 0) * 60 + (ss || 0); };
  for (const sp of sps) for (const g of [...(P[sp] || [])].sort((a, b) => (a.start < b.start ? -1 : 1))) for (const pl of [...g.plays].sort((a, b) => a.q - b.q || secs(b.clock) - secs(a.clock))) {
    const text = String(pl.text || ""), main = text.replace(/\([^)]*\)/g, "");
    const who_ = starters.filter((e) => e.sp === sp && (e.pos === "D/ST" ? e.pro === pl.team && /Interception|Fumble Return|Punt Return|Kickoff Return|Safety|Blocked/i.test(text)
      : e.pos === "K" ? pl.type === "FG" && text.includes(e.n) : main.includes(e.n) || (/pass from/i.test(text) && text.includes(e.n))));
    if (!who_.length) continue;
    out.push({ nfl_week: sp, nfl_game: g.game, quarter: pl.q, play: text, fantasy_players: who_.map((e) => `${e.n} (${e.team})`) });
  }
  return out;
}
// A Buckaroo Bowl or Bum Bowl, for its wiki page: both teams' seasons and roads there, the game week by week
// and player by player, and (from 2026 on) the in-game timeline. Past seasons have no play-by-play, only each
// player's points per NFL week, so the order of events inside a week is unknown before then.
function gameFacts(s, kind) {
  const n = s.teams.length, bw = s.regWeeks + (s.playoffTeams >= 3 ? 2 : 1), lo = (m) => (m.win === m.h ? m.a : m.h);
  const m = kind === "bowl" ? s.matchups.find((x) => x.wk === bw && x.tier === "WINNERS_BRACKET" && done(x))
    : s.matchups.filter((x) => (x.wk === bw || x.wk === bw - 1) && x.tier === "LOSERS_CONSOLATION_LADDER" && done(x)).find((x) => s.byId[lo(x)].final === n);
  if (!m) return null;
  const rec = recordsThrough(s, s.regWeeks), sps = spans(s, m.wk).sort((a, b) => a - b), two = sps.length > 1;
  const at = (id, sp) => ((s.lineups[sp] || {})[id] || []);
  const isStart = (e) => e.slot !== "BN" && e.slot !== "IR";
  // A player's season so far for this team, as a starter (before this game)
  const seasonFor = (id, name) => { let pts = 0, n = 0; for (const sp in s.lineups) if (+sp < sps[0]) for (const e of at(id, sp)) if (e.n === name && isStart(e)) { pts += e.pts || 0; n++; } return n ? `${r1(pts)} points in ${n} starts (${r1(pts / n)} a start)` : "no earlier starts for this team"; };
  const topOf = (x, id) => { const per = {}; for (const sp of spans(s, x.wk)) for (const e of at(id, sp)) if (isStart(e)) per[e.n] = (per[e.n] || 0) + (e.pts || 0); const b = Object.entries(per).sort((a, c) => c[1] - a[1])[0]; return b ? `${b[0]} ${r1(b[1])}` : undefined; };
  const side = (id) => {
    const t = s.byId[id], per = {};
    for (const sp of sps) for (const e of at(id, sp)) {
      const x = (per[e.n] = per[e.n] || { player: `${e.n} (${e.pos}, ${e.pro})`, n: e.n, points: 0, projected: 0, by_week: {}, started: false });
      x.points += e.pts || 0; x.projected += e.proj || 0; if (two) x.by_week[`week ${sp}`] = r1(e.pts || 0); if (isStart(e)) x.started = true; }
    const all = Object.values(per).map((x) => ({ player: x.player, points: r1(x.points), projected: r1(x.projected), by_week: two ? x.by_week : undefined, started: x.started, season_before: x.started ? seasonFor(id, x.n) : undefined }));
    const path = s.matchups.filter((x) => done(x) && x.wk > s.regWeeks && x.wk < m.wk && (x.h === id || x.a === id)).map((x) => ({
      round: `${spans(s, x.wk).length > 1 ? "weeks" : "week"} ${spans(s, x.wk).sort((a, c) => a - c).join("-")}`,
      result: `${x.win === id ? "beat" : "lost to"} ${who(s.byId[x.h === id ? x.a : x.h], x.wk)} ${x.h === id ? x.hp : x.ap}-${x.h === id ? x.ap : x.hp}`, top_scorer: topOf(x, id) }));
    const series = s.matchups.filter((x) => done(x) && x.wk <= s.regWeeks && [x.h, x.a].includes(m.h) && [x.h, x.a].includes(m.a)).map((x) => `week ${x.wk}: ${x.win === id ? "won" : "lost"} ${x.h === id ? x.hp : x.ap}-${x.h === id ? x.ap : x.hp}`);
    const k = mgrAt(t, m.wk), titles = D.seasons.filter((z) => z.done && z.year < s.year && z.teams.some((u) => u.final === 1 && mgrAt(u, 99) === k)).map((z) => z.year);
    const odds = oddsAt(s, m.wk - 1, id);
    return { team: who(t, m.wk), manager: mgr(k), seed: t.seed, regular_season_record: `${rec[id].w}-${rec[id].l}`, regular_season_points: r1(rec[id].pf), final_finish: `${t.final} of ${n}`,
      title_chance_before_the_game: kind === "bowl" && odds != null ? `${Math.round(odds)}%` : undefined,
      road_here: path.length ? path : undefined, regular_season_meetings_this_year: series.length ? series : undefined, earlier_titles: titles.length ? titles : "none",
      score: id === m.h ? m.hp : m.ap, score_by_week: two ? Object.fromEntries(sps.map((sp) => [`week ${sp}`, r1(at(id, sp).filter(isStart).reduce((a, e) => a + (e.pts || 0), 0))])) : undefined,
      starters: all.filter((x) => x.started).sort((a, b) => b.points - a.points).map(({ started, ...x }) => x),
      bench: all.filter((x) => !x.started && x.points > 0).sort((a, b) => b.points - a.points).map(({ started, season_before, ...x }) => x) };
  };
  const W = side(m.win), L = side(lo(m));
  // After the first of two weeks, who led and by how much
  const halftime = two ? (() => { const a = W.score_by_week[`week ${sps[0]}`], b = L.score_by_week[`week ${sps[0]}`]; return `${a >= b ? W.team : L.team} led ${r1(Math.max(a, b))}-${r1(Math.min(a, b))} after week ${sps[0]}`; })() : undefined;
  // Earlier playoff meetings between the two managers
  const km = [mgrAt(s.byId[m.win], m.wk), mgrAt(s.byId[lo(m)], m.wk)], past = [];
  for (const z of D.seasons.filter((z) => z.year <= s.year)) for (const x of z.matchups.filter((x) => done(x) && x.tier && x.tier !== "NONE" && !(z === s && x === m))) {
    const a = mgrAt(z.byId[x.h], x.wk), b = mgrAt(z.byId[x.a], x.wk); if (km.includes(a) && km.includes(b) && a !== b) past.push(`${z.year}: ${mgr(mgrAt(z.byId[x.win], x.wk))} won ${Math.max(x.hp, x.ap)}-${Math.min(x.hp, x.ap)}`); }
  // In-game timeline (kept since week 7 of 2026): scoring plays and win chance as the game went
  const wp = (s.wp || {})[`${m.wk}-${m.h}-${m.a}`] || [];
  const nameOf = (side) => (side ? who(s.byId[m.h], m.wk) : who(s.byId[m.a], m.wk));
  const timeline = wp.filter((q) => q[4] && q[4].length).map((q) => ({ when_et: new Date(q[0]).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }),
    score: `${who(s.byId[m.h], m.wk)} ${r1(q[2])} - ${r1(q[3])} ${who(s.byId[m.a], m.wk)}`, home_win_chance: `${Math.round(100 * q[1])}%`,
    plays: q[4].map((pl) => `${pl[1]} (${nameOf(pl[0])}) ${pl[2] > 0 ? "+" : ""}${pl[2]}${pl[3] ? `, ${pl[3]}` : ""}`) }));
  const lowWin = wp.length ? `${Math.round(100 * Math.min(...wp.map((q) => (m.win === m.h ? q[1] : 1 - q[1]))))}%` : undefined;
  return {
    game: kind === "bowl" ? `Buckaroo Bowl ${["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][s.year - D.firstYear + 1] || s.year - D.firstYear + 1}` : `${s.year} Bum Bowl`,
    what_it_decided: kind === "bowl" ? "the league championship" : `last place: the loser finished ${n} of ${n}`,
    season: s.year, nfl_weeks: sps, two_week_total: two || undefined, score_after_first_week: halftime,
    winner: W.team, final_score: `${W.team} ${W.score} - ${L.score} ${L.team}`, margin: r1(Math.abs(m.hp - m.ap)),
    earlier_playoff_meetings_between_these_managers: past.length ? past : undefined,
    scoring_sequence: scoringSequence(s, m, sps) || undefined,
    play_by_play: timeline.length ? timeline : undefined,
    order_of_events: scoringSequence(s, m, sps) || timeline.length ? undefined : "unknown: don't invent the order of scoring within a week",
    lowest_win_chance_for_the_winner_during_the_game: lowWin,
    teams: [W, L],
  };
}

// The draft, as it looked on draft day: every pick, each team's haul, position runs, keepers
function draftFacts(s) {
  const prev = S[s.year - 1];
  const lastYear = (t) => { if (!prev) return null; const p = prev.teams.find((x) => (x.eras || [x]).some((e) => e.mgr === t.mgr)); return p ? `${p.final} of ${prev.teams.length} in ${prev.year}` : "new to the league"; };
  const picks = [...s.draft].sort((a, b) => a.pk - b.pk);
  const firstAt = {};
  for (const p of picks) if (!firstAt[p.pos]) firstAt[p.pos] = `${p.n} at pick ${p.pk} by ${who(s.byId[p.tm], 1)}`;
  return {
    season: s.year, buckaroo_bowl_number: s.year - D.firstYear + 1, teams: s.teams.length, rounds: Math.max(...picks.map((p) => p.rd)),
    draft_order: picks.filter((p) => p.rd === 1).map((p) => ({ pick: p.rp, team: who(s.byId[p.tm], 1), last_season: lastYear(s.byId[p.tm]) })),
    picks: picks.map((p) => ({ overall: p.pk, round: p.rd, team: who(s.byId[p.tm], 1), player: `${p.n} (${p.pos}, ${p.pro})`, keeper: p.keeper || undefined })),
    first_player_taken_at_each_position: firstAt,
    picks_by_position_per_round: Object.fromEntries([...new Set(picks.map((p) => p.rd))].map((rd) => [`round ${rd}`, picks.filter((p) => p.rd === rd).reduce((a, p) => ((a[p.pos] = (a[p.pos] || 0) + 1), a), {})])),
  };
}
// A manager's whole league history, for their career profile
function careerFacts(k, upto = Infinity) {
  const runs = (t) => (t.eras || [{ mgr: t.mgr, from: 1 }]).some((e) => e.mgr === k);
  const seasons = [], games = [];
  for (const s of D.seasons.filter((x) => x.year <= upto)) {
    const t = s.teams.find(runs);
    if (!t) continue;
    const rec = recordsThrough(s, s.regWeeks)[t.id];
    const kicked = (t.eras || []).find((e) => e.kicked && e.mgr === k);
    seasons.push({
      season: s.year, team: (t.eras || [t]).map((e) => e.name).filter((x, i, a) => a.indexOf(x) === i).join(" / "),
      regular_season_record: `${rec.w}-${rec.l}${rec.t ? "-" + rec.t : ""}`, points_for: r1(rec.pf), playoff_seed: s.done ? t.seed : null,
      final_finish: s.done ? `${t.final} of ${s.teams.length}` : "season in progress",
      title_odds_now: !s.done && oddsAt(s, s.odds ? s.odds.weeks[s.odds.weeks.length - 1] : -1, t.id) != null ? `${Math.round(oddsAt(s, s.odds.weeks[s.odds.weeks.length - 1], t.id))}%` : undefined,
      note: kicked ? `Kicked for inactivity after week ${kicked.from - 1}; the team played on without him and the games still count on his record` : undefined,
      trades: s.trades.filter((tr) => tr.teams.includes(t.id)).length,
      pickups: s.moves.filter((m) => m.tm === t.id).reduce((a, m) => a + m.add.length, 0),
    });
    for (const m of s.matchups.filter(done)) for (const [id, p, oid, op] of [[m.h, m.hp, m.a, m.ap], [m.a, m.ap, m.h, m.hp]]) {
      if (mgrAt(s.byId[id], m.wk) !== k) continue;
      games.push({ year: s.year, wk: m.wk, p, op, won: m.win === id, tie: m.win === 0, opp: mgrAt(s.byId[oid], m.wk), playoff: m.tier === "WINNERS_BRACKET", single: spans(s, m.wk).length === 1 });
    }
  }
  const h2h = {};
  for (const g of games) { const x = (h2h[mgr(g.opp)] = h2h[mgr(g.opp)] || { w: 0, l: 0 }); if (g.won) x.w++; else if (!g.tie) x.l++; }
  const po = games.filter((g) => g.playoff), single = games.filter((g) => g.single);
  const best = [...single].sort((a, b) => b.p - a.p)[0], worst = [...single].sort((a, b) => a.p - b.p)[0];
  return {
    manager: mgr(k), seasons,
    buckaroo_bowl_titles: D.seasons.filter((s) => s.done && s.teams.some((t) => t.final === 1 && runs(t))).map((s) => s.year),
    last_place_finishes: D.seasons.filter((s) => s.done && s.teams.some((t) => t.final === s.teams.length && runs(t))).map((s) => s.year),
    playoff_record: `${po.filter((g) => g.won).length}-${po.filter((g) => !g.won && !g.tie).length}`,
    best_week: best && `${r1(best.p)} in ${best.year} week ${best.wk} vs ${mgr(best.opp)}`,
    worst_week: worst && `${r1(worst.p)} in ${worst.year} week ${worst.wk} vs ${mgr(worst.opp)}`,
    head_to_head: Object.fromEntries(Object.entries(h2h).map(([o, x]) => [o, `${x.w}-${x.l}`])),
  };
}

// The whole league's story through its last finished season, for the history on the Buckaroo Bowls page
function historyFacts(upto) {
  const done = D.seasons.filter((s) => s.done && s.year <= upto);
  const played = (k) => done.some((s) => s.teams.some((t) => (t.eras || [t]).some((e) => e.mgr === k)));
  const cur = D.seasons[D.seasons.length - 1];
  return {
    founded: D.firstYear, seasons: done.map(reviewFacts),
    managers: Object.keys(D.managers).filter((k) => k !== "nomanager" && played(k)).map((k) => careerFacts(k, upto)),
    since_then: cur.year > upto ? `In ${cur.year} the league grew to ${cur.teams.length} teams${(() => { const nw = cur.teams.map((t) => t.mgr).filter((k) => !played(k)).map(mgr); return nw.length ? `, adding ${nw.join(" and ")}` : ""; })()}. That season is still being played.` : undefined,
  };
}

// ---------- League background (same for every request, so it caches) ----------
function leagueBackground() {
  const champs = D.seasons.filter((s) => s.done).map((s) => { const t = s.teams.find((x) => x.final === 1), l = s.teams.find((x) => x.final === s.teams.length); return `Buckaroo Bowl ${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][s.year - D.firstYear] || s.year - D.firstYear + 1} (${s.year}): champion ${who(t, 99)}; last place ${who(l, 99)}.`; });
  const cur = D.seasons[D.seasons.length - 1];
  const teams = cur.teams.map((t) => `${t.name} = ${mgr(t.mgr)} (official account @${t.name.replace(/[^A-Za-z0-9]/g, "")})`).join("; ");
  const notes = D.seasons.flatMap((s) => (s.notes || []).map((n) => `${s.year}: ${n}`));
  return [
    `The Buckaroo Football League is a fantasy football league among friends on ESPN, founded in ${D.firstYear}. It had 6 teams through 2025 and 8 teams from 2026. The championship is the Buckaroo Bowl, numbered with Roman numerals from Bowl I in ${D.firstYear}. Last place is decided by a consolation ladder.`,
    `Past results: ${champs.join(" ")}`,
    `Current teams (${cur.year}): ${teams}.`,
    notes.length ? `League notes: ${notes.join(" ")}` : "",
  ].filter(Boolean).join("\n");
}
// Nicknames and running jokes. They name real people, so they never go in the public repo:
// GitHub reads them from the LEAGUE_LORE secret; on this computer, from data/lore.md (not committed).
const LORE_FILE = path.join(__dirname, "data", "lore.md");
// LEAGUE_LORE_EXTRA holds later additions, so they can be added without retyping the original.
// Where the two disagree, the additions win.
const LORE_EXTRA = (process.env.LEAGUE_LORE_EXTRA || "").trim();
const LORE = [(process.env.LEAGUE_LORE || (fs.existsSync(LORE_FILE) ? fs.readFileSync(LORE_FILE, "utf8") : "")).trim(),
  LORE_EXTRA && `Later additions from the league. These take priority over anything above they conflict with, including how often a joke or label comes up:\n${LORE_EXTRA}`].filter(Boolean).join("\n\n");
// The fans who post most, so most fan posts come from a recurring cast (fans.js)
const REGULARS = require("./fans").fanRegulars(NEWS);
// Each regular's team, from the site's own fan-of reading of his posts (sitecode.js), so fan bases stay fan bases:
// they defend their own and pile on rivals together, like a real team's fans on Twitter
let FAN_TEAM = {};
try { const { run } = require("./sitecode"), ft = (FAN_TEAM = JSON.parse(run("JSON.stringify(Object.fromEntries(Object.values(accounts()).filter((u) => u.kind === 'fan').map((u) => [u.k, (fanOf(u) || {}).name || ''])))")));
  for (const r of REGULARS) r.team = ft[r.handle.replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "")] || ""; } catch (e) { console.log(`::warning::Fan bases unavailable: ${e.message}`); }
{ const z = D.seasons[D.seasons.length - 1]; for (const r of REGULARS) { const tm = r.voice.of && z.teams.find((x) => mgrAt(x, 99) === r.voice.of); if (tm) r.team = tm.name; } }
const SYSTEM = system({ TRENDS: require("./fans").trendingTags(NEWS), GLSN, STAFF, PANEL, GUESTS, REGULARS, leagueBackground, LORE });

// ---------- Output shapes ----------
const str = { type: "string" };
const SOCIAL = { type: "array", items: { type: "object", additionalProperties: false, required: ["author", "handle", "text", "kind", "team", "when", "heat", "reply_to", "quote_of", "crashout"], properties: { author: str, handle: str, text: str, when: { type: "integer" }, heat: { type: "integer" },
  reply_to: { type: "integer" }, quote_of: { type: "integer" }, crashout: { type: "boolean" },
  kind: { type: "string", enum: ["fan", "pundit", "reporter", "network", "team", "league"] }, team: str } } };
const ARTICLE = { title: str, dek: str, body: { type: "array", items: str } };
// Replies and quote tweets: the writer points reply_to or quote_of at another post by its number (this list from 1; in
// live updates, 101 and up for the recent posts it was shown), stored as a snapshot of that post (re, qt), so the feed
// shows "Replying to" and the quoted card whatever happens later; a reply never goes up before the post it answers
function threadPosts(posts, recent = [], live = false) {
  const snap = (x) => ({ author: x.author, handle: x.handle, kind: x.kind, text: x.text }), out = posts.map(({ reply_to, quote_of, crashout, ...q }) => ({ ...q, ...(crashout && q.kind === "fan" ? { crashout: true } : {}) }));
  posts.forEach((p, i) => { for (const [key, f] of [["reply_to", "re"], ["quote_of", "qt"]]) {
    const n = p[key] || 0, j = n - 1, tgt = n >= 101 ? recent[n - 101] : j >= 0 && j < posts.length && j !== i ? posts[j] : null;
    if (!tgt || !tgt.text || (f === "qt" && out[i].re)) continue; // a post is a reply or a quote, not both
    out[i][f] = snap(tgt);
    if (n < 101) { if (live) out[i].minutes_ago = Math.max(0, Math.min(out[i].minutes_ago, (out[j].minutes_ago ?? 0) - 1)); else out[i].when = Math.max(out[i].when, (out[j].when ?? 0) + 3); } } });
  return out;
}
const schemas = {
  recap: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "social", "bios", "trade_watch", "awards"], properties: { ...ARTICLE, social: SOCIAL,
    trade_watch: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "take"], properties: { id: str, take: str } } },
    awards: { type: "array", items: { type: "object", additionalProperties: false, required: ["award", "winner", "blurb"], properties: { award: str, winner: str, blurb: str } } },
    bios: { type: "array", items: { type: "object", additionalProperties: false, required: ["team", "bio"], properties: { team: str, bio: str } } } } },
  trade: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "social"], properties: { ...ARTICLE, social: SOCIAL } },
  veto: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "social"], properties: { ...ARTICLE, social: SOCIAL } },
  review: { type: "object", additionalProperties: false, required: ["title", "dek", "body"], properties: ARTICLE },
  card: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "cards", "social"], properties: { ...ARTICLE, social: SOCIAL,
    cards: { type: "array", items: { type: "object", additionalProperties: false, required: ["team", "grade", "headline", "summary", "strengths", "weaknesses", "verdict", "management", "subgrades", "fix"], properties: {
      team: str, grade: str, headline: str, summary: str, strengths: { type: "array", items: str }, weaknesses: { type: "array", items: str },
      verdict: { type: "string", enum: ["Well managed", "Over-managed", "Under-managed", "Mismanaged"] }, management: str,
      subgrades: { type: "array", items: { type: "object", additionalProperties: false, required: ["area", "grade", "note"], properties: { area: { type: "string", enum: ["Draft", "Waivers", "Trades", "Lineups"] }, grade: str, note: str } } },
      fix: { type: "array", items: str } } } } } },
  playoffs: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "panel", "social"], properties: { ...ARTICLE, social: SOCIAL,
    panel: { type: "array", items: { type: "object", additionalProperties: false, required: ["panelist", "champion", "runner_up", "take"], properties: { panelist: str, champion: str, runner_up: str, take: str } } } } },
  ladder: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "panel", "social"], properties: { ...ARTICLE, social: SOCIAL,
    panel: { type: "array", items: { type: "object", additionalProperties: false, required: ["panelist", "last_place", "take"], properties: { panelist: str, last_place: str, take: str } } } } },
  grades: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "grades", "social"], properties: { ...ARTICLE, social: SOCIAL,
    grades: { type: "array", items: { type: "object", additionalProperties: false, required: ["team", "grade", "headline", "blurb"], properties: { team: str, grade: str, headline: str, blurb: str } } } } },
  class: { type: "object", additionalProperties: false, required: ["title", "dek", "chapters"], properties: { title: str, dek: str,
    chapters: { type: "array", items: { type: "object", additionalProperties: false, required: ["heading", "body"], properties: { heading: str, body: { type: "array", items: str } } } } } },
  bowl: { type: "object", additionalProperties: false, required: ["title", "dek", "chapters"], properties: { title: str, dek: str,
    chapters: { type: "array", items: { type: "object", additionalProperties: false, required: ["heading", "body"], properties: { heading: str, body: { type: "array", items: str } } } } } },
  draft: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "social"], properties: { ...ARTICLE, social: SOCIAL } },
  preview: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "picks", "social"], properties: { ...ARTICLE, social: SOCIAL,
    picks: { type: "array", items: { type: "object", additionalProperties: false, required: ["game", "panel"], properties: { game: str,
      panel: { type: "array", items: { type: "object", additionalProperties: false, required: ["panelist", "pick", "confidence", "take"], properties: {
        panelist: { type: "string", enum: [...PANEL, ...GUESTS].map((p) => p.name) }, pick: str, confidence: { type: "string", enum: ["lean", "confident", "lock"] }, take: str } } } } } } } },
  final: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "social"], properties: { ...ARTICLE, social: SOCIAL } },
  rankings: { type: "object", additionalProperties: false, required: ["title", "dek", "body", "power_rankings"], properties: { ...ARTICLE,
    power_rankings: { type: "array", items: { type: "object", additionalProperties: false, required: ["rank", "team", "blurb"], properties: { rank: { type: "integer" }, team: str, blurb: str } } } } },
  history: { type: "object", additionalProperties: false, required: ["title", "dek", "chapters"], properties: { title: str, dek: str,
    chapters: { type: "array", items: { type: "object", additionalProperties: false, required: ["heading", "body"], properties: { heading: str, body: { type: "array", items: str } } } } } },
  profile: { type: "object", additionalProperties: false, required: ["headline", "body"], properties: { headline: str, body: { type: "array", items: str } } },
};
schemas.regseason = schemas.grades;
schemas.bumweek = schemas.ladder;
schemas.halftime = schemas.tape = schemas.media = schemas.final;
schemas.second = { type: "object", additionalProperties: false, required: ["title", "dek", "body", "checkins", "social"], properties: { ...ARTICLE, social: SOCIAL,
  checkins: { type: "array", items: { type: "object", additionalProperties: false, required: ["game", "panel"], properties: { game: str,
    panel: { type: "array", items: { type: "object", additionalProperties: false, required: ["panelist", "stance", "take"], properties: {
      panelist: { type: "string", enum: [...PANEL, ...GUESTS].map((p) => p.name) }, stance: { type: "string", enum: ["standing by", "wavering"] }, take: str } } } } } } } };
schemas.team = { type: "object", additionalProperties: false, required: ["title", "dek", "chapters", "card", "social"], properties: { title: str, dek: str, social: SOCIAL,
  chapters: schemas.bowl.properties.chapters, card: schemas.card.properties.cards.items } };

// ---------- What still needs writing ----------
function pending() {
  const have = new Set(fs.existsSync(NEWS) ? fs.readdirSync(NEWS).map((f) => f.replace(/\.json$/, "")) : []);
  const todo = [];
  // Each Buckaroo Bowl and Bum Bowl gets a wiki article once its season is done
  for (const s of D.seasons.filter((x) => x.done)) for (const kind of ["bowl", "bum"]) if (!have.has(`${kind}-${s.year}`) && gameFacts(s, kind) && (kind === "bum" || fs.existsSync(playsFile(s.year)))) todo.push({ id: `${kind}-${s.year}`, type: "bowl", s, wk: 98, facts: () => gameFacts(s, kind) });
  // Each Laugh Tale class gets an induction story, from the site's own Hall of Fame code (sitecode.js)
  try { const { run } = require("./sitecode");
    for (const c of JSON.parse(run("JSON.stringify(ltClasses())"))) if (!have.has(`class-${c}`)) { const y = c === "founding" ? JSON.parse(run("LT.founded")) : +c;
      if (S[y]) todo.push({ id: `class-${c}`, type: "class", s: S[y], wk: 102, facts: () => JSON.parse(run(`JSON.stringify(ltClassFacts(${JSON.stringify(c)}))`)) }); } }
  catch (e) { console.log(`::warning::Laugh Tale classes skipped: ${e.message}`); }
  for (const s of D.seasons.filter((x) => x.done)) if (!have.has(`review-${s.year}`)) todo.push({ id: `review-${s.year}`, type: "review", s, wk: 99, facts: () => reviewFacts(s) });
  const cur = D.seasons.filter((x) => !x.done).slice(-1)[0] || null;
  // The week's preview two hours before the week's first NFL kickoff (Thursday 6pm ET when the kickoff
  // times aren't known), and the Sunday final word from 75 minutes before the first game at noon ET or later
  if (cur) {
    const W = cur.curWeek, ms = cur.matchups.filter((m) => m.wk === W && m.a), now = Date.now(), kicks = (cur.kicks || []).map(Date.parse);
    const et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), day = et.getDay(), hr = et.getHours();
    const first = kicks[0], sunday = kicks.find((k) => { const d = new Date(new Date(k).toLocaleString("en-US", { timeZone: "America/New_York" })); return d.getDay() === 0 && d.getHours() >= 12; });
    const previewDue = first ? now >= first - 2 * 3600e3 : (day === 4 && hr >= 18) || day === 5 || day === 6 || day === 0;
    const before = ms.length && ms.every((m) => m.live && m.psim != null && !m.hp && !m.ap);
    // A two-week matchup between its weeks: the Halftime Report as soon as ESPN moves on to the second week, that week's
    // preview two hours before its first game (and its final word on Sunday, below)
    const leg = legOf(cur, W), between = leg && leg.pre && leg.at > 1 && ms.every((m) => m.live && m.psim != null);
    if (between && !previewDue && !have.has(`halftime-${cur.year}-${W}`)) todo.push({ id: `halftime-${cur.year}-${W}`, type: "halftime", s: cur, wk: W - 0.3, sp: leg.sp, facts: () => legFacts(cur, W) });
    if (between && previewDue && !have.has(`second-${cur.year}-${W}`)) todo.push({ id: `second-${cur.year}-${W}`, type: "second", s: cur, wk: W - 0.25, sp: leg.sp, facts: () => secondFacts(cur, W) });
    if (previewDue && before && !have.has(`preview-${cur.year}-${W}`)) todo.push({ id: `preview-${cur.year}-${W}`, type: "preview", s: cur, wk: W - 0.4, facts: () => previewFacts(cur, W) });
    const finalDue = sunday && now >= sunday - 75 * 60e3 && now < sunday;
    const later = leg && leg.at > 1, fid = `final-${cur.year}-${W}${later ? `-${leg.sp}` : ""}`;
    if (finalDue && ms.length && ms.every((m) => m.live) && have.has(`${later ? "second" : "preview"}-${cur.year}-${W}`) && !have.has(fid)) todo.push({ id: fid, type: "final", s: cur, wk: W - 0.2, sp: later ? leg.sp : undefined, facts: () => finalFacts(cur, W) });
  }
  // Bowl week's own stories: the Tale of the Tape the morning before the first game, and Media Day that afternoon once
  // the managers' quotes are in (both finalists', or whoever answered by 4:30pm)
  if (cur && bowlGame(cur) && bowlGame(cur).wk === cur.curWeek) {
    const W = cur.curWeek, m = bowlGame(cur), now = Date.now(), first = Date.parse((cur.kicks || [])[0]), at = (id, type) => natural({ id, type, year: cur.year, wk: W }, cur.periods).getTime();
    const early = first && now < first && m.live && m.psim != null, tid = `tape-${cur.year}-${W}`, mid = `media-${cur.year}-${W}`;
    if (early && now >= at(tid, "tape") && now < first - 2 * 3600e3 && !have.has(tid)) todo.push({ id: tid, type: "tape", s: cur, wk: W - 0.45, facts: () => tapeFacts(cur, W) });
    // The Bum Bowl Preview that afternoon, after the Tale of the Tape
    const bum = stageGame(cur, "bum"), bid = `bumweek-${cur.year}-${W}`;
    if (early && bum && bum.wk === W && now >= at(bid, "bumweek") && now < first - 2 * 3600e3 && !have.has(bid)) todo.push({ id: bid, type: "bumweek", s: cur, wk: W - 0.44, facts: () => bumFacts(cur, W) });
    const spoke = new Set((QUOTES[mid] || []).map((q) => q.manager)), both = [m.h, m.a].every((id) => spoke.has(mgr(mgrAt(cur.byId[id], W))));
    if (early && spoke.size && now >= (both ? at(mid, "media") : eastern(cur.year, thursday(cur.year, spans(cur, W)[0]), 16, 30).getTime()) && !have.has(mid)) todo.push({ id: mid, type: "media", s: cur, wk: W - 0.42, facts: () => mediaFacts(cur, W) });
  }
  // Power rankings for every finished week; the newest is released Tuesday 9am ET (or on a manual run). The playoffs get a
  // Bowl week edition after the semifinals and the final rankings after the Bowl (2026 on)
  const rk = cur || ((z) => (z && z.year >= 2026 ? z : null))(D.seasons.filter((x) => x.done).slice(-1)[0]);
  if (rk) {
    const et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), day = et.getDay(), hr = et.getHours();
    const finished = [...new Set(rk.matchups.map((m) => m.wk))].filter((w) => rk.matchups.filter((m) => m.wk === w).every(done)).sort((a, b) => a - b);
    const newest = finished[finished.length - 1];
    const released = !(day === 1 || (day === 2 && hr < 9)) || (process.env.GITHUB_EVENT_NAME === "workflow_dispatch" && process.env.CHAINED !== "true");
    for (const W of finished) if (!have.has(`rankings-${rk.year}-${W}`) && (W < newest || released)) todo.push({ id: `rankings-${rk.year}-${W}`, type: "rankings", s: rk, wk: W + 0.5, facts: () => rankingsFacts(rk, W) });
  }
  if (cur && cur.draft && cur.draft.length && !have.has(`draft-${cur.year}`)) todo.push({ id: `draft-${cur.year}`, type: "draft", s: cur, wk: 0, facts: () => draftFacts(cur) });
  // Recaps for every finished week, the Buckaroo Bowl's included once the season is done (2026 on)
  const rc = cur || ((z) => (z && z.year >= 2026 ? z : null))(D.seasons.filter((x) => x.done).slice(-1)[0]);
  if (rc) for (const W of [...new Set(rc.matchups.map((m) => m.wk))].sort((a, b) => a - b)) {
    const ms = rc.matchups.filter((m) => m.wk === W);
    if (!ms.length || !ms.every(done)) break;
    if (!have.has(`recap-${rc.year}-${W}`)) todo.push({ id: `recap-${rc.year}-${W}`, type: "recap", s: rc, wk: W, facts: () => recapFacts(rc, W) });
  }
  if (cur) {
    for (const tr of cur.trades) { const id = tradeId(cur, tr); if (!have.has(id)) todo.push({ id, type: "trade", s: cur, wk: tr.wk - 0.5, tr, facts: () => tradeFacts(cur, tr) }); }
    // Vetoed trades: only fresh ones (within two days), so a veto found late doesn't read as breaking news
    for (const v of cur.vetoed || []) { const id = vetoId(cur, v); if (!have.has(id) && Date.now() - new Date(v.at) < 2 * 864e5) todo.push({ id, type: "veto", s: cur, wk: v.wk, tr: v, at: v.at, facts: () => vetoFacts(cur, v) }); }
  }
  // Report cards: when the regular season's games are final, and again once the season is done (2026 on)
  for (const z of D.seasons.filter((x) => x.year >= 2026)) {
    const regDone = z.matchups.filter((m) => m.wk <= z.regWeeks && m.a).every(done) && z.matchups.some((m) => m.wk === z.regWeeks);
    // The regular season review (with every team's grade), then the playoff and Bum Bowl previews once the first round is set
    if (regDone && !have.has(`regseason-${z.year}-reg`)) todo.push({ id: `regseason-${z.year}-reg`, type: "regseason", stage: "reg", s: z, wk: z.regWeeks + 0.7, facts: () => regseasonFacts(z) });
    const set = (tier) => z.matchups.some((m) => m.wk === z.regWeeks + 1 && m.tier === tier && m.a);
    if (regDone && set("WINNERS_BRACKET") && !have.has(`playoffs-${z.year}-bracket`)) todo.push({ id: `playoffs-${z.year}-bracket`, type: "playoffs", s: z, wk: z.regWeeks + 0.8, facts: () => playoffsFacts(z) });
    if (regDone && set("LOSERS_CONSOLATION_LADDER") && !have.has(`ladder-${z.year}-bracket`)) todo.push({ id: `ladder-${z.year}-bracket`, type: "ladder", s: z, wk: z.regWeeks + 0.85, facts: () => ladderFacts(z) });
    // Each team's season in review once the season is done, worst to best, one a day from the Tuesday after the Bowl
    if (z.done) for (const t of [...z.teams].sort((a, b) => b.final - a.final)) { const id = `team-${z.year}-${t.id}`, lastWk = Math.max(...z.matchups.map((m) => m.wk));
      const due = natural({ id, type: "team", year: z.year, wk: lastWk, place: t.final, n: z.teams.length }, z.periods);
      if (!have.has(id) && due && due <= new Date()) todo.push({ id, type: "team", s: z, wk: lastWk, tid: t.id, place: t.final, facts: () => teamFacts(z, t.id) }); }
  }
  // The postseason report card (2023-2025): every finished season, going up a week after its Buckaroo Bowl. From 2026 the
  // Report Cards page is put together from the team reviews instead (cardIndex), without another story
  for (const z of D.seasons.filter((x) => x.done && x.year < 2026)) { const lastWk = Math.max(...z.matchups.map((m) => m.wk)), due = natural({ id: `card-${z.year}`, type: "card", year: z.year, wk: lastWk }, z.periods);
    if (!have.has(`card-${z.year}`) && due && due <= new Date()) todo.push({ id: `card-${z.year}`, type: "card", s: z, wk: lastWk, facts: () => cardFacts(z) }); }
  // Career profiles and the league history, rewritten once each season finishes
  const lastDone = Math.max(...D.seasons.filter((x) => x.done).map((x) => x.year));
  if (!have.has(`history-${lastDone}`)) todo.push({ id: `history-${lastDone}`, type: "history", s: S[lastDone], wk: 101, facts: () => historyFacts(lastDone) });
  for (const k of Object.keys(D.managers).filter((k) => k !== "nomanager")) {
    const id = `profile-${k}-${lastDone}`;
    if (!have.has(id)) todo.push({ id, type: "profile", s: S[lastDone], wk: 100, mgr: k, facts: () => careerFacts(k) });
  }
  // Oldest news first, so the archive reads in order
  return todo.sort((a, b) => a.s.year - b.s.year || a.wk - b.wk);
}

// The last few stories, so a new one doesn't repeat their jokes and angles
function recentStories(n = 4) {
  if (!fs.existsSync(NEWS)) return [];
  return fs.readdirSync(NEWS).map((f) => JSON.parse(fs.readFileSync(path.join(NEWS, f), "utf8"))).filter((a) => !["profile", "history", "live", "bowl", "class"].includes(a.type))
    .sort((a, b) => (a.created < b.created ? 1 : -1)).slice(0, n)
    .map((a) => ({ title: a.title, body: a.body, social: (a.social || []).map((p) => `${p.author} (${p.handle}): ${p.text}`), trade_watch: (a.trade_watch || []).map((t) => t.take) }));
}

async function write(client, job) {
  const facts = job.facts();
  // Profiles stand on their own, and draft-day coverage mustn't know how the season went
  // Rankings for past weeks mustn't see later stories, so they get none
  const recent = ["profile", "draft", "history", "rankings", "bowl", "class", "card", "team"].includes(job.type) ? [] : recentStories();
  const wk = ["review", "profile", "history", "bowl", "class"].includes(job.type) ? null : ["rankings", "grades", "regseason", "playoffs", "ladder"].includes(job.type) ? Math.floor(job.wk) : Math.ceil(job.wk);
  const pub = published({ id: job.id, type: job.type, year: job.s.year, wk, sp: job.sp, at: job.at, place: job.place, n: job.s.teams.length, created: new Date().toISOString() }, job.s.periods);
  const dated = pub ? datedNote(etLabel(pub)) : "";
  // The byline: written in that staffer's voice, lightly (the facts and the story come first)
  const by = STAFF.find((p) => p.name === BYLINE[job.type]);
  const byline = by ? bylineNote(by) : "";
  const avoid = recent.length ? avoidNote(recent) : "";
  // Long outputs (the report cards) must stream: the SDK refuses a non-streaming call that could run past 10 minutes
  const params = {
    model: MODELS[job.type] || MODEL,
    max_tokens: job.type === "card" ? 32000 : 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // if a safety check declines, Anthropic retries on its recommended fallback model
    cache_control: { type: "ephemeral" },
    system: SYSTEM,
    output_config: { effort: "medium", format: { type: "json_schema", schema: schemas[job.type] } },
    messages: [{ role: "user", content: `${asks[job.type]}${facts.playoff_week && PLAYOFF_ASK[job.type] ? ` ${PLAYOFF_ASK[job.type]}` : ""}${/storylines"/.test(JSON.stringify(facts)) ? ` ${STORYLINE_VOICE}` : ""}${byline}\n\nFacts (JSON):\n${JSON.stringify(facts)}${dated}${avoid}` }],
  };
  const res = params.max_tokens > 16000 ? await client.beta.messages.stream(params).finalMessage() : await client.beta.messages.create(params);
  if (res.stop_reason === "refusal") { console.log(`::warning::${job.id}: declined (${res.stop_details && res.stop_details.category}), skipping`); return null; }
  if (res.stop_reason === "max_tokens") { console.log(`::warning::${job.id}: ran out of room, will retry next run`); return null; }
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let out;
  try { out = JSON.parse(text); } catch { console.log(`::warning::${job.id}: response wasn't valid JSON, will retry next run`); return null; }
  if (out.chapters) out.body = out.chapters.flatMap((c) => c.body);
  // Stories are permanent, so don't keep one that came back hollow
  const hollow = job.type === "rankings" ? !(out.body || []).length || (out.power_rankings || []).length !== job.s.teams.length
    : job.type === "grades" || job.type === "regseason" ? !out.body || out.body.length < 2 || (out.grades || []).length !== job.s.teams.length
    : job.type === "team" ? !out.body || out.body.length < 4 || !out.card || !out.card.grade
    : ["playoffs", "ladder", "bumweek"].includes(job.type) ? !out.body || out.body.length < 2 || (out.panel || []).length < 4
    : job.type === "card" ? !out.body || out.body.length < 2 || (out.cards || []).length !== job.s.teams.length
    : !out.body || out.body.length < 2 || (schemas[job.type].required.includes("social") && !(out.social || []).length);
  if (hollow) { console.log(`::warning::${job.id}: came back with an empty story (${(out.body || []).length} paragraphs, ${(out.social || []).length} posts, title ${JSON.stringify(out.title || out.headline || "")}, stop ${res.stop_reason}), will retry next run`); return null; }
  // Bios name teams as written in the facts ("Name (Manager)"); match on the team-name part
  const teamFor = (label) => job.s.teams.find((t) => label === nameAt(t, job.wk) || label.startsWith(nameAt(t, job.wk) + " ("));
  return {
    id: job.id, type: job.type, year: job.s.year, wk, sp: job.sp, at: job.at, by: BYLINE[job.type], created: new Date().toISOString(),
    title: out.title || out.headline, dek: out.dek || "", body: out.body, chapters: out.chapters, social: threadPosts(out.social || []), teams: job.tr ? job.tr.teams : [], mgr: job.mgr,
    tape: facts.tape ? ((g) => ({ h: g.h, a: g.a, rows: facts.tape }))(stageGame(job.s, job.type === "tape" ? "bowl" : "bum")) : undefined, quotes: job.type === "media" ? facts.manager_quotes.map((q) => ({ manager: q.manager, asked: q.asked, said: q.said })) : undefined,
    trade_watch: out.trade_watch ? out.trade_watch.filter((t) => (facts.trade_watch || []).some((x) => x.id === t.id)) : undefined,
    picks: out.picks ? out.picks.map((g) => { const m = job.s.matchups.find((x) => x.wk === Math.ceil(job.wk) && g.game === `${who(job.s.byId[x.h], x.wk)} vs ${who(job.s.byId[x.a], x.wk)}`);
      return m && { game: g.game, h: m.h, a: m.a, panel: g.panel.map((p) => ({ ...p, id: (teamFor(p.pick) || {}).id })) }; }).filter(Boolean) : undefined,
    // The check-ins carry each panelist's original pick (from the matchup's preview), not one the writer restates
    checkins: out.checkins ? out.checkins.map((g) => { const m = job.s.matchups.find((x) => x.wk === wk && g.game === `${who(job.s.byId[x.h], x.wk)} vs ${who(job.s.byId[x.a], x.wk)}`);
      const old = m && (((saved("preview", job.s.year).find((a) => a.wk === wk) || {}).picks || []).find((x) => x.h === m.h && x.a === m.a) || { panel: [] }).panel;
      return m && { game: g.game, h: m.h, a: m.a, panel: g.panel.map((p) => { const o = old.find((x) => x.panelist === p.panelist); return o && { ...p, pick: o.pick, id: o.id }; }).filter(Boolean) }; }).filter((g) => g && g.panel.length) : undefined,
    // What the preview saw, so Sunday's final word can say what changed
    chances: job.type === "preview" || job.type === "second" ? job.s.matchups.filter((m) => m.wk === Math.ceil(job.wk) && m.a).map((m) => ({ h: m.h, a: m.a, p: m.psimFixed ?? m.psim })) : undefined,
    starters: job.type === "preview" || job.type === "second" ? startersAt(job.s, Math.ceil(job.wk)) : undefined,
    tid: job.tid, place: job.place, n: job.type === "team" ? job.s.teams.length : undefined,
    card: out.card ? { ...out.card, team: who(job.s.byId[job.tid], job.wk), id: job.tid } : undefined,
    panel: out.panel ? out.panel.map((p) => ({ ...p, id: (teamFor(p.champion || p.last_place || "") || {}).id, ru: p.runner_up ? (teamFor(p.runner_up) || {}).id : undefined })) : undefined,
    stage: job.stage, grades: out.grades ? out.grades.map((x) => ({ ...x, id: (teamFor(x.team) || {}).id })) : undefined,
    cards: out.cards ? out.cards.map((x) => ({ ...x, id: (teamFor(x.team) || {}).id })) : undefined,
    power_rankings: out.power_rankings ? out.power_rankings.map((x) => ({ ...x, id: (teamFor(x.team) || {}).id })).sort((a, b) => a.rank - b.rank) : undefined,
    bios: out.bios ? Object.fromEntries(out.bios.map((b) => [(teamFor(b.team) || {}).id, b.bio]).filter(([id]) => id != null)) : undefined,
    // Cached input is billed separately (writes 1.25x, reads 0.1x), so keep those counts too
    model: res.model, usage: { input: res.usage.input_tokens, output: res.usage.output_tokens, cache_write: res.usage.cache_creation_input_tokens || 0, cache_read: res.usage.cache_read_input_tokens || 0 },
  };
}

// Bios: every fan and pundit account writes its own, once, from what it posts (its voice, its bits, its team), the way
// people personalize a profile, instead of one template for everyone. Saved to history/bios.json and served by build.js;
// one Sonnet call a run at most, for up to 16 accounts with 2+ posts that don't have one yet. Each also picks its own
// display-name emoji (or none), the random kind real accounts carry for some bit or web joke; older entries were just
// the bio, and get an emoji the next time without their bio changing
const BIOS = path.join(__dirname, "history", "bios.json");
async function writeBios(client) {
  const have = fs.existsSync(BIOS) ? JSON.parse(fs.readFileSync(BIOS, "utf8")) : {}, hk = (h) => String(h).replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  const arts = fs.existsSync(NEWS) ? fs.readdirSync(NEWS).filter((f) => f.endsWith(".json")).map((f) => { try { return JSON.parse(fs.readFileSync(path.join(NEWS, f), "utf8")); } catch { return null; } }).filter(Boolean) : [];
  require("./fans").mergeFans(arts); // one account per fan, as on the site
  // Accounts with a set bio on the site (GLSN, the panel, guests, namesakes) keep theirs
  const fixed = new Set([...STAFF, ...PANEL, ...GUESTS, ...Object.values(NAMESAKES), GLSN].map((x) => hk(x.handle)));
  const by = {};
  for (const a of arts) for (const p of a.social || []) { if (!["fan", "pundit"].includes(p.kind) || !p.handle) continue; const k = hk(p.handle); if (fixed.has(k)) continue;
    (by[k] = by[k] || { author: p.author, handle: p.handle, kind: p.kind, posts: [] }).posts.push(p.text); }
  const bioOf = (k) => (typeof have[k] === "string" ? have[k] : (have[k] || {}).bio), done = (k) => have[k] && typeof have[k] === "object" && "emoji" in have[k];
  const todo = Object.entries(by).filter(([k, u]) => !done(k) && u.posts.length >= 2).sort((a, b) => !!bioOf(a[0]) - !!bioOf(b[0]) || b[1].posts.length - a[1].posts.length).slice(0, 16);
  if (!todo.length) return;
  const accounts = todo.map(([k, u]) => ({ handle: u.handle, name: u.author, kind: u.kind, team: FAN_TEAM[k] || undefined, current_bio: bioOf(k), some_posts: u.posts.slice(-8) }));
  const schema = { type: "object", additionalProperties: false, required: ["bios"], properties: { bios: { type: "array", items: { type: "object", additionalProperties: false, required: ["handle", "bio", "emoji"], properties: { handle: str, bio: str, emoji: str } } } } };
  const res = await client.messages.create({ model: "claude-sonnet-5-5", max_tokens: 4000, system: SYSTEM, output_config: { effort: "low", format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: biosAsk(accounts) }],
  });
  if (res.stop_reason !== "end_turn") { console.log(`::warning::Bios: stopped (${res.stop_reason})`); return; }
  const out = JSON.parse(res.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
  let n = 0; for (const b of out.bios || []) { const k = hk(b.handle); if (!by[k] || done(k) || !(bioOf(k) || b.bio)) continue;
    have[k] = { bio: (bioOf(k) || b.bio).slice(0, 160), emoji: [...(b.emoji || "").replace(/[\w\s@#.,!?'"-]/g, "")].slice(0, 4).join("") }; n++; }
  fs.mkdirSync(path.dirname(BIOS), { recursive: true }); fs.writeFileSync(BIOS, JSON.stringify(have, null, 1));
  console.log(`::notice::Wrote ${n} account bios (${res.usage.input_tokens} in / ${res.usage.output_tokens} out tokens)`);
}

// The Report Cards page (2026 on): once every team's season review is out, their cards gathered into card-<year>, the
// page the season overview and News link to (each card links back to its review). Built here, no API call.
function cardIndex() {
  for (const z of D.seasons.filter((x) => x.done && x.year >= 2026)) {
    const f = path.join(NEWS, `card-${z.year}.json`); if (fs.existsSync(f)) continue;
    const reviews = saved("team", z.year).filter((a) => a.card); if (reviews.length < z.teams.length) continue;
    const last = reviews.reduce((a, b) => (b.created > a.created ? b : a)), byPlace = (a) => (z.byId[a.tid] || {}).final || 99;
    fs.mkdirSync(NEWS, { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ id: `card-${z.year}`, type: "card", year: z.year, wk: last.wk, by: "Morgans", created: last.created, place: 1, n: z.teams.length,
      title: `${z.year} Report Cards`, dek: "Every team's season grade, management verdict and sub-grades, from GLSN's team-by-team season reviews.", body: [], social: [],
      cards: reviews.sort((a, b) => byPlace(a) - byPlace(b)).map((a) => ({ ...a.card, review: a.id })) }, null, 1));
    console.log(`::notice::${z.year} Report Cards page put together from the team reviews`);
  }
}

// Run when called directly; live.js loads this file for the shared newsroom setup
if (require.main === module) (async () => {
  // Says whether each lore secret arrived (lengths only, never the contents)
  console.log(`::notice::Lore: LEAGUE_LORE ${(process.env.LEAGUE_LORE || "").trim().length} characters, LEAGUE_LORE_EXTRA ${LORE_EXTRA.length} characters`);
  // Luffy's grade so far (the Odds page's Report Card), every run
  try { const y = Math.max(...D.seasons.map((z) => z.year)), g = JSON.parse(require("./sitecode").run(`JSON.stringify(luffyFacts(${y}, 0))`));
    if (g) console.log(`::notice::Luffy's Report Card ${y}: ${g.season.games} games, picks ${g.season.luffy.picks_right}, Brier ${g.season.luffy.brier}${g.season.espn ? `; ESPN ${g.season.espn.picks_right}, Brier ${g.season.espn.brier}` : ""}`); } catch (e) { console.log(`::warning::Luffy's Report Card: ${e.message}`); }
  if (!DRY) cardIndex();
  const todo = pending();
  if (!todo.length) { console.log("News is up to date."); if (!DRY && process.env.ANTHROPIC_API_KEY && LORE) try { await writeBios(new Anthropic()); } catch (err) { console.log(`::warning::Bios: ${err.message}`); } return; }
  console.log(`${todo.length} stories to write: ${todo.map((j) => j.id).join(", ")}`);
  if (DRY) { for (const j of [todo[0], todo[todo.length - 1]]) console.log(`\n--- ${j.id} ---\n${JSON.stringify(j.facts(), null, 1).slice(0, 3000)}`); console.log(`\nSystem prompt:\n${SYSTEM}`); return; }
  if (!process.env.ANTHROPIC_API_KEY) { console.log("No ANTHROPIC_API_KEY set, skipping news."); return; }
  // Stories are permanent, so wait for the nicknames rather than write without them
  if (!LORE) { console.log("No LEAGUE_LORE secret set, skipping news until it is."); return; }
  const client = new Anthropic();
  fs.mkdirSync(NEWS, { recursive: true });
  // Failed tries per story (history/news_tries.json, saved by GitHub): after three, skip it until the file entry is removed
  const triesFile = path.join(__dirname, "history", "news_tries.json"), tries = fs.existsSync(triesFile) ? JSON.parse(fs.readFileSync(triesFile, "utf8")) : {};
  const saveTries = () => { if (process.env.GITHUB_ACTIONS === "true") { fs.mkdirSync(path.dirname(triesFile), { recursive: true }); fs.writeFileSync(triesFile, JSON.stringify(tries, null, 1)); } };
  for (const job of todo.filter((j) => (tries[j.id] || 0) >= 3)) console.log(`::warning::${job.id}: skipped after ${tries[job.id]} failed tries; delete it from history/news_tries.json to try again`);
  for (const job of todo.filter((j) => (tries[j.id] || 0) < 3).slice(0, MAX_PER_RUN)) {
    try {
      const art = await write(client, job);
      if (!art) { tries[job.id] = (tries[job.id] || 0) + 1; saveTries(); continue; }
      if (tries[job.id]) { delete tries[job.id]; saveTries(); }
      fs.writeFileSync(path.join(NEWS, `${job.id}.json`), JSON.stringify(art, null, 1));
      console.log(`${job.id}: "${art.title}" (${art.usage.input} in / ${art.usage.output} out tokens)`);
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) { console.log("The ANTHROPIC_API_KEY secret was rejected. Check it in GitHub settings."); process.exitCode = 1; return; }
      if (err instanceof Anthropic.RateLimitError) { console.log("Rate limited, will continue next run."); return; }
      if (err instanceof Anthropic.APIError) { console.log(`::warning::${job.id}: API error ${err.status}: ${err.message}`); continue; }
      // Anything else (a bug in one story's facts, a client error) skips that story, counted as a try, so the rest still get written
      console.log(`::warning::${job.id}: ${err.message}`); tries[job.id] = (tries[job.id] || 0) + 1; saveTries();
    }
  }
  cardIndex(); // the last team review may have just been written
  try { await writeBios(client); } catch (err) { console.log(`::warning::Bios: ${err.message}`); }
})();

module.exports = { REGULARS, STRAWHATS, trackNote, fieldStorylines, gameStorylines, threadPosts, stageOf, playoffGameFacts, playoffWeekFacts, bowlTitle, postseasonHistory, QUOTES, quoteTeam, missingStars, NAMESAKES, NAMESAKE_AWARD, awardRaces, D, S, SYSTEM, SOCIAL, PANEL, STAFF, GLSN, GUESTS, guestFor, LORE, NEWS, who, mgrAt, nameAt };
