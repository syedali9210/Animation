"use client";
import { bezier, clamp, type Bezier } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Demo, Piece } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { hands, HIGH, later, rupees, Screen, Scroll, smooth, WIDE } from "./ios/kit";
import { dish } from "./ios/menu";
import { Camera, from, metres, Route, type Look, type P } from "./ios/road";
import { pct, px } from "./kit";
import { ROOM } from "./phone";
import type { Box, Line, Toss } from "./shop";

/*
 * An order going through. Green floods out of the button, what you ordered bursts out of a tick, and the tick unbends
 * into the road from the kitchen to your door. Your door stays near the bottom of the map, and the map comes in closer
 * each time the rider crosses a ring.
 */

/** From the kitchen in Ulsoor to your door in Indiranagar. Your door's at nought. */
export const ROAD = new Route([
  [-1636, 687], [-1624, 684], [-1630, 660], [-1637, 636], [-1616, 630], [-1544, 610], [-1502, 595], [-1445, 682], [-1430, 699], [-1421, 705], [-1406, 714], [-1381, 723],
  [-1352, 736], [-1329, 752], [-1303, 776], [-1288, 798], [-1278, 803], [-1267, 806], [-1218, 807], [-1169, 806], [-1079, 795], [-885, 775], [-826, 773], [-617, 778],
  [-577, 781], [-414, 786], [-414, 784], [-425, 702], [-458, 523], [-475, 412], [-483, 378], [-489, 362], [-506, 326], [-509, 310], [-509, 281], [-498, 171],
  [-492, 55], [-482, 61], [-307, 136], [-296, 139], [-259, 145], [-107, 153], [-3, 158], [-4, 147], [-5, 136], [0, 0],
], [[0, "RK Mutt Road"], [203, "Old Madras Road"], [529, "CMH Road"], [1386, "Yogananda Road"], [2127, "7th Main Road"], [2634, "1st Cross"]]);
export const HOME: P = [0, 0];
/** Where CMH Road ends. */
export const SIGNAL = ROAD.along[25];
/** Where the scooter stops, a few steps short of your door. */
const GATE = ROAD.length - 24;
export const RINGS = [250, 500, 1000];
/** How to look at it from this far along. It's turned so the rest of the road runs up the screen. */
const STOPS = [[0, 305, 35], [1175, 311, 35], [2105, 299, 45], [2440, 326, 45], [2640, 341, 45]] as const;

/** The middle of the button it all comes out of, and how far down the tick is. */
export const HEART = [201, 811] as const, TICK = 278;
export const WINDOW = 15, MOST = 6;
/** Things people add at the last minute. */
const PAIRS = ["chai", "samosa", "brownie", "fries", "mango"];
export const SWAP = "samosa";
const START: Line[] = [{ id: "biryani", n: 1 }, { id: "momos", n: 1 }, { id: "coldcoffee", n: 2 }, { id: "gulab", n: 1 }];

const IN: Bezier = [0.55, 0.02, 0.35, 1], DRAW: Bezier = [0.5, 0, 0.2, 1], CLOSE: Bezier = [0.45, 0, 0.12, 1], FLY = bezier([0.36, 0.02, 0.72, 0.86] as Bezier);

/** 9:52 pm, so many minutes from now. */
const clock = (minutes: number) => `${9 + Math.floor((41 + minutes) / 60)}:${String((41 + minutes) % 60).padStart(2, "0")} pm`;
export const words = (m: number) => (m >= 1000 ? `${+(m / 1000).toFixed(1)} km` : `${m} m`);
/** To the nearest thing you'd say out loud. */
const round = (m: number) => {
  const step = m >= 1000 ? 100 : m >= 200 ? 50 : 10;
  return Math.max(Math.round(m / step) * step, 10);
};

