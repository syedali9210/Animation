"use client";
import { useRef, type ComponentProps, type ReactNode, type Ref } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp } from "@/engine/math";
import { Spring } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { Roll, type Body } from "./claykit";
import { Box } from "./kit";

/**
 * An iPhone with a sheet open on it. The piece's 360 by 240 box is the picture in the sheet,
 * so the phone reaches a long way above and below it.
 */
export const ROOM = { x: -32, y: -420, w: 424, h: 850 };
/** Where there isn't the height for all of it, the part worth seeing. */
export const CROP = { x: -32, y: -92, w: 424, h: 532 };

/** The sheet, in the piece's own points. */
export const SHEET = { x: 8, y: -38, w: 344, h: 426 };

export function StatusBar({ className = "text-[#17141f]" }: { className?: string }) {
  return (
    <div aria-hidden className={`absolute inset-x-0 top-0 z-20 flex h-[54px] items-center justify-between px-[32px] pt-[6px] text-[17px] font-semibold ${className}`}>
      <span>9:41</span>
      <span className="flex items-center gap-[6px]">
        <svg aria-hidden viewBox="0 0 18 12" className="h-[12px]" fill="currentColor"><rect y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" width="3" height="12" rx="1" /></svg>
        <svg aria-hidden viewBox="0 0 17 12" className="h-[12px]" fill="currentColor"><path d="M8.5 2.3c2.3 0 4.4.9 6 2.4.1.1.3.1.4 0l1.1-1.2c.2-.1.2-.4 0-.5a10.9 10.9 0 0 0-15 0c-.2.1-.2.4 0 .5l1.1 1.2c.1.1.3.1.4 0a8.6 8.6 0 0 1 6-2.4Zm0 3.8c1.3 0 2.5.5 3.4 1.3.2.2.4.2.5 0l1.2-1.2c.1-.1.1-.4 0-.5a7.4 7.4 0 0 0-10.2 0c-.1.1-.1.4 0 .5l1.2 1.2c.1.2.3.2.5 0 .9-.8 2.1-1.3 3.4-1.3Zm2.3 3c.1-.2.1-.4 0-.6a3.5 3.5 0 0 0-4.6 0c-.1.2-.1.4 0 .6l2 2c.2.2.4.2.6 0l2-2Z" /></svg>
        <svg aria-hidden viewBox="0 0 27 13" className="h-[13px]"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor" /><path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="currentColor" opacity=".4" /></svg>
      </span>
    </div>
  );
}

type Row = readonly [name: string, when: string, much: string];
export interface App { name: string; label: string; unit?: string; actions: readonly string[]; list: string; rows: readonly Row[] }

export const POCKET: App = {
  name: "Pocket", label: "Balance", unit: "$", actions: ["Send", "Request", "Add"], list: "Activity",
  rows: [["Corner bakery", "Today, 8:12", "−$6"], ["Transit", "Today, 7:50", "−$3"], ["Theo", "Yesterday", "+$24"], ["Night Owl Books", "Yesterday", "−$18"], ["Plant shop", "Sunday", "−$31"], ["Cinema", "Saturday", "−$14"]],
};
export const CRUMB: App = {
  name: "Crumb", label: "Points", actions: ["Order", "Rewards", "Map"], list: "Last week",
  rows: [["Oat flat white", "Friday", "+12"], ["Sourdough, sliced", "Friday", "+18"], ["Cinnamon bun", "Wednesday", "+9"], ["Iced tea", "Tuesday", "+8"], ["Egg and cress", "Monday", "+14"], ["Rye loaf", "Monday", "+20"]],
};
export const FERN: App = {
  name: "Fern", label: "Days in a row", actions: ["Water", "Move", "Notes"], list: "Your plants",
  rows: [["Basil", "Kitchen", "Today"], ["Mint", "Kitchen", "Tomorrow"], ["Olive", "Balcony", "Tuesday"], ["Monstera", "Living room", "Friday"], ["Snake plant", "Hall", "Sunday"], ["Aloe", "Desk", "In 9 days"]],
};
export const NONNA: App = {
  name: "Nonna", label: "Dinners", actions: ["Reorder", "Track", "Help"], list: "Past orders",
  rows: [["Lasagne for two", "Friday", "$34"], ["Margherita", "Tuesday", "$14"], ["Cacio e pepe", "Sunday", "$17"], ["Tiramisu", "Sunday", "$9"], ["Gnocchi", "Last month", "$18"], ["Arancini", "Last month", "$11"]],
};
/* Paper and ink for each row's initial. */
const TINTS = [["#ffd9b8", "#8a4a12"], ["#cfe6ff", "#1d4f86"], ["#d9f2d0", "#2c6a25"], ["#e6dbff", "#5136a0"], ["#d3f0e4", "#1b6348"], ["#ffdbe3", "#8f2742"]];

