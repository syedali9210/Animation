import { dedent } from "./code";
import { damping, num, response, springLines } from "./helpers";
import type { Spec } from "./types";

/*
 * Made for Cardboard, in Cardboard's editor: its greys, its timeline, and its Director.
 */

export const review: Spec = {
  id: "review",
  name: "Review an edit",
  shelf: "Editor",
  tagline: "What a diff looks like on a timeline",
  params: [
    num("before", "Starts early", [0, 2, 0.1], { tuned: 0.9, villain: 0, unit: "s", role: "duration", note: "You can’t judge a cut without hearing what’s before it. A second is enough." }),
    num("after", "Plays past", [0.2, 3, 0.1], { tuned: 1.3, villain: 0.3, unit: "s", role: "duration", note: "Then it stops, so the playhead is still there when you decide." }),
    response({ tuned: 0.38, villain: 1.1, note: "How quickly the timeline opens. Quick, because you’ll do this for every change." }),
    damping({ tuned: 1, villain: 0.35, min: 0.2, max: 1.2, note: "No bounce at all. These are clips with exact lengths, and they should look it." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Opening" },
  line: springLines("react"),
  code: {
    react: (c) => dedent(`
      import { useEffect, useState } from "react";
      import { motion, useReducedMotion } from "motion/react";

      type Verdict = "new" | "kept" | "undone";
      /** A stretch of the timeline. If an edit took it out, cutBy says which one. */
      interface Part { id: string; clip: string; from: number; secs: number; cutBy?: number }
      interface Change { label: string; at: number }
      interface Player { playBetween(from: number, to: number): void }

      const PX_PER_SEC = 12;
      const spring = { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} } as const;

      export function ReviewTimeline({ parts, changes, player }: { parts: Part[]; changes: Change[]; player: Player }) {
        const [said, setSaid] = useState<Verdict[]>(() => changes.map(() => "new"));
        const [focus, setFocus] = useState(0);
        const move = useReducedMotion() ? { duration: 0 } : spring;

        // Go to a change, and play across it once.
        const look = (i: number) => {
          const k = (i + changes.length) % changes.length;
          setFocus(k);
          player.playBetween(changes[k].at - ${c.n("before")}, changes[k].at + ${c.n("after")});
        };

        const decide = (verdict: Verdict) => {
          const now = said.with(focus, verdict);
          setSaid(now);
          const later = now.indexOf("new", focus);
          const next = later < 0 ? now.indexOf("new") : later;
          if (next < 0) setFocus(-1);
          else look(next);
        };

        useEffect(() => {
          const onKey = (e: KeyboardEvent) => {
            if ((e.target as Element).closest("input, textarea, button")) return;
            // Up and Down already go from cut to cut in an editor.
            const does = {
              ArrowDown: () => look(focus + 1),
              ArrowUp: () => look(focus - 1),
              Enter: () => decide("kept"),
              Backspace: () => decide("undone"),
            }[e.key];
            if (!does || focus < 0) return;
            e.preventDefault();
            does();
          };
          window.addEventListener("keydown", onKey);
          return () => window.removeEventListener("keydown", onKey);
        });

        return (
          <div style={{ display: "flex", height: 56 }}>
            {parts.map((part) => {
              const isOut = part.cutBy !== undefined && said[part.cutBy] !== "undone";
              // What was cut takes up no room, until you’re looking at the cut.
              const isOpen = !isOut || part.cutBy === focus;
              return (
                <motion.div
                  key={part.id}
                  initial={false}
                  animate={{ width: isOpen ? part.secs * PX_PER_SEC : 0 }}
                  transition={move}
                  style={{ position: "relative", overflow: "hidden" }}
                >
                  <Filmstrip clip={part.clip} from={part.from} width={part.secs * PX_PER_SEC} />
                  {/* Undo takes the red off, from left to right. */}
                  <motion.i
                    className="removed"
                    initial={false}
                    animate={{ width: isOut ? "100%" : "0%" }}
                    transition={move}
                    style={{ position: "absolute", inset: "0 0 0 auto" }}
                  />
                </motion.div>
              );
            })}
          </div>
        );
      }
    `),
  },
  explainer: {
    what: "The Director made five changes to your cut. Step through them, and the playhead goes to each one and plays across it. Whatever was taken out opens back up where it was, so you can see it. Keep it or undo it, and you’re on to the next.",
    villain: "Badly tuned, it starts playing on the cut itself, so it’s over before you’ve looked. The timeline takes a second to open, and the clips bounce when it does.",
    why: [
      { title: "Show the change, not a list of changes", body: "One message can turn into twenty edits, and a written summary makes you go and find each one. Here the summary is the way in: every line of it takes you to the frame it’s about." },
      { title: "What was cut has a length", body: "In code you can cross a line out. On a timeline the thing you want to know is how much went. So it opens up again at its real width, in red, and everything after it moves along. Nothing is added to the cut; the playhead skips straight over it." },
      { title: "The buttons stay where they are", body: "The bar is the same width whatever it says, so Keep is under your pointer for all five. Reviewing should take as long as watching, and no longer." },
      { title: "Keys an editor already knows", body: "Up and Down go from cut to cut in Premiere and Resolve, so here they go from change to change. Return keeps and Delete undoes. Hold B to see how it was, and let go to come back." },
    ],
    beats: [
      { at: "Step to a change", what: "The playhead goes to just before it, plays across it once, and stops.", how: "glide 0.2, 1 · from −0.9 s to +1.3 s" },
      { at: "Something was cut", what: "It opens where it used to be, and everything after it moves along, ruler included.", how: "spring 0.38, 1 · 12 pt a second" },
      { at: "Something moved", what: "The gap it left opens, with an arrow to where it went.", how: "spring 0.38, 1" },
      { at: "A color change", what: "The preview wipes to half before, half after. Drag it.", how: "spring 0.6, 1 · from 100% to 50%" },
      { at: "Keep", what: "The gap closes, and the next one opens.", how: "spring 0.38, 1" },
      { at: "Undo", what: "The red comes off from left to right, and the two halves of the clip join up.", how: "spring 0.3, 1 · corners 5 pt to 0" },
      { at: "Hold Before", what: "The change comes out for as long as you hold it. If something was cut, it plays.", how: "spring 0.3, 1" },
      { at: "The last one", what: "The bar goes down, and the chat says what you decided.", how: "spring 0.34, 1" },
    ],
    how: "Each stretch of the timeline has two springs: how far it’s open, and how much of it is really in the cut. Where everything goes is a running total of the first one. What time it is comes from the second. So the ruler, the music and the playhead all agree, even half way through a move, and you can change your mind at any point.",
    behind: "Cardboard keeps a public list of the problems it finds hard, and one of them is what a diff should look like on a timeline. Code has it easy: both versions are text, and you can print one under the other. Footage that’s been cut isn’t anywhere. So this puts it back, in its place and at its size, for as long as it takes to decide.",
  },
  rules: ["fast", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "response", ok: (v) => v.response <= 0.6, say: (v) => `The timeline takes ${v.response} s to open. With twenty changes to go through, that adds up.` },
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.85, say: (v) => `Damping is ${v.damping}, so clips overshoot. They have exact lengths, and they should look it.` },
    { rule: "interrupt", key: "before", ok: (v) => v.before >= 0.4, say: () => "It starts playing on the cut itself. By the time you look, you’ve missed it." },
  ],
  tryIt: ["before", "response"],
};

export const match: Spec = {
  id: "match",
  name: "Match a look",
  shelf: "Editor",
  tagline: "Take a reference apart, and keep what you meant",
  params: [
    num("stagger", "One after another", [0, 0.6, 0.02], { tuned: 0.16, villain: 0.6, unit: "s", role: "stagger", note: "The gap between one part landing and the next. Long enough to see what each one did." }),
    response({ tuned: 0.5, villain: 1.2, note: "How quickly the picture changes. Slower than a button, because it’s a color and your eye has to follow it." }),
    damping({ tuned: 1, villain: 0.3, note: "No overshoot. A picture that pumps up and down on its way can’t be judged." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Changing look" },
  line: springLines("react"),
  code: {
    react: (c) => dedent(`
      import { useEffect, useState, type PointerEvent } from "react";
      import { motion, useSpring, useTransform } from "motion/react";

      const PARTS = ["Color", "Contrast", "Faded blacks", "Grain", "Vignette"] as const;
      type Part = (typeof PARTS)[number];
      type Look = Record<Part, number>;

      export function MatchLook({ frame, matched }: { frame: TexImageSource; matched: Look }) {
        const [look, setLook] = useState(matched);
        const [pointedAt, pointAt] = useState<Part | null>(null);

        return (
          <>
            <Preview frame={frame} look={look} without={pointedAt} />
            {PARTS.map((part) => (
              <FilledSlider
                key={part}
                label={part}
                value={look[part]}
                onChange={(n) => setLook({ ...look, [part]: n })}
                onPointerEnter={() => pointAt(part)}
                onPointerLeave={() => pointAt(null)}
                onFocus={() => pointAt(part)}
                onBlur={() => pointAt(null)}
              />
            ))}
          </>
        );
      }

      /** With it on the right. Without it on the left. */
      function Preview({ frame, look, without }: { frame: TexImageSource; look: Look; without: Part | null }) {
        const split = useSpring(0, { stiffness: 386, damping: 39 });
        useEffect(() => split.set(without ? 50 : 0), [split, without]);
        const clipPath = useTransform(split, (p) => \`inset(0 \${100 - p}% 0 0)\`);

        return (
          <div style={{ position: "relative" }}>
            <Graded frame={frame} look={look} />
            <motion.div style={{ position: "absolute", inset: 0, clipPath }}>
              <Graded frame={frame} look={without ? { ...look, [without]: 0 } : look} />
            </motion.div>
          </div>
        );
      }

      /** The whole row is the slider, so there’s nothing to aim at. */
      function FilledSlider({ label, value, onChange, ...rest }: {
        label: string; value: number; onChange(n: number): void;
      } & Pick<React.ComponentProps<"div">, "onPointerEnter" | "onPointerLeave" | "onFocus" | "onBlur">) {
        const set = (n: number) => onChange(Math.min(1, Math.max(0, n)));
        const follow = (e: PointerEvent<HTMLDivElement>) => {
          const row = e.currentTarget.getBoundingClientRect();
          set((e.clientX - row.left) / row.width);
        };

        return (
          <div
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(value * 100)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              follow(e);
            }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e)}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
              if (by) set(value + by);
            }}
            {...rest}
          >
            <i style={{ transform: \`scaleX(\${value})\` }} />
            {label}
            <output>{Math.round(value * 100)}%</output>
          </div>
        );
      }

      /** Every number in the look is a spring, so one look turns into the next. */
      const settle = { stiffness: ${c.k()}, damping: ${c.c()} };
    `),
  },
  explainer: {
    what: "Show the Director a picture and say “like this”. It comes back with the five things that make it look that way, each on its own slider. Point at one and the preview splits, so you can see what it’s doing. Turn off the ones you didn’t mean.",
    villain: "Badly tuned, it takes half a second over each part and overshoots every time. The picture pumps up and down until it settles, and you can’t judge a color that won’t hold still.",
    why: [
      { title: "“Like this” means some of this", body: "Nobody who sends a reference wants all of it. They want the color and not the grain, or the grain and not the color. One strength slider can’t say that, so there’s one for each." },
      { title: "Point at it to see it", body: "Contrast and vignette are only words until you see them. Point at a row and the preview splits down the middle: with it on one side, without it on the other. You can go down all five in two seconds." },
      { title: "The row is the handle", body: "There’s no small dot to catch. Press anywhere in a row and drag, which is how Cardboard’s own sliders work." },
      { title: "One clip first", body: "It changes the clip you asked about and nothing else. When you’re happy, one button puts it on the rest, and the same button takes it off." },
    ],
    beats: [
      { at: "It’s been read", what: "The sliders fill from the top, and the picture changes with each one.", how: "0.16 s apart · spring 0.5, 1" },
      { at: "Point at a part", what: "The preview splits in half.", how: "spring 0.32, 1 · to 50%" },
      { at: "Drag it", what: "The picture follows the pointer.", how: "no delay" },
      { at: "Switch it off", what: "The slider empties, but it remembers where it was.", how: "spring 0.22, 1" },
      { at: "Another reference", what: "Every slider goes to its new place, and the color goes with them.", how: "spring 0.5, 1 · 0.03 s apart" },
      { at: "Use on all five", what: "The thumbnails change, starting with the nearest.", how: "0.16 s apart · spring 0.4, 1" },
      { at: "Hold Before", what: "The old picture wipes across, for as long as you hold it.", how: "spring 0.16, 1" },
    ],
    how: "A look is thirteen numbers in a shader: temperature, saturation, what’s added to the shadows, and so on. Each is on a spring, so one look turns into another without a jump, and you can catch a slider half way. The split draws the frame a second time with one part set to zero. There isn’t any video in here, either. All five shots are drawn by the same shader, so there was nothing to download.",
    behind: "Style references are on Cardboard’s list of hard problems: knowing which parts of one to use, and which to leave. A model can make a good guess at that. This is what I’d want in my hands for the times it guesses wrong.",
  },
  rules: ["fast", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.8, say: (v) => `Damping is ${v.damping}, so the color overshoots and comes back. You can’t judge it while it’s moving.` },
    { rule: "fast", key: "stagger", ok: (v) => v.stagger <= 0.3, say: (v) => `${v.stagger} s between parts means ${(v.stagger * 4).toFixed(1)} s before you’ve got all five.` },
    { rule: "interrupt", key: "response", ok: (v) => v.response <= 0.8, say: (v) => `The picture takes ${v.response} s to change. Switching between references should feel like flicking through photos.` },
  ],
  tryIt: ["stagger", "damping"],
};

export const tighten: Spec = {
  id: "tighten",
  name: "Tighten",
  shelf: "Editor",
  tagline: "Take out the dead air, and keep the pause you meant",
  params: [
    response({ tuned: 0.4, villain: 1.1, note: "How quickly a gap closes. Slow enough to see where it was." }),
    damping({ tuned: 1, villain: 0.4, note: "No bounce. Every clip has an exact place to be, and it should go there." }),
    num("stagger", "One after another", [0, 0.3, 0.01], { tuned: 0.03, villain: 0.22, unit: "s", role: "stagger", note: "The gaps close from the left, so you can follow it along." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Closing up" },
  line: springLines("react"),
  code: {
    react: (c) => dedent(`
      import { useState } from "react";
      import { motion, useReducedMotion } from "motion/react";

      interface Pause { from: number; to: number }
      const PX_PER_SEC = 27;

      /** A ratio, so each step along the slider sounds like the same step. */
      const longest = (tight: number) => 1.6 * (0.12 / 1.6) ** tight;

      export function Tighten({ pauses, secs }: { pauses: Pause[]; secs: number }) {
        const [tight, setTight] = useState(0.55);
        const [isShown, setShown] = useState(false);
        const [kept, setKept] = useState<number[]>([]);
        const isStill = useReducedMotion();

        // It comes out of the middle, so there’s still some quiet on both sides.
        const cuts = pauses.map((p, i) => {
          const middle = (p.from + p.to) / 2;
          const half = kept.includes(i) ? 0 : Math.max(0, p.to - p.from - longest(tight)) / 2;
          return { from: middle - half, to: middle + half };
        });
        const saved = cuts.reduce((n, cut) => n + cut.to - cut.from, 0);

        const keep = (i: number) =>
          setKept((all) => (all.includes(i) ? all.filter((k) => k !== i) : [...all, i]));

        return (
          <>
            <div style={{ display: "flex", height: 56 }}>
              {cuts.map((cut, i) => (
                <div key={i} style={{ display: "flex" }}>
                  <Voice from={cuts[i - 1]?.to ?? 0} to={cut.from} />
                  <button className="pin" aria-label="Keep this pause" aria-pressed={kept.includes(i)} onClick={() => keep(i)} />
                  {/* What’s going. It’s only as wide as you need to see it. */}
                  <motion.div
                    style={{ overflow: "hidden" }}
                    initial={false}
                    animate={{ width: isShown ? (cut.to - cut.from) * PX_PER_SEC : 0 }}
                    transition={
                      isShown || isStill
                        ? { duration: 0 }
                        : { type: "spring", stiffness: ${c.k()}, damping: ${c.c()}, delay: i * ${c.n("stagger")} }
                    }
                  >
                    <Voice from={cut.from} to={cut.to} isCut />
                  </motion.div>
                </div>
              ))}
              <Voice from={cuts.at(-1)?.to ?? 0} to={secs} />
            </div>

            <label>
              Pauses
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={tight}
                aria-valuetext={\`No pause longer than \${longest(tight).toFixed(1)} seconds\`}
                onChange={(e) => setTight(e.target.valueAsNumber)}
                onPointerEnter={() => setShown(true)}
                onPointerLeave={() => setShown(false)}
                onFocus={() => setShown(true)}
                onBlur={() => setShown(false)}
              />
            </label>
            <output>{saved.toFixed(1)} s shorter</output>
          </>
        );
      }

      /** One waveform, painted behind all of them. Each shows the part it’s about. */
      const Voice = ({ from, to, isCut = false }: Pause & { isCut?: boolean }) => (
        <div
          className={isCut ? "voice cut" : "voice"}
          style={{ width: (to - from) * PX_PER_SEC, height: 56, backgroundPositionX: -from * PX_PER_SEC }}
        />
      );
    `),
  },
  explainer: {
    what: "Somebody talked for nineteen seconds, and seven of those are silence. Drag the slider, and each pause shows you what it’s about to lose. Let go, and they all close up. If one of them was there on purpose, click the dot over it, and it comes back.",
    villain: "Badly tuned, it shuts the gaps a fifth of a second apart, and every clip bounces when it lands. It takes three seconds to stop moving, and until it does you can’t tell what’s been cut.",
    why: [
      { title: "See it before it goes", body: "Drag, and what’s going turns red, at its real size. Let go, and it’s gone. There’s no box asking if you’re sure, because nothing’s lost: drag it back, and so is the silence." },
      { title: "It’s taken from the middle", body: "A pause gets shorter. It never gets removed. Both ends keep some quiet, so nobody sounds like they’ve been cut off." },
      { title: "What you saved, to scale", body: "The end of the timeline keeps an empty space, as wide as what you took out. “6.5 seconds” is a number. A third of the timeline is a reason to do it." },
      { title: "One of them was meant", body: "Software can hear that nobody’s talking. It can’t hear that it’s a good pause. So you can keep any one of them, and the slider leaves it alone." },
    ],
    beats: [
      { at: "It’s been cut", what: "What’s going turns red and grows out of the middle of each pause.", how: "spring 0.4, 1 · shown for 1.3 s" },
      { at: "Closing up", what: "The gaps shut from the left, and everything slides along.", how: "0.03 s apart · spring 0.4, 1" },
      { at: "Point at a row", what: "The cuts it made open again, and nobody else’s do.", how: "after 0.12 s · spring 0.26, 1" },
      { at: "Drag it", what: "The red grows and shrinks with the pointer.", how: "no delay · 1.6 s to 0.12 s" },
      { at: "Keep a pause", what: "That one opens up, and the dot over it turns into a ring.", how: "spring 0.4, 1" },
      { at: "Hold Before", what: "Everything opens, and the playhead stops skipping.", how: "spring 0.26, 1" },
    ],
    how: "Each cut is where it starts, where it ends, and a spring for how far it’s open. Where anything goes on the timeline is when it was said, less whatever’s shut before it. The picture, the waveform and the playhead all do the same sum, so they can’t come apart. The slider is a ratio and not a number of seconds, because going from one second to a half sounds like the same step as a half to a quarter.",
    behind: "Cardboard’s cleanup already comes in Light, Balanced and Tight, and those are the right three, so they’re here. What I wanted was to see where each of them cuts, and to argue with one cut without giving up the rest.",
  },
  rules: ["fast", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "stagger", ok: (v) => v.stagger <= 0.08, say: (v) => `${v.stagger} s between gaps means ${(v.stagger * 10).toFixed(1)} s before the last one starts to close.` },
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.85, say: (v) => `Damping is ${v.damping}, so clips overlap and pull apart before they settle.` },
    { rule: "interrupt", key: "response", ok: (v) => v.response <= 0.7, say: (v) => `A gap takes ${v.response} s to close. You’ll want to drag again before that.` },
  ],
  tryIt: ["stagger", "damping"],
};
