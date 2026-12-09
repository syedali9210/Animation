"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useReducedMotion } from "@/engine/hooks";
import { clamp } from "@/engine/math";
import { Spring } from "@/engine/spring";
import { tick } from "@/engine/ticker";
import { show } from "@/lib/agent";
import { listen, send, startOver, undo, useTalk, type Diff, type Msg } from "@/lib/assistant";
import { useNative } from "@/lib/native";
import { setUI } from "@/lib/ui";
import { Icon, ICON } from "@/pieces/kit";
import { preset, SPECS, specById } from "@/specs";
import type { Param, Spec } from "@/specs/types";
import { LivePiece } from "./Frame";
import { GLIDE, GLYPH, IconButton, Orb } from "./ui";

/** How tall the bar is, and the gap between it and what floats over it. */
export const BAR = 60;
const GAP = 10;

const starters = (spec: Spec | undefined, why: boolean) =>
  !spec ? ["Show gestures", "Open the toast in slow motion", "What is a spring?"]
  : why ? ["Explain it simply", spec.params.some((p) => p.key === "damping") ? "Why this damping?" : "Why these numbers?", "Make it worse"]
  : ["Make it snappier", "Calmer, please", "What feels off?", "Slow motion"];

const POP = {
  initial: { opacity: 0, y: 14, scale: 0.96, filter: "blur(8px)" },
  animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } },
  exit: { opacity: 0, y: 10, scale: 0.97, filter: "blur(8px)", transition: { duration: 0.16 } },
  transition: GLIDE,
} as const;

/** An answer arrives a word at a time, each out of a little haze. */
function Said({ text, fresh }: { text: string; fresh: boolean }) {
  if (!fresh) return <p>{text}</p>;
  return (
    <p>
      {text.split(" ").map((w, i) => <span key={i}><span className="word" style={{ animationDelay: `${Math.min(i, 40) * 24}ms` }}>{w}</span> </span>)}
    </p>
  );
}

/** One thing it changed: where the value was, and it sliding to where it is. */
function Change({ p, diff, undone }: { p: Param; diff: Diff; undone: boolean }) {
  const reduced = useReducedMotion();
  const [from, to] = [diff.from, diff.to];
  const at = (v: unknown) => (p.type === "number" ? clamp((Number(v) - p.min) / (p.max - p.min), 0, 1) * 100 : 0);
  const a = at(from), b = at(undone ? from : to);
  const spring = reduced ? { duration: 0 } : { type: "spring", visualDuration: 0.6, bounce: 0.15, delay: undone ? 0 : 0.25 } as const;
  return (
    <div className="px-4 py-2">
      <div className="flex items-baseline justify-between gap-4 text-copy leading-snug">
        <span className="min-w-0">{p.label} <span className="text-note text-faint">{diff.reason}</span></span>
        <span className="flex shrink-0 items-center gap-2 font-mono text-note">
          <span className="text-faint"><span className="sr-only">from </span>{show(p, from)}</span>
          <Icon d={GLYPH.next} size={11} width={2.5} className="text-faint" />
          <span className="sr-only"> to </span>
          {p.type === "color" && <span aria-hidden className="size-3.5 rounded-full" style={{ background: String(to) }} />}
          <span className={undone ? "text-faint line-through" : "text-live"}>{show(p, to)}</span>
        </span>
      </div>
      {p.type === "number" && (
        <div aria-hidden className="relative mb-1.5 mt-2.5 h-1 rounded-full bg-ink/10">
          <motion.span
            className="absolute inset-y-0 rounded-full bg-live"
            initial={{ left: `${a}%`, right: `${100 - a}%` }}
            animate={{ left: `${Math.min(a, b)}%`, right: `${100 - Math.max(a, b)}%` }}
            transition={spring}
          />
          <span className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-faint" style={{ left: `${a}%` }} />
          <motion.span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" initial={{ left: `${a}%` }} animate={{ left: `${b}%` }} transition={spring} />
        </div>
      )}
    </div>
  );
}

function Changes({ msg, onUndo }: { msg: Msg; onUndo: () => void }) {
  const spec = specById(msg.piece!)!;
  const diffs = msg.diffs!;
  return (
    <div className="mt-3 rounded-[18px] bg-fill pb-1.5 pt-1.5">
      {diffs.map((d) => <Change key={d.key} p={spec.params.find((x) => x.key === d.key)!} diff={d} undone={!!msg.undone} />)}
      <div className="flex items-center justify-between gap-3 pl-4 pr-2">
        <span className="text-note text-faint">{msg.undone ? "Put back" : `Changed on ${spec.name}`}</span>
        <button type="button" data-sound="undo" disabled={msg.undone} onClick={onUndo} className="press flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink hover:bg-lifted disabled:pointer-events-none disabled:text-faint">
          <Icon d={GLYPH.reset} size={14} width={2} />
          {msg.undone ? "Undone" : "Undo"}
        </button>
      </div>
    </div>
  );
}

