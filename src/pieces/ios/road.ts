import { clamp } from "@/engine/math";

/* Roads, and how they look from the air. Everything's in metres: east, then north. */

export type P = readonly [e: number, n: number];
const RAD = Math.PI / 180;

export const metres = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** Which way one place is from another, in degrees from north. */
export const bearing = (a: P, b: P) => Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD;
/** So many metres from a place, in a direction. */
export const from = ([e, n]: P, far: number, toward: number): P => [e + far * Math.sin(toward * RAD), n + far * Math.cos(toward * RAD)];

/** A road, asked about by how many metres along it you are. */
export class Route {
  /** Metres from the start to each point. */
  readonly along: number[] = [0];
  constructor(readonly points: P[], private streets: readonly (readonly [from: number, name: string])[] = [], private reach = 9) {
    for (let i = 1; i < points.length; i++) this.along.push(this.along[i - 1] + metres(points[i - 1], points[i]));
  }
  get length() {
    return this.along[this.along.length - 1];
  }
  get start() {
    return this.points[0];
  }
  get end() {
    return this.points[this.points.length - 1];
  }
  private leg(d: number) {
    let lo = 0, hi = this.along.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.along[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
  place(d: number): P {
    const i = this.leg(d), a = this.points[i], b = this.points[i + 1], t = clamp((d - this.along[i]) / Math.max(this.along[i + 1] - this.along[i], 0.01), 0, 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  /** Which way you're facing. Turns are taken over a few metres. */
  heading(d: number) {
    return bearing(this.place(Math.max(d - this.reach, 0)), this.place(Math.min(d + this.reach, this.length)));
  }
  /** How sharp the corner here is, up to 1. */
  bend(d: number, over = 26) {
    const here = this.place(d), turn = Math.abs(bearing(this.place(Math.max(d - over, 0)), here) - bearing(here, this.place(Math.min(d + over, this.length))));
    return Math.min(Math.min(turn, 360 - turn) / 70, 1);
  }
  stretch(a: number, b: number): P[] {
    if (b <= a) return [];
    return [this.place(a), ...this.points.filter((_, i) => this.along[i] > a && this.along[i] < b), this.place(b)];
  }
  street(d: number) {
    return (this.streets.findLast(([from]) => from <= d) ?? this.streets[0])[1];
  }
}

/** Where the map's looking, how far off the camera is, how far over it leans, and which way's up. */
export interface Look { e: number; n: number; far: number; lean: number; up: number }

export class Camera {
  private c: number;
  private s: number;
  private cp: number;
  private sp: number;
  /** What the camera sees is thirty degrees tall. */
  readonly f: number;
  constructor(readonly look: Look, readonly w: number, readonly h: number) {
    this.c = Math.cos(look.up * RAD);
    this.s = Math.sin(look.up * RAD);
    this.cp = Math.cos(look.lean * RAD);
    this.sp = Math.sin(look.lean * RAD);
    this.f = h / 2 / Math.tan(15 * RAD);
  }
  /** Points on the screen to a metre, in the middle. */
  get scale() {
    return this.f / this.look.far;
  }
  /** How far ahead of the middle of the map it is, and how far to the right. */
  turn([e, n]: P): [ahead: number, side: number] {
    const x = e - this.look.e, y = n - this.look.n;
    return [y * this.c + x * this.s, x * this.c - y * this.s];
  }
  depth(a: number, z = 0) {
    return this.look.far + a * this.sp - z * this.cp;
  }
  put(a: number, s: number, z = 0): [x: number, y: number] {
    const d = this.depth(a, z);
    return [this.w / 2 + (this.f * s) / d, this.h / 2 - (this.f * (a * this.cp + z * this.sp)) / d];
  }
  point(p: P, z = 0) {
    const [a, s] = this.turn(p);
    return this.put(a, s, z);
  }
  /** How far ahead of the middle a point this far down the screen is. */
  ahead(y: number) {
    const u = this.h / 2 - y;
    return (this.look.far * u) / (this.f * this.cp - u * this.sp);
  }
  /** The place under a point on the screen. */
  ground(x: number, y: number): P {
    const a = this.ahead(y), s = ((x - this.w / 2) * this.depth(a)) / this.f;
    return [this.look.e + s * this.c + a * this.s, this.look.n - s * this.s + a * this.c];
  }
}
