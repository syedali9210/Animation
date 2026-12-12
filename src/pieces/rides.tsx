"use client";
import { clamp } from "@/engine/math";
import { Spring } from "@/engine/spring";
import type { Demo, Piece } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { hands, HIGH, later, mix, rupees, Screen, smooth, WIDE, type Glyph } from "./ios/kit";
import { Route, type Look, type P } from "./ios/road";
import { pct } from "./kit";
import { ROOM } from "./phone";

/*
 * A cab to the airport. Every time you could leave is a bar as tall as it costs, and the one you pick turns into the trip.
 */

/* Koramangala to the airport, up through Hebbal, in metres from the front gate. */
export const WAY: P[] = [
  [0, 0], [-213, 11], [-179, 185], [-265, 182], [-719, -31], [-1164, 814], [-1499, 1906], [-1331, 3019], [-1320, 3452], [-1379, 3687], [-1596, 4164], [-1700, 4227], [-1903, 4245], [-1875, 4552],
  [-1962, 4635], [-2137, 4639], [-2379, 5136], [-2860, 5301], [-2897, 5354], [-3323, 5534], [-3265, 5744], [-3576, 6019], [-3679, 6504], [-3782, 7285], [-3805, 9482], [-3592, 10321], [-3345, 10894],
  [-3235, 11244], [-3176, 11731], [-3035, 12131], [-2988, 12389], [-2858, 12676], [-2764, 13065], [-2792, 14458], [-2858, 15369], [-2796, 16243], [-2757, 16422], [-2461, 17157], [-2338, 17674],
  [-1966, 18816], [-1090, 20306], [-181, 22259], [-158, 22372], [-169, 23125], [-91, 23574], [295, 24302], [1198, 25532], [1656, 26530], [2963, 28347], [3136, 28508], [4153, 29220], [4232, 29323],
  [4315, 29570], [4395, 29624], [4511, 29592], [4780, 29248], [5012, 29168], [6544, 29137], [6550, 29313], [9443, 29287],
];
/** Palace Grounds to the Hebbal flyover jams first and clears last. Richmond Road only jams at the worst of it. */
export const JAMS = [WAY.slice(22, 33), WAY.slice(4, 12)];
/** The last stretch the driver covers on the way to you. */
export const LAST = new Route(WAY.slice(0, 6).reverse());

/* Times are minutes since midnight. It's 9:41. */
const NOW = 9 * 60 + 41, FIRST = 10 * 60;
export const digits = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
export const half = (m: number) => (Math.floor(m / 60) % 24 < 12 ? "am" : "pm");
export const clock = (m: number) => `${digits(m)} ${half(m)}`;
/** 43 min, or 1 hr 5 min. */
const spell = (m: number) => [m >= 60 && `${Math.floor(m / 60)} hr`, (m % 60 || m < 60) && `${m % 60} min`].filter(Boolean).join(" ");

const FARES = {
  dry: [[1462, 71], [1438, 74], [1386, 78], [1297, 82], [1214, 80], [1142, 78], [1158, 74], [1189, 72], [1246, 70], [1231, 68], [1176, 66]],
  wet: [[2140, 104], [2068, 106], [1916, 101], [1742, 96], [1538, 90], [1364, 84], [1271, 78], [1248, 74], [1263, 71], [1231, 68], [1176, 66]],
};
export interface Slot { pickup: number; minutes: number; full: boolean }

export const CARS = {
  hatchback: { name: "Hatchback", room: "4 seats, 1 bag", rate: 0.84 },
  sedan: { name: "Sedan", room: "4 seats, 2 bags", rate: 1 },
  suv: { name: "SUV", room: "6 seats, 4 bags", rate: 1.47 },
};
export type Car = keyof typeof CARS;
export interface Driver { name: string; paint: string; color: string; makes: Record<Car, string>; plate: string; rating: string }
const SURESH: Driver = { name: "Suresh", paint: "white", color: "#fff", makes: { hatchback: "WagonR", sedan: "Dzire", suv: "Ertiga" }, plate: "KA 05 AB 4412", rating: "4.86" };
const RAMESH: Driver = { name: "Ramesh", paint: "silver", color: "#c9cdd2", makes: { hatchback: "Celerio", sedan: "Aura", suv: "Carens" }, plate: "KA 51 AA 2087", rating: "4.91" };
/** How long either of them takes, in minutes, and what it costs to cancel on them. */
const AWAY = 4, FEE = 50;

