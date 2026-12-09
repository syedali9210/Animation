"use client";
import { useEffect, useRef, type PointerEvent } from "react";
import { clamp, easeInOut, hash, lerp, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { Amount, AmountField, Digits, Keypad, keypad, Pad } from "./amount";
import { BACK, Cap, CHIP as PILL, COAT, CUP, FLAVOR, FUN, MiniCap, Narrow, ON, rupees, Soda, Splash, TILE, Verified, WHITE, type Flavor, type Spill } from "./clinkkit";
import { Handset, SCREEN, sx, sy, useLean } from "./handset";
import { click, Finger, Icon, ICON, pct, px, useDrag } from "./kit";
import { ROOM, swap } from "./phone";

/*
 * Paying somebody, start to finish, with one bottle cap.
 *
 * It's covering the camera, so you pop it off to scan. Then you roll it across to pay. It spins while the bank decides. If it's a
 * yes it lands as a tick, and there's something printed underneath it. If it's a no it goes flat, and so does everything else.
 */

const TAU = Math.PI * 2, SIZE = 72;
/** What can go wrong. */
type Kind = "usual" | "silent" | "twice" | "no" | "short" | "early" | "dark";
/** Whatever a piece doesn’t let you change. */
const USUAL: Values = { case: "usual", bank: "yes", balance: 1840, back: 12, look: 1, wait: 1, commit: 0.82, spin: 1.5, turns: 4, response: 0.46, damping: 0.72 };
interface Place { x: number; y: number; r: number }
/** Everywhere the cap goes. In points, on the screen. */
const HERO: Place = { x: 180, y: 236, r: 104 }, SLOT: Place = { x: 53, y: 420, r: 27 }, AIR: Place = { x: 180, y: 208, r: 72 }, DONE: Place = { x: 180, y: 178, r: 78 }, GIFT: Place = { x: 180, y: 292, r: 114 };
const CHIP: Place = { x: 281, y: 79, r: 11 }, ISLE: Place = { x: 124, y: 29, r: 12 }, FLOOR = 262, END = 307;
/** Where the camera is, and the little picture of whoever you're paying. */
const LENS: Place = { x: 180, y: 248, r: 142 }, FACE: Place = { x: 180, y: 94, r: 29 };
const keyAt = keypad(506, 68, [68, 180, 292]);
/** How far back it leans, so you can see it's got sides. */
const LEAN = 0.34, GRAVITY = 2900;

interface Payee { name: string; id: string; mark: string }
const SHOP: Payee = { name: "Café Madras", id: "cafemadras@clink", mark: "" };
const PEOPLE: Payee[] = ["Rhea", "Dev", "Mum", "Arjun", "Zoya"].map((name) => ({ name, id: `${name.toLowerCase()}@clink`, mark: name[0] }));
const personAt = (i: number): Place => ({ x: 52 + i * 64, y: 468, r: 27 });
interface Row { name: string; when: string; much: number; back: number }
const PAST: Row[] = [{ name: "Rhea", when: "Yesterday", much: -450, back: 0 }, { name: "Metro card", when: "Yesterday", much: -200, back: 5 }, { name: "Dev", when: "Sunday", much: 640, back: 0 }];
const WAITING = "Waiting for your bank";
const signed = (n: number) => `${n < 0 ? "−" : "+"}${rupees(Math.abs(n))}`;

/** It's allowed an opinion. */
const quip = (much: number, to: Payee) =>
  to !== SHOP ? (much < 100 ? "Small, but it counts." : much < 1000 ? "They owe you one." : "Best friend, confirmed.")
  : much < 60 ? "Just a sip, then." : much < 200 ? "Worth every drop." : much < 500 ? "That’s a lot of coffee." : much < 2500 ? "Is there cake?" : "Did you buy the café?";

export type Screen = "home" | "scan" | "amount" | "paying" | "paid" | "prize" | "won" | "failed";
const LAYERS = ["home", "chip", "scan", "front", "number", "paying", "unsure", "paid", "gift", "won", "failed"] as const;
type Layer = (typeof LAYERS)[number];
const BUTTONS = ["look", "done", "keep", "retry", "later", "park"] as const;
type ButtonName = (typeof BUTTONS)[number];

/** How far something gives, when you pull it somewhere it doesn't go. */
const give = (d: number, room: number) => (d * room * 0.55) / (room + 0.55 * Math.abs(d));

export class ClinkSim implements Sim {
  finger = new Finger(330, 330);
  cue?: (name: string, p?: number) => void;
  screen: Screen = "home";
  /** Since this screen turned up, and since anybody did anything. */
  since = 0;
  private quiet = 0;
  t = 0;
  risen = 3;
  on = Object.fromEntries(LAYERS.map((l) => [l, new Spring(0)])) as Record<Layer, Spring>;
  veil = new Spring(0);

  to: Payee = SHOP;
  amount = new Amount(300 / SIZE, "₹");
  pad = new Pad((key, from) => this.type(key, from), () => !this.amount.empty);
  warn = new Spring(0);
  left = new Spring(1);
  rows: Row[] = [...PAST];
  row = new Spring(1);
  earned = 128;
  total = new Spring(128);
  chip = new Spring(0);
  number = { y: new Spring(238), k: new Spring(1) };

  /* The cap. */
  x = new Spring(HERO.x);
  y = new Spring(HERO.y);
  r = new Spring(HERO.r);
  there = new Spring(1);
  tilt = new Spring(LEAN);
  turn = new Spring(0);
  flip = new Spring(0);
  roll = new Spring(0);
  sway = { x: new Spring(0), y: new Spring(0) };
  dent = new Spring(0);
  bend = new Spring(0);
  jolt = new Spring(0);
  /** Off the ground, where it doesn't leave much of a shadow. */
  private aloft = new Spring(0);
  coat: number = COAT.black;
  pic: number = ON.scan;
  /** It changes while its back's turned, so you never catch it. */
  private change: { at: number; coat: number; pic: number } | null = null;
  private rate = 0;
  fly: { p: number; time: number; high: number; a: Place; b: Place; from: number; to: number; land: () => void } | null = null;

  /* The camera. */
  lens = new Spring(0);
  found = new Spring(0);
  aim = new Tween(0);
  torch = false;
  night = new Spring(0);
  private looked = 0;
  /** Whoever you're paying, on their way to the top, and where from. */
  who = new Spring(0);
  from: Place = LENS;

  /* Paying. */
  held = false;
  near = new Spring(0);
  private grab = 0;
  private speed = 0;
  private gap = 0;
  private moved = 0;
  island = new Spring(0);
  sure = new Spring(0);
  private beat = 0;
  leapt = false;
  private asked = 0;
  /** It's been a while, and the bank hasn't said either way. */
  unsure = false;
  /** One that's still on its way. It waits up in the island, where you can see it. */
  sent: { to: Payee; much: number; age: number; said: boolean } | null = null;
  tucked = new Spring(0);
  told = new Spring(0);
  stamped = false;
  /** Since it landed. */
  news = 9;
  sunk = false;
  private ring = new Spring(0);
  private round = 0;

  /* The present. */
  grabbed = false;
  private grip = { x: 0, y: 0, far: 0 };
  kept = false;
  spill: Spill | null = null;

  /* The light. */
  was: Flavor = "orange";
  now: Flavor = "orange";
  spread = new Tween(9.5);
  spilt = { x: HERO.x, y: HERO.y };
  glow = { much: new Spring(0.95), lamp: new Spring(0.8), size: new Spring(1.75), reach: new Spring(5.2), fizz: new Spring(0.9), burst: new Spring(0) };

  pushed: ButtonName = "look";
  push = new Spring(0);

  v = { ...USUAL };

  constructor(private given: Values, private start: "home" | "amount" | "paid" = "home") {
    Object.assign(this.v, given);
    this.reset();
  }

  /** Back to the beginning, all at once. */
  private reset() {
    const { start } = this;
    this.go(start);
    this.fly = this.change = this.spill = null;
    this.held = this.grabbed = this.leapt = this.sunk = this.kept = this.unsure = this.torch = false;
    this.stamped = start === "paid";
    this.asked = 0;
    this.to = SHOP;
    this.forget();
    if (start === "paid") this.rows.unshift({ name: SHOP.name, when: "Just now", much: -240, back: 0 });
    const blank = start === "home" || this.kind === "short" || this.kind === "twice", late = this.kind === "twice";
    this.amount.set(blank ? "" : "240");
    this.sent = late ? { to: SHOP, much: 240, age: 0, said: false } : null;
    if (late) this.rows.unshift({ name: SHOP.name, when: WAITING, much: -240, back: 0 });
    this.tucked.jump(+late);
    this.told.jump(0);
    this.night.jump(0);
    const p = start === "home" ? HERO : start === "paid" ? DONE : SLOT;
    this.x.jump(p.x);
    this.y.jump(p.y);
    this.r.jump(p.r);
    this.there.jump(1);
    this.tilt.jump(this.rested);
    for (const s of [this.turn, this.flip, this.roll, this.bend, this.lens, this.found, this.island, this.sure, this.ring]) s.jump(0);
    this.who.jump(start === "home" ? 0 : 1);
    this.coat = COAT.black;
    this.pic = start === "home" ? ON.scan : start === "paid" ? ON.paid : ON.rupee;
    this.was = this.now = start === "paid" ? "lime" : "orange";
    this.spread.jump(9.5);
    this.news = 9;
    LAYERS.forEach((l) => this.on[l].jump(this.has(l) ? 1 : 0));
    this.number.y.jump(this.numberAt[0]);
    this.number.k.jump(this.numberAt[1]);
    this.left.jump(this.leftOver);
    const m = this.mood;
    (Object.keys(m) as (keyof typeof m)[]).forEach((k) => this.glow[k].jump(m[k]));
    for (let i = 0; i < 120; i++) this.amount.step(1 / 60);
  }
  /** For the script, which can't be sure what state a person left it in. */
  clean() {
    if (this.start === "home") {
      this.rest();
      this.asked = 0;
    } else if (this.screen !== this.start || this.asked || this.kind !== "usual") {
      this.reset();
      this.veil.jump(1);
    }
    this.veil.target = 0;
  }
  /** Every time round the loop is the first time. */
  forget() {
    this.rows = [...PAST];
    this.earned = 128;
    this.total.jump(128);
  }
  /** The lights go down before it starts again. */
  fade() {
    this.veil.target = 1;
  }
  cancel() {
    this.pad.let();
    this.push.target = this.dent.target = 0;
    this.veil.jump(0);
    if (this.held) {
      this.held = false;
      this.x.target = SLOT.x;
      this.near.target = 0;
    }
    this.grabbed = false;
  }
  get busy() {
    const news = !!this.sent && (this.sent.said || this.kind === "silent");
    return (this.screen !== this.start && this.screen !== "home") || this.held || this.grabbed || this.pad.down || !!this.fly || news;
  }
  get kind(): Kind {
    return this.v.case;
  }
  /** They've been sent this already, and it hasn't got there yet. */
  get again() {
    return !!this.sent && !this.sent.said && this.sent.to === this.to;
  }
  private go(screen: Screen) {
    this.screen = screen;
    this.since = this.quiet = 0;
  }
  has(l: Layer): boolean {
    const s = this.screen;
    switch (l) {
      case "home": return s === "home" || (this.kept && !!this.fly && this.fly.p > 0.4);
      case "chip": return s === "home" || s === "prize" || s === "won";
      case "scan": return s === "scan";
      case "front": return s === "amount" || (s === "paying" && !this.leapt && this.start !== "paid" && this.asked < 2);
      case "number": return s === "amount" || (s === "paying" && !this.unsure) || s === "paid";
      case "paying": return s === "paying" && this.leapt && !this.unsure;
      case "unsure": return s === "paying" && this.unsure && !this.kept;
      case "paid": return s === "paid" && this.stamped;
      case "gift": return s === "prize" && !this.fly;
      case "won": return s === "won" && !this.kept;
      case "failed": return s === "failed" && this.sunk;
    }
  }
  get prize(): number {
    return this.v.back;
  }
  get balance(): number {
    return this.v.balance;
  }
  get short() {
    return Math.max(0, this.amount.value - this.balance);
  }
  get can() {
    return this.screen === "amount" && this.amount.value > 0 && !this.short;
  }
  private get leftOver() {
    return clamp(1 - this.amount.value / Math.max(1, this.balance), 0, 1);
  }
  /** How far along it's been slid. */
  get slid() {
    if (this.screen === "paying" && this.leapt) return 1;
    return this.screen === "amount" || this.screen === "paying" ? clamp((this.x.x - SLOT.x) / (END - SLOT.x), 0, 1) : 0;
  }
  private get rested() {
    return { home: LEAN, scan: LEAN, amount: 0.22, paying: 0.12, paid: 0.17, prize: 0.26, won: 0.1, failed: this.sunk ? 1.0 : 0.12 }[this.screen];
  }
  private get numberAt(): [y: number, k: number] {
    return this.screen === "paid" ? [306, 0.86] : this.screen === "failed" || (this.screen === "paying" && (this.leapt || this.asked > 1)) ? [336, 0.78] : [238, 1];
  }
  private get mood() {
    const { slid } = this, left = this.left.x;
    const set = (much: number, lamp: number, size: number, reach: number, fizz: number, burst = 0) => ({ much, lamp, size, reach, fizz, burst });
    switch (this.screen) {
      case "home": return set(0.95, 0.8, 1.75, 5.2, 0.9);
      case "scan": return set(0.6, 0.45, 2.1, 4.8, 0.9);
      case "amount": return set(0.34 + 0.6 * slid, 0.07 + 0.3 * slid, 1.9, lerp(2.4, 4.6, left), 0.5 + slid);
      case "paying": return this.unsure ? set(0.4, 0.34, 1.6, 4.4, 0.5) : this.leapt ? set(0.6, 0.6, 1.5, 4.8, 1.5) : set(0.94, 0.37, 1.9, 4.6, 1.5);
      case "paid": return this.stamped ? set(0.6, 0.5, 1.5, 4.2, 1) : set(0.6, 0.6, 1.5, 4.8, 1.5);
      case "prize": return set(0.1, 0.34, 1.7, 4.2, 0.3);
      case "won": return this.kept ? set(0.95, 0.5, 1.75, 5.2, 0.9) : set(0.05, 1.05, 2.15, 4.2, 1, 0.8);
      case "failed": return set(0.36, 0.1, 1.5, 4.4, 0);
    }
  }
  private pour(f: Flavor) {
    if (this.now === f) return;
    this.was = this.now;
    this.now = f;
    this.spilt = { x: this.x.x, y: this.y.x };
    this.spread.jump(0.01);
    this.spread.go(9.5, 1.05, (t) => 1 - (1 - t) ** 2.4);
  }
  private wear(coat: number, pic: number) {
    this.coat = coat;
    this.pic = pic;
    this.change = null;
  }
  /** Once round, and it's something else by the time you see the front again. */
  private spin(coat: number, pic: number) {
    if (this.coat === coat && this.pic === pic) return;
    const back = Math.floor(this.turn.x / TAU) * TAU + Math.PI, at = back > this.turn.x + 0.2 ? back : back + TAU;
    this.change = { at, coat, pic };
    this.turn.target = at + Math.PI;
  }
  private sendTo(p: Place) {
    this.x.target = p.x;
    this.y.target = p.y;
    this.r.target = p.r;
  }

  /* Home. Press it and it comes off. */
  press(on: boolean) {
    if (this.screen !== "home") return;
    if (on && !this.dent.target) this.cue?.("tap");
    this.dent.target = on ? 1 : 0;
  }
  open() {
    if (this.screen !== "home" || this.fly) return;
    this.go("scan");
    this.dent.target = 0;
    this.to = SHOP;
    this.found.jump(0);
    this.looked = 0;
    this.torch = false;
    this.night.jump(+(this.kind === "dark"));
    this.night.target = this.night.x;
    this.focus();
    this.lens.target = 1;
    this.sendTo({ x: HERO.x + 46, y: -190, r: 124 });
    this.y.v = -900;
    this.spray(HERO, 34, 5.2, 760, ["#ff7a1f", "#ffb061", "#fff3e0"]);
    this.cue?.("uncap");
  }
  /** It can't see anything if there's nothing to see by. */
  private get blind() {
    return this.kind === "dark" && !this.torch;
  }
  get dim() {
    return this.blind && this.since > 1.1;
  }
  private focus() {
    this.aim.jump(0);
    if (!this.blind) this.aim.go(1, this.v.look, (t) => t * t * (3 - 2 * t));
  }
  shine() {
    if (this.screen !== "scan" || this.found.target) return;
    this.torch = !this.torch;
    this.night.target = +this.blind;
    if (this.kind === "dark") this.focus();
    this.cue?.(this.torch ? "on" : "off");
  }
  private spray(p: Place, many: number, wide: number, fast: number, colors: string[]) {
    if (!motion.reduced) this.spill = { x: p.x, y: p.y, r: p.r * 0.8, age: 0, many, wide, fast, colors };
  }
  /** Straight to somebody you've paid before. */
  send(i: number) {
    if (this.screen !== "home" || this.fly) return;
    this.begin(PEOPLE[i], personAt(i));
    this.sendTo(SLOT);
    this.spin(COAT.black, ON.rupee);
    this.cue?.("open");
  }
  private begin(to: Payee, from: Place) {
    this.go("amount");
    this.to = to;
    this.from = from;
    this.amount.set("");
    this.asked = 0;
    this.leapt = this.stamped = this.sunk = this.kept = false;
    this.who.jump(0);
    this.who.target = 1;
  }
  /** Never mind. */
  rest() {
    if (this.screen === "home" || this.fly) return;
    const away = this.screen === "scan";
    this.go("home");
    this.lens.target = this.bend.target = this.island.target = this.near.target = 0;
    this.who.target = 0;
    this.held = this.grabbed = this.sunk = this.leapt = this.unsure = false;
    this.pour("orange");
    if (away) {
      this.wear(COAT.black, ON.scan);
      this.x.jump(HERO.x);
      this.y.jump(-150);
      this.r.jump(124);
      for (const s of [this.flip, this.turn, this.roll]) s.jump(0);
    } else this.spin(COAT.black, ON.scan);
    this.flip.target = Math.round(this.flip.x / TAU) * TAU;
    this.sendTo(HERO);
    this.cue?.("shut");
  }

  /* Typing. */
  private type(key: string, from: number) {
    if (this.screen !== "amount" || this.held) return;
    this.quiet = 0;
    const ok = this.amount.press(key, from);
    this.cue?.(ok ? "step" : "no", key === "back" ? 0 : 0.4);
  }
  paste(text: string) {
    if (this.screen !== "amount") return;
    const ok = this.amount.set(text);
    this.cue?.(ok ? "tick" : "no");
  }

  /* Sliding. */
  grabAt(x: number) {
    if (this.screen !== "amount") return;
    if (!this.can) {
      this.amount.refuse();
      // It tries.
      this.x.v = 130;
      return this.cue?.("no");
    }
    this.moved = 0;
    this.grab = x - this.x.x;
    // Somewhere else in the groove doesn't count. You have to take hold of it.
    this.held = Math.abs(this.grab) <= 46;
    if (!this.held) return;
    this.pad.let();
    this.speed = 0;
    this.cue?.("tap");
  }
  move(x: number) {
    if (!this.held) return;
    const was = this.x.x, to = x - this.grab;
    this.x.x = this.x.target = to < SLOT.x ? SLOT.x + give(to - SLOT.x, 20) : Math.min(to, END);
    this.x.v = 0;
    this.moved = Math.max(this.moved, Math.abs(to - SLOT.x));
    this.speed = lerp(this.speed, (this.x.x - was) / Math.max(this.gap, 1 / 240), 0.5);
    this.gap = 0;
    const near = this.slid >= this.v.commit ? 1 : 0;
    if (near === this.near.target) return;
    this.near.target = near;
    this.cue?.(near ? "snap" : "tick");
  }
  letGo() {
    if (!this.held) {
      // A tap isn't a slide, so it shows you what is.
      if (this.can) this.x.v = 460;
      return;
    }
    this.held = false;
    // Where it would have ended up, if you'd let it.
    if (this.slid + clamp(this.speed, -600, 600) / 2600 >= this.v.commit) return this.pay();
    if (this.moved < 4) this.x.v = 460;
    else this.cue?.("shut");
    this.x.target = SLOT.x;
    this.near.target = 0;
  }
  pay() {
    if (!this.can) return;
    this.held = this.leapt = this.stamped = this.unsure = this.kept = false;
    this.go("paying");
    this.beat = 0;
    this.asked++;
    this.x.target = END;
    this.near.target = 0;
    this.cue?.("lever");
  }

  /* And then it's up to the bank. First it has to know it's you. */
  private paying(dt: number) {
    const was = this.beat, at = (t: number) => was < t && this.beat >= t;
    this.beat += dt;
    if (at(0.14)) {
      this.island.target = 1;
      this.sure.jump(0);
      this.cue?.("open");
    }
    if (at(0.86)) {
      this.sure.target = 1;
      this.cue?.("on");
    }
    if (at(1.12)) {
      this.island.target = 0;
      this.leap();
    }
    if (!this.leapt) return;
    this.rate = lerp(this.rate, (this.unsure ? 0.3 : this.v.spin) * TAU, 1 - Math.exp(-dt * 2));
    if (!motion.reduced) this.turn.x += this.rate * dt;
    this.turn.target = this.turn.x;
    if (this.kind === "silent") {
      // It doesn't guess.
      if (!this.unsure && this.beat > 1.2 + Math.max(2.4, this.v.wait)) {
        this.unsure = true;
        this.cue?.("settle");
      }
      return;
    }
    if (this.beat < 1.5 + this.v.wait) return;
    const bank = this.kind === "no" ? "second" : this.v.bank;
    if (bank === "yes" || (bank === "second" && this.asked > 1)) this.land();
    else this.fall();
  }
  /** Put it away. It'll carry on without you. */
  park() {
    if (this.screen !== "paying" || !this.unsure || this.fly) return;
    this.kept = true;
    this.sent = { to: this.to, much: this.amount.value, age: 0, said: false };
    this.rows = [{ name: this.to.name, when: WAITING, much: -this.amount.value, back: 0 }, ...this.rows].slice(0, 4);
    this.row.jump(0);
    this.fly = {
      p: 0, time: 0.62, high: 0, a: { x: this.x.x, y: this.y.x, r: this.r.x }, b: ISLE, from: this.flip.x, to: this.flip.x + TAU, land: () => {
        this.tucked.target = 1;
        this.unsure = false;
        this.cue?.("snap");
        this.seat();
      },
    };
    this.cue?.("send");
  }
  /** The bank's made its mind up. */
  hear() {
    if (!this.sent || this.sent.said) return;
    Object.assign(this.sent, { said: true, age: 0 });
    this.rows = this.rows.map((r) => (r.when === WAITING ? { ...r, when: "Just now" } : r));
    this.told.target = 1;
    this.cue?.("paid");
  }
  private leap() {
    this.leapt = true;
    this.sunk = false;
    this.sendTo(AIR);
    this.y.v -= 700;
    this.rate = 17;
    this.bend.target = this.near.target = 0;
    this.cue?.("coin", 0.2);
  }

  /* Yes. */
  private land() {
    this.go("paid");
    this.sendTo(DONE);
    this.spin(COAT.black, ON.paid);
    this.turn.v = this.rate;
  }
  private stamp() {
    this.stamped = true;
    this.news = 0;
    this.jolt.v = 7;
    this.pour("lime");
    this.rows = [{ name: this.to.name, when: "Just now", much: -this.amount.value, back: 0 }, ...this.rows].slice(0, 4);
    this.row.jump(0);
    this.spray(DONE, 22, TAU, 420, ["#4be37a", "#a9ffc2", "#ffffff"]);
    this.cue?.("paid");
    this.cue?.("clink", 0.8);
  }

  /* No. */
  private fall() {
    this.go("failed");
    this.sunk = false;
    this.y.v = -520;
    this.turn.target = Math.ceil((this.turn.x + 1) / TAU) * TAU;
    this.turn.v = this.rate;
    this.r.target = 80;
    this.cue?.("declined");
  }
  private falling(dt: number) {
    const { y, ring } = this;
    if (motion.reduced) y.jump(FLOOR);
    else {
      y.v += GRAVITY * dt;
      y.x += y.v * dt;
    }
    if (y.x >= FLOOR && y.v >= 0) {
      const hard = y.v;
      y.x = y.target = FLOOR;
      y.v = hard > 190 ? -hard * 0.34 : 0;
      if (hard > 190) this.cue?.("clink", hard / 1500);
      if (!this.sunk) {
        this.sunk = true;
        this.wear(COAT.flat, ON.rupee);
        this.bend.target = 1;
        ring.jump(motion.reduced ? 0 : 0.34);
        this.pour("cherry");
        this.cue?.("tunk");
      }
    }
    // It goes round on its rim, lower and faster, until it's down.
    ring.x = ring.target = ring.x * Math.exp(-dt * 2.6);
    this.round += dt * (11 + (0.34 - ring.x) * 70);
  }
  retry() {
    if (this.screen !== "failed" || !this.sunk) return;
    this.go("paying");
    this.beat = 1.0;
    this.asked++;
    this.leapt = false;
    this.ring.jump(0);
    this.spin(COAT.black, ON.rupee);
    this.pour("orange");
    this.cue?.("pop");
  }

  /* There's something in it for you. */
  look() {
    if (this.screen !== "paid" || !this.stamped) return;
    this.go("prize");
    this.kept = false;
    this.sendTo(GIFT);
    this.spin(COAT.black, ON.flick);
    this.pour("orange");
    this.cue?.("open");
  }
  take(x: number, y: number) {
    if (this.screen !== "prize" || this.fly) return;
    this.grabbed = true;
    this.grip = { x, y, far: 0 };
    this.speed = 0;
    this.cue?.("tap");
  }
  pull(x: number, y: number) {
    if (!this.grabbed) return;
    const dx = give(x - this.grip.x, 150), dy = give(y - this.grip.y, 150);
    this.grip.far = Math.max(this.grip.far, Math.hypot(dx, dy));
    this.speed = lerp(this.speed, (GIFT.y + dy - this.y.target) / Math.max(this.gap, 1 / 240), 0.4);
    this.gap = 0;
    this.x.target = GIFT.x + dx;
    this.y.target = GIFT.y + dy;
    this.sway.x.target = dx * 0.006;
    this.sway.y.target = -dy * 0.008;
  }
  drop() {
    if (!this.grabbed) return;
    this.grabbed = false;
    this.sway.x.target = this.sway.y.target = 0;
    // Up, or not at all. But a tap's a kind of flick.
    if (this.grip.far < 6) return this.toss(900);
    if (this.speed < -260) return this.toss(-this.speed);
    this.sendTo(GIFT);
  }
  toss(hard = 900) {
    if (this.screen !== "prize" || this.fly) return;
    this.grabbed = false;
    this.sway.x.target = this.sway.y.target = 0;
    const much = clamp(hard / 2400, 0, 1), turns = Math.round(lerp(1, this.v.turns, much));
    const a = { x: this.x.x, y: this.y.x, r: this.r.x };
    this.fly = { p: 0, time: 0.5 + 0.16 * turns, high: lerp(96, 168, much), a, b: GIFT, from: this.flip.x, to: Math.round(this.flip.x / TAU) * TAU + turns * TAU + Math.PI, land: () => this.win() };
    this.cue?.("coin", 0.4);
    this.cue?.("fizz");
  }
  private win() {
    this.go("won");
    this.jolt.v = 9;
    this.spray({ ...GIFT, r: 100 }, 64, TAU, 820, ["#ff6a13", "#ffb061", "#ffe0b0", "#ffffff"]);
    this.cue?.("clink", 1);
    this.cue?.("burst");
    this.cue?.("cheer");
  }
  keep() {
    if (this.screen !== "won" || this.fly) return;
    this.kept = true;
    this.since = 0;
    const a = { x: this.x.x, y: this.y.x, r: this.r.x };
    this.fly = {
      p: 0, time: 0.62, high: 70, a, b: CHIP, from: this.flip.x, to: this.flip.x + Math.PI * 3, land: () => {
        this.earned += this.prize;
        this.total.target = this.earned;
        if (this.rows[0].when === "Just now") this.rows[0] = { ...this.rows[0], back: this.prize };
        this.chip.v = 13;
        this.cue?.("coin", 0.9);
        this.seat();
      },
    };
    this.cue?.("send");
  }
  /** A fresh one, pressed on. */
  private seat() {
    this.go("home");
    this.wear(COAT.black, ON.scan);
    this.x.jump(HERO.x);
    this.y.jump(HERO.y - 20);
    this.r.jump(126);
    this.sendTo(HERO);
    this.there.jump(0);
    this.there.target = 1;
    for (const s of [this.flip, this.turn, this.roll, this.who, this.lens]) s.jump(0);
    this.tilt.jump(LEAN);
    this.dent.jump(0.7);
    this.dent.target = 0;
  }
  done() {
    if (this.screen === "paid" && this.stamped) this.rest();
  }
  later() {
    if (this.screen === "failed") this.rest();
  }

  hold(name: ButtonName, on: boolean) {
    if (on) this.pushed = name;
    this.push.target = on ? 1 : 0;
  }

  step(dt: number) {
    const v = Object.assign(this.v, this.given), calm = motion.reduced;
    this.finger.step(dt);
    if (!calm) this.t += dt;
    this.since += dt;
    this.gap += dt;
    this.news += dt;
    if (this.spill && (this.spill.age += dt) > 1.7) this.spill = null;
    if ((this.held || this.grabbed) && this.gap > 0.08) this.speed *= Math.exp(-dt * 20);
    this.quiet = this.held || this.grabbed || this.pad.down ? 0 : this.quiet + dt;
    if (this.sent) {
      const { sent } = this, long = this.kind === "twice" ? 9 : 2.6;
      sent.age += dt;
      if (!sent.said && sent.age > long && this.screen !== "paying") this.hear();
      if (sent.said && sent.age > 2.8) this.told.target = this.tucked.target = 0;
      if (sent.said && sent.age > 3.6) this.sent = null;
    }
    if (this.quiet > 16) {
      if (this.unsure) this.park();
      else if (this.screen === "won") this.keep();
      else if (this.start === "home") this.rest();
    }

    if (this.screen === "scan") {
      if (this.y.x < -140) this.flip.jump(0);
      else if (!calm) this.flip.x = this.flip.target = this.flip.x + dt * 13;
      if (!this.blind) this.looked += dt;
      if (this.looked > v.look && !this.found.target) {
        this.found.target = 1;
        this.cue?.("snap");
      }
      if (this.looked > v.look + 0.8) {
        this.begin(SHOP, LENS);
        this.wear(COAT.black, ON.rupee);
        for (const s of [this.flip, this.turn, this.roll]) s.jump(0);
        this.x.jump(-46);
        this.y.jump(SLOT.y);
        this.r.jump(SLOT.r);
        this.sendTo(SLOT);
        this.cue?.("fizz");
      }
    }
    if (this.screen === "paying") this.paying(dt);
    if (this.screen === "failed") this.falling(dt);
    if (this.change && this.turn.x >= this.change.at) this.wear(this.change.coat, this.change.pic);
    if (this.screen === "paid" && !this.stamped && !this.change && this.turn.x > this.turn.target - 0.9) this.stamp();
    if (this.screen === "home" && this.since > 0.35) this.row.target = 1;

    if (this.fly) {
      const { fly } = this, p = (fly.p = calm ? 1 : Math.min(1, fly.p + dt / fly.time));
      const q = this.kept ? p * p * (3 - 2 * p) : p;
      this.x.jump(lerp(fly.a.x, fly.b.x, q));
      this.y.jump(lerp(fly.a.y, fly.b.y, q) - 4 * fly.high * p * (1 - p));
      this.r.jump(lerp(fly.a.r, fly.b.r, q) * (this.kept ? 1 : 1 + 0.1 * Math.sin(p * Math.PI)));
      this.flip.jump(lerp(fly.from, fly.to, p));
      if (p === 1) {
        this.fly = null;
        fly.land();
      }
    } else {
      const s = this.screen;
      const [a, b]: [number, number] = s === "scan" ? [0.6, 1] : s === "amount" ? [0.52, 0.82] : s === "paying" || s === "paid" ? [v.response * 1.25, v.damping] : this.grabbed ? [0.09, 1] : [v.response * 1.1, v.damping];
      if (!this.held) this.x.step(dt, a, s === "amount" ? 0.86 : Math.max(b, 0.8));
      if (s !== "failed") this.y.step(dt, a, b);
      this.r.step(dt, a, b);
      this.flip.step(dt, 0.5, 0.8);
    }
    // In the groove it rolls, like anything round would.
    const groove = this.screen === "amount" || (this.screen === "paying" && !this.leapt && this.asked < 2);
    if (groove && Math.abs(this.y.x - SLOT.y) < 3) this.roll.jump(((this.x.x - SLOT.x) / (END - SLOT.x)) * TAU * 2);
    else {
      this.roll.target = Math.round(this.roll.x / TAU) * TAU;
      this.roll.step(dt, 0.6, 0.9);
    }
    if (this.screen !== "paying" || !this.leapt) this.turn.step(dt, 0.62, 0.8);

    this.tilt.target = this.rested;
    this.tilt.step(dt, this.sunk ? 0.3 : 0.5, 0.8);
    this.sway.x.step(dt, 0.3, 0.7);
    this.sway.y.step(dt, 0.3, 0.7);
    this.there.step(dt, 0.18, 1);
    this.dent.step(dt, this.dent.target ? 0.1 : 0.3, this.dent.target ? 1 : 0.5);
    this.bend.step(dt, 0.24, 0.5);
    this.jolt.step(dt, 0.4, 0.36);
    this.aloft.target = this.fly || (this.screen === "paying" && this.leapt) || (this.screen === "paid" && !this.stamped) || (this.screen === "failed" && !this.sunk) ? 1 : 0;
    this.aloft.step(dt, 0.2, 1);

    this.lens.step(dt, this.lens.target ? 0.5 : 0.3, this.lens.target ? 0.78 : 1);
    if (this.screen === "amount" && this.who.x > 0.9) this.lens.jump(0);
    this.aim.step(dt);
    this.night.step(dt, 0.3, 1);
    this.tucked.step(dt, 0.4, 0.8);
    this.told.step(dt, 0.46, this.told.target ? 0.78 : 1);
    this.found.step(dt, 0.34, 0.62);
    this.who.step(dt, 0.5, 0.86);

    this.near.step(dt, 0.22, 1);
    this.island.step(dt, 0.4, this.island.target ? 0.74 : 0.9);
    this.sure.step(dt, 0.3, 1);
    LAYERS.forEach((l) => {
      const s = this.on[l];
      s.target = this.has(l) ? 1 : 0;
      s.step(dt, s.target ? 0.5 : 0.24, 1);
    });
    const [ny, nk] = this.numberAt;
    this.number.y.target = ny;
    this.number.k.target = nk;
    this.number.y.step(dt, 0.5, 0.86);
    this.number.k.step(dt, 0.5, 0.86);

    this.left.target = this.leftOver;
    this.left.step(dt, 0.5, 1);
    this.warn.target = this.screen === "amount" && this.short ? 1 : 0;
    this.warn.step(dt, 0.3, 1);
    this.pad.step(dt);
    this.amount.step(dt, 0.32, 0.66);
    this.row.step(dt, 0.5, 0.82);
    this.total.step(dt, 0.6, 1);
    this.chip.step(dt, 0.36, 0.4);
    this.push.step(dt, 0.18, 1);
    this.veil.step(dt, 0.3, 1);

    this.spread.step(dt);
    const m = this.mood;
    (Object.keys(m) as (keyof typeof m)[]).forEach((k) => {
      this.glow[k].target = m[k];
      this.glow[k].step(dt, k === "burst" && m[k] ? 0.5 : 0.8, 1);
    });
    if (!calm) this.risen += dt * (0.22 + (this.screen === "paying" && !this.unsure ? 1.1 : 0) + 1.6 * Math.exp(-this.news * 1.4)) * (this.screen === "failed" ? 0 : 1);
  }

  /** It isn't printed until the last half turn, so you can't read it on the way. */
  private get printed() {
    return this.screen === "won" || (this.screen === "prize" && !!this.fly && this.fly.to - this.flip.x < Math.PI * 0.8);
  }
  /** Nowhere to be seen. */
  get hidden() {
    return this.y.x < -145 || this.x.x < -60;
  }
  private get light() {
    const a = FLAVOR[this.now].light, b = FLAVOR.cherry.light, w = clamp(this.warn.x, 0, 1);
    return a.map((c, i) => lerp(c, b[i], w));
  }
  poseCap(u: Float32Array, pixel: number, lean: { x: number; y: number }) {
    const { t, screen: s } = this, calm = motion.reduced, idle = calm || s === "failed" ? 0 : 1, big = norm(this.r.x, 40, 100);
    const flat = clamp(this.tilt.x, 0, 1), air = this.leapt && s === "paying" ? 1 : 0;
    const turn = this.turn.x + this.sway.x.x + big * (lean.x * 0.5 + idle * 0.05 * Math.sin(t * 1.1)) + this.ring.x * Math.sin(this.round);
    const flip = this.tilt.x + this.flip.x + this.sway.y.x + big * (lean.y * -0.22 + idle * 0.04 * Math.sin(t * 0.83)) + this.ring.x * Math.cos(this.round) + this.jolt.x * 0.035 + air * 0.1 * Math.sin(t * 3);
    const dim = s === "amount" && !this.can && !this.held ? 0.5 : 1;
    const lit = s === "failed" && this.sunk ? 0.5 : dim;
    u.set([
      t, pixel, this.coat, this.coat, 1, turn % TAU, flip, this.roll.x % TAU, (this.r.x * (1 + this.jolt.x * 0.03 - this.dent.x * 0.025)) / 100, this.dent.x,
      ...this.light, lit, lean.x * 0.6 + Math.sin(t * 0.5) * 0.12 * idle, lerp(s === "prize" || s === "won" ? 0.35 : lerp(0.6, 0.75, flat), 0.1, clamp(this.aloft.x, 0, 1)), 0, -0.2 + this.dent.x * 0.08, clamp(this.bend.x, 0, 1.2), 0,
      s === "failed" ? 0 : this.pic === ON.rupee ? 0.2 : this.pic === ON.paid ? 0.6 : 0.32, clamp(0.25 + this.glow.much.x * 0.4 + this.glow.lamp.x * 0.5, 0, 1.2), this.pic, this.pic, this.printed ? 1 : 0,
    ]);
  }
  poseSoda(u: Float32Array, pixel: number) {
    const { glow: g, news } = this, to = this.light, w = clamp(this.warn.x, 0, 1), from = FLAVOR[this.was].light.map((c, i) => lerp(c, FLAVOR.cherry.light[i], w));
    const s = this.screen, home = s === "home" || s === "scan" || s === "amount", at = home ? { x: HERO.x, y: HERO.y } : { x: clamp(this.x.x, 60, 300), y: clamp(this.y.x, 60, 420) };
    const rays = s === "won" || s === "prize" ? GIFT : this.spilt;
    u.set([
      this.t, pixel, ...from, ...to, this.spread.x, sx(rays.x), sy(rays.y), g.reach.x, g.much.x, 1, clamp(g.fizz.x, 0, 2), this.risen,
      sx(at.x), sy(at.y), g.size.x, g.lamp.x, clamp(g.burst.x, 0, 1), this.t * 0.5, motion.reduced ? 0 : news * 4.4, motion.reduced ? 0 : 0.9 * Math.exp(-news * 1.15),
    ]);
  }
  get wall() {
    const { glow: g } = this;
    return [FLAVOR[this.now].paint, clamp(g.much.x * 0.32 + g.lamp.x * 0.16, 0, 0.5), 250] as const;
  }
}

/* A real one. It says what you'd hope. */
const CODE = [0x1fc87f, 0x105141, 0x174b5d, 0x175b5d, 0x17465d, 0x105f41, 0x1fd57f, 0x600, 0x1f7aaa, 0x18475, 0x17db0e, 0x73fac, 0xbd840, 0x1602, 0x1fd78e, 0x1041ac, 0x175160, 0x1758fe, 0x175964, 0x1056b4, 0x1fdc52];

/** What the camera sees: a table in a café, from above. */
function table(g: CanvasRenderingContext2D, sans: string) {
  g.fillStyle = "#e8e5e0";
  g.fillRect(0, 0, 340, 340);
  const stones = ["#cfcac2", "#b3aea6", "#f6f4f0", "#8a8680", "#f0a283", "#56534f", "#d9d5ce"];
  for (let i = 0; i < 380; i++) {
    const x = hash(i * 1.31) * 360 - 10, y = hash(i * 2.77) * 360 - 10, r = 1.2 + 8 * hash(i * 4.1) ** 2.6, n = 5 + Math.floor(hash(i * 6.3) * 3), a = hash(i * 8.9) * 6;
    g.fillStyle = stones[Math.floor(hash(i * 3.7) * stones.length)];
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const q = r * (0.65 + 0.5 * hash(i * 11.3 + k * 1.7)), b = a + (k / n) * TAU;
      g.lineTo(x + q * Math.cos(b), y + q * Math.sin(b));
    }
    g.fill();
  }
  const day = g.createLinearGradient(0, 0, 340, 340);
  day.addColorStop(0, "#fffaf08c");
  day.addColorStop(0.45, "#ffffff00");
  day.addColorStop(1, "#1a143073");
  g.fillStyle = day;
  g.fillRect(0, 0, 340, 340);

  const disc = (x: number, y: number, r: number, fill: string | CanvasGradient, blur = 0) => {
    g.save();
    if (blur) Object.assign(g, { shadowColor: "#1a142e8c", shadowBlur: blur, shadowOffsetX: blur * 0.5, shadowOffsetY: blur * 0.8 });
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.restore();
  };
  const china = (x: number, y: number, r: number) => {
    const c = g.createLinearGradient(x - r, y - r, x + r, y + r);
    c.addColorStop(0, "#ffffff");
    c.addColorStop(1, "#cbc7c4");
    return c;
  };
  const cx = 258, cy = 74;
  disc(cx, cy, 80, china(cx, cy, 80), 30);
  disc(cx, cy, 54, china(cx + 60, cy + 60, 160));
  g.save();
  g.translate(cx, cy);
  g.rotate(2.5);
  Object.assign(g, { shadowColor: "#1a142e66", shadowBlur: 12, shadowOffsetX: 5, shadowOffsetY: 8, strokeStyle: "#f3f0ee", lineWidth: 10 });
  g.beginPath();
  g.ellipse(50, 0, 17, 13, 0, 0, TAU);
  g.stroke();
  g.restore();
  disc(cx, cy, 47, china(cx, cy, 47), 18);
  const brew = g.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, 40);
  brew.addColorStop(0, "#8a5230");
  brew.addColorStop(0.8, "#63331a");
  brew.addColorStop(1, "#b98250");
  disc(cx, cy, 40, brew);
  g.save();
  g.translate(cx - 1, cy + 3);
  g.rotate(0.6);
  g.fillStyle = "#f3dfc2";
  g.beginPath();
  g.moveTo(0, 25);
  g.bezierCurveTo(-34, 2, -22, -24, 0, -8);
  g.bezierCurveTo(22, -24, 34, 2, 0, 25);
  g.fill();
  g.restore();

  g.save();
  g.translate(172, 188);
  g.rotate(-0.11);
  Object.assign(g, { shadowColor: "#1a142eb3", shadowBlur: 26, shadowOffsetX: 8, shadowOffsetY: 15, fillStyle: "#141416" });
  g.beginPath();
  g.roundRect(-78, -96, 156, 194, 22);
  g.fill();
  g.shadowColor = "transparent";
  g.fillStyle = "#fff";
  g.beginPath();
  g.roundRect(-64, -82, 128, 128, 13);
  g.fill();
  g.fillStyle = "#111113";
  const s = 112 / 21;
  CODE.forEach((row, y) => { for (let x = 0; x < 21; x++) if ((row >> (20 - x)) & 1) g.fillRect(-56 + x * s, -74 + y * s, s + 0.3, s + 0.3); });
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.font = `600 17px ${sans}`;
  g.fillText("Café Madras", 0, 70);
  g.fillStyle = "#ffffff99";
  g.font = `500 11px ${sans}`;
  g.fillText("Scan to pay", 0, 86);
  g.restore();
}

