"use client";
import { useRef } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, lerp, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Piece, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { blink, Body, CARD, Foil, GRAVITY, Later, light, Photo, PITCH, Roll, UNIT, type ClaySim } from "./claykit";
import { Finger, FingerDot, H, keyPress, pct, px, useDrag, W } from "./kit";
import { CROP, CRUMB, Cta, FERN, Phone, POCKET, ROOM, Tray, Words } from "./phone";

/* Piggy bank */

/** Where the coin waits, and where the slot is. */
const READY = 1.98;
const SLOT = 1.22;

class PiggySim implements ClaySim {
  finger = new Finger(250, 190);
  cue?: (name: string) => void;
  t = 0;
  body = new Body();
  tray = new Tray(this.body);
  fat = new Spring(1);
  ears = new Spring(0);
  face = new Spring(0);
  x = new Spring(0);
  y = new Spring(READY);
  size = new Spring(1);
  spin = 0.5;
  fall = 0;
  coin: "ready" | "held" | "falling" | "eaten" = "ready";
  happy = 0;
  coins = 0;
  card = new Spring(0);
  shine = new Tween(0);
  money = new Tween(1180);
  private later = new Later();
  get busy() {
    return this.later.any;
  }

  constructor(public v: Values) {
    this.body.landed = (speed) => {
      this.cue?.("thud");
      if (speed > 2) this.later.in(0.06, () => this.body.jump(speed * 0.46));
    };
  }

  grab() {
    if (this.coin !== "ready") return;
    this.coin = "held";
    this.cue?.("tick");
  }
  carry(x: number, y: number) {
    if (this.coin !== "held") return;
    this.x.target = clamp(x, -1.08, 1.08);
    this.y.target = clamp(y, 0.5, 2.2);
  }
  release() {
    if (this.coin !== "held") return;
    if (Math.abs(this.x.x) > 0.75 || this.y.x < SLOT) {
      this.coin = "ready";
      return;
    }
    this.coin = "falling";
    this.fall = 0;
    this.x.target = 0;
  }
  drop() {
    this.grab();
    this.release();
  }
  present(on: boolean) {
    this.tray.show(on);
  }
  press(on: boolean) {
    this.tray.press(on);
  }
  poke() {
    this.body.hit(3.2);
    this.cue?.("gulp");
  }
  cancel() {
    if (this.coin === "held") this.coin = "ready";
    this.tray.show(true);
    this.tray.press(false);
  }

  private swallow() {
    this.coin = "eaten";
    this.size.jump(0);
    this.coins++;
    this.cue?.("coin");
    this.body.hit(this.v.squash * 0.09);
    this.fat.target = 1 + 0.16 * (1 - Math.exp(-this.coins / 3));
    this.later.in(0.16, () => {
      this.happy = 3.4;
      this.body.squash.target = 1 - this.v.squash * 0.004;
    });
    this.later.in(0.36, () => {
      this.body.squash.target = 1;
      this.body.jump(Math.sqrt(2 * GRAVITY * (this.v.hop / UNIT)));
      this.cue?.("hop");
    });
    this.later.in(0.62, () => {
      this.card.target = 1;
      this.cue?.("cheer");
    });
    this.later.in(0.95, () => this.money.go(this.money.target + 60, 0.9));
    this.later.in(1.7, () => {
      this.shine.jump(0);
      this.shine.go(1, 0.8);
    });
    this.later.in(3.9, () => (this.card.target = 0));
    this.later.in(4.3, () => {
      this.coin = "ready";
      this.x.jump(0);
      this.y.jump(2.7);
      this.size.jump(1);
    });
  }