interface Drive { track: number[]; red: readonly [number, number]; secs: number }
const drives = new Map<boolean, Drive>();
/** Rides the whole way once: slower round corners, stopping at the signal, easing up to the gate. */
function drive(slowly: boolean): Drive {
  const had = drives.get(slowly);
  if (had) return had;
  const step = 1 / 30, track = [0];
  let d = 0, v = 0, waited = 0, stop = 0;
  while (d < GATE - 0.4 && track.length < 30 * 150) {
    const rest = GATE - d, gap = SIGNAL - 14 - d;
    // Fast while it's a dot on the map, and slower as it looks closer.
    let aim = (30 + 230 * (rest / GATE) ** 1.15) * (slowly ? 0.8 : 1) * (1 - 0.5 * ROAD.bend(d + v * 0.25));
    if (waited < 2.6 && gap < 260) {
      if (gap < 1.5) {
        if (!waited) stop = track.length * step;
        waited += step;
        aim = v = 0;
      } else aim = Math.min(aim, Math.sqrt(124 * gap));
    }
    aim = Math.min(aim, Math.sqrt(28 * rest) + 2);
    v += clamp(aim - v, -150 * step, 80 * step);
    d += Math.max(v, 0) * step;
    track.push(Math.min(d, GATE));
  }
  const made: Drive = { track, red: [stop, stop + 2.6], secs: track.length * step };
  drives.set(slowly, made);
  return made;
}

const PHASES = ["bag", "stuck", "placing", "checking", "placed", "packing", "riding", "gate", "delivered"] as const;
export type Phase = (typeof PHASES)[number];
type Scene = "usual" | "riding" | "missing" | "rain" | "lost" | "unsure" | "fails";

export class PlacedSim extends Screen {
  readonly scene: Scene;
  phase: Phase = "bag";

  /* What's being ordered. */
  lines: Line[] = START.map((l) => ({ ...l }));
  coupon = false;
  out: string | null = null;
  refused = { id: "", at: -9 };
  waiting: string[] = [];
  extras: string[] = [];
  tosses: Toss[] = [];
  private made = 0;
  scroll = new Scroll(0, 874);
  rows = new Map<string, Scroll>();

  /* How it's going. */
  cancelled = false;
  unwinding = false;
  asking = false;
  missing: string | null = null;
  raining = false;
  arrival = 11;
  left = WINDOW;
  private passed = 0;
  failed = -9;
  coming = false;
  quiet = false;
  calling = false;
  saying = false;
  said: string | null = null;
  stars = 0;
  wrong: string[] = [];
  landed = -9;
  /** When Ravi left your gate. */
  goneAt = -9;
  private tries = 0;
  private run = 0;

  /* The celebration. */
  wall = false;
  wallUp = false;
  heart: readonly [number, number] = HEART;
  flood = new Tween(0);
  drawn = new Tween(0);
  road = new Tween(0);
  punch = -9;
  burst = -9;
  signed = -9;
  isSigned = false;
  feast: string[] = [];
  /** The map's all that's under the order now, and Ravi, the road and your door are on it. */
  mapUp = false;
  onMap = -1;
  sheet = new Spring(0);
  tall = new Spring(427);

  /* The ride. */
  private started = false;
  time = 0;
  private slowly = false;
  ring = 0;
  pulsed = -9;
  private far = new Spring(0);
  private up = new Spring(0);
  private door = new Spring(0);
  private lean = new Spring(0);
  loose = false;
  private panE = new Spring(0);
  private panN = new Spring(0);
  private told = "";

  constructor(values: Values) {
    super(values);
    this.scene = values.case ?? "usual";
    if (this.scene === "riding" || this.scene === "lost") this.jump();
  }

  is(...phases: Phase[]) {
    return phases.includes(this.phase);
  }
  past(phase: Phase) {
    return PHASES.indexOf(this.phase) >= PHASES.indexOf(phase);
  }
  protected get mid() {
    return !this.is("bag", "stuck", "delivered") || this.asking;
  }
  clean() {
    this.become(new PlacedSim(this.values) as this);
  }
  cancel() {
    super.cancel();
    this.scroll.drop(0);
  }
  row(id: string) {
    let r = this.rows.get(id);
    if (!r) this.rows.set(id, (r = new Scroll(900, 402)));
    return r;
  }
  private to(phase: Phase) {
    this.phase = phase;
    this.rev++;
  }

