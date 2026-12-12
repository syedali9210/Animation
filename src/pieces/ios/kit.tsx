"use client";
import { usePathname } from "next/navigation";
import { lazy, Suspense, useEffect, useLayoutEffect, useReducer, useRef, type ComponentProps, type ComponentType, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { useFrame } from "@/engine/hooks";
import { bezier, clamp, type Bezier } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Demo, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { RING, SYSTEM } from "../appkit";
import { Later } from "../claykit";
import { Handset, SCREEN } from "../handset";
import { Finger, H, W } from "../kit";

/*
 * The screens from the iPhone app.
 *
 * They're laid out in the phone's own points, 402 by 874, which are the ones the SwiftUI uses, and then shrunk to fit
 * the phone on this page.
 */
export const WIDE = 402, HIGH = 874, K = W / WIDE;

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* ---------------------------------------------------------------- what moves */

/** The finger in the script, in the phone's points. */
export class Hand extends Finger {
  constructor() {
    super(W / 2, H);
  }
  go(x: number, y: number) {
    this.to(x * K, y * K - SCREEN);
  }
  put(x: number, y: number) {
    this.at(x * K, y * K - SCREEN);
  }
}

/** What every one of these screens is. `rev` goes up when something changes that isn't only moving. */
export abstract class Screen implements Sim {
  finger = new Hand();
  cue?: (name: string, p?: number) => void;
  t = 0;
  rev = 0;
  soon = new Later();
  /** How long ago somebody touched it. */
  private since = 99;
  constructor(readonly values: Values) {}

  /** People read these, so the script leaves them alone for a while. */
  get busy() {
    return this.since < 9 || this.mid;
  }
  /** In the middle of something. */
  protected get mid() {
    return false;
  }
  touched() {
    this.since = 0;
  }
  cancel() {
    this.finger.show(false);
    this.finger.press(false);
    this.touched();
  }
  step(dt: number) {
    this.t += dt;
    this.since += dt;
    this.finger.step(dt);
    this.soon.step(dt);
    this.move(dt);
  }
  protected abstract move(dt: number): void;

  /** Back to how it started, behind a quick fade. */
  protected become(fresh: this) {
    const { finger, cue, rev, since } = this;
    Object.assign(this, fresh, { finger, cue, since, rev: rev + 1 });
    motion.jumped = true;
  }
}

/** A spring from 0 to 1, `t` seconds after it set off. */
export function sprung(t: number, response: number, damping: number) {
  if (t <= 0) return 0;
  if (motion.reduced) return 1;
  const w = (2 * Math.PI) / response;
  if (damping > 0.999) return 1 - Math.exp(-w * t) * (1 + w * t);
  const d = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(d * t) + ((damping * w) / d) * Math.sin(d * t));
}

