"use client";
import { useEffect, useRef, type PointerEvent } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, easeInOut, hash, lerp } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Demo, Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { BAR, CARD, Chat, Composer, FOCUS, GLYPHS, HEAD, ICONIC, MAIN, onWin, Pause, Playhead, RAIL, Win, WIN } from "./cardkit";
import { Later } from "./claykit";
import { FeelFilm, FILM, HIT, LEVEL, MOVES } from "./feelfilm";
import { click, Finger, Icon, local, useDrag } from "./kit";

/*
 * A song has a waveform, so you can see where the beat is. A motion graphic is a blank bar.
 * This draws one for it: wide where things are moving, thin where they're still. Then you can put the two together.
 */

/** What can be different about today. */
type Kind = "usual" | "silent" | "drift" | "hurry" | "redo" | "guest" | "making";

/* The song: 120 beats a minute for ten seconds, with a drop. */
const BEAT = 0.5, SONG = 10, DROP = 6;
const beatBy = (t: number) => clamp(Math.round(t / BEAT), 0, SONG / BEAT) * BEAT;

/* The film. It's five moves, until somebody asks for a sixth. */
const LONG = MOVES.map((m) => m.long), N = MOVES.length, FIVE = 5, END = N;
const sum = (n: number) => LONG.slice(0, n).reduce((a, b) => a + b);
/** As close as two moves can get, and as long as there's room for. */
const GAP = 0.1, MOST = SONG + 0.7;
/** The same moves, over more or less time. They keep their speed, and the pauses take up the difference. */
function spread(starts: number[], from: number, to: number, slow = 1) {
  const all = sum(starts.length) * slow, k = (to - all) / (from - all);
  let x = 0, was = 0;
  return starts.map((s, i) => {
    const at = x + (s - was) * k;
    x = at + LONG[i] * slow;
    was = s + LONG[i] * slow;
    return at;
  });
}
interface Cut { starts: number[]; long: number; slow: number }
const cut = (hits: number[]): Cut => ({ starts: hits.map((t, i) => t - HIT[i]), long: SONG, slow: 1 });
/** Somebody who can't hear the song, somebody who can, and somebody half way through. */
const LOOSE = cut([0.62, 1.97, 3.8, 6.45, 8.19]), TIGHT = cut([0.5, 2, 4, 6, 8]), PLACED = cut([0.5, 1.8, 4, 6, 8.7]);
/** The Director's first go. It's a little short for the song. */
const MADE = 8.8, FIRST: Cut = { starts: spread(LOOSE.starts, SONG, MADE), long: MADE, slow: 1 };

/** What there is to read: which move brings it and how far into it you can see it, and which one takes it away. */
const LINES = [
  { says: "Every button works.", words: 3, by: 0, seen: 0.5, until: 2 },
  { says: "Some feel better.", words: 3, by: 2, seen: 0.62, until: 3 },
  { says: "40 things to press", words: 4, by: 3, seen: 0.5, until: 4 },
  { says: "Feel.", words: 1, by: 4, seen: 0.5, until: END },
  { says: "Out today", words: 2, by: 5, seen: 0.4, until: END },
];
const PER_WORD = 0.25;
/** How long after its move starts you've had time to read one. */
const takes = (l: (typeof LINES)[number], slow = 1) => l.seen * slow + l.words * PER_WORD + 0.05;

/* Where it all goes, in the window. */
const PPS = 48, X0 = HEAD + 4;
const TOOLS = 322, RULER = 358, TOP = 388, SHUT = 34, TALL = 78, SONG_Y = TOP + TALL + 4, SONG_H = 58;
const VIEW = { x: Math.round(RAIL + (MAIN - RAIL - FILM.w) / 2), y: 64 };
const MID = 43, AMP = 18, ROW = 26;

const smooth = (top: string[], low: string[]) => `M${top.join("L")}L${low.reverse().join("L")}Z`;
const SHAPES = LEVEL.map((all) => {
  const x = (f: number) => ((f * PPS) / 60).toFixed(1);
  return smooth(all.map((v, f) => `${x(f)} ${(-0.9 - v * AMP).toFixed(1)}`), all.map((v, f) => `${x(f)} ${(0.9 + v * AMP).toFixed(1)}`));
});
const loud = (t: number, i: number) => {
  const kick = Math.exp(-(t % BEAT) / 0.12), rough = 0.8 + 0.4 * hash(i + 5);
  if (t >= DROP) return (0.4 + 0.6 * kick) * (0.86 + 0.2 * hash(i)) * clamp((SONG - t) / 1.2, 0, 1) ** 0.7;
  if (t >= DROP - BEAT) return 0.03;
  return (0.14 + 0.3 * (t / DROP) ** 1.4) * (0.42 + (t % 2 < BEAT ? 0.9 : 0.5) * kick) * rough * clamp(t * 3, 0, 1);
};
const SOUND = (() => {
  const all = Array.from({ length: (SONG * PPS) / 1.5 + 1 }, (_, i) => [(i * 1.5).toFixed(1), loud((i * 1.5) / PPS, i) * 18] as const);
  return smooth(all.map(([x, h]) => `${x} ${(-0.6 - h).toFixed(1)}`), all.map(([x, h]) => `${x} ${(0.6 + h * 0.94).toFixed(1)}`));
})();
/** Something that never stops. */
const SLAB = (() => {
  const edge = (from: number, way: number) => Array.from({ length: (MOST * PPS) / 4 + 1 }, (_, i) => `${i * 4} ${(way * (11 + 2.6 * hash(i + from))).toFixed(1)}`);
  return smooth(edge(1, -1), edge(900, 1));
})();
const BEATS = (every: number) => Array.from({ length: SONG / (BEAT * every) + 1 }, (_, k) => `M${k * BEAT * every * PPS} 0v${SONG_Y + SONG_H - TOP}`).join("");
const PIN = "M9 4h6l-.8 6 2.8 3v2H7v-2l2.8-3L9 4ZM12 15v5";
const HATCH = "repeating-linear-gradient(135deg, #0000 0 4px, #00000047 4px 8px)";

