"use client";
import { useRef, type CSSProperties } from "react";
import { clamp, hash } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Sim, Stage } from "@/engine/stage";
import { fit } from "../claykit";
import { K, overshoot, usePaint } from "./kit";
import type { Sign } from "./letters";

/** The same random number every time. */
export const dice = (i: number, k: number) => hash(i + k * 2.45);

/** Something painted by hand, in points. `now` is what it looks like: the same again and it isn't painted again, false and there's nothing there. */
export function Sketch<S extends Sim>({ stage, w, h, now, draw, most = 1100, className = "", style }: {
  stage: Stage<S>; w: number; h: number; now: (sim: S) => string | number | false; draw: (g: CanvasRenderingContext2D, sim: S, k: number) => void;
  most?: number; className?: string; style?: CSSProperties;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const was = useRef("");
  usePaint(stage, () => {
    const c = ref.current!, as = now(stage.sim);
    if (as === false) {
      if (was.current !== "off") c.style.visibility = "hidden";
      was.current = "off";
      return;
    }
    const k = fit(c, w, h, stage.zoom * K, most), look = `${as} ${k.toFixed(2)}`;
    if (look === was.current) return;
    if (was.current === "off") c.style.visibility = "";
    was.current = look;
    const g = c.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    draw(g, stage.sim, k);
  });
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute max-w-none ${className}`} style={{ width: w, height: h, ...style }} />;
}

/* ----------------------------------------------------------------- lettering */

interface Letter { path: Path2D; x: number; y: number; row: number; edges: [number, number][][] }
const CUT = new Map<Sign, Letter[]>();

/** An outline, as short straight lines. */
function trace(d: string) {
  const all: [number, number][][] = [];
  let now: [number, number][] = [];
  for (const [, op, rest] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number), [x, y] = now.at(-1) ?? [0, 0];
    if (op === "M") all.push((now = [[n[0], n[1]]]));
    else if (op === "L") now.push([n[0], n[1]]);
    else if (op === "Z") now.push(now[0]);
    else for (let i = 1, many = op === "Q" ? 5 : 8; i <= many; i++) {
      const t = i / many, u = 1 - t;
      now.push(op === "Q"
        ? [u * u * x + 2 * u * t * n[0] + t * t * n[2], u * u * y + 2 * u * t * n[1] + t * t * n[3]]
        : [u ** 3 * x + 3 * u * u * t * n[0] + 3 * u * t * t * n[2] + t ** 3 * n[4], u ** 3 * y + 3 * u * u * t * n[1] + 3 * u * t * t * n[3] + t ** 3 * n[5]]);
    }
  }
  return all;
}
function cut(sign: Sign) {
  let list = CUT.get(sign);
  if (!list) {
    list = sign.letters.map(([d, x, y, row]) => ({ path: new Path2D(d as string), x: +x, y: +y, row: +row, edges: trace(d as string) }));
    CUT.set(sign, list);
  }
  return list;
}

export interface SlabLook {
  /** One for each line. */
  faces: string[]; edge: string;
  /** The sides, close to you and far away. */
  near: string; far: string;
  /** The sides run to a point this far under the lettering, and go this much of the way. */
  drop: number; depth: number;
}
/** Lettering that pops up letter by letter, then comes out of the wall at you. */
export function Slab<S extends Sim>({ stage, sign, look, time, className, style }: { stage: Stage<S>; sign: Sign; look: SlabLook; /** Seconds since it started. */ time: (sim: S) => number; className?: string; style?: CSSProperties }) {
  const { faces, edge, near, far, drop, depth } = look;
  const at = (sim: S) => (motion.reduced ? 1.5 : clamp(time(sim), 0, 1.5));
  return (
    <Sketch
      stage={stage} w={sign.w + 60} h={sign.h + 36 + drop * depth * 1.12} className={className} style={style}
      now={(sim) => at(sim) > 0 && at(sim).toFixed(3)}
      draw={(g, sim) => {
        const t = at(sim), out = t > 0.5 ? depth * overshoot((t - 0.5) / 0.5, 1.2) : 0, s = 1 - out, tx = sign.w / 2, ty = sign.h + drop;
        g.translate(30, 20);
        const sides = new Path2D(), up: [Letter, number, number][] = [];
        const quad = (ax: number, ay: number, bx: number, by: number) => {
          const cx = tx + (bx - tx) * s, cy = ty + (by - ty) * s, dx = tx + (ax - tx) * s, dy = ty + (ay - ty) * s;
          // All the same way round, so where they cross they don't cut holes in each other.
          const turns = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) >= 0;
          sides.moveTo(ax, ay);
          if (turns) (sides.lineTo(bx, by), sides.lineTo(cx, cy), sides.lineTo(dx, dy));
          else (sides.lineTo(dx, dy), sides.lineTo(cx, cy), sides.lineTo(bx, by));
          sides.closePath();
        };
        cut(sign).forEach((l, i) => {
          const u = (t - i * 0.034) / 0.42;
          if (u <= 0) return;
          const k = overshoot(u, 2.2), turn = (1 - Math.min(u, 1)) * (i % 2 ? 0.4 : -0.4);
          up.push([l, k, turn]);
          if (out < 0.001) return;
          const c = Math.cos(turn) * k, n = Math.sin(turn) * k;
          for (const line of l.edges) {
            let px = 0, py = 0;
            line.forEach(([x, y], j) => {
              const qx = l.x + (x - l.x) * c - (y - l.y) * n, qy = l.y + (x - l.x) * n + (y - l.y) * c;
              if (j) quad(px, py, qx, qy);
              px = qx;
              py = qy;
            });
          }
        });
        if (out > 0.001) {
          if (depth > 0.3) quad(sign.ground[0][0], sign.ground[0][1], sign.ground[1][0], sign.ground[1][1]);
          const paint = g.createLinearGradient(0, sign.h * 0.3, 0, ty - (ty - sign.h) * s);
          paint.addColorStop(0, near);
          paint.addColorStop(1, far);
          g.fillStyle = paint;
          g.fill(sides);
        }
        const each = (fn: (l: Letter) => void) => up.forEach(([l, k, turn]) => {
          g.save();
          g.translate(l.x, l.y);
          g.rotate(turn);
          g.scale(k, k);
          g.translate(-l.x, -l.y);
          fn(l);
          g.restore();
        });
        g.lineWidth = 5;
        g.lineJoin = "round";
        g.strokeStyle = edge;
        each((l) => g.stroke(l.path));
        each((l) => {
          g.fillStyle = faces[Math.min(l.row, faces.length - 1)];
          g.fill(l.path);
        });
      }}
    />
  );
}

/** A glass tube bent into words, and lit. `glow` is how lit. */
export function Neon<S extends Sim>({ stage, sign, color, core, glow, left, top }: { stage: Stage<S>; sign: Sign; color: string; core: string; glow: (sim: S) => number; left: number; top: number }) {
  const lit = useRef<HTMLDivElement>(null), off = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const g = glow(stage.sim);
    lit.current!.style.opacity = String(g);
    off.current!.style.opacity = String(1 - g * 0.9);
  });
  const pad = 34, at = { w: sign.w + pad * 2, h: sign.h + pad * 2 };
  const tube = (g: CanvasRenderingContext2D) => {
    g.translate(pad, pad);
    g.lineJoin = "round";
    return new Path2D(sign.tube!);
  };
  return (
    <div aria-hidden className="pointer-events-none absolute" style={{ left: left - pad, top: top - pad }}>
      <div ref={off}>
        <Sketch stage={stage} {...at} now={() => 1} className="left-0 top-0" draw={(g) => {
          const p = tube(g);
          g.lineWidth = 3;
          g.strokeStyle = "#46507f";
          g.stroke(p);
        }} />
      </div>
      <div ref={lit}>
        <Sketch stage={stage} {...at} now={() => 1} className="left-0 top-0" draw={(g, _, k) => {
          const p = tube(g);
          g.strokeStyle = g.shadowColor = color;
          for (const [wide, blur, much] of [[9, 26, 0.5], [6, 10, 0.8]]) {
            g.globalAlpha = much;
            g.lineWidth = wide;
            g.shadowBlur = blur * k;
            g.stroke(p);
          }
          g.globalAlpha = 1;
          g.shadowBlur = 0;
          g.lineWidth = 4.5;
          g.stroke(p);
          g.lineWidth = 1.8;
          g.strokeStyle = core;
          g.stroke(p);
        }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- weather */

/** Steam off something hot. */
export function Steam<S extends Sim>({ stage, w, h, left, top, much = 0.7, on = () => true }: { stage: Stage<S>; w: number; h: number; left: number; top: number; much?: number; on?: (sim: S) => boolean }) {
  const puff = useRef<HTMLCanvasElement | null>(null);
  return (
    <Sketch
      stage={stage} w={w} h={h} most={w * 1.4} style={{ left, top }}
      now={(sim) => on(sim) && (motion.reduced ? 1 : (sim as any).t)}
      draw={(g, sim) => {
        if (!puff.current) {
          const c = (puff.current = document.createElement("canvas")), p = (c.width = c.height = 64, c.getContext("2d")!), r = p.createRadialGradient(32, 32, 0, 32, 32, 32);
          r.addColorStop(0, "rgba(255,255,255,.5)");
          r.addColorStop(0.45, "rgba(255,255,255,.2)");
          r.addColorStop(1, "rgba(255,255,255,0)");
          p.fillStyle = r;
          p.fillRect(0, 0, 64, 64);
        }
        const t = (sim as any).t as number;
        for (let i = 0; i < 16; i++) {
          const u = (t * (0.16 + 0.05 * dice(i, 3)) + dice(i, 1)) % 1, side = dice(i, 2) - 0.5;
          const x = w / 2 + side * w * 0.36 * (0.6 + u * 0.7) + Math.sin(u * 5 + i * 1.7 + t * 0.5) * w * 0.09 * u, y = h * (0.97 - u * 0.86), r = w * (0.09 + 0.2 * u);
          g.globalAlpha = much * Math.min(1, u * 5) * (1 - u) ** 1.5 * 0.85;
          g.save();
          g.translate(x, y);
          g.rotate(Math.sin(u * 4 + i) * 0.5);
          g.scale(0.62, 1.5);
          g.drawImage(puff.current, -r, -r, r * 2, r * 2);
          g.restore();
        }
        g.globalAlpha = 1;
      }}
    />
  );
}

/** Rain, across whatever it's over. */
export function Rain<S extends Sim>({ stage, w, h, ink = "255,255,255", on = () => true, className }: { stage: Stage<S>; w: number; h: number; ink?: string; on?: (sim: S) => boolean; className?: string }) {
  return (
    <Sketch
      stage={stage} w={w} h={h} most={700} className={className}
      now={(sim) => on(sim) && (motion.reduced ? 1 : (sim as any).t)}
      draw={(g, sim) => {
        const t = (sim as any).t as number;
        g.lineWidth = 1.4;
        g.lineCap = "round";
        for (let i = 0; i < 60; i++) {
          const c = dice(i, 6), fall = (dice(i, 5) + t * (0.9 + 0.6 * c)) % 1, x = dice(i, 4) * (w + 60) - fall * 40, y = fall * (h + 60) - 30, long = 12 + 10 * c;
          g.strokeStyle = `rgba(${ink},${0.22 + 0.2 * c})`;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - long * 0.1, y + long);
          g.stroke();
        }
      }}
    />
  );
}

/** Sparks off a fire. */
export function Embers<S extends Sim>({ stage, w, h, on }: { stage: Stage<S>; w: number; h: number; on: (sim: S) => boolean }) {
  return (
    <Sketch
      stage={stage} w={w} h={h} most={700} className="left-0 top-0"
      now={(sim) => on(sim) && (motion.reduced ? 1 : (sim as any).t)}
      draw={(g, sim) => {
        const t = (sim as any).t as number;
        for (let i = 0; i < 34; i++) {
          const u = ((t + dice(i, 52) * 9) / (2.6 + 2.4 * dice(i, 51))) % 1, r = 0.8 + 1.5 * dice(i, 55);
          g.globalAlpha = clamp(Math.min(u * 6, 1) * (1 - u) * (0.6 + 0.4 * Math.sin(t * 9 + i)), 0, 1);
          g.fillStyle = dice(i, 56) > 0.4 ? "#ffa23a" : "#ffd98a";
          g.beginPath();
          g.arc(w * (0.42 + 0.6 * dice(i, 53)) + Math.sin(u * 7 + dice(i, 54) * 6) * 10 - u * 26, h * (1.05 - u * 1.15), r, 0, 7);
          g.fill();
        }
        g.globalAlpha = 1;
      }}
    />
  );
}

/** Sugar syrup running down from the top edge. `grown` is how far down it's got. */
const DRIPS = [[0.055, 46, 9], [0.17, 20, 7], [0.29, 66, 11], [0.44, 15, 6.5], [0.6, 30, 8], [0.77, 58, 10.5], [0.925, 24, 7.5]];
export function Syrup<S extends Sim>({ stage, w, h, grown }: { stage: Stage<S>; w: number; h: number; grown: (sim: S) => number }) {
  return (
    <Sketch
      stage={stage} w={w} h={h} className="left-0 top-0"
      now={(sim) => (motion.reduced ? 1 : `${grown(sim).toFixed(3)} ${(sim as any).t}`)}
      draw={(g, sim) => {
        const t = motion.reduced ? 0 : ((sim as any).t as number), much = motion.reduced ? 1 : grown(sim), edge = 7;
        const run = new Path2D();
        run.moveTo(0, 0);
        run.lineTo(0, edge);
        const tips: [number, number, number][] = [];
        DRIPS.forEach(([at, long, r], i) => {
          const x = w * at, reach = long * much * (0.86 + 0.14 * Math.sin(t * (0.5 + 0.13 * i) + i * 2.1)), tip = edge + Math.max(reach, 1), f = Math.min(13, reach * 0.7);
          const neck = r * 0.82, low = Math.max(edge + f, tip - r * 1.2);
          run.lineTo(x - neck - f, edge);
          run.quadraticCurveTo(x - neck, edge, x - neck, edge + f);
          run.bezierCurveTo(x - neck, low, x - r, low, x - r, tip - r * 0.2);
          run.bezierCurveTo(x - r, tip + r * 0.9, x + r, tip + r * 0.9, x + r, tip - r * 0.2);
          run.bezierCurveTo(x + r, low, x + neck, low, x + neck, edge + f);
          run.quadraticCurveTo(x + neck, edge, x + neck + f, edge);
          tips.push([x, tip, r]);
        });
        run.lineTo(w, edge);
        run.lineTo(w, 0);
        run.closePath();
        // Two of them let go of a drop now and then.
        const drop = (k: number) => {
          const [x, tip, r] = tips[k ? 5 : 2], lap = k ? 4.3 : 3.4, u = (((t + k * 1.7) / lap) % 1) * lap, fall = Math.max(u - 1.1, 0);
          if (much < 0.95 || !fall) return;
          const y = tip + 4 + 460 * fall * fall, big = r * 0.62;
          run.moveTo(x + big, y);
          run.ellipse(x, y, big, big * (1 + Math.min(fall * 1.6, 0.6)), 0, 0, 7);
        };
        if (!motion.reduced) (drop(0), drop(1));
        const honey = g.createLinearGradient(0, 0, 0, 84);
        honey.addColorStop(0, "#f2a61c");
        honey.addColorStop(0.55, "#eda016");
        honey.addColorStop(1, "#f7b735");
        g.fillStyle = honey;
        g.fill(run);
        g.save();
        g.clip(run);
        g.lineJoin = "round";
        g.lineWidth = 5;
        g.strokeStyle = "rgba(171,96,2,.34)";
        g.stroke(run);
        g.lineWidth = 2.5;
        g.strokeStyle = "rgba(255,226,130,.75)";
        g.translate(0, -2.5);
        g.stroke(run);
        g.restore();
        g.lineCap = "round";
        g.lineWidth = 2.4;
        g.strokeStyle = "rgba(255,255,255,.78)";
        for (const [x, tip, r] of tips) {
          if (tip - edge < 20) continue;
          g.beginPath();
          g.moveTo(x - r * 0.42, tip - Math.min(r * 1.7, tip - edge - 8));
          g.lineTo(x - r * 0.46, tip - r * 0.35);
          g.stroke();
        }
      }}
    />
  );
}

/** Rooftops at night: some stars, two rows of buildings, and whoever's still up. */
export function Town<S extends Sim>({ stage, w, h }: { stage: Stage<S>; w: number; h: number }) {
  return (
    <Sketch
      stage={stage} w={w} h={h} now={() => 1} className="left-0 top-0"
      draw={(g) => {
        for (let i = 0; i < 42; i++) {
          g.fillStyle = `rgba(255,255,255,${0.25 + 0.5 * dice(i, 14)})`;
          g.beginPath();
          g.arc(dice(i, 11) * w, dice(i, 12) * h * 0.6, 0.5 + dice(i, 13) * 0.9, 0, 7);
          g.fill();
        }
        const tall = 150;
        for (const [seed, low, high, ink] of [[4, 0.36, 0.72, "#1a2148"], [9, 0.18, 0.46, "#0a0e26"]] as const) {
          g.fillStyle = ink;
          for (let x = -8, i = 0; x < w; i++) {
            const wide = 28 + 36 * dice(i, seed), up = h - tall * (low + (high - low) * dice(i, seed + 1));
            g.fillRect(x, up, wide + 1, h - up);
            // A water tank on one roof, an aerial on another.
            if (dice(i, seed + 2) > 0.5) {
              g.beginPath();
              g.roundRect(x + wide * 0.2, up - 12, 15, 10, 2.5);
              g.fill();
              g.fillRect(x + wide * 0.2 + 2, up - 3, 2, 3);
              g.fillRect(x + wide * 0.2 + 11, up - 3, 2, 3);
            } else if (dice(i, seed + 3) > 0.5) {
              g.fillRect(x + wide * 0.7, up - 18, 1.5, 18);
              g.fillRect(x + wide * 0.7 - 5, up - 15, 11.5, 1.5);
              g.fillRect(x + wide * 0.7 - 3, up - 11, 7.5, 1.5);
            }
            x += wide;
          }
        }
        g.globalAlpha = 0.85;
        for (let i = 0; i < 26; i++) {
          g.fillStyle = dice(i, 23) > 0.3 ? "#ffcf7a" : "#a9c4ff";
          g.fillRect(Math.round((dice(i, 21) * w) / 9) * 9, h - tall + Math.round((tall * (0.58 + 0.34 * dice(i, 22))) / 11) * 11, 4, 5.5);
        }
        g.globalAlpha = 1;
      }}
    />
  );
}
