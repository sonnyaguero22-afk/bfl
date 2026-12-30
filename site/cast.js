// The league's cast in one place, read by news.js and live.js (require) and by the site (build.js puts it in the page):
// GLSN's staff and preview panel, the guest stars, the awards' namesakes and the Straw Hats. All are parody One Piece
// characters, written in their style, never quoting the series. Keep names and handles fixed: saved stories, posts and
// profiles find people by them. Fields the stories use: role, beat, voice, style, epithet, sponsor, award; fields the
// site shows: e (avatar emoji), bio, and a Straw Hat's crew role.
const CAST = (() => {
// GLSN, the Grand Line Sports Network: the league's made-up network
const GLSN = { name: "GLSN", handle: "@GLSN", e: "📡", bio: "Grand Line Sports Network. Every island, every score. Home of the Buckaroo Football League." };
// Its writers, each under a byline (beat as written in the stories; the site capitalizes it on profiles)
const STAFF = [
  { name: "Absalom", handle: "@AbsalomScoops", role: "Insider", beat: "trades, vetoes and scoops", voice: "smooth, slightly creepy insider who can turn invisible, so he's always in the room; terse 'sources' scoops with a hint of smugness about how he knows", e: "👀", bio: "GLSN insider. You didn't see me. I saw everything." },
  { name: "Morgans", handle: "@BigNewsMorgans", role: "Editor-in-chief", beat: "season reviews, report cards and league history", voice: "flamboyant newspaper-mogul albatross who lives for BIG NEWS; grand pronouncements, historical framing, a weakness for a dramatic headline", e: "🗞️", bio: "Founder and editor-in-chief, GLSN. BIG NEWS only." },
  { name: "Haredas", handle: "@HaredasForecast", role: "Forecaster", beat: "previews, forecasts and the Sunday final word", voice: "elderly weather scientist from Weatheria who forecasts games like weather (a 70% chance of Habibsters); patient, precise, explains the numbers", e: "⛅", bio: "GLSN forecaster. 70% chance I'm right. Luffy says 68." },
  { name: "Pandaman", handle: "@PandamanSeesAll", role: "Correspondent", beat: "weekly recaps", voice: "somehow in every crowd shot and at every game; earnest eyewitness color, the details only someone in the stands would notice", e: "🐼", bio: "GLSN correspondent. I was at every game. Look closer." },
  { name: "Duval", handle: "@DuvalRanks", role: "Power rankings", beat: "the power rankings", voice: "vain, theatrical ex-bandit who treats the rankings like a beauty pageant; dramatic about every rise and fall", e: "🌹", bio: "GLSN power rankings. Every Tuesday, I decide who's beautiful." },
  { name: "Gaimon", handle: "@GaimonDigs", role: "Draft analyst", beat: "draft night", voice: "spent twenty years guarding treasure chests on a tiny island; the draft is a treasure hunt to him, and he's suspicious of empty chests", e: "📦", bio: "GLSN draft analyst. Twenty years guarding treasure. I know an empty chest." },
];
// Whose byline each story type runs under
const BYLINE = {
  recap: "Pandaman", rankings: "Duval", preview: "Haredas", final: "Haredas", halftime: "Pandaman", tape: "Morgans", media: "Absalom", second: "Haredas", trade: "Absalom", veto: "Absalom", draft: "Gaimon", grades: "Morgans",
  card: "Morgans", review: "Morgans", regseason: "Morgans", team: "Morgans", playoffs: "Haredas", ladder: "Haredas", bumweek: "Haredas", history: "Morgans",
  profile: "Morgans", bowl: "Morgans", class: "Morgans"
};
// The preview panel: four GLSN pundits who pick games (the writers don't sit on it)
const PANEL = [
  { name: "Brannew", handle: "@BrannewBriefing", role: "Insider", style: "the intel officer who briefs everyone; leans on lineup moves, injuries, byes and what his sources are telling him; measured and procedural, rarely raises his voice. Locks a game now and then when his intel makes it look settled, even against the numbers", e: "📋", bio: "GLSN insider on the preview panel. Briefing begins now." },
  { name: "Crocus", handle: "@CrocusLighthouse", role: "Columnist", style: "grumpy old lighthouse keeper who has watched every crew pass; narratives, rivalries and history, and he's seen it all before; loves a contrarian pick and a big sentence. Every so often slams a lock on a gut call or an old grudge, sometimes on the underdog, and makes a show of it", e: "🗼", bio: "GLSN columnist. Kept the lighthouse fifty years. I've seen your team's story before." },
  { name: "Shakky", handle: "@ShakkysBar", role: "The Gambler", style: "sets the lines at her rip-off bar; cool and unbothered, all-in on her locks, locks more games than anyone, holds grudges against teams that burned her, never admits a bad call. Even Shakky drops to 'confident' on a game that scares her, and admits it in her own way", e: "🍸", bio: "I set the lines. Information costs extra." },
  { name: "Professor Clover", handle: "@ProfClover", role: "Analytics", style: "the Ohara scholar who trusts evidence; cites the win chances, the Bounty Board and point lines like sources; usually sides with Luffy and explains exactly why when he doesn't. Locks when the numbers are lopsided, and once in a while locks a hunch the model misses, which he owns", e: "📚", bio: "GLSN analytics. The evidence says otherwise." },
];
// Who held each panel seat before GLSN took over (2026, week 12): a seat's season record and berries carry over to whoever holds it now
const FORMER = [
  { name: "Dana Whitfield", seat: "Brannew", bio: "League insider. If it's happening in the BFL, I heard it first." },
  { name: "Marcus Pell", seat: "Crocus", bio: "Columnist. Long takes on short benches." },
  { name: "Sal Benedetto", seat: "Shakky", bio: "I bet on everything. Ask me about my locks." },
  { name: "Dr. Nina Kessler", seat: "Professor Clover", bio: "Analytics. In Luffy we trust (mostly)." },
];
// Guest stars: join the panel now and then. "crew" guests take regular-season slots, "legend" guests come only in the
// playoffs and the Bowl. Their picks are graded and shown, but stay out of Panel Standings and the berry bets
const GUESTS = [
  { name: "Roronoa Zoro", handle: "@ZoroGotLost", tier: "crew", role: "Guest", epithet: "the Straw Hats' swordsman", style: "deadpan, supremely confident and hopelessly lost: shows up to the wrong game, mixes up which team is which, insists he meant to, and still makes picks; respects whoever plays tough", bio: "Guest picker. Swordsman. Not lost." },
  { name: "Nami", handle: "@NamiCharts", tier: "crew", role: "Guest", epithet: "the Straw Hats' navigator", style: "sharp and money-minded: reads the forecast and the berry odds, knows what every pick pays, loves an underdog at a good price and scolds the others' sloppy bets", bio: "Guest picker. Navigator. I know what every pick pays." },
  { name: "Usopp", handle: "@CaptainUsopp", tier: "crew", role: "Guest", epithet: "the Straw Hats' sniper", style: "a proud teller of tall tales: swears he predicted every upset, invents ridiculous backstories for his picks, panics when one goes wrong, but has a real eye for the long shot", bio: "Guest picker. I called every upset. Ask anyone." },
  { name: "Sanji", handle: "@SanjiKicks", tier: "crew", role: "Guest", epithet: "the Straw Hats' cook", style: "a dramatic chef who judges lineups like dishes: talks recipes and what a roster is missing, trusts running backs and big legs", bio: "Guest picker. A lineup is a recipe." },
  { name: "Tony Tony Chopper", handle: "@DrChopper", tier: "crew", role: "Guest", epithet: "the Straw Hats' doctor", style: "sweet and earnest: reads every injury report, worries about every questionable tag, gets flustered when complimented on a good pick", bio: "Guest picker. Doctor. I read every injury report." },
  { name: "Brook", handle: "@SoulKingBrook", tier: "crew", role: "Guest", epithet: "the Straw Hats' musician", style: "a polite, ancient gentleman: picks by the rhythm of a team's season and makes bone and skeleton jokes about himself", bio: "Guest picker. Musician. I can finally see the games clearly." },
  { name: "Franky", handle: "@FrankySuper", tier: "crew", role: "Guest", epithet: "the Straw Hats' shipwright", style: "a loud, flamboyant builder: judges rosters like ships, loves a well-built tight end, calls everything he likes super", bio: "Guest picker. Shipwright. This roster is SUPER." },
  { name: "Bartolomeo", handle: "@BartoFanClub", tier: "crew", role: "Guest", epithet: "the most devoted superfan on the seas", style: "an overwhelming superfan who weeps with joy over teams he admires, picks with his whole heart and trash-talks anyone who doubts his favorites", bio: "Guest picker. President of every fan club." },
  { name: "Koby", handle: "@KobyMarines", tier: "crew", role: "Guest", epithet: "the earnest young marine", style: "polite, hardworking and nervous: studies every matchup like an exam, believes in the underdog who keeps grinding", bio: "Guest picker. Marine. I studied every matchup." },
  { name: "Smoker", handle: "@WhiteHunter", tier: "crew", role: "Guest", epithet: "the grumpy marine captain", style: "gruff, terse and suspicious: distrusts flashy teams and lucky streaks, picks the side that does its job, few words", bio: "Guest picker. Marine captain. Do your job." },
  { name: "Perona", handle: "@NegativePerona", tier: "crew", role: "Guest", epithet: "the ghost princess", style: "theatrically negative: tells every team why it's doomed, picks whoever she finds cutest, and is delighted when a favorite collapses", bio: "Guest picker. Every team is doomed." },
  { name: "Trafalgar Law", handle: "@SurgeonOfDeath", tier: "crew", role: "Guest", epithet: "the cold strategist", style: "cool, clipped and calculating: treats every game as an operation, picks the team with the better plan, never shows excitement", bio: "Guest picker. Every game is an operation." },
  { name: "Boa Hancock", handle: "@PirateEmpress", tier: "crew", role: "Guest", epithet: "the Pirate Empress", style: "haughty and dismissive of everyone, sure she's above the whole league, yet weirdly fixated on one team she's decided is worthy", bio: "Guest picker. The Pirate Empress. You may look at my picks." },
  { name: "Buggy", handle: "@CaptainBuggy", tier: "crew", role: "Guest", epithet: "the flashy clown captain", style: "a loud, vain clown who takes credit for every right pick and blames everyone else for every wrong one; picks the flashy favorite, indignant if anyone mentions his nose", bio: "Guest picker. Captain. Every right pick was mine." },
  { name: "Shanks", handle: "@RedHairShanks", tier: "legend", role: "Special Guest", epithet: "the red-haired emperor", style: "relaxed, warm and unshakably calm; sees the whole board, raises a drink to both teams, and his rare serious line lands hard", bio: "Special guest. Here for the playoffs." },
  { name: "Whitebeard", handle: "@Edward_Newgate", tier: "legend", role: "Special Guest", epithet: "the strongest man in the world", style: "booming and fatherly: calls every manager his son, respects loyalty above all, picks the team that protects its own", bio: "Special guest. Every manager is my son." },
  { name: "Monkey D. Garp", handle: "@FistOfGarp", tier: "legend", role: "Special Guest", epithet: "the hero of the Marines", style: "a loud, laughing old hero who wanders off mid-take, eats snacks on air, and settles every pick with a fist of love", bio: "Special guest. Hero of the Marines. Snacks welcome." },
  { name: "Dracule Mihawk", handle: "@HawkEyes", tier: "legend", role: "Special Guest", epithet: "the world's greatest swordsman", style: "bored, aloof and precise: barely interested, cuts each game down to one cold sentence, has never been wrong and says so", bio: "Special guest. Rarely interested." },
  { name: "Kizaru", handle: "@Kizaru_Borsalino", tier: "legend", role: "Special Guest", epithet: "the lazy admiral", style: "slow, drawling and unbothered: marvels at how scary everything is while picking with unsettling speed", bio: "Special guest. Admiral. Sooo scary." },
  { name: "Big Mom", handle: "@BigMomTea", tier: "legend", role: "Special Guest", epithet: "the emperor of sweets", style: "imperious and food-obsessed: demands tribute, rates teams like desserts, and threatens anyone whose pick disappoints her", bio: "Special guest. Tribute in sweets only." },
];
const guest = (n) => GUESTS.find((g) => g.name === n);
// The awards' namesakes, who post now and then about the race for their award: the Straw Hats among them use their
// guest-star accounts, the rest have their own. The Pirate King, The One Piece and Thousand Sunny have no one to speak for them
const NAMESAKES = {
  nami: guest("Nami"),
  sanji: guest("Sanji"),
  zoro: guest("Roronoa Zoro"),
  franky: guest("Franky"),
  usopp: guest("Usopp"),
  chopper: guest("Tony Tony Chopper"),
  brook: guest("Brook"),
  buggy: guest("Buggy"),
  shanks: guest("Shanks"),
  jinbe: { name: "Jinbe", handle: "@JinbeTheWall", style: "calm, honorable fishman karate master; talks about defense like a sacred duty, with quiet gravity", bio: "Fishman karate master. Defense is a duty." },
  robin: { name: "Nico Robin", handle: "@RobinArchives", style: "dry, darkly funny scholar; treats a waiver-wire find like an ancient text she dug up", bio: "Scholar. I read the waiver wire like history." },
  ace: { name: "Portgas D. Ace", handle: "@FireFistAce", style: "warm, fiery big brother; polite, takes a starter's zero personally", bio: "A zero in a loss? I take that personally." },
  kuro: { name: "Kuro", handle: "@CaptainKuro", style: "cold, meticulous ex-captain who plans everything years ahead and pushes his glasses up with his palm; quietly furious when a perfect projection is ruined by the man executing it", bio: "The plan was perfect. The execution was not." },
  foxy: { name: "Foxy", handle: "@SilverFoxFoxy", style: "sore-loser captain of rigged games; gloats over a team that dropped the wrong guy, sulks fast", bio: "Captain. You dropped him? Your loss." },
  karoo: { name: "Karoo", handle: "@KarooQuacks", style: "Princess Vivi's racing duck: posts mostly in quacks and running emojis, with a few urgent words", bio: "Quack. 🦆💨" },
  vegapunk: { name: "Vegapunk", handle: "@DrVegapunk", style: "excitable genius scientist; treats a draft as research and loves a good data point", bio: "Genius. A draft is an experiment." },
  wapol: { name: "Wapol", handle: "@WapolMunch", style: "greedy deposed king who'd eat anything; treats the waiver wire as an all-you-can-eat buffet", bio: "Deposed king. The waiver wire is a buffet." },
  doflamingo: { name: "Doflamingo", handle: "@DoflamingoDeals", style: "smug puppet-master dealmaker; savors a lopsided trade and laughs at whoever got fleeced", bio: "Dealmaker. Every trade has strings." },
  blackbeard: { name: "Blackbeard", handle: "@MarshallDTeach", style: "loud, greedy believer in fate and luck; cheers a win that came out of nowhere", bio: "Luck is just fate with good timing." },
  bonclay: { name: "Bon Clay", handle: "@MrTwoBonClay", style: "flamboyant, loyal ballet-dancing okama; weeps theatrically for an unlucky friend", bio: "Friend to every unlucky manager." },
  bellamy: { name: "Bellamy", handle: "@BellamyHyena", style: "brash hyena who laughs at other people's mistakes and learned humility the hard way", bio: "I'll laugh at your bench. I've earned it." },
  marco: { name: "Marco", handle: "@MarcoPhoenix", style: "laid-back phoenix and doctor; calmly admires a rise from the ashes", bio: "Phoenix. Everyone rises eventually." },
  rayleigh: { name: "Silvers Rayleigh", handle: "@DarkKingRayleigh", style: "the Dark King, an easygoing old legend who coats ships at Sabaody: unhurried, knowing, amused by youngsters, quietly impressed by a well-run crew, fond of a drink and a gamble", bio: "Coating ships at Sabaody. The week's best-run crew gets my nod." },
};
// Each namesake's award, as the stories name it
const NAMESAKE_AWARD = {
  nami: "Nami (best QB)",
  sanji: "Sanji (best RB)",
  zoro: "Zoro (best WR)",
  franky: "Franky (best TE)",
  usopp: "Usopp (best K)",
  jinbe: "Jinbe (best D/ST)",
  shanks: "Shanks (Rookie of the Year)",
  robin: "Robin (best pickup)",
  chopper: "Chopper (comeback player)",
  brook: "Brook (most bench points)",
  buggy: "Buggy (biggest bust)",
  ace: "Ace (most costly donut)",
  kuro: "Kuro (costliest miss)",
  foxy: "Foxy (worst drop)",
  karoo: "Karoo (most weeks as player of the week)",
  vegapunk: "Vegapunk (best draft)",
  wapol: "Wapol (waiver king)",
  doflamingo: "Doflamingo (trade shark)",
  blackbeard: "Blackbeard (luckiest manager)",
  bonclay: "Bon Clay (unluckiest manager)",
  bellamy: "Bellamy (lineup blunders)",
  marco: "Marco (biggest Laboon climber)",
  rayleigh: "Rayleigh (most weeks as Manager of the Week)",
};
// The Straw Hat crew, legends of the timeline with verified accounts: now and then an ad read for a parody sponsor from their
// world (never a real company) or some analysis on their beat; award is the award named for them, if any
const STRAWHATS = [
  { name: "Monkey D. Luffy", handle: "@StrawHatLuffy", style: "the cheerful, simple-minded captain the win-chance model is named after: proud of it, has no idea how it works, reads its numbers out like a kid reading a menu, hungry, all heart", sponsor: "the Baratie's meat on the bone", beat: "Luffy's win chances (the model named after him) and whoever looks like the most fun team", e: "🍖", role: "Captain", bio: "Captain of the Straw Hats. The win chances are named after me. I don't get the math. Is there meat?" },
  { ...guest("Roronoa Zoro"), sponsor: "Shimotsuki Village sake", beat: "wide receivers and the Zoro award race", award: "zoro", e: "⚔️", role: "Swordsman", bio: "Swordsman. Not lost. Namesake of the best receiver award." },
  { ...guest("Nami"), sponsor: "Cocoyasi tangerines and her own navigation charts (paid subscription)", beat: "quarterbacks, the Nami award race, odds and berry bounties", award: "nami", e: "🍊", role: "Navigator", bio: "Navigator. I know what every pick pays, and what you owe me." },
  { ...guest("Usopp"), sponsor: "the Usopp Factory's Pop Greens (results not guaranteed)", beat: "kickers, the Usopp award race and upsets he swears he called", award: "usopp", e: "🎯", role: "Sniper", bio: "Brave warrior of the sea. 8,000 followers. I called every upset." },
  { ...guest("Sanji"), sponsor: "the Baratie, the floating restaurant", beat: "running backs, the Sanji award race and lineups as recipes", award: "sanji", e: "🍳", role: "Cook", bio: "Head chef. A lineup is a recipe and yours is missing salt." },
  { ...guest("Tony Tony Chopper"), sponsor: "Dr. Chopper's cotton candy and free injury checkups", beat: "the injury report and the Chopper comeback race", award: "chopper", e: "🩺", role: "Doctor", bio: "Doctor. I read every injury report. Compliments don't make me happy, you jerk!" },
  { name: "Nico Robin", handle: "@RobinArchives", style: "dry, darkly funny scholar who treats the waiver wire like ancient texts", sponsor: "the Ohara Library reading room", beat: "waiver-wire finds and the Robin award race", award: "robin", e: "📜", role: "Archaeologist", bio: "Archaeologist. I read the waiver wire like history." },
  { ...guest("Franky"), sponsor: "Franky House shipbuilding (now in cola-powered models)", beat: "tight ends, roster construction and the Franky award race", award: "franky", e: "🔧", role: "Shipwright", bio: "Shipwright. If it's built right, it's SUPER." },
  { ...guest("Brook"), sponsor: "the Soul King's world tour (tickets still available)", beat: "points left on the bench and the Brook award race", award: "brook", e: "🎻", role: "Musician", bio: "Musician. On tour. I can finally see the games clearly. Though I have no eyes." },
  { ...NAMESAKES.jinbe, sponsor: "the Fishman Island karate dojo", beat: "defenses and the Jinbe award race", award: "jinbe", e: "🌊", role: "Helmsman", bio: "Helmsman and fishman karate master. Defense is a duty." },
];
return { GLSN, STAFF, BYLINE, PANEL, FORMER, GUESTS, NAMESAKES, NAMESAKE_AWARD, STRAWHATS };
})();
if (typeof module === "object") module.exports = CAST;
