import { cash, failed, glasses, pay } from "./clinkswift";
import { damping, noBounce, num, response, springLines, springy } from "./helpers";
import type { Check, NumberParam, SelectParam, Spec } from "./types";

/*
 * One payments app, in four pieces. It's called Clink.
 *
 * It's nearly all black, with one light on. Orange is ready, green is paid, red is not paid, and nothing else is a color.
 * Whatever you have to do next, you do it to a bottle cap.
 */

const edge: SelectParam = {
  key: "case", label: "Edge cases", type: "select", tuned: "usual", villain: "usual",
  note: "What it does when the payment doesn’t go to plan.",
  options: [
    { value: "usual", label: "Everything works" },
    { value: "silent", label: "Your bank doesn’t answer" },
    { value: "twice", label: "You try to pay again" },
    { value: "no", label: "Your bank says no" },
    { value: "short", label: "There isn’t enough money" },
    { value: "early", label: "You change your mind" },
    { value: "dark", label: "It’s too dark to scan" },
  ],
};

const bank = (tuned: string, note: string): SelectParam => ({
  key: "bank", label: "Bank says", type: "select",
  options: [{ value: "yes", label: "Yes" }, { value: "second", label: "No, then yes" }, { value: "no", label: "No" }],
  tuned, villain: tuned, note,
});
const wait = (note: string) => num("wait", "Bank takes", [0.1, 4, 0.1], { tuned: 1, villain: 4, unit: "s", note });
const balance = (note: string) => num("balance", "In your account", [0, 20000, 10], { tuned: 1840, villain: 1840, unit: "₹", note });
const back = (note: string) => num("back", "Cashback", [1, 999, 1], { tuned: 12, villain: 12, unit: "₹", note });
const commit = num("commit", "Point of no return", [0.5, 1, 0.01], { tuned: 0.82, villain: 0.5, role: "amount", note: "How far along counts as a yes. A quick flick gets there too, but a slip never should." });
const spin = num("spin", "Turns a second", [0.5, 4, 0.1], { tuned: 1.5, villain: 4, role: "speed", note: "Quick enough to look busy. Any faster and you can’t follow it, so the tick looks like a cut." });
const spring = (a: string, b: string): [NumberParam, NumberParam] => [response({ tuned: 0.46, villain: 1, note: a }), damping({ tuned: 0.72, villain: 0.35, note: b })];

const percent = (n: number) => `${Math.round(n * 100)}%`;
const onPurpose: Check = { rule: "interrupt", key: "commit", ok: (v) => v.commit >= 0.7, say: (v) => `It pays at ${percent(v.commit)} of the way. That’s close enough to do by accident.` };
const unhurried: Check = { rule: "ease", key: "spin", ok: (v) => v.spin <= 2.5, say: (v) => `${v.spin} turns a second is too fast to follow, so you don’t see it become a tick.` };

