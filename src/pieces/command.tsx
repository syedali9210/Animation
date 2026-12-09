"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, norm } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { BAR, CARD, Chat, clock, Composer, Film, FOCUS, GLYPHS, HEAD, ICONIC, Key, MAIN, onWin, Pause, Playhead, RAIL, RULER, SOUND, TOOLS, useStills, useStrips, WARM, Win, WIN, type Look, type Shot } from "./cardkit";
import { click, Finger, Icon, pct, useDrag } from "./kit";

/*
 * One box to do things, find things, and ask for things. Whatever you're on, the editor's already
 * showing you. Return keeps it, and Escape puts it back.
 *
 * It opens over the chat, because that's the one part of an editor you aren't looking at.
 */

const VIEW = { x: 79, y: 64, w: 496, h: 279 };
const MENU = { x: 579, y: 46, w: 291, h: 346 };
const PPS = 18, X0 = HEAD + 4, LONG = 28;
/** How long a title's up for. */
const TITLE = 4;
const LANE = { text: 30, captions: 52, video: 74, music: 128 };

const CLIPS = [
  { name: "Road", scene: 3, secs: 5, also: ["drive", "car", "highway", "dawn"] },
  { name: "Rain", scene: 2, secs: 4, also: ["water", "window", "drops", "lights"] },
  { name: "Hills", scene: 1, secs: 7, also: ["mountains", "forest", "trees", "fog", "sunrise"] },
  { name: "Coast", scene: 0, secs: 6, also: ["sea", "beach", "water", "waves", "sunset"] },
  { name: "Stars", scene: 4, secs: 6, also: ["night", "sky", "tent", "camping"] },
].map((c, i, all) => ({ ...c, from: all.slice(0, i).reduce((n, x) => n + x.secs, 0) }));
const LINES = [
  { text: "We left at five in the morning", from: 0.6, to: 3.6 },
  { text: "Then it started to rain", from: 5.4, to: 7.9 },
  { text: "By seven, the sun was up", from: 9.8, to: 13 },
  { text: "So we stopped for a swim", from: 16.6, to: 19.6 },
  { text: "And slept under the stars", from: 22.6, to: 26.4 },
];
const clipAt = (t: number) => CLIPS.findLast((c) => t >= c.from)!;
const still = (t: number): Shot => ({ scene: clipAt(t).scene, when: 1.4 + t - clipAt(t).from });
/** A frame of everything you could find. */
const STILLS = [...CLIPS, ...LINES].map((x) => still(x.from));

const MONO: Look = { exposure: -0.04, temp: 0, contrast: 0.2, sat: -1, fade: 0, grain: 0.03, vig: 0.3, shadow: [0, 0, 0], high: [0, 0, 0] };

interface Deed { id: string; name: string; off: string; did: string; undid: string; icon: string; also: string[]; key?: string }
const DEEDS: Deed[] = [
  { id: "captions", name: "Add captions", off: "Remove the captions", did: "Captions added", undid: "Captions removed", icon: GLYPHS.captions, also: ["subtitles", "words"] },
  { id: "title", name: "Add a title", off: "Remove the title", did: "Title added", undid: "Title removed", icon: GLYPHS.type, also: ["text", "heading"] },
  { id: "music", name: "Add music", off: "Remove the music", did: "Music added", undid: "Music removed", icon: GLYPHS.music, also: ["song", "sound", "audio"] },
  { id: "split", name: "Split here", off: "Join it back up", did: "Split", undid: "Joined up", icon: GLYPHS.split, also: ["cut", "blade", "razor"], key: "⌘B" },
  { id: "mono", name: "Make it black and white", off: "Put the color back", did: "Black and white", undid: "Color’s back", icon: GLYPHS.effects, also: ["grey", "gray", "look", "grade"] },
  { id: "warm", name: "Warm it up", off: "Cool it down", did: "Warmed up", undid: "Cooled down", icon: GLYPHS.drop, also: ["orange", "look", "grade", "color"] },
];
const GROUPS = { do: "Do", find: "In this video", ask: "Or ask for it" };

interface Row { id: string; kind: keyof typeof GROUPS; name: string; icon: string; score: number; hits: readonly number[]; note?: string; /** Where in the video it is, and which picture that is. */ t?: number; pic?: number }

