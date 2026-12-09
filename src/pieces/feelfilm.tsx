"use client";
import { useRef } from "react";
import { useFrame } from "@/engine/hooks";
import { bezier, clamp, easeOut, lerp } from "@/engine/math";
import type { Stage } from "@/engine/stage";

/*
 * A launch film, as a motion graphic: five moves and a spare, each one a function of how long it's been going.
 * Ask about any moment and it'll tell you where everything is, so it can be played, scrubbed or measured.
 */

export const FILM = { w: 432, h: 243 };
export const MOVES = [
  { name: "Title", long: 0.76 },
  { name: "Button", long: 0.66 },
  { name: "Press", long: 0.86 },
  { name: "Fill", long: 0.95 },
  { name: "Logo", long: 0.86 },
  { name: "Out today", long: 0.7 },
];

const ONE = ["Every", "button", "works."], TWO = ["Some", "feel", "better."];
/** Where the full stop goes. */
const DOT = { x: 302, y: 151, d: 21 };

const rise = bezier([0.2, 0.85, 0.2, 1]);
const leave = bezier([0.5, 0, 0.9, 0.5]);
/** Starts hard, and lands softly. */
const sweep = bezier([0.6, 0, 0.1, 1]);
const part = (t: number, from: number, long: number) => clamp((t - from) / long, 0, 1);
const sprung = (t: number, response: number, z: number) => {
  if (t <= 0) return 0;
  const w = (2 * Math.PI) / response, d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
};

/** Where everything is, given how many seconds into each move it's got. */
function pose([title, button, press, fill, logo, out]: number[]) {
  /* Words come up from under a line, one after another, and go out over the top of it. 1 is under it, and -1 is gone. */
  const one = ONE.map((_, k) => 1 - rise(part(title, k * 0.07, 0.6)) - leave(part(press, 0.08 + k * 0.035, 0.22)));
  const two = TWO.map((_, k) => 1 - rise(part(press, 0.24 + k * 0.05, 0.5)));
  const lift = sweep(part(button, 0, 0.42));
  /* One shape all the way through. It's a button, then it's the whole frame, then it's a full stop. */
  const born = sprung(button - 0.04, 0.4, 0.62);
  const down = press < 0.1 ? easeOut(part(press, 0, 0.1)) : 1 - sprung(press - 0.1, 0.34, 0.5);
  const size = lerp(0.3, 1, born) * (1 - 0.14 * down);
  const grow = sweep(part(fill, 0, 0.54)), shrink = sweep(part(logo, 0, 0.6));
  /* The name makes room for what's under it. */
  const up = 17 * sweep(part(out, 0, 0.5));
  const late = Math.max(0, logo - 0.4), dot = DOT.d * (1 - 0.3 * Math.exp(-late * 9) * Math.sin(late * 20));
  const w = lerp(lerp(126 * size, FILM.w + 4, grow), dot, shrink), h = lerp(lerp(46 * size, FILM.h + 4, grow), dot, shrink);
  return {
    one, two, lift, size, up,
    x: lerp(FILM.w / 2, DOT.x, shrink),
    y: lerp(lerp(158, FILM.h / 2, grow), DOT.y, shrink) - up,
    w, h,
    r: (Math.min(w, h) / 2) * Math.max(1 - grow, shrink),
    on: part(button, 0.02, 0.08),
    /** It's still a button. */
    label: part(button, 0.06, 0.1) * (1 - part(fill, 0, 0.1)),
    shade: part(button, 0.04, 0.2) * (1 - grow),
    ring: part(press, 0.1, 0.5),
    count: Math.round(40 * easeOut(part(fill, 0.2, 0.7))),
    big: lerp(0.7, 1, rise(part(fill, 0.16, 0.6))),
    seen: part(fill, 0.16, 0.14) * (1 - part(logo, 0, 0.12)),
    under: rise(part(fill, 0.34, 0.55)),
    name: rise(part(logo, 0.12, 0.66)),
    said: rise(part(out, 0.08, 0.6)),
  };
}

