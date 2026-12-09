"use client";
import { useRef, type MouseEvent, type PointerEvent } from "react";
import { useFrame } from "@/engine/hooks";
import { motion, Spring } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { KEYS, type Pad } from "./amount";
import { Icon } from "./kit";

/*
 * What most of the apps on a phone look like: white, the phone's own typeface, and nearly black words.
 *
 * Color always means something. Blue is whatever you can press, green is done, and red is wrong or can't be undone.
 * Amber is something you'd want to know. Nothing else is any color at all, unless it's a picture.
 */
export const BLUE = "#0a66ff", GREEN = "#0e8345", RED = "#d92d20", AMBER = "#95590a", INK = "#0d1117", SOFT = "#5b6472";

export const SYSTEM = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif';

/** What has the keyboard's attention. */
export const RING = "piece-focus outline-[#0a66ff]!";

/** The one big button on a screen. */
export const MAIN = `${RING} h-[52px] touch-manipulation rounded-[16px] bg-[#0a66ff] text-[17px] font-semibold text-white`;

export const GLYPH = {
  back: "m14.5 5-7 7 7 7",
  left: "m14 6.5-5.5 5.5 5.5 5.5",
  up: "m6.5 14.5 5.5-5.5 5.5 5.5",
  video: "M3.5 8.3a2.1 2.1 0 0 1 2.1-2.1h7.2a2.1 2.1 0 0 1 2.1 2.1v7.4a2.1 2.1 0 0 1-2.1 2.1H5.6a2.1 2.1 0 0 1-2.1-2.1ZM14.9 10.7l4.6-3c.4-.3 1 0 1 .5v7.6c0 .5-.6.8-1 .5l-4.6-3",
  phone: "M6.6 4 8.9 3.7c.5 0 1 .3 1.2.7l1.2 2.9c.2.5 0 1-.3 1.4L9.6 10c.9 1.9 2.5 3.5 4.4 4.4l1.3-1.4c.4-.3.9-.5 1.4-.3l2.9 1.2c.4.2.7.7.7 1.2L20 17.4c-.1 1-.9 1.8-1.9 1.8C10.7 19 5 13.3 4.8 5.9c0-1 .8-1.8 1.8-1.9Z",
};

/** Words that change. The new ones come up as the old ones leave. */
export class Says {
  now = "";
  was = "";
  p = new Spring(1);
  set(text: string) {
    if (text === this.now) return;
    this.was = this.now;
    this.now = text;
    this.p.jump(this.was && !motion.reduced ? 0 : 1);
    this.p.target = 1;
  }
  step(dt: number, response = 0.28) {
    this.p.step(dt, response, 1);
  }
}

const LETTERS = ["", "ABC", "DEF", "GHI", "JKL", "MNO", "PQRS", "TUV", "WXYZ"];
const ERASE = "M9.5 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-10L3 12ZM11.5 9.5l5 5M16.5 9.5l-5 5";

/** The phone's own number pad. `at` is where the middle of each key is. */
export function NumberPad({ stage, pad, at, wide = 112, high = 46 }: { stage: Stage<any>; pad: () => Pad; at: (i: number) => readonly [number, number]; wide?: number; high?: number }) {
  const lit = useRef<(HTMLSpanElement | null)[]>([]);
  useFrame(stage, () => pad().keys.forEach((k, i) => lit.current[i] && (lit.current[i].style.opacity = String(k.x))));
  const up = () => {
    pad().let();
    stage.letGo();
  };
  return KEYS.map((k, i) => {
    const [x, y] = at(i), back = k === "back";
    return k === "." ? null : (
      <button
        key={k} type="button" data-sound="none" aria-label={back ? "Delete" : k}
        className={`${RING} pointer-events-auto absolute touch-manipulation rounded-[10px] outline-offset-[-2px]! ${back ? "" : "bg-white shadow-[0_1px_0_#0d11172e]"}`}
        style={{ left: x - wide / 2, top: y - high / 2, width: wide, height: high }}
        onPointerDown={(e: PointerEvent) => {
          if (e.button) return;
          stage.takeOver(true);
          pad().hold(i);
        }}
        onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
        onClick={(e: MouseEvent) => {
          if (e.detail) return;
          stage.takeOver();
          pad().tap(i);
        }}
      >
        <span ref={(e) => { lit.current[i] = e; }} aria-hidden className="absolute inset-0 rounded-[10px] bg-[#bcc3cd] opacity-0" />
        {back ? <Icon d={ERASE} size={25} width={1.6} className="relative mx-auto" /> : (
          <span className="relative block text-[25px] leading-[27px]">{k}<span aria-hidden className="block h-[12px] text-[10px] font-bold leading-[11px] tracking-[0.16em]">{LETTERS[i]}</span></span>
        )}
      </button>
    );
  });
}
