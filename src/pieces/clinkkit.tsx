"use client";
import { useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { useFrame } from "@/engine/hooks";
import { hash } from "@/engine/math";
import { Spring } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { money } from "./amount";
import { fit } from "./claykit";
import { Bent, Painted, Print } from "./handset";

/*
 * Clink is one app, and this is what it's made of.
 *
 *   A bottle cap. It's the button, then the thing you slide, then the thing you wait for, then the tick, then the present. If you
 *   want to know what to do next, look at the cap. It's usually written on it.
 *
 *   Soda. It's the only color there is, and it only ever means one thing. Orange: ready. Lime: paid. Cherry: not paid. Everything
 *   else is black or white, so you can tell from across a room how it went.
 *
 *   Two voices. Anything you need to know is in plain type. Anything that's only there to make you smile is in italics.
 */

const TAU = Math.PI * 2;

export type Flavor = "orange" | "lime" | "cherry";
/** As light, and as paint. */
export const FLAVOR: Record<Flavor, { light: readonly [number, number, number]; paint: string }> = {
  orange: { light: [3, 0.15, 0.003], paint: "#fb5a0c" },
  lime: { light: [0.025, 1.25, 0.1], paint: "#2bd95b" },
  cherry: { light: [1.9, 0.012, 0.05], paint: "#d01d3c" },
};

export const rupees = (n: number, paise = n % 1 !== 0) => money(n, paise, "₹");

/** The other voice. */
const SERIF = `"Bodoni 72", Didot, ui-serif, Georgia, serif`;
export const FUN: CSSProperties = { fontFamily: SERIF, fontStyle: "italic", fontWeight: 400, letterSpacing: "-0.022em", textShadow: "0 0 0.5em #ffffff59" };
/** Set it narrow, the way it's drawn on a label. */
export const Narrow = ({ children }: { children?: ReactNode }) => <span style={{ display: "inline-block", transform: "scaleX(.82)" }}>{children}</span>;

/** Something it's saying, what it said before that, and how far between the two it is. */
export class Line {
  said = "";
  turn = new Spring(1);
  constructor(public says: string) {}
  step(dt: number, says: string, response = 0.46) {
    if (says !== this.says) {
      this.said = this.says;
      this.says = says;
      this.turn.jump(0);
      this.turn.target = 1;
    }
    this.turn.step(dt, response, 1);
  }
}

/** What's on the cap. */
export const ON = { scan: 0, paid: 1, rupee: 2, flick: 3 } as const;
/** What it's painted with. */
export const COAT = { black: 0, flat: 2 } as const;

function printed(g: CanvasRenderingContext2D, sans: string, under: string) {
  const cell = (i: number, draw: () => void) => {
    g.save();
    g.translate(100 + 200 * (i % 3), 100 + 200 * Math.floor(i / 3));
    draw();
    g.restore();
  };
  const fun = (text: string, x: number, y: number, size: number, squeeze = 0.8) => {
    g.save();
    g.translate(x, y);
    g.scale(squeeze, 1);
    g.font = `italic 400 ${size}px ${SERIF}`;
    g.textAlign = "center";
    g.lineJoin = "round";
    g.lineWidth = size * 0.018;
    g.strokeText(text, 0, 0);
    g.fillText(text, 0, 0);
    g.restore();
  };
  const round = (text: string, r: number, size: number, space: number, below = false) => {
    g.save();
    g.font = `600 ${size}px ${sans}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const w = [...text].map((c) => g.measureText(c).width + space), all = w.reduce((a, b) => a + b, 0) / r, way = below ? -1 : 1;
    let a = (-Math.PI / 2 - all / 2) * way;
    [...text].forEach((c, i) => {
      a += (w[i] / r / 2) * way;
      g.save();
      g.translate(Math.cos(a) * r, Math.sin(a) * r);
      g.rotate(a + (Math.PI / 2) * way);
      g.fillText(c, 0, 0);
      g.restore();
      a += (w[i] / r / 2) * way;
    });
    g.restore();
  };
  g.fillStyle = g.strokeStyle = "#fff4e2";
  cell(ON.scan, () => {
    fun("Tap to", -3, -2, 56);
    fun("scan", 3, 43, 56);
    g.fillStyle = "#e8b765";
    round("CLINK", 72, 10, 4.2);
    round("A PRIZE UNDER EVERY CAP", 73, 8, 1.6, true);
  });
  cell(ON.paid, () => {
    g.lineWidth = 17;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    g.moveTo(-40, 4);
    g.lineTo(-13, 30);
    g.lineTo(42, -30);
    g.stroke();
  });
  cell(ON.rupee, () => {
    g.font = `700 108px ${sans}`;
    g.textAlign = "center";
    g.fillText("₹", 0, 38);
  });
  cell(ON.flick, () => {
    fun("Go on,", -2, -2, 54);
    fun("flick it", 0, 43, 54);
  });
  cell(4, () => {
    g.fillStyle = g.strokeStyle = "#e8400a";
    fun(under, -4, 30, under.length > 3 ? 78 : 96, 0.84);
    round("UNDER THE CAP", 72, 9.5, 2.6);
    round("YOU WON", 72, 9.5, 3, true);
  });
}

/** The cap, wherever it's got to. */
export function Cap({ stage, under, pose, at }: {
  stage: Stage<any>;
  /** What's written underneath. */
  under: () => string;
  pose: (u: Float32Array, pixel: number) => void;
  /** Where its middle is, and how much of it there is. Nothing, if it's off the screen. */
  at: () => readonly [x: number, y: number, there: number] | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const print = useMemo(() => new Print(600, 600, (g, sans) => printed(g, sans, under())), [stage]);
  useFrame(stage, () => {
    const p = at(), s = box.current!.style;
    s.visibility = p ? "" : "hidden";
    if (!p) return;
    s.transform = `translate(${p[0]}px, ${p[1]}px)`;
    s.opacity = String(p[2]);
  });
  return (
    <div ref={box} className="pointer-events-none absolute left-0 top-0 z-10">
      <Bent stage={stage} lens="cap" print={print} says={under} pose={pose} left={-150} top={-150} most={960} off={() => !at()} />
    </div>
  );
}

export const Soda = ({ stage, pose }: { stage: Stage<any>; pose: (u: Float32Array, pixel: number) => void }) => <Painted stage={stage} face="soda" w={360} h={783} most={900} pose={pose} />;

export interface Spill { x: number; y: number; r: number; age: number; many: number; wide: number; fast: number; colors: readonly string[] }

/** What gets out. It goes up, and then it comes down. */
export function Splash({ stage, read }: { stage: Stage<any>; read: () => readonly Spill[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useFrame(stage, () => {
    const el = ref.current!, all = read();
    el.style.visibility = all.length ? "" : "hidden";
    if (!all.length) return;
    const k = fit(el, 360, 783, stage.zoom, 900), g = el.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, 360, 783);
    for (const s of all) for (let i = 0; i < s.many; i++) {
      const age = s.age - hash(i * 1.9) * 0.1, life = 0.7 + 0.8 * hash(i * 5.3);
      if (age < 0 || age > life) continue;
      const a = -Math.PI / 2 + (hash(i * 3.1) - 0.5) * s.wide, far = s.r + s.fast * (0.35 + 0.65 * hash(i * 7.7)) * ((1 - Math.exp(-age * 2.4)) / 2.4);
      const x = s.x + Math.cos(a) * far, y = s.y + Math.sin(a) * far + 560 * age * age, r = (1.3 + 4.6 * hash(i * 2.7) ** 3) * (1 - 0.4 * (age / life));
      g.globalAlpha = 1 - (age / life) ** 3;
      g.fillStyle = s.colors[Math.floor(hash(i * 9.3) * s.colors.length)];
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      if (r < 2) continue;
      g.fillStyle = "#ffffffd9";
      g.beginPath();
      g.arc(x - r * 0.32, y - r * 0.36, r * 0.26, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute left-0 top-0 z-10 max-w-none" style={{ width: 360, height: 783 }} />;
}

/** The shape of a cap, to cut things out with. */
export const CROWN = `polygon(${Array.from({ length: 126 }, (_, i) => {
  const a = (i / 126) * TAU, r = 47.6 * (1 + 0.045 * Math.cos(a * 21));
  return `${(50 + r * Math.cos(a)).toFixed(2)}% ${(50 + r * Math.sin(a)).toFixed(2)}%`;
}).join(",")})`;
export const METAL = {
  gold: "conic-gradient(from 210deg, #6b3f0d, #ffe6a6, #b97a24, #fff1c9, #8a5414, #f3c877, #6b3f0d)",
  steel: "conic-gradient(from 210deg, #26262a, #6f6f76, #35353a, #84848c, #232327, #55555c, #26262a)",
};

/** A little one, for people and shops. */
export function MiniCap({ size, metal = "steel", children, className = "" }: { size: number; metal?: keyof typeof METAL; children?: ReactNode; className?: string }) {
  return (
    <span className={`relative grid shrink-0 place-items-center ${className}`} style={{ width: size, height: size }}>
      <span aria-hidden className="absolute inset-0" style={{ background: METAL[metal], clipPath: CROWN }} />
      <span aria-hidden className="absolute inset-[11%] rounded-full bg-[radial-gradient(120%_120%_at_30%_10%,#37373b,#131315_62%)] shadow-[inset_0_1px_0_#ffffff33,0_0_0_1px_#00000080]" />
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </span>
  );
}

/* And the rest of it: tiles, chips, the big white button, and who's who. */
export const TILE = "bg-[#121213] shadow-[inset_0_1px_0_#ffffff1f,inset_0_0_0_1px_#ffffff0d]";
export const CHIP = "bg-black/55 shadow-[inset_0_1px_0_#ffffff33,inset_0_0_0_1px_#ffffff1a]";
export const WHITE = "bg-white font-semibold text-black shadow-[0_0_40px_#ffffff2e]";
export const BACK = "m14.5 5-7 7 7 7";
export const CUP = "M5 9h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14.5ZM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c-.8 1 .8 1.8 0 3M12.5 3.5c-.8 1 .8 1.8 0 3";
const VERIFIED = "M12 2.6l2.3 1.7 2.8-.1.8 2.7 2.3 1.6-1 2.7 1 2.7-2.3 1.6-.8 2.7-2.8-.1L12 20l-2.3-1.9-2.8.1-.8-2.7-2.3-1.6 1-2.7-1-2.7 2.3-1.6.8-2.7 2.8.1Z";
export const Verified = () => <svg aria-hidden viewBox="0 0 24 24" className="size-[17px] shrink-0"><path d={VERIFIED} fill="#fff" /><path d="m8.4 11.4 2.5 2.4 4.7-4.8" fill="none" stroke="#0b0b0c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
