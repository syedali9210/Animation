"use client";
import { clamp } from "@/engine/math";
import { Spring } from "@/engine/spring";
import type { Demo, Piece } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { hands, HIGH, later, mix, Screen, Scroll, smooth, WIDE, type Glyph } from "./ios/kit";
import { bearing, Camera, from, Route, type Look, type P } from "./ios/road";
import { pct } from "./kit";
import { ROOM } from "./phone";

/*
 * A trip home that somebody else can watch. "Share until you're home" opens into a card, the card becomes a message, and
 * the message turns itself off at your door.
 */

/* Indiranagar to HSR Layout, in metres from the middle of Ejipura. */
const TOP: P[] = [[50, 3168], [78, 2656], [98, 2130]];
const REST: P[] = [
  [81, 1770], [69, 1632], [75, 1379], [63, 1213], [5, 1090], [-135, 845], [-156, 798], [-167, 754], [-162, 715], [-142, 677], [-1, 537], [15, 484], [11, 432], [-66, 294], [-478, -389],
  [-555, -471], [-609, -506], [-701, -542], [-757, -548], [-1222, -550], [-1303, -568], [-1357, -590], [-1428, -629], [-1495, -678], [-1430, -756], [-891, -1304], [-847, -1388],
  [-833, -1431], [-825, -1496], [-788, -1498], [-748, -1515], [-459, -1664], [-414, -1693], [-338, -1769], [-328, -1774], [-369, -2018], [-234, -2098], [-84, -2160], [-151, -2310],
  [-207, -2418], [-256, -2600], [-288, -3433], [391, -3451],
];
export const WAY = new Route([...TOP, [105, 2009], [103, 1892], ...REST], [
  [0, "100 Feet Road"], [1277, "Intermediate Ring Road"], [4920, "Srinivagilu Main Road"], [6574, "1st Main Road"], [6822, "Sarjapur Road"], [7141, "14th Main Road"], [8450, "17th Cross Road"],
], 20);
/** The same, but the cab turns off towards the old airport first. */
const WRONG = new Route([
  ...TOP, [105, 2109], [111, 2043], [132, 2008], [158, 1994], [261, 1964], [282, 1937], [285, 1890], [590, 1850], [1115, 1792], [1550, 1776], [1379, 1767], [1111, 1782], [136, 1893], [110, 1879], ...REST,
], [
  [0, "100 Feet Road"], [1387, "Old Airport Road"], [4222, "Intermediate Ring Road"], [7740, "Srinivagilu Main Road"], [9390, "1st Main Road"], [9640, "Sarjapur Road"], [9960, "14th Main Road"], [11270, "17th Cross Road"],
], 20);
/** Where it turns off and where it's back, and where the traffic is. */
export const ASTRAY = [1039, 4222] as const, JAM = [4920, 6822] as const;

/** How far along a road you are, minute by minute. */
class Drive {
  private clock = [0];
  constructor(readonly way: Route, minutes: number, slow?: { on: readonly [number, number]; by: number }) {
    for (let d = 0; d < way.length; d += 20) {
      const ease = Math.min(1, 0.4 + d / 200, 0.25 + (way.length - d) / 300);
      this.clock.push(this.clock[this.clock.length - 1] + 20 / (ease * (1 - 0.6 * way.bend(d, 40))));
    }
    const k = minutes / this.clock[this.clock.length - 1], many = slow ? (slow.on[1] - slow.on[0]) / 20 : 1;
    this.clock = this.clock.map((t, i) => t * k + (slow ? slow.by * clamp((i - slow.on[0] / 20) / many, 0, 1) : 0));
  }
  get minutes() {
    return this.clock[this.clock.length - 1];
  }
  metres(minute: number) {
    if (minute <= 0) return 0;
    if (minute >= this.minutes) return this.way.length;
    let lo = 0, hi = this.clock.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.clock[mid] <= minute) lo = mid;
      else hi = mid;
    }
    return Math.min((lo + (minute - this.clock[lo]) / Math.max(this.clock[hi] - this.clock[lo], 1e-4)) * 20, this.way.length);
  }
}
const ways = { usual: new Drive(WAY, 26), slow: new Drive(WAY, 26, { on: JAM, by: 12 }), wrong: new Drive(WRONG, 34) };

