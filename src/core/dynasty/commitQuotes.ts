// What a recruit says when he commits (user, 2026-11-29: a quote above him that says why he picked the school, from
// his main interest; "a large database of these quotes so they don't get repetitive"; varied in tone, more
// professional the higher his Awareness (INTEL)). Placeholders: {school}, {nick} (the team's nickname), {state}
// (his home state), {pos} (his position, in words), {city} (the school's city).
// Picked by the prospect's ID, so the same commitment always says the same thing.

import type { Wants } from './recruiting';

export type QuoteKey = keyof Wants;
type Tone = 'pro' | 'loose';

const Q: Record<QuoteKey, Record<Tone, string[]>> = {
  contender: {
    pro: [
      "I came to {school} to compete for national championships. That's the standard here, and it's mine too.",
      "I want to play meaningful games in January. {school} gives me that chance every single year.",
      "The coaches showed me a plan to win it all, and I believe in it. I'm proud to be a {nick}.",
      "Winning is a habit at {school}. I'm ready to add to it.",
      "I'm excited to help the {nick} win championships. That's why I'm here.",
      "Every recruit says they want to win. At {school}, they actually expect it. That's what sold me.",
      "I looked at who's coming back and who's coming in. This team can win it all, and I want to be part of it.",
      "Championships are built in the offseason. I'm ready to get to work in {city}.",
      "I want a ring. {school} is the best place for me to earn one.",
      "My goal is simple: help {school} raise a trophy. I'm grateful for the opportunity.",
      "The {nick} play for titles, not bowl invitations. I want that pressure.",
      "I chose {school} because they're built to win now and built to keep winning.",
      "I want to be on the field when it matters most. With the {nick}, it always matters.",
      "A program that competes for the playoff every year is a program that makes you better. That's {school}.",
      "I'm here to win, and I'm here to help my teammates win. Go {nick}.",
    ],
    loose: [
      "We're winning a natty. Write it down.",
      "I didn't come to {school} to lose. Let's go get some rings!",
      "Trophy case better have room. The {nick} are coming.",
      "Y'all ain't ready. {school} is about to run the whole country.",
      "I'm tryna win it all, plain and simple. {nick} up!",
      "Bowl games are cool, but I want the big one. That's why I'm a {nick}.",
      "Confetti in January. That's the plan.",
      "Ask me again after we hoist the trophy.",
      "Everybody's gonna remember this class. We're gonna win a lot of games.",
      "I want to celebrate on the last day of the season. {school} is the spot.",
      "The {nick} are getting a dog. Championship or bust.",
      "I've seen the depth chart. We're loaded. Natty incoming.",
      "Winners go where winners are. See y'all in {city}.",
      "Ring count: zero. Ring count after {school}: we'll see. I'm thinking a few.",
    ],
  },
  home: {
    pro: [
      "I'm proud to represent our great state of {state} at {school}.",
      "My family can come to every home game. That meant everything in this decision.",
      "I grew up watching the {nick}. Staying home and playing for them is a dream come true.",
      "There's no place like home. I'm honored to stay close and play for {school}.",
      "My mom gets to see me play every Saturday. That's the best part of choosing {school}.",
      "I want to give back to the community that raised me, and {school} lets me do that.",
      "This decision was about family. {school} keeps me close to the people who matter most.",
      "{state} raised me. I'm going to make {state} proud.",
      "I didn't need to go far to find the right fit. It was right here in {state}.",
      "Being close to home gives me a support system I can lean on. I'm grateful to be a {nick}.",
      "Kids from my neighborhood dream about playing for {school}. Now I get to.",
      "The best talent in {state} should stay in {state}. I'm starting with me.",
      "I want my grandparents in the stands. {school} makes that possible.",
      "Home cooking, home crowd, home state. It just made sense.",
    ],
    loose: [
      "Keeping it in the state. {state} stand up!",
      "Mama said stay home, so I'm staying home. Go {nick}!",
      "Why leave? Best spot in the country is right here.",
      "Can't beat Sunday dinner at the house after a Saturday win.",
      "I'm a {state} kid through and through. Not going anywhere.",
      "Built in {state}, staying in {state}. Simple.",
      "The whole family's getting season tickets. Let's go!",
      "Hometown hero loading…",
      "Everybody back home is gonna be in the stands. I can't wait.",
      "Short drive, big plays. See y'all in {city}.",
      "My little brother's gonna be at every game yelling. Love that.",
      "I'd rather be a legend at home than a nobody somewhere else.",
    ],
  },
  pt: {
    pro: [
      "The coaches told me I can compete for a starting job right away. That's all I needed to hear.",
      "I want to earn my spot early, and {school} gives me that opportunity at {pos}.",
      "I'm not here to wait my turn. I'm here to compete from day one.",
      "Playing time matters to my development. {school} showed me a clear path to the field.",
      "I believe I can help this team as a freshman. The {nick} believe it too.",
      "The depth chart at {pos} is open, and I intend to win the job.",
      "I want to play, learn and grow on the field. {school} is the right place for that.",
      "Reps are everything. I'll get them at {school}.",
      "The staff was honest with me about where I fit. I appreciate that, and I'm ready to compete.",
      "I chose a place where I can make an impact right away. That's {school}.",
      "Every snap is a chance to get better. I want as many as I can earn.",
      "I'm coming in ready. The coaches know it, and soon everyone else will too.",
    ],
    loose: [
      "I'm starting. Day one. Trust me.",
      "Y'all gonna see me on the field week one. {nick} got a starter.",
      "Ain't nobody sitting me on the bench.",
      "Somebody at {pos} better watch their spot. I'm coming.",
      "I didn't pick {school} to hold a clipboard.",
      "Put me in, coach. I'm ready right now.",
      "Opening day, I'm out there. Bet.",
      "I saw the depth chart and smiled. Big opportunity.",
      "I'm here to play ball, not watch it.",
      "Give me the rock and get out the way.",
      "Freshman All-American. That's the goal. Starting now.",
    ],
  },
  prestige: {
    pro: [
      "{school} has a tradition like no other. I'm honored to become part of it.",
      "When you put on that helmet, you're representing generations of great players. I don't take that lightly.",
      "This program has produced legends. I want to be the next one.",
      "{school} is one of the premier programs in the country. It's a privilege to be here.",
      "The history, the fans, the stadium. There's nothing like {school}.",
      "I want to play for a program people respect. Everybody respects the {nick}.",
      "Great players have come through {city}. I want to add my name to that list.",
      "A program with this kind of name opens doors. I intend to walk through them.",
      "I'm proud to wear the colors of {school}. It's a big responsibility.",
      "The {nick} brand speaks for itself. I'm grateful for the opportunity.",
      "This is a blue-chip program with blue-chip expectations. I'm ready for them.",
      "My goal is to honor the players who came before me at {school}.",
    ],
    loose: [
      "It's {school}. Do I really need to explain?",
      "Big brand, big stage, big plays. Let's work.",
      "Everybody knows the {nick}. Now everybody's gonna know me.",
      "That helmet just hits different.",
      "Playing in front of all those fans? Sign me up.",
      "I've been wearing {school} gear since I was a kid. Now it's for real.",
      "Legends play here. I'm next up.",
      "Sundays come easier when you play for a school like this.",
      "When you say {school}, people listen. I like that.",
      "Biggest stage in college football. I'm built for it.",
      "The tradition is crazy. I'm just trying to add to it.",
    ],
  },
  conference: {
    pro: [
      "I want to play the best every week. This conference gives me that.",
      "Playing in this league prepares you for the next level. That mattered to me.",
      "The competition in this conference is as tough as it gets. That's what I wanted.",
      "Every Saturday is a big game here. I'm ready for that challenge.",
      "I want to be tested every week. {school}'s schedule does that.",
      "The best players in the country play in this league. I want to measure myself against them.",
      "Conference play here is like a playoff game every weekend. I can't wait.",
      "The road games, the rivalries, the atmosphere: this league has it all.",
      "To be the best, you have to beat the best. I'll get that chance at {school}.",
      "This conference sends players to the pros every year. I want to follow that path.",
    ],
    loose: [
      "Best conference in America. Not even close.",
      "Big games every week? Yeah, that's my type of schedule.",
      "No cupcakes. Just ball.",
      "I wanna see the best guys every Saturday. Bring 'em on.",
      "This league is football. Everything else is just practice.",
      "Every road game is a war. I love it already.",
      "Scouts watch this conference. I'm putting on a show.",
      "Toughest league, toughest kid. Perfect match.",
      "They said this league is too tough for freshmen. We'll see.",
    ],
  },
  academics: {
    pro: [
      "{school} gives me a world-class education and a chance to play at the highest level.",
      "Football ends for everyone someday. A degree from {school} lasts a lifetime.",
      "I want to be a student-athlete, with an emphasis on student. {school} supports that.",
      "My parents always told me education comes first. {school} lets me honor that.",
      "I plan to earn my degree and compete for championships. I can do both here.",
      "The academic support at {school} is outstanding. That was a major factor for me.",
      "I want to build a career beyond football. {school} prepares you for that.",
      "Choosing {school} was about the next forty years, not just the next four.",
      "The professors, the alumni network, the opportunities: {school} has it all.",
      "I'm interested in engineering, and {school} is one of the best places to study it.",
      "I want my diploma to mean something. A {school} degree does.",
      "My family is proud of the player I've become. They'll be prouder of the graduate.",
      "I'm excited to grow as a person and a scholar at {school}, not only as a {pos}.",
    ],
    loose: [
      "Gotta get that degree. Mama's orders.",
      "Smart school, good football. Best of both worlds.",
      "I'm gonna be a {pos} with a diploma. Big deal.",
      "Ball is life, but books are forever.",
      "Learning on Monday, balling on Saturday.",
      "The library here is nicer than my high school. I'm hyped.",
      "Plan B is a {school} degree. Plan A is the league. I win either way.",
      "Got that brain and that ball. {nick} getting both.",
      "My guidance counselor is going crazy right now. Love you, Ms. Johnson.",
    ],
  },
  nil: {
    pro: [
      "{school} made a strong commitment to me, and I intend to reward it on the field.",
      "The NIL opportunities in {city} are excellent. I'm grateful to the collective and the boosters.",
      "This decision allows me to take care of my family. That matters to me.",
      "I'm building a brand as well as a career. {school} gives me the platform to do both.",
      "The support from the {nick} community has been incredible. I'll work to earn every dollar.",
      "Business-wise, {school} made the most sense. Football-wise, it was a perfect fit too.",
      "I'm thankful to everyone who helped make this possible. Now it's time to perform.",
      "I've had conversations about partnerships here that excite me. More on that soon.",
      "A professional approach on and off the field: that's what {school} offered.",
      "My representation and I believe {school} was the right partner for my future.",
    ],
    loose: [
      "Contact my agent for NIL inquiries. I'm ready to make that money!",
      "Bag secured. Now let's ball.",
      "The {nick} boosters showed out. I see y'all!",
      "Got my mom a new car before my first practice. Let's go!",
      "Get paid, get rings. In that order? Maybe.",
      "Brands, hit my DMs.",
      "Money talks, and {school} was speaking my language.",
      "I'm a businessman who plays {pos}.",
      "Shout out the collective. Y'all are the real MVPs.",
      "Dealership in {city}, I'm ready for that commercial.",
      "Cashed out and locked in.",
      "They paid for the best, they got the best.",
    ],
  },
};

