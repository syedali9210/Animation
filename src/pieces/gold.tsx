"use client";
import { clamp } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Demo, Piece } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { hands, later, rupees, Screen, Scroll, WIDE } from "./ios/kit";
import { pct } from "./kit";
import { ROOM } from "./phone";

/*
 * Saving in gold, drawn as one bar that fills up. Molten means it isn’t yours yet; set means it is.
 * The model and the stage are the gold app’s own: the same steps, prices and GST, and the same physics.
 */

/* ------------------------------------------------------------------ the stage */

/** How tall the picture is, in the phone's points: 68.4% of the screen. */
export const HERO = 598;
/** How much of the world the picture shows, and where it looks. */
export const SCALE = 4.35, CENTRE = 0.26;
/** Where things on the stage are, in points. */
const UNIT = (HERO / SCALE) * 1.03;
export const MAP = { depth: 1.96 * UNIT, floor: HERO / 2 + (CENTRE + 0.66) * UNIT, half: 0.6 * UNIT, edge: WIDE / 2 + 0.85 * UNIT };
export const yOf = (level: number) => MAP.floor - MAP.depth * level;

type Key = "level" | "solid" | "heat" | "head" | "tail" | "lamp" | "lift" | "spin" | "strike" | "flash" | "focusLow" | "focusHigh" | "focus" | "slosh" | "fresh" | "shrink" | "flyX" | "flyY";
type Curve = (t: number) => number;
interface Move { from: number; to: number; start: number; time: number; curve: Curve; done?: () => void }

const out: Curve = (t) => 1 - (1 - t) ** 3;
const inOut: Curve = (t) => t * t * (3 - 2 * t);
const linear: Curve = (t) => t;
const back: Curve = (t) => {
  const k = 1.3, u = t - 1;
  return 1 + (k + 1) * u * u * u + k * u * u;
};
const gather: Curve = (t) => t * t * t;
const quart: Curve = (t) => 1 - (1 - t) ** 4;
const TURN = Math.PI * 2;

/** The physical side: gold falls, fills, slops, sets and is struck. The view only ever reads it. */
export class Mould {
  s: Record<Key, number> = { level: 0, solid: 0, heat: 0, head: 9, tail: 8, lamp: 1, lift: 0, spin: 0, strike: 0, flash: 0, focusLow: 0, focusHigh: 0, focus: 0, slosh: 0, fresh: 0, shrink: 1, flyX: 0, flyY: 0 };
  /** The top edge of every purchase, 0 to 1. */
  layers: number[] = [];
  tilt = { x: 0, y: 0 };
  /** A finger on the mould turns it a little in the light. */
  pull = { x: 0, y: 0 };
  clock = 0;
  /** What the display on its chin says, and whether it's warm. */
  words: [string, string, boolean] = ["", "", false];
  private moves = new Map<Key, Move>();
  private aim = 0;
  private speed = 0;
  private falling = false;
  private fall = 0;
  private tailFall = 0;
  private sloshing = 0;
  private lean = { x: 0, y: 0 };
  private count: { from: number; to: number; tail: string; start: number } | null = null;
  constructor(private v: Values) {}

  private move(key: Key, to: number, time: number, curve: Curve = inOut, after = 0, done?: () => void) {
    this.moves.set(key, { from: this.s[key], to, start: this.clock + after, time, curve, done });
  }
  private stop(key: Key, at: number) {
    this.moves.delete(key);
    this.s[key] = at;
  }

