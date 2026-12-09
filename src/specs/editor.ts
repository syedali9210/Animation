import { dedent } from "./code";
import { damping, num, response, springLines, springy } from "./helpers";
import type { Spec } from "./types";

export const timeline: Spec = {
  id: "timeline",
  name: "Timeline scrub",
  shelf: "Editor",
  tagline: "A playhead that helps, and lets go when you insist",
  params: [
    num("snap", "Snap within", [0, 30, 1], { tuned: 8, villain: 26, unit: "px", role: "distance", note: "About the error of a careful drag. Wider and it starts making choices for you." }),
    response({ tuned: 0.2, villain: 0.55, note: "Faster than anything else here. Snapping should feel like a fact." }),
    damping({ tuned: 1, villain: 0.35, note: "No overshoot at all. A playhead that bounces shows you the wrong frame." }),
    { key: "magnet", label: "Magnet", type: "toggle", tuned: true, villain: true, note: "Every editor needs a way to turn this off." },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Snap spring" },
  line: springLines("react", "react-native", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useRef } from "react";
      import { animate, motion, useMotionValue, useTransform } from "motion/react";

      const SNAP = ${c.n("snap")}, MAGNET = ${c.s("magnet")};

      export function Playhead({ edges, width }: { edges: number[]; width: number }) {
        const ref = useRef<HTMLDivElement>(null);
        const pointer = useMotionValue(0);
        const pull = useMotionValue(0); // how far the magnet holds it from the pointer
        const x = useTransform(() => pointer.get() + pull.get());
        const held = useRef<number | null>(null);

        const move = (clientX: number) => {
          const p = Math.min(width, Math.max(0, clientX - ref.current!.getBoundingClientRect().left));
          const edge = MAGNET ? edges.find((e) => Math.abs(e - p) <= SNAP) ?? null : null;

          if (edge !== null && edge === held.current) pull.jump(edge - p); // stay put on the edge
          pointer.set(p);
          if (edge !== held.current) {
            animate(pull, edge === null ? 0 : edge - p, { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} });
            held.current = edge;
          }
        };

        return (
          <div
            ref={ref}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e.clientX); }}
            onPointerMove={(e) => { if (e.buttons) move(e.clientX); }}
            style={{ width, touchAction: "none" }}
          >
            <motion.div style={{ x, width: 1.5, height: "100%" }} />
          </div>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import { View } from "react-native";
      import { Gesture, GestureDetector } from "react-native-gesture-handler";
      import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

      const spring = { stiffness: ${c.k()}, damping: ${c.c()}, mass: 1 };
      const SNAP = ${c.n("snap")}, MAGNET = ${c.s("magnet")};

      export function Playhead({ edges, width }: { edges: number[]; width: number }) {
        const pointer = useSharedValue(0);
        const pull = useSharedValue(0);
        const held = useSharedValue(-1);

        const pan = Gesture.Pan()
          .minDistance(0)
          .onChange((e) => {
            const p = Math.min(width, Math.max(0, e.x));
            let edge = -1;
            if (MAGNET) for (const at of edges) if (Math.abs(at - p) <= SNAP) edge = at;

            if (edge >= 0 && edge === held.value) pull.value = edge - p;
            pointer.value = p;
            if (edge !== held.value) {
              pull.value = withSpring(edge < 0 ? 0 : edge - p, spring);
              held.value = edge;
            }
          });

        const line = useAnimatedStyle(() => ({ transform: [{ translateX: pointer.value + pull.value }] }));

        return (
          <GestureDetector gesture={pan}>
            <View style={{ width, height: 120 }}>
              <Animated.View style={[{ width: 1.5, height: "100%" }, line]} />
            </View>
          </GestureDetector>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct Playhead: View {
          let edges: [CGFloat]
          let width: CGFloat
          @State private var x: CGFloat = 0
          @State private var held: CGFloat?
          private let snap: CGFloat = ${c.n("snap")}, magnet = ${c.s("magnet")}

          var body: some View {
              Rectangle()
                  .fill(.orange)
                  .frame(width: 1.5)
                  .offset(x: x)
                  .frame(width: width, alignment: .leading)
                  .contentShape(.rect)
                  .gesture(
                      DragGesture(minimumDistance: 0).onChanged { drag in
                          let p = min(width, max(0, drag.location.x))
                          let edge = magnet ? edges.first { abs($0 - p) <= snap } : nil
                          if edge != held {
                              held = edge
                              withAnimation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) {
                                  x = edge ?? p
                              }
                          } else if edge == nil {
                              x = p
                          }
                      }
                  )
                  .sensoryFeedback(.alignment, trigger: held) { _, now in now != nil }
          }
      }
    `),
  },
  explainer: {
    what: "Drag the playhead. Near the edge of a clip it jumps the last few pixels and holds there. Keep dragging and it lets go without a fight.",
    villain: "Badly tuned, it grabs from 26 pixels away and bounces when it lands. You’re trying to find one frame and the playhead keeps finding a different one.",
    why: [
      { title: "Precision with an assist", body: "Most of the time you do want the cut point. Eight pixels is close enough that you were clearly aiming for it." },
      { title: "Always escapable", body: "The magnet depends only on distance, so pulling away always works. There’s no moment where it decides it knows better." },
      { title: "No bounce, ever", body: "The playhead decides what frame you see. An overshoot here is a wrong frame, flashed at you." },
    ],
    how: "The playhead is your pointer plus a small pull. The pull is a spring: zero in open space, and the distance to the edge when you’re near one. While it’s held, the pull cancels your movement exactly.",
    behind: "Springing the playhead toward its target everywhere is less code, and it makes the whole drag feel like it’s on elastic. Only the pull is sprung, so in open space it’s locked to your hand.",
  },
  rules: ["fast", "spring", "interrupt", "reduced"],
  checks: [
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.9, say: (v) => `Damping is ${v.damping}, so the playhead overshoots and flashes the wrong frame.` },
    { rule: "interrupt", key: "snap", ok: (v) => v.snap <= 14, say: (v) => `It snaps from ${v.snap}px away, which fights people who want a frame nearby.` },
    springy(0.3),
  ],
  tryIt: ["snap", "damping"],
};

export const thinking: Spec = {
  id: "thinking",
  name: "Agent thinking",
  shelf: "Editor",
  tagline: "Says what it is doing, then shows its work",
  params: [
    num("shimmer", "Shimmer", [0.4, 4, 0.1], { tuned: 1.6, villain: 0.5, unit: "s", role: "duration", note: "About one calm breath. Faster looks anxious." }),
    num("stepMs", "Step every", [300, 2400, 50], { tuned: 900, villain: 1900, unit: "ms", role: "duration", note: "Enough time to read four words, and no more." }),
    num("stagger", "Stagger", [0, 160, 5], { tuned: 40, villain: 0, unit: "ms", role: "stagger", note: "Results arrive as a handful. You can tell there are several." }),
    num("rise", "Rise", [0, 48, 1], { tuned: 8, villain: 40, unit: "px", role: "distance", note: "A small lift. They were always there and now they’re ready." }),
  ],
  curve: undefined,
  line: {
    react: (c) => `transition={{ delay: i * ${c.n("stagger", { mul: 0.001 })} }}`,
    "react-native": (c) => `FadeInDown.delay(i * ${c.n("stagger")})`,
    swiftui: (c) => `.easeOut(duration: 0.3).delay(Double(i) * ${c.n("stagger", { mul: 0.001 })})`,
  },
  code: {
    react: (c) => dedent(`
      import { useEffect, useState } from "react";
      import { motion } from "motion/react";

      const shimmer = {
        background: "linear-gradient(90deg, #6b665e 35%, #fff 50%, #6b665e 65%) 0 / 300% 100%",
        backgroundClip: "text",
        color: "transparent",
      };

      export function AgentThinking({ steps, results }: { steps: string[]; results: string[] }) {
        const [at, setAt] = useState(0);
        const done = at >= steps.length;

        useEffect(() => {
          if (done) return;
          const id = setTimeout(() => setAt(at + 1), ${c.n("stepMs")});
          return () => clearTimeout(id);
        }, [at, done]);

        return (
          <div role="status">
            {steps.slice(0, at + 1).map((step, i) => (
              <motion.p
                key={step}
                style={i === at ? shimmer : undefined}
                animate={i === at ? { backgroundPosition: ["150% 0", "0% 0"] } : undefined}
                transition={{ duration: ${c.n("shimmer")}, ease: "linear", repeat: Infinity }}
              >
                {step}
              </motion.p>
            ))}
            {done && results.map((result, i) => (
              <motion.div
                key={result}
                initial={{ opacity: 0, y: ${c.n("rise")} }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1], delay: i * ${c.n("stagger", { mul: 0.001 })} }}
              >
                {result}
              </motion.div>
            ))}
          </div>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import { useEffect, useState } from "react";
      import { Text, View } from "react-native";
      import Animated, {
        Easing, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming,
      } from "react-native-reanimated";

      // No background-clip in React Native, so the active step breathes instead.
      function Pulse({ children }: { children: string }) {
        const glow = useSharedValue(0.45);
        useEffect(() => {
          glow.value = withRepeat(
            withTiming(1, { duration: ${c.n("shimmer", { mul: 500 })}, easing: Easing.inOut(Easing.quad) }), -1, true,
          );
        }, [glow]);
        const style = useAnimatedStyle(() => ({ opacity: glow.value }));
        return <Animated.Text style={style}>{children}</Animated.Text>;
      }

      export function AgentThinking({ steps, results }: { steps: string[]; results: string[] }) {
        const [at, setAt] = useState(0);
        const done = at >= steps.length;

        useEffect(() => {
          if (done) return;
          const id = setTimeout(() => setAt(at + 1), ${c.n("stepMs")});
          return () => clearTimeout(id);
        }, [at, done]);

        return (
          <View accessibilityLiveRegion="polite">
            {steps.slice(0, at + 1).map((s, i) => (i === at ? <Pulse key={s}>{s}</Pulse> : <Text key={s}>{s}</Text>))}
            {done && results.map((r, i) => (
              <Animated.View
                key={r}
                entering={FadeInDown.delay(i * ${c.n("stagger")}).withInitialValues({ transform: [{ translateY: ${c.n("rise")} }] })}
              >
                <Text>{r}</Text>
              </Animated.View>
            ))}
          </View>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct AgentThinking: View {
          let steps: [String]
          let results: [String]
          @State private var at = 0
          private var done: Bool { at >= steps.count }

          var body: some View {
              VStack(alignment: .leading, spacing: 8) {
                  ForEach(Array(steps.prefix(at + 1).enumerated()), id: \\.element) { i, step in
                      if i == at { Shimmer(text: step) } else { Text(step).foregroundStyle(.secondary) }
                  }
                  ForEach(Array(results.enumerated()), id: \\.element) { i, result in
                      Text(result)
                          .opacity(done ? 1 : 0)
                          .offset(y: done ? 0 : ${c.n("rise")})
                          .animation(.easeOut(duration: 0.3).delay(Double(i) * ${c.n("stagger", { mul: 0.001 })}), value: done)
                  }
              }
              .task(id: at) {
                  guard !done else { return }
                  try? await Task.sleep(for: .milliseconds(${c.n("stepMs")}))
                  at += 1
              }
          }
      }

      private struct Shimmer: View {
          let text: String

          var body: some View {
              TimelineView(.animation) { timeline in
                  let t = timeline.date.timeIntervalSinceReferenceDate
                  let p = t.truncatingRemainder(dividingBy: ${c.n("shimmer")}) / ${c.n("shimmer")} * 1.6 - 0.3
                  Text(text).foregroundStyle(
                      LinearGradient(
                          colors: [.secondary, .white, .secondary],
                          startPoint: UnitPoint(x: p - 0.25, y: 0.5),
                          endPoint: UnitPoint(x: p + 0.25, y: 0.5)
                      )
                  )
              }
          }
      }
    `),
  },
  explainer: {
    what: "Ask for an edit and the agent says what it’s doing, one short line at a time. The current line shimmers. When it’s finished, the results lift into place together.",
    villain: "Badly tuned, it takes twice as long per step with a nervous flicker, and then the results all jump up at once. The work is the same. The wait feels longer and the ending feels abrupt.",
    why: [
      { title: "Legible waiting", body: "People will wait if they can see progress. Naming each step turns dead time into a story with an end." },
      { title: "One thing moves", body: "Only the current line shimmers. Finished lines go quiet, so your eye always knows where to look." },
      { title: "The stagger counts for you", body: "Forty milliseconds apart, three results read as three. At zero they read as one block." },
    ],
    how: "One clock decides everything. Time divided by the step length gives the active line, the remainder drives the shimmer, and whatever is left after the last line drives the results.",
    behind: "A spinner is the fastest thing to ship and it says one thing: not yet. Replacing it with sentences, even when each sentence takes just as long, made the same wait feel shorter.",
  },
  rules: ["ease", "reduced"],
  checks: [
    { rule: "fast", key: "stepMs", ok: (v) => v.stepMs <= 1300, say: (v) => `Each step sits for ${v.stepMs} ms. Past about 1.3 seconds people assume it stalled.` },
    { rule: "ease", key: "stagger", ok: (v) => v.stagger >= 20 && v.stagger <= 90, say: (v) => v.stagger < 20 ? "With no stagger the results read as one block." : `A ${v.stagger} ms stagger makes people wait for the last one.` },
    { rule: "reduced", key: "shimmer", ok: (v) => v.shimmer >= 1, say: (v) => `A ${v.shimmer}s shimmer reads as flicker.` },
  ],
  tryIt: ["stepMs", "stagger"],
};

export const orb: Spec = {
  id: "orb",
  name: "Thinking orb",
  shelf: "Editor",
  tagline: "A presence that rests, listens and thinks",
  params: [
    num("dots", "Dots", [60, 360, 10], { tuned: 220, villain: 70, role: "amount", note: "Enough to suggest a surface. Few enough to see through." }),
    num("speed", "Spin", [0, 3, 0.05], { tuned: 0.5, villain: 2.6, unit: "×", role: "speed", note: "Slow. It’s company, so it shouldn’t fidget." }),
    num("swell", "Swell", [0, 1, 0.05], { tuned: 0.4, villain: 1, role: "amount", note: "How far the surface moves when it hears you." }),
    response({ tuned: 0.7, villain: 0.15, note: "Changes of mood should drift." }),
    damping({ tuned: 0.8, villain: 0.3, note: "Soft, with no wobble." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Mood spring" },
  line: springLines("react", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useEffect, useRef } from "react";
      import { useSpring } from "motion/react";

      const DOTS = ${c.n("dots")}, SPEED = ${c.n("speed")}, SWELL = ${c.n("swell")};
      const GOLDEN = Math.PI * (3 - Math.sqrt(5));
      const COS = Math.cos(0.42), SIN = Math.sin(0.42); // seen from slightly above

      export function ThinkingOrb({ size = 160, listening = false }: { size?: number; listening?: boolean }) {
        const ref = useRef<HTMLCanvasElement>(null);
        const mood = useSpring(0, { stiffness: ${c.k()}, damping: ${c.c()} });

        useEffect(() => {
          mood.set(listening ? 1 : 0);
        }, [mood, listening]);

        useEffect(() => {
          const ctx = ref.current!.getContext("2d")!;
          ctx.fillStyle = "white";
          let raf = 0;
          const draw = (now: number) => {
            const t = now / 1000, hear = mood.get();
            ctx.clearRect(0, 0, size, size);
            for (let i = 0; i < DOTS; i++) {
              // A Fibonacci sphere spaces any number of dots evenly.
              const y = 1 - ((i + 0.5) / DOTS) * 2;
              const ring = Math.sqrt(1 - y * y) * (1 + hear * SWELL * 0.5 * Math.sin(y * 7 - t * 7));
              const a = i * GOLDEN + t * SPEED;
              const x = Math.cos(a) * ring, z = Math.sin(a) * ring;
              const depth = Math.max(0, (z * COS - y * SIN + 1) / 2);
              ctx.globalAlpha = Math.min(1, 0.1 + depth * depth * 0.9);
              ctx.beginPath();
              ctx.arc(
                size / 2 + x * size * 0.36,
                size / 2 + (y * COS + z * SIN) * size * 0.36,
                0.5 + depth, 0, Math.PI * 2,
              );
              ctx.fill();
            }
            raf = requestAnimationFrame(draw);
          };
          raf = requestAnimationFrame(draw);
          return () => cancelAnimationFrame(raf);
        }, [size, mood]);

        return <canvas ref={ref} width={size} height={size} />;
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct ThinkingOrb: View {
          var listening = false

          var body: some View {
              OrbDots(mood: listening ? 1 : 0)
                  .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: listening)
          }
      }

      private struct OrbDots: View, Animatable {
          var mood: Double
          var animatableData: Double {
              get { mood }
              set { mood = newValue }
          }

          private let dots: Int = ${c.n("dots")}
          private let speed: Double = ${c.n("speed")}, swell: Double = ${c.n("swell")}
          private let up: Double = cos(0.42), over: Double = sin(0.42) // seen from slightly above

          var body: some View {
              TimelineView(.animation) { timeline in
                  Canvas { context, size in
                      let t = timeline.date.timeIntervalSinceReferenceDate
                      let radius = min(size.width, size.height) * 0.36
                      let golden = Double.pi * (3 - 5.0.squareRoot())

                      for i in 0..<dots {
                          // A Fibonacci sphere spaces any number of dots evenly.
                          let y: Double = 1 - (Double(i) + 0.5) / Double(dots) * 2
                          let push: Double = 1 + mood * swell * 0.5 * sin(y * 7 - t * 7)
                          let ring: Double = (1 - y * y).squareRoot() * push
                          let a: Double = Double(i) * golden + t * speed
                          let x: Double = cos(a) * ring
                          let z: Double = sin(a) * ring
                          let depth: Double = max(0, (z * up - y * over + 1) / 2)
                          let r: Double = 0.5 + depth
                          let center = CGPoint(
                              x: size.width / 2 + x * radius,
                              y: size.height / 2 + (y * up + z * over) * radius
                          )
                          let dot = CGRect(x: center.x - r, y: center.y - r, width: r * 2, height: r * 2)
                          context.fill(Path(ellipseIn: dot), with: .color(.white.opacity(0.1 + depth * depth * 0.9)))
                      }
                  }
              }
          }
      }
    `),
  },
  explainer: {
    what: "A ball of dots turns slowly. When it listens, its surface ripples. When it thinks, the dots pull into bands and spin up. Press it to change its mood.",
    villain: "Badly tuned, it has too few dots, spinning fast, and it snaps between moods. It looks like a loading spinner that got lost.",
    why: [
      { title: "Moods share a body", body: "It’s always the same dots. Only where they sit changes, so you read it as one thing in a different mood." },
      { title: "Depth does the work", body: "Near dots are bigger and brighter. That’s all it takes for a flat canvas to look round." },
      { title: "It drifts between states", body: "A 0.7 second spring blends the moods. A conversation doesn’t switch modes with a click." },
    ],
    how: "Dots sit on a Fibonacci sphere. Each mood is a weight from 0 to 1 on its own spring, and each weight bends the dots a different way. Everything is blended, so any mood can turn into any other from anywhere.",
    behind: "Latitude and longitude rings are the natural way to lay out a sphere, and they pinch at the poles. The golden angle spaces dots evenly for any count, which is why the slider works.",
  },
  rules: ["interrupt", "reduced"],
  checks: [
    { rule: "reduced", key: "speed", ok: (v) => v.speed <= 1.4, say: (v) => `It spins at ${v.speed}×, which is hard to sit next to.` },
    { rule: "interrupt", key: "response", ok: (v) => v.response >= 0.35, say: (v) => `Moods switch in ${v.response}s, so they read as a cut.` },
  ],
  tryIt: ["dots", "swell"],
};
