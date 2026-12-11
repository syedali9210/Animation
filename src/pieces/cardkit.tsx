"use client";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { drawShader, shaderReady } from "@/engine/gl";
import { useFrame } from "@/engine/hooks";
import { clamp, hash } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { fit } from "./claykit";
import { Box, click, Icon, useDrag, type Finger } from "./kit";

/*
 * Cardboard's editor, matched by eye: its greys, its sizes, and where it keeps things.
 * Everything here is measured from the corner of the window.
 */

/** Where the window's corner is, from the piece's own. */
export const WIN = { x: -260, y: -158, w: 880, h: 556 };
/** All of it, and a little air. */
export const CARD = { x: -276, y: -174, w: 912, h: 588 };
export const onWin = (x: number, y: number) => [x + WIN.x, y + WIN.y] as const;

/** The editor's parts. The chat runs down the right, and everything else stops at it. */
export const BAR = 38, RAIL = 42, MAIN = 612, TOOLS = 354, RULER = 392, LANES = 416;
/** Tracks have a name on the left, and their clips start here. */
export const HEAD = 76;

export const GLYPHS = {
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  redo: "m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  split: "M12 3v18M8 6H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3M16 6h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-3",
  start: "M20 12H9M13 8l-4 4 4 4M4 5v14",
  end: "M4 12h11M11 8l4 4-4 4M20 5v14",
  magnet: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4ZM6 8h4M14 8h4",
  prev: "M6 5v14M19 6l-9 6 9 6Z",
  next: "M18 5v14M5 6l9 6-9 6Z",
  play: "M8 5.5v13l10.5-6.5Z",
  pause: "M8.5 6v12M15.5 6v12",
  zoomOut: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.4-4.4M8.5 11h5",
  zoomIn: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.4-4.4M8.5 11h5M11 8.5v5",
  folder: "M3.5 6.5h6l2 2.5h9v9.5h-17Z",
  grid: "M4 4h16v16H4ZM4 12h16M12 4v16",
  music: "M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  captions: "M3.5 6h17v12h-17ZM10.5 10.4a2 2 0 1 0 0 3.2M17 10.4a2 2 0 1 0 0 3.2",
  type: "M5 7V5h14v2M12 5v14M9.5 19h5",
  effects: "M9.5 14.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM14.5 19.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z",
  history: "M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.8",
  plus: "M12 5v14M5 12h14",
  left: "m14 7-5 5 5 5",
  right: "m10 7 5 5-5 5",
  down: "m7 10 5 5 5-5",
  close: "M7 7l10 10M17 7 7 17",
  check: "M5 12.5 10 17.5 19 7",
  trim: "M4 5.5h8v13H4ZM16 5.5v2.2M16 10.9v2.2M16 16.3v2.2M20 5.5v2.2M20 10.9v2.2M20 16.3v2.2",
  clip: "m8.5 12.5 5.3-5.3a3 3 0 0 1 4.3 4.3l-7.4 7.3a5 5 0 0 1-7-7l7.2-7.3",
  spark: "M12 4c.6 4.6 2.6 7 7.5 8-4.9 1-6.9 3.4-7.5 8-.6-4.6-2.6-7-7.5-8 4.9-1 6.9-3.4 7.5-8Z",
  cut: "M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 7.5 20 18M8 16.5 20 6",
  drop: "M12 3.5s6 6.2 6 10.6a6 6 0 0 1-12 0c0-4.4 6-10.6 6-10.6Z",
  video: "M4 6.5h16v11H4ZM8 6.5v11M16 6.5v11M4 12h4M16 12h4",
  up: "M12 19V6M6 11.5 12 5.5l6 6",
  search: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.4-4.4",
  mic: "M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3",
};

/* Color. */

