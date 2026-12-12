"use client";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { clamp } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { SYSTEM } from "../appkit";
import { fit } from "../claykit";
import { ASTRAY, BLUR, BUTTON, CAB, CARDMAP, clock, GAP, JAM, PATIENCE, TRIP, WAY, type Line, type LocationSim } from "../location";
import { CITY, FAR } from "./city";
import { act, HIGH, IPhone, K, mix, Move, placed, pose, Scroller, Sf, Shows, smooth, sprung, Swap, Tap, useAlone, usePaint, useRev, useTouch, WIDE, Words, type Glyph } from "./kit";
import { Streets, trail } from "./map";
import { Camera, type P } from "./road";

/* Blue is you. Yellow is the light in the window at home. */

type At = { stage: Stage<LocationSim> };
const MINE = "#0b6bf2", THEIRS = "#e9e9eb", NIGHT = "#14233d", PALE = "#9cc2f5", SLOW = "#f29a1f", LOST = "#8b909a";
const GLASS = "bg-white/90 shadow-[0_1px_10px_rgba(0,0,0,.1),0_0_0_.5px_rgba(0,0,0,.07)] backdrop-blur-md";

function Round({ stage, n, label, onTap, size = 20, className = "" }: At & { n: Glyph; label: string; onTap: () => void; size?: number; className?: string }) {
  return <Tap stage={stage} onTap={onTap} label={label} className={`grid size-[44px] place-items-center rounded-full ${GLASS} ${className}`}><Sf key={n} n={n} size={size} width={2.3} className="swap-in" /></Tap>;
}
const Monogram = ({ side = 52 }: { side?: number }) => (
  <span aria-hidden className="grid place-items-center rounded-full bg-[#b9562f] font-semibold text-white" style={{ width: side, height: side, fontSize: side * 0.46, fontFamily: `ui-rounded, ${SYSTEM}` }}>A</span>
);
const WIDEBUTTON = "grid min-h-[54px] w-full place-items-center rounded-full px-[12px] text-center text-[17px] font-semibold";
const MAIN = `${WIDEBUTTON} bg-[#0b6bf2] text-white`, PLAIN = `${WIDEBUTTON} bg-[#f0f0f3]`;

/** Home. The window lights up once you're there. */
function House({ lit, side = 34, glow = true }: { lit: boolean; side?: number; glow?: boolean }) {
  return (
    <span aria-hidden className="relative block" style={{ width: side, height: side }}>
      {glow && <span className={`absolute -inset-[65%] rounded-full bg-[radial-gradient(closest-side,rgba(255,200,58,.85)_26%,rgba(255,200,58,0))] transition-[opacity,scale] duration-500 ease-out ${lit ? "" : "scale-40 opacity-0"}`} />}
      <svg viewBox="-50 -50 100 100" className="absolute inset-0 overflow-visible drop-shadow-[0_2px_3px_rgba(0,0,0,.28)]">
        <circle r="50" fill={NIGHT} stroke="#fff" strokeWidth="7.5" />
        <path d="M0-25.5 27-2.5H18.9V20.5H-18.9V-2.5H-27Z" fill="#fff" stroke="#fff" strokeWidth="4.7" strokeLinejoin="round" />
        <rect x="-9.5" y="-3.5" width="19" height="19" rx="3.5" fill={lit ? "#ffc83a" : NIGHT} className="transition-[fill] duration-300" />
      </svg>
    </span>
  );
}

/* ---------------------------------------------------------------- the maps */

/* The little one never moves. Home's on the right, so up is east. */
const MAPW = 402, MAPH = 280, METRE = 23.6, FOCAL = MAPH / 2 / Math.tan(Math.PI / 12);
const EYE = { e: 0, n: 0, far: METRE * FOCAL, lean: 0, up: 87 }, SMALL = new Camera(EYE, MAPW, MAPH);
const still = () => EYE;
const ink = (line: readonly P[]) => (line.length < 2 ? "" : `M${line.map((p) => SMALL.point(p).map((x) => x.toFixed(1)).join(" ")).join("L")}`);
const END = SMALL.point(WAY.end);

/** The road home: where you are on it, and how far you'll be seen. It fills whatever it's put in. */
function TripMap({ stage, size, drawn }: At & { size: (s: LocationSim) => readonly [w: number, h: number]; drawn?: (s: LocationSim) => number }) {
  const s = stage.sim, pic = useRef<HTMLDivElement>(null), seen = useRef(""), lines = useRef<(SVGPathElement | null)[]>([]), you = useRef<HTMLDivElement>(null), home = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const x = stage.sim, { way } = x, [w, h] = size(x), v = Math.max(w / MAPW, h / MAPH), sent = x.isLive || x.phase === "sending";
    pic.current!.style.transform = `translate(${((w - MAPW * v) / 2).toFixed(2)}px, ${(h - MAPH * v).toFixed(2)}px) scale(${v.toFixed(4)})`;
    pic.current!.style.setProperty("--u", (1 / v).toFixed(4));
    ring.current!.hidden = x.exact;
    for (const el of [you, home, end]) el.current!.hidden = !x.exact;
    if (!x.exact) {
      const [px, py] = SMALL.point([x.spotE.x, x.spotN.x]);
      pose(ring.current, { x: px, y: py });
    }
    const d = x.metres, p = drawn ? drawn(x) : 1, to = d + (way.length - d) * p, until = sent ? to : Math.min(x.reach, to), jam = x.delay > 0 && d < JAM[1], at = (m: number) => SMALL.point(way.place(m));
    const now = `${x.exact} ${d.toFixed(0)} ${to.toFixed(0)} ${until.toFixed(0)} ${sent} ${jam} ${x.astray} ${x.isGuessing} ${x.home}`;
    if (now === seen.current) return;
    seen.current = now;
    const ahead = x.isGuessing ? ink(WAY.stretch(Math.min(d, ASTRAY[0]), WAY.length)) : ink(way.stretch(d, to)), done = sent && x.isLive ? ink(way.stretch(0, d)) : "";
    const paths = !x.exact ? [] : [done + ahead, done, ahead, x.isGuessing ? ahead : ink(way.stretch(d, until)), jam ? ink(way.stretch(Math.max(d, JAM[0]), JAM[1])) : x.astray ? ink(way.stretch(ASTRAY[0], d)) : ""];
    lines.current.forEach((el, i) => el!.setAttribute("d", paths[i] ?? ""));
    const [yx, yy] = at(d), [ex, ey] = at(x.reach);
    pose(you.current, { x: yx, y: yy, o: x.home ? 0 : 1 });
    pose(end.current, { x: ex, y: ey, o: !sent && x.reach < way.length - 60 && p > 0.98 ? 1 : 0 });
  });
  const lost = s.silence !== null, lit = s.isLive || s.phase === "sending" || s.ending ? s.home : s.span >= s.homeIn - 0.5;
  const u = "scale(var(--u))";
  return (
    <div ref={pic} role="img" aria-label={s.exact ? "Map from here to home" : "Map of roughly where you are"} className="absolute left-0 top-0 origin-top-left" style={{ width: MAPW, height: MAPH }}>
      <Streets stage={stage} plan={FAR} look={still} w={MAPW} h={MAPH} />
      <svg aria-hidden width={MAPW} height={MAPH} className="absolute inset-0 overflow-visible" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {["#fff", PALE, PALE, MINE, SLOW].map((c, i) => <path key={i} ref={(el) => void (lines.current[i] = el)} stroke={c} style={{ strokeWidth: `calc(${i ? 5 : 9}px * var(--u))` }} />)}
      </svg>
      <div ref={ring} className="absolute left-0 top-0"><span className="absolute -translate-1/2 rounded-full border-[1.5px] border-[#0b6bf2]/70 bg-[#0b6bf2]/20" style={{ width: (BLUR * 2) / METRE, height: (BLUR * 2) / METRE }} /></div>
      <div ref={end} className="absolute left-0 top-0"><span className="absolute -left-[8px] -top-[8px] grid size-[16px] place-items-center rounded-full bg-white" style={{ transform: u }}><i className="grid size-[10px] place-items-center rounded-full bg-[#0b6bf2]"><b className="size-[4px] rounded-full bg-white" /></i></span></div>
      <div ref={home} className="absolute left-0 top-0" style={{ transform: `translate(${END[0]}px, ${END[1]}px)` }}><span className="absolute -left-[17px] -top-[17px]" style={{ transform: u }}><House lit={lit} /></span></div>
      <div ref={you} className="absolute left-0 top-0">
        <span className="absolute -left-[9.5px] -top-[9.5px] grid size-[19px] place-items-center rounded-full bg-white shadow-[0_1px_5px_rgba(0,0,0,.35)]" style={{ transform: u }}>
          {s.isLive && !lost && !motion.reduced && <i className="absolute inset-[-8px] animate-[ping_2.2s_cubic-bezier(0,0,.4,1)_infinite] rounded-full bg-[#0b6bf2]/35" />}
          <i className="relative size-[13px] rounded-full" style={{ background: lost ? LOST : MINE }} />
        </span>
      </div>
    </div>
  );
}

