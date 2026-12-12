"use client";
import { bezier, clamp, norm, type Bezier } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Demo, Piece } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { hands, later, mix, Screen, Scroll, smooth } from "./ios/kit";
import { dish, TABS, type Craving, type World } from "./ios/menu";
import { pct, px } from "./kit";
import { ROOM } from "./phone";

/*
 * A food app's home, the way Swiggy, Zomato and Swish do theirs. The top of it changes with what you're after, and
 * whatever you add goes up off its card and into a paper bag.
 */

/** Where the top of the page is, with the header open and folded up. */
export const HEAD = { tall: 236, short: 126, slack: 110 };
export const BANNER = 238;
/** How far up the bag's bottom edge is. */
export const FLOOR = 848;
export const BAG = { w: 122, h: 118 }, BAR = { w: 378, h: 68 };
export const MOST = 6, FREE = 199, CODE = "CHASKA50";
/** The glass, the top of the tea, the rim, and where the biscuit lies, all from the top of the banner. */
export const GLASS = { x: 252, y: 30, w: 128, h: 199 }, TEA = { x: 315, y: 73 }, RIM = 38, REST = { x: 206, y: 186 }, BISCUIT = { w: 88, h: 61 };

export interface Box { x: number; y: number; w: number; h: number }
export interface Line { id: string; n: number }
export interface Toss { key: number; id: string; from: Box; to: { x: number; y: number }; end: number; t: number; p: number }
type Scene = "usual" | "rain" | "soldout" | "closed" | "offline" | "away";
export const PLACES = {
  home: { name: "Home", line: "1st Cross, Indiranagar", icon: "house", minutes: 9 },
  office: { name: "Office", line: "Embassy Golf Links", icon: "office", minutes: 13 },
  mysuru: { name: "Amma’s place", line: "Gokulam, Mysuru", icon: "two", minutes: 0 },
} as const;
export type Where = keyof typeof PLACES;

const FLY = bezier([0.36, 0.02, 0.72, 0.86] as Bezier), PAINT: Bezier = [0.5, 0.05, 0.3, 1];

/** Where something is on its way to the bag: up off its card, across, and straight down. */
export function flight({ from, to, end, p }: Toss, arc: number) {
  const ax = from.x + from.w / 2, ay = from.y + from.h / 2, top = Math.min(ay - arc, to.y - 190 * norm(arc, 0, 60)), u = 1 - p;
  const bx = mix(ax, to.x, 0.12), by = top - arc / 2, w = [u ** 3, 3 * u * u * p, 3 * u * p * p, p ** 3];
  const start = Math.min(from.w, from.h) * 0.92;
  return {
    x: w[0] * ax + w[1] * bx + w[2] * to.x + w[3] * to.x,
    y: w[0] * ay + w[1] * by + w[2] * top + w[3] * to.y,
    size: mix(start * (1 + 0.14 * Math.sin(Math.min(p * 6, 1) * Math.PI)), end, smooth(p)),
    turn: Math.sin(p * Math.PI) * (to.x < ax ? -24 : 24),
    seen: Math.min(p * 14, 1),
  };
}

export class ShopSim extends Screen {
  scene: Scene;

  /* Where you are. */
  world: World = "all";
  was: World = "all";
  /** How far the new paint's spread, and where you put the brush down. */
  paint = new Tween(1);
  spill = 50;
  picked = 0;
  tab = new Spring(0);
  hopped = [-9, -9, -9, -9];
  scroll = new Scroll(3600, 874);
  rows = new Map<string, Scroll>();
  place: Where;
  choosing = false;
  online: boolean;
  connecting = false;
  asked = false;
  /** What you're looking for, if you're looking. */
  words: string | null = null;
  veg = false;
  craving: Craving | null = null;

