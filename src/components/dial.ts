import { animate } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { clamp, EASE_IN_OUT, norm } from "@/engine/math";
import { Spring } from "@/engine/spring";
import { tick } from "@/engine/ticker";

/*
 * A dial that reads a page of sections, one screen each. The page scrolls the way any page does: nothing is pinned and
 * nothing covers anything. When a section's last line is up, the next one comes up from the bottom edge, fading in as
 * it arrives, and the one before goes on up under the dial. The dial is tied to that same scroll: one
 * section's arrival is one step of the dial, so the two move together and neither animates on its own. Only a jump,
 * from a click or a key, is smoothed.
 */

/** Every entry gets this many marks round the ring, and the first of them is long. */
export const EVERY = 10;
/** How far up its way a section is when it's fully there, as a share of the screen it has to cross. */
const ARRIVE = 0.55;
/** How soft a section starts when a jump brings it in, in pixels. */
const BLUR = 6;
export const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Close up, the top of the ring runs across the page like a ruler. On a wide screen the ring comes down past the sides
 * of the column, so the words stop under where it does: they're gone before they get in among the ticks.
 */
export function ruler(w: number, h: number) {
  const top = clamp(h * 0.24, 150, 196);
  const R = clamp(w * 0.78, 560, 1400);
  const half = column(w).width / 2 + 12;
  const meet = top + R - Math.sqrt(R * R - half * half);
  return { top, under: Math.round(Math.max(top + 52, meet + 16)), R };
}

/** The words fade out over the 40px above where a section stops, so the one you're reading is never touched. */
export const fadeAbove = (under: number) => `linear-gradient(var(--color-bg) ${under - 44}px, transparent ${under - 4}px)`;

/** The reading column every section shares: 640 wide at most, with 20 either side on a phone. */
export function column(w: number) {
  const width = Math.min(640, w - 40);
  return { x: (w - width) / 2, width };
}

export interface Frame {
  w: number;
  h: number;
  /** How far the page has scrolled. */
  s: number;
  /** How far through the sections, straight from the scroll: 0 is before the first, n with the last one in place. */
  p: number;
  /** How close up the dial is, 0 to 1. */
  zoom: number;
  /** How many steps the dial has turned. */
  turn: number;
  top: number;
  under: number;
  R: number;
  /** Where each section starts on the page. */
  F: number[];
}

