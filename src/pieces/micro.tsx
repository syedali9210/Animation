"use client";
import { useRef } from "react";
import type { Values } from "@/specs/types";
import { useFrame } from "@/engine/hooks";
import { clamp, mixHex, type Bezier } from "@/engine/math";
import { Spring, Tween } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import { Box, Finger, FingerDot, Icon, ICON, click, keyPress, useDrag, fine, pct, px } from "./kit";

/* Press */

class PressSim implements Sim {
  finger = new Finger(236, 196);
  x = 1;
  private tw = new Tween(1);
  private sp = new Spring(1);
  private phase: "down" | "up" = "up";
  private auto = false;
  constructor(private v: Values) {}

  private push() {
    this.tw.jump(this.x);
    this.tw.go(this.v.scale, this.v.downMs / 1000);
    this.phase = "down";
  }
  private free() {
    this.sp.x = this.x;
    this.sp.v = this.tw.v;
    this.sp.target = 1;
    this.phase = "up";
    this.auto = false;
  }
  down() {
    if (this.v.trigger === "press") this.push();
  }
  up() {
    if (this.v.trigger === "press") {
      if (this.phase === "down") this.free();
    } else {
      this.auto = true;
      this.push();
    }
  }
  cancel() {
    if (this.phase === "down") this.free();
  }
  step(dt: number) {
    this.finger.step(dt);
    if (this.phase === "down") {
      this.tw.step(dt);
      this.x = this.tw.x;
      if (this.auto && this.tw.done) this.free();
    } else {
      this.sp.step(dt, this.v.response, this.v.damping);
      this.x = this.sp.x;
    }
  }
}

function PressView({ stage }: { stage: Stage<PressSim> }) {
  const ref = useRef<HTMLButtonElement>(null);
  const drag = useDrag(stage, { down: () => stage.sim.down(), up: () => stage.sim.up() });
  useFrame(stage, () => {
    ref.current!.style.transform = `scale(${stage.sim.x})`;
  });
  return (
    <Box className="grid place-items-center">
      <button
        ref={ref}
        type="button"
        className="piece-focus flex h-14 touch-none items-center gap-2.5 rounded-2xl bg-ink px-7 text-lead font-medium text-bg"
        {...drag}
        {...keyPress(stage, () => stage.sim.down(), () => stage.sim.up())}
      >
        <Icon d={ICON.share} size={19} width={2} />
        Export
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const press: Piece<PressSim> = {
  id: "press",
  duration: 3,
  marks: [[0.7, "Down"], [0.86, "Up"], [1.6, "Down"], [2.1, "Up"]],
  tracks: [{ label: "Button size", read: (s) => s.x, show: fine }],
  poster: 0.76,
  ghosts: true,
  create: (v) => new PressSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(196, 132); });
    const tap = (a: number, b: number) => {
      d.at(a, () => { s.finger.press(true); s.down(); });
      d.at(b, () => { s.finger.press(false); s.up(); });
    };
    tap(0.7, 0.86);
    tap(1.6, 2.1);
    d.at(2.4, () => { s.finger.show(false); s.finger.to(236, 196); });
  },
  View: PressView,
};

/* Toggle */

const TRAVEL = 40;

class ToggleSim implements Sim {
  finger = new Finger(244, 190);
  on = false;
  pos = new Spring(0);
  held = new Spring(0);
  private grab: { x0: number; p0: number; moved: boolean } | null = null;
  constructor(public v: Values) {}

  set(on: boolean) {
    this.on = on;
    this.pos.target = on ? 1 : 0;
  }
  down(x: number) {
    this.held.target = 1;
    this.grab = { x0: x, p0: this.pos.x, moved: false };
  }
  move(x: number) {
    const g = this.grab;
    if (!g) return;
    if (Math.abs(x - g.x0) > 3) g.moved = true;
    if (g.moved) this.pos.jump(clamp(g.p0 + (x - g.x0) / TRAVEL, 0, 1));
  }
  up() {
    this.held.target = 0;
    if (this.grab) this.set(this.grab.moved ? this.pos.x > 0.5 : !this.on);
    this.grab = null;
  }
  cancel() {
    this.held.target = 0;
    this.grab = null;
  }
  step(dt: number) {
    this.finger.step(dt);
    if (!this.grab?.moved) this.pos.step(dt, this.v.response, this.v.damping);
    this.held.step(dt, this.v.response, this.v.damping);
  }
}

