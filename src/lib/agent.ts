import { clamp, mixHex } from "@/engine/math";
import { preset, sanitize } from "@/specs";
import { critique, ruleById } from "@/specs/rules";
import type { NumberParam, Param, Role, Spec, Values } from "@/specs/types";

export interface Reply {
  reply: string;
  changes: { key: string; value: unknown; reason: string }[];
  /** Something to offer next. */
  next?: string[];
  /** A stock answer. Anything that can actually think should have a go first. */
  guess?: boolean;
}

const SPACED = new Set(["s", "ms", "px"]);
/** A value the way a person would write it. */
export function show(p: Param, v: unknown): string {
  if (p.type === "number") {
    if (p.unit === "₹") return `₹${Number(v).toLocaleString("en-IN")}`;
    const n = String(+Number(v).toFixed(3));
    return p.unit ? `${n}${SPACED.has(p.unit) ? " " : ""}${p.unit}` : n;
  }
  if (p.type === "toggle") return v ? "On" : "Off";
  if (p.type === "select") return p.options.find((o) => o.value === v)?.label ?? String(v);
  return String(v);
}

/* What each feeling does to each kind of parameter. `k` is how strongly it was asked for. */

export type Feeling = "snappier" | "calmer" | "bouncier" | "firmer" | "heavier" | "lighter" | "subtler" | "bolder";
type Move = (v: number, k: number, p: NumberParam) => number;

const by = (f: number): Move => (v, k) => v * (1 + (f - 1) * k);
const add = (d: number): Move => (v, k) => v + d * k;
/** Scales that mean "how small it gets" head for 1. Scales that mean "how much" just shrink. */
const toOne = (f: number): Move => (v, k, p) => (p.max > 0.5 ? v + (1 - v) * f * k : v * (1 - f * k));

const FEEL: Record<Feeling, { test: RegExp; lead: string; not: Feeling; moves: Partial<Record<Role, Move>> }> = {
  snappier: {
    test: /\b(snap\w*|fast\w*|quick\w*|crisp\w*|tight\w*|responsive|punch\w*|sharp\w*|speed (it )?up|instant\w*)\b/,
    lead: "Quicker to arrive, and no lingering.", not: "calmer",
    moves: { response: by(0.75), duration: by(0.75), stagger: by(0.7), damping: (v, k) => Math.max(v, Math.min(1, v + 0.04 * k)), speed: by(1.35) },
  },
  calmer: {
    test: /\b(calm\w*|slow\w*|relax\w*|gentl\w*|smooth\w*|soft\w*|sooth\w*|chill\w*|lazy|lazier|peaceful)\b/,
    lead: "Slower, and smoother at the end.", not: "snappier",
    moves: { response: by(1.3), duration: by(1.25), damping: (v, k) => (v < 1 ? v + (1 - v) * 0.4 * k : v), speed: by(0.65), amount: by(0.85) },
  },
  bouncier: {
    test: /\b(bounc\w*|springy|springier|play\w*|fun|funner|wobbl\w*|jell\w*|lively|livelier|elastic)\b/,
    lead: "Loosened it, so it overshoots and comes back.", not: "firmer",
    moves: { damping: (v, k) => Math.max(0.35, v - 0.18 * k) },
  },
  firmer: {
    test: /\b(firm\w*|stiff\w*|solid|settle[ds]?|steady|steadier|controlled)\b/,
    lead: "Took the wobble out.", not: "bouncier",
    moves: { damping: (v, k) => Math.max(v, Math.min(1, v + 0.15 * k)) },
  },
  heavier: {
    test: /\b(heav\w*|weight\w*|dense|denser|sluggish)\b/,
    lead: "Gave it some weight.", not: "lighter",
    moves: { response: by(1.35), damping: (v, k) => Math.max(v, Math.min(1, v + 0.06 * k)), duration: by(1.15), speed: by(0.8) },
  },
  lighter: {
    test: /\b(light|lighter|airy|airier|float\w*|nimble)\b/,
    lead: "Lighter on its feet.", not: "heavier",
    moves: { response: by(0.8), damping: (v, k) => Math.max(0.4, v - 0.06 * k), distance: by(0.9) },
  },
  subtler: {
    test: /\b(subtl\w*|quiet\w*|tone\w* down|turn\w* down|minimal|restrain\w*|small\w*|less|reduce)\b/,
    lead: "Turned it down. You should feel it more than see it.", not: "bolder",
    moves: { distance: by(0.6), amount: by(0.7), blur: by(0.7), scale: toOne(0.5) },
  },
  bolder: {
    test: /\b(bold\w*|big\w*|dramatic\w*|strong\w*|loud\w*|exaggerat\w*|turn\w* up|more)\b/,
    lead: "Turned it up.", not: "subtler",
    moves: { distance: by(1.35), amount: by(1.3), blur: by(1.3), scale: toOne(-0.6) },
  },
};

