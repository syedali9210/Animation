"use client";
import { useRef } from "react";
import { POSE } from "@/clay";
import { drawShader, sharpness } from "@/engine/gl";
import { useFrame } from "@/engine/hooks";
import { clamp, easeInOut, lerp } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { fit, light } from "./claykit";
import { Box, Finger, FingerDot, H, W, pct, px, useDrag } from "./kit";

/* Mercury */

/** The picture is this wide and this tall, in points, around the middle of the piece. */
const POOL = 340;
const ICONS = ["Play", "Pause", "Love", "Favorite"];

class MercurySim implements Sim {
  finger = new Finger(250, 200);
  cue?: (name: string) => void;
  t = 0;
  at = 0;
  icons = ICONS.map((_, i) => new Spring(i ? 0 : 1));
  drops = Array.from({ length: 6 }, () => ({ x: new Spring(0), y: new Spring(0) }));
  /** The drop on the end of your finger. */
  px = new Spring(0);
  py = new Spring(0);
  held = false;
  loose = false;
  wobble = new Spring(0);
  touch = { x: 0, y: 0, age: 9, hard: 0 };
  constructor(public v: Values) {}

  /** Become the next icon. */
  pour(x: number, y: number) {
    this.at = (this.at + 1) % ICONS.length;
    this.icons.forEach((s, i) => (s.target = i === this.at ? 1 : 0));
    const n = Math.round(this.v.drops);
    this.drops.forEach((d, i) => {
      if (i >= n || motion.reduced) return;
      const a = (i / n) * Math.PI * 2 + this.at * 0.9 + 0.4;
      d.x.v += Math.cos(a) * (13 + (i % 3) * 3);
      d.y.v += Math.sin(a) * (13 + ((i + 1) % 3) * 3);
    });
    this.wobble.v += 9;
    this.hit(x, y, 0.5);
    this.cue?.("pour");
  }
  hit(x: number, y: number, hard: number) {
    this.touch = { x, y, age: 0, hard };
  }
  press(x: number, y: number) {
    this.held = true;
    this.hit(x, y, 0.22);
  }
  /** Draw some of it out, to a point measured from the middle in units, y up. */
  pull(x: number, y: number) {
    this.px.target = x;
    this.py.target = y;
  }
  release() {
    this.held = false;
    this.px.target = this.py.target = 0;
  }
  cancel() {
    this.release();
  }
  get busy() {
    return this.held;
  }
  get stretch() {
    return Math.hypot(this.px.x, this.py.x);
  }
  get melted() {
    const w = this.icons.map((s) => clamp(s.x, 0, 1));
    return clamp(w.reduce((n, x) => n + x * (1 - x), 0) * 1.9, 0, 0.94);
  }

  step(dt: number) {
    this.finger.step(dt);
    if (!motion.reduced) this.t += dt;
    const { response, damping } = this.v;
    this.icons.forEach((s) => s.step(dt, response, Math.max(damping, 0.5)));
    this.drops.forEach((d, i) => {
      d.x.step(dt, response * (0.9 + i * 0.05), 0.5);
      d.y.step(dt, response * (0.9 + i * 0.05), 0.5);
    });
    const follow = this.held ? 0.14 : response * 0.8;
    this.px.step(dt, follow, this.held ? 1 : damping);
    this.py.step(dt, follow, this.held ? 1 : damping);
    this.wobble.step(dt, 0.6, 0.28);
    this.touch.age += dt;
    const far = this.stretch;
    if (!this.loose && far > this.v.reach / 100) {
      this.loose = true;
      this.wobble.v += 8;
      this.cue?.("snapoff");
    } else if (this.loose && far < 0.5) {
      this.loose = false;
      this.hit(this.px.x, this.py.x, 0.6);
      this.wobble.v += 10;
      this.cue?.("merge");
    }
  }

  pose(u: Float32Array, pixel: number) {
    const { v } = this;
    const total = this.icons.reduce((n, s) => n + s.x, 0) || 1;
    const far = this.stretch, limit = v.reach / 100;
    const neck = this.loose ? 0 : 0.2 * clamp(1.06 - far / limit, 0, 1) * clamp(far * 4, 0, 1);
    u.set([this.t, pixel, ...this.icons.map((s) => s.x / total), this.melted]);
    u.set([this.px.x, this.py.x, far < 0.02 ? 0 : lerp(0.1, 0.23, clamp(far * 1.4, 0, 1)), neck, this.wobble.x], 7);
    u.set([this.touch.x, this.touch.y, this.touch.age, this.touch.hard * Math.exp(-this.touch.age * 2.6), v.rainbow], 12);
    u[19] = v.goo;
    this.drops.forEach((d, i) => {
      const out = Math.hypot(d.x.x, d.y.x);
      u.set([d.x.x, d.y.x, out < 0.03 ? 0 : 0.085 + (i % 3) * 0.025], 20 + i * 3);
    });
    u.set(light(v.tint), 38);
    u[41] = POOL / 200;
  }
}

