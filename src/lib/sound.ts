"use client";
import { getUI, onUI, type UI } from "./ui";

/**
 * Every sound here is made on the spot, from a few sine waves and a little filtered noise.
 * One instrument plays nearly all of it: a small wooden mallet. Presses are dry and short,
 * things that open rise, things that close fall, and only an ending gets a chord.
 */

let ctx: AudioContext | null = null;
let out: GainNode;
let hiss: AudioBuffer;

function wake(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    wire(ctx);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Everything runs through one volume, a little room, and a limiter so nothing can be loud. */
function wire(c: BaseAudioContext) {
  hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const n = hiss.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

  const room = c.createBuffer(2, c.sampleRate * 0.5, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = room.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / d.length) * 7);
  }
  const reverb = new ConvolverNode(c, { buffer: room });
  const wet = new GainNode(c, { gain: 0.1 });
  // A soft ceiling rather than a compressor, which would add a delay and swallow the first note.
  const curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.6) / Math.tanh(1.6));
  const limit = new WaveShaperNode(c, { curve });
  out = new GainNode(c, { gain: 0.3 });
  out.connect(limit);
  out.connect(reverb).connect(wet).connect(limit);
  limit.connect(c.destination);
}

interface Voice { at?: number; dur: number; gain: number; attack?: number }

function envelope(t: number, { dur, gain, attack = 0.002 }: Voice) {
  const g = new GainNode(ctx!, { gain: 0.0001 });
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(gain, 0.001), t + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t + attack + dur);
  g.connect(out);
  return g;
}

/** A pitch, or a slide between two. */
function tone(f: number, v: Voice & { to?: number; type?: OscillatorType }) {
  const t = ctx!.currentTime + (v.at ?? 0);
  const o = new OscillatorNode(ctx!, { type: v.type ?? "sine", frequency: f });
  o.frequency.setValueAtTime(f, t);
  if (v.to) o.frequency.exponentialRampToValueAtTime(v.to, t + (v.attack ?? 0.002) + v.dur * 0.8);
  const g = envelope(t, v);
  o.connect(g);
  o.start(t);
  o.stop(t + (v.attack ?? 0.002) + v.dur + 0.02);
  o.onended = () => {
    o.disconnect();
    g.disconnect();
  };
}

/** Noise through a narrow window, for clicks and air. */
function air(f: number, v: Voice & { to?: number; q?: number; type?: BiquadFilterType }) {
  const t = ctx!.currentTime + (v.at ?? 0);
  const s = new AudioBufferSourceNode(ctx!, { buffer: hiss, loop: true });
  const b = new BiquadFilterNode(ctx!, { type: v.type ?? "bandpass", frequency: f, Q: v.q ?? 3 });
  b.frequency.setValueAtTime(f, t);
  const end = t + (v.attack ?? 0.002) + v.dur;
  if (v.to) b.frequency.exponentialRampToValueAtTime(v.to, end);
  const g = envelope(t, v);
  s.connect(b).connect(g);
  s.start(t, Math.random() * 0.5);
  s.stop(end + 0.02);
  s.onended = () => {
    s.disconnect();
    b.disconnect();
    g.disconnect();
  };
}

/** The mallet: a note, its wooden overtone four times higher, and the tap that starts it. */
function wood(f: number, gain = 0.4, dur = 0.22, at = 0) {
  tone(f, { at, dur, gain });
  tone(f * 3.93, { at, dur: dur * 0.22, gain: gain * 0.28 });
  air(4200, { at, dur: 0.007, gain: gain * 0.35 });
}
const notes = (list: number[], gap: number, gain: number, dur: number, from = 0) => list.forEach((f, i) => wood(f, gain, dur, from + i * gap));

/* One key for everything, so any two sounds that overlap agree with each other. */
const E3 = 164.8, A3 = 220, D4 = 293.7, E4 = 329.6, FS4 = 370, A4 = 440, B4 = 493.9, CS5 = 554.4, E5 = 659.3, FS5 = 740, A5 = 880, B5 = 987.8, CS6 = 1108.7, E6 = 1318.5, A6 = 1760;

