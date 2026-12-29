// ---------- Pieces ----------
// Abbreviations shrink only by as much as they're wider than a typical three letters, so PILL stays full size and HULK just fits
const GLYPH = { I: 0.28, i: 0.25, l: 0.25, j: 0.27, "1": 0.5, f: 0.34, t: 0.36, r: 0.4, L: 0.55, J: 0.5, M: 0.88, W: 0.96, m: 0.88, w: 0.78, " ": 0.28 };
const glyphW = (str) => [...str].reduce((t, c) => t + (GLYPH[c] ?? (c === c.toUpperCase() && /[A-Z]/.test(c) ? 0.68 : 0.58)), 0);
const badge = (t, sm) => { const a = (t.abbrev || D.managers[t.mgr].first).slice(0, 4), k = Math.min(1, 2.05 / glyphW(a));
  return `<span class="badge${sm ? " sm" : ""}" style="--h:${hue[t.mgr]}${gray(t.mgr)}" aria-hidden="true"><span class="bt"${k < 1 ? ` style="font-size:${k.toFixed(2)}em"` : ""}>${esc(a)}</span></span>`; };
// Manager squares show initials like the map pins (Sonny A. → SA, Zoe → Z²), so Randy D. and Ramon A. no longer both read "RA"
// They show each crew's Jolly Roger now (Sonny: the flags are the teams' logos), its emblem on black in a ring of the team's
// color; a key with no flag (no manager) keeps the initials
const mbadge = (k, sm, txt) => D.managers[k] && k in CREW
  ? `<span class="badge crew${sm ? " sm" : ""}" style="--h:${hue[k]}${gray(k)}" title="${esc(D.managers[k].name)}" aria-hidden="true"><svg viewBox="-50 -46 100 100" xmlns="http://www.w3.org/2000/svg">${crewFlag(k, "emblem")}</svg></span>`
  : `<span class="badge${sm ? " sm" : ""}" style="--h:${hue[k]}${gray(k)}" aria-hidden="true">${esc(txt || initials(k))}</span>`;
// First and last initials ("Sonny A." → SA), except the league's own nicknames: Zoe is Z², Jordan is J$
const NICK_BADGE = { zoe: "Z²", jordan: "J$" };
const initials = (k) => NICK_BADGE[k] || D.managers[k].name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const teamCell = (t, sub, mark = "") => `<button class="mlink team" data-go="mgr-${t.mgr}">${badge(t)}<span><b>${mark}${esc(t.name)}</b><small>${esc(sub ?? (t.eras ? eraLine(t) : D.managers[t.mgr].name))}</small></span></button>`;
// NFL-style standings marks, only once it's settled whatever the points (odds.js): x clinched a playoff spot,
// * clinched the No. 1 seed, e eliminated. Sonny preferred these to Clinched and Eliminated pills
const MARKS = { x: "Clinched a playoff spot", "*": "Clinched the No. 1 seed", e: "Eliminated from playoff contention" };
const markOf = (s, id) => { const P = !s.done && s.odds && s.odds.picture; if (!P) return "";
  const st = (P.status || {})[id], sd = (P.seed || {})[id];
  return sd && sd.startsWith("clinched") ? "*" : st === "clinched" ? "x" : st === "eliminated" ? "e" : ""; };
