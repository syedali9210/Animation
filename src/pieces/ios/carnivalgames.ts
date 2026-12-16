import { clamp, hash } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import { mix, Scroll, smooth } from "./kit";

/*
 * What moves in the carnival, one machine at a time. These are the iPhone app’s own sums: each result is picked before
 * anything moves, and the motion is planned backwards from it.
 */

const TAU = Math.PI * 2;
/** The same number every time, for the same question. */
const some = (n: number, lo: number, hi: number) => lo + (hi - lo) * hash(n);

export interface Spot { x: number; y: number }

/* ------------------------------------------------------------------- pages */

/** A row of pages, or of cards. It goes with your finger, and stops on one. */
export class Snap extends Scroll {
  private at = new Spring(0);
  private far = 0;
  private from = 0;
  private quiet = 1;
  private since = 1;
  constructor(readonly each: number, readonly many: number, view: number) {
    super(each * (many - 1), view);
  }
  get page() {
    return clamp(Math.round(this.at.target / this.each), 0, this.many - 1);
  }
  go(page: number) {
    this.held = false;
    this.at.x = this.x;
    this.at.target = clamp(page, 0, this.many - 1) * this.each;
    this.since = 0;
  }
  override grab() {
    this.held = true;
    this.v = 0;
    this.far = this.x;
    this.from = this.page;
    this.at.v = 0;
  }
  override drag(by: number) {
    this.far += by;
    const end = this.each * (this.many - 1);
    // Past either end it only gives a third.
    this.x = this.far < 0 ? this.far / 3 : this.far > end ? end + (this.far - end) / 3 : this.far;
  }
  override drop(v: number) {
    if (!this.held) return;
    const gone = this.x / this.each - this.from;
    const way = Math.abs(v) > 320 ? Math.sign(v) : Math.abs(gone) > 0.42 ? Math.sign(gone) : 0;
    this.go(this.from + way);
    this.at.v = v;
  }
  override wheel(by: number) {
    const fresh = this.quiet > 0.14;
    this.quiet = 0;
    if (Math.abs(by) < 3 || (!fresh && this.since < 0.9)) return;
    if (this.since > 0.35) this.go(this.page + Math.sign(by));
  }
  override glide(to: number) {
    this.go(Math.round(to / this.each));
  }
  override jump(to: number) {
    this.x = to;
    this.at.jump(to);
  }
  override get moving() {
    return this.held || !this.at.done;
  }
  override step(dt: number) {
    this.quiet += dt;
    this.since += dt;
    if (this.held) return;
    this.at.step(dt, 0.46, 0.94);
    this.x = this.at.x;
  }
}

/* ------------------------------------------------------------------- wheel */

export const SLICES = 6, SEG = TAU / SLICES;

