import { match, review, tighten } from "./cardboard";
import { gift, mood, piggy, sprout, toaster } from "./clay";
import { cashback, clink, declined, split } from "./clink";
import { beam, gooey, island, tabs, toast } from "./components";
import { command, drop } from "./desktop";
import { orb, thinking, timeline } from "./editor";
import { rubber, swipe } from "./gestures";
import { carnival, gold, location, placed, rail, rides, shop } from "./iphone";
import { merge, nextcut } from "./cuts";
import { mercury, payment } from "./metal";
import { voiceNote } from "./mobile";
import { copy, digits, hold, press, toggle } from "./micro";
import { pixels, ring, waves } from "./shaders";
import { STORIES } from "./stories";
import type { Framework, Spec, Values } from "./types";
import { waveform } from "./waveform";

/** In order, kind by kind. The menu counts along this and the home screen is laid out from it. */
export const SPECS: Spec[] = [
  waveform, review, match, tighten,
  gold,
  carnival,
  shop,
  placed,
  location,
  rail,
  rides,
  voiceNote,
  drop, command,
  clink, cashback, declined, split, payment,
  mercury,
  gift, piggy, toaster, sprout, mood,
  press, toggle, copy, hold, digits,
  toast, tabs, island, gooey, beam,
  swipe, rubber,
  nextcut, merge, timeline, thinking, orb,
  waves, ring, pixels,
];

// The stories are written together, in one voice, and each piece picks up its own here.
for (const spec of SPECS) Object.assign(spec.explainer, STORIES[spec.id]);

/** What people call each piece when they say it out loud. */
export const ALIASES: Record<string, string[]> = {
  waveform: ["motion waveform", "waveform", "wave form", "beat", "on the beat", "the beat", "beat sync", "moves", "motion graphic", "motion graphics"],
  tighten: ["tighten", "pauses", "silence", "dead air", "cleanup", "clean up", "ums", "jump cut", "jump cuts"],
  match: ["match", "match a look", "look", "color grade", "grade", "reference", "style", "filter"],
  review: ["review", "review an edit", "review changes", "diff", "timeline diff", "keep or undo", "check the edit", "changes"],
  gold: ["save in gold", "gold", "digital gold", "gold bar", "buy gold", "mould", "hallmark", "molten"],
  carnival: ["christmas carnival", "carnival", "christmas", "spin the wheel", "wheel", "slot machine", "jackpot", "advent calendar", "snowball", "rewards", "games"],
  shop: ["quick commerce", "food app", "grocery app", "delivery app", "shop", "food"],
  location: ["getting home safe", "share my location", "live location", "safety", "trip sharing"],
  rail: ["find your coach", "train", "railway", "coach position", "platform", "station"],
  rides: ["pickup time", "pick up time", "book a cab", "book a ride", "cab", "taxi", "ride", "airport cab"],
  placed: ["order placed", "order success", "order tracking", "delivery map", "checkout"],
  voice: ["voice message", "voice note", "voice", "record", "recording", "microphone", "mic", "chat", "hold to talk"],
  clink: ["scan and pay", "scan to pay", "scan", "clink", "bottle cap", "cap", "upi", "slide to pay", "swipe to pay", "send money"],
  cashback: ["cashback", "cash back", "reward", "prize", "win"],
  declined: ["payment failed", "failed", "declined", "not paid", "unsuccessful", "failure"],
  split: ["split", "split the bill", "split bill", "glasses", "share"],
  mercury: ["liquid metal", "mercury", "metal", "chrome"],
  nextcut: ["next edit", "autocomplete", "tab to edit", "tab", "cut the pause"],
  merge: ["merge", "merge edits", "versions", "version control", "two cuts", "final v2"],
  payment: ["pay", "paywall", "pay wall", "payment wall", "payments wall", "checkout", "transaction", "success", "subscription"],
  gift: ["gift", "present", "box", "unboxing"],
  piggy: ["pig", "piggy", "piggy bank", "savings"],
  toaster: ["toast maker", "bread", "toaster"],
  sprout: ["plant", "flower", "pot", "sprout"],
  mood: ["face", "mood", "feedback", "rating", "rive"],
  command: ["command menu", "command palette", "command k", "cmd k", "palette", "launcher", "spotlight", "menu"],
  drop: ["drop files", "drop zone", "upload", "uploader", "file upload", "tank"],
  press: ["press button", "pressed button", "button", "button press"],
  toggle: ["toggle switch", "switch"],
  copy: ["copy button", "copy", "check mark"],
  hold: ["hold button", "delete button", "hold", "delete"],
  digits: ["digits", "numbers", "counter", "number roll"],
  toast: ["toast", "toasts", "notification", "notifications"],
  tabs: ["tabs", "tab bar", "tab"],
  island: ["island", "dynamic island"],
  gooey: ["gooey", "liquid menu", "menu", "goo"],
  beam: ["beam", "border", "glowing border"],
  swipe: ["swipe", "swipe card", "swipe cards", "card", "cards"],
  rubber: ["rubber band", "rubber", "slider", "elastic slider"],
  timeline: ["scrubber", "playhead", "timeline piece", "scrub"],
  thinking: ["thinking agent", "agent", "thinking steps"],
  orb: ["orb", "ai orb", "voice orb"],
  waves: ["waves", "wave", "wave shader"],
  ring: ["ring", "glow ring"],
  pixels: ["pixels", "pixel loader", "pixel"],
};

