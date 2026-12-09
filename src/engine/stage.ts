import type { ComponentType } from "react";
import type { Values } from "@/specs/types";
import { motion } from "./spring";

/** Everything that moves in a piece, with no DOM in it. Views read it once per frame. */
export interface Sim {
  step(dt: number): void;
  /** Let go of whatever the script was holding, because a person just arrived. */
  cancel?(): void;
  /** In the middle of something a person started, so it isn’t time to go back to the script. */
  readonly busy?: boolean;
  /** Something just happened that would make a sound. Only listened to when a person caused it. */
  cue?: (name: string, p?: number) => void;
}

/** The autoplay script's view of time: did we just cross a moment, or are we inside a window? */
export class Demo {
  prev = 0;
  t = 0;
  at(time: number, fn: () => void) {
    if (this.prev < time && this.t >= time) fn();
  }
  during(from: number, to: number, fn: (p: number) => void) {
    if (this.t >= from && this.prev < to) fn(Math.min(1, (this.t - from) / (to - from)));
  }
}

/** One thing that moves, for the timeline to graph. */
export interface Track<S> {
  label: string;
  read(sim: S): number;
  show(n: number): string;
}

/** Everything that has happened to a simulation, so another copy of it somewhere else can live through the same thing. */
export class Tape {
  private list: (number | string | (string | number)[])[] = [];
  reset() {
    this.list = ["reset"];
  }
  step(dt: number) {
    const last = this.list.length - 1;
    if (typeof this.list[last] === "number") (this.list[last] as number) += dt;
    else this.list.push(dt);
  }
  verb(name: string, args: unknown[]) {
    this.list.push([name, ...args.map(Number)]);
  }
  take() {
    const out = this.list;
    this.list = [];
    return out;
  }
}

export interface Area { x: number; y: number; w: number; h: number }

/** What happens when nobody's touching it. */
export interface Script<S extends Sim = Sim> {
  /** Length of one autoplay loop, in seconds. */
  duration: number;
  /** What happens, and when. Each step lasts until the next one. */
  marks: [time: number, label: string][];
  /** The frame to hold when motion is reduced, and the first frame painted. */
  poster: number;
  demo(d: Demo, sim: S): void;
}

export interface Piece<S extends Sim = Sim> extends Script<S> {
  id: string;
  /** The same piece on a bad day: one script for each of its edge cases. `values.case` says which. */
  cases?: Record<string, Script<S>>;
  /** Who causes the steps. Usually you. */
  who?: string;
  /** What those steps set moving, most telling first. */
  tracks: Track<S>[];
  /** How much height it needs when its action leaves the 240 px box. */
  tall?: number;
  /** What has to be in view, for a piece that isn't the shape of its box. In its own points. */
  room?: Area;
  /** The part of that worth showing somewhere too short for all of it. */
  crop?: Area;
  /** Onion-skin frames only make sense for pieces that travel. */
  ghosts?: boolean;
  /** What can be done to it from outside, for pieces the Mac app draws itself. */
  verbs?: (keyof S & string)[];
  /** The shader that is its whole screen. The Mac app runs the same one, on the same numbers. */
  lens?: string;
  create(values: Values): S;
  View: ComponentType<{ stage: Stage<S> }>;
}

export const scriptOf = <S extends Sim>(piece: Piece<S>, values: Values): Script<S> => piece.cases?.[values.case] ?? piece;

const H = 1 / 240;

/**
 * Runs one piece on a clock we own. Playing, slow motion and scrubbing are the same operation:
 * advance the simulation by some amount of time. Seeking replays it from zero.
 */
export class Stage<S extends Sim = Sim> {
  sim: S;
  t = 0;
  scale = 1;
  playing = true;
  mode: "demo" | "live" = "demo";
  /** How far the view is scaled on screen, so pointer distances stay honest. */
  zoom = 1;
  private d = new Demo();
  private frame = new Set<() => void>();
  private modeSubs = new Set<() => void>();
  /** A visitor is hovering or focused inside, so the script waits. */
  guest = false;
  /** Where sounds go, and whether the script's own count. */
  onCue: ((name: string, p?: number) => void) | null = null;
  loud = false;
  private idle = 0;
  /** A finger is down on it. */
  held = false;
  private fadeEl: HTMLElement | null = null;
  /** The Mac app is drawing this one, underneath the page. */
  outside = false;
  /** Which way the camera is leaning, for pieces that have one. */
  look = { yaw: 0, pitch: 0 };
  private tape: Tape | null = null;
  /** The simulation is doing something to itself, which any copy will also do to itself. */
  private inside = false;

  constructor(
    readonly piece: Piece<S>,
    public values: Values,
  ) {
    this.sim = piece.create(values);
  }