/** What you typed, in what there is: how good a match, and which letters. The start of a word beats the middle of one. */
function find(q: string, name: string, also: readonly string[], loosely = false) {
  const t = name.toLowerCase(), at = t.indexOf(q);
  if (at >= 0) {
    const score = at === 0 ? 100 : /\w/.test(t[at - 1]) ? 60 : 80;
    if (score > 60 || loosely) return { score, hits: Array.from(q, (_, i) => at + i) };
  }
  const word = also.find((a) => a.startsWith(q));
  if (word) return { score: 50, hits: [], word };
  if (!loosely) return null;
  const hits: number[] = [];
  for (const c of q.replaceAll(" ", "")) {
    const i = t.indexOf(c, hits.length ? hits.at(-1)! + 1 : 0);
    if (i < 0) return null;
    hits.push(i);
  }
  const loose = hits.at(-1)! - hits[0] + 1 - hits.length;
  return q.length > 1 && loose < 5 ? { score: 40 - loose, hits } : null;
}

interface Toast { text: string; undo: () => void; left: number }

export class CommandSim implements Sim {
  finger = new Finger(...onWin(640, 250));
  cue?: (name: string, p?: number) => void;

  /* The menu. */
  open = false;
  up = new Spring(0);
  keys = new Spring(0);
  query = "";
  rows: Row[] = [];
  sel = 0;
  /** For whoever's drawing the list, so they only draw it if it's changed. */
  version = 0;
  /** You've chosen a row, instead of just being on one. */
  private chose = false;
  private dwell = 0;

  /* What's been done, what's being tried, and how much of each there is. */
  on: Record<string, boolean> = {};
  trying = "";
  much = Object.fromEntries(DEEDS.map((d) => [d.id, new Spring(0)])) as Record<string, Spring>;
  title = "Monsoon drive";
  /** They go wherever you were. */
  titleAt = 0;
  splitAt = 0;
  asked = "";
  chat = new Spring(0);
  toast: Toast | null = null;
  said: Toast = { text: "", undo: () => {}, left: 0 };
  toasted = new Spring(0);
  hover = false;

  /* Where you are. */
  t = 1.2;
  playing = true;
  /** Where you were before you went looking. */
  private was = 1.2;
  peeking = "";
  private quiet = 99;

  constructor(private v: Values) {
    this.look();
  }

  get busy() {
    return this.quiet < 10 && (this.open || !!this.toast);
  }
  cancel() {
    this.finger.show(false);
    this.finger.press(false);
    this.keys.target = 0;
  }
  start() {
    this.open = this.chose = this.hover = false;
    this.query = this.trying = this.asked = this.peeking = "";
    this.on = {};
    this.title = "Monsoon drive";
    this.toast = null;
    this.playing = true;
    this.t = this.was = 1.2;
    this.sel = 0;
    this.look();
  }

  /** What you'd be calling it, if that's what you're doing. */
  get naming() {
    return /^(?:add (?:a )?)?title:?\s+(\S.*)$/i.exec(this.query.trim())?.[1];
  }
  private look() {
    const q = this.query.trim().toLowerCase(), { naming } = this;
    const deeds = DEEDS.flatMap((d): Row[] => {
      const name = this.on[d.id] ? d.off : d.name;
      if (naming) return d.id === "title" ? [{ id: "title", kind: "do", name: `Add a title: “${naming}”`, icon: d.icon, score: 200, hits: [] }] : [];
      const m = q ? find(q, name, d.also, true) : { score: 0, hits: [] };
      return m ? [{ id: d.id, kind: "do", name, icon: d.icon, note: d.key, ...m }] : [];
    });
    const found: Row[] = [];
    if (q.length > 1 && !naming) {
      CLIPS.forEach((c, i) => {
        const m = find(q, c.name, c.also);
        if (m) found.push({ id: `clip${i}`, kind: "find", name: m.hits.length ? c.name : `${c.name}, ${m.word}`, icon: "", t: c.from, pic: i, ...m });
      });
      LINES.forEach((l, i) => {
        const m = find(q, l.text, []);
        if (m) found.push({ id: `line${i}`, kind: "find", name: `“${l.text}”`, icon: "", t: l.from, pic: CLIPS.length + i, score: m.score - 5, hits: m.hits.map((h) => h + 1) });
      });
    }
    const time = /^(?:go (?:to )?)?(?:(\d):)?(\d{1,2}(?:\.\d)?)\s*s?$/.exec(q), to = time ? +(time[1] ?? 0) * 60 + +time[2] : NaN;
    if (to < LONG) found.push({ id: "go", kind: "find", name: `Go to ${clock(to)}`, icon: "", t: to, score: 200, hits: [] });
    const best = (rows: Row[]) => Math.max(0, ...rows.map((r) => r.score));
    [deeds, found].forEach((rows) => rows.sort((a, b) => b.score - a.score || (a.t ?? 0) - (b.t ?? 0)));
    this.rows = best(found) > best(deeds) ? [...found, ...deeds] : [...deeds, ...found];
    // It can't be nothing. The Director will have a go at anything.
    if (q && !naming) this.rows.push({ id: "ask", kind: "ask", name: this.query.trim(), icon: GLYPHS.spark, score: 0, hits: [] });
    this.sel = clamp(this.sel, 0, Math.max(0, this.rows.length - 1));
    this.version++;
  }

