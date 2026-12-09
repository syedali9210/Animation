import type { CodeCtx, Framework, NumberParam, Values } from "./types";

type NumOpts = Partial<NumberParam> & { tuned: number; villain: number };

export const response = (o: NumOpts): NumberParam => ({
  key: "response", label: "Response", type: "number", role: "response",
  min: 0.1, max: 1.2, step: 0.01, unit: "s", ...o,
});
export const damping = (o: NumOpts): NumberParam => ({
  key: "damping", label: "Damping", type: "number", role: "damping",
  min: 0.2, max: 1.2, step: 0.01, ...o,
});
export const num = (
  key: string, label: string, [min, max, step]: [number, number, number], o: NumOpts,
): NumberParam => ({ key, label, type: "number", min, max, step, ...o });

/** The spring, as each framework would write it. */
export const springLine: Record<Framework, (c: CodeCtx) => string> = {
  react: (c) => `{ type: "spring", stiffness: ${c.k()}, damping: ${c.c()} }`,
  "react-native": (c) => `withSpring(to, { stiffness: ${c.k()}, damping: ${c.c()} })`,
  swiftui: (c) => `.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})`,
};
export const springLines = (...f: Framework[]) =>
  Object.fromEntries(f.map((x) => [x, springLine[x]])) as Partial<typeof springLine>;

export const noBounce = (what: string) => ({
  rule: "no-bounce" as const, key: "damping",
  ok: (v: Values) => v.damping >= 0.7,
  say: (v: Values) => `Damping is ${v.damping}, so ${what}. State should settle: try 0.8.`,
});
export const springy = (limit = 0.6) => ({
  rule: "spring" as const, key: "response",
  ok: (v: Values) => v.response <= limit,
  say: (v: Values) => `Response is ${v.response}s. Anything a finger drives feels detached past ${limit}s.`,
});
