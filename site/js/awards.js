// ---------- Awards: One Piece-named player awards for every season (finished seasons final, the current one "so far") ----------
const AWARDS = [
  ["king", "👑", "Pirate King", "Season MVP", "Most points as a starter, any position, playoffs included"],
  ["onepiece", "💎", "The One Piece", "Buckaroo Bowl MVP", "Top scorer for the champion in the Buckaroo Bowl"],
  ["nami", "🧭", "Nami", "Best QB", "Most points as a starter at quarterback; she steers the ship"],
  ["sanji", "🦵", "Sanji", "Best RB", "Most points as a starter at running back; he fights with his legs"],
  ["zoro", "⚔️", "Zoro", "Best WR", "Most points as a starter at receiver (whether or not he found the end zone on the first try)"],
  ["franky", "🔧", "Franky", "Best TE", "Most points as a starter at tight end; built like a tank"],
  ["usopp", "🎯", "Usopp", "Best K", "Most points as a starter at kicker; the sniper"],
  ["jinbe", "🌊", "Jinbe", "Best D/ST", "Most points as a starter at D/ST; the wall"],
  ["shanks", "🌅", "Shanks", "Rookie of the Year", "Most points as a starter by an NFL rookie, any position, playoffs included; a bet on the new era"],
  ["robin", "📜", "Robin", "Best Pickup", "Most points as a starter for the team that picked him up, before he left it; buried treasure"],
  ["sunny", "☀️", "Thousand Sunny", "Best Trade Acquisition", "Most points for the team that traded for him: his own as a starter, plus what he brought back if it traded him on"],
  ["merry", "🐑", "Going Merry", "Best Late-Round Pick", "Most points from a pick in round 8 or later (no kickers or defenses) for the team that drafted him: his own as a starter while he stayed, plus what his trade return scored for that team, trades down the line included"],
  ["chopper", "🩺", "Chopper", "Comeback Player", "Biggest jump in points per start from the first half of the season to the second (3+ starts in each)"],
  ["brook", "🎻", "Brook", "Bench King", "Most points left on the bench"],
  ["buggy", "🤡", "Buggy", "Biggest Bust", "A top-three-round pick who finished furthest below where he was drafted (all points while rostered)"],
  ["ace", "🍩", "Ace", "Most Costly Donut", "The biggest zero (or worse) from a starter in a loss, ranked by how much he was projected for; D/ST doesn't count"],
  ["kuro", "🐾", "Kuro", "Costliest Miss", "The starter whose miss cost a loss his projection would have won, ranked by how far it swung the win chance; donuts are Ace's, and D/ST doesn't count"],
  ["foxy", "🦊", "Foxy", "Worst Drop", "Most points as a starter for other teams after a team dropped him; it's charged to the team that let him go"],
  ["karoo", "🦆", "Karoo", "Player of the Week", "Most weeks as the league's top-scoring starter (Karoo's Player of the Week); a tie on weeks goes to more points in them"],
];
// Karoo's Player of the Week: each NFL week's top-scoring starter, from games that counted (two-week playoff rounds go week by week; ties share it)
const KAROO = {};
function karooWeeks(s) {
  if (KAROO[s.year]) return KAROO[s.year];
  const by = {};
  for (const p of PL) for (const w of p.weeks) if (w.y === s.year && w.full && w.start) { const mp = w.wk, k = `${mp}|${p.k}`; (by[k] = by[k] || { mp, p, t: w.t, pts: 0 }).pts += w.pts; }
  const all = Object.values(by), out = [];
  for (const mp of [...new Set(all.map((x) => x.mp))].sort((a, b) => a - b)) { const ws = all.filter((x) => x.mp === mp), hi = Math.max(...ws.map((x) => x.pts)); out.push(...ws.filter((x) => x.pts === hi)); }
  return (KAROO[s.year] = out);
}
// What getting a player was worth to a team: his points as its starter until he left and, if it traded him, what the return
// did for it, and so on down the line (Sonny, December 2026: Bucky Irving became Nabers and Kyren Williams, then Nabers
// became Swift, so Swift's points trace back to Bucky). A return is split evenly among the players sent for it. i is the
// event he arrived with; skip(player, team) leaves out one whose points already count elsewhere. The awards that didn't
// follow trades before this (all but Going Merry) do from 2026 on (noFlips), so no award already handed out changes hands
const FLIPS_FROM = 2026, noFlips = (s) => (s.year < FLIPS_FROM ? () => true : null);
function assetWorth(s, p, i, skip) {
  const ev = p.ev.filter((e) => e.y === s.year), e = ev[i], mp = (w) => s.sp2mp?.[w.wk] ?? w.wk;
  const end = ev.slice(i + 1).find((f) => f.type !== "add" || f.t.id !== e.t.id), from = Math.ceil(e.wk), to = end ? end.wk : 99;
  const ws = p.weeks.filter((w) => w.y === s.year && w.fin && w.start && w.t.id === e.t.id && mp(w) >= from && mp(w) < to), own = sum(ws, (w) => w.pts);
  let ret = 0, got = [];
  if (end && end.type === "trade" && end.from && end.from.id === e.t.id) { const wk = Math.ceil(end.wk), has = (tr, id, n) => (tr.got[id] || []).some((g) => sameName(g.split("|")[0], n));
    const tr = s.trades.find((x) => x.wk === wk && x.teams.includes(e.t.id) && has(x, end.t.id, p.n)), n = tr ? (tr.got[end.t.id] || []).length || 1 : 1;
    for (const g of tr ? tr.got[e.t.id] || [] : []) { const q = PL.find((z) => sameName(z.n, g.split("|")[0])); if (!q || (skip && skip(q, e.t))) continue;
      const qe = q.ev.filter((f) => f.y === s.year), k = qe.findIndex((f) => f.type === "trade" && f.t.id === e.t.id && Math.ceil(f.wk) === wk); if (k < 0) continue;
      const v = assetWorth(s, q, k, skip); ret += (v.own + v.ret) / n; got.push(...(v.own > 0 ? [q.n] : []), ...v.got); } }
  return { own, ret, got: [...new Set(got)], n: ws.length, pts: own + ret, from };
}
const viaTrade = (x) => (x.ret ? ` (${f1(x.own)} his own, ${f1(x.ret)} from what he was traded for: ${andList(x.got)})` : "");
// The year a player came into the NFL (archive/rookies.json, from ESPN: his draft year, or his first season if undrafted)
const rookieYear = (p) => [p.n, ...(p.names || [])].map((n) => (D.rookies || {})[n]).find(Boolean);
const AW = {};
function seasonAwards(s) {
  if (AW[s.year]) return AW[s.year];
  const out = {}, y = s.year, n = s.teams.length;
  const rows = PL.map((p) => ({ p, ws: p.weeks.filter((w) => w.y === y && w.fin) })).filter((x) => x.ws.length);
  const stPts = (ws) => sum(ws.filter((w) => w.start), (w) => w.pts);
  // A player's points count wherever he scored them; the credit goes to the team that has him now (or had him last that season)
  const holder = (p) => { const ws = p.weeks.filter((w) => w.y === y); return ws.length ? ws.reduce((a, b) => (b.wk > a.wk ? b : a)).t : null; };
  // The winner plus the top five (one entry per player), like MVP voting; sc is the number each was ranked by
  const SC = { kuro: (v) => `${Math.round(v)}% swing`, chopper: (v) => `+${f1(v)} per start`, buggy: (v) => `${v} spots`, karoo: (v) => `${Math.floor(v)}×` };
  const best = (key, list, val, stat) => { const seen = new Set(), ranked = list.filter((x) => val(x) != null && val(x) > 0).sort((a, b) => val(b) - val(a)).filter((x) => !seen.has(x.p) && seen.add(x.p)), top = ranked[0];
    if (top) out[key] = { p: top.p, t: top.t || holder(top.p), stat: stat(top), x: top, v: val(top), top5: ranked.slice(0, 5).map((x) => ({ p: x.p, t: x.t || holder(x.p), stat: stat(x), sc: (SC[key] || f1)(val(x)) })) }; };
  best("king", rows, (x) => stPts(x.ws), (x) => `${f1(stPts(x.ws))} pts in ${x.ws.filter((w) => w.start).length} starts`);
  for (const [key, pos] of [["nami", "QB"], ["sanji", "RB"], ["zoro", "WR"], ["franky", "TE"], ["usopp", "K"], ["jinbe", "D/ST"]])
    best(key, rows.filter((x) => x.p.pos === pos), (x) => stPts(x.ws), (x) => `${f1(stPts(x.ws))} pts in ${x.ws.filter((w) => w.start).length} starts`);
  // Shanks: the best of that year's NFL rookies
  best("shanks", rows.filter((x) => rookieYear(x.p) === y), (x) => stPts(x.ws), (x) => `${f1(stPts(x.ws))} pts in ${x.ws.filter((w) => w.start).length} starts as a rookie`);
  best("brook", rows, (x) => sum(x.ws.filter((w) => w.slot === "BN"), (w) => w.pts), (x) => `${f1(sum(x.ws.filter((w) => w.slot === "BN"), (w) => w.pts))} pts on the bench`);
  // The One Piece: the champion's top starter in the Bowl
  const champ = s.done && s.teams.find((t) => t.final === 1);
  if (champ) { const sps = s.spans(bowlWeek(s)); best("onepiece", rows.map((x) => ({ ...x, t: champ, bw: x.ws.filter((w) => w.start && w.t.id === champ.id && sps.includes(w.wk)) })).filter((x) => x.bw.length), (x) => sum(x.bw, (w) => w.pts), (x) => `${f1(sum(x.bw, (w) => w.pts))} pts in the Bowl`); }
  // Robin and Thousand Sunny: what he was worth to the team that got him, trades down the line included (assetWorth)
  const stint = (type) => rows.flatMap((x) => { const ev = x.p.ev.filter((e) => e.y === y); return ev.map((e, i) => { if (e.type !== type) return null;
    if (type === "add" && ev.slice(0, i).some((f) => f.type === "draft" && f.t.id === e.t.id)) return null; // his own draft pick back, not a pickup
    return { p: x.p, t: e.t, wk: Math.ceil(e.wk), ...assetWorth(s, x.p, i, noFlips(s)) }; }).filter(Boolean); });
  best("robin", stint("add"), (x) => x.pts, (x) => `${f1(x.pts)} pts${x.ret ? "" : ` in ${x.n} starts`} after a week ${x.wk} pickup${viaTrade(x)}`);
  best("sunny", stint("trade"), (x) => x.pts, (x) => `${f1(x.pts)} pts${x.ret ? "" : ` in ${x.n} starts`} after the week ${x.wk} trade${viaTrade(x)}`);
  // Going Merry: a pick from round 8 on, for the team that drafted him, the same way. The Thousand Sunny winner's points
  // already won an award, so they don't count again here
  const sunnyOut = (q, tm) => !!out.sunny && out.sunny.p === q && out.sunny.t === tm;
  best("merry", rows.filter((x) => x.p.pos !== "K" && x.p.pos !== "D/ST").flatMap((x) => x.p.ev.filter((e) => e.y === y).map((e, i) =>
    (e.type === "draft" && e.rd >= 8 ? { p: x.p, t: e.t, rd: e.rd, ...assetWorth(s, x.p, i, sunnyOut) } : null)).filter(Boolean)),
    (x) => x.pts, (x) => `${f1(x.pts)} pts from a round ${x.rd} pick${x.ret ? viaTrade(x) : ` in ${x.n} starts`}`);
  // Foxy: what a dropped player scored as a starter for other teams from the week of the drop on, charged to the team that dropped him
  best("foxy", rows.flatMap((x) => x.p.ev.filter((e) => e.y === y && e.type === "drop").map((e) => { const ws = x.ws.filter((w) => w.start && w.t.id !== e.t.id && w.wk >= e.wk);
    return ws.length ? { p: x.p, t: e.t, pts: sum(ws, (w) => w.pts), n: ws.length, wk: e.wk } : null; }).filter(Boolean)),
    (x) => x.pts, (x) => `${f1(x.pts)} pts in ${x.n} starts elsewhere after a week ${x.wk} drop`);
  // Karoo: the most weeks as Karoo's Player of the Week (points in those weeks break a tie)
  const kc = new Map(); for (const x of karooWeeks(s)) (kc.get(x.p) || kc.set(x.p, []).get(x.p)).push(x);
  best("karoo", [...kc].map(([p, kw]) => ({ p, ws: [], kw })), (x) => x.kw.length + sum(x.kw, (w) => w.pts) / 1e4,
    (x) => `${x.kw.length} ${x.kw.length === 1 ? "week" : "weeks"}: ${x.kw.map((w) => `${f1(w.pts)} in wk ${w.mp}`).join(", ")}`);
  // Chopper: first half vs second half points per start
  const mid = s.regWeeks / 2;
  best("chopper", rows.map((x) => { const st = x.ws.filter((w) => w.start), a = st.filter((w) => (s.sp2mp?.[w.wk] ?? w.wk) <= mid), b = st.filter((w) => (s.sp2mp?.[w.wk] ?? w.wk) > mid);
    return a.length >= 3 && b.length >= 3 ? { ...x, a: sum(a, (w) => w.pts) / a.length, b: sum(b, (w) => w.pts) / b.length } : null; }).filter(Boolean),
    (x) => x.b - x.a, (x) => `${f1(x.a)} → ${f1(x.b)} pts per start`);
  // Buggy: top-three-round picks, drafted spot vs where his points ranked among everyone rostered
  const tot = rows.map((x) => ({ ...x, tot: sum(x.ws, (w) => w.pts) })).sort((a, b) => b.tot - a.tot);
  const rk = new Map(tot.map((x, i) => [x.p, i + 1]));
  best("buggy", PL.map((p) => { const d = p.ev.find((e) => e.y === y && e.type === "draft"); if (!d || d.o > n * 3) return null; const r = rk.get(p) || tot.length + 1; return { p, t: d.t, ws: [], pk: d.o, r }; }).filter(Boolean),
    (x) => x.r - x.pk, (x) => `Pick ${x.pk}, finished ${ordinal(x.r)} in points`);
  // Ace: zeros in a starting lineup, worst first: lost games his projection would have won, then by projection
  const donuts = rows.filter((x) => x.p.pos !== "D/ST").flatMap((x) => x.ws.filter((w) => w.start && w.pts <= 0).map((w) => { const mp = s.sp2mp?.[w.wk] ?? w.wk, m = s.matchups.find((g) => g.wk === mp && (g.h === w.t.id || g.a === w.t.id));
    const lost = m && m.win !== null && m.win !== w.t.id && m.win !== 0, margin = m ? Math.abs(m.hp - m.ap) : 0;
    return { p: x.p, t: w.t, w, lost, open: !!m && m.win === null, margin, flip: lost && (w.proj || 0) > margin, cost: (lost ? 1000 : 0) + (w.proj || 0) }; }));
  const seenD = new Set(), aceList = donuts.sort((a, b) => b.cost - a.cost).filter((x) => !seenD.has(x.p) && seenD.add(x.p)), ace = aceList[0];
  const aceStat = (x) => `Week ${x.w.wk}: ${f1(x.w.pts)} on a ${f1(x.w.proj || 0)} projection, ${x.lost ? `in ${aNum(f1(x.margin))} ${f1(x.margin)}-point loss${x.flip ? " (his projection would have won it)" : ""}` : x.open ? "in a game still being played" : "in a win"}`;
  if (ace) out.ace = { p: ace.p, t: ace.t, x: ace, stat: `${aceStat(ace)} · ${donuts.length} donuts started league-wide`, top5: aceList.slice(0, 5).map((x) => ({ p: x.p, t: x.t, stat: aceStat(x), sc: `${f1(x.w.proj || 0)} proj` })) };
  // Kuro: a starter who scored, but so far under his projection that it cost his team a game hitting it would have won.
  // Ranked by the win chance he took away: with his projection in the lineup against with what he really scored
  const proj = (sps, id) => sum(sps.flatMap((sp) => ((s.lineups[sp] || {})[id] || []).filter((q) => q.slot !== "BN" && q.slot !== "IR")), (q) => q.proj || 0);
  best("kuro", rows.filter((x) => x.p.pos !== "D/ST").flatMap((x) => x.ws.filter((w) => w.start && w.pts > 0 && w.proj > w.pts).map((w) => {
    const mp = s.sp2mp?.[w.wk] ?? w.wk, m = s.matchups.find((g) => g.wk === mp && (g.h === w.t.id || g.a === w.t.id));
    if (!m || !m.a || m.win === null || m.win === 0 || m.win === w.t.id) return null;
    const margin = Math.abs(m.hp - m.ap), miss = w.proj - w.pts; if (miss <= margin) return null;
    const sps = s.spans(mp), edge = proj(sps, w.t.id) - proj(sps, m.h === w.t.id ? m.a : m.h), sd = KURO_SD * Math.sqrt(sps.length);
    return { p: x.p, t: w.t, w, margin, swing: 100 * (Phi(edge / sd) - Phi((edge - miss) / sd)) }; }).filter(Boolean)),
    (x) => x.swing, (x) => `Week ${x.w.wk}: ${f1(x.w.pts)} on ${aNum(f1(x.w.proj))} ${f1(x.w.proj)} projection, in ${aNum(f1(x.margin))} ${f1(x.margin)}-point loss; the miss cost ${Math.round(x.swing)}% of the win chance`);
  return (AW[y] = out);
}
const KURO_SD = 31; // how far a one-week margin strays from the two lineups' projections (odds.js)
const ordinal = (k) => k + (["th", "st", "nd", "rd"][(k % 100 - 20) % 10] || ["th", "st", "nd", "rd"][k % 100] || "th");
// A player's awards from finished seasons
const awardsOf = (p) => D.seasons.filter((s) => s.done).flatMap((s) => { const a = seasonAwards(s); return AWARDS.filter(([k]) => a[k] && a[k].p === p).map(([k, e, nm]) => ({ k, e, nm, y: s.year })); });
// ---------- Manager awards: things a title doesn't measure, one per season ----------
const MGR_AWARDS = [
  ["vegapunk", "🧪", "Vegapunk", "Best Draft", "Most points from his draft picks: as his starters, plus what they brought back in trades"],
  ["wapol", "🍽️", "Wapol", "Waiver King", "Most points from players he picked up: as his starters, plus what they brought back in trades; he'll eat anything"],
  ["doflamingo", "🦩", "Doflamingo", "Trade Shark", "Biggest points edge from trades: what he got scored for him minus what he gave up scored for them, from the trade on"],
  ["blackbeard", "🏴‍☠️", "Blackbeard", "Luckiest", "Most regular-season wins while scoring below that week's median (a tie goes to whoever was further below)"],
  ["bonclay", "🦢", "Bon Clay", "Unluckiest", "Most regular-season losses while scoring above that week's median (a tie goes to whoever was further above)"],
  ["bellamy", "🙃", "Bellamy", "Lineup Blunders", "Most losses where one of his benched players outscored the margin (a tie goes to whoever left more on the bench)"],
  ["marco", "🔥", "Marco", "Biggest Laboon Climber", "The biggest rise in Laboon rating over the season"],
  ["rayleigh", "🫧", "Rayleigh", "Manager of the Week", "Most weeks as Rayleigh's Manager of the Week, the week's top score (regular season); a tie on weeks goes to more points in them"],
];
const MAW = {};
// Rayleigh's Manager of the Week: each regular-season week's top score (single-week games; a tie shares it), the weeks that
// also pay ฿5M of bounty, for the managers what Karoo's Player of the Week is for the players
const MOW = {};
function mowWeeks(s) {
  if (MOW[s.year]) return MOW[s.year];
  const by = {};
  for (const m of s.played) { if (!m.a || (m.tier && m.tier !== "NONE") || s.spans(m.wk).length !== 1) continue;
    if (!weekFull(s, m.wk)) continue; // not before every game that week is final
    for (const [id, p] of [[m.h, m.hp], [m.a, m.ap]]) (by[m.wk] = by[m.wk] || []).push({ wk: m.wk, k: mgrAt(s.byId[id], m.wk), t: s.byId[id], p }); }
  const out = []; for (const wk of Object.keys(by).map(Number).sort((a, b) => a - b)) { const hi = Math.max(...by[wk].map((x) => x.p)); out.push(...by[wk].filter((x) => x.p === hi)); }
  return (MOW[s.year] = out);
}
function seasonMgrAwards(s) {
  if (MAW[s.year]) return MAW[s.year];
  const y = s.year, out = {}, add = (o, k, v) => { if (k && k !== "nomanager") o[k] = (o[k] || 0) + v; };
  // One winner each: ties on a count go to the bigger tiebreak total (tb)
  const top = (key, o, stat, tb = {}) => { const r = Object.keys(o).filter((x) => o[x] > 0).sort((a, b) => o[b] - o[a] || (tb[b] || 0) - (tb[a] || 0)), k = r[0]; if (k) out[key] = { ks: [k], stat: stat(o[k], k), top5: r.slice(0, 5).map((m) => ({ k: m, stat: stat(o[m], m), sc: `${key === "doflamingo" || key === "marco" ? "+" : ""}${Number.isInteger(o[m]) ? o[m] : f1(o[m])}` })) }; };
  const mpOf = (w) => s.sp2mp?.[w.wk] ?? w.wk;
  // Drafted, picked up and traded-for players: points as a starter for that team while they stayed
  const draft = {}, waiver = {}, trade = {}, flip = {};
  for (const p of PL) {
    const ev = p.ev.filter((e) => e.y === y), ws = p.weeks.filter((w) => w.y === y && w.fin && w.start);
    ev.forEach((e, i) => {
      const end = ev.slice(i + 1).find((f) => f.type !== "add" || f.t.id !== e.t.id), from = Math.ceil(e.wk), to = end ? end.wk : 99;
      const pts = sum(ws.filter((w) => w.t.id === e.t.id && mpOf(w) >= from && mpOf(w) < to), (w) => w.pts);
      // A manager who drops his own draft pick and picks him back up still has his draft pick, not a waiver find
      const ownPick = e.type === "add" && ev.slice(0, i).some((f) => f.type === "draft" && f.t.id === e.t.id);
      // Picks and pickups count what they brought back in trades too; trades themselves already count each player once
      if (e.type !== "trade" && e.type !== "drop") { const v = assetWorth(s, p, i, noFlips(s)), mine = e.type === "draft" || ownPick; add(mine ? draft : waiver, e.mgr, v.pts); add(flip, `${mine ? "d" : "w"}|${e.mgr}`, v.ret); }
      if (e.type === "trade") { add(trade, e.mgr, pts); if (e.from) add(trade, mgrAt(e.from, from), -pts); } // each side gains what its new players scored and loses what the other side's did
    });
  }
  const flipped = (d, k) => (flip[`${d}|${k}`] ? `, ${f1(flip[`${d}|${k}`])} of them through trades` : "");
  top("vegapunk", draft, (v, k) => `${f1(v)} pts from his picks${flipped("d", k)}`);
  top("wapol", waiver, (v, k) => `${f1(v)} pts from pickups${flipped("w", k)}`);
  if (s.trades.length) top("doflamingo", trade, (v) => `+${f1(v)} pts on his trades`);
  // Luck: wins below the week's median, losses above it (regular season)
  const lucky = {}, unlucky = {}, blunder = {}, luckBy = {}, unluckBy = {}, blunderBy = {};
  for (let wk = 1; wk <= s.regWeeks; wk++) {
    const ms = s.played.filter((m) => m.wk === wk && m.a); if (!ms.length) continue;
    const sc = ms.flatMap((m) => [m.hp, m.ap]).sort((a, b) => a - b), med = (sc[(sc.length - 1) >> 1] + sc[sc.length >> 1]) / 2;
    for (const m of ms) for (const [id, me, them] of [[m.h, m.hp, m.ap], [m.a, m.ap, m.hp]]) {
      const k = mgrAt(s.byId[id], wk);
      if (m.win === id && me < med) { add(lucky, k, 1); add(luckBy, k, med - me); }
      if (m.win !== id && m.win !== 0 && me > med) { add(unlucky, k, 1); add(unluckBy, k, me - med); }
    }
  }
  // Blunders: losses (any week) where a benched player alone outscored the margin
  for (const m of s.played.filter((m) => m.a)) for (const [id, lost] of [[m.h, m.win === m.a], [m.a, m.win === m.h]]) {
    if (!lost) continue;
    const bench = s.spans(m.wk).flatMap((sp) => ((s.lineups[sp] || {})[id] || []).filter((q) => q.slot === "BN"));
    const margin = Math.abs(m.hp - m.ap), best = Math.max(0, ...bench.map((q) => q.pts));
    if (best > margin) { add(blunder, mgrAt(s.byId[id], m.wk), 1); add(blunderBy, mgrAt(s.byId[id], m.wk), best - margin); }
  }
  top("blackbeard", lucky, (v, k) => `${v} win${v === 1 ? "" : "s"} with a below-median score, ${f1(luckBy[k])} pts under in all`, luckBy);
  top("bonclay", unlucky, (v, k) => `${v} loss${v === 1 ? "" : "es"} with an above-median score, ${f1(unluckBy[k])} pts over in all`, unluckBy);
  top("bellamy", blunder, (v, k) => `${v} loss${v === 1 ? "" : "es"} a benched player could have flipped, by ${f1(blunderBy[k])} pts in all`, blunderBy);
  // Marco: Laboon change over the season
  const climb = {};
  for (const [k, hs] of Object.entries(ELO.hist)) { const h = hs.filter((x) => x.y === y); if (h.length) climb[k] = h[h.length - 1].r - h[0].pre; }
  top("marco", climb, (v) => `+${Math.round(v)} Laboon`);
  const mow = {}, mowPts = {}; for (const x of mowWeeks(s)) if (x.k !== "nomanager") { mow[x.k] = (mow[x.k] || 0) + 1; mowPts[x.k] = (mowPts[x.k] || 0) + x.p; }
  top("rayleigh", mow, (v, k) => `${v} week${v === 1 ? "" : "s"} as Manager of the Week, ${f1(mowPts[k])} pts in them`, mowPts);
  return (MAW[y] = out);
}
const mgrAwardsOf = (k) => D.seasons.filter((s) => s.done).flatMap((s) => { const a = seasonMgrAwards(s); return MGR_AWARDS.filter(([key]) => a[key] && a[key].ks.includes(k)).map(([key, e, nm, cat]) => ({ key, e, nm, cat, y: s.year, stat: a[key].stat })); });

