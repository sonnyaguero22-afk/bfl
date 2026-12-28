// ---------- Odds page (top menu): one season at a time, newest first ----------
// Playoff Picture: the bracket if the season ended today (seeds, projected matchups, what next week is worth,
// clinches), with the teams still chasing a spot beside it
function pictureHtml(s) {
  if (s.done || s.curWeek > s.regWeeks) return ""; // the played bracket lives on the season's Playoffs tab
  const P = s.odds && s.odds.picture;
  if (!P) return "";
  const po = s.playoffTeams, rows = s.standings, cut = rows[po - 1], nm = (id) => esc(s.byId[id].name);
  const last = (id, k) => { const a = s.odds.t[id][k]; return a[a.length - 1]; };
  const pct = (v) => (v == null ? "—" : pct1(v));
  const gb = (t) => { const d = ((cut.w - t.w) + (t.l - cut.l)) / 2; return d <= 0 ? "" : `${d % 1 ? d.toFixed(1) : d} GB`; };
  const rec = (t) => `${t.w}-${t.l}${t.t ? "-" + t.t : ""}`;
  const scen = (id) => ((P.scenarios || {})[id] || []).map((x) => `${x.clinches ? "Clinches" : "Eliminated"} with ${x.with.map((w) => w.winner === +id ? "a win" : w.loser === +id ? "a loss" : `${nm(w.winner)} over ${nm(w.loser)}`).join(" and ")}`).join(" · ");
  const tags = (id) => { const st = (P.status || {})[id], sd = (P.seed || {})[id];
    const quiet = [st && st.startsWith("all but") ? st : "", sd && sd.startsWith("all but") ? "all but the No. 1 seed" : ""].filter(Boolean);
    return quiet.length ? `<small class="muted" title="Settled on every result left unless a points-for tiebreak swings far past anyone's pace">${quiet.join(", ")}</small>` : ""; };
  const stake = (id) => { const x = P.teams[id]; return x && x.ifWin.p != null && x.ifLose.p != null ? `${pct(x.ifWin.p)} with a win · ${pct(x.ifLose.p)} with a loss` : ""; };
  // A projected playoff game: long-run strengths, played with the wider spread for games weeks away
  const beats = (a, b) => Phi((last(a.id, "far") - last(b.id, "far")) / ((s.odds.farSd || 40) * Math.SQRT2));
  const card = (t, seed, p) => `<div class="bteam${(P.status || {})[t.id] === "clinched" ? " in" : ""}"><span class="sd num">${seed}</span>${badge(t, 1)}<div><b>${markTag(s, t.id)}${esc(t.name)}</b> ${tags(t.id)}<small class="muted">${mgrName(t.mgr)} · ${rec(t)}</small><small class="muted">Playoffs ${pct(last(t.id, "p"))} · Title ${pct(last(t.id, "c"))}</small>${scen(t.id) ? `<small>${scen(t.id)}</small>` : ""}</div>${p != null ? `<span class="bp num">${Math.round(p * 100)}%</span>` : ""}</div>`;
  const game = (a, b, sa, sb) => { const p = beats(a, b); return `<div class="bgame">${card(a, sa, p)}${card(b, sb, 1 - p)}</div>`; };
  const tbd = (label) => `<div class="bteam tbd"><span class="sd"></span><div><small class="muted">${label}</small></div></div>`;
  const sd = rows.slice(0, po);
  let r1 = "", fin = "";
  const gold = (inner) => `<div class="bgame bowlgame bowlbox"><div class="bowlhead"><span>🏆 Buckaroo Bowl ${roman(s.year - D.firstYear + 1)}</span></div>${inner}</div>`;
  if (po >= 4) { r1 = game(sd[0], sd[3], 1, 4) + game(sd[1], sd[2], 2, 3); fin = gold(tbd("Winner of 1 vs 4") + tbd("Winner of 2 vs 3")); }
  else if (po === 3) { r1 = `<div class="bgame bye">${card(sd[0], 1)}<div class="bteam tbd"><span class="sd"></span><div><small class="muted">First-round bye</small></div></div></div>` + game(sd[1], sd[2], 2, 3); fin = gold(card(sd[0], 1) + tbd("Winner of 2 vs 3")); }
  else { fin = gold(game(sd[0], sd[1], 1, 2).replace(/^<div class="bgame">|<\/div>$/g, "")); }
  const fav = [...s.teams].sort((a, b) => last(b.id, "c") - last(a.id, "c")).slice(0, 3);
  const champ = `<div class="bchamp"><div class="k">🏆 Buckaroo Bowl ${roman(s.year - D.firstYear + 1)}</div>${fav.map((t) => `<div class="cfav">${badge(t, 1)}<span>${esc(t.name)}</span><b class="num">${pct(last(t.id, "c"))}</b></div>`).join("")}<small class="muted">Title favorites</small></div>`;
  const hunt = rows.slice(po).map((t) => { const st = (P.status || {})[t.id];
    return `<div class="hunt${st === "eliminated" || st === "all but eliminated" ? " out" : ""}">${badge(t, 1)}<div><b>${markTag(s, t.id)}${esc(t.name)}</b> ${tags(t.id)} <span class="muted">${rec(t)}${gb(t) ? ` · ${gb(t)}` : ""}</span><small class="muted">Playoffs ${pct(last(t.id, "p"))}${stake(t.id) ? ` · ${stake(t.id)}` : ""}</small>${scen(t.id) ? `<small>${scen(t.id)}</small>` : ""}</div></div>`; }).join("");
  return `<section style="margin:0 0 28px"><h3>Playoff Picture <span class="muted" style="font-weight:500;font-size:14px">· if the season ended after Week ${P.week}${((n) => (n ? `, plus ${n === 1 ? "the one" : `the ${n}`} Week ${P.week + 1} game${n === 1 ? "" : "s"} already over` : ""))(s.matchups.filter((m) => m.wk === P.week + 1 && m.win !== null && !m.live).length)}</span></h3>
    <div class="picwrap"><div class="bracket">${r1 ? `<div class="bcol"><div class="k">${po >= 4 ? "Semifinals" : "Round 1"}</div>${r1}</div>` : ""}<div class="bcol bfinal"><div class="k">Final</div>${fin}</div>${champ}</div>
    <div class="huntcol"><div class="k">In the Hunt</div>${hunt || `<small class="muted">Everyone's in.</small>`}</div></div>
    <p class="note">Seeds use the league's tiebreakers (head-to-head, then points for). The percentage beside a team in a game is its projected chance to win that game. "With a win" and "with a loss" are playoff odds depending on next week's result. Clinches, eliminations and scenarios are exact and show as soon as one is mathematically possible; until the last three weeks they never rely on a tiebreaker. Like NFL standings: <b>x</b> clinched a playoff spot, <b>*</b> clinched the No. 1 seed, <b>e</b> eliminated. All but eliminated (or all but clinched) means the only way left to change it is a points-for tiebreak that would need a points swing far past anyone's pace.</p></section>`;
}
// Down the Stretch: each team's remaining schedule, how hard it is, and next week's games to root for
function stretchHtml(s) {
  if (s.done || s.curWeek > s.regWeeks) return "";
  const P = s.odds && s.odds.picture;
  if (!P || !P.sos || !P.rootFor) return "";
  const nm = (id) => esc(s.byId[id].name);
  const order = [...s.teams].sort((a, b) => (P.sos[b.id].avg ?? 0) - (P.sos[a.id].avg ?? 0)), n = s.teams.length;
  const rk = Object.fromEntries(order.map((t, i) => [t.id, i + 1]));
  const ord = (k) => k + (["th", "st", "nd", "rd"][k] || "th");
  const hard = (id) => (rk[id] === 1 ? "Hardest" : rk[id] === n ? "Easiest" : rk[id] <= n / 2 ? `${ord(rk[id])} hardest` : `${ord(n + 1 - rk[id])} easiest`);
  const rows = s.standings.map((t) => {
    const x = P.sos[t.id], st = (P.status || {})[t.id];
    const opp = x.opp.map((o) => `<span class="oppc" title="Week ${o.wk}: ${nm(o.id)}">${badge(s.byId[o.id], 1)}<small class="muted num">${o.wk}</small></span>`).join("");
    const root = st ? `<span class="muted">${{ clinched: "x · Clinched", eliminated: "e · Eliminated" }[st] || st[0].toUpperCase() + st.slice(1)}</span>` : (P.rootFor[t.id] || []).slice(0, 2).map((r) => `<div>${nm(r.winner)} over ${nm(r.loser)} <span class="w num">+${r.gain % 1 ? r.gain.toFixed(1) : r.gain}</span></div>`).join("") || `<span class="muted">Nothing moves the needle</span>`;
    return `<tr><td><div class="tm">${badge(t, 1)}<span><b>${esc(t.name)}</b><small class="muted">${t.w}-${t.l}${t.t ? "-" + t.t : ""} · Playoffs ${pct1(s.odds.t[t.id].p[s.odds.t[t.id].p.length - 1])}</small></span></div></td><td class="opps-td"><div class="opps">${opp}</div></td><td class="n"><b class="num">${x.avg == null ? "—" : Math.round(x.avg)}</b><small class="muted" style="display:block">${hard(t.id)}</small></td><td class="rootc">${root}</td></tr>`;
  }).join("");
  return `<section style="margin:0 0 28px"><h3>Down the Stretch</h3><div class="box scroll"><table class="compact stretch"><thead><tr><th>Team</th><th>Rest of Schedule</th><th class="n">Opp. Strength</th><th>Root For in Week ${P.week + 1}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">Opponent strength is the average points per game Luffy expects from a team's remaining opponents (recent weeks count more, and next lineups are folded in), so higher is harder; the small number under each opponent is the week. "Root for" lists the other games next week that move a team's playoff odds the most, with the gain in percentage points if they go that way.</p></section>`;
}
// ---------- Luffy's Report Card: his pregame win chances graded, every finished game ----------
// Every game since his chances were first saved at kickoff (2026 week 8), beside ESPN's own win chance for the same
// games (Sonny, December 2026: grade Luffy every week, toward a predictor he can trust). Brier is the average squared
// miss: 0 is perfect, 0.25 is a coin flip on every game, lower is better
function luffyLog(s) {
  const out = [];
  for (const m of s.matchups) { if (!m.a || m.live || m.win === null) continue;
    const v = (s.pregame || {})[`${m.wk}-${m.h}-${m.a}`]; if (!v || v.p == null) continue;
    out.push({ m, p: v.p, espn: v.espn, y: m.win === 0 ? 0.5 : m.win === m.h ? 1 : 0 }); }
  return out;
}
// Picks right (a tie or a 50% call counts half) and Brier, from Luffy's chances (k "p") or ESPN's ("espn")
function luffyGrade(rows, k = "p") {
  const r = rows.filter((x) => x[k] != null); if (!r.length) return null;
  const right = sum(r, (x) => (x[k] === 0.5 || x.y === 0.5 ? 0.5 : (x[k] > 0.5) === (x.y === 1) ? 1 : 0));
  return { n: r.length, right, pct: right / r.length, brier: sum(r, (x) => (x[k] - x.y) ** 2) / r.length };
}
const luffyRec = (g) => { const n = (x) => (x % 1 ? f1(x) : String(x)); return `${n(g.right)}–${n(g.n - g.right)}`; };
// For the stories: this week's grade and the season's, with ESPN's on the same games
function luffyFacts(y, wk) {
  const s = S[y]; if (!s) return null; const all = luffyLog(s), wkRows = all.filter((x) => x.m.wk === wk);
  const g = (r, k) => { const x = luffyGrade(r, k); return x && { picks_right: `${luffyRec(x)} (${Math.round(x.pct * 100)}%)`, brier: +x.brier.toFixed(3) }; };
  if (!all.length) return null;
  const miss = wkRows.filter((x) => x.y !== 0.5 && (x.p > 0.5) !== (x.y === 1)).map((x) => { const fav = x.p > 0.5 ? x.m.h : x.m.a, dog = fav === x.m.h ? x.m.a : x.m.h;
    return `${nameAt(s.byId[dog], wk)} beat ${nameAt(s.byId[fav], wk)}, whom Luffy had at ${Math.round(Math.max(x.p, 1 - x.p) * 100)}%`; });
  return { this_week: wkRows.length ? { luffy: g(wkRows, "p"), espn: g(wkRows, "espn"), upsets_he_missed: miss.length ? miss : undefined } : undefined,
    season: { games: all.length, luffy: g(all, "p"), espn: g(all, "espn") }, note: "Brier: average squared miss of the win chances, 0 perfect, 0.25 a coin flip; lower is better" };
}
function luffyCard(s) {
  const all = luffyLog(s); if (!all.length) return "";
  const L = luffyGrade(all), E = luffyGrade(all, "espn"), first = Math.min(...all.map((x) => x.m.wk));
  const wkLab = (wk) => (wk > s.regWeeks ? esc(roundName(s, s.matchups.find((m) => m.wk === wk && m.tier === "WINNERS_BRACKET") || s.matchups.find((m) => m.wk === wk)) || `Week ${wk}`) : `Week ${wk}`);
  const cell = (g) => (g ? `${luffyRec(g)} <small class="muted">· ${g.brier.toFixed(3)}</small>` : "—");
  const better = (a, b) => (a && b ? (a.brier < b.brier ? " class=\"W\"" : a.brier > b.brier ? " class=\"L\"" : "") : "");
  const weeks = [...new Set(all.map((x) => x.m.wk))].sort((a, b) => b - a).map((wk) => { const r = all.filter((x) => x.m.wk === wk), l = luffyGrade(r), e = luffyGrade(r, "espn");
    const miss = r.filter((x) => x.y !== 0.5 && (x.p > 0.5) !== (x.y === 1)).sort((a, b) => Math.abs(b.p - 0.5) - Math.abs(a.p - 0.5))[0];
    const up = miss ? (() => { const fav = miss.p > 0.5 ? miss.m.h : miss.m.a, dog = fav === miss.m.h ? miss.m.a : miss.m.h; return `${badge(s.byId[dog], 1)} over ${badge(s.byId[fav], 1)} <small class="muted">(${Math.round(Math.max(miss.p, 1 - miss.p) * 100)}% favorite)</small>`; })() : `<span class="muted">None</span>`;
    return `<tr><td>${wkLab(wk)}</td><td${better(l, e)}>${cell(l)}</td><td>${cell(e)}</td><td>${up}</td></tr>`; }).join("");
  // How sure he was against how often his favorite won: a well-graded 70% wins about 70% of the time
  const bands = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.01]].map(([lo, hi]) => { const r = all.filter((x) => { const c = Math.max(x.p, 1 - x.p); return c >= lo && c < hi; });
    if (!r.length) return "";
    const won = sum(r, (x) => (x.y === 0.5 ? 0.5 : (x.p >= 0.5) === (x.y === 1) ? 1 : 0)), said = sum(r, (x) => Math.max(x.p, 1 - x.p)) / r.length;
    return `<tr><td>${Math.round(lo * 100)}–${hi > 1 ? 100 : Math.round(hi * 100)}%</td><td class="n">${r.length}</td><td class="n">${Math.round(said * 100)}%</td><td class="n">${Math.round((won / r.length) * 100)}%</td></tr>`; }).join("");
  const vs = E ? ` ESPN's own win chance on the same ${E.n === L.n ? "games" : `${E.n} games`}: ${luffyRec(E)} (${Math.round(E.pct * 100)}%), Brier ${E.brier.toFixed(3)}.` : "";
  return `<section style="margin:0 0 28px"><h3>Luffy's Report Card</h3>
    <p>Luffy has picked <b>${luffyRec(L)}</b> (${Math.round(L.pct * 100)}%) since week ${first}, when his pregame win chances started being saved at kickoff, with a Brier score of <b>${L.brier.toFixed(3)}</b>.${vs}</p>
    ${wt(`<tr><th>Week</th><th>Luffy</th><th>ESPN</th><th>Biggest miss</th></tr>`, weeks, { note: "Picks right · Brier score (the average squared miss of the win chances: 0 is perfect, 0.25 is a coin flip, lower is better). Green where Luffy beat ESPN that week, red where ESPN beat him." })}
    ${wt(`<tr><th>Luffy said</th><th class="n">Games</th><th class="n">Average</th><th class="n">Favorite won</th></tr>`, bands, { cap: "How sure he was", note: "A well-calibrated favorite at 70% wins about 70% of the time. Small samples swing a lot." })}</section>`;
}
// A season's Playoffs tab appears once its playoffs have started
const hasPlayoffs = (s) => s.matchups.some((m) => m.tier === "WINNERS_BRACKET");
// The playoffs as played (or being played): the winners' bracket to the 🏆 Buckaroo Bowl, the consolation
// bracket to the 🗑️ Bum Bowl, every team in one or the other, and where everyone finished
function bracketHtml(s) {
  const bw = bowlWeek(s), n = s.teams.length, seed = (id) => s.byId[id].seed || "";
  const two = (wk) => s.spans(wk).length > 1;
  const ord = (k) => k + (["th", "st", "nd", "rd"][(k % 100 - 20) % 10] || ["th", "st", "nd", "rd"][k % 100] || "th");
  const side = (m, id, big) => { const t = s.byId[id], pts = id === m.h ? m.hp : m.ap, done = m.win !== null && !m.live, won = done && m.win === id;
    const mark = big && won ? (big === "bowl" ? "🏆 " : "") : t.final === n && s.done && big === "bum" ? "🗑️ " : "";
    return `<div class="bteam${won ? " won" : done ? " lostb" : ""}"><span class="sd num">${seed(id)}</span>${badge(t, 1)}<div><b>${mark}${esc(nameAt(t, m.wk))}</b><small class="muted">${mgrName(mgrAt(t, m.wk))}</small></div><span class="bp num">${m.live || done ? f2(pts) : ""}</span></div>`; };
  const game = (m, big) => [m.h, m.a].sort((x, y) => seed(x) - seed(y)).map((id) => side(m, id, big)).join("");
  const byeCard = (b) => `<div class="bgame bye"><div class="bteam won"><span class="sd num">${seed(b.h)}</span>${badge(s.byId[b.h], 1)}<div><b>${esc(s.byId[b.h].name)}</b><small class="muted">${mgrName(s.byId[b.h].mgr)}</small></div><span></span></div><div class="bteam tbd"><span class="sd"></span><div><small class="muted">First-round bye</small></div></div></div>`;
  // The last round before ESPN sets it: a first-round game sends its winner and loser on the moment it's over, and until
  // then whoever's ahead holds the spot, dashed, as it stands (Sonny: Kaushal belonged in the Bum Bowl once Zoe beat him)
  const over = (m) => !!m.win && !m.live, r1Of = (tier) => s.matchups.filter((m) => m.wk === bw - 1 && m.a && m.tier === tier).sort((x, y) => Math.min(seed(x.h), seed(x.a)) - Math.min(seed(y.h), seed(y.a)));
  const out = (m, lose) => { const sure = over(m), w = sure ? m.win : m.hp === m.ap ? null : m.hp > m.ap ? m.h : m.a; return { m, sure, lose, id: w && (lose ? (w === m.h ? m.a : m.h) : w) }; };
  const slot = (e) => { const t = e.id && s.byId[e.id], who = (id) => D.managers[mgrAt(s.byId[id], bw)].first;
    if (!t) return `<div class="bteam tbd"><span class="sd"></span><div><small class="muted">${e.lose ? "Loser" : "Winner"} of ${esc(who(e.m.h))} vs ${esc(who(e.m.a))}</small></div></div>`;
    return `<div class="bteam${e.sure ? "" : " asis"}"><span class="sd num">${seed(t.id)}</span>${badge(t, 1)}<div><b>${esc(nameAt(t, bw))}</b><small class="muted">${mgrName(mgrAt(t, bw))}${e.sure ? "" : " · as it stands"}</small></div><span></span></div>`; };
  const nextUp = (es) => [...es].sort((a, b) => b.sure - a.sure || (a.id ? seed(a.id) : 99) - (b.id ? seed(b.id) : 99)).map(slot).join("");
  // One bracket: its first round (byes first, then games in seed order) and its final in a titled card
  const tree = (tier, title, cls) => {
    const fins = s.matchups.filter((m) => m.wk === bw && m.tier === tier), isBum = (m) => (playoffStage(s, m) || {}).kind === "bum";
    const fin = fins.find(isBum) || fins[0], r1 = s.matchups.filter((m) => m.wk === bw - 1 && m.tier === tier);
    const byes = s.byes.filter((x) => x.wk === bw - 1 && x.tier === tier);
    if (!fin && !r1.length) return "";
    const big = tier === "WINNERS_BRACKET" ? "bowl" : "bum";
    // The Bum Bowl is whichever consolation game decided last place (its loser finished last); until then, the final
    const loserOf = (m) => (m.win === m.h ? m.a : m.h);
    const bum = big === "bum" ? (s.done ? [...r1, ...fins].find((m) => m && m.win && s.byId[loserOf(m)].final === n) : fin) : null;
    const bumCard = (m) => `<div class="bgame bumbox"><div class="bowlhead"><span>🗑️ Bum Bowl</span></div>${game(m, "bum")}</div>`;
    const first = byes.map(byeCard).join("") + [...r1].sort((x, y) => Math.min(seed(x.h), seed(x.a)) - Math.min(seed(y.h), seed(y.a))).map((m) => (m === bum ? bumCard(m) : `<div class="bgame">${game(m)}</div>`)).join("");
    const placeOf = (m) => (s.done && m.win ? `${ord(Math.min(s.byId[m.h].final, s.byId[m.a].final))} Place` : s.playoffTeams + 4 === n ? `${ord(s.playoffTeams + 1)} Place` : "Consolation Final");
    const k = (l) => `<div class="k">${l}${two(bw) ? " · two-week total" : ""}</div>`;
    const third = big === "bowl" ? s.matchups.find((m) => m.wk === bw && m.tier === "WINNERS_CONSOLATION_LADDER") : null;
    const box = (c, head, inner) => `<div class="bgame ${c}"><div class="bowlhead"><span>${head}</span></div>${inner}</div>`;
    const o1 = r1Of(tier), ups = big === "bowl" ? [...byes.map((b) => ({ id: b.h, sure: true })), ...o1.map((m) => out(m))] : o1.map((m) => out(m)), downs = o1.map((m) => out(m, true));
    let last;
    if (big === "bowl") last = k("Final") + (fin ? box(cls, title, game(fin, big)) : ups.length === 2 ? box(cls, title, nextUp(ups)) : `<div class="bgame"><div class="bteam tbd"><span class="sd"></span><div><small class="muted">Winners of the first round</small></div></div></div>`)
      + (third ? `<div class="k" style="margin-top:6px">3rd Place</div><div class="bgame">${game(third)}</div>` : !fin && downs.length === 2 ? `<div class="k" style="margin-top:6px">3rd Place</div><div class="bgame">${nextUp(downs)}</div>` : "");
    else if (fins.length) last = [...fins].sort((x, y) => (x === bum) - (y === bum)).map((m) => (m === bum ? k(s.done ? "Final" : "Last Place") + bumCard(m) : `${k(placeOf(m))}<div class="bgame">${game(m)}</div>`)).join("");
    else if (o1.length === 2) last = `${k(`${ord(s.playoffTeams + 1)} Place`)}<div class="bgame">${nextUp(ups)}</div>${k("Last Place")}${box("bumbox", title, nextUp(downs))}`;
    else last = `${k("Final")}<div class="bgame"><div class="bteam tbd"><span class="sd"></span><div><small class="muted">Set after the first round</small></div></div></div>`;
    return `<div class="bracket">${first ? `<div class="bcol"><div class="k">${tier === "WINNERS_BRACKET" ? (s.playoffTeams >= 4 ? "Semifinals" : "Round 1") : "Consolation, Round 1"}${two(bw - 1) ? " · two-week total" : ""}</div>${first}</div>` : ""}
      <div class="bcol bfinal">${last}</div></div>`;
  };
  const top = tree("WINNERS_BRACKET", `🏆 Buckaroo Bowl ${roman(s.year - D.firstYear + 1)}`, "bowlgame bowlbox"), bottom = tree("LOSERS_CONSOLATION_LADDER", "🗑️ Bum Bowl", "bumbox");
  if (!top && !bottom) return `<p class="muted">The playoffs haven't started.</p>`;
  // Before the season is done: where everyone would finish on the scores right now. A range until a team's last game starts
  const asItStands = () => {
    const rows = [], last = s.matchups.filter((m) => m.wk === bw && m.a), seeded = (xs) => xs.sort((a, b) => seed(a.id) - seed(b.id));
    const pair = (at, es, what) => { if (es.length !== 2 || es.some((e) => !e.id)) return;
      seeded(es).forEach((e) => rows.push({ at, id: e.id, sure: e.sure, lab: `${at}–${at + 1}`, txt: e.sure ? what : `${e.lose ? "Trails" : "Leads"} by ${f1(Math.abs(e.m.hp - e.m.ap))}` })); };
    const lead = (at, m, what) => { if (!m) return; const on = over(m) || m.hp || m.ap;
      if (!on) return pair(at, [m.h, m.a].map((id) => ({ id, sure: true })), what);
      const w = over(m) ? m.win : m.hp >= m.ap ? m.h : m.a; [w, w === m.h ? m.a : m.h].forEach((id, i) => rows.push({ at: at + i, id, sure: over(m), lab: ord(at + i), txt: over(m) ? "Final" : `${i ? "Trails" : "Leads"} by ${f1(Math.abs(m.hp - m.ap))}` })); };
    const w1 = r1Of("WINNERS_BRACKET"), l1 = r1Of("LOSERS_CONSOLATION_LADDER");
    if (w1.length !== 2 || l1.length !== 2) return "";
    const P = s.playoffTeams + 1, kindOf = (k) => last.find((m) => (playoffStage(s, m) || {}).kind === k), low = last.filter((m) => m.tier === "LOSERS_CONSOLATION_LADDER");
    if (last.length) { lead(1, kindOf("bowl"), "In the Buckaroo Bowl"); lead(3, last.find((m) => m.tier === "WINNERS_CONSOLATION_LADDER"), "In the 3rd place game"); lead(P, low.find((m) => m !== kindOf("bum")), `In the ${ord(P)} place game`); lead(P + 2, kindOf("bum"), "In the Bum Bowl"); }
    else { pair(1, w1.map((m) => out(m)), "In the Buckaroo Bowl"); pair(3, w1.map((m) => out(m, true)), "In the 3rd place game"); pair(P, l1.map((m) => out(m)), `In the ${ord(P)} place game`); pair(P + 2, l1.map((m) => out(m, true)), "In the Bum Bowl"); }
    if (rows.length !== n) return "";
    return `<div class="finals"><div class="k">As It Stands</div>${rows.map((x) => { const t = s.byId[x.id]; return `<div class="fin${x.sure ? "" : " asis"}"><span class="num">${x.lab}</span>${badge(t, 1)}<span><b>${esc(t.name)}</b><small class="muted">${mgrName(t.mgr)} · ${x.txt}</small></span></div>`; }).join("")}<small class="muted">${rows.every((x) => x.sure) ? "" : "Faded teams' games aren't over yet. "}Final once the Buckaroo Bowl and the Bum Bowl are.</small></div>`; };
  const finish = s.done ? `<div class="finals"><div class="k">Final Standings</div>${[...s.teams].sort((a, b) => a.final - b.final).map((t) => `<div class="fin${t.final === 1 ? " champ" : ""}"><span class="num">${ord(t.final)}</span>${badge(t, 1)}<span><b>${t.final === 1 ? "🏆 " : t.final === n ? "🗑️ " : ""}${esc(t.name)}</b><small class="muted">${mgrName(t.mgr)}</small></span></div>`).join("")}</div>` : asItStands() || `<div class="finals"><div class="k">Final Standings</div><small class="muted">Set once the Buckaroo Bowl and the Bum Bowl are final.</small></div>`;
  return `<section style="margin:0 0 28px"><div class="playoffs"><div class="trees">${top}${bottom ? `<div class="treegap"></div>${bottom}` : ""}</div>${finish}</div>
    <p class="note">Seeds are regular-season finish. ${two(bw) || two(bw - 1) ? `${two(bw) ? "Playoff rounds" : "First-round games"} ${s.done ? "that season were" : "are"} two-week totals. ` : ""}The 🗑️ Bum Bowl is the consolation game that ${s.done ? "decided" : "decides"} last place.</p></section>`;
}
function oddsView() {
  const ys = years.filter((y) => S[y] && S[y].odds).reverse();
  const y = ys.includes(+state.oddsYear) ? +state.oddsYear : ys[0];
  state.oddsYear = y;
  return `<div class="vhead"><div><div class="eyebrow">Buckaroo Bowl ${roman(y - D.firstYear + 1)}</div><h2>Odds</h2><p>${S[y].done ? `How the ${y} race unfolded.` : S[y].curWeek > S[y].regWeeks ? `The ${y} race, live through the playoffs.` : `The ${y} race, updated after every finished week.`}</p></div>
    <div class="weekbar" style="margin:0">${ys.map((yy) => `<button data-oddsyear="${yy}" aria-current="${yy === y}">${yy}</button>`).join("")}</div></div>${pictureHtml(S[y])}${stretchHtml(S[y])}${luffyCard(S[y])}${oddsTab(S[y])}`;
}