function ToggleView({ stage }: { stage: Stage<ToggleSim> }) {
  const track = useRef<HTMLButtonElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const drag = useDrag(stage, {
    down: (x) => stage.sim.down(x),
    move: (x) => stage.sim.move(x),
    up: () => stage.sim.up(),
  });
  useFrame(stage, () => {
    const s = stage.sim;
    const extra = s.held.x * s.v.stretch;
    const p = s.pos.x;
    knob.current!.style.transform = `translateX(${p * (TRAVEL - extra)}px) scaleX(${1 + extra / 48})`;
    track.current!.style.backgroundColor = mixHex("#35312c", "#ff7a3d", clamp(p, 0, 1));
    track.current!.setAttribute("aria-checked", String(s.on));
  });
  return (
    <Box className="grid place-items-center">
      <button
        ref={track}
        type="button"
        role="switch"
        aria-checked={false}
        aria-label="Example switch"
        className="piece-focus h-14 w-24 touch-none rounded-full p-1"
        {...drag}
        {...keyPress(stage, () => stage.sim.down(0), () => stage.sim.up())}
      >
        <span ref={knob} className="block size-12 origin-left rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,.35)]" />
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const toggle: Piece<ToggleSim> = {
  id: "toggle",
  duration: 3.6,
  marks: [[0.6, "Hold"], [0.9, "On"], [2, "Hold"], [2.5, "Off"]],
  tracks: [
    { label: "Knob", read: (s) => s.pos.x, show: pct },
    { label: "Stretch", read: (s) => s.held.x * s.v.stretch, show: px },
  ],
  poster: 1,
  ghosts: true,
  create: (v) => new ToggleSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(186, 138); });
    d.at(0.6, () => { s.finger.press(true); s.held.target = 1; });
    d.at(0.9, () => { s.finger.press(false); s.held.target = 0; s.set(true); });
    d.at(2, () => { s.finger.press(true); s.held.target = 1; });
    d.at(2.5, () => { s.finger.press(false); s.held.target = 0; s.set(false); });
    d.at(2.9, () => { s.finger.show(false); s.finger.to(244, 190); });
  },
  View: ToggleView,
};

/* Copy to check */

const SWATCH = "#ffc2a3";

class CopySim implements Sim {
  finger = new Finger(290, 196);
  p = new Tween(0);
  private wait = 0;
  constructor(public v: Values) {}
  private go(to: number) {
    const v = this.v;
    this.p.go(to, v.swapMs / 1000, [v.x1, v.y1, v.x2, v.y2] as Bezier);
  }
  copy() {
    this.go(1);
    this.wait = this.v.hold / 1000;
  }
  step(dt: number) {
    this.finger.step(dt);
    this.p.step(dt);
    if (this.p.done && this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.go(0);
    }
  }
}

function CopyView({ stage }: { stage: Stage<CopySim> }) {
  const a = useRef<HTMLSpanElement>(null);
  const b = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useFrame(stage, () => {
    const { p, v } = stage.sim;
    const paint = (el: HTMLElement, shown: number) => {
      el.style.opacity = String(clamp(shown, 0, 1));
      el.style.transform = `scale(${v.scale + (1 - v.scale) * shown})`;
      el.style.filter = shown > 0.99 ? "none" : `blur(${(1 - shown) * v.blur}px)`;
    };
    paint(a.current!, 1 - p.x);
    paint(b.current!, p.x);
    btn.current!.setAttribute("aria-label", p.target === 1 ? "Copied" : "Copy color");
  });
  return (
    <Box className="grid place-items-center">
      <div className="flex h-14 items-center gap-3 rounded-2xl bg-raised pl-3 pr-2 ring-1 ring-line">
        <span className="size-8 rounded-lg" style={{ background: SWATCH }} />
        <span className="pr-3 font-mono text-copy text-ink">{SWATCH}</span>
        <button
          ref={btn}
          type="button"
          aria-label="Copy color"
          className="piece-focus relative grid size-10 place-items-center rounded-xl text-ink hover:bg-lifted"
          onClick={click(stage, () => {
            navigator.clipboard?.writeText(SWATCH).catch(() => {});
            stage.sim.copy();
          })}
        >
          <span ref={a} className="absolute"><Icon d={ICON.copy} size={20} /></span>
          <span ref={b} className="absolute opacity-0"><Icon d={ICON.check} size={20} width={2.25} /></span>
        </button>
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const copy: Piece<CopySim> = {
  id: "copy",
  duration: 3.4,
  marks: [[0.7, "Copy"], [2.25, "Back"]],
  tracks: [{ label: "Check mark", read: (s) => s.p.x, show: pct }],
  poster: 0.78,
  create: (v) => new CopySim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(258, 128); });
    d.at(0.7, () => { s.finger.press(true); s.copy(); });
    d.at(0.84, () => s.finger.press(false));
    d.at(1.2, () => { s.finger.show(false); s.finger.to(290, 196); });
  },
  View: CopyView,
};

