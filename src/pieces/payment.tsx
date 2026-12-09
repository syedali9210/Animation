"use client";
import { useRef } from "react";
import { LENSES, POSE } from "@/clay";
import { drawShader } from "@/engine/gl";
import { useFrame } from "@/engine/hooks";
import { clamp, lerp } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Piece, Sim, Stage } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { fit, light } from "./claykit";
import { Box, Finger, FingerDot, W, click, pct, px, useDrag } from "./kit";
import { ROOM, Shell, StatusBar, swap } from "./phone";

/** The screen, and where it is in the piece. Everything else here is measured from its corner. */
const SCREEN = { w: 360, h: 783, y: -387 };
const PLANS = [
  { name: "Yearly", price: 24, note: "$2 a month" },
  { name: "Monthly", price: 3, note: "Pay as you go" },
];
const PLAN = { x: [32, 184], y: 555, w: 144, h: 68 };
const PAY = { x: 32, y: 641, w: 296, h: 58 };
/** Where the sheet's top is: choosing, waiting, and once it's only a receipt. */
const TOP = [457, 508, 691];
/** Where the wave starts, which is where the tick is. */
const TICK = 690;
/** How long the ring takes to close before the tick goes in it. */
const CLOSE = 0.16;

class PaymentSim implements Sim {
  finger = new Finger(250, 120);
  cue?: (name: string) => void;
  state: "ready" | "waiting" | "yes" | "no" = "ready";
  /** How long it's been that. */
  since = 0;
  /** It's been turned down once, so the next one goes through. */
  failed = false;
  /** The answer is showing. */
  told = false;
  at = 0;
  plan = new Spring(0);
  push = new Spring(0);
  /** From a button to a circle. */
  small = new Spring(0);
  /** From a sheet to a receipt. */
  tray = new Spring(0);
  yes = new Spring(0);
  no = new Spring(0);
  ring = new Spring(0);
  closed = new Spring(0);
  said = new Spring(0);
  pop = new Spring(0);
  shake = new Spring(0);
  mark = 0;
  wave = 0;
  focus = 0;
  /** How much of the film has played. */
  film = 0;
  private spin = 1.2;
  constructor(public v: Values) {}

  get open() {
    return this.state === "ready";
  }
  get paid() {
    return this.state === "yes" && this.told;
  }
  choose(i: number) {
    if (!this.open || this.at === i) return;
    this.at = i;
    this.plan.target = i;
    this.cue?.("tick");
  }
  press(on: boolean) {
    this.push.target = on && this.open ? 1 : 0;
  }
  pay() {
    // Seen enough of the tick? Tap it, and there's your receipt.
    if (this.paid) this.since = Math.max(this.since, CLOSE + this.v.tick + 1);
    if (!this.open) return;
    this.press(false);
    this.go("waiting");
    this.small.target = 1;
    this.cue?.("tap");
  }
  again() {
    if (this.open && !this.failed) return;
    this.failed = false;
    this.leave();
    this.cue?.("undo");
  }
  cancel() {
    this.press(false);
  }
  get busy() {
    return !this.open || this.failed;
  }

  private go(state: PaymentSim["state"]) {
    this.state = state;
    this.since = 0;
    this.told = false;
  }
  private leave() {
    this.go("ready");
    for (const s of [this.small, this.tray, this.yes, this.no]) s.target = 0;
  }
  private tell() {
    const yes = this.state === "yes";
    this.told = true;
    this.mark = 0;
    (yes ? this.yes : this.no).target = 1;
    if (yes) this.pop.v += 10;
    else this.shake.v += 620;
    this.cue?.(yes ? "paid" : "declined");
  }

