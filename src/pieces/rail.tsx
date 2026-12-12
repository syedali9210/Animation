"use client";
import { clamp } from "@/engine/math";
import { Spring, Tween } from "@/engine/spring";
import type { Demo, Piece } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { hands, HIGH, later, Screen, smooth, type Glyph } from "./ios/kit";
import { pct } from "./kit";
import { ROOM } from "./phone";

/*
 * Two minutes to find one coach out of twenty. It tells you where to stand, so that your own door stops in front of you.
 */

/* ----------------------------------------------------------------- the train */

export type Kind = "engine" | "ac" | "sleeper" | "general" | "van";
export interface Coach { id: number; code: string; kind: Kind }

const CODES = ["GS", "GS", "A2", "A1", "H1", "B5", "B4", "B3", "B2", "B1", "S7", "S6", "S5", "S4", "S3", "S2", "S1", "GS", "GS", ""];
/** All of it, from the front. */
export const TRAIN: Coach[] = [
  { id: 0, code: "", kind: "engine" },
  ...CODES.map((code, i): Coach => ({ id: i + 1, code, kind: !code ? "van" : code === "GS" ? "general" : code[0] === "S" ? "sleeper" : "ac" })),
];
export const MINE = TRAIN.find((c) => c.code === "B4")!;
export const NAME = "Chennai Mail", NUMBER = "12658", BERTH = 20;

/* In metres along the platform, from its left end. */
export const ENGINE = 20.6, LONG = 23.5, FRONT = 22, BETWEEN = 0.7;
/** From the end of a coach to the middle of its door. */
const DOOR = 1.05;
const along = (slot: number) => (slot ? FRONT + ENGINE + BETWEEN + (slot - 1) * (LONG + BETWEEN) : FRONT);
/** How far back it is. Sometimes the whole train's the other way round, all but the engine. */
const slotOf = (c: Coach, flipped: boolean) => (c.id && flipped ? TRAIN.length - c.id : c.id);
export const startOf = (c: Coach, flipped: boolean) => along(slotOf(c, flipped));
export const END = along(TRAIN.length - 1) + LONG;
/** The coach whose board is over this part of the platform. */
export const boardAt = (m: number, flipped: boolean) =>
  TRAIN.filter((c) => c.code).reduce((a, b) => (Math.abs(startOf(b, flipped) + LONG / 2 - m) < Math.abs(startOf(a, flipped) + LONG / 2 - m) ? b : a));

/** Where the stairs up to the footbridge are. */
export const STAIRS = 324;
export const PLACES: { n: Glyph; name: string; more: string; at: number }[] = [
  { n: "seat", name: "Waiting hall", more: "It’s air conditioned", at: 372 },
  { n: "cup", name: "Tea stall", more: "Open all night", at: 186 },
  { n: "wc", name: "Toilets", more: "Near the lift", at: 250 },
];

/** 5:41 in the evening, and so many minutes. */
export const clock = (m: number, pm = true) => {
  const all = 17 * 60 + 41 + Math.floor(m), h = Math.floor(all / 60) % 24;
  return `${h % 12 || 12}:${String(all % 60).padStart(2, "0")}${pm ? (h < 12 ? " am" : " pm") : ""}`;
};
export const timer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Quicker than you'd really walk, in metres a second, so it isn't a long wait. */
const PACE = 13;
/** How long it stops for, in seconds, and how late it is, in minutes. */
export const HALT = 120, LATE = 42;

/* Where things are on the phone. */
export const ROOF = 206;
/** How tall the card is, for what it's got to say. */
const CARD = { finding: 201, boarding: 269, lost: 211, late: 286, missed: 289, aboard: 218 };

type Scene = "usual" | "arriving" | "platform" | "flipped" | "lost" | "rush" | "late" | "missed";

export class RailSim extends Screen {
  readonly scene: Scene;
  train: "away" | "coming" | "stopped" | "leaving" | "gone" = "away";
  platform = 2;
  flipped = false;
  lost: boolean;
  aboard = false;
  /** On your way to another platform. */
  crossing = false;
  walking = false;
  /** Seconds until it goes. */
  seconds: number;
  calls = true;
  wakes = true;
  copied = false;
  private begun = false;
  private told = "";

  /* You. */
  private from: number;
  private to: number;
  private leftAt = -1;
  private nearest: { car: Coach; door: number };

