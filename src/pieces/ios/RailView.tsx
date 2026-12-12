"use client";
import { useRef, type ReactNode } from "react";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { BERTH, boardAt, clock, LATE, MINE, NAME, NUMBER, PLACES, ROOF, timer, TRAIN, type RailSim } from "../rail";
import { act, HIGH, IPhone, pose, Sf, Swap, Tap, useAlone, usePaint, useRev, useTouch, WIDE, Words, type Glyph } from "./kit";
import { Sketch } from "./signs";
import { back, berthAt, berths, feet, station, strip } from "./station";

/* Station-sign yellow is your coach. Blue is you. */

type At = { stage: Stage<RailSim> };
const QUIET = "text-[#59606a]", BIG = "grid min-h-[54px] w-full place-items-center rounded-full bg-[#ffc61a] px-[16px] text-[17px] font-semibold text-[#14120a]";
const Line = ({ className = "my-[14px]" }: { className?: string }) => <div className={`h-px bg-[#e3e6ea] ${className}`} />;

function Round({ stage, n, label, onTap }: At & { n: Glyph; label: string; onTap: () => void }) {
  return <Tap stage={stage} onTap={onTap} label={label} className="grid size-[44px] place-items-center rounded-full bg-white shadow-[0_1px_10px_rgba(0,0,0,.08),0_0_0_.5px_rgba(0,0,0,.05)]"><Sf key={n} n={n} size={21} width={2.2} className="swap-in" /></Tap>;
}

/* ------------------------------------------------------------- the platform */

/* How much of it's painted. The card covers the rest. */
const TOP = ROOF - 16, TALL = 535, FEET = 450, REACH = 170;

/** Drag it to look along the platform. */
function Platform({ stage }: At) {
  const s = stage.sim, grip = useRef({ x: 0, on: false, trail: [] as [time: number, x: number][] });
  const touch = useTouch(stage, {
    down: (x) => (grip.current = { x, on: false, trail: [] }),
    move: (x) => {
      const g = grip.current, { sim } = stage;
      if (!g.on) {
        if (Math.abs(x - g.x) < 6) return;
        Object.assign(g, { on: true, x });
        sim.grab();
      }
      sim.drag((g.x - x) / 28);
      g.trail.push([performance.now(), x]);
      if (g.trail.length > 24) g.trail.shift();
    },
    up: (x) => {
      const { on, trail } = grip.current, now = performance.now(), from = trail.find(([t]) => now - t < 90);
      if (on) stage.sim.drop(from && now - from[0] > 8 ? Math.max(-40, Math.min(40, ((from[1] - x) / 28 / (now - from[0])) * 1000)) : 0);
    },
  });
  const all = (g: CanvasRenderingContext2D, x: RailSim) => {
    const p = x.push.x;
    // You've gone over to another one, so it slides in underneath.
    for (const y of p < 1 ? [-p * TALL, (1 - p) * TALL] : [0]) {
      g.save();
      g.beginPath();
      g.rect(0, y, WIDE, TALL);
      g.clip();
      g.translate(0, y - TOP);
      station(g, x, TOP + TALL);
      g.restore();
    }
  };
  return (
    <div className="absolute inset-x-0 bottom-0 cursor-grab active:cursor-grabbing" style={{ top: ROOF, touchAction: "pan-y" }} {...touch}>
      <div className="absolute inset-x-0 bottom-0 top-[400px] bg-[#e9e6e1]" />
      <Sketch stage={stage} w={WIDE} h={TALL} most={1200} style={{ left: 0, top: TOP - ROOF }} draw={all}
        now={(x) => `${x.look.toFixed(3)} ${x.edge.toFixed(1)} ${x.back?.toFixed(2)} ${x.turn.x.toFixed(3)} ${x.push.x.toFixed(3)} ${x.train} ${x.aboard} ${x.lost}`} />
      <Sketch stage={stage} w={WIDE} h={REACH} style={{ left: 0, top: FEET - ROOF }}
        now={(x) => !x.aboard && x.push.x === 1 && `${motion.reduced ? 0 : x.t.toFixed(3)} ${x.look.toFixed(3)} ${x.you.toFixed(2)} ${x.edge.toFixed(1)} ${x.title}`}
        draw={(g, x) => {
          g.translate(0, -FEET);
          feet(g, x);
        }} />
      {s.lost && <span className="sr-only">You’re under {boardAt(s.look, false).code}</span>}
    </div>
  );
}

