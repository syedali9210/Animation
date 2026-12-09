"use client";
import { useRef, type KeyboardEvent } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, easeInOut, hash, lerp } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { Box, Finger, FingerDot, FOOTAGE, Icon, ICON, W, click, pct, px, useDrag } from "./kit";

const BEACH = "radial-gradient(circle at 64% 40%, #fff0cf 0 8%, transparent 8.6%), radial-gradient(ellipse 80% 26% at 30% 108%, #f2d3a0 0 70%, transparent 71%), linear-gradient(#ff9d6b, #ffc98f 46%, #3f7f96 46.5%, #2a5f7d 74%, #e8c590 74.6%)";

/* Next cut */

const PPS = 48;
const START = 8;
type Kind = "talk" | "pause" | "um";
const TAKE: { kind: Kind; secs: number; words: string[] }[] = [
  { kind: "talk", secs: 2.3, words: ["I", "used", "to", "cut", "every", "pause"] },
  { kind: "pause", secs: 1.4, words: [] },
  { kind: "talk", secs: 1.6, words: ["by", "hand,", "which", "was"] },
  { kind: "um", secs: 0.8, words: ["um"] },
  { kind: "talk", secs: 1.8, words: ["a", "lot", "of", "pauses."] },
  { kind: "talk", secs: 2.4, words: ["Now", "I", "go", "to", "the", "beach."] },
];
/** What it thinks you'd do next, and how much of which part it would do it to. */
const EDITS = [
  { label: "Cut the pause", seg: 1, from: 0, to: 1 },
  { label: "Lose the um", seg: 3, from: 0, to: 1 },
  { label: "Punch in", seg: 4, from: 0.12, to: 1 },
  { label: "Show the beach", seg: 5, from: 0.24, to: 0.9 },
];
const isCut = (i: number) => i < 2;

class NextCutSim implements Sim {
  cue?: (name: string) => void;
  t = 0;
  /** What's under the playhead. */
  x = new Spring(START);
  wide = TAKE.map((s) => new Spring(s.secs * PPS));
  said: ("yes" | "no" | null)[] = EDITS.map(() => null);
  /** How far each edit has been made. */
  made = EDITS.map(() => new Spring(0));
  ghost = new Spring(0);
  key = new Spring(0);
  zoom = new Spring(1);
  playing = false;
  private since = 9;
  private rewinding = false;
  constructor(public v: Values) {}

  get total() {
    return this.wide.reduce((n, w) => n + w.x, 0);
  }
  get next() {
    return this.said.indexOf(null);
  }
  get over() {
    return this.next < 0 && this.x.x >= this.total - 2;
  }
  get offering() {
    return this.ghost.target === 1 ? this.next : -1;
  }
  left(seg: number) {
    return this.wide.slice(0, seg).reduce((n, w) => n + w.x, 0);
  }
  /** Where an edit starts and ends. */
  span(i: number) {
    const e = EDITS[i], at = this.left(e.seg), w = this.wide[e.seg].x;
    return [at + w * e.from, at + w * e.to] as const;
  }
  /** Which part is playing, and how far through it. */
  get under() {
    let x = this.x.x;
    for (let i = 0; i < TAKE.length; i++) {
      const w = this.wide[i].x;
      if (x < w || i === TAKE.length - 1) return [i, clamp(x / Math.max(w, 1), 0, 1)] as const;
      x -= w;
    }
    return [0, 0] as const;
  }
  inside(i: number) {
    const [a, b] = this.span(i);
    return this.said[i] === "yes" && this.x.x >= a && this.x.x < b;
  }

  accept() {
    const i = this.offering;
    if (i < 0) return;
    this.said[i] = "yes";
    this.made[i].target = 1;
    this.since = 0;
    this.ghost.target = 0;
    this.key.v = 14;
    if (isCut(i)) this.wide[EDITS[i].seg].target = 0;
    this.cue?.(isCut(i) ? "snip" : "snap");
  }
  skip() {
    const i = this.offering;
    if (i < 0) return;
    this.said[i] = "no";
    this.since = 0;
    this.ghost.target = 0;
    this.cue?.("off");
  }
  undo() {
    const i = this.said.lastIndexOf("yes");
    if (i < 0) return;
    this.said.fill(null, i);
    this.made[i].target = 0;
    this.wide[EDITS[i].seg].target = TAKE[EDITS[i].seg].secs * PPS;
    this.since = 0;
    if (this.x.x > this.left(EDITS[i].seg)) this.rewind(Math.max(START, this.left(EDITS[i].seg) - 40));
    this.cue?.("undo");
  }
  again() {
    this.said.fill(null);
    this.made.forEach((m) => (m.target = 0));
    this.wide.forEach((w, i) => (w.target = TAKE[i].secs * PPS));
    this.since = 0;
    this.rewind(START);
    this.cue?.("replay");
  }
  private rewind(to: number) {
    this.rewinding = true;
    this.x.target = to;
  }
  get busy() {
    return this.next >= 0 && this.said.some(Boolean);
  }

