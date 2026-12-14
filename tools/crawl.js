// Renders every page of the built site (public/) and saves each one's HTML, for the snapshot check.
// Starts from the top tabs and every season tab, follows every in-site link it finds, and on each page also
// clicks through the in-page pickers (weeks, game sheets and their tabs, season and position pickers, chips).
// Usage: node tools/crawl.js <public dir> <out dir>
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const [pub, out] = process.argv.slice(2).map((p) => path.resolve(p));
const NOW = Date.parse(process.env.SNAP_NOW || "2026-12-14T15:10:00Z");
// In-page controls worth a capture each (data-week is handled with the game sheets under it)
const PICKERS = ["data-owyear", "data-ly", "data-lpos", "data-lall", "data-nk", "data-oddsyear", "data-oddskey", "data-oddsspan", "data-rankwk", "data-recyear",
  "data-bumyear", "data-roster", "data-feedsort", "data-mapyear", "data-hist", "data-picking", "data-follow"];
(async () => {
  fs.mkdirSync(path.join(out, "pages"), { recursive: true });
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => { let s = 1; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); localStorage.clear(); });
  // Only the site's own files: no map tiles, fonts or photos, so nothing loads differently between runs
  // Images always answer with a blank PNG, so an onerror fallback (a missing photo or logo) never races the capture
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
  await page.route("**/*", (r) => { const u = r.request().url(), img = r.request().resourceType() === "image" || /espncdn|\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(u);
    if (u.startsWith("file:") && (!img || fs.existsSync(decodeURIComponent(new URL(u).pathname)))) return r.continue();
    return img ? r.fulfill({ status: 200, contentType: "image/png", body: PNG }) : r.abort(); });
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${cur}: ${e.message}`));
  let cur = "";
  await page.goto("file://" + path.join(pub, "index.html"));
  fs.writeFileSync(path.join(out, "styles.css"), await page.evaluate(() => [...document.querySelectorAll("style")].map((s) => s.textContent).join("\n")));
  const settle = () => page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
  // The page as shown, without the scripts, the stylesheet (saved once, to styles.css) and the blank lines between them
  const grab = () => page.evaluate(() => { const b = document.body.cloneNode(true); b.querySelectorAll("script, style").forEach((s) => {
      if (s.previousSibling && s.previousSibling.nodeType === 3 && !s.previousSibling.data.trim()) s.previousSibling.remove(); s.remove(); });
    return document.title + "\n" + document.documentElement.getAttribute("data-theme") + " " + document.documentElement.getAttribute("data-skin") + "\n" + b.innerHTML; });
  const links = () => page.evaluate(() => [...new Set([...document.querySelectorAll("[data-go]")].map((e) => e.dataset.go)
    .concat([...document.querySelectorAll("a[href^='#']")].map((a) => a.getAttribute("href").slice(1))))]);
  const index = [];
  const save = async (name) => {
    const html = await grab(), f = crypto.createHash("sha1").update(name).digest("hex").slice(0, 16) + ".html";
    fs.writeFileSync(path.join(out, "pages", f), html); index.push(`${f} ${name}`);
  };
  const seen = new Set(), queue = [];
  const push = (h) => { if (h != null && !seen.has(h)) { seen.add(h); queue.push(h); } };
  const html0 = fs.readFileSync(path.join(pub, "data.js"), "utf8"), years = [...html0.matchAll(/"year":(\d{4}),"done"/g)].map((m) => m[1]);
  ["home", "news", "rankings", "social", "accounts", "odds", "managers", "ratings", "h2h", "map", "players", "leaders", "overrated", "transactions", "awards", "mgrawards",
    "trophies", "laughtale", "records"].forEach(push);
  // Every player, account, story, award and rivalry the site knows, in case one isn't linked from anywhere
  const { run } = require("../sitecode");
  JSON.parse(run(`JSON.stringify([...Object.keys(P).map((k) => "p-" + k), ...Object.keys(accounts()).map((k) => "u-" + k), ...NEWS.map((a) => "news-" + a.id),
    ...[...AWARDS, ...MGR_AWARDS].map((a) => "aw-" + a[0]), ...Object.keys(D.managers).flatMap((a, i, l) => l.slice(i + 1).map((b) => "rv-" + a + "-" + b)),
    ...ltClasses().map((c) => "lt-" + c), ...Object.keys(OW).map((k) => "ow-" + k), ...Object.keys(D.managers).map((k) => "mgr-" + k)])`)).forEach(push);
  for (const y of new Set(years)) for (const t of ["overview", "standings", "playoffs", "odds", "weekly", "draft", "trades", "moves", "rosters"]) push(`${y}-${t}`);
  // Click every [attr] on the page one at a time, by index, capturing each result
  const clickAll = async (sel, label, inner) => {
    const n = await page.evaluate((q) => document.querySelectorAll(q).length, sel);
    for (let i = 0; i < n; i++) {
      const key = await page.evaluate(([q, i]) => { const e = document.querySelectorAll(q)[i]; if (!e) return null; e.click(); return e.outerHTML.match(/^<[^>]*>/)[0]; }, [sel, i]);
      if (!key) continue;
      await settle(); await save(`${label} | ${key}`); (await links()).forEach(push);
      if (inner) await inner(`${label} | ${key}`);
    }
  };
  while (queue.length) {
    cur = queue.shift();
    await page.evaluate((h) => { location.hash = h; }, cur); await settle();
    await save(cur); (await links()).forEach(push);
    for (const a of PICKERS) await clickAll(`#app [${a}]:not([data-go])`, `${cur} ${a}`);
    // A season's weeks, each week's game sheets and each sheet's tabs
    if (/^\d{4}-weekly$/.test(cur)) await clickAll("#app [data-week]", cur, (l) => clickAll("#app [data-open]", l, (l2) => clickAll("#app .game.open [data-gtab]", l2)));
    if (index.length % 200 < 1) console.log(`${index.length} captures, ${queue.length} queued`);
  }
  // The other two themes, on the top tabs
  for (const theme of ["light", "grandline"]) {
    await page.evaluate((t) => localStorage.setItem("bfl-theme", t), theme); await page.reload(); await settle();
    for (const h of ["home", "news", "social", "managers", "2025-weekly", "2025-overview", "map"]) { cur = h; await page.evaluate((x) => { location.hash = x; }, h); await settle(); await save(`${theme} ${h}`); }
  }
  fs.writeFileSync(path.join(out, "index.txt"), index.join("\n") + "\n");
  fs.writeFileSync(path.join(out, "errors.txt"), errors.join("\n") + "\n");
  console.log(`${index.length} captures, ${errors.length} page errors`);
  await browser.close();
})();
