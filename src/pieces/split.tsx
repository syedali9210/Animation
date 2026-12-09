"use client";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, easeInOut, lerp, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { Amount, AmountField, Digits, Keypad, keypad, Pad } from "./amount";
import { BACK, CHIP, CUP, FLAVOR, FUN, MiniCap, Narrow, rupees, Soda, Splash, TILE, Verified, WHITE, type Flavor, type Spill } from "./clinkkit";
import { Handset, Painted, SCREEN, sx, sy } from "./handset";
import { click, Finger, Icon, ICON, pct, px, useDrag } from "./kit";
import { ROOM, swap } from "./phone";

/*
 * Splitting the bill, by pouring it.
 *
 * Everybody's share is a glass of soda. There's only so much of it, because it has to come to what dinner cost, so anything you pour
 * out of one goes into the others. When somebody pays, theirs turns lime. When everybody has, well, it's called Clink.
 */

const SIZE = 60;
/** The bar, how tall a glass is, and how much of that you can fill. In points, on the screen. */
const BAR = 446, TALL = 166, DEEP = 126, RIM = BAR - TALL;
/** How high a toast is, and how far over a glass goes to meet the one next to it. */
const HIGH = 22, OVER = 0.1;
/** How full a glass is, when it's your fair share. The more there is in it, the harder it is to get any more in. */
const FAIR = 0.97;
const grid = keypad(544, 60, [68, 180, 292]);
/** Delete's on the left, so that the one that's finished is under your thumb. */
const DONE = 9, keyAt = (i: number) => grid(i === DONE ? 11 : i === 11 ? DONE : i);

const CREW = ["You", "Rhea", "Dev", "Mum", "Arjun", "Zoya"];
/** Who's usually there, and who's quickest to pay. Sorry, Dev. */
const USUALLY = [0, 1, 2, 5], PROMPT = [1, 5, 3, 4, 2];
const capAt = (i: number) => ({ x: 52 + (i - 1) * 64, y: 592 });
const USUAL: Values = { bill: 2600, wait: 1, gap: 0.17, slosh: 0.14, response: 0.5, damping: 0.74 };

type State = "typing" | "split" | "asking" | "toast" | "drinking";
const LAYERS = ["front", "hint", "even", "count", "shares", "tray", "ask", "nudge", "keys", "square"] as const;
type Layer = (typeof LAYERS)[number];
const BUTTONS = ["ask", "nudge", "cheers"] as const;
type ButtonName = (typeof BUTTONS)[number];

/** How far something gives, when you pull it somewhere it doesn't go. */
const give = (d: number, room: number) => (d * room * 0.55) / (room + 0.55 * Math.abs(d));
const soft = (t: number) => t * t * (3 - 2 * t);

class Glass {
  /** At the table. */
  in = false;
  /** What they owe, exactly and in whole rupees, and whether you've said so: the bigger, the more recently. */
  part = 0;
  share = 0;
  said = 0;
  paid = false;
  drunk = false;
  /** Which way it's leaning over, to meet somebody. -1 is left. */
  toward = 0;
  x = new Spring(180);
  /** Where it says what they owe, which doesn't move about when the glass does. */
  under = new Spring(180);
  here = new Spring(0);
  full = new Spring(0);
  slosh = new Spring(0);
  tip = new Spring(0);
  lime = new Tween(0);
  /* And their cap, in the row underneath. */
  gold = new Spring(0);
  flip = new Spring(0);
  shake = new Spring(0);
}

export class SplitSim implements Sim {
  finger = new Finger(330, 120);
  cue?: (name: string, p?: number) => void;
  state: State = "split";
  private since = 0;
  private quiet = 0;
  t = 0;
  private risen = 3;
  on = Object.fromEntries(LAYERS.map((l) => [l, new Spring(0)])) as Record<Layer, Spring>;

  amount = new Amount(300 / SIZE, "₹", 5, 0);
  pad = new Pad((key, from) => this.type(key, from), () => !this.amount.empty);
  /** All of it's selected, so whatever you type goes over it. */
  private fresh = false;
  private rounds = 0;

  glasses = CREW.map(() => new Glass());
  private wide = new Spring(35);
  held = -1;
  private grip = { y: 0, from: 0, far: 0 };
  private order = 0;
  /** Whoever you changed last. It's got something to say about that. */
  private last = -1;

  /** Who hasn't paid yet, and how long until the next of them does. */
  queue: number[] = [];
  private due = 0;
  private beat = 0;
  private raise = new Spring(0);
  spills: Spill[] = [];

  /** What it says, what it said before that, and how far between the two it is. */
  says = "";
  said = "";
  turn = new Spring(1);

  was: Flavor = "orange";
  now: Flavor = "orange";
  private spread = new Tween(9.5);
  private spilt = { x: 180, y: 250 };
  private news = 9;
  private glow = { much: new Spring(0), lamp: new Spring(0), reach: new Spring(0), fizz: new Spring(0) };

  pushed: ButtonName = "ask";
  push = new Spring(0);

  v = { ...USUAL };
  private bill = 0;