  /* ---------------------------------------------------------------- the bag */

  has() {
    return true;
  }
  price(id: string) {
    return dish(id).price;
  }
  old(id: string) {
    return dish(id).was;
  }
  count(id: string) {
    return this.lines.find((l) => l.id === id)?.n ?? 0;
  }
  get many() {
    return this.lines.reduce((sum, l) => sum + l.n, 0);
  }
  get items() {
    return this.lines.reduce((sum, l) => sum + this.price(l.id) * l.n, 0);
  }
  get off() {
    return this.coupon ? Math.min(Math.floor(this.items / 2), 100) : 0;
  }
  get delivery() {
    return this.items >= 199 ? 0 : 25;
  }
  get due() {
    return this.items - this.off + this.delivery;
  }
  get saved() {
    return this.lines.reduce((sum, l) => sum + ((this.old(l.id) ?? this.price(l.id)) - this.price(l.id)) * l.n, 0) + this.off + (this.delivery ? 0 : 25);
  }
  get pairs() {
    return PAIRS.filter((id) => !this.count(id));
  }
  add(id: string) {
    const line = this.lines.find((l) => l.id === id);
    if (line && line.n >= MOST) {
      this.refused = { id, at: this.t };
      this.cue?.("no");
    } else {
      if (line) line.n++;
      else this.lines.push({ id, n: 1 });
      this.cue?.("tick");
    }
    this.cancelled = false;
    this.rev++;
  }
  less(id: string) {
    const line = this.lines.find((l) => l.id === id);
    if (!line) return;
    if (--line.n === 0) {
      this.lines = this.lines.filter((l) => l !== line);
      this.out = id;
    }
    this.cue?.("tick");
    this.rev++;
  }
  wait() {}
  use() {
    this.coupon = true;
    this.cue?.("done");
    this.rev++;
  }

  /* --------------------------------------------------------- placing it */

  /** "Home by 9:52 pm" */
  get promise() {
    return `Home by ${clock(this.arrival)}`;
  }

  place() {
    if (!this.is("bag", "stuck") || !this.many || this.unwinding) return;
    const run = ++this.run, then = (secs: number, fn: () => void) => this.soon.in(secs, () => this.run === run && fn());
    this.tries++;
    this.cancelled = false;
    this.feast = this.lines.flatMap((l) => Array<string>(Math.min(l.n, 2)).fill(l.id));
    this.cue?.("tap");
    this.to("placing");
    then(1.15, () => {
      if (this.scene === "fails" && this.tries === 1) {
        this.failed = this.t;
        this.cue?.("no");
        return this.to("stuck");
      }
      if (this.scene !== "unsure" || this.tries > 1) return this.celebrate();
      this.cue?.("tick");
      this.to("checking");
      then(3.4, () => this.celebrate());
    });
  }

  private celebrate() {
    const { run } = this, { secs = 0.62 } = this.values, then = (wait: number, fn: () => void) => this.soon.in(wait, () => this.run === run && this.phase === "placed" && (fn(), this.rev++));
    this.left = WINDOW;
    this.passed = 0;
    this.extras = this.pairs.filter((id) => id !== SWAP);
    this.wall = true;
    this.heart = HEART;
    this.flood.jump(28);
    this.flood.go(1200, motion.reduced ? 0.25 : secs, IN);
    this.drawn.jump(0);
    this.road.jump(0);
    this.cue?.("puff");
    this.to("placed");
    const at = secs - 0.38;
    then(at, () => {
      this.wallUp = true;
      this.drawn.go(1, 0.4, DRAW);
    });
    then(at + 0.28, () => {
      this.burst = this.punch = this.signed = this.t;
      this.isSigned = true;
      this.cue?.("cheer");
    });
    then(at + 0.5, () => (this.mapUp = true));
    then(2.7 + at - 0.24, () => this.pack());
  }
  /** Someone who's seen it before can tap past it. */
  skip() {
    if (this.phase === "placed" && this.isSigned) this.pack();
  }