/** Why a number went down, or up. */
const REASON: Record<Role, readonly [down: string, up: string]> = {
  response: ["Gets there sooner.", "Takes longer to arrive."],
  damping: ["Lets it overshoot a little.", "Lands without a wobble."],
  duration: ["Spends less time on the way.", "Gives you time to follow it."],
  scale: ["A deeper change in size.", "Closer to full size."],
  distance: ["Travels less.", "Travels further."],
  blur: ["Sharper edges.", "Softer edges."],
  speed: ["Drifts more slowly.", "Moves along faster."],
  amount: ["Less of it.", "More of it."],
  stagger: ["Arrives closer together.", "Lets you see the order."],
};

const OPPOSITE = /\b(too|less|not|no|stop|without|remove|lose|isn'?t|don'?t)\s+(so |that |as |much |the |any |make it |being )*$/;

/** Words that only carry a feeling along. */
const FILLER = /\b(make|it|this|that|thing|a|an|the|bit|little|much|more|less|lot|feel|feels|look|way|and|but|too|is|are|be|should|even|slight\w*|touch|tad|really|very|far|super|so|please|not|no|stop|as|of|whole|just|still|again|than|now|enough|want|i|could|like|can|you|give|try|turn|down|up)\b/g;
/** Nothing was said besides one feeling, so there is nothing a model would understand better. */
function plainFeeling(spec: Spec, text: string) {
  let rest = text.replace(spec.name.toLowerCase(), "");
  let found = 0;
  for (const f of Object.values(FEEL)) {
    const bare = rest.replace(new RegExp(f.test, "g"), "");
    const m = rest.match(new RegExp(f.test, "g"))?.filter((w) => !/^(less|more|reduce)$/.test(w));
    if (m?.length) found++;
    rest = bare;
  }
  return found <= 1 && !/[a-z]{2,}/.test(rest.replace(FILLER, ""));
}

function feelingIn(text: string): Feeling | undefined {
  let best: { at: number; f: Feeling } | undefined;
  for (const f of Object.keys(FEEL) as Feeling[]) {
    const m = FEEL[f].test.exec(text);
    if (!m) continue;
    // "less" and "more" only count when nothing more specific was said.
    const generic = /^(less|more|reduce)$/.test(m[0]);
    const flip = OPPOSITE.test(text.slice(0, m.index)) && !/\benough\b/.test(text.slice(m.index));
    const hit = { at: generic ? 1e6 : m.index, f: flip ? FEEL[f].not : f };
    if (!best || hit.at < best.at) best = hit;
  }
  return best?.f;
}

const strength = (t: string) =>
  /\b(bit|little|slight\w*|touch|tad)\b/.test(t) ? 0.5 : /\b(much|way|lot|really|very|far|super|extremely)\b/.test(t) ? 1.6 : 1;

/** Which parameters a sentence is talking about. */
function mentioned(spec: Spec, text: string): Param[] {
  return spec.params.filter((p) => {
    if (p.inCurve) return false;
    const words = [p.label.toLowerCase(), p.key.toLowerCase()];
    const role = p.type === "number" ? p.role : undefined;
    if (role === "damping") words.push("bounce", "bounces", "bouncing", "overshoot", "overshoots", "overshooting", "wobble", "wobbling");
    if (role === "response") words.push("spring speed");
    if (p.type === "color") words.push("color", "colour");
    return words.some((w) => new RegExp(`\\b${w.replace(/[^a-z0-9 ]/g, ".")}\\b`).test(text));
  });
}