  /* What you've got. */
  lines: Line[] = [];
  tosses: Toss[] = [];
  private made = 0;
  coupon = false;
  torn = -9;
  refused = { id: "", at: -9 };
  waiting: string[] = [];
  form: "away" | "bag" | "bar" = "away";
  up = new Spring(0);
  bar = new Spring(0);
  landed = -9;
  /** How close it is to free delivery. */
  full = new Spring(0);
  strip = new Spring(1);
  /** The price tags, swinging as they go past. */
  lean = new Spring(0);
  private cheap = 0;
  private turn = 0;

  /* The biscuit. */
  bx = new Spring(REST.x);
  by = new Spring(REST.y);
  mood: "resting" | "held" | "soaking" | "ready" | "weak" | "broken" = "resting";
  dunk: "waiting" | "perfect" | "lost" = "waiting";
  inside = false;
  wet = new Tween(0);
  soaked = 0;
  hopping = -9;
  sunk = -9;
  private grip: { x: number; y: number } | null = null;
  private soaking = false;
  private spent = false;
  private way: readonly [number, number] = [0.6, 0.72];

  constructor(values: Values) {
    super(values);
    this.scene = values.case ?? "usual";
    this.place = this.scene === "away" ? "mysuru" : "home";
    this.online = this.scene !== "offline";
  }

  get open() {
    return this.scene !== "closed";
  }
  get reaches() {
    return PLACES[this.place].minutes > 0;
  }
  get raining() {
    return this.scene === "rain";
  }
  get promise() {
    const { minutes } = PLACES[this.place];
    return !minutes ? "Not here yet" : this.open ? `${minutes + (this.raining ? 12 : 0)} minutes` : "Opens at 6 am";
  }
  /** Seconds since this tab was picked. */
  get here() {
    return this.t - this.picked;
  }
  protected get mid() {
    return this.grip !== null || this.mood === "broken" || this.words !== null;
  }
  row(id: string) {
    let r = this.rows.get(id);
    if (!r) this.rows.set(id, (r = new Scroll(900, 402)));
    return r;
  }
  clean() {
    this.become(new ShopSim(this.values) as this);
  }
  cancel() {
    super.cancel();
    this.scroll.drop(0);
    if (this.grip) this.drop();
  }

  /* ---------------------------------------------------------------- the bag */

  has(id: string) {
    return !(this.scene === "soldout" && (id === "momos" || id === "dimsum"));
  }
  price(id: string) {
    return dish(id).price - (id === "chai" && this.dunk === "perfect" ? 10 : 0);
  }
  old(id: string) {
    return id === "chai" && this.dunk === "perfect" ? dish(id).price : dish(id).was;
  }
  count(id: string) {
    return this.lines.find((l) => l.id === id)?.n ?? 0;
  }
  get many() {
    return this.lines.reduce((sum, l) => sum + l.n, 0);
  }
  /** What's landed. Anything still in the air doesn't count yet. */
  get landedMany() {
    return Math.max(0, this.many - this.tosses.length);
  }
  get landedItems() {
    return Math.max(0, this.lines.reduce((sum, l) => sum + this.price(l.id) * l.n, 0) - this.tosses.reduce((sum, t) => sum + this.price(t.id), 0));
  }
  get due() {
    return this.landedItems - (this.coupon ? Math.min(Math.floor(this.landedItems / 2), 100) : 0);
  }
  /** The last thing that went in. */
  get top() {
    return this.lines.findLast((l) => l.n > this.tosses.filter((t) => t.id === l.id).length)?.id;
  }
  private get mouth() {
    return this.form === "bar" ? { x: 201, y: FLOOR - BAR.h / 2 + 4 } : { x: 201, y: FLOOR - BAG.h / 2 + 14 };
  }

