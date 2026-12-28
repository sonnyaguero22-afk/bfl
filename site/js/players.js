// ---------- Players ----------
// Buckaroo Bowl rings: 3+ starts for the champion that season or a start in one of its playoff games; kickers and
// defenses for starting the Bowl or half the regular season (the team's own), so streamers don't collect them
let RINGS = null;
const ringsOf = (p) => {
  if (!RINGS) { RINGS = {}; for (const s of D.seasons.filter((x) => x.done)) { const c = s.teams.find((t) => t.final === 1); if (!c) continue;
    const bowl = s.spans(bowlWeek(s)), po = s.matchups.filter((m) => m.tier === "WINNERS_BRACKET" && (m.h === c.id || m.a === c.id)).flatMap((m) => s.spans(m.wk));
    for (const q of PL) { const st = q.weeks.filter((w) => w.y === s.year && w.t.id === c.id && w.start);
      const ok = q.pos === "K" || q.pos === "D/ST" ? st.some((w) => bowl.includes(w.wk)) || st.filter((w) => w.wk <= s.regWeeks).length >= Math.ceil(s.regWeeks / 2) : st.length >= 3 || st.some((w) => po.includes(w.wk));
      if (ok) (RINGS[q.k] = RINGS[q.k] || []).push({ y: s.year, n: s.year - D.firstYear + 1, mgr: c.mgr, team: c.name }); } } }
  return RINGS[p.k] || [];
};
// ---------- Laugh Tale, the Hall of Fame: the final island only the greatest reach. Automatic, permanent, decided when
// each season ends. Managers: a Buckaroo Bowl title or a ฿2B career bounty. Players: Pirate King, The One Piece, three
// championship starts (started in a Bowl his team won), the same position award three times, or 2,000 career points as a starter
const LT = { treasury: 2e9, points: 2000, champStarts: 3, posAward: 3, founded: 2025 };
let LTC = null;
function laughTale() {
  if (LTC) return LTC;
  // Each way in is one entry in why (the rank counts them); the plaque groups them by award with their years
  const I = {}, add = (key, kind, who, y, grp, label, fmt) => { const x = (I[key] = I[key] || { key, kind, who, y, why: [], g: {} }); x.y = Math.min(x.y, y); x.why.push(y);
    const g = (x.g[grp] = x.g[grp] || { label, fmt, years: [] }); if (!g.years.includes(y)) g.years.push(y); };
  const done = D.seasons.filter((s) => s.done), POS = ["nami", "sanji", "zoro", "franky", "usopp", "jinbe"], posY = {}, champY = {}, cum = {};
  let tre = {};
  for (const s of done) {
    const c = s.teams.find((t) => t.final === 1), y = s.year;
    if (c) { const k = mgrAt(c, 99); add(`m-${k}`, "m", k, y, "bowl", "🏆 Buckaroo Bowl", "bowl"); }
    // A career treasury crossing ฿2B (and every ฿2B after)
    for (const [k, t] of Object.entries(treasuries())) { const was = tre[k] || 0; tre[k] = was + (t.by[y] || 0);
      for (let b = LT.treasury; b <= tre[k]; b += LT.treasury) if (was < b) add(`m-${k}`, "m", k, y, "treasury", `💰 ${berry(LT.treasury, 1)}+ career bounty`); }
    const a = seasonAwards(s);
    for (const k of ["king", "onepiece"]) if (a[k] && a[k].p) add(`p-${a[k].p.k}`, "p", a[k].p, y, k, `${awInfo(k).e} ${awLink(k, k === "king" ? "Pirate King" : "The One Piece")}`);
    for (const k of POS) if (a[k] && a[k].p) { const ys = (posY[a[k].p.k + k] = posY[a[k].p.k + k] || []); ys.push(y); if (ys.length % LT.posAward === 0) add(`p-${a[k].p.k}`, "p", a[k].p, y, k, `${awInfo(k).e} ${awLink(k)}`); }
    if (c) { const sps = s.spans(bowlWeek(s));
      for (const q of PL) if (q.weeks.some((w) => w.y === y && w.t.id === c.id && w.start && sps.includes(w.wk))) { const ys = (champY[q.k] = champY[q.k] || []); ys.push(y); if (ys.length % LT.champStarts === 0) add(`p-${q.k}`, "p", q, y, "champ", "🏆 Started", "bowl"); } }
    for (const q of PL) { const was = cum[q.k] || 0; cum[q.k] = was + sum(q.weeks.filter((w) => w.y === y && w.start), (w) => w.pts || 0);
      for (let b = LT.points; b <= cum[q.k]; b += LT.points) if (was < b) add(`p-${q.k}`, "p", q, y, "points", `📈 ${LT.points.toLocaleString("en-US")}+ career points as a starter`); }
  }
  // Position awards and Bowl starts list every year, not just the ones that crossed a milestone
  for (const x of Object.values(I)) for (const [grp, g] of Object.entries(x.g)) { if (POS.includes(grp)) g.years = posY[x.who.k + grp]; if (grp === "champ") g.years = champY[x.who.k]; }
  return (LTC = Object.values(I).sort((a, b) => a.y - b.y || (a.kind === "m" ? -1 : 1) - (b.kind === "m" ? -1 : 1)));
}
// "2023–2025" for a run of three or more years, otherwise "2023, 2025"
const yearList = (ys) => { const a = [...new Set(ys)].sort((p, q) => p - q), out = [];
  for (let i = 0; i < a.length; ) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j - i >= 2 ? `${a[i]}–${a[j]}` : a.slice(i, j + 1).join(", ")); i = j + 1; }
  return out.join(", "); };
// One plaque line per award: "👑 Pirate King (2023, 2024)", Bowls by number: "🏆 Buckaroo Bowl I, II (2023, 2024)"
const ltLine = (g) => g.fmt === "bowl" ? `${g.label} ${g.label.includes("Started") ? "in " : ""}${g.years.map((y) => gameLink("bowl", y, g.label.includes("Started") ? bowlName(y) : roman(y - D.firstYear + 1))).join(", ")}${g.label.includes("Started") ? "" : ` <span class="muted">(${yearList(g.years)})</span>`}`
  : `${g.label} <span class="muted">(${yearList(g.years)})</span>`;
const ltOf = (key) => laughTale().find((x) => x.key === key);
// Ranks by how many times he's earned his way in: spread out so it takes years to climb
const LT_RANK = [[7, "Joy Boy", "joyboy"], [4, "Emperor", "emperor"], [2, "Warlord", "warlord"], [1, "Supernova", "supernova"]];
const ltRank = (x) => LT_RANK.find(([n]) => x.why.length >= n);
// Like Wikipedia's "Member of the ... Hall of Fame" block: its own section at the foot of the infobox
const ltBlock = (key) => { const x = ltOf(key); return x ? `<tr><th colspan="2" class="ibsec ibhof">🏝️ Member of <button class="mlink" data-go="laughtale">Laugh Tale</button></th></tr><tr><th>Rank</th><td><b class="ltr ${ltRank(x)[2]}">${ltRank(x)[1]}</b></td></tr><tr><th>Inducted</th><td>${ltClassLink(ltClassKey(x))}${x.y <= LT.founded ? ` <span class="muted">(${D.firstYear}–${LT.founded})</span>` : ""}</td></tr>` : ""; };
// Classes: the Founding Class (everyone in by the end of 2025), then one per season, "Class of 2026"
const ltClassKey = (x) => (x.y <= LT.founded ? "founding" : String(x.y));
const ltClassName = (c) => (c === "founding" ? "Founding Class" : `Class of ${c}`);
const ltClassLink = (c, label) => `<button class="mlink" data-go="lt-${c}">${label ?? ltClassName(c)}</button>`;
const ltClasses = () => [...new Set(laughTale().map(ltClassKey))].sort((a, b) => (a === "founding" ? -1 : b === "founding" ? 1 : a - b)); // oldest first
const ltMembers = (c) => laughTale().filter((x) => ltClassKey(x) === c).sort((a, b) => b.why.length - a.why.length || (a.kind === "m" ? -1 : 1) - (b.kind === "m" ? -1 : 1));
// What the news writer gets for a class's induction article (plain text, from the same code the page uses)
function ltClassFacts(c) {
  const plain = (h) => String(h).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  return { class: ltClassName(c), seasons: c === "founding" ? `${D.firstYear} to ${LT.founded}, the league's first three seasons` : c,
    about: "Laugh Tale is the Buckaroo Football League's Hall of Fame, named for the final island in One Piece that only the greatest pirates ever reach. Induction is automatic and permanent once a season ends. Ranks count every way in, each time: Supernova 1, Warlord 2 to 3, Emperor 4 to 6, Joy Boy 7 or more.",
    inductees: ltMembers(c).map((x) => { const ways = Object.values(x.g).map((g) => plain(ltLine(g)));
      if (x.kind === "m") { const r = mgrStats(x.who), t = treasuries()[x.who];
        return { name: plain(mgrName(x.who)), type: "manager", rank: ltRank(x)[1], ways_in: ways, titles: r.titles.map((y) => `Buckaroo Bowl ${roman(y - D.firstYear + 1)} (${y})`),
          regular_season_record: `${r.w}-${r.l}${r.t ? `-${r.t}` : ""}`, playoff_record: `${r.pw}-${r.pl}`, points_per_game: Math.round(r.ppg * 10) / 10, bounty: berry(t ? t.total : 0),
          teams: [...new Set(r.seasons.map((s) => s.teams.find((tm) => tm.mgr === x.who)).filter(Boolean).map((tm) => tm.name))] }; }
      const p = x.who, best = p.weeks.filter((w) => w.start).sort((a, b) => b.pts - a.pts)[0];
      return { name: p.n, type: "player", position: POS_NAME[p.pos] || p.pos, nfl_team: p.pro, rank: ltRank(x)[1], ways_in: ways, played_for: p.mgrs.map((k) => plain(mgrName(k))),
        bfl_seasons: p.years, starts: p.starts, points_as_starter: Math.round(p.ptsS), best_game: best ? `${best.pts} points, ${best.y} week ${best.wk}` : undefined,
        rings: ringsOf(p).map((r) => `Buckaroo Bowl ${roman(r.n)} with ${r.team}`) }; }) };
}
const ltPlaque = (x) => { const m = x.kind === "m", k = x.who;
    const head = m ? `${mbadge(k)}<div><b><button class="mlink" data-go="mgr-${k}">${mgrName(k)}</button></b><small class="muted">Manager</small></div>`
      : `<span class="ltpos">${posTag(x.who.pos)}</span><div><b>${pn(x.who.n)}</b><small class="muted">${cap1(esc(POS_NAME[x.who.pos] || x.who.pos))}</small></div>`;
    const st = m ? (() => { const r = mgrStats(k), t = treasuries()[k]; return `${r.titles.length} title${r.titles.length === 1 ? "" : "s"} · ${r.w}–${r.l} · 💰 ${berry(t ? t.total : 0, 1)}`; })()
      : `${f1(x.who.ptsS)} pts as a starter · ${ringsOf(x.who).length} ring${ringsOf(x.who).length === 1 ? "" : "s"}`;
    const [, rk, rc] = ltRank(x);
    return `<div class="box ltplaque lt-${rc}"><div class="lthead">${head}<div class="ltrank">${rk}</div></div><ul>${Object.values(x.g).map((g) => `<li>${ltLine(g)}</li>`).join("")}</ul><div class="muted ltstat">${st}</div></div>`; };