  /** The wall closes round your door, and there's the map. */
  private pack() {
    const run = this.run, { close = 0.9 } = this.values, then = (wait: number, fn: () => void) => this.soon.in(wait, () => this.run === run && (fn(), this.rev++));
    this.mapUp = true;
    this.isSigned = false;
    this.signed = this.t;
    const [x, y] = this.camera.point(HOME), pin = [x, y - 30] as const;
    this.heart = pin;
    this.flood.jump(Math.hypot(Math.max(pin[0], WIDE - pin[0]), Math.max(pin[1], HIGH - pin[1])) + 4);
    this.flood.go(22, close, CLOSE);
    this.road.go(1, close, CLOSE);
    this.cue?.("slide");
    this.to("packing");
    then(0.22, () => (this.sheet.target = 1));
    then(0.3 * (close / 0.9), () => (this.wallUp = false));
    then(close, () => {
      this.onMap = this.t;
      this.cue?.("pop");
    });
    then(close + 0.1, () => (this.wall = false));
  }

  /** Straight to the road. */
  private jump() {
    this.mapUp = true;
    this.onMap = 0;
    this.sheet.jump(1);
    this.phase = "packing";
    this.extras = [];
    this.left = 0.9;
    this.passed = 9;
  }

  private surprise() {
    if (this.scene === "missing" && this.count("momos")) {
      this.missing = "momos";
      this.cue?.("no");
    }
    if (this.scene === "rain") {
      this.raining = this.slowly = true;
      const { run } = this;
      this.soon.in(0.9, () => {
        if (this.run !== run) return;
        this.arrival += 12;
        this.rev++;
      });
    }
    this.rev++;
  }

  private leave() {
    this.started = true;
    this.time = 0;
    // Too late to call it off.
    this.asking = false;
    this.cue?.("go");
    this.to("riding");
  }

  /* ------------------------------------------------------- after it's placed */

  get hasLeft() {
    return this.past("riding");
  }
  comeDown() {
    if (this.coming) return;
    this.coming = true;
    this.cue?.("done");
    this.rev++;
    const { run } = this;
    this.soon.in(2.4, () => this.run === run && this.arrive());
  }
  private arrive() {
    if (this.phase !== "gate") return;
    this.goneAt = this.t;
    this.touched();
    this.cue?.("finish");
    this.to("delivered");
  }
  takeSwap() {
    this.leaveOut();
    this.add(SWAP);
    this.cue?.("done");
  }
  leaveOut() {
    this.lines = this.lines.filter((l) => l.id !== this.missing);
    this.missing = null;
    this.cue?.("tap");
    this.rev++;
  }
  /** One more thing, while there's time. It flies up to the kitchen. */
  addExtra(id: string, box: Box) {
    if (this.hasLeft || this.count(id) + this.tosses.filter((t) => t.id === id).length >= MOST) return;
    this.cue?.("tap");
    const [x, y] = this.camera.point(ROAD.start);
    if (motion.reduced) this.land({ id } as Toss);
    else this.tosses.push({ key: this.made++, id, from: box, to: { x, y }, end: 26, t: 0, p: 0 });
    this.rev++;
  }
  private land({ id }: Toss) {
    const line = this.lines.find((l) => l.id === id);
    if (line) line.n++;
    else this.lines.push({ id, n: 1 });
    this.landed = this.t;
    this.cue?.("drop");
    this.rev++;
  }
  ask(on: boolean) {
    this.asking = on;
    this.cue?.(on ? "open" : "shut");
    this.rev++;
  }
  hush() {
    this.quiet = !this.quiet;
    this.cue?.(this.quiet ? "on" : "off");
    this.rev++;
  }
  call() {
    this.calling = !this.calling;
    this.saying = false;
    this.cue?.("tap");
    this.rev++;
  }
  message(on: boolean) {
    this.saying = on;
    this.cue?.(on ? "open" : "shut");
    this.rev++;
  }
  say(line: string) {
    this.said = line;
    this.saying = false;
    this.cue?.("send");
    this.rev++;
  }
  rate(stars: number) {
    this.stars = stars;
    this.cue?.("tick", stars / 5);
    this.rev++;
  }
  complain(word: string) {
    this.wrong = this.wrong.includes(word) ? this.wrong.filter((w) => w !== word) : [...this.wrong, word];
    this.cue?.("tick");
    this.rev++;
  }

