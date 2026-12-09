"use client";
import { useEffect, useRef, type DragEvent } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, easeInOut, hash, lerp, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { fit, Later } from "./claykit";
import { FLAVOR, FUN, Narrow, type Flavor } from "./clinkkit";
import { Desk, DESK, DESKTOP, EDGE, Lights, offDesk, onDesk, WINDOW } from "./desk";
import { Painted } from "./handset";
import { click, Finger, pct, px, useDrag } from "./kit";
import { swap } from "./phone";

/*
 * Somewhere to drop your files.
 *
 * It's a tank, because that's what storage is: there's only so much room, and some of it's gone. Whatever you drop in floats. It gets
 * heavier as it uploads, until it goes under, and then it's in. The level's gone up by exactly how big it was.
 */

/** The window, on the desktop. It's all tank. */
const TANK = { x: 44, y: 62, w: 560, h: 404 }, FLOOR = TANK.y + TANK.h;
/** How deep a gigabyte is, in points, and how many there's room for. Even full, it's no higher than the writing. */
const DEEP = 23, ROOM = 10;
/** Half a file. */
const R = 32, GRAVITY = 1900;
/** The top of it's a row of these, each tied to the ones either side. */
const N = 57, GAP = TANK.w / (N - 1);
const USUAL: Values = { used: 6.4, speed: 1.3, splash: 1, calm: 1.5, response: 0.9, damping: 0.62 };

export type Kind = "film" | "tape" | "art" | "zip" | "page";
const FILES: { name: string; gb: number; kind: Kind; x: number; y: number }[] = [
  { name: "Beach.mov", gb: 1.2, kind: "film", x: 702, y: 96 },
  { name: "Demo.wav", gb: 0.7, kind: "tape", x: 702, y: 196 },
  { name: "Final_v9.psd", gb: 0.9, kind: "art", x: 702, y: 296 },
  { name: "Everything.zip", gb: 12, kind: "zip", x: 702, y: 396 },
];
/** How many of your own there's a place for. */
const YOURS = 5;

const size = (gb: number) => (gb >= 0.95 ? `${+gb.toFixed(1)} GB` : gb >= 0.001 ? `${Math.round(gb * 1000)} MB` : `${Math.max(1, Math.round(gb * 1e6))} KB`);

/** On the desk, in your hand, on its way down, floating, on its way back, or under. */
type Mode = "none" | "home" | "held" | "air" | "float" | "back" | "in";

class Thing {
  name = "";
  gb = 0;
  kind: Kind = "page";
  /** A picture of it, if it's one of yours. */
  pic = "";
  mode: Mode = "none";
  since = 0;
  home = { x: 0, y: 0 };
  x = new Spring(0);
  y = new Spring(0);
  a = new Spring(0);
  lift = new Spring(0);
  there = new Spring(0);
  tag = new Spring(0);
  up = 0;
  fly: { p: number; time: number; high: number; x: number; y: number; a: number } | null = null;
  constructor(readonly yours = false) {}
  go(mode: Mode) {
    this.mode = mode;
    this.since = 0;
  }
  put(x: number, y: number) {
    this.x.jump(x);
    this.y.jump(y);
    this.a.jump(0);
  }
}

interface Drop { x: number; y: number; vx: number; vy: number; r: number; pale: boolean }
type State = "idle" | "busy" | "done" | "no";
const LAYERS = ["idle", "busy", "done", "no"] as const;

export class DropSim implements Sim {
  finger = new Finger(...offDesk(640, 330));
  cue?: (name: string, p?: number) => void;
  t = 0;
  private risen = 3;
  private quiet = 0;
  things: Thing[];
  /** The top of it, and how fast each bit of that is going. */
  h = new Float64Array(N);
  private w = new Float64Array(N);
  drops: Drop[] = [];
  private luck = 1;

  used = 0;
  full = new Spring(0);
  held = -1;
  private grip = { x: 0, y: 0, far: 0, vx: 0, vy: 0, gap: 0 };
  /** One of yours, still in your hand, somewhere over the window. */
  hover: { x: number; y: number } | null = null;
  private reach = { x: 280, up: new Spring(0) };
  /** How much longer it's going to make a face, and about what. */
  private sulk = 0;
  no = "";
  private later = new Later();

  says = "";
  said = "";
  turn = new Spring(1);
  on = Object.fromEntries(LAYERS.map((l) => [l, new Spring(0)])) as Record<State, Spring>;
  ring = new Spring(0);

  was: Flavor = "orange";
  now: Flavor = "orange";
  private spread = new Tween(9.5);
  private spilt = { x: 324, y: 300 };
  private glow = { fizz: new Spring(0.7), bright: new Spring(1) };
  push = new Spring(0);

  v = { ...USUAL };
  private base = 0;

  constructor(private given: Values) {
    Object.assign(this.v, given);
    this.base = this.v.used;
    this.things = [...FILES.map(() => new Thing()), ...Array.from({ length: YOURS }, () => new Thing(true))];
    this.reset();
    this.says = this.said = this.line;
    LAYERS.forEach((l) => this.on[l].jump(l === this.state ? 1 : 0));
  }