const SOUNDS = {
  /* Presses. */
  tap: () => {
    air(4400, { dur: 0.011, gain: 0.5 });
    tone(310, { to: 170, dur: 0.045, gain: 0.34 });
  },
  /** A key on a keyboard, all the way down. */
  key: () => {
    air(2600, { dur: 0.016, gain: 0.5, q: 1.4 });
    tone(190, { to: 96, dur: 0.055, gain: 0.42 });
    air(5200, { at: 0.07, dur: 0.006, gain: 0.16 });
  },
  tick: () => {
    air(5400, { dur: 0.008, gain: 0.42 });
    tone(1180, { dur: 0.02, gain: 0.18 });
  },
  /** Along the ruler. Higher the further down you are. */
  step: (p = 0.5) => {
    air(5000, { dur: 0.006, gain: 0.26 });
    tone(700 + 700 * p, { dur: 0.024, gain: 0.13 });
  },
  on: () => notes([A4, E5], 0.055, 0.34, 0.12),
  off: () => notes([E5, A4], 0.055, 0.26, 0.1),
  /** A slider passing the value it was made for. */
  snap: () => {
    air(3600, { dur: 0.009, gain: 0.36, q: 5 });
    tone(E6, { dur: 0.03, gain: 0.1 });
  },

  /* Getting about. */
  go: () => {
    air(500, { to: 1800, dur: 0.16, attack: 0.05, gain: 0.16, q: 2 });
    notes([CS5, E5], 0.06, 0.32, 0.18);
  },
  home: () => notes([E5, A4], 0.075, 0.36, 0.26),
  next: () => wood(B4, 0.34, 0.14),
  previous: () => wood(FS4, 0.34, 0.14),

  /* Things that open and shut. */
  open: () => {
    air(420, { to: 1500, dur: 0.15, attack: 0.04, gain: 0.2, q: 1.6 });
    wood(E5, 0.18, 0.14, 0.06);
  },
  shut: () => {
    air(1300, { to: 360, dur: 0.13, attack: 0.02, gain: 0.17, q: 1.6 });
    wood(A4, 0.15, 0.12);
  },
  menu: () => {
    air(300, { to: 1100, dur: 0.22, attack: 0.06, gain: 0.32, q: 1.2 });
    [0, 1, 2, 3].forEach((i) => tone(660 + i * 130, { at: 0.02 + i * 0.032, dur: 0.024, gain: 0.2 }));
  },
  why: () => {
    air(1200, { to: 260, dur: 0.3, attack: 0.05, gain: 0.2, q: 1.2 });
    notes([A4, CS5, E5, B5], 0.055, 0.24, 0.4, 0.05);
    // The stage arriving in its card.
    tone(150, { to: 82, at: 0.38, dur: 0.1, gain: 0.26 });
  },
  unwhy: () => {
    air(260, { to: 1200, dur: 0.24, attack: 0.08, gain: 0.18, q: 1.2 });
    notes([E5, A4], 0.07, 0.22, 0.2);
  },

  /* Transport. */
  play: () => tone(A4, { to: E5, dur: 0.07, gain: 0.28, type: "triangle" }),
  pause: () => tone(E5, { to: A4, dur: 0.07, gain: 0.24, type: "triangle" }),
  replay: () => {
    [0, 1, 2].forEach((i) => air(5200 - i * 1100, { at: i * 0.034, dur: 0.02, gain: 0.26 }));
    wood(A4, 0.3, 0.18, 0.11);
  },

  /* Answers. */
  done: () => notes([E5, A5], 0.085, 0.36, 0.3),
  no: () => {
    tone(A3, { dur: 0.13, gain: 0.3, type: "triangle" });
    tone(E3, { at: 0.12, dur: 0.18, gain: 0.3, type: "triangle" });
  },
  send: () => {
    tone(E4, { to: B4, dur: 0.08, gain: 0.26 });
    air(900, { to: 3200, dur: 0.11, attack: 0.02, gain: 0.14, q: 1.4 });
  },
  reply: () => notes([CS6, A5], 0.09, 0.22, 0.28),
  undo: () => notes([E5, CS5, A4], 0.045, 0.26, 0.12),

  /* Endings. */
  settle: () => notes([A5, E6], 0.04, 0.13, 0.5),
  bell: () => [CS6, A5].forEach((f, n) => [1, 2.76, 5.4].forEach((m, i) => tone(f * m, { at: n * 0.44, dur: 1.2 / (i + 1), gain: 0.34 / (i + 1) ** 1.7 }))),
  finish: () => notes([E5, A5, CS6], 0.07, 0.22, 0.6),

  /* Metal. */
  pour: () => {
    tone(300, { to: 620, dur: 0.1, gain: 0.3 });
    tone(420, { to: 820, at: 0.05, dur: 0.1, gain: 0.2 });
    tone(A6, { at: 0.02, dur: 0.5, gain: 0.05 });
  },
  snapoff: () => {
    tone(520, { to: 1250, dur: 0.07, gain: 0.26 });
    air(4800, { dur: 0.01, gain: 0.3 });
  },
  merge: () => {
    tone(560, { to: 190, dur: 0.14, gain: 0.42 });
    tone(A6, { at: 0.03, dur: 0.6, gain: 0.05 });
  },

  /* Paying. Up and bright for yes, down and dull for no. */
  paid: () => {
    tone(120, { to: 62, dur: 0.12, gain: 0.34 });
    notes([A5, E6], 0.11, 0.34, 0.55);
    air(500, { to: 2600, at: 0.04, dur: 0.5, attack: 0.16, gain: 0.09, q: 0.8 });
  },
  declined: () => {
    tone(E4, { dur: 0.1, gain: 0.26, type: "triangle" });
    tone(E3, { at: 0.13, dur: 0.22, gain: 0.32, type: "triangle" });
  },

  /* Editing. */
  snip: () => {
    air(5200, { dur: 0.016, gain: 0.5, q: 3 });
    air(3600, { at: 0.055, dur: 0.02, gain: 0.6, q: 3 });
    tone(330, { to: 190, at: 0.06, dur: 0.07, gain: 0.3 });
  },

  /** One beat of a song. It climbs for eleven of them, holds its breath, and drops. */
  beat: (k = 0) => {
    const bar = [[A4, CS5, E5], [FS4, A4, CS5], [D4, A4, FS5], [A4, CS5, E5], [FS4, A4, CS5]][Math.floor(k / 4) % 5];
    if (k === 11) return;
    if (k < 11) {
      wood(bar[[0, 2, 1, 2][k % 4]], 0.13 + k * 0.012, 0.5);
      if (k > 3) air(7200, { at: 0.25, dur: 0.02, gain: 0.012 * k, type: "highpass", q: 0.7 });
      return;
    }
    tone(150, { to: 44, dur: 0.2, gain: 0.8 });
    air(7600, { at: 0.25, dur: 0.035, gain: 0.2, type: "highpass", q: 0.7 });
    if (k % 2) air(1900, { dur: 0.1, gain: 0.34, q: 0.8 });
    tone(bar[0] / 4, { at: 0.02, dur: 0.4, gain: 0.34, type: "triangle" });
    if (k % 4 === 0) bar.forEach((f) => tone(f, { dur: 1.3, attack: 0.01, gain: 0.1, type: "triangle" }));
    wood(bar[k % 3] * 2, 0.16, 0.24);
  },

  /* Clay. */
  /** Each one a little higher than the last, when there's a run of them. */
  coin: (p = 0.5) => [1.19, 1.78, 2.61].forEach((f, i) => tone(A6 * f * 2 ** ((p - 0.5) * 0.8), { dur: 0.42 - i * 0.1, gain: 0.16 / (i + 1) })),
  gulp: () => tone(170, { to: 340, dur: 0.1, gain: 0.5 }),
  hop: () => tone(240, { to: 560, dur: 0.16, gain: 0.3 }),
  thud: () => {
    tone(128, { to: 58, dur: 0.13, gain: 0.62 });
    air(320, { dur: 0.06, gain: 0.34, type: "lowpass", q: 0.7 });
  },
  lever: () => {
    air(2600, { dur: 0.014, gain: 0.5, q: 4 });
    tone(190, { to: 120, dur: 0.05, gain: 0.4 });
  },
  pop: () => {
    air(1800, { dur: 0.03, gain: 0.5, q: 1 });
    tone(210, { to: 780, dur: 0.13, gain: 0.42 });
    tone(330, { to: 250, at: 0.02, dur: 0.3, gain: 0.14, type: "triangle" });
  },
  drop: () => tone(820 + Math.random() * 240, { to: 1700, dur: 0.05, gain: 0.2 }),
  leaf: () => notes([CS5, FS5], 0.05, 0.22, 0.2),
  cheer: () => {
    notes([A4, CS5, E5, A5, CS6], 0.065, 0.3, 0.5);
    notes([E6, A6], 0.09, 0.1, 0.7, 0.36);
  },
  /** Paper, coming out of a slot. Each sheet a little higher than the last. */
  slip: (p = 0.5) => {
    air(1500 + 900 * p, { to: 3600 + 900 * p, dur: 0.13, attack: 0.03, gain: 0.2, q: 1.4 });
    tone(190 + 60 * p, { to: 130, at: 0.12, dur: 0.05, gain: 0.2 });
  },
  /** Something hot, on something hard. */
  zap: (p = 0.5) => {
    air(6200, { to: 2400, dur: 0.11, gain: 0.3, q: 2.2 });
    tone(1500 + 500 * p, { to: 300, dur: 0.07, gain: 0.1, type: "triangle" });
    air(7800, { at: 0.05, dur: 0.16, attack: 0.02, gain: 0.07, q: 1 });
  },
  /** Paper, along a perforation. */
  rip: () => Array.from({ length: 18 }, (_, i) => air(2300 + i * 120 + Math.random() * 600, { at: 0.4 * (i / 18) ** 0.8, dur: 0.013, gain: 0.16 + i * 0.012, q: 1.5 })),
  /** A coin on a hard floor. `p` is how hard. */
  clink: (p = 0.5) => [2.4, 3.71, 5.3].forEach((f, i) => tone(A5 * f * (0.98 + Math.random() * 0.04), { dur: 0.1 + 0.22 * p - i * 0.02, gain: (0.17 * Math.min(1, p)) / (i + 1) })),
  /** A coin's edge, on foil. */
  scratch: () => air(2600 + Math.random() * 1600, { dur: 0.05, attack: 0.012, gain: 0.13, q: 1.1 }),
  slide: () => air(1100, { to: 320, dur: 0.6, attack: 0.16, gain: 0.26, q: 0.9 }),
  puff: () => {
    air(500, { to: 1500, dur: 0.3, attack: 0.1, gain: 0.24, q: 1.3 });
    tone(190, { to: 430, dur: 0.3, attack: 0.05, gain: 0.16 });
  },
  burst: () => {
    air(2300, { dur: 0.045, gain: 0.7, q: 0.8 });
    tone(540 + Math.random() * 200, { to: 1500, dur: 0.06, gain: 0.3 });
  },
  glint: () => notes([E5, A5, B5, E6], 0.05, 0.13, 0.6),

  /* Bottles. */
  /** The cap coming off, and everything that was waiting to get out. */
  uncap: () => {
    air(3400, { dur: 0.02, gain: 0.7, q: 1 });
    tone(260, { to: 900, dur: 0.09, gain: 0.4 });
    air(6400, { to: 8800, at: 0.02, dur: 0.5, attack: 0.02, gain: 0.26, q: 0.6, type: "highpass" });
    tone(A6 * 1.5, { at: 0.03, dur: 0.16, gain: 0.05 });
  },
  /** A little, being poured. */
  fizz: () => air(7000, { to: 9000, dur: 0.4, attack: 0.05, gain: 0.12, q: 0.6, type: "highpass" }),
  /** Something going in. `p` is how hard. */
  splash: (p = 0.5) => {
    tone(150, { to: 70, dur: 0.12, gain: 0.2 + 0.3 * p });
    air(1100, { to: 320, dur: 0.16 + 0.2 * p, attack: 0.006, gain: 0.3 + 0.3 * p, q: 0.7 });
    air(5200, { to: 2400, at: 0.02, dur: 0.2, attack: 0.02, gain: 0.08 + 0.12 * p, q: 0.6 });
    [0, 1, 2].forEach((i) => tone(330 + i * 120 + Math.random() * 90, { to: 720 + i * 150, at: 0.12 + i * 0.07, dur: 0.05, gain: 0.14 }));
  },
  /** A cap, hitting something it should have bounced off. */
  tunk: () => {
    tone(230, { to: 130, dur: 0.07, gain: 0.5, type: "triangle" });
    air(900, { dur: 0.04, gain: 0.4, q: 2 });
  },
  /** Somebody humming. It isn't much of a tune. */
  hum: (p = 0) => {
    tone(A3 * (1 + p * 0.5), { to: A3 * (0.94 + p * 0.5), dur: 0.3, attack: 0.05, gain: 0.2, type: "triangle" });
    tone(A3 * 2 * (1 + p * 0.5), { dur: 0.22, attack: 0.05, gain: 0.05 });
  },
  oh: () => tone(A4, { to: E4 * 0.94, dur: 0.34, attack: 0.02, gain: 0.26, type: "triangle" }),
} satisfies Record<string, (p?: number) => void>;