  constructor(private given: Values) {
    Object.assign(this.v, given);
    this.bill = this.v.bill;
    this.start();
    this.glasses.forEach((g, i) => {
      g.x.jump(this.spot(i));
      g.under.jump(this.spot(i));
      g.here.jump(g.in ? 1 : 0);
      g.gold.jump(g.in ? 1 : 0);
      g.full.jump(g.in ? this.level(g.part) : 0);
    });
    this.wide.jump(this.width);
    LAYERS.forEach((l) => this.on[l].jump(this.has(l) ? 1 : 0));
    const m = this.mood;
    (Object.keys(m) as (keyof typeof m)[]).forEach((k) => this.glow[k].jump(m[k]));
    this.says = this.said = this.line;
    for (let i = 0; i < 120; i++) this.amount.step(1 / 60);
  }

  /** Dinner, for the usual lot, with nothing paid. */
  private start() {
    this.go("split");
    this.queue = [];
    this.held = this.last = -1;
    this.rounds = 0;
    this.raise.target = 0;
    this.amount.set(String(this.v.bill));
    this.usual();
    this.glasses.forEach((g) => {
      g.said = g.toward = 0;
      g.paid = g.drunk = false;
      g.lime.go(0, 0.4);
    });
    this.divide();
    this.pour("orange", 180, BAR);
  }
  usual() {
    this.glasses.forEach((g, i) => (g.in = USUALLY.includes(i)));
    this.divide();
  }
  /** For the script, which can't be sure what state a person left it in. */
  clean() {
    if (this.state !== "split" || this.total !== this.v.bill || this.glasses.some((g, i) => g.said || g.in !== USUALLY.includes(i))) this.start();
  }
  cancel() {
    this.pad.let();
    this.push.target = 0;
    if (this.held >= 0) this.drop();
  }
  get busy() {
    return this.state !== "split" || this.held >= 0 || this.pad.down;
  }
  private go(state: State) {
    this.state = state;
    this.since = this.quiet = this.beat = 0;
  }
  has(l: Layer): boolean {
    const s = this.state, square = s === "toast" && this.now === "lime";
    switch (l) {
      case "front": return s !== "drinking" && !square;
      case "hint": return s === "split" && !this.uneven;
      case "even": return s === "split" && this.uneven;
      case "count": return s === "asking";
      case "shares": return this.total > 0 && s !== "drinking";
      case "tray": return s === "split" || s === "asking";
      case "ask": return s === "split";
      case "nudge": return s === "asking" && this.queue.length > 0;
      case "keys": return s === "typing";
      case "square": return square;
    }
  }

  /* Who owes what. */
  get table() {
    return this.glasses.filter((g) => g.in);
  }
  get total() {
    return this.amount.value;
  }
  /** What everybody would pay, if it was the same. */
  private get fair() {
    return this.total / this.table.length;
  }
  get uneven() {
    return this.glasses.some((g) => g.in && g.said);
  }
  /** Whoever you'd be asking, and for how much. */
  get owing() {
    return PROMPT.filter((i) => this.glasses[i].in && this.glasses[i].share > 0);
  }
  get owed() {
    return this.total - this.glasses[0].share;
  }
  /** The least you'd bother arguing about. */
  get notch() {
    const { total } = this;
    return total >= 4000 ? 100 : total >= 1000 ? 50 : total >= 200 ? 10 : 1;
  }
  private level(share: number) {
    return this.total ? 1 - Math.exp(-(share / this.fair) * FAIR) : 0;
  }
  private worth(level: number) {
    return (-Math.log(1 - clamp(level, 0, 0.995)) / FAIR) * this.fair;
  }
  /** Anybody you've had a word with pays what you said. Everybody else splits what's left, and the odd rupee's yours. */
  private divide() {
    const all = this.table;
    if (all.every((g) => g.said)) all.reduce((a, b) => (a.said < b.said ? a : b)).said = 0;
    const loose = all.filter((g) => !g.said), left = all.reduce((rest, g) => rest - (g.said ? g.share : 0), this.total), each = Math.floor(left / loose.length);
    loose.forEach((g, k) => {
      g.part = left / loose.length;
      g.share = k ? each : left - each * (loose.length - 1);
    });
  }
  /** Somebody else's round: what they can pay, at most, without anyone you've already spoken to paying less. */
  private most(g: Glass) {
    return this.table.reduce((rest, o) => rest - (o !== g && o.said ? o.share : 0), this.total);
  }
  private put(i: number, want: number) {
    const g = this.glasses[i], was = g.share;
    g.said = ++this.order;
    this.divide();
    const most = this.most(g);
    g.share = g.part = clamp(Math.round(want / this.notch) * this.notch, 0, most);
    this.last = i;
    this.divide();
    if (g.share !== was) this.cue?.("tick");
    return most;
  }
  even() {
    if (this.state !== "split") return;
    this.glasses.forEach((g) => (g.said = 0));
    this.last = -1;
    this.divide();
    this.cue?.("pour");
  }

