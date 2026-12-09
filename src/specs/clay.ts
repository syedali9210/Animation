import { dedent } from "./code";
import { damping, num, response, springLines, springy } from "./helpers";
import type { Spec } from "./types";

export const gift: Spec = {
  id: "gift",
  name: "Gift",
  shelf: "SwiftUI",
  tagline: "A present you can’t wait to open",
  params: [
    num("tip", "Tip", [0, 34, 1], { tuned: 19, villain: 0, unit: "°", role: "amount", note: "How far it tips when its front edge catches. Enough that you think about catching it." }),
    num("camera", "Camera", [0.2, 1.8, 0.05], { tuned: 0.75, villain: 0.2, unit: "s", role: "duration", note: "How long it takes to look down into the box. Slow enough to wonder what’s in it." }),
    num("beat", "Beat before the lid", [0, 900, 10], { tuned: 430, villain: 0, unit: "ms", role: "stagger", note: "The pause between untying it and opening it. All of the anticipation is in here." }),
    num("sparks", "Sparks", [0, 48, 1], { tuned: 20, villain: 48, role: "amount", note: "From each balloon. They’re the money, so they all end up in the balance." }),
    response({ tuned: 0.52, villain: 1.1, note: "About what an iPhone sheet takes." }),
    damping({ tuned: 0.82, villain: 0.45, note: "The sheet and the card settle. The box is the one that gets to bounce." }),
    { key: "paper", label: "Paper", type: "color", tuned: "#aca4ee", villain: "#aca4ee" },
    { key: "ribbon", label: "Ribbon", type: "color", tuned: "#ff6f3e", villain: "#ff6f3e" },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Sheet and card" },
  line: springLines("swiftui"),
  code: {
    swiftui: (c) => dedent(`
      import SwiftUI

      struct GiftSheet: View {
          enum Moment: CaseIterable { case waiting, above, untied, lidOff, card }
          @State private var moment = Moment.waiting
          @State private var balance = 120

          var body: some View {
              VStack(spacing: 14) {
                  ZStack {
                      Present(pose: pose)
                          .opacity(moment == .card ? 0 : 1)
                          .blur(radius: moment == .card ? 16 : 0)

                      if moment == .card {
                          FoilCard(balance: balance)
                              .transition(.blurReplace.combined(with: .scale(0.86)))
                      }
                  }
                  .frame(height: 280)

                  Text(moment == .card ? "$50 from Maya" : "Maya sent you something")
                      .font(.title3.weight(.semibold))
                      .contentTransition(.numericText())

                  Button(moment == .card ? "Done" : "Open it", action: open)
                      .buttonStyle(.borderedProminent)
              }
              .presentationDetents([.height(426)])
              .sensoryFeedback(.impact(flexibility: .soft), trigger: moment)
          }

          private func open() {
              Task {
                  // Look down into it while it comes untied…
                  withAnimation(.spring(response: ${c.n("camera")}, dampingFraction: 0.86)) { moment = .above }
                  try await Task.sleep(for: .milliseconds(${c.n("beat")}))
                  // …and only then take the lid off.
                  withAnimation(.easeIn(duration: 0.75)) { moment = .lidOff }
                  try await Task.sleep(for: .seconds(1.05))
                  withAnimation(.spring(response: ${c.n("response", { mul: 1.2, d: 2 })}, dampingFraction: ${c.n("damping")})) { moment = .card }
                  try await Task.sleep(for: .seconds(1.7))
                  withAnimation(.snappy(duration: 0.95)) { balance += 50 }
              }
          }
      }

      /// The box, the bow, the balloons: one Metal shader, posed with a list of numbers.
      struct Present: View, Animatable {
          var pose: GiftPose
          var animatableData: GiftPose.AnimatableData {
              get { pose.animatableData } set { pose.animatableData = newValue }
          }
          var body: some View {
              Rectangle().colorEffect(ShaderLibrary.clay_gift(.boundingRect, .floatArray(pose.numbers)))
          }
      }
    `),
  },
  explainer: {
    what: "A sheet comes up and a present skids into it, catches its front edge and nearly goes over. Open it and you look straight down as it comes untied, the lid flies past you, and the money floats out as balloons.",
    villain: "Badly tuned, it shows you the same present. It doesn’t tip, the camera snaps, and the lid is off before you’ve seen the bow come undone. You get the fifty dollars without ever having wanted to know what was in the box.",
    why: [
      { title: "It wants to be opened", body: "It skids in too fast, nearly falls over, and rattles when you leave it alone. By the time you press the button you already like it." },
      { title: "You have to wait", body: "Between the bow and the lid there’s a little under half a second where nothing new happens. That’s the part you feel." },
      { title: "The money goes somewhere", body: "Each balloon bursts, and the pieces are pulled into the balance as it counts up. Nothing on screen is only decoration." },
    ],
    how: "There’s no video and no 3D model. The box, the ribbon, the stitching and the balloons are a distance field drawn by one fragment shader, and the card’s reeded glass is another. The physics is ordinary: friction for the skid, a hinge for the tip, springs for everything soft. In the Mac app all of it is SwiftUI, with the same shaders running in Metal.",
    behind: "The balloons were going to be flat numbers. The moment they became foil, with a seam and a sunset to reflect, it stopped being a receipt and started being a birthday.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "spring", key: "tip", ok: (v) => v.tip >= 6, say: () => "It stops dead, so it has no weight." },
    { rule: "ease", key: "beat", ok: (v) => v.beat >= 200 && v.beat <= 700, say: (v) => (v.beat < 200 ? `${v.beat} ms isn’t long enough to wonder what’s inside.` : `After ${v.beat} ms you’ve stopped wondering and started waiting.`) },
    springy(0.7),
  ],
  tryIt: ["tip", "beat"],
};

export const piggy: Spec = {
  id: "piggy",
  name: "Piggy bank",
  shelf: "SwiftUI",
  tagline: "Feed it a coin and it hops",
  params: [
    num("squash", "Squash", [0, 60, 1], { tuned: 35, villain: 0, role: "amount", note: "How hard the coin lands. Soft things change shape, and this is what says the pig is soft." }),
    num("hop", "Hop", [0, 80, 1], { tuned: 34, villain: 70, unit: "px", role: "distance", note: "About a third of its height. Higher and it stops having any weight." }),
    response({ tuned: 0.34, villain: 0.8, note: "One wobble takes a third of a second, about what a fist of clay would do." }),
    damping({ tuned: 0.38, villain: 1, note: "Low, so it jiggles twice before it’s still." }),
    { key: "clay", label: "Clay", type: "color", tuned: "#ff938e", villain: "#ff938e" },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Squash spring" },
  line: springLines("swiftui"),
  code: {
    swiftui: (c) => dedent(`
      import SwiftUI

      struct PiggyBank: View {
          @State private var coins = 0
          @State private var saved = 1_180

          // Everything the pig can do is one spring and one height.
          struct Pose {
              var squash = 1.0
              var height = 0.0
          }

          private let clay = Spring(response: ${c.n("response")}, dampingRatio: ${c.n("damping")})

          var body: some View {
              ZStack {
                  SavingsCard(amount: saved)
                      .rotationEffect(.degrees(coins > 0 ? -3.5 : -13))
                      .offset(y: coins > 0 ? -74 : 46)
                      .animation(.spring(response: 0.5, dampingFraction: 0.7).delay(0.6), value: coins)

                  Pig()
                      .keyframeAnimator(initialValue: Pose(), trigger: coins) { pig, pose in
                          // Shorter means wider. Clay never loses any of itself.
                          pig.scaleEffect(x: 1 / pose.squash.squareRoot(), y: pose.squash, anchor: .bottom)
                              .offset(y: -pose.height)
                      } keyframes: { _ in
                          KeyframeTrack(\\.squash) {
                              SpringKeyframe(${c.L(+(1 - c.v.squash * 0.008).toFixed(2))}, duration: 0.16, spring: clay) // gulp
                              CubicKeyframe(${c.L(+(1 - c.v.squash * 0.004).toFixed(2))}, duration: 0.2)                 // crouch
                              SpringKeyframe(1, duration: 1.2, spring: clay)                // and up
                          }
                          KeyframeTrack(\\.height) {
                              LinearKeyframe(0, duration: 0.36)
                              CubicKeyframe(${c.n("hop")}, duration: 0.21)
                              CubicKeyframe(0, duration: 0.21)
                          }
                      }

                  Coin { coins += 1; withAnimation(.snappy.delay(0.95)) { saved += 60 } }
              }
              .sensoryFeedback(.impact(flexibility: .soft), trigger: coins)
          }
      }

      struct Pig: View {
          // One fragment shader, about two hundred lines: Clay.metal
          var body: some View {
              Rectangle()
                  .colorEffect(ShaderLibrary.clay_piggy(.boundingRect, .color(Color(hex: "${c.s("clay")}"))))
          }
      }

      struct SavingsCard: View {
          var amount: Int
          var body: some View {
              Text(amount, format: .currency(code: "USD").precision(.fractionLength(0)))
                  .font(.system(size: 34, weight: .semibold))
                  .contentTransition(.numericText(value: Double(amount)))
                  .foregroundStyle(.white)
                  .frame(width: 232, height: 146)
                  .background(.pink.gradient, in: .rect(cornerRadius: 20))
          }
      }
    `),
  },
  explainer: {
    what: "Drag the coin onto the pig, or press Save and let it fall. It gulps, squashes, grins and hops, and the money you saved rises out from behind it as a card.",
    villain: "Badly tuned, it’s the same pig made of cardboard. The coin goes in, the picture jumps, and nothing about it changes shape. You get the same information and none of the feeling.",
    why: [
      { title: "A reason to be happy", body: "The pig reacts to your coin before it shows you a number. The feeling comes first, so the number lands on it." },
      { title: "It crouches first", body: "A fifth of a second of getting lower before it jumps. Take that out and it’s being moved. Leave it in and it’s jumping." },
      { title: "It keeps its volume", body: "When it gets shorter it gets wider by the same amount. That’s the whole difference between soft and shrinking." },
    ],
    how: "The pig is one fragment shader. There’s no model and no video, only round shapes melted together and lit like clay. A spring drives how squashed it is, gravity drives the hop, and the ears are a second spring that always arrives late.",
    behind: "The first pig hopped the instant it swallowed. It looked scared. Sixty milliseconds for the gulp and two hundred to crouch turned the same hop into joy.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "spring", key: "squash", ok: (v) => v.squash >= 12, say: () => "It doesn’t give when the coin lands, so it reads as hard plastic." },
    { rule: "spring", key: "hop", ok: (v) => v.hop <= 56, say: (v) => `A ${v.hop} px hop is higher than something this heavy would go.` },
    springy(0.6),
  ],
  tryIt: ["squash", "hop"],
};

export const toaster: Spec = {
  id: "toaster",
  name: "Toaster",
  shelf: "SwiftUI",
  tagline: "Hold it until it’s golden",
  params: [
    num("heat", "Toasting time", [0.3, 4, 0.1], { tuned: 1.6, villain: 0.3, unit: "s", role: "duration", note: "Long enough to want it, short enough to hold your breath for." }),
    num("shiver", "Shiver", [0, 40, 1], { tuned: 12, villain: 0, role: "amount", note: "It grows with the heat, so you can feel that it’s nearly time." }),
    num("pop", "Pop", [200, 800, 10], { tuned: 460, villain: 760, unit: "px/s", role: "speed", note: "How fast the toast leaves. The toaster kicks back with half of it." }),
    response({ tuned: 0.3, villain: 0.8, note: "The body is heavier than the pig’s, so it recovers sooner." }),
    damping({ tuned: 0.4, villain: 1, note: "Two rattles, then still. Metal would be one." }),
    { key: "enamel", label: "Enamel", type: "color", tuned: "#fdf0d9", villain: "#fdf0d9" },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Body spring" },
  line: springLines("swiftui"),
  code: {
    swiftui: (c) => dedent(`
      import SwiftUI

      struct ToasterView: View {
          @State private var heldSince: Date?
          @State private var popped = false
          @State private var pops = 0

          var body: some View {
              TimelineView(.animation(paused: heldSince == nil)) { now in
                  // 0 is cold, 1 is ready. It shakes harder the closer it gets.
                  let heat = heldSince.map { min(1, now.date.timeIntervalSince($0) / ${c.n("heat")}) } ?? 0
                  let shake = heat * ${c.n("shiver", { mul: 0.1 })} * sin(now.date.timeIntervalSinceReferenceDate * 74)

                  ZStack {
                      Toast(done: heat)
                          .rotation3DEffect(.degrees(popped ? 450 : 0), axis: (0, 1, 0))
                          .offset(y: popped ? -116 : heldSince == nil ? 0 : 30)
                          .animation(.spring(duration: 0.95), value: popped)
                          .overlay { if popped { Voucher().transition(.turnOver) } }

                      Toaster(glow: heat)
                          .keyframeAnimator(initialValue: 1.0, trigger: pops) { body, squash in
                              body.scaleEffect(x: 1 / squash.squareRoot(), y: squash, anchor: .bottom)
                          } keyframes: { _ in
                              CubicKeyframe(0.86, duration: 0.06)
                              SpringKeyframe(1, duration: 1, spring: Spring(response: ${c.n("response")}, dampingRatio: ${c.n("damping")}))
                          }
                          .offset(x: shake)

                      Lever(down: heldSince != nil)
                          .gesture(DragGesture(minimumDistance: 0)
                              .onChanged { _ in heldSince = heldSince ?? .now }
                              .onEnded { _ in
                                  popped = heat > 0.2
                                  heldSince = nil
                                  if popped { pops += 1 }
                              })
                          .animation(.spring(response: 0.3, dampingFraction: 0.42), value: heldSince)
                  }
              }
              .sensoryFeedback(.impact(weight: .heavy), trigger: pops)
          }
      }

      // The toast shows you its edge, and on the way back round it's a voucher.
      extension AnyTransition {
          static var turnOver: AnyTransition {
              .modifier(active: Turn(degrees: -90), identity: Turn(degrees: 0))
          }
      }

      struct Turn: ViewModifier {
          var degrees: Double
          func body(content: Content) -> some View {
              content.rotation3DEffect(.degrees(degrees), axis: (0, 1, 0), perspective: 0.6)
          }
      }
    `),
  },
  explainer: {
    what: "Hold the button, or the lever itself. The toaster grits its teeth, glows and shivers harder the longer you wait. Let go and the toast flips out, shows you its edge, and comes round as a voucher.",
    villain: "Badly tuned, there’s no wait. Press, card, done. It’s quicker, and there’s nothing to look forward to, so the card may as well have been there all along.",
    why: [
      { title: "You set the timing", body: "It pops when you let go. Too soon is pale, too long is burnt, and either way it was your call." },
      { title: "Waiting you can feel", body: "The shiver and the glow grow along with the button’s bar, so you can tell how close it is without looking down." },
      { title: "The swap is hidden", body: "Toast becomes card at the one moment the toast is edge-on and too thin to see. Nothing has to fade." },
    ],
    how: "Holding fills a heat value, and everything reads from it: the glow, the shake, the color of the bread, the face. Letting go throws the toast upward, turns it two and a quarter times, and kicks the body down with a spring.",
    behind: "The card used to cross-fade with the toast and looked like two things swapping. Hiding the swap at ninety degrees made it one thing turning over.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "spring", key: "heat", ok: (v) => v.heat >= 0.8, say: (v) => `It’s ready in ${v.heat} s, before there’s time to want it.` },
    { rule: "spring", key: "shiver", ok: (v) => v.shiver >= 4, say: () => "It doesn’t shake, so nothing tells your hand it’s nearly done." },
    springy(0.6),
  ],
  tryIt: ["heat", "shiver"],
};

export const sprout: Spec = {
  id: "sprout",
  name: "Sprout",
  shelf: "SwiftUI",
  tagline: "Hold to rain until it flowers",
  params: [
    num("thirst", "Thirst", [0.5, 5, 0.1], { tuned: 2.2, villain: 0.5, role: "duration", note: "How much rain it takes. Around three seconds of holding." }),
    num("gap", "Gap between leaves", [0, 500, 10], { tuned: 240, villain: 0, unit: "ms", role: "stagger", note: "Two leaves at once is a diagram. One and then the other is growing." }),
    response({ tuned: 0.42, villain: 0.9, note: "How long a leaf takes to unfold." }),
    damping({ tuned: 0.46, villain: 1, note: "It opens a little too far, then remembers." }),
    { key: "petals", label: "Petals", type: "color", tuned: "#ff6f91", villain: "#ff6f91" },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Leaf spring" },
  line: springLines("swiftui"),
  code: {
    swiftui: (c) => dedent(`
      import SwiftUI

      struct SproutView: View {
          @State private var raining = false
          @State private var water = 0.0

          private var blooming: Bool { water >= 1 }
          private let unfold = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})

          var body: some View {
              ZStack {
                  Stem()
                      .trim(to: water)
                      .stroke(.green, style: .init(lineWidth: 12, lineCap: .round))
                      .animation(.spring(response: 0.42, dampingFraction: 0.62), value: water)

                  ForEach(0..<2) { side in
                      Leaf(flipped: side == 1)
                          .scaleEffect(water > 0.34 ? 1 : 0, anchor: side == 0 ? .trailing : .leading)
                          .animation(unfold.delay(Double(side) * ${c.n("gap", { mul: 0.001 })}), value: water > 0.34)
                  }

                  Flower()
                      .foregroundStyle(Color(hex: "${c.s("petals")}"))
                      .scaleEffect(blooming ? 1 : 0)
                      .animation(unfold, value: blooming)

                  Pot(asleep: water == 0, happy: blooming)

                  Cloud()
                      .offset(y: raining ? -110 : -170)
                      .opacity(raining ? 1 : 0)
                      .animation(.spring(response: 0.45, dampingFraction: 0.68), value: raining)
              }
              .onLongPressGesture(minimumDuration: .infinity) {} onPressingChanged: { raining = $0 }
              .task(id: raining) {
                  // A drop every eighth of a second, for as long as you hold.
                  while raining, !blooming, !Task.isCancelled {
                      try? await Task.sleep(for: .milliseconds(120))
                      water = min(1, water + ${c.L(+(0.12 / c.v.thirst).toFixed(3))})
                  }
              }
              .sensoryFeedback(.increase, trigger: water)
              .sensoryFeedback(.success, trigger: blooming)
          }
      }
    `),
  },
  explainer: {
    what: "Press and hold, on the button or the pot. A cloud comes over, the pot wakes up, and each drop pushes the plant a little higher until it flowers and shows you a week of looking after it.",
    villain: "Badly tuned, it grows on a timer. One tap, stem and leaves and flower all arrive together, and the plant would have done the same without you.",
    why: [
      { title: "Every drop counts", body: "Growth follows the rain you made. Let go halfway and it waits for you, exactly that tall." },
      { title: "It was asleep", body: "The pot breathes slowly with its eyes shut until the first drop hits. You woke it, so you stay to see." },
      { title: "One leaf, then the other", body: "A quarter of a second apart, and the stem leans toward each one as it opens." },
    ],
    how: "Drops fall under gravity and each one that lands adds a little water. The stem is a spring chasing that amount, the leaves are springs waiting for the stem, and the flower waits for the water to run out.",
    behind: "It grew smoothly at first, which felt like dragging a slider. Tying it to drops made it grow in small shoves, and that’s the part that looks alive.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "spring", key: "gap", ok: (v) => v.gap >= 80, say: () => "Both leaves open at once, so it assembles when it should grow." },
    { rule: "spring", key: "thirst", ok: (v) => v.thirst >= 1.2, say: () => "It flowers almost straight away. There’s no looking after it." },
    springy(0.7),
  ],
  tryIt: ["thirst", "gap"],
};

export const mood: Spec = {
  id: "mood",
  name: "Mood",
  shelf: "Micro",
  tagline: "A rating that feels it with you",
  params: [
    num("eyes", "Eye contact", [0, 100, 1], { tuned: 80, villain: 0, unit: "%", role: "amount", note: "How closely it watches your thumb. This is most of what makes it somebody." }),
    num("life", "Liveliness", [0, 2, 0.05], { tuned: 1, villain: 0, role: "speed", note: "How fast it breathes and blinks. At nothing it’s a picture." }),
    response({ tuned: 0.36, villain: 1.1, note: "The face arrives just after your thumb does, as if it had to hear you first." }),
    damping({ tuned: 0.62, villain: 1, note: "A little overshoot. It gets slightly sadder than you asked, then composes itself." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Change of face" },
  line: springLines("react", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useRive, useStateMachineInput } from "@rive-app/react-canvas";
      import { motion, useMotionValueEvent, useSpring } from "motion/react";

      export function Mood() {
        const { rive, RiveComponent } = useRive({
          src: "/mood.riv",
          stateMachines: "Mood",
          autoplay: true,
        });
        const mood = useStateMachineInput(rive, "Mood", "mood"); // 0 sad, 50 fine, 100 joy
        const x = useStateMachineInput(rive, "Mood", "x");
        const hop = useStateMachineInput(rive, "Mood", "hop");

        // The face follows your thumb on a spring, so it reacts rather than tracks.
        const feeling = useSpring(50, { stiffness: ${c.k()}, damping: ${c.c()} });
        useMotionValueEvent(feeling, "change", (n) => {
          if (mood) mood.value = n;
        });

        return (
          <form onSubmit={(e) => { e.preventDefault(); hop?.fire(); }}>
            <RiveComponent style={{ width: 360, height: 300 }} />
            <input
              type="range"
              aria-label="How was it?"
              defaultValue={50}
              onInput={(e) => {
                const n = e.currentTarget.valueAsNumber;
                feeling.set(n);
                if (x) x.value = ((n - 50) / 50) * ${c.n("eyes", { mul: 0.01, d: 2 })};
              }}
            />
            <motion.button whileTap={{ scale: 0.965 }}>Send</motion.button>
          </form>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import RiveRuntime
      import SwiftUI

      struct Mood: View {
          @State private var rive = RiveViewModel(fileName: "mood", stateMachineName: "Mood")
          @State private var feeling = 50.0

          var body: some View {
              VStack {
                  rive.view()
                      .frame(width: 360, height: 300)
                      .modifier(Feeling(value: feeling, rive: rive))

                  Slider(value: $feeling, in: 0...100)

                  Button("Send") { rive.triggerInput("hop") }
              }
              // The face follows your thumb on a spring, so it reacts rather than tracks.
              .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: feeling)
          }
      }

      /// Hands every in-between value to Rive, not only the last one.
      struct Feeling: ViewModifier, Animatable {
          var value: Double
          let rive: RiveViewModel
          var animatableData: Double {
              get { value }
              set {
                  value = newValue
                  rive.setInput("mood", value: newValue)
                  rive.setInput("x", value: (newValue - 50) / 50 * ${c.n("eyes", { mul: 0.01, d: 2 })})
              }
          }
          func body(content: Content) -> some View { content }
      }
    `),
  },
  explainer: {
    what: "Drag to say how dinner was. The face goes from a puddle to the sun and watches your thumb the whole way. Send it, and the feeling you left it on becomes a card.",
    villain: "Badly tuned, it has the same faces and no life in it. It doesn’t blink, it doesn’t look at you, and it changes expression a second after you’ve finished asking. Now it’s a form.",
    why: [
      { title: "It takes your side", body: "Most rating screens smile at you while you complain. This one is as sad as you are, and says sorry when you send it." },
      { title: "It looks at your thumb", body: "The eyes follow what you’re doing before the mouth reacts to it. Looking first is how you know something is paying attention." },
      { title: "Everything changes together", body: "Shape, color, brows, mouth and rays all move on one number, so there are no steps between the faces. Every place you can stop is a real expression." },
    ],
    how: "The face is a Rive file, played by Rive’s own runtime. Inside is a state machine with six layers: one blends between three expressions, two aim the eyes, and the others blink, breathe and hop. The slider sets a number and Rive does the rest.",
    behind: "The file is seven kilobytes, and it’s written by a script in this project rather than drawn in Rive’s editor.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    springy(0.6),
    { rule: "spring", key: "life", ok: (v) => v.life >= 0.4, say: () => "It isn’t breathing." },
  ],
  tryIt: ["eyes", "response"],
};