  step(dt: number) {
    const { v } = this;
    this.t += dt;
    this.since += dt;
    this.wide.forEach((w) => w.step(dt, v.response, v.damping));
    this.made.forEach((m) => m.step(dt, v.response, v.damping));
    this.ghost.step(dt, 0.3, 1);
    this.key.step(dt, 0.22, 0.6);

    const n = this.next, wall = n >= 0 ? this.span(n)[0] : this.total - 1;
    if (this.rewinding) {
      this.x.step(dt, 0.6, 1);
      if (Math.abs(this.x.x - this.x.target) < 1) this.rewinding = false;
      this.playing = false;
    } else {
      // It plays on, up to the next thing it would like to ask you about.
      const to = Math.max(this.x.x, Math.min(wall, this.x.x + PPS * dt));
      this.playing = to > this.x.x + 1e-6;
      this.x.jump(to);
    }
    this.ghost.target = n >= 0 && !this.rewinding && this.since > v.think / 1000 && wall - this.x.x < Math.max(v.look, 1) ? 1 : 0;
    this.zoom.target = this.inside(2) ? v.zoom : 1;
    this.zoom.step(dt, 0.28, 0.9);
  }
}

/** A voice, drawn. Rounded, so server and client agree. */
const voice = (seg: number) => {
  const { secs, kind } = TAKE[seg], n = Math.floor((secs * PPS - 8) / 4);
  return Array.from({ length: n }, (_, i) => {
    const env = Math.min(1, i / 2 + 0.3, (n - 1 - i) / 2 + 0.3) * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.42 + seg)));
    const h = kind === "talk" ? 4 + hash(seg * 40 + i) * 26 * env : kind === "um" ? 4 + 9 * Math.sin((i / Math.max(1, n - 1)) * Math.PI) : 1;
    return `M${6 + i * 4} ${(23 - h / 2).toFixed(1)}v${h.toFixed(1)}`;
  }).join("");
};

/** Somebody who talks for a living. */
function Presenter({ refs }: { refs: Record<"all" | "body" | "head" | "eyes" | "brows" | "mouth", React.RefObject<SVGGElement | null>> }) {
  return (
    <svg aria-hidden viewBox="0 0 232 130" className="absolute inset-0 size-full">
      <defs>
        <linearGradient id="nc-wall" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#47586b" /><stop offset="1" stopColor="#20262f" /></linearGradient>
        <radialGradient id="nc-lamp"><stop stopColor="#ffc894" stopOpacity=".75" /><stop offset="1" stopColor="#ffc894" stopOpacity="0" /></radialGradient>
      </defs>
      <g ref={refs.all}>
        <rect x="-60" y="-40" width="352" height="210" fill="url(#nc-wall)" />
        <circle cx="200" cy="34" r="78" fill="url(#nc-lamp)" />
        <path d="M190 34h24l7 22h-38z" fill="#ffe0b8" />
        <path d="M202 56v74" stroke="#171a20" strokeWidth="3" />
        <path d="M8 62h56" stroke="#15181e" strokeWidth="4" strokeLinecap="round" />
        <path d="M14 60V36h7v24zM23 60V40h6v20zM31 60V32h8v28z" fill="#8296a8" opacity=".55" />
        <path d="M46 60c0-9-4-12-8-17 6 0 9 3 10 7 1-6 4-9 9-10-2 6-5 8-6 20z" fill="#5f9a78" />
        <g ref={refs.body}>
          <path d="M44 136c2-30 30-40 72-40s70 10 72 40z" fill="#dd6b3f" />
          <path d="M100 78h32v20c0 8-32 8-32 0z" fill="#cf9067" />
          <g ref={refs.head}>
            <circle cx="83" cy="60" r="7" fill="#dfa47b" /><circle cx="149" cy="60" r="7" fill="#dfa47b" />
            <rect x="84" y="22" width="64" height="70" rx="31" fill="#eeb78d" />
            <path d="M82 54c-5-30 14-42 35-42s38 12 33 42c-3-8-7-14-13-17-12 5-30 5-42 0-6 3-10 9-13 17z" fill="#2a1f22" />
            <g ref={refs.brows} stroke="#2a1f22" strokeWidth="3" strokeLinecap="round"><path d="M97 49h11M124 49h11" /></g>
            <g ref={refs.eyes} fill="#241a1d"><ellipse cx="103" cy="59" rx="3.4" ry="4.2" /><ellipse cx="129" cy="59" rx="3.4" ry="4.2" /></g>
            <g ref={refs.mouth}><ellipse rx="8.5" ry="6" fill="#74302c" /><path d="M-5 3.4c3-2.4 7-2.4 10 0-2 2.4-8 2.4-10 0z" fill="#e2776b" /></g>
          </g>
        </g>
      </g>
    </svg>
  );
}

