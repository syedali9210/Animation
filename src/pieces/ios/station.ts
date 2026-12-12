import { clamp } from "@/engine/math";
import { motion } from "@/engine/spring";
import { SYSTEM } from "../appkit";
import { boardAt, END, ENGINE, FRONT, LONG, MINE, RailSim, ROOF, STAIRS, startOf, TRAIN, type Coach, type Kind } from "../rail";
import { shapeOf, WIDE, type Glyph } from "./kit";

/*
 * Bengaluru Cantonment, painted: the platform you're standing on, looking across it at the train.
 */
type G = CanvasRenderingContext2D;

export const YELLOW = "#ffc61a", INK = "#14120a", BLUE = "#0b6bf2", LOST = "#8a929c";
/** How far the platform runs, in metres, and how many points there are to one. */
const FROM = 2, TO = 592, METRE = 28, MID = WIDE / 2;

function down(g: G, from: number, to: number, ...colors: string[]) {
  const fill = g.createLinearGradient(0, from, 0, to);
  colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
  return fill;
}
const fill = (g: G, color: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};
function box(g: G, color: string | CanvasGradient, x: number, y: number, w: number, h: number, r: number | number[]) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = color;
  g.fill();
}
function oval(g: G, color: string, x: number, y: number, w: number, h: number) {
  g.beginPath();
  g.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}
