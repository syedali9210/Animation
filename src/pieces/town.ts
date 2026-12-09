import { hash, lerp, mixHex, norm } from "@/engine/math";

/*
 * A town, for something to be delivered in. It's a grid with every corner nudged, two parks and a river.
 *
 * It's drawn on a canvas, fresh, so it's sharp however close you are.
 */

export type P = readonly [x: number, y: number];
const XS = [-440, -300, -160, -20, 120, 245, 380, 500, 630, 760, 900, 1040, 1180, 1320, 1460];
const YS = [-460, -320, -180, -40, 100, 240, 360, 490, 620, 740, 870, 1010, 1150, 1290, 1430, 1570, 1710];
/** The wide ones. */
const WIDE = { x: [245, 760], y: [360, 870] };
const RIVER: P[] = [[-620, 400], [-230, 520], [10, 640], [118, 790], [96, 980], [128, 1160], [40, 1400], [70, 1680], [-20, 1960]];
/** Between which streets. */
const PARKS = [[500, 490, 760, 740], [900, 240, 1040, 360], [-20, 100, 120, 240]];

const jog = (n: number) => (hash(n) - 0.5) * 24;
/** The whole town leans, and the streets bow, because nobody planned it. */
const node = (c: number, r: number): P => {
  const x = XS[c] + jog(c * 7.1 + r * 3.3), y = YS[r] + jog(c * 2.7 + r * 9.1 + 40);
  return [x + (y - 620) * 0.07 + Math.sin(y / 330) * 22, y - (x - 500) * 0.1 + Math.sin(x / 300) * 18];
};
/** The corner of two streets. */
export const corner = ([x, y]: P) => node(XS.indexOf(x), YS.indexOf(y));
export const between = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const apart = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** How far it is from the river. */
const dry = (p: P) => Math.min(...RIVER.slice(1).map((b, i) => {
  const a = RIVER[i], dx = b[0] - a[0], dy = b[1] - a[1];
  return apart(p, between(a, b, norm((p[0] - a[0]) * dx + (p[1] - a[1]) * dy, 0, dx * dx + dy * dy)));
}));
/** Can you go along here? Not through a park, and only the wide ones have a bridge. */
const inPark = (x0: number, y0: number, x1: number, y1: number) => PARKS.some(([l, t, r, b]) => (x0 === x1 ? x0 > l && x0 < r && y0 >= t && y1 <= b : y0 > t && y0 < b && x0 >= l && x1 <= r));
const EDGES: [a: number, b: number][] = [];
const id = (c: number, r: number) => c * YS.length + r;
const at = (n: number) => node(Math.floor(n / YS.length), n % YS.length);
const isWide = (a: number, b: number) => (Math.floor(a / YS.length) === Math.floor(b / YS.length) ? WIDE.x.includes(XS[Math.floor(a / YS.length)]) : WIDE.y.includes(YS[a % YS.length]));
/** Somebody built across some of the others, as long as it's not somewhere anyone's going. */
const built = (c: number, r: number, n: number) => hash(c * 13.7 + r * 5.1 + n) < 0.2 && !(XS[c] >= 245 && XS[c] <= 900 && YS[r] >= 360 && YS[r] <= 1150);
XS.forEach((x, c) => YS.forEach((y, r) => {
  ([[1, 0], [0, 1]] as const).forEach(([dc, dr], n) => {
    if (c + dc >= XS.length || r + dr >= YS.length || inPark(x, y, XS[c + dc], YS[r + dr])) return;
    const a = id(c, r), b = id(c + dc, r + dr);
    if (!isWide(a, b) && (built(c, r, n) || [0, 0.25, 0.5, 0.75, 1].some((t) => dry(between(at(a), at(b), t)) < 46))) return;
    EDGES.push([a, b]);
  });
}));

/** The nearest bit of road. */
export function curb(p: P) {
  let best = { at: p, edge: EDGES[0], far: Infinity };
  for (const edge of EDGES) {
    const a = at(edge[0]), b = at(edge[1]), dx = b[0] - a[0], dy = b[1] - a[1];
    const q = between(a, b, norm((p[0] - a[0]) * dx + (p[1] - a[1]) * dy, 0, dx * dx + dy * dy)), far = apart(p, q);
    if (far < best.far) best = { at: q, edge, far };
  }
  return best;
}

