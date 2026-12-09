"use client";
import { useId, useRef } from "react";
import type { Values } from "@/specs/types";
import { useFrame } from "@/engine/hooks";
import { clamp, EASE_IN, EASE_OUT, norm } from "@/engine/math";
import { Spring, Tween } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import { Box, Finger, FingerDot, FOOTAGE, Icon, ICON, click, pct, px } from "./kit";

/* Toast stack */

const TOASTS = ["Clip trimmed", "Captions added", "Music matched to cut", "Take 4 saved", "Color copied"];
const TH = 46;

class ToastSim implements Sim {
  finger = new Finger(280, 20);
  nodes = Array.from({ length: 5 }, () => ({ y: new Spring(0), s: new Spring(1), o: new Spring(0), text: "", z: 0 }));
  order: number[] = [];
  open = false;
  private n = 0;
  constructor(public v: Values) {
    this.add();
    this.add();
    for (const i of this.order) {
      const t = this.nodes[i];
      this.layout();
      t.y.jump(t.y.target);
      t.s.jump(t.s.target);
      t.o.jump(1);
    }
  }
  private layout() {
    const { offset, step, gap } = this.v;
    this.order.forEach((id, i) => {
      const t = this.nodes[id];
      t.y.target = this.open ? -i * (TH + gap) : -i * offset;
      t.s.target = this.open ? 1 : 1 - i * step;
      t.o.target = i < 3 ? 1 : 0;
      t.z = 10 - i;
    });
  }
  add() {
    const id = this.nodes.findIndex((_, i) => !this.order.includes(i));
    const t = this.nodes[id];
    t.y.jump(64);
    t.s.jump(1);
    t.o.jump(0);
    t.text = TOASTS[this.n++ % TOASTS.length];
    this.order.unshift(id);
    if (this.order.length > 4) this.order.length = 4;
    this.layout();
  }
  fan(open: boolean) {
    this.open = open;
  }
  step(dt: number) {
    this.finger.step(dt);
    this.layout();
    const { response, damping } = this.v;
    this.nodes.forEach((t, i) => {
      if (!this.order.includes(i)) t.o.target = 0;
      t.y.step(dt, response, damping);
      t.s.step(dt, response, damping);
      t.o.step(dt, 0.28, 1);
    });
  }
}

function ToastView({ stage }: { stage: Stage<ToastSim> }) {
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const fan = (open: boolean) => {
    stage.takeOver(open);
    stage.sim.fan(open);
    if (!open) stage.letGo();
  };
  useFrame(stage, () => {
    stage.sim.nodes.forEach((t, i) => {
      const el = refs.current[i]!;
      el.style.transform = `translateY(${t.y.x}px) scale(${t.s.x})`;
      el.style.opacity = String(clamp(t.o.x, 0, 1));
      el.style.zIndex = String(t.z);
      const label = el.lastElementChild!;
      if (label.textContent !== t.text) label.textContent = t.text;
    });
  });
  return (
    <Box>
      <button
        type="button"
        className="piece-focus absolute left-1/2 top-4 z-20 flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-xl bg-lifted px-3.5 text-sm font-medium text-ink"
        onClick={click(stage, () => stage.sim.add())}
      >
        <Icon d={ICON.plus} size={15} width={2} />
        Add a toast
      </button>
      <button
        type="button"
        aria-label="Fan out the toasts"
        className="piece-focus absolute bottom-4 left-14 h-[46px] w-[248px] rounded-2xl"
        onPointerEnter={(e) => e.pointerType === "mouse" && fan(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && fan(false)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && fan(true)}
        onBlur={() => fan(false)}
        onPointerUp={(e) => e.pointerType !== "mouse" && click(stage, () => stage.sim.fan(!stage.sim.open))()}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            ref={(el) => { refs.current[i] = el; }}
            className="absolute inset-0 flex origin-top items-center gap-2.5 rounded-2xl bg-lifted px-4 text-left text-sm font-medium text-ink opacity-0 shadow-[0_8px_24px_rgba(0,0,0,.35)] ring-1 ring-white/10"
          >
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-ink text-bg"><Icon d={ICON.check} size={12} width={3} /></span>
            <span />
          </span>
        ))}
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const toast: Piece<ToastSim> = {
  id: "toast",
  duration: 6.4,
  marks: [[0.7, "Add"], [1.2, "Add"], [1.7, "Add"], [2.9, "Fan out"], [4.8, "Stack"]],
  tracks: [
    { label: "Newest toast", read: (s) => -s.nodes[s.order[0]].y.x, show: px },
    { label: "The one behind", read: (s) => -s.nodes[s.order[1]].y.x, show: px },
  ],
  poster: 3.6,
  create: (v) => new ToastSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(200, 36); });
    for (const t of [0.7, 1.2, 1.7]) {
      d.at(t, () => { s.finger.press(true); s.add(); });
      d.at(t + 0.14, () => s.finger.press(false));
    }
    d.at(2.2, () => s.finger.to(220, 190));
    d.at(2.9, () => s.fan(true));
    d.at(4.4, () => s.finger.to(330, 120));
    d.at(4.8, () => { s.fan(false); s.finger.show(false); });
    d.at(5.6, () => s.finger.at(280, 20));
  },
  View: ToastView,
};