/** Leaves at the speed it was given and slows on one curve, which ends on the slice that was picked. */
export class Wheel {
  angle = 0;
  flap = 0;
  private flapping = 0;
  private plan: { t: number; wind: number; origin: number; from: number; to: number; secs: number; done: () => void } | null = null;
  private was = 0;
  private notch = 0;
  private touching = false;
  private finger: number | null = null;
  private trail: [number, number][] = [];
  private turn = 0;
  t = 0;
  ticked = false;
  get spinning() {
    return this.plan !== null;
  }
  get left() {
    return this.plan ? 1 - clamp((this.plan.t - this.plan.wind) / this.plan.secs, 0, 1) : 0;
  }
  /** With no `push` it winds back a little first, as if somebody pulled it. */
  spin(slice: number, push: number | null, secs: number, done: () => void) {
    const way = (push ?? 1) >= 0 ? 1 : -1, fast = clamp(Math.abs(push ?? 17), 10, 30);
    const from = this.angle - way * (push === null ? 0.16 : 0);
    // A little off the middle, or it looks placed.
    const want = -slice * SEG + some(++this.turn, -0.28, 0.28) * SEG;
    const k = (from + (way * fast * secs) / 3 - want) / TAU;
    const to = want + TAU * (way > 0 ? Math.ceil(k) : Math.floor(k));
    this.plan = { t: 0, wind: push === null ? 0.32 : 0, origin: this.angle, from, to, secs: (3 * Math.abs(to - from)) / fast, done };
  }
  grab(a: number) {
    if (this.plan) return;
    if (this.finger === null) this.trail = [];
    else {
      let d = a - this.finger;
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      this.angle += d;
    }
    this.finger = a;
    this.trail.push([this.t, this.angle]);
    this.trail = this.trail.filter(([t]) => this.t - t <= 0.1);
  }
  /** How fast it was going when the finger came off. */
  letGo() {
    const a = this.trail[0], b = this.trail.at(-1);
    this.finger = null;
    this.trail = [];
    return a && b && b[0] - a[0] > 0.01 && this.t - b[0] < 0.08 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  }
  step(dt: number) {
    this.t += dt;
    this.ticked = false;
    const { plan } = this;
    if (plan) {
      plan.t = motion.reduced ? 99 : plan.t + dt;
      if (motion.reduced) motion.jumped = true;
      if (plan.t < plan.wind) this.angle = mix(plan.origin, plan.from, smooth(plan.t / plan.wind));
      else {
        const v = Math.min((plan.t - plan.wind) / plan.secs, 1);
        this.angle = plan.from + (plan.to - plan.from) * (1 - (1 - v) ** 3);
        if (v >= 1) {
          this.plan = null;
          plan.done();
        }
      }
    }
    const way = this.angle >= this.was ? 1 : -1, x = this.angle + SEG / 2, off = x - SEG * Math.round(x / SEG), notch = Math.floor(x / SEG);
    const reach = 0.15, most = 0.62, touching = Math.abs(off) < reach && this.angle !== this.was;
    if (touching) {
      const bent = -way * most * ((way > 0 ? off + reach : reach - off) / (2 * reach));
      this.flap = way > 0 ? Math.min(this.flap, bent) : Math.max(this.flap, bent);
      this.flapping = 0;
    } else {
      if (notch !== this.notch && !this.touching) {
        this.flap = -way * most * 0.8;
        this.flapping = 0;
      }
      this.flapping += (-720 * this.flap - 15 * this.flapping) * dt;
      this.flap += this.flapping * dt;
    }
    this.ticked = (this.touching && !touching) || (notch !== this.notch && !touching);
    this.touching = touching;
    this.notch = notch;
    this.was = this.angle;
  }
}

/* ------------------------------------------------------------------- reels */

export const CHARMS = ["pizza", "burger", "coins", "sundae", "biryani", "donut"] as const;
export type Charm = (typeof CHARMS)[number];
/** What's printed round each one. A burger sits just above the coin on the last, for the near miss. */
export const STRIPS: Charm[][] = [
  ["pizza", "burger", "coins", "sundae", "biryani", "donut"],
  ["sundae", "coins", "donut", "burger", "pizza", "biryani"],
  ["biryani", "burger", "coins", "donut", "sundae", "pizza"],
];

const KICK = 0.13, UP = 0.3, BACK = 0.22, CATCH = 2.8, EASE = (BACK * Math.PI) / KICK;
const RW = TAU * 2.6, RZ = 0.42, RD = RW * Math.sqrt(1 - RZ * RZ);

/** Kicks back, spins up, holds its speed, slows onto what was picked, and rocks as the catch takes it. */
class Reel {
  t = 0;
  caught = false;
  private top: number;
  private cruise: number;
  constructor(readonly from: number, readonly to: number, readonly stop: number, readonly slow: number, readonly wait: number) {
    this.cruise = stop - KICK - UP - slow;
    this.top = (to - from - (EASE * UP) / 2 - (CATCH * slow) / 2) / (UP / 2 + this.cruise + slow / 2);
  }
  at(u: number): [p: number, v: number] {
    const { from, to, top, cruise, slow, stop } = this;
    if (u <= 0) return [from, 0];
    if (u < KICK) return [from - BACK * Math.sin((Math.PI * u) / KICK), -EASE * Math.cos((Math.PI * u) / KICK)];
    let w = u - KICK;
    if (w < UP) return [from + EASE * w + ((top - EASE) * w * w) / (2 * UP), EASE + ((top - EASE) * w) / UP];
    const on = from + ((EASE + top) / 2) * UP;
    w -= UP;
    if (w < cruise) return [on + top * w, top];
    w -= cruise;
    if (w < slow) return [on + top * cruise + top * w - ((top - CATCH) * w * w) / (2 * slow), top - ((top - CATCH) * w) / slow];
    const x = u - stop, e = Math.exp(-RZ * RW * x);
    return [to + (CATCH / RD) * e * Math.sin(RD * x), CATCH * e * (Math.cos(RD * x) - ((RZ * RW) / RD) * Math.sin(RD * x))];
  }
}

