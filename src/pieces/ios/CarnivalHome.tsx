"use client";
import { Fragment, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, hash } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { CarnivalSim } from "../carnival";
import { Art, type At, Ball, Coin, Coins, FOREST, wave } from "./carnivalkit";
import { BAR, HERO, LOVED, MINDS, type Pick, PICKS, type Place, SNOWBALLS, SPECIALS, type Special, TOP } from "./carnivalfood";
import { act, HIGH, mix, Move, Pic, placed, rupees, Scroller, Sf, Shows, Swap, Tap, useAlone, WIDE } from "./kit";
import { ANEK } from "./menu";
import { Mark } from "./shopkit";

/*
 * chaska’s home in December. A green header with how soon dinner gets here, a search that stays put, and the carnival’s
 * banner running out of the green and into the white of the page. Under it, the home you know: what’s on your mind,
 * specials you can add to your bag, and who delivers to you.
 */

const LEAF = "#2ab953", DEEP = "#128540", INK = "#1c1a19", SOFT = "#6a6360", ORDER = "#14823f";
const big = (weight: number, stretch = 118): CSSProperties => ({ fontFamily: ANEK, fontWeight: weight, fontStretch: `${stretch}%` });

/** Something that opens the carnival, and where on the screen it was when you pressed it. */
function Way({ stage, r, peek, label, className, style, children }: At & { r: number; peek: number; label: string; className: string; style?: CSSProperties; children: ReactNode }) {
  const el = useRef<HTMLSpanElement>(null);
  return (
    <Tap stage={stage} label={label} className={className} style={style} onTap={() => { const { x, y, w, h } = placed(el.current!); stage.sim.enter({ x, y, w, h, r, peek }); }}>
      <span ref={el} className="block">{children}</span>
    </Tap>
  );
}

/* --------------------------------------------------------------- the header */

function Masthead({ stage }: At) {
  return (
    <div className="absolute inset-x-0 flex h-[62px] items-center gap-[10px] px-[16px] pb-[6px] text-white" style={{ top: TOP }}>
      <div className="min-w-0 flex-1" role="img" aria-label="Delivery in 24 minutes to Home, HSR Layout, 27th Main">
        <p className="flex items-center gap-[4px] text-[24px] leading-[26px]" style={big(800)}>
          <svg aria-hidden viewBox="0 0 24 24" width={17} height={17} fill="#ffe45c"><path d="M14.2 1.8 4.6 13.4c-.4.5-.1 1.2.6 1.2h5.4l-1.4 7.2c-.1.7.8 1.1 1.2.6l9.2-11.8c.4-.5.1-1.2-.6-1.2h-5l1.5-7c.1-.8-.8-1.2-1.3-.6Z" /></svg>
          24 mins
        </p>
        <p className="flex items-center gap-[4px] whitespace-nowrap text-[14px] leading-[18px]"><b className="font-bold">Home</b> · HSR Layout, 27th Main<Sf n="down" size={14} width={3} /></p>
      </div>
      <Way stage={stage} r={17} peek={60} label={`${stage.sim.coins} coins. Opens the Christmas Carnival`} className="grid h-[44px] place-items-center rounded-full">
        <span className="flex h-[34px] items-center gap-[6px] rounded-full bg-white pl-[6px] pr-[12px] text-[16px] tabular-nums" style={{ ...big(700, 100), color: FOREST }}><Coin size={22} /><Coins stage={stage} /></span>
      </Way>
      <span aria-hidden className="grid size-[36px] place-items-center rounded-full bg-white/22 shadow-[inset_0_0_0_1px_rgba(255,255,255,.35)]"><Sf n="person" size={18} /></span>
    </div>
  );
}