/** "Set response to 0.4", or "damping 70%". */
function explicit(spec: Spec, text: string): Reply["changes"] {
  return mentioned(spec, text).flatMap((p) => {
    if (p.type !== "number") return [];
    const at = text.search(new RegExp(`\\b(${p.label.toLowerCase()}|${p.key.toLowerCase()})\\b`));
    const m = at < 0 ? null : /(-?\d*\.?\d+)\s*(ms|s\b|px|%)?/.exec(text.slice(at));
    if (!m) return [];
    let n = +m[1];
    if (p.unit === "s" && m[2] === "ms") n /= 1000;
    if (p.unit === "ms" && m[2] === "s") n *= 1000;
    const value = sanitize(spec, p.key, n) as number;
    return [{ key: p.key, value, reason: value === n ? "You asked for it by name." : `It only goes ${n > p.max ? "up" : "down"} to ${show(p, value)}.` }];
  });
}

const real = (spec: Spec, v: Values, changes: Reply["changes"]) =>
  changes.filter((c) => {
    const s = sanitize(spec, c.key, c.value);
    return s !== undefined && s !== v[c.key];
  });

/** Say so when a request walks into a rule that was fine a moment ago. */
function caution(spec: Spec, before: Values, changes: Reply["changes"]) {
  const after = { ...before };
  changes.forEach((c) => (after[c.key] = sanitize(spec, c.key, c.value)));
  const old = new Set(critique(spec, before).map((c) => c.rule.id + c.key));
  const fresh = critique(spec, after).find((c) => !old.has(c.rule.id + c.key));
  return fresh ? ` I’d push back a little, though. ${fresh.say}` : "";
}

export function applyFeeling(spec: Spec, v: Values, f: Feeling, k: number): Reply {
  const { moves, lead } = FEEL[f];
  let touched = false;
  const changes = real(spec, v, spec.params.flatMap((p) => {
    const move = p.type === "number" && p.role ? moves[p.role] : undefined;
    if (!move || p.type !== "number") return [];
    touched = true;
    const value = sanitize(spec, p.key, clamp(move(v[p.key], k, p), p.min, p.max)) as number;
    return [{ key: p.key, value, reason: REASON[p.role!][value > v[p.key] ? 1 : 0] }];
  }));
  if (changes.length) return { reply: lead + caution(spec, v, changes), changes };
  if (touched) return { reply: "That’s already as far as it goes in that direction.", changes: [], next: ["Reset it"] };
  return { reply: `Nothing in ${spec.name} bends that way.`, changes: [], next: ["Make it calmer", "Make it bolder"] };
}

function review(spec: Spec, v: Values): Reply {
  const found = critique(spec, v);
  if (!found.length) {
    return {
      reply: `Nothing here breaks a rule. ${spec.rules.length} apply to ${spec.name}, and the one it leans on most is "${ruleById(spec.rules[0]).title.toLowerCase()}".`,
      changes: [], next: ["Why does it work?"],
    };
  }
  return { reply: found.map((f) => f.say).join(" "), changes: [], next: ["Fix it"] };
}

function fix(spec: Spec, v: Values): Reply {
  const changes = real(spec, v, critique(spec, v).flatMap(({ key, rule }) => {
    const group = spec.curve?.kind === "bezier" && (spec.curve.keys as string[]).includes(key) ? (spec.curve.keys as string[]) : [key];
    return group.map((k) => ({ key: k, value: spec.params.find((p) => p.key === k)!.tuned, reason: `${rule.title}.` }));
  }).filter((c, i, all) => all.findIndex((x) => x.key === c.key) === i));
  return changes.length
    ? { reply: "Put back only what was breaking a rule. The rest is still yours.", changes }
    : { reply: "There’s nothing to fix. Everything here is inside the rules.", changes: [] };
}