  show() {
    this.quiet = 0;
    if (this.open) return;
    this.open = true;
    this.was = this.t;
    this.query = "";
    this.sel = 0;
    this.chose = false;
    this.toast = null;
    this.look();
    this.cue?.("open");
  }
  /** Shut it, and put back whatever it was only showing you. */
  hide() {
    if (!this.open) return;
    this.open = false;
    if (this.peeking) this.t = this.was;
    this.peeking = this.trying = "";
    this.quiet = 0;
    this.cue?.("shut");
  }
  type(text: string) {
    this.quiet = 0;
    if (text === this.query) return;
    this.query = text;
    this.sel = 0;
    this.chose = !!text.trim();
    this.dwell = 0;
    this.look();
  }
  to(i: number) {
    this.quiet = 0;
    if (i === this.sel && this.chose) return;
    this.sel = i;
    this.chose = true;
    this.dwell = 0;
    this.version++;
  }
  move(by: number) {
    const n = this.rows.length;
    if (n) this.to((this.sel + by + n) % n);
  }

  run(i = this.sel) {
    const r = this.rows[i];
    this.quiet = 0;
    if (!r) return;
    if (r.kind === "ask") {
      this.asked = r.name;
      this.cue?.("send");
    } else if (r.kind === "find") {
      if (this.peeking !== r.id) this.t = r.t!;
      this.cue?.("go");
    } else this.make(r.id);
    this.open = false;
    this.peeking = this.trying = "";
  }
  /** Do it, or undo it. */
  make(id: string) {
    const d = DEEDS.find((x) => x.id === id)!, had = { on: { ...this.on }, title: this.title }, { naming } = this;
    this.on = { ...had.on, [id]: !!(id === "title" && naming) || !had.on[id] };
    if (id === "title") this.title = naming ?? "Monsoon drive";
    if (id === "title" && !had.on.title) this.titleAt = this.t;
    if (id === "split") this.splitAt = this.t;
    // It can't be both.
    if (id === "mono" && this.on.mono) this.on.warm = false;
    if (id === "warm" && this.on.warm) this.on.mono = false;
    this.toast = this.said = { text: this.on[id] ? d.did : d.undid, left: 5, undo: () => Object.assign(this, had) };
    this.cue?.(id === "split" ? "snip" : this.on[id] ? "on" : "off");
    this.look();
  }
  undo() {
    this.quiet = 0;
    if (!this.toast) return;
    this.toast.undo();
    this.toast = null;
    this.look();
    this.cue?.("undo");
  }
  seek(t: number) {
    this.quiet = 0;
    this.t = clamp(t, 0, LONG - 0.05);
    this.playing = false;
  }

  shot(): Shot {
    const warm = clamp(this.much.warm.x, 0, 1), mono = clamp(this.much.mono.x, 0, 1), both = warm + mono > 0.002;
    const mix = (k: "exposure" | "temp" | "contrast" | "sat" | "fade" | "grain" | "vig") => WARM[k] * warm + MONO[k] * mono;
    return {
      ...still(this.t),
      amount: both ? 1 : 0,
      look: { exposure: mix("exposure"), temp: mix("temp"), contrast: mix("contrast"), sat: mix("sat"), fade: mix("fade"), grain: mix("grain"), vig: mix("vig"), shadow: WARM.shadow.map((n) => n * warm), high: WARM.high.map((n) => n * warm) },
    };
  }

