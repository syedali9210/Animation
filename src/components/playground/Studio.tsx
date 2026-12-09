"use client";
import { animate, AnimatePresence, motion, useDragControls, useMotionValue } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKey, type ReactNode } from "react";
import { useDrive, useFrame, useMode, useReducedMotion, useStage } from "@/engine/hooks";
import { Ending } from "@/engine/ending";
import { clamp } from "@/engine/math";
import { scriptOf, type Stage } from "@/engine/stage";
import { command, useTalk } from "@/lib/assistant";
import { AI } from "@/lib/features";
import { play, type Sound } from "@/lib/sound";
import { useValues } from "@/lib/store";
import { arriveFrom, getUI, go, isLetter, isTyping, openWhy, placeOf, setUI, useUI, useViewport, useWayOut } from "@/lib/ui";
import { PIECES } from "@/pieces";
import { Icon } from "@/pieces/kit";
import { preset, SPECS, specById } from "@/specs";
import type { Spec } from "@/specs/types";
import { AskBar, AskThread, BAR, FloatingAsk } from "../Ask";
import { AskButton, PILL, ThemeButton, Wayfinding, type Back } from "../Header";
import { GLIDE, GLYPH, IconButton } from "../ui";
import { arrange, fit, GAP, halves, isSmall, reading, SIDE, STRIP, timelineHeight, type Dock, type Rect, type Side } from "./arrange";
import { CodePanel } from "./CodePanel";
import { useOutside } from "./outside";
import { Properties } from "./Properties";
import { Timeline, TimelineStrip, type Transport } from "./Timeline";
import { Why } from "./Why";

const GHOST_GAP = 0.05;
/* The stage is the page itself, light or dark, and a step up from it as a figure in the explanation. Motion reads the tokens off the page. */
const BG = "var(--color-bg)", PANEL = "var(--color-panel)";
/* The well of the card it opened out of, which stays a dark screen in either theme. The stage starts as it and becomes the page. */
const WELL = "#1e1d1a";
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The stage stays put while the address moves between pieces, so nothing around it reloads. */
export function Studio() {
  const path = usePathname();
  const { view, id } = placeOf(path);
  const spec = id ? specById(id) : undefined;
  return spec ? <Room spec={spec} why={view === "why"} /> : null;
}

