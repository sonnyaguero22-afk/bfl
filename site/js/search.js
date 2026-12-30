// ---------- Trophy viewer: tap a trophy or ring anywhere to see it full size, like a wiki's media viewer ----------
// ---------- Search: one box for the whole site (Sonny wanted to find things without clicking into each page) ----------
// Players, managers, team names, seasons and their tabs, Bowls, awards, rivalries, GLSN stories, Social accounts and the
// main pages, matched word by word (every word of the query has to start a word of the entry); "/" or Ctrl+K opens it
let SEARCH = null;
const fold = (x) => String(x).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/²/g, "2").replace(/[^a-z0-9$ ]+/g, " ").replace(/\s+/g, " ").trim();
function searchIndex() {
  if (SEARCH) return SEARCH;
  const out = [], add = (kind, label, sub, go, keys = "", w = 0) => out.push({ kind, label, sub, go, w, t: fold(label), k: fold(`${label} ${keys}`) });
  for (const k of PEOPLE) { const ts = [...new Set(D.seasons.flatMap((s) => s.teams.filter((t) => tmMgrs(t).includes(k)).flatMap((t) => (t.eras ? t.eras.filter((e) => e.mgr === k).map((e) => e.name) : [t.name]))))];
    if (!games.some((g) => g.mgr === k)) continue;
    add("Manager", D.managers[k].name, ts.join(" · "), `mgr-${k}`, `${D.managers[k].first} ${initials(k)} ${ts.join(" ")}`, 60); }
  const seenT = new Set();
  for (const s of [...D.seasons].reverse()) for (const t of s.teams) for (const e of t.eras || [{ name: t.name, mgr: t.mgr }]) { if (e.mgr === "nomanager" || seenT.has(`${e.name}|${e.mgr}`)) continue; seenT.add(`${e.name}|${e.mgr}`);
    add("Team", e.name, `${D.managers[e.mgr].first}'s team · ${s.year}`, `mgr-${e.mgr}`, `${t.abbrev || ""} ${D.managers[e.mgr].first}`, 40); }
  for (const p of PL) add("Player", p.n, `${p.pos} · ${p.pro} · ${yrs(p.years)}${p.starts ? ` · ${f1(p.ptsS)} pts` : ""}`, `p-${p.k}`, `${p.names.join(" ")} ${POS_NAME[p.pos] || p.pos} ${NFL_TEAMS[p.pro] || ""}`, Math.min(35, Math.sqrt(p.ptsS)));
  for (const y of years.filter((yy) => S[yy])) { const s = S[y], c = s.done && s.teams.find((t) => t.final === 1);
    add("Season", `${y} season`, c ? `Champion: ${c.name}` : "In progress", `${y}`, `${y}`, 55);
    for (const [tab, l] of TABS) if (tab !== "overview") add("Season", `${y} ${l}`, `${y} season`, `${y}-${tab}`, `${y} ${tab}`, 20);
    if (gameSet(s, "bowl")) add("Game", bowlName(y), `${y} championship${s.done ? "" : ` · ${gamePhase(gameSet(s, "bowl")) === "pre" ? "upcoming" : "this week"}`}`, `bowl-${y}`, `${y} bowl ${y - D.firstYear + 1} championship title final super`, 50);
    if (gameSet(s, "bum")) add("Game", `${y} Bum Bowl`, `${y} last place`, `bum-${y}`, `${y} bum last place consolation toilet`, 40); }
  for (const [k, e, nm, cat] of [...AWARDS, ...MGR_AWARDS]) add("Award", `${e} ${nm}`, cat, `aw-${k}`, `${nm} ${cat} award`, 45);
  const ppl = PEOPLE.filter((k) => games.some((g) => g.mgr === k));
  for (const [i, a] of ppl.entries()) for (const b of ppl.slice(i + 1)) if (games.some((g) => g.mgr === a && g.oppMgr === b))
    add("Rivalry", `${D.managers[a].first}–${D.managers[b].first} rivalry`, "Every meeting", rvKey(a, b), `${D.managers[a].first} ${D.managers[b].first} vs versus h2h head to head`, 30);
  for (const [go, label, keys] of [["home", "Home", ""], ["news", "News", "stories articles"], ["rankings", "Power Rankings", "power"], ["social", "Social", "timeline posts tweets"], ["accounts", "Social Accounts", "who to follow glsn straw hats team accounts"], ["odds", "Title Odds", "playoff odds luffy chances"],
    ["managers", "Managers", ""], ["ratings", "Laboon ratings", "elo laboon"], ["h2h", "Head-to-Head", "h2h versus"], ["map", "Map", "where"], ["players", "Players", ""], ["leaders", "League Leaders", "stats"],
    ["overrated", "Overrated", "projections"], ["transactions", "Transactions", "trades adds drops waivers"], ["awards", "Player Awards", ""], ["mgrawards", "Manager Awards", ""], ["trophies", "Buckaroo Bowls", "champions history"],
    ["laughtale", "Laugh Tale", "hall of fame"], ["records", "Record Book", "records"], ["ow-bounty", "Bounty Board", "most wanted ones to watch"], ["ow-gear5", "Gear 5", ""], ["ow-seastone", "Seastoned", ""]])
    add("Page", label, "", go, keys, 50);
  for (const a of ALL_NEWS) if (a.type !== "live" && a.title) add("Story", a.title, newsWhen(a), `news-${a.id}`, `${a.type} ${newsWhen(a)}`, a.year - D.firstYear);
  for (const u of Object.values(accounts())) add("Account", u.author, u.handle, `u-${u.k}`, u.handle, OFFICIAL[u.kind] ? 25 : 5);
  return (SEARCH = out);
}
function searchFind(q) {
  const toks = fold(q).split(" ").filter(Boolean); if (!toks.length) return [];
  const re = toks.map((t) => new RegExp(`(^|\\s)${t.replace(/[$]/g, "\\$&")}`));
  return searchIndex().map((x) => { if (!re.every((r) => r.test(x.k))) return null;
    const full = fold(q), sc = (x.t === full ? 200 : x.t.startsWith(full) ? 120 : re.every((r) => r.test(x.t)) ? 70 : 0) + x.w - x.t.length / 20;
    return { x, sc }; }).filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 14).map((r) => r.x);
}
const KIND_E = { Manager: "👤", Team: "🏴‍☠️", Player: "🏈", Season: "📅", Game: "🏆", Award: "🎖️", Rivalry: "⚔️", Page: "📄", Story: "📰", Account: "💬" };
function searchOpen() {
  let o = $("#searchview");
  if (!o) { o = document.createElement("div"); o.id = "searchview"; o.innerHTML = `<div class="sv-box" role="dialog" aria-label="Search the site"><div class="sv-in"><span aria-hidden="true">🔍</span><input id="sv-q" type="text" enterkeyhint="search" placeholder="Search players, managers, teams, seasons, stories…" autocomplete="off" spellcheck="false"><button class="sv-x" aria-label="Close">✕</button></div><div class="sv-res" id="sv-res"></div></div>`;
    document.body.appendChild(o);
    o.addEventListener("click", (e) => { if (e.target === o || e.target.closest(".sv-x")) searchClose(); const r = e.target.closest("[data-sgo]"); if (r) { searchClose(); go(r.dataset.sgo); } });
    const q = o.querySelector("#sv-q");
    q.addEventListener("input", () => searchRender(q.value));
    q.addEventListener("keydown", (e) => { const items = [...o.querySelectorAll("[data-sgo]")], i = items.findIndex((x) => x.classList.contains("on"));
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = items.length ? (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length : -1; items.forEach((x, j) => x.classList.toggle("on", j === n)); if (items[n]) items[n].scrollIntoView({ block: "nearest" }); }
      if (e.key === "Enter" && items.length) { e.preventDefault(); searchClose(); go((items[i] || items[0]).dataset.sgo); }
      if (e.key === "Escape") searchClose(); }); }
  o.hidden = false; document.body.classList.add("svopen"); const q = o.querySelector("#sv-q"); q.value = ""; searchRender(""); setTimeout(() => q.focus(), 0);
}
function searchClose() { const o = $("#searchview"); if (o) o.hidden = true; document.body.classList.remove("svopen"); }
function searchRender(q) {
  const box = $("#sv-res"), rs = searchFind(q);
  box.innerHTML = !q.trim() ? `<p class="sv-hint">Try a player (“McCaffrey”), a manager (“Sonny”), a team name, “2025 draft”, “Bowl II”, “Sanji”, “Sonny Kaushal” for a rivalry, or a story headline.</p>`
    : rs.length ? rs.map((x, i) => `<button class="sv-r${i ? "" : " on"}" data-sgo="${esc(x.go)}"><span class="sv-e" aria-hidden="true">${KIND_E[x.kind]}</span><span class="sv-t"><b>${esc(x.label)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span><span class="sv-k">${x.kind}</span></button>`).join("")
    : `<p class="sv-hint">Nothing matches “${esc(q)}”.</p>`;
}
document.getElementById("searchbtn").addEventListener("click", () => searchOpen());
document.addEventListener("keydown", (e) => { const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "");
  if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); searchOpen(); } });
