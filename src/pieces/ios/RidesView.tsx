"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { clamp } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { BARS, CARS, clock, digits, half, JAMS, LAST, MAP, WAY, type Car, type RidesSim, type Tone } from "../rides";
import { ALL, NEAR } from "./bengaluru";
import { act, HIGH, IPhone, Move, pose, rupees, Sf, Shows, smooth, Tap, useAlone, usePaint, useRev, useTouch, WIDE, Words, type Glyph } from "./kit";
import { Streets, trail } from "./map";
import { Camera, type P } from "./road";

/* Black on white, with green kept for money you don't spend. */

type At = { stage: Stage<RidesSim> };
const INK = "#0b0b0c", QUIET = "#66666b", BAR = "#d6d6db", JAM = "#f0931b";
const TONE: Record<Tone, string> = { plain: INK, good: "#0a7638", warn: "#8f5400", bad: "#c4281c" };
const soft = (tone: Tone) => (tone === "plain" ? QUIET : TONE[tone]);

const Line = () => <div className="h-px bg-[#e8e8ea]" />;
const BUTTON = "flex h-[54px] w-full items-center justify-center gap-[8px] rounded-[16px] text-[17px] font-semibold tabular-nums disabled:pointer-events-none disabled:bg-[#efeff1] disabled:text-[#66666b]";
const FIRST = `${BUTTON} bg-[#0b0b0c] text-white`, SECOND = `${BUTTON} bg-[#efeff1]`;
const Spinner = ({ side = 20 }: { side?: number }) => <svg aria-hidden viewBox="0 0 24 24" width={side} height={side} className="animate-spin motion-reduce:animate-none" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round"><path d="M12 2.5a9.5 9.5 0 1 1-9.2 7.2" /></svg>;

/** An icon in a column of its own, and what it's about. */
const Row = ({ n, children }: { n: ReactNode; children: ReactNode }) => (
  <div className="flex w-full items-center gap-[12px] text-left">
    <span className="grid w-[30px] shrink-0 place-items-center">{n}</span>
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);
const Two = ({ big, small }: { big: string; small: string }) => (
  <>
    <p className="text-[16px] font-semibold leading-[21px] tabular-nums"><Words>{big}</Words></p>
    <p className="pt-[2px] text-[15px] leading-[20px] tabular-nums text-[#66666b]"><Words>{small}</Words></p>
  </>
);

/** Numbers that change a digit at a time. */
function Digits({ children }: { children: string }) {
  const list = [...children];
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden>{list.map((c, i) => <span key={`${list.length - i}${c}`} className="swap-in inline-block">{c}</span>)}</span>
    </>
  );
}

/* ----------------------------------------------------------------- the map */

const START = WAY[0], END = WAY[WAY.length - 1];

/** Where you start is round, and where you're going is square. */
function Pin({ square = false, hide = false, title, detail }: { square?: boolean; hide?: boolean; title: string; detail: string }) {
  return (
    <>
      <span className={`absolute -left-[10px] -top-[10px] grid size-[20px] place-items-center bg-white shadow-[0_1px_4px_rgba(0,0,0,.25)] transition-opacity duration-200 ${square ? "rounded-[6px]" : "rounded-full"} ${hide ? "opacity-0" : ""}`}>
        <i className={`grid size-[16px] place-items-center bg-[#0b0b0c] ${square ? "rounded-[4px]" : "rounded-full"}`}><b className={`size-[6px] bg-white ${square ? "rounded-px" : "rounded-full"}`} /></i>
      </span>
      <span className="absolute left-[14px] top-0 block -translate-y-1/2 whitespace-nowrap rounded-[9px] bg-white px-[9px] py-[5px] text-[13px] leading-[18px] tabular-nums shadow-[0_2px_6px_rgba(0,0,0,.18)]">
        <b className="block font-semibold">{title}</b>{detail && <span className="block text-[#66666b]">{detail}</span>}
      </span>
    </>
  );
}