export interface Look { exposure: number; temp: number; contrast: number; sat: number; fade: number; grain: number; vig: number; shadow: readonly number[]; high: readonly number[] }
export const PLAIN: Look = { exposure: 0, temp: 0, contrast: 0, sat: 0, fade: 0, grain: 0, vig: 0, shadow: [0, 0, 0], high: [0, 0, 0] };
export const WARM: Look = { exposure: 0.06, temp: 0.62, contrast: 0.14, sat: 0.2, fade: 0, grain: 0, vig: 0.22, shadow: [0.03, 0, 0.012], high: [0.07, 0.025, -0.035] };

/** One frame: which shot, how far into it, and what's been done to it. */
export interface Shot { scene: number; when: number; next?: number; then?: number; mix?: number; zoom?: number; look?: Look; amount?: number; wipe?: number }
const numbers = (s: Shot) => {
  const l = s.look ?? PLAIN;
  return {
    u_scene: s.scene, u_when: s.when, u_next: s.next ?? s.scene, u_then: s.then ?? 0, u_mix: s.mix ?? 0, u_zoom: s.zoom ?? 1,
    u_amount: s.amount ?? (s.look ? 1 : 0), u_wipe: s.wipe ?? -1,
    u_exposure: l.exposure, u_temp: l.temp, u_contrast: l.contrast, u_sat: l.sat, u_fade: l.fade, u_grain: l.grain, u_vig: l.vig, u_shadow: l.shadow, u_high: l.high,
  };
};

/** The preview. */
export function Film({ stage, w, h, shot, most = 1000, className = "" }: { stage: Stage<any>; w: number; h: number; shot: () => Shot; most?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), had = useRef("");
  useFrame(stage, () => {
    const c = ref.current!, n = numbers(shot()), t = n.u_grain ? (stage.mode === "demo" ? stage.t : performance.now() / 1000) : 0;
    fit(c, w, h, stage.zoom, most);
    // It's paused as often as not, and then there's nothing to draw.
    const key = `${c.width} ${t} ${Object.values(n).join()}`;
    if (key === had.current) return;
    had.current = key;
    drawShader("film", c, t, n);
  });
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute max-w-none bg-black ${className}`} style={{ width: w, height: h }} />;
}

/** Six frames of a shot, side by side, with their sides cut off. Made once, and then it's only a picture. */
const rolls = new Map<number, HTMLCanvasElement>(), strips = new Map<number, string>();
export const FRAME = { w: 172, h: 144, n: 6 };
export function roll(scene: number) {
  const had = rolls.get(scene);
  if (had) return had;
  const one = document.createElement("canvas"), all = document.createElement("canvas");
  one.width = 256;
  one.height = all.height = FRAME.h;
  all.width = FRAME.w * FRAME.n;
  const g = all.getContext("2d")!;
  for (let i = 0; i < FRAME.n; i++) {
    drawShader("film", one, 0, numbers({ scene, when: 1 + i * 2.4 }));
    g.drawImage(one, 42, 0, FRAME.w, FRAME.h, i * FRAME.w, 0, FRAME.w, FRAME.h);
  }
  rolls.set(scene, all);
  return all;
}
function strip(scene: number) {
  const url = strips.get(scene) ?? `url(${roll(scene).toDataURL("image/jpeg", 0.86)})`;
  strips.set(scene, url);
  return url;
}
/** What to paint each shot's clips with. Empty until there's somewhere to paint them. */
export function useStrips() {
  const [all, set] = useState<string[]>([]);
  useEffect(() => {
    // The shader compiles in the background. Drawing before it's ready would cache an empty strip for good.
    let live = true;
    shaderReady("film").then(() => live && set([0, 1, 2, 3, 4].map(strip)));
    return () => { live = false; };
  }, []);
  return all;
}

/** A soundtrack, drawn: `n` bars, `gap` apart, in a lane this tall. Rounded, so server and client agree. */
export const wave = (n: number, gap: number, tall: number, loud: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => {
    const h = Math.max(1.4, loud(i) * (tall - 8));
    return `M${(i * gap + 1.5).toFixed(1)} ${(tall / 2 - h / 2).toFixed(1)}v${h.toFixed(1)}`;
  }).join("");
export const music = (i: number) => (0.16 + 0.5 * Math.abs(Math.sin(i * 0.21)) * Math.abs(Math.sin(i * 0.047 + 1)) + 0.34 * hash(i + 3)) * Math.min(1, i / 14 + 0.2);

/** Some music, for the bottom of a timeline. */
export const SOUND = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="30"><path d="${wave(200, 3, 30, music)}" stroke="#65caaa" stroke-width="1.5" stroke-linecap="round" opacity=".85"/></svg>`)}")`;