  /** Taken back, all the way to the button. */
  undo() {
    if (this.hasLeft) return;
    const run = ++this.run, then = (wait: number, fn: () => void) => this.soon.in(wait, () => this.run === run && (fn(), this.rev++));
    this.asking = false;
    this.unwinding = true;
    this.isSigned = false;
    this.burst = -9;
    this.loose = false;
    this.sheet.target = 0;
    this.cue?.("undo");
    this.rev++;
    then(0.2, () => {
      const [x, y] = this.camera.point(HOME);
      this.heart = [x, y - 30];
      this.wall = true;
      this.onMap = -1;
      this.flood.jump(22);
      this.flood.go(900, 0.55, [0.6, 0, 0.4, 1]);
      this.road.go(0, 0.55, [0.6, 0, 0.4, 1]);
    });
    then(0.44, () => (this.wallUp = true));
    then(0.8, () => {
      this.mapUp = false;
      this.drawn.go(0, 0.34, [0.5, 0, 0.5, 1]);
    });
    then(1.04, () => {
      this.heart = HEART;
      this.flood.jump(900);
      this.flood.go(28, 0.5, [0.5, 0, 0.3, 1]);
    });
    then(1.2, () => (this.wallUp = false));
    then(1.54, () => {
      this.wall = this.unwinding = false;
      this.missing = null;
      this.cancelled = true;
      this.to("bag");
    });
  }

  /* --------------------------------------------------------------- the ride */

  private get drive() {
    return drive(this.slowly || this.scene === "rain");
  }
  /** When Ravi's phone stops saying where it is. */
  private get silent(): readonly [number, number] | null {
    const { red } = this.drive;
    return this.scene === "lost" ? [red[1] + 1.5, red[1] + 9.5] : null;
  }
  private at(t: number) {
    const { track } = this.drive, i = t * 30, a = Math.floor(i);
    return a >= track.length - 1 ? GATE : track[a] + (track[a + 1] - track[a]) * (i - a);
  }
  /** How far along the road Ravi is, as far as we know. */
  get metres() {
    if (!this.started) return 0;
    const hush = this.silent, t = this.time;
    if (!hush || t < hush[0]) return this.at(t);
    const last = this.at(hush[0]);
    // Heard from again, so the scooter catches up.
    return t < hush[1] ? last : last + (this.at(t) - last) * smooth((t - hush[1]) / 1.6);
  }
  get stopped() {
    const { red } = this.drive;
    return this.started && this.time >= red[0] && this.time < red[1];
  }
  get silence() {
    const hush = this.silent;
    return hush && this.phase === "riding" && this.time >= hush[0] && this.time < hush[1] ? Math.floor((this.time - hush[0]) * 5) + 20 : null;
  }
  get moving() {
    return this.phase === "riding" && !this.stopped && this.silence === null;
  }
  get away() {
    return words(round(metres(ROAD.place(this.metres), HOME)));
  }
  get street() {
    return ROAD.street(this.metres);
  }
  /** The script hasn't got all day. */
  hurry(p: number) {
    if (this.phase === "riding") this.time = Math.max(this.time, this.drive.secs * p);
  }
  /** How far into the ride the light turns red. */
  get light() {
    return this.drive.red[0] / this.drive.secs;
  }
  private get minutes() {
    return Math.max(Math.ceil((1 - this.time / this.drive.secs) * (this.slowly ? 10 : 7)), 1);
  }