// The top five behind an award, folded away under its card
const topFive = (list, who, sub = () => "") => (list && list.length > 1 ? `<details class="top5"><summary>Top ${list.length}</summary><ol>${list.map((r, i) => `<li${i ? "" : ' class="win"'}><span>${who(r)}${r.sc != null ? ` <span class="muted sc">(${r.sc})</span>` : ""}</span><small class="muted">${sub(r)}${r.stat.replace(/ · .*$/, "")}</small></li>`).join("")}</ol></details>` : "");
function awardsView(kind) {
  const ys = D.seasons.filter((s) => s.done || s.played.length).map((s) => s.year).reverse();
  const y = ys.includes(+state.awYear) ? +state.awYear : ys[0];
  const s = S[y], mgr = kind === "m";
  const bar = `<div class="weekbar" style="margin:0">${ys.map((yy) => `<button data-awyear="${yy}" aria-current="${yy === y}">${yy}</button>`).join("")}</div>`;
  let cards;
  if (mgr) { const ma = seasonMgrAwards(s);
    cards = MGR_AWARDS.filter(([k]) => ma[k]).map(([k, e, nm, cat, why]) => `<div class="box award${k === "bellamy" ? " shame" : ""}" title="${esc(why)}"><span class="awtro">${trophy(k, 1)}</span><div class="k">${e} ${awLink(k)} <span class="muted">· ${cat}</span></div><div class="who">${ma[k].ks.map((m) => `${mbadge(m, 1)} <button class="mlink" data-go="mgr-${m}">${mgrName(m)}</button>`).join(" ")}</div><small>${ma[k].stat}</small>${topFive(ma[k].top5, (r) => `${mbadge(r.k, 1)} <button class="mlink" data-go="mgr-${r.k}">${mgrName(r.k)}</button>`)}</div>`).join(""); }
  else { const a = seasonAwards(s);
    cards = AWARDS.filter(([k]) => a[k]).map(([k, e, nm, cat, why]) => { const x = a[k];
      return `<div class="box award${k === "ace" || k === "buggy" || k === "foxy" || k === "kuro" ? " shame" : k === "king" || k === "onepiece" ? " top" : ""}" title="${esc(why)}"><span class="awtro">${trophy(k, 1)}</span><div class="k">${e} ${awLink(k)} <span class="muted">· ${cat}</span></div><div class="who">${posTag(x.p.pos)}${pn(x.p.n)}</div><small class="muted">${k === "foxy" ? "Dropped by " : ""}${badge(x.t, 1)} ${esc(x.t.name)} · ${mgrName(x.t.mgr)}</small><small>${x.stat}</small>${topFive(x.top5, (r) => `${posTag(r.p.pos)}${pn(r.p.n)}`, (r) => `${esc(r.t.name)} · `)}</div>`; }).join(""); }
  const list = mgr ? MGR_AWARDS : AWARDS;
  return `<div class="vhead"><div><div class="eyebrow">${s.done ? `Buckaroo Bowl ${roman(y - D.firstYear + 1)} · ${y}` : `${y} · ${throughWeek(s)}`}</div><h2>${mgr ? "Manager" : "Player"} Awards</h2><p>${mgr ? "The things a title doesn't measure, named for the Strawhats' friends and foes." : "The season's best (and worst) players, named for the Strawhats and friends."} ${s.done ? "" : `The season isn't over, so these are the leaders so far. ${mgr ? "Points count" : "Numbers count"} as soon as a player's game is over${mgr ? "; luck, blunders, Laboon and weekly honors wait for the whole matchup" : "; Player of the Week waits for the whole week"}.`}</p></div>${bar}</div>
  <div class="awgrid">${cards || `<p class="muted">Nothing to award yet.</p>`}</div>
  <section><h3>How They're Decided</h3><div class="box rec"><ol class="swing">${list.map(([k, e, nm, cat, why]) => `<li><span>${e} <b>${awLink(k)}</b> <span class="muted">· ${cat}</span><small class="ctx sub">${esc(why)}</small></span></li>`).join("")}</ol></div>
  <p class="note">${mgr ? "Luck and blunders count regular-season weeks (blunders count playoffs too). Every award has one winner; a tie on a count goes to the bigger margin." : "Points count only in weeks a lineup played a game, playoffs and consolation games included. The team shown is the one that has him now (or had him last that season); for Foxy, it's the team that dropped him."}</p>${mgr ? "" : `<p class="note">Every game's ${OW.bounty[0]} ${owLink("bounty", "Bounty Board")}, presented by ${owLink("baratie", "the Baratie")} ${OW.baratie[0]}, is graded too: ${OW.gear5[0]} ${owLink("gear5")} and ${OW.seastone[0]} ${owLink("seastone")}.</p>`}</section>`;
}

// ---------- Award pages: one wiki-style article per award, with every winner ----------
const AW_NAMED = {
  king: "Named for the title Luffy has chased since the first chapter: King of the Pirates, last held by Gol D. Roger.",
  onepiece: "Named for Gol D. Roger's treasure, the prize waiting at the end of the Grand Line.",
  nami: "Named for the Strawhats' navigator. She steers the ship; a quarterback steers the offense.",
  sanji: "Named for the Strawhats' cook, who fights only with his legs.",
  zoro: "Named for the Strawhats' swordsman, whose famously bad sense of direction makes him an interesting choice for a route runner.",
  franky: "Named for the Strawhats' cyborg shipwright, built like a tank.",
  usopp: "Named for the Strawhats' sniper, deadly accurate from long range.",
  jinbe: "Named for the Strawhats' helmsman, a Fish-Man Karate master and the crew's wall.",
  shanks: "Named for Red-Haired Shanks, who gave up an arm to save a boy named Luffy, handed him the straw hat and called it a bet on the new era.",
  robin: "Named for the Strawhats' archaeologist, who digs up what history buried.",
  sunny: "Named for the Thousand Sunny, the ship Franky built to replace the Going Merry: the upgrade you trade for.",
  merry: "Named for the Going Merry, the Strawhats' first ship: small, humble, never built for the Grand Line, and it carried its crew further than anyone thought it could. The late-round pick that does the same.",
  chopper: "Named for the Strawhats' doctor, who gets people back on their feet.",
  brook: "Named for the Strawhats' musician, a skeleton who waited decades on his own, like points left on a bench.",
  buggy: "Named for Buggy the Clown, who keeps rising in rank without ever quite earning it.",
  ace: "Named for Portgas D. Ace. Around the league, a zero is a donut, and a donut is an Ace.",
  kuro: "Named for Captain Kuro, who spent three years on the perfect plan and watched it fall apart at the very end. A projection is only a plan.",
  foxy: "Named for Foxy the Silver Fox, whose Davy Back Fights let him walk off with another crew's members: the player you sent to Impel Down (the waiver wire) whom someone else broke out.",
  karoo: "Named for Karoo, Princess Vivi's loyal super spot-billed duck, the fastest runner in the Alabasta desert, who shows up when it counts.",
  vegapunk: "Named for Dr. Vegapunk, the world's greatest scientist, who plans everything years ahead.",
  wapol: "Named for Wapol, the king of Drum Island whose Devil Fruit lets him eat anything, including what everyone else threw away.",
  doflamingo: "Named for Donquixote Doflamingo, the underworld broker who deals in everything.",
  blackbeard: "Named for Marshall D. Teach, who keeps stumbling into power other people earned.",
  bonclay: "Named for Mr. 2 Bon Clay, who gives everything for his friends and gets nothing back.",
  bellamy: "Named for Bellamy the Hyena, who picks the wrong fight every time.",
  marco: "Named for Marco the Phoenix, who rises from the flames.",
  rayleigh: "Named for Silvers Rayleigh, the Dark King: the Pirate King's right hand, who coats ships for the deep at Sabaody and taught a captain how to win. The week's best-run team is his.",
};
const AW_DEF = {
  king: "the player who scores the most fantasy points as a starter over the whole season, playoffs included",
  onepiece: "the player who scores the most for the champion in the Buckaroo Bowl",
  nami: "the quarterback who scores the most points as a starter", sanji: "the running back who scores the most points as a starter",
  zoro: "the wide receiver who scores the most points as a starter", franky: "the tight end who scores the most points as a starter",
  usopp: "the kicker who scores the most points as a starter", jinbe: "the defense that scores the most points as a starter",
  shanks: "the NFL rookie who scores the most points as a starter, playoffs included",
  robin: "the player who scores the most for the team that picked him up off the wire",
  sunny: "the player worth the most to the team that traded for him: his own points as a starter, plus what he brought back if it traded him on",
  merry: "the late-round pick (round 8 or later, not a kicker or defense) worth the most to the team that drafted him: his own points as a starter while he stayed, plus what his trade return scored for that team if it traded him, trades down the line included",
  chopper: "the player with the biggest jump in points per start from the first half of the season to the second",
  brook: "the player who scores the most points while sitting on a bench",
  buggy: "the early-round pick who finishes furthest below where he was drafted",
  ace: "the starter whose zero hurt the most: the highest-projected player to score nothing (or less) in a loss",
  kuro: "the starter whose miss cost the most: he scored, but so far under his projection that his team lost a game hitting it would have won, ranked by how far the miss swung the win chance",
  foxy: "the player who scores the most for other teams after being dropped; the award is charged to the team that dropped him",
  karoo: "the player named Karoo's Player of the Week, the league's top-scoring starter in a week, the most times",
  vegapunk: "the manager whose draft picks bring him the most points, as his starters and through what he traded them for", wapol: "the manager who gets the most out of the waiver wire, pickups he flipped in trades included",
  doflamingo: "the manager who comes out furthest ahead on trades",
  blackbeard: "the manager who wins the most games he had no business winning, with a score below that week's median",
  bonclay: "the manager who loses the most games he should have won, with a score above that week's median",
  bellamy: "the manager who loses the most games with the answer sitting on his bench",
  marco: "the manager whose Laboon rating climbs the most over the season",
  rayleigh: "the manager named Rayleigh's Manager of the Week, the week's top score in the regular season, the most times",
};
const awInfo = (k) => { const a = AWARDS.find((x) => x[0] === k); if (a) return { k, e: a[1], nm: a[2], cat: a[3], why: a[4], mgr: false }; const m = MGR_AWARDS.find((x) => x[0] === k); return m && { k, e: m[1], nm: m[2], cat: m[3], why: m[4], mgr: true }; };
// "the Pirate King" but "The One Piece" (its name already has the article)
const theAw = (k) => (/^The /.test(awInfo(k).nm) ? awLink(k) : `the ${awLink(k)}`);
const awLink = (k, label) => `<button class="mlink awl" data-go="aw-${k}">${label ?? awInfo(k).nm}</button>`;
// ---------- Trophies: a statue per award (SVG), on award pages, award cards and trophy cases ----------
// Symbols only, never the characters; only the Buckaroo Bowl is gold, the awards are silver and the busts and blunders bronze
const trDefs = (id, metal) => {
  const M = metal === "bronze" ? ["#ffd9b0", "#c98a4b", "#7a4a1f", "#4a2a10"] : metal === "silver" ? ["#ffffff", "#d4d9e0", "#8c95a1", "#4b525c"] : ["#fff6c8", "#f2c94c", "#b8862b", "#6e4a12"];
  return `<defs>
  <linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${M[0]}"/><stop offset=".35" stop-color="${M[1]}"/><stop offset=".7" stop-color="${M[2]}"/><stop offset="1" stop-color="${M[3]}"/></linearGradient>
  <linearGradient id="v${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${M[0]}"/><stop offset=".5" stop-color="${M[1]}"/><stop offset="1" stop-color="${M[2]}"/></linearGradient>
  <linearGradient id="m${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a40"/><stop offset="1" stop-color="#141418"/></linearGradient>
  <radialGradient id="glow${id}" cx=".5" cy=".45" r=".5"><stop offset="0" stop-color="${metal === "bronze" ? "#ff9a4a" : "#ffd75a"}" stop-opacity=".35"/><stop offset="1" stop-color="#ffd75a" stop-opacity="0"/></radialGradient>
  <linearGradient id="p${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${M[1]}"/><stop offset="1" stop-color="${M[2]}"/></linearGradient>
</defs>`;
};
// Pedestal: two marble steps and a nameplate (left blank on small trophies)
const TR_FIT = ' textLength="98" lengthAdjust="spacingAndGlyphs"';
const trPed = (id, name, sub) => `
  <ellipse cx="120" cy="${312}" rx="92" ry="7" fill="#000" opacity=".35"/>
  <path d="M44 262h152l10 46H34z" fill="url(#m${id})"/>
  <path d="M58 238h124l8 26H50z" fill="url(#m${id})"/><rect x="50" y="262" width="140" height="2" fill="#55555c"/>
  <rect x="34" y="306" width="172" height="3" fill="#0b0b0d"/>
  <rect x="66" y="270" width="108" height="30" rx="3" fill="url(#p${id})" stroke="#00000055"/>
  ${name ? `<text x="120" y="284" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="12" fill="#3b2608" letter-spacing=".5"${name.length > 13 ? TR_FIT : ""}>${name}</text>
  <text x="120" y="295" text-anchor="middle" font-family="Georgia, serif" font-size="${sub.length > 16 ? f1(7.5 * 16 / sub.length) : 7.5}" fill="#3b2608" letter-spacing="${sub.length > 16 ? 0.8 : 1.2}"${sub.length > 16 ? TR_FIT : ""}>${sub.toUpperCase()}</text>` : ""}`;
const trShine = (d) => `<path d="${d}" fill="#fff" opacity=".35"/>`;
const trCup = (id) => `
  <path d="M86 150c-26 0-30-40-6-42h10M154 150c26 0 30-40 6-42h-10" fill="none" stroke="url(#g${id})" stroke-width="7"/>
  <path d="M80 100h80c0 54-16 78-40 82-24-4-40-28-40-82z" fill="url(#g${id})"/>
  ${trShine("M90 106h8c0 30 6 50 16 64-14-6-23-30-24-64z")}
  <rect x="112" y="182" width="16" height="26" fill="url(#v${id})"/><path d="M92 208h56l6 30H86z" fill="url(#g${id})"/>`;