/* How much of the picture changes. */

/** Everything on screen, as boxes. */
function boxes(p: ReturnType<typeof pose>) {
  const word = (k: number, w: number, y: number) => ({ x: 0, y: y + k * 46 - p.lift * 26, w, h: 30, o: 0.5 * (1 - Math.min(1, Math.abs(k))) });
  return [
    ...p.one.map((k, i) => word(k, [92, 122, 112][i], 121)),
    ...p.two.map((k, i) => word(k, [92, 76, 122][i], 121)),
    { x: p.x, y: p.y, w: p.w, h: p.h, o: p.on },
    { x: 216, y: 110, w: 150 * p.big, h: 100 * p.big, o: 0.6 * p.seen },
    { x: 216, y: 190 - p.under * 14, w: 130, h: 16, o: 0.4 * p.under * p.seen },
    { x: p.name * 16, y: 130 - p.up, w: 160, h: 70, o: 0.5 * p.name },
    { x: 0, y: 200 - p.said * 30, w: 110, h: 24, o: 0.5 * p.said },
  ];
}
const FPS = 60;
/** For each move, how much changes from one frame to the next. */
const CHANGE = MOVES.map((m, i) => {
  const at = (t: number) => boxes(pose(MOVES.map((x, j) => (j < i ? x.long : j > i ? 0 : t))));
  const all: number[] = [0];
  for (let f = 1; f <= Math.round(m.long * FPS); f++) {
    const a = at((f - 1) / FPS), b = at(f / FPS);
    all.push(b.reduce((n, y, k) => {
      const x = a[k], o = Math.max(x.o, y.o);
      return n + o * ((Math.abs(y.x - x.x) + Math.abs(y.w - x.w)) * y.h + (Math.abs(y.y - x.y) + Math.abs(y.h - x.h)) * y.w) + Math.abs(y.o - x.o) * y.w * y.h;
    }, 0));
  }
  // Each frame gets a little of its neighbours, or it's all spikes.
  for (let n = 0; n < 3; n++) all.forEach((v, f) => (all[f] = ((all[f - 1] ?? 0) + 2 * v + (all[f + 1] ?? 0)) / 4));
  return all;
});
const most = Math.max(...CHANGE.flat());
/** The same, from nothing to one, with the quiet ones brought up the way a waveform does it. */
export const LEVEL = CHANGE.map((all) => all.map((v, f) => (v / most) ** 0.34 * clamp(Math.min(f, all.length - 1 - f) / 4, 0, 1)));
/** When each one's at its fastest. That's the moment you notice. */
export const HIT = CHANGE.map((all) => all.indexOf(Math.max(...all)) / FPS);

