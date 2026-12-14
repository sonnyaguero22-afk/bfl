// ---------- Map: where everyone was each season ----------
const LOC = D.locations;
const LOC_YEARS = LOC ? Object.keys(LOC.seasons).map(Number).sort((a, b) => a - b) : [];
const placesOf = (y, k) => { const v = LOC && LOC.seasons[y] && LOC.seasons[y][k]; return v == null ? [] : [].concat(v); };
const placeLabel = (pk) => { const p = LOC.places[pk]; return `${esc(p.name)}${p.detail ? ` <span class="muted">· ${esc(p.detail)}</span>` : ""}`; };
const miles = (a, b) => { const r = (x) => (x * Math.PI) / 180; const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2; return 2 * 3958.8 * Math.asin(Math.sqrt(h)); };
// Draw far-east places west of the US so routes cross the Pacific, not Europe
const mapped = (pk) => LOC.places[pk].lat != null; // e.g. "Boot camp" is listed but never pinned
const ll = (pk) => { const p = LOC.places[pk]; return [p.lat, p.lon > 60 ? p.lon - 360 : p.lon]; };
const mgrColor = (k) => `hsl(${hue[k]} 62% 60%)`;
const fmtMi = (n) => Math.round(n).toLocaleString() + " mi";
// Each manager's path: one stop per place, in order
function journey(k) {
  const stops = [];
  for (const y of LOC_YEARS) for (const pk of placesOf(y, k)) { const last = stops[stops.length - 1]; if (last && last.pk === pk) last.years.push(y); else stops.push({ pk, years: [y] }); }
  for (const s of stops) s.years = [...new Set(s.years)];
  return stops;
}
let mapObj = null;

