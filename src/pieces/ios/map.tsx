"use client";
import { useMemo, useRef } from "react";
import { clamp, hash } from "@/engine/math";
import type { Sim, Stage } from "@/engine/stage";
import { SYSTEM } from "../appkit";
import { fit } from "../claykit";
import { K, usePaint } from "./kit";
import { bearing, Camera, metres, type Look, type P } from "./road";

/*
 * A street map. The roads with names are written down, and everything between them is made up as it's needed: little
 * streets, the houses along them, a park here and there. It's always the same town.
 */

export interface Way { line: readonly P[]; w: number; name?: string; kind?: "highway" | "road" | "street" }
export interface Plan {
  ways: Way[];
  parks?: P[][];
  lakes?: P[][];
  names?: { at: P; text: string; water?: boolean; big?: boolean }[];
  /** How big a neighbourhood is, which way its streets run, and how much they wander. Leave it out for no little streets. */
  block?: number; turn?: number; seed?: number;
  /** How thick a road is at the least, next to the usual. For when you're a long way up. */
  thin?: number;
}

const INK = {
  land: "#f4f1ea", park: "#d3ebc4", lake: "#a8d8f3", edge: "#e2dcd0", street: "#ffffff", road: "#ffffff", roadEdge: "#d8d0c1", highway: "#ffe7a3", highwayEdge: "#ecc766",
  roof: "#ece7dd", roofLine: "#dcd5c8", lit: "#e0d9cc", shade: "#d3cbbc", tree: "#b5d9a0", treeDark: "#9cc585", name: "#857d70", place: "#6f675b", water: "#3f84b8",
};

const pick = (i: number, j: number, k: number) => hash(i * 12.9 + j * 78.2 + k * 3.71 + 1.3);
const inside = ([x, y]: P, shape: readonly P[]) => {
  let is = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, ay] = shape[i], [bx, by] = shape[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) is = !is;
  }
  return is;
};
/** How far a place is from a stretch of road. */
const off = ([x, y]: P, [ax, ay]: P, [bx, by]: P) => {
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
};

interface House { foot: P[]; tall: number }
interface Plot {
  streets: [P, P, number][]; parks: P[][]; houses: House[]; trees: [P, number][];
  /** Puts the houses up, the first time anybody's close enough to see them. */
  build?: () => void;
}