function Table({ ref }: { ref: (e: HTMLElement | null) => void }) {
  const own = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    void document.fonts.ready.then(() => {
      const g = own.current?.getContext("2d");
      if (!g) return;
      g.setTransform(2, 0, 0, 2, 0, 0);
      table(g, getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans") || "sans-serif");
    });
  }, []);
  return (
    <div ref={ref} aria-hidden className="absolute -left-[20px] -top-[20px] size-[340px] will-change-transform">
      <canvas ref={own} width={680} height={680} className="size-full" />
    </div>
  );
}

const CLOSE = "M6 6l12 12M18 6 6 18";
const TORCH = "M8 3h8v3.2l-2.2 3.4V20a1 1 0 0 1-1 1h-1.6a1 1 0 0 1-1-1V9.6L8 6.2ZM8 6.2h8M12 12.5v2.2";
const CLOCK = "M12 7.5V12l3 2M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z";
const FACEID = "M4 8.5V7a3 3 0 0 1 3-3h1.5M15.5 4H17a3 3 0 0 1 3 3v1.5M20 15.5V17a3 3 0 0 1-3 3h-1.5M8.5 20H7a3 3 0 0 1-3-3v-1.5M9 9v1.6M15 9v1.6M12.2 9v3.6h-1M9.2 15.2c.8.6 1.7.9 2.8.9s2-.3 2.8-.9";