const secs = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor((t % 60) + 1e-6)).padStart(2, "0")}`;
const whole = (t: number) => (t < 60 ? `${Math.floor(t)}s` : `${Math.floor(t / 60)}m ${Math.floor(t % 60)}s`);

const ASKED: Partial<Record<Kind, string>> & { usual: string } = {
  usual: "Make a launch film for Feel, to this song.",
  silent: "Make a launch film for Feel.",
  drift: "Make a launch film for Feel, with dots drifting behind it.",
  redo: "Say it’s out today, at the end.",
};

/** A change too small to need the fade that reduced motion gets. */
const ease = (s: Spring, dt: number, response: number) => (motion.reduced ? s.jump(s.target) : s.step(dt, response, 1));

export class WaveformSim implements Sim {
  cue?: (name: string, p?: number) => void;
  finger = new Finger(...onWin(420, 500));
  private soon = new Later();
  kind: Kind = "usual";
  clock = 0;

  /** When each move starts, and when it's going to. */
  starts = MOVES.map(() => new Spring(9));
  goal = MOVES.map(() => 9);
  private wait = MOVES.map(() => 0);
  long = new Spring(MADE);
  /** How slowly the moves go. It's only ever 1, unless everything stretches. */
  slow = 1;
  /** How many there are, how many of those are finished, and which of them you put where they are. */
  count = FIVE;
  made = FIVE;
  mine = MOVES.map(() => false);
  /** Whether you can see inside it, and how much of each move has been drawn. */
  isOpen = false;
  open = new Spring(0);
  drawn = MOVES.map(() => new Spring(0));

  /* What's different, on the days something is. */
  song = true;
  songIn = new Spring(1);
  private flash = 0;
  leftOut = true;
  slab = new Spring(0);
  private due = false;
  private answer = "";
  pins = new Spring(0);
  locked = false;
  asked = false;
  welcome = 0;
  /** Where the other person is, and whether it's them who's holding something. */
  them = { x: new Spring(0), y: new Spring(0), o: new Spring(0) };
  theirs = false;

  /* Moving something. */
  grip = -1;
  over = -1;
  raw = 0;
  near = 0;
  caught = false;
  /** Where it was picked up, for the script. */
  from = 0;
  /** ⌘ is down, so it won't stick to anything. */
  free = false;
  magnet = true;
  private off = 0;
  lines = new Spring(0);
  lit = new Spring(0);
  /** How hard whatever's near is pulling. */
  pull = new Spring(0);
  /** The one you can't have, and how far it gave. */
  stuck = -1;
  gave = -1;
  give = new Spring(0);
  private tried = 0;
  /** What it was before: for stretching, and for undo. */
  private base: Cut | null = null;
  private done: Cut[] = [];
  private undone: Cut[] = [];

  /* Watching it. */
  t = 0;
  peek = -1;
  playing = false;
  private until = SONG;
  /** The frame to wait on while something's being moved, and whether you're the one who chose it. */
  private watch = 0;
  private parked = false;

  typing = false;
  wrong = -1;
  said = "";
  private saidFor = 0;
  news = "";

  constructor(private v: Values) {
    this.start();
  }

  get busy() {
    return this.grip >= 0 || this.stuck >= 0 || this.playing || this.typing || this.working || (this.locked && this.asked);
  }
  /** The Director's still at it. */
  get working() {
    return this.due || this.made < this.count;
  }
  /** What's on screen. */
  get now() {
    if (this.grip >= 0 && this.grip < END && !this.theirs) return this.watch;
    return this.peek >= 0 ? this.peek : this.t;
  }
  into(i: number) {
    return i < this.made ? (this.now - this.starts[i].x) / this.slow : 0;
  }
  hit(i: number) {
    return this.starts[i].x + HIT[i] * this.slow;
  }
  private aim(i: number) {
    return this.goal[i] + HIT[i] * this.slow;
  }
  /** What to write next to it. */
  time(i: number) {
    return this.grip === i ? this.hit(i) : this.aim(i);
  }
  private get all() {
    return Array.from({ length: this.count }, (_, i) => i);
  }
  onBeat(i: number) {
    const t = this.aim(i);
    return this.song && Math.abs(t - beatBy(t)) < 0.012;
  }
  get allOn() {
    return this.all.every((i) => this.onBeat(i));
  }
  get canUndo() {
    return !this.locked && this.done.length > 0;
  }
  get canRedo() {
    return !this.locked && this.undone.length > 0;
  }
  /** How long there is to read one of the lines, and whether that's long enough. */
  reading(k: number) {
    const { by, seen, until, words } = LINES[k], start = this.starts[by].x;
    const gap = start + LONG[by] * this.slow, to = until === END ? this.long.x : this.starts[until].x;
    const time = Math.max(0, to - start - seen * this.slow);
    return { gap, to, time, short: by < this.made && (until === END || until < this.made) && +time.toFixed(1) < words * PER_WORD };
  }
  get hurried() {
    return LINES.findIndex((_, k) => this.reading(k).short);
  }
  /** The part that isn't finished. */
  get pending(): [from: number, to: number] | null {
    if (!this.working) return null;
    const last = this.made - 1;
    return [this.due ? this.starts[last].x - 0.12 : last < 0 ? 0 : this.starts[last].x + LONG[last] + 0.08, this.long.x];
  }
  says(i: number) {
    const t = this.aim(i);
    return `${MOVES[i].name}, ${t.toFixed(2)} seconds${this.onBeat(i) ? (Math.abs(t - DROP) < 0.02 ? ", on the drop" : ", on the beat") : ""}`;
  }
  get status() {
    const took = this.kind === "redo" ? 11 + Math.min(this.clock, 3.2) : this.kind === "making" ? 180 + Math.min(this.clock, 7) : 187;
    return `${this.working ? "Working" : "Worked"} for ${whole(took)}`;
  }
  get reply() {
    if (this.kind === "redo") return this.answer || "I’ll fit it in around what you’ve placed.";
    if (this.working) return this.made ? "You can move these while I make the rest." : "I’ll put them here as I make them.";
    if (this.kind === "drift") return "It’s done. The dots never stop moving, so they’re left out here.";
    return "It’s on the timeline, in five moves. Drag one, or type a time.";
  }
  /** Something you should know, and what there is to do about it. */
  get note(): { says: string; act?: string } | null {
    if (this.said) return { says: this.said };
    // Not while you're still deciding.
    if (this.grip >= 0) return null;
    const k = this.hurried, bare = this.long.target - SONG, can = !this.locked;
    if (k >= 0) return { says: `“${LINES[k].says}” is only up for ${this.reading(k).time.toFixed(1)}s.`, act: can ? "Give it time" : "" };
    if (this.song && bare > 0.04) return { says: `The last ${bare.toFixed(1)}s hasn’t got any music.`, act: can ? "Fit the song" : "" };
    return null;
  }
  private tell(text: string) {
    this.said = this.news = text;
    this.saidFor = 3.6;
  }
  private refuse() {
    this.news = "Maya’s editing. You can watch, or ask to edit.";
    this.cue?.("no");
  }

  /* Changing it. */

  private cut = (): Cut => ({ starts: this.goal.slice(0, this.count), long: this.long.target, slow: this.slow });
  private keep(c: Cut) {
    this.done.push(c);
    this.undone = [];
    this.said = "";
  }
  private set({ starts, long, slow }: Cut) {
    starts.forEach((s, i) => (this.goal[i] = s));
    this.long.target = long;
    this.slow = slow;
    this.wait.fill(0);
    this.base = null;
    this.said = "";
    if (this.made === this.count) this.made = starts.length;
    this.count = starts.length;
    this.drawn[FIVE].target = +(this.count > FIVE);
  }
  undo() {
    const c = this.canUndo && this.done.pop();
    if (!c) return;
    this.undone.push(this.cut());
    this.set(c);
    this.news = "Undone.";
    this.cue?.("undo");
  }
  redo() {
    const c = this.canRedo && this.undone.pop();
    if (!c) return;
    this.done.push(this.cut());
    this.set(c);
    this.news = "Redone.";
    this.cue?.("tick");
  }
  private limits(i: number): [number, number] {
    const at = this.goal[i], lo = i ? this.goal[i - 1] + LONG[i - 1] * this.slow + GAP : 0;
    const hi = (i < this.count - 1 ? this.goal[i + 1] : this.long.target) - GAP - LONG[i] * this.slow;
    // Wherever it is now is always all right, however tight that is.
    return [Math.min(lo, at), Math.max(hi, at)];
  }
  private get least() {
    return sum(this.count) * this.slow + GAP * (this.count + 1);
  }
  /** Open it up, and draw what's in there. */
  look(on = !this.isOpen) {
    this.isOpen = on;
    if (on) this.all.forEach((i) => i < this.made && this.soon.in(0.1 + 0.07 * i, () => (this.drawn[i].target = 1)));
    this.news = on ? "Open. Each move is a slider." : "Closed.";
  }

  /** Get hold of a move, or of the end. */
  grab(i: number, x: number, theirs = false) {
    if (this.locked && !theirs) {
      this.stuck = this.gave = i;
      this.tried = x;
      return this.refuse();
    }
    if (i === END ? this.working : i >= this.made) return;
    this.grip = i;
    this.theirs = theirs;
    if (!theirs) {
      this.playing = false;
      this.peek = -1;
    }
    this.caught = false;
    this.pull.jump(0);
    this.lit.jump(0);
    this.base = this.cut();
    this.raw = i === END ? this.long.x : this.starts[i].x;
    this.off = x / PPS - this.raw;
    this.from = i === END ? this.raw : this.hit(i);
    // The playhead, if it's near enough to be why you're here.
    this.parked = Math.abs(this.from - this.t) < 1.1;
    this.watch = this.parked ? this.t : this.from;
    this.cue?.("tick");
  }
  drag(x: number, theirs = false) {
    if (!theirs && this.stuck >= 0) {
      const d = x - this.tried;
      return this.give.jump((10 * d) / (Math.abs(d) + 40));
    }
    if (this.grip < 0 || this.theirs !== theirs) return;
    const want = x / PPS - this.off, end = this.grip === END;
    const [lo, hi] = end ? [this.least, MOST] : this.limits(this.grip);
    // Past the end of what it can do, it only goes a little of the way.
    const past = (d: number) => d / (2 + d * 10);
    this.raw = want < lo ? lo - past(lo - want) : want > hi ? hi + past(want - hi) : want;
    const lead = end ? 0 : HIT[this.grip] * this.slow, at = clamp(this.raw, lo, hi) + lead;
    const spots = !this.song ? (end ? [] : [this.t]) : end ? [SONG] : [beatBy(at), this.t];
    const best = spots.filter((s) => s - lead >= lo - 0.001 && s - lead <= hi + 0.001).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    const was = this.caught && this.near;
    this.caught = best !== undefined && this.magnet && !this.free && Math.abs(best - at) * PPS < this.v.snap;
    if (this.caught) this.near = best;
    if (!this.parked && this.song) {
      // It starts at the next beat the way you're going, and stays there until you've got to another.
      if (this.watch === this.from && Math.abs(at - this.from) * PPS > 2) this.watch = (at < this.from ? Math.floor(at / BEAT) : Math.ceil(at / BEAT)) * BEAT;
      else if (this.caught) this.watch = best;
      else if (Math.abs(at - this.watch) > BEAT) this.watch = beatBy(at);
    }
    if (!this.caught || was === best) return;
    this.lit.jump(0);
    this.cue?.("snap");
  }
  drop(theirs = false) {
    if (!theirs) {
      this.stuck = -1;
      this.give.target = 0;
    }
    const i = this.grip, was = this.base;
    if (i < 0 || !was || this.theirs !== theirs) return;
    this.grip = -1;
    this.theirs = false;
    if (i === END) {
      const long = this.caught ? this.near : clamp(this.raw, this.least, MOST);
      this.long.target = long;
      if (Math.abs(long - was.long) < 0.01) return;
      this.keep(was);
      this.news = `The film’s ${long.toFixed(1)} seconds long.`;
      return;
    }
    this.base = null;
    const [lo, hi] = this.limits(i);
    this.goal[i] = this.caught ? this.near - HIT[i] * this.slow : clamp(this.raw, lo, hi);
    const moved = Math.abs(this.goal[i] - was.starts[i]) > 0.01;
    if (theirs) return void (this.news = `Maya moved ${this.says(i)}.`);
    if (moved) {
      this.keep(was);
      this.mine[i] = true;
      this.news = `${this.says(i)}.`;
    }
    // Pressed and not moved is a way of asking what it is, so it plays either way.
    this.check(i);
  }
  /** Changed your mind half way. */
  putBack() {
    const c = this.base;
    if (this.grip < 0 || this.theirs || !c) return;
    this.grip = -1;
    this.set(c);
    this.news = "Put back.";
    this.cue?.("undo");
  }
  /** Play across it, so you can see what you did. */
  private check(i: number) {
    this.t = Math.max(0, this.goal[i] - 0.75);
    this.play(Math.min(this.long.target, this.goal[i] + LONG[i] * this.slow + 0.7));
  }
  move(i: number, to: number) {
    if (this.locked) return this.refuse();
    if (i >= this.made) return;
    const [lo, hi] = this.limits(i), c = this.cut();
    this.goal[i] = clamp(to, lo, hi);
    if (Math.abs(this.goal[i] - c.starts[i]) > 0.001) {
      this.keep(c);
      this.mine[i] = true;
    }
    this.news = `${this.says(i)}.`;
  }
  resize(to: number) {
    if (this.locked || this.working) return;
    const c = (this.base = this.cut());
    this.keep(c);
    this.long.target = clamp(to, this.least, MOST);
    this.news = `The film’s ${this.long.target.toFixed(1)} seconds long.`;
  }
  /** About to type one in. */
  point(i: number) {
    this.over = i;
    this.typing = true;
    if (this.locked) this.tell("Maya’s editing. You can watch, or ask to edit.");
  }
  /** "6", "6,2", "6.2s", "0:06.2": they're all a time. */
  type(i: number, text: string) {
    const [, m = 0, s] = text.trim().replace(",", ".").match(/^(?:(\d+):)?(\d*\.?\d+|\d+\.)\s*(?:s|secs?|seconds?)?$/i) ?? [];
    if (s === undefined) {
      this.tell("That isn’t a time. Try 4.5, or 0:04.5.");
      this.wrong = i;
      this.soon.in(0.6, () => (this.wrong = -1));
      return this.cue?.("no");
    }
    const want = +m * 60 + +s;
    this.move(i, want - HIT[i] * this.slow);
    const by = want - this.aim(i), far = Math.abs(by) > 0.02;
    const next = i < this.count - 1 ? `${MOVES[i + 1].name} comes next` : "The film ends there", last = i ? `${MOVES[i - 1].name} comes first` : "It’s the first one";
    if (far) this.tell(by > 0 ? `${next}, so that’s as late as it goes.` : `${last}, so that’s as early as it goes.`);
    this.cue?.(far ? "no" : "snap");
  }
  /** Every one of them, to its nearest beat. */
  land() {
    if (this.allOn || this.locked || !this.song || this.working) return;
    const c = this.cut(), n = this.count, lead = (i: number) => HIT[i] * this.slow, room = (i: number) => LONG[i] * this.slow + GAP;
    const beat = this.all.map((i) => beatBy(this.aim(i)));
    // If two want the same one, the second gets the next.
    for (let i = 0, end = 0; i < n; i++) {
      while (beat[i] - lead(i) < end - 1e-6) beat[i] += BEAT;
      end = beat[i] - lead(i) + room(i);
    }
    // And if that runs out of film, they come back.
    for (let i = n - 1, end = this.long.target; i >= 0; i--) {
      while (beat[i] - lead(i) + room(i) > end + 1e-6) beat[i] -= BEAT;
      end = beat[i] - lead(i);
    }
    let moved = 0;
    beat.forEach((b, i) => {
      if (Math.abs(this.aim(i) - b) < 0.001) return;
      this.wait[i] = this.v.stagger * moved++;
      this.mine[i] = true;
      this.goal[i] = Math.max(0, b - lead(i));
    });
    this.keep(c);
    this.news = `Moved ${moved}. They’re all on the beat.`;
    this.cue?.("done");
  }
  /** Do what the note says, moving as few of them as it can. */
  fix() {
    if (this.locked) return;
    const k = this.hurried, c = this.cut(), n = this.count, slow = this.slow, at = [...c.starts, c.long];
    const lines = LINES.filter((l) => l.by < n).map((l) => ({ ...l, until: Math.min(l.until, n), takes: takes(l, slow) }));
    const beat = (way: typeof Math.ceil, t: number, i: number) => (this.song ? way((t + HIT[i] * slow) / BEAT) * BEAT - HIT[i] * slow : t);
    const soonest = (i: number) => Math.max(i && at[i - 1] + LONG[i - 1] * slow + GAP, ...lines.filter((l) => l.until === i).map((l) => at[l.by] + l.takes));
    const latest = (i: number) => Math.min(at[i + 1] - LONG[i] * slow - GAP, ...lines.filter((l) => l.by === i).map((l) => at[l.until] - l.takes));
    // Whatever's too early waits for the first beat that isn't.
    for (let i = 0; i < n; i++) if (at[i] < soonest(i) - 1e-6) at[i] = beat(Math.ceil, soonest(i), i);
    // There's more film, as long as there's more song.
    at[n] = k < 0 ? SONG : Math.max(at[n], Math.min(soonest(n), this.song ? SONG : MOST));
    // If that isn't enough, they come back to the last beat that is.
    for (let i = n - 1; i >= 0; i--) if (at[i] > latest(i) + 1e-6) at[i] = Math.max(0, beat(Math.floor, latest(i), i));
    this.set({ starts: at.slice(0, n), long: at[n], slow });
    this.keep(c);
    this.cue?.("done");
    this.news = k < 0 ? "It’s as long as the song." : `“${LINES[k].says}” has time to be read.`;
    if (k >= 0 && LINES[k].until < END) this.check(LINES[k].until);
  }

  /* What's different today. */

  addSong() {
    if (this.song) return;
    this.song = true;
    this.songIn.target = 1;
    // Just so you know they're there.
    this.flash = 1.1;
    this.news = "Added a song. You can see its beats now.";
    this.cue?.("open");
  }
  leave(out: boolean) {
    this.leftOut = out;
    this.slab.target = +!out;
    this.news = out ? "The background’s left out." : "The background’s in.";
  }
  ask() {
    if (!this.locked || this.asked) return;
    this.asked = true;
    this.news = "Asked Maya.";
    this.soon.in(1.4, () => {
      this.drop(true);
      this.locked = false;
      this.said = "";
      this.welcome = 2.4;
      this.them.o.target = 0;
      this.news = "Maya’s finished. You can edit now.";
      this.cue?.("done");
    });
  }
  unpin(i: number) {
    this.mine[i] = false;
    this.news = `The Director can move ${MOVES[i].name} now.`;
  }
  /** One of them's ready. */
  private finish(i: number) {
    this.made = i + 1;
    this.drawn[i].target = 1;
    this.news = `${MOVES[i].name} is ready.`;
    this.cue?.(i < FIVE - 1 ? "tick" : "done");
  }
  /** The Director's change, which goes around yours. */
  private arrive(): void {
    const again = () => this.soon.in(0.2, () => this.arrive());
    // Not out of your hand.
    if (this.grip >= 0) return again();
    const c = this.cut(), logo = FIVE - 1, n = this.mine.filter(Boolean).length;
    const beat = (t: number, i: number) => Math.ceil((t + HIT[i]) / BEAT - 1e-6) * BEAT - HIT[i];
    const was = this.mine[logo] ? c.starts[logo] : Math.max(8 - HIT[logo], beat(c.starts[logo - 1] + LONG[logo - 1] + GAP, logo));
    // On a beat if there's one left, or else straight after.
    const next = was + LONG[logo] + GAP, lasts = Math.max(LONG[FIVE] + GAP, takes(LINES[4])), on = Math.max(9 - HIT[FIVE], beat(next, FIVE));
    const at = on + lasts <= MOST ? on : next;
    if (at + lasts > MOST) {
      this.answer = "There’s no room after the logo. Move it earlier and I’ll add it.";
      return again();
    }
    this.due = false;
    this.keep(c);
    this.goal[logo] = was;
    this.goal[FIVE] = at;
    this.starts[FIVE].jump(at);
    this.long.target = Math.max(this.long.target, at + lasts);
    this.count = this.made = N;
    this.drawn[FIVE].target = 1;
    const yours = ["", " The one you placed hasn’t moved.", " The two you placed haven’t moved.", " The three you placed haven’t moved."];
    this.answer = this.news = `It’s after the logo.${yours[n] ?? " The ones you placed haven’t moved."}`;
    this.cue?.("done");
  }

  /* Watching it. */

  play(until = this.long.target) {
    if (this.t >= until - 0.05) this.t = 0;
    this.until = until;
    this.playing = true;
    this.peek = -1;
  }
  toggle() {
    if (this.playing) this.playing = false;
    else this.play();
  }
  seek(x: number) {
    this.t = clamp(x / PPS, 0, MOST);
    this.playing = false;
    this.peek = -1;
  }
  skim(x: number) {
    this.peek = this.playing || (this.grip >= 0 && !this.theirs) || this.stuck >= 0 || x < 0 ? -1 : Math.min(x / PPS, this.long.x);
  }

  start() {
    const kind: Kind = (this.kind = this.v.case ?? "usual"), soon = (this.soon = new Later());
    this.clock = this.flash = this.saidFor = this.welcome = 0;
    this.done = [];
    this.undone = [];
    this.count = this.made = FIVE;
    this.set({ silent: FIRST, usual: FIRST, hurry: TIGHT, redo: PLACED, drift: LOOSE, guest: LOOSE, making: LOOSE }[kind]);
    this.starts.forEach((s, i) => s.jump(this.goal[i]));
    this.long.jump(this.long.target);
    if (kind === "making") this.made = 0;
    this.due = kind === "redo";
    this.mine.forEach((_, i) => (this.mine[i] = this.due && [0, 2, 3].includes(i)));
    this.isOpen = kind !== "usual";
    this.open.jump(+this.isOpen);
    this.drawn.forEach((d, i) => d.jump(+(this.isOpen && i < this.made)));
    this.song = kind !== "silent";
    this.songIn.jump(+this.song);
    this.leftOut = true;
    this.slab.jump(0);
    this.pins.jump(0);
    this.locked = kind === "guest";
    this.asked = this.theirs = this.caught = this.playing = this.free = false;
    this.grip = this.over = this.peek = this.stuck = this.wrong = -1;
    this.give.jump(0);
    this.t = { usual: 2.95, silent: 5, drift: 0.2, hurry: 5, redo: 9.7, guest: DROP, making: 3.2 }[kind];
    this.said = this.news = this.answer = "";
    const { x, y, o } = this.them;
    o.jump(+this.locked);
    x.jump(X0 + 7.6 * PPS);
    y.jump(RULER + 12);

    if (kind === "making") [0.9, 1.8, 2.9, 5.3, 7].forEach((t, i) => soon.in(t, () => this.finish(i)));
    if (kind === "redo") {
      soon.in(0.7, () => (this.pins.target = 1));
      soon.in(3.2, () => this.arrive());
    }
    if (kind === "guest") {
      soon.in(0.5, () => {
        x.target = X0 + this.hit(3) * PPS;
        y.target = TOP + MID;
      });
      soon.in(1.3, () => this.locked && this.grab(3, this.hit(3) * PPS, true));
      soon.in(2.9, () => this.drop(true));
      soon.in(3.2, () => {
        x.target = X0 + 6.8 * PPS;
        y.target = TOP + 16;
      });
    }
  }
  cancel() {
    this.finger.show(false);
    this.finger.press(false);
    this.drop();
    this.over = this.peek = -1;
    this.playing = false;
  }

  step(dt: number) {
    const { response, damping, pauses } = this.v;
    this.clock += dt;
    this.finger.step(dt);
    this.soon.step(dt);
    if (this.saidFor > 0 && (this.saidFor -= dt) <= 0) this.said = "";
    this.welcome = Math.max(0, this.welcome - dt);
    this.flash = Math.max(0, this.flash - dt);
    if (this.theirs && this.grip >= 0) {
      const t = lerp(this.from, DROP, easeInOut(clamp((this.clock - 1.45) / 1.1, 0, 1)));
      this.drag(t * PPS, true);
      this.them.x.jump(X0 + t * PPS);
    }
    const held = this.grip >= 0, end = this.grip === END;
    this.drawn.forEach((d) => d.step(dt, 0.42, 1));
    this.open.target = +this.isOpen;
    this.open.step(dt, 0.34, 1);
    this.songIn.step(dt, 0.5, 1);
    this.slab.step(dt, 0.6, 1);
    this.lines.target = +(this.song && ((held && !this.theirs) || this.flash > 0));
    this.lit.target = this.pull.target = +(held && this.caught);
    ease(this.lines, dt, 0.22);
    ease(this.lit, dt, 0.2);
    ease(this.pull, dt, 0.11);
    ease(this.give, dt, 0.2);
    ease(this.pins, dt, 0.34);
    ease(this.them.x, dt, 0.6);
    ease(this.them.y, dt, 0.6);
    ease(this.them.o, dt, 0.3);

    if (end) this.long.jump(lerp(this.raw, SONG, clamp(this.pull.x, 0, 1)));
    else this.long.step(dt, response, 1);
    if (this.base && (end || !held)) {
      const { starts, long, slow } = this.base, k = this.long.x / long;
      // The right way, and the way everything else does it.
      this.slow = pauses ? slow : slow * k;
      (pauses ? spread(starts, long, this.long.x, slow) : starts.map((s) => s * k)).forEach((s, i) => this.starts[i].jump((this.goal[i] = s)));
      if (!end && this.long.done) this.base = null;
    } else {
      this.starts.forEach((s, i) => {
        if (i === this.grip) return s.jump(lerp(this.raw, this.near - HIT[i] * this.slow, clamp(this.pull.x, 0, 1)));
        this.wait[i] -= dt;
        if (this.wait[i] <= 0) s.target = this.goal[i];
        s.step(dt, response, damping);
      });
    }
    if (this.playing) {
      const was = this.t;
      this.t += dt;
      const b = Math.floor(this.t / BEAT);
      if (this.song && b > Math.floor((was - 1e-6) / BEAT) && b * BEAT < SONG) this.cue?.("beat", b);
      if (this.t >= this.until) {
        this.t = this.until;
        this.playing = false;
      }
    }
  }
}

function WaveformView({ stage }: { stage: Stage<WaveformSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const box = useRef<HTMLDivElement>(null);
  const was = useRef("");
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  const act = (fn: (s: WaveformSim) => void) => click(stage, () => fn(stage.sim));
  const along = (x: number) => x - WIN.x - X0;

  useFrame(stage, () => {
    const s = stage.sim, e = el.current;
    const write = (name: string, text: string) => {
      if (e[name]!.textContent !== text) e[name]!.textContent = text;
    };
    const flag = (name: string, key: string, on: string | boolean) => {
      if (e[name]!.dataset[key] !== String(on)) e[name]!.dataset[key] = String(on);
    };
    const move = (name: string, t: number) => void (e[name]!.style.transform = `translateX(${(t * PPS).toFixed(2)}px)`);
    const show = (name: string, o: number) => void (e[name]!.style.opacity = clamp(o, 0, 1).toFixed(3));

    /* What sort of day it is. */
    flag("all", "case", s.kind);
    flag("all", "song", s.song);
    flag("all", "open", s.isOpen);
    flag("all", "busy", s.working);
    flag("all", "locked", s.locked);
    write("asked", ASKED[s.kind] ?? ASKED.usual);
    write("status", s.status);
    write("reply", s.reply);
    if (s.working && !motion.reduced) e.spin!.style.transform = `rotate(${Math.round(s.clock * 300) % 360}deg)`;
    const open = clamp(s.open.x, 0, 1), tall = `${lerp(SHUT, TALL, open).toFixed(2)}px ${lerp(24, MID, open).toFixed(2)}px`;
    if (tall !== was.current) {
      was.current = tall;
      const [a, b] = tall.split(" ");
      e.timeline!.style.setProperty("--tall", a);
      e.timeline!.style.setProperty("--mid", b);
    }
    e.toggle!.ariaExpanded = String(s.isOpen);

    /* The film's clip. */
    e.clip!.style.width = `${(s.long.x * PPS).toFixed(2)}px`;
    move("end", s.long.x);
    flag("end", "on", s.grip === END);
    e.end!.style.visibility = s.locked || s.working ? "hidden" : "";
    e.end!.ariaValueNow = s.long.x.toFixed(1);
    e.end!.ariaValueText = `${s.long.x.toFixed(1)} seconds`;
    show("thread", s.drawn[0].x);
    MOVES.forEach((m, i) => {
      const b = e[`move${i}`]!, d = clamp(s.drawn[i].x, 0, 1), here = i < s.count, ready = i < s.made, wide = m.long * s.slow;
      move(`move${i}`, s.starts[i].x + (s.gave === i ? s.give.x / PPS : 0));
      b.style.visibility = d > 0.01 && (here || d > 0.02) ? "" : "hidden";
      b.style.width = `${(wide * PPS).toFixed(1)}px`;
      flag(`move${i}`, "on", s.grip === i ? (s.theirs ? "theirs" : "held") : s.over === i || (ready && s.now >= s.starts[i].x && s.now <= s.starts[i].x + wide) ? "lit" : "");
      b.ariaValueNow = s.hit(i).toFixed(2);
      b.ariaValueText = s.says(i);
      b.ariaDisabled = String(s.locked);
      e[`wave${i}`]!.style.transform = `scale(${s.slow.toFixed(4)}, ${(d * lerp(0.36, 1, open)).toFixed(4)})`;
      show(`name${i}`, d * open);
      /* A pin, if you put it there and somebody might move it. */
      const held = s.kind === "redo" && s.mine[i] && here ? clamp(s.pins.x, 0, 1) : 0;
      show(`pin${i}`, held);
      e[`pin${i}`]!.style.width = `${(11 * held).toFixed(2)}px`;
      show(`unpin${i}`, held);
      e[`unpin${i}`]!.style.visibility = held > 0.5 ? "" : "hidden";
      /* The same one, in the chat. */
      const row = e[`row${i}`]!, field = e[`in${i}`] as HTMLInputElement;
      row.style.height = `${(ROW * (i < FIVE ? 1 : d)).toFixed(1)}px`;
      row.style.visibility = i < FIVE || d > 0.4 ? "" : "hidden";
      flag(`row${i}`, "on", ready && (s.over === i || s.grip === i));
      flag(`row${i}`, "made", ready);
      flag(`row${i}`, "wrong", s.wrong === i);
      flag(`dot${i}`, "on", s.onBeat(i));
      field.disabled = !ready;
      field.readOnly = s.locked;
      if (field !== document.activeElement) field.value = s.time(i).toFixed(2);
    });

    /* Words with no time to read them. */
    const late = s.hurried;
    LINES.forEach((_, k) => {
      const { gap, to, short } = s.reading(k), b = e[`read${k}`]!, w = Math.max(12, (to - gap) * PPS);
      flag(`read${k}`, "on", short && open > 0.5);
      b.style.transform = `translateX(${(((gap + to) / 2) * PPS - w / 2).toFixed(1)}px)`;
      b.style.width = `${w.toFixed(1)}px`;
    });
    /* A background that never stops. */
    const slab = clamp(s.slab.x, 0, 1);
    show("slab", s.kind === "drift" ? lerp(0.24, 1, slab) : 0);
    e.slab!.style.transform = `scaleY(${lerp(0.4, 1, slab).toFixed(3)})`;
    e.leave!.ariaChecked = String(s.leftOut);
    /* Still being made. */
    const wait = s.pending;
    show("wait", wait ? 1 : 0);
    if (wait) {
      e.wait!.style.transform = `translateX(${(wait[0] * PPS).toFixed(1)}px)`;
      e.wait!.style.width = `${Math.max(0, (wait[1] - wait[0]) * PPS).toFixed(1)}px`;
      e.sheen!.style.visibility = motion.reduced ? "hidden" : "";
      e.sheen!.style.transform = `translateX(${(((s.clock * 0.62) % 1.5) * 420 - 210).toFixed(1)}px)`;
    }
    /* Film with no song under it. */
    move("bare", SONG);
    e.bare!.style.width = `${Math.max(0, (s.long.x - SONG) * PPS).toFixed(1)}px`;
    show("bare", s.song && s.long.x > SONG + 0.02 ? 1 : 0);

    /* The song. */
    const song = clamp(s.songIn.x, 0, 1);
    e.song!.style.clipPath = song < 1 ? `inset(0 ${((1 - song) * 100).toFixed(2)}% 0 0)` : "";
    e.song!.style.visibility = song > 0 ? "" : "hidden";
    show("slot", 1 - song * 4);
    e.slot!.style.visibility = s.song ? "hidden" : "";

    /* Beats. */
    show("lines", s.lines.x);
    move("lit", s.near);
    show("lit", s.lit.x * 4);
    e.litBar!.style.transform = `scaleY(${clamp(s.lit.x, 0, 1).toFixed(3)})`;
    flag("lit", "beat", s.song && Math.abs(s.near - beatBy(s.near)) < 0.01);

    /* What it's about to be. */
    const held = s.grip >= 0, no = s.stuck >= 0, x = s.grip === END ? s.long.x : held ? s.hit(s.grip) : no ? (s.stuck === END ? s.long.x : s.hit(s.stuck)) : 0;
    show("tip", held || no ? 1 : 0);
    if (held || no) {
      const r = late >= 0 && !no ? s.reading(late) : null;
      write("tipTime", no ? "Maya’s editing" : `${x.toFixed(2)}s`);
      write("tipSays", no ? "" : r ? `${r.time.toFixed(1)}s to read ${LINES[late].words} words` : !s.caught ? "" : s.grip === END ? "same as the song" : Math.abs(s.near - DROP) < 0.01 && s.song ? "on the drop" : s.song && Math.abs(s.near - beatBy(s.near)) < 0.01 ? "on the beat" : "at the playhead");
      flag("tip", "late", !!r);
      flag("tip", "beat", s.song && Math.abs(s.near - beatBy(s.near)) < 0.01);
      e.tip!.style.transform = `translateX(calc(${clamp(X0 + x * PPS, 90, MAIN - 90).toFixed(1)}px - 50%))`;
    }

    /* Somebody else. */
    const { x: tx, y: ty, o } = s.them;
    e.them!.style.transform = `translate(${tx.x.toFixed(1)}px, ${ty.x.toFixed(1)}px)`;
    show("them", o.x);
    flag("who", "on", s.locked || s.welcome > 0);
    write("whoSays", s.locked ? "Maya is editing" : "You’re editing");
    flag("who", "you", !s.locked);
    write("ask", s.asked ? "Asked" : "Ask to edit");
    (e.ask as HTMLButtonElement).disabled = s.asked;
    show("composer", s.locked ? 0.4 : 1);

    /* Everything else. */
    write("time", secs(Math.max(0, s.t)));
    write("length", ` / ${secs(s.long.x)}`);
    write("code", `00:00:${Math.max(0, s.t).toFixed(3).padStart(6, "0")}`);
    flag("play", "on", s.playing);
    e.play!.ariaLabel = s.playing ? "Pause" : "Play";
    e.magnet!.ariaPressed = String(s.magnet);
    (e.undo as HTMLButtonElement).disabled = !s.canUndo;
    (e.redo as HTMLButtonElement).disabled = !s.canRedo;
    move("playhead", s.t);
    show("peek", s.now !== s.t ? 1 : 0);
    move("peek", s.now);
    e.ruler!.ariaValueNow = s.t.toFixed(1);
    e.ruler!.ariaValueText = `${s.t.toFixed(1)} seconds`;
    const all = s.song && s.allOn;
    (e.land as HTMLButtonElement).disabled = all || s.locked || s.working || !s.song;
    write("land", all ? "All on the beat" : "Put them all on the beat");
    const note = s.note;
    flag("note", "on", !!note);
    if (note) {
      write("noteSays", note.says);
      write("noteDo", note.act ?? "");
    }
    write("news", stage.mode === "live" ? s.news : "");
  });

  useEffect(() => {
    const win = box.current!;
    if (win.closest(".well")) return;
    const key = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement, s = stage.sim;
      if (stage.mode !== "live" || (t !== document.body && !win.contains(t)) || t.closest("input")) return;
      const z = e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey), space = e.key === " " && !t.closest("button"), esc = e.key === "Escape" && s.grip >= 0 && !s.theirs;
      if (!z && !space && !esc) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stage.takeOver();
      if (esc) s.putBack();
      else if (space) s.toggle();
      else if (e.shiftKey) s.redo();
      else s.undo();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [stage]);

  const scrub = (x: number) => stage.sim.seek(along(x));
  const ruler = useDrag(stage, { down: scrub, move: scrub });
  const lanes = useDrag(stage, {
    down: (x, y) => {
      const s = stage.sim;
      // Shut, all of it is a way in.
      if (!s.isOpen && y - WIN.y < TOP + SHUT && along(x) < s.long.x * PPS) s.look(true);
      else scrub(x);
    },
    move: (x) => stage.sim.open.x > 0.9 && scrub(x),
  });
  const grips = [...MOVES, 0].map((_, i) => {
    /* eslint-disable-next-line react-hooks/rules-of-hooks */
    const d = useDrag(stage, { down: (x) => stage.sim.grab(i, along(x)), move: (x) => stage.sim.drag(along(x)), up: () => stage.sim.drop() });
    return {
      ...d,
      onPointerDown: (e: PointerEvent) => {
        e.stopPropagation();
        d.onPointerDown(e);
      },
      onPointerMove: (e: PointerEvent) => {
        stage.sim.free = e.metaKey || e.ctrlKey;
        d.onPointerMove(e);
      },
    };
  });
  const hover = (i: number) => ({
    onPointerEnter: () => void (stage.sim.over = i),
    onPointerLeave: () => void (stage.sim.over = -1),
  });
  /** Skim over it to see what's there. */
  const skim = (e: PointerEvent) => stage.mode === "live" && !e.buttons && stage.sim.skim(along(local(e)[0]));

  const head = "absolute left-0 flex items-center gap-[7px] bg-[#272727] pl-[10px] text-[12px] text-[#b4b4b4]";
  return (
    <Win stage={stage} name="Feel launch" thumb="linear-gradient(#ff5c2b, #ff5c2b) 50% 68% / 9px 4px no-repeat, #f5f0e6" box={box}>
      <div ref={at("all")} className="group/all contents">
        <p ref={at("news")} role="status" className="sr-only" />

        {/* Preview */}
        <div className="absolute bg-[#242424]" style={{ left: RAIL, top: BAR, width: MAIN - RAIL, height: TOOLS - BAR }}>
          <span aria-hidden className="flex h-[26px] items-center justify-center gap-[3px] text-[11px] text-[#a0a0a0]">16:9<Icon d={GLYPHS.down} size={11} /></span>
        </div>
        <div className="absolute overflow-hidden" style={{ left: VIEW.x, top: VIEW.y, width: FILM.w, height: FILM.h }}>
          <FeelFilm stage={stage} read={() => MOVES.map((_, i) => stage.sim.into(i))} drift={() => (stage.sim.kind === "drift" ? stage.sim.now : null)} />
        </div>

        {/* Toolbar */}
        <div className="absolute left-0 flex items-center bg-[#1a1a1a] pl-[8px]" style={{ top: TOOLS, width: MAIN, height: RULER - TOOLS }}>
          <button ref={at("undo")} type="button" aria-label="Undo" aria-keyshortcuts="Meta+Z" onClick={act((s) => s.undo())} data-sound="none" className={`${ICONIC} disabled:opacity-35`}><Icon d={GLYPHS.undo} size={15} /></button>
          <button ref={at("redo")} type="button" aria-label="Redo" aria-keyshortcuts="Meta+Shift+Z" onClick={act((s) => s.redo())} data-sound="none" className={`${ICONIC} disabled:opacity-35`}><Icon d={GLYPHS.redo} size={15} /></button>
          <span className="ml-[8px] text-[12px] tabular-nums"><span ref={at("time")}>0:00</span><span ref={at("length")} className="text-[#8f8f8f]" /></span>
          <button ref={at("magnet")} type="button" aria-label="Snap to the beat" title="Snap to the beat (hold ⌘ to ignore)" onClick={act((s) => (s.magnet = !s.magnet))} className={`${ICONIC} ml-[14px] aria-pressed:bg-[#313131] aria-pressed:text-white`}><Icon d={GLYPHS.magnet} size={15} /></button>
          <button ref={at("play")} type="button" aria-label="Play" aria-keyshortcuts="Space" onClick={act((s) => s.toggle())} className={`${ICONIC} group/play absolute left-[313px]`}><Pause /></button>
          <div ref={at("who")} className="group/who absolute right-[8px] flex items-center gap-[8px] text-[12px] transition-opacity duration-200 data-[on=false]:invisible data-[on=false]:opacity-0">
            <span aria-hidden className="grid size-[20px] place-items-center rounded-full bg-[#b7a1ff] text-[10.5px] font-semibold text-[#1b1230] group-data-[you=true]/who:size-[7px] group-data-[you=true]/who:bg-[#71dba8] group-data-[you=true]/who:text-transparent">M</span>
            <span ref={at("whoSays")} className="text-[#d6d6d6]" />
            <button ref={at("ask")} type="button" onClick={act((s) => s.ask())} className={`h-[26px] min-w-[82px] rounded-[7px] bg-[#313131] px-[9px] font-medium transition-colors duration-100 hover:bg-[#3d3d3d] active:bg-[#474747] disabled:bg-transparent disabled:text-[#8f8f8f] group-data-[you=true]/who:hidden ${FOCUS}`}>Ask to edit</button>
          </div>
        </div>

        {/* Timeline */}
        <div ref={at("timeline")} className="absolute left-0 overflow-hidden bg-[#1a1a1a] [--mid:43px] [--tall:78px]" style={{ top: RULER, width: MAIN, height: WIN.h - RULER }}>
          <div aria-hidden className="absolute inset-x-0 top-0 h-[24px] bg-[#2e2e2e]" />
          <div aria-hidden className="absolute right-0 top-[30px] h-(--tall) bg-[#232323]" style={{ left: HEAD }} />
          <div aria-hidden className="absolute right-0 top-[calc(34px+var(--tall))] bg-[#232323]" style={{ left: HEAD, height: SONG_H }} />
          <div
            {...lanes}
            onPointerMove={(e) => {
              lanes.onPointerMove(e);
              skim(e);
            }}
            onPointerLeave={() => void (stage.sim.peek = -1)}
            className="absolute right-0 top-[30px] touch-none"
            style={{ left: HEAD, height: `calc(var(--tall) + ${4 + SONG_H}px)` }}
          >
            <div className="absolute inset-y-0 left-[4px]">
              {/* The film */}
              <div ref={at("clip")} className="absolute left-0 top-0 h-(--tall) overflow-hidden rounded-[5px] bg-[linear-gradient(#733140,#994257_58%,#8b3b4f)] group-data-[open=false]/all:cursor-pointer group-data-[open=false]/all:hover:brightness-110">
                <svg aria-hidden className="pointer-events-none absolute left-0 top-(--mid) overflow-visible" width={1} height={1}><path ref={at("slab")} d={SLAB} fill="#f4a6b6" opacity={0} /></svg>
                <span ref={at("thread")} aria-hidden className="absolute inset-x-[5px] top-[calc(var(--mid)-1px)] h-[2px] rounded-full bg-[#f4a6b6]/55" />
                {LINES.map((_, k) => (
                  <span key={k} ref={at(`read${k}`)} aria-hidden className="absolute inset-y-0 left-0 bg-[#ffb52e]/35 opacity-0 transition-opacity duration-150 after:absolute after:inset-x-0 after:top-[calc(var(--mid)-2px)] after:h-[4px] after:bg-[#ffcb66] data-[on=true]:opacity-100" />
                ))}
                <span ref={at("bare")} aria-hidden className="absolute inset-y-0 left-0" style={{ background: HATCH }} />
              </div>
              {/* The song */}
              <div ref={at("song")} aria-hidden className="pointer-events-none absolute left-0 top-[calc(var(--tall)+4px)] rounded-[5px] bg-[linear-gradient(#234e3e,#295b44_60%,#27503f)]" style={{ width: SONG * PPS, height: SONG_H }}>
                <span className="absolute left-[7px] top-[4px] text-[12px] font-medium leading-[15px] text-white/90">Slow build</span>
                <svg className="absolute left-0 overflow-visible" style={{ top: 36 }} width={1} height={1}><path d={SOUND} fill="#71dba8" /></svg>
              </div>
              <button
                ref={at("slot")}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={act((s) => s.addSong())}
                data-sound="none"
                className="absolute left-0 top-[calc(var(--tall)+4px)] flex items-center justify-center gap-[7px] rounded-[5px] border border-dashed border-white/22 text-[12px] text-[#b4b4b4] outline-none transition-colors duration-100 hover:border-white/40 hover:bg-white/4 hover:text-white focus-visible:border-solid focus-visible:border-[#8ab3fa] focus-visible:text-white"
                style={{ width: SONG * PPS, height: SONG_H }}
              >
                <Icon d={GLYPHS.plus} size={14} />Add a song, and you’ll see its beats
              </button>
              <svg aria-hidden className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
                <g ref={at("lines")} fill="none" stroke="#fff"><path d={BEATS(1)} opacity=".13" /><path d={BEATS(4)} opacity=".16" /></g>
              </svg>
              {MOVES.map((m, i) => (
                <div
                  key={m.name}
                  ref={at(`move${i}`)}
                  role="slider"
                  tabIndex={0}
                  aria-label={m.name}
                  aria-valuemin={0}
                  aria-valuemax={SONG}
                  aria-valuenow={0}
                  {...grips[i]}
                  {...hover(i)}
                  onKeyDown={(e) => {
                    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                    if (!by && e.key !== "Enter") return;
                    e.preventDefault();
                    e.stopPropagation();
                    stage.takeOver();
                    const s = stage.sim, t = s.goal[i] + HIT[i] * s.slow;
                    s.move(i, (by ? t + (by / 30) * (e.shiftKey ? 5 : 1) : beatBy(t)) - HIT[i] * s.slow);
                  }}
                  className="group/move absolute left-0 top-0 h-(--tall) cursor-grab touch-none rounded-[6px] outline-none before:absolute before:-inset-x-[7px] before:inset-y-0 focus-visible:shadow-[0_0_0_2px_#8ab3fa] active:cursor-grabbing group-data-[locked=true]/all:cursor-not-allowed group-data-[open=false]/all:pointer-events-none"
                >
                  <svg aria-hidden className="pointer-events-none absolute left-0 top-(--mid) overflow-visible" width={1} height={1}>
                    <path ref={at(`wave${i}`)} d={SHAPES[i]} className="fill-[#f4a6b6] transition-[fill] duration-100 group-hover/move:fill-[#ffd3db] group-data-[on=held]/move:fill-white group-data-[on=lit]/move:fill-[#ffd3db] group-data-[on=theirs]/move:fill-[#d3c5ff]" />
                  </svg>
                  <span ref={at(`name${i}`)} aria-hidden className="pointer-events-none absolute bottom-[3px] left-0 flex whitespace-nowrap text-[12px] leading-[14px] text-[#ffd9e0]/90 group-data-[on=held]/move:text-white">
                    <span ref={at(`pin${i}`)} className="w-0 overflow-hidden opacity-0"><svg viewBox="0 0 24 24" width={10} height={10} className="mt-[1px] -ml-[1px]"><path d={PIN} fill="currentColor" stroke="currentColor" strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" /></svg></span>
                    {m.name}
                  </span>
                </div>
              ))}
              <div ref={at("wait")} aria-hidden className="pointer-events-none absolute left-0 top-0 h-(--tall) overflow-hidden rounded-[5px] bg-[#1a1a1a]/45 opacity-0 transition-opacity duration-200">
                <span ref={at("sheen")} className="absolute inset-y-0 left-0 w-[210px] bg-[linear-gradient(100deg,transparent,#ffffff2b_50%,transparent)]" />
              </div>
              <button ref={at("toggle")} type="button" aria-label="Launch film: see what moves" onPointerDown={(e) => e.stopPropagation()} onClick={act((s) => s.look())} className="absolute left-[2px] top-[1px] flex h-[22px] items-center gap-[3px] whitespace-nowrap rounded-[4px] pl-[3px] pr-[6px] text-[12px] font-medium text-white/90 outline-none hover:bg-black/15 focus-visible:shadow-[0_0_0_2px_#8ab3fa]">
                <Icon d={GLYPHS.right} size={12} width={2.2} className="transition-transform duration-150 group-data-[open=true]/all:rotate-90" />Launch film
              </button>
              <div
                ref={at("end")}
                role="slider"
                tabIndex={0}
                aria-label="How long the film is"
                aria-valuemin={0}
                aria-valuemax={MOST}
                aria-valuenow={0}
                {...grips[END]}
                onKeyDown={(e) => {
                  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                  if (!by) return;
                  e.preventDefault();
                  e.stopPropagation();
                  stage.takeOver();
                  stage.sim.resize(stage.sim.long.target + (by / 30) * (e.shiftKey ? 5 : 1));
                }}
                className="group/end absolute -left-[11px] top-0 h-(--tall) w-[18px] cursor-ew-resize touch-none rounded-[5px] outline-none focus-visible:shadow-[0_0_0_2px_#8ab3fa]"
              >
                <span aria-hidden className="absolute right-[10px] top-1/2 h-[24px] w-[3px] -translate-y-1/2 rounded-full bg-white/70 transition-colors duration-100 group-hover/end:bg-white group-data-[on=true]/end:bg-white group-data-[open=false]/all:h-[16px]" />
              </div>
              <span ref={at("lit")} aria-hidden className="group/lit pointer-events-none absolute left-0 top-0 h-full opacity-0"><span ref={at("litBar")} className="absolute -left-[1px] top-0 h-full w-[2px] origin-top rounded-full bg-white group-data-[beat=true]/lit:origin-bottom group-data-[beat=true]/lit:bg-[#8ff3c6] group-data-[beat=true]/lit:shadow-[0_0_8px_#71dba8]" /></span>
            </div>
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: X0 }}>
            <svg className="absolute left-0 top-0 overflow-visible" width={1} height={24}><path stroke="#ffffff40" d={Array.from({ length: 23 }, (_, t) => `M${(t * PPS) / 2} 0v${t % 2 ? 4 : 8}`).join("")} /></svg>
            {[0, 2, 4, 6, 8, 10].map((n) => <span key={n} className="absolute top-[8px] whitespace-nowrap text-[12px] leading-none tabular-nums text-[#a6a6a6]" style={{ left: n * PPS + 4 }}>{n}s</span>)}
            <span ref={at("peek")} className="absolute -left-px top-0 h-full w-px bg-white/50" />
            <Playhead ref={at("playhead")} />
          </div>
          <div aria-hidden className="absolute left-0 top-0 flex h-[24px] items-center bg-[#2e2e2e] pl-[8px] text-[9.5px] tabular-nums text-[#a0a0a0]" style={{ width: HEAD - 1 }}><span ref={at("code")}>00:00:00.000</span></div>
          <div aria-hidden className={`${head} top-[30px] h-(--tall)`} style={{ width: HEAD - 1 }}><Icon d={GLYPHS.spark} size={12} />Film</div>
          <div aria-hidden className={`${head} top-[calc(34px+var(--tall))]`} style={{ width: HEAD - 1, height: SONG_H }}><Icon d={GLYPHS.music} size={12} />Song</div>
          <div
            ref={at("ruler")}
            role="slider"
            tabIndex={0}
            aria-label="Playhead"
            aria-valuemin={0}
            aria-valuemax={SONG}
            aria-valuenow={0}
            {...ruler}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
              if (!by) return;
              e.preventDefault();
              e.stopPropagation();
              stage.takeOver();
              stage.sim.seek((stage.sim.t + (by / 30) * (e.shiftKey ? 10 : 1)) * PPS);
            }}
            className="absolute right-0 top-0 h-[24px] cursor-ew-resize touch-none outline-none focus-visible:shadow-[inset_0_0_0_2px_#8ab3fa]"
            style={{ left: HEAD }}
          />
        </div>
        <span ref={at("tip")} aria-hidden className="group/tip pointer-events-none absolute left-0 z-10 flex gap-[6px] whitespace-nowrap rounded-[7px] bg-[#3a3a3a] px-[9px] py-[5px] text-[11.5px] leading-none tabular-nums opacity-0 shadow-[0_6px_16px_-4px_#000c,inset_0_0_0_1px_#ffffff1a]" style={{ top: TOP - 27 }}>
          <span ref={at("tipTime")} className="font-medium" />
          <span ref={at("tipSays")} className="text-[#b4b4b4] empty:hidden group-data-[beat=true]/tip:text-[#8ff3c6] group-data-[late=true]/tip:text-[#ffc24b]" />
        </span>
        <span ref={at("them")} aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 opacity-0">
          <svg viewBox="0 0 16 22" width={15} height={20} className="overflow-visible"><path d="M1.5 1.5v16.2l3.9-3.6 2.6 6 3.1-1.3-2.6-5.9 5.5-.3Z" fill="#b7a1ff" stroke="#1b1230" strokeWidth="1.2" strokeLinejoin="round" /></svg>
          <span className="absolute left-[11px] top-[17px] rounded-[7px] rounded-tl-[2px] bg-[#b7a1ff] px-[7px] py-[4px] text-[11px] font-medium leading-none text-[#1b1230]">Maya</span>
        </span>

        <Chat name="Launch film" says={<span ref={at("asked")}>{ASKED.usual}</span>}>
          <p className="mt-[12px] flex h-[17px] items-center text-[12px] text-[#8f8f8f]">
            <svg ref={at("spin")} aria-hidden viewBox="0 0 16 16" width={12} height={12} fill="none" strokeWidth={2} className="mr-[6px] hidden group-data-[busy=true]/all:block"><circle cx={8} cy={8} r={6} stroke="#4a4a4a" /><path d="M8 2a6 6 0 0 1 6 6" stroke="#c9c9c9" strokeLinecap="round" /></svg>
            <span ref={at("status")} className="tabular-nums">Worked for 3m 7s</span>
            <Icon d={GLYPHS.right} size={13} className="ml-[2px]" />
          </p>
          <p ref={at("reply")} className="mt-[4px] min-h-[38px] text-pretty" />
          <ul className="mt-[10px] shrink-0 rounded-[10px] bg-[#1c1c1c] p-[4px] shadow-[inset_0_0_0_1px_#ffffff0f]">
            {MOVES.map((m, i) => (
              <li key={m.name} ref={at(`row${i}`)} {...hover(i)} className="group/row relative overflow-hidden rounded-[7px] data-[on=true]:bg-white/7" style={{ height: i < FIVE ? ROW : 0 }}>
                <span aria-hidden className="absolute left-[8px] top-[9px] h-[8px] rounded-full bg-white/8 opacity-0 transition-opacity duration-200 group-data-[made=false]/row:opacity-100" style={{ width: 46 + ((i * 17) % 30) }} />
                <div className="flex h-[26px] items-center pl-[8px] pr-[3px] text-[12px] transition-opacity duration-200 group-data-[made=false]/row:opacity-0">
                  <span className="w-[15px] transition-[width,opacity] duration-200 group-data-[song=false]/all:w-0 group-data-[song=false]/all:opacity-0"><span ref={at(`dot${i}`)} aria-hidden className="block size-[7px] rounded-full shadow-[inset_0_0_0_1.5px_#6a6a6a] transition-colors duration-150 data-[on=true]:bg-[#71dba8] data-[on=true]:shadow-none" /></span>
                  {m.name}
                  <button ref={at(`unpin${i}`)} type="button" aria-label={`You placed ${m.name}. Let the Director move it`} title="You placed this, so the Director won’t move it" onClick={act((s) => s.unpin(i))} className={`ml-[4px] grid size-[22px] place-items-center rounded-[6px] text-[#b4b4b4] opacity-0 hover:bg-white/8 hover:text-white ${FOCUS}`} style={{ visibility: "hidden" }}><svg aria-hidden viewBox="0 0 24 24" width={12} height={12}><path d={PIN} fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /></svg></button>
                  <label className="ml-auto flex h-[22px] items-center rounded-[5px] pr-[7px] text-[#8f8f8f] focus-within:bg-[#101010] focus-within:shadow-[inset_0_0_0_1.5px_#8ab3fa] hover:bg-white/6 group-data-[wrong=true]/row:bg-[#4a1d1d] group-data-[wrong=true]/row:shadow-[inset_0_0_0_1.5px_#ff8f85]">
                    <input
                      ref={at(`in${i}`)}
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      aria-label={`${m.name}, in seconds`}
                      defaultValue="0.00"
                      onFocus={(e) => {
                        stage.takeOver();
                        stage.sim.point(i);
                        e.currentTarget.dataset.was = e.currentTarget.value;
                        e.currentTarget.select();
                      }}
                      onBlur={(e) => {
                        const s = stage.sim, { value, dataset } = e.currentTarget;
                        s.typing = false;
                        s.over = -1;
                        if (value !== dataset.was && !s.locked) s.type(i, value);
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key !== "Enter" && e.key !== "Escape") return;
                        if (e.key === "Escape") e.currentTarget.value = e.currentTarget.dataset.was!;
                        e.currentTarget.blur();
                      }}
                      className="w-[46px] bg-transparent text-right tabular-nums text-[#ededed] outline-none"
                    />
                    <span aria-hidden className="ml-[1px]">s</span>
                  </label>
                </div>
              </li>
            ))}
          </ul>
          <button ref={at("leave")} type="button" role="switch" aria-checked onClick={act((s) => s.leave(!s.leftOut))} className={`group/sw mt-[8px] hidden h-[30px] shrink-0 items-center justify-between rounded-[9px] bg-[#1c1c1c] pl-[12px] pr-[8px] text-[12px] shadow-[inset_0_0_0_1px_#ffffff0f] group-data-[case=drift]/all:flex ${FOCUS}`}>
            Leave out the background
            <span aria-hidden className="h-[16px] w-[27px] rounded-full bg-[#4a4a4a] p-[2px] transition-colors duration-150 group-aria-checked/sw:bg-[#71dba8]"><span className="block size-[12px] rounded-full bg-white transition-transform duration-150 group-aria-checked/sw:translate-x-[11px]" /></span>
          </button>
          <button ref={at("land")} type="button" data-sound="none" onClick={act((s) => s.land())} className={`mt-[8px] h-[32px] shrink-0 rounded-[9px] bg-[#2c2c2c] text-[12px] font-medium transition-[background-color,color,opacity] duration-150 hover:bg-[#363636] active:bg-[#404040] disabled:bg-transparent disabled:text-[#8f8f8f] group-data-[song=false]/all:invisible group-data-[song=false]/all:opacity-0 ${FOCUS}`}>Put them all on the beat</button>
          <div ref={at("note")} data-on="false" className="mt-[8px] flex shrink-0 items-center gap-[8px] rounded-[9px] bg-[#2a2313] py-[6px] pl-[10px] pr-[6px] text-[12px] leading-[16px] text-[#ffd98a] transition-[opacity,translate] duration-200 ease-out data-[on=false]:hidden starting:translate-y-[6px] starting:opacity-0 motion-reduce:translate-none">
            <p ref={at("noteSays")} className="flex-1 text-pretty" />
            <button ref={at("noteDo")} type="button" data-sound="none" onClick={act((s) => s.fix())} className={`h-[26px] shrink-0 whitespace-nowrap rounded-[7px] bg-[#ffc24b] px-[9px] font-medium text-[#241a04] transition-colors duration-100 empty:hidden hover:bg-[#ffd176] active:bg-[#f2b031] ${FOCUS}`} />
          </div>
          <div className="mt-auto" />
          <div ref={at("composer")} className="shrink-0"><Composer /></div>
        </Chat>
      </div>
    </Win>
  );
}