const TROPHY = {
  king: { art: (i) => `${trCup(i)}
    <path d="M86 98l6-40 16 22 12-30 12 30 16-22 6 40z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1"/>
    <circle cx="92" cy="56" r="4" fill="url(#g${i})"/><circle cx="120" cy="46" r="5" fill="url(#g${i})"/><circle cx="148" cy="56" r="4" fill="url(#g${i})"/>
    <circle cx="120" cy="88" r="6" fill="#d7263d" stroke="#fff6" /><circle cx="101" cy="90" r="4" fill="#2e86de"/><circle cx="139" cy="90" r="4" fill="#2e86de"/>
    <text x="120" y="150" text-anchor="middle" font-family="Georgia, serif" font-size="20" font-weight="700" fill="#6e4a12" opacity=".6">★</text>` },
  onepiece: { art: (i) => `
    ${[...Array(9)].map((_, k) => `<path d="M120 150L${120 + 110 * Math.cos(-Math.PI * (k + 1) / 10)} ${150 + 110 * Math.sin(-Math.PI * (k + 1) / 10)}" stroke="#ffd75a" stroke-width="3" opacity=".25"/>`).join("")}
    <path d="M70 150L84 104Q120 84 156 104L170 150z" fill="url(#g${i})"/><path d="M80 146L90 112Q120 96 150 112L160 146z" fill="#3b2608"/>
    <rect x="70" y="150" width="100" height="70" rx="4" fill="url(#g${i})"/>
    <rect x="70" y="160" width="100" height="6" fill="#6e4a12" opacity=".45"/><rect x="70" y="200" width="100" height="6" fill="#6e4a12" opacity=".45"/>
    <rect x="113" y="168" width="14" height="18" rx="2" fill="#6e4a12"/><circle cx="120" cy="175" r="3" fill="#fff6c8"/>
    
    <path d="M100 142l8-12 8 12-8 10z" fill="#5ad1ff"/><path d="M122 140l10-14 10 14-10 12z" fill="#ff5a7a"/><circle cx="90" cy="146" r="6" fill="#fff6c8"/><circle cx="150" cy="146" r="6" fill="url(#g${i})"/><path d="M134 148l6-8 6 8-6 6z" fill="#7dff9a"/>
    <path d="M88 220h64l8 18H80z" fill="url(#g${i})"/>
    ${trShine("M76 172h8v40h-8z")}` },
  nami: { art: (i) => `
    <circle cx="120" cy="96" r="46" fill="none" stroke="url(#g${i})" stroke-width="8"/>
    <circle cx="120" cy="96" r="36" fill="#1c2a3a" opacity=".85"/>
    <path d="M120 62l7 27 27 7-27 7-7 27-7-27-27-7 27-7z" fill="url(#g${i})"/><path d="M120 62l7 27-7 7z" fill="#d7263d"/>
    <path d="M100 76l14 14-6 6zM140 116l-14-14 6-6z" fill="url(#g${i})" opacity=".8"/>
    <circle cx="120" cy="96" r="4" fill="#fff6c8"/>
    <path d="M114 142h12l4 70h-20z" fill="url(#v${i})"/>
    <path d="M90 236q30-28 60 0z" fill="url(#g${i})"/><path d="M84 212h72l6 26H78z" fill="url(#g${i})"/>
    <circle cx="84" cy="200" r="12" fill="#ff8a1f"/><path d="M84 188q6-8 14-6-6 8-14 6z" fill="#3fae4a"/>
    <circle cx="160" cy="203" r="9" fill="#ff8a1f"/><path d="M160 194q5-6 11-4-5 6-11 4z" fill="#3fae4a"/>
    ${trShine("M84 76a40 40 0 0 1 22-20l2 6a34 34 0 0 0-18 18z")}` },
  zoro: { art: (i) => `
    ${[-24, 0, 24].map((a) => `<g transform="rotate(${a} 120 196)">
      <path d="M116 92h8v100l-4 10-4-10z" fill="#e8ecf2" stroke="#9aa3ad" stroke-width="1"/><path d="M120 92v104" stroke="#fff" stroke-width="1.5" opacity=".7"/>
      <rect x="104" y="85" width="32" height="7" rx="3" fill="url(#g${i})"/>
      <rect x="115" y="48" width="10" height="37" fill="${a === 0 ? "#f4f4f4" : a < 0 ? "#2b2b33" : "#b3203a"}"/>
      ${[0, 1, 2, 3].map((k) => `<path d="M115 ${52 + 8 * k}l10 4-10 4" stroke="url(#g${i})" stroke-width="1.5" fill="none"/>`).join("")}
      <rect x="114" y="42" width="12" height="7" rx="2" fill="url(#g${i})"/></g>`).join("")}
    <path d="M70 204q50-52 100 0-50 52-100 0z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1.5"/>
    <path d="M84 186q36-26 72 0" stroke="#6e4a12" stroke-width="2" fill="none" opacity=".5"/>
    <path d="M100 204h40M106 199v10M113 199v10M120 199v10M127 199v10M134 199v10" stroke="#6e4a12" stroke-width="2.2"/>
    ${trShine("M80 200q16-24 44-30-24 10-36 32z")}
    <path d="M112 226h16v6h-16z" fill="url(#v${i})"/><path d="M90 230h60l4 8H86z" fill="url(#g${i})"/>` },
  usopp: { art: (i) => `
    <circle cx="120" cy="92" r="50" fill="url(#g${i})"/><circle cx="120" cy="92" r="38" fill="#b3203a"/><circle cx="120" cy="92" r="26" fill="url(#g${i})"/><circle cx="120" cy="92" r="14" fill="#b3203a"/><circle cx="120" cy="92" r="5" fill="url(#g${i})"/>
    <circle cx="120" cy="92" r="2.6" fill="#2a160a"/><path d="M60 148L120 92" stroke="#6e4a12" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M60 148l-11 1 5-9zM66 142l-11 1 5-9zM60 148l-1 11 9-5zM66 142l-1 11 9-5z" fill="#d7263d"/>
    <path d="M120 236v-50M120 186l-24-40M120 186l24-40" stroke="url(#v${i})" stroke-width="9" stroke-linecap="round" fill="none"/>
    <path d="M96 146q24 30 48 0" stroke="#5b3b1a" stroke-width="3" fill="none"/>
    <path d="M92 220h56l6 18H86z" fill="url(#g${i})"/>
    ${trShine("M86 70a40 40 0 0 1 20-18l3 5a34 34 0 0 0-17 15z")}` },
  sanji: { art: (i) => `
    <path d="M150 58q-46 4-66 40-14 26 2 54" fill="none" stroke="#ff7a1a" stroke-width="22" stroke-linecap="round" opacity=".45"/>
    <path d="M144 66q-36 6-52 34-10 20 0 40" fill="none" stroke="#ffd04a" stroke-width="10" stroke-linecap="round" opacity=".75"/>
    <path d="M108 206l-4-52 30-84 18 8-26 80 2 48z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1"/>
    <path d="M132 72l6-18q6-12 18-10l26 8q10 4 6 12t-14 6l-22-4-4 12z" fill="#2a2a30" stroke="url(#g${i})" stroke-width="2.5"/>
    <path d="M138 56l42 12" stroke="url(#g${i})" stroke-width="1.5" opacity=".8"/>
    ${trShine("M110 150l26-74 4 2-26 74z")}
    <path d="M92 206h56l6 32H86z" fill="url(#g${i})"/>` },
  franky: { art: (i) => `
    <circle cx="120" cy="100" r="48" fill="url(#g${i})"/>
    ${[...Array(12)].map((_, k) => `<rect x="112" y="44" width="16" height="16" rx="2" fill="url(#g${i})" transform="rotate(${k * 30} 120 100)"/>`).join("")}
    <circle cx="120" cy="100" r="30" fill="#2a2a30"/><circle cx="120" cy="100" r="22" fill="url(#g${i})"/>
    <g transform="rotate(-40 120 100)"><rect x="114" y="62" width="12" height="76" rx="3" fill="#e8ecf2" stroke="#8c95a1"/><path d="M106 54h28v14h-8v-6h-12v6h-8z" fill="#e8ecf2" stroke="#8c95a1"/><circle cx="120" cy="132" r="3" fill="#8c95a1"/></g>
    <g transform="rotate(40 120 100)"><rect x="116" y="70" width="8" height="68" rx="2" fill="#7a3a12"/><rect x="102" y="58" width="36" height="16" rx="3" fill="#cfd5dc" stroke="#8c95a1"/></g>
    <path d="M112 148h16v62h-16z" fill="url(#v${i})"/><path d="M90 210h60l6 28H84z" fill="url(#g${i})"/>` },
  jinbe: { art: (i) => `
    <path d="M76 64h88v62q0 52-44 74-44-22-44-74z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1.5"/>
    <path d="M84 72h72v54q0 44-36 64-36-20-36-64z" fill="#123a5c"/>
    <path d="M86 150q14-40 44-40 24 0 24 22-10-12-22-8 10 6 8 18-10-12-24-8-14 6-30 16z" fill="#4fb3ff"/>
    <path d="M86 150q14-40 44-40" stroke="#e8f6ff" stroke-width="3" fill="none"/>
    <path d="M90 170q30-14 60 0" stroke="#4fb3ff" stroke-width="5" fill="none" opacity=".7"/>
    <path d="M112 200h16v12h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>
    ${trShine("M82 70h6v54q0 30 12 48-18-14-18-48z")}` },
  // Shanks: his saber planted in the ground, the black cape hung off one side of the guard, and the sun of a new era rising
  // behind them
  shanks: { art: (i) => `
    ${[...Array(11)].map((_, k) => { const a = -Math.PI * k / 10; return `<path d="M${120 + 66 * Math.cos(a)} ${200 + 66 * Math.sin(a)}L${120 + (k % 2 ? 80 : 92) * Math.cos(a)} ${200 + (k % 2 ? 80 : 92) * Math.sin(a)}" stroke="#ffd04a" stroke-width="4" stroke-linecap="round" opacity=".6"/>`; }).join("")}
    <path d="M62 206v-6a58 58 0 0 1 116 0v6z" fill="#ff9a3c"/><path d="M74 206v-6a46 46 0 0 1 92 0v6z" fill="#ffc94f"/>
    <path d="M115 84h10v112l-5 14-5-14z" fill="#e8ecf2" stroke="#7d8793" stroke-width="1.2"/><path d="M120 86v116" stroke="#fff" stroke-width="1.8"/>
    <path d="M70 82q24 10 48 9 6 30-2 56-6 24 2 44-10-4-16 5-8-7-17 5-8-8-20 4-9-3-17 6 12-32 12-66 0-32 10-63z" fill="#1d1d24" stroke="#5a626d" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M80 92q-2 50-12 98M94 95q2 50-8 100M108 97q4 46-6 92" stroke="#4b525c" stroke-width="1.5" fill="none"/>
    <path d="M70 82q24 10 48 9v9q-26 1-51-8z" fill="#a3213a"/>
    <path d="M70 78q50 14 100 0l2 6q-52 16-104 0z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/><circle cx="68" cy="80" r="5.5" fill="url(#g${i})" stroke="#4b525c"/><circle cx="172" cy="80" r="5.5" fill="url(#g${i})" stroke="#4b525c"/>
    <path d="M126 80q32-8 20-38-5-9-20-9" fill="none" stroke="url(#g${i})" stroke-width="5" stroke-linecap="round"/>
    <rect x="114" y="38" width="12" height="44" rx="3" fill="#5b2a1a" stroke="#3a1a10" stroke-width="1"/>${[0, 1, 2, 3, 4].map((k) => `<path d="M114 ${44 + 8 * k}l12 4" stroke="url(#g${i})" stroke-width="1.8"/>`).join("")}
    <circle cx="120" cy="33" r="7" fill="url(#g${i})" stroke="#4b525c" stroke-width="1"/>
    <path d="M56 214q8-14 26-9 10-9 28-5 20-6 34 4 24-4 40 10z" fill="url(#v${i})" stroke="#4b525c" stroke-width="1.2"/>
    <path d="M66 213h108l8 25H58z" fill="url(#g${i})"/>` },
  robin: { art: (i) => `
    <path d="M70 92q26-12 50 4 24-16 50-4v74q-26-10-50 4-24-14-50-4z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1.5"/>
    <path d="M78 96q20-8 38 4v62q-18-10-38-4zM162 96q-20-8-38 4v62q18-10 38-4z" fill="#fbf1d6"/>
    ${[0, 1, 2, 3, 4].map((k) => `<path d="M84 ${110 + 10 * k}q12-4 26 2M130 ${112 + 10 * k}q12-6 26-2" stroke="#b8a77a" stroke-width="1.5" fill="none"/>`).join("")}
    <path d="M144 100l6 22-8-4-8 4 6-22" fill="#d7263d" opacity=".85"/>
    <path d="M118 100v66" stroke="#6e4a12" stroke-width="2"/>
    <path d="M98 166h44l-6 20h-32z" fill="url(#g${i})"/><path d="M112 186h16v26h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>
    ${[[84, 70], [104, 58], [138, 60], [156, 74]].map(([x, y]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-5" rx="3" ry="5" fill="#ff8fb8" transform="rotate(${a})"/>`).join("")}<circle r="2.2" fill="#ffd75a"/></g>`).join("")}` },
  // Thousand Sunny: the Going Merry's bigger successor, in profile like her: two masts, a full main sail with a football,
  // a raised stern and the lion-sun figurehead at the bow, riding a wave
  sunny: { art: (i) => `<g transform="translate(-12 0)">
    <path d="M118 30v10" stroke="#4b525c" stroke-width="2"/><path d="M118 30l20 5-20 5z" fill="#d6452f"/>
    <path d="M118 40v112" stroke="#4b525c" stroke-width="4"/><path d="M160 74v78" stroke="#4b525c" stroke-width="3"/>
    <path d="M110 50h16v8h-16z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/>
    <path d="M82 64q36-12 72 0l5 62q-41 9-82 0z" fill="#fbf1d6" stroke="#b8a77a" stroke-width="1.5"/>
    <path d="M88 74q30-8 60 0M86 116q32 6 66 0" stroke="#e3d6b0" stroke-width="1" fill="none"/>
    <g transform="rotate(-18 118 96)"><path d="M98 96q20-14 40 0-20 14-40 0z" fill="#8b4a22" stroke="#4a2a10" stroke-width="1"/><path d="M111 96h14" stroke="#fbf1d6" stroke-width="1.6"/>${[113, 118, 123].map((x) => `<path d="M${x} 92v8" stroke="#fbf1d6" stroke-width="1.3"/>`).join("")}</g>
    <path d="M150 86q16-4 30 4l2 32q-16 4-32 0z" fill="#fbf1d6" stroke="#b8a77a" stroke-width="1.3"/>
    <path d="M40 152v-34h34v34z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/><path d="M36 118h42" stroke="#4b525c" stroke-width="2"/>
    ${[46, 57].map((x) => `<rect x="${x}" y="126" width="8" height="8" rx="1" fill="#2a2a30" opacity=".55"/>`).join("")}
    <path d="M34 152h160q8 0 8 7-12 28-46 30H82q-38-2-48-30 0-7 0-7z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.5"/>
    <path d="M40 165h156" stroke="#4b525c" stroke-width="1" opacity=".45"/>${[62, 86, 110, 134, 158].map((x) => `<circle cx="${x}" cy="172" r="2.4" fill="#4b525c" opacity=".5"/>`).join("")}
    <path d="M196 152q8-10 10-20" stroke="#4b525c" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${[...Array(16)].map((_, k) => { const a = (k * Math.PI) / 8; return `<path d="M${212 + 12 * Math.cos(a)} ${120 + 12 * Math.sin(a)}L${212 + (k % 2 ? 19 : 23) * Math.cos(a)} ${120 + (k % 2 ? 19 : 23) * Math.sin(a)}" stroke="url(#g${i})" stroke-width="${k % 2 ? 2.5 : 4}" stroke-linecap="round"/>`; }).join("")}
    <circle cx="212" cy="120" r="13" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/>
    <path d="M206 117a2 2 0 0 0 4 0M214 117a2 2 0 0 0 4 0M206 125q6 5 12 0" stroke="#4b525c" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M30 196q21-10 42 0t42 0 42 0 42 0" stroke="#4fb3ff" stroke-width="4" fill="none" stroke-linecap="round"/></g>
    <path d="M112 200h16v12h-16z" fill="url(#v${i})"/><path d="M88 212h64l6 26H82z" fill="url(#g${i})"/>` },

  // Going Merry: the little caravel herself, in profile: her ram figurehead at the bow, the stern cabin, a full sail with a
  // football on it, the crow's nest and a pennant, riding a wave
  merry: { art: (i) => `<g transform="translate(-9 0)">
    <path d="M124 40v12" stroke="#4b525c" stroke-width="2"/><path d="M124 40l18 5-18 5z" fill="#d6452f"/>
    <path d="M124 52v100" stroke="#4b525c" stroke-width="3.5"/>
    <path d="M116 62h16v8h-16z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/>
    <path d="M94 76q30-10 60 0l4 52q-34 8-68 0z" fill="#fbf1d6" stroke="#b8a77a" stroke-width="1.5"/>
    <path d="M100 84q24-7 48 0M98 118q28 6 56 0" stroke="#e3d6b0" stroke-width="1" fill="none"/>
    <g transform="rotate(-18 124 102)"><path d="M108 102q16-12 32 0-16 12-32 0z" fill="#8b4a22" stroke="#4a2a10" stroke-width="1"/><path d="M118 102h12" stroke="#fbf1d6" stroke-width="1.5"/>${[120, 124, 128].map((x) => `<path d="M${x} 99v6" stroke="#fbf1d6" stroke-width="1.2"/>`).join("")}</g>
    <path d="M58 150h-2v-24h26v24z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/><rect x="62" y="132" width="7" height="7" rx="1" fill="#2a2a30" opacity=".55"/><rect x="72" y="132" width="7" height="7" rx="1" fill="#2a2a30" opacity=".55"/>
    <path d="M52 150h132q6 0 6 6-10 26-40 28H92q-30-2-40-28 0-6 0-6z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.5"/>
    <path d="M58 162h124" stroke="#4b525c" stroke-width="1" opacity=".45"/>${[78, 98, 118, 138, 158].map((x) => `<circle cx="${x}" cy="168" r="2.2" fill="#4b525c" opacity=".5"/>`).join("")}
    <path d="M184 150q8-10 10-22" stroke="#4b525c" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="196" cy="123" r="11" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/>
    <path d="M188 116c-8-8-16 0-11 7 4 4 8 0 5-3M204 116c8-8 16 0 11 7-4 4-8 0-5-3" fill="none" stroke="url(#v${i})" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="192.5" cy="123" r="1.5" fill="#2a2a30"/><circle cx="199.5" cy="123" r="1.5" fill="#2a2a30"/><path d="M193 129q3 2 6 0" stroke="#2a2a30" stroke-width="1.2" fill="none"/>
    <path d="M44 190q19-10 38 0t38 0 38 0 38 0" stroke="#4fb3ff" stroke-width="4" fill="none" stroke-linecap="round"/></g>
    <path d="M112 196h16v16h-16z" fill="url(#v${i})"/><path d="M88 212h64l6 26H82z" fill="url(#g${i})"/>` },
  chopper: { art: (i) => `
    <path d="M120 54v-18M120 46l-12-12M120 40l12-10" stroke="url(#v${i})" stroke-width="5" stroke-linecap="round" fill="none" transform="translate(-26 18) rotate(-20 120 54)"/>
    <path d="M120 54v-18M120 46l12-12M120 40l-12-10" stroke="url(#v${i})" stroke-width="5" stroke-linecap="round" fill="none" transform="translate(26 18) rotate(20 120 54)"/>
    <path d="M120 186c-60-36-64-82-40-100 18-12 34-2 40 12 6-14 22-24 40-12 24 18 20 64-40 100z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1.5"/>
    <path d="M110 104h20v18h18v20h-18v18h-20v-18H92v-20h18z" fill="#fff" stroke="#d7263d" stroke-width="2"/>
    <path d="M70 150l18-14 10 10 18-20" stroke="#4cd964" stroke-width="4" fill="none" stroke-linecap="round" opacity=".0"/>
    <path d="M112 184h16v28h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>
    ${trShine("M86 96c8-10 20-10 26 0-10-4-18-2-26 8z")}` },
  brook: { art: (i) => `
    <g transform="rotate(-14 120 140)">
      <rect x="116" y="30" width="8" height="70" fill="#2a160a"/><path d="M114 22q6-8 12 0v10h-12z" fill="url(#g${i})"/>
      <path d="M120 96c-24 0-30 16-22 30-12 6-16 22-10 36 8 20 56 20 64 0 6-14 2-30-10-36 8-14 2-30-22-30z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1.5"/>
      <path d="M108 124q-6 4 0 8M132 124q6 4 0 8" stroke="#2a160a" stroke-width="3" fill="none"/>
      <path d="M116 100v76M120 100v76M124 100v76" stroke="#fff6c8" stroke-width=".8" opacity=".8"/><rect x="110" y="152" width="20" height="5" fill="#2a160a"/>
    </g>
    <path d="M64 64l120 110" stroke="#2a160a" stroke-width="3"/><path d="M64 64l120 110" stroke="#fff6c8" stroke-width="1" opacity=".6" transform="translate(2 -2)"/>
    <text x="160" y="72" font-size="22" fill="url(#g${i})">♪</text><text x="62" y="120" font-size="18" fill="url(#g${i})">♫</text>
    <path d="M92 212h56l6 26H86z" fill="url(#g${i})"/><path d="M112 192h16v20h-16z" fill="url(#v${i})"/>` },
  ace: { metal: "bronze", art: (i) => `
    <path d="M88 120q-10-40 18-70 0 26 14 34 4-22 22-34-6 30 10 44 10 14 0 30z" fill="#ff7a1a" opacity=".85"/>
    <path d="M100 120q-4-26 14-44 2 18 12 24 6-12 16-18-2 22 6 32z" fill="#ffd04a"/>
    <circle cx="120" cy="150" r="48" fill="url(#g${i})" stroke="#4a2a10" stroke-width="1.5"/>
    <path d="M78 138q8-30 42-32 34 2 42 32-8 10-16 2-6 10-14 2-6 8-12 0-6 8-14 0-8 8-14-2-8 6-14-2z" fill="#ff8fb8"/>
    <circle cx="120" cy="150" r="17" fill="#141418" stroke="#4a2a10" stroke-width="2"/>
    ${[[98, 124, 20], [138, 120, -30], [110, 114, 70], [148, 134, 10], [92, 138, -50]].map(([x, y, a]) => `<rect x="${x}" y="${y}" width="8" height="3" rx="1.5" fill="${["#4fb3ff", "#ffd04a", "#fff", "#4cd964", "#b58cff"][x % 5]}" transform="rotate(${a} ${x} ${y})"/>`).join("")}
    <path d="M112 198h16v14h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  vegapunk: { art: (i) => `
    <path d="M106 40h28v8h-4v44l38 84q6 16-10 18H82q-16-2-10-18l38-84V48h-4z" fill="#cfe9ff" opacity=".35" stroke="url(#g${i})" stroke-width="5" stroke-linejoin="round"/>
    <path d="M94 132h52l22 46q4 10-8 12H80q-12-2-8-12z" fill="#4cd964" opacity=".85"/>
    <circle cx="104" cy="164" r="6" fill="#d9ffe0" opacity=".8"/><circle cx="128" cy="150" r="4" fill="#d9ffe0" opacity=".8"/><circle cx="140" cy="172" r="5" fill="#d9ffe0" opacity=".8"/>
    <circle cx="124" cy="112" r="4" fill="#4cd964" opacity=".7"/><circle cx="116" cy="92" r="3" fill="#4cd964" opacity=".6"/><circle cx="128" cy="70" r="5" fill="#4cd964" opacity=".5"/>
    <path d="M114 50v38" stroke="#fff" stroke-width="2" opacity=".6"/>
    <path d="M90 212h60l6 26H84z" fill="url(#g${i})"/><path d="M80 192h80v20H80z" fill="url(#v${i})"/>` },
  wapol: { art: (i) => `
    <ellipse cx="120" cy="170" rx="70" ry="12" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1"/>
    <path d="M60 166q0-76 60-78 60 2 60 78z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1.5"/>
    <circle cx="120" cy="82" r="8" fill="url(#g${i})" stroke="#6e4a12"/>
    ${trShine("M76 150q2-44 34-54-20 18-26 54z")}
    <path d="M40 90v80M34 90v24q6 8 12 0V90M40 114v0" stroke="url(#v${i})" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M200 90q12 20 0 40v40" stroke="url(#v${i})" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M112 182h16v30h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  doflamingo: { art: (i) => `
    <path d="M118 212V150M118 150l-10-22" stroke="url(#v${i})" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M118 176l16-14" stroke="url(#v${i})" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M96 112q-10 40 30 40 40-4 48-30-20 6-34-4-14-12-44-6z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1"/>
    <path d="M110 120q30-4 50 6" stroke="#ff7ab0" stroke-width="5" fill="none" opacity=".75"/><path d="M110 132q26 0 46 6" stroke="#ff7ab0" stroke-width="4" fill="none" opacity=".6"/>
    <path d="M100 114q-16-20 0-44 12-16 2-30" stroke="url(#v${i})" stroke-width="9" fill="none" stroke-linecap="round"/>
    <circle cx="102" cy="40" r="10" fill="url(#g${i})"/><path d="M110 38q12 2 12 14l-6 4q-2-10-8-12z" fill="#2a160a"/>
    <rect x="94" y="34" width="14" height="6" rx="3" fill="#ff7ab0"/>
    <path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  blackbeard: { art: (i) => `
    <path d="M150 40v120" stroke="#6e4a12" stroke-width="4"/><path d="M150 44q-30 10-60 0v48q30 10 60 0z" fill="#141418" stroke="url(#g${i})" stroke-width="2"/>
    <circle cx="120" cy="64" r="9" fill="url(#g${i})"/><circle cx="116" cy="62" r="2" fill="#141418"/><circle cx="124" cy="62" r="2" fill="#141418"/><path d="M106 80l28-6M106 74l28 6" stroke="url(#g${i})" stroke-width="3"/>
    <g transform="rotate(-12 96 160)"><rect x="70" y="134" width="50" height="50" rx="8" fill="url(#g${i})" stroke="#6e4a12"/>${[[84, 148], [106, 148], [95, 159], [84, 170], [106, 170]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#141418"/>`).join("")}</g>
    <g transform="rotate(14 150 168)"><rect x="126" y="146" width="46" height="46" rx="8" fill="url(#g${i})" stroke="#6e4a12"/>${[[138, 158], [160, 158], [138, 180], [160, 180], [138, 169], [160, 169]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#141418"/>`).join("")}</g>
    <path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  bonclay: { art: (i) => `
    <path d="M70 186q50 18 100 0" stroke="#4fb3ff" stroke-width="4" fill="none" opacity=".7"/><path d="M80 196q40 12 80 0" stroke="#4fb3ff" stroke-width="3" fill="none" opacity=".5"/>
    <path d="M78 150q8 32 50 32 36 0 46-28-18 8-34-4-10-8-12-24-4 24-50 24z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1"/>
    <path d="M150 156q-20-30-6-20" fill="none"/><path d="M130 120q-2-30 -16-48-10-14 0-26 12-10 24 0" stroke="url(#v${i})" stroke-width="10" fill="none" stroke-linecap="round"/>
    <path d="M140 46l14 6-14 4z" fill="#ff8a1f"/><circle cx="134" cy="48" r="2" fill="#141418"/>
    <path d="M100 152q20 0 30-14" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/>
    <text x="74" y="80" font-family="Georgia, serif" font-size="13" fill="#8c95a1" opacity=".9">✦</text>
    <path d="M112 196h16v16h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  bellamy: { metal: "bronze", art: (i) => `
    <path d="M120 142${[...Array(6)].map((_, k) => `l${k % 2 ? -26 : 26} 12`).join("")}" stroke="url(#v${i})" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round" transform="translate(-13 0)"/>
    <g transform="rotate(184 120 104)"><path d="M84 70h72c0 44-14 64-36 68-22-4-36-24-36-68z" fill="url(#g${i})"/><path d="M90 108c-20 0-24-28-4-30h8M150 108c20 0 24-28 4-30h-8" fill="none" stroke="url(#g${i})" stroke-width="6"/><path d="M98 138h44l4 8H94z" fill="url(#g${i})"/></g>
    <text x="150" y="58" font-family="Georgia, serif" font-size="13" fill="#c98a4b" opacity=".85" transform="rotate(10 150 58)">boing</text>
    <path d="M92 214h56l6 24H86z" fill="url(#g${i})"/>` },
  marco: { art: (i) => `
    ${[-1, 1].map((d) => `<g transform="translate(120 0) scale(${d} 1)">${[0, 1, 2, 3, 4].map((k) => `<path d="M6 ${118 - k * 6}q${30 + k * 8} ${-40 + k * 4} ${70 - k * 6} ${-60 + k * 14}q-${20 - k * 2} ${30} -${70 - k * 6} ${60 + k * 2}" fill="${k % 2 ? "#4fb3ff" : "#7ad7ff"}" opacity="${0.9 - k * 0.12}"/>`).join("")}</g>`).join("")}
    <path d="M120 200V70M120 70l-16 20M120 70l16 20" stroke="url(#v${i})" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M110 120q10-36 10-60 4 24 14 40-6-6-12 0 6 12 0 22z" fill="#cfe9ff" opacity=".8"/>
    <path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  // Kuro: the cat-claw glove, its five sword blades up, and his round glasses with a cracked lens
  kuro: { metal: "bronze", art: (i) => `
    ${[[-34, 88, 146], [-17, 102, 138], [0, 118, 134], [17, 134, 138]].map(([a, x, y]) => `<g transform="rotate(${a * 0.6} ${x} ${y})"><path d="M${x - 5} ${y}V${y - 82}q1-14 9-22 2 12 1 22V${y}z" fill="#e8ecf2" stroke="#7d8793" stroke-width="1.2"/><path d="M${x} ${y - 4}V${y - 84}" stroke="#fff" stroke-width="1.5"/></g>`).join("")}
    <g transform="rotate(52 154 164)"><path d="M149 164V100q1-12 9-19 2 11 1 19v64z" fill="#e8ecf2" stroke="#7d8793" stroke-width="1.2"/><path d="M154 160V100" stroke="#fff" stroke-width="1.5"/></g>
    <path d="M78 150q-2-14 9-15 10 0 12 10 1-15 12-16 11 0 13 13 3-13 13-12 11 2 10 17l-1 10q8-10 17-4 7 7-1 16l-20 22q-4 5-4 21H92q0-14-6-24-8-16-8-38z" fill="#26262e" stroke="#5a626d" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M99 145l2 16M124 142v18M146 148l-3 14" stroke="#5a626d" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M86 204h58v10H86z" fill="url(#g${i})" stroke="#4a2a10" stroke-width="1"/>
    <path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>
    <g transform="rotate(-5 120 184)"><path d="M112 184q8-7 16 0M85 180l-9-5M155 180l9-5" stroke="#d9dee6" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      ${[98, 142].map((x) => `<circle cx="${x}" cy="184" r="14" fill="#cfe9ff" fill-opacity=".45" stroke="#d9dee6" stroke-width="3.2"/>`).join("")}
      <path d="M140 171l3 9-5 5 6 5-3 8M143 180l10-3M138 185l-9 2M144 190l8 4" stroke="#fff" stroke-width="1.5" fill="none" stroke-linejoin="round"/><path d="M90 180q3-6 9-7" stroke="#fff" stroke-width="2" fill="none" opacity=".8" stroke-linecap="round"/></g>` },
  // Foxy: a football carried off by a big silver-fox tail, with the Davy Back Fight's victory ribbon
  foxy: { metal: "bronze", art: (i) => `
    <path d="M128 200c34-6 58-30 60-66 2-30-14-58-40-74-16-10-34-12-48-6 20 2 36 12 44 28-14-8-30-8-40-2 22 4 38 18 42 38-12-8-28-8-38-2 20 6 34 22 34 42 0 18-6 32-14 42z" fill="url(#g${i})" stroke="#4a2a10" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M100 54c14-6 32-4 48 6 12 8 22 19 28 32-14-12-30-18-44-16 6-10-2-16-10-20-8-2-16-2-22-2z" fill="#f6efe6" stroke="#4a2a10" stroke-width="1"/>
    <path d="M158 104q10 30-4 66M144 112q8 26-2 56" stroke="#4a2a10" stroke-width="1.2" fill="none" opacity=".45"/>
    <g transform="rotate(-24 100 160)"><path d="M58 160q42-34 84 0-42 34-84 0z" fill="url(#g${i})" stroke="#4a2a10" stroke-width="1.5"/>
      <path d="M86 160h28" stroke="#fff6e8" stroke-width="2.5"/>${[92, 98, 104, 110].map((x) => `<path d="M${x} 156v8" stroke="#fff6e8" stroke-width="2"/>`).join("")}
      ${trShine("M70 154q20-14 40-14-22 4-36 18z")}</g>
    <path d="M112 196h16v16h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  // Karoo: a racing duck's feather over the desert, a stopwatch for the week he was the fastest
  karoo: { art: (i) => `
    <path d="M70 196q24-18 50-10t50-6v16H70z" fill="#e9c98a" opacity=".55"/>
    <g transform="rotate(24 120 120)"><path d="M120 34c26 22 30 74 4 128l-4 22-4-22c-26-54-22-106 4-128z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.5"/>
      <path d="M120 40v150" stroke="#4b525c" stroke-width="2"/>${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M120 ${66 + 16 * k}l-16 -10M120 ${66 + 16 * k}l16 -10" stroke="#4b525c" stroke-width="1" opacity=".6"/>`).join("")}
      ${trShine("M114 54c-10 24-10 52-2 82-14-26-14-58 2-82z")}</g>
    <circle cx="80" cy="84" r="20" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.5"/><circle cx="80" cy="84" r="14" fill="#f4f6fa"/>
    <path d="M80 84v-10M80 84l7 4" stroke="#2a2a30" stroke-width="2" stroke-linecap="round"/><rect x="76" y="58" width="8" height="6" rx="1" fill="url(#v${i})"/>
    <path d="M112 196h16v16h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  // Rayleigh: a ship sealed in a coating bubble, the way he readies a crew for the deep at Sabaody, with his round glasses on top
  rayleigh: { art: (i) => `
    <circle cx="120" cy="116" r="64" fill="#dfe7f2" fill-opacity=".18" stroke="url(#g${i})" stroke-width="3"/>
    <circle cx="120" cy="116" r="57" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1"/>
    <path d="M78 92q12-30 46-36" stroke="#fff" stroke-opacity=".55" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M120 70v66" stroke="#4b525c" stroke-width="2.5"/>
    <path d="M123 74q30 22 2 52z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/><path d="M117 82q-22 16-2 40z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.2"/>
    <path d="M120 70l12 4-12 4z" fill="#4b525c"/>
    <path d="M84 136h72l-9 16H93z" fill="url(#g${i})" stroke="#4b525c" stroke-width="1.5"/><path d="M90 142h60" stroke="#4b525c" stroke-width="1" opacity=".5"/>
    <path d="M70 160q25-8 50 0t50 0" stroke="#9fb2c8" stroke-width="2" fill="none" opacity=".6"/>
    <circle cx="108" cy="50" r="9" fill="#e9eef5" fill-opacity=".35" stroke="#2a2a30" stroke-width="2.5"/><circle cx="132" cy="50" r="9" fill="#e9eef5" fill-opacity=".35" stroke="#2a2a30" stroke-width="2.5"/>
    <path d="M117 49q3-3 6 0M99 48l-6-3M141 48l6-3" stroke="#2a2a30" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M112 180h16v32h-16z" fill="url(#v${i})"/><path d="M90 212h60l6 26H84z" fill="url(#g${i})"/>` },
  buggy: { metal: "bronze", art: (i) => `<g transform="rotate(-9 120 220)">${trCup(i)}</g>
    <path d="M128 112l-6 18 8 10-5 16 4 10" stroke="#2a160a" stroke-width="2.5" fill="none"/>
    <circle cx="112" cy="138" r="14" fill="#e01b24"/><circle cx="107" cy="133" r="4" fill="#fff" opacity=".6"/>
    <path d="M150 230l14-6 4 12z" fill="url(#g${i})" opacity=".9"/>
    <text x="166" y="96" font-family="Georgia, serif" font-size="13" fill="#c98a4b" opacity=".8" transform="rotate(14 166 96)">honk</text>` },
};
// The Buckaroo Bowl: a gold Lombardi, the straw hat hooked over the ball's tip, the league flag on the plinth
const trBall = (i, cx, cy, rot) => `<g transform="rotate(${rot} ${cx} ${cy})">
  <path d="M${cx - 46} ${cy}q46-38 92 0-46 38-92 0z" fill="url(#g${i})" stroke="#6e4a12" stroke-width="1.5"/>
  <path d="M${cx - 30} ${cy - 12}q30-12 60 0" stroke="#6e4a12" stroke-width="1.4" fill="none" opacity=".4"/>
  <path d="M${cx - 16} ${cy - 4}h32${[-12, -6, 0, 6, 12].map((d) => `M${cx + d} ${cy - 8}v8`).join("")}" stroke="#fff6c8" stroke-width="2.2"/>
  <path d="M${cx - 34} ${cy - 3}q12-11 30-14-14 5-24 16z" fill="#fff" opacity=".35"/></g>`;
const trHat = (x, y, rot, sc = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})">
  <ellipse cx="0" cy="0" rx="46" ry="10" fill="#e8c46a" stroke="#a87b2a" stroke-width="1.5"/>
  <path d="M-24 -1q0-30 24-30t24 30z" fill="#efcf7a" stroke="#a87b2a" stroke-width="1.5"/>
  <path d="M-24 -2q24 7 48 0v-9q-24 7-48 0z" fill="#d7263d"/>
  ${[-36, -24, -12, 0, 12, 24, 36].map((x) => `<path d="M${x} -5q2 5 0 10" stroke="#c49a45" stroke-width="1" fill="none" opacity=".7"/>`).join("")}
  ${[-14, -5, 4, 13].map((x) => `<path d="M${x} -26q3 6 2 13" stroke="#c49a45" stroke-width="1" fill="none" opacity=".7"/>`).join("")}
  <path d="M-16 -24q10-8 20-6" stroke="#fff8dc" stroke-width="2" fill="none" opacity=".7"/></g>`;
// The league's flag: a skull in the straw hat over crossed footballs
// The crossed footballs mirror each other (laced ends both up), like crossbones
const lgEmblem = (x, y, sc) => `<g transform="translate(${x} ${y}) scale(${sc})">
  ${["rotate(-32)", "scale(-1 1) rotate(-32)"].map((tf) => `<g transform="${tf}"><path d="M-54 0q54-30 108 0-54 30-108 0z" fill="#8b4a22" stroke="#f2efe6" stroke-width="2.5"/><path d="M28 -4h16M31 -8v8M36 -8v8M41 -8v8" stroke="#f2efe6" stroke-width="2"/><path d="M-42 -3q-1 3 0 6M42 -3q1 3 0 6" stroke="#f2efe6" stroke-width="2" fill="none"/></g>`).join("")}
  <circle cx="0" cy="2" r="22" fill="#f2efe6"/><rect x="-13" y="16" width="26" height="13" rx="4" fill="#f2efe6"/>
  <ellipse cx="-8" cy="4" rx="6" ry="7" fill="#141418"/><ellipse cx="8" cy="4" rx="6" ry="7" fill="#141418"/><path d="M0 11l-3 6h6z" fill="#141418"/>
  <path d="M-6 22v6M0 22v6M6 22v6" stroke="#141418" stroke-width="1.6"/>
  ${trHat(0, -14, -6, 0.6)}</g>`;
const lgCloth = (x, y, w, h, a = 7) => `<path d="M${x} ${y}C${x + w * 0.35} ${y - a} ${x + w * 0.65} ${y + a} ${x + w} ${y}V${y + h}C${x + w * 0.65} ${y + h + a} ${x + w * 0.35} ${y + h - a} ${x} ${y + h}z" fill="#141418" stroke="#2a2a30" stroke-width="1.5"/>`;
const leagueLogo = (cls = "lglogo") => `<svg class="${cls}" viewBox="0 0 200 140" role="img" aria-label="Buckaroo Football League flag" xmlns="http://www.w3.org/2000/svg">${lgCloth(8, 10, 184, 120)}${lgEmblem(100, 74, 1.12)}</svg>`;
// ---------- Crew flags: each franchise's own Jolly Roger, its logo on the site (aside from ESPN's team image) ----------
// The league flag's base (black cloth, a skull over two mirrored crossed footballs) without the straw hat, which is the
// league's, plus the crew's own mark, the same marks as the rings (the Habibsters' clone army, Sonny's ivy crown), the
// trim in the team's color and a gold star sewn on for each title. One per manager, so it stays through every rename.
// Never a real team logo or anything personal: only the crew's mark (CREW; ask Sonny for a new manager's).
// Each crew crosses its own pair (only Randy's fumblers keep the footballs; Sonny found all footballs too alike)
const CREW = { kaushal: ["clones", "cutlass"], sonny: ["ivy", "scepter"], randy: ["fumble", "football"], mekhi: ["dog", "bone"], ramon: [null, "hammer"],
  zoe: ["spider", "dagger"], jordan: ["coins", "key"], alan: ["pills", "pill"] };
let crewN = 0;
const crewFlag = (k, cls = "crewflag") => { if (!D.managers[k]) return "";
  const [mark, cross] = CREW[k] || [null, "bone"], h = hue[k] ?? 210, titles = D.seasons.filter((s) => s.done && s.teams.some((t) => t.final === 1 && t.mgr === k)).length, i = `cf${crewN++}`;
  const bone = "#f2efe6", ink = "#141418", gold = "#e9c46a";
  const ball = `<path d="M-54 0q54-30 108 0-54 30-108 0z" fill="#8b4a22" stroke="${bone}" stroke-width="2.5"/><path d="M28 -4h16M31 -8v8M36 -8v8M41 -8v8" stroke="${bone}" stroke-width="2"/><path d="M-42 -3q-1 3 0 6M42 -3q1 3 0 6" stroke="${bone}" stroke-width="2" fill="none"/>`;
  // The crossed pair, each drawn along the x axis and mirrored like the league flag's footballs
  const ITEM = { football: ball,
    cutlass: `<path d="M-38 -2.5L36 -6Q50 -4 44 2L-38 3Z" fill="#cfd3d8" stroke="${bone}" stroke-width="1"/><path d="M-30 0L38 -3" stroke="#8a9098" stroke-width=".8"/><rect x="-42" y="-9" width="4" height="18" rx="1.5" fill="${gold}"/><rect x="-54" y="-2.5" width="12" height="5" rx="2" fill="#6b4226"/>`,
    scepter: `<rect x="-50" y="-2.5" width="88" height="5" rx="2" fill="${gold}" stroke="#8a6a1e" stroke-width=".6"/><circle cx="44" cy="0" r="7.5" fill="${gold}" stroke="#8a6a1e" stroke-width=".8"/><circle cx="44" cy="0" r="3" fill="#b8322a"/><circle cx="-52" cy="0" r="3.2" fill="${gold}"/><rect x="-14" y="-4" width="6" height="8" fill="#8a6a1e"/>`,
    bone: `<rect x="-40" y="-4" width="80" height="8" fill="${bone}"/>${[-1, 1].map((sd) => `<circle cx="${sd * 42}" cy="-5" r="6" fill="${bone}"/><circle cx="${sd * 42}" cy="5" r="6" fill="${bone}"/>`).join("")}`,
    hammer: `<rect x="-54" y="-2.5" width="86" height="5" rx="2" fill="#7a5530"/><rect x="30" y="-13" width="20" height="26" rx="2" fill="#4caf50" stroke="${bone}" stroke-width="1.2"/><path d="M34 -13v26M46 -13v26" stroke="#2e7d32" stroke-width="1"/>`,
    dagger: `<path d="M-22 -5L54 0L-22 5Z" fill="#cfd3d8" stroke="${bone}" stroke-width="1"/><path d="M-20 0H48" stroke="#8a9098" stroke-width=".8"/><rect x="-27" y="-11" width="5" height="22" rx="1.5" fill="${bone}"/><rect x="-46" y="-3" width="19" height="6" rx="2" fill="#e8559a"/><circle cx="-48" cy="0" r="3.6" fill="${bone}"/>`,
    pill: `<path d="M0 -8H-42A8 8 0 0 0 -42 8H0Z" fill="#d23a3a" stroke="${bone}" stroke-width="1.6"/><path d="M0 -8H42A8 8 0 0 1 42 8H0Z" fill="${bone}" stroke="${bone}" stroke-width="1.6"/><path d="M0 -8V8" stroke="#141418" stroke-width="1.2"/><path d="M-40 -4H-12" stroke="#f2a0a0" stroke-width="2" stroke-linecap="round" opacity=".7"/>`,
    key: `<circle cx="-42" cy="0" r="10" fill="none" stroke="${gold}" stroke-width="4"/><rect x="-32" y="-2.5" width="78" height="5" fill="${gold}"/><path d="M36 2v8h4v-8M42 2v6h4v-6" fill="${gold}" stroke="${gold}" stroke-width="2"/>` };
  const item = ITEM[cross] || ITEM.bone;
  const crossed = `<g transform="rotate(-32)">${item}</g><g transform="scale(-1 1) rotate(-32)">${item}</g>`;
  const skull = (dx = 0, dy = 0, sc = 1) => `<g transform="translate(${dx} ${dy}) scale(${sc})"><circle cx="0" cy="2" r="22" fill="${bone}" stroke="${ink}" stroke-width="2"/><rect x="-13" y="16" width="26" height="13" rx="4" fill="${bone}" stroke="${ink}" stroke-width="2"/><circle cx="0" cy="2" r="20.5" fill="${bone}"/>
    <ellipse cx="-8" cy="4" rx="6" ry="7" fill="${ink}"/><ellipse cx="8" cy="4" rx="6" ry="7" fill="${ink}"/><path d="M0 11l-3 6h6z" fill="${ink}"/><path d="M-6 22v6M0 22v6M6 22v6" stroke="${ink}" stroke-width="1.6"/></g>`;
  let behind = "", front = "", corner = "";
  if (mark === "clones") { // the clone army: more skulls with each title, outermost first
    const n = Math.min(7, 1 + 2 * Math.max(1, titles));
    behind = [...Array(n - 1)].map((_, j) => ({ side: j % 2 ? 1 : -1, rank: Math.floor(j / 2) + 1 })).sort((a, b) => b.rank - a.rank).map(({ side, rank }) => skull(side * (22 + 16 * (rank - 1)), -6 * rank, 1 - 0.2 * rank)).join("");
  } else if (mark === "ivy") { // an ivy crown over the brow
    const leaf = (x, yy, r) => `<g transform="translate(${x} ${yy}) rotate(${r})"><path d="M0 -3C-3 -3 -8 -2 -9 -6C-7 -7 -5 -7 -4 -8C-6 -11 -4 -15 0 -18C4 -15 6 -11 4 -8C5 -7 7 -7 9 -6C8 -2 3 -3 0 -3Z" fill="#3c9a4e" stroke="#123d1d" stroke-width=".9"/><path d="M0 -4V-15" stroke="#9fd6a6" stroke-width=".6"/></g>`;
    front = `<path d="M-26 12Q-29 -25 0 -26Q29 -25 26 12" fill="none" stroke="#2b6b36" stroke-width="2.4" stroke-linecap="round"/>${[[-27, 6, -100], [-23, -14, -60], [-9, -26, -20], [9, -26, 20], [23, -14, 60], [27, 6, 100]].map(([x, yy, r]) => leaf(x, yy, r)).join("")}`;
  } else if (mark === "fumble") { // a third football squirting loose overhead
    front = `<g transform="translate(38 -30) rotate(28) scale(.42)">${ball}</g><path d="M14 -38q6-8 12-10M10 -30q6-6 12-7M18 -46q5-6 10-7" stroke="${bone}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".8"/>`;
  } else if (mark === "dog") { // big dark floppy dog ears (a collar under the jaw read as a chain to Sonny)
    front = [-1, 1].map((sd) => `<path d="M${sd * 12} -17Q${sd * 40} -26 ${sd * 37} 6Q${sd * 35} 22 ${sd * 24} 12Q${sd * 25} -2 ${sd * 13} -11Z" fill="#3b2414" stroke="${bone}" stroke-width="2"/>`).join("");
  } else if (mark === "monogram") { // a gold P on a crest, from Pillbert
    front = `<path d="M-10 31h20v7q0 6-10 9q-10-3-10-9z" fill="${gold}" stroke="#8a6a1e" stroke-width="1"/><text x="0" y="42.5" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="11" fill="#141418">P</text>`;
  } else if (mark === "anchor") { // an anchor below: the one crew that never changed its name
    front = `<g stroke="${gold}" stroke-width="2.6" fill="none" stroke-linecap="round"><circle cx="0" cy="31.5" r="2.6"/><path d="M0 34V45M-7 37.5H7M-10 41q10 8 20 0"/></g>`;
  } else if (mark === "bicorne") { // a captain's bicorne on the skull
    front = `<path d="M-38 -8Q0 -54 38 -8Q0 -22 -38 -8Z" fill="#1c2a44" stroke="${gold}" stroke-width="2"/><path d="M-32 -11Q0 -21 32 -11" stroke="${gold}" stroke-width="1.2" fill="none"/><circle cx="0" cy="-30" r="4.5" fill="${gold}"/><path d="M-3 -30h6" stroke="#8a6a1e" stroke-width="1"/>`;
  } else if (mark === "pills") { // a few capsules spilled under the jaw
    front = [[-14, 37, -20], [0, 40, 8], [14, 36, 30]].map(([x, yy, r]) => `<g transform="translate(${x} ${yy}) rotate(${r})"><path d="M0 -3H-5A3 3 0 0 0 -5 3H0Z" fill="#d23a3a"/><path d="M0 -3H5A3 3 0 0 1 5 3H0Z" fill="${bone}"/></g>`).join("");
  } else if (mark === "spider") { // a spider on the brow, hanging by a thread, in a nod to Spider-Gwen's pink, white and black
    corner = [[20, 18, 1, 1], [180, 122, -1, -1]].map(([x, yy, sx, sy]) => `<g transform="translate(${x} ${yy}) scale(${sx} ${sy})" stroke="${bone}" stroke-width=".9" fill="none" opacity=".75"><path d="M0 0L34 0M0 0L0 26M0 0L28 20"/>${[9, 18, 27].map((r) => `<path d="M${r} 0Q${r * 0.62} ${r * 0.3} ${r * 0.82} ${r * 0.58}Q${r * 0.4} ${r * 0.66} 0 ${r * 0.76}"/>`).join("")}</g>`).join("");
    front = `<path d="M0 -60V-15" stroke="${bone}" stroke-width=".9"/>${[-1, 1].map((sd) => [-8, -3, 2, 7].map((dy, j) => `<path d="M${sd * 3} ${-12 + dy * 0.4}q${sd * (8 + j)} ${-6 + j * 3} ${sd * (13 + j)} ${dy}" stroke="${ink}" stroke-width="1.6" fill="none"/>`).join("")).join("")}<ellipse cx="0" cy="-12" rx="4.5" ry="6" fill="${ink}"/><path d="M-3.2 -12h6.4" stroke="#e8559a" stroke-width="2"/><circle cx="0" cy="-19" r="3" fill="${ink}"/>`;
  } else if (mark === "coins") { // J$: a spill of gold coins beneath
    front = [[-14, 40], [0, 43], [14, 40], [-7, 36], [7, 36]].map(([x, yy]) => `<ellipse cx="${x}" cy="${yy}" rx="7" ry="3" fill="${gold}" stroke="#8a6a1e" stroke-width=".8"/>`).join("") + `<text x="0" y="-30" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="11" fill="${gold}">J$</text>`;
  }
  const star = (x, yy) => `<path d="M${x} ${yy - 6}l1.8 3.9 4.2.5-3.1 2.9.8 4.2-3.7-2.1-3.7 2.1.8-4.2-3.1-2.9 4.2-.5z" fill="${gold}"/>`;
  if (cls === "emblem") return `${behind}${crossed}${skull()}${front}`;
  return `<svg class="${cls}" viewBox="0 0 200 140" role="img" aria-label="${esc(D.managers[k].name)}'s crew flag" xmlns="http://www.w3.org/2000/svg">
    ${lgCloth(8, 10, 184, 120)}<path d="M8 10C72.4 3 136.8 17 192 10V130C136.8 137 72.4 123 8 130Z" fill="none" stroke="hsl(${h} 60% 45%)" stroke-width="5" transform="translate(0 0)" opacity=".95"/>
    ${[...Array(Math.min(titles, 5))].map((_, j) => star(26 + j * 15, 28)).join("")}
    ${corner}<g transform="translate(100 74) scale(1.12)">${behind}${crossed}${skull()}${front}</g></svg>`; };
TROPHY.bowl = { art: (i) => { const r = -36 * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), tx = 121 + 46 * c, ty = 112 + 46 * sn;
  return `<g transform="translate(120 238) scale(1.2) translate(-120 -238)"><path d="M113 134h14l15 84H98z" fill="url(#g${i})"/>${trShine("M114 138h4l-8 76h-5z")}
  <path d="M107 138q13-12 26 0l-4 4h-18z" fill="url(#g${i})" stroke="#6e4a12" stroke-width=".8"/><path d="M86 216h68l6 22H80z" fill="url(#g${i})"/>
  ${trBall(i, 121, 112, -36)}${trHat(tx - 9 * c, ty - 9 * sn - 2, 26, 0.5)}</g>`; } };
// Every trophy carries the league flag on its plinth
const trPlinth = () => `${lgCloth(103, 243, 34, 18, 1.5)}${lgEmblem(120, 252, 0.13)}`;
// Names and links for a trophy: the awards, plus the Buckaroo Bowl
const trInfo = (k) => (k === "bowl" ? { nm: "Buckaroo Bowl", cat: "Champion", go: "trophies" } : { ...awInfo(k), go: `aw-${k}` });
// ---------- Championship banners: one per Buckaroo Bowl, hung in the rafters like an NBA title banner ----------
// The cloth is the champion's team color with gold trim; the league flag, the Bowl's numeral, the year, the team as it was
// named that season, the manager and record, and a star per title he had won by then in the header band. Every Bowl has
// its own design, never repeated, prestigious rather than storytelling (Sonny wanted them majestic, with no lore on them):
// an angular cut (he found rounded ones odd) and its finery. Designed through 2035 (BANNER_FORM); a season past that takes
// an unused design if any is left, and the build warns until one is drawn.
const BANNER_FORM = { 2023: "point", 2024: "swallow", 2025: "fringe", 2026: "tripoint", 2027: "stepped", 2028: "twin", 2029: "gonfalon",
  2030: "chamfer", 2031: "crown", 2032: "pendant", 2033: "twintail", 2034: "battlement", 2035: "arrow" };
const BANNER_FORMS = [...new Set(Object.values(BANNER_FORM))];
// The design for a season from a keyed list: its own if set, else the next unused one (null once they run out)
const uniqueForm = (y, set, pool, fin) => { if (set[y]) return set[y]; const used = new Set(Object.values(set).map((v) => v.form || v));
  const left = pool.filter((f) => !used.has(f)), open = fin.filter((x) => !set[x]).sort((a, b) => a - b); return left[open.indexOf(y)] || null; };
// Each design: its cut, its trim (scaled from the cut as a double line, a rope or a band, or drawn by hand for deep cuts so
// it never crosses the text) and its finery: tassels, a laurel wreath or a gold medallion around the flag, bullion fringe,
// gold balls on crown tips, tabs with their own trim, a double gold rule under the header (crest)
const BANNER = {
  point: { cut: "M6 10H114V178L60 208L6 178Z", trim: [1.6, 0.6] },
  swallow: { cut: "M6 10H114V208L60 182L6 208Z", trim: [2.2] },
  fringe: { cut: "M6 10H114V194H6Z", trim: [1.4, "rope"], fringe: true },
  tripoint: { cut: "M6 10H114V186L96 210L78 186L60 210L42 186L24 210L6 186Z", path: "M11 26H109V184L96 202L78 178L60 202L42 178L24 202L11 184Z", trim: [1.8], tassels: [[24, 210], [60, 210], [96, 210]] },
  stepped: { cut: "M6 10H114V180H96V194H78V208H42V194H24V180H6Z", path: "M11 26H109V176H91V189H73V202H47V189H29V176H11Z", trim: [2], wreath: true },
  twin: { cut: "M6 10H114V184L87 210L60 184L33 210L6 184Z", path: "M11 26H109V182L87 203L60 178L33 203L11 182Z", trim: [1.6], tassels: [[33, 210], [87, 210]], crest: true },
  gonfalon: { cut: "M6 10H114V176H112V206H82V176H75V206H45V176H38V206H8V176H6Z", path: "M11 26H109V172H11Z", trim: [1.8], tabs: [[8, 38], [45, 75], [82, 112]], tabY: [176, 206], tassels: [[23, 206], [60, 206], [97, 206]] },
  chamfer: { cut: "M6 10H114V188L100 202H20L6 188Z", path: "M11 26H109V185L97 197H23L11 185Z", trim: [1.6], bullion: [22, 98, 202], medallion: true },
  crown: { cut: "M6 10H114V186L103.2 204L92.4 186L81.6 204L70.8 186L60 204L49.2 186L38.4 204L27.6 186L16.8 204L6 186Z", path: "M11 26H109V182H11Z", trim: [1.8], balls: [16.8, 38.4, 60, 81.6, 103.2].map((x) => [x, 204]), crest: true },
  pendant: { cut: "M6 10H114V172L68 194V214H52V194L6 172Z", path: "M11 26H109V169L64 190V208H56V190L11 169Z", trim: [2], tassels: [[60, 214]], wreath: true, medallion: true, crest: true },
  twintail: { cut: "M6 10H114V178H112V210H76V178H44V210H8V178H6Z", path: "M11 26H109V174H11Z", trim: [1.6], tabs: [[8, 44], [76, 112]], tabY: [178, 210], tassels: [[26, 210], [94, 210]], wreath: true },
  battlement: { cut: "M6 10H114V206H98V190H82V206H66V190H54V206H38V190H22V206H6Z", path: "M11 26H109V184H11Z", trim: [1.8], medallion: true, crest: true },
  arrow: { cut: "M6 10H114V178H96L60 210L24 178H6Z", path: "M11 26H109V174H93L60 202L27 174H11Z", trim: [1.8], tassels: [[6, 178], [114, 178]], wreath: true },
};
const bannerArt = (y) => { const s = S[y], c = s && s.done && s.teams.find((t) => t.final === 1); if (!c) return "";
  const h = hue[c.mgr] ?? 210, nm = nameAt(c, s.regWeeks).toUpperCase(), gold = "#e9c46a", deep = "#b8913a", cream = "#f4ecd6", bn = y - D.firstYear + 1;
  const form = uniqueForm(y, BANNER_FORM, BANNER_FORMS, D.seasons.filter((x) => x.done && x.teams.some((t) => t.final === 1)).map((x) => x.year)) || "point";
  const B = BANNER[form], [w1, w2] = B.trim, cloth = `hsl(${h} 48% 22%)`, dark = `hsl(${h} 48% 15%)`;
  const titles = D.seasons.filter((x) => x.done && x.year <= y && x.teams.some((t) => t.final === 1 && t.mgr === c.mgr)).length;
  const fit = (t, w, max) => Math.min(max, w / (t.length * 0.66));
  const tx = (yy, size, fill, t, ls = 0.8) => `<text x="60" y="${yy}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${size.toFixed(1)}" fill="${fill}" letter-spacing="${ls}">${esc(t)}</text>`;
  const inset = (sx, sy) => `transform="translate(60 112) scale(${sx} ${sy}) translate(-60 -112)"`;
  const trim = B.path ? `<path d="${B.path}" fill="none" stroke="${gold}" stroke-width="${w1}"/>` : `<path d="${B.cut}" ${inset(0.86, 0.87)} fill="none" stroke="${gold}" stroke-width="${w1}" vector-effect="non-scaling-stroke"${w2 === "rope" ? ' stroke-dasharray="3 1.5"' : ""}/>`
    + (typeof w2 === "number" ? `<path d="${B.cut}" ${inset(0.8, 0.83)} fill="none" stroke="${gold}" stroke-width="${w2}" opacity=".7" vector-effect="non-scaling-stroke"/>` : "");
  const fringe = B.fringe ? `<path d="${[...Array(27)].map((_, j) => `M${8 + j * 4} 194v13`).join("")}" stroke="${gold}" stroke-width="1.6"/><path d="M6 194H114" stroke="${gold}" stroke-width="2"/>` : "";
  // Bullion fringe: heavy twisted gold cords along the bottom edge
  const bullion = B.bullion ? (([x1, x2, yy]) => `<path d="${[...Array(Math.floor((x2 - x1) / 4) + 1)].map((_, j) => `M${x1 + j * 4} ${yy}v12`).join("")}" stroke="${gold}" stroke-width="2.4"/><path d="${[...Array(Math.floor((x2 - x1) / 4) + 1)].map((_, j) => `M${x1 + j * 4 - 1} ${yy + 3}l2 2M${x1 + j * 4 - 1} ${yy + 7}l2 2`).join("")}" stroke="${deep}" stroke-width=".6"/><path d="M${x1 - 2} ${yy}H${x2 + 2}" stroke="${gold}" stroke-width="2.4"/>`)(B.bullion) : "";
  const star = (x, yy = 11.5) => `<path d="M${x} ${yy}l1.6 3.3 3.6.4-2.7 2.5.7 3.6-3.2-1.8-3.2 1.8.7-3.6-2.7-2.5 3.6-.4z" fill="${gold}"/>`;
  const tabs = B.tabs ? B.tabs.map(([a, b]) => `<rect x="${a + 3}" y="${B.tabY[0] + 3}" width="${b - a - 6}" height="${B.tabY[1] - B.tabY[0] - 6}" fill="none" stroke="${gold}" stroke-width=".9"/>${star((a + b) / 2, (B.tabY[0] + B.tabY[1]) / 2 - 4.5)}`).join("") : "";
  const tassel = ([x, yy]) => `<path d="M${x} ${yy}v5" stroke="${gold}" stroke-width="1.2"/><circle cx="${x}" cy="${yy + 7.5}" r="2.7" fill="${gold}"/><path d="M${x - 2.6} ${yy + 9.8}h5.2l2.6 13.5h-10.4z" fill="${gold}"/><path d="M${x - 1.6} ${yy + 11}v11.6M${x} ${yy + 11}v12M${x + 1.6} ${yy + 11}v11.6" stroke="${deep}" stroke-width=".5"/><path d="M${x - 3} ${yy + 10.6}h6" stroke="${deep}" stroke-width=".8"/>`;
  const balls = (B.balls || []).map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r="2.3" fill="${gold}"/>`).join("");
  // Around the flag: a gold medallion with rays, a laurel wreath, or both
  const medal = B.medallion && B.wreath ? `<circle cx="60" cy="46" r="12.5" fill="${dark}" stroke="${gold}" stroke-width="1.1"/>` : B.medallion ? `${[...Array(20)].map((_, j) => { const a = (j * 18 * Math.PI) / 180; return `<path d="M${(60 + 15.5 * Math.cos(a)).toFixed(1)} ${(46 + 15.5 * Math.sin(a)).toFixed(1)}L${(60 + 18 * Math.cos(a)).toFixed(1)} ${(46 + 18 * Math.sin(a)).toFixed(1)}" stroke="${gold}" stroke-width=".9"/>`; }).join("")}<circle cx="60" cy="46" r="14.5" fill="${dark}" stroke="${gold}" stroke-width="1.2"/>` : "";
  const leaf = (r, deg, side) => { const a = (deg * Math.PI) / 180, x = 60 + r * Math.cos(a), yy = 46 + r * Math.sin(a); return `<ellipse cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" rx="3.4" ry="1.4" transform="rotate(${(deg + 90 + side * 28).toFixed(0)} ${x.toFixed(1)} ${yy.toFixed(1)})" fill="${gold}"/>`; };
  const wreath = B.wreath ? (([r]) => [...Array(7)].map((_, j) => leaf(r, 112 + j * 19, 1) + leaf(r, 68 - j * 19, -1)).join("") + `<path d="M56 ${46 + r + 1}l4 2 4-2" stroke="${gold}" stroke-width="1" fill="none"/>`)([18]) : "";
  const crest = B.crest ? `<path d="M6 23.6H114M6 25.6H114" stroke="${gold}" stroke-width=".7"/>` : "";
  const n = Math.min(titles, 6), rec = `${c.w}–${c.l}${c.t ? `–${c.t}` : ""}`;
  // Tall enough for whatever hangs below the cloth
  const H = Math.max(212, ...(B.tassels || []).map(([, yy]) => yy + 25), B.bullion ? B.bullion[2] + 14 : 0);
  return `<svg class="banner" viewBox="0 0 120 ${H}" role="img" aria-label="Buckaroo Bowl ${roman(bn)} champions banner, ${esc(nameAt(c, s.regWeeks))}, ${y}" xmlns="http://www.w3.org/2000/svg">
  <path d="M30 0v12M90 0v12" stroke="#8a8a92" stroke-width="1.5"/>
  <path d="${B.cut}" fill="${cloth}"/><path d="M6 10h108v13H6z" fill="${dark}"/>${crest}${fringe}${bullion}${trim}${tabs}${(B.tassels || []).map(tassel).join("")}${balls}
  ${[...Array(n)].map((_, k) => star(60 + (k - (n - 1) / 2) * 10)).join("")}
  ${medal}${wreath}${lgEmblem(60, 46, 0.25)}
  ${tx(74, 6.8, cream, "BUCKAROO BOWL", 1.2)}
  ${tx(108, fit(roman(bn), 76, 32), gold, roman(bn), 1)}
  ${tx(122, 8.6, cream, "CHAMPIONS", 1.8)}
  <path d="M34 130h52" stroke="${gold}" stroke-width=".8"/>
  ${tx(146, 15, gold, String(y), 1.5)}
  ${tx(158, fit(nm, 80, 8.4), cream, nm, 0.4)}
  ${tx(168, 6.2, cream, `${D.managers[c.mgr].name.toUpperCase()} · ${rec}`, 0.6).replace("<text", '<text opacity=".75"')}</svg>`; };
// The rafters: every title banner in order, each linking to its Bowl
const rafters = (ys) => (ys.length ? `<div class="rafters"><div class="beam"></div><div class="flags">${ys.map((y) => `<button class="bflag" data-go="bowl-${y}" aria-label="Buckaroo Bowl ${roman(y - D.firstYear + 1)}">${bannerArt(y)}</button>`).join("")}</div></div>` : "");
// ---------- The Hall of Shame: one Bum Bowl loser's mark of shame per season, bum-themed with a few One Piece punishments ----------
// Each Bum Bowl has its own, never repeated (Sonny: new ones every year, some built off the league's lore): SHAME picks each
// season's form and an optional line of lore printed on it; a season without an entry takes the next form no season has used.
// Designed through 2035 (SHAME): a toilet paper strip, a plain cardboard WILL DRAFT FOR FOOD sign, an Impel Down cell plate,
// a WALK THE PLANK sign, a tag on a hobo's bindle, a paper bag, a note out of a bottle (marooned), a garbage can, a Marines
// notice of fine, The Bum Daily's front page (Bum Bowl X), seastone shackles' tag, a pawn ticket, a sandwich board. All carry BUM BOWL and its numeral, LAST PLACE, the year, the team as named that season,
// the manager and record, and the Marines' ฿25M fine stamped crooked; a repeat loser's says which time it is (the toilet
// paper runs a sheet longer for each). Add an entry, and new art once these run out, when a season ends (ask Sonny).
const SHAME = { 2023: { form: "tp" }, 2024: { form: "sign" }, 2025: { form: "cell" }, 2026: { form: "plank" }, 2027: { form: "bindle" }, 2028: { form: "bag" },
  2029: { form: "bottle" }, 2030: { form: "trash" }, 2031: { form: "notice" }, 2032: { form: "paper" }, 2033: { form: "shackles" }, 2034: { form: "pawn" }, 2035: { form: "sandwich" } };
const SHAME_FORMS = [...new Set(Object.values(SHAME).map((v) => v.form))];
const bumLoser = (s) => { const g = bumGame(s); if (!g || !g.win) return null; const id = g.win === g.h ? g.a : g.h; return { t: s.byId[id], k: mgrAt(s.byId[id], g.wk) }; };
let shameN = 0;
const shameArt = (y) => { const s = S[y], L = s && bumLoser(s); if (!L) return "";
  const { t, k } = L, i = `tp${shameN++}`, nm = nameAt(t, s.regWeeks).toUpperCase(), bn = y - D.firstYear + 1, sh = SHAME[y] || {};
  const form = (sh.form || uniqueForm(y, Object.fromEntries(Object.entries(SHAME).map(([k, v]) => [k, v.form])), SHAME_FORMS, D.seasons.filter((x) => bumLoser(x)).map((x) => x.year))) || "tp";
  const times = D.seasons.filter((x) => x.year <= y && (bumLoser(x) || {}).k === k).length, rec = `${t.w}–${t.l}${t.t ? `–${t.t}` : ""}`;
  const fit = (txt, w, max) => Math.min(max, w / (txt.length * 0.66));
  const SERIF = "Georgia, 'Times New Roman', serif", HAND = "'Marker Felt', 'Comic Sans MS', 'Chalkboard SE', cursive";
  const tx = (yy, size, fill, txt, ls = 0.8, o = {}) => `<text x="${o.x ?? 60}" y="${yy}" text-anchor="middle" font-family="${o.f || SERIF}" font-weight="700" font-size="${size.toFixed(1)}" fill="${fill}" letter-spacing="${ls}"${o.op ? ` opacity="${o.op}"` : ""}${o.rot ? ` transform="rotate(${o.rot} ${o.x ?? 60} ${yy})"` : ""}>${esc(txt)}</text>`;
  // The words every form carries, from a top line down, in its own ink, accent and lettering
  const words = (y0, ink, acc, f, w = 84) => tx(y0, 7.4, ink, "BUM BOWL", 1.4, { f }) + tx(y0 + 41, fit(roman(bn), 64, 27), acc, roman(bn), 1, { f })
    + tx(y0 + 54, 7.8, ink, "LAST PLACE", 1.5, { f }) + tx(y0 + 78, 14, ink, String(y), 1.5, { f }) + tx(y0 + 92, fit(nm, w, 8.2), ink, nm, 0.4, { f })
    + tx(y0 + 102, 6, ink, `${D.managers[k].name.toUpperCase()} · ${rec}`, 0.5, { f, op: 0.75 });
  const stamp = (cy, red = "#c0392b") => `<g transform="rotate(-11 60 ${cy})" opacity=".85"><rect x="22" y="${cy - 12}" width="76" height="25" rx="2" fill="none" stroke="${red}" stroke-width="1.6"/>${tx(cy - 0.5, 9, red, "FINED ฿25M", 1)}${tx(cy + 8.3, 4.1, red, "BY ORDER OF THE MARINES", 0.2)}</g>`;
  // Under the stamp: a line of lore if the season has one, else which time this is for a repeat loser
  const again = (yy, ink, f) => (sh.note ? tx(yy, fit(sh.note.toUpperCase(), 80, 6.6), ink, sh.note.toUpperCase(), 1, { f, op: 0.8 }) : times > 1 ? tx(yy, 6.6, ink, `${ord(times).toUpperCase()} TIME`, 1.2, { f, op: 0.7 }) : "");
  let H, art;
  if (form === "tp") {
    // A strip off a roll on a holder, a sheet longer for each time before, torn at the end
    const extra = times - 1, ink = "#4d4a44"; H = 200 + extra * 34;
    const tear = [...Array(13)].map((_, j) => `${14 + j * 7.67} ${H - 4 - (j % 2 ? 3 : 0) - ((j * 7) % 3)}`).join(" L");
    const perf = (yy) => `<path d="M14 ${yy}h92" stroke="#b9b3a3" stroke-width=".8" stroke-dasharray="2.5 2.5"/>`;
    art = `<defs><linearGradient id="r${i}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset=".55" stop-color="#ece6d6"/><stop offset="1" stop-color="#cfc8b4"/></linearGradient>
      <pattern id="q${i}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r=".7" fill="#d9d2c0"/></pattern></defs>
      <path d="M4 14h112" stroke="#9a9aa2" stroke-width="3" stroke-linecap="round"/><rect x="2" y="9" width="5" height="10" rx="1.5" fill="#7d7d86"/><rect x="113" y="9" width="5" height="10" rx="1.5" fill="#7d7d86"/>
      <path d="M14 22 L14 ${H - 4} L${tear} L106 22z" fill="#f7f4ea"/><path d="M14 22 L14 ${H - 4} L${tear} L106 22z" fill="url(#q${i})" opacity=".8"/>
      <rect x="10" y="4" width="100" height="22" rx="10" fill="url(#r${i})" stroke="#c9c1ac" stroke-width=".8"/><path d="M14 24q46 6 92 0" stroke="#bdb5a0" stroke-width=".8" fill="none"/>
      ${perf(58)}${perf(104)}${perf(150)}${[...Array(extra)].map((_, j) => perf(184 + j * 34)).join("")}
      ${words(44, ink, "#a5441c")}${stamp(170)}${[...Array(extra)].map((_, j) => tx(204 + j * 34, 6.6, ink, `${ord(j + 2).toUpperCase()} TIME`, 1.2, { op: 0.55 })).join("")}`;
  } else if (form === "sign") {
    // A plain cardboard sign on a string from a nail, WILL DRAFT FOR FOOD across the top in marker
    const ink = "#2b2520", f = HAND; H = 226;
    art = `<circle cx="60" cy="5" r="2.2" fill="#8a8a92"/><path d="M60 5L24 22M60 5L96 22" stroke="#6b5a45" stroke-width="1"/>
      <rect x="10" y="20" width="100" height="202" rx="3" fill="#c49a62"/><rect x="14" y="24" width="92" height="194" rx="2" fill="none" stroke="#a37a46" stroke-width=".8"/>
      ${tx(38, 6.2, "#7a1f12", "WILL DRAFT FOR FOOD", 0.4, { f })}<path d="M30 45h60" stroke="#7a1f12" stroke-width=".8" opacity=".6"/>
      ${words(60, ink, "#7a1f12", f, 82)}${stamp(186)}${again(212, ink, f)}`;
  } else if (form === "cell") {
    // An Impel Down cell: bars, and an iron plate bolted across them with the inmate's sentence
    const ink = "#e6ddd0"; H = 222;
    art = `<rect x="4" y="2" width="112" height="${H - 4}" rx="3" fill="#24201d"/>${[...Array(8)].map((_, j) => `<rect x="${10 + j * 14}" y="2" width="4" height="${H - 4}" fill="#5b5f66"/>`).join("")}
      <rect x="4" y="6" width="112" height="5" fill="#4a4e55"/><rect x="4" y="${H - 12}" width="112" height="5" fill="#4a4e55"/>
      <rect x="14" y="22" width="92" height="${H - 46}" rx="3" fill="#5d3a26" stroke="#3a2418" stroke-width="2"/><rect x="18" y="26" width="84" height="${H - 54}" rx="2" fill="none" stroke="#8a5a38" stroke-width=".8"/>
      ${[[20, 28], [100, 28], [20, H - 32], [100, H - 32]].map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r="2" fill="#9a8a7a"/>`).join("")}
      ${tx(40, 6.4, "#e0a060", "IMPEL DOWN", 1.6)}${words(52, ink, "#e0a060", SERIF, 76)}${stamp(176, "#e05a48")}${again(H - 26, ink)}`;
  } else if (form === "plank") {
    // A sign of three boards nailed together, hung from the end of the plank, WALK THE PLANK burned in
    const ink = "#2e1d10"; H = 214;
    art = `<rect x="0" y="6" width="120" height="9" rx="1.5" fill="#7a5530"/><path d="M0 10h120" stroke="#5e3f22" stroke-width=".6"/><path d="M34 15v12M86 15v12" stroke="#6b5a45" stroke-width="1.2"/>
      ${[0, 1, 2, 3].map((j) => `<rect x="10" y="${26 + j * 44}" width="100" height="43" rx="2" fill="${["#b07a46", "#a8713e", "#b5804c", "#a46c3a"][j]}" stroke="#6e4522" stroke-width="1"/><path d="M14 ${36 + j * 44}q30 -3 50 0t42 1M14 ${54 + j * 44}q36 3 60 0t32 -1" stroke="#8a5a30" stroke-width=".6" fill="none" opacity=".7"/>`).join("")}
      ${[0, 1, 2, 3].flatMap((j) => [16, 104].map((x) => `<circle cx="${x}" cy="${47 + j * 44}" r="1.6" fill="#3d2a1a"/>`)).join("")}
      ${tx(40, 7, "#4a1a0a", "WALK THE PLANK", 1.2)}${words(54, ink, "#5a1608", SERIF, 80)}${stamp(180)}${again(H - 4, "#ccc")}`;
  } else if (form === "bindle") {
    // A hobo's bindle on its stick, with a manila tag hanging from it
    const ink = "#3b2f1e"; H = 224;
    art = `<path d="M2 30L118 8" stroke="#7a5530" stroke-width="4" stroke-linecap="round"/>
      <path d="M84 14q-10 2-12 16q4 16 22 14q16-2 18-16q-2-14-18-16q-6 0-10 2z" fill="#b8322a"/>${[[80, 26], [92, 20], [100, 32], [88, 38], [104, 22]].map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r="2" fill="#f4e6d0"/>`).join("")}
      <path d="M94 12l-4-6 6 2 4-6 0 8" fill="#9a2620"/><path d="M60 21L60 34" stroke="#8a7a60" stroke-width="1"/>
      <path d="M22 44L38 34H82L98 44V${H - 8}H22Z" fill="#e2c891" stroke="#b89a5c" stroke-width="1.2"/><circle cx="60" cy="40" r="3" fill="none" stroke="#b89a5c" stroke-width="1.5"/>
      ${words(60, ink, "#8a2a1a", SERIF, 70)}${stamp(186)}${again(H - 14, ink)}`;
  } else if (form === "bag") {
    // A crumpled brown paper bag, the kind a bum keeps his bottle in
    const ink = "#3a2a18"; H = 214;
    art = `<path d="M12 30L18 20L26 28L34 16L44 26L54 14L62 26L72 15L80 27L90 17L98 28L104 19L108 30V${H - 4}H12Z" fill="#b98a55"/>
      <path d="M12 30H108" stroke="#9c6f3e" stroke-width="1"/><path d="M20 34V${H - 8}M100 34V${H - 8}" stroke="#a37744" stroke-width=".8" stroke-dasharray="1 0" opacity=".6"/>
      <path d="M12 ${H - 4}L22 ${H - 14}H98L108 ${H - 4}" fill="none" stroke="#9c6f3e" stroke-width=".8"/>
      ${words(50, ink, "#7a2412", SERIF, 76)}${stamp(174)}${again(196, ink)}`;
  } else if (form === "bottle") {
    // Marooned: a note unrolled out of a bottle washed up with it
    const ink = "#3b2a14"; H = 234;
    art = `<g transform="rotate(-8 64 14)"><path d="M30 8H82Q92 8 96 12H104V18H96Q92 22 82 22H30Q24 22 24 15Q24 8 30 8Z" fill="#3f7a5c" opacity=".9"/><path d="M34 11H78" stroke="#9fd0b0" stroke-width="1.4" opacity=".7"/><rect x="104" y="10" width="7" height="10" rx="1.5" fill="#a07848"/></g>
      <rect x="14" y="34" width="92" height="${H - 58}" fill="#ecdcb0"/><rect x="10" y="28" width="100" height="10" rx="5" fill="#d9c391" stroke="#b39a62" stroke-width=".8"/><rect x="10" y="${H - 26}" width="100" height="10" rx="5" fill="#d9c391" stroke="#b39a62" stroke-width=".8"/>
      ${tx(50, 6.6, "#6a4a1c", "MAROONED", 2)}${words(62, ink, "#7a2412", SERIF, 80)}${stamp(186)}${again(H - 34, ink)}`;
  } else if (form === "trash") {
    // A dented garbage can with the verdict on a paper label taped to it
    const ink = "#2f2f33"; H = 222;
    art = `<path d="M48 6h24v6H48z" fill="none" stroke="#7d8088" stroke-width="2.4"/><path d="M8 14H112L108 24H12Z" fill="#9aa0a8"/>
      <path d="M12 24H108L102 ${H - 4}H18Z" fill="#b4b9c0"/>${[30, 46, 62, 78, 94].map((x) => `<path d="M${x} 28V${H - 8}" stroke="#9ca1a9" stroke-width="2"/>`).join("")}
      <path d="M14 70H106M16 160H104" stroke="#8f949c" stroke-width="2.4"/><path d="M84 40l8 6-4 8" fill="none" stroke="#8f949c" stroke-width="1"/>
      <rect x="20" y="36" width="80" height="${H - 54}" fill="#f4f1e8"/><rect x="50" y="32" width="20" height="8" fill="#e9e1c2" opacity=".85"/><rect x="50" y="${H - 22}" width="20" height="8" fill="#e9e1c2" opacity=".85"/>
      ${words(54, ink, "#8a2a1a", SERIF, 72)}${stamp(178)}${again(H - 24, ink)}`;
  } else if (form === "notice") {
    // A Marines notice of the fine, nailed up, sealed in red wax under the gull
    const ink = "#2a2a30"; H = 234;
    art = `<circle cx="60" cy="8" r="2.4" fill="#8a8a92"/><path d="M12 10H108V${H - 6}H12Z" fill="#efe8d6" stroke="#c9bfa4" stroke-width="1"/>
      <path d="M48 24q6-6 12 0q6-6 12 0" fill="none" stroke="#2c5a9a" stroke-width="2"/>${tx(36, 5.2, "#2c5a9a", "MARINE HEADQUARTERS", 0.6)}${tx(46, 7, ink, "NOTICE OF FINE", 1.6)}
      <path d="M22 52H98" stroke="#2c5a9a" stroke-width=".8"/>${words(64, ink, "#8a2a1a", SERIF, 80)}${stamp(186)}
      <circle cx="88" cy="${H - 22}" r="8" fill="#a8261c"/><circle cx="88" cy="${H - 22}" r="5" fill="none" stroke="#7a1a12" stroke-width="1"/>${again(H - 18, ink)}`;
  } else if (form === "paper") {
    // The front page of the bum's blanket, The Bum Daily, the Bum Bowl the only story
    const ink = "#1e1e20"; H = 230;
    art = `<path d="M10 6H110V${H - 4}H10Z" fill="#ece8dc" stroke="#c8c2b0" stroke-width=".8"/>
      ${tx(22, 12, ink, "The Bum Daily", 0.2).replace('font-weight="700"', 'font-weight="700" font-style="italic"')}<path d="M16 27H104M16 29.5H104" stroke="${ink}" stroke-width=".7"/>
      ${tx(36, 4.4, "#555", `EXTRA · ${y} · LATE EDITION · ฿2`, 0.6)}<path d="M16 39H104" stroke="${ink}" stroke-width=".5"/>
      ${words(52, ink, "#8a2a1a", SERIF, 84)}${stamp(176)}${[0, 1, 2].map((c) => [0, 1, 2, 3, 4].map((r) => `<path d="M${18 + c * 29} ${200 + r * 4}h24" stroke="#9a968a" stroke-width="1"/>`).join("")).join("")}${again(H - 6, ink)}`;
  } else if (form === "shackles") {
    // Seastone shackles on a chain, an iron tag hanging off them
    const ink = "#e8e6e0"; H = 236;
    art = `<path d="M30 4L44 14M90 4L76 14" stroke="#6a6e76" stroke-width="2"/>${[[38, 18], [82, 18]].map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r="10" fill="none" stroke="#4f5a52" stroke-width="5"/><circle cx="${x}" cy="${yy}" r="10" fill="none" stroke="#7d8a80" stroke-width="1" opacity=".7"/>`).join("")}
      <path d="M48 18h24" stroke="#6a6e76" stroke-width="2.4" stroke-dasharray="4 2"/><path d="M60 18V32" stroke="#6a6e76" stroke-width="2"/>
      <path d="M16 36H104L110 44V${H - 6}H10V44Z" fill="#4c5058" stroke="#2f3238" stroke-width="1.5"/><circle cx="60" cy="42" r="2.6" fill="#2f3238"/>
      ${tx(56, 6.6, "#a8c4b0", "SEASTONE", 2)}${words(68, ink, "#e0b070", SERIF, 84)}${stamp(190, "#e05a48")}${again(H - 18, ink)}`;
  } else if (form === "pawn") {
    // A pawn ticket: hard times, the dignity pawned along with everything else
    const ink = "#2a2620"; H = 238;
    art = `<path d="M12 6H108V${H - 34}H12Z" fill="#f2d98c"/><path d="M12 ${H - 34}H108V${H - 6}H12Z" fill="#e8cc7a"/><path d="M12 ${H - 34}H108" stroke="#8a7a50" stroke-width="1" stroke-dasharray="3 2"/>
      <circle cx="60" cy="14" r="3" fill="none" stroke="#a08a50" stroke-width="1.5"/>${tx(28, 8, ink, "PAWN TICKET", 1.6)}${tx(37, 5, "#6a5a30", `No. ${y}-${String(bn).padStart(3, "0")} · NOT REDEEMED`, 0.5)}
      <path d="M20 41H100" stroke="${ink}" stroke-width=".6"/>${words(56, ink, "#8a2a1a", SERIF, 80)}${stamp(178)}${tx(H - 16, 6.2, ink, `${D.managers[k].name.toUpperCase()} · ${y}`, 0.6, { op: 0.7 })}${again(H - 37, ink)}`;
  } else {
    // A sandwich board, worn on the street: THE END IS NEAR
    const ink = "#222"; H = 226;
    art = `<path d="M34 34L46 4M86 34L74 4" stroke="#6b5a45" stroke-width="2.4"/><path d="M46 4H74" stroke="#6b5a45" stroke-width="2.4"/>
      <path d="M10 32H110V${H - 4}H10Z" fill="#f4f1ea" stroke="#3a3a3a" stroke-width="3"/>
      ${tx(48, 8.4, "#a2241a", "THE END IS NEAR", 1.2, { f: HAND })}<path d="M24 54H96" stroke="#a2241a" stroke-width="1" opacity=".6"/>
      ${words(70, ink, "#a2241a", HAND, 80)}${stamp(192)}${again(H - 12, ink, HAND)}`;
  }
  return `<svg class="shame" viewBox="0 0 120 ${H}" role="img" aria-label="Bum Bowl ${roman(bn)} last place, ${esc(nameAt(t, s.regWeeks))}, ${y}" xmlns="http://www.w3.org/2000/svg">${art}</svg>`; };
// The Hall of Shame row: each loser's mark, linking to its Bum Bowl
const shameRow = (ys) => (ys.length ? `<div class="shamerow">${ys.map((y) => `<button class="bflag" data-go="bum-${y}" aria-label="Bum Bowl ${roman(y - D.firstYear + 1)}">${shameArt(y)}</button>`).join("")}</div>` : "");
// ---------- Championship rings: one per Buckaroo Bowl, in the champion's color, at the front of a ringed player's trophy case ----------
// Each Buckaroo Bowl ring has its own build: a shape by Bowl number (ship's wheel, cushion, crown, Log Pose compass, shield,
// then around again; RING_STORY can pick one), its own halo and stone cut, the gem nearest the champion's team color, and in the
// stone the champion crew's own Jolly Roger (RING_SIGIL: crossed footballs plus the crew's mark). The team and a phrase sit on
// either side of an ornament at six o'clock, the year, team and a line on the band. Seasons without a story get a star per
// title the manager has won and his regular-season record.
const RING_STORY = {
  2023: { right: "CHAMPIONS", band: "THE FIRST", mid: "star" },
  2024: { right: "BACK TO BACK", band: "2023 · 2024", mid: "stars" },
  2025: { right: "CHAMPIONS", band: "WORST TO FIRST", mid: "crown" },
};
// The crew's mark in the stone: a clone army that grows with each title (the Habibsters' logo), ivy for Sonny
const RING_SIGIL = { 2023: { clones: 3 }, 2024: { clones: 5 }, 2025: { head: "ivy" } };
const RING_FORMS = ["wheel", "cushion", "crown", "compass", "shield"];
let ringN = 0;
// The stone is the gem nearest the champion's team color, each at its own depth (a raw green reads as lime)
const RING_GEMS = [[20, 32, 80, 48], [50, 146, 68, 38], [110, 160, 55, 34], [150, 185, 62, 42], [195, 216, 67, 54], [245, 272, 55, 50], [290, 325, 62, 42], [330, 352, 70, 45]];
const ringGem = (h) => { const g = [...RING_GEMS].reverse().find(([from]) => h >= from) || RING_GEMS[RING_GEMS.length - 1], [, hh, sat, l] = g;
  return [`hsl(${hh} ${sat}% ${Math.min(l + 36, 86)}%)`, `hsl(${hh} ${sat}% ${l}%)`, `hsl(${hh} ${Math.min(sat + 8, 90)}% ${Math.round(l * 0.42)}%)`]; };
const ringArt = (y, small) => { const s = S[y], c = s && s.teams.find((t) => t.final === 1); if (!c) return "";
  const i = `q${ringN++}`, h = hue[c.mgr] ?? 210, R2 = Math.PI / 180, nm = nameAt(c, s.regWeeks).toUpperCase(), bn = y - D.firstYear + 1;
  const titles = D.seasons.filter((x) => x.done && x.year <= y && x.teams.some((t) => t.final === 1 && t.mgr === c.mgr)).length;
  const st = RING_STORY[y] || { right: "CHAMPIONS", band: `${c.w}–${c.l}${c.t ? `–${c.t}` : ""}`, mid: titles > 1 ? "stars" : "star" };
  const form = st.form || RING_FORMS[(bn - 1) % RING_FORMS.length];
  const BX = 140, BY = 176, RX = 74, RY = 96, gem = `url(#d${i})`, ink = "#4a3008", CX = 140, CY = 120;
  const P = (r, a) => [CX + r * Math.cos(a * R2), CY + r * Math.sin(a * R2)], f = (n) => n.toFixed(1);
  const star = (x, yy) => `<path transform="translate(${x} ${yy}) scale(.72) translate(${-x} ${-yy})" d="M${x} ${yy - 9}l3 7 7 .5-5.5 4.5 2 7-6.5-4-6.5 4 2-7-5.5-4.5 7-.5z" fill="${gem}" stroke="#b8862b" stroke-width=".6"/>`;
  const n = st.mid === "stars" ? Math.min(Math.max(titles, 2), 3) : 1, mid = st.mid === "crown"
    ? `<path d="M132 197l-1.5-10 5 4.5 4.5-7 4.5 7 5-4.5-1.5 10z" fill="${gem}" stroke="#b8862b" stroke-width=".7" stroke-linejoin="round"/><path d="M132 197h16" stroke="#b8862b" stroke-width="1.2"/>`
    : [...Array(n)].map((_, k) => star(140 + (k - (n - 1) / 2) * 18, 191)).join("");
  const gap = st.mid === "crown" ? 18 : 10 + 7 * n, L = 74.5 * (220 * Math.PI / 180), g = (gap / L) * 100;
  const left = nm.length <= 12 ? nm : (c.abbrev || "").toUpperCase();
  const eng = (path, off, txt, size) => `<text font-family="Georgia, serif" font-weight="700" font-size="${size}" fill="${ink}" letter-spacing="1.2" dominant-baseline="central"><textPath href="#${path}${i}" startOffset="${off}%" text-anchor="middle">${esc(txt)}</textPath></text>`;
  const pave = (r, k, rr, fill) => [...Array(k)].map((_, j) => { const [x, yy] = P(r, (j / k) * 360); return `<circle cx="${f(x)}" cy="${f(yy)}" r="${rr}" fill="${typeof fill === "function" ? fill(j) : fill}" stroke="#b8862b" stroke-width=".6"/>`; }).join("");
  const sq = (x, yy, r, fill, rot = 45) => `<rect x="${f(x - r)}" y="${f(yy - r)}" width="${2 * r}" height="${2 * r}" transform="rotate(${rot} ${f(x)} ${f(yy)})" fill="${fill}" stroke="#6e4a12" stroke-width=".8"/>`;
  const rrect = (hw, rx) => `M${CX - hw + rx} ${CY - hw}H${CX + hw - rx}Q${CX + hw} ${CY - hw} ${CX + hw} ${CY - hw + rx}V${CY + hw - rx}Q${CX + hw} ${CY + hw} ${CX + hw - rx} ${CY + hw}H${CX - hw + rx}Q${CX - hw} ${CY + hw} ${CX - hw} ${CY + hw - rx}V${CY - hw + rx}Q${CX - hw} ${CY - hw} ${CX - hw + rx} ${CY - hw}Z`;
  const poly = (r, k, rot) => [...Array(k)].map((_, j) => P(r, rot + (j * 360) / k).map(f).join(" ")).join("L");
  const G = `url(#g${i})`, V = `url(#v${i})`, S_ = `url(#s${i})`, D_ = `url(#p${i})`;
  // The champion crew's own Jolly Roger
  const sg = { cross: "football", ...(RING_SIGIL[y] || {}) };
  // Crossbones: two footballs crossing at the skull, the second a true mirror of the first (laced ends both up)
  const ball = `<path d="M-54 0q54-30 108 0-54 30-108 0z" fill="url(#g${i})" stroke="#4a3008" stroke-width="2.2"/><path d="M-46 -4q46-17 92 0" fill="none" stroke="#fff6c8" stroke-width="1.6" opacity=".5"/><path d="M28 -4h16M31 -8v8M36 -8v8M41 -8v8" stroke="#4a3008" stroke-width="2"/><path d="M-42 -3q-1 3 0 6M42 -3q1 3 0 6" stroke="#4a3008" stroke-width="2" fill="none"/>`;
  const crossed = () => `<g transform="rotate(-34)">${ball}</g><g transform="scale(-1 1) rotate(-34)">${ball}</g>`;
  // An ivy wreath crowning the skull: a vine over the brow with leaves running down both sides
  const ivy = () => { // classic three-point ivy leaves on a vine over the brow
    const leaf = (x, yy, r) => `<g transform="translate(${x} ${yy}) rotate(${r})"><path d="M0 0L0 -3" stroke="#1f5a2b" stroke-width="1.4"/><path d="M0 -3C-3 -3 -8 -2 -9 -6C-7 -7 -5 -7 -4 -8C-6 -11 -4 -15 0 -18C4 -15 6 -11 4 -8C5 -7 7 -7 9 -6C8 -2 3 -3 0 -3Z" fill="#3c9a4e" stroke="#123d1d" stroke-width=".9" stroke-linejoin="round"/><path d="M0 -4V-15M0 -6L-6 -6M0 -6L6 -6" stroke="#9fd6a6" stroke-width=".6" opacity=".8"/></g>`;
    return `<path d="M-26 12Q-29 -25 0 -26Q29 -25 26 12" fill="none" stroke="#2b6b36" stroke-width="2.4" stroke-linecap="round"/>${[[-27, 6, -100], [-23, -14, -60], [-9, -26, -20], [9, -26, 20], [23, -14, 60], [27, 6, 100]].map(([x, yy, r]) => leaf(x, yy, r)).join("")}`; };
  const skull = (dx, dy, sc) => `<g transform="translate(${dx} ${dy}) scale(${sc})"><circle cx="0" cy="2" r="22" fill="#f2efe6" stroke="#4a3008" stroke-width="1.5"/><rect x="-13" y="16" width="26" height="13" rx="4" fill="#f2efe6" stroke="#4a3008" stroke-width="1.5"/>
    <ellipse cx="-8" cy="4" rx="6" ry="7" fill="#141418"/><ellipse cx="8" cy="4" rx="6" ry="7" fill="#141418"/><path d="M0 11l-3 6h6z" fill="#141418"/><path d="M-6 22v6M0 22v6M6 22v6" stroke="#141418" stroke-width="1.6"/></g>`;
  // A clone army: identical skulls fanned out behind the captain, outermost first so the front ones overlap them
  const army = (n) => [...Array(n - 1)].map((_, k) => { const side = k % 2 ? 1 : -1, rank = Math.floor(k / 2) + 1; return { side, rank }; })
    .sort((a, b) => b.rank - a.rank).map(({ side, rank }) => skull(side * (20 + 17 * (rank - 1)), -5 * rank, 1 - 0.2 * rank)).join("");
  const sigil = (x, yy, sc) => `<g transform="translate(${x} ${yy}) scale(${sc})">${crossed()}${sg.clones ? army(sg.clones) : ""}${skull(0, 0, 1)}
    ${sg.head === "ivy" ? ivy() : ""}</g>`;
  // Silhouette behind the top, the bezel, the halo and the center stone, by form
  let back = "", bezel = "", halo = "", stone = "";
  if (form === "wheel") { // Bowl I: the ship's wheel, a round brilliant
    back = [...Array(8)].map((_, k) => { const a = k * 45 + 22.5, [x1, y1] = P(86, a), [x2, y2] = P(100, a), [x3, y3] = P(102, a);
      return `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${V}" stroke-width="6" stroke-linecap="round"/><circle cx="${f(x3)}" cy="${f(y3)}" r="5.5" fill="${G}" stroke="#6e4a12" stroke-width=".8"/>`; }).join("");
    bezel = `<circle cx="${CX}" cy="${CY}" r="88" fill="${G}" stroke="#6e4a12" stroke-width="1.5"/><circle cx="${CX}" cy="${CY}" r="83.5" fill="none" stroke="#fff6c8" stroke-width="1" opacity=".5"/>`
      + `<path d="M${P(70, 200).map(f).join(" ")}A70 70 0 0 1 ${P(70, 340).map(f).join(" ")}" fill="none" stroke="#6e4a12" stroke-width="1" opacity=".5" stroke-dasharray="2 3"/>`;
    halo = `<circle cx="${CX}" cy="${CY}" r="58" fill="#3a2a0e"/>${pave(53, 40, 3.3, D_)}`;
    stone = `<circle cx="${CX}" cy="${CY}" r="46" fill="${S_}" stroke="${G}" stroke-width="3"/>${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M${CX} ${CY}L${P(44, a).map(f).join(" ")}" stroke="#fff" stroke-width=".8" opacity=".18"/>`).join("")}`;
  } else if (form === "cushion") { // Bowl II: a cushion top with princess-cut corners, a double halo for back to back, an emerald-cut stone
    back = [225, 315].map((a) => { const [x, yy] = P(112, a); return sq(x, yy, 9, D_); }).join("");
    bezel = `<path d="${rrect(88, 30)}" fill="${G}" stroke="#6e4a12" stroke-width="1.5"/><path d="${rrect(83.5, 27)}" fill="none" stroke="#fff6c8" stroke-width="1" opacity=".5"/>`;
    const side = (hw, k, step, r, fill) => [...Array(4)].map((_, sd) => [...Array(k)].map((_, j) => { const t = (j - (k - 1) / 2) * step, xy = [[t, -hw], [hw, t], [-t, hw], [-hw, -t]][sd];
      return `<circle cx="${CX + xy[0]}" cy="${CY + xy[1]}" r="${r}" fill="${fill(j)}" stroke="#b8862b" stroke-width=".6"/>`; }).join("")).join("");
    halo = `<path d="${rrect(54, 26)}" fill="#3a2a0e"/>${side(48, 7, 10, 3.2, (j) => (j % 2 ? S_ : D_))}<path d="${rrect(42, 14)}" fill="#3a2a0e" stroke="#b8862b" stroke-width=".6"/>${side(37, 6, 10, 2.9, () => D_)}`;
    const o = (hw, hh, k) => `M${CX - hw + k} ${CY - hh}H${CX + hw - k}L${CX + hw} ${CY - hh + k}V${CY + hh - k}L${CX + hw - k} ${CY + hh}H${CX - hw + k}L${CX - hw} ${CY + hh - k}V${CY - hh + k}Z`;
    stone = `<path d="${o(30, 30, 9)}" fill="${S_}" stroke="${G}" stroke-width="3"/><path d="${o(22, 22, 7)}" fill="none" stroke="#fff" stroke-width=".8" opacity=".22"/><path d="${o(14, 14, 4.5)}" fill="none" stroke="#fff" stroke-width=".8" opacity=".18"/>`;
  } else if (form === "crown") { // Bowl III: worst to first, a crown rising off the top, a baguette halo, an oval stone
    back = [-150, -120, -90, -60, -30].map((a) => { const [x1, y1] = P(80, a - 13), [x2, y2] = P(100 + (a === -90 ? 6 : 0), a), [x3, y3] = P(80, a + 13), [gx, gy] = P(104 + (a === -90 ? 6 : 0), a);
      return `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}L${f(x3)} ${f(y3)}Z" fill="${G}" stroke="#6e4a12" stroke-width="1.2" stroke-linejoin="round"/><circle cx="${f(gx)}" cy="${f(gy)}" r="${a === -90 ? 6.5 : 5}" fill="${a === -90 ? S_ : D_}" stroke="#6e4a12" stroke-width=".8"/>`; }).join("");
    bezel = `<circle cx="${CX}" cy="${CY}" r="88" fill="${G}" stroke="#6e4a12" stroke-width="1.5"/><circle cx="${CX}" cy="${CY}" r="83.5" fill="none" stroke="#fff6c8" stroke-width="1" opacity=".5"/>`;
    halo = `<ellipse cx="${CX}" cy="${CY}" rx="52" ry="60" fill="#3a2a0e"/>` + [...Array(28)].map((_, j) => { const a = (j / 28) * 360, [x, yy] = [CX + 46 * Math.cos(a * R2), CY + 54 * Math.sin(a * R2)];
      return `<rect x="${f(x - 2.2)}" y="${f(yy - 5.5)}" width="4.4" height="11" rx=".8" transform="rotate(${f(a + 90)} ${f(x)} ${f(yy)})" fill="${D_}" stroke="#b8862b" stroke-width=".5"/>`; }).join("");
    stone = `<ellipse cx="${CX}" cy="${CY}" rx="36" ry="44" fill="${S_}" stroke="${G}" stroke-width="3"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M${CX} ${CY}L${f(CX + 34 * Math.cos(a * R2))} ${f(CY + 42 * Math.sin(a * R2))}" stroke="#fff" stroke-width=".8" opacity=".16"/>`).join("")}`;
  } else if (form === "compass") { // a log pose: an octagon with compass points
    back = [0, 90, 180, 270].map((a) => { const [x1, y1] = P(84, a - 9), [x2, y2] = P(110, a), [x3, y3] = P(84, a + 9); return `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}L${f(x3)} ${f(y3)}Z" fill="${G}" stroke="#6e4a12" stroke-width="1.2"/>`; }).join("");
    bezel = `<path d="M${poly(90, 8, 22.5)}Z" fill="${G}" stroke="#6e4a12" stroke-width="1.5"/><path d="M${poly(85, 8, 22.5)}Z" fill="none" stroke="#fff6c8" stroke-width="1" opacity=".5"/>`;
    halo = `<path d="M${poly(60, 8, 22.5)}Z" fill="#3a2a0e"/>${pave(52, 32, 3.4, (j) => (j % 4 ? D_ : S_))}`;
    stone = `<circle cx="${CX}" cy="${CY}" r="44" fill="${S_}" stroke="${G}" stroke-width="3"/>`;
  } else { // shield
    const sh = `M${CX} ${CY - 92}L${CX + 84} ${CY - 66}V${CY + 6}Q${CX + 80} ${CY + 66} ${CX} ${CY + 92}Q${CX - 80} ${CY + 66} ${CX - 84} ${CY + 6}V${CY - 66}Z`;
    bezel = `<path d="${sh}" fill="${G}" stroke="#6e4a12" stroke-width="1.5"/>`;
    halo = `<circle cx="${CX}" cy="${CY}" r="58" fill="#3a2a0e"/>${pave(53, 36, 3.3, D_)}`;
    stone = `<circle cx="${CX}" cy="${CY}" r="46" fill="${S_}" stroke="${G}" stroke-width="3"/>`;
  }
  return `<svg class="ring" data-zoom="r:${y}" viewBox="0 0 280 300" role="img" aria-label="Buckaroo Bowl ${roman(bn)} ring" xmlns="http://www.w3.org/2000/svg"><defs>
  <linearGradient id="g${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".3" stop-color="#f2c94c"/><stop offset=".65" stop-color="#b8862b"/><stop offset="1" stop-color="#6e4a12"/></linearGradient>
  <linearGradient id="v${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".45" stop-color="#e0b445"/><stop offset="1" stop-color="#7a5418"/></linearGradient>
  <radialGradient id="s${i}" cx=".38" cy=".32" r=".75">${ringGem(h).map((c, k) => `<stop offset="${[0, 0.55, 1][k]}" stop-color="${c}"/>`).join("")}</radialGradient>
  <radialGradient id="d${i}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#dfe9f5"/><stop offset="1" stop-color="#9fb2c8"/></radialGradient>
  <radialGradient id="p${i}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f4f7fb"/><stop offset=".6" stop-color="#c7d2de"/><stop offset="1" stop-color="#8e9aa8"/></radialGradient>
  <radialGradient id="w${i}" cx=".5" cy=".42" r=".5"><stop offset="0" stop-color="#ffd75a" stop-opacity=".3"/><stop offset="1" stop-color="#ffd75a" stop-opacity="0"/></radialGradient>
  <path id="b${i}" d="M70 94.5A74.5 74.5 0 1 0 210 94.5"/>
  <path id="l${i}" d="M${BX} ${BY + RY}A${RX} ${RY} 0 0 1 ${BX} ${BY - RY}"/><path id="k${i}" d="M${BX} ${BY - RY}A${RX} ${RY} 0 0 1 ${BX} ${BY + RY}"/><path id="u${i}" d="M${BX - RX} ${BY}A${RX} ${RY} 0 0 0 ${BX + RX} ${BY}"/></defs>
  <ellipse cx="140" cy="140" rx="135" ry="135" fill="url(#w${i})"/>
  <ellipse cx="${BX}" cy="${BY}" rx="${RX}" ry="${RY}" fill="none" stroke="${V}" stroke-width="26"/>
  ${[-13, 13].map((d) => `<ellipse cx="${BX}" cy="${BY}" rx="${RX + d}" ry="${RY + d}" fill="none" stroke="#6e4a12" stroke-width="1.2" opacity=".45"/>`).join("")}
  ${small ? "" : `${eng("l", form === "cushion" ? 29 : 33, String(y), 13)}${eng("k", form === "cushion" ? 71 : 67, (c.abbrev || "").toUpperCase(), 13)}${eng("u", 50, st.band, 10)}`}
  ${back}${bezel}
  ${small ? "" : [[left, 50 - g, "end"], [st.right, 50 + g, "start"]].map(([t, o, an]) => `<text font-family="Georgia, serif" font-weight="700" font-size="10" fill="${ink}" textLength="88" lengthAdjust="spacing"><textPath href="#b${i}" startOffset="${o.toFixed(2)}%" text-anchor="${an}" textLength="88" lengthAdjust="spacing">${esc(t)}</textPath></text>`).join("")}
  ${mid}${halo}${stone}
  ${sigil(140, 122, form === "crown" ? 0.6 : form === "cushion" ? 0.52 : 0.66)}<path d="M100 86q18-22 46-27" stroke="#fff" stroke-width="3" fill="none" opacity=".3" stroke-linecap="round"/></svg>`; }
