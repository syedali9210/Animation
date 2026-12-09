"use client";
import { useEffect, useRef } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, easeOut, norm } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { BAR, CARD, Chat, clock, Composer, Dial, Film, FOCUS, GLYPHS, HEAD, ICONIC, Key, MAIN, onWin, Pause, PLAIN, Playhead, RAIL, RULER, SOUND, Thumbs, TOOLS, useStills, Win, WIN, type Dials, type Look, type Shot } from "./cardkit";
import { Later } from "./claykit";
import { click, Finger, Icon, keyPress, pct, useDrag } from "./kit";

/*
 * Make it look like this. A look is never one thing, so the Director hands you the five it's made
 * of, and you keep the ones you meant.
 */

const VIEW = { x: 79, y: 64, w: 496, h: 279 };
const PPS = 18, X0 = HEAD + 4;

const CLIPS = [
  { name: "Road", scene: 3, secs: 5 },
  { name: "Rain", scene: 2, secs: 4 },
  { name: "Hills", scene: 1, secs: 7 },
  { name: "Coast", scene: 0, secs: 6 },
  { name: "Stars", scene: 4, secs: 6 },
];
/** The one being graded, and when each of them starts. */
const MINE = 2;
const FROM = CLIPS.map((_, i) => CLIPS.slice(0, i).reduce((n, c) => n + c.secs, 0));
const LONG = 28;

const ROWS = ["Color", "Contrast", "Faded blacks", "Grain", "Vignette"];

/** Three references: the picture, the color in it, and how much of each part it has. */
interface Reference { name: string; scene: number; when: number; hue: number[]; parts: number[] }
const REFS: Reference[] = [
  { name: "Last light", scene: 0, when: 5, hue: [0.72, 0.34, -0.34, 0.07, -0.005, 0.06, 0.03, -0.16, -0.24], parts: [0.85, 0.55, 0, 0.08, 0.35] },
  { name: "Cold open", scene: 4, when: 3, hue: [-0.95, -0.3, -0.35, -0.02, 0.012, 0.05, -0.12, -0.03, 0.04], parts: [0.9, 0.35, 0.3, 0.2, 0.7] },
  { name: "Old film", scene: 3, when: 2, hue: [0.5, -0.3, -0.12, 0.02, 0.035, 0.05, 0.02, -0.02, -0.13], parts: [0.75, 0.1, 0.95, 0.75, 0.45] },
];
/** What those come to, for the shader. */
const mixed = (hue: number[], [c, k, f, g, v]: number[]): Look => ({
  temp: hue[0] * c, sat: hue[1] * c, exposure: hue[2] * c, shadow: hue.slice(3, 6).map((n) => n * c), high: hue.slice(6, 9).map((n) => n * c),
  contrast: k * 0.5, fade: f, grain: g * 0.15, vig: v * 0.75,
});
const STILLS: Shot[] = REFS.map((r) => ({ scene: r.scene, when: r.when, look: mixed(r.hue, r.parts) }));

export class MatchSim implements Sim, Dials {
  cue?: (name: string, p?: number) => void;
  finger = new Finger(...onWin(500, 300));
  soon = new Later();
  ref = 0;
  /** How much of each part, whether it's in, and the color. */
  much = ROWS.map(() => new Spring(0));
  inn = ROWS.map(() => new Spring(1));
  kept = ROWS.map(() => true);
  hue = REFS[0].hue.map((n) => new Spring(n));
  /** The row being pointed at, and the last one that was. */
  solo = -1;
  last = 0;
  split = new Spring(0);
  held = false;
  gripped = -1;
  told = new Spring(0);
  landed = false;
  applied = false;
  clips = CLIPS.map((_, i) => new Spring(i === MINE ? 1 : 0));
  t = FROM[MINE] + 1.4;
  playing = true;
  news = "";

  constructor(private v: Values) {}