  /* Pouring. */
  get pitch() {
    return Math.min(84, 330 / this.table.length);
  }
  private get width() {
    return Math.min(35, this.pitch * 0.42);
  }
  /** Where their glass goes. If they're not here, it's where it would. */
  private spot(i: number) {
    const before = this.glasses.slice(0, i).filter((g) => g.in).length;
    return 180 + (before - (this.glasses[i].in ? 0 : 0.5) - (this.table.length - 1) / 2) * this.pitch;
  }
  /** How far down the screen their soda is. */
  top(i: number) {
    return BAR - 20 - this.glasses[i].full.x * DEEP;
  }
  grab(x: number, y: number) {
    if (this.state !== "split") return;
    const i = this.glasses.findIndex((g) => g.in && Math.abs(g.x.x - x) <= this.pitch / 2);
    if (i < 0) return;
    this.held = i;
    this.grip = { y, from: this.glasses[i].full.x, far: 0 };
    this.cue?.("tap");
  }
  drag(y: number) {
    if (this.held < 0) return;
    const g = this.glasses[this.held], to = this.grip.from + (this.grip.y - y) / DEEP;
    this.grip.far = Math.max(this.grip.far, Math.abs(y - this.grip.y));
    if (this.grip.far < 3) return;
    const most = this.level(this.put(this.held, this.worth(to)));
    const at = clamp(to < 0 ? give(to, 0.1) : to > most ? most + give(to - most, 0.1) : to, 0, 0.995);
    if (!motion.reduced) g.slosh.v += (at - g.full.x) * (this.held % 2 ? 9 : -9);
    g.full.jump(at);
  }
  drop() {
    this.held = -1;
    this.quiet = 0;
  }
  /** From the keyboard: so many notches up. */
  tweak(i: number, by: number) {
    if (this.state !== "split") return;
    this.put(i, clamp(this.glasses[i].share + by * this.notch, 0, this.total));
  }
  toggle(i: number) {
    if (this.state !== "split") return;
    const g = this.glasses[i];
    this.quiet = 0;
    // You can't split it with nobody.
    if (g.in && this.table.length === 2) {
      if (!motion.reduced) g.shake.v = 520;
      return this.cue?.("no");
    }
    g.in = !g.in;
    g.said = 0;
    this.divide();
    this.cue?.(g.in ? "pour" : "gulp");
  }

  /* How much it came to. */
  edit() {
    if (this.state !== "split") return;
    this.go("typing");
    this.fresh = true;
    this.cue?.("open");
  }
  private type(key: string, from: number) {
    this.edit();
    if (this.state !== "typing") return;
    this.quiet = 0;
    if (key === ".") return this.done();
    const over = this.fresh && key !== "back", none = key === "0" && (over || this.amount.empty), dry = !this.total;
    const ok = none ? this.amount.refuse() : over ? this.amount.set(key) : this.amount.press(key, from);
    this.fresh = false;
    this.cue?.(ok ? "step" : "no", key === "back" ? 0 : 0.4);
    if (ok) this.recount(dry);
  }
  paste(text: string) {
    this.edit();
    if (this.state !== "typing") return;
    const dry = !this.total, ok = this.amount.set(text.split(".")[0]);
    this.fresh = false;
    this.cue?.(ok ? "tick" : "no");
    if (ok) this.recount(dry);
  }
  /** It's a different bill, so nobody's said anything about it yet. */
  private recount(dry: boolean) {
    this.glasses.forEach((g) => (g.said = 0));
    this.last = -1;
    this.divide();
    if (dry && this.total) this.cue?.("pour");
  }
  done() {
    if (this.state !== "typing") return;
    if (!this.total) {
      this.amount.refuse();
      return this.cue?.("no");
    }
    this.go("split");
    this.cue?.("shut");
  }
  /** One step, the way you came. Nobody can un-pay, so there's no going back after that. */
  get backable() {
    return this.state === "split" || (this.state === "asking" && this.queue.length === this.owing.length);
  }
  back() {
    if (!this.backable) return;
    if (this.state === "split") return this.edit();
    this.go("split");
    this.queue = [];
    this.glasses.forEach((g) => {
      g.paid = false;
      g.lime.go(0, 0.4);
    });
    this.cue?.("shut");
  }

  /* Asking. */
  ask() {
    if (this.state !== "split") return;
    if (!this.owed) return this.cue?.("no");
    this.go("asking");
    this.queue = this.owing;
    this.due = 0.5 + 0.7 * this.v.wait;
    // You've paid already. That's why you're doing this.
    this.glasses.forEach((g, i) => g.in && !this.queue.includes(i) && this.settle(i));
    this.cue?.("send");
  }
  private settle(i: number) {
    const g = this.glasses[i];
    g.paid = true;
    g.lime.go(1, 1.1, soft);
    if (!motion.reduced) g.slosh.v += i % 2 ? 2.4 : -2.4;
  }
  private waiting(dt: number) {
    this.due -= dt;
    if (this.due > 0) return;
    if (!this.queue.length) return this.go("toast");
    this.settle(this.queue.shift()!);
    const { queue } = this;
    this.cue?.("coin", 1 - queue.length / CREW.length);
    this.cue?.("pour");
    // There's always one.
    this.due = !queue.length ? 1 : this.v.wait * (queue.length === 1 ? 1.5 : 0.65);
  }
  /** Whoever's next could do with a nudge. */
  nudge() {
    if (this.state !== "asking" || !this.queue.length) return;
    this.due = Math.min(this.due, 0.3);
    if (!motion.reduced) this.glasses[this.queue[0]].tip.v = 1.1;
    this.cue?.("zap", 0.4);
  }

