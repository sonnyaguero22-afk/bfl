// Decides whether this run should update the site, and (with "next") when the next run should start.
// Update every 15 minutes from 4 hours before an NFL kickoff (inactives and lineup swaps) until a few
// hours after, on any scheduled run between 7am and 11pm Eastern otherwise, and always on manual runs.
// GitHub's own schedule fires only every few hours on this repo, so each run starts the next one itself
// ("next" writes wait=<seconds>): every few minutes around games, hourly in the daytime otherwise, and
// overnight it waits for the morning. 0 stops the chain and leaves it to the schedule (ESPN unreachable).
const fs = require("fs");
const NEXT = process.argv.includes("next");

function out(key, val, why) {
  console.log(why);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${val}\n`);
}
const decide = (why, run) => out("run", run, `${run ? "Updating" : "Skipping"}: ${why}`);
// A run takes about 2 minutes, so these give updates about every 15 minutes and every hour
const next = (why, min) => out("wait", min * 60, min ? `Next run in about ${min + 2} minutes: ${why}` : `No next run: ${why}`);

(async () => {
  if (!NEXT && process.env.GITHUB_EVENT_NAME && process.env.GITHUB_EVENT_NAME !== "schedule") return decide("started by hand, by a code change or by the previous run", true);
  const etHour = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date());
  const etMin = new Date().getUTCMinutes(); // Eastern time is a whole-hour offset from UTC
  // GitHub fires the schedule only every few hours, at unpredictable minutes, so any daytime run updates
  // (a narrow 9am/6pm window was often missed, leaving the Tuesday recap waiting most of a day)
  if (!NEXT && etHour >= 7 && etHour < 23) return decide(`daytime update (${etHour}:${String(etMin).padStart(2, "0")} ET)`, true);
  try {
    const res = await fetch("https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard");
    const sb = await res.json();
    const now = Date.now();
    const games = sb.events || [];
    // In progress, or past kickoff and not yet final: ESPN still says "pre" for a few minutes after the scheduled
    // kickoff, which once made the 1pm run wait 15 minutes instead of 5 (December 2026)
    const state = (e) => e.status && e.status.type && e.status.type.state;
    const live = games.filter((e) => state(e) === "in" || (state(e) === "pre" && Date.parse(e.date) <= now && now - Date.parse(e.date) <= 3600e3));
    // Kicking off within 15 minutes: start the 5-minute cadence on time
    const imminent = games.filter((e) => { const k = Date.parse(e.date); return k > now && k - now <= 15 * 60e3; });
    // Kicked off within the last 5 hours: catches games that just went final and stat corrections
    const recent = games.filter((e) => { const k = Date.parse(e.date); return now >= k && now - k <= 5 * 3600e3; });
    // Kicking off within 4 hours: lineups and injury news change fastest right before games
    const soon = games.filter((e) => { const k = Date.parse(e.date); return k > now && k - now <= 4 * 3600e3; });
    const later = games.filter((e) => { const k = Date.parse(e.date); return k > now && k - now <= 24 * 3600e3; });
    if (NEXT) {
      // Every ~5 minutes while games are being played (the wait plus a 1 to 2 minute update), so the live win
      // chance graph gets a point every few minutes; every ~15 around games
      if (live.length) return next(`${live.length} game(s) on`, 3);
      if (imminent.length) return next(`${imminent.length} game(s) kick off within 15 minutes`, 3);
      if (recent.length || soon.length) return next(`${recent.length} recent, ${soon.length} within 4 hours`, 13);
      if (later.length) return next(`${later.length} game(s) kick off within a day`, 58);
      // The power rankings come out Tuesday at 9am ET; GitHub's schedule might not fire until hours later, so the chain
      // waits for 9:02 itself (in hops of at most 5 hours, under GitHub's 6-hour job limit)
      const et = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
      const toRankings = et.weekday === "Tue" ? 9 * 60 + 2 - (+et.hour * 60 + +et.minute) : et.weekday === "Mon" && +et.hour >= 20 ? 24 * 60 + 9 * 60 + 2 - (+et.hour * 60 + +et.minute) : -1;
      if (toRankings > 0) return next("waiting for Tuesday's 9am power rankings", Math.min(toRankings, 300));
      // Between game days the chain keeps going hourly in the daytime, so waiver claims, trades, injury news and the
      // stories and posts they set off reach the site the same day (GitHub's schedule went all of a December 2026
      // Wednesday, trade deadline day, without one update); overnight it waits for 7:02am ET, in hops of at most 5 hours
      const mins = +et.hour * 60 + +et.minute;
      if (mins >= 7 * 60 && mins < 23 * 60) return next("no NFL games within a day; hourly daytime update", 58);
      return next("overnight; waiting for 7am ET", Math.min((mins < 7 * 60 ? 0 : 24 * 60) + 7 * 60 + 2 - mins, 300));
    }
    if (live.length) return decide(`${live.length} game(s) in progress`, true);
    if (recent.length) return decide(`${recent.length} game(s) finished recently`, true);
    if (soon.length) return decide(`${soon.length} game(s) kick off within 4 hours`, true);
    return decide("no NFL games right now", false);
  } catch (err) {
    if (NEXT) return next(`couldn't reach ESPN's scoreboard (${err.message})`, 0);
    return decide(`couldn't reach ESPN's scoreboard (${err.message}), updating to be safe`, true);
  }
})();