export type Sound = keyof typeof SOUNDS;

let last = 0;
export function play(name: Sound, p?: number) {
  const { sound, volume } = getUI();
  if (!sound || !wake()) return;
  last = performance.now();
  out.gain.value = volume * 0.5;
  (SOUNDS[name] as (p?: number) => void)(p);
}

/** What kind of press this is. Asked before the press has had any effect. */
function kindOf(target: Element): Sound | "none" | null {
  const el = target.closest<HTMLElement>("[data-sound], button, a[href], summary, [role=switch]");
  if (!el) return null;
  if (el.dataset.sound) return el.dataset.sound as Sound | "none";
  const on = el.getAttribute("aria-checked") ?? el.getAttribute("aria-pressed");
  if (el.getAttribute("role") === "radio") return on === "true" ? "none" : "tick";
  if (on) return on === "true" ? "off" : "on";
  const href = el.getAttribute("href");
  if (href) return href === "/" ? "home" : href.startsWith("/play/") || href.startsWith("/why/") ? "go" : "tap";
  return "tap";
}

/** Panels make a sound when they move, whoever moved them. */
function changed(was: UI, now: UI): Sound | null {
  if (was.why !== now.why) return now.why ? "why" : "unwhy";
  if (was.sidebar !== now.sidebar) return now.sidebar ? "menu" : "shut";
  if (was.replays !== now.replays) return "replay";
  if (was.ask !== now.ask) return now.ask ? "open" : "shut";
  if (was.clean !== now.clean) return now.clean ? "shut" : "open";
  if (was.side !== now.side) return now.side ? "open" : "shut";
  // It also folds itself, on the way to somewhere, and that already made a sound.
  if (was.timeline !== now.timeline && performance.now() - last > 400) return now.timeline ? "open" : "shut";
  if (was.compare !== now.compare) return now.compare ? "open" : "shut";
  return null;
}

export function startSound() {
  let touched = 0;
  const touch = () => void (touched = performance.now());
  const click = (e: MouseEvent) => {
    const kind = kindOf(e.target as Element);
    if (!kind || kind === "none") return;
    const at = performance.now();
    // If the press turns out to open something, that sound speaks for both.
    setTimeout(() => last < at && play(kind));
  };
  let was = getUI();
  const stop = onUI(() => {
    const now = getUI();
    const kind = changed(was, now);
    was = now;
    if (kind && performance.now() - touched < 1500) play(kind);
  });
  window.addEventListener("pointerdown", touch, true);
  window.addEventListener("keydown", touch, true);
  window.addEventListener("click", click, true);
  return () => {
    stop();
    window.removeEventListener("pointerdown", touch, true);
    window.removeEventListener("keydown", touch, true);
    window.removeEventListener("click", click, true);
  };
}