/** The app underneath. It's only ever seen out of the corner of your eye, until the sheet goes down. */
function Underneath({ stage, app, value }: { stage: Stage<any>; app: App; value: () => number }) {
  return (
    <div aria-hidden className="absolute inset-0 bg-[#f5f3f9] px-[22px] pt-[66px] text-[#17141f]">
      <div className="flex items-center justify-between">
        <span className="text-[17px] font-semibold tracking-snug">{app.name}</span>
        <span className="grid size-[36px] place-items-center rounded-full bg-[linear-gradient(140deg,#ffcf9c,#f07f5a)] text-[15px] font-semibold text-white">K</span>
      </div>
      <p className="pt-[30px] text-center text-[15px] text-[#6c6679]">{app.label}</p>
      <p className="flex items-center justify-center pt-[8px] text-[60px] font-semibold leading-none tracking-[-0.045em]">{app.unit}<Roll stage={stage} read={value} /></p>
      <div className="flex justify-center gap-[10px] pt-[26px] text-[15px] font-medium">
        {app.actions.map((a, i) => <span key={a} className={`rounded-full px-[22px] py-[11px] ${i ? "bg-white" : "bg-[#17141f] text-white"}`}>{a}</span>)}
      </div>
      <p className="pb-[8px] pt-[34px] text-[15px] font-semibold">{app.list}</p>
      <div className="rounded-[26px] bg-white px-[16px]">
        {app.rows.map(([name, when, much], i) => (
          <div key={name} className={`flex items-center gap-[12px] py-[11px] ${i ? "border-t border-[#17141f]/6" : ""}`}>
            <span className="grid size-[38px] place-items-center rounded-full text-[15px] font-semibold" style={{ background: TINTS[i][0], color: TINTS[i][1] }}>{name[0]}</span>
            <span className="flex-1 leading-tight"><span className="block text-[15px] font-medium">{name}</span><span className="text-note text-[#6c6679]">{when}</span></span>
            <span className={`text-[15px] font-medium tabular-nums ${much.startsWith("+$") ? "text-[#1d7f43]" : ""}`}>{much}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A sheet and its button, and what the sheet does to whatever is standing on it. */
export class Tray {
  sheet = new Spring(0);
  push = new Spring(0);
  private thrown = false;
  constructor(private body: Body) {}
  show(on: boolean) {
    if (on && this.sheet.target === 0) this.body.hit(1.4);
    this.sheet.target = on ? 1 : 0;
  }
  press(on: boolean) {
    this.push.target = on ? 1 : 0;
  }
  step(dt: number) {
    this.sheet.step(dt, 0.5, 0.8);
    this.push.step(dt, 0.18, 0.9);
    // It comes up fast and stops. What's on it doesn't.
    if (!this.thrown && this.sheet.x > 0.66) {
      this.thrown = true;
      this.body.jump(4.2);
    }
    if (this.sheet.x < 0.05) this.thrown = false;
  }
}

/** Just the phone. Its screen starts 387 above the piece, and is 360 by 783. */
export function Shell({ children, ref }: { children?: ReactNode; ref?: Ref<HTMLDivElement> }) {
  const button = "absolute w-[4px] bg-[linear-gradient(90deg,#6f6c75,#2d2b31)]";
  return (
    <div ref={ref} className="absolute left-[-12px] top-[-399px] h-[807px] w-[384px]">
      <span className={`${button} left-[-3px] top-[150px] h-[30px] rounded-l-[3px]`} />
      <span className={`${button} left-[-3px] top-[204px] h-[58px] rounded-l-[3px]`} />
      <span className={`${button} left-[-3px] top-[276px] h-[58px] rounded-l-[3px]`} />
      <span className={`${button} right-[-3px] top-[226px] h-[92px] -scale-x-100 rounded-l-[3px]`} />
      <div className="absolute inset-0 rounded-[67px] bg-[#08070a] shadow-[inset_0_0_0_1.5px_#77747e,inset_0_0_0_3.5px_#2c2a30,inset_0_0_3px_4px_#000,0_70px_90px_-40px_rgba(0,0,0,.6),0_24px_50px_-20px_rgba(0,0,0,.4)]" />
      <div className="absolute inset-[12px] isolate overflow-hidden rounded-[55px] bg-[#08070a]">{children}</div>
    </div>
  );
}

/** `up` is how far the sheet has come: 0 is off the bottom, 1 is in place. */
export function Phone({ stage, up, app: under, value, children, over }: {
  stage: Stage<any>; up: () => number;
  /** What's underneath, and the big number on it. */
  app: App; value: () => number;
  /** On the sheet, measured from the piece's own corner. */
  children: ReactNode;
  over?: ReactNode;
}) {
  const all = useRef<HTMLDivElement>(null);
  const app = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useFrame(stage, () => {
    const p = up();
    all.current!.classList.toggle("handed-over", stage.outside);
    sheet.current!.style.transform = `translateY(${(1 - p) * (SHEET.h + 24)}px)`;
    sheet.current!.style.visibility = p < 0.002 ? "hidden" : "";
    app.current!.style.transform = `scale(${1 - 0.055 * clamp(p, 0, 1.1)})`;
    shade.current!.style.opacity = String(clamp(p, 0, 1));
  });
  return (
    <Box>
      <Shell ref={all}>
        <div ref={app} className="absolute inset-0 origin-[50%_0] overflow-hidden rounded-[55px] will-change-transform">
          <StatusBar />
          <Underneath stage={stage} app={under} value={value} />
        </div>
        <div ref={shade} className="absolute inset-0 bg-[#15121c]/55" />
        <div
          ref={sheet}
          className="absolute overflow-hidden rounded-[47px] bg-white will-change-transform"
          style={{ left: SHEET.x, top: SHEET.y + 387, width: SHEET.w, height: SHEET.h }}
        >
          <span aria-hidden className="absolute left-1/2 top-[9px] h-[5px] w-[38px] -translate-x-1/2 rounded-full bg-[#17141f]/12" />
          <div className="absolute" style={{ left: -SHEET.x, top: -SHEET.y }}>{children}</div>
        </div>
        <span aria-hidden className="absolute left-1/2 top-[12px] z-30 h-[34px] w-[118px] -translate-x-1/2 rounded-full bg-black" />
        <span aria-hidden className="absolute bottom-[13px] left-1/2 z-30 h-[5px] w-[132px] -translate-x-1/2 rounded-full bg-[#17141f]" />
      </Shell>
      {over}
    </Box>
  );
}

/** What the sheet says, and then what it says once something has happened. `p` goes from 0 to 1. */
export function Words({ stage, p, before, after }: { stage: Stage<any>; p: () => number; before: readonly [ReactNode, ReactNode]; after: readonly [ReactNode, ReactNode] }) {
  const a = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null);
  useFrame(stage, () => {
    const x = clamp(p(), 0, 1);
    swap(a.current!, 1 - clamp(x * 2, 0, 1), -8);
    swap(b.current!, clamp(x * 2 - 1, 0, 1), 8);
  });
  return [[a, before], [b, after]].map(([ref, [title, sub]]: any, i) => (
    <div key={i} ref={ref} className="pointer-events-none absolute left-[24px] top-[252px] w-[312px] text-center text-[#17141f]">
      <p className="text-[21px] font-semibold leading-[26px] tracking-[-0.02em]">{title}</p>
      <p className="pt-[3px] text-[15px] leading-[20px] text-[#6c6679]">{sub}</p>
    </div>
  ));
}

/** Text that swaps with a blur, so you never see both. */
export function swap(el: HTMLElement, p: number, by: number) {
  el.style.opacity = String(p);
  el.style.filter = p < 0.98 ? `blur(${(1 - p) * 6}px)` : "";
  el.style.transform = `translateY(${(1 - p) * by}px)`;
}

/** The big button along the bottom of the sheet. `lit` is whether pressing it would do anything. */
export function Cta({ stage, label, push, lit, before, after, p, fill, ...rest }: {
  stage: Stage<any>; label: string; push: () => number; lit: () => boolean; before: string; after: string; p: () => number;
  /** For a button you hold: its color, and how far along it is. */
  fill?: readonly [string, () => number];
} & Omit<ComponentProps<"button">, "children">) {
  const el = useRef<HTMLButtonElement>(null);
  const dark = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const a = useRef<HTMLSpanElement>(null), b = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const on = lit();
    el.current!.style.transform = `scale(${1 - push() * 0.035})`;
    el.current!.style.color = on ? "#fff" : "#8d8799";
    dark.current!.style.opacity = on ? "1" : "0";
    if (bar.current) bar.current.style.transform = `translateX(${(clamp(fill![1](), 0, 1) - 1) * 100}%)`;
    const w = clamp(p(), 0, 1);
    swap(a.current!, 1 - clamp(w * 2, 0, 1), -6);
    swap(b.current!, clamp(w * 2 - 1, 0, 1), 6);
  });
  return (
    <button ref={el} type="button" aria-label={label} data-sound="none" className="piece-focus absolute left-[24px] top-[312px] h-[54px] w-[312px] touch-none rounded-full bg-[#f1eff5] text-[17px] font-semibold outline-[#17141f]! transition-colors duration-200 will-change-transform" {...rest}>
      <span ref={dark} className="absolute inset-0 overflow-hidden rounded-full bg-[#17141f] transition-opacity duration-200">
        {fill && <span ref={bar} className="absolute inset-0" style={{ background: fill[0], transform: "translateX(-100%)" }} />}
      </span>
      <span ref={a} className="absolute inset-0 grid place-items-center">{before}</span>
      <span ref={b} className="absolute inset-0 grid place-items-center">{after}</span>
    </button>
  );
}