  step(dt: number) {
    const { v } = this;
    this.finger.step(dt);
    this.t += dt;
    this.later.step(dt);
    this.tray.step(dt);
    if (this.coin === "falling") {
      this.fall -= GRAVITY * dt;
      this.y.x += this.fall * dt;
      this.x.step(dt, 0.16, 1);
      if (motion.reduced || this.y.x < SLOT - 0.16) this.swallow();
    } else {
      if (this.coin === "ready") {
        this.x.target = 0;
        this.y.target = READY + Math.sin(this.t * 2.2) * 0.035;
      }
      const held = this.coin === "held";
      this.x.step(dt, held ? 0.12 : 0.4, held ? 0.9 : 0.7);
      this.y.step(dt, held ? 0.12 : 0.45, held ? 0.9 : 0.72);
    }
    // It squares up to the slot as it drops, and turns lazily until then.
    this.spin += this.coin === "falling" ? -this.spin * Math.min(1, dt * 14) : (0.55 * Math.sin(this.t * 1.1) - this.spin) * Math.min(1, dt * 6);

    this.happy = Math.max(0, this.happy - dt);
    this.body.step(dt, v.response, v.damping);
    this.fat.step(dt, 0.4, 0.5);
    this.ears.target = clamp(-this.body.vy * 0.22, -0.7, 0.7) + (this.happy > 0 ? 0.12 : 0);
    this.ears.step(dt, 0.26, 0.32);
    this.face.target = this.coin === "held" ? this.x.x * 0.5 : 0;
    this.face.step(dt, 0.35, 0.8);
    this.card.step(dt, 0.5, 0.7);
    this.money.step(dt);
    this.shine.step(dt);
  }

  pose(u: Float32Array) {
    const breath = motion.reduced ? 0 : Math.sin(this.t * 2.4) * 0.008;
    const [r, g, b] = light(this.v.clay);
    const at = -0.38 + this.face.x;
    u.set([
      this.body.y, this.body.scale + breath, this.fat.x, this.ears.x, blink(this.t), this.happy > 0 ? 1 : 0,
      this.x.x, this.y.x, Math.cos(this.spin), Math.sin(this.spin), this.size.x,
      Math.cos(at), -Math.sin(at), Math.sin(this.t * 9) * 0.035 * (this.happy > 0 ? Math.min(1, this.happy) : 0), r, g, b,
    ], 6);
  }
}

/** From the piece's box to the plane the coin moves in. */
const toWorld = (x: number, y: number) => [(x - W / 2) / UNIT, 0.9 + (H / 2 - y) / UNIT / Math.cos(PITCH)] as const;