const USUAL = 26, QUIET = [9, 17] as const, LEAST = 5, MOST = 180;
export const PATIENCE = 20, CAB = "KA 05 AH 7213";
/** Roughly where you are: somewhere in a circle this many metres across from the middle of it. */
export const BLUR = 1900;

/** 9:41 pm, and so many minutes. */
export const clock = (m: number, pm = true) => {
  const all = 21 * 60 + 41 + Math.floor(m + 1e-6), h = Math.floor(all / 60) % 24;
  return `${h % 12 || 12}:${String(all % 60).padStart(2, "0")}${pm ? (h < 12 ? " am" : " pm") : ""}`;
};
export const spell = (m: number) => {
  const h = Math.floor(m / 60), rest = m % 60;
  return [h && `${h} hr`, (rest || !h) && `${rest} min`].filter(Boolean).join(" ");
};

type Scene = "usual" | "close" | "traffic" | "wrong" | "quiet" | "battery" | "rough" | "off";
type Phase = "chatting" | "choosing" | "sending" | "sharing";
export interface Line { id: number; kind: "words" | "time" | "note" | "trip" | "over"; words: string; more?: string; icon?: Glyph; mine?: boolean; at: number }

const her = (words: string): Omit<Line, "id" | "at"> => ({ kind: "words", words }), me = (words: string): Omit<Line, "id" | "at"> => ({ kind: "words", words, mine: true });
const time = (words: string): Omit<Line, "id" | "at"> => ({ kind: "time", words });
const TALK = [
  time("Yesterday 6:42 pm"), her("Did the plumber come?"), me("Fixed it. Charged 400"), her("400 for one tap!"),
  time("Today 9:07 pm"), her("When are you leaving?"), me("Half an hour, ma"), her("Started?"), me("Yes, just got in the cab"), her("Send me your location, kanna"),
];

/* Where things go, in the phone's points. */
export const BUTTON = { x: 16, y: 742, w: 214, h: 40 } as const;
export const TRIP = { w: 288, map: 172, foot: 119 } as const;
/** The top of the card's a map. The rest of it's as tall as what it has to say. */
export const CARDMAP = 236, SHEET = 156;
/** How far apart the ruler's minutes are. */
export const GAP = 9;
/** The question that comes up, when you're asked one. */
const ASK = { asking: 179, told: 179, help: 345 } as const;
const F = HIGH / 2 / Math.tan(Math.PI / 12);

export class LocationSim extends Screen {
  readonly scene: Scene;
  phase: Phase = "chatting";
  lines: Line[];
  typing = -1;
  receipt = "";
  thread = new Scroll(0, HIGH);
  private made = 0;
  private replies = ["Okay kanna", "Seri. Call me when you reach", "Okay"];

  /* Choosing how long. */
  ruler = new Spring(USUAL);
  held = false;
  private grip = 0;
  private notch = USUAL;
  checks = true;
  exact: boolean;
  allowed: boolean;

  /* The trip. */
  private drive: Drive;
  private readonly start: number;
  /** Minutes into it. */
  minute: number;
  going = false;
  /** When it gets moving, if it was being shared all along. */
  private setsOff = -1;
  private pace: number;
  private untilHome = true;
  private endsAt = 0;
  delay = 0;
  astray = false;
  home = false;
  private settled = false;
  ending: { how: "home" | "stopped" | "over"; at: string } | null = null;
  folded = false;
  /** Being asked if you're all right. */
  check: keyof typeof ASK | null = null;
  private asked = false;
  patience = PATIENCE;
  call: "none" | "calling" | "ringing" | "talking" = "none";
  private callAt = 0;
  sos = new Spring(0);
  holding = false;
  /* Roughly where you are, if that's all anybody gets. */
  spotE = new Spring(0);
  spotN = new Spring(0);

  /* What's open. */
  menu = false;
  stopping = false;
  isBig = false;
  whole = false;
  loose = false;
  open = new Spring(0);
  sent = new Spring(0);
  raise = new Spring(0);
  pulled = new Spring(0);
  pulling = false;
  high = new Spring(0);
  low = new Spring(0);
  fold = new Spring(0);
  big = new Spring(0);
  private gaze = { e: new Spring(0), n: new Spring(0), far: new Spring(0), lean: new Spring(0), up: new Spring(0) };
  private told = "";