function NextCutView({ stage }: { stage: Stage<NextCutSim> }) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const segs = useRef<(HTMLDivElement | null)[]>([]);
  const ghosts = useRef<(HTMLDivElement | null)[]>([]);
  const lines = useRef<(HTMLParagraphElement | null)[]>([]);
  const beach = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const ramp = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const cap = useRef<HTMLElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const length = useRef<HTMLSpanElement>(null);
  const refs = { all: useRef<SVGGElement>(null), body: useRef<SVGGElement>(null), head: useRef<SVGGElement>(null), eyes: useRef<SVGGElement>(null), brows: useRef<SVGGElement>(null), mouth: useRef<SVGGElement>(null) };

  useFrame(stage, () => {
    const { sim } = stage;
    const { t } = sim;
    track.current!.style.transform = `translateX(${W / 2 - sim.x.x}px)`;
    TAKE.forEach((s, i) => {
      const el = segs.current[i]!, w = sim.wide[i].x;
      el.style.transform = `translateX(${sim.left(i) + 1}px)`;
      el.style.width = `${Math.max(0, w - 2)}px`;
      el.style.opacity = String(clamp(w / 14, 0, 1));
    });
    const on = sim.offering;
    EDITS.forEach((_, i) => {
      const el = ghosts.current[i]!, [a, b] = sim.span(i), made = sim.made[i].x;
      const seen = sim.next === i ? sim.ghost.x : sim.said[i] === "yes" && isCut(i) ? clamp(1 - made * 1.2, 0, 1) : 0;
      el.style.transform = `translateX(${a}px)`;
      el.style.width = `${Math.max(0, b - a)}px`;
      el.style.opacity = String(seen);
      el.style.backgroundPosition = motion.reduced ? "" : `${t * 9}px 0`;
    });

    // What has been done so far.
    const [pa, pb] = sim.span(2), [ba, bb] = sim.span(3), punched = clamp(sim.made[2].x, 0, 1.1), shown = sim.made[3].x;
    ramp.current!.style.transform = `translateX(${pa}px) scaleX(${punched})`;
    ramp.current!.style.width = `${pb - pa}px`;
    ramp.current!.style.opacity = String(clamp(punched * 2, 0, 1));
    clip.current!.style.transform = `translate(${ba}px, ${(1 - shown) * -16}px) scale(${lerp(0.9, 1, shown)})`;
    clip.current!.style.width = `${bb - ba}px`;
    clip.current!.style.opacity = String(clamp(shown * 1.6, 0, 1));
    beach.current!.style.visibility = sim.inside(3) ? "" : "hidden";

    // The one doing the talking.
    const [seg, p] = sim.under, { kind, words } = TAKE[seg];
    const talking = sim.playing && kind === "talk", awkward = kind === "pause" && !sim.over;
    const open = talking ? Math.abs(Math.sin(t * 11.3)) * (0.45 + 0.55 * Math.abs(Math.sin(t * 4.7))) : kind === "um" ? 0.45 : 0.06;
    const alive = motion.reduced ? 0 : 1;
    const shut = t % 2.6 < 0.11 ? 0.1 : 1;
    refs.all.current!.style.transform = `translate(116px, 56px) scale(${sim.zoom.x}) translate(-116px, -56px)`;
    refs.body.current!.style.transform = `translateY(${Math.sin(t * 1.9) * 0.8 * alive}px)`;
    refs.head.current!.style.transform = `translate(116px, 88px) rotate(${(talking ? Math.sin(t * 3.1) * 2.6 : awkward ? 5 : kind === "um" ? -5 : 0) * alive}deg) translate(-116px, ${-88 - open * 1.4 * alive}px)`;
    refs.eyes.current!.style.transform = `translate(${kind === "um" ? 4 : awkward ? -5 : 0}px, ${(kind === "um" ? -5 : 0) + 59}px) scaleY(${shut}) translateY(-59px)`;
    refs.brows.current!.style.transform = `translateY(${kind === "um" ? -4 : awkward ? -3 : talking ? -open * 2 : 0}px)`;
    refs.mouth.current!.style.transform = `translate(116px, 77px) scale(${kind === "um" ? 0.5 : awkward ? 0.62 : 0.8 + open * 0.2}, ${Math.max(0.16, open)})`;
    lines.current.forEach((el, i) => {
      if (!el) return;
      el.style.visibility = i === seg ? "" : "hidden";
      if (i !== seg) return;
      const far = Math.floor(p * words.length + 0.15);
      for (let k = 0; k < el.children.length; k++) (el.children[k] as HTMLElement).style.opacity = k <= far ? "1" : "0.5";
    });

    // And the offer.
    const over = sim.over, up = over ? 1 : sim.ghost.x;
    const says = over ? "Start over" : EDITS[on >= 0 ? on : sim.next >= 0 ? sim.next : EDITS.length - 1].label;
    if (label.current!.textContent !== says) label.current!.textContent = says;
    cap.current!.style.display = over ? "none" : "";
    cap.current!.style.transform = `translateY(${clamp(sim.key.x, 0, 1) * 3}px)`;
    pill.current!.style.opacity = skip.current!.style.opacity = String(up);
    pill.current!.style.transform = `translateY(${(1 - up) * 6}px) scale(${1 - clamp(sim.key.x, 0, 1) * 0.05})`;
    pill.current!.inert = !over && on < 0;
    skip.current!.inert = on < 0;
    if (over) skip.current!.style.opacity = "0";
    const can = sim.said.includes("yes") && !over;
    back.current!.inert = !can;
    back.current!.style.opacity = can ? "1" : "0";
    length.current!.textContent = `${(sim.total / PPS).toFixed(1)} s`;
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const { sim } = stage;
    // Escape means no to somebody who's busy saying yes and no, even if they're a moment early.
    if (e.key === "Escape" && sim.next >= 0) e.stopPropagation();
    // Nothing to offer, so Tab is just Tab again. And Shift Tab always gets you out.
    if (sim.offering < 0 || (e.key === "Tab" && e.shiftKey) || (e.key !== "Tab" && e.key !== "Escape")) return;
    e.preventDefault();
    e.stopPropagation();
    stage.takeOver();
    if (e.key === "Tab") sim.accept();
    else sim.skip();
  };
  /* Anything you press in here leaves the keyboard ready for the next one. */
  const then = (fn: () => void) => click(stage, () => {
    fn();
    root.current!.focus({ preventScroll: true });
  });

  return (
    <Box>
      <div
        ref={root}
        role="group"
        tabIndex={0}
        aria-label="A talk being edited. Tab takes the suggested edit, and Escape leaves it."
        className="piece-focus absolute inset-x-0 -top-[32px] h-[304px] rounded-2xl"
        onKeyDown={onKeyDown}
      >
        <div className="absolute left-[60px] top-[6px] h-[134px] w-[240px] overflow-hidden rounded-[16px] bg-raised">
          <Presenter refs={refs} />
          <div ref={beach} className="absolute inset-0" style={{ background: BEACH, visibility: "hidden" }} />
          <div className="absolute inset-x-0 bottom-[8px] grid place-items-center">
            {TAKE.map((s, i) => (
              <p key={i} ref={(el) => { lines.current[i] = el; }} className="col-start-1 row-start-1 flex gap-[4px] rounded-[7px] bg-black/60 px-[8px] py-[3px] text-note font-medium text-white" style={{ visibility: "hidden" }}>
                {(s.words.length ? s.words : ["…"]).map((w, k) => <span key={k} className={s.kind === "um" ? "line-through decoration-live decoration-2" : ""}>{w}</span>)}
              </p>
            ))}
          </div>
        </div>

        <div className="absolute inset-x-0 top-[152px] h-[92px] overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_11%,#000_89%,transparent)]">
          <div ref={track} className="absolute left-0 top-0 h-full">
            <div ref={clip} className="absolute left-0 top-[8px] h-[24px] overflow-hidden rounded-[7px] ring-1 ring-inset ring-white/20" style={{ background: BEACH, backgroundSize: "44px 24px", opacity: 0 }} />
            {TAKE.map((s, i) => (
              <div key={i} ref={(el) => { segs.current[i] = el; }} className={`absolute left-0 top-[38px] h-[46px] overflow-hidden rounded-[9px] ${s.kind === "talk" ? "bg-[#26332f]" : "bg-lifted"}`}>
                <svg aria-hidden width={s.secs * PPS} height="46" className={s.kind === "talk" ? "text-[#93cbb8]" : "text-faint"}>
                  <path d={voice(i)} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
            ))}
            <div ref={ramp} className="absolute left-0 top-[38px] h-[46px] origin-left opacity-0">
              <svg aria-hidden viewBox="0 0 100 46" preserveAspectRatio="none" className="size-full"><path d="M0 40C8 40 8 8 18 8H99" fill="none" stroke="var(--color-glint)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
            </div>
            {EDITS.map((e, i) => (
              <div key={e.label} ref={(el) => { ghosts.current[i] = el; }} className="absolute left-0 top-[34px] h-[54px] rounded-[11px] border-[1.5px] border-live opacity-0 [background:repeating-linear-gradient(-45deg,color-mix(in_srgb,var(--color-live)_50%,transparent)_0_2px,color-mix(in_srgb,var(--color-live)_14%,transparent)_2px_8px)] [background-size:11.314px_11.314px]" />
            ))}
          </div>
          <span aria-hidden className="absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 rounded-full bg-ink" />
          <span aria-hidden className="absolute left-1/2 top-0 size-[9px] -translate-x-1/2 rounded-full bg-ink" />
        </div>

        <div className="absolute inset-x-0 top-[256px] flex h-[40px] items-center justify-center gap-[6px]">
          <button ref={pill} type="button" tabIndex={-1} data-sound="none" className="flex h-[40px] items-center gap-[9px] rounded-full bg-live pl-[8px] pr-[16px] text-copy font-semibold text-bg opacity-0" onClick={then(() => (stage.sim.over ? stage.sim.again() : stage.sim.accept()))}>
            <kbd ref={cap} className="grid h-[25px] place-items-center rounded-full bg-bg/90 px-[10px] font-sans text-note font-medium text-ink">tab</kbd>
            <span ref={label} className="first:pl-[8px]">Cut the pause</span>
          </button>
          <button ref={skip} type="button" tabIndex={-1} data-sound="none" aria-label="Skip it" className="grid h-[40px] place-items-center rounded-full bg-lifted px-[14px] text-note font-medium text-soft opacity-0 hover:text-ink" onClick={then(() => stage.sim.skip())}>
            esc
          </button>
        </div>
        <div className="absolute inset-x-[20px] top-[256px] flex h-[40px] items-center justify-between pointer-events-none">
          <span ref={length} className="text-note tabular-nums text-soft">9.9 s</span>
          <button ref={back} type="button" data-sound="none" aria-label="Undo the last edit" className="piece-focus pointer-events-auto grid size-[36px] place-items-center rounded-full text-soft opacity-0 transition-colors duration-150 hover:bg-lifted hover:text-ink" onClick={then(() => stage.sim.undo())}>
            <Icon d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9" size={16} width={2} />
          </button>
        </div>
      </div>
    </Box>
  );
}