function zoomOpen(z) {
  const [kind, v] = z.split(":"), y = +v;
  let art, title, sub, go;
  // A player's photo, full size: its own filter and mask ids (z), since the page's copies keep theirs
  if (kind === "p") { const p = P[v]; if (!p) return; art = playerToon(p).replace(/(id="|url\(#)(pc[a-z0-9]+)/g, "$1$2z"); if (!art) return;
    title = esc(p.n); sub = `${esc((POS_NAME[p.pos] || p.pos).replace(/^./, (c) => c.toUpperCase()))}${NFL_TEAMS[p.pro] ? ` · ${esc(NFL_TEAMS[p.pro])}` : ""}</small><small>${toonCaption(p)}`; go = null; }
  else if (kind === "r") { const s = S[y], c = s && s.teams.find((t) => t.final === 1); if (!c) return;
    art = ringArt(y); title = `Buckaroo Bowl ${roman(y - D.firstYear + 1)} ring`; sub = `${esc(nameAt(c, s.regWeeks))} · ${mgrName(c.mgr)} · ${y}</small><small>${ringDesign(y)}`; go = `bowl-${y}`; }
  else { const a = trInfo(v); if (!a.nm) return; art = trophy(v); title = v === "bowl" ? "The Buckaroo Bowl trophy" : `The ${esc(a.nm)} trophy`.replace("The The", "The");
    sub = v === "bowl" ? "Awarded to the league champion" : `${a.mgr ? "Manager" : "Player"} award · ${esc(a.cat)}`; go = a.go; }
  let el = document.getElementById("zoomview");
  if (!el) { el = document.createElement("div"); el.id = "zoomview"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); document.body.appendChild(el); }
  el.innerHTML = `<div class="zv-card"><button class="zv-x" type="button" aria-label="Close">✕</button>${art}<div class="zv-cap"><b>${title}</b><small>${sub}</small>${go ? `<button class="mlink" data-go="${go}">Read the article →</button>` : ""}</div></div>`;
  el.hidden = false; document.documentElement.classList.add("zv-on");
}
function zoomClose() { const el = document.getElementById("zoomview"); if (el) el.hidden = true; document.documentElement.classList.remove("zv-on"); }
// Runs before the page's own click handling, so tapping the picture inside a link opens the viewer instead of the article
document.addEventListener("click", (e) => {
  const zv = document.getElementById("zoomview");
  if (zv && !zv.hidden) { if (e.target.closest(".zv-x") || !e.target.closest(".zv-card")) { e.preventDefault(); e.stopPropagation(); zoomClose(); } else if (e.target.closest("[data-go]")) zoomClose(); return; }
  const z = e.target.closest("svg[data-zoom]"); if (!z || !z.closest("#app")) return;
  e.preventDefault(); e.stopPropagation(); zoomOpen(z.dataset.zoom);
}, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") zoomClose(); });