  /** The one thing you'd want to know. */
  get headline() {
    const { minutes } = this;
    return this.phase === "riding" ? `${minutes} ${minutes === 1 ? "minute" : "minutes"}` : this.phase === "gate" ? "Ravi’s at your gate" : this.phase === "delivered" ? "Dig in" : this.promise;
  }
  /** What's happening to it now. */
  get doing() {
    switch (this.phase) {
      case "riding":
        if (this.silence !== null) return `Lost Ravi’s signal on ${this.street}`;
        if (this.stopped) return `Waiting at the ${this.street} signal`;
        return this.raining ? `${this.away} away, riding slowly in the rain` : `${this.away} away, on ${this.street}`;
      case "gate":
        return `${rupees(this.due)} at the door, cash or UPI`;
      case "delivered":
        return `Dropped off at ${clock(this.arrival - 2)}`;
      default:
        return this.missing ? "The kitchen needs to know one thing" : this.raining ? "It’s raining, so it’ll take a bit longer" : "It’s on the stove";
    }
  }
  /** What it says over the rider. */
  get tag() {
    if (this.phase === "riding") return this.silence !== null ? `Seen ${this.silence} s ago` : this.stopped ? "Red light" : this.away;
    return this.phase === "gate" ? "Here" : this.phase === "delivered" ? "" : "Ravi";
  }
  get worrying() {
    return !!this.missing || this.silence !== null || (this.raining && !this.past("gate"));
  }

  /* --------------------------------------------------------------- the map */

  /** How tall the sheet is, which depends what's on it. */
  get covered() {
    if (this.phase === "delivered") return this.stars && this.stars < 4 ? 373 : 275;
    return this.phase === "gate" ? 257 : this.phase === "riding" ? 247 : this.missing ? 437 : 427;
  }
  /** How far ahead of the middle of the map a point this far down the screen is, for each metre the camera's off. */
  private ground(y: number, lean: number) {
    const f = HIGH / 2 / Math.tan(Math.PI / 12), u = HIGH / 2 - y, p = (lean * Math.PI) / 180;
    return u / (f * Math.cos(p) - u * Math.sin(p));
  }
  /** As close as it can get with the rest of the ride in view. */
  private aim() {
    const [start, up, lean] = this.values.follow === false ? STOPS[0] : STOPS[this.ring], f = HIGH / 2 / Math.tan(Math.PI / 12);
    const door = HIGH - this.covered - (this.covered > HIGH * 0.45 ? 52 : 82), r = (up * Math.PI) / 180, p = (lean * Math.PI) / 180;
    const low = this.ground(door, lean), high = this.ground(172, lean), reach = WIDE / 2 - 66;
    let far = 420;
    for (let m = start; m <= ROAD.length; m += 20) {
      const [e, n] = ROAD.place(m), ahead = n * Math.cos(r) + e * Math.sin(r), side = e * Math.cos(r) - n * Math.sin(r);
      far = Math.max(far, ahead / (high - low), ((f * Math.abs(side)) / reach - ahead * Math.sin(p)) / (1 + low * Math.sin(p)));
    }
    return { far: Math.log(far), up, door, lean };
  }
  private aimed = "";
  private follow(dt: number) {
    const key = `${this.ring} ${this.covered.toFixed(1)} ${this.values.follow}`, first = !this.aimed;
    if (key !== this.aimed) {
      this.aimed = key;
      const look = this.aim();
      for (const k of ["far", "up", "door", "lean"] as const) this[k].target = look[k];
    }
    const { response = 1.15 } = this.values;
    for (const k of ["far", "up", "door", "lean"] as const) {
      if (first || this.onMap < 0) this[k].jump(this[k].target);
      else if (!this.loose) this[k].step(dt, response, 1);
    }
    if (this.loose) return;
    this.panE.target = this.panN.target = 0;
    this.panE.step(dt, 0.7, 1);
    this.panN.step(dt, 0.7, 1);
  }
  get look(): Look {
    if (!this.aimed) this.follow(0);
    const far = Math.exp(this.far.x), up = this.up.x, lean = this.lean.x, [e, n] = from([this.panE.x, this.panN.x], -this.ground(this.door.x, lean) * far, up);
    return { e, n, far, lean, up };
  }
  get camera() {
    return new Camera(this.look, WIDE, HIGH);
  }
  /** You've moved it yourself: whatever was under your finger stays there. */
  pull(grip: P, x: number, y: number) {
    if (!this.loose) {
      this.loose = true;
      this.rev++;
    }
    const [e, n] = this.camera.ground(x, y);
    this.panE.jump(clamp(this.panE.x + grip[0] - e, -2600, 900));
    this.panN.jump(clamp(this.panN.x + grip[1] - n, -900, 1500));
  }
  back() {
    this.loose = false;
    this.cue?.("snap");
    this.rev++;
  }

