"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { clamp, hash, lerp, mixHex, norm } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { BLUE, GLYPH, RED, RING, SOFT, SYSTEM } from "./appkit";
import { useStills, WARM, type Shot } from "./cardkit";
import { fit, Later } from "./claykit";
import { Handset, SCREEN } from "./handset";
import { click, Finger, Icon, ICON, pct, px, useDrag } from "./kit";
import { ROOM } from "./phone";

/*
 * A voice message, the way WhatsApp and Telegram have already taught everybody: hold, talk, let go.
 *
 * The button you hold is the button you press to hear it back. Let go, and it slides up into the chat with the message
 * coming out behind it.
 */

/** Where the button is, and how far up you push it to let go of it. */
const MIC = { x: 330, y: 716, r: 20 }, UP = 92;
const EDGE = 12, FLOOR = 678, MOST = 12;
/** A voice message: its size, the middle of its button, where the bars start, how many there are, and how far apart. */
const VOICE = { w: 264, h: 74, x: 30, y: 32, bars: 58, n: 30, gap: 5, tall: 36 };
const HERS = "#ffffff", MINE = "#d8e7ff", FIELD = "#edf0f4";
const RATES = [1, 1.5, 2];
/** How often it listens, and how many bars that is. */
const RATE = 24, LIVE = 12;
const REPLIES = { voice: ["Perfect. See you there!", "Ha, deal", "Can’t wait"], text: ["Sounds good", "Okay!", "Perfect"] };
const PHOTO: Shot[] = [{ scene: 0, when: 2.4, look: WARM, amount: 0.7 }];
const USUAL: Values = { grow: 2.2, pull: 120, response: 0.36, damping: 0.82 };

interface Word { text: string; from: number; to: number }
/** What Maya said, and when she said each word of it. */
const SAID = "Hey! The train’s at seven forty, so let’s meet by platform two at quarter past. I’ll get coffee, you bring snacks.";
const WORDS: Word[] = [];
let end = 0.15;
for (const text of SAID.split(" ")) {
  const to = end + 0.11 + text.length * 0.043;
  WORDS.push({ text, from: end, to });
  end = to + (/[.!]$/.test(text) ? 0.4 : /,$/.test(text) ? 0.22 : 0.02);
}
const LONG = end;

/** How loud she was. */
const hers = (t: number) => {
  const i = WORDS.findIndex((w) => t >= w.from && t < w.to);
  if (i < 0) return 0.04;
  return (0.4 + 0.6 * hash(i + 3)) * Math.sin((Math.PI * (t - WORDS[i].from)) / (WORDS[i].to - WORDS[i].from)) ** 0.5 * (0.7 + 0.3 * hash(Math.floor(t * RATE)));
};
/** How loud you are. It isn't really listening. */
const yours = (t: number) => {
  const k = t % 2.4, n = Math.floor(t * 4.4);
  if (t < 0.2 || k > 2) return 0.04;
  return (0.3 + 0.7 * hash(n + 7)) * Math.sin(Math.PI * (t * 4.4 - n)) ** 0.6 * Math.min(1, (2 - k) * 5, k * 6 + 0.4);
};
/** A whole message in so many bars, the loudest one full height. */
function squeeze(took: number[], n: number) {
  const bars = Array.from({ length: n }, (_, i) => {
    const part = took.slice(Math.floor((i / n) * took.length), Math.max(Math.floor((i / n) * took.length) + 1, Math.floor(((i + 1) / n) * took.length)));
    return (part.reduce((sum, l) => sum + l, 0) / Math.max(1, part.length)) * (0.45 + 0.55 * hash(i * 3 + 1));
  });
  const top = Math.max(0.1, ...bars);
  return bars.map((l) => (l / top) ** 0.85);
}
const HER_WAVE = squeeze(Array.from({ length: Math.floor(LONG * RATE) }, (_, i) => hers(i / RATE)), VOICE.n);

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

type Kind = "day" | "photo" | "text" | "voice" | "typing";
/** Anything you can play. */
interface Clip { at: number; readonly secs: number }

class Msg implements Clip {
  y = new Spring(FLOOR);
  /** Where that leaves it, once anything below has opened up. */
  top = FLOOR;
  here = new Spring(0);
  /** How open the words are, and whether your finger's on the bars. */
  open = new Spring(0);
  rub = new Spring(0);
  at = 0;
  /** None, sent, there, or seen. */
  ticks = 0;
  unheard = false;
  /** On its way up from the bar: the button, if it's something you said, or the words if it's something you typed. */
  fly: { x: Spring; y: Spring; r: Spring; from: number } | null = null;
  rise = new Spring(0);
  /** How much taller it is with the words showing. */
  more: number;
  constructor(readonly id: number, readonly kind: Kind, readonly mine: boolean, readonly text: string, readonly time: string, public high: number, readonly wave: number[] = [], readonly secs = 0, readonly words: Word[] = []) {
    this.more = words.length ? 99 : 0;
  }
}

type State = "idle" | "rec" | "lock" | "pause";
const LAYERS = ["field", "plus", "clock", "hint", "hands", "paused", "bin", "tip"] as const;
type Layer = (typeof LAYERS)[number];

export class VoiceSim implements Sim {
  finger = new Finger(330, 120);
  cue?: (name: string, p?: number) => void;
  t = 0;
  state: State = "idle";
  private quiet = 99;
  on = Object.fromEntries(LAYERS.map((l) => [l, new Spring(0)])) as Record<Layer, Spring>;
  private soon = new Later();
  private round = 0;

  /* What's been said. */
  list: Msg[] = [];
  private made = 0;
  text = "";
  typing = false;
  private told = { voice: 0, text: 0 };
  playing: Clip | null = null;
  rate = 0;

  /* What's being said. */
  secs = 0;
  took: number[] = [];
  draft: Clip = { at: 0, secs: 0 };
  /** All of it, instead of the last bit of it. */
  whole = new Spring(0);

  /* The button. */
  x = new Spring(0);
  y = new Spring(0);
  big = new Spring(0);
  arrow = new Spring(0);
  loud = new Spring(0);
  /** The next one, coming up where the last one was. */
  born = new Spring(1);
  lid = new Spring(0);
  private dent = new Spring(0);
  held = false;
  /** It was already an arrow when you put your finger on it, so letting go means send. */
  private armed = false;
  private grip = { x: 0, y: 0, way: "" as "" | "x" | "y" };
  private short = 0;
  private gone = 0;
  v = { ...USUAL };

  constructor(private given: Values) {
    Object.assign(this.v, given);
    this.open();
    LAYERS.forEach((l) => this.on[l].jump(this.has(l) ? 1 : 0));
  }