  get busy() {
    return this.held || this.gripped >= 0 || this.soon.any;
  }
  get clip() {
    return Math.max(0, FROM.findLastIndex((f) => this.t >= f));
  }
  /** The whole look, or all of it but one thing. */
  look(without = -1): Look {
    return mixed(this.hue.map((s) => s.x), this.much.map((m, k) => (k === without ? 0 : clamp(m.x, 0, 1) * clamp(this.inn[k].x, 0, 1))));
  }
  shot(other = false): Shot {
    const k = this.clip, look = !other ? this.look() : this.held ? PLAIN : this.look(this.last);
    return { scene: CLIPS[k].scene, when: 1 + this.t - FROM[k], look, amount: clamp(this.clips[k].x, 0, 1) };
  }

  /** The reference has been read. */
  land() {
    this.landed = true;
    this.pick(this.ref, this.v.stagger);
  }
  pick(i: number, gap = 0.03) {
    this.ref = i;
    this.kept = ROWS.map(() => true);
    REFS[i].hue.forEach((n, k) => (this.hue[k].target = n));
    // Whichever one's picked by then: you can change your mind half way down.
    ROWS.forEach((_, k) => this.soon.in(k * gap, () => (this.much[k].target = REFS[this.ref].parts[k])));
    this.news = `${REFS[i].name}. ${ROWS.map((r, k) => `${r} ${pct(REFS[i].parts[k])}`).join(", ")}.`;
  }
  read(k: number) {
    return this.much[k].x;
  }
  set(k: number, x: number) {
    this.much[k].jump(clamp(x, 0, 1));
    if (this.much[k].x > 0.005) this.kept[k] = true;
  }
  flip(k: number) {
    this.kept[k] = !this.kept[k];
    this.cue?.(this.kept[k] ? "on" : "off");
    this.news = `${ROWS[k]} ${this.kept[k] ? "on" : "off"}.`;
  }
  point(k: number) {
    this.solo = k;
    if (k >= 0) this.last = k;
  }
  hold(yes: boolean) {
    this.held = yes;
  }
  apply() {
    this.applied = !this.applied;
    const order = CLIPS.map((_, k) => k).filter((k) => k !== MINE).sort((a, b) => Math.abs(a - MINE) - Math.abs(b - MINE));
    order.forEach((k, n) => this.soon.in(n * this.v.stagger, () => (this.clips[k].target = +this.applied)));
    this.news = this.applied ? "The look is on all five clips." : "The look is only on Hills.";
    this.cue?.(this.applied ? "done" : "undo");
  }
  seek(t: number) {
    this.t = clamp(t, 0, LONG - 0.05);
    this.playing = false;
  }

  start() {
    this.landed = this.applied = this.held = false;
    this.solo = -1;
    this.ref = 0;
    this.kept = ROWS.map(() => true);
    this.much.forEach((m) => (m.target = 0));
    this.clips.forEach((c, k) => (c.target = +(k === MINE)));
    this.t = FROM[MINE] + 1.4;
    this.playing = true;
    this.news = "";
  }
  cancel() {
    this.finger.show(false);
    this.finger.press(false);
    this.held = false;
    this.point(-1);
    if (!this.landed) this.land();
  }

  step(dt: number) {
    const { response, damping } = this.v;
    this.finger.step(dt);
    this.soon.step(dt);
    if (this.playing && !motion.reduced) {
      // It's only this clip you're looking at, until the rest of them match.
      const end = this.applied ? LONG : FROM[MINE] + CLIPS[MINE].secs;
      this.t += dt;
      if (this.t >= end) this.t = this.applied ? 0 : FROM[MINE];
    }
    this.much.forEach((m) => m.step(dt, response, damping));
    this.inn.forEach((s, k) => {
      s.target = +this.kept[k];
      s.step(dt, 0.22, 1);
    });
    this.hue.forEach((s) => s.step(dt, response, 1));
    this.clips.forEach((s) => s.step(dt, 0.4, 1));
    // There's nothing to compare if it's off, or there's none of it.
    const k = this.solo, some = k >= 0 && this.landed && this.kept[k] && (k === this.gripped || this.much[k].target > 0.005);
    this.split.target = this.held ? 1 : some ? 0.5 : 0;
    this.split.step(dt, this.held ? 0.16 : 0.32, 1);
    this.told.target = +this.landed;
    this.told.step(dt, 0.5, 1);
  }
}

