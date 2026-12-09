"use client";
import type { Artboard, File, RiveCanvas, SMIInput, StateMachineInstance, WrappedRenderer } from "@rive-app/canvas-advanced-single";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, lerp, mixHex, norm } from "@/engine/math";
import { Spring, Tween } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { CARD, Foil, Later, leaning } from "./claykit";
import { Finger, FingerDot, keyPress, pct, useDrag } from "./kit";
import { CROP, Cta, NONNA, Phone, ROOM, swap, Words } from "./phone";

/** The track the knob runs along. */
const FROM = 60, TO = 300, LINE = 210;
const WORDS = ["Awful", "Not great", "Fine", "Good", "Loved it"];
const TINTS = ["#6f8df2", "#f486c2", "#ffbe2b"], FLARES = ["#9fd4ff", "#ffb06a", "#ff7a3d"];
const along = (list: string[], p: number) => (p < 0.5 ? mixHex(list[0], list[1], clamp(p, 0, 0.5) * 2) : mixHex(list[1], list[2], clamp(p, 0.5, 1) * 2 - 1));
const notch = (p: number) => Math.round(clamp(p, 0, 1) * 4);

class MoodSim implements Sim {
  finger = new Finger(300, 260);
  cue?: (name: string) => void;
  t = 0;
  /** The face's own clock, which can run faster or slower. */
  age = 0;
  sheet = new Spring(0);
  push = new Spring(0);
  knob = new Spring(0.5);
  mood = new Spring(0.5);
  grip = new Spring(0);
  held = false;
  sent = false;
  ready = false;
  /** How many times it has hopped. */
  hops = 0;
  card = new Spring(0);
  form = new Tween(0);
  shine = new Tween(0);
  words = new Spring(0);
  private later = new Later();
  get busy() {
    return this.later.any;
  }
  constructor(public v: Values) {}

  present(on: boolean) {
    this.sheet.target = on ? 1 : 0;
    if (!on) return;
    this.later = new Later();
    this.sent = this.ready = false;
    this.knob.target = 0.5;
    this.card.jump(0);
    this.form.jump(0);
    this.words.jump(0);
    this.later.in(0.28, () => this.hops++);
  }
  hold(on: boolean) {
    this.held = on && !this.sent;
    this.grip.target = this.held ? 1 : 0;
  }
  set(p: number) {
    if (this.sent) return;
    if (notch(p) !== notch(this.knob.target)) this.cue?.("step");
    this.knob.target = clamp(p, 0, 1);
  }
  press(on: boolean) {
    this.push.target = on ? 1 : 0;
  }
  go() {
    if (!this.sent) this.send();
    else if (this.ready) {
      this.ready = false;
      this.sheet.target = 0;
      this.cue?.("shut");
      this.later.in(1.1, () => this.present(true));
    }
  }
  cancel() {
    this.hold(false);
    this.press(false);
    this.sheet.target = 1;
  }

  private send() {
    this.sent = true;
    this.hold(false);
    this.hops++;
    this.cue?.("hop");
    this.later.in(0.68, () => this.cue?.("thud"));
    this.later.in(0.72, () => {
      this.card.target = 1;
      this.form.go(1, 1);
      this.cue?.("glint");
    });
    this.later.in(1.15, () => {
      this.words.target = 1;
      this.cue?.(this.knob.target < 0.4 ? "oh" : "cheer");
    });
    this.later.in(1.6, () => {
      this.ready = true;
      this.shine.jump(0);
      this.shine.go(1, 1);
    });
  }

  step(dt: number) {
    const { v } = this;
    this.t += dt;
    this.age += dt * v.life;
    this.finger.step(dt);
    this.later.step(dt);
    this.sheet.step(dt, 0.5, 0.8);
    this.push.step(dt, 0.18, 0.9);
    this.grip.step(dt, 0.22, 0.7);
    this.knob.step(dt, this.held ? 0.08 : 0.36, this.held ? 1 : 0.8);
    this.mood.target = this.knob.target;
    this.mood.step(dt, v.response, v.damping);
    this.card.step(dt, 0.6, 0.78);
    this.form.step(dt);
    this.shine.step(dt);
    this.words.step(dt, 0.5, 1);
  }
}

/* Rive. One player for the page, loaded the first time there's a face to draw. */

interface Player { rive: RiveCanvas; file: File }
let player: Promise<Player> | null = null;
const load = () =>
  (player ??= (async () => {
    const [{ default: start }, data] = await Promise.all([import("@rive-app/canvas-advanced-single"), fetch("/mood.riv").then((r) => r.arrayBuffer())]);
    const rive = await start();
    return { rive, file: await rive.load(new Uint8Array(data), undefined, false) };
  })());