  protected move(dt: number) {
    this.scroll.step(dt);
    for (const r of this.rows.values()) r.step(dt);
    this.flood.step(dt);
    this.drawn.step(dt);
    this.road.step(dt);
    this.sheet.step(dt, this.sheet.target ? 0.62 : 0.3, this.sheet.target ? 0.88 : 1);
    this.tall.target = this.covered;
    if (this.sheet.x < 0.02) this.tall.jump(this.covered);
    else this.tall.step(dt, 0.46, 0.9);

    if (this.phase === "packing" && !this.unwinding) {
      this.passed += dt;
      if (this.passed >= 2 && this.passed - dt < 2) this.surprise();
      // Nobody leaves until they know what to bring.
      if (!this.missing) this.left -= dt;
      if (this.left <= 0) this.leave();
    }
    if (this.phase === "riding") {
      this.time += dt * (this.values.pace ?? 1.4);
      const now = STOPS.findLastIndex(([from]) => from <= this.metres);
      if (now > this.ring) {
        this.ring = now;
        this.pulsed = this.t;
        this.cue?.("hop");
      }
      if (this.time >= this.drive.secs) {
        this.cue?.("done");
        this.to("gate");
        const { run } = this;
        this.soon.in(14, () => this.run === run && !this.coming && this.arrive());
      }
    }
    this.follow(dt);

    for (const toss of this.tosses) {
      toss.t += dt;
      toss.p = FLY(Math.min(1, toss.t / 0.64));
    }
    const down = this.tosses.filter((t) => t.t >= 0.64);
    if (down.length) {
      this.tosses = this.tosses.filter((t) => t.t < 0.64);
      down.forEach((t) => this.land(t));
    }

    const told = this.mapUp ? `${this.headline} ${this.doing} ${this.tag} ${Math.ceil(this.left)}` : "";
    if (told !== this.told) {
      this.told = told;
      this.rev++;
    }
  }
}

const load = later<PlacedSim>(() => import("./ios/PlacedView"));

/* --------------------------------------------------------------- the scripts */

/* Where things are, for the finger. */
const DIALOG = [201, 755] as const, LAST = [201, 819] as const;

