"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useInView, useReducedMotion } from "@/engine/hooks";
import { bezier, EASE_IN, EASE_IN_OUT, EASE_OUT, type Bezier } from "@/engine/math";
import { toDamping, toStiffness } from "@/engine/spring";
import { tick } from "@/engine/ticker";
import type { Figure } from "@/lib/manifesto";
import { preset, specById } from "@/specs";
import { ruleById } from "@/specs/rules";
import { frameworkLabel, type CurveUse, type Spec, type Values } from "@/specs/types";
import { MotionLine } from "./Code";
import { CURVE, CurveGlyph } from "./curves";
import { LivePiece } from "./Frame";

export const LINK = "underline decoration-ink/20 decoration-1 underline-offset-4 hover:decoration-ink";
const CARD = "rounded-[22px] bg-panel shadow-card";

/** A screen set into the paper. The pieces were made for a dark stage, so they get one. Off screen, it's only the glass. */
function Screen({ id, values, label, live }: { id: string; values: Values; label: string; live: boolean }) {
  return (
    <div data-dark role="img" aria-label={label} className="relative aspect-[3/2] overflow-hidden rounded-[22px] bg-bg shadow-screen">
      {live && <LivePiece id={id} values={values} />}
    </div>
  );
}

/** One figure per entry. `live` is whether it's near enough to the screen to be worth running. */
export function FigureView({ figure, live }: { figure: Figure; live: boolean }) {
  const spec = "id" in figure ? specById(figure.id) : undefined;
  const values = useMemo<Values>(() => (spec ? preset(spec, "tuned") : {}), [spec]);

  if (figure.kind === "chart") return <Chart />;
  if (figure.kind === "race") return <Race live={live} />;
  if (figure.kind === "numbers") return <Numbers />;
  if (!spec) return null;
  if (figure.kind === "piece") {
    const shown = figure.case ? { ...values, case: figure.case } : values;
    const which = figure.case && spec.params.find((p) => p.key === "case");
    const caseLabel = which && which.type === "select" ? which.options.find((o) => o.value === figure.case)?.label : undefined;
    return (
      <figure>
        <Screen id={spec.id} values={shown} live={live} label={`${spec.name}, running${caseLabel ? `: ${caseLabel}` : ""}`} />
        <figcaption className="pt-3 text-note text-faint">
          {spec.name}{caseLabel ? `, when ${caseLabel.charAt(0).toLowerCase()}${caseLabel.slice(1)}` : ""}.{" "}
          <Link href={`/why/${spec.id}`} className={LINK}>Why it works</Link>
        </figcaption>
      </figure>
    );
  }
  if (figure.kind === "compare") {
    const badly = preset(spec, "villain");
    return (
      <figure>
        <div className="grid grid-cols-2 gap-3">
          {([["Tuned", values], ["Badly tuned", badly]] as const).map(([name, v]) => (
            <div key={name}>
              <Screen id={spec.id} values={v} live={live} label={`${spec.name}, ${name.toLowerCase()}`} />
              <p className="pt-2 text-note text-faint">{name}</p>
            </div>
          ))}
        </div>
        <figcaption className="pt-2 text-note text-faint">
          {spec.name}, twice. <Link href={`/play/${spec.id}`} className={LINK}>Try it yourself</Link>
        </figcaption>
      </figure>
    );
  }
  if (figure.kind === "lint") return <Lint spec={spec} />;
  return (
    <figure data-dark className="space-y-4 rounded-[22px] bg-bg p-5 shadow-screen">
      {(["react", "react-native", "swiftui"] as const).filter((f) => spec.line[f]).map((f) => (
        <div key={f}>
          <p className="pb-1 text-note text-faint">{frameworkLabel(f)}</p>
          <MotionLine spec={spec} framework={f} values={values} />
        </div>
      ))}
      <figcaption className="text-note text-faint">{spec.name}, as it ships.</figcaption>
    </figure>
  );
}

