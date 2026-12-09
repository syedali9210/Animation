"use client";
import { useRef, type KeyboardEvent } from "react";
import type { Values } from "@/specs/types";
import { useFrame } from "@/engine/hooks";
import { clamp, easeInOut, easeOut, hash, lerp, norm } from "@/engine/math";
import { Spring, motion } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import { Box, Finger, FingerDot, FOOTAGE, Icon, ICON, click, useDrag, pct, px } from "./kit";

/* Timeline scrub */

const TL = 320;
const TLX = 20;
const CLIPS = [[0, 84], [84, 148], [148, 244], [244, 320]] as const;
const AUDIO = [[26, 190], [204, 320]] as const;
const EDGES = [...new Set([...CLIPS.flat(), ...AUDIO.flat()])].sort((a, b) => a - b);

class TimelineSim implements Sim {
  finger = new Finger(60, 190);
  p = 46;
  pull = new Spring(0);
  held: number | null = null;
  constructor(public v: Values) {}

  get x() {
    return clamp(this.p + this.pull.x, 0, TL);
  }
  to(x: number) {
    const p = clamp(x, 0, TL);
    let edge: number | null = null;
    if (this.v.magnet) {
      let best = this.v.snap;
      for (const e of EDGES) {
        const d = Math.abs(e - p);
        if (d <= best) {
          best = d;
          edge = e;
        }
      }
    }
    // While held, or while letting go, the playhead itself must not jump: shift the pull to compensate.
    if (edge !== null || this.held !== null) this.pull.x += this.p - p;
    this.pull.target = edge === null ? 0 : edge - p;
    this.held = edge;
    this.p = p;
  }
  step(dt: number) {
    this.finger.step(dt);
    this.pull.step(dt, this.v.response, this.v.damping);
  }
}

const bars = (from: number, to: number) =>
  Array.from({ length: Math.floor((to - from - 8) / 4) }, (_, i) => {
    const env = Math.abs(Math.sin((from + i * 4) * 0.061)) * 0.6 + 0.4;
    const h = 3 + hash(from + i) * 17 * env;
    return `M${from + 6 + i * 4} ${(18 - h / 2).toFixed(1)}v${h.toFixed(1)}`; // rounded, so server and client agree
  }).join("");

function timecode(x: number) {
  const f = Math.round((x / TL) * 8 * 24);
  return `${String(Math.floor(f / 24)).padStart(2, "0")}:${String(f % 24).padStart(2, "0")}`;
}