const inBubble = () => [TRIP.w, TRIP.map] as const;

/** The trip, filling the screen. It's what Amma sees. */
function BigMap({ stage }: At) {
  const s = stage.sim, alone = useAlone(), grip = useRef<P>([0, 0]), all = useRef<HTMLDivElement>(null), lines = useRef<(SVGPathElement | null)[]>([]), here = useRef<HTMLDivElement>(null), there = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  const was = useRef<Rect>({ x: 98, y: 469, w: TRIP.w, h: TRIP.map });
  usePaint(stage, () => {
    const x = stage.sim, b = clamp(x.big.x, 0, 1.1), el = all.current!, a = was.current;
    // Out of the message, and back into it.
    if (motion.reduced) el.style.opacity = String(b);
    else {
      const k = mix(a.w / WIDE, 1, b), tall = mix(a.h, HIGH * k, b) / k, cut = Math.max((HIGH - tall) / 2, 0);
      el.style.transform = `translate(${mix(a.x, 0, b).toFixed(2)}px, ${(mix(a.y, 0, b) - cut * k).toFixed(2)}px) scale(${k.toFixed(4)})`;
      el.style.clipPath = `inset(${cut.toFixed(1)}px 0 round ${mix(28, 52, b).toFixed(1)}px)`;
      el.style.opacity = String(smooth(b / 0.25));
    }
    const cam = x.camera, { way } = x, d = x.metres, reach = cam.look.far * 1.6;
    const put = (el: HTMLElement | null, p: P) => {
      const [px, py] = cam.point(p);
      pose(el, { x: px, y: py, o: cam.turn(p)[0] > cam.ahead(HIGH) * 1.4 ? 1 : 0 });
    };
    if (!x.exact) {
      const p: P = [x.spotE.x, x.spotN.x], side = BLUR * 2 * cam.scale;
      put(ring.current, p);
      const dot = ring.current!.firstElementChild as HTMLElement;
      dot.style.width = dot.style.height = `${side.toFixed(1)}px`;
      return;
    }
    put(here.current, way.place(d));
    put(there.current, way.end);
    const road = x.isGuessing ? WAY : way, off = x.isGuessing ? Math.min(d, ASTRAY[0]) : d;
    const behind = trail(cam, way.stretch(Math.max(d - reach, 0), d)), ahead = trail(cam, road.stretch(off, Math.min(off + reach, road.length)));
    const jam = x.astray ? trail(cam, way.stretch(Math.max(ASTRAY[0], d - reach), d)) : x.delay && d < JAM[1] ? trail(cam, way.stretch(Math.max(d, JAM[0]), Math.min(JAM[1], d + reach))) : "";
    [behind + ahead, behind, ahead, jam].forEach((line, i) => lines.current[i]!.setAttribute("d", line));
  });
  const touch = useTouch(stage, { down: (x, y) => (grip.current = stage.sim.camera.ground(x, y)), move: (x, y) => stage.sim.isBig && stage.sim.shove(grip.current, x, clamp(y, 60, HIGH)) });
  const lost = s.silence !== null;
  const start = (el: HTMLDivElement | null) => {
    if (!el) return;
    const from = el.closest("[data-box]")?.querySelector("[data-trip]");
    if (from) was.current = placed(from);
  };
  return (
    <div ref={start} className="absolute inset-0 z-20" inert={!s.isBig}>
      <div ref={all} className="absolute inset-0 origin-top-left overflow-clip bg-[#f4f1ea]">
        <div role="img" aria-label={`Map. ${s.title}`} className="absolute inset-0 cursor-grab active:cursor-grabbing" style={{ touchAction: alone ? "none" : undefined }} {...(alone ? touch : {})}>
          <Streets stage={stage} plan={CITY} look={(x) => x.look} w={WIDE} h={HIGH} />
          <svg aria-hidden width={WIDE} height={HIGH} className="absolute inset-0" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {["#fff", PALE, MINE, SLOW].map((c, i) => <path key={c} ref={(el) => void (lines.current[i] = el)} stroke={c} strokeWidth={i ? 6.5 : 11} />)}
          </svg>
          {s.exact ? (
            <>
              <div ref={there} className="absolute left-0 top-0"><span className="absolute -left-[22px] -top-[22px]"><House lit={s.home} side={44} /></span></div>
              <div ref={here} className="absolute left-0 top-0">
                <span className="absolute -left-[14px] -top-[14px] grid size-[28px] place-items-center rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,.3)]">
                  {!lost && !motion.reduced && <i className="absolute inset-[-10px] animate-[ping_2.2s_cubic-bezier(0,0,.4,1)_infinite] rounded-full bg-[#0b6bf2]/35" />}
                  <i className="relative size-[19px] rounded-full" style={{ background: lost ? LOST : MINE }} />
                </span>
              </div>
            </>
          ) : <div ref={ring} className="absolute left-0 top-0"><span className="absolute -translate-1/2 rounded-full border-2 border-[#0b6bf2]/70 bg-[#0b6bf2]/20" /></div>}
        </div>
      </div>
      <Move stage={stage} className="pointer-events-none absolute inset-0" to={(x) => ({ o: smooth((x.big.x - 0.45) / 0.5) })}>
        <div className="pointer-events-auto absolute inset-x-[16px] top-[62px] flex justify-between">
          <Round stage={stage} n="close" label="Close" onTap={() => s.enlarge(false)} />
          {s.exact && <Round stage={stage} n={s.whole ? "north" : "map"} label={s.whole ? "Follow the cab" : "The whole way"} onTap={() => s.overview()} size={21} />}
        </div>
      </Move>
      <Move stage={stage} className="absolute inset-x-0 bottom-0" to={(x) => ({ y: (1 - clamp(x.big.x, 0, 1)) * 240 })}>
        {s.loose && <Round stage={stage} n="location" label="Back to where you are" onTap={() => s.back()} className="drop-in absolute! bottom-[calc(100%+12px)] right-[16px] text-[#0b5fdb]" />}
        {s.check ? <Check stage={stage} /> : (
          <div className="fade-in mx-[8px] mb-[8px] grid gap-[16px] rounded-[43px] bg-white p-[16px] pt-[20px] shadow-[0_8px_40px_rgba(0,0,0,.2)]">
            <div className="flex items-center gap-[14px] px-[4px]">
              <div className="min-w-0 flex-1 tabular-nums"><h4 className="text-[22px] font-bold leading-[28px]"><Words>{s.title}</Words></h4><p className="text-[15px] leading-[20px] text-[#66686e]"><Words>{s.detail}</Words></p></div>
              <span role="img" aria-label={lost ? "Amma can’t see you right now" : "Amma can see this"} className="relative"><Monogram side={44} /><i className="absolute -bottom-[4px] -right-[5px] grid size-[22px] place-items-center rounded-full border-2 border-white text-white" style={{ background: lost ? "#6e737c" : MINE }}><Sf n={lost ? "eyeOff" : "eye"} size={12} width={2.6} /></i></span>
            </div>
            <Tap stage={stage} onTap={() => s.ask(true)} className={PLAIN}>Stop sharing</Tap>
          </div>
        )}
      </Move>
    </div>
  );
}