  /* It. */
  private movedAt = 0;
  private comesAt = -1;
  private goesAt = -1;
  private passed = 0;

  /* Where it's looking, in metres along from you. */
  pan = new Spring(0);
  loose = false;
  private grip: number | null = null;
  private quick = 0.9;
  private backIn = 0;

  /** How much of the way round the train's been turned, and how much of the new platform you can see. */
  turn = new Tween(0);
  push = new Tween(1);
  walked = new Tween(0);
  card = new Spring(0);

  constructor(values: Values) {
    super(values);
    const scene: Scene = (this.scene = values.case ?? "usual");
    this.from = this.to = { usual: 262, arriving: 200, platform: 288, flipped: 270, rush: 338, missed: 338 }[scene as string] ?? 312;
    this.lost = scene === "lost";
    if (scene === "rush" || scene === "missed") this.train = "stopped";
    this.seconds = scene === "rush" ? 30 : HALT;
    this.nearest = { car: MINE, door: this.door };
    for (const car of TRAIN) {
      if (!car.code) continue;
      for (const door of [startOf(car, false) + DOOR, startOf(car, false) + LONG - DOOR]) {
        if (Math.abs(door - this.from) < Math.abs(this.nearest.door - this.from)) this.nearest = { car, door };
      }
    }
    // It starts at your coach, then comes to you, so you see how far it is.
    if (["usual", "platform", "flipped"].includes(scene)) this.pan.jump(this.target - this.from);
    this.card.jump(HIGH - 8 - this.tall);
  }

  protected get mid() {
    return this.walking || this.train === "coming" || this.train === "leaving" || this.t < 3;
  }
  clean() {
    this.become(new RailSim(this.values) as this);
  }
  cancel() {
    super.cancel();
    this.grip = null;
  }

  /* ---------------------------------------------------------------- where */

  /** Your own coach's door, the one nearer your berth. */
  get door() {
    return startOf(MINE, this.flipped) + (this.flipped ? LONG - DOOR : DOOR);
  }
  /** When there's no time, the nearest one will do. */
  get rushed() {
    return this.scene === "rush";
  }
  get ride() {
    return this.rushed ? this.nearest.car : MINE;
  }
  /** How many coaches you'd have to walk through, inside. */
  get coachesAway() {
    return Math.abs(this.nearest.car.id - MINE.id);
  }
  get target() {
    return this.crossing ? STAIRS : this.rushed ? this.nearest.door : this.door;
  }
  get you() {
    if (this.leftAt < 0) return this.from;
    const t = clamp((this.t - this.leftAt) / (Math.abs(this.to - this.from) / PACE + 0.8), 0, 1);
    return this.from + (this.to - this.from) * (t + (smooth(t) - t) * 0.6);
  }
  /** Metres to go. Less than nothing is to the left. */
  get gap() {
    return Math.round(this.target - this.you);
  }
  get here() {
    return Math.abs(this.gap) < 2 && !this.lost && !this.crossing;
  }
  /** Metres, as you'd say it. */
  get metres() {
    const m = Math.abs(this.gap);
    return m > 20 ? Math.round(m / 5) * 5 : m;
  }
  /** How many metres the train still has to come. Less than nothing once it's pulling out. */
  get back() {
    const t = this.t - this.movedAt;
    switch (this.train) {
      case "coming": return Math.max(this.target - FRONT + 18, 120) * (1 - clamp(t / this.brake, 0, 1)) ** 2;
      case "stopped": return 0;
      // Faster and faster, then steady.
      case "leaving": return t < 6.5 ? -1.2 * t * t : -50.7 - 15.6 * (t - 6.5);
      default: return null;
    }
  }
  private get brake(): number {
    return this.values.brake ?? 7;
  }
  /** The middle of the screen, along the platform. */
  get look() {
    return (this.aboard ? this.target + (this.back ?? 0) : this.you) + this.pan.x;
  }
  /** The edge of the platform, down the phone. */
  get edge() {
    return ROOF + (this.card.x - ROOF) * 0.57;
  }

  /* ----------------------------------------------------------- what happens */