  constructor(values: Values) {
    super(values);
    const scene: Scene = (this.scene = values.case ?? "usual");
    this.drive = scene === "wrong" ? ways.wrong : scene === "traffic" ? ways.slow : ways.usual;
    this.start = this.minute = { close: 21.6, traffic: 6, wrong: 2.8, quiet: 5 }[scene as string] ?? 0;
    this.pace = scene === "wrong" ? 0.45 : scene === "close" ? 0.55 : 1;
    this.exact = scene !== "rough";
    this.allowed = scene !== "off";
    this.lines = TALK.map((l) => ({ ...l, id: this.made++, at: -9 }));
    this.ruler.jump(this.exact ? this.homeIn : 60);
    if (["close", "traffic", "wrong", "quiet"].includes(scene)) {
      this.phase = "sharing";
      this.lines.push({ id: this.made++, kind: "trip", words: "", mine: true, at: -9 });
      this.receipt = "Read";
      this.setsOff = 0.8;
    }
    this.high.jump(this.tall);
    this.low.jump(this.rest);
    const [e, n] = this.area;
    this.spotE.jump(e);
    this.spotN.jump(n);
  }

  protected get mid() {
    return this.phase === "sending" || this.phase === "sharing" || this.typing >= 0 || this.call !== "none";
  }
  clean() {
    this.become(new LocationSim(this.values) as this);
  }
  cancel() {
    super.cancel();
    this.thread.drop(0);
    this.held = this.holding = false;
  }

  /* --------------------------------------------------------------- the chat */

  private add(line: Omit<Line, "id" | "at">) {
    this.lines.push({ ...line, id: this.made++, at: this.t });
    if (this.thread.x > 1) this.thread.glide(0, 0.4);
    this.rev++;
  }
  say(words: string, answered = true) {
    this.receipt = "Delivered";
    this.menu = false;
    this.add(me(words));
    this.cue?.("send");
    this.soon.in(1.2, () => {
      this.receipt = "Read";
      this.rev++;
      const reply = answered && this.replies.shift();
      if (reply) this.answer(reply, 1.6);
    });
  }
  private answer(words: string, secs: number) {
    this.typing = this.t;
    this.rev++;
    this.soon.in(secs, () => {
      this.typing = -1;
      this.add(her(words));
      this.cue?.("reply");
    });
  }
  sendCab() {
    this.say(`The cab is ${CAB}, a white Dzire`, false);
  }
  sendArrival() {
    this.say(`Home by ${clock(this.now + Math.ceil(this.known - this.minute))}`, false);
  }
  plus(on: boolean) {
    this.menu = on;
    this.cue?.(on ? "open" : "shut");
    this.rev++;
  }

  /* ------------------------------------------------------ choosing how long */

  /** Nothing's being shared, and you're not home yet. */
  get canShare() {
    return this.phase === "chatting" && !this.home;
  }
  /** Minutes since 9:41. */
  get now() {
    return this.minute - this.start;
  }
  /** It's only known to be longer once it's happened. */
  private get known() {
    return this.delay || this.asked ? this.drive.minutes : USUAL;
  }
  get homeIn() {
    return this.known - this.minute;
  }
  get span() {
    return clamp(this.ruler.x, LEAST, MOST);
  }
  /** It'll stop when you get home, rather than at a set time. */
  get isUntilHome() {
    return this.exact && Math.abs(this.span - this.homeIn) < 0.5;
  }
  get minutes() {
    return this.isUntilHome ? Math.ceil(this.homeIn) : Math.round(this.span);
  }
  get isShort() {
    return this.exact && !this.isUntilHome && this.span < this.homeIn;
  }
  get howLong() {
    return this.isUntilHome ? "Until you’re home" : `For ${spell(this.minutes)}`;
  }
  get untilWhen() {
    const until = clock(this.now + this.minutes), gap = spell(Math.round(Math.abs(this.span - this.homeIn)));
    if (this.isUntilHome) return `About ${until}, in ${this.minutes} min`;
    if (!this.exact) return `Until ${until}`;
    return this.isShort ? `Stops ${gap} before you’re home` : `Until ${until}, ${gap} after you’re home`;
  }
  get lateBy() {
    return clock(this.now + Math.floor(this.homeIn) + 15);
  }

