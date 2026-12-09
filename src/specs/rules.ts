import type { RuleId, Spec, Values } from "./types";

export interface Rule {
  id: RuleId;
  title: string;
  body: string;
  /** The same rule, as an instruction to a coding agent. */
  agent: string;
}

export const RULES: Rule[] = [
  { id: "fast", title: "Repeated actions answer in under 150 ms", body: "A press, a toggle, a tab. People do these hundreds of times a day, so any delay gets paid hundreds of times. Around 80 ms feels like touch. Past 150 it starts to feel like a request.", agent: "Feedback for actions people repeat all day (press, toggle, copy, tab) must begin immediately and finish within 150 ms. Respond to pointer-down, not click." },
  { id: "spring", title: "What a finger drives gets a spring", body: "A hand has speed, and a fixed duration throws that speed away. Springs take it as an input, so letting go feels like letting go.", agent: "Anything driven by a finger or pointer uses a spring that inherits release velocity. Never use a fixed duration for gesture-driven motion." },
  { id: "ease", title: "Arrive gently, leave quickly", body: "Entrances ease out: fast away from the start, soft at the end. Exits ease in and take less time, because nobody needs to watch something leave.", agent: "Enter with ease-out; exit with ease-in. Exits are shorter than entrances. Cancelling is faster than committing." },
  { id: "no-bounce", title: "No bounce on state, none on damage", body: "Bounce is a personality, and switches and delete buttons shouldn’t have one. A toggle that wobbles looks undecided. A delete that wobbles looks pleased.", agent: "Do not overshoot on state UI (toggles, tabs, numbers) or destructive actions. Keep the damping fraction at or above 0.7 there." },
  { id: "interrupt", title: "Everything can be grabbed mid-flight", body: "If it’s moving, you can stop it, turn it around or throw it again, and it carries on from the speed it had. Nothing queues and nothing locks.", agent: "Every animation must be interruptible and continue from its current position and velocity. Never queue animations or block input while one plays." },
  { id: "reduced", title: "Reduced motion swaps movement for fades", body: "Some people get sick from this stuff. They still deserve to know what changed, so movement becomes a short fade and shaders hold still.", agent: "Under prefers-reduced-motion, replace movement with opacity fades under 200 ms and freeze ambient or shader animation on a still frame." },
];

export const ruleById = (id: RuleId) => RULES.find((r) => r.id === id)!;

export const rulesMarkdown = () =>
  ["# Motion rules", "", ...RULES.map((r, i) => `${i + 1}. **${r.title}.** ${r.agent}`), ""].join("\n");

/** What the current values break, in the piece's own words. */
export const critique = (spec: Spec, v: Values) =>
  spec.checks.filter((c) => !c.ok(v)).map((c) => ({ rule: ruleById(c.rule), key: c.key, say: c.say(v) }));