/** There while you're typing. Solid while it moves, and blinking once it stops. */
const caret = (s: ClinkSim) => {
  if (s.screen !== "amount" || s.held) return 0;
  const still = Math.abs(s.amount.caret.v) < 0.02;
  return (still && !motion.reduced && s.t % 1.06 > 0.56 ? 0 : 0.9) * (1 - clamp(s.slid * 3, 0, 1));
};

export function ClinkView({ stage }: { stage: Stage<ClinkSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const at = (name: string) => (e: HTMLElement | null) => void (el.current[name] = e);
  const lean = useLean(stage);
  const now = useRef({ x: 0, y: 0 });
  /** Who should have the keyboard next, as soon as they're there to take it. */
  const next = useRef("");
  const slide = useDrag(stage, { down: (x) => stage.sim.grabAt(x), move: (x) => stage.sim.move(x), up: () => stage.sim.letGo() });
  const flick = useDrag(stage, { down: (x, y) => stage.sim.take(x, y + SCREEN), move: (x, y) => stage.sim.pull(x, y + SCREEN), up: () => stage.sim.drop() });
  const presses = (on: (down: boolean) => void) => {
    const up = () => {
      on(false);
      stage.letGo();
    };
    return {
      onPointerDown: (e: PointerEvent) => {
        if (e.button) return;
        stage.takeOver(true);
        on(true);
      },
      onPointerUp: up, onPointerLeave: up, onPointerCancel: up,
    };
  };

  const write = (name: string, text: string) => {
    const e = el.current[name]!;
    if (e.textContent !== text) e.textContent = text;
  };
  const paint = () => {
    const { sim } = stage, e = el.current as Record<string, HTMLElement>, { screen } = sim, shop = sim.to === SHOP;
    now.current = { ...lean() };
    const on = (l: Layer) => clamp(sim.on[l].x, 0, 1), late = (l: Layer, a = 0.4, b = 1) => norm(on(l), a, b), due = rupees(sim.amount.value);
    const show = (name: string, p: number) => {
      e[name].style.opacity = String(p);
      e[name].style.visibility = p > 0.004 ? "" : "hidden";
    };

    /* Home. */
    const home = late("home", 0.3);
    show("home", home);
    e.under.style.transform = `translateY(${(1 - home) * 36}px)`;
    show("top", late("chip", 0.2));
    show("me", home);
    e.chip.style.transform = `scale(${1 + sim.chip.x * 0.09})`;
    write("total", rupees(Math.round(sim.total.x)));
    e.rows.style.transform = `translateY(${(sim.row.x - 1) * 58}px)`;
    e.row0.style.opacity = String(norm(sim.row.x, 0.2, 1));
    [0, 1, 2, 3].forEach((i) => {
      const row = sim.rows[i];
      e[`row${i}`].style.visibility = row ? "" : "hidden";
      if (!row) return;
      write(`row${i}Mark`, row.name[0]);
      write(`row${i}Name`, row.name);
      write(`row${i}When`, row.when);
      write(`row${i}Much`, signed(row.much));
      write(`row${i}Back`, row.back ? `${rupees(row.back)} back` : "");
    });

    /* The camera, which turns into whoever you're paying. */
    const scan = on("scan"), open = sim.lens.x, who = sim.who.x, scanned = sim.from === LENS, go = screen === "amount" && scanned ? who : 0, found = sim.found.x, aim = sim.aim.x;
    const radius = lerp(70, LENS.r, open), jitter = (1 - clamp(found, 0, 1)) * (motion.reduced ? 0 : 1);
    e.lens.style.visibility = open > 0.01 && go < 0.96 ? "" : "hidden";
    e.lens.style.transform = `translate(${lerp(lerp(HERO.x, LENS.x, open), FACE.x, go)}px, ${lerp(lerp(HERO.y, LENS.y, open), FACE.y, go)}px) scale(${lerp(radius / 150, FACE.r / 150, go)})`;
    e.lens.style.opacity = String(1 - norm(go, 0.6, 0.95));
    e.table.style.transform = `translate(${(1 - aim) * 46 + jitter * 3 * Math.sin(sim.t * 2.3)}px, ${(1 - aim) * 34 + jitter * 3 * Math.sin(sim.t * 1.7 + 1)}px) rotate(${(1 - aim) * 5}deg) scale(${1.02 + (1 - aim) * 0.16 + found * 0.05})`;
    e.table.style.filter = aim < 0.96 ? `blur(${(1 - norm(aim, 0.1, 0.8)) * 5}px)` : "";
    e.aim.style.width = e.aim.style.height = `${lerp(196, 158, found) + Math.sin(sim.t * 3.4) * 3 * jitter}px`;
    e.aim.style.transform = `translate(-50%, -50%) rotate(${found * -6.3}deg)`;
    e.aim.style.opacity = String(norm(open, 0.5, 1) * (1 - norm(go, 0, 0.3)));
    e.seen.style.opacity = String(clamp(found, 0, 1) * 0.16);
    e.night.style.opacity = String(0.9 * clamp(sim.night.x, 0, 1));
    e.beam.style.opacity = sim.torch ? "1" : "0";
    e.torch.ariaPressed = String(sim.torch);
    write("hint", sim.dim ? "It’s too dark. Try the light" : "Point it at any QR code");
    show("finding", scan);
    swap(e.hint, 1 - clamp(found * 2, 0, 1), -8);
    swap(e.named, clamp(found * 2 - 1, 0, 1), 8);

    /* Whoever you're paying. */
    const front = on("front"), from = sim.from, p = lerp(0, 1, who);
    show("who", front * (1 - clamp(Math.max(sim.island.x, sim.told.x) * 1.6, 0, 1)));
    e.face.style.transform = `translate(${lerp(from.x - FACE.x, 0, p)}px, ${lerp(from.y - FACE.y, 0, p)}px) scale(${scanned ? 1 : lerp(from.r / FACE.r, 1, p)})`;
    e.face.style.opacity = String(scanned ? norm(who, 0.55, 0.9) : 1);
    swap(e.name, norm(who, 0.45, 1), 10);
    write("mark", sim.to.mark);
    e.cup.style.visibility = shop ? "" : "hidden";
    e.check.style.display = shop ? "" : "none";
    write("nameText", sim.to.name);
    write("idText", sim.to.id);

    /* How much. */
    const warn = clamp(sim.warn.x, 0, 1), slid = sim.slid, near = clamp(sim.near.x, 0, 1);
    e.much.style.transform = `translate(180px, ${sim.number.y.x}px) scale(${sim.number.k.x})`;
    show("much", late("number", 0.2));
    show("front", front);
    e.front.style.transform = `translateY(${(1 - late("front", 0, 1)) * 46}px)`;
    const again = sim.again && !sim.short, still = 1 - clamp(slid * 2, 0, 1);
    swap(e.left, again ? 0 : (1 - warn) * still, 6);
    swap(e.over, again ? still : warn, -6);
    if (again) write("overText", `You’ve sent ${rupees(sim.sent!.much)} already. It’s on its way.`);
    write("leftText", sim.amount.empty ? `${rupees(sim.balance)} in Savings •• 3108` : `${rupees(Math.max(0, sim.balance - sim.amount.value))} left after this`);
    if (sim.short) write("overText", `${rupees(sim.short)} more than you have`);
    e.keys.style.opacity = String(1 - slid * 0.75);
    e.keys.style.transform = `translateY(${slid * 26}px)`;
    e.trail.style.width = `${sim.leapt ? 320 : Math.max(0, sim.x.x - 20 + 32)}px`;
    e.trail.style.opacity = String(norm(slid, 0.02, 0.2) * front);
    e.ask.style.opacity = String(clamp(1 - slid * 2.4, 0, 1));
    e.ask.style.transform = `translateX(${slid * 30}px)`;
    e.ask.style.backgroundPosition = `${sim.can && !motion.reduced ? 100 - ((sim.t * 46) % 160) : 0}% 0`;
    e.ask.style.backgroundSize = sim.can ? "250% 100%" : "0 0";
    e.ask.style.color = sim.can ? "transparent" : "#98989d";
    write("ask", sim.amount.value > 0 && !sim.short ? `Slide to pay ${due}${sim.again ? " again" : ""}` : sim.short ? "That’s too much" : "How much?");
    swap(e.letgo, near * front, 5);
    e.end.style.opacity = String((0.4 + 0.6 * near) * (1 - norm(slid, 0.86, 1)));

    /* Is it you? */
    const isle = sim.island.x, tuck = sim.tucked.x, told = sim.told.x, o = clamp(told, 0, 1), sure = clamp(sim.sure.x, 0, 1);
    const size = (none: number, face: number, small: number, big: number) => lerp(lerp(lerp(none, small, tuck), big, told), face, isle);
    const left = size(121, 112, 84, 12), right = size(239, 248, 291, 348), high = size(34, 136, 34, 92);
    e.island.style.visibility = isle > 0.01 || tuck > 0.01 || told > 0.01 ? "" : "hidden";
    Object.assign(e.island.style, { left: `${left}px`, width: `${right - left}px`, height: `${high}px`, borderRadius: `${Math.min(high / 2, lerp(17, 44, clamp(isle + told, 0, 1)))}px` });
    const here = norm(tuck, 0.5, 1) * (1 - clamp(isle * 2, 0, 1));
    e.tuck.style.opacity = e.tuckMuch.style.opacity = String(here);
    e.tuck.style.transform = `translate(${lerp(7, 18, o)}px, ${lerp(6, 22, o)}px) scale(${lerp(22 / 48, 1, o)})`;
    e.tuckCap.style.transform = `scaleX(${sim.sent && !sim.sent.said && !motion.reduced ? Math.max(0.1, Math.abs(Math.cos(sim.t * 3.4))) : 1})`;
    e.tuckTick.style.opacity = String(o);
    e.tuckRupee.style.opacity = String(1 - o);
    e.tuckMuch.style.transform = `translate(${lerp(-11, -20, o)}px, ${lerp(7, 35, o)}px) scale(${lerp(0.7, 1, o)})`;
    swap(e.tuckText, norm(o, 0.5, 1), 6);
    if (sim.sent) {
      write("tuckMuch", rupees(sim.sent.much));
      write("tuckTo", sim.sent.to.name);
    }
    swap(e.faceid, norm(isle, 0.5, 1) * (1 - clamp(sure * 2, 0, 1)), 6);
    swap(e.isyou, norm(isle, 0.3, 0.8) * clamp(sure * 2 - 1, 0, 1), 0);

    /* Paying, and paid. */
    const paid = on("paid");
    swap(e.paying, late("paying"), 8);
    write("paying", `Paying ${sim.to.name}`);
    swap(e.paid, late("paid", 0.2, 0.9), 10);
    write("paidTo", `Paid to ${sim.to.name}`);
    write("quip", quip(sim.amount.value, sim.to));
    show("quipBox", late("paid", 0.4));
    e.quipBox.style.transform = `translateY(${(1 - paid) * 26}px)`;

    /* What's under it. */
    const won = on("won"), gift = on("gift");
    swap(e.guess, late("gift"), 10);
    swap(e.flickHint, late("gift", 0.6), 10);
    show("wonBox", late("won", 0.1, 0.6));
    e.wonBox.style.transform = `translateY(${(1 - won) * 30}px) scale(${0.9 + 0.1 * Math.min(1.2, sim.on.won.x + sim.jolt.x * 0.06)})`;
    write("wonText", `You won ${rupees(sim.prize)}`);

    /* No. */
    swap(e.sorry, late("failed", 0.15, 0.9), 14);
    write("why", `Your bank said no, so your ${due} never left.`);
    swap(e.safe, late("failed", 0.45, 1), 18);
    write("safeText", rupees(sim.balance));

    /* Maybe. */
    swap(e.unsure, late("unsure", 0.15, 0.9), 14);
    swap(e.either, late("unsure", 0.45, 1), 18);
    write("eitherText", due);

    /* Only what you can see can be pressed. */
    const shown: Record<ButtonName, number> = { park: late("unsure", 0.5), look: late("paid", 0.3), done: late("paid", 0.5), keep: late("won", 0.5), retry: late("failed", 0.5), later: late("failed", 0.6) };
    BUTTONS.forEach((name) => {
      const q = shown[name];
      show(name, q);
      e[name].style.transform = `translateY(${(1 - q) * 30}px) scale(${1 - (sim.pushed === name ? sim.push.x : 0) * 0.03})`;
    });
    write("look", "Look under the cap");
    e.veil.style.opacity = String(clamp(sim.veil.x, 0, 1));

    const live: Record<string, boolean> = { home: screen === "home", finding: screen === "scan", front: screen === "amount", gift: screen === "prize" && !sim.fly };
    BUTTONS.forEach((name) => (live[name] = shown[name] > 0.4 && sim.has(({ look: "paid", done: "paid", keep: "won", retry: "failed", later: "failed", park: "unsure" } as const)[name])));
    const first = { home: "hero", scan: "cancel", amount: "track", paying: sim.unsure ? "park" : "", paid: "look", prize: "gift", won: "keep", failed: "retry" }[screen];
    for (const name in live) {
      if (e[name].inert !== live[name]) continue;
      const focused = document.activeElement;
      if (!live[name] && stage.mode === "live" && e[name].contains(focused) && focused!.matches(":focus-visible")) next.current = "yes";
      e[name].inert = !live[name];
    }
    if (next.current && first && !e[first].closest("[inert]") && getComputedStyle(e[first]).visibility !== "hidden") {
      e[first].focus({ preventScroll: true });
      next.current = "";
    }
    e.gift.style.visibility = live.gift ? "" : "hidden";
    e.track.setAttribute("aria-disabled", String(!sim.can));
    e.track.setAttribute("aria-label", sim.can ? `Pay ${sim.to.name} ${due}` : `Pay ${sim.to.name}`);
    if (stage.mode === "live") write("news", sim.sent?.said ? `Paid. ${sim.sent.to.name} has your ${rupees(sim.sent.much)}.` : {
      home: sim.sent ? "It’ll tell you when your bank answers." : "", scan: sim.dim ? "It’s too dark. Try the light." : found > 0.5 ? `Found ${SHOP.name}` : "Looking for a QR code", amount: sim.short ? `That’s ${rupees(sim.short)} more than you have` : sim.again ? `You’ve sent ${rupees(sim.sent!.much)} already. It’s on its way.` : "",
      paying: sim.unsure ? "Not sure yet. Your bank hasn’t answered. Don’t pay again, or you might pay twice." : `Paying ${sim.to.name}`,
      paid: sim.stamped ? `Paid. ${sim.to.name} has your ${due}.` : "", prize: "There’s a prize under the cap. Flick it, or press Enter.", won: `You won ${rupees(sim.prize)}.`, failed: sim.sunk ? `Not paid. Your bank said no, so your ${due} never left.` : "",
    }[screen]);
  };

  const button = (name: ButtonName, top: number, act: () => void, quiet: boolean, label: string) => (
    <button
      key={name} ref={at(name)} type="button" data-sound="none" style={{ top }} onClick={click(stage, act)} {...presses((down) => stage.sim.hold(name, down))}
      className={`piece-focus absolute left-[20px] z-20 w-[320px] touch-manipulation rounded-full text-[17px] outline-white! ${quiet ? "h-[50px] font-medium text-white/85" : `h-[58px] ${WHITE}`}`}
    >
      {label}
    </button>
  );

  return (
    <Handset stage={stage} dark glow={() => stage.sim.wall} crowd={() => clamp(stage.sim.tucked.x * 2, 0, 1)} paint={paint}>
      <Soda stage={stage} pose={(u, k) => stage.sim.poseSoda(u, k)} />
      <p ref={at("news")} role="status" className="sr-only" />

      <div ref={at("home")} className="absolute inset-0 text-white">
        <button
          ref={at("hero")} type="button" data-sound="none" aria-label="Scan to pay" onClick={click(stage, () => stage.sim.open())} {...presses((down) => stage.sim.press(down))}
          className="piece-focus absolute size-[208px] touch-manipulation rounded-full outline-white!" style={{ left: HERO.x - 104, top: HERO.y - 104 }}
        />
        <div ref={at("under")} className="pointer-events-none absolute inset-0">
          <p className="absolute inset-x-0 top-[352px] text-center text-[30px] leading-[36px]" style={FUN}><Narrow>There’s a prize under every cap</Narrow></p>
          <p className="absolute left-[24px] top-[411px] text-[15px] font-semibold leading-[20px]">Send to</p>
          {PEOPLE.map((person, i) => (
            <button
              key={person.name} type="button" data-sound="none" aria-label={`Send to ${person.name}`} onClick={click(stage, () => stage.sim.send(i))}
              className="piece-focus pointer-events-auto absolute flex h-[88px] w-[60px] touch-manipulation flex-col items-center rounded-[20px] outline-white! transition-transform duration-100 active:scale-95" style={{ left: personAt(i).x - 30, top: personAt(i).y - 27 }}
            >
              <MiniCap size={54}><span className="text-[20px] font-semibold">{person.mark}</span></MiniCap>
              <span className="pt-[8px] text-note leading-[18px] text-white/80">{person.name}</span>
            </button>
          ))}
          <div className={`absolute inset-x-[10px] top-[544px] h-[300px] overflow-hidden rounded-[32px] ${TILE}`}>
            <p className="relative z-10 bg-[#121213] px-[18px] pb-[8px] pt-[16px] text-[15px] font-semibold leading-[20px] [box-shadow:inset_0_1px_0_#ffffff1f]">Recent</p>
            <div ref={at("rows")}>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} ref={at(`row${i}`)} className="flex h-[58px] items-center gap-[12px] px-[16px]">
                  <MiniCap size={40}><span ref={at(`row${i}Mark`)} className="text-[15px] font-semibold" /></MiniCap>
                  <span className="flex-1 leading-[20px]"><span ref={at(`row${i}Name`)} className="block text-[15px] font-medium" /><span ref={at(`row${i}When`)} className="block text-note leading-[17px] text-white/60" /></span>
                  <span className="text-right leading-[20px]"><span ref={at(`row${i}Much`)} className="block text-[15px] font-medium tabular-nums" /><span ref={at(`row${i}Back`)} className="block text-note leading-[17px] text-[#ff8a4a] empty:hidden" /></span>
                </div>
              ))}
            </div>
          </div>
          
        </div>
      </div>
      <div ref={at("top")} className="pointer-events-none absolute inset-x-[18px] top-[60px] text-white">
        <span ref={at("me")} className={`absolute left-0 top-0 grid size-[38px] place-items-center rounded-full text-[15px] font-semibold ${PILL}`}>A</span>
        <span ref={at("chip")} className={`absolute right-0 top-0 flex h-[38px] items-center gap-[8px] rounded-full pl-[9px] pr-[15px] text-[15px] font-semibold tabular-nums ${PILL}`}>
          <MiniCap size={23} metal="gold" /><span className="sr-only">Won so far: </span><span ref={at("total")} />
        </span>
      </div>

      <div ref={at("lens")} aria-hidden className="pointer-events-none absolute -left-[150px] -top-[150px] size-[300px]">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-black">
          <Table ref={at("table")} />
          <span ref={at("night")} className="absolute inset-0 bg-[#07060a] opacity-0" />
          <span ref={at("beam")} className="absolute inset-0 bg-[radial-gradient(closest-side,#fff7e699,#fff7e600_92%)] opacity-0 mix-blend-soft-light transition-opacity duration-200" />
          <span ref={at("seen")} className="absolute inset-0 bg-white opacity-0" />
          <span className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,transparent_62%,#0000008c)]" />
          <div ref={at("aim")} className="absolute left-1/2 top-1/2">
            {["left-0 top-0 border-l-[5px] border-t-[5px] rounded-tl-[20px]", "right-0 top-0 border-r-[5px] border-t-[5px] rounded-tr-[20px]", "left-0 bottom-0 border-l-[5px] border-b-[5px] rounded-bl-[20px]", "right-0 bottom-0 border-r-[5px] border-b-[5px] rounded-br-[20px]"].map((c) => (
              <span key={c} className={`absolute size-[38px] border-white drop-shadow-[0_2px_6px_#00000073] ${c}`} />
            ))}
          </div>
        </div>
        <span className="absolute inset-0 rounded-full shadow-[inset_0_0_0_3px_#ffffffd9,inset_0_0_0_4px_#00000040,0_0_0_9px_#00000059,0_18px_50px_#00000080]" />
      </div>
      <div ref={at("finding")} className="pointer-events-none absolute inset-0 text-center text-white">
        <p ref={at("hint")} className="absolute inset-x-0 top-[424px] text-[17px] font-medium leading-[24px]">Point it at any QR code</p>
        <p ref={at("named")} className="absolute inset-x-0 top-[424px] flex items-center justify-center gap-[7px] text-[17px] font-semibold leading-[24px]">{SHOP.name}<Verified /></p>
        <button
          ref={at("cancel")} type="button" data-sound="none" aria-label="Cancel" onClick={click(stage, () => stage.sim.rest())}
          className="piece-focus pointer-events-auto absolute left-[108px] top-[652px] grid size-[56px] touch-manipulation place-items-center rounded-full bg-white/12 shadow-[inset_0_1px_0_#ffffff2e] outline-white! transition-transform duration-100 active:scale-95"
        >
          <Icon d={CLOSE} size={24} width={2} />
        </button>
        <button
          ref={at("torch")} type="button" data-sound="none" aria-label="Flashlight" aria-pressed={false} onClick={click(stage, () => stage.sim.shine())}
          className="piece-focus pointer-events-auto absolute left-[196px] top-[652px] grid size-[56px] touch-manipulation place-items-center rounded-full bg-white/12 shadow-[inset_0_1px_0_#ffffff2e] outline-white! transition-[transform,background-color,color] duration-150 active:scale-95 aria-pressed:bg-white aria-pressed:text-black"
        >
          <Icon d={TORCH} size={24} width={1.8} />
        </button>
      </div>

      <div ref={at("who")} className="pointer-events-none absolute inset-0 text-center text-white">
        <div ref={at("face")} className="absolute" style={{ left: FACE.x - FACE.r, top: FACE.y - FACE.r }}>
          <MiniCap size={FACE.r * 2} metal="gold"><span ref={at("mark")} className="text-[22px] font-semibold" /><span ref={at("cup")} className="absolute inset-0 grid place-items-center"><Icon d={CUP} size={26} width={1.6} /></span></MiniCap>
        </div>
        <div ref={at("name")} className="absolute inset-x-[60px] top-[129px]">
          <p className="flex items-center justify-center gap-[6px] text-[17px] font-semibold leading-[22px] tracking-snug"><span ref={at("nameText")} /><span ref={at("check")}><Verified /></span></p>
          <p ref={at("idText")} className="text-[15px] leading-[20px] text-white/70" />
        </div>
      </div>

      <div ref={at("front")} className="pointer-events-none absolute inset-0 text-white">
        <button
          type="button" data-sound="none" aria-label="Back" onClick={click(stage, () => stage.sim.rest())}
          className="piece-focus pointer-events-auto absolute left-[16px] top-[58px] grid size-[44px] touch-manipulation place-items-center rounded-full outline-white! transition-transform duration-100 active:scale-95"
        >
          <span className={`grid size-[38px] place-items-center rounded-full ${PILL}`}><Icon d={BACK} size={20} width={2.2} /></span>
        </button>
        <AmountField
          stage={stage} read={() => stage.sim.amount} pad={() => stage.sim.pad} free={() => stage.sim.screen === "amount"} paste={(text) => stage.sim.paste(text)}
          label="Amount in rupees" className="pointer-events-auto left-[20px] top-[196px] h-[84px] w-[320px]"
        />
        <p ref={at("left")} className="absolute inset-x-[20px] top-[304px] text-center text-[15px] leading-[22px] text-white/75"><span ref={at("leftText")} className="tabular-nums" /></p>
        <p ref={at("over")} className="absolute inset-x-[20px] top-[304px] text-center text-[15px] font-semibold leading-[22px]"><span ref={at("overText")} className="tabular-nums" /></p>

        <div className="absolute left-[20px] top-[388px] h-[64px] w-[320px] overflow-hidden rounded-full bg-[#0c0c0d] shadow-[inset_0_3px_8px_#000,inset_0_0_0_1px_#ffffff1f]">
          <div ref={at("trail")} className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#a82a00,#fb5a0c_55%,#ff8a3a)] shadow-[inset_0_2px_0_#ffffff40,inset_0_-6px_14px_#7a1c0080]" />
          <span ref={at("ask")} className="absolute inset-y-0 left-[66px] right-[58px] grid place-items-center bg-[linear-gradient(90deg,#a9a9ae_38%,#fff_50%,#a9a9ae_62%)] bg-clip-text text-[17px] font-medium tracking-snug" />
          <span ref={at("letgo")} className="absolute inset-y-0 left-[24px] right-[116px] grid place-items-center text-[17px] font-semibold tracking-snug">Let go to pay</span>
          <span ref={at("end")} className="absolute right-[20px] top-[20px]"><Icon d="m6 5 7 7-7 7M13 5l7 7-7 7" size={24} width={2} /></span>
        </div>
        <button
          ref={at("track")} type="button" data-sound="none"
          className="piece-focus pointer-events-auto absolute left-[20px] top-[388px] h-[64px] w-[320px] touch-none cursor-grab rounded-full outline-white! active:cursor-grabbing"
          {...slide}
          onClick={(e) => {
            // Only the keyboard, and anything that presses buttons for you. A finger has to slide.
            if (e.detail) return;
            stage.takeOver();
            stage.sim.pay();
          }}
        />
        <div ref={at("keys")} className="absolute inset-0"><Keypad stage={stage} pad={() => stage.sim.pad} at={keyAt} high={60} wide={104} dark caps /></div>
      </div>

      <div ref={at("much")} className="pointer-events-none absolute left-0 top-0">
        <Digits stage={stage} read={() => stage.sim.amount} size={SIZE} caret={() => caret(stage.sim)} dim={0.45} fill="linear-gradient(#fff,#fff)" />
      </div>
      <div className="pointer-events-none absolute inset-0 text-center text-white">
        <p ref={at("paying")} className="absolute inset-x-[24px] top-[384px] text-[17px] font-medium leading-[24px]" />
        <div ref={at("paid")} className="absolute inset-x-[24px] top-[346px]">
          <p ref={at("paidTo")} className="text-[17px] font-semibold leading-[24px]" />
          <p className="pt-[2px] text-[15px] leading-[20px] text-white/75">Today, 9:41 · Savings •• 3108</p>
        </div>
        <div ref={at("quipBox")} className="absolute inset-x-[30px] top-[452px]"><p className="text-balance text-[50px] leading-[50px]" style={FUN}><Narrow><span ref={at("quip")} /></Narrow></p></div>

        <p ref={at("guess")} className="absolute inset-x-0 top-[118px] text-[38px] leading-[42px]" style={FUN}><Narrow>What did you win?</Narrow></p>
        <p ref={at("flickHint")} className="absolute inset-x-0 top-[446px] text-[15px] leading-[22px] text-white/80">Flick it up, or just tap</p>
        <div ref={at("wonBox")} className="absolute inset-x-0 top-[432px]">
          <p className="text-[58px] leading-[60px]" style={FUN}><Narrow><span ref={at("wonText")} /></Narrow></p>
          <p className="pt-[6px] text-[15px] leading-[22px] text-white/85">It’s in your savings already</p>
        </div>

        <div ref={at("sorry")} className="absolute inset-x-[40px] top-[352px]">
          <p className="text-[34px] font-semibold leading-[40px] tracking-[-0.03em]">Not paid</p>
          <p ref={at("why")} className="text-balance pt-[8px] text-[17px] leading-[24px] text-white/80" />
        </div>
        <div ref={at("safe")} className={`absolute left-[20px] top-[486px] flex h-[68px] w-[320px] items-center gap-[12px] rounded-[26px] px-[16px] text-left ${TILE}`}>
          <MiniCap size={42}><Icon d={ICON.check} size={19} width={2.4} /></MiniCap>
          <span className="flex-1 text-[15px] font-medium leading-[20px]">Still in Savings •• 3108</span>
          <span ref={at("safeText")} className="text-[15px] font-semibold tabular-nums" />
        </div>

        <div ref={at("unsure")} className="absolute inset-x-[34px] top-[340px]">
          <p className="text-[34px] font-semibold leading-[40px] tracking-[-0.03em]">Not sure yet</p>
          <p className="text-balance pt-[8px] text-[17px] leading-[24px] text-white/80">Your bank hasn’t answered. Don’t pay again, or you might pay twice.</p>
        </div>
        <div ref={at("either")} className={`absolute left-[20px] top-[486px] flex h-[68px] w-[320px] items-center gap-[12px] rounded-[26px] px-[16px] text-left ${TILE}`}>
          <MiniCap size={42}><Icon d={CLOCK} size={19} width={2} /></MiniCap>
          <span className="flex-1 text-[15px] font-medium leading-[20px]">They’ll get it,<br />or you’ll get it back</span>
          <span ref={at("eitherText")} className="text-[15px] font-semibold tabular-nums" />
        </div>
      </div>

      {button("look", 628, () => stage.sim.look(), false, "Look under the cap")}
      {button("done", 692, () => stage.sim.done(), true, "Done")}
      {button("keep", 660, () => stage.sim.keep(), false, "Cheers")}
      {button("retry", 628, () => stage.sim.retry(), false, "Try again")}
      {button("later", 692, () => stage.sim.later(), true, "Not now")}
      {button("park", 628, () => stage.sim.park(), false, "Tell me when it answers")}

      <button
        ref={at("gift")} type="button" data-sound="none" aria-label="Flick the cap" {...flick}
        onClick={(e) => {
          if (e.detail) return;
          stage.takeOver();
          stage.sim.toss();
        }}
        className="piece-focus absolute size-[232px] touch-none cursor-grab rounded-full outline-white! active:cursor-grabbing" style={{ left: GIFT.x - 116, top: GIFT.y - 116 }}
      />

      <Splash stage={stage} read={() => (stage.sim.spill ? [stage.sim.spill] : [])} />
      <Cap
        stage={stage} under={() => rupees(stage.sim.prize)} pose={(u, k) => stage.sim.poseCap(u, k, now.current)}
        at={() => (stage.sim.hidden ? null : [stage.sim.x.x, stage.sim.y.x, clamp(stage.sim.there.x, 0, 1)])}
      />

      <div ref={at("island")} aria-hidden className="pointer-events-none absolute top-[12px] z-40 overflow-hidden bg-black text-white">
        <span ref={at("tuck")} className="absolute left-0 top-0 origin-top-left">
          <span ref={at("tuckCap")} className="block"><MiniCap size={48} metal="gold">
            <span ref={at("tuckRupee")} className="absolute text-[24px] font-bold">₹</span>
            <span ref={at("tuckTick")} className="absolute text-[#4be37a]"><Icon d={ICON.check} size={24} width={3} /></span>
          </MiniCap></span>
        </span>
        <span ref={at("tuckText")} className="absolute left-[80px] top-[37px] whitespace-nowrap text-left">
          <span className="block text-[16px] font-semibold leading-[20px]">Paid</span>
          <span ref={at("tuckTo")} className="block text-[14px] leading-[18px] text-white/70" />
        </span>
        <span ref={at("tuckMuch")} className="absolute right-0 top-0 origin-top-right text-[20px] font-semibold leading-[28px] tabular-nums" />
        <span ref={at("faceid")} className="absolute inset-0 grid place-items-center"><Icon d={FACEID} size={74} width={1.15} /></span>
        <span ref={at("isyou")} className="absolute inset-0 grid place-items-center"><Icon d={ICON.check} size={62} width={2} /></span>
      </div>
      <span ref={at("veil")} aria-hidden className="pointer-events-none absolute inset-0 z-50 bg-black opacity-0" />
    </Handset>
  );
}

