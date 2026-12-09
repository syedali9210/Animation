import { dedent } from "./code";
import { damping, noBounce, num, response, springLines } from "./helpers";
import type { Spec } from "./types";

export const press: Spec = {
  id: "press",
  name: "Press",
  shelf: "Micro",
  tagline: "Answers on touch-down, springs back on release",
  params: [
    num("scale", "Pressed scale", [0.8, 1, 0.005], { tuned: 0.97, villain: 0.86, role: "scale", note: "Enough to feel, too little to notice. Below 0.95 the label visibly shrinks." }),
    num("downMs", "Press down", [20, 400, 10], { tuned: 80, villain: 300, unit: "ms", role: "duration", note: "About the length of the tap itself. Any longer and the finger leaves first." }),
    response({ tuned: 0.3, villain: 0.7, note: "The way back up can take its time. Nobody is waiting on it." }),
    damping({ tuned: 0.6, villain: 0.3, note: "One small overshoot, like a key with a spring under it." }),
    { key: "trigger", label: "Answers on", type: "select", options: [{ value: "press", label: "Press" }, { value: "release", label: "Release" }], tuned: "press", villain: "release", note: "Waiting for release adds the whole tap to the delay." },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Release spring" },
  line: springLines("react", "react-native", "swiftui"),
  code: {
    react: (c) => dedent(`
      import type { ReactNode } from "react";
      import { animate, motion, useMotionValue } from "motion/react";

      export function PressButton({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
        const scale = useMotionValue(1);

        const down = () => animate(scale, ${c.n("scale")}, { duration: ${c.n("downMs", { mul: 0.001 })}, ease: [0.23, 1, 0.32, 1] });
        const up = () => animate(scale, 1, { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} });

        return (
          <motion.button
            style={{ scale }}
            ${c.v.trigger === "press" ? `onPointerDown={down}
            onPointerUp={up}
            onPointerLeave={up}
            onClick={onPress}` : `onClick={async () => {
              await ${c.L("down()")}; // only now does anything move
              up();
              onPress?.();
            }}`}
          >
            {children}
          </motion.button>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import type { ReactNode } from "react";
      import { Pressable } from "react-native";
      import Animated, {
        Easing, useAnimatedStyle, useSharedValue, ${c.v.trigger === "press" ? "" : "withSequence, "}withSpring, withTiming,
      } from "react-native-reanimated";

      const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

      export function PressButton({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
        const scale = useSharedValue(1);
        const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

        return (
          <AnimatedPressable
            style={style}
            ${c.v.trigger === "press" ? `onPress={onPress}
            onPressIn={() => {
              scale.value = withTiming(${c.n("scale")}, { duration: ${c.n("downMs")}, easing: Easing.bezier(0.23, 1, 0.32, 1) });
            }}
            onPressOut={() => {
              scale.value = withSpring(1, { stiffness: ${c.k()}, damping: ${c.c()}, mass: 1 });
            }}` : `${c.L("onPress")}={() => {
              // Only now does anything move.
              scale.value = withSequence(
                withTiming(${c.n("scale")}, { duration: ${c.n("downMs")}, easing: Easing.bezier(0.23, 1, 0.32, 1) }),
                withSpring(1, { stiffness: ${c.k()}, damping: ${c.c()}, mass: 1 }),
              );
              onPress?.();
            }}`}
          >
            {children}
          </AnimatedPressable>
        );
      }
    `),
    swiftui: (c) => c.v.trigger === "press" ? dedent(`
      import SwiftUI

      struct PressStyle: ButtonStyle {
          func makeBody(configuration: Configuration) -> some View {
              configuration.label
                  .scaleEffect(configuration.isPressed ? ${c.n("scale")} : 1)
                  .animation(
                      configuration.isPressed
                          ? .timingCurve(0.23, 1, 0.32, 1, duration: ${c.n("downMs", { mul: 0.001 })})
                          : .spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}),
                      value: configuration.isPressed
                  )
                  .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed)
          }
      }

      // Button("Export") { export() }.buttonStyle(PressStyle())
    `) : dedent(`
      import SwiftUI

      struct PressButton<Label: View>: View {
          let action: () -> Void
          @ViewBuilder let label: () -> Label
          @State private var pressed = false

          var body: some View {
              label()
                  .scaleEffect(pressed ? ${c.n("scale")} : 1)
                  ${c.L(".onTapGesture")} { // only now does anything move
                      withAnimation(.timingCurve(0.23, 1, 0.32, 1, duration: ${c.n("downMs", { mul: 0.001 })})) {
                          pressed = true
                      } completion: {
                          withAnimation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) {
                              pressed = false
                          }
                      }
                      action()
                  }
          }
      }
    `),
  },
  explainer: {
    what: "Put a finger on the button and it gives, three percent, in eighty milliseconds. Lift off and a spring brings it home with one small overshoot. Most people never notice it. They notice the button that doesn’t do it.",
    villain: "Badly tuned, it waits for the click, then plays a 300 ms shrink as a reward. By the time it moves, your finger is already somewhere else. It looks like more animation and feels like less response.",
    why: [
      { title: "It answers the touch", body: "A real key starts moving the moment you lean on it. Tying the motion to pointer-down removes the length of the tap, about 80 ms, from the delay you feel." },
      { title: "It happens all day", body: "You press hundreds of buttons a day. At that frequency the motion has to be nearly invisible, so it lives at 0.97 and gets out of the way." },
      { title: "Two halves, two curves", body: "Down is a decision, so it is timed and quick. Up is a consequence, so it is a spring, and it inherits whatever speed the button had." },
    ],
    how: "Down is a timed curve because we know exactly how long a tap is. Up is a spring because we don’t know when you’ll let go. If you release halfway down, the spring starts from that scale and that velocity.",
    behind: "The version everyone writes first is one CSS transition on :active. Both directions share a duration, so either the press is slow or the release is abrupt. Splitting them fixed it, and the 80 came from watching how long a relaxed tap lasts.",
  },
  rules: ["fast", "spring", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "downMs", ok: (v) => v.downMs <= 150, say: (v) => `The press takes ${v.downMs} ms to answer. A tap is over in about 80.` },
    { rule: "fast", key: "trigger", ok: (v) => v.trigger === "press", say: () => "It waits for release, so the whole tap is added to the delay." },
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.45, say: (v) => `Damping at ${v.damping} wobbles more than once. A button should settle in one.` },
  ],
  tryIt: ["scale", "downMs"],
};