type Scene = "usual" | "rain" | "full" | "rise" | "delayed" | "tight" | "offline" | "fails" | "cancelled";
export type Tone = "plain" | "good" | "warn" | "bad";
export interface Notice { icon: Glyph; text: string; tone: Tone; lines: 1 | 2 }

/* Where things are, in the phone's points. Bars are measured from the top of the sheet. */
export const BARS = { x: 14, step: 34, wide: 22, top: 189, over: 22, tall: 116, foot: 30 } as const;
/** The line the bar turns into. */
export const LINE = { x: 33.5, y: 117, w: 3, h: 62 } as const;
const CHOOSE = 518, BOOKED = 385;
/** The middle of the map, as it's drawn, and how it's seen from there. */
export const MAP = 560;
const FOCAL = MAP / 2 / Math.tan(Math.PI / 12);

export class RidesSim extends Screen {
  readonly scene: Scene;
  slots: Slot[];
  /** What it'd cost in a sedan. Where each is heading, and where it's got to. */
  fares: Spring[];
  leaves: number;
  late = 0;
  chosen = 5;
  car: Car = "sedan";
  menu = false;
  asking = false;
  phase: "choosing" | "booking" | "booked" = "choosing";
  driving: "later" | "finding" | "coming" | "dropped" = "later";
  driver = SURESH;
  notice: Notice | null = null;
  online = true;
  /** Full times you asked to hear about. */
  watching: number[] = [];
  /** How far the driver's come, and where they started from. */
  approach = 0.12;
  private start = 0.12;
  isHere = false;
  private failures = 0;
  private begun = false;
  private told = "";
  /** When it was booked, or wasn't any more. */
  turned = -9;

  over = -1;
  column: Spring;
  picks: Spring[];
  morph = new Spring(0);
  near = new Spring(0);
  cover = new Spring(0);

  constructor(values: Values) {
    super(values);
    const scene: Scene = (this.scene = values.case ?? "usual"), list = FARES[scene === "rain" ? "wet" : "dry"];
    this.slots = list.map(([, minutes], i) => ({ pickup: i ? FIRST + 15 * (i - 1) : NOW + 4, minutes, full: scene === "full" && i >= 2 && i <= 4 }));
    this.fares = list.map(([fare]) => new Spring(fare));
    this.leaves = scene === "tight" ? NOW + 124 : FIRST + 240;
    switch (scene) {
      case "rain":
        this.chosen = 6;
        this.notice = { icon: "rain", text: `Heavy rain until about ${clock(this.slots[5].pickup)}. Fares drop after that.`, tone: "plain", lines: 2 };
        break;
      case "full":
        this.chosen = 3;
        break;
      case "tight":
        this.chosen = 0;
        this.notice = { icon: "warning", text: `Even if you leave now, you’d get there ${-this.spare(0)} min after bag drop closes.`, tone: "bad", lines: 2 };
        break;
      case "offline":
        this.online = false;
        this.notice = { icon: "nowifi", text: `No signal. These fares are from ${clock(NOW - 3)}.`, tone: "warn", lines: 1 };
        break;
      case "cancelled":
        this.chosen = 0;
        this.phase = "booked";
        this.driving = "coming";
        this.morph.jump(1);
        this.near.jump(1);
    }
    this.column = new Spring(this.chosen);
    this.picks = list.map((_, i) => new Spring(i === this.chosen ? 1 : 0));
    this.cover.jump(this.tall);
  }

  protected get mid() {
    return this.phase === "booking" || (this.phase === "booked" && (this.driving === "finding" || this.driving === "dropped" || (this.driving === "coming" && !this.isHere)));
  }
  clean() {
    this.become(new RidesSim(this.values) as this);
  }

  /* ------------------------------------------------------------ what it costs */