type Script = Pick<Piece<ClinkSim>, "demo" | "marks" | "duration" | "poster">;

/** A finger, tapping something on the screen. */
const taps = (d: Parameters<Piece<ClinkSim>["demo"]>[0], s: ClinkSim) => (t: number, x: number, y: number, down: (on: boolean) => void, act: () => void, hold = 0.14) => {
  d.at(t - 0.55, () => {
    s.finger.at(x + 56, y + 74 - SCREEN);
    s.finger.to(x, y - SCREEN);
    s.finger.show(true);
  });
  d.at(t, () => {
    s.finger.press(true);
    down(true);
  });
  d.at(t + hold, () => {
    s.finger.press(false);
    down(false);
    act();
  });
  d.at(t + hold + 0.3, () => s.finger.show(false));
};
const drags = (d: Parameters<Piece<ClinkSim>["demo"]>[0], s: ClinkSim) => (t: number, long = 0.75) => {
  const y = SLOT.y - SCREEN;
  d.at(t - 0.5, () => {
    s.finger.to(SLOT.x + 2, y + 4);
    s.finger.show(true);
  });
  d.at(t, () => {
    s.finger.press(true);
    s.grabAt(SLOT.x);
  });
  d.during(t + 0.08, t + 0.08 + long, (p) => {
    if (!s.held) return;
    const x = lerp(SLOT.x, END, easeInOut(p) * 0.97);
    s.finger.at(x, y + 4);
    s.move(x);
  });
  d.at(t + 0.3 + long, () => {
    s.finger.press(false);
    s.letGo();
  });
  d.at(t + 0.5 + long, () => s.finger.show(false));
};
const opens = (d: Parameters<Piece<ClinkSim>["demo"]>[0], s: ClinkSim) => (t: number) => {
  taps(d, s)(t, 186, 660, (on) => s.hold("look", on), () => s.look());
  const go = t + 1.7, y = GIFT.y - SCREEN;
  d.at(go - 0.5, () => {
    s.finger.at(236, y + 130);
    s.finger.to(184, y + 36);
    s.finger.show(true);
  });
  d.at(go, () => {
    s.finger.press(true);
    s.take(184, GIFT.y + 36);
  });
  d.during(go + 0.06, go + 0.26, (p) => {
    if (!s.grabbed) return;
    const at = GIFT.y + 36 + 26 * Math.sin(Math.min(1, p * 2.4) * Math.PI) * (p < 0.42 ? 1 : 0) - 190 * norm(p, 0.4, 1) ** 1.6;
    s.finger.at(184, at - SCREEN);
    s.pull(184, at);
  });
  d.at(go + 0.27, () => {
    s.finger.press(false);
    s.grabbed = false;
    s.toss(1700);
  });
  d.at(go + 0.5, () => s.finger.show(false));
  taps(d, s)(go + 4.0, 186, 690, (on) => s.hold("keep", on), () => s.keep());
};