// One line on how a ring is built, for the trophy viewer
const RING_FORM_TXT = { wheel: "a ship's-wheel top around a round stone", cushion: "a cushion top with a double halo around a step-cut stone", crown: "a crown rising off the top, baguettes around an oval stone",
  compass: "a Log Pose top with compass points", shield: "a shield top" };
const ringDesign = (y) => { const bn = y - D.firstYear + 1, form = (RING_STORY[y] || {}).form || RING_FORMS[(bn - 1) % RING_FORMS.length], g = RING_SIGIL[y] || {};
  const mark = g.clones ? `a clone army of ${count(g.clones)} skulls` : g.head === "ivy" ? "a skull crowned in ivy" : "the crew's skull";
  return `Built with ${RING_FORM_TXT[form]}; the stone carries the champions' own flag, ${mark} over crossed footballs.`; };
// Each drawing gets its own gradient ids, so several trophies can share a page
let trophyN = 0;
const trophy = (k, small) => { const t = TROPHY[k], a = trInfo(k); if (!t || !a.nm) return ""; const i = `t${trophyN++}`;
  return `<svg class="trophy" data-zoom="t:${k}" viewBox="0 0 240 320" role="img" aria-label="${esc(a.nm)} trophy" xmlns="http://www.w3.org/2000/svg">${trDefs(i, k === "bowl" ? "gold" : t.metal || "silver")}<ellipse cx="120" cy="130" rx="110" ry="120" fill="url(#glow${i})"/>${t.art(i)}${trPed(i, small ? "" : esc(a.nm), small ? "" : esc(a.cat))}${trPlinth()}</svg>`; };