function answer(spec: Spec, v: Values, text: string): Reply {
  const say = (reply: string, next?: string[]): Reply => ({ reply, changes: [], next, guess: true });
  if (/\bresponse\b/.test(text) && /\bdamping\b/.test(text))
    return say("Response is how long the spring takes to get there. Damping is how it arrives: at 1 it stops dead, at 0.5 it sails past and comes back. Speed first, then manners.");
  const [p] = mentioned(spec, text);
  if (p) {
    const now = v[p.key] === p.tuned ? `${p.label} is ${show(p, v[p.key])}.` : `${p.label} is ${show(p, v[p.key])}; I’d tuned it to ${show(p, p.tuned)}.`;
    return { ...say(`${now} ${p.note ?? ""}`.trim()), guess: false };
  }
  const word = meaning(text);
  if (word) return { ...say(word), guess: false };
  const story = spec.explainer.story, curves = spec.explainer.curves;
  if (story && /\b(problem|story)\b/.test(text)) return say(`${story.moment} ${story.grows}`, ["What’s the obvious fix?"]);
  if (story && /\bobvious\b/.test(text)) return say(story.turn);
  if (/bad|worse|wrong way/.test(text)) return say(spec.explainer.villain);
  if (curves && /\b(curves?|eas(e|ing)|linear)\b/.test(text)) return say(curves.map((c) => `${c.what}: ${c.because}`).join(" "));
  if (/\brules?\b/.test(text)) return say(spec.rules.map((r) => `${ruleById(r).title}.`).join(" "));
  if (/\bspring\b/.test(text) && spec.curve?.kind === "spring")
    return say("Because you can interrupt it. A spring carries on from wherever it is and however fast it was going. A timed curve has to start over.");
  if (/\b(built|build|code|implement\w*|made|technical\w*)\b/.test(text)) return say(spec.explainer.how);
  if (/\b(behind|first version|struggle|decide[d]?|story|process)\b/.test(text)) return say(spec.explainer.behind);
  if (/^(what|describe)/.test(text)) return say(spec.explainer.what, ["Why does it work?"]);
  const w = spec.explainer.why;
  if (/\b(why|work\w*|good|reason)\b/.test(text)) return say(`${w[0].title}. ${w[0].body}`, ["What feels off?"]);
  return say("I don’t have an answer for that one offline. Ask about a control by name, or why it works.", ["Why does it work?"]);
}

