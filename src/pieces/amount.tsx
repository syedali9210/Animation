"use client";
import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { useFrame } from "@/engine/hooks";
import { clamp } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { Icon, ICON } from "./kit";

/** How wide each character is, in ems. The simulation lays the number out, so it can't ask the page. */
const WIDE: Record<string, number> = { 0: 0.683, 1: 0.427, 2: 0.642, 3: 0.637, 4: 0.643, 5: 0.656, 6: 0.615, 7: 0.538, 8: 0.644, 9: 0.618, ",": 0.225, ".": 0.225, $: 0.656, "€": 0.72, "₹": 0.7 };
const TIGHT = -0.035;
const SLOTS = 18;

interface Glyph { id: string; ch: string; x: Spring; y: Spring; o: Spring; from: number; going: boolean }

export const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"] as const;
const BACK = 11;
/** Which key on the pad that is, on a real keyboard. */
const keyOf = (e: { key: string }) => (KEYS as readonly string[]).indexOf(e.key === "Backspace" ? "back" : e.key === "," ? "." : e.key);

/** $1,204.60. Cents only if there are any, unless you want them anyway. */
export const money = (n: number, cents = n % 1 !== 0, sign = "$") => sign + n.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

/** A number somebody is typing. Each character is its own small object, with its own springs. */
export class Amount {
  /** Exactly what's been typed: 48, or 48.5, or 48. with nothing after it yet. */
  text = "";
  glyphs: (Glyph | null)[] = Array.from({ length: SLOTS }, () => null);
  /** Smaller, when there are a lot of figures. */
  fit = new Spring(1);
  shake = new Spring(0);
  caret = new Spring(0);
  /** 0 is a placeholder, 1 is a number. */
  real = new Spring(0);
  /** How far below and to the side a new figure starts, in ems. */
  drop = 0.5;

  /** `room` is how wide it can get, in ems. */
  constructor(private room: number, public sign = "$", private most = 5, private cents = 2) {
    this.lay(0, true);
  }
  get value() {
    return Number(this.text) || 0;
  }
  get empty() {
    return this.text === "";
  }
  /** As somebody would read it. */
  get said() {
    const [whole, part] = this.text.split(".");
    return this.sign + (Number(whole) || 0).toLocaleString("en-US") + (part === undefined ? "" : `.${part}`);
  }

  /** `from` is which side the key was on: -1 is left, 1 is right. False if it doesn't make sense. */
  press(key: string, from = 0) {
    const was = this.text, [whole, part] = was.split(".");
    if (key === "back") {
      if (!was) return this.refuse();
      this.text = was.slice(0, -1);
      if (this.text === "0") this.text = "";
    } else if (key === ".") {
      if (part !== undefined || !this.cents) return this.refuse();
      this.text = (was || "0") + ".";
    } else if (part !== undefined) {
      if (part.length >= this.cents) return this.refuse();
      this.text += key;
    } else if (whole === "" || whole === "0") {
      if (key === "0" && whole === "0") return this.refuse();
      this.text = key;
    } else {
      if (whole.length >= this.most) return this.refuse();
      this.text += key;
    }
    this.lay(from);
    return true;
  }
  /** All of it at once. Anything that isn't a number is ignored. */
  set(text: string) {
    const clean = text.replace(/[^0-9.]/g, "");
    if (!clean && text.trim()) return this.refuse();
    const [whole, part] = clean.split(".");
    if (whole.replace(/^0+/, "").length > this.most) return this.refuse();
    this.text = (whole.replace(/^0+(?=\d)/, "") || (part ? "0" : "")) + (part && this.cents ? `.${part.slice(0, this.cents)}` : "");
    this.lay(0);
    return true;
  }
  refuse() {
    if (!motion.reduced) this.shake.v = 620;
    return false;
  }

