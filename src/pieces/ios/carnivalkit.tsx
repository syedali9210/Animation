"use client";
import { useRef, type CSSProperties } from "react";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import type { CarnivalSim } from "../carnival";
import { usePaint } from "./kit";

/* What chaska’s home and its carnival are both made of. */

export type At = { stage: Stage<CarnivalSim> };

export const FOREST = "#1d4a2c", QUIET = "#43564b", GREEN = "#14823f", GOLD = "#ffc940", GOLD_INK = "#3a2500";
export const wave = (t: number, over: number) => (motion.reduced ? 0 : Math.sin((t / over) * Math.PI * 2));


/** One of the app’s own drawings. */
export function Art({ n, x = 0, y = 0, w, h, style, className = "" }: { n: string; x?: number; y?: number; w: number; h: number; style?: CSSProperties; className?: string }) {
  return <img src={`/carnival/${n}.webp`} alt="" draggable={false} decoding="async" className={`pointer-events-none absolute max-w-none select-none ${className}`} style={{ left: x, top: y, width: w, height: h, ...style }} />;
}
export const Coin = ({ size }: { size: number }) => <img src="/carnival/coin.webp" alt="" draggable={false} className="shrink-0" style={{ width: size, height: size }} />;
export const Ball = ({ size }: { size: number }) => <img src="/carnival/ball.webp" alt="" draggable={false} className="shrink-0" style={{ width: size, height: size }} />;

/** Coins go up as they land, so it’s written straight onto the page. */
export function Coins({ stage }: At) {
  const el = useRef<HTMLSpanElement>(null);
  usePaint(stage, () => {
    const now = stage.sim.shown.toLocaleString("en-IN");
    if (el.current!.textContent !== now) el.current!.textContent = now;
  });
  return <span ref={el} />;
}