/**
 * 1994 dynasties (user, 2026-12-02: nothing in a 1994 dynasty that isn't of its time): lines that speak of a playoff,
 * a "brand" or today's slang are swapped for these (the same place in the list, so every other prospect keeps his line).
 */
const Q_1994: Record<string, string> = {
  "The {nick} play for titles, not bowl invitations. I want that pressure.": "The {nick} play for No. 1, not just for a bowl trip. I want that pressure.",
  "A program that competes for the playoff every year is a program that makes you better. That's {school}.": "A program that plays on New Year's Day every year is a program that makes you better. That's {school}.",
  "We're winning a natty. Write it down.": "We're finishing No. 1. Write it down.",
  "I'm tryna win it all, plain and simple. {nick} up!": "I want to win it all, plain and simple. Go {nick}!",
  "Bowl games are cool, but I want the big one. That's why I'm a {nick}.": "Any bowl is cool, but I want the one for No. 1. That's why I'm a {nick}.",
  "The {nick} are getting a dog. Championship or bust.": "The {nick} are getting a fighter. Championship or bust.",
  "I've seen the depth chart. We're loaded. Natty incoming.": "I've seen the depth chart. We're loaded. No. 1 is ours.",
  "Hometown hero loading…": "Hometown kid makes good. That's the story.",
  "Opening day, I'm out there. Bet.": "Opening day, I'm out there. Count on it.",
  "The {nick} brand speaks for itself. I'm grateful for the opportunity.": "The {nick} name speaks for itself. I'm grateful for the opportunity.",
  "Big brand, big stage, big plays. Let's work.": "Big name, big stage, big plays. Let's go.",
  "That helmet just hits different.": "Nothing looks better than that helmet.",
  "Conference play here is like a playoff game every weekend. I can't wait.": "Conference play here is like a bowl game every weekend. I can't wait.",
  "Ball is life, but books are forever.": "Football now, books forever.",
};
/** The lines swapped in a 1994 dynasty (for checks). */
export const quotes1994 = (): { from: string; to: string; found: boolean }[] => {
  const all = new Set(Object.values(Q).flatMap((t) => [...t.pro, ...t.loose]));
  return Object.entries(Q_1994).map(([from, to]) => ({ from, to, found: all.has(from) }));
};

