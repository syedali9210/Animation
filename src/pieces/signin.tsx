"use client";
import { useRef, type PointerEvent } from "react";
import { clamp, lerp, mixHex, norm } from "@/engine/math";
import { motion, Spring, Tween } from "@/engine/spring";
import type { Demo, Piece, Script, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { AmountField, keypad, Pad } from "./amount";
import { GLYPH, INK, MAIN, NumberPad, RED, RING, SYSTEM } from "./appkit";
import { Later } from "./claykit";
import { Handset, SCREEN } from "./handset";
import { click, Finger, Icon, pct, px } from "./kit";
import { ROOM } from "./phone";

/*
 * The code they text you, and somewhere to put it.
 *
 * It looks like six boxes, because that's what people expect. Underneath it's one text field, because that's what works: you can
 * paste, delete, and take the code the phone's offering you.
 */

const SIX = [0, 1, 2, 3, 4, 5];
const BOX = { w: 45, h: 58, y: 222, r: 14 };
/** Where each box is, and where it goes when they're all one thing. */
const LEFT = [22, 74, 126, 189, 241, 293], JOIN = SIX.map((i) => 45 + i * 45);
/** Where that ends up, once it's a tick. */
const DISC = { size: 76, y: 318 };
/** The code over the keys: where each figure of it is, and how big they are next to the ones in the boxes. */
const CHIP = { y: 520, scale: 0.62, x: SIX.map((i) => 180 + (i - 2.5) * 10.5 + (i > 2 ? 2.4 : -2.4)) };
const CODES = ["482913", "736150", "205948", "914627"];
const TRIES = 3, AGAIN = 30, COOL = 10;
/** Your number, and your number with the last two the wrong way round. */
const MINE = "9876543210", SLIP = "9876543201";
const keyAt = keypad(566, 52, [62, 180, 298]);
const USUAL: Values = { case: "usual", think: 0.8, gap: 0.045, rattle: 1, response: 0.34, damping: 0.8 };

type Kind = "usual" | "wrong" | "locked" | "old" | "lost" | "number";
/** `ask` is asking for your number again. */
type State = "typing" | "checking" | "no" | "wait" | "in" | "ask";
type Way = "text" | "chat";
const LAYERS = ["front", "chip", "resend", "ways", "note", "keys", "done", "ask"] as const;
type Layer = (typeof LAYERS)[number];

const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
const clock = (s: number) => `0:${String(Math.ceil(s)).padStart(2, "0")}`;
const grouped = (n: string) => [n.slice(0, 5), n.slice(5)].filter(Boolean).join(" ");

export class SignInSim implements Sim {
  finger = new Finger(330, 120);
  cue?: (name: string, p?: number) => void;
  state: State = "typing";
  since = 0;
  private quiet = 0;
  t = 0;
  on = Object.fromEntries(LAYERS.map((l) => [l, new Spring(0)])) as Record<Layer, Spring>;

  digits: (number | null)[] = SIX.map(() => null);
  /** What's in each box, even once it's on its way out. */
  face = SIX.map(() => 0);
  here = SIX.map(() => new Spring(0));
  /** On its way up from the keys. */
  fly = SIX.map(() => new Spring(0));
  pad = new Pad((key) => this.type(key), () => (this.state === "ask" ? this.phone.length > 0 : this.next > 0));
  /** Which box it's on. It slides. */
  ring = new Spring(0);
  red = new Spring(0);
  shake = new Spring(0);

  /** Which code it is, and whether they've had the text yet. */
  private nth = 0;
  told = false;
  /** How it's coming: a text, or over the internet. */
  way: Way = "text";
  /** It's the right code, but it's too old. */
  private stale = false;
  /** Who they're texting it to. */
  phone = MINE;
  /** Something you should know that isn't your fault. */
  hint = "";
  /** You're waiting for a text you asked for. */
  private asked = false;
  tries = TRIES;
  /** Until you can have another go at it, or another code. */
  due = AGAIN;
  banner = new Spring(0);
  private soon = new Later();
  /** Goes up whenever something that was going to happen isn't any more. */
  private round = 0;

  /* Six boxes, one bar, and a tick. */
  /** Six boxes is for a code. A phone number's all in one. */
  one = new Spring(0);
  join = new Spring(0);
  disc = new Spring(0);
  tick = new Tween(0);
  ripple = new Tween(1);
  push = new Spring(0);
  tapped = new Spring(0);
  v = { ...USUAL };

  constructor(private given: Values) {
    Object.assign(this.v, given);
    this.start(0);
    LAYERS.forEach((l) => this.on[l].jump(this.has(l) ? 1 : 0));
  }

  get kind() {
    return this.v.case as Kind;
  }

  get code() {
    return CODES[this.nth % CODES.length];
  }
  /** As it would look in a text field. */
  get text() {
    return this.digits.map((d) => d ?? "").join("");
  }
  /** Which box is next. */
  get next() {
    const i = this.digits.indexOf(null);
    return i < 0 ? 6 : i;
  }
  get open() {
    return this.state === "in";
  }
  /** Whether you can type into it. */
  get free() {
    return this.state === "typing" || this.state === "no";
  }
  get asking() {
    return this.state === "ask";
  }
  get busy() {
    return this.state !== "typing" || this.next > 0 || this.pad.down || (this.asked && this.quiet < 12);
  }
  cancel() {
    this.pad.let();
    this.push.target = this.tapped.target = 0;
  }
  private go(state: State) {
    this.state = state;
    this.since = this.quiet = 0;
    this.round++;
  }
  /** In a bit, unless something else has happened by then. */
  private then(wait: number, fn: () => void) {
    const { round } = this;
    this.soon.in(wait, () => round === this.round && fn());
  }
  has(l: Layer): boolean {
    const { state: s } = this;
    switch (l) {
      case "front": return s !== "in";
      // Your phone only offers codes out of Messages.
      case "chip": return this.told && this.way === "text" && this.free && this.next < 6;
      case "resend": return s === "typing" && !this.hint && this.due > 0;
      case "ways": return s === "typing" && !this.hint && !this.due;
      case "note": return s === "no" || s === "wait" || (s === "typing" && !!this.hint) || (s === "checking" && this.since > 0.9);
      case "ask": return s === "ask";
      case "keys": return s !== "in" || this.since < 0.25;
      case "done": return s === "in" && this.since > 0.8;
    }
  }

  /** From the top, for somebody new. */
  private start(nth: number, tries = this.kind === "locked" ? 1 : TRIES) {
    this.go("typing");
    this.nth = nth;
    this.tries = tries;
    this.phone = this.kind === "number" ? SLIP : MINE;
    this.hint = "";
    this.asked = false;
    this.clear(0);
    if (this.kind !== "old") return this.send();
    // They sent you this one a while ago.
    this.way = "text";
    this.told = this.stale = true;
    this.due = AGAIN;
  }
  /** For the script, which can't be sure what state a person left it in. */
  clean() {
    this.start(0);
  }
  again() {
    if (!this.open) return;
    this.cue?.("tap");
    this.start(this.nth + 1);
  }
  /** They text you. It takes a second, the way it does. */
  private send(way: Way = "text") {
    this.way = way;
    this.told = this.stale = false;
    this.due = this.kind === "lost" && way === "text" ? 5 : AGAIN;
    this.banner.target = 0;
    // It's gone to somebody else, or it's just gone.
    if (this.phone === SLIP || (this.kind === "lost" && way === "text")) return;
    const { nth } = this, still = () => nth === this.nth && !this.open && !this.asking;
    this.soon.in(0.9, () => {
      if (!still()) return;
      this.told = true;
      this.banner.target = 1;
      this.cue?.("settle");
    });
    this.soon.in(4.1, () => still() && (this.banner.target = 0));
  }
  resend(way: Way) {
    if (!this.has("ways")) return;
    this.nth++;
    this.quiet = 0;
    this.asked = true;
    this.clear(0.03);
    this.cue?.("send");
    this.send(way);
  }

  /* The number they're sending it to. */
  change() {
    if (!this.free) return;
    this.cue?.("tap");
    this.clear(0);
    this.banner.target = 0;
    this.hint = "";
    this.go("ask");
  }
  confirm() {
    if (!this.asking) return;
    if (this.phone.length < 10) return this.refused();
    this.cue?.("send");
    this.go("typing");
    this.nth++;
    this.asked = true;
    this.send();
  }
  private refused() {
    if (!motion.reduced) this.shake.v = 160;
    this.cue?.("no");
  }
  private dial(key: string) {
    if (key === "back") this.phone = this.phone.slice(0, -1);
    else if (this.phone.length < 10) this.phone += key;
    else this.refused();
  }

  /* The boxes. */
  private put(i: number, d: number | null) {
    this.digits[i] = d;
    if (d !== null) this.face[i] = d;
    this.here[i].target = d === null ? 0 : 1;
  }
  private clear(gap: number) {
    this.digits = SIX.map(() => null);
    SIX.forEach((i) => this.soon.in((5 - i) * gap, () => this.digits[i] === null && (this.here[i].target = 0)));
  }
  private type(key: string) {
    this.quiet = 0;
    if (key === ".") return;
    if (this.asking) return this.dial(key);
    if (!this.free) return;
    this.hint = "";
    if (this.state === "no") {
      this.clear(0);
      this.go("typing");
    }
    if (key === "back") {
      const last = this.digits.findLastIndex((d) => d !== null);
      if (last >= 0) this.put(last, null);
      return;
    }
    const i = this.next;
    if (i > 5) return;
    this.here[i].jump(0);
    this.put(i, Number(key));
    if (this.next > 5) this.check();
  }
  /** All of it, from wherever you got it. `lifted` is off the top of the keys. */
  fill(text: string, lifted = false) {
    this.quiet = 0;
    const figures = text.replace(/\D/g, "");
    if (this.asking && figures) this.phone = figures.slice(-10);
    if (!this.free || !figures) return;
    const all = figures.slice(0, 6);
    this.hint = "";
    if (this.state === "no") this.go("typing");
    SIX.forEach((i) => {
      this.put(i, i < all.length ? Number(all[i]) : null);
      this.here[i].jump(0);
      if (lifted && !motion.reduced) {
        this.here[i].jump(1);
        this.fly[i].jump(1);
      }
      this.soon.in(i * this.v.gap, () => {
        this.here[i].target = this.digits[i] === null ? 0 : 1;
        this.fly[i].target = 0;
      });
    });
    this.cue?.("slide");
    if (all.length === 6) this.check(6 * this.v.gap);
  }
  /** The one they texted you. */
  autofill() {
    if (this.has("chip")) this.fill(this.code, true);
  }

  /* Whether it's right. */
  private check(wait = 0) {
    this.go("checking");
    this.then(0.35 + wait + this.v.think, () => (this.text !== this.code ? this.refuse() : this.stale ? this.expire() : this.unlock()));
  }
  /** You got it right. It just took too long. */
  private expire() {
    this.go("typing");
    this.nth++;
    this.hint = "That code ran out, so here’s a new one.";
    this.clear(0.04);
    this.send();
  }
  private refuse() {
    this.tries--;
    this.go(this.tries > 0 ? "no" : "wait");
    if (this.tries < 1) this.due = this.kind === "locked" ? COOL / 2 : COOL;
    if (!motion.reduced) this.shake.v = 420 * this.v.rattle;
    this.cue?.("no");
    this.soon.in(0.75, () => this.state !== "typing" && this.clear(0.04));
  }
  private unlock() {
    this.go("in");
    this.banner.target = 0;
    this.tick.jump(0);
    this.ripple.jump(0);
    this.then(0.52, () => {
      this.tick.go(1, 0.32);
      this.ripple.go(1, 0.8);
      this.cue?.("done");
    });
  }

  get note() {
    if (this.state === "checking") return "Checking…";
    if (this.state === "typing") return this.hint;
    if (this.state === "wait") return `Too many tries. New code in ${clock(this.due)}`;
    return `That code isn’t right. ${this.tries} ${this.tries === 1 ? "try" : "tries"} left.`;
  }
  /** While it's checking, a light goes along the boxes. */
  sweep(i: number) {
    if (this.state !== "checking" || motion.reduced) return 0;
    const off = ((this.since * 1.5) % 1) * 9 - 1.5 - i;
    return Math.exp(-(off * off) / 1.6) * norm(this.since, 0.1, 0.3);
  }

  step(dt: number) {
    const v = Object.assign(this.v, this.given), { state: s } = this;
    this.finger.step(dt);
    this.t += dt;
    this.since += dt;
    this.quiet = this.pad.down ? 0 : this.quiet + dt;
    if (this.quiet > 16 && (s === "in" || s === "no" || s === "ask" || (s === "typing" && this.next > 0))) this.start(this.nth);
    if (s === "typing" || s === "wait") this.due = Math.max(0, this.due - dt);
    if (s === "wait" && !this.due) this.start(this.nth + 1, TRIES);
    this.soon.step(dt);

    this.here.forEach((h) => h.step(dt, h.target ? 0.24 : 0.16, h.target ? 0.74 : 1));
    this.fly.forEach((f) => f.step(dt, v.response * 1.2, 0.92));
    this.ring.target = Math.min(this.next, 5);
    this.ring.step(dt, v.response * 0.75, v.damping);
    this.red.target = s === "wait" || (s === "no" && this.since < 0.95) ? 1 : 0;
    this.red.step(dt, 0.16, 1);
    this.shake.step(dt, 0.16, 0.24);
    this.one.target = s === "ask" ? 1 : 0;
    this.one.step(dt, v.response, 1);
    this.join.target = s === "in" ? 1 : 0;
    this.join.step(dt, s === "in" ? v.response : 0.2, v.damping);
    this.disc.target = s === "in" && this.since > 0.26 ? 1 : 0;
    this.disc.step(dt, s === "in" ? v.response * 1.25 : 0.2, v.damping);
    this.tick.step(dt);
    this.ripple.step(dt);
    this.banner.step(dt, this.banner.target ? 0.5 : 0.36, this.banner.target ? 0.82 : 1);
    LAYERS.forEach((l) => {
      const o = this.on[l];
      o.target = this.has(l) ? 1 : 0;
      o.step(dt, o.target ? 0.42 : 0.22, 1);
    });
    this.pad.step(dt);
    this.push.step(dt, 0.18, 1);
    this.tapped.step(dt, 0.14, 1);
  }
}

/** The width of one of six boxes, when they've all closed up to make a field. */
const SIXTH = 316 / 6;
const HANDSET = "M8.2 5.6 9.6 5.4c.4 0 .7.2.9.5l.8 2c.1.3 0 .7-.2.9l-.9 1c.6 1.3 1.7 2.4 3 3l1-.9c.2-.2.6-.3.9-.2l2 .8c.3.2.5.5.5.9l-.2 1.4c-.1.7-.6 1.2-1.3 1.2C11 15.800 7 11.800 6.900 6.900c0-.7.6-1.200 1.300-1.300Z";
const BUBBLE = "M12 4.5c-4.7 0-8.5 3-8.5 6.8 0 2.2 1.3 4.1 3.3 5.4-.1 1-.6 2-1.5 2.8 1.6 0 3-.5 4.1-1.3.8.2 1.7.3 2.6.3 4.7 0 8.5-3.1 8.5-7.1S16.7 4.5 12 4.5Z";
/** Along a row of places, part of the way from one to the next. */
const along = (row: number[], n: number) => {
  const a = clamp(Math.floor(n), 0, 5), b = Math.min(a + 1, 5);
  return lerp(row[a], row[b], n - a);
};

export function SignInView({ stage }: { stage: Stage<SignInSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  /** The keyboard's waiting for something to be there. */
  const next = useRef(false);
  const presses = (key: "push" | "tapped") => {
    const up = () => {
      stage.sim[key].target = 0;
      stage.letGo();
    };
    return {
      onPointerDown: (e: PointerEvent) => {
        if (e.button) return;
        stage.takeOver(true);
        stage.sim[key].target = 1;
      },
      onPointerUp: up, onPointerLeave: up, onPointerCancel: up,
    };
  };
  const write = (name: string, text: string) => {
    const e = el.current[name]!;
    if (e.textContent !== text) e.textContent = text;
  };
  const paint = () => {
    const { sim } = stage, e = el.current as Record<string, HTMLElement>, { state } = sim;
    const on = (l: Layer) => clamp(sim.on[l].x, 0, 1);
    const show = (name: string, p: number) => {
      e[name].style.opacity = String(p);
      e[name].style.visibility = p > 0.004 ? "" : "hidden";
    };

    /* What it's asking for. */
    const front = on("front");
    const one = clamp(sim.one.x, 0, 1), calm = state === "checking" || state === "typing";
    show("front", front);
    e.front.style.transform = `translateY(${(1 - front) * -8}px)`;
    show("head", 1 - norm(one, 0, 0.5));
    show("askHead", norm(one, 0.5, 1));
    e.head.style.transform = `translateX(${one * -14}px)`;
    e.askHead.style.transform = `translateX(${(1 - one) * 14}px)`;
    if (!sim.asking) write("phone", `+91 ${grouped(sim.phone)}`);
    write("sent", sim.way === "text" ? "We texted it to" : "We sent it to");
    show("note", norm(on("note"), 0.3, 1));
    if (sim.has("note")) write("noteText", sim.note);
    e.note.style.color = calm ? "#5b6472" : RED;
    e.noteIcon.style.display = calm ? "none" : "";
    show("resend", norm(on("resend"), 0.4, 1) * front);
    if (sim.due > 0) write("resend", `Didn’t get it? Try again in ${clock(sim.due)}`);
    show("ways", norm(on("ways"), 0.2, 1) * front);

    /* The number, when that's what's wrong. */
    show("field", norm(one, 0.4, 1));
    e.field.style.transform = `translateX(${sim.asking ? sim.shake.x : 0}px)`;
    write("dialed", grouped(sim.phone));
    e.dialCaret.style.opacity = motion.reduced || sim.t % 1 < 0.55 ? "1" : "0";
    const ask = on("ask");
    show("send", norm(ask, 0.2, 1));
    e.send.style.transform = `translateY(${(1 - ask) * 10}px) scale(${1 - sim.push.x * 0.025})`;
    e.send.style.background = sim.phone.length > 9 ? "#0a66ff" : "#9dbff8";

    /* The boxes, and then no boxes. */
    const j = clamp(sim.join.x, 0, 1), d = clamp(sim.disc.x, 0, 1.1), whole = clamp(d, 0, 1), red = clamp(sim.red.x, 0, 1), mid = BOX.y + BOX.h / 2;
    e.boxes.style.transform = `translateX(${sim.shake.x}px)`;
    SIX.forEach((i) => {
      const box = e[`box${i}`], fig = e[`fig${i}`], x = lerp(lerp(LEFT[i], JOIN[i], j), 22 + i * SIXTH, one), round = lerp(BOX.r, 0, norm(Math.max(j, one), 0.3, 1));
      box.style.transform = `translateX(${x}px)`;
      box.style.width = `${lerp(BOX.w, SIXTH + (i < 5 ? 1 : 0), one)}px`;
      box.style.opacity = String(1 - norm(j, 0.7, 1));
      box.style.background = mixHex(mixHex("#f0f2f5", "#cfe0ff", sim.sweep(i)), "#fdebe9", red);
      box.style.boxShadow = red > 0.01 ? `inset 0 0 0 1.5px rgb(217 45 32 / ${red})` : "";
      box.style.borderRadius = `${i ? round : BOX.r}px ${i < 5 ? round : BOX.r}px ${i < 5 ? round : BOX.r}px ${i ? round : BOX.r}px`;
      const here = clamp(sim.here[i].x, 0, 1.15), f = sim.fly[i].x;
      const cx = lerp(lerp(x + BOX.w / 2, CHIP.x[i], f), 180, whole), cy = lerp(lerp(mid, CHIP.y, f), DISC.y, whole) + (1 - here) * 7;
      fig.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%) scale(${lerp(lerp(0.7, 1, here), CHIP.scale, clamp(f, 0, 1)) * (1 - whole * 0.4)})`;
      fig.style.opacity = String(clamp(here * 1.4, 0, 1) * (1 - norm(d, 0, 0.45)));
      fig.style.color = j > 0.3 ? mixHex(INK, "#ffffff", norm(j, 0.5, 0.95)) : mixHex(INK, RED, red);
      const says = String(sim.face[i]);
      if (fig.textContent !== says) fig.textContent = says;
    });
    const ready = sim.free && sim.next < 6 && red < 0.5;
    e.ring.style.transform = `translateX(${along(LEFT, sim.ring.x)}px)`;
    e.ring.style.opacity = ready ? "1" : "0";
    e.caret.style.opacity = motion.reduced || sim.t % 1 < 0.55 ? "1" : "0";
    const over = 1 + (d - whole) * 0.7, size = { w: lerp(270, DISC.size, whole) * over, h: lerp(BOX.h, DISC.size, whole) * over };
    show("bar", norm(j, 0.5, 0.95));
    e.bar.style.width = `${size.w}px`;
    e.bar.style.height = `${size.h}px`;
    e.bar.style.borderRadius = `${lerp(BOX.r, DISC.size / 2, whole) * over}px`;
    e.bar.style.transform = `translate(${180 - size.w / 2}px, ${lerp(mid, DISC.y, whole) - size.h / 2}px)`;
    e.tick.style.strokeDashoffset = String(30 * (1 - sim.tick.x));
    show("ripple", j > 0.9 ? 0.22 * (1 - sim.ripple.x) : 0);
    e.ripple.style.transform = `scale(${lerp(1, 1.6, sim.ripple.x)})`;
    const done = on("done");
    if (sim.open) write("who", `+91 ${grouped(sim.phone)}`);
    show("done", norm(done, 0.1, 0.8));
    e.done.style.transform = `translateY(${(1 - done) * 12}px)`;
    show("go", norm(done, 0.2, 0.9));
    e.go.style.transform = `translateY(${(1 - done) * 18}px) scale(${1 - sim.push.x * 0.025})`;

    /* The text they sent you, and the keys. */
    const down = sim.banner.x, chip = norm(on("chip"), 0.15, 1), keys = sim.on.keys.x;
    e.banner.style.transform = `translateY(${(down - 1) * 150}px) scale(${0.94 + 0.06 * Math.min(down, 1)})`;
    e.banner.style.visibility = down > 0.01 ? "" : "hidden";
    write("text", spaced(sim.code));
    show("chip", chip);
    e.chip.style.background = `rgb(13 17 23 / ${sim.tapped.x * 0.1})`;
    if (sim.told) write("chipText", spaced(sim.code));
    if (sim.told) write("from", sim.way === "text" ? "Messages" : "WhatsApp");
    e.asText.style.display = sim.way === "text" ? "" : "none";
    e.asChat.style.display = sim.way === "text" ? "none" : "";
    e.keys.style.transform = `translateY(${(1 - keys) * 300}px)`;
    e.keys.style.visibility = keys > 0.01 ? "" : "hidden";
    e.caps.style.opacity = state === "wait" ? "0.4" : "1";

    /* Only what you can see can be pressed. */
    const live: Record<string, boolean> = { boxes: sim.free || sim.asking, caps: sim.free || sim.asking, chip: sim.has("chip"), ways: sim.has("ways"), go: sim.has("done"), send: sim.asking, head: sim.free };
    const label = sim.asking ? "Your phone number" : "The six-digit code", input = e.boxes.querySelector("input")!;
    if (input.ariaLabel !== label) input.ariaLabel = label;
    for (const name in live) {
      if (e[name].inert !== live[name]) continue;
      const focused = document.activeElement;
      if (!live[name] && stage.mode === "live" && e[name].contains(focused) && focused!.matches(":focus-visible")) next.current = true;
      e[name].inert = !live[name];
    }
    if (next.current && (live.go || live.boxes)) {
      (live.go ? e.go : input).focus({ preventScroll: true });
      next.current = false;
    }
    if (stage.mode === "live") write("news", { typing: sim.told && sim.banner.target ? `New message. Your code is ${spaced(sim.code)}.` : sim.hint, ask: "What’s your number?", checking: "Checking", no: sim.note, wait: "Too many tries. A new code is on its way.", in: "You’re signed in" }[state]);
  };

  return (
    <Handset stage={stage} paint={paint}>
      <div className="absolute inset-0 overflow-hidden bg-white text-[#0d1117]" style={{ fontFamily: SYSTEM }}>
        <p ref={at("news")} role="status" className="sr-only" />

        <div ref={at("front")} className="pointer-events-none absolute inset-x-0 top-0">
          <div ref={at("head")}>
            <button type="button" data-sound="none" aria-label="Back to your number" onClick={click(stage, () => stage.sim.change())} className={`${RING} pointer-events-auto absolute left-[6px] top-[58px] grid size-[44px] touch-manipulation place-items-center rounded-full outline-offset-[-3px]!`}><Icon d={GLYPH.back} size={28} width={2.1} /></button>
            <p className="absolute left-[22px] top-[122px] text-[30px] font-bold leading-[36px] tracking-[-0.02em]">Enter your code</p>
            <p className="absolute left-[22px] top-[164px] whitespace-nowrap text-[16px] leading-[22px] text-[#5b6472]"><span ref={at("sent")}>We texted it to</span> <span ref={at("phone")} className="tabular-nums text-[#0d1117]" /></p>
            <button type="button" data-sound="none" aria-label="Change the number" onClick={click(stage, () => stage.sim.change())} className={`${RING} pointer-events-auto absolute left-[272px] top-[153px] h-[44px] touch-manipulation rounded-[10px] px-[8px] text-[16px] font-semibold text-[#0a66ff] outline-offset-[-3px]!`}>Change</button>
          </div>
          <div ref={at("askHead")}>
            <p className="absolute left-[22px] top-[122px] text-[30px] font-bold leading-[36px] tracking-[-0.02em]">What’s your number?</p>
            <p className="absolute left-[22px] top-[164px] text-[16px] leading-[22px] text-[#5b6472]">We’ll text you a code.</p>
          </div>
        </div>

        <div ref={at("boxes")} className="pointer-events-none absolute inset-x-0 top-0 h-[400px]">
          {SIX.map((i) => <span key={i} ref={at(`box${i}`)} aria-hidden className="absolute left-0" style={{ top: BOX.y, width: BOX.w, height: BOX.h }} />)}
          <span ref={at("ring")} aria-hidden className="absolute left-0 grid place-items-center rounded-[14px] bg-white shadow-[inset_0_0_0_2px_#0a66ff,0_0_0_4px_#0a66ff1f] transition-opacity duration-150" style={{ top: BOX.y, width: BOX.w, height: BOX.h }}><i ref={at("caret")} className="h-[26px] w-[2px] rounded-full bg-[#0a66ff]" /></span>
          <span ref={at("field")} aria-hidden className="absolute left-[22px] flex w-[316px] items-center rounded-[14px] bg-white pl-[16px] text-[22px] font-medium tabular-nums shadow-[inset_0_0_0_2px_#0a66ff,0_0_0_4px_#0a66ff1f]" style={{ top: BOX.y, height: BOX.h }}><span className="pr-[10px] text-[#5b6472]">+91</span><span ref={at("dialed")} /><i ref={at("dialCaret")} className="ml-[2px] h-[26px] w-[2px] rounded-full bg-[#0a66ff]" /></span>
          <AmountField
            stage={stage} read={() => ({ text: stage.sim.asking ? stage.sim.phone : stage.sim.text })} pad={() => stage.sim.pad} free={() => stage.sim.free || stage.sim.asking} paste={(text) => stage.sim.fill(text)} auto="one-time-code" label="The six-digit code"
            className={`${RING} pointer-events-auto left-[16px] top-[216px] h-[70px] w-[328px] rounded-[18px] outline-offset-0!`}
          />
        </div>
        <span ref={at("bar")} aria-hidden className="pointer-events-none absolute left-0 top-0 grid place-items-center bg-[#0e8345]">
          <span ref={at("ripple")} className="absolute inset-0 rounded-full bg-[#0e8345]" />
          <svg viewBox="0 0 24 24" className="relative size-[42px]" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path ref={at("tick")} d="M4.5 12.8 9.8 18 19.5 6.8" strokeDasharray="30" /></svg>
        </span>
        <div aria-hidden className="pointer-events-none absolute inset-0 z-20">{SIX.map((i) => <span key={i} ref={at(`fig${i}`)} className="absolute left-0 top-0 text-[28px] font-semibold leading-none tabular-nums opacity-0" />)}</div>

        <p ref={at("note")} className="pointer-events-none absolute left-[22px] top-[296px] flex items-center gap-[6px] text-[15px] leading-[20px] tabular-nums">
          <svg ref={at("noteIcon")} aria-hidden viewBox="0 0 20 20" className="size-[17px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="10" cy="10" r="7.6" /><path d="M10 6.2v4.4M10 13.6v.1" /></svg>
          <span ref={at("noteText")} />
        </p>
        <p ref={at("resend")} className="pointer-events-none absolute left-[22px] top-[296px] text-[15px] leading-[20px] tabular-nums text-[#5b6472]" />
        <div ref={at("ways")} className="absolute left-[22px] top-[294px] flex gap-[8px]">
          {([["text", "Text me again"], ["chat", "Send it on WhatsApp"]] as const).map(([way, label]) => (
            <button key={way} type="button" data-sound="none" onClick={click(stage, () => stage.sim.resend(way))} className={`${RING} h-[44px] touch-manipulation rounded-full bg-[#f0f2f5] px-[15px] text-[15px] font-semibold text-[#0d1117] active:bg-[#e1e4e9]`}>{label}</button>
          ))}
        </div>
        <button ref={at("send")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.confirm())} {...presses("push")} className={`${MAIN} absolute left-[20px] top-[416px] w-[320px]`}>Text me a code</button>

        <div ref={at("done")} className="pointer-events-none absolute inset-x-0 top-[384px] text-center">
          <p className="text-[26px] font-bold leading-[32px] tracking-[-0.02em]">You’re signed in</p>
          <p className="pt-[4px] text-[16px] leading-[22px] text-[#5b6472]">as <span ref={at("who")} className="tabular-nums" /></p>
        </div>
        <button ref={at("go")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.again())} {...presses("push")} className={`${MAIN} absolute left-[20px] top-[682px] w-[320px]`}>Continue</button>

        <div ref={at("keys")} className="pointer-events-none absolute inset-x-0 top-[488px] h-[300px] bg-[#e1e4e9]">
          <button
            ref={at("chip")} type="button" data-sound="none" onClick={click(stage, () => stage.sim.autofill())} {...presses("tapped")}
            className={`${RING} pointer-events-auto absolute left-[94px] top-[3px] h-[46px] w-[172px] touch-manipulation rounded-[10px] text-[13px] leading-[17px] text-[#5b6472] outline-offset-[-2px]!`}
          >From Messages<span ref={at("chipText")} className="block text-[17px] font-medium leading-[20px] tabular-nums text-[#0d1117]" /></button>
          <div ref={at("caps")} className="absolute inset-x-0" style={{ top: -488 }}><NumberPad stage={stage} pad={() => stage.sim.pad} at={keyAt} /></div>
        </div>

        <div ref={at("banner")} aria-hidden className="pointer-events-none absolute left-[8px] top-[52px] z-20 flex w-[344px] items-center gap-[12px] rounded-[26px] bg-white/95 px-[14px] py-[13px] shadow-[0_0_0_0.5px_#0d111714,0_12px_36px_-6px_#10182840] backdrop-blur-xl">
          <span className="grid size-[40px] shrink-0 place-items-center rounded-[10px] bg-[linear-gradient(#67e36b,#25b93a)]"><svg aria-hidden viewBox="0 0 24 24" className="size-[27px]" fill="#fff"><path ref={at("asText")} d={BUBBLE} /><g ref={at("asChat")}><path d={BUBBLE} /><path d={HANDSET} fill="#25b93a" /></g></svg></span>
          <span className="flex-1 text-[15px] leading-[20px]">
            <span className="flex justify-between"><span ref={at("from")} className="font-semibold">Messages</span><span className="text-[13px] text-[#5b6472]">now</span></span>
            Your code is <b ref={at("text")} className="font-semibold tabular-nums" />
          </span>
        </div>
      </div>
    </Handset>
  );
}

type Press = (on: boolean) => void;
/** A finger, for the script to point with. */
const hand = (d: Demo, s: SignInSim) => ({
  tap(t: number, x: number, y: number, act: () => void, down: Press = () => {}) {
    d.at(t - 0.55, () => {
      s.finger.at(x + 56, y + 74 - SCREEN);
      s.finger.to(x, y - SCREEN);
      s.finger.show(true);
    });
    d.at(t, () => {
      s.finger.press(true);
      down(true);
    });
    d.at(t + 0.14, () => {
      s.finger.press(false);
      down(false);
      act();
    });
    d.at(t + 0.44, () => s.finger.show(false));
  },
  /** On the keys. `<` is delete. */
  type(from: number, what: string) {
    [...what].forEach((ch, i, all) => {
      const t = from + i * 0.34, key = ch === "<" ? 11 : ch === "0" ? 10 : Number(ch) - 1, [kx, ky] = keyAt(key);
      d.at(t - 0.32, () => {
        if (!i) s.finger.at(250, 660 - SCREEN);
        s.finger.to(kx + 4, ky + 4 - SCREEN);
        s.finger.show(true);
      });
      d.at(t, () => {
        s.finger.press(true);
        s.pad.hold(key);
      });
      d.at(t + 0.11, () => {
        s.finger.press(false);
        s.pad.let();
      });
      if (i === all.length - 1) d.at(t + 0.4, () => s.finger.show(false));
    });
  },
  /** Take the one they texted you. */
  take(t: number) {
    this.tap(t, 186, 514, () => s.autofill(), (on) => (s.tapped.target = on ? 1 : 0));
  },
  leave(t: number) {
    this.tap(t, 186, 708, () => s.again(), (on) => (s.push.target = on ? 1 : 0));
  },
});

const script = (duration: number, marks: Script["marks"], poster: number, run: (h: ReturnType<typeof hand>, s: SignInSim) => void): Script<SignInSim> => ({
  duration, marks, poster,
  demo(d, s) {
    d.at(0.02, () => s.clean());
    run(hand(d, s), s);
  },
});

export const signin: Piece<SignInSim> = {
  id: "signin",
  ...script(9.4, [[0.9, "The text"], [2.5, "Tap the code"], [4.1, "Signed in"], [8, "Continue"]], 3.4, (h) => {
    h.take(2.5);
    h.leave(8);
  }),
  cases: {
    // The last two are the wrong way round.
    wrong: script(13.4, [[0.9, "The text"], [2, "Type it"], [4.9, "Wrong"], [7.2, "Tap the code"], [8.8, "Signed in"], [12, "Continue"]], 5.3, (h) => {
      h.type(2.1, "482931");
      h.take(7.2);
      h.leave(12);
    }),
    locked: script(18.6, [[0.9, "The text"], [2, "Type it"], [4.9, "Wrong again"], [6, "Wait"], [10, "New code"], [12.4, "Tap it"], [14, "Signed in"], [17.4, "Continue"]], 7.5, (h) => {
      h.type(2.1, "482931");
      h.take(12.4);
      h.leave(17.4);
    }),
    old: script(12, [[1.5, "Tap the code"], [3, "Too old"], [4, "A new one"], [6, "Tap that"], [7.6, "Signed in"], [10.8, "Continue"]], 4.4, (h) => {
      h.take(1.5);
      h.take(6);
      h.leave(10.8);
    }),
    lost: script(16.4, [[1, "Wait for it"], [5, "Nothing"], [6.4, "WhatsApp"], [8.7, "Type it"], [12, "Signed in"], [15.2, "Continue"]], 5.9, (h, s) => {
      h.tap(6.4, 246, 316, () => s.resend("chat"));
      h.type(8.7, "736150");
      h.leave(15.2);
    }),
    number: script(15.6, [[1.4, "Change it"], [2.8, "Fix the end"], [5.3, "Try again"], [6.3, "The text"], [7.9, "Tap the code"], [9.5, "Signed in"], [14.4, "Continue"]], 4.6, (h, s) => {
      h.tap(1.4, 306, 175, () => s.change());
      h.type(2.9, "<<10");
      h.tap(5.3, 180, 442, () => s.confirm(), (on) => (s.push.target = on ? 1 : 0));
      h.take(7.9);
      h.leave(14.4);
    }),
  },
  tracks: [
    { label: "Box it’s on", read: (s) => s.ring.x, show: (n) => (n + 1).toFixed(1) },
    { label: "Into a tick", read: (s) => s.disc.x, show: pct },
    { label: "Shake", read: (s) => s.shake.x, show: px },
  ],
  room: ROOM,
  crop: { x: -32, y: -412, w: 424, h: 680 },
  create: (v) => new SignInSim(v),
  View: SignInView,
};