/** The bits nobody named. Worked out one neighbourhood at a time, once somebody's looking. */
class Town {
  private plots = new Map<string, Plot>();
  private cuts: [P, P, number][] = [];
  constructor(readonly plan: Plan) {
    for (const { line, w } of plan.ways) for (let i = 1; i < line.length; i++) this.cuts.push([line[i - 1], line[i], w]);
  }
  private get size() {
    return this.plan.block ?? 460;
  }
  private spin([x, y]: P, way: 1 | -1): P {
    const r = ((this.plan.turn ?? 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r) * way;
    return [x * c + y * s, y * c - x * s];
  }
  private corner(i: number, j: number): P {
    const seed = this.plan.seed ?? 0, wander = 0.34;
    return this.spin([(i + (pick(i, j, seed + 3) - 0.5) * wander) * this.size, (j + (pick(i, j, seed + 7) - 0.5) * wander) * this.size], 1);
  }
  /** The ones that could be on the screen. */
  seen(cam: Camera) {
    if (!this.plan.block) return [];
    const edges = [[-30, -30], [cam.w + 30, -30], [-30, cam.h + 30], [cam.w + 30, cam.h + 30]].map(([x, y]) => this.spin(cam.ground(x, y), -1));
    const [xs, ys] = [edges.map((e) => e[0] / this.size), edges.map((e) => e[1] / this.size)];
    const list: Plot[] = [];
    for (let i = Math.floor(Math.min(...xs)) - 1; i <= Math.max(...xs) + 1; i++) for (let j = Math.floor(Math.min(...ys)) - 1; j <= Math.max(...ys) + 1; j++) list.push(this.plot(i, j));
    return list;
  }
  private plot(i: number, j: number) {
    const key = `${i} ${j}`;
    let plot = this.plots.get(key);
    if (!plot) this.plots.set(key, (plot = this.make(i, j)));
    return plot;
  }
  private make(i: number, j: number): Plot {
    const { parks = [], lakes = [] } = this.plan, seed = this.plan.seed ?? 0;
    const a = this.corner(i, j), b = this.corner(i + 1, j), c = this.corner(i + 1, j + 1), d = this.corner(i, j + 1);
    const at = (u: number, v: number): P => [0, 1].map((k) => (1 - u) * (1 - v) * a[k] + u * (1 - v) * b[k] + u * v * c[k] + (1 - u) * v * d[k]) as unknown as P;
    const many = (k: number) => 3 + Math.floor(pick(i, j, seed + k) * 3.4), m = many(11), n = many(13);
    const box = [a, b, c, d], x0 = Math.min(...box.map((p) => p[0])) - 60, x1 = Math.max(...box.map((p) => p[0])) + 60, y0 = Math.min(...box.map((p) => p[1])) - 60, y1 = Math.max(...box.map((p) => p[1])) + 60;
    const near = this.cuts.filter(([p, q]) => Math.max(p[0], q[0]) > x0 && Math.min(p[0], q[0]) < x1 && Math.max(p[1], q[1]) > y0 && Math.min(p[1], q[1]) < y1);
    /** Runs alongside a road that's already there. */
    const doubles = (p: P, q: P) => {
      const l = metres(p, q) || 1, dx = (q[0] - p[0]) / l, dy = (q[1] - p[1]) / l;
      return near.some(([s, e, w]) => {
        const k = metres(s, e) || 1, cross = Math.abs((dx * (e[1] - s[1]) - dy * (e[0] - s[0])) / k);
        if (cross > 0.5) return false;
        return [0.15, 0.5, 0.85].some((t) => off([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], s, e) < w / 2 + 26);
      });
    };
    const plot: Plot = { streets: [], parks: [], houses: [], trees: [] };
    const street = (p: P, q: P, w: number) => !doubles(p, q) && plot.streets.push([p, q, w]);
    for (let y = 0; y < n; y++) street(at(0, y / n), at(0, (y + 1) / n), 10);
    for (let x = 0; x < m; x++) street(at(x / m, 0), at((x + 1) / m, 0), 10);
    for (let x = 1; x < m; x++) for (let y = 0; y < n; y++) if (pick(i * 31 + x, j * 17 + y, seed + 19) > 0.14) street(at(x / m, y / n), at(x / m, (y + 1) / n), 6.5);
    for (let y = 1; y < n; y++) for (let x = 0; x < m; x++) if (pick(i * 23 + x, j * 29 + y, seed + 23) > 0.1) street(at(x / m, y / n), at((x + 1) / m, y / n), 6.5);

    const wide = this.size / m, deep = this.size / n, edge = 6.5;
    const each = (fn: (cell: (px: number, py: number) => P, die: (k: number) => number, isPark: boolean) => void) => {
      for (let x = 0; x < m; x++) for (let y = 0; y < n; y++) {
        const cell = (px: number, py: number) => at((x + px / wide) / m, (y + py / deep) / n), die = (k: number) => pick(i * 41 + x * 7, j * 43 + y * 5, seed + k);
        const middle = cell(wide / 2, deep / 2);
        if (![...parks, ...lakes].some((p) => inside(middle, p))) fn(cell, die, die(31) < 0.055);
      }
    };
    each((cell, _, isPark) => isPark && plot.parks.push([cell(edge, edge), cell(wide - edge, edge), cell(wide - edge, deep - edge), cell(edge, deep - edge)]));
    plot.build = () => each((cell, die, isPark) => {
      if (isPark) {
        for (let k = 0; k < 16; k++) plot.trees.push([cell(edge + 5 + die(50 + k) * (wide - 2 * edge - 10), edge + 5 + die(80 + k) * (deep - 2 * edge - 10)), 3 + die(110 + k) * 2.4]);
        return;
      }
      const lots = Math.max(2, Math.round((wide - edge * 2) / 15.5)), rows = deep > 58 ? 2 : 1, lw = (wide - edge * 2) / lots, ld = (deep - edge * 2) / rows;
      for (let r = 0; r < rows; r++) for (let l = 0; l < lots; l++) {
        const k = 200 + r * 60 + l * 4, x2 = edge + l * lw, y2 = edge + r * ld, chance = die(k);
        const centre = cell(x2 + lw / 2, y2 + ld / 2);
        if (chance < 0.09) {
          plot.trees.push([centre, 3 + die(k + 1) * 2.2]);
          continue;
        }
        const gap = 1 + die(k + 1) * 1.3, front = 1.5 + die(k + 2) * 2, back = 3 + die(k + 3) * Math.min(ld * 0.3, 10), [lo, hi] = r === 0 && rows > 1 ? [front, back] : rows > 1 ? [back, front] : [front, front];
        const foot = [cell(x2 + gap, y2 + lo), cell(x2 + lw - gap, y2 + lo), cell(x2 + lw - gap, y2 + ld - hi), cell(x2 + gap, y2 + ld - hi)];
        if (near.some(([p, q, w]) => [centre, ...foot].some((f) => off(f, p, q) < w / 2 + 2.5))) continue;
        plot.houses.push({ foot, tall: 5 + 4.5 * die(k + 2) });
        if (chance > 0.8) plot.trees.push([cell(x2 + lw * die(k + 3), r ? y2 + ld - 0.5 : y2 + 0.5), 2 + die(k + 1) * 1.6]);
      }
    });
    return plot;
  }
}

type G = CanvasRenderingContext2D;

/** Everything on it, from where the camera is. */
function draw(g: G, plan: Plan, town: Town, cam: Camera, { names = true }: { names?: boolean }) {
  const { w, h, scale } = cam, floor = cam.ahead(h) * 1.12 - 8, thin = plan.thin ?? 1;
  g.fillStyle = INK.land;
  g.fillRect(0, 0, w, h);

  /** A road, as long flat strips. Only what's in front of the camera. */
  const strip = (p: P, q: P, wide: number) => {
    let [a0, s0] = cam.turn(p), [a1, s1] = cam.turn(q);
    if (a0 < floor && a1 < floor) return;
    if (a0 < floor) (s0 += ((s1 - s0) * (floor - a0)) / (a1 - a0), (a0 = floor));
    else if (a1 < floor) (s1 += ((s0 - s1) * (floor - a1)) / (a0 - a1), (a1 = floor));
    const [x0, y0] = cam.put(a0, s0), [x1, y1] = cam.put(a1, s1);
    if ((x0 < -20 && x1 < -20) || (x0 > w + 20 && x1 > w + 20) || (y0 < -20 && y1 < -20) || (y0 > h + 20 && y1 > h + 20)) return;
    const l = Math.hypot(a1 - a0, s1 - s0);
    if (l < 0.01) return;
    const ua = ((a1 - a0) / l) * wide, us = ((s1 - s0) / l) * wide;
    const put = (a: number, s: number, first = false) => {
      const [x, y] = cam.put(a, s);
      if (first) g.moveTo(x, y);
      else g.lineTo(x, y);
    };
    put(a0 - ua - us, s0 - us + ua, true);
    put(a1 + ua - us, s1 + us + ua);
    put(a1 + ua + us, s1 + us - ua);
    put(a0 - ua + us, s0 - us - ua);
    g.closePath();
  };
  const paint = (ink: string, list: () => void) => {
    g.beginPath();
    list();
    g.fillStyle = ink;
    g.fill();
  };
  const area = (shape: readonly P[]) => {
    const pts = shape.map((p) => cam.turn(p));
    let first = true;
    const put = (a: number, s: number) => {
      const [x, y] = cam.put(a, s);
      if (first) g.moveTo(x, y);
      else g.lineTo(x, y);
      first = false;
    };
    pts.forEach(([a, s], i) => {
      const [pa, ps] = pts[(i || pts.length) - 1];
      if (a < floor !== pa < floor) put(floor, ps + ((s - ps) * (floor - pa)) / (a - pa));
      if (a >= floor) put(a, s);
    });
    g.closePath();
  };
  /** A soft shape, through these corners. */
  const pond = (shape: readonly P[]) => {
    const pts = shape.map((p) => cam.point(p)), mid = (a: readonly number[], b: readonly number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
    if (shape.some((p) => cam.turn(p)[0] < floor)) return area(shape);
    g.moveTo(...mid(pts[pts.length - 1], pts[0]));
    pts.forEach((p, i) => g.quadraticCurveTo(p[0], p[1], ...mid(p, pts[(i + 1) % pts.length])));
    g.closePath();
  };

  const plots = town.seen(cam), px = 1 / scale;
  paint(INK.park, () => plots.forEach((t) => t.parks.forEach(area)));
  // Little streets. From far away only the bigger ones are worth an edge.
  const small = scale > 0.16;
  const streets = (grow: number, only = 0) => plots.forEach((t) => t.streets.forEach(([p, q, wide]) => (wide > only && (small || wide > 8)) && strip(p, q, Math.max(wide, 1.5 * thin * px) / 2 + grow)));
  if (scale > 0.5) paint(INK.edge, () => streets(0.75 * px));
  paint(INK.street, () => streets(0));
  paint(INK.park, () => plan.parks?.forEach(pond));
  paint(INK.lake, () => plan.lakes?.forEach(pond));

  for (const kind of ["street", "road", "highway"] as const) {
    const list = (grow: number) => plan.ways.forEach((way) => {
      if ((way.kind ?? "road") !== kind) return;
      const half = Math.max(way.w, (kind === "highway" ? 4.4 : kind === "road" ? 3.4 : 1.8) * thin * px) / 2 + grow;
      for (let i = 1; i < way.line.length; i++) strip(way.line[i - 1], way.line[i], half);
    });
    paint(kind === "highway" ? INK.highwayEdge : kind === "road" ? INK.roadEdge : INK.edge, () => list(0.9 * thin * px));
    paint(kind === "highway" ? INK.highway : INK.road, () => list(0));
  }

  // Houses come up out of the ground as you get close.
  const up = clamp((scale - 0.75) / 0.5, 0, 1);
  if (up > 0) {
    for (const t of plots) {
      t.build?.();
      t.build = undefined;
    }
    const ahead = -cam.look.far * Math.sin((cam.look.lean * Math.PI) / 180), lit = new Path2D(), shade = new Path2D(), roof = new Path2D();
    for (const t of plots) for (const { foot, tall } of t.houses) {
      const turned = foot.map((p) => cam.turn(p));
      if (turned.some(([a]) => a < floor)) continue;
      const low = turned.map(([a, s]) => cam.put(a, s));
      if (low.every(([x]) => x < -10) || low.every(([x]) => x > w + 10) || low.every(([, y]) => y < -10) || low.every(([, y]) => y > h + 40)) continue;
      const z = tall * up, high = turned.map(([a, s]) => cam.put(a, s, z));
      high.forEach(([x, y], i) => (i ? roof.lineTo(x, y) : roof.moveTo(x, y)));
      roof.closePath();
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4, [a0, s0] = turned[i], [a1, s1] = turned[j];
        // Out of the wall is to the right of it, going round this way.
        const na = s0 - s1, ns = a1 - a0, sign = (turned[(i + 2) % 4][0] - a0) * na + (turned[(i + 2) % 4][1] - s0) * ns > 0 ? -1 : 1;
        if (((ahead - a0) * na + (0 - s0) * ns) * sign <= 0) continue;
        const wall = Math.abs(na) > Math.abs(ns) ? lit : shade;
        wall.moveTo(...low[i]);
        wall.lineTo(...low[j]);
        wall.lineTo(...high[j]);
        wall.lineTo(...high[i]);
        wall.closePath();
      }
    }
    g.globalAlpha = up;
    g.fillStyle = INK.shade;
    g.fill(shade, "nonzero");
    g.fillStyle = INK.lit;
    g.fill(lit, "nonzero");
    g.fillStyle = INK.roof;
    g.fill(roof);
    g.lineWidth = 0.7;
    g.strokeStyle = INK.roofLine;
    g.stroke(roof);
    const leaves = (ink: string, dx: number, dy: number, much: number) => paint(ink, () => plots.forEach((t) => t.trees.forEach(([p, r]) => {
      const [a, s] = cam.turn(p);
      if (a < floor) return;
      const [x, y] = cam.put(a, s, 3), size = (cam.f / cam.depth(a)) * r * much;
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return;
      g.moveTo(x + dx * size + size, y + dy * size);
      g.arc(x + dx * size, y + dy * size, size, 0, 7);
    })));
    leaves(INK.treeDark, 0.1, 0.16, 1);
    leaves(INK.tree, 0, 0, 0.92);
    g.globalAlpha = 1;
  }
  if (!names) return;

  /* What everything's called. */
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const taken: [number, number, number][] = [];
  const write = (text: string, x: number, y: number, turn: number, ink: string, font: string) => {
    g.font = font;
    const half = g.measureText(text).width / 2;
    if (x < half * 0.4 || x > w - half * 0.4 || y < 20 || y > h - 10 || taken.some(([tx, ty, th]) => Math.abs(tx - x) < th + half * 0.8 && Math.abs(ty - y) < 24)) return;
    taken.push([x, y, half * 0.8]);
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.lineWidth = 3.2;
    g.strokeStyle = ink === INK.water ? "rgba(168,216,243,.9)" : "rgba(255,255,255,.92)";
    g.strokeText(text, 0, 0);
    g.fillStyle = ink;
    g.fillText(text, 0, 0);
    g.restore();
  };
  for (const { at, text, water, big } of plan.names ?? []) {
    const [a] = cam.turn(at);
    if (a < floor) continue;
    const [x, y] = cam.point(at);
    write(text, x, y, 0, water ? INK.water : INK.place, `${big ? 600 : 500} ${big ? 15 : 13}px ${SYSTEM}`);
  }
  const every = 200 * 2 ** Math.ceil(Math.log2(Math.max((300 * px) / 200, 1)));
  for (const way of plan.ways) {
    if (!way.name || (way.kind === "street" && scale < 0.3)) continue;
    let gone = 0, next = every * 0.4;
    for (let i = 1; i < way.line.length; i++) {
      const p = way.line[i - 1], q = way.line[i], l = metres(p, q);
      for (; next < gone + l; next += every) {
        const t = (next - gone) / l, here: P = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], r = (bearing(p, q) * Math.PI) / 180, [a] = cam.turn(here);
        if (a < floor) continue;
        const [x0, y0] = cam.point([here[0] - Math.sin(r) * 8, here[1] - Math.cos(r) * 8]), [x1, y1] = cam.point([here[0] + Math.sin(r) * 8, here[1] + Math.cos(r) * 8]);
        let turn = Math.atan2(y1 - y0, x1 - x0);
        if (Math.abs(turn) > Math.PI / 2) turn += Math.PI;
        write(way.name, (x0 + x1) / 2, (y0 + y1) / 2, turn, INK.name, `500 12px ${SYSTEM}`);
      }
      gone += l;
    }
  }
}