  add(id: string, from?: Box) {
    if (!this.has(id)) return;
    const line = this.lines.find((l) => l.id === id);
    if (line && line.n >= MOST) {
      this.refused = { id, at: this.t };
      this.cue?.("no");
      this.rev++;
      return;
    }
    if (line) line.n++;
    else this.lines.push({ id, n: 1 });
    this.cue?.("tap");
    this.turn++;
    if (this.form === "away") {
      this.form = motion.reduced ? "bar" : "bag";
      this.cue?.("slide");
    }
    if (from && !motion.reduced) this.tosses.push({ key: this.made++, id, from, to: this.mouth, end: this.form === "bar" ? 40 : 72, t: 0, p: 0 });
    else this.land();
    this.rev++;
  }
  less(id: string) {
    const line = this.lines.find((l) => l.id === id);
    if (!line) return;
    this.cue?.("tick");
    if (--line.n === 0) this.lines = this.lines.filter((l) => l !== line);
    if (!this.lines.length) {
      this.turn++;
      this.form = "away";
    }
    this.rev++;
  }
  private land() {
    const free = this.landedItems >= FREE;
    this.landed = this.t;
    this.cue?.(free && this.full.target < 1 ? "done" : "drop");
    if (!this.tosses.length && this.form === "bag") {
      const turn = ++this.turn;
      this.soon.in(0.46, () => {
        if (this.turn !== turn || this.form !== "bag") return;
        this.form = "bar";
        this.cue?.("open");
        this.rev++;
      });
    }
    this.rev++;
  }
  /** On to the bag. */
  checkout() {
    this.landed = this.t;
    this.cue?.("tap");
  }
  use() {
    if (this.coupon) return;
    this.coupon = true;
    this.torn = this.t;
    this.cue?.("done");
    this.rev++;
  }
  wait(id: string) {
    this.waiting = this.waiting.includes(id) ? this.waiting.filter((w) => w !== id) : [...this.waiting, id];
    this.cue?.("tick");
    this.rev++;
  }

  /* ------------------------------------------------------------ the page */

  pick(world: World) {
    if (world === this.world) return;
    const i = TABS.indexOf(world);
    this.was = this.world;
    this.world = world;
    this.craving = null;
    this.spill = 402 * ((i + 0.5) / 4);
    this.picked = this.hopped[i] = this.t;
    this.paint.jump(0);
    this.paint.go(1, 0.9, PAINT);
    this.scroll.glide(0, 0.45);
    this.bring();
    this.cue?.("puff");
    this.rev++;
  }
  hunt(craving: Craving | null) {
    this.craving = craving;
    this.cue?.("tick");
    this.rev++;
  }
  look(words: string | null) {
    if (words !== null && this.words === null) this.scroll.drop(0);
    this.words = words;
    this.rev++;
  }
  only(veg: boolean) {
    this.veg = veg;
    this.cue?.(veg ? "on" : "off");
    this.rev++;
  }
  choose(on: boolean) {
    this.choosing = on;
    this.cue?.(on ? "open" : "shut");
    this.rev++;
  }
  send(place: Where) {
    this.place = place;
    this.choosing = false;
    this.cue?.("snap");
    this.rev++;
  }
  tell() {
    this.asked = !this.asked;
    this.cue?.(this.asked ? "on" : "off");
    this.rev++;
  }
  retry() {
    if (this.connecting) return;
    this.connecting = true;
    this.cue?.("tap");
    this.rev++;
    this.soon.in(1.4, () => {
      this.connecting = false;
      this.online = true;
      this.cue?.("done");
      this.rev++;
    });
  }

  /* --------------------------------------------------------- the biscuit */