/* ---------------------------------------------------------------- the words */

function Header({ stage }: At) {
  const s = stage.sim;
  const share = () => {
    navigator.clipboard?.writeText(`I’m on the ${NAME}, ${NUMBER}. Coach ${MINE.code}, berth ${BERTH}.`).catch(() => {});
    s.copy();
  };
  return (
    <div className="absolute inset-x-[16px] top-[62px] flex items-center justify-between">
      <Round stage={stage} n="left" label="Start over" onTap={() => s.clean()} />
      <div className="text-center">
        <h4 className="text-[17px] font-semibold leading-[22px]">{NAME}</h4>
        <p role="status" className={`text-[13px] leading-[18px] tabular-nums ${QUIET}`}>{s.copied ? <Swap>Copied, so you can send it</Swap> : s.aboard ? <Swap>{`${NUMBER} to Chennai`}</Swap> : <>{NUMBER}, platform <Swap>{s.platform}</Swap></>}</p>
      </div>
      <Round stage={stage} n={s.copied ? "check" : "share"} label="Copy your coach and berth" onTap={share} />
    </div>
  );
}

/** How long it's still here for. */
function Timer({ stage }: At) {
  const ring = useRef<SVGCircleElement>(null), round = 158.65;
  usePaint(stage, () => ring.current!.setAttribute("stroke-dashoffset", (round * (1 - stage.sim.left)).toFixed(1)));
  return (
    <>
      <svg viewBox="0 0 60 60" className="absolute inset-0 -rotate-90"><circle ref={ring} cx="30" cy="30" r="25.25" fill="none" stroke="#14120a" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={round} /></svg>
      <span className="text-[18px] font-bold tabular-nums">{timer(stage.sim.seconds)}</span>
    </>
  );
}

