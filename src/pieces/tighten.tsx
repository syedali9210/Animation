"use client";
import { useEffect, useRef } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, easeOut, hash, norm } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { BAR, CARD, Chat, clock, Composer, Dial, Film, FOCUS, FRAME, GLYPHS, HEAD, ICONIC, Key, MAIN, onWin, Pause, Playhead, pointing, RAIL, roll, RULER, Tick, TOOLS, Win, WIN, type Dials, type Shot } from "./cardkit";
import { fit, Later } from "./claykit";
import { click, Finger, Icon, keyPress, pct, useDrag } from "./kit";

/*
 * Take out the dead air. One slider for how much, the timeline to show you what's going, and a way
 * to keep the one pause you meant.
 */

/* What was said, and how long each word took, in hundredths. "_" is nobody talking, "*" is an um, and "^" got said again. */
const TAKE =
  "So:20 we:14 left:30 at:14 five:38 in:12 the:12 morning.:54 _110 And:22 *um,:46 it:14 was:18 still:32 dark.:48 _86 " +
  "And:18 it:12 had:18 started:38 to:12 rain.:50 _128 ^The:16 ^road:32 ^was,:26 _52 The:16 road:34 was:20 empty.:52 _94 " +
  "Just:30 us,:34 *uh,:42 and:18 the:12 trucks.:56 _156 Then:26 the:12 sun:38 came:30 up,:36 _72 and:20 nobody:46 said:30 a:10 word.:56";

interface Word { text: string; from: number; to: number; kind: number }
/** Something that could go: a pause, an um, or something said twice. */
interface Cut { kind: number; from: number; to: number; after: string }
const { WORDS, CUTS, LONG } = (() => {
  const words: Word[] = [], cuts: Cut[] = [];
  let t = 0;
  for (const bit of TAKE.split(" ")) {
    const kind = "_*^".indexOf(bit[0]);
    const [text, n] = kind ? bit.slice(kind < 0 ? 0 : 1).split(":") : ["", bit.slice(1)];
    const from = t, to = (t += +n / 100), last = cuts.at(-1);
    // Three words said twice are one thing to take out.
    if (last && kind > 0 && last.kind === kind && last.to === from) last.to = to;
    else if (kind >= 0) cuts.push({ kind, from, to, after: words.at(-1)?.text ?? "" });
    if (kind) words.push({ text, from, to, kind });
  }
  return { WORDS: words, CUTS: cuts, LONG: t };
})();
/** What was said in one go, for the captions. */
const SAYS = WORDS.reduce<Word[][]>((all, w, i) => {
  if (i && w.from - WORDS[i - 1].to < 0.01) all.at(-1)!.push(w);
  else all.push([w]);
  return all;
}, []);

const after = (word: string) => CUTS.findIndex((c) => !c.kind && c.after === word);
const middle = (i: number) => (CUTS[i].from + CUTS[i].to) / 2;
/** The pause that's there on purpose. */
const HUSH = after("trucks.");
/** The picture changes half way through a pause. */
const SHOTS = [["Stars", 4, 0], ["Rain", 2, middle(after("dark."))], ["Road", 3, middle(after("rain."))], ["Hills", 1, middle(HUSH)], ["Coast", 0, middle(after("up,"))]]
  .map(([name, scene, from], i, all) => ({ name: name as string, scene: scene as number, from: from as number, to: (all[i + 1]?.[2] as number) ?? LONG }));

const VIEW = { x: 79, y: 64, w: 496, h: 279 };
const PPS = 524 / LONG, X0 = HEAD + 4;
/** The two lanes, and where they start. */
const TOP = 42, VID = 52, GAP = 4, VOX = 56;

const ROWS = ["Pauses", "Ums", "Said twice"];
const PRESETS: [string, number][] = [["Light", 0.3], ["Balanced", 0.55], ["Tight", 0.82]];
const COUNT = ROWS.map((_, k) => CUTS.filter((c) => c.kind === k).length);