  get recording() {
    return this.state !== "idle";
  }
  get busy() {
    return this.quiet < 9 && (this.recording || !!this.playing || this.text !== "" || this.list.length > 5);
  }
  /** How far you've dragged it towards the bin, and towards the lock. */
  get pulled() {
    return this.state === "rec" ? norm(-this.x.x, 0, this.v.pull) : 0;
  }
  get risen() {
    return this.state === "rec" ? norm(-this.y.x, 0, UP) : 0;
  }
  get radius() {
    return lerp(MIC.r, MIC.r * this.v.grow, this.big.x) * (1 - this.dent.x * 0.06) * (1 - this.pulled * 0.36);
  }
  get mic() {
    return { x: MIC.x + this.x.x - 8 * clamp(this.big.x, 0, 1), y: MIC.y + this.y.x };
  }
  cancel() {
    this.armed = this.held = false;
    this.dent.target = this.x.target = this.y.target = 0;
    if (this.state === "rec") this.state = "idle";
  }
  private open() {
    this.list = [];
    this.made = 0;
    this.playing = null;
    this.rate = 0;
    this.typing = false;
    this.told = { voice: 0, text: 0 };
    this.add("day", false, { text: "Today", high: 26 });
    this.add("text", true, { text: "Where are we going?", time: "9:30" }).ticks = 3;
    this.add("photo", false, { text: "This beach, Saturday?", time: "9:31", high: 172 });
    this.add("text", true, { text: "Yes! What time?", time: "9:34" }).ticks = 3;
    this.add("voice", false, { time: "9:36", high: VOICE.h, wave: HER_WAVE, secs: LONG, words: WORDS }).unheard = true;
    this.list.forEach((m) => m.here.jump(1));
    this.lay(true);
    this.place();
  }
  /** For the script, which can't be sure what state a person left it in. */
  clean() {
    this.round++;
    this.state = "idle";
    this.quiet = 99;
    this.text = "";
    this.gone = this.short = 0;
    this.held = this.armed = false;
    this.born.target = 1;
    this.x.target = this.y.target = this.dent.target = 0;
    this.open();
  }
  private then(wait: number, fn: () => void) {
    const { round } = this;
    this.soon.in(wait, () => round === this.round && fn());
  }
  has(l: Layer): boolean {
    const hands = this.state === "lock" || this.state === "pause";
    switch (l) {
      case "field": return !this.recording;
      case "plus": return !this.recording && this.gone <= 0;
      case "clock": return this.recording;
      case "hint": return this.state === "rec";
      case "hands": return hands;
      case "paused": return this.state === "pause";
      case "bin": return hands || this.gone > 0 || this.pulled > 0.1;
      case "tip": return this.short > 0 && !this.recording;
    }
  }