const LW = TAU * 1.5, LZ = 0.38, LD = LW * Math.sqrt(1 - LZ * LZ);

export class Slots {
  at = [4, 3, 4];
  speed = [0, 0, 0];
  lever = 0;
  held: number | null = null;
  shake = 0;
  private reels: (Reel | null)[] = [null, null, null];
  private swing: { t: number; from: number; fire: (() => void) | null; fired: boolean } | null = null;
  private knocked = 9;
  private knock = 0;
  private slot = [4, 3, 4];
  private caught: (i: number) => void = () => {};
  ticked = false;
  hit = false;
  get spinning() {
    return this.reels.some((r) => r);
  }
  /** The first two match, so the last one takes its time: `hold` more seconds of it. */
  spin(charms: Charm[], hold: number, caught: (i: number) => void) {
    this.caught = caught;
    const near = charms[0] === charms[1];
    for (const i of [0, 1, 2]) {
      const n = 6, last = near && i === 2;
      const stop = [1.15, 1.6, 2.05][i] + (last ? hold : 0), slow = last ? Math.min(1.7, 0.55 + hold * 0.92) : 0.55;
      const travel = 17 * (UP / 2 + (stop - KICK - UP - slow) + slow / 2) + (EASE * UP) / 2 + (CATCH * slow) / 2;
      const rest = (((1 - STRIPS[i].indexOf(charms[i])) % n) + n) % n, from = this.at[i];
      this.reels[i] = new Reel(from, rest + n * Math.round((from + travel - rest) / n), stop, slow, 0.06 * i);
    }
  }
  /** You can catch it on its way back up. */
  hold(angle: number) {
    if (this.swing?.fire && !this.swing.fired) return;
    this.swing = null;
    this.held = angle;
  }
  /** With `fire` it goes on down to the bottom and starts the reels. Without, it springs back. */
  pull(fire: (() => void) | null) {
    this.swing = { t: 0, from: this.lever, fire, fired: false };
    this.held = null;
  }
  private thump(much: number) {
    this.knocked = 0;
    this.knock = much;
    this.hit = true;
  }
  step(dt: number) {
    this.ticked = this.hit = false;
    this.reels.forEach((r, i) => {
      if (!r) return void (this.speed[i] = 0);
      r.t = motion.reduced ? 99 : r.t + dt;
      if (motion.reduced) motion.jumped = true;
      const u = r.t - r.wait;
      [this.at[i], this.speed[i]] = r.at(Math.min(u, r.stop + 0.6));
      const slot = Math.floor(this.at[i] + 0.5);
      if (slot !== this.slot[i]) {
        this.slot[i] = slot;
        if (Math.abs(this.speed[i]) < 9 && u < r.stop) this.ticked = true;
      }
      if (u >= r.stop + 0.6) {
        this.at[i] = r.to;
        this.speed[i] = 0;
        this.reels[i] = null;
      }
      if (u >= r.stop && !r.caught) {
        r.caught = true;
        this.thump(0.45);
        this.caught(i);
      }
    });
    const s = this.swing;
    if (s) {
      s.t += dt;
      const down = s.fire ? (0.2 * (Math.PI - s.from)) / Math.PI : 0;
      if (s.fire && s.t < down) this.lever = s.from + (Math.PI - s.from) * (s.t / down) ** 2;
      else {
        if (s.fire && !s.fired) {
          s.fired = true;
          this.thump(1);
          s.fire();
        }
        const x = s.t - down - (s.fire ? 0.07 : 0);
        if (x < 0) this.lever = Math.PI;
        else if (x > 1.6 || motion.reduced) {
          this.lever = 0;
          this.swing = null;
        } else this.lever = (s.fire ? Math.PI : s.from) * Math.exp(-LZ * LW * x) * (Math.cos(LD * x) + ((LZ * LW) / LD) * Math.sin(LD * x));
      }
    } else if (this.held !== null) this.lever = this.held;
    this.knocked += dt;
    this.shake = this.knocked < 0.8 && !motion.reduced ? this.knock * 2.4 * Math.exp(-9 * this.knocked) * Math.cos(TAU * 6 * this.knocked) : 0;
  }
}