export const nextcut: Piece<NextCutSim> = {
  id: "nextcut",
  duration: 11,
  marks: [[1.3, "Tab"], [3.2, "Tab"], [5.1, "Tab"], [6.3, "Tab"], [9.8, "Again"]],
  tracks: [
    { label: "Length", read: (s) => s.total / PPS, show: (n) => `${n.toFixed(1)} s` },
    { label: "Suggestion", read: (s) => s.ghost.x, show: pct },
    { label: "Zoom", read: (s) => s.zoom.x, show: (n) => `${n.toFixed(2)}×` },
  ],
  poster: 1,
  tall: 326,
  create: (v) => new NextCutSim(v),
  demo(d, s) {
    for (const t of [1.3, 3.2, 5.1, 6.3]) d.at(t, () => s.accept());
    d.at(9.8, () => s.again());
  },
  View: NextCutView,
};

/* Merge cuts */

const SCALE = 320 / 22;
const LEFT = 20;
const LANE = { top: -20, low: 164, h: 50 };
const MIX = [
  { name: "Intro", secs: 5, tint: "#8fa6f0", look: FOOTAGE[3] },
  { name: "Um…", secs: 2.6, tint: "#8f877d", look: "linear-gradient(#4a453f, #38342f)" },
  { name: "Demo", secs: 7.2, tint: "#7cc9ae", look: FOOTAGE[1] },
  { name: "Hook", secs: 4, tint: "#ff8f62", look: FOOTAGE[2] },
  { name: "Outro", secs: 3.2, tint: "#b99cf2", look: FOOTAGE[0] },
  { name: "Beach", secs: 3.4, tint: "#f5c66a", look: BEACH },
];
/** What the Director would change, and which clip it's about. */
const CHANGES = [
  { name: "Hook first", clip: 3 },
  { name: "Short intro", clip: 0 },
  { name: "No um", clip: 1 },
  { name: "Beach", clip: 5 },
];