/* The script. */

/** Where a moment of the film is, on the box. */
const on = (t: number, y = TOP + MID) => onWin(X0 + t * PPS, y);
/** Where the buttons in the chat end up. */
const BUTTON = onWin(776, 386), SWITCH = onWin(846, 383), ADVICE = onWin(822, 431), ASK = onWin(566, TOOLS + 20);

/** From the top, with the pointer out of the way. */
const begin = (d: Demo, s: WaveformSim, when = 0.3) => {
  d.at(0.01, () => {
    s.start();
    s.finger.press(false);
    s.finger.show(false);
    s.finger.at(...on(1.6, TOP + 152));
  });
  d.at(when, () => s.finger.show(true));
};
/** Point at something, and click on it. */
function tap(d: Demo, s: WaveformSim, when: number, where: readonly [number, number], fn: () => void) {
  d.at(when - 0.6, () => s.finger.to(...where));
  d.at(when, () => s.finger.press(true));
  d.at(when + 0.07, fn);
  d.at(when + 0.17, () => s.finger.press(false));
}
/** Pick a move up, take it there, and let go. */
function carry(d: Demo, s: WaveformSim, when: number, i: number, to: number, long: number) {
  const f = s.finger;
  d.at(when - 0.6, () => f.to(...on(s.hit(i))));
  d.at(when - 0.1, () => (s.over = i));
  d.at(when, () => {
    f.press(true);
    s.grab(i, s.hit(i) * PPS);
  });
  d.during(when + 0.1, when + 0.1 + long, (p) => {
    const t = lerp(s.from, to, easeInOut(p));
    s.drag(t * PPS);
    f.at(...on(t));
  });
  d.at(when + 0.4 + long, () => {
    f.press(false);
    s.over = -1;
    s.drop();
  });
}
const watch = (s: WaveformSim, from: number, to: number) => {
  s.t = from;
  s.play(to);
};