/** Something to say next. If that's opening a piece, you get to see the piece. */
function Offer({ text, floating }: { text: string; floating: boolean }) {
  const name = /^Open (.+)$/.exec(text)?.[1];
  const spec = name ? SPECS.find((s) => s.name === name) : undefined;
  const values = useMemo(() => spec && preset(spec, "tuned"), [spec]);
  if (spec && values)
    return (
      <div className="press relative w-36 shrink-0 rounded-[18px] bg-fill p-1.5 hover:bg-lifted">
        <div inert data-dark className="relative aspect-[3/2] overflow-hidden rounded-xl bg-bg"><LivePiece id={spec.id} values={values} /></div>
        <button type="button" onClick={() => send(text)} aria-label={text} className="block w-full truncate px-1.5 pb-0.5 pt-1.5 text-left text-sm font-medium after:absolute after:inset-0 after:rounded-[18px]">{spec.name}</button>
      </div>
    );
  return (
    <button type="button" onClick={() => send(text)} className={`press h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-copy text-soft hover:text-ink ${floating ? "surface hover:bg-raised" : "bg-fill hover:bg-lifted"}`}>
      {text}
    </button>
  );
}

const COLORS = ["#ff8a4c", "#ff5c9a", "#a46bff", "#4f9dff"];

/** Four ribbons of light that swell each time it makes out another word. */
function Voice({ heard }: { heard: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const loud = useRef(new Spring(0.2));
  const reduced = useReducedMotion();
  useEffect(() => {
    loud.current.v += 5;
  }, [heard]);
  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!;
    const k = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight;
    c.width = w * k;
    c.height = h * k;
    let t = 0;
    const paint = (dt: number) => {
      t += dt;
      loud.current.step(dt, 0.5, 0.6);
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = "lighter";
      COLORS.forEach((color, i) => {
        const swell = (0.45 + Math.max(0, loud.current.x) * 1.1) * (0.6 + 0.4 * Math.sin(t * (1.3 + i * 0.37) + i * 2));
        const y = (x: number) => {
          const p = x / w, fade = Math.pow(Math.sin(Math.PI * p), 2.4);
          return Math.sin(p * (7 + i * 1.6) + t * (2.2 + i * 0.5) * (i % 2 ? -1 : 1)) * swell * fade * h * 0.46;
        };
        g.beginPath();
        for (let x = 0; x <= w; x += 4) g.lineTo(x, h / 2 + y(x));
        for (let x = w; x >= 0; x -= 4) g.lineTo(x, h / 2 - y(x) * 0.55);
        g.globalAlpha = 0.6;
        g.fillStyle = color;
        g.fill();
      });
    };
    paint(0.6);
    return reduced ? undefined : tick(paint);
  }, [reduced]);
  return <canvas ref={ref} aria-hidden className="h-16 w-full" />;
}

/** Everything said so far, kept at the latest of it. */
function Conversation({ log, busy, read }: { log: Msg[]; busy: boolean; read: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  /** Scrolled back up to read something, so it stays where it is until you say something new. */
  const back = useRef(false);
  const was = useRef(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (log.at(-1)?.who === "you") back.current = false;
    if (back.current) return;
    ref.current!.scrollTo({ top: ref.current!.scrollHeight, behavior: opened.current && !reduced ? "smooth" : "instant" });
    opened.current = true;
  }, [log, busy, reduced]);
  const onScroll = () => {
    const el = ref.current!, up = el.scrollTop < was.current;
    was.current = el.scrollTop;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) back.current = false;
    else if (up) back.current = true;
  };
  return (
    <div ref={ref} role="log" aria-label="Conversation" tabIndex={0} onScroll={onScroll} className="fade-y flex max-h-[min(22rem,38vh)] flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-5 pt-3 outline-offset-[-6px]">
      {log.map((m, i) =>
        m.who === "you" ? (
          <p key={i} className="ml-auto w-fit max-w-[80%] shrink-0 rounded-[20px] rounded-br-md bg-lifted px-4 py-2 text-copy">{m.text}</p>
        ) : (
          <div key={i} className="copyable shrink-0 text-lead leading-relaxed">
            <Said text={m.text} fresh={i >= read} />
            {!!m.diffs?.length && <Changes msg={m} onUndo={() => undo(i)} />}
          </div>
        ),
      )}
      {busy && <p className="dream shrink-0"><span className="sr-only">Thinking</span><i /><i /></p>}
    </div>
  );
}

const VOICE = { claude: "Claude", apple: "Apple’s model, on this Mac", rules: "built-in rules" };

