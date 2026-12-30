function gameView() {
  const s = S[state.year], y = s.year, kind = state.gameKind, m = kind === "bowl" ? bowlGame(s) : bumGame(s);
  if (!s.done) return pregameView(s, kind);
  if (!m) return `<p class="muted">No game on record.</p>`;
  const title = kind === "bowl" ? bowlName(y) : `${y} Bum Bowl`, win = s.byId[m.win], lose = s.byId[m.win === m.h ? m.a : m.h];
  const pts = (t) => (t.id === m.h ? m.hp : m.ap), two = s.spans(m.wk).length > 1;
  const art = ALL_NEWS.find((a) => a.id === `${kind}-${y}`);
  const ref = refMaker(), named = new Set(), own = (t) => (named.has(t.id) ? teamThe(t.name) : (named.add(t.id), ownTeamFull(t, m.wk, ref)));
  const op = kind === "bowl" ? seasonAwards(s).onepiece : null;
  const lead = `<p>${kind === "bowl" ? `<b>${title}</b> was the championship game of the <button class="mlink" data-go="${y}">${y} Buckaroo Football League season</button>` : `The <b>${title}</b> was the consolation game that decided last place in the <button class="mlink" data-go="${y}">${y} season</button>`}, played ${two ? `over weeks ${s.spans(m.wk).join(" and ")}` : `in week ${s.spans(m.wk)[0]}`}. ${cap1(own(win))} beat ${own(lose)}, ${f1(pts(win))}–${f1(pts(lose))}${kind === "bowl" ? "" : `, leaving ${teamThe(lose.name)} last`}.${op ? ` ${pn(op.p.n)} scored ${f1(op.v)} points and won ${awLink("onepiece")} as the game's top scorer.` : ""}</p>`;
  const body = art ? (art.chapters || [{ heading: "", body: art.body }]).map((c) => `${c.heading ? `<h3 class="wikisub">${esc(c.heading)}</h3>` : ""}${c.body.map((x) => `<p>${esc(x)}</p>`).join("")}`).join("") + aiNote
    : `<p class="note">The full article on this game is written with the next site update.</p>`;
  const side = (t) => { const rows = boxSide(s, m, t.id); return `<div class="box scroll"><table class="compact"><thead><tr><th colspan="2">${badge(t, 1)} ${esc(t.name)} <span class="muted">· ${mgrName(t.mgr)}</span></th><th class="n">${f1(pts(t))}</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.start ? "" : "muted"}"><td>${posTag(r.pos)}${pn(r.n)}</td><td class="muted">${r.start ? "" : "Bench"}</td><td class="n">${f1(r.pts)}${r.proj ? ` <span class="muted">/ ${f1(r.proj)}</span>` : ""}</td></tr>`).join("")}</tbody></table></div>`; };
  const chart = wpChart(s, m);
  const row = (a, v) => (v ? `<tr><th>${a}</th><td>${v}</td></tr>` : "");
  const info = `<aside class="infobox box"><div class="ibhead">${kind === "bowl" ? "🏆" : "🗑️"} ${title}</div>${kind === "bowl" ? `<div class="ibimg">%TROPHY%</div>` : ""}<div class="ibsub">${y} season</div><table>
    <tr><td colspan="2" class="ibscore"><div>${badge(win, 1)} <b>${esc(win.name)}</b><span class="num">${f1(pts(win))}</span></div><div>${badge(lose, 1)} ${esc(lose.name)}<span class="num">${f1(pts(lose))}</span></div></td></tr>
    ${row("Played", two ? `Weeks ${s.spans(m.wk).join("–")}` : `Week ${s.spans(m.wk)[0]}`)}${row("Seeds", `${win.seed || "—"} vs ${lose.seed || "—"}`)}${row("Winner", `${mgrName(win.mgr)}`)}${row("Margin", f1(Math.abs(m.hp - m.ap)))}${op ? row(`${awInfo("onepiece").e} The One Piece`, pn(op.p.n)) : ""}
  </table>${succession(kind, y)}</aside>`;
  return `<div class="vhead"><div><div class="eyebrow">${kind === "bowl" ? "Championship" : "Consolation"} · ${y}</div><h2>${title}</h2></div><button class="pill" data-go="${y}" style="border:0;cursor:pointer">← ${y} season</button></div>
  <div class="herowrap">${gameHero(s, m)}</div>${teamStats(s, m)}
  <div class="wiki"><article class="wikimain">${lead}${info.replace('class="infobox box"', 'class="infobox box ibm-only"').replace("%TROPHY%", trophy("bowl"))}${body}${chart ? `<h3 class="wikisub">Win Chance</h3><div class="wpwrap">${chart}</div>` : ""}<h3 class="wikisub">Road to the ${kind === "bowl" ? "Bowl" : "Bum Bowl"}</h3>${wtRoad(s, m, win, lose)}<h3 class="wikisub">Statistical Comparison</h3>${wtCompare(s, m, win, lose)}<h3 class="wikisub">Starting Lineups</h3>${wtLineups(s, m, win, lose)}<h3 class="wikisub">Box Score</h3><div class="boxpair">${side(win)}${side(lose)}</div>${kind === "bowl" ? champRoster(s, win) : ""}<h3 class="wikisub">${kind === "bowl" ? "Every Buckaroo Bowl" : "Every Bum Bowl"}</h3>${wtAllBowls(kind, y)}${seasonNav(y)}</article>${info.replace('class="infobox box"', 'class="infobox box ibd-only"').replace("%TROPHY%", trophy("bowl"))}</div>`;
}

// ---------- The Bowl's and the Bum Bowl's pages before they're final, like Wikipedia's for a Super Bowl two weeks out ----------
// (Sonny, December 2026: the pages only existed after the game). Everything here comes from the numbers; once ESPN closes the
// season, gameView takes over with the written article.
const gamePhase = (m) => (m.win && !m.live ? "over" : m.on || m.hp || m.ap ? "on" : "pre");
function pregameView(s, kind) {
  const m = gameSet(s, kind); if (!m) return `<p class="muted">No game on record.</p>`;
  const y = s.year, bowl = kind === "bowl", title = bowl ? bowlName(y) : `${y} Bum Bowl`, ph = gamePhase(m), A = s.byId[m.h], B = s.byId[m.a], ts = [A, B];
  const k = (t) => mgrAt(t, m.wk), first = (t) => esc(D.managers[k(t)].first), pts = (t) => (t.id === m.h ? m.hp : m.ap), sps = s.spans(m.wk), sp = s.curSp || sps[sps.length - 1];
  const day = (d, o) => new Date(d).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", ...o }), ks = s.curWeek === m.wk ? [...(s.kicks || [])].sort() : [];
  const a = ks[0], z = ks[ks.length - 1], yr = (d) => day(d, { year: "numeric" }).slice(-4), dates = ks.length ? `${day(a, yr(a) === yr(z) ? {} : { year: "numeric" })} – ${day(z, { year: "numeric" })}` : "";
  // Each team's season in numbers
  const reg = (t) => games.filter((g) => g.year === y && g.tm.id === t.id && !g.po), ppg = (t) => sum(reg(t), (g) => g.pts) / (reg(t).length || 1), wl = (t) => { const g = reg(t), w = g.filter((x) => x.won).length, n = g.filter((x) => x.tie).length; return `${w}–${g.length - w - n}${n ? `–${n}` : ""}`; };
  const rank = (t) => 1 + s.teams.filter((x) => ppg(x) > ppg(t)).length, place = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
  const start = (t) => ((s.lineups[sp] || {})[t.id] || []).filter((e) => e.slot !== "BN" && e.slot !== "IR"), proj = (t) => sum(start(t), (e) => e.proj || 0);
  const past = (t, f) => D.seasons.filter((z) => z.done && z.year < y && z.teams.some((x) => f(x, z) && mgrAt(x, z.regWeeks) === k(t))).map((z) => z.year);
  const titles = (t) => past(t, (x) => x.final === 1), lostB = (t) => past(t, (x) => x.final === 2), lasts = (t) => past(t, (x, z) => x.final === z.teams.length);
  const p = winProb(s, m), fav = p == null ? null : p >= 0.5 ? A : B, r = rivalry(k(A), k(B)), now = r.g.filter((x) => x.year === y && x.wk < m.wk);
  const own = (t) => `${mgrL(k(t))}'s ${esc(nameAt(t, m.wk))}`, lead = ph === "pre" ? null : m.hp === m.ap ? null : m.hp > m.ap ? A : B, trail = lead === A ? B : A;
  const what = bowl ? `championship game of the ${go_(`${y}`, `${y} Buckaroo Football League season`)}` : `consolation game that ${ph === "over" ? "decided" : "decides"} last place in the ${go_(`${y}`, `${y} season`)}`;
  const intro = `<p>${bowl ? "" : "The "}<b>${title}</b> ${ph === "over" ? "was" : "is"} the ${ph === "pre" ? "upcoming " : ""}${what}, ${ph === "over" ? "played" : ph === "on" ? "being played" : "scheduled for"} ${ph === "pre" ? "" : "in "}NFL ${sps.length > 1 ? `weeks ${sps.join(" and ")}` : `week ${sps[0]}`}${dates ? ` (${dates})` : ""}. ${ph === "over" && lead
    ? `${cap1(own(lead))} beat ${own(trail)}, ${scoreStr(pts(lead), pts(trail))}. The full article follows once ESPN closes the season.`
    : `It ${ph === "pre" ? "will match" : "matches"} ${own(A)} (${wl(A)}, No. ${A.seed} seed) against ${own(B)} (${wl(B)}, No. ${B.seed} seed).${ph === "on" ? (lead ? ` ${cap1(teamThe(nameAt(lead, m.wk)))} lead ${scoreStr(pts(lead), pts(trail))}.` : " It's tied.") : ""}`}</p>`;
  // Background: how each season went, in a paragraph per team
  const back = (t) => { const po = games.filter((g) => g.year === y && g.tm.id === t.id && g.po && g.wk < m.wk), T = titles(t), L = lostB(t), Z = lasts(t), trips = [...T, ...L].sort();
    const hist = bowl ? (T.length ? `${first(t)} has won ${count(T.length)} Buckaroo Bowl${T.length > 1 ? "s" : ""} (${T.map((x) => gameLink("bowl", x, x)).join(", ")})${L.length ? ` and lost ${count(L.length)} (${L.map((x) => gameLink("bowl", x, x)).join(", ")})` : ""}, so a win would be title No. ${T.length + 1}.` : `${trips.length ? `${first(t)} lost the Buckaroo Bowl in ${L.map((x) => gameLink("bowl", x, x)).join(" and ")}, and a win` : `This is ${first(t)}'s first Buckaroo Bowl, and a win`} would be a first title.`)
      : `${T.length ? `${first(t)} is a ${T.length > 1 ? `${count(T.length)}-time ` : ""}Buckaroo Bowl champion (${T.map((x) => gameLink("bowl", x, x)).join(", ")}). ` : ""}${Z.length ? `${first(t)} has finished last before (${Z.map((x) => gameLink("bum", x, x)).join(", ")}).` : `${first(t)} has never finished last.`}`;
    return `<p>${cap1(own(t))} went ${wl(t)} in the regular season and scored ${f1(ppg(t))} points a game, ${place(rank(t))} in the league.${po.map((g) => ` ${first(t)} ${g.won ? "beat" : "lost to"} ${esc(g.oppNm)}, ${scoreStr(g.pts, g.oppPts)}, in the ${bowl ? esc((roundName(s, s.matchups.find((x) => x.wk === g.wk && (x.h === t.id || x.a === t.id))) || "postseason").toLowerCase()) : "consolation ladder"}.`).join("")} ${hist}</p>`; };
  const nm = (x) => esc(D.managers[x].first), won = now.filter((x) => x.won).length, lost = now.filter((x) => !x.won && !x.tie).length;
  const wsc = (x) => `${scoreStr(Math.max(x.pts, x.oppPts), Math.min(x.pts, x.oppPts))} in week ${x.wk}`, swept = now.length > 1 && (won === now.length || lost === now.length);
  const series = `<p>${now.length ? `They met ${now.length === 1 ? "once" : now.length === 2 ? "twice" : `${count(now.length)} times`} earlier this season, and ${swept ? `${nm(won ? k(A) : k(B))} won ${now.length === 2 ? "both" : "them all"}: ${now.map(wsc).join(" and ")}` : now.map((x) => `${x.tie ? "tied" : `${nm(x.won ? x.mgr : x.oppMgr)} won`} ${wsc(x)}`).join(", then ")}. ` : "They haven't met this season. "}${r.g.length ? `All-time, ${r.w === r.l ? `the series is tied ${r.w}–${r.l}` : `${nm(r.w > r.l ? k(A) : k(B))} leads ${Math.max(r.w, r.l)}–${Math.min(r.w, r.l)}`}. ${go_(rvKey(k(A), k(B)), "Every meeting →")}` : ""}</p>`;
  const stakes = bowl ? `<p>The champion gets the Buckaroo Bowl trophy, a ring, a banner in the rafters and ฿300M in bounty.</p>` : `<p>The loser finishes last, pays the Marines a ฿25M fine and goes up in the Hall of Shame.</p>`;
  const R = (lab, f, hi) => { const [a, b] = ts.map(f); return `<tr><th class="rh">${lab}</th><td class="n${hi && a > b ? " W" : ""}">${hi ? f1(a) : a}</td><td class="n${hi && b > a ? " W" : ""}">${hi ? f1(b) : b}</td></tr>`; };
  // What each position has scored a game as starters this season
  const wks = Object.keys(s.lineups).map(Number).filter((w) => w < sps[0]), pos = (t, g) => sum(wks, (w) => sum(((s.lineups[w] || {})[t.id] || []).filter((e) => e.pos === g && e.slot !== "BN" && e.slot !== "IR"), (e) => e.pts || 0)) / (wks.length || 1);
  const ORD = ["QB", "RB", "WR", "TE", "K", "D/ST"], ys = (xs) => (xs.length ? xs.join(", ") : "None");
  const cmp = wt(`<tr><th>Statistic</th>${ts.map((t) => `<th>${esc(nameAt(t, m.wk))}</th>`).join("")}</tr>`, [R("Seed", (t) => t.seed || "–"), R("Regular-season record", wl), R("Points per game", ppg, 1), R("Season high", (t) => Math.max(...reg(t).map((g) => g.pts)), 1), R("Season series", (t) => (t === A ? won : lost)),
    ...ORD.map((g) => R(`${g} points a week`, (t) => pos(t, g), 1)), R("Projected this week", proj, 1), R("Buckaroo Bowl titles", (t) => ys(titles(t))), R("Last-place finishes", (t) => ys(lasts(t)))].join(""), { note: "Points a week by position are starters only, postseason included. Projections are ESPN's for the lineups as set now." });
  const cell = (e) => (e ? `${pn(e.n)}${e.inj && e.inj !== "ACTIVE" ? ` <small class="inj">${injTag(e.inj)}</small>` : ""}` : ""), num = (e) => (e ? (ph === "pre" ? f1(e.proj || 0) : `${f1(e.pts || 0)}`) : "");
  const line = ORD.flatMap((g) => { const [a, b] = ts.map((t) => start(t).filter((e) => e.pos === g).sort((x, z) => (z.proj || 0) - (x.proj || 0))); return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => `<tr><td>${cell(a[i])}</td><td class="n">${num(a[i])}</td><td class="c">${posTag(g)}</td><td class="n">${num(b[i])}</td><td>${cell(b[i])}</td></tr>`); }).join("");
  const lineT = wt(`<tr><th colspan="2">${tmCell(A, m.wk)}</th><th>Pos</th><th colspan="2">${tmCell(B, m.wk)}</th></tr>`, line, { note: `${ph === "pre" ? "Projected points for the lineups as set now; managers can change them until each player's game kicks off" : "Points so far"}. Flex players are under their own position.` });
  const board = watchHtml(s, m), chart = ph === "pre" ? "" : wpChart(s, m);
  // GLSN's stories on this game, newest first
  const kinds = bowl ? ["tape", "media", "preview", "final", "playoffs"] : ["bumweek", "preview", "final", "ladder"], news = NEWS.filter((a) => a.year === y && kinds.includes(a.type) && (a.type === "playoffs" || a.type === "ladder" || a.wk === m.wk));
  const cov = news.length ? `<h3 class="wikisub">Coverage</h3><ul class="covlist">${news.map((a) => `<li>${go_(`news-${a.id}`, esc(a.title))}<br><span class="muted">${esc(NEWS_TYPE[a.type])}${bylineOf(a) ? `, ${esc(bylineOf(a).name)}` : ""}</span></li>`).join("")}</ul>` : "";
  const row = (a, v) => (v ? `<tr><th>${a}</th><td>${v}</td></tr>` : "");
  const info = (cls) => `<aside class="infobox box ${cls}"><div class="ibhead">${bowl ? "🏆" : "🗑️"} ${title}</div>${bowl ? `<div class="ibimg">${trophy("bowl")}</div>` : ""}<div class="ibsub">${y} season · ${ph === "pre" ? "Upcoming" : ph === "on" ? "In progress" : "Final"}</div><table>
    <tr><td colspan="2" class="ibscore">${ts.map((t) => `<div>${badge(t, 1)} ${lead === t ? `<b>${esc(nameAt(t, m.wk))}</b>` : esc(nameAt(t, m.wk))}<span class="num">${ph === "pre" ? wl(t) : f1(pts(t))}</span></div>`).join("")}</td></tr>
    ${row("Week", `NFL ${sps.length > 1 ? `weeks ${sps.join("–")}` : `week ${sps[0]}`}`)}${row("Dates", dates)}${row("Managers", ts.map((t) => mgrL(k(t))).join(" vs "))}${row("Seeds", `${A.seed || "—"} vs ${B.seed || "—"}`)}${ph === "over" ? "" : row("Luffy's favorite", fav ? `${esc(nameAt(fav, m.wk))}, ${Math.round(100 * Math.max(p, 1 - p))}%` : "")}${row("Projected", ph === "pre" ? scoreStr(proj(A), proj(B)) : "")}${row("Season series", now.length ? (won === lost ? `Split ${won}–${lost}` : `${nm(won > lost ? k(A) : k(B))} ${Math.max(won, lost)}–${Math.min(won, lost)}`) : "")}
  </table>${succession(kind, y)}</aside>`;
  const H = (t) => `<h3 class="wikisub">${t}</h3>`;
  return `<div class="vhead"><div><div class="eyebrow">${bowl ? "Championship" : "Consolation"} · ${y}</div><h2>${title}</h2></div><button class="pill" data-go="${y}" style="border:0;cursor:pointer">← ${y} season</button></div>
  <div class="herowrap">${gameHero(s, m, ph === "pre")}</div>${ph === "pre" ? "" : teamStats(s, m)}
  <div class="wiki pregame"><article class="wikimain">${intro}${info("ibm-only")}${H("Background")}${back(A)}${back(B)}${H("Season Series")}${series}${H("What's at Stake")}${stakes}${chart ? `${H("Win Chance")}<div class="wpwrap">${chart}</div>` : ""}${H(`Road to the ${bowl ? "Bowl" : "Bum Bowl"}`)}${wtRoad(s, m, A, B)}${H("Statistical Comparison")}${cmp}${H(ph === "pre" ? "Projected Lineups" : "Starting Lineups")}${lineT}${board ? `${H("Players to Watch")}<div class="box owbox">${board}</div>` : ""}${cov}${H(bowl ? "Every Buckaroo Bowl" : "Every Bum Bowl")}${wtAllBowls(kind, y)}${seasonNav(y)}</article>${info("ibd-only")}</div>`;
}