  /** Nothing in it but what was there already. */
  reset() {
    this.held = -1;
    this.sulk = 0;
    this.hover = null;
    this.later = new Later();
    this.used = this.v.used;
    this.full.jump(this.used);
    this.drops = [];
    this.things.forEach((t, i) => {
      const f = FILES[i];
      t.fly = null;
      t.up = 0;
      t.tag.jump(0);
      t.lift.jump(0);
      t.go(f ? "home" : "none");
      t.there.jump(f ? 1 : 0);
      if (!f) return;
      Object.assign(t, { name: f.name, gb: f.gb, kind: f.kind, home: { x: f.x, y: f.y } });
      t.put(f.x, f.y);
    });
  }
  /** For the script, which can't be sure what state a person left it in. */
  clean() {
    if (this.things.some((t, i) => (FILES[i] ? t.mode !== "home" || t.home.x !== FILES[i].x || t.home.y !== FILES[i].y : t.mode !== "none"))) this.reset();
  }
  cancel() {
    this.push.target = 0;
    if (this.held >= 0) this.drop(true);
  }
  get busy() {
    return this.held >= 0 || !!this.hover || this.later.any || this.sulk > 0 || this.things.some((t) => t.mode === "air" || t.mode === "float" || t.mode === "back") || (this.state === "done" && this.quiet < 12);
  }
  get state(): State {
    if (this.sulk > 0) return "no";
    if (this.things.some((t) => t.mode === "float" || t.mode === "air")) return "busy";
    return this.things.some((t) => t.mode === "in") ? "done" : "idle";
  }
  /** How many have gone under. */
  get sunk() {
    return this.things.filter((t) => t.mode === "in");
  }
  /** What there's still room for, once everything that's floating is in. */
  private room(but?: Thing) {
    return ROOM - this.used - this.things.reduce((n, t) => n + (t !== but && t.mode === "float" ? t.gb : 0), 0);
  }

