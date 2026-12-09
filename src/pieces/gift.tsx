"use client";
import { useRef } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, hash, lerp, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Piece, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { Body, Foil, Later, leaning, light, Photo, PITCH, Roll, type ClaySim } from "./claykit";
import { Finger, FingerDot, keyPress, pct, px, useDrag } from "./kit";
import { CROP, Cta, Phone, POCKET, ROOM, Words } from "./phone";

/** From in front, and from right above. */
const FRONT = 0.4, ABOVE = 1.4;
/** A corner toward you. */
const TURN = 0.6;
/** Points to one unit of clay, and where the camera is pointed. */
const ZOOM = 1.16, MIDDLE = [180, 124] as const;
/** Where it comes in from, and how fast. */
const FAR = -3.4, SPEED = 5.6, BRAKE = 3.5;
/** Where each balloon hangs: across, up, and how it's leaning. */
const HANG = [[-0.66, 0.1, 0.14], [-0.02, 0.17, -0.05], [0.62, 0.1, -0.12]] as const;
/** On the card, where the money ends up. */
const BALANCE = [112, 166] as const;

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; hue: number; foil: boolean; spin: number }
const HUES = ["#ffffff", "#ffd9a0", "#ff8a4c", "#c8b8ff", "#ff5f8f"];

class GiftSim implements ClaySim {
  finger = new Finger(290, 250);
  cue?: (name: string) => void;
  t = 0;
  sheet = new Spring(0);
  push = new Spring(0);
  /** Nothing's here, it's on its way, it's waiting for you, or it's been opened. */
  at: "away" | "coming" | "here" | "opened" = "away";
  paid = false;
  x = FAR;
  vx = 0;
  tip = 0;
  vtip = 0;
  body = new Body();
  sway = new Spring(0);
  pitch = new Spring(FRONT);
  turn = new Spring(TURN);
  tied = new Spring(1);
  fly = new Tween(0);
  glow = new Spring(0);
  clear = new Tween(0);
  air = [new Spring(0), new Spring(0), new Spring(0)];
  rise = new Spring(0);
  up = new Spring(0);
  card = new Spring(0);
  form = new Tween(0);
  shine = new Tween(0);
  money = new Tween(120);
  purse = new Tween(120);
  words = new Spring(0);
  sparks: Spark[] = [];
  private seed = 0;
  private bored = 0;
  private rattle = 0;
  private later = new Later();
  get busy() {
    return this.later.any;
  }
  constructor(public v: Values) {
    this.body.landed = () => this.cue?.("thud");
  }

  /** From the top, whatever was going on. */
  begin() {
    this.later = new Later();
    const open = this.sheet.x > 0.3;
    this.sheet.target = 0;
    this.later.in(open ? 0.6 : 0.1, () => this.arrive());
  }
  private arrive() {
    this.at = "away";
    this.paid = false;
    if (this.money.target > 900) this.money.jump(120);
    this.money.jump(this.money.target);
    this.purse.jump(this.money.x);
    this.x = FAR;
    this.vx = this.tip = this.vtip = this.bored = this.rattle = 0;
    this.body.y = this.body.vy = 0;
    this.body.squash.jump(1);
    this.pitch.jump(FRONT);
    this.turn.jump(TURN);
    this.tied.jump(1);
    this.fly.jump(0);
    this.glow.jump(0);
    this.clear.jump(0);
    this.card.jump(0);
    this.form.jump(0);
    this.shine.jump(0);
    this.words.jump(0);
    this.air.forEach((a) => a.jump(0));
    this.sparks = [];
    this.sheet.target = 1;
    this.cue?.("open");
    this.later.in(0.28, () => {
      this.at = "coming";
      this.vx = SPEED;
      this.cue?.("slide");
    });
  }

  /** Down on the button, and up again. */
  press(on: boolean) {
    this.push.target = on ? 1 : 0;
    if (this.at !== "here") return;
    // It can tell what's about to happen.
    this.body.squash.target = on ? 0.84 : 1;
    if (on) this.sway.v += 2;
  }
  go() {
    if (this.at === "here") this.open();
    else if (this.paid) this.leave();
  }
  poke() {
    if (this.at !== "here") return;
    this.body.jump(1.5);
    this.sway.v += 4;
    this.rattle = 0.5;
    this.bored = 0;
    this.cue?.("hop");
  }
  cancel() {
    this.press(false);
  }

