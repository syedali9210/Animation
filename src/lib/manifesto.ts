/**
 * How I make an animation, as fourteen decisions in the order they're made. The dial on /keyframes reads them
 * clockwise from the top, and the page scrolls through them in the same order.
 */

export type Figure =
  /** A piece, running. */
  | { kind: "piece"; id: string; case?: string }
  /** The same piece twice: tuned, and with the numbers it usually ships with. */
  | { kind: "compare"; id: string }
  /** The chart that picks a curve, question by question. */
  | { kind: "chart" }
  /** The six curves side by side, at quarter speed. */
  | { kind: "race" }
  /** The numbers every piece is held to. */
  | { kind: "numbers" }
  /** A piece's checks, run against its badly tuned numbers. */
  | { kind: "lint"; id: string }
  /** The line of motion code a piece hands over. */
  | { kind: "code"; id: string };

export interface Entry {
  id: string;
  /** On the dial. A word or two. */
  label: string;
  title: string;
  body: string[];
  figure: Figure;
  /** Where the idea comes from, when it isn't mine. */
  from?: string;
  link?: { href: string; label: string };
}

export const ENTRIES: Entry[] = [
  {
    id: "moment",
    label: "A moment",
    title: "Start with one person in one moment",
    body: [
      "Every piece starts as a sentence about someone, never as a feature. You’ve dropped a title on the beat, and you can’t tell whether it landed. If I can’t write that sentence, there’s nothing to animate yet.",
      "The sentence comes from something I ran into. My portfolio film came back from the Director as one graphic, 41 seconds long: a pink bar on the timeline with a song under it. You could see every beat in the song and nothing in the bar. That bar became the Motion waveform.",
      "So the problem gets told first, and told properly. The answer only lands if the problem felt real.",
    ],
    figure: { kind: "piece", id: "waveform" },
  },
  {
    id: "missing",
    label: "What’s missing",
    title: "Build what isn’t there yet",
    body: [
      "Before I draw anything, I use the product, then read its changelog and its docs. If it already shipped, a remake proves nothing. Cardboard already has keyframe lanes, a beat grid and chat checkpoints, so none of those is the idea here.",
      "Cardboard also publishes ten problems it finds hard, and three pieces start from that list. Next cut is number five, guessing the next edit. Merge cuts is number ten, version control for film. Review an edit takes a question number ten asks out loud: what does a diff even look like for a timeline?",
      "The rest of the gaps show up where people work around the tool. Cardboard’s own guide tells you to change one thing per message, so you can tell which fix worked. When a guide has to teach a workaround, there’s a piece waiting to be made.",
    ],
    figure: { kind: "piece", id: "review" },
  },
  {
    id: "category",
    label: "The real ones",
    title: "Name the category, then study the real ones",
    body: [
      "A voice message, a payment, a command menu. I say what kind of thing it is before I look at anything, because the category decides who to learn from.",
      "Then I look at the apps people already use: Refero for the screens, 60fps.design for the motion, watched a frame at a time. For the voice message that was WhatsApp, Telegram and Instagram. For the payment it was Apple, Stripe and Family.",
      "Slowed down, they’re easy to compare: what moves first, how long it takes, whether it overshoots.",
    ],
    figure: { kind: "piece", id: "voice" },
  },
  {
    id: "market",
    label: "The best ones",
    title: "Keep what the best agree on",
    body: [
      "Side by side, the best apps in a category agree on more than you’d expect. WhatsApp, Telegram and Instagram agree on nearly everything about a voice message. That part is settled, and changing it would only make people learn it again.",
      "The work goes where they disagree, or say nothing. For the voice message that was where cancel is, whether it sent, and what to do when you can’t listen. For the payment, Apple, Stripe and Family showed that the boring version is mostly right. It only needed the film.",
      "The bar is theirs, not mine. If I can’t say in one sentence what mine does that theirs doesn’t, I use theirs.",
    ],
    figure: { kind: "piece", id: "payment" },
  },
  {
    id: "meaning",
    label: "Does it mean anything?",
    title: "Every motion answers a question",
    body: [
      "A motion earns its time when it answers something you’d otherwise wonder. Did it hear me? Where did that come from? Is this the same thing, changed? Is it still working?",
      "The press answers the first one in 80 milliseconds. New toasts come up from the bottom edge and older ones step back, so you can see which is newest. The toaster hides its swap at 90 degrees, edge on, so the card and the toast read as one thing turning over. The agent writes what it’s doing where a spinner would go.",
      "If a motion answers none of them, it’s decoration, and it goes. Cashback started as a reward screen of its own. It looked good, and it had nothing to do with the payment you’d just made, so I took it out.",
    ],
    figure: { kind: "piece", id: "thinking" },
  },
  {
    id: "curve",
    label: "The chart",
    title: "Five questions pick the curve",
    body: [
      "Every curve on this site comes out of the same chart, asked in the same order. Is it needed? Needed means it answers one of those questions, and it isn’t something you do a hundred times a day. The command menu is there on the next frame and only fades on its way out.",
      "Does it have a fixed start and end? If a finger or a key can change where it ends up, it doesn’t, and that’s a spring. Does it stand for time, like a playhead? Then it’s linear.",
      "Everything else eases. One thing turning into another eases in and out. Something arriving eases out. Something leaving eases in.",
      "The order matters. The spring question comes before any ease, because a hand can catch a spring halfway, and nobody can catch a fixed curve.",
    ],
    figure: { kind: "chart" },
    from: "The Illusion of Life, 1981, where Disney’s animators called it slow in and slow out.",
  },
  {
    id: "eye",
    label: "By eye",
    title: "Read the curve by its shape",
    body: [
      "Drawn as distance over time, every curve has a shape you can read. Ease out climbs steeply, then flattens. The thing is nearly there in the first third and spends the rest settling, which is why an arrival feels quick even at 300 milliseconds.",
      "Ease in is the same shape backwards. It barely moves, then goes. That suits an exit, because nobody watches something leave. On an entrance it’s wrong: the first frames, where your eye lands, show almost nothing.",
      "Ease in and out is slow at both ends, so the start and the finish both get looked at. Linear has no shape, and only time moves like that. A spring has no length set in advance. It takes the speed it’s given and settles when it settles.",
      "So every curve gets watched at quarter speed, next to the others, before it ships. The dots under each line are where it is at every tenth of the time.",
    ],
    figure: { kind: "race" },
  },
  {
    id: "numbers",
    label: "In numbers",
    title: "Then write it down in numbers",
    body: [
      "“Snappy” means something different to everyone. “A press answers in under 150 milliseconds, a small change settles in under 260, and nothing you start takes longer than 300” means one thing, and anyone can check it.",
      "The three eases are the same on every piece. An exit always gets less time than its entrance.",
      "A spring gets two numbers: how long it takes to get there, and how much it bounces. The press lets go in 0.3 seconds with a damping of 0.6. The toggle gets 0.35 and 0.8, because a switch that wobbles looks undecided. Bounce is for something a gesture threw, or a character with a personality. Anything that tells you a state gets none.",
    ],
    figure: { kind: "numbers" },
    from: "the Doherty threshold, 1982: answer within 400 milliseconds and people keep working instead of waiting.",
  },
  {
    id: "interrupt",
    label: "Interruptible",
    title: "You can change your mind halfway",
    body: [
      "A drawer you grab while it’s closing should follow your finger, not finish closing first. So anything you touch runs on a spring. It starts from wherever it is, keeps the speed you gave it, and turns round without a jolt.",
      "Swipe to dismiss works out where your throw would land and decides on that one number. The usual test, far enough or fast enough, has a dead zone: a medium drag at a medium speed does nothing.",
      "Nothing locks you out while it moves. Having to wait for an animation is a bug.",
    ],
    figure: { kind: "piece", id: "swipe" },
    from: "Designing Fluid Interfaces, Apple, 2018, and the iPhone’s rubber-band lists, 2007.",
  },
  {
    id: "compare",
    label: "Badly tuned",
    title: "Build the badly tuned one next to it",
    body: [
      "Every piece carries a second set of numbers, the kind it usually ships with. Badly tuned, the press waits for you to let go, then sinks to 86 percent over 300 milliseconds. Tuned, it gives three percent in 80, the moment your finger lands.",
      "Side by side, you feel the difference before anyone explains it. Press V on any piece to see both.",
      "It keeps me honest, too. If the two feel the same, the tuning didn’t matter, and the piece doesn’t belong here.",
    ],
    figure: { kind: "compare", id: "press" },
  },
  {
    id: "cases",
    label: "Edge cases",
    title: "Design the edge cases as real states",
    body: [
      "Your bank doesn’t answer. You try to pay twice. It’s too dark to scan. These aren’t errors to patch at the end. They’re states, and they get the same care as the one in the screenshot.",
      "Scan and pay has six of them, and so does the Motion waveform. Each one is listed under Edge cases on the piece’s Why page, where you can play it.",
      "An edge case gets a curve like anything else. A bank saying no to a coffee isn’t an emergency, so a failed payment goes flat like a drink, without a red cross or a shake.",
    ],
    figure: { kind: "piece", id: "clink", case: "no" },
  },
  {
    id: "checks",
    label: "Checked twice",
    title: "Check it twice: by rule, then by hand",
    body: [
      "First by rule. There are six written rules, and every piece is checked against the ones that apply to it. Give the command menu an entrance and it tells you so in a sentence: you’ll open it a hundred times today, and every one of them waits.",
      "The agent gets the same list, so what it makes gets checked the same way. Code has linters. This is one for motion.",
      "Then by hand, because a rule can pass and the thing can still feel off. Every piece plays at quarter speed and steps a frame at a time with the comma and period keys. Then it gets watched once more with Reduce Motion on, and used once with only a keyboard.",
    ],
    figure: { kind: "lint", id: "command" },
    link: { href: "/rules", label: "Read the six rules" },
  },
  {
    id: "code",
    label: "Shipped as code",
    title: "Hand over code, not a recording",
    body: [
      "Every piece comes with its code, in React, React Native or SwiftUI, carrying the numbers you tuned. A recording shows how something should feel. Code is how it actually ships.",
      "It listens to Reduce Motion, too. Movement becomes a fade shorter than 200 milliseconds, and anything that loops holds still.",
    ],
    figure: { kind: "code", id: "toggle" },
    from: "Reduce Motion, the setting iOS 7 added in 2013.",
  },
  {
    id: "number",
    label: "One number",
    title: "Name the number it should move",
    body: [
      "A piece is finished when I can say what it’s for and how I’d know it worked: fewer undos after an edit, more suggestions taken, less time between a change and a decision.",
      "The number is named before it ships, not found afterwards. If nobody would notice the piece was gone, it doesn’t ship.",
    ],
    figure: { kind: "piece", id: "nextcut" },
  },
];

/** Where the ideas come from, in the margin. Only legible once you're close. Degrees are from the entry they sit by. */
export const NOTES: { by: string; at: number; label: string; year: string }[] = [
  { by: "curve", at: 11, label: "The Illusion of Life", year: "1981" },
  { by: "numbers", at: 11, label: "Doherty threshold", year: "1982" },
  { by: "interrupt", at: -11, label: "Rubber banding", year: "2007" },
  { by: "interrupt", at: 11, label: "Fluid interfaces", year: "2018" },
  { by: "code", at: 11, label: "Reduce Motion", year: "2013" },
];

/** How many there are, the way a sentence says it. */
export const COUNT = "Fourteen";

export const entryById = (id: string) => ENTRIES.find((e) => e.id === id);
