// Prints every story's facts that news.js can build from public/data.js (not only what's due), for the snapshot check.
// Loads news.js's source with its internal functions exported; run with -r ./tools/freeze.js
const fs = require("fs"), path = require("path"), Module = require("module");
const file = path.join(__dirname, "..", "news.js");
const names = ["pending", "recapFacts", "previewFacts", "finalFacts", "legOf", "legFacts", "secondFacts", "rankingsFacts", "tradeFacts", "vetoFacts", "gradesFacts", "cardFacts", "regseasonFacts",
  "playoffsFacts", "ladderFacts", "teamFacts", "reviewFacts", "gameFacts", "draftFacts", "careerFacts", "historyFacts", "leagueBackground"];
const src = fs.readFileSync(file, "utf8") + `\nmodule.exports.__x = { ${names.map((n) => `${n}: typeof ${n} === "function" ? ${n} : undefined`).join(", ")} };`;
const m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)); m._compile(src, file);
const N = m.exports, X = N.__x, out = [];
const put = (id, f) => { let v; try { v = f(); } catch (e) { v = { error: String(e && e.stack ? e.stack.split("\n")[0] : e) }; } out.push(`--- ${id} ---\n${JSON.stringify(v, null, 1)}`); };
const { D } = N, done = (m) => m.win !== null && !m.live;
put("pending", () => X.pending().map((j) => j.id));
for (const j of X.pending()) put(`due ${j.id}`, j.facts);
for (const s of D.seasons) {
  const y = s.year, weeks = [...new Set(s.matchups.map((m) => m.wk))].sort((a, b) => a - b);
  for (const W of weeks) {
    const ms = s.matchups.filter((m) => m.wk === W);
    if (ms.every(done)) put(`recap ${y}-${W}`, () => X.recapFacts(s, W));
    if (W <= s.regWeeks && ms.every(done)) put(`rankings ${y}-${W}`, () => X.rankingsFacts(s, W));
    put(`preview ${y}-${W}`, () => X.previewFacts(s, W));
    put(`final ${y}-${W}`, () => X.finalFacts(s, W));
    if (X.legOf(s, W) && X.legOf(s, W).at > 1) { put(`halftime ${y}-${W}`, () => X.legFacts(s, W)); put(`second ${y}-${W}`, () => X.secondFacts(s, W)); }
  }
  (s.trades || []).forEach((tr, i) => put(`trade ${y}-${i}`, () => X.tradeFacts(s, tr)));
  (s.vetoed || []).forEach((v, i) => put(`veto ${y}-${i}`, () => X.vetoFacts(s, v)));
  put(`draft ${y}`, () => X.draftFacts(s));
  for (const st of ["reg", "final"]) put(`grades ${y} ${st}`, () => X.gradesFacts(s, st));
  put(`regseason ${y}`, () => X.regseasonFacts(s));
  put(`playoffs ${y}`, () => X.playoffsFacts(s));
  put(`ladder ${y}`, () => X.ladderFacts(s));
  if (s.done) {
    put(`card ${y}`, () => X.cardFacts(s));
    for (const t of s.teams) put(`team ${y}-${t.id}`, () => X.teamFacts(s, t.id));
    put(`review ${y}`, () => X.reviewFacts(s));
    for (const k of ["bowl", "bum"]) put(`${k} ${y}`, () => X.gameFacts(s, k));
    put(`history ${y}`, () => X.historyFacts(y));
  }
}
for (const k of Object.keys(D.managers)) put(`career ${k}`, () => X.careerFacts(k));
put("background", () => X.leagueBackground());
put("exports", () => Object.fromEntries(Object.entries(N).filter(([k, v]) => k !== "__x" && k !== "D" && k !== "S" && typeof v !== "function")));
// Paths relative to the checkout, so two checkouts compare
fs.writeFileSync(process.argv[2], out.join("\n").split(path.join(__dirname, "..")).join(".") + "\n");
