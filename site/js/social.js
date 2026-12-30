// ---------- News & Social (written by Claude after each week, trade and season; see news.js) ----------
const ALL_NEWS = (D.news && D.news.articles) || [];
// Career profiles live on manager pages, not in the news feed (newest per manager)
const NEWS = ALL_NEWS.filter((a) => !["profile", "history", "rankings", "live", "bowl", "class"].includes(a.type));
// Posts made during games (live.js) live in the feed only
const LIVE = ALL_NEWS.filter((a) => a.type === "live");
// The league history (newest), shown in the trophy room
const HISTORY = ALL_NEWS.find((a) => a.type === "history");
const PROFILE = {};
for (const a of ALL_NEWS) if (a.type === "profile" && a.mgr && !PROFILE[a.mgr]) PROFILE[a.mgr] = a;
const NEWS_TYPE = { regseason: "Regular Season Review", playoffs: "Playoff Preview", ladder: "Bum Bowl Preview", bumweek: "Bum Bowl Preview", team: "Season in Review", card: "Report Card", veto: "Buster Call", grades: "Report Card", recap: "Weekly Recap", trade: "Trade", review: "Season in Review", draft: "Draft", preview: "Week Preview", final: "Final Word", halftime: "Halftime Report", tape: "Tale of the Tape", media: "Bowl Media Day", second: "Week Preview" };
const newsWhen = (a) => (a.type === "regseason" ? `${a.year} · After Week ${(S[a.year] || {}).regWeeks || a.wk}` : a.type === "playoffs" || a.type === "ladder" ? `${a.year} · Postseason` : a.type === "team" ? `${a.year} · ${esc(((S[a.year] || {}).byId || {})[a.tid] ? S[a.year].byId[a.tid].name : "Team")}` : a.type === "card" ? `${a.year} · ${a.year >= 2026 ? "Report Cards" : "Postseason Report Card"}` : a.type === "grades" ? `${a.year} · ${a.stage === "final" ? "Final Grades" : "Regular Season Grades"}` : a.type === "review" ? `${a.year} Season` : a.type === "draft" ? `${a.year} Draft · The Reverie` : a.type === "preview" ? `${a.year} · Week ${a.wk} Preview` : a.type === "final" ? `${a.year} · Week ${a.sp || a.wk} Final Word` : a.type === "halftime" ? `${a.year} · After Week ${(a.sp || a.wk + 1) - 1}` : a.type === "tape" || a.type === "media" ? `${a.year} · ${bowlName(a.year)}` : a.type === "bumweek" ? `${a.year} · Week ${a.wk}` : a.type === "second" ? `${a.year} · Week ${a.sp || a.wk} Preview` : a.type === "trade" ? `${a.year} · Before Week ${a.wk}` : a.type === "veto" ? `${a.year} · Week ${a.wk} · Breaking` : a.wk == null ? `${a.year}` : `${a.year} · Week ${a.wk}`);
const newsCard = (a, big, paper) => `<button class="box newscard${big ? " big" : ""}${paper ? " paper" : ""}" data-go="news-${a.id}">${paper ? `<span class="masthead" aria-hidden="true"><span>World Economy News</span><small>Morgans, publisher · ${esc(stamp(a.created || D.built).split(",").slice(0, 2).join(","))}</small></span>` : ""}<span class="pill${a.type === "trade" ? " gold" : a.type === "veto" ? " l" : ""}">${NEWS_TYPE[a.type]}</span><b>${esc(a.title)}</b><span class="dek">${esc(a.dek)}</span><small class="muted">${bylineOf(a) ? `${esc(bylineOf(a).name)} · ` : ""}${newsWhen(a)}</small></button>`;
const hasLogo = (t) => t && t.logo && !/\/images\/default|\/default[^/]*$/.test(t.logo);
const teamAva = (t, cls = "") => (hasLogo(t) ? `<span class="tava ${cls}"><img src="${esc(t.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('nologo')">${badge(t)}</span>` : badge(t));
const avatarHue = (handle) => [...handle].reduce((x, c) => (x * 31 + c.charCodeAt(0)) % 360, 7);
// Verified accounts (league, team, reporter) get a tick and a label; team accounts use the team's badge
const OFFICIAL = { network: "Network", league: "League", team: "Official", reporter: "GLSN", legend: "Straw Hat Pirates" };
// A team's names this season: its current one, any manager eras, and names it had before a rename (aka, from build.js)
const teamNames = (t) => [t.name, ...(t.eras || []).map((e) => e.name), ...(t.aka || [])];
const postTeam = (p, a) => p.kind === "team" && a && S[a.year] ? S[a.year].teams.find((t) => teamNames(t).some((n) => n === p.team || (p.team || "").startsWith(n + " ("))) : null;
// Story and post times, in the viewer's own time zone; posts timed in the future haven't been posted yet
const stamp = (iso) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const posted = (p) => !p.at || new Date(p.at).getTime() <= Date.now();
// Likes, reposts and replies: from the post's heat (the writer's 1-10 for how likely it is to blow up; older
// posts get a stable stand-in) and who posted it, growing over the hours after it went up
const seed = (str) => { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x / 4294967296; };
const REACH = { league: 400, team: 220, reporter: 300, pundit: 90, fan: 18 };
// Heat, not follower count, decides what blows up: a big account only adds a little, official accounts (league, teams,
// reporters) do steady numbers but never go viral, and it's the trolls and hot takes at 8+ that take off
function buzz(p) {
  const r = seed(p.handle + p.text), r2 = seed(p.text + p.handle);
  const heat = Math.min(p.heat || (r2 < 0.06 ? 8 : 1 + Math.floor(r2 * 5)), OFFICIAL[p.kind] ? 3 : 10);
  let full = (30 + 0.1 * (REACH[p.kind] || 18)) * (heat * heat) / 4 * (0.4 + 1.2 * r);
  if (heat >= 8) full *= 6 + 14 * r2; // the occasional post that takes off
  const age = p.at ? Math.max(0, (Date.now() - new Date(p.at).getTime()) / 3600e3) : 48;
  const likes = Math.round(full * (1 - Math.exp(-age / (heat >= 8 ? 4 : 1.5))));
  return { likes, reposts: Math.round(likes * (0.08 + 0.1 * r2)), replies: Math.round(likes * (heat >= 7 ? 0.25 : 0.06) * (0.5 + r)) };
}
const kfmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e4 ? Math.round(n / 1e3) + "K" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K" : String(n));
// A post: avatar, name with any fan and verified marks, handle, time, what it replies to, the text, a quoted post,
// likes and reposts, a link to its thread and the story it shares
const postHtml = (p, a, src = a) => {
  const tm = postTeam(p, src), u = `data-go="u-${hkey(p.handle)}"`;
  const fanMarks = (t, e) => (t || e ? ` <span class="fanmoji"${t ? ` title="Fan of ${esc(t.name)}"` : ""}>${t && p.kind === "fan" ? teamEmoji(t) : ""}${esc(e)}</span>` : "");
  const name = `<button class="plink" ${u}><b>${esc(p.author)}</b>${p.kind === "fan" || p.kind === "pundit" ? fanMarks(fanTeam(p.handle), acctEmoji(p.handle)) : ""}`
    + `${OFFICIAL[p.kind] ? ` <span class="tick" title="Verified">✓</span>` : ""} <span class="muted">${esc(p.handle.startsWith("@") ? p.handle : "@" + p.handle)}</span></button>`;
  const head = `<div class="phead">${name}${OFFICIAL[p.kind] ? ` <span class="pill gold">${OFFICIAL[p.kind]}</span>` : ""}${p.at ? ` <span class="muted">· ${stamp(p.at)}</span>` : ""}</div>`;
  const replyTo = p.re ? `<div class="replyto">Replying to <button class="mlink" data-go="u-${hkey(p.re.handle)}">${esc(atHandle(p.re.handle))}</button></div>` : "";
  const body = `<p>${tagged(p.text)}</p>${p.qt ? qtCard(p.qt) : ""}`;
  const b = buzz(p);
  const counts = `<div class="buzz"><span>💬 ${kfmt(b.replies)}</span><span>🔁 ${kfmt(b.reposts)}</span><span>♥ ${kfmt(b.likes)}</span></div>`;
  const T = threads(), thread = T.parent.has(p) || T.kids.has(p) ? `<button class="mlink postsrc" data-go="th-${postId(p)}">💬 View thread</button>` : "";
  return `<div class="post"><button class="pava" ${u} aria-label="${esc(p.author)}'s profile">${tm ? teamAva(tm) : letterAva(p.author, p.handle)}</button>`
    + `<div class="pbody">${head}${replyTo}${body}${counts}${thread}${a && sharesStory(p, a) ? linkCard(a) : ""}</div></div>`;
};
// A post links its story only when the poster is sharing it, the way a tweet carries a link preview: GLSN's own account,
// or a GLSN writer posting his piece (his byline, or a "📰 New from" / "read" share); everyone else just reacts
const sharesStory = (p, a) => a.type !== "live" && NEWS.some((x) => x.id === a.id) && (p.kind === "network" || (p.kind === "reporter" && (((bylineOf(a) || {}).name === p.author) || /📰|new from|\bread\b|story|column|piece/i.test(p.text))));
const linkCard = (a) => `<button class="linkcard" data-go="news-${a.id}"><small>GLSN · ${esc(NEWS_TYPE[a.type] || "Story")}</small><b>${esc(a.title)}</b>${a.dek ? `<span>${esc(a.dek)}</span>` : ""}</button>`;
// Replies and quote tweets (news.js keeps a snapshot of the post answered): the quoted post as a card
const atHandle = (h) => (h.startsWith("@") ? h : "@" + h);
const qtCard = (q) => `<button class="qt" data-go="u-${hkey(q.handle)}"><span class="qth"><b>${esc(q.author)}</b> <span class="muted">${esc(atHandle(q.handle))}</span></span><span class="qtx">${esc(q.text)}</span></button>`;
// Hashtags link to their own page; #ad is only the ad label
const TAG = /(^|\s)#([A-Za-z]\w+)/g;
const tagged = (t) => esc(t).replace(TAG, (all, sp, h) => (h.toLowerCase() === "ad" ? all : `${sp}<button class="mlink htag" data-go="tag-${h.toLowerCase()}">#${h}</button>`));
const tagsIn = (t) => [...new Set([...t.matchAll(TAG)].map((m) => m[2].toLowerCase()))].filter((h) => h !== "ad");
// What's trending: hashtags from the last four days, by how much noise their posts made
function trends() {
  const T = {};
  for (const { p } of allPosts()) { if (!p.at || Date.now() - new Date(p.at).getTime() > 4 * 864e5) continue;
    for (const h of tagsIn(p.text)) { const t = T[h] = T[h] || { h, name: p.text.match(new RegExp("#(" + h + ")\\b", "i"))[1], n: 0, likes: 0 }; t.n++; t.likes += buzz(p).likes; } }
  return Object.values(T).sort((a, b) => b.likes - a.likes).slice(0, 5);
}
const trendBox = () => { const T = trends(); return T.length ? `<div class="box rec trendbox"><h3>Trending in the BFL</h3>${T.map((t, i) => `<button class="trend" data-go="tag-${t.h}"><span class="muted">${i + 1}</span><b>#${esc(t.name)}</b><small class="muted">${t.n} post${t.n === 1 ? "" : "s"} · ♥ ${kfmt(t.likes)}</small></button>`).join("")}</div>` : ""; };
function tagView() {
  const list = allPosts().filter(({ p }) => tagsIn(p.text).includes(state.tag)), name = list.length ? list[0].p.text.match(new RegExp("#(" + state.tag + ")\\b", "i"))[1] : state.tag;
  return `<div class="vhead"><div><div class="eyebrow"><button class="mlink" data-go="social">← Social</button></div><h2 style="overflow-wrap:anywhere">#${esc(name)}</h2><p>${list.length} post${list.length === 1 ? "" : "s"}</p></div></div>
    <div class="box rec socialfeed" style="max-width:640px"><div class="feed">${list.map((x) => postHtml(x.p, x.a)).join("") || `<p class="muted">Nobody's using that one.</p>`}</div></div>`;
}
let PIDX = null;
const postIdx = () => PIDX || (PIDX = new Map(allPosts().map((x) => [hkey(x.p.handle) + "|" + x.p.text, x.p])));
const allPosts = () => [...NEWS, ...LIVE].flatMap((a) => (a.social || []).filter(posted).map((p) => ({ p, a }))).sort((x, y) => (y.p.at || "").localeCompare(x.p.at || ""));
const newsEmpty = `<div class="box lockcard"><h3>No Stories Yet</h3><p>League news is written automatically after every finished week, every trade and every season. Stories start appearing with the first update after the news writer is switched on.</p></div>`;
const aiNote = `<p class="note">Written by Claude, an AI, from the league's data. It can get things wrong; the scores and stats elsewhere on the site are the source of truth.</p>`;
// News and Social share one header with a News | Social switch
// ---------- Social profiles: tap a name or @ in the feed. Everything comes from the posts already written ----------
const hkey = (h) => String(h).replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
// Followers start from the kind of account (a seeded size, so each one differs) and grow with every like it's earned
const BASE_FOLLOW = { legend: 160000, network: 240000, league: 48000, team: 16000, reporter: 26000, pundit: 2500, fan: 120 };
// Likes turn into followers with diminishing returns (one viral post isn't a following), weighted by kind
const LIKE_FOLLOW = { legend: 120, network: 140, league: 90, team: 70, reporter: 60, pundit: 30, fan: 16 };
let ACCTS = null;
const ACCT_ALIAS = {};
function accounts() {
  if (ACCTS) return ACCTS;
  const A = {};
  for (const st of GLSN_STAFF) A[hkey(st.handle)] = { k: hkey(st.handle), author: st.name, handle: st.handle, posts: [], likes: 0, week: 0, kinds: { [st.kind]: 0.5 } };
  for (const sh of STRAWHATS) A[hkey(sh.handle)] = { k: hkey(sh.handle), author: sh.name, handle: sh.handle, posts: [], likes: 0, week: 0, kinds: { legend: 0.5 } };
  const teamKey = {};
  for (const x of [...allPosts()].reverse()) { let k = hkey(x.p.handle); if (!k) continue;
    const tm0 = x.p.kind === "team" ? postTeam(x.p, x.a) : null;
    if (tm0) { const tk = `${tm0.id}`; if (!teamKey[tk]) teamKey[tk] = k; else if (teamKey[tk] !== k) { ACCT_ALIAS[k] = teamKey[tk]; k = teamKey[tk]; } }
    const u = (A[k] = A[k] || { k, posts: [], likes: 0, week: 0, kinds: {} }); u.author = tm0 ? nameAt(tm0, x.a.wk || tm0.wk || 1) : STAFF_KEY[k] ? STAFF_KEY[k].name : STRAW_KEY[k] ? STRAW_KEY[k].name : x.p.author; if (hkey(x.p.handle) === k) u.handle = x.p.handle.startsWith("@") ? x.p.handle : "@" + x.p.handle;
    u.kinds[x.p.kind] = (u.kinds[x.p.kind] || 0) + 1; u.posts.push(x); const l = buzz(x.p).likes; u.likes += l;
    if (x.p.at && Date.now() - new Date(x.p.at).getTime() < 7 * 86400e3) u.week += l;
    const tm = postTeam(x.p, x.a); if (tm) u.team = { t: tm, y: x.a.year }; }
  for (const u of Object.values(A)) { u.kind = STAFF_KEY[u.k] ? STAFF_KEY[u.k].kind : STRAW_KEY[u.k] ? "legend" : Object.entries(u.kinds).sort((a, b) => b[1] - a[1])[0][0]; u.posts.reverse();
    const r = seed(u.k + "followers"), lf = LIKE_FOLLOW[u.kind] || 16; u.followers = Math.round((BASE_FOLLOW[u.kind] || 120) * (0.6 + 0.8 * r) + lf * Math.sqrt(u.likes));
    u.gained = Math.round(lf * (Math.sqrt(u.likes) - Math.sqrt(Math.max(0, u.likes - u.week))));
    u.following = Math.round((OFFICIAL[u.kind] ? 40 : 150) + (OFFICIAL[u.kind] ? 260 : 900) * seed(u.k + "following")); }
  return (ACCTS = A);
}
// A fan's team: the one his posts name most, when one clearly does (team names and their managers' first names)
function fanOf(u) {
  const y = Math.max(...u.posts.map((x) => x.a.year)), s = S[y]; if (!s) return null;
  const n = {}; for (const x of u.posts) { const tx = x.p.text.toLowerCase();
    for (const t of s.teams) { const k = mgrAt(t, s.curWeek || s.regWeeks), first = D.managers[k] ? D.managers[k].first.toLowerCase() : "";
      if (teamNames(t).some((nm) => tx.includes(nm.toLowerCase())) || (first.length > 2 && new RegExp(`\\b${first}\\b`).test(tx))) n[t.id] = (n[t.id] || 0) + 1; } }
  const top = Object.entries(n).sort((a, b) => b[1] - a[1]), tot = sum(top, (e) => e[1]);
  return top.length && top[0][1] >= 2 && top[0][1] >= 0.6 * tot ? s.byId[top[0][0]] : null;
}
// The cast (GLSN, the panel, guest stars, namesakes, Straw Hats) comes from site/cast.js, shared with news.js
const GUEST_BIO = Object.fromEntries(CAST.GUESTS.map((g) => [g.name, g.bio]));
// The awards' namesakes: the Straw Hats among them use their guest-star accounts, the rest have bios of their own
const NAMESAKE_BIO = Object.fromEntries(Object.values(CAST.NAMESAKES).filter((n) => !CAST.GUESTS.includes(n)).map((n) => [n.name, n.bio]));
const NAMESAKE_OF = Object.fromEntries(Object.entries(CAST.NAMESAKES).map(([k, n]) => [n.name, k]));
const LEGENDS = new Set(CAST.GUESTS.filter((g) => g.tier === "legend").map((g) => g.name));
// GLSN's accounts: the network, its writers, then the preview panel (pundits who pick every game, not writers)
const GLSN_STAFF = [{ name: CAST.GLSN.name, handle: CAST.GLSN.handle, kind: "network", e: CAST.GLSN.e, bio: CAST.GLSN.bio },
  ...CAST.STAFF.map((p) => ({ name: p.name, handle: p.handle, kind: "reporter", e: p.e, role: p.role, beat: p.beat[0].toUpperCase() + p.beat.slice(1), bio: p.bio })),
  ...CAST.PANEL.map((p) => ({ name: p.name, handle: p.handle, kind: "reporter", e: p.e, role: `Panel · ${p.role}`, beat: "Preview panel picks", bio: p.bio }))];
const STAFF_BY = Object.fromEntries(GLSN_STAFF.map((p) => [p.name, p])), STAFF_KEY = Object.fromEntries(GLSN_STAFF.map((p) => [hkey(p.handle), p]));
// The Straw Hat crew: legends of the seas, each with a verified account. They show up now and then with an ad read or
// some analysis (live.js), like real legends
const STRAWHATS = CAST.STRAWHATS.map((p) => ({ name: p.name, handle: p.handle, e: p.e, role: p.role, bio: p.bio }));
const STRAW_KEY = Object.fromEntries(STRAWHATS.map((p) => [hkey(p.handle), p]));
const BYLINE = CAST.BYLINE;
const bylineOf = (a) => STAFF_BY[a.by || BYLINE[a.type]];
const byHtml = (a) => { const w = bylineOf(a); return w ? `By <button class="mlink" data-go="u-${hkey(w.handle)}">${esc(w.name)}</button> · GLSN` : ""; };
// The panel's seats before GLSN took over (2026, week 12): a seat's record and berries carry over to whoever holds it now
const SEAT = Object.fromEntries(CAST.FORMER.map((f) => [f.name, f.seat]));
// Staff get their emoji; everyone else a letter on a color
function letterAva(author, handle) { const st = STAFF_KEY[hkey(handle)], sh = STRAW_KEY[hkey(handle)];
  if (sh) return `<span class="avatar staff straw" aria-hidden="true">${sh.e}</span>`;
  // The league's own account wears the league flag's emblem
  if (hkey(handle) === "buckaroofl") return `<span class="avatar lgava" aria-hidden="true"><svg viewBox="-64 -64 128 128" xmlns="http://www.w3.org/2000/svg">${lgEmblem(0, 0, 1)}</svg></span>`;
  return st ? `<span class="avatar staff" aria-hidden="true">${st.e}</span>` : `<span class="avatar" style="--h:${avatarHue(handle)}" aria-hidden="true">${esc((String(author).match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase())}</span>`; }
const PANEL_BIO = Object.fromEntries([...CAST.PANEL, ...CAST.FORMER].map((p) => [p.name, p.bio]));
// A team account's bio from the numbers: its manager, his titles, this season's record, how long he's been in the league
function teamBio(t, y) {
  const s = S[y], k = mgrAt(t, s.curWeek || s.regWeeks), m = D.managers[k], r = asOf(s, null).rows.find((x) => x.t.id === t.id);
  const titles = D.seasons.filter((z) => z.done && z.teams.some((u) => u.final === 1 && mgrAt(u, 99) === k)).map((z) => z.year);
  const since = (D.seasons.find((z) => z.teams.some((u) => mgrAt(u, 1) === k || mgrAt(u, 99) === k)) || s).year;
  return `Official account of ${esc(t.name)} ⚓ ${m ? `${esc(m.first)}'s crew` : ""}${titles.length ? ` · ${"🏆".repeat(titles.length)} ${titles.join(", ")}` : ""}${r ? ` · ${recStr(r)} in ${y}` : ""} · BFL since ${since}`;
}
function userView() {
  const u = accounts()[state.user] || accounts()[ACCT_ALIAS[state.user]];
  if (!u) return `<div class="vhead"><div><div class="eyebrow">Social</div><h2>Account not found</h2></div></div><p><button class="mlink" data-go="social">← Back to Social</button></p>`;
  const tm = u.team && u.team.t, fan = u.kind === "fan" || u.kind === "pundit" ? fanOf(u) : null, panel = PANEL_BIO[u.author] || GUEST_BIO[u.author] || NAMESAKE_BIO[u.author], st = STAFF_KEY[u.k];
  const sh = STRAW_KEY[u.k], bio = (st && st.bio) || (sh && esc(sh.bio)) || panel || ((u.kind === "fan" || u.kind === "pundit") && acctBio(u.k) ? esc(acctBio(u.k)) : null) || (u.kind === "league" ? "The official account of the Buckaroo Football League. Est. 2023." : tm ? teamBio(tm, u.team.y) : u.kind === "reporter" ? "Covering the Buckaroo Football League." : u.kind === "pundit" ? "Fantasy football opinions, free of charge and worth it." : fan ? `${esc(fan.name)} fan. Opinions are my own and correct.` : "Fantasy football fan. Here for the takes.");
  const ava = tm ? teamAva(tm, "big") : `${letterAva(u.author, u.handle)}`;
  // Extras by kind: a team's season, a panelist's picks and berries
  const extra = [];
  if (tm) { const s = S[u.team.y], k = mgrAt(tm, s.curWeek || s.regWeeks), tr = (treasuries()[k] || { by: {} }).by[s.year];
    extra.push(`<button class="mlink" data-go="mgr-${k}">${mbadge(k, 1)} ${mgrName(k)}</button>`, `${s.year}: <b>${tm.w}–${tm.l}${tm.t ? `–${tm.t}` : ""}</b>`); if (tr) extra.push(`💰 ${berry(tr, 1)} this season`); }
  if (NAMESAKE_OF[u.author]) extra.push(`Namesake of the ${awLink(NAMESAKE_OF[u.author])} award`);
  if (GUEST_BIO[u.author]) { const g = guestRecord(u.author); if (g.weeks) extra.push(`Guest picks <b>${g.w}-${g.l}</b>`, `${g.weeks} appearance${g.weeks === 1 ? "" : "s"}`); }
  else if (panel && !NAMESAKE_BIO[u.author]) { const y = Math.max(...NEWS.filter((a) => a.type === "preview").map((a) => a.year), 0), r = panelRecord(y, 99)[u.author];
    if (r) extra.push(`${y} picks <b>${r.w}-${r.l}</b>`, `locks <b>${r.lw}-${r.ll}</b>`, `<b>${berry(r.b, 1)}</b> bankroll`); }
  if (fan) extra.push(`Fan of ${badge(fan, 1)} <b>${esc(fan.name)}</b>`);
  // Fellow fans, the way Twitter shows "Followed by" people you know
  if (fan) { const mates = fanBase(fan.id).filter((x) => x.k !== u.k); if (mates.length) extra.push(`<i class="fby">Followed by ${mates.slice(0, 2).map((x) => `<button class="mlink" data-go="u-${x.k}">${esc(x.author)}</button>`).join(", ")}${mates.length > 2 ? ` and ${mates.length - 2} more ${esc(fan.name)} fan${mates.length - 2 === 1 ? "" : "s"}` : ""}</i>`); }
  if (st && st.role) extra.unshift(`GLSN ${esc(st.role)}`, `Covers: ${esc(st.beat)}`);
  if (sh) extra.unshift(`👒 Straw Hat Pirates · ${esc(sh.role)}`);
  // A staffer's stories, newest first (bylines by story type)
  const mine = st && st.role ? ALL_NEWS.filter((a) => bylineOf(a) === st && a.type !== "live") : [];
  const stories = mine.length ? `<section><h3>Stories <span class="muted">· ${mine.length}</span></h3><div class="newslist">${mine.slice(0, 8).map((a) => newsCard(a)).join("")}</div></section>` : "";
  const top = [...u.posts].sort((x, y) => buzz(y.p).likes - buzz(x.p).likes)[0];
  return `<div class="profile box"><div class="prtop">${ava}<div><h2>${esc(u.author)}${OFFICIAL[u.kind] ? ` <span class="tick" title="Verified">✓</span>` : ""}</h2><div class="muted">${esc(u.handle)}${OFFICIAL[u.kind] ? ` · <span class="pill gold">${OFFICIAL[u.kind]}</span>` : ""}</div></div></div>
    <p class="prbio">${bio}</p>${extra.length ? `<div class="prextra">${extra.map((x) => `<span>${x}</span>`).join("")}</div>` : ""}
    <div class="prnums"><span><b>${kfmt(u.followers)}</b> Followers</span><span><b>${kfmt(u.following)}</b> Following</span><span><b>${u.posts.length}</b> Post${u.posts.length === 1 ? "" : "s"}</span>${u.gained >= 50 ? `<span class="w">+${kfmt(u.gained)} this week</span>` : ""}</div></div>
    <p style="margin:12px 0"><button class="mlink" data-go="social">← Social</button></p>
    ${stories}${u.posts.length ? "" : `<p class="muted">No posts yet.</p>`}<div class="box rec socialfeed"${u.posts.length ? "" : " hidden"}><div class="feed">${top && u.posts.length > 1 ? `<div class="pinned muted">📌 Most liked</div>${postHtml(top.p, top.a)}` : ""}${u.posts.filter((x) => x !== top || u.posts.length === 1).map((x) => postHtml(x.p, x.a)).join("")}</div></div>${aiNote}`;
}
// Who to Follow: the biggest accounts, official ones and the fans who've earned it
function whoToFollow() {
  const list = Object.values(accounts()).sort((a, b) => b.followers - a.followers), fans = list.filter((u) => !OFFICIAL[u.kind]).slice(0, 3), off = list.filter((u) => OFFICIAL[u.kind]).slice(0, 2);
  const row = (u) => `<button class="wtf" data-go="u-${u.k}">${u.team ? teamAva(u.team.t, "sm") : `${letterAva(u.author, u.handle)}`}<span><b>${esc(u.author)}</b>${OFFICIAL[u.kind] ? ` <span class="tick">✓</span>` : ""}<small class="muted">${esc(u.handle)}</small></span><span class="muted">${kfmt(u.followers)}</span></button>`;
  return off.length + fans.length ? `<div class="box wtfbox"><div class="k">Who to Follow</div>${[...off, ...fans].map(row).join("")}</div>` : "";
}
const newsHead = (which) => `<div class="vhead"><div><div class="eyebrow">Around the League</div><h2>${which === "social" ? "Social" : "News"}</h2><p>${which === "news" ? "From GLSN, the Grand Line Sports Network: AI-written stories after every week, trade and season." : "What the (made-up) fans, pundits and insiders are saying."}</p></div></div>`;
// News filter chips: each story type falls under one (Power Rankings has its own tab)
const NEWS_KINDS = [["", "All"], ["recap", "Recaps"], ["preview", "Previews"], ["trade", "Trades"], ["grades", "Report Cards"], ["season", "Season"]];
const newsKind = (a) => ({ final: "preview", second: "preview", halftime: "recap", tape: "preview", media: "preview", bumweek: "preview", veto: "trade", card: "grades", team: "grades", regseason: "season", playoffs: "preview", ladder: "preview", review: "season", draft: "season" })[a.type] || a.type;
function newsView() {
  const head = newsHead("news");
  if (!NEWS.length) return head + newsEmpty;
  const kinds = NEWS_KINDS.filter(([k]) => !k || NEWS.some((a) => newsKind(a) === k)), nk = kinds.some(([k]) => k === state.nk) ? state.nk : "";
  const list = nk ? NEWS.filter((a) => newsKind(a) === nk) : NEWS;
  const bar = `<div class="weekbar">${kinds.map(([k, l]) => `<button data-nk="${k}" aria-current="${k === nk}">${l}</button>`).join("")}</div>`;
  const [lead, ...rest] = list;
  return head + bar + `<div class="newsgrid"><div class="newsmain">${newsCard(lead, true)}<div class="newslist">${rest.map((a) => newsCard(a)).join("")}</div></div>
    <aside><div class="box rec"><div class="k">From the Feed</div><div class="feed">${allPosts().slice(0, 6).map((x) => postHtml(x.p, x.a)).join("")}</div><button class="morebtn" data-go="social">Open Social →</button></div></aside></div>${aiNote}`;
}
// Previews: the panel's picks for each game, and how each panelist's picks have done this season
const CONF = { lean: "Lean", confident: "Confident", lock: "🔒 Lock" };
function panelRecord(year, upToWk) {
  const r = {};
  for (const pv of NEWS.filter((x) => x.type === "preview" && x.year === year && x.wk <= upToWk)) for (const g of pv.picks || []) {
    const m = (S[year] || { matchups: [] }).matchups.find((x) => x.wk === pv.wk && x.h === g.h && x.a === g.a);
    if (!m || m.win === null || m.live) continue;
    for (const p of g.panel) { const nm = SEAT[p.panelist] || p.panelist; if (!PANEL_BIO[nm]) continue; const x = (r[nm] = r[nm] || { w: 0, l: 0, lw: 0, ll: 0, b: BANKROLL }); const ok = p.id === m.win; x[ok ? "w" : "l"]++; if (p.confidence === "lock") x[ok ? "lw" : "ll"]++;
      const pr = Math.min(0.95, Math.max(0.05, teamWin(S[year], m, p.id) ?? 0.5)); x.b += betResult(pr, ok, STAKE[p.confidence] || STAKE.lean); }
  }
  return r;
}
// Guest stars' records: every graded pick in every season, kept apart from Panel Standings
function guestRecord(name) { let w = 0, l = 0, n = 0;
  for (const pv of NEWS.filter((x) => x.type === "preview")) for (const g of pv.picks || []) for (const p of g.panel) { if (p.panelist !== name) continue;
    const m = (S[pv.year] || { matchups: [] }).matchups.find((x) => x.wk === pv.wk && x.h === g.h && x.a === g.a); n++;
    if (m && m.win !== null && !m.live) p.id === m.win ? w++ : l++; }
  return { w, l, weeks: new Set(NEWS.filter((x) => x.type === "preview" && (x.picks || []).some((g) => g.panel.some((p) => p.panelist === name))).map((x) => `${x.year}-${x.wk}`)).size }; }
// The panel's calls in the playoff preview (champion and runner-up) and the Bum Bowl preview (who finishes last)
function panelHtml(a) {
  if (!a.panel || !["playoffs", "ladder", "bumweek"].includes(a.type)) return "";
  const s = S[a.year], tm = (id, nm) => { const t = s && s.byId[id]; return t ? `${badge(t, 1)} ${esc(t.name)}` : esc(nm || ""); }, lad = a.type !== "playoffs";
  return `<section><h3>${lad ? "Who Finishes Last" : "The Panel's Picks"}</h3><div class="box scroll"><table class="compact"><thead><tr><th>Panelist</th><th>${lad ? "Last place" : "Champion"}</th>${lad ? "" : "<th class=\"ibm-hide\">Runner-up</th>"}</tr></thead><tbody>
    ${a.panel.map((p) => `<tr><td><b>${esc(p.panelist)}</b></td><td>${tm(p.id, lad ? p.last_place : p.champion)}</td>${lad ? "" : `<td class="ibm-hide">${tm(p.ru, p.runner_up)}</td>`}</tr><tr><td colspan="${lad ? 2 : 3}" class="muted" style="padding-top:0">${esc(p.take)}</td></tr>`).join("")}</tbody></table></div></section>`;
}
// The second week of a two-week matchup: each panelist stands by the pick made before the first week or wavers (only the
// original pick counts in Panel Standings)
function checkinHtml(a) {
  if (!a.checkins || !a.checkins.length) return "";
  const s = S[a.year];
  return `<section><h3>The Panel Checks In</h3><div class="pgrid">${a.checkins.map((g) => { const m = s && s.matchups.find((x) => x.wk === a.wk && x.h === g.h && x.a === g.a), fin = m && m.win && !m.live;
    return `<div class="box pgame"><div class="k">${esc(g.game)}${fin ? ` <span class="muted">· Final: ${esc(s.byId[m.win].name)} won</span>` : ""}</div>${g.panel.map((p) => { const t = s && s.byId[p.id];
      return `<div class="ppick">${letterAva(p.panelist, (STAFF_BY[p.panelist] || {}).handle || "")}<div><div class="phead"><b>${esc(p.panelist)}</b> <span class="pill${p.stance === "wavering" ? " live" : " gold"}">${p.stance === "wavering" ? "Wavering" : "Standing by"}</span> ${t ? badge(t, 1) : ""} <b>${esc(p.pick)}</b></div><p>${esc(p.take)}</p></div></div>`; }).join("")}</div>`; }).join("")}</div>
    <p class="note">The picks were made before Week ${s ? s.spans(a.wk)[0] : ""} and are the ones that count in the Panel Standings.</p></section>`;
}
function picksHtml(a) {
  if (a.type === "second") return checkinHtml(a);
  if (a.type !== "preview" || !a.picks || !a.picks.length) return "";
  const s = S[a.year], res = (g) => s && s.matchups.find((x) => x.wk === a.wk && x.h === g.h && x.a === g.a);
  const games = a.picks.map((g) => { const m = res(g), fin = m && m.win !== null && !m.live;
    return `<div class="box pgame"><div class="k">${esc(g.game)}${fin ? ` <span class="muted">· Final: ${esc(s.byId[m.win].name)} won</span>` : ""}</div>${g.panel.map((p) => { const t = s && s.byId[p.id], hit = fin ? (p.id === m.win ? " hit" : " miss") : "";
      const ava = STAFF_BY[p.panelist] ? letterAva(p.panelist, STAFF_BY[p.panelist].handle)
        : `<span class="avatar" style="--h:${avatarHue(p.panelist)}" aria-hidden="true">${esc(p.panelist.replace("Dr. ", "")[0])}</span>`;
      const guest = GUEST_BIO[p.panelist] ? (LEGENDS.has(p.panelist) ? ` <span class="pill gold">Special Guest</span>` : ` <span class="pill">Guest</span>`) : "";
      const graded = hit ? ` <span class="pill${hit === " hit" ? "" : " live"}">${hit === " hit" ? "✓" : "✗"}</span>` : "";
      return `<div class="ppick${hit}">${ava}<div><div class="phead"><b>${esc(p.panelist)}</b>${guest} <span class="pill gold">${CONF[p.confidence] || ""}</span> `
        + `${t ? badge(t, 1) : ""} <b>${esc(p.pick)}</b>${graded}</div><p>${esc(p.take)}</p></div></div>`; }).join("")}</div>`; }).join("");
  const rec = panelRecord(a.year, a.wk), names = [...new Set(a.picks.flatMap((g) => g.panel.map((p) => p.panelist)))];
  const bets = `lean ${berry(STAKE.lean, 1)}, confident ${berry(STAKE.confident, 1)}, lock ${berry(STAKE.lock, 1)}`;
  const standing = (n) => { const x = rec[n] || { w: 0, l: 0, lw: 0, ll: 0, b: BANKROLL }, d = x.b - BANKROLL;
    return `<tr><td><b>${esc(n)}</b></td><td class="n">${x.w}-${x.l}</td><td class="n">${x.lw}-${x.ll}</td><td class="n" style="white-space:nowrap"><b>${berry(x.b, 1)}</b>`
      + `${Math.abs(d) >= 1e6 ? ` <span class="${d > 0 ? "w" : "l"}">${d > 0 ? "+" : ""}${berry(d, 1)}</span>` : ""}</td></tr>`; };
  const byBerries = (p, q) => (rec[q] || { b: BANKROLL }).b - (rec[p] || { b: BANKROLL }).b;
  const table = !Object.keys(rec).length ? "" : `<div class="box scroll"><table><thead><tr><th>Panelist</th><th class="n">Picks</th><th class="n">Locks</th>`
    + `<th class="n" title="Each starts the season with ${berry(BANKROLL, 1)} and bets on every pick (${bets}) at Luffy's pregame odds">Berries</th></tr></thead>`
    + `<tbody>${[...names].sort(byBerries).map(standing).join("")}</tbody></table></div>`
    + `<p class="note">Berries: each panelist starts the season with ${berry(BANKROLL, 1)} and bets every pick (${bets}), paid at Luffy's pregame odds, so backing an underdog pays more.</p>`;
  return `<section><h3>The Panel's Picks</h3><div class="pgrid">${games}</div>${table ? `<h3>Panel Standings, ${a.year}</h3>${table}` : ""}</section>`;
}
// Power Rankings tab: one release per finished week (Tuesday mornings), any week selectable
function rankingsView() {
  const R = ALL_NEWS.filter((a) => a.type === "rankings" && a.power_rankings).sort((a, b) => b.year - a.year || b.wk - a.wk);
  const head = (sub) => `<div class="vhead"><div><div class="eyebrow">${sub}</div><h2>Power Rankings</h2><p>The newsroom's weekly rankings, published every Tuesday morning once the week's games are final.</p></div></div>`;
  if (!R.length) return head("Around the League") + `<div class="box lockcard"><h3>No Rankings Yet</h3><p>The first rankings come out the Tuesday morning after a week's games are final.</p></div>`;
  const year = R[0].year, list = R.filter((a) => a.year === year), sel = list.find((a) => a.wk === state.rankWk) || list[0];
  if (!S[year]) return head("Around the League") + `<div class="box lockcard"><h3>Season Not Loaded</h3><p>The ${year} season's data isn't available right now.</p></div>`;
  const s = S[year], prev = list.find((a) => a.wk === sel.wk - 1), was = {};
  for (const x of (prev && prev.power_rankings) || []) was[x.id] = x.rank;
  const edition = (a) => (a.wk <= s.regWeeks ? "" : a.wk > s.regWeeks + 1 ? "Final" : "Bowl Week"); // the playoffs' two editions
  const recThrough = (id) => { let w = 0, l = 0, t = 0; for (const m of s.matchups) if (m.wk <= sel.wk && m.wk <= s.regWeeks && m.win !== null && !m.live && (m.h === id || m.a === id)) m.win === id ? w++ : m.win === 0 ? t++ : l++; return `${w}-${l}${t ? "-" + t : ""}`; };
  const line = (id) => { const m = s.matchups.find((x) => x.wk === sel.wk && (x.h === id || x.a === id)), nx = [...s.matchups, ...(s.future || [])].find((x) => x.wk === sel.wk + 1 && x.a && (x.h === id || x.a === id));
    const last = m && m.a ? `${m.win === id ? "W" : m.win === 0 ? "T" : "L"} ${f2(m.h === id ? m.hp : m.ap)}–${f2(m.h === id ? m.ap : m.hp)} vs ${esc(s.byId[m.h === id ? m.a : m.h].name)}` : "Bye";
    return `${(m && sel.wk > s.regWeeks && (playoffStage(s, m) || {}).name) || `Week ${sel.wk}`}: ${last}${nx ? ` · Next: vs ${esc(s.byId[nx.h === id ? nx.a : nx.h].name)}` : ""}`; };
  const pills = `<div class="weekbar" style="margin:0 0 18px">${[...list].reverse().map((a) => `<button data-rankwk="${a.wk}" aria-current="${a === sel}">${edition(a) || `Wk ${a.wk}`}</button>`).join("")}</div>`;
  return head(`${year} · ${edition(sel) || `After Week ${sel.wk}`}`) + pills + `<article class="article" style="max-width:none"><h2 class="headline" style="margin-top:0">${esc(sel.title)}</h2><p class="dek big">${esc(sel.dek)}</p><div class="artbody">${sel.body.map((p) => `<p>${esc(p)}</p>`).join("")}</div></article>
    <div class="ranks">${[...sel.power_rankings].sort((a, b) => a.rank - b.rank).map((x) => { const t = s.byId[x.id], d = was[x.id] ? was[x.id] - x.rank : null;
      const mv = d == null ? `<span class="rmove new">New</span>` : d > 0 ? `<span class="rmove up" title="Up ${d} from last week">▲ ${d}</span>` : d < 0 ? `<span class="rmove down" title="Down ${-d} from last week">▼ ${-d}</span>` : `<span class="rmove same" title="Same as last week">–</span>`;
      return `<div class="box rankrow"><span class="rkcol"><span class="rk num">${x.rank}</span>${prev ? mv : ""}</span><div><div class="rhead">${t ? badge(t) : ""}<span><b>${esc(t ? nameAt(t, sel.wk) : x.team)}</b><small class="muted">${t ? mgrName(mgrAt(t, sel.wk)) + " · " : ""}${t ? recThrough(t.id) : ""}</small></span></div>
        <small class="muted">${t ? line(t.id) : ""}${was[x.id] ? ` · Last week: ${was[x.id]}` : ""}</small><p>${esc(x.blurb)}</p></div></div>`; }).join("")}</div>${aiNote}`;
}
// Recaps carry quick takes on earlier trades; a trade's page collects every take on it since
// The Bowl's Tale of the Tape: the finalists side by side, the label between them; Media Day's exchange, word for word
function tapeHtml(a) {
  const s = S[a.year]; if (!a.tape || !s) return "";
  const t = [a.tape.h, a.tape.a].map((id) => s.byId[id]);
  return wt(`<tr><th>${tmCell(t[0], a.wk)}</th><th></th><th>${tmCell(t[1], a.wk)}</th></tr>`, a.tape.rows.map(([k, x, y]) => `<tr><td>${esc(x)}</td><th scope="row">${esc(k)}</th><td>${esc(y)}</td></tr>`).join(""), { cls: "tape", note: "Lineups and projections as they stood when this was written." });
}
const quotesHtml = (a) => (a.quotes && a.quotes.length ? `<section><h3>The Transcript</h3><div class="box rec">${a.quotes.map((q) => `<p class="mq"><small class="muted">Asked ${esc(q.asked)}</small><br><b>${esc(q.manager)}:</b> “${esc(q.said)}”</p>`).join("")}</div></section>` : "");
// The week's awards, in recaps
const awardsHtml = (a) => a.type === "recap" && a.awards && a.awards.length ? `<section><h3>Week ${a.wk} Awards</h3><div class="awards">${a.awards.map((x) => `<div class="box award"><div class="k">🏆 ${esc(x.award)}</div><b>${esc(x.winner)}</b><p>${esc(x.blurb)}</p></div>`).join("")}</div></section>` : "";
function tradeWatchHtml(a) {
  if (a.type === "recap" && a.trade_watch && a.trade_watch.length) return `<section><h3>Trade Watch</h3><div class="box rec"><div class="feed">${a.trade_watch.map((t) => { const tr = NEWS.find((x) => x.id === t.id); return `<div class="post take"><div class="pbody"><p>${esc(t.take)}</p>${tr ? `<button class="mlink postsrc" data-go="news-${tr.id}">${newsWhen(tr)} · ${esc(tr.title)}</button>` : ""}</div></div>`; }).join("")}</div></div></section>`;
  if (a.type !== "trade") return "";
  const later = NEWS.filter((x) => x.type === "recap" && x.year === a.year && (x.trade_watch || []).some((t) => t.id === a.id)).sort((x, y) => x.wk - y.wk);
  return later.length ? `<section><h3>Since Then</h3><div class="box rec"><div class="feed">${later.map((x) => `<div class="post take"><div class="pbody"><p>${esc(x.trade_watch.find((t) => t.id === a.id).take)}</p><button class="mlink postsrc" data-go="news-${x.id}">After Week ${x.wk} · ${esc(x.title)}</button></div></div>`).join("")}</div></div></section>` : "";
}
// Report cards: every team's letter grade, with the regular-season grade beside the final one
const GRADE_HUE = (g) => ({ A: 140, B: 95, C: 45, D: 25, F: 0 })[g[0]] ?? 210;
// The postseason report card: a summary table, then every team's card (grade, strengths and weaknesses, the
// management review with sub-grades, and what to fix next season)
// A season's regular-season grades: the regular season review's (2026 on) or the older grades story's
const regGrades = (y) => (ALL_NEWS.find((x) => x.year === y && (x.type === "regseason" || (x.type === "grades" && x.stage === "reg"))) || {}).grades || [];
function cardHtml(a) {
  // A team's season review carries its own card; the Report Cards page has every team's
  const solo = a.type === "team" && a.card; if (!solo && (a.type !== "card" || !a.cards)) return "";
  const list = solo ? [a.card] : a.cards;
  const s = S[a.year], reg = regGrades(a.year);
  const vcls = (v) => (v === "Well managed" ? " v-well" : v === "Mismanaged" ? " v-mis" : "");
  const g = (x) => `<span class="grade" style="--gh:${GRADE_HUE(x)}">${esc(x)}</span>`;
  const place = (t) => (t && t.final ? (t.final === 1 ? "🏆 Champion" : t.final === s.teams.length ? "Bum Bowl loser" : `${ordinal(t.final)} place`) : "");
  const sum = `<div class="box scroll"><table class="compact cardsum"><thead><tr><th>Team</th><th class="ibm-hide">Finish</th><th>Grade</th><th>Managed</th>${["Draft", "Waivers", "Trades", "Lineups"].map((x) => `<th class="ibm-hide">${x}</th>`).join("")}</tr></thead><tbody>${list.map((c) => { const t = s && s.byId[c.id];
    return `<tr><td><button class="mlink" onclick="document.getElementById('card-${c.id}').scrollIntoView({ behavior: 'smooth' })">${t ? badge(t, 1) : ""} ${esc(t ? t.name : c.team)}</button></td><td class="muted ibm-hide">${place(t)}</td><td>${g(c.grade)}</td><td><span class="verdict${vcls(c.verdict)}">${esc(c.verdict)}</span></td>${["Draft", "Waivers", "Trades", "Lineups"].map((x) => `<td class="num ibm-hide">${esc((c.subgrades.find((y) => y.area === x) || {}).grade || "")}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>`;
  const cards = list.map((c) => { const t = s && s.byId[c.id], was = reg.find((x) => x.id === c.id);
    return `<div class="box card2" id="card-${c.id}"><div class="chead">${g(c.grade)}<div class="rhead">${t ? badge(t) : ""}<span><b>${esc(t ? t.name : c.team)}</b><small class="muted">${t ? mgrName(mgrAt(t, s.regWeeks)) : ""}${place(t) ? ` · ${place(t)}` : ""}${was ? ` · Regular season: ${esc(was.grade)}` : ""}</small></span></div></div>
      <div><b class="ghead">${esc(c.headline)}</b><p style="margin-top:4px">${esc(c.summary)}</p></div>
      <div class="sw"><div class="cs"><h4>Strengths</h4><ul>${c.strengths.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div><div class="cw"><h4>Weaknesses</h4><ul>${c.weaknesses.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
      <div><h4>Management · <span class="verdict${vcls(c.verdict)}">${esc(c.verdict)}</span></h4><p>${esc(c.management)}</p></div>
      <div class="subs">${c.subgrades.map((x) => `<div class="sg"><b>${esc(x.area)}</b>${g(x.grade)}<span>${esc(x.note)}</span></div>`).join("")}</div>
      <div class="fix"><h4>Fix for ${a.year + 1}</h4><ul>${c.fix.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>${c.review ? `<button class="mlink" data-go="news-${c.review}">Read the full season review →</button>` : ""}</div>`; }).join("");
  if (solo) return `<section><h3>Report Card</h3><div class="grades">${cards}</div></section>`;
  return `<section><h3>At a Glance</h3>${sum}</section><section><h3>Team by Team</h3><div class="grades">${cards}</div></section>`;
}
function gradesHtml(a) {
  if ((a.type !== "grades" && a.type !== "regseason") || !a.grades) return "";
  const s = S[a.year], prev = a.stage === "final" ? regGrades(a.year) : [];
  return `<section><h3>${a.stage === "final" ? "Final Grades" : "Regular Season Grades"}</h3><div class="grades">${a.grades.map((g) => { const t = s && s.byId[g.id], was = prev.find((x) => x.id === g.id);
    return `<div class="box gradecard"><span class="grade" style="--gh:${GRADE_HUE(g.grade)}">${esc(g.grade)}</span><div><div class="rhead">${t ? badge(t) : ""}<span><b>${esc(t ? t.name : g.team)}</b><small class="muted">${t ? mgrName(t.mgr) : ""}${was ? ` · Regular season: ${esc(was.grade)}` : ""}</small></span></div>
      <b class="ghead">${esc(g.headline)}</b><p>${esc(g.blurb)}</p></div></div>`; }).join("")}</div></section>`;
}
function articleView() {
  const a = NEWS.find((x) => x.id === state.newsId);
  if (!a) return newsView();
  const i = NEWS.indexOf(a), newer = NEWS[i - 1], older = NEWS[i + 1];
  return `<article class="article"><button class="pill" data-go="news" style="border:0;cursor:pointer">← All News</button>
    <div class="eyebrow" style="margin-top:18px">${NEWS_TYPE[a.type]} · ${newsWhen(a)}${a.published ? ` · <span style="text-transform:none;letter-spacing:0">${stamp(a.published)}</span>` : ""}</div><h2 class="headline">${esc(a.title)}</h2><p class="dek big">${esc(a.dek)}</p>${bylineOf(a) ? `<p class="byline muted">${letterAva(bylineOf(a).name, bylineOf(a).handle)} <span>${byHtml(a)}</span></p>` : ""}
    ${tapeHtml(a)}
    <div class="artbody">${a.chapters ? a.chapters.map((c) => `<h3>${esc(c.heading)}</h3>${c.body.map((p) => `<p>${esc(p)}</p>`).join("")}`).join("") : a.body.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
    ${quotesHtml(a)}${gradesHtml(a)}${cardHtml(a)}
    ${panelHtml(a)}${picksHtml(a)}
    ${awardsHtml(a)}
    ${tradeWatchHtml(a)}
    ${a.social && a.social.some(posted) ? `<section><h3>The Reaction</h3><div class="box rec"><div class="feed">${[...a.social].filter(posted).sort((x, y) => (x.at || "").localeCompare(y.at || "")).map((p) => postHtml(p, null, a)).join("")}</div></div></section>` : ""}
    ${aiNote}
    ${newer || older ? `<section><h3>More Stories</h3><div class="newslist">${[newer, older].filter(Boolean).map((x) => newsCard(x)).join("")}</div></section>` : ""}</article>`;
}
// ---------- Threads and fan bases, the way Twitter has them ----------
// Threads: a reply hangs under the post it answered (news.js keeps a snapshot of it), joined by a line between the
// avatars; the feed shows each conversation from its first post, a thread page (#th-<id>) shows all of it
let THR = null;
const pkey = (p) => hkey(p.handle) + "|" + p.text;
const postId = (p) => Math.floor(seed(pkey(p)) * 2 ** 32).toString(36);
function threads() {
  if (THR) return THR;
  const all = allPosts(), byKey = postIdx(), kids = new Map(), parent = new Map(), byId = {}, of = new Map();
  for (const x of all) { byId[postId(x.p)] = x; of.set(x.p, x); }
  for (const x of all) if (x.p.re) { const o = byKey.get(hkey(x.p.re.handle) + "|" + x.p.re.text); if (o && o !== x.p) { parent.set(x.p, o); if (!kids.has(o)) kids.set(o, []); kids.get(o).push(x); } }
  for (const l of kids.values()) l.sort((a, b) => (a.p.at || "").localeCompare(b.p.at || ""));
  const rootOf = (p) => { let r = p, n = 0; while (parent.has(r) && n++ < 50) r = parent.get(r); return r; };
  // Every post under a root, depth first, oldest reply first
  const under = (p, out = []) => { for (const k of kids.get(p) || []) { out.push(k); under(k.p, out); } return out; };
  return (THR = { kids, parent, byId, of, rootOf, under });
}
// Fan bases: a fan account's team (its posts clearly back one, as on its profile), shown beside its name on every post
// like the team emoji people put in their display names; fanBase lists a team's fans for "Followed by" on profiles
let FANTEAM = null;
const fanTeam = (handle) => { if (!FANTEAM) { FANTEAM = {}; for (const u of Object.values(accounts())) if (u.kind === "fan" || u.kind === "pundit") { const t = fanOf(u); if (t) FANTEAM[u.k] = t; } } return FANTEAM[ACCT_ALIAS[hkey(handle)] || hkey(handle)] || null; };
// Bios and name emoji the accounts picked for themselves (news.js, history/bios.json; older entries are just the bio)
const acctBio = (k) => { const b = (D.fanBios || {})[k]; return typeof b === "string" ? b : b ? b.bio : null; };
const acctEmoji = (h) => { const b = (D.fanBios || {})[ACCT_ALIAS[hkey(h)] || hkey(h)]; return b && typeof b === "object" ? b.emoji || "" : ""; };
// A fan base's emoji, the one its fans put in their display names: the team's name where it gives one, else a heart in
// the team's color
const TEAM_EMOJI = [[/dawg|dog|pup/i, "🐶"], [/horse|hea\b/i, "🐴"], [/spider/i, "🕷️"], [/hulk/i, "💚"], [/pill/i, "💊"], [/count/i, "🔢"], [/ghost/i, "👻"], [/eagle/i, "🦅"], [/bear/i, "🐻"], [/lion/i, "🦁"], [/shark/i, "🦈"]];
const HEARTS = [["❤️", 0], ["🧡", 30], ["💛", 55], ["💚", 120], ["🩵", 190], ["💙", 220], ["💜", 275], ["🩷", 330]];
let TEMOJI = null;
// Every team in a season gets its own: name matches first, then the nearest heart color nobody else has
const teamEmoji = (t) => { if (!TEMOJI) { TEMOJI = {}; for (const z of D.seasons) { const used = new Set(), rest = [];
    for (const u of z.teams) { const e = TEAM_EMOJI.find(([re]) => re.test(u.name)); if (e && !used.has(e[1])) { TEMOJI[`${z.year}-${u.id}`] = e[1]; used.add(e[1]); } else rest.push(u); }
    for (const u of rest) { const h = hue[mgrAt(u, 99)] ?? 0, d = (x) => Math.min(Math.abs(x - h), 360 - Math.abs(x - h));
      const pick = HEARTS.filter(([e]) => !used.has(e)).sort((a, b2) => d(a[1]) - d(b2[1]))[0]; TEMOJI[`${z.year}-${u.id}`] = pick ? pick[0] : "🏈"; if (pick) used.add(pick[0]); } } }
  const y = Math.max(...D.seasons.filter((z) => z.teams.includes(t)).map((z) => z.year), 0); return TEMOJI[`${y}-${t.id}`] || "🏈"; };
const fanBase = (tid) => Object.values(accounts()).filter((u) => (fanTeam(u.handle || u.k) || {}).id === tid).sort((a, b) => b.followers - a.followers);
// One conversation, its posts joined by a line; the feed shows the first few replies and links the rest
function threadHtml(root, max = 3) {
  const T = threads(), rest = T.under(root.p), shown = rest.slice(0, max), more = rest.length - shown.length;
  const list = [root, ...shown];
  return `<div class="thread">${list.map((x, i) => postHtml(x.p, x.a).replace('<div class="post">', `<div class="post${i < list.length - 1 ? " tl" : ""}${i ? " reply" : ""}">`)).join("")}${more > 0 ? `<button class="mlink thmore" data-go="th-${postId(root.p)}">Show ${more} more repl${more === 1 ? "y" : "ies"}</button>` : ""}</div>`;
}
// The feed of conversations: each one once, from its first post, wherever its replies landed
const feedThreads = (posts) => { const T = threads(), seen = new Set(), out = [];
  for (const x of posts) { const r = T.rootOf(x.p); if (seen.has(r)) continue; seen.add(r); out.push(T.of.get(r) || x); } return out; };
function threadView() {
  const T = threads(), x = T.byId[state.thread];
  if (!x) return `${newsHead("social")}<p class="muted">That post isn't on the timeline anymore.</p>`;
  const root = T.of.get(T.rootOf(x.p)) || x, all = [root, ...T.under(root.p)];
  return `<div class="vhead"><div><div class="eyebrow"><button class="mlink" data-go="social">← Social</button></div><h2>Thread</h2><p>${all.length} post${all.length === 1 ? "" : "s"}, from ${esc(root.p.author)}'s</p></div></div>
    <div class="box rec socialfeed" style="max-width:640px"><div class="feed"><div class="thread">${all.map((y, i) => postHtml(y.p, y.a).replace('<div class="post">', `<div class="post${i < all.length - 1 ? " tl" : ""}${i ? " reply" : ""}${y === x ? " focus" : ""}">`)).join("")}</div></div></div>`;
}
function socialView() {
  const hot = state.feedSort === "trending";
  // Trending: the most-liked posts from the last two days
  const posts = hot ? allPosts().filter((x) => !x.p.at || Date.now() - new Date(x.p.at).getTime() < 48 * 3600e3).sort((x, y) => buzz(y.p).likes - buzz(x.p).likes).slice(0, 40) : allPosts();
  const sort = `<div class="weekbar" style="margin:0 0 14px"><button data-feedsort="latest" aria-current="${!hot}">Latest</button><button data-feedsort="trending" aria-current="${hot}">🔥 Trending</button><button data-go="accounts">👥 Accounts</button></div>`;
  if (!posts.length) return `${newsHead("social")}${sort}${newsEmpty}`;
  // Just the feed (Sonny found the account rows and Who to Follow took away from it); the accounts have their own page
  // Latest shows conversations, each from its first post with its replies under it; Trending shows single posts
  const feed = (hot ? posts : feedThreads(posts)).map((x) => (hot ? postHtml(x.p, x.a) : threadHtml(x))).join("");
  return `${newsHead("social")}<div class="socfeedonly">${sort}${hot ? trendBox() : ""}<div class="box rec socialfeed"><div class="feed">${feed}</div></div>${aiNote}</div>`;
}
// Social's accounts in one place: GLSN, the Straw Hats and the teams, then the most-followed
function accountsView() {
  return `<div class="vhead"><div><div class="eyebrow">Social</div><h2>Accounts</h2><p>GLSN's crew, the Straw Hats, every team's official account and the timeline's most-followed.</p></div><button class="pill" data-go="social" style="border:0;cursor:pointer">← Feed</button></div>
  ${accountStrip()}<div style="max-width:640px">${whoToFollow()}</div>`;
}

// GLSN's crew, then every team's official account, in one swipeable row, so they're a tap away without crowding the feed
function accountStrip() {
  const y = Math.max(...years.filter((yy) => S[yy])), s = S[y], A = Object.values(accounts());
  const teams = [...s.teams].sort((a, b) => a.name.localeCompare(b.name)).map((t) => [t, A.find((u) => u.kind === "team" && u.team && u.team.t.id === t.id && u.team.y === y)]).filter(([, u]) => u);
  const btn = (go, ava, name, title) => `<button data-go="u-${go}" title="${esc(title)}">${ava}<small>${esc(name)}</small></button>`;
  return `<div class="acstrip" role="list"><span class="acl">GLSN</span>${GLSN_STAFF.map((st) => btn(hkey(st.handle), letterAva(st.name, st.handle), st.name.replace("Professor ", "Prof. "), `${st.name}${st.role ? ` · ${st.role}` : ""}`)).join("")}
    <span class="acsep"></span><span class="acl">Straw Hats</span>${STRAWHATS.map((sh) => btn(hkey(sh.handle), letterAva(sh.name, sh.handle), sh.name.replace(/^(Monkey D\. |Roronoa |Nico |Tony Tony )/, ""), `${sh.name} · ${sh.role}`)).join("")}
    ${teams.length ? `<span class="acsep"></span><span class="acl">Teams</span>${teams.map(([t, u]) => btn(u.k, teamAva(t, "sm"), t.name, t.name)).join("")}` : ""}</div>`;
}
