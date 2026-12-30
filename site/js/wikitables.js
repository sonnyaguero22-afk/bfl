// ---------- Season views ----------
// ---------- Season overviews and Bowl pages, wiki style ----------
const bowlGame = (s) => s.matchups.find((m) => m.wk === bowlWeek(s) && m.tier === "WINNERS_BRACKET");
// The Bum Bowl: the consolation game whose loser finished last
const bumGame = (s) => { if (!s.done) return null; const n = s.teams.length, bw = bowlWeek(s), lo = (m) => (m.win === m.h ? m.a : m.h);
  return s.matchups.filter((m) => (m.wk === bw || m.wk === bw - 1) && m.tier === "LOSERS_CONSOLATION_LADDER" && m.win).find((m) => s.byId[lo(m)].final === n) || null; };
// The season's Bowl or Bum Bowl once its two teams are set, before it's played too (its page is a preview until ESPN closes the season)
const gameSet = (s, kind) => (!s ? null : s.done ? (kind === "bowl" ? bowlGame(s) : bumGame(s)) : s.matchups.find((m) => m.a && (playoffStage(s, m) || {}).kind === kind)) || null;
const gameLink = (kind, y, label) => `<button class="mlink" data-go="${kind}-${y}">${label}</button>`;
const bowlName = (y) => `Buckaroo Bowl ${roman(y - D.firstYear + 1)}`;
// One side of a game: each player's points over the game's weeks (two-week rounds add up)
function boxSide(s, m, id) {
  const per = {};
  for (const sp of s.spans(m.wk)) for (const e of (s.lineups[sp] || {})[id] || []) { const x = (per[e.n] = per[e.n] || { n: e.n, pos: e.pos, pts: 0, proj: 0, start: false }); x.pts += e.pts || 0; x.proj += e.proj || 0; if (e.slot !== "BN" && e.slot !== "IR") x.start = true; }
  const ord = ["QB", "RB", "WR", "TE", "K", "D/ST"];
  return Object.values(per).sort((a, b) => b.start - a.start || ord.indexOf(a.pos) - ord.indexOf(b.pos) || b.pts - a.pts);
}
// ---------- Wikitables and navboxes: the dense, data-heavy side of a real wiki article ----------
// Sonny wanted the wiki pages as dense as real Wikipedia: standings, game logs, leaders and coaching records in gridded
// tables (`wt`), and a navbox at the foot of each page linking its whole family of pages
const wt = (head, rows, o = {}) => !rows ? "" : `<div class="wtw"><table class="wt${o.cls ? ` ${o.cls}` : ""}">${o.cap ? `<caption>${o.cap}</caption>` : ""}${head ? `<thead>${head}</thead>` : ""}<tbody>${rows}</tbody></table></div>${o.note ? `<p class="note">${o.note}</p>` : ""}`;
const wtLeg = (xs) => `<div class="wtleg">${xs.map(([c, l]) => `<span><i class="${c}" style="background:${c === "W" ? "color-mix(in srgb, var(--win) 16%, transparent)" : c === "L" ? "color-mix(in srgb, var(--loss) 13%, transparent)" : c === "G" ? "color-mix(in srgb, var(--gold) 18%, transparent)" : "color-mix(in srgb, var(--ink) 7%, transparent)"}"></i>${l}</span>`).join("")}</div>`;
const navbox = (title, rows) => `<nav class="navbox" aria-label="${esc(title.replace(/<[^>]+>/g, ""))}"><div class="nbt">${title}</div>${rows.filter(([, xs]) => xs && xs.length).map(([lab, xs]) => `<div class="nbr"><b>${lab}</b><div>${xs.map((x) => `<span>${x}</span>`).join("")}</div></div>`).join("")}</nav>`;
const go_ = (to, label) => `<button class="mlink" data-go="${to}">${label}</button>`;
const mgrL = (k) => (k === "nomanager" ? `<span class="muted">No manager</span>` : go_(`mgr-${k}`, mgrName(k)));
const tmCell = (t, wk = 99) => `${badge(t, 1)} ${esc(nameAt(t, wk))}`;
const tmMgrs = (t) => (t.eras ? [...new Set(t.eras.map((e) => e.mgr))] : [t.mgr]);
const scoreStr = (a, b) => `${f1(a)}–${f1(b)}`;
// Every season's pages and every BFL season, at the foot of a season, game or award page
function seasonNav(y) {
  const s = S[y]; if (!s) return "";
  const tabs = TABS.filter(([k]) => k !== "playoffs" || hasPlayoffs(s)).map(([k, l]) => go_(`${y}-${k}`, l));
  const games = [gameSet(s, "bowl") && gameLink("bowl", y, bowlName(y)), gameSet(s, "bum") && gameLink("bum", y, `${y} Bum Bowl`)].filter(Boolean);
  const aw = seasonAwards(s), ma = seasonMgrAwards(s);
  return navbox(`${go_(`${y}`, `${y} Buckaroo Football League season`)}`, [
    ["Teams", s.standings.map((t) => `${esc(t.name)} <small class="muted">(${tmMgrs(t).filter((k) => k !== "nomanager").map((k) => go_(`mgr-${k}`, esc(D.managers[k].first))).join(", ")})</small>`)],
    ["Season", tabs], ["Games", games],
    ["Player awards", AWARDS.filter(([k]) => aw[k]).map(([k, e, nm]) => `${e} ${awLink(k, nm)}`)],
    ["Manager awards", MGR_AWARDS.filter(([k]) => ma[k]).map(([k, e, nm]) => `${e} ${awLink(k, nm)}`)],
    ["Seasons", years.filter((yy) => S[yy]).map((yy) => (yy === y ? `<b>${yy}</b>` : go_(`${yy}`, yy)))],
  ]);
}
// All of the league's pages: the foot of manager, player, award and record pages
function leagueNav() {
  const bowls = D.seasons.filter((s) => gameSet(s, "bowl")).map((s) => gameLink("bowl", s.year, roman(s.year - D.firstYear + 1)));
  return navbox(`Buckaroo Football League`, [
    ["Seasons", years.filter((y) => S[y]).map((y) => go_(`${y}`, y))], ["Buckaroo Bowls", bowls],
    ["Bum Bowls", D.seasons.filter((s) => gameSet(s, "bum")).map((s) => gameLink("bum", s.year, s.year))],
    ["Managers", PEOPLE.filter((k) => games.some((g) => g.mgr === k)).map((k) => go_(`mgr-${k}`, esc(D.managers[k].first)))],
    ["Player awards", AWARDS.map(([k, e, nm]) => `${e} ${awLink(k, nm)}`)], ["Manager awards", MGR_AWARDS.map(([k, e, nm]) => `${e} ${awLink(k, nm)}`)],
    ["Records", [go_("records", "Record Book"), go_("leaders", "League Leaders"), go_("h2h", "Head-to-Head"), go_("ratings", "Laboon"), go_("laughtale", "Laugh Tale")]],
  ]);
}