function ltClassView() {
  const c = state.ltClass, xs = ltMembers(c); if (!xs.length) return `<p class="muted">No such class.</p>`;
  const all = ltClasses(), i = all.indexOf(c), art = ALL_NEWS.find((a) => a.id === `class-${c}`), mg = xs.filter((x) => x.kind === "m"), pl = xs.filter((x) => x.kind === "p");
  const counts = LT_RANK.map(([, nm, rc]) => [nm, rc, xs.filter((x) => ltRank(x)[1] === nm).length]).filter((r) => r[2]);
  const row = (a, v) => (v ? `<tr><th>${a}</th><td>${v}</td></tr>` : "");
  const info = `<aside class="infobox box"><div class="ibhead">🏝️ ${ltClassName(c)}</div><div class="ibsub">Laugh Tale</div><table>
    ${row("Seasons", c === "founding" ? `${D.firstYear}–${LT.founded}` : c)}${row("Inductees", `${xs.length}`)}
    ${row("Managers", mg.map((x) => `<span class="ibm">${mbadge(x.who, 1)} <button class="mlink" data-go="mgr-${x.who}">${mgrName(x.who)}</button></span>`).join(""))}
    ${row("Players", pl.map((x) => `<div>${posTag(x.who.pos)}${pn(x.who.n)}</div>`).join(""))}
    ${row("Ranks", counts.map(([nm, rc, n]) => `<div><span class="ltr ${rc}">${nm}</span> ${n}</div>`).join(""))}
  </table><div class="succ"><span>${i > 0 ? `← ${ltClassLink(all[i - 1])}` : ""}</span><span>${i < all.length - 1 ? `${ltClassLink(all[i + 1])} →` : ""}</span></div></aside>`;
  const body = art ? (art.chapters || [{ heading: "", body: art.body }]).map((ch) => `${ch.heading ? `<h3 class="wikisub">${esc(ch.heading)}</h3>` : ""}${ch.body.map((x) => `<p>${esc(x)}</p>`).join("")}`).join("") + aiNote
    : `<p class="muted">The induction story is on its way: it's written with the next site update.</p>`;
  return `<div class="vhead"><div><div class="eyebrow">Laugh Tale</div><h2>🏝️ ${ltClassName(c)}</h2>${art && art.dek ? `<p>${esc(art.dek)}</p>` : ""}</div><button class="pill" data-go="laughtale" style="border:0;cursor:pointer">← Laugh Tale</button></div>
  <div class="wiki"><article class="wikimain">${info.replace('class="infobox box"', 'class="infobox box ibm-only"')}${body}<h3 class="wikisub">The Plaques</h3><div class="ltgrid">${xs.map(ltPlaque).join("")}</div></article>${info.replace('class="infobox box"', 'class="infobox box ibd-only"')}</div>`;
}
function laughTaleView() {
  const all = laughTale(), classes = {}, plaque = ltPlaque;
  for (const x of [...all].sort((a, b) => b.why.length - a.why.length)) (classes[ltClassKey(x)] = classes[ltClassKey(x)] || []).push(x);
  const order = Object.keys(classes).sort((a, b) => (b === "founding" ? -1 : a === "founding" ? 1 : b - a));
  const crit = `<div class="box ltcrit"><b>How you get in</b><p>Automatically, when a season ends, and for good. <b>Managers:</b> win a Buckaroo Bowl, or build a ${berry(LT.treasury, 1)} career ${`<button class="mlink" data-go="managers">bounty</button>`}. <b>Players:</b> ${awLink("king", "Pirate King")} (the season's MVP), ${awLink("onepiece", "The One Piece")} (the Bowl MVP), ${LT.champStarts} championship starts (started in a Bowl his team won), the same position award ${LT.posAward} times, or ${LT.points.toLocaleString("en-US")} career points as a starter. A career ${owLink("bounty", "bounty")} past ฿1B joins the list once bounties have a full season behind them.</p><p><b>Ranks</b> climb with every way in, counted each time: each title, Pirate King and One Piece, and every milestone (each third win of the same position award, every ${LT.champStarts} championship starts, every ${LT.points.toLocaleString("en-US")} points, every ${berry(LT.treasury, 1)}). <span class="ltr supernova">Supernova</span> 1 · <span class="ltr warlord">Warlord</span> 2–3 · <span class="ltr emperor">Emperor</span> 4–6 · <span class="ltr joyboy">Joy Boy</span> 7 or more.</p></div>`;
  return `<div class="vhead"><div><div class="eyebrow">Hall of Fame</div><h2>🏝️ Laugh Tale</h2><p>The final island, where only the greatest pirates ever arrive. The managers and players who shaped the Buckaroo Football League's history.</p></div></div>
  ${crit}${order.map((c) => `<h3 class="subhead">${ltClassLink(c)}${c === "founding" ? ` <span class="muted" style="font-weight:500">· ${D.firstYear}–${LT.founded}</span>` : ""} <span class="muted" style="font-weight:500">· ${ALL_NEWS.some((a) => a.id === `class-${c}`) ? "read the induction story →" : "class page →"}</span></h3><div class="ltgrid">${classes[c].map(plaque).join("")}</div>`).join("") || `<p class="muted">Nobody yet.</p>`}`;
}
const pWho = (p) => `${posTag(p.pos)}${pn(p.n)}`;
const firsts = (ks) => ks.map((k) => esc(D.managers[k].first)).join(", ");
function topMgr(p, f) { const c = {}; for (const w of p.weeks.filter(f)) c[w.mgr] = (c[w.mgr] || 0) + 1; const k = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; return k ? D.managers[k].first : "—"; }
const PSORT = { ptsS: ["Points as a Starter", (p) => p.ptsS], ptsB: ["Points on the Bench", (p) => p.ptsB], wks: ["Weeks Rostered", (p) => p.wks], mgrs: ["Managers", (p) => p.mgrs.length], moves: ["Times Moved", (p) => p.adds + p.drops + p.trades], name: ["Name", null] };
// ---------- League Leaders: every player's season, filtered by position and sorted by any stat ----------
// Counts the same weeks as the awards (finished games, playoffs included), so the leader here is the award's leader
const LSORT = { ptsS: ["Points as a starter", "Started"], per: ["Points per start", "Per start"], best: ["Best week", "Best"], ptsB: ["Points on the bench", "Bench"], tot: ["Total points", "Total"] };
function leaderRows(s) {
  const y = s.year, aw = seasonAwards(s), marks = new Map();
  for (const [k, e] of AWARDS) if (aw[k] && aw[k].p) (marks.get(aw[k].p) || marks.set(aw[k].p, []).get(aw[k].p)).push([k, e]);
  return PL.map((p) => { const ws = p.weeks.filter((w) => w.y === y && w.fin); if (!ws.length) return null;
    const st = ws.filter((w) => w.start), ptsS = sum(st, (w) => w.pts), by = {};
    for (const w of ws) by[w.t.id] = (by[w.t.id] || 0) + (w.start ? w.pts : 0.001);
    const tid = Object.keys(by).sort((a, b) => by[b] - by[a])[0], last = ws[ws.length - 1];
    return { p, n: st.length, ptsS, per: st.length ? ptsS / st.length : 0, best: st.length ? Math.max(...st.map((w) => w.pts)) : 0,
      ptsB: sum(ws.filter((w) => w.slot === "BN"), (w) => w.pts), tot: sum(ws, (w) => w.pts), t: s.byId[tid], wk: last.wk, aw: marks.get(p) || [] }; }).filter(Boolean);
}
function leadersView() {
  const ys = D.seasons.filter((x) => x.done || x.played.length).map((x) => x.year).reverse();
  const y = ys.includes(+state.ly) ? +state.ly : ys[0], s = S[y], pos = state.lpos || "", sk = LSORT[state.lsort] ? state.lsort : "ptsS";
  // Per start needs a few starts, or a one-week fill-in tops the list
  let rows = leaderRows(s).filter((r) => !pos || r.p.pos === pos).filter((r) => sk !== "per" || r.n >= 3);
  rows.sort((a, b) => b[sk] - a[sk] || b.ptsS - a.ptsS);
  const all = rows.length, shown = state.lall || pos ? rows : rows.slice(0, 100);
  const bar = (key, list, cur) => `<div class="weekbar lbar">${list.map(([v, l]) => `<button data-${key}="${v}" aria-current="${v === cur}">${l}</button>`).join("")}</div>`;
  const c = (k, v) => `<td class="n st${k === sk ? " on" : ""}">${v}</td>`;
  const body = shown.map((r, i) => `<tr><td class="n muted">${i + 1}</td><td><span class="lwho">${pWho(r.p)}${r.aw.map(([k, e]) => `<button class="lmark" data-go="aw-${k}" title="${esc(awInfo(k).nm)}${s.done ? "" : " (leading)"}">${e}</button>`).join("")}</span></td>
    <td><span class="lteam">${badge(r.t, 1)}<span class="muted">${mgrName(mgrAt(r.t, r.wk))}</span></span></td><td class="n">${r.n}</td>${c("ptsS", f1(r.ptsS))}${c("per", r.n ? f1(r.per) : "–")}${c("best", r.n ? f1(r.best) : "–")}${c("ptsB", f1(r.ptsB))}${c("tot", f1(r.tot))}</tr>`).join("");
  return `<div class="vhead"><div><div class="eyebrow">${s.done ? `${y} season` : `${y} · ${throughWeek(s)}`}</div><h2>League Leaders</h2><p>Every player's ${y} season in the BFL, by what he scored for the teams that had him.</p></div></div>
  ${bar("ly", ys.map((yy) => [yy, yy]), y)}
  ${bar("lpos", [["", "All"], ...["QB", "RB", "WR", "TE", "K", "D/ST"].map((x) => [x, x])], pos)}
  <div class="filters"><select id="lsort" aria-label="Sort by">${Object.entries(LSORT).map(([k, [l]]) => `<option value="${k}"${k === sk ? " selected" : ""}>Sort: ${l}</option>`).join("")}</select></div>
  <div class="box scroll"><table class="compact ltable"><thead><tr><th class="n">#</th><th>Player</th><th>Team</th><th class="n">Starts</th>${Object.entries(LSORT).map(([k, [, h]]) => `<th class="n st${k === sk ? " on" : ""}">${h}</th>`).join("")}</tr></thead><tbody>${body || `<tr><td colspan="9" class="muted">Nobody yet.</td></tr>`}</tbody></table></div>
  <p class="note">${all} player${all === 1 ? "" : "s"}${shown.length < all ? `, showing the top ${shown.length}. <button class="mlink" data-lall="1">Show all</button>` : ""}. Points count only finished weeks, playoffs and consolation games included, the same weeks as the awards; the team is where he scored the most. ${sk === "per" ? "Per start needs at least 3 starts. " : ""}An award emoji marks ${s.done ? "a winner" : "the current leader"}; tap it for the award.</p>`;
}
function playersView() {
  const by = (f, n = 5) => [...PL].sort((a, b) => f(b) - f(a)).slice(0, n);
  const boards = [
    board("League MVPs", by((p) => p.ptsS), (p) => f1(p.ptsS), pWho, (p) => `${p.starts} starts for ${firsts(p.mgrs)}`),
    board("Bench Legends", by((p) => p.ptsB), (p) => f1(p.ptsB), pWho, (p) => `${p.benched} weeks on the bench, mostly ${topMgr(p, (w) => w.slot === "BN")}'s`),
    board("Most Traveled", by((p) => p.mgrs.length * 1000 + p.wks), (p) => p.mgrs.length, pWho, (p) => `Rostered by ${firsts(p.mgrs)}`),
    board("Waiver-Wire Yo-Yo", by((p) => p.adds + p.drops), (p) => p.adds + p.drops, pWho, (p) => `${p.adds} pickups, ${p.drops} drops`),
  ].join("");
  const favs = PEOPLE.map((k) => { const mp = mgrPlayers(k); if (!mp.length) return "";
    const fav = [...mp].sort((a, b) => b.wks - a.wks || b.ptsS - a.ptsS)[0], reg = [...mp].sort((a, b) => b.ptsB - a.ptsB)[0], mvp = [...mp].sort((a, b) => b.ptsS - a.ptsS)[0];
    return `<tr><td><button class="mlink team" data-go="mgr-${k}" style="min-width:0">${mbadge(k, 1)}<b>${mgrName(k)}</b></button></td>
      <td>${pWho(fav.p)} <span class="muted num">${fav.wks} wks</span></td><td>${pWho(mvp.p)} <span class="muted num">${f1(mvp.ptsS)}</span></td><td>${pWho(reg.p)} <span class="muted num">${f1(reg.ptsB)}</span></td></tr>`; }).join("");
  return `<div class="vhead"><div><div class="eyebrow">All-Time</div><h2>Players</h2><p>Every NFL player who has been on a Buckaroo roster since ${D.firstYear}. Click any name for his full league history.</p></div></div>
  <div class="recs">${boards}</div>
  <section><h3>Manager Favorites</h3><div class="box scroll"><table><thead><tr><th>Manager</th><th>Most Loyal To</th><th>Best Starter</th><th>Biggest Bench Regret</th></tr></thead><tbody>${favs}</tbody></table></div>
  <p class="note">Most loyal = most weeks on their roster. Best starter = most points scored in their starting lineup. Bench regret = most points scored while sitting on their bench.</p></section>
  <section><h3>Every Player</h3><div class="filters"><input id="pq" type="search" placeholder="Search a player" value="${esc(state.pq || "")}" aria-label="Search players">
    <select id="ppos" aria-label="Position"><option value="">All Positions</option>${["QB", "RB", "WR", "TE", "K", "D/ST"].map((p) => `<option${state.ppos === p ? " selected" : ""}>${p}</option>`).join("")}</select>
    <select id="psort" aria-label="Sort by">${Object.entries(PSORT).map(([k, [l]]) => `<option value="${k}"${(state.psort || "ptsS") === k ? " selected" : ""}>Sort: ${l}</option>`).join("")}</select></div>
  <div id="plist">${playerRows()}</div></section>`;
}
function playerRows() {
  const q = (state.pq || "").toLowerCase().trim(), sk = state.psort || "ptsS";
  let list = PL.filter((p) => (!q || p.n.toLowerCase().includes(q)) && (!state.ppos || p.pos === state.ppos));
  list = sk === "name" ? list.sort((a, b) => a.n.localeCompare(b.n)) : list.sort((a, b) => PSORT[sk][1](b) - PSORT[sk][1](a));
  const shown = list.slice(0, 150);
  return `<div class="box scroll"><table><thead><tr><th>Player</th><th>NFL</th><th>Managers</th><th class="n">Wks Rostered</th><th class="n">Starts</th><th class="n">Pts Started</th><th class="n">Pts Benched</th><th class="n">Moves</th></tr></thead><tbody>
  ${shown.map((p) => `<tr><td>${pWho(p)}</td><td class="muted">${esc(p.pro)}</td><td><span style="display:flex;gap:3px">${p.mgrs.map((k) => mbadge(k, 1)).join("")}</span></td><td class="n">${p.wks}</td><td class="n">${p.starts}</td><td class="n">${f1(p.ptsS)}</td><td class="n">${f1(p.ptsB)}</td><td class="n">${p.adds + p.drops + p.trades}</td></tr>`).join("") || `<tr><td colspan="8" class="muted">No players match that search.</td></tr>`}
  </tbody></table></div><p class="note">${list.length} player${list.length === 1 ? "" : "s"}${list.length > shown.length ? `, showing the top ${shown.length}. Search to find anyone else` : ""}.</p>`;
}
// ---------- Player pages read like a wiki article: an infobox on the side, his BFL story in the middle ----------
const NFL_TEAMS = { ARI: "Arizona Cardinals", ATL: "Atlanta Falcons", BAL: "Baltimore Ravens", BUF: "Buffalo Bills", CAR: "Carolina Panthers", CHI: "Chicago Bears", CIN: "Cincinnati Bengals", CLE: "Cleveland Browns", DAL: "Dallas Cowboys", DEN: "Denver Broncos", DET: "Detroit Lions", GB: "Green Bay Packers", HOU: "Houston Texans", IND: "Indianapolis Colts", JAX: "Jacksonville Jaguars", KC: "Kansas City Chiefs", LV: "Las Vegas Raiders", LAC: "Los Angeles Chargers", LAR: "Los Angeles Rams", MIA: "Miami Dolphins", MIN: "Minnesota Vikings", NE: "New England Patriots", NO: "New Orleans Saints", NYG: "New York Giants", NYJ: "New York Jets", PHI: "Philadelphia Eagles", PIT: "Pittsburgh Steelers", SF: "San Francisco 49ers", SEA: "Seattle Seahawks", TB: "Tampa Bay Buccaneers", TEN: "Tennessee Titans", WSH: "Washington Commanders", WAS: "Washington Commanders" };
const POS_NAME = { QB: "quarterback", RB: "running back", WR: "wide receiver", TE: "tight end", K: "kicker", "D/ST": "defense" };
// Years as ranges: 2023, 2024, 2025 → 2023–2025; gaps stay apart (2023, 2025)
const yrs = (ys) => { const out = []; for (const y of [...new Set(ys)].sort((a, b) => a - b)) { const r = out[out.length - 1]; if (r && y === r[1] + 1) r[1] = y; else out.push([y, y]); } return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", "); };
const andList = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
// ---------- A player's season as a short wiki-style paragraph ----------
const NUM_WORD = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const nth = (k) => NUM_WORD[k] || ordinal(k);
// "an 8.1", "an 18.4", "an 80": the article a number takes when read aloud
const aNum = (x) => (/^(8|11|18)(\D|$)|^8\d/.test(String(x)) ? "an" : "a");
const count = (n) => ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n] || String(n);
const POS_PLURAL = { QB: "quarterbacks", RB: "running backs", WR: "wide receivers", TE: "tight ends", K: "kickers", "D/ST": "defenses" };
// "Kaushal P.'s Habibsters" (a leading "The" is dropped: "Randy D.'s fumblers")
// Team names in a sentence: "the Habibsters", "the fumblers", but "Ben Dover" and "Team Pillbert" as they are
const teamThe = (nm) => (/^The /.test(nm) ? `the ${esc(nm.slice(4))}` : /s$/.test(nm) && !/'s /.test(nm) ? `the ${esc(nm)}` : esc(nm)); // not "the Ramon's Remains"
// Managers in prose: first name, then the everyday nickname the stories already use, in turn
const NICK = { alan: "Philly", ramon: "Brucie", mekhi: "Kai", kaushal: "Habib", jordan: "JMoney", zoe: "Z²" };
// (a name the team name already contains is skipped: not "Habib's Habibsters")
const refMaker = () => { const n = {}; return (k, avoid = "") => { const opts = [D.managers[k].first, ...(NICK[k] ? [NICK[k]] : [])].filter((o, j, a) => j === 0 || !avoid.includes(o)), i = (n[k] = (n[k] || 0) + 1) - 1; return esc(opts[i % opts.length]); }; };
// (a team named for its manager stands alone: "Ramon's Remains", not "Ramon's Ramon's Remains")
const ownTeamFull = (t, wk, ref) => { const k = mgrAt(t, wk || 1), nm = nameAt(t, wk || 1); if (nm.includes(D.managers[k].first)) return esc(nm); return `${ref ? ref(k, nm) : esc(D.managers[k].first)}'s ${esc(nm.replace(/^The /, ""))}`; };
const seasonRank = (y, p) => {
  const tot = PL.map((q) => ({ q, v: sum(q.weeks.filter((w) => w.y === y && w.fin && w.start), (w) => w.pts) })).filter((x) => x.v > 0);
  const all = [...tot].sort((a, b) => b.v - a.v), pos = all.filter((x) => x.q.pos === p.pos);
  return { all: all.findIndex((x) => x.q === p) + 1, pos: pos.findIndex((x) => x.q === p) + 1 };
};
function seasonStory(p, y, ref = refMaker()) {
  const named = new Set(), ownTeam = (t, wk) => { if (named.has(t.id)) return teamThe(nameAt(t, wk || 1)); named.add(t.id); return ownTeamFull(t, wk, ref); };
  const cap = (x) => x.replace(/^(<[^>]+>)?(\w)/, (m0, tag, c) => (tag || "") + c.toUpperCase());
  const s = S[y], it = p.pos === "D/ST", He = it ? "It" : "He", he = it ? "it" : "he", him = it ? "it" : "him", his = it ? "its" : "his";
  const ev = p.ev.filter((e) => e.y === y), ws = p.weeks.filter((w) => w.y === y && w.fin), st = ws.filter((w) => w.start);
  const aw = s.done ? (() => { const a = seasonAwards(s); return AWARDS.filter(([k]) => a[k] && a[k].p === p).map(([k]) => ({ k, a: a[k] })); })() : [];
  const has = (k) => aw.find((x) => x.k === k), out = [];
  // Moves after he arrived, told right after his season totals (or on their own if he never started)
  let movesTold = false;
  const moves = () => { if (movesTold) return; movesTold = true;
  // Moves after he arrived
  for (const e of ev.slice(1)) {
    const wk = Math.ceil(e.wk);
    if (e.type === "trade") { const tr = s.trades.find((t) => t.wk === wk && (t.got[e.t.id] || []).some((x) => sameName(x.split("|")[0], p.n)));
      const back = tr && e.from ? (tr.got[e.from.id] || []).map((x) => x.split("|")[0]) : [], with_ = tr ? (tr.got[e.t.id] || []).map((x) => x.split("|")[0]).filter((n) => !sameName(n, p.n)) : [];
      // GLSN's story on the deal, when there is one
      const story = tr && ALL_NEWS.find((a) => a.type === "trade" && a.year === y && a.wk === tr.wk && [...(a.teams || [])].sort((a1, b1) => a1 - b1).join() === [...tr.teams].sort((a1, b1) => a1 - b1).join());
      const verb = story ? `<button class="mlink" data-go="news-${story.id}">traded</button>` : "traded";
      out.push(`Before week ${wk}, ${e.from ? ref(mgrAt(e.from, wk)) : "his team"} ${verb} ${him}${with_.length ? ` and ${andList(with_.map(esc))}` : ""} to ${ownTeam(e.t, wk)}${back.length ? ` for ${andList(back.map(esc))}` : ""}.`);
      // How it turned out: his starts on each side of the deal, and what the other side got from its return
      const startsFor = (q, t, after) => q ? q.weeks.filter((w) => w.y === y && w.fin && w.start && w.t === t && (after ? w.wk >= wk : w.wk < wk)) : [];
      const pre = e.from ? startsFor(p, e.from, false) : [], post = startsFor(p, e.t, true);
      const pts = (ws) => `${f1(sum(ws, (w) => w.pts))} point${sum(ws, (w) => w.pts) === 1 ? "" : "s"} in ${count(ws.length)} start${ws.length === 1 ? "" : "s"}`;
      if (pre.length && post.length) out.push(`${He} had scored ${pts(pre)} before the deal and added ${pts(post)} for ${teamThe(nameAt(e.t, wk))} after it.`);
      else if (post.length) out.push(`${He} gave ${teamThe(nameAt(e.t, wk))} ${pts(post)} after the deal.`);
      else if (s.done || s.curWeek > wk + 2) out.push(`${He} never started a game that counted for ${teamThe(nameAt(e.t, wk))}.`);
      const ret = e.from ? back.map((n) => ({ n, ws: startsFor(PL.find((q) => sameName(q.n, n)), e.from, true) })) : [];
      if (ret.length && (s.done || s.curWeek > wk + 2)) { const got = sum(ret, (r) => sum(r.ws, (w) => w.pts)), mine = sum(post, (w) => w.pts);
        out.push(`${cap(ownTeam(e.from, wk))} got ${f1(got)} points as a starter from ${andList(ret.map((r) => esc(r.n)))} the rest of the way${s.done ? "" : " so far"}${Math.abs(got - mine) >= 20 ? `, ${got > mine ? "the better end of it" : "the worse end of it"} on points` : ""}.`); }
    }
    else if (e.type === "drop") out.push(cap(`${ownTeam(e.t, wk)} released ${him} in week ${wk}.`));
    else if (e.type === "add") out.push(cap(`${ownTeam(e.t, wk)} picked ${him} up in week ${wk}.`));
  }
  // Vetoed trades he was part of (public: the league voted them down; declined offers stay private)
  for (const v of (s.vetoed || [])) { const to = Object.keys(v.got).find((id) => v.got[id].some((x) => sameName(x.split("|")[0], p.n))); if (!to) continue;
    const dest = s.byId[to], from = s.byId[v.teams.find((id) => id !== +to)], ret = (v.got[from.id] || []).map((x) => esc(x.split("|")[0]));
    const story = ALL_NEWS.find((a) => a.type === "veto" && a.year === y && a.wk === v.wk && [...(a.teams || [])].sort().join() === [...v.teams].sort().join());
    out.push(`In week ${v.wk}, a trade that would have sent ${him} from ${ownTeam(from, v.wk)} to ${ownTeam(dest, v.wk)}${ret.length ? ` for ${andList(ret)}` : ""} was ${story ? `<button class="mlink" data-go="news-${story.id}">vetoed</button>` : "vetoed"}.`); }
  };
  // How he arrived
  const first = ev[0];
  if (first && first.type === "draft") out.push(`${He} entered the season as ${/^(eighth|11th|18th)/.test(nth(first.rd)) ? "an" : "a"} ${nth(first.rd)}-round pick (${first.rd}.${String(first.rp).padStart(2, "0")}) of ${ownTeam(first.t, 1)}.`);
  else if (first && first.type === "add") out.push(`${He} went undrafted and was picked up by ${ownTeam(first.t, first.wk)} in week ${first.wk}.`);
  else if (first && first.type === "trade") out.push(`${He} arrived on ${ownTeam(first.t, Math.ceil(first.wk))} in a trade before week ${Math.ceil(first.wk)}.`);
  // Production, with where it ranked and the awards it earned
  const scoring = ["king", "nami", "sanji", "zoro", "franky", "usopp", "jinbe"].filter(has);
  const earned = scoring.length ? `, which earned ${him} the ${andList(scoring.map((k) => awLink(k)))} award${scoring.length > 1 ? "s" : ""}` : "";
  if (st.length) {
    const pts = sum(st, (w) => w.pts), rk = seasonRank(y, p);
    const where = rk.all === 1 ? ", the most of any player that season" : rk.all <= 3 ? `, the ${nth(rk.all)}-most of any player` : rk.pos === 1 ? `, the most among ${POS_PLURAL[p.pos]}` : rk.pos <= 10 ? `, ${nth(rk.pos)} among ${POS_PLURAL[p.pos]}` : "";
    out.push(`${He} started ${count(st.length)} game${st.length === 1 ? "" : "s"} and scored ${f1(pts)} points${where}${earned}.`);
    moves();
    // Highlights: his best game (and any record it set), Karoo weeks, a close win he carried, playoff games, career milestones
    const Hs = his.charAt(0).toUpperCase() + his.slice(1), posN = POS_NAME[p.pos] || p.pos;
    const mOf = (w) => { const mp = s.sp2mp?.[w.wk] ?? w.wk; return s.matchups.find((g) => g.wk === mp && (g.h === w.t.id || g.a === w.t.id)); };
    const rec = gameRecords(p.pos), mine = new Set(st), allTime = rec.pos[0] && mine.has(rec.pos[0].w) ? rec.pos[0].w : null;
    const seasonHi = (rec.byY[y] || []).length >= 10 && mine.has(rec.byY[y][0].w) ? rec.byY[y][0].w : null;
    const mark = (w) => (w === allTime ? `, the most any ${posN} has scored in a BFL game` : w === seasonHi ? `, the most by any ${posN} that season` : "");
    const result = (w, m) => { const mg = Math.abs(m.hp - m.ap); return m.win === w.t.id ? (mg <= 5 ? ` in ${aNum(f1(mg))} ${f1(mg)}-point win` : " in a win") : m.win === 0 ? " in a tie" : m.win ? " in a loss" : ""; };
    const top = [...st].sort((a, b) => b.pts - a.pts)[0];
    if (st.length >= 3) { const m = mOf(top), opp = m && s.byId[m.h === top.t.id ? m.a : m.h];
      out.push(`${Hs} best game came in week ${top.wk}, ${f1(top.pts)} points${opp ? ` against ${ownTeam(opp, m.wk)}${result(top, m)}` : ""}${mark(top)}.`); }
    for (const w of [allTime, seasonHi]) if (w && (w !== top || st.length < 3)) out.push(`${Hs} ${f1(w.pts)} in week ${w.wk} was${mark(w)}.`);
    const kw = karooWeeks(s).filter((x) => x.p === p).map((x) => x.mp);
    if (kw.length) out.push(`${He} was <button class="mlink" data-go="aw-karoo">Karoo's Player of the Week</button>${ref.karoo ? "" : ", the league's top-scoring starter,"} ${kw.length === 1 ? `in week ${kw[0]}` : `${kw.length === 2 ? "twice" : `${count(kw.length)} times`} (weeks ${andList(kw.map(String))})`}${has("karoo") ? `, the most of anyone, which earned ${him} the ${awLink("karoo")} award` : ""}.`), ref.karoo = 1;
    // The close regular-season win where he was his team's top scorer (not his best game, already told)
    const carried = st.filter((w) => w !== top || st.length < 3).map((w) => ({ w, m: mOf(w) })).filter(({ w, m }) => m && m.wk <= s.regWeeks && m.win === w.t.id && Math.abs(m.hp - m.ap) <= 5 && w.pts >= 15
      && ((s.lineups[w.wk] || {})[w.t.id] || []).every((q) => q.slot === "BN" || q.slot === "IR" || q.pts <= w.pts)).sort((a, b) => b.w.pts - a.w.pts)[0];
    if (carried) { const { w, m } = carried, opp = s.byId[m.h === w.t.id ? m.a : m.h];
      out.push(`In week ${w.wk} ${his} ${f1(w.pts)} points led ${ownTeam(w.t, m.wk)} to ${aNum(f1(Math.abs(m.hp - m.ap)))} ${f1(Math.abs(m.hp - m.ap))}-point win over ${ownTeam(opp, m.wk)}.`); }
    const po = st.map((w) => ({ w, m: mOf(w) })).filter(({ m }) => m && m.tier === "WINNERS_BRACKET" && m.wk > s.regWeeks);
    if (po.length) { const by = new Map(); for (const { w, m } of po) { const x = by.get(m) || { m, t: w.t, pts: 0 }; x.pts += w.pts; by.set(m, x); }
      const games = [...by.values()].filter((x) => !(isBowl(s, x.m) && has("onepiece")));
      if (games.length) out.push(`In the playoffs ${he} scored ${andList(games.map((x) => { const r = x.m.win ? (x.m.win === x.t.id ? " win" : " loss") : "";
        return `${f1(x.pts)} in the ${isBowl(s, x.m) ? `<button class="mlink" data-go="bowl-${y}">${roundName(s, x.m)}</button>` : roundName(s, x.m).toLowerCase()}${r}`; }))}.`); }
    for (const ms of careerMilestones(p).filter((x) => x.y === y)) out.push(`${He} passed ${ms.n.toLocaleString()} career points as a starter in week ${ms.wk}${ms.n === 2000 ? `, a mark that puts a player in <button class="mlink" data-go="laughtale">Laugh Tale</button>` : ""}.`);
    const zeros = st.filter((w) => w.pts <= 0).length;
    if (zeros) out.push(`${cap(count(zeros))} of ${his} starts ended in ${zeros === 1 ? "a donut" : "donuts"}${has("ace") ? `, and the one in week ${has("ace").a.x.w.wk} (${f1(has("ace").a.x.w.pts)} on a ${f1(has("ace").a.x.w.proj || 0)} projection${has("ace").a.x.lost ? ` in ${aNum(f1(has("ace").a.x.margin))} ${f1(has("ace").a.x.margin)}-point loss` : ""}) made ${him} the season's ${awLink("ace")}` : ""}.`);
  } else if (ws.length) out.push(`${He} spent the season on the bench and never started a game that counted.`);
  moves();
  // Other awards
  if (has("shanks")) out.push(`No rookie scored more: ${he} won the ${awLink("shanks")} award as the league's Rookie of the Year.`);
  if (has("robin")) out.push(`The pickup paid off: ${he} won the ${awLink("robin")} award as the season's best pickup.`);
  if (has("sunny")) out.push(`The trade paid off: ${he} won the ${awLink("sunny")} award as the season's best trade acquisition.`);
  if (has("merry")) out.push(`The late pick paid off: ${he} won the ${awLink("merry")} award as the season's best late-round pick (${esc(has("merry").a.stat)}).`);
  if (has("chopper")) out.push(`${He} went from ${f1(has("chopper").a.x.a)} points a start in the first half to ${f1(has("chopper").a.x.b)} in the second, the season's best turnaround, which earned ${him} the ${awLink("chopper")} award.`);
  const bn = ws.filter((w) => w.slot === "BN"), bpts = sum(bn, (w) => w.pts);
  if (has("brook")) out.push(`No one left more points on a bench that season: ${f1(bpts)} over ${bn.length} weeks, which earned ${him} the ${awLink("brook")} award.`);
  else if (bpts >= 30) out.push(`Another ${f1(bpts)} points came on the bench across ${count(bn.length)} weeks.`);
  if (has("kuro")) { const x = has("kuro").a.x; out.push(`His week ${x.w.wk} was the season's costliest miss: ${f1(x.w.pts)} points on ${aNum(f1(x.w.proj))} ${f1(x.w.proj)} projection in ${aNum(f1(x.margin))} ${f1(x.margin)}-point loss, which made ${him} the ${awLink("kuro")}.`); }
  if (has("buggy")) out.push(`Drafted ${ordinal(has("buggy").a.x.pk)} overall but ${ordinal(has("buggy").a.x.r)} in points, ${he} was named the season's ${awLink("buggy")}, its biggest bust.`);
  // His streaks, award runs, lines beaten and records in reach that season (seasonNotes; game records and milestones passed are told above)
  // Skip what his paragraph already tells: Karoo weeks (but not a record race), the Bounty Board tally, milestones passed
  const mineN = seasonNotes(s).filter((x) => x.p === p && x.vp && !(x.k === "milestone" && !x.reach) && !["gamerec", "gear5", "gear5run", "seastone"].includes(x.k) && !(x.k === "karoo" && !(x.lead && / record /.test(x.vp))));
  if (mineN.length) out.push(notesProse(mineN, `Along the way ${he}`, He));
  // Ones to Watch
  const picks = Object.entries(s.pregame || {}).flatMap(([k, v]) => v.watch.filter((x) => sameName(x.n, p.n)).map((x) => { const wk = +k.split("-")[0], e = (v.sp ? [v.sp] : s.spans(wk)).map((sp) => ((s.lineups[sp] || {})[x.id] || []).find((q) => q.n === x.n)).filter(Boolean), pts = sum(e, (q) => q.pts || 0);
    const done = s.matchups.some((m) => m.wk === wk && m.win !== null && !m.live) || (v.sp && Object.keys(s.lineups).some((w) => +w > v.sp)); // a two-week matchup's first-week board is done once the second week is on
    return { big: x.boomAt != null && pts >= x.boomAt, sunk: done && x.bustAt != null && pts < x.bustAt && e.some((q) => q.slot !== "BN" && q.slot !== "IR") }; }));
  if (picks.length) { const n = picks.length, times = (k) => (k === 1 ? (n === 1 ? "that time" : "once") : `${k} times`), big = picks.filter((x) => x.big).length, sunk = picks.filter((x) => x.sunk).length;
    const how = [big && `went ${owLink("gear5")} ${times(big)}`, sunk && `got ${owLink("seastone")} ${times(sunk)}`].filter(Boolean);
    out.push(`Luffy put ${him} on ${owLink("bounty", "the Bounty Board")} ${n === 1 ? "once" : `${n} times`}${how.length ? `, and ${he} ${how.join(" and ")}` : ""}.`); }
  // How his team finished
  // The team he finished the season with (where he last started), so a deadline deal ends with his new team
  const team = st.length ? [...st].sort((a, b) => a.wk - b.wk)[st.length - 1].t : ws.length ? ws[ws.length - 1].t : null;
  if (s.done && team) {
    const bowl = has("onepiece");
    if (team.final === 1) out.push(cap(`${ownTeam(team, s.regWeeks + 1)} went on to win <button class="mlink" data-go="bowl-${y}">Buckaroo Bowl ${roman(y - D.firstYear + 1)}</button>${bowl ? `, and ${his} ${f1(bowl.a.v)} points in the final, the most on the team, won ${him} ${theAw("onepiece")}` : ""}.`));
    else if (team.final === s.teams.length) out.push(cap(`${ownTeam(team, s.regWeeks + 1)} finished last.`));
    else if (team.final) out.push(cap(`${ownTeam(team, s.regWeeks + 1)} finished ${nth(team.final)}.`));
  } else if (!s.done && team) out.push(`The season is still under way.`);
  return out.join(" ").replace(/([A-Za-z])\.\.(\s|$)/g, "$1.$2") || "On a roster, but never in a lineup that counted.";
}
// Every finished start at a position, best first, overall and by season (for "the most by any tight end")
const GREC = {};
function gameRecords(pos) {
  if (GREC[pos]) return GREC[pos];
  const all = PL.filter((q) => q.pos === pos).flatMap((q) => q.weeks.filter((w) => w.start && w.fin).map((w) => ({ w, p: q, pts: w.pts }))).sort((a, b) => b.pts - a.pts), byY = {};
  for (const x of all) (byY[x.w.y] = byY[x.w.y] || []).push(x);
  return (GREC[pos] = { pos: all, byY });
}
// The weeks his points as a starter passed each 500 (the 2,000 mark is a way into Laugh Tale)
function careerMilestones(p) {
  const out = []; let tot = 0, next = 500;
  for (const w of p.weeks.filter((x) => x.start && x.fin).sort((a, b) => a.y - b.y || a.wk - b.wk)) { tot += w.pts; while (tot >= next) { out.push({ n: next, y: w.y, wk: w.wk }); next += 500; } }
  return out;
}

// ---------- Season notes: the streaks, runs and records a beat writer would mention ----------
// One list per season, shared by the season page ("Streaks and Records"), player pages and the stories (news.js reads
// it through sitecode.js), so they never disagree. Sonny wanted hot runs, award runs, players beating their lines and
// records broken or in reach noticed as they happen. Each note: text (plain, for the writer), html (links, for the site),
// p (player) or ids (teams) it's about, wk (the week it last moved), fresh (moved in the latest finished week),
// reach (could still be broken or extended), rank (how notable, for ordering).
const HOT = 20; // a hot game for the streak note
const SNOTES = {};
function seasonNotes(s) {
  if (SNOTES[s.year]) return SNOTES[s.year];
  const y = s.year, out = [], plain = (h) => h.replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  // Records are measured against earlier seasons, as they stood at the time (the first season sets no records)
  const before = (yy) => yy < y, firstSeason = y === D.firstYear, past = s.done ? "led" : "leads";
  // A past season's records were records then, not necessarily now (2023 and 2024 marks kept changing): "at the time"
  const then = y < lastYear ? " at the time" : "";
  const lastWk = Math.max(0, ...s.matchups.filter((m) => m.win !== null && !m.live).map((m) => m.wk));
  const lastNfl = Math.max(lastWk, lastCounted(s)); // player notes go by NFL week, team notes by matchup
  // A player note is a verb phrase (vp), so his own page can say "He ..." and join several into one sentence; html is the
  // standalone sentence (season page fallback, stories)
  const add = (o) => { const html = o.html || `${pn(o.p.n)} ${o.vp}.`; out.push({ ...o, html, text: plain(html), fresh: o.wk === lastWk || o.wk === lastNfl, reach: !!o.reach && !s.done }); };
  const fin = (p, yy) => p.weeks.filter((w) => w.y === yy && w.start && w.fin).sort((a, b) => a.wk - b.wk);
  const tm = (id, wk) => esc(nameAt(s.byId[id], wk));
  const first = (k) => esc(D.managers[k] ? D.managers[k].first : k);
  // Runs of 20+ point starts in a row (byes and bench weeks don't break them), this season and the best in any season
  const runsOf = (ws) => { const r = []; let cur = [];
    for (const w of ws) { if (w.pts >= HOT) cur.push(w); else { if (cur.length) r.push(cur); cur = []; } } if (cur.length) r.push(cur); return r; };
  let hotRec = null;
  for (const q of PL) for (const yy of q.years.filter((yy) => yy <= y)) for (const r of runsOf(fin(q, yy))) if (!hotRec || r.length > hotRec.n) hotRec = { n: r.length, p: q, y: yy };
  const hot = PL.flatMap((q) => runsOf(fin(q, y)).filter((r) => r.length >= 3).map((r) => ({ q, r, live: !s.done && r[r.length - 1] === fin(q, y).slice(-1)[0] })))
    .sort((a, b) => b.r.length - a.r.length || sum(b.r, (w) => w.pts) - sum(a.r, (w) => w.pts)).slice(0, 3);
  for (const { q, r, live } of hot) { const n = r.length, recNote = firstSeason ? "" : hotRec && hotRec.p === q && hotRec.y === y && n === hotRec.n ? `, the longest such run in league history${then}` : hotRec && n === hotRec.n - 1 && live ? `, one short of the league record (${hotRec.n}, ${esc(hotRec.p.n)} in ${hotRec.y})` : "";
    add({ k: "hot", p: q, wk: r[n - 1].wk, reach: live, rank: n + (recNote ? 3 : 0),
      vp: `${live ? "has scored" : "scored"} ${HOT}+ points in ${count(n)} straight starts (weeks ${r[0].wk}–${r[n - 1].wk}, ${f1(sum(r, (w) => w.pts))} points)${recNote}` }); }
  // Weekly award runs: Karoo's Player of the Week and Rayleigh's Manager of the Week, against the most in any season
  const runsWk = (wks) => { const r = []; for (const w of [...wks].sort((a, b) => a - b)) { const l = r[r.length - 1]; if (l && w === l[l.length - 1] + 1) l.push(w); else r.push([w]); } return r; };
  const awardRuns = (key, label, list, who, link) => {
    const by = new Map(); for (const x of list) { const k = who(x); by.set(k, [...(by.get(k) || []), x.wk ?? x.mp]); }
    let rec = null; for (const t of D.seasons.filter((t) => t.year <= y)) { const c = new Map(); for (const x of (key === "karoo" ? karooWeeks(t) : mowWeeks(t))) { const k = who(x); c.set(k, (c.get(k) || 0) + 1); }
      for (const [k, n] of c) if (!rec || n > rec.n) rec = { n, k, y: t.year }; }
    const ranked = [...by].sort((a, b) => b[1].length - a[1].length);
    if (ranked.length) { const [k, wks] = ranked[0], n = wks.length, tie = ranked[1] && ranked[1][1].length === n;
      if (n >= 2 && !tie) add({ k: key, lead: true, wk: Math.max(...wks), reach: true, rank: n + (rec && n >= rec.n ? 3 : 0), [key === "karoo" ? "p" : "mgr"]: k,
        ...(key === "karoo" ? {} : { html: `${link(k)} ${past} ${label} with ${count(n)} weeks${firstSeason ? "" : rec && rec.y === y && rec.k === k && n === rec.n ? `, the most in any season${then}` : rec && rec.y !== y && n >= rec.n - 1 ? `, ${n >= rec.n ? "tying" : "one short of"} the record of ${rec.n}` : ""}.` }),
        vp: `${past} ${label} with ${count(n)} weeks${firstSeason ? "" : rec && rec.y === y && rec.k === k && n === rec.n ? `, the most in any season${then}` : rec && rec.y !== y && n >= rec.n - 1 ? `, ${n >= rec.n ? "tying" : "one short of"} the record of ${rec.n}` : ""}` }); }
    for (const [k, wks] of by) for (const r of runsWk(wks)) if (r.length >= 2) add({ k: key, wk: r[r.length - 1], reach: r[r.length - 1] === (key === "karoo" ? lastNfl : lastWk), rank: r.length + 1, [key === "karoo" ? "p" : "mgr"]: k,
      ...(key === "karoo" ? {} : { html: `${link(k)} won ${label} ${r.length === 2 ? "back to back" : `${count(r.length)} weeks running`} (weeks ${r[0]}–${r[r.length - 1]}).` }),
      vp: `won ${label} ${r.length === 2 ? "back to back" : `${count(r.length)} weeks running`} (weeks ${r[0]}–${r[r.length - 1]})` }); };
  awardRuns("karoo", `<button class="mlink" data-go="aw-karoo">Karoo's Player of the Week</button>`, karooWeeks(s), (x) => x.p, (q) => pn(q.n));
  awardRuns("rayleigh", `<button class="mlink" data-go="aw-rayleigh">Rayleigh's Manager of the Week</button>`, mowWeeks(s), (x) => x.k, (k) => `<button class="mlink" data-go="mgr-${k}">${first(k)}</button>`);
  // The Bounty Board: who keeps beating his line, the biggest beat (this season and all-time), the most Seastoned
  const log = watchLog().filter((r) => r.started && r.s.year <= y), mine = log.filter((r) => r.s.year === y), by = new Map();
  for (const r of [...mine].reverse()) by.set(r.x.n, [...(by.get(r.x.n) || []), r]);
  const g5 = [...by].map(([n, rs]) => ({ n, rs, g: rs.filter((r) => r.gear5).length })).sort((a, b) => b.g - a.g);
  if (g5[0] && g5[0].g >= 2 && !(g5[1] && g5[1].g === g5[0].g)) add({ k: "gear5", p: P[slug(g5[0].n)], wk: Math.max(...g5[0].rs.map((r) => r.m.wk)), reach: true, rank: g5[0].g + 1,
    vp: `${s.done ? "went" : "has gone"} ${owLink("gear5")} ${count(g5[0].g)} times in ${count(g5[0].rs.length)} trips to ${owLink("bounty", "the Bounty Board")}, the most this season` });
  for (const { n, rs } of g5) { let run = 0, best = 0, end = null; for (const r of rs) { run = r.gear5 ? run + 1 : 0; if (run > best) { best = run; end = r; } }
    if (best >= 2) add({ k: "gear5run", p: P[slug(n)], wk: end.m.wk, reach: end === rs[rs.length - 1], rank: best + 1, vp: `cleared his ${owLink("gear5")} line on ${count(best)} straight board appearances` }); }
  const beat = (r) => r.pts - r.x.boomAt, bigAll = log.filter((r) => r.gear5).sort((a, b) => beat(b) - beat(a))[0], big = mine.filter((r) => r.gear5).sort((a, b) => beat(b) - beat(a))[0];
  if (big) add({ k: "beat", p: P[slug(big.x.n)], wk: big.m.wk, rank: big === bigAll ? 5 : 2,
    vp: `had the season's biggest ${owLink("gear5")}, ${f1(big.pts)} in week ${big.m.wk}, ${f1(beat(big))} past his ${big.x.boomAt}-point line${big === bigAll ? (then ? `, the most any pick had beaten his line${then}` : ", the most any pick has beaten his line") : bigAll ? ` (the record is ${f1(beat(bigAll))}, ${esc(bigAll.x.n)} in ${bigAll.s.year})` : ""}` });
  const sst = [...by].map(([n, rs]) => ({ n, c: rs.filter((r) => r.seastone).length })).sort((a, b) => b.c - a.c);
  if (sst[0] && sst[0].c >= 2 && !(sst[1] && sst[1].c === sst[0].c)) add({ k: "seastone", p: P[slug(sst[0].n)], wk: lastWk, rank: 1, vp: `${s.done ? "was" : "has been"} ${owLink("seastone")} ${count(sst[0].c)} times, the most this season` });
  // Team streaks, by franchise across seasons (Emily's nine straight losses ran from 2024 into 2025), against the longest ever
  const games = D.seasons.filter((t) => t.year <= y).flatMap((t) => t.matchups.filter((m) => m.a && m.win !== null && !m.live).map((m) => ({ t, m }))).sort((a, b) => a.t.year - b.t.year || a.m.wk - b.m.wk);
  const streaks = []; const cur = {};
  for (const { t, m } of games) for (const id of [m.h, m.a]) { const r = m.win === 0 ? "T" : m.win === id ? "W" : "L", c = cur[id];
    if (c && c.r === r) { c.n++; c.end = { t, m }; } else { if (c) streaks.push(c); cur[id] = { id, r, n: 1, start: { t, m }, end: { t, m } }; } }
  streaks.push(...Object.values(cur));
  // Every streak that reached this season: the longest each team had (5+, or 4+ still going), against the record before it
  const at = (e) => e.t.year * 100 + e.m.wk, recOf = (r, c) => Math.max(0, ...streaks.filter((x) => x !== c && x.r === r && at(x.end) <= at(c.end)).map((x) => x.n));
  const mineS = streaks.filter((c) => c.end.t === s && c.r !== "T"), keep = new Map();
  for (const c of mineS) { const k = `${c.id}${c.r}`, o = keep.get(k); if (!o || c.n > o.n) keep.set(k, c); }
  for (const c of keep.values()) { const live = !s.done && Object.values(cur).includes(c); if (c.n < (live ? 4 : 5)) continue;
    // A streak carried over from last season that ended early this one is old news, unless it set or tied a record
    if (!live && c.start.t !== s && c.n < recOf(c.r, c)) continue;
    const rec = recOf(c.r, c), word = c.r === "W" ? "won" : "lost", kind = c.r === "W" ? "winning" : "losing";
    const span = c.start.t === s ? (live ? `since week ${c.start.m.wk}` : `weeks ${c.start.m.wk}–${c.end.m.wk}`) : `from week ${c.start.m.wk} of ${c.start.t.year}${live ? "" : ` to week ${c.end.m.wk}`}`;
    const note = firstSeason ? "" : c.n > rec ? `, the longest ${kind} streak in league history${then}` : c.n === rec ? `, tied for the longest ${kind} streak in league history${then}` : live && c.n === rec - 1 ? `, one short of the league record of ${rec}` : "";
    add({ k: "streak", ids: [c.id], wk: c.end.m.wk, reach: live, rank: c.n - 2 + (note && c.n >= rec ? 4 : 0),
      html: `${tm(c.id, c.end.m.wk)} ${live ? "have " : ""}${word} ${count(c.n)} straight (${span})${note}.` }); }
  // Best and worst regular-season records: this season against every other
  const regRec = (t) => { const g = t.played.filter((m) => m.wk <= t.regWeeks && m.a); return t.teams.map((x) => { const mine = g.filter((m) => m.h === x.id || m.a === x.id), w = mine.filter((m) => m.win === x.id).length; return { x, w, l: mine.length - w, n: mine.length, pct: mine.length ? w / mine.length : 0 }; }); };
  const others = D.seasons.filter((t) => before(t.year) && t.played).flatMap((t) => regRec(t).filter((r) => r.n).map((r) => ({ ...r, y: t.year, t }))), mineR = regRec(s).filter((r) => r.n);
  const bestO = others.sort((a, b) => b.pct - a.pct)[0], fewO = [...others].sort((a, b) => a.w - b.w)[0], left = s.done ? 0 : Math.max(0, s.regWeeks - Math.max(0, ...s.played.filter((m) => m.wk <= s.regWeeks).map((m) => m.wk)));
  const topR = [...mineR].sort((a, b) => b.pct - a.pct)[0], lowR = [...mineR].sort((a, b) => a.w - b.w)[0];
  if (bestO && topR && (topR.w + left) / (topR.n + left) > bestO.pct) add({ k: "bestrec", ids: [topR.x.id], wk: lastWk, reach: left > 0, rank: 4,
    html: `${tm(topR.x.id, s.regWeeks)} ${left ? `can finish ${topR.w + left}–${topR.l}, which would beat` : topR.pct > bestO.pct ? "beat" : "matched"} the best regular-season record in league history${then} (${bestO.w}–${bestO.l}, ${esc(nameAt(bestO.x, bestO.t.regWeeks))} in ${bestO.y}).` });
  if (fewO && lowR && lowR.w <= fewO.w) add({ k: "fewwins", ids: [lowR.x.id], wk: lastWk, reach: left > 0, rank: 3,
    html: `${tm(lowR.x.id, s.regWeeks)} ${left ? `have ${count(lowR.w)} wins with ${count(left)} games left; the fewest in a regular season is ${count(fewO.w)}` : `finished with ${count(lowR.w)} wins, ${lowR.w < fewO.w ? "the fewest" : "tied for the fewest"} in a regular season${then}`} (${esc(nameAt(fewO.x, fewO.t.regWeeks))}, ${fewO.w}–${fewO.l} in ${fewO.y}).` });
  // Player records: the most points by a position in a season (playoffs count) and in one game
  for (const pos of Object.keys(POS_NAME)) {
    const tot = (q, yy) => sum(fin(q, yy), (w) => w.pts), cand = PL.filter((q) => q.pos === pos);
    const lead = cand.map((q) => ({ q, v: tot(q, y), n: fin(q, y).length })).sort((a, b) => b.v - a.v)[0];
    const prev = cand.flatMap((q) => q.years.filter(before).map((yy) => ({ q, yy, v: tot(q, yy) }))).sort((a, b) => b.v - a.v)[0];
    if (lead && prev && lead.n) { const ppg = lead.v / lead.n, need = prev.v - lead.v;
      if (need < 0) add({ k: "seasonrec", p: lead.q, wk: lastWk, rank: 6, vp: `${s.done ? "scored" : "has"} ${f1(lead.v)} points, the most by a ${POS_NAME[pos]} in a season${s.done ? then : " so far"}, past ${prev.q === lead.q ? "his own" : `${esc(prev.q.n)}'s`} ${f1(prev.v)} in ${prev.yy}` });
      else if (!s.done && need <= ppg * 4) add({ k: "seasonrec", p: lead.q, wk: lastWk, reach: true, rank: 4, vp: `has ${f1(lead.v)} points, ${f1(need)} short of the ${POS_NAME[pos]} season record (${esc(prev.q.n)}, ${f1(prev.v)} in ${prev.yy}) at ${f1(ppg)} a start, with the playoffs still to count` }); }
    const g = gameRecords(pos).pos.find((x) => x.w.y <= y);
    if (g && g.w.y === y && !firstSeason) add({ k: "gamerec", p: g.p, wk: g.w.wk, rank: 6, vp: `put up ${f1(g.pts)} in week ${g.w.wk}, ${then ? `the most a ${POS_NAME[pos]} had scored in a BFL game${gameRecords(pos).pos[0] === g ? ", a record that still stands" : then}` : `the most a ${POS_NAME[pos]} has scored in a BFL game`}` });
  }
  // Career milestones every 500 points as a starter: passed this season, or within one good game
  for (const q of PL) { const ms = careerMilestones(q).filter((x) => x.y === y);
    for (const x of ms) if (x.n >= 1000) add({ k: "milestone", p: q, wk: x.wk, rank: x.n / 500, vp: `passed ${x.n.toLocaleString()} career points as a starter in week ${x.wk}${x.n === 2000 ? `, enough for <button class="mlink" data-go="laughtale">Laugh Tale</button>` : ""}` });
    if (s.done || !lastOnRoster(q)) continue;
    const tot = sum(q.weeks.filter((w) => w.start && w.fin), (w) => w.pts), next = Math.floor(tot / 500) * 500 + 500, ws = fin(q, y);
    if (ws.length && next - tot <= Math.max(10, 1.5 * sum(ws, (w) => w.pts) / ws.length)) add({ k: "milestone", p: q, wk: lastWk, reach: true, rank: next / 500 - 0.5,
      vp: `is ${f1(next - tot)} points from ${next.toLocaleString()} career points as a starter${next === 2000 ? `, the mark for <button class="mlink" data-go="laughtale">Laugh Tale</button>` : ""}` }); }
  return (SNOTES[y] = out.sort((a, b) => b.rank - a.rank));
}
// One player's notes as prose: his name (or "He") once, two phrases to a sentence, then "also" (no list, no repeats)
const NOTE_ORDER = ["hot", "seasonrec", "gamerec", "karoo", "beat", "gear5", "gear5run", "seastone", "milestone"];
const notesProse = (notes, subj, pro) => { const vps = [...notes].sort((a, b) => NOTE_ORDER.indexOf(a.k) - NOTE_ORDER.indexOf(b.k)).map((x) => x.vp).filter(Boolean); if (!vps.length) return "";
  // "He also has scored" reads wrong: the also goes after a helping verb
  const also = (v) => v.replace(/^(has|is|was) /, "$1 also ").replace(/^(?!has also|is also|was also)/, "also ");
  // Phrases with commas of their own get a comma before the "and", so the two read as two
  const two = (a) => (a.length < 2 ? a[0] : `${a[0]}${/,/.test(a[0]) ? "," : ""} and ${a[1]}`);
  const out = [`${subj} ${two(vps.slice(0, 2))}.`]; for (let i = 2; i < vps.length; i += 2) out.push(`${pro} ${two([also(vps[i]), ...vps.slice(i + 1, i + 2)])}.`); return out.join(" "); };
// The notes as facts for the writers (news.js): plain text, newest first, what can still happen marked
const notesFacts = (y) => seasonNotes(S[y]).map((n) => ({ note: n.text, week: n.wk, new_this_week: n.fresh || undefined, still_in_play: n.reach || undefined }));

// Is he on a league roster right now? (in a lineup, starting or bench, in the newest week of the newest season)
const lastOnRoster = (p) => { const s = S[lastYear]; if (!s) return false; const wk = Math.max(0, ...Object.keys(s.lineups).map(Number)); return Object.values(s.lineups[wk] || {}).some((L) => L.some((e) => sameName(e.n, p.n))); };
// The player's photo for his page's infobox, Muse-style (Sonny asked for it, player pages only): his ESPN headshot
// (D.espnIds from build.js) with a light cartoon look (a few flat tones, an inked outline), and the jersey in it recolored
// to his BFL team's color, keeping the photo's folds and shading (ESPN frames every headshot the same, so the jersey is
// always the bottom of the frame; the neckline is cut out so skin stays as it is), with the team's abbreviation as a
// chest patch and the league flag over the NFL shield on the collar. A free agent's jersey goes Impel Down gray; a D/ST shows its NFL team's logo; no headshot, no picture
const rgbOf = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)]; };
function playerToon(p) {
  const s = S[lastYear], wk = s ? Math.max(0, ...Object.keys(s.lineups).map(Number)) : 0;
  let t = null; if (s) { const L = s.lineups[wk] || {}; for (const id in L) if (L[id].some((e) => sameName(e.n, p.n))) t = s.byId[id]; }
  const h = t ? hue[mgrAt(t, wk)] ?? 210 : 0, sat = t ? 60 : 0, id = "pc" + p.k.replace(/[^a-z0-9]/g, "");
  const bg = t ? `hsl(${h} 55% 45%)` : "#8a8a8a";
  if (p.pos === "D/ST") return p.pro ? `<svg class="toon" data-zoom="p:${p.k}" viewBox="0 0 350 254" role="img" aria-label="${esc(p.n)}"><defs><radialGradient id="${id}g" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="${bg}" stop-opacity=".45"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></radialGradient></defs><rect width="350" height="254" fill="url(#${id}g)"/><image href="https://a.espncdn.com/i/teamlogos/nfl/500/${esc(p.pro.toLowerCase())}.png" x="85" y="37" width="180" height="180" onerror="this.closest('.ibimg').remove()"/></svg>` : "";
  const eid = (D.espnIds || {})[p.n] || (p.names || []).map((n) => (D.espnIds || {})[n]).find(Boolean);
  if (!eid) return "";
  // The team color as a ramp from shadow to highlight, so the photo's shading carries into the new color
  const [d, m, l] = [rgbOf(h, sat, 22), rgbOf(h, sat, 44), rgbOf(h, sat, 78)], tv = (i) => `${(d[i] * 0.7 + m[i] * 0.3).toFixed(3)} ${m[i].toFixed(3)} ${l[i].toFixed(3)}`;
  const label = t ? esc(String(t.abbrev || "BFL").slice(0, 4)) : "FA";
  const src = `https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${eid}.png&amp;w=350&amp;h=254`;
  return `<svg class="toon" data-zoom="p:${p.k}" viewBox="0 0 350 254" role="img" aria-label="${esc(p.n)} in ${t ? `${esc(t.name)} colors` : "Impel Down gray (a free agent)"}"><defs>
    <radialGradient id="${id}g" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="${bg}" stop-opacity=".38"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></radialGradient>
    <filter id="${id}f" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0.5" result="soft"/><feColorMatrix in="soft" type="saturate" values="1.25" result="sat"/>
      <feComponentTransfer in="sat" result="flat"><feFuncR type="discrete" tableValues="0.08 0.28 0.46 0.62 0.78 0.92"/><feFuncG type="discrete" tableValues="0.08 0.28 0.46 0.62 0.78 0.92"/><feFuncB type="discrete" tableValues="0.08 0.28 0.46 0.62 0.78 0.92"/></feComponentTransfer>
      <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="fat"/><feFlood flood-color="#1b1208"/><feComposite in2="fat" operator="in" result="line"/><feMerge><feMergeNode in="line"/><feMergeNode in="flat"/></feMerge></filter>
    <filter id="${id}t" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="table" tableValues="${tv(0)}"/><feFuncG type="table" tableValues="${tv(1)}"/><feFuncB type="table" tableValues="${tv(2)}"/></feComponentTransfer></filter>
    <filter id="${id}b"><feGaussianBlur stdDeviation="1.5"/></filter>
    <mask id="${id}m"><path d="M0 254V200L110 172L130 176L175 230L220 176L240 172L350 200V254Z" fill="#fff" filter="url(#${id}b)"/></mask></defs>
    <rect width="350" height="254" fill="url(#${id}g)"/>
    <g class="pcface"><image href="${src}" width="350" height="254" filter="url(#${id}f)" onerror="this.closest('.ibimg').remove()"/>
    <image href="${src}" width="350" height="254" filter="url(#${id}t)" mask="url(#${id}m)"/>
    ${lgCloth(156, 228, 38, 24, 1.5)}${lgEmblem(175, 240.5, 0.23)}
    <g transform="translate(262 222) rotate(-4)"><rect x="-24" y="-11" width="48" height="22" rx="4" fill="${t ? `hsl(${h} 45% 92%)` : "#eee"}" stroke="#1b1208" stroke-width="2"/><text y="5.5" text-anchor="middle" font-size="${label.length > 3 ? 13 : 15}" font-weight="900" fill="${t ? `hsl(${h} 55% 26%)` : "#333"}" font-family="var(--f-score)">${label}</text></g></g></svg>`;
}
const toonCaption = (p) => { const s = S[lastYear], wk = s ? Math.max(0, ...Object.keys(s.lineups).map(Number)) : 0; let t = null;
  if (s) { const L = s.lineups[wk] || {}; for (const id in L) if (L[id].some((e) => sameName(e.n, p.n))) t = s.byId[id]; }
  return t ? `In ${esc(t.name)} colors, ${lastYear}` : "Not on a BFL roster"; };
function wikiHtml(p, best) {
  const nfl = NFL_TEAMS[p.pro], rings = ringsOf(p), aw = awardsOf(p);
  const tm = (t, y, wk) => `<b>${esc(nameAt(t, wk || 1))}</b> (${mgrName(mgrAt(t, wk || 1))})`;
  // Lead paragraph
  // NFL status from ESPN's current player pool (see build.js): on a team, a free agent, or retired
  const st = (D.nflStatus || {})[p.n] || "", nowTeam = st.startsWith("t:") ? NFL_TEAMS[st.slice(2)] : null, posN = POS_NAME[p.pos] || esc(p.pos);
  const art = (w) => (/^[aeiou]/.test(w) ? "an" : "a");
  const role = p.pos === "D/ST" ? `the ${nfl ? esc(nfl) : esc(p.pro)} defense`
    : st === "r" ? `a former NFL ${posN}${nfl ? ` who last played for the ${esc(nfl)}` : ""}`
    : st === "f" ? `a free-agent ${posN}${nfl ? `, last with the ${esc(nfl)}` : ""}`
    : `${art(posN)} ${posN}${nowTeam || nfl ? ` for the ${esc(nowTeam || nfl)}` : ""}`;
  const grouped = Object.values(aw.reduce((o, a) => { (o[a.k] = o[a.k] || { ...a, ys: [] }).ys.push(a.y); return o; }, {}));
  const SHAME = { ace: "the league's most costly donut", buggy: "the season's biggest bust", kuro: "the season's costliest miss" };
  const won = grouped.filter((a) => !SHAME[a.k]).map((a) => `${theAw(a.k)} award (${yrs(a.ys)})`);
  const honors = [...rings.map((r) => `won <button class="mlink" data-go="bowl-${r.y}">Buckaroo Bowl ${roman(r.n)}</button> with the ${esc(r.team)}`), ...(won.length ? [`took home ${andList(won)}`] : [])];
  const it = p.pos === "D/ST", He = it ? "It" : "He";
  const shame = grouped.filter((a) => SHAME[a.k]);
  const span = p.years.length > 1 && p.years[p.years.length - 1] - p.years[0] === p.years.length - 1 ? `from ${p.years[0]} to ${p.years[p.years.length - 1]}` : `in ${yrs(p.years)}`;
  const mgrs = andList(p.mgrs.map((k) => `<button class="mlink" data-go="mgr-${k}">${mgrName(k)}</button>`));
  let lead = `<p><b>${esc(p.n)}</b> is ${role}. ${He} ${lastOnRoster(p) ? "has been" : "was"} on a Buckaroo Football League roster ${span}${p.mgrs.length ? `, playing for ${mgrs}` : ""}${p.starts ? ` and scoring ${f1(p.ptsS)} points in ${p.starts} start${p.starts === 1 ? "" : "s"}` : ""}.</p>`;
  if (honors.length || shame.length) lead += `<p>${honors.length ? `${He} ${andList(honors)}.` : ""}${shame.map((a) => ` ${He} also owns ${a.e} ${awLink(a.k)}, ${SHAME[a.k]}, for ${yrs(a.ys)}.`).join("")}</p>`;
  // BFL career, one section per season, told as prose
  const pageRef = refMaker();
  const career = [...p.years].map((y) => `<h4><button class="mlink" data-go="${y}">${y}</button>${S[y] && !S[y].done ? ` <span class="muted" style="font-weight:500">(in progress)</span>` : ""}</h4><p>${seasonStory(p, y, pageRef)}</p>`).join("");
  // Infobox
  // Fantasy shorthand: 6.09 is round 6, 9th pick of the round; the full pick shows on hover
  const drafted = p.ev.filter((e) => e.type === "draft").map((e) => `${e.y}: <span title="Round ${e.rd}, pick ${e.rp} (${ordinal(e.o)} overall)">${e.rd}.${String(e.rp).padStart(2, "0")}</span> · ${esc(nameAt(e.t, 1))}`);
  const row = (k, v) => (v ? `<tr><th>${k}</th><td>${v}</td></tr>` : "");
  const info = `<aside class="infobox box"><div class="ibhead">${esc(p.n)}</div>${((x) => (x ? `<div class="ibimg">${x}<div class="ibcap">${toonCaption(p)}</div></div>` : ""))(playerToon(p))}<div class="ibsub">${posTag(p.pos)} ${nfl ? esc(nfl) : esc(p.pro)}</div><table>
    ${row("NFL status", st === "r" ? "Retired" : st === "f" ? "Free agent" : nowTeam ? esc(nowTeam) : "")}
    ${row("BFL seasons", yrs(p.years))}
    ${row("Managers", p.mgrs.map((k) => `<span class="ibm">${mbadge(k, 1)} <button class="mlink" data-go="mgr-${k}">${mgrName(k)}</button></span>`).join(""))}
    ${row("Drafted", drafted.join("<br>") || "Undrafted")}
    ${((b) => (b ? row("Bounty", `<b>${berry(b)}</b> <button class="mlink" data-go="ow-bounty">📜</button>`) : ""))(bountyOf(p.n))}
    ${((k) => (k.length ? row(`🦆 ${awLink("karoo", "Karoo's POTW")}`, `${k.length}× <small class="muted">(${k.map((x) => `${x.y} wk ${x.mp}`).join(", ")})</small>`) : ""))(D.seasons.flatMap((z) => karooWeeks(z).filter((x) => x.p === p).map((x) => ({ ...x, y: z.year }))))}
    ${rings.length || aw.length ? `<tr><th colspan="2" class="ibsec">Honors</th></tr><tr><td colspan="2">${rings.map((r) => `<div class="ibh gold">🏆 <button class="mlink" data-go="bowl-${r.y}">Buckaroo Bowl ${roman(r.n)}</button> Champion <span class="muted">(${esc(r.team)})</span></div>`).join("")}${grouped.map((a) => `<div class="ibh${SHAME[a.k] ? " l" : ""}">${a.e} ${awLink(a.k)} <span class="muted">${yrs(a.ys)}</span></div>`).join("")}</td></tr>` : ""}
    <tr><th colspan="2" class="ibsec">BFL career</th></tr>
    ${row("Starts", p.starts)}
    ${row("Points as a starter", f1(p.ptsS))}
    ${row("Per start", p.starts ? f1(p.ptsS / p.starts) : "")}
    ${row("Best game", best ? `${f1(best.pts)} <span class="muted">(${best.y} wk ${best.wk})</span>` : "")}
    ${row("Bench points", p.benched ? `${f1(p.ptsB)} <span class="muted">(${p.benched} wks)</span>` : "")}
    ${row("Moves", `${p.drafts} drafted · ${p.adds} pickup${p.adds === 1 ? "" : "s"} · ${p.drops} drop${p.drops === 1 ? "" : "s"} · ${p.trades} trade${p.trades === 1 ? "" : "s"}`)}
    ${ltBlock(`p-${p.k}`)}
  </table></aside>`;
  return `<div class="wiki"><article class="wikimain">${lead}${info.replace('class="infobox box"', 'class="infobox box ibm-only"').replace(/(id="|url\(#)(pc[a-z0-9]+)/g, "$1$2m")}<h3 class="wikisub">BFL Career</h3>${career}${grouped.length || rings.length ? `<h3 class="wikisub">Trophy Case</h3>${trophyCase([...rings.map((r) => ({ ring: r.y })), ...grouped])}` : ""}</article>${info.replace('class="infobox box"', 'class="infobox box ibd-only"')}</div>`;
}

// ---------- Player article tables ----------
// Season points as a starter by position, for position ranks ("RB3"), finished games, postseason included
const POSRK = {};
const posRankOf = (p, y) => { const k = `${p.pos}|${y}`; if (!POSRK[k]) { POSRK[k] = new Map(); PL.filter((q) => q.pos === p.pos).map((q) => [q, sum(q.weeks.filter((w) => w.y === y && w.start && w.fin), (w) => w.pts)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).forEach(([q], i) => POSRK[k].set(q, i + 1)); } return POSRK[k].get(p); };
const isPost = (w) => { const s = S[w.y]; return s && (s.sp2mp[w.wk] ?? w.wk) > s.regWeeks; };
// Career statistics like a pro's: regular season and postseason tables by year, with totals; a season he won an award is shaded
function wtPlayerStats(p) {
  const aw = awardsOf(p), honored = (y) => aw.filter((a) => a.y === y && !["buggy", "ace", "foxy", "brook"].includes(a.k));
  const kar = D.seasons.flatMap((z) => karooWeeks(z).filter((x) => x.p === p).map((x) => ({ ...x, y: z.year })));
  const table = (post) => {
    let T = { wk: 0, gs: 0, pts: 0, hi: 0, bn: 0, b20: 0, kw: 0 };
    const rows = p.years.map((y) => { const ws = p.weeks.filter((w) => w.y === y && w.fin && isPost(w) === post), st = ws.filter((w) => w.start), bn = ws.filter((w) => w.slot === "BN");
      if (!ws.length) return "";
      const pts = sum(st, (w) => w.pts), hi = st.length ? Math.max(...st.map((w) => w.pts)) : 0, b20 = st.filter((w) => w.pts >= 20).length, kw = post ? 0 : kar.filter((x) => x.y === y).length, teams = [...new Set(ws.map((w) => w.t))];
      T = { wk: T.wk + ws.length, gs: T.gs + st.length, pts: T.pts + pts, hi: Math.max(T.hi, hi), bn: T.bn + sum(bn, (w) => w.pts), b20: T.b20 + b20, kw: T.kw + kw };
      const h = honored(y), rk = !post && posRankOf(p, y);
      return `<tr class="${h.length && !post ? "G" : ""}"><td>${go_(`${y}`, y)}</td><td>${teams.map((t) => `${badge(t, 1)}${esc(t.abbrev || t.name)}`).join(" ")}</td><td class="n">${ws.length}</td><td class="n">${st.length}</td><td class="n">${f1(pts)}</td><td class="n">${st.length ? f1(pts / st.length) : "–"}</td><td class="n">${st.length ? f1(hi) : "–"}</td><td class="n">${b20}</td><td class="n">${f1(sum(bn, (w) => w.pts))}</td>${post ? "" : `<td class="n">${kw || "–"}</td><td class="n">${rk ? `${esc(p.pos)}${rk}` : "–"}</td><td class="wrap">${h.map((a) => `${a.e} ${awLink(a.k, a.nm)}`).join(" ")}</td>`}</tr>`; }).join("");
    if (!rows) return "";
    return wt(`<tr><th>Year</th><th>Team</th><th title="Weeks in a lineup during a game">Wks</th><th title="Games started">GS</th><th>Pts</th><th>Avg</th><th>High</th><th title="Starts of 20+ points">20+</th><th>Bench</th>${post ? "" : `<th title="Weeks as Karoo's Player of the Week">🦆</th><th title="Points as a starter, ranked at his position that season">Rank</th><th>Awards</th>`}</tr>`,
      rows + `<tr class="tot"><td colspan="2">Career</td><td class="n">${T.wk}</td><td class="n">${T.gs}</td><td class="n">${f1(T.pts)}</td><td class="n">${T.gs ? f1(T.pts / T.gs) : "–"}</td><td class="n">${T.gs ? f1(T.hi) : "–"}</td><td class="n">${T.b20}</td><td class="n">${f1(T.bn)}</td>${post ? "" : `<td class="n">${T.kw || "–"}</td><td></td><td></td>`}</tr>`, { cap: post ? "Postseason" : "Regular season" });
  };
  const reg = table(false), post = table(true);
  return reg || post ? `${reg}${reg ? wtLeg([["G", "Won a player award that season"]]) : ""}${post}` : "";
}
// Every postseason start, like a player's playoff game log
function wtPlayerPost(p) {
  const rows = p.weeks.filter((w) => w.fin && isPost(w)).sort((a, b) => a.y - b.y || a.wk - b.wk).map((w) => { const s = S[w.y], mp = s.sp2mp[w.wk] ?? w.wk, m = s.matchups.find((x) => x.wk === mp && (x.h === w.t.id || x.a === w.t.id));
    if (!m || !m.a) return ""; const st = playoffStage(s, m) || { name: "Postseason" }, o = s.byId[m.h === w.t.id ? m.a : m.h], won = m.win === w.t.id;
    const res = m.win === null ? "" : won ? "W" : m.win === 0 ? "T" : "L", mine = m.h === w.t.id;
    return `<tr class="${st.kind === "bowl" && won ? "G" : ""}"><td>${go_(`${w.y}`, w.y)}</td>`
      + `<td>${st.kind === "bowl" || st.kind === "bum" ? gameLink(st.kind, w.y, st.name) : esc(st.name)}${s.spans(mp).length > 1 ? ` <small class="muted">wk ${w.wk}</small>` : ""}</td>`
      + `<td>${badge(w.t, 1)}${esc(nameAt(w.t, mp))}</td><td>${badge(o, 1)}${esc(nameAt(o, mp))}</td><td class="c">${esc(w.slot)}</td><td class="n ${w.start ? "" : "lo"}">${f1(w.pts)}</td>`
      + `<td class="c ${res}">${res} <span class="num">${scoreStr(mine ? m.hp : m.ap, mine ? m.ap : m.hp)}</span></td></tr>`; }).join("");
  return wt(`<tr><th>Year</th><th>Round</th><th>Team</th><th>Opponent</th><th>Slot</th><th>Pts</th><th>Result</th></tr>`, rows, { note: "Bench (BN) points don't count toward the score." });
}
// Career highs and records, like a pro's records section
function wtPlayerHighs(p) {
  const st = p.weeks.filter((w) => w.start && w.fin); if (!st.length) return "";
  const at = (w) => `${go_(`${w.y}`, w.y)} wk ${w.wk} for ${esc(nameAt(w.t, S[w.y].sp2mp[w.wk] ?? w.wk))}`;
  const best = [...st].sort((a, b) => b.pts - a.pts)[0], worst = [...st].sort((a, b) => a.pts - b.pts)[0], vsProj = st.filter((w) => w.proj != null).sort((a, b) => (b.pts - b.proj) - (a.pts - a.proj))[0];
  const seasons = p.years.map((y) => ({ y, v: sum(st.filter((w) => w.y === y), (w) => w.pts), n: st.filter((w) => w.y === y).length })).filter((x) => x.n);
  const bs = [...seasons].sort((a, b) => b.v - a.v)[0];
  // His longest run of 20+ point starts
  let run = 0, top = 0, from = null, tf = null; for (const w of [...st].sort((a, b) => a.y - b.y || a.wk - b.wk)) { if (w.pts >= 20) { if (!run) from = w; run++; if (run > top) { top = run; tf = [from, w]; } } else run = 0; }
  const recs = gameRecords(p.pos), allRk = recs.pos.findIndex((x) => x.p === p && x.w === best) + 1;
  const ms = careerMilestones(p), R = (lab, v, c) => `<tr><th class="rh">${lab}</th><td class="n">${v}</td><td>${c}</td></tr>`;
  return wt(`<tr><th>Career high</th><th>Mark</th><th>When</th></tr>`, [R("Most points in a game", f1(best.pts), `${at(best)}${allRk && allRk <= 10 ? ` <span class="pill gold">${ordinal(allRk)} most by a ${esc(p.pos)} in BFL history</span>` : ""}`),
    bs && R("Most points in a season", f1(bs.v), `${go_(`${bs.y}`, bs.y)}, ${bs.n} starts`), vsProj && R("Biggest beat of his projection", `+${f1(vsProj.pts - vsProj.proj)}`, `${f1(vsProj.pts)} on ${f1(vsProj.proj)}, ${at(vsProj)}`),
    top >= 2 && R("Straight 20-point starts", top, `${tf[0].y} wk ${tf[0].wk} to ${tf[1].y} wk ${tf[1].wk}`), R("Fewest points in a start", f1(worst.pts), at(worst)),
    ...ms.map((m) => R(`${fmtN(m.n, 0)} career points`, "✓", `${go_(`${m.y}`, m.y)} wk ${m.wk}`))].filter(Boolean).join(""), { note: "As a starter, in finished games, postseason included." });
}
// GLSN's stories that mention him, as a wiki article's References at the foot of the page (Sonny found them too front and center mid-article)
function playerRefs(p) {
  const refs = ALL_NEWS.filter((a) => a.type !== "live" && a.type !== "profile" && (p.names || [p.n]).some((n) => JSON.stringify([a.title, a.dek, a.body]).includes(n))).sort((a, b) => b.year - a.year || (b.wk || 0) - (a.wk || 0));
  if (!refs.length) return "";
  const by = (a) => { const w = bylineOf(a); return w ? `${esc(w.name)}. ` : ""; };
  return `<h3 class="wikisub">References</h3><ol class="wikirefs reflist">${refs.slice(0, 30).map((a) => `<li>${by(a)}<a class="mlink" href="#news-${a.id}" data-go="news-${a.id}">“${esc(a.title)}”</a>. <i>GLSN</i>. ${newsWhen(a)}.</li>`).join("")}</ol>${refs.length > 30 ? `<p class="note">And ${refs.length - 30} more GLSN stories.</p>` : ""}`;
}
function playerView() {
  const p = P[state.pk];
  const icon = { draft: "Draft", add: "Pickup", drop: "Drop", trade: "Trade" };
  const byM = p.mgrs.map((k) => { const ws = p.weeks.filter((w) => w.mgr === k); const st = ws.filter((w) => w.start); const best = [...st].sort((a, b) => b.pts - a.pts)[0];
    return `<tr><td>${mbadge(k, 1)} ${mgrL(k)}</td><td class="num">${[...new Set(ws.map((w) => w.y))].join(", ") || `<span class="muted" style="font-family:var(--f-body)">Passed through in a trade</span>`}</td><td class="n">${ws.length}</td><td class="n">${st.length}</td><td class="n">${f1(sum(st, (w) => w.pts))}</td><td class="n">${f1(sum(ws.filter((w) => w.slot === "BN"), (w) => w.pts))}</td><td class="n">${best ? `${f1(best.pts)} <span class="muted">${best.y} wk ${best.wk}</span>` : "—"}</td></tr>`; }).join("");
  const timeline = p.ev.map((e) => `<tr><td class="num">${e.y}</td><td class="num muted">${e.lab}</td><td><span class="pill ${e.type === "add" ? "w" : e.type === "drop" ? "l" : e.type === "trade" ? "gold" : ""}">${icon[e.type]}</span></td><td>${tmCell(e.t, Math.ceil(e.wk) || 1)} <span class="muted">(${esc(D.managers[e.mgr].first)})</span></td><td>${esc(e.txt)}</td></tr>`).join("");
  const weeks = [...p.weeks].sort((a, b) => b.y - a.y || b.wk - a.wk);
  const best = [...p.weeks].filter((w) => w.start).sort((a, b) => b.pts - a.pts)[0];
  return `<div class="vhead"><div><div class="eyebrow">${posTag(p.pos)}${esc(p.pro)} · in the league ${yrs(p.years)}</div><h2>${esc(p.n)}</h2></div>
    <button class="pill" data-go="players" style="border:0;cursor:pointer">← All players</button></div>
  ${wikiHtml(p, best)}
  ${((x) => (x ? `<h3 class="wikisub">Career Statistics</h3>${x}` : ""))(wtPlayerStats(p))}
  ${((x) => (x ? `<h3 class="wikisub">Postseason Games</h3>${x}` : ""))(wtPlayerPost(p))}
  ${((x) => (x ? `<h3 class="wikisub">Career Highs</h3>${x}` : ""))(wtPlayerHighs(p))}
  <h3 class="wikisub">Statistics</h3>
  <section><h3>With Each Manager</h3><div class="wtw"><table class="wt"><thead><tr><th>Manager</th><th>Seasons</th><th class="n">Wks Rostered</th><th class="n">Starts</th><th class="n">Pts Started</th><th class="n">Pts Benched</th><th class="n">Best Start</th></tr></thead><tbody>${byM}</tbody></table></div></section>
  <section><h3>Transaction History</h3>${timeline ? `<div class="wtw"><table class="wt"><thead><tr><th>Year</th><th>When</th><th>Move</th><th>Team</th><th>Details</th></tr></thead><tbody>${timeline}</tbody></table></div>` : `<p class="muted">No drafts, pickups, drops or trades on record.</p>`}</section>
  <section><h3>Week by Week</h3><div class="wtw"><table class="wt"><thead><tr><th>Year</th><th class="n">NFL Wk</th><th>Team</th><th>Slot</th><th class="n">Pts</th></tr></thead><tbody>
    ${weeks.map((w) => `<tr class="${w.start ? "" : "muted"}"><td class="num">${w.y}</td><td class="n">${w.wk}</td><td>${tmCell(w.t, S[w.y].sp2mp[w.wk] ?? w.wk)}</td><td class="num">${esc(w.slot)}</td><td class="n">${f1(w.pts)}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">Never in a lineup during a game week.</td></tr>`}
  </tbody></table></div><p class="note">Bench and IR weeks are dimmed. Only weeks that counted in a matchup are listed.</p></section>
  ${playerRefs(p)}
  ${leagueNav()}`;
}

// ---------- Overrated: starts measured against ESPN's projection that week ----------
const MIN_STARTS = 5;
// Every finished start that had a projection
const STARTS = PL.flatMap((p) => p.weeks.filter((w) => w.start && w.fin && w.proj != null).map((w) => ({ p, ...w, diff: w.pts - w.proj })));
function groupStarts(keyFn) {
  const g = {};
  for (const x of STARTS) { const k = keyFn(x); (g[k] = g[k] || []).push(x); }
  return Object.values(g).filter((a) => a.length >= MIN_STARTS).map((a) => ({
    p: a[0].p, t: a[0].t, y: a[0].y, n: a.length, mgrs: [...new Set(a.map((x) => x.mgr))],
    pts: sum(a, (x) => x.pts), proj: sum(a, (x) => x.proj), diff: sum(a, (x) => x.diff), avg: sum(a, (x) => x.diff) / a.length,
  }));
}
const sgn = (n, d = 1) => (n > 0 ? "+" : n < 0 ? "−" : "") + fmtN(Math.abs(n), d);

function overratedView() {
  const career = groupStarts((x) => x.p.k);
  const seasons = groupStarts((x) => `${x.p.k}|${x.y}|${x.t.id}`);
  const top = (arr, f) => [...arr].sort(f).slice(0, 25);
  const pw = (x) => `${posTag(x.p.pos)}${pn(x.p.n)}`;
  const avgLine = (x) => `${x.n} starts · ${f1(x.pts / x.n)} a week vs ${f1(x.proj / x.n)} projected`;
  const boards = [
    board("Most Overrated Players", top(career, (a, b) => a.avg - b.avg), (x) => `${sgn(x.avg)}/wk`, pw, (x) => `${avgLine(x)} · ${firsts(x.mgrs)}`),
    board("Most Overrated Seasons", top(seasons, (a, b) => a.diff - b.diff), (x) => sgn(x.diff), pw, (x) => `${x.y} ${esc(x.t.name)} · ${avgLine(x)}`),
    board("Biggest Single-Week Flops", top(STARTS, (a, b) => a.diff - b.diff), (x) => sgn(x.diff), pw, (x) => `Projected ${f1(x.proj)}, scored ${f1(x.pts)} · ${esc(x.t.name)} · ${x.y} wk ${x.wk}`),
    board("Most Underrated Players", top(career, (a, b) => b.avg - a.avg), (x) => `${sgn(x.avg)}/wk`, pw, (x) => `${avgLine(x)} · ${firsts(x.mgrs)}`),
  ].join("");

  // Biggest bums: each team's worst starters for one season
  const ys = years.filter((y) => S[y]);
  const y = ys.includes(+state.bumYear) ? +state.bumYear : ys[ys.length - 1];
  state.bumYear = y;
  const s = S[y];
  const teamRows = groupStarts((x) => `${x.p.k}|${x.y}|${x.t.id}`).filter((x) => x.y === y);
  const cards = s.standings.map((t) => {
    const bums = teamRows.filter((x) => x.t.id === t.id).sort((a, b) => a.avg - b.avg).slice(0, 3).filter((x) => x.avg < 0);
    return `<div class="box rec"><div class="k" style="display:flex;gap:8px;align-items:center">${badge(t, 1)}<span>${esc(t.name)} <span class="muted" style="font-weight:500">· ${mgrName(t.mgr)}</span></span></div>
      ${bums.length ? `<ol class="bums">${bums.map((x) => `<li><span>${pw(x)}<small class="ctx sub">${avgLine(x)}</small></span><span class="num l">${sgn(x.avg)}/wk</span></li>`).join("")}</ol>` : `<p class="ctx" style="margin:0">No starter with ${MIN_STARTS}+ starts fell short of his projections. Clean sheet.</p>`}</div>`;
  }).join("");

  return `<div class="vhead"><div><div class="eyebrow">All-Time</div><h2>Overrated</h2><p>Every start compared with ESPN's projection for that week. Minus means he scored less than ESPN expected. Players need at least ${MIN_STARTS} starts to qualify.</p></div></div>
  <div class="recs">${boards}</div>
  <section><div class="vhead" style="margin-bottom:14px"><div><h3 style="margin:0">Biggest Bums</h3><p>Each team's three worst starters for the season, by how far below projection they scored per start.</p></div>
    <div class="weekbar" style="margin:0">${[...ys].reverse().map((yy) => `<button data-bumyear="${yy}" aria-current="${yy === y}">${yy}</button>`).join("")}</div></div>
    <div class="recs">${cards}</div>
    <p class="note">${s.done ? "" : "Season in progress, so only players who already have " + MIN_STARTS + "+ starts show up. "}Live games aren't counted until they finish.</p></section>`;
}