function PiggyView({ stage }: { stage: Stage<PiggySim> }) {
  const card = useRef<HTMLDivElement>(null);
  const pig = useRef<HTMLDivElement>(null);
  const plus = useRef<HTMLSpanElement>(null);
  const drag = useDrag(stage, {
    down: () => stage.sim.grab(),
    move: (x, y) => stage.sim.carry(...toWorld(x, y)),
    up: () => stage.sim.release(),
  });
  const down = () => stage.sim.press(true);
  const up = () => {
    stage.sim.press(false);
    stage.sim.drop();
  };
  useFrame(stage, () => {
    const s = stage.sim;
    const p = s.card.x;
    pig.current!.style.transform = `translate(${p * 34}px, ${p * 8}px)`;
    card.current!.style.transform = `translate(46px, ${lerp(120, -14, p)}px) rotate(${lerp(-13, -3.5, p)}deg) scale(${lerp(0.86, 1, p)})`;
    card.current!.style.opacity = String(norm(p, 0.04, 0.3));
    const left = s.money.target - s.money.x;
    plus.current!.style.opacity = String(norm(p, 0.6, 0.95) * (left > 0.5 || s.card.target ? 1 : 0));
    plus.current!.style.transform = `scale(${0.7 + 0.3 * norm(p, 0.6, 1)})`;
  });
  return (
    <Phone stage={stage} up={() => stage.sim.tray.sheet.x} app={POCKET} value={() => stage.sim.money.x} over={<FingerDot stage={stage} />}>
      <div ref={card} className={`${CARD} h-[160px] w-[260px] origin-bottom rounded-[24px]`}>
        <Foil stage={stage} w={260} h={160} dim={0.15} read={() => ({ off: stage.sim.card.x < 0.02, t: stage.sim.t, form: norm(stage.sim.card.x, 0.1, 0.9), shine: stage.sim.shine.x, tint: "#ff86a8", flare: "#ffb24d" })} />
        <div className="relative flex items-center justify-between px-[18px] pt-[14px] text-[15px] font-medium">
          <span>Rainy day</span>
          <span ref={plus} className="rounded-full bg-[#4a0d33]/45 px-[9px] py-px">+$60</span>
        </div>
        <p className="relative flex items-center px-[18px] pt-[5px] text-[36px] font-semibold leading-none tracking-[-0.04em]">$<Roll stage={stage} read={() => stage.sim.money.x} /></p>
      </div>
      <div ref={pig} className="absolute h-[240px] w-[360px]"><Photo stage={stage} model="piggy" table="#ffffff" /></div>
      <button type="button" aria-label="Feed the pig a coin" className="piece-focus absolute left-[140px] top-[-28px] h-[80px] w-[80px] cursor-grab touch-none rounded-full outline-[#3d0a3a]! active:cursor-grabbing" data-sound="none" {...drag} {...keyPress(stage, () => stage.sim.drop(), () => {})} />
      <button type="button" aria-label="Poke the pig" tabIndex={-1} data-sound="none" onClick={() => { stage.takeOver(); stage.sim.poke(); }} className="absolute left-[116px] top-[92px] h-[110px] w-[128px] rounded-full" />
      <Words stage={stage} p={() => stage.sim.card.x} before={["Round it up?", "You have $60 left over this month"]} after={["$60 saved", "There’s always room for more"]} />
      <Cta stage={stage} label="Save $60" before="Save $60" after="Saved" p={() => stage.sim.card.x} push={() => stage.sim.tray.push.x} lit={() => stage.sim.coin === "ready" || stage.sim.coin === "held"} {...useDrag(stage, { down, up })} {...keyPress(stage, down, up)} />
    </Phone>
  );
}

export const piggy: Piece<PiggySim> = {
  id: "piggy",
  room: ROOM,
  crop: CROP,
  verbs: ["grab", "carry", "release", "drop", "poke", "present", "press", "cancel"],
  duration: 7.6,
  marks: [[0.05, "Sheet"], [1.3, "Grab"], [1.9, "Drop"], [2.4, "Hop"], [2.9, "Card"], [6.9, "Away"]],
  tracks: [
    { label: "Squash", read: (s) => s.body.scale, show: pct },
    { label: "Off the ground", read: (s) => s.body.y * UNIT, show: px },
    { label: "Card", read: (s) => s.card.x, show: pct },
  ],
  poster: 4.1,
  create: (v) => new PiggySim(v),
  demo(d, s) {
    d.at(0.02, () => { s.present(true); s.finger.at(260, 180); });
    d.at(0.95, () => { s.finger.show(true); s.finger.to(184, 14); });
    d.at(1.4, () => { s.finger.press(true); s.grab(); });
    d.during(1.45, 1.9, (p) => s.carry(...toWorld(180 + Math.sin(p * 6) * 14, 12 - p * 4)));
    d.at(1.9, () => { s.finger.press(false); s.release(); });
    d.at(2.05, () => { s.finger.to(262, 70); s.finger.show(false); });
    d.at(6.9, () => s.present(false));
  },
  View: PiggyView,
};

/* Toaster */

class ToasterSim implements ClaySim {
  finger = new Finger(300, 180);
  cue?: (name: string) => void;
  t = 0;
  body = new Body();
  tray = new Tray(this.body);
  lever = new Spring(0);
  heat = new Spring(0);
  held = false;
  done = 0.1;
  mood: "fine" | "effort" | "happy" | "worried" = "fine";
  rise = 0;
  vy = 0;
  turn = new Spring(0);
  lean = new Spring(0);
  size = new Spring(1);
  bread: "in" | "flying" | "card" | "dropping" = "in";
  card = new Spring(0);
  shine = new Tween(0);
  private later = new Later();
  get busy() {
    return this.later.any;
  }
  constructor(public v: Values) {
    this.body.landed = (speed) => {
      this.cue?.("thud");
      if (speed > 1.6) this.later.in(0.05, () => this.body.jump(speed * 0.4));
    };
  }

