"use client";
import { useEffect, useReducer, useRef, type CSSProperties, type ReactNode } from "react";
import { clamp, hash } from "@/engine/math";
import { motion } from "@/engine/spring";
import { BOXES, cardAt, CARDS, type Card, type CarnivalSim, COUNTER, type Door, doorAt, DOORS, HIGH, HUB, LEVER, PAGES, PINE, PRIZE, REELS, type Reward, SHELF, type Shelf, WHEEL } from "../carnival";
import { fit } from "../claykit";
import { CarnivalHome } from "./CarnivalHome";
import { boxAt, light, SEG, SLICES, STRIPS, TREE } from "./carnivalgames";
import { IPhone, K, keys, mix, Move, pose, Scroller, Sf, smooth, sprung, Swap, Tap, usePaint, useRev, useTouch, WIDE } from "./kit";
import { Art, type At, Ball, Coin, Coins, FOREST, GOLD, GOLD_INK, GREEN, QUIET, wave } from "./carnivalkit";
import { ANEK } from "./menu";

const deg = (r: number) => (r * 180) / Math.PI;
/** Pictures for a canvas. It draws again once they’re here. */
const kept = new Map<string, HTMLImageElement>();
function usePictures<N extends string>(names: readonly N[]) {
  const [, again] = useReducer((n: number) => n + 1, 0);
  const all = Object.fromEntries(names.map((n) => {
    let img = kept.get(n);
    if (!img) {
      img = new Image();
      img.src = `/carnival/${n}.webp`;
      kept.set(n, img);
    }
    return [n, img];
  })) as Record<N, HTMLImageElement>;
  useEffect(() => {
    const waiting = names.map((n) => kept.get(n)!).filter((i) => !i.complete);
    waiting.forEach((i) => i.addEventListener("load", again));
    return () => waiting.forEach((i) => i.removeEventListener("load", again));
  }, [names]);
  return all;
}

/* ------------------------------------------------------------------ button */

type Chip = { balls: number } | { coins: string } | { icon: "nowifi" | "clock" | "arrow" | "undo" | "case" };
function Go({ stage, title, chip, mode = "ready", top, w = 248, onTap }: At & { title: string; chip?: Chip; mode?: "ready" | "busy" | "off"; top: number; w?: number; onTap: () => void }) {
  const off = mode === "off", ink = off ? "#4f6878" : "#fff";
  return (
    <Tap
      stage={stage} onTap={onTap} aria-disabled={mode !== "ready" || undefined} aria-busy={mode === "busy" || undefined} label={mode === "busy" ? `${title}, working` : undefined}
      className="group absolute h-[58px] rounded-full active:scale-[0.985]!" style={{ left: (WIDE - w) / 2, top, width: w }}
    >
      <span className="absolute inset-x-0 bottom-0 h-[54px] rounded-full" style={{ background: off ? "#c4d6e4" : "#0b5a2a" }} />
      <span className="absolute inset-x-0 top-0 grid h-[54px] place-items-center overflow-hidden rounded-full text-[17px] font-bold transition-transform duration-100 group-active:translate-y-[4px]" style={{ background: off ? "linear-gradient(90deg,#fbfdff,#e9f1f7 26%,#e9f1f7 74%,#fbfdff)" : GREEN, color: ink }}>
        {off && <Frost w={w} />}
        {mode === "busy" ? <Dots stage={stage} /> : (
          <span className="relative flex items-center gap-[10px]">
            {title}
            {chip && (
              <span className={`flex h-[30px] min-w-[30px] items-center justify-center gap-[5px] rounded-full text-[15px] tabular-nums ${"icon" in chip ? "" : "pl-[5px] pr-[10px]"}`} style={{ background: off ? "rgba(109,135,153,.16)" : "rgba(11,90,42,.45)" }}>
                {"balls" in chip ? <><Ball size={19} />{chip.balls}</> : "coins" in chip ? <><Coin size={19} />{chip.coins}</> : <Sf n={chip.icon} size={16} width={2.6} />}
              </span>
            )}
          </span>
        )}
      </span>
    </Tap>
  );
}
function Dots({ stage }: At) {
  return <span aria-hidden className="flex gap-[6px]">{[0, 1, 2].map((i) => <Move key={i} stage={stage} className="size-[8px] rounded-full bg-white" to={(s) => ({ y: -4 * Math.max(0, wave(s.t - i * 0.13, 0.9)) })} />)}</span>;
}
/** Frost growing in from both ends of a button that can’t be pressed. */
const FERNS = (() => {
  let d = "";
  const fern = (x: number, y: number, a: number, long: number, deep: number) => {
    const ex = x + Math.cos(a) * long, ey = y + Math.sin(a) * long;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
    if (deep) for (const f of [0.38, 0.68]) for (const t of [-1, 1]) fern(mix(x, ex, f), mix(y, ey, f), a + (t * Math.PI) / 3, long * 0.34, deep - 1);
  };
  for (let k = 0; k < 5; k++) fern(2, 54 * (0.14 + 0.18 * k) + (hash(k + 4) - 0.5) * 5, (hash(k + 11) - 0.5) * 1.1, 54 * (0.3 + 0.34 * hash(k + 23)), 2);
  return d;
})();
const Frost = ({ w }: { w: number }) => (
  <svg aria-hidden viewBox={`0 0 ${w} 54`} className="absolute inset-0" fill="none">
    {[undefined, `translate(${w} 0) scale(-1 1)`].map((t, i) => <g key={i} transform={t}><path d={FERNS} stroke="#b5cedd" strokeWidth={1.6} /><path d={FERNS} stroke="#fff" strokeWidth={0.8} /></g>)}
  </svg>
);

/** Out of snowballs, offline, or ready: every game’s button says the same things. */
function Play({ stage, title, busy, top, onTap }: At & { title: string; busy?: string; top: number; onTap: () => void }) {
  const s = stage.sim;
  if (!s.online) return <Go stage={stage} title="You’re offline" chip={{ icon: "nowifi" }} mode="off" top={top} onTap={onTap} />;
  if (busy) return <Go stage={stage} title={busy} mode="busy" top={top} onTap={() => {}} />;
  if (!s.balls) return <Go stage={stage} title="Get more snowballs" chip={{ icon: "case" }} top={top} onTap={() => stage.sim.order()} />;
  return <Go stage={stage} title={title} chip={{ balls: 1 }} top={top} onTap={onTap} />;
}
const Foot = ({ top, children }: { top: number; children: string }) => <p className="absolute inset-x-[24px] text-center text-[14px] leading-[18px]" style={{ top, color: QUIET }}><Swap>{children}</Swap></p>;
function Title({ title, children }: { title: string; children: string }) {
  return (
    <div className="absolute inset-x-[20px] top-[118px] text-center" style={{ color: FOREST }}>
      <h3 className="text-[31px] leading-[40px]" style={{ fontFamily: ANEK, fontWeight: 800, fontStretch: "118%" }}>{title}</h3>
      <p className="pt-[2px] text-[15px] font-medium leading-[19px] text-[#2f4238]"><Swap>{children}</Swap></p>
    </div>
  );
}

/* ---------------------------------------------------------------- backdrop */

const LAYERS = [["sky", 0, 874, 0], ["far", 227.2, 303.3, 0.1], ["near", 244.7, 310, 0.2], ["forest", 416.4, 160.7, 0.42], ["ground", 510.4, 582.3, 1]] as const;
/** The sky at each stop, and what it fades to at the hills. */
const SKIES = [["#86cbf7", "#e3f4fe"], ["#a3b8f6", "#e9edff"], ["#ffcf70", "#fff3d6"], ["#84dcc9", "#e4f9f1"], ["#ffb3a0", "#ffebdd"], ["#c3b4f7", "#f6ecfd"]];