function shape(g: G, color: string | CanvasGradient, ...points: [number, number][]) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
function write(g: G, words: string, font: string, color: string, x: number, y: number) {
  g.font = `${font} ${SYSTEM}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(words, x, y);
}

/* ------------------------------------------------------------- dots on signs */

const LETTERS: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], G: [14, 17, 16, 23, 17, 17, 14], H: [17, 17, 17, 31, 17, 17, 17], S: [15, 16, 16, 14, 1, 1, 30],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 6, 8, 16, 31], 3: [30, 1, 1, 14, 1, 1, 30], 4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
};
const lit = new Map<string, Path2D>();
function dots(words: string, pitch: number, dot: number) {
  const key = `${words} ${pitch}`;
  let path = lit.get(key);
  if (path) return path;
  path = new Path2D();
  [...words].forEach((letter, i) => LETTERS[letter]?.forEach((row, y) => {
    for (let x = 0; x < 5; x++) {
      if (!(row & (16 >> x))) continue;
      const cx = (i * 6 + x + 0.5) * pitch, cy = (y + 0.5) * pitch;
      path!.moveTo(cx + dot / 2, cy);
      path!.arc(cx, cy, dot / 2, 0, Math.PI * 2);
    }
  }));
  lit.set(key, path);
  return path;
}
function light(g: G, path: Path2D, color: string, x: number, y: number) {
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  g.fill(path);
  g.restore();
}

/* ---------------------------------------------------------------- the coaches */

const TALL = 104, ABOVE = 40, SHARP = 2.5;
const wide = (kind: Kind) => (kind === "engine" ? ENGINE : LONG) * METRE;
const NAMES: Record<Kind, [string, string]> = { engine: ["", ""], ac: ["वातानुकूलित", "AC 3 TIER"], sleeper: ["शयनयान", "SLEEPER"], general: ["सामान्य", "GENERAL"], van: ["सामान", "LUGGAGE"] };
const pictures = new Map<Kind, HTMLCanvasElement>();

/** Drawn once, then slid around as a picture. */
function picture(kind: Kind) {
  let c = pictures.get(kind);
  if (c) return c;
  c = document.createElement("canvas");
  const w = wide(kind), g = (c.width = Math.ceil(w * SHARP), c.height = (TALL + ABOVE) * SHARP, c.getContext("2d")!);
  g.scale(SHARP, SHARP);
  g.translate(0, ABOVE);
  (kind === "engine" ? engine : coach)(g, w, kind);
  pictures.set(kind, c);
  return c;
}

function coach(g: G, w: number, kind: Kind) {
  const top = 8, all = TALL - top;
  if (kind === "ac") for (const x of [78, w - 182]) box(g, "#9ba2aa", x, top - 4, 104, 9, 3);
  g.save();
  g.beginPath();
  g.roundRect(0, top, w, all, [13, 13, 0, 0]);
  g.clip();
  fill(g, "#b5232b", 0, top, w, all);
  fill(g, down(g, top, top + 13, "#d5d9dd", "#9299a1"), 0, top, w, 13);
  // The pale band the windows are in
  fill(g, "#dddfe0", 0, 34, w, 37);
  for (const y of [32.6, 71]) fill(g, "#f0e3c4", 0, y, w, 1.4);
  if (kind === "van") {
    for (const x of [150, 300, 430]) for (let k = 0; k < 5; k++) fill(g, "#9aa1a8", x, 40 + k * 5.4, 78, 2.6);
    for (const x of [248, 388]) box(g, "rgba(0,0,0,.16)", x, 26, 4, 78, 1);
  } else windows(g, w, kind);
  for (const x of [14, w - 44]) door(g, x);
  // Round at the top, darker underneath
  const round = g.createLinearGradient(0, top, 0, TALL);
  for (const [at, c] of [[0.1, "rgba(255,255,255,.16)"], [0.36, "rgba(255,255,255,0)"], [0.62, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.28)"]] as const) round.addColorStop(at, c);
  fill(g, round, 0, top, w, all);
  // Its ends turn away
  for (const [a, z] of [[0, 9], [w, w - 9]]) {
    const turn = g.createLinearGradient(a, 0, z, 0);
    turn.addColorStop(0, "rgba(0,0,0,.3)");
    turn.addColorStop(1, "rgba(0,0,0,0)");
    fill(g, turn, Math.min(a, z), top, 9, all);
  }
  g.restore();
  const [hindi, english] = NAMES[kind];
  write(g, hindi, "600 7.5px", "rgba(243,231,205,.9)", w / 2 - 34, 86);
  write(g, english, "700 7.5px", "rgba(243,231,205,.9)", w / 2 + 22, 86);
}

function windows(g: G, w: number, kind: Kind) {
  // Small frosted ones, for the washrooms
  for (const x of [58, w - 72]) box(g, "#b9c2ca", x, 40, 14, 17, 3);
  const pitch = (w - 184) / 9;
  for (let i = 0; i < 9; i++) {
    const x = 92 + i * pitch;
    if (kind === "ac") pane(g, x + 5, 39, pitch - 10, 27);
    else for (const half of [0, 1]) barred(g, x + 4 + (half * pitch) / 2, 40, pitch / 2 - 7, 25);
  }
}
/** A wide sealed window, with the sky in it. */
function pane(g: G, x: number, y: number, w: number, h: number) {
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, 4.5);
  g.clip();
  fill(g, down(g, y, y + h, "#222b35", "#3c4855"), x, y, w, h);
  shape(g, "rgba(255,255,255,.13)", [x + 8, y + h], [x + 22, y], [x + 34, y], [x + 20, y + h]);
  g.restore();
  frame(g, "rgba(0,0,0,.35)", x, y, w, h, 4.5);
}
/** One you can open, with bars across it. */
function barred(g: G, x: number, y: number, w: number, h: number) {
  box(g, "#30373f", x, y, w, h, 2.5);
  for (let k = 1; k < 5; k++) fill(g, "#9aa2ab", x, y + (h * k) / 5 - 0.6, w, 1.2);
  frame(g, "rgba(0,0,0,.3)", x, y, w, h, 2.5);
}
function frame(g: G, color: string, x: number, y: number, w: number, h: number, r: number | number[], line = 1) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.lineWidth = line;
  g.strokeStyle = color;
  g.stroke();
}
function door(g: G, x: number) {
  box(g, "#8a1a21", x, 24, 30, 80, [4, 4, 0, 0]);
  box(g, "#a3212a", x + 2.5, 26.5, 25, 75, [3, 3, 0, 0]);
  box(g, "#2a333d", x + 8, 38, 14, 24, 3);
  box(g, "#e4e7ea", x + 22, 70, 2.4, 9, 1.2);
  for (const rail of [x - 4.5, x + 32.5]) box(g, "#e6e9ec", rail, 48, 2.4, 46, 1.2);
}

function engine(g: G, w: number) {
  // The arm up to the wire
  g.beginPath();
  g.moveTo(w * 0.74, 16);
  g.lineTo(w * 0.66, -10);
  g.lineTo(w * 0.72, -32);
  Object.assign(g, { strokeStyle: "#5a626b", lineWidth: 2.4, lineCap: "round", lineJoin: "round" });
  g.stroke();
  box(g, "#5a626b", w * 0.72 - 20, -34, 40, 3, 1.5);
  for (const [x, long] of [[120, 90], [236, 60], [w * 0.74 - 22, 60]]) box(g, "#8e959d", x, 6, long, 12, 3);
  g.save();
  g.beginPath();
  g.moveTo(4, TALL);
  g.lineTo(2, 66);
  g.quadraticCurveTo(10, 22, 34, 14);
  g.lineTo(w - 34, 14);
  g.quadraticCurveTo(w - 10, 22, w - 2, 66);
  g.lineTo(w - 4, TALL);
  g.closePath();
  g.clip();
  fill(g, "#f1f2f2", 0, 0, w, TALL);
  fill(g, "#b5232b", 0, 60, w, 22);
  fill(g, "#b5232b", 0, 84, w, 3);
  fill(g, "#4e565f", 0, 92, w, 14);
  for (let k = 0; k < 9; k++) for (let row = 0; row < 5; row++) fill(g, "#aeb4ba", 148 + k * 32, 28 + row * 5, 24, 2.4);
  for (const far of [false, true]) {
    const x = (v: number) => (far ? w - v : v);
    shape(g, "#232b34", [x(24), 28], [x(62), 28], [x(62), 50], [x(13), 50]);
    box(g, "rgba(0,0,0,.1)", far ? w - 106 : 78, 26, 28, 78, 3);
  }
  oval(g, "#fff6d8", 5.5, 72, 9, 12);
  const round = g.createLinearGradient(0, 14, 0, TALL);
  for (const [at, c] of [[0, "rgba(255,255,255,.4)"], [0.3, "rgba(255,255,255,0)"], [0.3, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.24)"]] as const) round.addColorStop(at, c);
  fill(g, round, 0, 14, w, TALL - 14);
  g.restore();
  write(g, "WAP-7  30627", "800 11px", "#fff", w / 2, 71);
}

/* ---------------------------------------------------------------- the platform */

const grain = (i: number) => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const SIGNS: [metres: number, n: Glyph][] = [[186, "cup"], [STAIRS, "stairs"], [250, "wc"], [372, "seat"], [402, "cup"], [91, "stairs"]];
const cut = new Map<Glyph, [Path2D, boolean]>();
function symbol(g: G, n: Glyph, x: number, y: number, side: number) {
  let it = cut.get(n);
  if (!it) {
    const { d, solid } = shapeOf(n);
    cut.set(n, (it = [new Path2D(d), solid]));
  }
  g.save();
  g.translate(x - side / 2, y - side / 2);
  g.scale(side / 24, side / 24);
  if (it[1]) g.fill(it[0], "evenodd");
  else {
    Object.assign(g, { lineWidth: 2.6, lineCap: "round", lineJoin: "round", strokeStyle: g.fillStyle });
    g.stroke(it[0]);
  }
  g.restore();
}

/** Where things are, for where you're looking. Things nearer you are bigger. */
function eye(s: RailSim) {
  const { look, edge } = s, near = (y: number) => 1 + (Math.max(0, y - edge) / 180) * 0.55;
  return {
    look, edge, near,
    x: (metres: number, y: number) => MID + (metres - look) * METRE * near(y),
    /** Something behind the train, so it goes by more slowly. */
    far: (metres: number, depth: number) => MID + (metres - look) * METRE * depth,
    /** Every so many metres, as far as can be seen. */
    each(step: number, depth: number, fn: (metres: number) => void) {
      const reach = MID / (METRE * depth) + step, last = Math.floor((look + reach) / step);
      for (let i = Math.floor((look - reach) / step); i <= last; i++) fn(i * step);
    },
  };
}

/** All of it, down to `bottom`. */
export function station(g: G, s: RailSim, bottom: number) {
  const at = eye(s), { look, edge, near, x, far, each } = at, { back } = s, flip = s.turn.x;
  const open = x(FROM, bottom) > 0 || x(TO, bottom) < WIDE, onIt = (m: number) => m > FROM && m < TO;

  // The sky, some trees and the odd building
  fill(g, down(g, ROOF, edge - 20, "#bfd6e8", "#edf2f4"), 0, ROOF - 20, WIDE, edge - ROOF + 20);
  const ground = edge - 30;
  each(9, 0.16, (m) => {
    const here = far(m, 0.16), n = grain(m), r = 17 + n * 15;
    if (n > 0.72) {
      const h = 46 + grain(m + 3) * 44;
      fill(g, "#cbd8e0", here - 22, ground - h, 44, h);
    }
    oval(g, "#bccfc6", here, ground - r * 0.5, r * 2, r * 2);
  });

  // The platform across the tracks, with where you are in three languages
  const over = edge - 40, roof = edge - 128, left = Math.max(far(FROM, 0.55), -20), right = Math.min(far(TO, 0.55), WIDE + 20);
  fill(g, "#aeb694", 0, over, WIDE, 16);
  if (right > left) {
    each(13, 0.55, (m) => onIt(m) && fill(g, "#9aa9b4", far(m, 0.55) - 2.5, roof, 5, over - roof));
    fill(g, "#9aa9b4", left, roof - 5, right - left, 8);
    each(88, 0.55, (m) => {
      const here = far(m + 46, 0.55), top = over - 62;
      if (!onIt(m + 46) || Math.abs(here - MID) > MID + 70) return;
      for (const post of [here - 40, here + 37]) fill(g, "#7f8a93", post, top, 3, 62);
      box(g, YELLOW, here - 62, top, 124, 46, 2);
      write(g, "ಬೆಂಗಳೂರು ದಂಡು", "700 9px", "#1a1608", here, top + 10);
      write(g, "बेंगलूरु छावनी", "700 9px", "#1a1608", here, top + 23);
      write(g, "BENGALURU CANTT", "800 9.5px", "#1a1608", here, top + 36);
    });
    fill(g, down(g, over, over + 14, "#c9cfd1", "#9da5a8"), left, over, right - left, 14);
  }
  // What holds the wire up, out in the open
  each(42, 0.8, (m) => {
    if (m > FROM - 6 && m < TO + 6) return;
    fill(g, "#8c98a2", far(m, 0.8) - 2.5, edge - 168, 5, 142);
    fill(g, "#8c98a2", far(m, 0.8) - 2, edge - 154, 54, 2.5);
  });

  // The tracks, and the wire
  const bed = edge - 27;
  fill(g, down(g, bed, edge, "#8d857b", "#a59c90"), 0, bed, WIDE, 29);
  each(0.7, 0.92, (m) => fill(g, "#7b736a", far(m, 0.92) - 3, bed + 6, 6, 15));
  for (const y of [bed + 8, bed + 18]) {
    fill(g, "#5b5752", 0, y, WIDE, 2.6);
    fill(g, "#d8d8d6", 0, y, WIDE, 0.8);
  }
  fill(g, "#6f7a84", 0, edge - 139, WIDE, 1);

  if (!s.aboard && !s.lost && (s.train === "away" || s.train === "coming")) {
    // Where yours is going to stop. If the train's turned round, it fades out here and in over there.
    for (const [flipped, seen] of [[false, 1 - flip * 2], [true, flip * 2 - 1]] as const) {
      const here = x(startOf(MINE, flipped), edge), long = LONG * METRE;
      if (seen <= 0 || here > WIDE + 4 || here + long < -4) continue;
      g.globalAlpha = seen;
      box(g, "rgba(255,198,26,.42)", here, edge - 96, long, 96, [13, 13, 0, 0]);
      g.setLineDash([8, 6]);
      frame(g, "#e0a400", here, edge - 96, long, 96, [13, 13, 0, 0], 2);
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
  }
  if (back !== null) train(g, s, at, back);
  floor(g, at, bottom, open);
  if (back !== null && open) wheels(g, s, at, back);
  signs(g, s, at, flip);

  // What holds the roof up
  const foot = edge + 46;
  each(14, 1, (m) => {
    if (!onIt(m)) return;
    const here = x(m, edge + 30), a = here - 7.5, z = here + 7.5;
    oval(g, "rgba(0,0,0,.16)", here, foot + 0.5, 32, 11);
    const body = g.createLinearGradient(a, 0, z, 0);
    ["#53606c", "#74818c", "#475360"].forEach((c, i) => body.addColorStop(i / 2, c));
    shape(g, body, [here - 34, ROOF], [here + 34, ROOF], [z, ROOF + 30], [a, ROOF + 30]);
    fill(g, body, a, ROOF, 15, foot - ROOF);
    g.save();
    g.beginPath();
    g.rect(a, foot - 26, 15, 26);
    g.clip();
    fill(g, "#f4bc1c", a, foot - 26, 15, 26);
    for (let k = 0; k < 4; k++) {
      const y = foot - 34 + k * 12;
      shape(g, "#1c1d20", [a, y + 10], [z, y], [z, y + 6], [a, y + 16]);
    }
    g.restore();
  });

  // The roof itself
  fill(g, "#f3f4f6", 0, 0, WIDE, ROOF - 12);
  const from = Math.max(x(FROM - 1, edge), 0), to = Math.min(x(TO + 1, edge), WIDE);
  if (to <= from) return;
  fill(g, down(g, ROOF, ROOF + 26, "rgba(0,0,0,.2)", "rgba(0,0,0,0)"), from, ROOF, to - from, 26);
  fill(g, down(g, ROOF - 12, ROOF, "#6a7681", "#47525e"), from, ROOF - 12, to - from, 12);
}

type Eye = ReturnType<typeof eye>;

function train(g: G, s: RailSim, { x, edge }: Eye, back: number) {
  for (const car of TRAIN) {
    const left = x(startOf(car, s.flipped) + back, edge), long = wide(car.kind);
    if (left > WIDE + 30 || left + long < -30) continue;
    if (car.id) fill(g, "#2b2f35", left - 22, edge - 80, 24, 80);
    g.drawImage(picture(car.kind), left, edge - TALL - ABOVE, long, TALL + ABOVE);
    if (car === s.ride) mark(g, s, car, left, long, edge);
    // The little lit sign by its door
    else if (car.code) for (const at of [left + 50, left + long - 86]) {
      box(g, "#121416", at, edge - 88, 26.5, 16.5, 1.5);
      light(g, dots(car.code, 1.5, 1.25), "#ffb01a", at + 5, edge - 85);
    }
  }
}

/** Yours, marked so you can't miss it. */
function mark(g: G, s: RailSim, car: Coach, left: number, long: number, edge: number) {
  fill(g, YELLOW, left + 1, edge - 83, long - 2, 12);
  for (let k = 0; k < 5; k++) write(g, car.code, "800 10px", INK, left + 66 + (k * (long - 132)) / 4, edge - 76.5);
  if (car === MINE) {
    // Your window
    const pitch = (long - 184) / 9, px = left + 92 + (s.flipped ? 6 : 2) * pitch + 5, w = pitch - 10;
    frame(g, YELLOW, px - 2, edge - 67, w + 4, 31, 6, 3);
    if (s.aboard) {
      oval(g, "#fff", px + w / 2, edge - 51.5, 16, 16);
      oval(g, BLUE, px + w / 2, edge - 51.5, 11, 11);
    }
  }
  if (s.train !== "stopped") return;
  // Its door's open.
  const far = s.target - startOf(car, s.flipped) > LONG / 2, a = far ? left + long - 44 : left + 14, top = edge - 80;
  g.save();
  g.beginPath();
  g.roundRect(a, top, 30, 80, [4, 4, 0, 0]);
  g.clip();
  fill(g, "#2a211a", a, top, 30, 80);
  fill(g, down(g, top, edge, "#ffe7b5", "#c99a5c"), a + 3, top + 3, 18, 68);
  box(g, "#8c6134", a + 6.5, top + 16, 11, 55, 1.5);
  box(g, "#ffdf9e", a + 8.5, top + 20, 7, 16, 1);
  shape(g, "#93202a", [a + 30, top], [a + 22, top + 5], [a + 22, edge - 8], [a + 30, edge]);
  fill(g, "#4a4239", a, edge - 8, 30, 8);
  fill(g, YELLOW, a, edge - 3.5, 30, 3.5);
  g.restore();
  frame(g, YELLOW, a - 2, top - 2, 34, 84, [5, 5, 0, 0], 3);
}

/** What's under it, once there's no platform in the way. */
function wheels(g: G, s: RailSim, { x, edge, each }: Eye, back: number) {
  const from = x(FROM, edge), to = x(TO, edge), rail = edge + 27;
  g.save();
  g.beginPath();
  g.rect(-10, edge - 2, Math.max(from + 10, 0), 60);
  g.rect(to, edge - 2, Math.max(WIDE + 10 - to, 0), 60);
  g.clip();
  fill(g, "#978e83", 0, edge - 2, WIDE, 44);
  for (const car of TRAIN) {
    const left = x(startOf(car, s.flipped) + back, edge), long = wide(car.kind);
    if (left > WIDE + 30 || left + long < -30) continue;
    box(g, "#2e3238", left + 150, edge - 2, long - 300, 16, 3);
    for (const at of [left + 88, left + long - 88]) {
      box(g, "#3a3f46", at - 56, edge + 4, 112, 10, 4);
      for (const wheel of [at - 34, at + 34]) {
        oval(g, "#3f444b", wheel, rail - 12, 26, 26);
        oval(g, "#8a9097", wheel, rail - 12, 12, 12);
      }
    }
  }
  fill(g, "#5b5752", 0, rail, WIDE, 4);
  fill(g, "#d8d8d6", 0, rail, WIDE, 1);
  each(0.7, 1, (m) => fill(g, "#6e665d", x(m, rail) - 5, rail + 4, 10, 6));
  g.restore();
}

function floor(g: G, { x, edge, near, each }: Eye, bottom: number, open: boolean) {
  g.save();
  if (open) {
    // Past the end of it there's only the ground.
    fill(g, down(g, edge, edge + 260, "#a6ae8b", "#bcc2a2"), 0, edge, WIDE, bottom - edge);
    g.beginPath();
    each(2.3, 1, (m) => {
      if (m > FROM && m < TO) return;
      const y = edge + 24 + grain(m) * 190, at = x(m + grain(m + 5) * 2, y), h = 5 * near(y);
      for (const k of [-1, 0, 1]) {
        g.moveTo(at + k * 3, y);
        g.lineTo(at + k * 5, y - h * (k ? 1 : 1.4));
      }
    });
    Object.assign(g, { strokeStyle: "#8a9470", lineWidth: 1.6, lineCap: "round" });
    g.stroke();
    g.beginPath();
    for (const [m, y] of [[FROM, edge], [TO, edge], [TO, bottom], [FROM, bottom]]) g.lineTo(x(m, y), y);
    g.clip();
  }
  fill(g, down(g, edge, edge + 200, "#d9d4cc", "#e9e6e1"), 0, edge, WIDE, bottom - edge);
  // Tiles
  const from = edge + 34;
  g.beginPath();
  for (let y = from, gap = 20; y < bottom; y += gap, gap *= 1.36) {
    g.moveTo(0, y);
    g.lineTo(WIDE, y);
  }
  each(1.5, 1, (m) => {
    g.moveTo(x(m, from), from);
    g.lineTo(x(m, bottom), bottom);
  });
  g.lineWidth = 0.8;
  g.strokeStyle = "#c6c0b7";
  g.stroke();
  // The edge, and the yellow line to stay behind
  fill(g, "#f4f1ec", 0, edge, WIDE, 9);
  fill(g, "rgba(0,0,0,.28)", 0, edge, WIDE, 2.5);
  fill(g, "#f0b71c", 0, edge + 18, WIDE, 15);
  g.beginPath();
  each(0.3, 1, (m) => {
    for (const y of [edge + 22, edge + 28.5]) {
      const here = x(m, y);
      g.moveTo(here + 2.2, y);
      g.ellipse(here, y, 2.2, 1.3, 0, 0, Math.PI * 2);
    }
  });
  g.fillStyle = "#d69c08";
  g.fill();
  g.restore();
}

/** What hangs from the roof: which coach stops here, and what's nearby. */
function signs(g: G, s: RailSim, { x, edge, look }: Eye, flip: number) {
  const top = ROOF + 14, under = s.lost ? boardAt(look, false) : null;
  const hang = (left: number, right: number) => {
    for (const rod of [left + 7, right - 8.5]) fill(g, "#59636d", rod, ROOF - 2, 1.5, top - ROOF + 2);
  };
  for (let slot = 1; slot < TRAIN.length; slot++) {
    const was = TRAIN[slot], becomes = TRAIN[TRAIN.length - slot];
    for (const at of [4, 19.5]) {
      const metres = startOf(was, false) + at, left = x(metres, edge) - 27, w = 54.1, h = 36.7;
      if (left > WIDE + 40 || left < -100) continue;
      // The nearest ones change first.
      const turned = clamp(flip * 1.7 - Math.min(Math.abs(metres - look) / 12, 1) * 0.7, 0, 1), now = turned > 0.5 ? becomes : was;
      const mine = now === MINE && !s.lost;
      hang(left, left + w);
      box(g, "#121416", left, top, w, h, 3);
      frame(g, mine ? YELLOW : now === under ? "#fff" : "#3b434c", left, top, w, h, 3, mine || now === under ? 2.5 : 1.2);
      light(g, dots("88", 3.1, 2.5), "#26292d", left + 10, top + 7.5);
      // It moves a whole row of dots at a time, as these signs do.
      const rows = Math.round(turned * 10);
      g.save();
      if (rows % 10) {
        g.beginPath();
        g.rect(left + 3, top + 5, w - 6, h - 10);
        g.clip();
      }
      for (const [car, row] of [[was, -rows], [becomes, 10 - rows]] as const) {
        if (Math.abs(row) < 10 && car.code) light(g, dots(car.code, 3.1, 2.5), car === MINE && !s.lost ? YELLOW : "#ff5a3c", left + 10, top + 7.5 + row * 3.1);
      }
      g.restore();
    }
  }
  for (const [metres, n] of SIGNS) {
    const here = x(metres, edge);
    if (here < -40 || here > WIDE + 40) continue;
    hang(here - 18, here + 18);
    box(g, "#155ab0", here - 18, top, 36, 36, 5);
    g.fillStyle = "#fff";
    symbol(g, n, here, top + 18, 23);
  }
}

/* ------------------------------------------------------------------------- you */

function stroke(g: G, color: string, w: number, ...points: [number, number][]) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  Object.assign(g, { strokeStyle: color, lineWidth: w, lineCap: "round", lineJoin: "round" });
  g.stroke();
}
const chevron = (g: G, color: string, w: number, x: number, y: number, way: number) => stroke(g, color, w, [x - 7 * way, y - 10], [x + 7 * way, y], [x - 7 * way, y + 11]);

/** You, where to stand, and the way there. */
export function feet(g: G, s: RailSim) {
  const { x, edge } = eye(s), line = edge + 86, time = motion.reduced ? 0 : s.t, goal = s.target, { you } = s, waiting = s.train !== "gone" && s.train !== "leaving";
  if (s.lost) {
    // Drag it either way.
    for (const way of [-1, 1]) chevron(g, "#6a727c", 5, MID + way * (58 + Math.sin(time * 3) * 3), line, way);
    return puck(g, MID, line, LOST, time);
  }
  if (s.scene !== "late" && waiting) {
    if (!s.crossing) spot(g, s, x, edge, time);
    if (!s.here) {
      const way = goal > you ? 1 : -1;
      for (let k = 1.5 + ((time * 1.3) % 1) * 1.5; k < Math.abs(goal - you) - 1.6 && k < 17; k += 1.5) {
        const seen = Math.min((k - 1.2) / 1.2, 1) * (1 - 0.75 * Math.min(k / 15, 1));
        chevron(g, `rgba(11,107,242,${seen.toFixed(3)})`, 5.5, x(you + way * k, line), line, way);
      }
    } else if (s.train === "stopped") {
      // In you get.
      for (const k of [0, 0.5]) {
        const t = (time / 1.1 + k) % 1, y = edge + 50 - t * 34, at = x(goal, y);
        stroke(g, `rgba(11,107,242,${Math.sin(t * Math.PI).toFixed(3)})`, 5, [at - 11, y + 6], [at, y - 2], [at + 11, y + 6]);
      }
    }
  }
  puck(g, x(you, line), line, BLUE, time);
}

/** Where to stand. */
function spot(g: G, s: RailSim, x: Eye["x"], edge: number, time: number) {
  const m = s.target, top = edge + 58, bottom = edge + 116;
  const quad = (grow: number) => {
    const a = top - grow * 16, z = bottom + grow * 22, half = 1.35 + grow;
    g.beginPath();
    for (const [at, y] of [[m - half, a], [m + half, a], [m + half, z], [m - half, z]]) g.lineTo(x(at, y), y);
    g.closePath();
  };
  if (s.here) for (const k of [0, 0.5]) {
    const t = (time / 1.8 + k) % 1;
    quad(t * 0.85);
    g.lineWidth = 3;
    g.strokeStyle = `rgba(255,198,26,${(1 - t).toFixed(3)})`;
    g.stroke();
  }
  quad(0);
  g.fillStyle = YELLOW;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = "rgba(184,132,0,.6)";
  g.stroke();
  if (s.here) return;
  g.save();
  g.translate(x(m, (top + bottom) / 2), (top + bottom) / 2 + 1);
  g.scale(1.15, 0.78);
  write(g, s.ride.code, "800 38px", INK, 0, 0);
  g.restore();
}

function puck(g: G, x: number, y: number, color: string, time: number) {
  const t = (time / 2.2) % 1;
  g.globalAlpha = 0.28 * (1 - t);
  oval(g, color, x, y, 40 + 60 * t, 26 + 39 * t);
  g.globalAlpha = 1;
  oval(g, "rgba(0,0,0,.18)", x, y + 4, 46, 30);
  oval(g, "#fff", x, y, 42, 28);
  oval(g, color, x, y, 30, 20);
}

/* ------------------------------------------------------------------- the strip */

const ALL = END - FRONT, TOP = 26, HIGH = 24, LINE = 62;
/** Metres along the platform, along the strip. */
export const along = (metres: number, w: number) => ((metres - FRONT) / ALL) * w;
export const back = (x: number, w: number) => FRONT + clamp(x / w, 0, 1) * ALL;

/** The whole train, with you beside it. `seen` is where you're looking, if that's somewhere else. */
export function strip(g: G, s: RailSim, w: number, seen: number | null) {
  const x = (m: number) => along(m, w), per = w / ALL, turn = s.turn.x * Math.PI, pivot = (startOf(TRAIN[1], false) + END) / 2;
  // If it's the other way round it swings round, as if on a turntable.
  const cars = TRAIN.map((car) => {
    const start = startOf(car, false), long = car.id ? LONG : ENGINE;
    if (!car.id) return { car, x: x(start) + 1, y: TOP, w: long * per - 2, h: HIGH, depth: -100 };
    const off = (start + long / 2 - pivot) * per, depth = Math.sin(turn) * off * 0.11, grow = 1 + depth / 110;
    const cw = (long * per - 2) * Math.max(Math.abs(Math.cos(turn)), 0.16) * grow, ch = HIGH * grow;
    return { car, x: x(pivot) + Math.cos(turn) * off - cw / 2, y: TOP + HIGH / 2 + depth - ch / 2, w: cw, h: ch, depth };
  }).sort((a, b) => a.depth - b.depth);
  const groups: Record<string, number[]> = {};
  for (const c of cars) {
    const { car } = c, mine = car === MINE;
    if (mine) Object.assign(c, { x: c.x - 1, y: c.y - 3, w: c.w + 2, h: c.h + 6 });
    if (!car.id) box(g, "#6a7480", c.x, c.y, c.w, c.h, [10, 3, 3, 4]);
    else box(g, mine ? YELLOW : c.depth < -0.5 ? "#b4bcc6" : "#c6cdd6", c.x, c.y, c.w, c.h, Math.min(3.5, c.w / 2));
    if (car === s.ride && s.rushed) frame(g, YELLOW, c.x - 1, c.y - 1, c.w + 2, c.h + 2, 4.5, 2.5);
    if (mine) {
      const y = Math.max(c.y - 23, 0);
      box(g, YELLOW, c.x + c.w / 2 - 15, y, 30, 18, 5);
      write(g, car.code, "800 12px", INK, c.x + c.w / 2, y + 9.5);
    }
    const name = car.kind === "ac" ? "AC" : car.kind === "sleeper" ? "Sleeper" : car.kind === "general" ? (car.id < 5 ? "General" : "General ") : "";
    if (name) (groups[name] ??= []).push(c.x + c.w / 2);
  }
  g.globalAlpha = Math.cos(turn) ** 2;
  for (const [name, at] of Object.entries(groups)) {
    g.font = `500 11px ${SYSTEM}`;
    const half = g.measureText(name.trim()).width / 2;
    write(g, name.trim(), "500 11px", "#59606a", clamp(at.reduce((a, b) => a + b) / at.length, half, w - half), LINE + 22);
  }
  g.globalAlpha = 1;

  // Along the platform
  box(g, "#e3e6ea", 0, LINE - 1.5, w, 3, 1.5);
  const here = s.lost ? s.look : s.you;
  if (s.rushed) {
    // Along the inside instead
    const y = TOP + HIGH / 2, to = x(s.door);
    stroke(g, "#101214", 2.5, [x(s.target), y], [to + 12, y]);
    stroke(g, "#101214", 2.5, [to + 18, y - 5], [to + 12, y], [to + 18, y + 5]);
  } else if (!s.lost && !s.aboard) {
    const a = x(here), b = x(s.target);
    box(g, BLUE, Math.min(a, b), LINE - 1.5, Math.abs(a - b), 3, 1.5);
    oval(g, "#fff", b, LINE, 10, 10);
    oval(g, s.crossing ? BLUE : "#e5a800", b, LINE, 7, 7);
  }
  const me = x(s.aboard ? s.door : here);
  oval(g, "#fff", me, LINE, 18, 18);
  oval(g, s.lost ? LOST : BLUE, me, LINE, 13, 13);
  if (seen !== null && !s.lost) {
    const pw = (w * 14.4) / ALL + 4;
    frame(g, "#101214", x(seen) - pw / 2, TOP - 5, pw, HIGH + 10, 5, 2);
  }
}

/* ----------------------------------------------------------- inside your coach */

/** Where your berth is across the plan, and the way to it. */
export const berthAt = (w: number) => 34 + (3 * (w - 68)) / 9 - 8;

/** From above: which way to your berth. */
export function berths(g: G, w: number, h: number, walked: number) {
  const bay = (w - 68) / 9, aisle = h - 26, goal = 34 + 2.5 * bay;
  frame(g, "#d5dae0", 1, 1, w - 2, h - 2, 12, 2);
  for (const x of [34, w - 34]) fill(g, "#d5dae0", x - 0.75, 8, 1.5, h - 16);
  for (let i = 0; i < 9; i++) {
    const x = 34 + i * bay;
    box(g, "#dde2e8", x + 3.5, 8, 9, 32, 3);
    box(g, i === 2 ? YELLOW : "#dde2e8", x + bay - 12.5, 8, 9, 32, 3);
    box(g, "#dde2e8", x + 4, h - 17, bay - 8, 9, 3);
  }
  // In at the door, and down the middle
  const way = new Path2D(`M17 0V${aisle - 8}Q17 ${aisle} 25 ${aisle}H${goal - 8}Q${goal} ${aisle} ${goal} ${aisle - 8}V26`);
  fill(g, YELLOW, 6, -1, 22, 5);
  Object.assign(g, { lineWidth: 3, lineCap: "round", lineJoin: "round", strokeStyle: "rgba(11,107,242,.25)" });
  g.stroke(way);
  const turn = 12.57, legs = [aisle - 8, turn, goal - 8 - 25, turn, aisle - 34], long = legs.reduce((a, b) => a + b), gone = walked * long;
  g.setLineDash([gone, 9999]);
  g.strokeStyle = BLUE;
  if (gone > 0.5) g.stroke(way);
  g.setLineDash([]);
  // How far along that is
  let d = gone, x = 17, y = 0;
  const [a, b, c, e, f] = legs;
  const round = (p: number, from: [number, number], by: [number, number], to: [number, number]) => [0, 1].map((k) => (1 - p) ** 2 * from[k] + 2 * p * (1 - p) * by[k] + p * p * to[k]);
  if (d <= a) y = d;
  else if ((d -= a) <= b) [x, y] = round(d / b, [17, aisle - 8], [17, aisle], [25, aisle]);
  else if ((d -= b) <= c) [x, y] = [25 + d, aisle];
  else if ((d -= c) <= e) [x, y] = round(d / e, [goal - 8, aisle], [goal, aisle], [goal, aisle - 8]);
  else [x, y] = [goal, aisle - 8 - Math.min(d - e, f)];
  oval(g, "#fff", x, y, 15, 15);
  oval(g, BLUE, x, y, 11, 11);
}
