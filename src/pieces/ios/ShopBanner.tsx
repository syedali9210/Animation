"use client";
import { useMemo, useRef, type ReactNode } from "react";
import { norm } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { BANNER, BISCUIT, CODE, GLASS, HEAD, TEA, type ShopSim } from "../shop";
import { inner, keys, mix, Move, overshoot, Pic, Sf, sprung, Swap, Tap, useAlone, usePaint, useTouch, type Pose } from "./kit";
import { SIGNS } from "./letters";
import { WORLDS, type World } from "./menu";
import { dice, Neon, Rain, Slab, Sketch, Steam, Syrup, Town } from "./signs";

/* The big picture at the top, one for each tab. */

type At = { stage: Stage<ShopSim> };
const SAG = `path("M0 0H402V${BANNER - 22}Q201 ${BANNER + 22} 0 ${BANNER - 22}Z")`, OVER = 700;
const SAG_DOWN = `path("M0 0H402V${OVER + BANNER - 22}Q201 ${OVER + BANNER + 22} 0 ${OVER + BANNER - 22}Z")`;

/** A wall that the new paint is still spreading over, from wherever you tapped. */
export function Coat({ stage, y, className = "", children }: At & { /** How far down the screen this starts. */ y: (s: ShopSim) => number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const s = stage.sim, clip = s.paint.done || motion.reduced ? "" : `circle(${(1250 * s.paint.x).toFixed(1)}px at ${s.spill}px ${(88 - y(s)).toFixed(1)}px)`;
    if (ref.current!.style.clipPath !== clip) ref.current!.style.clipPath = clip;
  });
  return <div ref={ref} className={`absolute inset-0 ${className}`}>{children}</div>;
}

const Wall = ({ color }: { color: string }) => <div className="absolute inset-x-0 bottom-0" style={{ top: -OVER, background: color, clipPath: SAG_DOWN }} />;
const Sag = ({ children }: { children: ReactNode }) => <div className="pointer-events-none absolute inset-0" style={{ clipPath: SAG }}>{children}</div>;

/** Sunrays, turning slowly. */
export function Rays({ stage, color, x, y, reach = 500, still = false }: { stage: Stage<any>; color: string; x: number; y: number; reach?: number; still?: boolean }) {
  return <Move stage={stage} to={(s) => ({ r: still || motion.reduced ? 0 : s.t * 3.2 })} className="absolute rounded-full" style={{ left: x - reach, top: y - reach, width: reach * 2, height: reach * 2, background: `repeating-conic-gradient(from -5.6deg, ${color} 0 11.25deg, transparent 0 22.5deg)` }} />;
}

/** Comes in from the side and settles. */
const swing = (s: ShopSim, wait: number, x: number, y: number): Pose => {
  const p = sprung(s.here - wait, 0.6, 0.68), u = 1 - p;
  return { x: x * u, y: y * u, r: x * 0.12 * u, o: p * 1.4 };
};
/** Gives a little hop every few seconds, as if it can't wait. */
const bob = (s: ShopSim): Pose => {
  const u = motion.reduced || s.here < 3.6 ? 0 : keys(s.here % 3.6, 0, [[0.14, -0.8], [0.2, 1], [0.2, -0.6], [0.3, 0]]);
  return { y: -12 * Math.max(u, 0), sx: 1 - 0.05 * u, sy: 1 + 0.06 * u };
};
const rise = (s: ShopSim, wait: number): Pose => {
  const p = norm(s.here, wait, wait + 0.3);
  return { o: p, y: (1 - p) * 8 };
};

/** A picture that stands somewhere, and moves from there. */
function Prop({ stage, x, y, w, to, children, className = "" }: At & { x: number; y: number; w: number; to: (s: ShopSim) => Pose; children: ReactNode; className?: string }) {
  return <div className="pointer-events-none absolute" style={{ left: x - w / 2, top: y, width: w }}><Move stage={stage} to={to} className={className}><div className="-translate-y-1/2">{children}</div></Move></div>;
}