/** Where an element starts on the page, counted from the top of whatever scrolls it. Sticky offsets don't count. */
function pageTop(el: HTMLElement, scroller: HTMLElement) {
  return el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

interface Options {
  scroller: RefObject<HTMLElement | null>;
  /** What holds the sections. Nothing else goes in it. */
  wrap: RefObject<HTMLElement | null>;
  sections: RefObject<(HTMLElement | null)[]>;
  reduced: boolean;
  /** Before the sections are measured, for anything above them that sets where they start. */
  before?: (w: number, h: number) => void;
  draw: (f: Frame) => void;
  /** The section you're in, or -1 before the first one. */
  onAt?: (i: number) => void;
  /** The section to start in. */
  initial?: number;
}

export function useStack(options: Options) {
  const o = useRef(options);
  o.current = options;
  const live = useRef({
    w: 0, h: 0, top: 0, under: 0, R: 0, avail: 1,
    F: [] as number[],
    H: [] as number[],
    s: -1,
    p: 0,
    zoom: new Spring(0),
    turn: new Spring(0),
    /** A click or a key moved the page a long way, so the dial is let go to get there on a spring. */
    jumping: false,
    /** The jump was interrupted, so it catches up quickly, then follows the scroll exactly again. */
    catching: false,
    dirty: true,
    at: -2,
    seen: [] as string[],
    run: null as { stop: () => void } | null,
  });

  const measure = useCallback(() => {
    const L = live.current, { scroller, wrap, sections, before } = o.current;
    const el = scroller.current, box = wrap.current;
    if (!el || !box) return;
    // Keep your place: the same section, the same distance into it.
    const s = el.scrollTop;
    let anchor = -1;
    L.F.forEach((F, i) => { if (F <= s + L.under) anchor = i; });
    const into = anchor >= 0 ? s - L.F[anchor] : 0;

    L.w = el.clientWidth;
    L.h = el.clientHeight;
    const r = ruler(L.w, L.h);
    L.top = r.top;
    L.under = r.under;
    L.R = r.R;
    L.avail = Math.max(1, L.h - r.under);
    before?.(L.w, L.h);
    const list = sections.current ?? [];
    // At least the room under the ruler each, so the next one is just off the bottom edge while you read this one.
    for (const sec of list) if (sec) sec.style.minHeight = `${L.avail}px`;
    let y = pageTop(box, el);
    L.H = list.map((sec) => sec?.offsetHeight ?? 0);
    L.F = L.H.map((H) => {
      const at = y;
      y += H;
      return at;
    });
    if (anchor >= 0) {
      const to = L.F[anchor] + into;
      if (Math.abs(to - el.scrollTop) > 0.5) el.scrollTop = to;
    }
    L.dirty = true;
  }, []);

  /* Sizes change with the window, the fonts and whatever the sections hold. */
  useLayoutEffect(() => {
    const L = live.current, { scroller, wrap, sections, initial } = o.current;
    measure();
    if (initial !== undefined && initial >= 0 && scroller.current) {
      scroller.current.scrollTop = Math.max(0, L.F[initial] - L.under);
    }
    let pending = 0;
    const later = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(later);
    if (scroller.current) ro.observe(scroller.current);
    if (wrap.current) ro.observe(wrap.current);
    for (const s of sections.current ?? []) if (s) ro.observe(s);
    document.fonts?.ready.then(later);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(pending);
    };
  }, [measure]);

  /* One frame: read the scroll, work out where the dial should be, and draw. */
  useLayoutEffect(() => {
    const L = live.current;
    const frame = (dt: number) => {
      const { scroller, sections, reduced, draw, onAt } = o.current;
      const el = scroller.current;
      if (!el || !L.w) return;
      const s = el.scrollTop;
      if (s !== L.s) {
        L.s = s;
        L.dirty = true;
      }
      const t = L.F.map((F) => clamp((s + L.h - F) / L.avail, 0, 1));
      L.p = t.reduce((a, b) => a + b, 0);
      L.zoom.target = clamp(L.p, 0, 1);
      L.turn.target = Math.max(L.p, 1) - 1;
      const moving = !L.zoom.done || !L.turn.done;
      if (!L.dirty && !moving) return;
      L.dirty = false;

      if (reduced || (!L.jumping && !L.catching)) {
        L.zoom.jump(L.zoom.target);
        L.turn.jump(L.turn.target);
      } else {
        const step = Math.min(dt, 1 / 30);
        // No bounce: where the dial points is a fact about the page, not a gesture.
        const response = L.jumping ? 0.34 : 0.08;
        L.zoom.step(step, response, 1);
        L.turn.step(step, response, 1);
        if (L.zoom.done && L.turn.done) L.jumping = L.catching = false;
      }

      /*
       * The one coming up from the bottom fades in over the first part of its way, and is all there well before it gets
       * to the top, so you can start reading it while it's still moving. Ease-out, because it's arriving. Only opacity:
       * it changes on every frame of a scroll, so it has to stay cheap.
       */
      const list = sections.current ?? [];
      list.forEach((sec, i) => {
        if (!sec) return;
        const a = norm(t[i], 0, ARRIVE);
        const k = 1 - (1 - a) ** 3;
        const key = Math.round(k * 100);
        if (`${key}` === L.seen[i]) return;
        L.seen[i] = `${key}`;
        sec.style.opacity = key >= 100 ? "" : k.toFixed(3);
      });

      const at = clamp(Math.round(L.p) - 1, -1, list.length - 1);
      if (at !== L.at) {
        L.at = at;
        onAt?.(at);
      }
      draw({ w: L.w, h: L.h, s, p: L.p, zoom: L.zoom.x, turn: L.turn.x, top: L.top, under: L.under, R: L.R, F: L.F });
    };
    frame(0);
    return tick(frame);
  }, []);

  /* Scrolling by hand takes over from a jump at once. */
  useEffect(() => {
    const el = o.current.scroller.current;
    if (!el) return;
    const L = live.current;
    const mine = () => {
      L.run?.stop();
      L.run = null;
      if (L.jumping) {
        L.jumping = false;
        L.catching = true;
      }
    };
    const keys = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) mine();
    };
    el.addEventListener("wheel", mine, { passive: true });
    el.addEventListener("touchstart", mine, { passive: true });
    el.addEventListener("pointerdown", mine, { passive: true });
    window.addEventListener("keydown", keys);
    return () => {
      el.removeEventListener("wheel", mine);
      el.removeEventListener("touchstart", mine);
      el.removeEventListener("pointerdown", mine);
      window.removeEventListener("keydown", keys);
    };
  }, []);

  /**
   * To a section, or to before the first one with -1. Next door, the page scrolls there and the section slides in the
   * way it would by hand. Further than that, the page is already there and the dial turns to catch up.
   */
  const goTo = useCallback((i: number) => {
    const L = live.current, { scroller, wrap, reduced } = o.current;
    const el = scroller.current;
    if (!el) return;
    L.run?.stop();
    L.run = null;
    const to = i < 0 ? 0 : Math.max(0, L.F[i] - L.under);
    if (Math.abs(to - el.scrollTop) < 1) return;
    if (reduced) {
      el.scrollTop = to;
      return;
    }
    const near = Math.abs(i + 1 - L.p) <= 1.05 && Math.abs(to - el.scrollTop) <= L.h * 1.5;
    if (near) {
      L.run = animate(el.scrollTop, to, { duration: 0.3, ease: EASE_IN_OUT, onUpdate: (y) => void (el.scrollTop = y) });
      return;
    }
    el.scrollTop = to;
    // The ring is round, so it turns the short way: a full turn further on looks the same.
    const list = o.current.sections.current ?? [];
    const n = list.length || 1;
    L.turn.x += n * Math.round((Math.max(i, 0) - L.turn.x) / n);
    L.jumping = true;
    L.catching = false;
    // The page is already there, so the words come into focus where they are while the dial turns to them.
    const into = i < 0 ? wrap.current : list[i];
    into?.animate(
      [{ opacity: 0, filter: `blur(${BLUR}px)` }, { opacity: 1, filter: "blur(0px)" }],
      { duration: 260, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
  }, []);

  return { goTo, measure, live };
}

export interface Ring {
  paths: (SVGPathElement | null)[];
  labels: (HTMLElement | null)[];
  sizes: [number, number][];
}

/** Where the dial gives way to the words under it. */
export interface Keep {
  x0: number;
  x1: number;
  y: number;
}

/**
 * A label sits just past the end of its mark, on whichever side faces out. Going off the edge of the screen it fades,
 * and it's gone before it would be cut, so nothing ever shows in half. Returns how much of it shows, 0 to 1.
 */
export function place(el: HTMLElement | null, [bw, bh]: [number, number], at: { w: number; h: number; cx: number; cy: number; r: number; deg: number; keep?: Keep; fade?: number }) {
  if (!el) return 0;
  const a = rad(at.deg);
  const ux = Math.sin(a), uy = -Math.cos(a);
  const x = at.cx + ux * at.r + (ux * bw) / 2 - bw / 2;
  const y = at.cy + uy * at.r + (uy * bh) / 2 - bh / 2;
  const k = at.keep;
  const kept = !!k && y + bh > k.y && x + bw > k.x0 && x < k.x1;
  const room = Math.min(x, at.w - x - bw, at.h - y - bh);
  const shown = kept ? 0 : clamp(room / 16, 0, 1) * (at.fade ?? 1);
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  el.style.opacity = shown === 1 ? "" : shown.toFixed(3);
  el.style.visibility = shown === 0 ? "hidden" : "";
  return shown;
}

/** The marks and the labels round the ring. */
export function drawRing(ring: Ring, o: {
  w: number; h: number; cx: number; cy: number; R: number;
  /** Degrees the whole ring is turned. */
  deg: number;
  n: number;
  lit: number | null;
  minor: number;
  major: number;
  keep?: Keep;
}) {
  const { w, h, cx, cy, R, deg, n, lit, minor, major, keep } = o;
  const marks = n * EVERY;
  const off = (x: number, y: number) => x < -40 || x > w + 40 || y < -40 || y > h + 40;
  const kept = (x: number, y: number) => !!keep && y > keep.y && x > keep.x0 && x < keep.x1;
  let dMinor = "", dMajor = "", dLit = "";
  for (let k = 0; k < marks; k++) {
    const a = rad(k * (360 / marks) + deg);
    const sx = Math.sin(a), sy = -Math.cos(a);
    const big = k % EVERY === 0;
    const r0 = big ? R - 6 : R, r1 = R + (big ? major : minor);
    const x0 = cx + sx * r0, y0 = cy + sy * r0, x1 = cx + sx * r1, y1 = cy + sy * r1;
    if ((off(x0, y0) && off(x1, y1)) || kept(x0, y0) || kept(x1, y1)) continue;
    const seg = `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    if (big && k / EVERY === lit) dLit += seg;
    else if (big) dMajor += seg;
    else dMinor += seg;
  }
  ring.paths[0]?.setAttribute("d", dMinor);
  ring.paths[1]?.setAttribute("d", dMajor);
  ring.paths[2]?.setAttribute("d", dLit);
  for (let i = 0; i < n; i++) {
    const el = ring.labels[i];
    place(el, ring.sizes[i] ?? [0, 0], { w, h, cx, cy, r: R + major + 8, deg: i * (360 / n) + deg, keep });
    el?.toggleAttribute("data-lit", i === lit);
  }
}