  /* The conversation. */
  private add(kind: Kind, mine: boolean, m: { text?: string; time?: string; high?: number; wave?: number[]; secs?: number; words?: Word[] } = {}) {
    const made = new Msg(this.made++, kind, mine, m.text ?? "", m.time ?? "9:41", m.high ?? 39, m.wave, m.secs, m.words);
    made.here.target = 1;
    this.list.push(made);
    if (this.list.length > MOST) this.list.shift();
    this.lay();
    made.y.jump(made.y.target);
    return made;
  }
  private lay(now = false) {
    let y = FLOOR;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i], after = this.list[i + 1];
      if (after) y -= after.mine === m.mine && m.kind !== "day" ? 5 : 12;
      y -= m.high;
      m.y.target = y;
      if (now) m.y.jump(y);
    }
  }
  /** Anything that opens up, opens upwards. */
  private place() {
    let up = 0;
    for (const m of this.list.toReversed()) {
      up += m.open.x * m.more;
      m.top = m.y.x - up;
    }
  }
  private get last() {
    return this.list.findLast((m) => m.kind === "voice" && m.mine);
  }
  find(id: number) {
    return this.list.find((m) => m.id === id);
  }
  say() {
    const text = this.text.trim().slice(0, 160);
    this.quiet = 0;
    if (!text) return;
    this.text = "";
    const m = this.add("text", true, { text });
    m.here.jump(1);
    m.rise.jump(1);
    m.rise.target = 0;
    this.cue?.("send");
    this.deliver(m, 1.1);
    this.answer(REPLIES.text[this.told.text++ % 3], 1.5);
  }
  private deliver(m: Msg, seen: number) {
    [0.35, 0.8, seen].forEach((wait, i) => this.then(wait, () => (m.ticks = i + 1)));
  }
  private answer(text: string, wait: number) {
    this.then(wait, () => {
      if (!this.typing) this.add("typing", false);
      this.typing = true;
    });
    this.then(wait + 1.5, () => {
      this.typing = false;
      this.list = this.list.filter((m) => m.kind !== "typing");
      this.add("text", false, { text });
      this.cue?.("reply");
    });
  }

  /* Holding the button. */
  grab(x: number, y: number) {
    this.quiet = 0;
    this.dent.target = 1;
    this.armed = this.state === "lock" || this.state === "pause" || !!this.text.trim();
    if (this.armed) return;
    this.held = true;
    this.grip = { x, y, way: "" };
    this.start();
  }
  drag(x: number, y: number) {
    if (!this.held || this.state !== "rec") return;
    const g = this.grip, dx = Math.min(0, x - g.x), dy = Math.min(0, y - g.y);
    if (!g.way && Math.max(-dx, -dy) > 8) g.way = -dx > -dy ? "x" : "y";
    // One way or the other. Nobody means both.
    if (g.way === "x" && dx > -8 && dy < -14) g.way = "y";
    if (g.way === "y" && dy > -8 && dx < -14) g.way = "x";
    this.x.jump(g.way === "x" ? dx : 0);
    this.y.jump(g.way === "y" ? dy : 0);
    if (this.pulled >= 1) this.drop(true);
    else if (this.risen >= 1) this.lock();
  }
  drop(never = false) {
    this.dent.target = 0;
    if (this.armed) {
      this.armed = false;
      return this.tap();
    }
    if (!this.held) return;
    this.held = false;
    if (this.state !== "rec") return;
    if (never) return this.never();
    if (this.secs < 0.45) {
      this.short = 2.6;
      this.state = "idle";
      this.x.target = this.y.target = 0;
      return;
    }
    this.send();
  }
  /** A press, from something that can't hold. Or the arrow. */
  tap() {
    this.quiet = 0;
    if (this.text.trim()) this.say();
    else if (this.recording) this.send();
    else {
      this.start();
      this.lock();
    }
  }
  private start() {
    this.playing = null;
    this.state = "rec";
    this.secs = this.gone = this.short = 0;
    this.took = [];
    this.draft = { at: 0, secs: 0 };
    this.whole.jump(0);
    this.cue?.("on");
  }
  private lock() {
    this.state = "lock";
    this.held = false;
    this.x.target = this.y.target = this.dent.target = 0;
    this.cue?.("snap");
  }
  /** Stop for a second, so you can hear it. Or carry on. */
  hush() {
    this.quiet = 0;
    if (this.state === "pause") {
      this.state = "lock";
      this.playing = null;
    } else if (this.state === "lock") {
      this.state = "pause";
      this.draft = { at: 0, secs: this.secs };
    }
    this.cue?.("tap");
  }
  never() {
    this.quiet = 0;
    this.state = "idle";
    this.playing = null;
    this.gone = 0.75;
    this.x.target = this.y.target = 0;
    this.on.hint.jump(0);
    this.cue?.("off");
  }
  private send() {
    const { mic, radius } = this;
    this.state = "idle";
    this.playing = null;
    const m = this.add("voice", true, { high: VOICE.h, wave: squeeze(this.took, VOICE.n), secs: Math.max(1, this.secs) });
    m.here.jump(1);
    m.fly = { x: new Spring(mic.x), y: new Spring(mic.y), r: new Spring(radius), from: mic.x };
    [this.x, this.y, this.big, this.arrow, this.born].forEach((s) => s.jump(0));
    this.then(0.18, () => (this.born.target = 1));
    this.cue?.("send");
    const seen = 1.6 + Math.min(this.secs, 5) * 0.3;
    this.deliver(m, seen);
    this.answer(REPLIES.voice[this.told.voice++ % 3], seen + 0.5);
  }

  /* Playing one back. */
  play(c: Clip) {
    this.quiet = 0;
    this.playing = this.playing === c ? null : c;
    if (c instanceof Msg) c.unheard = false;
    this.cue?.("tap");
  }
  seek(m: Msg, at: number) {
    this.quiet = 0;
    m.unheard = false;
    m.at = clamp(at, 0, m.secs - 0.05);
  }
  rub(m: Msg, on: boolean) {
    m.rub.target = on ? 1 : 0;
  }
  faster() {
    this.quiet = 0;
    this.rate = (this.rate + 1) % RATES.length;
    this.cue?.("step", this.rate / 2);
  }
  read(m: Msg) {
    this.quiet = 0;
    m.open.target = 1 - m.open.target;
    this.cue?.(m.open.target ? "open" : "shut");
  }

  step(dt: number) {
    const v = Object.assign(this.v, this.given);
    this.finger.step(dt);
    if (!motion.reduced) this.t += dt;
    this.quiet = this.held || this.recording || this.playing ? 0 : this.quiet + dt;
    this.soon.step(dt);
    this.gone = Math.max(0, this.gone - dt);
    this.short = Math.max(0, this.short - dt);

    const talking = this.state === "rec" || this.state === "lock", p = this.playing;
    if (talking) {
      this.secs += dt;
      while (this.took.length < Math.floor(this.secs * RATE)) this.took.push(yours(this.took.length / RATE));
      if (this.secs >= 59.9) this.hush();
    }
    if (p) {
      p.at += dt * RATES[this.rate];
      if (p.at >= p.secs) {
        p.at = 0;
        this.playing = null;
      }
    }
    // These follow something, so there's nothing to fade when they don't glide.
    const follow = (s: Spring, to: number, response: number, damping: number) => {
      if (motion.reduced) return s.jump(to);
      s.target = to;
      s.step(dt, response, damping);
    };
    follow(this.loud, talking ? yours(this.secs) : 0, 0.14, 1);
    this.whole.target = this.state === "pause" ? 1 : 0;
    this.whole.step(dt, 0.34, 1);

    /* The button. */
    this.x.step(dt, 0.34, 0.86);
    this.y.step(dt, 0.34, 0.86);
    this.big.target = this.state === "rec" ? 1 : this.recording ? 0.1 : 0;
    this.big.step(dt, v.response, v.damping);
    this.arrow.target = this.state === "lock" || this.state === "pause" || this.text.trim() ? 1 : 0;
    this.arrow.step(dt, 0.22, 1);
    this.born.step(dt, 0.34, 0.78);
    this.dent.step(dt, 0.14, 1);
    follow(this.lid, this.gone > 0.4 ? 1 : this.pulled * 0.6, 0.2, 0.7);

    this.lay();
    for (const m of this.list) {
      m.y.step(dt, 0.4, 0.88);
      m.here.step(dt, 0.32, 0.86);
      m.open.step(dt, 0.36, 1);
      m.rub.step(dt, 0.2, 1);
      m.rise.step(dt, v.response, 0.9);
      const f = m.fly;
      if (!f) continue;
      f.x.target = 360 - EDGE - VOICE.w + VOICE.x;
      f.y.target = m.y.target + VOICE.y;
      f.r.target = MIC.r;
      for (const s of [f.x, f.y, f.r]) s.step(dt, v.response * 1.15, 0.9);
      if (f.x.done && f.y.done && m.y.done) m.fly = null;
    }
    this.place();
    LAYERS.forEach((l) => {
      const o = this.on[l];
      o.target = this.has(l) ? 1 : 0;
      o.step(dt, o.target ? 0.3 : 0.2, 1);
    });
  }

  /** Where the last thing you said is, for the script. */
  get where() {
    return { hers: this.list.find((m) => m.words.length)?.top ?? 0, yours: this.last?.top ?? 0 };
  }
}

/* Drawing. */
const PAD = 8;
/** What it sounded like. Blue's what you've heard. The ones under your finger stand up. */
function drawBars(el: HTMLCanvasElement, wave: number[], far: number, off: string, rub: number, knob: number, zoom: number) {
  const w = VOICE.n * VOICE.gap, k = fit(el, w + PAD * 2, VOICE.tall, zoom, 520), g = el.getContext("2d")!, mid = VOICE.tall / 2, x = far * w;
  g.setTransform(k, 0, 0, k, PAD * k, 0);
  g.clearRect(-PAD, 0, w + PAD * 2, VOICE.tall);
  wave.forEach((l, i) => {
    const bx = (i + 0.5) * VOICE.gap, tall = Math.min(VOICE.tall, (4 + l * 22) * (1 + 0.5 * rub * Math.exp(-(((bx - x) / 15) ** 2))));
    g.fillStyle = mixHex(off, BLUE, clamp((x - bx) / VOICE.gap + 0.5, 0, 1));
    g.beginPath();
    g.roundRect(bx - 1.5, mid - tall / 2, 3, tall, 1.5);
    g.fill();
  });
  if (knob < 0.01) return;
  g.globalAlpha = knob;
  g.fillStyle = BLUE;
  g.beginPath();
  g.arc(x, mid, 5 + rub * 1.5, 0, 7);
  g.fill();
  g.globalAlpha = 1;
}