  /* And when they've all paid: up, along the line, and down. */
  private toast(dt: number) {
    const was = this.beat, hit = (t: number) => was < t && this.beat >= t, all = this.table, pairs = all.length - 1;
    this.beat += dt;
    if (hit(0.02) && !motion.reduced) {
      this.raise.target = HIGH;
      this.cue?.("slide");
    }
    for (let k = 0; k < pairs; k++) {
      const t = 0.46 + k * this.v.gap, [a, b] = [all[k], all[k + 1]];
      if (hit(t) && !motion.reduced) {
        a.toward = 1;
        b.toward = -1;
      }
      if (!hit(t + 0.1)) continue;
      a.toward = b.toward = 0;
      const x = (a.x.x + b.x.x) / 2, y = RIM - this.raise.x;
      if (!motion.reduced) this.spills.push({ x, y, r: 3, age: 0, many: 16, wide: 2.1, fast: 380, colors: ["#4be37a", "#a9ffc2", "#ffffff"] });
      this.cue?.("clink", pairs > 1 ? k / (pairs - 1) : 1);
      if (k < pairs - 1) continue;
      this.pour("lime", x, y);
      this.news = 0;
      this.cue?.("cheer");
    }
    if (hit(1.1 + pairs * this.v.gap)) {
      this.raise.target = 0;
      this.cue?.("thud");
    }
  }
  drink() {
    if (this.state !== "toast" || this.now !== "lime") return;
    this.go("drinking");
    this.raise.target = 0;
    this.cue?.("gulp");
  }
  private drain(dt: number) {
    const was = this.beat;
    this.beat += dt;
    this.table.forEach((g, k) => {
      const t = 0.05 + k * 0.09;
      if (was >= t || this.beat < t) return;
      g.drunk = true;
      if (k) this.cue?.("gulp");
    });
    if (this.beat > 1.3) this.again();
  }
  private again() {
    this.go("typing");
    this.rounds++;
    this.fresh = false;
    this.amount.set("");
    this.glasses.forEach((g) => {
      g.paid = g.drunk = false;
      g.lime.jump(0);
    });
    this.recount(false);
    this.pour("orange", 180, BAR);
    this.cue?.("open");
  }

  private pour(f: Flavor, x: number, y: number) {
    if (this.now === f) return;
    this.was = this.now;
    this.now = f;
    this.spilt = { x, y };
    this.spread.jump(0.01);
    this.spread.go(9.5, 1.05, (t) => 1 - (1 - t) ** 2.4);
  }
  hold(name: ButtonName, on: boolean) {
    if (on) this.pushed = name;
    this.push.target = on ? 1 : 0;
  }

  /** It's allowed an opinion. */
  private get line(): string {
    const { state: s, queue, last } = this;
    if (s === "typing") return this.rounds ? "Another round?" : "What’s the damage?";
    if (s === "asking") return queue.length > 1 ? "Over to them" : queue.length ? `Come on, ${CREW[queue[0]]}` : "That’s everybody";
    if (s !== "split") return this.says;
    if (!this.uneven) return "Fair and square?";
    const g = this.glasses[last], me = last === 0, who = CREW[last];
    if (!g?.in || !g.said) return "Close enough";
    if (g.share >= this.total) return me ? "All on you? Legend." : `${who}’s treat, then`;
    if (!g.share) return me ? "Forgot your wallet?" : `${who}’s off the hook`;
    if (g.share >= this.fair * 1.4) return me ? "Big of you" : `Big night, ${who}?`;
    if (g.share <= this.fair * 0.6) return me ? "Just the one, was it?" : `${who} only had water`;
    return "Close enough";
  }
  private get mood() {
    const set = (much: number, lamp: number, reach: number, fizz: number) => ({ much, lamp, reach, fizz });
    if (this.now === "lime") return set(1, 0.035, 3.3, 1);
    return this.state === "typing" ? set(1, 0.012, 3.3, 0.8) : set(1, 0.016, 3, 0.8);
  }