function seasonView() {
  const y = state.year, s = S[y];
  const n = y - D.firstYear + 1;
  if (!s) return `<div class="vhead"><div><div class="eyebrow">Buckaroo Bowl ${roman(n)}</div><h2>${y} Season</h2></div></div>
    <div class="box lockcard"><h3>Not Loaded Yet</h3><p>ESPN only shares past seasons with league members who are signed in. Once this season is pulled with a league login, its standings, matchups, lineups, draft and trades will appear here.</p></div>`;
  const leader = s.standings[0];
  const champ = s.done ? s.teams.find((t) => t.final === 1) : null;
  // In the postseason the matchup number runs past the regular season's weeks ("Week 15 of 14"), so name the round and the NFL week
  const poNow = !s.done && s.curWeek > s.regWeeks && (s.matchups.find((m) => m.wk === s.curWeek && m.tier === "WINNERS_BRACKET" && m.a) || s.matchups.find((m) => m.wk === s.curWeek && m.a));
  const poName = poNow && ((st) => (st ? (st.kind === "playoff" ? st.name + "s" : st.name) : "Playoffs"))(playoffStage(s, poNow));
  const status = s.done ? `Champion: ${esc(champ.name)} (${mgrName(champ.mgr)})` : poNow ? `${esc(poName)} · ${poNow.leg ? `NFL Week ${poNow.leg.sp}, ${legLabel(poNow).toLowerCase()}` : `NFL Week ${s.curSp || s.spans(s.curWeek).slice(-1)[0]}`} · postseason in progress` : `Week ${s.curWeek} of ${s.regWeeks} · regular season in progress`;
  if (state.tab === "playoffs" && !hasPlayoffs(s)) state.tab = "standings";
  const tabBody = { overview: seasonOverview, standings, playoffs: bracketHtml, odds: oddsTab, weekly, draft, trades, moves, rosters }[state.tab](s);
  return `<div class="vhead"><div><div class="eyebrow">Buckaroo Bowl ${roman(n)}</div><h2>${y} Season</h2><p>${status}</p></div>
    ${!s.done ? `<span class="pill live">● In Progress</span>` : `<span class="pill gold">Final</span>`}</div>
    ${(s.notes || []).map((n) => `<p class="callout">${esc(n)}</p>`).join("")}
    <div class="tabs" role="tablist">${TABS.filter(([k]) => k !== "playoffs" || hasPlayoffs(s)).map(([k, l]) => `<button data-go="${y}-${k}" aria-current="${state.tab === k}">${l}</button>`).join("")}</div>
    ${tabBody}`;
}

// Team records through week N of the regular season (N = null means the whole regular season)
function asOf(s, N) {
  const lim = Math.min(N ?? s.regWeeks, s.regWeeks);
  const st = Object.fromEntries(s.teams.map((t) => [t.id, { t, w: 0, l: 0, tie: 0, pf: 0, pa: 0, apW: 0, apL: 0, apT: 0, high: 0, seq: [], adds: 0, trades: 0 }]));
  const reg = s.played.filter((m) => m.wk <= lim).sort((a, b) => a.wk - b.wk);
  for (const m of reg) for (const [id, p, op] of [[m.h, m.hp, m.ap], [m.a, m.ap, m.hp]]) {
    const x = st[id]; x.pf += p; x.pa += op;
    const r = m.win === id ? "W" : m.win === 0 ? "T" : "L";
    if (r === "W") x.w++; else if (r === "L") x.l++; else x.tie++;
    x.seq.push(r);
  }
  for (const wk in s.weekScores) {
    if (+wk > lim) continue;
    const arr = s.weekScores[wk], top = Math.max(...arr.map((x) => x[1]));
    for (const [id, p] of arr) {
      const x = st[id];
      for (const [id2, p2] of arr) if (id2 !== id) { if (p > p2) x.apW++; else if (p < p2) x.apL++; else x.apT++; }
      if (p === top) x.high++;
    }
  }
  const moveLim = N == null ? 99 : lim;
  for (const m of s.moves) if (m.wk <= moveLim) st[m.tm].adds += m.add.length;
  for (const tr of s.trades) if (tr.wk <= moveLim) for (const id of tr.teams) st[id].trades++;
  for (const x of Object.values(st)) {
    const g = x.apW + x.apL + x.apT, n = x.w + x.l + x.tie;
    x.luck = g ? x.w - ((x.apW + x.apT / 2) / g) * n : 0;
    let k = x.seq.length - 1; const last = x.seq[k]; let len = 0;
    while (k >= 0 && x.seq[k] === last) { len++; k--; }
    x.streak = last ? last + len : "";
  }
  const rows = Object.values(st);
  // Regular-season order: a finished season by its final regular-season rank; otherwise record, then
  // head-to-head among the teams tied on record, then points for (the league's tiebreakers)
  if (N == null && s.done) rows.sort((a, b) => (a.t.seed || 99) - (b.t.seed || 99));
  else {
    const share = (x, grp) => { let w = 0, n = 0; for (const m of reg) { const opp = m.h === x.t.id ? m.a : m.a === x.t.id ? m.h : null; if (opp == null || !grp.includes(opp)) continue; n++; if (m.win === x.t.id) w++; else if (m.win === 0) w += 0.5; } return n ? w / n : 0.5; };
    rows.sort((a, b) => b.w - a.w || b.tie - a.tie || (() => { const g = rows.filter((x) => x.w === a.w && x.tie === a.tie).map((x) => x.t.id); return share(b, g) - share(a, g); })() || b.pf - a.pf);
  }
  return { rows, lim };
}
const recStr = (x) => `${x.w}-${x.l}${x.tie ? "-" + x.tie : ""}`;

