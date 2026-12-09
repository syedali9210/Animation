import type { Stage } from "./stage";

/** Notices the moment a piece stops moving after someone set it off. */
export class Ending {
  private last: number[] = [];
  private lo: number[] = [];
  private hi: number[] = [];
  private moved = 0;
  private still = 0;
  private t = 0;
  /** Someone asked to see the loop from the top, so its end counts too. */
  loop = false;

  watch(stage: Stage<any>, dt: number): "settle" | "finish" | null {
    const before = this.t;
    this.t = stage.t;
    if (stage.mode === "demo") {
      this.last = [];
      this.moved = 0;
      if (!this.loop || stage.t >= before) return null;
      this.loop = false;
      return "finish";
    }
    this.loop = false;
    const now = stage.piece.tracks.map((k) => k.read(stage.sim));
    if (this.last.length !== now.length) {
      this.last = this.lo = this.hi = now;
      return null;
    }
    const rate = Math.max(...now.map((v, i) => Math.abs(v - this.last[i]) / Math.max(this.hi[i] - this.lo[i], 1e-3))) / Math.max(dt, 1 / 240);
    this.lo = now.map((v, i) => Math.min(v, this.lo[i]));
    this.hi = now.map((v, i) => Math.max(v, this.hi[i]));
    this.last = now;
    if (rate > 0.2) {
      this.moved += dt;
      this.still = 0;
    } else this.still += dt;
    if (stage.held || this.moved < 0.12 || this.still < 0.12) return null;
    this.moved = 0;
    this.lo = this.hi = now;
    return "settle";
  }
}