/** Some keys, one after another. The last one takes it back. */
const types = (d: Parameters<Piece<ClinkSim>["demo"]>[0], s: ClinkSim) => (t: number, keys: number[]) => keys.forEach((key, i) => {
  const at = t + i * 0.46, [x, y] = keyAt(key);
  d.at(at - 0.4, () => {
    if (!i) s.finger.at(250, 640 - SCREEN);
    s.finger.to(x + 4, y + 4 - SCREEN);
    s.finger.show(true);
  });
  d.at(at, () => {
    s.finger.press(true);
    s.pad.hold(key);
  });
  d.at(at + 0.11, () => {
    s.finger.press(false);
    s.pad.let();
  });
});
/** A slide that goes here, and then there, and then lets go. */
const wavers = (d: Parameters<Piece<ClinkSim>["demo"]>[0], s: ClinkSim) => (t: number, ...legs: [long: number, to: number, stay: number][]) => {
  const y = SLOT.y - SCREEN + 4;
  d.at(t - 0.5, () => {
    s.finger.to(SLOT.x + 2, y);
    s.finger.show(true);
  });
  d.at(t, () => {
    s.finger.press(true);
    s.grabAt(SLOT.x);
  });
  let at = t + 0.08, was = 0;
  for (const [long, to, stay] of legs) {
    const from = was;
    d.during(at, at + long, (p) => {
      if (!s.held) return;
      const x = lerp(SLOT.x, END, lerp(from, to, easeInOut(p)));
      s.finger.at(x, y);
      s.move(x);
    });
    at += long + stay;
    was = to;
  }
  d.at(at, () => {
    s.finger.press(false);
    s.letGo();
  });
  d.at(at + 0.3, () => s.finger.show(false));
};

