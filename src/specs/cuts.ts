import { dedent } from "./code";
import { damping, noBounce, num, response, springLines, springy } from "./helpers";
import type { Spec } from "./types";

export const nextcut: Spec = {
  id: "nextcut",
  name: "Next cut",
  shelf: "Editor",
  tagline: "Autocomplete, for editing",
  params: [
    num("look", "Looks ahead", [1, 170, 1], { tuned: 150, villain: 1, unit: "px", role: "distance", note: "How early it speaks up. At this size, three seconds before you get there." }),
    num("think", "Thinks for", [0, 1500, 10], { tuned: 120, villain: 1200, unit: "ms", role: "duration", note: "From one edit to the next offer. You should never be waiting for it." }),
    num("zoom", "Punch in", [1, 1.8, 0.01], { tuned: 1.28, villain: 1.8, unit: "×", role: "scale", note: "Close enough to mean it. Any closer and you can see up their nose." }),
    response({ tuned: 0.34, villain: 0.95, note: "How quickly the gap shuts." }),
    damping({ tuned: 0.86, villain: 0.35, note: "Next to no bounce. A cut that wobbles isn’t a cut." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Closing the gap" },
  line: springLines("react", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { useState, type KeyboardEvent } from "react";
      import { motion } from "motion/react";

      interface Part { id: string; width: number }
      interface Edit { label: string; part: string }

      const spring = { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} } as const;

      export function Timeline({ parts, edits, playhead }: { parts: Part[]; edits: Edit[]; playhead: number }) {
        const [answers, setAnswers] = useState<boolean[]>([]);
        const gone = new Set(edits.filter((_, i) => answers[i]).map((e) => e.part));
        const next = edits[answers.length];

        const left = (id: string) => {
          const before = parts.slice(0, parts.findIndex((p) => p.id === id));
          return before.reduce((x, p) => x + (gone.has(p.id) ? 0 : p.width), 0);
        };
        // It asks early, while there’s still time to think.
        const isOffering = !!next && left(next.part) - playhead < ${c.n("look")};

        const onKeyDown = (e: KeyboardEvent) => {
          // Nothing on offer, so Tab is only Tab. And Shift Tab always gets you out.
          if (!isOffering || e.shiftKey || (e.key !== "Tab" && e.key !== "Escape")) return;
          e.preventDefault();
          setAnswers([...answers, e.key === "Tab"]);
        };

        return (
          <div tabIndex={0} onKeyDown={onKeyDown} style={{ position: "relative", height: 46 }}>
            {parts.map((p) => (
              // Cut one, and everything after it already knows where to go.
              <motion.div
                key={p.id}
                animate={{ x: left(p.id), width: gone.has(p.id) ? 0 : p.width }}
                transition={spring}
                style={{ position: "absolute", height: 46 }}
                data-offered={isOffering && next.part === p.id}
              />
            ))}
            {isOffering && (
              <button onClick={() => setAnswers([...answers, true])}>
                <kbd>tab</kbd> {next.label}
              </button>
            )}
          </div>
        );
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct Part: Identifiable { let id: String; let width: Double }
      struct Edit { let label: String; let part: String }

      struct Timeline: View {
          let parts: [Part]
          let edits: [Edit]
          let playhead: Double
          @State private var answers: [Bool] = []

          private var gone: Set<String> { Set(zip(edits, answers).filter(\\.1).map(\\.0.part)) }
          /// It asks early, while there’s still time to think.
          private var offer: Edit? {
              guard answers.count < edits.count else { return nil }
              let next = edits[answers.count]
              return left(next.part) - playhead < ${c.n("look")} ? next : nil
          }

          var body: some View {
              // Cut one, and everything after it closes up.
              HStack(spacing: 0) {
                  ForEach(parts) { part in
                      Waveform(part: part, isOffered: offer?.part == part.id)
                          .frame(width: gone.contains(part.id) ? 0 : part.width)
                          .clipped()
                  }
              }
              .overlay(alignment: .bottom) {
                  if let offer {
                      Button(offer.label) { answer(true) }
                          .keyboardShortcut(.tab, modifiers: [])
                  }
              }
              .onExitCommand { answer(false) }
          }

          private func answer(_ yes: Bool) {
              guard offer != nil else { return }
              withAnimation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) { answers.append(yes) }
          }

          private func left(_ id: String) -> Double {
              parts.prefix { $0.id != id }.filter { !gone.contains($0.id) }.reduce(0) { $0 + $1.width }
          }
      }
    `),
  },
  explainer: {
    what: "Autocomplete, but for a film. While you watch, it works out what you’d do next and stripes it on the timeline. Tab does it. Escape doesn’t.",
    villain: "Badly tuned, it thinks for over a second, speaks up when you’re already there, and closes the gap like a slinky. You’d be quicker with scissors.",
    why: [
      { title: "You already know the next one", body: "Taking the ums out of a talk is the same three keys, two hundred times. You know what the next cut is before you make it. So can it, and it can have it ready." },
      { title: "It asks before you get there", body: "The stripes turn up about three seconds early, while you’re listening to the sentence before. By the time you arrive you’ve made up your mind, so the film never has to stop. If you haven’t, it waits for you." },
      { title: "Nothing happens until you say", body: "It’s stripes, not a cut. Escape leaves it alone, one undo takes back one edit, and the words stay on screen so you can read what you’re about to lose." },
      { title: "Tab is still Tab", body: "When there’s nothing on offer, Tab moves on to the next button like it does everywhere else. Shift and Tab always does. Clever keyboards that trap people aren’t clever." },
    ],
    how: "Every part of the timeline has a spring for its width. To cut one, aim its width at zero. Nothing else has to move, because everything after it is already placed by adding up what came before. Undo aims the width back where it was, even half way through.",
    behind: "Cardboard keeps a public list of the problems they think are hard. Number five is guessing the next edit, the way a code editor guesses the next line. I don’t have their model. But half of that problem is the moment between the guess and the yes, and I could have a go at that half.",
  },
  rules: ["fast", "spring", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "think", ok: (v) => v.think <= 300, say: (v) => `It thinks for ${v.think} ms. They’ve made the cut themselves by then.` },
    { rule: "interrupt", key: "look", ok: (v) => v.look >= 60, say: () => "It only speaks up once you’re there, so the film has to stop and wait." },
    springy(0.6),
    noBounce("the cut wobbles shut"),
  ],
  tryIt: ["look", "think"],
};

export const merge: Spec = {
  id: "merge",
  name: "Merge cuts",
  shelf: "Editor",
  tagline: "Two edits, and everything in between",
  params: [
    num("ribbon", "Ribbons", [0, 1, 0.01], { tuned: 0.34, villain: 0, role: "amount", note: "How much you can see of where everything goes. Without them it’s spot the difference." }),
    num("flick", "Flick", [0, 0.4, 0.01], { tuned: 0.18, villain: 0, unit: "s", role: "amount", note: "How far ahead it looks when you let go. A short, quick flick should be enough." }),
    num("lift", "Lift", [0, 30, 1], { tuned: 9, villain: 0, unit: "px", role: "distance", note: "A clip that’s going a long way gets picked up, so it can go over the others." }),
    response({ tuned: 0.46, villain: 1, note: "How long it takes to get the rest of the way." }),
    damping({ tuned: 0.78, villain: 0.35, note: "A little over, because you threw it." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Letting go" },
  line: springLines("react", "swiftui"),
  code: {
    react: (c) => dedent(`
      import { animate, motion, useMotionValue, useTransform, type MotionValue } from "motion/react";

      interface Spot { x: number; w: number }
      interface Clip { id: string; tint: string; mine: Spot; theirs: Spot }

      const GAP = 184;
      const spring = { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} } as const;

      /** A clip, some of the way from your cut to theirs. A clip that isn’t there has no width. */
      function spot({ mine, theirs }: Clip, p: number) {
        const e = p * p * (3 - 2 * p);
        return { x: mine.x + (theirs.x - mine.x) * e, w: mine.w + (theirs.w - mine.w) * e };
      }

      /** And the ribbon is only that, all the way down. */
      function ribbon(clip: Clip) {
        const down: string[] = [], up: string[] = [];
        for (let k = 0; k <= 22; k++) {
          const { x, w } = spot(clip, k / 22), y = (k / 22) * GAP;
          down.push(\`\${x} \${y}\`);
          up.unshift(\`\${x + w} \${y}\`);
        }
        return \`M\${[...down, ...up].join("L")}Z\`;
      }

      export function Merge({ clips }: { clips: Clip[] }) {
        const y = useMotionValue(0);
        const p = useTransform(y, [0, GAP], [0, 1]);

        return (
          <div style={{ position: "relative" }}>
            <svg width="320" height={GAP}>
              {clips.map((clip) => <path key={clip.id} d={ribbon(clip)} fill={clip.tint} opacity={${c.n("ribbon")}} />)}
            </svg>
            <motion.div
              drag="y"
              dragConstraints={{ top: 0, bottom: GAP }}
              dragElastic={0.22}
              dragMomentum={false}
              onDragEnd={(_, { velocity }) => {
                // Not where you let go, but where it was going.
                const end = y.get() + velocity.y * ${c.n("flick")};
                animate(y, end > GAP / 2 ? GAP : 0, { ...spring, velocity: velocity.y });
              }}
              style={{ y, position: "absolute", top: 0, left: 0, width: 320, height: 50 }}
            >
              {clips.map((clip) => <Footage key={clip.id} clip={clip} p={p} />)}
            </motion.div>
          </div>
        );
      }

      function Footage({ clip, p }: { clip: Clip; p: MotionValue<number> }) {
        const x = useTransform(p, (p) => spot(clip, p).x);
        const width = useTransform(p, (p) => spot(clip, p).w);
        // A long way to go, so it goes over the top.
        const far = Math.abs(clip.theirs.x - clip.mine.x) > 60;
        const y = useTransform(p, (p) => (far ? -${c.n("lift")} * 4 * p * (1 - p) : 0));
        return <motion.div style={{ x, y, width, position: "absolute", height: 50, background: clip.tint, zIndex: far ? 1 : 0 }} />;
      }
    `),
    swiftui: (c) => dedent(`
      import SwiftUI

      struct Clip: Identifiable {
          struct Spot { var x, w: Double }
          let id: String, tint: Color
          var mine, theirs: Spot

          /// Some of the way from your cut to theirs. A clip that isn’t there has no width.
          func spot(_ p: Double) -> Spot {
              let e = p * p * (3 - 2 * p)
              return Spot(x: mine.x + (theirs.x - mine.x) * e, w: mine.w + (theirs.w - mine.w) * e)
          }
      }

      struct Merge: View {
          let clips: [Clip]
          @State private var p = 0.0
          @State private var start = 0.0
          private let gap = 184.0

          var body: some View {
              ZStack(alignment: .topLeading) {
                  ForEach(clips) { Ribbon(clip: $0).fill($0.tint).opacity(${c.n("ribbon")}) }
                  Row(clips: clips, p: p, gap: gap).gesture(drag)
              }
              .frame(width: 320, height: gap)
          }

          private var drag: some Gesture {
              DragGesture()
                  .onChanged { p = start + $0.translation.height / gap }
                  .onEnded {
                      // Not where you let go, but where it was going.
                      let end = p + $0.velocity.height / gap * ${c.n("flick")}
                      start = end > 0.5 ? 1 : 0
                      withAnimation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) { p = start }
                  }
          }
      }

      /// The clip, all the way down.
      struct Ribbon: Shape {
          let clip: Clip

          func path(in rect: CGRect) -> Path {
              let steps = stride(from: 0.0, through: 1, by: 0.05).map { ($0 * rect.height, clip.spot($0)) }
              return Path { path in
                  path.addLines(steps.map { CGPoint(x: $1.x, y: $0) } + steps.reversed().map { CGPoint(x: $1.x + $1.w, y: $0) })
                  path.closeSubpath()
              }
          }
      }
    `),
  },
  explainer: {
    what: "Two cuts of the same film: the one you made, and the one the Director made from it. Drag your clips down the ribbons and one turns into the other. If there’s a change you don’t like, switch it off.",
    villain: "Badly tuned, it takes the ribbons away and ignores your flick. So some clips swap with some other clips, and you have to play spot the difference with your own film.",
    why: [
      { title: "You can see what it did", body: "A list would say the hook moved from 0:14 to 0:00. Here it’s the ribbon that crosses all the others. Thinner means trimmed. One that comes to a point is gone, and one that starts from a point is new." },
      { title: "Half way is a place", body: "This isn’t a slider next to your film, it is your film. Hold it half way and it’s half way changed. Rock it back and forth over the part you’re not sure about, and you’ll know." },
      { title: "Keep some of it", body: "Nobody takes every note they’re given. Each change is its own switch. Turn one off and the bottom cut closes up without it, ribbons and all." },
    ],
    how: "Every clip has two places to be. The ribbon is the clip drawn at every point in between, with one bit of arithmetic for both, so the two can’t disagree. When you let go it works out where you were throwing it, and carries on from the speed you gave it.",
    behind: "Also from Cardboard’s list of hard problems: number ten, version control for film. You change a cut, an agent changes it too, and somebody ends up with final_v3. Code solved this with two columns and a lot of plus signs. I wanted one you could pick up. Their agent really is called Director, so the bottom one named itself.",
  },
  rules: ["spring", "interrupt", "reduced"],
  checks: [
    { rule: "ease", key: "ribbon", ok: (v) => v.ribbon >= 0.15, say: () => "You can’t see where anything went." },
    { rule: "interrupt", key: "flick", ok: (v) => v.flick >= 0.08, say: () => "It ignores how fast you threw it." },
    springy(0.6),
  ],
  tryIt: ["ribbon", "flick"],
};
