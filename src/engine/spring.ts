import { bezier, clamp, type Bezier, EASE_OUT } from "./math";

/** The PRD's conversion: response and damping fraction to stiffness and damping, mass 1. */
export const toStiffness = (response: number) => (2 * Math.PI / response) ** 2;
export const toDamping = (response: number, fraction: number) => (4 * Math.PI * fraction) / response;

/**
 * Set by the stage when the visitor prefers reduced motion: springs and tweens land at once
 * and the stage fades instead.
 */
export const motion = { reduced: false, jumped: false };

/**
 * A spring solved in closed form, so any step size is exact and slow motion is still true physics.
 * Retargeting keeps position and velocity, which is all that "interruptible" means.
 */
export class Spring {
  target: number;
  v = 0;
  constructor(public x: number) {
    this.target = x;
  }

  jump(x: number) {
    this.x = this.target = x;
    this.v = 0;
  }

  get done() {
    return Math.abs(this.x - this.target) < 0.0005 && Math.abs(this.v) < 0.005;
  }

  step(dt: number, response: number, fraction: number) {
    if (motion.reduced) {
      if (Math.abs(this.x - this.target) > 0.001) motion.jumped = true;
      this.x = this.target;
      this.v = 0;
      return;
    }
    if (this.done) {
      this.x = this.target;
      this.v = 0;
      return;
    }
    const w = (2 * Math.PI) / Math.max(response, 0.01);
    const z = Math.max(fraction, 0);
    const d = this.x - this.target;
    if (z < 0.9999) {
      const wd = w * Math.sqrt(1 - z * z);
      const e = Math.exp(-z * w * dt);
      const B = (this.v + z * w * d) / wd;
      const c = Math.cos(wd * dt), s = Math.sin(wd * dt);
      this.x = this.target + e * (d * c + B * s);
      this.v = e * ((B * wd - z * w * d) * c - (d * wd + z * w * B) * s);
    } else if (z < 1.0001) {
      const e = Math.exp(-w * dt);
      const B = this.v + w * d;
      this.x = this.target + (d + B * dt) * e;
      this.v = (B - w * (d + B * dt)) * e;
    } else {
      const q = Math.sqrt(z * z - 1);
      const r1 = -w * (z - q), r2 = -w * (z + q);
      const c2 = (this.v - r1 * d) / (r2 - r1), c1 = d - c2;
      const e1 = c1 * Math.exp(r1 * dt), e2 = c2 * Math.exp(r2 * dt);
      this.x = this.target + e1 + e2;
      this.v = r1 * e1 + r2 * e2;
    }
  }
}

/** A timed curve that always starts from wherever the value is now. */
export class Tween {
  private from: number;
  private to: number;
  private elapsed = 0;
  private dur = 0;
  private ease = bezier(EASE_OUT);
  v = 0;
  constructor(public x: number) {
    this.from = this.to = x;
  }

  go(to: number, seconds: number, curve: Bezier | ((t: number) => number) = EASE_OUT) {
    if (to === this.to && this.dur > 0) return;
    this.from = this.x;
    this.to = to;
    this.elapsed = 0;
    this.dur = Math.max(seconds, 0.001);
    this.ease = typeof curve === "function" ? curve : bezier(curve);
  }

  jump(x: number) {
    this.x = this.from = this.to = x;
    this.dur = 0;
    this.v = 0;
  }

  get target() {
    return this.to;
  }
  get done() {
    return this.dur === 0;
  }

  step(dt: number) {
    if (this.dur === 0) {
      this.v = 0;
      return;
    }
    if (motion.reduced) {
      if (Math.abs(this.x - this.to) > 0.001) motion.jumped = true;
      this.jump(this.to);
      return;
    }
    const before = this.x;
    this.elapsed += dt;
    const p = clamp(this.elapsed / this.dur, 0, 1);
    this.x = this.from + (this.to - this.from) * this.ease(p);
    this.v = dt > 0 ? (this.x - before) / dt : 0;
    if (p >= 1) {
      this.x = this.to;
      this.dur = 0;
    }
  }
}

/** Samples a 0 to 1 spring and finds when it stays within half a percent of the target. */
export function sampleSpring(response: number, fraction: number, seconds: number, n = 160) {
  const s = new Spring(0);
  s.target = 1;
  const pts: number[] = [];
  const wasReduced = motion.reduced;
  motion.reduced = false;
  for (let i = 0; i <= n; i++) {
    pts.push(s.x);
    s.step(seconds / n, response, fraction);
  }
  motion.reduced = wasReduced;
  return pts;
}

export function settleTime(response: number, fraction: number) {
  const pts = sampleSpring(response, fraction, 6, 1200);
  let last = 0;
  pts.forEach((p, i) => {
    if (Math.abs(p - 1) > 0.005) last = i;
  });
  return ((last + 1) / 1200) * 6;
}