// A non-breaking hyphen, so "x-" never ends up on a line of its own above a long team name
const markTag = (s, id) => { const k = markOf(s, id); return k ? `<b class="smark${k === "e" ? " out" : ""}" title="${MARKS[k]}">${k === "*" ? "*" : `${k}\u2011`}</b>` : ""; };
const markKey = (s, ids) => { const have = new Set(ids.map((id) => markOf(s, id))), ks = Object.keys(MARKS).filter((k) => have.has(k)); return ks.length ? ` ${ks.map((k) => `<b>${k}</b> ${MARKS[k].toLowerCase()}`).join(" · ")}.` : ""; };
const mgrName = (k) => esc(D.managers[k].name);
const posTag = (p) => p ? `<span class="posdot" style="--pc:${posVar(p)}">${esc(p)}</span>` : "";
const pn = (n) => P[slug(n)] ? `<button class="plink" data-go="p-${slug(n)}">${esc(n)}</button>` : esc(n);
const plItem = (s) => { const [n, p] = s.split("|"); return `<li>${posTag(p)}${pn(n)}</li>`; };
// Ranked card: leader up top, runners-up below
// Lists longer than 10 show the first 10 with a button for the rest
const board = (title, list, val, who, sub, note) => !list.length ? "" : `<div class="box rec"><div class="k">${title}</div>
  <div class="big"><div><div class="who">${who(list[0])}</div><div class="ctx">${sub(list[0])}</div></div><div class="v num">${val(list[0])}</div></div>
  <ol>${list.slice(1).map((x, i) => `<li class="${i >= 9 ? "more" : ""}"><span>${who(x)}<small class="ctx sub">${sub(x)}</small></span><span class="num muted">${val(x)}</span></li>`).join("")}</ol>
  ${list.length > 10 ? `<button class="morebtn" data-more aria-expanded="false">Show Top ${list.length}</button>` : ""}${note ? `<div class="ctx">${note}</div>` : ""}</div>`;

// ---------- Routing ----------
const TABS = [["overview", "Overview"], ["standings", "Standings"], ["playoffs", "Playoffs"], ["odds", "Title Odds"], ["weekly", "Weekly Scores"], ["draft", "Draft Board"], ["trades", "Trades"], ["moves", "Adds & Drops"], ["rosters", "Rosters"]];
const state = { view: "home", year: lastYear, tab: "standings", week: null, open: null, moveTeam: "all", rosterTeam: null };

function parseHash() {
  const h = (location.hash || "").slice(1);
  let m;
  if ((m = h.match(/^(\d{4})(?:-(\w+))?$/)) && years.includes(+m[1])) { if (+m[1] !== state.year) { state.standWeek = null; state.rosterWeek = null; state.oddsFocus = null; } state.view = "season"; state.year = +m[1]; state.tab = TABS.some((t) => t[0] === m[2]) ? m[2] : S[+m[1]] && S[+m[1]].done ? "overview" : "standings"; }
  else if ((m = h.match(/^mgr-(\w+)$/)) && D.managers[m[1]]) { state.view = "mgr"; state.mgr = m[1]; }
  else if ((m = h.match(/^p-([a-z0-9-]+)$/)) && (P[m[1]] || P[slug(m[1].replace(/-/g, " "))])) { state.view = "player"; state.pk = P[m[1]] ? m[1] : slug(m[1].replace(/-/g, " ")); } // old links with a suffix ("james-cook-iii") still work
  else if ((m = h.match(/^rv-(\w+)-(\w+)$/)) && D.managers[m[1]] && D.managers[m[2]]) { state.view = "rivalry"; state.rv = [m[1], m[2]]; }
  else if ((m = h.match(/^aw-([a-z]+)$/)) && awInfo(m[1])) { state.view = "award"; state.aw = m[1]; }
  else if ((m = h.match(/^lt-(founding|\d{4})$/))) { state.view = "ltclass"; state.ltClass = m[1]; }
  else if ((m = h.match(/^u-([a-z0-9_]+)$/))) { state.view = "user"; state.user = m[1]; }
  else if ((m = h.match(/^tag-([a-z]\w+)$/i))) { state.view = "tag"; state.tag = m[1].toLowerCase(); }
  else if ((m = h.match(/^th-([a-z0-9]+)$/))) { state.view = "thread"; state.thread = m[1]; }
  else if ((m = h.match(/^ow-([a-z0-9]+)$/)) && OW[m[1] === "buggyd" ? "seastone" : m[1]]) { state.view = "ow"; state.ow = m[1] === "buggyd" ? "seastone" : m[1]; } // Seastoned was briefly Buggy'd
  else if ((m = h.match(/^(bowl|bum)-(\d{4})$/)) && S[+m[2]] && S[+m[2]].done) { state.view = "game"; state.gameKind = m[1]; state.year = +m[2]; }
  else if ((m = h.match(/^news-([a-z0-9-]+)$/)) && NEWS.some((a) => a.id === m[1])) { state.view = "article"; state.newsId = m[1]; }
  else if (["home", "news", "rankings", "social", "trophies", "managers", "map", "players", "leaders", "overrated", "transactions", "odds", "h2h", "ratings", "awards", "mgrawards", "records", "laughtale", "accounts"].includes(h)) state.view = h;
  else state.view = "home"; // no or unknown hash: the home page
}
// Each page gets its own history entry so the browser's back button returns to it,
// at the same scroll position you left it
function go(token) {
  try { history.replaceState({ scroll: window.scrollY }, "", location.hash || "#"); history.pushState({ scroll: 0 }, "", "#" + token); } catch (e) {}
  parseHash(); render(); window.scrollTo({ top: 0 });
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) { e.preventDefault(); go(b.dataset.go); } });