/** A car from above, going up the page. */
const TopCar = ({ paint }: { paint: string }) => (
  <svg aria-hidden viewBox="-2 -2 24 42" width={24} height={42} className="absolute -left-[12px] -top-[21px] drop-shadow-[0_1px_3px_rgba(0,0,0,.45)]">
    <g fill={paint}><ellipse cx="2.4" cy="12" rx="2" ry="1.05" /><ellipse cx="17.6" cy="12" rx="2" ry="1.05" /></g>
    <path d="M9.2 0h1.6a6.8 6.8 0 0 1 6.8 6.8v26.4a4.8 4.8 0 0 1-4.8 4.8H7.2a4.8 4.8 0 0 1-4.8-4.8V6.8A6.8 6.8 0 0 1 9.2 0Z" fill={paint} stroke="#000" strokeOpacity=".22" strokeWidth=".75" />
    <path d="M4 12.5Q10 8.4 16 12.5l-1.4 3.8q-4.6-1.5-9.2 0ZM5.4 28.9h9.2l1.2 3.8q-5.8 1.5-11.6 0ZM3.3 17.2q.7-.6 1.4 0v10.4q-.7.6-1.4 0ZM15.3 17.2q.7-.6 1.4 0v10.4q-.7.6-1.4 0Z" fill="#20242b" />
    <g fill="#ffe9a8"><ellipse cx="5.2" cy="1.8" rx="1.6" ry=".9" /><ellipse cx="14.8" cy="1.8" rx="1.6" ry=".9" /></g>
    <path d="M3.6 36.6h3.4M13 36.6h3.4" stroke="#d93a2b" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

function RideMap({ stage }: At) {
  const s = stage.sim, { coming } = s, close = s.phase === "booked" && s.driving !== "later";
  const near = useRef<HTMLDivElement>(null), lines = useRef<(SVGPathElement | null)[]>([]), left = useRef<SVGPathElement>(null);
  const start = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null), car = useRef<HTMLDivElement>(null), seen = useRef("");
  usePaint(stage, () => {
    const x = stage.sim, { look } = x, here = x.coming, at = x.approach * LAST.length;
    const now = `${look.e.toFixed(1)} ${look.n.toFixed(1)} ${look.scale.toFixed(5)} ${here ? x.approach.toFixed(4) : ""}`;
    if (now === seen.current) return;
    seen.current = now;
    const cam = new Camera(look, WIDE, MAP), put = (el: HTMLElement | null, p: P, r = 0) => {
      const [px, py] = cam.point(p);
      pose(el, { x: px, y: py, r });
    };
    near.current!.style.opacity = String(smooth((look.scale - 0.09) / 0.06));
    const way = trail(cam, WAY);
    [way, way, ...JAMS.map((j) => trail(cam, j))].forEach((d, i) => lines.current[i]!.setAttribute("d", d));
    left.current!.setAttribute("d", here ? trail(cam, LAST.stretch(at, LAST.length)) : "");
    put(start.current, START);
    put(end.current, END);
    if (here) put(car.current, LAST.place(at), LAST.heading(at));
  });
  return (
    <div
      role="img" className="absolute inset-x-0 top-0 overflow-clip bg-[#f4f1ea]" style={{ height: MAP }}
      aria-label={coming ? (s.isHere ? `Map. ${coming.name} is at the pickup point` : `Map. ${coming.name} is ${s.eta} minutes away`) : "Map of the way from 5th Block to Terminal 2"}
    >
      <Streets stage={stage} plan={ALL} look={(x) => (x.look.scale < 0.15 ? x.look : null)} w={WIDE} h={MAP} />
      <div ref={near} className="absolute inset-0 opacity-0"><Streets stage={stage} plan={NEAR} look={(x) => (x.look.scale > 0.09 ? x.look : null)} w={WIDE} h={MAP} /></div>
      <svg aria-hidden width={WIDE} height={MAP} className="absolute inset-0" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {["#fff", close ? BAR : INK, JAM, JAM].map((c, i) => <path key={i} ref={(el) => void (lines.current[i] = el)} stroke={c} strokeWidth={[9, 5, 5.5, 5.5][i]} className="transition-[stroke,opacity] duration-300" opacity={i < 2 || (!close && s.jams >= i - 1) ? 1 : 0} />)}
        <path ref={left} stroke={INK} strokeWidth={5} />
      </svg>
      {s.phase === "booked" && s.driving === "finding" && [0, 1].map((i) => (
        <Move key={i} stage={stage} className="absolute left-0 top-0" to={(x) => {
          const [px, py] = new Camera(x.look, WIDE, MAP).point(START), p = motion.reduced ? (i ? 1 : 0.6) : ((x.t - x.turned) / 1.8 + i / 2) % 1;
          return { x: px, y: py, s: 0.1 + 0.9 * (1 - (1 - p) ** 2), o: 0.22 * (1 - p) };
        }}><i className="absolute -left-[55px] -top-[55px] size-[110px] rounded-full bg-[#0b0b0c]" /></Move>
      ))}
      <div ref={end} className="absolute left-0 top-0"><Pin square title="Terminal 2" detail={s.slot.full ? "" : clock(s.arrival())} /></div>
      <div ref={start} className="absolute left-0 top-0"><Pin hide={s.isHere && !!coming} title="5th Block" detail={coming ? (s.isHere ? "Here now" : `${s.eta} min`) : ""} /></div>
      <div ref={car} className="absolute left-0 top-0" hidden={!coming}>{coming && <div key={coming.name} className="fade-in"><TopCar paint={coming.color} /></div>}</div>
      <div className="absolute inset-x-0 top-0 h-[70px] bg-[linear-gradient(rgba(255,255,255,.7),rgba(255,255,255,0))]" />
    </div>
  );
}