  private open() {
    this.at = "opened";
    this.rattle = 0;
    this.body.jump(2.1);
    this.sway.v += 3;
    this.pitch.target = ABOVE;
    this.turn.target = 0;
    this.cue?.("hop");
    const lid = this.v.beat / 1000;
    this.later.in(lid * 0.6, () => (this.tied.target = 0));
    this.later.in(lid, () => {
      this.fly.go(1, 0.75, (p) => p * p * (2 - p));
      this.glow.target = 1;
      this.body.hit(1.6);
      this.cue?.("pop");
    });
    this.air.forEach((a, i) => this.later.in(lid + 0.2 + i * 0.085, () => {
      a.target = this.rise.target = 1;
      if (!i) this.cue?.("puff");
    }));
    this.rise.jump(0);
    this.up.jump(0);
    this.later.in(lid + 1.05, () => {
      this.clear.go(1, 0.45);
      this.card.target = 1;
      this.form.go(1, 1.1);
      this.up.target = 1;
      this.cue?.("glint");
    });
    this.air.forEach((a, i) => {
      const when = lid + 2.1 + i * 0.16;
      // A breath too much, and then it's gone.
      this.later.in(when - 0.09, () => (a.v += 5));
      this.later.in(when, () => this.burst(i));
    });
    this.later.in(lid + 2.7, () => {
      this.money.go(this.money.target + 50, 0.95);
      this.words.target = 1;
    });
    this.later.in(lid + 3.5, () => {
      this.paid = true;
      this.shine.jump(0);
      this.shine.go(1, 1);
      this.cue?.("cheer");
    });
  }

  /** Where a balloon is, in the piece's own points. */
  place(i: number) {
    const [hx, hy] = HANG[i];
    const out = clamp(this.air[i].x, 0, 1);
    const bob = motion.reduced ? 0 : Math.sin(this.t * 2.1 + i * 1.3) * 0.02;
    return { x: lerp(0, hx, out) + this.up.x * 0.3, y: lerp(-0.12, hy, out) + bob + this.up.x * 0.36, lean: HANG[i][2] + Math.sin(this.t * 1.7 + i * 2) * 0.025 + (1 - out) * (i - 1) * 0.6 };
  }
  private burst(i: number) {
    const at = this.place(i);
    const k = 100 * ZOOM * this.big * 1.1;
    const x = MIDDLE[0] + at.x * k, y = MIDDLE[1] - at.y * k;
    this.air[i].jump(0);
    this.cue?.("burst");
    if (motion.reduced) return;
    for (let n = 0; n < this.v.sparks; n++) {
      const s = this.seed++;
      const a = hash(s) * Math.PI * 2, fast = 90 + hash(s + 0.3) * 330;
      this.sparks.push({
        x: x + Math.cos(a) * 18, y: y + Math.sin(a) * 26, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast,
        age: 0, life: 0.75 + hash(s + 0.7) * 0.75, size: 1.6 + hash(s + 0.2) * 3.4, hue: Math.floor(hash(s + 0.5) * HUES.length), foil: hash(s + 0.9) < 0.3, spin: hash(s + 0.4) * 14 - 7,
      });
    }
  }
  private leave() {
    this.paid = false;
    this.sheet.target = 0;
    this.cue?.("shut");
    this.later.in(0.42, () => {
      this.purse.go(this.money.target, 0.9);
      this.cue?.("coin");
    });
    this.later.in(1.9, () => this.arrive());
  }

  get big() {
    return lerp(0.94, 0.78, this.up.x);
  }