  place(tops: number[], level: number) {
    for (const k of [...this.moves.keys()]) if (k !== "lamp") this.moves.delete(k);
    this.count = null;
    this.layers = tops;
    Object.assign(this.s, { solid: level, level, heat: 0, lift: 0, spin: 0, strike: 0, flash: 0, focus: 0, fresh: 0, flyX: 0, flyY: 0, shrink: 1, head: 9, tail: 8 });
    this.aim = level;
    this.speed = 0;
    this.falling = false;
    this.move("lamp", 1, 0.4);
  }
  pour(level: number) {
    this.stop("heat", 1);
    this.aim = level;
    if (this.s.lamp < 1) this.move("lamp", 1, 0.4);
  }
  /** The payment is on its way: the room drops and the melt is all there is to look at. */
  wait() {
    this.move("lamp", 0.34, 0.5);
    this.move("heat", 1, 0.3);
  }
  simmer() {
    this.move("lamp", 0.62, 0.8);
    this.move("heat", 0.66, 1.2);
  }
  drain(level: number) {
    this.aim = level;
    this.move("lamp", 1, 0.7);
  }
  set(tops: number[], from: number, to: number) {
    this.aim = to;
    this.count = { from, to, tail: "of 1 g", start: this.clock + 0.25 };
    this.move("lamp", 1, 0.9);
    this.move("heat", 0, motion.reduced ? 0.5 : this.v.cool, out, 0, () => {
      this.s.solid = this.s.level = to;
      this.layers = tops;
      if (motion.reduced) return;
      this.s.fresh = 0;
      this.move("fresh", 1, 0.9, linear, 0, () => (this.s.fresh = 0));
    });
  }
  /** The hallmark goes in with one blow, then the bar comes out to be looked at. */
  strike() {
    this.move("lamp", 0.16, 0.16, out);
    this.move("strike", 1, 0.07, out, 0.14, () => {
      this.s.flash = motion.reduced ? 0.25 : 1;
      this.move("flash", 0, 0.7, out);
    });
    if (motion.reduced) {
      this.s.spin = -0.28;
      this.move("lift", 1, 0.5, inOut, 0.5);
      return;
    }
    this.move("lift", 1, 0.95, back, 0.46);
    this.move("spin", TURN - 0.3, 2.1, quart, 0.52);
  }
  putAway(landed: () => void) {
    this.move("lamp", 1, 0.9, inOut, 0.35);
    if (motion.reduced) {
      // No flight: the bar fades and is gone.
      this.move("shrink", 0.001, 0.3, linear, 0, landed);
      return;
    }
    this.move("spin", this.s.spin + TURN + 0.3, 0.72, gather);
    this.move("shrink", 0.07, 0.7, gather);
    this.move("flyX", 0.98, 0.7, inOut);
    this.move("flyY", 1.5, 0.7, gather, 0, landed);
  }
  focus(low: number, high: number) {
    this.s.focusLow = low;
    this.s.focusHigh = high;
    this.move("focus", 1, 0.18, out);
  }
  unfocus() {
    this.move("focus", 0, 0.35, out);
  }
  say(left: string, right: string, warm = false) {
    this.count = null;
    this.words = [left, right, warm];
  }

  step(dt: number) {
    // Small steps, so the melt's spring stays honest at any speed.
    for (let left = Math.min(dt, 1 / 20); left > 1e-6; left -= 1 / 240) this.advance(Math.min(left, 1 / 240));
  }