  choose() {
    if (!this.canShare) return;
    this.phase = "choosing";
    this.menu = false;
    if (this.ending && this.exact) this.ruler.jump(this.homeIn);
    if (this.open.x < 0.05) {
      this.sent.jump(0);
      this.high.jump(this.tall);
    }
    this.open.target = this.raise.target = 1;
    this.thread.glide(0, 0.4);
    this.cue?.("open");
    this.rev++;
  }
  dismiss() {
    if (this.phase !== "choosing") return;
    this.phase = "chatting";
    this.open.target = this.raise.target = this.pulled.target = 0;
    this.pulling = false;
    this.cue?.("shut");
    this.rev++;
  }
  pull(y: number) {
    this.pulling = true;
    this.pulled.jump(y > 0 ? y : -12 * (1 - Math.exp(y / 60)));
  }
  letGo(v: number) {
    this.pulling = false;
    if (this.pulled.x + v * 0.2 > 170) return this.dismiss();
    this.pulled.target = 0;
  }
  /** The ruler, by where your finger is on it. */
  grab(x: number) {
    this.held = true;
    this.grip = x;
    this.ruler.jump(this.span);
  }
  slide(x: number) {
    const minutes = (this.grip - x) / GAP, to = this.ruler.x + minutes, over = to < LEAST ? to - LEAST : to > MOST ? to - MOST : 0;
    this.grip = x;
    this.ruler.jump(over ? this.ruler.x + minutes * 0.35 : to);
  }
  /** It likes to stop where you get home. */
  drop(v: number) {
    this.held = false;
    const end = this.ruler.x + v * 0.22, home = this.homeIn;
    this.ruler.target = this.exact && Math.abs(end - home) < 2.6 ? home : clamp(Math.round(end), LEAST, MOST);
    this.ruler.v = v;
  }
  set(minutes: number) {
    this.ruler.target = clamp(minutes, LEAST, MOST);
  }
  toHome() {
    this.ruler.target = this.homeIn;
    this.cue?.("snap");
  }
  lateCheck() {
    this.checks = !this.checks;
    this.cue?.(this.checks ? "on" : "off");
    this.rev++;
  }
  /** Turns on the exact spot, so it knows when you're home. */
  beExact() {
    this.exact = true;
    this.ruler.jump(this.homeIn);
    this.cue?.("done");
    this.rev++;
  }
  /** Back from Settings. */
  allow() {
    this.allowed = true;
    this.cue?.("done");
    this.rev++;
  }

  /** How tall the card is. */
  get tall() {
    return CARDMAP + (!this.allowed ? 248 : this.scene === "battery" ? 333 : this.exact ? 339 : 395);
  }

  send() {
    if (this.phase !== "choosing") return;
    if (!this.allowed) {
      this.dismiss();
      return this.sendCab();
    }
    this.untilHome = this.isUntilHome;
    this.endsAt = this.minute + this.span;
    for (const l of this.lines) if (l.kind === "trip") Object.assign(l, { kind: "over", words: this.title, more: this.detail });
    this.phase = "sending";
    this.ending = null;
    this.folded = this.home = false;
    this.fold.jump(0);
    this.receipt = "";
    this.sent.target = 1;
    this.raise.target = this.pulled.target = 0;
    this.cue?.("send");
    this.add({ kind: "trip", words: "", mine: true });
  }
  /** The card's become a message. */
  private arrived() {
    this.phase = "sharing";
    this.open.jump(0);
    this.sent.jump(0);
    this.going = true;
    this.receipt = "Delivered";
    this.rev++;
    this.soon.in(1.8, () => {
      this.receipt = "Read";
      this.rev++;
    });
  }

  /* --------------------------------------------------------------- the trip */

  get way() {
    return this.drive.way;
  }
  /** The script hasn't got all day. */
  hurry(minutes: number) {
    if (this.going) this.minute = Math.max(this.minute, minutes);
  }
  /** How far along the road somebody could see you. */
  get metres() {
    const m = this.minute, at = (x: number) => this.drive.metres(x);
    if (this.scene === "quiet" && m > QUIET[0]) {
      const last = at(QUIET[0]);
      // Heard from again, so it catches up.
      return m < QUIET[1] ? last : last + (at(m) - last) * smooth((m - QUIET[1]) / 1.4);
    }
    if (this.scene === "battery" && this.going) {
      const third = Math.floor(m / 3) * 3, a = at(Math.max(third - 3, 0));
      return a + (at(third) - a) * smooth((m - third) / 0.7);
    }
    return at(m);
  }
  /** Where you'd be when it stops. */
  get reach() {
    return this.drive.metres(this.minute + this.span);
  }
  private get area() {
    return from(this.way.place(this.drive.metres(Math.floor(this.minute / 3) * 3)), 600, 140);
  }
  get isLive() {
    return this.phase === "sharing" && !this.ending;
  }
  get silence() {
    return this.scene === "quiet" && this.isLive && this.minute > QUIET[0] && this.minute < QUIET[1] ? Math.floor(this.minute - QUIET[0]) + 1 : null;
  }
  /** Nobody's said to go any other way, so the way home is still the usual one, wherever the cab's going. */
  get isGuessing() {
    return this.scene === "wrong" && !this.settled && this.metres < ASTRAY[1];
  }