/** What to do now. */
function Order({ stage }: At) {
  const s = stage.sim;
  return (
    <div className="absolute inset-x-[16px] top-[120px] flex h-[60px] items-center gap-[14px]">
      <span aria-hidden className="relative grid size-[60px] shrink-0 place-items-center rounded-full bg-[#ffc61a] text-[#14120a]">
        {s.train === "stopped" && !s.aboard ? <Timer stage={stage} /> : <Sf key={s.icon} n={s.icon} size={30} width={2.7} className="swap-in" />}
      </span>
      <div className="min-w-0 tabular-nums">
        <h3 className="whitespace-nowrap text-[28px] font-bold leading-[33px] tracking-[-.01em]"><Words>{s.title}</Words></h3>
        <p className={`text-[15px] leading-[20px] ${QUIET}`}><Words>{s.detail}</Words></p>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- the card */

const STRIP = 346;
/** The whole train. Drag along it to look down the platform. */
function Strip({ stage }: At) {
  const s = stage.sim, alone = useAlone();
  const see = (x: number) => stage.sim.point(back(x - 28, STRIP));
  const touch = useTouch(stage, { down: see, move: see, up: () => stage.sim.letGo() });
  const go = (to: number) => act(stage, () => {
    s.point(to);
    s.letGo();
  });
  return (
    <div
      role="slider" tabIndex={alone ? 0 : -1} aria-label="Look along the train" aria-valuemin={0} aria-valuemax={560} aria-valuenow={Math.round(s.look)}
      aria-valuetext={`Under ${boardAt(s.look, s.flipped).code}.${s.lost ? "" : s.here ? ` You’re beside ${MINE.code}.` : ` ${MINE.code} is ${s.metres} metres to your ${s.gap < 0 ? "left" : "right"}.`}`}
      className="piece-focus relative h-[92px] cursor-ew-resize rounded-[8px] outline-offset-4" style={{ touchAction: "pan-y" }} {...touch}
      onKeyDown={(e) => {
        const to = { ArrowLeft: s.look - 24.2, ArrowDown: s.look - 24.2, ArrowRight: s.look + 24.2, ArrowUp: s.look + 24.2, Home: 0, End: 560 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        go(to)();
      }}
    >
      <Sketch stage={stage} w={STRIP} h={92} style={{ left: 0, top: 0 }}
        now={(x) => `${x.you.toFixed(1)} ${x.loose || x.lost ? x.look.toFixed(1) : ""} ${x.turn.x.toFixed(3)} ${x.target.toFixed(1)} ${x.aboard} ${x.lost}`}
        draw={(g, x) => strip(g, x, STRIP, x.loose ? x.look : null)} />
    </div>
  );
}

function Fact({ label, value, urgent = false, fresh = false }: { label: string; value: string; urgent?: boolean; fresh?: boolean }) {
  return (
    <div>
      <p className={`text-[13px] leading-[18px] ${QUIET}`}>{label}</p>
      <p className="text-[20px] font-semibold leading-[26px] tabular-nums"><span className={`-mx-[7px] inline-block whitespace-nowrap rounded-[6px] px-[7px] transition-colors duration-300 ${fresh ? "bg-[#ffc61a] text-[#14120a]" : urgent ? "text-[#c4261d]" : ""}`}><Words>{value}</Words></span></p>
    </div>
  );
}

function Finding({ stage }: At) {
  const s = stage.sim, stopped = s.train === "stopped";
  return (
    <>
      <Strip stage={stage} />
      <Line />
      {s.lost ? <Tap stage={stage} onTap={() => s.stand()} className={BIG}><span>I’m under <Swap className="tabular-nums">{boardAt(s.look, false).code}</Swap></span></Tap> : (
        <>
          <div className="grid grid-cols-3 gap-[8px]">
            {stopped ? <Fact label="Leaves in" value={timer(s.seconds)} urgent={s.seconds <= 30} /> : <Fact label="Comes in" value={s.train === "coming" ? "Now" : `${s.minutes} min`} />}
            <Fact label="Platform" value={`${s.platform}`} fresh={s.crossing} />
            {s.rushed ? <Fact label="Then walk" value={`${s.coachesAway} coaches`} /> : <Fact label={`Berth ${MINE.code}`} value={`${BERTH} lower`} />}
          </div>
          {stopped && <Tap stage={stage} onTap={() => s.getOn()} className={`${BIG} fade-in mt-[14px]`}>I’m on the train</Tap>}
        </>
      )}
    </>
  );
}

function Switch({ stage, on, flip, title, children }: At & { on: boolean; flip: () => void; title: string; children: ReactNode }) {
  const alone = useAlone();
  return (
    <button type="button" data-sound="none" role="switch" aria-checked={on} tabIndex={alone ? undefined : -1} onClick={act(stage, flip)} className="piece-focus mb-[6px] flex w-full items-center gap-[12px] rounded-[10px] text-left outline-offset-4">
      <span className={`flex-1 text-[15px] leading-[20px] tabular-nums ${QUIET}`}><b className="block pb-px text-[17px] font-normal leading-[22px] text-[#101214]">{title}</b>{children}</span>
      <span className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-[#17803d]" : "bg-[#dfe3e8]"}`}><i className={`absolute left-[2px] top-[2px] size-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,.2)] transition-transform duration-250 ease-[cubic-bezier(.3,1.2,.5,1)] ${on ? "translate-x-[20px]" : ""}`} /></span>
    </button>
  );
}

function Late({ stage }: At) {
  const s = stage.sim;
  return (
    <>
      <div className="grid gap-[4px]">
        {PLACES.map((p) => {
          const gap = p.at - s.you, far = Math.round(Math.abs(gap) / 5) * 5, side = gap < 0 ? "left" : "right";
          return (
            <Tap key={p.name} stage={stage} onTap={() => s.show(p.at)} label={`${p.name}, ${far} metres to your ${side}. Show it on the platform`} className="flex h-[56px] w-full items-center gap-[14px] rounded-[12px] text-left">
              <span className="grid size-[40px] shrink-0 place-items-center rounded-[8px] bg-[#155ab0] text-white"><Sf n={p.n} size={23} /></span>
              <span className={`flex-1 text-[15px] leading-[20px] ${QUIET}`}><b className="block pb-px text-[17px] font-normal leading-[22px] text-[#101214]">{p.name}</b>{p.more}</span>
              <span className={`flex items-center gap-[6px] text-[15px] font-medium tabular-nums ${QUIET}`}><Sf n={gap < 0 ? "back" : "arrow"} size={17} width={2.3} />{far} m</span>
            </Tap>
          );
        })}
      </div>
      <Line className="my-[12px]" />
      <Switch stage={stage} on={s.calls} flip={() => s.set("calls")} title="Tell me when to get up">At {clock(LATE)}, so there’s time to walk</Switch>
    </>
  );
}

const NEXT = [["Brindavan Express", 48, 1, 41], ["Shatabdi Express", 125, 3, 6]] as const;
function Missed() {
  const alone = useAlone();
  return (
    <>
      <h4 className="pb-[4px] text-[17px] font-semibold leading-[22px]">Next to Chennai</h4>
      {NEXT.map(([name, minutes, platform, seats], i) => (
        <div key={name}>
          {i > 0 && <Line className="my-[4px]" />}
          <div className="flex h-[58px] items-center gap-[12px]">
            <p className={`flex-1 text-[15px] leading-[20px] tabular-nums ${QUIET}`}><b className="block pb-px text-[17px] font-normal leading-[22px] text-[#101214]">{name}</b>{clock(minutes)}, platform {platform}</p>
            <span className={`text-[15px] font-medium tabular-nums ${seats < 10 ? "text-[#c4261d]" : "text-[#17803d]"}`}>{seats} seats left</span>
          </div>
        </div>
      ))}
      <p className={`pb-[18px] pt-[12px] text-[13px] leading-[18px] ${QUIET}`}>A ticket can’t be refunded once its train has left.</p>
      <a href="https://www.irctc.co.in" target="_blank" rel="noreferrer" tabIndex={alone ? undefined : -1} className={`piece-focus flex items-center justify-center gap-[7px] transition-transform duration-150 ease-out active:scale-[0.965] ${BIG.replace("grid ", "").replace("place-items-center ", "")}`}>Book on IRCTC<Sf n="corner" size={16} width={2.6} /></a>
    </>
  );
}

/** Inside your coach: which way to your berth. */
function Aboard({ stage }: At) {
  const s = stage.sim, at = berthAt(STRIP);
  return (
    <>
      <div role="img" aria-label={`Berth ${BERTH} is in the third bay from your door, the lower one`}>
        <div className={`relative h-[74px] ${s.flipped ? "-scale-x-100" : ""}`}><Sketch stage={stage} w={STRIP} h={74} style={{ left: 0, top: 0 }} now={(x) => x.walked.x.toFixed(3)} draw={(g, x) => berths(g, STRIP, 74, x.walked.x)} /></div>
        <div className={`relative mt-[8px] flex h-[22px] items-center justify-between text-[13px] ${s.flipped ? "flex-row-reverse" : ""} ${QUIET}`}>
          <span>Your door</span><span>Other door</span>
          <b className="absolute -translate-x-1/2 font-semibold text-[#101214]" style={{ left: s.flipped ? STRIP - at : at }}>Berth {BERTH}</b>
        </div>
      </div>
      <Line />
      <Switch stage={stage} on={s.wakes} flip={() => s.set("wakes")} title="Wake me before Chennai">At {clock(6 + 305)}, 20 min before it gets there</Switch>
    </>
  );
}

function Card({ stage }: At) {
  const s = stage.sim, { mood } = s, el = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const { card } = stage.sim, tall = `${(HIGH - 8 - card.x).toFixed(1)}px`;
    pose(el.current, { y: card.x });
    if (el.current!.style.height !== tall) el.current!.style.height = tall;
  });
  return (
    <div ref={el} className="absolute left-[8px] top-0 w-[386px] overflow-clip rounded-[46px] bg-white shadow-[0_6px_40px_rgba(0,0,0,.14)]">
      <div key={mood} className="fade-in px-[20px] pb-[16px] pt-[20px]">
        {mood === "late" ? <Late stage={stage} /> : mood === "missed" ? <Missed /> : mood === "aboard" ? <Aboard stage={stage} /> : <Finding stage={stage} />}
      </div>
    </div>
  );
}

export default function RailView({ stage }: At) {
  useRev(stage);
  return (
    <IPhone stage={stage} time={() => clock(0, false)}>
      <div className="absolute inset-0 select-none overflow-clip bg-[#f3f4f6] text-[#101214]">
        <Platform stage={stage} />
        <Header stage={stage} />
        <Order stage={stage} />
        <Card stage={stage} />
      </div>
    </IPhone>
  );
}
