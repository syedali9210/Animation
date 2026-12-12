"use client";
import { useRef, type ReactNode } from "react";
import type { Face, Lens } from "@/clay";
import { LENSES, POSE } from "@/clay";
import { drawShader, sharpness } from "@/engine/gl";
import { useFrame } from "@/engine/hooks";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { fit } from "./claykit";
import { Box, FingerDot } from "./kit";
import { Shell, StatusBar } from "./phone";

/** The screen is 360 by 783, and starts this far above the piece. */
export const SCREEN = 387;

/** A phone with one thing on it. Everything inside is measured from the corner of the screen. */
export function Handset({ stage, dark = false, ink = !dark, glow, time, crowd, paint, children }: {
  stage: Stage<any>;
  /** White clock, white bar. A function if it depends what’s under them. */
  dark?: boolean | (() => readonly [clock: boolean, bar: boolean]);
  /** A dark finger in the script, for a screen that's mostly white. */
  ink?: boolean;
  /** What the screen throws on the wall behind it: a color, how much, and how far down the light is. */
  glow?: () => readonly [color: string, much: number, y: number];
  /** What time it is, if it isn't 9:41. */
  time?: () => string;
  /** How much the island's in the way of the signal. */
  crowd?: () => number;
  /** Runs every frame, with the screen. */
  paint?: (screen: HTMLDivElement) => void;
  children: ReactNode;
}) {
  const all = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const wall = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    all.current!.classList.toggle("handed-over", stage.outside);
    paint?.(screen.current!);
    const [top, bottom] = typeof dark === "function" ? dark() : [dark, dark];
    clock.current!.style.color = top ? "#fff" : "#17141f";
    bar.current!.style.background = bottom ? "#fff" : "#17141f";
    if (time) {
      const says = clock.current!.querySelector("span")!, now = time();
      if (says.textContent !== now) says.textContent = now;
    }
    if (crowd) {
      const o = String(1 - crowd()), all = clock.current!.querySelectorAll("svg");
      for (const i of [0, 1]) if (all[i].style.opacity !== o) all[i].style.opacity = o;
    }
    if (!glow) return;
    const [color, much, y] = glow();
    wall.current!.style.color = color;
    wall.current!.style.opacity = String(Math.min(1, much));
    wall.current!.style.transform = `translateY(${y}px)`;
  });
  return (
    <Box>
      <div ref={all} className="absolute inset-0">
        {glow && <div ref={wall} aria-hidden className="pointer-events-none absolute -left-[190px] -top-[787px] h-[800px] w-[740px] bg-[radial-gradient(closest-side,currentColor,transparent)]" />}
        <Shell>
          <div ref={screen} className="absolute inset-0 text-[#17141f]">
            {children}
            <div ref={clock} className="transition-colors duration-200"><StatusBar className="" /></div>
          </div>
          <span aria-hidden className="absolute left-1/2 top-[12px] z-30 h-[34px] w-[118px] -translate-x-1/2 rounded-full bg-black" />
          <span ref={bar} aria-hidden className="absolute bottom-[13px] left-1/2 z-30 h-[5px] w-[132px] -translate-x-1/2 rounded-full transition-colors duration-200" />
        </Shell>
      </div>
      <FingerDot stage={stage} ink={ink} />
    </Box>
  );
}

/* Where the pointer is, from the middle of the window. */
const eye = { x: 0, y: 0 };
if (typeof window !== "undefined")
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") Object.assign(eye, { x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 });
  }, { passive: true });

/** Turns a little to face the pointer. Call it once a frame. */
export function useLean(stage: Stage<any>) {
  const l = useRef({ x: 0, y: 0 });
  return () => {
    if (!motion.reduced) {
      l.current.x += (eye.x - l.current.x) * 0.08;
      l.current.y += (-eye.y - l.current.y) * 0.08;
    }
    stage.look = { yaw: l.current.x, pitch: l.current.y };
    return l.current;
  };
}

/** Something you print once, for a shader to bend. */
export class Print {
  private c: HTMLCanvasElement | null = null;
  private done = "";
  constructor(private w: number, private h: number, private draw: (g: CanvasRenderingContext2D, sans: string, mono: string) => void) {}
  /** Drawn at this many pixels to the point. Say something else in `as` and it's drawn again. */
  at(k: number, as = "") {
    const ready = document.fonts.status === "loaded";
    const want = `${Math.min(3, Math.max(1, Math.ceil(k * 2)) / 2)} ${ready} ${as}`;
    if (want === this.done && this.c) return this.c;
    this.done = want;
    this.c ??= document.createElement("canvas");
    const by = parseFloat(want), g = this.c.getContext("2d")!;
    this.c.width = this.w * by;
    this.c.height = this.h * by;
    this.c.dataset.version = want;
    g.scale(by, by);
    const s = getComputedStyle(document.documentElement);
    this.draw(g, s.getPropertyValue("--font-geist-sans") || "sans-serif", s.getPropertyValue("--font-geist-mono") || "monospace");
    return this.c;
  }
}

/** Something a shader paints. `pose` fills in the numbers, given how big a pixel is. */
export function Painted({ stage, face, w, h, pose, left = 0, top = 0, className = "", most = 1100, off }: {
  stage: Stage<any>; face: Face; w: number; h: number; pose: (u: Float32Array, pixel: number) => void;
  left?: number; top?: number; className?: string; most?: number;
  /** There's nothing to paint. */
  off?: () => boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const u = useRef(new Float32Array(POSE));
  useFrame(stage, () => {
    if (stage.outside) return;
    const blank = !!off?.();
    ref.current!.style.visibility = blank ? "hidden" : "";
    if (blank) return;
    const k = fit(ref.current!, w, h, stage.zoom, most, sharpness());
    pose(u.current, 0.01 / k);
    drawShader(face, ref.current!, 0, { u: u.current });
  });
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute max-w-none ${className}`} style={{ width: w, height: h, left, top }} />;
}

/** Where a shader bends a print. `pose` fills in the numbers, given how big a pixel is. */
export function Bent({ stage, lens, print, says, pose, left, top, className = "", most = 1100, off }: {
  stage: Stage<any>; lens: Lens; print: Print; pose: (u: Float32Array, pixel: number) => void;
  /** Where its corner goes. */
  left: number; top: number; className?: string; most?: number;
  /** What's on it, if that changes. */
  says?: () => string;
  /** There's nothing to paint. */
  off?: () => boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const u = useRef(new Float32Array(POSE));
  const [w, h] = LENSES[lens].room;
  useFrame(stage, () => {
    if (stage.outside || off?.()) return;
    const k = fit(ref.current!, w, h, stage.zoom, most);
    pose(u.current, 0.01 / k);
    drawShader(lens, ref.current!, 0, { u: u.current }, print.at(k, says?.()));
  });
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute max-w-none ${className}`} style={{ width: w, height: h, left, top }} />;
}

/** From the screen's points to a shader's: a hundred to the unit, from the middle, y up. */
export const sx = (x: number) => (x - 180) / 100;
export const sy = (y: number) => (391.5 - y) / 100;