/* ---------------------------------------------------------------- the chat */

const Tail = ({ mine, ink = mine ? MINE : THEIRS }: { mine?: boolean; ink?: string }) => (
  <svg aria-hidden viewBox="0 0 25 19" className={`absolute bottom-0 h-[19px] w-[25px] ${mine ? "-right-[5.6px]" : "-left-[5.6px] -scale-x-100"}`} fill={ink}><path d="M19 0C19 10 20.2 15.6 24.6 18.6 20.1 19.2 14 17.4 10 14.6L0 0Z" /></svg>
);

/** Makes room for itself as it arrives. */
function Arrive({ stage, at, mine, how, children }: At & { at: number; mine?: boolean; how?: (s: LocationSim) => number; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null), all = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const s = stage.sim, u = how ? how(s) : at < 0 ? 1 : sprung(s.t - at, 0.38, 0.82), v = clamp(u, 0, 1), rows = v > 0.998 ? "" : `${v.toFixed(3)}fr`;
    if (row.current!.style.gridTemplateRows !== rows) row.current!.style.gridTemplateRows = rows;
    if (!how) pose(all.current, u > 0.999 && u < 1.001 ? { o: 1 } : { s: mix(0.6, 1, u), o: smooth(u * 1.6) });
  });
  return <div ref={row} className="grid"><div className="flex min-h-0 flex-col justify-end"><div ref={all} style={{ transformOrigin: mine ? "100% 100%" : "0 100%" }}>{children}</div></div></div>;
}

function Dots() {
  return (
    <div role="img" aria-label="Amma is typing" className="relative flex w-fit gap-[5px] rounded-[18px] px-[15px] py-[14px]" style={{ background: THEIRS }}>
      <Tail />
      {[0, 1, 2].map((i) => <i key={i} className="relative size-[8px] animate-[pulse_1.1s_ease-in-out_infinite] rounded-full bg-[#66686e]" style={{ animationDelay: `${i * 0.16}s` }} />)}
    </div>
  );
}

/** Where it's got to. */
function Foot({ stage }: At) {
  const s = stage.sim;
  return (
    <>
      <h4 className="text-[17px] font-semibold leading-[22px]"><Words>{s.title}</Words></h4>
      <p className="flex items-center gap-[5px] text-[15px] leading-[21px]">{s.icon && <Sf key={s.icon} n={s.icon} size={15} width={2.4} className="swap-in" />}<Words>{s.detail}</Words></p>
    </>
  );
}
const STOP = "grid h-[40px] w-full place-items-center rounded-full bg-white/20 text-[15px] font-semibold";