function Cabin({ stage, n, from, to }: At & { n: string; from: number; to: number }) {
  return (
    <Move stage={stage} className="absolute left-0 top-0" to={(s) => {
      const p = motion.reduced ? 0.3 : 0.5 - 0.5 * Math.cos((s.t / 16) * Math.PI), u = mix(from, to, p);
      return { x: mix(80.4, 321.6, u) - 16, y: mix(430, 374.1, u) + 43.4 * u * (1 - u) - 3 - 0.2 * Math.min(s.pager.x, HIGH) };
    }}><Art n={n} w={32} h={44} /></Move>
  );
}
function Backdrop({ stage }: At) {
  const here = stage.sim.page;
  return (
    <div aria-hidden className="absolute inset-0 bg-[#e4f0fa]">
      {here < 2 && LAYERS.map(([n, y, h, deep]) => (
        <Move key={n} stage={stage} className="absolute inset-x-0 top-0" to={(s) => ({ y: -deep * Math.min(s.pager.x, HIGH) })}>
          <Art n={`v-${n}`} y={y} w={402} h={h} />
        </Move>
      ))}
      {here < 2 && <><Cabin stage={stage} n="redcabin" from={0.16} to={0.84} /><Cabin stage={stage} n="creamcabin" from={0.84} to={0.16} /></>}
      {SKIES.map(([top, low], i) => (
        <Move key={top} stage={stage} className="absolute inset-0" style={{ background: `linear-gradient(${top}, ${low} 55%)` }} to={(s) => {
          const p = s.pager.x / HIGH;
          return { o: p > i && p < i + 2 ? smooth(p - i) : 0 };
        }} />
      ))}
      {PAGES.slice(1).map((n, i) => Math.abs(here - i - 1) < 2 && (
        <Move key={n} stage={stage} className="absolute inset-x-0 top-0" to={(s) => ({ y: ((i + 1 - s.pager.x / HIGH) * 1.07 + 0.2) * HIGH, o: Math.abs(i + 1 - s.pager.x / HIGH) < 1 ? 1 : 0 })}>
          <Art n={n} w={402} h={760.7} />
        </Move>
      ))}
    </div>
  );
}

