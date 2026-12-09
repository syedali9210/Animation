"use client";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/engine/hooks";
import { clamp, lerp, norm } from "@/engine/math";
import { COUNT, ENTRIES, NOTES } from "@/lib/manifesto";
import { getUI } from "@/lib/ui";
import { Icon } from "@/pieces/kit";
import { column, drawRing, fadeAbove, place, ruler, useStack } from "./dial";
import { Header } from "./Header";
import { FigureView, LINK } from "./ManifestoFigures";
import { GLYPH } from "./ui";

const N = ENTRIES.length;
const STEP = 360 / N;
const HEADER = 76;
const pad = (i: number) => String(i + 1).padStart(2, "0");
const urlFor = (i: number) => (i < 0 ? "/keyframes" : `/keyframes/${ENTRIES[i].id}`);
const sizeOf = (el: HTMLElement | null): [number, number] => [el?.offsetWidth ?? 0, el?.offsetHeight ?? 0];
const NAV = `The ${COUNT.toLowerCase()} decisions`;

/**
 * The manifesto as a dial. From far away it reads as the whole method round a clock. Scroll, and the first decision
 * comes up from the bottom while the dial comes in close, until the top of the ring is a ruler across the page. From
 * then on it's one decision a screen: when one ends, the next comes up from the bottom, and the dial turns one step
 * with it.
 */