/** Where every clip goes, with some of the changes made. One that isn't there is somewhere, with no width. */
function arrange(made: boolean[]) {
  const [hook, short, tight, beach] = made;
  const order = hook ? [3, 0, 1, 2, 5, 4] : [0, 1, 2, 5, 3, 4];
  const spots: { x: number; w: number }[] = [];
  let x = LEFT;
  for (const i of order) {
    let { secs } = MIX[i];
    if (i === 0 && short) secs = 3.2;
    if ((i === 1 && tight) || (i === 5 && !beach)) secs = 0;
    // The beach goes over the end of the demo, so it doesn't make anything longer.
    if (i === 2 && beach) secs -= MIX[5].secs;
    spots[i] = { x, w: secs * SCALE };
    x += secs * SCALE;
  }
  return spots;
}
const MINE = arrange([false, false, false, false]);
const ease = (p: number) => p * p * (3 - 2 * p);

class MergeSim implements Sim {
  finger = new Finger(190, 130);
  cue?: (name: string) => void;
  /** How far down you've brought it: 0 is your cut, 1 is theirs. */
  p = new Spring(0);
  made = [true, true, true, true];
  theirs = arrange(this.made).map((s) => ({ x: new Spring(s.x), w: new Spring(s.w) }));
  glow = MIX.map(() => new Spring(0));
  held = false;
  private grip = 0;
  private side = 0;
  /** How fast your hand is going. The spring can't say: with reduced motion, it's always already there. */
  private pace = 0;
  private was = 0;
  constructor(public v: Values) {}

