"use client";
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { drawShader, sharpness } from "@/engine/gl";
import { clamp } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { SYSTEM } from "../appkit";
import { fit } from "../claykit";
import { CENTRE, type GoldSim, gramsFor, HERO, keyTitle, MAP, SCALE, words, yOf } from "../gold";
import { act, IPhone, K, Move, placed, pose, rupees, Scroller, smooth, sprung, Tap, useAlone, usePaint, useRev, useTouch, WIDE, Words } from "./kit";
import { ANEK } from "./menu";

/*
 * Near-black, warm white and one grey. The wine is the room the mould stands in, and gold is the only bright thing.
 * Taken from the gold app as it was on its own, before it went into the payments app.
 */
const PAGE = "#0d0b0c", CARD = "#161214", LINE = "rgba(255,255,255,.08)";
const TEXT = "#faf5f0", SOFT = "#baabad", GOLD = "#f5c25c", MELT = "#ffb35c", RISE = "#78d994", WARN = "#ff9e8c";
const IVORY = "#fcf5e8", WINE = "#290912";
/** Figures are wide, cut like the ones on a bar. A browser won’t stretch the system font, so it’s Anek. */
const figure = (size: number): CSSProperties => ({ fontFamily: ANEK, fontSize: size, fontWeight: 600, fontStretch: "118%", letterSpacing: "-0.01em", lineHeight: 1 });

type At = { stage: Stage<GoldSim> };
const TAU = Math.PI * 2;

/* -------------------------------------------------------------------- icons */

/** Drawn on a 24 grid with a round pen. */
function Icon({ d, dots = [], size = 24, weight = 1.7, className = "", style }: { d: string; dots?: [x: number, y: number, r: number][]; size?: number; weight?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" className={className} style={style}>
      <path d={d} stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
      {dots.map(([x, y, r]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill="currentColor" />)}
    </svg>
  );
}
const CHEVRON = "M4.8 8.6 12 15.8 19.2 8.6";
/** A seal with twelve soft points, and a tick in it. */
const SEAL = (() => {
  let d = "";
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * TAU, r = 8.4 + 0.85 * Math.cos(a * 12);
    d += `${i ? "L" : "M"}${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`;
  }
  return `${d}ZM8.6 12.2 10.9 14.5 15.4 9.8`;
})();
const SHIELD = "M12 2.9 19.4 5.8V11.4C19.4 16 16.4 19.4 12 21 7.6 19.4 4.6 16 4.6 11.4V5.8ZM9.5 11.6H14.5V15.4H9.5ZM10.4 11.6V10.2A1.6 1.6 0 0 1 13.6 10.2V11.6";
const ALERT = "M20.6 12A8.6 8.6 0 1 1 3.4 12 8.6 8.6 0 1 1 20.6 12ZM12 7.4V12.8";

/** A finished bar, small. */
function TinyBar({ width = 13, style }: { width?: number; style?: CSSProperties }) {
  const dark = "rgba(115,66,13,.6)", w = Math.max(0.6, width * 0.045);
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width, height: width * 1.63, borderRadius: width * 0.17, background: "linear-gradient(135deg,#ffe599,#db9933 50%,#9e611a)", ...style }}>
      <span className="absolute" style={{ inset: width * 0.13, borderRadius: width * 0.1, border: `${w}px solid ${dark}` }} />
      <span className="absolute left-1/2 -translate-x-1/2 rounded-full" style={{ top: width * 0.36, width: width * 0.42, height: width * 0.42, border: `${w}px solid ${dark}` }} />
    </span>
  );
}

/* ---------------------------------------------------------------- the stage */

/*
 * The flat art the stage presses into metal: the face of a finished bar on the left, and the mould’s display to the
 * right of it, set again whenever what it says changes.
 */