function MatchView({ stage }: { stage: Stage<MatchSim> }) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const box = useRef<HTMLDivElement>(null);
  const stills = useStills(STILLS);
  const at = (name: string) => (e: Element | null) => void (el.current[name] = e as HTMLElement | null);
  const act = (fn: (s: MatchSim) => void) => click(stage, () => fn(stage.sim));

  useFrame(stage, () => {
    const s = stage.sim, e = el.current;
    const write = (name: string, text: string) => {
      if (e[name]!.textContent !== text) e[name]!.textContent = text;
    };
    const p = clamp(s.split.x, 0, 1), name = ROWS[s.last].toLowerCase(), both = !s.held ? norm(p, 0.3, 0.46) : 0;
    e.other!.style.clipPath = `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`;
    e.other!.style.visibility = p < 0.004 ? "hidden" : "";
    e.line!.style.transform = `translateX(${(p * VIEW.w).toFixed(2)}px)`;
    e.line!.style.opacity = p > 0.004 && p < 0.99 ? "1" : "0";
    write("without", s.held ? "Before" : `Without ${name}`);
    write("with", `With ${name}`);
    e.without!.style.opacity = (s.held ? norm(p, 0.6, 1) : both).toFixed(2);
    e.with!.style.opacity = both.toFixed(2);

    REFS.forEach((_, i) => {
      const b = e[`ref${i}`]!;
      b.ariaChecked = String(s.ref === i);
      b.tabIndex = s.ref === i ? 0 : -1;
    });
    e.busy!.hidden = s.landed;
    e.reply!.style.opacity = easeOut(clamp(s.told.x * 1.6, 0, 1)).toFixed(3);
    e.reply!.inert = !s.landed;
    ROWS.forEach((r, k) => {
      const inn = clamp(s.inn[k].x, 0, 1), m = clamp(s.much[k].x, 0, 1), bar = e[`bar${k}`]!, sw = e[`sw${k}`]!;
      e[`fill${k}`]!.style.transform = `scaleX(${(m * inn).toFixed(4)})`;
      e[`row${k}`]!.dataset.on = String(s.kept[k]);
      e[`row${k}`]!.dataset.solo = String(s.solo === k);
      write(`val${k}`, s.kept[k] ? pct(m) : "Off");
      bar.ariaValueNow = String(Math.round(m * 100));
      bar.ariaValueText = s.kept[k] ? pct(m) : "Off";
      sw.ariaChecked = String(s.kept[k]);
    });
    write("apply", s.applied ? "Undo" : "Use on all five clips");
    e.apply!.dataset.on = String(s.applied);
    e.note!.style.opacity = s.applied ? "1" : "0";

    write("time", clock(s.t));
    e.play!.dataset.on = String(s.playing);
    e.play!.ariaLabel = s.playing ? "Pause" : "Play";
    e.hold!.ariaPressed = String(s.held);
    e.playhead!.style.transform = `translateX(${(s.t * PPS).toFixed(2)}px)`;
    e.ruler!.ariaValueNow = s.t.toFixed(1);
    e.ruler!.ariaValueText = clock(s.t);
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

  const scrub = (x: number) => stage.sim.seek((x - WIN.x - X0) / PPS);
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
        <div ref={at("other")} className="absolute inset-0"><Film stage={stage} w={VIEW.w} h={VIEW.h} shot={() => stage.sim.shot(true)} className="left-0 top-0" /></div>
        <span ref={at("line")} aria-hidden className="pointer-events-none absolute inset-y-0 -left-px w-[2px] bg-white shadow-[0_0_8px_#0006]" />
        <span ref={at("without")} aria-hidden className="pointer-events-none absolute left-[10px] top-[10px] rounded-[5px] bg-black/60 px-[7px] py-[2px] text-[11px] opacity-0" />
        <span ref={at("with")} aria-hidden className="pointer-events-none absolute right-[10px] top-[10px] rounded-[5px] bg-black/60 px-[7px] py-[2px] text-[11px] opacity-0" />
      </div>

      {/* Toolbar */}
      <div className="absolute left-0 flex items-center bg-[#1a1a1a] pl-[16px] pr-[8px]" style={{ top: TOOLS, width: MAIN, height: RULER - TOOLS }}>
        <span className="text-[12px] tabular-nums"><span ref={at("time")}>0:00.0</span><span className="text-[#8f8f8f]"> / {clock(LONG)}</span></span>
        <button ref={at("play")} type="button" aria-label="Play" onClick={act((s) => (s.playing = !s.playing))} className={`${ICONIC} group/play absolute left-[313px]`}><Pause /></button>
        <button ref={at("hold")} type="button" aria-label="Hold to see it before" {...before} className={`ml-auto flex h-[26px] w-[72px] touch-none items-center justify-center gap-[6px] rounded-[7px] text-[12px] font-medium text-[#d6d6d6] transition-colors duration-100 hover:bg-white/8 aria-pressed:bg-white/14 ${FOCUS}`}>Before<Key>B</Key></button>
      </div>

      {/* Timeline */}
      <div className="absolute left-0 overflow-hidden bg-[#1a1a1a]" style={{ top: RULER, width: MAIN, height: WIN.h - RULER }}>
        <div aria-hidden className="absolute inset-x-0 top-0 h-[24px] bg-[#2e2e2e]" />
        {[[36, 68], [112, 30]].map(([y, h]) => <div key={y} aria-hidden className="absolute right-0 bg-[#222]" style={{ left: HEAD, top: y, height: h }} />)}
        <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: X0 }}>
          <svg className="absolute left-0 top-0 overflow-visible" width={1} height={24}><path stroke="#ffffff40" d={Array.from({ length: 30 }, (_, t) => `M${t * PPS} 0v${t % 5 ? 4 : 8}`).join("")} /></svg>
          {Array.from({ length: 6 }, (_, n) => <span key={n} className="absolute top-[9px] whitespace-nowrap text-[10px] leading-none tabular-nums text-[#9a9a9a]" style={{ left: n * 5 * PPS + 4 }}>{n * 5}s</span>)}
          {CLIPS.map((c, i) => (
            <div key={c.name} className="absolute overflow-hidden rounded-[5px]" style={{ left: FROM[i] * PPS, top: 36, width: c.secs * PPS - 1.5, height: 68 }}>
              <Thumbs stage={stage} w={c.secs * PPS} h={68} scene={c.scene} look={() => stage.sim.look()} amount={() => stage.sim.clips[i].x} />
              <span className="absolute inset-0 bg-[linear-gradient(#000000a8,transparent_24px)] pl-[6px] pt-[4px] text-[10px] font-medium leading-[14px]">{c.name}</span>
              {i === MINE && <i className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_2px_#8ab3fa]" />}
            </div>
          ))}
          <div className="absolute overflow-hidden rounded-[5px] bg-[#1d4739]" style={{ left: 0, top: 112, width: LONG * PPS - 1.5, height: 30, backgroundImage: SOUND }} />
          <Playhead ref={at("playhead")} />
        </div>
        {([["Video", GLYPHS.video, 36, 68], ["Music", GLYPHS.music, 112, 30]] as const).map(([name, icon, y, h]) => (
          <div key={name} aria-hidden className="absolute left-0 flex items-center gap-[7px] bg-[#272727] pl-[12px] text-[11px] text-[#b4b4b4]" style={{ top: y, height: h, width: HEAD - 1 }}><Icon d={icon} size={12} />{name}</div>
        ))}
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

      <Chat
        name="Match a look"
        says={
          <>
            <span role="radiogroup" aria-label="Reference" className="-mx-[4px] mb-[7px] flex gap-[5px]">
              {REFS.map((r, i) => (
                <button
                  key={r.name}
                  ref={at(`ref${i}`)}
                  type="button"
                  role="radio"
                  aria-checked={i === 0}
                  aria-label={r.name}
                  onClick={act((s) => {
                    s.landed = true;
                    s.pick(i);
                    s.cue?.("tick");
                  })}
                  onKeyDown={(e) => {
                    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                    if (!by) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const next = (i + by + REFS.length) % REFS.length;
                    stage.takeOver();
                    stage.sim.pick(next);
                    el.current[`ref${next}`]?.focus();
                  }}
                  className={`h-[40px] flex-1 rounded-[7px] bg-[#444] bg-cover bg-center opacity-55 outline-none transition-opacity duration-150 hover:opacity-85 focus-visible:shadow-[0_0_0_2px_#fff] aria-checked:opacity-100 aria-checked:shadow-[0_0_0_2px_#2b2b2b,0_0_0_4px_#8ab3fa]`}
                  style={{ backgroundImage: stills[i] }}
                />
              ))}
            </span>
            Make the hills look like this.
          </>
        }
      >
        <p ref={at("busy")} className="mt-[12px] text-[12px] text-[#a0a0a0]">Working…</p>
        <div ref={at("reply")}>
          <p className="mt-[12px] flex items-center gap-[2px] text-[12px] text-[#8f8f8f]">Worked for 9s<Icon d={GLYPHS.right} size={13} /></p>
          <p className="mt-[4px]">This is what makes it look like that.</p>
          <div className="mt-[9px] flex flex-col gap-[4px]">
            {ROWS.map((r, k) => <Dial key={r} stage={stage} k={k} name={r} use={`Use its ${r.toLowerCase()}`} at={at} />)}
          </div>
          <div className="mt-[9px] flex items-center justify-between">
            <span ref={at("note")} className="pl-[2px] text-[12px] text-[#a0a0a0] transition-opacity duration-150">On all five clips</span>
            <button ref={at("apply")} type="button" onClick={act((s) => s.apply())} className={`h-[28px] rounded-[7px] bg-[#fefefe] px-[11px] text-[12px] font-medium text-black transition-colors duration-100 hover:bg-[#e6e6e6] active:bg-[#d4d4d4] data-[on=true]:bg-[#2c2c2c] data-[on=true]:text-[#ededed] data-[on=true]:hover:bg-[#363636] ${FOCUS}`} />
          </div>
        </div>
        <div className="mt-auto" />
        <Composer />
      </Chat>
    </Win>
  );
}

