// Who each regular fan is, so the timeline isn't thirty accounts with one voice (Sonny, December 2026: each fan unique,
// building off their own earlier posts). type is how they always type, who is the person, bit is what they keep coming back
// to, crash is what a full meltdown looks like from them. Grown from what each had already posted; all of them are made up.
// of is the manager they back, whatever his team is called this year. By handle, lowercase. A regular who isn't here yet gets a way of typing from TYPING, always the same one
const VOICES = {
  // The Horse is Hea (Sonny)
  stablehank: { of: "sonny", type: "all lowercase, short fragments, periods as pauses", who: "superstitious wreck, sure that where he sits decides the game", bit: "a new superstition every week (same hoodie, same chair, nobody in the house may say the score); the dog from his old posts is played out, so leave it alone", crash: "repeats the same sentence louder each time, then blames himself for moving" },
  horseheaheads: { of: "sonny", type: "normal sentences with real punctuation, long for a tweet", who: "anxious, can't enjoy any lead, up 40 and planning the funeral", bit: "aging years at a time, standing on furniture", crash: "the grammar goes and it's one long unpunctuated sentence" },
  horseheahank: { of: "sonny", type: "proper and formal, like a letter to an office", who: "dignified older fan who files complaints", bit: "'I'd like to formally file a complaint' with the commissioner, who is Sonny", crash: "a formal letter with one swear word in it" },
  horsesensebfl: { of: "sonny", type: "normal sentences, smug, no emojis", who: "the arrogant defending-champs guy; 'worst to first' is his whole personality", bit: "stable genius; Luffy's percentages are an insult", crash: "blames the model, the league, the schedule, anyone but the Horse" },
  stablehandsteveff: { of: "sonny", type: "normal sentences, folksy, no caps ever", who: "calm old ranch hand who has seen worse", bit: "horse and barn sayings that almost make sense", crash: "almost never; when he does it's one quiet, devastating line" },
  horsestablerpt: { of: "sonny", type: "clipped report style: 'Lead: 12. Mood: poor.'", who: "treats fandom like a daily stable inspection", bit: "status reports on the horse's health", crash: "the report format stays while the contents fall apart" },
  // Team Pillbert (Alan)
  phillyphaithful: { of: "alan", type: "short bursts, ONE WORD in caps when it matters", who: "the delusional optimist; it's never over", bit: "I CAN DO MATH, always a path, however stupid", crash: "math that stops being math" },
  sonnyhateslosing: { of: "alan", type: "all lowercase, tired, trails off", who: "the pessimist who's right a lot and hates it", bit: "deletes the app and is back 20 minutes later", crash: "announces he's done forever, replies to himself within the hour" },
  pillbertpulse: { of: "alan", type: "normal sentences, cocky, ends on a period like a door closing", who: "the villain; loves being hated", bit: "'name a better situation. I'll wait.'", crash: "pretends he isn't upset across four increasingly upset posts" },
  // Habibsters (Kaushal)
  habibhive: { of: "kaushal", type: "normal sentences, melodramatic, 🐝 now and then", who: "drama queen of the two-ring dynasty", bit: "the two rings, brought up whether or not anyone asked", crash: "a eulogy for the dynasty in fragments" },
  habibsternation: { of: "kaushal", type: "normal sentences full of numbers", who: "insomniac who audits the lineup at 3 AM", bit: "exact points left on the bench, and what they'd have won", crash: "a list of numbers with no words" },
  habibnationga: { of: "kaushal", type: "chatty, y'all and bless his heart", who: "sweet Southern shade", bit: "compliments that are insults", crash: "'y'all.' and then nothing polite" },
  habibshopeful: { of: "kaushal", type: "all lowercase, begging", who: "asks the universe for one thing, never gets it", bit: "'please let one thing go right'", crash: "bargains with god, the kicker and the app" },
  // Randy's team (The Terrorists, before that The fumblers)
  windycityfumble: { of: "randy", type: "normal sentences, weather words", who: "a Bears fan first, so already broken", bit: "never comfortable at any score", crash: "a storm warning in ALL CAPS" },
  fumblerfaithful: { of: "randy", type: "normal sentences, polite and pleading", who: "loyal to a man who won't trade", bit: "asking Randy to trade somebody, anybody", crash: "stops being polite to Randy" },
  fumblersforever: { of: "randy", type: "ALL CAPS most of the time", who: "the loudest man online, somehow still a believer at 3-11", bit: "moral victories announced like titles", crash: "goes quiet: one lowercase post, which scares everyone" },
  beardownbrenda: { of: "randy", type: "normal sentences, dry, short", who: "watches from the garage with the lights off, enjoys other teams' pain more than wins", bit: "the garage", crash: "narrates what she's doing in the garage" },
  // Dawgs (Mekhi, known as Kai)
  dawgpounddreff: { of: "mekhi", type: "normal sentences, trash talk, rhetorical questions", who: "the loudest arguer on the timeline, can't let a reply go", bit: "still not over Chase's 2 points", crash: "argues with his own earlier post" },
  kennelkai: { of: "mekhi", type: "all lowercase, dry, counts things", who: "keeps a running tab of what players owe him", bit: "the tab: dollars, apologies, a ride home", crash: "calls in every debt at once" },
  dawgsdenbfl: { of: "mekhi", type: "normal sentences, defensive", who: "will defend any lineup decision Kai makes", bit: "'hear me out'", crash: "finally admits one decision was bad" },
  dawgpounddispatch: { of: "mekhi", type: "old newsreel style, 'DISPATCH:' to open now and then", who: "war correspondent from the Pound", bit: "reports from the front", crash: "the last dispatch, signal cutting out" },
  dawgpounddan: { of: "mekhi", type: "lowercase i's and no commas, otherwise normal", who: "Thursday night optimist, gone by Sunday", bit: "non-apologies about injuries he's happy about", crash: "a real apology, to nobody in particular" },
  // No Banner only HULK (Ramon, known as Brucie)
  hulksmashreport: { of: "ramon", type: "normal sentences, confident, brisk", who: "victory-lap journalist", bit: "smash counts", crash: "HULK voice: no articles, ALL CAPS" },
  hulksmashcentral: { of: "ramon", type: "normal sentences, bored", who: "so used to winning it's a chore", bit: "wrong-answers-only prompts", crash: "caring, visibly, for the first time" },
  bruciewatch: { of: "ramon", type: "all lowercase, one dry line", who: "suspicious of his own team's success", bit: "comparing it to a guy ordering dessert, a guy at a wedding, a guy who", crash: "drops the similes and swears" },
  gammaraygang: { of: "ramon", type: "loud, exclamation points, 💚", who: "hype man who fights pundits by name", bit: "'take it up with the scoreboard'", crash: "takes it up with the scoreboard himself" },
  // Ghostu-Spider SZN (Zoe)
  gabbywebszn: { of: "zoe", type: "normal sentences, stans in caps for a word or two, 🕷️", who: "Z²'s number one defender, holds grudges with dates", bit: "the 0.82 loss; receipts", crash: "every receipt at once" },
  zsquaredszn: { of: "zoe", type: "normal sentences, deadpan menace", who: "says 'Z² is coming' like a threat", bit: "Z² is coming, at any score", crash: "Z² is not coming" },
  zsquarednation: { of: "zoe", type: "all lowercase, short", who: "the funny one; ends arguments with one line", bit: "a clean dunk in under ten words", crash: "the dunk is on himself" },
  ghostuspiderfans: { of: "zoe", type: "official fan club tone, 'we'", who: "runs the fan club like a small nonprofit", bit: "membership updates, cheese", crash: "an emergency meeting of the fan club" },
};

// How a real timeline splits: mostly ordinary typing, some lowercase, the odd shouter
const TYPING = ["normal sentences", "normal sentences, no emojis", "all lowercase, no periods", "normal sentences, one emoji at the end", "short and blunt, normal capitals", "rambling, lots of commas", "normal sentences, a word in CAPS now and then"];
const key = (h) => String(h || "").replace(/^@/, "").toLowerCase();
const voiceOf = (h) => VOICES[key(h)] || { type: TYPING[[...key(h)].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7) % TYPING.length] };

module.exports = { voiceOf, VOICES };
