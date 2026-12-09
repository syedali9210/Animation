"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";
import { useFrame, useMode } from "@/engine/hooks";
import { clamp } from "@/engine/math";
import { scriptOf, Stage } from "@/engine/stage";
import { tick } from "@/engine/ticker";
import { setUI, useUI } from "@/lib/ui";
import { Icon, ICON } from "@/pieces/kit";
import { preset } from "@/specs";
import type { Spec, Values } from "@/specs/types";
import { GLYPH, IconButton, Segmented } from "../ui";
import { LANE } from "./arrange";

const SAMPLES = 280;
const SPEEDS = [["0.25", "¼×"], ["0.5", "½×"], ["1", "1×"]] as const;

export interface Transport {
  scrub: (t: number) => void;
  jump: (t: number) => void;
  replay: () => void;
}

/** Values over the loop, squeezed into a 1000 by 100 box. */
interface Scale { lo: number; hi: number }
const scaleOf = (...lists: ArrayLike<number>[]): Scale => {
  let lo = Infinity, hi = -Infinity;
  for (const l of lists) for (let i = 0; i < l.length; i++) {
    if (l[i] < lo) lo = l[i];
    if (l[i] > hi) hi = l[i];
  }
  if (hi - lo < 1e-4) return { lo: lo - 1, hi: hi + 1 };
  return { lo, hi };
};
const up = (v: number, s: Scale) => 88 - ((v - s.lo) / (s.hi - s.lo)) * 76;
const draw = (l: ArrayLike<number>, s: Scale) => {
  let d = "";
  for (let i = 0; i < l.length; i++) d += `${i ? "L" : "M"}${((i / (l.length - 1)) * 1000).toFixed(1)} ${up(l[i], s).toFixed(2)}`;
  return d;
};

/** One thing that moves, drawn over the whole loop, with a dot where it is now. */
function Lane({ stage, span, index, mine, tuned, live }: {
  stage: Stage<any>; /** How long the loop is. */ span: number; index: number; mine: Float32Array; tuned: Float32Array | null; live: boolean;
}) {
  const track = stage.piece.tracks[index];
  const base = useMemo(() => (tuned ? scaleOf(mine, tuned) : scaleOf(mine)), [mine, tuned]);
  const d = useMemo(() => draw(mine, base), [mine, base]);
  const reference = useMemo(() => (tuned ? draw(tuned, base) : null), [tuned, base]);
  const dot = useRef<HTMLSpanElement>(null);
  const played = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const hand = useRef<{ t: number; v: number }[]>([]);

  useEffect(() => {
    hand.current = [];
  }, [live, stage]);

  useFrame(stage, () => {
    const v = track.read(stage.sim);
    let p = clamp(stage.t / span, 0, 1);
    let y = up(v, base);
    if (stage.mode === "live") {
      // Your own hands, drawn as you move.
      const now = performance.now() / 1000;
      const h = hand.current;
      h.push({ t: now, v });
      while (h.length && now - h[0].t > span) h.shift();
      const s = { lo: Math.min(base.lo, ...h.map((x) => x.v)), hi: Math.max(base.hi, ...h.map((x) => x.v)) };
      const x = (t: number) => ((t - h[0].t) / span) * 1000;
      trail.current?.setAttribute("d", h.map((q, i) => `${i ? "L" : "M"}${x(q.t).toFixed(1)} ${up(q.v, s).toFixed(2)}`).join(""));
      p = (now - h[0].t) / span;
      y = up(v, s);
    }
    dot.current!.style.left = `${p * 100}%`;
    dot.current!.style.top = `${clamp(y, 3, 97)}%`;
    if (played.current) played.current.style.clipPath = `inset(-8px ${(1 - p) * 100}% -8px 0)`;
  });

  const svg = "absolute inset-0 size-full overflow-visible";
  return (
    <div className="relative border-t border-ink/5" style={{ height: LANE.track }}>
      <div className={`absolute inset-x-0 inset-y-1 transition-opacity ${live ? "opacity-25" : ""}`}>
        <svg aria-hidden viewBox="0 0 1000 100" preserveAspectRatio="none" className={svg}>
          {reference && <path d={reference} vectorEffect="non-scaling-stroke" className="fill-none stroke-faint" strokeWidth={1.25} strokeDasharray="1 4" strokeLinecap="round" />}
          <path d={d} vectorEffect="non-scaling-stroke" className="fill-none stroke-ink/25" strokeWidth={1.5} strokeLinejoin="round" />
        </svg>
        {!live && (
          <div ref={played} className="absolute inset-0">
            <svg aria-hidden viewBox="0 0 1000 100" preserveAspectRatio="none" className={svg}>
              <path d={`${d}L1000 100L0 100Z`} className="fill-live/[0.07]" />
              <path d={d} vectorEffect="non-scaling-stroke" className="fill-none stroke-live" strokeWidth={2} strokeLinejoin="round" />
            </svg>
          </div>
        )}
      </div>
      {live && (
        <svg aria-hidden viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-x-0 inset-y-1 h-[calc(100%-8px)] w-full overflow-visible">
          <path ref={trail} vectorEffect="non-scaling-stroke" className="fill-none stroke-live" strokeWidth={2} strokeLinejoin="round" />
        </svg>
      )}
      <div className="pointer-events-none absolute inset-x-0 inset-y-1">
        <span ref={dot} aria-hidden className="absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-live ring-2 ring-panel" />
      </div>
    </div>
  );
}