  private story() {
    const { soon } = this, go = () => this.walk(), come = () => this.comeIn();
    const plan = (walk: number, comes: number) => {
      soon.in(walk, go);
      soon.in(comes, come);
      this.comesAt = comes + this.brake;
    };
    if (this.pan.x) {
      soon.in(0.8, () => {
        if (this.loose) return;
        this.quick = 1.5;
        this.pan.target = 0;
      });
    }
    switch (this.scene) {
      case "usual": return plan(2.6, 9.6);
      case "arriving": return plan(1.2, 1.8);
      case "platform":
        soon.in(2.6, go);
        soon.in(5, () => this.change());
        soon.in(6.2, go);
        soon.in(11.8, () => this.cross());
        return plan(12.6, 18.4);
      case "flipped":
        soon.in(2.6, go);
        soon.in(5.2, () => this.turnRound());
        return plan(7.2, 14.4);
      case "rush":
        this.goesAt = 30;
        return soon.in(1.8, go);
      case "missed": return soon.in(0.7, () => this.leave());
    }
  }
  private walk() {
    if (this.aboard) return;
    this.from = this.you;
    this.to = this.target;
    this.leftAt = this.t;
    this.walking = true;
    this.comeBack();
  }
  private comeIn() {
    this.movedAt = this.t;
    this.train = "coming";
    this.passed = 0;
    this.cue?.("go");
    this.comeBack();
  }
  private arrive() {
    this.train = "stopped";
    this.goesAt = this.t + HALT;
    this.cue?.("done");
    this.comeBack();
  }
  private change() {
    this.stay();
    this.platform = 1;
    this.crossing = true;
    this.cue?.("no");
    this.rev++;
  }
  private cross() {
    this.from = this.to = STAIRS;
    this.leftAt = -1;
    this.crossing = this.walking = false;
    this.push.jump(0);
    this.push.go(1, 0.8, smooth);
    this.cue?.("slide");
    this.rev++;
  }
  private turnRound() {
    this.stay();
    this.flipped = true;
    this.turn.go(1, 1.5, smooth);
    this.cue?.("no");
    this.rev++;
  }
  private stay() {
    this.from = this.to = this.you;
    this.leftAt = -1;
    this.walking = false;
  }
  private leave() {
    this.movedAt = this.t;
    this.train = "leaving";
    this.rev++;
    if (!this.aboard) this.soon.in(14, () => (this.train = "gone"));
  }
  /** You're under this coach's board. */
  stand() {
    const here = this.look;
    this.from = this.to = here;
    this.leftAt = -1;
    this.pan.jump(0);
    this.lost = this.loose = false;
    this.cue?.("done");
    this.rev++;
    const secs = Math.abs(this.target - here) / PACE + 3;
    this.comesAt = this.t + secs + this.brake;
    this.soon.in(1.3, () => this.walk());
    this.soon.in(secs, () => this.comeIn());
  }
  getOn() {
    if (this.aboard) return;
    this.aboard = true;
    this.walking = false;
    this.walked.jump(0);
    this.soon.in(0.7, () => this.walked.go(1, 1.8, smooth));
    this.soon.in(1.8, () => this.leave());
    this.cue?.("done");
    this.rev++;
  }
  copy() {
    this.copied = true;
    this.cue?.("pop");
    this.rev++;
    this.soon.in(1.8, () => {
      this.copied = false;
      this.rev++;
    });
  }
  set(what: "calls" | "wakes") {
    this[what] = !this[what];
    this.cue?.(this[what] ? "on" : "off");
    this.rev++;
  }

  /* ---------------------------------------------------------- looking around */

  /** Doesn't run off either end of the platform. */
  private kept(pan: number) {
    return clamp(this.you + pan, 18, 560) - this.you;
  }
  private hold() {
    this.backIn = 0;
    if (this.loose) return;
    this.loose = true;
    this.rev++;
  }
  /** Comes back to you by itself. */
  letGo() {
    if (!this.lost) this.backIn = 2.6;
  }
  grab() {
    this.hold();
    this.grip = this.pan.x;
    this.pan.jump(this.grip);
  }
  drag(metres: number) {
    if (this.grip !== null) this.pan.jump(this.kept(this.grip + metres));
  }
  drop(v: number) {
    this.grip = null;
    this.quick = 0.7;
    this.pan.target = this.kept(this.pan.x + v * 0.3);
    this.pan.v = v;
    this.letGo();
  }
  /** Has a look there. */
  point(metres: number) {
    const was = boardAt(this.look, this.flipped);
    this.hold();
    if (boardAt(metres, this.flipped) !== was) this.cue?.("tick");
    this.quick = 0.2;
    this.pan.target = this.kept(metres - this.you);
  }
  show(metres: number) {
    this.hold();
    this.quick = 0.9;
    this.pan.target = this.kept(metres - this.you);
    this.cue?.("tick");
    this.letGo();
  }
  private comeBack() {
    this.rev++;
    if (this.lost || this.grip !== null) return;
    this.backIn = 0;
    this.loose = false;
    this.quick = this.values.response ?? 0.9;
    // A little further the way you're going.
    this.pan.target = this.walking ? Math.sign(this.target - this.you) * (this.values.lead ?? 1.6) : 0;
  }

