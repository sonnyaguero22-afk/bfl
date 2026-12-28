const D = window.LEAGUE;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Numbers with thousands separators (1,229.7)
const fmtN = (n, d) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const f1 = (n) => fmtN(Math.round(n * 10) / 10, 1);
const f2 = (n) => fmtN(n, 2);
const roman = (n) => ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"][n] || String(n);
const pct = (w, l, t) => (w + l + t ? (w + t / 2) / (w + l + t) : 0).toFixed(3).replace(/^0/, "");
const ord = (n) => n + (["th", "st", "nd", "rd"][((n % 100) - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
const posVar = (p) => `var(--pos-${(p || "").replace("/", "")})`;

// ---------- Model ----------
const lastYear = Math.max(...D.seasons.map((s) => s.year), D.firstYear);
const years = []; for (let y = D.firstYear; y <= lastYear; y++) years.push(y);
const S = Object.fromEntries(D.seasons.map((s) => [s.year, s]));
const mgrKeys = Object.keys(D.managers);
// Real people, without the "No manager" placeholder for a team that lost its owner
const PEOPLE = mgrKeys.filter((k) => k !== "nomanager");
const hue = Object.fromEntries(PEOPLE.map((k, i) => [k, Math.round((i * 360) / PEOPLE.length + 215) % 360]));
hue.nomanager = 0;
const gray = (k) => (k === "nomanager" ? ";--mgr-s:0%" : "");
// Who ran a team, and what it was called, in a given week (teams can change hands mid-season)
const eraAt = (t, wk) => { let e = (t.eras || [])[0] || null; for (const x of t.eras || []) if (wk >= x.from) e = x; return e; };
const mgrAt = (t, wk) => (eraAt(t, wk) || t).mgr;
// A team whose manager was kicked mid-season still counts for him, marked with an asterisk
const kickedAt = (t, wk) => !!(eraAt(t, wk) || {}).kicked;
const kickNote = (t) => { const e = (t.eras || []).find((x) => x.kicked); return e ? `Kicked for Inactivity after Wk ${e.from - 1}` : ""; };
const hasKick = (k) => D.seasons.some((s) => s.teams.some((t) => (t.eras || []).some((e) => e.kicked && e.mgr === k)));
// The name a team went by that week: its manager era's, else the one it had before any rename seen later in the season
const nameAt = (t, wk) => { const e = eraAt(t, wk); if (e) return e.name; const r = (t.renames || []).find((x) => wk < x.wk); return r ? r.from : t.name; };
const eraLine = (t) => kickNote(t) ? `${D.managers[t.mgr].name} · ${kickNote(t)}` : t.eras.map((e, i) => `${D.managers[e.mgr].name} ${i < t.eras.length - 1 ? `wk ${e.from}–${t.eras[i + 1].from - 1}` : `wk ${e.from}+`}`).join(" · ");

for (const s of D.seasons) {
  s.byId = Object.fromEntries(s.teams.map((t) => [t.id, t]));
  s.played = s.matchups.filter((m) => m.win !== null && !m.live);
  s.weeks = [...new Set(s.matchups.map((m) => m.wk))].sort((a, b) => a - b);
  // ESPN "weeks" (scoring periods) inside each matchup; playoff rounds can span two
  s.spans = (wk) => ((s.periods || {})[wk] || [wk]).map(Number).sort((a, b) => a - b);
  s.sp2mp = {};
  for (const mp in s.periods || {}) for (const sp of s.periods[mp]) s.sp2mp[sp] = +mp;
  // all-play record: how each team would do against every other team each week (regular season)
  const reg = s.played.filter((m) => m.wk <= s.regWeeks);
  const byWeek = {};
  for (const m of reg) { (byWeek[m.wk] = byWeek[m.wk] || []).push([m.h, m.hp], [m.a, m.ap]); }
  s.weekScores = byWeek;
  for (const t of s.teams) { t.apW = 0; t.apL = 0; t.apT = 0; t.high = 0; }
  for (const wk in byWeek) {
    const arr = byWeek[wk];
    const top = Math.max(...arr.map((x) => x[1]));
    for (const [id, p] of arr) {
      const t = s.byId[id];
      for (const [id2, p2] of arr) if (id2 !== id) { if (p > p2) t.apW++; else if (p < p2) t.apL++; else t.apT++; }
      if (p === top) t.high++;
    }
  }
  for (const t of s.teams) {
    const g = t.apW + t.apL + t.apT;
    t.expW = g ? ((t.apW + t.apT / 2) / g) * (t.w + t.l + t.t) : 0;
    t.luck = t.w - t.expW;
  }
  // Finished seasons by final place; otherwise by record, ties broken by head-to-head among the tied teams, then points for (the league's ESPN setting)
  const share = (t, group) => { let w = 0, n = 0; for (const m of s.matchups) { if (m.win === null || m.live || m.wk > s.regWeeks) continue; const me = m.h === t.id ? m.h : m.a === t.id ? m.a : null, opp = me && (m.h === t.id ? m.a : m.h); if (!me || !group.includes(opp)) continue; n++; if (m.win === t.id) w++; else if (m.win === 0) w += 0.5; } return n ? w / n : 0.5; };
  // Regular-season order: a finished season by its final regular-season rank (ESPN's seed, which already applied the tiebreakers)
  s.standings = [...s.teams].sort((a, b) => (s.done && a.seed && b.seed ? a.seed - b.seed : (b.w - a.w) || (() => { const g = s.teams.filter((t) => t.w === a.w).map((t) => t.id); return share(b, g) - share(a, g); })() || (b.pf - a.pf)));
}

// Every completed game, one row per side
const games = [];
for (const s of D.seasons) for (const m of s.played) {
  const po = m.tier && m.tier !== "NONE";
  const span = s.spans(m.wk).length;
  for (const [id, p, oid, op] of [[m.h, m.hp, m.a, m.ap], [m.a, m.ap, m.h, m.hp]]) {
    games.push({ year: s.year, wk: m.wk, tm: s.byId[id], mgr: mgrAt(s.byId[id], m.wk), nm: nameAt(s.byId[id], m.wk), kick: kickedAt(s.byId[id], m.wk), pts: p, opp: s.byId[oid], oppMgr: mgrAt(s.byId[oid], m.wk), oppNm: nameAt(s.byId[oid], m.wk), oppPts: op, won: m.win === id, tie: m.win === 0, po, tier: m.tier, span });
  }
}

// ---------- Player index: everyone who has been on a league roster ----------
// One page per player even when ESPN adds a suffix between seasons ("James Cook" → "James Cook III")
const slug = (n) => String(n).toLowerCase().replace(/[.']/g, "").replace(/\s+(jr|sr|ii|iii|iv|v)$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const sameName = (a, b) => slug(a) === slug(b);
const P = {};
const player = (n, pos, pro) => { const k = slug(n); const p = P[k] || (P[k] = { k, n, names: [], pos: "", pro: "", weeks: [], ev: [] }); p.n = n; if (!p.names.includes(n)) p.names.push(n); if (pos) p.pos = pos; if (pro) p.pro = pro; return p; };
// A matchup's NFL week is over once the matchup is final; in a two-week matchup each NFL week as soon as that week is over,
// not when the matchup is (Sonny saw the awards stuck for the whole semifinal round)
const weekOver = (m, sp) => m.win !== null || !!(m.leg && (sp < m.leg.sp || (sp === m.leg.sp && m.leg.over)));
// The whole league's NFL week over, for honors that compare everyone in it (Karoo's Player of the Week)
const weekFull = (s, sp) => { const mp = s.sp2mp[sp] ?? +sp; return s.matchups.filter((m) => m.wk === mp && m.a).every((m) => weekOver(m, +sp)); };
// A player's points count as soon as his own NFL game is over (fin; Sonny, December 2026: JSN's Friday night was still
// missing from the awards on Monday); full marks a week everyone has finished
for (const s of D.seasons) {
  for (const wk in s.lineups) {
    const full = weekFull(s, wk);
    const mp = s.sp2mp[wk] ?? +wk;
    for (const id in s.lineups[wk]) {
      // only weeks where that lineup actually counted in a game
      const gm = s.matchups.find((m) => m.wk === mp && (m.h === +id || m.a === +id) && (m.win !== null || m.live));
      if (!gm) continue;
      const t = s.byId[id];
      for (const e of s.lineups[wk][id]) player(e.n, e.pos, e.pro).weeks.push({ y: s.year, wk: +wk, t, mgr: mgrAt(t, mp), slot: e.slot, pts: e.pts, proj: e.proj, fin: e.g === "done" || weekOver(gm, +wk), full, start: e.slot !== "BN" && e.slot !== "IR" });
    }
  }
  for (const d of s.draft) { const t = s.byId[d.tm]; player(d.n, d.pos, d.pro).ev.push({ y: s.year, wk: 0, o: d.pk, rd: d.rd, rp: d.rp, type: "draft", t, mgr: mgrAt(t, 1), lab: "Draft", txt: `Drafted in round ${d.rd}, pick ${d.pk}${d.keeper ? " (keeper)" : ""}` }); }
  for (const m of s.moves) {
    const t = s.byId[m.tm];
    for (const x of m.drop) { const [n, pos] = x.split("|"); player(n, pos).ev.push({ y: s.year, wk: m.wk, o: m.date, type: "drop", t, mgr: mgrAt(t, m.wk), lab: `Wk ${m.wk}`, txt: "Dropped" }); }
    for (const x of m.add) { const [n, pos] = x.split("|"); player(n, pos).ev.push({ y: s.year, wk: m.wk, o: m.date + 1, type: "add", t, mgr: mgrAt(t, m.wk), lab: `Wk ${m.wk}`, txt: `Picked up off ${m.kind === "Waiver" ? "waivers" : "free agency"}${m.bid ? ` for $${m.bid}` : ""}` }); }
  }
  for (const tr of s.trades) for (const to in tr.got) {
    const t = s.byId[to], from = s.byId[tr.teams.find((x) => x !== +to)];
    for (const x of tr.got[to]) { const [n, pos] = x.split("|"); player(n, pos).ev.push({ y: s.year, wk: tr.wk - 0.5, o: 0, type: "trade", t, mgr: mgrAt(t, tr.wk), from, lab: `Before wk ${tr.wk}`, txt: `Traded over from ${nameAt(from, tr.wk)} (${D.managers[mgrAt(from, tr.wk)].first})` }); }
  }
}
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const PL = Object.values(P);
// The newest NFL week with player points that count (awards, League Leaders)
const lastCounted = (s) => Math.max(0, ...PL.flatMap((p) => p.weeks.filter((w) => w.y === s.year && w.full).map((w) => w.wk)));
// "through week 15", plus the week being played once some of its games are in
const throughWeek = (s) => { const wk = lastCounted(s), on = Math.max(0, ...PL.flatMap((p) => p.weeks.filter((w) => w.y === s.year && w.fin && !w.full).map((w) => w.wk)));
  return on ? `${wk ? `through week ${wk}, plus ` : ""}week ${on}'s finished games` : `through week ${wk}`; };
for (const p of PL) {
  p.ev.sort((a, b) => a.y - b.y || a.wk - b.wk || a.o - b.o);
  const st = p.weeks.filter((w) => w.start), bn = p.weeks.filter((w) => w.slot === "BN");
  p.ptsS = sum(st, (w) => w.pts); p.ptsB = sum(bn, (w) => w.pts); p.starts = st.length; p.benched = bn.length; p.wks = p.weeks.length;
  p.mgrs = [...new Set([...p.ev.map((e) => e.mgr), ...p.weeks.map((w) => w.mgr)])];
  p.adds = p.ev.filter((e) => e.type === "add").length; p.drops = p.ev.filter((e) => e.type === "drop").length;
  p.trades = p.ev.filter((e) => e.type === "trade").length; p.drafts = p.ev.filter((e) => e.type === "draft").length;
  p.years = [...new Set([...p.ev.map((e) => e.y), ...p.weeks.map((w) => w.y)])].sort();
}
// Per-manager view of a player
// Best pickups: players nobody drafted that season, picked up later, scored for the team that
// grabbed them. One row per player, team and season; only starts after the pickup count.
const PICKUP_MIN_STARTS = 3;
const PICKUPS = [];
for (const p of PL) {
  const seen = new Set();
  for (const e of p.ev) {
    if (e.type !== "add" || p.ev.some((d) => d.type === "draft" && d.y === e.y)) continue;
    const key = e.y + "|" + e.t.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const st = p.weeks.filter((w) => w.y === e.y && w.t.id === e.t.id && w.wk >= e.wk && w.start && w.fin);
    if (st.length < PICKUP_MIN_STARTS) continue;
    const pts = sum(st, (w) => w.pts), best = [...st].sort((a, b) => b.pts - a.pts)[0];
    PICKUPS.push({ p, y: e.y, wk: e.wk, t: e.t, mgr: e.mgr, starts: st.length, pts, ppg: pts / st.length, best });
  }
}
const pickupWho = (x) => `${posTag(x.p.pos)}${pn(x.p.n)}`;
const pickupSub = (x) => `Picked up by ${esc(x.t.name)} (${esc(D.managers[x.mgr].first)}) · ${x.y} wk ${x.wk} · ${x.starts} starts`;
const mgrPlayers = (k, keep) => PL.map((p) => { const ws = p.weeks.filter((w) => w.mgr === k && (!keep || keep(w))); return { p, wks: ws.length, starts: ws.filter((w) => w.start).length, ptsS: sum(ws.filter((w) => w.start), (w) => w.pts), ptsB: sum(ws.filter((w) => w.slot === "BN"), (w) => w.pts), years: [...new Set(ws.map((w) => w.y))] }; }).filter((x) => x.wks);

function mgrStats(k) {
  const g = games.filter((x) => x.mgr === k);
  const reg = g.filter((x) => !x.po);
  const w = reg.filter((x) => x.won).length, t = reg.filter((x) => x.tie).length, l = reg.length - w - t;
  const pw = g.filter((x) => x.po && x.tier === "WINNERS_BRACKET" && x.won).length;
  const pl = g.filter((x) => x.po && x.tier === "WINNERS_BRACKET" && !x.won && !x.tie).length;
  const seasons = D.seasons.filter((s) => s.teams.some((tm) => tm.mgr === k || (tm.eras || []).some((e) => e.mgr === k)));
  const titles = seasons.filter((s) => s.done && s.teams.some((tm) => tm.final === 1 && mgrAt(tm, 99) === k)).map((s) => s.year);
  const pf = reg.reduce((a, x) => a + x.pts, 0);
  const best = g.filter((x) => x.span === 1).sort((a, b) => b.pts - a.pts)[0];
  const worst = g.filter((x) => x.span === 1).sort((a, b) => a.pts - b.pts)[0];
  const playoffs = seasons.filter((s) => { const tm = s.teams.find((x) => x.mgr === k); return s.done && tm.seed && tm.seed <= s.playoffTeams; }).length;
  return { g, w, l, t, pw, pl, seasons, titles, pf, ppg: reg.length ? pf / reg.length : 0, best, worst, playoffs };
}