function standings(s) {
  const N = state.standWeek === "final" || state.standWeek == null ? null : Math.min(+state.standWeek, s.regWeeks);
  const { rows, lim } = asOf(s, N);
  const isFinal = N == null;
  const regWks = s.weeks.filter((w) => w <= s.regWeeks && s.played.some((m) => m.wk === w));
  const picker = `<div class="filters"><label for="standWeek" class="muted">Standings After</label><select id="standWeek">
    <option value="final">${s.done ? "Final regular season" : "Latest"}</option>${regWks.map((w) => `<option value="${w}"${N === w ? " selected" : ""}>Week ${w}</option>`).join("")}</select></div>`;
  const reg = s.played.filter((m) => m.wk <= lim);
  if (!reg.length) return picker + `<p class="muted">No games played yet.</p>`;
  const sides = reg.flatMap((m) => [{ t: s.byId[m.h], p: m.hp, wk: m.wk }, { t: s.byId[m.a], p: m.ap, wk: m.wk }]);
  const top = [...sides].sort((a, b) => b.p - a.p)[0];
  const lucky = [...rows].sort((a, b) => b.luck - a.luck)[0], unlucky = [...rows].sort((a, b) => a.luck - b.luck)[0];
  const pfTop = [...rows].sort((a, b) => b.pf - a.pf)[0];
  const lead = isFinal && s.done ? s.teams.find((t) => t.final === 1) : rows[0].t;
  const strip = `<div class="strip">
    <div class="box stat"><div class="k">${isFinal && s.done ? "Champion" : "First Place"}</div><div class="v">${esc(lead.name)}</div><div class="s">${mgrName(lead.mgr)}${isFinal && s.done ? "" : ` · ${recStr(rows[0])}`}</div></div>
    <div class="box stat"><div class="k">Top Score${isFinal ? "" : " So Far"}</div><div class="v num">${f2(top.p)}</div><div class="s">${esc(top.t.name)}, week ${top.wk}</div></div>
    <div class="box stat"><div class="k">Most Points For</div><div class="v num">${f2(pfTop.pf)}</div><div class="s">${esc(pfTop.t.name)}</div></div>
    <div class="box stat"><div class="k">Luckiest / Unluckiest</div><div class="v" style="font-size:17px">${esc(lucky.t.name)}</div><div class="s">${lucky.luck >= 0 ? "+" : ""}${f1(lucky.luck)} wins vs. expected · ${esc(unlucky.t.name)} ${f1(unlucky.luck)}</div></div>
  </div>`;
  const showCut = true;
  const body = rows.map((x, i) => `<tr class="${showCut && i === s.playoffTeams - 1 ? "cut" : ""}">
    <td class="n">${i + 1}</td><td>${teamCell(x.t, undefined, isFinal ? markTag(s, x.t.id) : "")}</td>
    <td class="n"><b>${recStr(x)}</b></td><td class="n">${f2(x.pf)}</td><td class="n">${f2(x.pa)}</td>
    <td class="n">${((xw) => `${f1(xw)}-${f1(x.w + x.l + (x.tie || 0) - xw)}`)(x.w - x.luck)}</td><td class="n ${x.luck > 0.4 ? "w" : x.luck < -0.4 ? "l" : ""}">${x.luck >= 0 ? "+" : ""}${f1(x.luck)}</td>
    <td class="n">${x.high}</td><td class="n">${x.streak ? `<span class="pill ${x.streak[0] === "W" ? "w" : x.streak[0] === "L" ? "l" : ""}">${x.streak}</span>` : ""}</td><td class="n">${x.adds}</td><td class="n">${x.trades}</td></tr>`).join("");
  const table = `<section><div class="box scroll"><table class="stand"><thead><tr><th class="n">#</th><th>Team</th><th class="n">Record</th><th class="n">PF</th><th class="n">PA</th><th class="n" title="Expected record: the wins and losses your scores earned, as if you played every team every week">xW-L</th><th class="n" title="Actual wins minus all-play expected wins">Luck</th><th class="n" title="Weeks as the league's top scorer">Top Wk</th><th class="n">Streak</th><th class="n">Adds</th><th class="n">Trades</th></tr></thead><tbody>${body}</tbody></table></div>
    <p class="note">${isFinal && s.done ? `Final regular-season standings; the dashed line marks the ${s.playoffTeams}-team playoff cut. Where everyone finished after the playoffs is on the Playoffs tab.` : `Regular season through week ${lim}. Dashed line marks the ${s.playoffTeams}-team playoff cut.${isFinal ? markKey(s, rows.map((x) => x.t.id)) : ""}`} xW-L is your expected record: what your scores would have earned playing every other team every week, scaled to your games; luck is real wins minus expected wins.</p></section>`;
  const wks = Object.keys(s.weekScores).map(Number).filter((w) => w <= lim).sort((a, b) => a - b);
  const all = sides.map((x) => x.p); const lo = Math.min(...all), hi = Math.max(...all);
  const cell = (p, isTop) => { const r = hi > lo ? (p - lo) / (hi - lo) : 0.5; return `<td class="c${isTop ? " hi" : ""}" style="background:color-mix(in oklab, var(--heat-hi) ${Math.round(r * 100)}%, var(--heat-lo))">${f1(p)}</td>`; };
  const heat = `<section><h3>Points by Week</h3><div class="box scroll"><table class="heat"><thead><tr><th>Team</th>${wks.map((w) => `<th class="n">Wk ${w}</th>`).join("")}<th class="n">Avg</th></tr></thead><tbody>
    ${rows.map((x) => { const t = x.t; const ps = wks.map((w) => (s.weekScores[w].find((y) => y[0] === t.id) || [0, 0])[1]); const tops = wks.map((w) => Math.max(...s.weekScores[w].map((y) => y[1])));
      return `<tr><td>${teamCell(t)}</td>${ps.map((p, i) => cell(p, p === tops[i])).join("")}<td class="n"><b>${f1(ps.reduce((a, b) => a + b, 0) / (ps.length || 1))}</b></td></tr>`; }).join("")}
    </tbody></table></div><div class="legend">Low <i></i> High · outlined = top score that week</div></section>`;
  return picker + strip + table + heat;
}

const SLOTS = ["QB", "RB", "WR", "TE", "FLEX", "D/ST", "K", "BN", "IR"];
// Each week is two blocks, starters and bench, that share a grid row with the other team's, so a longer bench never knocks the two sides out of line
function lineupCol(s, wk, id, m) {
  const sps = s.spans(wk);
  return `<div style="grid-row:span ${1 + 2 * sps.length}"><b>${esc(s.byId[id].name)}</b>${sps.map((sp) => { const [st, bn] = lineupWeek(s, sp, id, m);
    return `<div>${sps.length > 1 ? `<div class="bnhead" style="border:0;margin-top:10px"><span>NFL week ${sp}</span></div>` : ""}${st}</div><div>${bn}</div>`; }).join("")}</div>`;
}
// m: the game, so its Bounty Board picks show in gold (their lines are listed above the lineups)
function lineupWeek(s, wk, id, m) {
  const L = (s.lineups[wk] || {})[id];
  if (!L) return [`<div class="muted">No lineup data for this week.</div>`, ""];
  // A spot the other team filled and this one left open shows as Empty, so the slots still match up
  const other = m ? (s.lineups[wk] || {})[m.h === id ? m.a : m.h] || [] : [], count = (l, k) => l.filter((p) => p.slot === k).length;
  const holes = SLOTS.slice(0, 7).flatMap((k) => Array.from({ length: Math.max(0, count(other, k) - count(L, k)) }, () => ({ slot: k, empty: true, pts: -Infinity })));
  const sorted = [...L, ...holes].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || b.pts - a.pts);
  const start = sorted.filter((p) => p.slot !== "BN" && p.slot !== "IR"), bench = sorted.filter((p) => p.slot === "BN" || p.slot === "IR");
  // This game's Bounty Board picks stand out in gold
  const gw = m && gameWatch(s, m, wk), picks = new Map(gw ? gw.watch.filter((x) => x.id === id).map((x) => [x.n, x]) : []);
  const row = (p) => { if (p.empty) return `<div class="pl"><span class="slot">${esc(p.slot)}</span><span class="nm muted">Empty</span><span class="p">${f1(0)}</span></div>`;
    const x = picks.get(p.n);
    return `<div class="pl${p.slot === "BN" || p.slot === "IR" ? " bn" : ""}${x ? " watchp" : ""}"><span class="slot">${esc(p.slot)}</span><span class="nm">${pn(p.n)} <small>${esc(p.pos)} · ${esc(p.pro)}${p.st ? ` · <b>${p.st === "bye" ? "BYE" : "OUT"}</b>` : p.inj ? ` · <b class="inj">${injTag(p.inj)}</b>` : ""}</small></span><span class="p">${f1(p.pts)}</span></div>`; };
  const bpts = bench.filter((p) => p.slot === "BN").reduce((a, p) => a + p.pts, 0);
  return [start.map(row).join(""), `<div class="bnhead"><span>Bench</span><span class="num">${f1(bpts)} pts left on bench</span></div>${bench.map(row).join("")}`];
}
// Playoff rounds by name. The Buckaroo Bowl is the winners-bracket game in the last round
// (two rounds with 3 or 4 playoff teams, one with 2).
const bowlWeek = (s) => s.regWeeks + (s.playoffTeams >= 3 ? 2 : 1);
const isBowl = (s, m) => m.tier === "WINNERS_BRACKET" && m.wk === bowlWeek(s);
// What a postseason game is and what's riding on it, for the game sheet, Home's playoff banner and score rows, and the
// stories and live posts (news.js reads stagesOf through sitecode.js), so playoff weeks feel like the NFL's. The Bum Bowl
// is the last round's ladder game between two teams that already lost a ladder game, until the season is done and
// bumGame knows it from the final standings (2023-24 played the same two teams twice).
function playoffStage(s, m) {
  if (!m) return null;
  // A Win and In game (build.js): a regular-season game both teams need, a playoff game in all but name
  if (m.winin && m.wk <= s.regWeeks) { const fin = m.win != null && m.win !== 0 && !m.live && !!m.a;
    return { kind: "winin", name: "Win and In", stakes: "Winner takes the playoff spot · loser is eliminated", after: fin ? `${s.byId[m.win].name} move on · ${s.byId[m.win === m.h ? m.a : m.h].name} eliminated` : null }; }
  if (!m.tier || m.tier === "NONE" || m.wk <= s.regWeeks) return null;
  const bw = bowlWeek(s), B = `Buckaroo Bowl ${roman(s.year - D.firstYear + 1)}`, fin = m.win != null && m.win !== 0 && !m.live && !!m.a;
  const W = fin ? s.byId[m.win].name : null, L = fin ? s.byId[m.win === m.h ? m.a : m.h].name : null;
  const lostLadder = (id) => s.matchups.some((x) => x.tier === "LOSERS_CONSOLATION_LADDER" && x.wk < m.wk && x.win != null && x.win !== 0 && !x.live && (x.h === id || x.a === id) && x.win !== id);
  if (m.tier === "WINNERS_BRACKET") {
    if (m.wk === bw) return { kind: "bowl", name: B, stakes: "The championship", after: fin ? `${W} are champions` : null };
    const left = bw - m.wk;
    return { kind: "playoff", name: left === 1 ? "Semifinal" : left === 2 ? "Quarterfinal" : "Wild Card", stakes: `Win or go home · winner to ${left === 1 ? B : "the next round"}`, next: left === 1 ? B : null,
      after: fin ? `${W} advance${left === 1 ? ` to ${B}` : ""} · ${L} eliminated` : null };
  }
  if (m.tier === "WINNERS_CONSOLATION_LADDER") return { kind: "place", name: "3rd Place", stakes: "For third place", after: fin ? `${W} finish third` : null };
  if (m.tier !== "LOSERS_CONSOLATION_LADDER") return null;
  const bum = s.done ? ((g) => !!g && g.wk === m.wk && g.h === m.h && g.a === m.a)(bumGame(s)) : m.wk === bw && !!m.a && lostLadder(m.h) && lostLadder(m.a);
  if (bum) return { kind: "bum", name: "Bum Bowl", stakes: "Loser finishes last · ฿25M fine to the Marines", after: fin ? `${L} finish last` : null };
  // Four teams on the ladder: its two winners play for the best place left (5th in an 8-team league)
  if (!s.done && m.wk === bw && s.teams.length === s.playoffTeams + 4) return { kind: "place", name: `${s.playoffTeams + 1}th Place`, stakes: `For ${s.playoffTeams + 1}th place · last place is off the table`, after: fin ? `${W} finish ${s.playoffTeams + 1}th` : null };
  if (s.done || m.wk === bw) return { kind: "place", name: "Consolation", stakes: s.done ? "Consolation ladder" : "For final placing · last place is off the table", after: null };
  return { kind: "ladder", name: "Consolation", stakes: "Winner is safe from last place · loser drops toward the Bum Bowl", after: fin ? `${W} safe from last · ${L} drop toward the Bum Bowl` : null };
}
const roundName = (s, m) => { const st = playoffStage(s, m); return st ? st.name : null; };
// A two-week matchup's own weeks (build.js m.leg): between them once week 1's scoring is over for both lineups or week 2
// hasn't kicked off, so the semifinals read like a two-leg tie (Sonny: Zoe done for the week, Kaushal 50 back with a week left)
const legBreak = (m) => !!(m.leg && m.live && m.win == null && ((m.leg.at === 1 && m.leg.over) || m.leg.pre));
const legDone = (m) => (m.leg ? (m.leg.pre ? m.leg.at - 1 : m.leg.at) : 0);
const legLabel = (m) => (!m.leg ? "" : legBreak(m) ? `End of Week ${legDone(m)} of ${m.leg.of}` : `Week ${m.leg.at} of ${m.leg.of}`);
// "Zoe leads by 50.2 with a week to play"
const legLead = (s, m, short) => { const d = m.hp - m.ap, left = m.leg.of - legDone(m);
  if (short) return d ? `${D.managers[mgrAt(s.byId[d > 0 ? m.h : m.a], m.wk)].first} +${f1(Math.abs(d))}` : "Tied";
  return d ? `${D.managers[mgrAt(s.byId[d > 0 ? m.h : m.a], m.wk)].first} leads by ${f1(Math.abs(d))}${left > 0 ? ` with ${left === 1 ? "a week" : `${left} weeks`} to play` : ""}` : `All square${left > 0 ? ` with ${left === 1 ? "a week" : `${left} weeks`} to play` : ""}`; };
