// ---------- Home: the latest week first, like a sports front page ----------
// ---------- Scores, Apple Sports style: one card, a row per game (logo · score · status · score · logo) ----------
// Following a team (saved in the browser) pins its game first and tints the page; picked from one strip, not a star on every row
const myTeam = () => { try { return localStorage.getItem("bfl-my") || ""; } catch (e) { return ""; } };
// A game's Showdown, live (m.showdown, from build.js) or the one it was decided in (s.showdowns, saved when first seen)
const showdownOf = (s, m) => m.showdown || (m.win !== null && !m.live && (s.showdowns || {})[`${m.wk}-${m.h}-${m.a}`]) || null;
function showdownHtml(s, m) {
  const sd = showdownOf(s, m);
  if (!sd) return "";
  const live = !!m.showdown, sp = Math.max(...s.spans(m.wk)), L = s.lineups[sp] || {};
  // Points now, from the lineup (the saved Showdown keeps the numbers from when it started)
  const now = (id, x) => ((L[id] || []).find((p) => p.n === x.n) || x).pts || 0;
  const col = (id, ps, r) => `<div class="sdside${r ? " r" : ""}">${ps.map((x) => `<div class="sdp"><span class="sdpts">${f1(now(id, x))}</span><br>${posTag(x.pos)} ${pn(x.n)}<small>${esc(x.pro)}${live && x.proj ? ` · projected ${f1(x.proj)}` : ""}</small></div>`).join("")}</div>`;
  // Managers' first names: one person, so "leads" and "needs" read right whatever the team is called
  const nm = (id) => { const k = mgrAt(s.byId[id], m.wk); return esc(D.managers[k] ? D.managers[k].first : nameAt(s.byId[id], m.wk)); }, list = (ps) => ps.map((x) => esc(x.n.split(" ").slice(-1)[0])).join(" and ");
  let line;
  if (live) {
    const d = Math.round((m.hp - m.ap) * 100) / 100, lead = d > 0 ? m.h : d < 0 ? m.a : null, chase = lead === m.h ? m.a : m.h;
    const theirs = (id) => (id === m.h ? sd.h : sd.a);
    line = lead ? `${nm(lead)} leads by ${f1(Math.abs(d))}, so ${nm(chase)} needs ${list(theirs(chase))} to outscore ${list(theirs(lead))} by more than that.` : `It's tied: whoever outscores the other in this game wins.`;
    if (m.psim != null) line += ` Luffy has it ${nm(m.h)} ${winPct(m.psim)}, ${nm(m.a)} ${winPct(1 - m.psim)}.`;
  } else {
    const w = m.win === m.h ? sd.h : sd.a, l = m.win === m.h ? sd.a : sd.h;
    line = m.win ? `${nm(m.win)} won it there: ${list(w)} ${f1(sum(w, (x) => now(m.win, x)))}, ${list(l)} ${f1(sum(l, (x) => now(m.win === m.h ? m.a : m.h, x)))}.` : "It ended in a tie.";
  }
  // What's riding on it, from the playoff picture, once the matchup itself has been told
  const P = s.odds && s.odds.picture, stakes = [];
  if (live && P && P.week === m.wk - 1) for (const id of [m.h, m.a]) {
    const st = (P.status || {})[id], sc = ((P.scenarios || {})[id] || []).find((x) => x.with.length === 1), t = P.teams[id] || {};
    if (st) continue;
    if (sc) stakes.push(`${nm(id)} ${sc.clinches ? "clinches a playoff spot with a win" : "is eliminated with a loss"}`);
    else if (t.ifWin && t.ifLose && t.ifWin.p != null) stakes.push(`${nm(id)}'s playoff odds go to ${Math.round(t.ifWin.p)}% with a win, ${Math.round(t.ifLose.p)}% with a loss`);
  }
  return `<div class="box showdown"><div class="sdhead">⚔️ ${live ? "Showdown" : "Decided in a Showdown"} <span>${esc(sd.game)} · everything else is final</span></div>
    <div class="sdgrid">${col(m.h, sd.h)}<span class="sdvs">VS</span>${col(m.a, sd.a, 1)}</div><p>${line}</p>${stakes.length ? `<p class="muted">At stake: ${stakes.join("; ")}.</p>` : ""}</div>`;
}
function scoreRow(s, wk, m, rec, attr) {
  const ka = mgrAt(s.byId[m.h], m.wk), kb = mgrAt(s.byId[m.a], m.wk), done = m.win !== null && !m.live;
  const lead = m.hp === m.ap ? 0 : m.hp > m.ap ? m.h : m.a;
  const dim = (id) => (done ? m.win !== id && m.win !== 0 : m.live && lead && lead !== id);
  const champ = done && isBowl(s, m) && m.win ? m.win : null, st = playoffStage(s, m), seeded = st && (st.kind === "playoff" || st.kind === "bowl" || st.kind === "winin");
  const team = (id, k) => `<span class="srteam">${badge(s.byId[id], 1)}<small>${champ === id ? "🏆 " : ""}${seeded && champ !== id && s.byId[id].seed ? `<b class="seed">${s.byId[id].seed}</b>` : ""}${esc(D.managers[k] ? D.managers[k].first : "")}${kickedAt(s.byId[id], m.wk) ? "*" : ""}${rec[id] ? `<br>${recStr(rec[id])}` : ""}</small></span>`;
  const fav = teamWin(s, m, m.h), favId = fav == null ? null : fav >= 0.5 ? m.h : m.a, favP = fav == null ? null : Math.max(fav, 1 - fav);
  const sd = showdownOf(s, m);
  const status = m.showdown ? `<b class="${m.on ? "srlive" : "srshow"}">${m.on ? (GL() ? "🧭 " : "● ") : "⚔️ "}Showdown</b>` : m.on ? `<b class="srlive">${GL() ? "🧭" : "●"} Live</b>` : legBreak(m) ? `<b>End of Wk ${m.leg.pre ? m.leg.sp - 1 : m.leg.sp}</b>` : m.live ? `<b>${m.leg ? `Wk ${m.leg.at} of ${m.leg.of}` : "In Progress"}</b>` : done ? `<b>Final</b>` : `<b>${roundName(s, m) || `Week ${wk}`}</b>`;
  const bone = favId && !done && luffyPick(s, m, favId) ? ` <span title="Luffy's pick">🍖</span>` : "";
  const sub = done ? (fav != null && m.win !== favId && m.win !== 0 ? `<span style="color:var(--gold);font-weight:700">Upset${sd ? " · ⚔️" : ""}</span>` : sd ? `<span class="srshow">⚔️ Showdown</span>` : roundName(s, m) || "") : favId ? `${esc(s.byId[favId].abbrev || "")} ${winPct(favP)}${bone}${legBreak(m) ? `<span class="srleft">${esc(legLead(s, m, 1))}</span>` : m.live && leftLabel(m) ? `<span class="srleft">${leftLabel(m).replace(/^ · /, "")}</span>` : ""}` : "";
  return `<div class="srow${isBowl(s, m) ? " bowl" : st ? ` st-${st.kind}` : ""}${attr.includes("aria-current") ? " cur" : ""}" ${attr} role="button" tabindex="0">${team(m.h, ka)}<span class="srpts${dim(m.h) ? " dim" : ""}">${m.live || done ? f1(m.hp) : "–"}</span><span class="srmid">${status}<small>${sub}</small></span><span class="srpts${dim(m.a) ? " dim" : ""}">${m.live || done ? f1(m.ap) : "–"}</span>${team(m.a, kb)}</div>`;
}
// rowAttr(m) gives each row its click target; the followed team's game goes first, then the Bowl
function scoreList(s, wk, games, rec, rowAttr, title) {
  const mine = myTeam(), isMine = (m) => [m.h, m.a].some((id) => mgrAt(s.byId[id], m.wk) === mine);
  const my = games.filter(isMine), rest = games.filter((m) => !isMine(m)).sort((a, b) => isBowl(s, b) - isBowl(s, a));
  const keys = [...new Set(Object.values(s.byId).map((t) => mgrAt(t, wk)))].filter((k) => D.managers[k]); // every team, not just this week's games
  const picker = state.picking ? `<div class="follow">${keys.map((k) => `<button data-follow="${k}" aria-pressed="${mine === k}" title="${mine === k ? "Stop following" : "Follow"} ${esc(D.managers[k].first)}">${mbadge(k)}<small>${esc(D.managers[k].first)}</small></button>`).join("")}</div>` : "";
  const head = `<div class="slhead"><span>${my.length ? (GL() ? "👒 " : "") + esc(D.managers[mine].first) + "'s Game" : title}</span><button class="followbtn" data-picking aria-expanded="${!!state.picking}">${mine ? "Following" : "Follow"} ${state.picking ? "▴" : "▾"}</button></div>${picker}`;
  return `<div class="box slist">${head}${my.map((m) => scoreRow(s, wk, m, rec, rowAttr(m))).join("")}${my.length ? `<div class="slhead">${title}</div>` : ""}${rest.map((m) => scoreRow(s, wk, m, rec, rowAttr(m))).join("")}</div>`;
}