/** Where you are, for as long as you share it. Folds up once you're home. */
function Trip({ stage }: At) {
  const s = stage.sim, alone = useAlone(), all = useRef<HTMLDivElement>(null), map = useRef<HTMLDivElement>(null), stop = useRef<HTMLDivElement>(null), emblem = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const x = stage.sim, f = clamp(x.fold.x, 0, 1);
    all.current!.style.visibility = x.phase === "sending" ? "hidden" : "";
    map.current!.style.height = `${(TRIP.map * (1 - f)).toFixed(1)}px`;
    map.current!.style.opacity = stop.current!.style.opacity = (1 - f).toFixed(3);
    stop.current!.style.height = `${(52 * (1 - f)).toFixed(1)}px`;
    emblem.current!.style.width = `${(48 * f).toFixed(1)}px`;
    pose(emblem.current, { s: mix(0.5, 1, f), o: f });
  });
  return (
    <div ref={all} className="relative ml-auto text-white" style={{ width: TRIP.w }}>
      <Tail mine />
      <div className="relative overflow-clip rounded-[20px]" style={{ background: MINE }}>
        <div ref={map} className="relative overflow-clip" inert={s.folded}>
          <button type="button" data-sound="none" data-trip aria-label={`Map. ${s.title}. Make it bigger`} tabIndex={alone ? undefined : -1} onClick={act(stage, () => s.enlarge(true))} className="piece-focus absolute inset-x-0 bottom-0 overflow-clip rounded-t-[20px] outline-offset-[-3px]" style={{ height: TRIP.map }}>
            <TripMap stage={stage} size={inBubble} />
            <span className="absolute inset-0 rounded-t-[20px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]" />
          </button>
        </div>
        <div className="px-[14px] py-[12px]">
          <div className="flex items-center tabular-nums">
            <div ref={emblem} className="shrink-0 origin-left overflow-visible">{s.folded && (s.home ? <House lit side={36} glow={false} /> : <span className="grid size-[36px] place-items-center rounded-full bg-white/20"><Sf n="nowhere" size={20} width={2.2} /></span>)}</div>
            <div className="min-w-0"><Foot stage={stage} /></div>
          </div>
          <div ref={stop} className="overflow-clip pt-[12px]" inert={s.folded}><Tap stage={stage} onTap={() => s.ask(true)} className={STOP}>Stop sharing</Tap></div>
        </div>
      </div>
    </div>
  );
}

/** What's left of one that you stopped. */
const Over = ({ line }: { line: Line }) => (
  <div className="relative ml-auto flex items-center gap-[12px] rounded-[20px] px-[14px] py-[12px] tabular-nums text-white" style={{ width: TRIP.w, background: MINE }}>
    <Tail mine />
    <span className="grid size-[36px] shrink-0 place-items-center rounded-full bg-white/20"><Sf n="nowhere" size={20} width={2.2} /></span>
    <span className="text-[15px] leading-[20px]"><b className="block text-[17px] font-semibold leading-[22px]">{line.words}</b>{line.more}</span>
  </div>
);

const isSaid = (l?: Line) => !!l && l.kind !== "time" && l.kind !== "note";
function Thread({ stage }: At) {
  const s = stage.sim, { lines } = s, mine = lines.findLast((l) => l.mine)?.id;
  return (
    <Move stage={stage} className="absolute inset-0" to={(x) => ({ y: x.floor - HIGH })}>
      <Scroller stage={stage} read={(x: LocationSim) => x.thread} up className="flex size-full flex-col justify-end" page="px-[16px] pt-[290px]">
        {lines.map((line, i) => {
          const before = lines[i - 1], after = lines[i + 1], same = (l?: Line) => isSaid(l) && !!l!.mine === !!line.mine;
          if (line.kind === "time") return <p key={line.id} className={`pb-[6px] text-center text-[12px] leading-[16px] text-[#66686e] ${i ? "pt-[22px]" : ""}`}>{line.words}</p>;
          if (line.kind === "note") return <Arrive key={line.id} stage={stage} at={line.at}><p className="flex items-center justify-center gap-[6px] pt-[14px] text-[13px] leading-[18px] text-[#66686e]"><Sf n={line.icon!} size={15} />{line.words}</p></Arrive>;
          const last = after ? !same(after) : !(s.typing >= 0 && !line.mine);
          return (
            <Arrive key={line.id} stage={stage} at={line.at} mine={line.mine} how={line.kind === "words" ? undefined : (x) => (x.phase === "sending" ? x.sent.x : 1)}>
              <div className={same(before) ? "pt-[3px]" : "pt-[10px]"}>
                {line.kind === "trip" ? <Trip stage={stage} /> : line.kind === "over" ? <Over line={line} /> : (
                  <p className={`relative w-fit max-w-[298px] rounded-[18px] px-[14px] py-[8px] text-[17px] leading-[22px] ${line.mine ? "ml-auto text-white" : ""}`} style={{ background: line.mine ? MINE : THEIRS }}>
                    {last && <Tail mine={line.mine} />}<span className="relative">{line.words}</span>
                  </p>
                )}
                {line.id === mine && s.receipt && <p className="fade-in pr-[4px] pt-[4px] text-right text-[12px] leading-[16px] text-[#66686e]"><Swap>{s.receipt}</Swap></p>}
              </div>
            </Arrive>
          );
        })}
        {s.typing >= 0 && <Arrive stage={stage} at={s.typing}><div className="pt-[10px]"><Dots /></div></Arrive>}
      </Scroller>
    </Move>
  );
}

function Header({ stage }: At) {
  const s = stage.sim;
  return (
    <div className={`absolute inset-x-0 top-0 h-[180px] bg-[linear-gradient(#fff_56%,rgba(255,255,255,.92)_76%,rgba(255,255,255,0))] transition-opacity duration-200 ${s.call === "none" ? "" : "opacity-0"}`} style={{ pointerEvents: "none" }} inert={s.call !== "none"}>
      <div className="pointer-events-auto absolute inset-x-[16px] top-[58px] flex justify-between">
        <Round stage={stage} n="left" label="Start over" onTap={() => s.clean()} size={22} />
        <Round stage={stage} n="phone" label="Call Amma" onTap={() => s.ring()} size={19} />
      </div>
      <div className="absolute inset-x-0 top-[58px] grid justify-items-center">
        <Monogram />
        <span className={`-mt-[5px] flex h-[28px] items-center gap-[5px] rounded-full px-[12px] text-[15px] font-semibold ${GLASS}`}>
          {s.isLive && <Sf n="location" size={12} className="drop-in text-[#0b5fdb]" />}Amma
        </span>
      </div>
    </div>
  );
}