// Every postseason game's stage in a season, keyed week-home-away, for news.js and live.js
const stagesOf = (y) => Object.fromEntries(S[y].matchups.map((m) => [`${m.wk}-${m.h}-${m.a}`, playoffStage(S[y], m)]).filter(([, x]) => x));
// A postseason game sheet's banner and frame: gold for the Bowl, silver for the playoffs, rust for the Bum Bowl
const STAGE_ICON = { bowl: "🏆", playoff: "🏈", winin: "🎟️", bum: "🗑️", place: "🎖️", ladder: "🪜" };
const stageClass = (s, m) => ({ bowl: " bowlgame", playoff: " pogame", winin: " pogame", bum: " bumgame" })[(playoffStage(s, m) || {}).kind] || "";
function stageHead(s, m) {
  const st = playoffStage(s, m); if (!st) return "";
  return `<div class="bowlhead st-${st.kind}"><span>${STAGE_ICON[st.kind]} ${esc(st.name)}</span><small>${esc(st.after || st.stakes)} · ${s.year}${!s.done && (st.kind === "bowl" || st.kind === "bum") ? ` · ${gameLink(st.kind, s.year, "Read the article")}` : ""}</small></div>`;
}
// Confetti from both ends of the champion's name, the first time a finished Bowl is opened (once per visit)
const celebrated = new Set();
function celebrate() {
  const el = document.querySelector("[data-champ]");
  if (!el || celebrated.has(el.dataset.champ)) return;
  celebrated.add(el.dataset.champ);
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = el.getBoundingClientRect(), colors = ["#ffd60a", "#b8860b", "#0a84ff", "#30d158", "#ff453a", "#ffffff"];
  for (let i = 0; i < 80; i++) {
    const d = document.createElement("i"), left = i % 2 === 0, dx = (left ? -1 : 1) * (30 + Math.random() * 170), dy = -(50 + Math.random() * 170);
    d.className = "confetti"; d.style.background = colors[i % colors.length];
    d.style.left = `${(left ? r.left : r.right) + window.scrollX}px`; d.style.top = `${r.top + r.height / 2 + window.scrollY}px`;
    document.body.appendChild(d);
    d.animate([{ transform: "translate(0, 0) rotate(0deg)", opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(${dx * 1.25}px, ${dy + 260}px) rotate(${Math.random() * 1080}deg)`, opacity: 0 }],
      { duration: 1500 + Math.random() * 1000, easing: "cubic-bezier(.2, .7, .3, 1)", delay: Math.random() * 150 }).onfinish = () => d.remove();
  }
}
// ---------- An opened game, Apple Sports style: the two teams' colors, big scores, then stats side by side ----------
function gameHero(s, m, pre) { // pre: not kicked off yet, so no score (the Bowl's and Bum Bowl's preview pages)
  const ka = mgrAt(s.byId[m.h], m.wk), kb = mgrAt(s.byId[m.a], m.wk), done = m.win !== null && !m.live;
  const status = pre ? "Upcoming" : m.on ? `<span class="live">● Live</span>${m.leg ? `<br><small>${legLabel(m)}</small>` : ""}` : m.showdown ? "⚔️ Showdown" : legBreak(m) ? `End of Wk ${m.leg.pre ? m.leg.sp - 1 : m.leg.sp}` : m.live ? (m.leg ? legLabel(m) : "In Progress") : done ? "Final" : "Upcoming";
  const rec = asOf(s, Math.min(m.wk, s.regWeeks)), r = (id) => { const x = rec.rows.find((y) => y.t.id === id); return x ? recStr(x) : ""; };
  const sideH = (id, pts) => { const t = s.byId[id], lost = done && m.win !== id && m.win !== 0;
    return `<div class="hs${lost ? " lost" : ""}"><div class="hscore">${!pre && (m.live || done) ? f1(pts) : "–"}</div>${badge(t)}<b>${esc(nameAt(t, m.wk))}</b><small>${mgrName(mgrAt(t, m.wk))} · ${r(id)}</small></div>`; };
  // Two-week games get a line score by NFL week
  const sps = s.spans(m.wk), wkPts = (id, sp) => sum(((s.lineups[sp] || {})[id] || []).filter((e) => e.slot !== "BN" && e.slot !== "IR"), (e) => e.pts || 0);
  const line = sps.length > 1 ? `<table class="hline"><tr><th></th>${sps.map((sp) => `<th>Wk ${sp}</th>`).join("")}<th>T</th></tr>${[m.h, m.a].map((id) => `<tr><td>${esc(s.byId[id].abbrev || nameAt(s.byId[id], m.wk))}</td>${sps.map((sp) => `<td>${m.leg && (sp > m.leg.sp || (sp === m.leg.sp && m.leg.pre)) ? "–" : f1(wkPts(id, sp))}</td>`).join("")}<td><b>${f1(id === m.h ? m.hp : m.ap)}</b></td></tr>`).join("")}</table>` : "";
  return `<div class="hero" style="--ha:${hue[ka]};--hb:${hue[kb]}"><span class="grab"></span><div class="hlabel">${roundName(s, m) || `Week ${m.wk}`} · ${esc(islandOf(s, m.wk))} · ${s.year}</div>
    <div class="hgrid">${sideH(m.h, m.hp)}<div class="hstat">${status}</div>${sideH(m.a, m.ap)}</div>${legBreak(m) ? `<div class="hleg">${legLabel(m)} · ${esc(legLead(s, m))}</div>` : ""}${line}</div>`;
}
// Points by position, bench and against projection, both sides on one bar like Apple's team stats
function teamStats(s, m) {
  const sps = s.spans(m.wk), ka = mgrAt(s.byId[m.h], m.wk), kb = mgrAt(s.byId[m.a], m.wk);
  const L = (id) => sps.flatMap((sp) => (s.lineups[sp] || {})[id] || []);
  const st = (id) => L(id).filter((e) => e.slot !== "BN" && e.slot !== "IR"), bn = (id) => L(id).filter((e) => e.slot === "BN");
  if (!st(m.h).length && !st(m.a).length) return "";
  const rows = [["QB", "Quarterbacks"], ["RB", "Running Backs"], ["WR", "Receivers"], ["TE", "Tight Ends"], ["K", "Kicker"], ["D/ST", "Defense"]].map(([pos, lab]) => [lab, sum(st(m.h).filter((e) => e.pos === pos), (e) => e.pts || 0), sum(st(m.a).filter((e) => e.pos === pos), (e) => e.pts || 0)]);
  rows.push(["Bench", sum(bn(m.h), (e) => e.pts || 0), sum(bn(m.a), (e) => e.pts || 0)]);
  const proj = (id) => sum(st(id), (e) => e.proj || 0);
  if (proj(m.h) || proj(m.a)) rows.push(["Projected", proj(m.h), proj(m.a)]);
  const bar = (a, b) => { const x = Math.max(0, a), y = Math.max(0, b), t = x + y; if (!t) return `<div class="tsbar"><span style="flex:1;background:var(--line)"></span></div>`; return `<div class="tsbar"><span style="flex:${x / t};background:hsl(${hue[ka]} 62% 58%)"></span><span style="flex:${y / t};background:hsl(${hue[kb]} 62% 58%)"></span></div>`; };
  return `<div class="box tstats"><div class="tshead">Team Stats</div>${rows.map(([lab, a, b]) => `<div class="tsrow"><b class="tsn">${f1(a)}</b><span class="tsl">${lab}</span><b class="tsn r">${f1(b)}</b>${bar(a, b)}</div>`).join("")}</div>`;
}

// The pinned bar under an open game's header: mini score and the section tabs
function gameBar(s, m) {
  const t = state.gameTab || "stats", sc = (id) => (m.live || m.win !== null ? f1(id === m.h ? m.hp : m.ap) : "–");
  const tabs = [["stats", "Stats"], ["lineups", "Lineups"]];
  return `<div class="gbar" style="--ha:${hue[mgrAt(s.byId[m.h], m.wk)]};--hb:${hue[mgrAt(s.byId[m.a], m.wk)]}"><div class="gmini">${badge(s.byId[m.h], 1)}<b>${sc(m.h)}</b><span>${m.on ? "Live" : m.live ? "In Progress" : m.win !== null ? "Final" : "Upcoming"}</span><b>${sc(m.a)}</b>${badge(s.byId[m.a], 1)}</div>
    <div class="gtabs">${tabs.map(([k, l]) => `<button data-gtab="${k}" aria-current="${t === k}">${l}</button>`).join("")}</div></div>`;
}
function gameTabBody(s, m, wk) {
  const t = state.gameTab || "stats";
  if (t === "lineups") { const w = watchHtml(s, m);
    return `${w ? `<div class="box owbox">${w}</div>` : ""}<div class="box lineups">${["h", "a"].map((k) => lineupCol(s, wk, m[k], m)).join("")}</div>`; }
  const c = wpChart(s, m);
  return `${c ? `<div class="wpwrap">${c}</div>` : ""}${teamStats(s, m)}`; // the graph first: it's what you want during a live game
}
// The page takes on your team's color, like Apple Sports does with My Teams
function tint() { const k = myTeam(), st = document.documentElement.style;
  if (k && hue[k] != null) { st.setProperty("--tint", hue[k]); st.setProperty("--glow", `hsl(${hue[k]} 55% 26%)`); } else { st.removeProperty("--tint"); st.removeProperty("--glow"); } }

function weekly(s) {
  // The rest of the regular-season schedule shows too, so upcoming weeks can be looked at before they're played
  const fut = s.done ? [] : [...new Set((s.future || []).filter((m) => m.a).map((m) => m.wk))].filter((w) => !s.weeks.includes(w)).sort((a, b) => a - b), all = [...s.weeks, ...fut];
  const wk = state.week && all.includes(state.week) ? state.week : (s.done ? s.weeks[0] : s.curWeek);
  state.week = wk;
  const bar = `<div class="weekbar" aria-label="Week">${all.map((w) => `<button data-week="${w}" class="${w > s.regWeeks ? "po" : ""}${fut.includes(w) ? " fut" : ""}" aria-current="${w === wk}" title="${esc(islandOf(s, w))}">${w === bowlWeek(s) ? "🏆 Bowl" : w > s.regWeeks ? (w === bowlWeek(s) - 1 ? "Semifinals" : "Playoffs R" + (w - s.regWeeks)) : "Wk " + w}</button>`).join("")}</div>`;
  // An upcoming week: its games with each team's record now and Luffy's early read (the season ratings), not clickable yet
  if (fut.includes(wk)) { const games = s.future.filter((m) => m.wk === wk && m.a).map((m) => ({ ...m, hp: 0, ap: 0, win: null, live: false }));
    const now = Object.fromEntries(asOf(s, Math.max(...s.weeks)).rows.map((x) => [x.t.id, x]));
    return bar + scoreList(s, wk, games, now, () => "", `Week ${wk} · ${esc(islandOf(s, wk))} · Upcoming`) + `<p class="note">Not played yet. Records are as they stand now; win chances are Luffy's early read from each team's season so far and firm up once lineups are set that week.</p>`; }
  const ms = s.matchups.filter((m) => m.wk === wk);
  // Record as it stood after this week's game (or going into it, if it's still live)
  const rec = Object.fromEntries(asOf(s, wk).rows.map((x) => [x.t.id, x]));
  // The open game gets its full sheet above the score list; every game stays a row in the list
  const om = ms.find((m) => state.open === `${wk}-${m.h}`);
  const sheet = om ? (() => { const m = om;
    return `<div class="box game open${stageClass(s, m)}">${stageHead(s, m)}<button data-open="${wk}-${m.h}" aria-expanded="true" class="herobtn" title="Close">${gameHero(s, m)}</button>${gameBar(s, m)}${showdownHtml(s, m)}${gameTabBody(s, m, wk)}</div>`; })() : "";
  const byes = s.byes.filter((b) => b.wk === wk).map((b) => `<span class="pill">${esc(s.byId[b.h].name)} has a bye</span>`).join(" ");
  const title = `${wk > s.regWeeks ? (wk === bowlWeek(s) ? "Championship Week" : roundName(s, ms[0] || {}) || "Playoffs") : `Week ${wk}`} · ${esc(islandOf(s, wk))}`;
  const grid = sheet + scoreList(s, wk, ms, rec, (m) => `data-open="${wk}-${m.h}"${state.open === `${wk}-${m.h}` ? ' aria-current="true"' : ""}`, title);
  const luffy = ms.some((m) => luffyPick(s, m, m.h) || luffyPick(s, m, m.a));
  return bar + `${grid}${byes ? `<p class="note">${byes}</p>` : ""}${luffy ? `<p class="note">🍖 Luffy's Pick</p>` : ""}<p class="note">Tap a game for its stats, the Bounty Board and both lineups.${ms.some((m) => kickedAt(s.byId[m.h], wk) || kickedAt(s.byId[m.a], wk)) ? " * Kicked for inactivity: the team played on without its manager, and the game still counts on his record." : ""}${!s.done ? " Scores for the week in progress are a snapshot from when the data was last pulled." : ""}</p>`;
}

function draft(s) {
  if (!s.draft.length) return `<p class="muted">No draft data.</p>`;
  const order = s.draft.filter((p) => p.rd === 1).sort((a, b) => a.rp - b.rp).map((p) => p.tm);
  const rounds = Math.max(...s.draft.map((p) => p.rd));
  const cols = `46px repeat(${order.length}, minmax(0, 1fr))`;
  let html = `<div class="poskey">${["QB", "RB", "WR", "TE", "K", "D/ST"].map((p) => `<span style="--pc:${posVar(p)}">${p}</span>`).join("")}</div>`;
  html += `<div class="box scroll"><div class="board" style="grid-template-columns:${cols}"><div></div>${order.map((id) => `<div class="hd">${badge(s.byId[id], 1)}<span>${esc(s.byId[id].name)}</span></div>`).join("")}`;
  for (let r = 1; r <= rounds; r++) {
    html += `<div class="rd">R${r}</div>`;
    for (const id of order) {
      const p = s.draft.find((x) => x.rd === r && x.tm === id);
      html += p ? `<div class="pick" data-go="p-${slug(p.n)}" style="--pc:${posVar(p.pos)};cursor:pointer" title="Pick ${p.pk}: ${esc(p.n)}"><b>${esc(p.n)}</b><small>${p.pk} · ${esc(p.pos)} ${esc(p.pro)}${p.keeper ? " · K" : ""}</small></div>` : `<div></div>`;
    }
  }
  html += `</div></div><p class="note">${s.draft.length} picks, ${rounds} rounds, ${order.length} teams. Columns follow the round 1 draft order.</p>`;
  return html;
}

function trades(s) {
  if (!s.trades.length) return `<p class="muted">No trades this season.</p>`;
  return `<div class="trades">${s.trades.map((tr) => {
    const [a, b] = tr.teams.map((id) => s.byId[id]);
    const got = (t) => (tr.got[t.id] || []);
    const col = (t) => `<div>${teamCell(t)}<ul>${got(t).length ? got(t).map(plItem).join("") : `<li class="muted">Players not recorded</li>`}</ul></div>`;
    return `<div class="box trade">${col(a)}<div class="arrow" aria-hidden="true">⇄</div>${col(b)}<div class="tmeta">Went through before week ${tr.wk} · each side lists what they received</div></div>`;
  }).join("")}</div><p class="note">ESPN keeps trade details behind a login, so these were reconstructed from week-to-week rosters and checked against each team's trade count.</p>`;
}

const addList = (a) => a.map((x) => { const [n, p] = x.split("|"); return `<div><span class="add">+</span> ${posTag(p)}${pn(n)}</div>`; }).join("") || `<span class="muted">—</span>`;
const dropList = (a) => a.map((x) => { const [n, p] = x.split("|"); return `<div><span class="drop">−</span> ${posTag(p)}${pn(n)}</div>`; }).join("") || `<span class="muted">—</span>`;
function moves(s) {
  const f = state.moveTeam;
  const list = s.moves.filter((m) => f === "all" || m.tm === +f).slice().reverse();
  const opts = `<option value="all">All Teams</option>` + s.teams.map((t) => `<option value="${t.id}"${String(f) === String(t.id) ? " selected" : ""}>${esc(t.name)}</option>`).join("");
  const counts = Object.fromEntries(s.teams.map((t) => [t.id, s.moves.filter((m) => m.tm === t.id).length]));
  const most = [...s.teams].sort((a, b) => counts[b.id] - counts[a.id])[0];
  const seasonPicks = PICKUPS.filter((x) => x.y === s.year).sort((a, b) => b.pts - a.pts).slice(0, 10);
  const picksBoard = seasonPicks.length ? `<section style="margin:0 0 24px"><div class="recs">${board(`Best Pickups of ${s.year}`, seasonPicks, (x) => f1(x.pts), pickupWho, pickupSub, `Undrafted players, points in their starts after the pickup (${PICKUP_MIN_STARTS}+ starts).`)}</div></section>` : "";
  return picksBoard + `<div class="filters"><label for="moveTeam" class="muted">Team</label><select id="moveTeam">${opts}</select><span class="note" style="margin:0">${list.length} moves · busiest: ${esc(most.name)} (${counts[most.id]})</span></div>
  <div class="box scroll"><table><thead><tr><th class="n">Wk</th><th>Team</th><th>Added</th><th>Dropped</th><th>Type</th></tr></thead><tbody>
  ${list.map((m) => `<tr><td class="n">${m.wk}</td><td>${teamCell(s.byId[m.tm])}</td>
    <td>${addList(m.add)}</td><td>${dropList(m.drop)}</td>
    <td><span class="pill">${m.kind}${m.bid ? " $" + m.bid : ""}</span></td></tr>`).join("")}
  </tbody></table></div>`;
}

function rosters(s) {
  const id = state.rosterTeam && s.byId[state.rosterTeam] ? state.rosterTeam : s.standings[0].id;
  state.rosterTeam = id;
  const wks = Object.keys(s.lineups).map(Number).filter((w) => (s.lineups[w] || {})[id]).sort((a, b) => a - b);
  const wk = wks.includes(+state.rosterWeek) ? +state.rosterWeek : "final";
  state.rosterWeek = wk;
  const pick = (n) => s.draft.find((p) => p.n === n);
  // How did this team get him? Last add/trade/draft for this team on or before that point
  const howGot = (n) => { const p = P[slug(n)]; if (!p) return ""; const lim = wk === "final" ? 99 : wk;
    const e = p.ev.filter((e) => e.y === s.year && e.t.id === id && e.type !== "drop" && e.wk <= lim).pop();
    if (!e) return `<span class="muted">—</span>`;
    if (e.type === "draft") { const dp = pick(n); return `Drafted <span class="muted num">R${dp.rd}·${dp.pk}</span>`; }
    return e.type === "trade" ? `Trade <span class="muted">${e.lab.toLowerCase()}</span>` : `Pickup <span class="muted">wk ${e.wk}</span>`; };
  const R = (wk === "final" ? s.rosters[id] || [] : s.lineups[wk][id]).slice().sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || b.pts - a.pts);
  return `<div class="weekbar">${s.standings.map((t) => `<button data-roster="${t.id}" aria-current="${t.id === id}" style="font-family:var(--f-body)">${esc(t.name)}</button>`).join("")}</div>
  <div class="filters"><label for="rosterWeek" class="muted">Roster as of</label><select id="rosterWeek"><option value="final">${s.done ? "End of season" : "Right now"}</option>${wks.map((w) => `<option value="${w}"${w === wk ? " selected" : ""}>NFL week ${w}</option>`).join("")}</select></div>
  <div class="box scroll"><table><thead><tr><th>Slot</th><th>Player</th><th>Pos</th><th>NFL</th><th>How They Got Him</th><th class="n">${wk === "final" ? "Season pts" : `Wk ${wk} pts`}</th></tr></thead><tbody>
  ${R.map((p) => `<tr class="${p.slot === "BN" || p.slot === "IR" ? "muted" : ""}"><td class="num muted">${esc(p.slot)}</td><td><b>${pn(p.n)}</b></td><td>${posTag(p.pos)}</td><td class="muted">${esc(p.pro)}</td><td>${howGot(p.n)}</td><td class="n">${f1(p.pts)}</td></tr>`).join("")}
  </tbody></table></div><p class="note">${wk === "final" ? (s.done ? "Final roster at season's end. Season points count everything the player scored that year, on any team." : "Current roster as of the last data pull. Season points count everything the player has scored this year, on any team.") : `Lineup and points for NFL week ${wk}. Bench players are dimmed.`}</p>`;
}

// ---------- Title odds (computed at build time in odds.js) ----------
const ODDS_METRIC = { c: "Win the Bowl", p: "Make Playoffs", l: "Finish Last" };
// (a playoff round over two NFL weeks with a point for each, 14.5 and 15, goes by the NFL week instead)
const wkLabel = (s, N) => (N > s.regWeeks && s.odds && oddsAxis(s).some((x) => x % 1) ? `Wk ${s.spans(Math.ceil(N))[Math.round((N % 1 || 1) * s.spans(Math.ceil(N)).length) - 1]}` : N === 0 ? "Draft" : N <= s.regWeeks ? `Wk ${N}` : N === s.regWeeks + 1 && s.playoffTeams > 2 ? "Semis" : "Final");
const pct1 = (v) => (v >= 99.95 ? "100%" : v > 0 && v < 0.5 ? "<1%" : `${Math.round(v)}%`);
// ---------- Game win chances ----------
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
// Ones to Watch: the players still to play whose game swings this matchup most, from the player sim
// ---------- The Bounty Board (Ones to Watch in the code), presented by the Baratie (a joke sponsor, after Sanji's floating restaurant) ----------
// The players whose games swing a matchup most, gold in the lineups. A Gear 5 is a game at or over his top-20% line
// (Luffy's peak form; the model is Luffy), a Seastoned one under his bottom-20% line once his game is over.
const OW = { bounty: ["📜", "The Bounty Board"], baratie: ["🍽️", "The Baratie"], gear5: ["🔥", "Gear 5"], seastone: ["🪨", "Seastoned"] };
const owLink = (k, label) => `<button class="mlink awl" data-go="ow-${k}">${label ?? OW[k][1]}</button>`;
// This game's picks: live ones while it's on, the ones frozen at kickoff once it's over. A two-week matchup (the
// semifinals) has a board for each NFL week, picked before that week's kickoff and graded on that week alone (sp on
// each pick; Sonny, December 2026): the week being played is the live one, the earlier one frozen
function gameBoards(s, m) {
  // One pick per team, whatever the data holds
  const one = (src, sp, locked, final) => { const watch = src && src.watch; if (!watch || !watch.length) return null;
    return { sp, watch: watch.filter((x, i) => watch.findIndex((y) => y.id === x.id) === i).map((x) => (sp ? { ...x, sp } : x)), stacks: src.stacks || [], scratched: src.scratched || [], locked, final }; };
  const sps = s.spans(m.wk), base = `${m.wk}-${m.h}-${m.a}`;
  if (sps.length === 1) { const saved = !m.live && (s.pregame || {})[base], b = one(saved || (m.live ? m : null), null, !!saved || !!m.watchLocked, !m.live); return b ? [b] : []; }
  const cur = m.watchSp ?? [...sps].reverse().find((sp) => s.lineups[sp]) ?? sps[0];
  return sps.map((sp, i) => (m.live && sp === cur ? one(m, sp, !!m.watchLocked, false) : !m.live || sp < cur ? one((s.pregame || {})[i ? `${base}-${sp}` : base], sp, true, true) : null)).filter(Boolean);
}
// One week's board (sp: its NFL week, in a two-week matchup), or the latest
function gameWatch(s, m, sp) { const bs = gameBoards(s, m); return (sp == null ? bs[bs.length - 1] : bs.find((b) => !b.sp || b.sp === sp)) || null; }
// How a pick is doing: his points across the game's NFL weeks (his board's week alone in a two-week matchup), whether he started, Gear 5 or Seastoned
function watchNow(s, m, x, final) {
  const ps = (x.sp ? [x.sp] : s.spans(m.wk)).map((sp) => ((s.lineups[sp] || {})[x.id] || []).find((q) => q.n === x.n)).filter(Boolean);
  if (!ps.length) return { gone: true };
  const last = ps[ps.length - 1], pts = sum(ps, (q) => q.pts || 0), g = final ? "done" : last.g;
  const started = ps.some((q) => q.slot !== "BN" && q.slot !== "IR");
  const gear5 = started && x.boomAt != null && g !== "pre" && pts >= x.boomAt, seastone = started && g === "done" && x.bustAt != null && pts < x.bustAt;
  return { pts, g, inj: last.inj, started, gear5, seastone };
}
// Every graded pick from finished games, for the wiki pages
function watchLog() {
  const out = [];
  for (const s of D.seasons) for (const k in s.pregame || {}) {
    const [wk, h, a, sp] = k.split("-").map(Number), m = s.matchups.find((y) => y.wk === wk && y.h === h && y.a === a);
    if (!m) continue;
    // A two-week matchup's first week is graded once the second is on, without waiting for the matchup
    const sps = s.spans(wk), want = sp || (sps.length > 1 ? sps[0] : null), b = gameBoards(s, m).find((b) => b.final && (b.sp || null) === want);
    if (!b || (!b.sp && (m.live || m.win === null))) continue;
    for (const x of b.watch) out.push({ s, m, x, ...watchNow(s, m, x, true) }); // benched picks are on the board but not graded
  }
  return out.sort((p, q) => q.s.year - p.s.year || q.m.wk - p.m.wk);
}
// ---------- Berries (฿), One Piece's money: player bounties, the panel's bankrolls, manager bounties (TREASURE; shown as their bounty) ----------
const berry = (v, short) => { const a = Math.abs(v), sg = v < 0 ? "−" : "";
  if (!short) return `${sg}฿${Math.round(a).toLocaleString("en-US")}`;
  return a >= 1e9 ? `${sg}฿${parseFloat((a / 1e9).toFixed(a >= 1e10 ? 0 : 2))}B` : a >= 1e6 ? `${sg}฿${Math.round(a / 1e6)}M` : `${sg}฿${Math.round(a / 1e3)}K`; };
// A bounty never goes down, like a wanted poster: ฿10M for every time on the board, more for every Gear 5 (how far
// past his line, times how much his game swung the matchup)
const BOUNTY = { posted: 10e6, gear5: 50e6, perPt: 5e6 };
const bountyGain = (r) => BOUNTY.posted + (r.gear5 ? (BOUNTY.gear5 + BOUNTY.perPt * Math.max(0, r.pts - r.x.boomAt)) * Math.min(2, Math.max(0.5, (r.x.boom - r.x.bust) / 40)) : 0);
let WLOG = null; const wlog = () => WLOG || (WLOG = watchLog());
const bountyOf = (name, year) => Math.round(sum(wlog().filter((r) => sameName(r.x.n, name) && (!year || r.s.year === year)), bountyGain) / 1e6) * 1e6;
// The panel bets berries on its picks: ฿100M each season; lean ฿5M, confident ฿10M, lock ฿25M, paid at Luffy's
// pregame odds (a winning bet on a 25% underdog pays 3 to 1, on a 75% favorite 1 to 3)
const STAKE = { lean: 5e6, confident: 10e6, lock: 25e6 }, BANKROLL = 100e6;
const betResult = (pr, ok, stake) => (ok ? (stake * (1 - pr)) / pr : -stake);
// Manager treasuries, every season since 2023: ฿10M a regular-season win (฿5M a tie, a ฿2M hit for a loss), ฿5M for
// Manager of the Week (the week's top score), ฿25M a playoff berth, ฿50M a playoff win, ฿50M for reaching the Buckaroo Bowl
// and ฿300M for winning it (the One Piece itself),
// ฿25M a manager award, ฿10M when his player wins a player award, ฿5M when his Bounty Board pick goes Gear 5, and a
// ฿25M fine for losing the Bum Bowl
const TREASURE = { win: 10e6, tie: 5e6, loss: -2e6, top: 5e6, berth: 25e6, playoff: 50e6, bowlTrip: 50e6, bowl: 300e6, mgrAward: 25e6, plyAward: 10e6, gear5: 5e6, bum: -25e6 };
let TREAS = null;
function treasuries() {
  if (TREAS) return TREAS;
  const T = {}, add = (k, y, v, why) => { const t = (T[k] = T[k] || { total: 0, by: {}, why: {} }); t.total += v; t.by[y] = (t.by[y] || 0) + v; t.why[why] = (t.why[why] || 0) + v; };
  for (const s of D.seasons) {
    const bum = bumGame(s), top = {};
    for (const m of s.played) { const po = m.tier && m.tier !== "NONE";
      for (const [id, p, op] of [[m.h, m.hp, m.ap], [m.a, m.ap, m.hp]]) { const k = mgrAt(s.byId[id], m.wk);
        if (!po) { if (m.win === id) add(k, s.year, TREASURE.win, "Wins"); else if (m.win === 0) add(k, s.year, TREASURE.tie, "Wins"); else add(k, s.year, TREASURE.loss, "Losses");
          if (s.spans(m.wk).length === 1 && (!top[m.wk] || p > top[m.wk].p)) top[m.wk] = { p, k }; }
        else if (m.tier === "WINNERS_BRACKET" && m.win === id) add(k, s.year, isBowl(s, m) ? TREASURE.bowl : TREASURE.playoff, isBowl(s, m) ? "Buckaroo Bowl" : "Playoff wins");
        if (bum === m && m.win !== id) add(k, s.year, TREASURE.bum, "Bum Bowl fine (Marines)"); } }
    for (const wk in top) add(top[wk].k, s.year, TREASURE.top, "Manager of the Week");
    // Playoff trips pay on their own (Sonny: making the playoffs matters, not only winning there): a berth once ESPN has made
    // the regular season official (its seeds lag a week settled early), a Bowl trip once the Bowl's two teams are set
    const regOver = s.done || (!(s.future || []).some((m) => m.wk <= s.regWeeks) && !s.matchups.some((m) => m.wk <= s.regWeeks && (m.win === null || m.live || m.early)));
    if (regOver) for (const t of s.teams) if (t.seed && t.seed <= s.playoffTeams) add(mgrAt(t, s.regWeeks), s.year, TREASURE.berth, "Playoff berths");
    const bg = s.matchups.find((m) => isBowl(s, m) && m.h && m.a);
    if (bg) for (const id of [bg.h, bg.a]) add(mgrAt(s.byId[id], bg.wk), s.year, TREASURE.bowlTrip, "Bowl trips");
    // Awards pay once a season is over
    if (s.done) { for (const w of Object.values(seasonMgrAwards(s))) if (w && w.ks) add(w.ks[0], s.year, TREASURE.mgrAward, "Manager awards");
      for (const [k, w] of Object.entries(seasonAwards(s))) if (w && w.t && k !== "foxy") add(mgrAt(w.t, s.regWeeks), s.year, TREASURE.plyAward, "Player awards"); }
  }
  for (const r of wlog()) if (r.gear5) add(mgrAt(r.s.byId[r.x.id], r.m.wk), r.s.year, TREASURE.gear5, "Gear 5s");
  return (TREAS = T);
}
// One pick's row: what his game means for his team, then (once it's locked at kickoff) how it's going
function watchLine(s, m, x, gw) {
  const who = esc(mgrName(mgrAt(s.byId[x.id], m.wk))), st = gw.stacks.find((k) => k.id === x.id && (k.qb === x.n || k.rec === x.n));
  const marks = x.boomAt != null ? `If he scores <b>${x.boomAt}+</b>, ${who} wins <b>${x.boom}%</b> · under <b>${x.bustAt}</b>, <b>${x.bust}%</b>` : `If he has a Gear 5, ${who} wins <b>${x.boom}%</b> · Seastoned, <b>${x.bust}%</b>`;
  let now = "";
  if (gw.locked) { const n = watchNow(s, m, x, gw.final), hurt = n.inj ? ` · <b class="inj">${injTag(n.inj)}</b>` : "";
    now = n.gone ? "Off the Roster" : !n.started ? "Benched" : n.g === "pre" ? `Yet to Play${hurt}` : `<b>${f1(n.pts)}</b> pts${n.g === "on" ? " · In Play" : n.g === "done" ? " · Final" : ""}${n.gear5 ? ` · ${OW.gear5[0]} Gear 5` : n.seastone ? ` · ${OW.seastone[0]} Seastoned` : ""}${hurt}`;
    now = `<br><small class="wstat${n.gear5 ? " hit" : n.seastone ? " miss" : ""}">${now}</small>`; }
  return `<div class="wrow">${badge(s.byId[x.id], 1)}<span><b class="wname">${pn(x.n)}</b> <small class="muted">${esc(x.pos)} · ${esc(x.pro)}${x.proj != null ? ` · proj ${f1(x.proj)}` : ""}</small><br><small>${marks}${st ? ` · <span class="pill">Stack: ${esc(st.qb === x.n ? st.rec : st.qb)}</span>` : ""}</small>${now}</span></div>`;
}
// Every board this game has, the week being played first (a two-week matchup's say which NFL week)
function watchHtml(s, m) { return gameBoards(s, m).reverse().map((gw) => boardHtml(s, m, gw)).join(""); }
function boardHtml(s, m, gw) {
  const tip = "The players whose games swing this matchup most, one per team. The point lines are each player's top-20% and bottom-20% outcomes, from his projection, his position and his own history.";
  const sub = `<span class="muted" style="text-transform:none;letter-spacing:0;font-weight:500">· presented by ${owLink("baratie", "the Baratie")} ${OW.baratie[0]} · `
    + `${gw.sp ? `NFL week ${gw.sp} · ` : ""}${gw.final ? "picked at kickoff, graded · " : gw.locked ? "picked at kickoff · " : ""}${owLink("gear5")} = his top 20%, ${owLink("seastone")} = his bottom 20%</span>`;
  const scratched = gw.scratched.map((x) => `<p class="note">${OW.bounty[0]} ${pn(x.n)} was scratched before his game (${esc(x.why)}), and ${pn(x.by)} took his place on the board.</p>`).join("");
  return `<div class="watch"><div class="k" title="${tip}">${owLink("bounty", "The Bounty Board")} ${sub}</div>${gw.watch.map((x) => watchLine(s, m, x, gw)).join("")}${scratched}</div>`;
}
// Chance the home team wins (0-1). Live games use ESPN's live projected finals, with less
// uncertainty the less there is left to play; otherwise team strength going into the week.
function winProb(s, m) {
  if (!s.odds || !m.a) return null;
  // This week's games: the player-by-player sim (players.js), before and during the games
  if (m.live && m.psim != null) return m.psim;
  const sd = s.odds.sd || 20;
  if (m.live && m.hproj != null) {
    const full = m.hproj + m.aproj, left = Math.max(0, m.hproj - m.hp) + Math.max(0, m.aproj - m.ap);
    // Per-player uncertainty from the build when we have it, otherwise scale by how much is left
    const spread = m.hvar != null ? Math.sqrt(m.hvar + m.avar) : sd * Math.SQRT2 * Math.sqrt(full > 0 ? Math.min(1, left / full) : 0), diff = m.hproj - m.aproj;
    return spread < 0.01 ? (diff > 0 ? 1 : diff < 0 ? 0 : 0.5) : Phi(diff / spread);
  }
  let i = -1;
  s.odds.weeks.forEach((N, j) => { if (N <= m.wk - 1) i = j; });
  if (i < 0) return null;
  // Next week's game uses the lineups as set; games further out use the wider long-run strengths
  const near = m.wk === s.odds.weeks[i] + 1 || !s.odds.t[m.h].far, k = near ? "str" : "far", spread = near ? sd : s.odds.farSd || sd;
  const len = s.spans(m.wk).length, mh = s.odds.t[m.h][k][i], ma = s.odds.t[m.a][k][i];
  return Phi(((mh - ma) * len) / (spread * Math.sqrt(2 * len)));
}
// A decided game is exactly 100% or 0%; only a near-certain one reads >99% or <1%
// ESPN's injury designation, as the short tag ESPN shows (Q, D, O, IR)
const injTag = (s) => ({ QUESTIONABLE: "Q", DOUBTFUL: "D", OUT: "O", INJURY_RESERVE: "IR", SUSPENSION: "SSPD", DAY_TO_DAY: "DTD" })[s] || s;
const winPct = (p) => (p >= 1 ? "100%" : p <= 0 ? "0%" : p >= 0.995 ? ">99%" : p <= 0.005 ? "<1%" : `${Math.round(p * 100)}%`);
// Settled once the team behind has nobody left to play
const settled = (m) => m.hleft != null && m.aleft != null && m.hp !== m.ap && (m.hp < m.ap ? m.hleft : m.aleft) === 0;
const luffyPick = (s, m, id) => { const p = teamWin(s, m, id); return m.win === null && p != null && p > 0.5 && !settled(m); };
// Starters still going across both teams: "2 in play · 1 to go" (in play = his NFL game is on now)
const leftLabel = (m) => { const left = (m.hleft || 0) + (m.aleft || 0), on = (m.hplay || 0) + (m.aplay || 0);
  return left ? ` · ${[on && `${on} in play`, left - on && `${left - on} to go`].filter(Boolean).join(" · ")}` : ""; };
const teamWin = (s, m, id) => { const p = winProb(s, m); return p == null ? null : id === m.h ? p : 1 - p; };
// What happened to a team between checkpoints N-1 and N
function oddsReason(s, id, N) {
  const bits = [];
  const g = s.matchups.find((m) => m.wk === N && (m.h === id || m.a === id) && m.win !== null && !m.live);
  if (g) { const mine = g.h === id ? g.hp : g.ap, theirs = g.h === id ? g.ap : g.hp, opp = s.byId[g.h === id ? g.a : g.h];
    bits.push(`${g.win === id ? "Beat" : g.win === 0 ? "Tied" : "Lost to"} ${esc(opp.name)} ${f1(mine)}–${f1(theirs)}`); }
  for (const tr of s.trades.filter((t) => t.wk === N + 1 && t.teams.includes(id))) { const got = (tr.got[id] || []).map((x) => esc(x.split("|")[0])); if (got.length) bits.push(`Traded for ${got.join(", ")}`); }
  const adds = s.moves.filter((m) => m.tm === id && m.wk === N + 1).flatMap((m) => m.add.map((x) => esc(x.split("|")[0])));
  if (adds.length) bits.push(`Picked up ${adds.slice(0, 3).join(", ")}${adds.length > 3 ? ` +${adds.length - 3}` : ""}`);
  return bits.join(" · ");
}
// Odds chart frame (SVG units), shared by the chart and its hover readout
const OC = { W: 800, H: 300, L: 40, R: 16, T: 14, B: 34 };
// Odds by day: each day's latest odds (week-end odds before daily saving began), with each trade marked on its day
function oddsDailyChart(s, key) {
  const D_ = s.oddsDaily, days = Object.keys(D_.days).sort(), { W, H, L, R, T, B } = OC, mi = { c: 0, p: 1, l: 2 }[key];
  const t0 = Date.parse(days[0]), t1 = Date.parse(days[days.length - 1]), x = (d) => L + (t1 === t0 ? 0 : ((Date.parse(d) - t0) * (W - L - R)) / (t1 - t0)), y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  const md = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const focus = state.oddsFocus;
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="oddschart" role="img" aria-label="${ODDS_METRIC[key]} odds by day">`;
  for (const v of [0, 25, 50, 75, 100]) svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}%</text>`;
  // The playoffs, shaded from the day the regular season ended
  const po = s.curWeek > s.regWeeks || s.done ? days.find((d) => D_.days[d].wk >= s.regWeeks) : null;
  if (po && po < days[days.length - 1]) svg += `<rect x="${x(po)}" y="${T}" width="${x(days[days.length - 1]) - x(po)}" height="${H - T - B}" class="pozone"/><text x="${(x(po) + x(days[days.length - 1])) / 2}" y="${T + 12}" class="ax" text-anchor="middle">Playoffs</text>`;
  // Date labels evenly spaced in time (saved days bunch up lately, so picking them by position piles labels on top of each other)
  const ticks = Math.min(6, Math.max(1, Math.round((t1 - t0) / 864e5)));
  for (let k = 0; k <= ticks; k++) { const d = new Date(t0 + ((t1 - t0) * k) / ticks).toISOString().slice(0, 10); svg += `<text x="${x(d)}" y="${H - 10}" class="ax" text-anchor="${k === 0 ? "start" : k === ticks ? "end" : "middle"}">${md(d)}</text>`; }
  // Trades, marked on the day they first showed up
  const nm = (id) => esc(s.byId[id] ? s.byId[id].name : "");
  for (const [k, d] of Object.entries(D_.trades || {})) { const tr = s.trades.find((t) => `${t.wk}-${[...t.teams].sort((a, b) => a - b).join("-")}` === k); if (!tr || d < days[0]) continue;
    const who = tr.teams.map((id) => `${nm(id)} got ${(tr.got[id] || []).map((p) => esc(p.split("|")[0])).join(", ")}`).join("; ");
    svg += `<g class="trademark"><title>${md(d)} trade: ${who}</title><line x1="${x(d)}" x2="${x(d)}" y1="${T}" y2="${H - B}"/><text x="${x(d)}" y="${T + 10}" text-anchor="middle">⇄</text></g>`; }
  const order = [...s.teams].sort((a, b) => (a.id === focus) - (b.id === focus));
  for (const t of order) {
    const pts = days.filter((d) => D_.days[d].teams[t.id]).map((d) => [x(d), y(D_.days[d].teams[t.id][mi])]);
    if (!pts.length) continue; const [lx, ly] = pts[pts.length - 1], dim = focus && focus !== t.id;
    svg += `<g style="--h:${hue[t.mgr]}" class="ln${dim ? " dim" : ""}${focus === t.id ? " on" : ""}"><title>${esc(t.name)}</title><polyline points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")}"/><circle cx="${lx}" cy="${ly}" r="4"/></g>`;
  }
  return svg + `<line class="hoverline" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/></svg>`;
}
// The chart's weeks: every point so far, plus (once a season's playoffs are on) the playoff weeks still to come, so the
// shaded playoffs run all the way to the Bowl
function oddsAxis(s) {
  const o = s.odds, last = o.weeks[o.weeks.length - 1]; if (s.done || !(s.curWeek > s.regWeeks)) return o.weeks;
  const out = [...o.weeks];
  for (let mp = s.regWeeks + 1; mp <= bowlWeek(s); mp++) { const k = s.spans(mp).length; for (let j = 1; j <= k; j++) if (mp - 1 + j / k > last) out.push(mp - 1 + j / k); }
  return out;
}
function oddsChart(s, key) {
  const o = s.odds, { W, H, L, R, T, B } = OC, ax = oddsAxis(s);
  const done = o.weeks.length, n = ax.length, x = (i) => L + (n === 1 ? 0 : (i * (W - L - R)) / (n - 1)), y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  const focus = state.oddsFocus;
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="oddschart" role="img" aria-label="${ODDS_METRIC[key]} odds by week">`;
  for (const v of [0, 25, 50, 75, 100]) svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}%</text>`;
  if (s.regWeeks < ax[n - 1]) svg += `<rect x="${x(s.regWeeks)}" y="${T}" width="${x(n - 1) - x(s.regWeeks)}" height="${H - T - B}" class="pozone"/><text x="${(x(s.regWeeks) + x(n - 1)) / 2}" y="${T + 12}" class="ax" text-anchor="middle">Playoffs</text>`;
  const step = n > 12 ? 2 : 1;
  ax.forEach((N, i) => { if (i % step === 0 || i === n - 1 || (N > s.regWeeks && ax.some((w) => w % 1))) svg += `<text x="${x(i)}" y="${H - 10}" class="ax" text-anchor="middle">${wkLabel(s, N).replace("Wk ", "")}</text>`; });
  const order = [...s.teams].sort((a, b) => (a.id === focus) - (b.id === focus));
  for (const t of order) {
    const v = o.t[t.id][key], pts = v.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
    const dim = focus && focus !== t.id;
    svg += `<g style="--h:${hue[t.mgr]}" class="ln${dim ? " dim" : ""}${focus === t.id ? " on" : ""}"><polyline points="${pts}"/><circle cx="${x(done - 1)}" cy="${y(v[done - 1])}" r="4"/></g>`;
  }
  return svg + `<line class="hoverline" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/></svg>`;
}
function oddsTab(s) {
  const o = s.odds;
  if (!o) return `<p class="muted">Not enough data to simulate this season yet.</p>`;
  const key = ODDS_METRIC[state.oddsKey] ? state.oddsKey : "c";
  const n = o.weeks.length, last = n - 1;
  const rows = [...s.teams].sort((a, b) => o.t[b.id][key][last] - o.t[a.id][key][last] || o.t[b.id].c[last] - o.t[a.id].c[last]);
  const daily = s.oddsDaily && Object.keys(s.oddsDaily.days).length > 1, byDay = daily && state.oddsSpan === "day";
  const pills = `<div class="weekbar" style="margin:0">${Object.entries(ODDS_METRIC).map(([k, l]) => `<button data-oddskey="${k}" aria-current="${k === key}">${l}</button>`).join("")}</div>${daily ? `<div class="weekbar" style="margin:6px 0 0">${[["week", "By week"], ["day", "By day"]].map(([k, l]) => `<button data-oddsspan="${k}" aria-current="${(byDay ? "day" : "week") === k}">${l}</button>`).join("")}</div>` : ""}`;
  const legend = `<div class="box scroll"><table><thead><tr><th>Team</th><th class="n">Draft Day</th><th class="n">Best</th><th class="n">Worst</th><th class="n">Last Week</th><th class="n">${s.done ? "Final" : "Now"}</th></tr></thead><tbody>
    ${rows.map((t) => { const v = o.t[t.id][key], d = last ? v[last] - v[last - 1] : 0;
      return `<tr class="${state.oddsFocus === t.id ? "sel" : ""}"><td><button class="mlink team" data-oddsteam="${t.id}" style="min-width:0">${badge(t, 1)}<span><b>${esc(t.name)}</b><small>${mgrName(t.mgr)}</small></span></button></td>
      <td class="n">${pct1(v[0])}</td><td class="n">${pct1(Math.max(...v))} <span class="muted">${wkLabel(s, o.weeks[v.indexOf(Math.max(...v))])}</span></td><td class="n">${pct1(Math.min(...v))}</td>
      <td class="n ${d > 0.5 ? "w" : d < -0.5 ? "l" : "muted"}">${d > 0.5 ? "▲" : d < -0.5 ? "▼" : ""} ${Math.abs(d) >= 0.5 ? Math.round(Math.abs(d)) + " pts" : "—"}</td><td class="n"><b>${pct1(v[last])}</b></td></tr>`; }).join("")}</tbody></table></div>`;
  // Biggest week-to-week swings in title odds
  const swings = [];
  for (const t of s.teams) { const v = o.t[t.id].c; for (let i = 1; i < n; i++) if (o.weeks[i] <= s.regWeeks) swings.push({ t, N: o.weeks[i], from: v[i - 1], to: v[i], d: v[i] - v[i - 1] }); }
  const sw = (list, up) => list.map((x) => `<li><span>${badge(x.t, 1)} <b>${esc(x.t.name)}</b> <span class="muted">· after week ${x.N}</span><small class="ctx sub">${oddsReason(s, x.t.id, x.N) || "No game or moves recorded"}</small></span><span class="num ${up ? "w" : "l"}">${pct1(x.from)} → ${pct1(x.to)}</span></li>`).join("");
  const ups = [...swings].sort((a, b) => b.d - a.d).slice(0, 8).filter((x) => x.d > 0), downs = [...swings].sort((a, b) => a.d - b.d).slice(0, 8).filter((x) => x.d < 0);
  return `<div class="vhead" style="margin-bottom:12px"><div><h3 style="margin:0">${{ c: "Chances to Win the Buckaroo Bowl", p: "Chances to Make the Playoffs", l: "Chances to Finish Last" }[key]}, ${byDay ? "Day by Day" : "Week by Week"}</h3><p>${s.done ? "How the race looked at every point of the season." : byDay ? "Updated every day with lineup moves, pickups and trades, not just after games." : s.curWeek > s.regWeeks ? "Live through the playoffs: every score and lineup move counts as it happens." : `Updated after every finished week. Week ${s.curWeek} counts once its games are final.`} Click a team to highlight it.</p></div>${pills}</div>
  ${byDay ? `<div class="box oddswrap" data-y="${s.year}" data-key="${key}" data-span="day" style="padding:10px 8px 4px">${oddsDailyChart(s, key)}<div class="oddstip" hidden></div></div><p class="note">Each day's latest odds, updated with every lineup move, pickup and trade; ⇄ marks the day a trade went through (hover it for the details). Before ${new Date(Object.keys(s.oddsDaily.days).sort().find((d) => !s.oddsDaily.days[d].weekly) + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}, points are each week's final odds.</p>` : `<div class="box oddswrap" data-y="${s.year}" data-key="${key}" style="padding:10px 8px 4px">${oddsChart(s, key)}<div class="oddstip" hidden></div></div>`}
  <section style="margin-top:16px">${legend}</section>
  <section><h3>Biggest Swings in Title Odds</h3><div class="recs">
    <div class="box rec"><div class="k">Biggest Jumps</div><ol class="swing">${sw(ups, true) || "<li class=muted>None</li>"}</ol></div>
    <div class="box rec"><div class="k">Biggest Drops</div><ol class="swing">${sw(downs, false) || "<li class=muted>None</li>"}</ol></div></div>
  <p class="note">How it works: after each week the rest of the season, playoffs included, is played out ${o.sims.toLocaleString()} times. A team's strength blends its scoring so far (pulled toward the league average early on) with ESPN's projection for its next starting lineup, so pickups and trades move the needle right away. Weekly scores vary by about ${Math.round(o.sd)} points either way. Pickups and trades listed with a week are the ones made before the next game.</p></section>`;
}

// ---------- In-game win chance chart (points saved by each update during games) ----------
// Full-size frame (SVG units), shared by the chart and its hover readout
const WPC = { W: 800, H: 228, L: 6, R: 68, T: 18, B: 40 }; // T and B leave room for the touchdown markers outside the plot
function wpChart(s, m, mini) {
  const pts = (s.wp || {})[`${m.wk}-${m.h}-${m.a}`];
  // No graph yet: say it's coming only while the game is being played; before kickoff or for a game that
  // finished without one (before live tracking began), leave the section out
  const playing = m.live && (m.on || m.hp || m.ap);
  if (!pts || pts.length < 2) return mini || !playing ? "" : `<p class="note" style="margin:10px 14px">The win chance graph fills in while the game is played. It updates about every 5 minutes during games.</p>`;
  const { W, L, R } = WPC, H = mini ? 60 : WPC.H, T = mini ? 8 : WPC.T, B = mini ? 8 : WPC.B;
  const n = pts.length, x = (i) => L + (i * (W - L - R)) / (n - 1), y = (p) => T + (1 - p) * (H - T - B), mid = y(0.5);
  const th = s.byId[m.h], ta = s.byId[m.a], id = `wp${s.year}x${m.wk}x${m.h}x${m.a}${mini ? "m" : ""}`;
  const mh = mgrAt(th, m.wk), ma = mgrAt(ta, m.wk);
  const line = pts.map((q, i) => `${x(i).toFixed(1)},${y(q[1]).toFixed(1)}`).join(" ");
  const area = `${x(0)},${mid} ${line} ${x(n - 1)},${mid}`;
  // Above the middle line is the home team's side, below is the away team's
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="wpchart${mini ? " mini" : ""}"${mini ? ' preserveAspectRatio="none"' : ""} role="img" aria-label="Win chance during the game">
    <defs><clipPath id="${id}t"><rect x="0" y="0" width="${W}" height="${mid}"/></clipPath><clipPath id="${id}b"><rect x="0" y="${mid}" width="${W}" height="${H}"/></clipPath></defs>
    <polygon points="${area}" class="wparea" style="--h:${hue[mh]}${gray(mh)}" clip-path="url(#${id}t)"/>
    <polygon points="${area}" class="wparea" style="--h:${hue[ma]}${gray(ma)}" clip-path="url(#${id}b)"/>
    <line x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}" class="wpmid"/>
    <polyline points="${line}" class="wpline"/>`;
  if (!mini) {
    let prev = "";
    pts.forEach((q, i) => { const d = new Date(q[0]).toLocaleDateString(undefined, { weekday: "short" }); if (d !== prev) { svg += `<line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}" class="wpday"/><text x="${x(i) + 4}" y="${H - 9}" class="ax">${d}</text>`; prev = d; } });
    // Touchdowns: a dot just outside the plot (home above, away below) with a tick to the line, at the update that saw it
    pts.forEach((q, i) => { for (const side of [0, 1]) if ((q[4] || []).some((t) => t[0] === side && /TD/.test(t[3]))) {
      const k = side ? ma : mh, edge = side ? H - B + 8 : T - 9;
      svg += `<g class="wptd" style="--h:${hue[k]}${gray(k)}"><line x1="${x(i)}" x2="${x(i)}" y1="${edge}" y2="${y(q[1])}"/><circle cx="${x(i)}" cy="${edge}" r="4.5"/></g>`; } });
    const last = pts[n - 1][1];
    // The hover cursor: later updates fade, and the percentages follow it
    svg += `<rect class="wpfuture" x="${W - R}" y="0" width="0" height="${H - B}"/><line class="wpcur" x1="${W - R}" x2="${W - R}" y1="${T}" y2="${H - B}" style="display:none"/><circle class="wpdot" cx="${x(n - 1)}" cy="${y(last)}" r="5"/>`;
    svg += `<text x="${W - R + 8}" y="${T + 14}" class="ax big wph">${winPct(last)}</text><text x="${W - R + 8}" y="${H - B - 2}" class="ax big wpa">${winPct(1 - last)}</text>`;
  }
  svg += "</svg>";
  if (mini) return `<div class="wpmini">${svg}</div>`;
  return `<div class="wphead"><span>${badge(th, 1)} ${esc(nameAt(th, m.wk))}</span><b>Win Chance</b><span>${esc(nameAt(ta, m.wk))} ${badge(ta, 1)}</span></div>
    <div class="wpscrubbed" data-wp="${s.year}|${m.wk}|${m.h}|${m.a}" data-n="${n}">${svg}
    <div class="wpread">${wpRead(s, m, pts, n - 1)}</div></div>`;
}
// What the readout shows for one update: the time, the score, the win chance and how it moved, and the plays behind it
function wpRead(s, m, pts, i) {
  const q = pts[i], was = i ? pts[i - 1] : null, th = s.byId[m.h], ta = s.byId[m.a];
  const t = new Date(q[0]).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
  const home = q[1] >= 0.5, lead = home ? [th, q[1]] : [ta, 1 - q[1]], fin = i === pts.length - 1 && (q[1] === 0 || q[1] === 1 || q[1] === 0.5);
  // How far the leader's chance moved since the update before
  const mv = was ? Math.round((q[1] - was[1]) * 100) * (home ? 1 : -1) : 0;
  const plays = (q[4] || []).map(([side, nm, g, tg]) => { const k = mgrAt(side ? ta : th, m.wk);
    return `<span class="wpplay1" style="--h:${hue[k]}${gray(k)}">${tg ? `<b>${tg === "TO" ? "Turnover" : tg === "INJ" ? "🚑 Hurt" : tg}</b> ` : ""}${esc(nm)} <span class="num">${g > 0 ? "+" : ""}${f1(g)}</span></span>`; }).join("");
  return `<div class="wpline1"><span class="muted">${fin ? "Final" : t}</span>
    <span class="wpsc num">${badge(th, 1)} ${f1(q[2])} – ${f1(q[3])} ${badge(ta, 1)}</span>
    <span>${fin ? (q[1] === 0.5 ? "Tie" : `${esc(nameAt(lead[0], m.wk))} win`) : `${esc(nameAt(lead[0], m.wk))} <b>${winPct(lead[1])}</b>${mv ? ` <span class="wpmv">${mv > 0 ? "▲" : "▼"}${Math.abs(mv)}</span>` : ""}`}</span></div>${plays ? `<div class="wpplays">${plays}</div>` : ""}`;
}
// Rewinding the chart: fade what came later, move the dot and the percentages, rewrite the readout
function wpScrub(box, i) {
  const [y, wk, h, a] = box.dataset.wp.split("|").map(Number), s = S[y], m = s.matchups.find((g) => g.wk === wk && g.h === h && g.a === a);
  const pts = s.wp[`${wk}-${h}-${a}`], n = pts.length, { W, L, R, T, B, H } = WPC;
  i = Math.max(0, Math.min(n - 1, i));
  const x = L + (i * (W - L - R)) / (n - 1), yy = T + (1 - pts[i][1]) * (H - T - B), end = i === n - 1;
  const svg = box.querySelector("svg"), set = (sel, at) => { const el = svg.querySelector(sel); for (const k in at) el.setAttribute(k, at[k]); return el; };
  set(".wpfuture", { x, width: W - R - x });
  set(".wpcur", { x1: x, x2: x }).style.display = end ? "none" : "";
  set(".wpdot", { cx: x, cy: yy });
  svg.querySelector(".wph").textContent = winPct(pts[i][1]); svg.querySelector(".wpa").textContent = winPct(1 - pts[i][1]);
  box.querySelector(".wpread").innerHTML = wpRead(s, m, pts, i);
}
// ---------- League-wide views ----------
function trophies() {
  const cards = [...years].reverse().map((y) => {
    const s = S[y], n = y - D.firstYear + 1;
    if (!s) return `<div class="box bowl locked"><div class="rn">${roman(n)}</div><div class="yr2">${y} · not loaded yet</div><p class="muted" style="margin:0">Needs a league login to pull from ESPN.</p></div>`;
    if (!s.done) { const l = s.standings[0]; return `<button class="box bowl" data-go="${y}" style="text-align:left;cursor:pointer"><div class="rn">${roman(n)}</div><div class="yr2">${y} · in progress</div>
      <dl><dt>Leader</dt><dd>${esc(l.name)}</dd><dt>Manager</dt><dd>${mgrName(l.mgr)}</dd><dt>Record</dt><dd class="num">${l.w}-${l.l}</dd></dl></button>`; }
    const by = (r) => s.teams.find((t) => t.final === r);
    const c = by(1), ru = by(2), last = by(s.teams.length);
    return `<button class="box bowl" data-go="${y}" style="text-align:left;cursor:pointer"><div class="rn">${roman(n)}</div><div class="yr2">${y}</div>
      <dl><dt>Champion</dt><dd>${esc(c.name)} · ${mgrName(c.mgr)}</dd>${ru ? `<dt>Runner-up</dt><dd>${esc(ru.name)}</dd>` : ""}${last ? `<dt>Last place</dt><dd>${esc(last.name)}</dd>` : ""}</dl></button>`;
  }).join("");
  const champs = PEOPLE.map((k) => [k, mgrStats(k).titles.length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
  const H = HISTORY && HISTORY.chapters, open = state.histOpen;
  const history = H ? `<section class="box history"><div class="eyebrow">The Story So Far</div><h2 class="headline" style="margin:6px 0 4px">${esc(HISTORY.title)}</h2><p class="dek big" style="margin-bottom:14px">${esc(HISTORY.dek)}</p>
    <div class="artbody">${(open ? H : H.slice(0, 1)).map((c) => `<h3>${esc(c.heading)}</h3>${c.body.map((p) => `<p>${esc(p)}</p>`).join("")}`).join("")}</div>
    <button class="morebtn" data-hist="1">${open ? "Show less ▲" : `Read the full history · ${H.length} chapters ▼`}</button>${open ? aiNote : ""}</section>` : "";
  return `<div class="vhead"><div><div class="eyebrow">Trophy Room</div><h2>The Buckaroo Bowls</h2><p>Every championship since the league started in ${D.firstYear}.</p></div></div>${rafters(years.filter((y) => S[y] && S[y].done))}${history}
    <div class="bowls">${cards}</div>
    <section><h3>Rings by Manager</h3>${champs.length ? `<div class="box scroll"><table><tbody>${champs.map(([k, n]) => `<tr><td><button class="mlink team" data-go="mgr-${k}">${mbadge(k)}<b>${mgrName(k)}</b></button></td><td class="n rings">${"🏆".repeat(n)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No completed seasons loaded yet. Champions show up here as past seasons are added.</p>`}</section>${((ys) => (ys.length ? `<section><h3>Hall of Shame</h3><p class="muted" style="margin-top:-4px">Every Bum Bowl loser, fined ${berry(-TREASURE.bum, 1)} by the Marines. Each year a new low; repeat offenders are marked.</p>${shameRow(ys)}</section>` : ""))(years.filter((y) => S[y] && S[y].done && bumLoser(S[y])))}`;
}