export const clink: Spec = {
  id: "clink",
  name: "Scan and pay",
  shelf: "Payments",
  tagline: "One bottle cap does the whole payment",
  params: [
    edge,
    bank("yes", "The one part you can’t design. Try all three."),
    num("look", "Finds it in", [0.2, 2, 0.1], { tuned: 1, villain: 2, unit: "s", note: "Long enough to see that it’s looking. Any longer and people start moving the phone around." }),
    wait("However long it takes, the cap keeps turning. Try four."),
    balance("Type more than this and it won’t let you slide."),
    back("What’s printed under the cap."),
    commit,
    spin,
    ...spring("How it jumps out of the groove. It’s quick, because you’ve already decided.", "A little bounce, because you threw it. Not much, because it’s your money."),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Leap" },
  line: springLines("swiftui"),
  code: { swiftui: pay },
  explainer: {
    what: "It covers the camera, so you tap it to scan. You slide it to pay. It spins while your bank decides, lands as a tick, and your cashback is printed on the back.",
    villain: "Badly tuned, it takes two seconds to spot a code that fills the screen. It counts half a slide as a yes, which is how people pay by accident. Then the cap spins too fast to follow and wobbles when it lands, so you can’t tell when it’s finished.",
    why: [
      { title: "The cashback is on the back of the cap", body: "The usual way is a tick, and then another screen with a scratch card on it. But you’re already looking at the cap you paid with. So you turn it over, and the money’s printed underneath. You never leave the screen, and you can see where it came from." },
      { title: "It’s the same cap the whole way", body: "There’s one thing to do at each step, and you always do it to the cap. It’s the scan button, then the slider, then the spinner, then the tick. You don’t have to look for a new button every time the screen changes." },
      { title: "You can see where things come from", body: "The cap’s covering the camera, so scanning starts with taking it off. The camera shrinks into the shop’s picture, so you know whose code it was. Green spreads out from the cap, because that’s what paid. And when you’ve won something, the cap flies to your total, and the total only goes up once it gets there." },
      { title: "How I picked the motion", body: "While you’re sliding, the cap stays under your thumb with no delay at all, and it rolls, because round things do. The wait for the bank is the part I can’t make shorter, so the cap keeps turning and the screen says who you’re paying. When the answer comes it doesn’t stop and start again. It finishes the turn it’s on, and the tick is printed while it’s facing away." },
      { title: "You slide to pay", body: "It’s easy to tap something by accident, and this is money. So you have to slide the cap most of the way, and even at the far end you can still slide it back. If you’re in a hurry, a quick flick counts." },
      { title: "There are only three colors", body: "Orange is ready, green is paid and red is not paid. Nothing else on the screen has a color. So when you turn your phone round to show the person at the counter, they know before they’ve read anything." },
    ],
    cases: [
      { id: "silent", title: "Your bank doesn’t answer", body: "This is the worst one, because nobody knows if your money’s gone, the app included. So it says that. There’s no Try again, because the first payment might still go through and then you’ve paid twice. You can put it away, and the cap goes up into the island and keeps turning until your bank answers." },
      { id: "twice", title: "You try to pay again", body: "Whoever’s at the counter says it hasn’t come through, so you scan it again. Before you’ve typed anything, it tells you the first one’s still on its way. It doesn’t stop you, because you might have bought two coffees. But the slider says “again”." },
      { id: "no", title: "Your bank says no", body: "The cap drops and goes flat. The first thing it tells you is that your money never left, with your balance to prove it. Trying again is one tap, because it already knows who you’re paying, how much, and that it’s you." },
      { id: "short", title: "There isn’t enough money", body: "You find out while you’re typing, and not after you’ve paid. The light goes red, it says how much you’re short by, and the cap won’t slide. Take a number off and it’s fine again." },
      { id: "early", title: "You change your mind", body: "Let go half way and it rolls back. You can even go right to the end, see “Let go to pay”, and slide it back again. Nothing’s paid until you lift your finger." },
      { id: "dark", title: "It’s too dark to scan", body: "A lot of the places you pay are dark: a bar, a cab, a stall at night. If it can’t see anything after a second it tells you why, and there’s a light next to the close button." },
    ],
    alsoCases: "And the small ones. Paste “₹1,200” and it knows what you mean. Tap the slider, and it shows you that it slides. Your cashback’s in your account before you turn the cap over, so closing the app doesn’t lose it. On a keyboard, Enter pays. And if you’ve turned motion down, things fade from place to place.",
    beats: [
      { at: "Tap the cap", what: "It dents under your thumb, then comes off the camera.", how: "dent 0.1 s · leaves at 900 pt/s · spring 0.6, 1" },
      { at: "1 s later", what: "The camera’s found the code, and it says whose it is.", how: "spring 0.34, 0.62" },
      { at: "0.8 s later", what: "The camera shrinks into their picture. The cap rolls in to where your thumb is.", how: "picture 0.5, 0.86 · cap 0.52, 0.86" },
      { at: "Type", what: "Each number comes from the side its key is on. The more you spend, the lower the light.", how: "numbers 0.32, 0.66 · light 0.5, 1" },
      { at: "Slide", what: "It stays under your finger, and rolls twice round on the way.", how: "1:1 · 254 pt is 720°" },
      { at: "Let go", what: "It pays if it was going to get there. Otherwise it rolls back.", how: "82%, counting speed · back 0.52, 0.86" },
      { at: "0.14 s later", what: "Face ID opens out of the island.", how: "spring 0.4, 0.74" },
      { at: "0.98 s later", what: "It’s you, so the cap jumps out of the groove and starts to turn.", how: "up at 700 pt/s · spring 0.58, 0.72 · 1.5 turns/s" },
      { at: "Bank says yes", what: "It finishes its turn, at whatever speed it was going. The tick’s printed while it’s facing away.", how: "spring 0.62, 0.8" },
      { at: "It lands", what: "Green spreads out from the cap until it’s everywhere. The words and the sound are on the same frame.", how: "1.05 s · 1 − (1 − t)^2.4" },
    ],
    how: "The cap isn’t a picture. A shader works out its shape for every pixel, with the twenty-one crimps a real one has, so it catches the light whichever way it’s turned. Everything that moves it is a spring, so whatever you do next starts from where it is, at the speed it’s going. When the bank answers, the spin isn’t cut off. It’s told where to stop. In SwiftUI it’s one view with a few places to be, and matchedGeometryEffect takes it from one to the next.",
    behind: "I was drinking a soda from one of those old glass bottles, and it hit me: why not a payment screen? Everybody knows what a bottle cap does. You take it off to get at what’s inside, and sometimes there’s a prize printed underneath. That’s a whole payment already. The look owes a lot to POP, a UPI app that isn’t afraid of one loud color.",
  },
  rules: ["spring", "interrupt", "no-bounce", "fast", "reduced"],
  checks: [
    onPurpose,
    { rule: "fast", key: "look", ok: (v) => v.look <= 1.4, say: (v) => `It takes ${v.look} s to find the code. People start moving the phone around.` },
    unhurried,
    springy(0.6),
    noBounce("the cap’s still wobbling when it should look finished"),
  ],
  tryIt: ["bank", "wait"],
};

export const cashback: Spec = {
  id: "cashback",
  name: "Cashback",
  shelf: "Payments",
  tagline: "Flick the cap over to see what you won",
  params: [
    back("What’s printed on the other side."),
    num("turns", "Most turns", [1, 6, 1], { tuned: 4, villain: 1, role: "amount", note: "How many times it goes round if you flick it hard. A tap gets two." }),
    ...spring("How it gets to the middle of the screen.", "A little bounce, so it lands like something with weight."),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Cap" },
  line: springLines("swiftui"),
  code: { swiftui: cash },
  explainer: {
    what: "You’ve paid, so there’s cashback under the cap. Flick it and it goes up like a coin, and when it lands, your money’s printed on the back.",
    villain: "Badly tuned, it wobbles on its way to the middle, and then turns over once however hard you flick it. It’s the same twelve rupees, but it doesn’t feel like you did anything.",
    why: [
      { title: "You don’t change screens", body: "This is where most apps take you to a rewards page. But you’ve just paid with this cap, and it’s still in front of you. So the cashback is on the back of it. You stay where you are, and you can see where the money came from." },
      { title: "You can see where it goes", body: "When you’re done, the cap flies up to the total in the corner, and the total only changes when the cap gets there. So you know that it’s been added, and you know where to look for it next time." },
      { title: "You turn it over yourself", body: "If it turned over on its own, it’d be one more thing to sit through. You flick it, and it goes as high as you flicked it. A tap works as well, and so does Enter." },
      { title: "You can’t spoil it", body: "The second before you find out is the good part, and it’s easy to ruin. So the number isn’t on the cap until the last half turn. There’s nothing to read on the way up." },
      { title: "You always get something", body: "It never says “better luck next time”. And it’s in your account before you flick anything, so you can close the app half way through and you’ve still got it." },
    ],
    beats: [
      { at: "Look under the cap", what: "Green goes back to orange, the lights go down, and the cap comes to the middle.", how: "1.05 s · lights 0.8, 1 · cap 0.5, 0.72" },
      { at: "Pull it", what: "It gives a little, as if it were stuck on.", how: "55% of your finger, then less and less" },
      { at: "Flick it", what: "Up it goes. How hard you flicked it decides how high, how long, and how many times round.", how: "over 260 pt/s · 96 to 168 pt · 0.5 s, and 0.16 s a turn" },
      { at: "The last half turn", what: "The number’s printed, on the side you can’t see.", how: "144° before it lands" },
      { at: "It lands", what: "The rays, the splash and the sound are all on the same frame.", how: "cap 0.4, 0.36 · rays 0.5, 1 · 64 drops at 820 pt/s" },
      { at: "Cheers", what: "It flies to your total, which goes up when it gets there.", how: "0.62 s, over 70 pt · number 0.6, 1" },
    ],
    how: "The whole flight is one number, going from nought to one at a steady speed. How high the cap is comes from a parabola of that, and how far it’s turned is a straight line, which is how a real coin moves. In SwiftUI it’s a view marked @Animatable, so one linear animation does all of it, and the only thing left to work out is which side you’re looking at.",
    behind: "The first version was a reward screen of its own. It looked good, and it had nothing to do with the payment you’d just made, so I took it out. Some bottle caps have a prize printed inside, and the cap was already on the screen.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "spring", key: "turns", ok: (v) => v.turns >= 3, say: (v) => `It goes round ${v.turns === 1 ? "once" : "twice"} at most. A hard flick should look like one.` },
    springy(0.6),
    noBounce("the cap wobbles into place"),
  ],
  tryIt: ["back", "turns"],
};

export const declined: Spec = {
  id: "declined",
  name: "Payment failed",
  shelf: "Payments",
  tagline: "It tells you where your money is",
  params: [
    bank("second", "No the first time and yes the second, so you get to see both."),
    wait("How long before it says no."),
    balance("What it shows you, to prove it’s all still there."),
    commit,
    spin,
    ...spring("How it gets up again.", "Hardly any. This isn’t the time to bounce."),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Leap" },
  line: springLines("swiftui"),
  code: { swiftui: failed },
  explainer: {
    what: "Your bank said no. The cap drops and loses its color, and the bubbles stop. Then it tells you what you want to know first, which is that your money never left.",
    villain: "Badly tuned, it spins too fast to follow for four seconds, to tell you no. Then it bounces, as if that were good news.",
    why: [
      { title: "Where’s my money?", body: "That’s the first thing anybody wants to know, so it’s answered first. You haven’t paid, it never left, and here’s your balance. The button comes after that." },
      { title: "It isn’t your fault", body: "So nothing shakes at you, and there’s no big cross. Those are for getting something wrong, and you didn’t. It’s the cap that falls over." },
      { title: "The words say it", body: "Red is how most apps say no. But a study at the University of Kansas found that seeing a loss in red leaves people gloomy for longer, and that it does nothing at all if you’re color-blind. So the red’s dark, it stays behind, and it says “Not paid” in white." },
      { title: "One tap to try again", body: "It knows who you’re paying, how much, and that it’s you. So you don’t have to type it, slide it or look at it again. The cap gets up and has another go." },
      { title: "It’s only for a real no", body: "If your bank hasn’t answered, the money might still go, so trying again could mean paying twice. That needs a different screen, with no Try again on it. It’s in Scan and pay." },
    ],
    beats: [
      { at: "Bank says no", what: "It jumps a little, and then it’s just gravity.", how: "up at 520 pt/s · 2,900 pt/s² down" },
      { at: "0.44 s later", what: "It hits the floor, bends, and loses its color. The bubbles stop. Red spreads out from where it fell.", how: "bend 0.24, 0.5 · 1.05 s · 1 − (1 − t)^2.4" },
      { at: "Straight after", what: "It bounces twice and goes round on its rim, lower and faster, until it’s down.", how: "keeps 34% · 2 turns a second, then 5" },
      { at: "Meanwhile", what: "“Not paid”, then why, then your balance, then the button.", how: "spring 0.5, 1" },
      { at: "Try again", what: "Orange comes back, the cap gets up, and it’s turning again before you’ve moved your thumb.", how: "0.12 s · spring 0.58, 0.72" },
    ],
    how: "The fall isn’t an animation. It’s a speed, with gravity added to it on every frame, and it keeps a third of that when it hits something. Then it does what a real one does when it settles: the flatter it gets, the faster it goes round. The color only changes on the frame it lands, so you can see what did it. SwiftUI hasn’t got gravity, but speeding up is only a curve, and there’s one that’s exactly right.",
    behind: "The usual way is a red cross and a shake, and that feels like something’s gone badly wrong. Nothing has. A bank said no to a coffee. So I wanted it to be a little sad and not at all scary, and a drink that’s gone flat is about right.",
  },
  rules: ["spring", "interrupt", "no-bounce", "reduced"],
  checks: [onPurpose, unhurried, springy(0.6), noBounce("it bounces, as if that were good news")],
  tryIt: ["bank", "wait"],
};

export const split: Spec = {
  id: "split",
  name: "Split the bill",
  shelf: "Payments",
  tagline: "Everyone’s share is a glass. Pour it out",
  params: [
    num("bill", "It came to", [100, 20000, 50], { tuned: 2600, villain: 2600, unit: "₹", note: "Or tap the number on the phone, and type it in." }),
    num("wait", "They take", [0.2, 3, 0.1], { tuned: 1, villain: 3, unit: "s", note: "How long before the first one pays. The last one’s always slower." }),
    num("gap", "Between clinks", [0.08, 0.6, 0.01], { tuned: 0.17, villain: 0.6, unit: "s", role: "stagger", note: "One after another, so you can hear how many there were." }),
    num("slosh", "Slosh damping", [0.04, 1, 0.01], { tuned: 0.14, villain: 1, role: "damping", note: "Hardly any, so it carries on after you’ve stopped, the way a drink does." }),
    response({ tuned: 0.5, villain: 1.1, note: "How long the other glasses take to catch up." }),
    damping({ tuned: 0.74, villain: 0.35, note: "They settle, so you can read what’s in them." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Pour" },
  line: springLines("swiftui"),
  code: { swiftui: glasses },
  explainer: {
    what: "You paid for dinner, so now everyone owes you. Each glass is somebody’s share. If one of them only had water, pour some of theirs out, and it goes into everyone else’s. Then ask. Each glass turns green as they pay, and when they all have, they clink.",
    villain: "Badly tuned, the drinks don’t slosh, the levels bounce, and the clinks are so far apart that you’ve looked away before the last one.",
    why: [
      { title: "You can see who had what", body: "A list of numbers has to be read. Four glasses you can see from across the table. If it looks fair, it’s fair, and nobody’s had to do any sums." },
      { title: "It always adds up", body: "What you pour out of one glass goes into the others, so you can’t get it wrong, and nothing has to tell you that you’re ₹40 out. If you’ve already set somebody’s share, it stays where you put it. The odd rupee’s yours." },
      { title: "Nobody goes red", body: "Asking your friends for money is awkward. So the app does the asking, and it’s polite about it. You’re green if you’ve paid, and orange if you haven’t yet. There’s no such thing as overdue." },
      { title: "The clink’s the receipt", body: "It only happens when everybody’s paid. So you can ask, put your phone face down, and get on with dinner. You’ll hear it: one for each pair of glasses, each a little higher than the last." },
    ],
    beats: [
      { at: "Drag a glass", what: "The soda stays with your finger, and the rest fill up to make room for it.", how: "1:1 · others 0.65, 0.74" },
      { at: "Stop", what: "The soda keeps going for a while.", how: "spring 0.44, 0.14" },
      { at: "Ask", what: "Yours goes green at once, because you’ve paid. Then theirs do, quickest first.", how: "1.1 s each, eased both ends" },
      { at: "They’ve all paid", what: "Everybody’s glass goes up.", how: "22 pt · spring 0.4, 0.7" },
      { at: "0.46 s later", what: "They clink down the line, rim to rim. Each leans over, and steps back to make room.", how: "0.17 s apart · 6° · there 0.17, 1 · back 0.5, 0.4" },
      { at: "The last clink", what: "Green, everywhere, from the place where it happened.", how: "1.05 s · 1 − (1 − t)^2.4" },
    ],
    how: "All the glasses are one shader. Soda soaks up light, so the deeper you’re looking through it, the darker it gets, and that’s why it looks like a drink and not like paint. How full a glass is isn’t quite how much they owe: the more there is in it, the harder it is to get any more in. So it never gets to the top, however big the bill.",
    behind: "There was one of these before, where the bill was a piece of paper and you tore it up. It was clever, and you had to think about it. You don’t have to think to see whose glass is fullest.",
  },
  rules: ["spring", "interrupt", "no-bounce", "reduced"],
  checks: [
    { rule: "spring", key: "slosh", ok: (v) => v.slosh <= 0.4, say: (v) => `Slosh damping is ${v.slosh}, so it stops dead. A drink would carry on.` },
    { rule: "ease", key: "gap", ok: (v) => v.gap >= 0.12 && v.gap <= 0.3, say: (v) => (v.gap < 0.12 ? "They nearly all clink at once, so you can’t hear how many there were." : `There’s ${v.gap} s between clinks. You’ve looked away before the last one.`) },
    springy(0.6),
    noBounce("the levels wobble, and nobody can tell what they owe"),
  ],
  tryIt: ["slosh", "wait"],
};