// ---------- Chrome ----------
// Top-tab groups and their sections; a page outside any group (a season) lights no top tab
const SECTIONS = {
  news: [["news", "News"], ["rankings", "Power Rankings"], ["social", "Social"]],
  managers: [["managers", "Managers"], ["ratings", "Laboon"], ["h2h", "Head-to-Head"], ["map", "Map"]],
  players: [["players", "Players"], ["leaders", "Leaders"], ["overrated", "Overrated"], ["transactions", "Transactions"]],
  awards: [["awards", "Players"], ["mgrawards", "Managers"]],
  trophies: [["trophies", "Buckaroo Bowls"], ["laughtale", "Laugh Tale"], ["records", "Record Book"]],
};
const groupOf = (v) => (v === "game" || v === "ltclass" ? "trophies" : v === "award" || v === "ow" ? "awards" : v === "mgr" || v === "rivalry" ? "managers" : v === "player" ? "players" : v === "article" || v === "user" || v === "tag" || v === "thread" || v === "accounts" ? "news" : Object.keys(SECTIONS).find((g) => SECTIONS[g].some(([k]) => k === v)) || v);
// The section tabs for the page's group, shown above its content
const sectionTabs = (v) => { const g = groupOf(v), list = SECTIONS[g]; if (!list || !list.some(([k]) => k === v)) return "";
  return `<div class="tabs sectiontabs" role="tablist">${list.map(([k, l]) => `<button data-go="${k}" aria-current="${v === k}">${l}</button>`).join("")}</div>`; };
function chrome() {
  // Six top tabs; each group's sections get a tab row of their own (see SECTIONS)
  const nav = [["home", "Home"], ["news", "News"], ["odds", "Odds"], ["managers", "Managers"], ["players", "Players"], ["awards", "Awards"], ["trophies", "History"]];
  const curNav = groupOf(state.view);
  $("#topnav").innerHTML = nav.map(([k, l]) => `<button data-go="${k}" aria-current="${curNav === k}">${l}</button>`).join("");
  $("#rail").innerHTML = `<span class="lbl">Seasons</span>` + [...years].reverse().map((y) => {
    const s = S[y]; const cur = state.view === "season" && state.year === y;
    const tag = !s ? "locked" : s.on ? "live" : "";
    return `<button class="yr${!s ? " locked" : ""}" data-go="${y}${cur || !s ? "" : "-" + state.tab}" aria-current="${cur}">${y}${tag ? `<em>${tag === "live" ? "● LIVE" : "🔒"}</em>` : ""}</button>`;
  }).join("");
  const built = new Date(D.built);
  $("#foot").innerHTML = `Data from ESPN Fantasy, last pulled ${built.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}. Regular-season stats exclude playoff games unless noted.`;
}