// A shelf of the trophies someone has won, with the seasons under each ({ k, ys })
const trophyCase = (list) => `<div class="box tcase">${list.map((a) => a.ring ? `<button class="tc ringc" data-go="bowl-${a.ring}">${ringArt(a.ring, 1)}<b>Bowl ${roman(a.ring - D.firstYear + 1)}</b><small>${a.ring}</small></button>` : `<button class="tc${a.k === "bowl" ? " big" : ""}" data-go="${trInfo(a.k).go}">${trophy(a.k, 1)}<b>${esc(trInfo(a.k).nm)}</b><small>${a.ys.join(", ")}</small></button>`).join("")}</div>`;
// Every Karoo's Player of the Week winner, newest first
const rayleighTable = () => `<h3 class="wikisub">Every Rayleigh's Manager of the Week</h3><div class="box scroll"><table class="compact"><thead><tr><th>Season</th><th class="n">Week</th><th>Manager</th><th>Team</th><th class="n">Pts</th></tr></thead><tbody>${D.seasons.slice().reverse().flatMap((z) => mowWeeks(z).slice().reverse().map((x) => `<tr><td class="num"><button class="mlink" data-go="${z.year}">${z.year}</button></td><td class="num">${x.wk}</td><td><button class="mlink" data-go="mgr-${x.k}">${mbadge(x.k, 1)} ${mgrName(x.k)}</button></td><td>${badge(x.t, 1)} ${esc(nameAt(x.t, x.wk))}</td><td class="num">${f1(x.p)}</td></tr>`)).join("")}</tbody></table></div>`;
const karooTable = () => `<h3 class="wikisub">Every Karoo's Player of the Week Winner</h3><div class="box scroll"><table class="compact"><thead><tr><th>Season</th><th class="n">Week</th><th>Player</th><th>Team</th><th class="n">Pts</th></tr></thead><tbody>${D.seasons.slice().reverse().flatMap((z) => karooWeeks(z).slice().reverse().map((x) => `<tr><td class="num"><button class="mlink" data-go="${z.year}">${z.year}</button></td><td class="num">${x.mp}</td><td>${posTag(x.p.pos)}${pn(x.p.n)}</td><td>${badge(x.t, 1)} ${esc(x.t.name)}</td><td class="num">${f1(x.pts)}</td></tr>`)).join("")}</tbody></table></div>`;
function awardView() {
  const a = awInfo(state.aw); if (!a) return "";
  const seasons = D.seasons.filter((s) => s.done || s.played.length);
  const rows = seasons.map((s) => { const w = a.mgr ? seasonMgrAwards(s)[a.k] : seasonAwards(s)[a.k]; return w && { s, w }; }).filter(Boolean).reverse();
  const final = rows.filter((r) => r.s.done);
  const whoKey = (r) => (a.mgr ? r.w.ks[0] : r.w.p.k), whoName = (r) => (a.mgr ? mgrName(r.w.ks[0]) : esc(r.w.p.n));
  const tally = {}; for (const r of final) (tally[whoKey(r)] = tally[whoKey(r)] || { r, n: 0 }).n++;
  const multi = Object.values(tally).filter((x) => x.n > 1).sort((x, y) => y.n - x.n);
  const link = (r) => (a.mgr ? `${mbadge(r.w.ks[0], 1)} <button class="mlink" data-go="mgr-${r.w.ks[0]}">${mgrName(r.w.ks[0])}</button>` : `${posTag(r.w.p.pos)}${pn(r.w.p.n)}`);
  const latest = final[0];
  const the = /^The /.test(a.nm) ? "" : "The ";
  const lead = `<p>${the}<b>${a.e} ${esc(a.nm)}</b> is awarded each Buckaroo Football League season to ${AW_DEF[a.k]}. ${esc(AW_NAMED[a.k] || "")}</p>`;
  // History: the winners in order, as sentences
  const ref = refMaker();
  const who = (r) => (a.mgr ? `<button class="mlink" data-go="mgr-${r.w.ks[0]}">${mgrName(r.w.ks[0])}</button>` : a.k === "foxy" ? `${pn(r.w.p.n)}, dropped by ${ownTeamFull(r.w.t, r.s.regWeeks, ref)}` : `${pn(r.w.p.n)} of ${ownTeamFull(r.w.t, r.s.regWeeks, ref)}`);
  const why = (r) => { if (a.k === "ace" && r.w.x) { const x = r.w.x; return `${f1(x.w.pts)} on a ${f1(x.w.proj || 0)} projection in week ${x.w.wk}${x.lost ? `, ${aNum(f1(x.margin))} ${f1(x.margin)}-point loss` : ""}${x.flip ? " his projection alone would have won" : ""}`; } return r.w.stat.replace(/\bpts\b/g, "points").replace(/ · .*$/, ""); };
  const short = (r) => (a.mgr ? mgrName(r.w.ks[0]) : esc(r.w.p.n.split(" ").slice(1).join(" ") || r.w.p.n));
  const seen = {}, hist = [...final].reverse().map((r, i) => { const k = whoKey(r), n = (seen[k] = (seen[k] || 0) + 1);
    const yl = `<button class="mlink" data-go="${r.s.year}">${r.s.year}</button>`;
    if (i === 0) return `It was first awarded in ${yl}, to ${who(r)} (${why(r)}).`;
    if (n > 1) return `In ${yl}, ${short(r)} won it ${n === 2 ? "again" : `for the ${nth(n)} time`}${a.mgr ? "" : `, this time for ${ownTeamFull(r.w.t, r.s.regWeeks, ref)}`} (${why(r)}).`;
    return `In ${yl}, it went to ${who(r)} (${why(r)}).`; });
  const now = rows.find((r) => !r.s.done);
  // Luck and weekly honors are regular season only, blunders and Laboon go by finished matchups, playoffs included; the
  // rest go by players' points, up to the games just finished
  if (now) { const thru = ["bellamy", "marco"].includes(a.k) ? "counting every finished matchup" : ["blackbeard", "bonclay", "rayleigh"].includes(a.k) ? `through week ${Math.max(0, ...now.s.played.filter((m) => m.wk <= now.s.regWeeks).map((m) => m.wk))}` : throughWeek(now.s); hist.push(`In ${now.s.year}, ${thru}, the leader is ${who(now)} (${why(now)}).`); }
  const history = hist.length ? `<h3 class="wikisub">History</h3><p>${hist.join(" ")}${multi.length ? ` ${andList(multi.map((x) => `${a.mgr ? mgrName(whoKey(x.r)) : esc(x.r.w.p.n)} has won it ${x.n === 2 ? "twice" : `${x.n} times`}`))}, the most of anyone.` : ""}</p>` : "";
  const criteria = `<h3 class="wikisub">Criteria</h3><p>${esc(a.why)}.${a.mgr ? " There is always exactly one winner." : " Points count only in weeks a lineup played a game, playoffs and consolation games included."}</p>`;
  const teamTd = (r) => `<td><span style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap">${badge(r.w.t, 1)} ${esc(r.w.t.name)} `
    + `<span class="muted">· <button class="mlink" data-go="mgr-${r.w.t.mgr}">${mgrName(r.w.t.mgr)}</button></span></span></td>`;
  const runnersUp = (r) => (r.w.top5 || []).slice(1, 5).map((x, i) => `<div><span class="muted">${i + 2}.</span> `
    + `${a.mgr ? `<button class="mlink" data-go="mgr-${x.k}">${mgrName(x.k)}</button>` : pn(x.p.n)}${x.sc != null ? ` <span class="muted">(${x.sc})</span>` : ""}</div>`).join("") || "—";
  const winnerRow = (r) => `<tr><td><button class="mlink" data-go="${r.s.year}"><b>${r.s.year}</b></button>${r.s.done ? "" : ` <span class="pill live">So far</span>`}</td>`
    + `<td>${link(r)}</td>${a.mgr ? "" : teamTd(r)}<td>${r.w.stat}</td><td class="ru">${runnersUp(r)}</td></tr>`;
  const table = `<div class="wtw"><table class="wt"><thead><tr><th>Season</th><th>Winner</th>${a.mgr ? "" : "<th>Team</th>"}<th>Why</th><th>Runners-up</th></tr></thead>`
    + `<tbody>${rows.map((r) => winnerRow(r)).join("")}</tbody></table></div>`;
  const others = (a.mgr ? MGR_AWARDS : AWARDS).filter((x) => x[0] !== a.k).map((x) => `${x[1]} ${awLink(x[0])}`).join(" · ");
  const info = `<aside class="infobox box ibd-only"><div class="ibhead">${a.e} ${esc(a.nm)}</div><div class="ibimg">%TROPHY%</div><div class="ibsub">${a.mgr ? "Manager" : "Player"} award</div><table>
    <tr><th>Awarded for</th><td>${esc(a.cat)}</td></tr>
    <tr><th>First awarded</th><td>${final.length ? final[final.length - 1].s.year : "Not yet"}</td></tr>
    <tr><th>Times awarded</th><td>${final.length}</td></tr>
    ${latest ? `<tr><th>Latest winner</th><td>${whoName(latest)} <span class="muted">(${latest.s.year})</span></td></tr>` : ""}
    ${multi.length ? `<tr><th>Most wins</th><td>${whoName(multi[0].r)} <span class="muted">(${multi[0].n})</span></td></tr>` : ""}
  </table></aside>`;
  return `<div class="vhead"><div><div class="eyebrow">${a.mgr ? "Manager" : "Player"} Award</div><h2>${a.e} ${esc(a.nm)}</h2></div><button class="pill" data-go="${a.mgr ? "mgrawards" : "awards"}" style="border:0;cursor:pointer">← All ${a.mgr ? "manager" : "player"} awards</button></div>
  <div class="wiki"><article class="wikimain">${lead}${info.replace("ibd-only", "ibm-only").replace("%TROPHY%", trophy(a.k))}${history}<h3 class="wikisub">Winners</h3>${table}${a.k === "karoo" ? karooTable() : a.k === "rayleigh" ? rayleighTable() : ""}${wtAwardTallies(a, final)}${criteria}<h3 class="wikisub">See Also</h3><p>${others}</p>${leagueNav()}</article>${info.replace("%TROPHY%", trophy(a.k))}</div>`;
}