  /** A clip, some of the way from your cut to theirs. The ribbons are this too, all the way down. */
  spot(i: number, p: number) {
    const a = MINE[i], b = this.theirs[i], e = ease(clamp(p, 0, 1));
    return { x: lerp(a.x, b.x.x, e), w: Math.max(0, lerp(a.w, b.w.x, e)) };
  }
  y(p: number) {
    return lerp(LANE.top, LANE.low, p);
  }
  seconds(p: number) {
    return MIX.reduce((n, _, i) => n + this.spot(i, p).w, 0) / SCALE;
  }

  grab(y: number) {
    this.held = true;
    this.grip = y - this.y(this.p.x);
    this.p.target = this.was = this.p.x;
    this.pace = 0;
  }
  carry(y: number) {
    if (!this.held) return;
    const p = (y - this.grip - LANE.top) / (LANE.low - LANE.top);
    // It gives a little past either end.
    this.p.target = p < 0 ? p * 0.22 : p > 1 ? 1 + (p - 1) * 0.22 : p;
  }
  drop() {
    if (!this.held) return;
    this.held = false;
    this.go(this.p.target + this.pace * this.v.flick > 0.5 ? 1 : 0);
  }
  go(side: number) {
    this.p.target = side;
    if (this.side !== side) this.cue?.(side ? "settle" : "undo");
    this.side = side;
  }
  toggle(i: number) {
    this.made[i] = !this.made[i];
    arrange(this.made).forEach((s, k) => {
      this.theirs[k].x.target = s.x;
      this.theirs[k].w.target = s.w;
    });
    this.glow[CHANGES[i].clip].v += 5;
    this.cue?.(this.made[i] ? "on" : "off");
  }
  point(clip: number | null) {
    this.glow.forEach((g, i) => (g.target = i === clip ? 1 : 0));
  }
  cancel() {
    this.drop();
  }
  get busy() {
    return this.held;
  }

  step(dt: number) {
    const { response, damping } = this.v;
    this.finger.step(dt);
    if (this.held) {
      if (dt > 0) this.pace += ((this.p.target - this.was) / dt - this.pace) * (1 - Math.exp(-dt / 0.04));
      this.was = this.p.target;
    }
    this.p.step(dt, this.held ? 0.07 : response, this.held ? 1 : damping);
    this.theirs.forEach((s) => {
      s.x.step(dt, response, damping);
      s.w.step(dt, response, Math.max(damping, 0.8));
    });
    this.glow.forEach((g) => g.step(dt, 0.35, 0.9));
  }
}

const RIBS = 22;