function Reading({ stage, index }: { stage: Stage<any>; index: number }) {
  const track = stage.piece.tracks[index];
  const ref = useRef<HTMLSpanElement>(null);
  useFrame(stage, () => {
    const text = track.show(track.read(stage.sim));
    if (ref.current!.textContent !== text) ref.current!.textContent = text;
  });
  return (
    <div className="flex flex-col justify-center border-t border-transparent" style={{ height: LANE.track }}>
      <span className="truncate text-note leading-tight text-soft">{track.label}</span>
      <span ref={ref} className="truncate font-mono text-note leading-tight text-live" />
    </div>
  );
}

function Clock({ stage, span, short = false }: { stage: Stage<any>; span: number; short?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const live = useMode(stage) === "live";
  useFrame(stage, () => {
    if (stage.mode === "demo") ref.current!.textContent = stage.t.toFixed(2);
  });
  return (
    <p className="whitespace-nowrap font-mono text-note text-faint">
      <span ref={ref} className={live ? "hidden" : "text-live"} />
      {live ? <span className="text-live">You’re driving</span> : short ? " s" : ` / ${span.toFixed(2)} s`}
    </p>
  );
}

/** Frame rate, so you can check the motion and not just admire it. */
function Rate() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const frames: number[] = [];
    let shown = 0;
    return tick((dt, now) => {
      if (dt > 0.5) return void (frames.length = 0);
      frames.push(dt);
      if (frames.length > 60) frames.shift();
      if (now - shown < 500 || frames.length < 20) return;
      shown = now;
      ref.current!.textContent = String(Math.round(frames.length / frames.reduce((a, b) => a + b, 0)));
    });
  }, []);
  return <p className="whitespace-nowrap font-mono text-note text-faint"><span ref={ref}>60</span> fps</p>;
}

export function PlayButton() {
  const playing = useUI((s) => s.playing);
  return (
    <IconButton label={playing ? "Pause" : "Play"} keys="Space" sound={playing ? "pause" : "play"} className="size-9 bg-fill text-ink" onClick={() => setUI({ playing: !playing })}>
      {playing ? (
        <Icon d={GLYPH.pause} size={18} width={3} />
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" width={18} height={18} fill="currentColor" className="translate-x-px"><path d={GLYPH.play} /></svg>
      )}
    </IconButton>
  );
}

const atEvent = (e: PointerEvent, el: HTMLElement) => {
  const b = el.getBoundingClientRect();
  return clamp((e.clientX - b.left) / b.width, 0, 1);
};

/** The timeline, for a keyboard or a screen reader. */
function Scrubber({ range, duration, scrub }: { range: RefObject<HTMLInputElement | null>; duration: number; scrub: (t: number) => void }) {
  return <input ref={range} type="range" className="sr-only" aria-label="Scrub the loop" min={0} max={duration} step={1 / 60} defaultValue={0} onChange={(e) => scrub(+e.target.value)} />;
}
const tell = (range: HTMLInputElement, t: number) => {
  range.value = String(t);
  range.setAttribute("aria-valuetext", `${t.toFixed(2)} seconds`);
};

