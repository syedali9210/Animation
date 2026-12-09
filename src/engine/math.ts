export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const norm = (x: number, a: number, b: number) => clamp((x - a) / (b - a), 0, 1);

export type Bezier = [number, number, number, number];

/** CSS-compatible cubic-bezier, solved with Newton then bisection. */
export function bezier([x1, y1, x2, y2]: Bezier) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  const dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = X(t) - x, d = dX(t);
      if (Math.abs(e) < 1e-5) return Y(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = x;
    while (hi - lo > 1e-5) {
      if (X(t) < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return Y(t);
  };
}

/* Arriving eases out, leaving eases in, and one thing turning into another eases both ways. */
export const EASE_OUT: Bezier = [0.23, 1, 0.32, 1];
export const EASE_IN: Bezier = [0.55, 0, 1, 0.45];
export const EASE_IN_OUT: Bezier = [0.77, 0, 0.175, 1];
export const easeOut = bezier(EASE_OUT);
export const easeInOut = bezier(EASE_IN_OUT);
export const linear = (x: number) => clamp(x, 0, 1);

/** Deterministic pseudo-random, so a scrubbed frame always looks the same. */
export function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function mixHex(a: string, b: string, t: number) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return "#" + A.map((v, i) => Math.round(lerp(v, B[i], t) * 255).toString(16).padStart(2, "0")).join("");
}
