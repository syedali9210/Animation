"use client";
import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { clamp, lerp, mixHex, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Demo, Piece, Script, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { AMBER, GLYPH, GREEN, INK, RED, RING, Says, SOFT, SYSTEM } from "./appkit";
import { fit, Later, Roll } from "./claykit";
import { Handset, SCREEN } from "./handset";
import { click, Finger, Icon, ICON, pct, px, useDrag } from "./kit";
import { ROOM } from "./phone";
import { between, corner, curb, directions, drawRider, drawTown, drawWay, Way, type P, type View } from "./town";

/*
 * Where your order is.
 *
 * There's one big thing on it, and it's whatever you need next. While you're waiting, that's how long. Once they're here, it's
 * the PIN. The bar with the four steps on it turns into that, because there are four of those too.
 */

const FOUR = [0, 1, 2, 3];
const GOODS = [
  { id: "avocados", name: "Avocados", many: 2, price: 129 },
  { id: "eggs", name: "Brown eggs", many: 1, price: 75 },
  { id: "tomatoes", name: "Tomatoes", many: 1, price: 38 },
] as const;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const SUM = rupees(GOODS.reduce((sum, g) => sum + g.many * g.price, 0));
const PIN = "4821", HEARD = "7", PLATE = "KA 05 8842";
/** What you might want to tell them, and what they say. */
const SAY = [["Don’t ring the bell", "“OK, I won’t”"], ["I’ll come out", "“See you there”"]] as const;

/* In minutes. */
const START = 8 * 60 + 16, PACK = 1.6, RIDE = 6.4;
const oclock = (m: number) => `${Math.floor((START + m) / 60)}:${String(Math.floor(START + m) % 60).padStart(2, "0")}`;
/** You can't hear from them in between. */
const DEAF = [3.6, 7.1] as const;

/* In the town's own points. */
const via = (...list: P[]) => list.map(corner);
const SHOP = between(corner([380, 360]), corner([500, 360]), 0.1), HOME = between(corner([630, 1010]), corner([760, 1010]), 0.6);
const THERE = [SHOP, ...via([500, 360], [500, 490], [500, 620], [500, 740], [500, 870], [630, 870], [630, 1010]), HOME];
/** If Park Road's closed, and where that is. */
const ROUND = [...via([500, 490], [380, 490], [380, 620], [380, 740], [380, 870], [500, 870], [630, 870], [630, 1010]), HOME];
const SHUT = between(corner([500, 620]), corner([500, 740]), 0.3), STOP = 318;
/** Where the map thinks you live, when it's wrong. It's the back of the house. */
const BACK = between(HOME, between(corner([630, 1150]), corner([760, 1150]), 0.6), 0.64);

/** Where the top of the sheet is. */
const SMALL = 507, LARGE = 143;
/** Where the middle of the map is, and how far you can push it. */
const MID = 290, EDGE = 190;
const ISLE = { plain: [118, 34], busy: [196, 36], big: [340, 112] } as const;
const PIN_AT = { x: 22, y: 50 };

const USUAL: Values = { case: "usual", big: "need", pace: 1, follow: 0.9, response: 0.42, damping: 0.86, swell: 0.68 };

type Kind = "usual" | "late" | "quiet" | "signal" | "lost" | "misheard";
type State = "packing" | "riding" | "lost" | "here" | "delivered" | "cancelled";
/** How far through it you come in. */
const FROM: Record<Kind, number> = { usual: 0, late: 2.4, quiet: 2.6, signal: 2.6, lost: 6.6, misheard: 7 };

/** For small things. If you'd rather nothing moved, they just change. */
const ease = (s: Spring, dt: number, response: number, damping = 1) => (motion.reduced ? s.jump(s.target) : s.step(dt, response, damping));
/** Slower and slower, and never quite there. */
const give = (over: number, most: number) => (over * most) / (over + most);
const soft = (n: number) => (Math.abs(n) > EDGE ? Math.sign(n) * (EDGE + give(Math.abs(n) - EDGE, 60)) : n);

export class TrackSim implements Sim {
  finger = new Finger(180, 300);
  cue?: (name: string, p?: number) => void;
  state: State = "packing";
  since = 0;
  t = 0;
  private quiet = 0;
  private soon = new Later();
  /** Goes up whenever something that was going to happen isn't any more. */
  private round = 0;

  /* Getting here. */
  time = 0;
  /** When they said, and when they'd said before that. */
  due = PACK + RIDE;
  was = 0;
  way = new Way(THERE);
  /** How far along it they are, and how far along you can see they are. */
  far = 0;
  seen = new Spring(0);
  turn = new Spring(0);
  private been = 0;
  private speed = 1;
  private stuck = 0;
  /** The way they were going to go. */
  old: P[] = [];
  drawn = new Tween(1);
  on = new Spring(1);
  gray = new Spring(0);
  /** Who hasn't got any signal. */
  deaf: "" | "you" | "them" = "";
  heard = 0;

  /* The map. */
  cam = { x: new Spring(0), y: new Spring(0), z: new Spring(0) };
  pan = { x: new Spring(0), y: new Spring(0) };
  off = new Spring(0);
  private looking: { x: number; y: number; fx: number; fy: number } | null = null;
  private flick = { x: 0, y: 0, lx: 0, ly: 0 };
  pin: P = HOME;
  up = new Spring(0);
  taken: { x: number; y: number; from: P } | null = null;

  /* What it says. */
  title = new Says();
  by = new Says();
  sub = new Says();
  ask = new Says();
  pill = new Says();
  number = new Spring(8);
  mode = { mins: new Spring(1), time: new Spring(0), ask: new Spring(0), about: new Spring(0), pill: new Spring(0) };
  bars = FOUR.map(() => new Spring(0));
  /** The four steps, turning into the four figures. */
  box = FOUR.map(() => new Spring(0));
  lit = FOUR.map(() => new Spring(0));
  join = new Spring(0);
  tick = new Tween(0);
  typed = 0;
  wrong = false;
  private missed = false;
  no = new Spring(0);
  /** You've said you want to cancel, and it's asked if you're sure. */
  sure = 0;
  calling = 0;
  said = new Set<number>();
  private reply = "";

  /* The sheet. */
  top = new Spring(SMALL);
  private hold: { y: number; from: number; moved: boolean } | null = null;
  private last = 0;
  private rate = 0;

  /* Putting it away. It goes in the island. */
  away = false;
  fold = new Spring(0);
  card = { x: new Spring(0), y: new Spring(0), w: new Spring(360), h: new Spring(783) };
  pulling = false;
  private pulled = { x: 0, y: 0, up: 0, speed: 0, last: 0 };
  isle = { w: new Spring(ISLE.plain[0]), h: new Spring(ISLE.plain[1]), big: new Spring(0) };
  push = new Spring(0);
  private loud = 0;
  private pressed = 0;
  private held = false;
  v = { ...USUAL };

  constructor(private given: Values) {
    Object.assign(this.v, given);
    this.clean();
    this.drawn.jump(1);
    this.on.jump(1);
    this.settle();
  }

  get kind() {
    return this.v.case as Kind;
  }
  get busy() {
    return this.quiet < 14;
  }
  get opened() {
    return this.top.target < SMALL - 1;
  }
  /** How long, in minutes. */
  get eta() {
    return this.state === "packing" ? PACK - this.time + this.way.length / this.speed : this.stuck + (this.way.length - this.far) / this.speed;
  }
  get mins() {
    return Math.max(1, Math.ceil(this.eta - 0.02));
  }
  get clock() {
    return oclock(this.time);
  }
  cancel() {
    this.push.target = 0;
    this.hold = null;
    this.held = false;
    if (this.looking) this.unlook();
    if (this.pulling) this.unpull();
    if (this.taken) this.drop();
  }
  private then(wait: number, fn: () => void) {
    const { round } = this;
    this.soon.in(wait, () => round === this.round && fn());
  }
  private go(state: State) {
    this.state = state;
    this.since = this.sure = 0;
    this.round++;
  }

  /** A new order. */
  clean() {
    const from = FROM[this.kind];
    this.go(from < PACK ? "packing" : "riding");
    this.pin = this.kind === "lost" ? BACK : HOME;
    this.way = new Way(this.kind === "lost" ? directions(SHOP, BACK) : THERE);
    this.speed = this.way.length / RIDE;
    this.time = from;
    this.far = Math.max(0, from - PACK) * this.speed;
    this.seen.jump(this.far);
    this.turn.jump(this.way.at(this.far).turn);
    this.due = PACK + RIDE;
    this.was = this.been = this.stuck = this.typed = this.calling = 0;
    this.wrong = this.missed = false;
    this.deaf = "";
    this.old = [];
    this.said.clear();
    this.reply = "";
    this.top.target = SMALL;
    this.put(false, true);
    this.pan.x.target = this.pan.y.target = 0;
    this.drawn.jump(motion.reduced ? 1 : 0);
    this.drawn.go(1, 0.9);
    this.on.jump(0);
  }
  /** As if it had been like this all along. */
  private settle() {
    this.frame();
    this.aim();
    for (const s of [...Object.values(this.cam), ...Object.values(this.mode), ...this.bars, this.number, this.top]) s.jump(s.target);
  }

  /* Getting here. */
  private arrive() {
    if (this.kind === "lost" && this.pin === BACK) {
      this.go("lost");
      this.been = this.way.length;
      return this.cue?.("reply");
    }
    this.meet();
  }
  private meet() {
    this.go("here");
    this.seen.target = this.far = this.way.length;
    this.deaf = "";
    this.cue?.("bell");
    if (this.away) this.loud = 99;
    else this.top.target = SMALL;
    this.then(this.kind === "misheard" ? 2.6 : 4.3, () => this.key(0));
  }
  /** They're putting your PIN in. */
  private key(i: number) {
    if (i === 3 && this.kind === "misheard" && !this.missed) {
      this.missed = this.wrong = true;
      this.cue?.("no");
      if (!motion.reduced) this.no.v = 230;
      return this.then(3, () => {
        this.wrong = false;
        this.then(0.8, () => this.key(3));
      });
    }
    this.typed = i + 1;
    this.cue?.("key");
    this.then(i < 3 ? 0.4 : 0.55, () => (i < 3 ? this.key(i + 1) : this.finish()));
  }
  private finish() {
    this.go("delivered");
    this.tick.jump(0);
    this.cue?.("done");
    this.then(0.3, () => this.tick.go(1, 0.34));
    if (this.away) this.loud = 3;
    this.then(8, () => this.clean());
  }
  /** Park Road's closed. */
  private detour() {
    const { x, y } = this.way.at(this.far);
    // Up to where it meets the new one.
    this.old = this.way.rest(this.far).slice(0, 4);
    this.been = this.far;
    this.way = new Way([[x, y], ...ROUND]);
    this.far = 0;
    this.seen.jump(0);
    this.stuck = 0.7;
    this.drawn.jump(motion.reduced ? 1 : 0);
    this.drawn.go(1, 0.9);
    this.was = this.due;
    this.due = Math.ceil(this.time + this.eta);
    this.cue?.("off");
  }
  /** Never mind, then. Press it twice. */
  quit() {
    this.quiet = 0;
    if (this.state === "cancelled") return this.clean();
    if (this.state === "lost") return this.meet();
    if (!this.was || this.state !== "riding") return;
    if (!this.sure) {
      this.sure = 4;
      return this.cue?.("tap");
    }
    // It's where the first one was, so it ignores the second half of a double tap.
    if (this.sure > 3.55) return;
    this.go("cancelled");
    this.cue?.("shut");
    this.then(9, () => this.clean());
  }
  got() {
    if (this.state !== "delivered") return;
    this.quiet = 0;
    this.cue?.("tap");
    this.clean();
  }
  call() {
    this.quiet = 0;
    this.calling = this.calling > 0 ? 0 : 5;
    this.cue?.(this.calling ? "on" : "off");
  }
  say(i: number) {
    if (this.said.has(i)) return;
    this.quiet = 0;
    this.said.add(i);
    this.cue?.("send");
    this.soon.in(1.5, () => {
      this.reply = SAY[i][1];
      this.cue?.("reply");
      this.soon.in(3.4, () => (this.reply = ""));
    });
  }

  /* Showing them where you live. */
  take(x: number, y: number) {
    if (this.state !== "lost") return;
    this.quiet = 0;
    this.taken = { x, y, from: this.pin };
    this.up.target = 1;
    this.cue?.("pop");
  }
  move(x: number, y: number) {
    const { taken } = this;
    if (!taken) return;
    this.quiet = 0;
    const { zoom } = this.view;
    this.point([taken.from[0] + (x - taken.x) / zoom, taken.from[1] + (y - taken.y) / zoom]);
  }
  /** With the arrow keys. */
  nudge(x: number, y: number) {
    if (this.state !== "lost") return;
    this.quiet = 0;
    const { zoom } = this.view;
    this.point([this.pin[0] + x / zoom, this.pin[1] + y / zoom]);
  }
  private point(to: P) {
    const { x, y } = this.way.at(this.seen.x);
    this.pin = to;
    this.way = new Way(directions([x, y], to));
    this.far = 0;
    this.seen.jump(0);
    this.drawn.jump(1);
  }
  drop() {
    this.taken = null;
    this.up.target = 0;
    if (this.state !== "lost") return;
    this.quiet = 0;
    // That's where they are.
    if (this.way.length < 50) return this.cue?.("off");
    this.go("riding");
    this.due = Math.ceil(this.time + this.eta);
    this.cue?.("send");
  }

  /* Looking round. */
  look(x: number, y: number) {
    this.quiet = 0;
    this.looking = { x, y, fx: this.pan.x.x, fy: this.pan.y.x };
    this.flick = { x: 0, y: 0, lx: this.pan.x.x, ly: this.pan.y.x };
  }
  lookTo(x: number, y: number) {
    const l = this.looking;
    if (!l) return;
    this.pan.x.jump(soft(l.fx + x - l.x));
    this.pan.y.jump(soft(l.fy + y - l.y));
  }
  unlook() {
    this.looking = null;
    for (const a of ["x", "y"] as const) {
      const s = this.pan[a];
      if (!motion.reduced) s.v = clamp(this.flick[a], -2600, 2600);
      s.target = clamp(s.x + s.v * 0.16, -EDGE, EDGE);
    }
  }
  get strayed() {
    return Math.hypot(this.pan.x.target, this.pan.y.target) > 22;
  }
  recenter() {
    this.quiet = 0;
    this.pan.x.target = this.pan.y.target = 0;
  }

  /* The sheet. */
  open(on: boolean) {
    this.quiet = 0;
    if (on !== this.opened) this.cue?.(on ? "open" : "shut");
    this.top.target = on ? LARGE : SMALL;
  }
  grab(y: number) {
    this.quiet = 0;
    this.hold = { y, from: this.top.x, moved: false };
    this.last = this.top.x;
    this.rate = 0;
  }
  drag(y: number) {
    const { hold } = this;
    if (!hold) return;
    if (!hold.moved && Math.abs(y - hold.y) < 6) return;
    if (!hold.moved) {
      // From here, so it doesn't jump.
      hold.moved = true;
      hold.y = y;
      hold.from = this.top.x;
    }
    const to = hold.from + y - hold.y;
    this.top.x = to < LARGE ? LARGE - give(LARGE - to, 46) : to > SMALL ? SMALL + give(to - SMALL, 46) : to;
  }
  release() {
    const { hold } = this;
    this.hold = null;
    if (!hold) return;
    if (!hold.moved) return this.open(!this.opened);
    this.top.v = clamp(this.rate, -3200, 3200);
    const to = this.top.x + this.top.v * 0.14 < (LARGE + SMALL) / 2;
    if (to !== this.opened) this.cue?.(to ? "open" : "shut");
    this.top.target = to ? LARGE : SMALL;
  }

  /* Up, and into the island. */
  pull(x: number, y: number) {
    if (this.away) return;
    this.pulling = true;
    this.quiet = 0;
    this.pulled = { x, y, up: 0, speed: 0, last: 0 };
  }
  pullTo(x: number, y: number) {
    if (!this.pulling) return;
    const p = this.pulled, up = p.y - y, rise = up > 0 ? up : -give(-up, 24), k = 1 - 0.6 * clamp(rise / 640, 0, 1), w = 360 * k, h = 783 * k, c = this.card;
    p.up = up;
    c.x.jump(180 - w / 2 + (x - p.x) * 0.7 * norm(rise, 0, 200));
    c.y.jump(rise > 0 ? 783 - rise * 0.67 - h : 0);
    c.w.jump(w);
    c.h.jump(h);
  }
  unpull() {
    const { up, speed } = this.pulled, go = speed > 420 || (up > 150 && speed > -200);
    this.pulling = false;
    if (go) {
      this.card.y.v = -speed * 0.5;
      this.card.h.v = -speed * 0.4;
    }
    this.put(go);
  }
  put(away: boolean, hush = false) {
    if (!hush) this.quiet = 0;
    if (away !== this.away && !hush) this.cue?.(away ? "shut" : "open");
    if (!away && this.fold.x > 0.9) {
      const { w, h } = this.isle, { card: c } = this;
      c.x.jump(180 - w.x / 2);
      c.y.jump(12);
      c.w.jump(w.x);
      c.h.jump(h.x);
    }
    this.away = away;
    this.loud = 0;
  }
  /** It's a button. Hold it down for more. */
  press(on: boolean) {
    if (on) {
      this.held = true;
      this.pressed = 0;
      this.push.target = 1;
      return;
    }
    this.push.target = 0;
    if (this.held && this.pressed < 0.35) this.put(false);
    this.held = false;
  }

  /* Where everything is. */
  get view(): View {
    const zoom = Math.exp(this.cam.z.x);
    return { x: 180 - this.cam.x.x * zoom + this.pan.x.x, y: MID - this.cam.y.x * zoom + this.pan.y.x - Math.max(0, SMALL - this.top.x) * 0.22, zoom };
  }
  /** On the screen. */
  spot([x, y]: P) {
    const v = this.view;
    return { x: v.x + x * v.zoom, y: v.y + y * v.zoom };
  }
  /** Everything that's still to come, as close up as it'll go. */
  private frame() {
    if (this.taken) return;
    const all = [...this.way.rest(Math.min(this.seen.target, this.way.length)), this.pin];
    if (this.state === "lost") all.push(HOME);
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
    this.cam.x.target = (l + r) / 2;
    this.cam.y.target = (t + b) / 2;
    this.cam.z.target = Math.log(clamp(Math.min(236 / Math.max(r - l, 1), 232 / Math.max(b - t, 1)), 0.34, 1.05));
  }
  private aim() {
    const { state: s, deaf, kind } = this, name = "Asha", late = this.was > 0, going = s === "packing" || s === "riding", need = this.v.big === "need";
    const ago = Math.floor(this.time - this.heard);
    this.title.set(
      this.calling > 0 ? `Calling ${name}`
      : s === "delivered" ? (late ? "A bit late, sorry" : this.time < PACK + RIDE + 0.5 ? "Right on time" : `Here at ${this.clock}`)
      : s === "cancelled" ? `${name}’s taking it back`
      : s === "lost" ? `${name}’s here, but can’t find you`
      : s === "here" ? (this.wrong ? "Say the last one again" : kind === "lost" && this.pin === BACK ? `${name}’s round the back` : `${name}’s at your door`)
      : deaf === "you" ? "You’re offline"
      : deaf === "them" ? `${name}’s phone has no signal`
      : s === "packing" ? "Packing your bag"
      : late && this.mins > 2 ? "Park Road’s closed. Taking a detour"
      : this.mins < 2 ? `${name}’s nearly there` : `${name}’s on the way`,
    );
    this.by.set(
      s === "delivered" ? `${SUM}, paid at the door`
      : s === "cancelled" ? "You won’t pay for it"
      : s === "lost" ? "Drag the pin to it"
      : s === "here" ? (!need ? "Your PIN’s with the order" : this.wrong ? `They put ${HEARD} instead of ${PIN[3]}` : "Tell them this PIN")
      : deaf === "you" ? `As of ${oclock(this.heard)}. Your PIN’s ${PIN}`
      : deaf === "them" ? (ago < 1 ? "Last seen just now" : `Last seen ${ago} min ago`)
      : this.sure ? "You won’t pay for it"
      : late ? `Here by ${oclock(this.due)}, not ${oclock(this.was)}` : `Here by ${oclock(this.due)}`,
    );
    this.sub.set(this.reply || "Blue scooter");
    if (s === "lost" || s === "cancelled") this.ask.set(s === "lost" ? "Where’s your door?" : "Order cancelled");
    this.pill.set(s === "lost" ? "I’ll come out" : s === "cancelled" ? "Order again" : this.sure ? "Yes, cancel" : "Cancel order");
    const m = this.mode;
    m.mins.target = (going && deaf !== "you") || (s === "here" && !need) ? 1 : 0;
    m.time.target = going && deaf === "you" ? 1 : 0;
    m.ask.target = s === "lost" || s === "cancelled" ? 1 : 0;
    m.about.target = deaf === "them" ? 1 : 0;
    m.pill.target = s === "lost" || s === "cancelled" || (s === "riding" && late && this.mins > 1) ? 1 : 0;
    this.number.target = s === "here" ? 0 : this.mins;
    const gone = this.been + this.seen.x, rode = gone / (gone + Math.max(0, this.way.length - this.seen.x));
    [1, going && s === "packing" ? clamp(this.time / PACK, 0, 1) : 1, s === "here" || s === "delivered" ? 1 : s === "packing" ? 0 : rode, s === "here" || s === "delivered" ? 1 : 0].forEach((p, i) => (this.bars[i].target = p));
  }

  step(dt: number) {
    // A minute only takes a second, so it nearly stops while you make up your mind.
    const v = Object.assign(this.v, this.given), m = (dt / v.pace) * (this.sure ? 0.06 : 1), calm = motion.reduced, r = v.response, d = v.damping;
    this.finger.step(dt);
    this.t += dt;
    this.since += dt;
    this.quiet = this.hold || this.looking || this.pulling || this.taken ? 0 : this.quiet + dt;
    this.soon.step(dt);
    this.sure = Math.max(0, this.sure - dt);
    this.calling = Math.max(0, this.calling - dt);

    /* Getting here. */
    if (this.state === "packing" || this.state === "riding") this.time += m;
    if (this.state === "packing" && this.time >= PACK) {
      this.go("riding");
      this.cue?.("tick");
    }
    if (this.state === "riding") {
      if (this.stuck > 0) this.stuck = Math.max(0, this.stuck - m);
      else this.far = Math.min(this.way.length, this.far + this.speed * m);
      if (this.kind === "late" && !this.was && this.far >= STOP) this.detour();
      const deaf = (this.kind === "quiet" || this.kind === "signal") && this.time > DEAF[0] && this.time < DEAF[1];
      if (deaf && !this.deaf) {
        this.deaf = this.kind === "signal" ? "you" : "them";
        this.heard = this.time;
        this.cue?.("off");
      } else if (!deaf && this.deaf) {
        this.deaf = "";
        this.cue?.("on");
      }
      if (this.far >= this.way.length) this.arrive();
    }
    // If you'd rather things didn't move, it only does once a minute.
    if (!this.deaf && (!calm || Math.floor(this.time) !== Math.floor(this.time - m) || this.far >= this.way.length)) this.seen.target = this.far;
    this.seen.step(dt, Math.abs(this.seen.target - this.seen.x) > 60 ? 1 : 0.3, 1);
    const facing = this.way.at(this.seen.x).turn;
    this.turn.target = facing + Math.PI * 2 * Math.round((this.turn.target - facing) / (Math.PI * 2));
    this.turn.step(dt, 0.4, 1);
    this.on.target = this.state === "delivered" ? 0 : 1;
    ease(this.on, dt, 0.5);
    this.gray.target = this.deaf || this.state === "cancelled" ? 1 : 0;
    ease(this.gray, dt, 0.4);
    this.drawn.step(dt);
    ease(this.up, dt, 0.26, 0.8);

    /* The map. */
    this.frame();
    for (const s of Object.values(this.cam)) s.step(dt, v.follow, 1);
    for (const a of ["x", "y"] as const) {
      const s = this.pan[a], l = a === "x" ? "lx" : "ly";
      if (this.looking) {
        this.flick[a] = lerp(this.flick[a], (s.x - this.flick[l]) / Math.max(dt, 1e-4), Math.min(1, dt * 16));
        this.flick[l] = s.x;
      } else s.step(dt, 0.5, 1);
    }
    this.off.target = this.strayed && !this.looking ? 1 : 0;
    ease(this.off, dt, 0.28, 0.9);

    /* What it says. */
    this.aim();
    for (const w of [this.title, this.by, this.sub, this.ask, this.pill]) w.step(dt);
    ease(this.number, dt, 0.5);
    for (const s of Object.values(this.mode)) ease(s, dt, 0.34);
    const door = (this.state === "here" && v.big === "need") || this.state === "delivered";
    FOUR.forEach((i) => {
      ease(this.bars[i], dt, 0.4);
      this.box[i].target = door && (calm || this.state === "delivered" || this.since > 0.1 + i * 0.04) ? 1 : 0;
      this.box[i].step(dt, r, 1);
      this.lit[i].target = door && (i < this.typed || this.state === "delivered") ? 1 : 0;
      ease(this.lit[i], dt, 0.2);
    });
    this.join.target = this.state === "delivered" ? 1 : 0;
    this.join.step(dt, r * 0.9, 1);
    this.tick.step(dt);
    this.no.step(dt, 0.16, 0.26);

    /* The sheet. */
    if (this.hold?.moved) {
      this.rate = lerp(this.rate, (this.top.x - this.last) / Math.max(dt, 1e-4), Math.min(1, dt * 18));
      this.last = this.top.x;
    } else this.top.step(dt, r, d);

    /* Up, and into the island. */
    if (this.pulling) {
      const p = this.pulled;
      p.speed += ((p.up - p.last) / dt - p.speed) * Math.min(1, dt * 14);
      p.last = p.up;
    } else {
      const c = this.card, [iw, ih] = ISLE.busy;
      [c.x.target, c.y.target, c.w.target, c.h.target] = this.away ? [180 - iw / 2, 12, iw, ih] : [0, 0, 360, 783];
      (Object.keys(c) as (keyof typeof c)[]).forEach((k) => c[k].step(dt, r * (k === "h" && this.away ? 0.9 : 1.06), this.away ? 0.94 : Math.max(d, 0.8)));
    }
    this.fold.target = this.away ? 1 : 0;
    this.fold.step(dt, this.away ? r * 0.95 : r * 0.75, 1);
    if (this.held) {
      this.pressed += dt;
      if (this.pressed >= 0.35 && this.loud <= 0) {
        this.loud = 4;
        this.cue?.("pop");
      }
    }
    this.loud = Math.max(0, this.loud - dt);
    const i = this.isle, size = !this.away ? "plain" : this.loud > 0 ? "big" : this.state === "cancelled" ? "plain" : "busy", [w, h] = ISLE[size];
    i.w.target = w;
    i.h.target = h;
    i.big.target = size === "big" ? 1 : 0;
    // It waits for the app to get there, and then it's knocked a bit wide.
    if (!this.away || this.fold.x > 0.8) {
      i.w.step(dt, this.away ? 0.48 : 0.26, this.away ? v.swell : 1);
      i.h.step(dt, this.away ? 0.48 : 0.26, this.away ? Math.min(1, v.swell + 0.08) : 1);
    }
    i.big.step(dt, this.away ? 0.32 : 0.1, 1);
    ease(this.push, dt, 0.18);
  }
}

const HOUSE = "M5 11.4 12 5.2l7 6.2M7.2 10v8.8h9.6V10";
const BAG = "M8.4 9V7.7a3.6 3.6 0 0 1 7.2 0V9M5.8 9h12.4l-.9 10.2H6.7Z";
const CHAT = "M12 5c-4.4 0-8 2.9-8 6.5 0 2 1.1 3.8 2.9 5-.1 1-.6 1.9-1.3 2.6 1.5-.1 2.8-.6 3.8-1.3.8.2 1.7.3 2.6.3 4.4 0 8-2.9 8-6.6S16.4 5 12 5Z";
const ARROW = "M19.5 4.5 4.5 10.7l6.6 2.2 2.2 6.6Z";
const SCOOTER = "M8.2 17.5h7.3M5.7 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM18 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM14 5.5h2.4L18 15M3.5 12.5h6.2c1.6 0 2.6 1.6 5.4 1.6M4.5 9.5h4.5";
const SHAPE = "M22 54S40 36.5 40 21a18 18 0 1 0-36 0c0 15.5 18 33 18 33Z";

/** The phone's other apps. None of them are bringing you anything. */
const APPS = [
  ["linear-gradient(#59a8ff,#1f74ec)", "#fff", ICON.sun],
  ["#fff", "#d92d20", "M5 6.5h14V19H5ZM5 10.5h14M9 4v4M15 4v4"],
  ["linear-gradient(#f6f7f9,#d5dae1)", "#2b3440", "M4 8.5h3.5L9 6h6l1.5 2.5H20v10H4ZM12 16.5a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6Z"],
  ["#16191e", "#fff", "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 7.5V12l3 2"],
  ["linear-gradient(#eef7e8,#c3e3b2)", "#2c6b33", "M4 6.5 9.5 4l5 2.5L20 4v13.5L14.5 20l-5-2.5L4 20ZM9.5 4v13.5M14.5 6.5V20"],
  ["linear-gradient(#ffe07a,#ffc21c)", "#6b4a00", "M6 4h12v16H6ZM9 8.5h6M9 12h6M9 15.5h3.5"],
  ["linear-gradient(#ff7a8c,#f0334f)", "#fff", ICON.music],
  ["#16191e", "#63dd90", "M4 18.5h16M6 15v-3M10 15V8M14 15v-5M18 15V5.5"],
] as const;
const DOCK = [
  ["linear-gradient(#6fe389,#23b24a)", "#fff", GLYPH.phone],
  ["linear-gradient(#63b4ff,#1c74f0)", "#fff", "M4 6.5h16v11H4ZM4 7.5l8 6 8-6"],
  ["linear-gradient(#f6f7f9,#dfe3e9)", "#1c74f0", "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM15 9l-1.7 4.3L9 15l1.7-4.3Z"],
  ["linear-gradient(#6fe389,#23b24a)", "#fff", CHAT],
] as const;
const AppIcon = ([bg, ink, d]: readonly [string, string, string]) => <span key={bg + d} className="grid size-[60px] place-items-center rounded-[15px] shadow-[0_1px_3px_#10182833]" style={{ background: bg, color: ink }}><Icon d={d} size={31} width={1.9} /></span>;

export function TrackView({ stage }: { stage: Stage<TrackSim> }) {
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
  /** The keyboard's waiting for something to be there. */
  const next = useRef<string | null>(null);
  const around = useDrag(stage, { down: (x, y) => stage.sim.look(x, y), move: (x, y) => stage.sim.lookTo(x, y), up: () => stage.sim.unlook() });
  const pulls = useDrag(stage, { down: (_, y) => stage.sim.grab(y), move: (_, y) => stage.sim.drag(y), up: () => stage.sim.release() });
  const moves = useDrag(stage, { down: (x, y) => stage.sim.take(x, y), move: (x, y) => stage.sim.move(x, y), up: () => stage.sim.drop() });
  const lift = useDrag(stage, { down: (x, y) => stage.sim.pull(x, y + SCREEN), move: (x, y) => stage.sim.pullTo(x, y + SCREEN), up: () => stage.sim.unpull() });
  const isle = useDrag(stage, { down: () => stage.sim.press(true), up: () => stage.sim.press(false) });

  const draw = () => {
    const { sim } = stage, c = el.current.map as unknown as HTMLCanvasElement, k = fit(c, 360, 600, stage.zoom), g = c.getContext("2d")!, view = sim.view, z = view.zoom;
    const dot = (p: P, r: number, fill: string, d: string, ink: string) => {
      g.setTransform(k, 0, 0, k, k * (view.x + p[0] * z), k * (view.y + p[1] * z));
      g.shadowColor = "#10182840";
      g.shadowBlur = 5 * k;
      g.shadowOffsetY = 1.5 * k;
      g.fillStyle = fill;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fill();
      g.shadowColor = "transparent";
      g.scale(r / 14, r / 14);
      g.translate(-9, -9);
      g.scale(0.75, 0.75);
      g.strokeStyle = ink;
      g.lineWidth = 2.1;
      g.lineCap = g.lineJoin = "round";
      g.stroke(new Path2D(d));
    };
    drawTown(g, k, 360, 600, view, SYSTEM);
    const { drawn } = sim, gone = sim.state === "cancelled" || sim.state === "delivered", rest = sim.way.rest(Math.min(sim.seen.x, sim.way.length - 26));
    if (sim.old.length && !gone) {
      g.globalAlpha = 0.9;
      drawWay(g, k, view, sim.old, { color: "#8d96a3", width: 4, dots: true });
    }
    g.globalAlpha = clamp(sim.on.x, 0, 1) * (gone ? 0 : 1);
    drawWay(g, k, view, rest, { color: mixHex(INK, "#8d96a3", clamp(sim.gray.x, 0, 1)), width: 6, upto: drawn.x });
    // Somewhere along here.
    if (sim.deaf === "them") {
      g.globalAlpha = 0.3;
      drawWay(g, k, view, sim.way.part(sim.seen.x, sim.far), { color: "#b86a00", width: 18, edge: 0 });
    }
    // The last bit, on foot.
    const door = curb(sim.pin).at, walk = Math.hypot(door[0] - sim.pin[0], door[1] - sim.pin[1]) * z;
    g.globalAlpha = 1;
    if (walk > 12 && !gone) drawWay(g, k, view, [door, sim.pin], { color: INK, width: 3.4, dots: true });
    // Not under the clock.
    g.globalAlpha = norm(sim.spot(SHOP).y, 60, 90);
    dot(SHOP, 13, "#ffffff", BAG, INK);
    g.globalAlpha = 1;
    if (sim.was) dot(SHUT, 12, RED, "M6.5 12h11", "#ffffff");
    const { x, y } = sim.way.at(Math.min(sim.seen.x, sim.way.length - 26)), o = clamp(sim.on.x, 0, 1);
    if (o > 0.01) {
      g.globalAlpha = o;
      drawRider(g, k, view.x + x * z, view.y + y * z, sim.turn.x, clamp(sim.gray.x, 0, 1));
    }
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
  };

  const paint = () => {
    const { sim } = stage, e = el.current as Record<string, HTMLElement>, { state, card: c } = sim;
    const fold = clamp(sim.fold.x, 0, 1), here = state === "here", done = state === "delivered", lost = state === "lost";

    /* The app, wherever it's got to, and what's behind it. */
    const gone = fold > 0.995, open = clamp((c.w.x - 196) / 164, 0, 1);
    e.card.style.transform = `translate(${c.x.x}px, ${c.y.x}px)`;
    e.card.style.width = `${c.w.x}px`;
    e.card.style.height = `${c.h.x}px`;
    e.card.style.borderRadius = `${Math.min(lerp(55 * (c.w.x / 360), 18, fold), c.h.x / 2)}px`;
    e.card.style.visibility = gone ? "hidden" : "";
    e.app.style.transform = `scale(${c.w.x / 360})`;
    e.app.style.opacity = String(1 - fold * (1 - norm(c.h.x, 60, 300)));
    e.desk.style.visibility = open > 0.999 && !sim.pulling ? "hidden" : "";
    e.icons.style.transform = `scale(${lerp(1, 0.86, open)})`;
    e.icons.style.opacity = String(1 - norm(open, 0.3, 1));
    if (!gone) draw();

    /* The map. */
    const p = sim.spot(sim.pin), up = clamp(sim.up.x, 0, 1.3);
    e.pin.style.transform = `translate(${p.x - PIN_AT.x}px, ${p.y - PIN_AT.y - 8}px)`;
    e.stem.style.transform = `translateY(${-up * 12 - (lost && !sim.taken && !motion.reduced ? Math.abs(Math.sin(sim.since * 3.4)) * 6 * norm(sim.since, 5.6, 4.6) : 0)}px) scale(${1 + up * 0.12})`;
    e.stem.style.color = lost ? "#0a66ff" : done ? GREEN : INK;
    e.house.setAttribute("d", done ? "M6.5 12.4 10.4 16.2 17.6 8.4" : HOUSE);
    e.pinShade.style.transform = `scale(${1 + up * 0.5})`;
    e.pin.inert = !lost;
    const top = sim.top.x;
    // Not `transform`, because pressing it makes it smaller, and that would move it.
    e.center.style.translate = `0 ${Math.min(top, SMALL + 20) - 60}px`;
    e.center.style.transform = `scale(${lerp(0.7, 1, sim.off.x)})`;
    show("center", clamp(sim.off.x, 0, 1));
    e.center.inert = !sim.off.target;

    /* The sheet. */
    e.sheet.style.transform = `translateY(${top}px)`;
    const box = FOUR.map((i) => clamp(sim.box[i].x, 0, 1)), join = clamp(sim.join.x, 0, 1), door = box[0];
    for (const [name, w] of [["title", sim.title], ["by", sim.by], ["sub", sim.sub]] as const) {
      const q = clamp(w.p.x, 0, 1);
      write(`${name}Now`, w.now);
      write(`${name}Was`, w.was);
      e[`${name}Now`].style.opacity = String(norm(q, 0.35, 1));
      e[`${name}Now`].style.transform = `translateY(${(1 - q) * 8}px)`;
      e[`${name}Was`].style.opacity = String(1 - norm(q, 0, 0.45));
      e[`${name}Was`].style.transform = `translateY(${q * -8}px)`;
    }
    const warn = sim.calling > 0 ? false : sim.deaf || lost || (sim.was > 0 && state === "riding" && sim.mins > 2);
    e.titleNow.style.color = here && sim.wrong ? RED : warn ? AMBER : INK;
    e.by.style.transform = `translateY(${lerp(114, 138, Math.max(door, join))}px)`;
    const { mode } = sim, m = clamp(mode.mins.x, 0, 1), about = clamp(mode.about.x, 0, 1);
    for (const [name, o] of [["mins", m], ["time", clamp(mode.time.x, 0, 1)], ["ask", clamp(mode.ask.x, 0, 1)]] as const) {
      show(name, norm(o, 0.3, 1));
      e[name].style.transform = `translateY(${(1 - o) * 10}px)`;
    }
    e.about.style.opacity = String(norm(about, 0.4, 1));
    e.count.style.transform = `translateX(${about * 77}px)`;
    e.count.style.color = mixHex(INK, SOFT, about);
    write("ask", sim.ask.now);
    write("due", oclock(sim.due));
    const pill = clamp(mode.pill.x, 0, 1);
    show("pill", pill);
    e.pill.inert = !mode.pill.target;
    write("pill", sim.pill.now);
    Object.assign(e.pill.style, state === "cancelled" ? { background: "#0a66ff", color: "#fff" } : sim.sure ? { background: "#fdeceb", color: "#b42318" } : { background: "#f0f2f5", color: INK });

    /* Four steps, or four figures. */
    FOUR.forEach((i) => {
      const q = box[i], lit = clamp(sim.lit[i].x, 0, 1), bad = i === 3 && sim.wrong, s = e[`seg${i}`].style, r = lerp(lerp(3, 18, q), 31, join), inner = lerp(r, 0, join);
      s.transform = `translate(${lerp(20 + i * 82, 20 + i * 80, join) + (i === 3 ? sim.no.x : 0)}px, ${lerp(lerp(148, 58, q), 62, join)}px)`;
      s.width = `${lerp(74, i < 3 ? 80.6 : 80, join)}px`;
      s.height = `${lerp(lerp(6, 70, q), 62, join)}px`;
      s.borderRadius = `${i ? inner : r}px ${i < 3 ? inner : r}px ${i < 3 ? inner : r}px ${i ? inner : r}px`;
      const full = clamp(sim.bars[i].x, 0, 1), paint = bad ? RED : mixHex(INK, GREEN, lit), fill = e[`fill${i}`].style;
      s.background = full > 0.99 ? paint : "#e3e6eb";
      fill.background = paint;
      fill.transform = `translateX(${(full - 1) * 100}%)`;
      const f = e[`fig${i}`];
      f.style.opacity = String(norm(q, 0.5, 1) * (1 - norm(join, 0, 0.4)));
      f.style.transform = `translateY(${(1 - q) * 10}px) scale(${1 + lit * (1 - lit) * 0.5})`;
      write(`fig${i}`, bad ? HEARD : PIN[i]);
    });
    show("bar", norm(join, 0.45, 1));
    e.bar.inert = !done;
    e.tick.style.strokeDashoffset = String(26 * (1 - sim.tick.x));

    /* Whoever's bringing it. */
    const call = sim.calling > 0;
    e.call.style.background = call ? RED : "#f0f2f5";
    e.call.style.color = call ? "#fff" : "#0a55d6";
    e.hang.style.transform = `rotate(${call ? 135 : 0}deg)`;
    label("call", call ? "Hang up" : "Call Asha");
    // There's no point, without any signal.
    for (const name of ["chat", "call", "chips"]) {
      e[name].style.opacity = sim.deaf === "you" ? "0.4" : "1";
      e[name].inert = sim.deaf === "you";
    }
    SAY.forEach(([text], i) => {
      const sent = sim.said.has(i);
      e[`say${i}`].style.color = sent ? GREEN : INK;
      e[`say${i}`].style.background = sent ? "#e6f4eb" : "#f0f2f5";
      e[`sent${i}`].style.display = sent ? "" : "none";
      label(`say${i}`, sent ? `Sent: ${text}` : `Tell Asha: ${text}`);
    });
    show("order", norm(SMALL - top, 30, 150));
    e.order.inert = !sim.opened;
    e.more.ariaExpanded = String(sim.opened);
    label("more", sim.opened ? "Hide your order" : "See your order");

    /* The island. */
    const { w, h, big } = sim.isle, wide = norm(w.x, 150, 196), large = clamp(big.x, 0, 1);
    e.isle.style.width = `${w.x}px`;
    e.isle.style.height = `${h.x}px`;
    e.isle.style.borderRadius = `${Math.min(h.x / 2, 40)}px`;
    e.isle.style.transform = `translateX(-50%) scale(${1 - sim.push.x * 0.03})`;
    e.isle.style.boxShadow = large > 0.01 ? `0 18px 40px -12px rgba(0,0,0,${0.5 * large})` : "";
    show("small", (sim.away ? wide : 0) * (1 - norm(large, 0, 0.4)));
    show("large", norm(large, 0.4, 1));
    const there = here || done;
    write("left", done ? "Delivered" : here ? "Here" : sim.deaf ? oclock(sim.due) : `${sim.mins} min`);
    for (const n of ["isleMark", "bigMark"]) {
      e[n].style.background = done ? "#1fa35c" : sim.deaf ? "#5b6472" : "#1769f5";
      e[n].querySelector("path")!.setAttribute("d", done ? ICON.check : SCOOTER);
    }
    write("isleTitle", sim.title.now);
    write("isleBy", sim.by.now);
    show("islePin", here ? 1 : 0);
    show("isleMins", there ? 0 : 1);
    write("isleMins", sim.deaf ? "" : `${sim.mins} min`);
    FOUR.forEach((i) => {
      const bad = i === 3 && sim.wrong;
      e[`isle${i}`].style.color = bad ? "#ff8a80" : mixHex("#ffffff", "#4ade80", clamp(sim.lit[i].x, 0, 1));
      write(`isle${i}`, bad ? HEARD : PIN[i]);
    });

    /* Only what you can see can be pressed. */
    const live: Record<string, boolean> = { isle: sim.away, lift: !sim.away, app: !sim.away };
    for (const name in live) {
      if (e[name].inert !== live[name]) continue;
      const focused = document.activeElement;
      if (!live[name] && stage.mode === "live" && e[name].contains(focused) && focused!.matches(":focus-visible")) next.current = name === "isle" ? "lift" : "isle";
      e[name].inert = !live[name];
    }
    if (next.current && !e[next.current].closest("[inert]")) {
      e[next.current].focus({ preventScroll: true });
      next.current = null;
    }
    label("isle", here ? `Asha’s at your door. Your PIN is ${[...PIN].join(" ")}. Open` : `${sim.title.now}. ${sim.by.now}. Open`);
    write("long", here ? `Your PIN is ${[...PIN].join(" ")}.` : done || lost || state === "cancelled" ? "" : sim.deaf === "you" ? `Here by ${oclock(sim.due)}.` : `${about ? "About " : ""}${sim.mins} ${sim.mins > 1 ? "minutes" : "minute"}.`);
    if (stage.mode === "live") write("news", here && !sim.wrong ? `Asha’s at your door. Tell them your PIN: ${[...PIN].join(" ")}.` : sim.deaf === "them" ? sim.title.now : `${sim.title.now}. ${sim.by.now}.${state === "lost" ? " Where’s your door?" : ""}`);
  };

  /** For a keyboard, which can't drag. */
  const enter = (fn: () => void) => (e: MouseEvent) => {
    if (e.detail) return;
    stage.takeOver();
    fn();
  };
  const round = `${RING} absolute grid size-[44px] touch-manipulation place-items-center rounded-full transition-transform duration-100 active:scale-95`;
  const line = "absolute inset-x-[20px] h-px bg-[#0d1117]/8";
  const says = (name: string, className: string) => ["Now", "Was"].map((when) => <span key={when} ref={at(name + when)} className={`absolute left-0 whitespace-nowrap ${className}`} />);
  return (
    <Handset
      stage={stage} paint={paint} time={() => stage.sim.clock} crowd={() => Math.max(norm(stage.sim.isle.w.x, 130, 180), stage.sim.deaf === "you" ? 1 : 0)}
      dark={() => [stage.sim.card.w.x < 250, stage.sim.card.w.x < 330]}
    >
      <div className="absolute inset-0 text-[#0d1117]" style={{ fontFamily: SYSTEM }}>
        <p ref={at("news")} role="status" className="sr-only" />

        {/* Everything else on the phone. */}
        <div ref={at("desk")} aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_60%_at_85%_0%,#ffc99a,transparent_62%),radial-gradient(120%_60%_at_0%_42%,#8db8ff,transparent_70%),linear-gradient(#a9b9ec,#4a63ad)]">
          <div ref={at("icons")} className="absolute inset-0">
            <div className="absolute inset-x-[26px] top-[148px] grid grid-cols-4 justify-items-center gap-y-[30px]">{APPS.map(AppIcon)}</div>
            <div className="absolute inset-x-[14px] bottom-[34px] flex h-[88px] items-center justify-between rounded-[36px] bg-white/25 px-[16px]">{DOCK.map(AppIcon)}</div>
          </div>
        </div>

        <div ref={at("card")} className="absolute left-0 top-0 overflow-hidden bg-black will-change-transform">
          <div ref={at("app")} className="absolute left-0 top-0 h-[783px] w-[360px] origin-top-left overflow-hidden bg-[#f5f3ee]">
            <canvas ref={at("map")} aria-hidden className="absolute left-0 top-0 h-[600px] w-[360px]" />
            <span aria-hidden className="absolute inset-x-0 top-0 h-[72px] bg-[linear-gradient(#f5f3eef2,#f5f3eeb3_55%,#f5f3ee00)]" />
            <div {...around} className="absolute inset-x-0 top-0 h-[600px] cursor-grab touch-none active:cursor-grabbing" />
            <button
              ref={at("pin")} type="button" data-sound="none" aria-label="Your door. Drag it, or use the arrow keys and press Enter." {...moves}
              onKeyDown={(e: KeyboardEvent) => {
                const way = { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, -9], ArrowDown: [0, 9] }[e.key];
                if (!way) return;
                e.preventDefault();
                e.stopPropagation();
                stage.takeOver();
                stage.sim.nudge(way[0], way[1]);
              }}
              onClick={enter(() => stage.sim.drop())}
              className={`${RING} absolute left-0 top-0 h-[58px] w-[44px] cursor-grab touch-none rounded-[14px] active:cursor-grabbing`}
            >
              <span ref={at("pinShade")} aria-hidden className="absolute bottom-[-3px] left-[13px] h-[6px] w-[18px] rounded-full bg-[#101828]/35 blur-[2px]" />
              <span ref={at("stem")} aria-hidden className="absolute left-0 top-[2px] block origin-bottom drop-shadow-[0_3px_5px_#10182840]">
                <svg viewBox="0 0 44 56" width="44" height="56"><path d={SHAPE} fill="currentColor" stroke="#fff" strokeWidth="2.5" /><g transform="translate(10 8.6)" fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path ref={at("house")} d={HOUSE} /></g></svg>
              </span>
            </button>
            <button type="button" data-sound="none" aria-label="Put it away" onClick={click(stage, () => stage.sim.put(true))} className={`${round} left-[16px] top-[62px] bg-white shadow-[0_2px_10px_#1018282e]`}><Icon d="m6.5 9.5 5.5 5.5 5.5-5.5" size={22} width={2.3} /></button>
            <button ref={at("center")} type="button" data-sound="none" aria-label="Back to Asha" onClick={click(stage, () => stage.sim.recenter())} className={`${round} right-[16px] top-0 bg-white text-[#0a55d6] shadow-[0_2px_10px_#1018282e] transition-none!`}><Icon d={ARROW} size={20} width={2} /></button>

            <div ref={at("sheet")} className="absolute inset-x-0 top-0 h-[760px] rounded-t-[32px] bg-white shadow-[0_-8px_30px_-8px_#10182838]">
              <div {...pulls} className="absolute inset-0 touch-none rounded-t-[32px]" />
              <button ref={at("more")} type="button" data-sound="none" {...pulls} onClick={enter(() => stage.sim.open(!stage.sim.opened))} className={`${RING} absolute left-1/2 top-0 h-[24px] w-[88px] -translate-x-1/2 touch-none rounded-full outline-offset-[-3px]!`}><span aria-hidden className="absolute left-[26px] top-[8px] h-[5px] w-[36px] rounded-full bg-[#0d1117]/15" /></button>

              <div className="pointer-events-none absolute inset-0">
                <p className="absolute left-[20px] top-[25px] text-[17px] font-semibold leading-[22px]">{says("title", "")}</p>
                <p ref={at("long")} className="sr-only" />
                <div ref={at("mins")} aria-hidden className="absolute left-[20px] top-[51px]">
                  <span ref={at("about")} className="absolute left-0 top-[21px] text-[26px] font-semibold leading-[32px] tracking-[-0.02em] text-[#5b6472]">about</span>
                  <span ref={at("count")} className="absolute left-0 top-0 flex"><span className="text-[60px] font-bold leading-none tracking-[-0.04em]"><Roll stage={stage} read={() => stage.sim.number.x} places={2} /></span><span className="pl-[7px] pt-[21px] text-[26px] font-semibold leading-[32px] tracking-[-0.02em]">min</span></span>
                </div>
                <p ref={at("time")} aria-hidden className="absolute left-[20px] top-[51px] flex"><span className="pr-[8px] pt-[21px] text-[26px] font-semibold leading-[32px] tracking-[-0.02em]">by</span><span ref={at("due")} className="text-[60px] font-bold leading-none tracking-[-0.04em] tabular-nums" /></p>
                <p ref={at("ask")} className="absolute left-[20px] top-[49px] w-[150px] text-[27px] font-bold leading-[31px] tracking-[-0.025em]" />
                <p ref={at("by")} className="absolute left-[20px] top-0 text-[15px] leading-[20px] text-[#5b6472]">{says("by", "")}</p>
                {FOUR.map((i) => (
                  <span key={i} ref={at(`seg${i}`)} aria-hidden className="absolute left-0 top-0 overflow-hidden">
                    <span ref={at(`fill${i}`)} className="absolute inset-0 rounded-[inherit]" />
                    <span ref={at(`fig${i}`)} className="absolute inset-0 grid place-items-center text-[40px] font-bold leading-none tracking-[-0.02em] text-white" />
                  </span>
                ))}
                <span className={`${line} top-[172px]`} />
                <span aria-hidden className="absolute left-[20px] top-[186px] grid size-[48px] place-items-center rounded-full bg-[#eef0f3] text-[20px] font-semibold text-[#3b4554]">A</span>
                <p className="absolute left-[80px] top-[188px] flex items-center gap-[8px] text-[17px] font-semibold leading-[22px]">Asha<span className="rounded-[5px] px-[5px] text-[12px] leading-[18px] tabular-nums shadow-[inset_0_0_0_1px_#0d111740]">{PLATE}</span></p>
                <p className="absolute left-[80px] top-[211px] text-[15px] leading-[20px] text-[#5b6472]">{says("sub", "")}</p>
              </div>
              <button ref={at("pill")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.quit())} className={`${RING} absolute right-[20px] top-[58px] h-[44px] touch-manipulation rounded-full px-[17px] text-[15px] font-semibold`} />
              <button ref={at("bar")} type="button" data-sound="none" aria-label="Delivered. Done" onClick={click(stage, () => stage.sim.got())} className={`${RING} absolute left-[20px] top-[62px] h-[62px] w-[320px] touch-manipulation rounded-full text-left text-white outline-offset-2!`}>
                <span aria-hidden className="absolute left-[12px] top-[12px] grid size-[38px] place-items-center rounded-full bg-white text-[#0e8345]"><svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path ref={at("tick")} d={ICON.check} strokeDasharray="26" /></svg></span>
                <span aria-hidden className="absolute left-[64px] top-[20px] text-[17px] font-semibold leading-[22px]">Delivered</span>
                <span aria-hidden className="absolute right-[24px] top-[20px] text-[16px] font-semibold leading-[22px]">Done</span>
              </button>
              <button ref={at("chat")} type="button" data-sound="none" aria-label="Message Asha" onClick={click(stage, () => stage.sim.open(true))} className={`${round} right-[72px] top-[188px] bg-[#f0f2f5] text-[#0a55d6]`}><Icon d={CHAT} size={22} width={2} /></button>
              <button ref={at("call")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.call())} className={`${round} right-[20px] top-[188px]`}><span ref={at("hang")} className="transition-transform duration-200"><Icon d={GLYPH.phone} size={22} width={2} /></span></button>

              <div ref={at("order")} className="pointer-events-none absolute inset-x-0 top-[250px]">
                <div ref={at("chips")} className="pointer-events-auto absolute left-[20px] top-0 flex gap-[8px]">
                  {SAY.map(([text], i) => <button key={text} ref={at(`say${i}`)} type="button" data-sound="none" onClick={click(stage, () => stage.sim.say(i))} className={`${RING} flex h-[44px] touch-manipulation items-center gap-[6px] whitespace-nowrap rounded-full px-[16px] text-[15px] font-semibold`}><span ref={at(`sent${i}`)}><Icon d={ICON.check} size={16} width={2.6} /></span>{text}</button>)}
                </div>
                <span className={`${line} top-[60px]`} />
                <p className="absolute left-[20px] top-[73px] text-[17px] font-semibold leading-[22px]">Your PIN<span className="block text-[15px] font-normal leading-[20px] text-[#5b6472]">They’ll ask for it at the door</span></p>
                <p className="absolute right-[20px] top-[78px] text-[24px] font-bold leading-[32px] tracking-[0.06em] tabular-nums">{PIN}</p>
                <span className={`${line} top-[130px]`} />
                <p className="absolute left-[20px] top-[143px] text-[17px] font-semibold leading-[22px]">To 12 Rose Lane</p>
                {GOODS.map((g, i) => (
                  <div key={g.id} className="absolute inset-x-[20px] flex h-[46px] items-center text-[16px] leading-[20px]" style={{ top: 172 + i * 46 }}>
                    <img src={`/goods/${g.id}.webp`} alt="" width={47} height={35} draggable={false} className="pointer-events-none mr-[12px] max-w-none select-none" />
                    {g.name}{g.many > 1 && <span className="pl-[6px] text-[#5b6472]">× {g.many}</span>}<span className="ml-auto font-medium tabular-nums">{rupees(g.many * g.price)}</span>
                  </div>
                ))}
                <p className="absolute inset-x-[20px] top-[322px] flex text-[16px] leading-[22px]">Pay at the door<span className="ml-auto font-semibold tabular-nums">{SUM}</span></p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <button ref={at("lift")} type="button" data-sound="none" aria-label="Put it away" {...lift} onClick={enter(() => stage.sim.put(true))} className={`${RING} absolute bottom-0 left-[80px] z-40 h-[30px] w-[200px] cursor-grab touch-none rounded-full active:cursor-grabbing`} />
      <button ref={at("isle")} type="button" data-sound="none" {...isle} onClick={enter(() => stage.sim.put(false))} className="piece-focus absolute left-1/2 top-[12px] z-40 touch-none overflow-hidden bg-black text-left text-white outline-white!" style={{ fontFamily: SYSTEM }}>
        <span ref={at("small")} className="absolute inset-y-0 left-1/2 flex w-[196px] -translate-x-1/2 items-center justify-between pl-[5px] pr-[13px] text-[15px] font-semibold tabular-nums">
          <span ref={at("isleMark")} className="grid size-[26px] place-items-center rounded-full"><Icon d={SCOOTER} size={17} width={2.1} /></span><span ref={at("left")} />
        </span>
        <span ref={at("large")} className="absolute left-1/2 top-0 block h-[112px] w-[340px] -translate-x-1/2">
          <span ref={at("bigMark")} className="absolute left-[16px] top-[9px] grid size-[26px] place-items-center rounded-full"><Icon d={SCOOTER} size={17} width={2.1} /></span>
          <span ref={at("isleTitle")} className="absolute left-[20px] top-[46px] whitespace-nowrap text-[17px] font-semibold leading-[22px]" />
          <span ref={at("isleBy")} className="absolute left-[20px] top-[70px] whitespace-nowrap text-[15px] leading-[20px] text-[#b4bbc5]" />
          <span ref={at("islePin")} className="absolute right-[22px] top-[47px] flex gap-[3px] text-[34px] font-bold leading-[40px] tabular-nums">{FOUR.map((i) => <span key={i} ref={at(`isle${i}`)} />)}</span>
          <span ref={at("isleMins")} className="absolute right-[22px] top-[47px] text-[28px] font-bold leading-[40px] tabular-nums" />
        </span>
      </button>
    </Handset>
  );
}