  step(dt: number) {
    const { response, damping, wait } = this.v;
    this.quiet += dt;
    this.finger.step(dt);
    this.keys.step(dt, 0.1, 1);
    this.up.target = +this.open;
    // You open it all day, so it's simply there. Only putting it away moves.
    if (this.open && !this.v.enter) this.up.jump(1);
    else this.up.step(dt, response, this.open ? damping : 1);

    /* Whatever you're on, you can see. */
    this.dwell += dt;
    const row = this.open && this.chose ? this.rows[this.sel] : undefined;
    if (!row || this.dwell >= wait) {
      this.trying = row?.kind === "do" ? row.id : "";
      if (this.trying === "title" && !this.on.title) this.titleAt = this.was;
      const peek = row?.t !== undefined ? row.id : "";
      if (this.open && peek !== this.peeking) {
        this.peeking = peek;
        this.t = peek ? row!.t! : this.was;
      }
    }
    for (const d of DEEDS) {
      const s = this.much[d.id], yes = this.trying === d.id ? !this.on[d.id] || !!this.naming : !!this.on[d.id] && !(this.trying && (d.id === "mono" || d.id === "warm") && (this.trying === "mono" || this.trying === "warm"));
      s.target = +yes;
      s.step(dt, 0.24, 1);
    }
    if (this.playing && (!this.open || this.peeking) && !motion.reduced) this.t = this.t + dt > LONG - 0.02 ? 0 : this.t + dt;
    this.chat.target = this.asked ? 1 : 0;
    this.chat.step(dt, 0.34, 1);
    if (this.toast && !this.hover && (this.toast.left -= dt) <= 0) this.toast = null;
    this.toasted.target = this.toast ? 1 : 0;
    this.toasted.step(dt, 0.28, 1);
  }
}

/** A name, with the letters you typed picked out. */
const Found = ({ name, hits }: { name: string; hits: readonly number[] }) =>
  !hits.length ? name : <>{name.slice(0, hits[0])}{hits.map((h, i) => <Fragment key={h}><b className="font-semibold text-white">{name[h]}</b>{name.slice(h + 1, hits[i + 1] ?? name.length)}</Fragment>)}</>;