/* ------------------------------------------------------------- half price */

function Coupon({ stage }: At) {
  const on = stage.sim.coupon;
  const torn = (s: ShopSim): Pose => {
    if (!on) return { o: 1 };
    const p = norm(s.t, s.torn, s.torn + 0.5), e = p * p;
    return { x: 26 * e, y: 130 * e, r: 64 * e, o: 1 - e };
  };
  const bite = (side: "right" | "left") => ({ maskImage: `radial-gradient(circle 5px at ${side} top, transparent 5px, #000 5.5px), radial-gradient(circle 5px at ${side} bottom, transparent 5px, #000 5.5px)`, maskComposite: "intersect" });
  return (
    <div className="absolute inset-x-0 top-[166px] flex justify-center">
      <Move stage={stage} to={(s) => ({ y: -24 * (1 - sprung(s.here - 0.85, 0.5, 0.62)), o: norm(s.here, 0.85, 1.05) })}>
        <Tap stage={stage} onTap={() => stage.sim.use()} disabled={on} label={on ? `${CODE} is on` : `Use ${CODE}, 50% off up to ₹100`} className="relative flex h-[44px] items-center drop-shadow-[0_4px_5px_rgba(58,8,6,.3)]">
          <span className={`flex h-[38px] items-center gap-[5px] bg-white px-[14px] pt-px text-[16px] font-[800] ${on ? "rounded-[10px] text-[#0b8040]" : "rounded-l-[10px] text-[#1c1a19]"}`} style={on ? undefined : bite("right")}>
            {on && <Sf n="check" size={16} width={3.4} className="swap-in" />}{on ? `${CODE} is on` : CODE}
          </span>
          <Move stage={stage} to={torn} className={`origin-bottom-left ${on ? "absolute left-full" : ""}`}>
            <span className="block h-[38px] rounded-r-[10px] bg-white bg-[linear-gradient(#d9cfca_50%,transparent_0)] bg-[length:1.5px_6px] bg-[0_6px] bg-repeat-y pl-[12px] pr-[14px] pt-px text-[15px] font-[800] leading-[38px] text-[#e3231a]" style={bite("left")}>USE</span>
          </Move>
        </Tap>
      </Move>
    </div>
  );
}

const GLINTS = [[0.1, 0.12, 15], [0.9, 0.1, 17], [0.955, 0.36, 10], [0.045, 0.34, 10]];

function Offer({ stage }: At) {
  return (
    <>
      <Sag>
        <div className="absolute inset-0" style={{ maskImage: "radial-gradient(circle 330px at 50% 34%, #000 9%, transparent), linear-gradient(transparent, #000 36%)", maskComposite: "intersect" }}><Rays stage={stage} color={WORLDS.all.ray} x={201} y={70} /></div>
        <div className="absolute left-[-24px] top-[-60px] h-[280px] w-[450px] bg-[radial-gradient(closest-side,#ff6a48b0,#ff6a4838_60%,transparent)]" />
      </Sag>
      <Prop stage={stage} x={18} y={172} w={162} to={(s) => swing(s, 0.5, -150, 30)}>
        <Move stage={stage} to={(s) => ({ r: motion.reduced ? 0 : s.t * 5.1 })}><Pic id="pizza" soon className="w-full drop-shadow-[0_6px_8px_rgba(58,8,6,.4)]" /></Move>
      </Prop>
      <Prop stage={stage} x={342} y={177} w={150} to={(s) => swing(s, 0.6, 150, 30)}>
        <Move stage={stage} to={bob} className="origin-bottom"><Pic id="burger" soon className="w-full drop-shadow-[0_9px_8px_rgba(58,8,6,.36)]" /></Move>
      </Prop>
      <Slab stage={stage} sign={SIGNS.offer} time={(s: ShopSim) => s.here - 0.12} look={{ faces: ["#ffd42a", "#ffffff"], edge: "#3a0806", near: "#6b0e0a", far: "#2a0504", drop: 108, depth: 0.7 }} style={{ left: 30.5, top: -2 }} />
      <Move stage={stage} to={(s) => rise(s, 0.9)} className="pointer-events-none absolute inset-x-0 top-[137px] text-center text-[15px] font-[720] text-white">up to ₹100</Move>
      {GLINTS.map(([x, y, r], i) => (
        <Move key={i} stage={stage} to={(s) => {
          const p = motion.reduced ? 1 : 0.5 - 0.5 * Math.cos(((s.t - i * 0.37) * Math.PI) / 0.9);
          return { s: mix(0.35, 1, p), o: mix(0.35, 1, p) };
        }} className="pointer-events-none absolute" style={{ left: x * 402 - r / 2, top: y * BANNER - r / 2, width: r, height: r }}>
          <svg aria-hidden viewBox="0 0 10 10" className="size-full" fill="#fff"><path d="M5 0Q5 5 10 5Q5 5 5 10Q5 5 0 5Q5 5 5 0Z" /></svg>
        </Move>
      ))}
      <Coupon stage={stage} />
    </>
  );
}