  step(dt: number) {
    const { v } = this;
    this.finger.step(dt);
    this.since += dt;
    if (this.state === "waiting" && this.since >= Math.max(v.bank, v.least / 1000)) this.go(v.answer === "no" && !this.failed ? "no" : "yes");
    const answered = this.state === "yes" || this.state === "no";
    if (answered && !this.told && this.since > CLOSE) this.tell();
    if (this.told) this.mark = clamp(this.mark + dt / v.tick, 0, 1);
    else if (this.yes.x < 0.05 && this.no.x < 0.05) this.mark = 0;

    const { paid } = this;
    if (paid) {
      this.wave = Math.min(10, this.wave + (dt * v.wave) / 100);
      this.tray.target = this.since > CLOSE + v.tick + 0.8 ? 1 : 0;
      if (this.since > 16) this.again();
    } else {
      this.wave = Math.max(0, this.wave - dt * 20);
    }
    if (this.state === "no" && this.since > 1.7) {
      this.failed = true;
      this.leave();
    }
    if (this.failed && this.open && this.since > 16) this.again();
    if (motion.reduced) this.mark = this.told ? 1 : this.mark;
    this.focus = clamp(this.focus + (paid ? dt : -dt) * 3, 0, 1);
    if (!motion.reduced) this.film += dt * (paid ? 1 : 0.3);

    this.plan.step(dt, v.response * 0.8, Math.max(v.damping, 0.8));
    this.push.step(dt, 0.18, 0.9);
    this.small.step(dt, v.response, v.damping);
    this.tray.step(dt, v.response * 1.15, v.damping);
    this.yes.step(dt, 0.34, 1);
    this.no.step(dt, 0.34, 1);
    this.pop.step(dt, 0.34, 0.45);
    this.shake.step(dt, 0.24, 0.22);
    this.ring.target = this.state === "waiting" || (answered && !this.told) ? 1 : 0;
    this.ring.step(dt, 0.3, 1);
    this.closed.target = answered ? 1 : 0;
    this.closed.step(dt, 0.16, 1);
    if (this.told) this.said.target = 1;
    else if (!this.open || this.small.x < 0.1) this.said.target = 0;
    this.said.step(dt, 0.34, 1);
    this.spin -= dt * lerp(6.4, 10, clamp(this.closed.x, 0, 1));
  }

  /** Where things have got to, in the screen's points. */
  get top() {
    return lerp(lerp(TOP[0], TOP[1], this.small.x), TOP[2], this.tray.x);
  }
  get button() {
    const s = this.small.x, t = this.tray.x, k = (1 - this.push.x * 0.03) * (1 + this.pop.x * 0.16);
    return {
      x: lerp(W / 2, 50, t),
      y: lerp(lerp(PAY.y + PAY.h / 2, TICK, s), 733, t),
      w: Math.max(18, lerp(lerp(PAY.w / 2, 29, s), 20, t) * k),
      h: Math.max(18, lerp(29, 20, t) * k),
    };
  }
  /** The price is in the button, then it's the whole sheet, then it's on the receipt. It's always the same one. */
  get price() {
    const s = this.small.x, t = this.tray.x;
    return {
      x: lerp(lerp(198, W / 2, s), 324 - lerp(16, 11, this.plan.x), t),
      y: lerp(lerp(PAY.y + PAY.h / 2, 568, s), 733, t),
      k: lerp(lerp(17 / 56, 1, s), 17 / 56, t),
    };
  }
  pose(u: Float32Array, pixel: number) {
    const { v, button: b } = this, up = (y: number) => (SCREEN.h / 2 - y) / 100;
    const still = motion.reduced;
    u.set([this.film, pixel, still ? 0 : this.wave, this.told && !still ? clamp(1 - this.wave / 9, 0, 1) * clamp(this.wave * 2, 0, 1) : 0, up(TICK), v.bend / 100, still ? this.focus : 0]);
    u.set([up(this.top), this.shake.x / 100, (b.x - W / 2) / 100, up(b.y), b.w / 100, b.h / 100], 7);
    u.set([clamp(this.ring.x, 0, 1), this.spin % (Math.PI * 2), clamp(this.closed.x, 0, 1), Math.max(0, this.yes.x), Math.max(0, this.no.x), 1 - (1 - this.mark) ** 3], 13);
    u.set(light(v.light), 19);
  }
}

const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const LENGTH = 724;
/** What the shader gets instead of a picture. Here, the words are the page's own. */
let blank: HTMLCanvasElement | undefined;

