// ---------- Render ----------
function render() {
  zoomClose(); // a new page (Back included) never keeps the last page's viewer open
  chrome(); $("#ticker").innerHTML = tickerHtml();
  if (mapObj) { mapObj.remove(); mapObj = null; }
  const v = state.view;
  // Each view's page; anything else is the History tab's trophy room
  const page = { thread: threadView, tag: tagView, season: seasonView, mgr: mgrView, managers, players: playersView, leaders: leadersView, player: playerView, home, news: newsView,
    rankings: rankingsView, article: articleView, social: socialView, accounts: accountsView, odds: oddsView, map: mapView, overrated: overratedView, transactions: txView,
    h2h, rivalry: rivalryView, ratings: ratingsView, records, award: awardView, ow: owView, user: userView, laughtale: laughTaleView, ltclass: ltClassView, game: gameView,
    awards: () => awardsView("p"), mgrawards: () => awardsView("m") }[v] || trophies;
  $("#app").innerHTML = sectionTabs(v) + page();
  document.title = "Buckaroo League History";
  if (v === "map") initMap();
  if (v === "season") setTimeout(celebrate, 200);
  // On a phone the route scrolls sideways: open it on this week's island
  const rs = $(".routescroll"), here = rs && rs.querySelector(".risle.here");
  if (here) rs.scrollLeft = here.getBoundingClientRect().left - rs.getBoundingClientRect().left - rs.clientWidth / 2;
  const cur = $(".yr[aria-current=true]"); if (cur) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
}
// Score rows are divs with role="button", so Enter and Space open them too
$("#app").addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches(".srow")) { e.preventDefault(); e.target.click(); } });
$("#app").addEventListener("click", (e) => {
  const w = e.target.closest("[data-week]"); if (w) { state.week = +w.dataset.week; state.open = null; render(); return; }
  const mb = e.target.closest("[data-more]"); if (mb) { const open = mb.closest(".rec").classList.toggle("open"); mb.setAttribute("aria-expanded", open); mb.textContent = open ? "Show Top 10" : "Show Top " + (mb.closest(".rec").querySelectorAll("li").length + 1); return; }
  // Opening a matchup brings it to the top of the screen; closing it goes back to where you were
  const o = e.target.closest("[data-open]"); if (o) {
    if (state.open == null) state.openFrom = window.scrollY;
    state.open = state.open === o.dataset.open ? null : o.dataset.open; render();
    const card = $(".game.open"), rail = $(".rail");
    window.scrollTo({ top: card ? card.getBoundingClientRect().top + window.scrollY - (rail ? rail.offsetHeight : 0) - 10 : state.openFrom || 0 });
    return; }
  const gw = e.target.closest("[data-goweek]"); if (gw) { const [y, w] = gw.dataset.goweek.split("|").map(Number); state.week = w; state.open = null; go(`${y}-weekly`); return; }
  const fl = e.target.closest("[data-follow]"); if (fl) { try { const k = fl.dataset.follow; localStorage.setItem("bfl-my", myTeam() === k ? "" : k); } catch (x) {} state.picking = false; tint(); render(); return; }
  if (e.target.closest("[data-picking]")) { state.picking = !state.picking; render(); return; }
  const og = e.target.closest("[data-opengame]"); if (og) { const [y, w, h] = og.dataset.opengame.split("|").map(Number); state.week = w; state.open = `${w}-${h}`; state.gameTab = "stats"; go(`${y}-weekly`); return; }
  const gt = e.target.closest("[data-gtab]"); if (gt) { state.gameTab = gt.dataset.gtab; render(); return; }
  const owy = e.target.closest("[data-owyear]"); if (owy) { state.owYear = owy.dataset.owyear === "all" ? null : +owy.dataset.owyear; render(); return; }
  const lb = e.target.closest("[data-ly],[data-lpos],[data-lall]"); if (lb) { const d = lb.dataset; if (d.ly) state.ly = +d.ly; if ("lpos" in d) state.lpos = d.lpos; state.lall = !!d.lall; render(); return; }
  const nkb = e.target.closest("[data-nk]"); if (nkb) { state.nk = nkb.dataset.nk; render(); return; }
  const ay = e.target.closest("[data-awyear]"); if (ay) { state.awYear = +ay.dataset.awyear; if (!ay.dataset.go) { render(); return; } } // a link can also pick the year it opens to
  const oy = e.target.closest("[data-oddsyear]"); if (oy) { state.oddsYear = +oy.dataset.oddsyear; state.oddsFocus = null; render(); return; }
  const ok = e.target.closest("[data-oddskey]"); if (ok) { state.oddsKey = ok.dataset.oddskey; render(); return; }
  const osp = e.target.closest("[data-oddsspan]"); if (osp) { state.oddsSpan = osp.dataset.oddsspan; render(); return; }
  const ef = e.target.closest("[data-elofocus]"); if (ef) { state.eloFocus = state.eloFocus === ef.dataset.elofocus ? null : ef.dataset.elofocus; render(); return; }
  const ot = e.target.closest("[data-oddsteam]"); if (ot) { state.oddsFocus = state.oddsFocus === +ot.dataset.oddsteam ? null : +ot.dataset.oddsteam; render(); return; }
  const fs2 = e.target.closest("[data-feedsort]"); if (fs2) { state.feedSort = fs2.dataset.feedsort; render(); return; }
  const rw = e.target.closest("[data-rankwk]"); if (rw) { state.rankWk = +rw.dataset.rankwk; render(); return; }
  const gy = e.target.closest("[data-guys]"); if (gy) { state.guys = gy.dataset.guys; render(); return; }
  if (e.target.closest("[data-guysall]")) { state.guysAll = !state.guysAll; render(); return; }
  if (e.target.closest("[data-hist]")) { state.histOpen = !state.histOpen; render(); return; }
  const ry = e.target.closest("[data-recyear]"); if (ry) { state.recYear = ry.dataset.recyear === "all" ? null : +ry.dataset.recyear; render(); return; }
  const my = e.target.closest("[data-mapyear]"); if (my) { state.mapYear = my.dataset.mapyear === "all" ? "all" : +my.dataset.mapyear; render(); return; }
  const by = e.target.closest("[data-bumyear]"); if (by) { state.bumYear = +by.dataset.bumyear; render(); return; }
  const r = e.target.closest("[data-roster]"); if (r) { state.rosterTeam = +r.dataset.roster; render(); }
});
$("#app").addEventListener("change", (e) => {
  const id = e.target.id;
  if (id === "moveTeam") { state.moveTeam = e.target.value; render(); }
  if (id === "rosterWeek") { state.rosterWeek = e.target.value; render(); }
  if (id === "standWeek") { state.standWeek = e.target.value; render(); }
  if (id === "lsort") { state.lsort = e.target.value; render(); return; }
  if (id === "ppos" || id === "psort") { state[id] = e.target.value; $("#plist").innerHTML = playerRows(); }
  if (id === "txy" || id === "txm" || id === "txt") { state[id] = e.target.value; $("#txlist").innerHTML = txRows(); }
});
// Search boxes update only their results so typing keeps focus
function oddsDayHover(e, wrap) {
  const s = S[+wrap.dataset.y], D_ = s && s.oddsDaily; if (!D_) return;
  const mi = { c: 0, p: 1, l: 2 }[wrap.dataset.key], days = Object.keys(D_.days).sort(), { W, L, R } = OC;
  const t0 = Date.parse(days[0]), t1 = Date.parse(days[days.length - 1]), xOf = (d) => L + (t1 === t0 ? 0 : ((Date.parse(d) - t0) * (W - L - R)) / (t1 - t0));
  const svg = wrap.querySelector("svg"), r = svg.getBoundingClientRect(), vx = ((e.clientX - r.left) * W) / r.width;
  const d = days.reduce((b, x) => (Math.abs(xOf(x) - vx) < Math.abs(xOf(b) - vx) ? x : b), days[0]), x = xOf(d), day = D_.days[d];
  const line = svg.querySelector(".hoverline"); line.setAttribute("x1", x); line.setAttribute("x2", x); line.style.display = "";
  const rows = [...s.teams].filter((t) => day.teams[t.id]).sort((a, b) => day.teams[b.id][mi] - day.teams[a.id][mi]);
  const trades = Object.entries(D_.trades || {}).filter(([, td]) => td === d).map(([k]) => s.trades.find((t) => `${t.wk}-${[...t.teams].sort((a, b) => a - b).join("-")}` === k)).filter(Boolean);
  const label = new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const tip = wrap.querySelector(".oddstip");
  tip.innerHTML = `<b>${label}${day.weekly ? ` · after week ${day.wk}` : ""}</b>` + rows.map((t) => `<div class="${state.oddsFocus === t.id ? "sel" : ""}">${badge(t, 1)}<span>${esc(t.name)}</span><span class="num">${pct1(day.teams[t.id][mi])}</span></div>`).join("")
    + trades.map((tr) => `<small class="muted" style="display:block;margin-top:6px">⇄ ${tr.teams.map((id) => `${esc(s.byId[id].name)} got ${(tr.got[id] || []).map((p) => esc(p.split("|")[0])).join(", ")}`).join("; ")}</small>`).join("");
  tip.hidden = false;
  const px = ((x / W) * r.width) + (r.left - wrap.getBoundingClientRect().left), wW = wrap.clientWidth, tw = tip.offsetWidth;
  tip.style.left = Math.max(4, Math.min(wW - tw - 4, px > wW / 2 ? px - tw - 14 : px + 14)) + "px";
}
function oddsHover(e) {
  const wrap = e.target.closest && e.target.closest(".oddswrap");
  for (const w of document.querySelectorAll(".oddswrap")) if (w !== wrap) { const t = w.querySelector(".oddstip"); if (t) t.hidden = true; const l = w.querySelector(".hoverline"); if (l) l.style.display = "none"; }
  if (!wrap) return;
  if (wrap.classList.contains("elowrap")) return eloHover(e, wrap);
  if (wrap.dataset.span === "day") return oddsDayHover(e, wrap);
  const s = S[+wrap.dataset.y], key = wrap.dataset.key, o = s && s.odds;
  if (!o) return;
  const svg = wrap.querySelector("svg"), r = svg.getBoundingClientRect(), ax = oddsAxis(s), n = ax.length;
  const vx = ((e.clientX - r.left) * OC.W) / r.width;
  const i = Math.max(0, Math.min(o.weeks.length - 1, Math.round(((vx - OC.L) / (OC.W - OC.L - OC.R)) * (n - 1))));
  const x = OC.L + (n === 1 ? 0 : (i * (OC.W - OC.L - OC.R)) / (n - 1));
  const line = svg.querySelector(".hoverline");
  line.setAttribute("x1", x); line.setAttribute("x2", x); line.style.display = "";
  const rows = [...s.teams].sort((a, b) => o.t[b.id][key][i] - o.t[a.id][key][i]);
  const tip = wrap.querySelector(".oddstip");
  tip.innerHTML = `<b>${wkLabel(s, o.weeks[i]) === "Draft" ? "Draft Day" : wkLabel(s, o.weeks[i])}</b>` + rows.map((t) => `<div class="${state.oddsFocus === t.id ? "sel" : ""}">${badge(t, 1)}<span>${esc(t.name)}</span><span class="num">${pct1(o.t[t.id][key][i])}</span></div>`).join("");
  tip.hidden = false;
  const px = ((x / OC.W) * r.width) + (r.left - wrap.getBoundingClientRect().left);
  const wW = wrap.clientWidth, tw = tip.offsetWidth;
  tip.style.left = Math.max(4, Math.min(wW - tw - 4, px > wW / 2 ? px - tw - 14 : px + 14)) + "px";
}
// Laboon's chart: every manager's rating after the week under the pointer, with that week's change
function eloHover(e, wrap) {
  const svg = wrap.querySelector("svg"), r = svg.getBoundingClientRect(), n = ELO.steps.length, { W, L, R } = ER;
  const vx = ((e.clientX - r.left) * W) / r.width;
  const i = Math.max(0, Math.min(n - 1, Math.round(((vx - L) / (W - L - R)) * (n - 1))));
  const x = L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1)), st = ELO.steps[i];
  const line = svg.querySelector(".hoverline"); line.setAttribute("x1", x); line.setAttribute("x2", x); line.style.display = "";
  // Managers in that season, at their rating after that week (or their last game before it)
  const rows = Object.entries(ELO.hist).map(([k, hs]) => { let p = null; for (const h of hs) if (h.i <= i && h.y === st.y) p = h; return p && { k, p }; }).filter(Boolean).sort((a, b) => b.p.r - a.p.r);
  const tip = wrap.querySelector(".oddstip");
  tip.innerHTML = `<b>${st.y} · Week ${st.wk}${st.po ? " · Playoffs" : ""}</b>` + rows.map(({ k, p }) => { const now = p.i === i, d = Math.round(p.d);
    return `<div class="${state.eloFocus === k ? "sel" : ""}">${mbadge(k, 1)}<span>${mgrName(k)}${now ? ` <small class="muted">${p.won === 1 ? "beat" : p.won === 0 ? "lost to" : "tied"} ${esc(D.managers[p.opp] ? D.managers[p.opp].first : "")}</small>` : ""}</span><span class="num">${Math.round(p.r)}${now ? ` <small class="${d > 0 ? "w" : d < 0 ? "l" : "muted"}">${d > 0 ? "+" : ""}${d}</small>` : ""}</span></div>`; }).join("");
  tip.hidden = false;
  const px = ((x / W) * r.width) + (r.left - wrap.getBoundingClientRect().left), wW = wrap.clientWidth, tw = tip.offsetWidth;
  tip.style.left = Math.max(4, Math.min(wW - tw - 4, px > wW / 2 ? px - tw - 14 : px + 14)) + "px";
}
$("#app").addEventListener("pointermove", oddsHover);
$("#app").addEventListener("pointerdown", oddsHover);
document.addEventListener("pointerleave", () => oddsHover({ target: document.body }));
// The win chance chart rewinds under the mouse (a tap or drag on phones) and snaps back to now when the mouse leaves
function wpPoint(e) {
  const box = e.target.closest && e.target.closest(".wpscrubbed"), svg = box && e.target.closest("svg");
  if (!svg || (e.type === "pointermove" && e.pointerType !== "mouse" && !e.buttons)) return;
  const r = svg.getBoundingClientRect(), n = +box.dataset.n, vx = ((e.clientX - r.left) * WPC.W) / r.width;
  wpScrub(box, Math.round(((vx - WPC.L) / (WPC.W - WPC.L - WPC.R)) * (n - 1)));
}
$("#app").addEventListener("pointerdown", wpPoint);
$("#app").addEventListener("pointermove", wpPoint);
$("#app").addEventListener("pointerout", (e) => {
  const svg = e.pointerType === "mouse" && e.target.closest && e.target.closest(".wpscrubbed svg");
  if (svg && !svg.contains(e.relatedTarget)) { const box = svg.closest(".wpscrubbed"); wpScrub(box, +box.dataset.n - 1); }
});
$("#app").addEventListener("input", (e) => {
  if (e.target.id === "pq") { state.pq = e.target.value; $("#plist").innerHTML = playerRows(); }
  if (e.target.id === "txq") { state.txq = e.target.value; $("#txlist").innerHTML = txRows(); }
});
window.addEventListener("popstate", (e) => { parseHash(); render(); window.scrollTo({ top: (e.state && e.state.scroll) || 0 }); });
// A hash typed or pasted by hand (no history state of ours)
window.addEventListener("hashchange", () => { if (!history.state) { parseHash(); render(); } });