  step(dt: number) {
    const v = Object.assign(this.v, this.given), calm = motion.reduced;
    if (v.bill !== this.bill) {
      this.bill = v.bill;
      if (this.state === "split" || this.state === "typing") {
        this.amount.set(String(v.bill));
        this.recount(false);
      }
    }
    this.finger.step(dt);
    if (!calm) {
      this.t += dt;
      this.risen += dt * (0.22 + 1.6 * Math.exp(-this.news * 1.4));
    }
    this.since += dt;
    this.news += dt;
    if (this.spills.length) {
      this.spills.forEach((s) => (s.age += dt));
      if (this.spills[0].age > 1.7) this.spills.shift();
    }
    this.quiet = this.held >= 0 || this.pad.down ? 0 : this.quiet + dt;
    if (this.quiet > 16) {
      if (this.state === "toast") this.drink();
      else if (this.state === "typing") this.start();
    }
    if (this.state === "asking") this.waiting(dt);
    else if (this.state === "toast") this.toast(dt);
    else if (this.state === "drinking") this.drain(dt);

    this.wide.target = this.width;
    this.wide.step(dt, v.response, 0.9);
    this.raise.step(dt, this.raise.target ? 0.4 : 0.3, 0.7);
    // It leans over, and steps back to make room, so it's only the rims that touch.
    const step = TALL * Math.sin(OVER) - (this.pitch / 2 - this.width);
    this.glasses.forEach((g, i) => {
      const going = g.x.v, had = g.full.x, over = g.toward !== 0;
      g.here.target = g.gold.target = g.in ? 1 : 0;
      g.here.step(dt, 0.34, 1);
      g.gold.step(dt, 0.3, 1);
      g.under.target = this.spot(i);
      g.under.step(dt, v.response, 0.9);
      g.x.target = g.under.target - g.toward * step;
      g.x.step(dt, over ? 0.17 : v.response, over ? 1 : 0.72);
      g.tip.target = -g.toward * OVER;
      g.tip.step(dt, over ? 0.17 : 0.5, over ? 1 : 0.4);
      if (i !== this.held) {
        g.full.target = g.in && !g.drunk ? this.level(g.part) : 0;
        g.full.step(dt, g.drunk ? 0.8 : v.response * 1.3, g.drunk ? 1 : v.damping);
      }
      // The soda doesn't stop when the glass does.
      if (!calm) g.slosh.v += (g.full.x - had) * (i % 2 ? 7 : -7) - (g.x.v - going) * 0.011;
      g.slosh.target = -g.tip.x;
      g.slosh.step(dt, 0.44, v.slosh);
      g.lime.step(dt);
      g.flip.target = g.paid && i ? Math.PI : 0;
      g.flip.step(dt, 0.5, 0.7);
      g.shake.step(dt, 0.18, 0.28);
    });

    const { line } = this;
    if (line !== this.says) {
      this.said = this.says;
      this.says = line;
      this.turn.jump(0);
      this.turn.target = 1;
    }
    this.turn.step(dt, 0.46, 1);
    LAYERS.forEach((l) => {
      const s = this.on[l];
      s.target = this.has(l) ? 1 : 0;
      s.step(dt, s.target ? 0.5 : 0.24, 1);
    });
    this.pad.step(dt);
    this.amount.step(dt, 0.32, 0.66);
    this.push.step(dt, 0.18, 1);
    this.spread.step(dt);
    const m = this.mood;
    (Object.keys(m) as (keyof typeof m)[]).forEach((k) => {
      this.glow[k].target = m[k];
      this.glow[k].step(dt, 0.8, 1);
    });
  }

  poseGlasses(u: Float32Array, pixel: number) {
    u.set([this.t, pixel, this.wide.x / 100, TALL / 100, -1, 1, this.risen, this.raise.x / 100]);
    this.glasses.forEach((g, i) => u.set([sx(g.x.x), clamp(g.here.x, 0, 1), clamp(g.full.x, 0, 1), clamp(g.slosh.x, -0.45, 0.45), clamp(g.lime.x, 0, 1), g.tip.x], 8 + i * 6));
  }
  poseSoda(u: Float32Array, pixel: number) {
    const { glow: g, news, spilt } = this, calm = motion.reduced;
    u.set([
      this.t, pixel, ...FLAVOR[this.was].light, ...FLAVOR[this.now].light, this.spread.x, sx(spilt.x), sy(spilt.y), g.reach.x, g.much.x, 1, clamp(g.fizz.x, 0, 2), this.risen,
      sx(180), sy(370), 1.8, g.lamp.x, 0, 0, calm ? 0 : news * 4.4, calm ? 0 : 0.9 * Math.exp(-news * 1.7),
    ]);
  }
  get wall() {
    return [FLAVOR[this.now].paint, clamp(this.glow.much.x * 0.4, 0, 0.5), 250] as const;
  }
}

const caret = (s: SplitSim) => (s.state !== "typing" ? 0 : Math.abs(s.amount.caret.v) < 0.02 && !motion.reduced && s.t % 1.06 > 0.56 ? 0 : 0.9);
const NUDGE: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5, Home: -1e6, End: 1e6 };

