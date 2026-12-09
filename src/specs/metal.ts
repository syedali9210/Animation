import { dedent } from "./code";
import { damping, noBounce, num, response, springLines, springy } from "./helpers";
import type { Spec } from "./types";

export const mercury: Spec = {
  id: "mercury",
  name: "Mercury",
  shelf: "SwiftUI",
  tagline: "Four icons made of one drop",
  params: [
    num("reach", "Stretch", [40, 180, 1], { tuned: 124, villain: 60, unit: "px", role: "distance", note: "How far you can pull before it lets go. Long enough to start wondering whether it will." }),
    num("drops", "Drops", [0, 6, 1], { tuned: 5, villain: 0, role: "amount", note: "How many it throws off when it changes. They come straight back, so nothing is lost." }),
    num("goo", "Stickiness", [0.05, 0.6, 0.01], { tuned: 0.34, villain: 0.06, role: "amount", note: "How far apart two bits can be and still want to be one bit." }),
    num("rainbow", "Rainbow", [0, 1, 0.01], { tuned: 0.5, villain: 0, role: "amount", note: "Oil on water, only where it curves away from you. All the way up it’s a soap bubble." }),
    response({ tuned: 0.62, villain: 1.1, note: "Slower than a button, because metal is heavy." }),
    damping({ tuned: 0.55, villain: 1.2, note: "Low. A drop that stops dead isn’t a drop." }),
    { key: "tint", label: "Metal", type: "color", tuned: "#ffffff", villain: "#ffffff", note: "White is chrome. Try gold." },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Melt" },
  line: springLines("swiftui"),
  code: {
    swiftui: (c) => dedent(`
      import SwiftUI

      struct Mercury: View {
          @State private var icon = 0.0
          @State private var pull = CGSize.zero
          private let heavy = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})

          var body: some View {
              Rectangle()
                  .modifier(Liquid(icon: icon, pull: pull))
                  .frame(width: 340, height: 340)
                  .gesture(
                      DragGesture(minimumDistance: 8)
                          .onChanged { pull = $0.translation }
                          .onEnded { _ in withAnimation(heavy) { pull = .zero } }
                  )
                  .onTapGesture { withAnimation(heavy) { icon += 1 } }
                  .sensoryFeedback(.impact(flexibility: .soft), trigger: icon)
          }
      }

      /// Animatable, so the spring moves the shader’s numbers and not just a frame.
      struct Liquid: ViewModifier, Animatable {
          var icon: Double
          var pull: CGSize

          var animatableData: AnimatablePair<Double, CGSize.AnimatableData> {
              get { .init(icon, pull.animatableData) }
              set { (icon, pull.animatableData) = (newValue.first, newValue.second) }
          }

          func body(content: Content) -> some View {
              TimelineView(.animation) { clock in
                  content.colorEffect(ShaderLibrary.mercury(
                      .boundingRect, .float(clock.date.timeIntervalSinceReferenceDate),
                      .float(icon), .float2(pull), .color(Color(hex: "${c.s("tint")}"))
                  ))
              }
          }
      }

      // Mercury.metal

      /// Two shapes that would rather be one.
      float melt(float a, float b) {
          const float goo = ${c.n("goo")};
          float h = max(goo - abs(a - b), 0.0) / goo;
          return min(a, b) - h * h * h * goo / 6.0;
      }

      [[ stitchable ]] half4 mercury(float2 at, half4, float4 box, float time, float icon, float2 pull, half4 tint) {
          float2 p = (at - box.zw / 2) / 100, hand = pull / 100;

          float d = melt(shape(p, floor(icon)), shape(p, ceil(icon)), fract(icon));
          if (length(hand) < ${c.n("reach", { mul: 0.01 })}) d = melt(d, strand(p, hand));   // Still attached
          d = melt(d, length(p - hand) - 0.23);
          if (d > 0) return 0;

          // How far in from the edge is how high it is. The slope says which bit of the room it reflects.
          float3 n = slope(p, d, time);
          half3 c = room(reflect(float3(0, 0, -1), n)) * tint.rgb;
          return half4(c + film(n.z) * ${c.n("rainbow")}, 1);
      }
    `),
  },
  explainer: {
    what: "A drop of chrome that can’t decide what it is. Tap it and it melts from play to pause to a heart to a star. Pull on it and a bit comes away in your hand, until you let go and it runs home.",
    villain: "Badly tuned, it has the same four icons and the same metal. Nothing sticks to anything, nothing splashes, and it takes a full second to crossfade. It’s a picture of chrome. You’d never think to pull on it.",
    why: [
      { title: "It never swaps", body: "Most icon buttons take one picture away and put another down. Here there’s only ever one thing, and it’s always on its way somewhere. You can tap it four times in a second and it just goes." },
      { title: "It’s heavier than it looks", body: "It overshoots, it ripples where you touched it, and the splash arrives after you’ve let go. None of that is needed to change an icon. All of it is needed to believe in one." },
      { title: "You find out by playing", body: "Nothing tells you it can be pulled apart. The strand does, the first time your finger slips." },
    ],
    how: "Each icon is a distance field, which is a sum that says how far you are from its edge. Adding two of them with a soft minimum is what melts them together. How deep you are inside becomes a height, the height becomes a slope, and the slope picks a spot in a room that’s also made of sums. In the Mac app it’s one SwiftUI rectangle with one Metal shader on it. There’s no image and no model.",
    behind: "It was going to be a play button. The chrome was an afterthought, to see whether the edges were right, and it was so much better than the thing being tested that the thing being tested was thrown away.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    springy(0.8),
    { rule: "spring", key: "damping", ok: (v) => v.damping <= 0.8, say: (v) => `Damping is ${v.damping}, so it sets like concrete. A drop should wobble.` },
    { rule: "interrupt", key: "reach", ok: (v) => v.reach >= 80, say: (v) => `It snaps after ${v.reach} px, before you’ve felt it stretch.` },
  ],
  tryIt: ["goo", "reach"],
};

export const payment: Spec = {
  id: "payment",
  name: "Payment",
  shelf: "SwiftUI",
  tagline: "One button, all the way to paid",
  params: [
    num("bank", "Bank takes", [0.1, 3, 0.1], { tuned: 1.4, villain: 3, unit: "s", note: "You don’t get to choose this one. Try all of it, because your customers will." }),
    num("least", "Least wait", [0, 1500, 50], { tuned: 600, villain: 0, unit: "ms", role: "duration", note: "Even if the bank answers at once. Money that moves in no time looks like it didn’t move." }),
    num("tick", "Tick", [0.1, 1.2, 0.02], { tuned: 0.36, villain: 1.1, unit: "s", role: "duration", note: "How long the tick takes to draw. Quick, because you’re holding your breath." }),
    num("wave", "Wave", [200, 2000, 20], { tuned: 720, villain: 260, unit: "px/s", role: "speed", note: "How fast the good news crosses the screen. About a second, top to bottom." }),
    num("bend", "Bend", [0, 60, 1], { tuned: 24, villain: 0, unit: "px", role: "distance", note: "How far it pushes things aside on its way past." }),
    response({ tuned: 0.42, villain: 1.1, note: "The button closing up, and the sheet making room." }),
    damping({ tuned: 0.82, villain: 0.35, note: "Hardly any bounce. It’s somebody’s money." }),
    { key: "answer", label: "Bank says", type: "select", options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }], tuned: "yes", villain: "yes", note: "No is a design too. It only says it the first time." },
    { key: "light", label: "Light", type: "color", tuned: "#ff8a4c", villain: "#ff8a4c", note: "The sky, and the light that runs round the button." },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Button" },
  line: springLines("swiftui"),
  code: {
    swiftui: (c) => dedent(`
      import SwiftUI

      struct Checkout: View {
          enum Step { case ready, waiting, paid, declined }
          @State private var step = Step.ready
          @State private var mark = 0.0
          @State private var paidAt: Date?
          @Namespace private var same
          private let spring = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})

          var body: some View {
              TimelineView(.animation(paused: paidAt == nil)) { clock in
                  ZStack(alignment: .bottom) {
                      Film()
                      sheet
                  }
                  .compositingGroup()   // All one layer, or the shader runs once for each of them.
                  .layerEffect(
                      ShaderLibrary.goodNews(.float2(180, 690), .float(wave(clock.date)), .float(${c.n("bend")})),
                      maxSampleOffset: CGSize(width: ${c.n("bend")}, height: ${c.n("bend")})
                  )
              }
              .sensoryFeedback(trigger: step) { _, now in
                  now == .paid ? .success : now == .declined ? .error : nil
              }
          }

          /// There’s one price and one button. They only ever move.
          private var sheet: some View {
              VStack(spacing: 24) {
                  if step != .ready {
                      Text("$24").font(.system(size: 56, weight: .semibold))
                          .matchedGeometryEffect(id: "price", in: same)
                  }
                  Button(action: pay) {
                      ZStack {
                          Capsule().fill(step == .paid ? .green : step == .declined ? .red : .black)
                          switch step {
                          case .ready: Text("Pay $24").matchedGeometryEffect(id: "price", in: same)
                          case .waiting: Spinner()
                          case .paid: Tick().trim(to: mark).stroke(lineWidth: 5)
                          case .declined: Image(systemName: "xmark")
                          }
                      }
                      .frame(width: step == .ready ? 296 : 58, height: 58)
                  }
                  .disabled(step == .waiting)   // Nobody pays twice.
              }
          }

          private func pay() {
              withAnimation(spring) { step = .waiting }
              Task {
                  // Never quicker than this, however quick the bank is.
                  async let least: Void = Task.sleep(for: .milliseconds(${c.n("least")}))
                  let isPaid = await bank.charge(24)
                  try? await least

                  // The tick, the sound and the buzz, all on the one frame.
                  withAnimation(spring) { step = isPaid ? .paid : .declined }
                  if !isPaid { return }
                  withAnimation(.easeOut(duration: ${c.n("tick")})) { mark = 1 }
                  paidAt = .now
              }
          }

          private func wave(_ now: Date) -> Double {
              paidAt.map { now.timeIntervalSince($0) * ${c.n("wave")} } ?? 0
          }
      }

      // GoodNews.metal

      [[ stitchable ]] half4 goodNews(float2 at, SwiftUI::Layer screen, float2 tick, float reach, float bend) {
          float2 away = at - tick;
          float far = length(away);
          float crest = exp(-pow((far - reach) / 40, 2));

          // Everything leans away from the wave as it goes by,
          half4 color = screen.sample(at - away / max(far, 1.0) * crest * bend);
          // and catches a little light.
          return color + half4(1, 0.95, 0.85, 0) * crest * 0.15;
      }
    `),
  },
  explainer: {
    what: "Paying for something, from the tap to the receipt. The button closes into a circle and waits for the bank. When the bank says yes it turns into a tick, and the thing you paid for comes into focus behind it.",
    villain: "Badly tuned, it shows you the answer the instant you tap, or makes you sit through a bouncing tick that takes longer than the bank did. Either way there’s a second where you don’t know whether your money has gone.",
    why: [
      { title: "It’s one button the whole way", body: "You tapped a thing, so that’s the thing you watch. The button becomes the spinner, and the spinner becomes the tick. The price does the same: out of the button, up to the middle, down to the receipt. The wallet app Family is where I learned that one. If it’s the same thing, it shouldn’t be drawn twice." },
      { title: "It never guesses", body: "The tick waits for the bank, always. But it also waits at least half a second, because a payment that takes no time at all looks like a button that did nothing." },
      { title: "No is a real answer", body: "Set the bank to say no. It shakes its head once, tells you that you haven’t been charged, and hands the button back. Apple’s guidelines for taking cards say much the same: say it didn’t complete, then give people another way." },
      { title: "The tick isn’t the reward", body: "The film is. So the tick starts a wave, and wherever the wave has been, the picture is sharp. You can see exactly what you bought, and which tap bought it." },
    ],
    how: "The sheet is ordinary SwiftUI. A Metal layer effect draws the film, the button and the wave, and bends the words as it goes past. The film isn’t blurred and then unblurred, because that’s slow. Every edge in it is drawn with a softness, and the wave turns the softness off. The sound and the buzz fire on the frame the tick starts, not when it finishes.",
    behind: "The first go at this was a wall of glass you smashed to pay. It was a lot of fun, and no one would ever ship it. So I read how Apple, Stripe and Family do it, and it turns out the boring version is mostly right. It only needed the film.",
  },
  rules: ["spring", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "tick", ok: (v) => v.tick <= 0.6, say: (v) => `The tick takes ${v.tick} s. They’ve been waiting already.` },
    { rule: "ease", key: "least", ok: (v) => v.least >= 300 && v.least <= 1000, say: (v) => (v.least < 300 ? "A quick bank would make the spinner flash. Hold it for half a second." : `You’re making people wait ${v.least} ms for nothing.`) },
    { rule: "spring", key: "wave", ok: (v) => v.wave >= 450, say: () => "The wave is slower than the person. They’ve put the phone down." },
    springy(0.6),
    noBounce("the button wobbles while it’s taking your money"),
  ],
  tryIt: ["answer", "bank"],
};