  private chars() {
    const out: [id: string, ch: string][] = [["$", this.sign]];
    if (!this.text) return [...out, ["none", "0"] as [string, string]];
    const [whole, part] = this.text.split(".");
    [...whole].forEach((ch, i) => {
      const left = whole.length - i;
      if (i && left % 3 === 0) out.push([`,${left}`, ","]);
      out.push([`${i}${ch}`, ch]);
    });
    if (part !== undefined) out.push([".", "."], ...[...part].map((ch, i) => [`c${i}${ch}`, ch] as [string, string]));
    return out;
  }
  private lay(from: number, now = false) {
    const list = this.chars(), wide = list.reduce((w, [, ch]) => w + WIDE[ch] + TIGHT, -TIGHT);
    let at = -wide / 2;
    const staying = new Set(list.map(([id]) => id));
    for (const g of this.glyphs) if (g && !staying.has(g.id)) g.going = true;
    for (const [id, ch] of list) {
      const x = at + WIDE[ch] / 2;
      at += WIDE[ch] + TIGHT;
      let g = this.glyphs.find((o) => o?.id === id && !o.going);
      if (!g) {
        g = { id, ch, x: new Spring(x), y: new Spring(now ? 0 : this.drop), o: new Spring(now ? 1 : 0), from: now ? 0 : from, going: false };
        const free = this.glyphs.findIndex((o) => !o);
        // Somebody's typing faster than figures can leave.
        this.glyphs[free < 0 ? this.glyphs.findIndex((o) => o?.going) : free] = g;
      }
      g.x.target = x;
      g.y.target = 0;
      g.o.target = 1;
    }
    this.caret.target = wide / 2;
    this.fit.target = Math.min(1, this.room / wide);
    this.real.target = this.text ? 1 : 0;
    if (!now) return;
    for (const s of [this.caret, this.fit, this.real]) s.jump(s.target);
  }

  step(dt: number, response = 0.32, damping = 0.68) {
    this.glyphs.forEach((g, i) => {
      if (!g) return;
      if (g.going) {
        g.o.target = 0;
        g.y.target = this.drop * 0.5;
      }
      g.x.step(dt, response, 0.86);
      g.y.step(dt, g.going ? 0.2 : response, g.going ? 1 : damping);
      g.o.step(dt, g.going ? 0.14 : 0.2, 1);
      if (g.going && g.o.x < 0.01) this.glyphs[i] = null;
    });
    this.caret.step(dt, response * 0.8, 0.9);
    this.fit.step(dt, response, 0.9);
    this.real.step(dt, 0.2, 1);
    this.shake.step(dt, 0.18, 0.28);
  }
}

/** The number, centered on wherever you put it. `size` is in points. */
export function Digits({ stage, read, size, caret = false, weight = 600, dim = 0.3, ink = "#fff", className = "", fill = "linear-gradient(#fff 34%,#b9b9bf)" }: {
  stage: Stage<any>; read: () => Amount; size: number; weight?: number; dim?: number; ink?: string; className?: string; fill?: string;
  caret?: boolean | (() => number);
}) {
  const row = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const spans = useRef<(HTMLSpanElement | null)[]>([]);
  useFrame(stage, () => {
    const a = read();
    row.current!.style.transform = `translateX(${(a.shake.x * size) / 80}px) scale(${a.fit.x})`;
    spans.current.forEach((el, i) => {
      const g = a.glyphs[i], s = el!.style;
      if (!g) return void (s.opacity !== "0" && (s.opacity = "0"));
      if (el!.textContent !== g.ch) el!.textContent = g.ch;
      const here = clamp(g.o.x, 0, 1), lean = g.from * Math.max(0, g.y.x) * 0.42;
      s.transform = `translate(-50%, -50%) translate(${(g.x.x + lean) * size}px, ${g.y.x * size}px) scale(${1 - 0.14 * (1 - here)})`;
      s.opacity = String(here * (g.ch === a.sign || g.id === "none" ? dim + (1 - dim) * clamp(a.real.x, 0, 1) : 1));
      s.filter = here < 0.97 ? `blur(${(1 - here) * 9}px)` : "";
    });
    if (bar.current) {
      const on = typeof caret === "function" ? caret() : 1;
      bar.current.style.transform = `translate(${a.caret.x * size + size * 0.045}px, -50%)`;
      bar.current.style.opacity = String(on);
    }
  });
  return (
    <div ref={row} aria-hidden className={`pointer-events-none absolute size-0 ${className}`}>
      {Array.from({ length: SLOTS }, (_, i) => (
        <span
          key={i}
          ref={(el) => { spans.current[i] = el; }}
          className="absolute left-0 top-0 bg-clip-text leading-none text-transparent opacity-0"
          style={{ fontSize: size, fontWeight: weight, backgroundImage: fill, padding: "0.08em 0.04em" }}
        />
      ))}
      {caret && <span ref={bar} className="absolute left-0 top-0 rounded-full" style={{ background: ink, width: Math.max(2, size * 0.034), height: size * 0.8 }} />}
    </div>
  );
}