// Wiki pages for the Bounty Board (Ones to Watch in the code), its joke sponsor the Baratie, Gear 5 and Seastoned
function owView() {
  const k = state.ow, [e, nm] = OW[k], all = watchLog(), log = all.filter((r) => r.started);
  // Season picker: All-time or one season (the lists and leaderboard follow it; the record and infobox are all-time)
  const ys = [...new Set(all.map((r) => r.s.year))], Y = ys.includes(+state.owYear) ? +state.owYear : null, inY = (r) => !Y || r.s.year === Y;
  const picker = ys.length ? `<div class="weekbar" style="margin:4px 0 12px">${[null, ...ys].map((y) => `<button data-owyear="${y || "all"}" aria-current="${y === Y}">${y || "All-time"}</button>`).join("")}</div>` : "";
  const g5 = log.filter((r) => r.gear5), sst = log.filter((r) => r.seastone), mine = k === "gear5" ? g5 : k === "seastone" ? sst : [];
  const pc = (a) => (log.length ? `${Math.round((100 * a.length) / log.length)}%` : "—");
  const first = log.length ? log[log.length - 1] : null;
  const gm = (r) => `<button class="mlink" data-go="${r.s.year}-weekly">${r.s.year} wk ${r.m.wk}</button>`;
  const opp = (r) => esc(r.s.byId[r.x.id === r.m.h ? r.m.a : r.m.h].name);
  const won = (r) => r.m.win === r.x.id;
  const board = owLink("bounty", "the Bounty Board");
  const lede = {
    bounty: `<p><b>The Bounty Board</b> ${e}, presented by ${owLink("baratie", "the Baratie")}, names the player on each team whose game swings the matchup the most: one per team, two per game. It is named for One Piece's wanted posters, where the dangerous pirates are the ones with a bounty on their heads. Luffy, the league's win-chance model, picks them before kickoff and sets two lines for each: reach his top line and he goes ${owLink("gear5")}; finish under his bottom line and he gets ${owLink("seastone")}. In the code and the earliest stories they were called the Ones to Watch.</p>`,
    baratie: `<p><b>The Baratie</b> ${e} is the floating restaurant in the East Blue run by Red-Leg Zeff, where Sanji cooked before he joined the Straw Hats. On this site it "presents" ${board}, the players whose games swing a matchup the most. The sponsorship is a joke: the Baratie is fictional, and the league has no sponsors. It was picked because Luffy, the model's nickname, never turns down a meal. The Baratie's mark is a plate 🍽️; the meat bone 🍖 stays Luffy's own, marking the model's picks.</p>`,
    gear5: `<p>A <b>Gear 5</b> ${e} is a player on ${board} who scores at or above his top-20% line: the kind of game he has about one week in five. It is named for Luffy's Gear 5, the awakened form in which he fights at his most ridiculous and most powerful, and the model that fills the board is nicknamed Luffy. A Gear 5 counts once he passes the line, even mid-game. Its opposite is ${owLink("seastone", "getting Seastoned")}.</p>`,
    seastone: `<p>A player on ${board} gets <b>Seastoned</b> ${e} when his game ends under his bottom-20% line. It is named for seastone, the sea-born rock that cancels a Devil Fruit user's powers and leaves him weak and helpless: a player whose powers switched off for a week. It is the opposite of a ${owLink("gear5")}, Luffy at full power. It only counts once his game is over, so a slow first half is not one yet. For a whole season of falling short, see ${awLink("buggy")}.</p>`,
  }[k];
  const how = `<h3 class="wikisub">How the Board Is Picked</h3><p>Before each game, the player simulation runs the matchup thousands of times. For each starter it compares his team's win chance in the runs where he has a big game (his top 20%) with the runs where he has a bad one (his bottom 20%), and on each team the starter with the biggest gap makes the board. His lines come from his projection, his position and his own history. The board is frozen at kickoff, shown at the top of the game's Lineups with both lines and his team's win chance on either side of them (his name is gold in the lineup), and graded once the game is over. Benched picks are not graded.</p>`;
  const result = (r) => `${k === "bounty" && (r.gear5 || r.seastone) ? `${r.gear5 ? `${OW.gear5[0]} Gear 5` : `${OW.seastone[0]} Seastoned`} · ` : ""}`
    + `${won(r) ? `<span class="w">Won</span>` : `<span class="l">Lost</span>`} vs ${opp(r)}`;
  const pickRow = (r) => `<tr><td>${gm(r)}</td><td>${posTag(r.x.pos)}${pn(r.x.n)}</td>`
    + `<td><span style="display:inline-flex;align-items:center;gap:6px">${badge(r.s.byId[r.x.id], 1)} ${esc(D.managers[mgrAt(r.s.byId[r.x.id], r.m.wk)].first)}</span></td>`
    + `<td class="n"><b>${f1(r.pts)}</b></td><td class="n muted">${k === "seastone" || (k === "bounty" && r.seastone) ? `&lt; ${r.x.bustAt}` : `${r.x.boomAt}+`}</td><td>${result(r)}</td></tr>`;
  const tbl = (rows) => rows.length ? `<div class="box scroll"><table class="compact"><thead><tr><th>Game</th><th>Player</th><th>Team</th><th class="n">Pts</th><th class="n">Line</th>`
    + `<th>Result</th></tr></thead><tbody>${rows.map((r) => pickRow(r)).join("")}</tbody></table></div>`
    : `<p class="muted">None yet. The board has been saved at kickoff since the 2026 season; the first graded games will show up here.</p>`;
  // How much a pick's game decides the matchup: teams with a Gear 5 win, teams that get Seastoned lose
  const rate = (a) => (a.length ? `${a.filter(won).length} of ${a.length} (${Math.round((100 * a.filter(won).length) / a.length)}%)` : "none yet");
  // Picks benched before their game stay on the board but aren't graded, so say why the count is short (Tuten, 2026 week 12)
  const benched = all.length - log.length, graded = benched ? `${all.length} picks have gone on the board and ${log.length} have been graded (${benched} benched before ${benched === 1 ? "his" : "their"} game, so not graded)` : `${log.length} picks on the board have been graded`;
  const record = `<h3 class="wikisub">Record</h3><p>${log.length ? `Since ${first.s.year}, ${graded}: ${g5.length} Gear 5${g5.length === 1 ? "" : "s"} (${pc(g5)}) and ${sst.length} Seastoned (${pc(sst)}). Teams whose pick hit Gear 5 won ${rate(g5)}; teams whose pick got Seastoned won ${rate(sst)}.` : "No graded games yet."}</p>`;
  const best = k === "gear5" ? [...g5].sort((p, q) => q.pts - q.x.boomAt - (p.pts - p.x.boomAt))[0] : k === "seastone" ? [...sst].sort((p, q) => p.pts - p.x.bustAt - (q.pts - q.x.bustAt))[0] : null;
  const top = { bounty: `<tr><th>Presented by</th><td>The Baratie</td></tr><tr><th>Picked by</th><td>Luffy</td></tr><tr><th>Picks</th><td>One per team</td></tr>`,
    baratie: `<tr><th>Owner</th><td>Red-Leg Zeff</td></tr><tr><th>Famous cook</th><td>Sanji</td></tr><tr><th>Presents</th><td>The Bounty Board</td></tr>`,
    gear5: `<tr><th>Line</th><td>His top 20%</td></tr><tr><th>Counts</th><td>As soon as he passes it</td></tr>`,
    seastone: `<tr><th>Line</th><td>His bottom 20%</td></tr><tr><th>Counts</th><td>Once his game is over</td></tr>` }[k];
  const info = `<aside class="infobox box ibd-only"><div class="ibhead">${e} ${esc(nm)}</div><div class="ibsub">${{ bounty: "Luffy's picks", baratie: "Presenting sponsor (fictional)" }[k] || "Bounty Board result"}</div><table>${top}
    <tr><th>Since</th><td>${first ? first.s.year : "2026"}</td></tr>
    <tr><th>Total picks</th><td>${all.length}</td></tr>
    <tr><th>Picks graded</th><td>${log.length}${benched ? ` <span class="muted">(${benched} benched)</span>` : ""}</td></tr>
    <tr><th>${OW.gear5[0]} Gear 5s</th><td>${g5.length}</td></tr>
    <tr><th>${OW.seastone[0]} Seastoned</th><td>${sst.length}</td></tr>
    ${best ? `<tr><th>${k === "gear5" ? "Biggest" : "Worst"}</th><td>${esc(best.x.n)} <span class="muted">(${f1(best.pts)}, ${best.s.year} wk ${best.m.wk})</span></td></tr>` : ""}
  </table></aside>`;
  const wanted = () => { const by = {};
    for (const r of all.filter(inY)) { const w = (by[r.x.n] = by[r.x.n] || { x: r.x, n: 0, g5: 0, sst: 0, b: 0, mgrs: [] }); w.n++; w.b += bountyGain(r); if (r.gear5) w.g5++; if (r.seastone) w.sst++;
      const k = mgrAt(r.s.byId[r.x.id], r.m.wk); if (!w.mgrs.includes(k)) w.mgrs.push(k); } // by manager: a team is a new object each season
    const rows = Object.values(by).sort((p, q) => q.b - p.b || q.n - p.n).slice(0, 15);
    const row = (w, i) => `<tr><td class="n muted">${i + 1}</td><td><span style="white-space:nowrap">${posTag(w.x.pos)}${pn(w.x.n)}</span><br>`
      + `<small class="muted" style="display:inline-flex;gap:4px;align-items:center;margin-top:3px">for ${w.mgrs.map((k) => mbadge(k, 1)).join("")}</small></td>`
      + `<td class="n" style="white-space:nowrap"><b>${berry(Math.round(w.b / 1e6) * 1e6, 1)}</b></td><td class="n">${w.n}</td><td class="n">${w.g5 || "—"}</td><td class="n">${w.sst || "—"}</td></tr>`;
    const table = `<div class="box scroll"><table class="compact mwtab"><thead><tr><th class="n">#</th><th>Player</th><th class="n">Bounty</th><th class="n">Picks</th>`
      + `<th class="n">${OW.gear5[0]}</th><th class="n">${OW.seastone[0]}</th></tr></thead><tbody>${rows.map(row).join("")}</tbody></table></div>`;
    return `<h3 class="wikisub">Most Wanted</h3><p>Every player on the board carries a bounty in berries, and like a real wanted poster it only goes up: ${berry(BOUNTY.posted, 1)} each time he's posted, `
      + `and for every Gear 5 another ${berry(BOUNTY.gear5, 1)} plus ${berry(BOUNTY.perPt, 1)} for each point past his line, scaled by how much his game swung the matchup. `
      + `Getting Seastoned costs nothing; it just doesn't help.</p>${rows.length ? table : `<p class="muted">Nobody yet.</p>`}`; };
  // Gear 5 and Seastoned: one season in full, or all-time's ten biggest
  const pickList = () => { if (Y) return `<h3 class="wikisub">Every ${esc(nm)} in ${Y}</h3>${tbl(mine.filter(inY))}`;
    const far = (r) => (k === "gear5" ? r.pts - r.x.boomAt : r.x.bustAt - r.pts);
    return `<h3 class="wikisub">${k === "gear5" ? "Biggest" : "Worst"} ${esc(nm)}s Ever</h3>${tbl([...mine].sort((p, q) => far(q) - far(p)).slice(0, 10))}`; };
  const body = k === "bounty" ? `${record}${how}${picker}${wanted()}<h3 class="wikisub">Latest on the Board${Y ? ` in ${Y}` : ""}</h3>${tbl(log.filter(inY).slice(0, 20))}` : k === "baratie" ? record : `${record}${picker}${pickList()}${how}`;
  const also = Object.keys(OW).filter((x) => x !== k).map((x) => `${OW[x][0]} ${owLink(x)}`).concat(["buggy", "sanji"].map((x) => `${awInfo(x).e} ${awLink(x)}`)).join(" · ");
  return `<div class="vhead"><div><div class="eyebrow">${{ bounty: "Luffy's Picks", baratie: "Sponsor" }[k] || "The Bounty Board"}</div><h2>${e} ${esc(nm)}</h2></div><button class="pill" data-go="awards" style="border:0;cursor:pointer">← Awards</button></div>
  <div class="wiki"><article class="wikimain">${lede}${info.replace("ibd-only", "ibm-only")}${body}<h3 class="wikisub">See Also</h3><p>${also}</p></article>${info}</div>`;
}