function words2d(g: CanvasRenderingContext2D, s: string, x: number, y: number, weight: number, size: number, o: { tracking?: number; align?: CanvasTextAlign; color?: string } = {}) {
  const { tracking = 0, align = "center", color = "#fff" } = o;
  g.font = `${weight} ${size}px ${SYSTEM}`;
  g.letterSpacing = `${tracking}px`;
  g.textAlign = align;
  g.textBaseline = "alphabetic";
  g.fillStyle = color;
  // Placed by the middle of its capitals, as the phone does.
  g.fillText(s, x + (align === "center" ? tracking / 2 : 0), y + size * 0.355);
}
function hallmark(g: CanvasRenderingContext2D) {
  const W = 640, H = 1045, cx = W / 2, cy = H * (1 - 0.655);
  g.fillStyle = "#000";
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.strokeStyle = "#fff";
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(40, 40, W - 80, H - 80, 34);
  g.stroke();
  // A rosette, turned on a lathe.
  g.lineWidth = 2.2;
  for (let ring = 0; ring < 17; ring++) {
    const base = 96 + ring * 7.4, wave = 12 + ring * 0.55;
    g.beginPath();
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * TAU, r = base + wave * Math.cos(a * 16 + ring * 0.36);
      g.lineTo(cx + Math.cos(a) * r, cy - Math.sin(a) * r);
    }
    g.stroke();
  }
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx, cy, 80, 0, TAU);
  g.stroke();
  words2d(g, "1 g", cx, cy, 800, 70);
  words2d(g, "FINE GOLD", cx, H * (1 - 0.315), 700, 54, { tracking: 6 });
  words2d(g, "999.9", cx, H * (1 - 0.235), 600, 64, { tracking: 4 });
  words2d(g, "SN 0418 2261", cx, H * (1 - 0.115), 600, 30, { tracking: 7 });
}
function readout(g: CanvasRenderingContext2D, [left, right, warm]: [string, string, boolean]) {
  g.fillStyle = "#000";
  g.fillRect(640, 0, 512, 131);
  words2d(g, left, 640 + 47, 65.5, 700, 47, { align: "left", color: warm ? "rgb(255,184,92)" : "rgb(255,237,219)" });
  words2d(g, right, 640 + 465, 65.5, 500, 39, { align: "right", color: "rgb(204,168,173)" });
}

/* Where the pointer is, from the middle of the window: the page leans the way a phone would be held. */
const eye = { x: 0, y: 0 };
if (typeof window !== "undefined")
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") Object.assign(eye, { x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 });
  }, { passive: true });

/** The hammer lands: the picture drops 7 points and springs back. */
const jolt = (t: number) => (t < 0.14 || t > 1.4 ? 0 : t < 0.18 ? ((t - 0.14) / 0.04) * 7 : 7 * (1 - sprung(t - 0.18, 0.16, 0.3)));

function Hero({ stage }: At) {
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const atlas = useRef<HTMLCanvasElement | null>(null), said = useRef(""), lean = useRef({ x: 0, y: 0 }), layers = useRef(new Float32Array(24));
  usePaint(stage, () => {
    const s = stage.sim, m = s.mould, st = m.s, c = ref.current!;
    pose(box.current, { y: motion.reduced ? 0 : jolt(s.t - s.joltAt) });
    let a = atlas.current;
    if (!a) {
      a = atlas.current = document.createElement("canvas");
      a.width = 1152;
      a.height = 1045;
      hallmark(a.getContext("2d")!);
      a.dataset.version = "0";
    }
    const now = m.words.join("|");
    if (now !== said.current) {
      said.current = now;
      readout(a.getContext("2d")!, m.words);
      a.dataset.version = String(Number(a.dataset.version) + 1);
    }
    const l = lean.current;
    if (!motion.reduced) {
      l.x += (eye.x * 0.7 - l.x) * 0.06;
      l.y += (-eye.y * 0.5 - l.y) * 0.06;
    }
    layers.current.fill(1);
    m.layers.slice(0, 24).forEach((v, i) => (layers.current[i] = v));
    fit(c, WIDE, HERO, stage.zoom * K, undefined, sharpness());
    drawShader("gold", c, motion.reduced ? 0 : m.clock, {
      u_level: st.level, u_solid: st.solid, u_heat: st.heat, u_head: st.head, u_tail: st.tail, u_lamp: st.lamp, u_lift: st.lift, u_spin: st.spin,
      u_strike: st.strike, u_flash: st.flash, u_focusLow: st.focusLow, u_focusHigh: st.focusHigh, u_focus: st.focus, u_slosh: st.slosh, u_fresh: st.fresh,
      u_count: Math.min(m.layers.length, 24), u_shrink: st.shrink, u_scale: SCALE, u_centre: CENTRE, u_foot: 0.8,
      u_tilt: [clamp(m.tilt.x + l.x, -1, 1), clamp(m.tilt.y + l.y, -1, 1)], u_fly: [st.flyX, st.flyY], u_layers: layers.current,
    }, a);
  });
  return (
    <div className="relative" style={{ height: HERO }}>
      <div ref={box} className="absolute inset-0">
        <canvas ref={ref} aria-hidden className="absolute left-0 top-0" style={{ width: WIDE, height: HERO }} />
      </div>
      <Reader stage={stage} />
      <Handle stage={stage} />
      <Top stage={stage} />
    </div>
  );
}