/* ---------------------------------------------------------------- the bars */

const HATCH = `repeating-linear-gradient(135deg,${BAR} 0 1.75px,transparent 1.75px 3.54px) #efeff1`;

/** Every time you could leave, as tall as it costs. Run a finger along it. */
function Bars({ stage }: At) {
  const s = stage.sim, alone = useAlone(), { slot, chosen } = s, late = s.firstLate;
  const bars = useRef<(HTMLDivElement | null)[]>([]), inks = useRef<(HTMLElement | null)[]>([]), saved = useRef<(HTMLElement | null)[]>([]);
  const touch = useTouch(stage, { down: (x) => stage.sim.scrub(x), move: (x) => stage.sim.scrub(x), up: () => stage.sim.lift() });
  usePaint(stage, () => {
    const x = stage.sim, set = (el: HTMLElement | null, key: "height" | "opacity" | "visibility" | "bottom", v: string) => {
      if (el && el.style[key] !== v) el.style[key] = v;
    };
    x.slots.forEach((slot, i) => {
      const tall = x.height(i), p = clamp(x.picks[i].x, 0, 1), less = i && !slot.full ? (x.height(0) - tall) * x.picks[i].x - 2 : 0;
      set(bars.current[i], "height", `${tall.toFixed(1)}px`);
      // While it's being the trip, it isn't here.
      set(bars.current[i], "visibility", i === x.chosen && x.morph.x ? "hidden" : "visible");
      set(inks.current[i], "opacity", p.toFixed(2));
      set(saved.current[i], "height", `${Math.max(less, 0).toFixed(1)}px`);
    });
  });
  const spoken = slot.full ? `${clock(slot.pickup)}, full` : `${clock(slot.pickup)}, ${rupees(s.fare())}. ${s.thereBy[0]}`;
  return (
    <div
      role="slider" tabIndex={alone ? 0 : -1} aria-label="Pickup time" aria-valuemin={0} aria-valuemax={s.slots.length - 1} aria-valuenow={chosen} aria-valuetext={spoken} aria-disabled={!s.online}
      className={`piece-focus absolute cursor-ew-resize rounded-[11px] transition-opacity duration-300 ${s.online ? "" : "opacity-50"}`}
      style={{ left: BARS.x, top: BARS.top, width: BARS.step * s.slots.length, height: BARS.over + BARS.tall + BARS.foot, touchAction: "pan-y" }} {...touch}
      onKeyDown={(e) => {
        const to = { ArrowLeft: chosen - 1, ArrowDown: chosen - 1, ArrowRight: chosen + 1, ArrowUp: chosen + 1, Home: 0, End: s.slots.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        act(stage, () => s.online && s.choose(to))();
      }}
    >
      <Move stage={stage} to={(x) => ({ x: x.column.x * BARS.step })} className="absolute inset-y-0 left-0 rounded-[11px] bg-[#f2f2f4]" style={{ width: BARS.step }} />
      {s.slots.map(({ full, pickup }, i) => {
        const picked = i === chosen, x = BARS.step * i;
        return (
          <div key={i}>
            <div ref={(el) => void (bars.current[i] = el)} className="absolute" style={{ left: x + (BARS.step - BARS.wide) / 2, bottom: BARS.foot, width: BARS.wide }}>
              <i ref={(el) => void (saved.current[i] = el)} className="absolute inset-x-0 bottom-[calc(100%+2px)] rounded-[5px] bg-[#b4e2c3]" />
              {full ? <i className="absolute inset-0 rounded-[6px] border-[1.5px] border-dashed transition-colors duration-200" style={{ borderColor: picked ? INK : BAR }} /> : (
                <>
                  <i className="absolute inset-0 rounded-[6px]" style={{ background: BAR }} />
                  <i className="absolute inset-0 rounded-[6px] transition-opacity duration-300" style={{ background: HATCH, opacity: i >= late ? 1 : 0 }} />
                  <i ref={(el) => void (inks.current[i] = el)} className="absolute inset-0 rounded-[6px] transition-[background-color] duration-200" style={{ background: i >= late ? TONE.bad : INK }} />
                </>
              )}
            </div>
            <span className={`pointer-events-none absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-[12px] leading-[28px] tabular-nums transition-opacity duration-200 ${picked ? "font-semibold" : "text-[#66666b]"} ${picked || (i % 2 === 0 && Math.abs(i - chosen) !== 1) ? "" : "opacity-0"}`} style={{ left: x + BARS.step / 2 }}>{i ? digits(pickup) : "Now"}</span>
          </div>
        );
      })}
      <span aria-hidden className={`pointer-events-none absolute left-0 top-0 flex w-[20px] flex-col items-center gap-[2px] transition-[opacity,transform] duration-300 ease-out ${late > 0 && late < s.slots.length ? "" : "opacity-0"}`} style={{ height: BARS.over + BARS.tall, transform: `translateX(${BARS.step * late - 10}px)` }}>
        <Sf n="case" size={17} /><i className="w-[1.5px] flex-1 rounded-px bg-[#0b0b0c]" />
      </span>
    </div>
  );
}

/** The bar you picked, on its way to being the trip. */
function Mark({ stage }: At) {
  const el = useRef<HTMLElement>(null), was = useRef("");
  usePaint(stage, () => {
    const x = stage.sim, { style } = el.current!, { x: left, y, w, h, r } = x.mark, off = !x.morph.x || (x.slot.full && x.phase !== "booked");
    const now = off ? "off" : `${left.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} ${r.toFixed(1)}`;
    if (now === was.current) return;
    was.current = now;
    style.visibility = off ? "hidden" : "";
    if (off) return;
    style.transform = `translate(${left.toFixed(2)}px, ${y.toFixed(2)}px)`;
    style.width = `${w.toFixed(2)}px`;
    style.height = `${h.toFixed(2)}px`;
    style.borderRadius = `${r.toFixed(1)}px`;
  });
  const s = stage.sim;
  return <i ref={el} className="pointer-events-none absolute left-0 top-0 transition-[background-color] duration-300" style={{ background: s.phase !== "booked" && s.isLate() ? TONE.bad : INK, visibility: "hidden" }} />;
}

/* --------------------------------------------------------- choosing a time */

const CARICON: Record<Car, Glyph> = { hatchback: "cab", sedan: "cab", suv: "suv" };

function Choose({ stage }: At) {
  const s = stage.sim, { slot } = s, [there, thereTone] = s.thereBy, [versus, versusTone] = s.versusNow;
  const label = "text-[13px] leading-[18px] text-[#66666b]", big = "whitespace-nowrap pt-px text-[34px] font-semibold leading-[41px] tracking-[-.8px] tabular-nums", small = "whitespace-nowrap pt-px text-[15px] leading-[20px] tabular-nums transition-colors duration-200";
  return (
    <div className="px-[20px]">
      <div className="h-[79px] pt-[20px]"><Row n={<Sf n="case" size={22} />}><Two big={`Bag drop closes ${clock(s.bagDrop)}`} small={s.late ? `IndiGo to Delhi, now ${clock(s.leaves + s.late)}` : `IndiGo to Delhi leaves at ${clock(s.leaves)}`} /></Row></div>
      <Line />
      <div className="flex h-[109px] justify-between pt-[16px]">
        <div>
          <p className={label}>Pick up</p>
          <p className={big}><Digits>{digits(slot.pickup)}</Digits> <span className="text-[20px] leading-none tracking-normal">{half(slot.pickup)}</span></p>
          <p className={small} style={{ color: soft(thereTone) }}>{there}</p>
        </div>
        <div className="text-right">
          <p className={label}>Fare</p>
          <p className={`${big} ${s.online ? "" : "text-[#66666b]"}`}>{slot.full ? <Words>Full</Words> : <Digits>{rupees(s.fare())}</Digits>}</p>
          <p className={small} style={{ color: soft(versusTone) }}>{versus}</p>
        </div>
      </div>
      <div style={{ height: BARS.over + BARS.tall + BARS.foot + 14 }} />
      <Line />
      <Cars stage={stage} />
    </div>
  );
}

/** Which kind of car, from a menu. */
function Cars({ stage }: At) {
  const s = stage.sim, alone = useAlone(), menu = useRef<HTMLDivElement>(null), button = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (s.menu && button.current!.contains(document.activeElement)) menu.current!.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, [s.menu]);
  const close = () => {
    act(stage, () => s.open(false))();
    button.current!.querySelector("button")!.focus();
  };
  return (
    <div className="relative z-10">
      <div ref={button}>
        <Tap stage={stage} onTap={() => s.open(!s.menu)} aria-haspopup="menu" aria-expanded={s.menu} label={`Car: ${CARS[s.car].name}, ${CARS[s.car].room}`} className="flex h-[54px] w-full items-center rounded-[12px]">
          <Row n={<Sf key={CARICON[s.car]} n={CARICON[s.car]} size={29} className="swap-in" />}>
            <span className="flex items-center gap-[8px]"><b className="text-[16px] font-semibold"><Words>{CARS[s.car].name}</Words></b><span className="flex-1 text-[15px] text-[#66666b]">{CARS[s.car].room}</span><Sf n="updown" size={18} width={2.2} className="text-[#66666b]" /></span>
          </Row>
        </Tap>
      </div>
      {s.menu && <button type="button" data-sound="none" tabIndex={-1} aria-label="Close" onClick={act(stage, () => s.open(false))} className="absolute -left-[20px] -top-[372px] h-[560px] w-[402px]" />}
      <Shows when={s.menu} className="absolute bottom-[50px] right-0 w-[272px] origin-bottom-right rounded-[24px] bg-white p-[8px] shadow-[0_8px_40px_rgba(0,0,0,.2),0_0_0_.5px_rgba(0,0,0,.08)]">
        <div
          ref={menu} role="menu" aria-label="Car"
          onKeyDown={(e) => {
            const all = [...menu.current!.querySelectorAll<HTMLElement>("button")], i = all.indexOf(document.activeElement as HTMLElement), by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (by) all[(i + by + all.length) % all.length].focus();
            else if (e.key === "Escape") close();
            else return;
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {(Object.keys(CARS) as Car[]).map((car) => (
            <button
              key={car} type="button" data-sound="none" role="menuitemradio" aria-checked={car === s.car} tabIndex={alone ? undefined : -1} onClick={() => {
                const had = menu.current!.contains(document.activeElement);
                act(stage, () => s.take(car))();
                if (had) button.current!.querySelector("button")!.focus();
              }}
              className="piece-focus flex h-[46px] w-full items-center gap-[10px] rounded-[16px] px-[12px] text-[17px] tabular-nums active:bg-[#efeff1]"
            >
              <span className="w-[20px]">{car === s.car && <Sf n="check" size={18} width={2.6} />}</span>
              <span className="flex-1 text-left">{CARS[car].name}</span>
              <span className="text-[#66666b]">{s.slot.full ? "" : rupees(s.fare(s.chosen, car))}</span>
            </button>
          ))}
        </div>
      </Shows>
    </div>
  );
}

/** What's going on, and the button. They stay at the bottom while the rest comes up. */
function Action({ stage }: At) {
  const s = stage.sim, { notice } = s, watched = s.watching.includes(s.chosen);
  return (
    <div className="absolute inset-x-[20px] bottom-[38px]">
      <div role="status">
        {notice && (
          <div key={notice.text} className="swap-in mb-[14px]" style={{ color: TONE[notice.tone] }}>
            <Row n={<Sf n={notice.icon} size={20} width={2.3} />}><p className="text-[15px] leading-[20px] tabular-nums">{notice.text}</p></Row>
          </div>
        )}
      </div>
      {s.slot.full ? (
        <Tap stage={stage} onTap={() => s.watch()} aria-pressed={watched} className={watched ? SECOND : FIRST}><Sf key={String(watched)} n={watched ? "check" : "bellOn"} size={19} width={2.6} className="swap-in" />{watched ? "We’ll tell you if one frees up" : "Tell me if one frees up"}</Tap>
      ) : (
        <Tap stage={stage} onTap={() => s.book()} disabled={!s.online} className={`${FIRST} ${s.phase === "booking" ? "pointer-events-none" : ""}`}>{s.phase === "booking" ? <><Spinner />Booking</> : s.action}</Tap>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ once it's booked */

/** A taxi's plate: black on yellow. */
const Plate = ({ dull = false, children }: { dull?: boolean; children: string }) => (
  <span className={`shrink-0 rounded-[5px] border border-[#f7c325] bg-[#f7c325] transition-[filter,opacity] duration-300 ${dull ? "opacity-45 grayscale" : ""}`}><b aria-label={`Number plate ${children}`} className="block whitespace-nowrap rounded-[4px] border-[1.25px] border-black px-[7px] text-[14px] font-bold leading-[23px] tracking-[.3px] text-black [font-stretch:condensed]">{children}</b></span>
);

function Stop({ place, time, note }: { place: string; time: string; note: string }) {
  return (
    <div>
      <p className="flex justify-between text-[16px] leading-[21px] tabular-nums"><b className="font-semibold">{place}</b><span className="font-medium">{time}</span></p>
      <p className="pt-[2px] text-[15px] leading-[20px] tabular-nums text-[#66666b]">{note}</p>
    </div>
  );
}

function Booked({ stage }: At) {
  const s = stage.sim, { coming, driver, slot } = s, [words, isGood] = s.subheading;
  const asking = <p className="text-[16px] leading-[21px]">Asking drivers near you</p>;
  return (
    <div className="px-[20px]">
      <div role="status" className="h-[96px] pt-[24px]">
        <h3 className="text-[22px] font-semibold leading-[28px] tracking-[-.3px] tabular-nums"><Words>{s.heading}</Words></h3>
        <p className="pt-[4px] text-[15px] leading-[20px] tabular-nums transition-colors duration-200" style={{ color: isGood ? TONE.good : QUIET }}><Words>{words}</Words></p>
      </div>
      <div className="relative grid h-[104px] gap-[18px] pl-[42px]">
        <i className="absolute left-[10px] top-[6px] size-[10px] rounded-full bg-[#0b0b0c]" /><i className="absolute bottom-[6px] left-[10px] size-[10px] rounded-[2px] bg-[#0b0b0c]" />
        <Stop place="5th Block, Koramangala" time={clock(slot.pickup)} note="Outside Jyoti Nivas College" />
        <Stop place="Terminal 2, Departures" time={clock(s.arrival())} note={s.beforeBags} />
      </div>
      <div className="h-[20px]" />
      <Line />
      <div className="flex h-[72px] items-center">
        <div key={s.driving + driver.name} className="fade-in w-full">
          {s.driving === "later" ? <Row n={<Sf n={CARICON[s.car]} size={29} />}><Two big={`${CARS[s.car].name}, ${rupees(s.fare())}`} small={`We’ll tell you who’s driving at ${clock(slot.pickup - 15)}`} /></Row>
            : coming ? (
              <div className="flex items-center gap-[12px]">
                <span aria-hidden className="grid size-[44px] shrink-0 place-items-center rounded-full bg-[#efeff1] text-[17px] font-semibold">{coming.name[0]}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-[6px] text-[16px] font-semibold leading-[21px]">{coming.name}<span aria-label={`Rated ${coming.rating}`} className="flex items-center gap-[3px] text-[13px] font-medium text-[#66666b]"><Sf n="star" size={12} />{coming.rating}</span></p>
                  <p className="pt-[2px] text-[15px] capitalize leading-[20px] text-[#66666b]">{`${coming.paint} ${s.make}`}</p>
                </div>
                <Plate>{coming.plate}</Plate>
              </div>
            ) : <div className="flex items-center gap-[12px]"><span className="grid w-[30px] place-items-center text-[#66666b]"><Spinner /></span><div className="flex-1">{asking}</div>{s.driving === "dropped" && <Plate dull>{driver.plate}</Plate>}</div>}
        </div>
      </div>
      <div className="flex gap-[10px]">
        {s.driving === "later" && <Tap stage={stage} onTap={() => s.change()} className={SECOND}>Change time</Tap>}
        {coming && <Tap stage={stage} onTap={() => s.call()} label={`Call ${coming.name}`} className={SECOND}><Sf n="phone" size={18} />Call</Tap>}
        <Tap stage={stage} onTap={() => s.ask(true)} className={SECOND}>Cancel ride</Tap>
      </div>
    </div>
  );
}

function Sure({ stage }: At) {
  const s = stage.sim;
  return (
    <Shows when={s.asking} className="absolute inset-0 z-30 grid place-items-center">
      <button type="button" data-sound="none" tabIndex={-1} aria-label="Keep the ride" onClick={act(stage, () => s.ask(false))} className="absolute inset-0 bg-black/30" />
      <div role="alertdialog" aria-label="Cancel this ride?" className="relative grid w-[300px] gap-[8px] rounded-[34px] bg-white p-[14px] pt-[22px] shadow-[0_12px_56px_rgba(0,0,0,.25)]">
        <div className="px-[10px] pb-[10px]"><h4 className="text-[17px] font-semibold leading-[22px]">Cancel this ride?</h4><p className="pt-[6px] text-[15px] leading-[20px] tabular-nums text-[#66666b]">{s.fee}</p></div>
        <Tap stage={stage} onTap={() => s.cancelRide()} className={`${SECOND} h-[48px]! rounded-full! text-[#c4281c]`}>Cancel ride</Tap>
        <Tap stage={stage} onTap={() => s.ask(false)} className={`${SECOND} h-[48px]! rounded-full!`}>Keep it</Tap>
      </div>
    </Shows>
  );
}

/* --------------------------------------------------------------- the screen */

/** One comes after the other's gone. */
const turns = (here: boolean) => ({ transitionDuration: here ? "260ms" : "120ms", transitionDelay: here ? "120ms" : "0ms", translate: "none" });

export default function RidesView({ stage }: At) {
  const s = useRev(stage), booked = s.phase === "booked";
  return (
    <IPhone stage={stage} time={() => "9:41"}>
      <div className="absolute inset-0 select-none overflow-clip bg-white" style={{ color: INK }}>
        <RideMap stage={stage} />
        <Tap stage={stage} onTap={() => s.clean()} label="Start over" className="absolute! left-[16px] top-[66px] grid size-[44px] place-items-center rounded-full bg-white/90 shadow-[0_1px_10px_rgba(0,0,0,.12),0_0_0_.5px_rgba(0,0,0,.06)]"><Sf n="back" size={21} width={2.2} /></Tap>
        <Move stage={stage} to={(x) => ({ y: HIGH - x.cover.x })} className="absolute inset-x-0 top-0 h-[900px] rounded-t-[28px] bg-white shadow-[0_-2px_24px_rgba(0,0,0,.12)]">
          <Shows when={!booked} className="absolute inset-0" style={turns(!booked)}><Choose stage={stage} /><Bars stage={stage} /></Shows>
          <Shows when={booked} className="absolute inset-0" style={turns(booked)}><Booked stage={stage} /></Shows>
          <Mark stage={stage} />
        </Move>
        <Shows when={!booked} className="absolute inset-0 pointer-events-none" style={turns(!booked)}><div className="[&_button]:pointer-events-auto"><Action stage={stage} /></div></Shows>
        <Sure stage={stage} />
      </div>
    </IPhone>
  );
}