/* ------------------------------------------------------------------ bauble */

/** The tree, measured from the gap between its lights. */
export const TREE = { gap: 50, w: 350, h: 425, mid: 175, star: 19, hang: 55, peg: 101, row: 46, box: 370.6, rows: 6, ball: 10, light: 5 };
export const light = (row: number, i: number): Spot => ({ x: TREE.mid + (i - row / 2) * TREE.gap, y: TREE.peg + row * TREE.row });
export const boxAt = (b: number): Spot => ({ x: TREE.mid + (b - 3) * TREE.gap, y: TREE.box + 27 });
const index = (row: number, i: number) => (row * (row + 1)) / 2 + i;

interface Hop { at: number; from: Spot; vx: number; vy: number; secs: number; peg: number | null }

/** Goes left or right at each light so it ends up where it was told to, and every hop's a real arc. */
export class Bauble {
  p: Spot = { x: TREE.mid, y: TREE.hang };
  squash = 0;
  spin = 0;
  hanging = true;
  t = 0;
  hits = new Map<number, number>();
  private hops: Hop[] = [];
  private next = 0;
  private g = 2100;
  private floor: { t: number; p: Spot } | null = null;
  private touched = -9;
  private turn = 0;
  bumped = false;
  landed = false;
  get falling() {
    return this.hops.length > 0;
  }
  private swing(): Spot {
    const a = motion.reduced ? 0 : 0.16 * Math.sin(this.t * 2.1) + 0.05 * Math.sin(this.t * 3.7), long = TREE.hang - TREE.star - 9;
    return { x: TREE.mid + long * Math.sin(a), y: TREE.star + 9 + long * Math.cos(a) };
  }
  /** Gives when the lid should pop, and when it lands. */
  drop(box: number, g: number) {
    const seed = ++this.turn * 37, slow = Math.sqrt(2100 / g), hops: Hop[] = [];
    this.g = g;
    const order = [0, 1, 2, 3, 4, 5].sort((a, b) => hash(seed + a) - hash(seed + b)), right = new Set(order.slice(0, box));
    let from = this.swing(), clock = this.t + 0.05, i = 0;
    const hop = (to: Spot, secs: number, peg: number | null) => {
      hops.push({ at: clock, from, vx: (to.x - from.x) / secs, vy: (to.y - from.y) / secs - (g * secs) / 2, secs, peg });
      clock += secs;
      from = to;
    };
    for (let row = 0; row < TREE.rows; row++) {
      const way = right.has(row) ? 1 : -1, tilt = some(seed + 9 + row, 0.42, 0.62), p = light(row, i), reach = TREE.ball + TREE.light;
      const to = { x: p.x + way * Math.sin(tilt) * reach, y: p.y - Math.cos(tilt) * reach };
      hop(to, row ? some(seed + 20 + row, 0.27, 0.32) * slow : Math.sqrt((2 * Math.max(to.y - from.y, 4)) / g), index(row, i));
      if (way > 0) i++;
    }
    const opens = clock + 0.1 * slow;
    hop({ x: boxAt(box).x + some(seed + 31, -3, 3), y: TREE.box + 6 }, 0.34 * slow, null);
    this.hops = hops;
    this.next = 0;
    this.floor = null;
    this.hanging = false;
    return { opens, lands: clock };
  }
  hang() {
    this.hops = [];
    this.floor = null;
    this.hanging = true;
    this.hits.clear();
    this.spin = 0;
  }
  step(dt: number) {
    this.t += dt;
    this.bumped = this.landed = false;
    if (this.hanging) {
      this.p = this.swing();
      this.spin = motion.reduced ? 0 : 0.1 * Math.sin(this.t * 2.1);
      this.squash = 0;
      return;
    }
    while (this.next < this.hops.length && (motion.reduced || this.t >= this.hops[this.next].at + this.hops[this.next].secs)) {
      const h = this.hops[this.next++], end = { x: h.from.x + h.vx * h.secs, y: h.from.y + h.vy * h.secs + (this.g * h.secs * h.secs) / 2 };
      this.touched = h.at + h.secs;
      if (h.peg !== null) {
        if (!motion.reduced) this.hits.set(h.peg, this.touched);
        this.bumped = true;
      } else {
        this.floor = { t: this.touched, p: end };
        this.landed = true;
      }
    }
    if (this.next < this.hops.length) {
      const h = this.hops[this.next], u = clamp(this.t - h.at, 0, h.secs);
      this.p = { x: h.from.x + h.vx * u, y: h.from.y + h.vy * u + (this.g * u * u) / 2 };
      this.spin = ((this.p.x - TREE.mid) / TREE.ball) * 0.8;
    } else if (this.floor) {
      let u = this.t - this.floor.t, y = 0;
      for (const h of motion.reduced ? [] : [7, 2.5]) {
        const v = Math.sqrt(2 * 2100 * h), d = (2 * v) / 2100;
        if (u < d) {
          y = v * u - (2100 * u * u) / 2;
          break;
        }
        u -= d;
      }
      this.p = { x: this.floor.p.x, y: this.floor.p.y - y };
    }
    const s = this.t - this.touched;
    this.squash = s < 0.1 && s >= 0 ? 0.18 * (1 - s / 0.1) : 0;
  }
}