function PaymentView({ stage }: { stage: Stage<PaymentSim> }) {
  const all = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const locked = useRef<HTMLParagraphElement>(null);
  const playing = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const played = useRef<HTMLSpanElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const offer = useRef<HTMLDivElement>(null);
  const sorry = useRef<HTMLDivElement>(null);
  const chosen = useRef<HTMLSpanElement>(null);
  const plans = useRef<(HTMLButtonElement | null)[]>([]);
  const pay = useRef<HTMLButtonElement>(null);
  const verb = useRef<HTMLSpanElement>(null);
  const price = useRef<HTMLDivElement>(null);
  const prices = useRef<(HTMLSpanElement | null)[]>([]);
  const waiting = useRef<HTMLParagraphElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  const receipt = useRef<HTMLButtonElement>(null);
  const news = useRef<HTMLParagraphElement>(null);
  const u = useRef(new Float32Array(POSE));
  const [w, h] = LENSES.payment.room;
  const drag = useDrag(stage, { down: () => stage.sim.press(true), up: () => stage.sim.press(false) });

  useFrame(stage, () => {
    const { sim } = stage;
    const s = clamp(sim.small.x, 0, 1), t = clamp(sim.tray.x, 0, 1), shake = `translateX(${sim.shake.x}px)`;
    all.current!.classList.toggle("handed-over", stage.outside);

    film.current!.style.transform = `translateY(${sim.top - 22}px) translateY(-100%)`;
    const seen = sim.paid ? clamp(sim.wave / 3, 0, 1) : clamp((sim.wave - 7) / 3, 0, 1);
    swap(locked.current!, 1 - clamp(seen * 2, 0, 1), -6);
    swap(playing.current!, clamp(seen * 2 - 1, 0, 1), 6);
    const at = 120 + sim.film;
    bar.current!.style.transform = `scaleX(${at / LENGTH})`;
    if (played.current!.textContent !== clockOf(at)) played.current!.textContent = clockOf(at);

    const choosing = 1 - clamp(s * 2.4, 0, 1);
    swap(front.current!, choosing, -10);
    front.current!.style.transform += shake;
    offer.current!.style.opacity = sim.failed ? "0" : "1";
    sorry.current!.style.opacity = sim.failed ? "1" : "0";
    front.current!.inert = choosing < 0.6;
    chosen.current!.style.transform = `translateX(${sim.plan.x * (PLAN.x[1] - PLAN.x[0])}px)`;
    plans.current.forEach((el, i) => {
      el?.setAttribute("aria-checked", String(sim.at === i));
      el?.setAttribute("tabindex", sim.at === i ? "0" : "-1");
    });

    const p = sim.price, hue = clamp(s * 2.6, 0, 1);
    price.current!.style.transform = `translate(${p.x + sim.shake.x}px, ${p.y}px) scale(${p.k})`;
    price.current!.style.color = `color-mix(in srgb, #17141f ${hue * 100}%, #fff)`;
    prices.current.forEach((el, i) => {
      const off = i - sim.plan.x;
      el!.style.opacity = String(clamp(1 - Math.abs(off) * 1.6, 0, 1));
      el!.style.transform = `translate(-50%, calc(-50% + ${off * 30}px))`;
    });
    verb.current!.style.transform = `translate(${lerp(162, 167, sim.plan.x)}px, ${PAY.y + PAY.h / 2}px) translate(-50%, -50%)`;
    verb.current!.style.opacity = String(clamp(1 - s * 4, 0, 1));

    const middle = clamp(s * 2.4 - 1.4, 0, 1) * (1 - clamp(t * 3, 0, 1)), said = clamp(sim.said.x, 0, 1);
    swap(waiting.current!, middle * (1 - clamp(said * 2, 0, 1)), -6);
    swap(answer.current!, middle * clamp(said * 2 - 1, 0, 1), 6);
    const words = sim.state === "yes" ? "Paid" : sim.state === "no" ? "Payment not completed" : answer.current!.textContent!;
    if (sim.told && answer.current!.textContent !== words) answer.current!.textContent = words;
    const tell = sim.state === "waiting" ? "Checking with your bank" : sim.told ? (sim.state === "yes" ? `Paid $${PLANS[sim.at].price}` : "Payment not completed. You haven’t been charged.") : "";
    if (stage.mode === "live" && news.current!.textContent !== tell) news.current!.textContent = tell;

    // One of these at a time, and the keyboard goes with it.
    const done = t > 0.6, r = receipt.current!, b = pay.current!;
    if (r.inert === done) {
      const held = document.activeElement === b || document.activeElement === r;
      r.inert = !done;
      b.inert = done;
      if (held) (done ? r : b).focus({ preventScroll: true });
    }
    b.setAttribute("aria-disabled", String(!sim.open && !sim.paid));
    b.setAttribute("aria-label", sim.paid ? "See the receipt" : `Pay $${PLANS[sim.at].price}`);
    const shown = clamp(t * 2 - 1, 0, 1);
    r.style.opacity = String(shown);
    r.style.filter = shown < 0.98 ? `blur(${(1 - shown) * 6}px)` : "";

    if (stage.outside) return;
    const k = fit(canvas.current!, w, h, stage.zoom, 900);
    if (!blank) {
      blank = document.createElement("canvas");
      blank.width = blank.height = 2;
      blank.getContext("2d");
    }
    sim.pose(u.current, 0.01 / k);
    drawShader("payment", canvas.current!, 0, { u: u.current }, blank);
  });

  return (
    <Box>
      <div ref={all} className="absolute inset-0">
        <Shell><canvas ref={canvas} aria-hidden className="absolute left-0 top-0 max-w-none" style={{ width: w, height: h }} /></Shell>
        <div className="absolute left-0 overflow-hidden rounded-[55px] text-[#17141f]" style={{ top: SCREEN.y, width: SCREEN.w, height: SCREEN.h }}>
          <StatusBar className="text-white" />
          <div ref={film} aria-hidden className="pointer-events-none absolute inset-x-[32px] top-0 text-white">
            <p className="text-[32px] font-semibold leading-tight tracking-[-0.022em]">Golden hour</p>
            <div className="grid h-[24px] items-center pt-[4px] text-[15px] [&>*]:col-start-1 [&>*]:row-start-1">
              <p ref={locked} className="text-white/85">That’s the end of the preview</p>
              <div ref={playing} className="flex items-center gap-[10px] text-[13px] tabular-nums opacity-0">
                <span ref={played} className="w-[30px]">2:00</span>
                <span className="h-[4px] flex-1 overflow-hidden rounded-full bg-white/30"><span ref={bar} className="block h-full origin-left bg-white" /></span>
                <span>{clockOf(LENGTH)}</span>
              </div>
            </div>
          </div>

          <div ref={front} className="absolute inset-0">
            <div className="absolute inset-x-[32px] top-[480px] grid [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:transition-opacity [&>*]:duration-200">
              <div ref={offer}>
                <p className="text-[22px] font-semibold leading-[28px] tracking-[-0.02em]">Watch the rest</p>
                <p className="text-[15px] leading-[22px] text-[#6c6679]">Every film, on anything with a screen.</p>
              </div>
              <div ref={sorry} className="opacity-0">
                <p className="text-[22px] font-semibold leading-[28px] tracking-[-0.02em]">That didn’t go through</p>
                <p className="text-[15px] leading-[22px] text-[#6c6679]">You haven’t been charged. Try it again?</p>
              </div>
            </div>
            <div role="radiogroup" aria-label="Plan">
              <span ref={chosen} aria-hidden className="pointer-events-none absolute z-10 rounded-[20px] ring-2 ring-inset ring-[#17141f]" style={{ left: PLAN.x[0], top: PLAN.y, width: PLAN.w, height: PLAN.h }} />
              {PLANS.map((p, i) => (
                <button
                  key={p.name}
                  ref={(el) => void (plans.current[i] = el)}
                  type="button"
                  role="radio"
                  aria-checked={i === 0}
                  data-sound="none"
                  className="piece-focus absolute rounded-[20px] bg-[#f4f2f7] px-[15px] text-left outline-[#17141f]!"
                  style={{ left: PLAN.x[i], top: PLAN.y, width: PLAN.w, height: PLAN.h }}
                  onClick={click(stage, () => stage.sim.choose(i))}
                  onKeyDown={(e) => {
                    if (!e.key.startsWith("Arrow")) return;
                    e.preventDefault();
                    const by = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1, to = (i + by + PLANS.length) % PLANS.length;
                    stage.takeOver();
                    stage.sim.choose(to);
                    plans.current[to]?.focus();
                  }}
                >
                  <span className="flex justify-between text-[15px] font-semibold"><span>{p.name}</span><span className="tabular-nums">${p.price}</span></span>
                  <span className="block pt-[3px] text-[13px] text-[#6c6679]">{p.note}</span>
                </button>
              ))}
            </div>
            <p className="absolute inset-x-0 top-[717px] text-center text-[13px] text-[#6c6679]">Cancel any time</p>
          </div>

          <p ref={waiting} aria-hidden className="pointer-events-none absolute inset-x-0 top-[606px] text-center text-[15px] text-[#6c6679] opacity-0">Checking with your bank</p>
          <p ref={answer} aria-hidden className="pointer-events-none absolute inset-x-0 top-[605px] text-center text-[17px] font-semibold opacity-0">Paid</p>
          <p ref={news} role="status" className="sr-only" />

          <button
            ref={pay}
            type="button"
            aria-label={`Pay $${PLANS[0].price}`}
            data-sound="none"
            className="piece-focus absolute touch-manipulation rounded-full outline-[#17141f]!"
            style={{ left: PAY.x, top: PAY.y, width: PAY.w, height: PAY.h }}
            {...drag}
            onClick={click(stage, () => stage.sim.pay())}
          />
          <button
            ref={receipt}
            type="button"
            inert
            data-sound="none"
            className="piece-focus absolute left-[8px] top-[691px] h-[84px] w-[344px] rounded-[42px] pl-[78px] text-left opacity-0 outline-[#17141f]!"
            onClick={click(stage, () => stage.sim.again())}
          >
            <span className="block text-[17px] font-semibold leading-[22px] tracking-[-0.01em]">You’re a member</span>
            <span className="block text-[13px] leading-[18px] text-[#6c6679]">Visa 4242. Tap to start over.</span>
          </button>
          <span ref={verb} aria-hidden className="pointer-events-none absolute left-0 top-0 text-[17px] font-semibold text-white">Pay</span>
          <div ref={price} aria-hidden className="pointer-events-none absolute left-0 top-0 size-0 origin-top-left text-[56px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {PLANS.map((p, i) => <span key={p.name} ref={(el) => void (prices.current[i] = el)} className="absolute left-0 top-0">${p.price}</span>)}
          </div>
        </div>
      </div>
      <FingerDot stage={stage} />
    </Box>
  );
}