function usual(d: Demo, s: PlacedSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(1.5, HEART, () => s.place());
  h.tap(8.4, [358, 630], () => s.addExtra("brownie", { x: 252, y: 600, w: 60, h: 60 }));
  d.at(10.4, () => (s.left = Math.min(s.left, 0.3)));
  d.during(11.2, 22.4, (p) => s.hurry(0.02 + 0.98 * p));
  h.tap(24.6, LAST, () => s.comeDown());
  h.tap(29.2, [352, 748], () => s.rate(5));
}
function riding(d: Demo, s: PlacedSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  d.during(1.6, 12.4, (p) => s.hurry(p));
  h.tap(4, [301, 747], () => s.message(true));
  h.tap(5.6, [206, 696], () => s.say("The gate’s on the left"));
  h.tap(14, LAST, () => s.comeDown());
  h.tap(18.4, [125, 748], () => s.rate(2));
  h.tap(20.2, [116, 705], () => s.complain("Late"));
  h.tap(22.4, LAST, () => s.clean());
}
/** Straight past the celebration, to what's different. */
function start(d: Demo, s: PlacedSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(0.9, HEART, () => s.place());
  return h;
}
function missing(d: Demo, s: PlacedSim) {
  const h = start(d, s);
  h.tap(3.5, [201, 600], () => s.skip());
  h.tap(8.2, [108, 628], () => s.takeSwap());
}
function rain(d: Demo, s: PlacedSim) {
  const h = start(d, s);
  h.tap(3.5, [201, 600], () => s.skip());
  d.at(8.4, () => (s.left = Math.min(s.left, 0.3)));
  d.during(9.2, 20, (p) => s.hurry(0.02 + 0.98 * p));
}
function lost(d: Demo, s: PlacedSim) {
  d.at(0.02, () => s.clean());
  d.during(1.4, 7.4, (p) => s.hurry(p * s.light));
  d.during(17.8, 22, (p) => s.hurry(0.76 + 0.24 * p));
}
function unsure(d: Demo, s: PlacedSim) {
  const h = start(d, s);
  h.tap(7.6, [201, 600], () => s.skip());
}
function fails(d: Demo, s: PlacedSim) {
  const h = start(d, s);
  h.tap(4.2, HEART, () => s.place());
  h.tap(7.2, [201, 600], () => s.skip());
  h.tap(10.4, [201, 832], () => s.ask(true));
  h.tap(12.2, DIALOG, () => s.undo());
}

export const placed: Piece<PlacedSim> = {
  id: "placed",
  room: ROOM,
  duration: 32,
  marks: [[0, "The bag"], [1.5, "Place the order"], [2.8, "It went through"], [5.5, "The tick’s a road"], [8.4, "One more thing"], [10.7, "On its way"], [22.4, "At your gate"], [27.2, "Dig in"]],
  poster: 3.85,
  tracks: [
    { label: "Green", read: (s) => Math.min(s.flood.x, 900), show: px },
    { label: "Tick to road", read: (s) => s.road.x, show: pct },
    { label: "Sheet", read: (s) => s.sheet.x, show: pct },
    { label: "Ravi", read: (s) => s.metres, show: (n) => `${Math.round(n)} m` },
  ],
  create: (v) => new PlacedSim(v),
  demo: usual,
  cases: {
    riding: { duration: 23.6, marks: [[0, "On its way"], [4, "Message Ravi"], [12.4, "At your gate"], [16.5, "Dig in"], [18.4, "Two stars"]], poster: 7, demo: riding },
    missing: { duration: 12, marks: [[0, "The bag"], [0.9, "Place the order"], [5.6, "Out of momos"], [8.2, "Swap it"]], poster: 7, demo: missing },
    rain: { duration: 21.6, marks: [[0, "The bag"], [0.9, "Place the order"], [5.6, "It’s raining"], [8.7, "Riding slowly"]], poster: 7.4, demo: rain },
    lost: { duration: 24.4, marks: [[0, "On its way"], [10.4, "No signal"], [16.1, "There again"], [22, "At your gate"]], poster: 12.4, demo: lost },
    unsure: { duration: 11, marks: [[0, "The bag"], [0.9, "Place the order"], [2.2, "Checking"], [5.6, "It went through"]], poster: 3.6, demo: unsure },
    fails: { duration: 16.6, marks: [[0, "The bag"], [0.9, "Place the order"], [2.2, "It didn’t"], [4.2, "Try again"], [10.4, "Cancel it"]], poster: 3, demo: fails },
  },
  View: load,
};