  /* --------------------------------------------------------- what it says */

  get mood() {
    return this.aboard ? "aboard" : this.scene === "late" ? "late" : this.train === "leaving" || this.train === "gone" ? "missed" : "finding";
  }
  get tall() {
    const { mood } = this;
    return CARD[mood !== "finding" ? mood : this.lost ? "lost" : this.train === "stopped" ? "boarding" : "finding"];
  }
  /** How much of its stop is left, from 1 to 0. */
  get left() {
    return this.goesAt < 0 ? 1 : clamp((this.goesAt - this.t) / (this.rushed ? 30 : HALT), 0, 1);
  }
  /** Minutes until it comes. */
  get minutes() {
    return this.comesAt < 0 ? (this.scene === "late" ? LATE + 6 : 6) : Math.max(Math.ceil((this.comesAt - this.t) / 2.8), 1);
  }
  private get side() {
    return this.gap < 0 ? "left" : "right";
  }
  get title() {
    if (this.aboard) return "You’re on";
    if (this.lost) return "Where are you?";
    if (this.scene === "late") return `${LATE} min late`;
    if (this.crossing) return `Go to platform ${this.platform}`;
    if (this.mood === "missed") return "You missed it";
    if (this.train === "stopped" && this.rushed) return `Get on at ${this.ride.code}`;
    if (!this.here) return `Walk ${this.metres} m ${this.side}`;
    return this.train === "stopped" ? "Get on" : this.train === "coming" ? "Here it comes" : "Wait here";
  }
  get detail() {
    if (this.aboard) return `Berth ${BERTH} is in the third bay`;
    if (this.lost) return "Look up. Which board are you under?";
    if (this.scene === "late") return `Now coming at ${clock(6 + LATE)}`;
    if (this.crossing) return Math.abs(this.gap) < 2 ? "Up the stairs and over" : `It’s changed. The stairs are ${this.metres} m ${this.side}`;
    if (this.mood === "missed") return `It left at ${clock(0)}`;
    if (this.train === "stopped" && this.rushed) return `${MINE.code} is too far now. Walk there inside`;
    if (this.here) return this.train === "stopped" ? `Berth ${BERTH}, third bay in` : this.train === "coming" ? "Stay behind the yellow line" : `${MINE.code}’s door opens right here`;
    return this.train === "coming" ? "It’s coming in now" : this.flipped ? "The train’s the other way round today" : `${MINE.code} stops by the tea stall`;
  }
  get icon(): Glyph {
    if (this.aboard) return "bed";
    if (this.lost) return "what";
    if (this.scene === "late") return "clock";
    const arrow = this.gap < 0 ? "back" : "arrow";
    if (this.crossing) return Math.abs(this.gap) < 2 ? "stairs" : arrow;
    if (this.mood === "missed") return "close";
    if (!this.here) return arrow;
    return this.train === "stopped" ? "enter" : this.train === "coming" ? "train" : "check";
  }

  /* ---------------------------------------------------------------- moving */

