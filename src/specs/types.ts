export type Framework = "react" | "react-native" | "swiftui";
export const FRAMEWORKS: { id: Framework; label: string }[] = [
  { id: "react", label: "React" },
  { id: "react-native", label: "React Native" },
  { id: "swiftui", label: "SwiftUI" },
];
export const frameworkLabel = (f: Framework) => FRAMEWORKS.find((x) => x.id === f)!.label;

export type Shelf = "Mobile" | "Desktop" | "Payments" | "SwiftUI" | "Micro" | "Components" | "Editor" | "Shaders";
export const SHELVES: Shelf[] = ["Mobile", "Desktop", "Payments", "SwiftUI", "Micro", "Components", "Editor", "Shaders"];

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export type Values = Record<string, any>;

/** What a parameter means, so the offline agent knows which way "calmer" points. */
export type Role =
  | "response" | "damping" | "duration" | "scale" | "distance"
  | "blur" | "speed" | "amount" | "stagger";

interface Base {
  key: string;
  label: string;
  /** Why the tuned value is what it is. Shown under the control and given to the agent. */
  note?: string;
  /** Edited in the curve editor rather than as a slider. */
  inCurve?: boolean;
}
export interface NumberParam extends Base {
  type: "number";
  min: number; max: number; step: number;
  unit?: string;
  role?: Role;
  tuned: number; villain: number;
}
export interface ColorParam extends Base { type: "color"; tuned: string; villain: string }
export interface ToggleParam extends Base { type: "toggle"; tuned: boolean; villain: boolean }
export interface SelectParam extends Base {
  type: "select";
  options: { value: string; label: string }[];
  tuned: string; villain: string;
}
export type Param = NumberParam | ColorParam | ToggleParam | SelectParam;

export type Curve =
  | { kind: "spring"; response: string; damping: string; title: string }
  | { kind: "bezier"; keys: [string, string, string, string]; duration: string; unit: "ms" | "s"; title: string };

export type RuleId = "fast" | "spring" | "ease" | "no-bounce" | "interrupt" | "reduced";

export interface Check {
  rule: RuleId;
  ok: (v: Values) => boolean;
  say: (v: Values) => string;
  /** The parameter to look at first. */
  key: string;
}

/**
 * Which curve, by the chart. Does it need to move at all? Does it have a start and a finish, or can a hand
 * catch it halfway? Does it stand for time? Is it arriving, leaving, or one state turning into another?
 */
export type CurveUse = "none" | "spring" | "linear" | "ease-in-out" | "ease-out" | "ease-in";

/**
 * The piece told like a short film: the problem first, then what answers it. Only what the work
 * shows. Where there's nothing to say yet, it's a question, never filler.
 */
export interface Story {
  /** Where it starts: one person in one moment, while the problem is still small. */
  moment: string;
  /** Who lives with it, and what they do instead today. */
  world: string;
  /** Why it gets worse, and what that costs. */
  grows: string;
  /** The obvious fix, and why it isn't enough. */
  turn: string;
  /** Where it sits in the way people already work, and what they don't have to change. */
  day: string;
  /** The goal it moves, and the number that would show it. Never a result nobody has measured. */
  win: { goal: string; measure: string };
  /** Handed back to whoever's listening. */
  ask: string;
}

export interface Explainer {
  what: string;
  /** The same piece with the wrong numbers, as it plays in the compare view. */
  villain: string;
  story?: Story;
  /** What moves, which curve the chart gives it, and why. */
  curves?: { what: string; curve: CurveUse; because: string }[];
  /** The reasons it works, one idea each. */
  why: { title: string; body: string }[];
  /** Everything that isn't the way it was drawn, and what it does about it. `id` is the one to play. */
  cases?: { id: string; title: string; body: string }[];
  /** The ones too small for a picture. */
  alsoCases?: string;
  /** What happens, in order, with the numbers. It's for whoever has to build it. */
  beats?: { at: string; what: string; how: string }[];
  how: string;
  behind: string;
}

export interface CodeCtx {
  v: Values;
  /** Marks text as a live value, so the Code tab can highlight it. */
  L: (x: string | number) => string;
  /** A numeric parameter, live. */
  n: (key: string, o?: { mul?: number; d?: number }) => string;
  s: (key: string) => string;
  k: (response?: string) => string;
  c: (response?: string, damping?: string) => string;
  rgb: (key: string) => string;
}

export interface Spec {
  id: string;
  name: string;
  shelf: Shelf;
  tagline: string;
  params: Param[];
  curve?: Curve;
  /** The one line of motion code worth printing on the card. */
  line: Partial<Record<Framework, (c: CodeCtx) => string>>;
  code: Partial<Record<Framework, (c: CodeCtx) => string>>;
  explainer: Explainer;
  rules: RuleId[];
  checks: Check[];
  /** Parameters offered in the explainer's mini playground. */
  tryIt: string[];
}