/* Hold to delete */

class HoldSim implements Sim {
  finger = new Finger(250, 200);
  f = 0;
  scale = new Spring(1);
  after = 0;
  private held = false;
  constructor(public v: Values) {}
  down() {
    if (this.after > 0) return;
    this.held = true;
    this.scale.target = this.v.scale;
  }
  up() {
    this.held = false;
    this.scale.target = 1;
  }
  cancel() {
    this.up();
  }
  step(dt: number) {
    this.finger.step(dt);
    this.scale.step(dt, 0.28, 1 - this.v.bounce * 0.8);
    if (this.after > 0) {
      this.after -= dt;
      if (this.after <= 0) this.f = 0;
      return;
    }
    const rate = dt / this.v.fill;
    this.f = clamp(this.f + (this.held ? rate : -rate * this.v.drain), 0, 1);
    if (this.f >= 1) {
      this.after = 1.1;
      this.up();
      if (this.v.bounce > 0) this.scale.v = this.v.bounce * 3;
    }
  }
}

function HoldLabel({ text }: { text: string }) {
  return (
    <span className="flex h-full items-center justify-center gap-2.5 text-lead font-medium">
      <Icon d={ICON.trash} size={19} width={2} />
      {text}
    </span>
  );
}

function HoldView({ stage }: { stage: Stage<HoldSim> }) {
  const btn = useRef<HTMLButtonElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const done = useRef<HTMLSpanElement>(null);
  const drag = useDrag(stage, { down: () => stage.sim.down(), up: () => stage.sim.up() });
  useFrame(stage, () => {
    const s = stage.sim;
    btn.current!.style.transform = `scale(${s.scale.x})`;
    fill.current!.style.clipPath = `inset(0 ${(1 - s.f) * 100}% 0 0)`;
    const o = s.after > 0 ? Math.min(1, (1.1 - s.after) * 10, s.after * 5) : 0;
    done.current!.style.opacity = String(o);
  });
  return (
    <Box className="grid place-items-center">
      <button
        ref={btn}
        type="button"
        aria-label="Hold to delete. Nothing is really deleted."
        className="piece-focus relative h-14 w-56 touch-none overflow-hidden rounded-2xl bg-lifted text-ink"
        {...drag}
        {...keyPress(stage, () => stage.sim.down(), () => stage.sim.up())}
      >
        <HoldLabel text="Hold to delete" />
        <span ref={fill} aria-hidden className="absolute inset-0 bg-danger text-white" style={{ clipPath: "inset(0 100% 0 0)" }}>
          <HoldLabel text="Hold to delete" />
        </span>
        <span ref={done} aria-hidden className="absolute inset-0 bg-danger text-white opacity-0">
          <span className="flex h-full items-center justify-center gap-2.5 text-lead font-medium">
            <Icon d={ICON.check} size={19} width={2.25} />
            Deleted
          </span>
        </span>
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const hold: Piece<HoldSim> = {
  id: "hold",
  duration: 5.2,
  marks: [[0.6, "Hold"], [1.35, "Let go"], [2.2, "Hold"], [3.5, "Gone"]],
  tracks: [
    { label: "Fill", read: (s) => s.f, show: pct },
    { label: "Button size", read: (s) => s.scale.x, show: fine },
  ],
  poster: 1.3,
  create: (v) => new HoldSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(206, 130); });
    d.at(0.6, () => { s.finger.press(true); s.down(); });
    d.at(1.35, () => { s.finger.press(false); s.up(); });
    d.at(2.2, () => { s.finger.press(true); s.down(); });
    d.at(3.7, () => { s.finger.press(false); s.up(); });
    d.at(4.1, () => { s.finger.show(false); s.finger.to(250, 200); });
  },
  View: HoldView,
};