// ---------- League records at a glance, like Wikipedia's "List of NFL records": one row per record, holder and date ----------
function wtLeagueRecords(Y) {
  const inY = (y) => !Y || y === Y, gs = games.filter((x) => x.span === 1 && inY(x.year)), wins = gs.filter((x) => x.won).map((x) => ({ ...x, d: x.pts - x.oppPts }));
  const who = (x) => `${badge(x.tm, 1)}${esc(x.nm)} <span class="muted">(${mgrL(x.mgr)})</span>`, at = (x) => `${go_(`${x.year}`, x.year)} wk ${x.wk}`;
  const R = (lab, v, h, d) => `<tr><th class="rh">${lab}</th><td class="n">${v}</td><td>${h}</td><td>${d}</td></tr>`;
  const g1 = (lab, xs, f, v) => { const x = [...xs].sort(f)[0]; return x ? R(lab, v(x), who(x), at(x)) : ""; };
  const ss = D.seasons.filter((s) => inY(s.year)).flatMap((s) => s.teams.map((t) => { const reg = games.filter((g) => g.year === s.year && g.tm.id === t.id && !g.po); return { s, t, w: reg.filter((g) => g.won).length, n: reg.length, pf: sum(reg, (g) => g.pts), done: s.done }; })).filter((x) => x.n);
  const S1 = (lab, x, v) => (x ? R(lab, v, `${tmCell(x.t, x.s.regWeeks)} <span class="muted">(${tmMgrs(x.t).filter((k) => k !== "nomanager").map((k) => esc(D.managers[k].first)).join(", ")})</span>`, `${go_(`${x.s.year}`, x.s.year)}${x.done ? "" : " (so far)"}`) : "");
  const st = streaks(Y), lw = st.filter((x) => x.r === "W").sort((a, b) => b.len - a.len)[0], ll = st.filter((x) => x.r === "L").sort((a, b) => b.len - a.len)[0];
  const spn = (r) => `${r.from.year} wk ${r.from.wk} – ${r.to.year} wk ${r.to.wk}${r.active ? " (active)" : ""}`;
  const po = gs.filter((x) => x.tier === "WINNERS_BRACKET");
  const team = [g1("Most points, game", gs, (a, b) => b.pts - a.pts, (x) => f2(x.pts)), g1("Fewest points, game", gs, (a, b) => a.pts - b.pts, (x) => f2(x.pts)),
    g1("Largest margin of victory", wins, (a, b) => b.d - a.d, (x) => f2(x.d)), g1("Smallest margin of victory", wins.filter((x) => x.d > 0), (a, b) => a.d - b.d, (x) => f2(x.d)),
    g1("Most points in a loss", gs.filter((x) => !x.won && !x.tie), (a, b) => b.pts - a.pts, (x) => f2(x.pts)), g1("Fewest points in a win", wins, (a, b) => a.pts - b.pts, (x) => f2(x.pts)),
    g1("Most combined points", gs.filter((x) => x.won), (a, b) => b.pts + b.oppPts - a.pts - a.oppPts, (x) => f2(x.pts + x.oppPts)), g1("Most points, playoff game", po, (a, b) => b.pts - a.pts, (x) => f2(x.pts)),
    S1("Most points, regular season", [...ss].sort((a, b) => b.pf - a.pf)[0], f2([...ss].sort((a, b) => b.pf - a.pf)[0]?.pf || 0)), S1("Most wins, regular season", [...ss].sort((a, b) => b.w - a.w || b.pf - a.pf)[0], `${[...ss].sort((a, b) => b.w - a.w || b.pf - a.pf)[0]?.w}`),
    S1("Fewest wins, regular season", [...ss].filter((x) => x.done).sort((a, b) => a.w - b.w || a.pf - b.pf)[0], `${[...ss].filter((x) => x.done).sort((a, b) => a.w - b.w || a.pf - b.pf)[0]?.w ?? ""}`),
    lw ? R("Longest winning streak", lw.len, mgrL(lw.mgr), spn(lw)) : "", ll ? R("Longest losing streak", ll.len, mgrL(ll.mgr), spn(ll)) : ""].join("");
  // Individual: single game and season highs by position, and career leaders, as a starter
  const POS = [["QB", "quarterback"], ["RB", "running back"], ["WR", "wide receiver"], ["TE", "tight end"], ["K", "kicker"], ["D/ST", "defense"]];
  const ind = POS.map(([pos, nm]) => { const ps = PL.filter((p) => p.pos === pos);
    const g = ps.flatMap((p) => p.weeks.filter((w) => w.start && w.fin && inY(w.y)).map((w) => ({ p, w }))).sort((a, b) => b.w.pts - a.w.pts)[0];
    const se = ps.flatMap((p) => [...new Set(p.weeks.map((w) => w.y))].filter(inY).map((y) => ({ p, y, v: sum(p.weeks.filter((w) => w.y === y && w.start && w.fin), (w) => w.pts) }))).sort((a, b) => b.v - a.v)[0];
    const c = Y ? null : ps.map((p) => ({ p, v: p.ptsS })).sort((a, b) => b.v - a.v)[0];
    return `<tr class="sep"><th class="rh" rowspan="${c ? 3 : 2}">${posTag(pos)} ${cap1(nm)}</th><td>Game</td><td class="n">${g ? f1(g.w.pts) : "–"}</td><td>${g ? pn(g.p.n) : ""}</td><td>${g ? `${esc(g.w.t.name)}, ${go_(`${g.w.y}`, g.w.y)} wk ${g.w.wk}` : ""}</td></tr>
      <tr><td>Season</td><td class="n">${se ? f1(se.v) : "–"}</td><td>${se ? pn(se.p.n) : ""}</td><td>${se ? go_(`${se.y}`, se.y) : ""}</td></tr>${c ? `<tr><td>Career</td><td class="n">${f1(c.v)}</td><td>${pn(c.p.n)}</td><td>${c.p.starts} starts, ${yrs(c.p.years)}</td></tr>` : ""}`; }).join("");
  return `<h3 class="wikisub">Team Records</h3>${wt(`<tr><th>Record</th><th>Mark</th><th>Holder</th><th>When</th></tr>`, team, { note: "Single-week games, postseason included; season records are the regular season." })}
    <h3 class="wikisub">Individual Records by Position</h3>${wt(`<tr><th>Position</th><th>Span</th><th>Points</th><th>Player</th><th>When</th></tr>`, ind, { note: "Points as a starter, in finished games, postseason included." })}
    <h3 class="wikisub">Leaderboards</h3>`;
}
function records() {
  // Year filter: all-time by default, or one season
  const Y = state.recYear && S[state.recYear] ? +state.recYear : null, inY = (y) => !Y || y === Y;
  const SS = D.seasons.filter((s) => inY(s.year));
  const all = games.filter((x) => x.span === 1 && inY(x.year)); // two-week playoff rounds would swamp single-week records
  const top = (arr, f, n = 25) => [...arr].sort(f).slice(0, n);
  const ctx = (x) => `${x.year} wk ${x.wk} vs ${esc(x.oppNm)}`;
  const tn = (x) => `${esc(x.nm)} <span class="muted">(${esc(D.managers[x.mgr].first)}${x.kick ? "*" : ""})</span>`;
  const tmn = (t) => `${esc(t.name)} <span class="muted">(${t.eras ? t.eras.map((e) => esc(D.managers[e.mgr].first)).join(" / ") : esc(D.managers[t.mgr].first)})</span>`;
  const wins = all.filter((x) => x.won);
  const seasonsT = SS.flatMap((s) => s.teams.map((t) => ({ s, t })));
  const gp = (t) => t.w + t.l + t.t;
  const soFar = (x) => (x.s.done ? "" : " so far");
  // Bench and single-player weeks, only weeks that counted in a finished game
  const inGame = (s, wk, id) => { const mp = s.sp2mp[wk] ?? wk; return s.played.some((m) => m.wk === mp && (m.h === +id || m.a === +id)); };
  const bench = [], perf = [];
  for (const s of SS) for (const wk in s.lineups) for (const id in s.lineups[wk]) {
    if (!inGame(s, +wk, id)) continue;
    bench.push({ s, wk: +wk, t: s.byId[id], p: sum(s.lineups[wk][id].filter((p) => p.slot === "BN"), (p) => p.pts) });
    for (const p of s.lineups[wk][id]) if (p.slot !== "BN" && p.slot !== "IR") perf.push({ s, wk: +wk, t: s.byId[id], p });
  }
  const st = streaks(Y);
  // Every finished game the underdog won, with the winner's pre-game win chance
  const upsets = [];
  for (const s of SS) for (const m of s.played) {
    if (!m.a || !m.win) continue;
    const p = teamWin(s, m, m.win);
    if (p == null || p >= 0.5) continue;
    const l = m.win === m.h ? m.a : m.h;
    upsets.push({ s, m, p, w: s.byId[m.win], l: s.byId[l], ws: m.win === m.h ? m.hp : m.ap, ls: m.win === m.h ? m.ap : m.hp });
  }
  // Comebacks: the lowest live win chance a winner had once scoring began, and the most it trailed by
  // (from the in-game history, kept since week 7 of 2026)
  const comebacks = [];
  for (const s of SS) for (const m of s.played) {
    const pts = ((s.wp || {})[`${m.wk}-${m.h}-${m.a}`] || []).filter((q) => q[2] || q[3]);
    if (!m.a || !m.win || !pts.length) continue;
    const home = m.win === m.h, p = Math.min(...pts.map((q) => (home ? q[1] : 1 - q[1])));
    if (p >= 0.5) continue;
    comebacks.push({ s, m, p, down: Math.max(0, ...pts.map((q) => (home ? q[3] - q[2] : q[2] - q[3]))), w: s.byId[m.win], l: s.byId[home ? m.a : m.h], ws: home ? m.hp : m.ap, ls: home ? m.ap : m.hp });
  }
  const when = (x) => `${x.from.year} wk ${x.from.wk} → ${x.to.year} wk ${x.to.wk}${x.active ? " · still going" : ""}`;
  const stWho = (x) => `${mgrName(x.mgr)}${x.kick ? "*" : ""} <span class="muted">(${[...x.teams].map(esc).join(" / ")})</span>`;
  const byLen = (a, b) => b.len - a.len || b.to.year - a.to.year || b.to.wk - a.to.wk;
  const group = (title, cards) => `<section><h3>${title}</h3><div class="recs">${cards.join("")}</div></section>`;
  const pills = `<div class="weekbar" style="margin:0 0 18px"><button data-recyear="all" aria-current="${!Y}">All-Time</button>${[...years].filter((y) => S[y]).map((y) => `<button data-recyear="${y}" aria-current="${Y === y}">${y}${S[y].done ? "" : " (so far)"}</button>`).join("")}</div>`;
  return `<div class="vhead"><div><div class="eyebrow">${Y ? `${Y} Season` : "All-Time"}</div><h2>Record Book</h2><p>${Y ? `Every completed game of the ${Y} season` : `Every completed game since ${D.firstYear}`}, playoffs included. Each list shows the top 25; the two-week playoff rounds from 2023 and 2024 are left out of the single-game records. An asterisk (*) marks games after a manager was kicked for inactivity.</p></div></div>${pills}
  <div class="wikimain" style="max-width:none">${wtLeagueRecords(Y)}</div>
  ${group("Streaks", [
    board("Longest Winning Streak", top(st.filter((x) => x.r === "W"), byLen), (x) => `${x.len} W`, stWho, when, Y ? "Within this season. Only streaks of 3+ are listed." : "Streaks carry over between seasons. Only streaks of 3+ are listed."),
    board("Longest Losing Streak", top(st.filter((x) => x.r === "L"), byLen), (x) => `${x.len} L`, stWho, when, Y ? "Within this season. Only streaks of 3+ are listed." : "Streaks carry over between seasons. Only streaks of 3+ are listed."),
  ])}
  ${group("Single Games", [
    board("Biggest Upset", top(upsets, (a, b) => a.p - b.p), (x) => winPct(x.p), (x) => `${esc(nameAt(x.w, x.m.wk))} <span class="muted">(${esc(D.managers[mgrAt(x.w, x.m.wk)].first)}${kickedAt(x.w, x.m.wk) ? "*" : ""})</span> over ${esc(nameAt(x.l, x.m.wk))}`, (x) => `${f2(x.ws)}–${f2(x.ls)} · ${x.s.year} ${x.m.wk > x.s.regWeeks ? "playoffs" : "wk " + x.m.wk}`, "Ranked by the winner's chance to win going into the game."),
    board("Biggest Comeback", top(comebacks, (a, b) => a.p - b.p), (x) => winPct(x.p), (x) => `${esc(nameAt(x.w, x.m.wk))} <span class="muted">(${esc(D.managers[mgrAt(x.w, x.m.wk)].first)}${kickedAt(x.w, x.m.wk) ? "*" : ""})</span> over ${esc(nameAt(x.l, x.m.wk))}`, (x) => `${x.down >= 0.05 ? `Down ${f1(x.down)} at one point · ` : ""}won ${f2(x.ws)}–${f2(x.ls)} · ${x.s.year} ${x.m.wk > x.s.regWeeks ? "playoffs" : "wk " + x.m.wk}`, "Ranked by the winner's lowest live win chance once scoring began. Tracked since week 7 of 2026."),
    board("Most Points in a Week", top(all, (a, b) => b.pts - a.pts), (x) => f2(x.pts), tn, ctx),
    board("Fewest Points in a Week", top(all, (a, b) => a.pts - b.pts), (x) => f2(x.pts), tn, ctx),
    board("Biggest Blowout", top(wins, (a, b) => (b.pts - b.oppPts) - (a.pts - a.oppPts)), (x) => "+" + f2(x.pts - x.oppPts), tn, (x) => `${f2(x.pts)}–${f2(x.oppPts)} · ${ctx(x)}`),
    board("Closest Game", top(wins, (a, b) => (a.pts - a.oppPts) - (b.pts - b.oppPts)), (x) => f2(x.pts - x.oppPts), tn, (x) => `${f2(x.pts)}–${f2(x.oppPts)} · ${ctx(x)}`),
    board("Highest-Scoring Game", top(wins, (a, b) => (b.pts + b.oppPts) - (a.pts + a.oppPts)), (x) => f2(x.pts + x.oppPts), (x) => `${esc(x.tm.name)} vs ${esc(x.opp.name)}`, (x) => `${f2(x.pts)}–${f2(x.oppPts)} · ${x.year} wk ${x.wk}`),
    board("Most Points in a Loss", top(all.filter((x) => !x.won && !x.tie), (a, b) => b.pts - a.pts), (x) => f2(x.pts), tn, (x) => `Lost to ${f2(x.oppPts)} · ${ctx(x)}`),
    board("Fewest Points in a Win", top(wins, (a, b) => a.pts - b.pts), (x) => f2(x.pts), tn, (x) => `Opponent scored ${f2(x.oppPts)} · ${ctx(x)}`),
  ])}
  ${group("Players", [
    board("Most Points by a Player in a Week", top(perf, (a, b) => b.p.pts - a.p.pts), (x) => f1(x.p.pts), (x) => `${posTag(x.p.pos)}${pn(x.p.n)}`, (x) => `Started by ${esc(x.t.name)} · ${x.s.year} wk ${x.wk}`),
    board("Best Pickups", PICKUPS.filter((x) => inY(x.y)).sort((a, b) => b.pts - a.pts).slice(0, 25), (x) => f1(x.pts), pickupWho, pickupSub, `Undrafted players, counting only their starts for the team that picked them up (${PICKUP_MIN_STARTS}+ starts).`),
    board("Best Pickups, Points per Start", PICKUPS.filter((x) => inY(x.y)).sort((a, b) => b.ppg - a.ppg).slice(0, 25), (x) => f1(x.ppg), pickupWho, pickupSub, `Same rules: undrafted, ${PICKUP_MIN_STARTS}+ starts after the pickup.`),
    board("Most Points Left on the Bench", top(bench, (a, b) => b.p - a.p), (x) => f1(x.p), (x) => tmn(x.t), (x) => `${x.s.year} wk ${x.wk}`),
  ])}
  ${group("Seasons", [
    board("Best Regular-Season Record", top(seasonsT.filter((x) => gp(x.t)), (a, b) => (b.t.w + b.t.t / 2) / gp(b.t) - (a.t.w + a.t.t / 2) / gp(a.t) || b.t.pf - a.t.pf), (x) => `${x.t.w}-${x.t.l}${x.t.t ? "-" + x.t.t : ""}`, (x) => tmn(x.t), (x) => `${x.s.year}${soFar(x)}`),
    board("Most Points per Game, Season", top(seasonsT.filter((x) => gp(x.t)), (a, b) => b.t.pf / gp(b.t) - a.t.pf / gp(a.t)), (x) => f1(x.t.pf / gp(x.t)), (x) => tmn(x.t), (x) => `${x.s.year} · ${x.t.w}-${x.t.l}${soFar(x)}`),
    board("Most Adds, Season", top(seasonsT, (a, b) => b.t.adds - a.t.adds), (x) => x.t.adds, (x) => tmn(x.t), (x) => `${x.s.year}${soFar(x)}`),
  ])}
  ${leagueNav()}`;
}