export function SplitView({ stage }: { stage: Stage<SplitSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const at = (name: string) => (e: HTMLElement | null) => void (el.current[name] = e);
  /** The keyboard's waiting for something to be there. */
  const next = useRef(false);
  const pour = useDrag(stage, { down: (x, y) => stage.sim.grab(x, y + SCREEN), move: (_, y) => stage.sim.drag(y + SCREEN), up: () => stage.sim.drop() });
  const presses = (name: ButtonName) => {
    const up = () => {
      stage.sim.hold(name, false);
      stage.letGo();
    };
    return {
      onPointerDown: (e: PointerEvent) => {
        if (e.button) return;
        stage.takeOver(true);
        stage.sim.hold(name, true);
      },
      onPointerUp: up, onPointerLeave: up, onPointerCancel: up,
    };
  };

  const write = (name: string, text: string) => {
    const e = el.current[name]!;
    if (e.textContent !== text) e.textContent = text;
  };
  const paint = () => {
    const { sim } = stage, e = el.current as Record<string, HTMLElement>, { state, queue, owing } = sim;
    const on = (l: Layer) => clamp(sim.on[l].x, 0, 1), late = (l: Layer, a = 0.4, b = 1) => norm(on(l), a, b);
    const show = (name: string, p: number) => {
      e[name].style.opacity = String(p);
      e[name].style.visibility = p > 0.004 ? "" : "hidden";
    };

    /* The bill. */
    const front = on("front"), turn = clamp(sim.turn.x, 0, 1);
    show("front", front);
    show("back", front * (sim.backable ? 1 : 0.0));
    swap(e.says, norm(turn, 0.3, 1), 8);
    swap(e.said, 1 - norm(turn, 0, 0.5), -8);
    write("saysText", sim.says);
    write("saidText", sim.said);
    swap(e.hint, late("hint"), 5);
    swap(e.count, late("count"), 5);
    write("count", `${sim.glasses.filter((g, i) => i && g.in && g.paid && g.share > 0).length} of ${owing.length} paid`);
    show("even", late("even"));

    /* The glasses. */
    const { pitch } = sim, shares = on("shares");
    sim.glasses.forEach((g, i) => {
      const here = clamp(g.here.x, 0, 1), paid = g.paid && state !== "split", slider = e[`glass${i}`];
      e[`share${i}`].style.transform = `translate(${g.under.x - 42}px, ${(1 - here) * 10}px)`;
      show(`share${i}`, here * shares);
      write(`much${i}`, paid ? "Paid" : rupees(g.share));
      e[`much${i}`].style.color = paid ? "#8dffad" : "";
      slider.style.transform = `translateX(${g.x.x - pitch / 2}px)`;
      slider.style.width = `${pitch}px`;
      slider.style.visibility = g.in ? "" : "hidden";
      slider.setAttribute("aria-valuemax", String(sim.total));
      slider.setAttribute("aria-valuenow", String(g.share));
      slider.setAttribute("aria-valuetext", paid ? `${rupees(g.share)}, paid` : rupees(g.share));
      if (!i) return;
      const cap = e[`cap${i}`], gold = clamp(g.gold.x, 0, 1), flip = Math.cos(g.flip.x);
      cap.setAttribute("aria-pressed", String(g.in));
      e[`face${i}`].style.transform = `translateX(${g.shake.x / 60}px) scaleX(${Math.abs(flip)})`;
      e[`gold${i}`].style.opacity = String(gold);
      e[`tick${i}`].style.visibility = flip < 0 ? "" : "hidden";
      e[`who${i}`].style.opacity = String(0.65 + 0.35 * gold);
    });

    /* Underneath them. */
    const tray = on("tray"), keys = on("keys");
    show("tray", tray);
    e.tray.style.transform = `translateY(${(1 - tray) * 24}px)`;
    write("trayText", state === "asking" ? "Who’s paid" : "Who was there?");
    show("keys", norm(keys, 0.05, 0.7));
    e.keys.style.transform = `translateY(${(1 - sim.on.keys.x) * 70}px)`;
    const shown: Record<ButtonName, number> = { ask: late("ask", 0.2), nudge: late("nudge"), cheers: late("square", 0.6) };
    BUTTONS.forEach((name) => {
      show(name, shown[name]);
      e[name].style.transform = `translateY(${(1 - shown[name]) * 24}px) scale(${1 - (sim.pushed === name ? sim.push.x : 0) * 0.03})`;
    });
    if (state === "split") write("ask", sim.owed ? `Ask ${owing.length > 1 ? `${owing.length} people` : CREW[owing[0]]} for ${rupees(sim.owed)}` : "It’s all on you");
    if (queue.length) write("nudge", `Nudge ${CREW[queue[0]]}`);

    /* And when it's all in. */
    const square = on("square");
    show("square", norm(square, 0.1, 0.7));
    e.square.style.transform = `translateY(${(1 - square) * 30}px)`;
    swap(e.tile, late("square", 0.4), 18);
    write("tileText", rupees(sim.owed));

    /* Only what you can see can be pressed. */
    const live: Record<string, boolean> = { bar: state === "split", tray: state === "split", keys: state === "typing", even: sim.has("even"), back: sim.backable, ask: sim.has("ask"), nudge: sim.has("nudge"), cheers: sim.has("square") };
    for (const name in live) {
      if (e[name].inert !== live[name]) continue;
      const focused = document.activeElement;
      if (!live[name] && stage.mode === "live" && e[name].contains(focused) && focused!.matches(":focus-visible")) next.current = true;
      e[name].inert = !live[name];
    }
    const first = { typing: "", split: "ask", asking: "nudge", toast: "cheers", drinking: "" }[state];
    if (next.current && first && live[first] && getComputedStyle(e[first]).visibility !== "hidden") {
      e[first].focus({ preventScroll: true });
      next.current = false;
    }
    e.ask.setAttribute("aria-disabled", String(!sim.owed));
    if (stage.mode === "live") write("news", { typing: "", split: "", asking: `${e.count.textContent}. ${queue.length ? `Waiting for ${CREW[queue[0]]}.` : ""}`, toast: sim.now === "lime" ? `All square. ${rupees(sim.owed)} is back in your savings.` : "", drinking: "" }[state]);
  };

  const button = (name: ButtonName, act: () => void, look: string, label: string) => (
    <button
      ref={at(name)} type="button" data-sound="none" onClick={click(stage, act)} {...presses(name)}
      className={`piece-focus absolute left-[20px] top-[670px] z-20 h-[58px] w-[320px] touch-manipulation rounded-full text-[17px] outline-white! ${look}`}
    >
      {label}
    </button>
  );

  return (
    <Handset stage={stage} dark glow={() => stage.sim.wall} paint={paint}>
      <Soda stage={stage} pose={(u, k) => stage.sim.poseSoda(u, k)} />
      <p ref={at("news")} role="status" className="sr-only" />

      <div ref={at("front")} className="pointer-events-none absolute inset-0 text-center text-white">
        <div className="absolute inset-x-0 top-[60px] flex justify-center">
          <span className={`flex h-[38px] items-center gap-[7px] rounded-full pl-[7px] pr-[13px] text-[15px] font-semibold ${CHIP}`}>
            <MiniCap size={26} metal="gold"><Icon d={CUP} size={12} width={2} /></MiniCap>Café Madras<Verified />
          </span>
        </div>
        <button
          ref={at("back")} type="button" data-sound="none" aria-label="Back" onClick={click(stage, () => stage.sim.back())}
          className="piece-focus pointer-events-auto absolute left-[16px] top-[57px] grid size-[44px] touch-manipulation place-items-center rounded-full outline-white! transition-transform duration-100 active:scale-95"
        >
          <span className={`grid size-[38px] place-items-center rounded-full ${CHIP}`}><Icon d={BACK} size={20} width={2.2} /></span>
        </button>
        <AmountField
          stage={stage} read={() => stage.sim.amount} pad={() => stage.sim.pad} free={() => stage.sim.state === "split" || stage.sim.state === "typing"} paste={(text) => stage.sim.paste(text)}
          open={() => stage.sim.edit()} done={() => stage.sim.done()} label="What it came to, in rupees" className="pointer-events-auto left-[60px] top-[114px] h-[64px] w-[240px]"
        />
        <div className="absolute left-[180px] top-[147px]"><Digits stage={stage} read={() => stage.sim.amount} size={SIZE} caret={() => caret(stage.sim)} dim={0.45} fill="linear-gradient(#fff,#fff)" /></div>
        {["said", "says"].map((name) => (
          <p key={name} ref={at(name)} aria-hidden={name === "said"} className="absolute inset-x-0 top-[184px] text-[34px] leading-[40px]" style={FUN}><Narrow><span ref={at(`${name}Text`)} /></Narrow></p>
        ))}
        <p ref={at("hint")} className="absolute inset-x-0 top-[230px] text-[15px] leading-[20px] text-white/80">If it wasn’t, drag a glass</p>
        <p ref={at("count")} className="absolute inset-x-0 top-[230px] text-[15px] font-medium leading-[20px] tabular-nums text-white/85" />
        <button
          ref={at("even")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.even())}
          className="piece-focus pointer-events-auto absolute left-[108px] top-[219px] grid h-[44px] w-[144px] touch-manipulation place-items-center rounded-full outline-white! transition-transform duration-100 active:scale-95"
        >
          <span className="rounded-full bg-white/15 px-[13px] text-[15px] font-medium leading-[28px]">Make it even</span>
        </button>
      </div>

      <div ref={at("square")} className="pointer-events-none absolute inset-x-0 top-[104px] text-center text-white"><p className="text-[66px] leading-[70px]" style={FUN}><Narrow>All square</Narrow></p></div>

      <Painted stage={stage} face="glasses" w={360} h={300} top={BAR - 250} most={900} pose={(u, k) => stage.sim.poseGlasses(u, k)} />
      <div ref={at("bar")} className="absolute inset-x-0 touch-none" style={{ top: RIM - 12, height: TALL + 24 }} {...pour}>
        {CREW.map((name, i) => (
          <div
            key={name} ref={at(`glass${i}`)} role="slider" tabIndex={0} aria-label={i ? `${name}’s share` : "Your share"} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={1} aria-valuenow={0}
            className="piece-focus absolute inset-y-0 left-0 cursor-ns-resize rounded-[20px] -outline-offset-2! outline-white!"
            onKeyDown={(e: KeyboardEvent) => {
              if (!(e.key in NUDGE)) return;
              e.preventDefault();
              e.stopPropagation();
              stage.takeOver();
              stage.sim.tweak(i, NUDGE[e.key]);
            }}
          />
        ))}
      </div>
      {CREW.map((name, i) => (
        <div key={name} ref={at(`share${i}`)} aria-hidden className="pointer-events-none absolute left-0 top-[468px] w-[84px] text-center text-white">
          <span ref={at(`much${i}`)} className="block text-[15px] font-semibold leading-[20px] tabular-nums" />
          <span className="block text-note leading-[18px] text-white/75">{name}</span>
        </div>
      ))}

      <div ref={at("tray")} className="pointer-events-none absolute inset-0 text-white">
        <p ref={at("trayText")} className="absolute left-[24px] top-[532px] text-[15px] font-semibold leading-[20px]" />
        {CREW.map((name, i) => i > 0 && (
          <button
            key={name} ref={at(`cap${i}`)} type="button" data-sound="none" aria-label={name} onClick={click(stage, () => stage.sim.toggle(i))}
            className="piece-focus pointer-events-auto absolute flex h-[88px] w-[60px] touch-manipulation flex-col items-center rounded-[20px] outline-white! transition-transform duration-100 active:scale-95" style={{ left: capAt(i).x - 30, top: capAt(i).y - 27 }}
          >
            <span ref={at(`face${i}`)} className="relative size-[54px]">
              <MiniCap size={54}><span className="text-[20px] font-semibold text-white/65">{name[0]}</span></MiniCap>
              <span ref={at(`gold${i}`)} className="absolute inset-0"><MiniCap size={54} metal="gold"><span className="text-[20px] font-semibold">{name[0]}</span></MiniCap></span>
              <span ref={at(`tick${i}`)} className="absolute inset-0"><MiniCap size={54} metal="gold"><span className="grid size-[43px] place-items-center rounded-full bg-[#2bd95b] text-black shadow-[inset_0_1px_0_#ffffff8c]"><Icon d={ICON.check} size={23} width={2.8} /></span></MiniCap></span>
            </span>
            <span ref={at(`who${i}`)} className="pt-[8px] text-note leading-[18px]">{name}</span>
          </button>
        ))}
      </div>

      <div ref={at("tile")} className={`pointer-events-none absolute left-[20px] top-[566px] flex h-[68px] w-[320px] items-center gap-[12px] rounded-[26px] px-[16px] text-white ${TILE}`}>
        <MiniCap size={42}><Icon d={ICON.check} size={19} width={2.4} /></MiniCap>
        <span className="flex-1 text-[15px] font-medium leading-[20px]">Back in Savings •• 3108</span>
        <span ref={at("tileText")} className="text-[15px] font-semibold tabular-nums" />
      </div>

      {button("ask", () => stage.sim.ask(), WHITE, "Ask")}
      {button("nudge", () => stage.sim.nudge(), `font-medium text-white ${TILE}`, "Nudge")}
      {button("cheers", () => stage.sim.drink(), WHITE, "Cheers")}

      <div ref={at("keys")} className="pointer-events-none absolute inset-0"><Keypad stage={stage} pad={() => stage.sim.pad} at={keyAt} high={52} wide={104} dark caps done="Done" /></div>
      <Splash stage={stage} read={() => stage.sim.spills} />
    </Handset>
  );
}

