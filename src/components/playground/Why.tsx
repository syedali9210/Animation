"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useReducedMotion } from "@/engine/hooks";
import { clamp, EASE_OUT } from "@/engine/math";
import { settleTime, toDamping, toStiffness } from "@/engine/spring";
import { show } from "@/lib/agent";
import { follow, getUI, openWhy, setUI } from "@/lib/ui";
import { PIECES } from "@/pieces";
import { preset, SPECS } from "@/specs";
import { ruleById } from "@/specs/rules";
import type { Spec } from "@/specs/types";
import { CURVE, CurveGlyph } from "../curves";
import { column, drawRing, fadeAbove, ruler, useStack } from "../dial";
import { LivePiece } from "../Frame";
import { LEAD, type reading } from "./arrange";

const RISE = {
  hidden: { opacity: 0, y: 16, filter: "blur(6px)" },
  shown: { opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" }, transition: { type: "spring", visualDuration: 0.45, bounce: 0 } },
} as const;
const FADE = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { duration: 0.22, ease: EASE_OUT } },
} as const;
const LINK = "text-ink underline decoration-ink/25 decoration-1 underline-offset-4 hover:decoration-ink";
const pad = (i: number) => String(i + 1).padStart(2, "0");
const sizeOf = (el: HTMLElement | null): [number, number] => [el?.offsetWidth ?? 0, el?.offsetHeight ?? 0];

function numbers(spec: Spec) {
  const rows: [string, string][] = spec.params.filter((p) => !p.inCurve && p.type === "number").map((p) => [p.label, show(p, p.tuned)]);
  const of = (k: string) => spec.params.find((p) => p.key === k)!.tuned as number;
  if (spec.curve?.kind === "bezier") rows.push([spec.curve.title, spec.curve.keys.map(of).join(", ")]);
  if (spec.curve?.kind === "spring") {
    const r = of(spec.curve.response), z = of(spec.curve.damping);
    rows.push(["Settles in", `${settleTime(r, z).toFixed(2)} s`], ["Stiffness, damping", `${Math.round(toStiffness(r))}, ${+toDamping(r, z).toFixed(1)}`]);
  }
  return rows;
}

/** The badly made one, playing in the middle of the paragraph about it. Off screen, it's only the frame. */
function WrongNumbers({ spec, height, live }: { spec: Spec; height: number; live: boolean }) {
  const values = useMemo(() => preset(spec, "villain"), [spec]);
  return (
    <figure className="pt-5">
      <div data-dark className="relative overflow-hidden rounded-[20px] bg-panel" style={{ height }}>
        {live && <LivePiece id={spec.id} values={values} />}
      </div>
      <figcaption className="pt-3 text-sm text-faint">The same piece with every number in the wrong place.</figcaption>
    </figure>
  );
}

/** Every way it can go wrong, and what it does about it. Pick one and it plays. */
function Cases({ spec, height, live }: { spec: Spec; height: number; live: boolean }) {
  const { cases = [], alsoCases } = spec.explainer;
  const [at, setAt] = useState(cases[0].id);
  const values = useMemo(() => ({ ...preset(spec, "tuned"), case: at }), [spec, at]);
  const id = useId();
  // Whatever goes wrong, it's usually at the bottom of the phone that you do something about it.
  const room = PIECES[spec.id].room, tall = room && room.h > room.w ? 0.72 * room.h : 0;
  return (
    <>
      <div data-dark className="relative mb-3 overflow-hidden rounded-[20px] bg-panel" style={{ height: Math.max(height, tall) }}>
        {live && <LivePiece id={spec.id} values={values} />}
      </div>
      <div role="radiogroup" aria-label="Edge cases">
        {cases.map((c) => (
          <label key={c.id} className="group/case block cursor-pointer border-b border-ink/8 py-3">
            <span className="flex items-center gap-3">
              <input type="radio" name={id} checked={c.id === at} onChange={() => setAt(c.id)} aria-labelledby={`${id}-${c.id}`} aria-describedby={`${id}-${c.id}-what`} className="size-2 shrink-0 appearance-none rounded-full bg-ink/20 outline-none ring-offset-4 ring-offset-bg transition-colors duration-150 checked:bg-ink focus-visible:ring-2 focus-visible:ring-ink group-hover/case:bg-ink/50 group-hover/case:checked:bg-ink" />
              <span id={`${id}-${c.id}`} className="leading-normal text-soft underline-offset-4 transition-colors duration-150 group-hover/case:text-ink group-has-checked/case:text-ink group-has-focus-visible/case:text-ink group-has-focus-visible/case:underline">{c.title}</span>
            </span>
            <span className="grid grid-rows-[0fr] pl-5 transition-[grid-template-rows] duration-200 ease-out group-has-checked/case:grid-rows-[1fr] motion-reduce:transition-none">
              <span id={`${id}-${c.id}-what`} className="overflow-hidden text-pretty"><span className="block pt-1">{c.body}</span></span>
            </span>
          </label>
        ))}
      </div>
      {alsoCases && <p className="pt-5">{alsoCases}</p>}
    </>
  );
}