export const payment: Piece<PaymentSim> = {
  id: "payment",
  duration: 9.2,
  marks: [[0.9, "Choose"], [2.3, "Pay"], [3.9, "Paid"], [8.1, "Again"]],
  tracks: [
    { label: "Button", read: (s) => s.button.w * 2, show: px },
    { label: "Tick", read: (s) => s.mark, show: pct },
    { label: "Wave", read: (s) => s.wave * 100, show: px },
  ],
  poster: 4.8,
  room: ROOM,
  crop: { x: -32, y: -190, w: 424, h: 630 },
  verbs: ["choose", "press", "pay", "again"],
  create: (v) => new PaymentSim(v),
  demo(d, s) {
    const tap = (t: number, x: number, y: number, fn: () => void, press?: () => void) => {
      d.at(t - 0.6, () => { s.finger.to(x, y + SCREEN.y); s.finger.show(true); });
      d.at(t - 0.1, () => { s.finger.press(true); press?.(); });
      d.at(t, () => { s.finger.press(false); fn(); });
      d.at(t + 0.45, () => s.finger.show(false));
    };
    tap(0.9, 268, 592, () => s.choose(1));
    tap(1.6, 108, 592, () => s.choose(0));
    tap(2.3, 226, 676, () => s.pay(), () => s.press(true));
    tap(8.1, 206, 738, () => s.again());
  },
  View: PaymentView,
};