  /* The top of it. */
  private ripple(x: number) {
    const p = (x - TANK.x) / 100;
    return 1.1 * Math.sin(p * 2.9 + this.t * 1.6) + 0.7 * Math.sin(p * 6.1 - this.t * 2.2);
  }
  /** How far down the screen it is, there. */
  top(x: number) {
    const f = clamp((x - TANK.x) / GAP, 0, N - 1.001), i = Math.floor(f);
    return FLOOR - this.full.x * DEEP - lerp(this.h[i], this.h[i + 1], f - i) - this.ripple(x);
  }
  private slope(x: number) {
    return (this.top(x + 22) - this.top(x - 22)) / 44;
  }
  private inside(x: number, by = 0) {
    return x > TANK.x - by && x < TANK.x + TANK.w + by;
  }
  private water(dt: number) {
    const { h, w, reach } = this, up = reach.up.x, stiff = 340, hold = 9 + (up > 1 ? 40 : 0);
    if (motion.reduced) {
      h.fill(0);
      w.fill(0);
      return;
    }
    let all = 0;
    for (let i = 0; i < N; i++) {
      const l = h[Math.max(0, i - 1)], r = h[Math.min(N - 1, i + 1)], to = up * Math.exp(-(((i * GAP + TANK.x - reach.x) / 58) ** 2));
      w[i] += (stiff * (l + r - 2 * h[i]) + hold * (to - h[i]) - this.v.calm * w[i]) * dt;
    }
    for (let i = 0; i < N; i++) all += h[i] = clamp(h[i] + w[i] * dt, -110, 130);
    // There's the same amount of it, wherever it's gone.
    const mean = (all / N) * Math.min(1, dt * 5);
    for (let i = 0; i < N; i++) h[i] -= mean;
  }
  private splash(x: number, hard: number) {
    if (motion.reduced) return;
    const k = hard * this.v.splash, y = this.top(x);
    for (let i = 0; i < N; i++) {
      const d = (i * GAP + TANK.x - x) / 30;
      this.w[i] += k * (-620 * Math.exp(-d * d) + 360 * (Math.exp(-((d - 1.9) ** 2)) + Math.exp(-((d + 1.9) ** 2))));
    }
    this.spray(x, y, Math.round(30 * Math.min(1.5, k)), k);
  }
  private spray(x: number, y: number, many: number, k: number, wide = 1) {
    if (motion.reduced) return;
    for (let n = 0; n < many; n++) {
      const a = hash((this.luck += 1.7)), b = hash(this.luck * 3.1), c = hash(this.luck * 7.3), side = a < 0.5 ? -1 : 1;
      this.drops.push({ x: x + side * (6 + 22 * b), y: y - 2, vx: side * (30 + 230 * a) * Math.sqrt(k) * wide, vy: -(160 + 520 * b) * Math.sqrt(k), r: 1.5 + 4.6 * c ** 3, pale: c > 0.72 });
    }
    if (this.drops.length > 160) this.drops.splice(0, this.drops.length - 160);
  }
  private rain(dt: number) {
    this.drops = this.drops.filter((d) => {
      d.vy += 1500 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y > DESK.h + 20) return false;
      if (d.vy < 0 || !this.inside(d.x) || d.y < this.top(d.x)) return true;
      this.w[Math.round(clamp((d.x - TANK.x) / GAP, 0, N - 1))] -= d.r * 9;
      return false;
    });
  }

  /* Picking things up. */
  grab(i: number, x: number, y: number) {
    const t = this.things[i];
    if (t.mode === "none" || t.mode === "in" || this.held >= 0) return;
    if (t.mode === "float") this.splash(t.x.x, 0.3);
    t.fly = null;
    this.grip = { x: x - t.x.x, y: y - t.y.x, far: 0, vx: 0, vy: 0, gap: 0 };
    this.held = i;
    t.go("held");
    this.quiet = 0;
    this.cue?.("tap");
  }
  carry(x: number, y: number) {
    const t = this.things[this.held], g = this.grip;
    if (!t) return;
    const to = { x: clamp(x - g.x, 10, DESK.w - 10), y: clamp(y - g.y, 40, DESK.h - 10) };
    if (g.gap > 0) {
      const k = 1 - Math.exp(-g.gap * 26);
      g.vx = lerp(g.vx, (to.x - t.x.x) / g.gap, k);
      g.vy = lerp(g.vy, (to.y - t.y.x) / g.gap, k);
    }
    g.far = Math.max(g.far, Math.hypot(to.x - t.home.x, to.y - t.home.y));
    g.gap = 0;
    t.x.jump(to.x);
    t.y.jump(to.y);
  }
  /** Over the tank, so letting go means something. */
  get aimed() {
    const t = this.things[this.held];
    return !!t && this.inside(t.x.x, 6) && t.y.x > TANK.y - 20;
  }
  drop(never = false) {
    const t = this.things[this.held], g = this.grip;
    this.held = -1;
    this.quiet = 0;
    if (!t) return;
    if (never) return this.away(t);
    if (g.gap > 0.09) g.vx = g.vy = 0;
    const vx = clamp(g.vx, -1500, 1500), vy = clamp(g.vy, -900, 900), from = t.x.x, lands = from + vx * 0.34;
    // A click's as good as a drag.
    if (g.far < 4 && t.up === 0) return this.hop(t);
    const in_ = this.inside(from, 6) && t.y.x > TANK.y - 20, thrown = Math.abs(vx) > 320 && this.inside(lands, -24) && t.y.x < this.top(clamp(lands, TANK.x, TANK.x + TANK.w)) + 30;
    if (!in_ && !thrown) {
      // Put down somewhere else. If it was going in, it isn't now.
      if (t.yours) return this.away(t);
      t.up = 0;
      t.go("home");
      t.home = { x: clamp(from, 40, DESK.w - 40), y: clamp(t.y.x, 70, DESK.h - 60) };
      if (this.inside(t.home.x, 40)) return this.away(t);
      return this.cue?.("shut");
    }
    t.go("air");
    t.x.v = thrown && !in_ ? vx : vx * 0.35;
    t.y.v = vy * 0.6;
    this.cue?.("slide");
  }
  /** From the keyboard, or if you can't be bothered to drag it. */
  hop(t: Thing) {
    if (t.mode !== "home" && t.mode !== "held") return;
    const n = this.things.filter((o) => o.mode === "float" || o.mode === "air").length, to = TANK.x + 280 + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 92, time = 0.62;
    t.go("air");
    t.x.v = (to - t.x.x) / time;
    t.y.v = (this.top(to) - 20 - t.y.x) / time - (GRAVITY * time) / 2;
    t.a.v = -3;
    if (motion.reduced) t.x.jump(to);
    this.quiet = 0;
    this.cue?.("hop");
  }
  /** Some of your own. */
  add(list: { name: string; gb: number; pic: string }[], x: number, y: number) {
    list.forEach((f, k) => {
      const t = this.things.find((o) => o.yours && o.mode === "none");
      if (!t) return;
      Object.assign(t, { name: f.name, gb: f.gb, pic: f.pic, up: 0 });
      t.put(clamp(x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 74, TANK.x + R, TANK.x + TANK.w - R), y - k * 26);
      t.there.jump(1);
      t.lift.jump(1);
      t.y.v = 120;
      t.go("air");
    });
    this.hover = null;
    this.quiet = 0;
  }
  /** Back where it came from. */
  private away(t: Thing, high = 120, time = 0.62) {
    t.up = 0;
    if (t.yours) {
      t.go("none");
      t.there.target = 0;
      return;
    }
    const f = FILES[this.things.indexOf(t)];
    t.home = { x: f.x, y: f.y };
    t.there.target = 1;
    t.fly = { p: 0, time, high, x: t.x.x, y: t.y.x, a: t.a.x };
    t.go("back");
  }
  /** Too big. */
  private refuse(t: Thing) {
    this.sulk = 3;
    this.no = `It’s ${size(t.gb)}. There’s room for ${size(Math.max(0, this.room(t)))}.`;
    this.splash(t.x.x, 1);
    this.spray(t.x.x, this.top(t.x.x), 26, 1.7, 1.3);
    this.spilt = { x: t.x.x, y: this.top(t.x.x) + 30 };
    this.away(t, 210, 0.95);
    this.cue?.("declined");
    this.cue?.("splash", 1);
  }
  private sink(t: Thing) {
    t.go("in");
    t.there.target = 0;
    this.used += t.gb;
    this.spilt = { x: t.x.x, y: t.y.x };
    this.cue?.("coin", clamp(this.sunk.length / 5, 0, 1));
    if (this.state === "done") this.cue?.("paid");
  }
  /** Never mind. Out they come. */
  undo() {
    const out = this.sunk;
    if (!out.length) return;
    this.quiet = 0;
    out.forEach((t, k) => {
      const leave = () => {
        this.used -= t.gb;
        t.y.x = this.top(t.x.x) + 10;
        t.there.jump(1);
        this.splash(t.x.x, 0.7);
        this.cue?.("pop");
        this.away(t, 130, 0.8);
      };
      if (motion.reduced || !k) leave();
      else this.later.in(k * 0.14, leave);
    });
  }

  private move(t: Thing, dt: number) {
    const calm = motion.reduced;
    t.since += dt;
    const top = this.top(t.x.x);
    switch (t.mode) {
      case "home":
        t.x.target = t.home.x;
        t.y.target = t.home.y;
        t.x.step(dt, 0.42, 0.7);
        t.y.step(dt, 0.42, 0.7);
        t.a.target = 0;
        t.a.step(dt, 0.4, 0.5);
        break;
      case "held": {
        t.a.target = clamp(this.grip.vx * 0.0004, -0.4, 0.4);
        t.a.step(dt, 0.34, 0.6);
        // It's been in, so it drips.
        if (t.up > 0 && t.y.x + R < top && t.since % 0.09 < dt) this.spray(t.x.x, t.y.x + R, 1, 0.05);
        break;
      }
      case "air": {
        t.y.v += GRAVITY * dt;
        t.x.x += t.x.v * dt;
        t.y.x += t.y.v * dt;
        t.a.x += t.a.v * dt;
        if (calm) t.y.x = top;
        const in_ = this.inside(t.x.x, 4);
        // It's come over the side, and the other side's in the way.
        if (in_ && t.y.x > TANK.y && t.since > 0.1) {
          const l = TANK.x + R, r = TANK.x + TANK.w - R;
          if ((t.x.x < l && t.x.v < 0) || (t.x.x > r && t.x.v > 0 && t.x.x < r + R * 0.5)) t.x.v *= -0.4;
        }
        if (in_ && t.y.x + R * 0.3 > top) {
          const hard = clamp(t.y.v / 900, 0.25, 1) * (t.gb > this.room(t) ? 1.5 : 1);
          t.x.x = clamp(t.x.x, TANK.x + R, TANK.x + TANK.w - R);
          this.splash(t.x.x, hard);
          this.cue?.("splash", clamp(hard, 0, 1));
          this.cue?.("fizz");
          t.y.v *= 0.5;
          t.x.v *= 0.3;
          t.go("float");
        } else if (t.y.x > DESK.h + 60 || t.since > 2) this.away(t);
        break;
      }
      case "float": {
        const under = clamp((t.y.x + R - top) / (2 * R), 0, 1.4), done = t.up >= 1, heavy = done ? 1.9 : lerp(0.4, 0.84, t.up);
        t.y.v += GRAVITY * (1 - under / heavy) * dt;
        t.y.v *= Math.exp(-dt * (0.8 + 4.2 * under));
        t.x.v *= Math.exp(-dt * (0.5 + 2.4 * under));
        t.x.v += this.slope(t.x.x) * 120 * dt;
        // They don't like being too close.
        for (const o of this.things) {
          if (o === t || o.mode !== "float") continue;
          const apart = t.x.x - o.x.x, near = 2 * R + 28 - Math.abs(apart);
          if (near > 0) t.x.v += (apart < 0 ? -1 : 1) * near * 14 * dt;
        }
        t.x.x += t.x.v * dt;
        t.y.x += t.y.v * dt;
        const l = TANK.x + R + 8, r = TANK.x + TANK.w - R - 8;
        if (t.x.x < l || t.x.x > r) {
          t.x.x = clamp(t.x.x, l, r);
          t.x.v *= -0.4;
        }
        t.a.target = Math.atan(this.slope(t.x.x)) * 0.9 + (calm ? 0 : 0.03 * Math.sin(this.t * 1.9 + t.gb * 9));
        t.a.step(dt, 0.62, 0.32);
        if (calm) t.y.jump(top);
        else
          for (let i = 0; i < N; i++) {
            const d = (i * GAP + TANK.x - t.x.x) / R;
            if (Math.abs(d) < 1.6) this.w[i] -= t.y.v * Math.exp(-d * d) * under * 3.4 * dt;
          }
        if (t.gb > this.room(t)) {
          if (t.since > 0.42) this.refuse(t);
          break;
        }
        if (t.since > 0.3 && !done) t.up = Math.min(1, t.up + dt / (this.v.speed * Math.max(0.5, t.gb)));
        if (done && (calm || t.y.x - R * 0.5 > top)) this.sink(t);
        break;
      }
      case "back": {
        const { fly } = t;
        if (!fly) break;
        const p = (fly.p = calm ? 1 : Math.min(1, fly.p + dt / fly.time)), q = p * p * (3 - 2 * p), spin = t.home.x > fly.x ? 1 : -1;
        t.x.jump(lerp(fly.x, t.home.x, lerp(p, q, 0.6)));
        t.y.jump(lerp(fly.y, t.home.y, p) - 4 * fly.high * p * (1 - p));
        t.a.jump(lerp(fly.a, spin * Math.PI * 2, q));
        if (p < 1) break;
        t.fly = null;
        t.a.jump(0);
        t.a.v = spin * 3;
        t.y.v = 420;
        t.go("home");
        this.cue?.("thud");
        break;
      }
    }
    const high = t.mode === "held" || t.mode === "air" || t.mode === "back";
    t.lift.target = high ? 1 : 0;
    t.lift.step(dt, 0.26, 0.72);
    t.there.step(dt, t.there.target ? 0.2 : 0.4, 1);
    t.tag.target = t.mode === "float" && t.gb <= this.room(t) ? 1 : 0;
    t.tag.step(dt, 0.26, 1);
  }

  private pour(f: Flavor) {
    if (this.now === f) return;
    this.was = this.now;
    this.now = f;
    this.spread.jump(0.01);
    this.spread.go(9.5, 1.15, (t) => 1 - (1 - t) ** 2.4);
  }
  hold(on: boolean) {
    this.push.target = on ? 1 : 0;
  }

  /** It's allowed an opinion. */
  private get line(): string {
    const { state } = this;
    if (state === "no") return "That won’t go in";
    if (this.hover || this.aimed) return "Go on, let go";
    if (this.held >= 0) return "Over here";
    if (state === "busy") return "Down it goes";
    if (state === "done") return this.sunk.length > 1 ? "Went down nicely" : "That’s in";
    return this.used > 9 ? "Mind the top" : this.used > 7 ? "Getting full" : "Make a splash";
  }

  step(dt: number) {
    const v = Object.assign(this.v, this.given), calm = motion.reduced;
    if (v.used !== this.base) {
      this.used += v.used - this.base;
      this.base = v.used;
    }
    this.finger.step(dt);
    if (!calm) {
      this.t += dt;
      this.risen += dt * (this.state === "busy" ? 0.55 : 0.2);
    }
    this.grip.gap += dt;
    this.sulk = Math.max(0, this.sulk - dt);
    this.quiet = this.held >= 0 || this.hover ? 0 : this.quiet + dt;
    if (this.quiet > 14 && this.state === "done") this.undo();
    this.later.step(dt);

    /* It comes up to meet whatever you're holding. */
    const t = this.things[this.held], hand = this.hover ?? (this.aimed ? { x: t!.x.x, y: t!.y.x + R } : null);
    this.reach.up.target = hand ? 58 * norm(this.top(hand.x) - hand.y, 230, 60) * norm(this.top(hand.x) - hand.y, -30, 10) : 0;
    if (hand) this.reach.x = this.reach.up.x < 2 ? hand.x : lerp(this.reach.x, hand.x, 1 - Math.exp(-dt * 12));
    this.reach.up.step(dt, 0.4, 0.8);
    this.water(dt);
    this.things.forEach((o) => this.move(o, dt));
    this.rain(dt);
    this.full.target = clamp(this.used, 0, ROOM);
    this.full.step(dt, v.response, v.damping);

    const { state, line } = this;
    this.pour(state === "no" ? "cherry" : state === "done" ? "lime" : "orange");
    if (line !== this.says) {
      this.said = this.says;
      this.says = line;
      this.turn.jump(0);
      this.turn.target = 1;
    }
    this.turn.step(dt, 0.44, 1);
    LAYERS.forEach((l) => {
      const s = this.on[l];
      s.target = l === state ? 1 : 0;
      s.step(dt, s.target ? 0.46 : 0.2, 1);
    });
    this.ring.target = hand ? 1 : 0;
    this.ring.step(dt, 0.24, 1);
    this.push.step(dt, 0.18, 1);
    this.spread.step(dt);
    this.glow.fizz.target = state === "busy" ? 1.5 : state === "no" ? 0.15 : 0.8;
    this.glow.bright.target = hand ? 1.3 : state === "no" ? 0.85 : 1.1;
    this.glow.fizz.step(dt, 0.6, 1);
    this.glow.bright.step(dt, 0.5, 1);
  }

  poseTank(u: Float32Array, pixel: number) {
    u.set([
      this.t, pixel, ...FLAVOR[this.was].light, ...FLAVOR[this.now].light, this.spread.x, (this.spilt.x - TANK.x) / 100, (FLOOR - this.spilt.y) / 100,
      clamp(this.glow.fizz.x, 0, 2), this.risen, (this.full.x * DEEP) / 100, this.glow.bright.x, 0.3 * this.ring.x,
    ]);
    for (let i = 0; i < 29; i++) u[16 + i] = this.h[i * 2] / 100;
  }
  poseWall(u: Float32Array, pixel: number) {
    u.set([
      this.t, pixel, ...FLAVOR[this.was].light, ...FLAVOR[this.now].light, this.spread.x, (this.spilt.x - 400) / 100, (250 - this.spilt.y) / 100,
      2.7, 0.5, 1, 0, 0, 0, 3, 3, 0.04, 0, 0, 0, 0,
    ]);
  }
  get wall() {
    return [FLAVOR[this.now].paint, 0.2] as const;
  }
}