function Top({ stage }: At) {
  const s = stage.sim, holds = s.amount > 0 && ["pouring", "declined", "paying"].includes(s.phase), left = Math.ceil(s.held);
  return (
    <div className="absolute inset-x-0 top-[66px] flex items-center justify-between px-[20px]" style={{ color: TEXT }}>
      <div className="flex min-h-[44px] flex-col justify-center gap-[2px]">
        <h2 className="text-[22px] font-semibold leading-[26px]">Gold</h2>
        <p className="flex items-center gap-[5px] whitespace-nowrap text-[13px] font-medium leading-[16px] tabular-nums" style={{ color: "rgba(250,245,240,.86)" }}>
          <span aria-hidden className="size-[6px] rounded-full transition-colors duration-200" style={{ background: s.offline ? SOFT : holds ? MELT : RISE }} />
          <Words>{s.offline ? `${rupees(s.price)} per g, at 9:12` : `${rupees(s.price)} per g`}</Words>
          {holds && <span style={{ color: MELT }}>held {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>}
        </p>
      </div>
      <Move
        stage={stage}
        to={(x) => {
          const t = x.t - x.bumpedAt;
          return { s: t < 0 || t > 1.5 || motion.reduced ? 1 : t < 0.12 ? 1 + 0.18 * smooth(t / 0.12) : 1 + 0.18 * (1 - sprung(t - 0.12, 0.3, 0.45)) };
        }}
      >
        <Tap stage={stage} onTap={() => stage.sim.open("locker")} label={`Locker, ${s.bars} finished ${s.bars === 1 ? "bar" : "bars"}`} className="flex h-[44px] items-center rounded-full">
          <span className="flex h-[40px] items-center gap-[8px] rounded-full px-[14px]" style={{ background: "rgba(0,0,0,.34)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.14)" }}>
            <TinyBar width={12} />
            <span className="text-[17px] font-semibold tabular-nums">{s.bars}</span>
          </span>
        </Tap>
      </Move>
    </div>
  );
}

/** Touch the gold to read what each layer was. */
function Reader({ stage }: At) {
  const el = useRef<HTMLDivElement>(null);
  // Touches come in screen points; the bar is in the page, which may have scrolled.
  const at = (x: number, y: number) => stage.sim.touchBar(x, y + stage.sim.feed.x);
  const touch = useTouch(stage, { down: at, move: at, up: () => stage.sim.leaveBar() });
  usePaint(stage, () => {
    const s = stage.sim, top = yOf(s.grams), d = el.current!;
    const css = `${top.toFixed(1)}px`, tall = `${Math.max(1, MAP.floor - top).toFixed(1)}px`;
    if (d.style.top !== css) d.style.top = css;
    if (d.style.height !== tall) d.style.height = tall;
    d.style.pointerEvents = s.canRead ? "" : "none";
  });
  const s = stage.sim, r = s.purchases[s.reading];
  return (
    <div
      ref={el} data-own role="slider" tabIndex={useAlone() && s.canRead ? 0 : -1}
      aria-label={`Your bar, ${s.grams.toFixed(4)} of 1 gram, ${s.purchases.length} layers`}
      aria-valuemin={1} aria-valuemax={Math.max(1, s.purchases.length)} aria-valuenow={s.reading + 1}
      aria-valuetext={r ? `${r.note ?? r.day}, ${rupees(r.rupees)}` : "Not reading a layer"}
      onKeyDown={(e: KeyboardEvent) => {
        const way = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
        if (!way) return;
        e.preventDefault();
        act(stage, () => stage.sim.readNext(way))();
      }}
      className="piece-focus absolute cursor-pointer touch-none rounded-[6px]" style={{ left: WIDE / 2 - MAP.half, width: MAP.half * 2 }}
      {...touch}
    />
  );
}

/** The tab on the side of the mould. Pull it up and gold pours in to meet it. */
function Handle({ stage }: At) {
  const el = useRef<HTMLDivElement>(null), pill = useRef<HTMLSpanElement>(null);
  const touch = useTouch(stage, {
    down: (_, y) => stage.sim.grab(y),
    move: (x, y) => stage.sim.pullTo(x, y),
    up: () => stage.sim.drop(),
  });
  usePaint(stage, () => {
    const s = stage.sim, g = s.grip.x;
    pose(el.current, { x: MAP.edge + 6 - 32, y: yOf(s.handle.x) - 28 + s.nudge.x, o: s.shown.x });
    pose(pill.current, { s: 1 + 0.1 * g });
    pill.current!.style.boxShadow = `inset 0 0 0 0.8px rgba(255,255,255,.9), 0 ${(4 + 5 * g).toFixed(1)}px ${(14 + 14 * g).toFixed(1)}px rgba(0,0,0,.5)`;
    el.current!.style.pointerEvents = s.showsHandle ? "" : "none";
  });
  const s = stage.sim;
  return (
    <div
      ref={el} data-own role="slider" tabIndex={useAlone() && s.showsHandle ? 0 : -1} aria-label="Amount to pour"
      aria-valuemin={0} aria-valuemax={s.toFill} aria-valuenow={s.amount} aria-valuetext={s.amount ? rupees(s.amount) : "Nothing yet"}
      onKeyDown={(e: KeyboardEvent) => {
        const by = e.key === "ArrowUp" || e.key === "ArrowRight" ? 100 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -100 : 0;
        if (!by) return;
        e.preventDefault();
        act(stage, () => stage.sim.choose(stage.sim.amount + by))();
      }}
      className="piece-focus absolute left-0 top-0 grid h-[56px] w-[64px] cursor-ns-resize touch-none place-items-center rounded-full"
      {...touch}
    >
      <span ref={pill} className="flex h-[34px] w-[46px] flex-col items-center justify-center gap-[2px] rounded-full" style={{ color: WINE, background: `linear-gradient(${IVORY}, #d6c2b3)` }}>
        <Icon d={CHEVRON} size={11} weight={4} style={{ rotate: "180deg", opacity: s.amount >= s.toFill ? 0.25 : 1 }} className="transition-opacity" />
        <Icon d={CHEVRON} size={11} weight={4} style={{ opacity: s.amount === 0 ? 0.25 : 1 }} className="transition-opacity" />
      </span>
    </div>
  );
}

/* ------------------------------------------------------- below the picture */

/** The one solid thing to press: an ivory key under the same lamp as everything else. */
function Key({ stage, onTap, off, busy, children }: At & { onTap: () => void; off?: boolean; busy?: boolean; children: ReactNode }) {
  return (
    <Tap stage={stage} onTap={onTap} disabled={off} aria-busy={busy || undefined} className="group relative block h-[62px] w-full rounded-[18px] active:scale-100!">
      <span aria-hidden className="absolute inset-x-0 top-[6px] h-[56px] rounded-[18px] transition-colors duration-200" style={{ background: off ? "#171214" : "#80695e" }} />
      <span
        className="relative flex h-[56px] items-center justify-center gap-[10px] rounded-[18px] text-[18px] font-semibold transition-[translate,background,color,box-shadow] duration-200 ease-[cubic-bezier(.3,1.5,.6,1)] group-active:translate-y-[5px] group-active:duration-[60ms] group-active:ease-out group-disabled:group-active:translate-y-0"
        style={off
          ? { background: "#241d20", color: SOFT, boxShadow: "inset 0 1px 0 rgba(255,255,255,.1)" }
          : { background: `linear-gradient(${IVORY}, #ddccba)`, color: WINE, boxShadow: "inset 0 1px 0 rgba(255,255,255,.95), 0 4px 22px rgba(252,245,232,.16)" }}
      >
        {children}
      </span>
    </Tap>
  );
}

/** What you are doing, in words, and the one button that does it. */
function Controls({ stage }: At) {
  const s = stage.sim, w = words(s);
  const small = s.phase === "finished" || s.offline || (!s.purchases.length && s.amount === 0);
  const live = s.canChange && !s.offline;
  const off = s.phase === "paying" || s.offline || s.striking;
  return (
    <div className="relative -mt-[22px]">
      <div className="flex flex-col items-center gap-[5px] px-[28px] text-center">
        <Tap
          stage={stage} onTap={() => stage.sim.open("amount")} disabled={s.phase !== "pouring"} aria-live="polite"
          aria-description={s.phase === "pouring" ? "Type an exact amount" : undefined}
          className="flex h-[48px] items-center gap-[8px] whitespace-nowrap rounded-[12px] tabular-nums active:scale-100! active:opacity-60 disabled:opacity-100"
          style={{ ...figure(small ? 29 : 40), color: TEXT }}
        >
          <Words>{w.title}</Words>
          {s.phase === "pouring" && <Icon d="M14.6 5.4 18.6 9.4M4.6 19.4 5.6 15.4 16.6 4.4 19.6 7.4 8.6 18.4Z" size={17} weight={2} style={{ color: SOFT }} />}
        </Tap>
        <p className="h-[40px] text-[15px] leading-[20px]" style={{ color: w.tone === "warn" ? WARN : w.tone === "melt" ? MELT : SOFT }}><Words>{w.note}</Words></p>
      </div>
      <div className="mt-[8px] flex h-[44px] items-center justify-center px-[12px]">
        {s.phase === "finished" ? (
          <Tap stage={stage} onTap={() => stage.sim.open("delivery")} className="h-[44px] px-[8px] text-[16px] font-medium active:scale-100! active:opacity-60" style={{ color: TEXT }}>Have it delivered</Tap>
        ) : (
          <div className={`flex gap-[8px] transition-opacity duration-200 ${live ? "" : "pointer-events-none opacity-0"}`} inert={!live}>
            {[100, 500, 1000].filter((v) => v < s.toFill).map((v) => <Chip key={v} stage={stage} title={rupees(v)} value={v} />)}
            <Chip stage={stage} title="Fill the bar" value={s.toFill} />
          </div>
        )}
      </div>
      <div className="px-[20px] pt-[14px]">
        <Key stage={stage} onTap={() => stage.sim.key()} off={off} busy={s.phase === "paying"}>
          {s.phase === "paying" && <Spinner stage={stage} />}
          <Words>{keyTitle(s)}</Words>
        </Key>
      </div>
    </div>
  );
}

function Chip({ stage, title, value }: At & { title: string; value: number }) {
  const s = stage.sim, on = s.amount === value && value > 0;
  return (
    <Tap stage={stage} onTap={() => stage.sim.choose(on ? 0 : value)} aria-pressed={on} className="flex h-[44px] items-center rounded-full active:scale-100! active:opacity-60">
      {/* 36 tall to look at, 44 to hit. */}
      <span
        className="flex h-[36px] items-center whitespace-nowrap rounded-full px-[15px] text-[15px] font-medium transition-colors duration-150"
        style={{ background: on ? MELT : "rgba(255,255,255,.07)", color: on ? WINE : TEXT, boxShadow: `inset 0 0 0 1px rgba(255,255,255,${on ? 0.4 : 0.1})` }}
      >
        {title}
      </span>
    </Tap>
  );
}

function Spinner({ stage }: At) {
  return (
    <Move stage={stage} to={(s) => ({ r: motion.reduced ? 0 : Math.floor(s.t * 12) * 45 })} aria-hidden className="size-[20px]">
      <svg viewBox="0 0 20 20" className="size-full">
        {Array.from({ length: 8 }, (_, i) => <rect key={i} x={9} y={1.5} width={2} height={5} rx={1} fill="currentColor" opacity={0.25 + (i / 8) * 0.75} transform={`rotate(${i * 45} 10 10)`} />)}
      </svg>
    </Move>
  );
}

/** A card: lit along its top-left edge, as if by the same lamp. */
const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className="rounded-[22px] p-px" style={{ background: "linear-gradient(135deg, rgba(255,255,255,.13), rgba(255,255,255,.04))" }}>
    <div className={`rounded-[21px] ${className}`} style={{ background: CARD }}>{children}</div>
  </div>
);