/* Rolling digits */

const PLACES = 5;
const SERIES = [24816, 31074, 18250, 46392];

class DigitsSim implements Sim {
  finger = new Finger(236, 226);
  cols = Array.from({ length: PLACES }, (_, i) => ({ s: new Spring(Math.floor(SERIES[0] / 10 ** i) % 10), goal: 0, wait: -1 }));
  value = SERIES[0];
  private at = 0;
  constructor(public v: Values) {}

  set(n: number) {
    const up = n >= this.value;
    this.value = n;
    this.cols.forEach((c, i) => {
      const digit = Math.floor(n / 10 ** i) % 10;
      const from = Math.round(c.s.target);
      const here = ((from % 10) + 10) % 10;
      c.goal = up ? from + ((digit - here + 10) % 10) : from - ((here - digit + 10) % 10);
      c.wait = (i * this.v.stagger) / 1000;
    });
  }
  next() {
    this.at = (this.at + 1) % SERIES.length;
    this.set(SERIES[this.at]);
  }
  step(dt: number) {
    this.finger.step(dt);
    for (const c of this.cols) {
      if (c.wait >= 0) {
        c.wait -= dt;
        if (c.wait < 0) c.s.target = c.goal;
      }
      c.s.step(dt, this.v.response, this.v.damping);
    }
  }
}

const ROW = 72;

function DigitsView({ stage }: { stage: Stage<DigitsSim> }) {
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const label = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const sim = stage.sim;
    sim.cols.forEach((c, i) => {
      const el = refs.current[i]!;
      const base = Math.floor(c.s.x);
      const frac = c.s.x - base;
      const [a, b] = el.children as unknown as [HTMLElement, HTMLElement];
      const ta = String(((base % 10) + 10) % 10), tb = String((((base + 1) % 10) + 10) % 10);
      if (a.textContent !== ta) a.textContent = ta;
      if (b.textContent !== tb) b.textContent = tb;
      a.style.transform = `translateY(${-frac * ROW}px)`;
      b.style.transform = `translateY(${(1 - frac) * ROW}px)`;
      const blur = Math.min(sim.v.blur, Math.abs(c.s.v) * sim.v.blur * 0.07);
      el.style.filter = blur > 0.15 ? `blur(${blur}px)` : "none";
    });
    const text = sim.value.toLocaleString("en-US");
    if (label.current!.textContent !== text) label.current!.textContent = text;
  });
  const order = [4, 3, -1, 2, 1, 0];
  return (
    <Box className="flex flex-col items-center justify-center gap-5">
      <div className="flex text-[64px] font-medium leading-none tracking-display text-ink">
        <span ref={label} className="sr-only" />
        {order.map((i) =>
          i < 0 ? (
            <span key="comma" aria-hidden className="leading-[72px]">,</span>
          ) : (
            <span
              key={i}
              aria-hidden
              ref={(el) => { refs.current[i] = el; }}
              className="relative h-[72px] w-10 overflow-hidden text-center tabular-nums leading-[72px]"
            >
              <span className="absolute inset-0">0</span>
              <span className="absolute inset-0">0</span>
            </span>
          ),
        )}
      </div>
      <button
        type="button"
        className="piece-focus flex h-10 items-center gap-2 rounded-xl bg-lifted px-4 text-sm font-medium text-ink"
        onClick={click(stage, () => stage.sim.next())}
      >
        <Icon d={ICON.again} size={15} width={2} />
        New number
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const digits: Piece<DigitsSim> = {
  id: "digits",
  duration: 4,
  marks: [[0.7, "Roll"], [2.3, "Roll"]],
  tracks: [
    { label: "Ones", read: (s) => s.cols[0].s.x, show: (n) => n.toFixed(1) },
    { label: "Hundreds", read: (s) => s.cols[2].s.x, show: (n) => n.toFixed(1) },
  ],
  poster: 0.85,
  create: (v) => new DigitsSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(206, 186); });
    const tap = (t: number) => {
      d.at(t, () => { s.finger.press(true); s.next(); });
      d.at(t + 0.14, () => s.finger.press(false));
    };
    tap(0.7);
    tap(2.3);
    d.at(3.2, () => { s.finger.show(false); s.finger.to(236, 226); });
  },
  View: DigitsView,
};
