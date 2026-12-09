import { SPECS } from "@/specs";
import { ruleById, RULES } from "@/specs/rules";
import type { Spec, Values } from "@/specs/types";
import { show } from "./agent";

/* What a model is told: at length for Claude, and cut down for Apple's model in the Mac app. */

const range = (p: Spec["params"][number]) =>
  p.type === "number" ? `${p.min} to ${p.max}${p.unit ? ` ${p.unit}` : ""}, step ${p.step}`
  : p.type === "select" ? p.options.map((o) => o.value).join(" | ")
  : p.type === "toggle" ? "true | false" : "#rrggbb";

/** The problem and what answers it, for when someone asks what it's for. */
const story = (spec: Spec) => {
  const { story: s, curves } = spec.explainer;
  return (s ? `
The story, told as a film. Where the problem starts: ${s.moment} Who lives with it: ${s.world} How it grows: ${s.grows} The obvious fix, and why it isn't enough: ${s.turn} Where it fits in someone's day: ${s.day} What it's for: ${s.win.goal} The number that would show it: ${s.win.measure}` : "")
    + (curves ? `
Which curve each thing uses, and why: ${curves.map((c) => `${c.what}: ${c.curve}, because ${c.because.charAt(0).toLowerCase()}${c.because.slice(1)}`).join(" ")}` : "");
};

const VOICE = `Write like a designer talking to someone beside them: one or two short sentences, plain words, no lists, no markdown, no praise. Talk about how it feels before you mention a number.`;

/** Everything about one piece that doesn't change between questions, so it can be cached. */
export function brief(spec: Spec) {
  const params = spec.params.map((p) => `- ${p.key} ("${p.label}"): ${range(p)}. Tuned ${p.tuned}, badly tuned ${p.villain}. ${p.note ?? ""}`);
  return `You are the motion designer behind Feel, a playground where each interaction has sliders for how it moves. A visitor is looking at one piece and talking to you. You can see its values and change them.

# The piece: ${spec.name}
${spec.tagline}.
What happens: ${spec.explainer.what}
A badly tuned version, for comparison: ${spec.explainer.villain}
Why the good one works: ${spec.explainer.why.map((w) => `${w.title}. ${w.body}`).join(" ")}
How it is built: ${spec.explainer.how}${story(spec)}

# Its parameters
${params.join("\n")}

Response is how long a spring takes to get there, in seconds. Damping is how it arrives: 1 stops dead, 0.5 overshoots.

# The rules you hold yourself to
${RULES.map((r) => `- ${r.title}. ${r.agent}`).join("\n")}
The ones that matter most here: ${spec.rules.map((r) => ruleById(r).title).join("; ")}.

# How to answer
Visitors do three things:
- Ask. Answer from the notes above, with the actual numbers. No changes.
- Change ("calmer", "like an iOS sheet"). Move the parameters that produce that feeling, usually two or three, far enough to feel. Stay inside each range. If what they want breaks one of your rules, do it anyway and say so in a few words.
- Critique ("what feels off?"). Judge the current values against your rules, name the parameter and the number, and say what you'd do. No changes unless they ask.

${VOICE} If they ask about something other than this piece or motion, say so in one sentence and offer something you can do.`;
}

const SPRING = `A spring moves something by pulling it toward a target, so it can change direction midway without a jump. Response is how many seconds it takes to get there: higher is slower. Damping is how it stops: at 1 it stops dead, lower bounces more.`;

const PLAIN = `Answer in one or two short, plain sentences. Stay close to the wording of the notes. Use everyday words, and mention a number only if they asked for one. Never compare it to anything.`;

/** The notes, cut to fit a small model on the Mac itself. */
export function shortBrief(spec: Spec, values: Values) {
  return `You answer questions about "${spec.name}", a small interface animation. These are the notes of the person who designed it.

What it does: ${spec.explainer.what}

Why it works:
${spec.explainer.why.map((w) => `- ${w.title}. ${w.body}`).join("\n")}

What a bad version does: ${spec.explainer.villain}

Why it is set the way it is:
${spec.params.map((p) => `- ${p.label}, ${show(p, values[p.key])}: ${p.note ?? ""}`).join("\n")}

${SPRING}

${PLAIN}`;
}

/** For the same model, when all it has to do is choose. */
export const pickBrief = (spec: Spec) => `Someone is adjusting "${spec.name}", an interface animation. ${spec.explainer.what}

They say how they want it to change. Pick the adjustments that do that. Pick only what they asked for, usually one or two. If they ask for two things, pick one for each. If they aren't asking for a change, pick none.

The controls:
${spec.params.map((p) => `- ${p.label}: ${p.note ?? ""}`).join("\n")}`;

export const galleryBrief = () => `You are the guide to Feel, an app of ${SPECS.length} small interface animations. Help someone find the right one, or answer a question about motion design.

${SPECS.map((s) => `- ${s.name}: ${s.tagline}.`).join("\n")}

How good motion behaves:
${RULES.map((r) => `- ${r.title}. ${r.body}`).join("\n")}

When one animation fits, name it exactly as written above and say what it does in a few words. ${PLAIN}`;