export function Manifesto({ initial }: { initial?: string }) {
  const start = initial ? ENTRIES.findIndex((e) => e.id === initial) : -1;
  const reduced = useReducedMotion();
  const [at, setAt] = useState(start);
  /** On a phone there's only room round the dial for the numbers, so the names are listed under it. */
  const [compact, setCompact] = useState(false);
  const [ready, setReady] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const all = useRef<HTMLButtonElement>(null);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  const notes = useRef<(HTMLSpanElement | null)[]>([]);

  /* Everything a frame needs, kept out of React so a frame never re-renders anything. */
  const m = useRef({
    sizes: [] as [number, number][],
    noteSizes: [] as [number, number][],
    introH: 0,
    /** On a phone, where the list under the dial starts on the page. */
    listAt: null as number | null,
    hover: null as number | null,
    compact: false,
    far: { R0: 120, cy0: 300, inside: true, tw: 240, th: 120 },
  });

  const { goTo, measure, live } = useStack({
    scroller: root,
    wrap,
    sections,
    reduced,
    initial: start,
    onAt: (i) => {
      setAt(i);
      if (location.pathname !== urlFor(i)) history.replaceState(history.state, "", urlFor(i));
    },

    /* From far away the dial sits round the title, or under it on a phone, with the list under that. */
    before: (w, h) => {
      const M = m.current;
      const small = w < 640;
      if (small !== M.compact) {
        M.compact = small;
        setCompact(small);
      }
      M.sizes = labels.current.map(sizeOf);
      M.noteSizes = notes.current.map(sizeOf);
      const widest = small ? 28 : Math.max(24, ...M.sizes.map(([lw]) => lw));
      const R0 = clamp(Math.min(w / 2 - widest - 40, (h - HEADER) / 2 - 100), 64, 290);
      const inside = R0 >= 150;
      const tw = inside ? R0 * 1.42 : Math.min(w - 48, 420);
      if (title.current) title.current.style.width = `${tw}px`;
      const th = title.current?.offsetHeight ?? 120;
      const cy0 = inside ? HEADER + (h - HEADER) / 2 - 4
        : small ? HEADER + th + 40 + 62 + R0
        : HEADER + th + 40 + (h - HEADER - th - 40) / 2;
      M.far = { R0, cy0, inside, tw, th };

      if (layer.current) layer.current.style.height = `${h}px`;
      const { under } = ruler(w, h);
      if (band.current) {
        band.current.style.height = `${under}px`;
        band.current.style.background = fadeAbove(under);
      }
      // Padding, not a margin: a margin would fold through the intro and push the whole page down.
      if (list.current) list.current.style.paddingTop = `${cy0 + R0 + 86}px`;
      M.listAt = small ? cy0 + R0 + 86 : null;
      const it = intro.current;
      if (it) {
        it.style.minHeight = `${h}px`;
        M.introH = it.offsetHeight;
      }
    },

    draw: (f) => {
      const M = m.current, { w, h, s } = f;
      const z = clamp(f.zoom, 0, 1);
      const minor = lerp(11, 24, z), major = lerp(24, 36, z);
      const { R0, cy0, inside, tw, th } = M.far;
      const shift = clamp(s, 0, M.introH - h);
      const R = R0 * Math.pow(f.R / R0, z);
      const top = lerp(cy0 - R0 - shift, f.top, z);
      const cx = w / 2, cy = top + R;
      const current = f.p >= 0.5 ? ((Math.round(f.turn) % N) + N) % N : null;
      // Nothing is drawn over the words: the dial gives way to the column, from the top of the first words under it,
      // which on a phone is the list.
      const col = column(w);
      const words = M.listAt ?? f.F[0] ?? h;
      const keep = { x0: col.x - 12, x1: col.x + col.width + 12, y: Math.max(f.under, words - s) - 12 };

      drawRing(
        { paths: paths.current, labels: labels.current, sizes: M.sizes },
        { w, h, cx, cy, R, deg: -f.turn * STEP, n: N, lit: M.hover ?? current, minor, major, keep },
      );

      /* Close up, the margin notes come out: where the ideas came from. */
      const close = M.compact ? 0 : norm(z, 0.55, 0.9);
      NOTES.forEach((n, i) => {
        const el = notes.current[i];
        if (!el) return;
        const deg = (ENTRIES.findIndex((e) => e.id === n.by) - f.turn) * STEP + n.at;
        place(el, M.noteSizes[i] ?? [0, 0], { w, h, cx, cy, r: R + major + 8, deg, keep, fade: close });
      });

      // The title and the list are for far away. They're gone before the dial is close.
      const far = clamp(1 - z * 2.4, 0, 1).toFixed(3);
      const t = title.current;
      if (t) {
        const y = inside ? cy - th / 2 : HEADER + 12 - shift;
        t.style.transform = `translate3d(${(cx - tw / 2).toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        t.style.opacity = far;
      }
      if (list.current) list.current.style.opacity = far;
      if (band.current) {
        band.current.style.opacity = z.toFixed(3);
        // Over the band, a click would land on words you can't see.
        band.current.style.pointerEvents = z > 0.5 ? "auto" : "none";
      }
      const a = all.current;
      if (a) {
        const near = norm(z, 0.75, 1);
        a.style.opacity = near.toFixed(3);
        a.style.visibility = near === 0 ? "hidden" : "";
      }
    },
  });

  /* A label that shows its name, or stops showing it, is a different size. */
  useLayoutEffect(() => {
    m.current.sizes = labels.current.map(sizeOf);
    live.current.dirty = true;
  }, [at, compact, live]);
  /* The list under the dial only exists on a phone, and it sets where the first decision starts. */
  useLayoutEffect(() => measure(), [compact, measure]);
  useEffect(() => setReady(true), []);

  /* To a decision, and the reading goes with it: focus moves to its title, or back to the page's own. */
  const jump = useCallback((i: number) => {
    goTo(i);
    requestAnimationFrame(() => {
      const to = i < 0 ? heading.current : document.getElementById(`${ENTRIES[i].id}-title`);
      to?.focus({ preventScroll: true });
    });
  }, [goTo]);

  /* The arrows step through the decisions, and Escape goes back to all of them. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if ((e.target as Element).closest?.("input, textarea, select, [contenteditable], [role=slider], [role=radiogroup], [role=tablist]")) return;
      const ui = getUI();
      if (ui.sidebar || ui.ask) return;
      const now = live.current.at;
      if (e.key === "Escape") {
        if (now < 0) return;
        e.preventDefault();
        jump(-1);
        return;
      }
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const next = clamp(now + by, -1, N - 1);
      if (!by || next === now) return;
      e.preventDefault();
      jump(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [jump, live]);

  const hover = (i: number | null) => {
    m.current.hover = i;
    live.current.dirty = true;
  };

  return (
    <div ref={root} className="paper fixed inset-0 overflow-y-auto overflow-x-hidden [overflow-anchor:none]">
      <div className="sticky top-0 z-40 h-0"><Header /></div>

      {/* The dial, over the page. It stays put while the page scrolls under it. */}
      <div className="pointer-events-none sticky top-0 z-20 h-0">
        <div ref={layer} className={`absolute inset-x-0 top-0 h-dvh overflow-clip transition-opacity duration-200 ${ready ? "" : "opacity-0"}`}>
          <div ref={band} aria-hidden className="absolute inset-x-0 top-0 opacity-0" />
          <svg aria-hidden className="absolute inset-0 size-full" fill="none" strokeLinecap="round">
            <path ref={(el) => void (paths.current[0] = el)} stroke="currentColor" strokeOpacity={0.16} strokeWidth={1} />
            <path ref={(el) => void (paths.current[1] = el)} stroke="currentColor" strokeOpacity={0.78} strokeWidth={1.15} />
            <path ref={(el) => void (paths.current[2] = el)} className="text-live" stroke="currentColor" strokeWidth={1.5} />
          </svg>

          <div ref={title} className="absolute left-0 top-0 text-center">
            <h1 ref={heading} tabIndex={-1} className="font-serif text-[clamp(26px,3.2vw,36px)] italic leading-[1.1] tracking-[-0.015em] outline-none">Keyframes</h1>
            <p className="mx-auto max-w-[32ch] pt-3 text-copy leading-relaxed text-soft">How I make an animation: {COUNT.toLowerCase()} decisions, in the order I make them. Scroll to read them, or pick one.</p>
          </div>

          <nav aria-label={NAV} aria-hidden={compact || undefined}>
            <ol>
              {ENTRIES.map((e, i) => (
                <li key={e.id}>
                  <button
                    ref={(el) => void (labels.current[i] = el)}
                    type="button"
                    aria-current={at === i ? "step" : undefined}
                    tabIndex={compact ? -1 : 0}
                    onClick={() => jump(i)}
                    onPointerEnter={() => hover(i)}
                    onPointerLeave={() => hover(null)}
                    onFocus={() => hover(i)}
                    onBlur={() => hover(null)}
                    className="pointer-events-auto absolute left-0 top-0 max-w-[7.5rem] rounded-md px-1.5 py-1 text-center font-serif italic leading-[1.25] text-ink transition-colors duration-150 data-lit:text-live"
                  >
                    <span className={compact && at !== i ? "sr-only" : "block text-copy [text-wrap:balance]"}>{e.label}</span>
                    <span className="block text-note tabular-nums">{pad(i)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <button
            ref={all}
            type="button"
            aria-keyshortcuts="Escape"
            title={`All ${COUNT.toLowerCase()} (Esc)`}
            onClick={() => jump(-1)}
            style={{ top: HEADER + 4 }}
            className="press pointer-events-auto invisible absolute left-3 flex h-9 items-center gap-2 rounded-full px-2 text-copy text-soft opacity-0 hover:text-ink"
          >
            <Icon d={GLYPH.out} size={16} width={2} />
            All<span className={compact ? "sr-only" : ""}> {COUNT.toLowerCase()}</span>
          </button>

          <div aria-hidden>
            {NOTES.map((n, i) => (
              <span
                key={n.label}
                ref={(el) => void (notes.current[i] = el)}
                className="invisible absolute left-0 top-0 max-w-[8rem] text-center font-serif italic leading-[1.25] text-faint"
              >
                <span className="block text-[14px]">{n.label}</span>
                <span className="block text-[12px] tabular-nums">{n.year}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* As tall as the screen, so the first decision starts at the bottom edge. On a phone it holds the list too. */}
      <div ref={intro}>
        {compact && (
          <ol ref={list} aria-label={NAV} className="grid grid-cols-2 gap-x-4 px-6 pb-12">
            {ENTRIES.map((e, i) => (
              <li key={e.id}>
                <button type="button" onClick={() => jump(i)} className="press flex w-full gap-2 py-2 text-left font-serif text-copy italic leading-snug">
                  <span className="tabular-nums text-faint">{pad(i)}</span>
                  {e.label}
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div ref={wrap}>
        {ENTRIES.map((e, i) => (
          <article
            key={e.id}
            ref={(el) => void (sections.current[i] = el)}
            aria-labelledby={`${e.id}-title`}
          >
            <div className="mx-auto w-full max-w-[680px] px-5 pb-24 pt-5">
              <h2 id={`${e.id}-title`} tabIndex={-1} className="font-serif text-[clamp(26px,3vw,32px)] italic leading-[1.15] tracking-[-0.01em] outline-none">{e.title}</h2>
              <div className="pt-6"><FigureView figure={e.figure} live={Math.abs(i - at) <= 1} /></div>
              <div className="space-y-4 pt-7 text-[16px] leading-[1.7] text-soft">
                {e.body.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
              </div>
              {e.from && <p className="pt-5 text-copy leading-relaxed text-faint">From {e.from}</p>}
              {e.link && <p className="pt-5 text-copy"><Link href={e.link.href} className={LINK}>{e.link.label}</Link></p>}
              {i === N - 1 && (
                <nav aria-label="After the last decision" className="mt-14 flex flex-wrap gap-x-2 gap-y-1 border-t border-line pt-4 font-serif text-[16px] italic">
                  <button type="button" onClick={() => jump(-1)} className="press -ml-2 rounded-md px-2 py-1.5 text-soft hover:text-ink">Back to all {COUNT.toLowerCase()}</button>
                  <Link href="/" className="press rounded-md px-2 py-1.5 text-soft hover:text-ink">See the pieces</Link>
                </nav>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