/** Folded up: just the transport and a line to scrub. */
export function TimelineStrip({ stage, values, transport, small, onOpen }: { stage: Stage<any>; values: Values; transport: Transport; small: boolean; onOpen?: () => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const { duration, marks } = scriptOf(stage.piece, values);
  useFrame(stage, () => {
    line.current!.style.width = `${(stage.t / duration) * 100}%`;
    tell(range.current!, stage.t);
  });
  const to = (e: PointerEvent<HTMLDivElement>) => transport.scrub(atEvent(e, bar.current!) * duration);
  return (
    <div className="flex h-full items-center gap-2 px-2">
      <PlayButton />
      <IconButton label="Replay" keys="R" sound="replay" onClick={transport.replay}><Icon d={ICON.again} size={17} width={2} /></IconButton>
      <div
        className="relative h-9 min-w-0 flex-1 cursor-ew-resize touch-none rounded-full has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-ink"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); to(e); }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && to(e)}
      >
        <Scrubber range={range} duration={duration} scrub={transport.scrub} />
        <div ref={bar} aria-hidden className="absolute inset-x-1 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-lifted">
          <div ref={line} className="h-full rounded-full bg-live" />
          {marks.map(([t]) => <span key={t} className="absolute top-0 h-full w-0.5 bg-panel" style={{ left: `${(t / duration) * 100}%` }} />)}
        </div>
      </div>
      {!small && <Clock stage={stage} span={duration} />}
      {onOpen && <IconButton label="Open timeline" keys="T" sound="none" onClick={onOpen}><Icon d={GLYPH.down} size={18} width={2} className="rotate-180" /></IconButton>}
    </div>
  );
}

/**
 * Cause and effect. The top lane is what happens; the lanes under it are what that sets moving,
 * drawn from the same simulation the stage runs, so turning a knob redraws them.
 */