  /** Standing up over the glass, lying down next to it. */
  get tilt() {
    return mix(84, -14, smooth(Math.max(Math.abs(this.bx.x - TEA.x) - 26, 0) / 80));
  }
  private get tip() {
    return this.by.x + Math.abs(Math.sin((this.tilt * Math.PI) / 180)) * BISCUIT.w * 0.46;
  }
  private go(x: number, y: number, response: number, damping: number) {
    this.way = [response, damping];
    this.bx.target = x;
    this.by.target = y;
  }
  /** One comes out of the packet. */
  private bring() {
    this.mood = "resting";
    this.grip = null;
    this.inside = this.soaking = this.spent = false;
    this.soaked = 0;
    this.wet.jump(0);
    this.sunk = -9;
    this.bx.jump(-70);
    this.by.jump(REST.y);
    if (motion.reduced) (this.bx.jump(REST.x), this.by.jump(REST.y));
    const at = this.picked;
    this.soon.in(0.6, () => this.picked === at && !this.grip && this.go(REST.x, REST.y, 0.6, 0.72));
    this.rev++;
  }
  /** Your finger, from the top left of the banner. */
  grab(x: number, y: number) {
    if (this.mood === "broken") return;
    this.grip = { x: this.bx.x - x, y: this.by.x - y };
    this.mood = "held";
    this.spent = false;
    this.cue?.("tap");
    this.rev++;
  }
  drag(x: number, y: number) {
    const g = this.grip;
    if (!g || this.mood === "broken") return;
    let tx = x + g.x, ty = y + g.y;
    const above = this.tip <= RIM + 26;
    if (this.inside) {
      tx = clamp(tx, TEA.x - 24, TEA.x + 24);
      ty = Math.min(ty, TEA.y + 10);
    }
    this.go(tx, ty, 0.16, 0.86);
    if (!this.inside && Math.abs(tx - TEA.x) < 46 && this.tip > RIM + 10) {
      this.inside = true;
      // Brought in from the side, it hops over the rim and straight in.
      if (!above) {
        tx = clamp(tx, TEA.x - 24, TEA.x + 24);
        ty = TEA.y + 10;
        this.grip = { x: tx - x, y: ty - y };
        this.go(tx, ty, 0.16, 0.86);
      }
      this.rev++;
    }
  }
  drop() {
    this.grip = null;
    if (this.mood === "broken") return;
    this.lift();
    if (!this.inside) return this.home();
    // Out the way it came in.
    this.go(TEA.x, RIM - 60, 0.3, 0.9);
    this.soon.in(0.34, () => !this.grip && this.mood !== "broken" && this.home());
    this.rev++;
  }
  private home() {
    this.inside = false;
    this.mood = "resting";
    this.go(REST.x, REST.y, 0.5, 0.74);
    this.soon.in(1.6, () => this.mood === "resting" && this.wet.go(0, 0.5));
    this.rev++;
  }
  private lift() {
    if (!this.soaking) return;
    this.soaking = false;
    if (this.soaked > 0.9) this.win();
    if (this.mood !== "broken" && this.grip) this.mood = "held";
    this.rev++;
  }
  win() {
    this.spent = true;
    if (this.dunk === "perfect") return;
    this.dunk = "perfect";
    this.cue?.("finish");
    this.rev++;
  }
  private snap() {
    this.soaking = false;
    this.mood = "broken";
    this.sunk = this.t;
    if (this.dunk === "waiting") this.dunk = "lost";
    this.cue?.("splash");
    this.rev++;
    // What's left falls away, and another one comes out of the packet.
    this.soon.in(0.5, () => {
      this.grip = null;
      this.go(this.bx.x - 40, 430, 0.5, 1);
    });
    this.soon.in(1.4, () => this.bring());
  }
  private dip(dt: number) {
    if (this.inside && this.tip < RIM) {
      this.inside = false;
      this.rev++;
    }
    const under = this.inside && this.tip > TEA.y + 5 && !!this.grip;
    if (under && !this.soaking && !this.spent && this.mood !== "broken") {
      this.soaking = true;
      this.soaked = 0;
      this.mood = "soaking";
      this.cue?.("splash", 0.5);
      this.rev++;
    } else if (!under) this.lift();
    if (!this.soaking) return;
    this.soaked += dt;
    this.wet.jump(Math.min(0.34 + this.soaked * 0.09, 0.58));
    const mood = this.soaked > 1.9 ? "weak" : this.soaked > 0.9 ? "ready" : "soaking";
    if (mood !== this.mood) {
      this.mood = mood;
      this.cue?.(mood === "ready" ? "glint" : "tick");
      this.rev++;
    }
    if (this.soaked > 2.7) this.snap();
  }