/* What's on the desk. */
const SKY = (
  <linearGradient id="drop-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a1466" /><stop offset=".5" stopColor="#e0305a" /><stop offset=".8" stopColor="#ff8a2b" /></linearGradient>
);
const PAGE = "M13 3h27l13 13v42a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z";
export function Art({ kind }: { kind: Kind }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className="absolute inset-0 size-full overflow-visible">
      <defs>
        {SKY}
        <linearGradient id="drop-page" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#d9d8dc" /></linearGradient>
      </defs>
      {kind === "film" && (
        <>
          <rect x="1" y="10" width="62" height="44" rx="7" fill="url(#drop-page)" />
          <svg x="4" y="13" width="56" height="38" viewBox="0 0 56 38"><rect width="56" height="38" rx="4.5" fill="url(#drop-sky)" /><circle cx="28" cy="24" r="10" fill="#ffe9a8" /><path d="M0 25h56v8.5a4.5 4.5 0 0 1-4.5 4.5h-47A4.5 4.5 0 0 1 0 33.5Z" fill="#20103f" /><path d="M20 28h16M22.5 31h11M25 34h6" stroke="#ffb45e" strokeWidth="1.4" strokeLinecap="round" /></svg>
          <circle cx="32" cy="32" r="10" fill="#000000a6" /><path d="M29.3 27.6v8.8l7.2-4.4Z" fill="#fff" />
        </>
      )}
      {kind === "tape" && (
        <>
          <rect x="1" y="11" width="62" height="42" rx="6" fill="#2b2b2f" stroke="#ffffff40" />
          <rect x="7" y="16" width="50" height="27" rx="3.5" fill="#fb5a0c" /><rect x="7" y="20.5" width="50" height="3" fill="#ffe0b0" />
          <rect x="15" y="27" width="34" height="13" rx="6.5" fill="#151517" />
          {[22, 42].map((x) => <g key={x}><circle cx={x} cy="33.5" r="5" fill="#f4f2ee" /><path d={`M${x} 30.5v6M${x - 3} 33.5h6`} stroke="#2b2b2f" strokeWidth="1.8" strokeLinecap="round" /></g>)}
          <path d="M16 53l3-6h26l3 6Z" fill="#1b1b1e" /><circle cx="24" cy="50" r="1.3" fill="#ffffff59" /><circle cx="40" cy="50" r="1.3" fill="#ffffff59" />
        </>
      )}
      {kind === "art" && (
        <>
          <path d={PAGE} fill="url(#drop-page)" /><path d="M40 3l13 13H43a3 3 0 0 1-3-3Z" fill="#b9b8be" />
          <circle cx="27" cy="31" r="10" fill="#2bd95b" /><rect x="27" y="30" width="17" height="17" rx="2.5" fill="#d01d3c" style={{ mixBlendMode: "multiply" }} /><path d="M16 53h31" stroke="#17141f33" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {kind === "zip" && (
        <>
          <path d="M14 3h36q4 0 5 4 4 25 0 50-1 4-5 4H14q-4 0-5-4-4-25 0-50 1-4 5-4Z" fill="url(#drop-page)" />
          <path d="M30 3v4h4v4h-4v4h4v4h-4v4h4v4h-4v4" fill="none" stroke="#17141f" strokeWidth="2.6" /><path d="M27.5 33h9l1.5 12a6 6 0 0 1-12 0Z" fill="#17141f" /><circle cx="32" cy="45" r="2.4" fill="#e6e5e8" />
        </>
      )}
      {kind === "page" && (
        <>
          <path d={PAGE} fill="url(#drop-page)" /><path d="M40 3l13 13H43a3 3 0 0 1-3-3Z" fill="#b9b8be" />
          <path d="M18 27h27M18 34h27M18 41h18" stroke="#17141f40" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

function Icon({ stage, i }: { stage: Stage<DropSim>; i: number }) {
  const all = useRef<HTMLButtonElement>(null);
  const art = useRef<HTMLSpanElement>(null);
  const wet = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const much = useRef<HTMLSpanElement>(null);
  const pic = useRef<HTMLImageElement>(null);
  const drag = useDrag(stage, { down: (x, y) => stage.sim.grab(i, ...onDesk(x, y)), move: (x, y) => stage.sim.carry(...onDesk(x, y)), up: () => stage.sim.drop() });
  useFrame(stage, () => {
    const { sim } = stage, t = sim.things[i], b = all.current!, there = clamp(t.there.x, 0, 1), up = t.lift.x, afloat = t.mode === "float" || (t.mode === "in" && there > 0.01);
    b.style.visibility = there < 0.01 ? "hidden" : "";
    b.disabled = t.mode === "in" || t.mode === "none";
    if (there < 0.01) return;
    b.style.transform = `translate(${t.x.x - R}px, ${t.y.x - R}px)`;
    b.style.zIndex = t.mode === "held" ? "3" : "";
    b.style.opacity = String(there);
    art.current!.style.transform = `rotate(${t.a.x}rad) scale(${(1 + up * 0.08) * (0.7 + 0.3 * there)})`;
    art.current!.style.filter = `drop-shadow(0 ${3 + up * 14}px ${3 + up * 12}px rgba(0,0,0,${0.5 - up * 0.1}))`;
    const line = sim.top(t.x.x) - t.y.x, dip = afloat || ((t.mode === "held" || t.mode === "air") && sim.held >= -1 && t.x.x > TANK.x && t.x.x < TANK.x + TANK.w && line < R);
    wet.current!.style.visibility = dip ? "" : "hidden";
    if (dip) {
      wet.current!.style.transform = `rotate(${Math.atan((sim.top(t.x.x + 22) - sim.top(t.x.x - 22)) / 44) - t.a.x}rad) translateY(${line}px)`;
      wet.current!.style.backgroundColor = FLAVOR[sim.now].paint;
    }
    const text = t.name.length > 16 ? `${t.name.slice(0, 9)}…${t.name.slice(-5)}` : t.name;
    for (const el of [name.current!, tag.current!.firstChild as HTMLElement]) if (el.textContent !== text) el.textContent = text;
    name.current!.style.opacity = String((t.mode === "home" ? 1 : 0) * (1 - clamp(up, 0, 1)));
    const p = clamp(t.tag.x, 0, 1);
    tag.current!.style.opacity = String(p);
    tag.current!.style.transform = `translate(-50%, ${(1 - p) * 8 + Math.min(0, line - R * 0.2)}px)`;
    const n = pct(t.up);
    if (much.current!.textContent !== n) much.current!.textContent = n;
    const label = t.mode === "float" ? `${t.name}, ${n}` : `Upload ${t.name}, ${size(t.gb)}`;
    if (b.ariaLabel !== label) b.ariaLabel = label;
    if (!pic.current || pic.current.dataset.of === t.pic) return;
    pic.current.dataset.of = t.pic;
    pic.current.style.display = t.pic ? "" : "none";
    if (t.pic) pic.current.src = t.pic;
  });
  const kind = FILES[i]?.kind ?? "page";
  return (
    <button
      ref={all} type="button" data-sound="none" {...drag}
      onClick={(e) => {
        if (e.detail) return;
        stage.takeOver();
        stage.sim.hop(stage.sim.things[i]);
      }}
      className="piece-focus absolute left-0 top-0 size-[64px] cursor-grab touch-none rounded-[14px] outline-white! active:cursor-grabbing"
    >
      <span ref={art} className="absolute inset-0">
        <Art kind={kind} />
        {!FILES[i] && <img ref={pic} alt="" draggable={false} className="absolute inset-[3px] size-[58px] rounded-[8px] border-[3px] border-white object-cover" style={{ display: "none" }} />}
        <span aria-hidden className={`absolute overflow-hidden ${kind === "film" || kind === "tape" ? "inset-x-[1px] inset-y-[10px] rounded-[7px]" : "inset-x-[9px] inset-y-[3px] rounded-[4px]"}`}>
          <span ref={wet} className="absolute left-1/2 top-1/2 -ml-[80px] h-[120px] w-[160px] origin-top border-t-2 border-white/80 opacity-75" />
        </span>
      </span>
      <span ref={name} className="pointer-events-none absolute left-1/2 top-[68px] -translate-x-1/2 whitespace-nowrap text-note font-medium leading-[18px] text-white [text-shadow:0_1px_3px_#000000cc]" />
      <span ref={tag} aria-hidden className="pointer-events-none absolute left-1/2 top-[-34px] flex h-[28px] items-center gap-[6px] whitespace-nowrap rounded-full bg-black/75 px-[11px] text-note font-medium text-white opacity-0 shadow-[inset_0_0_0_1px_#ffffff24]"><span /><span ref={much} className="tabular-nums text-white/75" /></span>
    </button>
  );
}

function Wet({ stage }: { stage: Stage<DropSim> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useFrame(stage, () => {
    const el = ref.current!, { drops, now } = stage.sim;
    el.style.visibility = drops.length ? "" : "hidden";
    if (!drops.length) return;
    const k = fit(el, DESK.w, DESK.h, stage.zoom, 1200), g = el.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, DESK.w, DESK.h);
    const { paint } = FLAVOR[now];
    for (const d of drops) {
      // Falling, they're longer than they're wide.
      const fast = Math.hypot(d.vx, d.vy), long = 1 + Math.min(0.9, fast / 1100);
      g.save();
      g.translate(d.x, d.y);
      g.rotate(Math.atan2(d.vy, d.vx));
      g.fillStyle = d.pale ? "#ffd9a8" : paint;
      g.beginPath();
      g.ellipse(0, 0, d.r * long, d.r / Math.sqrt(long), 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
      if (d.r < 2.4) continue;
      g.fillStyle = "#ffffffd9";
      g.beginPath();
      g.arc(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.26, 0, Math.PI * 2);
      g.fill();
    }
  });
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 max-w-none" style={{ width: DESK.w, height: DESK.h }} />;
}

const read = (list: FileList | File[]) => [...list].slice(0, YOURS).map((f) => ({ name: f.name, gb: f.size / 1e9, pic: f.type.startsWith("image/") ? URL.createObjectURL(f) : "" }));

export function DropView({ stage }: { stage: Stage<DropSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const at = (name: string) => (e: HTMLElement | null) => void (el.current[name] = e);
  const pick = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const write = (name: string, text: string) => {
    const e = el.current[name]!;
    if (e.textContent !== text) e.textContent = text;
  };
  const paint = () => {
    const { sim } = stage, e = el.current as Record<string, HTMLElement>, { state } = sim;
    const turn = clamp(sim.turn.x, 0, 1);
    swap(e.says, norm(turn, 0.3, 1), 8);
    swap(e.said, 1 - norm(turn, 0, 0.5), -8);
    write("saysText", sim.says);
    write("saidText", sim.said);
    write("used", sim.full.x.toFixed(1));
    const floating = sim.things.filter((t) => t.mode === "float" || t.mode === "air"), under = sim.sunk;
    LAYERS.forEach((l) => {
      const p = norm(sim.on[l].x, 0.35, 1);
      swap(e[l], p, 5);
      e[l].style.visibility = p < 0.01 ? "hidden" : "";
      e[l].inert = l !== state;
    });
    if (state === "busy") write("busyText", floating.length > 1 ? `Uploading ${floating.length} files` : `Uploading ${floating[0]?.name ?? ""}`);
    if (state === "done") write("doneText", `${under.length > 1 ? `${under.length} files` : under[0].name}, ${size(under.reduce((n, t) => n + t.gb, 0))}`);
    if (state === "no") write("noText", sim.no);
    e.ring.style.opacity = String(clamp(sim.ring.x, 0, 1));
    if (stage.mode === "live") write("news", { idle: "", busy: e.busyText.textContent!, done: `${e.doneText.textContent}. Uploaded.`, no: `${sim.says}. ${sim.no}` }[state]);
  };

  /* Yours, from outside. */
  const where = (e: { clientX: number; clientY: number }) => {
    const b = root.current!.closest("[data-box]")!.getBoundingClientRect(), k = b.width / 360;
    return onDesk((e.clientX - b.left) / k, (e.clientY - b.top) / k);
  };
  const outside = (e: { dataTransfer: DataTransfer | null }) => !!e.dataTransfer?.types.includes("Files");
  // Missed? Then nothing happens, rather than the page going away.
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => outside(e) && e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);
  const over = (e: DragEvent) => {
    if (!outside(e)) return;
    e.preventDefault();
    stage.takeOver(true);
    const [x, y] = where(e), in_ = x > TANK.x && x < TANK.x + TANK.w && y > TANK.y && y < FLOOR;
    e.dataTransfer.dropEffect = in_ ? "copy" : "none";
    stage.sim.hover = in_ ? { x, y } : null;
  };
  const leave = () => {
    stage.sim.hover = null;
    stage.letGo();
  };

  return (
    <Desk stage={stage} app="Cooler" wallpaper={(u, k) => stage.sim.poseWall(u, k)} glow={() => stage.sim.wall} paint={paint} plus={() => stage.sim.aimed}>
      <div
        ref={root} className="absolute inset-0" onDragEnter={over} onDragOver={over} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && leave()}
        onDrop={(e) => {
          if (!outside(e)) return;
          e.preventDefault();
          const spot = stage.sim.hover;
          if (spot) stage.sim.add(read(e.dataTransfer.files), spot.x, spot.y);
          leave();
        }}
      >
        <p ref={at("news")} role="status" className="sr-only" />
        <div className={`absolute overflow-hidden rounded-[24px] bg-black ${WINDOW}`} style={{ left: TANK.x, top: TANK.y, width: TANK.w, height: TANK.h }}>
          <Painted stage={stage} face="tank" w={TANK.w} h={TANK.h} most={1120} pose={(u, k) => stage.sim.poseTank(u, k)} />
          <Lights />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[16px] w-[40px] text-note tabular-nums leading-none text-white/75">
            {[2, 4, 6, 8, 10].map((n) => <span key={n} className="absolute right-0 flex -translate-y-1/2 items-center gap-[7px]" style={{ top: TANK.h - n * DEEP }}>{n}<span className="h-px w-[10px] bg-white/60" /></span>)}
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-[28px] text-center">
            <p className="text-[58px] font-semibold leading-[62px] tracking-[-0.045em]"><span ref={at("used")} className="tabular-nums" /> <span className="text-[26px] tracking-[-0.03em]">GB</span></p>
            {["said", "says"].map((name) => <p key={name} ref={at(name)} aria-hidden={name === "said"} className="absolute inset-x-0 top-[64px] text-[34px] leading-[40px]" style={FUN}><Narrow><span ref={at(`${name}Text`)} /></Narrow></p>)}
            <div className="absolute inset-x-0 top-[108px] text-[15px] leading-[36px] text-white/85">
              <p ref={at("idle")} className="absolute inset-x-0 top-0">Drop files in, or <button type="button" data-sound="none" onClick={click(stage, () => pick.current!.click())} className="piece-focus pointer-events-auto -mx-[4px] rounded-[8px] px-[4px] font-semibold text-white underline decoration-white/50 underline-offset-4 outline-white! hover:decoration-white">browse</button></p>
              <p ref={at("busy")} className="absolute inset-x-0 top-0"><span ref={at("busyText")} /></p>
              <p ref={at("done")} className="absolute inset-x-0 top-0"><span ref={at("doneText")} className="pr-[10px]" /><button type="button" data-sound="none" onClick={click(stage, () => stage.sim.undo())} className="piece-focus pointer-events-auto h-[32px] rounded-full bg-white/20 px-[14px] font-semibold leading-[32px] text-white outline-white! transition-[background-color,scale] duration-100 hover:bg-white/30 active:scale-95">Undo</button></p>
              <p ref={at("no")} className="absolute inset-x-0 top-0"><span ref={at("noText")} /></p>
            </div>
          </div>
          <span aria-hidden className={EDGE} />
          <span ref={at("ring")} aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 shadow-[inset_0_0_0_2px_#ffffffcc]" />
        </div>
        <input
          ref={pick} type="file" multiple tabIndex={-1} aria-hidden className="hidden"
          onChange={(e) => {
            stage.sim.add(read(e.target.files!), TANK.x + TANK.w / 2, TANK.y + 40);
            e.target.value = "";
          }}
        />
        <div className="absolute inset-0 z-10 [&>button]:pointer-events-auto">{Array.from({ length: FILES.length + YOURS }, (_, i) => <Icon key={i} stage={stage} i={i} />)}</div>
        <Wet stage={stage} />
      </div>
    </Desk>
  );
}

export const drop: Piece<DropSim> = {
  id: "drop",
  duration: 15.4,
  marks: [[0.5, "Drop one in"], [2.6, "Throw one"], [6.1, "Too big"], [8, "Spat out"], [11.4, "Undo"]],
  poster: 2.75,
  tracks: [
    { label: "How full it is", read: (s) => s.full.x / ROOM, show: pct },
    { label: "Beach.mov", read: (s) => -s.things[0].y.x, show: (n) => px(-n) },
    { label: "The wave", read: (s) => s.h[28], show: px },
  ],
  room: DESKTOP,
  crop: { x: -190, y: -92, w: 616, h: 440 },
  create: (v) => new DropSim(v),
  demo(d, s) {
    const go = (t: number, x: number, y: number) => d.at(t, () => {
      s.finger.to(...offDesk(x, y));
      s.finger.show(true);
    });
    /** Takes hold of one, and carries it somewhere. */
    const drag = (i: number, t: number, a: number, b: number, path: (p: number) => readonly [number, number], done: number) => {
      const f = FILES[i];
      go(t - 0.62, f.x + 8, f.y + 8);
      d.at(t, () => {
        s.finger.press(true);
        s.grab(i, f.x + 8, f.y + 8);
      });
      d.during(a, b, (p) => {
        if (s.held !== i) return;
        const [x, y] = path(p);
        s.finger.at(...offDesk(x + 8, y + 8));
        s.carry(x + 8, y + 8);
      });
      d.at(done, () => {
        s.finger.press(false);
        if (s.held === i) s.drop();
      });
    };
    d.at(0.02, () => {
      s.clean();
      s.finger.at(...offDesk(640, 350));
    });
    const arc = (i: number, x: number, y: number, high: number) => (p: number) => {
      const q = easeInOut(p), f = FILES[i];
      return [lerp(f.x, x, q), lerp(f.y, y, q) - 4 * high * q * (1 - q)] as const;
    };
    drag(0, 1.1, 1.15, 2.05, arc(0, 262, 190, 20), 2.3);
    drag(1, 3.35, 3.4, 3.64, (p) => [lerp(702, 560, p), lerp(196, 156, p)] as const, 3.65);
    d.at(3.9, () => s.finger.to(...offDesk(560, 190)));
    drag(3, 6.8, 6.85, 7.75, arc(3, 330, 150, 10), 7.95);
    go(11.0, 382, 212);
    d.at(11.75, () => s.finger.press(true));
    d.at(11.87, () => {
      s.finger.press(false);
      s.undo();
    });
    d.at(13, () => s.finger.to(...offDesk(640, 350)));
    d.at(14.4, () => s.finger.show(false));
  },
  View: DropView,
};