  private advance(dt: number) {
    const s = this.s;
    this.clock += dt;
    for (const [key, m] of this.moves) {
      if (this.clock < m.start) continue;
      const t = Math.min((this.clock - m.start) / Math.max(m.time, 0.001), 1);
      s[key] = m.from + (m.to - m.from) * m.curve(t);
      if (t < 1) continue;
      this.moves.delete(key);
      m.done?.();
    }

    // The stream: on while the melt is short of where it should be.
    const top = 2.75, surface = -0.66 + 1.96 * s.level;
    const wants = this.aim > s.level + 0.0035 && s.heat > 0.5;
    if (motion.reduced) {
      s.level += (this.aim - s.level) * Math.min(dt * 9, 1);
      s.head = 9;
      s.tail = 8;
    } else {
      if (wants && !this.falling) {
        this.falling = true;
        s.tail = s.head = top;
        this.fall = 3.5;
      }
      if (this.falling) {
        if (s.head > surface) {
          this.fall += 26 * dt;
          s.head = Math.max(surface, s.head - this.fall * dt);
          this.tailFall = 3;
        } else {
          s.head = surface;
          if (!wants) {
            this.tailFall += 26 * dt;
            s.tail -= this.tailFall * dt;
          } else s.tail = Math.min(top, s.tail + 14 * dt);
        }
        if (s.tail <= s.head) {
          this.falling = false;
          s.head = 9;
          s.tail = 8;
        }
      }
      const landed = this.falling && s.head <= surface + 0.001;
      if (this.aim < s.level || landed || !wants) {
        // Filling follows the finger, with a little weight; draining runs out faster.
        const filling = this.aim > s.level, w = (2 * Math.PI) / (this.v.response * (filling ? 1 : 1.3));
        this.speed += ((this.aim - s.level) * w * w - this.speed * 2 * this.v.damping * w) * dt;
        s.level = clamp(s.level + this.speed * dt, 0, 1);
      }
    }
    if (!wants && Math.abs(this.aim - s.level) < 0.0004 && Math.abs(this.speed) < 0.002) {
      s.level = this.aim;
      this.speed = 0;
    }
    if (!this.moves.has("heat") && s.heat === 1 && s.level <= s.solid + 0.0006 && this.aim <= s.solid) s.heat = 0;

    // The surface tips against the hand and settles.
    this.sloshing += (-s.slosh * 90 - this.sloshing * 4.2 + this.speed * 46 * Math.sin(this.clock * 9) - this.lean.x * 5) * dt;
    s.slosh += this.sloshing * dt;

    // There's no telling how a web page is held, so it drifts slowly.
    let gx = this.pull.x, gy = this.pull.y;
    if (motion.reduced) gx = gy = 0;
    else {
      gx += Math.sin(this.clock * 0.42) * 0.2;
      gy += Math.sin(this.clock * 0.31) * 0.12;
    }
    const k = Math.min(dt * 5, 1);
    this.lean.x += (gx - this.lean.x) * k;
    this.lean.y += (gy - this.lean.y) * k;
    this.tilt = { x: clamp(this.lean.x, -1, 1), y: clamp(this.lean.y, -1, 1) };

    const c = this.count;
    if (c && this.clock > c.start) {
      const t = Math.min((this.clock - c.start) / 1.1, 1), e = 1 - (1 - t) ** 3;
      this.words = [`${(c.from + (c.to - c.from) * e).toFixed(4)} g`, c.tail, t < 1];
      if (t >= 1) this.count = null;
    }
  }
}

/* ------------------------------------------------------------------ the money */

export const GST = 0.03;
const PRICE = 12_790;
export const gramsFor = (rupees: number, price: number) => rupees / (1 + GST) / price;
export const g4 = (v: number) => `${v.toFixed(4)} g`;

export interface Purchase { day: string; rupees: number; price: number; note?: string; at?: number }
const p = (day: string, at: number, rupees: number, price: number, note?: string): Purchase => ({ day, at, rupees, price, note });

export type Scene = "usual" | "first" | "nearly" | "declined" | "pending" | "moved" | "offline";
export type Sheet = "amount" | "locker" | "delivery";
export type Step = "resting" | "pouring" | "paying" | "pending" | "declined" | "moved" | "set" | "finished";

/** What's in the bar, and where each one sits on the price chart, from 20 July to 16 December. */
const history = (s: Scene) => s === "first" ? [] : [
  p("3 Aug", 0.094, 1500, 12_310),
  p("29 Aug", 0.268, 1100, 12_480),
  p("12 Oct", 0.564, 800, 12_890),
  p("6 Nov", 0.732, 2500, 13_060, "Dhanteras"),
  p("21 Nov", 0.832, 1000, 12_940),
  p("5 Dec", 0.926, 2000, 12_980),
  ...(s === "nearly" ? [p("12 Dec", 0.973, 3200, 12_860)] : []),
];

export class GoldSim extends Screen {
  scene: Scene;
  /** Which bad day is still to come. It only happens once. */
  private trouble: Scene;
  price = PRICE;
  purchases: Purchase[];
  phase: Step = "resting";
  amount = 0;
  bars: number;
  sent = 0;
  reading = -1;
  /** How long the price is held while you choose. */
  held = 300;
  private holding = false;
  leaving = false;
  automatic = false;
  mould: Mould;
  feed = new Scroll();
  /** The tab beside the mould, in levels, and how far it's being squeezed. */
  handle: Spring;
  grip = new Spring(0);
  nudge = new Spring(0);
  shown: Spring;
  private idle = 0;
  /** A finger is on the tab, or on the bar. */
  pulling = false;
  touching = false;
  private from = 0;
  private fromY = 0;
  joltAt = -9;
  bumpedAt = -9;
  private job = 0;
  /** A card that comes up from the bottom: the exact amount, the locker, or sending a bar home. */
  sheet: Sheet | null = null;
  rising = new Spring(0);
  /** What's been typed in the amount sheet. */
  typed = "";
  /** A finger on the price chart, from 0 (July) to 1 (today). */
  scrub = -1;

