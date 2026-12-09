"use client";
import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useReducedMotion } from "@/engine/hooks";
import { Spring } from "@/engine/spring";
import { tick } from "@/engine/ticker";
import { play } from "@/lib/sound";
import { follow, go, placeOf, setKept, setUI, useUI } from "@/lib/ui";
import { Icon } from "@/pieces/kit";
import { SPECS } from "@/specs";
import { isSmall } from "./playground/arrange";
import { PILL } from "./Header";
import { GLYPH, IconButton, Switch } from "./ui";

/** Every piece, along a ruler. The page behind goes soft so the list is the only thing in focus. */
export function Menu() {
  const open = useUI((s) => s.sidebar);
  return <AnimatePresence>{open && <Ruler key="menu" />}</AnimatePresence>;
}

/** Row height, and how far apart the marks are. */
const ROW = 36;
const GAP = 12;
/** A mark's length at rest, and how much longer the chosen one is. */
const MARK = 32;
const REACH = 40;

const close = () => setUI({ sidebar: false });

/** Blur that fades out with distance: a few thin layers, each stronger and narrower than the last. */
const VEIL = [
  { blur: 1.5, to: 100 },
  { blur: 3, to: 80 },
  { blur: 6, to: 64 },
  { blur: 12, to: 48 },
];

function Veil() {
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.3, ease: [0.23, 1, 0.32, 1] as const } };
  return (
    <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-full md:w-[860px]">
      {VEIL.map(({ blur, to }) => {
        const mask = `linear-gradient(90deg, #000 ${to * 0.45}%, transparent ${to}%)`;
        const filter = `blur(${blur}px)`;
        return <motion.div key={blur} {...fade} className="veil absolute inset-0" style={{ backdropFilter: filter, WebkitBackdropFilter: filter, maskImage: mask, WebkitMaskImage: mask }} />;
      })}
      <motion.div {...fade} className="absolute inset-0 bg-[linear-gradient(90deg,#0b0a09e0,#0b0a09b3_36%,#0b0a0959_64%,transparent)]" />
    </div>
  );
}

interface Row { href: string; label: string; on: boolean }