/* -------------------------------------------------------------- late night */

/** Neon never comes on first time, and now and then it stutters. */
const flicker = (t: number, from: number, list: readonly (readonly [number, number])[]) => {
  if (motion.reduced) return 1;
  let u = t - from;
  if (u < 0) return 0;
  for (const [v, secs] of list) {
    if (u < secs) return v;
    u -= secs;
  }
  const lap = 3.2 + 2.4 * dice(Math.floor(u / 4.4), 60), q = u % lap;
  return u > 3 && q > lap - 0.24 ? [0.45, 1, 0.6, 1][Math.floor((q - lap + 0.24) / 0.06)] ?? 1 : 1;
};
const OPENS = [[0.9, 0.06], [0.1, 0.1], [0.8, 0.05], [0.15, 0.16]] as const;
const open = (s: ShopSim) => flicker(s.here, 0.35, OPENS);

function Night({ stage }: At) {
  return (
    <>
      <Sag>
        <Town stage={stage} w={402} h={BANNER} />
        <Move stage={stage} to={(s) => rise(s, 0.3)} className="absolute left-[341px] top-[17px]">
          <svg aria-hidden viewBox="0 0 34 34" width={34} height={34} className="overflow-visible drop-shadow-[0_0_9px_rgba(255,231,166,.6)]" fill="#fff1c9"><path d="M19.5 .2A17 17 0 1 0 33.8 20.5A15.5 15.5 0 0 1 19.5 .2Z" /></svg>
        </Move>
        <Move stage={stage} to={(s) => ({ o: open(s) })} className="absolute left-[-110px] top-[-80px] h-[330px] w-[480px] bg-[radial-gradient(closest-side,#ff3b2f6e,#ff3b2f24_60%,transparent)]" />
      </Sag>
      <Neon stage={stage} sign={SIGNS.open} color="#ff4433" core="#ffcdc9" glow={open} left={22} top={20} />
      <Neon stage={stage} sign={SIGNS.late} color="#ffd84a" core="#fff4cc" glow={(s: ShopSim) => flicker(s.here, 1, [[0.8, 0.05], [0.1, 0.12]])} left={40} top={98} />
      <Prop stage={stage} x={328} y={178} w={188} to={(s) => swing(s, 0.15, 160, 40)}>
        <Pic id="noodles" soon className="w-full drop-shadow-[0_10px_10px_rgba(0,0,0,.45)]" />
      </Prop>
      <Steam stage={stage} w={170} h={170} left={243} top={-10} much={0.9} />
    </>
  );
}

/* ------------------------------------------------------------------- sweet */