  private follow(dt: number) {
    const m = this.minute;
    if (this.scene === "traffic" && !this.delay && m > 9) {
      this.delay = 12;
      this.cue?.("no");
      this.add({ kind: "note", icon: "car", words: `Traffic ahead. You’ll be home by ${clock(this.now + this.drive.minutes - m)}` });
    }
    if (this.scene === "wrong") this.watch(dt);
    if (this.exact && !this.home && m >= this.drive.minutes) {
      this.home = true;
      this.cue?.("finish");
      this.rev++;
      if (this.untilHome) this.soon.in(1.5, () => this.isLive && this.finish("home"));
    }
    if (!this.untilHome && m >= this.endsAt) this.finish(this.home ? "home" : "over");
  }
  private finish(how: "home" | "stopped" | "over") {
    this.ending = { how, at: clock(Math.min(this.minute, this.drive.minutes) - this.start) };
    this.minute = Math.min(this.minute, this.drive.minutes);
    this.going = this.stopping = false;
    this.folded = true;
    this.fold.target = 1;
    this.check = null;
    this.phase = "chatting";
    if (this.isBig) this.enlarge(false);
    this.rev++;
    if (how === "home") this.soon.in(1, () => this.answer("Good. Now eat something", 1.9));
  }
  stop() {
    this.cue?.("shut");
    this.finish("stopped");
  }
  ask(on: boolean) {
    this.stopping = on;
    this.cue?.(on ? "open" : "shut");
    this.rev++;
  }

  /* The wrong way. */

  private watch(dt: number) {
    const d = this.drive.metres(this.minute), [off, on] = ASTRAY;
    this.astray = d < on && (this.astray || (d > off && !!this.check));
    if (!this.asked && d > off + 520) {
      this.asked = true;
      this.astray = true;
      this.check = "asking";
      this.cue?.("no");
      this.rev++;
    }
    if (this.check !== "asking") return;
    this.patience = Math.max(this.patience - dt, 0);
    if (!this.patience) this.tell();
  }
  /** Nobody's answering, says the script. */
  wait(secs: number) {
    if (this.check === "asking") this.patience = Math.min(this.patience, Math.max(PATIENCE - secs, 0));
  }
  imFine() {
    this.check = null;
    this.settled = true;
    this.pace = 1;
    this.cue?.("done");
    this.rev++;
  }
  getHelp() {
    this.check = "help";
    this.cue?.("open");
    this.rev++;
  }
  private tell() {
    this.check = "told";
    this.cue?.("no");
    this.add({ kind: "note", icon: "bellOn", words: "Amma was told the cab left the usual road" });
    this.soon.in(2.4, () => {
      if (this.call !== "none" || !this.isLive) return;
      this.call = "ringing";
      this.cue?.("bell");
      this.rev++;
    });
  }
  press(on: boolean) {
    if (this.sos.x >= 1) return;
    this.holding = on;
    this.cue?.("tap");
    this.rev++;
  }

  /* Calls. */

  ring() {
    if (this.call !== "none") return;
    this.call = "calling";
    this.cue?.("tap");
    this.rev++;
    this.soon.in(2.6, () => this.call === "calling" && this.pickUp());
  }
  pickUp() {
    this.call = "talking";
    this.callAt = this.t;
    if (this.check === "told") this.check = null;
    this.settled = true;
    this.pace = 1;
    this.cue?.("done");
    this.rev++;
  }
  hangUp() {
    this.call = "none";
    this.cue?.("shut");
    this.rev++;
  }
  get calling() {
    const secs = Math.floor(this.t - this.callAt);
    return this.call === "calling" ? "Calling" : this.call === "ringing" ? "Is calling you" : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  }

  /* What it says. */

