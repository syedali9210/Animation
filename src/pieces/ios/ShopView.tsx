"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp, mixHex, norm } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { BAG, BANNER, BAR, flight, FLOOR, FREE, HEAD, PLACES, type ShopSim, type Where } from "../shop";
import { act, IPhone, keys, mix, Move, Pic, pose, rupees, Scroller, Sf, Shows, smooth, sprung, Swap, Tap, useAlone, usePaint, useRev, WIDE } from "./kit";
import { SIGNS } from "./letters";
import { ALL, ANEK, CHEAP, CRAVINGS, dish, find, INK, RED, TABS, WORLDS, type Craving } from "./menu";
import { Banner, Coat, Rays } from "./ShopBanner";
import { Add, CheapCard, DishCard, Mark, MenuCard, now, Wordmark } from "./shopkit";
import { Embers, Slab } from "./signs";

type At = { stage: Stage<ShopSim> };

/** A color with the lights off, when it's shut. */
const dimmed = (s: ShopSim) => (color: string) => (s.open ? color : mixHex(color, "#000000", 0.62));
const fold = (s: ShopSim) => (s.words !== null ? 1 : clamp(s.scroll.x / HEAD.slack, 0, 1));

/* ------------------------------------------------------------------ header */

/** The tab you're on is a folder that runs into the page under it. */
function folder(at: number, up: number, t: number) {
  const w = WIDE / 4, top = 56 - up, low = 122 - up - 24 * t;
  // The ones at the ends run off the side of the screen.
  const l = at * w - 44 * Math.max(0, 1 - at), r = (at + 1) * w + 44 * Math.max(0, at - 2), out = 15, into = 19, k = 20.4;
  const f = (n: number) => n.toFixed(1);
  return `path("M0 ${f(low)}H${f(l - out)}C${f(l - out + k)} ${f(low)} ${f(l + into - k)} ${f(top)} ${f(l + into)} ${f(top)}H${f(r - into)}C${f(r - into + k)} ${f(top)} ${f(r + out - k)} ${f(low)} ${f(r + out)} ${f(low)}H402V300H0Z")`;
}

