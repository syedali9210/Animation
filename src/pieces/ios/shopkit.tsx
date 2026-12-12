"use client";
import { memo, useRef, type ReactNode } from "react";
import type { Stage } from "@/engine/stage";
import { MOST, type ShopSim } from "../shop";
import { dish, GREEN } from "./menu";
import { Pic, placed, rupees, Sf, Swap, Tap } from "./kit";
import { WORDMARK } from "./letters";

/* The bits the shop's made of: a price, a photo, and a button that opens into a stepper. */

export function Wordmark({ w, color }: { w: number; color: string }) {
  return <svg aria-hidden viewBox={`0 0 ${WORDMARK.w} ${WORDMARK.h}`} width={w} height={(w * WORDMARK.h) / WORDMARK.w} fill={color}><path d={WORDMARK.d} /></svg>;
}

/** The green dot or the red triangle on everything you can eat in India. */
export function Mark({ veg, size = 15 }: { veg: boolean; size?: number }) {
  const ink = veg ? "#118a43" : "#b0281e";
  return (
    <span role="img" aria-label={veg ? "Vegetarian" : "Not vegetarian"} className="grid shrink-0 place-items-center bg-white" style={{ width: size, height: size, borderRadius: size * 0.22, boxShadow: `inset 0 0 0 ${size * 0.11}px ${ink}` }}>
      {veg ? <i className="rounded-full" style={{ width: size * 0.48, height: size * 0.48, background: ink }} /> : <svg aria-hidden viewBox="0 0 10 9" width={size * 0.5} height={size * 0.44} fill={ink}><path d="M5 0l5 9H0Z" /></svg>}
    </span>
  );
}

/** What a dish looks like just now. Nothing but plain values, so the ones that haven't changed aren't drawn again. */
export interface Now { stage: Stage<ShopSim>; id: string; n: number; has: boolean; price: number; was?: number; waiting: boolean; refused: number }
export function now(stage: Stage<ShopSim>, id: string): Now {
  const { sim } = stage;
  return { stage, id, n: sim.count(id), has: sim.has(id), price: sim.price(id), was: sim.old(id), waiting: sim.waiting.includes(id), refused: sim.refused.id === id ? sim.refused.at : 0 };
}

/** Add, which opens into a stepper once there's one in the bag. */
export function Add({ now: { stage, id, n, has, waiting, refused }, from }: { now: Now; from: () => Element }) {
  const { name } = dish(id), add = () => stage.sim.add(id, placed(from()));
  if (!has) return (
    <Tap stage={stage} onTap={() => stage.sim.wait(id)} label={waiting ? `Stop waiting for ${name}` : `Tell me when ${name} is back`} className="relative grid h-[34px] w-[36px] place-items-center rounded-[11px] border border-[#ece6e3] bg-[#fff7f5] text-[#1c1a19] before:absolute before:-inset-[6px]">
      <Sf n={waiting ? "bellOn" : "bell"} size={18} width={2.2} />
    </Tap>
  );
  return (
    <span key={refused} className={`${refused ? "shake" : ""} relative block h-[34px] overflow-hidden rounded-[11px] border transition-[width,background-color,border-color] duration-300 ease-[cubic-bezier(.3,1.3,.5,1)] motion-reduce:transition-none ${n ? "w-[92px] border-transparent bg-[#e3231a]" : "w-[62px] border-[#d61d15]/75 bg-[#fff7f5]"}`}>
      {n ? (
        <span className="fade-in absolute inset-y-0 right-0 flex w-[91px] items-center text-white">
          <Tap stage={stage} onTap={() => stage.sim.less(id)} label={`One less ${name}`} className="grid h-full w-[37px] place-items-center"><Sf n="minus" size={17} width={3} /></Tap>
          <span aria-label={`${n} in your bag`} className="flex-1 text-center text-[17px] font-[720] tabular-nums"><Swap>{n}</Swap></span>
          <Tap stage={stage} onTap={add} label={`One more ${name}`} className={`grid h-full w-[37px] place-items-center ${n >= MOST ? "opacity-50" : ""}`}><Sf n="plus" size={17} width={3} /></Tap>
        </span>
      ) : (
        <Tap stage={stage} onTap={add} label={`Add ${name}, ${rupees(stage.sim.price(id))}`} className="fade-in absolute inset-y-0 right-0 w-[60px] pt-px text-center text-[17px] font-[800] text-[#d61d15]">Add</Tap>
      )}
    </span>
  );
}