  constructor(values: Values) {
    super(values);
    this.scene = this.trouble = (values.case as Scene) ?? "usual";
    this.purchases = history(this.scene);
    this.bars = this.scene === "first" ? 0 : 2;
    this.mould = new Mould(values);
    this.place();
    this.handle = new Spring(this.level);
    this.shown = new Spring(this.showsHandle ? 1 : 0);
  }

  /* What it all adds up to. */
  get offline() {
    return this.scene === "offline";
  }
  get grams() {
    return this.purchases.reduce((n, x) => n + gramsFor(x.rupees, x.price), 0);
  }
  get adding() {
    return gramsFor(this.amount, this.price);
  }
  get worth() {
    return this.grams * this.price;
  }
  get paid() {
    return this.purchases.reduce((n, x) => n + x.rupees, 0);
  }
  get tax() {
    return this.amount - this.amount / (1 + GST);
  }
  /** What it takes to fill the bar, GST in. */
  get toFill() {
    return Math.max(0, Math.ceil((1 - this.grams) * this.price * (1 + GST) - 1e-6));
  }
  /** How full the mould is drawn, melt included. */
  get level() {
    return this.phase === "declined" ? this.grams : Math.min(1, this.grams + this.adding);
  }
  get striking() {
    return this.phase === "set" && this.grams >= 0.9999;
  }
  get canChange() {
    return ["resting", "pouring", "declined", "moved", "set"].includes(this.phase) && !this.striking;
  }
  get fillsBar() {
    return this.amount > 0 && this.amount >= this.toFill;
  }
  get showsHandle() {
    return this.canChange && !this.offline && this.toFill > 0;
  }
  get canRead() {
    return this.amount === 0 && this.purchases.length > 0 && this.phase !== "finished";
  }
  private get tops() {
    let t = 0;
    return this.purchases.map((x) => Math.min((t += gramsFor(x.rupees, x.price)), 1));
  }
  protected get mid() {
    return this.pulling || this.touching;
  }

  /** Later, unless something else has happened since. */
  private after(secs: number, fn: () => void) {
    const job = this.job;
    this.soon.in(secs, () => job === this.job && fn());
  }
  private changed() {
    this.rev++;
  }

  /* ---------------------------------------------------------------- choosing */

  choose(rupees: number, quietly = false) {
    if (!this.canChange || this.offline) return;
    const v = Math.max(0, Math.min(Math.round(rupees), this.toFill));
    if (v === this.amount && this.phase !== "declined") return;
    this.stopReading();
    this.cue?.(quietly ? "tick" : "pour");
    if (this.amount === 0) this.hold();
    this.amount = v;
    this.phase = v === 0 ? "resting" : "pouring";
    this.mould.pour(this.level);
    this.show();
    if (v === 0) this.holding = false;
    this.idle = 0;
    this.changed();
  }
  /** The price is kept still while you decide. */
  private hold() {
    this.held = 300;
    this.holding = true;
  }
  /** The main button, whatever it is right now. */
  key() {
    switch (this.phase) {
      case "resting":
      case "set":
        return this.choose(Math.min(500, this.toFill));
      case "pouring":
      case "moved":
        return this.pay();
      case "declined":
        return this.tryAgain();
      case "pending":
        return this.checkAgain();
      case "finished":
        return this.putAway();
    }
  }