// Years at a place as ranges: 2023–2025, and "2026–now" only for where someone is now (his latest stop), so a place
// he left during the season in progress (Mekhi's South Korea in 2026) reads 2026, not 2026–now
function yearSpan(ys, latest) {
  const live = latest && S[lastYear] && !S[lastYear].done ? lastYear : null, out = [];
  for (const y of [...new Set(ys)].sort((a, b) => a - b)) { const r = out[out.length - 1]; if (r && y === r[1] + 1) r[1] = y; else out.push([y, y]); }
  return out.map(([a, b]) => (b === live ? `${a}–now` : a === b ? `${a}` : `${a}–${b}`)).join(", ");
}
function mapView() {
  if (!LOC) return `<p class="muted">No locations yet.</p>`;
  const sel = state.mapYear === "all" ? "all" : LOC_YEARS.includes(+state.mapYear) ? +state.mapYear : LOC_YEARS[LOC_YEARS.length - 1];
  state.mapYear = sel;
  const pills = `<div class="weekbar" style="margin:0">${[...LOC_YEARS].reverse().map((y) => `<button data-mapyear="${y}" aria-current="${sel === y}">${y}</button>`).join("")}<button data-mapyear="all" aria-current="${sel === "all"}">All Years</button></div>`;
  let side, strip;
  if (sel !== "all") {
    const who = Object.keys(LOC.seasons[sel]).filter((k) => D.managers[k]);
    const at = {};
    for (const k of who) { const ps = placesOf(sel, k); (at[ps[ps.length - 1]] = at[ps[ps.length - 1]] || []).push({ k, from: ps.length > 1 ? ps.slice(0, -1) : null }); }
    const groups = Object.entries(at).sort((a, b) => b[1].length - a[1].length);
    let far = null;
    for (let i = 0; i < who.length; i++) for (let j = i + 1; j < who.length; j++) {
      const a = placesOf(sel, who[i]).slice(-1)[0], b = placesOf(sel, who[j]).slice(-1)[0];
      if (!mapped(a) || !mapped(b)) continue;
      const d = miles(LOC.places[a], LOC.places[b]);
      if (!far || d > far.d) far = { d, a: who[i], b: who[j] };
    }
    strip = `<div class="strip">
      <div class="box stat"><div class="k">Biggest Hub</div><div class="v">${esc(LOC.places[groups[0][0]].name)}</div><div class="s">${groups[0][1].length} of ${who.length} managers</div></div>
      <div class="box stat"><div class="k">Farthest Apart</div><div class="v num">${far ? fmtMi(far.d) : "—"}</div><div class="s">${far ? `${esc(D.managers[far.a].first)} and ${esc(D.managers[far.b].first)}` : ""}</div></div>
      <div class="box stat"><div class="k">Spread Across</div><div class="v num">${groups.length} places</div><div class="s">${who.length} managers in ${sel}</div></div></div>`;
    side = groups.map(([pk, list]) => `<div class="box rec"><div class="k">${placeLabel(pk)}</div>
      <div class="maprows">${list.map((x) => `<button class="mlink team" data-go="mgr-${x.k}" style="min-width:0">${mbadge(x.k, 1)}<span><b>${mgrName(x.k)}</b>${x.from ? `<small>Earlier this season: ${x.from.map((f) => esc(LOC.places[f].name)).join(", ")}</small>` : ""}</span></button>`).join("")}</div></div>`).join("");
  } else {
    const rows = PEOPLE.map((k) => { const j = journey(k), jm = j.filter((s) => mapped(s.pk)); let d = 0; for (let i = 1; i < jm.length; i++) d += miles(LOC.places[jm[i - 1].pk], LOC.places[jm[i].pk]); return { k, j, d }; }).filter((x) => x.j.length);
    const most = [...rows].sort((a, b) => b.d - a.d)[0], stay = rows.filter((x) => x.j.length === 1);
    strip = `<div class="strip">
      <div class="box stat"><div class="k">Most Miles Moved</div><div class="v num">${fmtMi(most.d)}</div><div class="s">${esc(D.managers[most.k].first)} · ${most.j.length - 1} moves</div></div>
      <div class="box stat"><div class="k">Never Moved</div><div class="v">${stay.length}</div><div class="s">${stay.map((x) => esc(D.managers[x.k].first)).join(", ") || "Nobody"}</div></div></div>`;
    side = [...rows].sort((a, b) => b.d - a.d).map((r) => `<div class="box rec"><div class="k" style="display:flex;justify-content:space-between;gap:8px"><button class="mlink team" data-go="mgr-${r.k}" style="min-width:0">${mbadge(r.k, 1)}<b>${mgrName(r.k)}</b></button><span class="num muted">${r.d ? fmtMi(r.d) : "stayed put"}</span></div>
      <ol class="path">${r.j.map((s, i) => `<li><span>${placeLabel(s.pk)}</span><span class="num muted">${yearSpan(s.years, i === r.j.length - 1)}</span></li>`).join("")}</ol></div>`).join("");
  }
  return `<div class="vhead"><div><div class="eyebrow">Around the League</div><h2>Map</h2><p>Where every manager was each season.${sel === "all" ? " Lines trace each person's moves." : ""}</p></div>${pills}</div>
  ${strip}<div class="mapwrap"><div id="map" class="box" role="img" aria-label="Map of manager locations"></div><div class="maplist">${side}</div></div>`;
}

