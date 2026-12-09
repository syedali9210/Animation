import { dedent } from "./code";
import { damping, num, response, springLines, springy } from "./helpers";
import type { Spec } from "./types";

export const swipe: Spec = {
  id: "swipe",
  name: "Swipe to dismiss",
  shelf: "Micro",
  tagline: "Reads where you were going, not where you stopped",
  params: [
    num("threshold", "Threshold", [10, 90, 5], { tuned: 40, villain: 75, unit: "%", role: "distance", note: "Of the card’s width, measured at the projected landing point." }),
    { key: "projection", label: "Project velocity", type: "toggle", tuned: true, villain: false, note: "A flick counts as intent. Without it you have to drag the whole way." },
    response({ tuned: 0.35, villain: 0.7, note: "How it comes back when you change your mind." }),
    damping({ tuned: 0.75, villain: 0.3, note: "One soft overshoot, since your hand put real speed into it." }),
    num("tilt", "Tilt", [0, 16, 1], { tuned: 6, villain: 0, unit: "°", role: "amount", note: "Turns as if held near its bottom edge." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Return spring" },
  line: springLines("react", "react-native", "swiftui"),
  code: {
    react: (c) => dedent(`
      import type { ReactNode } from "react";
      import { animate, motion, useMotionValue, useTransform } from "motion/react";

      const WIDTH = 220;

      export function SwipeCard({ children, onDismiss }: { children: ReactNode; onDismiss: () => void }) {
        const x = useMotionValue(0);
        const rotate = useTransform(x, [-WIDTH, WIDTH], [-${c.n("tilt")}, ${c.n("tilt")}]);

        return (
          <motion.div
            drag="x"
            style={{ x, rotate, width: WIDTH, touchAction: "pan-y" }}
            onDragEnd={(_, { offset, velocity }) => {
              // Where would it land if nothing stopped it?
              const landing = offset.x${c.v.projection ? ` + velocity.x * ${c.L("0.18")}` : ""};
              if (Math.abs(landing) > WIDTH * ${c.n("threshold", { mul: 0.01 })}) {
                animate(x, Math.sign(landing) * WIDTH * 2, { velocity: velocity.x, duration: 0.25, onComplete: onDismiss });
              } else {
                animate(x, 0, { type: "spring", stiffness: ${c.k()}, damping: ${c.c()}, velocity: velocity.x });
              }
            }}
          >
            {children}
          </motion.div>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import type { ReactNode } from "react";
      import { Gesture, GestureDetector } from "react-native-gesture-handler";
      import Animated, {
        runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
      } from "react-native-reanimated";

      const WIDTH = 220;

      export function SwipeCard({ children, onDismiss }: { children: ReactNode; onDismiss: () => void }) {
        const x = useSharedValue(0);

        const pan = Gesture.Pan()
          .onChange((e) => {
            x.value += e.changeX;
          })
          .onEnd((e) => {
            const landing = x.value${c.v.projection ? ` + e.velocityX * ${c.L("0.18")}` : ""};
            if (Math.abs(landing) > WIDTH * ${c.n("threshold", { mul: 0.01 })}) {
              x.value = withTiming(Math.sign(landing) * WIDTH * 2, { duration: 220 }, () => runOnJS(onDismiss)());
            } else {
              x.value = withSpring(0, { stiffness: ${c.k()}, damping: ${c.c()}, mass: 1, velocity: e.velocityX });
            }
          });

        const style = useAnimatedStyle(() => ({
          transform: [{ translateX: x.value }, { rotate: \`\${(x.value / WIDTH) * ${c.n("tilt")}}deg\` }],
        }));

        return (
          <GestureDetector gesture={pan}>
            <Animated.View style={[{ width: WIDTH }, style]}>{children}</Animated.View>
          </GestureDetector>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct SwipeCard<Content: View>: View {
          let onDismiss: () -> Void
          @ViewBuilder let content: () -> Content
          @State private var x: CGFloat = 0
          private let width: CGFloat = 220

          var body: some View {
              content()
                  .frame(width: width)
                  .rotationEffect(.degrees(x / width * ${c.n("tilt")}), anchor: .bottom)
                  .offset(x: x)
                  .gesture(
                      DragGesture()
                          .onChanged { x = $0.translation.width }
                          .onEnded { drag in
                              ${c.v.projection ? `// SwiftUI already projects the landing point for us.
                              let landing = drag.${c.L("predictedEndTranslation")}.width` : `let landing = drag.${c.L("translation")}.width`}
                              let dismiss = abs(landing) > width * ${c.n("threshold", { mul: 0.01 })}
                              withAnimation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) {
                                  x = dismiss ? (landing > 0 ? 1 : -1) * width * 2 : 0
                              } completion: {
                                  if dismiss { onDismiss() }
                              }
                          }
                  )
          }
      }
    `),
  },
  explainer: {
    what: "Drag the card and it follows your finger exactly. Let go slowly and it returns. Flick it, even a short flick, and it leaves. The ring underneath shows where it thinks you were aiming.",
    villain: "Badly tuned, it only checks distance. You flick hard, it travels a third of the way, stops, and bounces back as though you hadn’t meant it. So you do it again, slower, like explaining something.",
    why: [
      { title: "Intent is velocity", body: "A fast, short flick and a slow, long drag mean the same thing. Projecting the landing point is how you treat them the same." },
      { title: "One to one", body: "While your finger is down there’s no spring and no easing. Any lag between the hand and the card breaks the illusion." },
      { title: "The exit keeps your speed", body: "When it leaves, it leaves at the speed you threw it. Hard throws look hard." },
    ],
    how: "On release we take the position plus velocity times 0.18 seconds and ask where that lands. Past 40 percent of the card’s width it goes, carrying its velocity. Otherwise the spring brings it home, also carrying its velocity.",
    behind: "A separate velocity threshold is the usual fix: dismiss if far enough or fast enough. It has a dead zone in the middle, for medium drags at medium speed. One projected number removes the corner.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "spring", key: "projection", ok: (v) => v.projection, say: () => "Velocity is ignored, so a flick does nothing unless you also drag far." },
    { rule: "spring", key: "threshold", ok: (v) => v.threshold <= 60, say: (v) => `A ${v.threshold}% threshold makes people drag the card nearly off themselves.` },
    springy(0.55),
  ],
  tryIt: ["threshold", "damping"],
};

export const rubber: Spec = {
  id: "rubber",
  name: "Rubber slider",
  shelf: "Micro",
  tagline: "Pulls past the end, then snaps back",
  params: [
    num("give", "Give", [0, 1, 0.05], { tuned: 0.55, villain: 0, role: "amount", note: "How much of your pull gets through. Apple’s scroll views use about this." }),
    num("max", "Most stretch", [0, 60, 2], { tuned: 30, villain: 0, unit: "px", role: "distance", note: "It approaches this and never reaches it, which is what reads as elastic." }),
    response({ tuned: 0.32, villain: 0.6, note: "Snaps back about as fast as you’d let go." }),
    damping({ tuned: 0.55, villain: 0.25, note: "Rubber bounces. This is the piece that gets to." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Snap-back spring" },
  line: springLines("react", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useRef } from "react";
      import { animate, motion, useMotionValue, useTransform } from "motion/react";

      const WIDTH = 240, MAX = ${c.n("max")}, GIVE = ${c.n("give")};

      // The further you pull, the less it moves.
      const band = (d: number) => (MAX > 0 ? (1 - 1 / ((d * GIVE) / MAX + 1)) * MAX : 0);

      export function RubberSlider() {
        const ref = useRef<HTMLDivElement>(null);
        const value = useMotionValue(0.5);
        const over = useMotionValue(0); // signed pixels past either end
        const fill = useTransform(value, (v) => \`inset(0 \${(1 - v) * 100}% 0 0)\`);
        const scaleX = useTransform(over, (o) => 1 + Math.abs(o) / WIDTH);
        const scaleY = useTransform(over, (o) => 1 - (Math.abs(o) / WIDTH) * 0.9);
        const x = useTransform(over, (o) => o / 2);

        const move = (clientX: number) => {
          const raw = clientX - ref.current!.getBoundingClientRect().left;
          value.set(Math.min(1, Math.max(0, raw / WIDTH)));
          over.set(raw > WIDTH ? band(raw - WIDTH) : raw < 0 ? -band(-raw) : 0);
        };

        return (
          <div
            ref={ref}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e.clientX); }}
            onPointerMove={(e) => { if (e.buttons) move(e.clientX); }}
            onPointerUp={() => animate(over, 0, { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} })}
            style={{ width: WIDTH, touchAction: "none" }}
          >
            <motion.div style={{ x, scaleX, scaleY, height: 48, borderRadius: 16, overflow: "hidden" }}>
              <motion.div style={{ clipPath: fill, height: "100%", background: "white" }} />
            </motion.div>
          </div>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct RubberSlider: View {
          @Binding var value: Double
          @State private var over: CGFloat = 0
          private let width: CGFloat = 240, most: CGFloat = ${c.n("max")}, give: CGFloat = ${c.n("give")}

          var body: some View {
              ZStack(alignment: .leading) {
                  Rectangle().fill(Color(white: 0.2))
                  Rectangle().fill(.white).frame(width: width * value)
              }
              .frame(width: width, height: 48)
              .clipShape(.rect(cornerRadius: 16))
              .scaleEffect(x: 1 + abs(over) / width, y: 1 - abs(over) / width * 0.9)
              .offset(x: over / 2)
              .gesture(
                  DragGesture(minimumDistance: 0)
                      .onChanged { drag in
                          let raw = drag.location.x
                          value = min(1, max(0, raw / width))
                          over = raw > width ? band(raw - width) : raw < 0 ? -band(-raw) : 0
                      }
                      .onEnded { _ in
                          withAnimation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) { over = 0 }
                      }
              )
              .sensoryFeedback(.impact(weight: .medium), trigger: value == 0 || value == 1) { _, hit in hit }
          }

          // The further you pull, the less it moves.
          private func band(_ d: CGFloat) -> CGFloat {
              most > 0 ? (1 - 1 / (d * give / most + 1)) * most : 0
          }
      }
    `),
  },
  explainer: {
    what: "Drag to the end and keep going. The whole slider stretches with you, getting thinner and harder to pull, then snaps back when you let go.",
    villain: "Badly tuned, it hits a wall. Your finger keeps moving, the slider doesn’t, and for a moment you wonder whether it froze.",
    why: [
      { title: "A limit you can feel", body: "A hard stop and a dead app look the same from the outside. Stretch says I hear you, and there’s no more." },
      { title: "It conserves volume", body: "As it gets longer it gets thinner. You never think about that, and it looks wrong without it." },
      { title: "Diminishing returns", body: "Each extra pixel of pull moves it less. That curve is most of what your hand recognizes as elastic." },
    ],
    how: "Past the end, the extra distance goes through one over d plus one, which approaches a maximum and never reaches it. On release, a loose spring takes the stretch back to zero.",
    behind: "Multiplying the overshoot by a constant is simpler and feels like a heavy slider that keeps on sliding. The curve that flattens out is what makes it feel attached to something.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "spring", key: "give", ok: (v) => v.give >= 0.2 && v.max >= 8, say: () => "There’s no give at the ends, so the limit feels like a freeze." },
    springy(0.5),
  ],
  tryIt: ["give", "max"],
};
