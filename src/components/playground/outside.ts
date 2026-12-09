"use client";
import { useEffect, type RefObject } from "react";
import { motion } from "@/engine/spring";
import { Tape, type Stage } from "@/engine/stage";
import { tick } from "@/engine/ticker";
import { useNative } from "@/lib/native";

const post = (m: unknown) => (window as any).webkit?.messageHandlers?.clay?.postMessage(m);

const round = (n: number) => Math.round(n * 100) / 100;
const box = (r: { x: number; y: number; width: number; height: number }) => [r.x, r.y, r.width, r.height].map(round);

/** The stage's own color. It's written on the page even while the page is glass. */
const hex = (rgb: string) => "#" + (rgb.match(/[\d.]+/g) ?? [0, 0, 0]).slice(0, 3).map((n) => Math.round(+n).toString(16).padStart(2, "0")).join("");

/** `inset(top right bottom left round r)`, however many of those the browser left out, as a rectangle. */
function holeIn(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const [sides, corner] = (getComputedStyle(el).clipPath.match(/inset\((.*)\)/)?.[1] ?? "0px").split(" round ");
  const [t, e = t, b = t, s = e] = sides.split(" ").map(parseFloat);
  return { hole: box({ x: r.x + s, y: r.y + t, width: r.width - s - e, height: r.height - t - b }), corner: round(parseFloat(corner) || 0) };
}

/**
 * In the Mac app, clay is drawn by SwiftUI underneath a page that turns to glass.
 * The page still keeps the clock and takes the presses. Each frame it says what happened and where things are.
 */
export function useOutside({ stage, section, off, veiled }: {
  stage: Stage<any>; section: RefObject<HTMLElement | null>; off: boolean; veiled: boolean;
}) {
  const on = useNative() && !!stage.piece.verbs && !off;

  useEffect(() => {
    if (!on) return;
    const tape = new Tape();
    stage.copyTo(tape);
    let said = "", frames = 0;
    const stop = tick(() => {
      const at = section.current?.querySelector("[data-box]");
      if (!section.current || !at) return;
      const now = {
        on: true, id: stage.piece.id, values: stage.values, backdrop: hex(section.current.style.backgroundColor), live: stage.mode === "live", calm: motion.reduced && stage.mode === "live",
        piece: box(at.getBoundingClientRect()), ...holeIn(section.current), ...stage.look,
        veiled: document.documentElement.dataset.veiled === "true",
      };
      const next = tape.take();
      const saying = JSON.stringify(now);
      if (next.length || saying !== said) post({ ...now, tape: next });
      said = saying;
      // Give the app a few frames to have something there before the page lets you see through it.
      if (++frames === 4) {
        stage.outside = true;
        document.documentElement.dataset.glass = "true";
        stage.paint();
      }
    });
    return () => {
      stop();
      stage.outside = false;
      stage.copyTo(null);
      delete document.documentElement.dataset.glass;
      post({ on: false });
    };
  }, [on, stage]);

  useEffect(() => {
    document.documentElement.dataset.veiled = String(veiled);
  }, [veiled]);
}
