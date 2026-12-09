import type { CurveUse } from "@/specs/types";

/**
 * Each curve drawn small, from 0 to 1 over a 28 by 16 box. The easings use the same control points the pieces do,
 * so the drawing is the curve, not a picture of one.
 */
export const CURVE: Record<CurveUse, { label: string; d: string }> = {
  none: { label: "No animation", d: "M1 15H14V1H27" },
  spring: { label: "Spring", d: "M1 15L4.25 11.94 7.5 7.69 10.75 4.67 14 2.9 17.25 1.95 20.5 1.46 23.75 1.22 27 1.1" },
  linear: { label: "Linear", d: "M1 15L27 1" },
  // [0.77, 0, 0.175, 1]
  "ease-in-out": { label: "Ease in and out", d: "M1 15C21.02 15 5.55 1 27 1" },
  // [0.23, 1, 0.32, 1]
  "ease-out": { label: "Ease out", d: "M1 15C6.98 1 9.32 1 27 1" },
  // [0.55, 0, 1, 0.45]
  "ease-in": { label: "Ease in", d: "M1 15C15.3 15 27 8.7 27 1" },
};

export function CurveGlyph({ curve, className = "h-4 w-7" }: { curve: CurveUse; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 28 16" className={`${className} shrink-0 overflow-visible`} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke">
      <path d={CURVE[curve].d} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