  protected move(dt: number) {
    if (!this.begun) {
      this.begun = true;
      this.story();
    }
    if (this.walking && Math.abs(this.target - this.you) < 0.5) {
      this.walking = false;
      this.cue?.("snap");
      this.comeBack();
    }
    if (this.train === "coming") {
      if (this.t - this.movedAt >= this.brake) this.arrive();
      else {
        // Every coach that goes by, until it stops.
        const back = this.back!, { you } = this, n = TRAIN.filter((c) => along(c.id) + back < you).length;
        if (n !== this.passed) {
          this.passed = n;
          this.cue?.("step");
        }
      }
    }
    if (this.train === "stopped" && this.goesAt >= 0) {
      this.seconds = Math.max(Math.ceil(this.goesAt - this.t), 0);
      if (!this.seconds && !this.aboard) this.leave();
    }
    if (this.backIn > 0 && this.grip === null && (this.backIn -= dt) <= 0) this.comeBack();
    if (this.grip === null) this.pan.step(dt, this.quick, this.loose ? 1 : this.values.damping ?? 1);
    this.turn.step(dt);
    this.push.step(dt);
    this.walked.step(dt);
    this.card.target = HIGH - 8 - this.tall;
    this.card.step(dt, 0.46, 0.9);

    const told = `${this.title} ${this.detail} ${this.minutes} ${this.seconds} ${this.train} ${this.lost && boardAt(this.look, false).id}`;
    if (told !== this.told) {
      this.told = told;
      this.rev++;
    }
  }
}

const load = later<RailSim>(() => import("./ios/RailView"));

/* --------------------------------------------------------------- the scripts */

const BUTTON = [201, 823] as const;

function usual(d: Demo, s: RailSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(18.8, BUTTON, () => s.getOn());
}
function arriving(d: Demo, s: RailSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(11, BUTTON, () => s.getOn());
}
/** It all happens by itself. */
function watch(d: Demo, s: RailSim) {
  d.at(0.02, () => s.clean());
}
function lost(d: Demo, s: RailSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  for (const t of [1.8, 3.5]) {
    h.drag(t, 0.45, [96, 470], [330, 470], { down: () => s.grab(), move: (x) => s.drag((96 - x) / 28), up: () => s.drop(-62) });
  }
  h.tap(6.2, BUTTON, () => s.stand());
}
function rush(d: Demo, s: RailSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(5.4, BUTTON, () => s.getOn());
}
function late(d: Demo, s: RailSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(1.6, [160, 628], () => s.show(PLACES[0].at));
  h.tap(6.4, [160, 688], () => s.show(PLACES[1].at));
}

export const rail: Piece<RailSim> = {
  id: "rail",
  room: ROOM,
  duration: 26,
  marks: [[0, "Your coach"], [0.8, "And you"], [2.6, "Walk"], [9.2, "Wait here"], [9.6, "Here it comes"], [16.6, "Get on"], [18.9, "You’re on"]],
  poster: 13.6,
  tracks: [
    { label: "To your door", read: (s) => Math.abs(s.target - s.you), show: (n) => `${Math.round(n)} m` },
    { label: "The train", read: (s) => clamp(s.back ?? 170, -60, 170), show: (n) => `${Math.round(n)} m` },
    { label: "Looking", read: (s) => s.pan.x, show: (n) => `${n.toFixed(1)} m` },
    { label: "Card", read: (s) => (HIGH - 8 - s.card.x) / CARD.late, show: pct },
  ],
  create: (v) => new RailSim(v),
  demo: usual,
  cases: {
    arriving: { duration: 17, marks: [[0, "It’s nearly here"], [1.8, "Here it comes"], [8.8, "Get on"], [11.1, "You’re on"]], poster: 5, demo: arriving },
    platform: { duration: 28, marks: [[0, "Your coach"], [2.6, "Walk"], [5, "It’s changed"], [11.8, "Platform 1"], [18.4, "Here it comes"], [25.4, "Get on"]], poster: 8, demo: watch },
    flipped: { duration: 25, marks: [[0, "Your coach"], [2.6, "Walk"], [5.2, "It’s turned round"], [7.2, "Walk back"], [14.4, "Here it comes"], [21.4, "Get on"]], poster: 8.6, demo: watch },
    lost: { duration: 24, marks: [[0, "Where are you?"], [6.3, "Under that board"], [7.6, "Walk"], [14.6, "Here it comes"], [21.6, "Get on"]], poster: 4.6, demo: lost },
    rush: { duration: 12, marks: [[0, "30 seconds"], [1.8, "The nearest door"], [5.5, "You’re on"]], poster: 4, demo: rush },
    late: { duration: 12, marks: [[0, "It’s late"], [1.7, "The waiting hall"], [6.5, "The tea stall"]], poster: 3.4, demo: late },
    missed: { duration: 9, marks: [[0, "You’re too late"], [0.7, "It’s going"]], poster: 4, demo: watch },
  },
  View: load,
};
