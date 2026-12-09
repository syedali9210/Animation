import { hexToRgb } from "@/engine/math";
import { toDamping, toStiffness } from "@/engine/spring";
import type { CodeCtx, Values } from "./types";

export const OPEN = "\u0001";
export const CLOSE = "\u0002";
const fmt = (n: number, d = 2) => String(+n.toFixed(d));

export function codeCtx(v: Values): CodeCtx {
  const L = (x: string | number) => `${OPEN}${x}${CLOSE}`;
  return {
    v,
    L,
    n: (key, o = {}) => L(fmt(v[key] * (o.mul ?? 1), o.d ?? 3)),
    s: (key) => L(v[key]),
    k: (r = "response") => L(fmt(toStiffness(v[r]), 0)),
    c: (r = "response", z = "damping") => L(fmt(toDamping(v[r], v[z]), 1)),
    rgb: (key) => L(hexToRgb(v[key]).map((x) => x.toFixed(3)).join(", ")),
  };
}

export const plain = (code: string) => code.replaceAll(OPEN, "").replaceAll(CLOSE, "");

/** Removes the shared indent so templates can sit neatly in the spec files. */
export function dedent(s: string) {
  const lines = s.replace(/^\n/, "").replace(/\s+$/, "").split("\n");
  const pad = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length));
  return lines.map((l) => l.slice(pad)).join("\n");
}