  get slot() {
    return this.slots[this.chosen];
  }
  fare(i = this.chosen, car = this.car) {
    return Math.round(this.fares[i].target * CARS[car].rate);
  }
  /** What you'd save by waiting. Less than nothing if it costs more. */
  get saving() {
    return this.fare(0) - this.fare();
  }
  /** A bar's height, next to the dearest. */
  height(i: number) {
    return (this.fares[i].x / Math.max(...this.fares.map((f) => f.x))) * BARS.tall;
  }
  /** IndiGo stops taking bags an hour before. */
  get bagDrop() {
    return this.leaves + this.late - 60;
  }
  arrival(i = this.chosen) {
    return this.slots[i].pickup + this.slots[i].minutes;
  }
  /** Minutes between getting there and bag drop closing. */
  spare(i = this.chosen) {
    return this.bagDrop - this.arrival(i);
  }
  /** The first time that gets you there too late. */
  get firstLate() {
    const i = this.slots.findIndex((_, i) => this.spare(i) < 0);
    return i < 0 ? this.slots.length : i;
  }
  isLate(i = this.chosen) {
    return this.spare(i) < 0;
  }
  /** How many stretches of it are slow. */
  get jams() {
    const { full, minutes } = this.slot;
    return full ? 0 : minutes >= 80 ? 2 : minutes >= 74 ? 1 : 0;
  }
  /** Whoever's on their way. */
  get coming() {
    return this.phase === "booked" && this.driving === "coming" ? this.driver : null;
  }
  get eta() {
    return Math.max(Math.ceil((AWAY * (1 - this.approach)) / (1 - this.start)), 1);
  }
  get make() {
    return this.driver.makes[this.car];
  }

  /* ------------------------------------------------------------- what it says */

  get thereBy(): [text: string, tone: Tone] {
    if (this.slot.full) return ["Every car is taken", "plain"];
    const spare = this.spare(), by = `There by ${clock(this.arrival())}`;
    return spare < 0 ? [`${by}, too late`, "bad"] : spare < 10 ? [`${by}, just in time`, "warn"] : [by, "plain"];
  }
  get versusNow(): [text: string, tone: Tone] {
    const { saving, chosen } = this;
    if (this.slot.full) {
      const next = this.slots.find((s, i) => i > chosen && !s.full);
      return [next ? `Next is ${clock(next.pickup)}` : "", "plain"];
    }
    if (!chosen) return ["Soonest", "plain"];
    return saving > 0 ? [`${rupees(saving)} less than now`, "good"] : saving < 0 ? [`${rupees(-saving)} more than now`, "warn"] : ["Same as now", "plain"];
  }
  get action() {
    const { chosen } = this, at = clock(this.slot.pickup);
    if (!this.online) return "Waiting for a signal";
    if (this.failures && this.notice?.icon === "alert") return "Try again";
    if (this.isLate()) return chosen ? `Book ${at} anyway` : "Book now anyway";
    return chosen ? `Book for ${at}` : "Book now";
  }
  get freeUntil() {
    return clock(this.slot.pickup - 30);
  }
  get heading() {
    const { name } = this.driver;
    return { later: `Booked for ${clock(this.slot.pickup)}`, finding: "Finding you a driver", coming: this.isHere ? `${name} is here` : `${name} is ${this.eta} min away`, dropped: `${name} had to cancel` }[this.driving];
  }
  get subheading(): [text: string, isGood: boolean] {
    const second = this.driver === RAMESH;
    switch (this.driving) {
      case "later": return [`Free to cancel until ${this.freeUntil}`, false];
      case "finding": return ["This usually takes under a minute", false];
      case "dropped": return ["We’re finding you someone else, at the same fare", false];
      default: return this.isHere ? [`Look for the ${this.driver.paint} ${this.make}`, second] : second ? [this.isLate() ? "Same fare as before" : "Same fare, and you’ll still make bag drop", true] : ["Wait outside Jyoti Nivas College", false];
    }
  }
  /** What it costs to cancel. */
  get fee() {
    if (this.driving === "later") return `It’s free until ${this.freeUntil}.`;
    if (this.driving !== "coming") return "Nobody’s on the way yet, so it’s free.";
    return `${this.driver.name} is ${this.isHere ? "outside" : "on the way"}, so there’s a ₹${FEE} fee.`;
  }
  get beforeBags() {
    const spare = this.spare();
    return spare < 0 ? `${spell(-spare)} after bag drop closes` : `${spell(spare)} before bag drop closes`;
  }