  step(dt: number) {
    const { v } = this;
    this.t += dt;
    this.finger.step(dt);
    this.later.step(dt);
    this.sheet.step(dt, v.response, v.damping);
    this.push.step(dt, 0.18, 0.9);

    // It skids, the front edge catches, and everything it had left goes into tipping over.
    if (this.at === "coming" && this.vx > 0) {
      this.vx -= BRAKE * dt;
      this.x += this.vx * dt;
      this.sway.target = -0.34;
      if (this.x >= 0 || motion.reduced) {
        this.vtip = motion.reduced ? 0 : Math.sqrt(2 * 7.5 * (v.tip / 57.3));
        this.sway.target = 0;
        this.sway.v += 5;
        this.x = this.vx = 0;
        this.cue?.("tap");
        if (!this.vtip) this.at = "here";
      }
    }
    if (this.tip > 0 || this.vtip > 0) {
      this.vtip -= 7.5 * dt;
      this.tip += this.vtip * dt;
      if (this.tip <= 0) {
        const hit = -this.vtip;
        this.tip = 0;
        this.vtip = hit > 0.75 ? hit * 0.26 : 0;
        if (hit > 0.75) {
          this.body.hit(hit * 0.85);
          this.sway.v -= hit * 2.4;
          this.cue?.("thud");
        }
        if (!this.vtip && this.at === "coming") this.at = "here";
      }
    }

    // Left alone, it can't keep still.
    if (this.at === "here" && this.push.target === 0) {
      this.bored += dt;
      if (this.bored > 1.25) {
        this.bored = -0.6;
        this.rattle = motion.reduced ? 0 : 0.5;
        this.sway.v += 2.5;
      }
    }
    this.rattle = Math.max(0, this.rattle - dt);

    this.body.step(dt, 0.32, 0.36);
    this.sway.step(dt, 0.4, 0.2);
    this.pitch.step(dt, v.camera, 0.86);
    this.turn.step(dt, v.camera, 0.8);
    this.tied.step(dt, 0.34, 0.8);
    this.fly.step(dt);
    this.glow.step(dt, 0.4, 1);
    this.clear.step(dt);
    this.air.forEach((a) => a.step(dt, 0.5, 0.46));
    this.rise.step(dt, 0.75, 0.74);
    this.up.step(dt, 0.6, 0.8);
    this.card.step(dt, v.response * 1.2, v.damping);
    this.form.step(dt);
    this.shine.step(dt);
    this.money.step(dt);
    this.purse.step(dt);
    this.words.step(dt, 0.5, 1);

    this.sparks = this.sparks.filter((s) => {
      s.age += dt;
      const drag = Math.exp(-3.4 * dt);
      s.vx *= drag;
      s.vy *= drag;
      // Once they've slowed down they go where the money goes.
      const pull = norm(s.age, 0.22, 0.7) * 26;
      s.vx += (BALANCE[0] - s.x) * pull * dt * (s.foil ? 0.1 : 1);
      s.vy += ((BALANCE[1] - s.y) * pull * (s.foil ? 0.1 : 1) + (s.foil ? 260 : 0)) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      return s.age < s.life;
    });
  }

  /** The camera leans a little with the pointer, wherever it's been put. */
  private look(u: Float32Array) {
    u[1] = this.pitch.x + (u[1] - PITCH);
    u[0] *= 1 - 0.6 * norm(this.pitch.x, FRONT, ABOVE);
    const paper = light(this.v.paper), silk = light(this.v.ribbon);
    u.set([...paper, ...silk], 20);
  }
  pose(u: Float32Array) {
    this.look(u);
    const breath = motion.reduced ? 0 : Math.sin(this.t * 2.6) * 0.006;
    const shake = this.rattle ? Math.sin(this.rattle * 48) * 0.055 * (this.rattle / 0.5) : 0;
    const f = this.fly.x;
    u.set([this.x, this.body.y, this.body.scale + breath, Math.cos(this.turn.x), Math.sin(this.turn.x), this.tip + shake, this.sway.x, clamp(this.tied.x, 0, 1)], 6);
    u.set([f ** 1.1 * 3.5 + Math.abs(shake) * 0.5, f ** 1.5 * 2.5, -1.5 * f, 0.5 * f, f > 0 ? 1 : 0, this.glow.x], 14);
    u[26] = 0.3 * f;
    u[39] = this.at === "coming" ? this.vx * 0.045 : 0;
    u[41] = 1;
    u[42] = 1;
  }
  poseBalloons(u: Float32Array) {
    this.look(u);
    u[8] = u[9] = u[18] = 1;
    this.air.forEach((a, i) => {
      const { x, y, lean } = this.place(i);
      u.set([x * this.big, y * this.big, lean, clamp(a.x, 0, 1.4)], 27 + i * 4);
    });
    u[40] = lerp(-0.1, 1, this.rise.x);
    u[41] = 2;
    u[42] = this.big;
  }
}

/** Four points and a twinkle. */
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, k = i % 2 ? r * 0.3 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.fill();
}