export function Timeline({ spec, stage, values, transport, small }: {
  spec: Spec; stage: Stage<any>; values: Values; transport: Transport; small: boolean;
}) {
  const { piece } = stage;
  const { tracks } = piece;
  const { duration, marks } = scriptOf(piece, values);
  const speed = useUI((s) => s.speed);
  const ghosts = useUI((s) => s.ghosts);
  const grid = useUI((s) => s.grid);
  const compare = useUI((s) => s.compare);
  const live = useMode(stage) === "live";
  const [step, setStep] = useState(-1);
  const at = useRef(-1);
  const plot = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const press = useRef<{ x: number; step: number; moved: boolean } | null>(null);

  const changed = spec.params.some((p) => p.key !== "case" && values[p.key] !== p.tuned);
  const mine = useMemo(() => Stage.record(piece, values, SAMPLES), [piece, values]);
  const tuned = useMemo(() => Stage.record(piece, { ...preset(spec, "tuned"), case: values.case }, SAMPLES), [piece, spec, values.case]);

  useFrame(stage, () => {
    const demo = stage.mode === "demo";
    head.current!.style.left = `${(stage.t / duration) * 100}%`;
    head.current!.style.opacity = demo ? "1" : "0";
    tell(range.current!, stage.t);
    const i = demo ? marks.findLastIndex(([t]) => stage.t >= t) : -1;
    if (i !== at.current) {
      at.current = i;
      setStep(i);
    }
  });

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const on = (e.target as Element).closest<HTMLElement>("[data-step]");
    press.current = { x: e.clientX, step: on ? +on.dataset.step! : -1, moved: false };
    if (!on) transport.scrub(atEvent(e, plot.current!) * duration);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p) return;
    if (Math.abs(e.clientX - p.x) > 4) p.moved = true;
    if (p.moved || p.step < 0) transport.scrub(atEvent(e, plot.current!) * duration);
  };
  const end = () => {
    const p = press.current;
    press.current = null;
    if (p && !p.moved && p.step >= 0) transport.jump(marks[p.step][0]);
  };

  const gutter = small ? "w-24" : "w-32";
  return (
    <section aria-label="Timeline" className="flex h-full flex-col px-3">
      <header className="flex shrink-0 items-center gap-1" style={{ height: LANE.head }}>
        <PlayButton />
        <IconButton label="Replay" keys="R" sound="replay" onClick={transport.replay}><Icon d={ICON.again} size={17} width={2} /></IconButton>
        <div className="pl-2"><Clock stage={stage} span={duration} short={small} /></div>
        <p className="min-w-0 flex-1 truncate px-4 text-center text-note text-faint max-lg:invisible">
          {live ? "Your own motion, as you make it" : changed ? "The dotted line is how it was tuned" : "What happens on top, what it moves below"}
        </p>
        {!small && <Rate />}
        {!small && piece.ghosts && (
          <IconButton label="Show where it was" pressed={ghosts} disabled={compare} onClick={() => setUI({ ghosts: !ghosts })}><Icon d={GLYPH.ghosts} size={17} /></IconButton>
        )}
        {!small && <IconButton label="Grid" pressed={grid} onClick={() => setUI({ grid: !grid })}><Icon d={GLYPH.grid} size={17} /></IconButton>}
        <Segmented label="Speed" size="sm" value={String(speed)} onChange={(v) => setUI({ speed: +v })} options={SPEEDS.map(([value, label]) => ({ value: value as string, label }))} />
        <IconButton label="Fold timeline" keys="T" onClick={() => setUI({ timeline: false })}><Icon d={GLYPH.down} size={18} width={2} /></IconButton>
      </header>

      <div className="flex min-h-0 flex-1 gap-3">
        <div className={`shrink-0 pl-1 ${gutter}`}>
          <div style={{ height: LANE.ruler }} />
          {marks.length > 0 && (
            <p className="flex items-center text-note text-soft" style={{ height: LANE.steps }}>{piece.who ?? "You"}</p>
          )}
          {tracks.map((t, i) => <Reading key={`${spec.id}.${t.label}`} stage={stage} index={i} />)}
        </div>

        <div className="relative min-w-0 flex-1 rounded-lg has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-4 has-[input:focus-visible]:outline-ink">
          <Scrubber range={range} duration={duration} scrub={transport.scrub} />
          <div ref={plot} className="relative h-full cursor-ew-resize touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            <div aria-hidden className="relative" style={{ height: LANE.ruler }}>
              {Array.from({ length: Math.ceil(duration - 0.3) }, (_, s) => (
                <span key={s} className="absolute bottom-1.5 font-mono text-xs leading-none text-faint" style={{ left: `${(s / duration) * 100}%` }}>
                  <span className="absolute bottom-0 left-0 whitespace-nowrap">{s === 0 ? "0" : `${s} s`}</span>
                </span>
              ))}
            </div>

            {marks.length > 0 && (
              <div className="relative" style={{ height: LANE.steps }}>
                {marks.map(([t, label], i) => {
                  const until = marks[i + 1]?.[0] ?? duration;
                  return (
                    <button
                      key={t}
                      type="button"
                      data-step={i}
                      aria-current={step === i ? "step" : undefined}
                      aria-label={`${label}, at ${t} seconds`}
                      title={label}
                      onClick={(e) => e.detail === 0 && transport.jump(t)}
                      className="absolute inset-y-0.5 overflow-hidden rounded-lg px-2.5 text-left text-note font-medium text-soft transition-colors bg-fill hover:bg-lifted hover:text-ink aria-[current]:bg-chosen aria-[current]:text-on-chosen aria-[current]:shadow-chosen"
                      style={{ left: `${(t / duration) * 100}%`, width: `calc(${((until - t) / duration) * 100}% - 2px)` }}
                    >
                      <span className="block truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative">
              {marks.map(([t]) => (
                <span key={t} aria-hidden className="absolute inset-y-0 w-px bg-ink/[0.07]" style={{ left: `${(t / duration) * 100}%` }} />
              ))}
              {tracks.map((t, i) => (
                <Lane key={`${spec.id}.${t.label}`} stage={stage} span={duration} index={i} mine={mine[i]} tuned={changed ? tuned[i] : null} live={live} />
              ))}
            </div>

            <div ref={head} aria-hidden className="pointer-events-none absolute bottom-0 top-2 z-20 w-0.5 -translate-x-1/2 bg-live">
              <span className="absolute -left-[5px] top-0 h-3 w-3 rounded-[3px_3px_6px_6px] bg-live" />
            </div>
          </div>
        </div>
      </div>
      <div style={{ height: LANE.foot }} />
    </section>
  );
}