  /* --------------------------------------------------------------- what you do */

  choose(i: number) {
    if (i === this.chosen || this.phase !== "choosing" || !this.slots[i]) return;
    const was = this.isLate();
    this.chosen = i;
    this.cue?.(this.isLate() && !was ? "no" : "tick");
    if (this.notice?.icon === "alert") this.notice = null;
    this.menu = false;
    this.rev++;
  }
  /** A finger on the bars, this far across the phone. */
  scrub(x: number) {
    if (!this.online || this.phase !== "choosing") return;
    this.over = x;
    this.choose(clamp(Math.floor((x - BARS.x) / BARS.step), 0, this.slots.length - 1));
  }
  lift() {
    this.over = -1;
  }
  open(is: boolean) {
    this.menu = is;
    this.cue?.("tap");
    this.rev++;
  }
  take(car: Car) {
    this.car = car;
    this.menu = false;
    this.cue?.("tick");
    this.rev++;
  }
  watch() {
    const { chosen } = this, on = !this.watching.includes(chosen);
    this.watching = on ? [...this.watching, chosen] : this.watching.filter((i) => i !== chosen);
    this.cue?.(on ? "on" : "off");
    this.rev++;
  }
  book() {
    if (this.phase !== "choosing" || !this.online || this.slot.full) return;
    this.phase = "booking";
    this.menu = false;
    if (this.notice?.tone === "bad") this.notice = null;
    this.cue?.("tap");
    this.rev++;
    this.soon.in(1.3, () => {
      if (this.scene === "fails" && this.failures < 3) return this.fail();
      this.phase = "booked";
      this.notice = null;
      this.driving = this.chosen ? "later" : "finding";
      this.turned = this.t;
      this.cue?.("done");
      this.rev++;
      if (!this.chosen) this.soon.in(2.6, () => this.driving === "finding" && this.phase === "booked" && this.send(SURESH, 0.12));
    });
  }
  private fail() {
    this.failures++;
    this.phase = "choosing";
    this.notice = { icon: "alert", tone: "bad", lines: 2, text: this.failures < 3 ? "That didn’t go through. You haven’t been charged." : "Still not going through. Give it a minute, then try once more." };
    this.cue?.("no");
    this.rev++;
  }
  change() {
    this.phase = "choosing";
    this.notice = null;
    this.turned = this.t;
    this.cue?.("undo");
    this.rev++;
  }
  ask(is: boolean) {
    this.asking = is;
    this.cue?.("tap");
    this.rev++;
  }
  cancelRide() {
    const coming = this.driving === "coming";
    this.asking = false;
    this.change();
    this.driving = "later";
    this.notice = { icon: "check", tone: "good", lines: 1, text: coming ? `Cancelled. The ₹${FEE} goes to ${this.driver.name}.` : "Cancelled. You weren’t charged." };
  }
  call() {
    this.cue?.("tap");
  }

  /* ---------------------------------------------------- what happens by itself */

  private story() {
    const when = (secs: number, fn: () => void) => this.soon.in(secs, () => {
      fn();
      this.rev++;
    });
    switch (this.scene) {
      case "rise": return when(3.2, () => {
        if (this.phase !== "choosing") return;
        const before = this.fare();
        this.fares.forEach((f, i) => (f.target = Math.floor(f.target * (1.032 + 0.004 * i))));
        this.notice = { icon: "corner", tone: "warn", lines: 1, text: `Fares just went up. This one is ${rupees(this.fare() - before)} more.` };
        this.cue?.("no");
      });
      case "delayed": return when(2.6, () => {
        if (this.phase !== "choosing") return;
        this.late = 40;
        this.notice = { icon: "check", tone: "good", lines: 2, text: "Your flight is 40 min late, so every time here works." };
        this.cue?.("bell");
      });
      case "offline": return when(5, () => {
        const by = [0, 18, -12, 24, 9, -16, 21, -8, 14, 6, -10];
        this.online = true;
        this.fares.forEach((f, i) => (f.target += by[i]));
        this.notice = { icon: "check", tone: "good", lines: 1, text: "You’re back online. Fares are up to date." };
        this.cue?.("done");
      });
      case "cancelled":
        when(3.6, () => {
          if (this.phase !== "booked") return;
          this.driving = "dropped";
          this.cue?.("no");
        });
        return when(6.8, () => this.driving === "dropped" && this.phase === "booked" && this.send(RAMESH, 0.4));
    }
  }
  private send(driver: Driver, from: number) {
    Object.assign(this, { driver, approach: from, start: from, isHere: false, driving: "coming" });
    this.cue?.("done");
    this.rev++;
  }