function Sparks({ stage }: { stage: Stage<GiftSim> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const was = useRef(0);
  useFrame(stage, () => {
    const { sparks } = stage.sim;
    const el = ref.current!;
    if (!sparks.length && !was.current) return;
    was.current = sparks.length;
    const k = stage.zoom * Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(360 * k), h = Math.round(300 * k);
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    const c = el.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(k, 0, 0, k, 0, 38 * k);
    for (const s of sparks) {
      const p = s.age / s.life;
      c.globalAlpha = norm(p, 1, 0.7);
      c.fillStyle = HUES[s.hue];
      if (s.foil) {
        c.save();
        c.translate(s.x, s.y);
        c.rotate(s.age * s.spin);
        c.scale(1, Math.abs(Math.cos(s.age * 9 + s.spin)) + 0.1);
        c.fillRect(-s.size * 0.9, -s.size * 0.6, s.size * 1.8, s.size * 1.2);
        c.restore();
      } else star(c, s.x, s.y, s.size * (1 - 0.5 * p) * (0.75 + 0.25 * Math.sin(s.age * 26 + s.spin)));
    }
  });
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute left-0 top-[-38px] h-[300px] w-[360px]" />;
}

function FoilCard({ stage }: { stage: Stage<GiftSim> }) {
  const card = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const s = stage.sim, el = card.current!;
    const p = s.card.x;
    el.style.visibility = p < 0.01 ? "hidden" : "";
    if (p < 0.01) return;
    const { lean, nod } = leaning(stage, s.t);
    el.style.opacity = String(norm(p, 0, 0.45));
    el.style.filter = p < 0.97 ? `blur(${(1 - clamp(p, 0, 1)) * 14}px)` : "";
    el.style.transform = `perspective(760px) rotateX(${lerp(-34, 0, p) + nod * 40}deg) rotateY(${lean * 46}deg) scale(${lerp(0.86, 1, p)})`;
    ink.current!.style.opacity = String(norm(s.form.x, 0.2, 0.75));
    const plus = norm(s.words.x, 0.2, 0.7);
    chip.current!.style.opacity = String(plus);
    chip.current!.style.transform = `translateY(${(1 - plus) * 6}px)`;
  });
  return (
    <div ref={card} className="absolute left-[36px] top-[18px] h-[178px] w-[288px] rounded-[26px] text-white shadow-[0_30px_44px_-22px_rgba(32,18,96,.65),0_8px_18px_-8px_rgba(32,18,96,.35)] will-change-transform">
      <Foil stage={stage} w={288} h={178} read={() => ({ off: stage.sim.card.x < 0.01, t: stage.sim.t, form: stage.sim.form.x, shine: stage.sim.shine.x, tint: stage.sim.v.paper, flare: stage.sim.v.ribbon })} />
      <div className="absolute inset-0 rounded-[26px] shadow-[inset_0_1px_0_rgba(255,255,255,.5),inset_0_0_0_1px_rgba(255,255,255,.16)]" />
      <div ref={ink} className="absolute inset-0">
        <p className="absolute left-[20px] top-[16px] flex items-center gap-[7px] text-[16px] font-semibold tracking-snug">
          <svg aria-hidden viewBox="0 0 20 20" className="size-[19px]"><path d="M3 6.5A3.5 3.5 0 0 1 6.5 3h7A3.5 3.5 0 0 1 17 6.5v7a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 3 13.5ZM6.2 7.8a3.8 3.8 0 0 0 7.6 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
          Pocket
        </p>
        <p className="absolute bottom-[46px] left-[20px] flex items-center text-[42px] font-semibold leading-none tracking-[-0.04em]">$<Roll stage={stage} read={() => stage.sim.money.x} /></p>
        <p className="absolute bottom-[18px] left-[20px] text-[14px] font-medium text-white/85">Balance <span ref={chip} className="ml-[6px] inline-block rounded-full bg-white/22 px-[8px] py-[1px] text-white">+$50</span></p>
      </div>
    </div>
  );
}