/* It's turned a little by wherever the pointer is. */
const eye = { x: 0, y: 0 };
if (typeof window !== "undefined")
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") Object.assign(eye, { x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 });
  }, { passive: true });

const unit = (x: number, y: number) => [(x - W / 2) / 100, (H / 2 - y) / 100] as const;

function MercuryView({ stage }: { stage: Stage<MercurySim> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const all = useRef<HTMLDivElement>(null);
  const u = useRef(new Float32Array(POSE));
  const lean = useRef({ x: 0, y: 0 });
  const from = useRef<readonly [number, number]>([0, 0]);
  const drawn = useRef(false);
  const drag = useDrag(stage, {
    down: (x, y) => {
      from.current = [x, y];
      drawn.current = false;
      stage.sim.press(...unit(x, y));
    },
    move: (x, y) => {
      drawn.current ||= Math.hypot(x - from.current[0], y - from.current[1]) > 8;
      if (drawn.current) stage.sim.pull(...unit(x, y));
    },
    up: (x, y) => {
      stage.sim.release();
      if (!drawn.current) stage.sim.pour(...unit(x, y));
    },
  });
  useFrame(stage, () => {
    const l = lean.current;
    if (!motion.reduced) {
      l.x += (eye.x * 0.5 - l.x) * 0.08;
      l.y += (eye.y * -0.4 - l.y) * 0.08;
    }
    stage.look = { yaw: l.x, pitch: l.y };
    all.current!.classList.toggle("handed-over", stage.outside);
    button.current!.setAttribute("aria-label", `${ICONS[stage.sim.at]}. Press to change it, or pull some off.`);
    if (stage.outside) return;
    const k = fit(ref.current!, POOL, POOL, stage.zoom, undefined, sharpness());
    const p = u.current;
    stage.sim.pose(p, 0.01 / k);
    p.set([l.x, l.y], 17);
    drawShader("mercury", ref.current!, 0, { u: p });
  });
  return (
    <Box>
      <div ref={all} className="absolute inset-0">
        <canvas ref={ref} aria-hidden className="pointer-events-none absolute" style={{ width: POOL, height: POOL, left: (W - POOL) / 2, top: (H - POOL) / 2 }} />
        <button
          ref={button}
          type="button"
          aria-label={`${ICONS[0]}. Press to change it, or pull some off.`}
          data-sound="none"
          className="piece-focus absolute left-[100px] top-[40px] size-[160px] touch-none rounded-full"
          {...drag}
          onKeyDown={(e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            if (e.repeat) return;
            stage.takeOver();
            stage.sim.pour(0, 0);
          }}
        />
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const mercury: Piece<MercurySim> = {
  id: "mercury",
  duration: 8.4,
  marks: [[0.5, "Tap"], [1.9, "Tap"], [3.3, "Pull"], [4.75, "Let go"], [6, "Tap"], [7.2, "Tap"]],
  tracks: [
    { label: "Melted", read: (s) => s.melted, show: pct },
    { label: "Pulled out", read: (s) => s.stretch * 100, show: px },
    { label: "Wobble", read: (s) => s.wobble.x, show: pct },
  ],
  poster: 0.3,
  tall: 252,
  verbs: ["pour", "press", "pull", "release"],
  create: (v) => new MercurySim(v),
  demo(d, s) {
    const tap = (t: number, x: number, y: number) => {
      d.at(t - 0.45, () => { s.finger.to(x, y); s.finger.show(true); });
      d.at(t - 0.08, () => { s.finger.press(true); s.press(...unit(x, y)); });
      d.at(t, () => { s.finger.press(false); s.release(); s.pour(...unit(x, y)); });
      d.at(t + 0.45, () => s.finger.show(false));
    };
    tap(0.5, 190, 130);
    tap(1.9, 168, 112);
    d.at(2.95, () => { s.finger.to(196, 112); s.finger.show(true); });
    d.at(3.25, () => { s.finger.press(true); s.press(...unit(196, 112)); });
    d.during(3.3, 4.35, (p) => {
      const e = easeInOut(p);
      const x = lerp(196, 300, e), y = lerp(112, 44, e);
      s.finger.at(x, y);
      if (p < 1) s.pull(...unit(x, y));
    });
    d.at(4.75, () => { s.finger.press(false); s.finger.show(false); s.release(); });
    tap(6, 186, 124);
    tap(7.2, 176, 118);
  },
  View: MercuryView,
};