  /** 0 is up, 1 is all the way down. */
  pull(p: number) {
    if (this.bread !== "in") return;
    const was = this.lever.target;
    this.held = true;
    this.lever.target = clamp(p, 0, 1);
    if (was < 0.9 && this.lever.target >= 0.9) this.cue?.("lever");
  }
  release() {
    if (!this.held) return;
    this.held = false;
    this.lever.target = 0;
    this.cue?.("lever");
    if (this.done > 0.3 && this.bread === "in") this.pop();
    else this.mood = "fine";
  }
  present(on: boolean) {
    this.tray.show(on);
  }
  /** The button does what the lever does. */
  hold(on: boolean) {
    this.tray.press(on);
    if (on) this.pull(1);
    else this.release();
  }
  cancel() {
    this.hold(false);
    this.tray.show(true);
  }

  private pop() {
    this.bread = "flying";
    this.vy = this.v.pop / 100;
    this.body.hit(-1.2);
    this.body.jump(this.v.pop / 240);
    this.mood = this.done > 1.15 ? "worried" : "happy";
    this.cue?.("pop");
    this.turn.target = Math.PI * 2.5;
    this.lean.v = 3;
    this.later.in(0.5, () => {
      this.bread = "card";
      this.size.jump(0);
      this.card.v = 5;
      this.card.target = 1;
      this.cue?.(this.mood === "worried" ? "oh" : "cheer");
    });
    this.later.in(1.35, () => {
      this.shine.jump(0);
      this.shine.go(1, 0.8);
    });
    this.later.in(3.7, () => (this.card.target = 0));
    this.later.in(4.1, () => {
      this.bread = "dropping";
      this.rise = 1.5;
      this.vy = 0;
      this.turn.jump(0);
      this.lean.jump(0);
      this.done = 0.1;
      this.size.jump(1);
      this.mood = "fine";
    });
  }

  get shiver() {
    return motion.reduced ? 0 : this.heat.x * (this.v.shiver / 1000) * Math.sin(this.t * 74);
  }

  step(dt: number) {
    const { v } = this;
    this.finger.step(dt);
    this.t += dt;
    this.later.step(dt);
    this.tray.step(dt);

    const cooking = this.held && this.lever.x > 0.85 && this.bread === "in";
    this.lever.step(dt, this.held ? 0.12 : 0.3, this.held ? 0.9 : 0.42);
    this.heat.target = cooking ? 1 : 0;
    this.heat.step(dt, cooking ? v.heat * 0.9 : 0.5, 1);
    if (cooking) {
      this.done = Math.min(1.6, this.done + (dt / v.heat) * 0.75);
      this.mood = this.done > 1.25 ? "worried" : "effort";
      if (this.done >= 1.6) this.release();
    }

    if (this.bread === "in") this.rise = -0.3 * this.lever.x;
    else if (this.bread === "flying") {
      this.vy -= GRAVITY * 0.5 * dt;
      this.rise = Math.min(1.15, this.rise + Math.max(this.vy, 0) * dt);
      this.turn.step(dt, 0.95, 1);
    } else if (this.bread === "dropping") {
      this.vy -= GRAVITY * dt;
      this.rise += this.vy * dt;
      if (this.rise <= 0 || motion.reduced) {
        this.rise = 0;
        this.bread = "in";
        this.body.hit(1.8);
        this.cue?.("thud");
      }
    }
    this.lean.step(dt, 0.5, 0.35);
    this.body.squash.target = 1 - 0.05 * this.heat.x;
    this.body.step(dt, v.response, v.damping);
    this.card.step(dt, 0.62, 0.62);
    this.shine.step(dt);
  }