/* -------------------------------------------------------- what flies about */

type Kind = "paper" | "ribbon" | "star" | "spark" | "puff" | "chunk";
interface Bit { kind: Kind; x: number; y: number; vx: number; vy: number; color: string; size: number; a: number; spin: number; flip: number; flips: number; age: number; life: number; drag: number; g: number; sway: number; rate: number }
interface Flight { what: "coin" | "ticket" | "ball"; from: Spot; out: Spot; bend: Spot; to: Spot; wait: number; t: number; secs: number; size: number; spin: number; land: () => void }
const PAPER = ["#e5383f", "#2ab953", "#f4be2e", "#15803d", "#5ab4f0", "#e5383f", "#2ab953"];

export class Sparks {
  bits: Bit[] = [];
  flights: Flight[] = [];
  private n = 0;
  private r(lo: number, hi: number) {
    return some(++this.n, lo, hi);
  }
  private add(b: Partial<Bit> & Pick<Bit, "kind" | "x" | "y" | "vx" | "vy">) {
    if (motion.reduced) return;
    this.bits.push({
      color: "#fff", size: 6, a: this.r(0, TAU), spin: this.r(-7, 7), flip: this.r(0, TAU), flips: this.r(5, 13),
      age: 0, life: 3.2, drag: 1.6, g: 760, sway: this.r(20, 70), rate: this.r(2, 5), ...b,
    });
  }
  confetti({ x, y }: Spot, n = 90, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + this.r(-1.15, 1.15), v = this.r(360, 980) * power, kind = (["paper", "ribbon", "paper", "ribbon", "paper", "star"] as const)[i % 6];
      this.add({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: PAPER[i % 7], size: this.r(6, 10.5), age: -this.r(0, 0.06), ...(kind === "star" && { life: this.r(0.7, 1.2), drag: 3, g: 120 }) });
    }
  }
  /** Down from the top, over a moment. */
  shower(n = 60) {
    for (let i = 0; i < n; i++)
      this.add({ kind: i % 3 === 2 ? "paper" : "ribbon", x: this.r(-10, 412), y: -20, vx: this.r(-60, 60), vy: this.r(60, 240), color: PAPER[i % 7], size: this.r(6, 10), age: -this.r(0, 0.9), life: 4.5 });
  }
  sparks({ x, y }: Spot, n = 14, color = "#fff1b8") {
    for (let i = 0; i < n; i++) {
      const a = this.r(0, TAU), v = this.r(60, 260);
      this.add({ kind: "spark", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color, size: this.r(2, 4.5), life: this.r(0.35, 0.8), drag: 4, g: 200 });
    }
  }
  splat({ x, y }: Spot) {
    for (let i = 0; i < 16; i++) {
      const a = this.r(0, TAU), v = this.r(110, 330);
      this.add({ kind: "chunk", x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, size: this.r(2.5, 6.5), life: this.r(0.6, 1), drag: 2.4, g: 1100 });
    }
    for (let i = 0; i < 10; i++) this.add({ kind: "puff", x: x + this.r(-18, 18), y: y + this.r(-4, 4), vx: this.r(-70, 70), vy: this.r(-160, -30), size: this.r(3, 7), life: this.r(0.8, 1.4), drag: 2.2, g: 520 });
  }
  /** Thrown from below the screen. It gets smaller as it goes away from you. */
  ball(from: Spot, to: Spot, land: () => void) {
    this.fly({ what: "ball", from, out: from, bend: { x: mix(from.x, to.x, 0.55), y: Math.min(from.y, to.y) - 150 }, to, wait: 0, secs: 0.52, size: 46, spin: this.r(7, 10) * (hash(++this.n) > 0.5 ? 1 : -1), land });
  }
  /** Out of one place, and one after another into the counter. */
  coins(n: number, from: Spot, to: Spot, scatter: number, land: (i: number) => void) {
    for (let i = 0; i < n; i++) {
      const a = this.r(0, TAU), d = this.r(0.4, 1) * scatter, out = { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d - scatter * 0.4 };
      this.fly({ what: "coin", from, out, bend: { x: (out.x + to.x) / 2 + this.r(-70, 70), y: (out.y + to.y) / 2 - this.r(60, 150) }, to, wait: i * 0.05, secs: this.r(0.72, 0.86), size: 26, spin: this.r(9, 14), land: () => land(i) });
    }
  }
  ticket(from: Spot, to: Spot, land: () => void) {
    this.fly({ what: "ticket", from, out: { x: from.x, y: from.y - 30 }, bend: { x: (from.x + to.x) / 2 - 40, y: (from.y + to.y) / 2 - 120 }, to, wait: 0, secs: 0.8, size: 34, spin: 0, land });
  }
  private fly(f: Omit<Flight, "t">) {
    this.flights.push({ ...f, t: motion.reduced ? 9 : 0 });
  }
  step(dt: number) {
    for (const b of this.bits) {
      b.age += dt;
      if (b.age < 0) continue;
      const k = Math.exp(-b.drag * dt);
      b.vx *= k;
      b.vy = b.vy * k + b.g * dt;
      b.x += b.vx * dt + (b.kind === "paper" || b.kind === "ribbon" ? Math.sin(b.age * b.rate + b.flip) * b.sway * dt : 0);
      b.y += b.vy * dt;
      b.a += b.spin * dt;
      b.flip += b.flips * dt;
    }
    if (this.bits.length) this.bits = this.bits.filter((b) => b.age < b.life && b.y < 940);
    if (!this.flights.length) return;
    for (const f of this.flights) f.t += dt;
    const down = this.flights.filter((f) => f.t >= f.wait + f.secs);
    if (!down.length) return;
    this.flights = this.flights.filter((f) => f.t < f.wait + f.secs);
    down.forEach((f) => f.land());
  }

  draw(g: CanvasRenderingContext2D, art: Record<"coin" | "ball", HTMLImageElement>) {
    for (const b of this.bits) {
      if (b.age < 0) continue;
      g.save();
      g.globalAlpha = 1 - smooth((b.age - (b.life - 0.5)) / 0.5);
      g.translate(b.x, b.y);
      g.rotate(b.a);
      g.fillStyle = g.strokeStyle = b.color;
      const s = b.size;
      if (b.kind === "paper") {
        const face = Math.cos(b.flip);
        g.scale(1, Math.max(Math.abs(face), 0.06));
        g.fillRect(-s / 2, -s * 0.32, s, s * 0.64);
        if (face < 0) {
          g.fillStyle = "rgba(0,0,0,.28)";
          g.fillRect(-s / 2, -s * 0.32, s, s * 0.64);
        }
      } else if (b.kind === "ribbon") {
        g.beginPath();
        for (let k = 0; k <= 22; k++) {
          const u = k / 22, turn = u * TAU * 1.35 + b.flip * 0.35;
          g.lineTo((u - 0.5) * s * 2.8 + Math.cos(turn) * s * 0.53, Math.sin(turn) * s * 0.62);
        }
        g.lineWidth = 2.1;
        g.lineCap = g.lineJoin = "round";
        g.stroke();
      } else if (b.kind === "star") {
        const r = s * (1 - b.age / b.life) * 1.4;
        g.fillStyle = "#f4be2e";
        g.beginPath();
        g.moveTo(0, -r);
        for (const [x, y] of [[r, 0], [0, r], [-r, 0], [0, -r]]) g.quadraticCurveTo(0, 0, x, y);
        g.fill();
      } else {
        const r = b.kind === "spark" ? s * (1 - (b.age / b.life) * 0.6) : b.kind === "puff" ? s * (1 + b.age * 1.5) : s;
        g.beginPath();
        g.ellipse(0, 0, r, b.kind === "chunk" ? r * 0.8 : r, 0, 0, TAU);
        g.fill();
        if (b.kind !== "spark") {
          g.strokeStyle = "rgba(159,182,202,.7)";
          g.lineWidth = 0.8;
          g.stroke();
        }
      }
      g.restore();
    }
    for (const f of this.flights) {
      const t = clamp((f.t - f.wait) / f.secs, 0, 1);
      if (f.t < f.wait) continue;
      const along = (a: Spot, u: number): Spot => ({
        x: (1 - u) ** 2 * a.x + 2 * u * (1 - u) * f.bend.x + u * u * f.to.x,
        y: (1 - u) ** 2 * a.y + 2 * u * (1 - u) * f.bend.y + u * u * f.to.y,
      });
      if (f.what === "ball") {
        // Quick off the hand, slowing as it rises, with a faint trail of where it just was.
        for (let k = 3; k >= 0; k--) {
          const u = Math.max(0, t - k * 0.045), w = 1 - (1 - u) ** 1.45, p = along(f.from, w), size = f.size * mix(1.9, 0.6, w) * (1 - k * 0.12);
          if (k && u < 0.02) continue;
          g.save();
          g.globalAlpha = k ? 0.22 / k : 1;
          g.translate(p.x, p.y);
          g.rotate(f.spin * u);
          if (art.ball.complete && art.ball.naturalWidth) g.drawImage(art.ball, -size / 2, -size / 2, size, size);
          g.restore();
        }
        continue;
      }
      const burst = clamp(t / 0.22, 0, 1), on = clamp((t - 0.2) / 0.8, 0, 1) ** 1.6;
      const start = { x: mix(f.from.x, f.out.x, 1 - (1 - burst) ** 3), y: mix(f.from.y, f.out.y, 1 - (1 - burst) ** 3) }, p = on ? along(f.out, on) : start;
      const size = f.size * mix(Math.min(1, 0.4 + burst), 0.72, on);
      g.save();
      g.translate(p.x, p.y);
      if (f.what === "coin") {
        g.scale(Math.max(0.12, Math.abs(Math.cos(f.spin * t))), 1);
        if (art.coin.complete && art.coin.naturalWidth) g.drawImage(art.coin, -size / 2, -size / 2, size, size);
      } else {
        g.rotate(-0.25 * (1 - on));
        g.fillStyle = "#14823f";
        g.beginPath();
        g.roundRect(-size * 0.7, -size * 0.42, size * 1.4, size * 0.84, 5);
        g.fill();
        g.strokeStyle = "#fff";
        g.setLineDash([3, 3]);
        g.beginPath();
        g.moveTo(size * 0.28, -size * 0.36);
        g.lineTo(size * 0.28, size * 0.36);
        g.stroke();
      }
      g.restore();
    }
  }
}