const whole: Script = {
  duration: 21.4,
  marks: [[0.9, "Pop it off"], [1.2, "Scan"], [3.9, "Type it"], [5.9, "Slide"], [7.2, "Is it you?"], [9.4, "Paid"], [11.7, "Look under it"], [14.4, "You won"], [18, "Cheers"]],
  poster: 0.6,
  demo(d, s) {
    d.at(0.02, () => s.clean());
    taps(d, s)(0.95, 186, 250, (on) => s.press(on), () => s.open(), 0.2);
    d.at(2, () => s.forget());
    types(d, s)(4.25, [1, 3, 10]);
    drags(d, s)(6);
    opens(d, s)(11.7);
  },
};

const no: Script = {
  duration: 11.2,
  marks: [[0.7, "Slide"], [1.9, "Is it you?"], [4, "Not paid"], [6.6, "Try again"], [8.2, "Paid"]],
  poster: 5.4,
  demo(d, s) {
    d.at(0.02, () => s.clean());
    drags(d, s)(0.75);
    taps(d, s)(6.6, 186, 660, (on) => s.hold("retry", on), () => s.retry());
    d.at(10.8, () => s.fade());
  },
};

/* When it isn't that simple. */
const cases: Record<string, Script> = {
  no,
  silent: {
    duration: 14.2,
    marks: [[0.7, "Slide"], [2.9, "Nothing yet"], [5.5, "Not sure"], [8.4, "Put it away"], [11.5, "It went through"]],
    poster: 7,
    demo(d, s) {
      d.at(0.02, () => s.clean());
      drags(d, s)(0.75);
      taps(d, s)(8.2, 186, 660, (on) => s.hold("park", on), () => s.park());
      d.at(13.8, () => s.fade());
    },
  },
  twice: {
    duration: 10.6,
    marks: [[0.4, "Scan it again"], [1.6, "Type it"], [4.8, "Never mind"], [6.4, "It went through"]],
    poster: 3.6,
    demo(d, s) {
      d.at(0.02, () => s.clean());
      types(d, s)(1.9, [1, 3, 10]);
      taps(d, s)(5, 38, 80, () => {}, () => s.rest());
      d.at(6.6, () => s.hear());
      d.at(10.2, () => s.fade());
    },
  },
  short: {
    duration: 8.6,
    marks: [[0.6, "Type it"], [2.4, "Too much"], [3.4, "Slide anyway"], [5, "Take one off"]],
    poster: 3,
    demo(d, s) {
      d.at(0.02, () => s.clean());
      types(d, s)(0.9, [1, 3, 10, 10]);
      wavers(d, s)(3.6, [0.5, 0.2, 0.2]);
      types(d, s)(5.4, [11]);
      d.at(6.2, () => s.finger.show(false));
      d.at(8.2, () => s.fade());
    },
  },
  early: {
    duration: 8.8,
    marks: [[0.8, "Half way"], [2, "Let go"], [3.4, "All the way"], [5, "And back"], [6, "Let go"]],
    poster: 4.8,
    demo(d, s) {
      d.at(0.02, () => s.clean());
      wavers(d, s)(0.9, [0.8, 0.55, 0.3]);
      wavers(d, s)(3.5, [0.8, 0.97, 0.7], [0.7, 0.3, 0.2]);
      d.at(8.4, () => s.fade());
    },
  },
  dark: {
    duration: 8.6,
    marks: [[0.9, "Scan"], [2.3, "It’s too dark"], [3.6, "Light"], [4.7, "Found it"]],
    poster: 2.9,
    demo(d, s) {
      d.at(0.02, () => s.clean());
      taps(d, s)(0.95, 186, 250, (on) => s.press(on), () => s.open(), 0.2);
      taps(d, s)(3.6, 226, 682, () => {}, () => s.shine());
      d.at(8.2, () => s.fade());
    },
  },
};