  pose(u: Float32Array) {
    const breath = motion.reduced ? 0 : Math.sin(this.t * 2.2) * 0.006;
    const [r, g, b] = light(this.v.enamel);
    u.set([
      this.body.y, this.body.scale + breath, this.shiver, this.shiver * 0.5, this.lever.x, this.heat.x,
      blink(this.t), this.mood === "effort" ? 1 : 0, this.mood === "happy" ? 1 : 0, this.mood === "worried" ? 1 : 0,
      this.rise + this.body.y, Math.cos(this.turn.x), Math.sin(this.turn.x), this.lean.x * 0.25, this.done, this.bread === "card" ? 0 : 1,
      r, g, b, Math.cos(0.4), -Math.sin(0.4),
    ], 6);
  }
}

const VERDICT = (done: number) => (done > 1.15 ? "Well done, literally" : done > 0.6 ? "Golden" : "Barely warm");

function ToasterView({ stage }: { stage: Stage<ToasterSim> }) {
  const card = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const drag = useDrag(stage, {
    down: (_, y) => {
      from.current = y;
      // Pressing is enough. So is pulling.
      stage.sim.pull(1);
    },
    move: (_, y) => stage.sim.pull(clamp(1 + (y - from.current + 6) / 40, 0, 1)),
    up: () => stage.sim.release(),
  });
  const down = () => stage.sim.hold(true), up = () => stage.sim.hold(false);
  useFrame(stage, () => {
    const s = stage.sim;
    const p = s.card.x;
    const going = s.card.target === 0;
    card.current!.style.transform = `translate(50px, ${going ? lerp(-110, -2, p) : -2}px) perspective(700px) rotateY(${going ? 0 : (1 - p) * -90}deg) rotate(${going ? lerp(6, -2, p) : -2}deg) scale(${lerp(0.62, 1, clamp(p, 0, 1.1))})`;
    card.current!.style.opacity = String(s.bread === "card" ? (going ? norm(p, 0.1, 0.6) : 1) : 0);
    const text = VERDICT(s.done);
    if (s.bread === "card" && word.current!.textContent !== text) word.current!.textContent = text;
  });
  const shown = () => (stage.sim.bread === "card" ? stage.sim.card.x : 0);
  return (
    <Phone stage={stage} up={() => stage.sim.tray.sheet.x} app={CRUMB} value={() => 340} over={<FingerDot stage={stage} />}>
      <Photo stage={stage} model="toaster" table="#ffffff" />
      <div ref={card} className={`${CARD} flex h-[120px] w-[260px] items-center rounded-[22px] [mask:radial-gradient(circle_9px_at_86px_0,#0000_98%,#000)_top/100%_51%_no-repeat,radial-gradient(circle_9px_at_86px_100%,#0000_98%,#000)_bottom/100%_51%_no-repeat]`}>
        <Foil stage={stage} w={260} h={120} dim={0.6} read={() => ({ off: shown() < 0.02, t: stage.sim.t, form: norm(stage.sim.card.x, 0.2, 1), shine: stage.sim.shine.x, tint: "#ffb54a", flare: "#ff4f2e" })} />
        <p className="relative w-[86px] shrink-0 text-center text-[38px] font-semibold tracking-[-0.04em]">$8</p>
        <div className="relative h-full border-l-2 border-dashed border-white/40" />
        <div className="relative px-[16px] [text-shadow:0_0_14px_rgba(44,12,0,.9),0_1px_3px_rgba(44,12,0,.55)]">
          <p className="text-[18px] font-semibold leading-tight tracking-snug">off breakfast</p>
          <p className="pt-[4px] text-[14px] font-medium leading-tight"><span ref={word}>Golden</span></p>
        </div>
      </div>
      <button type="button" aria-label="Hold the lever down to make toast" data-sound="none" tabIndex={-1} className="absolute left-[222px] top-[116px] h-[84px] w-[66px] cursor-grab touch-none rounded-2xl active:cursor-grabbing" {...drag} />
      <Words stage={stage} p={shown} before={["Breakfast is on us", "Hold it until it’s golden"]} after={["$8 off breakfast", "Good until eleven"]} />
      <Cta stage={stage} label="Hold to make toast" before="Hold to toast" after="Enjoy" p={shown} push={() => stage.sim.tray.push.x} lit={() => stage.sim.bread === "in"} fill={["linear-gradient(90deg,#c0531d,#f08a2c)", () => (stage.sim.done - 0.1) / 1.15]} {...useDrag(stage, { down, up })} {...keyPress(stage, down, up)} />
    </Phone>
  );
}