/** The keys under the number. Hold delete and it keeps going. */
export class Pad {
  keys = KEYS.map(() => new Spring(0));
  private held = -1;
  private time = 0;
  /** `press` gets the key, and which side of the pad it's on. `more` is whether there's anything left to delete. */
  constructor(private press: (key: string, from: number) => void, private more: () => boolean) {}
  get down() {
    return this.held >= 0;
  }
  private hit(i: number) {
    this.press(KEYS[i], (i % 3) - 1);
    this.keys[i].jump(1);
  }
  hold(i: number) {
    this.let();
    this.hit(i);
    this.held = i;
    this.time = 0;
  }
  let() {
    if (this.held < 0) return;
    this.keys[this.held].target = 0;
    this.held = -1;
  }
  /** From a real keyboard, where you can't see a finger. */
  tap(i: number) {
    this.hit(i);
    this.keys[i].target = 0;
  }
  step(dt: number) {
    if (this.held === BACK) {
      this.time += dt;
      if (this.time > 0.45 && this.more()) {
        this.time -= 0.07;
        this.hit(BACK);
      }
    }
    this.keys.forEach((k) => k.step(dt, k.target ? 0.1 : 0.34, 1));
  }
}

const ERASE = "M9.5 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-10L3 12ZM11.5 9.5l5 5M16.5 9.5l-5 5";

/** Where the middle of each key is. */
export const keypad = (y: number, pitch: number, across: readonly [number, number, number] = [64, 180, 296]) => (i: number) => [across[i % 3], y + Math.floor(i / 3) * pitch] as const;

