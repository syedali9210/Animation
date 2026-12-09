import type { Area, Piece } from "@/engine/stage";
import { H, W } from "@/pieces/kit";
import { ruler } from "../dial";

/** Where everything sits for a given window, as numbers, so every surface can glide between arrangements. */
export interface Rect { x: number; y: number; w: number; h: number }
export type Side = "properties" | "code" | null;
export type Dock = "timeline" | "ask" | null;

export const GAP = 16;
export const TOP = 76;
export const STRIP = 52;
export const SIDE = { properties: 320, code: 500 };
export const LANE = { head: 48, ruler: 22, steps: 34, track: 42, foot: 12 };
export const timelineHeight = (tracks: number, steps: boolean) =>
  LANE.head + LANE.ruler + (steps ? LANE.steps : 0) + tracks * LANE.track + LANE.foot;
export const isSmall = (vw: number) => vw < 768;

interface Want {
  vw: number; vh: number;
  side: Side; dock: Dock; clean: boolean; compare: boolean;
  /** How tall each would like to be. */
  panelH: number; timelineH: number; askH: number;
  folded: boolean;
}

export function arrange({ vw, vh, side, dock, clean, compare, panelH, timelineH, askH, folded }: Want) {
  if (clean) return { panel: null, dock: null, stage: { x: GAP, y: GAP, w: vw - GAP * 2, h: vh - GAP * 2 } };
  if (isSmall(vw)) return phone({ vw, vh, side, dock, panelH, timelineH, askH, folded });

  const left = GAP;
  const pw = side ? Math.min(SIDE[side], vw - left - GAP) : 0;
  const px = vw - GAP - pw;
  const right = side ? px - GAP : vw - GAP;

  // In a short window the timeline sits beside the panel, so the panel keeps its height.
  const beside = !!side && vh < 880 && right - left >= 560;

  // With only the properties open there is usually room to keep the piece dead center.
  const centered = side === "properties" && !beside && !compare && right - (vw - right) >= 640;
  const x = centered ? vw - right : left;

  let d: Rect | null = null;
  if (dock === "timeline") {
    const end = beside ? right : vw - GAP;
    const w = Math.min(folded ? 560 : 1120, end - left);
    d = { x: (left + end - w) / 2, y: vh - GAP - timelineH, w, h: timelineH };
    // A folded strip has room to sit beside the panel rather than under it.
    if (folded && side && d.x + w > right) d.x = Math.max(left, (left + right - w) / 2);
  } else if (dock === "ask") {
    const w = Math.min(600, right - x);
    d = { x: (x + right - w) / 2, y: vh - GAP - askH, w, h: askH };
  }

  const under = !!d && d.x + d.w > right;
  const room = vh - TOP - GAP - (under ? d!.h + GAP : 0);
  const panel: Rect | null = side ? { x: px, y: TOP, w: pw, h: side === "properties" ? Math.min(panelH, room) : room } : null;

  const floor = dock === "timeline" ? timelineH + GAP * 2 : dock === "ask" ? askH + GAP * 2 : GAP;
  return { panel, dock: d, stage: { x, y: TOP, w: right - x, h: Math.max(80, vh - TOP - floor) } };
}

function phone({ vw, vh, side, dock, panelH, timelineH, askH, folded }: Omit<Want, "clean" | "compare">) {
  const e = 8;
  const w = vw - e * 2;
  let panel: Rect | null = null;
  let d: Rect | null = null;
  // One thing at a time: there isn't room for a sheet and a dock.
  if (side && dock !== "ask") {
    const h = Math.min(side === "properties" ? panelH : vh, Math.round(vh * 0.54));
    panel = { x: e, y: vh - e - h, w, h };
  } else if (dock) {
    const h = dock === "ask" ? Math.min(askH, vh - TOP - 120) : timelineH;
    d = { x: e, y: vh - e - h, w, h };
  }
  const bottom = panel ? panel.y : d ? (dock === "ask" ? vh - e - Math.min(d.h, vh * 0.5) : d.y) : vh;
  return { panel, dock: d, stage: { x: e, y: TOP, w, h: Math.max(80, bottom - TOP - e) } };
}

/** While reading, what sits between the dial and the figure: the title, on one line. */
export const LEAD = { title: 56 };

/**
 * For reading. One column of words down the middle, under the dial. The stage shrinks into a figure in that column,
 * with its transport along the bottom edge. Everything above the figure has a fixed height, so where it goes is known
 * before anything is drawn, and it never has to move once it's there.
 */
export function reading(vw: number, vh: number, tall: boolean) {
  const w = Math.min(640, vw - 40);
  const x = Math.round((vw - w) / 2);
  const y = Math.round(ruler(vw, vh).under) + LEAD.title;
  const h = Math.round(Math.max(220, Math.min(w * (tall ? 0.82 : 0.58), vh * 0.56)));
  return {
    x, w,
    figure: { x, y, w, h: h + STRIP },
    view: { x, y, w, h },
    strip: { x, y: y + h, w, h: STRIP },
  };
}

/** How big a piece can be somewhere, and the part of it to put in the middle. */
export function sized(piece: Piece<any>, w: number, h: number, max: number, whole = false) {
  const within = (a: Area) => Math.min(w / a.w, h / a.h, max);
  const all = piece.room ?? { x: 0, y: (H - (piece.tall ?? H)) / 2, w: W, h: piece.tall ?? H };
  // Too small to read is worse than cut off.
  const area = piece.crop && !whole && within(all) < 0.7 && within(all) < within(piece.crop) * 0.9 ? piece.crop : all;
  return { area, k: within(area) };
}

/** A 360 by 240 box, scaled to fill a rectangle and placed so what matters is in the middle of it. */
export function fit(r: Rect, piece: Piece<any>, whole = false) {
  const { area, k } = sized(piece, r.w, r.h, piece.room ? 1.2 : 2.5, whole);
  const from = (c: number, mid: number) => (c - mid) * k;
  return {
    x: r.x + r.w / 2 - W / 2 - from(area.x + area.w / 2, W / 2),
    y: r.y + r.h / 2 - H / 2 - from(area.y + area.h / 2, H / 2),
    k,
    /** How far above its own middle it reaches. */
    above: H / 2 - area.y,
  };
}

export const halves = (r: Rect): [Rect, Rect] =>
  r.w > r.h
    ? [{ ...r, w: r.w / 2 }, { ...r, x: r.x + r.w / 2, w: r.w / 2 }]
    : [{ ...r, h: r.h / 2 }, { ...r, y: r.y + r.h / 2, h: r.h / 2 }];