const HANDS = { n: 24, w: 24 * 5, h: 28 };
/** What it's hearing now, going off to the left. Or all of it, once you stop. */
function drawLive(el: HTMLCanvasElement, sim: VoiceSim, zoom: number) {
  const { n, w, h } = HANDS, k = fit(el, w, h, zoom, 420), g = el.getContext("2d")!, all = squeeze(sim.took, n), part = sim.secs * LIVE, slip = part % 1, whole = clamp(sim.whole.x, 0, 1);
  const far = sim.draft.secs ? sim.draft.at / sim.draft.secs : 0;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, w, h);
  for (let j = 0; j <= n; j++) {
    const i = Math.floor(part) - 1 - j, live = i < 0 ? 0 : Math.max(sim.took[i * 2] ?? 0, sim.took[i * 2 + 1] ?? 0);
    const at = n - 1 - j, tall = 3 + lerp(live, all[at] ?? 0, whole) * 20, x = w - 2.5 - (j + slip * (1 - whole)) * 5;
    g.globalAlpha = clamp(Math.min(x / 14 + whole, (w - x) / 5), 0, 1);
    g.fillStyle = whole > 0.5 && (at + 0.5) / n > far ? "#a3abb8" : whole > 0.5 ? BLUE : mixHex("#5b6472", "#a3abb8", whole);
    g.beginPath();
    g.roundRect(x - 1.5, h / 2 - tall / 2, 3, tall, 1.5);
    g.fill();
  }
  g.globalAlpha = 1;
}

const HALO = 240;
/** The room your voice takes up. */
function drawHalo(el: HTMLCanvasElement, sim: VoiceSim, zoom: number) {
  const k = fit(el, HALO, HALO, zoom, 560), g = el.getContext("2d")!, big = clamp(sim.big.x, 0, 1.2), loud = motion.reduced ? 0.3 : sim.loud.x;
  g.setTransform(k, 0, 0, k, (HALO / 2) * k, (HALO / 2) * k);
  g.clearRect(-HALO / 2, -HALO / 2, HALO, HALO);
  g.fillStyle = BLUE;
  g.globalAlpha = 0.14 * clamp(big, 0, 1) * (1 - sim.pulled);
  for (const [far, wild, way] of [[11, 22, 1], [4, 14, -1.3]]) {
    const r = sim.radius + (far + loud * wild) * big, off = (0.012 + loud * 0.035) * big, t = sim.t * 2.2 * way;
    g.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2, d = r * (1 + off * (Math.sin(a * 2 + t) + Math.sin(a * 3 - t * 1.4)));
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.fill();
  }
  g.globalAlpha = 1;
}