/** One copy of the face, and the dials on it. */
class Puppet {
  private artboard: Artboard;
  private machine: StateMachineInstance;
  private pen: WrappedRenderer;
  private inputs: Record<string, SMIInput> = {};
  private at = -1;
  private hops = 0;
  constructor(private p: Player, private canvas: HTMLCanvasElement) {
    this.pen = p.rive.makeRenderer(canvas);
    this.artboard = p.file.defaultArtboard();
    this.machine = new p.rive.StateMachineInstance(this.artboard.stateMachineByIndex(0), this.artboard);
    for (let i = 0; i < this.machine.inputCount(); i++) {
      const input = this.machine.input(i);
      this.inputs[input.name] = input;
    }
  }
  draw({ mood, x, y, hops, age }: { mood: number; x: number; y: number; hops: number; age: number }) {
    const { rive } = this.p, { width, height } = this.canvas;
    this.inputs.mood.asNumber().value = mood * 100;
    this.inputs.x.asNumber().value = x;
    this.inputs.y.asNumber().value = y;
    const dt = age - this.at;
    // Scrubbed: it picks up from wherever you've put it, without acting out everything in between.
    const jumped = dt < 0 || dt > 0.4;
    if (hops > this.hops && !jumped) this.inputs.hop.asTrigger().fire();
    this.hops = hops;
    this.machine.advanceAndApply(jumped ? 1 / 60 : dt);
    this.at = age;
    this.pen.clear();
    this.pen.save();
    this.pen.align(rive.Fit.contain, rive.Alignment.center, { minX: 0, minY: 0, maxX: width, maxY: height }, this.artboard.bounds);
    this.artboard.draw(this.pen);
    this.pen.restore();
    rive.resolveAnimationFrame();
  }
  put() {
    this.machine.delete();
    this.artboard.delete();
    this.pen.delete();
  }
}

function Face({ stage }: { stage: Stage<MoodSim> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const puppet = useRef<Puppet | null>(null);
  useEffect(() => {
    let here = true;
    load().then((p) => {
      if (!here || !ref.current) return;
      puppet.current = new Puppet(p, ref.current);
      stage.paint();
    }, () => {});
    return () => {
      here = false;
      puppet.current?.put();
      puppet.current = null;
    };
  }, [stage]);
  useFrame(stage, () => {
    const s = stage.sim, c = ref.current!;
    const p = s.card.x;
    c.style.transform = `translate(${lerp(0, 84, p)}px, ${lerp(0, -6, p)}px) scale(${lerp(1, 0.66, p)})`;
    if (!puppet.current) return;
    const k = Math.min(stage.zoom * 0.84 * Math.min(window.devicePixelRatio || 1, 2), 3);
    const w = Math.round(360 * k), h = Math.round(300 * k);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    // While you're dragging it watches your thumb. Otherwise it watches you.
    const { yaw, pitch } = stage.look;
    const x = (lerp(yaw * 3, (s.knob.x - 0.5) * 2, s.grip.x) * s.v.eyes) / 100;
    const y = (lerp((0.2 - pitch) * -6, 0.7, s.grip.x) * s.v.eyes) / 100;
    puppet.current.draw({ mood: clamp(s.mood.x, 0, 1), x: clamp(x, -1, 1), y: clamp(y, -1, 1), hops: s.hops, age: s.age });
  });
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute left-[29px] top-[-36px] h-[252px] w-[302px] origin-[50%_56%]" />;
}

function MoodView({ stage }: { stage: Stage<MoodSim> }) {
  const card = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null), verdict = useRef<HTMLSpanElement>(null), thanks = useRef<HTMLSpanElement>(null), next = useRef<HTMLSpanElement>(null);
  const rail = useRef<HTMLDivElement>(null), knob = useRef<HTMLSpanElement>(null), slider = useRef<HTMLDivElement>(null);
  const put = (x: number) => stage.sim.set((x - FROM) / (TO - FROM));
  const drag = useDrag(stage, {
    down: (x) => { stage.sim.hold(true); put(x); },
    move: (x) => put(x),
    up: () => stage.sim.hold(false),
  });
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -0.125, ArrowDown: -0.125, ArrowRight: 0.125, ArrowUp: 0.125 }[e.key];
    if (!by) return;
    e.preventDefault();
    stage.takeOver();
    stage.sim.set(stage.sim.knob.target + by);
  };
  const down = () => stage.sim.press(true);
  const up = () => {
    stage.sim.press(false);
    stage.sim.go();
  };
  useFrame(stage, () => {
    const s = stage.sim;
    const p = s.card.x;
    const { lean, nod } = leaning(stage, s.t);
    card.current!.style.visibility = p < 0.01 ? "hidden" : "";
    card.current!.style.opacity = String(norm(p, 0, 0.45));
    card.current!.style.filter = p < 0.97 ? `blur(${(1 - clamp(p, 0, 1)) * 14}px)` : "";
    card.current!.style.transform = `perspective(760px) rotateX(${lerp(-30, 0, p) + nod * 34}deg) rotateY(${lean * 40}deg) scale(${lerp(0.86, 1, p)})`;
    swap(rail.current!, 1 - clamp(p * 2, 0, 1), 10);
    rail.current!.style.visibility = p > 0.6 ? "hidden" : "";
    knob.current!.style.transform = `translateX(${s.knob.x * (TO - FROM)}px) scale(${1 + s.grip.x * 0.16})`;
    const say = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
    const which = notch(s.knob.target), low = which < 2;
    say(word.current!, WORDS[which]);
    say(verdict.current!, WORDS[which]);
    say(thanks.current!, low ? "We’re sorry" : "Thank you");
    say(next.current!, low ? "Nonna will write to you tonight" : "Nonna has put it on the fridge");
    slider.current!.setAttribute("aria-valuenow", String(which + 1));
    slider.current!.setAttribute("aria-valuetext", WORDS[which]);
  });
  return (
    <Phone stage={stage} up={() => stage.sim.sheet.x} app={NONNA} value={() => 12} over={<FingerDot stage={stage} />}>
      <div ref={card} className={`${CARD} left-[36px]! top-[10px]! h-[178px] w-[288px] rounded-[26px] shadow-[0_30px_44px_-22px_rgba(60,24,70,.5)]`}>
        <Foil stage={stage} w={288} h={178} dim={0.18} read={() => ({ off: stage.sim.card.x < 0.01, t: stage.sim.t, form: stage.sim.form.x, shine: stage.sim.shine.x, tint: along(TINTS, stage.sim.mood.x), flare: along(FLARES, stage.sim.mood.x) })} />
        <div className="absolute bottom-[20px] left-[20px] w-[130px]">
          <p className="pb-[6px] text-[15px] font-medium">Lasagne for two</p>
          <p className="text-[34px] font-semibold leading-[34px] tracking-[-0.04em]"><span ref={verdict}>Fine</span></p>
        </div>
      </div>
      <Face stage={stage} />
      <div ref={rail} className="absolute h-[40px] w-[248px]" style={{ left: FROM - 4, top: LINE - 20 }}>
        <span aria-hidden className="absolute inset-x-[-10px] top-[14px] h-[12px] rounded-full bg-[linear-gradient(90deg,#a9bdfb,#f9b8dc_50%,#ffd98a)]" />
        <div
          ref={slider}
          role="slider"
          tabIndex={0}
          aria-label="How was it?"
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={3}
          data-sound="none"
          className="piece-focus absolute inset-x-[-18px] inset-y-[-2px] cursor-grab touch-none rounded-full outline-[#17141f]! active:cursor-grabbing"
          onKeyDown={keys}
          {...drag}
        />
        <span ref={knob} aria-hidden className="pointer-events-none absolute left-[-12px] top-[4px] size-[32px] rounded-full bg-white shadow-[0_0_0_.5px_rgba(23,20,31,.1),0_6px_14px_rgba(23,20,31,.22),0_2px_4px_rgba(23,20,31,.14)]" />
      </div>
      <Words stage={stage} p={() => stage.sim.words.x} before={["How was dinner?", <span ref={word} key="w">Fine</span>]} after={[<span ref={thanks} key="t">Thank you</span>, <span ref={next} key="n" />]} />
      <Cta stage={stage} label="Send it, or put it away" before="Send" after="Done" p={() => stage.sim.words.x} push={() => stage.sim.push.x} lit={() => !stage.sim.sent || stage.sim.words.target > 0} {...useDrag(stage, { down, up })} {...keyPress(stage, down, up)} />
    </Phone>
  );
}