const common = {
  tracks: [
    { label: "Cap", read: (s: ClinkSim) => 420 - s.y.x, show: px },
    { label: "Slide", read: (s: ClinkSim) => s.slid, show: pct },
    { label: "Light", read: (s: ClinkSim) => s.glow.much.x + s.glow.lamp.x, show: pct },
  ],
  room: ROOM,
  /** The top of the phone, where it all happens. */
  crop: { x: -32, y: -412, w: 424, h: 520 },
  View: ClinkView,
};

/** Most of these get straight to the point. */
export const clink: Piece<ClinkSim> = { id: "clink", ...common, ...whole, cases, create: (v) => new ClinkSim(v, ["silent", "twice", "no", "short", "early"].includes(v.case) ? "amount" : "home") };

export const cashback: Piece<ClinkSim> = {
  id: "cashback", ...common,
  duration: 9.6,
  marks: [[1.2, "Look under it"], [2.9, "Flick"], [4, "You won"], [6.9, "Cheers"]],
  poster: 5,
  create: (v) => new ClinkSim(v, "paid"),
  demo(d, s) {
    d.at(0.02, () => s.clean());
    opens(d, s)(1.2);
    d.at(9.2, () => s.fade());
  },
};

export const declined: Piece<ClinkSim> = { id: "declined", ...common, ...no, create: (v) => new ClinkSim(v, "amount") };