const said = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** The piece someone named, if what they said is mostly its name. */
export function namedPiece(text: string): Spec | undefined {
  const t = said(text);
  const names = SPECS.flatMap((s) => [s.name, s.id, ...ALIASES[s.id]].map((n) => [said(n), s] as const));
  const exact = names.find(([n]) => n === t || n === t.replace(/s$/, ""));
  if (exact) return exact[1];
  return names.filter(([n]) => n.length > 3 && t.startsWith(n + " ")).sort((a, b) => b[0].length - a[0].length)[0]?.[1];
}

/** A piece mentioned in passing: "make the toast bouncier". */
export function mentionedPiece(text: string): Spec | undefined {
  const t = ` ${said(text)} `;
  return SPECS.flatMap((s) => [
    ...(t.includes(` ${said(s.name)} `) ? [[s.name.length + 10, s] as const] : []),
    ...[s.id, ...ALIASES[s.id]].filter((n) => t.includes(` the ${said(n)} `)).map((n) => [n.length, s] as const),
  ]).sort((a, b) => b[0] - a[0])[0]?.[1];
}

export const specById = (id: string) => SPECS.find((s) => s.id === id);
export const frameworksOf = (s: Spec) => Object.keys(s.code) as Framework[];
export const preset = (s: Spec, which: "tuned" | "villain"): Values =>
  Object.fromEntries(s.params.map((p) => [p.key, p[which]]));

/** The same, but it leaves you in whichever edge case you were looking at. */
export function tuning(s: Spec, which: "tuned" | "villain"): Values {
  const { case: _, ...rest } = preset(s, which);
  return rest;
}

/** Clamp and step a proposed value, or reject it. Nothing reaches a piece without passing here. */
export function sanitize(s: Spec, key: string, value: unknown) {
  const p = s.params.find((x) => x.key === key);
  if (!p) return undefined;
  switch (p.type) {
    case "number": {
      const n = Number(value);
      if (!Number.isFinite(n)) return undefined;
      const stepped = Math.round(Math.min(p.max, Math.max(p.min, n)) / p.step) * p.step;
      return +stepped.toFixed(4);
    }
    case "color":
      return /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value).toLowerCase() : undefined;
    case "toggle":
      return typeof value === "boolean" ? value : value === "true" ? true : value === "false" ? false : undefined;
    case "select":
      return p.options.some((o) => o.value === value) ? value : undefined;
  }
}