/** The motion spec: what sets each thing off, what you see, and how it moves. */
function Beats({ beats }: { beats: NonNullable<Spec["explainer"]["beats"]> }) {
  return (
    <>
      <ol>
        {beats.map((b) => (
          <li key={b.at + b.what} className="grid gap-x-6 gap-y-0.5 border-b border-ink/8 py-3 sm:grid-cols-[8.5rem_1fr]">
            <p className="leading-normal text-soft">{b.at}</p>
            <div>
              <p className="text-pretty leading-normal">{b.what}</p>
              <p className="pt-1 font-mono text-copy leading-normal tabular-nums text-soft">{b.how}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="pt-3 text-sm text-faint">Springs are response, then damping. Distances are in points.</p>
    </>
  );
}

/** What moves, and the curve the chart gives it. */
function Curves({ list }: { list: NonNullable<Spec["explainer"]["curves"]> }) {
  return (
    <>
      <p>
        Every curve here comes from the same chart, asked in the same order. Does it need to move at all? Can a hand catch
        it halfway, or does it have a fixed start and finish? Does it stand for time? Is it changing from one thing into
        another, arriving, or leaving? <Link href="/manifesto/curve" className={LINK}>See the chart</Link>.
      </p>
      <ul className="pt-3">
        {list.map((c) => (
          <li key={c.what} className="grid gap-x-6 gap-y-0.5 border-b border-ink/8 py-3 sm:grid-cols-[8.5rem_1fr]">
            <p className="flex items-center gap-2.5 leading-normal text-soft">
              <CurveGlyph curve={c.curve} />
              {CURVE[c.curve].label}
            </p>
            <div>
              <p className="text-pretty leading-normal">{c.what}</p>
              <p className="pt-1 text-pretty leading-normal text-soft">{c.because}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** A section's title, and what goes in it. Whether its pieces should be running is decided as it's drawn. */
type Section = [title: string, content: (live: boolean) => ReactNode];

/**
 * The piece told as a short film, set as an essay under the same dial as the manifesto. It opens on the piece itself
 * and the moment it's for. After that it's one section a screen: when one ends, the next comes up from the bottom and
 * the dial turns a step with it. The problem gets the first third, because the answer only lands if the problem felt
 * real.
 */
export function Why({ spec, page, scroller }: {
  spec: Spec;
  page: ReturnType<typeof reading>;
  scroller: RefObject<HTMLElement | null>;
}) {
  const e = spec.explainer;
  const story = e.story;
  const next = SPECS[(SPECS.indexOf(spec) + 1) % SPECS.length];
  const reduced = useReducedMotion();
  const base = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const secs = useRef<(HTMLElement | null)[]>([]);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  const m = useRef({ sizes: [] as [number, number][], hover: null as number | null });
  const [at, setAt] = useState(0);

  const sections = useMemo<Section[]>(() => {
    const idea = `${spec.tagline}. ${e.what}`;
    const wrong = (live: boolean) => <><p>{e.villain}</p><WrongNumbers spec={spec} height={page.view.h} live={live} /></>;
    const reasons = e.why.map((w): Section => [w.title, () => <p>{w.body}</p>]);
    const craft: Section[] = [
      ...(e.curves ? [["Which curve, and why", () => <Curves list={e.curves!} />] as Section] : []),
      ...(e.cases ? [["Edge cases", (live: boolean) => <Cases spec={spec} height={page.view.h} live={live} />] as Section] : []),
      ...(e.beats ? [["Beat by beat", () => <Beats beats={e.beats!} />] as Section] : []),
    ];
    const built: Section = ["How it’s built", () => <p>{e.how} <button type="button" className={LINK} onClick={() => { openWhy(false); setUI({ side: "code" }); }}>Read the code</button>.</p>];
    const figures: Section[] = [
      ["The numbers", () => (
        <dl>
          {numbers(spec).map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-6 border-b border-ink/8 py-2 last:border-0">
              <dt>{label}</dt>
              <dd className="text-right font-mono text-copy tabular-nums text-soft">{value}</dd>
            </div>
          ))}
        </dl>
      )],
      ["Rules it follows", () => (
        <ul className="space-y-1">
          {spec.rules.map((r) => <li key={r}><Link href={`/rules#${r}`} className={LINK}>{ruleById(r).title}</Link></li>)}
        </ul>
      )],
    ];
    // Before there's a story, it reads the way it always did: done badly, then the reasons.
    if (!story) return [["Done badly", wrong], ...reasons, ...craft, built, ["Behind the scenes", () => <p>{e.behind}</p>], ...figures];
    return [
      ["Who lives with it", () => <p>{story.world}</p>],
      ["How it grows", () => <p>{story.grows}</p>],
      ["The obvious fix", () => <p>{story.turn}</p>],
      ["The idea", () => <p>{idea}</p>],
      ...reasons,
      ...craft,
      ["Behind the scenes", (live) => <><p>{e.behind}</p><div className="pt-5">{wrong(live)}</div></>],
      built,
      ...figures,
      ["Into their day", () => <p>{story.day}</p>],
      ["The business win", () => <><p>{story.win.goal}</p><p className="pt-3"><span className="text-soft">The number that would show it:</span> {story.win.measure}</p></>],
      ["The open question", () => <p>{story.ask}</p>],
    ];
  }, [spec, e, story, page.view.h]);
  const titles = [story ? "Where it starts" : "Overview", ...sections.map(([title]) => title)];
  const n = titles.length;
  const step = 360 / n;

  const { goTo, live } = useStack({
    scroller,
    wrap,
    sections: secs,
    reduced,
    // A new piece starts at its top.
    initial: 0,
    onAt: (i) => setAt(Math.max(0, i)),
    before: (w, h) => {
      m.current.sizes = labels.current.map(sizeOf);
      const { under } = ruler(w, h);
      if (layer.current) layer.current.style.height = `${h}px`;
      if (band.current) {
        band.current.style.height = `${under}px`;
        band.current.style.background = fadeAbove(under);
      }
    },
    draw: (f) => {
      const col = column(f.w);
      drawRing(
        { paths: paths.current, labels: labels.current, sizes: m.current.sizes },
        {
          w: f.w, h: f.h, cx: f.w / 2, cy: f.top + f.R, R: f.R,
          deg: -f.turn * step, n,
          lit: m.current.hover ?? clamp(Math.round(f.turn), 0, n - 1),
          minor: 24, major: 36,
          keep: { x0: col.x - 12, x1: col.x + col.width + 12, y: f.under - 12 },
        },
      );
    },
  });

  /* To a section, and the reading goes with it. */
  const jump = useCallback((i: number) => {
    goTo(i);
    requestAnimationFrame(() => document.getElementById(`${base}-${i}`)?.focus({ preventScroll: true }));
  }, [goTo, base]);

  /* The arrows step through the sections, the same as on the manifesto. */
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return;
      if ((ev.target as Element).closest?.("input, textarea, select, [contenteditable], [role=slider], [role=radiogroup], [role=tablist]")) return;
      const ui = getUI();
      if (ui.sidebar || ui.ask) return;
      const by = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
      const now = Math.max(0, live.current.at);
      const to = clamp(now + by, 0, n - 1);
      if (!by || to === now) return;
      ev.preventDefault();
      jump(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [jump, live, n]);

  const hover = (i: number | null) => {
    m.current.hover = i;
    live.current.dirty = true;
  };

  return (
    <motion.article
      aria-label={`Why it works: ${spec.name}`}
      className="pointer-events-none relative text-base leading-[1.75] sm:text-lead"
      initial="hidden"
      animate="shown"
      exit={{ opacity: 0, transition: { duration: 0.16, ease: [0.55, 0, 1, 0.45] } }}
      variants={{ shown: { transition: { delayChildren: 0.1, staggerChildren: 0.04 } } }}
    >
      {/* The dial, over the page. It stays put while the words scroll under it. */}
      <div className="sticky top-0 z-[15] h-0">
        <motion.div ref={layer} variants={FADE} className="absolute inset-x-0 top-0 h-dvh overflow-clip">
          <div ref={band} aria-hidden className="pointer-events-auto absolute inset-x-0 top-0" />
          <svg aria-hidden className="absolute inset-0 size-full" fill="none" strokeLinecap="round">
            <path ref={(el) => void (paths.current[0] = el)} stroke="currentColor" strokeOpacity={0.16} strokeWidth={1} />
            <path ref={(el) => void (paths.current[1] = el)} stroke="currentColor" strokeOpacity={0.6} strokeWidth={1.15} />
            <path ref={(el) => void (paths.current[2] = el)} className="text-live" stroke="currentColor" strokeWidth={1.5} />
          </svg>
          <nav aria-label="On this page">
            <ol>
              {titles.map((t, i) => (
                <li key={t}>
                  <button
                    ref={(el) => void (labels.current[i] = el)}
                    type="button"
                    aria-current={at === i ? "step" : undefined}
                    onClick={() => jump(i)}
                    onPointerEnter={() => hover(i)}
                    onPointerLeave={() => hover(null)}
                    onFocus={() => hover(i)}
                    onBlur={() => hover(null)}
                    className="pointer-events-auto absolute left-0 top-0 max-w-[7.5rem] rounded-md px-1.5 py-1 text-center font-serif italic leading-[1.25] text-soft transition-colors duration-150 hover:text-ink data-lit:text-live"
                  >
                    <span className="block text-copy [text-wrap:balance]">{t}</span>
                    <span className="block text-note tabular-nums">{pad(i)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </motion.div>
      </div>

      <div ref={wrap}>
        <section ref={(el) => void (secs.current[0] = el)} aria-labelledby={`${base}-0`}>
          <div className="mx-auto w-full max-w-[680px] px-5 pb-16" style={{ paddingTop: page.figure.y - LEAD.title }}>
            {/* Above the figure there's one line, of a fixed height, so the stage knows where the figure goes before it's drawn. */}
            <motion.h1 variants={RISE} id={`${base}-0`} tabIndex={-1} className="copyable pointer-events-auto truncate leading-9 text-faint outline-none" style={{ height: LEAD.title }}>
              {spec.name} <span aria-hidden>·</span> {spec.shelf}
            </motion.h1>
            {/* The stage draws the piece here. */}
            <div aria-hidden style={{ height: page.figure.h }} />
            <motion.p variants={RISE} className="copyable pointer-events-auto pt-8">{story ? story.moment : `${spec.tagline}. ${e.what}`}</motion.p>
          </div>
        </section>

        {sections.map(([title, content], k) => {
          const i = k + 1;
          return (
            <section
              key={title}
              ref={(el) => void (secs.current[i] = el)}
              aria-labelledby={`${base}-${i}`}
              className="pointer-events-auto"
            >
              <div className="mx-auto w-full max-w-[680px] px-5 pb-16 pt-5">
                <h2 id={`${base}-${i}`} tabIndex={-1} className="pb-2 font-normal text-faint outline-none">{title}</h2>
                <div className="copyable">{content(Math.abs(i - at) <= 1)}</div>
                {i === n - 1 && (
                  <nav aria-label="After this piece" className="mt-20 grid gap-6 border-t border-ink/8 pt-5 sm:grid-cols-2">
                    <div>
                      <p className="pb-1 text-faint">Next</p>
                      <a href={`/why/${next.id}`} onClick={follow(`/why/${next.id}`)} className={LINK}>{next.name}</a>
                    </div>
                    <div>
                      <p className="pb-1 text-faint">The method</p>
                      <Link href="/manifesto" className={LINK}>How I make an animation</Link>
                    </div>
                  </nav>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </motion.article>
  );
}