  get script() {
    return scriptOf(this.piece, this.values);
  }

  onFrame(cb: () => void) {
    this.frame.add(cb);
    return () => void this.frame.delete(cb);
  }
  onMode(cb: () => void) {
    this.modeSubs.add(cb);
    return () => void this.modeSubs.delete(cb);
  }
  attachFade(el: HTMLElement | null) {
    this.fadeEl = el;
  }

  /** Sims hold a reference to this object, so a slider drag lands mid-flight. */
  setValues(v: Values) {
    const was = this.values.case;
    Object.assign(this.values, v);
    // A different day. It starts from the beginning.
    if (this.values.case !== was) this.seek(motion.reduced ? this.script.poster : 0);
  }

  /** Start writing down everything that happens, from a clean start. */
  copyTo(tape: Tape | null) {
    this.tape = tape;
    this.seek(this.t);
  }
  private listen() {
    const { tape } = this;
    if (!tape) return;
    const sim = this.sim as Record<string, any>;
    for (const name of this.piece.verbs ?? []) {
      const own = sim[name].bind(sim);
      sim[name] = (...args: unknown[]) => {
        if (!this.inside) tape.verb(name, args);
        const was = this.inside;
        this.inside = true;
        own(...args);
        this.inside = was;
      };
    }
  }

  private speak = (name: string, p?: number) => {
    if (this.mode === "live" || this.loud) this.onCue?.(name, p);
  };
  private setMode(m: "demo" | "live") {
    if (this.mode === m) return;
    this.mode = m;
    this.modeSubs.forEach((f) => f());
  }

  /** The visitor grabbed it: the script lets go, the physics carries on. */
  takeOver(hold = false) {
    this.held = hold || this.held;
    this.idle = 0;
    this.playing = true;
    if (this.mode === "demo") this.sim.cancel?.();
    this.setMode("live");
  }
  letGo() {
    this.held = false;
    this.idle = 0;
  }
  /** Back to the script from its first frame, without resetting what is on screen. */
  resume() {
    this.t = 0;
    this.playing = true;
    this.setMode("demo");
  }

  private run(dt: number) {
    const { script } = this;
    let left = dt;
    while (left > 1e-7) {
      const h = Math.min(left, H);
      left -= h;
      if (this.mode === "demo") {
        this.d.prev = this.t;
        this.d.t = this.t += h;
        script.demo(this.d, this.sim);
      }
      this.inside = true;
      this.sim.step(h);
      this.inside = false;
      this.tape?.step(h);
      if (this.mode === "demo" && this.t >= script.duration) this.t -= script.duration;
    }
  }

  advance(dtReal: number) {
    if (!this.playing) return;
    motion.jumped = false;
    // Left in place, because a press happens between frames.
    this.sim.cue = this.speak;
    this.run(Math.min(dtReal, 1 / 15) * this.scale);
    if (this.sim.busy) this.idle = 0;
    if (this.mode === "live" && !this.held && !this.guest) {
      this.idle += dtReal;
      if (this.idle > 2.6) this.resume();
    }
    this.paint();
  }

  /** Replay from zero to an exact time. */
  seek(t: number) {
    this.setMode("demo");
    this.sim = this.piece.create(this.values);
    this.tape?.reset();
    this.listen();
    this.t = 0;
    const goal = Math.min(Math.max(t, 0), this.script.duration - 0.0001);
    const wasReduced = motion.reduced;
    motion.reduced = false;
    this.run(goal);
    motion.reduced = wasReduced;
    motion.jumped = false;
    this.paint();
  }

  /** Play one whole loop off screen and write down where each track was. */
  static record(piece: Piece<any>, values: Values, n: number): Float32Array[] {
    const stage = new Stage(piece, { ...values });
    const out = piece.tracks.map(() => new Float32Array(n + 1));
    const wasReduced = motion.reduced;
    motion.reduced = false;
    for (let i = 0; i <= n; i++) {
      piece.tracks.forEach((t, k) => (out[k][i] = t.read(stage.sim)));
      stage.run(stage.script.duration / n);
    }
    motion.reduced = wasReduced;
    motion.jumped = false;
    return out;
  }

  /** Move to a nearby time cheaply, for onion-skin frames that trail the real one. */
  chase(t: number) {
    const goal = Math.max(t, 0);
    const gap = goal - this.t;
    if (this.mode !== "demo" || gap < 0 || gap > 0.25) return this.seek(goal);
    const wasReduced = motion.reduced;
    motion.reduced = false;
    this.run(gap);
    motion.reduced = wasReduced;
    motion.jumped = false;
    this.paint();
  }

  paint() {
    this.frame.forEach((f) => f());
    if (motion.jumped && this.fadeEl) {
      motion.jumped = false;
      this.fadeEl.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
    }
  }
}
