"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Values } from "@/specs/types";
import { motion } from "./spring";
import { Stage, type Piece, type Sim } from "./stage";
import { tick } from "./ticker";

const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Runs after every simulated frame. Write styles here; never set state. */
export function useFrame(stage: Stage<any>, cb: () => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useIsoLayout(() => {
    const run = () => ref.current();
    run();
    return stage.onFrame(run);
  }, [stage]);
}

export function useStage<S extends Sim>(piece: Piece<S>, values: Values) {
  const stage = useMemo(() => {
    const s = new Stage(piece, { ...values });
    s.seek(s.script.poster);
    return s;
  }, [piece]);
  useIsoLayout(() => {
    stage.setValues(values);
    stage.paint();
  }, [stage, values]);
  return stage;
}

/** Drives one or more stages while `active`. */
export function useDrive(active: boolean, advance: (dt: number) => void) {
  const ref = useRef(advance);
  ref.current = advance;
  useEffect(() => {
    if (!active) return;
    return tick((dt) => ref.current(dt));
  }, [active]);
}

const query = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const m = window.matchMedia(query);
  const run = () => {
    motion.reduced = m.matches;
    cb();
  };
  motion.reduced = m.matches;
  m.addEventListener("change", run);
  return () => m.removeEventListener("change", run);
}
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useInView<T extends HTMLElement>(margin = "120px") {
  const ref = useRef<T>(null);
  const [inView, set] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => set(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return [ref, inView] as const;
}

export function useMode(stage: Stage<any>) {
  return useSyncExternalStore(
    (cb) => stage.onMode(cb),
    () => stage.mode,
    () => "demo" as const,
  );
}