export const toggle: Spec = {
  id: "toggle",
  name: "Toggle",
  shelf: "Micro",
  tagline: "The knob stretches while held, then springs across",
  params: [
    response({ tuned: 0.35, villain: 0.8, note: "Quick enough to flip a row of them without waiting." }),
    damping({ tuned: 0.8, villain: 0.3, note: "Barely overshoots. A wobbling switch looks undecided." }),
    num("stretch", "Held stretch", [0, 18, 1], { tuned: 6, villain: 0, unit: "px", role: "distance", note: "The knob leans toward where it will go, so holding feels loaded." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Knob spring" },
  line: springLines("react", "react-native", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useState } from "react";
      import { motion } from "motion/react";

      const TRAVEL = 40, KNOB = 48, STRETCH = ${c.n("stretch")};

      export function Toggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
        const [held, setHeld] = useState(false);

        return (
          <button
            role="switch"
            aria-checked={on}
            onClick={() => onChange(!on)}
            onPointerDown={() => setHeld(true)}
            onPointerUp={() => setHeld(false)}
            onPointerLeave={() => setHeld(false)}
          >
            <motion.span
              initial={false}
              animate={{
                x: on ? TRAVEL - (held ? STRETCH : 0) : 0,
                width: KNOB + (held ? STRETCH : 0),
              }}
              transition={{ type: "spring", stiffness: ${c.k()}, damping: ${c.c()} }}
              style={{ display: "block", height: KNOB, borderRadius: KNOB / 2 }}
            />
          </button>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import { useEffect } from "react";
      import { Pressable } from "react-native";
      import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

      const spring = { stiffness: ${c.k()}, damping: ${c.c()}, mass: 1 };
      const TRAVEL = 40, KNOB = 48, STRETCH = ${c.n("stretch")};

      export function Toggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
        const x = useSharedValue(on ? 1 : 0);
        const held = useSharedValue(0);

        useEffect(() => {
          x.value = withSpring(on ? 1 : 0, spring);
        }, [on, x]);

        const knob = useAnimatedStyle(() => ({
          width: KNOB + held.value * STRETCH,
          transform: [{ translateX: x.value * (TRAVEL - held.value * STRETCH) }],
        }));

        return (
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(!on)}
            onPressIn={() => { held.value = withSpring(1, spring); }}
            onPressOut={() => { held.value = withSpring(0, spring); }}
          >
            <Animated.View style={[{ height: KNOB, borderRadius: KNOB / 2 }, knob]} />
          </Pressable>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct FeelToggle: ToggleStyle {
          @GestureState private var held = false
          private let knob: CGFloat = 48, stretch: CGFloat = ${c.n("stretch")}

          func makeBody(configuration: Configuration) -> some View {
              Capsule()
                  .fill(configuration.isOn ? Color.orange : Color(white: 0.2))
                  .frame(width: 96, height: 56)
                  .overlay(alignment: configuration.isOn ? .trailing : .leading) {
                      Capsule()
                          .fill(.white)
                          .frame(width: knob + (held ? stretch : 0), height: knob)
                          .padding(4)
                  }
                  .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: configuration.isOn)
                  .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: held)
                  .gesture(DragGesture(minimumDistance: 0)
                      .updating($held) { _, state, _ in state = true }
                      .onEnded { _ in configuration.isOn.toggle() })
                  .sensoryFeedback(.selection, trigger: configuration.isOn)
          }
      }
    `),
  },
  explainer: {
    what: "Hold the switch and the knob stretches toward the other side. Let go and it springs across. You can also drag it, change your mind, and it goes back without complaint.",
    villain: "Badly tuned, it crosses slowly and wobbles when it lands. For half a second the switch is neither on nor off, which is the one thing a switch is supposed to tell you.",
    why: [
      { title: "It is a state", body: "A toggle reports something true about the world. Bounce makes it look unsure, so the damping stays high and the overshoot stays under a pixel." },
      { title: "The stretch is a hint", body: "Six pixels of lean while you hold says which way it will go and that the press was heard, before anything is committed." },
      { title: "It can be interrupted", body: "Flip it twice quickly and the second flip starts from wherever the knob is. Nothing queues." },
    ],
    how: "One spring drives position and another drives the stretch, with the same response and damping so they read as one material. The track color follows the knob’s position, so it can never disagree with it.",
    behind: "The tempting version lets it bounce, because bounce demos well. Then you put five in a settings list and flip them all, and the list looks nervous. Raising the damping to 0.8 kept the life and lost the jitter.",
  },
  rules: ["spring", "no-bounce", "interrupt", "reduced"],
  checks: [
    noBounce("the knob wobbles past its stop"),
    { rule: "fast", key: "response", ok: (v) => v.response <= 0.5, say: (v) => `Response is ${v.response}s. The switch spends too long being neither on nor off.` },
  ],
  tryIt: ["damping", "stretch"],
};

export const copy: Spec = {
  id: "copy",
  name: "Copy to check",
  shelf: "Micro",
  tagline: "The icon becomes its own confirmation",
  params: [
    num("swapMs", "Swap", [40, 600, 10], { tuned: 150, villain: 450, unit: "ms", role: "duration", note: "Right at the limit of feeling instant, which is where feedback belongs." }),
    num("blur", "Blur", [0, 12, 0.5], { tuned: 4, villain: 0, unit: "px", role: "blur", note: "Hides the moment when both icons are half there." }),
    num("scale", "Scale from", [0, 1, 0.05], { tuned: 0.6, villain: 0, role: "scale", note: "Things rarely appear from a single point. Starting at 0.6 keeps the shape." }),
    num("hold", "Hold", [200, 3000, 100], { tuned: 1400, villain: 400, unit: "ms", note: "Long enough to look away and back and still see the check." }),
    num("x1", "x1", [0, 1, 0.01], { tuned: 0.23, villain: 0.42, inCurve: true }),
    num("y1", "y1", [-0.5, 1.5, 0.01], { tuned: 1, villain: 0, inCurve: true }),
    num("x2", "x2", [0, 1, 0.01], { tuned: 0.32, villain: 1, inCurve: true }),
    num("y2", "y2", [-0.5, 1.5, 0.01], { tuned: 1, villain: 1, inCurve: true }),
  ],
  curve: { kind: "bezier", keys: ["x1", "y1", "x2", "y2"], duration: "swapMs", unit: "ms", title: "Swap curve" },
  line: {
    react: (c) => `{ duration: ${c.n("swapMs", { mul: 0.001 })}, ease: [${c.n("x1")}, ${c.n("y1")}, ${c.n("x2")}, ${c.n("y2")}] }`,
    "react-native": (c) => `withTiming(to, { duration: ${c.n("swapMs")} })`,
    swiftui: (c) => `.timingCurve(${c.n("x1")}, ${c.n("y1")}, ${c.n("x2")}, ${c.n("y2")}, duration: ${c.n("swapMs", { mul: 0.001 })})`,
  },
  code: {
    react: (c) => dedent(`
      import { useEffect, useState, type ReactNode } from "react";
      import { AnimatePresence, motion } from "motion/react";

      const gone = { opacity: 0, scale: ${c.n("scale")}, filter: "blur(${c.n("blur")}px)" };
      const here = { opacity: 1, scale: 1, filter: "blur(0px)" };

      export function CopyButton({ text, copyIcon, checkIcon }: {
        text: string; copyIcon: ReactNode; checkIcon: ReactNode;
      }) {
        const [copied, setCopied] = useState(false);

        useEffect(() => {
          if (!copied) return;
          const id = setTimeout(() => setCopied(false), ${c.n("hold")});
          return () => clearTimeout(id);
        }, [copied]);

        return (
          <button
            aria-label={copied ? "Copied" : "Copy"}
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={copied ? "check" : "copy"}
                initial={gone}
                animate={here}
                exit={gone}
                transition={{ duration: ${c.n("swapMs", { mul: 0.001 })}, ease: [${c.n("x1")}, ${c.n("y1")}, ${c.n("x2")}, ${c.n("y2")}] }}
              >
                {copied ? checkIcon : copyIcon}
              </motion.span>
            </AnimatePresence>
          </button>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import { useEffect, useState, type ReactNode } from "react";
      import { Pressable, StyleSheet } from "react-native";
      import Animated, {
        Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming,
      } from "react-native-reanimated";

      const timing = {
        duration: ${c.n("swapMs")},
        easing: Easing.bezier(${c.n("x1")}, ${c.n("y1")}, ${c.n("x2")}, ${c.n("y2")}),
      };

      export function CopyButton({ onCopy, copyIcon, checkIcon }: {
        onCopy: () => void; copyIcon: ReactNode; checkIcon: ReactNode;
      }) {
        const [copied, setCopied] = useState(false);
        const p = useSharedValue(0);

        useEffect(() => {
          p.value = withTiming(copied ? 1 : 0, timing);
          if (!copied) return;
          const id = setTimeout(() => setCopied(false), ${c.n("hold")});
          return () => clearTimeout(id);
        }, [copied, p]);

        // React Native can't animate a blur on iOS, so here scale and opacity hide the swap.
        const out = useAnimatedStyle(() => ({
          opacity: 1 - p.value,
          transform: [{ scale: interpolate(p.value, [0, 1], [1, ${c.n("scale")}]) }],
        }));
        const into = useAnimatedStyle(() => ({
          opacity: p.value,
          transform: [{ scale: interpolate(p.value, [0, 1], [${c.n("scale")}, 1]) }],
        }));

        return (
          <Pressable
            accessibilityLabel={copied ? "Copied" : "Copy"}
            onPress={() => { onCopy(); setCopied(true); }}
          >
            <Animated.View style={out}>{copyIcon}</Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, into]}>{checkIcon}</Animated.View>
          </Pressable>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct CopyButton: View {
          let onCopy: () -> Void
          @State private var copied = false

          private let swap = Animation.timingCurve(
              ${c.n("x1")}, ${c.n("y1")}, ${c.n("x2")}, ${c.n("y2")}, duration: ${c.n("swapMs", { mul: 0.001 })}
          )

          var body: some View {
              Button {
                  onCopy()
                  copied = true
              } label: {
                  ZStack {
                      icon("doc.on.doc", shown: !copied)
                      icon("checkmark", shown: copied)
                  }
              }
              .accessibilityLabel(copied ? "Copied" : "Copy")
              .sensoryFeedback(.success, trigger: copied) { _, now in now }
              .task(id: copied) {
                  guard copied else { return }
                  try? await Task.sleep(for: .milliseconds(${c.n("hold")}))
                  copied = false
              }
          }

          private func icon(_ name: String, shown: Bool) -> some View {
              Image(systemName: name)
                  .opacity(shown ? 1 : 0)
                  .scaleEffect(shown ? 1 : ${c.n("scale")})
                  .blur(radius: shown ? 0 : ${c.n("blur")})
                  .animation(swap, value: shown)
          }
      }
    `),
  },
  explainer: {
    what: "Tap the copy icon and it turns into a check, stays a moment, then turns back. No toast, no banner. The thing you touched tells you it worked.",
    villain: "Badly tuned, it shrinks the icon to nothing, slowly, then grows a check from a dot. You can see the seam, and the check is gone before you look back at it.",
    why: [
      { title: "Confirm where it happened", body: "Your eyes are already on the icon. A toast in the corner makes you look away to learn something you could have learned here." },
      { title: "Blur hides the swap", body: "Halfway through a crossfade you see two icons at half strength. Four pixels of blur melts them into one shape changing." },
      { title: "The hold is the message", body: "The swap takes 150 ms and the check stays for 1.4 seconds. Fast in, then patient." },
    ],
    how: "Both icons are always mounted, stacked. One value runs from 0 to 1 and each icon reads it in opposite directions for opacity, scale and blur. Because it is one value, pressing again mid-swap just turns it around.",
    behind: "A morph from one path to the other sounds better than a swap. At 18 pixels it reads as a glitch, because the two shapes have nothing in common to morph. The swap with blur looked more like a morph than the morph did.",
  },
  rules: ["fast", "ease", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "swapMs", ok: (v) => v.swapMs <= 150, say: (v) => `The swap takes ${v.swapMs} ms. Feedback people see all day should land inside 150.` },
    { rule: "ease", key: "x1", ok: (v) => v.y1 >= v.x1, say: () => "The curve starts slow. Entrances should leave quickly and arrive gently." },
    { rule: "ease", key: "hold", ok: (v) => v.hold >= 900, say: (v) => `The check only stays ${v.hold} ms, which is easy to miss.` },
  ],
  tryIt: ["blur", "swapMs"],
};

export const hold: Spec = {
  id: "hold",
  name: "Hold to delete",
  shelf: "Micro",
  tagline: "Friction that matches the damage",
  params: [
    num("fill", "Hold for", [0.2, 3, 0.1], { tuned: 1.2, villain: 0.3, unit: "s", role: "duration", note: "Long enough that it can’t be an accident, short enough to do on purpose." }),
    num("drain", "Drain speed", [0.3, 8, 0.1], { tuned: 3, villain: 0.4, unit: "×", role: "speed", note: "Backing out should always be faster than going through." }),
    num("scale", "Pressed scale", [0.85, 1, 0.005], { tuned: 0.97, villain: 1, role: "scale", note: "Says the press was heard, since the fill starts so slowly." }),
    num("bounce", "Bounce", [0, 1, 0.05], { tuned: 0, villain: 0.8, role: "amount", note: "None. Nothing about deleting should look like fun." }),
  ],
  curve: undefined,
  line: {
    react: (c) => `{ duration: ${c.n("fill")}, ease: "linear" }`,
    "react-native": (c) => `withTiming(1, { duration: ${c.n("fill", { mul: 1000 })}, easing: Easing.linear })`,
    swiftui: (c) => `.linear(duration: ${c.n("fill")})`,
  },
  code: {
    react: (c) => dedent(`
      import { animate, motion, useMotionValue, useTransform } from "motion/react";

      const FILL = ${c.n("fill")}; // seconds to commit
      const DRAIN = ${c.n("drain")}; // how many times faster it lets go

      export function HoldToDelete({ onDelete }: { onDelete: () => void }) {
        const fill = useMotionValue(0);
        const clipPath = useTransform(fill, (f) => \`inset(0 \${(1 - f) * 100}% 0 0)\`);

        const start = () =>
          animate(fill, 1, { duration: FILL * (1 - fill.get()), ease: "linear", onComplete: onDelete });
        const stop = () => {
          if (fill.get() < 1) animate(fill, 0, { duration: (FILL / DRAIN) * fill.get(), ease: "linear" });
        };

        return (
          <motion.button
            whileTap={{ scale: ${c.n("scale")} }}
            transition={{ type: "spring", duration: 0.25, bounce: ${c.n("bounce")} }}
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
          >
            Hold to delete
            <motion.span aria-hidden style={{ clipPath, position: "absolute", inset: 0, background: "#e5484d" }}>
              Hold to delete
            </motion.span>
          </motion.button>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import { Pressable, StyleSheet, Text } from "react-native";
      import Animated, {
        Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
      } from "react-native-reanimated";

      const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
      const FILL = ${c.n("fill", { mul: 1000 })};
      const DRAIN = ${c.n("drain")};

      export function HoldToDelete({ onDelete }: { onDelete: () => void }) {
        const fill = useSharedValue(0);
        const scale = useSharedValue(1);
        const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
        const button = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
        const spring = { duration: 280, dampingRatio: ${c.L(+Math.max(0.2, 1 - c.v.bounce * 0.8).toFixed(2))} };

        return (
          <AnimatedPressable
            style={button}
            onPressIn={() => {
              scale.value = withSpring(${c.n("scale")}, spring);
              fill.value = withTiming(
                1,
                { duration: FILL * (1 - fill.value), easing: Easing.linear },
                (finished) => {
                  if (finished) runOnJS(onDelete)();
                },
              );
            }}
            onPressOut={() => {
              scale.value = withSpring(1, spring);
              if (fill.value < 1) fill.value = withTiming(0, { duration: (FILL / DRAIN) * fill.value });
            }}
          >
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#e5484d", transformOrigin: "left" }, bar]} />
            <Text>Hold to delete</Text>
          </AnimatedPressable>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct HoldToDelete: View {
          let onDelete: () -> Void
          @State private var held = false
          private let fill: Double = ${c.n("fill")}, drain: Double = ${c.n("drain")}

          var body: some View {
              Text("Hold to delete")
                  .padding(.horizontal, 24)
                  .frame(height: 52)
                  .background(alignment: .leading) {
                      Rectangle()
                          .fill(.red)
                          .scaleEffect(x: held ? 1 : 0, anchor: .leading)
                          .animation(.linear(duration: held ? fill : fill / drain), value: held)
                  }
                  .background(Color(white: 0.16))
                  .clipShape(.rect(cornerRadius: 14))
                  .scaleEffect(held ? ${c.n("scale")} : 1)
                  .animation(.spring(duration: 0.28, bounce: ${c.n("bounce", { mul: 0.8 })}), value: held)
                  .onLongPressGesture(minimumDuration: fill) {
                      onDelete()
                  } onPressingChanged: { pressing in
                      held = pressing
                  }
                  .sensoryFeedback(.warning, trigger: held) { _, now in now }
          }
      }
    `),
  },
  explainer: {
    what: "Press and keep pressing. Red fills the button from the left, and only when it reaches the end does anything get deleted. Let go early and it drains three times faster than it filled.",
    villain: "Badly tuned, it fills in a third of a second, so a clumsy tap deletes your project. Then it drains slowly, so changing your mind feels like it might be too late.",
    why: [
      { title: "Friction in proportion", body: "A confirmation dialog asks you to read. Holding asks you to mean it, and it costs nothing to the people who do." },
      { title: "Cancelling feels instant", body: "The drain runs at three times the speed. Escape is always the cheaper direction." },
      { title: "Linear on purpose", body: "Nearly everything else here eases. A progress bar that eases is lying about how much is left." },
    ],
    how: "One value goes up by time over fill while held, and down three times faster when it isn’t. The red layer is a full copy of the button, revealed with clip-path, so the label changes color exactly at the edge.",
    behind: "With no press scale, the first 100 ms looked dead, since a linear fill over 1.2 seconds has barely started by then. The three percent dip covers that gap.",
  },
  rules: ["ease", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "ease", key: "drain", ok: (v) => v.drain >= 1.5, say: (v) => `It drains at ${v.drain}× the fill speed. Cancelling should feel instant: try 3×.` },
    { rule: "no-bounce", key: "bounce", ok: (v) => v.bounce <= 0.1, say: () => "There’s bounce on a delete button. Destructive actions should feel sober." },
    { rule: "fast", key: "fill", ok: (v) => v.fill >= 0.7, say: (v) => `A ${v.fill}s hold is short enough to do by accident.` },
  ],
  tryIt: ["fill", "drain"],
};

export const digits: Spec = {
  id: "digits",
  name: "Rolling digits",
  shelf: "Micro",
  tagline: "Numbers that roll to their new value",
  params: [
    response({ tuned: 0.55, villain: 1.1, note: "Slower than a button. The roll is the message, so it can be read." }),
    damping({ tuned: 0.85, villain: 0.35, note: "A digit that overshoots is briefly the wrong number." }),
    num("stagger", "Stagger", [0, 140, 5], { tuned: 35, villain: 0, unit: "ms", role: "stagger", note: "Small places land first, like an odometer." }),
    num("blur", "Motion blur", [0, 8, 0.5], { tuned: 3, villain: 0, unit: "px", role: "blur", note: "Tied to speed. Fast digits smear, landed digits are sharp." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Digit spring" },
  line: springLines("react", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useEffect } from "react";
      import { animate, motion, useMotionValue, useTransform, useVelocity } from "motion/react";

      const spring = { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} } as const;

      function Digit({ value, delay }: { value: number; delay: number }) {
        const y = useMotionValue(-value);
        const speed = useVelocity(y);
        const transform = useTransform(y, (v) => \`translateY(\${v}em)\`);
        const filter = useTransform(speed, (v) => \`blur(\${Math.min(1, Math.abs(v) / 24) * ${c.n("blur")}}px)\`);

        useEffect(() => {
          const run = animate(y, -value, { ...spring, delay });
          return () => run.stop();
        }, [y, value, delay]);

        return (
          <span style={{ display: "inline-block", height: "1em", lineHeight: 1, overflow: "hidden" }}>
            <motion.span style={{ display: "block", transform, filter }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <span key={n} style={{ display: "block", height: "1em" }}>{n}</span>
              ))}
            </motion.span>
          </span>
        );
      }

      export function RollingNumber({ value }: { value: number }) {
        const chars = value.toLocaleString("en-US").split("");
        return (
          <span role="img" aria-label={chars.join("")} style={{ fontVariantNumeric: "tabular-nums" }}>
            {chars.map((ch, i) => {
              const place = chars.length - i;
              return /\\d/.test(ch)
                ? <Digit key={place} value={Number(ch)} delay={place * ${c.n("stagger", { mul: 0.001 })}} />
                : <span key={place}>{ch}</span>;
            })}
          </span>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct RollingNumber: View {
          let value: Int

          var body: some View {
              Text(value, format: .number)
                  .font(.system(size: 56, weight: .semibold))
                  .monospacedDigit()
                  // numericText rolls, staggers and blurs the digits itself. Only the spring is yours.
                  .contentTransition(.numericText(value: Double(value)))
                  .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: value)
          }
      }
    `),
  },
  explainer: {
    what: "Change the number and each digit rolls to its new value, the small places first. Fast digits smear a little, and everything lands sharp.",
    villain: "Badly tuned, it overshoots. Every digit rolls past its answer and comes back, so for most of a second the number on screen is wrong.",
    why: [
      { title: "It shows the change", body: "A number that just swaps makes you remember the old one. The roll shows direction, up or down, without asking." },
      { title: "Right to left", body: "Odometers taught everyone that the small wheels move first. A 35 ms stagger is enough to borrow that." },
      { title: "Blur follows speed", body: "The blur comes from each digit’s velocity, so it fades on its own as the spring settles." },
    ],
    how: "Each place is a spring over digit positions, so 9 to 0 is one step forward, never nine back. The view shows the two nearest digits and offsets them by the fraction.",
    behind: "Counting through every value in between looks busy and takes forever on big jumps. Rolling each place separately means a jump of 10 and a jump of 10,000 take the same time.",
  },
  rules: ["no-bounce", "interrupt", "reduced"],
  checks: [noBounce("digits roll past the right answer")],
  tryIt: ["damping", "stagger"],
};
