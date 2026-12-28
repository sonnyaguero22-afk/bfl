// ---------- Haki and the Four Emperors: lore from the numbers ----------
// Haki, three ratings per manager and season, each a percentile against every manager-season since 2023 (so 90 means
// better than 90% of them): Observation for lineup calls (starter points as a share of the best lineup he could have
// set), Armament for raw power (the share of the week's other teams his score beat), Conqueror's for the big moments
// (games decided by under 10, playoff games and Showdowns, with three .500 games added so 2-0 doesn't read as perfect)
const HAKI_KINDS = [["obs", "👁️", "Observation", "Lineup calls: starter points as a share of the best lineup he could have set"], ["arm", "🛡️", "Armament", "Raw power: the share of the week's other teams his score beat"], ["con", "👑", "Conqueror's", "The big moments: games decided by under 10, playoff games and Showdowns"]];
const hakiTier = (v) => (v >= 90 ? "Master" : v >= 75 ? "Advanced" : v >= 50 ? "Trained" : v >= 25 ? "Awakened" : "Dormant");
// The best lineup from a week's roster: each slot's position, then the flexes (FLEX takes RB/WR/TE; a superflex, OP, any of those or a QB)
function bestLineup(es) {
  const st = es.filter((e) => e.slot !== "BN" && e.slot !== "IR"), used = new Set(), FX = { FLEX: ["RB", "WR", "TE"], OP: ["QB", "RB", "WR", "TE"] };
  const take = (ok) => { const c = es.filter((e) => e.slot !== "IR" && !used.has(e) && ok(e)).sort((a, b) => (b.pts || 0) - (a.pts || 0))[0]; if (c) used.add(c); return c ? c.pts || 0 : 0; };
  let pts = 0;
  for (const sl of st.filter((e) => !FX[e.slot])) pts += take((e) => e.pos === sl.slot);
  for (const sl of st.filter((e) => FX[e.slot])) pts += take((e) => FX[sl.slot].includes(e.pos));
  return pts;
}
let HAKI = null;
function hakiAll() {
  if (HAKI) return HAKI;
  const raw = {}; // raw[year][k] = { obs: [actual, best], arm: [beat, of], con: [w, g] }
  for (const s of D.seasons) {
    const R = (raw[s.year] = {}), at = (k) => (R[k] = R[k] || { obs: [0, 0], arm: [0, 0], con: [0, 0], g: 0 });
    for (const m of s.played.filter((x) => x.a)) {
      const sps = s.spans(m.wk), single = sps.length === 1, all = single ? s.played.filter((x) => x.wk === m.wk && x.a).flatMap((x) => [x.hp, x.ap]) : null;
      const close = Math.abs(m.hp - m.ap) < 10 || (m.tier && m.tier !== "NONE") || m.showdown || ((s.showdowns || {})[`${m.wk}-${m.h}-${m.a}`]);
      for (const [id, me] of [[m.h, m.hp], [m.a, m.ap]]) { const k = mgrAt(s.byId[id], m.wk); if (!D.managers[k] || k === "nomanager") continue; const r = at(k); r.g++;
        for (const sp of sps) { const es = (s.lineups[sp] || {})[id] || []; r.obs[0] += sum(es.filter((e) => e.slot !== "BN" && e.slot !== "IR"), (e) => e.pts || 0); r.obs[1] += bestLineup(es); }
        if (all) { r.arm[0] += all.filter((p) => p < me).length + 0.5 * (all.filter((p) => p === me).length - 1); r.arm[1] += all.length - 1; }
        if (close) { r.con[1]++; if (m.win === id) r.con[0]++; else if (m.win === 0) r.con[0] += 0.5; } } }
  }
  const val = { obs: (r) => (r.obs[1] ? r.obs[0] / r.obs[1] : null), arm: (r) => (r.arm[1] ? r.arm[0] / r.arm[1] : null), con: (r) => (r.con[0] + 1.5) / (r.con[1] + 3) };
  const pool = Object.values(raw).flatMap((R) => Object.values(R)).filter((r) => r.g >= 4);
  const pctl = (key, v) => { const xs = pool.map(val[key]).filter((x) => x != null); return v == null || !xs.length ? null : Math.round((100 * (xs.filter((x) => x < v).length + 0.5 * xs.filter((x) => x === v).length)) / xs.length); };
  const out = {};
  for (const [y, R] of Object.entries(raw)) for (const [k, r] of Object.entries(R)) if (r.g) (out[y] = out[y] || {})[k] = { g: r.g, raw: { obs: val.obs(r), arm: val.arm(r), con: val.con(r), close: `${r.con[0]}-${r.con[1] - r.con[0]}` }, obs: pctl("obs", val.obs(r)), arm: pctl("arm", val.arm(r)), con: pctl("con", val.con(r)) };
  return (HAKI = out);
}
const hakiOf = (k, y) => (hakiAll()[y] || {})[k] || null;
// The Four Emperors: the four highest Laboon ratings among the latest season's managers, a crown you can lose any week
function emperors() {
  return Object.entries(ELO.hist).filter(([k, h]) => k !== "nomanager" && h[h.length - 1].y === lastYear).sort((a, b) => b[1][b[1].length - 1].r - a[1][a[1].length - 1].r).slice(0, 4).map(([k, h]) => ({ k, r: Math.round(h[h.length - 1].r) }));
}
const isEmperor = (k) => emperors().some((e) => e.k === k);
// A manager's Haki bars, for his page and the Managers page
const hakiBars = (h) => `<div class="haki">${HAKI_KINDS.map(([key, e, nm, why]) => { const v = h[key]; return `<div class="hk" title="${esc(why)}"><span>${e} ${nm}</span><span class="hkbar"><i style="width:${v ?? 0}%"></i></span><b class="num">${v ?? "–"}</b><small>${v == null ? "" : hakiTier(v)}</small></div>`; }).join("")}</div>`;
// The Grand Line's rankings: this season's Emperors and every manager's Haki
function grandLineBox() {
  const s = S[lastYear]; if (!s) return "";
  const em = emperors(), ks = Object.keys(hakiAll()[lastYear] || {}).sort((a, b) => (em.findIndex((e) => e.k === b) >= 0) - (em.findIndex((e) => e.k === a) >= 0) || (ELO.r[b] || 0) - (ELO.r[a] || 0));
  return `<section style="margin:0 0 24px"><div class="vhead" style="margin-bottom:10px"><div><h3 style="margin:0">The Grand Line, ${lastYear}</h3><p class="muted" style="margin:2px 0 0">The Four Emperors hold the top four Laboon ratings right now. Haki is a percentile against every manager-season since ${D.firstYear}.</p></div></div>
    <div class="box scroll"><table class="compact gltable"><thead><tr><th>Manager</th><th class="n">Laboon</th><th class="n" title="${esc(HAKI_KINDS[0][3])}">👁️ Obs.</th><th class="n" title="${esc(HAKI_KINDS[1][3])}">🛡️ Arm.</th><th class="n" title="${esc(HAKI_KINDS[2][3])}">👑 Conq.</th></tr></thead><tbody>
    ${ks.map((k) => { const h = hakiOf(k, lastYear), e = em.findIndex((x) => x.k === k); return `<tr><td><span class="glname">${mbadge(k, 1)} <button class="mlink" data-go="mgr-${k}">${esc(D.managers[k].first)}</button>${e >= 0 ? ` <span class="pill gold" title="One of the Four Emperors">👑 Emperor</span>` : ""}</span></td><td class="n">${Math.round(ELO.r[k] || 1500)}</td>${HAKI_KINDS.map(([key]) => `<td class="n">${h[key] ?? "–"}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div></section>`;
}
function managers() {
  const rows = PEOPLE.map((k) => ({ k, ...mgrStats(k) })).sort((a, b) => b.titles.length - a.titles.length || (b.w / (b.w + b.l || 1)) - (a.w / (a.w + a.l || 1)));
  return `<div class="vhead"><div><div class="eyebrow">All-Time</div><h2>Managers</h2><p>Career regular-season numbers across every loaded season.</p></div></div>
  ${grandLineBox()}
  <div class="mgrs">${rows.map((r) => `<button class="box mgr" data-go="mgr-${r.k}"><div class="top">${mbadge(r.k)}<span><b>${mgrName(r.k)}</b><small class="muted">${r.seasons.length} season${r.seasons.length === 1 ? "" : "s"} · now “${esc(r.seasons[r.seasons.length - 1].teams.find((t) => t.mgr === r.k).name)}”</small></span></div>
    <div class="nums"><div>Record<b>${r.w}-${r.l}${r.t ? "-" + r.t : ""}${hasKick(r.k) ? "*" : ""}</b></div><div>Win %<b>${pct(r.w, r.l, r.t)}</b></div><div>Pts/Gm<b>${f1(r.ppg)}</b></div></div>
    <div class="rings">${r.titles.length ? "🏆".repeat(r.titles.length) + " " + r.titles.join(", ") : `<span class="muted" style="font-weight:400">No titles yet</span>`}</div><div class="treas">💰 ${berry((treasuries()[r.k] || { total: 0 }).total, 1)} <span class="muted">Bounty</span></div></button>`).join("")}</div>
  <p class="note">💰 Bounty, in berries since ${D.firstYear}: ${berry(TREASURE.win, 1)} a regular-season win (a ${berry(-TREASURE.loss, 1)} hit for a loss), ${berry(TREASURE.top, 1)} for Manager of the Week (the week's top score), ${berry(TREASURE.berth, 1)} for making the playoffs, ${berry(TREASURE.playoff, 1)} a playoff win, ${berry(TREASURE.bowlTrip, 1)} for reaching the Buckaroo Bowl and ${berry(TREASURE.bowl, 1)} for winning it (the One Piece itself), ${berry(TREASURE.mgrAward, 1)} for each ${awLink("vegapunk", "manager award")}, ${berry(TREASURE.plyAward, 1)} when one of his players wins a ${awLink("king", "player award")}, ${berry(TREASURE.gear5, 1)} when his ${owLink("bounty", "Bounty Board")} pick goes Gear 5, and a ${berry(-TREASURE.bum, 1)} fine for losing the Bum Bowl, collected by the Marines. Awards pay when a season ends.</p>`;
}

// ---------- Manager pages read like a wiki article: infobox, a lead from the numbers, the career profile ----------
function mgrWiki(k, r) {
  const ref = refMaker();
  // Team names, run together across seasons: "Ben Dover (2023–2025), The Horse is Hea (2026)"
  // and a rename mid-season counts both names that year: the fumblers (2023–2026), The Terrorists (2026)
  const names = []; for (const s of r.seasons) { const t = s.teams.find((x) => x.mgr === k || (x.eras || []).some((e) => e.mgr === k));
    const seq = t.eras ? [[...new Set(t.eras.filter((e) => e.mgr === k).map((e) => e.name))].join(", then ")] : [...(t.renames || []).map((x) => x.from), t.name];
    for (const nm of seq) { const last = names[names.length - 1]; if (last && last.nm === nm) { if (!last.ys.includes(s.year)) last.ys.push(s.year); } else names.push({ nm, ys: [s.year] }); } }
  // "the Habibsters", "the Dawgs", but "Ben Dover" and "The fumblers" as they are
  const teamList = names.map((x) => `${/s$/.test(x.nm) && !/^The /.test(x.nm) ? "the " : ""}${esc(x.nm)} (${yrs(x.ys)})`);
  const ys = r.seasons.map((s) => s.year), run = ys.length > 1 && ys[ys.length - 1] - ys[0] === ys.length - 1;
  const live = S[lastYear] && !S[lastYear].done && ys.includes(lastYear);
  // Laboon: current rating and where it ranks among this season's managers
  const hs = ELO.hist[k], now = hs && hs[hs.length - 1], peak = hs && hs.reduce((a, b) => (b.r > a.r ? b : a));
  const cur = Object.entries(ELO.hist).filter(([, h]) => h[h.length - 1].y === lastYear).sort((a, b) => b[1][b[1].length - 1].r - a[1][a[1].length - 1].r).map(([m]) => m);
  const lrank = cur.indexOf(k) + 1;
  const aw = mgrAwardsOf(k), grouped = Object.values(aw.reduce((o, a) => { (o[a.key] = o[a.key] || { ...a, ys: [] }).ys.push(a.y); return o; }, {}));
  const bowls = r.titles.map((y) => `<button class="mlink" data-go="bowl-${y}">Buckaroo Bowl ${roman(y - D.firstYear + 1)}</button> (${y})`);
  // Lead
  let lead = `<p><b>${mgrName(k)}</b> is a manager in the Buckaroo Football League who has played ${run ? (ys.length === lastYear - D.firstYear + 1 ? `every season since ${ys[0]}` : `from ${ys[0]} to ${ys[ys.length - 1]}`) : `in ${yrs(ys)}`}, as ${andList(teamList)}. ${ref(k)} has a career regular-season record of ${r.w}–${r.l}${r.t ? `–${r.t}` : ""} (${pct(r.w, r.l, r.t)}) and averages ${f1(r.ppg)} points a game.</p>`;
  lead += `<p>${bowls.length ? `${ref(k)} won ${andList(bowls)}` : `${ref(k)} has not yet won a Buckaroo Bowl`}${r.playoffs ? `${bowls.length ? " in" : ", despite reaching the playoffs"} ${bowls.length ? `${count(r.playoffs)} playoff trip${r.playoffs === 1 ? "" : "s"}` : r.playoffs === 1 ? "once" : r.playoffs === 2 ? "twice" : `${count(r.playoffs)} times`}${r.pw + r.pl ? ` (${r.pw}–${r.pl} in playoff games)` : ""}` : ""}.${now ? ` ${ref(k)}'s <button class="mlink" data-go="ratings">Laboon</button> rating stands at ${Math.round(now.r)}${lrank ? `, ${nth(lrank)} in the league` : ""}${peak ? `, with a peak of ${Math.round(peak.r)} in ${peak.y}` : ""}.` : ""}${grouped.length ? ` ${ref(k)} has won ${andList(grouped.map((a) => `the ${awLink(a.key)} award (${yrs(a.ys)})`))}.` : ""}</p>`;
  // Current season, from the latest recap's team bio
  const t = S[lastYear] && S[lastYear].teams.find((x) => x.mgr === k), b = t && D.news && D.news.bios[lastYear] && D.news.bios[lastYear][t.id];
  const season = live && b ? `<h3 class="wikisub">${lastYear} Season</h3><p>${esc(b.bio)} <span class="muted">(after week ${b.wk})</span></p>` : "";
  const career = PROFILE[k] ? `<h3 class="wikisub">Career</h3><p class="muted" style="margin-top:-4px"><i>${esc(PROFILE[k].title)}</i></p>${PROFILE[k].body.map((p) => `<p>${esc(p)}</p>`).join("")}${aiNote}` : "";
  const awards = aw.length || r.titles.length ? `<h3 class="wikisub">Awards</h3>${rafters(r.titles)}${trophyCase([...(r.titles.length ? [{ k: "bowl", ys: r.titles }] : []), ...grouped.map((a) => ({ k: a.key, ys: a.ys }))])}<ul class="wikirefs" style="list-style:none;padding:0">${aw.map((x) => `<li>${x.e} ${awLink(x.key)} <span class="muted">· ${x.cat} · <button class="mlink" data-go="${x.y}">${x.y}</button></span> — ${x.stat}</li>`).join("")}</ul>` : "";
  // Infobox
  const row = (a, v) => (v ? `<tr><th>${a}</th><td>${v}</td></tr>` : "");
  const where = LOC ? journey(k) : [];
  const info = `<aside class="infobox box"><div class="ibhead">${mbadge(k, 1)} ${mgrName(k)}</div><div class="ibsub">Manager${live ? ` · ${esc(t.name)}` : ""}</div><div class="ibflag">${crewFlag(k)}</div><table>
    ${row("Seasons", yrs(ys))}
    ${row("Teams", names.map((x) => `${esc(x.nm)} <span class="muted">${yrs(x.ys)}</span>`).join("<br>"))}
    ${row("Based in", where.length ? placeLabel(where[where.length - 1].pk) : "")}
    <tr><th colspan="2" class="ibsec">Record</th></tr>
    ${row("Regular season", `${r.w}–${r.l}${r.t ? `–${r.t}` : ""} <span class="muted">(${pct(r.w, r.l, r.t)})</span>`)}
    ${row("Playoffs", r.playoffs ? `${r.playoffs} appearance${r.playoffs === 1 ? "" : "s"}${r.pw + r.pl ? ` · ${r.pw}–${r.pl}` : ""}` : "None yet")}
    ${row("Points per game", f1(r.ppg))}
    ${((g) => { const c = g.filter((x) => x.po && x.tier !== "WINNERS_BRACKET"), cw = c.filter((x) => x.won).length, cl = c.filter((x) => !x.won && !x.tie).length, all = g.filter((x) => !x.tie), aw = all.filter((x) => x.won).length;
      return row("Consolation", c.length ? `${cw}–${cl}` : "") + row("Career", `${aw}–${all.length - aw} <span class="muted">(${pct(aw, all.length - aw, 0)}, every game)</span>`); })(r.g)}
    ${((fs) => row("Best finish", fs.length ? `${ord(Math.min(...fs.map((x) => x.f)))} <span class="muted">(${fs.filter((x) => x.f === Math.min(...fs.map((y) => y.f))).map((x) => x.y).join(", ")})</span>` : ""))(r.seasons.filter((s) => s.done && teamOfMgr(s, k) && !(teamOfMgr(s, k).eras || []).some((e) => e.kicked)).map((s) => ({ y: s.year, f: teamOfMgr(s, k).final })))}
    ${((b) => row("Bowl appearances", b.length ? `${b.length} <span class="muted">(${b.map((s) => `${s.year} ${teamOfMgr(s, k).final === 1 ? "W" : "L"}`).join(", ")})</span>` : ""))(r.seasons.filter((s) => s.done && teamOfMgr(s, k) && teamOfMgr(s, k).final <= 2 && teamOfMgr(s, k).seed <= s.playoffTeams))}
    ${r.best ? row("Highest score", `${f2(r.best.pts)} <span class="muted">(${r.best.year} wk ${r.best.wk})</span>`) : ""}
    ${((w) => (w.length ? row(`🫧 ${awLink("rayleigh", "Rayleigh's MOTW")}`, `${w.length}× <small class="muted">(${w.map((x) => `${x.y} wk ${x.wk}`).join(", ")})</small>`) : ""))(D.seasons.flatMap((z) => mowWeeks(z).filter((x) => x.k === k).map((x) => ({ ...x, y: z.year }))))}
    ${row("Laboon peak", peak && now && peak.r > now.r + 1 ? `${Math.round(peak.r)} <span class="muted">(${peak.y} wk ${peak.wk})</span>` : "")}${row("Laboon", now ? `${Math.round(now.r)}${lrank ? ` <span class="muted">(${nth(lrank)})</span>` : ""}${isEmperor(k) ? `<br><span class="pill gold">👑 One of the Four Emperors</span>` : ""}` : "")}
    ${((y) => { const h = hakiOf(k, y); return h ? `<tr><th colspan="2" class="ibsec">Haki, ${y}</th></tr><tr><td colspan="2">${hakiBars(h)}</td></tr>` : ""; })(ys[ys.length - 1])}
    ${((t) => (t ? row("Bounty", `💰 <b>${berry(t.total)}</b><br><small class="muted">${Object.entries(t.why).sort((a, b) => b[1] - a[1]).map(([w, v]) => `${w} ${berry(v, 1)}`).join(" · ")}</small>`) : ""))(treasuries()[k])}
    ${bowls.length || grouped.length ? `<tr><th colspan="2" class="ibsec">Honors</th></tr><tr><td colspan="2">${r.titles.map((y) => `<div class="ibh gold">🏆 <button class="mlink" data-go="bowl-${y}">Buckaroo Bowl ${roman(y - D.firstYear + 1)}</button> Champion</div>`).join("")}${grouped.map((a) => `<div class="ibh${a.key === "bellamy" ? " l" : ""}">${a.e} ${awLink(a.key)} <span class="muted">${yrs(a.ys)}</span></div>`).join("")}</td></tr>` : ""}
    ${ltBlock(`m-${k}`)}
  </table></aside>`;
  return `<div class="wiki"><article class="wikimain">${lead}${info.replace('class="infobox box"', 'class="infobox box ibm-only"')}${season}${career}${awards}${((ys) => (ys.length ? `<h3 class="wikisub">Hall of Shame</h3>${shameRow(ys)}` : ""))(D.seasons.filter((x) => (bumLoser(x) || {}).k === k).map((x) => x.year))}</article>${info.replace('class="infobox box"', 'class="infobox box ibd-only"')}</div>`;
}

// ---------- Manager article tables ----------
// A manager's team in a season (a kicked manager's team counts through his weeks)
const teamOfMgr = (s, k) => s.teams.find((t) => tmMgrs(t).includes(k));
// What a season came to, in a word or two, like a coaching record's Result column
function seasonResult(s, k) {
  const t = teamOfMgr(s, k), n = s.teams.length; if (!t) return "";
  if (t.eras && t.eras[t.eras.length - 1].mgr !== k) { const e = t.eras[t.eras.findIndex((x) => x.mgr === k) + 1]; return `Left after week ${e.from - 1}`; }
  if (!s.done) return `<span class="pill live">In progress</span>`;
  const po = games.filter((g) => g.year === s.year && g.mgr === k && g.tier === "WINNERS_BRACKET").sort((a, b) => a.wk - b.wk), lost = po.find((g) => !g.won && !g.tie);
  const st = (g) => (playoffStage(s, s.matchups.find((m) => m.wk === g.wk && (m.h === g.tm.id || m.a === g.tm.id))) || {}).name || "playoffs";
  if (t.final === 1) return `🏆 Won ${gameLink("bowl", s.year, bowlName(s.year))}`;
  if (lost) return `Lost ${st(lost) === bowlName(s.year) ? gameLink("bowl", s.year, bowlName(s.year)) : esc(st(lost))}`;
  if (t.final === n) return `Lost the ${gameLink("bum", s.year, "Bum Bowl")} (last)`;
  return t.seed && t.seed <= s.playoffTeams ? "Playoffs" : "Missed playoffs";
}
// The managerial record, like a head coach's: every season, regular season and postseason, with totals
function wtMgrRecord(k) {
  let T = { w: 0, l: 0, t: 0, pf: 0, pa: 0, pw: 0, pl: 0, cw: 0, cl: 0 };
  const rows = D.seasons.filter((s) => teamOfMgr(s, k)).map((s) => { const t = teamOfMgr(s, k), g = games.filter((x) => x.year === s.year && x.mgr === k), reg = g.filter((x) => !x.po);
    const w = reg.filter((x) => x.won).length, ti = reg.filter((x) => x.tie).length, l = reg.length - w - ti, pf = sum(reg, (x) => x.pts), pa = sum(reg, (x) => x.oppPts);
    const po = g.filter((x) => x.tier === "WINNERS_BRACKET"), pw = po.filter((x) => x.won).length, pl = po.filter((x) => !x.won && !x.tie).length;
    const co = g.filter((x) => x.po && x.tier !== "WINNERS_BRACKET"), cw = co.filter((x) => x.won).length, cl = co.filter((x) => !x.won && !x.tie).length;
    T = { w: T.w + w, l: T.l + l, t: T.t + ti, pf: T.pf + pf, pa: T.pa + pa, pw: T.pw + pw, pl: T.pl + pl, cw: T.cw + cw, cl: T.cl + cl };
    const pfRank = [...s.teams].sort((a, b) => b.pf - a.pf).indexOf(t) + 1, rank = s.standings.indexOf(t) + 1, n = s.teams.length, kick = (t.eras || []).some((e) => e.kicked && e.mgr === k);
    return `<tr class="${s.done && t.final === 1 ? "G" : ""}"><td>${go_(`${s.year}`, `<b>${s.year}</b>`)}</td><td>${tmCell(t, 1)}</td><td class="n">${w}</td><td class="n">${l}${kick ? "*" : ""}</td><td class="n">${ti}</td><td class="n">${pct(w, l, ti)}</td>
      <td class="n">${f2(pf)}</td><td class="n">${f2(pa)}</td><td class="n">${ord(pfRank)}</td><td class="n">${s.done ? t.seed || "–" : ord(rank)}</td><td class="n">${s.done ? `${ord(t.final)} of ${n}` : "–"}</td>
      <td class="n">${pw || pl ? `${pw}–${pl}` : "–"}</td><td class="n">${cw || cl ? `${cw}–${cl}` : "–"}</td><td>${seasonResult(s, k)}</td></tr>`; }).join("");
  if (!rows) return "";
  const n = D.seasons.filter((s) => s.done && teamOfMgr(s, k)).length;
  return wt(`<tr><th rowspan="2">Year</th><th rowspan="2">Team</th><th colspan="4">Regular season</th><th colspan="5">Points and finish</th><th colspan="3">Postseason</th></tr>
    <tr><th>W</th><th>L</th><th>T</th><th>Pct</th><th>PF</th><th>PA</th><th title="Points-for rank">PF rk</th><th>Seed</th><th>Final</th><th title="Winners bracket">Playoffs</th><th title="Consolation ladder">Cons.</th><th>Result</th></tr>`,
    rows + `<tr class="tot"><td colspan="2">Total (${n} finished season${n === 1 ? "" : "s"})</td><td class="n">${T.w}</td><td class="n">${T.l}</td><td class="n">${T.t}</td><td class="n">${pct(T.w, T.l, T.t)}</td><td class="n">${f2(T.pf)}</td><td class="n">${f2(T.pa)}</td><td colspan="3"></td><td class="n">${T.pw}–${T.pl}</td><td class="n">${T.cw}–${T.cl}</td><td></td></tr>`,
    { note: `Regular-season columns exclude postseason games; Playoffs is the winners bracket, Cons. the consolation ladder.${hasKick(k) ? " * Includes games after he was kicked for inactivity." : ""}` });
}
// Every postseason game, like a coach's playoff log
function wtMgrPostseason(k) {
  const g = games.filter((x) => x.mgr === k && x.po).sort((a, b) => a.year - b.year || a.wk - b.wk);
  if (!g.length) return "";
  return wt(`<tr><th>Year</th><th>Round</th><th>Seed</th><th>Opponent</th><th>Score</th><th>Result</th></tr>`, g.map((x) => { const s = S[x.year], m = s.matchups.find((mm) => mm.wk === x.wk && (mm.h === x.tm.id || mm.a === x.tm.id)), st = playoffStage(s, m) || { name: "Postseason" };
    return `<tr class="${st.kind === "bowl" && x.won ? "G" : ""}"><td>${go_(`${x.year}`, x.year)}</td><td>${st.kind === "bowl" || st.kind === "bum" ? gameLink(st.kind, x.year, st.name) : esc(st.name)}</td><td class="n">${x.tm.seed || "–"}</td><td>${badge(x.opp, 1)}${esc(x.oppNm)} <span class="muted">(${mgrL(x.oppMgr)})</span></td><td class="c num">${scoreStr(x.pts, x.oppPts)}</td><td class="c ${x.won ? "W" : x.tie ? "T" : "L"}">${x.won ? "W" : x.tie ? "T" : "L"}</td></tr>`; }).join(""));
}
// Rivalry (head-to-head) numbers for two managers: every meeting, both ways
function rivalry(a, b) {
  const g = games.filter((x) => x.mgr === a && x.oppMgr === b).sort((x, y) => x.year - y.year || x.wk - y.wk);
  const w = g.filter((x) => x.won).length, t = g.filter((x) => x.tie).length, l = g.length - w - t;
  const po = g.filter((x) => x.po), pw = po.filter((x) => x.won).length, pl = po.filter((x) => !x.won && !x.tie).length;
  let run = null, best = { W: null, L: null };
  for (const x of g) { const r = x.won ? "W" : x.tie ? "T" : "L"; run = run && run.r === r ? { ...run, n: run.n + 1, to: x } : { r, n: 1, from: x, to: x }; if (r !== "T" && (!best[r] || run.n > best[r].n)) best[r] = run; }
  return { g, w, l, t, pw, pl, po, run, best, pf: sum(g, (x) => x.pts), pa: sum(g, (x) => x.oppPts) };
}
function wtMgrH2H(k) {
  const rows = PEOPLE.filter((o) => o !== k).map((o) => ({ o, r: rivalry(k, o) })).filter((x) => x.r.g.length).sort((x, y) => (y.r.w - y.r.l) - (x.r.w - x.r.l) || y.r.g.length - x.r.g.length);
  if (!rows.length) return "";
  return wt(`<tr><th>Opponent</th><th>GP</th><th>W</th><th>L</th><th>T</th><th>Pct</th><th>PF</th><th>PA</th><th title="Postseason meetings">Post.</th><th>Streak</th><th>Last meeting</th><th></th></tr>`, rows.map(({ o, r }) => { const last = r.g[r.g.length - 1];
    return `<tr><td>${mbadge(o, 1)} ${mgrL(o)}</td><td class="n">${r.g.length}</td><td class="n">${r.w}</td><td class="n">${r.l}</td><td class="n">${r.t}</td><td class="n ${r.w > r.l ? "W" : r.w < r.l ? "L" : ""}">${pct(r.w, r.l, r.t)}</td><td class="n">${f2(r.pf)}</td><td class="n">${f2(r.pa)}</td><td class="n">${r.pw || r.pl ? `${r.pw}–${r.pl}` : "–"}</td>
      <td class="c">${r.run ? `${r.run.r}${r.run.n}` : ""}</td><td>${last.year} wk ${last.wk}: ${last.won ? "W" : last.tie ? "T" : "L"} <span class="num">${scoreStr(last.pts, last.oppPts)}</span></td><td>${go_(rvKey(k, o), "Rivalry →")}</td></tr>`; }).join(""),
    { note: "Every meeting, postseason included. Streak is the current run in the series, from his side." });
}
const rvKey = (a, b) => `rv-${[a, b].sort().join("-")}`;
// Draft history: each year's first pick and best value, and what his picks scored for him
function wtMgrDraft(k) {
  const rows = D.seasons.map((s) => { const t = teamOfMgr(s, k); if (!t || !s.draft.length) return null; const picks = s.draft.filter((d) => d.tm === t.id); if (!picks.length) return null;
    const pts = (d) => { const p = P[slug(d.n)]; return p ? sum(p.weeks.filter((w) => w.y === s.year && w.start && w.fin && w.t.id === t.id && w.mgr === k), (w) => w.pts) : 0; };
    const sc = picks.map((d) => ({ d, v: pts(d) })), first = sc[0], best = [...sc].sort((a, b) => b.v - a.v)[0], late = sc.filter((x) => x.d.rd >= 8).sort((a, b) => b.v - a.v)[0];
    const cell = (x) => (x ? `${posTag(x.d.pos)}${pn(x.d.n)} <span class="muted">${x.d.rd}.${String(x.d.rp).padStart(2, "0")} · ${f1(x.v)}</span>` : "–");
    return `<tr><td>${go_(`${s.year}-draft`, s.year)}</td><td class="n">${first.d.pk}</td><td>${cell(first)}</td><td>${cell(best)}</td><td>${cell(late)}</td><td class="n">${f1(sum(sc, (x) => x.v))}</td></tr>`; }).filter(Boolean).join("");
  return wt(`<tr><th>Year</th><th>1st pick</th><th>First-round pick</th><th>Best pick</th><th>Best late pick (rd 8+)</th><th>Draft pts</th></tr>`, rows,
    { note: "Points are his drafted players' points as starters for him that season (round.pick, then points)." });
}
// Every trade he made
function wtMgrTrades(k) {
  const rows = D.seasons.flatMap((s) => s.trades.filter((tr) => tr.teams.some((id) => mgrAt(s.byId[id], tr.wk) === k)).map((tr) => { const me = s.byId[tr.teams.find((id) => mgrAt(s.byId[id], tr.wk) === k)], o = s.byId[tr.teams.find((id) => id !== me.id)];
    const ls = (id) => (tr.got[id] || []).map((x) => { const [n, pos] = x.split("|"); return `${posTag(pos)}${pn(n)}`; }).join("<br>");
    // Each side's haul, what those players brought back in later trades included (assetWorth)
    const after = (id, owner) => sum((tr.got[id] || []).map((x) => PL.find((q) => sameName(q.n, x.split("|")[0]))).filter(Boolean), (p) => { const i = p.ev.filter((e) => e.y === s.year).findIndex((e) => e.type === "trade" && e.t.id === owner.id && Math.ceil(e.wk) === tr.wk); return i < 0 ? 0 : assetWorth(s, p, i).pts; });
    const mine = after(me.id, me), theirs = after(o.id, o);
    return `<tr><td>${go_(`${s.year}-trades`, s.year)}</td><td class="c">${tr.wk}</td><td>${mgrL(mgrAt(o, tr.wk))}</td><td class="wrap">${ls(me.id)}</td><td class="wrap">${ls(o.id)}</td><td class="n ${mine > theirs ? "W" : mine < theirs ? "L" : ""}">${sgn(mine - theirs, 1)}</td></tr>`; })).join("");
  return wt(`<tr><th>Year</th><th>Week</th><th>With</th><th>Received</th><th>Sent</th><th title="Points as starters from the trade on: what he got for him minus what he sent for them">Net pts</th></tr>`, rows,
    { note: "Net points: what he received scored as his starters from the trade on, minus what he sent scored for the other side, that season; a player traded on counts what he brought back, so the same points can show on two trades." });
}
// Career records and highs, like a coach's records section
function wtMgrRecords(k) {
  const g = games.filter((x) => x.mgr === k && x.span === 1), w = g.filter((x) => x.won).map((x) => ({ ...x, d: x.pts - x.oppPts })), l = g.filter((x) => !x.won && !x.tie).map((x) => ({ ...x, d: x.oppPts - x.pts }));
  if (!g.length) return "";
  const at = (x) => `${go_(`${x.year}`, x.year)} wk ${x.wk} vs ${esc(x.oppNm)} <span class="muted">(${esc(D.managers[x.oppMgr].first)})</span>`;
  const st = streaks().filter((x) => x.mgr === k), lw = st.filter((x) => x.r === "W").sort((a, b) => b.len - a.len)[0], ll = st.filter((x) => x.r === "L").sort((a, b) => b.len - a.len)[0];
  const ss = D.seasons.map((s) => ({ s, t: teamOfMgr(s, k), g: games.filter((x) => x.year === s.year && x.mgr === k && !x.po) })).filter((x) => x.t && x.g.length);
  const bestS = [...ss].sort((a, b) => b.g.filter((x) => x.won).length / b.g.length - a.g.filter((x) => x.won).length / a.g.length)[0], mostPF = [...ss].sort((a, b) => sum(b.g, (x) => x.pts) - sum(a.g, (x) => x.pts))[0];
  const R = (lab, v, c) => `<tr><th class="rh">${lab}</th><td class="n">${v}</td><td>${c}</td></tr>`;
  const sp = (r) => `${r.from.year} wk ${r.from.wk} to ${r.to.year} wk ${r.to.wk}${r.active ? " (active)" : ""}`;
  const hi = [...g].sort((a, b) => b.pts - a.pts)[0], lo = [...g].sort((a, b) => a.pts - b.pts)[0], bw = w.sort((a, b) => b.d - a.d)[0], bl = l.sort((a, b) => b.d - a.d)[0];
  const k100 = g.filter((x) => x.pts >= 150).length;
  return wt(`<tr><th>Record</th><th>Mark</th><th>When</th></tr>`, [hi && R("Highest score", f2(hi.pts), at(hi)), lo && R("Lowest score", f2(lo.pts), at(lo)), bw && R("Biggest win", `+${f2(bw.d)}`, `${scoreStr(bw.pts, bw.oppPts)}, ${at(bw)}`), bl && R("Worst loss", `−${f2(bl.d)}`, `${scoreStr(bl.pts, bl.oppPts)}, ${at(bl)}`),
    lw && R("Longest winning streak", lw.len, sp(lw)), ll && R("Longest losing streak", ll.len, sp(ll)),
    bestS && R("Best regular season", `${bestS.g.filter((x) => x.won).length}–${bestS.g.filter((x) => !x.won && !x.tie).length}`, go_(`${bestS.s.year}`, bestS.s.year)), mostPF && R("Most points in a regular season", f2(sum(mostPF.g, (x) => x.pts)), go_(`${mostPF.s.year}`, mostPF.s.year)),
    R("150-point games", k100, k100 ? `${g.length} single-week games in all` : "")].filter(Boolean).join(""), { note: "Single-week games only (two-week playoff rounds left out); streaks carry across seasons, postseason included." });
}

// ---------- Rivalry pages (#rv-a-b): every meeting between two managers, like an NFL rivalry article ----------
function rivalryView() {
  const [a, b] = state.rv, r = rivalry(a, b), A = D.managers[a].first, B = D.managers[b].first;
  if (!r.g.length) return `<p class="muted">${esc(A)} and ${esc(B)} have never played.</p>`;
  const first = r.g[0], last = r.g[r.g.length - 1], lead = r.w > r.l ? a : r.l > r.w ? b : null;
  const side = (x, k) => (x.mgr === k ? x : { ...x, pts: x.oppPts, oppPts: x.pts, won: !x.won && !x.tie, mgr: x.oppMgr, oppMgr: x.mgr, nm: x.oppNm, oppNm: x.nm });
  const bigW = (k) => r.g.map((x) => side(x, k)).filter((x) => x.won && x.span === 1).sort((p, q) => (q.pts - q.oppPts) - (p.pts - p.oppPts))[0];
  const most = (k) => r.g.map((x) => side(x, k)).filter((x) => x.span === 1).sort((p, q) => q.pts - p.pts)[0];
  const strk = (k) => { const s = k === a ? r.best.W : r.best.L; return s ? `${s.n} (${s.from.year}–${s.to.year})` : "–"; };
  const ln = (x) => `${x.year} wk ${x.wk}: ${esc(D.managers[x.won ? x.mgr : x.oppMgr].first)} ${scoreStr(Math.max(x.pts, x.oppPts), Math.min(x.pts, x.oppPts))}`;
  const row = (k, v) => (v ? `<tr><th>${k}</th><td>${v}</td></tr>` : "");
  const info = `<aside class="infobox box"><div class="ibhead">${mbadge(a, 1)} ${esc(A)} vs ${esc(B)} ${mbadge(b, 1)}</div><div class="ibsub">Buckaroo Football League rivalry</div><table>
    ${row("First meeting", ln(first))}${row("Latest meeting", ln(last))}
    <tr><th colspan="2" class="ibsec">Statistics</th></tr>
    ${row("Total meetings", r.g.length)}${row("All-time series", lead ? `${esc(D.managers[lead].first)}: ${Math.max(r.w, r.l)}–${Math.min(r.w, r.l)}${r.t ? `–${r.t}` : ""}` : `Tied ${r.w}–${r.l}${r.t ? `–${r.t}` : ""}`)}
    ${row("Regular season", `${esc(A)} ${r.w - r.pw}–${r.l - r.pl}`)}${row("Postseason", r.po.length ? `${esc(A)} ${r.pw}–${r.pl}` : "Never met")}
    ${row("Points", `${esc(A)} ${f1(r.pf)} · ${esc(B)} ${f1(r.pa)}`)}
    ${row("Largest victory", [[a, bigW(a)], [b, bigW(b)]].filter(([, x]) => x).map(([k, x]) => `${esc(D.managers[k].first)}: ${scoreStr(x.pts, x.oppPts)} (${x.year})`).join("<br>"))}
    ${row("Most points", [[a, most(a)], [b, most(b)]].filter(([, x]) => x).map(([k, x]) => `${esc(D.managers[k].first)}: ${f1(x.pts)} (${x.year})`).join("<br>"))}
    ${row("Longest win streak", `${esc(A)}: ${strk(a)}<br>${esc(B)}: ${strk(b)}`)}
    ${row("Current streak", r.run && r.run.r !== "T" ? `${esc(D.managers[r.run.r === "W" ? a : b].first)}: ${r.run.n} (${r.run.from.year}–present)` : "–")}
  </table></aside>`;
  const close = r.g.filter((x) => Math.abs(x.pts - x.oppPts) < 10).length;
  const leadP = `<p>The <b>${esc(A)}–${esc(B)} rivalry</b> is the series between ${mgrL(a)} and ${mgrL(b)} in the Buckaroo Football League. They have met ${r.g.length} time${r.g.length === 1 ? "" : "s"} since ${first.year}${r.po.length ? `, ${r.po.length} of them in the postseason` : ""}, and ${lead ? `${esc(D.managers[lead].first)} leads the series ${Math.max(r.w, r.l)}–${Math.min(r.w, r.l)}${r.t ? `–${r.t}` : ""}` : `the series is tied ${r.w}–${r.l}`}. ${close ? `${count(close)[0].toUpperCase() + count(close).slice(1)} of their games ${close === 1 ? "was" : "were"} decided by fewer than 10 points.` : ""}</p>`;
  // Season by season, like a rivalry article's results table
  const bySeason = [...new Set(r.g.map((x) => x.year))].map((y) => { const gs = r.g.filter((x) => x.year === y), w = gs.filter((x) => x.won).length, l = gs.filter((x) => !x.won && !x.tie).length;
    return `<tr><td>${go_(`${y}`, y)}</td><td>${gs.map((x) => `<span class="${x.won ? "" : "muted"}">${x.po ? `<b>${esc((playoffStage(S[y], S[y].matchups.find((m) => m.wk === x.wk && (m.h === x.tm.id || m.a === x.tm.id))) || {}).name || "Post")}</b> ` : `Wk ${x.wk} `}${scoreStr(x.pts, x.oppPts)}</span>`).join("<br>")}</td><td class="c ${w > l ? "W" : w < l ? "L" : "T"}">${w > l ? esc(A) : w < l ? esc(B) : "Split"} ${Math.max(w, l)}–${Math.min(w, l)}</td><td class="n">${f1(sum(gs, (x) => x.pts))}–${f1(sum(gs, (x) => x.oppPts))}</td></tr>`; }).join("");
  const log = r.g.map((x) => `<tr><td>${go_(`${x.year}`, x.year)}</td><td class="c">${x.wk}</td><td>${x.po ? esc((playoffStage(S[x.year], S[x.year].matchups.find((m) => m.wk === x.wk && (m.h === x.tm.id || m.a === x.tm.id))) || {}).name || "Postseason") : "Regular season"}</td><td>${badge(x.tm, 1)}${esc(x.nm)}</td><td class="c num ${x.won ? "W" : x.tie ? "T" : "L"}">${scoreStr(x.pts, x.oppPts)}</td><td>${badge(x.opp, 1)}${esc(x.oppNm)}</td><td class="n">${f1(Math.abs(x.pts - x.oppPts))}</td></tr>`).join("");
  // Players who played for both, like "Players who played for both teams"
  const both = PL.filter((p) => p.mgrs.includes(a) && p.mgrs.includes(b)).map((p) => ({ p, ya: [...new Set(p.weeks.filter((w) => w.mgr === a).map((w) => w.y))], yb: [...new Set(p.weeks.filter((w) => w.mgr === b).map((w) => w.y))], s: p.ptsS }))
    .filter((x) => x.ya.length && x.yb.length).sort((x, y) => y.s - x.s).slice(0, 25);
  const bothT = both.length ? wt(`<tr><th>Player</th><th>Pos</th><th>With ${esc(A)}</th><th>With ${esc(B)}</th></tr>`, both.map((x) => `<tr><td>${pn(x.p.n)}</td><td class="c">${posTag(x.p.pos)}</td><td>${yrs(x.ya)}</td><td>${yrs(x.yb)}</td></tr>`).join(""), { note: both.length === 25 ? "The 25 with the most career points as a starter." : "" }) : `<p class="muted">No player has played for both.</p>`;
  const others = PEOPLE.filter((o) => o !== a && o !== b && games.some((g) => g.mgr === a && g.oppMgr === o)).map((o) => go_(rvKey(a, o), `${esc(A)}–${esc(D.managers[o].first)}`)).concat(PEOPLE.filter((o) => o !== b && o !== a && games.some((g) => g.mgr === b && g.oppMgr === o)).map((o) => go_(rvKey(b, o), `${esc(B)}–${esc(D.managers[o].first)}`)));
  return `<div class="vhead"><div><div class="eyebrow">Rivalry</div><h2>${esc(A)}–${esc(B)} rivalry</h2></div><button class="pill" data-go="h2h" style="border:0;cursor:pointer">← Head-to-Head</button></div>
  <div class="wiki"><article class="wikimain">${leadP}${info.replace('class="infobox box"', 'class="infobox box ibm-only"')}
    <h3 class="wikisub">Season-by-Season Results</h3>${wt(`<tr><th>Season</th><th>Games (${esc(A)}'s score first)</th><th>Season series</th><th>Points</th></tr>`, bySeason)}
    <h3 class="wikisub">Every Meeting</h3>${wt(`<tr><th>Year</th><th>Week</th><th>Game</th><th>${esc(A)}</th><th>Score</th><th>${esc(B)}</th><th>Margin</th></tr>`, log)}
    <h3 class="wikisub">Players Who Played for Both</h3>${bothT}
    <h3 class="wikisub">See Also</h3><p>${others.join(" · ")}</p>${navbox("Buckaroo Football League rivalries", PEOPLE.filter((k) => games.some((g) => g.mgr === k)).map((k) => [esc(D.managers[k].first), PEOPLE.filter((o) => o !== k && games.some((g) => g.mgr === k && g.oppMgr === o)).map((o) => go_(rvKey(k, o), esc(D.managers[o].first)))]))}
  </article>${info.replace('class="infobox box"', 'class="infobox box ibd-only"')}</div>`;
}
// Their Guys: a manager's top 10 players on three lists, with each one's move since last week, the ones knocking on
// the door (and what it takes to reach No. 10), who fell off the list this season, and whether each is still his.
const GUYS = { loyal: ["Most Loyal To", (x) => x.wks * 1000 + x.ptsS, (x) => `${x.wks} wks`, (x) => `${x.starts} starts · ${yrs(x.years)}`, (d) => `${Math.ceil(d / 1000) || 1} wk${Math.ceil(d / 1000) > 1 ? "s" : ""}`],
  starters: ["Best Starters", (x) => x.ptsS, (x) => f1(x.ptsS), (x) => `${x.starts} starts · ${yrs(x.years)}`, (d) => `${f1(d)} pts`],
  bench: ["Bench Regrets", (x) => x.ptsB, (x) => f1(x.ptsB), (x) => `${x.wks - x.starts} weeks on the bench`, (d) => `${f1(d)} pts`] };
function theirGuys(k) {
  const mp = mgrPlayers(k); if (!mp.length) return "";
  const key = (w) => w.y * 100 + w.wk, keys = [...new Set(PL.flatMap((p) => p.weeks.map(key)))].sort((a, b) => a - b);
  const now = keys[keys.length - 1], prev = keys.filter((x) => x < now).pop(), Y = Math.floor(now / 100), wk = now % 100;
  const g = GUYS[state.guys] ? state.guys : "loyal", [, score, val, sub, gap] = GUYS[g], N = 10;
  const rank = (list) => { const r = list.filter((x) => score(x) > 0).sort((a, b) => score(b) - score(a)); return { r, at: new Map(r.map((x, i) => [x.p, i + 1])) }; };
  const id = (x) => x.p, cur = rank(mp);
  const was = prev ? rank(mgrPlayers(k, (w) => key(w) <= prev)).at : new Map(), start = rank(mgrPlayers(k, (w) => w.y < Y)).at;
  // Still his: on his roster in his own latest week (a team out of the playoffs has no lineup in the last weeks)
  const last = Math.max(...mp.flatMap((x) => x.p.weeks.filter((w) => w.mgr === k).map(key)));
  const his = (x) => last >= Y * 100 && x.p.weeks.some((w) => key(w) === last && w.mgr === k);
  const move = (x, i) => { const o = was.get(id(x)); if (!prev) return ""; if (!o) return `<span class="mv up">NEW</span>`;
    return o === i ? `<span class="mv muted">–</span>` : `<span class="mv ${o > i ? "up" : "dn"}">${o > i ? "▲" : "▼"}${Math.abs(o - i)}</span>`; };
  const row = (x, i, extra) => `<tr${his(x) ? "" : ' class="gone"'}><td class="c num">${i}<br>${move(x, i)}</td><td>${posTag(x.p.pos)}${pn(x.p.n)}${his(x) ? ` <span class="pill mini">On roster</span>` : ""}${i <= N && start.size && !(start.get(id(x)) <= N) ? ` <span class="pill mini gold">New in ${Y}</span>` : ""}<br><small class="muted">${sub(x)}${extra ? ` · <b>${extra}</b>` : ""}</small></td><td class="num"><b>${val(x)}</b></td></tr>`;
  const all = state.guysAll, top = cur.r.slice(0, all ? cur.r.length : N), cut = cur.r[N - 1];
  const doors = all ? [] : cur.r.slice(N).filter(his).slice(0, 3); // only guys still his can climb
  const head = `<tr><th title="Rank, and the move since last week">#</th><th>Player</th><th>${g === "loyal" ? "Weeks" : "Points"}</th></tr>`;
  const rows = top.map((x, i) => row(x, i + 1)).join("")
    + (doors.length ? `<tr class="sep"><td colspan="3">Knocking on the door</td></tr>` + doors.map((x) => row(x, cur.at.get(id(x)), `${gap(score(cut) - score(x))} to No. ${N}`)).join("") : "");
  // Fell off: on the list when the season started, not now
  const fell = [...start.entries()].filter(([, r]) => r <= N).map(([pid]) => cur.r.find((x) => id(x) === pid)).filter((x) => x && cur.at.get(id(x)) > N);
  const bar = `<div class="weekbar" style="margin:0 0 10px">${Object.entries(GUYS).map(([g2, [l]]) => `<button data-guys="${g2}" aria-current="${g2 === g}">${l}</button>`).join("")}</div>`;
  return `<section><h3>Their Guys</h3>${bar}${wt(head, rows, { cls: "guys" })}
    ${cur.r.length > N ? `<button class="morebtn" data-guysall="1">${all ? "Show the top 10 ▲" : `Show all ${cur.r.length} ▼`}</button>` : ""}
    ${fell.length ? `<p class="note"><b>Fell off since ${Y} began:</b> ${fell.map((x) => `${pn(x.p.n)} <span class="muted">(${ord(start.get(id(x)))} → ${ord(cur.at.get(id(x)))})</span>`).join(", ")}</p>` : ""}
    <p class="note">Moves are since ${prev ? `${Math.floor(prev / 100) === Y ? "" : `${Math.floor(prev / 100)} `}week ${prev % 100}` : "the start"}; through ${Y} week ${wk}. Faded rows are no longer on his roster.</p></section>`;
}
function mgrView() {
  const k = state.mgr, r = mgrStats(k);
  return `<div class="vhead"><div style="display:flex;gap:14px;align-items:center">${mbadge(k)}<div><div class="eyebrow">Manager</div><h2>${mgrName(k)}</h2>${(() => { const j = LOC ? journey(k) : []; return j.length ? `<p class="whereline"><button class="mlink" data-go="map">📍</button> ${j.map((s, i) => `${placeLabel(s.pk)} <span class="muted num">${yearSpan(s.years, i === j.length - 1)}</span>`).join(` <span class="muted">→</span> `)}</p>` : ""; })()}</div></div>
    <button class="pill" data-go="managers" style="border:0;cursor:pointer">← All managers</button></div>
  ${hasKick(k) ? `<p class="note" style="margin:0 0 16px">* Includes games after ${esc(D.managers[k].first)} was kicked for inactivity, when the team played on without him.</p>` : ""}
  ${mgrWiki(k, r)}
  <h3 class="wikisub">Managerial Record</h3>${wtMgrRecord(k)}
  ${wtMgrPostseason(k) ? `<h3 class="wikisub">Postseason Results</h3>${wtMgrPostseason(k)}` : ""}
  <h3 class="wikisub">Head-to-Head</h3>${wtMgrH2H(k)}
  <h3 class="wikisub">Records</h3>${wtMgrRecords(k)}
  ${wtMgrDraft(k) ? `<h3 class="wikisub">Draft History</h3>${wtMgrDraft(k)}` : ""}
  ${wtMgrTrades(k) ? `<h3 class="wikisub">Trades</h3>${wtMgrTrades(k)}` : ""}
  <h3 class="wikisub">Statistics</h3>
  ${theirGuys(k)}
  ${leagueNav()}`;
}

// ---------- Laboon, the manager ratings (Elo): every finished game since 2023, in order ----------
// Backtested on 2023-25 (136 games): wins only beat margin-weighted, K 24 beat 8 to 48, and pulling
// ratings halfway back to average each season beat keeping them. It picks 58% of winners (Brier 0.246),
// so it measures who has been best over time, not who wins next week; Luffy does that.
const ELO = (() => {
  const K = 24, PO = 1.5, CARRY = 0.5, r = {}, hist = {}, steps = [];
  const get = (k) => r[k] ?? 1500;
  let y0 = null;
  for (const s of D.seasons) for (const m of [...s.played].sort((a, b) => a.wk - b.wk)) {
    if (s.year !== y0) { for (const k in r) r[k] = 1500 + (r[k] - 1500) * CARRY; y0 = s.year; }
    const h = mgrAt(s.byId[m.h], m.wk), a = mgrAt(s.byId[m.a], m.wk);
    const e = 1 / (1 + 10 ** ((get(a) - get(h)) / 400)), sc = m.win === m.h ? 1 : m.win === 0 ? 0.5 : 0;
    const d = K * (m.tier === "WINNERS_BRACKET" ? PO : 1) * (sc - e);
    let i = steps.findIndex((x) => x.y === s.year && x.wk === m.wk);
    if (i < 0) { steps.push({ y: s.year, wk: m.wk, po: m.tier && m.tier !== "NONE" }); i = steps.length - 1; }
    // The "No manager" placeholder plays at 1500 and isn't rated
    const pre = { [h]: get(h), [a]: get(a) };
    for (const [k, o, dd, won, pts, op] of [[h, a, d, sc, m.hp, m.ap], [a, h, -d, 1 - sc, m.ap, m.hp]]) {
      if (k === "nomanager") continue;
      r[k] = pre[k] + dd;
      (hist[k] = hist[k] || []).push({ i, y: s.year, wk: m.wk, pre: pre[k], r: r[k], d: dd, opp: o, won, pts, op, oppR: pre[o] });
    }
  }
  return { r, hist, steps };
})();

const ER = { W: 800, H: 300, L: 58, R: 16, T: 14, B: 34 };
function eloChart() {
  const { W, H, L, R, T, B } = ER, n = ELO.steps.length, focus = state.eloFocus;
  const all = Object.values(ELO.hist).flat().map((x) => x.r);
  const lo = Math.floor((Math.min(1500, ...all) - 10) / 50) * 50, hi = Math.ceil((Math.max(1500, ...all) + 10) / 50) * 50;
  const x = (i) => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1)), y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="oddschart" role="img" aria-label="Laboon ratings over time">`;
  for (let v = lo; v <= hi; v += 50) svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"${v === 1500 ? ' style="stroke-dasharray:4 4"' : ""}/><text x="${L - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`;
  // Season boundaries
  ELO.steps.forEach((st, i) => { if (i === 0 || ELO.steps[i - 1].y !== st.y) svg += `${i ? `<line x1="${x(i) - 0.5}" x2="${x(i) - 0.5}" y1="${T}" y2="${H - B}" class="grid"/>` : ""}<text x="${x(i) + 4}" y="${H - 10}" class="ax">${st.y}</text>`; });
  const ks = Object.keys(ELO.hist).sort((a, b) => (a === focus) - (b === focus));
  for (const k of ks) {
    const hs = ELO.hist[k], dim = focus && focus !== k;
    // A new segment wherever a manager sat out a season
    const segs = []; let cur = [];
    hs.forEach((p, j) => { if (j && p.y - hs[j - 1].y > 1) { segs.push(cur); cur = []; } if (!cur.length) cur.push(`${x(p.i - 0.6).toFixed(1)},${y(p.pre).toFixed(1)}`); cur.push(`${x(p.i).toFixed(1)},${y(p.r).toFixed(1)}`); });
    segs.push(cur);
    const last = hs[hs.length - 1];
    svg += `<g style="--h:${hue[k]}${gray(k)}" class="ln${dim ? " dim" : ""}${focus === k ? " on" : ""}">${segs.map((sg) => `<polyline points="${sg.join(" ")}"/>`).join("")}<circle cx="${x(last.i)}" cy="${y(last.r)}" r="4"/></g>`;
  }
  return svg + `<line class="hoverline" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/></svg>`;
}
// Laboon's wiki-style opening: what it is, where the name comes from, and its records
function laboonIntro() {
  const all = Object.entries(ELO.hist).flatMap(([k, hs]) => hs.map((p) => ({ k, ...p })));
  if (!all.length) return "";
  const hi = all.reduce((a, b) => (b.r > a.r ? b : a)), lo = all.reduce((a, b) => (b.r < a.r ? b : a)), jump = all.reduce((a, b) => (b.d > a.d ? b : a));
  // Weeks at No. 1: after each week, whoever is rated highest among that season's managers
  const atTop = {}; let run = { k: null, n: 0 }, best = { k: null, n: 0 };
  ELO.steps.forEach((st, i) => { const r = Object.entries(ELO.hist).map(([k, hs]) => { let p = null; for (const h of hs) if (h.i <= i && h.y === st.y) p = h; return p && { k, r: p.r }; }).filter(Boolean).sort((a, b) => b.r - a.r)[0];
    if (!r) return; atTop[r.k] = (atTop[r.k] || 0) + 1; run = run.k === r.k ? { k: r.k, n: run.n + 1 } : { k: r.k, n: 1 }; if (run.n > best.n) best = { ...run }; });
  const most = Object.entries(atTop).sort((a, b) => b[1] - a[1])[0];
  const when = (p) => `${p.y} week ${p.wk}`, fn = (k) => esc(D.managers[k].first);
  return `<div class="wiki" style="margin-bottom:12px"><article class="wikimain"><p><b>Laboon</b> is the Buckaroo Football League's all-time rating for its managers, kept since the league's first game in ${D.firstYear}. It is an Elo rating, the system chess uses: everyone starts at 1500, every game moves both managers, and beating a higher-rated manager is worth more than beating a lower-rated one. It is named for Laboon, the giant whale in <i>One Piece</i> who waited fifty years at the entrance to the Grand Line and never forgot a friend: like the whale, the rating remembers every game.</p>
    <p>Where <button class="mlink" data-go="odds">Luffy</button> forecasts the season ahead, Laboon keeps the record of the seasons behind, so it reads more like a résumé than a prediction. The highest rating ever reached is ${Math.round(hi.r)}, by ${fn(hi.k)} after ${when(hi)}; the lowest is ${Math.round(lo.r)}, by ${fn(lo.k)} after ${when(lo)}.${most ? ` ${fn(most[0])} has spent the most weeks at No. 1 (${most[1]})${best.k ? `, and the longest unbroken run on top is ${best.n} weeks by ${fn(best.k)}` : ""}.` : ""} The biggest gain from a single game is +${Math.round(jump.d)}, ${fn(jump.k)}'s win over ${fn(jump.opp)} in ${when(jump)}.</p></article>
    <aside class="infobox box ibd-only"><div class="ibhead">🐋 Laboon</div><div class="ibsub">Manager rating</div><table>
      <tr><th>Kind</th><td>Elo, starting at 1500</td></tr><tr><th>Since</th><td>${D.firstYear}</td></tr><tr><th>Games rated</th><td>${ELO.steps.length ? Object.values(ELO.hist).reduce((n, h) => n + h.length, 0) / 2 | 0 : 0}</td></tr>
      <tr><th colspan="2" class="ibsec">Records</th></tr><tr><th>Highest</th><td>${Math.round(hi.r)} <span class="muted">${mgrName(hi.k)}, ${hi.y}</span></td></tr><tr><th>Lowest</th><td>${Math.round(lo.r)} <span class="muted">${mgrName(lo.k)}, ${lo.y}</span></td></tr>
      ${most ? `<tr><th>Most weeks at No. 1</th><td>${mgrName(most[0])} <span class="muted">(${most[1]})</span></td></tr>` : ""}<tr><th>Biggest win</th><td>+${Math.round(jump.d)} <span class="muted">${mgrName(jump.k)}, ${jump.y}</span></td></tr>
    </table></aside></div>`;
}

function ratingsView() {
  const rows = Object.keys(ELO.hist).map((k) => { const hs = ELO.hist[k], last = hs[hs.length - 1], peak = hs.reduce((a, b) => (b.r > a.r ? b : a)), low = hs.reduce((a, b) => (b.r < a.r ? b : a));
    return { k, r: last.r, last, peak, low, n: hs.length, cur: last.y === lastYear }; }).sort((a, b) => b.cur - a.cur || b.r - a.r);
  const sgn = (d) => (d >= 0.5 ? `<span class="w">▲ ${Math.round(d)}</span>` : d <= -0.5 ? `<span class="l">▼ ${Math.round(-d)}</span>` : `<span class="muted">—</span>`);
  const when = (p) => `<span class="muted">${p.y} wk ${p.wk}</span>`;
  let rank = 0;
  const body = rows.map((x) => { if (x.cur) rank++; const L = x.last;
    return `<tr class="${state.eloFocus === x.k ? "sel" : ""}"><td class="n muted">${x.cur ? rank : ""}</td><td><button class="mlink team" data-elofocus="${x.k}" style="min-width:0">${mbadge(x.k, 1)}<span><b>${mgrName(x.k)}</b><small>${x.cur ? `${L.won === 1 ? "Beat" : L.won === 0 ? "Lost to" : "Tied"} ${mgrName(L.opp)} ${f1(L.pts)}–${f1(L.op)}` : `Last played ${L.y}`}</small></span></button></td>
      <td class="n"><b class="num">${Math.round(x.r)}</b></td><td class="n num">${sgn(L.d)}</td><td class="n num wide">${Math.round(x.peak.r)} ${when(x.peak)}</td><td class="n num wide">${Math.round(x.low.r)} ${when(x.low)}</td><td class="n num wide">${x.n}</td></tr>`; }).join("");
  // Biggest single-game swings: upsets the rating didn't see coming
  const chance = (p) => 1 / (1 + 10 ** ((p.oppR - p.pre) / 400));
  const ups = Object.entries(ELO.hist).flatMap(([k, hs]) => hs.map((p) => ({ k, ...p }))).filter((p) => p.won === 1).sort((a, b) => chance(a) - chance(b)).slice(0, 5);
  return `<div class="vhead"><div><div class="eyebrow">All-Time Ratings</div><h2>Laboon</h2></div></div>${laboonIntro()}<div class="vhead" style="margin-top:8px"><div><p class="muted">Hover over the chart (or tap it on a phone) to see everyone that week. Click a manager to highlight the line.</p></div></div>
  <div class="box oddswrap elowrap" style="padding:10px 8px 4px">${eloChart()}<div class="oddstip" hidden></div></div>
  <section style="margin-top:16px"><div class="box scroll"><table class="compact elotable"><thead><tr><th class="n">#</th><th>Manager</th><th class="n">Rating</th><th class="n">Last Game</th><th class="n wide">Peak</th><th class="n wide">Low</th><th class="n wide">Games</th></tr></thead><tbody>${body}</tbody></table></div></section>
  <section><h3>Biggest Upsets</h3><div class="box rec"><ol class="swing">${ups.map((p) => `<li><span>${mbadge(p.k, 1)} <b>${mgrName(p.k)}</b> beat ${mgrName(p.opp)} <span class="muted">· ${p.y} wk ${p.wk}${ELO.steps[p.i].po ? " · playoffs" : ""}</span><small class="ctx sub">${f1(p.pts)}–${f1(p.op)} with a ${Math.round(100 * chance(p))}% chance by rating</small></span><span class="num w">+${Math.round(p.d)}</span></li>`).join("")}</ol></div>
  <p class="note">Everyone starts at 1500, the league average. Each game moves both managers by up to 24 points (36 in the winners' bracket), more for an upset, less for an expected win; points scored don't count, only the result. Each new season pulls every rating halfway back to 1500, since rosters start over at the draft. Games go to whoever ran the team that week. On 2023 to 2025 it picked 58% of winners, so read it as a résumé, not a forecast.</p></section>`;
}

function h2h() {
  const ks = [...PEOPLE].sort((a, b) => D.managers[a].first.localeCompare(D.managers[b].first));
  const rec = (a, b) => { const g = games.filter((x) => x.mgr === a && x.oppMgr === b); const w = g.filter((x) => x.won).length, t = g.filter((x) => x.tie).length; return [w, g.length - w - t, t, g.length]; };
  return `<div class="vhead"><div><div class="eyebrow">All-Time</div><h2>Head-to-Head</h2><p>Read across: each row manager's record against each column manager. Playoff games included. Tap a record for that rivalry's page.</p></div></div>
  <div class="box scroll"><table class="h2h"><thead><tr><th></th>${ks.map((k) => `<th class="n" style="text-align:center">${mbadge(k, 1)}<br>${esc(D.managers[k].first)}</th>`).join("")}<th class="n">Total</th></tr></thead><tbody>
  ${ks.map((a) => { let W = 0, L = 0; const cells = ks.map((b) => { if (a === b) return `<td class="self"></td>`; const [w, l, t, n] = rec(a, b); W += w; L += l; return `<td class="c ${n && w > l ? "up" : n && w < l ? "dn" : ""}">${n ? `<button class="mlink" data-go="${rvKey(a, b)}" title="${esc(D.managers[a].first)}–${esc(D.managers[b].first)} rivalry">${w}-${l}${t ? "-" + t : ""}</button>` : "<span class=muted>–</span>"}</td>`; }).join("");
    return `<tr><td><button class="mlink team" data-go="mgr-${a}" style="min-width:0">${mbadge(a, 1)}<b>${mgrName(a)}${hasKick(a) ? "*" : ""}</b></button></td>${cells}<td class="n"><b>${W}-${L}</b></td></tr>`; }).join("")}
  </tbody></table></div>`;
}

// Win and losing streaks per manager, carried across seasons, playoffs included
// Streaks of 3+, carried across seasons, or within one season when given a year
function streaks(year) {
  const out = [];
  const ongoing = !year || !S[year].done;
  for (const k of PEOPLE) {
    const g = games.filter((x) => x.mgr === k && (!year || x.year === year)).sort((a, b) => a.year - b.year || a.wk - b.wk);
    let run = null;
    const close = (active) => { if (run && run.len >= 3) out.push({ ...run, active }); };
    g.forEach((x, i) => {
      const r = x.won ? "W" : x.tie ? "T" : "L";
      if (run && run.r === r) { run.len++; run.to = x; run.teams.add(x.nm); if (x.kick) run.kick = true; }
      else { close(false); run = r === "T" ? null : { mgr: k, r, len: 1, from: x, to: x, teams: new Set([x.nm]), kick: !!x.kick }; }
      if (i === g.length - 1) close(ongoing);
    });
  }
  return out;
}