  /* The tab: pull it up and gold pours in to meet it. */
  grab(y: number) {
    if (!this.showsHandle) return;
    this.pulling = true;
    this.from = this.amount;
    this.fromY = y;
    this.nudge.target = 0;
    this.changed();
  }
  pullTo(x: number, y: number) {
    if (!this.pulling) return;
    const perPoint = this.toFill / MAP.depth / Math.max(1 - this.grams, 0.001);
    const raw = this.from - (y - this.fromY) * perPoint;
    this.choose(this.settle(raw), true);
    this.mould.pull.x = clamp((x - MAP.edge - 6) / 160, -1, 1);
  }
  drop() {
    this.pulling = false;
    this.mould.pull.x = 0;
    this.changed();
  }
  /** Steps of ₹50, with round amounts a little stickier and the brim stickiest. */
  private settle(raw: number) {
    if (raw > this.toFill - 110) return this.toFill;
    const big = Math.round(raw / 500) * 500;
    if (Math.abs(raw - big) < 90) return big;
    return Math.round(raw / 50) * 50;
  }

  /* ----------------------------------------------------------------- paying */

  pay() {
    if (this.amount <= 0 || this.offline) return;
    if (this.trouble === "moved" && this.phase === "pouring") return this.movePrice();
    this.phase = "paying";
    this.cue?.("tap");
    this.mould.wait();
    this.show();
    this.changed();
    this.after(1.7, () => (this.trouble === "declined" ? this.decline() : this.trouble === "pending" ? this.keepWaiting() : this.settleUp()));
  }
  private movePrice() {
    this.price = 12_835;
    this.phase = "moved";
    this.mould.pour(this.level);
    this.show();
    this.trouble = "usual";
    this.changed();
  }
  private decline() {
    this.phase = "declined";
    this.cue?.("declined");
    this.mould.drain(this.grams);
    this.show();
    this.trouble = "usual";
    this.changed();
  }
  tryAgain() {
    this.phase = "pouring";
    this.mould.pour(this.level);
    this.pay();
  }
  private keepWaiting() {
    this.phase = "pending";
    this.mould.simmer();
    this.show();
    this.trouble = "usual";
    this.changed();
  }
  checkAgain() {
    this.phase = "paying";
    this.mould.wait();
    this.show();
    this.changed();
    this.after(1.2, () => this.settleUp());
  }
  private settleUp() {
    const before = this.grams, full = this.fillsBar;
    this.purchases = [...this.purchases, { day: "18 Dec", rupees: this.amount, price: this.price }];
    this.holding = false;
    this.cue?.("paid");
    this.mould.set(this.tops, before, Math.min(1, this.grams));
    this.phase = "set";
    this.amount = 0;
    this.changed();
    if (!full) {
      this.after(3.2, () => {
        if (this.phase !== "set") return;
        this.phase = "resting";
        this.changed();
      });
      return;
    }
    this.after(1.75, () => {
      this.mould.strike();
      this.joltAt = this.t;
      this.after(0.16, () => {
        this.cue?.("thud");
        this.after(0.62, () => {
          this.phase = "finished";
          this.changed();
        });
      });
    });
  }

  /** The finished bar goes up to the locker, or home, and a new one is begun. */
  putAway(home = false) {
    if (this.phase !== "finished" || this.leaving) return;
    this.leaving = true;
    this.changed();
    this.mould.putAway(() => {
      if (home) this.sent += 1;
      else this.bars += 1;
      this.bumpedAt = this.t;
      this.cue?.("coin");
      this.changed();
    });
    this.after(0.75, () => {
      this.purchases = [];
      this.phase = "resting";
      this.leaving = false;
      this.mould.place([], 0);
      this.show();
      this.changed();
    });
  }

  /* ------------------------------------------------------ reading the layers */

  /** `at` runs from the bottom of the mould to the top, in grams. */
  read(at: number) {
    if (!(this.phase === "resting" || this.phase === "set") || !this.purchases.length) return;
    let low = 0;
    for (const [i, x] of this.purchases.entries()) {
      const high = low + gramsFor(x.rupees, x.price);
      if (at <= high || i === this.purchases.length - 1) {
        if (this.reading === i) return;
        this.cue?.("tick");
        this.reading = i;
        this.phase = "resting";
        this.mould.focus(low, high);
        this.show();
        this.changed();
        return;
      }
      low = high;
    }
  }
  stopReading() {
    if (this.reading < 0) return;
    this.reading = -1;
    this.mould.unfocus();
    this.show();
    this.changed();
  }
  /** A finger on the bar, in the phone's points. */
  touchBar(x: number, y: number) {
    if (!this.canRead) return;
    this.touching = true;
    this.read((MAP.floor - y) / MAP.depth);
    this.mould.pull.x = clamp(((x - WIDE / 2) / MAP.half) * 0.5, -1, 1);
  }
  leaveBar() {
    this.touching = false;
    this.mould.pull.x = 0;
  }