  private get left() {
    return Math.max(Math.ceil(this.known - this.minute), 0);
  }
  get title() {
    const { ending } = this;
    if (ending) return ending.how === "home" ? `Home at ${ending.at}` : ending.how === "stopped" ? "You stopped sharing" : "Sharing’s over";
    if (!this.exact) return `Sharing for ${spell(clamp(Math.floor(this.endsAt - this.minute), 0, MOST))}`;
    return this.silence !== null ? "No signal" : this.home ? "You’re home" : `${this.left} min from home`;
  }
  get detail() {
    const { ending, silence } = this;
    if (ending) return ending.how === "home" || !this.exact ? "Amma can’t see you any more" : `${this.left} min before home`;
    if (!this.exact) return "Only roughly where you are";
    if (silence !== null) return `Amma last saw you ${silence} min ago`;
    if (this.home) return this.untilHome ? "Turning it off" : "Sharing a bit longer";
    if (this.astray) return "Not the usual way";
    if (this.delay) return `Traffic, ${this.delay} min longer`;
    return this.scene === "battery" ? "6% left, so every 3 min" : this.way.street(this.metres);
  }
  get icon(): Glyph | null {
    if (this.ending) return null;
    return this.silence !== null ? "nowifi" : this.astray ? "turn" : this.home ? null : this.delay ? "car" : this.scene === "battery" ? "battery" : null;
  }

  /* ------------------------------------------------------------- the big map */

  enlarge(on: boolean) {
    if (on && !this.isLive) return;
    this.isBig = on;
    this.whole = this.loose = false;
    if (on) this.aim(0, true);
    this.big.target = on ? 1 : 0;
    this.cue?.(on ? "open" : "shut");
    this.rev++;
  }
  overview() {
    this.whole = !this.whole;
    this.loose = false;
    this.cue?.("tick");
    this.rev++;
  }
  /** How far ahead of the middle of the map a point so far up from it is. */
  private ahead(u: number, far: number, lean: number) {
    const p = (lean * Math.PI) / 180;
    return (far * u) / (F * Math.cos(p) - u * Math.sin(p));
  }
  private get goal(): Look {
    const covered = this.check ? ASK[this.check] : SHEET;
    if (!this.exact) {
      // The whole circle, in the middle of what's left above the card.
      const scale = (BLUR * 2) / (WIDE - 72), [e, n] = from([this.spotE.x, this.spotN.x], ((HIGH - covered + 90) / 2 - HIGH / 2) * scale, 0);
      return { e, n, far: Math.log(scale * F), lean: 0, up: 0 };
    }
    const { way } = this, d = this.metres, you = way.place(d);
    if (this.whole) {
      // Home at the top, you at the bottom, however far apart.
      const up = 177, r = (up * Math.PI) / 180;
      let left = 0, right = 0, far = 0;
      for (const [e, n] of way.stretch(d, way.length)) {
        const x = e - you[0], y = n - you[1], side = x * Math.cos(r) - y * Math.sin(r);
        left = Math.min(left, side);
        right = Math.max(right, side);
        far = Math.max(far, y * Math.cos(r) + x * Math.sin(r));
      }
      const top = 186, bottom = HIGH - covered - 62, scale = Math.max(far / (bottom - top), (right - left) / (WIDE - 110), 1.4);
      const [e, n] = from(from(you, (bottom - HIGH / 2) * scale, up), (left + right) / 2, up + 90);
      return { e, n, far: Math.log(scale * F), lean: 0, up };
    }
    // Looking up the road, with you low down on the screen.
    const far = 1500, lean = 45, up = bearing(way.place(Math.max(d - 60, 0)), way.place(Math.min(d + 260, way.length)));
    const [e, n] = from(you, -this.ahead(HIGH / 2 - (HIGH - covered - 150), far, lean), up);
    return { e, n, far: Math.log(far), lean, up };
  }
  private aim(dt: number, now = false) {
    const { goal, gaze } = this;
    while (goal.up - gaze.up.x > 180) goal.up -= 360;
    while (goal.up - gaze.up.x < -180) goal.up += 360;
    for (const k of ["e", "n", "far", "lean", "up"] as const) {
      gaze[k].target = goal[k];
      if (now) gaze[k].jump(goal[k]);
      else if (!this.loose) gaze[k].step(dt, k === "up" ? 1.8 : k === "e" || k === "n" ? 0.9 : 1.2, 1);
    }
  }
  get look(): Look {
    const { e, n, far, lean, up } = this.gaze;
    return { e: e.x, n: n.x, far: Math.exp(far.x), lean: lean.x, up: up.x };
  }
  get camera() {
    return new Camera(this.look, WIDE, HIGH);
  }
  /** You've moved it yourself: whatever was under your finger stays there. */
  shove(grip: P, x: number, y: number) {
    if (!this.loose) {
      this.loose = true;
      this.rev++;
    }
    const [e, n] = this.camera.ground(x, y);
    this.gaze.e.jump(this.gaze.e.x + grip[0] - e);
    this.gaze.n.jump(this.gaze.n.x + grip[1] - n);
  }
  back() {
    this.whole = this.loose = false;
    this.cue?.("snap");
    this.rev++;
  }