/** The film, at whatever moment it's asked for. */
export function FeelFilm({ stage, read, drift }: { stage: Stage<any>; /** Seconds into each move. */ read: () => number[]; /** How long the background's been going, if it's got one. */ drift?: () => number | null }) {
  const el = useRef<Record<string, HTMLElement | null>>({}), had = useRef("");
  const at = (name: string) => (e: HTMLElement | null) => void (el.current[name] = e);
  useFrame(stage, () => {
    const u = read().map((t, i) => clamp(t, 0, MOVES[i].long)), far = drift?.() ?? null, key = [...u, far ?? -1].map((t) => t.toFixed(4)).join();
    if (key === had.current) return;
    had.current = key;
    const p = pose(u), e = el.current;
    e.dots!.style.visibility = far === null ? "hidden" : "";
    if (far !== null) e.dots!.style.transform = `translate(${((far * 26) % 24).toFixed(2)}px, ${((far * 15) % 24).toFixed(2)}px)`;
    const put = (name: string, x: number, y: number, k = 1) => void (e[name]!.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) translate(-50%, -50%) scale(${k.toFixed(4)})`);
    const fade = (name: string, o: number) => void (e[name]!.style.opacity = o.toFixed(3));
    [p.one, p.two].forEach((line, n) => line.forEach((k, i) => (e[`w${n}${i}`]!.style.transform = `translateY(${(k * 118).toFixed(2)}%)`)));
    e.lines!.style.transform = `translateY(${(-26 * p.lift).toFixed(2)}px)`;
    const l = p.x - p.w / 2, t = p.y - p.h / 2;
    e.shape!.style.clipPath = `inset(${t.toFixed(2)}px ${(FILM.w - l - p.w).toFixed(2)}px ${(FILM.h - t - p.h).toFixed(2)}px ${l.toFixed(2)}px round ${p.r.toFixed(2)}px)`;
    fade("shape", p.on);
    put("shade", p.x, p.y + 11, p.size);
    fade("shade", p.shade * 0.5);
    put("label", p.x, p.y, p.size);
    fade("label", p.label);
    put("ring", p.x, p.y, 1 + 0.28 * easeOut(p.ring));
    fade("ring", p.ring > 0 && p.ring < 1 ? 0.55 * (1 - p.ring) : 0);
    put("big", FILM.w / 2, 110, p.big);
    fade("big", p.seen);
    if (e.big!.textContent !== String(p.count)) e.big!.textContent = String(p.count);
    put("under", FILM.w / 2, 204 - p.under * 14);
    fade("under", p.seen * p.under);
    e.name!.style.transform = `translate(${(-16 * (1 - p.name)).toFixed(2)}px, ${(-p.up).toFixed(2)}px)`;
    e.out!.style.transform = `translateY(${((1 - p.said) * 115).toFixed(2)}%)`;
    // It's behind the orange until the orange goes.
    e.name!.style.visibility = u[4] > 0 ? "" : "hidden";
    e.lines!.style.visibility = u[4] > 0 ? "hidden" : "";
  });
  const line = "absolute inset-x-0 top-[98px] flex justify-center gap-[9px] text-[41px] font-semibold leading-[46px] tracking-[-.048em]";
  const words = (n: number, all: string[]) => (
    <p className={line}>
      {all.map((w, i) => <span key={w} className="-mx-[4px] -my-[4px] overflow-hidden px-[4px] py-[4px]"><span ref={at(`w${n}${i}`)} className="block">{w}</span></span>)}
    </p>
  );
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-[#f5f0e6] text-[#17130e]">
      <div ref={at("dots")} className="absolute -inset-[24px] opacity-[.16]" style={{ backgroundImage: "radial-gradient(#17130e 1.7px, transparent 2.2px)", backgroundSize: "24px 24px" }} />
      <div ref={at("lines")}>{words(0, ONE)}{words(1, TWO)}</div>
      <span ref={at("name")} className="absolute right-[146px] top-[70px] text-[104px] font-bold leading-none tracking-[-.065em]">Feel</span>
      <span className="absolute inset-x-0 top-[174px] flex justify-center overflow-hidden"><span ref={at("out")} className="pb-[3px] text-[24px] font-medium leading-[30px] tracking-[-.03em]">Out today</span></span>
      <span ref={at("shade")} className="absolute left-0 top-0 h-[34px] w-[108px] rounded-full bg-[#ff5c2b] blur-[13px]" />
      <span ref={at("ring")} className="absolute left-0 top-0 h-[46px] w-[126px] rounded-full border-[2px] border-[#ff5c2b]" />
      <div ref={at("shape")} className="absolute inset-0 bg-[#ff5c2b]" />
      <span ref={at("label")} className="absolute left-0 top-0 whitespace-nowrap text-[17px] font-semibold leading-none tracking-[-.015em] text-white">Press me</span>
      <span ref={at("big")} className="absolute left-0 top-0 text-[132px] font-bold leading-none tracking-[-.06em] tabular-nums text-white">0</span>
      <span ref={at("under")} className="absolute left-0 top-0 whitespace-nowrap text-[19px] font-medium leading-none tracking-[-.02em] text-white">things to press</span>
    </div>
  );
}
