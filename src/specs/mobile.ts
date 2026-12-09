import { dedent } from "./code";
import { damping, noBounce, num, response, springLines, springy } from "./helpers";
import { addToCart, signIn, voice } from "./mobileswift";
import type { SelectParam, Spec } from "./types";

/*
 * Screens every phone has an app for. Each one starts from what the real apps in its category agree on, and only adds
 * something where they all leave you guessing.
 */

const cases = (note: string, options: [value: string, label: string][]): SelectParam => ({
  key: "case", label: "Edge cases", type: "select", tuned: "usual", villain: "usual", note,
  options: options.map(([value, label]) => ({ value, label })),
});

export const signin: Spec = {
  id: "signin",
  name: "Sign in",
  shelf: "Mobile",
  tagline: "The code they text you, in one tap",
  params: [
    cases("What it does when you can’t just tap the code.", [
      ["usual", "Everything works"],
      ["wrong", "You get it wrong"],
      ["locked", "You run out of tries"],
      ["old", "The code’s too old"],
      ["lost", "The text never comes"],
      ["number", "You gave the wrong number"],
    ]),
    num("think", "Takes to check", [0.2, 4, 0.1], { tuned: 0.8, villain: 3.6, unit: "s", role: "duration", note: "However long your server takes. The light along the boxes covers about a second. After that it says “Checking”." }),
    num("gap", "Between figures", [0, 0.2, 0.005], { tuned: 0.045, villain: 0.18, unit: "s", role: "stagger", note: "Enough to see six of them go, and not enough to count." }),
    num("rattle", "Shake", [0, 3, 0.1], { tuned: 1, villain: 3, role: "amount", note: "How hard it says no. Once is plenty." }),
    response({ tuned: 0.34, villain: 0.9, note: "How the ring gets to the next box. It’s quick, because you’ve already pressed the next key." }),
    damping({ tuned: 0.8, villain: 0.35, note: "Hardly any bounce. You’re reading a number." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Ring" },
  line: springLines("swiftui"),
  code: { swiftui: signIn },
  explainer: {
    what: "The text comes in, the code turns up above the keys, and you tap it. The six figures fly up into the boxes, it checks them by itself, and the boxes become the tick.",
    villain: "The bad version takes nearly four seconds to check, so you start to think you got it wrong. The figures arrive slowly enough to count. And when it is wrong, it shakes so hard you can’t see what you typed.",
    why: [
      { title: "You shouldn’t have to type it", body: "Your phone already has the code, because it just got the text. So it’s offered above the keys, and one tap puts it in. The figures fly from the button you pressed to the boxes, so you can see it’s the same code and where it went." },
      { title: "It looks like six boxes, but it’s one", body: "Six real boxes break the simple things. Paste only fills the first one, and delete gets stuck between them. So the boxes are only drawn. Underneath there’s one text field, which is why pasting, deleting and VoiceOver all work, and why the phone knows to offer you the code." },
      { title: "There’s no button at the end", body: "Once the sixth figure’s in, there’s only one thing you could want next. So it checks by itself. A light runs along the boxes while it does, because you’ve stopped typing and something has to show that it hasn’t." },
      { title: "The boxes turn into the tick", body: "I could have put up a new screen to say you’re in. Instead the six boxes close up, go green and become the tick. It’s the thing you were already looking at, so you can see that what you typed is what let you in." },
      { title: "How I picked the motion", body: "People type a code in about two seconds, so the ring is on a fast spring and it can always be interrupted. It never holds you up. The shake is the only thing that wobbles, and it only means no. Everything else settles straight away, because there’s always something to read next." },
    ],
    cases: [
      { id: "wrong", title: "You get it wrong", body: "It’s usually two figures the wrong way round. The boxes go red, and it tells you how many tries are left while you still have some. Then it empties itself, so you don’t have to press delete six times. The code’s still there above the keys." },
      { id: "locked", title: "You run out of tries", body: "It has to stop at some point, or anyone could guess their way in. But it doesn’t have to be a dead end. It tells you how long to wait, counts down, and sends the new code by itself." },
      { id: "old", title: "The code’s too old", body: "You went to do something else and the code ran out. You typed it right, so nothing goes red and it doesn’t use up a try. By the time you’ve read why, the new one’s already on its way." },
      { id: "lost", title: "The text never comes", body: "When a text doesn’t arrive, sending another one the same way often doesn’t either. So after the wait there are two buttons, and one of them goes over the internet. Your iPhone can’t offer you that one, so this time you type it." },
      { id: "number", title: "You gave the wrong number", body: "Nothing’s going to arrive, and the app has no way to know. All it can do is show you where it sent it, with Change next to it. The six boxes close up into one, and the number you typed is still there. You only fix the end." },
    ],
    alsoCases: "Smaller ones: paste a whole sentence with a code in it, and it only takes the figures. Start typing after it’s said no, and it empties first. You can’t press Text me again twice, because it counts down in between. VoiceOver reads the code out when it arrives. And with reduced motion, nothing flies or shakes.",
    beats: [
      { at: "0.9 s in", what: "The text drops down, and the code turns up above the keys.", how: "spring 0.5, 0.82" },
      { at: "Tap the code", what: "Six figures fly up to the boxes, growing as they go.", how: "0.045 s apart · spring 0.41, 0.92 · 62% to 100%" },
      { at: "Or type it", what: "Each figure comes up into its box, and the ring slides along to the next.", how: "7 pt · spring 0.24, 0.74 · ring 0.26, 0.8" },
      { at: "The sixth one", what: "It checks itself. A light goes along the boxes.", how: "0.35 s, then however long it takes" },
      { at: "If it’s wrong", what: "The boxes go red and shake, then empty from the right.", how: "420 pt/s · spring 0.16, 0.24 · 0.04 s apart" },
      { at: "If it’s right", what: "The boxes close up and go green.", how: "spring 0.34, 0.8" },
      { at: "0.26 s later", what: "They shrink into a circle, and the tick is drawn.", how: "270 × 58 to 76 × 76 pt · spring 0.43, 0.8 · tick 0.32 s" },
    ],
    how: "There’s one real text field, lying over the boxes where you can’t see it. It’s marked as a one-time code, and that’s all the phone needs to offer it to you. Every figure is on its own spring, so you can type faster than they move. Nothing waits for an animation to finish.",
    behind: "The advice on these is nearly always the same: one field, let people paste, and don’t make them press a button at the end. So that part isn’t mine. What I added is that you can follow the code all the way. It comes out of the message, goes into the boxes, and the boxes become the tick.",
  },
  rules: ["fast", "spring", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "think", ok: (v) => v.think <= 2, say: (v) => `${v.think} s is long enough to think you got it wrong.` },
    { rule: "fast", key: "gap", ok: (v) => v.gap <= 0.09, say: (v) => `The code takes ${(v.gap * 6).toFixed(1)} s to go in. You could have typed it.` },
    { rule: "ease", key: "rattle", ok: (v) => v.rattle <= 2, say: () => "It shakes so hard you can’t read what you typed." },
    springy(0.5),
    noBounce("the ring’s still wobbling when you get to the next box"),
  ],
  tryIt: ["think", "rattle"],
};

export const cart: Spec = {
  id: "cart",
  name: "Add to cart",
  shelf: "Mobile",
  tagline: "One bar, from the first thing you add to the order",
  params: [
    cases("What it does when the shop, the signal or your thumb gets it wrong.", [
      ["usual", "Everything works"],
      ["gone", "Something sells out"],
      ["few", "There are only two left"],
      ["price", "The price goes up"],
      ["slip", "You take one out by mistake"],
      ["signal", "You lose signal"],
    ]),
    {
      key: "flies", label: "Picture flies", type: "select", tuned: "first", villain: "every", note: "Once is enough to show you where it goes. After that it’s only in the way.",
      options: [{ value: "first", label: "The first time" }, { value: "every", label: "Every time" }],
    },
    num("flight", "Flight", [0.2, 1.6, 0.01], { tuned: 0.52, villain: 1.4, unit: "s", role: "duration", note: "Long enough to see where it goes. You can add the next thing while it’s in the air." }),
    num("hop", "Arc", [0, 140, 2], { tuned: 44, villain: 0, unit: "pt", role: "distance", note: "It goes up a little first, the way it would if you threw it. In a straight line it looks like it’s being dragged." }),
    num("free", "Free delivery at", [0, 600, 1], { tuned: 299, villain: 299, unit: "₹", note: "Whatever the shop says. The bar fills up as you get there." }),
    response({ tuned: 0.4, villain: 1, note: "How the cart comes up. Pull it yourself and it keeps the speed you let go at." }),
    damping({ tuned: 0.86, villain: 0.35, note: "Almost no bounce, because there’s a list to read." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Cart" },
  line: springLines("swiftui"),
  code: { swiftui: addToCart },
  explainer: {
    what: "Tap the plus and the picture goes down to a bar at the bottom, so you can see it’s in. Tap the bar and the cart comes up behind it. Now the same bar places the order, and then it goes green and tells you when it’s coming.",
    villain: "In the bad version the picture flies every time you press plus, and takes more than a second to get there. Adding four of something takes six. Then the cart bounces, so you wait for that too.",
    why: [
      { title: "One bar, the whole way", body: "Most apps have a small bar that opens the cart, a different button that orders, and a new screen to say it worked. Here it’s one bar, and it doesn’t move. It opens the cart, places the order and tells you when it’s coming. You always know where the next step is, because it’s where the last one was." },
      { title: "You can see it go in", body: "The picture you tapped goes down to the bar and stays there. So you know it worked, you know where the cart is, and you can see what’s in it without opening it. When you do open it, those same pictures go up to their places in the list." },
      { title: "It only flies the first time", body: "By the second avocado you know where they go. So the picture stays where it is, and only the number changes. An animation that helped you once is in your way by the fourth time." },
      { title: "The plus stays under your thumb", body: "When the button opens up to show less and more, it opens to the left. The plus is exactly where you pressed it, so you can keep going without looking." },
      { title: "There’s nothing left to find out", body: "The total on the bar has delivery in it from the start. If you’re close to getting that for free, the bar says how close, and fills up as you get there. Take something out and you can see it go back up." },
      { title: "How I picked the motion", body: "The picture’s thrown. It goes up a bit, then comes down faster and faster, and the bar gives a little when it lands. It takes half a second, and you can add something else while it’s in the air. The cart’s the opposite. You pull that with your finger, so it stays with you, keeps the speed you let go at, and hardly bounces." },
    ],
    cases: [
      { id: "gone", title: "Something sells out", body: "It happens while it’s sitting in your cart. The bad way to find out is when the bag comes. Here the row says so, the total drops straight away, and the closest thing they have is right underneath. You can swap it, remove it, or just order. Either way you don’t pay for it." },
      { id: "few", title: "There are only two left", body: "It says so on the shelf, before you’ve counted on having three. Press plus again and the button shakes and stays at two. In the cart you can type a number, so ask for five there. You get two, and it says why." },
      { id: "price", title: "The price goes up", body: "You said yes to one price, and the shop changed it. So the order doesn’t go through. It comes back with the old price under the name, and the bar says how much more it is. You never pay an amount you haven’t seen." },
      { id: "slip", title: "You take one out by mistake", body: "The row doesn’t close up straight away. It waits a few seconds with Undo on it, next to where your thumb is. And watch the total. Without the lemons you have to pay for delivery, so taking out ₹30 of them only saves you ₹5." },
      { id: "signal", title: "You lose signal", body: "You don’t need it until you order, so you can carry on shopping. If you order without it, the bar says it’s waiting, and sends it by itself once you’re back. You don’t have to stand there pressing it. Tap it again and it won’t." },
    ],
    alsoCases: "Smaller ones: tap the bar twice by accident and you don’t order, because it ignores you for half a second after the cart opens. Press Place order twice and it goes once. Type 500 and you get ten. Take out the last thing and the cart closes. And with reduced motion, nothing flies.",
    beats: [
      { at: "Press the plus", what: "The button opens to the left. The plus stays where it is.", how: "36 to 112 pt · spring 0.32, 0.86" },
      { at: "Meanwhile", what: "The picture leaves the shelf, and the bar comes up to meet it.", how: "0.52 s · up 44 pt, down at t² · 139 to 33 pt" },
      { at: "It lands", what: "The bar gives a little.", how: "spring 0.24, 0.5" },
      { at: "Press it again", what: "Only the number changes. The bar fills a bit more.", how: "9 pt · spring 0.22, 1 · bar 0.5, 1" },
      { at: "Tap the bar, or pull it", what: "The cart comes up behind it, and the pictures go to their places.", how: "1:1 · spring 0.42, 0.86" },
      { at: "Place order", what: "The bar empties, and fills as it’s sent.", how: "ease out, until there’s an answer" },
      { at: "It worked", what: "The cart goes down, the pictures go in together, and the bar goes green.", how: "spring 0.36, 1 · tick 0.34 s" },
    ],
    how: "There’s only one of each picture, and two numbers say where it is: how far it’s got from the shelf, and how far up the cart is. So if you pull the cart half way, they’re half way to the list. The bar never knows what’s on top of it. (The fruit isn’t photographed. Each one’s a few lines of maths, lit properly and saved as a picture.)",
    behind: "I looked at the apps people already do this in, mostly Blinkit and Wolt. The plus that opens up is theirs, and so is the bar, because everyone knows how those work. But in all of them the bar’s job ends when you open the cart. I kept it going to the end.",
  },
  rules: ["fast", "spring", "interrupt", "no-bounce", "reduced"],
  checks: [
    { rule: "fast", key: "flight", ok: (v) => v.flight <= 0.8, say: (v) => `It’s in the air for ${v.flight} s. People add things faster than that.` },
    { rule: "fast", key: "flies", ok: (v) => v.flies === "first", say: () => "It flies every time. After the first one, you know where it goes." },
    springy(0.6),
    noBounce("the cart bounces while you’re reading it"),
  ],
  tryIt: ["flight", "hop"],
};

export const track: Spec = {
  id: "track",
  name: "Order tracking",
  shelf: "Mobile",
  tagline: "How long they’ll be, then the PIN for the door",
  params: [
    cases("What it does when something goes wrong on the way.", [
      ["usual", "Everything works"],
      ["late", "It’s running late"],
      ["quiet", "You can’t see the rider"],
      ["signal", "You lose signal"],
      ["lost", "They can’t find your door"],
      ["misheard", "They mishear the PIN"],
    ]),
    {
      key: "big", label: "At the door", type: "select", tuned: "need", villain: "mins", note: "What the big number turns into once they’re here.",
      options: [{ value: "need", label: "It’s your PIN" }, { value: "mins", label: "It’s still minutes" }],
    },
    num("pace", "A minute takes", [0.5, 4, 0.05], { tuned: 1, villain: 3, unit: "s", role: "speed", note: "So you don’t have to wait for eight of them." }),
    num("follow", "Map catches up", [0.1, 2.5, 0.05], { tuned: 0.9, villain: 0.1, unit: "s", role: "duration", note: "It zooms in as they get closer. Slow enough to drift, so you don’t notice it doing it." }),
    response({ tuned: 0.42, villain: 1.1, note: "How the sheet comes up, and how the app gets in and out of the island. Throw either one and it keeps the speed you threw it at." }),
    damping({ tuned: 0.86, villain: 0.4, note: "Almost no bounce, because there’s something to read on it." }),
    num("swell", "Island’s damping", [0.3, 1, 0.01], { tuned: 0.68, villain: 0.3, note: "This one does bounce. You’ve just thrown the app into it." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Sheet" },
  line: springLines("swiftui"),
  code: { swiftui: () => dedent(``) },
  explainer: {
    what: "There’s a map, one big number and a bar with four steps on it. Put the app away and the number carries on in the island at the top of the phone. When the rider gets there, the four steps open up into the four figures of your PIN.",
    villain: "In the bad version it still says minutes when they’re at the door, so you go looking for the PIN while they wait. The map jumps about instead of following. And the app wobbles every time it opens.",
    why: [
      { title: "It’s always the number you need", body: "While you’re waiting, you want to know how long. Once they’re here that’s no use to you, and the PIN is. So the minutes go and the PIN takes their place. You shouldn’t have to look for it with somebody standing at your door." },
      { title: "The four steps turn into the PIN", body: "The bar shows how far it’s got: ordered, packed, on the way, here. When the last step fills up, the bar’s finished. There are four steps and four figures in the PIN, so each step opens up into one of them. It’s where you were already looking, so you can see where the PIN came from." },
      { title: "You can see them type it", body: "When Asha puts a figure in, it goes green on your phone. You both know they heard you. Then the four close up into one green bar, the same bar the cart ended with." },
      { title: "You can put it away", body: "Nobody watches a map for eight minutes. Swipe up, like you would to close any app, and it shrinks into the island and keeps counting. When they’re here the island opens by itself with the PIN on it. Tap it, and the app comes back out of the same place." },
      { title: "The map only shows what’s left", body: "The road they’ve already done disappears, and the map zooms in on the rest. So you can tell how close they are without reading anything." },
      { title: "How I picked the motion", body: "You’re only glancing at this screen, so the things that move by themselves are slow. The map takes about a second to catch up, so it drifts. The things you move are quick. The sheet and the app stay under your finger and keep the speed you let go at. Only the island bounces, because you’ve just thrown something into it." },
    ],
    cases: [
      { id: "late", title: "It’s running late", body: "Park Road’s closed, so the number goes up and the line above it says why. The map shows it too: the closed road, the way they were going in dots, and the new way. You get the new time and the old one, so you don’t have to remember. And you can cancel it, because this isn’t what you agreed to." },
      { id: "quiet", title: "You can’t see the rider", body: "Their phone’s lost signal. If the scooter just stayed there, it’d look like they’d stopped for lunch. So it goes gray, and the road they could be on by now lights up. The number says about, because it’s a guess. When they’re back, the scooter catches up along that road." },
      { id: "signal", title: "You lose signal", body: "Now it’s your phone that doesn’t know. If it kept counting down it’d be making it up, so it goes back to the time they promised and says how old that is. The PIN’s already on your phone, so you get that as well. You could get your groceries with no signal at all." },
      { id: "lost", title: "They can’t find your door", body: "The map thinks you live round the back, so that’s where they went. Explaining that on the phone is hard. Dragging a pin isn’t. The new way is drawn while you drag it, so you know it’s worked before you let go. Or you can just go out and meet them." },
      { id: "misheard", title: "They mishear the PIN", body: "You said one and they put seven. Only that figure goes red, and it shows you what they typed. So you say that one again, not all four." },
    ],
    alsoCases: "Smaller ones: move the map, and a button turns up to take you back. Press Cancel order twice by accident and it only counts once. Tell them not to ring the bell, before they get there. Nobody can mark it delivered without your PIN. And with reduced motion, the map only moves once a minute.",
    beats: [
      { at: "All the way there", what: "The scooter follows the road, and the map zooms in on what’s left.", how: "spring 0.9, 1" },
      { at: "Every minute", what: "The number rolls down.", how: "spring 0.5, 1" },
      { at: "Pull the sheet up", what: "It stays with your finger, then goes to whichever stop is nearest.", how: "1:1 · spring 0.42, 0.86" },
      { at: "Swipe the app away", what: "It shrinks with your finger and folds into the island. The island’s knocked a bit wide.", how: "spring 0.4, 0.94 · island 0.48, 0.68" },
      { at: "They’re here", what: "The island opens by itself.", how: "196 × 36 to 340 × 112 pt" },
      { at: "In the app", what: "The four steps open up into four figures, from the left.", how: "6 to 70 pt · spring 0.42, 1 · 0.04 s apart" },
      { at: "They type it", what: "The figures go green, then close up into one bar.", how: "spring 0.2, 1 · bar 0.38, 1 · tick 0.34 s" },
    ],
    how: "The town’s made up. It’s a grid with every corner nudged, drawn again each frame so it’s always sharp. The app works out its own way along the streets, which is why you can drop the pin anywhere and get there. Going into the island is four springs: across, down, width and height. (The Swift uses a real map, and a real Live Activity.)",
    behind: "I started with the apps people already have for this: DoorDash, Swiggy and Wolt. They agree on nearly all of it, a map on top, a sheet underneath, one time and four steps, so I kept that. What I worked on is the end, when the waiting’s over and the screen still says how long.",
  },
  rules: ["fast", "spring", "interrupt", "no-bounce", "reduced"],
  checks: [
    { rule: "fast", key: "big", ok: (v) => v.big === "need", say: () => "They’re at the door, and it still says minutes. You have to go and find the PIN." },
    { rule: "ease", key: "follow", ok: (v) => v.follow >= 0.4, say: () => "The map jumps. You lose your place every time." },
    springy(0.6),
    noBounce("the app wobbles when it opens"),
  ],
  tryIt: ["big", "follow"],
};

export const voiceNote: Spec = {
  id: "voice",
  name: "Voice message",
  shelf: "Mobile",
  tagline: "Hold to talk, or read it if you can’t listen",
  params: [
    num("grow", "Grows to", [1, 3, 0.1], { tuned: 2.2, villain: 1, unit: "×", role: "scale", note: "Your thumb covers the button. It has to come out from underneath, or you can’t tell it’s recording." }),
    num("pull", "Slide to cancel", [50, 190, 2], { tuned: 120, villain: 56, unit: "pt", role: "distance", note: "Far enough to be on purpose, and near enough for one thumb." }),
    response({ tuned: 0.36, villain: 1, note: "How fast the button grows, and how fast it turns into a message." }),
    damping({ tuned: 0.82, villain: 0.3, note: "Almost no bounce. People send dozens of these a day." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Button" },
  line: springLines("swiftui"),
  code: { swiftui: voice },
  explainer: {
    what: "A voice message, in a chat like WhatsApp or Telegram. Hold the button, talk and let go. Slide left to cancel, or slide up to lock it and have your hand back. Then play it, drag through it, speed it up, or read it instead.",
    villain: "The bad version’s button stays under your thumb, so you can’t tell if it’s recording. A small slip to the left throws the message away. And everything wobbles for a second before you can do the next thing.",
    why: [
      { title: "Nothing new to learn", body: "WhatsApp and Telegram already taught everyone to hold, slide and lock. The gestures, the ticks and the speed button are all where people expect them. A familiar screen is faster than a clever one, and this is a screen people use without looking." },
      { title: "The button you hold is the button you play", body: "Let go and the blue circle slides up into the chat, with the message coming out behind it. The circle is now the play button. You see your recording become a message, so you never have to wonder whether it sent." },
      { title: "The ways out are marked", body: "Slide to cancel is a hidden gesture in most apps. Here, a bin shows up on the left as soon as you move towards it, and the button fills with red so you can see how far is left. Turn back any time before it’s full. Once it’s locked you can pause, and listen before you send." },
      { title: "You can read it", body: "The worst thing about a voice message is getting one when you can’t listen. So there’s a transcript. The words get darker as they’re said, and tapping one takes you there." },
    ],
    beats: [
      { at: "Press", what: "The button grows out from under your thumb. The ring around it follows how loud you are.", how: "×2.2 · spring 0.36, 0.82" },
      { at: "Slide left", what: "It follows your thumb, gets smaller and fills with red. The bin opens.", how: "1:1 · cancels at 120 pt" },
      { at: "Slide up", what: "The lock shuts, and you can let go. Now there’s a pause, a bin and a send.", how: "1:1 · locks at 92 pt" },
      { at: "Let go", what: "The button slides into the chat and the message comes out behind it.", how: "spring 0.41, 0.9 · chat 0.4, 0.88" },
      { at: "0.18 s later", what: "A new button comes up where the old one was.", how: "spring 0.34, 0.78" },
      { at: "Sent, there, heard", what: "One tick, two ticks, two blue ticks.", how: "the second one draws in 0.2 s" },
      { at: "Drag the bars", what: "The bars under your finger stand up, and the words keep up with you.", how: "up to 50% taller" },
    ],
    how: "While a message is on its way up, there’s only one thing moving: the circle. It’s on three springs, for across, up and size. The bubble is whatever’s between the circle and the edge of the screen, so the waveform doesn’t need an animation of its own. It just gets uncovered. In SwiftUI, that’s a single matchedGeometryEffect. (Nothing’s recorded in here, the sound’s made up. The Swift uses the microphone.)",
    behind: "I started with the category, not the screen. This is messaging over the internet, so the reference is WhatsApp, Telegram and Instagram, and they agree on nearly everything. I kept what they agree on. The work went into what they leave vague: where cancel is, whether it sent, and what to do when you can’t listen.",
  },
  rules: ["fast", "spring", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "interrupt", key: "pull", ok: (v) => v.pull >= 84, say: (v) => `${v.pull} pt is a slip of the thumb. People will lose messages they meant to send.` },
    { rule: "spring", key: "grow", ok: (v) => v.grow >= 1.8, say: () => "It’s no bigger than your thumb, so you can’t see that it’s on." },
    noBounce("the message wobbles into the chat"),
    springy(0.6),
  ],
  tryIt: ["grow", "pull"],
};