const MENU: { n: Glyph; words: string; when?: (s: LocationSim) => boolean; tap: (s: LocationSim) => void }[] = [
  { n: "location", words: "Your location", when: (s) => s.canShare, tap: (s) => s.choose() },
  { n: "car", words: "Cab number", tap: (s) => s.sendCab() },
  { n: "clock", words: "Arrival time", when: (s) => !s.home, tap: (s) => s.sendArrival() },
];
function Composer({ stage }: At) {
  const s = stage.sim, alone = useAlone(), [draft, write] = useState(""), say = draft.trim();
  const send = act(stage, () => {
    if (!say) return;
    s.say(say);
    write("");
  });
  return (
    <>
      <div className="absolute inset-x-[16px] bottom-[38px] flex gap-[8px]">
        <Tap stage={stage} onTap={() => s.plus(!s.menu)} label="Add something" aria-haspopup="menu" aria-expanded={s.menu} className={`grid size-[44px] shrink-0 place-items-center rounded-full ${GLASS}`}><Sf n="plus" size={22} className={`transition-transform duration-200 ${s.menu ? "rotate-45" : ""}`} /></Tap>
        <div className={`flex h-[44px] min-w-0 flex-1 items-center rounded-[22px] pl-[16px] ${GLASS}`}>
          <input
            value={draft} placeholder="Message" aria-label="Message" autoComplete="off" enterKeyHint="send" tabIndex={alone ? undefined : -1} className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-[#66686e]"
            onFocus={act(stage, () => {})} onChange={(e) => (act(stage, () => {})(), write(e.target.value))}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") send();
              if (e.key === "Escape") e.currentTarget.blur();
            }}
          />
          {say && <Tap stage={stage} onTap={send} label="Send" className="drop-in grid size-[44px] shrink-0 place-items-center"><span className="grid size-[32px] place-items-center rounded-full text-white" style={{ background: MINE }}><Sf n="arrow" size={18} width={3} className="-rotate-90" /></span></Tap>}
        </div>
      </div>
      <Shows when={s.menu} role="menu" className="absolute bottom-[92px] left-[16px] z-10 w-[224px] origin-bottom-left overflow-hidden rounded-[20px] bg-white shadow-[0_8px_36px_rgba(0,0,0,.2),0_0_0_.5px_rgba(0,0,0,.08)]">
        {MENU.filter((m) => m.when?.(s) ?? true).map((m, i) => <Tap key={m.words} stage={stage} role="menuitem" onTap={() => m.tap(s)} className={`flex h-[48px] w-full items-center gap-[12px] px-[16px] text-left text-[17px] ${i ? "border-t border-[#e4e4e8]" : ""}`}><Sf n={m.n} size={19} width={2.3} className="text-[#0b5fdb]" />{m.words}</Tap>)}
      </Shows>
    </>
  );
}

/* ------------------------------------------------------- choosing how long */

