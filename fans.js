// Fan accounts the writers make up, kept to one account per fan. The writers kept inventing new fans and reusing names
// under new handles (Sonny saw the same "Pillbert Pessimist" under five handles), so build.js merges them (the same name,
// or the same handle, is one account: its first name and its most-used handle) and news.js and live.js get the regulars to write as.
const fs = require("fs");
const path = require("path");
const { voiceOf } = require("./fanvoices");

const hkey = (h) => String(h || "").replace(/^@/, "").toLowerCase();
const nkey = (n) => String(n || "").trim().toLowerCase();

// articles: story objects with social posts. Rewrites each fan post's author and handle to its account's and returns
// the accounts, each with its post count and latest post. An account keeps the name it first had and the handle it's
// used most (the first seen on a tie): a writer once gave Dawg Pound Dan's very first post a Habib fan's handle,
// @HabibStillBelieves, and with the first handle winning, every post of his after read like a Dawgs fan on a Habib account
function mergeFans(articles) {
  const byName = {}, byHandle = {}, accts = [], posts = [];
  const order = [...articles].sort((a, b) => String(a.created || "").localeCompare(String(b.created || "")));
  for (const a of order) for (const p of a.social || []) {
    if (p.kind !== "fan" || !p.author || !p.handle) continue;
    const n = nkey(p.author), h = hkey(p.handle);
    let acct = byName[n] || byHandle[h];
    if (!acct) { acct = { author: p.author.trim(), handle: `@${p.handle.replace(/^@/, "")}`, n: 0, last: "", uses: new Map() }; accts.push(acct); }
    byName[n] = byName[n] || acct; byHandle[h] = byHandle[h] || acct;
    const hs = `@${p.handle.replace(/^@/, "")}`; acct.uses.set(hs, (acct.uses.get(hs) || 0) + 1);
    acct.n++; acct.last = p.text; posts.push([p, acct]);
  }
  for (const acct of accts) { let best = acct.handle, top = 0; for (const [h, c] of acct.uses) if (c > top) { best = h; top = c; } acct.handle = best; delete acct.uses; }
  for (const [p, acct] of posts) { p.author = acct.author; p.handle = acct.handle; }
  // Replies and quote tweets keep a snapshot of the post they answer: point a fan's at his one account too
  for (const a of order) for (const p of a.social || []) for (const x of [p.re, p.qt]) {
    if (!x || x.kind !== "fan" || !x.author || !x.handle) continue;
    const acct = byName[nkey(x.author)] || byHandle[hkey(x.handle)]; if (acct) { x.author = acct.author; x.handle = acct.handle; }
  }
  return accts;
}

// The regulars: the fans who've posted most, each with who he is (fanvoices.js), his last three posts so he builds on what
// he's said, and when he last crashed out (crashout on a post), which a fan doesn't do twice in a few days
function fanRegulars(dir, n = 30) {
  if (!fs.existsSync(dir)) return [];
  const articles = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { return null; } }).filter(Boolean);
  const top = mergeFans(articles).filter((a) => a.n >= 2).sort((a, b) => b.n - a.n).slice(0, n), by = new Map(top.map((a) => [a.handle, []]));
  for (const a of articles) for (const p of a.social || []) if (p.kind === "fan" && by.has(p.handle)) by.get(p.handle).push({ text: p.text, crashout: p.crashout, at: p.at ? Date.parse(p.at) : Date.parse(a.created || 0) + (p.when || 0) * 60e3 });
  for (const a of top) { const ps = by.get(a.handle).sort((x, y) => x.at - y.at), cr = ps.filter((p) => p.crashout).pop();
    a.voice = voiceOf(a.handle); a.lately = ps.filter((p) => !p.crashout).slice(-3).map((p) => p.text); a.crashed = cr ? cr.at : 0; }
  return top;
}

// Hashtags on the timeline in the last few days, most used first, so writers pile onto a real trend instead of starting
// a new one every time (ads don't count)
function trendingTags(dir, days = 4, n = 6) {
  const T = {}, now = Date.now();
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) { let a; try { a = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { continue; }
    for (const p of a.social || []) { const at = p.at ? Date.parse(p.at) : Date.parse(a.created || 0) + (p.when || 0) * 60e3; if (!(now - at < days * 864e5)) continue;
      for (const [, h] of (p.text || "").matchAll(/(?:^|\s)#([A-Za-z]\w+)/g)) { const k = h.toLowerCase(); if (k === "ad") continue; const t = T[k] = T[k] || { tag: h, n: 0, at: 0, text: "" }; t.n++; if (at >= t.at) { t.at = at; t.text = p.text; } } } }
  return Object.values(T).sort((a, b) => b.n - a.n || b.at - a.at).slice(0, n);
}
module.exports = { trendingTags, mergeFans, fanRegulars };