function CommandView({ stage }: { stage: Stage<CommandSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const box = useRef<HTMLDivElement>(null);
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  const act = (fn: (s: CommandSim) => void) => click(stage, () => fn(stage.sim));
  const strips = useStrips(), stills = useStills(STILLS);
  const was = useRef({ version: -1, open: false });
  // The list's only drawn again when it's a different list.
  const [, redraw] = useState(0);
  const input = () => el.current.input as HTMLInputElement;
  /** Before it's even been drawn, so the first letter you type goes in. */
  const ready = () => {
    if (!stage.sim.open) return;
    el.current.menu!.inert = false;
    el.current.menu!.style.visibility = "";
    input().value = "";
    input().focus({ preventScroll: true });
  };
  const { sim } = stage;

  useFrame(stage, () => {
    const s = stage.sim, e = el.current, w = was.current;
    const write = (name: string, text: string) => {
      if (e[name]!.textContent !== text) e[name]!.textContent = text;
    };
    if (w.version !== s.version) {
      w.version = s.version;
      redraw(s.version);
    }

    /* The menu. */
    const up = clamp(s.up.x, 0, 1.2), m = e.menu!;
    m.style.opacity = norm(up, 0, 0.7).toFixed(3);
    m.style.transform = motion.reduced ? "" : `scale(${(0.96 + 0.04 * up).toFixed(4)})`;
    m.style.visibility = s.open || up > 0.01 ? "" : "hidden";
    m.inert = !s.open;
    e.catch!.style.pointerEvents = s.open ? "auto" : "none";
    e.dim!.style.opacity = (0.5 * clamp(up, 0, 1)).toFixed(3);
    e.trigger!.dataset.on = String(s.open || s.keys.x > 0.4);
    e.trigger!.ariaExpanded = String(s.open);
    const field = input();
    if (field.value !== s.query) field.value = s.query;
    field.setAttribute("aria-activedescendant", s.rows[s.sel] ? `cmd-${s.rows[s.sel].id}` : "");

    /* What it's doing to the video. */
    const line = LINES.find((l) => s.t >= l.from && s.t < l.to);
    write("caption", line ? line.text : "");
    e.caption!.style.opacity = line ? clamp(s.much.captions.x, 0, 1).toFixed(3) : "0";
    write("title", s.trying === "title" ? (s.naming ?? "Monsoon drive") : s.title);
    e.title!.style.opacity = (clamp(s.much.title.x, 0, 1) * norm(s.t, s.titleAt - 0.01, s.titleAt) * norm(s.t, s.titleAt + TITLE, s.titleAt + TITLE - 0.3)).toFixed(3);
    e.titleClip!.style.transform = `translateX(${(Math.min(s.titleAt, LONG - TITLE) * PPS).toFixed(2)}px)`;
    for (const d of ["captions", "title", "music"]) {
      const p = clamp(s.much[d].x, 0, 1), lane = e[`lane-${d}`]!;
      lane.style.opacity = p.toFixed(3);
      if (d === "music") lane.style.clipPath = `inset(0 ${((1 - p) * 60).toFixed(1)}% 0 0)`;
      lane.dataset.trying = String(s.trying === d);
    }
    write("titleClip", e.title!.textContent!);
    const cut = s.trying === "split" && !s.on.split ? s.t : s.splitAt, gap = clamp(s.much.split.x, 0, 1);
    e.cut!.style.transform = `translateX(${(cut * PPS - 2.5).toFixed(2)}px) scaleX(${gap.toFixed(3)})`;
    e.cut!.style.opacity = gap > 0.01 ? "1" : "0";

    /* Having done it. */
    const toast = clamp(s.toasted.x, 0, 1);
    e.toast!.style.opacity = toast.toFixed(3);
    e.toast!.style.transform = `translate(-50%, ${motion.reduced ? 0 : ((1 - toast) * 8).toFixed(2)}px)`;
    e.toast!.inert = !s.toast;
    write("toastText", s.said.text);
    const asked = clamp(s.chat.x, 0, 1);
    write("asked", s.asked || e.asked!.textContent!);
    e.ask!.style.opacity = asked.toFixed(3);
    e.ask!.style.transform = motion.reduced ? "" : `translateY(${((1 - asked) * 8).toFixed(2)}px)`;

    write("time", clock(s.t));
    e.play!.dataset.on = String(s.playing && (!s.open || !!s.peeking));
    e.play!.ariaLabel = s.playing ? "Pause" : "Play";
    e.playhead!.style.transform = `translateX(${(s.t * PPS).toFixed(2)}px)`;
    e.ruler!.ariaValueNow = s.t.toFixed(1);
    e.ruler!.ariaValueText = clock(s.t);

    if (stage.mode === "live") {
      if (s.open && !w.open && document.activeElement !== field) field.focus({ preventScroll: true });
      if (!s.open && w.open && (m.contains(document.activeElement) || document.activeElement === document.body)) e.trigger!.focus({ preventScroll: true });
      write("news", s.open ? `${s.rows.length} ${s.rows.length === 1 ? "result" : "results"}` : (s.toast?.text ?? ""));
    }
    w.open = s.open;
  });

  /* Keep whatever you're on in view. */
  useEffect(() => {
    const list = el.current.list!, row = list.querySelector<HTMLElement>("[aria-selected=true]");
    if (row) list.scrollTop = clamp(list.scrollTop, row.offsetTop + row.offsetHeight - list.clientHeight + 6, Math.max(0, row.offsetTop - 30));
  });

  /* The real keys. On the wall it's only a picture, so it leaves them alone. */
  useEffect(() => {
    if (box.current!.closest(".well")) return;
    const down = (e: KeyboardEvent) => {
      const s = stage.sim, k = e.key.toLowerCase();
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      const does = { k: () => (s.open ? s.hide() : s.show()), b: () => s.make("split"), z: s.toast && !s.open ? () => s.undo() : undefined }[k];
      if (!does) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      stage.takeOver();
      does();
      if (k === "k") {
        stage.sim.keys.target = 1;
        ready();
      }
    };
    // Let go of ⌘ and you never hear about the K.
    const up = () => void (stage.sim.keys.target = 0);
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [stage]);

  const scrub = (x: number) => stage.sim.seek((x - WIN.x - X0) / PPS);
  const ruler = useDrag(stage, { down: scrub, move: scrub });

  return (
    <Win stage={stage} name="Monsoon drive" scene={3} box={box}>
      <p ref={at("news")} role="status" className="sr-only" />

      {/* Preview */}
      <div className="absolute bg-[#242424]" style={{ left: RAIL, top: BAR, width: MAIN - RAIL, height: TOOLS - BAR }}>
        <span aria-hidden className="flex h-[26px] items-center justify-center gap-[3px] text-[11px] text-[#a0a0a0]">16:9<Icon d={GLYPHS.down} size={11} /></span>
      </div>
      <div className="absolute overflow-hidden rounded-[4px] text-center font-semibold text-white" style={{ left: VIEW.x, top: VIEW.y, width: VIEW.w, height: VIEW.h }}>
        <Film stage={stage} w={VIEW.w} h={VIEW.h} shot={() => stage.sim.shot()} className="left-0 top-0" />
        <p ref={at("title")} aria-hidden className="absolute inset-x-[20px] top-1/2 -translate-y-1/2 text-balance text-[42px] leading-[1.1] tracking-[-.03em] [text-shadow:0_2px_18px_#0008]" />
        <p ref={at("caption")} aria-hidden className="absolute inset-x-0 bottom-[20px] text-[17px] tracking-[-.01em] [text-shadow:0_1px_3px_#000a,0_0_14px_#0006]" />
      </div>

      {/* Toolbar */}
      <div className="absolute left-0 flex items-center bg-[#1a1a1a] pl-[16px] pr-[8px]" style={{ top: TOOLS, width: MAIN, height: RULER - TOOLS }}>
        <span className="text-[12px] tabular-nums"><span ref={at("time")}>0:00.0</span><span className="text-[#8f8f8f]"> / {clock(LONG)}</span></span>
        <button ref={at("play")} type="button" aria-label="Play" onClick={act((s) => (s.playing = !s.playing))} className={`${ICONIC} group/play absolute left-[313px]`}><Pause /></button>
      </div>

      {/* Timeline */}
      <div className="absolute left-0 overflow-hidden bg-[#1a1a1a]" style={{ top: RULER, width: MAIN, height: WIN.h - RULER }}>
        <div aria-hidden className="absolute inset-x-0 top-0 h-[24px] bg-[#2e2e2e]" />
        {([["Text", GLYPHS.type, LANE.text, 18], ["Captions", GLYPHS.captions, LANE.captions, 18], ["Video", GLYPHS.video, LANE.video, 50], ["Music", GLYPHS.music, LANE.music, 28]] as const).map(([name, icon, y, h]) => (
          <Fragment key={name}>
            <div aria-hidden className="absolute right-0 bg-[#222]" style={{ left: HEAD, top: y, height: h }} />
            <div aria-hidden className="absolute left-0 flex items-center gap-[6px] bg-[#272727] pl-[10px] text-[10.5px] text-[#b4b4b4]" style={{ top: y, height: h, width: HEAD - 1 }}><Icon d={icon} size={11} />{name}</div>
          </Fragment>
        ))}
        <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: X0 }}>
          <svg className="absolute left-0 top-0 overflow-visible" width={1} height={24}><path stroke="#ffffff40" d={Array.from({ length: 30 }, (_, t) => `M${t * PPS} 0v${t % 5 ? 4 : 8}`).join("")} /></svg>
          {Array.from({ length: 6 }, (_, n) => <span key={n} className="absolute top-[9px] whitespace-nowrap text-[10px] leading-none tabular-nums text-[#9a9a9a]" style={{ left: n * 5 * PPS + 4 }}>{n * 5}s</span>)}
          {/* Anything it's only showing you has a dotted edge. */}
          <div ref={at("lane-title")} className="group/lane absolute left-0" style={{ top: LANE.text, width: LONG * PPS, height: 18 }}>
            <span ref={at("titleClip")} className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap rounded-[4px] bg-[#47408e] px-[6px] text-[10px] font-medium leading-[18px] outline-dashed -outline-offset-1 outline-1 outline-transparent group-data-[trying=true]/lane:bg-[#47408e80] group-data-[trying=true]/lane:outline-[#a9a2f5]" style={{ width: TITLE * PPS }} />
          </div>
          <div ref={at("lane-captions")} className="group/lane absolute left-0" style={{ top: LANE.captions, width: LONG * PPS, height: 18 }}>
            {LINES.map((l) => <span key={l.text} className="absolute inset-y-0 overflow-hidden text-ellipsis whitespace-nowrap rounded-[4px] bg-[#8a6420] px-[6px] text-[10px] font-medium leading-[18px] outline-dashed -outline-offset-1 outline-1 outline-transparent group-data-[trying=true]/lane:bg-[#8a642080] group-data-[trying=true]/lane:outline-[#f0c878]" style={{ left: l.from * PPS, width: (l.to - l.from) * PPS }}>{l.text}</span>)}
          </div>
          {CLIPS.map((c) => (
            <div key={c.name} className="absolute overflow-hidden rounded-[5px] bg-[#333]" style={{ left: c.from * PPS, top: LANE.video, width: c.secs * PPS - 1.5, height: 50, background: strips[c.scene] && `${strips[c.scene]} 0 0 / auto 100%` }}>
              <span className="absolute inset-0 bg-[linear-gradient(#000000a8,transparent_24px)] pl-[6px] pt-[3px] text-[10px] font-medium leading-[14px]">{c.name}</span>
            </div>
          ))}
          <span ref={at("cut")} className="absolute left-0 w-[5px] bg-[#222] opacity-0" style={{ top: LANE.video, height: 50 }} />
          <div ref={at("lane-music")} className="group/lane absolute left-0" style={{ top: LANE.music, width: LONG * PPS - 1.5, height: 28 }}>
            <span className="absolute inset-0 rounded-[5px] bg-[#1d4739] bg-center outline-dashed -outline-offset-1 outline-1 outline-transparent group-data-[trying=true]/lane:bg-[#1d473980] group-data-[trying=true]/lane:outline-[#65caaa]" style={{ backgroundImage: SOUND }} />
          </div>
          <Playhead ref={at("playhead")} />
        </div>
        <div
          ref={at("ruler")}
          role="slider"
          tabIndex={0}
          aria-label="Playhead"
          aria-valuemin={0}
          aria-valuemax={LONG}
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

      <Chat name="Monsoon drive" says="Put these in order, morning to night.">
        <p className="mt-[12px] flex items-center gap-[2px] text-[12px] text-[#8f8f8f]">Worked for 6s<Icon d={GLYPHS.right} size={13} /></p>
        <p className="mt-[4px]">Done. It starts on the road and ends under the stars.</p>
        <div ref={at("ask")} className="mt-[16px] flex flex-col opacity-0">
          <p ref={at("asked")} className="w-fit max-w-[222px] self-end rounded-[14px] bg-[#2b2b2b] px-[12px] py-[8px] text-[12.5px] [overflow-wrap:anywhere]" />
          <p className="mt-[12px] text-[12px] text-[#a0a0a0]">Working…</p>
        </div>
        <div className="mt-auto" />
        <Composer />
      </Chat>

      {/* What you've just done. */}
      <div
        ref={at("toast")}
        onPointerEnter={() => void (stage.sim.hover = true)}
        onPointerLeave={() => void (stage.sim.hover = false)}
        className="absolute z-[5] flex h-[38px] items-center gap-[10px] whitespace-nowrap rounded-[11px] bg-[#2c2c2c] pl-[14px] pr-[5px] text-[12.5px] opacity-0 shadow-[0_14px_30px_-10px_#000,inset_0_0_0_1px_#ffffff1a]"
        style={{ left: VIEW.x + VIEW.w / 2, top: TOOLS - 50 }}
      >
        <span ref={at("toastText")} />
        <button type="button" aria-keyshortcuts="Meta+Z Control+Z" onClick={act((s) => s.undo())} className={`flex h-[28px] items-center gap-[6px] rounded-[7px] bg-white/10 px-[10px] text-[12px] font-medium transition-colors duration-100 hover:bg-white/16 ${FOCUS}`}>Undo<Key>⌘Z</Key></button>
      </div>

      {/* The menu. */}
      <div ref={at("dim")} aria-hidden className="pointer-events-none absolute bottom-0 right-0 bg-black opacity-0" style={{ left: MAIN, top: BAR }} />
      <div ref={at("catch")} aria-hidden className="pointer-events-none absolute inset-0 z-[6]" onClick={act((s) => s.hide())} />
      <button
        ref={at("trigger")}
        type="button"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        aria-label="Open the command menu"
        onClick={click(stage, () => {
          stage.sim.show();
          ready();
        })}
        className={`absolute top-[6px] z-[7] flex h-[26px] items-center gap-[6px] rounded-[8px] px-[8px] text-[#a0a0a0] transition-colors duration-100 hover:bg-white/8 hover:text-white data-[on=true]:bg-white/14 data-[on=true]:text-white ${FOCUS}`}
        style={{ left: 668 }}
      >
        <Icon d={GLYPHS.search} size={14} /><kbd className="font-sans text-[11px] font-medium">⌘K</kbd>
      </button>
      <div
        ref={at("menu")}
        role="dialog"
        aria-label="Command menu"
        className="absolute z-[8] flex origin-top-right flex-col overflow-hidden rounded-[14px] bg-[#1e1e1e] shadow-[0_30px_60px_-12px_#000,0_10px_24px_-8px_#000b,inset_0_0_0_1px_#ffffff1f]"
        style={{ left: MENU.x, top: MENU.y, width: MENU.w, height: MENU.h, visibility: "hidden" }}
      >
        <label className="flex h-[44px] shrink-0 items-center gap-[10px] pl-[14px] pr-[12px] shadow-[0_1px_#ffffff14]">
          <Icon d={GLYPHS.search} size={15} className="text-[#8f8f8f]" />
          <input
            ref={at("input")}
            type="text"
            role="combobox"
            aria-label="Do, find or ask"
            aria-expanded
            aria-controls="cmd-list"
            aria-autocomplete="list"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={60}
            defaultValue=""
            placeholder="Do, find or ask…"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-white caret-[#8ab3fa] outline-none placeholder:text-[#8f8f8f]"
            onChange={(e) => {
              stage.takeOver();
              stage.sim.type(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              const s = stage.sim;
              e.stopPropagation();
              if (e.nativeEvent.isComposing) return;
              const does = { ArrowDown: () => s.move(1), ArrowUp: () => s.move(-1), Enter: () => !e.repeat && s.run(), Escape: () => s.hide() }[e.key];
              if (!does) return;
              e.preventDefault();
              stage.takeOver();
              does();
            }}
          />
        </label>
        <ul ref={at("list")} id="cmd-list" role="listbox" aria-label="Results" className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-[6px]">
          {sim.rows.map((r, i) => (
            <Fragment key={r.id}>
              {sim.query.trim() && r.kind !== sim.rows[i - 1]?.kind && <li role="presentation" className="px-[8px] pb-[4px] pt-[6px] text-[11px] text-[#8f8f8f]">{GROUPS[r.kind]}</li>}
              <li
                id={`cmd-${r.id}`}
                role="option"
                aria-selected={i === sim.sel}
                onPointerMove={(e) => {
                  // Only if it's the mouse that moved. If it's the list, that doesn't count.
                  if (!e.movementX && !e.movementY) return;
                  stage.takeOver();
                  stage.sim.to(i);
                }}
                onClick={act((s) => s.run(i))}
                className={`flex cursor-pointer items-center gap-[10px] rounded-[8px] px-[8px] text-[13px] text-[#d0d0d0] aria-selected:bg-[#313131] aria-selected:text-white ${r.pic === undefined ? "h-[34px]" : "h-[42px]"}`}
              >
                {r.pic !== undefined ? <span aria-hidden className="h-[28px] w-[50px] shrink-0 rounded-[5px] bg-[#333] bg-cover" style={{ backgroundImage: stills[r.pic] }} /> : <Icon d={r.kind === "find" ? GLYPHS.next : r.icon} size={15} className="shrink-0 text-[#a0a0a0]" />}
                <span className="min-w-0 flex-1 truncate"><Found name={r.name} hits={r.hits} /></span>
                {r.t !== undefined && r.pic !== undefined ? <span className="text-[12px] tabular-nums text-[#a0a0a0]">{clock(r.t).slice(0, -2)}</span> : r.note && <Key>{r.note}</Key>}
              </li>
            </Fragment>
          ))}
        </ul>
        <p aria-hidden className="flex h-[34px] shrink-0 items-center gap-[14px] px-[14px] text-[11px] text-[#8f8f8f] shadow-[0_-1px_#ffffff14] [&_kbd]:pr-[4px] [&_kbd]:text-[#d0d0d0]">
          <span><Key>↑↓</Key>See it</span><span><Key>↵</Key>Keep it</span><span className="ml-auto"><Key>esc</Key>Put it back</span>
        </p>
      </div>
    </Win>
  );
}

export const command: Piece<CommandSim> = {
  id: "command",
  duration: 17.4,
  poster: 3.1,
  marks: [[0.8, "⌘K"], [1.7, "See what it’d do"], [4.4, "Find a shot"], [6.9, "Go there"], [8, "Type a title"], [10.9, "Keep it"], [12.2, "Ask for anything"]],
  tracks: [
    { label: "Menu", read: (s) => s.up.x, show: pct },
    { label: "Title", read: (s) => s.much.title.x, show: pct },
    { label: "Where you are", read: (s) => s.t / LONG, show: (n) => clock(n * LONG) },
  ],
  room: CARD,
  create: (v) => new CommandSim(v),
  demo(d, s) {
    const press = (t: number) => {
      d.at(t, () => (s.keys.target = 1));
      d.at(t + 0.08, () => s.show());
      d.at(t + 0.4, () => (s.keys.target = 0));
    };
    const type = (t: number, text: string, gap = 0.1) => [...text].forEach((_, i) => d.at(t + i * gap, () => s.type(text.slice(0, i + 1))));
    d.at(0.01, () => s.start());
    press(0.8);
    for (const t of [1.7, 2.35, 3.2, 3.8]) d.at(t, () => s.move(1));
    type(4.5, "sun", 0.16);
    for (const t of [5.6, 6.3]) d.at(t, () => s.move(1));
    d.at(6.9, () => s.run());
    press(8);
    type(8.7, "title Day two", 0.12);
    d.at(10.9, () => s.run());
    press(12.4);
    type(13.1, "make a 15 second version", 0.075);
    d.at(15.3, () => s.run());
  },
  View: CommandView,
};