export function Price({ price, was, size = 18 }: { price: number; was?: number; size?: number }) {
  return (
    <p className="flex items-baseline gap-[5px] font-[720] tabular-nums text-[#1c1a19]" style={{ fontSize: size }}>
      <Swap>{rupees(price)}</Swap>
      {was && <s className="font-[430] text-[#6a6360]" style={{ fontSize: size - 3 }}>{rupees(was)}</s>}
    </p>
  );
}

function Photo({ now: it, w, h }: { now: Now; w: number; h: number }) {
  const ref = useRef<HTMLDivElement>(null), d = dish(it.id);
  const tag = (words: ReactNode, ink: string) => <span className={`absolute left-[8px] top-[8px] flex h-[20px] items-center gap-[3px] rounded-full bg-white/95 px-[8px] text-[12.5px] font-[720] ${ink}`}>{words}</span>;
  return (
    <div ref={ref} className="relative rounded-[16px] bg-[#f6f3f1]" style={{ width: w, height: h }}>
      <div className={`size-full overflow-hidden rounded-[16px] ${it.has ? "" : "opacity-60 grayscale"}`}><Pic id={`${it.id}-photo`} className="size-full object-cover" /></div>
      {!it.has ? tag("Back at 11:30", "text-[#1c1a19]") : d.loved && tag(<><Sf n="star" size={10} />Bestseller</>, "text-[#d61d15]")}
      <span className="absolute bottom-[9px] left-[9px]"><Mark veg={d.veg} size={16} /></span>
      <span className="absolute bottom-[7px] right-[7px]"><Add now={it} from={() => ref.current!} /></span>
    </div>
  );
}
const note = (it: Now) => (it.n >= MOST ? `${MOST} is the most` : dish(it.id).note);

/** A dish on a shelf that goes sideways. */
export const DishCard = memo(function DishCard(it: Now) {
  return (
    <article className="w-[136px] shrink-0">
      <Photo now={it} w={136} h={140} />
      <h4 className="truncate pt-[8px] text-[16.5px] font-[630]">{dish(it.id).name}</h4>
      <p className="truncate pb-px text-[14px] font-[430] text-[#6a6360]">{note(it)}</p>
      <Price price={it.price} was={it.was} />
    </article>
  );
});

/** A dish on the menu, two across. */
export const MenuCard = memo(function MenuCard(it: Now) {
  const d = dish(it.id);
  return (
    <article className="w-[174px]">
      <Photo now={it} w={174} h={152} />
      <div className="flex items-baseline gap-[6px] pt-[9px]">
        <h4 className="min-w-0 flex-1 truncate text-[17px] font-[630]">{d.name}</h4>
        <span className="flex items-center gap-[2px] text-[14.5px] font-[720] tabular-nums" style={{ color: GREEN }}><Sf n="star" size={11} />{d.rating.toFixed(1)}</span>
      </div>
      <p className="truncate pb-px text-[14.5px] font-[430] text-[#6a6360]">{note(it)}</p>
      <Price price={it.price} was={it.was} />
    </article>
  );
});

/** Something cheap, with its price on a string. */
export const CheapCard = memo(function CheapCard({ lean, ...it }: Now & { lean: (el: HTMLElement | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <article className="relative w-[144px] shrink-0 rounded-[20px] bg-white p-[12px]">
      <div className="relative pb-[12px] pt-[14px]">
        <div ref={ref} className="grid h-[104px] w-[120px] place-items-center"><Pic id={it.id} className="max-h-full max-w-full drop-shadow-[0_5px_5px_rgba(0,0,0,.18)]" /></div>
        <span className="absolute bottom-[4px] right-[-2px]"><Add now={it} from={() => ref.current!} /></span>
      </div>
      <h4 className="truncate text-[16.5px] font-[630]">{dish(it.id).name}</h4>
      <p className="truncate text-[14px] font-[430] text-[#6a6360]">{note(it)}</p>
      <span ref={lean} className="absolute -left-[5px] top-[8px] h-[28px] origin-[16%_50%] -rotate-8 drop-shadow-[0_2px_2px_rgba(58,8,6,.3)]">
        <svg aria-hidden viewBox="0 0 74 28" className="absolute inset-0 size-full" preserveAspectRatio="none"><path fill="#e3231a" fillRule="evenodd" d="M12 0H68Q74 0 74 6V22Q74 28 68 28H12Q3 23 0 14Q3 5 12 0ZM15 14a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z" /></svg>
        <b className="relative block pl-[22px] pr-[10px] text-[18px] font-[800] leading-[29px] tabular-nums text-white">{rupees(it.price)}</b>
      </span>
    </article>
  );
});