function Sweet({ stage }: At) {
  return (
    <>
      <Move stage={stage} to={(s) => ({ o: norm(s.here, 0.25, 0.55) })} className="pointer-events-none absolute inset-0"><Sag>
        <div className="absolute inset-0 bg-[#fff3da]" />
        <div className="absolute inset-0 opacity-70"><Rays stage={stage} color="#ffe4ae" x={130} y={150} /></div>
      </Sag></Move>
      <Prop stage={stage} x={340} y={174} w={176} to={(s) => swing(s, 0.4, 150, 40)}>
        <Move stage={stage} to={bob} className="origin-bottom"><Pic id="gulab" soon className="w-full drop-shadow-[0_8px_9px_rgba(106,58,6,.4)]" /></Move>
      </Prop>
      <Slab stage={stage} sign={SIGNS.sweet} time={(s: ShopSim) => s.here - 0.5} look={{ faces: ["#c4122b"], edge: "#ffffff", near: "#8a0a1d", far: "#5c0512", drop: 220, depth: 0.085 }} style={{ left: -12, top: 78 }} />
      <Syrup stage={stage} w={402} h={BANNER - 8} grown={(s: ShopSim) => overshoot((s.here - 0.35) / 1.1, 0.8)} />
    </>
  );
}

/* -------------------------------------------------------------------- chai */

const RIM_MASK = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 199"><path d="M124.3 19.5A59.9 16.7 0 0 1 4.5 19.5" fill="none" stroke="#000" stroke-width="9"/></svg>`)}")`;
const SAYS = { resting: "", held: "", soaking: "Hold it there", ready: "Now, pull it out", weak: "Quick, it’s going", broken: "Lost it. Have another" };