/** Whatever has been said, floating over the bar. */
export function AskThread({ spec, why = false, onMeasure }: { spec?: Spec; why?: boolean; onMeasure?: (h: number) => void }) {
  const log = useTalk((t) => t.log);
  const busy = useTalk((t) => t.busy);
  const listening = useTalk((t) => t.listening);
  const heard = useTalk((t) => t.heard);
  const voice = useTalk((t) => t.voice);
  const root = useRef<HTMLDivElement>(null);
  /** What was already there when this opened has been read. */
  const read = useRef(log.length);

  useLayoutEffect(() => {
    const el = root.current!;
    const measure = () => onMeasure?.(BAR + el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onMeasure]);
  if (!log.length) read.current = 0;

  const last = log.at(-1);
  const said = new Set(log.map((m) => m.text));
  const offers = busy || listening ? [] : (last?.next ?? starters(spec, why)).filter((s) => last?.next || !said.has(s)).slice(0, 4);
  const talking = log.length > 0 || busy;

  let body: ReactNode;
  if (listening)
    body = (
      <motion.div key="voice" {...POP} className="surface rounded-[28px] px-6 pb-3 pt-5">
        <p aria-live="polite" className="text-title font-medium leading-snug tracking-snug">{heard || <span className="text-faint">Go ahead</span>}</p>
        <Voice heard={heard} />
      </motion.div>
    );
  else if (talking)
    body = (
      <motion.div key="talk" {...POP} className="surface overflow-hidden rounded-[28px]">
        <div className="flex h-12 items-center justify-between pl-5 pr-2">
          <p className="truncate text-note text-faint">{voice ? `Answered by ${VOICE[voice]}` : ""}</p>
          <button type="button" onClick={startOver} className="press h-8 rounded-full px-3 text-sm font-medium text-soft hover:bg-fill hover:text-ink">Start over</button>
        </div>
        <Conversation log={log} busy={busy} read={read.current} />
        {offers.length > 0 && <div className="no-scrollbar flex items-end gap-2 overflow-x-auto px-4 pb-4">{offers.map((s) => <Offer key={s} text={s} floating={false} />)}</div>}
      </motion.div>
    );
  else
    body = (
      <motion.div key="offers" {...POP} className="no-scrollbar flex gap-2 overflow-x-auto px-px py-px sm:justify-center">
        {offers.map((s) => <Offer key={s} text={s} floating />)}
      </motion.div>
    );

  return (
    <div ref={root} style={{ paddingBottom: GAP }}>
      <AnimatePresence mode="popLayout" initial={false}>{body}</AnimatePresence>
    </div>
  );
}

/** Where you say it. */
export function AskBar({ spec, focusKey }: {
  spec?: Spec;
  /** Changes when the field should take focus. */
  focusKey: number;
}) {
  const busy = useTalk((t) => t.busy);
  const listening = useTalk((t) => t.listening);
  const mac = useNative();
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusKey) input.current?.focus({ preventScroll: true });
  }, [focusKey]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || busy) return;
    send(draft);
    setDraft("");
  };
  return (
    <form onSubmit={submit} className="ask-bar flex items-center gap-1.5 rounded-[30px] pl-3.5 pr-2.5 transition-shadow duration-200 has-[input:focus-visible]:inset-ring has-[input:focus-visible]:inset-ring-ink/20" style={{ height: BAR }}>
      <Orb size={32} busy={busy || listening} />
      <label htmlFor="ask" className="sr-only">Ask Feel</label>
      <input
        ref={input}
        id="ask"
        value={draft}
        readOnly={listening}
        maxLength={500}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={listening ? "Listening" : spec ? "Ask, or say how it should feel" : "Ask, or open something"}
        className="h-11 min-w-0 flex-1 bg-transparent px-2 text-lead outline-none placeholder:text-faint"
      />
      {mac && !draft && (
        <IconButton label={listening ? "Stop listening" : "Speak"} pressed={listening} onClick={listen} className="size-10"><Icon d={GLYPH.mic} size={20} /></IconButton>
      )}
      <AnimatePresence initial={false}>
        {draft.trim() && (
          <motion.button
            key="send"
            type="submit"
            aria-label="Send"
            disabled={busy}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.4 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: "spring", visualDuration: 0.22, bounce: 0.3 }}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-bg disabled:bg-fill disabled:text-faint"
          >
            <Icon d={ICON.up} size={18} width={2.25} />
          </motion.button>
        )}
      </AnimatePresence>
      <IconButton label="Close assistant" keys="Escape" onClick={() => setUI({ ask: false })} className="size-10"><Icon d={GLYPH.close} size={18} width={2} /></IconButton>
    </form>
  );
}

/** Both of them, at the bottom of a page with nothing to dock to. */
export function FloatingAsk({ spec, why, focusKey }: { spec?: Spec; why?: boolean; focusKey: number }) {
  const busy = useTalk((t) => t.busy);
  const listening = useTalk((t) => t.listening);
  return (
    <motion.div
      className="fixed inset-x-2 bottom-2 z-50 mx-auto max-w-[600px] sm:bottom-4"
      initial={{ opacity: 0, y: 80 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 80 }}
      transition={GLIDE}
    >
      <AskThread spec={spec} why={why} />
      <div className="surface relative rounded-[30px]">
        <span className="glow" data-on={busy || listening} />
        <AskBar spec={spec} focusKey={focusKey} />
      </div>
    </motion.div>
  );
}
