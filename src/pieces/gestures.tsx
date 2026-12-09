"use client";
import { useRef, type KeyboardEvent } from "react";
import type { Values } from "@/specs/types";
import { useFrame } from "@/engine/hooks";
import { clamp, easeInOut, easeOut, lerp } from "@/engine/math";
import { Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import { Box, Finger, FingerDot, FOOTAGE, Icon, ICON, useDrag, pct, px } from "./kit";

/* Swipe to dismiss */

const CW = 208;

class SwipeSim implements Sim {
  finger = new Finger(180, 150);
  x = new Spring(0);
  rise = new Spring(1);
  top = 0;
  held = false;
  vel = 0;
  private gone = 0;
  private x0 = 0;
  private px = 0;
  private last = 0;
  constructor(public v: Values) {}

  get landing() {
    return this.x.x + (this.v.projection ? this.vel * 0.18 : 0);
  }
  down(x: number) {
    if (this.gone) return;
    this.held = true;
    this.x0 = x - this.x.x;
    this.px = this.last = this.x.x;
    this.vel = this.x.v;
  }
  move(x: number) {
    if (this.held) this.px = x - this.x0;
  }
  up() {
    if (!this.held) return;
    this.held = false;
    this.x.v = this.vel;
    if (Math.abs(this.landing) > (CW * this.v.threshold) / 100) this.leave(Math.sign(this.landing));
    else this.x.target = 0;
  }
  leave(dir: number) {
    this.held = false;
    this.gone = dir;
    this.x.target = dir * 420;
  }
  cancel() {
    this.up();
  }
  step(dt: number) {
    this.finger.step(dt);
    this.rise.step(dt, 0.4, 0.8);
    if (this.held) {
      this.x.x = this.px;
      this.x.target = this.px;
      const raw = (this.px - this.last) / dt;
      this.last = this.px;
      this.vel += (raw - this.vel) * Math.min(1, dt * 26);
    } else if (this.gone) {
      this.x.step(dt, 0.45, 1);
      if (Math.abs(this.x.x) > 320) {
        this.gone = 0;
        this.top++;
        this.x.jump(0);
        this.rise.jump(0);
        this.rise.target = 1;
        this.vel = 0;
      }
    } else {
      this.x.step(dt, this.v.response, this.v.damping);
      this.vel = this.x.v;
    }
  }
}

function SwipeView({ stage }: { stage: Stage<SwipeSim> }) {
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const aim = useRef<HTMLSpanElement>(null);
  const now = useRef<HTMLSpanElement>(null);
  const zone = useRef<HTMLSpanElement>(null);
  const drag = useDrag(stage, {
    down: (x) => stage.sim.down(x),
    move: (x) => stage.sim.move(x),
    up: () => stage.sim.up(),
  });
  useFrame(stage, () => {
    const s = stage.sim;
    cards.current.forEach((el, k) => {
      if (!el) return;
      const depth = k + (1 - s.rise.x);
      const x = k === 0 ? s.x.x : 0;
      el.style.transform = `translate(${x}px, ${depth * 11}px) rotate(${(x / CW) * s.v.tilt}deg) scale(${1 - depth * 0.06})`;
      el.style.opacity = String(clamp(3 - depth, 0, 1) * (k === 0 ? 1 - clamp((Math.abs(x) - 200) / 120, 0, 1) : 1));
      const n = (s.top + k) % 4;
      if (el.dataset.n !== String(n)) {
        el.dataset.n = String(n);
        (el.firstElementChild as HTMLElement).style.background = FOOTAGE[n];
        el.lastElementChild!.textContent = `Take ${n + 1}`;
      }
    });
    const land = clamp(s.landing, -140, 140);
    const limit = (CW * s.v.threshold) / 100;
    now.current!.style.transform = `translateX(${clamp(s.x.x, -140, 140)}px)`;
    aim.current!.style.transform = `translateX(${land}px)`;
    aim.current!.style.backgroundColor = Math.abs(s.landing) > limit ? "var(--color-ink)" : "var(--color-raised)";
    zone.current!.style.transform = `scaleX(${Math.min(limit, 140) / 140})`;
  });
  const onKeyDown = (e: KeyboardEvent) => {
    const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    stage.takeOver();
    stage.sim.leave(dir);
  };
  return (
    <Box>
      {[2, 1, 0].map((k) => (
        <div
          key={k}
          ref={(el) => { cards.current[k] = el; }}
          className={`absolute left-[76px] top-7 h-[128px] w-[208px] origin-bottom rounded-2xl bg-lifted p-1.5 ring-1 ring-white/10 ${k === 0 ? "piece-focus cursor-grab touch-pan-y active:cursor-grabbing" : ""}`}
          {...(k === 0 ? { ...drag, onKeyDown, tabIndex: 0, role: "group", "aria-label": "Card. Swipe, or press left or right arrow, to dismiss." } : { "aria-hidden": true })}
        >
          <div className="h-[86px] rounded-[11px]" />
          <div className="px-2 pt-1.5 text-sm font-medium text-ink" />
        </div>
      ))}
      <div aria-hidden className="absolute inset-x-10 bottom-6 flex h-4 items-center justify-center">
        <span className="absolute h-px w-full bg-lifted" />
        <span ref={zone} className="absolute h-[3px] w-full rounded-full bg-faint/50" />
        <span ref={now} className="absolute size-1.5 rounded-full bg-soft" />
        <span ref={aim} className="absolute size-3.5 rounded-full border-2 border-ink" />
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

const dragFinger = (s: { finger: Finger; move(x: number): void }, x: number, y: number) => {
  s.finger.at(x, y);
  s.move(x);
};

export const swipe: Piece<SwipeSim> = {
  id: "swipe",
  duration: 5.4,
  marks: [[0.6, "Drag"], [1.5, "Let go"], [2.8, "Flick"]],
  tracks: [
    { label: "Card", read: (s) => s.x.x, show: px },
    { label: "Next card", read: (s) => s.rise.x, show: pct },
  ],
  poster: 1.35,
  ghosts: true,
  create: (v) => new SwipeSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(176, 108); });
    d.at(0.6, () => { s.finger.press(true); s.down(176); });
    d.during(0.6, 1.5, (p) => dragFinger(s, 176 + easeInOut(p) * 62, 108));
    d.at(1.5, () => { s.finger.press(false); s.up(); });
    d.at(1.9, () => s.finger.to(160, 110));
    d.at(2.8, () => { s.finger.press(true); s.down(160); });
    d.during(2.8, 2.98, (p) => dragFinger(s, 160 + p * p * 84, 110));
    d.at(2.98, () => { s.finger.press(false); s.up(); });
    d.at(3.4, () => { s.finger.show(false); });
    d.at(4, () => s.finger.at(180, 150));
  },
  View: SwipeView,
};