const RULER = 386, TALL = 74;
/** Minutes, laid out along a road. The house stands at the one that gets you home. */
function drawRuler(g: CanvasRenderingContext2D, s: LocationSim) {
  const now = s.ruler.x, home = s.exact ? s.homeIn : null, middle = RULER / 2, top = 30, isHome = home !== null && Math.abs(home - now) < 0.5;
  const at = (m: number) => middle + (m - now) * GAP, fade = (x: number) => 1 - smooth((Math.abs(x - middle) - middle * 0.5) / (middle * 0.5));
  const reach = middle / GAP + 4;
  g.clearRect(0, 0, RULER, TALL);
  for (let m = Math.max(Math.floor(now - reach), 0); m <= Math.min(Math.ceil(now + reach), 180); m++) {
    const x = at(m), past = m <= now + 0.02, five = m % 5 === 0;
    g.globalAlpha = fade(x) * (past && !five ? 0.65 : 1);
    g.fillStyle = past ? MINE : five ? "#66686e" : "#c9cad0";
    g.beginPath();
    g.roundRect(x - 1, top, 2, m % 15 === 0 ? 20 : five ? 15 : 10, 1);
    g.fill();
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#66686e";
  g.font = `400 13px ${SYSTEM}`;
  for (let m = 15; m <= 180; m += 15) {
    if ((m > 60 && m % 30) || (home !== null && Math.abs(m - home) < 6)) continue;
    const x = at(m);
    if (x < -40 || x > RULER + 40) continue;
    g.globalAlpha = fade(x);
    g.fillText(m < 60 ? `${m} min` : m === 60 ? "1 hr" : m % 60 ? `${Math.floor(m / 60)}½ hr` : `${m / 60} hr`, x, top + 35);
  }
  if (home !== null) {
    const x = at(home), alpha = fade(x);
    g.globalAlpha = alpha;
    if (alpha > 0.01) {
      g.fillStyle = g.strokeStyle = isHome ? MINE : "#0c0d0f";
      g.lineWidth = 1.6;
      g.lineJoin = "round";
      g.beginPath();
      [[0.5, 0.04], [1, 0.5], [0.85, 0.5], [0.85, 0.96], [0.15, 0.96], [0.15, 0.5], [0, 0.5]].forEach(([a, b]) => g.lineTo(x - 10 + 20 * a, 3 + 18 * b));
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = isHome ? "#ffc83a" : "#fff";
      g.beginPath();
      g.roundRect(x - 3.2, 11, 6.4, 6, 1);
      g.fill();
      g.fillStyle = isHome ? "#0b5fdb" : "#0c0d0f";
      g.font = `600 13px ${SYSTEM}`;
      g.fillText("Home", x, top + 35);
    }
  }
  g.globalAlpha = 1;
  g.beginPath();
  g.roundRect(middle - 2, top - 5, 4, 30, 2);
  g.strokeStyle = "#fff";
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = MINE;
  g.fill();
}

function Ruler({ stage }: At) {
  const s = stage.sim, alone = useAlone(), ref = useRef<HTMLCanvasElement>(null), was = useRef(""), hand = useRef({ x: 0, trail: [] as [number, number][] });
  usePaint(stage, () => {
    const x = stage.sim, c = ref.current!, k = fit(c, RULER, TALL, stage.zoom * K, 1200), now = `${k.toFixed(2)} ${x.ruler.x.toFixed(3)} ${x.exact} ${x.homeIn.toFixed(2)}`;
    if (now === was.current) return;
    was.current = now;
    const g = c.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    drawRuler(g, x);
  });
  const touch = useTouch(stage, {
    down: (x) => {
      hand.current = { x, trail: [] };
      stage.sim.grab(x);
    },
    move: (x) => {
      const h = hand.current;
      stage.sim.slide(x);
      h.x = x;
      h.trail.push([performance.now(), x]);
      if (h.trail.length > 12) h.trail.shift();
    },
    up: () => {
      const now = performance.now(), [t, x] = hand.current.trail.find(([t]) => now - t < 90) ?? [now, hand.current.x];
      stage.sim.drop(now - t > 8 ? ((x - hand.current.x) / GAP / (now - t)) * 1000 : 0);
    },
  });
  return (
    <div
      role="slider" aria-label="How long" aria-valuemin={5} aria-valuemax={180} aria-valuenow={Math.round(s.span)} aria-valuetext={s.howLong} tabIndex={alone ? 0 : -1} {...touch}
      className="piece-focus relative cursor-ew-resize rounded-[12px]" style={{ height: TALL, touchAction: alone ? "none" : "pan-y" }}
      onKeyDown={(e) => {
        const at = stage.sim.ruler.target, to = { ArrowRight: at + 5, ArrowUp: at + 5, ArrowLeft: at - 5, ArrowDown: at - 5, Home: 5, End: 180 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        act(stage, () => stage.sim.set(to))();
      }}
    ><canvas ref={ref} aria-hidden className="pointer-events-none absolute left-0 top-0 max-w-none" style={{ width: RULER, height: TALL }} /></div>
  );
}

function Note({ n, ink, title, children }: { n: Glyph; ink: string; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-[12px] px-[20px] pt-[14px]">
      <span className="grid h-[22px] w-[28px] place-items-center" style={{ color: ink }}><Sf n={n} size={22} width={2.2} /></span>
      <p className="text-[15px] leading-[20px] text-[#66686e]"><b className="block pb-[2px] text-[17px] font-normal leading-[22px] text-[#0c0d0f]">{title}</b>{children}</p>
    </div>
  );
}

function Controls({ stage }: At) {
  const s = stage.sim, alone = useAlone();
  if (!s.allowed) return (
    <div className="pt-[20px]">
      <div className="px-[20px]"><h4 className="text-[22px] font-bold leading-[28px]">Your location is off</h4><p className="pt-[4px] text-[15px] leading-[20px] text-[#66686e]">Turn it on and Amma can watch you get home. Or send the cab’s number for now.</p></div>
      <div className="grid gap-[8px] p-[16px] pt-[24px]"><Tap stage={stage} onTap={() => s.allow()} className={MAIN}>Turn it on</Tap><Tap stage={stage} onTap={() => s.send()} className={PLAIN}>Send the cab’s number</Tap></div>
    </div>
  );
  return (
    <div className="pt-[14px]">
      <div className="flex min-h-[54px] items-center gap-[12px] px-[20px]">
        <div className="min-w-0 flex-1 tabular-nums">
          <h4 className="text-[22px] font-bold leading-[28px]"><Words>{s.howLong}</Words></h4>
          <p className={`flex items-center gap-[5px] pt-[3px] text-[15px] leading-[20px] ${s.isShort ? "text-[#9a5b00]" : "text-[#66686e]"}`}>{s.isShort && <Sf n="warning" size={14} />}{s.untilWhen}</p>
        </div>
        {s.exact && !s.isUntilHome && <Tap stage={stage} onTap={() => s.toHome()} label="Until you’re home" className="drop-in grid size-[44px] place-items-center rounded-full bg-[#f0f0f3] text-[#0b5fdb]"><Sf n="house" size={21} /></Tap>}
      </div>
      <div className="pt-[10px]"><Ruler stage={stage} /></div>
      <div className="mx-[20px] mt-[14px] h-px bg-[#e4e4e8]" />
      {s.scene === "battery" ? <Note n="battery" ink="#c92a1e" title="6% left. It may not last till home">We’ll update Amma every 3 min to save it. If it dies, we’ll tell Amma that’s why.</Note>
        : !s.exact ? <Note n="around" ink="#0c0d0f" title="Amma can’t see your street">Only roughly where you are, so we can’t tell when you’re home.</Note> : (
          <button type="button" data-sound="none" role="switch" aria-checked={s.checks} tabIndex={alone ? undefined : -1} onClick={act(stage, () => s.lateCheck())} className="piece-focus mx-[14px] mt-[8px] flex w-[358px] items-center gap-[12px] rounded-[12px] px-[6px] py-[6px] text-left">
            <span className="flex-1 text-[15px] leading-[20px] text-[#66686e]"><b className="block pb-[2px] text-[17px] font-normal leading-[22px] text-[#0c0d0f]">Check on me if I’m late</b>Not home by {s.lateBy}? We’ll ask you, then tell Amma.</span>
            <span className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 ${s.checks ? "bg-[#0b6bf2]" : "bg-[#e4e4e8]"}`}><i className={`absolute left-[2px] top-[2px] size-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,.2)] transition-transform duration-250 ease-[cubic-bezier(.3,1.2,.5,1)] ${s.checks ? "translate-x-[20px]" : ""}`} /></span>
          </button>
        )}
      <div className="grid gap-[8px] p-[16px] pt-[18px]">
        {!s.exact && <Tap stage={stage} onTap={() => s.beExact()} className={MAIN}>Use my exact location</Tap>}
        <Tap stage={stage} onTap={() => s.send()} className={s.exact ? MAIN : PLAIN}>{s.exact ? "Share with Amma" : "Share this with Amma"}</Tap>
      </div>
    </div>
  );
}

type Rect = { x: number; y: number; w: number; h: number };
const blend = (a: Rect, b: Rect, t: number): Rect => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), w: mix(a.w, b.w, t), h: mix(a.h, b.h, t) });
/** The button, the card it opens into, and the message that turns into. */
function shape(x: LocationSim) {
  const still = motion.reduced, whole = x.values.morph !== false && !still, o = whole ? x.open.x : 1, m = whole ? x.sent.x : 0;
  const tall = x.high.x, card = { x: 8, y: HIGH - 8 - tall + x.pulled.x + (whole || still ? 0 : (1 - x.open.x) * (tall + 20)), w: 386, h: tall }, message = { x: WIDE - 16 - TRIP.w, y: x.low.x - TRIP.map - TRIP.foot, w: TRIP.w, h: TRIP.map + TRIP.foot };
  return {
    o, m, box: blend(blend(BUTTON, card, o), message, m), map: Math.max(mix(mix(BUTTON.h / 2, CARDMAP, o), TRIP.map, m), 0), radius: Math.max(mix(mix(BUTTON.h / 2, 46, o), 20, m), 0),
    seen: whole ? (x.phase === "chatting" && o < 0.004 ? 0 : 1) : still ? x.open.x * (1 - x.sent.x) : 1 - x.sent.x,
  };
}
const cardSize = (x: LocationSim) => {
  const { box, map } = shape(x);
  return [Math.max(box.w, 1), Math.max(map, 1)] as const;
};

/** It's one thing the whole way, so you can see where it went. */
function Surface({ stage }: At) {
  const s = stage.sim, r = useRef<Record<string, HTMLElement | null>>({}), set = (k: string) => (el: HTMLElement | null) => void (r.current[k] = el);
  usePaint(stage, () => {
    const x = stage.sim, { o, m, box, map, radius, seen } = shape(x), el = r.current, k = o * (1 - m);
    el.all!.style.visibility = x.phase === "sharing" || seen <= 0 ? "hidden" : "";
    el.dim!.style.opacity = (0.22 * clamp(x.open.x, 0, 1) * (1 - clamp(x.sent.x, 0, 1))).toFixed(3);
    if (x.phase === "sharing") return;
    pose(el.all, { x: box.x, y: box.y });
    el.all!.style.opacity = seen.toFixed(3);
    el.card!.style.cssText = `width:${Math.max(box.w, 1).toFixed(2)}px;height:${Math.max(box.h, 1).toFixed(2)}px;border-radius:${radius.toFixed(1)}px;box-shadow:0 ${mix(2, 12, k).toFixed(1)}px ${mix(8, 56, k).toFixed(1)}px rgba(0,0,0,${(0.1 + 0.14 * k).toFixed(3)}),0 0 0 ${(1 - smooth(o * 3)).toFixed(2)}px #e4e4e8`;
    el.map!.style.height = `${map.toFixed(2)}px`;
    el.map!.style.opacity = smooth((o - 0.12) / 0.5).toFixed(3);
    el.shut!.style.opacity = (smooth((o - 0.75) / 0.25) * (1 - smooth(m * 4))).toFixed(3);
    pose(el.controls, { y: map, s: box.w / 386, o: smooth((o - 0.4) / 0.5) * (1 - smooth(m * 3.2)) });
    pose(el.foot, { y: map, s: box.w / TRIP.w, o: smooth((m - 0.4) / 0.45) });
    el.label!.style.opacity = (1 - smooth(o * 3.5)).toFixed(3);
    el.tint!.style.opacity = smooth(m * 1.6).toFixed(3);
    const tip = smooth((m - 0.6) / 0.4);
    el.tail!.style.transform = `translate(${(box.w - 19.4).toFixed(2)}px, ${(box.h - 19).toFixed(2)}px) scale(${tip.toFixed(3)})`;
  });
  const pull = useRef([0, 0, 0]), touch = useTouch(stage, {
    down: (_, y) => (pull.current = [y, y, 0]),
    move: (_, y) => {
      pull.current[2] = (y - pull.current[1]) * 60;
      pull.current[1] = y;
      stage.sim.pull(y - pull.current[0]);
    },
    up: () => stage.sim.letGo(pull.current[2]),
  });
  const up = s.phase === "choosing";
  return (
    <>
      <div ref={set("dim")} aria-hidden onClick={up ? act(stage, () => s.dismiss()) : undefined} className={`absolute inset-0 bg-black ${up ? "" : "pointer-events-none"}`} style={{ opacity: 0 }} />
      <div ref={set("all")} className="absolute left-0 top-0" inert={!up} role={up ? "dialog" : undefined} aria-label={up ? "Share your location" : undefined}>
        <span ref={set("tail")} aria-hidden className="absolute left-0 top-0 block h-[19px] w-[25px] origin-bottom-left"><svg viewBox="0 0 25 19" className="absolute inset-0" fill={MINE}><path d="M19 0C19 10 20.2 15.6 24.6 18.6 20.1 19.2 14 17.4 10 14.6L0 0Z" /></svg></span>
        <div ref={set("card")} className="relative overflow-clip bg-white">
          <i ref={set("tint")} className="absolute inset-0" style={{ background: MINE }} />
          <div ref={set("map")} className="relative w-full overflow-clip bg-[#f4f1ea]" style={{ touchAction: "none" }} {...(up ? touch : {})}>
            {s.phase !== "sharing" && (
              <div className="absolute inset-0 transition-[filter] duration-300" style={{ filter: s.allowed ? undefined : "blur(9px)" }}><TripMap stage={stage} size={cardSize} drawn={(x) => (x.values.morph === false ? 1 : smooth((x.open.x - 0.45) / 0.55))} /></div>
            )}
            {!s.allowed && <span className="absolute inset-0 grid place-items-center"><span className="grid size-[68px] place-items-center rounded-full bg-white shadow-[0_4px_24px_rgba(0,0,0,.16)]"><Sf n="nowhere" size={34} width={2.1} /></span></span>}
            <div ref={set("shut")} className="absolute right-[12px] top-[12px]" data-own><Round stage={stage} n="close" label="Close" onTap={() => s.dismiss()} /></div>
          </div>
          <div ref={set("controls")} className="absolute left-0 top-0 w-[386px] origin-top-left"><Controls stage={stage} /></div>
          <div ref={set("foot")} aria-hidden className="pointer-events-none absolute left-0 top-0 origin-top-left px-[14px] py-[12px] text-white" style={{ width: TRIP.w }}>{s.phase === "sending" && <Foot stage={stage} />}<span className={`${STOP} mt-[12px]`}>Stop sharing</span></div>
          <div ref={set("label")} aria-hidden className="pointer-events-none absolute left-0 top-0 flex items-center justify-center gap-[8px] text-[15px] font-medium" style={{ width: BUTTON.w, height: BUTTON.h }}><ShareLabel /></div>
        </div>
      </div>
    </>
  );
}
const ShareLabel = () => <><Sf n="location" size={15} className="text-[#0b5fdb]" />Share until you’re home</>;

/* ------------------------------------------------------------- if it's wrong */

/** Is this the right way? It goes to Amma if you don't say. */
function Check({ stage }: At) {
  const s = stage.sim, alone = useAlone(), rim = useRef<SVGRectElement>(null), sos = useRef<HTMLSpanElement>(null);
  usePaint(stage, () => {
    rim.current?.setAttribute("stroke-dasharray", `${(stage.sim.patience / PATIENCE).toFixed(4)} 1`);
    if (sos.current) sos.current.style.transform = `scaleX(${clamp(stage.sim.sos.x, 0, 1).toFixed(3)})`;
  });
  const calling = s.sos.x >= 1, line = "flex min-h-[56px] w-full items-center gap-[14px] px-[16px] text-left text-[17px] leading-[21px]";
  const more = (words: string) => <span className="block text-[15px] leading-[19px] text-[#66686e]">{words}</span>;
  const press = act(stage, () => s.press(true)), lift = () => void (s.holding && s.press(false));
  const hold = {
    onPointerDown: press, onPointerUp: lift, onPointerLeave: lift, onPointerCancel: lift, onKeyUp: lift, onBlur: lift,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) press();
    },
  };
  return (
    <div role="alertdialog" aria-label="Is this the right way?" className="fade-in relative mx-[8px] mb-[8px] grid gap-[18px] rounded-[43px] bg-white p-[16px] pt-[22px] shadow-[0_8px_48px_rgba(0,0,0,.22)]">
      <div className="px-[4px]">
        <h4 className="text-[20px] font-bold leading-[25px]">{s.check === "help" ? "Get help" : s.check === "told" ? "Amma’s been told" : "Is this the right way?"}</h4>
        <p className="pt-[4px] text-[15px] leading-[20px] tabular-nums text-[#66686e]">{s.check === "help" ? "Amma can see exactly where the cab is." : s.check === "told" ? "You didn’t answer, so Amma has the cab’s number and can see where it is." : `Your cab turned onto Old Airport Road. If you don’t answer, we’ll tell Amma in ${Math.ceil(s.patience)} sec.`}</p>
      </div>
      {s.check === "help" && (
        <div className="overflow-clip rounded-[24px] bg-[#f0f0f3]">
          <Tap stage={stage} onTap={() => s.ring()} className={line}><Sf n="phone" size={21} className="w-[26px]" />Call Amma</Tap>
          <Tap stage={stage} onTap={() => s.sendCab()} className={`${line} border-t border-[#e4e4e8]`}><Sf n="car" size={22} className="w-[26px]" /><span>Send Amma the cab’s number{more(CAB)}</span></Tap>
          <button type="button" data-sound="none" tabIndex={alone ? undefined : -1} className={`${line} piece-focus relative touch-none border-t border-[#e4e4e8] text-[#c92a1e]`} {...hold}>
            <span ref={sos} aria-hidden className="absolute inset-0 origin-left bg-[#c92a1e]/16" />
            <b className="relative w-[26px] text-center text-[13px] font-bold">SOS</b><span className="relative">{calling ? "Calling 112" : "Call 112"}<span className="block text-[15px] leading-[19px]">{calling ? "This demo stops here" : s.holding ? "Keep holding" : "Hold for 2 seconds"}</span></span>
          </button>
        </div>
      )}
      <div className="flex gap-[8px]">
        {s.check !== "help" && <Tap stage={stage} onTap={() => s.getHelp()} className={`${PLAIN} text-[#c92a1e]`}>Get help</Tap>}
        <Tap stage={stage} onTap={() => s.imFine()} className={s.check === "help" ? PLAIN : `${WIDEBUTTON} bg-[#0c0d0f] text-white`}>{s.check === "asking" ? "I’m fine" : "I’m fine now"}</Tap>
      </div>
      {s.check === "asking" && <svg aria-hidden className="pointer-events-none absolute inset-0 size-full"><rect ref={rim} x="1.5" y="1.5" rx="41.5" pathLength="1" fill="none" stroke={SLOW} strokeWidth="3" strokeLinecap="round" style={{ width: "calc(100% - 3px)", height: "calc(100% - 3px)" }} /></svg>}
    </div>
  );
}