export const toaster: Piece<ToasterSim> = {
  id: "toaster",
  room: ROOM,
  crop: CROP,
  verbs: ["pull", "release", "present", "hold", "cancel"],
  duration: 8.9,
  marks: [[0.05, "Sheet"], [1.45, "Hold"], [3.5, "Pop"], [4, "Card"], [8.2, "Away"]],
  tracks: [
    { label: "Lever", read: (s) => s.lever.x, show: pct },
    { label: "Heat", read: (s) => s.heat.x, show: pct },
    { label: "Toast", read: (s) => Math.max(0, s.bread === "card" ? 1.15 : s.rise) * UNIT, show: px },
    { label: "Squash", read: (s) => s.body.scale, show: pct },
  ],
  poster: 5.2,
  create: (v) => new ToasterSim(v),
  demo(d, s) {
    d.at(0.02, () => { s.present(true); s.finger.at(300, 260); });
    d.at(0.95, () => { s.finger.show(true); s.finger.to(196, 342); });
    d.at(1.45, () => { s.finger.press(true); s.hold(true); });
    d.at(3.5, () => { s.finger.press(false); s.hold(false); });
    d.at(3.7, () => s.finger.show(false));
    d.at(8.2, () => s.present(false));
  },
  View: ToasterView,
};

/* Sprout */

const SOIL = 0.68;
const CLOUD = 1.95;

class SproutSim implements ClaySim {
  finger = new Finger(300, 190);
  cue?: (name: string) => void;
  t = 0;
  raining = false;
  water = 0;
  wet = new Spring(0);
  grown = new Spring(0);
  bend = new Spring(0);
  leaves = [new Spring(0), new Spring(0)];
  bloom = new Spring(0);
  body = new Body();
  tray = new Tray(this.body);
  cloud = new Spring(0);
  drops = [-1, -1, -1];
  speed = [0, 0, 0];
  awake = 0;
  open = new Spring(0);
  happy = false;
  card = new Spring(0);
  days = new Tween(6);
  /** What the app says, which doesn't go back to sleep when the plant does. */
  streak = new Tween(6);
  shine = new Tween(0);
  private next = 0;
  private later = new Later();
  get busy() {
    return this.later.any;
  }
  constructor(public v: Values) {}

  rain(on: boolean) {
    if (on && this.happy) return;
    this.raining = on;
    this.cloud.target = on ? 1 : 0;
  }
  present(on: boolean) {
    this.tray.show(on);
    if (on && !this.happy) this.streak.jump(6);
  }
  hold(on: boolean) {
    this.tray.press(on);
    this.rain(on);
  }
  cancel() {
    this.hold(false);
    this.tray.show(true);
  }

  private flower() {
    this.happy = true;
    this.rain(false);
    this.bloom.target = 1;
    this.body.hit(2.2);
    this.bend.v += 2.6;
    this.cue?.("pop");
    this.later.in(0.35, () => {
      this.card.target = 1;
      this.cue?.("cheer");
    });
    this.later.in(0.75, () => {
      this.days.go(7, 0.5);
      this.streak.go(7, 0.5);
    });
    this.later.in(1.5, () => {
      this.shine.jump(0);
      this.shine.go(1, 0.8);
    });
    this.later.in(4, () => (this.card.target = 0));
    this.later.in(4.2, () => {
      this.happy = false;
      this.bloom.target = 0;
      this.leaves.forEach((l) => (l.target = 0));
      this.water = this.awake = 0;
      this.days.jump(6);
    });
  }

