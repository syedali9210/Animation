"use client";
import { useRef, type RefObject } from "react";
import { PHOTO, POSE, type Model } from "@/clay";
import { drawShader } from "@/engine/gl";
import { useFrame } from "@/engine/hooks";
import { clamp, easeOut, hexToRgb, norm } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Sim, Stage } from "@/engine/stage";
import { H, W } from "./kit";

/** A hundred points to the unit. This is what the camera is looking at, and how far down it is tilted. */
export const UNIT = 100;
export const PITCH = 0.2;
export const GRAVITY = 15;

/** Colors as light, not as screen values. */
export const light = (hex: string) => hexToRgb(hex).map((c) => c ** 2.2);

/** As many pixels as it's shown at, up to a point. */
export function fit(c: HTMLCanvasElement, w: number, h: number, zoom: number, most = 1400) {
  const k = Math.min(zoom * Math.min(window.devicePixelRatio || 1, 2), most / w);
  const pw = Math.round(w * k), ph = Math.round(h * k);
  if (c.width !== pw || c.height !== ph) {
    c.width = pw;
    c.height = ph;
  }
  return k;
}

/* Everything on the table turns a little to face the pointer. */
const eye = { x: 0, y: 0, seen: false };
if (typeof window !== "undefined") {
  window.addEventListener("pointermove", (e) => {
    eye.x = e.clientX;
    eye.y = e.clientY;
    eye.seen = e.pointerType === "mouse";
  }, { passive: true });
}

/** The photograph: a model, posed by the simulation, shot fresh every frame. */
export function Photo({ stage, model, table, pose, off, at: [cx, cy] = [W / 2, H / 2], zoom = 1, className = "", canvas }: {
  stage: Stage<any>; model: Model; table: string;
  /** How to pose it, when the simulation has more than one picture in it. */
  pose?: (u: Float32Array) => void;
  /** There's nothing in the picture, so don't take it. */
  off?: () => boolean;
  /** Where the middle of it goes. */
  at?: readonly [number, number]; zoom?: number; className?: string; canvas?: RefObject<HTMLCanvasElement | null>;
}) {
  const own = useRef<HTMLCanvasElement>(null);
  const ref = canvas ?? own;
  const u = useRef(new Float32Array(POSE));
  const cam = useRef({ yaw: 0, pitch: PITCH, rect: null as DOMRect | null, age: 0 });
  useFrame(stage, () => {
    const c = ref.current!;
    const at = cam.current;
    if (!at.rect || at.age++ > 20) {
      at.rect = c.getBoundingClientRect();
      at.age = 0;
    }
    const seen = eye.seen && !motion.reduced;
    const dx = seen ? clamp((eye.x - at.rect.x - at.rect.width / 2) / window.innerWidth, -0.6, 0.6) : 0;
    const dy = seen ? clamp((eye.y - at.rect.y - at.rect.height / 2) / window.innerHeight, -0.6, 0.6) : 0;
    at.yaw += (dx * 0.4 - at.yaw) * 0.07;
    at.pitch += (PITCH - dy * 0.12 - at.pitch) * 0.07;
    stage.look = { yaw: at.yaw, pitch: at.pitch };
    if (stage.outside) return;
    const blank = !!off?.();
    c.style.visibility = blank ? "hidden" : "";
    if (blank) return;
    const k = Math.min(stage.zoom * zoom * Math.min(window.devicePixelRatio || 1, 2), 1680 / PHOTO.w);
    const w = Math.round(PHOTO.w * k), h = Math.round(PHOTO.h * k);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const p = u.current;
    const [r, g, b] = light(table);
    p.set([at.yaw, at.pitch, 0, r, g, b]);
    if (pose) pose(p);
    else (stage.sim as ClaySim).pose(p);
    drawShader(model, c, 0, { u: p });
  });
  return (
    <canvas
      ref={ref}
      aria-hidden
      className={`pointer-events-none absolute ${className}`}
      style={{ width: PHOTO.w * zoom, height: PHOTO.h * zoom, left: cx - (PHOTO.w * zoom) / 2, top: cy - (PHOTO.h * zoom) / 2 }}
    />
  );
}

export interface ClaySim extends Sim {
  pose(u: Float32Array): void;
}