// ---------- Season article tables ----------
// Standings, like a Wikipedia season's: the regular season with the all-play record, luck and the final placing
function wtStandings(s) {
  const { rows } = asOf(s, null), n = s.teams.length, done = s.done, tie = rows.some((r) => r.tie);
  const body = rows.map((x, i) => { const t = x.t, g = x.w + x.l + x.tie, ap = x.apW + x.apL + x.apT;
    return `<tr class="${i === s.playoffTeams ? "sep" : ""}"><td class="n">${done ? t.seed || i + 1 : i + 1}</td><td>${markTag(s, t.id)}${tmCell(t, s.regWeeks)}</td><td>${tmMgrs(t).map(mgrL).join(" / ")}</td>
      <td class="n">${x.w}</td><td class="n">${x.l}</td>${tie ? `<td class="n">${x.tie}</td>` : ""}<td class="n">${pct(x.w, x.l, x.tie)}</td>
      <td class="n">${f2(x.pf)}</td><td class="n">${f2(x.pa)}</td><td class="n">${sgn(x.pf - x.pa, 1)}</td><td class="n">${g ? f1(x.pf / g) : "–"}</td>
      <td class="n">${x.apW}–${x.apL}${x.apT ? `–${x.apT}` : ""}</td><td class="n">${ap ? pct(x.apW, x.apL, x.apT) : "–"}</td><td class="n">${sgn(x.luck, 1)}</td><td class="n">${x.high}</td><td class="c">${x.streak}</td>
      ${done ? `<td class="c${t.final === 1 ? " G" : t.final === n ? " L" : ""}">${t.final === 1 ? "🏆 1st" : ord(t.final)}</td>` : ""}</tr>`; }).join("");
  return wt(`<tr><th rowspan="2">${done ? "Seed" : "#"}</th><th rowspan="2">Team</th><th rowspan="2">Manager</th><th colspan="${tie ? 4 : 3}">Record</th><th colspan="4">Points</th><th colspan="3">All-play</th><th rowspan="2" title="Weeks with the league's top score">High</th><th rowspan="2">Strk</th>${done ? `<th rowspan="2">Final</th>` : ""}</tr>
    <tr><th>W</th><th>L</th>${tie ? "<th>T</th>" : ""}<th>Pct</th><th>PF</th><th>PA</th><th>Diff</th><th>PF/G</th><th>Record</th><th>Pct</th><th title="Wins above what the all-play record expects">Luck</th></tr>`, body,
    { note: `Regular season only. The line marks the playoff cut (${s.playoffTeams} teams).${markKey(s, s.teams.map((t) => t.id))} All-play is each team's record had it played every other team every week; luck is actual wins minus the wins that record expects; high is weeks with the league's top score.` });
}
// Every team's game log, week by week, like a Wikipedia season's results grid (cell shading: win, loss; a playoff round is outlined in its stage)
function wtResults(s) {
  const wks = s.weeks.filter((w) => s.matchups.some((m) => m.wk === w && (m.win !== null || m.live)) || (s.byes || []).some((b) => b.wk === w));
  if (!wks.length) return "";
  const rows = s.standings.map((t) => `<tr><td>${tmCell(t, s.regWeeks)}</td>${wks.map((wk) => {
    const m = s.matchups.find((x) => x.wk === wk && (x.h === t.id || x.a === t.id)), bye = (s.byes || []).find((b) => b.wk === wk && b.h === t.id);
    if (!m || !m.a) return `<td class="c lo">${bye ? (bye.tier === "WINNERS_BRACKET" ? "Bye" : "–") : "–"}</td>`;
    const me = m.h === t.id, o = s.byId[me ? m.a : m.h], p = me ? m.hp : m.ap, q = me ? m.ap : m.hp, fin = m.win !== null && !m.live;
    const r = !fin ? "" : m.win === t.id ? "W" : m.win === 0 ? "T" : "L", st = playoffStage(s, m);
    const short = !st ? "" : st.kind === "bowl" ? "BB" : st.kind === "bum" ? "Bum" : st.kind === "winin" ? "W&amp;I" : st.kind !== "playoff" ? "Cons"
      : st.name === "Semifinal" ? "SF" : st.name === "Quarterfinal" ? "QF" : "WC";
    return `<td class="c ${r}${st && st.kind === "bowl" && r === "W" ? " G" : ""}" title="${esc(`${st ? st.name + ": " : ""}${nameAt(t, wk)} ${f1(p)}, ${nameAt(o, wk)} ${f1(q)}`)}">`
      + `${fin ? `<b>${r}</b> ` : ""}<span class="num">${f1(p)}</span><br><small class="muted">${o.abbrev ? esc(o.abbrev) : esc(o.name.slice(0, 4))}${st ? ` · ${short}` : ""}</small></td>`; }).join("")}`
    + `<td class="n"><b>${f1(sum(s.played.filter((m) => m.h === t.id || m.a === t.id), (m) => (m.h === t.id ? m.hp : m.ap)))}</b></td></tr>`).join("");
  return wt(`<tr><th>Team</th>${wks.map((wk) => `<th title="${wk > s.regWeeks ? "Postseason" : "Regular season"}">${wk > s.regWeeks ? `<span style="color:var(--gold)">${wk}</span>` : wk}</th>`).join("")}<th>Total</th></tr>`, rows,
    { note: `Each cell is that team's score and its opponent; postseason weeks are in gold (WC, QF, SF the playoff rounds, BB the Buckaroo Bowl, Cons the consolation ladder, Bum the Bum Bowl, W&amp;I a Win and In game). Hover a cell for the full score. Total counts every game, postseason included.` })
    + wtLeg([["W", "Win"], ["L", "Loss"], ["G", "Won the Buckaroo Bowl"]]);
}
// The postseason, round by round: winners bracket then the consolation ladder
function wtPostseason(s) {
  const ms = s.matchups.filter((m) => m.wk > s.regWeeks && m.a && m.tier && m.tier !== "NONE").sort((a, b) => (a.tier === "WINNERS_BRACKET" ? 0 : a.tier === "WINNERS_CONSOLATION_LADDER" ? 1 : 2) - (b.tier === "WINNERS_BRACKET" ? 0 : b.tier === "WINNERS_CONSOLATION_LADDER" ? 1 : 2) || a.wk - b.wk);
  if (!ms.length) return "";
  const byes = (s.byes || []).filter((b) => b.wk > s.regWeeks && b.tier === "WINNERS_BRACKET");
  const row = (m) => { const st = playoffStage(s, m) || { name: "Postseason" }, fin = m.win !== null && !m.live, w = fin && m.win ? s.byId[m.win] : s.byId[m.h], l = fin && m.win ? s.byId[m.win === m.h ? m.a : m.h] : s.byId[m.a];
    const ws = w.id === m.h ? m.hp : m.ap, ls = w.id === m.h ? m.ap : m.hp;
    return `<tr class="${st.kind === "bowl" ? "G" : ""}"><td>${st.kind === "bowl" || st.kind === "bum" ? gameLink(st.kind, s.year, st.name) : esc(st.name)}</td><td class="c">${s.spans(m.wk).join("–")}</td><td class="n">${w.seed || ""}</td><td>${fin ? "<b>" : ""}${tmCell(w, m.wk)}${fin ? "</b>" : ""}</td><td class="c num${fin || m.live ? "" : " lo"}">${fin ? scoreStr(ws, ls) : m.live ? `${f1(ws)}–${f1(ls)} <span class="pill live">Live</span>` : "vs"}</td><td class="n">${l.seed || ""}</td><td>${tmCell(l, m.wk)}</td></tr>`; };
  const over = ms.every((m) => m.win !== null && !m.live);
  return wt(`<tr><th>Round</th><th>NFL week</th><th>Seed</th><th>${over ? "Winner" : "Team"}</th><th>Score</th><th>Seed</th><th>${over ? "Loser" : "Team"}</th></tr>`,
    byes.map((b) => `<tr><td>Round 1</td><td class="c">${s.spans(b.wk).join("–")}</td><td class="n">${s.byId[b.h].seed || ""}</td><td>${tmCell(s.byId[b.h], b.wk)}</td><td class="c lo" colspan="3">First-round bye</td></tr>`).join("") + ms.map(row).join(""),
    { note: `${s.spans(bowlWeek(s)).length > 1 ? "Rounds over two NFL weeks are two-week totals. " : ""}See the ${go_(`${s.year}-playoffs`, "bracket")}.` });
}
// Statistical leaders, like a season article's: the top scorer at each position and the team marks
function wtLeaders(s) {
  const aw = seasonAwards(s), y = s.year;
  const cat = (lab, k) => { const a = aw[k]; if (!a) return ""; const t5 = a.top5 || [];
    return `<tr><th class="rh">${lab}</th><td>${posTag(a.p.pos)}${pn(a.p.n)}</td><td>${a.t ? tmCell(a.t) : ""}</td><td class="wrap">${esc(a.stat)}</td><td class="wrap muted">${t5.slice(1, 3).map((x) => `${pn(x.p.n)} ${x.sc}`).join(" · ")}</td></tr>`; };
  // Single-game highs from the lineups (single weeks)
  const perf = []; for (const p of PL) for (const w of p.weeks) if (w.y === y && w.start && w.fin) perf.push({ p, w });
  const hi = (pos) => perf.filter((x) => !pos || x.p.pos === pos).sort((a, b) => b.w.pts - a.w.pts)[0];
  const g1 = (lab, pos) => { const x = hi(pos); return x ? `<tr><th class="rh">${lab}</th><td>${posTag(x.p.pos)}${pn(x.p.n)}</td><td>${tmCell(x.w.t)}</td><td>${f1(x.w.pts)} in week ${x.w.wk}</td><td class="muted">${x.w.proj != null ? `projected ${f1(x.w.proj)}` : ""}</td></tr>` : ""; };
  const gs = games.filter((g) => g.year === y && g.span === 1), byPts = [...gs].sort((a, b) => b.pts - a.pts), mg = gs.filter((g) => g.won).map((g) => ({ ...g, d: g.pts - g.oppPts }));
  const T = (lab, g, v) => (g ? `<tr><th class="rh">${lab}</th><td colspan="2">${badge(g.tm, 1)} ${esc(g.nm)} <span class="muted">(${esc(D.managers[g.mgr].first)})</span></td><td>${v}</td><td class="muted">${g.wk ? `week ${g.wk} vs ${esc(g.oppNm)}` : ""}</td></tr>` : "");
  const tr = [...s.teams], st = streaks(y), longW = st.filter((x) => x.r === "W").sort((a, b) => b.len - a.len)[0], longL = st.filter((x) => x.r === "L").sort((a, b) => b.len - a.len)[0];
  const T2 = (lab, t, v) => (t ? `<tr><th class="rh">${lab}</th><td colspan="2">${tmCell(t)} <span class="muted">(${tmMgrs(t).map((k) => esc(D.managers[k].first)).join(", ")})</span></td><td colspan="2">${v}</td></tr>` : "");
  const ind = [cat("Points as a starter", "king"), cat("Quarterback", "nami"), cat("Running back", "sanji"), cat("Wide receiver", "zoro"), cat("Tight end", "franky"), cat("Kicker", "usopp"), cat("Defense", "jinbe"), cat("Rookie", "shanks"),
    cat("Pickup", "robin"), cat("Trade acquisition", "sunny"), cat("Bench points", "brook"), cat("Player of the Week", "karoo"), g1("Single game"), g1("Single game, QB", "QB"), g1("Single game, RB", "RB"), g1("Single game, WR", "WR"), g1("Single game, TE", "TE")].join("");
  const tm = [T2("Most points for", tr.sort((a, b) => b.pf - a.pf)[0], f2(tr[0].pf)), T2("Fewest points against", [...s.teams].sort((a, b) => a.pa - b.pa)[0], f2([...s.teams].sort((a, b) => a.pa - b.pa)[0].pa)),
    T("Highest score", byPts[0], f2(byPts[0] ? byPts[0].pts : 0)), T("Lowest score", byPts[byPts.length - 1], f2(byPts.length ? byPts[byPts.length - 1].pts : 0)),
    ((g) => T("Largest margin", g, g ? `${f2(g.d)} (${scoreStr(g.pts, g.oppPts)})` : ""))(mg.sort((a, b) => b.d - a.d)[0]), ((g) => T("Closest game", g, g ? `${f2(g.d)} (${scoreStr(g.pts, g.oppPts)})` : ""))([...mg].sort((a, b) => a.d - b.d)[0]),
    longW ? `<tr><th class="rh">Longest winning streak</th><td colspan="2">${mgrL(longW.mgr)}</td><td>${longW.len}</td><td class="muted">weeks ${longW.from.wk}–${longW.to.wk}${longW.active ? " (active)" : ""}</td></tr>` : "",
    longL ? `<tr><th class="rh">Longest losing streak</th><td colspan="2">${mgrL(longL.mgr)}</td><td>${longL.len}</td><td class="muted">weeks ${longL.from.wk}–${longL.to.wk}${longL.active ? " (active)" : ""}</td></tr>` : "",
    T2("Most adds", [...s.teams].sort((a, b) => (b.adds || 0) - (a.adds || 0))[0], [...s.teams].sort((a, b) => (b.adds || 0) - (a.adds || 0))[0].adds || 0)].join("");
  return `<div class="wtcols" style="grid-template-columns:1fr">${wt(`<tr><th>Category</th><th>Player</th><th>Team</th><th>Total</th><th>Next</th></tr>`, ind, { cap: "Individual" })}${wt(`<tr><th>Category</th><th colspan="2">Team</th><th>Total</th><th></th></tr>`, tm, { cap: "Team" })}</div>`;
}
// Every award that season in one table, players then managers
function wtAwards(s) {
  const aw = seasonAwards(s), ma = seasonMgrAwards(s);
  const p = AWARDS.filter(([k]) => aw[k]).map(([k, e, nm, cat]) => `<tr><td>${e} ${awLink(k, nm)}</td><td class="muted">${esc(cat)}</td><td>${posTag(aw[k].p.pos)}${pn(aw[k].p.n)}</td><td>${aw[k].t ? tmCell(aw[k].t) : ""}</td><td class="wrap">${esc(aw[k].stat)}</td></tr>`).join("");
  const m = MGR_AWARDS.filter(([k]) => ma[k]).map(([k, e, nm, cat]) => `<tr><td>${e} ${awLink(k, nm)}</td><td class="muted">${esc(cat)}</td><td colspan="2">${ma[k].ks.map(mgrL).join(", ")}</td><td class="wrap">${esc(ma[k].stat)}</td></tr>`).join("");
  return wt(`<tr><th>Award</th><th>For</th><th>Winner</th><th>Team</th><th>Statistics</th></tr>`, p, { cap: "Player awards" }) + wt(`<tr><th>Award</th><th>For</th><th colspan="2">Winner</th><th>Statistics</th></tr>`, m, { cap: "Manager awards" });
}
// Each week's honors: Karoo's Player of the Week, Rayleigh's Manager of the Week, the high and low scores
function wtWeekly(s) {
  const kw = karooWeeks(s), mw = mowWeeks(s), y = s.year;
  const wks = [...new Set([...kw.map((x) => x.mp), ...mw.map((x) => x.wk)])].sort((a, b) => a - b);
  if (!wks.length) return "";
  const rows = wks.map((wk) => { const k = kw.filter((x) => x.mp === wk), m = mw.filter((x) => x.wk === wk);
    const gs = games.filter((g) => g.year === y && g.span === 1 && s.spans(g.wk)[0] === wk), lo = [...gs].sort((a, b) => a.pts - b.pts)[0], mp = s.sp2mp[wk] ?? wk;
    return `<tr class="${mp > s.regWeeks ? "" : ""}"><td class="c">${wk}${mp > s.regWeeks ? ` <small class="muted">post</small>` : ""}</td><td>${k.map((x) => `${posTag(x.p.pos)}${pn(x.p.n)}`).join("<br>")}</td><td>${k.map((x) => esc(x.t.name)).join("<br>")}</td><td class="n">${k.length ? f1(k[0].pts) : ""}</td>
      <td>${m.map((x) => mgrL(x.k)).join("<br>")}</td><td class="n">${m.length ? f2(m[0].p) : `<span class="muted">–</span>`}</td><td>${lo ? `${esc(lo.nm)} <span class="muted">(${esc(D.managers[lo.mgr].first)})</span>` : ""}</td><td class="n">${lo ? f2(lo.pts) : ""}</td></tr>`; }).join("");
  return wt(`<tr><th rowspan="2">Week</th><th colspan="3">🦆 ${awLink("karoo", "Karoo's Player of the Week")}</th><th colspan="2">🫧 ${awLink("rayleigh", "Rayleigh's Manager of the Week")}</th><th colspan="2">Low score</th></tr><tr><th>Player</th><th>Team</th><th>Pts</th><th>Manager</th><th>Pts</th><th>Team</th><th>Pts</th></tr>`, rows,
    { note: "NFL weeks. Rayleigh's Manager of the Week is regular season only; two-week playoff rounds are split by NFL week for Karoo." });
}
// The draft's first round (or two), with what each pick scored as a starter for the team that drafted him
function wtDraft(s) {
  const n = s.teams.length, picks = s.draft.filter((d) => d.rd <= 2);
  if (!picks.length) return "";
  const forT = (nm, tid) => { const p = P[slug(nm)]; if (!p) return [0, 0]; const ws = p.weeks.filter((w) => w.y === s.year && w.start && w.fin && w.t.id === tid); return [ws.length, sum(ws, (w) => w.pts)]; };
  // Where his total points ranked at his position that season (all teams, as a starter)
  const posRank = {}; for (const pos of new Set(picks.map((d) => d.pos))) PL.filter((p) => p.pos === pos).map((p) => ({ p, v: sum(p.weeks.filter((w) => w.y === s.year && w.start && w.fin), (w) => w.pts) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).forEach((x, i) => (posRank[x.p.k] = i + 1));
  const rows = picks.map((d) => { const [st, pts] = forT(d.n, d.tm), t = s.byId[d.tm], r = posRank[slug(d.n)];
    return `<tr class="${d.rd === 2 && d.rp === 1 ? "sep" : ""}"><td class="n">${d.pk}</td><td class="c">${d.rd}.${String(d.rp).padStart(2, "0")}</td><td>${tmCell(t, 1)}</td><td>${posTag(d.pos)}${pn(d.n)}</td><td class="c">${esc(d.pro)}</td><td class="n">${st}</td><td class="n">${f1(pts)}</td><td class="n">${r ? `${d.pos}${r}` : "–"}</td></tr>`; }).join("");
  return wt(`<tr><th>Pick</th><th>Rd.Pk</th><th>Team</th><th>Player</th><th>NFL</th><th>Starts</th><th>Pts</th><th title="His points as a starter, ranked among every player at his position that season">Pos rank</th></tr>`, rows,
    { note: `The first two rounds. Starts and points are for the team that drafted him; position rank counts every team's starters. The full draft is on the ${go_(`${s.year}-draft`, "draft board")}.` });
}
// Every trade, and each team's moves
function wtTransactions(s) {
  const trades = s.trades.map((tr) => { const [a, b] = tr.teams.map((id) => s.byId[id]);
    const got = (t) => (tr.got[t.id] || []).map((x) => { const [n, pos] = x.split("|"); return `${posTag(pos)}${pn(n)}`; }).join("<br>");
    return `<tr><td class="c">${tr.wk}</td><td>${tmCell(a, tr.wk)}</td><td class="wrap">${got(a)}</td><td>${tmCell(b, tr.wk)}</td><td class="wrap">${got(b)}</td></tr>`; }).join("");
  const per = s.standings.map((t) => { const ms = s.moves.filter((m) => m.tm === t.id), adds = sum(ms, (m) => m.add.length), drops = sum(ms, (m) => m.drop.length), faab = sum(ms, (m) => m.bid || 0), tr = s.trades.filter((x) => x.teams.includes(t.id)).length;
    const pk = PICKUPS.filter((x) => x.y === s.year && x.t.id === t.id), best = [...pk].sort((a, b) => b.pts - a.pts)[0];
    return `<tr><td>${tmCell(t)}</td><td class="n">${adds}</td><td class="n">${drops}</td><td class="n">${faab ? `$${faab}` : "–"}</td><td class="n">${tr}</td><td class="n">${f1(sum(pk, (x) => x.pts))}</td><td>${best ? `${posTag(best.p.pos)}${pn(best.p.n)} <span class="muted">${f1(best.pts)}</span>` : "–"}</td></tr>`; }).join("");
  return (trades ? wt(`<tr><th>Week</th><th>Team</th><th>Received</th><th>Team</th><th>Received</th></tr>`, trades, { cap: "Trades" }) : `<p>No trades were made.</p>`)
    + wt(`<tr><th>Team</th><th>Adds</th><th>Drops</th><th>FAAB</th><th>Trades</th><th title="Points as a starter from pickups with 3+ starts">Pickup pts</th><th>Best pickup</th></tr>`, per, { cap: "Moves by team", note: `Pickup points count players nobody drafted that season, as starters for the team that picked them up (3+ starts). Every move is under ${go_(`${s.year}-moves`, "Adds &amp; Drops")}.` });
}
function seasonOverview(s) {
  const y = s.year, n = s.teams.length, ref = refMaker(), named = new Set(), own = (t) => (named.has(t.id) ? teamThe(t.name) : (named.add(t.id), ownTeamFull(t, s.regWeeks, ref)));
  const champ = s.done && s.teams.find((t) => t.final === 1), last = s.done && s.teams.find((t) => t.final === n), top = s.teams.find((t) => t.seed === 1) || s.standings[0];
  const bg = s.done && bowlGame(s), bum = s.done && bumGame(s), runner = bg && s.byId[bg.win === bg.h ? bg.a : bg.h];
  const sc = (m, w) => (m.win === m.h ? `${f1(m.hp)}–${f1(m.ap)}` : `${f1(m.ap)}–${f1(m.hp)}`);
  const mostPf = [...s.teams].sort((a, b) => b.pf - a.pf)[0];
  const weeks = s.played.filter((m) => m.a && s.spans(m.wk).length === 1).flatMap((m) => [{ t: s.byId[m.h], p: m.hp, wk: m.wk }, { t: s.byId[m.a], p: m.ap, wk: m.wk }]);
  const hi = [...weeks].sort((a, b) => b.p - a.p)[0], lo = [...weeks].sort((a, b) => a.p - b.p)[0];
  const aw = seasonAwards(s), ma = seasonMgrAwards(s);
  // Lead
  let lead = `<p>The <b>${y} Buckaroo Football League season</b> was the league's ${nth(y - D.firstYear + 1)} season, with ${count(n)} teams playing a ${s.regWeeks}-week regular season${s.done ? ` and a ${s.playoffTeams}-team playoff` : ""}.`;
  if (s.done && champ) lead += ` ${own(champ)} won ${gameLink("bowl", y, bowlName(y))}${runner && bg ? `, beating ${own(runner)} ${sc(bg)}` : ""}.${last ? ` ${cap1(own(last))} finished last${bum ? `, losing the ${gameLink("bum", y, "Bum Bowl")}` : ""}.` : ""}</p>`;
  else { const o = s.odds, fav = o && [...s.teams].sort((a, b) => o.t[b.id].c[o.t[b.id].c.length - 1] - o.t[a.id].c[o.t[a.id].c.length - 1])[0];
    const lead0 = s.standings[0]; lead += ` Through week ${Math.max(0, ...s.played.filter((m) => m.wk <= s.regWeeks).map((m) => m.wk))}, ${own(lead0)} ${lead0.final ? "" : "leads"} the standings at ${lead0.w}–${lead0.l}${fav ? `, and <button class="mlink" data-go="odds">Luffy</button> makes ${fav === lead0 ? "them" : own(fav)} the title favorite at ${pct1(o.t[fav.id].c[o.t[fav.id].c.length - 1])}` : ""}.</p>`; }
  // Regular season
  const reg = `<h3 class="wikisub">Regular Season</h3><p>${cap1(own(top))} ${s.done ? `earned the No. 1 seed at ${top.w}–${top.l}` : `sits first at ${top.w}–${top.l}`}${mostPf !== top ? `, while ${own(mostPf)} scored the most points (${f1(mostPf.pf)})` : `, and also scored the most points (${f1(mostPf.pf)})`}. ${hi ? `The highest single week was ${f1(hi.p)} by ${own(hi.t)} in week ${hi.wk}; the lowest was ${f1(lo.p)} by ${own(lo.t)} in week ${lo.wk}.` : ""} ${s.trades.length ? `Managers made ${count(s.trades.length)} trade${s.trades.length === 1 ? "" : "s"}${s.done ? "" : " so far"}.` : "No trades were made."}</p>`;
  // Playoffs
  let po = "";
  if (s.done && bg) { const semis = s.matchups.filter((m) => m.wk === bowlWeek(s) - 1 && m.tier === "WINNERS_BRACKET" && m.win);
    po = `<h3 class="wikisub">Playoffs</h3><p>${cap1(semis.map((m) => `${own(s.byId[m.win])} beat ${own(s.byId[m.win === m.h ? m.a : m.h])} ${sc(m)}`).join("; "))}${semis.length ? ". " : ""}In ${gameLink("bowl", y, bowlName(y))}, ${own(champ)} beat ${own(runner)} ${sc(bg)}${s.spans(bg.wk).length > 1 ? " over two weeks" : ""}.${bum ? ` In the ${gameLink("bum", y, "Bum Bowl")}, ${own(s.byId[bum.win])} sent ${own(last)} to last place, ${sc(bum)}.` : ""}</p>`; }
  // Awards
  const awl = AWARDS.filter(([k]) => aw[k]).slice(0, 4).map(([k]) => `${theAw(k)} went to ${pn(aw[k].p.n)}`), mwl = MGR_AWARDS.filter(([k]) => ma[k]).slice(0, 3).map(([k]) => `${theAw(k)} to ${ref(ma[k].ks[0])}`);
  const awards = awl.length ? `<h3 class="wikisub">Awards</h3><p>${cap1(andList(awl))}${s.done ? "" : " so far"}; among the managers, ${andList(mwl)}. <button class="mlink" data-awyear="${y}" data-go="awards">See every ${y} award</button>.${(D.decks || []).includes(y) ? ` 🎤 <a class="mlink" href="decks/awards-${y}.pptx" download>Download the awards ceremony slides</a> <span class="muted">(opens in Google Slides)</span>.` : ""}</p>` : "";
  const review = ALL_NEWS.find((a) => a.id === `review-${y}`);
  const rv = review ? `<h3 class="wikisub">Season Review</h3><p><button class="mlink" data-go="news-${review.id}">“${esc(review.title)}”</button> <span class="muted">· ${esc(review.dek)}</span></p>` : "";
  // The postseason report card, a week after the Bowl: every team's grade at a glance, linking to the full card
  const card = ALL_NEWS.find((a) => a.id === `card-${y}`);
  // The end-of-season run (2026 on): regular season review, the two previews, and a season review per team
  const story = (id) => ALL_NEWS.find((a) => a.id === id), ln = (a) => `<button class="mlink" data-go="news-${a.id}">“${esc(a.title)}”</button>`;
  const rsr = story(`regseason-${y}-reg`), pp = story(`playoffs-${y}-bracket`), lp = story(`ladder-${y}-bracket`);
  const teamRv = ALL_NEWS.filter((a) => a.type === "team" && a.year === y).sort((a, b) => (a.place || 99) - (b.place || 99));
  const run = rsr || pp || lp || teamRv.length ? `<h3 class="wikisub">Coverage</h3><ul>${[rsr && `<li>Regular season review: ${ln(rsr)}</li>`, pp && `<li>Playoff preview: ${ln(pp)}</li>`, lp && `<li>Bum Bowl preview: ${ln(lp)}</li>`].filter(Boolean).join("")}${teamRv.length ? `<li>Team by team: ${teamRv.map((a) => `<button class="mlink" data-go="news-${a.id}">${esc((s.byId[a.tid] || {}).name || "")}</button>${a.card ? ` <span class="muted">${esc(a.card.grade)}</span>` : ""}`).join(" · ")}</li>` : ""}</ul>` : "";
  const rc = card && card.cards ? `<h3 class="wikisub">Report Card</h3><p><button class="mlink" data-go="news-${card.id}">“${esc(card.title)}”</button> <span class="muted">· ${card.cards.map((c) => `${esc((s.byId[c.id] || {}).name || c.team)} ${esc(c.grade)}`).join(" · ")}</span></p>` : "";
  const row = (a, v) => (v ? `<tr><th>${a}</th><td>${v}</td></tr>` : "");
  const info = `<aside class="infobox box"><div class="ibhead">${y} season</div><div class="ibsub">Buckaroo Football League</div><table>
    ${row("Teams", n)}${row("Regular season", `${s.regWeeks} weeks`)}${row("Playoff teams", s.playoffTeams)}
    ${s.done ? `<tr><th colspan="2" class="ibsec">Results</th></tr>${row("Champion", champ ? `${badge(champ, 1)} ${esc(champ.name)} <span class="muted">(${mgrName(champ.mgr)})</span>` : "")}${row("Runner-up", runner ? `${esc(runner.name)} <span class="muted">(${mgrName(runner.mgr)})</span>` : "")}${row("Last place", last ? `${esc(last.name)} <span class="muted">(${mgrName(last.mgr)})</span>` : "")}${row("Title game", gameLink("bowl", y, bowlName(y)))}` : ""}
    <tr><th colspan="2" class="ibsec">Season</th></tr>${row(s.done ? "No. 1 seed" : "Leader", `${esc(top.name)} <span class="muted">(${top.w}–${top.l})</span>`)}${row("Most points", `${esc(mostPf.name)} <span class="muted">(${f1(mostPf.pf)})</span>`)}${row(awInfo("king").e + " Pirate King", aw.king ? pn(aw.king.p.n) : "")}${row("Trades", s.trades.length)}
  </table>${succession("season", y)}</aside>`;
  // Streaks and records: the season's notes (seasonNotes), what's still in play marked
  // Streaks and records as prose: the teams' and managers' first, then each player's notes in one go (named once)
  const notes = seasonNotes(s).slice(0, 14), teamN = notes.filter((x) => !x.p), byP = new Map();
  for (const x of notes.filter((x) => x.p)) byP.set(x.p, [...(byP.get(x.p) || []), x]);
  // After the full name, his last name (Sonny: "Gibbs also..." reads naturally); defenses keep "It"
  const prose = [...byP].map(([q, xs]) => notesProse(xs, pn(q.n), q.pos === "D/ST" ? "It" : esc(q.n.replace(/\s+(Jr\.|Sr\.|II|III|IV)$/, "").split(" ").slice(-1)[0])));
  const nts = notes.length ? `<h3 class="wikisub">Streaks and Records</h3>${teamN.length ? `<p>${teamN.map((x) => x.html).join(" ")}</p>` : ""}${prose.filter(Boolean).length ? `<p>${prose.filter(Boolean).join(" ")}</p>` : ""}` : "";
  // The dense part, like a real season article: standings, the results grid, the postseason, leaders, awards, weekly honors, the draft and transactions
  const H = (t) => `<h3 class="wikisub">${t}</h3>`;
  const dense = `${H("Standings")}${wtStandings(s)}${H("Results")}${wtResults(s)}`;
  const poT = wtPostseason(s), poSec = po ? po + poT : poT ? H("Playoffs") + poT : "";
  const more = `${H("Statistical Leaders")}${wtLeaders(s)}`, awT = awards ? awards + wtAwards(s) : "";
  const tail = `${wtWeekly(s) ? H("Weekly Honors") + wtWeekly(s) : ""}${wtDraft(s) ? H("Draft") + wtDraft(s) : ""}${H("Transactions")}${wtTransactions(s)}`;
  return `<div class="wiki"><article class="wikimain">${lead}${info.replace('class="infobox box"', 'class="infobox box ibm-only"')}${reg}${dense}${poSec}${more}${awT}${tail}${nts}${rv}${rc}${run}${seasonNav(y)}</article>${info.replace('class="infobox box"', 'class="infobox box ibd-only"')}</div>`;
}
const cap1 = (x) => x.replace(/^(<[^>]+>)?(\w)/, (m0, tag, c) => (tag || "") + c.toUpperCase());
// "Preceded by / Succeeded by", like the box at the foot of a Wikipedia article
function succession(kind, y) {
  const has = (yy) => S[yy] && (kind === "season" || gameSet(S[yy], kind)), prev = has(y - 1) ? y - 1 : null, next = has(y + 1) ? y + 1 : null;
  const go = (yy) => (kind === "season" ? `<button class="mlink" data-go="${yy}">${yy}</button>` : gameLink(kind, yy, kind === "bowl" ? bowlName(yy) : `${yy} Bum Bowl`));
  return prev || next ? `<div class="succ"><span>${prev ? `← ${go(prev)}` : ""}</span><span>${next ? `${go(next)} →` : ""}</span></div>` : "";
}
// The champion's roster on its Bowl page, like a Super Bowl article's: every player who earned a ring, by position,
// with how he got there, his starts and points for the champion that season and what he scored in the Bowl
function champRoster(s, c) {
  const y = s.year, bowl = s.spans(bowlWeek(s)), ORDER = ["QB", "RB", "WR", "TE", "K", "D/ST"], PLURAL = { QB: "Quarterbacks", RB: "Running backs", WR: "Wide receivers", TE: "Tight ends", K: "Kickers", "D/ST": "Defenses" };
  const how = (e) => (!e ? "" : e.type === "draft" ? `Draft, round ${e.rd}` : e.type === "trade" ? `Trade, week ${Math.ceil(e.wk)}` : `Waivers, week ${Math.ceil(e.wk)}`);
  const rows = PL.filter((p) => ringsOf(p).some((r) => r.y === y)).map((p) => { const ws = p.weeks.filter((w) => w.y === y && w.t.id === c.id && w.start && w.fin);
    return { p, n: ws.length, pts: sum(ws, (w) => w.pts), bowl: ws.filter((w) => bowl.includes(w.wk)), e: p.ev.find((e) => e.y === y && e.t && e.t.id === c.id) }; })
    .sort((a, b) => ORDER.indexOf(a.p.pos) - ORDER.indexOf(b.p.pos) || b.pts - a.pts);
  if (!rows.length) return "";
  const body = ORDER.filter((pos) => rows.some((r) => r.p.pos === pos)).map((pos) => `<tr class="rgroup"><th colspan="5">${PLURAL[pos]}</th></tr>${rows.filter((r) => r.p.pos === pos).map((r) =>
    `<tr><td><span class="lwho">${posTag(r.p.pos)}${pn(r.p.n)}</span></td><td class="muted acq">${how(r.e)}</td><td class="n">${r.n}</td><td class="n">${f1(r.pts)}</td><td class="n">${r.bowl.length ? f1(sum(r.bowl, (w) => w.pts)) : `<span class="muted">–</span>`}</td></tr>`).join("")}`).join("");
  return `<h3 class="wikisub">Championship Roster</h3><p>${rows.length} players earned a ring with ${esc(nameAt(c, s.regWeeks))} in ${y}. A ring goes to a player with three or more starts for the champion that season, or a start in one of its playoff games; kickers and defenses need a start in the Bowl or half the regular season.</p>
  <div class="box scroll"><table class="compact roster"><thead><tr><th>Player</th><th class="acq">Acquired</th><th class="n">Starts</th><th class="n">Points</th><th class="n">Bowl</th></tr></thead><tbody>${body}</tbody></table></div>
  <p class="note">Starts and points are for ${esc(nameAt(c, s.regWeeks))} that season, playoffs included. Bowl is what he scored in the Buckaroo Bowl.</p>`;
}
// ---------- Bowl and award article tables ----------
// Starting lineups side by side, like a Super Bowl article's
function wtLineups(s, m, W, L) {
  const side = (t) => boxSide(s, m, t.id).filter((r) => r.start), a = side(W), b = side(L), ORD = ["QB", "RB", "WR", "TE", "K", "D/ST"];
  const rows = ORD.flatMap((pos) => { const x = a.filter((r) => r.pos === pos), y = b.filter((r) => r.pos === pos), n = Math.max(x.length, y.length);
    return Array.from({ length: n }, (_, i) => `<tr><td>${x[i] ? pn(x[i].n) : ""}</td><td class="n">${x[i] ? f1(x[i].pts) : ""}</td><td class="c">${posTag(pos)}</td><td class="n">${y[i] ? f1(y[i].pts) : ""}</td><td>${y[i] ? pn(y[i].n) : ""}</td></tr>`); }).join("");
  return wt(`<tr><th colspan="2">${tmCell(W, m.wk)}</th><th>Pos</th><th colspan="2">${tmCell(L, m.wk)}</th></tr>`, rows, { note: "Starters only, grouped by position (flex players under their own position)." });
}
// Statistical comparison of the two teams in one game
function wtCompare(s, m, W, L) {
  const st = (t) => { const rows = boxSide(s, m, t.id), sts = rows.filter((r) => r.start), es = s.spans(m.wk).flatMap((sp) => (s.lineups[sp] || {})[t.id] || []);
    const best = s.spans(m.wk).reduce((a, sp) => a + bestLineup((s.lineups[sp] || {})[t.id] || []), 0), pts = t.id === m.h ? m.hp : m.ap, top = [...sts].sort((x, y) => y.pts - x.pts)[0];
    const reg = games.filter((g) => g.year === s.year && g.tm.id === t.id && !g.po), w = reg.filter((g) => g.won).length;
    return { pts, proj: sum(sts, (r) => r.proj), bench: sum(rows.filter((r) => !r.start), (r) => r.pts), best, eff: best ? (100 * pts) / best : 0, top, t20: sts.filter((r) => r.pts >= 20).length, zero: sts.filter((r) => r.pts <= 0).length, rec: `${w}–${reg.length - w}`, pf: sum(reg, (g) => g.pts) / (reg.length || 1), seed: t.seed }; };
  const a = st(W), b = st(L), R = (lab, x, y, f = (v) => v, better = null) => `<tr><th class="rh">${lab}</th><td class="n${better === null ? "" : better(x, y) ? " W" : ""}">${f(x)}</td><td class="n${better === null ? "" : better(y, x) ? " W" : ""}">${f(y)}</td></tr>`;
  const hi = (x, y) => x > y, lo = (x, y) => x < y;
  return wt(`<tr><th>Statistic</th><th>${esc(nameAt(W, m.wk))}</th><th>${esc(nameAt(L, m.wk))}</th></tr>`, [
    R("Seed", a.seed || "–", b.seed || "–"), R("Regular-season record", a.rec, b.rec), R("Regular-season points per game", a.pf, b.pf, f1, hi),
    R("Points", a.pts, b.pts, f2, hi), R("Projected (starters)", a.proj, b.proj, f1), R("Beat the projection by", a.pts - a.proj, b.pts - b.proj, (v) => sgn(v, 1), hi),
    R("Best possible lineup", a.best, b.best, f1), R("Lineup efficiency", a.eff, b.eff, (v) => `${f1(v)}%`, hi), R("Bench points", a.bench, b.bench, f1),
    `<tr><th class="rh">Top scorer</th><td>${a.top ? `${pn(a.top.n)} ${f1(a.top.pts)}` : "–"}</td><td>${b.top ? `${pn(b.top.n)} ${f1(b.top.pts)}` : "–"}</td></tr>`,
    R("Starters with 20+", a.t20, b.t20, (v) => v, hi), R("Starters at zero or below", a.zero, b.zero, (v) => v, lo)].join(""));
}
// Each finalist's road: its regular season, then every postseason game before this one
function wtRoad(s, m, W, L) {
  const road = (t) => { const rec = games.filter((g) => g.year === s.year && g.tm.id === t.id && !g.po), w = rec.filter((g) => g.won).length;
    const po = games.filter((g) => g.year === s.year && g.tm.id === t.id && g.po && g.wk < m.wk), bye = (s.byes || []).filter((b) => b.h === t.id && b.wk > s.regWeeks && b.wk < m.wk);
    return [`<tr><td>Regular season</td><td colspan="2">${w}–${rec.length - w}, ${t.seed ? `No. ${t.seed} seed` : "unseeded"}</td></tr>`,
      ...bye.map((b) => `<tr><td>${b.tier === "WINNERS_BRACKET" ? "Round 1" : "Consolation"}</td><td colspan="2" class="lo">Bye</td></tr>`),
      ...po.map((g) => { const st = playoffStage(s, s.matchups.find((x) => x.wk === g.wk && (x.h === t.id || x.a === t.id))) || { name: "Postseason" };
        return `<tr><td>${esc(st.name)}</td><td>${g.won ? "W" : "L"} vs ${badge(g.opp, 1)}${esc(g.oppNm)}</td><td class="c num ${g.won ? "W" : "L"}">${scoreStr(g.pts, g.oppPts)}</td></tr>`; })].join(""); };
  return `<div class="wtcols">${wt(`<tr><th colspan="3">${tmCell(W, m.wk)}</th></tr>`, road(W))}${wt(`<tr><th colspan="3">${tmCell(L, m.wk)}</th></tr>`, road(L))}</div>`;
}
// Every Buckaroo Bowl (or Bum Bowl), like a list of Super Bowl champions
function wtAllBowls(kind, cur) {
  const rows = D.seasons.map((z) => { const m = gameSet(z, kind); if (!m) return "";
    // Set but not final: the two teams, no result yet
    if (!z.done) return `<tr class="${z.year === cur ? "G" : ""}"><td>${gameLink(kind, z.year, kind === "bowl" ? roman(z.year - D.firstYear + 1) : z.year)}</td><td>${go_(`${z.year}`, z.year)}</td><td colspan="${kind === "bowl" ? 5 : 4}">${[m.h, m.a].map((id) => `${tmCell(z.byId[id], m.wk)} <span class="muted">(${esc(D.managers[mgrAt(z.byId[id], m.wk)].first)})</span>`).join(" vs ")} <span class="muted">· ${gamePhase(m) === "pre" ? "upcoming" : gamePhase(m) === "on" ? "in progress" : `${scoreStr(m.hp, m.ap)}`}</span></td></tr>`;
    const w = z.byId[m.win], l = z.byId[m.win === m.h ? m.a : m.h], ws = m.win === m.h ? m.hp : m.ap, ls = m.win === m.h ? m.ap : m.hp, op = kind === "bowl" ? seasonAwards(z).onepiece : null;
    return `<tr class="${z.year === cur ? "G" : ""}"><td>${gameLink(kind, z.year, kind === "bowl" ? roman(z.year - D.firstYear + 1) : z.year)}</td><td>${go_(`${z.year}`, z.year)}</td><td>${tmCell(w, m.wk)} <span class="muted">(${esc(D.managers[mgrAt(w, m.wk)].first)})</span></td><td class="c num">${scoreStr(ws, ls)}</td><td>${tmCell(l, m.wk)} <span class="muted">(${esc(D.managers[mgrAt(l, m.wk)].first)})</span></td><td class="n">${f1(ws - ls)}</td>${kind === "bowl" ? `<td>${op ? `${posTag(op.p.pos)}${pn(op.p.n)}` : "–"}</td>` : ""}</tr>`; }).join("");
  return wt(`<tr><th>${kind === "bowl" ? "Bowl" : "Game"}</th><th>Season</th><th>${kind === "bowl" ? "Champion" : "Winner"}</th><th>Score</th><th>${kind === "bowl" ? "Runner-up" : "Last place"}</th><th>Margin</th>${kind === "bowl" ? `<th>💎 The One Piece</th>` : ""}</tr>`, rows);
}
// An award's multiple winners and wins by manager, like an MVP article's
function wtAwardTallies(a, final) {
  if (!final.length) return "";
  const key = (r) => (a.mgr ? r.w.ks[0] : r.w.p.k), multi = {}, byMgr = {};
  for (const r of final) { (multi[key(r)] = multi[key(r)] || { r, ys: [] }).ys.push(r.s.year); const k = a.mgr ? r.w.ks[0] : r.w.t ? mgrAt(r.w.t, r.s.regWeeks) : null; if (k) (byMgr[k] = byMgr[k] || []).push(r.s.year); }
  const m = Object.values(multi).filter((x) => x.ys.length > 1).sort((x, y) => y.ys.length - x.ys.length);
  const mt = m.length ? wt(`<tr><th>Wins</th><th>${a.mgr ? "Manager" : "Player"}</th><th>Years</th></tr>`, m.map((x) => `<tr><td class="n">${x.ys.length}</td><td>${a.mgr ? mgrL(x.r.w.ks[0]) : `${posTag(x.r.w.p.pos)}${pn(x.r.w.p.n)}`}</td><td>${x.ys.join(", ")}</td></tr>`).join(""), { cap: "Multiple-time winners" }) : "";
  const bt = a.mgr ? "" : wt(`<tr><th>Manager</th><th>Wins</th><th>Years</th></tr>`, Object.entries(byMgr).sort((x, y) => y[1].length - x[1].length).map(([k, ys]) => `<tr><td>${mbadge(k, 1)} ${mgrL(k)}</td><td class="n">${ys.length}</td><td>${ys.join(", ")}</td></tr>`).join(""),
    { cap: "Wins by manager", note: `Credited to the team ${a.k === "foxy" ? "that dropped him" : "that had him last that season"}.` });
  return `<div class="wtcols">${mt}${bt}</div>`;
}