/** Snow, and everything that flies: confetti, coins, a snowball. One canvas over the whole screen. */
const FLYING = ["coin", "ball"] as const;
function Air({ stage }: At) {
  const ref = useRef<HTMLCanvasElement>(null), art = usePictures(FLYING);
  usePaint(stage, () => {
    const c = ref.current!, k = fit(c, WIDE, HIGH, stage.zoom * K, 900), g = c.getContext("2d")!, s = stage.sim;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, 0, 0);
    if (!s.inside.x) return;
    const calm = 1 - clamp(Math.max(s.pop.x, s.up.x), 0, 1);
    if (!motion.reduced && calm) {
      g.fillStyle = "#fff";
      for (let i = 0; i < 46; i++) {
        const near = hash(i * 7 + 1), fall = 26 + near * 44, y = ((hash(i * 7 + 2) * 920 + s.t * fall) % 920) - 20;
        const x = (hash(i * 7 + 3) * 440 + Math.sin(s.t * (0.4 + near) + i) * 16 + s.t * 5) % 440 - 20;
        g.globalAlpha = (0.35 + near * 0.5) * calm;
        g.beginPath();
        g.arc(x, y, 1.2 + near * 2, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    s.fx.draw(g, art);
  });
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-30" style={{ width: WIDE, height: HIGH }} />;
}

/* ------------------------------------------------------------------- cover */

const BULBS = [[17.4, 15.4, 0.217], [41.6, 23.2, 0.153], [65.9, 28.1, 0.085], [90.1, 30.1, 0.015], [114.4, 29.3, -0.056], [138.6, 25.6, -0.125], [162.9, 19, -0.191], [187.1, 19, 0.191], [211.4, 25.6, 0.125], [235.6, 29.3, 0.056], [259.9, 30.1, -0.015], [284.1, 28.1, -0.085], [308.4, 23.2, -0.153], [332.6, 15.4, -0.217]];

function Cover({ stage }: At) {
  const s = stage.sim;
  return (
    <>
      <Art n="right" x={246.75} y={657} w={210} h={220.7} />
      <Art n="left" x={-52.7} y={657} w={210} h={220.7} />
      <Move stage={stage} className="absolute size-[67.33px]" style={{ left: 76.1, top: 736.1, transformOrigin: "12.6px 54.6px" }} to={(x) => ({ r: motion.reduced ? 0 : keys(x.t % 4, 0, [[0.32, -18], [0.32, 8], [0.32, -18], [0.5, 0]]) })}>
        <Art n="arm" w={67.33} h={67.33} />
      </Move>
      <h3 className="absolute left-[26px] top-[104px] h-[130px] w-[350px]">
        <span className="sr-only">Christmas Carnival</span>
        {([["s-red", 12.25, 70.8, 11.55, 25.3, 30, 0], ["s-gold", 337.75, 58.6, 10.5, 23, 27.3, 0.9]] as const).map(([n, x, long, , w, h, late]) => (
          <Move key={n} stage={stage} className="absolute top-[14.5px] h-px w-px origin-top" style={{ left: x }} to={(z) => ({ r: 4 * wave(z.t + late, 3.1) })}>
            <i className="absolute left-0 top-0 w-[1.2px] -translate-x-1/2 bg-[#3f7a56]" style={{ height: long }} />
            <Art n={n} x={-w / 2} y={long} w={w} h={h} />
          </Move>
        ))}
        <Art n="sign" w={350} h={130.33} />
        {BULBS.map(([x, y, r], i) => (
          <Move key={i} stage={stage} className="absolute size-[32px]" style={{ left: x - 16, top: y - 6, transformOrigin: "16px 6px" }} to={(z) => ({ r: deg(r), o: 0.72 + 0.28 * wave(z.t + 1.2 * hash(i + 6), 2.6 + 2.8 * hash(i + 5)) })}>
            <Art n={`bulb${i % 4}`} w={32} h={32} />
          </Move>
        ))}
      </h3>
      <p className="absolute inset-x-[24px] top-[238px] text-center text-[16px] font-semibold leading-[20px]" style={{ color: FOREST }}>Win coins and treats till 25 December</p>
      {s.balls ? <Go stage={stage} title="Start playing" chip={{ balls: s.balls }} top={581} onTap={() => stage.sim.go(1)} /> : <Go stage={stage} title="Get more snowballs" chip={{ icon: "case" }} top={581} onTap={() => stage.sim.order()} />}
      <Foot top={648}>Every order brings 3 more snowballs</Foot>
      <Move stage={stage} className="absolute left-[190px] top-[822px] text-[#1d4a2c]/55" to={(z) => ({ y: 2 + 2 * wave(z.t, 1.8) })}><Sf n="down" size={22} width={2.4} /></Move>
    </>
  );
}

/* ------------------------------------------------------------------ advent */

function Cell({ stage, door, day }: At & { door?: Door; day: number }) {
  const p = doorAt(day), swing = useRef<HTMLSpanElement>(null), glow = useRef<HTMLElement>(null), paid = useRef<HTMLSpanElement>(null), all = useRef<HTMLDivElement>(null), ring = useRef<HTMLElement>(null);
  const state = door?.state, today = state === "today", opened = state === "opened";
  usePaint(stage, () => {
    const s = stage.sim, u = s.opening < 0 ? -1 : s.t - s.opening - 0.12;
    const rattle = s.note?.day === day && !today && !motion.reduced ? 3.5 * Math.sin((s.t - s.note.at) * 55) * Math.exp(-(s.t - s.note.at) * 7) : 0;
    pose(all.current, { x: rattle });
    if (!today) return;
    const open = u <= 0 ? 0 : motion.reduced ? 1 : 1 - Math.exp(-3.2 * u) * Math.cos(u * 2.2);
    swing.current!.style.transform = `perspective(180px) rotateY(${(-104 * open).toFixed(1)}deg)`;
    swing.current!.style.opacity = open < 0.86 ? "1" : String(Math.max(0, 1 - (open - 0.86) / 0.12));
    glow.current!.style.opacity = String(u < 0 ? 0 : Math.min(u / 0.2, 1) * (0.55 + 0.45 * Math.exp(-u * 1.5)));
    const k = clamp((open - 0.5) / 0.4, 0, 1);
    paid.current!.style.opacity = String(k);
    paid.current!.style.transform = `scale(${0.6 + 0.4 * k})`;
    const beat = motion.reduced ? 0.5 : (s.t / 1.8) % 1;
    ring.current!.style.opacity = u > 0 ? "0" : String(0.38 * (1 - beat));
    ring.current!.style.inset = `${-7 * beat}px`;
  });
  return (
    <div ref={all} className="absolute size-[50px]" style={{ left: p.x - 25, top: p.y - 25, zIndex: today ? 1 : 0 }}>
      <Tap stage={stage} onTap={() => stage.sim.knock(day)} className="absolute -inset-[4px]" label={`Day ${day}, ${!door ? "Christmas Day" : opened ? `opened, ${door.paid} coins` : today ? "today’s door" : state === "missed" ? "missed" : "not open yet"}`}>
        <span className="absolute inset-[4px]">
          {today && <i ref={ring} className="absolute rounded-[10px] bg-[#d63a3b]" />}
          {(opened || today) && (
            <>
              <Art n="inside" w={50} h={50} />
              {today && <i ref={glow} className="absolute inset-0 rounded-[8px] bg-[#ffc940] opacity-0" />}
              <span ref={paid} className="absolute inset-0 flex flex-col items-center justify-center pt-[2px] text-[12px] font-bold leading-[15px] tabular-nums text-[#5c3400]"><Coin size={20} />+{today ? 20 : door!.paid}</span>
            </>
          )}
          {!opened && (
            <span ref={swing} className="absolute inset-0 origin-left">
              <Art n={today ? "door-today" : !door ? "door-25" : state === "missed" ? "door-missed" : "door"} w={50} h={50} />
              <span className="absolute inset-0 flex flex-col items-center justify-center pb-[3px] text-[20px] font-bold leading-[22px]" style={{ color: !door ? "#5c3400" : state === "missed" ? "#5f4d29" : "#fff" }}>
                {!door && <Sf n="star" size={12} className="-mb-[2px] text-[#dd4040]" />}
                {day}
                {state === "missed" && <span className="text-[10px] font-semibold leading-[11px]">Missed</span>}
              </span>
            </span>
          )}
        </span>
      </Tap>
    </div>
  );
}
function Advent({ stage }: At) {
  const s = stage.sim, week = s.streak % 7 === 0 ? 7 : s.streak % 7, at = s.note && doorAt(s.note.day);
  return (
    <>
      <Title title="Advent Calendar">A door a day till Christmas</Title>
      <div className="absolute left-1/2 top-[220px] flex h-[36px] -translate-x-1/2 items-center gap-[10px] whitespace-nowrap rounded-full bg-white px-[14px] text-[14px] font-semibold" style={{ color: FOREST }}>
        <svg aria-hidden viewBox="0 0 24 24" width={16} height={16} fill="#f08a24"><path d="M12.6 2.2c.6 3.6 5.9 5.7 5.9 11.7A6.5 6.5 0 0 1 12 21.5a6.5 6.5 0 0 1-6.5-7.1c.2-2.6 1.7-4.2 2.6-5.7.5 1.5 1.3 2.3 2.2 2.6C10.2 8 10.4 4.8 12.6 2.2Z" /></svg>
        <Swap>{`${s.streak}-day streak`}</Swap>
        <i className="h-[16px] w-px bg-[#dce9e1]" />
        <span aria-hidden className="flex gap-[6px]">{Array.from({ length: 7 }, (_, i) => <i key={i} className="size-[9px] rounded-full" style={{ background: i < week ? GOLD : "#dfe9f0", boxShadow: i === week ? "inset 0 0 0 1.5px #efae1f" : undefined }} />)}</span>
      </div>
      <Art n="house" x={26} y={299} w={350} h={388} />
      {Array.from({ length: 25 }, (_, i) => <Cell key={`${i} ${s.doors[i]?.state}`} stage={stage} day={i + 1} door={s.doors[i]} />)}
      {s.note && at && (
        <div key={s.note.at} role="status" className="drop-in absolute z-[5] h-[36px] w-0" style={{ left: clamp(at.x, 108, 294), top: at.y - 64 }}>
          <span className="absolute -translate-x-1/2 whitespace-nowrap rounded-full px-[12px] py-[6px] text-[13px] font-medium leading-[18px] text-white shadow-[0_4px_10px_rgba(29,58,42,.3)]" style={{ background: FOREST }}>{s.note.text}</span>
        </div>
      )}
      {!s.online ? <Go stage={stage} title="You’re offline" chip={{ icon: "nowifi" }} mode="off" top={713} onTap={() => stage.sim.open()} />
        : s.opening >= 0 ? <Go stage={stage} title="Opening" mode="busy" top={713} onTap={() => {}} />
        : s.today ? <Go stage={stage} title={`Open day ${s.today.day}`} chip={{ coins: s.seventh ? "+70" : "+20" }} top={713} onTap={() => stage.sim.open()} />
        : <Go stage={stage} title="Come back tomorrow" chip={{ icon: "clock" }} mode="off" top={713} onTap={() => stage.sim.open()} />}
      <Foot top={780}>{!s.online ? "Doors need a connection" : s.today && s.seventh ? "Seven days in a row adds a 50-coin bonus" : "One door a day, till 25 December"}</Foot>
    </>
  );
}

/* --------------------------------------------------------------- snowballs */

/** Where a snowball burst. */
const SPLATS = Array.from({ length: 9 }, (_, s) => {
  const p = Array.from({ length: 9 }, (_, k) => {
    const a = (k / 9) * Math.PI * 2 + hash(k + s * 31) * 0.35, r = 35 * (0.5 + 0.42 * hash(k + s * 31 + 400));
    return [35 + Math.cos(a) * r, 35 + Math.sin(a) * r];
  }), half = (a: number[], b: number[]) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
  return `M${half(p[8], p[0])}${p.map((q, k) => `Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${half(q, p[(k + 1) % 9])}`).join("")}Z`;
});
function Under({ prize, won }: { prize: Reward; won: boolean }) {
  const big = (prize.coins ?? 0) >= 1000;
  return (
    <span className="absolute inset-0 rounded-[14px]" style={{ background: big ? "#eda722" : "#f1ddb8" }}>
      <span className={`absolute inset-x-0 top-0 bottom-[4px] flex flex-col items-center justify-center gap-[4px] rounded-[14px] text-center font-bold ${prize.coins && !big ? "text-[17px]" : "text-[12.5px]"} leading-[15px]`} style={{ background: big ? GOLD : "#fff", color: big ? GOLD_INK : FOREST, boxShadow: won ? `inset 0 0 0 3px ${big ? "#fff" : "#2f8f60"}` : undefined }}>
        <img src={`/carnival/t-${prize.pic}.webp`} alt="" className="size-[40px]" style={{ opacity: won ? 1 : 0.6 }} />
        <span className="max-w-[78px]" style={{ opacity: won ? 1 : 0.8 }}>{big ? won ? "Jackpot! 1,000 coins" : "Jackpot was here" : prize.coins ? `+${prize.coins}` : prize.title}</span>
      </span>
    </span>
  );
}
function Paper({ stage, card, i }: At & { card: Card; i: number }) {
  const p = cardAt(i), el = useRef<HTMLSpanElement>(null), back = useRef<HTMLSpanElement>(null), front = useRef<HTMLSpanElement>(null), splat = useRef<SVGSVGElement>(null);
  usePaint(stage, () => {
    const { t } = stage.sim, u = t - card.hit, hit = card.hit > 0 && u < 1 && !motion.reduced;
    const turn = card.turned === -1 ? 0 : 180 * sprung(t - card.turned, card.shown ? 0.55 : 0.5, 0.79);
    const r = hit ? keys(u, 0, [[0.07, -6], [0.09, 4.5], [0.09, -2], [0.2, 0]]) : 0, k = hit ? keys(u, 1, [[0.07, 0.92], [0.3, 1]]) : 1;
    el.current!.style.transform = `rotate(${r.toFixed(2)}deg) scale(${k.toFixed(3)}) perspective(240px) rotateY(${turn.toFixed(1)}deg)`;
    back.current!.style.visibility = turn < 90 ? "" : "hidden";
    front.current!.style.visibility = turn < 90 ? "hidden" : "";
    if (splat.current) splat.current.style.transform = `scale(${0.3 + 0.7 * sprung(u, 0.25, 0.6)})`;
  });
  const up = card.hit !== -1 || card.shown;
  return (
    <Tap stage={stage} onTap={() => stage.sim.hurl(i)} className="absolute rounded-[14px]" style={{ left: p.x - CARDS.w / 2, top: p.y - CARDS.h / 2, width: CARDS.w, height: CARDS.h }} label={`Card ${i + 1}, ${!up ? "face down" : card.hit !== -1 ? `you won ${card.prize?.title}` : `was hiding ${card.prize?.title}`}`}>
      <span ref={el} className="absolute inset-0">
        <span ref={back} className="absolute inset-0">
          <Art n="card" w={CARDS.w} h={CARDS.h} />
          {card.hit !== -1 && <svg ref={splat} aria-hidden viewBox="0 0 70 70" className="absolute left-[10px] top-[15px] size-[70px]"><path d={SPLATS[i]} fill="#d3e4f3" transform="translate(2 3)" /><path d={SPLATS[i]} fill="#fff" /></svg>}
        </span>
        <span ref={front} className="absolute inset-0 -scale-x-100">{card.prize && <Under prize={card.prize} won={card.hit !== -1} />}</span>
      </span>
    </Tap>
  );
}
function Snowball({ stage }: At) {
  const s = stage.sim, left = Math.min(s.throws, s.balls), jackpot = s.board.some((c) => c.hit !== -1 && (c.prize?.coins ?? 0) >= 1000 && s.t > c.turned);
  const done = s.over && !s.throwing;
  const says = jackpot ? "You hit the jackpot!" : s.board.some((c) => c.shown) ? "So close. Have a look where it was" : !left ? "Out of snowballs for now" : left === 3 ? "Three throws. One jackpot. Pick a card" : left === 1 ? "Last throw. Make it count" : `${left} throws left`;
  return (
    <>
      <Title title="Snowball Fight">{says}</Title>
      <Art n="stall" x={20.3} y={238} w={361.3} h={436} />
      {s.board.map((card, i) => <Paper key={i} stage={stage} card={card} i={i} />)}
      {!s.online || (!s.balls && !s.throwing) ? <Play stage={stage} title="" top={694} onTap={() => stage.sim.hurl(0)} />
        : done ? <Go stage={stage} title="New board" chip={{ icon: "undo" }} top={694} onTap={() => stage.sim.redeal()} />
        : (
          <div role="img" aria-label={`${left} throws left on this board`} className="absolute left-[110px] top-[694px] flex h-[54px] w-[182px] items-center justify-center gap-[18px] rounded-full bg-[#b9c4f2]">
            {[0, 1, 2].map((i) => (
              <span key={i} className="grid size-[34px] place-items-center rounded-full">
                <i className="col-start-1 row-start-1 size-[28px] rounded-full bg-[#7f90d6]/50" />
                <span className="col-start-1 row-start-1 transition-[opacity,translate] duration-300 ease-out" style={{ opacity: i < left ? 1 : 0, translate: i < left ? "0 0" : "0 -26px" }}><Ball size={34} /></span>
              </span>
            ))}
          </div>
        )}
      <Foot top={762}>{!s.online ? "Throws need a connection" : !s.balls && !s.throwing ? "Any order brings 3 more snowballs" : done ? "Nine new cards, three more throws" : "Each throw takes 1 snowball"}</Foot>
    </>
  );
}

/* ------------------------------------------------------------------- wheel */

const wedge = (i: number, r: number) => {
  const a = (i - 0.5) * SEG, b = (i + 0.5) * SEG;
  return `M${r} ${r}L${(r + r * Math.sin(a)).toFixed(2)} ${(r - r * Math.cos(a)).toFixed(2)}A${r} ${r} 0 0 1 ${(r + r * Math.sin(b)).toFixed(2)} ${(r - r * Math.cos(b)).toFixed(2)}Z`;
};
function Spin({ stage }: At) {
  const s = stage.sim, { d, rim } = HUB, outer = d + rim * 2, left = HUB.x - outer / 2, top = HUB.y - outer / 2;
  const face = useRef<HTMLDivElement>(null), pegs = useRef<SVGSVGElement>(null), star = useRef<HTMLDivElement>(null), arrow = useRef<HTMLDivElement>(null);
  const won = useRef<(SVGPathElement | null)[]>([]), foods = useRef<(HTMLDivElement | null)[]>([]);
  usePaint(stage, () => {
    const { wheel, winner, wonAt, t } = stage.sim, a = wheel.angle, turn = `rotate(${deg(a).toFixed(2)}deg)`;
    face.current!.style.transform = pegs.current!.style.transform = star.current!.style.transform = turn;
    arrow.current!.style.transform = `rotate(${deg(wheel.flap).toFixed(1)}deg)`;
    const lit = winner < 0 ? 0 : smooth((t - wonAt) / 0.4);
    for (let i = 0; i < SLICES; i++) {
      won.current[i]!.style.opacity = String(lit);
      won.current[i]!.style.fill = i === winner ? "#ffdb7d" : "rgba(127,165,152,.45)";
      const r = d * 0.325, b = a + i * SEG;
      pose(foods.current[i], { x: r * Math.sin(b), y: -r * Math.cos(b), s: i === winner ? 1 + 0.14 * lit : 1, o: i === winner ? 1 : 1 - 0.6 * lit });
    }
  });
  const touch = useTouch(stage, { down: (x, y) => stage.sim.grabWheel(x, y), move: (x, y) => stage.sim.grabWheel(x, y), up: () => stage.sim.throwWheel() });
  return (
    <>
      <Title title="Spin & Win">Food, coins and free delivery on the wheel</Title>
      <Art n="w-legs" x={left} y={top} w={324} h={374} />
      <div data-own {...touch} role="img" aria-label={`A wheel with ${WHEEL.map((w) => w.title).join(", ")}`} className="absolute cursor-grab touch-none rounded-full active:cursor-grabbing" style={{ left, top, width: outer, height: outer }}>
        <Art n="w-rim" w={324} h={324} />
        <div ref={face} className="absolute" style={{ left: rim, top: rim, width: d, height: d }}>
          <svg aria-hidden viewBox={`0 0 ${d} ${d}`} className="size-full">
            {WHEEL.map((_, i) => <path key={i} d={wedge(i, d / 2)} fill={i % 2 ? "#c4e7d2" : "#fff4df"} />)}
            {WHEEL.map((_, i) => <path key={i} ref={(el) => void (won.current[i] = el)} d={wedge(i, d / 2)} opacity={0} />)}
            {WHEEL.map((_, i) => <path key={i} d={`M${d / 2} ${d / 2}v${-d / 2}`} stroke="#e3b04e" strokeWidth={2} transform={`rotate(${30 + i * 60} ${d / 2} ${d / 2})`} />)}
          </svg>
        </div>
        <Art n="w-shade" x={rim} y={rim} w={d} h={d} />
        {WHEEL.map((w, i) => <div key={i} ref={(el) => void (foods.current[i] = el)} className="absolute size-[77px]" style={{ left: outer / 2 - 38.5, top: outer / 2 - 38.5 }}><Art n={`t-${w.pic}`} w={77} h={77} /></div>)}
        <svg ref={pegs} aria-hidden viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0">
          {Array.from({ length: 12 }, (_, i) => {
            const a = ((i + 0.5) / 12) * Math.PI * 2, x = +(outer / 2 + (outer / 2 - 8.5) * Math.sin(a)).toFixed(2), y = +(outer / 2 - (outer / 2 - 8.5) * Math.cos(a)).toFixed(2);
            return <g key={i}><circle cx={x} cy={y} r={4.75} fill="#9a5a10" /><circle cx={x} cy={y} r={4.2} fill={GOLD} /><circle cx={x - 1.1} cy={y - 1.1} r={1.5} fill="#ffe9a6" /></g>;
          })}
        </svg>
        <Art n="w-hub" x={outer / 2 - 31.5} y={outer / 2 - 31.5} w={63} h={63} />
        <div ref={star} className="absolute size-[63px]" style={{ left: outer / 2 - 31.5, top: outer / 2 - 31.5 }}><Art n="w-star" w={63} h={63} /></div>
        <div ref={arrow} className="absolute h-[44px] w-[34px]" style={{ left: outer / 2 - 17, top: -11, transformOrigin: "17px 8.8px" }}><Art n="w-pointer" w={34} h={44} /></div>
      </div>
      <Play stage={stage} title="Spin now" busy={s.asking || s.wheel.spinning || (s.winner >= 0 && s.t - s.wonAt < 1.1) ? "Spinning" : undefined} top={663.6} onTap={() => stage.sim.spin()} />
      <Foot top={731}>{!s.online ? "Spins need a connection" : !s.balls ? "Any order brings 3 more snowballs" : "Flick the wheel, or press the button"}</Foot>
    </>
  );
}

/* ------------------------------------------------------------------- reels */

const ON_REELS = ["t-pizza", "t-burger", "t-coins", "t-sundae", "t-biryani", "t-donut"] as const;
function Slot({ stage }: At) {
  const s = stage.sim, art = usePictures(ON_REELS), ref = useRef<HTMLCanvasElement>(null), all = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null), rod = useRef<HTMLElement>(null);
  const { w, h, reel, gap, row } = REELS;
  usePaint(stage, () => {
    const { slots, line, tense, t } = stage.sim, c = ref.current!, k = fit(c, w, h, stage.zoom * K, 900), g = c.getContext("2d")!;
    all.current!.style.transform = `translateY(${slots.shake.toFixed(2)}px)`;
    const near = 1 + 0.3 * Math.sin(slots.lever), y = -LEVER.long * Math.cos(slots.lever);
    pose(knob.current, { y, s: near });
    rod.current!.style.transform = `translateX(-50%) scale(${near.toFixed(3)}, ${(y / LEVER.long).toFixed(4)})`;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = "#b52d33";
    g.fillRect(0, 0, w, h);
    for (const i of [0, 1, 2]) {
      g.save();
      g.beginPath();
      g.rect(i * (reel + gap), 0, reel, h);
      g.clip();
      g.translate(i * (reel + gap), 0);
      const p = slots.at[i], base = Math.floor(p), shift = (p - base) * row, smear = motion.reduced ? 0 : Math.min((Math.abs(slots.speed[i]) * row) / 60, 26), n = 1 + Math.round(smear / 3);
      const since = line ? t - line.at : 0, match = !!line && line.charms.some((x, j) => j !== i && x === line.charms[i]), jackpot = match && new Set(line!.charms).size === 1;
      // The same reel a few times over, each a little further on, which is all a blur is.
      for (let b = 0; b < n; b++) {
        g.globalAlpha = 1 / (b + 1);
        g.fillStyle = "#fff";
        g.fillRect(0, 0, reel, h);
        const by = n > 1 ? (b / (n - 1) - 0.5) * smear : 0;
        for (let j = -1; j < 4; j++) {
          const img = art[`t-${STRIPS[i][(((j - base) % 6) + 6) % 6]}`], pop = match && j - base === 1 - Math.round(p) ? 1 + 0.16 * Math.sin(Math.min(since / 0.45, 1) * Math.PI) : 1, size = row * 0.76 * pop;
          if (img.complete && img.naturalWidth) g.drawImage(img, (reel - size) / 2, (j + 0.5) * row + shift + by - size / 2, size, size);
        }
      }
      if (match) {
        g.globalCompositeOperation = "multiply";
        g.globalAlpha = Math.min(since / 0.25, 1) * (jackpot && since < 2.2 && !motion.reduced ? 0.75 + 0.25 * Math.sin(t * 9) : 1);
        g.fillStyle = "#ffe39a";
        g.fillRect(0, row, reel, row);
        g.globalCompositeOperation = "source-over";
      }
      g.fillStyle = "#4a7ba6";
      for (const [y0, o] of [[0, 0.2], [12, 0.1], [h - 24, 0.1], [h - 12, 0.2]]) {
        g.globalAlpha = o;
        g.fillRect(0, y0, reel, 12);
      }
      if (i === 2 && tense > 0) {
        g.globalAlpha = motion.reduced ? 0.9 : 0.65 + 0.35 * Math.sin(t * 11);
        g.strokeStyle = GOLD;
        g.lineWidth = 8;
        g.strokeRect(0, 0, reel, h);
      }
      g.restore();
    }
  });
  const from = useRef(0);
  const touch = useTouch(stage, { down: (_, y) => { from.current = y; stage.sim.grabLever(0); }, move: (_, y) => stage.sim.grabLever(y - from.current), up: () => stage.sim.dropLever() });
  return (
    <>
      <Title title="Jingle Jackpot">Three of a kind on the line wins</Title>
      <div ref={all}>
        <Art n="slots" x={28} y={310.6} w={346} h={286} />
        <canvas ref={ref} role="img" aria-label={s.line ? `On the line: ${s.line.charms.join(", ")}` : "Three reels"} className="absolute rounded-[7px]" style={{ left: REELS.x, top: REELS.y, width: w, height: h }} />
        <Art n="pointers" x={52} y={REELS.y + h / 2 - 11} w={298} h={22} />
        <i ref={rod} className="absolute w-[6px] origin-top rounded-full bg-[#c3d3e0]" style={{ left: LEVER.x, top: LEVER.y, height: LEVER.long }} />
        <div ref={knob} className="absolute size-[28px]" style={{ left: LEVER.x - 14, top: LEVER.y - 14 }}><Art n="knob" w={28} h={28} /></div>
        <div data-own {...touch} aria-hidden className="absolute cursor-grab touch-none active:cursor-grabbing" style={{ left: LEVER.x - 28, top: LEVER.y - 80, width: 56, height: 160 }} />
      </div>
      <Play stage={stage} title="Pull now" busy={s.pulling || s.slots.spinning || (s.line && s.t - s.line.at < 0.8) ? "Spinning" : undefined} top={622.6} onTap={() => stage.sim.pull()} />
      <Foot top={690}>{!s.online ? "The jackpot needs a connection" : !s.balls && !s.pulling ? "Any order brings 3 more snowballs" : "Pull the lever, or press the button"}</Foot>
    </>
  );
}

/* -------------------------------------------------------------------- tree */

const LIGHTS = ["#ffc940", "#ff8078", "#ffffff", "#9fd4f5"], ON_TREE = ["bauble"] as const;
function Drop({ stage }: At) {
  const s = stage.sim, ref = useRef<HTMLCanvasElement>(null), art = usePictures(ON_TREE);
  usePaint(stage, () => {
    const { bauble: b, t, hungAt } = stage.sim, c = ref.current!, k = fit(c, TREE.w, TREE.h, stage.zoom * K, 1000), g = c.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, 0, 0);
    const dot = (x: number, y: number, r: number, o: number) => {
      g.globalAlpha = o;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    for (let row = 0, n = 0; row < TREE.rows; row++)
      for (let i = 0; i <= row; i++, n++) {
        const p = light(row, i), hit = b.hits.has(n) ? b.t - b.hits.get(n)! : 9, flare = hit < 0.6 ? Math.exp(-hit * 6) : 0;
        g.fillStyle = g.strokeStyle = LIGHTS[(row + i * 3) % 4];
        if (flare > 0.03) {
          g.globalAlpha = flare;
          g.lineWidth = 3;
          g.beginPath();
          g.arc(p.x, p.y, 5 + 16 * (1 - Math.exp(-hit * 7)), 0, 7);
          g.stroke();
        }
        dot(p.x, p.y, 9.5 * (1 + 0.5 * flare), 0.2 + 0.14 * wave(t + n, 2.4 + hash(n) * 3));
        dot(p.x, p.y, 5 * (1 + 0.5 * flare), 1);
      }
    g.globalAlpha = 1;
    if (b.hanging) {
      g.strokeStyle = "#fff4df";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(TREE.mid, TREE.star + 9);
      g.lineTo(b.p.x, b.p.y - 13);
      g.stroke();
    }
    const grow = motion.reduced || t - hungAt > 0.7 ? 1 : Math.max(0, 1 - Math.exp(-9 * (t - hungAt)) * Math.cos(12 * (t - hungAt)));
    g.translate(b.p.x, b.p.y);
    g.rotate(b.spin);
    g.scale(grow * (1 + b.squash), grow * (1 - b.squash));
    if (art.bauble.complete && art.bauble.naturalWidth) g.drawImage(art.bauble, -10, -16, 20, 26);
  });
  return (
    <>
      <Title title="Bauble Drop">Every gift box at the bottom pays</Title>
      <div className="absolute" style={{ left: PINE.x, top: PINE.y, width: TREE.w, height: TREE.h }}>
        <i className="absolute left-0 top-[418px] h-[19px] w-full rounded-[50%] bg-[#3d2f5c]/13" />
        <Art n="tree" w={350} h={424.7} />
        <canvas ref={ref} aria-hidden className="absolute inset-0" style={{ width: TREE.w, height: TREE.h }} />
        {BOXES.map((prize, b) => {
          const p = boxAt(b), n = !prize.coins ? "gold" : b % 2 ? "red" : "green";
          return (
            <div key={b} className="absolute h-[54px] w-[45px]" style={{ left: p.x - 22.5, top: p.y - 27 }}>
              <Art n={`box-${n}`} y={11} w={45} h={43} />
              <span className="absolute inset-x-0 bottom-[2px] top-[24px] flex flex-col items-center justify-center text-center font-extrabold leading-[12px]" style={{ color: prize.coins ? "#fff" : "#4a2a00", fontSize: prize.coins ? 13 : 11 }}>
                {prize.coins ? <><Coin size={14} />{prize.coins}</> : prize.pic === "delivery" ? <>FREE<br />DEL.</> : <>{prize.title.slice(0, 4)}<br />OFF</>}
              </span>
              <Move stage={stage} className="absolute left-[-2px] top-0 h-[23px] w-[49px] origin-bottom-left" to={({ lid, t }) => {
                const u = lid?.box === b ? t - lid.at : -1, pop = u <= 0 ? 0 : motion.reduced ? 1 : 1 - Math.exp(-10 * u) * Math.cos(16 * u);
                return { y: -16 * pop, r: -16 * pop };
              }}><Art n={`lid-${n}`} w={49} h={23} /></Move>
            </div>
          );
        })}
        <Move stage={stage} className="absolute left-[155px] top-[-1px] size-[40px]" to={(x) => ({ s: 1 + 0.03 * wave(x.t, 2.6) })}><Art n="star" w={40} h={40} /></Move>
        <Tap stage={stage} onTap={() => stage.sim.drop()} label="Drop the bauble" className="absolute left-[147px] top-[32px] size-[56px] rounded-full" />
      </div>
      <Play stage={stage} title="Drop a bauble" busy={s.dropping || s.lid ? "Dropping" : undefined} top={692.6} onTap={() => stage.sim.drop()} />
      <Foot top={760}>{!s.online ? "Drops need a connection" : !s.balls && !s.dropping ? "Any order brings 3 more snowballs" : "Tap the bauble, or press the button"}</Foot>
    </>
  );
}

/* -------------------------------------------------------------------- shop */

/** How each photo stands on the snow: the pizza lies on it, seen at an angle. */
const STANDS: Record<string, CSSProperties> = {
  sundae: { width: 186, height: 196, left: 47.7, bottom: 53, objectFit: "contain", objectPosition: "bottom" },
  brownie: { width: 197, height: 164, left: 42, bottom: 50, objectFit: "contain", objectPosition: "bottom" },
  pizza: { width: 214, left: 33.7, top: 88, transform: "perspective(700px) rotateX(58deg)" },
  donut: { width: 158, left: 61.7, top: 66, transform: "perspective(500px) rotateX(34deg)" },
};
function Treat({ stage, s: it, i }: At & { s: Shelf; i: number }) {
  const s = stage.sim, short = s.short(it), can = s.online && !it.gone && !it.claimed && !short;
  const note = it.claimed ? "In your rewards" : it.gone ? "More tomorrow" : short ? `Need ${short.toLocaleString("en-IN")} more` : it.left ? `Only ${it.left} left` : "";
  return (
    <Move stage={stage} className="relative shrink-0" style={{ width: SHELF.w, height: SHELF.h }} to={(x) => {
      const off = Math.min(1, Math.abs(x.shelf.x / x.shelf.each - i)), no = x.shelf.page === i && x.t - x.refused < 0.4 && !motion.reduced ? 7 * Math.sin((x.t - x.refused) * 40) * (1 - (x.t - x.refused) / 0.4) : 0;
      return { x: no, s: (1 - off * 0.1) * (x.claiming === it.id ? 1 + 0.014 * wave(x.t, 0.16) : 1), o: 1 - off * 0.35 };
    }}>
      <Tap stage={stage} onTap={() => stage.sim.claim(i)} label={`${it.reward.title}, from ${it.reward.maker}, ${it.price} coins. ${note}`} className="absolute inset-0 rounded-[22px] bg-white text-left shadow-[0_5px_0_#b7a6e2,inset_0_0_0_1px_#dce9e1]">
        <span className="absolute inset-x-0 top-0 h-[264.6px] overflow-hidden rounded-t-[22px]" style={{ filter: it.gone ? "saturate(.1)" : undefined }}>
          <Art n={`stage-${it.id}`} w={281.4} h={264.6} />
          <img src={`/shop/${it.id}.webp`} alt="" draggable={false} className="absolute max-w-none" style={STANDS[it.id]} />
        </span>
        {it.gone && <span className="absolute left-1/2 top-[114px] -translate-x-1/2 -rotate-8 whitespace-nowrap rounded-[8px] border-[1.5px] border-white/70 bg-[#2a2a33]/88 px-[14px] py-[7px] text-[14px] font-extrabold uppercase leading-[18px] tracking-[.1em] text-white">Gone for today</span>}
        {it.claimed && <span className="absolute right-[12px] top-[12px] grid size-[30px] place-items-center rounded-full text-white" style={{ background: GREEN }}><Sf n="check" size={17} width={3} /></span>}
        <span className="absolute left-1/2 top-[-13px] flex h-[27px] -translate-x-1/2 items-center gap-[6px] rounded-full border-2 bg-white pl-[5px] pr-[10px] text-[14.5px] font-bold tabular-nums" style={{ borderColor: can ? "#f3c34a" : "#dce5e0", color: can ? FOREST : "#5e6f67" }}><Coin size={17} />{it.price}</span>
        <span className="absolute inset-x-[16px] bottom-[14px] top-[278px] flex flex-col">
          <span className="text-[11px] font-semibold uppercase leading-[14px] tracking-[.1em] text-[#5e6f67]">{it.reward.maker}</span>
          <span className="pt-[4px] text-[18px] font-semibold leading-[22px]" style={{ color: FOREST }}>{it.reward.title}</span>
          <span className="pt-[3px] text-[13.5px] leading-[18px]" style={{ color: QUIET }}>{it.reward.detail}</span>
          <span className="mt-auto flex items-center justify-between text-[13px] font-medium" style={{ color: it.claimed ? "#0f7537" : can && it.left ? "#a64b08" : "#5e6f67" }}>
            {note}
            <span className="ml-auto grid h-[36px] w-[76px] place-items-center rounded-full text-[14px] font-bold" style={can ? { background: GOLD, color: GOLD_INK, boxShadow: "0 3px 0 #d08a12" } : { background: "#eef3f0", color: it.claimed ? "#0f7537" : "#5e6f67" }}>{it.claimed ? "View" : "Claim"}</span>
          </span>
        </span>
      </Tap>
    </Move>
  );
}
function Store({ stage }: At) {
  const s = stage.sim, on = s.shelf.page, least = Math.min(...s.shelves.filter((x) => !x.gone && !x.claimed).map((x) => x.price));
  return (
    <>
      <Title title="Santa’s Store">Swap your coins for treats from our partners</Title>
      <Scroller stage={stage} read={(x: CarnivalSim) => x.shelf} across className="absolute inset-x-0 top-[244px] h-[470px]" page="gap-[14px] pl-[60.3px] pr-[60.3px] pt-[33.4px]">
        {s.shelves.map((it, i) => <Treat key={it.id} stage={stage} s={it} i={i} />)}
      </Scroller>
      <div aria-hidden className="absolute inset-x-0 top-[789px] flex justify-center gap-[6px]">{s.shelves.map((x, i) => <i key={x.id} className="h-[6px] rounded-full transition-[width,background-color] duration-300" style={{ width: i === on ? 18 : 6, background: i === on ? "#128540" : "#b4c8bd" }} />)}</div>
      <Foot top={808}>{!s.online ? "You’re offline. Claiming needs a connection" : s.coins < least ? "Play the games above to earn more coins" : "What you claim goes into your rewards"}</Foot>
    </>
  );
}

/* ----------------------------------------------------------- what you’ve won */

function Prize({ stage }: At) {
  const { prize } = stage.sim, el = useRef<HTMLDivElement>(null), dim = useRef<HTMLDivElement>(null), glow = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const { pop, prize: p } = stage.sim, k = clamp(pop.x, 0, 1);
    if (!p || !dim.current) return;
    dim.current.style.opacity = String(k * 0.5);
    if (p.plain) return;
    glow.current!.style.opacity = String(k);
    const at = p.leaving || motion.reduced ? PRIZE : { x: mix(p.from.x, PRIZE.x, pop.x), y: mix(p.from.y, PRIZE.y, pop.x) };
    pose(el.current, { x: at.x - PRIZE.x, y: at.y - PRIZE.y, s: motion.reduced ? 1 : p.leaving ? 0.6 + 0.4 * k : 0.2 + 0.8 * pop.x, o: p.leaving ? k : clamp(pop.x * 5, 0, 1) });
  });
  if (!prize) return null;
  const { reward } = prize, photo = !reward.coins && reward.pic !== "delivery";
  return (
    <div className="absolute inset-0 z-20">
      <div ref={dim} className="absolute inset-0 bg-[#0d2618]" onClick={() => { stage.takeOver(); if (reward.coins) stage.sim.collect(); else if (!stage.sim.sheet) stage.sim.look(reward); }} />
      {!prize.plain && (
        <>
          <div ref={glow} className="pointer-events-none absolute size-[520px] bg-[radial-gradient(closest-side,rgba(255,231,168,.6),transparent)]" style={{ left: PRIZE.x - 260, top: PRIZE.y - 260 }} />
          <div ref={el} role="status" className="pointer-events-none absolute w-[232px] overflow-hidden rounded-[24px] bg-white pb-[26px] text-center shadow-[0_12px_48px_rgba(13,38,24,.24)]" style={{ left: PRIZE.x - 116, top: PRIZE.y - 140 }}>
            <div className="relative h-[170px] bg-[linear-gradient(#ffc23b,#ffd978_60%,#ffedbd)]">
              <i className="absolute inset-0 opacity-45" style={{ background: "repeating-conic-gradient(from 6deg at 50% 56%, #fff 0 12.86deg, transparent 12.86deg 25.71deg)", maskImage: "radial-gradient(circle at 50% 56%, #000, transparent 72%)" }} />
              <svg aria-hidden viewBox="0 0 232 170" className="absolute inset-0"><path d="M0 146C70 119 153 153 232 136v35H0Z" fill="#f3f7fb" /><path d="M0 153C70 134 153 158 232 146v25H0Z" fill="#fff" /><ellipse cx={116} cy={156} rx={46} ry={6} fill="#c9b27c" opacity={0.35} /></svg>
              <img src={photo ? `/shop/${reward.pic}.webp` : `/carnival/${reward.coins ? "coin" : "t-delivery"}.webp`} alt="" className="absolute bottom-[12px] left-1/2 h-[112px] w-[124px] -translate-x-1/2 object-contain object-bottom" />
              {!reward.coins && <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-b-[7px] border border-t-0 border-[#eacb7a] bg-[#fff3cf] px-[14px] text-[13px] font-medium leading-[24px] text-[#6d4900]">Expiring on 31 Dec</span>}
            </div>
            <p className="px-[14px] pt-[10px] text-[23px] leading-[28px] text-[#1c1a19]" style={{ fontFamily: ANEK, fontWeight: 800 }}>{reward.title}</p>
            <p className="px-[18px] pt-[6px] text-[15px] leading-[20px] text-[#5f5956]">{reward.detail}</p>
          </div>
          {!!reward.coins && <Move stage={stage} className="absolute inset-0" to={({ pop, prize: p }) => ({ o: p?.leaving ? 0 : clamp(pop.x * 3 - 2, 0, 1) })}><Go stage={stage} title="Collect" w={200} top={PRIZE.y + 163} onTap={() => stage.sim.collect()} /></Move>}
        </>
      )}
    </div>
  );
}

const SHEET = 410;
function Coupon({ stage }: At) {
  const { sheet, prize, copied } = stage.sim, close = () => stage.sim.close(), by = useRef(0), grip = useRef(0);
  const touch = useTouch(stage, {
    down: (_, y) => { grip.current = y; },
    move: (_, y) => { by.current = Math.max(0, y - grip.current); },
    up: () => { if (by.current > 90) close(); by.current = 0; },
  });
  if (!sheet) return null;
  return (
    <div className="absolute inset-0 z-[25]">
      {!prize && <Move stage={stage} className="absolute inset-0 bg-[#0d2618]" to={(s) => ({ o: 0.45 * clamp(s.up.x, 0, 1) })} onClick={() => { stage.takeOver(); close(); }} />}
      <Move stage={stage} role="dialog" aria-label={`${sheet.title}, coupon`} className="absolute inset-x-0 flex flex-col rounded-t-[26px] bg-white text-[#1c1a19] shadow-[0_-4px_40px_rgba(13,38,24,.16)]" style={{ top: HIGH - SHEET, height: SHEET + 60 }} to={(s) => ({ y: (1 - s.up.x) * (SHEET + 20) + by.current })}>
        <div data-own {...touch} className="relative grid h-[62px] shrink-0 cursor-grab touch-none place-items-center border-b border-[#dce9e1] text-[17px] font-semibold"><i className="absolute top-[7px] h-[5px] w-[36px] rounded-full bg-[#d3dcd7]" />Coupon details</div>
        <div className="px-[18px] pt-[16px]">
          <p className="text-[16px] font-semibold leading-[20px]">{sheet.maker ? `About ${sheet.maker}` : "About this coupon"}</p>
          <p className="pt-[3px] text-[15px] leading-[19px] text-[#5f5956]">{sheet.about}</p>
          <Tap stage={stage} onTap={() => stage.sim.copy()} label={`Code ${sheet.code}. Copy it`} className="mt-[13px] flex h-[44px] w-full items-center justify-between rounded-[8px]">
            <span className="grid h-full place-items-center rounded-[8px] border-[1.2px] border-dashed border-[#2ab953] bg-[#e8f7ee] px-[14px] text-[16px] font-bold tracking-[.15em]" style={{ color: FOREST }}>{sheet.code}</span>
            <span className="text-[14px] font-semibold tracking-[.1em] text-[#0f7537]"><Swap>{copied > 0 ? "COPIED" : "TAP TO COPY"}</Swap></span>
          </Tap>
          <p className="pt-[14px] text-[16px] font-semibold leading-[20px]">Terms & conditions</p>
          <ul className="pt-[6px] text-[15px] leading-[23px] text-[#5f5956]">{sheet.terms.map((t) => <li key={t} className="flex items-center gap-[10px]"><i className="size-[5px] rounded-full bg-[#a9b5ae]" />{t}</li>)}</ul>
        </div>
        <Tap stage={stage} onTap={close} className="absolute inset-x-[18px] top-[318px] h-[52px] rounded-[14px] text-[17px] font-semibold text-white" style={{ background: GREEN }}>{sheet.maker ? `Order from ${sheet.maker}` : "Order now"}</Tap>
      </Move>
    </div>
  );
}

/* ---------------------------------------------------------------- together */

function Count({ stage, bump, label, onTap, children }: At & { bump: "coins" | "tickets" | "balls"; label: string; onTap?: () => void; children: ReactNode }) {
  const pill = <Move stage={stage} to={(s) => ({ s: motion.reduced ? 1 : keys(s.t - s.bumped[bump], 1, [[0.07, 1.14], [0.3, 1]]) })} className="flex h-[36px] items-center gap-[6px] rounded-full bg-white pl-[8px] pr-[12px] text-[15px] font-bold tabular-nums shadow-[0_2px_6px_rgba(79,110,133,.18),inset_0_0_0_1px_#dce9e1]">{children}</Move>;
  return onTap ? <Tap stage={stage} onTap={onTap} label={label} className="grid h-[44px] place-items-center rounded-full">{pill}</Tap> : <div role="img" aria-label={label} className="grid h-[44px] place-items-center">{pill}</div>;
}
function Header({ stage }: At) {
  const s = stage.sim;
  return (
    <div className="absolute inset-x-0 top-[64px] z-10 flex items-center gap-[6px] pl-[6px] pr-[12px]" style={{ color: FOREST }} inert={s.locked}>
      <Tap stage={stage} onTap={() => stage.sim.exit()} label="Back to the home" className="grid size-[44px] place-items-center rounded-full"><span className="grid size-[38px] place-items-center rounded-full bg-white shadow-[0_2px_6px_rgba(79,110,133,.18)]"><Sf n="back" size={20} width={2.4} /></span></Tap>
      <span className="flex-1" />
      <Count stage={stage} bump="balls" label={`${s.balls} snowballs`}><Ball size={21} /><Swap>{s.balls}</Swap></Count>
      <Count stage={stage} bump="tickets" label={`${s.rewards.length} rewards. See the latest`} onTap={() => stage.sim.look(stage.sim.rewards[0])}>
        <svg aria-hidden viewBox="0 0 22 16" width={22} height={16}><path d="M2.5 1h17A1.5 1.5 0 0 1 21 2.5v3a2.5 2.5 0 0 0 0 5v3a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 1 13.5v-3a2.5 2.5 0 0 0 0-5v-3A1.5 1.5 0 0 1 2.5 1Z" fill="#2f8f60" transform="rotate(-8 11 8)" /><path d="m8.5 11 5-6M9 6.2h.01M13 9.8h.01" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" /></svg>
        <Swap>{s.rewards.length}</Swap>
      </Count>
      <Count stage={stage} bump="coins" label={`${s.coins} coins`}><Coin size={20} /><Coins stage={stage} /></Count>
    </div>
  );
}

const VIEWS = [Cover, Advent, Snowball, Spin, Slot, Drop, Store];
/** It opens out of the banner, or whatever else you pressed, and folds back into it. */
function Opening({ stage, children }: At & { children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const { inside: { x }, from } = stage.sim, p = clamp(x, 0, 1), { style } = el.current!;
    style.visibility = p ? "" : "hidden";
    if (!p) return;
    style.opacity = String(motion.reduced ? p : clamp(p * 5, 0, 1));
    if (p === 1 || motion.reduced) return void (style.transform = style.clipPath = "");
    const k = from.w / WIDE, s = mix(k, 1, p), top = mix(from.peek, 0, p), tall = mix(from.h / k, HIGH, p);
    style.transform = `translate(${mix(from.x, 0, p).toFixed(2)}px, ${(mix(from.y, 0, p) - top * s).toFixed(2)}px) scale(${s.toFixed(4)})`;
    style.clipPath = `inset(${top.toFixed(1)}px 0 ${Math.max(0, HIGH - top - tall).toFixed(1)}px round ${(mix(from.r / k, 0, p) + 46 * Math.sin(p * Math.PI)).toFixed(1)}px)`;
  });
  return <div ref={el} className="absolute inset-0 origin-top-left" inert={!stage.sim.playing}>{children}</div>;
}