  /** Step to the layer above or below the one being read, for a keyboard. */
  readNext(way: 1 | -1) {
    const i = clamp((this.reading < 0 ? (way > 0 ? -1 : this.purchases.length) : this.reading) + way, 0, this.purchases.length - 1);
    const low = this.purchases.slice(0, i).reduce((n, x) => n + gramsFor(x.rupees, x.price), 0);
    this.read(low + gramsFor(this.purchases[i].rupees, this.purchases[i].price) / 2);
  }
  toggleAuto() {
    this.automatic = !this.automatic;
    this.changed();
  }

  /* ----------------------------------------------------------------- sheets */

  open(sheet: Sheet) {
    if (sheet === "amount" && this.phase !== "pouring") return;
    if (sheet === "delivery" && this.phase !== "finished") return;
    this.sheet = sheet;
    this.rising.target = 1;
    if (sheet === "amount") this.typed = this.amount > 0 ? String(this.amount) : "";
    this.cue?.("tap");
    this.changed();
  }
  close() {
    if (!this.sheet) return;
    this.rising.target = 0;
    this.changed();
  }
  type(text: string) {
    this.typed = text.replace(/\D/g, "").slice(0, 5);
    this.changed();
  }
  /** Pour what was typed: never more than the bar has room for. */
  pourTyped() {
    const v = Number(this.typed) || 0;
    if (v < 50) return;
    this.close();
    this.choose(v);
  }
  sendHome() {
    this.close();
    this.after(0.35, () => this.putAway(true));
  }
  scrubTo(at: number) {
    this.scrub = clamp(at, 0, 1);
    this.changed();
  }
  stopScrub() {
    this.scrub = -1;
    this.changed();
  }

  /* ------------------------------------------------------------------ setup */

  private place() {
    this.mould.place(this.tops, this.grams);
    this.show();
  }
  /** What the mould's own display says. */
  private show() {
    const r = this.purchases[this.reading];
    if (r) this.mould.say(r.day, rupees(r.rupees));
    else if (this.amount > 0 && this.phase !== "declined") this.mould.say(`+${g4(this.adding)}`, this.fillsBar ? "full bar" : rupees(this.amount), true);
    else this.mould.say(g4(this.grams), "of 1 g");
  }

  protected move(dt: number) {
    this.mould.step(dt);
    this.feed.step(dt);
    this.handle.target = this.level;
    this.handle.step(dt, this.pulling ? 0.12 : 0.45, this.pulling ? 0.86 : 0.78);
    this.grip.target = this.pulling ? 1 : 0;
    this.grip.step(dt, 0.3, 0.6);
    this.shown.target = this.showsHandle ? 1 : 0;
    this.shown.step(dt, 0.25, 1);
    // While nothing is chosen, the tab shows which way it goes.
    this.nudge.step(dt, this.nudge.target ? 0.34 : 0.5, this.nudge.target ? 0.6 : 0.5);
    if (this.amount === 0 && this.phase === "resting" && !this.pulling && !motion.reduced) {
      this.idle += dt;
      if (this.idle > 3.4) {
        this.idle = 0;
        this.nudge.target = -9;
      } else if (this.idle > 0.24 && this.nudge.target) this.nudge.target = 0;
    } else {
      this.idle = 0;
      this.nudge.target = 0;
    }
    // A sheet comes up quickly and settles; it goes down a little quicker.
    this.rising.step(dt, this.rising.target ? 0.36 : 0.3, 1);
    if (this.sheet && !this.rising.target && this.rising.x < 0.002) {
      this.sheet = null;
      this.rising.jump(0);
      this.changed();
    }
    if (this.holding && (this.phase === "pouring" || this.phase === "declined")) {
      const was = Math.ceil(this.held);
      this.held = Math.max(0, this.held - dt);
      if (Math.ceil(this.held) !== was) this.changed();
    }
  }
}

