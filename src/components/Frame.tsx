"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDrive, useInView, useReducedMotion, useStage } from "@/engine/hooks";
import type { Stage } from "@/engine/stage";
import { H, W } from "@/pieces/kit";
import { PIECES } from "@/pieces";
import type { Values } from "@/specs/types";
import { sized } from "./playground/arrange";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Scales a piece's 360 by 240 box to fill whatever it is put in. */
export function Frame({ stage, max = 2.2, ghost = 0 }: { stage: Stage<any>; max?: number; ghost?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const { View } = stage.piece;

  useIso(() => {
    const el = outer.current!;
    const fit = () => {
      const { area, k } = sized(stage.piece, el.clientWidth, el.clientHeight, max);
      if (!k) return;
      stage.zoom = k;
      inner.current!.style.transform = `translate(-50%, -50%) scale(${k}) translate(${W / 2 - area.x - area.w / 2}px, ${H / 2 - area.y - area.h / 2}px)`;
      stage.paint();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    if (!ghost) stage.attachFade(inner.current);
    return () => ro.disconnect();
  }, [stage, max, ghost]);

  return (
    <div ref={outer} className="absolute inset-0 overflow-hidden" inert={ghost > 0} style={ghost ? { opacity: ghost } : undefined}>
      <div ref={inner} className="absolute left-1/2 top-1/2">
        <View stage={stage} />
      </div>
    </div>
  );
}

function Running({ id, values, active }: { id: string; values: Values; active: boolean }) {
  const stage = useStage(PIECES[id], values);
  const reduced = useReducedMotion();
  useDrive(active, (dt) => {
    if (reduced && stage.mode === "demo") return;
    stage.advance(dt);
  });
  const arrive = () => {
    stage.guest = true;
    stage.takeOver();
  };
  const leave = () => {
    stage.guest = false;
    stage.letGo();
  };
  return (
    <div
      className="absolute inset-0"
      onPointerEnter={(e) => e.pointerType === "mouse" && arrive()}
      onPointerLeave={(e) => e.pointerType === "mouse" && leave()}
      onFocus={arrive}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && leave()}
    >
      <Frame stage={stage} />
    </div>
  );
}

/** A piece that plays itself while on screen and hands over when you arrive. */
export function LivePiece({ id, values }: { id: string; values: Values }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (inView) setSeen(true);
  }, [inView]);
  return (
    <div ref={ref} className="relative size-full">
      {seen && <Running id={id} values={values} active={inView} />}
    </div>
  );
}