  /* ----------------------------------------------------------------- moving */

  /** How tall the sheet is, for what it's got to say. */
  get tall() {
    return this.phase === "booked" ? BOOKED : CHOOSE + (this.notice ? 14 + 20 * this.notice.lines : 0);
  }
  /** The bar that's picked, or the line it's turned into, from the top of the sheet. */
  get mark() {
    const { morph, chosen } = this, m = morph.x, tall = this.height(chosen), base = BARS.top + BARS.over + BARS.tall, side = (BARS.step - BARS.wide) / 2;
    return { x: mix(BARS.x + chosen * BARS.step + side, LINE.x, m), y: mix(base - tall, LINE.y, m), w: mix(BARS.wide, LINE.w, m), h: Math.max(mix(tall, LINE.h, m), 0), r: mix(6, 1.5, clamp(m, 0, 1)) };
  }
  /** The whole way there, or the corner the driver's coming round. */
  get look(): Look & { scale: number } {
    const top = HIGH - this.cover.x, middle = (62 + top) / 2, n = clamp(this.near.x, -0.1, 1.1);
    const all = (top - 62) / 35550, close = 0.216, scale = Math.exp(mix(Math.log(all), Math.log(close), n));
    // Where the front gate is on the screen, from far away and from close up.
    const x = mix(WIDE / 2 - 2819 * all, WIDE / 2 + 419 * close, n), y = mix(middle + 14812 * all, middle + 418 * close, n);
    return { e: (WIDE / 2 - x) / scale, n: (y - MAP / 2) / scale, far: FOCAL / scale, lean: 0, up: 0, scale };
  }

  protected move(dt: number) {
    const { values } = this, response = values.response ?? 0.16, damping = values.damping ?? 0.86;
    if (!this.begun) {
      this.begun = true;
      this.story();
    }
    if (this.coming && !this.isHere) {
      this.approach = Math.min(this.approach + 0.022 * dt, 1);
      if (this.approach >= 0.99) {
        this.isHere = true;
        this.cue?.("bell");
        this.rev++;
      }
    }
    // It sits on the time you've chosen, and leans a little towards your finger.
    const lean = this.over < 0 ? 0 : clamp(((this.over - BARS.x) / BARS.step - this.chosen - 0.5) * 0.22, -0.3, 0.3);
    this.column.target = this.chosen + lean;
    this.column.step(dt, response, damping);
    this.picks.forEach((p, i) => {
      p.target = i === this.chosen ? 1 : 0;
      p.step(dt, response, damping);
    });
    this.fares.forEach((f) => f.step(dt, 0.46, 0.86));
    const booked = this.phase === "booked";
    this.morph.target = booked ? 1 : 0;
    this.morph.step(dt, values.turn ?? 0.46, 0.86);
    this.near.target = booked && this.driving !== "later" ? 1 : 0;
    this.near.step(dt, 0.8, 1);
    this.cover.target = this.tall;
    this.cover.step(dt, 0.46, 0.9);

    const told = `${this.eta}`;
    if (told !== this.told) {
      this.told = told;
      this.rev++;
    }
  }
}

const load = later<RidesSim>(() => import("./ios/RidesView"));

/* --------------------------------------------------------------- the scripts */

const bar = (i: number) => BARS.x + BARS.step * (i + 0.5), ROW = 648, BUTTON = [201, 809] as const;