/** What you are doing, in words: a title, a line under it, and how worried the line should look. */
export function words(s: GoldSim): { title: string; note: string; tone: "plain" | "warn" | "melt" } {
  if (s.offline) return { title: "You’re offline", note: "Your gold is safe. Prices need the internet.", tone: "plain" };
  const r = s.purchases[s.reading];
  if (r) return { title: rupees(Math.round(gramsFor(r.rupees, r.price) * s.price)), note: `today. You paid ${rupees(r.rupees)} on ${r.note ?? r.day}, GST included.`, tone: "plain" };
  const paid = rupees(s.amount);
  switch (s.phase) {
    case "resting":
      if (!s.purchases.length) return { title: s.bars === 0 ? "Your first gram" : "A new bar", note: "From ₹50. At 1 g it’s a bar you can hold.", tone: "plain" };
      return { title: rupees(Math.round(s.worth)), note: "in this bar. Touch a layer to read it.", tone: "plain" };
    case "pouring":
      return { title: paid, note: `${g4(s.adding)} of 24K gold, ${rupees(Math.round(s.tax))} of it GST`, tone: "plain" };
    case "paying":
      return { title: paid, note: "Paying from HDFC Bank, ending 4021", tone: "plain" };
    case "pending":
      return { title: paid, note: "The gold sets when your bank confirms.", tone: "plain" };
    case "declined":
      return { title: paid, note: "Your bank said no. Nothing has left your account.", tone: "warn" };
    case "moved":
      return { title: paid, note: `Gold is now ${rupees(s.price)} a gram. You get ${g4(s.adding)}.`, tone: "melt" };
    case "set": {
      const last = s.purchases[s.purchases.length - 1];
      return { title: last ? g4(gramsFor(last.rupees, last.price)) : "", note: s.grams >= 0.9999 ? "That fills the bar." : `Set, and yours. Layer ${s.purchases.length} of this bar.`, tone: "plain" };
    }
    case "finished":
      return { title: "One whole gram", note: "24K and 999.9 pure. Keep it here or at home.", tone: "plain" };
  }
}

/** What the one button says. */
export function keyTitle(s: GoldSim) {
  if (s.offline) return "Waiting for internet";
  switch (s.phase) {
    case "resting":
      return s.purchases.length ? "Add gold" : `Pour the first ${rupees(Math.min(500, s.toFill))}`;
    case "set":
      return s.grams >= 0.9999 ? "Striking your bar" : "Add more";
    case "pouring":
      return s.fillsBar ? `Pay ${rupees(s.amount)} and fill the bar` : `Pay ${rupees(s.amount)}`;
    case "paying":
      return "Paying";
    case "pending":
      return "Check again";
    case "declined":
      return "Try again";
    case "moved":
      return `Pay ${rupees(s.amount)} at the new price`;
    case "finished":
      return "Put it in the locker";
  }
}

/* ------------------------------------------------------------- the scripts */

/* Where the script's finger goes, in the phone's points. */
const CHIP = { 100: [64, 699], 500: [138, 699], 1000: [220, 699], fill: [319, 699] } as const;
const KEY = [201, 763] as const;

/** Run a finger down the bar, reading each layer on the way. */
function readDown(d: Demo, s: GoldSim, t: number, secs: number, from = 0.62, to = 0.06) {
  hands(d, s.finger).drag(t, secs, [WIDE / 2 + 18, yOf(from)], [WIDE / 2 - 10, yOf(to)], {
    down: (x, y) => s.touchBar(x, y),
    move: (x, y) => s.touchBar(x, y),
    up: () => s.leaveBar(),
  });
}
/** Pull the tab up by this many points, from wherever it is at the time. */
function pullTab(d: Demo, s: GoldSim, t: number, secs: number, level: number, by: number) {
  const x = MAP.edge + 6, y = yOf(level);
  hands(d, s.finger).drag(t, secs, [x, y], [x, y - by], {
    down: (_, at) => s.grab(at),
    move: (mx, my) => s.pullTo(mx, my),
    up: () => s.drop(),
  }, 0.25);
}

