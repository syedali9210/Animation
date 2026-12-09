import { dedent } from "./code";
import { damping, noBounce, num, response, springLines, springy } from "./helpers";
import { toDamping, toStiffness } from "@/engine/spring";
import type { CodeCtx, Spec } from "./types";

/** The tab pill's leading edge: the same spring, with a shorter response. */
function leading({ v, L }: CodeCtx) {
  const r = v.response * (1 - v.lead);
  return { k: L(Math.round(toStiffness(r))), c: L(+toDamping(r, v.damping).toFixed(1)), r: L(+r.toFixed(3)) };
}

export const toast: Spec = {
  id: "toast",
  name: "Toast stack",
  shelf: "Components",
  tagline: "Stacks to save space, fans out on hover",
  params: [
    response({ tuned: 0.4, villain: 0.85, note: "Unhurried. A toast is news, and news can walk in." }),
    damping({ tuned: 0.85, villain: 0.35, note: "Settles without a bounce, since three may arrive in a row." }),
    num("offset", "Stack offset", [0, 24, 1], { tuned: 10, villain: 22, unit: "px", role: "distance", note: "Just enough edge to count the ones behind." }),
    num("step", "Scale step", [0, 0.12, 0.01], { tuned: 0.05, villain: 0, role: "scale", note: "Each one back is a little smaller, so the pile has depth." }),
    num("gap", "Open gap", [0, 20, 1], { tuned: 8, villain: 2, unit: "px", role: "distance", note: "Room to aim at one without hitting its neighbor." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Stack spring" },
  line: springLines("react", "react-native", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useState } from "react";
      import { AnimatePresence, motion } from "motion/react";

      const HEIGHT = 44;

      export function ToastStack({ toasts }: { toasts: { id: number; text: string }[] }) {
        const [open, setOpen] = useState(false); // newest toast first

        return (
          <ol
            onPointerEnter={() => setOpen(true)}
            onPointerLeave={() => setOpen(false)}
            style={{ position: "relative", height: HEIGHT }}
          >
            <AnimatePresence>
              {toasts.slice(0, 3).map((t, i) => (
                <motion.li
                  key={t.id}
                  initial={{ y: 60, opacity: 0, scale: 1 }}
                  animate={{
                    y: open ? -i * (HEIGHT + ${c.n("gap")}) : -i * ${c.n("offset")},
                    scale: open ? 1 : 1 - i * ${c.n("step")},
                    opacity: 1,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: ${c.k()}, damping: ${c.c()} }}
                  style={{ position: "absolute", inset: 0, zIndex: 3 - i, transformOrigin: "50% 0" }}
                >
                  {t.text}
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        );
      }
    `),
    "react-native": (c) => dedent(`
      import { useEffect, useState } from "react";
      import { Pressable, Text } from "react-native";
      import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

      const HEIGHT = 44;
      const spring = { stiffness: ${c.k()}, damping: ${c.c()}, mass: 1 };

      function Toast({ text, i, open }: { text: string; i: number; open: boolean }) {
        const y = useSharedValue(60);
        const scale = useSharedValue(1);

        useEffect(() => {
          y.value = withSpring(open ? -i * (HEIGHT + ${c.n("gap")}) : -i * ${c.n("offset")}, spring);
          scale.value = withSpring(open ? 1 : 1 - i * ${c.n("step")}, spring);
        }, [i, open, y, scale]);

        const style = useAnimatedStyle(() => ({
          transform: [{ translateY: y.value }, { scale: scale.value }],
        }));

        return (
          <Animated.View style={[{ position: "absolute", height: HEIGHT, zIndex: 3 - i, transformOrigin: "top" }, style]}>
            <Text>{text}</Text>
          </Animated.View>
        );
      }

      export function ToastStack({ toasts }: { toasts: { id: number; text: string }[] }) {
        const [open, setOpen] = useState(false); // newest toast first
        return (
          <Pressable onPress={() => setOpen((o) => !o)} style={{ height: HEIGHT }}>
            {toasts.slice(0, 3).map((t, i) => <Toast key={t.id} text={t.text} i={i} open={open} />)}
          </Pressable>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct ToastItem: Identifiable, Equatable {
          let id = UUID()
          let text: String
      }

      struct ToastStack: View {
          let toasts: [ToastItem] // newest first
          @State private var open = false
          private let height: CGFloat = 44

          var body: some View {
              let shown = Array(toasts.prefix(3).enumerated())
              ZStack {
                  ForEach(shown, id: \\.element.id) { i, toast in
                      Text(toast.text)
                          .frame(width: 240, height: height)
                          .background(Color(white: 0.16), in: .rect(cornerRadius: 12))
                          .scaleEffect(open ? 1 : 1 - CGFloat(i) * ${c.n("step")}, anchor: .top)
                          .offset(y: open ? -CGFloat(i) * (height + ${c.n("gap")}) : -CGFloat(i) * ${c.n("offset")})
                          .zIndex(Double(3 - i))
                          .transition(.move(edge: .bottom).combined(with: .opacity))
                  }
              }
              .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: toasts)
              .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: open)
              .onTapGesture { open.toggle() }
              .onHover { open = $0 }
          }
      }
    `),
  },
  explainer: {
    what: "New toasts come up from the bottom edge and older ones step back, each a little smaller and a little higher. Hover the pile and it fans out so you can read all of them.",
    villain: "Badly tuned, the toasts are all the same size, spaced wide, on a loose spring. Three in a row and the corner of the screen is a juggling act.",
    why: [
      { title: "A count without a number", body: "Three edges peeking out say three things happened. You know how far behind you are before reading any of them." },
      { title: "It comes from where it lives", body: "Toasts enter from the edge they’ll leave through, so swiping one away later feels obvious." },
      { title: "Adding is an interruption", body: "A second toast usually lands while the first is still moving. Springs take the new target and carry on." },
    ],
    how: "Every toast owns three springs: position, scale and opacity. Its index decides the targets. Adding one shifts every index by one, and the springs do the rest.",
    behind: "Scaling from the center is the default, and it makes the edges of the pile uneven. Setting the origin to the top edge lines the steps up, and the pile suddenly looks like a pile.",
  },
  rules: ["spring", "no-bounce", "interrupt", "reduced"],
  checks: [
    noBounce("a burst of toasts turns into a jiggle"),
    { rule: "spring", key: "offset", ok: (v) => v.offset <= 16, say: (v) => `A ${v.offset}px offset shows too much of each toast. The pile stops reading as a pile.` },
  ],
  tryIt: ["offset", "step"],
};

export const tabs: Spec = {
  id: "tabs",
  name: "Tabs indicator",
  shelf: "Components",
  tagline: "A pill that travels, so you know where you were",
  params: [
    response({ tuned: 0.3, villain: 0.6, note: "The content has already switched. The pill only has to keep up." }),
    damping({ tuned: 0.85, villain: 0.35, note: "A hint of arrival. Any more and it nudges the wrong tab." }),
    num("lead", "Leading edge", [0, 0.7, 0.05], { tuned: 0.3, villain: 0, role: "amount", note: "The front edge runs ahead of the back, so the pill stretches as it goes." }),
    { key: "mode", label: "Moves by", type: "select", options: [{ value: "slide", label: "Slide" }, { value: "fade", label: "Fade" }], tuned: "slide", villain: "fade", note: "A fade says which tab. A slide also says which direction." },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Pill spring" },
  line: springLines("react", "react-native", "swiftui"),
  code: {
    react: (c) => c.v.mode === "slide" ? dedent(`
      import { useLayoutEffect, useRef } from "react";
      import { animate, motion, useMotionTemplate, useMotionValue } from "motion/react";

      // The leading edge runs on a quicker spring than the trailing one, so the pill stretches.
      const trail = { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} } as const;
      const lead = { type: "spring", stiffness: ${leading(c).k}, damping: ${leading(c).c} } as const;

      export function Tabs({ items, active, onSelect }: {
        items: string[]; active: string; onSelect: (item: string) => void;
      }) {
        const row = useRef<HTMLDivElement>(null);
        const left = useMotionValue(0);
        const right = useMotionValue(0);
        const clipPath = useMotionTemplate\`inset(0 \${right}px 0 \${left}px round 12px)\`;

        useLayoutEffect(() => {
          const tab = row.current!.querySelector<HTMLElement>('[aria-selected="true"]');
          if (!tab) return;
          const goingRight = tab.offsetLeft > left.get();
          animate(left, tab.offsetLeft, goingRight ? trail : lead);
          animate(right, row.current!.offsetWidth - tab.offsetLeft - tab.offsetWidth, goingRight ? lead : trail);
        }, [active, left, right]);

        return (
          <div ref={row} role="tablist" style={{ position: "relative", display: "flex" }}>
            <motion.span aria-hidden style={{ clipPath, position: "absolute", inset: 0, background: "#f3f0ea" }} />
            {items.map((item) => (
              <button key={item} role="tab" aria-selected={item === active} onClick={() => onSelect(item)} style={{ position: "relative" }}>
                {item}
              </button>
            ))}
          </div>
        );
      }
    `) : dedent(`
      import { motion } from "motion/react";

      export function Tabs({ items, active, onSelect }: {
        items: string[]; active: string; onSelect: (item: string) => void;
      }) {
        return (
          <div role="tablist" style={{ display: "flex" }}>
            {items.map((item) => (
              <button key={item} role="tab" aria-selected={item === active} onClick={() => onSelect(item)} style={{ position: "relative" }}>
                {/* Every tab has its own pill. Nothing travels, so there is no spring to tune. */}
                <motion.span
                  aria-hidden
                  initial={false}
                  animate={${c.L("{ opacity: item === active ? 1 : 0 }")}}
                  transition={{ duration: 0.2 }}
                  style={{ position: "absolute", inset: 0, borderRadius: 12, zIndex: -1, background: "#f3f0ea" }}
                />
                {item}
              </button>
            ))}
          </div>
        );
      }
    `),
    "react-native": (c) => c.v.mode === "slide" ? dedent(`
      import { useState } from "react";
      import { Pressable, Text, View } from "react-native";
      import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

      // The leading edge runs on a quicker spring than the trailing one, so the pill stretches.
      const trail = { stiffness: ${c.k()}, damping: ${c.c()}, mass: 1 };
      const lead = { stiffness: ${leading(c).k}, damping: ${leading(c).c}, mass: 1 };
      const TAB = 80;

      export function Tabs({ items }: { items: string[] }) {
        const [active, setActive] = useState(0);
        const left = useSharedValue(0);
        const right = useSharedValue(TAB);

        const select = (i: number) => {
          const goingRight = i > active;
          left.value = withSpring(i * TAB, goingRight ? trail : lead);
          right.value = withSpring((i + 1) * TAB, goingRight ? lead : trail);
          setActive(i);
        };

        const pill = useAnimatedStyle(() => ({
          width: right.value - left.value,
          transform: [{ translateX: left.value }],
        }));

        return (
          <View style={{ flexDirection: "row" }} accessibilityRole="tablist">
            <Animated.View style={[{ position: "absolute", height: 40, borderRadius: 10, backgroundColor: "#f3f0ea" }, pill]} />
            {items.map((item, i) => (
              <Pressable key={item} onPress={() => select(i)} style={{ width: TAB, height: 40 }} accessibilityRole="tab">
                <Text>{item}</Text>
              </Pressable>
            ))}
          </View>
        );
      }
    `) : dedent(`
      import { useState } from "react";
      import { Pressable, Text, View } from "react-native";
      import Animated, { ${c.L("FadeIn, FadeOut")} } from "react-native-reanimated";

      export function Tabs({ items }: { items: string[] }) {
        const [active, setActive] = useState(0);
        // Every tab has its own pill. Nothing travels, so there is no spring to tune.
        return (
          <View style={{ flexDirection: "row" }} accessibilityRole="tablist">
            {items.map((item, i) => (
              <Pressable key={item} onPress={() => setActive(i)} style={{ width: 80, height: 40 }} accessibilityRole="tab">
                {i === active && (
                  <Animated.View
                    entering={FadeIn.duration(220)}
                    exiting={FadeOut.duration(180)}
                    style={{ position: "absolute", width: 80, height: 40, borderRadius: 10, backgroundColor: "#f3f0ea" }}
                  />
                )}
                <Text>{item}</Text>
              </Pressable>
            ))}
          </View>
        );
      }
    `),
    swiftui: (c) => c.v.mode === "slide" ? dedent(`
      import SwiftUI

      struct FeelTabs: View {
          let items: [String]
          @Binding var active: Int
          @State private var goingRight = true
          private let tab: CGFloat = 80

          // The leading edge runs on a quicker spring than the trailing one, so the pill stretches.
          private let trail = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})
          private let lead = Animation.spring(response: ${leading(c).r}, dampingFraction: ${c.n("damping")})

          var body: some View {
              HStack(spacing: 0) {
                  ForEach(items.indices, id: \\.self) { i in
                      Button(items[i]) {
                          goingRight = i > active
                          active = i
                      }
                      .buttonStyle(.plain)
                      .frame(width: tab, height: 40)
                  }
              }
              .background {
                  RoundedRectangle(cornerRadius: 10)
                      .fill(.white.opacity(0.14))
                      .padding(.leading, CGFloat(active) * tab)
                      .animation(goingRight ? trail : lead, value: active)
                      .padding(.trailing, CGFloat(items.count - 1 - active) * tab)
                      .animation(goingRight ? lead : trail, value: active)
              }
              .sensoryFeedback(.selection, trigger: active)
          }
      }
    `) : dedent(`
      import SwiftUI

      struct FeelTabs: View {
          let items: [String]
          @Binding var active: Int

          var body: some View {
              HStack(spacing: 0) {
                  ForEach(items.indices, id: \\.self) { i in
                      Button(items[i]) { active = i }
                          .buttonStyle(.plain)
                          .frame(width: 80, height: 40)
                          .background {
                              // Every tab has its own pill. Nothing travels, so there is no spring to tune.
                              RoundedRectangle(cornerRadius: 10)
                                  .fill(.white.opacity(0.14))
                                  ${c.L(".opacity(i == active ? 1 : 0)")}
                                  .animation(.easeOut(duration: 0.2), value: active)
                          }
                  }
              }
              .sensoryFeedback(.selection, trigger: active)
          }
      }
    `),
  },
  explainer: {
    what: "Pick a tab and the pill slides to it, stretching a little as the front edge runs ahead of the back. The label changes color exactly where the pill covers it.",
    villain: "Badly tuned, it fades one pill out and another in. Nothing is wrong, exactly. You just can’t say afterward which way you moved.",
    why: [
      { title: "Travel is information", body: "The slide draws a line between where you were and where you are. Over a day of switching, that becomes a map." },
      { title: "The label changes at the edge", body: "There are two copies of the tabs, light and dark, and the pill is a window onto the dark one. No color transition to time, so none to get wrong." },
      { title: "It keeps up", body: "Click three tabs fast and the pill never queues. It turns around mid-flight." },
    ],
    how: "The left and right edges are two springs. Whichever edge is in front gets a shorter response, so the pill stretches into the move and gathers itself at the end.",
    behind: "With one spring for position, the pill arrives like a block on a rail. Splitting it into two edges cost one extra spring and made it feel like it had weight.",
  },
  rules: ["fast", "no-bounce", "interrupt", "reduced"],
  checks: [
    noBounce("the pill pokes into the next tab"),
    { rule: "interrupt", key: "mode", ok: (v) => v.mode === "slide", say: () => "It fades between tabs, so the direction of travel is lost." },
    springy(0.45),
  ],
  tryIt: ["lead", "response"],
};

export const island: Spec = {
  id: "island",
  name: "Morphing island",
  shelf: "Components",
  tagline: "One shape that grows to fit the news",
  params: [
    response({ tuned: 0.42, villain: 0.9, note: "Long enough to see it is the same object, short enough not to wait." }),
    damping({ tuned: 0.76, villain: 0.4, note: "A little give at the edges. It should feel soft, like it has surface tension." }),
    num("blur", "Content blur", [0, 16, 0.5], { tuned: 8, villain: 0, unit: "px", role: "blur", note: "The old text melts as the new text forms, so you never read both." }),
    num("contentMs", "Content fade", [60, 600, 10], { tuned: 180, villain: 480, unit: "ms", role: "duration", note: "Content leaves faster than the shape moves, so the shape is never waiting." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Shape spring" },
  line: springLines("react", "swiftui"),
  code: {
    react: (c) => dedent(`
      import type { ReactNode } from "react";
      import { AnimatePresence, motion } from "motion/react";

      type Size = { w: number; h: number; r: number };
      const MAX = { w: 300, h: 92 };

      // Clip a full-size box instead of animating width, so layout never runs.
      const clip = ({ w, h, r }: Size) =>
        \`inset(0px \${(MAX.w - w) / 2}px \${MAX.h - h}px \${(MAX.w - w) / 2}px round \${r}px)\`;

      export function Island({ id, size, children }: { id: string; size: Size; children: ReactNode }) {
        return (
          <motion.div
            initial={false}
            animate={{ clipPath: clip(size) }}
            transition={{ type: "spring", stiffness: ${c.k()}, damping: ${c.c()} }}
            style={{ width: MAX.w, height: MAX.h, background: "#000" }}
          >
            <AnimatePresence initial={false}>
              <motion.div
                key={id}
                // Arriving eases out. Leaving eases in, in half the time, so old and new never overlap.
                initial={{ opacity: 0, filter: "blur(${c.n("blur")}px)" }}
                animate={{ opacity: 1, filter: "blur(0px)", transition: { duration: ${c.n("contentMs", { mul: 0.001 })}, ease: [0.23, 1, 0.32, 1] } }}
                exit={{ opacity: 0, filter: "blur(${c.n("blur")}px)", transition: { duration: ${c.n("contentMs", { mul: 0.0005 })}, ease: [0.55, 0, 1, 0.45] } }}
                style={{ position: "absolute", width: MAX.w, height: size.h }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct Island<Content: View>: View {
          let id: String
          let size: CGSize
          let radius: CGFloat
          @ViewBuilder let content: () -> Content

          var body: some View {
              RoundedRectangle(cornerRadius: radius, style: .continuous)
                  .fill(.black)
                  .frame(width: size.width, height: size.height)
                  .overlay {
                      content()
                          .id(id)
                          .transition(.asymmetric(
                              insertion: BlurFade().animation(.easeOut(duration: ${c.n("contentMs", { mul: 0.001 })})),
                              removal: BlurFade().animation(.easeIn(duration: ${c.n("contentMs", { mul: 0.0005 })}))))
                  }
                  .clipShape(.rect(cornerRadius: radius, style: .continuous))
                  .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: id)
          }
      }

      private struct BlurFade: Transition {
          func body(content: Content, phase: TransitionPhase) -> some View {
              content
                  .opacity(phase.isIdentity ? 1 : 0)
                  .blur(radius: phase.isIdentity ? 0 : ${c.n("blur")})
          }
      }
    `),
  },
  explainer: {
    what: "A small pill sits at the top, minding its business. Start an export and it widens to show progress. When the export is done it opens into a card, then folds back up.",
    villain: "Badly tuned, it crossfades the text slowly inside a wobbling box. For half a second you can read both messages at once, which means you read neither.",
    why: [
      { title: "One object, three jobs", body: "Because the shape never disappears, you know the finished card is the same thing as the progress pill. No one had to label it." },
      { title: "Content moves first", body: "The old text is gone in 180 ms, well before the shape settles, so the container never squeezes words." },
      { title: "Soft, so it is friendly", body: "This is one of the few places here with visible bounce. It’s news you wanted, so it can arrive a little pleased." },
    ],
    how: "The box is always 300 by 92. A clip-path with rounded corners shows part of it, and three springs drive that clip’s width, height and radius. Nothing about layout changes, so nothing reflows.",
    behind: "Animating width and height is the obvious route, and it runs layout every frame. It also squashes the text. Clipping a box that never changes size solved both.",
  },
  rules: ["interrupt", "ease", "reduced"],
  checks: [
    { rule: "ease", key: "contentMs", ok: (v) => v.contentMs <= 260, say: (v) => `Content takes ${v.contentMs} ms to fade, so old and new text overlap.` },
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.6, say: (v) => `Damping at ${v.damping} makes the edges wobble more than once.` },
  ],
  tryIt: ["damping", "blur"],
};

export const gooey: Spec = {
  id: "gooey",
  name: "Gooey menu",
  shelf: "Components",
  tagline: "Actions that pull apart like liquid",
  params: [
    response({ tuned: 0.45, villain: 0.8, note: "The stretch between blobs needs a few frames to be seen." }),
    damping({ tuned: 0.66, villain: 1.1, note: "Liquid overshoots. Without it the goo looks like rubber cement." }),
    num("distance", "Distance", [40, 84, 1], { tuned: 66, villain: 44, unit: "px", role: "distance", note: "Far enough that each blob breaks free of the middle." }),
    num("stagger", "Stagger", [0, 120, 5], { tuned: 30, villain: 0, unit: "ms", role: "stagger", note: "They leave one at a time, so you see each one detach." }),
    num("goo", "Surface tension", [0, 14, 0.5], { tuned: 8, villain: 0, unit: "px", role: "blur", note: "The blur inside the filter. More blur, longer bridges." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Blob spring" },
  line: springLines("react"),
  code: {
    react: (c) => dedent(`
      import { useState } from "react";
      import { motion } from "motion/react";

      const ANGLES = [-150, -90, -30];

      export function GooeyMenu() {
        const [open, setOpen] = useState(false);

        return (
          <svg width="240" height="200" onClick={() => setOpen((o) => !o)}>
            <filter id="goo" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="${c.n("goo")}" />
              {/* Push alpha to a hard edge: overlapping blurs become one shape. */}
              <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" />
            </filter>
            <g filter="url(#goo)" transform="translate(120 140)">
              <circle r="28" />
              {ANGLES.map((deg, i) => {
                const a = (deg * Math.PI) / 180;
                return (
                  <motion.circle
                    key={deg}
                    r="22"
                    initial={false}
                    animate={{
                      x: open ? Math.cos(a) * ${c.n("distance")} : 0,
                      y: open ? Math.sin(a) * ${c.n("distance")} : 0,
                    }}
                    transition={{ type: "spring", stiffness: ${c.k()}, damping: ${c.c()}, delay: i * ${c.n("stagger", { mul: 0.001 })} }}
                  />
                );
              })}
            </g>
          </svg>
        );
      }
    `),
  },
  explainer: {
    what: "Press the plus and three actions ooze out of it. They stay joined by a thin neck of liquid, then snap free. Press again and the middle swallows them.",
    villain: "With the filter off, they are four circles sliding apart. Everything still works, and there is no reason to look at it twice.",
    why: [
      { title: "It shows parentage", body: "The neck between blobs says these actions came out of that button. A plain menu has to say it with a shadow and an arrow." },
      { title: "Rare, so it can play", body: "You open this a few times a session. That’s the frequency where a bit of theater earns its keep." },
      { title: "Icons stay crisp", body: "The goo is a layer underneath. Icons sit on top, outside the filter, so they never melt." },
    ],
    how: "An SVG filter blurs the circles, then a color matrix pushes the alpha back to a hard edge. Where two blurs overlap, their sum crosses the edge too, and that overlap is the neck.",
    behind: "Putting the icons inside the filtered group is easier and gives you melted icons. Two layers, one melted and one sharp, reading the same springs, is the whole trick.",
  },
  rules: ["interrupt", "spring", "reduced"],
  checks: [
    { rule: "spring", key: "damping", ok: (v) => v.damping <= 0.95, say: (v) => `Damping at ${v.damping} kills the overshoot, so the liquid reads as plastic.` },
    { rule: "spring", key: "goo", ok: (v) => v.goo >= 3, say: () => "Surface tension is too low for the blobs to join." },
  ],
  tryIt: ["goo", "distance"],
};

export const beam: Spec = {
  id: "beam",
  name: "Border beam",
  shelf: "Components",
  tagline: "Light that circles while the agent listens",
  params: [
    num("period", "One lap", [0.6, 8, 0.1], { tuned: 3.6, villain: 0.9, unit: "s", role: "duration", note: "Slower than a breath. It should be seen from the corner of the eye." }),
    num("arc", "Arc", [20, 260, 5], { tuned: 80, villain: 240, unit: "°", role: "amount", note: "A comet. Past half the border it turns into a frame." }),
    num("glow", "Glow", [0, 28, 1], { tuned: 12, villain: 0, unit: "px", role: "blur", note: "Spills inward, so the light looks like it has a source." }),
    num("strength", "Strength", [0, 1, 0.05], { tuned: 0.85, villain: 1, role: "amount", note: "Holds back until you focus the field." }),
    { key: "colorA", label: "Head", type: "color", tuned: "#c9f2ff", villain: "#ff00e5", note: "Nearly white, because the brightest part of a light is." },
    { key: "colorB", label: "Tail", type: "color", tuned: "#5d7bff", villain: "#00ff47", note: "Cooler as it trails off." },
  ],
  curve: undefined,
  line: {
    react: (c) => `animate={{ rotate: 360 }} transition={{ duration: ${c.n("period")} }}`,
    swiftui: (c) => `AngularGradient(…, angle: .degrees(t / ${c.n("period")} * 360))`,
  },
  code: {
    react: (c) => dedent(`
      import type { ReactNode } from "react";
      import { motion } from "motion/react";

      const light = \`conic-gradient(from 0deg, transparent \${360 - ${c.n("arc")}}deg, ${c.s("colorB")} \${360 - ${c.n("arc")} * 0.35}deg, ${c.s("colorA")} 360deg)\`;

      // Show only a ring: fill everything, then cut the inside out.
      const ring = {
        position: "absolute", inset: 0, padding: 1.5, borderRadius: 18, overflow: "hidden",
        mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
      } as const;

      export function BorderBeam({ children }: { children: ReactNode }) {
        return (
          <div style={{ position: "relative", borderRadius: 18 }}>
            {[0, ${c.n("glow")}].map((blur) => (
              <div key={blur} aria-hidden style={{ ...ring, filter: \`blur(\${blur}px)\`, opacity: ${c.n("strength")} }}>
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: ${c.n("period")}, ease: "linear", repeat: Infinity }}
                  style={{ position: "absolute", inset: "-150%", background: light }}
                />
              </div>
            ))}
            {children}
          </div>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct BorderBeam: ViewModifier {
          private let head = Color(.sRGB, red: ${c.rgb("colorA").replace(/, /, ", green: ").replace(/, (?!green)/, ", blue: ")})
          private let tail = Color(.sRGB, red: ${c.rgb("colorB").replace(/, /, ", green: ").replace(/, (?!green)/, ", blue: ")})

          func body(content: Content) -> some View {
              content.overlay {
                  TimelineView(.animation) { timeline in
                      let t = timeline.date.timeIntervalSinceReferenceDate
                      let light = AngularGradient(
                          stops: [
                              .init(color: .clear, location: 1 - ${c.n("arc")} / 360),
                              .init(color: tail, location: 1 - ${c.n("arc")} / 360 * 0.35),
                              .init(color: head, location: 1),
                          ],
                          center: .center,
                          angle: .degrees(t / ${c.n("period")} * 360)
                      )
                      ZStack {
                          RoundedRectangle(cornerRadius: 18).strokeBorder(light, lineWidth: 1.5)
                          RoundedRectangle(cornerRadius: 18).strokeBorder(light, lineWidth: 3).blur(radius: ${c.n("glow")})
                      }
                      .opacity(${c.n("strength")})
                      .clipShape(.rect(cornerRadius: 18))
                  }
                  .allowsHitTesting(false)
              }
          }
      }
    `),
  },
  explainer: {
    what: "A thin light runs around the edge of a prompt field, with a soft glow falling inside. Focus the field and it brightens.",
    villain: "Badly tuned, it laps the field every second in two neon colors with no glow. It’s the same idea and you can’t type next to it.",
    why: [
      { title: "Peripheral by design", body: "It says the agent is awake. That’s a background fact, so it has to be noticeable without being watchable." },
      { title: "Light has a falloff", body: "The glow is the same ring, blurred, clipped to the inside. Your eye reads the pair as one light source." },
      { title: "It reacts to you", body: "Idle runs at about half strength. Focus brings it up, so the field seems to pay attention." },
    ],
    how: "A conic gradient on an oversized square turns behind a mask that only lets the border through. Only the square’s rotation changes, so it runs on the GPU.",
    behind: "Animating the gradient’s angle repaints the gradient every frame. Rotating a square that already has the gradient painted on it looks identical and costs nearly nothing.",
  },
  rules: ["reduced"],
  checks: [
    { rule: "reduced", key: "period", ok: (v) => v.period >= 2, say: (v) => `One lap every ${v.period}s pulls the eye away from the text.` },
    { rule: "reduced", key: "arc", ok: (v) => v.arc <= 160, say: (v) => `A ${v.arc}° arc covers so much of the border it stops reading as movement.` },
  ],
  tryIt: ["period", "glow"],
};