/** One 360 by 240 piece, gliding to wherever the arrangement puts it. */
function Slot({ stage, rect, from, whole, instant, tag, ghosts = [] }: { stage: Stage<any>; rect: Rect; from?: Rect | null; whole: boolean; instant: boolean; tag?: string; ghosts?: Stage<any>[] }) {
  const el = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const fade = useRef<HTMLDivElement>(null);
  const now = useRef<{ x: number; y: number; k: number } | null>(from ? fit(from, stage.piece) : null);
  const reduced = useReducedMotion();
  const { x, y, k, above } = fit(rect, stage.piece, whole);

  useIso(() => {
    const write = (p: { x: number; y: number; k: number }) => {
      now.current = p;
      el.current!.style.transform = `translate(${p.x}px, ${p.y}px) scale(${p.k})`;
      if (label.current) label.current.style.transform = `translate(${p.x + 180}px, ${p.y + 120 - above * p.k}px) translate(-50%, -50%)`;
    };
    for (const s of [stage, ...ghosts]) s.zoom = k;
    stage.paint();
    const at = now.current;
    if (!at || (instant && !from) || reduced) return write({ x, y, k });
    write(at);
    const run = animate(0, 1, {
      ...GLIDE,
      onUpdate: (p) => write({ x: at.x + (x - at.x) * p, y: at.y + (y - at.y) * p, k: at.k + (k - at.k) * p }),
    });
    return () => run.stop();
  }, [x, y, k, stage, tag]);

  useEffect(() => stage.attachFade(fade.current), [stage]);

  const { View } = stage.piece;
  return (
    <>
      <div ref={el} className="absolute left-0 top-0 h-[240px] w-[360px]">
        {ghosts.map((g, i) => (
          <div key={i} inert className="absolute inset-0" style={{ opacity: 0.28 - i * 0.06 }}><View stage={g} /></div>
        )).reverse()}
        <div ref={fade} className="relative"><View key={stage.piece.id} stage={stage} /></div>
      </div>
      {tag && <p ref={label} className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full bg-raised px-3 py-1 text-sm font-medium text-soft">{tag}</p>}
    </>
  );
}

/** Whatever is inside swaps with a blur, while the surface around it changes shape. */
function Swap({ id, children, style, className }: { id: string; children: ReactNode; style?: React.CSSProperties; className: string }) {
  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={id}
        className={className}
        style={style}
        initial={{ opacity: 0, filter: "blur(8px)" }}
        animate={{ opacity: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
        exit={{ opacity: 0, filter: "blur(8px)" }}
        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** A surface that glides between rectangles. */
function usePlacement(rect: Rect, instant: boolean) {
  return {
    initial: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, opacity: 0 },
    animate: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, opacity: 1 },
    transition: instant ? { duration: 0 } : GLIDE,
  };
}

function SidePanel({ spec, side, rect, vw, vh, instant, small, folded, onFold, onMeasure }: {
  spec: Spec; side: Exclude<Side, null>; rect: Rect; vw: number; vh: number; instant: boolean; small: boolean;
  folded: boolean; onFold: () => void; onMeasure: (h: number) => void;
}) {
  const values = useValues(spec);
  const x = useMotionValue(rect.x);
  const y = useMotionValue(rect.y);
  const controls = useDragControls();
  const place = usePlacement(rect, instant);
  const movable = side === "properties" && !small;
  const box = { left: GAP, right: vw - GAP - rect.w, top: GAP, bottom: vh - GAP - Math.min(rect.h, 200) };
  const home = () => {
    animate(x, rect.x, GLIDE);
    animate(y, rect.y, GLIDE);
  };
  const nudge = (e: ReactKey) => {
    const by = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (!by) return;
    e.preventDefault();
    animate(x, clamp(x.get() + by[0], box.left, box.right), GLIDE);
    animate(y, clamp(y.get() + by[1], box.top, box.bottom), GLIDE);
  };
  const w = small ? rect.w : SIDE[side];
  const away = small ? { y: vh } : { x: vw + 24 };
  return (
    <motion.div
      className="surface absolute left-0 top-0 z-30 overflow-hidden rounded-panel"
      style={{ x, y }}
      {...place}
      initial={{ ...place.initial, ...away }}
      exit={{ opacity: 0, ...away }}
      drag={movable}
      dragControls={controls}
      dragListener={false}
      dragConstraints={box}
      dragElastic={0.12}
      dragTransition={{ power: 0.12, timeConstant: 140, bounceStiffness: 420, bounceDamping: 42 }}
    >
      <Swap id={side} className="absolute right-0 top-0" style={{ width: w, height: rect.h }}>
        {side === "properties" && (
          <Properties
            spec={spec}
            values={values}
            folded={folded && movable}
            onFold={onFold}
            onMeasure={onMeasure}
            grip={movable ? { onPointerDown: (e) => controls.start(e), onKeyDown: nudge, onDoubleClick: home } : undefined}
          />
        )}
        {side === "code" && <CodePanel spec={spec} values={values} />}
      </Swap>
    </motion.div>
  );
}

const TOOLS = {
  initial: { opacity: 0, filter: "blur(6px)" },
  animate: { opacity: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } },
  exit: { opacity: 0, filter: "blur(6px)" },
  transition: { duration: 0.18 },
} as const;

/** What a place is called on a back button. */
function nameOf(path: string) {
  const { view, id } = placeOf(path);
  if (id) return specById(id)?.name ?? "Home";
  return view === "keyframes" ? "Keyframes" : view === "rules" ? "Rules" : "Home";
}

function TopBar({ spec, small }: { spec: Spec; small: boolean }) {
  const { why, side, compare } = useUI((s) => s);
  const out = useWayOut(spec.id);
  // Reading, back is the piece. On the piece, it's wherever you were before it.
  const back: Back = why ? { label: spec.name, onClick: () => openWhy(false), esc: true } : { label: nameOf(out), onClick: () => go(out) };
  const at = SPECS.indexOf(spec);
  const step = (by: number) => SPECS[(at + by + SPECS.length) % SPECS.length];
  const toSide = (which: "properties" | "code") => setUI({ side: side === which ? null : which, ...(small ? { ask: false } : {}) });
  const stepButton = (by: number) => (
    <button
      type="button"
      aria-label={`${by < 0 ? "Previous" : "Next"}: ${step(by).name}`}
      title={`${step(by).name} (${by < 0 ? "[" : "]"})`}
      data-sound={by < 0 ? "previous" : "next"}
      onClick={() => go(`/play/${step(by).id}`)}
      className="press grid size-9 shrink-0 place-items-center rounded-full text-soft hover:bg-fill hover:text-ink"
    >
      <Icon d={by < 0 ? GLYPH.back : GLYPH.next} size={18} width={2} />
    </button>
  );
  const pill = `${PILL} pointer-events-auto`;
  return (
    <motion.header
      data-drag
      className="absolute inset-x-0 top-0 z-20 flex items-center gap-2 p-2 sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={GLIDE}
    >
      <span className="lights" />
      {/* On a phone the bar is full, and Keyframes is one tap away in the list of pieces. */}
      <Wayfinding home back={back} keyframes={!small} />
      {/* While reading, only the way out, light or dark, and the assistant are left. */}
      <AnimatePresence initial={false} mode="popLayout">
        {!why && (
          <motion.div key="tools" {...TOOLS} className="flex min-w-0 flex-1 items-center gap-2">
            <div className={`${pill} min-w-0`}>
              {!small && stepButton(-1)}
              <h1 className="truncate px-2.5 text-copy font-medium tracking-snug sm:px-1.5">{spec.name}</h1>
              {!small && stepButton(1)}
            </div>
            <div className="flex-1" />
            <div className={pill}>
              {!small && <IconButton label="Compare with a badly tuned one" keys="V" pressed={compare} onClick={() => setUI({ compare: !compare })}><Icon d={GLYPH.compare} size={18} /></IconButton>}
              {!small && <IconButton label="Code" keys="C" pressed={side === "code"} onClick={() => toSide("code")}><Icon d={GLYPH.code} size={18} /></IconButton>}
              <IconButton label="Properties" keys="P" pressed={side === "properties"} onClick={() => toSide("properties")}><Icon d={GLYPH.sliders} size={18} /></IconButton>
              {!small && <IconButton label="Hide everything else" keys="H" onClick={() => setUI({ clean: true })}><Icon d={GLYPH.expand} size={17} /></IconButton>}
            </div>
            <button
              type="button"
              aria-label="Why it works"
              aria-keyshortcuts="W"
              title="Why it works (W)"
              onClick={() => openWhy(true)}
              className="surface press pointer-events-auto h-11 rounded-full px-4 text-copy font-medium text-ink hover:bg-raised sm:px-5"
            >
              Why
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {why && <div className="flex-1" />}
      {(why || !small) && <div className={pill}><ThemeButton /></div>}
      {AI && <AskButton className="pointer-events-auto" />}
    </motion.header>
  );
}

function Room({ spec, why: addressed }: { spec: Spec; why: boolean }) {
  const ui = useUI((s) => s);
  const size = useViewport();
  const values = useValues(spec);
  const piece = PIECES[spec.id];
  const badly = useMemo(() => ({ ...preset(spec, "villain"), case: values.case }), [spec, values.case]);

  const main = useStage(piece, values);
  const other = useStage(piece, badly);
  const g0 = useStage(piece, values), g1 = useStage(piece, values), g2 = useStage(piece, values), g3 = useStage(piece, values);
  const ghosts = useMemo(() => [g0, g1, g2, g3], [g0, g1, g2, g3]);

  const reduced = useReducedMotion();
  const live = useMode(main) === "live";
  const busy = useTalk((t) => t.busy);
  const listening = useTalk((t) => t.listening);
  const [panelH, setPanelH] = useState(520);
  const [askH, setAskH] = useState(116);
  const [folded, setFolded] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  const scroller = useRef<HTMLElement>(null);
  const section = useRef<HTMLElement>(null);
  /** The card it was opened from, if any: the stage grows out of it, then forgets it. */
  const [origin, setOrigin] = useState(arriveFrom);
  useEffect(() => {
    if (!origin) return;
    const t = setTimeout(() => setOrigin(null), 700);
    return () => clearTimeout(t);
  }, [origin]);

  const both = ui.compare && !ui.why;
  const trailing = ui.ghosts && !!piece.ghosts && !live && !both;

  useOutside({ stage: main, section, off: both, veiled: ui.sidebar });

  /* The address is what decides whether the story is open. */
  useEffect(() => setUI({ why: addressed }), [addressed]);
  useEffect(() => {
    document.title = `${addressed ? `Why · ${spec.name}` : spec.name} · Feel`;
  }, [spec, addressed]);

  /* Put away, the words take the page back up to the stage with them. */
  useEffect(() => {
    const el = scroller.current;
    if (ui.why || !el?.scrollTop) return;
    const run = animate(el.scrollTop, 0, { duration: reduced ? 0 : 0.28, ease: [0.23, 1, 0.32, 1], onUpdate: (y) => void (el.scrollTop = y) });
    return () => run.stop();
  }, [ui.why]);
  useEffect(() => void scroller.current?.scrollTo(0, 0), [spec.id]);

  /* A phone starts with the piece and nothing else. */
  useEffect(() => {
    if (isSmall(window.innerWidth)) setUI({ side: null, timeline: false, sidebar: false });
  }, []);
  useEffect(() => setUI({ playing: !reduced }), [spec.id, values.case, reduced]);

  /* A phone needs the height, so the timeline folds while one is out and comes back after. */
  const tall = !!piece.room;
  useEffect(() => {
    const was = getUI().timeline;
    if (!tall || !was || isSmall(window.innerWidth)) return;
    setUI({ timeline: false });
    return () => setUI({ timeline: true });
  }, [tall]);

  const seek = useCallback((t: number) => {
    main.seek(t);
    other.seek(t);
  }, [main, other]);
  const ending = useMemo(() => new Ending(), [main]);
  useEffect(() => {
    main.onCue = (name, p) => play(name as Sound, p);
  }, [main]);
  const transport = useMemo<Transport>(() => ({
    scrub: (t) => {
      ending.loop = false;
      setUI({ playing: false });
      seek(clamp(t, 0, main.script.duration - 0.001));
    },
    jump: (t) => {
      seek(Math.max(0, t - 0.08));
      setUI({ playing: true });
    },
    replay: () => {
      seek(0);
      ending.loop = true;
      setUI({ playing: true });
    },
  }), [main, seek, ending]);

  useEffect(() => {
    if (ui.replays) transport.replay();
  }, [ui.replays]);

  // Paused mid-flight, a slider still shows you what that instant would look like.
  useEffect(() => {
    if (main.mode !== "demo" || getUI().playing) return;
    main.seek(main.t);
    ghosts.forEach((g) => g.seek(0));
    main.paint();
  }, [values]);

  useFrame(main, () => {
    if (trailing) ghosts.forEach((g, i) => g.chase(main.t - (i + 1) * GHOST_GAP));
  });
  useEffect(() => {
    if (trailing) main.paint();
  }, [trailing, main]);

  useDrive(true, (dt) => {
    for (const s of both ? [main, other] : [main]) {
      s.scale = ui.speed;
      s.playing = ui.playing || s.mode === "live";
      s.advance(dt);
    }
    main.loud = ending.loop;
    const over = ending.watch(main, dt);
    if (over) play(over);
    if (both && main.mode === "demo" && other.mode === "demo" && main.t !== other.t) other.seek(main.t);
  });

  /* Keys. */
  const here = useRef({ spec, transport, main });
  here.current = { spec, transport, main };
  useEffect(() => {
    const openAsk = () => {
      setUI({ ask: true, clean: false });
      setFocusKey((k) => k + 1);
    };
    const onKey = (e: KeyboardEvent) => {
      const { spec, transport, main } = here.current;
      const s = getUI();
      const t = e.target as Element;
      if (AI && (e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        return openAsk();
      }
      const typing = isTyping(t);
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey && !typing) {
        e.preventDefault();
        return void command({ do: "undo" });
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        if (s.sidebar) setUI({ sidebar: false });
        else if (s.clean) setUI({ clean: false });
        else if (s.ask) setUI({ ask: false });
        else if (s.why) openWhy(false);
        else (document.activeElement as HTMLElement | null)?.blur();
        return;
      }
      if (typing || e.isComposing || (e.key !== " " && !isLetter(e))) return;
      // Held down, only the frame-by-frame keys mean anything.
      if (e.repeat && e.key !== "," && e.key !== ".") return;
      const busyControl = t.closest?.("a, button, input, pre, [role=slider], [role=switch]");
      const side = (which: "properties" | "code") => {
        if (s.why) openWhy(false);
        setUI({ side: s.side === which && !s.why ? null : which });
      };
      const step = (by: number) => go(`/${s.why ? "why" : "play"}/${SPECS[(SPECS.indexOf(spec) + by + SPECS.length) % SPECS.length].id}`);
      switch (e.key) {
        case " ":
          if (busyControl) return;
          setUI({ playing: !s.playing });
          play(s.playing ? "pause" : "play");
          break;
        case ",": transport.scrub(main.t - 1 / 60); break;
        case ".": transport.scrub(main.t + 1 / 60); break;
        case "r": transport.replay(); play("replay"); break;
        case "p": side("properties"); break;
        case "c": side("code"); break;
        case "w": openWhy(!s.why); break;
        case "v": if (s.why) openWhy(false); setUI({ compare: s.why || !s.compare }); break;
        case "t": setUI({ timeline: !s.timeline }); break;
        case "s": setUI({ sidebar: !s.sidebar }); break;
        case "h": setUI({ clean: !s.clean }); break;
        case "[": step(-1); play("previous"); break;
        case "]": step(1); play("next"); break;
        case "/": if (!AI) return; openAsk(); break;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (ui.ask) setFocusKey((k) => k + 1);
  }, [ui.ask]);

  /* Resizing the window moves things at once. Everything else glides. */
  const last = useRef(size);
  const instant = last.current !== size || reduced;
  useEffect(() => void (last.current = size));

  if (!size) return <div className="fixed inset-0 bg-bg"><h1 className="sr-only">{spec.name}</h1></div>;

  const { w: vw, h: vh } = size;
  const small = isSmall(vw);
  const r = ui.why ? reading(vw, vh, !!piece.room) : null;
  const side: Side = r ? null : ui.side;
  const dock: Dock = ui.ask && !r ? "ask" : "timeline";
  const open = ui.timeline && !r;
  const timelineH = open ? timelineHeight(piece.tracks.length, scriptOf(piece, values).marks.length > 0) : STRIP;
  const a = arrange({ vw, vh, side, dock, clean: ui.clean, compare: both, panelH, timelineH, askH, folded: !open });
  const view = r ? r.figure : { x: 0, y: 0, w: vw, h: vh };
  const strip = r ? r.strip : a.dock;
  const [mineAt, badlyAt] = r ? [r.view, r.view] : both ? halves(a.stage) : [a.stage, a.stage];
  const face = dock === "ask" ? "ask" : open ? "timeline" : "strip";
  const hole = (b: Rect, round: number) => `inset(${b.y}px ${vw - b.x - b.w}px ${vh - b.y - b.h}px ${b.x}px round ${round}px)`;
  const glide = instant ? { duration: 0 } : GLIDE;

  return (
    <main ref={scroller} className={`glass fixed inset-0 overflow-x-hidden bg-bg ${r ? "overflow-y-auto" : "overflow-y-hidden"}`}>
      <div className="relative" style={{ minHeight: vh }}>
        {/* The bar and the panels stay where they are while the words scroll. */}
        <div className="sticky top-0 z-20 h-0">
          <AnimatePresence>
            {!ui.clean && <TopBar key="bar" spec={spec} small={small} />}
            {a.panel && side && (
              <SidePanel
                key="side"
                spec={spec}
                side={side}
                rect={a.panel}
                vw={vw}
                vh={vh}
                instant={instant}
                small={small}
                folded={folded}
                onFold={() => setFolded(!folded)}
                onMeasure={setPanelH}
              />
            )}
            {r && ui.ask && <FloatingAsk key="ask" spec={spec} why focusKey={focusKey} />}
          </AnimatePresence>
        </div>

        <motion.section
          ref={section}
          aria-label="Stage"
          className="glass absolute inset-x-0 top-0"
          style={{ height: vh }}
          initial={origin ? { clipPath: hole(origin, 18), backgroundColor: WELL } : false}
          animate={{ clipPath: hole(view, r ? 20 : 0), backgroundColor: r ? PANEL : BG }}
          transition={glide}
        >
          {ui.grid && <div aria-hidden className="backdrop-editor absolute inset-0" />}
          <Slot key={spec.id} stage={main} rect={mineAt} from={origin} whole={!r} instant={instant} ghosts={trailing ? ghosts : []} tag={both ? "Yours" : undefined} />
          {both && <Slot key={`${spec.id}.badly`} stage={other} rect={badlyAt} whole instant={instant} tag="Badly tuned" />}
        </motion.section>

        <AnimatePresence>
          {strip && (
            <DockPanel key="dock" rect={face === "ask" ? { ...strip, y: strip.y + strip.h - BAR, h: BAR } : strip} vh={vh} instant={instant} face={face} glow={busy || listening} inset={!!r}>
              {face === "ask" && <AskBar spec={spec} focusKey={focusKey} />}
              {face === "timeline" && <Timeline spec={spec} stage={main} values={values} transport={transport} small={small} />}
              {face === "strip" && <TimelineStrip stage={main} values={values} transport={transport} small={small} onOpen={r ? undefined : () => setUI({ timeline: true })} />}
            </DockPanel>
          )}
        </AnimatePresence>
        {strip && face === "ask" && (
          <div className="absolute z-30" style={{ left: strip.x, width: strip.w, bottom: vh - strip.y - strip.h + BAR }}>
            <AskThread spec={spec} onMeasure={setAskH} />
          </div>
        )}

        {/* One piece's words go before the next one's come, so the two are never on the page at once. */}
        <AnimatePresence mode="wait">{r && <Why key={spec.id} spec={spec} page={r} scroller={scroller} />}</AnimatePresence>
      </div>

      {ui.clean && (
        <div className="surface absolute right-4 top-4 z-20 rounded-full opacity-70 transition-opacity focus-within:opacity-100 hover:opacity-100">
          <IconButton label="Bring everything back" keys="H" sound="none" onClick={() => setUI({ clean: false })} className="size-11"><Icon d={GLYPH.shrink} size={18} /></IconButton>
        </div>
      )}
    </main>
  );
}

function DockPanel({ rect, vh, instant, face, glow, inset = false, children }: {
  rect: Rect; vh: number; instant: boolean; face: "ask" | "timeline" | "strip"; glow: boolean; inset?: boolean; children: ReactNode;
}) {
  const place = usePlacement(rect, instant);
  return (
    <motion.div
      data-inset={inset}
      // While reading, it scrolls with the words, under the dial.
      className={`surface absolute left-0 top-0 ${inset ? "z-10" : "z-30"}`}
      style={{ borderRadius: face === "ask" ? BAR / 2 : 24 }}
      {...place}
      initial={{ ...place.initial, y: vh + 24 }}
      exit={{ opacity: 0, y: vh + 24 }}
    >
      <span className="glow" data-on={face === "ask" && glow} />
      <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
        <Swap
          id={face}
          className="absolute top-0"
          style={{ width: rect.w, height: rect.h, left: `calc(50% - ${rect.w / 2}px)` }}
        >
          {children}
        </Swap>
      </div>
    </motion.div>
  );
}