  /* ---------------------------------------------------------------- moving */

  /** How far down the last message goes. */
  private get rest() {
    return this.check ? HIGH - 8 - ASK[this.check] - 14 : this.canShare || this.phase === "choosing" ? 730 : 780;
  }
  get floor() {
    return mix(this.low.x, HIGH - 8 - this.high.x - 20, this.raise.x);
  }

  protected move(dt: number) {
    const { response = 0.5, damping = 0.84 } = this.values;
    this.thread.step(dt);
    if (!this.held) this.ruler.step(dt, 0.46, 1);
    const notch = Math.round(this.span);
    if (notch !== this.notch) {
      this.notch = notch;
      if (this.phase === "choosing") this.cue?.(this.exact && notch === Math.round(this.homeIn) ? "snap" : "tick");
      this.rev++;
    }
    this.open.step(dt, response, damping);
    this.sent.step(dt, response * 1.1, damping);
    this.raise.step(dt, response * (this.sent.target ? 1.1 : 1), Math.max(damping, 0.8));
    if (!this.pulling) this.pulled.step(dt, 0.42, 1);
    this.high.target = this.tall;
    this.high.step(dt, 0.46, 0.9);
    this.low.target = this.rest;
    this.low.step(dt, 0.46, 0.9);
    this.fold.step(dt, 0.46, 0.9);
    this.big.step(dt, this.big.target ? 0.46 : 0.4, this.big.target ? 0.9 : 1);
    this.sos.target = this.holding || this.sos.x >= 1 ? 1 : 0;
    if (this.holding) {
      this.sos.x = Math.min(this.sos.x + dt / 2, 1);
      if (this.sos.x >= 1) {
        this.holding = false;
        this.cue?.("no");
        this.rev++;
      }
    } else if (this.sos.x < 1) this.sos.step(dt, 0.25, 1);

    // It's on its way once it's as good as there.
    if (this.phase === "sending" && this.sent.x > 0.985 && Math.abs(this.sent.v) < 0.35) this.arrived();
    if (this.setsOff > 0 && this.t > this.setsOff) {
      this.setsOff = -1;
      this.going = true;
    }
    if (this.going) {
      // Slow enough to see where you're going, when you're looking up close.
      this.minute += dt * (this.isBig && !this.whole && this.exact ? Math.min(this.pace, 0.4) : this.pace) * (this.values.pace ?? 1);
      this.follow(dt);
    }
    const [e, n] = this.area;
    this.spotE.target = e;
    this.spotN.target = n;
    this.spotE.step(dt, 0.42, 1);
    this.spotN.step(dt, 0.42, 1);
    if (this.isBig || this.big.x > 0.01) this.aim(dt);

    const told = this.isLive ? `${this.title} ${this.detail} ${this.home} ${Math.ceil(this.patience)} ${this.calling}` : `${this.calling} ${this.big.x > 0.005}`;
    if (told !== this.told) {
      this.told = told;
      this.rev++;
    }
  }
}

const load = later<LocationSim>(() => import("./ios/LocationView"));

/* --------------------------------------------------------------- the scripts */

/* Where things are, for the finger. */
const SHARE = [123, 762] as const, GO = [201, 823] as const, ABOVE = [201, 761] as const, MAP = [242, 555] as const, SHUT = [38, 84] as const, ROUND = [364, 84] as const;