// ---------- The Grand Line: islands, the ticker, the Wanted wall and the route to Laugh Tale ----------
// Each season is one voyage: week 1 is always Loguetown and the Buckaroo Bowl is always Laugh Tale, the stops in
// story order (Elbaf, where the story is now, stays out); a longer season reaches further into the reserve
const ISLANDS = ["Loguetown", "Reverse Mountain", "Whisky Peak", "Little Garden", "Drum Island", "Alabasta", "Jaya", "Skypiea", "Water 7", "Enies Lobby", "Thriller Bark", "Sabaody", "Fish-Man Island", "Punk Hazard", "Dressrosa", "Zou", "Whole Cake Island", "Egghead"];
const PO_ISLANDS = ["Elbaf", "Wano"]; // the rounds before the Bowl, the last one Wano
const islandOf = (s, wk) => (wk <= s.regWeeks ? ISLANDS[wk - 1] || `Week ${wk}` : wk >= bowlWeek(s) ? "Laugh Tale" : PO_ISLANDS[PO_ISLANDS.length - (bowlWeek(s) - wk)] || "the New World");
// The week featured on Home and in the ticker: the one in progress, or the last one played
const featuredWeek = (s) => (s.done ? Math.max(...s.matchups.map((m) => m.wk)) : s.curWeek);
// Each regular-season week's top score (Rayleigh's Manager of the Week), the flag planted on its island
function weekFlags(s) {
  const top = {};
  for (const m of s.matchups) { if (m.live || m.win == null || !m.a || m.wk > s.regWeeks || s.spans(m.wk).length > 1) continue;
    for (const [id, p] of [[m.h, m.hp], [m.a, m.ap]]) if (!top[m.wk] || p > top[m.wk].p) top[m.wk] = { p, k: mgrAt(s.byId[id], m.wk) }; }
  return top;
}
// A sports channel's crawl under the header: this week's scores, the latest trade, injuries that matter, the bounty leaders,
// Luffy's favorite and the newest headline. The second copy only makes the loop seamless
function tickerHtml() {
  const s = S[lastYear] || D.seasons[D.seasons.length - 1]; if (!s) return "";
  const wk = featuredWeek(s), ab = (id) => esc(s.byId[id].abbrev || s.byId[id].name), items = [];
  for (const m of s.matchups.filter((x) => x.wk === wk && x.a)) { const fin = m.win != null && !m.live, st = playoffStage(s, m), on = fin || (m.live && (m.hp || m.ap));
    items.push(`<span class="tk"><small>${m.on ? `${GL() ? "🧭" : "●"} LIVE` : fin ? "FINAL" : esc((st && st.name) || islandOf(s, wk)).toUpperCase()}</small> <b>${ab(m.h)}</b>${on ? ` ${f1(m.hp)}` : ""} ${on ? "–" : "vs"} <b>${ab(m.a)}</b>${on ? ` ${f1(m.ap)}` : ""}</span>`); }
  const o = s.odds, oi = o ? o.weeks.length - 1 : -1;
  if (o && !s.done) { const f = [...s.teams].sort((a, b) => o.t[b.id].c[oi] - o.t[a.id].c[oi])[0]; items.push(`<span class="tk">🍖 <b>Luffy's favorite:</b> ${esc(f.name)} ${pct1(o.t[f.id].c[oi])}</span>`); }
  const tr = [...(s.trades || [])].sort((a, b) => b.wk - a.wk)[0];
  if (tr) items.push(`<span class="tk">⇄ <b>Latest trade</b> (wk ${tr.wk}): ${Object.entries(tr.got).map(([id, g]) => `${ab(+id)} get ${g.map((x) => esc(x.split("|")[0])).join(", ")}`).join(" · ")}</span>`);
  if (!s.done) for (const [id, ps] of Object.entries(s.rosters || {})) for (const p of ps.filter((q) => ["OUT", "INJURY_RESERVE", "SUSPENSION"].includes(q.inj) && q.pts >= 80).sort((a, b) => b.pts - a.pts).slice(0, 1))
    items.push(`<span class="tk">🩹 <b>${esc(p.n)}</b> (${ab(+id)}) ${p.injSeason ? "out for the season" : p.inj === "INJURY_RESERVE" ? "on IR" : p.inj === "SUSPENSION" ? "suspended" : "out"}</span>`);
  const T = Object.entries(treasuries()).filter(([k]) => D.managers[k]).sort((a, b) => b[1].total - a[1].total)[0];
  if (T) items.push(`<span class="tk">💰 <b>${esc(D.managers[T[0]].first)}</b> leads all bounties at ${berry(T[1].total, 1)}</span>`);
  const mw = {}; for (const r of wlog().filter((r) => r.s.year === s.year)) mw[r.x.n] = (mw[r.x.n] || 0) + bountyGain(r);
  const most = Object.entries(mw).sort((a, b) => b[1] - a[1])[0];
  if (most) items.push(`<span class="tk">🏴‍☠️ <b>Most Wanted</b> ${s.year}: ${esc(most[0])}, ${berry(most[1], 1)}</span>`);
  if (NEWS[0]) items.push(`<span class="tk">📰 ${esc(NEWS[0].title)}</span>`);
  if (!items.length) return "";
  const run = items.join(`<span class="tksep" aria-hidden="true">${GL() ? "☠" : "•"}</span>`);
  return `<div class="tkrun">${run}<span class="tksep" aria-hidden="true">${GL() ? "☠" : "•"}</span><span aria-hidden="true">${run}</span><span class="tksep" aria-hidden="true">${GL() ? "☠" : "•"}</span></div>`;
}
// This week's Bounty Board as wanted posters: the bounty on his head (his career bounty, this week's ฿10M posting included),
// his Gear 5 line, his points once he plays, and a stamp when he goes Gear 5 or gets Seastoned
function wantedWall(s, wk) {
  const picks = s.matchups.filter((m) => m.wk === wk && m.a).flatMap((m) => ((gameWatch(s, m) || {}).watch || []).map((x) => ({ m, x, now: watchNow(s, m, x) })));
  if (!picks.length) return "";
  const poster = ({ m, x, now }) => { const fin = m.win != null && !m.live, played = now.g && now.g !== "pre" && !now.gone;
    return `<button class="wanted${now.gear5 ? " g5" : now.seastone ? " sea" : ""}"${P[slug(x.n)] ? ` data-go="p-${slug(x.n)}"` : ""}><span class="wtop">Wanted</span><span class="wname">${esc(x.n)}</span><span class="wsub">${esc(x.pos)} · ${esc(s.byId[x.id].name)}</span>
      <span class="wbounty">${berry(bountyOf(x.n) + (fin ? 0 : BOUNTY.posted), 1)}</span><span class="wline">${played ? `${f1(now.pts)} pts · ` : ""}Gear 5 at ${x.boomAt}</span>${now.gear5 ? `<span class="stamp">Gear 5 🔥</span>` : now.seastone ? `<span class="stamp">Seastoned 🪨</span>` : ""}</button>`; };
  return `<section class="wantedwall"><div class="vhead" style="margin-bottom:10px"><h3 style="margin:0">Wanted: ${wk <= s.regWeeks ? `Week ${wk}` : esc(roundName(s, s.matchups.find((m) => m.wk === wk && m.a)) || "Playoffs")}'s Bounty Board</h3><button class="morebtn" data-go="ow-bounty">Most Wanted →</button></div>
    <div class="wrow">${picks.map(poster).join("")}</div></section>`;
}
// The season as a voyage: every week an island on the route to Laugh Tale (the Buckaroo Bowl), the week's top scorer's
// flag planted on each island passed, the Log Pose on this week's; then the fleet, each crew's ship as far along as
// its title odds (a square-root scale, so long shots still leave port), crews out of it anchored in the Calm Belt
function routeChart(s) {
  const wk = featuredWeek(s), bw = bowlWeek(s), stops = []; for (let w = 1; w <= bw; w++) stops.push(w);
  const W = 1000, H = 162, n = stops.length, x = (i) => 46 + (i * (W - 100)) / (n - 1), y = (i) => 70 + 22 * Math.sin(i * 1.15);
  const flags = weekFlags(s), pts = stops.map((w, i) => [x(i), y(i)]), won = s.done && s.teams.find((t) => t.final === 1), bg = won && s.matchups.find((m) => m.wk === bw && m.tier === "WINNERS_BRACKET" && m.win === won.id);
  if (won) flags[bw] = { k: mgrAt(won, bw), p: bg ? (bg.h === won.id ? bg.hp : bg.ap) : null, champ: true }; // the champion's flag flies over Laugh Tale
  const path = pts.map(([a, b], i) => (i ? `S ${a - (W - 90) / (n - 1) / 2} ${b} ${a} ${b}` : `M ${a} ${b}`)).join(" ");
  const isle = (w, i) => { const [a, b] = pts[i], end = w === bw, here = w === wk && !s.done, past = w < wk || s.done, f = flags[w];
    const flag = f ? `<g class="rflag"><line x1="${a}" y1="${b - 9}" x2="${a}" y2="${b - 32}"/>${crewFlag(f.k).replace('<svg class="crewflag"', `<svg x="${a - 1}" y="${b - 35}" width="26" height="18.2"`)}<title>${esc(islandOf(s, w))}: ${esc(D.managers[f.k].first)}, ${f.champ ? "the champion" : `the week's top score (${f1(f.p)})`}</title></g>` : "";
    return `<g class="risle${end ? " lt" : ""}${past ? " past" : ""}${here ? " here" : ""}" data-goweek="${s.year}|${w}" role="link" tabindex="0" aria-label="${esc(islandOf(s, w))}, ${w > s.regWeeks ? esc(roundName(s, { wk: w, tier: "WINNERS_BRACKET", h: 0, a: 0 }) || "Playoffs") : `week ${w}`}">
      ${here ? `<circle class="rhere" cx="${a}" cy="${b}" r="18"/>` : ""}<ellipse cx="${a}" cy="${b}" rx="${end ? 16 : 12}" ry="${end ? 10 : 8.5}"/><text class="${end ? "rstar" : "rnum"}" x="${a}" y="${b + 3.5}">${end ? "★" : w > s.regWeeks ? "PO" : w}</text>
      <line class="rlead" x1="${a}" y1="${b + 10}" x2="${a}" y2="${i % 2 ? 136 : 116}"/><text class="rname" x="${a}" y="${i % 2 ? 148 : 128}">${here ? "🧭 " : ""}${esc(islandOf(s, w))}</text>${flag}</g>`; };
  const chart = `<svg class="route" viewBox="0 0 ${W} ${H + 10}" role="img" aria-label="The ${s.year} season as a route to Laugh Tale"><path class="rsea" d="${path}"/>${stops.map(isle).join("")}</svg>`;
  // The fleet
  const o = s.odds, oi = o ? o.weeks.length - 1 : -1, out = new Set(s.matchups.filter((m) => m.tier === "WINNERS_BRACKET" && m.win != null && !m.live && m.a && m.win !== 0).map((m) => (m.win === m.h ? m.a : m.h)));
  const champ = s.done && s.teams.find((t) => t.final === 1);
  const title = (t) => (champ ? (t === champ ? 100 : 0) : o ? o.t[t.id].c[oi] : null);
  const P2 = o && o.picture, gone = (t) => (champ ? t !== champ : out.has(t.id) || ((P2 && P2.status) || {})[t.id] === "eliminated" || (wk > s.regWeeks && !(t.seed && t.seed <= s.playoffTeams)));
  const rows = [...s.teams].sort((a, b) => (title(b) ?? 0) - (title(a) ?? 0) || (a.seed || 99) - (b.seed || 99)).map((t) => { const p = title(t), sunk = gone(t), at = p == null ? 0 : Math.sqrt(Math.max(0, p) / 100);
    return `<div class="fleet${sunk ? " sunk" : ""}${champ === t ? " champ" : ""}">${badge(t, 1)}<span class="fname">${esc(t.name)}</span><span class="ftrack">${sunk ? `<span class="fcalm">⚓ ${champ ? "" : "Calm Belt"}</span>` : `<span class="fship" style="left:calc(${(at * 100).toFixed(1)}% - 9px)" title="${p == null ? "" : pct1(p)}">⛵${crewFlag(mgrAt(t, wk), "fflag")}</span>`}<span class="fend">🏝️</span></span><span class="fpct num">${champ === t ? "🏆" : p == null ? "–" : sunk ? "—" : pct1(p)}</span></div>`; }).join("");
  return `<section class="routesec"><div class="vhead" style="margin-bottom:10px"><div><h3 style="margin:0">The Route to Laugh Tale</h3><p class="muted" style="margin:2px 0 0">${s.done ? `${esc(champ ? champ.name : "")} reached Laugh Tale.` : `${wk > s.regWeeks ? esc(roundName(s, s.matchups.find((m) => m.wk === wk && m.tier === "WINNERS_BRACKET") || {}) || "Playoffs") : `Week ${wk}`}: ${esc(islandOf(s, wk))}. Flags mark each week's top score.`}</p></div><button class="morebtn" data-go="odds">Title Odds →</button></div>
    <div class="box routebox"><div class="routescroll">${chart}</div><div class="fleethead"><span>The fleet</span><span>Title odds</span></div>${rows}</div></section>`;
}
// Home's playoff banner in a postseason week: the road to the Bowl (or Championship Week), the field with seeds, who's
// alive and each one's title odds, and the Bum Bowl watch, so the playoffs open the page like the NFL's do
function playoffBanner(s, wk) {
  if (wk <= s.regWeeks) return "";
  const B = `Buckaroo Bowl ${roman(s.year - D.firstYear + 1)}`, ms = s.matchups.filter((m) => m.wk === wk), fin = (m) => m.win != null && m.win !== 0 && !m.live;
  const o = s.odds, oi = o ? o.weeks.length - 1 : -1, title = (id) => (o && o.t[id] && o.t[id].c[oi] != null ? o.t[id].c[oi] : null);
  const out = new Set(s.matchups.filter((m) => m.tier === "WINNERS_BRACKET" && fin(m)).map((m) => (m.win === m.h ? m.a : m.h)));
  const bowl = ms.find((m) => m.tier === "WINNERS_BRACKET" && m.wk === bowlWeek(s) && m.a), champ = bowl && fin(bowl) ? bowl.win : null;
  const field = s.teams.filter((t) => t.seed && t.seed <= s.playoffTeams).sort((a, b) => a.seed - b.seed);
  const chip = (t) => { const gone = out.has(t.id), p = title(t.id);
    return `<span class="pochip${gone ? " out" : ""}${champ === t.id ? " champ" : ""}"><b class="seed">${t.seed}</b>${badge(t, 1)}<span><span class="ponm">${esc(t.name)}</span><small>${champ === t.id ? "Champions" : gone ? "Eliminated" : p != null ? `${pct1(p)} title` : "Alive"}</small></span></span>`; };
  const head = champ ? `🏆 ${esc(s.byId[champ].name)} win ${B}` : bowl ? `${esc(s.byId[bowl.h].name)} vs ${esc(s.byId[bowl.a].name)} for the title` : "Win or go home";
  const bum = ms.find((m) => (playoffStage(s, m) || {}).kind === "bum"), ladder = ms.filter((m) => (playoffStage(s, m) || {}).kind === "ladder");
  const bumLine = bum ? `🗑️ <b>Bum Bowl:</b> ${esc(s.byId[bum.h].name)} vs ${esc(s.byId[bum.a].name)} · ${fin(bum) ? `${esc(s.byId[bum.win === bum.h ? bum.a : bum.h].name)} finish last and pay the Marines ฿25M` : "the loser finishes last and pays the Marines ฿25M"}`
    : ladder.length ? `🪜 <b>Consolation ladder:</b> ${ladder.map((m) => `${esc(s.byId[m.h].name)} vs ${esc(s.byId[m.a].name)}`).join(" · ")} · win and you're safe from last; lose and the Bum Bowl is next` : "";
  return `<div class="box pobanner${bowl ? " bowlgame" : " pogame"}"><div class="bowlhead ${bowl ? "st-bowl" : "st-playoff"}"><span>${bowl ? "🏆 Championship Week" : `🏈 The Road to ${B}`}</span><small>${s.year} Playoffs</small></div>
    <div class="potitle">${head}</div><div class="pofield">${field.map(chip).join("")}</div>${bumLine ? `<p class="pobum">${bumLine}</p>` : ""}${bowl ? `<p class="powiki">${gameLink("bowl", s.year, `${B} →`)}${bum ? gameLink("bum", s.year, `${s.year} Bum Bowl →`) : ""}</p>` : ""}</div>`;
}
function home() {
  const s = S[lastYear] || D.seasons[D.seasons.length - 1];
  const n = s.year - D.firstYear + 1;
  // The week to feature: the one in progress, or the last one played
  const wk = s.done ? Math.max(...s.matchups.map((m) => m.wk)) : s.curWeek;
  const games = s.matchups.filter((m) => m.wk === wk);
  const anyLive = games.some((m) => m.on);
  const o = s.odds, oi = o ? o.weeks.length - 1 : -1;
  const odd = (id, k = "c") => (o ? o.t[id][k][oi] : null);
  const rec = Object.fromEntries(asOf(s, Math.min(wk, s.regWeeks)).rows.map((x) => [x.t.id, x]));
  const wkName = wk > s.regWeeks ? (wk === Math.max(...s.matchups.map((m) => m.wk)) && s.done ? "Buckaroo Bowl " + roman(n) : wk === bowlWeek(s) ? "Championship Week" : ((playoffStage(s, games.find((m) => m.tier === "WINNERS_BRACKET")) || {}).name || "Playoff") + "s") : `Week ${wk}`;
  const built = new Date(D.built);
  const when = built.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });

  // Scoreboard
  const scoreCards = scoreList(s, wk, games, rec, (m) => `data-opengame="${s.year}|${wk}|${m.h}"`, wk > s.regWeeks ? roundName(s, games[0] || {}) || wkName : `Week ${wk}`);

  // Standings snapshot with odds
  const rows = asOf(s, null).rows;
  const delta = (id, k = "c") => (o && oi > 0 ? o.t[id][k][oi] - o.t[id][k][oi - 1] : 0);
  const oddCell = (id, k) => { const v = odd(id, k), d = delta(id, k); return `<td class="n">${v != null ? `${pct1(v)}${k === "p" && Math.abs(d) > 0.5 ? ` <span class="${d > 0 ? "w" : "l"}">${d > 0 ? "▲" : "▼"}</span>` : ""}` : "—"}</td>`; };
  const table = `<div class="box scroll"><table class="compact homestand"><thead><tr><th class="n">#</th><th>Team</th><th class="n"><span class="lg">Record</span><span class="sm">W-L</span></th><th class="n">PF</th><th class="n">PA</th>${s.done ? "" : `<th class="n"><span class="lg">Playoffs</span><span class="sm">Playoff</span></th>`}<th class="n">Title</th></tr></thead><tbody>
    ${rows.map((x, i) => `<tr class="${!s.done && i === s.playoffTeams - 1 ? "cut" : ""}"><td class="n">${s.done && x.t.final ? x.t.final : i + 1}</td><td>${teamCell(x.t, undefined, markTag(s, x.t.id))}</td><td class="n"><b>${recStr(x)}</b></td><td class="n">${Math.round(x.pf)}</td><td class="n muted">${Math.round(x.pa)}</td>
      ${s.done ? "" : oddCell(x.t.id, "p")}${oddCell(x.t.id, "c")}</tr>`).join("")}
    </tbody></table></div>`;

  // Stars of the featured week (started players), and the worst bench call
  const sps = s.spans(wk), starts = [], benches = [];
  for (const sp of sps) for (const id in s.lineups[sp] || {}) for (const p of s.lineups[sp][id]) (p.slot === "BN" ? benches : p.slot === "IR" ? [] : starts).push({ p, t: s.byId[id] });
  const stars = starts.sort((a, b) => b.p.pts - a.p.pts).slice(0, 5);
  const blunder = benches.sort((a, b) => b.p.pts - a.p.pts)[0];
  const starList = stars.map((x) => `<li><span>${posTag(x.p.pos)}${pn(x.p.n)}<small class="ctx sub">${esc(x.t.name)}</small></span><span class="num">${f1(x.p.pts)}</span></li>`).join("");

  // Odds movers since the week before
  let movers = "";
  if (o && oi > 0) {
    const ms = s.teams.map((t) => ({ t, d: delta(t.id) })).sort((a, b) => b.d - a.d);
    const mv = (x) => `<li><span>${badge(x.t, 1)} ${esc(x.t.name)}<small class="ctx sub">${oddsReason(s, x.t.id, o.weeks[oi]) || ""}</small></span><span class="num ${x.d > 0 ? "w" : "l"}">${x.d > 0 ? "+" : "−"}${Math.round(Math.abs(x.d))}</span></li>`;
    movers = `<div class="box rec"><div class="k">Title Odds Movers <span class="muted" style="font-weight:500">· ${s.done ? "after the playoffs" : o.weeks[oi] > s.regWeeks ? `through ${wkLabel(s, o.weeks[oi]).replace("Wk", "week")}` : `after week ${o.weeks[oi]}`}</span></div><ol class="swing">${ms.slice(0, 2).filter((x) => x.d > 0.5).map(mv).join("")}${ms.slice(-2).reverse().filter((x) => x.d < -0.5).map(mv).join("")}</ol><button class="morebtn" data-go="odds">See All Odds</button></div>`;
  }

  // Latest moves
  const latest = TX.slice(0, 6).map((x) => x.type === "trade"
    ? `<li><span><span class="pill gold">Trade</span> ${esc(x.s.byId[x.tr.teams[0]].name)} ⇄ ${esc(x.s.byId[x.tr.teams[1]].name)}<small class="ctx sub">${Object.entries(x.tr.got).map(([id, g]) => `${esc(x.s.byId[id].abbrev)} got ${g.map((p) => esc(p.split("|")[0])).join(", ")}`).join(" · ")}</small></span><span class="muted num">${x.y} wk ${x.tr.wk}</span></li>`
    : `<li><span>${badge(x.t, 1)} ${esc(x.t.name)}<small class="ctx sub">${x.m.add.map((p) => "+ " + esc(p.split("|")[0])).concat(x.m.drop.map((p) => "− " + esc(p.split("|")[0]))).join("  ")}</small></span><span class="muted num">${x.y} wk ${x.m.wk}</span></li>`).join("");

  // Defending champ and current favorite
  const prev = D.seasons.filter((x) => x.done).slice(-1)[0];
  const champ = prev && prev.teams.find((t) => t.final === 1);
  const fav = o ? [...s.teams].sort((a, b) => odd(b.id) - odd(a.id))[0] : rows[0].t;

  return `<div class="vhead"><div><div class="eyebrow">Buckaroo Bowl ${roman(n)} · ${s.year} · ${esc(islandOf(s, wk))}</div><h2>${wkName}${anyLive ? ` <span class="pill live" style="vertical-align:middle">${GL() ? "🧭" : "●"} Live</span>` : ""}</h2><p>Scores as of ${when}. ${anyLive ? "Live scores refresh about every 5 minutes while games are on." : ""}</p></div>
    <button class="morebtn" data-goweek="${s.year}|${wk}">All Lineups →</button></div>
  ${playoffBanner(s, wk)}${scoreCards}${wantedWall(s, wk)}
  ${NEWS.length ? `<section style="margin:0 0 28px"><div class="vhead" style="margin-bottom:12px"><h3 style="margin:0">Top Stories</h3><button class="morebtn" data-go="news">All News →</button></div><div class="topstories">${newsCard(NEWS[0], true, true)}<div class="newslist">${NEWS.slice(1, 3).map((a) => newsCard(a)).join("")}</div></div></section>` : ""}
  ${routeChart(s)}
  <div class="homegrid">
    <div class="homemain">
    <section><h3>Standings</h3>${table}<p class="note">${s.done ? "Final standings." : `Dashed line marks the playoff cut. Odds update after each finished week; arrows show the change in playoff odds.${markKey(s, rows.map((x) => x.t.id))}`}</p></section>
    ${s.odds && s.odds.picture && s.odds.picture.week >= 8 ? pictureHtml(s) : ""}
    <section><div class="vhead" style="margin-bottom:12px"><h3 style="margin:0">Latest Moves</h3><button class="morebtn" data-go="transactions">All Transactions →</button></div><div class="box rec"><ol class="swing">${latest}</ol></div></section>
    </div>
    <div class="homeside">
      ${champ || fav ? `<div class="strip" style="margin:0">
        ${champ ? `<button class="box stat" data-go="trophies" style="text-align:left;cursor:pointer"><div class="k">Defending Champ</div><div class="v" style="font-size:19px">${esc(champ.name)}</div><div class="s">${mgrName(champ.mgr)} · Bowl ${roman(prev.year - D.firstYear + 1)}</div></button>` : ""}
        ${!s.done && fav ? `<button class="box stat" data-go="odds" style="text-align:left;cursor:pointer"><div class="k">Title Favorite</div><div class="v" style="font-size:19px">${esc(fav.name)}</div><div class="s">${mgrName(fav.mgr)}${odd(fav.id) != null ? ` · ${pct1(odd(fav.id))}` : ""}</div></button>` : ""}
      </div>` : ""}
      ${((em) => em.length === 4 ? `<div class="box rec emps"><div class="k">👑 The Four Emperors</div><ol class="swing">${em.map((e) => `<li><span>${mbadge(e.k, 1)} <button class="mlink" data-go="mgr-${e.k}">${esc(D.managers[e.k].first)}</button></span><span class="num">${e.r}</span></li>`).join("")}</ol><button class="morebtn" data-go="managers">The Grand Line →</button></div>` : "")(emperors())}
      ${stars.length ? `<div class="box rec"><div class="k">Stars of ${wkName.startsWith("Week") ? wkName : "the Week"}</div><ol class="swing">${starList}</ol>${blunder && blunder.p.pts >= 10 ? `<div class="ctx">Bench blunder: ${pn(blunder.p.n)} scored ${f1(blunder.p.pts)} on ${esc(blunder.t.name)}'s bench.</div>` : ""}</div>` : ""}
      ${movers}
      ${allPosts().length ? `<div class="box rec ddm"><div class="k">${GL() ? "🐌 Den Den Mushi" : "From the Feed"}</div><div class="feed">${allPosts().slice(0, 4).map((x) => postHtml(x.p, x.a)).join("")}</div><button class="morebtn" data-go="social">Open Social →</button></div>` : ""}
    </div>
  </div>`;
}

