"use client";
import { useRef, type ReactNode } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { CROWN } from "./clinkkit";
import { Painted } from "./handset";
import { Box, type Finger } from "./kit";

/** A Mac's screen is 800 by 500. This is where its corner is, from the piece's own. */
export const DESK = { x: -220, y: -130, w: 800, h: 500 };
/** All of it, and somewhere to put it. */
export const DESKTOP = { x: -248, y: -158, w: 856, h: 556 };
/** Most of the way down, a menu bar. */
export const MENU = 28;

const ARROW = "M1.5 1.5v16.2l3.9-3.6 2.6 6 3.1-1.3-2.6-5.9 5.5-.3Z";

/** What the script's pointing with. `plus` is whether it's about to copy something. */
function Pointer({ stage, plus }: { stage: Stage<any>; plus?: () => boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const badge = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const f: Finger = stage.sim.finger, s = ref.current!.style;
    s.opacity = stage.mode === "demo" && !motion.reduced ? String(clamp(f.o.x, 0, 1)) : "0";
    s.transform = `translate(${f.x.x}px, ${f.y.x}px) scale(${1 - f.p.x * 0.08})`;
    if (badge.current) badge.current.style.scale = plus!() ? "1" : "0";
  });
  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute -left-[1.5px] -top-[1.5px] z-30 origin-top-left opacity-0">
      <svg viewBox="0 0 16 22" width={17} height={23} className="overflow-visible drop-shadow-[0_2px_3px_rgba(0,0,0,.5)]"><path d={ARROW} fill="#000" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
      {plus && (
        <span ref={badge} className="absolute left-[12px] top-[15px] grid size-[15px] place-items-center rounded-full bg-[#28c840] shadow-[0_1px_2px_#0006] transition-[scale] duration-100">
          <svg viewBox="0 0 10 10" className="size-[9px]"><path d="M5 1v8M1 5h8" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </span>
      )}
    </span>
  );
}

/** A Mac, with one thing open on it. Everything inside is measured from the corner of the screen. */
export function Desk({ stage, app, menus = ["File", "Edit", "View"], wallpaper, glow, paint, plus, over, children }: {
  stage: Stage<any>;
  /** Whose menu bar it is. */
  app: string;
  menus?: readonly string[];
  /** The numbers for the light behind everything. */
  wallpaper: (u: Float32Array, pixel: number) => void;
  /** What the screen throws on the wall behind it: a color, and how much. */
  glow: () => readonly [color: string, much: number];
  /** Runs every frame, with the screen. */
  paint?: (screen: HTMLDivElement) => void;
  plus?: () => boolean;
  /** Not on the screen at all. In front of it. */
  over?: ReactNode;
  children: ReactNode;
}) {
  const screen = useRef<HTMLDivElement>(null);
  const wall = useRef<HTMLDivElement>(null);
  useFrame(stage, () => {
    paint?.(screen.current!);
    const [color, much] = glow();
    wall.current!.style.color = color;
    wall.current!.style.opacity = String(clamp(much, 0, 1));
  });
  return (
    <Box>
      <div ref={wall} aria-hidden className="pointer-events-none absolute -left-[420px] -top-[420px] h-[1080px] w-[1200px] bg-[radial-gradient(closest-side,currentColor,transparent)]" />
      <div className="absolute" style={{ left: DESK.x - 10, top: DESK.y - 10, width: DESK.w + 20, height: DESK.h + 20 }}>
        <div className="absolute inset-0 rounded-[28px] bg-[#08070a] shadow-[inset_0_0_0_1.5px_#77747e,inset_0_0_0_3.5px_#2c2a30,inset_0_0_3px_4px_#000,0_60px_80px_-40px_rgba(0,0,0,.6),0_20px_44px_-20px_rgba(0,0,0,.4)]" />
        <div ref={screen} className="absolute inset-[10px] isolate overflow-hidden rounded-[18px] bg-black text-white">
          <Painted stage={stage} face="wallpaper" w={DESK.w} h={DESK.h} most={1000} pose={wallpaper} />
          {children}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-30 flex h-[28px] items-center gap-[16px] bg-black/30 px-[16px] text-[13px] leading-none">
            <span className="size-[14px] bg-white" style={{ clipPath: CROWN }} />
            <span className="font-semibold">{app}</span>
            {menus.map((m) => <span key={m} className="font-medium text-white/90">{m}</span>)}
            <span className="ml-auto flex items-center gap-[12px]">
              <svg viewBox="0 0 27 13" className="h-[12px]"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".5" /><rect x="2" y="2" width="17" height="9" rx="2.5" fill="currentColor" /><path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="currentColor" opacity=".5" /></svg>
              <svg viewBox="0 0 17 12" className="h-[12px]" fill="currentColor"><path d="M8.5 2.3c2.3 0 4.4.9 6 2.4.1.1.3.1.4 0l1.1-1.2c.2-.1.2-.4 0-.5a10.9 10.9 0 0 0-15 0c-.2.1-.2.4 0 .5l1.1 1.2c.1.1.3.1.4 0a8.6 8.6 0 0 1 6-2.4Zm0 3.8c1.3 0 2.5.5 3.4 1.3.2.2.4.2.5 0l1.2-1.2c.1-.1.1-.4 0-.5a7.4 7.4 0 0 0-10.2 0c-.1.1-.1.4 0 .5l1.2 1.2c.1.2.3.2.5 0 .9-.8 2.1-1.3 3.4-1.3Zm2.3 3c.1-.2.1-.4 0-.6a3.5 3.5 0 0 0-4.6 0c-.1.2-.1.4 0 .6l2 2c.2.2.4.2.6 0l2-2Z" /></svg>
              <span className="font-medium tabular-nums">Tue 9:41</span>
            </span>
          </div>
          <span aria-hidden className="pointer-events-none absolute left-1/2 top-0 z-30 h-[26px] w-[124px] -translate-x-1/2 rounded-b-[11px] bg-[#08070a]" />
        </div>
      </div>
      {over}
      <Pointer stage={stage} plus={plus} />
    </Box>
  );
}

/** The three buttons every window has. They're only for show. */
export const Lights = () => (
  <span aria-hidden className="pointer-events-none absolute left-[18px] top-[18px] flex gap-[8px]">
    {[0, 1, 2].map((i) => <span key={i} className="size-[12px] rounded-full bg-white/20" />)}
  </span>
);

/** What a window's made of. */
export const WINDOW = "shadow-[0_0_0_1px_#000000b3,0_36px_70px_-18px_rgba(0,0,0,.85),0_12px_28px_-12px_rgba(0,0,0,.7)]";
/** The light along the edge of it, on top of whatever's inside. */
export const EDGE = "pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_0_#ffffff38,inset_0_0_0_1px_#ffffff17]";

/** From the piece's own points to the screen's, and back. */
export const onDesk = (x: number, y: number) => [x - DESK.x, y - DESK.y] as const;
export const offDesk = (x: number, y: number) => [x + DESK.x, y + DESK.y] as const;