function start(d: Demo, s: LocationSim) {
  d.at(0.02, () => s.clean());
  return hands(d, s.finger);
}
function usual(d: Demo, s: LocationSim) {
  const h = start(d, s);
  h.tap(1.4, SHARE, () => s.choose());
  h.drag(3.2, 0.9, [262, 640], [100, 640], {
    down: (x) => s.grab(x),
    move: (x) => s.slide(x),
    up: () => s.drop(0),
  });
  h.tap(5.5, [352, 568], () => s.toHome());
  h.tap(7.1, GO, () => s.send());
  h.tap(10, MAP, () => s.enlarge(true));
  h.tap(13.6, ROUND, () => s.overview());
  h.tap(17.2, SHUT, () => s.enlarge(false));
  d.during(18.6, 21.6, (p) => s.hurry(mix(8, 26.1, smooth(p))));
}
function close(d: Demo, s: LocationSim) {
  const h = start(d, s);
  h.tap(1.6, MAP, () => s.enlarge(true));
  h.tap(6.4, SHUT, () => s.enlarge(false));
}
function traffic(d: Demo, s: LocationSim) {
  const h = start(d, s);
  h.tap(6.4, [242, 523], () => s.enlarge(true));
  h.tap(8, ROUND, () => s.overview());
  h.tap(12.6, SHUT, () => s.enlarge(false));
}
/** Nothing to do but wait. */
function quiet(d: Demo, s: LocationSim) {
  start(d, s);
}
function wrong(d: Demo, s: LocationSim) {
  const h = start(d, s);
  h.tap(1.6, MAP, () => s.enlarge(true));
  d.during(8.6, 11, (p) => s.wait(2 + 18.1 * p));
  h.tap(15.4, [357, 91], () => s.pickUp());
  h.tap(18, ROUND, () => s.overview());
  h.tap(21, [357, 91], () => s.hangUp());
  h.tap(22.8, SHUT, () => s.enlarge(false));
}
function battery(d: Demo, s: LocationSim) {
  const h = start(d, s);
  h.tap(1.4, SHARE, () => s.choose());
  h.tap(4.8, GO, () => s.send());
}
function rough(d: Demo, s: LocationSim) {
  const h = start(d, s);
  h.tap(1.4, SHARE, () => s.choose());
  h.tap(4.8, ABOVE, () => s.beExact());
  h.tap(7.6, GO, () => s.send());
}
function off(d: Demo, s: LocationSim) {
  const h = start(d, s);
  h.tap(1.4, SHARE, () => s.choose());
  h.tap(4.6, GO, () => s.send());
}

export const location: Piece<LocationSim> = {
  id: "location",
  room: ROOM,
  duration: 29,
  marks: [[0, "The chat"], [1.5, "For how long"], [5.6, "Until you’re home"], [7.2, "It’s sent"], [10.1, "What Amma sees"], [13.7, "The whole way"], [21.6, "Home"], [23.1, "It stops itself"]],
  poster: 3,
  tracks: [
    { label: "Button to card", read: (s) => s.open.x, show: pct },
    { label: "Card to message", read: (s) => s.sent.x, show: pct },
    { label: "Big map", read: (s) => s.big.x, show: pct },
    { label: "Way home", read: (s) => s.metres / s.way.length, show: pct },
  ],
  create: (v) => new LocationSim(v),
  demo: usual,
  cases: {
    close: { duration: 17, marks: [[0, "Nearly there"], [1.7, "What Amma sees"], [9.9, "Home"], [11.4, "It stops itself"]], poster: 4, demo: close },
    traffic: { duration: 16, marks: [[0, "On the way"], [3.8, "Stuck"], [6.5, "What Amma sees"], [8.1, "The whole way"]], poster: 5, demo: traffic },
    wrong: { duration: 25.4, marks: [[0, "On the way"], [1.7, "What Amma sees"], [5.7, "Is this right?"], [11, "Amma’s told"], [13.4, "Amma calls"], [15.5, "Answered"]], poster: 7, demo: wrong },
    quiet: { duration: 18, marks: [[0, "On the way"], [4.8, "No signal"], [12.8, "There again"]], poster: 8, demo: quiet },
    battery: { duration: 18, marks: [[0, "The chat"], [1.5, "For how long"], [4.9, "It’s sent"], [8.8, "Every 3 min"]], poster: 3.4, demo: battery },
    rough: { duration: 13, marks: [[0, "The chat"], [1.5, "Roughly here"], [4.9, "Exactly here"], [7.7, "It’s sent"]], poster: 3.4, demo: rough },
    off: { duration: 9.6, marks: [[0, "The chat"], [1.5, "Location’s off"], [4.7, "The cab’s number"]], poster: 3.4, demo: off },
  },
  View: load,
};