/** Down on one bar, along to a few others, and up. */
function sweep(d: Demo, s: RidesSim, t: number, from: number, stops: [at: number, secs: number, hold: number][]) {
  const f = s.finger;
  d.at(t - 0.5, () => {
    f.put(bar(from) + 40, ROW + 60);
    f.go(bar(from), ROW);
    f.show(true);
  });
  d.at(t, () => {
    f.press(true);
    s.scrub(bar(from));
  });
  let at = t + 0.15, was = from;
  for (const [to, secs, hold] of stops) {
    const a = bar(was), z = bar(to);
    d.during(at, at + secs, (p) => {
      const x = mix(a, z, smooth(p));
      f.put(x, ROW);
      s.scrub(x);
    });
    at += secs + hold;
    was = to;
  }
  d.at(at, () => {
    f.press(false);
    f.show(false);
    s.lift();
  });
}
function usual(d: Demo, s: RidesSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  sweep(d, s, 1.4, 5, [[0, 1.2, 0.5], [10, 2.6, 0.7], [5, 1, 0.3]]);
  h.tap(9, BUTTON, () => s.book());
}
function rain(d: Demo, s: RidesSim) {
  d.at(0.02, () => s.clean());
  sweep(d, s, 2, 6, [[0, 1.3, 0.8], [7, 1.8, 0.4]]);
}
function full(d: Demo, s: RidesSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(2.2, BUTTON, () => s.watch());
  sweep(d, s, 4.6, 3, [[5, 0.8, 0.4]]);
}
/** It all happens by itself. */
function wait(d: Demo, s: RidesSim) {
  d.at(0.02, () => s.clean());
}
function delayed(d: Demo, s: RidesSim) {
  d.at(0.02, () => s.clean());
  sweep(d, s, 5, 5, [[10, 1.6, 0.8]]);
}
function tight(d: Demo, s: RidesSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(3, BUTTON, () => s.book());
}
function fails(d: Demo, s: RidesSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  for (const t of [1.4, 4.4, 7.4, 10.8]) h.tap(t, BUTTON, () => s.book());
}

export const rides: Piece<RidesSim> = {
  id: "rides",
  room: ROOM,
  duration: 16,
  marks: [[0, "The cheapest"], [1.4, "Now"], [3.3, "Later"], [5.6, "Too late"], [6.9, "11:00 am"], [9.1, "Booking"], [10.4, "Booked"]],
  poster: 7.9,
  tracks: [
    { label: "Column", read: (s) => s.column.x / 10, show: (n) => (n * 10).toFixed(1) },
    { label: "Bar to line", read: (s) => s.morph.x, show: pct },
    { label: "Sheet", read: (s) => s.cover.x / 600, show: (n) => `${Math.round(n * 600)} pt` },
    { label: "Map", read: (s) => s.near.x, show: pct },
  ],
  create: (v) => new RidesSim(v),
  demo: usual,
  cases: {
    rain: { duration: 9, marks: [[0, "It’s pouring"], [2, "What it costs now"], [4.3, "Once it stops"]], poster: 1, demo: rain },
    full: { duration: 9, marks: [[0, "It’s full"], [2.4, "We’ll tell you"], [4.6, "Another time"]], poster: 1.4, demo: full },
    rise: { duration: 8, marks: [[0, "The usual"], [3.2, "Fares go up"]], poster: 4.4, demo: wait },
    delayed: { duration: 10, marks: [[0, "On time"], [2.6, "40 min late"], [5, "Every time works"]], poster: 4, demo: delayed },
    tight: { duration: 12, marks: [[0, "You won’t make it"], [3.1, "Going anyway"], [7, "On the way"]], poster: 1.4, demo: tight },
    offline: { duration: 8, marks: [[0, "No signal"], [5, "Back online"]], poster: 1.4, demo: wait },
    fails: { duration: 15, marks: [[0, "Book it"], [2.8, "It didn’t work"], [5.8, "Or again"], [8.8, "Or a third time"], [12.2, "Booked"]], poster: 3.6, demo: fails },
    cancelled: { duration: 13, marks: [[0, "On the way"], [3.6, "Not any more"], [6.8, "Somebody else"]], poster: 8.2, demo: wait },
  },
  View: load,
};
