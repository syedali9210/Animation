"use client";
import { useRef, type PointerEvent } from "react";
import type { Values } from "@/specs/types";
import { drawShader } from "@/engine/gl";
import { useFrame } from "@/engine/hooks";
import { bezier, hexToRgb, type Bezier } from "@/engine/math";
import { Spring, Tween, motion } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import { Box, Finger, FingerDot, click, keyPress, useDrag, pct } from "./kit";

/** Pixels for the size it is actually shown at, capped so a big stage stays at full frame rate. */
function fit(c: HTMLCanvasElement, w: number, h: number, zoom: number) {
  const k = Math.min(zoom * Math.min(window.devicePixelRatio || 1, 2), 1080 / w);
  const pw = Math.round(w * k), ph = Math.round(h * k);
  if (c.width !== pw || c.height !== ph) {
    c.width = pw;
    c.height = ph;
  }
}

/* Distortion waves */

class WavesSim implements Sim {
  finger = new Finger(180, 120);
  t = 4;
  px = new Spring(0);
  py = new Spring(0);
  constructor(public v: Values) {}
  step(dt: number) {
    this.px.step(dt, 0.9, 0.9);
    this.py.step(dt, 0.9, 0.9);
    if (!motion.reduced) this.t += dt * this.v.speed;
  }
}

function WavesView({ stage }: { stage: Stage<WavesSim> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lean = (e: PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    stage.takeOver();
    stage.sim.px.target = ((e.clientX - b.left) / b.width) * 2 - 1;
    stage.sim.py.target = 1 - ((e.clientY - b.top) / b.height) * 2;
  };
  useFrame(stage, () => {
    const { v, t, px, py } = stage.sim;
    fit(ref.current!, 360, 240, stage.zoom);
    drawShader("waves", ref.current!, t, {
      u_frequency: v.frequency, u_amplitude: v.amplitude, u_grain: v.grain,
      u_pointer: [px.x, py.x], u_colorA: hexToRgb(v.colorA), u_colorB: hexToRgb(v.colorB),
    });
  });
  return (
    <Box>
      <div
        className="absolute inset-0 overflow-hidden rounded-tab bg-dusk"
        onPointerMove={lean}
        onPointerLeave={() => { stage.sim.px.target = 0; stage.sim.py.target = 0; }}
      >
        <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" />
        <span className="pointer-events-none absolute bottom-5 left-6 text-4xl font-medium leading-none tracking-display text-white">Act one</span>
      </div>
    </Box>
  );
}

export const waves: Piece<WavesSim> = {
  id: "waves",
  duration: 12,
  marks: [],
  tracks: [{ label: "Swell", read: (s) => Math.sin(s.t * 2) * s.v.amplitude, show: pct }],
  poster: 0,
  create: (v) => new WavesSim(v),
  demo() {},
  View: WavesView,
};

/* Voice ring */

/** A pretend sentence: loudness over time, with gaps between the words. */
const speech = (t: number) => {
  const word = Math.max(0, Math.sin(t * 5.2) + Math.sin(t * 2.1 + 1) * 0.7);
  return Math.min(1, word * (0.55 + 0.45 * Math.sin(t * 13)));
};

class RingSim implements Sim {
  finger = new Finger(250, 200);
  t = 0;
  lv = new Spring(0);
  talking = false;
  constructor(public v: Values) {}
  talk(on: boolean) {
    this.talking = on;
  }
  cancel() {
    this.talking = false;
  }
  step(dt: number) {
    this.finger.step(dt);
    if (motion.reduced) return;
    this.t += dt;
    this.lv.target = this.talking ? speech(this.t) : 0;
    this.lv.step(dt, this.v.response, this.v.damping);
  }
}

function RingView({ stage }: { stage: Stage<RingSim> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useDrag(stage, { down: () => stage.sim.talk(true), up: () => stage.sim.talk(false) });
  useFrame(stage, () => {
    const { v, t, lv } = stage.sim;
    fit(ref.current!, 240, 240, stage.zoom);
    drawShader("ring", ref.current!, t * v.speed, {
      u_level: Math.max(0, lv.x) * v.level * 1.6, u_thickness: v.thickness, u_glow: v.glow,
      u_colorA: hexToRgb(v.colorA), u_colorB: hexToRgb(v.colorB),
    });
  });
  return (
    <Box className="grid place-items-center">
      <canvas ref={ref} aria-hidden className="size-[240px] [mask-image:radial-gradient(closest-side,#000_72%,transparent)]" />
      <button
        type="button"
        className="piece-focus absolute size-[130px] touch-none rounded-full text-sm text-faint"
        {...drag}
        {...keyPress(stage, () => stage.sim.talk(true), () => stage.sim.talk(false))}
      >
        Hold to talk
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const ring: Piece<RingSim> = {
  id: "ring",
  duration: 7,
  marks: [[0.8, "Speak"], [5.2, "Quiet"]],
  who: "Voice",
  tracks: [
    { label: "What it hears", read: (s) => s.lv.target, show: pct },
    { label: "What it shows", read: (s) => s.lv.x, show: pct },
  ],
  poster: 2.3,
  create: (v) => new RingSim(v),
  demo(d, s) {
    d.at(0.8, () => s.talk(true));
    d.at(5.2, () => s.talk(false));
  },
  View: RingView,
};

/* Pixel reveal */

class PixelsSim implements Sim {
  finger = new Finger(270, 210);
  t = 0;
  p = new Tween(0);
  seed = 1;
  private wait = 0;
  constructor(public v: Values) {}
  make() {
    this.seed++;
    this.p.jump(0);
    this.wait = 1.3;
  }
  step(dt: number) {
    this.finger.step(dt);
    if (!motion.reduced) this.t += dt;
    this.p.step(dt);
    if (this.wait > 0) {
      this.wait -= dt;
      const v = this.v;
      if (this.wait <= 0) this.p.go(1, v.duration, bezier([v.x1, v.y1, v.x2, v.y2] as Bezier));
    }
  }
}

function PixelsView({ stage }: { stage: Stage<PixelsSim> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useFrame(stage, () => {
    const { v, t, p, seed } = stage.sim;
    fit(ref.current!, 276, 184, stage.zoom);
    drawShader("pixels", ref.current!, t, {
      u_cells: v.cells, u_progress: p.x, u_scatter: v.scatter, u_soft: v.soft, u_seed: seed * 1.37,
    });
  });
  return (
    <Box className="grid place-items-center">
      <button
        type="button"
        aria-label="Make another picture"
        className="piece-focus overflow-hidden rounded-2xl bg-raised"
        onClick={click(stage, () => stage.sim.make())}
      >
        <canvas ref={ref} aria-hidden className="block h-[184px] w-[276px]" />
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const pixels: Piece<PixelsSim> = {
  id: "pixels",
  duration: 6,
  marks: [[0.3, "Ask"], [1.6, "Reveal"]],
  who: "Agent",
  tracks: [{ label: "Picture", read: (s) => s.p.x, show: pct }],
  poster: 2.55,
  create: (v) => new PixelsSim(v),
  demo(d, s) {
    d.at(0.3, () => s.make());
  },
  View: PixelsView,
};