const POS_WORDS: Record<string, string> = {
  QB: 'quarterback', HB: 'running back', FB: 'fullback', WR: 'receiver', TE: 'tight end', LT: 'tackle', RT: 'tackle', LG: 'guard', RG: 'guard', C: 'center',
  LE: 'defensive end', RE: 'defensive end', DT: 'defensive tackle', LOLB: 'linebacker', MLB: 'linebacker', ROLB: 'linebacker', CB: 'cornerback', FS: 'safety', SS: 'safety', K: 'kicker', P: 'punter',
};

/** His main interest: the pitch he weighs most. */
export const mainInterest = (w: Wants): QuoteKey => (Object.entries(w) as [QuoteKey, number][]).filter(([, v]) => typeof v === 'number').sort((a, b) => b[1] - a[1])[0][0];

/** How many quotes each interest has, for each tone (for checks). */
export const quoteCount = () => Object.values(Q).reduce((n, t) => n + t.pro.length + t.loose.length, 0);

/**
 * His quote: from his main interest's list, the professional list from Awareness 75 up, the loose one under 60, a
 * mix between; the same prospect always gets the same line.
 */
export function commitQuote(args: { id: number; wants: Wants; awareness: number; school: string; nick: string; city: string; state: string; pos: string; homeState: boolean; edition?: '2026' | '1994' }): string {
  let key = mainInterest(args.wants);
  const h = Math.abs(Math.imul(args.id ^ 0x9e3779b9, 0x85ebca6b) ^ (args.id >>> 7));
  const pro = args.awareness >= 75 || (args.awareness >= 60 && (h & 1) === 0);
  let list = Q[key][pro ? 'pro' : 'loose'];
  // "our great state of X" only when the school is in his state.
  if (key === 'home' && !args.homeState) list = list.filter((s) => !s.includes('{state}'));
  const picked = list[(h >>> 1) % list.length];
  const line = args.edition === '1994' ? Q_1994[picked] ?? picked : picked;
  return line.replaceAll('{school}', args.school).replaceAll('{nick}', args.nick).replaceAll('{city}', args.city)
    .replaceAll('{state}', args.state).replaceAll('{pos}', POS_WORDS[args.pos] ?? args.pos);
}