/** Chai time. Long enough and it's perfect, too long and you lose it. */
function Chai({ stage }: At) {
  const s = stage.sim, alone = useAlone();
  const wet = useRef<HTMLImageElement>(null), dry = useRef<HTMLImageElement>(null), pool = useRef<HTMLDivElement>(null), under = useRef<HTMLDivElement>(null);
  const top = () => HEAD.tall - stage.sim.scroll.x;
  const touch = useTouch(stage, { down: (x, y) => stage.sim.grab(x, y - top()), move: (x, y) => stage.sim.drag(x, y - top()), up: () => stage.sim.drop() });
  usePaint(stage, () => {
    const { sim } = stage, w = sim.wet.x, broken = sim.mood === "broken";
    pool.current!.style.clipPath = sim.inside ? `inset(-600px -600px ${BANNER - TEA.y - 5}px -600px)` : "";
    wet.current!.style.maskImage = `linear-gradient(90deg, transparent ${(100 - w * 100).toFixed(1)}%, #000 ${(100 - w * 78).toFixed(1)}%)`;
    wet.current!.style.opacity = w > 0.01 && !broken ? "1" : "0";
    // Where it broke.
    const e = (100 - w * 100).toFixed(1);
    dry.current!.style.clipPath = broken ? `polygon(0 0, calc(${e}% - 7px) 0, ${e}% 17%, calc(${e}% - 7px) 33%, ${e}% 50%, calc(${e}% - 7px) 67%, ${e}% 83%, calc(${e}% - 7px) 100%, 0 100%)` : "";
  });
  const line = SAYS[s.mood] || (s.dunk === "perfect" ? "Perfect dunk.\n₹10 off your chai" : s.dunk === "waiting" && s.soaked > 0 ? "Too quick, give it a second" : "Dunk the biscuit,\nget ₹10 off your chai");
  const size = { width: BISCUIT.w, height: BISCUIT.h };
  return (
    <>
      <Sag><div className="absolute inset-0 opacity-60"><Rays stage={stage} color={WORLDS.chai.ray} x={TEA.x} y={TEA.y} /></div></Sag>
      <Slab stage={stage} sign={SIGNS.dunk} time={(x: ShopSim) => x.here - 0.35} look={{ faces: ["#ffe9be", "#ffc24a"], edge: "#04261e", near: "#053a2e", far: "#03251d", drop: 230, depth: 0.12 }} style={{ left: -10, top: 0 }} />
      <Move stage={stage} to={(x) => rise(x, 0.7)} className="pointer-events-none absolute left-[22px] top-[130px] w-[190px] whitespace-pre-line text-[16px] font-[630] leading-[18px] text-white"><p role="status"><Swap className="whitespace-pre-line">{line}</Swap></p></Move>
      <Move stage={stage} to={(x) => ({ y: -160 * (1 - sprung(x.here - 0.12, 0.5, 0.62)), o: norm(x.here, 0.12, 0.3) })} className="pointer-events-none absolute" style={{ left: GLASS.x, top: GLASS.y, width: GLASS.w, height: GLASS.h }}>
        <Pic id="chai" soon className="size-full drop-shadow-[0_8px_9px_rgba(0,0,0,.35)]" />
      </Move>
      <Steam stage={stage} w={130} h={150} left={TEA.x - 65} top={TEA.y - 137} much={0.8} on={(x: ShopSim) => x.here > 0.6} />
      <Sketch stage={stage} w={84} h={24} style={{ left: TEA.x - 42, top: TEA.y - 12 }} now={(x: ShopSim) => x.inside && x.soaked > 0 && x.t} draw={(g, x) => {
        for (let i = 0; i < 2; i++) {
          const u = (x.t * 0.9 + i * 0.5) % 1;
          g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - u)})`;
          g.lineWidth = 1.5;
          g.beginPath();
          g.ellipse(42, 12, 40 * (0.5 + 0.5 * u), 11 * (0.5 + 0.5 * u), 0, 0, 7);
          g.stroke();
        }
      }} />
      <div ref={pool} className="pointer-events-none absolute inset-0">
        <div ref={under}>
          <Move stage={stage} to={(x) => {
            const u = norm(x.t, x.sunk, x.sunk + 0.7);
            return { x: x.bx.x - BISCUIT.w / 2, y: x.by.x - BISCUIT.h / 2 + 60 * u * u, r: mix(84, 110, u * u), o: x.sunk > 0 && u < 1 ? 1 : 0 };
          }} className="absolute left-0 top-0" style={size}><Pic id="biscuit" className="size-full [clip-path:inset(0_0_0_44%)] [filter:brightness(.55)_saturate(1.3)]" /></Move>
        </div>
        <Move stage={stage} to={(x) => {
          const u = x.t - x.hopping, hop = motion.reduced || x.hopping < 0 ? 0 : keys(u, 0, [[0.2, -16], [0.18, 0], [0.16, -10], [0.3, 0]]);
          const turn = motion.reduced || x.hopping < 0 ? 0 : keys(u, 0, [[0.2, 14], [0.18, -4], [0.16, 8], [0.3, 0]]);
          const held = x.mood !== "resting" && x.mood !== "broken";
          return { x: x.bx.x - BISCUIT.w / 2, y: x.by.x - BISCUIT.h / 2 + hop, r: x.tilt + turn + (x.mood === "weak" ? Math.sin(x.t * 50) * 3 : 0), s: held ? 1.06 : 1 };
        }} className="absolute left-0 top-0" style={size}>
          <div ref={(e) => { dry.current = e as unknown as HTMLImageElement; }} className="size-full"><Pic id="biscuit" soon className="size-full drop-shadow-[0_4px_4px_rgba(0,0,0,.3)]" /></div>
          <img ref={wet} src="/shop/biscuit.webp" alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full opacity-0 [filter:brightness(.6)_saturate(1.25)]" />
          <button
            type="button" data-sound="none" data-own aria-label="Dunk the biscuit" tabIndex={alone ? undefined : -1}
            className="piece-focus pointer-events-auto absolute -inset-[12px] cursor-grab touch-none rounded-[20px] outline-white! active:cursor-grabbing"
            {...touch}
            onClick={(e) => {
              if (e.detail) return;
              stage.takeOver();
              stage.sim.win();
            }}
          />
        </Move>
      </div>
      <Move stage={stage} to={(x) => ({ o: x.inside ? 1 : 0 })} className="pointer-events-none absolute" style={{ left: GLASS.x, top: GLASS.y, width: GLASS.w, height: GLASS.h, maskImage: RIM_MASK }}><Pic id="chai" className="size-full" /></Move>
    </>
  );
}

/* -------------------------------------------------------------------- shut */

function Shut({ stage }: At) {
  const glow = (s: ShopSim) => flicker(s.t, 0.4, [[0.8, 0.08], [0.1, 0.08], [0.7, 0.08], [0.2, 0.08]]);
  return (
    <>
      <Sag><div className="absolute inset-0 bg-[#160606]" /></Sag>
      <Move stage={stage} to={(s) => ({ r: motion.reduced ? 0 : keys(s.t - 0.8, 0, [[0.35, 7], [0.6, -5], [0.6, 3.4], [0.6, -2], [0.6, 1], [0.6, 0]]) })} className="pointer-events-none absolute left-[91px] top-[8px] h-[180px] w-[220px] origin-top">
        <svg aria-hidden viewBox="0 0 220 180" className="absolute inset-0" fill="none" stroke="#8a7672" strokeWidth={1.5}><path d="M110 0 70 46M110 0l40 46" /></svg>
        <Neon stage={stage} sign={SIGNS.back} color="#ffd84a" core="#fff4cc" glow={glow} left={10} top={50} />
        <Neon stage={stage} sign={SIGNS.six} color="#ff4433" core="#ffcdc9" glow={glow} left={34} top={100} />
      </Move>
      <svg aria-hidden viewBox="0 0 402 30" className="pointer-events-none absolute inset-x-0 top-0 h-[30px] w-full overflow-visible drop-shadow-[0_4px_4px_rgba(0,0,0,.5)]" fill="#b21911">
        <path d={`M0 0H402V12${Array.from({ length: 12 }, (_, i) => `C${402 - i * 33.5 - 1.3} 30.5 ${402 - (i + 1) * 33.5 + 1.3} 30.5 ${402 - (i + 1) * 33.5} 12`).join("")}Z`} />
      </svg>
    </>
  );
}

const HEROES: Record<World, (p: At) => ReactNode> = { all: Offer, night: Night, sweet: Sweet, chai: Chai };
const LABELS: Record<World, string> = { all: "50% off everything, up to ₹100", night: "Open till 4 am", sweet: "Sweet emergency", chai: "Dunk o’clock" };

/** The last banner, on its way out. It got here a long time ago. */
function settle(stage: Stage<ShopSim>) {
  let was: ShopSim, is: ShopSim;
  return inner(stage, (sim) => {
    if (sim !== was) is = new Proxy((was = sim), { get: (s, key) => (key === "here" ? 60 : Reflect.get(s, key, s)) });
    return is;
  });
}

export function Banner({ stage, dim }: At & { dim: (color: string) => string }) {
  const s = stage.sim, Hero = HEROES[s.world], Old = HEROES[s.was], turning = s.was !== s.world, settled = useMemo(() => settle(stage), [stage]);
  return (
    <section aria-label={s.open ? LABELS[s.world] : "Back at 6 am"} className="relative" style={{ height: BANNER }}>
      <Wall color={dim(WORLDS[s.was].body)} />
      {turning && <Move key={`${s.was} going`} stage={stage} to={(x) => ({ y: 14 * norm(x.here, 0, 0.16), o: 1 - norm(x.here, 0, 0.16) })} className="pointer-events-none absolute inset-0"><Old stage={settled} /></Move>}
      <Coat key={s.world} stage={stage} y={(x) => HEAD.tall - x.scroll.x}>
        {turning && <Wall color={dim(WORLDS[s.world].body)} />}
        {s.open ? <Hero stage={stage} /> : <Shut stage={stage} />}
      </Coat>
      {s.raining && <Sag><Rain stage={stage} w={402} h={BANNER} on={(x: ShopSim) => x.scroll.x < 480} /></Sag>}
    </section>
  );
}