/** How loud it was, every three points. */
const BARS = Array.from({ length: Math.floor((LONG * PPS) / 3) }, (_, i) => {
  const t = ((i + 0.5) * 3) / PPS, w = WORDS.find((x) => t >= x.from && t < x.to);
  return { t, h: w ? (0.24 + 0.76 * Math.sin((Math.PI * (t - w.from)) / (w.to - w.from)) ** 0.7) * (0.4 + 0.6 * hash(i + 11)) : 0.03 + 0.04 * hash(i) };
});

export class TightenSim implements Sim, Dials {
  cue?: (name: string, p?: number) => void;
  finger = new Finger(...onWin(500, 300));
  soon = new Later();
  /** How tight: from leaving every pause alone to leaving hardly any of them. */
  tight = new Spring(0);
  on = [true, false, false];
  kept = CUTS.map(() => false);
  /** How much of each cut's been made, and how far it's open again to show you. */
  made = CUTS.map(() => new Spring(0));
  open = CUTS.map(() => new Spring(0));
  cuts = CUTS.map((c) => [c.from, c.from]);
  /** The row being pointed at, for how long, and how long it's been since each of them was. */
  solo = -1;
  dwell = 0;
  since = ROWS.map(() => 9);
  /** It's just been done, so everything's on show for a bit. */
  shown = 0;
  gripped = -1;
  held = false;
  /** The pause being pointed at, on the timeline. */
  hover = -1;
  told = new Spring(0);
  landed = false;
  t = 0;
  playing = true;
  news = "";

  constructor(private v: Values) {}

  get busy() {
    return this.held || this.gripped >= 0 || this.shown > 0;
  }
  /** The longest pause that gets left in. It's a ratio, so each step along sounds like the same step. */
  get longest() {
    return 1.6 * (0.12 / 1.6) ** clamp(this.tight.x, 0, 1);
  }
  /** What's been taken out: all of it, one kind of it, or only what's before `t`. */
  saved(kind = -1, t = LONG) {
    return this.cuts.reduce((n, [a, b], i) => (kind < 0 || CUTS[i].kind === kind ? n + clamp(t - a, 0, b - a) : n), 0);
  }
  /** What one kind would save, if it were on. */
  worth(kind: number) {
    return this.on[kind] && this.landed ? this.saved(kind) : CUTS.reduce((n, c) => (c.kind === kind ? n + (kind ? c.to - c.from : Math.max(0, c.to - c.from - this.longest)) : n), 0);
  }
  /** Where a moment of the recording is along the timeline. */
  xAt(t: number) {
    return this.cuts.reduce((x, [a, b], i) => x - clamp(t - a, 0, b - a) * (1 - this.open[i].x), t) * PPS;
  }
  /** The dot for one pause. It's at the near end, which doesn't move when the rest of it comes back. */
  pin(i: number) {
    return this.xAt(CUTS[i].from + Math.min(this.longest, CUTS[i].to - CUTS[i].from) / 2);
  }
  timeAt(px: number) {
    let x = px / PPS, last = 0;
    for (let i = 0; i < this.cuts.length; i++) {
      const [a, b] = this.cuts[i], wide = (b - a) * this.open[i].x;
      if (x < a - last) break;
      x -= a - last;
      if (x < wide) return a + (x / wide) * (b - a);
      x -= wide;
      last = b;
    }
    return clamp(last + x, 0, LONG);
  }
  shot(): Shot {
    const s = SHOTS.findLast((x) => this.t >= x.from)!;
    return { scene: s.scene, when: 1 + this.t - s.from };
  }