export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

/** A frame, as a picture. Empty until there's somewhere to draw it. */
export function useStills(shots: Shot[]) {
  const [all, set] = useState<string[]>([]);
  useEffect(() => {
    // Same as the strips: wait for the shader, or the stills come out black.
    let live = true;
    shaderReady("film").then(() => {
      if (!live) return;
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 180;
      set(shots.map((s) => {
        drawShader("film", c, 0, numbers(s));
        return `url(${c.toDataURL("image/jpeg", 0.88)})`;
      }));
    });
    return () => { live = false; };
  }, [shots]);
  return all;
}

/** A clip's thumbnails, in whatever color it is just now. */
export function Thumbs({ stage, w, h, scene, look, amount }: { stage: Stage<any>; w: number; h: number; scene: number; look: () => Look; amount: () => number }) {
  const ref = useRef<HTMLCanvasElement>(null), one = useRef<HTMLCanvasElement>(null), had = useRef("");
  useFrame(stage, () => {
    const c = ref.current!, k = fit(c, w, h, stage.zoom, 700), l = look(), a = Math.round(clamp(amount(), 0, 1) * 50) / 50;
    const key = `${c.width} ${a} ${a ? Object.values(l).flat().map((n) => n.toFixed(2)).join() : ""}`;
    if (key === had.current) return;
    had.current = key;
    const pic = (one.current ??= document.createElement("canvas")), g = c.getContext("2d")!;
    pic.height = Math.round(h * k);
    pic.width = Math.round(pic.height * 1.2);
    // Grain that fine only turns to noise at this size.
    for (let n = 0; n * pic.width < c.width; n++) {
      drawShader("film", pic, 0, numbers({ scene, when: 1 + n * 2.4, look: { ...l, grain: 0 }, amount: a, zoom: 1 }));
      g.drawImage(pic, n * pic.width, 0);
    }
  });
  return <canvas ref={ref} aria-hidden className="absolute left-0 top-0 max-w-none" style={{ width: w, height: h }} />;
}

export const Pause = () => (
  <>
    <svg aria-hidden viewBox="0 0 24 24" width={17} height={17} className="group-data-[on=true]/play:hidden"><path d="M8 5.2v13.6c0 .7.7 1.1 1.3.7l10.2-6.8c.5-.3.5-1.1 0-1.4L9.3 4.5C8.7 4.1 8 4.5 8 5.2Z" fill="currentColor" /></svg>
    <svg aria-hidden viewBox="0 0 24 24" width={17} height={17} className="hidden group-data-[on=true]/play:block"><path d="M7 5h3.4v14H7ZM13.6 5H17v14h-3.4Z" fill="currentColor" /></svg>
  </>
);
export const Playhead = ({ ref }: { ref: Ref<HTMLDivElement> }) => (
  <div ref={ref} className="absolute -left-px top-0 z-[4] h-full w-[2px] bg-white">
    <svg viewBox="0 0 12 10" width={12} height={10} className="absolute -left-[5px] top-0"><path d="M1 0h10a1 1 0 0 1 1 1v2L6.7 9.2a1 1 0 0 1-1.4 0L0 3V1a1 1 0 0 1 1-1Z" fill="#fff" /></svg>
  </div>
);

/* The window. */