/** Something with weight: it squashes, jumps, falls and lands. */
export class Body {
  y = 0;
  vy = 0;
  squash = new Spring(1);
  /** Called on the way back down. */
  landed: (speed: number) => void = () => {};
  jump(speed: number) {
    if (motion.reduced) return;
    this.vy = speed;
    this.y += 0.0001;
    this.squash.v += speed * 0.9;
  }
  hit(speed: number) {
    this.squash.v -= speed;
  }
  step(dt: number, response: number, damping: number) {
    if (this.y > 0) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        const speed = -this.vy;
        this.y = this.vy = 0;
        this.hit(speed * 1.15);
        this.landed(speed);
      }
    }
    this.squash.step(dt, response, damping);
  }
  get scale() {
    return clamp(this.squash.x, 0.62, 1.4);
  }
}

/** Things that happen a little after other things. */
export class Later {
  private list: [wait: number, fn: () => void][] = [];
  get any() {
    return this.list.length > 0;
  }
  in(wait: number, fn: () => void) {
    this.list.push([wait, fn]);
  }
  step(dt: number) {
    const due: (() => void)[] = [];
    this.list = this.list.filter((l) => (l[0] -= dt) > 0 || !due.push(l[1]));
    due.forEach((fn) => fn());
  }
}

/** Open most of the time. */
export const blink = (t: number) => {
  const p = t % 3.1;
  return p < 0.14 ? Math.abs(p - 0.07) / 0.07 : 1;
};

/** A number that rolls like an odometer. `marks` is what goes after each place, counting from the right. */
export function Roll({ stage, read, places = 4, marks = { 3: "," } }: { stage: Stage<any>; read: () => number; places?: number; marks?: Record<number, string> }) {
  const cols = useRef<(HTMLSpanElement | null)[]>([]);
  useFrame(stage, () => {
    const n = Math.max(0, read());
    cols.current.forEach((el, k) => {
      if (!el) return;
      const unit = 10 ** k;
      const v = n / unit;
      // Each wheel only turns while the one to its right goes from nine to nothing.
      const turn = k ? Math.floor(v) + norm((n % unit) / unit, 1 - 1 / unit, 1) : v;
      el.style.transform = `translateY(${(-(turn % 10) * 100) / 11}%)`;
      el.parentElement!.style.display = k && n < unit ? "none" : "";
    });
  });
  return (
    <span className="inline-flex h-[1em] overflow-hidden leading-none tabular-nums">
      {Array.from({ length: places }, (_, i) => places - 1 - i).map((k) => (
        <span key={k} className="inline-flex h-[1em] overflow-hidden">
          <span ref={(el) => { cols.current[k] = el; }} className="flex flex-col self-start">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d, i) => <span key={i} className="h-[1em]">{d}</span>)}
          </span>
          {marks[k] && <span>{marks[k]}</span>}
        </span>
      ))}
    </span>
  );
}

/** Which way a card is turned: a little with the pointer, and a little because it's floating. */
export function leaning(stage: Stage<any>, t: number) {
  const idle = motion.reduced ? 0 : 1;
  return { lean: stage.look.yaw * 1.6 + Math.sin(t * 0.9) * 0.07 * idle, nod: (PITCH - stage.look.pitch) * 2.4 + Math.cos(t * 0.7) * 0.05 * idle };
}

/** The face of a card. `form` takes it from frosted to foil, and `shine` moves a light across it. */
export function Foil({ stage, w, h, dim = 0, read }: {
  stage: Stage<any>; w: number; h: number;
  /** How much further the dark reaches, for a card with words all the way across. */
  dim?: number;
  read: () => { off: boolean; t: number; form: number; shine: number; tint: string; flare: string };
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const u = useRef(new Float32Array(POSE));
  useFrame(stage, () => {
    const s = read(), c = ref.current!;
    if (s.off || stage.outside) return;
    const k = Math.min(stage.zoom * Math.min(window.devicePixelRatio || 1, 2), 3);
    if (c.width !== Math.round(w * k)) {
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
    }
    const { lean, nod } = leaning(stage, s.t);
    u.current.set([s.t * 1.4, lean * 1.1 - dim, nod - dim, s.shine, w / h, easeOut(s.form), ...light(s.tint), ...light(s.flare)]);
    drawShader("foil", c, 0, { u: u.current });
  });
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 size-full rounded-[inherit]" />;
}

/** A card: lit along its top edge, and a little off the page. */
export const CARD = "absolute left-0 top-0 overflow-hidden will-change-transform text-white shadow-[inset_0_1px_0_rgba(255,255,255,.5),inset_0_0_0_1px_rgba(255,255,255,.16)]";