/* Rubber slider */

const SW = 248;
const SX = (360 - SW) / 2;

class RubberSim implements Sim {
  finger = new Finger(200, 190);
  val = 0.55;
  over = new Spring(0);
  shown = new Spring(0.55);
  private held = false;
  private grab = 0;
  constructor(public v: Values) {}
  private band(d: number) {
    const { max, give } = this.v;
    return max > 0 ? (1 - 1 / ((d * give) / max + 1)) * max : 0;
  }
  down(x: number) {
    this.held = true;
    this.grab = x - SX - this.val * SW;
    if (Math.abs(this.grab) > 40) {
      this.grab = 0;
      this.move(x);
    }
  }
  move(x: number) {
    if (!this.held) return;
    const raw = x - SX - this.grab;
    this.set(raw / SW);
    this.over.jump(raw > SW ? this.band(raw - SW) : raw < 0 ? -this.band(-raw) : 0);
  }
  set(v: number) {
    this.val = clamp(v, 0, 1);
    this.shown.target = this.val;
  }
  up() {
    this.held = false;
    this.over.target = 0;
  }
  cancel() {
    this.up();
  }
  step(dt: number) {
    this.finger.step(dt);
    this.shown.step(dt, 0.12, 1);
    if (!this.held) this.over.step(dt, this.v.response, this.v.damping);
  }
}

function RubberView({ stage }: { stage: Stage<RubberSim> }) {
  const bar = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useDrag(stage, {
    down: (x) => stage.sim.down(x),
    move: (x) => stage.sim.move(x),
    up: () => stage.sim.up(),
  });
  useFrame(stage, () => {
    const { over, shown, val } = stage.sim;
    const o = over.x, k = Math.abs(o) / SW;
    bar.current!.style.transform = `translateX(${o / 2}px) scale(${1 + k}, ${1 - k * 0.9})`;
    fill.current!.style.clipPath = `inset(0 ${(1 - shown.x) * 100}% 0 0)`;
    root.current!.setAttribute("aria-valuenow", String(Math.round(val * 100)));
  });
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -0.05, ArrowDown: -0.05, ArrowRight: 0.05, ArrowUp: 0.05 }[e.key];
    if (!by) return;
    e.preventDefault();
    stage.takeOver();
    const s = stage.sim;
    if ((by > 0 && s.val >= 1) || (by < 0 && s.val <= 0)) s.over.v = Math.sign(by) * s.v.max * 12;
    s.set(s.val + by);
  };
  return (
    <Box className="grid place-items-center">
      <div
        ref={root}
        role="slider"
        tabIndex={0}
        aria-label="Example brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={55}
        className="piece-focus cursor-grab touch-none rounded-[20px] py-2 active:cursor-grabbing"
        {...drag}
        onKeyDown={onKeyDown}
      >
        <div ref={bar} className="relative h-[60px] w-[248px] overflow-hidden rounded-[20px] bg-lifted">
          <span className="absolute left-5 top-[19px] text-soft"><Icon d={ICON.sun} size={22} /></span>
          <div ref={fill} className="absolute inset-0 bg-ink" style={{ clipPath: "inset(0 45% 0 0)" }}>
            <span className="absolute left-5 top-[19px] text-bg"><Icon d={ICON.sun} size={22} /></span>
          </div>
        </div>
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

const START = SX + 0.55 * SW;

export const rubber: Piece<RubberSim> = {
  id: "rubber",
  duration: 5,
  marks: [[0.6, "Pull"], [1.9, "Let go"], [2.8, "Pull"], [4, "Let go"]],
  tracks: [
    { label: "Stretch", read: (s) => s.over.x, show: px },
    { label: "Value", read: (s) => s.shown.x, show: pct },
  ],
  poster: 1.8,
  ghosts: true,
  create: (v) => new RubberSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(START, 128); });
    d.at(0.6, () => { s.finger.press(true); s.down(START); });
    d.during(0.6, 1.8, (p) => {
      const x = lerp(START, 348, easeOut(p));
      dragFinger(s, x, 128);
    });
    d.at(1.9, () => { s.finger.press(false); s.up(); });
    d.at(2.1, () => s.finger.to(SX + SW, 128));
    d.at(2.8, () => { s.finger.press(true); s.down(SX + SW); });
    d.during(2.8, 3.9, (p) => dragFinger(s, lerp(SX + SW, START, easeInOut(p)), 128));
    d.at(4, () => { s.finger.press(false); s.up(); s.finger.show(false); });
    d.at(4.5, () => s.finger.at(200, 190));
  },
  View: RubberView,
};