/* Tabs indicator */

const TABS = ["Cut", "Color", "Audio", "Export"];
const TW = 78;

class TabsSim implements Sim {
  finger = new Finger(280, 190);
  i = 0;
  L = new Spring(0);
  R = new Spring(TW);
  o = new Tween(1);
  private right = true;
  private pending = -1;
  constructor(public v: Values) {}
  select(i: number) {
    if (i === this.i) return;
    this.right = i > this.i;
    this.i = i;
    if (this.v.mode === "slide") this.place(i);
    else {
      this.pending = i;
      this.o.go(0, 0.18);
    }
  }
  private place(i: number) {
    this.L.target = i * TW;
    this.R.target = (i + 1) * TW;
  }
  step(dt: number) {
    this.finger.step(dt);
    const { response, damping, lead } = this.v;
    const fast = response * (1 - lead);
    this.L.step(dt, this.right ? response : fast, damping);
    this.R.step(dt, this.right ? fast : response, damping);
    this.o.step(dt);
    if (this.o.done) {
      if (this.pending >= 0) {
        this.L.jump(this.pending * TW);
        this.R.jump((this.pending + 1) * TW);
        this.pending = -1;
        this.o.go(1, 0.22);
      } else if (this.o.x < 1) this.o.go(1, 0.22);
    }
  }
}