/** Through a few values in turn: how long each takes to reach, then what it is. The last one is sprung. */
export function keys(t: number, from: number, list: readonly (readonly [secs: number, to: number])[]) {
  let at = from;
  for (const [i, [secs, to]] of list.entries()) {
    if (t <= 0) return at;
    if (i === list.length - 1) return at + (to - at) * sprung(t, secs, 0.6);
    if (t < secs) {
      const p = t / secs;
      return at + (to - at) * p * p * (3 - 2 * p);
    }
    t -= secs;
    at = to;
  }
  return at;
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** Goes past and comes back. */
export const overshoot = (u: number, much = 1.7) => {
  const x = clamp(u, 0, 1) - 1;
  return 1 + (much + 1) * x * x * x + much * x * x;
};
/** 1,142, grouped the Indian way. */
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const GLIDE = bezier([0.45, 0, 0.2, 1] as Bezier);
const SOFT = 0.55;

/** Something you scroll. It stays with your finger, coasts when you let go, and gives a little past either end. */
export class Scroll {
  x = 0;
  v = 0;
  held = false;
  private raw = 0;
  private trip = new Tween(0);
  private edge = new Spring(0);
  private isOver = false;
  /** How far it goes, and how much of it you can see. The page says, once it's been measured. */
  constructor(public max = 0, public view = 700) {}

  private give(raw: number) {
    const d = this.view, pull = (o: number) => (1 - 1 / ((o * SOFT) / d + 1)) * d;
    return raw < 0 ? -pull(-raw) : raw > this.max ? this.max + pull(raw - this.max) : raw;
  }
  /** Where the finger would have to be, for it to be here. */
  private take(x: number) {
    const d = this.view, push = (o: number) => ((1 / (1 - Math.min(o, d * 0.9) / d) - 1) * d) / SOFT;
    return x < 0 ? -push(-x) : x > this.max ? this.max + push(x - this.max) : x;
  }
  grab() {
    this.held = true;
    this.v = 0;
    this.isOver = false;
    this.trip.jump(this.x);
    this.raw = this.take(this.x);
  }
  drag(by: number) {
    this.raw += by;
    this.x = this.give(this.raw);
  }
  drop(v: number) {
    this.held = false;
    this.v = Math.abs(v) < 40 ? 0 : clamp(v, -6000, 6000);
  }
  wheel(by: number) {
    this.grab();
    this.held = false;
    this.x = clamp(this.x + by, 0, this.max);
  }
  glide(to: number, secs = 0.7) {
    this.grab();
    this.held = false;
    this.trip.go(clamp(to, 0, this.max), secs, GLIDE);
  }
  jump(to: number) {
    this.grab();
    this.held = false;
    this.x = to;
    this.trip.jump(to);
  }
  get moving() {
    return this.held || Math.abs(this.v) > 24 || !this.trip.done;
  }
  step(dt: number) {
    if (this.held) return;
    if (!this.trip.done) {
      this.trip.step(dt);
      this.x = this.trip.x;
      return;
    }
    const end = this.x < 0 ? 0 : this.x > this.max ? this.max : null;
    if (end !== null || this.isOver) {
      const to = end ?? clamp(this.x, 0, this.max);
      if (!this.isOver) {
        this.isOver = true;
        this.edge.x = this.x - to;
        this.edge.v = this.v;
        this.edge.target = 0;
      }
      this.edge.step(dt, 0.42, 1);
      this.x = to + this.edge.x;
      if (this.edge.done) {
        this.isOver = false;
        this.x = to;
      }
      this.v = 0;
      return;
    }
    if (!this.v) return;
    this.x += this.v * dt;
    this.v *= Math.exp(-2.002 * dt);
    if (Math.abs(this.v) < 8) this.v = 0;
  }
}

type Place = readonly [x: number, y: number];
/** What the script can do with a finger. Places are in the phone's points, or worked out when the time comes. */
export function hands(d: Demo, finger: Hand) {
  const here = (p: Place | (() => Place)) => (typeof p === "function" ? p() : p);
  return {
    tap(t: number, place: Place | (() => Place), act: () => void) {
      d.at(t - 0.5, () => {
        const [x, y] = here(place);
        finger.put(x + 44, y + 64);
        finger.go(x, y);
        finger.show(true);
      });
      d.during(t - 0.2, t, () => finger.go(...here(place)));
      d.at(t, () => finger.press(true));
      d.at(t + 0.13, () => {
        finger.press(false);
        act();
      });
      d.at(t + 0.4, () => finger.show(false));
    },
    /** Down at one place, up at another. */
    drag(t: number, secs: number, from: Place, to: Place, on: { down?(x: number, y: number): void; move?(x: number, y: number): void; up?(): void } = {}, hold = 0) {
      d.at(t - 0.5, () => {
        finger.put(from[0] + 40, from[1] + 60);
        finger.go(...from);
        finger.show(true);
      });
      d.at(t, () => {
        finger.press(true);
        on.down?.(...from);
      });
      d.during(t + 0.06, t + 0.06 + secs, (p) => {
        const k = smooth(p), x = mix(from[0], to[0], k), y = mix(from[1], to[1], k);
        finger.put(x, y);
        on.move?.(x, y);
      });
      d.at(t + 0.1 + secs + hold, () => {
        finger.press(false);
        finger.show(false);
        on.up?.();
      });
    },
    /** A flick, and where it ends up. */
    flick(t: number, from: Place, scroll: () => Scroll, to: number, secs = 0.9, across = false) {
      d.at(t - 0.4, () => {
        finger.put(...from);
        finger.show(true);
      });
      d.at(t, () => {
        finger.press(true);
        const s = scroll(), way = Math.sign(s.x - clamp(to, 0, s.max)) || -1;
        finger.go(from[0] + (across ? way * 190 : 0), from[1] + (across ? 0 : way * 190));
        s.glide(to, secs);
      });
      d.at(t + 0.34, () => {
        finger.press(false);
        finger.show(false);
      });
    },
  };
}

/* --------------------------------------------------------------- what's drawn */

/** Draws again when something changes that isn't only moving, or when the whole thing starts over. */
export function useRev<S extends Screen>(stage: Stage<S>): S {
  const [, again] = useReducer((n: number) => n + 1, 0);
  const seen = useRef<[S, number]>([stage.sim, stage.sim.rev]);
  useFrame(stage, () => {
    const { sim } = stage;
    if (seen.current[0] === sim && seen.current[1] === sim.rev) return;
    seen.current = [sim, sim.rev];
    again();
  });
  return stage.sim;
}

/** Every frame, and straight after anything's been drawn again. */
export function usePaint(stage: Stage<any>, paint: () => void) {
  useFrame(stage, paint);
  useIso(paint);
}

/** On its own page, rather than one of many on the wall or a picture in a story. */
export const useAlone = () => (usePathname() ?? "").startsWith("/play");

export interface Pose { x?: number; y?: number; s?: number; sx?: number; sy?: number; r?: number; o?: number }
/** Something that moves. Where to, every frame. */
export function Move<S extends Sim>({ stage, to, style, children, ...rest }: { stage: Stage<S>; to: (sim: S) => Pose } & ComponentProps<"div">) {
  const el = useRef<HTMLDivElement>(null);
  usePaint(stage, () => pose(el.current, to(stage.sim)));
  return <div ref={el} style={style} {...rest}>{children}</div>;
}

export function pose(el: HTMLElement | SVGElement | null, { x = 0, y = 0, s = 1, sx = s, sy = s, r = 0, o }: Pose) {
  if (!el) return;
  const t = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${r ? ` rotate(${r.toFixed(2)}deg)` : ""}${sx !== 1 || sy !== 1 ? ` scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` : ""}`;
  if (el.style.transform !== t) el.style.transform = t;
  if (o === undefined) return;
  const a = String(+clamp(o, 0, 1).toFixed(3));
  if (el.style.opacity !== a) {
    el.style.opacity = a;
    el.style.visibility = a === "0" ? "hidden" : "";
  }
}

/** The same stage, with something else on it: a screen inside a screen. */
export function inner<A extends Sim, B extends Sim>(stage: Stage<A>, read: (sim: A) => B): Stage<B> {
  return new Proxy(stage as Stage<any>, {
    get(on, key) {
      if (key === "sim") return read(on.sim);
      const it = Reflect.get(on, key, on);
      return typeof it === "function" ? it.bind(on) : it;
    },
    set: (on, key, it) => Reflect.set(on, key, it, on),
  });
}

/** Do something because somebody asked. */
export const act = (stage: Stage<any>, fn: () => void) => () => {
  stage.takeOver();
  stage.sim.touched?.();
  fn();
};

/** Anything you can press. */
export function Tap({ stage, onTap, label, className = "", ...rest }: { stage: Stage<any>; onTap: () => void; label?: string } & Omit<ComponentProps<"button">, "onClick">) {
  const alone = useAlone();
  return (
    <button
      type="button" data-sound="none" aria-label={label} tabIndex={alone ? undefined : -1} onClick={act(stage, onTap)}
      className={`${RING} touch-manipulation outline-offset-2! transition-transform duration-150 ease-out active:scale-[0.965] disabled:active:scale-100 ${className}`}
      {...rest}
    />
  );
}

/** Where the pointer is, in the phone's points. */
export function spot(e: PointerEvent) {
  const box = (e.currentTarget as Element).closest("[data-box]")!.getBoundingClientRect();
  return [(((e.clientX - box.left) / box.width) * W) / K, (((e.clientY - box.top) / box.height) * H + SCREEN) / K] as const;
}

/** Where something is on the phone's screen. */
export function placed(el: Element) {
  const box = el.closest("[data-box]")!.getBoundingClientRect(), r = el.getBoundingClientRect(), k = W / box.width / K;
  return { x: (r.left - box.left) * k, y: (r.top - box.top) * k + SCREEN / K, w: r.width * k, h: r.height * k };
}

/** One finger, from when it goes down until it comes up. */
export function useTouch(stage: Stage<any>, on: { down?(x: number, y: number): void; move?(x: number, y: number): void; up?(x: number, y: number): void }) {
  const id = useRef<number | null>(null);
  const end = (e: PointerEvent) => {
    if (id.current !== e.pointerId) return;
    id.current = null;
    stage.sim.touched?.();
    on.up?.(...spot(e));
    stage.letGo();
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button || id.current !== null) return;
      e.stopPropagation();
      id.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      stage.takeOver(true);
      stage.sim.touched?.();
      on.down?.(...spot(e));
    },
    onPointerMove: (e: PointerEvent) => {
      if (id.current === e.pointerId) on.move?.(...spot(e));
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** Something longer than it looks, with a page inside it that you push along. */
export function Scroller({ stage, read, across = false, up: flip = false, className = "", style, page = "", children }: {
  stage: Stage<any>; read: (sim: any) => Scroll; across?: boolean;
  /** Starts at the bottom, like a chat. */
  up?: boolean; className?: string; style?: CSSProperties; page?: string; children: ReactNode;
}) {
  const alone = useAlone(), way = flip ? -1 : 1;
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const size = useRef<readonly [max: number, view: number] | null>(null);
  const finger = useRef<{ id: number; x: number; y: number; on: boolean; at: number; trail: [number, number][] } | null>(null);
  const eaten = useRef(false);
  const scroll = () => {
    const s = read(stage.sim);
    if (size.current) [s.max, s.view] = size.current;
    return s;
  };
  usePaint(stage, () => {
    const x = -scroll().x * way;
    const t = across ? `translate3d(${x.toFixed(2)}px,0,0)` : `translate3d(0,${x.toFixed(2)}px,0)`;
    if (inner.current!.style.transform !== t) inner.current!.style.transform = t;
  });
  useEffect(() => {
    const b = box.current!, i = inner.current!;
    const fit = () => {
      size.current = across ? [Math.max(0, i.offsetWidth - b.clientWidth), b.clientWidth] : [Math.max(0, i.offsetHeight - b.clientHeight), b.clientHeight];
    };
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    ro.observe(i);
    return () => ro.disconnect();
  }, [across]);

  const scale = () => box.current!.getBoundingClientRect().width / box.current!.offsetWidth || 1;
  useEffect(() => {
    if (!alone) return;
    const el = box.current!;
    const roll = (e: WheelEvent) => {
      const by = across ? e.deltaX : e.deltaY, other = across ? e.deltaY : e.deltaX;
      if (e.ctrlKey || Math.abs(by) <= Math.abs(other)) return;
      e.preventDefault();
      stage.takeOver();
      stage.sim.touched?.();
      scroll().wheel((by / scale()) * way);
    };
    el.addEventListener("wheel", roll, { passive: false });
    return () => el.removeEventListener("wheel", roll);
  }, [alone, across, way, stage]);

  const lift = (e: PointerEvent) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId) return;
    finger.current = null;
    if (!f.on) return;
    const now = e.timeStamp, [t, p] = f.trail.find(([t]) => now - t < 90) ?? [now, f.at];
    scroll().drop(now - t > 8 ? ((p - f.at) / (now - t)) * 1000 * way : 0);
    stage.sim.touched?.();
    stage.letGo();
  };
  return (
    <div
      ref={box}
      className={`overflow-clip ${className}`}
      style={{ ...style, touchAction: alone ? "none" : "pan-y" }}
      onPointerDown={(e) => {
        eaten.current = false;
        if (e.button || (e.target as Element).closest("input, [data-own]")) return;
        const s = scroll();
        // Put a finger on something that's still rolling, and it stops.
        if (Math.abs(s.v) > 60) {
          s.grab();
          s.drop(0);
          eaten.current = true;
        }
        finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, at: 0, trail: [] };
      }}
      onPointerMove={(e) => {
        const f = finger.current;
        if (!f || f.id !== e.pointerId) return;
        const k = scale(), p = (across ? e.clientX : e.clientY) / k;
        if (!f.on) {
          const dx = Math.abs(e.clientX - f.x), dy = Math.abs(e.clientY - f.y);
          if (Math.max(dx, dy) < 7) return;
          if (across ? dx <= dy : dy < dx) return void (finger.current = null);
          f.on = true;
          f.at = p;
          eaten.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          stage.takeOver(true);
          stage.sim.touched?.();
          scroll().grab();
        }
        scroll().drag((f.at - p) * way);
        f.at = p;
        f.trail.push([e.timeStamp, p]);
        if (f.trail.length > 24) f.trail.shift();
      }}
      onPointerUp={lift}
      onPointerCancel={lift}
      onClickCapture={(e) => {
        if (!eaten.current) return;
        eaten.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      onFocus={(e) => {
        if (!e.target.matches(":focus-visible")) return;
        const b = box.current!.getBoundingClientRect(), r = e.target.getBoundingClientRect(), k = scale(), s = scroll();
        const [from, to, lo, hi] = across ? [r.left, r.right, b.left, b.right] : [r.top, r.bottom, b.top, b.bottom];
        const pad = across ? 24 : 150;
        if (from < lo + pad * k) s.glide(s.x - ((lo - from) / k + pad) * way, 0.3);
        else if (to > hi - pad * k) s.glide(s.x + ((to - hi) / k + pad) * way, 0.3);
      }}
    >
      <div ref={inner} className={`${across ? "flex w-max" : ""} will-change-transform ${page}`}>{children}</div>
    </div>
  );
}

/** Words or a number that change where they stand. */
export function Swap({ children, className = "" }: { children: string | number; className?: string }) {
  return <span key={children} className={`swap-in inline-block ${className}`}>{children}</span>;
}

/** New words arrive. New numbers are simply there. */
export function Words({ children, className = "" }: { children: string; className?: string }) {
  return <span key={children.replace(/\d+/g, "")} className={`swap-in inline-block ${className}`}>{children}</span>;
}

/** Something that's only there sometimes. Still drawn on its way out. */
export function Shows({ when, children, className = "", ...rest }: { when: boolean } & ComponentProps<"div">) {
  return <div className={`shows ${className}`} data-off={!when} inert={!when} {...rest}>{children}</div>;
}

/** The phone, with a screen that's measured in its own points. */
export function IPhone({ stage, dark = false, ink, time, paint, children }: {
  stage: Stage<any>; dark?: ComponentProps<typeof Handset>["dark"]; ink?: boolean; time?: () => string; paint?: () => void; children?: ReactNode;
}) {
  return (
    <Handset stage={stage} dark={dark} ink={ink} time={time} paint={paint}>
      <div className="absolute left-0 top-0 origin-top-left overflow-clip bg-white text-[#0d1117]" style={{ width: WIDE, height: HIGH, transform: `scale(${K})`, fontFamily: SYSTEM }}>{children}</div>
    </Handset>
  );
}

/** A view that's only fetched once there's a phone to put it on. */
export function later<S extends Sim>(load: () => Promise<{ default: ComponentType<{ stage: Stage<S> }> }>) {
  const View = lazy(load);
  return function Waiting({ stage }: { stage: Stage<S> }) {
    return <Suspense fallback={<IPhone stage={stage} />}><View stage={stage} /></Suspense>;
  };
}

/* --------------------------------------------------------------------- icons */

/* Drawn on a 24 grid with a round pen, unless it says it's solid. */
const LINES = {
  search: "M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6ZM15.8 15.8l4.7 4.7",
  down: "m6 9.5 6 6 6-6",
  right: "m9.5 6 6 6-6 6",
  left: "m14.5 6-6 6 6 6",
  up: "m6 14.5 6-6 6 6",
  close: "m6.5 6.5 11 11M17.5 6.5l-11 11",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12.8 10 17.5 19.5 7",
  bell: "M12 4a5.5 5.5 0 0 0-5.5 5.5c0 4.5-1.8 6-1.8 7h14.6c0-1-1.8-2.5-1.8-7A5.5 5.5 0 0 0 12 4ZM10 19.5a2.2 2.2 0 0 0 4 0",
  nowifi: "M4 4l16 16M8.9 12.8A6.5 6.5 0 0 1 11 12M5.5 9.3A11.5 11.5 0 0 1 8 7.8M11.5 7a11.5 11.5 0 0 1 7 2.3M15.6 13l.1.1M9.8 16.2a3.2 3.2 0 0 1 4.4 0M12 19h.01",
  clock: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2",
  arrow: "M4 12h15M13 6l6 6-6 6",
  corner: "M8 7h9v9M17 7 7 17",
  swap: "M7 5v14M7 19l-3.5-3.5M7 19l3.5-3.5M17 19V5M17 5l-3.5 3.5M17 5l3.5 3.5",
  undo: "M8 4.5 3.5 9 8 13.5M4 9h10.5a5.5 5.5 0 0 1 0 11H10",
  bellOff: "M12 4a5.5 5.5 0 0 0-5.5 5.5c0 4.5-1.8 6-1.8 7h14.6c0-1-1.8-2.5-1.8-7A5.5 5.5 0 0 0 12 4ZM10 19.5a2.2 2.2 0 0 0 4 0M3.5 3.5l17 17",
  fork: "M7 3v18M4.5 3v4.6a2.5 2.5 0 0 0 5 0V3M17 21v-7.5h-2.4C14.6 8.4 15.2 4.4 17 3Z",
  share: "M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1",
  battery: "M4 8h13a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2ZM22 11.2v1.6M5.2 11v2",
  eyeOff: "M3 3l18 18M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 8.4 4 9.6 6a13.6 13.6 0 0 1-2.6 3.1M14.1 14.2a3 3 0 0 1-4.2-4.3M6.6 7.6A14.5 14.5 0 0 0 2.4 12c1.2 2 4.6 6 9.6 6 1.6 0 3-.4 4.3-1",
  nowhere: "M3.5 3.5l17 17M9.5 9.7 3 11.8l7.2 2.3 2.3 7 2-5M13.6 8.2 20.5 4l-3.6 9.2",
  around: "M9.5 3.7A8.7 8.7 0 0 1 14.5 3.7M18 5.7a8.7 8.7 0 0 1 2.5 4.3M20.5 14a8.7 8.7 0 0 1-2.5 4.3M14.5 20.3a8.7 8.7 0 0 1-5 0M6 18.3A8.7 8.7 0 0 1 3.5 14M3.5 10A8.7 8.7 0 0 1 6 5.7",
  turn: "M6 20v-6.5a4 4 0 0 1 4-4h9M14.5 5 19 9.5 14.5 14",
  back: "M20 12H5M11 6l-6 6 6 6",
  what: "M8 8.4a4 4 0 1 1 6 3.5c-1.3.8-2 1.5-2 2.9M12 19.2h.01",
  stairs: "M3 19.5h4.5V15H12v-4.5h4.5V6H21",
  updown: "m8 9.5 4-4 4 4M8 14.5l4 4 4-4",
  enter: "M13.5 4.5h4A2.5 2.5 0 0 1 20 7v10a2.5 2.5 0 0 1-2.5 2.5h-4M3.5 12h11M10 7.5l4.5 4.5-4.5 4.5",
} as const;
const SOLIDS = {
  star: "M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9Z",
  moon: "M20.5 14.3A8.7 8.7 0 0 1 9.7 3.5a8.7 8.7 0 1 0 10.8 10.8Z",
  rain: "M7 15.5a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.5 1.2A4 4 0 0 1 17.5 15.5ZM8.5 17.3c.5.2.6.6.4 1l-1 2.2c-.2.4-.6.6-1 .4-.5-.2-.6-.6-.4-1l1-2.2c.2-.4.6-.6 1-.4ZM12.5 17.3c.5.2.6.6.4 1l-1 2.2c-.2.4-.6.6-1 .4-.5-.2-.6-.6-.4-1l1-2.2c.2-.4.6-.6 1-.4ZM16.5 17.3c.5.2.6.6.4 1l-1 2.2c-.2.4-.6.6-1 .4-.5-.2-.6-.6-.4-1l1-2.2c.2-.4.6-.6 1-.4Z",
  person: "M12 11.8a4.3 4.3 0 1 0 0-8.6 4.3 4.3 0 0 0 0 8.6ZM3.8 19.8c0-3.9 3.8-6.3 8.2-6.3s8.2 2.4 8.2 6.3c0 .8-.6 1.2-1.4 1.2H5.2c-.8 0-1.4-.4-1.4-1.2Z",
  house: "M11 3.6a1.6 1.6 0 0 1 2 0l8 6.6c.8.7.4 1.9-.7 1.9H19v7a1.6 1.6 0 0 1-1.6 1.6h-2.9v-5.5c0-.6-.4-1-1-1h-3c-.6 0-1 .4-1 1v5.5H6.6A1.6 1.6 0 0 1 5 19.1v-7H3.7c-1.1 0-1.5-1.2-.7-1.9Z",
  office: "M5 3.5h8.5c.6 0 1 .4 1 1V9H19c.6 0 1 .4 1 1v10.5H4v-16c0-.6.4-1 1-1Zm2 3.5v2h2V7Zm3.5 0v2h2V7ZM7 11v2h2v-2Zm3.5 0v2h2v-2ZM7 15v2h2v-2Zm3.5 0v2h2v-2Zm5-3.5v2h2v-2Zm0 4v2h2v-2Z",
  two: "M8 10.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm8 0a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM1.8 18.5c0-3.2 2.8-5.8 6.2-5.8 1.5 0 2.9.5 4 1.4 1.1-.9 2.5-1.4 4-1.4 3.4 0 6.2 2.6 6.2 5.8 0 .6-.4 1-1 1H2.8c-.6 0-1-.4-1-1Z",
  bellOn: "M12 3.2a6.1 6.1 0 0 0-6.1 6.1c0 4.7-2 6.3-2 7.6 0 .4.3.7.7.7h14.8c.4 0 .7-.3.7-.7 0-1.3-2-2.9-2-7.6A6.1 6.1 0 0 0 12 3.2ZM9.3 19a2.8 2.8 0 0 0 5.4 0Z",
  alert: "M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Zm0 4.2c-.8 0-1.3.6-1.2 1.3l.3 5c0 .5.4.8.9.8s.9-.3.9-.8l.3-5c0-.7-.4-1.3-1.2-1.3Zm0 8.3a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z",
  pan: "M9 4.2a7 7 0 1 0 6 10.6l5.6 3c.8.4 1.7.1 2.1-.6.4-.8.1-1.7-.6-2.1l-6.2-3.3A7 7 0 0 0 9 4.2Zm0 2.6a4.4 4.4 0 1 1 0 8.8 4.4 4.4 0 0 1 0-8.8Z",
  tag: "M12.7 2.8H19A2.2 2.2 0 0 1 21.2 5v6.3c0 .6-.2 1.1-.6 1.5l-7.5 7.5a2.2 2.2 0 0 1-3.1 0l-6.3-6.3a2.2 2.2 0 0 1 0-3.1l7.5-7.5c.4-.4.9-.6 1.5-.6Zm4 3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Z",
  seal: "M12 2.2l2.5 1.9 3.1-.2 1 3 2.6 1.7-1 3 1 3-2.6 1.7-1 3-3.1-.2L12 21l-2.5-1.9-3.1.2-1-3L2.8 14.6l1-3-1-3 2.6-1.7 1-3 3.1.2Z",
  sealed: "M12 2.2l2.5 1.9 3.1-.2 1 3 2.6 1.7-1 3 1 3-2.6 1.7-1 3-3.1-.2L12 21l-2.5-1.9-3.1.2-1-3L2.8 14.6l1-3-1-3 2.6-1.7 1-3 3.1.2ZM10.9 16.1l-3.8-3.8 1.5-1.5 2.2 2.2 4.5-4.9 1.6 1.4Z",
  phone: "M7.3 3.2c.6-.1 1.2.2 1.4.8l1.3 3.1c.2.5.1 1.1-.3 1.5L8.2 10c1 2 2.6 3.7 4.7 4.8l1.5-1.5c.4-.4 1-.5 1.5-.3l3.1 1.3c.5.2.9.8.8 1.4l-.4 3c-.1 1-1 1.8-2 1.8C10.3 20.3 3.7 13.7 3.5 6.6c0-1 .7-1.9 1.8-2Z",
  message: "M12 3.5c5.2 0 9.3 3.4 9.3 7.7S17.2 19 12 19c-.9 0-1.8-.1-2.6-.3-1.2.9-2.9 1.6-4.7 1.7-.5 0-.7-.5-.4-.9.6-.7 1-1.5 1.2-2.3-1.7-1.4-2.8-3.6-2.8-6C2.7 6.9 6.8 3.5 12 3.5Z",
  pin: "M12 2.5a7.5 7.5 0 0 0-7.5 7.5c0 5.2 5.4 10 6.9 11.2.4.3.8.3 1.2 0 1.5-1.2 6.9-6 6.9-11.2A7.5 7.5 0 0 0 12 2.5Zm0 10.3A2.8 2.8 0 1 1 12 7.2a2.8 2.8 0 0 1 0 5.6Z",
  lock: "M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10Zm2 0h6V8a3 3 0 0 0-6 0Z",
  car: "M6.7 5.7A2.5 2.5 0 0 1 9 4.2h6a2.5 2.5 0 0 1 2.3 1.5l1.6 3.9c1.2.3 2.1 1.4 2.1 2.7v4.2c0 .5-.3.9-.8 1v1.3c0 .7-.5 1.2-1.2 1.2h-.9c-.7 0-1.2-.5-1.2-1.2v-1.2H7.1v1.2c0 .7-.5 1.2-1.2 1.2H5c-.7 0-1.2-.5-1.2-1.2v-1.3c-.5-.1-.8-.5-.8-1v-4.2c0-1.3.9-2.4 2.1-2.7Zm.6 3.8h9.4l-1.2-2.9a.8.8 0 0 0-.7-.5H9.2a.8.8 0 0 0-.7.5ZM6.6 15a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6Zm10.8 0a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6Z",
  warning: "M10.3 3.7a2 2 0 0 1 3.4 0l8 13.8a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3ZM12 8.3c-.6 0-1 .5-1 1l.3 4.6a.7.7 0 0 0 1.4 0l.3-4.6c0-.5-.4-1-1-1Zm0 9.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z",
  eye: "M12 5C6.5 5 2.6 9.2 1.3 11.4a1.2 1.2 0 0 0 0 1.2C2.6 14.8 6.5 19 12 19s9.4-4.2 10.7-6.4a1.2 1.2 0 0 0 0-1.2C21.4 9.2 17.5 5 12 5Zm0 11.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4Zm0-2.3a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8Z",
  north: "M11 3.2c.4-.9 1.6-.9 2 0l6.9 16.4c.4.9-.5 1.8-1.4 1.4L12 18.3 5.5 21c-.9.4-1.8-.5-1.4-1.4Z",
  map: "M8.2 3.7 3.6 5.6c-.5.2-.8.6-.8 1.1v12.2c0 .8.8 1.3 1.5 1l3.9-1.6Zm1.6 0v14.6l4.4 2V5.7Zm6 2v14.6l4.6-1.9c.5-.2.8-.6.8-1.1V5.1c0-.8-.8-1.3-1.5-1Z",
  location: "M20.5 3.2c.5-.2 1 .3.8.8l-6.7 17.2c-.2.6-1 .6-1.2 0l-2.5-7.8-7.7-2.5c-.6-.2-.6-1 0-1.2Z",
  case: "M9.1 6.6V3.5A1.6 1.6 0 0 1 10.7 2h2.6a1.6 1.6 0 0 1 1.6 1.5v3.1h1.2A1.9 1.9 0 0 1 18 8.5v9.6a1.9 1.9 0 0 1-1.5 1.8v1a.95.95 0 0 1-1.9 0V20H9.4v.9a.95.95 0 0 1-1.9 0v-1A1.9 1.9 0 0 1 6 18.1V8.5a1.9 1.9 0 0 1 1.9-1.9Zm1.6 0h2.6v-3h-2.6ZM9.4 10a.8.8 0 0 0-.8.8v5.2a.8.8 0 0 0 1.6 0v-5.2a.8.8 0 0 0-.8-.8Zm5.2 0a.8.8 0 0 0-.8.8v5.2a.8.8 0 0 0 1.6 0v-5.2a.8.8 0 0 0-.8-.8Z",
  cab: "M2 13.1c0-1.2.8-2.2 2-2.4l2.7-.6 2.5-2.6a3.2 3.2 0 0 1 2.3-1h3a3.2 3.2 0 0 1 2.4 1.1l2.1 2.5 1.4.3a2.1 2.1 0 0 1 1.6 2v1.9a1.3 1.3 0 0 1-1.3 1.3h-.5a2.6 2.6 0 0 0-5.1 0H8.9a2.6 2.6 0 0 0-5.1 0h-.5A1.3 1.3 0 0 1 2 14.3ZM6.35 17.9a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8ZM17.65 17.9a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8ZM12.7 8v2.1h4.2l-1.2-1.5a1.6 1.6 0 0 0-1.2-.6ZM11.4 8a1.6 1.6 0 0 0-1.1.5L8.8 10.1h2.6Z",
  suv: "M2 8.3A2.3 2.3 0 0 1 4.3 6h9.1a3.2 3.2 0 0 1 2.5 1.2l2.3 2.9 2.2.5A2.1 2.1 0 0 1 22 12.7v1.6a1.3 1.3 0 0 1-1.3 1.3h-.5a2.6 2.6 0 0 0-5.1 0H8.9a2.6 2.6 0 0 0-5.1 0h-.5A1.3 1.3 0 0 1 2 14.3ZM6.35 17.9a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8ZM17.65 17.9a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8ZM3.7 7.6v2.5h3.5V7.6ZM8.5 7.6v2.5h3.7V7.6ZM13.5 7.6v2.5h2.7l-1.5-1.9a1.6 1.6 0 0 0-1.2-.6Z",
  bed: "M3 5.6a1.1 1.1 0 0 1 2.2 0v7.6h14.1a2.5 2.5 0 0 1 2.5 2.5v3.1a1.1 1.1 0 0 1-2.2 0v-1.1H5.2v1.1a1.1 1.1 0 0 1-2.2 0ZM8.6 7.3a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM12.3 7.6h6.1a3 3 0 0 1 3 3v1.3h-9.1Z",
  train: "M8 2.8h8a4 4 0 0 1 4 4v7.5a3.7 3.7 0 0 1-3 3.6l1.5 2.1a1 1 0 0 1-1.6 1.2L14.7 18H9.3l-2.2 3.2A1 1 0 0 1 5.5 20L7 17.9a3.7 3.7 0 0 1-3-3.6V6.8a4 4 0 0 1 4-4ZM7.4 6A1.4 1.4 0 0 0 6 7.4v2.1a1.4 1.4 0 0 0 1.4 1.4h9.2A1.4 1.4 0 0 0 18 9.5V7.4A1.4 1.4 0 0 0 16.6 6Zm.5 6.8a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Zm8.2 0a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z",
  seat: "M7.2 3.6h9.6A2.7 2.7 0 0 1 19.5 6.3v3.2a3.4 3.4 0 0 0-3 3.4v1.3h-9v-1.3a3.4 3.4 0 0 0-3-3.4V6.3a2.7 2.7 0 0 1 2.7-2.7ZM4.1 11.2a1.9 1.9 0 0 1 1.9 1.9v2.6h12v-2.6a1.9 1.9 0 1 1 3.8 0v3.6a2.2 2.2 0 0 1-2 2.2v.9a.9.9 0 0 1-1.8 0v-.9H6v.9a.9.9 0 0 1-1.8 0v-.9a2.2 2.2 0 0 1-2-2.2v-3.6a1.9 1.9 0 0 1 1.9-1.9Z",
  cup: "M4.5 5.5h12.2c.4 0 .8.3.8.8v.4h.7a3.4 3.4 0 0 1 0 6.8h-1.1a6 6 0 0 1-5.4 3.4H9.5a5.8 5.8 0 0 1-5.8-5.8V6.3c0-.5.4-.8.8-.8Zm13 2.9v2.7c0 .25 0 .5-.05.7h.75a1.7 1.7 0 0 0 0-3.4ZM3.3 18.7h15a.9.9 0 0 1 0 1.8h-15a.9.9 0 0 1 0-1.8Z",
  wc: "M5.5 3h4a1.2 1.2 0 0 1 1.2 1.2v6.6h8.8a1.2 1.2 0 0 1 1.2 1.3c-.2 2.9-2 5.2-4.6 6l.8 1.5a1.2 1.2 0 0 1-1.1 1.7H9.2A1.2 1.2 0 0 1 8 19.6l1-2.4a6.3 6.3 0 0 1-4.7-6V4.2A1.2 1.2 0 0 1 5.5 3Z",
} as const;
export type Glyph = keyof typeof LINES | keyof typeof SOLIDS;

/** How to draw one by hand, on a 24 grid. */
export const shapeOf = (n: Glyph) => ({ d: n in SOLIDS ? SOLIDS[n as keyof typeof SOLIDS] : LINES[n as keyof typeof LINES], solid: n in SOLIDS });

export function Sf({ n, size = 18, width = 2, className = "", style }: { n: Glyph; size?: number; width?: number; className?: string; style?: CSSProperties }) {
  const solid = n in SOLIDS;
  return (
    <svg
      aria-hidden viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} style={style}
      fill={solid ? "currentColor" : "none"} fillRule="evenodd" stroke={solid ? "none" : "currentColor"} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={solid ? SOLIDS[n as keyof typeof SOLIDS] : LINES[n as keyof typeof LINES]} />
    </svg>
  );
}

/** A picture of something to eat. */
export function Pic({ id, className = "", style, soon = false }: { id: string; className?: string; style?: CSSProperties; soon?: boolean }) {
  return <img src={`/shop/${id}.webp`} alt="" draggable={false} loading={soon ? undefined : "lazy"} decoding="async" className={`pointer-events-none select-none ${className}`} style={style} />;
}