  protected move(dt: number) {
    const { secs = 0.64, response = 0.52, damping = 0.64 } = this.values;
    this.scroll.step(dt);
    for (const r of this.rows.values()) r.step(dt);
    const cheap = this.rows.get("cheap")?.x ?? 0;
    this.lean.target = clamp((cheap - this.cheap) / dt / 120, -14, 14) * 1.7;
    this.cheap = cheap;
    this.lean.step(dt, 0.58, 0.26);
    const wet = !this.paint.done;
    this.paint.step(dt);
    if (wet && this.paint.done) {
      this.was = this.world;
      this.rev++;
    }
    this.tab.target = TABS.indexOf(this.world);
    this.tab.step(dt, 0.46, 0.86);
    this.up.target = this.form === "away" ? 0 : 1;
    this.up.step(dt, this.up.target ? response * 0.85 : 0.42, this.up.target ? damping : 0.9);
    this.bar.target = this.form === "bar" ? 1 : 0;
    if (this.form === "away" && this.up.x < 0.02) this.bar.jump(0);
    this.bar.step(dt, response, damping);
    this.strip.target = this.reaches && !this.lines.length && this.words === null ? 1 : 0;
    this.strip.step(dt, 0.46, 0.9);
    this.full.target = clamp(this.landedItems / FREE, 0, 1);
    this.full.step(dt, 0.46, 0.86);

    for (const toss of this.tosses) {
      toss.t += dt;
      toss.p = FLY(Math.min(1, toss.t / secs));
    }
    const down = this.tosses.filter((t) => t.t >= secs);
    if (down.length) {
      this.tosses = this.tosses.filter((t) => t.t < secs);
      down.forEach(() => this.land());
    }

    if (this.world !== "chai") return;
    this.bx.step(dt, ...this.way);
    this.by.step(dt, ...this.way);
    this.wet.step(dt);
    this.dip(dt);
    // Until someone tries it, it hops now and then.
    if (this.mood === "resting" && this.dunk === "waiting" && this.here > 4 && this.t - this.hopping > 3.4) this.hopping = this.t;
  }
}

const load = later<ShopSim>(() => import("./ios/ShopView"));

/* The scripts. Where things are on the screen, for the finger. */
const TAB = (w: World) => [402 * ((TABS.indexOf(w) + 0.5) / 4), 89] as const;
const SHELF = 330, ADD = 554;
/** A photo on the first shelf, once it's scrolled to. */
const photo = (i: number): Box => ({ x: 20 + i * 148, y: 438, w: 136, h: 140 });
const PULL = [300, 700] as const;

function usual(d: Demo, s: ShopSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(2.5, [251, 424], () => s.use());
  h.flick(4, PULL, () => s.scroll, SHELF);
  h.tap(5.5, [118, ADD], () => s.add("biryani", photo(0)));
  h.tap(7.3, [266, ADD], () => s.add("burger", photo(1)));
  h.flick(8.9, PULL, () => s.scroll, 720);
  h.flick(10.2, [330, 470], () => s.row("cheap"), 154, 0.8, true);
  h.tap(11.5, [277, 505], () => s.add("panipuri", { x: 186, y: 410, w: 120, h: 104 }));
  h.flick(13, [300, 420], () => s.scroll, 0);
  h.tap(14.5, TAB("night"), () => s.pick("night"));
  h.tap(17.3, TAB("chai"), () => s.pick("chai"));
  // Up over the rim, down into the tea, and out again before it goes soft.
  const at = (x: number, y: number) => {
    s.finger.put(x, y + HEAD.tall);
    s.drag(x, y);
  };
  d.at(18.7, () => {
    s.finger.put(REST.x + 50, REST.y + HEAD.tall + 70);
    s.finger.go(REST.x, REST.y + HEAD.tall);
    s.finger.show(true);
  });
  d.at(19.2, () => {
    s.finger.press(true);
    s.grab(REST.x, REST.y);
  });
  d.during(19.25, 19.95, (p) => at(mix(REST.x, TEA.x, smooth(p)), mix(REST.y, -22, smooth(p * 1.25))));
  d.during(19.95, 20.4, (p) => at(TEA.x, mix(-22, TEA.y + 10, smooth(p))));
  d.during(21.75, 22.1, (p) => at(TEA.x, mix(TEA.y + 10, -26, smooth(p))));
  d.during(22.1, 22.6, (p) => at(mix(TEA.x, 236, smooth(p)), mix(-26, 120, smooth(p))));
  d.at(22.65, () => {
    s.finger.press(false);
    s.finger.show(false);
    s.drop();
  });
}