const HINTS = ["plum cake", "biryani", "hot chocolate", "momos", "pizza", "brownies"];
function Hint({ stage }: At) {
  const [i, set] = useState(0);
  useFrame(stage, () => {
    const n = Math.floor(stage.sim.t / 2.6) % HINTS.length;
    if (n !== i) set(n);
  });
  return <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center gap-[4px]" style={{ color: "#66706b" }}>Search <Swap>{`“${HINTS[i]}”`}</Swap></span>;
}
/** It scrolls up with the page, then stays under the clock. */
function Search({ stage }: At) {
  const s = stage.sim, alone = useAlone(), ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Move stage={stage} className="absolute inset-x-0 h-[70px] px-[14px] pt-[8px]" style={{ top: TOP, background: LEAF }} to={(x) => ({ y: Math.max(0, 62 - x.feed.x) })}>
        <div className="flex h-[50px] items-center gap-[10px] rounded-[14px] bg-white pl-[14px] pr-[8px] shadow-[0_3px_16px_rgba(11,90,42,.2)]" style={{ color: INK }}>
          <label className="flex h-full min-w-0 flex-1 cursor-text items-center gap-[10px]">
            <Sf n="search" size={20} width={2.6} style={{ color: "#5e6b65" }} />
            <span className="relative h-full min-w-0 flex-1 text-[16px]">
              {!s.words && <Hint stage={stage} />}
              <input
                ref={ref} value={s.words} aria-label="Search for a dish or restaurant" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" tabIndex={alone ? undefined : -1}
                className="relative size-full bg-transparent outline-none" style={{ caretColor: DEEP }}
                onFocus={act(stage, () => {})}
                onChange={(e) => act(stage, () => stage.sim.narrow({ words: e.target.value }))()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
                  if (e.key === "Escape" && s.words) act(stage, () => stage.sim.narrow({ words: "" }))();
                }}
              />
            </span>
          </label>
          {s.words && <Tap stage={stage} label="Clear the search" onTap={() => { stage.sim.narrow({ words: "" }); ref.current?.focus(); }} className="-mr-[6px] grid h-[44px] w-[36px] place-items-center rounded-full text-[#66706b]"><Sf n="close" size={17} width={2.8} /></Tap>}
          <i aria-hidden className="h-[24px] w-px bg-[#e2e8e4]" />
          <Tap stage={stage} role="switch" aria-checked={s.veg} label="Veg only" onTap={() => stage.sim.narrow({ veg: !s.veg })} className="flex h-[44px] items-center gap-[6px] rounded-[10px]">
            <span className="text-[11px] font-extrabold" style={{ color: s.veg ? DEEP : "#5e6b65" }}>VEG</span>
            <span className="relative h-[20px] w-[34px] rounded-full transition-colors duration-200" style={{ background: s.veg ? "#1e9e4a" : "#d5ddd8" }}>
              <span className={`absolute left-[2px] top-[2px] grid size-[16px] place-items-center rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.25)] transition-transform duration-300 ease-[cubic-bezier(.3,1.3,.5,1)] ${s.veg ? "translate-x-[14px]" : ""}`}>{s.veg && <i className="size-[6px] rounded-full bg-[#1e9e4a]" />}</span>
            </span>
          </Tap>
        </div>
      </Move>
      <div aria-hidden className="absolute inset-x-0 top-0" style={{ height: TOP, background: LEAF }} />
    </>
  );
}

/* --------------------------------------------------------------- the banner */