  /** The Director's had a go. */
  land() {
    this.landed = true;
    this.preset(1);
    this.shown = 1.3;
  }
  preset(i: number) {
    this.tight.target = PRESETS[i][1];
    this.on[0] = true;
    this.shown = 0.9;
    this.news = `${PRESETS[i][0]}. No pause longer than ${(1.6 * (0.12 / 1.6) ** PRESETS[i][1]).toFixed(1)} seconds.`;
  }
  read() {
    return this.tight.target;
  }
  set(_: number, x: number) {
    this.tight.jump(clamp(x, 0, 1));
    this.on[0] = true;
  }
  flip(k: number) {
    this.on[k] = !this.on[k];
    this.cue?.(this.on[k] ? "on" : "off");
    this.news = `${ROWS[k]} ${this.on[k] ? "cut" : "left in"}.`;
  }
  point(k: number) {
    this.solo = k;
    this.dwell = 0;
  }
  /** Leave this one alone, or don't. */
  keep(i: number) {
    this.kept[i] = !this.kept[i];
    this.cue?.(this.kept[i] ? "undo" : "snip");
    this.news = `The pause after “${CUTS[i].after.replace(/\W$/, "")}” ${this.kept[i] ? "stays" : "is cut"}.`;
  }
  reset() {
    this.tight.target = 0;
    this.on = [true, false, false];
    this.kept.fill(false);
    this.shown = 0;
    this.news = "Everything’s back.";
    this.cue?.("undo");
  }
  hold(yes: boolean) {
    this.held = yes;
  }
  seek(x: number) {
    this.t = Math.min(this.timeAt(x), LONG - 0.05);
    this.playing = false;
  }

  start() {
    this.landed = this.held = false;
    this.tight.target = 0;
    this.on = [true, false, false];
    this.kept.fill(false);
    this.solo = this.hover = this.gripped = -1;
    this.shown = this.t = 0;
    this.playing = true;
    this.news = "";
  }
  cancel() {
    this.finger.show(false);
    this.finger.press(false);
    this.gripped = this.hover = -1;
    this.held = false;
    this.point(-1);
    if (!this.landed) this.land();
  }

  step(dt: number) {
    const { response, damping, stagger } = this.v;
    this.finger.step(dt);
    this.soon.step(dt);
    this.tight.step(dt, 0.4, 1);
    this.shown = Math.max(0, this.shown - dt);
    // Only if you've stopped there. You could be on your way somewhere else.
    this.dwell += dt;
    ROWS.forEach((_, k) => {
      const look = this.held || this.shown > 0 || this.gripped === k || (this.solo === k && this.dwell > 0.12);
      this.since[k] = look ? 0 : this.since[k] + dt;
    });
    const longest = this.longest;
    CUTS.forEach((c, i) => {
      const m = this.made[i], o = this.open[i], s = this.since[c.kind];
      m.target = +(this.landed && this.on[c.kind] && !this.kept[i]);
      m.step(dt, response, 1);
      // They open all at once, and close one after another.
      o.target = s === 0 || s < i * stagger ? 1 : 0;
      if (o.target) o.step(dt, 0.26, 1);
      else o.step(dt, response, damping);
      const mid = middle(i), half = ((c.kind ? c.to - c.from : Math.max(0, c.to - c.from - longest)) / 2) * clamp(m.x, 0, 1);
      this.cuts[i] = [mid - half, mid + half];
    });
    if (this.playing && !motion.reduced) {
      this.t += dt;
      if (!this.held) for (const [a, b] of this.cuts) if (b - a > 0.03 && this.t > a && this.t < b) this.t = b;
      if (this.t > LONG - 0.05) this.t = 0;
    }
    this.told.target = +this.landed;
    this.told.step(dt, 0.5, 1);
  }
}

