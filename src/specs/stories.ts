import type { Explainer } from "./types";

type Told = Required<Pick<Explainer, "story" | "curves">>;

/**
 * Every piece told like a short film: one person in one moment, the problem while it's still small, what people do
 * today, the obvious fix and why it isn't enough. The answer comes after, in the piece's own explainer.
 *
 * They're kept in one file so they're written in one voice. Nothing here is a result nobody has measured: where
 * there's nothing true to say yet, it's a question.
 *
 * The curves come from the same four questions every time. Does it need to move at all? Can a hand or a key change
 * where it ends up, so it has no fixed finish? Does it stand for time? Is it arriving, leaving, or one thing turning
 * into another?
 */
export const STORIES: Record<string, Told> = {
  waveform: {
    story: {
      moment: "The Director hands back your title sequence as one pink bar. The song underneath shows every beat. The bar shows nothing, so you play it, stop, and guess whether the words landed on the drop.",
      world: "Anyone who cuts to music works by eye: find the tall bit of the song, put the cut there. Cardboard already draws the song that way. A graphic the Director writes as code gets one flat bar, and where its moves fall is only written down in the chat.",
      grows: "So every change to the timing is a message. Ask for one word a little earlier, wait, play, check. Cardboard’s own guide says to change one thing per message so you can tell which fix worked, which makes lining up a whole graphic a long conversation. And stretching the clip to give a word more time slows every move in it.",
      turn: "The obvious fix is keyframes: open the graphic up, one lane per property, the way After Effects does. That’s a lot of rows for a question with one answer. Is it on the beat or not?",
      day: "It’s the same thin bar until you click it. Click, drag one bump onto one beat, click away. You keep cutting by eye the way you already do, and the Director keeps writing graphics the way it already does.",
      win: {
        goal: "Cardboard says motion graphics are where the most time goes after the first cut. This takes the most common change, a little earlier or a little later, out of the chat and into your hand.",
        measure: "Messages it takes to get a graphic on the beat, and how often a graphic gets moved by hand instead of asked about again.",
      },
      ask: "When people ask the Director to change a graphic, how many of those messages are about timing rather than looks? If it’s most of them, this is the one to build first.",
    },
    curves: [
      { what: "A move you’re dragging", curve: "none", because: "It’s under your pointer. Anything between your hand and the move would be lag." },
      { what: "The pull onto a beat", curve: "spring", because: "Where it ends depends on where your hand goes next, so there’s no fixed finish. A pull this short wants no bounce at all." },
      { what: "Opening the graphic", curve: "spring", because: "You can click away before it’s open, and it shuts from wherever it got to." },
      { what: "Playing across the move", curve: "linear", because: "It’s time. A second of playback has to take a second." },
    ],
  },

  review: {
    story: {
      moment: "You asked the Director to tighten the middle of your video. It says it made five changes. You press play, and it’s over before you’ve seen any of them.",
      world: "Anyone who edits with an agent: you ask, it edits, you check. In code the check is a diff, the old version and the new one side by side. A timeline has nothing like it, which is why Cardboard lists what a diff should look like on a timeline among its hard problems.",
      grows: "One message can turn into twenty edits. Checking them means watching the whole thing again, or reading the summary and hunting for each change yourself. Cardboard’s own advice, change one thing per message, keeps each check small by keeping each ask small, so you can only ever ask for small things.",
      turn: "The obvious fix is a better list: what changed, and when. A list can tell you four seconds went. It can’t show you which four. And going back to before the message is all or nothing, so to lose the one change you didn’t want, you lose the four you did.",
      day: "It’s the step after the Director answers. Up and Down go from change to change the way they go from cut to cut in Premiere and Resolve, Return keeps and Delete undoes. How you ask doesn’t change. You just stop checking by watching everything again.",
      win: {
        goal: "Trust in the Director. When checking a change is quick, people can ask for bigger ones, and verification, another of Cardboard’s hard problems, gets a person in the loop at the moment it counts.",
        measure: "How long a review takes next to the length of what changed, and how many kept changes get undone later.",
      },
      ask: "When people undo the Director today, do they undo the whole message, or go looking for one change inside it?",
    },
    curves: [
      { what: "Stepping to a change", curve: "spring", because: "You can press Down again before it gets there, and it heads for the next one from wherever it is." },
      { what: "Playing across it", curve: "linear", because: "It’s time. The change plays at the speed it will be watched." },
      { what: "What was cut, opening back up", curve: "spring", because: "Keep or Undo can come before it’s open, and it closes from wherever it got to." },
      { what: "Holding B to see before", curve: "spring", because: "It lasts as long as you hold. Let go halfway and it goes back from there." },
    ],
  },

  match: {
    story: {
      moment: "You send the Director a still from a film you love and say “like this”. It comes back warmer, grainier and darker at the edges. You only wanted the warm.",
      world: "Anyone who edits has looks they want to borrow. In Cardboard you attach the reference and say which parts to take. Its guide suggests naming them, contrast, saturation, color temperature, or asking the Director to list the differences first and rank them.",
      grows: "Words are a slow way to say how much. “A bit less grain” is another message, another wait, another look. And a look you can’t take apart is one you can only take or leave, so it’s easy to settle for close enough.",
      turn: "The obvious fix is one strength slider for the whole reference. But a reference is five things at once, and one slider turns them all up and down together, the grain with the color.",
      day: "It comes back where the reply already goes, after you attach a reference. You still ask in words. The sliders are for afterward, the part where you’d otherwise send three more messages.",
      win: {
        goal: "A look that’s right in one go. Style references are on Cardboard’s list of hard problems because the agent has to guess which parts you meant. This makes a wrong guess cheap to fix.",
        measure: "Messages between attaching a reference and moving on, and how often a part gets switched off. The second one is how often the guess was wrong.",
      },
      ask: "After people attach a reference today, how often is the next message “less of” something? That’s the slider they wanted.",
    },
    curves: [
      { what: "The sliders filling in", curve: "spring", because: "You can grab one while it’s still filling, and it stops where your hand is." },
      { what: "Dragging a slider", curve: "none", because: "You’re judging color. Any delay shows you a different picture from the one you chose." },
      { what: "The split preview", curve: "spring", because: "Point at another row and it goes there from wherever it is." },
    ],
  },

  tighten: {
    story: {
      moment: "You’ve cleaned up an interview on Tight. It moves now, and somewhere in it the pause before the punchline went too.",
      world: "Anyone cutting people talking: podcasts, interviews, explainers. Cardboard already takes the silences out, in Light, Balanced and Tight, and those are the right three. What you can’t see is where each one cut.",
      grows: "Software can hear that nobody’s talking. It can’t hear that the pause was the joke. So you pick a strength, listen to the whole thing to find out what it took, and if one pause mattered, you go down a strength and get all the dead air back with it.",
      turn: "The obvious fix is a gentler setting. Gentler everywhere means more dead air everywhere, to save one pause.",
      day: "The same three strengths, in the same place. What’s new is the red, which shows what’s going before it goes, and a dot over each pause you can click to keep.",
      win: {
        goal: "A clean cut without a second listen, and without giving back the dead air to save one pause.",
        measure: "How often people change the strength after hearing the result, and how many pauses they keep by hand.",
      },
      ask: "When someone goes from Tight back to Balanced, is it usually to rescue one pause?",
    },
    curves: [
      { what: "Dragging the slider", curve: "none", because: "The red grows and shrinks with your pointer, so you see every pause before you let go." },
      { what: "The gaps closing", curve: "spring", because: "You can drag again before they’ve shut, and they open from wherever they got to." },
      { what: "Keeping a pause", curve: "spring", because: "Click it again and it changes its mind from where it is." },
    ],
  },

  gold: {
    story: {
      moment: "It’s Dhanteras. You buy ₹500 of gold on your phone, the way your mother buys a coin every year. The app says you now own 0.0380 g.",
      world: "Anyone putting a few hundred rupees a month into digital gold. What they own is a number with four decimals, next to a chart that goes up and down.",
      grows: "A number that small doesn’t feel like gold, so it’s easy to stop. And a payment that’s still going through looks exactly like one that’s done, so people pay twice, or think they’ve lost money.",
      turn: "The obvious fix is a ring that fills up round the number. It’s still a number, and it still can’t tell you whether the money’s gone.",
      day: "Every purchase pours in on top of the last one and sets, so the bar has a layer for each time you bought. Until the bank says yes it’s molten. At a gram it’s struck, and it goes in your locker.",
      win: {
        goal: "People who buy gold once coming back to buy it again.",
        measure: "How many first-time buyers make a second purchase within a month, and how many bars get finished.",
      },
      ask: "Of the people who bought ₹500 of gold once, how many could tell you how much they own?",
    },
    curves: [
      { what: "The melt rising", curve: "spring", because: "It’s heavy, so it trails your finger a little, but it stops where you stop. A bounce would show gold you haven’t picked." },
      { what: "The stream", curve: "none", because: "It’s falling. Gravity already has a curve." },
      { what: "Cooling", curve: "ease-out", because: "Heat goes quickly at first, then slowly, from the walls in." },
      { what: "The hallmark", curve: "ease-out", because: "One blow. It’s in before you see it go." },
      { what: "The bar coming out", curve: "spring", because: "It comes up a little past and settles, like anything you pick up." },
      { what: "Off to the locker", curve: "ease-in", because: "It gathers speed as it goes, so it’s gone rather than fading." },
    ],
  },

  carnival: {
    story: {
      moment: "It’s the second week of December. You order dinner, you get a coupon you’ll never use, and you close the app.",
      world: "Anyone who orders in a few times a month. They’ve got a drawer full of offers with codes and dates on them, and they don’t read any of it.",
      grows: "Everybody’s giving money off in December, so nobody notices it. The offer costs the same whether it’s remembered or not, and the next order goes to whichever app was open.",
      turn: "The obvious fix is one spin of a wheel after you’ve paid. You spin it, you win 10% off, and there’s no reason to come back tomorrow.",
      day: "You were ordering dinner anyway. Now it comes with three snowballs, and there’s a door to open every morning till Christmas.",
      win: {
        goal: "People who order once in December ordering again before Christmas.",
        measure: "How many of them open the app on a day they don’t order, and how many prizes get used.",
      },
      ask: "Of all the offers you sent out last December, how many does anybody remember?",
    },
    curves: [
      { what: "The wheel slowing down", curve: "ease-out", because: "It leaves as fast as you flicked it, and friction does the rest." },
      { what: "A prize coming out", curve: "spring", because: "You’ve just won something, so it can afford to bounce." },
      { what: "The bauble", curve: "none", because: "It’s falling. Gravity already has a curve." },
      { what: "The pages", curve: "spring", because: "You’re pushing them, and they carry on at the speed you let go." },
      { what: "A card turning over", curve: "spring", because: "It’s a thing with two sides, and it settles like one." },
    ],
  },

  shop: {
    story: {
      moment: "It’s nine at night and you’re hungry. You open the app and press plus on three things. The little number says 2. Did the last one count?",
      world: "Anyone who orders food on their phone. They press plus, look down at the bag, and press it again to be sure.",
      grows: "When you can’t tell if it worked, you press twice. Now there are two biryanis, and you find out at the door. And a list of food in a grid doesn’t make anybody hungry, so it’s easy to close it and open the next app.",
      turn: "The obvious fix is a message at the bottom: Added to bag. It covers the next thing you wanted, and by the third one nobody’s reading it.",
      day: "It’s the same shelf, the same plus, and the same bar at the bottom that every food app has. The only new thing is that you see it go in.",
      win: {
        goal: "More people who add one thing going on to order it.",
        measure: "How many people who add one thing go on to add a second, and how often something gets taken back out.",
      },
      ask: "Of the people who open the app hungry and close it again, what was the last thing they looked at?",
    },
    curves: [
      { what: "Throwing it in the bag", curve: "ease-in", because: "It leaves slowly and falls in faster and faster, the way anything does when you throw it up." },
      { what: "The bag opening out into a bar", curve: "spring", because: "You can add one more, or take the last one out, before it’s finished. It carries on from wherever it is." },
      { what: "A tab’s color spreading", curve: "ease-in-out", because: "One thing turning into another, starting where your finger was." },
      { what: "The price tags", curve: "spring", because: "They’re hanging. Move the row and they swing, then take a while to stop." },
      { what: "The biscuit in your hand", curve: "none", because: "It’s under your finger." },
    ],
  },

  placed: {
    story: {
      moment: "Dinner’s on its way. There’s a scooter on a map, and it says ten minutes. You don’t know those streets, so you can’t tell if it’s round the corner or across town.",
      world: "Anyone who’s stood at a window waiting for food. They look at the map, put the phone down, and pick it up again a minute later.",
      grows: "A dot on a map only means something if you know the map. If you don’t, all you’ve got is the number of minutes, and once that’s been wrong you stop believing it. So you call the rider, who’s riding.",
      turn: "The obvious fix is a better guess at the minutes. But there’s traffic, and a red light, and nobody can know that. You don’t really want to be told when. You want to see how close.",
      day: "It’s the screen that comes up anyway after you order. The tick’s the same tick. You just don’t have to do anything to get from it to the map.",
      win: {
        goal: "Fewer calls to riders, and fewer to support, while an order’s on its way.",
        measure: "Calls for every hundred orders, and how many times people open the app before the food comes.",
      },
      ask: "What do people do most on this screen: watch the rider, call them, or try to change something?",
    },
    curves: [
      { what: "The green coming out of the button", curve: "ease-in-out", because: "One thing turning into another: the button, then the whole screen." },
      { what: "The tick", curve: "ease-out", because: "It’s arriving, so it draws quickly and settles." },
      { what: "The tick turning into the road", curve: "ease-in-out", because: "The same line in a new shape. It’s slow at both ends, so you see the one and then the other." },
      { what: "The map coming closer", curve: "spring", because: "The rider might cross the next ring before it’s done, and it carries on from there." },
      { what: "The scooter", curve: "linear", because: "It stands for where the rider really is. Easing it would be making it up." },
    ],
  },

  location: {
    story: {
      moment: "You’re in a cab, and it’s late. Nearly home? says the message. Ten minutes, you say. You said that ten minutes ago.",
      world: "Anyone who gets home late, and anyone who can’t sleep until they do. Between them there’s a string of messages that all say the same thing.",
      grows: "“Nearly there” is easy to forget to send. When it doesn’t come, someone’s lying awake. And the one night something really is wrong, it looks exactly like you forgetting.",
      turn: "The obvious fix is sharing where you are, and chat apps can do that. But they ask for how long, and you don’t know. So you pick eight hours to be safe, and now you’re on a map all night.",
      day: "It’s a button over the keyboard, in the chat where they were going to ask anyway. The person at home doesn’t have to install anything, or press anything.",
      win: {
        goal: "Sharing the way home becoming a habit, because it ends by itself.",
        measure: "How many trips get shared all the way to the door, and how many get turned off before it.",
      },
      ask: "When somebody shares where they are tonight, how many will still be sharing it in the morning?",
    },
    curves: [
      { what: "The button opening into the card", curve: "spring", because: "You can drag it back down before it’s open, and it goes from wherever you let go." },
      { what: "The card turning into the message", curve: "spring", because: "It keeps whatever speed the card had, so it never looks like a new thing starting." },
      { what: "The ruler", curve: "none", because: "It’s under your finger. It only moves by itself for the last bit, onto a minute." },
      { what: "The dot on the map", curve: "linear", because: "It’s where you are, and that isn’t something to ease." },
      { what: "Holding to call 112", curve: "linear", because: "Two seconds has to look like two seconds." },
    ],
  },

  rail: {
    story: {
      moment: "Your ticket says B4. The train’s half a kilometer long and stops for two minutes. You’re in the middle of the platform with two bags, hoping.",
      world: "Trains in India carry people more than seven billion times a year, and lots of them stop for a couple of minutes at a time. Everyone on the platform’s doing the same thing: guessing where their coach is going to be.",
      grows: "Guess wrong and you run, with your bags, past ten coaches, against everyone who guessed wrong the other way. Some days the boards are wrong, or the platform changes when you’re already standing on it.",
      turn: "The obvious fix is printing the order of the coaches on the ticket. But trains get turned round after the ticket’s printed. And knowing you’re in the seventh coach doesn’t help if you don’t know where the first one is.",
      day: "You’d have looked up at the boards anyway. Now you look at your phone for a second, and it says which way to walk.",
      win: {
        goal: "Fewer people running, and fewer missed trains where they only stop for two minutes.",
        measure: "How many people are within one coach of their own door when the train stops.",
      },
      ask: "How early does a station know which way round a train’s coming? Everything here depends on that.",
    },
    curves: [
      { what: "Looking along the platform", curve: "none", because: "It’s under your finger, so it goes where your finger goes." },
      { what: "Coming back to you", curve: "spring", because: "You can grab it again before it’s back, and it carries on from there." },
      { what: "The train coming in", curve: "ease-out", because: "It’s arriving: fast, then slower and slower. That’s also just what brakes do." },
      { what: "The train leaving", curve: "ease-in", because: "It’s going, so it starts slow and speeds up." },
      { what: "How long you’ve got left", curve: "linear", because: "It’s time." },
    ],
  },

  rides: {
    story: {
      moment: "Your flight’s at two. It’s 9:41, and a cab’s ₹1,462. You’ve a feeling it’ll be less in an hour. How long can you leave it?",
      world: "Anyone who takes a cab to the airport. They open the app, look at the fare, close it, and open it again ten minutes later.",
      grows: "Waiting might save you ₹300, or cost you the flight. The fare’s in one app, the flight’s in another, and the traffic’s a guess. So you go now and pay for it, or you wait and worry.",
      turn: "The obvious fix is a little note: fares are high, try later. How much later? It doesn’t say what you’d save, or whether you’d still make it.",
      day: "You were opening the cab app anyway. It’s one finger along a row of bars, and then the same Book button.",
      win: {
        goal: "People booking the first time they open the app.",
        measure: "How many times someone checks a fare before they book it, and how often they leave without booking.",
      },
      ask: "How much of what people pay to get to the airport is only down to when they asked?",
    },
    curves: [
      { what: "The column under your finger", curve: "spring", because: "It jumps from time to time while your finger doesn’t, so it needs to catch up without a start or a finish." },
      { what: "The numbers", curve: "ease-out", because: "They’re arriving, a figure at a time." },
      { what: "The bar turning into the trip", curve: "spring", because: "You can press Change time while it’s still going, and it turns back from there." },
      { what: "The map closing in", curve: "spring", because: "Where it’s heading can change on the way. It doesn’t bounce, because a map shouldn’t." },
      { what: "The cab on its way", curve: "linear", because: "It stands for where the cab is." },
    ],
  },

  voice: {
    story: {
      moment: "You’re walking with a coffee in one hand and need to say more than you can type. You hold the button and talk, and halfway through you’re not sure it’s still recording.",
      world: "A lot of people talk in voice notes. WhatsApp and Telegram taught everyone the same moves: hold to talk, slide left to cancel, slide up to lock.",
      grows: "The moves are learned, but the states aren’t shown. Is it recording? How far is cancel? Did it send? A small slip to the left throws the message away, and you find out afterward.",
      turn: "The obvious fix is a new gesture, something cleverer. But people use this screen without looking at it, and anything clever would have to be learned again.",
      day: "Same hold, same slide, same lock, where they already are. What’s new is only what was vague: a bin you can see, a button that becomes the message, words you can read.",
      win: {
        goal: "Messages that go out on the first try.",
        measure: "How many recordings get canceled by accident and recorded again, and how many voice notes get read instead of played.",
      },
      ask: "The same hold to talk could tell the Director what to do. Would people rather say an edit than type it?",
    },
    curves: [
      { what: "The button under your thumb", curve: "spring", because: "You can let go or slide away at any moment, and it goes from wherever it is." },
      { what: "Sliding to cancel or lock", curve: "none", because: "It follows your thumb exactly, so you can see how far is left." },
      { what: "The message going into the chat", curve: "spring", because: "The next press can come before it lands." },
      { what: "Playing it back", curve: "linear", because: "It’s time. The words darken at the speed they were said." },
    ],
  },

  drop: {
    story: {
      moment: "You drag a big video onto an upload box. A bar fills for a while, then a red line says it’s too large. You only find out at the end.",
      world: "Every app takes files: a dashed box, a bar, and somewhere else a number saying how much space is left.",
      grows: "You don’t know if it’ll fit until it doesn’t. The space left is a number in another place, so it’s one more thing to work out while you’re dragging.",
      turn: "The obvious fix is a storage bar next to the box. It’s still a number to read, away from the file in your hand.",
      day: "It’s the drop zone you already have. You drag in the same way, and the level tells you what the number used to.",
      win: {
        goal: "Uploads that don’t fail halfway.",
        measure: "Uploads rejected for size after they’ve started, and uploads people cancel to make room.",
      },
      ask: "How big are the files people bring into Cardboard, and how often do they hit a limit?",
    },
    curves: [
      { what: "Carrying a file over", curve: "spring", because: "It lifts as you pick it up and leans the way you’re going, and you can change direction at any moment." },
      { what: "Letting go", curve: "ease-in", because: "Falling starts slow and speeds up, which is what ease in is. Here it’s gravity, plus whatever sideways you threw it with." },
      { what: "The water", curve: "spring", because: "Fifty-seven springs in a row, each pulling on the next. Drop another file in mid-splash and the waves add up." },
      { what: "The color at the end", curve: "ease-out", because: "It’s arriving, from wherever the last file went under." },
    ],
  },

  command: {
    story: {
      moment: "You want captions on, and you know Cardboard can do it. You just don’t know where it put the button.",
      world: "Anyone who opens an editor every day. Cardboard keeps adding things, and each one lives somewhere: a panel, a menu, a word the Director understands. To use one, you find it, or ask for it in a sentence and wait.",
      grows: "The more it can do, the more there is to find. A sentence and a wait is a lot for “captions on”. And “warm it up” means something different to everyone, so you find out what it does after it’s done it.",
      turn: "The obvious fix is a command menu. Everyone knows ⌘K from Linear and Slack. But a plain one only tells you where things are. In a video editor the question is what it will look like, and a list of names can’t answer that.",
      day: "It’s ⌘K, like everywhere else, and Escape puts everything back. The Director is still there: anything the menu doesn’t know goes to it, so it never comes back with nothing.",
      win: {
        goal: "People finding what Cardboard can do without being shown. A feature nobody finds might as well not have shipped.",
        measure: "How many different features people use in their first week, and how many previews end in Return rather than Escape.",
      },
      ask: "What do people ask the Director for that’s already a button?",
    },
    curves: [
      { what: "Opening", curve: "none", because: "It used to scale in. But you’ll open it a hundred times a day and every one of them would wait, so now it’s there on the next frame." },
      { what: "The preview as you go down", curve: "spring", because: "Each key press is a new target, and a spring turns toward the next row without a jolt." },
      { what: "Putting it away", curve: "spring", because: "⌘K can bring it back before it’s gone, so its finish isn’t fixed, and that makes it a spring. A short one with no bounce, so it’s out of the way at once." },
    ],
  },

  clink: {
    story: {
      moment: "You’re paying at a shop counter. Scan, type the amount, pay, and then the wait while the bank decides, with the shopkeeper watching.",
      world: "In India, paying at a counter often means UPI: scan the code, type an amount, confirm. People do it standing up, often in a hurry.",
      grows: "Each step is a different screen: camera, keypad, confirm, spinner, receipt. Every change is a moment to wonder where you are. And when confirming is a tap, it’s an easy tap to make by accident.",
      turn: "The obvious fix is a nicer spinner and a bigger tick. It’s still five screens, and the wait is still a wait.",
      day: "The same steps people already know: scan, amount, confirm, wait, done. They happen to one bottle cap instead of five screens.",
      win: {
        goal: "Fewer payments made by mistake, and fewer people unsure whether they’ve paid.",
        measure: "How many slides get let go before the end, and how often someone checks their balance straight after paying.",
      },
      ask: "At the counter, what do people fear more: paying twice, or not paying at all?",
    },
    curves: [
      { what: "Sliding to pay", curve: "none", because: "The cap stays under your finger, so you always know how far you’ve gone." },
      { what: "Letting go", curve: "spring", because: "It pays if it was going to get there, counting your speed, or it rolls back. Either way it carries on from where you left it." },
      { what: "Turning while the bank decides", curve: "linear", because: "It stands for time. An even turn says still waiting, and nothing else." },
      { what: "The green that fills the screen", curve: "ease-out", because: "It’s arriving, from the cap outwards." },
    ],
  },

  cashback: {
    story: {
      moment: "You’ve paid, and there’s cashback. To see it, the app wants you on another screen, scratching a card.",
      world: "UPI apps reward payments with cashback, often behind a scratch card on a screen of its own.",
      grows: "A reward on another screen is one more thing to dismiss on the way out, and a reward people dismiss stops doing its job.",
      turn: "The obvious fix is confetti on the receipt. That’s a reward you watch, not one you win.",
      day: "It’s on the cap you just paid with, on the same screen. Flick it or don’t; the payment’s done either way.",
      win: {
        goal: "Rewards that bring people back to pay again.",
        measure: "How many people flick it, and whether the ones who do pay again sooner.",
      },
      ask: "Is a small reward you turn over yourself worth more to people than a bigger one that just appears?",
    },
    curves: [
      { what: "Pulling on the cap", curve: "none", because: "It follows your finger, giving less and less the further you pull, as if it were stuck on." },
      { what: "The landing", curve: "spring", because: "You threw it, so it lands with a bounce. That’s the one time a bounce is earned." },
      { what: "Your total going up", curve: "spring", because: "Another reward can land before it’s finished counting, and it carries on from there." },
    ],
  },

  declined: {
    story: {
      moment: "The shopkeeper is waiting. Your payment says failed, and the first thing you think is: has the money gone?",
      world: "UPI payments fail now and then: the bank’s busy, the network drops, a limit’s reached. The screen that says so is usually red, with a code on it.",
      grows: "The question people have isn’t on it: where’s my money? Not knowing makes people pay again, or call the bank, with someone waiting at the counter.",
      turn: "The obvious fix is a clearer error message. It helps, but a screen that spins for four seconds and then bounces red has already told you something went wrong in the worst way.",
      day: "It’s where the tick would have been, on the same screen, with one button to try again.",
      win: {
        goal: "Fewer calls to support, and fewer second payments after a failure.",
        measure: "How many people try again within a minute, and how many contact support about a payment that never left.",
      },
      ask: "When a payment fails, what does the bank actually tell the app, and how soon?",
    },
    curves: [
      { what: "The fall", curve: "ease-in", because: "It’s leaving the air, so it starts slow and speeds up. Here that’s real gravity." },
      { what: "The red", curve: "ease-out", because: "It’s arriving, from where the cap hit." },
      { what: "The words", curve: "spring", because: "Try again can come before they’re all in, and they go from wherever they are." },
      { what: "Trying again", curve: "spring", because: "The cap gets up from where it fell, at once." },
    ],
  },

  split: {
    story: {
      moment: "Dinner’s on your card. Four friends owe you, except one only had water, and now you’re doing sums at the table.",
      world: "Most payment apps can split a bill. They split it evenly, or ask you to type each share.",
      grows: "An even split is unfair the moment someone didn’t drink. Typing shares means doing the sums yourself, and then chasing each person.",
      turn: "The obvious fix is a field per person. It’s accurate, and it’s a form, the last thing anyone wants at the end of a dinner.",
      day: "It’s the same request people already send. The glasses are only how you set the shares.",
      win: {
        goal: "Getting paid back, quickly.",
        measure: "How long until everyone has paid, and how often a share gets changed after it’s sent.",
      },
      ask: "Do people chase the friend who owes, or let it go? That’s what the green glasses are for.",
    },
    curves: [
      { what: "Pouring", curve: "none", because: "The soda stays with your finger." },
      { what: "The other glasses making room", curve: "spring", because: "Their levels change while you’re still pouring." },
      { what: "Turning green as they pay", curve: "ease-in-out", because: "One state turning into another." },
      { what: "The clinks", curve: "spring", because: "Each glass leans in and steps back, and the next one can start before it’s home." },
      { what: "The green at the end", curve: "ease-out", because: "It’s arriving, from the last clink." },
    ],
  },

  payment: {
    story: {
      moment: "You tap Pay. The button turns into a spinner, the spinner turns into a different screen, and the receipt is somewhere else again.",
      world: "Every app that sells something has a checkout, and most hand you from screen to screen: button, spinner, success page.",
      grows: "Every hand-off is a moment to wonder whether it worked. And a success animation that takes longer than the bank did is time spent waiting for a picture.",
      turn: "The obvious fix is a faster spinner, or none at all. An instant answer looks like it didn’t check, and a slow one looks stuck.",
      day: "It’s the button people already press. Nothing moves to another screen; what you bought comes into focus behind it.",
      win: {
        goal: "Fewer checkouts given up during the wait.",
        measure: "How many people leave between tapping Pay and seeing the tick.",
      },
      ask: "How long does the bank take, most of the time? The shortest wait here is 0.6 seconds, so a quick yes never looks like a guess.",
    },
    curves: [
      { what: "The button closing into a circle", curve: "spring", because: "The answer can come before it’s closed, and it carries on from there." },
      { what: "Waiting for the bank", curve: "linear", because: "It stands for time, so it turns at one speed." },
      { what: "The tick", curve: "ease-out", because: "It’s arriving, so it draws quickly and settles." },
      { what: "The wave", curve: "linear", because: "The one linear thing here that isn’t a clock. A ripple moves at one speed, so this does too: 720 points a second, out from the tick." },
    ],
  },

  mercury: {
    story: {
      moment: "You tap play and the icon swaps to pause. It’s a swap you’ve seen a thousand times, and for a moment you can see both.",
      world: "Icons change all day: play and pause, like and unlike. Most apps crossfade one picture into the other.",
      grows: "A crossfade shows half of each for a moment. It’s small, it happens constantly, and it’s never quite clean.",
      turn: "The obvious fix is a hand-drawn morph for each pair of icons. It looks great, and every new pair is another drawing.",
      day: "It’s an icon button. Tap it and it changes. The only difference is how.",
      win: {
        goal: "Something people remember the app by.",
        measure: "Honestly, it’s hard to count. The closest is whether people play with it: taps that didn’t need to happen.",
      },
      ask: "Where would something this playful belong in a serious tool, if anywhere?",
    },
    curves: [
      { what: "Melting from one icon to the next", curve: "spring", because: "Tap again mid-melt and it heads for the next one from where it is." },
      { what: "Pulling a drop away", curve: "none", because: "It’s in your hand." },
      { what: "Running home", curve: "spring", because: "It starts from wherever you let go, at the speed it had." },
    ],
  },

  gift: {
    story: {
      moment: "A friend sends you fifty dollars for your birthday. It arrives as one more line in a list: +$50.00.",
      world: "Money apps send gifts as transfers, and a transfer looks like every other transfer.",
      grows: "The amount is the same, but the occasion is gone. Nothing about it says someone thought of you, so it’s forgotten as quickly as a refund.",
      turn: "The obvious fix is confetti over the receipt. You watch it once and close it.",
      day: "It’s the notification you’d get anyway. Opening it is the tap you’d make anyway.",
      win: {
        goal: "People sending money as gifts, again.",
        measure: "How many gifts are opened the same day, and how many get a thank you sent back.",
      },
      ask: "Would you wait two seconds to open a present, when the money’s already yours?",
    },
    curves: [
      { what: "The present skidding in", curve: "spring", because: "It catches its edge and nearly goes over, so it needs real weight, not a timed curve." },
      { what: "The lid flying past", curve: "ease-in", because: "It’s leaving, so it speeds up on its way out of the picture." },
      { what: "The card forming", curve: "ease-out", because: "It’s arriving." },
      { what: "The money counting up", curve: "ease-out", because: "Arriving too: fast at first, then slow enough to read." },
    ],
  },

  piggy: {
    story: {
      moment: "You move ten dollars into savings. The app says Transfer complete, and that’s all.",
      world: "Saving apps move money from one balance to another, and a transfer between your own accounts looks like a bank statement.",
      grows: "Saving is a habit, and habits need a reason to come back. A gray confirmation isn’t one.",
      turn: "The obvious fix is a streak counter, which turns saving into something you can fail at.",
      day: "It’s the same transfer. Drag the coin or press Save; the pig is only where the money goes.",
      win: {
        goal: "Saving more often.",
        measure: "How many people save again within a week.",
      },
      ask: "Is a reward for saving any amount better than one for saving a lot?",
    },
    curves: [
      { what: "The coin you drag", curve: "none", because: "It’s in your hand until you let go." },
      { what: "The gulp, squash and hop", curve: "spring", because: "It bounces, on purpose. This is a character reacting to a coin, not a control telling you its state." },
      { what: "The card rising", curve: "spring", because: "It comes up from behind the pig, from wherever it is when you save again." },
    ],
  },

  toaster: {
    story: {
      moment: "You’ve earned a voucher. You press a button and it’s simply there, as if it always was.",
      world: "Reward screens hand vouchers over instantly: press, card, done.",
      grows: "Instant is efficient. But a reward with no wait has nothing to look forward to, so it lands like a receipt.",
      turn: "The obvious fix is a countdown or a loading bar. That’s waiting, without any say in it.",
      day: "It’s one button, held instead of pressed. Let go whenever you like; the voucher’s the same.",
      win: {
        goal: "Rewards people remember, and use.",
        measure: "How many vouchers get used.",
      },
      ask: "How long would people hold, if it were up to them?",
    },
    curves: [
      { what: "How done the toast is", curve: "linear", because: "It stands for the time you’ve held. Hold twice as long and it’s twice as done." },
      { what: "The glow", curve: "spring", because: "Let go at any moment and it cools from wherever it got to." },
      { what: "The shiver and the pop", curve: "spring", because: "A character, so it’s allowed a wobble." },
    ],
  },

  sprout: {
    story: {
      moment: "You’ve kept a habit for a week. The app shows a tick, the same tick it showed on the first day.",
      world: "Habit and wellbeing apps mark progress with ticks, streaks and rings.",
      grows: "A tick on day seven looks like a tick on day one, so it can’t show you the week.",
      turn: "The obvious fix is a bigger celebration at the end. That’s one moment, and the other six days still look the same.",
      day: "It’s the same check-in, held instead of tapped.",
      win: {
        goal: "People coming back each day.",
        measure: "How many come back on the second day, and on the seventh.",
      },
      ask: "Should it wilt if you skip a day, or is that a punishment dressed up as a plant?",
    },
    curves: [
      { what: "The plant growing", curve: "spring", because: "Each drop raises where it’s heading, and it grows toward that from wherever it is." },
      { what: "Each leaf, then the flower", curve: "spring", because: "They unfurl one after another with a wobble, because it’s a plant, not a switch." },
    ],
  },

  mood: {
    story: {
      moment: "The app asks how dinner was, one to five stars. You tap three and wonder whether that’s good or bad.",
      world: "Everything asks for a rating, and the answer is a star or a number.",
      grows: "A number doesn’t say how you felt. And an app that asks too often gets a reflex tap instead of an answer.",
      turn: "The obvious fix is five faces instead of five stars. It’s still five buttons.",
      day: "It’s the same question in the same place, answered with one drag instead of a tap.",
      win: {
        goal: "Ratings that mean something.",
        measure: "How often people move off the first face they touch, and how many finish the rating.",
      },
      ask: "Would a slider of feelings give you better data than five stars, or just nicer data?",
    },
    curves: [
      { what: "The face as you drag", curve: "spring", because: "Your thumb keeps moving, so the face is always catching up from where it is." },
      { what: "The card at the end", curve: "ease-out", because: "It’s arriving." },
    ],
  },

  press: {
    story: {
      moment: "You tap a button, and nothing happens until your finger’s off the glass. For a moment you’re not sure the tap counted.",
      world: "Every app has buttons, and a lot of them answer on release, or change color once the click has landed.",
      grows: "A button you press a hundred times a day that answers late makes everything feel slow, even when the app isn’t.",
      turn: "The obvious fix is a bigger effect, a ripple or a bounce. Bigger isn’t sooner.",
      day: "It’s the button you already have. What it does doesn’t change, only when it answers.",
      win: {
        goal: "An app that feels quick.",
        measure: "Double taps on the same button, which is what people do when they’re not sure the first one landed.",
      },
      ask: "Which button in Cardboard gets pressed the most? That’s the one to tune first.",
    },
    curves: [
      { what: "Pressing down", curve: "ease-out", because: "It answers the touch, so it starts fast. Eighty milliseconds, well under the 150 a repeated action allows." },
      { what: "Letting go", curve: "spring", because: "You might press again before it’s back, so it comes home from wherever it is." },
    ],
  },

  toggle: {
    story: {
      moment: "You flip a setting, the switch slides across slowly, and for half a second it’s neither on nor off.",
      world: "Settings are full of switches, and the switch is the only thing telling you which state you’re in.",
      grows: "A slow switch is a moment of not knowing, every time. A bouncy one wobbles back across the line between on and off.",
      turn: "The obvious fix is no animation. Then you lose which way it went.",
      day: "It’s a switch. Tap it or drag it, where it always was.",
      win: {
        goal: "Settings people trust the first time.",
        measure: "How often a switch is flipped twice in a row.",
      },
      ask: "Is there a setting in your app that people flip straight back?",
    },
    curves: [
      { what: "The knob crossing", curve: "spring", because: "You can drag it back halfway. Its overshoot is about one and a half percent of the way, which you can’t see." },
      { what: "The stretch while you hold", curve: "spring", because: "You can let go at any moment, and it springs from wherever it’s stretched to." },
    ],
  },

  copy: {
    story: {
      moment: "You copy a link, and a toast at the bottom of the screen says Copied, nowhere near where you clicked.",
      world: "Copy buttons sit on every code block, link and key. Most confirm with a toast, or not at all.",
      grows: "The toast is somewhere else, so your eye leaves what you were doing to read one word. Do that all afternoon and it adds up.",
      turn: "The obvious fix is no confirmation. Then you paste it somewhere to check.",
      day: "It’s the same icon, in the same place.",
      win: {
        goal: "Fewer pastes of the wrong thing.",
        measure: "How often someone clicks copy twice in a row.",
      },
      ask: "Where else does an app tell you something somewhere other than where you looked?",
    },
    curves: [
      { what: "The check arriving", curve: "ease-out", because: "It’s arriving. A little blur hides the swap." },
      { what: "The icon coming back", curve: "ease-out", because: "Arriving too, once the check has been read." },
    ],
  },

  hold: {
    story: {
      moment: "You go to delete a clip and hit the project instead. A box asks if you’re sure, and you say yes, because you always say yes.",
      world: "Anything destructive gets a dialog, and people learn to click straight through it.",
      grows: "The more often it asks, the less the question means. The one time it matters, the click is automatic.",
      turn: "The obvious fix is a harder dialog: type the name to confirm. That’s right for deleting an account and far too much for everything else.",
      day: "It’s the button you’d press anyway, held instead of tapped. Letting go is how you say no.",
      win: {
        goal: "Fewer accidents, with no extra step for people who meant it.",
        measure: "How often something deleted gets restored within a minute.",
      },
      ask: "Which deletes in your product get undone the most?",
    },
    curves: [
      { what: "The fill", curve: "linear", because: "It stands for how long you’ve held. Halfway across is halfway there." },
      { what: "Draining when you let go", curve: "linear", because: "Time again, run backwards three times faster, so changing your mind feels instant." },
    ],
  },

  digits: {
    story: {
      moment: "A total changes from 99 to 120, and every digit jumps at once. You’re not sure what changed, or by how much.",
      world: "Numbers change on screen all the time: totals, prices, counters.",
      grows: "A number that just swaps gives no sense of how far it moved. One that rolls past its answer shows the wrong number for most of a second.",
      turn: "The obvious fix is a counter that ticks through every value. It’s slow for big changes, and every value on the way is a wrong one.",
      day: "It’s a number in the same place. Only how it changes is new.",
      win: {
        goal: "Changes people notice, and believe.",
        measure: "Hard to count directly. The nearest is how often people check a total again after it changes.",
      },
      ask: "Which number in your app changes most often while someone’s looking at it?",
    },
    curves: [
      { what: "Each digit rolling", curve: "spring", because: "The number can change again mid-roll, so each digit goes on from where it is. No overshoot, because an overshoot is a wrong number." },
    ],
  },

  toast: {
    story: {
      moment: "Three exports finish at once, and three notifications pile up in the corner, on top of your timeline.",
      world: "Apps tell you things in toasts: saved, exported, failed. They stack up in a corner.",
      grows: "Several at once become a column that covers your work, or they replace each other before you’ve read them.",
      turn: "The obvious fix is one at a time, in a queue. Then the third one turns up after you’ve moved on.",
      day: "The same corner, the same messages. Hover to read them all.",
      win: {
        goal: "Messages that get read without getting in the way.",
        measure: "How often people open the stack, and how often a toast’s button gets used.",
      },
      ask: "How many messages does Cardboard show at once when the Director is busy?",
    },
    curves: [
      { what: "A new one coming in", curve: "spring", because: "Another can arrive before it’s settled." },
      { what: "Fanning out on hover", curve: "spring", because: "Your pointer can leave halfway, and it closes from there." },
    ],
  },

  tabs: {
    story: {
      moment: "You switch tabs, and the highlight blinks from one to the other. You’re not sure which way you went.",
      world: "Every app has tabs.",
      grows: "When the highlight jumps, nothing tells you where you came from. With a lot of tabs, that’s a small moment of being lost, every time.",
      turn: "The obvious fix is a fade. It’s smooth, and it still doesn’t travel.",
      day: "The same tabs. The pill just travels.",
      win: {
        goal: "Getting around without thinking about it.",
        measure: "Hard to count. The closest is how often people click straight back to the tab they just left.",
      },
      ask: "Do people lose their place between Cardboard’s panels?",
    },
    curves: [
      { what: "The pill moving", curve: "spring", because: "You can click another tab before it arrives, and it turns from where it is." },
      { what: "The front edge", curve: "spring", because: "A quicker spring than the back edge, so the pill stretches the way it’s going." },
    ],
  },

  island: {
    story: {
      moment: "You start an export. A progress bar appears in one corner, a toast in another when it’s done, and then you go and find the file.",
      world: "Apps report work in the background in different places: a bar here, a toast there, a badge somewhere else.",
      grows: "Three different things for one job means three places to look.",
      turn: "The obvious fix is one progress bar for everything. A bar can’t tell you it’s finished and hand you the file.",
      day: "It sits at the top, the same small pill, out of the way until there’s something to say.",
      win: {
        goal: "Knowing what the app is doing without going to look.",
        measure: "How often people open an export from the card instead of finding the file.",
      },
      ask: "Where does Cardboard tell you an export has finished today?",
    },
    curves: [
      { what: "The shape", curve: "spring", because: "The news can change while it’s growing, an export can finish early, so it turns round from wherever it is." },
      { what: "The words arriving", curve: "ease-out", because: "They’re arriving." },
      { what: "The words leaving", curve: "ease-in", because: "They used to fade out the way they faded in. Leaving should ease in, and in half the time, so the old words are gone before the new ones land." },
    ],
  },

  gooey: {
    story: {
      moment: "You press a plus, and three buttons appear around it. Where did they come from?",
      world: "On phones, a floating plus that opens into more buttons is common.",
      grows: "When they simply appear, nothing ties them to the button you pressed.",
      turn: "The obvious fix is to fan them out one after another. That shows the order, not where they came from.",
      day: "It’s the same plus. The actions come out of it and go back into it.",
      win: {
        goal: "A moment of play in something used rarely, at no cost to anyone.",
        measure: "Whether people find what’s inside: taps on the actions after it opens.",
      },
      ask: "How rarely does something have to be used before it’s allowed to be playful?",
    },
    curves: [
      { what: "Coming out", curve: "spring", because: "Press again before they’re out, and they go back from wherever they are." },
      { what: "Going back in", curve: "spring", because: "The same spring, the other way." },
    ],
  },

  beam: {
    story: {
      moment: "You’re typing to an AI, and its prompt box looks exactly like a search box.",
      world: "AI inputs need to show they’re there and listening: a glow, a ring, a light.",
      grows: "Too much and you can’t type next to it. Too little and it’s a text box.",
      turn: "The obvious fix is a pulsing border. A pulse asks for attention every second you’re trying to type.",
      day: "It’s the prompt box, the same size, in the same place.",
      win: {
        goal: "People knowing at a glance where to talk to the agent.",
        measure: "Time from opening a project to the first message.",
      },
      ask: "Should the Director’s chat box look different from a search box at all?",
    },
    curves: [
      { what: "The light going round", curve: "linear", because: "It never stops. An even speed keeps it in the corner of your eye, where a pulse would pull it to the middle." },
    ],
  },

  swipe: {
    story: {
      moment: "You flick a card away, a short quick flick, and it slides back as if you hadn’t meant it.",
      world: "Swiping away is everywhere: notifications, cards, emails.",
      grows: "When it only checks how far you dragged, quick flicks fail. People learn to drag slowly and far, which is slower and less sure.",
      turn: "The obvious fix is a shorter distance. Then slow drags dismiss by accident.",
      day: "The same card, the same swipe.",
      win: {
        goal: "Swipes that work the first time.",
        measure: "How often a swipe is made again straight after one that came back.",
      },
      ask: "Where in your app do people swipe twice?",
    },
    curves: [
      { what: "The card under your finger", curve: "none", because: "It moves exactly as you do." },
      { what: "Letting go", curve: "spring", because: "It leaves, or comes back, at the speed your finger had." },
    ],
  },

  rubber: {
    story: {
      moment: "You drag a slider to the end and keep going, and it just stops, as if it froze.",
      world: "Sliders end. Lists on the iPhone have stretched past their ends since the first one.",
      grows: "A hard stop reads as broken, and you drag again to check.",
      turn: "The obvious fix is to clamp it neatly at the end. That is the hard stop.",
      day: "It’s a slider.",
      win: {
        goal: "Controls that feel finished.",
        measure: "Hard to count. The nearest is how often people drag past the end twice.",
      },
      ask: "Which of your controls has a hard edge?",
    },
    curves: [
      { what: "Past the end", curve: "none", because: "It still follows your finger, with less and less give the further you go." },
      { what: "Snapping back", curve: "spring", because: "It starts from wherever you let go, with the speed you had." },
    ],
  },

  nextcut: {
    story: {
      moment: "You’re taking the ums out of a long talk. Find one, cut it, close the gap. Then the next. You knew where it was before you got there.",
      world: "Anyone doing the slow part of editing: ums, breaths, false starts, retakes. Code editors guess your next line and you press Tab. Video tools have nothing like it, and Cardboard says so itself: guessing the next edit is number five on its list of hard problems.",
      grows: "Each cut is easy. The cost is attention. Every stop to make one is a moment you’re not listening to the film, and by the end you’re hearing waveforms, not sentences.",
      turn: "The obvious fix is to do them all at once: one button, every um gone. But some of them are how someone talks, and a batch you didn’t watch is a batch you have to check.",
      day: "It’s Tab, the same as in a code editor, and Escape says no. You keep watching at the speed you were watching, and each cut is ready when you reach it.",
      win: {
        goal: "The dull edits done at the speed of watching, so the time goes on the ones that need you. That’s the flow Cardboard’s list says a prediction mustn’t break.",
        measure: "How many suggestions get taken, how many get undone straight after, and how long people watch without stopping.",
      },
      ask: "The stripes here turn up about three seconds early. How far ahead could Cardboard’s model know the next edit, and how sure would it be?",
    },
    curves: [
      { what: "The playhead", curve: "linear", because: "It’s time. It plays at the film’s own speed, and stops at a suggestion you haven’t answered." },
      { what: "The stripes", curve: "spring", because: "They come and go as you get closer, or say no, so they head for either from wherever they are." },
      { what: "The gap closing after Tab", curve: "spring", because: "The next Tab can come before it’s shut, and the next cut starts from where this one is." },
    ],
  },

  merge: {
    story: {
      moment: "You spent the morning on your cut. The Director made its own version of it. Now there are two, and you can’t tell what it changed without watching both.",
      world: "Anyone who works on a film with someone else, a person or an agent. Code has git: two versions side by side, with plus and minus signs. Video has file names. Version control is number ten on Cardboard’s list of hard problems for exactly this.",
      grows: "Two cuts become three when you take half of each by hand. Every change you copy across is a chance to drop one, and nobody remembers afterward which version had the good opening.",
      turn: "The obvious fix is code’s diff: two columns, red and green. A timeline isn’t lines of text, though. What you want to see is that the hook moved to the front, and two columns of clips leave you to find that yourself.",
      day: "It sits where you’d compare two versions anyway. Your clips are still your clips. Drag down through them to watch one cut turn into the other, and switch off the changes you don’t want.",
      win: {
        goal: "Working in parallel without losing work: you and the Director, or you and a teammate, on the same film.",
        measure: "How often a merge keeps some of the other cut’s changes but not all of them. Accept or reject can’t do that, so it’s the number that shows this was needed.",
      },
      ask: "When two people need to change the same film in Cardboard, how do they take turns today, and what gets lost between them?",
    },
    curves: [
      { what: "Dragging through the cuts", curve: "spring", because: "One so quick, 0.07 seconds, that it only takes the edge off the steps between frames. Otherwise it’s your hand." },
      { what: "Letting go", curve: "spring", because: "It keeps the speed you let go at, works out which cut you were heading for, and settles there. You threw it, so it gets a little bounce." },
      { what: "A change switched off", curve: "spring", because: "The cut closes up without it, and you can switch it back on halfway." },
    ],
  },

  timeline: {
    story: {
      moment: "You’re hunting for the frame where the cut should go. You get close, and the playhead jumps to a different one.",
      world: "Everyone who edits scrubs. Editors have had snapping for years, as a switch: on, and the playhead jumps to the nearest cut; off, and you find the frame by hand.",
      grows: "With it on, you can’t land just beside a cut. With it off, you can’t land on one. So it gets switched on and off all day, a shortcut to remember for the one thing a playhead should get right.",
      turn: "The obvious fix is a smaller snapping distance. A snap that jumps still jumps, though: the frame changes under your hand, and a bounce on landing flashes a wrong one on the way.",
      day: "It’s the playhead, dragged the way you already drag it. Near a cut it helps for the last few pixels. Keep going and it lets go. There’s no switch.",
      win: {
        goal: "Fewer small corrections. A playhead you trust is one you don’t keep nudging a frame either way.",
        measure: "How often a drag is followed by stepping frame by frame, and how often snapping gets switched off.",
      },
      ask: "Do Cardboard’s users scrub by hand much, or mostly ask the Director to take them to a moment?",
    },
    curves: [
      { what: "Dragging in open space", curve: "none", because: "Locked to your hand. Only the pull near a cut is sprung." },
      { what: "The pull onto a cut", curve: "spring", because: "Whether it ends on the cut depends on whether you keep pulling, so its finish isn’t fixed. No bounce: an overshoot here is a wrong frame." },
    ],
  },

  thinking: {
    story: {
      moment: "You ask for an edit and get a spinner. Ten seconds in, you can’t tell whether it’s nearly done or stuck.",
      world: "Anyone who works with an agent waits for it, many times a day. Most chat apps show a spinner or three dots, which say one thing: not yet.",
      grows: "A wait you can’t read feels longer than it is. And a wait that might be stuck is one people interrupt, to ask again.",
      turn: "The obvious fix is a progress bar. But an agent doesn’t know how far along it is, so a bar would be a guess with a percentage on it.",
      day: "It’s where the spinner was. The steps are what the agent is doing anyway, said out loud, one line at a time.",
      win: {
        goal: "People staying with the agent through the wait, instead of leaving or starting over.",
        measure: "How often a request gets canceled, or sent again, before it finishes.",
      },
      ask: "What does the Director know about its own progress while it works, and how much of that could it say?",
    },
    curves: [
      { what: "The shimmer on the current line", curve: "linear", because: "It stands for time: the work is still going. An even speed says that, where easing would make it pulse." },
      { what: "Each new line", curve: "ease-out", because: "It’s arriving, so it comes in quickly and settles." },
      { what: "The results", curve: "ease-out", because: "Arriving too, 40 milliseconds apart, so three read as three." },
    ],
  },

  orb: {
    story: {
      moment: "You’ve asked the assistant something out loud, and it’s gone quiet. Is it listening, thinking, or did it stop?",
      world: "Voice assistants show they’re there with a shape: a ring, a blob, a ball of light. With no words, the shape has to say whether it’s resting, listening or thinking.",
      grows: "Get it wrong and people talk over it, or wait for nothing. And a shape that snaps between moods looks like a different thing each time, so people stop reading it.",
      turn: "The obvious fix is a different animation for each state. Swapping between them is the snap.",
      day: "It sits wherever the assistant does. How you talk to it doesn’t change; it just shows its state gradually, the way a face does.",
      win: {
        goal: "Fewer moments where a person and the assistant talk over each other, or both wait.",
        measure: "How often someone speaks while it’s still answering, or goes quiet waiting for an answer that isn’t coming.",
      },
      ask: "When does a presence like this earn its place next to the Director, and when is the chat enough?",
    },
    curves: [
      { what: "The turn", curve: "linear", because: "It’s always going. An even speed says it’s there, not that something happened." },
      { what: "Changing mood", curve: "spring", because: "A new mood can come before the last one’s finished, and a spring blends from wherever the dots are." },
    ],
  },

  waves: {
    story: {
      moment: "You need something behind a title. A flat color looks cheap, and stock footage looks like stock footage.",
      world: "Title cards, intros and lower thirds all need something behind the words.",
      grows: "Anything with life in it fights the words on top. Anything calm is dull.",
      turn: "The obvious fix is a blurred photo. It’s still a photo, and it doesn’t move.",
      day: "It’s a background layer, used like an image.",
      win: {
        goal: "Backgrounds that don’t need a stock library.",
        measure: "How many titles use one.",
      },
      ask: "Would Cardboard’s users want shaders as backgrounds, or as looks on their own footage?",
    },
    curves: [
      { what: "The folds", curve: "linear", because: "They’re drawn from time itself. Easing would make them pulse." },
    ],
  },

  ring: {
    story: {
      moment: "You’re talking to an assistant, and the ring that’s meant to show it’s listening twitches at every sound.",
      world: "Voice interfaces show you they can hear you: a bar, a wave, a ring.",
      grows: "Raw sound is jagged. Drawn as it is, the ring looks electrocuted.",
      turn: "The obvious fix is to smooth it a lot. Then it’s late, and it looks as if it isn’t listening.",
      day: "It sits where the microphone button is.",
      win: {
        goal: "People trusting that it heard them.",
        measure: "How often people say the same thing twice.",
      },
      ask: "How much lag can a level meter have before it feels like it isn’t listening?",
    },
    curves: [
      { what: "Following your voice", curve: "spring", because: "The level changes every frame, and a spring follows from where it is without the jitter." },
      { what: "The drift in silence", curve: "linear", because: "It’s time passing, so it never eases." },
    ],
  },

  pixels: {
    story: {
      moment: "You’ve asked for an image, and you’re staring at a gray box with a spinner in it.",
      world: "Generated images take seconds. Most apps show a spinner or a blurred placeholder while you wait.",
      grows: "The wait is dead time, and when the picture pops in, it’s a jolt.",
      turn: "The obvious fix is a skeleton. It’s still gray, and it still pops.",
      day: "It sits where the image will be.",
      win: {
        goal: "Waits that don’t feel like waiting.",
        measure: "How often people leave, or ask again, before the image arrives.",
      },
      ask: "How long do Cardboard’s generations take, and what do people look at in the meantime?",
    },
    curves: [
      { what: "The shimmer while it waits", curve: "linear", because: "It stands for time: still working." },
      { what: "The loader turning into the picture", curve: "ease-in-out", because: "One thing turning into another, over 1.8 seconds, half in order and half by chance." },
    ],
  },
};