function Call({ stage }: At) {
  const s = stage.sim, ringing = s.call === "ringing", round = "grid size-[46px] place-items-center rounded-full text-white";
  return (
    <Shows when={s.call !== "none"} className="absolute inset-x-[12px] top-[58px] z-40 flex items-center gap-[12px] rounded-full bg-white p-[10px] shadow-[0_8px_48px_rgba(0,0,0,.24)]" style={{ translate: s.call === "none" ? "0 -24px" : undefined }}>
      <Monogram side={44} />
      <div role="status" className="min-w-0 flex-1"><b className="block text-[17px] font-semibold leading-[22px]">Amma</b><span className="block text-[15px] leading-[18px] tabular-nums text-[#66686e]">{s.calling}</span></div>
      <Tap stage={stage} onTap={() => s.hangUp()} label={ringing ? "Decline" : "Hang up"} className={`${round} bg-[#d93025]`}><Sf n="phone" size={21} className="rotate-[135deg]" /></Tap>
      {ringing && <Tap stage={stage} onTap={() => s.pickUp()} label="Answer" className={`${round} drop-in bg-[#1e9e4a]`}><Sf n="phone" size={21} /></Tap>}
    </Shows>
  );
}

function Sure({ stage }: At) {
  const s = stage.sim;
  return (
    <Shows when={s.stopping} className="absolute inset-0 z-50 grid place-items-center">
      <button type="button" data-sound="none" tabIndex={-1} aria-label="Keep sharing" onClick={act(stage, () => s.ask(false))} className="absolute inset-0 bg-black/25" />
      <div role="alertdialog" aria-label="Stop sharing with Amma?" className="relative grid w-[300px] gap-[8px] rounded-[34px] bg-white p-[14px] pt-[22px] shadow-[0_12px_56px_rgba(0,0,0,.25)]">
        <div className="px-[10px] pb-[10px]"><h4 className="text-[17px] font-semibold leading-[22px]">Stop sharing with Amma?</h4><p className="pt-[6px] text-[15px] leading-[20px] text-[#66686e]">You’re not home yet, so Amma won’t see you get there.</p></div>
        <Tap stage={stage} onTap={() => s.stop()} className={`${PLAIN} min-h-[48px]! text-[#c92a1e]`}>Stop sharing</Tap>
        <Tap stage={stage} onTap={() => s.ask(false)} className={`${PLAIN} min-h-[48px]!`}>Keep sharing</Tap>
      </div>
    </Shows>
  );
}