/** Both lanes. What's going is in red, for as long as there's room to show it. */
function lanes(g: CanvasRenderingContext2D, k: number, s: TightenSim) {
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, 700, 200);
  g.lineCap = "round";
  g.lineWidth = 1.6;
  const tile = (VID * FRAME.w) / FRAME.h;
  /** So you can read what each shot's called. */
  const dim = g.createLinearGradient(0, 0, 0, 24);
  dim.addColorStop(0, "#000000a8");
  dim.addColorStop(1, "#0000");
  const stretch = (from: number, to: number, out: boolean) => {
    const x0 = s.xAt(from), x1 = s.xAt(to) - (out ? 0 : 1);
    if (x1 - x0 < 0.6) return;
    const px = out ? (x1 - x0) / (to - from) : PPS, x = (t: number) => x0 + (t - from) * px, r = Math.min(out ? 2 : 4, (x1 - x0) / 2);
    g.save();
    g.beginPath();
    g.roundRect(x0, 0, x1 - x0, VID, r);
    g.clip();
    g.globalAlpha = out ? 0.35 : 1;
    for (const c of SHOTS) {
      for (let n = 0, t = c.from; t < Math.min(c.to, to); n++, t += tile / PPS) {
        const secs = Math.min(tile / PPS, c.to - t), part = (secs * PPS) / tile;
        if (t + secs > from) g.drawImage(roll(c.scene), (n % FRAME.n) * FRAME.w, 0, FRAME.w * part, FRAME.h, x(t), 0, secs * px, VID);
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = out ? "#ff5a5f4d" : dim;
    g.fillRect(x0, 0, x1 - x0, VID);
    g.restore();
    g.fillStyle = out ? "#43201f" : "#1d4739";
    g.beginPath();
    g.roundRect(x0, VID + GAP, x1 - x0, VOX, r);
    g.fill();
    g.strokeStyle = out ? "#ff8488" : "#65caaa";
    g.beginPath();
    for (const b of BARS) {
      if (b.t < from || b.t >= to || x(b.t) > x1 - 1 || x(b.t) < x0 + 1) continue;
      const h = Math.max(0.6, (b.h * (VOX - 12)) / 2), y = VID + GAP + VOX / 2;
      g.moveTo(x(b.t), y - h);
      g.lineTo(x(b.t), y + h);
    }
    g.stroke();
  };
  let last = 0;
  for (const [a, b] of s.cuts) {
    if (b - a < 0.004) continue;
    stretch(last, a, false);
    stretch(a, b, true);
    last = b;
  }
  stretch(last, LONG, false);
}

function TightenView({ stage }: { stage: Stage<TightenSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const box = useRef<HTMLDivElement>(null), tape = useRef<HTMLCanvasElement>(null), had = useRef("");
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  const act = (fn: (s: TightenSim) => void) => click(stage, () => fn(stage.sim));

  useFrame(stage, () => {
    const s = stage.sim, e = el.current;
    const write = (name: string, text: string) => {
      if (e[name]!.textContent !== text) e[name]!.textContent = text;
    };
    const move = (name: string, x: number) => void (e[name]!.style.transform = `translateX(${x.toFixed(2)}px)`);

    const c = tape.current!, k = fit(c, MAIN - X0, VID + GAP + VOX, stage.zoom, 1600);
    const key = `${c.width} ${s.cuts.map(([a, b], i) => `${(b - a).toFixed(3)} ${s.open[i].x.toFixed(3)}`).join()}`;
    if (key !== had.current) {
      had.current = key;
      lanes(c.getContext("2d")!, k, s);
    }
    SHOTS.forEach((x, i) => {
      move(`shot${i}`, s.xAt(x.from));
      e[`shot${i}`]!.style.opacity = norm(s.xAt(x.to) - s.xAt(x.from), 34, 46).toFixed(2);
    });

    /* The pauses you can have back. */
    CUTS.forEach((x, i) => {
      if (x.kind) return;
      const b = e[`pin${i}`]!, gone = !s.landed || !s.on[0] || (!s.kept[i] && x.to - x.from <= s.longest + 0.02);
      move(`pin${i}`, s.pin(i));
      b.style.visibility = gone ? "hidden" : "";
      b.ariaPressed = String(s.kept[i]);
      b.dataset.hover = String(s.hover === i);
    });
    const tip = s.hover >= 0 && s.landed;
    e.tip!.style.opacity = tip ? "1" : "0";
    if (tip) {
      write("tip", s.kept[s.hover] ? "Cut this pause" : "Keep this pause");
      e.tip!.style.transform = `translateX(calc(${clamp(X0 + s.pin(s.hover), 60, MAIN - 60).toFixed(1)}px - 50%))`;
    }

    const saved = s.saved(), end = s.xAt(LONG), room = LONG * PPS - end - 5;
    move("less", end + 4);
    e.less!.style.width = `${Math.max(0, room).toFixed(1)}px`;
    e.less!.style.opacity = norm(room, 30, 60).toFixed(2);
    e.lessText!.style.opacity = norm(room, 84, 104).toFixed(2);
    write("lessText", `${saved.toFixed(1)} s shorter`);

    /* What's being said. */
    const heard = (w: Word) => !w.kind || !s.on[w.kind] || !s.landed;
    const now = Math.max(0, SAYS.findLastIndex((ws) => ws[0].from <= s.t + 0.04 && ws.some(heard)));
    SAYS.forEach((ws, j) => {
      e[`say${j}`]!.hidden = j !== now;
      if (j === now) ws.forEach((w, n) => {
        const span = e[`w${j}.${n}`]!;
        span.hidden = !heard(w);
        span.style.opacity = w.from <= s.t + 0.04 ? "1" : "0.45";
      });
    });

    /* The chat. */
    e.busy!.hidden = s.landed;
    e.reply!.style.opacity = easeOut(clamp(s.told.x * 1.6, 0, 1)).toFixed(3);
    e.reply!.inert = !s.landed;
    ROWS.forEach((_, j) => {
      const row = e[`row${j}`]!, worth = s.worth(j);
      row.dataset.on = String(s.on[j]);
      row.dataset.solo = String(s.solo === j || s.gripped === j);
      write(`val${j}`, !s.on[j] ? `${worth.toFixed(1)} s` : worth < 0.05 ? "0.0 s" : `−${worth.toFixed(1)} s`);
      e[`sw${j}`]!.ariaChecked = String(s.on[j]);
    });
    const tight = clamp(s.tight.x, 0, 1);
    e.fill0!.style.transform = `scaleX(${(s.on[0] ? tight : 0).toFixed(4)})`;
    e.bar0!.ariaValueNow = String(Math.round(tight * 100));
    e.bar0!.ariaValueText = `No pause longer than ${s.longest.toFixed(1)} seconds`;
    write("longest", s.longest < 1.55 ? `No pause longer than ${s.longest.toFixed(1)} s` : "Every pause left as it is");
    PRESETS.forEach(([, x], j) => (e[`pre${j}`]!.ariaPressed = String(s.on[0] && Math.abs(s.tight.target - x) < 0.02)));
    write("total", `${(LONG - saved).toFixed(1)} s`);
    (e.reset as HTMLButtonElement).disabled = saved < 0.05;

    write("time", clock(Math.max(0, s.held ? s.t : s.t - s.saved(-1, s.t))));
    write("length", ` / ${clock(s.held ? LONG : LONG - saved)}`);
    e.play!.dataset.on = String(s.playing);
    e.play!.ariaLabel = s.playing ? "Pause" : "Play";
    e.hold!.ariaPressed = String(s.held);
    move("playhead", s.xAt(s.t));
    e.ruler!.ariaValueNow = s.t.toFixed(1);
    e.ruler!.ariaValueText = e.time!.textContent;
    write("news", s.news);
  });

  useEffect(() => {
    const win = box.current!;
    if (win.closest(".well")) return;
    const key = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() !== "b" || e.metaKey || e.ctrlKey || (t !== document.body && !win.contains(t))) return;
      e.stopImmediatePropagation();
      if (e.type === "keydown" && !e.repeat) {
        stage.takeOver(true);
        stage.sim.hold(true);
      } else if (e.type === "keyup") {
        stage.sim.hold(false);
        stage.letGo();
      }
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
    };
  }, [stage]);

  const scrub = (x: number) => stage.sim.seek(x - WIN.x - X0);
  const ruler = useDrag(stage, { down: scrub, move: scrub });
  const before = { ...useDrag(stage, { down: () => stage.sim.hold(true), up: () => stage.sim.hold(false) }), ...keyPress(stage, () => stage.sim.hold(true), () => stage.sim.hold(false)) };

  return (
    <Win stage={stage} name="Monsoon drive" scene={3} box={box}>
      <p ref={at("news")} role="status" className="sr-only" />

      {/* Preview */}
      <div className="absolute bg-[#242424]" style={{ left: RAIL, top: BAR, width: MAIN - RAIL, height: TOOLS - BAR }}>
        <span aria-hidden className="flex h-[26px] items-center justify-center gap-[3px] text-[11px] text-[#a0a0a0]">16:9<Icon d={GLYPHS.down} size={11} /></span>
      </div>
      <div className="absolute overflow-hidden rounded-[4px]" style={{ left: VIEW.x, top: VIEW.y, width: VIEW.w, height: VIEW.h }}>
        <Film stage={stage} w={VIEW.w} h={VIEW.h} shot={() => stage.sim.shot()} className="left-0 top-0" />
        <div aria-hidden className="absolute inset-x-0 bottom-[20px] text-center text-[17px] font-semibold tracking-[-.01em] text-white [text-shadow:0_1px_3px_#000a,0_0_14px_#0006]">
          {SAYS.map((ws, j) => (
            <p key={j} ref={at(`say${j}`)} hidden={j > 0}>{ws.map((w, n) => <span key={n} ref={at(`w${j}.${n}`)}>{w.text}{n < ws.length - 1 ? " " : ""}</span>)}</p>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="absolute left-0 flex items-center bg-[#1a1a1a] pl-[16px] pr-[8px]" style={{ top: TOOLS, width: MAIN, height: RULER - TOOLS }}>
        <span className="text-[12px] tabular-nums"><span ref={at("time")}>0:00.0</span><span ref={at("length")} className="text-[#8f8f8f]" /></span>
        <button ref={at("play")} type="button" aria-label="Play" onClick={act((s) => (s.playing = !s.playing))} className={`${ICONIC} group/play absolute left-[313px]`}><Pause /></button>
        <button ref={at("hold")} type="button" aria-label="Hold to see it before" {...before} className={`ml-auto flex h-[26px] w-[72px] touch-none items-center justify-center gap-[6px] rounded-[7px] text-[12px] font-medium text-[#d6d6d6] transition-colors duration-100 hover:bg-white/8 aria-pressed:bg-white/14 ${FOCUS}`}>Before<Key>B</Key></button>
      </div>

      {/* Timeline */}
      <div className="absolute left-0 overflow-hidden bg-[#1a1a1a]" style={{ top: RULER, width: MAIN, height: WIN.h - RULER }}>
        <div aria-hidden className="absolute inset-x-0 top-0 h-[24px] bg-[#2e2e2e]" />
        {[[TOP, VID], [TOP + VID + GAP, VOX]].map(([y, h]) => <div key={y} aria-hidden className="absolute right-0 bg-[#222]" style={{ left: HEAD, top: y, height: h }} />)}
        <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: X0 }}>
          <svg className="absolute left-0 top-0 overflow-visible" width={1} height={24}><path stroke="#ffffff40" d={Array.from({ length: 21 }, (_, t) => `M${(t * PPS).toFixed(1)} 0v${t % 5 ? 4 : 8}`).join("")} /></svg>
          {[0, 5, 10, 15].map((n) => <span key={n} className="absolute top-[9px] whitespace-nowrap text-[10px] leading-none tabular-nums text-[#9a9a9a]" style={{ left: Math.round(n * PPS) + 4 }}>{n}s</span>)}
          <canvas ref={tape} className="absolute left-0 max-w-none" style={{ top: TOP, width: MAIN - X0, height: VID + GAP + VOX }} />
          {SHOTS.map((x, i) => <span key={x.name} ref={at(`shot${i}`)} className="absolute left-[6px] top-[46px] text-[10px] font-medium leading-[14px] [text-shadow:0_1px_3px_#000]">{x.name}</span>)}
          <div ref={at("less")} className="absolute left-0 grid place-items-center overflow-hidden rounded-[5px] text-[11.5px] text-[#a0a0a0] shadow-[inset_0_0_0_1px_#ffffff14]" style={{ top: TOP, height: VID + GAP + VOX, background: "repeating-linear-gradient(-45deg, #ffffff0a 0 1px, transparent 1px 7px)" }}>
            <span ref={at("lessText")} className="whitespace-nowrap rounded-[6px] bg-[#222] px-[8px] py-[3px] tabular-nums" />
          </div>
          <Playhead ref={at("playhead")} />
        </div>
        <div className="absolute" style={{ left: X0, top: 24 }}>
          {CUTS.map((x, i) => !x.kind && (
            <button
              key={i}
              ref={at(`pin${i}`)}
              type="button"
              aria-label={`Keep the pause after “${x.after.replace(/\W$/, "")}”`}
              onClick={act((s) => s.keep(i))}
              onPointerEnter={() => (stage.sim.hover = i)}
              onPointerLeave={() => (stage.sim.hover = -1)}
              onFocus={() => (stage.sim.hover = i)}
              onBlur={() => (stage.sim.hover = -1)}
              className="group/pin absolute -left-[10px] top-[-1px] grid size-[20px] place-items-center outline-none"
              style={{ visibility: "hidden" }}
            >
              <span className="size-[7px] rounded-full bg-[#ff6369] transition-[scale,background-color] duration-100 group-focus-visible/pin:shadow-[0_0_0_2px_#1a1a1a,0_0_0_4px_#8ab3fa] group-aria-pressed/pin:bg-transparent group-aria-pressed/pin:shadow-[inset_0_0_0_1.5px_#a0a0a0] group-data-[hover=true]/pin:scale-150" />
            </button>
          ))}
        </div>
        {([["Video", GLYPHS.video, TOP, VID], ["Voice", GLYPHS.mic, TOP + VID + GAP, VOX]] as const).map(([name, icon, y, h]) => (
          <div key={name} aria-hidden className="absolute left-0 flex items-center gap-[7px] bg-[#272727] pl-[12px] text-[11px] text-[#b4b4b4]" style={{ top: y, height: h, width: HEAD - 1 }}><Icon d={icon} size={12} />{name}</div>
        ))}
        <div
          ref={at("ruler")}
          role="slider"
          tabIndex={0}
          aria-label="Playhead"
          aria-valuemin={0}
          aria-valuemax={Math.round(LONG)}
          aria-valuenow={0}
          {...ruler}
          onKeyDown={(e) => {
            const by = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key];
            if (!by) return;
            e.preventDefault();
            e.stopPropagation();
            stage.takeOver();
            stage.sim.seek(stage.sim.xAt(stage.sim.t) + by * (e.shiftKey ? 10 : 1) * PPS);
          }}
          className="absolute right-0 top-0 h-[22px] cursor-ew-resize touch-none outline-none focus-visible:shadow-[inset_0_0_0_2px_#8ab3fa]"
          style={{ left: HEAD }}
        />
      </div>
      <span ref={at("tip")} aria-hidden className="pointer-events-none absolute left-0 z-10 whitespace-nowrap rounded-[7px] bg-[#363636] px-[9px] py-[4px] text-[11.5px] leading-none opacity-0 shadow-[0_6px_16px_-4px_#000c,inset_0_0_0_1px_#ffffff14]" style={{ top: RULER - 4 }} />

      <Chat name="Tighten" says="This drags. Can you tighten it?">
        <p ref={at("busy")} className="mt-[12px] text-[12px] text-[#a0a0a0]">Working…</p>
        <div ref={at("reply")}>
          <p className="mt-[12px] flex items-center gap-[2px] text-[12px] text-[#8f8f8f]">Worked for 14s<Icon d={GLYPHS.right} size={13} /></p>
          <p className="mt-[4px]">It’s mostly the pauses, so I’ve cut those.</p>
          <div className="mt-[9px] flex flex-col gap-[4px]">
            <Dial stage={stage} k={0} name="Pauses" note={String(COUNT[0])} use="Cut the pauses" at={at} />
            <div className="ml-[34px] flex rounded-[8px] bg-[#1c1c1c] p-[2px]">
              {PRESETS.map(([name], j) => (
                <button key={name} ref={at(`pre${j}`)} type="button" onClick={act((s) => { s.preset(j); s.cue?.("tick"); })} className={`h-[24px] flex-1 rounded-[6px] text-[11.5px] text-[#a0a0a0] transition-colors duration-100 hover:text-white aria-pressed:bg-[#323232] aria-pressed:text-white ${FOCUS}`}>{name}</button>
              ))}
            </div>
            <p ref={at("longest")} className="mb-[5px] ml-[34px] mt-[1px] pl-[10px] text-[11.5px] tabular-nums text-[#8f8f8f]" />
            {[1, 2].map((j) => (
              <div key={j} ref={at(`row${j}`)} className="group/row" {...pointing(stage, j)}>
                <button ref={at(`sw${j}`)} type="button" role="switch" aria-checked={false} aria-label={`Cut ${j === 1 ? "the ums" : "what was said twice"}`} onClick={act((s) => s.flip(j))} className={`flex h-[30px] w-full items-center gap-[4px] rounded-[8px] text-left text-[12px] ${FOCUS}`}>
                  <span className="grid size-[30px] shrink-0 place-items-center"><Tick /></span>
                  <span className="flex h-full flex-1 items-center rounded-[8px] bg-[#232323] px-[10px] transition-shadow duration-100 group-data-[solo=true]/row:shadow-[inset_0_0_0_1px_#ffffff2e]">
                    {ROWS[j]}<span className="ml-[6px] text-[#8f8f8f]">{COUNT[j]}</span>
                    <span ref={at(`val${j}`)} className="ml-auto tabular-nums text-[#b4b4b4] group-data-[on=false]/row:text-[#8f8f8f]" />
                  </span>
                </button>
              </div>
            ))}
          </div>
          <div className="mt-[12px] flex items-center justify-between pl-[2px]">
            <span className="tabular-nums"><span ref={at("total")} className="font-medium" /><span className="text-[#8f8f8f]">, was {LONG.toFixed(1)} s</span></span>
            <button ref={at("reset")} type="button" onClick={act((s) => s.reset())} className={`h-[28px] rounded-[7px] bg-[#2c2c2c] px-[11px] text-[12px] font-medium transition-colors duration-100 hover:bg-[#363636] active:bg-[#404040] disabled:opacity-40 disabled:hover:bg-[#2c2c2c] ${FOCUS}`}>Reset</button>
          </div>
        </div>
        <div className="mt-auto" />
        <Composer />
      </Chat>
    </Win>
  );
}

