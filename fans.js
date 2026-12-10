// Fan accounts the writers make up, kept to one account per fan. The writers kept inventing new fans and reusing names
// under new handles (Sonny saw the same "Pillbert Pessimist" under five handles), so build.js merges them (the same name,
// or the same handle, is the account first seen with it) and news.js and live.js get the regulars to write as.
const fs = require("fs");
const path = require("path");

const hkey = (h) => String(h || "").replace(/^@/, "").toLowerCase();
const nkey = (n) => String(n || "").trim().toLowerCase();

// articles: story objects with social posts. Rewrites each fan post's author and handle to its account's first ones
// and returns the accounts, each with its post count and latest post
function mergeFans(articles) {
  const byName = {}, byHandle = {}, accts = [];
  const order = [...articles].sort((a, b) => String(a.created || "").localeCompare(String(b.created || "")));
  for (const a of order) for (const p of a.social || []) {
    if (p.kind !== "fan" || !p.author || !p.handle) continue;
    const n = nkey(p.author), h = hkey(p.handle);
    let acct = byName[n] || byHandle[h];
    if (!acct) { acct = { author: p.author.trim(), handle: `@${p.handle.replace(/^@/, "")}`, n: 0, last: "" }; accts.push(acct); }
    byName[n] = byName[n] || acct; byHandle[h] = byHandle[h] || acct;
    acct.n++; acct.last = p.text;
    p.author = acct.author; p.handle = acct.handle;
  }
  // Replies and quote tweets keep a snapshot of the post they answer: point a fan's at his one account too
  for (const a of order) for (const p of a.social || []) for (const x of [p.re, p.qt]) {
    if (!x || x.kind !== "fan" || !x.author || !x.handle) continue;
    const acct = byName[nkey(x.author)] || byHandle[hkey(x.handle)]; if (acct) { x.author = acct.author; x.handle = acct.handle; }
  }
  return accts;
}

// The regulars: the fans who've posted most, with a line of theirs so the voice carries over
function fanRegulars(dir, n = 30) {
  if (!fs.existsSync(dir)) return [];
  const articles = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { return null; } }).filter(Boolean);
  return mergeFans(articles).filter((a) => a.n >= 2).sort((a, b) => b.n - a.n).slice(0, n);
}

module.exports = { mergeFans, fanRegulars };