function GiftView({ stage }: { stage: Stage<GiftSim> }) {
  const box = useRef<HTMLCanvasElement>(null);
  const balloons = useRef<HTMLCanvasElement>(null);
  const halo = useRef<HTMLSpanElement>(null);
  const held = useRef(false);
  const drag = useDrag(stage, {
    down: () => { held.current = true; stage.sim.press(true); },
    up: (x, y) => {
      stage.sim.press(false);
      // Slide off it and you've changed your mind.
      if (held.current && x > 0 && x < 360 && y > 290 && y < 390) stage.sim.go();
      held.current = false;
    },
  });
  useFrame(stage, () => {
    const s = stage.sim;
    const gone = s.clear.x;
    box.current!.style.opacity = String(1 - gone);
    box.current!.style.filter = gone > 0 && gone < 1 ? `blur(${gone * 16}px)` : "";
    box.current!.style.transform = `scale(${1 - gone * 0.1})`;
    halo.current!.style.opacity = String(s.glow.x * (1 - gone) * 0.9);
  });
  return (
    <Phone stage={stage} up={() => stage.sim.sheet.x} app={POCKET} value={() => stage.sim.purse.x} over={<FingerDot stage={stage} />}>
      <span ref={halo} aria-hidden className="pointer-events-none absolute left-[20px] top-[-40px] size-[320px] rounded-full bg-[radial-gradient(closest-side,#ffd9a8,#ffc9b066_55%,transparent)] opacity-0" />
      <Photo stage={stage} model="gift" table="#ffffff" canvas={box} at={MIDDLE} zoom={ZOOM} off={() => stage.sim.clear.x >= 1 || stage.sim.sheet.x < 0.01} />
      <FoilCard stage={stage} />
      <Photo stage={stage} model="gift" table="#ffffff" canvas={balloons} at={MIDDLE} zoom={ZOOM} pose={(u) => stage.sim.poseBalloons(u)} off={() => stage.sim.air.every((a) => a.x < 0.03)} className="drop-shadow-[0_12px_10px_rgba(28,12,80,.2)]" />
      <Sparks stage={stage} />
      <button type="button" aria-label="Shake the present" tabIndex={-1} data-sound="none" onClick={() => { stage.takeOver(); stage.sim.poke(); }} className="absolute left-[90px] top-[10px] h-[210px] w-[180px] rounded-[40px]" />
      <Words stage={stage} p={() => stage.sim.words.x} before={["Maya sent you something", "It’s been rattling all morning"]} after={["$50 from Maya", "Happy birthday. Get the good cake."]} />
      <Cta
        stage={stage}
        label="Open the present, or put it away"
        before="Open it"
        after="Done"
        p={() => stage.sim.words.x}
        push={() => stage.sim.push.x}
        lit={() => stage.sim.at !== "opened" || stage.sim.words.target > 0}
        {...drag}
        {...keyPress(stage, () => stage.sim.press(true), () => { stage.sim.press(false); stage.sim.go(); })}
      />
    </Phone>
  );
}

export const gift: Piece<GiftSim> = {
  id: "gift",
  room: ROOM,
  crop: CROP,
  verbs: ["begin", "press", "go", "poke", "cancel"],
  duration: 11,
  marks: [[0.1, "Sheet"], [0.5, "Skid"], [1.25, "Tip"], [3.4, "Open"], [5, "Card"], [5.9, "Pop"], [8.9, "Done"]],
  tracks: [
    { label: "Sheet", read: (s) => s.sheet.x, show: pct },
    { label: "Box", read: (s) => s.x * 100, show: px },
    { label: "Tip", read: (s) => s.tip * 57.3, show: (n) => `${Math.round(n)}°` },
    { label: "Camera", read: (s) => s.pitch.x * 57.3, show: (n) => `${Math.round(n)}°` },
    { label: "Air", read: (s) => s.air[1].x, show: pct },
    { label: "Card", read: (s) => s.card.x, show: pct },
  ],
  poster: 2.2,
  create: (v) => new GiftSim(v),
  demo(d, s) {
    d.at(0.02, () => { s.begin(); s.finger.at(300, 300); s.finger.show(false); });
    d.at(2.55, () => { s.finger.show(true); s.finger.to(204, 346); });
    d.at(3.2, () => { s.finger.press(true); s.press(true); });
    d.at(3.4, () => { s.finger.press(false); s.press(false); s.go(); });
    d.at(3.7, () => s.finger.show(false));
    d.at(8.2, () => { s.finger.show(true); s.finger.to(186, 344); });
    d.at(8.75, () => { s.finger.press(true); s.press(true); });
    d.at(8.9, () => { s.finger.press(false); s.press(false); s.go(); });
    d.at(9.1, () => s.finger.show(false));
  },
  View: GiftView,
};