function TabsView({ stage }: { stage: Stage<TabsSim> }) {
  const over = useRef<HTMLDivElement>(null);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  useFrame(stage, () => {
    const s = stage.sim;
    over.current!.style.clipPath = `inset(0 ${TW * TABS.length - s.R.x}px 0 ${s.L.x}px round 12px)`;
    over.current!.style.opacity = String(s.o.x);
    btns.current.forEach((b, i) => b?.setAttribute("aria-pressed", String(i === s.i)));
  });
  return (
    <Box className="grid place-items-center">
      <div className="rounded-2xl bg-raised p-1 ring-1 ring-line">
        <div className="relative">
          <div className="flex" role="group" aria-label="Example tabs">
            {TABS.map((t, i) => (
              <button
                key={t}
                type="button"
                ref={(el) => { btns.current[i] = el; }}
                className="piece-focus h-11 w-[78px] rounded-xl text-copy font-medium text-soft"
                onClick={click(stage, () => stage.sim.select(i))}
              >
                {t}
              </button>
            ))}
          </div>
          <div ref={over} aria-hidden className="pointer-events-none absolute inset-0 flex bg-ink" style={{ clipPath: `inset(0 ${TW * 3}px 0 0 round 12px)` }}>
            {TABS.map((t) => (
              <span key={t} className="grid h-11 w-[78px] place-items-center text-copy font-medium text-bg">{t}</span>
            ))}
          </div>
        </div>
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const tabs: Piece<TabsSim> = {
  id: "tabs",
  duration: 4.4,
  marks: [[0.7, "Audio"], [1.6, "Export"], [2.3, "Color"], [3.2, "Cut"]],
  tracks: [
    { label: "Left edge", read: (s) => s.L.x, show: px },
    { label: "Right edge", read: (s) => s.R.x, show: px },
  ],
  poster: 0.78,
  ghosts: true,
  create: (v) => new TabsSim(v),
  demo(d, s) {
    const go = (t: number, i: number) => {
      d.at(t - 0.45, () => { s.finger.show(true); s.finger.to(24 + TW * (i + 0.5) + 6, 128); });
      d.at(t, () => { s.finger.press(true); s.select(i); });
      d.at(t + 0.14, () => s.finger.press(false));
    };
    go(0.7, 2);
    go(1.6, 3);
    go(2.3, 1);
    go(3.2, 0);
    d.at(3.7, () => { s.finger.show(false); s.finger.to(280, 190); });
  },
  View: TabsView,
};

/* Morphing island */

const ISLE = { w: 300, h: 92 };
const SIZES = [
  { w: 118, h: 38, r: 19 },
  { w: 226, h: 46, r: 23 },
  { w: 300, h: 92, r: 30 },
];

class IslandSim implements Sim {
  finger = new Finger(250, 210);
  state = 0;
  w = new Spring(SIZES[0].w);
  h = new Spring(SIZES[0].h);
  r = new Spring(SIZES[0].r);
  fade = [new Tween(1), new Tween(0), new Tween(0)];
  progress = 0;
  constructor(public v: Values) {}
  go(i: number) {
    this.state = i;
    const s = SIZES[i];
    this.w.target = s.w;
    this.h.target = s.h;
    this.r.target = s.r;
    if (i === 1) this.progress = 0;
    // What's arriving eases out. What's leaving eases in, and goes in half the time, so the two never sit on top of each other.
    this.fade.forEach((f, k) => (k === i ? f.go(1, this.v.contentMs / 1000, EASE_OUT) : f.go(0, this.v.contentMs / 2000, EASE_IN)));
  }
  step(dt: number) {
    this.finger.step(dt);
    for (const s of [this.w, this.h, this.r]) s.step(dt, this.v.response, this.v.damping);
    this.fade.forEach((f) => f.step(dt));
    if (this.state === 1) this.progress = Math.min(1, this.progress + dt / 1.8);
  }
}

function IslandView({ stage }: { stage: Stage<IslandSim> }) {
  const shell = useRef<HTMLButtonElement>(null);
  const layers = useRef<(HTMLSpanElement | null)[]>([]);
  const arc = useRef<SVGCircleElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const s = stage.sim;
    const x = (ISLE.w - s.w.x) / 2, y = (ISLE.h - s.h.x) / 2;
    shell.current!.style.clipPath = `inset(${y}px ${x}px ${y}px ${x}px round ${Math.max(0, s.r.x)}px)`;
    s.fade.forEach((f, i) => {
      const el = layers.current[i]!;
      el.style.opacity = String(f.x);
      el.style.filter = f.x > 0.99 ? "none" : `blur(${(1 - f.x) * s.v.blur}px)`;
      el.style.transform = `scale(${0.94 + 0.06 * f.x})`;
    });
    arc.current!.style.strokeDashoffset = String(50.3 * (1 - s.progress));
    const t = `${Math.round(s.progress * 100)}%`;
    if (pct.current!.textContent !== t) pct.current!.textContent = t;
  });
  const layer = "absolute inset-0 flex items-center";
  return (
    <Box className="grid place-items-center">
      <div className="clip-focus">
        <button
          ref={shell}
          type="button"
          aria-label="Next island state"
          className="relative h-[92px] w-[300px] bg-lifted text-ink outline-none"
          style={{ clipPath: "inset(27px 91px 27px 91px round 19px)" }}
          onClick={click(stage, () => stage.sim.go((stage.sim.state + 1) % 3))}
        >
          <span ref={(el) => { layers.current[0] = el; }} className={`${layer} justify-center gap-2 text-sm font-medium`}>
            <span className="size-2 rounded-full bg-[#8fd6a4]" />
            Saved
          </span>
          <span ref={(el) => { layers.current[1] = el; }} className={`${layer} justify-center gap-3 text-sm font-medium opacity-0`}>
            <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" className="-rotate-90">
              <circle cx="10" cy="10" r="8" fill="none" stroke="#ffffff2e" strokeWidth="2.5" />
              <circle ref={arc} cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="50.3" strokeDashoffset="50.3" />
            </svg>
            <span className="w-[88px] text-left">Exporting</span>
            <span ref={pct} className="w-11 text-right font-mono text-note text-soft">0%</span>
          </span>
          <span ref={(el) => { layers.current[2] = el; }} className={`${layer} gap-3.5 px-4 text-left opacity-0`}>
            <span className="h-[60px] w-[84px] shrink-0 rounded-well" style={{ background: FOOTAGE[0] }} />
            <span className="flex-1">
              <span className="block text-copy font-medium">Export ready</span>
              <span className="block text-note text-soft">0:42, 1080p</span>
            </span>
            <span className="mr-1 grid size-10 place-items-center rounded-full bg-ink text-bg"><Icon d={ICON.share} size={17} width={2} /></span>
          </span>
        </button>
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const island: Piece<IslandSim> = {
  id: "island",
  duration: 6.2,
  marks: [[0.7, "Export"], [2.8, "Ready"], [5, "Fold"]],
  tracks: [
    { label: "Width", read: (s) => s.w.x, show: px },
    { label: "Height", read: (s) => s.h.x, show: px },
  ],
  poster: 3.6,
  ghosts: true,
  create: (v) => new IslandSim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(200, 130); });
    d.at(0.7, () => { s.finger.press(true); s.go(1); });
    d.at(0.84, () => s.finger.press(false));
    d.at(1.3, () => { s.finger.show(false); s.finger.to(250, 210); });
    d.at(2.8, () => s.go(2));
    d.at(5, () => s.go(0));
  },
  View: IslandView,
};