/* The script. */

const BAR_X = 660, BAR_W = 206, SLIDE = 197, UMS = 289;

export const tighten: Piece<TightenSim> = {
  id: "tighten",
  duration: 13.6,
  poster: 5.3,
  marks: [[0, "Nineteen seconds"], [1, "The pauses"], [4.3, "Tighter"], [7, "The ums"], [9.2, "Keep that one"]],
  tracks: [
    { label: "Taken out", read: (s) => s.saved() / LONG, show: (n) => `${(n * LONG).toFixed(1)} s` },
    { label: "Slider", read: (s) => s.tight.x, show: pct },
    { label: "Shown", read: (s) => s.open[0].x, show: pct },
  ],
  room: CARD,
  create: (v) => new TightenSim(v),
  demo(d, s) {
    const f = s.finger;
    d.at(0.01, () => {
      s.start();
      f.show(false);
      f.at(...onWin(560, 300));
    });
    d.at(1, () => s.land());
    /* A bit more. */
    d.at(3.1, () => {
      f.show(true);
      f.to(...onWin(BAR_X + BAR_W * PRESETS[1][1], SLIDE));
    });
    d.at(3.7, () => s.point(0));
    d.at(4.3, () => f.press(true));
    d.at(4.4, () => (s.gripped = 0));
    d.during(4.4, 6, (p) => {
      const x = 0.55 + 0.27 * p + 0.16 * Math.sin(p * Math.PI);
      s.set(0, x);
      f.at(...onWin(BAR_X + BAR_W * x, SLIDE));
    });
    d.at(6.05, () => {
      f.press(false);
      s.gripped = -1;
    });
    d.at(6.5, () => {
      s.point(-1);
      f.to(...onWin(BAR_X + 60, UMS));
    });
    d.at(7, () => s.point(1));
    d.at(7.5, () => f.press(true));
    d.at(7.58, () => s.flip(1));
    d.at(7.7, () => f.press(false));
    /* That one was meant. */
    d.at(8.4, () => {
      s.point(-1);
      s.hover = -1;
    });
    d.during(8.4, 9.5, () => f.to(...onWin(X0 + s.pin(HUSH), RULER + 33)));
    d.at(9.1, () => (s.hover = HUSH));
    d.at(9.5, () => f.press(true));
    d.at(9.58, () => {
      s.keep(HUSH);
      s.t = CUTS[HUSH].from - 0.9;
    });
    d.at(9.7, () => f.press(false));
    d.at(10.6, () => {
      s.hover = -1;
      f.show(false);
    });
  },
  View: TightenView,
};