  step(dt: number) {
    const { v } = this;
    this.finger.step(dt);
    this.t += dt;
    this.later.step(dt);
    this.tray.step(dt);

    this.cloud.step(dt, 0.45, 0.68);
    if (this.raining && this.cloud.x > 0.7 && (this.next -= dt) <= 0) {
      const i = this.drops.findIndex((y) => y < 0);
      if (i >= 0) {
        this.drops[i] = CLOUD - 0.24;
        this.speed[i] = 1.2;
        this.next = 0.12;
      }
    }
    this.drops.forEach((y, i) => {
      if (y < 0) return;
      this.speed[i] += GRAVITY * 0.75 * dt;
      this.drops[i] = y - this.speed[i] * dt;
      if (this.drops[i] > SOIL && !motion.reduced) return;
      this.drops[i] = -1;
      this.cue?.("drop");
      this.body.hit(0.35);
      this.bend.v += i === 1 ? 0.16 : -0.14;
      this.awake = 1;
      this.water = Math.min(1, this.water + 0.12 / v.thirst);
      if (this.water >= 1 && !this.happy) this.flower();
    });

    this.grown.target = this.water;
    this.grown.step(dt, 0.42, 0.62);
    this.leaves.forEach((l, i) => {
      const due = this.grown.x > 0.34 + (i * v.gap) / 1000;
      if (due && !l.target && this.water > 0) {
        l.target = 1;
        this.bend.v += i ? -0.9 : 0.9;
        this.cue?.("leaf");
      }
      l.step(dt, v.response, v.damping);
    });
    this.bloom.step(dt, v.response * 1.15, v.damping);
    this.bend.target = motion.reduced ? 0 : Math.sin(this.t * 1.5) * 0.05;
    this.bend.step(dt, 0.7, 0.22);
    this.wet.target = this.water > 0 ? 1 : 0;
    this.wet.step(dt, 1.2, 1);
    this.open.target = this.awake;
    this.open.step(dt, 0.2, 0.8);
    this.body.step(dt, 0.3, 0.35);
    this.card.step(dt, 0.55, 0.74);
    this.days.step(dt);
    this.streak.step(dt);
    this.shine.step(dt);
  }

  pose(u: Float32Array) {
    const asleep = 1 - this.open.x;
    const breath = motion.reduced ? 0 : Math.sin(this.t * lerp(2.6, 1.6, asleep)) * lerp(0.007, 0.018, asleep);
    const c = clamp(this.cloud.x, 0, 1.2);
    const [r, g, b] = light(this.v.petals);
    u.set([
      this.body.scale + breath, this.body.y, this.open.x * blink(this.t), this.happy ? 1 : 0, clamp(this.grown.x, 0, 1.2), this.bend.x,
      Math.max(0, this.leaves[0].x), Math.max(0, this.leaves[1].x), Math.max(0, this.bloom.x),
      lerp(0.9, 0, this.cloud.x), CLOUD + lerp(0.5, 0, this.cloud.x) + Math.sin(this.t * 2) * 0.02, c, 1 + Math.sin(this.t * 16) * 0.025 * (this.raining ? 1 : 0),
      ...this.drops, r, g, b, Math.cos(0.12), -Math.sin(0.12), this.wet.x,
    ], 6);
  }
}