export const waveform: Piece<WaveformSim> = {
  id: "waveform",
  duration: 15.2,
  poster: 8.5,
  marks: [[0.9, "Open it up"], [2.5, "See what moves"], [4.9, "Fit the song"], [7.1, "Onto the drop"], [8.6, "Check it"], [11.4, "The rest of them"], [12.4, "Watch it"]],
  tracks: [
    { label: "The fill", read: (s) => s.hit(3) / SONG, show: (n) => `${(n * SONG).toFixed(2)} s` },
    { label: "Film", read: (s) => s.long.x / SONG, show: (n) => `${(n * SONG).toFixed(1)} s` },
    { label: "Pull", read: (s) => s.pull.x, show: (n) => `${Math.round(n * 100)}%` },
  ],
  room: CARD,
  create: (v) => new WaveformSim(v),
  demo(d, s) {
    const f = s.finger;
    begin(d, s);
    tap(d, s, 1, on(0.75, TOP + 13), () => s.look(true));
    d.at(1.9, () => f.to(...on(0.2)));
    d.during(2.5, 4.5, (p) => {
      const t = lerp(0.2, MADE - 0.05, easeInOut(p));
      f.at(...on(t));
      s.skim(t * PPS);
    });
    d.at(4.6, () => s.skim(-1));
    d.at(4.9, () => {
      f.press(true);
      s.grab(END, s.long.x * PPS);
    });
    d.during(5, 6, (p) => {
      const t = lerp(MADE, SONG, easeInOut(p));
      s.drag(t * PPS);
      f.at(...on(t - 0.05));
    });
    d.at(6.2, () => {
      f.press(false);
      s.drop();
    });
    carry(d, s, 7.1, 3, DROP, 1.1);
    tap(d, s, 11.4, BUTTON, () => s.land());
    d.at(12.2, () => f.show(false));
    d.at(12.4, () => watch(s, 7.1, 9.4));
  },
  cases: {
    silent: {
      duration: 10,
      poster: 2.2,
      marks: [[1, "Move one anyway"], [5.2, "Add a song"], [7.4, "Now there’s a beat"]],
      demo(d, s) {
        begin(d, s);
        carry(d, s, 1, 3, 5, 0.9);
        tap(d, s, 5.2, on(5, SONG_Y + SONG_H / 2), () => s.addSong());
        tap(d, s, 7.4, onWin(776, 367), () => s.land());
        d.at(8.3, () => s.finger.show(false));
      },
    },
    drift: {
      duration: 8.6,
      poster: 0.9,
      marks: [[0.1, "Without it"], [1.6, "With it"], [3.8, "Without it"]],
      demo(d, s) {
        begin(d, s, 0.7);
        d.at(0.02, () => watch(s, 0.2, 8.2));
        tap(d, s, 1.6, SWITCH, () => s.leave(false));
        tap(d, s, 3.8, SWITCH, () => s.leave(true));
        d.at(4.8, () => s.finger.show(false));
      },
    },
    hurry: {
      duration: 9.4,
      poster: 2.4,
      marks: [[1, "Too close"], [2.7, "It flashes by"], [6, "Give it time"]],
      demo(d, s) {
        begin(d, s);
        carry(d, s, 1, 3, 5, 1.2);
        tap(d, s, 6, ADVICE, () => s.fix());
        d.at(6.9, () => s.finger.show(false));
      },
    },
    redo: {
      duration: 8.6,
      poster: 4,
      marks: [[0.7, "Yours are pinned"], [3.2, "It goes around them"], [4.6, "Watch it"]],
      demo(d, s) {
        begin(d, s, 99);
        d.at(4.6, () => watch(s, 7.3, SONG));
      },
    },
    guest: {
      duration: 12.8,
      poster: 2.6,
      marks: [[0.5, "Maya’s moving one"], [4.2, "You can’t"], [6.3, "Ask"], [8.8, "Now you can"]],
      demo(d, s) {
        const f = s.finger;
        begin(d, s, 3.4);
        d.at(3.5, () => f.to(...on(s.hit(4))));
        d.at(4.2, () => {
          f.press(true);
          s.grab(4, s.hit(4) * PPS);
        });
        d.during(4.3, 5, (p) => {
          const far = 46 * easeInOut(p);
          s.drag(s.hit(4) * PPS + far);
          f.at(...on(s.hit(4) + far / PPS));
        });
        d.at(5.4, () => {
          f.press(false);
          s.drop();
        });
        tap(d, s, 6.3, ASK, () => s.ask());
        carry(d, s, 8.8, 4, 8, 0.7);
        d.at(11, () => f.show(false));
      },
    },
    making: {
      duration: 9.6,
      poster: 3.2,
      marks: [[0.9, "One at a time"], [3.7, "Use what’s there"], [5.3, "The rest"]],
      demo(d, s) {
        begin(d, s, 3);
        carry(d, s, 3.7, 1, 2.5, 0.8);
        d.at(6, () => s.finger.show(false));
      },
    },
  },
  View: WaveformView,
};