/* The script. */

const ROW = (k: number) => 243 + k * 34;
const BAR_X = 660, BAR_W = 206;
const PIC = (i: number) => onWin(719 + i * 57, 116);

export const match: Piece<MatchSim> = {
  id: "match",
  duration: 14.6,
  poster: 4.4,
  marks: [[0, "A reference"], [1, "Taken apart"], [3.4, "Without grain"], [5.4, "Less color"], [8, "Another one"], [11, "All five clips"]],
  tracks: [
    { label: "Color", read: (s) => s.much[0].x * s.inn[0].x, show: pct },
    { label: "Grain", read: (s) => s.much[3].x * s.inn[3].x, show: pct },
    { label: "Compare", read: (s) => s.split.x, show: pct },
  ],
  room: CARD,
  create: (v) => new MatchSim(v),
  demo(d, s) {
    const f = s.finger;
    d.at(0.01, () => {
      s.start();
      f.show(false);
      f.at(...onWin(560, 300));
    });
    d.at(1, () => s.land());
    /* See what one of them does. */
    d.at(2.9, () => {
      f.show(true);
      f.to(...onWin(BAR_X + 120, ROW(0)));
    });
    d.at(3.3, () => s.point(0));
    d.at(4.9, () => f.press(true));
    d.at(5, () => (s.gripped = 0));
    d.during(5, 6.6, (p) => {
      const x = 0.62 + 0.23 * Math.cos(p * Math.PI * 2) - 0.3 * Math.sin(p * Math.PI);
      s.set(0, x);
      f.at(...onWin(BAR_X + BAR_W * x, ROW(0)));
    });
    d.at(6.65, () => {
      f.press(false);
      s.gripped = -1;
    });
    /* Another reference. */
    d.at(7, () => {
      s.point(-1);
      f.to(...PIC(2));
    });
    d.at(7.9, () => f.press(true));
    d.at(8, () => s.pick(2));
    d.at(8.12, () => f.press(false));
    d.at(8.9, () => f.to(...onWin(BAR_X - 19, ROW(3))));
    d.at(9.3, () => s.point(3));
    d.at(10, () => f.press(true));
    d.at(10.08, () => s.flip(3));
    d.at(10.2, () => f.press(false));
    /* The rest of them. */
    d.at(10.5, () => {
      s.point(-1);
      f.to(...onWin(800, 418));
    });
    d.at(11.1, () => f.press(true));
    d.at(11.2, () => {
      s.apply();
      s.t = 2.4;
    });
    d.at(11.32, () => f.press(false));
    d.at(12.4, () => f.show(false));
  },
  View: MatchView,
};