function SproutView({ stage }: { stage: Stage<SproutSim> }) {
  const card = useRef<HTMLDivElement>(null);
  const plant = useRef<HTMLDivElement>(null);
  const dots = useRef<(HTMLSpanElement | null)[]>([]);
  const drag = useDrag(stage, { down: () => stage.sim.rain(true), up: () => stage.sim.rain(false) });
  const down = () => stage.sim.hold(true), up = () => stage.sim.hold(false);
  useFrame(stage, () => {
    const s = stage.sim;
    const p = s.card.x;
    plant.current!.style.transform = `translateX(${p * -84}px)`;
    card.current!.style.transform = `translate(${lerp(240, 166, p)}px, 30px) rotate(${lerp(10, 2, p)}deg) scale(${lerp(0.8, 1, p)})`;
    card.current!.style.opacity = String(norm(p, 0.08, 0.5));
    dots.current.forEach((el, i) => {
      if (!el) return;
      const full = i < 6 ? norm(p, 0.4 + i * 0.07, 0.55 + i * 0.07) : norm(s.days.x, 6.2, 7);
      el.style.transform = `scale(${full})`;
    });
  });
  return (
    <Phone stage={stage} up={() => stage.sim.tray.sheet.x} app={FERN} value={() => stage.sim.streak.x} over={<FingerDot stage={stage} />}>
      <div ref={plant} className="absolute h-[240px] w-[360px]"><Photo stage={stage} model="sprout" table="#ffffff" /></div>
      <div ref={card} className={`${CARD} h-[168px] w-[164px] origin-left rounded-[24px] p-[16px]`}>
        <Foil stage={stage} w={164} h={168} dim={0.5} read={() => ({ off: stage.sim.card.x < 0.02, t: stage.sim.t, form: norm(stage.sim.card.x, 0.2, 1), shine: stage.sim.shine.x, tint: "#58c77c", flare: "#ffd24a" })} />
        <p className="relative text-[14px] font-medium">Watered</p>
        <p className="relative flex items-center gap-[7px] pt-[4px] text-[32px] font-semibold leading-none tracking-[-0.04em]"><Roll stage={stage} read={() => stage.sim.days.x} places={1} /> days</p>
        <div className="absolute inset-x-[16px] bottom-[16px] flex justify-between">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <span key={i} className="flex flex-col items-center gap-[5px] text-[12px] font-medium">
              {d}
              <span className="relative size-[14px] rounded-full bg-black/30">
                <span ref={(el) => { dots.current[i] = el; }} className={`absolute inset-0 rounded-full ${i === 6 ? "bg-[#ff8fb0]" : "bg-white"}`} />
              </span>
            </span>
          ))}
        </div>
      </div>
      <button type="button" aria-label="Hold to water the plant" data-sound="none" tabIndex={-1} className="absolute left-[96px] top-[-10px] h-[230px] w-[168px] cursor-pointer touch-none rounded-[40px]" {...drag} />
      <Words stage={stage} p={() => stage.sim.card.x} before={["It’s been a week", "Somebody is thirsty"]} after={["Seven days in a row", "Look what you did"]} />
      <Cta stage={stage} label="Hold to water the plant" before="Hold to water" after="Watered" p={() => stage.sim.card.x} push={() => stage.sim.tray.push.x} lit={() => !stage.sim.happy} fill={["linear-gradient(90deg,#2f7fd6,#5fb4ff)", () => stage.sim.water]} {...useDrag(stage, { down, up })} {...keyPress(stage, down, up)} />
    </Phone>
  );
}

export const sprout: Piece<SproutSim> = {
  id: "sprout",
  room: ROOM,
  crop: CROP,
  verbs: ["rain", "present", "hold", "cancel"],
  duration: 9.8,
  marks: [[0.05, "Sheet"], [1.4, "Hold"], [2, "Grow"], [4.15, "Bloom"], [4.7, "Card"], [9.1, "Away"]],
  tracks: [
    { label: "Grown", read: (s) => s.grown.x, show: pct },
    { label: "Leaf", read: (s) => s.leaves[0].x, show: pct },
    { label: "Bloom", read: (s) => s.bloom.x, show: pct },
    { label: "Sway", read: (s) => s.bend.x * UNIT, show: px },
  ],
  poster: 6.6,
  create: (v) => new SproutSim(v),
  demo(d, s) {
    d.at(0.02, () => { s.present(true); s.finger.at(300, 260); });
    d.at(0.95, () => { s.finger.show(true); s.finger.to(196, 342); });
    d.at(1.4, () => { s.finger.press(true); s.hold(true); });
    d.at(4.3, () => { s.finger.press(false); s.finger.show(false); s.hold(false); });
    d.at(9.1, () => s.present(false));
  },
  View: SproutView,
};
