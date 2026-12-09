"use client";
import { useEffect, useRef } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, easeOut, norm } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { BAR, CARD, Chat, clock, Composer, Film, FOCUS, GLYPHS, HEAD, ICONIC, Key, MAIN, onWin, Pause, Playhead, RAIL, RULER, SOUND, TOOLS, useStrips, WARM, Win, WIN, type Shot } from "./cardkit";
import { click, Finger, Icon, keyPress, pct, useDrag } from "./kit";

/*
 * What a diff looks like on a timeline. The Director has been through your cut and changed five
 * things, one of every kind it can: something moved, added, trimmed, cut out, and graded.
 */

/** Points to a second, and where zero is. */
const PPS = 11.9, X0 = HEAD + 4;
/** The preview, and the bar that comes up underneath it. */
const VIEW = { x: 103, y: 62, w: 448, h: 252 };
const TAB = { x: 87, w: 480, h: 34 };

const CHANGES = [
  { icon: GLYPHS.start, name: "Opened on the coast", short: "0:00" },
  { icon: GLYPHS.type, name: "Added a title", short: "0:00" },
  { icon: GLYPHS.trim, name: "Trimmed the road", short: "−2.4 s", by: 2.4 },
  { icon: GLYPHS.cut, name: "Cut a pause in the rain", short: "−1.8 s", by: 1.8 },
  { icon: GLYPHS.drop, name: "Warmed up the hills", short: "Color" },
];

/**
 * Everything that's on the timeline, or ever was. A `hole` is footage one of the changes took out,
 * or the place it took it from, and it's only as wide as it needs to be.
 */
const PARTS: { secs: number; scene: number; from: number; hole?: number }[] = [
  { secs: 8.5, scene: 0, from: 0, hole: 0 },
  { secs: 4.6, scene: 3, from: 0 },
  { secs: 2.4, scene: 3, from: 4.6, hole: 2 },
  { secs: 2.4, scene: 2, from: 0 },
  { secs: 1.8, scene: 2, from: 2.4, hole: 3 },
  { secs: 2.3, scene: 2, from: 4.2 },
  { secs: 8, scene: 1, from: 0 },
  { secs: 8.5, scene: 0, from: 0, hole: 0 },
  { secs: 6, scene: 4, from: 0 },
];
const FRONT = 0, ROAD = 1, TAIL = 2, RAIN = 3, PAUSE = 4, RAIN2 = 5, HILLS = 6, BACK = 7, STARS = 8;
/** The part each change begins at. */
const START = [FRONT, FRONT, TAIL, PAUSE, HILLS];
const TITLE = { at: 0.5, secs: 3 };

type Verdict = "new" | "kept" | "undone";
interface Moment { said: Verdict[]; i: number; open: boolean }

export class ReviewSim implements Sim {
  cue?: (name: string, p?: number) => void;
  finger = new Finger(...onWin(470, 250));
  /** What's been decided about each change. */
  said: Verdict[] = CHANGES.map(() => "new");
  /** The one being looked at. */
  i = 0;
  /** There's a review going on. */
  open = false;
  /** The Director's still at it, so nothing has changed yet. */
  working = true;
  /** Somebody's holding Before. */
  held = false;
  news = "";
  /** Where the playhead is, in the cut as it stands. */
  t = 0;
  playing = false;
  private until = 0;
  private past: Moment[] = [];
  private future: Moment[] = [];

  parts = PARTS.map((p) => ({ ...p, x: 0, w: 0, open: new Spring(1), real: new Spring(1) }));
  /** Where all that ends. */
  end = 0;
  /** The coast: 1 is at the front, and 0 is back where it was. */
  coast = new Spring(0);
  /** How far the playhead still has to go, after a jump. */
  glide = new Spring(0);
  bar = new Spring(0);
  told = new Spring(0);
  title = new Spring(0);
  warm = new Spring(0);
  wipe = new Spring(0);
  handle = new Spring(0);
  lit = CHANGES.map(() => new Spring(0));

  constructor(private v: Values) {
    this.aim();
    for (const p of this.parts) {
      p.open.jump(p.open.target);
      p.real.jump(p.real.target);
    }
    this.lay();
  }