function rain(d: Demo, s: ShopSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.flick(3, PULL, () => s.scroll, SHELF + 73);
  h.tap(4.6, [118, ADD], () => s.add("biryani", photo(0)));
  h.flick(6.4, [300, 420], () => s.scroll, 0);
}
function soldout(d: Demo, s: ShopSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.flick(1.8, PULL, () => s.scroll, SHELF);
  h.flick(3, [340, 500], () => s.row("all 0"), 210, 0.8, true);
  h.tap(4.5, [217, ADD], () => s.wait("momos"));
  h.tap(6.1, [352, ADD], () => s.add("dosa", { x: 254, y: 438, w: 136, h: 140 }));
}
function closed(d: Demo, s: ShopSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.flick(4.4, PULL, () => s.scroll, SHELF + 73);
  h.tap(6, [266, ADD], () => s.add("burger", photo(1)));
}
function offline(d: Demo, s: ShopSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(2.8, [334, 520], () => s.retry());
  h.flick(5.6, PULL, () => s.scroll, SHELF);
  h.tap(7.1, [118, ADD], () => s.add("biryani", photo(0)));
}
function away(d: Demo, s: ShopSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(2.6, [201, 630], () => s.tell());
  h.tap(5, [201, 566], () => s.send("home"));
}

export const shop: Piece<ShopSim> = {
  id: "shop",
  room: ROOM,
  duration: 25,
  marks: [
    [0, "The offer"], [2.5, "Use the coupon"], [4, "Scroll"], [5.5, "Into the bag"], [7.3, "And another"], [10.2, "The tags swing"], [14.5, "Late night"], [17.3, "Chai"], [19.2, "Dunk the biscuit"], [21.75, "Just in time"],
  ],
  poster: 2.2,
  tracks: [
    { label: "On its way", read: (s) => s.tosses[0]?.p ?? 0, show: pct },
    { label: "Bag", read: (s) => s.up.x * 0.5 + s.bar.x * 0.5, show: pct },
    { label: "Paint", read: (s) => (s.paint.done ? 0 : s.paint.x), show: pct },
    { label: "Down the page", read: (s) => s.scroll.x, show: px },
  ],
  create: (v) => new ShopSim(v),
  demo: usual,
  cases: {
    rain: { duration: 9.5, marks: [[0, "It’s raining"], [3, "Scroll"], [4.6, "Into the bag"]], poster: 2.2, demo: rain },
    soldout: { duration: 9, marks: [[0, "The offer"], [1.8, "Scroll"], [4.5, "Tell me when it’s back"], [6.1, "Something else"]], poster: 3.9, demo: soldout },
    closed: { duration: 9, marks: [[0, "Back at 6"], [4.4, "Order for the morning"]], poster: 3.4, demo: closed },
    offline: { duration: 10.5, marks: [[0, "No internet"], [2.8, "Try again"], [4.4, "It’s back"], [7.1, "Into the bag"]], poster: 2.2, demo: offline },
    away: { duration: 8.5, marks: [[0, "Too far"], [2.6, "Tell me"], [5, "Send it home"]], poster: 2, demo: away },
  },
  View: load,
};