function TimelineView({ stage }: { stage: Stage<TimelineSim> }) {
  const head = useRef<HTMLDivElement>(null);
  const tc = useRef<HTMLSpanElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useDrag(stage, { down: (x) => stage.sim.to(x - TLX), move: (x) => stage.sim.to(x - TLX) });
  useFrame(stage, () => {
    const s = stage.sim;
    head.current!.style.transform = `translateX(${s.x}px)`;
    const t = timecode(s.x);
    if (tc.current!.textContent !== t) tc.current!.textContent = t;
    mark.current!.style.opacity = s.held === null ? "0" : "1";
    mark.current!.style.transform = `translateX(${(s.held ?? 0) - 3}px)`;
    root.current!.setAttribute("aria-valuenow", String(Math.round((s.x / TL) * 192)));
    root.current!.setAttribute("aria-valuetext", t);
  });
  const onKeyDown = (e: KeyboardEvent) => {
    const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    stage.takeOver();
    stage.sim.held = null;
    stage.sim.pull.jump(0);
    stage.sim.p = clamp(stage.sim.x + dir * (TL / 192) * (e.shiftKey ? 12 : 1), 0, TL);
  };
  return (
    <Box>
      <div
        ref={root}
        role="slider"
        tabIndex={0}
        aria-label="Example playhead, in frames"
        aria-valuemin={0}
        aria-valuemax={192}
        aria-valuenow={0}
        className="piece-focus absolute inset-x-5 bottom-7 top-9 cursor-ew-resize touch-none rounded-lg"
        {...drag}
        onKeyDown={onKeyDown}
      >
        <svg aria-hidden width={TL} height="30" className="absolute top-0 overflow-visible text-faint">
          {Array.from({ length: 33 }, (_, i) => (
            <line key={i} x1={i * 10} x2={i * 10} y1={i % 4 ? 24 : 18} y2="29" stroke="currentColor" strokeOpacity={i % 4 ? 0.4 : 0.8} />
          ))}
        </svg>
        <div className="absolute inset-x-0 top-10 h-[70px]">
          {CLIPS.map(([a, b], i) => (
            <div key={a} className="absolute h-full overflow-hidden rounded-lg ring-1 ring-inset ring-white/15" style={{ left: a + 1, width: b - a - 2 }}>
              <div className="absolute inset-0 opacity-75" style={{ background: FOOTAGE[i], backgroundSize: "62px 70px" }} />
            </div>
          ))}
        </div>
        <div className="absolute inset-x-0 top-[120px] h-9">
          {AUDIO.map(([a, b]) => (
            <div key={a} className="absolute h-full rounded-lg bg-[#24302d]" style={{ left: a + 1, width: b - a - 2 }} />
          ))}
          <svg aria-hidden width={TL} height="36" className="absolute inset-0">
            {AUDIO.map(([a, b]) => (
              <path key={a} d={bars(a, b)} stroke="#8fc7b4" strokeWidth="2" strokeLinecap="round" />
            ))}
          </svg>
        </div>
        <span ref={mark} aria-hidden className="absolute left-0 top-10 h-[116px] w-1.5 rounded-full bg-live/30 opacity-0" />
        <div ref={head} aria-hidden className="absolute left-0 top-0">
          <span className="absolute -left-[0.75px] top-4 h-[144px] w-[1.5px] bg-live" />
          <span ref={tc} className="absolute -left-[25px] -top-1.5 w-[50px] rounded-md bg-live py-[3px] text-center font-mono text-xs font-medium leading-none text-bg">00:00</span>
        </div>
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

const scrub = (s: TimelineSim, x: number) => {
  s.finger.at(TLX + x, 208);
  s.to(x);
};

export const timeline: Piece<TimelineSim> = {
  id: "timeline",
  duration: 6.4,
  marks: [[0.5, "Grab"], [1.5, "Snap"], [2.4, "Pull away"], [3.6, "Snap"], [5.6, "Let go"]],
  tracks: [
    { label: "Playhead", read: (s) => s.x, show: px },
    { label: "Magnet pull", read: (s) => s.pull.x, show: px },
  ],
  poster: 1.6,
  ghosts: true,
  create: (v) => new TimelineSim(v),
  demo(d, s) {
    d.at(0.05, () => { s.finger.show(true); s.finger.to(TLX + 46, 208); });
    d.at(0.5, () => s.finger.press(true));
    d.during(0.5, 1.7, (p) => scrub(s, lerp(46, 80, easeInOut(p))));
    d.during(2.2, 3.6, (p) => scrub(s, lerp(80, 241, easeInOut(p))));
    d.during(4.2, 5.6, (p) => scrub(s, lerp(241, 46, easeInOut(p))));
    d.at(5.6, () => { s.finger.press(false); s.finger.show(false); });
  },
  View: TimelineView,
};

/* Agent thinking */

const STEPS = ["Watching 12 takes", "Finding the beat", "Cutting on the downbeat"];

class ThinkingSim implements Sim {
  finger = new Finger(330, 100);
  t = 99;
  constructor(public v: Values) {}
  start() {
    this.t = 0;
  }
  step(dt: number) {
    this.finger.step(dt);
    this.t += dt;
  }
}

function ThinkingView({ stage }: { stage: Stage<ThinkingSim> }) {
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const shots = useRef<(HTMLDivElement | null)[]>([]);
  useFrame(stage, () => {
    const { t, v } = stage.sim;
    const step = v.stepMs / 1000;
    const still = motion.reduced;
    rows.current.forEach((el, i) => {
      if (!el) return;
      const inn = easeOut(norm(t, i * step, i * step + 0.3));
      const active = t >= i * step && t < (i + 1) * step;
      const [icon, text] = el.children as unknown as [HTMLElement, HTMLElement];
      el.style.opacity = String(inn);
      el.style.transform = still ? "none" : `translateY(${(1 - inn) * 6}px)`;
      icon.style.opacity = t >= (i + 1) * step ? "1" : "0";
      text.dataset.on = String(active && !still);
      if (active) text.style.backgroundPosition = `${lerp(130, -30, (t % v.shimmer) / v.shimmer)}% 0`;
    });
    shots.current.forEach((el, i) => {
      if (!el) return;
      const at = STEPS.length * step + 0.1 + (i * v.stagger) / 1000;
      const inn = easeOut(norm(t, at, at + 0.4));
      el.style.opacity = String(inn);
      el.style.transform = still ? "none" : `translateY(${(1 - inn) * v.rise}px) scale(${0.96 + 0.04 * inn})`;
    });
  });
  return (
    <Box className="px-8 py-5">
      <button
        type="button"
        className="piece-focus ml-auto flex h-9 items-center gap-2 rounded-full bg-lifted pl-4 pr-3 text-sm text-ink"
        onClick={click(stage, () => stage.sim.start())}
      >
        Make a ten second teaser
        <Icon d={ICON.again} size={14} width={2} className="text-soft" />
      </button>
      <div className="mt-3.5 space-y-1">
        {STEPS.map((s, i) => (
          <div key={s} ref={(el) => { rows.current[i] = el; }} className="flex h-6 items-center gap-2.5 text-sm opacity-0">
            <span className="text-soft"><Icon d={ICON.check} size={14} width={2.5} /></span>
            <span className="shimmer-text">{s}</span>
          </div>
        ))}
      </div>
      <div className="absolute bottom-4 left-8 flex gap-2">
        {[0, 2, 3].map((n, i) => (
          <div key={n} ref={(el) => { shots.current[i] = el; }} className="h-[56px] w-[92px] rounded-xl opacity-0 ring-1 ring-inset ring-white/15" style={{ background: FOOTAGE[n] }} />
        ))}
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const thinking: Piece<ThinkingSim> = {
  id: "thinking",
  duration: 7,
  marks: [[0.6, "Ask"], [3.4, "Results"]],
  who: "Agent",
  tracks: [
    { label: "Steps", read: (s) => STEPS.reduce((n, _, i) => n + easeOut(norm(s.t, (i * s.v.stepMs) / 1000, (i * s.v.stepMs) / 1000 + 0.3)), 0), show: (n) => `${Math.round(n)} of 3` },
    { label: "Shots", read: (s) => [0, 1, 2].reduce((n, i) => n + easeOut(norm(s.t, (STEPS.length * s.v.stepMs + i * s.v.stagger) / 1000 + 0.1, (STEPS.length * s.v.stepMs + i * s.v.stagger) / 1000 + 0.5)), 0), show: (n) => `${Math.round(n)} of 3` },
  ],
  poster: 2.1,
  create: (v) => new ThinkingSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(300, 44); });
    d.at(0.6, () => { s.finger.press(true); s.start(); });
    d.at(0.74, () => s.finger.press(false));
    d.at(1, () => { s.finger.show(false); s.finger.to(330, 100); });
  },
  View: ThinkingView,
};

/* Thinking orb */

const MOODS = ["Resting", "Listening", "Thinking"];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Seen from slightly above, so bands read as hoops instead of lines. */
const COS = Math.cos(0.42), SIN = Math.sin(0.42);

class OrbSim implements Sim {
  finger = new Finger(260, 200);
  t = 0;
  spin = 0;
  mood = 0;
  w = [new Spring(1), new Spring(0), new Spring(0)];
  constructor(public v: Values) {}
  set(m: number) {
    this.mood = m;
    this.w.forEach((s, i) => (s.target = i === m ? 1 : 0));
  }
  step(dt: number) {
    this.finger.step(dt);
    this.w.forEach((s) => s.step(dt, this.v.response, this.v.damping));
    if (motion.reduced) return;
    this.t += dt;
    this.spin += dt * this.v.speed * (1 + this.w[2].x * 2.4);
  }
}

function OrbView({ stage }: { stage: Stage<OrbSim> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  // The dots are ink, so they read on either theme. Looked up again only when the theme changes.
  const ink = useRef({ theme: "", color: "" });
  useFrame(stage, () => {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    const theme = document.documentElement.dataset.theme ?? "";
    if (ink.current.theme !== theme) ink.current = { theme, color: getComputedStyle(c).color };
    const S = 400;
    const { t, spin, w, v } = stage.sim;
    const R = S * 0.36, hear = w[1].x, think = w[2].x;
    g.clearRect(0, 0, S, S);
    g.fillStyle = ink.current.color;
    const n = Math.round(v.dots);
    for (let i = 0; i < n; i++) {
      const y0 = 1 - ((i + 0.5) / n) * 2;
      // Thinking gathers the dots into five hoops; listening ripples the surface.
      const band = Math.round(y0 * 2.5);
      const y = lerp(y0, band * 0.39, clamp(think, -0.2, 1.2) * 0.92);
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * GOLDEN + spin * (1 + think * 0.35 * (band % 2 ? -1 : 1));
      const breathe = R * (1 + Math.sin(t * 1.4) * 0.015);
      const ripple = 1 + hear * v.swell * 0.55 * Math.sin(y * 7 - t * 7) * (0.55 + 0.45 * Math.sin(t * 2.3));
      const z = Math.sin(a) * ring * ripple;
      const depth = clamp((z * COS - y * SIN + 1) / 2, 0, 1);
      g.globalAlpha = 0.1 + depth * depth * 0.9;
      g.beginPath();
      g.arc(S / 2 + Math.cos(a) * ring * ripple * breathe, S / 2 + (y * COS + z * SIN) * breathe, 1 + depth * 2.1, 0, 6.2832);
      g.fill();
    }
    const m = MOODS[stage.sim.mood];
    if (label.current!.textContent !== m) label.current!.textContent = m;
  });
  return (
    <Box>
      <button
        type="button"
        className="piece-focus absolute inset-x-16 inset-y-2 flex flex-col items-center rounded-3xl"
        onClick={click(stage, () => stage.sim.set((stage.sim.mood + 1) % 3))}
      >
        <canvas ref={canvas} width="400" height="400" aria-hidden className="size-[196px] text-ink" />
        <span ref={label} className="-mt-2 text-sm text-soft">Resting</span>
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const orb: Piece<OrbSim> = {
  id: "orb",
  duration: 8,
  marks: [[1.4, "Listen"], [3.8, "Think"], [6.6, "Rest"]],
  who: "Agent",
  tracks: [
    { label: "Listening", read: (s) => s.w[1].x, show: pct },
    { label: "Thinking", read: (s) => s.w[2].x, show: pct },
  ],
  poster: 5.2,
  create: (v) => new OrbSim(v),
  demo(d, s) {
    d.at(1.4, () => s.set(1));
    d.at(3.8, () => s.set(2));
    d.at(6.6, () => s.set(0));
  },
  View: OrbView,
};