const towns = new WeakMap<Plan, Town>();

/** The map, painted again only when the camera's moved. */
export function Streets<S extends Sim>({ stage, plan, look, w, h, names, className = "" }: { stage: Stage<S>; plan: Plan; look: (sim: S) => Look | null; w: number; h: number; names?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), was = useRef("");
  const town = useMemo(() => {
    let t = towns.get(plan);
    if (!t) towns.set(plan, (t = new Town(plan)));
    return t;
  }, [plan]);
  usePaint(stage, () => {
    const c = ref.current!, at = look(stage.sim);
    if (!at) return;
    const k = fit(c, w, h, stage.zoom * K, 900), now = `${k.toFixed(2)} ${w} ${h} ${at.e.toFixed(1)} ${at.n.toFixed(1)} ${at.far.toFixed(1)} ${at.lean.toFixed(2)} ${at.up.toFixed(2)}`;
    if (now === was.current) return;
    was.current = now;
    const g = c.getContext("2d", { alpha: false })!;
    g.setTransform(k, 0, 0, k, 0, 0);
    draw(g, plan, town, new Camera(at, w, h), { names });
  });
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute left-0 top-0 max-w-none ${className}`} style={{ width: w, height: h }} />;
}

/** A line on the map, for an svg. */
export function trail(cam: Camera, line: readonly P[], floor = cam.ahead(cam.h) * 1.6) {
  let d = "", pen = false, last: readonly [number, number] | null = null;
  for (const p of line) {
    let [a, s] = cam.turn(p);
    const here = [a, s] as const;
    if (a < floor) {
      if (pen && last) {
        s = last[1] + ((s - last[1]) * (floor - last[0])) / (a - last[0]);
        a = floor;
        const [x, y] = cam.put(a, s);
        d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      pen = false;
    } else {
      if (!pen && last && last[0] < floor) {
        const [x, y] = cam.put(floor, last[1] + ((s - last[1]) * (floor - last[0])) / (a - last[0]));
        d += `M${x.toFixed(1)} ${y.toFixed(1)}`;
        pen = true;
      }
      const [x, y] = cam.put(a, s);
      d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
      pen = true;
    }
    last = here;
  }
  return d;
}