const ARROW = "M1.5 1.5v16.2l3.9-3.6 2.6 6 3.1-1.3-2.6-5.9 5.5-.3Z";
/** What the script's pointing with. */
function Arrow({ stage }: { stage: Stage<any> }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const f: Finger = stage.sim.finger, s = ref.current!.style;
    s.opacity = stage.mode === "demo" && !motion.reduced ? String(clamp(f.o.x, 0, 1)) : "0";
    s.transform = `translate(${f.x.x}px, ${f.y.x}px) scale(${1 - f.p.x * 0.1})`;
  });
  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute -left-[1.5px] -top-[1.5px] z-30 origin-top-left opacity-0">
      <svg viewBox="0 0 16 22" width={17} height={23} className="overflow-visible drop-shadow-[0_2px_3px_rgba(0,0,0,.5)]"><path d={ARROW} fill="#000" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
    </span>
  );
}

/** A key, the way Cardboard writes one next to what it does. */
export const Key = ({ children, dark = false }: { children: ReactNode; dark?: boolean }) => (
  <kbd className={`font-sans text-[11px] font-medium ${dark ? "text-black/60" : "text-[#8f8f8f]"}`}>{children}</kbd>
);

/** The editor, with one project open. `rail` is the column of tools down the left. */
export function Win({ stage, name, scene = 0, thumb, rail = true, box, children }: { stage: Stage<any>; name: string; scene?: number; /** What to paint on its tab, if it isn’t footage. */ thumb?: string; rail?: boolean; box?: Ref<HTMLDivElement>; children: ReactNode }) {
  const pictures = useStrips();
  return (
    <Box>
      <div
        ref={box}
        className="absolute overflow-hidden rounded-[12px] bg-[#151515] text-[13px] leading-[1.4] text-[#ededed] shadow-[0_0_0_1px_#000,0_50px_90px_-30px_rgba(0,0,0,.8),0_16px_36px_-16px_rgba(0,0,0,.6)]"
        style={{ left: WIN.x, top: WIN.y, width: WIN.w, height: WIN.h }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex items-center bg-[#0a0a0a] pl-[16px] pr-[10px] text-[12px]" style={{ height: BAR }}>
          <span className="flex gap-[8px]">{[0, 1, 2].map((i) => <span key={i} className="size-[11px] rounded-full bg-[#3d3d3d]" />)}</span>
          <span className="ml-[20px] flex items-center gap-[7px] text-[#a0a0a0]"><Icon d={GLYPHS.grid} size={13} />Dashboard</span>
          <span className="mx-[14px] h-[14px] w-px bg-white/10" />
          <span className="flex h-[26px] items-center gap-[8px] rounded-[8px] bg-[#232323] pl-[8px] pr-[10px] shadow-[inset_0_0_0_1px_#ffffff14]">
            <span className="h-[12px] w-[21px] rounded-[3px] bg-[#444]" style={{ background: thumb ?? (pictures[scene] && `${pictures[scene]} 0 0 / auto 100%`) }} />
            {name}
            <Icon d={GLYPHS.close} size={11} className="text-[#8f8f8f]" />
          </span>
          <Icon d={GLYPHS.plus} size={14} className="ml-[12px] text-[#a0a0a0]" />
          <span className="ml-auto flex items-center gap-[8px]">
            <span className="px-[8px] text-[#a0a0a0]">Share</span>
            <span className="flex h-[24px] items-center gap-[7px] rounded-[7px] bg-[#fefefe] px-[10px] font-medium text-black">Export<span className="text-[10px] text-black/55">⌘E</span></span>
          </span>
        </div>
        {rail && (
          <div aria-hidden className="pointer-events-none absolute left-0 flex flex-col items-center gap-[19px] bg-[#0a0a0a] pt-[15px] text-[#a0a0a0]" style={{ top: BAR, width: RAIL, height: TOOLS - BAR }}>
            {(["folder", "grid", "music", "captions", "type", "effects"] as const).map((g) => <Icon key={g} d={GLYPHS[g]} size={15} width={1.6} />)}
          </div>
        )}
        {children}
        <span aria-hidden className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] shadow-[inset_0_0_0_1px_#ffffff1c]" />
      </div>
      <Arrow stage={stage} />
    </Box>
  );
}

/** The chat, down the right: what was asked for, and whatever's been said since. */
export function Chat({ name, says, children }: { name: string; says: ReactNode; children: ReactNode }) {
  return (
    <div className="absolute bottom-0 right-0 flex flex-col bg-[#151515] px-[14px] text-[13px] leading-[1.45] shadow-[-1px_0_#0a0a0a]" style={{ left: MAIN, top: BAR }}>
      <div aria-hidden className="pointer-events-none -mx-[4px] flex h-[46px] shrink-0 items-center gap-[12px] text-[#a0a0a0]">
        <span className="flex h-[26px] items-center rounded-[8px] bg-[#232323] px-[10px] text-[12px] text-[#ededed]">{name}</span>
        <Icon d={GLYPHS.history} size={15} className="ml-auto" />
        <Icon d={GLYPHS.plus} size={15} className="mr-[4px]" />
      </div>
      <div className="mt-[2px] w-fit max-w-[222px] shrink-0 self-end rounded-[14px] bg-[#2b2b2b] px-[12px] py-[8px] text-[12.5px]">{says}</div>
      {children}
    </div>
  );
}
export const Composer = () => (
  <div aria-hidden className="pointer-events-none -mx-[4px] mb-[10px] shrink-0 rounded-[14px] bg-[#2a2a2a] px-[12px] pb-[8px] pt-[10px] text-[#8f8f8f] shadow-[inset_0_0_0_1px_#3a3a3a]">
    Describe the edit…
    <span className="mt-[12px] flex h-[26px] items-center gap-[12px] text-[12px]">
      <Icon d={GLYPHS.clip} size={15} />
      <span className="flex items-center gap-[5px]"><Icon d={GLYPHS.spark} size={13} />Auto</span>
      <svg viewBox="0 0 16 16" width={14} height={14} fill="none" strokeWidth={2} className="ml-auto -rotate-90"><circle cx={8} cy={8} r={6} stroke="#4a4a4a" /><circle cx={8} cy={8} r={6} stroke="#f7d154" pathLength={1} strokeDasharray=".32 1" strokeLinecap="round" /></svg>
      <span className="grid size-[26px] place-items-center rounded-full bg-[#4a4a4a] text-[#151515]"><Icon d={GLYPHS.up} size={14} width={2.2} /></span>
    </span>
  </div>
);

/** Seconds along the top of the timeline. */
export function Ruler({ pps, every = 5, upTo = 60, from = HEAD, w = MAIN, children }: { pps: number; every?: number; upTo?: number; from?: number; w?: number; children?: ReactNode }) {
  return (
    <div aria-hidden className="absolute left-0 overflow-hidden bg-[#2e2e2e]" style={{ top: RULER, width: w, height: LANES - RULER }}>
      <div className="absolute inset-y-0 right-0" style={{ left: from, background: `repeating-linear-gradient(90deg, #ffffff38 0 1px, transparent 1px ${pps}px) 0 0 / 100% 5px no-repeat, repeating-linear-gradient(90deg, #ffffff4d 0 1px, transparent 1px ${pps * every}px) 0 0 / 100% 9px no-repeat` }}>
        {Array.from({ length: Math.floor(upTo / every) }, (_, i) => (
          <span key={i} className="absolute bottom-[3px] text-[10px] leading-none tabular-nums text-[#a8a8a8]" style={{ left: i * every * pps + (i ? 0 : 4), translate: i ? "-50%" : "" }}>{i * every}s</span>
        ))}
      </div>
      {children}
    </div>
  );
}

/** What a track's called. */
export const Track = ({ icon, name, top, h }: { icon: string; name: string; top: number; h: number }) => (
  <div aria-hidden className="pointer-events-none absolute left-0 flex items-center gap-[7px] bg-[#272727] pl-[12px] text-[11px] text-[#b4b4b4]" style={{ top, height: h, width: HEAD - 1 }}>
    <Icon d={icon} size={12} />{name}
  </div>
);

/** A ring that isn't cut off by anything, on any of these greys. */
export const FOCUS = "outline-none focus-visible:shadow-[0_0_0_2px_#151515,0_0_0_4px_#8ab3fa]!";
/** An icon you can press. */
export const ICONIC = `grid size-[28px] shrink-0 place-items-center rounded-[7px] text-[#c9c9c9] transition-colors duration-100 hover:bg-white/8 hover:text-white active:bg-white/12 ${FOCUS}`;

/** What a row of dials needs from whatever it's for. */
export interface Dials { gripped: number; point(k: number): void; flip(k: number): void; set(k: number, x: number): void; read(k: number): number }
type At = (name: string) => (e: Element | null) => void;

/** On or off, inside a `group/row` that knows which. */
export const Tick = () => (
  <span className="grid size-[15px] shrink-0 place-items-center rounded-[4px] text-black shadow-[inset_0_0_0_1.5px_#6f6f6f] transition-colors duration-100 group-data-[on=true]/row:bg-[#ededed] group-data-[on=true]/row:shadow-none">
    <Icon d={GLYPHS.check} size={11} width={3} className="opacity-0 group-data-[on=true]/row:opacity-100" />
  </span>
);

/** Point at one, or tab to it, and it'll show you what it does. */
export const pointing = (stage: Stage<any>, k: number) => ({
  onPointerEnter: () => (stage.sim as Dials).point(k),
  onPointerLeave: () => (stage.sim as Dials).point(-1),
  onFocus: () => (stage.sim as Dials).point(k),
  onBlur: () => (stage.sim as Dials).point(-1),
});

/** Something there can be more or less of. The whole row is the slider, so you don't have to aim. */
export function Dial({ stage, k, name, note, use, at }: { stage: Stage<any>; k: number; name: string; note?: string; /** What its switch does. */ use: string; at: At }) {
  const bar = useRef<HTMLDivElement>(null);
  const sim = () => stage.sim as Dials;
  const drag = useDrag(stage, { down: () => (sim().gripped = k), up: () => (sim().gripped = -1) });
  /** Straight from the pointer: the row's as wide as it looks. */
  const slide = (x: number) => {
    const r = bar.current!.getBoundingClientRect();
    sim().set(k, (x - r.left) / r.width);
  };
  return (
    <div ref={at(`row${k}`)} className="group/row flex items-center gap-[4px]" {...pointing(stage, k)}>
      <button ref={at(`sw${k}`)} type="button" role="switch" aria-checked aria-label={use} onClick={click(stage, () => sim().flip(k))} className={`${ICONIC} size-[30px]!`}><Tick /></button>
      <div
        ref={(e) => {
          bar.current = e;
          at(`bar${k}`)(e);
        }}
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        {...drag}
        onPointerDown={(e) => {
          drag.onPointerDown(e);
          if (sim().gripped === k) slide(e.clientX);
        }}
        onPointerMove={(e) => sim().gripped === k && slide(e.clientX)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -0.05, ArrowDown: -0.05, ArrowRight: 0.05, ArrowUp: 0.05 }[e.key];
          if (!by) return;
          e.preventDefault();
          e.stopPropagation();
          stage.takeOver();
          sim().set(k, sim().read(k) + by);
        }}
        className={`relative flex h-[30px] flex-1 cursor-ew-resize touch-none items-center justify-between overflow-hidden rounded-[8px] bg-[#232323] px-[10px] text-[12px] transition-shadow duration-100 group-data-[solo=true]/row:shadow-[inset_0_0_0_1px_#ffffff2e] ${FOCUS}`}
      >
        <span ref={at(`fill${k}`)} aria-hidden className="absolute inset-0 origin-left bg-[#3d3d3d]" />
        <span className="relative group-data-[on=false]/row:text-[#8f8f8f]">{name}{note && <span className="ml-[6px] text-[#8f8f8f]">{note}</span>}</span>
        <span ref={at(`val${k}`)} className="relative tabular-nums text-[#b4b4b4] group-data-[on=false]/row:text-[#8f8f8f]">0%</span>
      </div>
    </div>
  );
}