const quick = (p: number) => p * p * (3 - 2 * p);
/** A finger, for the script to point with. */
const hand = (d: Demo, s: TrackSim) => ({
  tap(t: number, x: number, y: number, act: () => void, down: (on: boolean) => void = () => {}) {
    d.at(t - 0.5, () => {
      s.finger.at(x + 50, y + 70 - SCREEN);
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
  /** Press, and take it somewhere. */
  drag(t: number, time: number, from: () => readonly [number, number], to: () => readonly [number, number], down: (x: number, y: number) => void, move: (x: number, y: number) => void, up: () => void) {
    d.at(t - 0.55, () => {
      const [x, y] = from();
      s.finger.at(x + 40, y + (y > 640 ? 10 : 64) - SCREEN);
      s.finger.to(x, y - SCREEN);
      s.finger.show(true);
    });
    d.at(t, () => {
      s.finger.press(true);
      down(...from());
    });
    d.during(t + 0.06, t + 0.06 + time, (p) => {
      const [x0, y0] = from(), [x1, y1] = to(), x = lerp(x0, x1, quick(p)), y = lerp(y0, y1, quick(p));
      s.finger.at(x, y - SCREEN);
      move(x, y);
    });
    d.at(t + 0.08 + time, () => {
      s.finger.press(false);
      s.finger.show(false);
      up();
    });
  },
  sheet(t: number, from: number, to: number) {
    this.drag(t, 0.4, () => [180, from], () => [180, to], (_, y) => s.grab(y), (_, y) => s.drag(y), () => s.release());
  },
  away(t: number) {
    this.drag(t, 0.44, () => [184, 768], () => [196, 360], (x, y) => s.pull(x, y), (x, y) => s.pullTo(x, y), () => s.unpull());
  },
  isle(t: number) {
    this.tap(t, 180, 78, () => s.put(false), (on) => (s.push.target = on ? 1 : 0));
  },
  /** The pin, to your door. */
  pin(t: number) {
    const to = () => {
      const p = s.spot(HOME);
      return [p.x, p.y - 24] as const;
    };
    const from = () => {
      const p = s.spot(s.taken?.from ?? s.pin);
      return [p.x, p.y - 24] as const;
    };
    this.drag(t, 0.8, from, to, (x, y) => s.take(x, y), (x, y) => s.move(x, y), () => s.drop());
  },
});

const script = (duration: number, marks: Script["marks"], poster: number, run: (h: ReturnType<typeof hand>) => void = () => {}): Script<TrackSim> => ({
  duration, marks, poster,
  demo(d, s) {
    d.at(0.02, () => s.clean());
    run(hand(d, s));
  },
});

export const track: Piece<TrackSim> = {
  id: "track",
  ...script(17, [[0.1, "Packing"], [1.3, "See the order"], [4.9, "Put it away"], [8, "At the door"], [10, "Open it"], [12.3, "They type your PIN"], [14, "Delivered"]], 4.3, (h) => {
    h.sheet(1.3, 520, 190);
    h.sheet(3.3, 190, 520);
    h.away(4.9);
    h.isle(10);
  }),
  cases: {
    late: script(9.4, [[0.1, "On the way"], [1.35, "The road’s closed"], [2.1, "Going round"]], 3.4),
    quiet: script(9.3, [[0.1, "On the way"], [1, "They lose signal"], [4.5, "They’re back"], [5.4, "At the door"]], 3.3),
    signal: script(9.3, [[0.1, "On the way"], [1, "You lose signal"], [4.5, "You’re back"], [5.4, "At the door"]], 3),
    lost: script(11, [[0.1, "On the way"], [1.4, "They can’t find you"], [3.8, "Move the pin"], [4.8, "Off they go"], [6.4, "At the door"]], 3, (h) => h.pin(3.8)),
    misheard: script(12.4, [[0.1, "Nearly there"], [1, "At the door"], [3.6, "They type your PIN"], [4.8, "That’s not it"], [8.6, "That’s it"]], 5.6),
  },
  tracks: [
    { label: "On the way", read: (s) => clamp(s.seen.x / s.way.length, 0, 1), show: pct },
    { label: "Sheet", read: (s) => s.top.x, show: px },
    { label: "Into the island", read: (s) => s.fold.x, show: pct },
  ],
  room: ROOM,
  crop: { x: -32, y: -412, w: 424, h: 600 },
  create: (v) => new TrackSim(v),
  View: TrackView,
};