function initMap() {
  const el = document.getElementById("map");
  if (!el) return;
  if (!window.L) { el.innerHTML = `<p class="muted" style="padding:16px">The map couldn't load right now. The list shows where everyone is.</p>`; return; }
  const light = document.documentElement.dataset.theme === "light";
  mapObj = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.5 });
  // Esri's gray canvas basemap (free, no key) plus its place-name labels on top. Grand Line makes it an antique sea
  // chart: Esri's ocean map (sea floor and coastlines) aged to sepia by CSS, a compass rose and a title cartouche,
  // moves drawn as dotted treasure-map trails and a red X under where everyone is now
  const esri = (name) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${name}/MapServer/tile/{z}/{y}/{x}`;
  const shade = light ? "Light" : "Dark", gl = GL();
  el.classList.toggle("glmap", gl);
  if (gl) L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}", { attribution: "Tiles &copy; Esri, GEBCO, NOAA, Garmin, HERE", maxZoom: 10 }).addTo(mapObj);
  else L.tileLayer(esri(`World_${shade}_Gray_Base`), { attribution: "Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors", maxZoom: 12 }).addTo(mapObj);
  L.tileLayer(esri(`World_${shade}_Gray_Reference`), { maxZoom: 12 }).addTo(mapObj);
  if (gl) el.insertAdjacentHTML("beforeend", `<div class="glchart" aria-hidden="true"><svg class="glrose" viewBox="-50 -62 100 112">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M0 ${a % 90 ? -26 : -44}L${a % 90 ? 4 : 7} 0L0 6L${a % 90 ? -4 : -7} 0z" transform="rotate(${a})" fill="${a % 90 ? "#7a6040" : a === 0 ? "#a3261c" : "#2a1c0c"}"/>`).join("")}<circle r="5" fill="#f3e7c9" stroke="#2a1c0c" stroke-width="1.5"/><text y="-49" text-anchor="middle" font-size="14" font-family="IM Fell English, serif" fill="#2a1c0c">N</text></svg>
    <div class="glcart"><b>The Buckaroo Sea</b><small>${state.mapYear === "all" ? "Every voyage since " + D.firstYear : "Chart of " + state.mapYear}</small></div></div>`);
  const trail = (k, wt) => (gl ? { color: `hsl(${hue[k]} 60% 32%)`, weight: wt, dashArray: "1 7", lineCap: "round", opacity: 0.95 } : null);
  const pts = [];
  const pin = (html) => L.divIcon({ className: "pin", html: `<div class="pinstack">${html}</div>`, iconSize: null });
  if (state.mapYear !== "all") {
    const y = state.mapYear, at = {};
    for (const k of Object.keys(LOC.seasons[y]).filter((k) => D.managers[k])) {
      const ps = placesOf(y, k);
      ps.forEach((pk, i) => { if (mapped(pk)) (at[pk] = at[pk] || []).push({ k, past: i < ps.length - 1 }); });
      const pm = ps.filter(mapped);
      for (let i = 1; i < pm.length; i++) L.polyline([ll(pm[i - 1]), ll(pm[i])], trail(k, 3) || { color: mgrColor(k), weight: 2, dashArray: "6 6", opacity: 0.8 }).addTo(mapObj);
    }
    for (const pk in at) {
      const html = at[pk].map((x) => `<span class="${x.past ? "was" : ""}">${mbadge(x.k, 0, initials(x.k))}</span>`).join("");
      L.marker(ll(pk), { icon: pin(html), title: LOC.places[pk].name }).addTo(mapObj)
        .bindPopup(`<b>${placeLabel(pk)}</b><br>${at[pk].map((x) => `${mgrName(x.k)}${x.past ? " (earlier this season)" : ""}`).join("<br>")}`);
      pts.push(ll(pk));
    }
  } else {
    const last = {};
    for (const k of mgrKeys) {
      const j = journey(k).filter((x) => mapped(x.pk));
      if (!j.length) continue;
      if (j.length > 1) L.polyline(j.map((s) => ll(s.pk)), trail(k, 3.5) || { color: mgrColor(k), weight: 3, opacity: 0.85 }).addTo(mapObj);
      for (const s of j.slice(0, -1)) L.circleMarker(ll(s.pk), gl ? { radius: 3.5, color: "#2a1c0c", fillColor: "#f3e7c9", fillOpacity: 1, weight: 1.5 } : { radius: 4, color: mgrColor(k), fillColor: mgrColor(k), fillOpacity: 1, weight: 0 }).addTo(mapObj).bindPopup(`${mgrName(k)}: ${placeLabel(s.pk)} (${yearSpan(s.years)})`);
      const end = j[j.length - 1].pk;
      (last[end] = last[end] || []).push(k);
      j.forEach((s) => pts.push(ll(s.pk)));
    }
    for (const pk in last) L.marker(ll(pk), { icon: pin(last[pk].map((k) => mbadge(k, 0, initials(k))).join("")), title: LOC.places[pk].name }).addTo(mapObj)
      .bindPopup(`<b>${placeLabel(pk)}</b><br>Now: ${last[pk].map(mgrName).join(", ")}`);
  }
  if (pts.length) mapObj.fitBounds(pts, { padding: [36, 36], maxZoom: 7 });
  // The scroll wheel zooms once the map is clicked, and scrolls the page again when the mouse leaves, so scrolling
  // past the map doesn't zoom it by accident; a wheel turn before that says how
  const wheelOn = () => { mapObj.scrollWheelZoom.enable(); el.classList.add("wheelon"); }, wheelOff = () => { mapObj.scrollWheelZoom.disable(); el.classList.remove("wheelon"); };
  mapObj.on("click", wheelOn); el.addEventListener("mouseleave", wheelOff);
  let hintT = 0;
  el.addEventListener("wheel", () => { if (mapObj.scrollWheelZoom.enabled()) return; el.classList.add("wheelhint"); clearTimeout(hintT); hintT = setTimeout(() => el.classList.remove("wheelhint"), 1400); }, { passive: true });
}

// ---------- All-time transactions ----------
const TX = D.seasons.flatMap((s) => [
  ...s.moves.map((m) => ({ s, y: s.year, wk: m.wk, o: m.date, type: m.add.length ? "add" : "drop", t: s.byId[m.tm], m })),
  ...s.trades.map((tr) => ({ s, y: s.year, wk: tr.wk - 0.5, o: 0, type: "trade", tr })),
]).sort((a, b) => b.y - a.y || b.wk - a.wk || b.o - a.o);
function txView() {
  return `<div class="vhead"><div><div class="eyebrow">All-Time</div><h2>Transactions</h2><p>Every trade, pickup and drop since ${D.firstYear}, newest first.</p></div></div>
  <div class="filters">
    <select id="txy" aria-label="Season"><option value="">All Seasons</option>${years.filter((y) => S[y]).reverse().map((y) => `<option${+state.txy === y ? " selected" : ""}>${y}</option>`).join("")}</select>
    <select id="txm" aria-label="Manager"><option value="">All Managers</option>${mgrKeys.map((k) => `<option value="${k}"${state.txm === k ? " selected" : ""}>${mgrName(k)}</option>`).join("")}</select>
    <select id="txt" aria-label="Type"><option value="">All Moves</option><option value="trade"${state.txt === "trade" ? " selected" : ""}>Trades Only</option><option value="move"${state.txt === "move" ? " selected" : ""}>Pickups &amp; Drops Only</option></select>
    <input id="txq" type="search" placeholder="Search a player" value="${esc(state.txq || "")}" aria-label="Search players">
  </div><div id="txlist">${txRows()}</div>`;
}
function txRows() {
  const q = (state.txq || "").toLowerCase().trim();
  const list = TX.filter((x) => {
    if (state.txy && x.y !== +state.txy) return false;
    if (state.txt === "trade" && x.type !== "trade") return false;
    if (state.txt === "move" && x.type === "trade") return false;
    if (state.txm && (x.type === "trade" ? !x.tr.teams.some((id) => x.s.byId[id].mgr === state.txm) : x.t.mgr !== state.txm)) return false;
    if (q) { const names = x.type === "trade" ? Object.values(x.tr.got).flat() : [...x.m.add, ...x.m.drop]; if (!names.some((n) => n.toLowerCase().includes(q))) return false; }
    return true;
  });
  const shown = list.slice(0, 300);
  const rows = shown.map((x) => {
    if (x.type === "trade") { const [a, b] = x.tr.teams.map((id) => x.s.byId[id]);
      return `<tr><td class="num">${x.y}</td><td class="num muted">Before wk ${x.tr.wk}</td><td><span class="pill gold">Trade</span></td><td>${teamCell(a)}<ul class="txl">${(x.tr.got[a.id] || []).map(plItem).join("") || "<li class=muted>—</li>"}</ul></td><td>${teamCell(b)}<ul class="txl">${(x.tr.got[b.id] || []).map(plItem).join("") || "<li class=muted>—</li>"}</ul></td></tr>`; }
    return `<tr><td class="num">${x.y}</td><td class="num muted">Wk ${x.m.wk}</td><td><span class="pill">${x.m.kind}${x.m.bid ? " $" + x.m.bid : ""}</span></td><td>${teamCell(x.t)}</td><td>${addList(x.m.add)}${x.m.add.length && x.m.drop.length ? "" : ""}${x.m.drop.length ? dropList(x.m.drop) : ""}</td></tr>`;
  }).join("");
  const nT = list.filter((x) => x.type === "trade").length;
  return `<p class="note" style="margin:0 0 10px">${list.length} transactions · ${nT} trade${nT === 1 ? "" : "s"}${list.length > shown.length ? ` · showing the newest ${shown.length}` : ""}</p>
  <div class="box scroll"><table><thead><tr><th>Year</th><th>When</th><th>Type</th><th>Team</th><th>Players</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="muted">Nothing matches those filters.</td></tr>`}</tbody></table></div>
  <p class="note">For trades, each side lists what that team received.</p>`;
}