export const mood: Piece<MoodSim> = {
  id: "mood",
  room: ROOM,
  crop: CROP,
  duration: 10.4,
  marks: [[0.05, "Sheet"], [1.4, "Sad"], [2.9, "Happy"], [5.3, "Send"], [6, "Card"], [9.3, "Done"]],
  tracks: [
    { label: "Thumb", read: (s) => s.knob.x, show: pct },
    { label: "Face", read: (s) => s.mood.x, show: pct },
    { label: "Card", read: (s) => s.card.x, show: pct },
    { label: "Sheet", read: (s) => s.sheet.x, show: pct },
  ],
  poster: 4.3,
  create: (v) => new MoodSim(v),
  demo(d, s) {
    const at = (p: number) => {
      s.finger.at(lerp(FROM, TO, p), LINE);
      s.set(p);
    };
    const ease = (p: number) => p * p * (3 - 2 * p);
    d.at(0.02, () => { s.present(true); s.finger.at(300, 290); s.finger.show(false); });
    d.at(0.9, () => { s.finger.show(true); s.finger.to(180, LINE); });
    d.at(1.4, () => { s.finger.press(true); s.hold(true); });
    d.during(1.45, 2.25, (p) => at(lerp(0.5, 0.03, ease(p))));
    d.during(2.9, 4.1, (p) => at(lerp(0.03, 1, ease(p))));
    d.at(4.3, () => { s.finger.press(false); s.hold(false); });
    d.at(4.5, () => s.finger.to(196, 342));
    d.at(5.15, () => { s.finger.press(true); s.press(true); });
    d.at(5.3, () => { s.finger.press(false); s.press(false); s.go(); });
    d.at(5.6, () => s.finger.show(false));
    d.at(8.6, () => { s.finger.show(true); s.finger.to(186, 342); });
    d.at(9.15, () => { s.finger.press(true); s.press(true); });
    d.at(9.3, () => { s.finger.press(false); s.press(false); s.present(false); });
    d.at(9.5, () => s.finger.show(false));
  },
  View: MoodView,
};
