// In-world timestamps for news stories and their social posts.
// Each kind of story has a natural time in the NFL week (recaps after Monday night's game, power
// rankings Tuesday morning, previews two hours before Thursday night's game...). A story written later than that, such
// as a backfill, is dated when it would have run; one written earlier keeps its real time.
// Social posts are timed in minutes before (negative) or after their story.

// Opening night: the Thursday after Labor Day (the first Monday in September)
const openerDay = (y) => ((1 - new Date(Date.UTC(y, 8, 1)).getUTCDay() + 7) % 7) + 1 + 3;
// A wall-clock time in US Eastern, as a Date (daylight time ends the first Sunday of November)
function eastern(y, sepDay, h, m) {
  const firstSunNov = ((7 - new Date(Date.UTC(y, 10, 1)).getUTCDay()) % 7) + 1;
  const edt = new Date(Date.UTC(y, 8, sepDay, h + 4, m));
  return edt >= new Date(Date.UTC(y, 10, firstSunNov, 6)) ? new Date(edt.getTime() + 3600e3) : edt;
}
// Small, stable variation per story so times don't all land on the same minute
const jitter = (key, n) => { let x = 2166136261; for (const c of key) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0; return (x ^ (x >>> 13)) % n; };

// The NFL week (Thursday) a scoring period falls in, as a day of September
const thursday = (y, sp) => openerDay(y) + 7 * (sp - 1);

// When a story would naturally run. periods maps a matchup week to its NFL weeks (scoring periods).
function natural(a, periods = {}) {
  const sps = (wk) => (periods[wk] || [wk]).map(Number);
  const last = (wk) => Math.max(...sps(wk)), first = (wk) => Math.min(...sps(wk));
  const y = a.year, j = (n) => jitter(a.id, n);
  switch (a.type) {
    case "recap": return eastern(y, thursday(y, last(a.wk)) + 5, 0, 25 + j(40));     // Tuesday, just after Monday night
    case "rankings": return eastern(y, thursday(y, last(a.wk)) + 5, 9, j(25));       // Tuesday morning
    case "preview": return eastern(y, thursday(y, first(a.wk)), 18, 5 + j(20));      // two hours before Thursday night's game
    case "final": return eastern(y, thursday(y, a.sp || first(a.wk)) + 3, 11, 40 + j(15));   // Sunday, after inactives, before the 1pm games
    // Bowl week: the Tale of the Tape on Wednesday morning, Media Day on Thursday afternoon before the first game
    case "tape": return eastern(y, thursday(y, first(a.wk)) - 1, 10, j(25));
    case "bumweek": return eastern(y, thursday(y, first(a.wk)) - 1, 14, j(25));      // the Bum Bowl Preview that afternoon
    case "media": return eastern(y, thursday(y, first(a.wk)), 13, 30 + j(20));
    // Between the weeks of a two-week matchup: the halftime report the Tuesday morning after the first, and the second
    // week's preview two hours before its first game
    case "halftime": return eastern(y, thursday(y, first(a.wk)) + 5, 9, j(30));
    case "second": return eastern(y, thursday(y, last(a.wk)), 18, 5 + j(20));
    case "trade": return eastern(y, thursday(y, first(a.wk)) - 1, 13, j(180));      // midweek before the trade's first game
    case "draft": return eastern(y, openerDay(y) - 4, 20, j(60));                    // the Sunday before opening night
    case "grades": return eastern(y, thursday(y, last(Math.floor(a.wk))) + 6, 10, j(30)); // Wednesday morning after the week ends
    case "veto": return a.at ? new Date(new Date(a.at).getTime() + (10 + j(20)) * 60e3) : null; // breaks soon after the veto
    case "card": return eastern(y, thursday(y, last(a.wk)) + 12, 10, j(30));  // the Tuesday a week after the Bowl's week ends
    case "regseason": return eastern(y, thursday(y, last(Math.floor(a.wk))) + 6, 10, j(30)); // Wednesday morning after the regular season ends
    case "playoffs": return eastern(y, thursday(y, last(Math.floor(a.wk))) + 6, 13, j(30));  // that afternoon, as the bracket is set
    case "ladder": return eastern(y, thursday(y, last(Math.floor(a.wk))) + 6, 16, j(30));    // and the Bum Bowl ladder later that day
    // One team a day from the Tuesday after the Bowl, worst first, the champion a week later
    case "team": return a.place ? eastern(y, thursday(y, last(a.wk)) + 5 + ((a.n || 8) - a.place), 10, j(30)) : null;
    case "review": return null;
    default: return null;
  }
}
// When a story is dated: its real time if that's earlier than its natural time or up to 3 hours after
function published(a, periods) {
  const nat = natural(a, periods), real = a.created ? new Date(a.created) : null;
  if (!nat) return real;
  if (!real) return nat;
  return real.getTime() <= nat.getTime() + 3 * 3600e3 ? real : nat;
}
// A post's time: the writer's minutes offset when given, otherwise a stable spread around the story
// (recap reactions from Sunday evening through Tuesday morning, other stories' over the following hours)
function postTime(a, pub, p, i, periods) {
  if (p.at) return new Date(p.at); // live posts carry their own time
  const off = Number.isFinite(p.when) ? p.when : a.type === "recap" ? -1800 + jitter(`${a.id}-${i}`, 2400) : 4 + jitter(`${a.id}-${i}`, 900);
  const t = new Date(pub.getTime() + off * 60e3);
  // Preview posts look ahead to games, so they all go up before the week's first kickoff (Thursday 8:15pm ET,
  // about two hours after the preview's natural time): a fan hyping a stack that already played reads wrong
  // (later posts squeezed, in order, into the last few minutes before it)
  if (a.type === "preview" || a.type === "second") { const nat = natural(a, periods), lim = Math.max(nat ? (nat - pub) / 60e3 + 105 : 0, 10), squeeze = Math.min(30, lim / 3);
    if (off > lim) return new Date(pub.getTime() + (lim - (squeeze * lim) / off) * 60e3); }
  return t;
}
// "Tue, Oct 27, 9:14 AM ET" for the writer
const etLabel = (d) => d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";

module.exports = { eastern, thursday, natural, published, postTime, etLabel };