function MergeView({ stage }: { stage: Stage<MergeSim> }) {
  const row = useRef<HTMLDivElement>(null);
  const clips = useRef<(HTMLDivElement | null)[]>([]);
  const ribbons = useRef<(SVGPathElement | null)[]>([]);
  const ends = useRef<(HTMLDivElement | null)[]>([]);
  const chips = useRef<(HTMLButtonElement | null)[]>([]);
  const names = useRef<(HTMLParagraphElement | null)[]>([]);
  const times = useRef<(HTMLSpanElement | null)[]>([]);
  const drag = useDrag(stage, { down: (_, y) => stage.sim.grab(y), move: (_, y) => stage.sim.carry(y), up: () => stage.sim.drop() });

  useFrame(stage, () => {
    const { sim } = stage, { v } = sim, p = sim.p.x, y = sim.y(p);
    const from = LANE.top + LANE.h, tall = LANE.low - from;
    MIX.forEach(({ name }, i) => {
      // The ribbon, down one side and up the other.
      const down: string[] = [], up: string[] = [];
      for (let k = 0; k <= RIBS; k++) {
        const s = sim.spot(i, k / RIBS), at = ((k / RIBS) * tall).toFixed(1), in_ = Math.min(1, s.w / 2);
        down.push(`${(s.x + in_).toFixed(1)} ${at}`);
        up.push(`${(s.x + s.w - in_).toFixed(1)} ${at}`);
      }
      const path = ribbons.current[i]!;
      path.setAttribute("d", `M${down.join("L")}L${up.reverse().join("L")}Z`);
      const shade = String(clamp(v.ribbon * (1 + sim.glow[i].x * 1.1), 0, 1));
      path.style.opacity = shade;

      const s = sim.spot(i, p), el = clips.current[i]!;
      const far = Math.abs(sim.theirs[i].x.x - MINE[i].x), q = clamp(p, 0, 1);
      const lift = far > 60 && !motion.reduced ? 4 * q * (1 - q) : 0;
      el.style.transform = `translate(${s.x + 1 - LEFT}px, ${-lift * v.lift}px) scale(${1 + lift * 0.035})`;
      el.style.width = `${Math.max(0, s.w - 2)}px`;
      el.style.opacity = String(clamp((s.w - 2) / 12, 0, 1));
      (el.firstElementChild as HTMLElement).style.opacity = String(clamp((s.w - 8 - name.length * 6.2) / 6, 0, 1));
      el.style.zIndex = far > 60 ? "2" : "1";
      el.style.boxShadow = lift > 0.01 ? `0 ${lift * 14}px ${lift * 24}px rgba(0,0,0,${lift * 0.5})` : "";
      for (const [k, spot] of [[0, MINE[i]], [1, { x: sim.theirs[i].x.x, w: sim.theirs[i].w.x }]] as const) {
        const end = ends.current[k * MIX.length + i]!;
        end.style.transform = `translateX(${spot.x + 1}px)`;
        end.style.width = `${Math.max(0, spot.w - 2)}px`;
        end.style.opacity = spot.w > 4 ? shade : "0";
      }
    });
    row.current!.style.transform = `translateY(${y}px)`;
    row.current!.setAttribute("aria-valuenow", String(Math.round(clamp(p, 0, 1) * 100)));
    row.current!.setAttribute("aria-valuetext", p < 0.5 ? "Your cut" : "Director’s cut");
    [0, 1].forEach((k) => {
      names.current[k]!.style.color = Math.abs(p - k) < 0.5 ? "var(--color-ink)" : "var(--color-faint)";
      times.current[k]!.textContent = `${sim.seconds(k).toFixed(1)} s`;
    });
    chips.current.forEach((el, i) => el?.setAttribute("aria-pressed", String(sim.made[i])));
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const to = e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "End" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "Home" ? 0 : null;
    if (to === null) return;
    e.preventDefault();
    stage.takeOver();
    stage.sim.go(to);
  };

  return (
    <Box>
      {["Your cut", "Director’s cut"].map((name, k) => (
        <p key={name} ref={(el) => { names.current[k] = el; }} className="absolute inset-x-[21px] flex justify-between text-note font-medium" style={{ top: k ? LANE.low + LANE.h + 8 : LANE.top - 26 }}>
          <span>{name}</span>
          <span ref={(el) => { times.current[k] = el; }} className="tabular-nums" />
        </p>
      ))}
      <svg aria-hidden width={W} height={LANE.low - LANE.top - LANE.h} className="pointer-events-none absolute left-0 overflow-visible mix-blend-screen" style={{ top: LANE.top + LANE.h }}>
        {MIX.map((c, i) => <path key={c.name} ref={(el) => { ribbons.current[i] = el; }} fill={c.tint} className="mix-blend-screen" />)}
      </svg>
      {[0, 1].map((k) => (
        <div key={k} aria-hidden className="absolute left-0" style={{ top: k ? LANE.low : LANE.top }}>
          {MIX.map((c, i) => (
            <div key={c.name} ref={(el) => { ends.current[k * MIX.length + i] = el; }} className={`absolute left-0 ${k ? "rounded-b-[10px]" : "rounded-t-[10px]"}`} style={{ height: LANE.h, background: c.tint }} />
          ))}
        </div>
      ))}
      <div
        ref={row}
        role="slider"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Which cut you’re looking at"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        className="piece-focus absolute top-0 cursor-grab touch-none rounded-[12px] active:cursor-grabbing"
        style={{ left: LEFT, width: 320, height: LANE.h }}
        {...drag}
        onKeyDown={onKeyDown}
      >
        {MIX.map((c, i) => (
          <div key={c.name} ref={(el) => { clips.current[i] = el; }} className="absolute left-0 top-0 overflow-hidden rounded-[10px] ring-1 ring-inset ring-white/20" style={{ height: LANE.h, background: c.look }}>
            <span className="absolute bottom-[5px] left-[7px] whitespace-nowrap text-xs font-semibold text-white [text-shadow:0_1px_3px_#000a]">{c.name}</span>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 flex justify-center gap-[4px]" style={{ top: LANE.low + LANE.h + 40 }}>
        {CHANGES.map((c, i) => (
          <button
            key={c.name}
            ref={(el) => { chips.current[i] = el; }}
            type="button"
            aria-pressed={true}
            data-sound="none"
            className="piece-focus group flex h-[32px] items-center gap-[5px] whitespace-nowrap rounded-full bg-raised pl-[7px] pr-[10px] text-xs font-medium text-faint transition-colors duration-150 hover:bg-lifted aria-pressed:bg-lifted aria-pressed:text-ink"
            onPointerEnter={() => stage.sim.point(c.clip)}
            onPointerLeave={() => stage.sim.point(null)}
            onFocus={() => stage.sim.point(c.clip)}
            onBlur={() => stage.sim.point(null)}
            onClick={click(stage, () => stage.sim.toggle(i))}
          >
            <span aria-hidden className="grid size-[13px] place-items-center rounded-full ring-[1.5px] ring-inset ring-faint group-aria-pressed:bg-(--tint) group-aria-pressed:ring-(--tint)" style={{ "--tint": MIX[c.clip].tint } as React.CSSProperties}>
              <Icon d={ICON.check} size={9} width={4} className="text-bg opacity-0 group-aria-pressed:opacity-100" />
            </span>
            {c.name}
          </button>
        ))}
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const merge: Piece<MergeSim> = {
  id: "merge",
  duration: 9,
  marks: [[0.8, "Drag"], [2.6, "Flick"], [3.9, "Leave one out"], [5.3, "Put it back"], [6.9, "Flick"]],
  tracks: [
    { label: "Between cuts", read: (s) => s.p.x, show: pct },
    { label: "Hook", read: (s) => s.spot(3, s.p.x).x - LEFT, show: px },
    { label: "Length", read: (s) => s.seconds(s.p.x), show: (n) => `${n.toFixed(1)} s` },
  ],
  poster: 1.9,
  tall: 348,
  create: (v) => new MergeSim(v),
  demo(d, s) {
    const x = 214, mid = LANE.h / 2 + 4;
    d.at(0.2, () => { s.finger.to(x, s.y(0) + mid); s.finger.show(true); });
    d.at(0.8, () => { s.finger.press(true); s.grab(s.y(0) + mid); });
    const pull = (t0: number, t1: number, a: number, b: number) => d.during(t0, t1, (p) => {
      const y = s.y(lerp(a, b, easeInOut(p))) + mid;
      s.finger.at(x, y);
      s.carry(y);
    });
    pull(0.85, 2.2, 0, 0.5);
    pull(2.42, 2.6, 0.5, 0.8);
    d.at(2.62, () => { s.finger.press(false); s.drop(); });
    for (const t of [3.9, 5.3]) {
      d.at(t - 0.6, () => s.finger.to(52, LANE.low + LANE.h + 58));
      d.at(t - 0.4, () => s.point(3));
      d.at(t - 0.1, () => s.finger.press(true));
      d.at(t, () => { s.finger.press(false); s.toggle(0); });
      d.at(t + 0.5, () => s.point(null));
    }
    d.at(6.2, () => s.finger.to(x, s.y(1) + mid));
    d.at(6.8, () => { s.finger.press(true); s.grab(s.y(1) + mid); });
    pull(6.9, 7.14, 1, 0.5);
    d.at(7.16, () => { s.finger.press(false); s.finger.show(false); s.drop(); });
  },
  View: MergeView,
};