/** How to get from one to the other, by road. */
export function directions(from: P, to: P): P[] {
  const a = curb(from), b = curb(to);
  if (a.edge === b.edge) return [a.at, b.at];
  const far = new Map(a.edge.map((n) => [n, apart(a.at, at(n))])), via = new Map<number, number>(), todo = new Set(a.edge), done = new Set<number>();
  while (todo.size) {
    const n = [...todo].reduce((x, y) => (far.get(x)! < far.get(y)! ? x : y));
    todo.delete(n);
    done.add(n);
    for (const [i, j] of EDGES) {
      const o = i === n ? j : j === n ? i : -1, d = far.get(n)! + (o < 0 ? 0 : apart(at(n), at(o)));
      if (o < 0 || done.has(o) || d >= (far.get(o) ?? Infinity)) continue;
      far.set(o, d);
      via.set(o, n);
      todo.add(o);
    }
  }
  const end = b.edge.reduce((x, y) => (far.get(x)! + apart(at(x), b.at) < far.get(y)! + apart(at(y), b.at) ? x : y)), out = [b.at];
  for (let n: number | undefined = end; n !== undefined; n = via.get(n)) out.unshift(at(n));
  return [a.at, ...out];
}

/** A way of getting there. */
export class Way {
  private legs: number[];
  readonly length: number;
  constructor(readonly points: P[]) {
    this.legs = points.slice(1).map((p, i) => apart(points[i], p));
    this.length = this.legs.reduce((a, b) => a + b, 0);
  }
  /** Where you are when you've gone that far, and which way you're facing. */
  at(far: number) {
    let i = 0;
    while (i < this.legs.length - 1 && far > this.legs[i]) far -= this.legs[i++];
    const a = this.points[i], b = this.points[i + 1], [x, y] = between(a, b, norm(far, 0, this.legs[i] || 1));
    return { x, y, leg: i, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  /** From here to there. */
  part(from: number, to: number): P[] {
    const a = this.at(from), b = this.at(to);
    return [[a.x, a.y], ...this.points.slice(a.leg + 1, b.leg + 1), [b.x, b.y]];
  }
  /** What's left. */
  rest(far: number) {
    return this.part(far, this.length);
  }
}

/** `off` is how far to the side of the road it is. */
const LABELS = ([
  ["Market Street", [630, 360], [760, 360], 0],
  ["Station Road", [245, 620], [245, 870], 0],
  ["Rose Lane", [760, 1010], [900, 1010], 0],
  ["Park Road", [500, 490], [500, 740], -15],
  ["Mill Street", [900, 620], [900, 870], 0],
  ["Orchard Road", [760, 870], [1040, 870], 0],
  ["Church Lane", [245, 490], [380, 490], 0],
] as [text: string, from: P, to: P, off: number][]).map(([text, from, to, off]) => {
  const a = corner(from), b = corner(to);
  return { text, off, at: between(a, b, 0.5), turn: Math.atan2(b[1] - a[1], b[0] - a[0]) };
});

function build() {
  const through = (points: P[], path = new Path2D()) => {
    points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    return path;
  };
  const small = new Path2D(), big = new Path2D(), homes = new Path2D(), parks = new Path2D(), river = new Path2D(), pond = new Path2D();
  for (const [a, b] of EDGES) through([at(a), at(b)], isWide(a, b) ? big : small);
  for (const [l, t, r, b] of PARKS) {
    const across = XS.filter((x) => x >= l && x <= r), down = YS.filter((y) => y >= t && y <= b);
    through([...across.map((x) => corner([x, t])), ...down.map((y) => corner([r, y])), ...across.toReversed().map((x) => corner([x, b])), ...down.toReversed().map((y) => corner([l, y]))], parks);
    parks.closePath();
  }
  RIVER.forEach((p, i) => {
    const next = RIVER[i + 1];
    if (!i) river.moveTo(p[0], p[1]);
    else if (next) river.quadraticCurveTo(p[0], p[1], (p[0] + next[0]) / 2, (p[1] + next[1]) / 2);
    else river.lineTo(p[0], p[1]);
  });
  const trees = new Path2D();
  PARKS.forEach(([l, t, r, b], n) => {
    const p = [corner([l, t]), corner([r, t]), corner([l, b]), corner([r, b])];
    for (let i = 0; i < (n ? 9 : 34); i++) {
      const u = 0.07 + hash(i * 3.7 + n) * 0.86, v = 0.07 + hash(i * 8.9 + n) * 0.86, big = 5 + hash(i * 1.3) * 5;
      if (!n && Math.hypot((u - 0.52) * 260, (v - 0.52) * 400) < 88) continue;
      const [x, y] = between(between(p[0], p[1], u), between(p[2], p[3], u), v);
      trees.moveTo(x + big, y);
      trees.arc(x, y, big, 0, Math.PI * 2);
    }
  });
  const [px, py] = between(corner([500, 490]), corner([760, 740]), 0.52);
  pond.ellipse(px, py, 62, 34, -0.3, 0, Math.PI * 2);
  // Houses, round the edges of every block.
  for (let c = 0; c + 1 < XS.length; c++) for (let r = 0; r + 1 < YS.length; r++) {
    if (PARKS.some(([l, t, rr, b]) => XS[c] >= l && XS[c + 1] <= rr && YS[r] >= t && YS[r + 1] <= b)) continue;
    const a = node(c, r), b = node(c + 1, r), d = node(c, r + 1), e = node(c + 1, r + 1);
    const inside = (u: number, v: number) => between(between(a, b, u), between(d, e, u), v);
    const many = 3 + Math.floor(hash(c * 5.3 + r * 1.7) * 2);
    for (let i = 0; i < many; i++) for (const side of [0, 1]) {
      const n = c * 31 + r * 17 + i * 3 + side, u0 = lerp(0.13, 0.87, i / many) + 0.012, u1 = lerp(0.13, 0.87, (i + 1) / many) - 0.012, deep = 0.2 + hash(n) * 0.14;
      if (hash(n + 0.5) < 0.16) continue;
      const v0 = side ? 1 - 0.14 - deep : 0.14, v1 = side ? 1 - 0.14 : 0.14 + deep, mid = inside((u0 + u1) / 2, (v0 + v1) / 2);
      if (dry(mid) < 74) continue;
      through([inside(u0, v0), inside(u1, v0), inside(u1, v1), inside(u0, v1)], homes);
      homes.closePath();
    }
  }
  return { small, big, homes, parks, trees, river, pond };
}
let town: ReturnType<typeof build> | null = null;

export interface View { x: number; y: number; zoom: number }

/** Everything that doesn't move. `view.x` and `y` are where its corner is on the screen, and `k` is how many pixels there are to a point. */
export function drawTown(g: CanvasRenderingContext2D, k: number, w: number, h: number, { x, y, zoom: z }: View, font: string) {
  town ??= build();
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = "#f5f3ee";
  g.fillRect(0, 0, w, h);
  g.setTransform(k * z, 0, 0, k * z, k * x, k * y);
  g.lineCap = g.lineJoin = "round";
  g.fillStyle = "#d5ecc8";
  g.fill(town.parks);
  g.fillStyle = "#c4e3b4";
  g.fill(town.trees);
  g.strokeStyle = g.fillStyle = "#b7dcf5";
  g.lineWidth = 72;
  g.stroke(town.river);
  g.fill(town.pond);
  g.fillStyle = "#ebe7de";
  g.fill(town.homes);
  // Wider as you get closer, but not by as much.
  const wide = z ** -0.4;
  for (const [path, road] of [[town.small, 9], [town.big, 15]] as const) {
    g.strokeStyle = "#dfdacf";
    g.lineWidth = road * wide + 1.5 / z;
    g.stroke(path);
    g.strokeStyle = "#fff";
    g.lineWidth = road * wide;
    g.stroke(path);
  }
  if (z < 0.36) return;
  g.font = `500 11px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 3;
  g.strokeStyle = "#ffffffe6";
  g.fillStyle = "#6f6a5f";
  g.globalAlpha = norm(z, 0.36, 0.42);
  for (const l of LABELS) {
    g.setTransform(k, 0, 0, k, k * (x + l.at[0] * z), k * (y + l.at[1] * z));
    g.rotate(l.turn);
    g.strokeText(l.text, 0, l.off + 0.5);
    g.fillText(l.text, 0, l.off + 0.5);
  }
  g.globalAlpha = 1;
}

/** A line along the road. `upto` is how much of it, from 0 to 1. */
export function drawWay(g: CanvasRenderingContext2D, k: number, { x, y, zoom: z }: View, points: P[], { color, width, upto = 1, edge = 4, dots = false }: { color: string; width: number; upto?: number; edge?: number; dots?: boolean }) {
  if (points.length < 2 || upto <= 0) return;
  g.setTransform(k, 0, 0, k, k * x, k * y);
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  let left = points.slice(1).reduce((sum, p, i) => sum + apart(points[i], p), 0) * upto;
  g.moveTo(points[0][0] * z, points[0][1] * z);
  for (let i = 1; i < points.length && left > 0; i++) {
    const leg = apart(points[i - 1], points[i]), p = between(points[i - 1], points[i], Math.min(1, left / (leg || 1))), next = points[i + 1];
    // Round the corner, unless that's as far as it goes.
    if (next && left > leg) g.arcTo(points[i][0] * z, points[i][1] * z, next[0] * z, next[1] * z, Math.min(9, (leg * z) / 2, (apart(points[i], next) * z) / 2));
    else g.lineTo(p[0] * z, p[1] * z);
    left -= leg;
  }
  if (dots) g.setLineDash([0.1, width * 2]);
  else if (edge) {
    g.strokeStyle = "#fff";
    g.lineWidth = width + edge;
    g.stroke();
  }
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  g.setLineDash([]);
}

/** Whoever's bringing it, from above: a blue scooter with a box on the back. They're facing right until you turn them. */
export function drawRider(g: CanvasRenderingContext2D, k: number, x: number, y: number, turn: number, gray: number) {
  const blue = mixHex("#1769f5", "#8b94a1", gray), pale = mixHex("#5c9bff", "#b3bac4", gray), dark = mixHex("#1d2632", "#5b6472", gray);
  const blob = (fill: string, draw: () => void) => {
    g.fillStyle = fill;
    g.beginPath();
    draw();
    g.fill();
  };
  g.setTransform(k, 0, 0, k, k * x, k * y);
  g.rotate(turn);
  g.shadowColor = "#10182866";
  g.shadowBlur = 7 * k;
  g.shadowOffsetY = 3 * k;
  blob(dark, () => {
    g.roundRect(-24, -2.6, 12, 5.2, 2.6);
    g.roundRect(13, -2.4, 12, 4.8, 2.4);
  });
  blob(blue, () => {
    g.moveTo(-18, -5.5);
    g.bezierCurveTo(-6, -8, 6, -7, 14, -4.6);
    g.quadraticCurveTo(18.5, 0, 14, 4.6);
    g.bezierCurveTo(6, 7, -6, 8, -18, 5.5);
    g.closePath();
  });
  blob(blue, () => g.roundRect(-23, -9.5, 17, 19, 4.5));
  g.shadowColor = "transparent";
  blob(pale, () => g.roundRect(-20.8, -7.3, 12.6, 14.6, 3));
  blob(pale, () => g.ellipse(12.5, 0, 2.6, 4.4, 0, 0, Math.PI * 2));
  g.strokeStyle = dark;
  g.lineCap = "round";
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(9.5, -10);
  g.lineTo(9.5, 10);
  g.stroke();
  // Arms, shoulders, helmet.
  g.lineWidth = 4.2;
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(-1, 6.8 * s);
    g.quadraticCurveTo(5, 10 * s, 8.6, 8.6 * s);
  }
  g.stroke();
  blob(dark, () => g.ellipse(-1.6, 0, 4.8, 8.6, 0, 0, Math.PI * 2));
  blob("#ffffff", () => g.arc(1.4, 0, 6, 0, Math.PI * 2));
  blob(dark, () => {
    g.arc(1.4, 0, 6, -0.95, 0.95);
    g.arc(-0.4, 0, 5.2, 0.8, -0.8, true);
    g.closePath();
  });
}
