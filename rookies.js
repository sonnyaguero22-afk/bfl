// The year each league player came into the NFL, for the Shanks award (Rookie of the Year): his draft year from ESPN, or his
// first season if he went undrafted. Each player is looked up once, after a build, and kept in archive/rookies.json by name
const fs = require("fs"), path = require("path");
const { run } = require("./sitecode");
const FILE = path.join(__dirname, "archive", "rookies.json");
const known = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
const now = +run("Math.max(...D.seasons.map((s) => s.year))");
const todo = JSON.parse(run("JSON.stringify(PL.filter((p) => p.weeks.length && (D.espnIds || {})[p.n]).map((p) => [p.n, D.espnIds[p.n]]))")).filter(([n]) => !known[n]);

(async () => {
  const added = [], failed = [];
  const look = async ([n, id]) => {
    try {
      const res = await fetch(`https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/athletes/${id}`);
      if (!res.ok) throw new Error(res.status);
      const a = await res.json(), ex = a.experience && a.experience.years;
      // ESPN counts the season being played: a rookie shows 0 (or 1), a second-year player 2
      const y = (a.draft && a.draft.year) || a.debutYear || (ex == null ? null : ex < 2 ? now : now + 1 - ex);
      if (y) { known[n] = y; added.push(`${n} ${y}`); } else failed.push(n);
    } catch (e) { failed.push(`${n} (${e.message})`); } // tried again next run
  };
  while (todo.length) await Promise.all(todo.splice(0, 8).map(look));
  if (added.length) fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(known).sort(([a], [b]) => (a < b ? -1 : 1))), null, 0) + "\n");
  if (added.length || failed.length) console.log(`::notice::NFL rookie years: ${added.length} added${added.length ? ` (${added.slice(0, 8).join(", ")})` : ""}${failed.length ? `; not found: ${failed.slice(0, 8).join(", ")}` : ""}`);
})();