function Ruler() {
  const { view, id } = placeOf(usePathname());
  const { letters, sound, volume } = useUI((s) => s);
  const reduced = useReducedMotion();
  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /** The row under a drag along the marks. */
  const [held, setHeld] = useState<number | null>(null);
  const toggle = useRef<Element | null>(null);

  const rows = useMemo<Row[]>(() => [
    { href: "/", label: "Home", on: view === "gallery" },
    ...SPECS.map((s, i) => ({ href: `/${view === "why" ? "why" : "play"}/${s.id}`, label: `${String(i + 1).padStart(2, "0")} ${s.name}`, on: s.id === id })),
    { href: "/rules", label: "Rules", on: view === "rules" },
    { href: "/manifesto", label: "Manifesto", on: view === "manifesto" },
  ], [view, id]);
  const chosen = held ?? rows.findIndex((r) => r.on);

  /* Focus comes in with the menu and goes back to the button that opened it. */
  useEffect(() => {
    toggle.current = document.activeElement;
    const at = list.current?.querySelector<HTMLElement>("[aria-current]");
    at?.scrollIntoView({ block: "center" });
    at?.focus({ preventScroll: true });
    return () => {
      if (nav.current?.contains(document.activeElement)) (toggle.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
  }, []);

  /* Marks lean toward the pointer, and the chosen one reaches out. */
  const here = useRef({ chosen, y: 0, near: false });
  here.current.chosen = chosen;
  useEffect(() => {
    const items = [...list.current!.children] as HTMLElement[];
    const parts = items.map((li) => ({ marks: [...li.querySelectorAll<HTMLElement>("i")], label: li.querySelector<HTMLElement>("[data-label]")! }));
    const picks = items.map((_, i) => new Spring(i === here.current.chosen ? 1 : 0));
    const y = new Spring(0), near = new Spring(0);
    const seen: string[] = [];
    const set = (el: HTMLElement, k: number, transform: string) => {
      if (seen[k] !== transform) el.style.transform = seen[k] = transform;
    };
    return tick((dt) => {
      const at = here.current;
      const step = Math.min(dt, 1 / 30);
      if (near.x < 0.02) y.jump(at.y);
      y.target = at.y;
      y.step(step, 0.16, 1);
      near.target = at.near && !reduced ? 1 : 0;
      near.step(step, 0.25, 1);
      let k = 0;
      parts.forEach(({ marks, label }, i) => {
        picks[i].target = i === at.chosen ? 1 : 0;
        picks[i].step(step, 0.32, 0.72);
        const pull = (py: number) => near.x * Math.exp(-(((py - y.x) / 34) ** 2));
        marks.forEach((m, j) => {
          const reach = 1 + pull(i * ROW + ROW / 2 + (j - 1) * GAP) * 0.45 + (j === 1 ? (picks[i].x * REACH) / MARK : 0);
          set(m, k++, `scaleX(${reach.toFixed(3)})`);
        });
        set(label, k++, `translateX(${(pull(i * ROW + ROW / 2) * 8 + picks[i].x * (REACH - 4)).toFixed(2)}px)`);
      });
    });
  }, [reduced]);

  const rowAt = (e: PointerEvent) => {
    const top = list.current!.getBoundingClientRect().top;
    return Math.min(rows.length - 1, Math.max(0, Math.floor((e.clientY - top) / ROW)));
  };
  const lean = (e: PointerEvent) => {
    here.current.y = e.clientY - list.current!.getBoundingClientRect().top;
    here.current.near = e.pointerType === "mouse" || held !== null;
  };
  const pick = (href: string) => {
    go(href);
    if (isSmall(window.innerWidth) || !placeOf(href).id) close();
  };
  /* The marks are a slider: hold and run along them, let go on the one you want. */
  const slide = (e: PointerEvent) => {
    const at = rowAt(e);
    if (at !== held) {
      setHeld(at);
      play("step", at / rows.length);
    }
  };
  const ruler = {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      slide(e);
    },
    onPointerMove: (e: PointerEvent) => void (e.currentTarget.hasPointerCapture(e.pointerId) && slide(e)),
    onPointerUp: () => {
      if (held !== null) pick(rows[held].href);
      setHeld(null);
    },
    onPointerCancel: () => setHeld(null),
  };

  const onKey = (e: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!by) return;
    const links = [...list.current!.querySelectorAll<HTMLElement>("a")];
    const at = links.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    links[Math.min(links.length - 1, Math.max(0, at + by))].focus();
  };

  return (
    <div className="fixed inset-0 z-50">
      {/* Clicking off it closes it. Escape and the close button do the same from the keyboard. */}
      <div aria-hidden className="absolute inset-0" onClick={close} />
      <Veil />
      <motion.nav
        ref={nav}
        aria-label="Pieces"
        onKeyDown={onKey}
        className="pointer-events-none absolute inset-y-0 left-0 flex w-[380px] max-w-full flex-col"
        initial={{ opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -24, transition: { duration: 0.16 } }}
        transition={{ type: "spring", visualDuration: 0.35, bounce: 0 }}
      >
        <div data-drag className="flex h-[76px] shrink-0 items-center gap-2 px-4 max-sm:px-2">
          <span className="lights" />
          <div className={`${PILL} pointer-events-auto`}>
            <IconButton label="Close the list" keys="S" expanded sound="none" onClick={close} className="size-9 text-ink"><Icon d={GLYPH.sidebar} size={18} /></IconButton>
          </div>
        </div>
        <div
          className="ruler no-scrollbar pointer-events-auto flex min-h-0 w-[340px] max-w-full flex-1 flex-col overflow-y-auto overscroll-contain py-10 pl-6 max-sm:pl-4"
          onPointerMove={lean}
          onPointerLeave={() => void (here.current.near = false)}
        >
          <div className="relative my-auto shrink-0">
          <ol ref={list}>
            {rows.map((r, i) => (
              <li key={r.href} className="relative flex items-center" style={{ height: ROW }}>
                <span aria-hidden>
                  {[-1, 0, 1].map((j) => (
                    <i key={j} className={`absolute left-0 h-px origin-left transition-colors duration-200 ${j ? "bg-ink/15" : i === chosen ? "bg-live" : "bg-ink/40"}`} style={{ width: MARK, top: ROW / 2 + j * GAP }} />
                  ))}
                </span>
                <a
                  href={r.href}
                  aria-current={r.on ? "page" : undefined}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && (isSmall(window.innerWidth) || !placeOf(r.href).id)) close();
                    follow(r.href)(e);
                  }}
                  className={`flex h-full min-w-0 items-center rounded-lg pl-12 pr-3 text-lead outline-offset-[-2px] transition-colors duration-150 hover:text-ink ${i === chosen ? "text-live hover:text-live" : "text-soft"}`}
                >
                  <span data-label className="truncate tabular-nums">{r.label}</span>
                </a>
              </li>
            ))}
          </ol>
          <div aria-hidden className="absolute inset-y-0 left-0 cursor-ns-resize touch-none" style={{ width: MARK + 8 }} {...ruler} />
          </div>
        </div>
        <div className="pointer-events-auto flex shrink-0 flex-col gap-3 p-6 pt-3 max-sm:p-4">
          <div className="flex h-8 items-center gap-4">
            <label htmlFor="sound" className="text-copy text-soft">Sound</label>
            <Switch id="sound" on={sound} onChange={(on) => setKept("sound", on)} />
            {sound && (
              <span className="relative h-1.5 w-24 rounded-full bg-ink/15 outline-offset-4 has-focus-visible:outline-2 has-focus-visible:outline-ink">
                <span className="block h-full rounded-full bg-ink" style={{ width: `${volume * 100}%` }} />
                <input
                  type="range" min={0.1} max={1} step={0.05} value={volume} aria-label="Volume"
                  onChange={(e) => setKept("volume", Number(e.target.value))}
                  onPointerUp={() => play("on")}
                  className="absolute -inset-y-3 inset-x-0 w-full cursor-ew-resize opacity-0"
                />
              </span>
            )}
          </div>
          <div className="flex h-8 items-center gap-4 max-md:hidden">
            <label htmlFor="letters" className="text-copy text-soft">One-key shortcuts</label>
            <Switch id="letters" on={letters} onChange={(on) => setKept("letters", on)} />
          </div>
        </div>
      </motion.nav>
    </div>
  );
}