function usual(d: Demo, s: GoldSim) {
  const h = hands(d, s.finger);
  readDown(d, s, 0.9, 2.2);
  h.tap(4.4, CHIP[500], () => s.choose(500));
  // ₹500 more than what’s in the bar, and 21 points is about another ₹1,000.
  pullTab(d, s, 5.9, 0.7, history("usual").reduce((n, x) => n + gramsFor(x.rupees, x.price), 0) + gramsFor(500, PRICE), 21);
  h.tap(8, KEY, () => s.key());
  h.tap(14.2, CHIP.fill, () => s.choose(s.toFill));
  h.tap(15.8, KEY, () => s.key());
  h.tap(23, KEY, () => s.key());
}
function first(d: Demo, s: GoldSim) {
  const h = hands(d, s.finger);
  h.tap(1.4, KEY, () => s.key());
  h.tap(3.2, KEY, () => s.key());
}
function nearly(d: Demo, s: GoldSim) {
  const h = hands(d, s.finger);
  h.tap(1.2, CHIP.fill, () => s.choose(s.toFill));
  h.tap(2.8, KEY, () => s.key());
  h.tap(9.8, KEY, () => s.key());
}
function declined(d: Demo, s: GoldSim) {
  const h = hands(d, s.finger);
  h.tap(1.2, CHIP[1000], () => s.choose(1000));
  h.tap(2.8, KEY, () => s.key());
  h.tap(7, KEY, () => s.key());
}
function pending(d: Demo, s: GoldSim) {
  const h = hands(d, s.finger);
  h.tap(1.2, CHIP[500], () => s.choose(500));
  h.tap(2.8, KEY, () => s.key());
  h.tap(7.4, KEY, () => s.key());
}
function moved(d: Demo, s: GoldSim) {
  const h = hands(d, s.finger);
  h.tap(1.2, CHIP[1000], () => s.choose(1000));
  h.tap(2.8, KEY, () => s.key());
  h.tap(5.6, KEY, () => s.key());
}
function offline(d: Demo, s: GoldSim) {
  readDown(d, s, 1.2, 2.6, 0.64, 0.04);
}

const load = later<GoldSim>(() => import("./ios/GoldView"));

export const gold: Piece<GoldSim> = {
  id: "gold",
  room: ROOM,
  duration: 26,
  marks: [[0, "Your bar"], [0.9, "Read a layer"], [4.4, "₹500"], [5.9, "Pull for more"], [8, "Pay"], [9.7, "It’s yours"], [14.2, "Fill the bar"], [15.8, "Pay"], [19.3, "Struck"], [23, "To the locker"]],
  poster: 7.2,
  tracks: [
    { label: "Gold in the mould", read: (s) => s.mould.s.level, show: (n) => `${n.toFixed(3)} g` },
    { label: "Heat", read: (s) => s.mould.s.heat, show: pct },
    { label: "Room light", read: (s) => s.mould.s.lamp, show: pct },
    { label: "Bar out", read: (s) => s.mould.s.lift, show: pct },
  ],
  create: (v) => new GoldSim(v),
  demo: usual,
  cases: {
    first: { duration: 9, marks: [[0, "An empty mould"], [1.4, "The first ₹500"], [3.2, "Pay"], [4.9, "It’s yours"]], poster: 2.4, demo: first },
    nearly: { duration: 12.5, marks: [[0, "Nearly full"], [1.2, "Fill the bar"], [2.8, "Pay"], [6.3, "Struck"], [9.8, "To the locker"]], poster: 8.2, demo: nearly },
    declined: { duration: 12.5, marks: [[0, "₹1,000"], [2.8, "Pay"], [4.5, "Bank says no"], [7, "Try again"], [8.7, "It’s yours"]], poster: 5.2, demo: declined },
    pending: { duration: 12, marks: [[0, "₹500"], [2.8, "Pay"], [4.5, "Bank is slow"], [7.4, "Check again"], [8.6, "It’s yours"]], poster: 5.6, demo: pending },
    moved: { duration: 11, marks: [[0, "₹1,000"], [2.8, "Pay"], [2.95, "The price moved"], [5.6, "Pay at the new price"], [7.3, "It’s yours"]], poster: 4, demo: moved },
    offline: { duration: 6.5, marks: [[0, "Offline"], [1.2, "Read a layer"]], poster: 2.4, demo: offline },
  },
  View: load,
};