export const split: Piece<SplitSim> = {
  id: "split",
  duration: 17.8,
  marks: [[0.6, "Pour some out"], [3, "One more"], [4.6, "Ask"], [5.8, "They pay"], [9.4, "Clink"], [12.6, "Cheers"], [14.2, "Type the next one"]],
  poster: 2.7,
  tracks: [
    { label: "Dev’s glass", read: (s) => s.glasses[2].full.x, show: pct },
    { label: "Yours", read: (s) => s.glasses[0].full.x, show: pct },
    { label: "Slosh", read: (s) => s.glasses[1].slosh.x * 60, show: px },
  ],
  room: ROOM,
  crop: { x: -32, y: -412, w: 424, h: 540 },
  create: (v) => new SplitSim(v),
  demo(d, s) {
    const tap = (t: number, x: number, y: number, act: () => void, down: (on: boolean) => void = () => {}) => {
      d.at(t - 0.55, () => {
        s.finger.at(x + 56, y + 74 - SCREEN);
        s.finger.to(x, y - SCREEN);
        s.finger.show(true);
      });
      d.at(t, () => {
        s.finger.press(true);
        down(true);
      });
      d.at(t + 0.14, () => {
        s.finger.press(false);
        down(false);
        act();
      });
      d.at(t + 0.44, () => s.finger.show(false));
    };
    d.at(0.02, () => s.clean());
    d.at(0.55, () => {
      s.finger.at(262, 400 - SCREEN);
      s.finger.to(s.glasses[2].x.x, 360 - SCREEN);
      s.finger.show(true);
    });
    const y = 360;
    d.at(1.1, () => {
      s.finger.press(true);
      s.grab(s.glasses[2].x.x, y);
    });
    d.during(1.2, 2, (p) => {
      if (s.held !== 2) return;
      const to = lerp(y, y + 46, easeInOut(p));
      s.finger.at(s.glasses[2].x.x, to - SCREEN);
      s.drag(to);
    });
    d.at(2.2, () => {
      s.finger.press(false);
      s.drop();
    });
    d.at(2.45, () => s.finger.show(false));
    tap(3.2, capAt(4).x, capAt(4).y + 8, () => s.toggle(4));
    tap(4.7, 186, 702, () => s.ask(), (on) => s.hold("ask", on));
    tap(12.7, 186, 702, () => s.drink(), (on) => s.hold("cheers", on));
    d.at(14, () => s.usual());
    [1, 5, 10, 10, DONE].forEach((key, i) => {
      const t = 14.95 + i * 0.4 + (key === DONE ? 0.3 : 0), [kx, ky] = keyAt(key);
      d.at(t - 0.36, () => {
        if (!i) s.finger.at(250, 640 - SCREEN);
        s.finger.to(kx + 4, ky + 4 - SCREEN);
        s.finger.show(true);
      });
      d.at(t, () => {
        s.finger.press(true);
        s.pad.hold(key);
      });
      d.at(t + 0.11, () => {
        s.finger.press(false);
        s.pad.let();
      });
      if (key === DONE) d.at(t + 0.4, () => s.finger.show(false));
    });
  },
  View: SplitView,
};