/** Twelve keys, wherever `at` says. `caps` makes them real keys, which go down when you press them. With nothing after the point, the point can be `done`, or left out. */
export function Keypad({ stage, pad, at, high = 58, wide = 112, dark = false, caps = false, done, whole = false }: {
  stage: Stage<any>; pad: () => Pad; at: (i: number) => readonly [number, number]; high?: number; wide?: number; dark?: boolean; caps?: boolean; done?: string; whole?: boolean;
}) {
  const key = useRef<(HTMLButtonElement | null)[]>([]);
  const glow = useRef<(HTMLSpanElement | null)[]>([]);
  const face = useRef<(HTMLSpanElement | null)[]>([]);
  useFrame(stage, () => {
    pad().keys.forEach(({ x: p }, i) => {
      if (!key.current[i]) return;
      glow.current[i]!.style.opacity = String(p);
      if (caps) return void (key.current[i]!.style.transform = `translateY(${p * 2}px) scale(${1 - p * 0.03})`);
      glow.current[i]!.style.transform = `scale(${0.7 + p * 0.3})`;
      face.current[i]!.style.transform = `scale(${1 + p * 0.16})`;
    });
  });
  const up = () => {
    pad().let();
    stage.letGo();
  };
  return KEYS.map((k, i) => {
    const [x, y] = at(i), last = done && k === ".";
    return whole && k === "." ? null : (
      <button
        key={k} ref={(el) => { key.current[i] = el; }} type="button" data-sound="none" aria-label={k === "back" ? "Delete" : last ? done : k === "." ? "Point" : k}
        className={`piece-focus pointer-events-auto absolute grid touch-manipulation place-items-center text-[28px] font-medium leading-none ${caps ? `overflow-hidden rounded-[20px] ${last ? "bg-white" : "bg-[linear-gradient(#1d1d1f,#141415)] shadow-[inset_0_1px_0_#ffffff1a,inset_0_0_0_1px_#ffffff0a,inset_0_-2px_0_#00000066]"}` : "rounded-[24px]"} ${last ? "text-black" : dark ? "text-white" : "text-[#17141f]"} ${dark ? "outline-white!" : ""}`}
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
        <span ref={(el) => { glow.current[i] = el; }} aria-hidden className={`absolute opacity-0 ${caps ? `inset-0 ${last ? "bg-[#d6d6da]" : "bg-[linear-gradient(#38383c,#29292c)]"}` : dark ? "size-[104px] rounded-full bg-[radial-gradient(closest-side,#ffffff40,#ffffff14_55%,transparent)]" : "size-[104px] rounded-full bg-[radial-gradient(closest-side,#17141f1f,#17141f0f_60%,transparent)]"}`} />
        <span ref={(el) => { face.current[i] = el; }} className="relative">{k === "back" ? <Icon d={ERASE} size={25} width={1.7} /> : last ? <Icon d={ICON.check} size={27} width={2.4} /> : k === "." ? <span className="block size-[5px] rounded-full bg-current" /> : k}</span>
      </button>
    );
  });
}

/**
 * Somewhere to type with a real keyboard, or paste. You can't see it: it goes over the number. `free` is whether now's a good time.
 * If it's only there once you ask for it, `open` is you asking, and `done` is you finishing.
 */
export function AmountField({ stage, read, pad, free, paste, open, done, label, className, auto = "off" }: {
  stage: Stage<any>; read: () => { text: string }; auto?: string; pad: () => Pad; free: () => boolean; paste: (text: string) => void; open?: () => void; done?: () => void; label: string; className: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useFrame(stage, () => {
    if (ref.current!.value !== read().text) ref.current!.value = read().text;
  });
  const type = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter" && done) {
      stage.takeOver();
      return done();
    }
    const i = keyOf(e);
    if (i < 0) return void (e.key.length === 1 && e.preventDefault());
    e.preventDefault();
    stage.takeOver();
    if (free() && !(done && KEYS[i] === ".")) pad().tap(i);
  };
  // With nothing else to type into, just type.
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.("input, textarea, select, [contenteditable]")) return;
      if (!stage.guest && !location.pathname.startsWith(`/play/${stage.piece.id}`)) return;
      if (e.key === "Enter" && done && stage.mode === "live" && e.target === document.body) return done();
      const i = keyOf(e);
      // Until you've started typing, the point and the comma step through the demo a frame at a time.
      if (i < 0 || !free() || (KEYS[i] === "." && (done || stage.mode !== "live"))) return;
      e.stopPropagation();
      stage.takeOver();
      pad().tap(i);
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, [stage]);
  return (
    <input
      ref={ref} type="text" inputMode="none" autoComplete={auto} spellCheck={false} defaultValue="" aria-label={label} onKeyDown={type}
      onClick={open && (() => {
        stage.takeOver();
        open();
      })}
      onPaste={(e: ClipboardEvent) => {
        e.preventDefault();
        stage.takeOver();
        if (free()) paste(e.clipboardData.getData("text"));
      }}
      className={`absolute cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent ${className}`}
    />
  );
}