const HINTS = ["biryani", "momos", "filter kaapi", "pav bhaji", "gulab jamun", "cold coffee"];
/** Things people look for, one after another. */
function Hint({ stage }: At) {
  const [i, set] = useState(0);
  useFrame(stage, () => {
    const n = Math.floor(stage.sim.t / 2.4) % HINTS.length;
    if (n !== i) set(n);
  });
  return <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center gap-[4px] text-[#6a6360]">Search <Swap>{`“${HINTS[i]}”`}</Swap></span>;
}

function VegOnly({ stage }: At) {
  const on = stage.sim.veg;
  return (
    <Tap stage={stage} onTap={() => stage.sim.only(!on)} role="switch" aria-checked={on} label="Veg only" className="flex h-[44px] items-center gap-[6px] rounded-[10px]">
      <span className={`pt-px text-[14px] font-[800] ${on ? "text-[#0b8040]" : "text-[#6a6360]"}`}>VEG</span>
      <span className={`relative h-[12px] w-[34px] rounded-full transition-colors duration-200 ${on ? "bg-[#bfe5cc]" : "bg-[#e5dfdb]"}`}>
        <span className={`absolute -top-[3px] left-0 rounded-[4px] shadow-[0_1px_2px_rgba(0,0,0,.2)] transition-transform duration-300 ease-[cubic-bezier(.3,1.3,.5,1)] ${on ? "translate-x-[16px]" : ""}`}><Mark veg size={18} /></span>
      </span>
    </Tap>
  );
}

function Field({ stage }: At) {
  const s = stage.sim, alone = useAlone(), looking = s.words !== null, ref = useRef<HTMLInputElement>(null);
  return (
    <div className={`flex h-[48px] items-center pl-[16px] ${looking ? "pr-[8px]" : "pr-[16px]"}`}>
      <label className="flex h-full min-w-0 flex-1 cursor-text items-center gap-[10px] rounded-[14px] bg-white pl-[14px] pr-[12px] text-[#1c1a19]">
        <Sf n="search" size={21} width={2.8} style={{ color: RED }} />
        <span className="relative h-full min-w-0 flex-1 text-[17px] font-[430]">
          {!s.words && (looking ? <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center text-[#6a6360]">What are you craving?</span> : <Hint stage={stage} />)}
          <input
            ref={ref} value={s.words ?? ""} aria-label="Search the menu" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" tabIndex={alone ? undefined : -1}
            className="relative size-full bg-transparent pt-px outline-none"
            style={{ caretColor: RED }}
            onFocus={act(stage, () => s.words === null && s.look(""))}
            onChange={(e) => act(stage, () => s.look(e.target.value))()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.currentTarget.blur();
                act(stage, () => s.look(null))();
              }
            }}
          />
        </span>
        {s.words ? (
          <Tap stage={stage} onTap={() => { s.look(""); ref.current?.focus(); }} label="Clear" className="grid size-[32px] place-items-center rounded-full text-[#6a6360]"><Sf n="close" size={18} width={2.6} /></Tap>
        ) : (
          <>{!looking && <i aria-hidden className="h-[24px] w-px bg-[#ece6e3]" />}<VegOnly stage={stage} /></>
        )}
      </label>
      {looking && <Tap stage={stage} onTap={() => { ref.current?.blur(); s.look(null); }} className="fade-in h-full w-[74px] rounded-[12px] text-[17px] font-[630]">Cancel</Tap>}
    </div>
  );
}

function Tabs({ stage }: At) {
  const s = stage.sim;
  return (
    <div className="flex">
      {TABS.map((world, i) => {
        const on = s.world === world;
        return (
          <Tap key={world} stage={stage} onTap={() => stage.sim.pick(world)} aria-current={on || undefined} className="flex h-[66px] w-[100.5px] flex-col items-center rounded-[14px] pt-[4px]">
            <span className="grid h-[42px] place-items-center">
              <Move stage={stage} className="origin-bottom" to={(x) => {
                const u = motion.reduced || x.hopped[i] < 0 ? 0 : keys(x.t - x.hopped[i], 0, [[0.09, -0.6], [0.16, 1], [0.44, 0]]), k = mix(1, 1.06, clamp(1 - Math.abs(x.tab.x - i), 0, 1)) * (x.world === world ? 1 : 0.9);
                return { y: -9 * u, sx: k * (1 - 0.1 * u), sy: k * (1 + 0.12 * u), o: x.world === world ? 1 : 0.9 };
              }}>
                <Pic id={WORLDS[world].picture} soon className="h-[40px] w-[46px] object-contain drop-shadow-[0_3px_3px_rgba(0,0,0,.3)]" />
              </Move>
            </span>
            <span className={`h-[18px] text-[14.5px] leading-[18px] ${on ? "font-[720]" : "font-[530] opacity-85"}`}>{WORLDS[world].name}</span>
          </Tap>
        );
      })}
    </div>
  );
}

function Header({ stage }: At) {
  const s = stage.sim, dim = dimmed(s), now = WORLDS[s.world], was = WORLDS[s.was], turning = s.was !== s.world;
  const all = useRef<HTMLDivElement>(null), bg = useRef<HTMLDivElement>(null), shape = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null), where = useRef<HTMLDivElement>(null), field = useRef<HTMLDivElement>(null);
  const last = useRef("");
  usePaint(stage, () => {
    const { sim } = stage, t = fold(sim), up = HEAD.slack * t, path = folder(sim.tab.x, up, t);
    if (path === last.current) return;
    last.current = path;
    all.current!.style.height = `${HEAD.tall - up}px`;
    bg.current!.style.boxShadow = t ? `0 3px 20px rgba(0,0,0,${(0.2 * t).toFixed(3)})` : "";
    shape.current!.style.clipPath = path;
    pose(tabs.current, { y: 56 - up, o: 1 - t * 2 });
    pose(where.current, { y: 127 - up, o: 1 - t * 1.8 });
    pose(field.current, { y: 178 - up });
  });
  const fill = (color: string) => <div className="absolute inset-0" style={{ background: dim(color) }} />;
  return (
    <div ref={all} className="pointer-events-none absolute inset-x-0 top-0 z-20" style={{ color: s.open ? now.ink : "#fff" }}>
      <div ref={bg} className="pointer-events-auto absolute inset-0 overflow-clip">
        {fill(was.deep)}
        {turning && <Coat key={`${s.world} deep`} stage={stage} y={() => 0}>{fill(now.deep)}</Coat>}
        <div ref={shape} className="absolute inset-0">
          {fill(was.body)}
          {turning && <Coat key={`${s.world} body`} stage={stage} y={() => 0}>{fill(now.body)}</Coat>}
        </div>
      </div>
      <div ref={tabs} className="pointer-events-auto absolute inset-x-0 top-0"><Tabs stage={stage} /></div>
      <div ref={where} className="pointer-events-auto absolute inset-x-0 top-0 flex h-[48px] items-center pl-[18px] pr-[16px]">
        <Tap stage={stage} onTap={() => s.choose(!s.choosing)} aria-expanded={s.choosing} aria-haspopup="menu" label={`${s.promise}. ${PLACES[s.place].name}, ${PLACES[s.place].line}. Change the address`} className="min-w-0 flex-1 origin-left rounded-[12px] text-left">
          <span className="block text-[25px] font-[800] leading-[26px] tabular-nums"><Swap>{s.promise}</Swap></span>
          <span className="flex items-center gap-[5px] text-[15.5px] leading-[18px]"><b className="font-[720]">{PLACES[s.place].name}</b><span className="truncate font-[430]">{PLACES[s.place].line}</span><Sf n="down" size={13} width={3.4} /></span>
        </Tap>
        <Wordmark w={84} color="currentColor" />
      </div>
      <div ref={field} className="pointer-events-auto absolute inset-x-0 top-0"><Field stage={stage} /></div>
    </div>
  );
}

/** Where it's going. */
function Places({ stage }: At) {
  const s = stage.sim;
  return (
    <>
      {s.choosing && <button type="button" data-sound="none" tabIndex={-1} aria-label="Close" onClick={act(stage, () => s.choose(false))} className="absolute inset-0 z-30" />}
      <Shows when={s.choosing} role="menu" aria-label="Deliver to" className="absolute left-[14px] top-[180px] z-30 w-[262px] origin-top-left rounded-[20px] bg-white p-[6px] shadow-[0_12px_40px_rgba(28,12,8,.28),0_0_0_.5px_rgba(0,0,0,.08)]">
        {(Object.keys(PLACES) as Where[]).map((id) => (
          <Tap key={id} stage={stage} onTap={() => s.send(id)} role="menuitemradio" aria-checked={s.place === id} className="flex h-[56px] w-full items-center gap-[12px] rounded-[14px] px-[12px] text-left hover:bg-[#f6f3f1]">
            <Sf n={PLACES[id].icon} size={21} className="text-[#6a6360]" />
            <span className="min-w-0 flex-1"><b className="block text-[16.5px] font-[720] leading-[18px]">{PLACES[id].name}</b><span className="block truncate text-[14.5px] font-[430] leading-[17px] text-[#6a6360]">{PLACES[id].line}</span></span>
            {s.place === id && <Sf n="check" size={18} width={3} className="text-[#d61d15]" />}
          </Tap>
        ))}
      </Shows>
    </>
  );
}

/* -------------------------------------------------------------------- feed */

const Title = ({ title, line }: { title: string; line: string }) => (
  <header className="px-[20px]">
    <h3 className="text-[23px] font-[720] leading-[25px]">{title}</h3>
    <p className="text-[15.5px] font-[530] leading-[17px] text-[#d61d15]">{line}</p>
  </header>
);

function Notice({ stage }: At) {
  const s = stage.sim;
  const says = !s.online ? ["nowifi", "No internet", "This menu is from 9:16 am, so prices may be off"] as const
    : s.raining ? ["rain", "Riding slowly in the rain", "The ₹15 rain fee goes to your rider"] as const
    : !s.open ? ["moon", "Order now for the morning", "Yours goes out first, at 6:09 am"] as const : null;
  if (!says) return null;
  return (
    <div role="status" className="fade-in mx-[16px] flex items-center gap-[12px] rounded-[16px] bg-[#fff6e3] px-[14px] py-[10px]">
      <Sf n={says[0]} size={23} className="text-[#a85b00]" />
      <p className="min-w-0 flex-1 text-[15px] font-[430] leading-[17px] text-[#6a6360]"><b className="block text-[16.5px] font-[720] leading-[18px] text-[#1c1a19]">{says[1]}</b>{says[2]}</p>
      {!s.online && (
        <Tap stage={stage} onTap={() => s.retry()} disabled={s.connecting} className="grid h-[44px] min-w-[76px] place-items-center rounded-[10px] text-[16px] font-[720] text-[#d61d15]">
          {s.connecting ? <i role="img" aria-label="Trying again" className="size-[20px] animate-spin rounded-full border-[2.5px] border-[#d61d15]/25 border-t-[#d61d15]" /> : "Try again"}
        </Tap>
      )}
    </div>
  );
}

function Cravings({ stage, jump }: At & { jump: (c: Craving) => void }) {
  return (
    <Scroller stage={stage} read={(s: ShopSim) => s.row("cravings")} across className="-mb-[14px]" page="px-[10px]">
      <div className="grid grid-flow-col grid-rows-[106px_106px] gap-[2px]">
        {(Object.keys(CRAVINGS) as Craving[]).map((id, i) => (
          <Move key={id} stage={stage} to={(s) => {
            const p = sprung(s.here - 0.25 - Math.floor(i / 2) * 0.05 - (i % 2) * 0.04, 0.42, 0.64);
            return { s: mix(0.4, 1, p), o: p * 2 };
          }}>
            <Tap stage={stage} onTap={() => jump(id)} className="flex h-[106px] w-[84px] flex-col items-center gap-[5px] rounded-[16px]">
              <Pic id={CRAVINGS[id][1]} soon className="h-[66px] w-[76px] object-contain drop-shadow-[0_5px_4px_rgba(0,0,0,.18)]" />
              <span className="text-[15px] font-[530] leading-[15px]">{CRAVINGS[id][0]}</span>
            </Tap>
          </Move>
        ))}
      </div>
    </Scroller>
  );
}

function Row({ stage, id, title, line, dishes }: At & { id: string; title: string; line: string; dishes: string[] }) {
  if (!dishes.length) return null;
  return (
    <section className="grid grid-cols-1 gap-[12px]">
      <Title title={title} line={line} />
      <Scroller stage={stage} read={(s: ShopSim) => s.row(id)} across page="gap-[12px] px-[20px]">{dishes.map((d) => <DishCard key={d} {...now(stage, d)} />)}</Scroller>
    </section>
  );
}

/** Cheap things on strings. The tags swing as you push past them. */
function Cheap({ stage, dishes }: At & { dishes: string[] }) {
  const tags = useRef(new Set<HTMLElement>());
  const [lean] = useState(() => (el: HTMLElement | null) => {
    if (!el) return;
    tags.current.add(el);
    return () => void tags.current.delete(el);
  });
  usePaint(stage, () => {
    const t = `rotate(${(motion.reduced ? 0 : stage.sim.lean.x).toFixed(2)}deg)`;
    for (const el of tags.current) if (el.style.transform !== t) el.style.transform = t;
  });
  return (
    <section className="relative overflow-clip bg-[#ffdb57] pb-[24px] pt-[18px]">
      <div className="pointer-events-none absolute inset-0"><Rays stage={stage} color="#ffe486" x={90} y={40} still /></div>
      <h3 className="sr-only">Under ₹100</h3>
      <div className="relative -ml-[8px]" style={{ height: SIGNS.under.h + 36 }}><Slab stage={stage} sign={SIGNS.under} time={() => 2} look={{ faces: [RED], edge: "#ffffff", near: "#8f0f0b", far: "#6e0a07", drop: 160, depth: 0.09 }} className="left-0 top-0" /></div>
      <Scroller stage={stage} read={(s: ShopSim) => s.row("cheap")} across className="relative" page="gap-[10px] px-[20px]">{dishes.map((d) => <CheapCard key={d} {...now(stage, d)} lean={lean} />)}</Scroller>
    </section>
  );
}

/** A pizza that turns as you scroll past it, with the fire still under it. */
function Pizza({ stage }: At) {
  const box = useRef<HTMLElement>(null), pie = useRef<HTMLDivElement>(null), top = useRef(1200), d = dish("pizza");
  useLayoutEffect(() => {
    top.current = box.current!.offsetTop;
  });
  const y = (s: ShopSim) => top.current - s.scroll.x;
  usePaint(stage, () => pose(pie.current, { r: motion.reduced ? -12 : (y(stage.sim) + 134) * 0.42 }));
  return (
    <section ref={box} aria-label="90 second pizza" className="relative mx-[16px] h-[252px] overflow-clip rounded-[24px] bg-[#17100d] text-white">
      <div className="absolute -bottom-[200px] -right-[190px] h-[440px] w-[520px] bg-[radial-gradient(closest-side,#ff6a1fa6,#ff6a1f4d_55%,transparent)]" />
      <Embers stage={stage} w={370} h={252} on={(s: ShopSim) => y(s) > -252 && y(s) < 874} />
      <div className="absolute -right-[112px] -top-[-3px] size-[262px]"><div ref={pie} className="size-full"><Pic id="pizza" className="size-full object-contain drop-shadow-[0_0_14px_rgba(0,0,0,.6)]" /></div></div>
      <Slab stage={stage} sign={SIGNS.pizza} time={() => 2} look={{ faces: ["#ffffff", "#ffd42a"], edge: "#17100d", near: "#c2300c", far: "#5a1404", drop: 180, depth: 0.1 }} style={{ left: -8, top: 0 }} />
      <div className="absolute bottom-[20px] left-[20px]">
        <p className="pb-[12px] text-[16px] font-[530] leading-[17px] text-white/90">That’s all a wood fire<br />needs for a Margherita</p>
        <div className="flex items-center gap-[12px]">
          <Add now={now(stage, "pizza")} from={() => pie.current!} />
          <p className="flex items-baseline gap-[5px] text-[21px] font-[800] tabular-nums">{rupees(d.price)}<s className="text-[16px] font-[430] text-white/75">{rupees(d.was!)}</s></p>
        </div>
      </div>
    </section>
  );
}

function Whole({ stage, shown, at }: At & { shown: (ids: string[]) => string[]; at: RefObject<HTMLElement | null> }) {
  const s = stage.sim, list = shown(ALL.filter((d) => !s.craving || d.craving === s.craving).map((d) => d.id));
  const chip = (name: string, craving: Craving | null) => (
    <Tap key={name} stage={stage} onTap={() => s.hunt(craving)} aria-pressed={s.craving === craving} className="h-[44px]">
      <span className={`grid h-[36px] place-items-center whitespace-nowrap rounded-full px-[14px] text-[16px] transition-colors duration-200 ${s.craving === craving ? "bg-[#1c1a19] font-[720] text-white" : "font-[530] shadow-[inset_0_0_0_1px_#e2dad6]"}`}>{name}</span>
    </Tap>
  );
  return (
    <section ref={at} className="grid grid-cols-1 gap-[14px]">
      <Title title={s.craving ? CRAVINGS[s.craving][0] : "The whole menu"} line={s.craving ? `${list.length} ${list.length === 1 ? "dish" : "dishes"}` : `All ${list.length} things we cook`} />
      <Scroller stage={stage} read={(x: ShopSim) => x.row("chips")} across page="gap-[8px] px-[20px]">{chip("Everything", null)}{(Object.keys(CRAVINGS) as Craving[]).map((c) => chip(CRAVINGS[c][0], c))}</Scroller>
      {list.length ? <div className="grid grid-cols-[174px_174px] gap-x-[14px] gap-y-[22px] px-[20px]">{list.map((d) => <MenuCard key={d} {...now(stage, d)} />)}</div> : <p className="py-[40px] text-center text-[17px] font-[530] text-[#6a6360]">Nothing here is vegetarian</p>}
    </section>
  );
}

function Feed({ stage }: At) {
  const s = stage.sim, menu = useRef<HTMLElement>(null);
  const shown = (ids: readonly string[]) => ids.filter((id) => !s.veg || dish(id).veg);
  const jump = (c: Craving) => {
    s.hunt(c);
    s.scroll.glide(menu.current!.offsetTop - HEAD.short - 20);
  };
  return (
    <Move key={s.world} stage={stage} to={(x) => ({ o: x.was === x.world ? 1 : norm(x.here, 0.2, 0.44) })}>
      <div className="grid grid-cols-1 gap-[30px] pb-[150px] pt-[10px]">
        <div className="grid grid-cols-1 gap-[18px]">
          <Notice stage={stage} />
          {s.world === "all" && <Cravings stage={stage} jump={jump} />}
        </div>
        {WORLDS[s.world].shelves.map((shelf, i) => (
          <div key={shelf.title} className="contents">
            <Row stage={stage} id={`${s.world} ${i}`} {...shelf} dishes={shown(shelf.dishes)} />
            {s.world === "all" && i === 0 && <><Cheap stage={stage} dishes={shown(CHEAP)} /><Pizza stage={stage} /></>}
          </div>
        ))}
        <Whole stage={stage} shown={shown} at={menu} />
        <footer className="flex flex-col items-center gap-[10px] pt-[6px]">
          <Wordmark w={168} color="#ece6e3" />
          <p className="text-[15px] font-[530] text-[#6a6360]">Cooked in Ulsoor, 3 km from your door</p>
        </footer>
      </div>
    </Move>
  );
}

/* ----------------------------------------------------- looking, and too far */

const WANTED: [string, string][] = [["Biryani", "kadhai"], ["Chai", "chai"], ["Momos", "dimsum"], ["Dessert", "sundae"], ["Breakfast", "dosa"]];
function Results({ stage }: At) {
  const s = stage.sim, words = (s.words ?? "").trim(), found = words ? find(words, s.veg) : [];
  const onlyVeg = s.veg && find(words, false).length > 0;
  return (
    <div className="fade-in absolute inset-x-0 bottom-0 z-10 bg-white" style={{ top: HEAD.short }}>
      <Scroller stage={stage} read={(x: ShopSim) => x.row("found")} className="h-full">
        {!words ? (
          <div className="p-[20px]">
            <h3 className="pb-[8px] text-[21px] font-[720]">People near you want</h3>
            {WANTED.map(([word, picture]) => (
              <Tap key={word} stage={stage} onTap={() => s.look(word)} className="flex h-[56px] w-full items-center gap-[14px] rounded-[14px] text-left">
                <Pic id={picture} soon className="size-[40px] object-contain" />
                <span className="flex-1 text-[18px] font-[530]">{word}</span>
                <Sf n="corner" size={17} width={2.4} className="rotate-[-90deg] text-[#6a6360]" />
              </Tap>
            ))}
          </div>
        ) : found.length ? (
          <div className="grid grid-cols-[174px_174px] gap-x-[14px] gap-y-[22px] p-[20px] pb-[150px]">{found.map((d) => <MenuCard key={d.id} {...now(stage, d.id)} />)}</div>
        ) : (
          <div role="status" className="px-[20px] pt-[90px] text-center">
            <h3 className="text-[22px] font-[720]">No “{words}” on the menu</h3>
            <p className="text-[16.5px] font-[430] text-[#6a6360]">{onlyVeg ? "You’re only seeing veg dishes" : "Try a shorter word, or the Hindi one"}</p>
            <Tap stage={stage} onTap={() => (onlyVeg ? s.only(false) : s.look(""))} className="mt-[4px] h-[44px] rounded-[12px] px-[14px] text-[17px] font-[720] text-[#d61d15]">{onlyVeg ? "Show everything" : "Clear search"}</Tap>
          </div>
        )}
      </Scroller>
    </div>
  );
}

function TooFar({ stage }: At) {
  const s = stage.sim;
  return (
    <div className="fade-in absolute inset-x-0 bottom-0 z-10 bg-white text-center" style={{ top: HEAD.tall }}>
      <div aria-hidden className="flex items-center justify-center pt-[48px]">
        {["dosa", "biryani", "gulab"].map((id, i) => (
          <Move key={id} stage={stage} to={(x) => {
            const p = sprung(x.t - 0.15 - i * 0.08, 0.42, 0.64);
            return { s: mix(0.4, 1, p), o: p };
          }} className={i === 1 ? "relative z-10 -mx-[26px]" : ""}><Pic id={id} soon className={`opacity-80 drop-shadow-[0_8px_8px_rgba(0,0,0,.2)] saturate-[.15] ${i === 1 ? "w-[168px]" : "w-[124px]"}`} /></Move>
        ))}
      </div>
      <h3 className="px-[36px] pt-[26px] text-[28px] font-[800] leading-[30px]">Mysuru’s 145 km away</h3>
      <p className="px-[36px] pb-[30px] pt-[4px] text-[17px] font-[430] leading-[20px] text-[#6a6360]">The food would be cold by Mandya. For now we only ride around Bengaluru.</p>
      <div className="grid gap-[10px] px-[20px]">
        <Tap stage={stage} onTap={() => s.send("home")} className="h-[54px] rounded-[17px] bg-[#e3231a] text-[19px] font-[720] text-white">Send it home instead</Tap>
        <Tap stage={stage} onTap={() => s.tell()} aria-pressed={s.asked} className="flex h-[54px] items-center justify-center gap-[8px] rounded-[17px] bg-[#f6f3f1] text-[19px] font-[720]"><Sf n={s.asked ? "bellOn" : "bell"} size={22} width={2.4} /><Swap>{s.asked ? "We’ll tell you" : "Tell me when you’re in Mysuru"}</Swap></Tap>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- the bag */

/** A paper bag with a pinked edge, or a bar. Measured from the middle of its bottom edge. */
function paper(w: number, h: number, open: number, dx = 0, dy = 0) {
  const o = clamp(open, 0, 1), r = mix(22, 14, o), top = mix(22, 0, smooth(o * 1.4)), zig = 7 * o, taper = 5 * o;
  const f = (n: number) => n.toFixed(2), x0 = -w / 2 + dx, x1 = w / 2 + dx, y0 = -h + dy, y1 = dy, tl = x0 + taper, tr = x1 - taper, a = tl + top, step = (tr - top - a) / 9;
  let d = `M${f(tl)} ${f(y0 + top + zig / 2)}Q${f(tl)} ${f(y0 + zig / 2)} ${f(a)} ${f(y0 + zig / 2)}`;
  for (let i = 0; i < 9; i++) d += `L${f(a + step * (i + 0.5))} ${f(y0 - zig / 2)}L${f(a + step * (i + 1))} ${f(y0 + zig / 2)}`;
  return `${d}Q${f(tr)} ${f(y0 + zig / 2)} ${f(tr)} ${f(y0 + top + zig / 2)}L${f(x1)} ${f(y1 - r)}Q${f(x1)} ${f(y1)} ${f(x1 - r)} ${f(y1)}H${f(x0 + r)}Q${f(x0)} ${f(y1)} ${f(x0)} ${f(y1 - r)}Z`;
}
/** How big it is just now, and how open. */
const shape = (s: ShopSim) => ({ w: mix(BAG.w, BAR.w, s.bar.x), h: mix(BAG.h, BAR.h, s.bar.x), open: 1 - s.bar.x });
/** Both halves of it move as one. Something landing in it gives it a shove. */
function bagPose(s: ShopSim) {
  const t = s.t - s.landed, b = clamp(s.bar.x, 0, 1), still = motion.reduced || s.landed < 0;
  const drop = still ? 0 : keys(t, 0, [[0.1, 15], [0.42, 0]]) * mix(1, 0.5, b);
  const x = still ? 0 : keys(t, 0, [[0.1, 0.11], [0.14, -0.05], [0.4, 0]]) * mix(1, 0.14, b), y = still ? 0 : keys(t, 0, [[0.1, -0.13], [0.14, 0.07], [0.4, 0]]) * mix(1, 0.5, b);
  return { y: 240 * (1 - s.up.x) + drop, sx: 1 + x, sy: 1 + y };
}

const FOOT = "pointer-events-none absolute left-[201px] z-20 origin-[0_0]";

function BagBack({ stage }: At) {
  const el = useRef<HTMLDivElement>(null), d = useRef<SVGPathElement>(null), last = useRef("");
  usePaint(stage, () => {
    const s = stage.sim, { w, h, open } = shape(s);
    pose(el.current, { ...bagPose(s), o: clamp(open * 3, 0, 1) });
    const path = paper(w - 8, h + 13 * clamp(open, 0, 1), open);
    if (path !== last.current) d.current!.setAttribute("d", (last.current = path));
  });
  return (
    <div ref={el} className={FOOT} style={{ top: FLOOR }}>
      <svg aria-hidden width={1} height={1} className="absolute overflow-visible"><path ref={d} fill="#6f0d09" /></svg>
    </div>
  );
}

function BagFront({ stage }: At) {
  const s = stage.sim, alone = useAlone();
  const el = useRef<HTMLDivElement>(null), clip = useRef<HTMLDivElement>(null), folds = useRef<HTMLDivElement>(null), name = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null);
  const last = useRef("");
  usePaint(stage, () => {
    const { sim } = stage, { w, h, open } = shape(sim);
    pose(el.current, bagPose(sim));
    pose(words.current, { y: 8 * (1 - norm(sim.bar.x, 0.5, 0.95)), o: sim.form === "bar" ? norm(sim.bar.x, 0.5, 0.95) : 0 });
    const path = paper(w, h, open, 260, 160);
    if (path === last.current) return;
    last.current = path;
    clip.current!.style.clipPath = `path("${path}")`;
    pose(name.current, { y: 10 * open - h / 2 + BAG.h / 2, o: norm(open, 0.55, 0.9) });
    pose(folds.current, { sx: w / BAG.w, o: norm(open, 0.3, 0.8) });
  });
  const many = s.landedMany, more = FREE - s.landedItems, free = more <= 0;
  return (
    <div ref={el} className={FOOT} style={{ top: FLOOR }}>
      <div className="absolute left-[-260px] top-[-160px] h-[170px] w-[520px] drop-shadow-[0_8px_14px_rgba(58,8,6,.28)]">
        <div ref={clip} className="size-full bg-[#e3231a]">
          <div ref={folds} className="absolute bottom-[10px] left-[199px] h-[118px] w-[122px] bg-[linear-gradient(90deg,rgba(0,0,0,.22),transparent_15%,transparent_85%,rgba(0,0,0,.22))]" />
          <div ref={name} className="absolute left-[216px] top-[92px]"><Wordmark w={88} color="#fff" /></div>
          <div ref={words} className="absolute bottom-[10px] left-[71px] h-[68px] w-[378px]" style={{ opacity: 0 }}>
            <button
              type="button" data-sound="none" disabled={s.form !== "bar"} tabIndex={s.form === "bar" && alone ? undefined : -1} onClick={act(stage, () => s.checkout())}
              aria-label={`Your bag, ${many} ${many === 1 ? "item" : "items"}, ${rupees(s.due)}. ${free ? "Delivery’s free now" : `${rupees(more)} more for free delivery`}`}
              className="piece-focus pointer-events-auto flex size-full items-center gap-[12px] rounded-[22px] pl-[20px] pr-[14px] text-left tabular-nums text-white outline-white! outline-offset-[-5px]!"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-[5px] pb-[5px] text-[16px] font-[630] leading-[17px]">{free && <Sf n="sealed" size={18} className="swap-in text-[#ffd42a]" />}<Swap>{free ? "Delivery’s free now" : `${rupees(more)} more for free delivery`}</Swap></span>
                <Progress stage={stage} />
              </span>
              <span className="text-right">
                <span className="block text-[19px] font-[800] leading-[20px]"><Swap>{rupees(s.due)}</Swap></span>
                <span className="block text-[13px] font-[530] leading-[15px]"><Swap>{`${many} ${many === 1 ? "item" : "items"}`}</Swap></span>
              </span>
              <span className="grid size-[46px] place-items-center overflow-clip rounded-full bg-white">{s.top && <span key={s.top} className="drop-in grid size-full place-items-center p-[5px]"><Pic id={s.top} soon className="max-h-full max-w-full" /></span>}</span>
              <Sf n="right" size={17} width={3.4} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Progress({ stage }: At) {
  const bar = useRef<HTMLElement>(null), dot = useRef<HTMLElement>(null);
  usePaint(stage, () => {
    const p = clamp(stage.sim.full.x, 0, 1);
    bar.current!.style.width = `max(6px, ${(p * 100).toFixed(1)}%)`;
    dot.current!.style.opacity = p < 0.995 ? "1" : "0";
  });
  return <span aria-hidden className="block h-[5px] rounded-full bg-black/25"><i ref={bar} className="relative block h-full rounded-full bg-[#ffd42a]"><i ref={dot} className="absolute -right-[3px] -top-[2px] size-[9px] rounded-full bg-white shadow-[0_0_8px_#ffd42a]" /></i></span>;
}

function Tosses({ stage }: At) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {stage.sim.tosses.map((toss) => (
        <Move key={toss.key} stage={stage} className="absolute left-0 top-0 grid size-[120px] place-items-center" to={() => {
          const f = flight(toss, stage.values.arc ?? 60);
          return { x: f.x - 60, y: f.y - 60, s: f.size / 120, r: f.turn, o: f.seen };
        }}><Pic id={toss.id} soon className="max-h-full max-w-full drop-shadow-[0_10px_8px_rgba(0,0,0,.22)]" /></Move>
      ))}
    </div>
  );
}

/** A coupon you haven't used yet, along the bottom. */
function Strip({ stage }: At) {
  const s = stage.sim, on = s.coupon;
  return (
    <Move stage={stage} to={(x) => ({ y: 130 * (1 - x.strip.x), o: x.strip.x < 0.02 ? 0 : 1 })} className="absolute inset-x-0 bottom-0 z-20">
      <Tap stage={stage} onTap={() => s.use()} disabled={on} className={`flex w-full origin-bottom items-center gap-[12px] rounded-t-[22px] px-[20px] pb-[30px] pt-[12px] text-left shadow-[0_-3px_14px_rgba(0,0,0,.08)] transition-[background-color,transform] duration-200 active:scale-100! ${on ? "bg-[#e7f5ec]" : "bg-[#fff1ed]"}`}>
        {on ? <Sf n="sealed" size={32} className="swap-in -mx-px text-[#0b8040]" /> : <span className="relative grid size-[30px] place-items-center text-[#e3231a]"><Sf n="seal" size={34} className="absolute" /><b className="relative text-[15px] font-[800] text-white">%</b></span>}
        <span>
          <b className={`block text-[17.5px] font-[720] leading-[19px] ${on ? "text-[#0b8040]" : "text-[#d61d15]"}`}><Swap>{on ? "50% off is on" : "50% off, up to ₹100"}</Swap></b>
          <span className="block text-[15px] font-[530] leading-[17px] text-[#6a6360]">{on ? "Add something to see it come off" : "Tap to use CHASKA50"}</span>
        </span>
      </Tap>
    </Move>
  );
}

/* --------------------------------------------------------------- the screen */

export default function ShopView({ stage }: At) {
  const s = useRev(stage);
  // The cut of the typeface on the site leaves its joined letters out.
  const style: CSSProperties = { fontFamily: ANEK, color: INK, fontVariantLigatures: "none" };
  return (
    <IPhone stage={stage} time={() => (stage.sim.open ? "9:41" : "4:52")} dark={() => [!stage.sim.open || WORLDS[stage.sim.world].dark, false]}>
      <div className="absolute inset-0 select-none bg-white" style={style}>
        <div className="absolute inset-0" inert={s.words !== null || !s.reaches}>
          <Scroller stage={stage} read={(x: ShopSim) => x.scroll} className="absolute inset-0" page="relative">
            <div style={{ height: HEAD.tall }} />
            <Banner stage={stage} dim={dimmed(s)} />
            <Feed stage={stage} />
          </Scroller>
        </div>
        {s.words !== null && <Results stage={stage} />}
        {!s.reaches && <TooFar stage={stage} />}
        <Header stage={stage} />
        {s.reaches && <><Strip stage={stage} /><BagBack stage={stage} /><Tosses stage={stage} /><BagFront stage={stage} /></>}
        <Places stage={stage} />
      </div>
    </IPhone>
  );
}