const MEANING: [RegExp, string][] = [
  [/\bsprings?\b/, "A spring pulls something toward a target instead of following a timetable. Change the target midway and it carries on from wherever it is, with no jump."],
  [/\bresponse\b/, "Response is how long a spring takes to get there. Lower is quicker."],
  [/\bdamping\b/, "Damping is how a spring stops. At 1 it stops dead. Lower, and it goes past and comes back."],
  [/\bovershoot\w*\b/, "Overshoot is going past the target and coming back. It suits things you threw, and distracts everywhere else."],
  [/\bstagger\w*\b/, "Stagger is the gap between one thing starting and the next. A little shows the order. A lot makes you wait."],
  [/\b(easing|ease|bezier|curve)\b/, "An easing curve says how far along something is at each moment. It suits things nobody can interrupt."],
  [/\bbadly tuned\b/, "The badly tuned one is the same interaction with the numbers it usually ships with, so you can feel what the good one is doing."],
];
/** A word explained, when that is all that was asked. */
export function meaning(text: string): string | null {
  const t = text.toLowerCase();
  if (!/^(what('?s| is| are| does)|define|explain)\b/.test(t) || t.split(" ").length > 6) return null;
  return MEANING.find(([word]) => word.test(t))?.[1] ?? null;
}

const WARM = "#ff9a5c", COOL = "#4f7dff";

/** The agent without a model: feelings, questions and the rules, by keyword. */
export function offlineAgent(spec: Spec, v: Values, message: string): Reply {
  const t = message.toLowerCase().replace(/[’]/g, "'").trim();

  if (/^(thanks|thank you|ta|nice|great|perfect|cool|awesome|love it|lovely|good)\b/.test(t) && t.split(" ").length < 6) return { reply: "Any time.", changes: [] };
  if (/\bfix (it|this|that|them)\b/.test(t)) return fix(spec, v);
  if (/^(explain|describe) (it|this)( simply| to me| in simple terms)?$/.test(t)) return { reply: spec.explainer.what, changes: [], next: ["Why does it work?"] };
  if (/\b(what (would|should) (you|i) (change|fix|improve)|how (would|could) you improve|feels? (off|wrong)|what'?s (off|wrong)|critique|review|judge|roast|feedback|anything (off|wrong))\b/.test(t)) return review(spec, v);

  const asks = /^(why|explain|what is|what's|what does|what happens|how does|how is|how do|which|when)\b/.test(t);
  const wants = /\b(make|set|try|give|turn|change|should be|could|can (it|you)|what if|how about|want)\b/.test(t);
  const feeling = feelingIn(t);
  if (asks && !/^(what if|how about)/.test(t)) return answer(spec, v, t);

  const direct = explicit(spec, t);
  if (direct.length) {
    const changes = real(spec, v, direct);
    return changes.length ? { reply: `Done.${caution(spec, v, changes)}`, changes } : { reply: "It’s already there.", changes: [] };
  }

  if (/\b(ios|iphone|apple)\b/.test(t)) {
    const role = (r: Role) => spec.params.find((p) => p.type === "number" && p.role === r);
    const r = role("response"), d = role("damping");
    if (!r || !d) return { reply: `${spec.name} has no spring in it, so there’s no iOS curve to borrow.`, changes: [], next: ["Make it calmer"] };
    const changes = real(spec, v, [
      { key: r.key, value: 0.5, reason: "The pace of a sheet sliding up." },
      { key: d.key, value: 0.86, reason: "Nearly no overshoot. Sheets don’t wobble." },
    ]);
    return changes.length ? { reply: `Close to the spring an iOS sheet uses.${caution(spec, v, changes)}`, changes } : { reply: "It’s already on that spring.", changes: [] };
  }
  if (/\b(reset|start over|original|defaults?|tuned)\b/.test(t)) {
    const changes = real(spec, v, Object.entries(preset(spec, "tuned")).map(([key, value]) => ({ key, value, reason: "Back to tuned." })));
    return { reply: changes.length ? "Back where I’d leave it." : "It’s already tuned.", changes };
  }
  if (/\b(worst|ruin|awful|terrible)\b/.test(t) && !t.endsWith("?")) {
    const changes = real(spec, v, Object.entries(preset(spec, "villain")).map(([key, value]) => ({ key, value, reason: "How it usually ships." })));
    return { reply: changes.length ? "There you go. Undo when you’ve had enough." : "It can’t get any worse.", changes, next: ["What feels off?"] };
  }
  if (/\b(warm|cool)\w*\b/.test(t) && spec.params.some((p) => p.type === "color")) {
    const warm = /\bwarm/.test(t);
    const changes = real(spec, v, spec.params.filter((p) => p.type === "color").map((p) => ({
      key: p.key, value: mixHex(v[p.key], warm ? WARM : COOL, 0.35 * strength(t)), reason: warm ? "Pulled toward orange." : "Pulled toward blue.",
    })));
    return { reply: warm ? "Warmer." : "Cooler.", changes };
  }

  if (feeling && (wants || !t.endsWith("?") || t.split(" ").length < 4)) {
    return { ...applyFeeling(spec, v, feeling, strength(t)), guess: !plainFeeling(spec, t) };
  }
  if (t.endsWith("?") || /^(is|are|does|do|should|tell me|describe)\b/.test(t)) return answer(spec, v, t);
  if (mentioned(spec, t).length) return answer(spec, v, t);
  return {
    reply: "I’m offline, so I only know a few words. Try snappier, calmer, bouncier, heavier or subtler, or ask about any control.",
    changes: [], next: ["Make it snappier", "What feels off?"], guess: true,
  };
}

/* A small model is bad at numbers and good at pointing, so it gets a list of adjustments in words and picks. */

const WAYS: Record<Role, [down: string, up: string]> = {
  response: ["faster", "slower"], duration: ["faster", "slower"], speed: ["slower", "faster"],
  damping: ["bouncier", "less bouncy"], distance: ["smaller", "bigger"], scale: ["smaller", "bigger"],
  blur: ["less", "more"], amount: ["less", "more"], stagger: ["closer together", "further apart"],
};

export interface Adjustment { say: string; key: string; reason: string; to: (v: Values, k: number) => unknown }

export function adjustments(spec: Spec): Adjustment[] {
  return spec.params.flatMap((p): Adjustment[] => {
    const one = (how: string, reason: string, to: Adjustment["to"]) => ({ say: `${p.label}: ${how}`, key: p.key, reason, to });
    if (p.type === "number") {
      const { role } = p;
      if (!role) return [];
      // A scale that rests at 1 gets smaller by sinking.
      const ways = role === "scale" && p.max > 0.5 ? ["sinks deeper", "sinks less"] : WAYS[role];
      const share = role === "damping" ? 0.22 : role === "scale" && p.max > 0.5 ? 0.06 : 0.4;
      // Timing has a sentence of its own. Anything else is clearest by name.
      const timing = role === "response" || role === "duration" || role === "damping" || role === "speed" || role === "stagger";
      return ways.map((how, i) => one(how, timing ? REASON[role][i] : role === "scale" && p.max > 0.5 ? `It ${how}.` : `${p.label} is ${how === "less" || how === "more" ? (i ? "up" : "down") : how}.`, (v, k) => {
        const size = Math.max(Math.abs(v[p.key]), (p.max - p.min) * 0.2) * share * k;
        return clamp(v[p.key] + (i ? size : -size), p.min, p.max);
      }));
    }
    if (p.type === "color") {
      const toward = { warmer: WARM, cooler: COOL, lighter: "#ffffff", darker: "#000000" };
      return Object.entries(toward).map(([how, hex]) => one(how, `${p.label} is ${how}.`, (v, k) => mixHex(v[p.key], hex, Math.min(0.8, 0.35 * k))));
    }
    if (p.type === "toggle") return [true, false].map((on) => one(on ? "on" : "off", `${p.label} is ${on ? "on" : "off"}.`, () => on));
    return p.options.map((o) => one(o.label, `${p.label} is ${o.label.toLowerCase()}.`, () => o.value));
  });
}

/** Turn what the model pointed at into changes, and say what they do. */
export function adjust(spec: Spec, v: Values, picks: string[], message: string): Reply | null {
  const k = strength(message.toLowerCase());
  const seen = new Set<string>();
  const chosen = adjustments(spec).filter((a) => picks.includes(a.say) && !seen.has(a.key) && seen.add(a.key));
  const changes = real(spec, v, chosen.map((a) => ({ key: a.key, value: sanitize(spec, a.key, a.to(v, k)), reason: a.reason })));
  if (!changes.length) return null;
  return { reply: [...new Set(changes.map((c) => c.reason))].join(" ") + caution(spec, v, changes), changes };
}

/** Whether a sentence wants something to be different, rather than explained. */
export const wantsChange = (text: string) => {
  const t = text.toLowerCase();
  return !!feelingIn(t) || /\b(make|set|give|turn|change|add|remove|want|should|need|less|more|too|increase|decrease|raise|lower|\w{3,}er)\b/.test(t);
};

/** The shape the model has to answer in. Values travel as strings so one schema fits every type. */
export const replySchema = (spec: Spec) => ({
  type: "object",
  additionalProperties: false,
  required: ["reply", "changes"],
  properties: {
    reply: { type: "string", description: "One or two short sentences to the visitor." },
    changes: {
      type: "array",
      description: "Empty unless the visitor asked for a change.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "value", "reason"],
        properties: {
          key: { type: "string", enum: spec.params.map((p) => p.key) },
          value: { type: "string", description: "The new value, written as text: 0.42, #ff8800, true, or a select option." },
          reason: { type: "string", description: "Why, in under ten words." },
        },
      },
    },
  },
});
