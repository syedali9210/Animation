"use client";
import { useRef, type MouseEvent } from "react";
import { clamp, lerp, mixHex, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Demo, Piece, Script, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { AmountField, keypad, Pad } from "./amount";
import { AMBER, BLUE, GREEN, INK, NumberPad, RED, RING, Says, SOFT, SYSTEM } from "./appkit";
import { Later, Roll } from "./claykit";
import { Handset, SCREEN } from "./handset";
import { click, Finger, Icon, ICON, pct, useDrag } from "./kit";
import { ROOM } from "./phone";

/*
 * Groceries, in a hurry.
 *
 * There's one bar at the bottom, and it does all of it. It turns up with the first thing you add, it's how you open the cart,
 * then it's how you order, and then it tells you when it's coming. It never moves, so neither does your thumb.
 */

const GOODS = [
  { id: "avocados", name: "Avocados", unit: "2 pieces", price: 129 },
  { id: "oranges", name: "Oranges", unit: "4 pieces", price: 89 },
  { id: "eggs", name: "Brown eggs", unit: "6 pack", price: 75 },
  { id: "tomatoes", name: "Tomatoes", unit: "500 g", price: 38 },
  { id: "blueberries", name: "Blueberries", unit: "125 g", price: 179 },
  { id: "lemons", name: "Lemons", unit: "3 pieces", price: 30 },
] as const;
const AVOCADOS = 0, EGGS = 2, TOMATOES = 3, BERRIES = 4, LEMONS = 5;
/** What you could have instead of the eggs. */
const INSTEAD = { id: "whites", name: "White eggs", unit: "6 pack", price: 70 };
const DEAR = 149, FEE = 25, MOST = 10, HERE = "8:24";
const GRAY = "#4d5664", DEEP = "#0a48b8";

const TILE = { x: [16, 186], y: 128, w: 158, h: 118, pitch: 184 };
const PIC = { w: 139, h: 104 };
const BAR = { x: 16, y: 686, w: 328, h: 62 };
const ROW = 68, HEAD = 80, FOOT = 46, STRIP = 64;
/** The sheet, when it's not there. */
const OFF = 812;
const tile = (i: number) => ({ x: TILE.x[i % 2], y: TILE.y + Math.floor(i / 2) * TILE.pitch });
const keyAt = keypad(566, 52, [62, 180, 298]);
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const USUAL: Values = { case: "usual", flies: "first", flight: 0.52, hop: 44, free: 299, response: 0.4, damping: 0.86 };

type Kind = "usual" | "gone" | "few" | "price" | "slip" | "signal";
type State = "shop" | "sending" | "waiting" | "ordered";
/** What's already in there, if that's where it starts. */
const FULL: Partial<Record<Kind, [good: number, many: number][]>> = {
  gone: [[AVOCADOS, 1], [EGGS, 1], [TOMATOES, 2]],
  price: [[AVOCADOS, 2], [EGGS, 1]],
  slip: [[AVOCADOS, 2], [TOMATOES, 1], [LEMONS, 1]],
  signal: [[AVOCADOS, 2], [EGGS, 1]],
};

export class CartSim implements Sim {
  finger = new Finger(320, 200);
  cue?: (name: string, p?: number) => void;
  state: State = "shop";
  since = 0;
  t = 0;
  private quiet = 0;
  private soon = new Later();
  /** Goes up whenever something that was going to happen isn't any more. */
  private round = 0;

  /** How many of each you've got, and which you picked up first. */
  n = GOODS.map(() => 0);
  order: number[] = [];
  /** From the shelf to the bar. */
  fly = GOODS.map(() => new Tween(0));
  /** Which place in line it's in. */
  slot = GOODS.map(() => new Spring(0));
  on = GOODS.map(() => new Spring(0));
  open = GOODS.map(() => new Spring(0));
  /** The number's just changed, from above or from below. */
  kick = GOODS.map(() => new Spring(0));
  no = GOODS.map(() => new Spring(0));
  /** Somebody asked for more than there are. */
  capped = GOODS.map(() => false);
  /** How many there were, before you took them all out. You've got a few seconds to think about it. */
  out = GOODS.map(() => 0);
  private left = GOODS.map(() => 0);
  dim = GOODS.map(() => new Spring(1));

  sold = false;
  swapped = false;
  swap = new Spring(0);
  extra = new Spring(0);
  raised = false;
  online = true;

  /* The bar, and the sheet behind it. */
  bar = new Spring(0);
  bump = new Spring(0);
  push = new Spring(0);
  fill = new Spring(0);
  load = new Tween(0);
  green = new Spring(0);
  gray = new Spring(0);
  gap = new Spring(20);
  lead = new Spring(64);
  bag = new Spring(0);
  tick = new Tween(0);
  total = new Spring(0);
  title = new Says();
  note = new Says();
  sheet = new Spring(0);
  rows = new Spring(0);
  /** How long it's been up. */
  up = 0;
  private hold: { y: number; from: number; moved: boolean; taps: boolean } | null = null;
  private was = 0;
  private speed = 0;

  /* Typing how many. */
  editing = -1;
  typed = "";
  private fresh = true;
  keys = new Spring(0);
  lift = new Spring(0);
  pad = new Pad((key) => this.type(key), () => this.typed.length > 0);
  v = { ...USUAL };

  constructor(private given: Values) {
    Object.assign(this.v, given);
    this.clean();
    this.settle();
  }

  get kind() {
    return this.v.case as Kind;
  }
  get opened() {
    return this.sheet.target > 0.5;
  }
  get busy() {
    return this.quiet < 14 && (this.order.length > 0 || this.state !== "shop" || !!this.hold);
  }
  cancel() {
    this.push.target = 0;
    this.hold = null;
    this.pad.let();
  }
  private then(wait: number, fn: () => void) {
    const { round } = this;
    this.soon.in(wait, () => round === this.round && fn());
  }
  private go(state: State) {
    this.state = state;
    this.since = this.quiet = 0;
    this.round++;
  }

  /* What's on the shelf. */
  good(i: number) {
    return i === EGGS && this.swapped ? INSTEAD : GOODS[i];
  }
  price(i: number) {
    return i === AVOCADOS && this.raised ? DEAR : this.good(i).price;
  }
  most(i: number) {
    return this.kind === "few" && i === BERRIES ? 2 : MOST;
  }
  gone(i: number) {
    return i === EGGS && this.sold && !this.swapped;
  }
  has(i: number) {
    return this.order.includes(i);
  }
  cost(i: number) {
    return this.gone(i) ? 0 : this.n[i] * this.price(i);
  }
  get goods() {
    return this.order.reduce((sum, i) => sum + this.cost(i), 0);
  }
  /** What you still need, before they bring it for nothing. */
  get short() {
    return Math.max(0, this.v.free - this.goods);
  }
  get sum() {
    return this.goods && this.goods + (this.short ? FEE : 0);
  }
  /** Under its name, in the cart. */
  status(i: number): [text: string, color: string] {
    if (this.out[i]) return ["Taken out", SOFT];
    if (this.gone(i)) return ["Sold out", RED];
    if (this.capped[i]) return [this.most(i) < MOST ? `Only ${this.most(i)} left` : `${MOST} at most`, AMBER];
    if (this.raised && i === AVOCADOS) return [`Was ${rupees(GOODS[i].price)} each`, AMBER];
    return [this.good(i).unit, SOFT];
  }

  /** From the top. */
  clean() {
    this.go("shop");
    this.n.fill(0);
    this.out.fill(0);
    this.capped.fill(false);
    this.order = [];
    this.fly.forEach((f) => f.jump(0));
    this.on.forEach((o) => o.jump(0));
    this.sold = this.swapped = this.raised = false;
    this.swap.jump(0);
    this.extra.jump(0);
    this.bag.jump(0);
    this.online = this.kind !== "signal";
    this.sheet.target = 0;
    this.editing = -1;
    for (const [i, many] of FULL[this.kind] ?? []) {
      this.n[i] = many;
      this.slot[i].jump(this.order.push(i) - 1);
      this.fly[i].jump(1);
      this.on[i].jump(1);
    }
  }
  /** As if it had been like this all along. */
  private settle() {
    this.aim();
    for (const s of [...this.open, ...this.dim, this.bar, this.rows, this.gap, this.lead, this.fill, this.total]) s.jump(s.target);
  }

  /* In and out of the cart. */
  private line() {
    this.order.forEach((i, k) => (this.slot[i].target = k));
  }
  private change(i: number, by: number) {
    this.n[i] += by;
    if (!motion.reduced) this.kick[i].jump(Math.sign(by));
    this.kick[i].target = 0;
  }
  private refuse(i: number) {
    this.capped[i] = !this.gone(i);
    if (!motion.reduced) this.no[i].v = 190;
    this.cue?.("no");
  }
  add(i: number) {
    if (this.state === "ordered") this.clean();
    if (this.state !== "shop") return;
    this.quiet = 0;
    if (this.gone(i) || this.n[i] >= this.most(i)) return this.refuse(i);
    const first = !this.has(i);
    if (first) {
      if (this.fly[i].x < 0.01) this.slot[i].jump(this.order.length);
      this.order.push(i);
      this.line();
    }
    this.out[i] = 0;
    this.change(i, 1);
    if (this.v.flies === "every" && !this.opened) this.fly[i].jump(0);
    if (motion.reduced) this.fly[i].jump(1);
    else this.fly[i].go(1, this.v.flight, (t) => t);
    this.cue?.(first ? "pop" : "tick");
  }
  less(i: number) {
    if (this.state !== "shop" || !this.n[i]) return;
    this.quiet = 0;
    this.capped[i] = false;
    if (this.n[i] > 1) {
      this.change(i, -1);
      this.cue?.("tick");
    } else if (this.opened) this.takeOut(i);
    else this.drop(i);
  }
  /** Out, but not gone. */
  private takeOut(i: number) {
    this.out[i] = Math.max(1, this.n[i]);
    this.left[i] = 4.5;
    this.n[i] = 0;
    this.capped[i] = false;
    this.cue?.("off");
  }
  undo(i: number) {
    if (!this.out[i]) return;
    this.quiet = 0;
    this.n[i] = this.out[i];
    this.out[i] = 0;
    this.cue?.("undo");
  }
  drop(i: number) {
    this.quiet = 0;
    this.n[i] = this.out[i] = 0;
    this.order = this.order.filter((o) => o !== i);
    this.line();
    if (!this.opened) {
      if (motion.reduced) this.fly[i].jump(0);
      else this.fly[i].go(0, this.v.flight * 0.8, (t) => t);
    }
    if (!this.order.length) this.show(false);
    this.cue?.("off");
  }
  /** The white ones, then. */
  take() {
    if (!this.gone(EGGS)) return;
    this.quiet = 0;
    this.swapped = true;
    this.cue?.("pop");
  }

  /* How many, if you'd rather type it. */
  edit(i: number) {
    if (this.state !== "shop" || !this.n[i] || this.gone(i)) return;
    this.quiet = 0;
    this.editing = i;
    this.typed = String(this.n[i]);
    this.fresh = true;
    this.cue?.("tap");
  }
  private type(key: string) {
    const i = this.editing;
    if (i < 0 || key === ".") return;
    this.quiet = 0;
    this.typed = key === "back" ? (this.fresh ? "" : this.typed.slice(0, -1)) : (this.fresh ? "" : this.typed) + key;
    this.fresh = this.capped[i] = false;
    this.typed = this.typed.replace(/^0+(?=\d)/, "");
    const many = Number(this.typed);
    if (many > this.most(i)) {
      this.typed = String(this.most(i));
      this.fresh = true;
      this.refuse(i);
    }
    if (many) this.n[i] = Math.min(many, this.most(i));
  }
  fill_(text: string) {
    for (const ch of text.replace(/\D/g, "").slice(0, 3)) this.type(ch);
  }
  commit() {
    const i = this.editing;
    if (i < 0) return;
    this.editing = -1;
    this.quiet = 0;
    if (this.typed === "0") this.takeOut(i);
  }

  /* The bar. */
  show(on: boolean) {
    this.quiet = 0;
    this.commit();
    if (on === this.opened) return;
    if (on && !this.order.length) return;
    this.up = 0;
    this.sheet.target = on ? 1 : 0;
    this.cue?.(on ? "open" : "shut");
    // It was never really there.
    if (!on) for (const i of GOODS.keys()) if (this.out[i]) this.drop(i);
  }
  act() {
    this.quiet = 0;
    if (this.state === "ordered") return this.clean();
    if (this.state === "sending") return;
    if (this.state === "waiting") {
      this.go("shop");
      return this.cue?.("tap");
    }
    if (!this.opened) return this.show(true);
    // It's where the bar just was, so it ignores the second half of a double tap.
    if (this.up > 0.45) this.place();
  }
  private place() {
    if (!this.sum) return;
    this.commit();
    for (const i of GOODS.keys()) if (this.out[i]) this.drop(i);
    this.cue?.("tap");
    if (!this.online) {
      this.go("waiting");
      return this.then(3.4, () => {
        this.online = true;
        this.send();
      });
    }
    this.send();
  }
  private send() {
    this.go("sending");
    this.load.jump(0.04);
    this.load.go(0.92, 1.5);
    this.then(1.15, () => {
      if (this.kind !== "price" || this.raised || !this.n[AVOCADOS]) return this.done();
      // It's not what you said yes to, so it's not a yes.
      this.raised = true;
      this.go("shop");
      this.cue?.("no");
    });
  }
  private done() {
    this.go("ordered");
    this.sheet.target = 0;
    this.load.go(1, 0.2);
    this.tick.jump(0);
    this.cue?.("done");
    this.then(0.34, () => {
      this.n.fill(0);
      this.bag.target = 1;
      this.tick.go(1, 0.34);
    });
  }
  grab(y: number, taps: boolean) {
    this.quiet = 0;
    this.hold = { y, from: this.sheet.x, moved: false, taps };
    this.was = this.sheet.x;
    this.speed = 0;
    if (taps) this.push.target = 1;
  }
  drag(y: number) {
    const { hold } = this;
    if (!hold) return;
    const by = hold.y - y;
    if (!hold.moved && Math.abs(by) < 7) return;
    if (!hold.moved) {
      // From here, so it doesn't jump.
      hold.moved = true;
      hold.y = y;
      hold.from = this.sheet.x;
      this.push.target = 0;
      this.commit();
    }
    if (this.state !== "shop" || !this.order.length) return;
    const p = hold.from + (hold.y - y) / (OFF - this.rest);
    this.sheet.x = p > 1 ? 1 + (p - 1) / (1 + (p - 1) * 9) : Math.max(0, p);
  }
  release() {
    const { hold } = this;
    this.push.target = 0;
    this.hold = null;
    if (!hold) return;
    if (!hold.moved) return hold.taps ? this.act() : undefined;
    if (this.state !== "shop" || !this.order.length) return;
    this.sheet.v = clamp(this.speed, -9, 9);
    const to = this.sheet.x + this.sheet.v * 0.14 > 0.5;
    if (to !== this.opened) this.cue?.(to ? "open" : "shut");
    this.up = 0;
    this.sheet.target = to ? 1 : 0;
    if (!to) for (const i of GOODS.keys()) if (this.out[i]) this.drop(i);
  }

  /* Where everything is. */
  /** Where the top of the sheet comes to rest. */
  get rest() {
    return BAR.y - FOOT - this.rows.x - HEAD;
  }
  get top() {
    return lerp(OFF, this.rest, this.sheet.x) - this.lift.x;
  }
  /** How far down the list it is. */
  down(i: number) {
    return HEAD + this.slot[i].x * ROW + this.extra.x * clamp(this.slot[i].x - this.slot[EGGS].x, 0, 1);
  }
  private aim() {
    const { state: s } = this, many = this.order.length, done = s === "ordered";
    GOODS.forEach((_, i) => {
      this.open[i].target = this.n[i] && !this.gone(i) ? 1 : 0;
      this.on[i].target = this.has(i) ? 1 : 0;
      this.dim[i].target = this.out[i] || this.gone(i) ? 0.35 : 1;
    });
    this.bar.target = many || done ? 1 : 0;
    this.gap.target = many > 1 ? Math.min(20, 38 / (many - 1)) : 20;
    this.lead.target = done ? 64 : this.opened ? 24 : 62 + Math.max(0, many - 1) * this.gap.target;
    this.fill.target = this.opened || done || !this.v.free ? 1 : clamp(this.goods / this.v.free, 0, 1);
    this.rows.target = many * ROW + (this.has(EGGS) && this.gone(EGGS) ? STRIP : 0);
    this.total.target = this.sum || this.total.target;
    this.title.set(done ? "Ordered" : s === "sending" ? "Placing your order" : s === "waiting" ? "Waiting for signal" : this.opened ? "Place order" : "View cart");
    this.note.set(
      done ? `Here by ${HERE}`
      : s === "sending" ? `Here by ${HERE}`
      : s === "waiting" ? "Tap to cancel"
      : this.opened && this.raised ? `${rupees(this.n[AVOCADOS] * (DEAR - GOODS[AVOCADOS].price))} more than before`
      : !this.online ? (this.opened ? "Goes when you’re back online" : "No signal, but it’s safe")
      : this.opened ? `Here by ${HERE}, pay at the door`
      : this.short ? `${rupees(this.short)} more for free delivery` : "Free delivery",
    );
  }

  step(dt: number) {
    const v = Object.assign(this.v, this.given), { state: s } = this;
    this.finger.step(dt);
    this.t += dt;
    this.since += dt;
    this.up += dt;
    this.quiet = this.hold || this.pad.down ? 0 : this.quiet + dt;
    this.soon.step(dt);
    if (s === "ordered" && this.since > 7) this.clean();
    // It went while you were looking at it.
    if (this.kind === "gone" && this.opened && !this.sold && this.has(EGGS) && this.up > 1.1) {
      this.sold = true;
      this.editing = -1;
      this.cue?.("off");
    }
    GOODS.forEach((_, i) => {
      if (this.out[i] && (this.left[i] -= dt) <= 0) this.drop(i);
      const was = this.fly[i].x;
      this.fly[i].step(dt);
      if (was < 1 && this.fly[i].x >= 1 && !motion.reduced) this.bump.v = 5;
    });
    this.aim();

    const r = v.response, d = v.damping;
    GOODS.forEach((_, i) => {
      this.slot[i].step(dt, r * 0.85, 1);
      this.on[i].step(dt, 0.22, 1);
      this.open[i].step(dt, r * 0.8, d);
      this.kick[i].step(dt, 0.22, 1);
      this.no[i].step(dt, 0.16, 0.26);
      this.dim[i].step(dt, 0.2, 1);
    });
    if (this.hold?.moved) {
      this.speed = lerp(this.speed, (this.sheet.x - this.was) / Math.max(dt, 1e-4), Math.min(1, dt * 18));
      this.was = this.sheet.x;
    } else this.sheet.step(dt, this.opened ? r * 1.05 : r * 0.9, this.opened ? d : 1);
    this.rows.step(dt, r * 0.85, 1);
    this.bar.step(dt, r * 1.05, this.bar.target ? d : 1);
    this.bump.step(dt, 0.24, 0.5);
    this.push.step(dt, 0.16, 1);
    this.fill.step(dt, 0.5, 1);
    this.load.step(dt);
    this.gap.step(dt, r, 1);
    this.lead.step(dt, r * 0.9, 1);
    this.bag.step(dt, 0.34, 1);
    this.tick.step(dt);
    this.total.step(dt, 0.45, 1);
    this.green.target = s === "ordered" ? 1 : 0;
    this.green.step(dt, 0.3, 1);
    this.gray.target = s === "waiting" ? 1 : 0;
    this.gray.step(dt, 0.25, 1);
    this.swap.target = this.swapped ? 1 : 0;
    this.swap.step(dt, 0.36, 0.9);
    this.extra.target = this.has(EGGS) && this.gone(EGGS) ? STRIP : 0;
    this.extra.step(dt, r * 0.85, 1);
    this.keys.target = this.editing >= 0 ? 1 : 0;
    this.keys.step(dt, 0.36, 1);
    // Out of the way of the keys.
    this.lift.target = this.editing < 0 ? 0 : Math.max(0, this.rest + this.down(this.editing) + ROW + 14 - 488);
    this.lift.step(dt, 0.36, 1);
    for (const w of [this.title, this.note]) w.step(dt);
    this.pad.step(dt);
  }
}

const MINUS = "M6 12h12";
const photo = "pointer-events-none max-w-none select-none";

export function CartView({ stage }: { stage: Stage<CartSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  const write = (name: string, text: string) => {
    const e = el.current[name]!;
    if (e.textContent !== text) e.textContent = text;
  };
  const label = (name: string, text: string) => {
    const e = el.current[name]!;
    if (e.ariaLabel !== text) e.ariaLabel = text;
  };
  const show = (name: string, p: number) => {
    const { style } = el.current[name]!;
    style.opacity = String(p);
    style.visibility = p > 0.004 ? "" : "hidden";
  };
  /** Pulls the cart up and down. On the bar, not moving is pressing it. */
  const pulls = (taps: boolean) => ({
    down: (_: number, y: number) => stage.sim.grab(y, taps),
    move: (_: number, y: number) => stage.sim.drag(y),
    up: () => stage.sim.release(),
  });
  const bar = useDrag(stage, pulls(true)), head = useDrag(stage, pulls(false));

  const paint = () => {
    const { sim } = stage, e = el.current as Record<string, HTMLElement>, { state } = sim;
    const p = sim.sheet.x, p1 = clamp(p, 0, 1), top = sim.top, off = (1 - sim.bar.x) * 130;

    /* The shelf. */
    write("where", sim.online ? "To 12 Rose Lane" : "No signal, but you can still shop");
    GOODS.forEach((_, i) => {
      const g = sim.good(i), n = sim.n[i], many = clamp(sim.open[i].x, 0, 1.12), out = sim.gone(i), full = n >= sim.most(i);
      write(`name${i}`, g.name);
      write(`price${i}`, rupees(sim.price(i)));
      e[`pill${i}`].style.transform = `translateX(${sim.opened ? 0 : sim.no[i].x}px)`;
      e[`face${i}`].style.width = `${lerp(36, 112, many)}px`;
      e[`face${i}`].style.background = mixHex("#ffffff", BLUE, clamp(many * 1.8, 0, 1));
      e[`pill${i}`].style.color = many > 0.28 ? "#fff" : out ? "#8a93a0" : BLUE;
      show(`less${i}`, norm(many, 0.45, 0.95));
      show(`many${i}`, norm(many, 0.3, 0.8));
      if (n) write(`many${i}`, String(n));
      e[`many${i}`].style.transform = `translateY(${sim.kick[i].x * 9}px)`;
      e[`more${i}`].style.opacity = full && n ? "0.45" : "1";
      label(`more${i}`, n ? `One more: ${g.name}, ${n} in your cart` : `Add ${g.name}, ${rupees(sim.price(i))}`);
      e[`less${i}`].inert = !n || out;
      e[`shelf${i}`].style.opacity = out ? "0.4" : "1";
      const tag = out ? "Sold out" : sim.kind === "few" && i === BERRIES ? "Only 2 left" : "";
      e[`tag${i}`].style.display = tag ? "" : "none";
      if (tag) write(`tag${i}`, tag);
    });
    e.white.style.opacity = String(clamp(sim.swap.x, 0, 1));
    e.brown.style.opacity = String(1 - clamp(sim.swap.x, 0, 1));
    e.shop.inert = sim.opened || state === "sending" || state === "waiting";
    e.shade.style.opacity = String(p1 * 0.42);
    e.shade.style.visibility = p1 > 0.004 ? "" : "hidden";

    /* The cart. */
    e.sheet.style.transform = `translateY(${top}px)`;
    e.sheet.style.visibility = p > 0.004 ? "" : "hidden";
    e.sheet.inert = !sim.opened || state !== "shop";
    GOODS.forEach((_, i) => {
      const on = clamp(sim.on[i].x, 0, 1) * norm(p, 0.45, 0.95), g = sim.good(i), out = sim.out[i] > 0, gone = sim.gone(i), n = sim.n[i], mine = sim.editing === i;
      show(`row${i}`, on);
      if (on < 0.004) return;
      e[`row${i}`].inert = !sim.has(i);
      e[`row${i}`].style.transform = `translateY(${sim.down(i)}px)`;
      write(`called${i}`, g.name);
      const [text, color] = sim.status(i);
      write(`status${i}`, text);
      e[`status${i}`].style.color = color;
      e[`called${i}`].style.opacity = out || gone ? "0.55" : "1";
      const plain = !out && !gone;
      e[`stepper${i}`].style.visibility = plain ? "" : "hidden";
      e[`other${i}`].style.visibility = plain ? "hidden" : "";
      write(`other${i}`, out ? "Undo" : "Remove");
      label(`other${i}`, out ? `Put ${g.name} back` : `Remove ${g.name}`);
      e[`stepper${i}`].style.transform = `translateX(${sim.opened ? sim.no[i].x : 0}px)`;
      const typed = mine ? sim.typed : String(n || sim.out[i]);
      write(`count${i}`, typed);
      e[`count${i}`].style.transform = mine ? "" : `translateY(${sim.kick[i].x * 8}px)`;
      e[`well${i}`].style.opacity = mine ? "1" : "0";
      e[`caret${i}`].style.opacity = mine && (motion.reduced || sim.t % 1 < 0.55) ? "1" : "0";
      e[`plus${i}`].style.opacity = n >= sim.most(i) ? "0.3" : "1";
      write(`sum${i}`, plain ? rupees(n * sim.price(i)) : "");
    });
    const strip = norm(sim.extra.x / STRIP, 0.4, 1) * norm(p, 0.6, 1);
    show("strip", strip);
    e.strip.inert = !sim.gone(EGGS);
    e.strip.style.transform = `translateY(${sim.down(EGGS) + ROW - 4}px)`;
    const short = sim.short;
    e.bill.style.transform = `translateY(${HEAD + sim.rows.x + 8}px)`;
    e.bill.style.opacity = String(norm(p, 0.82, 1));
    write("short", short ? `${rupees(short)} more and it’s free` : "");
    write("fee", short ? rupees(FEE) : "Free");
    e.fee.style.color = short ? INK : GREEN;

    /* The bar. */
    const { x: green } = sim.green, { x: gray } = sim.gray, done = state === "ordered";
    const tint = (c: string) => mixHex(mixHex(c, GRAY, clamp(gray, 0, 1)), GREEN, clamp(green, 0, 1));
    e.bar.style.transform = `translateY(${off}px) scale(${(1 + sim.bump.x * 0.05) * (1 - sim.push.x * 0.025)})`;
    e.bar.style.background = tint(DEEP);
    e.bar.style.visibility = sim.bar.x > 0.004 ? "" : "hidden";
    e.bar.inert = !sim.bar.target;
    e.fill.style.background = tint(BLUE);
    e.fill.style.transform = `translateX(${((state === "sending" ? sim.load.x : sim.fill.x) - 1) * 100}%)`;
    e.words.style.transform = `translateX(${sim.lead.x}px)`;
    for (const [name, w] of [["title", sim.title], ["note", sim.note]] as const) {
      const q = clamp(w.p.x, 0, 1);
      write(`${name}Now`, w.now);
      write(`${name}Was`, w.was);
      e[`${name}Now`].style.opacity = String(norm(q, 0.35, 1));
      e[`${name}Now`].style.transform = `translateY(${(1 - q) * 8}px)`;
      e[`${name}Was`].style.opacity = String(1 - norm(q, 0, 0.45));
      e[`${name}Was`].style.transform = `translateY(${q * -8}px)`;
    }
    show("total", 1 - norm(green, 0, 0.4));
    show("ok", norm(green, 0.6, 1));
    label("bar", done ? `Ordered. Here by ${HERE}. Done` : state === "waiting" ? "Waiting for signal. Cancel" : `${sim.title.now}, ${rupees(sim.sum)}. ${sim.note.now}`);

    /* What's in it: on the shelf, in the bar, or in the list. */
    const bag = clamp(sim.bag.x, 0, 1), rest = sim.rest + Math.min(0, top - sim.rest);
    GOODS.forEach((_, i) => {
      const f = clamp(sim.fly[i].x, 0, 1), here = f > 0.002 && f < 1 ? 1 : f < 0.5 ? 0 : clamp(sim.on[i].x, 0, 1), o = here * (1 - norm(bag, 0.4, 0.9));
      show(`it${i}`, o);
      if (o < 0.004) return;
      const t = tile(i), x0 = t.x + TILE.w / 2, y0 = t.y + TILE.h / 2 - 2;
      const x1 = lerp(BAR.x + 31 + sim.slot[i].x * sim.gap.x * (1 - bag), 40, p1), y1 = lerp(BAR.y + off + 31, rest + sim.down(i) + ROW / 2, p1);
      // Thrown, so it goes across at one speed and comes down faster and faster.
      const across = lerp(f, f * f * (3 - 2 * f), 0.4), fall = f * f, small = f ** 1.3;
      e[`it${i}`].style.transform = `translate(${lerp(x0, x1, across)}px, ${lerp(y0, y1, fall) - sim.v.hop * 4 * f * (1 - f)}px)`;
      e[`it${i}`].style.zIndex = String(20 + Math.round(sim.slot[i].x));
      e[`pic${i}`].style.transform = `translate(-50%, -50%) scale(${lerp(1, lerp(33, 43, p1) / PIC.w, small)})`;
      e[`pic${i}`].style.opacity = String(lerp(1, sim.dim[i].x, p1));
      const size = lerp(38, 48, p1);
      const disc = e[`disc${i}`];
      disc.style.width = disc.style.height = `${size}px`;
      disc.style.margin = `${-size / 2}px`;
      disc.style.borderRadius = `${lerp(19, 14, p1)}px`;
      disc.style.background = mixHex("#ffffff", "#f4f5f7", p1);
      disc.style.boxShadow = p1 < 0.5 && f >= 1 ? `0 0 0 1.5px ${BLUE}` : "";
      disc.style.opacity = String(norm(f, 0.72, 1));
      disc.style.transform = `scale(${lerp(0.5, 1, norm(f, 0.72, 1))})`;
    });
    e.white2.style.opacity = String(clamp(sim.swap.x, 0, 1));
    e.brown2.style.opacity = String(1 - clamp(sim.swap.x, 0, 1));
    show("check", norm(bag, 0.45, 0.8));
    e.check.style.transform = `translateY(${off}px) scale(${lerp(0.6, 1, bag)})`;
    e.tick.style.strokeDashoffset = String(26 * (1 - sim.tick.x));

    /* The keys. */
    const keys = sim.keys.x;
    e.keys.style.transform = `translateY(${(1 - keys) * 300}px)`;
    e.keys.style.visibility = keys > 0.01 ? "" : "hidden";
    e.keys.inert = sim.editing < 0;
    if (sim.editing >= 0) write("ask", sim.good(sim.editing).name);

    const last = sim.order.at(-1);
    if (stage.mode === "live") write("news", done ? `Ordered. Here by ${HERE}.` : sim.gone(EGGS) && sim.has(EGGS) ? "The brown eggs have sold out. You won’t pay for them. You could have white eggs instead." : state === "shop" && last !== undefined ? `${sim.order.length} in your cart, ${rupees(sim.sum)}. ${sim.note.now}` : sim.title.now);
  };

  /** For a keyboard, which can't drag. */
  const enter = (fn: () => void) => (e: MouseEvent) => {
    if (e.detail) return;
    stage.takeOver();
    fn();
  };
  const round = `${RING} absolute grid size-[44px] touch-manipulation place-items-center rounded-full outline-offset-[-5px]! transition-transform duration-100 active:scale-90`;
  return (
    <Handset stage={stage} paint={paint} crowd={() => (stage.sim.online ? 0 : 1)}>
      <div className="absolute inset-0 overflow-hidden bg-white text-[#0d1117]" style={{ fontFamily: SYSTEM }}>
        <p ref={at("news")} role="status" className="sr-only" />

        <div ref={at("shop")}>
          <p className="absolute left-[16px] top-[58px] text-[24px] font-bold leading-[30px] tracking-[-0.02em]">Groceries in 8 minutes</p>
          <p ref={at("where")} className="absolute left-[16px] top-[90px] text-[15px] leading-[20px] text-[#5b6472]" />
          {GOODS.map((g, i) => (
            <div key={g.id} className="absolute" style={{ left: tile(i).x, top: tile(i).y, width: TILE.w }}>
              <div className="relative rounded-[18px] bg-[#f4f5f7]" style={{ height: TILE.h }}>
                <div ref={at(`shelf${i}`)} className="absolute transition-opacity duration-200" style={{ left: (TILE.w - PIC.w) / 2, top: (TILE.h - PIC.h) / 2 - 2 }}>
                  <img ref={i === EGGS ? at("brown") : undefined} src={`/goods/${g.id}.webp`} alt="" width={PIC.w} height={PIC.h} draggable={false} className={photo} />
                  {i === EGGS && <img ref={at("white")} src={`/goods/${INSTEAD.id}.webp`} alt="" width={PIC.w} height={PIC.h} draggable={false} className={`${photo} absolute left-0 top-0 opacity-0`} />}
                </div>
                <span ref={at(`tag${i}`)} className="absolute left-[8px] top-[8px] rounded-full bg-white px-[8px] text-[12px] font-semibold leading-[22px] text-[#95590a]" />
                <div ref={at(`pill${i}`)} className="absolute bottom-[8px] right-[8px] h-[36px] w-[112px]">
                  <span ref={at(`face${i}`)} aria-hidden className="absolute right-0 top-0 h-[36px] rounded-full shadow-[0_0_0_0.5px_#0d11171a,0_2px_8px_-2px_#10182833]" />
                  <button ref={at(`less${i}`)} type="button" data-sound="none" aria-label={`One less: ${g.name}`} onClick={click(stage, () => stage.sim.less(i))} className={`${round} right-[72px] top-[-4px]`}><Icon d={MINUS} size={19} width={2.3} /></button>
                  <span ref={at(`many${i}`)} aria-hidden className="pointer-events-none absolute right-[36px] top-[7px] w-[40px] text-center text-[16px] font-semibold leading-[22px] tabular-nums" />
                  <button ref={at(`more${i}`)} type="button" data-sound="none" onClick={click(stage, () => stage.sim.add(i))} className={`${round} right-[-4px] top-[-4px]`}><Icon d={ICON.plus} size={19} width={2.3} /></button>
                </div>
              </div>
              <p ref={at(`name${i}`)} className="pt-[7px] text-[15px] font-medium leading-[20px]" />
              <p className="text-[15px] leading-[20px]"><span ref={at(`price${i}`)} className="pr-[6px] font-semibold tabular-nums" /><span className="text-[13px] text-[#5b6472]">{g.unit}</span></p>
            </div>
          ))}
        </div>
        <div ref={at("shade")} aria-hidden onClick={click(stage, () => stage.sim.show(false))} className="absolute inset-0 bg-[#0d1117]" />

        <div ref={at("sheet")} role="dialog" aria-label="Your cart" className="absolute inset-x-0 top-0 h-[860px] rounded-t-[32px] bg-white shadow-[0_-10px_40px_-10px_#10182840]">
          <div {...head} className="absolute inset-x-0 top-0 touch-none" style={{ height: HEAD }}>
            <span aria-hidden className="absolute left-1/2 top-[8px] h-[5px] w-[36px] -translate-x-1/2 rounded-full bg-[#0d1117]/15" />
            <p className="absolute left-[16px] top-[27px] text-[24px] font-bold leading-[30px] tracking-[-0.02em]">Your cart</p>
          </div>
          <button type="button" data-sound="none" aria-label="Close the cart" onClick={click(stage, () => stage.sim.show(false))} className={`${RING} absolute right-[10px] top-[20px] grid size-[44px] touch-manipulation place-items-center rounded-full outline-offset-[-5px]!`}><span className="grid size-[32px] place-items-center rounded-full bg-[#f0f2f5] text-[#5b6472]"><Icon d="M6.5 6.5l11 11M17.5 6.5l-11 11" size={17} width={2.4} /></span></button>
          {GOODS.map((g, i) => (
            <div key={g.id} ref={at(`row${i}`)} className="absolute inset-x-0 top-0" style={{ height: ROW }}>
              <p ref={at(`called${i}`)} className="absolute left-[76px] top-[14px] text-[16px] font-medium leading-[20px]" />
              <p ref={at(`status${i}`)} className="absolute left-[76px] top-[35px] whitespace-nowrap text-[13px] leading-[18px]" />
              <div ref={at(`stepper${i}`)} className="absolute left-[178px] top-[14px] h-[40px] w-[104px] rounded-full bg-[#f0f2f5]">
                <button type="button" data-sound="none" aria-label={`One less: ${g.name}`} onClick={click(stage, () => stage.sim.less(i))} className={`${round} left-[-4px] top-[-2px]`}><Icon d={MINUS} size={18} width={2.2} /></button>
                <span ref={at(`well${i}`)} aria-hidden className="absolute left-[34px] top-[4px] h-[32px] w-[36px] rounded-[10px] bg-white shadow-[inset_0_0_0_2px_#0a66ff]" />
                <span aria-hidden className="pointer-events-none absolute left-[34px] top-[9px] flex w-[36px] items-center justify-center text-[16px] font-semibold leading-[22px] tabular-nums"><span ref={at(`count${i}`)} /><i ref={at(`caret${i}`)} className="ml-[1px] h-[18px] w-[2px] rounded-full bg-[#0a66ff]" /></span>
                <AmountField
                  stage={stage} read={() => ({ text: stage.sim.editing === i ? stage.sim.typed : String(stage.sim.n[i]) })} pad={() => stage.sim.pad} free={() => stage.sim.editing === i}
                  paste={(text) => stage.sim.fill_(text)} open={() => stage.sim.edit(i)} done={() => stage.sim.commit()} label={`How many: ${g.name}`} className={`${RING} left-[34px] top-[4px] h-[32px] w-[36px] rounded-[10px] outline-offset-[-2px]!`}
                />
                <button ref={at(`plus${i}`)} type="button" data-sound="none" aria-label={`One more: ${g.name}`} onClick={click(stage, () => stage.sim.add(i))} className={`${round} right-[-4px] top-[-2px]`}><Icon d={ICON.plus} size={18} width={2.2} /></button>
              </div>
              <button ref={at(`other${i}`)} type="button" data-sound="none" onClick={click(stage, () => (stage.sim.out[i] ? stage.sim.undo(i) : stage.sim.drop(i)))} className={`${RING} absolute right-[16px] top-[13px] h-[42px] touch-manipulation rounded-full bg-[#f0f2f5] px-[16px] text-[15px] font-semibold active:bg-[#e1e4e9]`} />
              <span ref={at(`sum${i}`)} className="absolute right-[16px] top-[24px] text-[16px] font-semibold leading-[20px] tabular-nums" />
            </div>
          ))}
          <div ref={at("strip")} className="absolute left-[16px] top-0 h-[58px] w-[328px] rounded-[16px] bg-[#f4f5f7]">
            <img src={`/goods/${INSTEAD.id}.webp`} alt="" width={47} height={35} draggable={false} className={`${photo} absolute left-[8px] top-[11px]`} />
            <p className="absolute left-[62px] top-[10px] text-[13px] leading-[19px] text-[#5b6472]"><span className="block text-[15px] font-medium text-[#0d1117]">{INSTEAD.name}</span>{INSTEAD.unit}, {rupees(INSTEAD.price)}</p>
            <button type="button" data-sound="none" aria-label={`Have ${INSTEAD.name} instead`} onClick={click(stage, () => stage.sim.take())} className={`${RING} absolute right-[8px] top-[7px] h-[44px] touch-manipulation rounded-full bg-[#0a66ff] px-[18px] text-[15px] font-semibold text-white`}>Swap</button>
          </div>
          <p ref={at("bill")} className="absolute inset-x-[16px] top-0 flex items-baseline border-t border-[#0d1117]/8 pt-[8px] text-[15px] leading-[20px]">Delivery<span ref={at("short")} className="pl-[8px] text-[13px] text-[#5b6472]" /><span ref={at("fee")} className="ml-auto font-semibold tabular-nums" /></p>
        </div>

        <button
          ref={at("bar")} type="button" data-sound="none" {...bar} onClick={enter(() => stage.sim.act())}
          className={`${RING} absolute touch-none overflow-hidden rounded-full text-left text-white shadow-[0_10px_24px_-8px_#0d111766] outline-offset-2!`}
          style={{ left: BAR.x, top: BAR.y, width: BAR.w, height: BAR.h }}
        >
          <span ref={at("fill")} aria-hidden className="absolute inset-0" />
          <span ref={at("words")} aria-hidden className="absolute left-0 top-0">
            {(["title", "note"] as const).flatMap((name) => ["Now", "Was"].map((when) => <span key={name + when} ref={at(name + when)} className={`absolute left-0 whitespace-nowrap ${name === "title" ? "top-[10px] text-[17px] font-semibold leading-[22px]" : "top-[33px] text-[13px] leading-[18px]"}`} />))}
          </span>
          <span ref={at("total")} aria-hidden className="absolute right-[24px] top-[22px] flex text-[18px] font-semibold leading-[18px]">₹<Roll stage={stage} read={() => stage.sim.total.x} /></span>
          <span ref={at("ok")} aria-hidden className="absolute right-[24px] top-[20px] text-[16px] font-semibold leading-[22px]">Done</span>
        </button>

        {GOODS.map((g, i) => (
          <div key={g.id} ref={at(`it${i}`)} aria-hidden className="pointer-events-none absolute left-0 top-0">
            <span ref={at(`disc${i}`)} className="absolute" />
            <span ref={at(`pic${i}`)} className="absolute block" style={{ width: PIC.w, height: PIC.h }}>
              <img ref={i === EGGS ? at("brown2") : undefined} src={`/goods/${g.id}.webp`} alt="" width={PIC.w} height={PIC.h} draggable={false} className={photo} />
              {i === EGGS && <img ref={at("white2")} src={`/goods/${INSTEAD.id}.webp`} alt="" width={PIC.w} height={PIC.h} draggable={false} className={`${photo} absolute left-0 top-0 opacity-0`} />}
            </span>
          </div>
        ))}
        <span ref={at("check")} aria-hidden className="pointer-events-none absolute grid size-[38px] place-items-center rounded-full bg-white text-[#0e8345]" style={{ left: BAR.x + 12, top: BAR.y + 12 }}>
          <svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path ref={at("tick")} d={ICON.check} strokeDasharray="26" /></svg>
        </span>

        <div ref={at("keys")} className="absolute inset-x-0 top-[488px] z-40 h-[300px] bg-[#e1e4e9]">
          <p className="absolute left-[16px] top-[13px] text-[15px] leading-[22px] text-[#5b6472]">How many: <span ref={at("ask")} className="text-[#0d1117]" /></p>
          <button type="button" data-sound="none" onClick={click(stage, () => stage.sim.commit())} className={`${RING} absolute right-[6px] top-[2px] h-[44px] touch-manipulation rounded-[12px] px-[12px] text-[17px] font-semibold text-[#0a55d6] outline-offset-[-3px]!`}>Done</button>
          <div className="absolute inset-x-0" style={{ top: -488 }}><NumberPad stage={stage} pad={() => stage.sim.pad} at={keyAt} /></div>
        </div>
      </div>
    </Handset>
  );
}

/** A finger, for the script to point with. */
const hand = (d: Demo, s: CartSim) => ({
  tap(t: number, x: number, y: number, act: () => void, down: (on: boolean) => void = () => {}) {
    d.at(t - 0.5, () => {
      if (s.finger.o.x < 0.1) s.finger.at(x + 50, y + 70 - SCREEN);
      s.finger.to(x, y - SCREEN);
      s.finger.show(true);
    });
    d.at(t, () => {
      s.finger.press(true);
      down(true);
    });
    d.at(t + 0.12, () => {
      s.finger.press(false);
      down(false);
      act();
    });
    d.at(t + 0.5, () => s.finger.show(false));
  },
  /** Off the shelf. */
  add(t: number, i: number) {
    this.tap(t, tile(i).x + 134, tile(i).y + 94, () => s.add(i));
  },
  /** And again, without going anywhere. */
  more(t: number, i: number) {
    d.at(t - 0.12, () => s.finger.show(true));
    d.at(t, () => s.finger.press(true));
    d.at(t + 0.1, () => {
      s.finger.press(false);
      s.add(i);
    });
    d.at(t + 0.5, () => s.finger.show(false));
  },
  bar(t: number) {
    this.tap(t, 214, 718, () => s.act(), (on) => (s.push.target = on ? 1 : 0));
  },
  /** Something in the list. It isn't always as long. */
  row(t: number, i: number, x: number, act: () => void, dy = 34) {
    d.at(t - 0.5, () => {
      const y = s.rest + s.down(i) + dy;
      s.finger.at(x + 30, y + 60 - SCREEN);
      s.finger.to(x, y - SCREEN);
      s.finger.show(true);
    });
    d.at(t, () => s.finger.press(true));
    d.at(t + 0.12, () => {
      s.finger.press(false);
      act();
    });
    d.at(t + 0.5, () => s.finger.show(false));
  },
  key(t: number, key: number) {
    const [x, y] = keyAt(key);
    this.tap(t, x + 4, y + 4, () => s.pad.let(), (on) => on && s.pad.hold(key));
  },
});

const script = (duration: number, marks: Script["marks"], poster: number, run: (h: ReturnType<typeof hand>, s: CartSim) => void): Script<CartSim> => ({
  duration, marks, poster,
  demo(d, s) {
    d.at(0.02, () => s.clean());
    run(hand(d, s), s);
  },
});

export const cart: Piece<CartSim> = {
  id: "cart",
  ...script(11.6, [[0.9, "Add one"], [2, "And another"], [3.3, "Free delivery"], [5.9, "Open the cart"], [7.8, "Place order"], [9.2, "Ordered"]], 4.5, (h) => {
    h.add(0.9, AVOCADOS);
    h.more(2, AVOCADOS);
    h.add(3.3, EGGS);
    h.add(4.4, TOMATOES);
    h.bar(5.9);
    h.bar(7.8);
  }),
  cases: {
    gone: script(11.2, [[0.9, "Open the cart"], [2.2, "Sold out"], [4.4, "Swap them"], [6.8, "Place order"], [8.2, "Ordered"]], 3.4, (h, s) => {
      h.bar(0.9);
      h.row(4.4, EGGS, 306, () => s.take(), ROW + 25);
      h.bar(6.8);
    }),
    few: script(13.2, [[0.9, "Add two"], [2.6, "No more"], [4.2, "Open the cart"], [5.8, "Ask for five"], [7.2, "Two"], [9, "Place order"], [10.4, "Ordered"]], 2.95, (h, s) => {
      h.add(0.9, BERRIES);
      h.more(1.7, BERRIES);
      h.more(2.6, BERRIES);
      h.bar(4.2);
      h.row(5.6, BERRIES, 230, () => s.edit(BERRIES));
      h.key(6.8, 4);
      h.tap(8, 324, 512, () => s.commit());
      h.bar(9.3);
    }),
    price: script(12, [[0.9, "Open the cart"], [2.4, "Place order"], [3.7, "It costs more"], [6.6, "That’s fine"], [8, "Ordered"]], 4.6, (h) => {
      h.bar(0.9);
      h.bar(2.4);
      h.bar(6.8);
    }),
    slip: script(11.4, [[0.9, "Open the cart"], [2.6, "One less"], [4.8, "Undo"], [6.8, "Place order"], [8.2, "Ordered"]], 3.7, (h, s) => {
      h.bar(0.9);
      h.row(2.6, LEMONS, 196, () => s.less(LEMONS));
      h.row(4.8, LEMONS, 308, () => s.undo(LEMONS));
      h.bar(6.8);
    }),
    signal: script(13.4, [[0.6, "No signal"], [1.5, "Keep shopping"], [3.1, "Open the cart"], [4.9, "Place order"], [8.4, "Signal’s back"], [9.6, "Ordered"]], 6, (h) => {
      h.add(1.5, AVOCADOS + 1);
      h.bar(3.1);
      h.bar(4.9);
    }),
  },
  tracks: [
    { label: "To the cart", read: (s) => s.fly[EGGS].x, show: pct },
    { label: "Free delivery", read: (s) => s.fill.x, show: pct },
    { label: "Cart", read: (s) => s.sheet.x, show: pct },
  ],
  room: ROOM,
  crop: { x: -32, y: -262, w: 424, h: 692 },
  create: (v) => new CartSim(v),
  View: CartView,
};
