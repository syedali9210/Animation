"use client";
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useFrame } from "@/engine/hooks";
import { Spring, motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";

/** Every piece is drawn in a 360 by 240 box and scaled to fit wherever it lands. */
export const W = 360;
export const H = 240;

export function Box({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div data-box className={`relative h-[240px] w-[360px] select-none ${className}`}>
      {children}
    </div>
  );
}

/* How the timeline writes a track's value. */
export const pct = (n: number) => `${Math.round(n * 100)}%`;
export const fine = (n: number) => `${(n * 100).toFixed(1)}%`;
export const px = (n: number) => `${Math.round(n)} px`.replace("-0 ", "0 ");

/** The touch point that shows what the autoplay script is doing. */
export class Finger {
  x: Spring;
  y: Spring;
  p = new Spring(0);
  o = new Spring(0);
  constructor(x: number, y: number) {
    this.x = new Spring(x);
    this.y = new Spring(y);
  }
  to(x: number, y: number) {
    this.x.target = x;
    this.y.target = y;
  }
  at(x: number, y: number) {
    this.x.jump(x);
    this.y.jump(y);
  }
  show(on: boolean) {
    this.o.target = on ? 1 : 0;
  }
  press(on: boolean) {
    this.p.target = on ? 1 : 0;
  }
  step(dt: number) {
    this.x.step(dt, 0.5, 0.95);
    this.y.step(dt, 0.5, 0.95);
    this.p.step(dt, 0.16, 0.9);
    this.o.step(dt, 0.3, 1);
  }
}

export function FingerDot({ stage, ink = false }: { stage: Stage<any>; /** For a white screen, where a white one wouldn't show. */ ink?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const f: Finger = stage.sim.finger;
    const el = ref.current!;
    const on = stage.mode === "demo" && !motion.reduced;
    el.style.opacity = on ? String(f.o.x * (0.6 + f.p.x * 0.3)) : "0";
    el.style.transform = `translate(${f.x.x - 13}px, ${f.y.x - 13}px) scale(${1 - f.p.x * 0.24})`;
  });
  return (
    <span
      ref={ref}
      aria-hidden
      className={`pointer-events-none absolute left-0 top-0 z-30 size-[26px] rounded-full border opacity-0 ${ink ? "border-white bg-[#3c4654]/45 shadow-[0_1px_5px_#10182840]" : "border-white/70 bg-white/35 shadow-[0_2px_10px_rgba(0,0,0,.4)]"}`}
    />
  );
}

/** Pointer position in the piece's own 360 by 240 space, however it is scaled on screen. */
export function local(e: PointerEvent) {
  const box = (e.currentTarget as Element).closest("[data-box]")!.getBoundingClientRect();
  return [((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H] as const;
}

interface DragHandlers {
  down?: (x: number, y: number) => void;
  move?: (x: number, y: number) => void;
  up?: (x: number, y: number) => void;
}

/** One finger at a time, captured, and the script steps aside while it is down. */
export function useDrag(stage: Stage<any>, h: DragHandlers) {
  const active = useRef<number | null>(null);
  const end = (e: PointerEvent) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    h.up?.(...local(e));
    stage.letGo();
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0 || active.current !== null) return;
      active.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      stage.takeOver(true);
      h.down?.(...local(e));
    },
    onPointerMove: (e: PointerEvent) => {
      if (active.current === e.pointerId) h.move?.(...local(e));
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** Space and Enter behave like a finger: down on keydown, up on keyup. */
export function keyPress(stage: Stage<any>, down: () => void, up: () => void) {
  const hit = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";
  return {
    onKeyDown: (e: KeyboardEvent) => {
      if (!hit(e)) return;
      e.preventDefault();
      if (e.repeat) return;
      stage.takeOver(true);
      down();
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (!hit(e)) return;
      up();
      stage.letGo();
    },
  };
}

/** A click, from any input, that takes the stage. */
export const click = (stage: Stage<any>, fn: () => void) => () => {
  stage.takeOver();
  fn();
};

export function Icon({ d, size = 18, className = "", width = 1.75 }: { d: string; size?: number; className?: string; width?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={d} />
    </svg>
  );
}

export const ICON = {
  check: "M5 12.5 10 17.5 19 7",
  copy: "M9 9h10v10H9zM5 15V5h10",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7",
  plus: "M12 5v14M5 12h14",
  up: "M12 19V6M6 11.5 12 5.5l6 6",
  share: "M12 15V4M8 7.5 12 3.5l4 4M5 13v6.5h14V13",
  scissors: "M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 7.5 20 18M8 16.5 20 6",
  type: "M5 7V5h14v2M12 5v14M9.5 19h5",
  music: "M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  again: "M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 3.5v4h-4",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1",
};

/** Stand-in footage: four little scenes, drawn in CSS so nothing has to load. */
export const FOOTAGE = [
  "radial-gradient(circle at 70% 38%, #ffe3bf 0 9%, transparent 10%), linear-gradient(#5b6fa8, #e8a27c 58%, #3a2b3d 59%, #1f1826)",
  "radial-gradient(ellipse at 30% 90%, #16372f 0 45%, transparent 46%), radial-gradient(ellipse at 80% 100%, #0e2722 0 52%, transparent 53%), linear-gradient(#a9c7c0, #e9e2cd)",
  "linear-gradient(115deg, transparent 46%, #f4d9d0 46.5% 53%, transparent 53.5%), linear-gradient(#7a3550, #c8606a)",
  "radial-gradient(circle at 50% 62%, #cfd8ff 0 16%, transparent 17%), radial-gradient(circle at 50% 50%, #35407e, #12142b)",
];