/** Everything you’d want to know before and after buying. */
function Below({ stage }: At) {
  const s = stage.sim;
  const change = s.worth / Math.max(s.paid, 1) - 1, days = Math.ceil(s.toFill / 100);
  return (
    <div className="flex flex-col gap-[14px] px-[16px] pb-[84px] pt-[34px]">
      {s.purchases.length > 0 && (
        <Card className="flex items-center py-[18px]">
          <Figure name="You put in" value={rupees(s.paid)} note={`in ${s.purchases.length} pours`} />
          <span aria-hidden className="h-[44px] w-px" style={{ background: "linear-gradient(transparent, rgba(255,255,255,.22), transparent)" }} />
          <Figure name="Sells today for" value={rupees(Math.round(s.worth))} note={`${change >= 0 ? "+" : "−"}${Math.abs(change * 100).toFixed(1)}% after GST`} />
        </Card>
      )}
      <Chart stage={stage} />
      <Card className="flex items-center gap-[12px] px-[18px] py-[16px]">
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-medium leading-[22px]">Pour ₹100 every day</p>
          <p className="mt-[3px] text-[14px] leading-[18px]" style={{ color: SOFT }}>
            <Words>{s.automatic ? `Starts tomorrow at 9 am. This bar fills in ${days} days.` : "With UPI AutoPay. Stop it any time."}</Words>
          </p>
        </div>
        <Tap stage={stage} onTap={() => stage.sim.toggleAuto()} role="switch" aria-checked={s.automatic} label="Pour ₹100 every day" className="-m-[6px] grid h-[44px] w-[63px] shrink-0 place-items-center rounded-full">
          <span aria-hidden className="relative h-[31px] w-[51px] rounded-full transition-colors duration-200" style={{ background: s.automatic ? "#cc8524" : "rgba(120,120,128,.32)" }}>
            <span className="absolute left-[2px] top-[2px] size-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.3)] transition-transform duration-200 ease-out" style={{ transform: `translateX(${s.automatic ? 20 : 0}px)` }} />
          </span>
        </Tap>
      </Card>
      <Card className="py-[6px]">
        {([[SEAL, [], "24K, 999.9 pure", "Every gram is checked and certified"], [SHIELD, [], "In an insured vault", "Held in your name by a separate trustee"], [ALERT, [[12, 16.3, 1.15]], "Not regulated by SEBI or RBI", "True of all digital gold in India today"]] as const).map(([d, dots, title, note], i) => (
          <div key={title}>
            {i > 0 && <div className="ml-[58px] h-px" style={{ background: LINE }} />}
            <div className="flex items-center gap-[14px] px-[16px] py-[12px]">
              <Icon d={d} dots={dots as unknown as [number, number, number][]} size={23} className="w-[28px] shrink-0" style={{ color: SOFT }} />
              <div>
                <p className="text-[16px] font-medium leading-[21px]">{title}</p>
                <p className="mt-[2px] text-[14px] leading-[18px]" style={{ color: SOFT }}>{note}</p>
              </div>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

function Figure({ name, value, note }: { name: string; value: string; note: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-[4px] text-center">
      <p className="text-[14px]" style={{ color: SOFT }}>{name}</p>
      <p className="tabular-nums" style={figure(20)}>{value}</p>
      <p className="text-[13px]" style={{ color: SOFT }}>{note}</p>
    </div>
  );
}

/* Gold since 20 July, a gram at a time. The beads are the days you bought. */
const KNOTS = [[0, 12180], [0.09, 12310], [0.18, 12220], [0.27, 12480], [0.4, 12700], [0.49, 12640], [0.564, 12890], [0.65, 13140], [0.732, 13060], [0.79, 12800], [0.833, 12940], [0.89, 13090], [0.927, 12980], [0.97, 12860], [1, 12790]];
const priceOn = (t: number) => {
  const i = Math.max(1, KNOTS.findIndex(([at]) => at >= t)), [a0, a1] = KNOTS[i - 1], [b0, b1] = KNOTS[i];
  const k = clamp((t - a0) / (b0 - a0), 0, 1);
  return a1 + (b1 - a1) * k * k * (3 - 2 * k) + (Math.sin(t * 190) * 16 + Math.sin(t * 83) * 14) * 4 * k * (1 - k);
};
const FROM = Date.UTC(2026, 6, 20), TO = Date.UTC(2026, 11, 16);
const dayOn = (t: number) => new Date(FROM + t * (TO - FROM)).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });
const CW = WIDE - 32 - 2 - 36, CH = 116;
const cy = (price: number) => CH - ((price - 12_050) / 1_250) * CH;
const LINE_D = Array.from({ length: 121 }, (_, i) => `${i ? "L" : "M"}${(CW * (i / 120)).toFixed(1)} ${cy(priceOn(i / 120)).toFixed(1)}`).join("");

function Chart({ stage }: At) {
  const el = useRef<SVGSVGElement>(null);
  // Hold and slide along the line to read the price on any day.
  const along = (x: number) => {
    const box = placed(el.current!);
    stage.sim.scrubTo((x - box.x) / box.w);
  };
  const touch = useTouch(stage, { down: along, move: along, up: () => stage.sim.stopScrub() });
  const s = stage.sim, beads = s.purchases.filter((x) => x.at !== undefined), at = s.scrub >= 0 ? s.scrub : null;
  return (
    <Card className="flex flex-col gap-[14px] p-[18px]">
      <div className="flex items-baseline justify-between tabular-nums">
        <div>
          <p className="text-[14px]" style={{ color: SOFT }}>{at === null ? "24K gold today" : dayOn(at)}</p>
          <p className="mt-[3px]"><span style={figure(22)}>{rupees(at === null ? s.price : Math.round(priceOn(at)))}</span><span className="text-[15px]" style={{ color: SOFT }}>  a gram</span></p>
        </div>
        <div className="text-right">
          <p className="text-[14px]" style={{ color: SOFT }}>Since July</p>
          <p className="mt-[3px] text-[16px] font-semibold" style={{ color: RISE }}>+{((s.price / 12_180 - 1) * 100).toFixed(1)}%</p>
        </div>
      </div>
      <svg
        ref={el} data-own role="img" aria-label={`Price chart since July, up from ₹12,180 to ${rupees(s.price)} a gram, with your ${beads.length} purchases marked`}
        viewBox={`0 0 ${CW} ${CH}`} width={CW} height={CH} className="touch-none overflow-visible" {...touch}
      >
        <defs>
          <linearGradient id="gold-under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={GOLD} stopOpacity={0.22} /><stop offset="1" stopColor={GOLD} stopOpacity={0} /></linearGradient>
        </defs>
        <path d={`${LINE_D}L${CW} ${CH}L0 ${CH}Z`} fill="url(#gold-under)" />
        <path d={LINE_D} fill="none" stroke={GOLD} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {beads.map((x) => {
          const on = s.purchases[s.reading] === x;
          return <circle key={x.day} cx={CW * x.at!} cy={cy(priceOn(x.at!))} r={(on ? 9 : 6) - 1.25} fill={GOLD} stroke={CARD} strokeWidth={2.5} className="transition-[r] duration-200" />;
        })}
        {at !== null && (
          <g>
            <line x1={CW * at} x2={CW * at} y1={0} y2={CH} stroke="rgba(255,255,255,.4)" />
            <circle cx={CW * at} cy={cy(priceOn(at))} r={4.5} fill={TEXT} />
          </g>
        )}
      </svg>
      <p className="text-[13px] transition-opacity" style={{ color: SOFT, opacity: beads.length ? 1 : 0 }}>Each bead is a day you bought</p>
    </Card>
  );
}

/* ------------------------------------------------------------------ sheets */

/** A card that comes up from the bottom, over a dimmed page. */
function Sheets({ stage }: At) {
  const back = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null);
  const s = stage.sim, tall = s.sheet === "amount" ? 270 : s.sheet === "locker" ? 330 : 310;
  usePaint(stage, () => {
    const r = stage.sim.rising.x;
    pose(back.current, { o: clamp(r, 0, 1) });
    pose(card.current, { y: (1 - r) * (tall + 24) });
  });
  if (!s.sheet) return null;
  return (
    <div className="absolute inset-0 z-20" style={{ color: TEXT }}>
      <div ref={back} className="absolute inset-0" style={{ background: "rgba(0,0,0,.45)" }}>
        <Tap stage={stage} onTap={() => stage.sim.close()} label="Close" tabIndex={-1} className="absolute inset-0 size-full cursor-default active:scale-100!" />
      </div>
      <div ref={card} role="dialog" aria-modal aria-label={s.sheet === "amount" ? "How much gold?" : s.sheet === "locker" ? "Locker" : "Send this bar home"} className="absolute inset-x-0 bottom-0 flex flex-col items-center rounded-t-[38px]" style={{ height: tall, background: CARD, boxShadow: "inset 0 1px 0 rgba(255,255,255,.08)" }}>
        <span aria-hidden className="mt-[5px] h-[5px] w-[36px] rounded-full bg-white/30" />
        {s.sheet === "amount" ? <Amount stage={stage} /> : s.sheet === "locker" ? <Locker stage={stage} /> : <Delivery stage={stage} />}
      </div>
    </div>
  );
}

function Amount({ stage }: At) {
  const input = useRef<HTMLInputElement>(null), s = stage.sim, value = Number(s.typed) || 0;
  useEffect(() => {
    // The amount comes up chosen, so typing replaces it.
    if (stage.mode === "live") {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    }
  }, [stage]);
  return (
    <div className="flex w-full flex-col items-center gap-[18px] px-[20px] pt-[21px]">
      <p className="text-[17px] font-semibold">How much gold?</p>
      <label className="flex items-baseline gap-[2px] tabular-nums" style={figure(44)}>
        <span style={{ color: SOFT }}>₹</span>
        <input
          // Left to the browser while you type: the page redraws a frame later, and a field it owned would fight the keys.
          ref={input} data-own inputMode="numeric" aria-label="Amount in rupees" placeholder="0" defaultValue={s.typed} size={Math.max(1, s.typed.length)}
          onChange={(e) => {
            const clean = e.target.value.replace(/\D/g, "").slice(0, 5);
            if (clean !== e.target.value) e.target.value = clean;
            act(stage, () => stage.sim.type(clean))();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") act(stage, () => stage.sim.pourTyped())();
            if (e.key === "Escape") act(stage, () => stage.sim.close())();
          }}
          className="w-auto bg-transparent outline-none placeholder:text-white/25" style={{ font: "inherit", color: TEXT, fieldSizing: "content" } as CSSProperties}
        />
      </label>
      <p className="text-[15px]" style={{ color: value > s.toFill ? MELT : SOFT }}>
        {value > s.toFill ? `${rupees(s.toFill)} fills this bar, so we’ll pour that much` : value < 50 ? "From ₹50" : `${gramsFor(value, s.price).toFixed(4)} g of 24K gold`}
      </p>
      <Key stage={stage} onTap={() => stage.sim.pourTyped()} off={value < 50}>Pour {rupees(Math.min(value, s.toFill))}</Key>
    </div>
  );
}

function Locker({ stage }: At) {
  const s = stage.sim;
  return (
    <div className="flex w-full flex-col items-center px-[40px] pt-[21px] text-center">
      <p className="text-[17px] font-semibold">Locker</p>
      {s.bars === 0 ? (
        <>
          <span aria-hidden className="mt-[30px] h-[94px] w-[58px] rounded-[10px] border-[1.2px] border-dashed border-white/20" />
          <p className="mt-[18px] text-[17px] font-medium">No finished bars yet</p>
          <p className="mt-[10px] text-[15px] leading-[20px]" style={{ color: SOFT }}>When a bar reaches 1 g it is struck, numbered and kept here.</p>
        </>
      ) : (
        <>
          <div className="mt-[26px] flex gap-[14px]">
            {Array.from({ length: Math.min(s.bars, 4) }, (_, i) => <TinyBar key={i} width={58} style={{ boxShadow: "0 8px 20px rgba(0,0,0,.5)" }} />)}
          </div>
          <p className="mt-[22px] tabular-nums" style={figure(30)}>{s.bars} g</p>
          <p className="mt-[6px] text-[15px]" style={{ color: SOFT }}>Sells today for {rupees(Math.round(s.bars * s.price))}</p>
          {s.sent > 0 && <p className="mt-[8px] text-[15px]" style={{ color: GOLD }}>{s.sent} more on its way home</p>}
        </>
      )}
    </div>
  );
}

function Delivery({ stage }: At) {
  return (
    <div className="flex w-full flex-col items-center pt-[21px]">
      <p className="text-[17px] font-semibold">Send this bar home</p>
      <div className="flex w-full items-center gap-[18px] px-[24px] pt-[24px]">
        <TinyBar width={46} style={{ boxShadow: "0 8px 20px rgba(0,0,0,.5)" }} />
        <div className="flex flex-col gap-[4px]">
          <p className="text-[17px] font-medium">Home, 27th Main</p>
          <p className="text-[15px]" style={{ color: SOFT }}>HSR Layout, Bengaluru 560102</p>
          <p className="text-[15px]" style={{ color: SOFT }}>Arrives 20 to 22 December, insured</p>
        </div>
      </div>
      <div className="w-full px-[20px] pt-[26px]">
        <Key stage={stage} onTap={() => stage.sim.sendHome()}>Send it, ₹249</Key>
      </div>
      <p className="pt-[12px] text-[14px]" style={{ color: SOFT }}>Making and courier. Needs someone home with an ID.</p>
    </div>
  );
}

/* --------------------------------------------------------------- the app */

export default function GoldView({ stage }: At) {
  useRev(stage);
  return (
    <IPhone stage={stage} dark>
      <div className="absolute inset-0 select-none overflow-clip" style={{ background: PAGE, color: TEXT }}>
        <Scroller stage={stage} read={(x: GoldSim) => x.feed} className="absolute inset-0">
          <Hero stage={stage} />
          <Controls stage={stage} />
          <Below stage={stage} />
        </Scroller>
        {/* Once the mould has gone up, only a shade is left for the clock to sit on. */}
        <Move
          stage={stage} to={(x) => ({ o: x.feed.x > 70 ? 1 : 0 })} aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[100px] transition-opacity duration-200"
          style={{ background: `linear-gradient(${PAGE}, rgba(13,11,12,.85), rgba(13,11,12,0))` }}
        />
        <Sheets stage={stage} />
      </div>
    </IPhone>
  );
}