/* Gooey menu */

const HUB = { x: 180, y: 162 };
const ARMS = [-152, -90, -28].map((a) => (a * Math.PI) / 180);
const ARM_ICONS = [ICON.scissors, ICON.type, ICON.music];
const ARM_NAMES = ["Cut", "Add text", "Add music"];

class GooeySim implements Sim {
  finger = new Finger(260, 220);
  open = false;
  arms = ARMS.map(() => ({ s: new Spring(0), wait: -1 }));
  turn = new Spring(0);
  constructor(public v: Values) {}
  set(open: boolean) {
    this.open = open;
    this.turn.target = open ? 1 : 0;
    this.arms.forEach((a, i) => (a.wait = ((open ? i : 2 - i) * this.v.stagger) / 1000));
  }
  step(dt: number) {
    this.finger.step(dt);
    this.turn.step(dt, 0.35, 0.8);
    for (const a of this.arms) {
      if (a.wait >= 0) {
        a.wait -= dt;
        if (a.wait < 0) a.s.target = this.open ? 1 : 0;
      }
      a.s.step(dt, this.v.response, this.v.damping);
    }
  }
}

function GooeyView({ stage }: { stage: Stage<GooeySim> }) {
  const id = useId();
  const blur = useRef<SVGFEGaussianBlurElement>(null);
  const blobs = useRef<(SVGCircleElement | null)[]>([]);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const plus = useRef<HTMLSpanElement>(null);
  const hub = useRef<HTMLButtonElement>(null);
  const last = useRef(-1);
  useFrame(stage, () => {
    const s = stage.sim;
    if (last.current !== s.v.goo) blur.current!.setAttribute("stdDeviation", String((last.current = s.v.goo)));
    s.arms.forEach((a, i) => {
      const t = `translate(${Math.cos(ARMS[i]) * s.v.distance * a.s.x}px, ${Math.sin(ARMS[i]) * s.v.distance * a.s.x}px)`;
      blobs.current[i]!.style.transform = t;
      const b = btns.current[i]!;
      b.style.transform = t;
      b.style.opacity = String(norm(a.s.x, 0.45, 0.9));
      b.style.visibility = a.s.x < 0.3 ? "hidden" : "visible";
    });
    plus.current!.style.transform = `rotate(${s.turn.x * 135}deg)`;
    hub.current!.setAttribute("aria-expanded", String(s.open));
  });
  return (
    <Box>
      <svg aria-hidden width="360" height="240" className="absolute inset-0 overflow-visible">
        <filter id={id} x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
          <feGaussianBlur ref={blur} in="SourceGraphic" stdDeviation="8" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
        </filter>
        <g filter={`url(#${id})`} style={{ fill: "var(--color-ink)" }}>
          <rect x="0" y="0" width="360" height="240" fill="transparent" />
          <circle cx={HUB.x} cy={HUB.y} r="30" />
          {ARMS.map((a, i) => (
            <circle key={a} ref={(el) => { blobs.current[i] = el; }} cx={HUB.x} cy={HUB.y} r="24" />
          ))}
        </g>
      </svg>
      {ARMS.map((a, i) => (
        <button
          key={a}
          type="button"
          aria-label={ARM_NAMES[i]}
          ref={(el) => { btns.current[i] = el; }}
          className="piece-focus invisible absolute grid size-11 place-items-center rounded-full text-bg"
          style={{ left: HUB.x - 22, top: HUB.y - 22 }}
          onClick={click(stage, () => stage.sim.set(false))}
        >
          <Icon d={ARM_ICONS[i]} size={19} width={2} />
        </button>
      ))}
      <button
        ref={hub}
        type="button"
        aria-label="Actions"
        aria-expanded={false}
        className="piece-focus absolute grid size-[60px] place-items-center rounded-full text-bg"
        style={{ left: HUB.x - 30, top: HUB.y - 30 }}
        onClick={click(stage, () => stage.sim.set(!stage.sim.open))}
      >
        <span ref={plus}><Icon d={ICON.plus} size={24} width={2} /></span>
      </button>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const gooey: Piece<GooeySim> = {
  id: "gooey",
  duration: 4.4,
  marks: [[0.7, "Open"], [2.9, "Close"]],
  tracks: [
    { label: "First drop", read: (s) => s.arms[0].s.x, show: pct },
    { label: "Last drop", read: (s) => s.arms[2].s.x, show: pct },
  ],
  poster: 0.9,
  ghosts: true,
  create: (v) => new GooeySim(v),
  demo(d, s) {
    d.at(0.1, () => { s.finger.show(true); s.finger.to(194, 176); });
    d.at(0.7, () => { s.finger.press(true); s.set(true); });
    d.at(0.84, () => s.finger.press(false));
    d.at(2.9, () => { s.finger.press(true); s.set(false); });
    d.at(3.04, () => s.finger.press(false));
    d.at(3.4, () => { s.finger.show(false); s.finger.to(260, 220); });
  },
  View: GooeyView,
};

/* Border beam */

class BeamSim implements Sim {
  finger = new Finger(280, 200);
  a = 40;
  lit = new Spring(0.45);
  constructor(public v: Values) {}
  focus(on: boolean) {
    this.lit.target = on ? 1 : 0.45;
  }
  step(dt: number) {
    this.finger.step(dt);
    this.a = (this.a + (dt / this.v.period) * 360) % 360;
    this.lit.step(dt, 0.5, 1);
  }
}

function BeamView({ stage }: { stage: Stage<BeamSim> }) {
  const squares = useRef<(HTMLDivElement | null)[]>([]);
  const rings = useRef<(HTMLDivElement | null)[]>([]);
  const last = useRef("");
  useFrame(stage, () => {
    const { v, a, lit } = stage.sim;
    const key = `${v.arc}${v.colorA}${v.colorB}${v.glow}`;
    if (key !== last.current) {
      last.current = key;
      const g = `conic-gradient(from 0deg, transparent ${360 - v.arc}deg, ${v.colorB} ${360 - v.arc * 0.35}deg, ${v.colorA} 360deg)`;
      squares.current.forEach((el) => el && (el.style.background = g));
      rings.current[1]!.style.filter = `blur(${v.glow}px)`;
      rings.current[1]!.style.visibility = v.glow ? "visible" : "hidden";
    }
    squares.current.forEach((el) => el && (el.style.transform = `rotate(${a}deg)`));
    rings.current[0]!.style.opacity = String(v.strength * lit.x);
    rings.current[1]!.style.opacity = String(v.strength * lit.x * 0.9);
  });
  return (
    <Box className="grid place-items-center">
      <div className="relative h-[118px] w-[300px] overflow-hidden rounded-[22px] bg-raised ring-1 ring-inset ring-line">
        {[1.5, 7].map((pad, i) => (
          <div
            key={pad}
            ref={(el) => { rings.current[i] = el; }}
            aria-hidden
            className="beam-ring pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]"
            style={{ padding: pad }}
          >
            <div ref={(el) => { squares.current[i] = el; }} className="absolute left-1/2 top-1/2 -ml-[200px] -mt-[200px] size-[400px]" />
          </div>
        ))}
        <input
          aria-label="Example prompt"
          placeholder="Cut this to the beat"
          className="absolute inset-x-5 top-4 h-9 bg-transparent text-copy text-ink outline-none placeholder:text-faint"
          onFocus={() => { stage.takeOver(true); stage.sim.focus(true); }}
          onBlur={() => { stage.sim.focus(false); stage.letGo(); }}
        />
        <div aria-hidden className="absolute inset-x-4 bottom-4 flex items-center justify-between">
          <span className="rounded-full bg-lifted px-3 py-1 text-note text-soft">Agent</span>
          <span className="grid size-8 place-items-center rounded-full bg-ink text-bg"><Icon d={ICON.up} size={16} width={2.25} /></span>
        </div>
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const beam: Piece<BeamSim> = {
  id: "beam",
  duration: 7.2,
  marks: [[1.2, "Focus"], [5.4, "Blur"]],
  tracks: [
    { label: "Brightness", read: (s) => s.lit.x * s.v.strength, show: pct },
    { label: "Lap", read: (s) => s.a / 360, show: pct },
  ],
  poster: 2.2,
  create: (v) => new BeamSim(v),
  demo(d, s) {
    d.at(0.5, () => { s.finger.show(true); s.finger.to(150, 106); });
    d.at(1.2, () => { s.finger.press(true); s.focus(true); });
    d.at(1.34, () => s.finger.press(false));
    d.at(1.8, () => { s.finger.show(false); s.finger.to(280, 200); });
    d.at(5.4, () => s.focus(false));
  },
  View: BeamView,
};