/** The wire’s lights: where each hangs, and how far it leans. */
const BULBS = [[1.2, 8.5, 0.153], [27.8, 14.5, 0.114], [54.5, 18.7, 0.074], [81.1, 21.1, 0.034], [107.7, 21.7, -0.007], [134.4, 20.5, -0.047], [161, 17.5, -0.088], [187.6, 12.7, -0.127], [214.3, 12.7, 0.127], [240.9, 17.5, 0.088], [267.5, 20.5, 0.047], [294.2, 21.7, 0.007], [320.8, 21.1, -0.034], [347.4, 18.7, -0.074], [374.1, 14.5, -0.114], [400.7, 8.5, -0.153]];
/** Along the rope between the two stations. */
const rope = (u: number) => ({ x: mix(84.4, 325.6, u) - 16, y: mix(176.7, 166.4, u) + 56.8 * u * (1 - u) - 3 });
function Car({ stage, n, from, to }: At & { n: string; from: number; to: number }) {
  return <Move stage={stage} className="absolute left-0 top-0" to={(s) => rope(mix(from, to, motion.reduced ? 0.3 : 0.5 - 0.5 * Math.cos((s.t / 16) * Math.PI)))}><Art n={n} w={32} h={44} /></Move>;
}
function Banner({ stage, status }: At & { status: string }) {
  return (
    <section aria-label="Christmas Carnival" className="relative cursor-pointer overflow-hidden" style={{ height: HERO.h }} onClick={act(stage, () => stage.sim.enter())}>
      <Art n="h-back" w={WIDE} h={HERO.h} />
      <Car stage={stage} n="redcabin" from={0.16} to={0.84} />
      <Car stage={stage} n="creamcabin" from={0.84} to={0.16} />
      <Art n="h-front" w={WIDE} h={HERO.h} />
      {Array.from({ length: 22 }, (_, i) => (
        <Move key={i} stage={stage} className="absolute left-0 top-0 rounded-full bg-white" style={{ width: 2.4 + 4 * hash(i * 5 + 3), aspectRatio: 1 }} to={(x) => {
          const fall = 20 + 26 * hash(i * 5 + 1);
          return { x: ((hash(i * 5 + 2) * 430 + Math.sin(x.t * 0.6 + i) * 12 + x.t * 4) % 430) - 14, y: ((hash(i * 5) * 360 + x.t * fall) % 360) - 8, o: motion.reduced ? 0 : 0.5 + 0.45 * hash(i * 5 + 4) };
        }} />
      ))}
      <h3 className="absolute inset-x-0 top-0 h-[126.5px]">
        <span className="sr-only">Christmas Carnival</span>
        <Art n="h-sign" w={WIDE} h={126.5} />
        {BULBS.map(([x, y, r], i) => (
          <Move key={i} stage={stage} className="absolute size-[36px]" style={{ left: x - 18, top: y - 6.8, transformOrigin: "18px 6.8px" }} to={(z) => ({ r: (r * 180) / Math.PI, o: 0.76 + 0.24 * wave(z.t + 1.2 * hash(i + 6), 2.6 + 2.8 * hash(i + 5)) })}><Art n={`bulb${i % 4}`} w={36} h={36} /></Move>
        ))}
      </h3>
      <Tap stage={stage} label="Play the Christmas Carnival" onTap={() => stage.sim.enter()} className="group absolute left-[109px] top-[251px] h-[58px] w-[184px] rounded-full active:scale-[0.985]!" onPointerDown={(e) => e.stopPropagation()}>
        <span className="absolute inset-x-0 bottom-0 h-[54px] rounded-full bg-[#0b5a2a]" />
        <span className="absolute inset-x-0 top-0 flex h-[54px] items-center justify-center gap-[16px] rounded-full text-[17px] font-bold text-white transition-transform duration-100 group-active:translate-y-[4px]" style={{ background: ORDER }}>Play now<Sf n="arrow" size={18} width={2.8} /></span>
      </Tap>
      <div className="absolute inset-x-0 top-[316px] flex items-center justify-center gap-[8px] text-[13px] font-semibold leading-[18px]" style={{ color: FOREST }}>
        <span aria-hidden className="relative size-[7px] rounded-full bg-[#d8393e]">
          <Move stage={stage} className="absolute inset-0 rounded-full border-[1.5px] border-[#d8393e]" to={(x) => { const u = motion.reduced ? 1 : clamp((x.t / 1.3) % 1, 0, 1); return { s: 1 + 1.6 * u, o: 0.6 * (1 - u) }; }} />
        </span>
        <Swap>{status}</Swap>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- down the page */

const Head = ({ children, className = "" }: { children: string; className?: string }) => <h3 className={`px-[16px] text-[21px] leading-[26px] ${className}`} style={{ ...big(700), color: INK }}>{children}</h3>;
const Star = () => <span aria-hidden className="grid size-[17px] shrink-0 place-items-center rounded-full bg-[#1a7f4d] text-white"><Sf n="star" size={10} /></span>;
const Photo = ({ id, className }: { id: string; className: string }) => <Pic id={`${id}-photo`} className={`absolute inset-0 size-full object-cover ${className}`} />;

function Minds({ stage }: At) {
  const on = stage.sim.mind;
  return (
    <Scroller stage={stage} read={(x: CarnivalSim) => x.rows.minds} across page="px-[12px]" className="pt-[8px]">
      <div className="grid grid-flow-col grid-rows-[106px_106px] gap-x-[4px] gap-y-[10px]">
        {MINDS.map(([name, pic], i) => (
          <Tap key={name} stage={stage} aria-pressed={on === name} onTap={() => stage.sim.narrow({ mind: on === name ? "" : name })} className="flex w-[84px] flex-col items-center gap-[5px] rounded-[14px]">
            <span className="relative h-[76px] w-[80px]"><i aria-hidden className="absolute -bottom-[4px] left-[4px] h-[12px] w-[72px] bg-[radial-gradient(closest-side,rgba(0,0,0,.24),transparent)]" /><Pic id={pic} soon={i < 10} className="absolute inset-0 size-full object-contain" /></span>
            <span className="whitespace-nowrap text-[13px] font-medium leading-[17px]" style={{ color: INK }}>{name}</span>
          </Tap>
        ))}
      </div>
    </Scroller>
  );
}

function Add({ stage, it, n }: At & { it: Special; n: number }) {
  return (
    <span className={`absolute bottom-[8px] right-[8px] h-[34px] overflow-hidden rounded-[10px] transition-[width,background-color] duration-300 ease-[cubic-bezier(.3,1.3,.5,1)] motion-reduce:transition-none ${n ? "w-[98px] text-white" : "w-[72px] shadow-[inset_0_0_0_1px_#86d8a0]"}`} style={{ background: n ? ORDER : "#e2f8e9" }}>
      {n ? (
        <span className="fade-in absolute inset-y-0 right-0 flex w-[98px] items-center">
          <Tap stage={stage} label={`One less ${it.name}`} onTap={() => stage.sim.put(it.id, -1)} className="grid h-full w-[38px] place-items-center"><Sf n="minus" size={15} width={3.4} /></Tap>
          <span aria-label={`${n} in your bag`} className="flex-1 text-center text-[15px] tabular-nums" style={big(800, 100)}><Swap>{n}</Swap></span>
          <Tap stage={stage} label={`One more ${it.name}`} onTap={() => stage.sim.put(it.id, 1)} className="grid h-full w-[38px] place-items-center"><Sf n="plus" size={15} width={3.4} /></Tap>
        </span>
      ) : <Tap stage={stage} label={`Add ${it.name}, ${rupees(it.price)}`} onTap={() => stage.sim.put(it.id, 1)} className="absolute inset-0 text-[15px] text-[#0e6e36]" style={big(800)}>ADD</Tap>}
    </span>
  );
}
function Specials({ stage }: At) {
  return (
    <section aria-label="Christmas specials" className="relative mt-[14px] bg-[linear-gradient(#ffe3b8,#fff1dc)] pb-[26px] pt-[36px]">
      <svg aria-hidden viewBox="0 0 402 34" className="absolute inset-x-0 -top-px h-[34px] w-full" fill="#fff"><path d="M0 0V13C24 17 48 20 74 20 112 20 146 7 186 7 230 7 272 19 314 19 346 19 376 14 402 10V0Z" /></svg>
      <svg aria-hidden viewBox="0 0 402 26" className="absolute inset-x-0 -bottom-px h-[26px] w-full" fill="#fff"><path d="M0 26V12C28 7 58 4 90 4 136 4 176 18 222 18 260 18 290 9 322 9 350 9 378 12 402 15V26Z" /></svg>
      <div className="flex items-center gap-[10px] px-[16px]">
        <span className="relative h-[46px] w-[44px]"><Art n="gift" w={44} h={46} /></span>
        <div>
          <h3 className="text-[22px] leading-[25px]" style={{ ...big(800), color: INK }}>Christmas specials</h3>
          <p className="text-[13.5px] font-medium leading-[17px] text-[#8a4b1c]">Baked and brewed for the season</p>
        </div>
      </div>
      <Scroller stage={stage} read={(x: CarnivalSim) => x.rows.specials} across page="gap-[12px] px-[16px] pb-[14px] pt-[14px]">
        {SPECIALS.map((it) => (
          <article key={it.id} className="w-[172px] shrink-0 rounded-[22px] bg-white p-[6px] shadow-[0_4px_16px_rgba(122,74,18,.1)]">
            <div className="relative h-[150px] overflow-hidden rounded-[16px]">
              <Photo id={it.id} className="" />
              {it.tag && <span className="absolute left-[8px] top-[8px] flex h-[22px] items-center gap-[4px] rounded-full px-[8px] text-[11px] font-bold" style={it.tag === "New" ? { background: "#ffe3e0", color: "#a3222b" } : { background: "#ddf7e5", color: "#0e6e36" }}><Sf n="star" size={10} />{it.tag}</span>}
              <span className="absolute bottom-[8px] left-[8px] rounded-[4px] bg-white p-[3px]"><Mark veg={!it.meat} size={14} /></span>
              <Add stage={stage} it={it} n={stage.sim.bag[it.id] ?? 0} />
            </div>
            <div className="px-[6px] pb-[8px] pt-[10px]" style={{ color: INK }}>
              <h4 className="h-[36px] text-[14.5px] font-semibold leading-[18px]">{it.name}</h4>
              <p className="pt-[3px] text-[12.5px] leading-[16px]" style={{ color: SOFT }}>{it.maker}</p>
              <p className="flex items-baseline gap-[6px] pt-[6px] text-[12.5px] leading-[20px]"><b className="text-[17px]" style={big(700, 100)}>{rupees(it.price)}</b><s style={{ color: SOFT }}>{rupees(it.was)}</s><b className="text-[#0e6e36]">{Math.floor(((it.was - it.price) * 100) / it.was)}% off</b></p>
            </div>
          </article>
        ))}
      </Scroller>
    </section>
  );
}

/** Ways into the restaurants, each a color with food on it. */
const KINDS = [
  ["Under 30 mins", "Here in\n30 mins", "dosa", 116, -14, -20, "#cdf1d8", "#0f4d28"], ["Rating 4.5+", "Rated\n4.5 & up", "pizza", 128, -26, -26, "#ffdf94", "#5b3600"],
  ["Great offers", "Great\noffers", "burger", 122, -12, -10, "#ffcfc4", "#6e1b16"], ["2× coins", "Double\ncoins", "donut", 120, -18, -12, "#c9e6fb", "#123e63"],
] as const;
function Kinds({ stage }: At) {
  return (
    <Scroller stage={stage} read={(x: CarnivalSim) => x.rows.kinds} across page="gap-[10px] px-[16px]" className="mt-[12px]">
      {KINDS.map(([pick, title, pic, w, right, bottom, paper, ink]) => (
        <Tap key={pick} stage={stage} label={pick} onTap={() => stage.sim.narrow({ picks: [pick] })} className="relative h-[158px] w-[136px] shrink-0 overflow-hidden rounded-[20px] text-left" style={{ background: paper, color: ink }}>
          <span className="absolute left-[14px] top-[13px] z-[1] whitespace-pre text-[19px] leading-[21px]" style={big(800)}>{title}</span>
          <Pic id={pic} className="absolute max-w-none drop-shadow-[0_5px_7px_rgba(0,0,0,.2)]" style={{ width: w, right, bottom }} />
        </Tap>
      ))}
    </Scroller>
  );
}

function Offer({ stage }: At) {
  return (
    <Way stage={stage} r={22} peek={340} label={`Every order brings ${SNOWBALLS} snowballs. Opens the Christmas Carnival`} className="mx-[16px] mt-[24px] block w-[370px] text-left">
      <span className="relative block h-[158px] overflow-hidden rounded-[22px] pl-[18px] pt-[18px] text-white">
        <Art n="offer" w={370} h={158} />
        <span className="relative block text-[21px] leading-[23px]" style={big(800)}>Every order brings<br />{SNOWBALLS} snowballs</span>
        <span className="relative block pt-[5px] text-[13px] font-medium leading-[17px]">Throw them for coins and treats</span>
        <span className="relative mt-[12px] inline-flex h-[32px] items-center gap-[5px] rounded-full bg-[#ffd447] px-[14px] text-[14px] font-bold" style={{ color: FOREST }}>Play<Sf n="arrow" size={13} width={3.2} /></span>
      </span>
    </Way>
  );
}

function Heart({ stage, name }: At & { name: string }) {
  const on = stage.sim.hearts.includes(name);
  return (
    <Tap stage={stage} aria-pressed={on} label={`${name}, favourite`} onTap={() => stage.sim.heart(name)} className="absolute right-0 top-0 grid size-[44px] place-items-center rounded-full">
      <span className="grid size-[32px] place-items-center rounded-full bg-black/40" style={{ color: on ? "#ff6b76" : "#fff" }}>
        <svg key={String(on)} aria-hidden viewBox="0 0 24 24" width={17} height={17} className={on ? "drop-in" : ""} fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2.4} strokeLinejoin="round"><path d="M12 20.2C5.4 15.6 3 12.3 3 8.9A4.8 4.8 0 0 1 7.8 4c1.8 0 3.3.9 4.2 2.4C12.9 4.9 14.4 4 16.2 4A4.8 4.8 0 0 1 21 8.9c0 3.4-2.4 6.7-9 11.3Z" /></svg>
      </span>
    </Tap>
  );
}
const Shade = ({ h }: { h: number }) => <i aria-hidden className="absolute inset-x-0 bottom-0 bg-[linear-gradient(transparent,rgba(0,0,0,.8))]" style={{ height: h }} />;
const narrow: CSSProperties = { fontFamily: ANEK, fontWeight: 800, fontStretch: "78%" };
const mins = (p: Place) => `${p.mins[0]}-${p.mins[1]} mins`;

function Loved({ stage }: At) {
  return (
    <Scroller stage={stage} read={(x: CarnivalSim) => x.rows.loved} across page="gap-[14px] px-[16px]" className="mt-[12px]">
      {LOVED.map((p) => (
        <article key={p.name} className="w-[268px] shrink-0">
          <div className="relative h-[168px] overflow-hidden rounded-[20px] text-white">
            <Photo id={p.pic} className="" /><Shade h={84} />
            <p className="absolute bottom-[9px] left-[14px] flex items-baseline gap-[6px]" style={narrow}><span className="text-[23px] leading-[26px]">{p.offer[0]}</span><span className="text-[15px]">{p.offer[1]}</span></p>
            <Heart stage={stage} name={p.name} />
          </div>
          <div className="flex items-center gap-[6px] pt-[10px] text-[15px] font-semibold leading-[22px]" style={{ color: INK }}><h4 className="flex-1 truncate text-[18px]" style={big(700)}>{p.name}</h4><Star />{p.rating.toFixed(1)}</div>
          <p className="truncate text-[14px] leading-[19px]" style={{ color: SOFT }}>{mins(p)} · {p.food}</p>
        </article>
      ))}
    </Scroller>
  );
}

function Picks({ stage }: At) {
  const s = stage.sim, all = Object.keys(PICKS) as Pick[];
  const chip = (title: string, on: boolean, tap: () => void, coin = false) => (
    <Tap stage={stage} aria-pressed={on} onTap={tap} className="grid h-[44px] shrink-0 place-items-center rounded-[11px]">
      <span className="flex h-[36px] items-center gap-[6px] whitespace-nowrap rounded-[11px] border px-[13px] text-[14px]" style={on ? { background: "#e8f7ee", borderColor: "#6fcf8b", color: "#0f7537", fontWeight: 600 } : { background: "#fff", borderColor: "#e1e7e3", color: "#33403a", fontWeight: 500 }}>{coin && <Coin size={16} />}{title}{on && <Sf n="close" size={12} width={3.2} />}</span>
    </Tap>
  );
  return (
    <Scroller stage={stage} read={(x: CarnivalSim) => x.rows.picks} across page="gap-[8px] px-[16px]" className="mt-[8px]">
      {s.mind && chip(s.mind, true, () => stage.sim.narrow({ mind: "" }))}
      {all.map((k) => <Fragment key={k}>{chip(k, s.picks.includes(k), () => stage.sim.narrow({ picks: s.picks.includes(k) ? s.picks.filter((x) => x !== k) : [...s.picks, k] }), k === "2× coins")}</Fragment>)}
    </Scroller>
  );
}

function Row({ stage, p }: At & { p: Place }) {
  return (
    <article className="flex items-center gap-[16px] px-[16px] py-[12px]">
      <div className="relative h-[148px] w-[126px] shrink-0 overflow-hidden rounded-[18px] text-white">
        <Photo id={p.pic} className="" /><Shade h={78} />
        <p className="absolute bottom-[8px] left-[10px] whitespace-nowrap" style={narrow}><span className="block text-[21px] leading-[21px]">{p.offer[0]}</span><span className="block text-[13px] leading-[15px] text-white/90">{p.offer[1]}</span></p>
        <Heart stage={stage} name={p.name} />
      </div>
      <div className="min-w-0 flex-1 text-[15px] leading-[21px]" style={{ color: SOFT }}>
        <h4 className="flex items-center gap-[6px] text-[19px] leading-[24px]" style={{ ...big(700), color: INK }}>{p.veg && <Mark veg size={14} />}<span className="truncate">{p.name}</span></h4>
        <p className="flex items-center gap-[5px] whitespace-nowrap font-semibold" style={{ color: INK }}><Star />{p.rating.toFixed(1)} ({p.by}) · {mins(p)}</p>
        <p className="truncate">{p.food}</p>
        <p>{p.area} · {p.km} km</p>
        {p.double && <p className="mt-[6px] inline-flex h-[23px] items-center gap-[5px] rounded-full bg-[#fff3d3] pl-[4px] pr-[9px] text-[12.5px] font-semibold text-[#7a5300]"><Coin size={15} />2× coins this week</p>}
      </div>
    </article>
  );
}

function Page({ stage, status }: At & { status: string }) {
  const s = stage.sim, { places, narrowed } = s;
  return (
    <>
      <div className="relative" style={{ height: HERO.y, background: LEAF }}><Masthead stage={stage} /></div>
      <Banner stage={stage} status={status} />
      <div className="relative flex flex-col bg-white" style={{ minHeight: HIGH - BAR }}>
        {!narrowed && (
          <>
            <Minds stage={stage} />
            <Specials stage={stage} />
            <Head className="pt-[12px]">Find your kind of meal</Head>
            <Kinds stage={stage} />
            <Offer stage={stage} />
            <Head className="pt-[28px]">Loved in HSR Layout</Head>
            <Loved stage={stage} />
          </>
        )}
        <Head className="pt-[28px]">{narrowed ? `${places.length || "No"} restaurant${places.length === 1 ? "" : "s"}` : "Restaurants near you"}</Head>
        <Picks stage={stage} />
        {places.map((p) => <Row key={p.name} stage={stage} p={p} />)}
        {!places.length && (
          <div className="px-[24px] pb-[8px] pt-[36px] text-center">
            <Sf n="search" size={34} className="mx-auto text-[#8e8e96]" />
            <p className="pt-[12px] text-[18px] font-semibold leading-[23px]" style={{ color: INK }}>{s.words ? `No restaurants for “${s.words.trim()}”` : "Nothing matches these filters"}</p>
            <p className="pt-[4px] text-[15px] leading-[20px]" style={{ color: SOFT }}>{s.veg || s.mind || s.picks.length ? "Your filters may be hiding some. Try it without them." : "Try a dish, like biryani or plum cake."}</p>
            <Tap stage={stage} onTap={() => stage.sim.narrow({ words: "", veg: false, mind: "", picks: [] })} className="mt-[6px] h-[44px] rounded-[12px] px-[16px] text-[15px] font-semibold text-[#0f7537]">Clear all</Tap>
          </div>
        )}
        <div className="mt-[24px] flex-1 bg-[#f5f5f7] px-[22px] pb-[130px] pt-[44px]">
          <p className="text-[46px] leading-[48px] text-[#cacad0]" style={big(800)}>Stay merry,<br />eat well!</p>
          <p className="pt-[12px] text-[15px] font-medium text-[#696971]">Cooked up in Bengaluru</p>
        </div>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- at the bottom */

/** Once the banner’s gone, the carnival’s still one tap away. With something in your bag, that comes first. */
function Floating({ stage, status }: At & { status: string }) {
  const s = stage.sim, n = s.items, bag = n > 0 || s.ordered;
  return (
    <div className="pointer-events-none absolute inset-x-[14px] bottom-[34px] grid place-items-center *:col-start-1 *:row-start-1">
      <Shows when={s.past && !bag} className="pointer-events-auto">
        <Way stage={stage} r={28} peek={60} label={`Christmas Carnival. ${status}`} className="block rounded-full shadow-[0_6px_28px_rgba(29,74,44,.24)]">
          <span className="flex h-[56px] items-center gap-[10px] rounded-full border border-[#dce9e1] bg-white pl-[8px] pr-[16px] text-left">
            <span className="grid size-[40px] place-items-center rounded-full" style={{ background: LEAF }}><Ball size={26} /></span>
            <span><b className="block text-[15px] leading-[18px]" style={{ ...big(700, 100), color: FOREST }}>Christmas Carnival</b><span className="block whitespace-nowrap text-[12.5px] font-medium leading-[16px] text-[#5e6f67]">{status}</span></span>
            <Sf n="right" size={17} width={3} style={{ color: DEEP }} />
          </span>
        </Way>
      </Shows>
      <Shows when={bag} className="pointer-events-auto w-full">
        <Tap stage={stage} onTap={() => stage.sim.place()} disabled={s.ordered} className="flex h-[62px] w-full items-center gap-[12px] rounded-[16px] px-[16px] text-left text-white shadow-[0_6px_28px_rgba(18,128,60,.35)]" style={{ background: ORDER }}>
          {s.ordered && <Sf n="check" size={24} width={3} className="drop-in" />}
          <span className="flex-1">
            <b className="block text-[16px] leading-[20px] tabular-nums" style={big(700, 100)}>{s.ordered ? "Order placed" : `${n} item${n === 1 ? "" : "s"} · ${rupees(s.total)}`}</b>
            <span className="flex items-center gap-[5px] pt-[2px] text-[12.5px] font-medium leading-[16px]"><Ball size={14} />{s.ordered ? `${SNOWBALLS} snowballs are in the carnival` : `This order brings ${SNOWBALLS} snowballs`}</span>
          </span>
          {!s.ordered && <span className="flex items-center gap-[3px] text-[16px] font-bold">Place order<Sf n="right" size={16} width={3} /></span>}
        </Tap>
      </Shows>
    </div>
  );
}

export function CarnivalHome({ stage }: At) {
  const s = stage.sim, balls = `${s.balls} snowball${s.balls === 1 ? "" : "s"}`;
  const status = s.today ? `Door ${s.today.day} is open · ${balls}` : s.balls ? `${balls} to throw` : "Order to get snowballs";
  return (
    <Move stage={stage} inert={s.playing} className="absolute inset-0 overflow-clip" style={{ background: `linear-gradient(${LEAF} 50%, #f5f5f7 50%)` }} to={(x) => ({ o: x.inside.x >= 0.995 ? 0 : 1 })}>
      <Scroller stage={stage} read={(x: CarnivalSim) => x.feed} className="absolute inset-0"><Page stage={stage} status={status} /></Scroller>
      <Search stage={stage} />
      <Floating stage={stage} status={status} />
      <Move stage={stage} aria-hidden className="pointer-events-none absolute inset-0 bg-[#0d2618]" to={(x) => ({ o: 0.3 * clamp(x.inside.x, 0, 1) })} />
    </Move>
  );
}