function Lint({ spec }: { spec: Spec }) {
  const badly = preset(spec, "villain");
  return (
    <figure data-dark className="rounded-[22px] bg-bg p-5 font-mono text-note leading-relaxed text-soft shadow-screen">
      <figcaption className="pb-3 text-faint">{spec.name}, with the numbers it usually ships with</figcaption>
      <ul className="space-y-2">
        {spec.checks.map((c) => {
          const ok = c.ok(badly);
          return (
            <li key={`${c.rule}.${c.key}`} className="grid grid-cols-[1.25rem_1fr] gap-x-1">
              <span aria-hidden className={ok ? "text-faint" : "text-live"}>{ok ? "✓" : "✕"}</span>
              <span><span className="sr-only">{ok ? "Passes: " : "Fails: "}</span>{ok ? ruleById(c.rule).title : c.say(badly)}</span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/* The chart, in the order it's asked. Each question either settles the curve or hands on to the next one. */
const ASK: { q: string; when: "Yes" | "No"; curve: CurveUse; next: "Yes" | "No" }[] = [
  { q: "Is it needed?", when: "No", curve: "none", next: "Yes" },
  { q: "Does it have a fixed start and end?", when: "No", curve: "spring", next: "Yes" },
  { q: "Does it stand for time?", when: "Yes", curve: "linear", next: "No" },
  { q: "Is one thing turning into another?", when: "Yes", curve: "ease-in-out", next: "No" },
  { q: "Is it arriving?", when: "Yes", curve: "ease-out", next: "No" },
];

function Answer({ when, curve }: { when?: "Yes" | "No"; curve: CurveUse }) {
  return (
    <p className="flex items-center gap-2.5 max-sm:pl-4 max-sm:pt-2">
      <span className="w-10 shrink-0 text-note text-faint">{when ?? ""}{when && <><span aria-hidden> →</span><span className="sr-only">:</span></>}</span>
      <span className="flex items-center gap-2.5 whitespace-nowrap rounded-full bg-raised py-1.5 pl-2.5 pr-3.5 font-serif text-copy italic">
        <CurveGlyph curve={curve} className="h-4 w-7 text-ink" />
        {CURVE[curve].label}
      </span>
    </p>
  );
}

function Chart() {
  return (
    <figure className={`${CARD} p-5 sm:p-6`}>
      <ol aria-label="Picking a curve" className="text-copy leading-snug">
        {ASK.map((a) => (
          <li key={a.q}>
            <div className="grid items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <p className="rounded-[12px] border border-line bg-bg/40 px-3.5 py-2.5">{a.q}</p>
              <Answer when={a.when} curve={a.curve} />
            </div>
            <p className="flex h-9 items-stretch gap-2.5 pl-5 text-note text-faint">
              <span aria-hidden className="w-px bg-line" />
              <span className="self-center">{a.next}<span className="sr-only">, next question.</span></span>
            </p>
          </li>
        ))}
        <li className="grid items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <p className="rounded-[12px] border border-dashed border-line px-3.5 py-2.5 text-soft">So it’s leaving</p>
          <Answer curve="ease-in" />
        </li>
      </ol>
      <figcaption className="pt-5 text-note text-faint">The chart every curve on this site comes from.</figcaption>
    </figure>
  );
}

/* Six curves over the same 300 milliseconds, played four times slower. */
const SLOW = 4;
const SPAN = 0.3;
/** Long enough for the spring to settle. */
const END = 0.7;

/** The toggle's own spring, read off its tuned numbers. */
function toggleSpring() {
  const toggle = specById("toggle")!;
  const tuned = (k: string) => toggle.params.find((p) => p.key === k)!.tuned as number;
  return { response: tuned("response"), damping: tuned("damping") };
}

/** Where a spring from 0 to 1 is after t seconds. Worked out, not stepped, so it draws the same with Reduce Motion on. */
function springAt({ response, damping: z }: { response: number; damping: number }) {
  const w = (2 * Math.PI) / response, wd = w * Math.sqrt(1 - z * z);
  return (t: number) => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}

function lanes(spring: { response: number; damping: number }) {
  const eased = (b: Bezier) => {
    const f = bezier(b);
    return (t: number) => f(Math.min(1, t / SPAN));
  };
  return [
    { curve: "none" as const, at: () => 1 },
    { curve: "spring" as const, at: springAt(spring) },
    { curve: "linear" as const, at: (t: number) => Math.min(1, t / SPAN) },
    { curve: "ease-in-out" as const, at: eased(EASE_IN_OUT) },
    { curve: "ease-out" as const, at: eased(EASE_OUT) },
    { curve: "ease-in" as const, at: eased(EASE_IN) },
  ];
}

function Race({ live }: { live: boolean }) {
  const reduced = useReducedMotion();
  const spring = useMemo(toggleSpring, []);
  const all = useMemo(() => lanes(spring), [spring]);
  const dots = useRef<(HTMLSpanElement | null)[]>([]);
  const [ref, inView] = useInView<HTMLElement>("0px");
  const [runs, setRuns] = useState(0);
  const played = useRef(false);

  /* It plays once when it comes into view, and again whenever you ask. */
  useEffect(() => {
    if (inView && live && !played.current && !reduced) {
      played.current = true;
      setRuns((n) => n + 1);
    }
  }, [inView, live, reduced]);

  useEffect(() => {
    const put = (t: number) => all.forEach((l, i) => dots.current[i]?.style.setProperty("--p", String(l.at(t))));
    if (!runs || reduced) return put(END);
    let t = 0;
    put(0);
    const stop = tick((dt) => {
      t = Math.min(t + dt / SLOW, END);
      put(t);
      if (t >= END) stop();
    });
    return stop;
  }, [runs, reduced, all]);

  return (
    <figure ref={ref} className={`${CARD} p-5 sm:p-6`}>
      <ul className="space-y-3.5">
        {all.map((l, i) => (
          <li key={l.curve} className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <p className="flex items-center gap-2.5 font-serif text-copy italic leading-tight">
              <CurveGlyph curve={l.curve} className="h-4 w-7 text-ink" />
              {CURVE[l.curve].label}
            </p>
            <div aria-hidden className="relative h-6">
              <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
              {Array.from({ length: 11 }, (_, k) => (
                <span
                  key={k}
                  className="absolute top-1/2 size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-faint/45"
                  style={{ left: `calc(5px + ${l.at((k / 10) * SPAN) * 100}% - ${l.at((k / 10) * SPAN) * 10}px)` }}
                />
              ))}
              <span
                ref={(el) => void (dots.current[i] = el)}
                className="absolute top-1/2 size-[10px] -translate-y-1/2 rounded-full bg-live"
                style={{ left: "calc(var(--p, 0) * (100% - 10px))" }}
              />
            </div>
          </li>
        ))}
      </ul>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-5 text-note text-faint">
        <span>The same 300 milliseconds, four times slower. The spring is the toggle’s: {spring.response} seconds, damping {spring.damping}.</span>
        {!reduced && (
          <button type="button" onClick={() => setRuns((n) => n + 1)} className="press -mr-2 rounded-full px-2 py-1 text-soft hover:text-ink">
            Play again
          </button>
        )}
      </figcaption>
    </figure>
  );
}

/** What “fast” means here, as numbers anyone can check. Read off the code, so they can't drift from it. */
function Numbers() {
  const press = specById("press")!, toggle = specById("toggle")!;
  const tuned = (s: Spec, k: string) => s.params.find((p) => p.key === k)!.tuned as number;
  const spring = (s: Spec) => {
    const r = tuned(s, "response"), z = tuned(s, "damping");
    return { say: `${r} s, damping ${z}`, code: `in code: stiffness ${Math.round(toStiffness(r))}, damping ${toDamping(r, z).toFixed(1)}` };
  };
  const curve = (b: Bezier) => b.join(", ");
  const groups: { title: string; rows: [string, string, string?][] }[] = [
    {
      title: "How long",
      rows: [
        ["A press answers", `${tuned(press, "downMs")} ms`],
        ["Anything you repeat", "under 150 ms"],
        ["A small change", "under 260 ms"],
        ["Anything you start", "300 ms at most"],
      ],
    },
    {
      title: "Eases, as cubic Bézier points",
      rows: [
        ["Ease out", curve(EASE_OUT)],
        ["Ease in", curve(EASE_IN)],
        ["Ease in and out", curve(EASE_IN_OUT)],
      ],
    },
    {
      title: "Springs: how long, then how much bounce",
      rows: [
        ["Press, letting go", spring(press).say, spring(press).code],
        ["Toggle", spring(toggle).say, spring(toggle).code],
      ],
    },
  ];
  return (
    <figure className={`${CARD} px-5 py-2 sm:px-6`}>
      {groups.map((g) => (
        <section key={g.title} className="border-b border-line py-3.5 last:border-0">
          <h3 className="pb-1.5 text-note text-faint">{g.title}</h3>
          <dl>
            {g.rows.map(([k, v, more]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 py-1">
                <dt className="text-copy">{k}</dt>
                <dd className="text-right font-mono text-note tabular-nums text-soft">
                  {v}
                  {more && <span className="block text-faint">{more}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <figcaption className="sr-only">The numbers every piece is held to, read from the code.</figcaption>
    </figure>
  );
}