export default function CarnivalView({ stage }: At) {
  const s = useRev(stage), here = s.page;
  return (
    // The clock’s white on the home’s green, and dark over the snow.
    <IPhone stage={stage} ink dark={() => [stage.sim.inside.x < 0.5, false]}>
      <CarnivalHome stage={stage} />
      <Opening stage={stage}>
        <Backdrop stage={stage} />
        <div className="absolute inset-0" inert={s.locked}>
          <Scroller stage={stage} read={(x: CarnivalSim) => x.pager} className="absolute inset-0">
            {VIEWS.map((View, i) => (
              <section key={PAGES[i]} aria-label={PAGES[i]} className="relative" style={{ height: HIGH }} inert={i !== here}>
                {Math.abs(i - here) < 2 && <View stage={stage} />}
              </section>
            ))}
          </Scroller>
        </div>
        <Header stage={stage} />
        {s.said && <p key={s.said.at} role="status" className="drop-in absolute left-1/2 top-[116px] z-[15] -ml-[160px] w-[320px] rounded-full py-[10px] text-center text-[14px] font-semibold leading-[18px] text-white shadow-[0_6px_18px_rgba(29,58,42,.3)]" style={{ background: FOREST }}>{s.said.text}</p>}
        <Prize stage={stage} />
        <Coupon stage={stage} />
        <Air stage={stage} />
      </Opening>
    </IPhone>
  );
}