  /** Is this change in the cut? */
  on(k: number) {
    return !this.working && this.said[k] !== "undone" && !(this.held && this.i === k);
  }
  looking(k: number) {
    return this.open && this.i === k;
  }
  get left() {
    return this.said.filter((s) => s === "new").length;
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  get busy() {
    return this.playing || this.held;
  }
  /** How long it is, and how long it looks while it's getting there. */
  get secs() {
    return this.parts.reduce((n, p) => n + p.secs * p.real.target, 0);
  }
  get length() {
    return this.parts.reduce((n, p) => n + p.secs * p.open.x * p.real.x, 0);
  }

  /* Time, and where it is. */

  /** When a change happens, in the cut as it stands. */
  when(k: number) {
    const upTo = k === 0 && !this.on(0) ? BACK : START[k];
    return this.parts.slice(0, upTo).reduce((n, p) => n + p.secs * p.real.target, k === 1 ? TITLE.at : 0);
  }
  xAt(t: number) {
    let left = t * PPS;
    for (const p of this.parts) {
      const w = p.w * p.real.x;
      if (left < w) return p.x + left;
      left -= w;
    }
    return this.end + left;
  }
  timeAt(x: number) {
    let t = 0;
    for (const p of this.parts) {
      const w = p.w * p.real.x;
      if (x < p.x + w) return t + Math.max(0, x - p.x) / PPS;
      t += w / PPS;
    }
    return t;
  }
  /** What's in the preview. */
  get shot(): Shot {
    let left = this.t, at = this.parts[STARS], into = at.secs - 0.05;
    for (const p of this.parts) {
      const secs = p.secs * p.real.target;
      if (left < secs) {
        at = p;
        into = left;
        break;
      }
      left -= secs;
    }
    const shot: Shot = { scene: at.scene, when: 1 + at.from + into };
    if (at.scene !== 1) return shot;
    return { ...shot, look: WARM, amount: clamp(this.warm.x, 0, 1), wipe: this.handle.x > 0.02 || this.wipe.x > 0.01 ? clamp(this.wipe.x, 0, 1) : -1 };
  }

  private go(t: number) {
    const x = this.xAt(this.t) + this.glide.x;
    this.t = clamp(t, 0, this.secs);
    this.glide.jump(x - this.xAt(this.t));
    this.glide.target = 0;
    this.playing = false;
  }
  private roll(from: number, to: number) {
    this.go(from);
    if (motion.reduced) return this.go(Math.min(to, from + this.v.before));
    this.until = to;
    this.playing = true;
  }
  play() {
    if (this.playing) return void (this.playing = false);
    if (this.t > this.secs - 0.1) this.go(0);
    this.until = this.secs;
    this.playing = true;
  }
  seek(t: number) {
    this.glide.jump(0);
    this.playing = false;
    this.t = clamp(t, 0, this.secs);
  }

  /* Going through it. */

  look(k: number) {
    this.i = (k + CHANGES.length) % CHANGES.length;
    this.open = true;
    this.held = false;
    this.aim();
    const at = this.when(this.i);
    if (this.i !== 4) return this.roll(Math.max(0, at - this.v.before), at + this.v.after);
    // It's the same color all the way through, so there's nothing to see before it.
    this.roll(at + 0.2, at + 0.2 + this.v.after);
    this.wipe.jump(1);
    this.wipe.target = 0.5;
  }
  by(n: number) {
    if (!this.open) return this.look(this.i);
    this.look(this.i + n);
  }
  private mark() {
    this.past.push({ said: [...this.said], i: this.i, open: this.open });
    this.future = [];
  }
  say(v: "kept" | "undone") {
    if (!this.open) return;
    this.mark();
    this.said[this.i] = v;
    this.news = `${v === "kept" ? "Kept" : "Undone"}: ${CHANGES[this.i].name}. ${this.left} left.`;
    for (let n = 1; n <= CHANGES.length; n++) {
      const k = (this.i + n) % CHANGES.length;
      if (this.said[k] !== "new") continue;
      this.cue?.(v === "kept" ? "tap" : "undo");
      return this.look(k);
    }
    this.finish();
  }
  all(v: "kept" | "undone") {
    if (!this.left) return;
    this.mark();
    this.said = this.said.map((s) => (s === "new" ? v : s));
    this.finish();
  }
  private finish() {
    this.open = this.held = this.playing = false;
    this.wipe.target = 0;
    this.news = `All checked. ${this.tally}.`;
    this.cue?.("done");
  }
  get tally() {
    const kept = this.said.filter((s) => s === "kept").length, undone = CHANGES.length - kept;
    return !undone ? "Kept all five" : !kept ? "Undid all five" : `${kept} kept, ${undone} undone`;
  }
  /** Not the change: what you said about it. */
  private swap(from: Moment[], to: Moment[]) {
    const then = from.pop();
    if (!then) return;
    to.push({ said: [...this.said], i: this.i, open: this.open });
    this.said = then.said;
    this.look(then.i);
    this.open = then.open || this.left > 0;
    this.cue?.("undo");
    this.news = `Back to: ${CHANGES[this.i].name}.`;
  }
  undo() {
    this.swap(this.past, this.future);
  }
  redo() {
    this.swap(this.future, this.past);
    if (!this.left) this.open = false;
  }
  hold(yes: boolean) {
    if (!this.open || yes === this.held) return;
    this.held = yes;
    const by = CHANGES[this.i].by;
    this.aim();
    if (this.i === 0) this.roll(0, yes ? 4 : this.v.after);
    else if (by && yes) this.roll(this.when(this.i) - 0.25, this.when(this.i) + by + 0.25);
    else if (by) this.go(this.when(this.i));
  }
  again() {
    this.said = CHANGES.map(() => "new");
    this.past = [];
    this.future = [];
    this.look(0);
  }

  /** The script's first second: the Director's busy, and then it isn't. */
  start() {
    this.working = true;
    this.open = this.held = this.playing = false;
    this.said = CHANGES.map(() => "new");
    this.past = [];
    this.future = [];
    this.news = "";
    this.seek(0);
  }
  land() {
    this.working = false;
  }
  cancel() {
    this.finger.show(false);
    this.finger.press(false);
    this.held = false;
    if (!this.working) return;
    this.land();
    this.look(0);
  }

  /** Where everything's headed. */
  private aim() {
    this.parts.forEach((p, n) => {
      if (p.hole === undefined) return;
      const on = this.on(p.hole);
      p.real.target = +(n === FRONT ? on : !on);
      p.open.target = +(n === FRONT ? on : !on || this.looking(p.hole));
    });
    this.coast.target = +this.on(0);
  }
  private lay() {
    let x = 0;
    for (const p of this.parts) {
      p.x = x;
      x += p.w = p.secs * PPS * Math.max(0, p.open.x);
    }
    this.end = x;
  }

  step(dt: number) {
    const { response, damping } = this.v;
    this.finger.step(dt);
    if (this.playing) {
      const stop = Math.min(this.until, this.secs);
      this.t = Math.min(this.t + dt, stop);
      if (this.t >= stop) this.playing = false;
    }
    this.aim();
    for (const p of this.parts) {
      p.open.step(dt, response, damping);
      p.real.step(dt, response * 0.8, 1);
    }
    this.coast.step(dt, response, damping);
    this.lay();
    this.glide.step(dt, 0.2, 1);
    this.bar.target = +this.open;
    this.bar.step(dt, 0.34, this.open ? 0.86 : 1);
    this.told.target = +!this.working;
    this.told.step(dt, 0.5, 1);
    this.title.target = +this.on(1);
    this.title.step(dt, 0.24, 1);
    this.warm.target = +this.on(4);
    this.warm.step(dt, 0.16, 1);
    this.wipe.step(dt, 0.6, 1);
    if (!this.looking(4)) this.wipe.target = 0;
    this.handle.target = +(this.looking(4) && !this.held);
    this.handle.step(dt, 0.2, 1);
    this.lit.forEach((s, k) => {
      s.target = +this.looking(k);
      s.step(dt, 0.2, 1);
    });
  }
}

/* Drawing it. */

const RED = "repeating-linear-gradient(-45deg, #f0746a66 0 1.25px, transparent 1.25px 6px), #2a121078";
const BLUE = "repeating-linear-gradient(-45deg, #8ab3fa4d 0 1.25px, transparent 1.25px 6px), #141a2478";
/** Everything on the timeline that's footage: which part it is, and what it's called. */
const CLIPS: [part: number, name: string, change?: number][] = [
  [ROAD, "Road"], [TAIL, "", 2], [RAIN, "Rain"], [PAUSE, "", 3], [RAIN2, "Rain"], [HILLS, "Hills", 4], [STARS, "Stars"], [BACK, "Coast", 0],
];
const HOLES: [part: number, says: string, paint: string][] = [[TAIL, "−2.4 s", RED], [PAUSE, "−1.8 s", RED], [BACK, "Moved", BLUE]];

function ReviewView({ stage }: { stage: Stage<ReviewSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const box = useRef<HTMLDivElement>(null);
  const pictures = useStrips();
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  const act = (fn: (s: ReviewSim) => void) => click(stage, () => fn(stage.sim));

  useFrame(stage, () => {
    const s = stage.sim, e = el.current;
    const write = (name: string, text: string) => {
      if (e[name]!.textContent !== text) e[name]!.textContent = text;
    };
    const put = (name: string, x: number, w?: number) => {
      const st = e[name]!.style;
      st.transform = `translateX(${x.toFixed(2)}px)`;
      if (w !== undefined) st.width = `${Math.max(0, w).toFixed(2)}px`;
    };
    const fade = (name: string, o: number) => {
      const st = e[name]!.style, k = clamp(o, 0, 1);
      st.opacity = k.toFixed(3);
      st.visibility = k < 0.01 ? "hidden" : "";
    };

    /* Clips. One that's been cut has a corner there, and one that's been put back doesn't. */
    const P = s.parts, trim = clamp(P[TAIL].real.x, 0, 1), cut = clamp(P[PAUSE].real.x, 0, 1);
    const round = (k: number) => 5 * (1 - k), gap = (k: number) => 1.5 * (1 - k);
    const shape: Record<number, [left: number, right: number]> = { [ROAD]: [0, trim], [TAIL]: [trim, 0], [RAIN]: [0, cut], [PAUSE]: [cut, cut], [RAIN2]: [cut, 0] };
    for (const [n] of CLIPS) {
      if (n === BACK) continue;
      const [l, r] = shape[n] ?? [0, 0], c = e[`clip${n}`]!.style;
      put(`clip${n}`, P[n].x, P[n].w - gap(r));
      c.borderRadius = `${round(l)}px ${round(r)}px ${round(r)}px ${round(l)}px`;
      c.visibility = P[n].w < 1 ? "hidden" : "";
    }
    fade("name5", 1 - cut);
    const m = s.coast.x, flying = m > 0.02 && m < 0.98;
    put(`clip${BACK}`, P[BACK].x + (P[FRONT].x - P[BACK].x) * m, PARTS[BACK].secs * PPS - 1.5);
    e[`clip${BACK}`]!.style.boxShadow = flying ? "0 8px 20px #000000a0" : "";
    fade("edge0", s.lit[0].x);
    fade("edge2", s.held && s.i === 2 ? trim : 0);
    fade("edge3", s.held && s.i === 3 ? cut : 0);
    fade("edge4", s.lit[4].x);

    /* What isn't there any more. */
    for (const [n] of HOLES) {
      const p = P[n], real = clamp(p.real.x, 0, 1), w = p.w * (1 - real);
      put(`hole${n}`, p.x + p.w * real, w - 1.5);
      e[`hole${n}`]!.style.visibility = w < 2 ? "hidden" : "";
      put(`flag${n}`, p.x + p.w / 2);
      fade(`flag${n}`, norm(p.open.x, 0.5, 1) * (1 - real));
    }
    const from = P[BACK].x + P[BACK].w / 2, to = P[FRONT].x + 74, drawn = clamp(s.lit[0].x * m, 0, 1);
    e.arrow!.setAttribute("d", `M${from.toFixed(1)} 43H${(to + 9).toFixed(1)}q-9 0-9 8v5`);
    e.arrow!.style.strokeDashoffset = (1 - drawn).toFixed(3);
    e.barb!.setAttribute("transform", `translate(${to.toFixed(1)} 58)`);
    e.barb!.style.opacity = norm(drawn, 0.85, 1).toFixed(2);

    /* Title and music. */
    fade("title", s.title.x);
    e.title!.style.transform = `translateX(${TITLE.at * PPS}px) scaleX(${0.8 + 0.2 * s.title.x})`;
    fade("edge1", s.lit[1].x);
    put("music", 0, s.end - 1.5);
    let heard = 0;
    P.forEach((p, n) => {
      const w = p.w * clamp(p.real.x, 0, 1), m = e[`music${n}`]!.style;
      put(`music${n}`, p.x, w);
      m.backgroundPositionX = `${(-heard).toFixed(2)}px`;
      heard += w;
    });

    /* Ruler. */
    let ticks = "";
    for (let t = 0; t < 41; t++) ticks += `M${s.xAt(t).toFixed(1)} 0v${t % 5 ? 4 : 8}`;
    e.ticks!.setAttribute("d", ticks);
    for (let n = 0; n < 8; n++) put(`sec${n}`, s.xAt(n * 5));
    CHANGES.forEach((c, k) => {
      const hole = c.by ? P[START[k]] : null, d = e[`dot${k}`]!;
      d.style.transform = `translateX(${((hole ? hole.x + hole.w / 2 : s.xAt(s.when(k))) - 2.5).toFixed(2)}px) scale(${(1 + 0.6 * s.lit[k].x).toFixed(2)})`;
      d.style.opacity = hole ? (1 - norm(hole.open.x * (1 - hole.real.x), 0.2, 0.6)).toFixed(2) : "";
      d.dataset.said = s.working ? "none" : s.said[k];
    });
    put("playhead", s.xAt(s.t) + s.glide.x);

    /* Preview. */
    const into = s.t - TITLE.at, seen = easeOut(norm(into, 0, 0.45)) * (1 - norm(into, TITLE.secs - 0.3, TITLE.secs)) * (into > 0 ? 1 : 0);
    fade("words", seen * s.title.x);
    e.words!.style.transform = `translateY(${((1 - easeOut(norm(into, 0, 0.45))) * 12).toFixed(2)}px)`;
    const wiping = s.handle.x * (s.shot.scene === 1 ? 1 : 0);
    fade("wipe", wiping);
    fade("was", wiping * norm(s.wipe.x, 0.1, 0.22));
    fade("now", wiping * norm(s.wipe.x, 0.9, 0.78));
    e.wipe!.style.transform = `translateX(${(s.wipe.x * VIEW.w).toFixed(2)}px)`;
    e.wipe!.inert = wiping < 0.5;
    e.wipe!.setAttribute("aria-valuenow", String(Math.round(s.wipe.x * 100)));

    /* Words. */
    write("time", `${clock(s.t)}`);
    write("long", clock(s.length));
    e.play!.dataset.on = String(s.playing);
    e.play!.ariaLabel = s.playing ? "Pause" : "Play";
    (e.undo as HTMLButtonElement).disabled = !s.canUndo;
    (e.redo as HTMLButtonElement).disabled = !s.canRedo;
    e.ruler!.ariaValueNow = s.t.toFixed(1);
    e.ruler!.ariaValueText = clock(s.t);
    write("news", s.news);

    e.bar!.style.transform = `translateY(${((1 - s.bar.x) * (TAB.h + 2)).toFixed(2)}px)`;
    e.bar!.inert = !s.open;
    write("count", `${s.i + 1} of ${CHANGES.length}`);
    write("what", CHANGES[s.i].name);
    e.whatIcon!.setAttribute("d", CHANGES[s.i].icon);
    e.hold!.ariaPressed = String(s.held);

    e.busy!.hidden = !s.working;
    e.reply!.inert = s.working;
    CHANGES.forEach((c, k) => {
      const row = e[`row${k}`]!, p = easeOut(norm(s.told.x, 0.1 + k * 0.1, 0.5 + k * 0.1)), said = s.said[k];
      row.dataset.said = said;
      row.toggleAttribute("aria-current", s.looking(k));
      row.style.opacity = p.toFixed(3);
      write(`fate${k}`, said === "new" ? c.short : said === "kept" ? "Kept" : "Undone");
    });
    e.reply!.style.opacity = clamp(s.told.x * 2, 0, 1).toFixed(3);
    write("total", clock(s.length));
    e.strip!.style.transform = `translateY(${((1 - clamp(s.told.x, 0, 1)) * 38).toFixed(1)}px)`;
    e.strip!.inert = s.working;
    write("left", s.left ? `${s.left} to check` : s.tally);
    e.choices!.hidden = !s.left;
    e.again!.hidden = s.left > 0;
  });

  /* Up and Down already go from cut to cut in an editor. Here they go from change to change. */
  useEffect(() => {
    const win = box.current!;
    if (win.closest(".well")) return;
    const down = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement, inside = win.contains(t);
      if (!inside && t !== document.body) return;
      const cmd = e.metaKey || e.ctrlKey, s = stage.sim;
      const does =
        e.key === "ArrowDown" ? () => s.by(1)
        : e.key === "ArrowUp" ? () => s.by(-1)
        : e.key === "Enter" && cmd ? () => s.all("kept")
        // Return on a button is that button's, unless it's the one for the change you're on.
        : e.key === "Enter" && (!t.closest("button") || t.hasAttribute("aria-current")) ? () => s.say("kept")
        : e.key === "Backspace" || e.key === "Delete" ? () => s.say("undone")
        : e.key.toLowerCase() === "b" && !cmd ? () => !e.repeat && s.hold(true)
        : e.key.toLowerCase() === "z" && cmd && inside ? () => (e.shiftKey ? s.redo() : s.undo())
        : null;
      if (!does) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stage.takeOver();
      does();
    };
    const up = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() === "b") stage.sim.hold(false);
    };
    const away = () => stage.sim.hold(false);
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", away);
    };
  }, [stage]);

  const scrub = (x: number) => stage.sim.seek(stage.sim.timeAt(x - WIN.x - X0));
  const ruler = useDrag(stage, { down: scrub, move: scrub });
  const slide = (x: number) => stage.sim.wipe.jump(clamp((x - WIN.x - VIEW.x) / VIEW.w, 0.03, 0.97));
  const wipe = useDrag(stage, { down: slide, move: slide });
  const before = { ...useDrag(stage, { down: () => stage.sim.hold(true), up: () => stage.sim.hold(false) }), ...keyPress(stage, () => stage.sim.hold(true), () => stage.sim.hold(false)) };

  const small = `h-[26px] rounded-[7px] text-[12px] font-medium transition-colors duration-100 ${FOCUS}`;
  return (
    <Win stage={stage} name="Monsoon drive" scene={3} box={box}>
      <p ref={at("news")} role="status" className="sr-only" />

      {/* Preview */}
      <div className="absolute bg-[#242424]" style={{ left: RAIL, top: BAR, width: MAIN - RAIL, height: TOOLS - BAR }}>
        <span aria-hidden className="flex h-[24px] items-center justify-center gap-[3px] text-[11px] text-[#a0a0a0]">16:9<Icon d={GLYPHS.down} size={11} /></span>
      </div>
      <div className="absolute overflow-hidden rounded-[4px]" style={{ left: VIEW.x, top: VIEW.y, width: VIEW.w, height: VIEW.h }}>
        <Film stage={stage} w={VIEW.w} h={VIEW.h} shot={() => stage.sim.shot} className="left-0 top-0" />
        <p ref={at("words")} aria-hidden className="pointer-events-none absolute inset-x-0 top-[150px] text-center text-[38px] font-semibold leading-none tracking-[-.03em] text-white [text-shadow:0_2px_16px_#0009]">Monsoon drive</p>
        <span ref={at("was")} aria-hidden className="pointer-events-none absolute left-[10px] top-[10px] rounded-[5px] bg-black/55 px-[7px] py-[2px] text-[11px]">Before</span>
        <span ref={at("now")} aria-hidden className="pointer-events-none absolute right-[10px] top-[10px] rounded-[5px] bg-black/55 px-[7px] py-[2px] text-[11px]">After</span>
        <div
          ref={at("wipe")}
          role="slider"
          tabIndex={0}
          aria-label="Before and after"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={50}
          {...wipe}
          onKeyDown={(e) => {
            const by = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
            if (!by) return;
            e.preventDefault();
            e.stopPropagation();
            stage.takeOver();
            stage.sim.wipe.jump(clamp(stage.sim.wipe.x + by, 0.03, 0.97));
          }}
          className="group/wipe absolute inset-y-0 -left-[18px] grid w-[36px] cursor-ew-resize touch-none place-items-center outline-none"
        >
          <span className="absolute inset-y-0 w-[2px] bg-white shadow-[0_0_8px_#0006]" />
          <span className="relative grid size-[30px] place-items-center rounded-full bg-white text-black shadow-[0_2px_10px_#0007] group-focus-visible/wipe:shadow-[0_0_0_3px_#8ab3fa]">
            <Icon d="m9 8-4 4 4 4M15 8l4 4-4 4" size={16} width={2} />
          </span>
        </div>
      </div>

      {/* The bar. It's the same size whatever it says, so Keep is always in the same place. */}
      <div className="pointer-events-none absolute z-10 overflow-hidden" style={{ left: TAB.x - 12, top: TOOLS - TAB.h - 4, width: TAB.w + 24, height: TAB.h + 4 }}>
        <div ref={at("bar")} role="group" aria-label="Review changes" className="pointer-events-auto absolute bottom-0 left-[12px] flex items-center rounded-t-[12px] bg-[#1a1a1a] pl-[5px] pr-[4px] pt-[2px]" style={{ width: TAB.w, height: TAB.h }}>
          <i aria-hidden className="absolute -left-[10px] bottom-0 size-[10px] bg-[radial-gradient(circle_at_0_0,transparent_9.5px,#1a1a1a_10px)]" />
          <i aria-hidden className="absolute -right-[10px] bottom-0 size-[10px] bg-[radial-gradient(circle_at_100%_0,transparent_9.5px,#1a1a1a_10px)]" />
          <button type="button" aria-label="Previous change" onClick={act((s) => s.by(-1))} className={`${ICONIC} size-[26px]!`}><Icon d={GLYPHS.left} size={15} /></button>
          <span ref={at("count")} className="w-[46px] text-center text-[12px] tabular-nums text-[#a0a0a0]">1 of 5</span>
          <button type="button" aria-label="Next change" onClick={act((s) => s.by(1))} className={`${ICONIC} size-[26px]!`}><Icon d={GLYPHS.right} size={15} /></button>
          <span aria-hidden className="mx-[8px] h-[14px] w-px bg-white/10" />
          <svg aria-hidden viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="#a0a0a0" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="mr-[7px] shrink-0"><path ref={at("whatIcon")} /></svg>
          <span ref={at("what")} className="min-w-0 flex-1 truncate text-[12px]">{CHANGES[0].name}</span>
          <button ref={at("hold")} type="button" aria-label="Hold to see it before" {...before} className={`${small} mr-[4px] flex w-[68px] touch-none items-center justify-center gap-[6px] text-[#d6d6d6] hover:bg-white/8 aria-pressed:bg-white/14`}>Before<Key>B</Key></button>
          <button type="button" onClick={act((s) => s.say("undone"))} className={`${small} mr-[4px] flex w-[62px] items-center justify-center gap-[6px] bg-[#2c2c2c] text-[#ededed] hover:bg-[#363636] active:bg-[#3e3e3e]`}>Undo<Key>⌫</Key></button>
          <button type="button" onClick={act((s) => s.say("kept"))} className={`${small} flex w-[64px] items-center justify-center gap-[6px] bg-[#fefefe] text-black hover:bg-[#e6e6e6] active:bg-[#d4d4d4]`}>Keep<Key dark>↵</Key></button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="absolute left-0 flex items-center bg-[#1a1a1a] pl-[8px] pr-[14px]" style={{ top: TOOLS, width: MAIN, height: RULER - TOOLS }}>
        <button ref={at("undo")} type="button" aria-label="Take back what you said" onClick={act((s) => s.undo())} className={`${ICONIC} disabled:pointer-events-none disabled:text-[#565656]`}><Icon d={GLYPHS.undo} size={15} /></button>
        <button ref={at("redo")} type="button" aria-label="Say it again" onClick={act((s) => s.redo())} className={`${ICONIC} disabled:pointer-events-none disabled:text-[#565656]`}><Icon d={GLYPHS.redo} size={15} /></button>
        <span className="ml-[8px] text-[12px] tabular-nums"><span ref={at("time")}>0:00.0</span><span className="text-[#8f8f8f]"> / <span ref={at("long")}>0:31.8</span></span></span>
        <button ref={at("play")} type="button" aria-label="Play" onClick={act((s) => s.play())} className={`${ICONIC} group/play absolute left-[313px]`}><Pause /></button>
        <span aria-hidden className="ml-auto flex gap-[14px] text-[#565656]">{[GLYPHS.split, GLYPHS.end, GLYPHS.start, GLYPHS.magnet].map((g) => <Icon key={g} d={g} size={15} />)}</span>
      </div>

      {/* Timeline */}
      <div className="absolute left-0 overflow-hidden bg-[#1a1a1a]" style={{ top: RULER, width: MAIN, height: WIN.h - RULER }}>
        <div aria-hidden className="absolute inset-x-0 top-0 h-[24px] bg-[#2e2e2e]" />
        {[[32, 22], [60, 56], [122, 30]].map(([y, h]) => <div key={y} aria-hidden className="absolute right-0 bg-[#222]" style={{ left: HEAD, top: y, height: h }} />)}
        <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: X0 }}>
          <svg className="absolute left-0 top-0 overflow-visible" width={1} height={24}><path ref={at("ticks")} stroke="#ffffff40" /></svg>
          {Array.from({ length: 8 }, (_, n) => <span key={n} ref={at(`sec${n}`)} className="absolute left-[4px] top-[9px] whitespace-nowrap text-[10px] leading-none tabular-nums text-[#9a9a9a]">{n * 5}s</span>)}
          {CLIPS.map(([n, name, change]) => (
            <div
              key={n}
              ref={at(`clip${n}`)}
              className={`absolute left-0 overflow-hidden rounded-[5px] ${n === BACK ? "z-[2]" : ""}`}
              style={{ top: 60, height: 56, background: pictures.length ? `linear-gradient(#000000a8, transparent 24px), ${pictures[PARTS[n].scene]} ${-PARTS[n].from * PPS}px 0 / auto 100%` : "#333" }}
            >
              <span ref={at(`name${n}`)} className="absolute left-[6px] top-[4px] whitespace-nowrap text-[10px] font-medium leading-[14px] text-white">{name}</span>
              {change !== undefined && <i ref={at(`edge${change}`)} className={`absolute inset-0 rounded-[inherit] opacity-0 ${CHANGES[change].by ? "shadow-[inset_0_0_0_2px_#f0746a]" : "shadow-[inset_0_0_0_2px_#8ab3fa]"}`} />}
            </div>
          ))}
          <div ref={at("music")} className="absolute left-0 overflow-hidden rounded-[5px]" style={{ top: 122, height: 30 }}>
            {PARTS.map((_, n) => <div key={n} ref={at(`music${n}`)} className="absolute left-0 h-full bg-[#1d4739]" style={{ backgroundImage: SOUND }} />)}
          </div>
          <div ref={at("title")} className="absolute left-0 origin-left overflow-hidden rounded-[5px] bg-[#47408e] pl-[6px] text-[10px] font-medium leading-[22px] shadow-[inset_0_0_0_1px_#ffffff1f]" style={{ top: 32, height: 22, width: TITLE.secs * PPS }}>
            Title
            <i ref={at("edge1")} className="absolute inset-0 rounded-[inherit] opacity-0 shadow-[inset_0_0_0_2px_#8ab3fa]" />
          </div>
          {HOLES.map(([n, says, paint]) => (
            <div key={n}>
              <div ref={at(`hole${n}`)} className={`absolute left-0 top-0 z-[1] h-full ${paint === RED ? "shadow-[inset_1px_0_#f0746a,inset_-1px_0_#f0746a]" : "shadow-[inset_1px_0_#8ab3fa,inset_-1px_0_#8ab3fa]"}`} style={{ background: paint }} />
              <span ref={at(`flag${n}`)} className="absolute left-0 top-[4px] z-[3] w-0"><span className={`absolute left-0 -translate-x-1/2 whitespace-nowrap rounded-full px-[7px] text-[10px] font-medium leading-[16px] tabular-nums ${paint === RED ? "bg-[#f0746a] text-[#2b0907]" : "bg-[#8ab3fa] text-[#0b1a33]"}`}>{says}</span></span>
            </div>
          ))}
          <svg className="absolute left-0 top-0 z-[2] overflow-visible" width={1} height={60} fill="none" stroke="#8ab3fa" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
            <path ref={at("arrow")} pathLength={1} strokeDasharray="1 2" />
            <path ref={at("barb")} d="M-4-5 0 0l4-5" />
          </svg>
          {CHANGES.map((c, k) => <i key={k} ref={at(`dot${k}`)} className={`absolute left-0 top-[17px] size-[5px] rounded-full data-[said=kept]:bg-[#6f6f6f] data-[said=none]:bg-transparent data-[said=undone]:bg-transparent data-[said=undone]:shadow-[inset_0_0_0_1px_#6f6f6f] ${c.by ? "bg-[#f0746a]" : "bg-[#8ab3fa]"}`} />)}
          <Playhead ref={at("playhead")} />
        </div>
        {([["Text", GLYPHS.type, 32, 22], ["Video", GLYPHS.video, 60, 56], ["Music", GLYPHS.music, 122, 30]] as const).map(([name, icon, y, h]) => (
          <div key={name} aria-hidden className="absolute left-0 flex items-center gap-[7px] bg-[#272727] pl-[12px] text-[11px] text-[#b4b4b4]" style={{ top: y, height: h, width: HEAD - 1 }}><Icon d={icon} size={12} />{name}</div>
        ))}
        <div
          ref={at("ruler")}
          role="slider"
          tabIndex={0}
          aria-label="Playhead"
          aria-valuemin={0}
          aria-valuemax={36}
          aria-valuenow={0}
          {...ruler}
          onKeyDown={(e) => {
            const by = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key];
            if (!by) return;
            e.preventDefault();
            e.stopPropagation();
            stage.takeOver();
            stage.sim.seek(stage.sim.t + by * (e.shiftKey ? 10 : 1));
          }}
          className="absolute right-0 top-0 h-[24px] cursor-ew-resize touch-none outline-none focus-visible:shadow-[inset_0_0_0_2px_#8ab3fa]"
          style={{ left: HEAD }}
        />
      </div>

      <Chat name="Make it tighter" says="Make it tighter. Open on the coast, warm up the hills and add a title.">
        <p ref={at("busy")} className="mt-[12px] text-[12px] text-[#a0a0a0]">Working…</p>
        <div ref={at("reply")}>
          <p className="mt-[12px] flex items-center gap-[2px] text-[12px] text-[#8f8f8f]">Worked for 48s<Icon d={GLYPHS.right} size={13} /></p>
          <p className="mt-[6px]">Made five changes. It was 0:36.0, and it’s now <span ref={at("total")} className="tabular-nums">0:31.8</span>.</p>
          <ul className="-mx-[6px] mt-[8px]">
            {CHANGES.map((c, k) => (
              <li key={c.name}>
                <button ref={at(`row${k}`)} type="button" data-said="new" onClick={act((s) => s.look(k))} className={`group/row flex h-[32px] w-full items-center gap-[9px] rounded-[8px] px-[8px] text-left text-[12.5px] transition-colors duration-100 hover:bg-white/5 aria-[current]:bg-white/9 data-[said=kept]:text-[#a0a0a0] data-[said=undone]:text-[#808080] ${FOCUS}`}>
                  <Icon d={c.icon} size={14} className={`shrink-0 group-data-[said=kept]/row:hidden group-data-[said=undone]/row:hidden ${c.by ? "text-[#f0746a]" : "text-[#8ab3fa]"}`} />
                  <Icon d={GLYPHS.check} size={14} className="hidden shrink-0 group-data-[said=kept]/row:block" />
                  <Icon d={GLYPHS.undo} size={14} className="hidden shrink-0 group-data-[said=undone]/row:block" />
                  <span className="min-w-0 flex-1 truncate group-data-[said=undone]/row:line-through">{c.name}</span>
                  <span ref={at(`fate${k}`)} className="text-[11px] tabular-nums text-[#8f8f8f]">{c.short}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-auto overflow-hidden px-[8px]">
          <div ref={at("strip")} className="flex h-[36px] items-center rounded-t-[12px] bg-[#1f1f1f] pl-[12px] pr-[5px] text-[12px] shadow-[inset_0_0_0_1px_#ffffff14]">
            <span ref={at("left")} className="tabular-nums text-[#b4b4b4]">5 to check</span>
            <span ref={at("choices")} className="ml-auto flex [&[hidden]]:hidden">
              <button type="button" onClick={act((s) => s.all("undone"))} className={`${small} px-[8px] text-[#b4b4b4] hover:bg-white/8 hover:text-white`}>Undo all</button>
              <button type="button" onClick={act((s) => s.all("kept"))} className={`${small} px-[8px] text-white hover:bg-white/8`}>Keep all</button>
            </span>
            <button ref={at("again")} type="button" hidden onClick={act((s) => s.again())} className={`${small} ml-auto px-[8px] text-white hover:bg-white/8 [&[hidden]]:hidden`}>Review again</button>
          </div>
        </div>
        <Composer />
      </Chat>
    </Win>
  );
}

/* The script. */

const MIDDLE = TOOLS - TAB.h / 2 + 2;
const KEEP = onWin(538, MIDDLE), UNDO = onWin(470, MIDDLE), HOLD = onWin(402, MIDDLE);
const GRIP = (p: number) => onWin(VIEW.x + VIEW.w * p, VIEW.y + VIEW.h / 2);

export const review: Piece<ReviewSim> = {
  id: "review",
  duration: 17.6,
  poster: 7.1,
  marks: [[0, "The edit lands"], [1.8, "Moved"], [3.5, "Added"], [5.3, "Trimmed"], [7.5, "Hold Before"], [10, "Undo"], [12.1, "Color"], [15.7, "Done"]],
  tracks: [
    { label: "Length", read: (s) => s.length / 36, show: (n) => `${(n * 36).toFixed(1)} s` },
    { label: "What was cut", read: (s) => Math.max(s.parts[TAIL].w / (2.4 * PPS), s.parts[PAUSE].w / (1.8 * PPS)), show: pct },
    { label: "Wipe", read: (s) => s.wipe.x, show: pct },
  ],
  room: CARD,
  create: (v) => new ReviewSim(v),
  demo(d, s) {
    const f = s.finger;
    /** Go there, press it, and let go. */
    const press = (t: number, [x, y]: readonly [number, number], then: () => void) => {
      d.at(t - 0.75, () => {
        f.show(true);
        f.to(x, y);
      });
      d.at(t - 0.08, () => f.press(true));
      d.at(t, then);
      d.at(t + 0.1, () => f.press(false));
    };
    d.at(0.01, () => {
      s.start();
      f.show(false);
      f.at(...onWin(470, 250));
    });
    d.at(0.9, () => s.land());
    d.at(1.8, () => s.look(0));
    press(3.5, KEEP, () => s.say("kept"));
    press(5.3, KEEP, () => s.say("kept"));
    d.at(6.9, () => f.to(...HOLD));
    d.at(7.45, () => f.press(true));
    d.at(7.5, () => s.hold(true));
    d.at(9.3, () => {
      s.hold(false);
      f.press(false);
    });
    press(10.2, UNDO, () => s.say("undone"));
    press(12.1, KEEP, () => s.say("kept"));
    d.at(12.5, () => f.to(...GRIP(0.5)));
    d.at(13.2, () => f.press(true));
    d.during(13.3, 14.6, (p) => {
      const x = 0.5 + 0.3 * Math.sin(p * Math.PI * 1.5) * (p < 0.67 ? 1 : 0.8);
      s.wipe.jump(x);
      f.at(...GRIP(x));
    });
    d.at(14.7, () => f.press(false));
    press(15.7, KEEP, () => s.say("kept"));
    d.at(16.4, () => f.show(false));
  },
  View: ReviewView,
};