const PLAY = "M8.2 5.4v13.2a.9.9 0 0 0 1.4.75l10-6.6a.9.9 0 0 0 0-1.5l-10-6.6a.9.9 0 0 0-1.4.75Z", STOP = "M7.2 5h3.2v14H7.2ZM13.6 5h3.2v14h-3.2Z";
const Mic = ({ className = "size-[22px]" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3.2" width="6" height="11" rx="3" fill="currentColor" stroke="none" /><path d="M5.8 11.2a6.2 6.2 0 0 0 12.4 0M12 17.6v3" /></svg>
);
const Solid = ({ d, className }: { d: string; className?: string }) => <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor"><path d={d} /></svg>;
/** One's sent, two's there, and blue's seen. */
const Ticks = () => (
  <svg aria-hidden viewBox="0 0 18 12" className="ml-[4px] inline h-[12px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1.2 6.6 4.4 9.8l6-7.6" className="transition-opacity duration-150" /><path d="m7.6 9.2.6.6 6.4-7.6" strokeDasharray="12" className="transition-[stroke-dashoffset] duration-200 ease-out" />
  </svg>
);

/** What'd make it look different, so it's only measured once. */
const like = (m: Msg) => `${m.kind} ${m.text}`;

export function VoiceView({ stage }: { stage: Stage<VoiceSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  const sizes = useRef<Record<string, number>>({}), lefts = useRef<Record<string, number>>({}), drawn = useRef<Record<string, string>>({});
  const shown = useRef(""), [, redraw] = useState("");
  const [photo] = useStills(PHOTO);
  const mic = useDrag(stage, {
    down: (x, y) => stage.sim.grab(x, y + SCREEN),
    move: (x, y) => stage.sim.drag(x, y + SCREEN),
    up: () => stage.sim.drop(),
  });
  const write = (name: string, text: string) => {
    const e = el.current[name];
    if (e && e.textContent !== text) e.textContent = text;
  };

  /** Anything with a button and bars. */
  const voice = (m: Msg) => {
    const { sim } = stage, e = el.current, { id } = m, box = e[`v${id}`]!, f = m.fly, t = f ? norm(f.x.x, f.from, f.x.target) : 1, r = f ? f.r.x : MIC.r;
    const tall = VOICE.h + clamp(m.open.x, 0, 1) * m.more, rest = m.mine ? 360 - EDGE - VOICE.w : EDGE, cx = f ? f.x.x : rest + VOICE.x, cy = f ? f.y.x : m.top + VOICE.y;
    // The button goes first. The rest of it's whatever's between there and the edge.
    const left = cx - r - (VOICE.x - MIC.r) * t, top = cy - r - (VOICE.y - MIC.r) * t, right = f ? lerp(f.from + r, 360 - EDGE, t) : left + VOICE.w;
    e[`b${id}`]!.style.transform = `translate(${left}px, ${top}px)`;
    e[`b${id}`]!.style.zIndex = f ? "30" : "";
    box.style.width = `${right - left}px`;
    box.style.height = `${f ? lerp(r * 2, tall, t) : tall}px`;
    const here = m.here.x, dx = cx - left - VOICE.x, dy = cy - top - VOICE.y, play = e[`y${id}`]!, inside = e[`i${id}`]!;
    box.style.opacity = String(clamp(here * 1.6, 0, 1));
    box.style.transform = here < 0.999 ? `scale(${lerp(0.9, 1, here)})` : "";
    play.style.transform = f ? `translate(${dx}px, ${dy}px) scale(${r / MIC.r})` : "";
    inside.style.transform = f ? `translate(${dx}px, ${dy}px)` : "";
    inside.style.opacity = String(norm(t, 0.3, 0.85));
    const on = sim.playing === m, far = m.secs ? m.at / m.secs : 0, knob = clamp(Math.max(m.rub.x, on || m.at > 0 ? 1 : 0), 0, 1);
    e[`o${id}`]!.setAttribute("d", on ? STOP : PLAY);
    e[`g${id}`]!.style.opacity = String(norm(t, 0.35, 0.8));
    e[`n${id}`]!.style.opacity = String(1 - norm(t, 0.1, 0.5));
    play.setAttribute("aria-label", on ? "Pause" : `Play ${m.mine ? "your" : "Maya’s"} message, ${Math.round(m.secs)} seconds`);
    const look = `${far.toFixed(3)} ${m.rub.x.toFixed(2)} ${knob.toFixed(2)} ${stage.zoom.toFixed(2)}`;
    if (drawn.current[id] !== `${m.secs} ${look}`) {
      drawn.current[id] = `${m.secs} ${look}`;
      drawBars(e[`w${id}`] as HTMLCanvasElement, m.wave, far, m.mine ? "#9db6df" : "#b4bcc8", m.rub.x, knob, stage.zoom);
    }
    write(`s${id}`, clock(on || m.at ? m.at : m.secs));
    e[`u${id}`]!.style.opacity = m.unheard ? "1" : "0";
    write(`r${id}`, `${RATES[sim.rate]}×`);
    e[`r${id}`]!.setAttribute("aria-label", `Speed, ${RATES[sim.rate]}×`);
    const scrub = e[`h${id}`] as HTMLInputElement;
    if (document.activeElement !== scrub || on) scrub.value = String(m.at);
    scrub.setAttribute("aria-valuetext", `${clock(m.at)} of ${clock(m.secs)}`);

    const words = e[`p${id}`];
    if (!words) return;
    const open = m.open.target > 0.5, now = on || m.at > 0 ? m.words.findLastIndex((w) => m.at >= w.from) : m.words.length;
    write(`q${id}`, open ? "Hide" : "Transcript");
    e[`q${id}`]!.setAttribute("aria-expanded", String(open));
    words.inert = !open;
    words.style.opacity = String(norm(m.open.x, 0.35, 1));
    if (words.dataset.now !== String(now)) {
      words.dataset.now = String(now);
      [...words.children].forEach((w, i) => ((w as HTMLElement).style.color = i <= now ? "#0d1117" : "#848c99"));
    }
  };

  const paint = () => {
    const { sim } = stage, e = el.current as Record<string, HTMLElement>, { state } = sim;
    const on = (l: Layer) => clamp(sim.on[l].x, 0, 1);
    const show = (name: string, p: number) => {
      e[name].style.opacity = String(p);
      e[name].style.visibility = p > 0.004 ? "" : "hidden";
    };
    const now = sim.list.map((m) => `${m.id}${like(m)}`).join();
    if (now !== shown.current) redraw((shown.current = now));

    /* The conversation. */
    e.chat.inert = sim.recording;
    write("who", sim.typing ? "typing…" : "online");
    e.who.style.color = sim.typing ? BLUE : SOFT;
    for (const m of sim.list) {
      const row = e[`b${m.id}`], body = row?.firstElementChild as HTMLElement | undefined;
      if (!row || !body) continue;
      m.high = sizes.current[like(m)] ?? m.high;
      m.more = sizes.current[`${like(m)} words`] ?? m.more;
      if (m.mine && m.kind !== "day") {
        const [one, two] = row.querySelectorAll<SVGPathElement>("[data-ticks] path");
        one.style.opacity = m.ticks ? "1" : "0";
        two.style.strokeDashoffset = m.ticks > 1 ? "0" : "12";
        one.parentElement!.style.color = m.ticks > 2 ? BLUE : SOFT;
      }
      if (m.kind === "voice") {
        voice(m);
        continue;
      }
      const up = m.rise.x, here = m.here.x;
      row.style.transform = `translateY(${lerp(m.top, 697, up)}px)`;
      row.style.zIndex = up > 0.02 ? "30" : "";
      body.style.opacity = String(clamp(here * 1.6, 0, 1));
      body.style.transform = `translateX(${(50 - (lefts.current[like(m)] ?? 50)) * up}px) scale(${lerp(0.9, 1, here)})`;
      if (m.mine && m.kind === "text") body.style.background = up > 0.01 ? mixHex(MINE, FIELD, clamp(up, 0, 1)) : MINE;
      if (m.kind === "typing") [...body.children].forEach((d, i) => ((d as HTMLElement).style.transform = `translateY(${-3 * Math.max(0, Math.sin(sim.t * 7 - i * 0.9))}px)`));
    }

    /* The bar along the bottom. */
    const { pulled, risen } = sim, hint = on("hint"), hands = on("hands");
    show("plus", on("plus"));
    show("bin", clamp(Math.max(hands, sim.has("bin") && hands < 0.5 ? on("bin") : 0), 0, 1));
    e.bin.style.color = mixHex(SOFT, RED, hands > 0.5 ? 1 : Math.max(pulled, on("bin")));
    e.bin.style.transform = `scale(${lerp(0.7, 1, on("bin"))})`;
    e.lid.style.transform = `rotate(${sim.lid.x * -26}deg)`;
    show("field", on("field"));
    e.fieldBox.style.transform = `translateX(${(1 - on("field")) * -10}px)`;
    show("clock", on("clock"));
    e.clock.style.transform = `translateX(${(1 - on("clock")) * 10}px)`;
    write("time", clock(sim.secs));
    const still = on("paused");
    e.dot.style.opacity = String((1 - still) * (motion.reduced ? 1 : 0.62 + 0.38 * Math.cos(sim.secs * 6.28)));
    show("hear", still);
    e.hearPath.setAttribute("d", sim.playing === sim.draft ? STOP : PLAY);
    e.hear.setAttribute("aria-label", sim.playing === sim.draft ? "Pause" : "Listen to it first");
    show("hint", hint * (1 - norm(pulled, 0.05, 0.4)) * (1 - risen));
    e.hint.style.transform = `translateX(${(1 - hint) * 24 + sim.x.x * 0.4}px)`;
    if (!motion.reduced) e.hint.style.backgroundPosition = `${100 - ((sim.t * 0.55) % 1) * 200}% 0`;
    show("hands", hands);
    if (hands > 0.004) drawLive(e.live as HTMLCanvasElement, sim, stage.zoom);
    e.hushStop.style.opacity = String(1 - still);
    e.hushMic.style.opacity = String(still);
    e.hush.setAttribute("aria-label", state === "pause" ? "Carry on recording" : "Pause recording");
    const field = e.fieldBox as HTMLInputElement;
    if (field.value !== sim.text) field.value = sim.text;
    (["field", "hands", "bin"] as const).forEach((l) => (e[l].inert = l === "bin" ? !sim.has("hands") : !sim.has(l)));
    e.hear.inert = state !== "pause";

    /* The button. */
    const { x, y } = sim.mic, big = clamp(sim.big.x, 0, 1.3), arrow = clamp(sim.arrow.x, 0, 1), born = clamp(sim.born.x, 0, 1.2);
    e.mic.style.transform = `translate(${x}px, ${y}px)`;
    e.disc.style.transform = `scale(${(sim.radius / MIC.r) * born})`;
    // Filling up with red, rather than turning it: halfway from blue to red is purple.
    e.fill.style.transform = `scale(${norm(pulled, 0.25, 1)})`;
    e.talk.style.opacity = String((1 - arrow) * clamp(born, 0, 1));
    e.talk.style.transform = `scale(${lerp(1, 0.6, arrow) * lerp(1, 1.5, big) * (1 - pulled * 0.3)})`;
    e.go.style.opacity = String(arrow * clamp(born, 0, 1));
    e.go.style.transform = `scale(${lerp(0.6, 1, arrow)})`;
    e.halo.style.visibility = big > 0.02 ? "" : "hidden";
    if (big > 0.02) drawHalo(e.halo as HTMLCanvasElement, sim, stage.zoom);
    e.press.setAttribute("aria-label", sim.text.trim() || sim.has("hands") ? "Send" : "Record a voice message");
    show("lock", hint * (1 - norm(pulled, 0.05, 0.4)));
    e.lock.style.height = `${lerp(84, 46, risen)}px`;
    e.lock.style.transform = `translateY(${(1 - hint) * 34 + sim.y.x * 0.42}px) scale(${lerp(0.8, 1, hint)})`;
    e.hoop.style.transform = `translateY(${(1 - risen) * -2.4}px)`;
    e.chev.style.opacity = String(1 - norm(risen, 0, 0.5));
    e.chev.style.transform = motion.reduced ? "" : `translateY(${Math.sin(sim.t * 4.5) * 2}px)`;
    show("tip", on("tip"));
    e.tip.style.transform = `translateY(${(1 - on("tip")) * 6}px) scale(${lerp(0.94, 1, on("tip"))})`;
    if (stage.mode !== "live") return;
    const last = sim.list.at(-1)!;
    write("news", state === "rec" ? "Recording. Slide left to cancel, or up to lock." : state === "lock" ? "Recording, hands free." : state === "pause" ? "Paused." : sim.has("tip") ? "Hold to record, let go to send." : !sim.has("plus") ? "Cancelled." : sim.typing ? "Maya is typing." : last.kind === "text" && !last.mine ? `Maya: ${last.text}` : last.mine && last.ticks > 1 ? "Sent." : "");
  };

  // Measure anything new, and put it where it goes before anyone sees it.
  useLayoutEffect(() => {
    for (const m of stage.sim.list) {
      const box = el.current[`b${m.id}`], words = el.current[`p${m.id}`];
      if (box && (m.kind === "text" || m.kind === "photo")) {
        sizes.current[like(m)] = box.offsetHeight;
        lefts.current[like(m)] = (box.firstElementChild as HTMLElement).offsetLeft;
      }
      if (words) sizes.current[`${like(m)} words`] = words.offsetHeight;
    }
    paint();
  });

  const meta = (m: Msg, className = "") => <span className={`flex items-center text-[12px] leading-[16px] tabular-nums text-[#5b6472] ${className}`}>{m.time}{m.mine && <span data-ticks className="transition-colors duration-200"><Ticks /></span>}</span>;
  const shade = "shadow-[0_1px_1.5px_#10182814]";
  /** Do something with a message, if it's still there. */
  const to = (id: number, fn: (m: Msg) => void) => click(stage, () => {
    const m = stage.sim.find(id);
    if (m) fn(m);
  });

  const message = (m: Msg) => {
    const { id } = m, side = m.mine ? "justify-end" : "justify-start", spot = "absolute left-0 top-0 will-change-transform";
    if (m.kind === "day") return <p key={id} ref={at(`b${id}`)} className={`${spot} w-[360px] text-center`}><span className={`inline-block rounded-full bg-white px-[11px] text-[12px] font-medium leading-[24px] text-[#5b6472] ${shade}`}>{m.text}</span></p>;
    if (m.kind === "typing") return <div key={id} ref={at(`b${id}`)} className={`${spot} flex w-[360px] px-[12px]`}><span className={`flex h-[39px] origin-bottom-left items-center gap-[4px] rounded-[19px] bg-white px-[15px] ${shade}`}>{[0, 1, 2].map((i) => <i key={i} className="size-[7px] rounded-full bg-[#98a0ad]" />)}</span></div>;
    if (m.kind === "photo") return (
      <div key={id} ref={at(`b${id}`)} className={`${spot} flex w-[360px] px-[12px] ${side}`}>
        <div className={`relative w-[216px] rounded-[20px] bg-white p-[4px] ${shade}`}>
          <div role="img" aria-label="A beach at sunset" className="h-[126px] rounded-[16px] bg-[#e9edf2] bg-cover bg-center" style={{ backgroundImage: photo }} />
          <p className="px-[9px] pb-[6px] pt-[7px] text-[16px] leading-[25px]">{m.text}</p>
          {meta(m, "absolute bottom-[8px] right-[12px]")}
        </div>
      </div>
    );
    if (m.kind === "text") return (
      <div key={id} ref={at(`b${id}`)} className={`${spot} flex w-[360px] px-[12px] ${side}`}>
        <p className={`relative max-w-[272px] break-words rounded-[19px] py-[9px] pl-[14px] pr-[12px] text-[16px] leading-[21px] ${m.mine ? "origin-bottom-right" : `origin-bottom-left ${shade}`}`} style={{ background: m.mine ? MINE : HERS }}>
          {m.text}<span aria-hidden className={`inline-block h-[10px] ${m.mine ? "w-[62px]" : "w-[38px]"}`} />
          {meta(m, "absolute bottom-[7px] right-[12px]")}
        </p>
      </div>
    );
    return (
      <div key={id} ref={at(`b${id}`)} className={spot}>
        <div ref={at(`v${id}`)} className={`relative overflow-hidden rounded-[20px] ${m.mine ? "origin-bottom-right" : `origin-bottom-left ${shade}`}`} style={{ width: VOICE.w, height: VOICE.h, background: m.mine ? MINE : HERS }}>
          <div ref={at(`i${id}`)} className="absolute left-0 top-0" style={{ width: VOICE.w }}>
            <canvas ref={at(`w${id}`)} aria-hidden className="absolute max-w-none" style={{ left: VOICE.bars - PAD, top: VOICE.y - VOICE.tall / 2, width: VOICE.n * VOICE.gap + PAD * 2, height: VOICE.tall }} />
            <input
              ref={at(`h${id}`)} type="range" min={0} max={m.secs} step={0.05} defaultValue={0} aria-label="Where in the message" data-sound="none"
              onInput={(e) => {
                stage.takeOver();
                const it = stage.sim.find(id);
                if (it) stage.sim.seek(it, Number(e.currentTarget.value));
              }}
              onPointerDown={() => to(id, (it) => stage.sim.rub(it, true))()} onPointerUp={() => to(id, (it) => stage.sim.rub(it, false))()} onPointerCancel={() => to(id, (it) => stage.sim.rub(it, false))()}
              onKeyDown={(e) => e.stopPropagation()}
              className={`${RING} absolute h-[40px] cursor-pointer touch-none appearance-none rounded-[10px] bg-transparent outline-offset-0! [&::-webkit-slider-thumb]:size-[2px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:opacity-0`}
              style={{ left: VOICE.bars, top: VOICE.y - 20, width: VOICE.n * VOICE.gap }}
            />
            <button
              ref={at(`r${id}`)} type="button" data-sound="none" onClick={click(stage, () => stage.sim.faster())}
              className={`${RING} absolute right-[10px] h-[28px] w-[38px] touch-manipulation rounded-full bg-[#0d1117]/7 text-[13px] font-semibold tabular-nums text-[#0d1117] outline-offset-1! transition-transform duration-100 before:absolute before:-inset-[9px] active:scale-95`}
              style={{ top: VOICE.y - 14 }}
            />
            <span ref={at(`s${id}`)} className="absolute top-[51px] text-[12px] leading-[16px] tabular-nums text-[#5b6472]" style={{ left: VOICE.bars }} />
            <span ref={at(`u${id}`)} aria-hidden className="absolute left-[89px] top-[56px] size-[7px] rounded-full bg-[#0a66ff] transition-opacity duration-200" />
            {m.words.length > 0 && <button ref={at(`q${id}`)} type="button" data-sound="none" onClick={to(id, (it) => stage.sim.read(it))} className={`${RING} absolute left-[107px] top-[50px] touch-manipulation rounded-[4px] text-[13px] font-medium leading-[18px] text-[#0a66ff] outline-offset-2! before:absolute before:-inset-x-[10px] before:-bottom-[8px] before:-top-[6px]`} />}
            {meta(m, "absolute right-[12px] top-[51px]")}
          </div>
          <button ref={at(`y${id}`)} type="button" data-sound="none" onClick={to(id, (it) => stage.sim.play(it))} className={`${RING} absolute grid size-[40px] touch-manipulation place-items-center rounded-full bg-[#0a66ff] text-white outline-offset-2!`} style={{ left: VOICE.x - 20, top: VOICE.y - 20 }}>
            <svg ref={at(`g${id}`)} aria-hidden viewBox="0 0 24 24" className="col-start-1 row-start-1 size-[22px]" fill="currentColor"><path ref={at(`o${id}`)} d={PLAY} /></svg>
            <span ref={at(`n${id}`)} className="col-start-1 row-start-1 opacity-0"><Mic /></span>
          </button>
          {m.words.length > 0 && (
            <p ref={at(`p${id}`)} className="absolute left-0 w-full px-[16px] pb-[13px] pt-[2px] text-[15px] leading-[21px]" style={{ top: VOICE.h }}>
              {m.words.map((w, i) => <span key={i} onClick={to(id, (it) => stage.sim.seek(it, w.from))} className="cursor-pointer transition-colors duration-150">{w.text} </span>)}
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <Handset stage={stage} paint={paint}>
      <div className="absolute inset-0 bg-[#eff2f6] text-[#0d1117]" style={{ fontFamily: SYSTEM }}>
        <p ref={at("news")} role="status" className="sr-only" />
        <div ref={at("chat")}>{stage.sim.list.map(message)}</div>

        <div className="absolute inset-x-0 top-0 z-10 h-[108px] border-b border-[#0d1117]/8 bg-white">
          <div className="absolute inset-x-0 top-[58px] flex h-[46px] items-center pl-[6px] pr-[18px]">
            <Icon d={GLYPH.back} size={28} width={2.1} className="text-[#0a66ff]" />
            <span aria-hidden className="relative grid size-[38px] place-items-center rounded-full bg-[#ffe0cf] text-[17px] font-semibold text-[#8f3d16]">M<i className="absolute -bottom-px -right-px size-[12px] rounded-full border-2 border-white bg-[#22b45a]" /></span>
            <p className="ml-[10px] flex-1 text-[17px] font-semibold leading-[20px]">Maya<span ref={at("who")} className="block text-[13px] font-normal leading-[17px] transition-colors duration-200" /></p>
            <Icon d={GLYPH.video} size={27} width={1.6} className="mr-[18px]" />
            <Icon d={GLYPH.phone} size={24} width={1.6} />
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10 h-[96px] border-t border-[#0d1117]/8 bg-white" />
        <span ref={at("plus")} className="absolute left-[12px] top-[702px] z-10 text-[#5b6472]"><Icon d={ICON.plus} size={28} width={1.8} /></span>
        <button
          ref={at("bin")} type="button" data-sound="none" aria-label="Delete it" onClick={click(stage, () => stage.sim.never())}
          className={`${RING} absolute left-[4px] top-[694px] z-10 grid size-[44px] touch-manipulation place-items-center rounded-full outline-offset-[-3px]!`}
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-[24px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><g ref={at("lid")} style={{ transformOrigin: "5px 7px" }}><path d="M4.5 7h15M9.5 7V5.2c0-.6.5-1.2 1.2-1.2h2.6c.7 0 1.2.6 1.2 1.2V7" /></g><path d="m6.5 10 .7 8.6c.1.8.7 1.4 1.5 1.4h6.6c.8 0 1.4-.6 1.5-1.4l.7-8.6M10.2 11.5v5M13.8 11.5v5" /></svg>
        </button>

        <div className="absolute left-[50px] top-[696px] z-10 h-[40px] w-[250px] rounded-full" style={{ background: FIELD }}>
          <div ref={at("field")} className="absolute inset-0">
            <input
              ref={at("fieldBox")} type="text" autoComplete="off" maxLength={160} defaultValue="" placeholder="Message" aria-label="Message Maya"
              className={`${RING} size-full rounded-full bg-transparent px-[16px] text-[16px] text-[#0d1117] caret-[#0a66ff] outline-offset-0! placeholder:text-[#5b6472]`}
              onFocus={() => stage.takeOver()}
              onChange={(e) => {
                stage.takeOver();
                stage.sim.text = e.currentTarget.value;
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  stage.takeOver();
                  stage.sim.say();
                }
              }}
            />
          </div>
          <div ref={at("clock")} className="pointer-events-none absolute inset-y-0 left-[12px] flex items-center">
            <i ref={at("dot")} className="ml-[4px] size-[10px] rounded-full bg-[#d92d20]" />
            <span ref={at("time")} className="ml-[12px] text-[16px] tabular-nums" />
            <button ref={at("hear")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.play(stage.sim.draft))} className={`${RING} pointer-events-auto absolute -left-[9px] top-[2px] grid size-[36px] touch-manipulation place-items-center rounded-full text-[#0a66ff] outline-offset-[-2px]!`}><svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="currentColor"><path ref={at("hearPath")} d={PLAY} /></svg></button>
          </div>
          <p ref={at("hint")} className="pointer-events-none absolute inset-y-0 left-[92px] flex items-center bg-[linear-gradient(100deg,#5b6472_38%,#b6bdc8_50%,#5b6472_62%)] bg-[length:200%_100%] bg-clip-text text-[15px] text-transparent"><Icon d={GLYPH.left} size={18} width={2} className="text-[#5b6472]" />Slide to cancel</p>
          <div ref={at("hands")} className="pointer-events-none absolute inset-0">
            <canvas ref={at("live")} aria-hidden className="absolute left-[84px] top-[6px] max-w-none" style={{ width: HANDS.w, height: HANDS.h }} />
            <button ref={at("hush")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.hush())} className={`${RING} pointer-events-auto absolute right-0 top-0 grid size-[40px] touch-manipulation place-items-center rounded-full text-[#d92d20] outline-offset-[-2px]!`}>
              <span ref={at("hushStop")} className="col-start-1 row-start-1"><Solid d={STOP} className="size-[21px]" /></span><span ref={at("hushMic")} className="col-start-1 row-start-1"><Mic className="size-[21px]" /></span>
            </button>
          </div>
        </div>

        <p ref={at("tip")} className="pointer-events-none absolute right-[12px] top-[638px] z-20 origin-bottom-right rounded-[13px] bg-[#0d1117] px-[14px] py-[9px] text-[15px] leading-[20px] text-white after:absolute after:-bottom-[4px] after:right-[13px] after:size-[10px] after:rotate-45 after:rounded-[2px] after:bg-[#0d1117]">Hold to record, let go to send</p>
        <span ref={at("lock")} aria-hidden className="pointer-events-none absolute left-[300px] top-[572px] z-20 flex w-[44px] origin-bottom flex-col items-center overflow-hidden rounded-full bg-white pt-[11px] text-[#5b6472] shadow-[0_2px_4px_#1018281a,0_8px_24px_#1018281f]">
          <svg viewBox="0 0 24 24" className="size-[23px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path ref={at("hoop")} d="M8.8 11V8.2a3.2 3.2 0 0 1 6.4 0V11" /><rect x="6.5" y="11" width="11" height="8.5" rx="2.2" fill="currentColor" /></svg>
          <span ref={at("chev")} className="mt-[13px]"><Icon d={GLYPH.up} size={20} width={2.2} /></span>
        </span>

        <div ref={at("mic")} className="pointer-events-none absolute left-0 top-0 z-20">
          <canvas ref={at("halo")} aria-hidden className="absolute max-w-none" style={{ width: HALO, height: HALO, left: -HALO / 2, top: -HALO / 2 }} />
          <span ref={at("disc")} className="absolute -left-[20px] -top-[20px] size-[40px] overflow-hidden rounded-full bg-[#0a66ff]"><i ref={at("fill")} className="absolute inset-0 rounded-full bg-[#d92d20]" /></span>
          <span ref={at("talk")} className="absolute -left-[11px] -top-[11px] text-white"><Mic /></span>
          <span ref={at("go")} className="absolute -left-[12px] -top-[12px] text-white"><Icon d={ICON.up} size={24} width={2.4} /></span>
          <button
            ref={at("press")} type="button" data-sound="none" {...mic}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
              if (e.detail) return;
              stage.takeOver();
              stage.sim.tap();
            }}
            onKeyDown={(e) => {
              if (e.key !== "Escape" || !stage.sim.recording) return;
              e.stopPropagation();
              stage.sim.never();
            }}
            className={`${RING} pointer-events-auto absolute -left-[26px] -top-[26px] size-[52px] touch-none rounded-full outline-offset-[-3px]!`}
          />
        </div>
      </div>
    </Handset>
  );
}

export const voiceNote: Piece<VoiceSim> = {
  id: "voice",
  duration: 20.6,
  marks: [[1, "Play"], [2.5, "Transcript"], [4.3, "Faster"], [8, "Hold"], [9.1, "Slide to cancel"], [10.7, "Hold"], [11.7, "Lock"], [14.6, "Send"], [18.6, "Maya answers"]],
  poster: 11.3,
  tracks: [
    { label: "How loud", read: (s) => s.loud.x, show: pct },
    { label: "Button", read: (s) => s.big.x, show: pct },
    { label: "Pulled", read: (s) => s.x.x, show: px },
  ],
  room: ROOM,
  crop: { x: -32, y: -262, w: 424, h: 680 },
  create: (v) => new VoiceSim(v),
  demo(d, s) {
    const tap = (t: number, x: number, y: () => number, act: () => void) => {
      d.at(t - 0.55, () => {
        s.finger.at(x + 46, y() + 70 - SCREEN);
        s.finger.to(x, y() - SCREEN);
        s.finger.show(true);
      });
      d.at(t, () => s.finger.press(true));
      d.at(t + 0.14, () => {
        s.finger.press(false);
        act();
      });
      d.at(t + 0.44, () => s.finger.show(false));
    };
    const hold = (t: number) => {
      d.at(t - 0.55, () => {
        s.finger.at(MIC.x - 50, MIC.y + 40 - SCREEN);
        s.finger.to(MIC.x, MIC.y + 4 - SCREEN);
        s.finger.show(true);
      });
      d.at(t, () => {
        s.finger.press(true);
        s.grab(MIC.x, MIC.y + 4);
      });
    };
    const slide = (from: number, to: number, dx: number, dy: number) => d.during(from, to, (p) => {
      const k = p * p * (3 - 2 * p), x = MIC.x + dx * k, y = MIC.y + 4 + dy * k;
      s.finger.at(x, y - SCREEN);
      s.drag(x, y);
    });
    const off = (t: number) => d.at(t, () => {
      s.finger.press(false);
      s.finger.show(false);
      s.drop();
    });
    const her = () => s.list.find((m) => m.words.length)!;
    d.at(0.02, () => s.clean());
    tap(1, EDGE + VOICE.x, () => s.where.hers + VOICE.y, () => s.play(her()));
    tap(2.5, EDGE + 136, () => s.where.hers + 59, () => s.read(her()));
    tap(4.3, EDGE + VOICE.w - 29, () => s.where.hers + VOICE.y, () => s.faster());
    hold(8);
    slide(9.1, 9.65, -140, 0);
    off(9.8);
    hold(10.7);
    slide(11.5, 12, 0, -110);
    off(12.15);
    tap(14.6, MIC.x, () => MIC.y, () => s.tap());
  },
  View: VoiceView,
};