export default function LocationView({ stage }: At) {
  const s = useRev(stage), shows = s.canShare || s.phase === "choosing";
  return (
    <IPhone stage={stage} time={() => clock(stage.sim.now, false)}>
      <div className="absolute inset-0 select-none overflow-clip bg-white text-[#0c0d0f]">
        <Thread stage={stage} />
        <Header stage={stage} />
        <Move stage={stage} className="absolute inset-0 pointer-events-none" to={(x) => ({ o: 1 - x.raise.x * 2 })}>
          <div className="pointer-events-auto absolute inset-x-0 bottom-0">
            {!s.check && <Composer stage={stage} />}
          </div>
          {s.canShare && (
            <Tap stage={stage} onTap={() => s.choose()} className="fade-in pointer-events-auto absolute! flex items-center justify-center gap-[8px] rounded-full bg-white text-[15px] font-medium shadow-[0_2px_8px_rgba(0,0,0,.1),0_0_0_1px_#e4e4e8]" style={{ left: BUTTON.x, top: BUTTON.y, width: BUTTON.w, height: BUTTON.h }}><ShareLabel /></Tap>
          )}
        </Move>
        {s.menu && <button type="button" data-sound="none" tabIndex={-1} aria-label="Close" onClick={act(stage, () => s.plus(false))} className="absolute inset-x-0 top-0 h-[660px]" />}
        {s.check && !s.isBig && <div className="absolute inset-x-0 bottom-0"><Check stage={stage} /></div>}
        {(shows || s.phase === "sending" || s.open.x > 0) && <Surface stage={stage} />}
        {(s.isBig || s.big.x > 0.005) && <BigMap stage={stage} />}
        <Call stage={stage} />
        <Sure stage={stage} />
      </div>
    </IPhone>
  );
}
